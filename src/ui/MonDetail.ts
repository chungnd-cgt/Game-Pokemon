import type Phaser from 'phaser';
import { ABILITIES } from '../data/abilities.ts';
import { ITEMS } from '../data/items.ts';
import { MOVES } from '../data/moves.ts';
import { SPECIES } from '../data/monsters.ts';
import { NATURES } from '../data/natures.ts';
import { regionName } from '../data/regions.ts';
import { STAT_NAMES } from '../data/stats.ts';
import { TYPES } from '../data/types.ts';
import { HAPPINESS_MAX, expProgress, expToReach } from '../game/monster.ts';
import { takeHeldItem } from '../game/heldItems.ts';
import { playerName, state } from '../game/state.ts';
import { GBA_MON, fitScale, pixelMon } from '../gfx/textures.ts';
import { GENDER, closeButton, fitText, fixToCamera, hpColor, monTag, textStyle } from './helpers.ts';
import { shinyGap, shinyMark } from './shinyMark.ts';
import { typeBadges } from './TypeBadge.ts';
import { moveTipBuilder } from './BattlePanel.ts';
import { CARD, STRIP_H, section, strip } from './monCard.ts';
import { FloatWindow } from './Windows.ts';
import type { WindowManager } from './Windows.ts';
import type { PointLike, TextStyle } from './helpers.ts';
import type { Gender, Item, ItemId, Monster, MoveId, StatKey } from '../types/domain.ts';

// Bảng chi tiết một Pokémon trong đội: cửa sổ nổi gọn (ui/Windows.ts), bấm vào Pokémon ở cột đội hình là mở (bấm Pokémon
// trong Hộp Pokémon ở PC cũng mở bảng này cho con đó).
//  - Dải tiêu đề: tên (chữ S vàng nếu shiny), giới tính, cấp, ✕. Kéo dải này để dời cửa sổ
//  - Mỗi mục có dải tiêu đề tối, đuôi sọc chéo (strip)
//  - Trái: mặt cười + thanh thân thiết (cam, ngắn), số máu, thanh HP, thanh EXP (ngắn hơn HP, dài hơn thân thiết), mục
//    Kinh nghiệm: hiện có (đã tích được trong cấp hiện tại) / còn thiếu (để lên cấp sau); mục Chiêu thức và PP
//  - Giữa: Đặc tính, Tính cách, OT (huấn luyện viên gốc, đi theo Pokémon cả khi đổi cho người khác)
//  - Phải: ô đồ cầm (chỉ icon), hình Pokémon trên bệ, loại bóng đã bắt (mon.ball) bên cạnh, hệ; bảng chỉ số: giá trị,
//    IV (vàng), EV (xanh dương); chỉ số tính cách tăng tô xanh lá, giảm tô đỏ
//  - Ô đồ cầm: kéo vật phẩm từ túi đồ thả vào là cho cầm (WorldScene); kéo món đang cầm ra ngoài ô là cất vào túi
//  - Chiêu thức: kéo một chiêu thả lên chiêu khác là hai chiêu đổi chỗ cho nhau (thứ tự trong trận cũng đổi; đang đấu thì
//    không đổi được). Rê chuột lên chiêu (điện thoại: chạm) thì hiện chi tiết: hệ, loại, sức mạnh, độ chính xác, hiệu ứng
//  - Thao tác bằng chuột (đổi Pokémon: bấm con khác ở cột đội hình); đóng bằng nút ✕
// Toạ độ theo khung thiết kế 960x720

// Bố cục vẽ ở cỡ 500 x 296 rồi co cả cửa sổ lại SCALE lần (khoảng 415 x 245 trên khung thiết kế)
const W = 500;
const H = 296;
const SCALE = 0.83;
const X0 = 480 - W / 2;
const Y0 = 150;
const HEAD = 32;
// Nền cửa sổ xám xanh, các mục nền đen, dải tiêu đề cắt xéo (ui/monCard.ts)
const C = { ...CARD, box: CARD.section, boxEdge: CARD.sectionEdge };
const HELD = { x: X0 + W - 48, y: Y0 + HEAD + 8, size: 38 };
const STAT_ORDER: StatKey[] = ['atk', 'def', 'speed', 'spAtk', 'spDef', 'hp'];
const DRAG_START = 6;
// Hàng chiêu thức: cao ROW_H, cách nhau ROW_STEP; khung chi tiết chiêu rộng TIP_W
const ROW_H = 22;
const ROW_STEP = 25;
const TIP_W = 230;

/** Pokémon theo vị trí: số = thứ tự trong đội, { box: i } = ô i trong PC */
export type MonRef = number | { box: number };
/** ghostDepth: depth icon đồ cầm đang kéo • heldLocked(): câu báo nếu lúc này không được lấy đồ cầm ra, hoặc null
 * movesLocked(): câu báo nếu lúc này không được đổi thứ tự chiêu (đang đấu), hoặc null */
export interface MonDetailOptions {
  ghostDepth?: number;
  heldLocked?: () => string | null;
  movesLocked?: () => string | null;
}

/** Một hàng chiêu thức đang vẽ (row: container dời được khi kéo) */
interface MoveRow {
  row: Phaser.GameObjects.Container;
  y: number;
  id: MoveId;
}

// Pokémon theo vị trí: số = thứ tự trong đội, { box: i } = ô i trong PC
export const monOfRef = (ref: MonRef): Monster | null => (typeof ref === 'number' ? state.party[ref] : state.storage[ref?.box]) ?? null;
export const sameMonRef = (a: MonRef | null | undefined, b: MonRef | null | undefined): boolean => (typeof a === 'number' || typeof b === 'number' ? a === b : a?.box === b?.box);

export class MonDetail {
  declare manager: WindowManager;
  declare scene: Phaser.Scene;
  declare opts: MonDetailOptions;
  declare index: MonRef;
  declare win: FloatWindow;
  declare page: Phaser.GameObjects.Container;
  declare onMove: (p: Phaser.Input.Pointer) => void;
  declare onUp: (p: Phaser.Input.Pointer) => void;
  declare key?: string;
  /** Đang nhấn món đang cầm (ghost: icon nổi theo con trỏ khi đã kéo) */
  declare press?: { id: ItemId; x: number; y: number; ghost: Phaser.GameObjects.Image | null } | null;
  declare noteText?: Phaser.GameObjects.Text;
  declare noteTimer?: Phaser.Time.TimerEvent;
  declare heldOn?: boolean;
  declare heldG?: Phaser.GameObjects.Graphics;
  declare heldIcon?: Phaser.GameObjects.Image | null;
  declare moveRows: MoveRow[];
  /** Đang nhấn một chiêu (from: thứ tự chiêu; dragging: đã kéo đi; to: chỗ sẽ thả) */
  declare movePress?: { from: number; y: number; dragging: boolean; to: number } | null;
  declare moveMark?: Phaser.GameObjects.Graphics;
  declare tip?: Phaser.GameObjects.Container | null;
  declare tipIndex?: number;
  /** Vùng chiêu thức (toạ độ trong cửa sổ): x, rộng, đỉnh hàng đầu */
  declare moveBox?: { x: number; w: number; y: number };

  // index: Pokémon thứ mấy trong đội, hoặc { box: i } (Pokémon ô i trong PC, state.storage; mở từ Hộp Pokémon)
  // opts.ghostDepth: depth của icon đồ cầm đang kéo
  // opts.heldLocked(): câu báo nếu lúc này không được lấy đồ cầm ra (đang đấu), hoặc null
  constructor(manager: WindowManager, index: MonRef, opts: MonDetailOptions = {}) {
    this.manager = manager;
    this.scene = manager.scene;
    this.opts = opts;
    this.index = index;
    this.win = new FloatWindow(manager, {
      id: 'mon', rect: { x: X0, y: Y0, w: W, h: H }, dragRect: { x: X0, y: Y0, w: W - 40, h: HEAD },
      onClose: () => this.cleanup(), scale: SCALE,
    });
    this.page = this.win.add(this.scene.add.container(0, 0));
    this.onMove = (p) => this.dragMove(p);
    this.onUp = (p) => this.dragEnd(p);
    this.scene.input.on('pointermove', this.onMove);
    this.scene.input.on('pointerup', this.onUp);
    this.render();
    manager.open(this.win);
  }

  get mon(): Monster | null {
    return monOfRef(this.index);
  }

  // Xem Pokémon khác (bấm vào con khác ở cột đội hình khi bảng đang mở)
  show(index: MonRef): void {
    this.index = index;
    this.render();
  }

  // Mỗi khung hình: máu / cấp / đồ cầm / đội hình đổi thì vẽ lại
  update(): void {
    // Pokémon trong PC: bị chuyển đi / thả rồi thì đóng
    if (typeof this.index !== 'number') {
      if (!this.mon) return this.win.close();
    } else {
      if (!state.party.length) return this.win.close();
      if (this.index >= state.party.length) this.index = state.party.length - 1;
    }
    const m = this.mon;
    if (detailKey(m!) !== this.key) this.render(); // hai nhánh trên đã bảo đảm có Pokémon
  }

  cleanup(): void {
    this.scene.input.off('pointermove', this.onMove);
    this.scene.input.off('pointerup', this.onUp);
    this.press?.ghost?.destroy();
    this.noteTimer?.remove();
  }

  // Điểm p (con trỏ) nằm trên ô đồ cầm không
  overHeld(p: PointLike): boolean {
    const { x, y } = this.win.local(p);
    return x >= HELD.x - 6 && x <= HELD.x + HELD.size + 6 && y >= HELD.y - 6 && y <= HELD.y + HELD.size + 6;
  }

  // Sáng ô đồ cầm khi đang kéo vật phẩm từ túi tới
  highlightHeld(on: boolean): void {
    if (this.heldOn === on) return;
    this.heldOn = on;
    this.drawHeldBox();
  }

  // Báo ngắn dưới đáy cửa sổ
  note(text: string): void {
    this.noteText?.destroy();
    this.noteTimer?.remove();
    this.noteText = this.win.add(this.scene.add.text(X0 + W / 2, Y0 + H - 10, text, textStyle(13, '#ffffff', {
      fontStyle: 'bold', backgroundColor: 'rgba(30,110,70,0.95)', padding: { x: 10, y: 4 },
    })).setOrigin(0.5, 1));
    this.noteTimer = this.scene.time.delayedCall(1800, () => this.noteText?.destroy());
  }

  // ---------- Kéo món đang cầm ra ngoài: cất vào túi ----------

  dragMove(p: Phaser.Input.Pointer): void {
    if (this.movePress) return this.moveDrag(p);
    const press = this.press;
    if (!press || !p.isDown) return;
    if (!press.ghost) {
      if (Math.hypot(p.x - press.x, p.y - press.y) < DRAG_START) return;
      const icon = ITEMS[press.id].icon;
      press.ghost = this.scene.add.image(p.x, p.y, icon).setScale(fitScale(this.scene, icon, 40)).setScrollFactor(0)
        .setDepth(this.opts.ghostDepth ?? 120);
      this.heldIcon?.setAlpha(0.3);
    }
    press.ghost.setPosition(p.x, p.y);
  }

  dragEnd(p: Phaser.Input.Pointer): void {
    if (this.movePress) return this.moveDrop();
    const press = this.press;
    this.press = null;
    if (!press?.ghost) return;
    press.ghost.destroy();
    const mon = this.mon;
    if (!this.overHeld(p) && mon?.heldItem === press.id) {
      const id = takeHeldItem(mon);
      this.note(id ? `Đã cất ${ITEMS[id].name} vào túi` : 'Túi đã đầy món này, không cất được');
    }
    this.render();
  }

  // ---------- Kéo đổi chỗ chiêu thức, chi tiết chiêu ----------

  // Nhấn vào hàng chiêu thứ i
  movePressAt(i: number, p: Phaser.Input.Pointer): void {
    if (p.rightButtonDown()) return;
    this.movePress = { from: i, y: this.win.local(p).y, dragging: false, to: i };
  }

  moveDrag(p: Phaser.Input.Pointer): void {
    const press = this.movePress!;
    const rows = this.moveRows;
    const r = rows[press.from];
    if (!p.isDown || !r?.row.active || !this.moveBox) return;
    const dy = this.win.local(p).y - press.y;
    if (!press.dragging) {
      if (Math.abs(dy) < DRAG_START) return;
      const locked = this.opts.movesLocked?.();
      if (locked) {
        this.movePress = null;
        return this.note(locked);
      }
      press.dragging = true;
      this.hideTip();
      this.page.bringToTop(r.row);
      r.row.setAlpha(0.9);
    }
    // Hàng đang kéo đi theo con trỏ (trong vùng chiêu thức), chỗ thả: hàng gần tâm hàng đang kéo nhất
    const maxDy = (rows.length - 1) * ROW_STEP;
    const off = Math.max(-press.from * ROW_STEP, Math.min(maxDy - press.from * ROW_STEP, dy));
    r.row.setY(off);
    press.to = Math.max(0, Math.min(rows.length - 1, Math.round(press.from + off / ROW_STEP)));
    // Xem trước: chiêu ở chỗ thả trượt về chỗ trống của chiêu đang kéo (đúng như sau khi đổi chỗ)
    rows.forEach((o, j) => {
      if (j !== press.from && o.row.active) o.row.setY(j === press.to ? (press.from - press.to) * ROW_STEP : 0);
    });
    this.drawMoveMark(press.to !== press.from ? press.to : -1);
  }

  moveDrop(): void {
    const press = this.movePress!;
    this.movePress = null;
    const mon = this.mon;
    if (!press.dragging) {
      // Chạm (không kéo): hiện / ẩn chi tiết chiêu (điện thoại không rê chuột được)
      if (this.tipIndex === press.from) this.hideTip();
      else this.showTip(press.from);
      return;
    }
    if (mon && press.to !== press.from && mon.moves[press.from] && mon.moves[press.to]) {
      const moves = [...mon.moves];
      [moves[press.from], moves[press.to]] = [moves[press.to], moves[press.from]];
      mon.moves = moves;
      this.note(`Đã đổi chỗ ${MOVES[moves[press.to]].name} và ${MOVES[moves[press.from]].name}`);
    }
    this.render();
  }

  // Viền sáng hàng chiêu sẽ đổi chỗ (-1: bỏ)
  drawMoveMark(i: number): void {
    const g = this.moveMark;
    const box = this.moveBox;
    if (!g?.active || !box) return;
    g.clear();
    if (i < 0) return;
    g.lineStyle(2, 0xffd860);
    g.strokeRoundedRect(box.x - 1, box.y + i * ROW_STEP - 1, box.w + 2, ROW_H + 2, 6);
  }

  // Chi tiết chiêu thứ i: khung cạnh vùng chiêu thức (bên phải cửa sổ, sát mép màn hình thì sang trái)
  showTip(i: number): void {
    const mon = this.mon;
    const id = mon?.moves[i];
    const m = id ? MOVES[id] : null;
    const box = this.moveBox;
    if (!m || !box || this.movePress?.dragging) return;
    this.hideTip();
    const { scene } = this;
    const c = this.add(scene.add.container(0, 0));
    const g = scene.add.graphics();
    c.add(g);
    const pad = 12;
    const name = scene.add.text(pad, 10, m.name, textStyle(15, '#ffffff', { fontStyle: 'bold' }));
    fitText(name, TIP_W - 110, 0.7);
    c.add(name);
    for (const b of typeBadges(scene, TIP_W - pad, 20, [m.type], { size: 10 })) c.add(b.setX(TIP_W - pad - b.badgeWidth / 2));
    const pp = mon!.pp?.[id!] ?? 0;
    c.add(scene.add.text(pad, 32, `PP ${pp}/${m.pp}`, textStyle(12, '#9aa6c4', { fontStyle: 'bold' })));
    const body = scene.add.container(0, 46);
    c.add(body);
    const h = 46 + moveTipBuilder(scene, m, null)(body, TIP_W);
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(3, 5, TIP_W, h, 8);
    g.fillStyle(0x0b0e16, 0.97);
    g.fillRoundedRect(0, 0, TIP_W, h, 8);
    g.lineStyle(2, TYPES[m.type].color);
    g.strokeRoundedRect(1, 1, TIP_W - 2, h - 2, 8);
    // Bên phải cửa sổ; tràn mép phải màn hình thì sang bên trái
    let x = X0 + W + 8;
    const right = this.win.screen({ x: x + TIP_W, y: 0, w: 0, h: 0 }).x;
    if (right > scene.scale.width - 4) x = X0 - 8 - TIP_W;
    const rowY = box.y + i * ROW_STEP + ROW_H / 2;
    c.setPosition(x, Math.max(Y0, Math.min(Y0 + H - h, rowY - h / 2)));
    fixToCamera(c);
    this.tip = c;
    this.tipIndex = i;
  }

  hideTip(): void {
    this.tip?.destroy();
    this.tip = null;
    this.tipIndex = -1;
  }

  // ---------- Vẽ ----------

  add<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.page.add(o);
    return o;
  }

  text(x: number, y: number, str: string, size: number, color: string = C.text, extra: TextStyle = {}): Phaser.GameObjects.Text {
    return this.add(this.scene.add.text(x, y, str, textStyle(size, color, extra)));
  }

  // Dải tiêu đề mục (ngắn, đuôi cắt xéo + lát mỏng phía trước) nằm trong ô mục nền đen (x, y: góc ô; w, h: cỡ ô)
  strip(x: number, y: number, w: number, label: string, h = 0): void {
    if (h) section(this.add(this.scene.add.graphics()), x - 4, y - 4, w + 8, h);
    strip(this.scene, (o) => this.add(o), x, y, w, label);
  }

  drawHeldBox(): void {
    const g = this.heldG;
    if (!g?.active) return;
    const { x, y, size } = HELD;
    g.clear();
    g.fillStyle(this.heldOn ? 0x2e3b60 : 0x0e1322);
    g.fillRoundedRect(x, y, size, size, 8);
    g.lineStyle(2, this.heldOn ? 0xffd860 : C.boxEdge);
    g.strokeRoundedRect(x + 1, y + 1, size - 2, size - 2, 8);
  }

  render(): void {
    const mon = this.mon;
    if (!mon) return;
    const { scene } = this;
    this.page.removeAll(true);
    this.tip = null;
    this.tipIndex = -1;
    this.key = detailKey(mon);
    const species = SPECIES[mon.speciesId];
    const nature = NATURES[mon.nature];

    // Khung + dải tiêu đề
    const g = this.add(scene.add.graphics());
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(X0 + 4, Y0 + 6, W, H, 12);
    g.fillStyle(C.frame);
    g.fillRoundedRect(X0, Y0, W, H, 12);
    g.fillStyle(C.head);
    g.fillRoundedRect(X0, Y0, W, HEAD, { tl: 12, tr: 12, bl: 0, br: 0 });
    g.lineStyle(2, C.edge);
    g.strokeRoundedRect(X0 + 1, Y0 + 1, W - 2, H - 2, 11);
    g.lineBetween(X0 + 2, Y0 + HEAD, X0 + W - 2, Y0 + HEAD);
    const cy = Y0 + HEAD / 2;
    this.add(scene.add.image(X0 + 18, cy, 'ball').setScale(fitScale(scene, 'ball', 16)));
    let nx = X0 + 32;
    if (mon.shiny) {
      const mark = this.add(shinyMark(scene, nx, cy, 16).setOrigin(0, 0.5));
      nx += mark.width + shinyGap(16);
    }
    const name = this.text(nx, cy, mon.name, 16, '#ffffff', { fontStyle: 'bold' }).setOrigin(0, 0.5);
    fitText(name, 200, 0.75);
    let hx = name.x + name.displayWidth + 6;
    // Không có giới tính (null): tra ra undefined
    const gender: { symbol: string; color: string } | undefined = GENDER[mon.gender as Gender];
    if (gender) {
      const gt = this.text(hx, cy, gender.symbol, 15, gender.color, { fontStyle: 'bold' }).setOrigin(0, 0.5);
      hx += gt.width + 5;
    }
    const lv = this.text(hx, cy + 1, `Lv. ${mon.level}`, 13, '#c8d2ea', { fontStyle: 'bold' }).setOrigin(0, 0.5);
    // Vùng (nơi bắt, data/regions.ts) trên dải tiêu đề: ghi thẳng tên vùng, không nền
    const regionW = 120;
    const rgx = Math.max(lv.x + lv.width + 14, X0 + W / 2 - 10);
    fitText(this.text(rgx + regionW / 2, cy, regionName(mon.region), 13, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5), regionW - 12, 0.7);
    closeButton(scene, X0 + W - 20, cy, () => this.win.close(), 22).forEach((o) => this.add(o));

    const top = Y0 + HEAD + 8;
    // Trái trên: mặt cười + thanh thân thiết (ngắn) + số máu, thanh HP, thanh EXP (đều mảnh)
    const lx = X0 + 10;
    const lw = 180;
    const bars = this.add(scene.add.graphics());
    const happy = Math.max(0, Math.min(1, (mon.happiness ?? 0) / HAPPINESS_MAX));
    drawFace(bars, lx + 7, top + 7, happy);
    const fw = 70;
    bars.fillStyle(0x0a0e1a);
    bars.fillRoundedRect(lx + 18, top + 5, fw, 4, 2);
    if (happy > 0) {
      bars.fillStyle(0xf09030);
      bars.fillRoundedRect(lx + 18, top + 5, Math.max(4, fw * happy), 4, 2);
    }
    const ratio = Math.max(0, Math.min(1, mon.hp / mon.maxHp));
    this.text(lx + lw, top + 7, `${Math.max(0, mon.hp)}/${mon.maxHp}`, 11, ratio > 0.5 ? '#78e098' : '#ffffff', { fontStyle: 'bold' }).setOrigin(1, 0.5);
    bars.fillStyle(0x0a0e1a);
    bars.fillRoundedRect(lx, top + 17, lw, 5, 2.5);
    if (ratio > 0) {
      bars.fillStyle(hpColor(ratio));
      bars.fillRoundedRect(lx, top + 17, Math.max(4, lw * ratio), 5, 2.5);
    }
    // Thanh EXP: ngắn hơn thanh HP, dài hơn thanh thân thiết
    const exp = Math.max(0, Math.min(1, expProgress(mon)));
    const ew = Math.round((fw + lw) / 2);
    bars.fillStyle(0x0a0e1a);
    bars.fillRoundedRect(lx, top + 26, ew, 3, 1.5);
    if (exp > 0) {
      bars.fillStyle(0x48a8f0);
      bars.fillRoundedRect(lx, top + 26, Math.max(3, ew * exp), 3, 1.5);
    }
    const tag = monTag(scene, lx + lw, top + 28, mon, 9);
    if (tag) this.add(tag.setOrigin(1, 0.5));

    // Kinh nghiệm — Hiện có: EXP đã tích được trong cấp hiện tại • Còn thiếu: EXP cần thêm để lên cấp sau
    this.strip(lx, top + 38, lw, 'Kinh nghiệm', 64);
    const maxed = mon.level >= 100;
    const have = maxed ? 0 : Math.max(0, mon.exp - expToReach(mon, mon.level));
    const toNext = maxed ? 0 : Math.max(0, expToReach(mon, mon.level + 1) - mon.exp);
    for (const [i, [label, value]] of ([['Hiện có', have], ['Còn thiếu', toNext]] satisfies [string, number][]).entries()) {
      const y = top + 60 + i * 17;
      this.text(lx + 4, y, label, 11, C.text);
      this.text(lx + lw - 16, y, String(value), 11, '#ffffff', { fontStyle: 'bold' }).setOrigin(1, 0);
      this.text(lx + lw, y + 1, 'XP', 9, '#58b8f0', { fontStyle: 'bold' }).setOrigin(1, 0);
    }

    // Giữa: Đặc tính, Tính cách, OT (dải tiêu đề + giá trị)
    const mx = lx + lw + 10;
    const mw = 120;
    const info = [
      ['Đặc tính', ABILITIES[mon.ability]?.name ?? '—'],
      ['Tính cách', nature?.name ?? '—'],
      ['OT', mon.ot ?? playerName()],
    ];
    info.forEach(([label, value], i) => {
      const y = top + i * 38 + 3;
      section(this.add(this.scene.add.graphics()), mx - 4, y - 3, mw + 8, 36);
      this.strip(mx, y, mw, label);
      fitText(this.text(mx + 4, y + STRIP_H + 1, value, 12, '#ffffff', { fontStyle: 'bold' }), mw - 8, 0.7);
    });

    // Phải: ô đồ cầm, hình Pokémon trên bệ, loại bóng đã bắt bên cạnh, hệ
    const rx = mx + mw + 6;
    const rw = X0 + W - 10 - rx;
    const pcx = rx + (rw - HELD.size) / 2 + 4;
    const plat = this.add(scene.add.graphics());
    plat.fillStyle(0x58a8e8, 0.35);
    plat.fillEllipse(pcx, top + 80, 96, 22);
    plat.fillStyle(0xbfe0ff, 0.6);
    plat.fillEllipse(pcx, top + 77, 80, 14);
    const key = pixelMon(scene, mon.speciesId, '', GBA_MON, mon.shiny);
    this.add(scene.add.image(pcx, top + 82, key).setOrigin(0.5, 1).setScale(fitScale(scene, key, 66)).setAlpha(mon.hp > 0 ? 1 : 0.5));
    for (const b of typeBadges(scene, pcx, top + 99, species.types, { size: 10, align: 'center' })) this.add(b);
    const ball = ITEMS[mon.ball ?? 'ball'] ?? ITEMS.ball;
    if (ball?.icon && scene.textures.exists(ball.icon)) {
      this.add(scene.add.image(HELD.x + HELD.size / 2, top + 64, ball.icon).setScale(fitScale(scene, ball.icon, 24)).setAlpha(0.55));
    }
    this.heldG = this.add(scene.add.graphics());
    this.drawHeldBox();
    this.heldIcon = null;
    // Không cầm đồ (null): tra ra undefined
    const held: Item | undefined = ITEMS[mon.heldItem as ItemId];
    const { x: hx0, y: hy0, size } = HELD;
    if (held) {
      this.heldIcon = this.add(scene.add.image(hx0 + size / 2, hy0 + size / 2, held.icon).setScale(fitScale(scene, held.icon, 26)));
      this.heldIcon.setInteractive({ useHandCursor: true });
      this.heldIcon.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (p.rightButtonDown()) return;
        // Lúc không được đổi đồ cầm (đang đấu): báo, không cho kéo ra
        const locked = this.opts.heldLocked?.();
        if (locked) return this.note(locked);
        this.press = { id: mon.heldItem!, x: p.x, y: p.y, ghost: null }; // có held: đang cầm đồ
      });
    }

    // Dưới trái: chiêu thức (rộng)
    // Ô Chiêu thức và ô chỉ số cùng đỉnh (by - 4), cùng đáy (Y0 + H - 8)
    const by = top + 118;
    const mw2 = 306;
    const boxBottom = Y0 + H - 8;
    this.strip(lx, by, mw2, 'Chiêu thức', boxBottom - (by - 4));
    // Mỗi chiêu một hàng (container riêng để kéo đi được); vùng bấm phủ cả hàng: rê chuột xem chi tiết, kéo để đổi chỗ
    const rowTop = by + STRIP_H + 5;
    this.moveBox = { x: lx, w: mw2, y: rowTop };
    this.movePress = null;
    this.moveRows = [];
    this.moveMark = this.add(scene.add.graphics());
    mon.moves.forEach((id, i) => {
      const m = MOVES[id];
      if (!m) return;
      const y = rowTop + i * ROW_STEP;
      const row = this.add(scene.add.container(0, 0));
      const mg = scene.add.graphics();
      mg.fillStyle(TYPES[m.type].color, 0.16);
      mg.fillRoundedRect(lx, y, mw2, ROW_H, 5);
      mg.fillStyle(TYPES[m.type].color);
      mg.fillRoundedRect(lx, y, 4, ROW_H, { tl: 5, bl: 5, tr: 0, br: 0 });
      const name = scene.add.text(lx + 11, y + 11, m.name, textStyle(12, '#ffffff', { fontStyle: 'bold' })).setOrigin(0, 0.5);
      fitText(name, mw2 - 80, 0.75);
      const pp = mon.pp?.[id] ?? 0;
      const ppText = scene.add.text(lx + mw2 - 8, y + 11, `${pp}/${m.pp}`, textStyle(11, pp === 0 ? C.down : '#c8d2ea', { fontStyle: 'bold' })).setOrigin(1, 0.5);
      const zone = scene.add.zone(lx, y, mw2, ROW_H).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => !this.movePress && this.showTip(i));
      zone.on('pointerout', () => !this.movePress && this.tipIndex === i && this.hideTip());
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => this.movePressAt(i, p));
      row.add([mg, name, ppText, zone]);
      this.moveRows.push({ row, y, id });
    });

    // Dưới phải: chỉ số — giá trị, IV (vàng), EV (xanh dương); tên chỉ số tô theo tính cách
    const sx = lx + mw2 + 10;
    const sw = X0 + W - 10 - sx;
    section(this.add(scene.add.graphics()), sx, by - 4, sw, boxBottom - (by - 4));
    const cols = [sx + sw - 70, sx + sw - 40, sx + sw - 8];
    STAT_ORDER.forEach((k, i) => {
      const y = by + 3 + i * 18.5;
      const color = nature?.up === k ? C.up : nature?.down === k ? C.down : C.text;
      this.text(sx + 8, y, STAT_NAMES[k], 12, color, { fontStyle: 'bold' });
      this.text(cols[0], y, String(k === 'hp' ? mon.maxHp : mon[k]), 12, '#ffffff', { fontStyle: 'bold' }).setOrigin(1, 0);
      this.text(cols[1], y, String(mon.ivs[k]).padStart(2, '0'), 12, mon.ivs[k] === 31 ? C.up : C.gold, { fontStyle: 'bold' }).setOrigin(1, 0);
      this.text(cols[2], y, String(mon.evs[k]).padStart(3, '0'), 12, '#58b8f0', { fontStyle: 'bold' }).setOrigin(1, 0);
    });
    fixToCamera(this.page);
  }
}

// Đổi khi máu / cấp / EXP / đồ cầm / trạng thái / tên / chiêu / PP / thân thiết đổi: vẽ lại bảng
const detailKey = (m: Monster) => [m.uid, m.hp, m.maxHp, m.level, m.exp, m.heldItem, m.status, m.name, m.happiness, m.ball, m.moves.join(),
  m.moves.map((id) => m.pp[id]).join()].join(':');

// Mặt cười nhỏ cạnh thanh thân thiết (cười tươi khi thân, mếu khi chưa thân)
function drawFace(g: Phaser.GameObjects.Graphics, x: number, y: number, ratio: number): void {
  g.fillStyle(0xffd860);
  g.fillCircle(x, y, 6);
  g.lineStyle(1.2, 0x5a4010);
  g.strokeCircle(x, y, 6);
  g.fillStyle(0x3a2a10);
  g.fillCircle(x - 2, y - 1.6, 1);
  g.fillCircle(x + 2, y - 1.6, 1);
  g.beginPath();
  if (ratio >= 0.4) g.arc(x, y + 0.4, 3, 0.15 * Math.PI, 0.85 * Math.PI, false);
  else g.arc(x, y + 4.2, 2.6, 1.2 * Math.PI, 1.8 * Math.PI, false);
  g.strokePath();
}
