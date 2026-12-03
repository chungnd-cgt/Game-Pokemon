import type Phaser from 'phaser';
import { BADGES, BADGE_COUNT } from '../data/badges.ts';
import { formatMoney } from '../data/items.ts';
import { itemCount, playerName, state } from '../game/state.ts';
import { closeButton, followCenter, textStyle } from './helpers.ts';
import { FloatWindow } from './Windows.ts';
import type { WindowManager } from './Windows.ts';
import type { Pinnable } from './helpers.ts';
import type { InputRouter } from './input.ts';
import { iconUnit } from '../gfx/textures.ts';
import { LOOKS } from '../data/characterLooks.ts';
import { CHAR_PIX } from '../gfx/player.ts';
import { LH, characterPixels } from '../gfx/playerArt.ts';
import { addCanvasTexture, makeCanvas, scale2x, upscaleCanvas } from '../gfx/pixel.ts';
import { matches } from '../game/keybinds.ts';

const W = 640;
const FULL_H = 380;
const PANEL = 0x262c3e;
const INNER = 0x1c2131;
const LINE = 0x3e4660;
const LABEL = '#c8d0e8';
// Ô phụ kiện trên thẻ (trái trên, phải trên, trái dưới, phải dưới)
const COSMETIC_SLOTS = ['Nón', 'Cánh', 'Áo', 'Quần'];
const SLOT = 36;
const VALUE = '#ffffff';

/** Thẻ của người chơi khác (meta trong online/presence.ts): chỉ đọc tên, thời gian chơi, ngày bắt đầu */
export interface TrainerCardOther {
  name?: string | null;
  playTime?: number | null;
  startedAt?: number | null;
}
/** Thêm đối tượng vào thẻ (container của thẻ / cửa sổ nổi), trả về chính nó */
type CardAdd = <T extends Phaser.GameObjects.GameObject & Pinnable>(o: T) => T;

// Thời gian chơi "143 giờ 33 phút"
const playTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const h = Math.floor(m / 60);
  return h ? `${h} giờ ${m % 60} phút` : `${m} phút`;
};
const dateText = (ms: number | null | undefined) => {
  if (!ms) return '—';
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()}`;
};

// Nhân vật đứng trên bục, cao chừng CARD_CHAR_H (khung thiết kế). Diện mạo có sẵn (LOOKS: người chơi trên máy này) thì vẽ
// riêng một hình sắc nét như hình xem trước khi tạo nhân vật: pixel art bo bậc thang (Scale2x) rồi phóng nguyên lần không lọc
// mịn, sao cho mỗi điểm ảnh texture ~ 1 điểm ảnh trên màn hình (canvas vẽ dày hơn res lần: game/hires.ts) -> nét, không nhoè.
// Người chơi khác (không có diện mạo ở đây) thì dùng sheet nhân vật trên bản đồ
const CARD_CHAR_H = 122;
function cardCharacter(scene: Phaser.Scene, playerKey: string, x: number, y: number): Phaser.GameObjects.Image {
  const look = LOOKS[playerKey];
  if (!look) return scene.add.image(x, y, playerKey, 'down-stand').setOrigin(0.5, 1).setScale((CARD_CHAR_H / LH) / CHAR_PIX);
  const res = scene.game.canvas.height / scene.scale.height || 1;
  const p = characterPixels(look, 'down', 'stand');
  const { canvas, ctx } = makeCanvas(p.w, p.h);
  p.data.forEach((col, i) => {
    if (!col) return;
    ctx.fillStyle = col;
    ctx.fillRect(i % p.w, Math.floor(i / p.w), 1, 1);
  });
  const m = Math.max(1, Math.round((CARD_CHAR_H * res) / (p.h * 2)));
  const key = `${playerKey}-card`;
  addCanvasTexture(scene, key, upscaleCanvas(scale2x(canvas), m));
  return scene.add.image(x, y, key).setOrigin(0.5, 1).setScale(CARD_CHAR_H / (p.h * 2 * m));
}

// Biểu tượng thẻ xanh (nút Thẻ HLV và tiêu đề)
export function drawCardIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number, s = 1): void {
  g.fillStyle(0x2e9a58);
  g.fillRoundedRect(cx - 13 * s, cy - 9 * s, 26 * s, 18 * s, 4 * s);
  g.fillStyle(0x58d68a);
  g.fillRoundedRect(cx - 13 * s, cy - 9 * s, 26 * s, 5 * s, { tl: 4 * s, tr: 4 * s, bl: 0, br: 0 });
  g.fillStyle(0xffffff);
  g.fillRect(cx - 9 * s, cy - 1 * s, 9 * s, 2 * s);
  g.fillRect(cx - 9 * s, cy + 3 * s, 7 * s, 2 * s);
  g.fillStyle(0xe8f8ee);
  g.fillCircle(cx + 6 * s, cy + 2 * s, 3.5 * s);
}

// Thẻ Huấn luyện viên (phím T / nút Thẻ HLV): tên, thời gian chơi, ngày bắt đầu, tổng số Pokémon, số lần vô địch, xếp hạng
// (chưa có: "-"), hình nhân vật trên bục giữa 4 ô phụ kiện (nón, áo, quần, cánh: để gán sau, xem COSMETIC_SLOTS), tiền; đã nhận Hộp huy hiệu (quà của mẹ) thì thêm số huy hiệu và 8 ô huy hiệu (chưa có thì bóng
// đen, rê chuột xem tên). Đóng: phím Thẻ HLV / bấm ✕ (Esc / bấm ra ngoài không đóng).
// playerKey: texture nhân vật đang dùng (WorldScene.playerTexture).
// other: thẻ của người chơi khác (meta trong online/presence.ts): chỉ tên, thời gian chơi, ngày bắt đầu và hình nhân vật;
// không có huy hiệu, tiền, Pokédex, số Pokémon (người khác xem thẻ của mình cũng vậy)
export function showTrainerCard(scene: Phaser.Scene, router: InputRouter, playerKey: string, { other = null }: { other?: TrainerCardOther | null } = {}): Promise<void> {
  const { width, height } = scene.scale;
  // Chưa nhận Hộp huy hiệu: thẻ không có phần huy hiệu (thấp như thẻ người khác)
  const badges = !other && itemCount('badgeCase') > 0;
  const H = badges ? FULL_H : 230;
  const x0 = Math.round(width / 2 - W / 2);
  const y0 = Math.round(height / 2 - H / 2) - 20;
  const c = scene.add.container(0, 0).setDepth(130);
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    c.add(o);
    return o;
  };
  // nền mờ phía sau
  add(scene.add.rectangle(0, 0, width, height, 0x000000, 0.35).setOrigin(0).setInteractive());
  drawCard(scene, add, x0, y0, H, playerKey, { other, badges });
  c.setScrollFactor(0);
  c.list.forEach((o: Phaser.GameObjects.GameObject & { setScrollFactor?: (x: number) => unknown }) => o.setScrollFactor?.(0));
  followCenter(scene, [c]); // màn hình đổi cỡ lúc đang xem: dời theo giữa màn hình

  return new Promise((resolve) => {
    const openedAt = performance.now();
    const close = () => {
      router.clear();
      c.destroy();
      resolve();
    };
    const [btn, zone] = closeButton(scene, x0 + W - 28, y0 + 26, close, 30);
    for (const o of [btn, zone]) c.add(o.setScrollFactor(0));
    // Esc / bấm ra ngoài không đóng: nút ✕ hoặc phím Thẻ HLV
    router.set((e) => e.timeStamp >= openedAt && matches(e, 'trainer') && close());
  });
}

// Vẽ nội dung thẻ (khung, tiêu đề, thông tin, nhân vật, tiền, huy hiệu) với mép trên trái ở (x0, y0), cao H.
// add(o): thêm vào container của thẻ
function drawCard(scene: Phaser.Scene, add: CardAdd, x0: number, y0: number, H: number, playerKey: string, { other, badges }: { other: TrainerCardOther | null; badges: boolean }): void {
  const g = add(scene.add.graphics());
  g.fillStyle(0x000000, 0.35);
  g.fillRoundedRect(x0 + 4, y0 + 6, W, H, 14);
  g.fillStyle(PANEL, 0.98);
  g.fillRoundedRect(x0, y0, W, H, 14);
  g.lineStyle(2, LINE);
  g.strokeRoundedRect(x0 + 1, y0 + 1, W - 2, H - 2, 13);
  // tiêu đề
  g.fillStyle(0x1a1f2e);
  g.fillRoundedRect(x0, y0, W, 52, { tl: 14, tr: 14, bl: 0, br: 0 });
  drawCardIcon(g, x0 + 34, y0 + 26, 1.15);
  add(scene.add.text(x0 + 62, y0 + 26, 'Thẻ Huấn luyện viên', textStyle(22, '#e8ecf6', { fontStyle: 'bold' })).setOrigin(0, 0.5));

  // cột thông tin bên trái
  const infoW = 300;
  g.fillStyle(INNER);
  g.fillRoundedRect(x0 + 16, y0 + 64, infoW, 150, 10);
  const party = state.party.length;
  const boxed = state.storage.filter(Boolean).length;
  const rows = other ? [
    ['Tên', other.name || 'Người chơi'],
    ['Thời gian chơi', playTime(other.playTime ?? 0)],
    ['Ngày bắt đầu', dateText(other.startedAt)],
  ] : [
    ['Tên', playerName()],
    ['Thời gian chơi', playTime(state.playTime ?? 0)],
    ['Ngày bắt đầu', dateText(state.startedAt)],
    ['Tổng Pokémon', String(party + boxed)],
    ['Vô địch Liên minh', state.hallOfFame.length ? `${state.hallOfFame.length} lần` : 'Chưa'],
    ['Xếp hạng', '-'],
  ];
  rows.forEach(([k, v], i) => {
    const y = y0 + 78 + i * 22;
    add(scene.add.text(x0 + 28, y, k, textStyle(15, LABEL, { fontStyle: 'bold' })));
    add(scene.add.text(x0 + 16 + infoW - 12, y, v, textStyle(15, VALUE, { fontStyle: 'bold' })).setOrigin(1, 0));
  });

  // nhân vật đứng trên bục
  const px = x0 + 16 + infoW + 96;
  g.fillStyle(0x3a6ab0, 0.5);
  g.fillEllipse(px, y0 + 196, 120, 28);
  g.fillStyle(0xbfe0ff, 0.85);
  g.fillEllipse(px, y0 + 192, 104, 20);
  if (playerKey && scene.textures.exists(playerKey)) add(cardCharacter(scene, playerKey, px, y0 + 194));
  // 4 ô phụ kiện hai bên nhân vật (ô trống, không chữ). Sau này gán đồ trong ngăn Phụ kiện vào đây
  COSMETIC_SLOTS.forEach((_slot, i) => {
    const sx = px + (i % 2 ? 50 : -50 - SLOT);
    const sy = y0 + 70 + Math.floor(i / 2) * (SLOT + 10);
    g.fillStyle(INNER);
    g.fillRoundedRect(sx, sy, SLOT, SLOT, 8);
    g.lineStyle(1.5, LINE);
    g.strokeRoundedRect(sx + 0.5, sy + 0.5, SLOT - 1, SLOT - 1, 8);
  });

  // Thẻ của mình: thêm tiền; có Hộp huy hiệu thì thêm số huy hiệu và khung huy hiệu
  if (!other) {
    // cột tiền bên phải
    const rx = x0 + W - 124;
    g.fillStyle(INNER);
    g.fillRoundedRect(rx, y0 + 64, 108, 150, 10);
    add(scene.add.text(rx + 12, y0 + 76, 'Tiền', textStyle(15, LABEL, { fontStyle: 'bold' })));
    add(scene.add.text(rx + 12, y0 + 98, formatMoney(state.money), textStyle(17, '#ffd860', { fontStyle: 'bold' })));
  }
  if (badges) {
    const rx = x0 + W - 124;
    add(scene.add.text(rx + 12, y0 + 132, 'Huy hiệu', textStyle(15, LABEL, { fontStyle: 'bold' })));
    add(scene.add.text(rx + 12, y0 + 154, `${state.badges.size} / ${BADGE_COUNT}`, textStyle(17, VALUE, { fontStyle: 'bold' })));

    // khung huy hiệu
    const by = y0 + 226;
    g.fillStyle(INNER);
    g.fillRoundedRect(x0 + 16, by, W - 32, 138, 10);
    add(scene.add.text(x0 + 30, by + 10, 'HUY HIỆU', textStyle(15, '#8a94b0', { fontStyle: 'bold' })));
    const tip = scene.add.text(0, 0, '', textStyle(14, '#ffffff', { fontStyle: 'bold', backgroundColor: 'rgba(10,14,26,0.95)', padding: { x: 8, y: 4 } }))
      .setOrigin(0.5, 1).setVisible(false);
    const step = (W - 32 - 40) / BADGE_COUNT;
    BADGES.forEach((badge, i) => {
      const cx = x0 + 16 + 20 + step * i + step / 2;
      const cy = by + 82;
      const owned = state.badges.has(badge.id);
      g.fillStyle(0xffffff, owned ? 0.12 : 0.05);
      g.fillCircle(cx, cy, 26);
      const icon = add(scene.add.image(cx, cy, `badge-${badge.id}`).setScale(1.5 * iconUnit(scene, `badge-${badge.id}`)));
      if (!owned) icon.setTintFill(0x080a12).setAlpha(0.75);
      const zone = add(scene.add.zone(cx, cy, 54, 54).setInteractive());
      zone.on('pointerover', () => tip.setText(owned ? `${badge.name} • ${badge.town}` : '???').setPosition(cx, cy - 30).setVisible(true));
      zone.on('pointerout', () => tip.setVisible(false));
    });
    add(tip);
  }
}

// Thẻ Huấn luyện viên của mình dạng cửa sổ nổi trên bản đồ (ui/Windows.ts): kéo dải tiêu đề để dời, ✕ / phím quay lại /
// phím Thẻ HLV để đóng, mở song song với túi đồ / cửa sổ khác
export function openTrainerCardWindow(manager: WindowManager, playerKey: string): FloatWindow {
  const { scene } = manager;
  const badges = itemCount('badgeCase') > 0;
  const H = badges ? FULL_H : 230;
  const x0 = 480 - W / 2;
  const y0 = Math.round(360 - H / 2) - 20;
  const win = new FloatWindow(manager, {
    id: 'trainer', rect: { x: x0, y: y0, w: W, h: H }, dragRect: { x: x0, y: y0, w: W - 56, h: 52 },
    // Phím Thẻ HLV do bản đồ bật / tắt (WorldScene.openTrainerCard); Esc không đóng
  });
  const add = <T extends Phaser.GameObjects.GameObject & Pinnable>(o: T): T => win.add(o);
  drawCard(scene, add, x0, y0, H, playerKey, { other: null, badges });
  closeButton(scene, x0 + W - 28, y0 + 26, () => win.close(), 30).forEach(add);
  return manager.open(win);
}
