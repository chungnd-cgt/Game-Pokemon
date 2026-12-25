import Phaser from 'phaser';
import { moveNotes } from '../battle/moveInfo.ts';
import { CATEGORY_NAMES, MOVES } from '../data/moves.ts';
import { fitMon, pixelMon } from '../gfx/textures.ts';
import type { Monster, Move, MoveId } from '../types/domain.ts';
import { closeButton, fitText, fixToCamera, followCenter, localX, localY, shade, textStyle, uiX } from './helpers.ts';
import { directionOf, isCancel, isConfirm } from './input.ts';
import type { InputRouter } from './input.ts';
import { typeBadge } from './TypeBadge.ts';

// Cửa sổ "Học chiêu mới": Pokémon đã đủ 4 chiêu muốn học thêm chiêu. Bên trái là hình Pokémon đứng trên bệ, bên phải
// câu hỏi + 4 nút "Quên <chiêu cũ>" (xanh) và nút "Không học" (đỏ), phía dưới là chi tiết chiêu mới (PP, hệ, loại,
// độ chính xác, sức mạnh, mô tả). ↑ / ↓ chọn, Enter xác nhận, X / Esc / nút ✕ là không học.
// open() trả về chiêu sẽ quên, hoặc null nếu không học. Dùng chung cho trận đấu (BattleScene) và bản đồ (WorldScene)

const W = 500;
const H = 420;
const HEADER = 38;
const BTN_H = 36;
const BTN_GAP = 6;
const DETAIL_H = 96;
const C = {
  frame: 0x10151f, bar: 0x161c2c, edge: 0x3d4c72, box: 0x0b0e16,
  blue: 0x2a5aa6, blueHi: 0x3b7be0, red: 0xa83434, redHi: 0xd84a4a,
};
const TEXT = '#e8ecf6';
const DIM = '#9aa6c4';
const ACCENT = '#ffa64d';
const CATEGORY_COLORS = { physical: 0xe06030, special: 0x4a78d8, status: 0x8a90a0 } as const;

/** Pokémon đang học chiêu (Monster hoặc BattleMon) */
export type LearningMon = Pick<Monster, 'name' | 'speciesId' | 'shiny' | 'moves'>;

export interface LearnMoveOptions {
  /** Toạ độ tâm cửa sổ trong khung thiết kế 960x720 */
  x?: number;
  y?: number;
  depth?: number;
  /** Trên bản đồ: ghim vào màn hình, dời theo khung giữa khi màn hình đổi cỡ */
  fixed?: boolean;
}

interface Button {
  bg: Phaser.GameObjects.Graphics;
  value: MoveId | null;
  danger: boolean;
  w: number;
}

export class LearnMovePanel {
  declare scene: Phaser.Scene;
  declare router: InputRouter;
  declare container: Phaser.GameObjects.Container;
  declare buttons: Button[];
  declare index: number;
  declare sprite: Phaser.GameObjects.Image;
  declare bounds: Phaser.Geom.Rectangle;
  declare resolve?: (value: MoveId | null) => void;
  declare done?: boolean;

  constructor(scene: Phaser.Scene, router: InputRouter, mon: LearningMon, moveId: MoveId, opts: LearnMoveOptions = {}) {
    this.scene = scene;
    this.router = router;
    const cx = opts.x ?? 480;
    const cy = opts.y ?? 360;
    this.bounds = new Phaser.Geom.Rectangle(cx - W / 2, cy - H / 2, W, H);
    const c = scene.add.container(cx, cy).setDepth(opts.depth ?? 30);
    this.container = c;
    const move = MOVES[moveId];
    const L = -W / 2;
    const T = -H / 2;

    // Khung: bóng đổ, nền tối, thanh tiêu đề
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(L + 4, T + 7, W, H, 14);
    g.fillStyle(C.frame);
    g.fillRoundedRect(L, T, W, H, 14);
    g.fillStyle(C.bar);
    g.fillRoundedRect(L, T, W, HEADER, { tl: 14, tr: 14, bl: 0, br: 0 });
    g.lineStyle(2, C.edge);
    g.lineBetween(L, T + HEADER, L + W, T + HEADER);
    g.strokeRoundedRect(L + 1, T + 1, W - 2, H - 2, 14);
    c.add(g);
    c.add(scene.add.text(L + 16, T + HEADER / 2, 'Học chiêu mới', textStyle(18, TEXT, { fontStyle: 'bold' })).setOrigin(0, 0.5));
    c.add(closeButton(scene, L + W - 22, T + HEADER / 2, () => this.finish(null), 24));

    // Cột trái: Pokémon đứng trên bệ
    const colX = L + 92;
    const baseY = T + HEADER + 214;
    const plat = scene.add.graphics();
    plat.fillStyle(0x000000, 0.3);
    plat.fillEllipse(colX, baseY + 5, 140, 32);
    plat.fillStyle(0x7cc4e4);
    plat.fillEllipse(colX, baseY, 140, 30);
    plat.fillStyle(0xbfe8f8);
    plat.fillEllipse(colX, baseY - 2, 120, 20);
    plat.lineStyle(2, 0xeaf8ff, 0.9);
    plat.strokeEllipse(colX, baseY - 2, 120, 20);
    c.add(plat);
    const key = pixelMon(scene, mon.speciesId, '', 40, mon.shiny);
    // Đo theo phần có hình (bỏ viền trong suốt của ảnh) để loài nào cũng to rõ, chân đứng giữa bệ
    this.sprite = fitMon(scene.add.image(colX, baseY - 2, key), 136, 'bottom');
    c.add(this.sprite);

    // Cột phải: câu hỏi + các nút
    const rightL = L + 186;
    const rightW = W - 186 - 14;
    const rightX = rightL + rightW / 2;
    let y = T + HEADER + 18;
    c.add(this.richLine([[mon.name, ACCENT], [' muốn học ', TEXT], [move.name, ACCENT], ['.', TEXT]], rightX, y, rightW));
    y += 21;
    c.add(fitText(scene.add.text(rightX, y, 'Quên một chiêu cũ để học chiêu này?', textStyle(14, TEXT)).setOrigin(0.5), rightW, 0.75));
    y += 22;

    const items: { label: string; value: MoveId | null }[] = [
      ...mon.moves.map((m) => ({ label: `Quên ${MOVES[m].name}`, value: m })),
      { label: `Không học ${move.name}`, value: null },
    ];
    this.buttons = items.map((item, i) => {
      const by = y + i * (BTN_H + BTN_GAP);
      const cell = scene.add.container(rightX, by + BTN_H / 2);
      const bg = scene.add.graphics();
      cell.add(bg);
      const label = scene.add.text(-rightW / 2 + 12, 0, item.label, textStyle(16, '#ffffff', { fontStyle: 'bold', stroke: '#0c1830', strokeThickness: 3 })).setOrigin(0, 0.5);
      cell.add(fitText(label, rightW - 24, 0.7));
      const hit = scene.add.zone(0, 0, rightW, BTN_H).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => this.select(i));
      hit.on('pointerdown', () => {
        this.select(i);
        this.confirm();
      });
      cell.add(hit);
      c.add(cell);
      return { bg, value: item.value, danger: item.value === null, w: rightW };
    });

    // Chi tiết chiêu mới
    c.add(this.details(move, L + 12, T + H - 12 - DETAIL_H, W - 24, DETAIL_H));

    this.index = -1;
    this.buttons.forEach((_, i) => this.drawButton(i, false));
    this.select(0);

    if (opts.fixed) {
      fixToCamera(c);
      c.x += uiX(scene);
      followCenter(scene, [c]);
    }
    // Mở ra: hiện dần + phóng nhẹ; Pokémon nhún nhẹ trên bệ
    c.setAlpha(0).setScale(0.94);
    scene.tweens.add({ targets: c, alpha: 1, scale: 1, duration: 180, ease: 'Back.Out' });
    scene.tweens.add({ targets: this.sprite, y: this.sprite.y - 5, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }

  // Một dòng chữ nhiều màu, canh giữa tại x; dài quá maxW thì thu nhỏ cả dòng
  richLine(parts: [string, string][], x: number, y: number, maxW: number): Phaser.GameObjects.Container {
    const line = this.scene.add.container(x, y);
    let cursor = 0;
    for (const [s, color] of parts) {
      const t = this.scene.add.text(cursor, 0, s, textStyle(15, color, { fontStyle: 'bold' })).setOrigin(0, 0.5);
      line.add(t);
      cursor += t.width;
    }
    for (const t of line.list as Phaser.GameObjects.Text[]) t.x -= cursor / 2;
    if (cursor > maxW) line.setScale(maxW / cursor);
    return line;
  }

  // Khung chi tiết chiêu: tên, PP, hệ + loại, độ chính xác, sức mạnh (trái) và mô tả hiệu ứng (phải)
  details(m: Move, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
    const { scene } = this;
    const box = scene.add.container(x, y);
    const g = scene.add.graphics();
    g.fillStyle(C.box);
    g.fillRoundedRect(0, 0, w, h, 10);
    g.lineStyle(2, C.edge);
    g.strokeRoundedRect(1, 1, w - 2, h - 2, 10);
    box.add(g);
    const leftW = 276;
    box.add(fitText(scene.add.text(12, 8, m.name, textStyle(19, '#ffffff', { fontStyle: 'bold' })), leftW - 80, 0.7));
    box.add(scene.add.text(leftW - 6, 11, `PP ${m.pp}`, textStyle(15, TEXT, { fontStyle: 'bold' })).setOrigin(1, 0));
    const labelY = 42;
    const valueY = 72;
    const label = (lx: number, s: string, origin = 0.5) => box.add(scene.add.text(lx, labelY, s, textStyle(11, DIM, { fontStyle: 'bold' })).setOrigin(origin, 0));
    const value = (vx: number, s: string) => box.add(scene.add.text(vx, valueY, s, textStyle(16, TEXT, { fontStyle: 'bold' })).setOrigin(0.5));
    // Hệ + loại chiêu (Vật lý / Đặc biệt / Trạng thái)
    label(12, 'Hệ / Loại', 0);
    const badge = typeBadge(scene, 12, valueY, m.type, { size: 11 });
    const cat = scene.add.text(badge.x + badge.badgeWidth / 2 + 12, valueY, CATEGORY_NAMES[m.category], textStyle(11, '#ffffff', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    const pill = scene.add.graphics();
    pill.fillStyle(shade(CATEGORY_COLORS[m.category], -30));
    pill.fillRoundedRect(cat.x - 6, valueY - 8, cat.width + 12, 18, 9);
    pill.fillStyle(CATEGORY_COLORS[m.category]);
    pill.fillRoundedRect(cat.x - 6, valueY - 9, cat.width + 12, 18, 9);
    box.add([badge, pill, cat]);
    const accX = 180;
    const powX = 244;
    label(accX, 'Chính xác');
    value(accX, m.accuracy ? `${m.accuracy}` : '—');
    label(powX, 'Sức mạnh');
    value(powX, String(m.power || (m.fixedDamage || m.weightPower ? '?' : '—')));
    // Vạch ngăn + mô tả
    g.lineStyle(1, C.edge, 0.8);
    g.lineBetween(leftW + 6, 10, leftW + 6, h - 10);
    const notes = moveNotes(m);
    const desc = notes.length ? notes.join(' • ') : m.category === 'status' ? 'Chiêu hỗ trợ.' : 'Không có hiệu ứng phụ.';
    const descW = w - leftW - 24;
    const t = scene.add.text(leftW + 12 + descW / 2, h / 2, desc, textStyle(13, TEXT, { align: 'center', wordWrap: { width: descW }, lineSpacing: 2 })).setOrigin(0.5);
    if (t.height > h - 14) t.setScale((h - 14) / t.height);
    box.add(t);
    return box;
  }

  drawButton(i: number, selected: boolean): void {
    const b = this.buttons[i];
    const { bg, w } = b;
    const h = BTN_H;
    const base = b.danger ? (selected ? C.redHi : C.red) : (selected ? C.blueHi : C.blue);
    bg.clear();
    bg.fillStyle(shade(base, -35));
    bg.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, 8);
    bg.fillStyle(base);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    bg.fillStyle(0xffffff, selected ? 0.18 : 0.1);
    bg.fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h * 0.42, 6);
    bg.lineStyle(2, selected ? 0xffffff : shade(base, 30), selected ? 1 : 0.7);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
  }

  select(i: number): void {
    if (i === this.index) return;
    if (this.index >= 0) this.drawButton(this.index, false);
    this.index = i;
    this.drawButton(i, true);
  }

  open(): Promise<MoveId | null> {
    // Bỏ qua lần bấm phím / chuột đã mở ra cửa sổ này
    const openedAt = performance.now();
    return new Promise((resolve) => {
      this.resolve = resolve;
      this.router.set(
        (e) => e.timeStamp >= openedAt && this.handleKey(e),
        // Bấm ra ngoài cửa sổ không đóng: lựa chọn này quan trọng, phải bấm nút hẳn hoi
        (p) => p.downTime >= openedAt && this.bounds.contains(localX(this.scene, p), localY(this.scene, p)),
      );
    });
  }

  handleKey(e: KeyboardEvent): void {
    const n = this.buttons.length;
    const dir = directionOf(e);
    if (dir === 'up') this.select((this.index - 1 + n) % n);
    else if (dir === 'down') this.select((this.index + 1) % n);
    else if (isConfirm(e)) this.confirm();
    else if (isCancel(e)) this.finish(null);
  }

  confirm(): void {
    this.finish(this.buttons[this.index].value);
  }

  finish(value: MoveId | null): void {
    if (this.done) return;
    this.done = true;
    this.router.clear();
    this.scene.tweens.killTweensOf([this.container, this.sprite]);
    this.container.destroy();
    this.resolve?.(value);
  }
}
