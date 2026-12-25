import type Phaser from 'phaser';
import { STATUS_INFO } from '../battle/status.ts';
import type { StatusInfo } from '../battle/status.ts';
import { ITEMS } from '../data/items.ts';
import { expProgress } from '../game/monster.ts';
import { PARTY_SIZE, state } from '../game/state.ts';
import { fitMon, fitScale, pixelMon } from '../gfx/textures.ts';
import { GENDER, HUD_EDGE, cssColor, fitText, fixToCamera, hpColor, hudScale, textStyle } from './helpers.ts';
import { heldMark } from './heldMark.ts';
import { drawBallBack } from './ballBack.ts';
import { withShinyMark } from './shinyMark.ts';
import type { PointLike, UiScene } from './helpers.ts';
import type { Monster, StatusId } from '../types/domain.ts';

/** Viền sáng khi màn khác mượn cột: hàng con trỏ, hàng sắp thả, hàng đang nhấc (chỉ số hàng) */
export interface PartyMarkState {
  cursor?: number;
  target?: number;
  lifted?: number;
}
/** Màn khác mượn cột (hộp PC): rê chuột / nhấn vào hàng i */
export interface PartyHooks {
  hover?: (i: number) => void;
  /** Chuột rời hàng i */
  out?: (i: number) => void;
  down?: (i: number, p: Phaser.Input.Pointer) => void;
}
/** Một hàng đã vẽ */
interface PartySlot {
  draw: (hover: boolean, target?: boolean) => void;
  icon: Phaser.GameObjects.Image;
  mon: Monster;
  ratio: number;
  fainted: boolean;
}
/** Đang nhấn giữ một hàng (ghost: hình nổi theo con trỏ khi đã kéo) */
interface PartyPress {
  i: number;
  x: number;
  y: number;
  ghost: Phaser.GameObjects.Image | null;
}

const DEPTH = 100;
const R = 19; // bán kính vòng HP quanh chân dung
const STEP = 54; // khoảng cách giữa hai hàng theo chiều dọc
const RING = 3; // độ dày vòng HP
const ICON = 28;
const ROW_W = 180; // bề ngang hàng (viên thuốc)
const LEFT = HUD_EDGE; // mép trái hàng: sát mép màn hình
const ROW_H = 46;
const DARK = 0x141a2c;
const DRAG_START = 8; // kéo quá chừng này px mới tính là kéo thả (ít hơn là bấm)

// Cột đội hình góc trái trên (kiểu game MMO): mỗi Pokémon một hàng dạng viên thuốc tối: chân dung tròn bên trái có **vòng HP
// bọc quanh** (xanh / vàng / đỏ, tụt dần theo máu), ký hiệu giới tính + cấp dưới chân dung; bên phải là tên (chữ S vàng nếu
// shiny), thanh HP và thanh EXP mảnh; đang cầm đồ thì có dấu thẻ vàng vạch đỏ nhỏ góc phải (ui/heldMark.ts), trạng thái xấu là viên màu cạnh tên; kiệt sức thì
// cả hàng xám đi. Rê chuột: sáng viền, hiện % HP. Bấm: mở thẳng màn chi tiết Pokémon. Kéo thả hàng này lên hàng khác: đổi chỗ.
// Cỡ giao diện (helpers.js hudScale): vẽ theo toạ độ ảo, container phóng to theo hệ số
// Màn khác mượn cột (hộp PC: kéo thả giữa hộp và đội hình): đặt hooks = { hover(i), down(i, p) } thì rê chuột / nhấn vào
// hàng gọi hooks thay cho xem chi tiết / đổi chỗ; mark({ cursor, target, lifted }) sáng viền hàng con trỏ (vàng), hàng sắp
// thả (xanh), làm mờ hàng đang nhấc; chỉ số >= số Pokémon là ô trống (chấm tròn) ngay sau con cuối
export class PartyPanel {
  declare scene: UiScene;
  declare top: number;
  declare onPick: (index: number) => void;
  declare onSwap: ((a: number, b: number) => void) | undefined;
  declare container: Phaser.GameObjects.Container | null;
  declare key: string | null;
  declare visible: boolean;
  declare slots: PartySlot[];
  declare press: PartyPress | null;
  declare hover: number;
  declare hooks: PartyHooks | null;
  declare marks: PartyMarkState | null;
  declare onPointerMove: (p: Phaser.Input.Pointer) => void;
  declare onPointerUp: (p: Phaser.Input.Pointer) => void;
  declare markG?: Phaser.GameObjects.Graphics;
  declare tip?: Phaser.GameObjects.Text;

  // top: mép trên • onPick(index): bấm vào Pokémon thứ index • onSwap(a, b): kéo ô a thả lên ô b
  constructor(scene: UiScene, top: number, onPick: (index: number) => void, onSwap?: (a: number, b: number) => void) {
    this.scene = scene;
    this.top = top;
    this.onPick = onPick;
    this.onSwap = onSwap;
    this.container = null;
    this.key = null;
    this.visible = true;
    this.slots = [];
    this.press = null; // đang nhấn giữ một ô: { i, x, y, ghost }
    this.hover = -1;
    this.hooks = null;
    this.marks = null;
    this.onPointerMove = (p) => this.dragMove(p);
    this.onPointerUp = (p) => this.dragEnd(p);
    scene.input.on('pointermove', this.onPointerMove);
    scene.input.on('pointerup', this.onPointerUp);
    scene.events.once('shutdown', () => {
      scene.input.off('pointermove', this.onPointerMove);
      scene.input.off('pointerup', this.onPointerUp);
    });
  }

  update(): void {
    const key = state.party.map((m) => `${m.uid}:${m.speciesId}:${m.hp}/${m.maxHp}:${m.level}:${m.exp}:${m.status}:${m.shiny}:${m.name}:${m.heldItem}`).join("|") + `|${hudScale(this.scene)}`;
    if (key === this.key) return;
    this.key = key;
    this.render();
  }

  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.container?.setVisible(visible);
    if (!visible) {
      this.cancelDrag();
      this.setHover(-1);
    }
  }

  // Tâm chân dung của hàng thứ i (toạ độ ảo, xem helpers.js hudSize); hàng bắt đầu từ x = LEFT
  center(i: number): PointLike {
    return { x: LEFT + ROW_H / 2, y: this.top + ROW_H / 2 + i * STEP };
  }

  // Hàng dưới điểm (px, py) trên màn hình, hoặc -1. withEmpty: tính cả ô trống (trả về chỗ đứng cuối đội = số Pokémon)
  slotAt(px: number, py: number, withEmpty = false): number {
    const s = hudScale(this.scene);
    px /= s;
    py /= s;
    const n = withEmpty ? PARTY_SIZE : state.party.length;
    for (let i = 0; i < n; i++) {
      const { y } = this.center(i);
      if (px >= LEFT - 4 && px <= LEFT + ROW_W + 4 && Math.abs(py - y) <= ROW_H / 2 + 3) return Math.min(i, state.party.length);
    }
    return -1;
  }

  // Sáng viền theo màn đang mượn cột (xem hooks ở đầu lớp); null: bỏ hết
  mark(marks: PartyMarkState | null): void {
    this.marks = marks;
    this.applyMarks();
  }

  applyMarks(): void {
    const m: PartyMarkState = this.marks ?? {};
    this.slots.forEach((s, i) => {
      s.draw(i === m.cursor, i === m.target);
      s.icon.setAlpha(i === m.lifted ? 0.25 : s.fainted ? 0.55 : 1);
    });
    const g = this.markG;
    if (!g) return;
    g.clear();
    // Ô trống ngay sau con cuối: vòng quanh chấm tròn
    const n = state.party.length;
    for (const [i, color] of [[m.cursor, 0xffd860], [m.target, 0x58d8ff]] as const) {
      if (i !== n || n >= PARTY_SIZE) continue;
      const { x, y } = this.center(i);
      g.lineStyle(3, color, 0.95);
      g.strokeCircle(x, y, 15);
    }
  }

  render(): void {
    this.container?.destroy();
    this.container = null;
    this.slots = [];
    this.hover = -1;
    const { scene } = this;
    const c = scene.add.container(0, 0).setDepth(DEPTH).setVisible(this.visible);
    this.container = c;
    state.party.forEach((mon, i) => this.slot(c, mon, i));
    // Ô chưa có Pokémon (đang mang 2/6 thì 4 ô dưới): chấm tròn xám đúng chỗ chân dung
    const empty = scene.add.graphics();
    for (let i = state.party.length; i < PARTY_SIZE; i++) {
      const { x, y } = this.center(i);
      empty.fillStyle(0x000000, 0.25);
      empty.fillCircle(x + 1, y + 2, 10);
      empty.fillStyle(0x2c3550, 0.85);
      empty.fillCircle(x, y, 10);
      empty.lineStyle(2, 0x5a6684, 0.9);
      empty.strokeCircle(x, y, 10);
      empty.fillStyle(0xffffff, 0.12);
      empty.fillCircle(x - 3, y - 3, 4);
    }
    c.add(empty);
    this.markG = scene.add.graphics();
    c.add(this.markG);
    // Ô thông tin khi rê chuột (tên, cấp, % HP)
    this.tip = scene.add.text(0, 0, '', textStyle(14, '#ffffff', {
      fontStyle: 'bold', backgroundColor: 'rgba(20,26,44,0.92)', padding: { x: 10, y: 5 }, lineSpacing: 2,
    })).setOrigin(0, 0.5).setVisible(false);
    c.add(this.tip);
    fixToCamera(c).setScale(hudScale(scene));
    if (this.marks) this.applyMarks();
  }

  slot(c: Phaser.GameObjects.Container, mon: Monster, i: number): void {
    const { scene } = this;
    const { x, y } = this.center(i);
    const left = LEFT;
    const top = y - ROW_H / 2;
    const fainted = mon.hp <= 0;
    const ratio = Math.max(0, Math.min(1, mon.hp / mon.maxHp));
    const exp = Math.max(0, Math.min(1, expProgress(mon)));
    const bx = x + R + 10; // mép trái tên / thanh HP / thanh EXP
    const bw = left + ROW_W - 14 - bx;
    const g = scene.add.graphics();
    const draw = (hover: boolean, target = false) => {
      g.clear();
      // viên thuốc nền (bo tròn hai đầu)
      g.fillStyle(0x000000, 0.28);
      g.fillRoundedRect(left + 2, top + 4, ROW_W, ROW_H, ROW_H / 2);
      g.fillStyle(fainted ? 0x3a3e4a : DARK, hover ? 0.95 : 0.84);
      g.fillRoundedRect(left, top, ROW_W, ROW_H, ROW_H / 2);
      if (hover || target) {
        g.lineStyle(2, target ? 0x58d8ff : 0xffd860, 0.95);
        g.strokeRoundedRect(left + 1, top + 1, ROW_W - 2, ROW_H - 2, ROW_H / 2 - 1);
      }
      // chân dung tròn + vòng HP (bắt đầu từ đỉnh, theo chiều kim đồng hồ, dài theo % HP)
      g.fillStyle(0x0a0e1a, 0.9);
      g.fillCircle(x, y, R + RING / 2);
      drawBallBack(g, x, y, R - RING / 2, 0.16); // Poké Ball mờ làm nền chân dung (ui/ballBack.ts)
      g.lineStyle(RING, 0x2a3044, 1);
      g.strokeCircle(x, y, R);
      if (ratio > 0) {
        g.lineStyle(RING, hpColor(ratio), 1);
        g.beginPath();
        g.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
        g.strokePath();
      }
      // thanh HP và thanh EXP mảnh bên dưới
      g.fillStyle(0x0a0e1a, 0.95);
      g.fillRoundedRect(bx, top + 25, bw, 7, 3);
      if (ratio > 0) {
        g.fillStyle(hpColor(ratio));
        g.fillRoundedRect(bx + 1, top + 26, Math.max(3, (bw - 2) * ratio), 5, 2);
      }
      g.fillStyle(0x0a0e1a, 0.95);
      g.fillRect(bx, top + 35, bw, 3);
      if (exp > 0) {
        g.fillStyle(0x58b8f0);
        g.fillRect(bx, top + 35, Math.max(1, Math.round(bw * exp)), 3);
      }
    };
    draw(false);
    c.add(g);
    const key = pixelMon(scene, mon.speciesId, '', 28, mon.shiny);
    const icon = fitMon(scene.add.image(x, y - 2, key), ICON);
    if (fainted) icon.setTint(0x8a8a90).setAlpha(0.55);
    c.add(icon);
    // giới tính + cấp dưới chân dung
    const sym = mon.gender ? GENDER[mon.gender].symbol : '';
    c.add(scene.add.text(x, y + R - 1, `${sym}Lv${mon.level}`, textStyle(10, fainted ? '#a0a4b0' : '#ffffff', {
      fontStyle: 'bold', backgroundColor: cssColor(fainted ? 0x3a3e4a : DARK), padding: { x: 3, y: 0 },
    })).setOrigin(0.5));
    // tên (chữ S vàng nếu shiny); đồ cầm góc phải; trạng thái xấu cạnh đó
    const nx = withShinyMark(scene, (o) => c.add(o), mon, bx, top + 5, 13);
    const name = scene.add.text(nx, top + 5, mon.name, textStyle(14, fainted ? '#9aa0ae' : '#ffffff', { fontStyle: 'bold' }));
    c.add(name);
    let right = left + ROW_W - 14;
    // Đang cầm đồ: dấu thẻ vàng vạch đỏ (ui/heldMark.ts) ở góc phải trên; tên món hiện khi rê chuột / trong màn chi tiết
    if (mon.heldItem && ITEMS[mon.heldItem]) {
      c.add(heldMark(scene, right - 4, top + 12, 9));
      right -= 14;
    }
    // Không có trạng thái (null): tra ra undefined
    const info: StatusInfo | null | undefined = fainted ? null : STATUS_INFO[mon.status as StatusId];
    if (info) {
      const tag = scene.add.text(right, top + 12, info.label, textStyle(9, '#ffffff', {
        fontStyle: 'bold', backgroundColor: cssColor(info.color), padding: { x: 3, y: 1 },
      })).setOrigin(1, 0.5);
      c.add(tag);
      right -= tag.width + 4;
    }
    fitText(name, right - nx, 0.8);
    const zone = scene.add.zone(left + ROW_W / 2, y, ROW_W, ROW_H).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => {
      if (this.hooks) this.hooks.hover?.(i);
      else if (!this.press?.ghost) this.setHover(i);
    });
    zone.on('pointerout', () => {
      if (this.hooks) this.hooks.out?.(i);
      else if (this.hover === i && !this.press?.ghost) this.setHover(-1);
    });
    zone.on('pointerdown', (p: Phaser.Input.Pointer, lx: number, ly: number, e: Phaser.Types.Input.EventData) => {
      e?.stopPropagation();
      if (this.hooks) this.hooks.down?.(i, p);
      else this.press = { i, x: p.x, y: p.y, ghost: null };
    });
    c.add(zone);
    this.slots.push({ draw, icon, mon, ratio, fainted });
  }

  // Sáng ô i và hiện ô thông tin bên phải (-1: bỏ)
  setHover(i: number): void {
    if (this.hover >= 0) this.slots[this.hover]?.draw(false);
    this.hover = i;
    if (!this.tip) return;
    if (i < 0 || !this.slots[i]) {
      this.tip.setVisible(false);
      return;
    }
    const { mon, ratio, fainted } = this.slots[i];
    this.slots[i].draw(true);
    // Không có trạng thái (null): tra ra undefined
    const status = fainted ? 'Kiệt sức' : STATUS_INFO[mon.status as StatusId]?.name ?? null;
    const held = mon.heldItem && ITEMS[mon.heldItem] ? `\nĐang cầm: ${ITEMS[mon.heldItem].name}` : '';
    this.tip.setText(`HP ${Math.ceil(ratio * 100)}%${status ? `  •  ${status}` : ''}${held}`);
    const { y } = this.center(i);
    this.tip.setPosition(LEFT + ROW_W + 8, y).setVisible(true);
  }

  dragMove(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press) return;
    if (!press.ghost) {
      if (state.party.length < 2 || Math.hypot(p.x - press.x, p.y - press.y) < DRAG_START) return;
      const mon = state.party[press.i];
      const key = pixelMon(this.scene, mon.speciesId, '', 28, mon.shiny);
      press.ghost = this.scene.add.image(p.x, p.y, key).setScrollFactor(0).setDepth(DEPTH + 20).setScale(fitScale(this.scene, key, ICON + 6) * hudScale(this.scene)).setAlpha(0.9);
      this.slots[press.i]?.icon.setAlpha(0.25);
      this.tip?.setVisible(false);
    }
    press.ghost.setPosition(p.x, p.y);
    const over = this.slotAt(p.x, p.y);
    this.slots.forEach((s, j) => s.draw(j === press.i, j === over && j !== press.i));
  }

  dragEnd(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    if (!press.ghost) {
      // Bấm (không kéo): mở màn chi tiết nếu vẫn thả chuột trên ô đó
      if (this.slotAt(p.x, p.y) === press.i) this.onPick(press.i);
      return;
    }
    press.ghost.destroy();
    const target = this.slotAt(p.x, p.y);
    if (target >= 0 && target !== press.i) {
      this.onSwap?.(press.i, target);
      return; // đội đổi chỗ: update() vẽ lại cả cột
    }
    this.key = null; // vẽ lại để bỏ mờ / sáng viền
  }

  cancelDrag(): void {
    if (!this.press) return;
    this.press.ghost?.destroy();
    this.press = null;
    this.key = null;
  }
}
