import Phaser from 'phaser';
import { setSetting, settings } from '../game/settings.ts';
import type { Settings } from '../game/settings.ts';
import { onSystemLog, systemLog, timeLabel } from '../game/systemLog.ts';
import type { SystemLogKind } from '../game/systemLog.ts';
import { HUD_EDGE, hudSize, textStyle } from './helpers.ts';

/** Gắn vật thể vào root đã phóng to của WorldHud (cố định theo màn hình), trả lại chính vật thể đó */
export type HudFix = <T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.ScrollFactor>(o: T) => T;
/** Tab của khung góc phải dưới */
export type HudTab = Settings['hudTab'];
/** Chỗ khung trên màn hình (toạ độ ảo) */
export interface HudRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface InfoTab {
  id: HudTab;
  name: string;
  label: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
}

// Khung góc phải dưới (WorldHud): hai tab "Hệ thống" / "Nhiệm vụ" nằm trên đầu khung, tab đang chọn tô xanh.
//  Nhiệm vụ: mục tiêu hiện tại như trước
// Hai tab cùng chiều cao (nhiệm vụ dài hơn khung thì khung nới lên) để đổi tab hàng tab không nhảy
//  Hệ thống: nhật ký thông báo (game/systemLog.ts) mỗi dòng có giờ [HH:MM:SS], màu theo loại; dòng mới nhất ở dưới cùng,
//            con lăn chuột trên khung để xem dòng cũ. Có dòng mới khi đang xem tab khác / khung đang thu gọn thì tab Hệ
//            thống hiện số dòng chưa đọc
// Hai tab chia đều bề ngang khung. Bấm tab đang chọn (hoặc nút tròn ▼ / ▲ ở mép phải: góc trên phải thân khung khi mở,
// ngay trên hàng tab khi thu gọn) để thu gọn chỉ còn hàng tab. Tab đang chọn và trạng thái thu gọn nhớ trong cài đặt.
// Toạ độ theo cỡ ảo (hudSize), nằm trong root đã phóng to của WorldHud (fixed)
const W = 300;
const TAB_H = 24;
const BTN_R = 10; // bán kính nút thu gọn
const BODY_H = 112; // chiều cao thân khung (cả hai tab)
const PAD = 10;
const DARK = 0x141a2c;
const BLUE = 0x3a74d8;
const TABS: { id: HudTab; label: string }[] = [{ id: 'system', label: 'Hệ thống' }, { id: 'quest', label: 'Nhiệm vụ' }];
// Chữ thông báo màu xanh lá (giờ màu xám xanh)
const KIND_COLOR: Record<SystemLogKind, string> = { info: '#7ee88a', good: '#7ee88a', warn: '#7ee88a', trade: '#7ee88a', player: '#7ee88a' };
const TIME_COLOR = '#8a96b4';

export class InfoPanel {
  declare scene: Phaser.Scene;
  declare fixed: HudFix;
  declare open: boolean;
  declare tab: HudTab;
  declare unread: number;
  declare scroll: number;
  declare shown: boolean;
  declare bg: Phaser.GameObjects.Graphics;
  declare tabs: InfoTab[];
  declare arrow: Phaser.GameObjects.Graphics;
  declare arrowZone: Phaser.GameObjects.Zone;
  declare arrowHover: boolean;
  declare questText: Phaser.GameObjects.Text;
  declare lines: Phaser.GameObjects.Text[];
  declare unsubscribe: () => void;
  declare onWheel: (p: Phaser.Input.Pointer, objs: Phaser.GameObjects.GameObject[], dx: number, dy: number) => void;
  declare rect: HudRect;

  constructor(scene: Phaser.Scene, fixed: HudFix) {
    this.scene = scene;
    this.fixed = fixed;
    this.open = settings.questOpen !== false;
    this.tab = settings.hudTab === 'system' ? 'system' : 'quest';
    this.unread = 0;
    this.scroll = 0; // số dòng mới nhất đang bỏ qua (cuộn lên xem dòng cũ)
    this.shown = true;
    this.bg = fixed(scene.add.graphics());
    this.tabs = TABS.map((t) => {
      const label = fixed(scene.add.text(0, 0, t.label, textStyle(12, '#c8d0e8', { fontStyle: 'bold' })).setOrigin(0.5));
      const zone = fixed(scene.add.zone(0, 0, 10, 10).setOrigin(0)).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (p: Phaser.Input.Pointer, lx: number, ly: number, e: Phaser.Types.Input.EventData | undefined) => {
        e?.stopPropagation();
        this.select(t.id);
      });
      return { id: t.id, name: t.label, label, zone };
    });
    this.arrow = fixed(scene.add.graphics());
    this.arrowHover = false;
    this.arrowZone = fixed(scene.add.zone(0, 0, BTN_R * 2 + 6, BTN_R * 2 + 6)).setInteractive({ useHandCursor: true });
    this.arrowZone.on('pointerdown', (p: Phaser.Input.Pointer, lx: number, ly: number, e: Phaser.Types.Input.EventData | undefined) => {
      e?.stopPropagation();
      this.select(this.tab, true);
    });
    this.arrowZone.on('pointerover', () => {
      this.arrowHover = true;
      this.layout();
    });
    this.arrowZone.on('pointerout', () => {
      this.arrowHover = false;
      this.layout();
    });
    this.questText = fixed(scene.add.text(0, 0, '', textStyle(15, '#ffffff', {
      wordWrap: { width: W - PAD * 2 - 4 - BTN_R * 2, useAdvancedWrap: true }, lineSpacing: 1,
    })));
    this.lines = []; // chữ của các dòng nhật ký đang hiện (tạo lại mỗi lần vẽ)
    this.unsubscribe = onSystemLog(() => {
      if (this.tab !== 'system' || !this.open) this.unread++;
      this.scroll = 0;
      this.layout();
    });
    // Con lăn chuột trên khung (tab Hệ thống): xem dòng cũ
    this.onWheel = (p, objs, dx, dy) => {
      if (!dy || !this.shown || !this.open || this.tab !== 'system' || !this.rect) return;
      const { s } = hudSize(scene);
      const { x, y, w, h } = this.rect;
      if (p.x / s < x || p.x / s > x + w || p.y / s < y || p.y / s > y + h) return;
      this.scroll = Phaser.Math.Clamp(this.scroll + (dy > 0 ? -1 : 1), 0, Math.max(0, systemLog().length - 1));
      this.layout();
    };
    scene.input.on('wheel', this.onWheel);
    this.layout();
  }

  // Bấm tab: tab khác thì chuyển sang (và mở khung); tab đang chọn thì thu gọn / mở ra
  select(id: HudTab, toggle = id === this.tab) {
    if (toggle) this.open = !this.open;
    else {
      this.tab = id;
      this.open = true;
      setSetting('hudTab', id);
    }
    setSetting('questOpen', this.open);
    this.scroll = 0;
    this.layout();
  }

  setQuest(text: string) {
    if (text === this.questText.text) return;
    this.questText.setText(text);
    this.layout();
  }

  setVisible(visible: boolean) {
    this.shown = visible;
    for (const o of [this.bg, this.arrow, ...this.tabs.map((t) => t.label)]) o.setVisible(visible);
    for (const z of [this.arrowZone, ...this.tabs.map((t) => t.zone)]) {
      if (visible) z.setInteractive();
      else z.disableInteractive();
    }
    if (!visible) this.arrowHover = false;
    this.layout();
  }

  layout() {
    const { scene } = this;
    const { width, height } = hudSize(scene);
    if (this.tab === 'system' && this.open) this.unread = 0;
    const quest = this.tab === 'quest';
    const bodyH = !this.open ? 0 : Math.max(BODY_H, this.questText.height + 16);
    const x = width - HUD_EDGE - W; // sát mép phải dưới màn hình
    const top = height - HUD_EDGE - bodyH - TAB_H; // đỉnh hàng tab
    const bodyY = top + TAB_H;
    const g = this.bg.clear();
    // Hàng tab: hai tab chia đều bề ngang khung
    const GAP = 3;
    const tw = (W - GAP * (this.tabs.length - 1)) / this.tabs.length;
    this.tabs.forEach((t, i) => {
      const tx = x + i * (tw + GAP);
      const active = t.id === this.tab;
      const unread = t.id === 'system' && this.unread > 0;
      t.label.setText(unread ? `${t.name} •${Math.min(this.unread, 99)}` : t.name);
      t.label.setColor(active ? '#ffffff' : unread ? '#ffd860' : '#c8d0e8');
      g.fillStyle(active ? BLUE : DARK, active ? 0.95 : 0.82);
      g.fillRoundedRect(tx, top, tw, TAB_H, { tl: 7, tr: 7, bl: this.open ? 0 : 7, br: this.open ? 0 : 7 });
      t.label.setPosition(tx + tw / 2, top + TAB_H / 2);
      t.zone.setPosition(tx, top).setSize(tw, TAB_H);
      t.zone.input?.hitArea.setTo(0, 0, tw, TAB_H);
    });
    // Nút tròn thu gọn ở mép phải: mở thì nằm góc trên phải thân khung, thu gọn thì ngay trên hàng tab
    const bx = x + W - BTN_R - 5;
    const by = this.open ? bodyY + BTN_R + 5 : top - BTN_R - 4;
    const a = this.arrow.clear();
    if (this.shown) {
      a.fillStyle(0x000000, 0.3);
      a.fillCircle(bx + 1, by + 2, BTN_R);
      a.fillStyle(this.arrowHover ? BLUE : 0x232b44, 0.95);
      a.fillCircle(bx, by, BTN_R);
      a.lineStyle(1.5, this.arrowHover ? 0xffd860 : 0x6a7898, 1);
      a.strokeCircle(bx, by, BTN_R);
      // Mũi tên: ▼ thu gọn khi đang mở, ▲ mở ra khi đang thu gọn
      const d = this.open ? 1 : -1;
      a.fillStyle(this.arrowHover ? 0xffd860 : 0xe0e6f4);
      a.fillTriangle(bx - 4.5, by - 2.5 * d, bx + 4.5, by - 2.5 * d, bx, by + 3 * d);
    }
    this.arrowZone.setPosition(bx, by);
    // Thân khung
    this.questText.setVisible(this.shown && this.open && quest);
    for (const o of this.lines) o.destroy();
    this.lines = [];
    if (this.open) {
      g.fillStyle(DARK, 0.8);
      g.fillRoundedRect(x, bodyY, W, bodyH, { tl: 9, tr: 0, bl: 9, br: 9 });
      g.fillStyle(0xffd860);
      g.fillRect(x, bodyY + 7, 3, bodyH - 14);
      if (quest) this.questText.setPosition(x + PAD + 4, bodyY + 8);
      else this.drawLog(x + PAD + 4, bodyY + 6, bodyY + bodyH - 6);
    }
    // Nút nằm trên chữ trong khung (chữ nhật ký tạo lại mỗi lần vẽ, nằm sau trong container)
    this.arrow.parentContainer?.bringToTop(this.arrow);
    this.arrowZone.parentContainer?.bringToTop(this.arrowZone);
    const btnTop = this.open ? top : by - BTN_R - 2;
    this.rect = { x, y: btnTop, w: W, h: top - btnTop + TAB_H + bodyH };
  }

  // Đỉnh khung lúc mở ra (toạ độ ảo), dù đang thu gọn hay không: chỗ đặt cố định của khung xem nhanh khi bắt
  get openTop() {
    const { height } = hudSize(this.scene);
    return height - HUD_EDGE - Math.max(BODY_H, this.questText.height + 16) - TAB_H;
  }

  // Dòng nhật ký từ dưới lên (mới nhất ở dưới), hết chỗ thì thôi
  drawLog(left: number, top: number, bottom: number) {
    const { scene, fixed } = this;
    const list = systemLog();
    if (!list.length) {
      this.lines.push(fixed(scene.add.text(left, top + 2, 'Chưa có thông báo.', textStyle(13, TIME_COLOR))).setVisible(this.shown));
      return;
    }
    let y = bottom;
    for (let i = list.length - 1 - this.scroll; i >= 0; i--) {
      const e = list[i];
      const time = scene.add.text(left, 0, `[${timeLabel(e.at)}]`, textStyle(12, TIME_COLOR, { fontStyle: 'bold' }));
      const msg = scene.add.text(left + time.width + 5, 0, e.text, textStyle(13, KIND_COLOR[e.kind] ?? KIND_COLOR.info, {
        wordWrap: { width: W - PAD * 2 - 4 - BTN_R * 2 - time.width - 5, useAdvancedWrap: true },
      }));
      if (y - msg.height < top && this.lines.length) {
        time.destroy();
        msg.destroy();
        break;
      }
      y -= msg.height;
      time.setY(y + 1);
      msg.setY(y);
      y -= 3;
      for (const o of [time, msg]) this.lines.push(fixed(o).setVisible(this.shown));
    }
  }

  destroy() {
    this.unsubscribe();
    this.scene.input.off('wheel', this.onWheel);
  }
}
