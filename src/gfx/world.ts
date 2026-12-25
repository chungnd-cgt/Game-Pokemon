import type Phaser from 'phaser';
import { TILE } from '../config.ts';
import { MAPS } from '../data/map.ts';
import type { BuildingType, GameMap, MapBuilding } from '../data/map.ts';
import { dirtGrid, drawDecorTall, drawDecorTile, drawDirt } from './decor.ts';
import { drawInterior } from './interior.ts';
import { PixelBuffer, addCanvasTexture, dither, hash, makeCanvas, markSmooth, px, scale2x, shadeHex, upscaleCanvas } from './pixel.ts';

// Vẽ mỗi bản đồ thành 4 lớp ảnh pixel (mỗi ô 16x16):
//  <map>-ground  : nền (cỏ, đường, sàn, tường)
//  <map>-anim    : nước và hoa (cả nước ngầm trong hang), có ANIM_FRAMES frame chuyển động
//  <map>-objects : cây, nhà, đồ đạc
//  <map>-over    : phần ngọn cây nhô lên, vẽ đè lên nhân vật đứng phía sau cây
// và các ảnh 'grass-front*' (mỗi biến thể bụi cỏ một ảnh, grassFrontKey) để che chân nhân vật khi đứng trong cỏ cao.

export const ANIM_FRAMES = 3;

type Ctx = CanvasRenderingContext2D;

// Bảng màu kiểu GBA: nền cỏ xanh bạc hà, cỏ cao lá đậm có gân sáng
const GRASS = { light: '#a4e2b4', base: '#7cca96', mid: '#62b47e', dark: '#4a9a68', outline: '#2c6a44' };
const FOREST_FLOOR = '#4e9a68';
// Bảng màu bụi cỏ cao
interface TallPalette {
  ink: string;
  dark: string;
  mid: string;
  light: string;
  vein: string;
  tip: string;
}
// Cỏ cao: lá xanh lục đậm viền sẫm (như bụi cỏ game gốc); cỏ rậm (G) tối và ngả xanh rêu hơn
const TALL: TallPalette = { ink: '#1a3a22', dark: '#2a5c32', mid: '#3a7a40', light: '#58a050', vein: '#78bc62', tip: '#9cd47a' };
const TALL_DEEP: TallPalette = { ink: '#12302a', dark: '#204e3a', mid: '#2c6848', light: '#428a5a', vein: '#5ea46c', tip: '#80c486' };
const SAND = { light: '#ecd6a8', base: '#dcc08c', dark: '#c0a070', edge: '#9c7c50' };
const WATER = { light: '#9cd4fc', base: '#4c98e0', dark: '#2f6cc0', foam: '#e8f6ff', edge: '#2c5e2c' };
// Bờ đất quanh ao / hồ / sông ngoài trời: nét viền sẫm, mặt đứng nâu đất, mép sáng
const BANK = { ink: '#3a2418', dark: '#5a3422', face: '#8a5634', light: '#b07a4c' };

// Nền cỏ phẳng màu bạc hà, rải vài nhúm cỏ nhỏ hình chữ "v" (hai nét xiên) như GBA
function drawGrass(ctx: Ctx, ox: number, oy: number, x: number, y: number) {
  px(ctx, GRASS.base, ox, oy, TILE, TILE);
  for (let i = 0; i < 2; i++) {
    if (hash(x, y, i) < 0.45) continue;
    const tx = ox + 2 + Math.floor(hash(x, y, i + 10) * 10);
    const ty = oy + 3 + Math.floor(hash(x, y, i + 20) * 9);
    for (const dx of [0, 4]) {
      px(ctx, GRASS.dark, tx + dx, ty);
      px(ctx, GRASS.dark, tx + dx + 1, ty + 1);
      px(ctx, GRASS.dark, tx + dx + 2, ty);
      px(ctx, GRASS.light, tx + dx + 1, ty + 2);
    }
  }
  if (hash(x, y, 7) > 0.8) px(ctx, GRASS.light, ox + Math.floor(hash(x, y, 8) * 14) + 1, oy + Math.floor(hash(x, y, 9) * 14) + 1);
}

// Bụi cỏ cao kiểu cây lá nhọn xoè hình sao (như game gốc), vẽ ở độ chi tiết gấp đôi ô bản đồ (GRASS_RES px / ô) rồi đặt
// thẳng lên texture nền đã phóng (buildMapTextures), nên lá thanh và rõ hơn hẳn nền 16px. Mỗi lá: thuôn, rộng giữa nhọn
// đầu, hơi cong rủ xuống, có viền sẫm riêng (lá trước đè lên lá sau vẫn tách bạch), nửa trái sáng, nửa phải tối, gân sáng
// ở giữa, chóp lá sáng hơn. Lá sau (chĩa lên) vẽ trước và tối hơn, lá hai bên rồi lá trước (chĩa xuống) vẽ sau cùng.
const GRASS_RES = TILE * 2;
const GRASS_ROOT = { x: GRASS_RES / 2, y: Math.round(GRASS_RES * 0.72) }; // gốc bụi
const GRASS_LEAVES = [
  // [góc (độ, 0 = sang phải, -90 = lên), dài, nửa bề rộng lớn nhất, độ cong rủ (+: chóp cong xuống phía phải hướng lá), sáng / tối]
  [-101, 16, 3, -0.25, -0.2], [-79, 16, 3, 0.25, -0.2],
  [-90, 21, 3.4, 0.15, -0.14], [-113, 19.5, 3.3, -0.45, -0.1], [-67, 19.5, 3.3, 0.45, -0.1],
  [-138, 16.5, 3.2, -0.6, -0.05], [-42, 16.5, 3.2, 0.6, -0.05],
  [-162, 13.5, 3, -0.7, 0], [-18, 13.5, 3, 0.7, 0],
  [176, 11, 2.4, -0.7, 0.04], [4, 11, 2.4, 0.7, 0.04],
  [148, 8, 2.1, 0, 0.08], [32, 8, 2.1, 0, 0.08], [102, 6.5, 1.9, 0, 0.1], [78, 6.5, 1.9, 0, 0.1],
];
// Một lá: các điểm ảnh (khoá 'x,y') -> { x, y, t: 0 gốc..1 chóp, s: -1 mép trái..1 mép phải }
function leafPixels(cx: number, cy: number, deg: number, len: number, maxW: number, bend: number) {
  const a = (deg * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const out = new Map<string, { x: number; y: number; t: number; s: number }>();
  for (let r = 0; r <= len; r += 0.3) {
    const t = r / len;
    const hw = Math.max(0.45, maxW * (t < 0.3 ? 0.45 + (t / 0.3) * 0.55 : ((1 - t) / 0.7) ** 0.85));
    const drift = bend * t * t * len * 0.3; // cong rủ dần về phía chóp
    for (let w = -hw; w <= hw; w += 0.3) {
      const n = w + drift;
      const x = Math.round(cx + ux * r - uy * n);
      const y = Math.round(cy + uy * r + ux * n);
      const key = `${x},${y}`;
      const s = w / hw;
      const old = out.get(key);
      if (!old || Math.abs(s) < Math.abs(old.s)) out.set(key, { x, y, t, s });
    }
  }
  return out;
}
// onlyLow: chỉ phần thấp của bụi (lá hai bên + lá trước, từ ngang gốc trở xuống) để che chân nhân vật đứng trong cỏ
function drawGrassBush(p: PixelBuffer, pal: TallPalette, { onlyLow = false, mirror = false }: { onlyLow?: boolean; mirror?: boolean } = {}) {
  const { x: cx, y: cy } = GRASS_ROOT;
  const keep = (y: number) => !onlyLow || y >= cy + 1;
  for (const [deg0, len, maxW, bend0, lift] of GRASS_LEAVES) {
    const deg = mirror ? 180 - deg0 : deg0;
    const bend = mirror ? -bend0 : bend0;
    if (onlyLow && Math.sin((deg * Math.PI) / 180) < -0.35) continue;
    const leaf = leafPixels(cx, cy, deg, len, maxW, bend);
    const tone = (c: string) => shadeHex(c, lift);
    // viền sẫm quanh lá (đè lên lá phía sau)
    for (const { x, y } of leaf.values()) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!leaf.has(`${x + dx},${y + dy}`) && keep(y + dy)) p.set(x + dx, y + dy, pal.ink);
      }
    }
    for (const { x, y, t, s } of leaf.values()) {
      if (!keep(y)) continue;
      let c;
      if (Math.abs(s) < 0.24 && t > 0.1 && t < 0.9) c = pal.vein;
      else if (t > 0.78) c = s < 0.3 ? pal.tip : pal.light;
      else if (t < 0.16 || s > 0.7) c = pal.dark;
      else c = s < 0 ? pal.light : pal.mid;
      p.set(x, y, tone(c));
    }
  }
}

// Ô cỏ cao: một bụi lá lớn giữa ô, nền là cỏ thường (không thành mảng màu vuông). Bụi có vài biến thể (đậm / nhạt,
// lật ngang) chọn theo vị trí ô cho đỡ đều như giấy dán tường. part 'front': chỉ phần thấp của bụi (che chân nhân vật)
const GRASS_VARIANTS = 4;
export const grassVariant = (x: number, y: number) => Math.floor(hash(x, y, 333) * GRASS_VARIANTS);
// Texture phần che chân của ô cỏ cao (x, y): WorldScene đặt lên trên nhân vật đứng trong cỏ
export const grassFrontKey = (deep: boolean, x: number, y: number) => `grass-front${deep ? '-deep' : ''}-${grassVariant(x, y)}`;
const variantPal = (pal: TallPalette, v: number): TallPalette => {
  const f = [0, -0.2, 0.08, -0.08][v];
  // cùng các khoá với pal (fromEntries chỉ suy ra được bảng chuỗi chung chung)
  return Object.fromEntries(Object.entries(pal).map(([k, c]) => [k, k === 'ink' ? c : shadeHex(c, f)])) as TallPalette;
};
const tallGrassCache = new Map<string, PixelBuffer>();
function tallGrassTile(pal: TallPalette, part: 'all' | 'front', v: number) {
  const key = `${pal.mid}-${part}-${v}`;
  if (!tallGrassCache.has(key)) {
    const p = new PixelBuffer(GRASS_RES, GRASS_RES);
    drawGrassBush(p, variantPal(pal, v), { onlyLow: part === 'front', mirror: v % 2 === 1 });
    tallGrassCache.set(key, p);
  }
  return tallGrassCache.get(key)!;
}

// Nền ô cỏ cao (16px): cỏ thường và bóng dưới gốc bụi. Bụi vẽ sau ở độ chi tiết cao (drawTallGrassBushes)
function drawTallGrassGround(ctx: Ctx, ox: number, oy: number, x: number, y: number) {
  drawGrass(ctx, ox, oy, x, y);
  px(ctx, GRASS.mid, ox + 3, oy + 12, 10, 3);
  px(ctx, GRASS.mid, ox + 2, oy + 13, 12, 1);
  px(ctx, GRASS.dark, ox + 5, oy + 13, 6, 1);
}

// Vẽ các bụi cỏ cao lên texture nền đã phóng MAP_RES lần (ctx: mỗi ô TILE * MAP_RES px)
function drawTallGrassBushes(map: GameMap, ctx: Ctx) {
  const cell = TILE * MAP_RES;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const ch = map.tileAt(x, y);
      if (ch !== 'g' && ch !== 'G') continue;
      const buf = tallGrassTile(ch === 'G' ? TALL_DEEP : TALL, 'all', grassVariant(x, y));
      if (cell === GRASS_RES) buf.drawTo(ctx, x * cell, y * cell);
      else ctx.drawImage(buf.toCanvas(), x * cell, y * cell, cell, cell);
    }
  }
}

// Màu nền quanh đường đất / bờ nước: cỏ, hoặc tuyết ở bản đồ tuyết
const groundColor = (map: { snow?: boolean }) => (map.snow ? SNOW_GROUND : GRASS.base);
const SNOW_GROUND = '#e8f0f8';

function drawPath(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const ground = groundColor(map);
  px(ctx, SAND.base, ox, oy, TILE, TILE);
  for (let i = 0; i < 8; i++) {
    const tx = ox + Math.floor(hash(x, y, 40 + i) * 15);
    const ty = oy + Math.floor(hash(x, y, 50 + i) * 15);
    px(ctx, i % 3 === 0 ? SAND.light : SAND.dark, tx, ty);
    if (i % 4 === 1) px(ctx, SAND.edge, tx + 1, ty + 1);
  }
  // Cửa nhà, cửa hang cũng tính là đường (không có viền cỏ chắn trước cửa)
  // Sân đất nện (gfx/decor.ts) cũng liền với đường
  const dirt = dirtGrid(map);
  const isPath = (nx: number, ny: number) => map.tileAt(nx, ny) === '=' || map.tileAt(nx, ny) === 'C' || map.doorAt(nx, ny) || dirt(nx, ny);
  // Viền cỏ lấn vào mép đường cho tự nhiên
  const edge = (side: number, i: number) => 1 + (hash(x * 16 + i, y * 16 + side, 7) < 0.35 ? 1 : 0);
  for (let i = 0; i < TILE; i++) {
    if (!isPath(x, y - 1)) { const d = edge(0, i); px(ctx, ground, ox + i, oy, 1, d); px(ctx, SAND.edge, ox + i, oy + d); }
    if (!isPath(x, y + 1)) { const d = edge(1, i); px(ctx, ground, ox + i, oy + TILE - d, 1, d); px(ctx, SAND.edge, ox + i, oy + TILE - d - 1); }
    if (!isPath(x - 1, y)) { const d = edge(2, i); px(ctx, ground, ox, oy + i, d, 1); px(ctx, SAND.edge, ox + d, oy + i); }
    if (!isPath(x + 1, y)) { const d = edge(3, i); px(ctx, ground, ox + TILE - d, oy + i, d, 1); px(ctx, SAND.edge, ox + TILE - d - 1, oy + i); }
  }
}

function drawWater(ctx: Ctx, ox: number, oy: number, x: number, y: number, frame: number, map: GameMap) {
  px(ctx, WATER.base, ox, oy, TILE, TILE);
  for (let i = 0; i < 3; i++) {
    const wx = Math.floor(hash(x, y, 30 + i) * 10) + 1;
    const wy = 3 + i * 5;
    const shift = ((frame + i) % ANIM_FRAMES) - 1;
    px(ctx, WATER.light, ox + wx + shift, oy + wy, 4, 1);
    px(ctx, WATER.dark, ox + ((wx + 6) % 11) + 1 - shift, oy + wy + 2, 3, 1);
  }
  // lấp lánh
  if (hash(x, y, 70 + frame) > 0.7) px(ctx, '#ffffff', ox + Math.floor(hash(x, y, 80 + frame) * 14) + 1, oy + Math.floor(hash(x, y, 85 + frame) * 14) + 1);

  // Ngoài mép bản đồ coi như nước (sông chảy tiếp ra khỏi bản đồ, không có bờ ở mép);
  // cầu gỗ cũng coi như nước (sông chảy dưới gầm cầu, không vẽ bờ hai bên cầu)
  const water = (nx: number, ny: number) => nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || 'wb'.includes(map.tileAt(nx, ny));
  // Giáp bãi cát thì ô cát tự vẽ mép bờ (bo tròn theo hình cồn cát), ô nước không kẻ bờ thẳng
  const shore = (nx: number, ny: number) => !water(nx, ny) && !sandy(map, nx, ny);
  const n = shore(x, y - 1);
  const s = shore(x, y + 1);
  const w = shore(x - 1, y);
  const e = shore(x + 1, y);
  // Bờ đất như ao trong game gốc: mép bờ phía trên là vách đất nâu (nhìn thấy mặt đứng của bờ, đổ bóng xuống nước), ba
  // phía còn lại là viền đất mỏng; ngoài cùng là nét viền sẫm
  if (n) {
    px(ctx, BANK.ink, ox, oy, TILE, 1);
    px(ctx, BANK.light, ox, oy + 1, TILE, 1);
    px(ctx, BANK.face, ox, oy + 2, TILE, 3);
    for (let i = 0; i < 4; i++) px(ctx, BANK.light, ox + Math.floor(hash(x, y, 140 + i) * 14) + 1, oy + 3, 1, 1);
    px(ctx, BANK.dark, ox, oy + 5, TILE, 1);
    px(ctx, WATER.dark, ox, oy + 6, TILE, 2);
  }
  if (s) { px(ctx, WATER.foam, ox, oy + 12, TILE, 1); px(ctx, BANK.face, ox, oy + 13, TILE, 2); px(ctx, BANK.ink, ox, oy + 15, TILE, 1); }
  if (w) { px(ctx, BANK.ink, ox, oy, 1, TILE); px(ctx, BANK.face, ox + 1, oy, 2, TILE); px(ctx, WATER.foam, ox + 3, oy, 1, TILE); }
  if (e) { px(ctx, WATER.foam, ox + 12, oy, 1, TILE); px(ctx, BANK.face, ox + 13, oy, 2, TILE); px(ctx, BANK.ink, ox + 15, oy, 1, TILE); }

  // Bo tròn góc lồi theo cung tròn bán kính 7px (ao nhỏ không thành ô vuông): (sx, sy) là hướng của góc
  const corner = (sx: number, sy: number) => {
    const X = (i: number) => (sx > 0 ? ox + TILE - 1 - i : ox + i);
    const Y = (j: number) => (sy > 0 ? oy + TILE - 1 - j : oy + j);
    const r = 7;
    const band = sy < 0 ? 5 : 3; // bờ trên dày hơn (vách đất)
    for (let j = 0; j < r; j++) {
      for (let i = 0; i < r; i++) {
        const d = Math.hypot(r - i - 0.5, r - j - 0.5);
        const c = d > r ? groundColor(map) : d > r - 1 ? BANK.ink : d > r - band ? BANK.face : d > r - band - 1 ? WATER.foam : null;
        if (c) px(ctx, c, X(i), Y(j));
      }
    }
  };
  if (n && w) corner(-1, -1);
  if (n && e) corner(1, -1);
  if (s && w) corner(-1, 1);
  if (s && e) corner(1, 1);
}

function drawFlowers(ctx: Ctx, ox: number, oy: number, x: number, y: number, frame: number) {
  const sway = frame === 1 ? 1 : 0;
  const flowers = [
    [4, 4, '#f05858'],
    [11, 10, '#f8f8f8'],
    [3 + Math.floor(hash(x, y, 60) * 2), 12, '#f8c040'],
  ] as const;
  for (const [fx, fy, color] of flowers) {
    const cx = ox + fx;
    const cy = oy + fy;
    px(ctx, GRASS.dark, cx, cy + 1, 1, 2);
    const hx = cx + sway;
    px(ctx, shadeHex(color, -0.35), hx - 1, cy + 2, 3, 1);
    px(ctx, color, hx - 1, cy - 1, 3, 1);
    px(ctx, color, hx - 1, cy + 1, 3, 1);
    px(ctx, color, hx - 2, cy, 1, 1);
    px(ctx, color, hx + 2, cy, 1, 1);
    px(ctx, '#f8e060', hx - 1, cy, 3, 1);
    px(ctx, '#e08020', hx, cy, 1, 1);
  }
}

// Cồn cát: cát vàng nhạt lốm đốm, mép giáp nước có viền cát ướt sẫm hơn
const SANDBAR = { base: '#e8d49a', dark: '#d2b878', light: '#f6e8bc', wet: '#c8a868' };
function drawSand(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  px(ctx, SANDBAR.base, ox, oy, TILE, TILE);
  for (let i = 0; i < 6; i++) {
    const sx = ox + Math.floor(hash(x, y, i + 80) * 15);
    const sy = oy + Math.floor(hash(x, y, i + 90) * 15);
    px(ctx, hash(x, y, i + 100) > 0.5 ? SANDBAR.dark : SANDBAR.light, sx, sy);
  }
  // Mép bờ do ô cát tự vẽ (ô nước bên cạnh không kẻ bờ): từ ngoài vào là bọt sóng -> mép bờ sẫm -> cát ướt -> cát khô
  const wet = (dx: number, dy: number) => map.tileAt(x + dx, y + dy) === 'w';
  const band = (t: number) => (t < 1 ? WATER.foam : t < 2 ? WATER.edge : t < 4 ? SANDBAR.wet : null);
  for (let t = 0; t < 4; t++) {
    // t < 4 nên band luôn ra màu
    const c = band(t)!;
    if (wet(0, -1)) px(ctx, c, ox, oy + t, TILE, 1);
    if (wet(0, 1)) px(ctx, c, ox, oy + TILE - 1 - t, TILE, 1);
    if (wet(-1, 0)) px(ctx, c, ox + t, oy, 1, TILE);
    if (wet(1, 0)) px(ctx, c, ox + TILE - 1 - t, oy, 1, TILE);
  }
  const at = (sx: number, sy: number, i: number, j: number): [number, number] => [sx > 0 ? ox + TILE - 1 - i : ox + i, sy > 0 ? oy + TILE - 1 - j : oy + j];
  // Góc lồi giáp nước hai phía thì bo tròn (cồn cát nhỏ trông như đảo, không thành ô vuông).
  // Bán kính lớn gần cả ô: cồn cát 2x2 thành hình bầu dục, mũi cát nhô ra thành đầu tròn
  const R = 12;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (wet(sx, 0) && wet(0, sy)) {
      for (let j = 0; j < R; j++) {
        for (let i = 0; i < R; i++) {
          const u = R - Math.hypot(R - i - 0.5, R - j - 0.5); // khoảng cách vào trong tính từ mép cồn cát
          const c = u < 0.5 ? WATER.base : band(u - 0.5);
          if (c) px(ctx, c, ...at(sx, sy, i, j));
        }
      }
    } else if (!wet(sx, 0) && !wet(0, sy) && wet(sx, sy)) {
      // Góc lõm (nước chỉ ở ô chéo): mép bờ của hai ô cát bên cạnh vòng qua góc thành cung tròn
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          const c = band(Math.hypot(i + 0.5, j + 0.5) - 0.5);
          if (c) px(ctx, c, ...at(sx, sy, i, j));
        }
      }
    }
  }
}

// Ô cát (cồn cát / bãi cát, gồm cả bụi lá mọc trên bãi cát): mép giáp nước do ô cát vẽ
function sandy(map: GameMap, x: number, y: number) {
  const ch = map.tileAt(x, y);
  return ch === 'd' || (ch === 'h' && onSand(map, x, y));
}

// Hàng rào gỗ: cọc giữa ô, hai thanh ngang nối sang ô hàng rào bên trái / phải, thanh dọc nối lên / xuống
const FENCE = { post: '#b07840', dark: '#5a3a1c', light: '#e0aa68', rail: '#c08850', railDark: '#7a5028' };
function drawFence(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const at = (dx: number, dy: number) => map.tileAt(x + dx, y + dy) === 'H';
  const [left, right, up, down] = [at(-1, 0), at(1, 0), at(0, -1), at(0, 1)];
  // bóng đổ dưới chân hàng rào
  px(ctx, 'rgba(20,40,20,0.22)', ox + (left ? 0 : 5), oy + 14, (left ? 8 : 3) + (right ? 8 : 3), 2);
  if (left || right || (!up && !down)) {
    const x0 = left ? ox : ox + 5;
    const x1 = right ? ox + TILE : ox + 11;
    for (const ry of [5, 10]) {
      px(ctx, FENCE.rail, x0, oy + ry, x1 - x0, 2);
      px(ctx, FENCE.railDark, x0, oy + ry + 2, x1 - x0, 1);
    }
  }
  if (up) {
    px(ctx, FENCE.rail, ox + 7, oy, 2, 4);
    px(ctx, FENCE.railDark, ox + 9, oy, 1, 4);
  }
  if (down) {
    px(ctx, FENCE.rail, ox + 7, oy + 14, 2, 2);
    px(ctx, FENCE.railDark, ox + 9, oy + 14, 1, 2);
  }
  // cọc gỗ đầu vát, sáng mép trái
  px(ctx, FENCE.dark, ox + 6, oy + 2, 4, 13);
  px(ctx, FENCE.post, ox + 6, oy + 3, 3, 11);
  px(ctx, FENCE.light, ox + 6, oy + 3, 1, 10);
  px(ctx, FENCE.light, ox + 7, oy + 2, 2, 1);
}

// Bụi lá nhỏ trang trí (đi qua được): vài tầng lá xanh, sáng phía trên
function drawShrub(ctx: Ctx, ox: number, oy: number, x: number, y: number) {
  const cx = ox + 5 + Math.floor(hash(x, y, 70) * 6);
  const cy = oy + 8 + Math.floor(hash(x, y, 71) * 4);
  px(ctx, '#1e5a28', cx - 4, cy + 2, 9, 1);
  px(ctx, '#2f7a34', cx - 4, cy - 1, 9, 3);
  px(ctx, '#2f7a34', cx - 3, cy - 3, 7, 2);
  px(ctx, '#4fa848', cx - 3, cy - 2, 6, 2);
  px(ctx, '#4fa848', cx - 1, cy - 4, 3, 1);
  px(ctx, '#86d060', cx - 2, cy - 3, 1, 1);
  px(ctx, '#86d060', cx + 1, cy - 4, 1, 1);
  px(ctx, '#86d060', cx + 2, cy - 2, 1, 1);
}

// Cây thông kiểu Gen 5: 32x48 (2 ô rộng, cao 3 ô: 16px trên cùng nhô lên ô phía trên),
// 4 tầng lá xếp chồng, sáng bên trái tối bên phải, mép răng cưa, viền xanh đậm
const PINE_GREENS = ['#163e26', '#235e32', '#33803c', '#4ea24a', '#7cc85a', '#b4e886'];
const SNOW = ['#a8c0d8', '#c8dcf0', '#e8f2fc', '#ffffff'];
// Khoá cache là boolean (thành 'true' / 'false')
const pineCache: Record<string, PixelBuffer> = {};
function pineTree(snow = false) {
  if (pineCache[snow as unknown as string]) return pineCache[snow as unknown as string];
  const p = new PixelBuffer(32, 48);
  p.rect(14, 39, 4, 7, '#5a3820');
  p.rect(14, 39, 1, 7, '#7a5030');
  const tiers = [[1, 13, 2, 8], [8, 23, 4, 12], [16, 33, 6, 14.5], [25, 42, 8, 15.5]];
  for (const [y0, y1, w0, w1] of tiers) {
    for (let y = y0; y <= y1; y++) {
      const t = (y - y0) / (y1 - y0);
      const hw = w0 + (w1 - w0) * t;
      for (let x = 0; x < 32; x++) {
        const dx = x + 0.5 - 16;
        // mép tầng lá lượn sóng tròn (vỏ sò) thay vì răng cưa
        const jag = (1 - Math.cos(((Math.abs(dx) + y * 0.5) / 3) * Math.PI)) * 0.6;
        if (Math.abs(dx) > hw - jag) continue;
        let v = 0.62 - dx / (hw * 2.4) - t * 0.32;
        if (y >= y1 - 1) v -= 0.28;
        const capped = snow && t < 0.45 - Math.abs(dx) / (hw * 4) + hash(x, y0, 7) * 0.1;
        p.set(x, y, capped ? dither(v + 0.3, x, y, SNOW) : dither(v, x, y, PINE_GREENS));
      }
    }
  }
  p.outline(-0.45);
  pineCache[snow as unknown as string] = p;
  return p;
}

// ---------- Rừng (khối cây 'T'): trộn cây thông và cây lá rộng, nhiều tông xanh, xếp lệch chồng lên nhau ----------
// Mỗi khối 2x2 chọn ngẫu nhiên (ổn định theo toạ độ) một trong các loại: cây thông thường / thông cao (tầng lá rủ, mép
// vỏ sò) hoặc cây lá rộng (tán nhiều chùm lá, bên dưới tán tối thấy chạc cây hình chữ V). Ba tông màu: xanh vàng nhạt,
// xanh vừa, xanh rêu đậm. Cây lệch vài px khỏi lưới, tán rộng hơn khối, thêm cây chen giữa (forestTrees) nên các cây đè lên
// nhau như rừng rậm, cây hàng dưới đè lên cây hàng trên. Bản đồ tuyết vẫn dùng cây thông phủ tuyết (pineTree)
const PINE_PALS = [
  ['#1c3a1e', '#2c5a2a', '#467a34', '#6a9a3e', '#94b852', '#c2d878'],
  ['#163a2c', '#22563a', '#337346', '#4e9154', '#74ae68', '#a2cc88'],
  ['#0f2a28', '#173f38', '#245748', '#36705a', '#4e8a6e', '#76a88a'],
];
const BROAD_PALS = [
  ['#2a3a16', '#43582a', '#62782e', '#86983e', '#aab858', '#d0d884'],
  ['#1a3424', '#2a4e30', '#40683a', '#5a8646', '#7ea45a', '#a8c47c'],
  ['#14302a', '#1f4636', '#2e5e44', '#427850', '#5e9466', '#88b484'],
];
const FOREST_BARK = { dark: '#2e1e12', base: '#5a3a20', light: '#7a5432' };

// Cây thông rừng: rộng 36, cao 50 (thường, 4 tầng lá) hoặc 58 (cao, 5 tầng). Mép dưới mỗi tầng rủ thành từng chùm nhọn
const forestCache = new Map<string, PixelBuffer>();
function forestPine(pal: number, tall: boolean) {
  const key = `p${pal}${tall}`;
  if (forestCache.has(key)) return forestCache.get(key)!;
  const W = 36;
  const H = tall ? 58 : 50;
  const colors = PINE_PALS[pal];
  const p = new PixelBuffer(W, H);
  const cx = W / 2;
  p.rect(cx - 2, H - 10, 4, 9, FOREST_BARK.base);
  p.rect(cx - 2, H - 10, 1, 9, FOREST_BARK.light);
  p.rect(cx + 1, H - 10, 1, 9, FOREST_BARK.dark);
  const n = tall ? 5 : 4;
  const bottom = H - 8; // đáy tầng lá dưới cùng
  const step = (bottom - 9) / n;
  for (let i = 0; i < n; i++) {
    const y1 = Math.round(9 + step * (i + 1));
    const y0 = i === 0 ? 1 : Math.round(y1 - step * 1.75);
    const w0 = 2 + i * 1.6;
    const w1 = 7 + (i + 1) * (10.5 / n);
    for (let y = y0; y <= y1; y++) {
      const t = (y - y0) / (y1 - y0);
      const hw = w0 + (w1 - w0) * t;
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - cx;
        if (Math.abs(dx) > hw) continue;
        // mép dưới rủ thành chùm: đầu chùm chạm y1, giữa hai chùm hở lên 3px
        const edge = y1 - 3 * Math.abs(Math.sin((dx * Math.PI) / 5.5));
        if (y > edge) continue;
        // sáng bên trái tối bên phải, mặt trên tầng sáng, mép dưới tối (bóng tầng trên đổ xuống), vệt lá chéo bên trái
        let v = 0.7 - dx / (hw * 2.2) - t * 0.34;
        if (y > edge - 1.5) v -= 0.32;
        else if (dx < -1 && (Math.round(-dx + (y - y0) * 0.7) % 5) === 0) v += 0.14;
        p.set(x, y, dither(v, x, y, colors));
      }
    }
  }
  // vài điểm sáng trên đầu các chùm lá phía trái
  for (let i = 0; i < n; i++) p.set(Math.round(cx - 3 - i), Math.round(9 + step * (i + 0.45)), colors[5]);
  p.outline(-0.5);
  forestCache.set(key, p);
  return p;
}

// Cây lá rộng: 40x46, tán nhiều chùm lá tròn sáng phía trên trái; giữa đáy tán hở ra khoảng tối thấy chạc cây chữ V
function forestBroad(pal: number) {
  const key = `b${pal}`;
  if (forestCache.has(key)) return forestCache.get(key)!;
  const colors = BROAD_PALS[pal];
  const p = new PixelBuffer(40, 46);
  // khoảng tối dưới tán và chạc cây
  p.ellipse(20, 31, 10, 6, colors[0]);
  for (let y = 26; y < 44; y++) {
    const spread = Math.max(0, (36 - y) * 0.75);
    for (const s of [-1, 1]) {
      const x = Math.round(20 + s * spread);
      p.rect(x - 1, y, 2, 1, FOREST_BARK.dark);
    }
    if (y >= 34) p.rect(18, y, 4, 1, y < 36 ? FOREST_BARK.dark : FOREST_BARK.base);
  }
  p.rect(18, 36, 1, 8, FOREST_BARK.light);
  p.rect(21, 36, 1, 8, FOREST_BARK.dark);
  p.rect(16, 43, 8, 1, FOREST_BARK.base);
  const lumps = [[20, 9, 9], [11, 13, 8], [29, 13, 8], [20, 18, 9], [6, 22, 6.5], [34, 22, 6.5], [14, 23, 7.5], [26, 23, 7.5], [9, 29, 6.5], [31, 29, 6.5]];
  for (let y = 0; y < 37; y++) {
    for (let x = 0; x < 40; x++) {
      let best: [number, number, number, number] | null = null;
      for (const [lx, ly, r] of lumps) {
        const dd = Math.hypot(x + 0.5 - lx, y + 0.5 - ly) / r;
        if (dd <= 1 && (!best || ly > best[1] || (ly === best[1] && dd < best[3]))) best = [lx, ly, r, dd];
      }
      if (!best) continue;
      const [lx, ly, r, dd] = best;
      const local = ((x + 0.5 - lx) + (y + 0.5 - ly)) / (r * 2);
      let v = 0.8 - (x - 20) / 80 - y / 48 - local * 0.6;
      if (dd > 0.82 && y + 0.5 > ly) v -= 0.22; // mép dưới mỗi chùm tối: thấy rõ từng chùm lá
      p.set(x, y, dither(v, x, y, colors));
    }
  }
  for (const [hx, hy] of [[15, 5], [7, 10], [24, 8], [16, 14], [3, 19], [26, 17], [11, 20], [6, 26]]) p.set(hx, hy, colors[5]);
  p.outline(-0.5);
  forestCache.set(key, p);
  return p;
}

// Chọn loại cây và chỗ lệch cho khối 2x2 ở ô (x, y)
function forestPick(x: number, y: number) {
  const kind = hash(x, y, 501);
  const pal = Math.floor(hash(x, y, 502) * 3);
  const p = kind < 0.42 ? forestBroad(pal) : forestPine(pal, kind > 0.78);
  const jx = Math.round((hash(x, y, 503) - 0.5) * 8);
  const jy = Math.round((hash(x, y, 504) - 0.5) * 5);
  return { p, broad: kind < 0.42, jx, jy };
}

// Hình cây vẽ sẵn ra canvas (vẽ bằng drawImage, nhanh hơn tô từng điểm ảnh: rừng có cả nghìn cây)
const spriteCanvases = new WeakMap<PixelBuffer, HTMLCanvasElement>();
function blitRows(ctx: Ctx, p: PixelBuffer, ix: number, iy: number, from: number, to: number) {
  if (to <= from) return;
  let c = spriteCanvases.get(p);
  if (!c) spriteCanvases.set(p, (c = p.toCanvas()));
  ctx.drawImage(c, 0, from, p.w, to - from, ix, iy + from, p.w, to - from);
}

// Vẽ cây cho khối 2x2 có góc trên trái ở ô (x, y): phần nằm trong khối (và thấp hơn) vào lớp objects, phần nhô lên trên
// khối vào lớp over (đè lên người đi phía sau cây)
function drawTree(objects: Ctx, over: Ctx, x: number, y: number, snow: boolean | undefined) {
  const ox = x * TILE;
  const oy = y * TILE;
  if (snow) {
    const p = pineTree(true);
    p.drawTo(objects, ox, oy - 16, 16, 48);
    p.drawTo(over, ox, oy - 16, 0, 16);
    return;
  }
  const { p, jx, jy } = forestPick(x, y);
  const ix = ox + 16 - p.w / 2 + jx;
  const iy = oy + 32 - p.h + jy;
  const cut = Math.max(0, Math.min(p.h, oy - iy));
  blitRows(over, p, ix, iy, 0, cut);
  blitRows(objects, p, ix, iy, cut, p.h);
}

// Bóng dưới gốc cây rừng (theo chỗ lệch của cây)
function treeShadow(ground: Ctx, x: number, y: number, snow: boolean | undefined) {
  if (snow) return ovalShadow(ground, x * TILE + TILE, (y + 2) * TILE - 2, 11, 2);
  const { broad, jx, jy } = forestPick(x, y);
  ovalShadow(ground, x * TILE + TILE + jx + 1, (y + 2) * TILE - 2 + jy, broad ? 15 : 12, 3);
}

// Các cây của rừng, xếp theo hàng từ trên xuống (cây hàng dưới đè lên cây hàng trên):
//  - cây chính: mỗi khối 2x2 ô 'T' ở toạ độ chẵn
//  - cây chen (không có ở bản đồ tuyết): khối lệch nửa nhịp (toạ độ lẻ) mà cả 4 ô đều là rừng, cho rừng rậm, không hở nền.
//    Ô ngoài bản đồ tính là rừng (fallback 'T'), nên dọc mép bản đồ có thêm cây đứng vắt ngang mép: chỉ thấy 1/2 hay 1/3
//    cây, như rừng còn kéo dài ra ngoài màn hình
function forestTrees(map: GameMap) {
  const trees: [number, number][] = [];
  const forest = (x: number, y: number) => map.tileAt(x, y) === 'T';
  for (let y = 0; y < map.height; y += 2) for (let x = 0; x < map.width; x += 2) if (forest(x, y)) trees.push([x, y]);
  if (!map.snow) {
    for (let y = -1; y < map.height; y += 2) {
      for (let x = -1; x < map.width; x += 2) {
        if (forest(x, y) && forest(x + 1, y) && forest(x, y + 1) && forest(x + 1, y + 1)) trees.push([x, y]);
      }
    }
  }
  return trees.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

// Bóng đổ mờ xuống nền phía dưới (cây, nhà)
function dropShadow(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(16,40,24,0.22)';
  ctx.fillRect(x, y, w, h);
}

// Bóng bầu dục dưới gốc cây (vẽ theo từng hàng pixel cho sắc nét)
function ovalShadow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(16,40,24,0.28)';
  for (let j = -ry; j <= ry; j++) {
    const hw = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2));
    ctx.fillRect(cx - hw, cy + j, hw * 2, 1);
  }
}

// Màu mái nhà
interface Roof {
  ink: string;
  light: string;
  base: string;
  dark: string;
  mat: string;
}
const ROOFS: Record<string, Roof> = {
  house: { ink: '#3a2414', light: '#d8a070', base: '#b8703c', dark: '#8a4c24', mat: '#a85a30' },
  lab: { ink: '#2a3040', light: '#d8e0ea', base: '#a8b4c4', dark: '#7a8698', mat: '#5a6a80' },
  gym: { ink: '#1a3040', light: '#88d8e8', base: '#3aa0b8', dark: '#287890', mat: '#3a8aa0' },
  gymGrass: { ink: '#1e3a14', light: '#a8e078', base: '#5aa83a', dark: '#3a7a28', mat: '#4a8a30' },
  gymElectric: { ink: '#3a2a08', light: '#ffe880', base: '#e8b820', dark: '#b88a10', mat: '#c89818' },
  gymWater: { ink: '#0e2a50', light: '#88c0f8', base: '#3a7ae0', dark: '#2a58b0', mat: '#2a6ad0' },
  gymFire: { ink: '#3a1408', light: '#f8a060', base: '#d85a28', dark: '#a83a18', mat: '#c04a20' },
  gymRock: { ink: '#2a2420', light: '#c8b8a0', base: '#8a7860', dark: '#5e5040', mat: '#6a5a48' },
  gymPsychic: { ink: '#2a1040', light: '#e0a8f8', base: '#a858d8', dark: '#7a38a8', mat: '#8a48b8' },
  gymIce: { ink: '#14304a', light: '#e8f8ff', base: '#98d0f0', dark: '#68a8d0', mat: '#78b8e0' },
  store: { ink: '#3a1a08', light: '#f8b070', base: '#e07830', dark: '#b05818', mat: '#c86020' },
  bikeShop: { ink: '#0e3a34', light: '#88e0c8', base: '#30a888', dark: '#207a62', mat: '#2a9078' },
  league: { ink: '#2a1840', light: '#f8e088', base: '#d8a830', dark: '#a87818', mat: '#7a48b8' },
  houseRed: { ink: '#3a1010', light: '#f08868', base: '#c83a2a', dark: '#982818', mat: '#b03020' },
  houseYellow: { ink: '#3a2a08', light: '#f8d878', base: '#d8a030', dark: '#a87818', mat: '#b88820' },
  houseGreen: { ink: '#14301c', light: '#88c8a0', base: '#3a8a58', dark: '#286a40', mat: '#2a7a48' },
};

// Chữ pixel 5 dòng cho biển hiệu
const GLYPHS: Record<string, string[]> = {
  M: ['10001', '11011', '10101', '10001', '10001'],
  A: ['010', '101', '111', '101', '101'],
  R: ['110', '101', '110', '101', '101'],
  T: ['111', '010', '010', '010', '010'],
  L: ['100', '100', '100', '100', '111'],
  B: ['110', '101', '110', '101', '110'],
  G: ['011', '100', '101', '101', '011'],
  Y: ['101', '101', '010', '010', '010'],
  E: ['111', '100', '110', '100', '111'],
  U: ['101', '101', '101', '101', '111'],
  S: ['011', '100', '010', '001', '110'],
  H: ['101', '101', '111', '101', '101'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  I: ['111', '010', '010', '010', '111'],
  K: ['101', '101', '110', '101', '101'],
};

function drawWord(ctx: Ctx, word: string, x: number, y: number, color: string) {
  let cx = x;
  for (const ch of word) {
    GLYPHS[ch].forEach((row, j) => [...row].forEach((bit, i) => bit === '1' && px(ctx, color, cx + i, y + j)));
    cx += GLYPHS[ch][0].length + 1;
  }
}

const wordWidth = (word: string) => [...word].reduce((w, ch) => w + GLYPHS[ch][0].length + 1, -1);

// Khung nhà kiểu Gen 5: tường ốp ván, mái ngói xếp lớp có mạch so le, viền mái sáng. w: chiều rộng px (64 hoặc 80)
function drawShell(ctx: Ctx, ox: number, oy: number, w: number, roof: Roof) {
  px(ctx, '#504038', ox + 2, oy + 26, w - 4, 34);
  px(ctx, '#f8f0d8', ox + 3, oy + 27, w - 6, 32);
  for (let r = 31; r < 58; r += 5) px(ctx, '#e6dabe', ox + 3, oy + r, w - 6, 1);
  px(ctx, '#e4d8b8', ox + w - 14, oy + 27, 11, 32);
  px(ctx, '#504038', ox + 1, oy + 58, w - 2, 6);
  px(ctx, '#a0a8b0', ox + 2, oy + 59, w - 4, 4);
  px(ctx, '#c8d0d8', ox + 2, oy + 59, w - 4, 1);
  for (let r = 0; r <= 27; r++) {
    const inset = r < 4 ? 4 - r : 0;
    px(ctx, roof.ink, ox + inset, oy + r, w - 2 * inset, 1);
    if (r < 1 || r > 25) continue;
    const row = Math.floor((r - 3) / 5);
    const color = r <= 2 ? roof.light : (r - 3) % 5 === 4 ? roof.dark : (r - 3) % 5 === 0 ? shadeHex(roof.base, 0.15) : roof.base;
    px(ctx, color, ox + inset + 1, oy + r, w - 2 - 2 * inset, 1);
    // mạch ngói dọc, so le giữa các hàng
    if (r > 3 && (r - 3) % 5 !== 4) {
      for (let x = (row % 2) * 4 + 4; x < w - 4; x += 8) px(ctx, shadeHex(roof.base, -0.18), ox + x, oy + r, 1, 1);
    }
  }
  // mép mái đổ bóng xuống tường
  px(ctx, '#b8a888', ox + 3, oy + 28, w - 6, 2);
  px(ctx, '#d0c4a4', ox + 3, oy + 30, w - 6, 1);
}

// Cửa sổ khung trắng, kính xanh có rèm và bậu cửa
function drawWindow(ctx: Ctx, x: number, y: number) {
  px(ctx, '#506070', x, y, 16, 14);
  px(ctx, '#f8f8f8', x + 1, y + 1, 14, 12);
  px(ctx, '#88c4f0', x + 2, y + 2, 12, 10);
  px(ctx, '#d8f0ff', x + 3, y + 3, 3, 2);
  px(ctx, '#d8f0ff', x + 3, y + 5, 1, 2);
  px(ctx, '#f8f8f8', x + 7, y + 2, 2, 10);
  px(ctx, '#f8f8f8', x + 2, y + 6, 12, 1);
  px(ctx, '#e88888', x + 2, y + 2, 2, 4);
  px(ctx, '#e88888', x + 12, y + 2, 2, 4);
  px(ctx, '#504038', x - 1, y + 13, 18, 2);
  px(ctx, '#d8ccb0', x - 1, y + 13, 18, 1);
}
// Mép trái cửa (pixel, tính từ góc nhà): nhà lớn 5 ô cửa ở giữa, nhà nhỏ 4 ô cửa ở ô thứ 2
const DOOR_X: Record<string, number> = { center: 31, lab: 47, gym: 31, mart: 15, house: 15, store: 15, bikeShop: 15, league: 47 };

// Ô kính của cửa trên bản đồ (pixel 16px/ô), để làm hiệu ứng cửa trượt mở khi ra vào (phòng thí nghiệm: cửa gỗ ô kính)
export function doorGlass(building: MapBuilding) {
  if (building.type === 'lab') return { x: building.x * TILE + DOOR_X.lab + 2, y: building.y * TILE + LAB_SIZE.roof + 6, w: 14, h: 15 };
  return { x: building.x * TILE + DOOR_X[building.type] + 1, y: building.y * TILE + 42, w: 16, h: 17 };
}

// Cửa kính có mái hiên, dx: mép trái cửa (rộng 18px)
function drawDoor(ctx: Ctx, ox: number, oy: number, dx: number, roof: Roof) {
  px(ctx, roof.ink, ox + dx - 3, oy + 36, 24, 5);
  px(ctx, roof.base, ox + dx - 2, oy + 37, 22, 3);
  px(ctx, '#404a58', ox + dx, oy + 41, 18, 18);
  px(ctx, '#7ac0f0', ox + dx + 1, oy + 42, 16, 17);
  px(ctx, '#404a58', ox + dx + 8, oy + 42, 2, 17);
  px(ctx, '#c8ecff', ox + dx + 2, oy + 43, 3, 7);
  px(ctx, '#c8ecff', ox + dx + 11, oy + 43, 3, 7);
  px(ctx, roof.mat, ox + dx, oy + 59, 18, 4);
}

// Nhà lớn 80x64 (5x4 ô), cửa ở giữa: gym (biển GYM). Pokémon Center vẽ riêng (drawPokeCenter)
// roofKey: màu mái riêng (mặc định theo loại nhà)
function drawBigBuilding(ctx: Ctx, ox: number, oy: number, type: string, roofKey: string | undefined) {
  const roof = ROOFS[roofKey ?? type];
  drawShell(ctx, ox, oy, 80, roof);
  px(ctx, roof.ink, ox + 27, oy + 5, 26, 18);
  px(ctx, '#fff8f0', ox + 28, oy + 6, 24, 16);
  drawWord(ctx, 'GYM', ox + 40 - Math.floor(wordWidth('GYM') / 2), oy + 12, roof.ink);
  drawWindow(ctx, ox + 9, oy + 33);
  drawWindow(ctx, ox + 55, oy + 33);
  drawDoor(ctx, ox, oy, DOOR_X[type], roof);
}

// Pokémon Center 80x64 (5x4 ô): mái bằng đỏ lợp ô vuông viền khung xám bo góc, mép mái trước đỏ sẫm, gờ mái xám;
// tường xám nhạt ốp ván ngang, dải kính xanh hai bên phía trên; giữa mặt tiền là tháp xám bo tròn nhô lên mái mang biểu tượng
// Poké Ball, mái hiên đỏ ngay dưới, cửa kính trượt hai cánh (ô kính khớp doorGlass), hai cột tối hai bên cửa
const PC = {
  frameHi: '#f2f4f8', frame: '#d4d8e0', frameMid: '#b4bac6', frameDark: '#868c9a',
  red: '#d8402a', redTile: '#ee6248', redHi: '#f8907a', redDark: '#a82c1c', redDeep: '#7e2014',
  wall: '#dfe3ea', wallLine: '#aeb4c0', wallDark: '#9aa0ac', pillar: '#4a505c', pillarLit: '#6a7280',
  glass: '#3a7ec8', glassLit: '#8ccaf4', glassDark: '#285c9c', glassFrame: '#2c3444',
};
let pokeCenterSprite: PixelBuffer | null = null;
function pokeCenterArt() {
  if (pokeCenterSprite) return pokeCenterSprite;
  const c = PC;
  const p = new PixelBuffer(80, 64);
  // Mái: khung xám bo góc bao quanh mặt mái đỏ
  const roundRect = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    for (let j = 0; j < h; j++) {
      const dy = j < r ? r - j : j >= h - r ? j - (h - r - 1) : 0;
      const cut = dy ? Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy))) : 0;
      p.rect(x + cut, y + j, w - cut * 2, 1, color);
    }
  };
  roundRect(2, 1, 76, 30, 5, c.frameMid);
  roundRect(2, 1, 76, 28, 5, c.frame);
  roundRect(3, 1, 74, 3, 4, c.frameHi);
  // mặt mái đỏ (phần bằng phía trên) lợp ô vuông sáng, mép mái phía trước nghiêng đỏ sẫm
  roundRect(6, 4, 68, 19, 3, c.red);
  for (let y = 6; y < 21; y += 4) {
    for (let x = 8; x < 72; x += 5) {
      p.rect(x, y, 4, 3, c.redTile);
      p.rect(x, y, 4, 1, c.redHi);
      p.rect(x, y + 2, 4, 1, c.red);
    }
  }
  for (let j = 0; j < 5; j++) p.rect(6 + j, 22 + j, 68 - j * 2, 1, j === 0 ? c.redDark : c.redDeep);
  p.rect(6, 22, 68, 1, c.redDark);
  // gờ mái xám chạy ngang dưới mép mái
  p.rect(3, 27, 74, 3, c.frame);
  p.rect(3, 27, 74, 1, c.frameHi);
  p.rect(3, 30, 74, 1, c.frameDark);
  // Tường: ốp ván ngang xám nhạt, dải kính xanh phía trên hai bên, cột tối ở hai góc
  p.rect(4, 31, 72, 27, c.wall);
  for (let y = 43; y < 57; y += 3) p.rect(4, y, 72, 1, c.wallLine);
  p.rect(4, 31, 72, 2, c.wallDark);
  for (const [x0, x1] of [[7, 27], [53, 73]]) {
    p.rect(x0, 33, x1 - x0, 9, c.glassFrame);
    p.rect(x0 + 1, 34, x1 - x0 - 2, 7, c.glass);
    p.rect(x0 + 1, 34, x1 - x0 - 2, 1, c.glassDark);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) p.set(x0 + 3 + k * 6 + i, 40 - i, c.glassLit);
    p.rect(Math.round((x0 + x1) / 2), 34, 1, 7, c.glassFrame);
    p.rect(x0 - 1, 42, x1 - x0 + 2, 1, c.wallDark); // bậu kính
  }
  for (const x of [4, 73]) {
    p.rect(x, 31, 3, 27, c.pillar);
    p.rect(x + 1, 31, 1, 27, c.pillarLit);
  }
  // Chân tường và bậc thềm
  p.rect(3, 57, 74, 2, c.pillar);
  p.rect(3, 59, 74, 4, '#a0a6b0');
  p.rect(3, 59, 74, 1, '#c8ccd4');
  // Hai cột tối hai bên cửa
  for (const x of [25, 51]) {
    p.rect(x, 40, 4, 19, c.pillar);
    p.rect(x + 1, 40, 1, 19, c.pillarLit);
  }
  // Cửa kính trượt (ô kính x 32-47, y 42-58 khớp doorGlass)
  p.rect(29, 41, 22, 18, c.glassFrame);
  p.rect(32, 42, 16, 17, c.glass);
  p.rect(32, 42, 16, 2, c.glassDark);
  p.rect(39, 42, 2, 17, c.glassFrame);
  for (const gx of [33, 42]) {
    for (let i = 0; i < 4; i++) p.set(gx + i, 48 - i, c.glassLit);
    for (let i = 0; i < 2; i++) p.set(gx + i, 51 - i, c.glassLit);
  }
  // Mái hiên đỏ trên cửa
  p.rect(24, 36, 32, 5, c.redDark);
  p.rect(25, 36, 30, 3, c.red);
  p.rect(25, 36, 30, 1, c.redHi);
  p.rect(26, 41, 28, 1, c.redDeep);
  // Tháp xám bo tròn nhô lên mái, ôm biểu tượng Poké Ball
  const cx = 40;
  const cy = 27;
  p.ellipse(cx, cy, 11, 11, c.frameMid, (x, y) => y <= cy + 4);
  p.ellipse(cx, cy, 10.2, 10.2, c.frame, (x, y) => y <= cy + 4);
  p.ellipse(cx, cy - 1, 9, 9, c.frameHi, (x, y) => y < cy - 7);
  p.rect(29, cy + 4, 22, 5, c.frame);
  p.rect(29, cy + 8, 22, 1, c.frameDark);
  // biểu tượng: vòng viền tối, nửa trên đỏ, nửa dưới trắng, nút tròn giữa
  p.ellipse(cx, cy, 7.6, 7.6, '#3a2020');
  p.ellipse(cx, cy, 6.6, 6.6, c.red, (x, y) => y < cy - 1);
  p.ellipse(cx, cy, 6.6, 6.6, '#f8f8f8', (x, y) => y > cy);
  p.ellipse(cx - 2, cy - 4, 2, 1.2, c.redHi);
  p.ellipse(cx, cy, 2.8, 2.8, '#3a2020');
  p.ellipse(cx, cy, 1.8, 1.8, '#ffffff');
  p.outline(-0.62);
  pokeCenterSprite = p;
  return p;
}
function drawPokeCenter(ctx: Ctx, ox: number, oy: number) {
  pokeCenterArt().drawTo(ctx, ox, oy);
}

// Poké Mart 64x64 (4x4 ô): mái bằng xanh dương vát góc, lòng mái trũng tối, biển hiệu MART dựng đứng trên nóc đổ bóng
// xuống lòng mái, viền vàng dưới mép mái; mặt tiền là dãy kính xanh lớn (cửa kính ở ô thứ 2 khớp doorGlass), cột tối xen giữa
const MART = {
  blue: '#3e68c4', blueHi: '#7aa2ec', blueDark: '#2a4a96', blueDeep: '#1e3672',
  tray: '#2c3448', trayLit: '#3e485e', gold: '#d8a838', goldDark: '#a87a20',
  wall: '#e4e8ee', wallLine: '#c4cad4', pillar: '#3a404c', pillarLit: '#5a6270',
  glass: '#3a86c8', glassLit: '#a0d8f8', glassDark: '#2a62a0', glassFrame: '#2a3240',
};
let martSprite: PixelBuffer | null = null;
function martArt() {
  if (martSprite) return martSprite;
  const c = MART;
  const p = new PixelBuffer(64, 64);
  // Mái: khối bát giác xanh, lòng mái tối trũng xuống, mép trước dày có viền vàng
  const octo = (x: number, y: number, w: number, h: number, cut: number, color: string) => {
    for (let j = 0; j < h; j++) {
      const k = Math.max(0, cut - j, j - (h - 1 - cut));
      p.rect(x + k, y + j, w - k * 2, 1, color);
    }
  };
  octo(2, 4, 60, 26, 4, c.blue);
  octo(3, 4, 58, 2, 3, c.blueHi);
  octo(6, 8, 52, 14, 3, c.blueDeep);
  octo(7, 9, 50, 12, 3, c.tray);
  octo(11, 11, 42, 8, 2, c.trayLit);
  p.rect(4, 23, 56, 5, c.blueDark);
  p.rect(4, 23, 56, 1, c.blue);
  p.rect(3, 28, 58, 2, c.gold);
  p.rect(3, 29, 58, 1, c.goldDark);
  // Biển hiệu dựng trên nóc: mặt trên sáng, mặt trước xanh có khung trắng (chữ MART vẽ sau), bóng đổ xuống lòng mái
  p.rect(20, 15, 24, 3, '#20283a');
  p.rect(18, 1, 26, 14, c.blueDark);
  p.rect(19, 1, 24, 2, c.blueHi);
  p.rect(19, 3, 24, 11, c.blue);
  p.rect(20, 4, 22, 9, '#f4f8ff');
  p.rect(21, 5, 20, 7, c.blue);
  for (const lx of [22, 39]) p.rect(lx, 15, 1, 3, c.blueDeep); // chân biển
  // Tường và mặt tiền kính
  p.rect(3, 30, 58, 28, c.wall);
  for (let y = 33; y < 57; y += 3) p.rect(3, y, 58, 1, c.wallLine);
  p.rect(3, 30, 58, 2, '#9aa0ac');
  p.rect(5, 34, 54, 24, c.glassFrame);
  const pane = (x: number, y: number, w: number, h: number) => {
    p.rect(x, y, w, h, c.glass);
    p.rect(x, y, w, 1, c.glassDark);
    for (let i = 0; i < Math.min(w, h) - 2; i++) {
      p.set(x + 2 + i, y + h - 2 - i, c.glassLit);
      if (i < Math.min(w, h) - 5) p.set(x + 5 + i, y + h - 2 - i, c.glassLit);
    }
  };
  pane(7, 36, 7, 22);
  pane(16, 36, 16, 5); // ô kính trên cửa
  pane(35, 36, 22, 22);
  // cửa kính hai cánh (ô kính x 16-31, y 42-58)
  p.rect(16, 42, 16, 17, c.glass);
  p.rect(16, 42, 16, 1, c.glassDark);
  p.rect(23, 42, 2, 17, c.glassFrame);
  for (const gx of [17, 26]) {
    for (let i = 0; i < 4; i++) p.set(gx + i, 48 - i, c.glassLit);
    for (let i = 0; i < 2; i++) p.set(gx + i, 51 - i, c.glassLit);
  }
  for (const x of [3, 33, 59]) {
    p.rect(x, 32, 2, 26, c.pillar);
    p.set(x, 32, c.pillarLit);
    p.rect(x, 33, 1, 25, c.pillarLit);
  }
  // Chân tường và vỉa hè trước cửa
  p.rect(2, 57, 60, 2, c.pillar);
  p.rect(2, 59, 60, 4, '#a0a6b0');
  p.rect(2, 59, 60, 1, '#c8ccd4');
  p.outline(-0.62);
  martSprite = p;
  return p;
}
function drawPokeMart(ctx: Ctx, ox: number, oy: number) {
  martArt().drawTo(ctx, ox, oy);
  drawWord(ctx, 'MART', ox + 31 - Math.floor(wordWidth('MART') / 2), oy + 6, '#ffffff');
}

// Phòng thí nghiệm 112x80 (7x5 ô), to hơn hẳn nhà dân: mái ngói vàng đất lợp ô vuông có mảng rêu cũ, khung kim loại
// xám sẫm bao quanh mái, hộp cửa sổ trời trên mái, ống thông gió; tường đá xám dưới mái với hai cặp cửa sổ kính xanh,
// cửa gỗ có ô kính (giữa ô thứ 4), đèn tường cạnh cửa và biển LAB trên mái hiên
const LAB = {
  frame: '#3e4048', frameLit: '#6a6e78', frameDark: '#26282e',
  tile: ['#d2a850', '#c89c44', '#dab45c'], tileDark: '#a8803a', tileLine: '#b48a3e', moss: '#a08848', mossDark: '#8a7440',
  stone: '#8e8a84', stoneLit: '#aaa69e', stoneDark: '#6a6660', mortar: '#5a5650',
  glassFrame: '#2e3446', glass: '#4a6ad0', glassLit: '#9ab8f8',
  wood: '#9a6634', woodLit: '#c08850', woodDark: '#5e3a1c',
};
export const LAB_SIZE = { w: 112, h: 80, roof: 52 };
function drawLab(ctx: Ctx, ox: number, oy: number) {
  const c = LAB;
  const { w, h, roof } = LAB_SIZE;
  // Mái: các hàng ngói ô vuông 8x6, so le nửa viên giữa các hàng, màu lệch nhẹ theo viên; vài mảng ngói cũ sẫm màu
  px(ctx, c.frameDark, ox, oy, w, roof + 1);
  for (let r = 0; r * 6 < roof - 6; r++) {
    const y = oy + 4 + r * 6;
    const rowH = Math.min(6, oy + roof - 1 - y);
    for (let i = -1; i * 8 < w; i++) {
      const x = ox + 4 + i * 8 + (r % 2) * 4;
      const x0 = Math.max(ox + 4, x);
      const x1 = Math.min(ox + w - 4, x + 8);
      if (x1 <= x0) continue;
      const n = hash(i + 20, r, 401);
      const patch = hash(Math.floor((i + (r % 2) * 0.5) / 3), Math.floor(r / 2), 402) < 0.22;
      const base = patch ? (n < 0.5 ? c.moss : c.mossDark) : c.tile[Math.floor(n * 3)];
      px(ctx, base, x0, y, x1 - x0, rowH);
      px(ctx, shadeHex(base, 0.12), x0, y, x1 - x0, 1);
      if (rowH >= 6) px(ctx, c.tileDark, x0, y + 5, x1 - x0, 1);
      if (x >= ox + 4) px(ctx, c.tileLine, x, y + 1, 1, rowH - 2);
    }
  }
  // Khung kim loại: thanh nóc trên cùng, hai cột hai bên mái, xà mái hiên phía dưới
  px(ctx, c.frame, ox, oy, w, 4);
  px(ctx, c.frameLit, ox + 1, oy + 1, w - 2, 1);
  for (const fx of [0, w - 4]) {
    px(ctx, c.frame, ox + fx, oy, 4, roof);
    px(ctx, c.frameLit, ox + fx + 1, oy + 1, 1, roof - 2);
    px(ctx, c.frameDark, ox + fx + 3, oy + 4, 1, roof - 4);
    for (let y = 10; y < roof - 4; y += 12) px(ctx, '#9aa0aa', ox + fx + 1, oy + y, 2, 2); // đinh tán
  }
  px(ctx, c.frame, ox, oy + roof - 4, w, 5);
  px(ctx, c.frameLit, ox + 1, oy + roof - 4, w - 2, 1);
  px(ctx, c.frameDark, ox, oy + roof, w, 1);
  // Hộp cửa sổ trời trên mái (góc trên trái): mặt trên sáng, mặt trước có ô kính tối phản chiếu trời
  const sx = ox + 12;
  const sy = oy + 7;
  px(ctx, c.frameDark, sx - 1, sy - 1, 30, 25);
  px(ctx, '#e6dece', sx, sy, 28, 6);
  px(ctx, '#f6f0e4', sx, sy, 28, 1);
  px(ctx, '#c8bca6', sx, sy + 6, 28, 17);
  px(ctx, '#aa9e88', sx + 22, sy + 6, 6, 17);
  px(ctx, c.glassFrame, sx + 4, sy + 9, 17, 9);
  px(ctx, '#3a4a6a', sx + 5, sy + 10, 15, 7);
  px(ctx, '#8aa8d8', sx + 6, sy + 11, 4, 1);
  px(ctx, '#6a88c0', sx + 6, sy + 12, 2, 1);
  px(ctx, 'rgba(40,24,10,0.3)', sx, sy + 23, 30, 2); // bóng đổ xuống mái
  // Ống thông gió nhỏ bên phải mái
  px(ctx, c.frameDark, ox + 86, oy + 10, 10, 12);
  px(ctx, '#9aa0aa', ox + 87, oy + 11, 8, 10);
  px(ctx, '#c8ced8', ox + 87, oy + 11, 8, 2);
  px(ctx, '#6a707a', ox + 87, oy + 15, 8, 1);
  px(ctx, 'rgba(40,24,10,0.3)', ox + 86, oy + 22, 11, 2);
  // Biển LAB trên mái hiên, ngay trên cửa
  px(ctx, c.frameDark, ox + 42, oy + roof - 13, 28, 11);
  px(ctx, '#f6f8fa', ox + 43, oy + roof - 12, 26, 9);
  drawWord(ctx, 'LAB', ox + 56 - Math.floor(wordWidth('LAB') / 2), oy + roof - 10, '#3a5ab8');

  // Tường đá dưới mái: các viên đá xây so le, mạch vữa sẫm, mép trên khuất bóng mái
  const wy = oy + roof + 1;
  const wh = h - roof - 3;
  px(ctx, c.mortar, ox + 2, wy, w - 4, wh);
  for (let r = 0; r * 5 < wh; r++) {
    const y = wy + r * 5;
    const rh = Math.min(4, wy + wh - y);
    for (let i = -1; i * 10 < w; i++) {
      const x0 = Math.max(ox + 2, ox + 2 + i * 10 + (r % 2) * 5);
      const x1 = Math.min(ox + w - 2, ox + 2 + i * 10 + (r % 2) * 5 + 9);
      if (x1 <= x0) continue;
      const n = hash(i + 40, r, 403);
      const base = n < 0.3 ? c.stoneDark : n < 0.8 ? c.stone : c.stoneLit;
      px(ctx, base, x0, y, x1 - x0, rh);
      px(ctx, shadeHex(base, 0.15), x0, y, x1 - x0, 1);
    }
  }
  px(ctx, 'rgba(20,16,10,0.35)', ox + 2, wy, w - 4, 3);
  // Chân tường
  px(ctx, c.frameDark, ox + 1, oy + h - 3, w - 2, 3);
  px(ctx, '#7a7670', ox + 2, oy + h - 3, w - 4, 1);
  // Hai cặp cửa sổ kính xanh hai bên cửa
  for (const wx of [8, 26, 72, 90]) {
    const x = ox + wx;
    const y = wy + 4;
    px(ctx, c.glassFrame, x, y, 14, 13);
    px(ctx, c.glass, x + 1, y + 1, 12, 11);
    px(ctx, c.glassLit, x + 2, y + 2, 3, 1);
    px(ctx, c.glassLit, x + 2, y + 3, 1, 3);
    px(ctx, c.glassFrame, x + 7, y + 1, 1, 11);
    px(ctx, '#d8d4cc', x - 1, y + 13, 16, 2); // bậu cửa
    px(ctx, '#f0ece4', x - 1, y + 13, 16, 1);
  }
  // Cửa gỗ có ô kính (giữa ô thứ 4): khung gỗ sẫm, cánh cửa, kính xanh (WorldScene.openDoor vẽ khe tối đè lên ô kính)
  const dx = ox + DOOR_X.lab;
  const dy = wy + 1;
  px(ctx, c.woodDark, dx - 1, dy, 20, h - roof - 3);
  px(ctx, c.wood, dx, dy + 1, 18, h - roof - 4);
  px(ctx, c.woodLit, dx, dy + 1, 18, 1);
  px(ctx, c.glassFrame, dx + 1, dy + 3, 16, 17);
  px(ctx, c.glass, dx + 2, dy + 4, 14, 15);
  px(ctx, c.glassLit, dx + 3, dy + 5, 3, 1);
  px(ctx, c.glassLit, dx + 3, dy + 6, 1, 4);
  px(ctx, c.glassFrame, dx + 8, dy + 4, 2, 15);
  px(ctx, '#f0d070', dx + 14, dy + 12, 2, 2); // tay nắm
  px(ctx, '#7a6a5a', dx - 3, oy + h - 2, 24, 2); // bậc thềm
  // Đèn tường cạnh cửa
  px(ctx, c.frameDark, dx + 22, dy + 3, 5, 6);
  px(ctx, '#ffe890', dx + 23, dy + 4, 3, 4);
}

// Cửa sổ áp mái của nhà 2 tầng (phòng ngủ tầng trên): mái nhỏ hình tam giác, cửa sổ kính, bậu cửa
function drawDormer(ctx: Ctx, ox: number, oy: number, roof: Roof) {
  for (let r = 0; r < 6; r++) {
    px(ctx, roof.ink, ox + 6 - r - 1, oy + r, (r + 1) * 2 + 2, 1);
    px(ctx, r < 2 ? roof.light : roof.base, ox + 6 - r, oy + r, (r + 1) * 2, 1);
  }
  px(ctx, roof.ink, ox, oy + 6, 14, 1);
  px(ctx, '#504038', ox + 1, oy + 7, 12, 10);
  px(ctx, '#f8f0d8', ox + 2, oy + 7, 10, 9);
  px(ctx, '#506070', ox + 3, oy + 8, 8, 7);
  px(ctx, '#88c4f0', ox + 4, oy + 9, 6, 5);
  px(ctx, '#d8f0ff', ox + 4, oy + 9, 2, 2);
  px(ctx, '#f8f8f8', ox + 6, oy + 9, 1, 5);
  px(ctx, '#504038', ox, oy + 16, 14, 2);
  px(ctx, '#d8ccb0', ox, oy + 16, 14, 1);
}

// Nhà của bạn (building.style 'cottage', 64x64 như nhà nhỏ): mái ngói đỏ hai mái dốc có sống mái giữa, đầu hồi phía trước
// khung gỗ trát vữa kem với hai cửa sổ xanh, ống khói đá trên mái phải. Tầng trệt: dầm gỗ, cột gỗ, cửa gỗ đỏ có núm vàng
// (cùng chỗ cửa nhà nhỏ để hiệu ứng mở cửa khớp), hai cửa sổ xanh có bồn hoa, bậc đá trước cửa
// building.roof chọn bảng màu: mặc định mái đỏ cửa đỏ (nhà bạn), 'blue' mái xanh dương cửa xanh (nhà Gary)
const COTTAGE_BASE = {
  wood: '#5a3420', woodLight: '#8a5a38', plaster: '#ece4d0', plasterShade: '#d2c8b0', wall: '#e2dccb', wallShade: '#c4bca8',
  glass: '#4a70d8', glassLight: '#9cc0f8',
};
// Bảng màu một kiểu nhà cottage: phần chung + mái ngói và cửa
type CottagePalette = typeof COTTAGE_BASE & Record<'ink' | 'tile' | 'tileLight' | 'tileDark' | 'tileShade' | 'tileShadeLight' | 'door' | 'doorLight' | 'doorDark', string>;
const COTTAGE: Record<string, CottagePalette> = {
  red: {
    ...COTTAGE_BASE,
    ink: '#3a140c', tile: '#c8503a', tileLight: '#e47456', tileDark: '#9a3424', tileShade: '#a84230', tileShadeLight: '#c05a40',
    door: '#c03434', doorLight: '#e05454', doorDark: '#8a2020',
  },
  blue: {
    ...COTTAGE_BASE,
    ink: '#101c40', tile: '#3a64c8', tileLight: '#5a8ae8', tileDark: '#26449a', tileShade: '#3254b0', tileShadeLight: '#4670d0',
    door: '#3a6ac8', doorLight: '#5a8ae0', doorDark: '#24489a', glass: '#5a5ad8',
  },
};
function drawCottage(ctx: Ctx, ox: number, oy: number, roofKey: string | undefined) {
  // roofKey trống: COTTAGE['undefined'] là undefined, dùng mái đỏ
  const c = COTTAGE[roofKey as string] ?? COTTAGE.red;
  const W = 64;
  const mid = 31.5;
  // mép dưới mái (đường xiên từ đỉnh đầu hồi xuống hai bên hiên)
  const eave = (x: number) => Math.round(14 + Math.abs(x - mid) * 0.62);
  // ---- tầng trệt ----
  px(ctx, c.wood, ox + 1, oy + 36, W - 2, 24);
  px(ctx, c.wall, ox + 2, oy + 38, W - 4, 21);
  px(ctx, c.wallShade, ox + 2, oy + 38, W - 4, 2);
  for (const x of [1, 34, 60]) {
    px(ctx, c.wood, ox + x, oy + 36, 3, 23);
    px(ctx, c.woodLight, ox + x, oy + 36, 1, 23);
  }
  // cửa gỗ đỏ (mép trái 15, rộng 18 như cửa nhà nhỏ)
  px(ctx, c.ink, ox + 15, oy + 40, 18, 20);
  px(ctx, c.door, ox + 16, oy + 41, 16, 18);
  px(ctx, c.doorLight, ox + 16, oy + 41, 16, 1);
  px(ctx, c.doorDark, ox + 23, oy + 42, 1, 17);
  px(ctx, c.doorDark, ox + 17, oy + 50, 5, 1);
  px(ctx, c.doorDark, ox + 25, oy + 50, 6, 1);
  px(ctx, c.glass, ox + 25, oy + 43, 5, 5);
  px(ctx, c.glassLight, ox + 25, oy + 43, 2, 2);
  px(ctx, '#f0c040', ox + 18, oy + 52, 2, 2);
  px(ctx, '#fff0a0', ox + 18, oy + 52, 1, 1);
  // hai cửa sổ có bồn hoa
  for (const wx of [38, 49]) {
    px(ctx, c.ink, ox + wx, oy + 41, 10, 10);
    px(ctx, '#f4f4f0', ox + wx + 1, oy + 42, 8, 8);
    px(ctx, c.glass, ox + wx + 2, oy + 43, 6, 6);
    px(ctx, c.glassLight, ox + wx + 2, oy + 43, 2, 2);
    px(ctx, '#f4f4f0', ox + wx + 4, oy + 43, 1, 6);
    px(ctx, '#f4f4f0', ox + wx + 2, oy + 45, 6, 1);
    // bồn hoa
    px(ctx, c.ink, ox + wx - 1, oy + 51, 12, 5);
    px(ctx, '#9a5a2a', ox + wx, oy + 52, 10, 3);
    px(ctx, '#c07a40', ox + wx, oy + 52, 10, 1);
    for (let i = 0; i < 5; i++) {
      px(ctx, '#3a8a3a', ox + wx + i * 2, oy + 50, 2, 1);
      px(ctx, ['#e84848', '#f08ac0', '#f8d048', '#e84848', '#f08ac0'][i], ox + wx + i * 2 + (i % 2), oy + 49, 1, 1);
    }
  }
  // móng đá và bậc cửa
  px(ctx, '#5a5a64', ox + 1, oy + 59, W - 2, 5);
  px(ctx, '#9a9aa6', ox + 2, oy + 60, W - 4, 3);
  px(ctx, '#c0c0ca', ox + 2, oy + 60, W - 4, 1);
  px(ctx, '#b8b4aa', ox + 13, oy + 59, 22, 4);
  px(ctx, '#dad6cc', ox + 13, oy + 59, 22, 1);
  // ---- đầu hồi: trát vữa kem, khung gỗ, hai cửa sổ nhỏ ----
  for (let x = 2; x < W - 2; x++) {
    const top = eave(x) + 1;
    if (top < 36) px(ctx, c.plaster, ox + x, oy + top, 1, 36 - top);
  }
  px(ctx, c.plasterShade, ox + 2, oy + 33, W - 4, 3);
  for (const wx of [20, 36]) {
    px(ctx, c.wood, ox + wx - 1, oy + 22, 10, 11);
    px(ctx, c.glass, ox + wx, oy + 23, 8, 9);
    px(ctx, c.glassLight, ox + wx, oy + 23, 3, 3);
    px(ctx, c.wood, ox + wx + 3, oy + 23, 2, 9);
    px(ctx, c.wood, ox + wx, oy + 27, 8, 1);
  }
  px(ctx, c.wood, ox + 30, oy + 15, 4, 21); // cột giữa đầu hồi
  for (let i = 0; i < 12; i++) {
    // thanh giằng chéo hai bên
    px(ctx, c.wood, ox + 7 + i, oy + 35 - Math.round(i * 0.55), 2, 1);
    px(ctx, c.wood, ox + 55 - i, oy + 35 - Math.round(i * 0.55), 2, 1);
  }
  // dầm ngang dưới đầu hồi (mái hiên tầng trệt)
  px(ctx, c.ink, ox, oy + 35, W, 4);
  px(ctx, c.woodLight, ox + 1, oy + 36, W - 2, 1);
  px(ctx, c.wood, ox + 1, oy + 37, W - 2, 1);
  // ---- mái ngói ----
  for (let x = 0; x < W; x++) {
    const bottom = eave(x);
    const left = x < mid;
    for (let y = 0; y <= bottom; y++) {
      // bo góc trên
      if (y < 3 && (x < 3 - y || x > W - 4 + y)) continue;
      let col;
      if (y === bottom || y === 0 || x === 0 || x === W - 1 || (y < 3 && (x === 3 - y || x === W - 4 + y))) col = c.ink;
      else {
        // hàng ngói 5px, mạch dọc so le mỗi 6px, viền sáng trên mỗi hàng; mái phải khuất sáng
        const row = Math.floor((y - 1) / 5);
        const ry = (y - 1) % 5;
        const seam = (x + (row % 2) * 3) % 6 === 0 && ry < 4;
        if (ry === 4) col = left ? c.tileDark : shadeHex(c.tileDark, -0.12);
        else if (ry === 0) col = left ? c.tileLight : c.tileShadeLight;
        else col = left ? c.tile : c.tileShade;
        if (seam) col = shadeHex(col, -0.22);
      }
      px(ctx, col, ox + x, oy + y, 1, 1);
    }
  }
  // sống mái giữa
  px(ctx, c.ink, ox + 30, oy, 4, eave(31) + 1);
  px(ctx, c.tileLight, ox + 31, oy + 1, 1, eave(31) - 1);
  px(ctx, c.tileDark, ox + 32, oy + 1, 1, eave(31) - 1);
  // diềm mái sáng chạy theo mép dưới
  for (let x = 1; x < W - 1; x++) px(ctx, '#f0e4cc', ox + x, oy + eave(x) + 1, 1, 1);
  // ống khói đá trên mái phải
  px(ctx, c.ink, ox + 43, oy, 11, 13);
  px(ctx, '#9a9aa6', ox + 44, oy + 3, 9, 9);
  px(ctx, '#c8c8d2', ox + 44, oy + 3, 2, 9);
  px(ctx, '#7a7a86', ox + 44, oy + 7, 9, 1);
  px(ctx, '#6a6a74', ox + 43, oy, 11, 3);
  px(ctx, '#8a8a94', ox + 44, oy + 1, 9, 1);
  px(ctx, '#2a2a30', ox + 46, oy + 1, 5, 1);
}

// Biển hiệu nhà nhỏ: Trung tâm thương mại, tiệm xe đạp (Poké Mart vẽ riêng: drawPokeMart)
const SMALL_SIGNS: Partial<Record<string, string>> = { store: 'SHOP', bikeShop: 'BIKE' };

// Nhà nhỏ 64x64 (4x4 ô), cửa ở ô thứ 2: cửa hàng (có biển hiệu), nhà dân
function drawSmallBuilding(ctx: Ctx, ox: number, oy: number, type: string, roofKey: string | undefined, floors = 1) {
  const roof = ROOFS[roofKey ?? type];
  drawShell(ctx, ox, oy, 64, roof);
  if (floors === 2) drawDormer(ctx, ox + 14, oy + 6, roof);
  const word = SMALL_SIGNS[type];
  if (word) {
    px(ctx, roof.ink, ox + 17, oy + 6, 30, 15);
    px(ctx, '#ffffff', ox + 18, oy + 7, 28, 13);
    drawWord(ctx, word, ox + 32 - Math.floor(wordWidth(word) / 2), oy + 11, roof.dark);
  } else {
    // ống khói
    px(ctx, roof.ink, ox + 44, oy - 0, 10, 12);
    px(ctx, '#a05a3a', ox + 45, oy + 1, 8, 10);
  }
  drawWindow(ctx, ox + 38, oy + 33);
  drawDoor(ctx, ox, oy, DOOR_X[type], roof);
}

// Toà nhà Liên minh 112x64 (7x4 ô): mái vàng, biển LEAGUE, hai cột đá hai bên cửa, cờ tím trên nóc
function drawLeague(ctx: Ctx, ox: number, oy: number) {
  const roof = ROOFS.league;
  drawShell(ctx, ox, oy, 112, roof);
  px(ctx, roof.ink, ox + 40, oy + 5, 32, 17);
  px(ctx, '#fff8e0', ox + 41, oy + 6, 30, 15);
  drawWord(ctx, 'LEAGUE', ox + 56 - Math.floor(wordWidth('LEAGUE') / 2), oy + 11, '#7a48b8');
  for (const fx of [6, 102]) {
    px(ctx, '#3a2a20', ox + fx + 1, oy - 6, 1, 12);
    px(ctx, '#7a48b8', ox + fx + 2, oy - 6, 6, 4);
    px(ctx, '#f8e088', ox + fx + 3, oy - 5, 2, 2);
  }
  for (const cx of [36, 70]) {
    px(ctx, '#504038', ox + cx, oy + 30, 6, 29);
    px(ctx, '#e8e0d0', ox + cx + 1, oy + 30, 4, 29);
    px(ctx, '#c8bca8', ox + cx + 4, oy + 30, 1, 29);
    px(ctx, '#d8a830', ox + cx, oy + 30, 6, 2);
  }
  drawWindow(ctx, ox + 10, oy + 33);
  drawWindow(ctx, ox + 86, oy + 33);
  drawDoor(ctx, ox, oy, DOOR_X.league, roof);
}

// Vẽ một toà nhà: roof / floors / style lấy từ building
type BuildingDraw = (ctx: Ctx, ox: number, oy: number, roof?: string, floors?: number, style?: string) => void;
const BUILDING_DRAW: Record<BuildingType, BuildingDraw> = {
  league: (ctx, ox, oy) => drawLeague(ctx, ox, oy),
  center: (ctx, ox, oy) => drawPokeCenter(ctx, ox, oy),
  lab: (ctx, ox, oy) => drawLab(ctx, ox, oy),
  gym: (ctx, ox, oy, roof) => drawBigBuilding(ctx, ox, oy, 'gym', roof),
  mart: (ctx, ox, oy) => drawPokeMart(ctx, ox, oy),
  house: (ctx, ox, oy, roof, floors, style) => (style === 'cottage' ? drawCottage(ctx, ox, oy, roof) : drawSmallBuilding(ctx, ox, oy, 'house', roof, floors)),
  store: (ctx, ox, oy, roof) => drawSmallBuilding(ctx, ox, oy, 'store', roof),
  bikeShop: (ctx, ox, oy, roof) => drawSmallBuilding(ctx, ox, oy, 'bikeShop', roof),
};

// Biển báo gỗ kiểu Gen 5: tấm ván có viền sáng, hai chân cọc
function drawSign(ctx: Ctx, ox: number, oy: number) {
  px(ctx, 'rgba(16,40,24,0.25)', ox + 3, oy + 14, 11, 2);
  for (const lx of [4, 10]) {
    px(ctx, '#3a2410', lx + ox, oy + 9, 3, 6);
    px(ctx, '#8a5a30', lx + ox + 1, oy + 9, 1, 5);
  }
  px(ctx, '#3a2410', ox + 1, oy + 1, 14, 10);
  px(ctx, '#b07840', ox + 2, oy + 2, 12, 8);
  px(ctx, '#d8a060', ox + 2, oy + 2, 12, 1);
  px(ctx, '#d8a060', ox + 2, oy + 2, 1, 8);
  px(ctx, '#8a5a30', ox + 2, oy + 9, 12, 1);
  px(ctx, '#f0e0c0', ox + 4, oy + 4, 8, 1);
  px(ctx, '#f0e0c0', ox + 4, oy + 6, 6, 1);
}
// Màu đá: tảng đá lẻ ngoài trời (drawRockPile) và gờ đất (LEDGE)
const ROCK = {
  top: '#e6d4ae', light: '#d4bc94', base: '#b89c78', dark: '#8c7054', face: '#9a7a5a', faceDark: '#765a40', ink: '#4a3626',
};
// Núi đá ngoài trời (ô R, cả ô cửa hang C), vẽ theo mặt nạ điểm ảnh của cả bản đồ (như vách hang):
//  - mép khối núi lượn nhẹ theo toạ độ thế giới, góc lồi bo tròn, viền mực
//  - chân núi là mặt vách dựng cao ~1.6 ô: các múi đá dọc như rèm (mép trái múi hắt sáng, khe tối giữa hai múi, chân múi
//    tròn), gờ trên viền mực + vệt sáng, sẫm dần xuống chân
//  - mặt núi chia nhiều bậc: cứ MOUNT_TERRACE px lại một vách bậc thấp lượn qua nhiều ô (núi chồng lớp), dưới chân vách
//    bậc có bóng; sườn trái / phải là dải vách đứng; mặt bậc màu đất có mảng loang, sạn
//  - bóng núi đổ xuống nền dưới chân vách và hai bên sườn
const MOUNT = {
  top: '#c79a68', topHi: '#d0a572', topLo: '#bc8f5e', speck: '#e6c494', shade: '#a47850',
  faceHi: '#b98458', face: '#9c6a44', faceMid: '#845638', faceDark: '#653f2a', ink: '#3e271b',
};
const MOUNT_SNOW = {
  top: '#e8eef6', topHi: '#f8fbff', topLo: '#d8e2ee', speck: '#ffffff', shade: '#c4d0e0',
  faceHi: '#a6b2c4', face: '#8a96aa', faceMid: '#747f94', faceDark: '#5a6478', ink: '#2e3648',
};
const MOUNT_FACE = 26; // chiều cao mặt vách chân núi (px của ô 16px)
const MOUNT_TERRACE = 30; // khoảng cách giữa hai vách bậc trên mặt núi
const MOUNT_RISER = 8; // chiều cao vách bậc
const MOUNT_SIDE = 4;
const MOUNT_LUMP = 13; // chiều cao một hàng múi đá trên mặt vách chân núi (vách cao chồng 2 hàng múi như rèm) // bề rộng dải vách sườn trái / phải
const MOUNT_ROUND = 5; // bán kính bo góc lồi khối núi
const BIG = 1000;

// Ô thuộc khối núi (mỏm đá lẻ 1-3 ô vẽ riêng thành tảng đá: rockPiles). Ngoài bản đồ coi như núi (không viền ở mép bản đồ)
function mountainTile(map: GameMap, piles: Set<string>, x: number, y: number) {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true;
  const t = map.tileAt(x, y);
  return t === 'C' || (t === 'R' && !piles.has(`${x},${y}`));
}

function mountainMask(map: GameMap): Uint8Array | null {
  const piles = rockPiles(map);
  const W = map.width * TILE;
  const m = new Uint8Array(W * map.height * TILE);
  let any = false;
  const R = MOUNT_ROUND;
  const last = TILE - 1;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!mountainTile(map, piles, x, y)) continue;
      any = true;
      const N = !mountainTile(map, piles, x, y - 1);
      const S = !mountainTile(map, piles, x, y + 1);
      const Wo = !mountainTile(map, piles, x - 1, y);
      const E = !mountainTile(map, piles, x + 1, y);
      const wx0 = x * TILE;
      const wy0 = y * TILE;
      const out = (lx: number, ly: number, cx: number, cy: number) => (lx - cx) ** 2 + (ly - cy) ** 2 > R * R;
      for (let ly = 0; ly < TILE; ly++) {
        for (let lx = 0; lx < TILE; lx++) {
          if (N && ly < 1 + wobble(wx0 + lx, 21, 2)) continue;
          if (Wo && lx < wobble(wy0 + ly, 22, 2)) continue;
          if (E && lx > last - wobble(wy0 + ly, 23, 2)) continue;
          if (S && ly > last - wobble(wx0 + lx, 24, 1)) continue;
          if (N && Wo && lx < R && ly < R && out(lx, ly, R, R)) continue;
          if (N && E && lx > last - R && ly < R && out(lx, ly, last - R, R)) continue;
          if (S && Wo && lx < R && ly > last - R && out(lx, ly, R, last - R)) continue;
          if (S && E && lx > last - R && ly > last - R && out(lx, ly, last - R, last - R)) continue;
          m[(wy0 + ly) * W + wx0 + lx] = 1;
        }
      }
    }
  }
  return any ? m : null;
}

// Múi đá trên mặt vách (chân núi hoặc vách bậc): b = số px tới chân vách (0 = hàng cuối), fy = số px từ gờ xuống, fh =
// chiều cao vách. Các múi rộng ~7px liền nhau ở phía trên; khe tối giữa hai múi chỉ mở ra từ giữa vách xuống và loe rộng ở
// chân (như rèm đá); sống múi hắt sáng ở nửa trên
function mountDrape(P: typeof MOUNT, wx: number, b: number, fy: number, fh: number) {
  const [, cx, cw] = faceColumn(wx, 7);
  const t = fy / fh;
  const edge = cx === cw - 1 ? 0.3 : cx === cw - 2 || cx === 0 ? 0.7 : 2;
  if (t > edge || (b === 0 && (cx === 0 || cx >= cw - 2))) return P.faceDark;
  if ((cx === 1 || cx === 2) && t < 0.5) return P.faceHi;
  if (cx === cw - 2 || (cx === cw - 3 && t > 0.45)) return P.faceMid;
  return t > 0.62 ? P.faceMid : P.face;
}

function drawMountains(map: GameMap, ground: Ctx, objects: Ctx) {
  const m = mountainMask(map);
  if (!m) return;
  const P = map.snow ? MOUNT_SNOW : MOUNT;
  const W = map.width * TILE;
  const H = map.height * TILE;
  // Số px đá liên tiếp phía dưới / phía trên / bên trái / bên phải (ngoài bản đồ coi như núi chạy tiếp)
  const down = new Uint16Array(W * H);
  const up = new Uint16Array(W * H);
  const left = new Uint16Array(W * H);
  const right = new Uint16Array(W * H);
  for (let x = 0; x < W; x++) {
    for (let y = H - 1, run = BIG; y >= 0; y--) {
      const i = y * W + x;
      if (m[i]) down[i] = run++;
      else run = 0;
    }
    for (let y = 0, run = BIG; y < H; y++) {
      const i = y * W + x;
      if (m[i]) up[i] = run++;
      else run = 0;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0, run = BIG; x < W; x++) {
      const i = y * W + x;
      if (m[i]) left[i] = run++;
      else run = 0;
    }
    for (let x = W - 1, run = BIG; x >= 0; x--) {
      const i = y * W + x;
      if (m[i]) right[i] = run++;
      else run = 0;
    }
  }
  const rockAt = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || m[y * W + x] === 1;
  const img = objects.getImageData(0, 0, W, H);
  const out = new Uint32Array(img.data.buffer);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!m[i]) continue;
      let color: string;
      if (!rockAt(x - 1, y) || !rockAt(x + 1, y) || !rockAt(x, y - 1) || !rockAt(x, y + 1)) {
        out[i] = packColor(P.ink);
        continue;
      }
      const b = down[i];
      const t = up[i];
      const l = left[i];
      const r = right[i];
      // Chân núi: mặt vách dựng (khối mỏng thì vách thấp lại, chừa mặt trên ít nhất 6px)
      const fh = Math.min(MOUNT_FACE + wobble(x, 31, 3, 22), Math.max(6, b + t + 1 - 6));
      if (b < fh) {
        const fy = fh - 1 - b;
        if (fy === 0) color = P.ink;
        else if (fy === 1) color = P.faceHi;
        else {
          // các hàng múi đá chồng lên nhau, hàng trên lệch cột so với hàng dưới; hàng dưới cùng sẫm hơn
          const band = Math.floor(b / MOUNT_LUMP);
          const bb = b - band * MOUNT_LUMP;
          color = mountDrape(P, x + band * 3, bb, Math.min(MOUNT_LUMP, fh - band * MOUNT_LUMP) - 1 - bb, MOUNT_LUMP);
          if (band === 0 && color === P.face) color = P.faceMid;
        }
      } else if (l < MOUNT_SIDE && t > 2) {
        // Sườn trái: dải vách đứng, mép trong sáng
        color = l === MOUNT_SIDE - 1 ? P.topHi : hash(x, y >> 2, 34) > 0.7 ? P.faceMid : P.face;
      } else if (r < MOUNT_SIDE && t > 2) {
        // Sườn phải: khuất sáng
        color = r === MOUNT_SIDE - 1 ? P.shade : hash(x, y >> 2, 35) > 0.7 ? P.faceDark : P.faceMid;
      } else if (t <= 2) {
        color = P.topHi; // mép bắc hắt sáng
      } else {
        // Mặt núi: các bậc chồng lớp
        const q = b - fh + wobble(x, 33, 5, 28);
        const k = Math.floor(q / MOUNT_TERRACE);
        const p = q - k * MOUNT_TERRACE;
        if (k >= 1 && p < MOUNT_RISER && t > MOUNT_RISER + 2) {
          const fy = MOUNT_RISER - 1 - p;
          color = fy === 0 ? P.ink : fy === 1 ? P.faceHi : mountDrape(P, x + 3, p, fy, MOUNT_RISER);
        } else if (p >= MOUNT_TERRACE - 2 && t > 4) {
          color = P.shade; // bóng dưới chân vách bậc phía trên
        } else {
          const n = mottle(x, y, 12, 91);
          color = n > 0.74 ? P.topHi : n < 0.26 ? P.topLo : P.top;
          if (hash(x, y, 92) > 0.993) color = P.speck;
          else if (hash(x, y - 1, 92) > 0.993) color = P.shade;
        }
      }
      out[i] = packColor(color);
    }
  }
  objects.putImageData(img, 0, 0);

  // Bóng núi trên nền: dưới chân vách đậm rồi nhạt dần, hai bên sườn nhạt
  const gimg = ground.getImageData(0, 0, W, H);
  const g = gimg.data;
  const SH = map.snow ? [70, 90, 120] : [18, 40, 30];
  const below = new Uint16Array(W).fill(BIG);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (m[i]) {
        below[x] = 0;
        continue;
      }
      below[x] = Math.min(below[x] + 1, BIG);
      const u = below[x];
      let a = u <= 6 ? 0.34 * (1 - (u - 1) / 6) : 0;
      if (rockAt(x - 1, y) || rockAt(x + 1, y)) a = Math.max(a, 0.2);
      else if (rockAt(x - 2, y) || rockAt(x + 2, y)) a = Math.max(a, 0.09);
      if (a <= 0) continue;
      const o = i * 4;
      g[o] += (SH[0] - g[o]) * a;
      g[o + 1] += (SH[1] - g[o + 1]) * a;
      g[o + 2] += (SH[2] - g[o + 2]) * a;
    }
  }
  ground.putImageData(gimg, 0, 0);
}

// Cửa hang ngoài trời: mỏm đá nhô ra khỏi vách núi ôm lấy miệng hang hình vòm (đỉnh mỏm cao hơn ô C ~1 ô), trong
// miệng hang tối dần vào sâu, ngưỡng cửa là bậc đá sáng. Vẽ sau khối núi vì mỏm đá tràn sang ô bên cạnh / phía trên
function drawCaveMouth(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const P = map.snow ? MOUNT_SNOW : MOUNT;
  const BW = 34;
  const BH = 36;
  const p = new PixelBuffer(BW, BH);
  const mid = BW / 2;
  for (let py = 0; py < BH; py++) {
    for (let qx = 0; qx < BW; qx++) {
      const u = (qx + 0.5 - mid) / 14; // -1..1: bề ngang mỏm đá
      if (Math.abs(u) > 1) continue;
      const topY = 2 + 11 * u * u + wobble(qx, 37, 1.5, 3); // đỉnh mỏm tròn, mép lởm chởm
      if (py < topY) continue;
      const v = (qx + 0.5 - mid) / 8; // -1..1: bề ngang miệng hang
      const holeTop = 12 + 7 * v * v;
      const b = BH - 1 - py; // số px tới chân
      let color: string;
      if (Math.abs(v) <= 1 && py >= holeTop) {
        const d = (py - 12) / (BH - 12);
        if (b === 1) color = '#8a6648'; // bậc đá ở ngưỡng cửa
        else if (b === 0) color = '#5e4230';
        else if (b <= 3) color = '#2e1e16';
        else color = d < 0.45 ? '#0e0908' : '#1a110d';
        if (py < holeTop + 1.5 || v > 0.84) color = '#050303'; // vành trên / phải khuất tối
        else if (v < -0.84 && b > 3) color = '#2a1a12'; // mép trái hắt chút sáng
      } else if (Math.abs(v) <= 1.22 && py >= holeTop - 1.6) {
        color = v < 0.2 ? P.topHi : P.faceMid; // gờ vòm miệng hang
      } else {
        // thân mỏm: khối đá tròn, sáng phía trái, khuất dần sang phải, vài khía dọc ở nửa dưới, chân sẫm
        const [seg, cx, cw] = faceColumn(ox + qx);
        if (py - topY < 2) color = u < 0.35 ? P.topHi : P.top;
        else if (b <= 2) color = P.faceMid;
        else if (cx === cw - 1 && hash(seg, y, 38) > 0.45 && py > topY + 5) color = u < 0 ? P.shade : P.faceDark;
        else color = u < -0.4 ? P.top : u < 0.3 ? P.shade : P.face;
      }
      p.set(qx, py, color);
    }
  }
  p.outline(-0.55);
  p.drawTo(ctx, ox + 8 - mid, oy + TILE - BH);
}

// Mỏm đá nhỏ (cụm vách đá R chỉ 1-3 ô, đứng riêng giữa bãi cỏ): vẽ thành tảng đá tròn nằm trên nền thay vì khối vách
// vuông như cái hộp. Bản đồ graves (nghĩa trang) giữ kiểu khối vuông nhỏ làm bia mộ
const pileCache = new WeakMap<GameMap, Set<string>>();
function rockPiles(map: GameMap) {
  if (pileCache.has(map)) return pileCache.get(map)!;
  const piles = new Set<string>();
  const seen = new Set<string>();
  if (!map.graves) {
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (map.tileAt(x, y) !== 'R' || seen.has(`${x},${y}`)) continue;
        const group: string[] = [];
        const queue = [[x, y]];
        let touchesCave = false;
        while (queue.length) {
          // vòng while chỉ chạy khi queue còn phần tử
          const [cx, cy] = queue.pop()!;
          const key = `${cx},${cy}`;
          if (seen.has(key)) continue;
          seen.add(key);
          group.push(key);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ch = map.tileAt(cx + dx, cy + dy);
            if (ch === 'C') touchesCave = true;
            if (ch === 'R' && cx + dx >= 0 && cy + dy >= 0 && cx + dx < map.width && cy + dy < map.height) queue.push([cx + dx, cy + dy]);
          }
        }
        if (group.length <= 3 && !touchesCave) group.forEach((k) => piles.add(k));
      }
    }
  }
  pileCache.set(map, piles);
  return piles;
}
function drawRockPile(ground: Ctx, objects: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const big = hash(x, y, 620) < 0.6;
  const cx = 8 + Math.round((hash(x, y, 621) - 0.5) * 2);
  const rx = big ? 7 : 6.2;
  const ry = big ? 6 : 5.4;
  const cy = 15 - ry;
  // bóng đổ dưới chân đá
  ground.fillStyle = 'rgba(16,40,24,0.26)';
  for (let j = -2; j <= 2; j++) {
    const hw = Math.round((rx + 1) * Math.sqrt(1 - (j / 2.5) ** 2));
    ground.fillRect(ox + cx - hw, oy + 14 + j, hw * 2, 1);
  }
  const p = new PixelBuffer(TILE, TILE);
  p.ellipse(cx, cy, rx, ry, ROCK.base);
  // sáng phía trên trái, tối phía dưới phải, mặt đáy sẫm
  p.recolor(ROCK.light, (bx, by) => (bx - cx) + (by - cy) * 1.3 < -3);
  p.recolor(ROCK.top, (bx, by) => (bx - cx) + (by - cy) * 1.3 < -7);
  p.recolor(ROCK.dark, (bx, by) => (bx - cx) + (by - cy) * 1.2 > 4);
  p.recolor(ROCK.faceDark, (bx, by) => by > cy + ry - 2.2);
  // vết nứt và đốm sạn
  const kx = Math.round(cx - 1 + hash(x, y, 622) * 3);
  for (let k = 0; k < 3; k++) p.set(kx + (k === 2 ? 1 : 0), Math.round(cy - 2 + k), ROCK.ink);
  p.set(Math.round(cx + 3), Math.round(cy + 1), ROCK.face);
  p.set(Math.round(cx - 3), Math.round(cy + 2), ROCK.dark);
  // bản đồ tuyết: chỏm tuyết trên đỉnh đá
  if (map.snow) p.recolor('#f4f8fc', (bx, by) => by < cy - ry * 0.35 && (bx - cx) < rx * 0.6);
  // hòn sỏi nhỏ cạnh tảng đá
  if (hash(x, y, 623) < 0.5) {
    const sx = hash(x, y, 624) < 0.5 ? 1 : 13;
    p.rect(sx, 12, 2, 2, ROCK.light);
    p.set(sx + 1, 13, ROCK.dark);
  }
  p.outline(-0.6);
  p.drawTo(objects, ox, oy);
}

// Gờ đất (ledge) kiểu GBA: dải dốc dày ~8px màu đá như vách núi, mép trên bo tròn sáng, mặt dốc có gân, mép dưới lượn sóng,
// viền tối và bóng đổ xuống phía thấp. v: gờ ngang (phía bắc cao, nhảy xuống nam) • < / >: gờ dọc (phía đông / tây cao,
// nhảy sang trái / phải) • J: góc gờ chữ L nối gờ dọc phía trên với gờ ngang bên cạnh
// Màu đá như vách núi (ROCK), bóng đổ xuống nền cỏ
const LEDGE = { lip: ROCK.top, top: ROCK.light, face: ROCK.face, faceLight: ROCK.base, vein: ROCK.faceDark, ink: ROCK.ink, shade: '#5a9e72' };
const LEDGE_TOP = 5; // gờ ngang chiếm hàng 5-14 trong ô
const isLedge = (ch: string) => ch === 'v' || ch === '<' || ch === '>' || ch === 'J';

// Một cột pixel của gờ ngang tại X (toạ độ tuyệt đối trong ảnh), u: toạ độ dọc gờ để vân lặp đều
function ledgeSliceH(ctx: Ctx, X: number, oy: number, u: number) {
  const t = LEDGE_TOP;
  const wave = u % 4 === 0 || u % 4 === 3 ? 1 : 0; // mép dưới lượn sóng: cứ 4px một khối tròn
  px(ctx, LEDGE.lip, X, oy + t, 1, 1);
  px(ctx, LEDGE.top, X, oy + t + 1, 1, 1);
  px(ctx, LEDGE.faceLight, X, oy + t + 2, 1, 2);
  px(ctx, u % 4 === 1 ? LEDGE.vein : LEDGE.face, X, oy + t + 4, 1, 3 + wave);
  px(ctx, LEDGE.ink, X, oy + t + 7 + wave, 1, 1);
  px(ctx, LEDGE.shade, X, oy + t + 8 + wave, 1, 1 - wave + 1);
}

// Một hàng pixel của gờ dọc tại Y; side 'left': mặt dốc quay sang trái (phía tây thấp), 'right' ngược lại
function ledgeSliceV(ctx: Ctx, ox: number, Y: number, u: number, side: 'left' | 'right') {
  const wave = u % 4 === 0 || u % 4 === 3 ? 1 : 0;
  const at = (k: number, w = 1) => (side === 'left' ? ox + 11 - k - (w - 1) : ox + 4 + k);
  px(ctx, LEDGE.lip, at(0), Y, 1, 1);
  px(ctx, LEDGE.top, at(1), Y, 1, 1);
  px(ctx, LEDGE.faceLight, at(2, 2), Y, 2, 1);
  px(ctx, u % 4 === 1 ? LEDGE.vein : LEDGE.face, at(4, 3 + wave), Y, 3 + wave, 1);
  px(ctx, LEDGE.ink, at(7 + wave), Y, 1, 1);
  px(ctx, LEDGE.shade, at(8 + wave), Y, 1, 1);
}

function drawLedge(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const ch = map.tileAt(x, y);
  const at = (dx: number, dy: number) => map.tileAt(x + dx, y + dy);
  if (ch === 'v') {
    const capL = !isLedge(at(-1, 0));
    const capR = !isLedge(at(1, 0));
    for (let i = 0; i < TILE; i++) ledgeSliceH(ctx, ox + i, oy, x * TILE + i);
    // Đầu gờ không nối tiếp: bo tròn bằng viền tối chéo xuống
    for (const [cap, X, s] of [[capL, ox, 1], [capR, ox + TILE - 1, -1]] as const) {
      if (!cap) continue;
      px(ctx, LEDGE.ink, X, oy + LEDGE_TOP + 1, 1, 7);
      px(ctx, LEDGE.ink, X + s, oy + LEDGE_TOP, 1, 1);
      px(ctx, LEDGE.top, X, oy + LEDGE_TOP, 1, 1);
    }
    return;
  }
  const side = ch === '>' || (ch === 'J' && at(0, -1) === '>') ? 'right' : 'left';
  if (ch === '<' || ch === '>') {
    for (let j = 0; j < TILE; j++) ledgeSliceV(ctx, ox, oy + j, y * TILE + j, side);
    return;
  }
  // Góc chữ L: gờ ngang chạy từ mép ngoài của gờ dọc sang ô gờ bên cạnh, gờ dọc phía trên chạy xuống gặp gờ ngang
  const toRight = at(1, 0) === 'v';
  const outer = side === 'left' ? 3 : 12; // cột viền ngoài của gờ dọc
  const [x0, x1] = toRight ? [outer, TILE] : [0, outer + 1];
  for (let i = x0; i < x1; i++) ledgeSliceH(ctx, ox + i, oy, x * TILE + i);
  for (let j = 0; j < LEDGE_TOP + 1; j++) ledgeSliceV(ctx, ox, oy + j, y * TILE + j, side);
  // Viền ngoài vòng qua góc: nối viền tối của gờ dọc xuống viền tối gờ ngang
  const ix = ox + outer;
  px(ctx, LEDGE.ink, ix, oy, 1, LEDGE_TOP + 9);
  px(ctx, LEDGE.shade, ix + (side === 'left' ? -1 : 1), oy, 1, LEDGE_TOP + 10);
  px(ctx, LEDGE.face, ix + (side === 'left' ? 1 : -1), oy + LEDGE_TOP + 1, 1, 6);
}

// Lục bình trôi trên mặt nước: cụm lá tròn bóng xanh, có cụm trổ chùm hoa tím nhạt (bản đồ có hyacinth: mật độ 0-1)
function drawHyacinth(ctx: Ctx, ox: number, oy: number, x: number, y: number, frame: number) {
  const bob = frame % 2;
  const bx = ox + 2 + Math.floor(hash(x, y, 300) * 4);
  const by = oy + 5 + Math.floor(hash(x, y, 301) * 4) + bob;
  // Lá: 5 lá tròn xếp thành vòng
  for (const [dx, dy] of [[0, 2], [3, 0], [6, 1], [8, 3], [3, 4]]) {
    px(ctx, '#1e5a2a', dx + bx, dy + by + 2, 4, 1);
    px(ctx, '#3a9a3e', dx + bx, dy + by, 4, 2);
    px(ctx, '#7cd068', dx + bx + 1, dy + by, 2, 1);
  }
  px(ctx, '#2e7a34', bx + 4, by + 3, 3, 2);
  // Chùm hoa tím
  if (hash(x, y, 302) > 0.35) {
    // Chùm hoa 5x4 cánh tím nhạt, giữa có đốm vàng, cuống xanh
    const fx = bx + 3 + Math.floor(hash(x, y, 303) * 2);
    const fy = by - 6;
    px(ctx, '#3a7a3a', fx + 2, fy + 4, 1, 3);
    const rows = [' LLL ', 'LlLlL', 'LLYLL', ' lLl '];
    const color: Record<string, string> = { L: '#b48ae8', l: '#7e52c0', Y: '#f8e070' };
    rows.forEach((row, j) => [...row].forEach((c, i) => c !== ' ' && px(ctx, color[c], fx + i, fy + j, 1, 1)));
    px(ctx, '#e8d8ff', fx + 1, fy, 1, 1);
  }
}

// Ruộng lúa: nước ruộng nâu xanh, các khóm lúa vàng xếp hàng, bờ ruộng đất viền quanh
function drawPaddy(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  px(ctx, '#6a8a58', ox, oy, TILE, TILE);
  px(ctx, '#7a9a68', ox + 1, oy + 1, 14, 14);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const tx = ox + 2 + c * 4 + (r % 2);
      const ty = oy + 2 + r * 4;
      px(ctx, '#e8c848', tx, ty, 1, 2);
      px(ctx, '#c8a030', tx + 1, ty + 1, 1, 2);
      px(ctx, '#88a838', tx, ty + 2, 2, 1);
    }
  }
  const field = (nx: number, ny: number) => map.tileAt(nx, ny) === 'p';
  if (!field(x, y - 1)) px(ctx, '#8a6a40', ox, oy, TILE, 1);
  if (!field(x, y + 1)) px(ctx, '#6a4a28', ox, oy + 15, TILE, 1);
  if (!field(x - 1, y)) px(ctx, '#8a6a40', ox, oy, 1, TILE);
  if (!field(x + 1, y)) px(ctx, '#6a4a28', ox + 15, oy, 1, TILE);
}

// Cầu gỗ bắc qua sông: ván gỗ xếp vuông góc với chiều đi, thành cầu sẫm dọc hai bên mép nước.
// Chiều cầu theo khúc cầu: đầu trên / dưới của cột cầu giáp nước thì cầu đi ngang (đông - tây, vd cầu qua suối chảy dọc,
// bến câu nhô ra hồ), còn lại cầu đi dọc (bắc - nam, qua sông chảy ngang)
function bridgeAcross(map: GameMap, x: number, y: number) {
  const end = (dy: number) => {
    let ny = y;
    while (map.tileAt(x, ny) === 'b') ny += dy;
    return map.tileAt(x, ny);
  };
  return end(-1) === 'w' || end(1) === 'w';
}
function drawBridge(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const across = bridgeAcross(map, x, y);
  const bridge = (dx: number, dy: number) => map.tileAt(x + dx, y + dy) === 'b';
  px(ctx, '#2a5ab0', ox, oy, TILE, TILE);
  if (across) {
    // Cầu đi ngang: ván dọc, thành cầu ở mép trên và mép dưới (phía nước)
    const y0 = bridge(0, -1) ? 0 : 1;
    const y1 = bridge(0, 1) ? TILE : 15;
    for (let i = 0; i < 4; i++) {
      px(ctx, '#a07040', ox + i * 4, oy + y0, 3, y1 - y0);
      px(ctx, '#7a5030', ox + i * 4 + 3, oy + y0, 1, y1 - y0);
      if (hash(x * 4 + i, y, 610) < 0.3) px(ctx, '#b88450', ox + i * 4 + 1, oy + y0 + 2 + Math.floor(hash(x * 4 + i, y, 611) * 9), 1, 3);
    }
    if (!bridge(0, -1)) { px(ctx, '#5a3820', ox, oy, TILE, 2); px(ctx, '#8a6038', ox, oy, TILE, 1); }
    if (!bridge(0, 1)) { px(ctx, '#5a3820', ox, oy + 14, TILE, 2); px(ctx, 'rgba(10,30,70,0.35)', ox, oy + 15, TILE, 1); }
    return;
  }
  // Cầu đi dọc: ván ngang, thành cầu hai bên trái / phải
  const x0 = bridge(-1, 0) ? 0 : 1;
  const x1 = bridge(1, 0) ? TILE : 15;
  for (let i = 0; i < 4; i++) {
    px(ctx, '#a07040', ox + x0, oy + i * 4, x1 - x0, 3);
    px(ctx, '#7a5030', ox + x0, oy + i * 4 + 3, x1 - x0, 1);
  }
  if (!bridge(-1, 0)) { px(ctx, '#5a3820', ox, oy, 2, TILE); px(ctx, '#8a6038', ox, oy, 1, TILE); }
  if (!bridge(1, 0)) px(ctx, '#5a3820', ox + 14, oy, 2, TILE);
}

// Nền tuyết (Thành phố Sương Mù): trắng xanh, vệt tuyết đọng
function drawSnow(ctx: Ctx, ox: number, oy: number, x: number, y: number) {
  px(ctx, '#e8f0f8', ox, oy, TILE, TILE);
  for (let i = 0; i < 5; i++) {
    const tx = ox + Math.floor(hash(x, y, 140 + i) * 13);
    const ty = oy + Math.floor(hash(x, y, 150 + i) * 15);
    px(ctx, i % 2 ? '#c8d8ec' : '#ffffff', tx, ty, 3, 1);
  }
}

// Lò gốm: lò gạch đỏ hình vòm, miệng lò đỏ lửa, ống khói nhỏ
function drawKiln(ctx: Ctx, ox: number, oy: number) {
  const p = new PixelBuffer(TILE, TILE);
  p.ellipse(8, 10, 7, 6, '#a84a2a');
  p.rect(1, 10, 14, 6, '#a84a2a');
  p.recolor('#7a3018', (x, y) => x + y > 18);
  for (const [bx, by] of [[3, 7], [8, 5], [11, 9], [4, 12], [10, 13]]) p.rect(bx, by, 3, 1, '#c86a40');
  p.ellipse(8, 13, 3, 3, '#3a1408', (x, y) => y >= 11);
  p.rect(6, 13, 5, 3, '#f08020');
  p.rect(7, 14, 3, 2, '#ffd040');
  p.rect(11, 1, 2, 4, '#6a2a14');
  p.outline(-0.6);
  p.drawTo(ctx, ox, oy);
}

// Chum gốm: thân tròn men nâu, miệng loe
function drawJar(ctx: Ctx, ox: number, oy: number) {
  const p = new PixelBuffer(TILE, TILE);
  p.ellipse(8, 10, 5, 5, '#8a5a30');
  p.rect(5, 3, 6, 3, '#8a5a30');
  p.rect(4, 3, 8, 1, '#a87040');
  p.recolor('#6a4020', (x, y) => x > 9);
  p.rect(5, 9, 6, 1, '#c89058');
  p.set(6, 7, '#c89058');
  p.outline(-0.6);
  p.drawTo(ctx, ox, oy);
}

// Ao sen: nước xanh lục, lá sen tròn, hoa sen hồng
function drawLotus(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const pond = (nx: number, ny: number) => map.tileAt(nx, ny) === 'L';
  px(ctx, '#3a8a90', ox, oy, TILE, TILE);
  if (!pond(x, y - 1)) px(ctx, '#7a6040', ox, oy, TILE, 2);
  if (!pond(x - 1, y)) px(ctx, '#7a6040', ox, oy, 2, TILE);
  if (!pond(x + 1, y)) px(ctx, '#5a4428', ox + 14, oy, 2, TILE);
  if (!pond(x, y + 1)) px(ctx, '#5a4428', ox, oy + 14, TILE, 2);
  const lx = ox + 3 + Math.floor(hash(x, y, 160) * 6);
  const ly = oy + 3 + Math.floor(hash(x, y, 161) * 6);
  px(ctx, '#3a8a3a', lx, ly, 6, 4);
  px(ctx, '#5aaa48', lx + 1, ly, 4, 1);
  px(ctx, '#3a8a90', lx + 2, ly + 2, 1, 2);
  if (hash(x, y, 162) > 0.45) {
    const fx = ox + 2 + Math.floor(hash(x, y, 163) * 10);
    const fy = oy + 9 + Math.floor(hash(x, y, 164) * 3);
    px(ctx, '#f8a0c0', fx, fy, 3, 2);
    px(ctx, '#ffe0ec', fx + 1, fy - 1, 1, 1);
    px(ctx, '#d86090', fx + 1, fy + 1, 1, 1);
  }
}

// Cây thông nhỏ 1 ô: cùng bảng màu, kiểu tô sáng trái tối phải với cây thông lớn; bản đồ tuyết thì đầu tầng lá phủ tuyết
function drawSnowPine(ctx: Ctx, ox: number, oy: number, snow: boolean | undefined) {
  const p = new PixelBuffer(TILE, TILE);
  p.rect(7, 12, 2, 4, '#5a3820');
  p.set(7, 12, '#7a5030');
  for (const [y0, y1, w0, w1] of [[0, 5, 1, 3.5], [3, 9, 2, 5.5], [7, 13, 3, 7.5]]) {
    for (let y = y0; y <= y1; y++) {
      const t = (y - y0) / (y1 - y0);
      const hw = w0 + (w1 - w0) * t;
      for (let x = 0; x < TILE; x++) {
        const dx = x + 0.5 - 8;
        if (Math.abs(dx) > hw) continue;
        let v = 0.62 - dx / (hw * 2.4) - t * 0.32;
        if (y >= y1) v -= 0.28;
        const capped = snow && t < 0.4 - Math.abs(dx) / (hw * 4);
        p.set(x, y, capped ? dither(v + 0.3, x, y, SNOW) : dither(v, x, y, PINE_GREENS));
      }
    }
  }
  p.outline(-0.45);
  p.drawTo(ctx, ox, oy);
}

// Bụi lá (h) mọc trên bãi cát: giáp cát và không giáp ô cỏ / đường nào thì nền dưới bụi là cát (không thành ô cỏ vuông giữa bãi)
function onSand(map: GameMap, x: number, y: number) {
  const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => map.tileAt(x + dx, y + dy));
  return around.includes('d') && !around.some((c) => '.fgG=ae'.includes(c));
}

function drawOutdoor(map: GameMap, ground: Ctx, objects: Ctx, over: Ctx, anim: Ctx[]) {
  const dirt = dirtGrid(map);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const ch = map.tileAt(x, y);
      const ox = x * TILE;
      const oy = y * TILE;
      if (ch === '=') drawPath(ground, ox, oy, x, y, map);
      else if (ch === 'g' || ch === 'G') drawTallGrassGround(ground, ox, oy, x, y);
      // nền rừng tối chỉ dưới những cây nằm sâu trong rừng; cây đứng lẻ thì vẫn là cỏ
      else if (ch === 'T' && [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([dx, dy]) => map.tileAt(x + dx, y + dy) === 'T')) px(ground, map.snow ? '#c8d8e8' : FOREST_FLOOR, ox, oy, TILE, TILE);
      else if (ch === 'd' || (ch === 'h' && onSand(map, x, y))) drawSand(ground, ox, oy, x, y, map);
      else if (dirt(x, y)) drawDirt(ground, ox, oy, x, y, map, groundColor(map));
      else if (map.snow) drawSnow(ground, ox, oy, x, y);
      else drawGrass(ground, ox, oy, x, y);

      if (ch === 'K') drawKiln(objects, ox, oy);
      if (ch === 'j') drawJar(objects, ox, oy);
      if (ch === 'L') drawLotus(ground, ox, oy, x, y, map);
      if (ch === 'n') drawSnowPine(objects, ox, oy, map.snow);
      if (ch === 'w') anim.forEach((a, f) => drawWater(a, ox, oy, x, y, f, map));
      if (ch === 'w' && map.hyacinth && hash(x, y, 299) < map.hyacinth) anim.forEach((a, f) => drawHyacinth(a, ox, oy, x, y, f));
      if (ch === 'f') anim.forEach((a, f) => drawFlowers(a, ox, oy, x, y, f));
      if (ch === 'h') drawShrub(ground, ox, oy, x, y);
      if (ch === 'H') drawFence(objects, ox, oy, x, y, map);
      if (ch === 's') drawSign(objects, ox, oy);
      if (ch === 'R') {
        // khối núi vẽ sau cả bản đồ (drawMountains); mỏm đá lẻ vẽ thành tảng đá
        if (rockPiles(map).has(`${x},${y}`)) drawRockPile(ground, objects, ox, oy, x, y, map);
      }
      if (ch === 'p') drawPaddy(ground, ox, oy, x, y, map);
      if (ch === 'b') drawBridge(ground, ox, oy, x, y, map);
      if (isLedge(ch)) drawLedge(ground, ox, oy, x, y, map);
      drawDecorTile(ch, ground, objects, ox, oy, x, y, map);
    }
  }
  drawMountains(map, ground, objects);
  // Cửa hang vẽ sau khối núi (mỏm đá quanh miệng hang tràn sang ô bên cạnh / phía trên)
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (map.tileAt(x, y) === 'C') drawCaveMouth(objects, x * TILE, y * TILE, x, y, map);
  // Bóng đổ trước, rồi cây (từ trên xuống để cây phía dưới đè lên cây phía trên), rồi nhà
  const trees = forestTrees(map);
  for (const [x, y] of trees) treeShadow(ground, x, y, map.snow);
  for (const b of map.buildings) {
    dropShadow(ground, b.x * TILE + 2, (b.y + b.h) * TILE, b.w * TILE, 4);
    dropShadow(ground, (b.x + b.w) * TILE, b.y * TILE + 10, 3, b.h * TILE - 6);
  }
  for (const [x, y] of trees) drawTree(objects, over, x, y, map.snow);
  // Đồ trang trí nhiều ô / cao: ghế, khúc gỗ, cây tán tròn, cây hoa anh đào, đèn đường (gfx/decor.ts)
  drawDecorTall(map, ground, objects, over);
  for (const b of map.buildings) BUILDING_DRAW[b.type](objects, b.x * TILE, b.y * TILE, b.roof, b.floors, b.style);
}

// Trong hang (kiểu hang núi đá): nền đá xanh xám tối loang lổ, vách hang là các bậc đá cao màu cát nhạt có vân đá lượn
// ngang liền mạch qua các ô, mép bậc viền mực; mép dưới bậc là mặt vách dựng đứng (sẫm hơn, vệt dọc, gờ trên lởm chởm),
// đổ bóng xuống nền. Tảng đá sần sùi có lỗ rỗ, cửa hang sáng.
// Hang băng (caveTheme 'ice'): vách tinh thể băng xanh vân chéo, sàn băng trắng xanh, tảng băng
const CAVE = {
  floor: '#455151', floorAlt: '#3d4848', dot: '#566565', pebble: '#6e7a74', ink: '#161b1c', scratch: '#515f5f',
  // bậc đá: mặt trên, vân đá, vân sáng, mép sáng sát viền, mép sẫm phía đông
  wall: '#a99d87', wallTop: '#bdb19a', vein: '#9c907b', veinLit: '#b2a690', rim: '#85796a',
  // mặt vách dựng: nền, giữa, chân (sẫm nhất), mép cột hắt sáng
  face: '#6f675a', faceMid: '#615a4f', faceDark: '#4f4941', faceLit: '#877e6f',
  // mảng sáng / tối loang trên mặt đá; sỏi nhỏ trên mặt đá: đỉnh sáng, thân, bóng; khe nứt và mép dưới khe hắt sáng
  wallHi: '#b3a790', wallLo: '#9e927c', pebbleLit: '#d6cbb6', pebbleBody: '#958a76', pebbleShade: '#7e7462',
  crack: '#877b69', crackLit: '#b6aa93',
};
// Hang băng (caveTheme 'ice'): cùng cách vẽ, bảng màu băng: sàn băng trắng xanh, mặt bậc băng xanh nhạt, vách băng xanh
// đậm, tảng băng tròn và chóp tinh thể băng
const ICE_CAVE: typeof CAVE = {
  floor: '#d4deec', floorAlt: '#c4d0e4', dot: '#aebcd6', pebble: '#9cb0d0', ink: '#26345e', scratch: '#bccae0',
  wall: '#a8c4ec', wallTop: '#d4e6fa', vein: '#94b2e0', veinLit: '#c0d6f4', rim: '#7c9ad0',
  face: '#5a7cc4', faceMid: '#4c6cb4', faceDark: '#3c5494', faceLit: '#7aa0dc',
  wallHi: '#bcd4f4', wallLo: '#9ab8e6', pebbleLit: '#ffffff', pebbleBody: '#c8daf4', pebbleShade: '#8aa6d6',
  crack: '#86a4d8', crackLit: '#e4eefc',
};

// Nước ngầm trong hang (ô w): mặt nước xanh lục thẫm, gợn sóng mảnh trôi theo ANIM_FRAMES nhịp, thỉnh thoảng lấp lánh.
// Mép giáp nền hang là bờ đá lởm chởm (đá sáng viền mực, chân bờ đổ bóng xuống nước); giáp vách thì vách tự vẽ mặt đá,
// mặt nước sát chân vách tối hẳn. Hang băng: nước xanh lạnh, bờ là viền băng trắng có mảnh băng vỡ trôi sát bờ
const CAVE_WATER = {
  deep: '#132e3a', base: '#1c4554', mid: '#245868', light: '#3e7e8c', glint: '#8cc8d0',
  rock: '#7a685a', rockLit: '#8e7a6a', rockDark: '#3a302c', ink: '#201a18',
};
const ICE_WATER = {
  deep: '#2a5c96', base: '#3670ac', mid: '#4886c0', light: '#7ab4e0', glint: '#eaf8ff',
  rock: '#e4eefa', rockLit: '#ffffff', rockDark: '#a8c0dc', ink: '#26345e',
};

function drawCaveWater(ctx: Ctx, ox: number, oy: number, x: number, y: number, frame: number, map: GameMap, W: typeof CAVE_WATER) {
  const water = (nx: number, ny: number) => nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || map.tileAt(nx, ny) === 'w';
  const wall = (nx: number, ny: number) => map.tileAt(nx, ny) === '#';
  // Nền nước: mảng sâu tối hơn loang lổ, cố định theo ô
  px(ctx, W.base, ox, oy, TILE, TILE);
  for (let k = 0; k < 2; k++) {
    if (hash(x, y, 300 + k) < 0.45) continue;
    const bx = ox + 1 + Math.floor(hash(x, y, 302 + k) * 8);
    const by = oy + 2 + Math.floor(hash(x, y, 304 + k) * 9);
    const w = 5 + Math.floor(hash(x, y, 306 + k) * 4);
    px(ctx, W.deep, bx + 1, by, w - 2, 1);
    px(ctx, W.deep, bx, by + 1, w, 2);
    px(ctx, W.deep, bx + 1, by + 3, w - 2, 1);
  }
  // Gợn sóng: vệt sáng ngắn trôi sang phải, vệt tối trôi ngược lại (lặng hơn nước ngoài trời)
  for (let i = 0; i < 2; i++) {
    const wx = Math.floor(hash(x, y, 310 + i) * 9) + 2;
    const wy = 4 + i * 6 + Math.floor(hash(x, y, 312 + i) * 2);
    const shift = ((frame + i + x) % ANIM_FRAMES) - 1;
    px(ctx, W.light, ox + wx + shift, oy + wy, 3, 1);
    px(ctx, W.mid, ox + ((wx + 5) % 10) + 2 - shift, oy + wy + 2, 3, 1);
  }
  if (hash(x, y, 320 + frame) > 0.82) px(ctx, W.glint, ox + 2 + Math.floor(hash(x, y, 321 + frame) * 12), oy + 2 + Math.floor(hash(x, y, 322 + frame) * 12));

  const n = !water(x, y - 1);
  const s = !water(x, y + 1);
  const w = !water(x - 1, y);
  const e = !water(x + 1, y);
  // Chân vách: mặt nước trong bóng vách
  if (n && wall(x, y - 1)) {
    px(ctx, W.deep, ox, oy, TILE, 3);
    px(ctx, 'rgba(8,10,14,0.35)', ox, oy + 3, TILE, 2);
  }
  if (w && wall(x - 1, y)) px(ctx, W.deep, ox, oy, 1, TILE);
  if (e && wall(x + 1, y)) px(ctx, W.deep, ox + 15, oy, 1, TILE);
  if (s && wall(x, y + 1)) px(ctx, W.deep, ox, oy + 15, TILE, 1);
  // Bờ giáp nền hang: mép đá lồi lõm 1-3px (đá viền mực), bóng bờ đổ xuống nước; bờ nam có gờ nước sáng ở chân bờ
  const lip = (i: number, seed: number) => 2 + (hash(x * 3 + i, y, seed) > 0.6 ? 1 : 0) - (hash(x, y * 3 + i, seed + 1) > 0.85 ? 1 : 0);
  for (let i = 0; i < TILE; i++) {
    if (n && !wall(x, y - 1)) {
      const d = lip(i, 330);
      px(ctx, W.rock, ox + i, oy, 1, d - 1);
      px(ctx, W.rockDark, ox + i, oy + d - 1);
      px(ctx, W.ink, ox + i, oy + d);
      px(ctx, W.deep, ox + i, oy + d + 1);
    }
    if (s && !wall(x, y + 1)) {
      const d = lip(i, 340);
      px(ctx, W.light, ox + i, oy + TILE - d - 1);
      px(ctx, W.ink, ox + i, oy + TILE - d);
      px(ctx, W.rockLit, ox + i, oy + TILE - d + 1, 1, d - 1);
    }
    if (w && !wall(x - 1, y)) {
      const d = lip(i, 350);
      px(ctx, W.rock, ox, oy + i, d - 1, 1);
      px(ctx, W.ink, ox + d - 1, oy + i);
      px(ctx, W.deep, ox + d, oy + i);
    }
    if (e && !wall(x + 1, y)) {
      const d = lip(i, 360);
      px(ctx, W.deep, ox + TILE - d - 1, oy + i);
      px(ctx, W.ink, ox + TILE - d, oy + i);
      px(ctx, W.rock, ox + TILE - d + 1, oy + i, d - 1, 1);
    }
  }
  // Góc lồi giữa hai bờ đất: lấp đá cho bờ tròn, không thành góc vuông
  const corner = (sx: number, sy: number) => {
    const X = (i: number) => (sx > 0 ? ox + TILE - 1 - i : ox + i);
    const Y = (j: number) => (sy > 0 ? oy + TILE - 1 - j : oy + j);
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 5; i++) {
        const d = Math.hypot(5 - i - 0.5, 5 - j - 0.5);
        if (d > 5) px(ctx, W.rock, X(i), Y(j));
        else if (d > 4) px(ctx, W.ink, X(i), Y(j));
      }
    }
  };
  const shore = (dx: number, dy: number) => !water(x + dx, y + dy) && !wall(x + dx, y + dy);
  if (shore(0, -1) && shore(-1, 0)) corner(-1, -1);
  if (shore(0, -1) && shore(1, 0)) corner(1, -1);
  if (shore(0, 1) && shore(-1, 0)) corner(-1, 1);
  if (shore(0, 1) && shore(1, 0)) corner(1, 1);
  // Hang băng: mảnh băng vỡ trôi sát bờ
  if (W === ICE_WATER && (n || s || w || e) && hash(x, y, 370) > 0.5) {
    const fx = ox + 3 + Math.floor(hash(x, y, 371) * 9);
    const fy = oy + 5 + Math.floor(hash(x, y, 372) * 6);
    px(ctx, W.rock, fx, fy, 3, 1);
    px(ctx, W.rockDark, fx, fy + 1, 3, 1);
  }
}

// anim: các frame của lớp <map>-anim (nước ngầm gợn sóng)
function drawCave(map: GameMap, ground: Ctx, objects: Ctx, anim: Ctx[] = []) {
  setCaveTheme(map.caveTheme === 'ice');
  const mask = buildCaveMask(map);
  const exits: [number, number][] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const ch = map.tileAt(x, y);
      const ox = x * TILE;
      const oy = y * TILE;
      if (ch === 'w') {
        drawCaveWater(ground, ox, oy, x, y, 0, map, CVW);
        anim.forEach((a, f) => drawCaveWater(a, ox, oy, x, y, f, map, CVW));
        continue;
      }
      if (ch === '#') continue; // bậc đá vẽ sau, ghi thẳng vào điểm ảnh
      // Nền hang: đá xanh xám loang lổ từng mảng (không kẻ ô bàn cờ), sạn nhỏ, thỉnh thoảng hòn sỏi
      px(ground, CV.floor, ox, oy, TILE, TILE);
      for (let k = 0; k < 2; k++) {
        if (hash(x, y, 60 + k) < 0.35) continue;
        const bx = ox + 1 + Math.floor(hash(x, y, 62 + k) * 9);
        const by = oy + 1 + Math.floor(hash(x, y, 64 + k) * 10);
        const w = 4 + Math.floor(hash(x, y, 66 + k) * 4);
        px(ground, CV.floorAlt, bx + 1, by, w - 2, 1);
        px(ground, CV.floorAlt, bx, by + 1, w, 2);
        px(ground, CV.floorAlt, bx + 1, by + 3, w - 2, 1);
      }
      for (let i = 0; i < 5; i++) px(ground, CV.dot, ox + Math.floor(hash(x, y, 20 + i) * 15), oy + Math.floor(hash(x, y, 30 + i) * 15));
      // vết xước nhỏ hình chữ v trên nền đá
      if (hash(x, y, 71) > 0.45) {
        const vx = ox + 2 + Math.floor(hash(x, y, 72) * 10);
        const vy = oy + 2 + Math.floor(hash(x, y, 73) * 11);
        px(ground, CV.scratch, vx, vy);
        px(ground, CV.scratch, vx + 1, vy + 1, 2, 1);
        px(ground, CV.scratch, vx + 3, vy);
      }
      if (hash(x, y, 68) > 0.82) {
        const sx = ox + 2 + Math.floor(hash(x, y, 69) * 11);
        const sy = oy + 2 + Math.floor(hash(x, y, 70) * 11);
        px(ground, CV.pebble, sx, sy, 2, 1);
        px(ground, CV.ink, sx, sy + 1, 2, 1);
      }
      // góc lõm kẹp giữa hai vách: đắp đá hình cung cho vách lượn vòng qua góc
      // (bóng vách đổ xuống và góc khuất sát vách vẽ sau cùng theo mặt nạ đá: drawCaveShade)
      drawCaveFillets(ground, ox, oy, x, y, map);
      if (ch === 'o') {
        drawCaveBoulder(ground, objects, ox, oy, x, y);
      } else if (ch === 'C') {
        if (x > 0 && y > 0 && x < map.width - 1 && y < map.height - 1) {
          exits.push([ox, oy]); // vẽ sau cùng: luồng sáng phủ lên cả ô phía trên (có thể là bậc đá)
        } else {
          // Lối ra ở mép bản đồ: dải sáng chạy suốt ô (lối thông ra ngoài)
          px(ground, '#e8d8b0', ox + 3, oy, 10, TILE);
          px(ground, '#fff4d0', ox + 5, oy, 6, TILE);
        }
      } else if (ch === 'L') {
        drawLadderDown(ground, ox, oy);
      } else if (ch === 'U') {
        drawLadderUp(ground, ox, oy);
      }
    }
  }
  // Bậc đá và bóng tô từng điểm ảnh: ghi thẳng vào điểm ảnh của canvas nền rồi đặt lại một lần (nhanh hơn rất nhiều so
  // với hàng chục nghìn lần fillRect, mỗi lần đổi màu tô phải đọc lại chuỗi màu)
  const img = ground.getImageData(0, 0, mask.w, mask.h);
  const out = new Uint32Array(img.data.buffer);
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (map.tileAt(x, y) === '#') drawCaveLedge(out, x, y, map, mask);
  drawCaveShade(img.data, map, mask);
  ground.putImageData(img, 0, 0);
  for (const [ox, oy] of exits) drawCaveDaylight(ground, ox, oy);
}

// Màu '#rrggbb' thành số 32 bit đúng thứ tự byte RGBA trong ImageData (máy little-endian: A B G R)
const PACKED = new Map<string, number>();
function packColor(hex: string): number {
  let v = PACKED.get(hex);
  if (v === undefined) {
    const n = parseInt(hex.slice(1), 16);
    v = (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff)) >>> 0;
    PACKED.set(hex, v);
  }
  return v;
}

// Tảng đá trong hang ('o'), hai kiểu theo ô:
//  - cụm đá sần (phần lớn): 5 khối đá tròn chụm lại, mỗi khối sáng phía trên trái, sẫm phía dưới phải, khe tối giữa các
//    khối, vài lỗ rỗ có mép sáng
//  - mỏm đá nhọn: hai ba chóp đá màu cát chụm lại, mặt trái hắt sáng, mặt phải sẫm, chân đá tối
// Dưới chân đá có bóng đổ bầu dục trên nền hang
const CAVE_ROCK = { hi: '#9c8f7e', lit: '#827566', body: '#695d51', dark: '#4c423a', crease: '#2c2520', hole: '#1c1714' };
const CAVE_SPIRE = { hi: '#d4c6ac', lit: '#b8aa90', body: '#978a75', dark: '#6e6254', base: '#51463c' };
const ICE_ROCK: typeof CAVE_ROCK = { hi: '#f0f8ff', lit: '#cce0f8', body: '#a4c2ea', dark: '#7896d0', crease: '#3c5494', hole: '#2c3e78' };
const ICE_SPIRE: typeof CAVE_SPIRE = { hi: '#ffffff', lit: '#dceafc', body: '#b4ccf0', dark: '#86a2d8', base: '#5a74b4' };
// Bảng màu của hang đang vẽ (drawCave đặt theo caveTheme trước khi vẽ; các hàm vẽ hang dùng chung)
let CV = CAVE;
let CVW = CAVE_WATER;
let CVR = CAVE_ROCK;
let CVS = CAVE_SPIRE;
let CV_SHADE = [6, 10, 12]; // màu bóng trộn vào nền hang
function setCaveTheme(ice: boolean) {
  CV = ice ? ICE_CAVE : CAVE;
  CVW = ice ? ICE_WATER : CAVE_WATER;
  CVR = ice ? ICE_ROCK : CAVE_ROCK;
  CVS = ice ? ICE_SPIRE : CAVE_SPIRE;
  CV_SHADE = ice ? [40, 62, 128] : [6, 10, 12];
}
function drawCaveBoulder(ground: Ctx, objects: Ctx, ox: number, oy: number, x: number, y: number) {
  for (let j = -2; j <= 2; j++) {
    const hw = Math.round(7 * Math.sqrt(1 - (j / 2.6) ** 2));
    px(ground, 'rgba(6,10,12,0.32)', ox + 8 - hw, oy + 13 + j, hw * 2, 1);
  }
  const p = new PixelBuffer(TILE, TILE);
  if (hash(x, y, 95) < 0.7) {
    const side = hash(x, y, 96) < 0.5 ? [3.6, 7.6] : [12.4, 7.6];
    const lumps = [[5, 10.5, 3.7], [11, 10.5, 3.7], [8, 6.5, 4], [8, 11.2, 3.4], [side[0], side[1], 2.7]].map(([cx, cy, r], k) =>
      [cx + (hash(x, y, 100 + k) - 0.5) * 1.4, cy + (hash(x, y, 110 + k) - 0.5) * 1.2, r]);
    for (let py = 0; py < TILE; py++) {
      for (let qx = 0; qx < TILE; qx++) {
        let best = 9;
        let second = 9;
        let bi = 0;
        lumps.forEach(([cx, cy, r], k) => {
          const d = Math.hypot(qx + 0.5 - cx, py + 0.5 - cy) / r;
          if (d < best) {
            second = best;
            best = d;
            bi = k;
          } else if (d < second) second = d;
        });
        if (best > 1) continue;
        const [cx, cy, r] = lumps[bi];
        const light = -((qx + 0.5 - cx) + (py + 0.5 - cy) * 1.2) / r;
        let c = light > 0.85 ? CVR.hi : light > 0.15 ? CVR.lit : light < -0.7 ? CVR.dark : CVR.body;
        if (second - best < 0.16) c = CVR.crease;
        p.set(qx, py, c);
      }
    }
    // lỗ rỗ: chấm tối, mép trên trái hắt sáng
    for (let k = 0; k < 6; k++) {
      const hx = 3 + Math.floor(hash(x, y, 120 + k) * 10);
      const hy = 5 + Math.floor(hash(x, y, 130 + k) * 8);
      if (!p.get(hx, hy) || !p.get(hx + 1, hy + 1) || p.get(hx, hy) === CVR.crease) continue;
      p.set(hx, hy, CVR.hole);
      if (hash(x, y, 140 + k) < 0.5) p.set(hx + 1, hy, CVR.hole);
      if (p.get(hx - 1, hy - 1)) p.set(hx - 1, hy - 1, CVR.hi);
    }
  } else {
    // chóp đá: [đỉnh x, đỉnh y, nửa bề rộng chân]; chóp cao vẽ trước, chóp thấp đứng trước đè lên
    const left = hash(x, y, 97) < 0.5;
    const spires = [[8, 1, 5.5], [left ? 3.5 : 12.5, 6, 3.5], [left ? 11.5 : 4.5, 8, 3]].map(([cx, top, half], k) =>
      [cx + (hash(x, y, 150 + k) - 0.5) * 1.5, top + Math.floor(hash(x, y, 160 + k) * 2), half]);
    for (const [cx, top, half] of spires) {
      for (let py = Math.ceil(top); py <= 14; py++) {
        const w = half * Math.min(1, (py - top + 0.6) / (13 - top));
        for (let qx = Math.floor(cx - w); qx <= Math.ceil(cx + w) - 1; qx++) {
          const u = (qx + 0.5 - cx) / Math.max(w, 0.5);
          let c = u < -0.55 ? CVS.hi : u < 0 ? CVS.lit : u < 0.5 ? CVS.body : CVS.dark;
          if (py >= 13) c = u < 0 ? CVS.dark : CVS.base;
          p.set(qx, py, c);
        }
      }
    }
  }
  p.outline(-0.6);
  p.drawTo(objects, ox, oy);
}

// Lối ra hang nằm giữa sàn (không ở mép bản đồ): ánh sáng ban ngày từ lối ra rọi xuống, thành luồng sáng hình nón (hẹp ở
// trên, loe ra ở dưới) phủ lên cả ô phía trên, và vũng sáng hình bầu dục trên sàn dưới chân. Vẽ sau cùng (sau bậc đá
// và bóng, drawCave) nên luồng sáng nằm đè lên ô phía trên.
const DAYLIGHT_BEAM = 28; // chiều cao luồng sáng (px của ô 16px): từ chân ô lên gần hết ô phía trên
function drawCaveDaylight(ground: Ctx, ox: number, oy: number) {
  const cx = ox + TILE / 2;
  const bottom = oy + TILE - 4; // tâm vũng sáng (bầu dục cao 7px nằm gọn trong ô)
  // Luồng sáng: mỗi hàng một vệt ngang, chân rộng cả ô, càng lên cao càng hẹp và càng mờ
  for (let i = 0; i < DAYLIGHT_BEAM; i++) {
    const t = i / DAYLIGHT_BEAM; // 0 ở chân, 1 ở đỉnh
    const half = Math.round(8 - t * 4.5);
    const a = 0.46 * (1 - t) ** 1.2;
    px(ground, `rgba(255,244,206,${a.toFixed(3)})`, cx - half, bottom - i, half * 2, 1);
    // lõi sáng hơn ở giữa luồng
    if (half > 3) px(ground, `rgba(255,252,236,${(a * 0.75).toFixed(3)})`, cx - half + 3, bottom - i, half * 2 - 6, 1);
  }
  // Vũng sáng trên sàn: ba lớp bầu dục, lớp trong sáng nhất
  const pool = (rx: number, ry: number, color: string) => {
    for (let dy = -ry; dy <= ry; dy++) {
      const hw = Math.round(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2));
      px(ground, color, cx - hw, bottom + dy, hw * 2, 1);
    }
  };
  pool(8, 3, 'rgba(255,238,190,0.34)'); // rộng vừa một ô
  pool(6, 2, 'rgba(255,246,214,0.5)');
  pool(3, 1, 'rgba(255,253,240,0.75)');
}

// Nhiễu một chiều mượt (0..amp, làm tròn px) theo toạ độ thế giới t, mỗi nhịp period px: mép vách lượn nhẹ, liền mạch qua
// các ô
function wobble(t: number, seed: number, amp: number, period = 4) {
  const i = Math.floor(t / period);
  const f = t / period - i;
  const s = f * f * (3 - 2 * f);
  const a = hash(i, seed, 7);
  const b = hash(i + 1, seed, 7);
  return Math.round((a + (b - a) * s) * amp);
}

// Nhiễu hai chiều mượt (0..1) theo toạ độ thế giới, ô lưới cell px: mảng sáng tối loang trên mặt đá
function mottle(wx: number, wy: number, cell: number, seed: number) {
  const fx = wx / cell;
  const fy = wy / cell;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const sx = (fx - ix) * (fx - ix) * (3 - 2 * (fx - ix));
  const sy = (fy - iy) * (fy - iy) * (3 - 2 * (fy - iy));
  const top = hash(ix, iy, seed) + (hash(ix + 1, iy, seed) - hash(ix, iy, seed)) * sx;
  const bottom = hash(ix, iy + 1, seed) + (hash(ix + 1, iy + 1, seed) - hash(ix, iy + 1, seed)) * sx;
  return top + (bottom - top) * sy;
}

const CAVE_FACE = 10; // chiều cao mặt vách dựng (px của ô 16px): vách cao gần một ô, nhìn rõ độ cao
const CAVE_ROUND = 7; // bán kính bo góc lồi của bậc đá (gần nửa ô: góc tròn hẳn, không còn vuông)
const CAVE_FILLET = 6; // bán kính bo góc lõm: mảng đá đắp vào góc ô nền kẹp giữa hai vách

// Góc lõm: ô nền (fx, fy) kẹp giữa hai vách vuông góc (và ô chéo cũng là vách) thì góc đó đắp một mảng đá hình cung, vách
// lượn vòng qua góc thay vì gãy vuông. Trả về loại đá ở điểm ảnh (px, py) của ô nền: 'face' ở hai góc trên (nối chân mặt
// vách dựng phía trên), 'top' ở hai góc dưới (nối mép mặt trên của bậc phía dưới), null nếu không thuộc mảng đắp
function caveFillet(map: GameMap, fx: number, fy: number, px: number, py: number): 'face' | 'top' | null {
  const t = map.tileAt(fx, fy);
  if (t === '#' || t === 'w') return null;
  const wall = (dx: number, dy: number) => map.tileAt(fx + dx, fy + dy) === '#';
  const r = CAVE_FILLET;
  const last = TILE - 1;
  const outside = (cx: number, cy: number) => (px - cx) ** 2 + (py - cy) ** 2 > r * r;
  if (py < r) {
    if (px < r && wall(0, -1) && wall(-1, 0) && wall(-1, -1) && outside(r, r)) return 'face';
    if (px > last - r && wall(0, -1) && wall(1, 0) && wall(1, -1) && outside(last - r, r)) return 'face';
  }
  if (py > last - r) {
    if (px < r && wall(0, 1) && wall(-1, 0) && wall(-1, 1) && outside(r, last - r)) return 'top';
    if (px > last - r && wall(0, 1) && wall(1, 0) && wall(1, 1) && outside(last - r, last - r)) return 'top';
  }
  return null;
}

// Vẽ mảng đá đắp ở góc lõm của ô nền hang (caveFillet): viền mực theo đường cung, phía trong màu chân vách / mặt đá
function drawCaveFillets(ctx: Ctx, ox: number, oy: number, x: number, y: number, map: GameMap) {
  const kind = (px: number, py: number) => (px < 0 || py < 0 || px >= TILE || py >= TILE ? 'rock' : caveFillet(map, x, y, px, py));
  for (let py = 0; py < TILE; py++) {
    for (let px = 0; px < TILE; px++) {
      const k = kind(px, py);
      if (!k) continue;
      const edge = !kind(px - 1, py) || !kind(px + 1, py) || !kind(px, py - 1) || !kind(px, py + 1);
      const ring = !kind(px - 2, py) || !kind(px + 2, py) || !kind(px, py - 2) || !kind(px, py + 2);
      let color: string;
      if (edge) color = CV.ink;
      else if (k === 'face') color = ring ? CV.faceMid : CV.faceDark;
      else color = ring ? CV.wallTop : CV.wall;
      ctx.fillStyle = color;
      ctx.fillRect(ox + px, oy + py, 1, 1);
    }
  }
}

// Mặt nạ cả bản đồ hang theo điểm ảnh (ô 16px): 0 nền, 1 khối đá (bậc đá đã khoét mép lượn / bo góc, cộng mảng đắp góc
// lõm), 2 nước (ô nước và chỗ khoét sát nước). Mép bậc đá, bóng đổ, góc khuất, khe nứt đều tính theo mặt nạ này nên lượn
// đúng theo mép đá và liền mạch qua các ô
interface CaveMask {
  w: number;
  h: number;
  px: Uint8Array;
  crack: Uint8Array; // khe nứt trên mặt bậc đá (1), trải qua nhiều ô
}
function caveRock(m: CaveMask, wx: number, wy: number) {
  return wx < 0 || wy < 0 || wx >= m.w || wy >= m.h || m.px[wy * m.w + wx] === 1;
}

// Hình khối một ô bậc đá: hướng nào giáp nền, và điểm ảnh nào trong ô là đá (mép giáp nền lượn nhẹ theo toạ độ thế giới,
// góc lồi bo tròn; đoạn sát góc lõm giữ thẳng để liền với mảng đá đắp của ô nền bên cạnh)
function ledgeShape(map: GameMap, x: number, y: number) {
  const open = (dx: number, dy: number) => {
    const nx = x + dx;
    const ny = y + dy;
    return nx >= 0 && ny >= 0 && nx < map.width && ny < map.height && map.tileAt(nx, ny) !== '#';
  };
  const N = open(0, -1);
  const S = open(0, 1);
  const W = open(-1, 0);
  const E = open(1, 0);
  const NW = open(-1, -1);
  const NE = open(1, -1);
  const SW = open(-1, 1);
  const SE = open(1, 1);
  // Ô đá lọt giữa (cả 8 ô quanh đều là vách): không có mép nào (phần lớn ô của bản đồ hang)
  const inner = !N && !S && !W && !E && !NW && !NE && !SW && !SE;
  const wx0 = x * TILE;
  const wy0 = y * TILE;
  const R = CAVE_ROUND;
  const F = CAVE_FILLET;
  const last = TILE - 1;
  const solid = (lx: number, ly: number): boolean => {
    // Góc lõm ở đầu cạnh khi ô cạnh bên và ô chéo phía đó đều là vách
    const keepN = (lx < F && !W && !NW) || (lx > last - F && !E && !NE);
    const keepS = (lx < F && !W && !SW) || (lx > last - F && !E && !SE);
    const keepW = (ly < F && !N && !NW) || (ly > last - F && !S && !SW);
    const keepE = (ly < F && !N && !NE) || (ly > last - F && !S && !SE);
    if (N && !keepN && ly < 1 + wobble(wx0 + lx, 11, 3)) return false;
    if (W && !keepW && lx < wobble(wy0 + ly, 12, 3)) return false;
    if (E && !keepE && lx > last - wobble(wy0 + ly, 13, 3)) return false;
    if (S && !keepS && ly > last - wobble(wx0 + lx, 14, 1.2)) return false; // chân vách lởm chởm
    const out = (cx: number, cy: number) => (lx - cx) ** 2 + (ly - cy) ** 2 > R * R;
    if (N && W && lx < R && ly < R && out(R, R)) return false;
    if (N && E && lx > last - R && ly < R && out(last - R, R)) return false;
    if (S && W && lx < R && ly > last - R && out(R, last - R)) return false;
    if (S && E && lx > last - R && ly > last - R && out(last - R, last - R)) return false;
    return true;
  };
  return { N, S, W, E, inner, solid };
}

function buildCaveMask(map: GameMap): CaveMask {
  const w = map.width * TILE;
  const h = map.height * TILE;
  const m = new Uint8Array(w * h);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const t = map.tileAt(x, y);
      const base = y * TILE * w + x * TILE;
      if (t === 'w') {
        for (let ly = 0; ly < TILE; ly++) m.fill(2, base + ly * w, base + ly * w + TILE);
        continue;
      }
      if (t === '#') {
        const s = ledgeShape(map, x, y);
        for (let ly = 0; ly < TILE; ly++) {
          if (s.inner) m.fill(1, base + ly * w, base + ly * w + TILE);
          else for (let lx = 0; lx < TILE; lx++) if (s.solid(lx, ly)) m[base + ly * w + lx] = 1;
        }
        continue;
      }
      // Ô nền: chỉ mảng đá đắp ở góc lõm (cần vách ở một bên trên / dưới và một bên trái / phải)
      const wall = (dx: number, dy: number) => map.tileAt(x + dx, y + dy) === '#';
      if (!((wall(0, -1) || wall(0, 1)) && (wall(-1, 0) || wall(1, 0)))) continue;
      for (let ly = 0; ly < TILE; ly++) for (let lx = 0; lx < TILE; lx++) if (caveFillet(map, x, y, lx, ly)) m[base + ly * w + lx] = 1;
    }
  }
  const mask: CaveMask = { w, h, px: m, crack: new Uint8Array(w * h) };
  buildCaveCracks(mask);
  return mask;
}

// Khe nứt trên mặt bậc đá: mỗi ô lưới CRACK_CELL px có thể mọc một khe, bò ngoằn ngoèo theo 8 hướng qua nhiều ô (theo
// toạ độ thế giới), chỉ trong lòng bậc đá (cách mép đá ít nhất CRACK_MARGIN px)
const CRACK_CELL = 44;
const CRACK_MARGIN = 4;
const CRACK_DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
function buildCaveCracks(m: CaveMask) {
  const interior = (wx: number, wy: number) =>
    wx >= 0 && wy >= 0 && wx < m.w && wy < m.h && caveRock(m, wx, wy) &&
    caveRock(m, wx - CRACK_MARGIN, wy) && caveRock(m, wx + CRACK_MARGIN, wy) &&
    caveRock(m, wx, wy - CRACK_MARGIN) && caveRock(m, wx, wy + CRACK_MARGIN + 6); // phía dưới chừa chỗ cho mặt vách dựng
  for (let cy = 0; cy * CRACK_CELL < m.h; cy++) {
    for (let cx = 0; cx * CRACK_CELL < m.w; cx++) {
      if (hash(cx, cy, 200) < 0.45) continue;
      let wx = cx * CRACK_CELL + Math.floor(hash(cx, cy, 201) * CRACK_CELL);
      let wy = cy * CRACK_CELL + Math.floor(hash(cx, cy, 202) * CRACK_CELL);
      // khe nứt chạy chủ yếu theo chiều ngang / chéo (giống thớ đá), ít khi dựng đứng
      const main = hash(cx, cy, 203) < 0.5 ? 0 : 4;
      const len = 12 + Math.floor(hash(cx, cy, 204) * 22);
      let d = main;
      for (let i = 0; i < len && interior(wx, wy); i++) {
        m.crack[wy * m.w + wx] = 1;
        // đi thẳng vài bước rồi mới lệch, lệch thì chỉ lệch chéo một bước quanh hướng chính
        const r = hash(wx, wy, 205);
        d = d !== main ? main : r < 0.16 ? (main + 1) % 8 : r < 0.32 ? (main + 7) % 8 : main;
        wx += CRACK_DIRS[d][0];
        wy += CRACK_DIRS[d][1];
      }
    }
  }
}

// Cột đá trên mặt vách dựng: chia theo toạ độ thế giới thành từng cột rộng khoảng period px (±1, liền mạch qua các ô).
// Trả về [số hiệu cột, vị trí trong cột, bề rộng cột]
function faceColumn(wx: number, period = 5): [number, number, number] {
  const bound = (k: number) => k * period + Math.floor(hash(k, period, 33) * 3) - 1;
  let k = Math.floor(wx / period);
  if (wx < bound(k)) k--;
  else if (wx >= bound(k + 1)) k++;
  const s = bound(k);
  return [k, wx - s, bound(k + 1) - s];
}

// Gờ trên của mặt vách dựng tại cột thế giới wx (px trong ô): lượn chậm qua vài ô (mỏm đá nhô / lõm), mỗi cột đá còn nhô
// thụt 1px riêng nên gờ lởm chởm
function faceLip(wx: number) {
  const [seg] = faceColumn(wx);
  return TILE - CAVE_FACE - wobble(wx, 15, 2.4, 26) - (hash(seg, 15, 9) > 0.55 ? 1 : 0);
}

// Một ô bậc đá (vách hang '#'), vẽ từng điểm ảnh theo mặt nạ đá của cả bản đồ:
//  - phần bị khoét (mép lượn, góc bo) trả về màu nền / nước bên cạnh; bóng đổ phủ sau (drawCaveShade)
//  - mặt trên màu cát có vân đá lượn ngang (liền mạch qua các ô, như đường đồng mức), mảng sáng tối loang, khe nứt bò qua
//    nhiều ô, viền mực ngoài cùng, mép sáng phía bắc / tây (ánh sáng từ trên trái), mép sẫm phía đông
//  - cạnh dưới giáp nền hang là mặt vách dựng: các cột đá dọc (mép trái hắt sáng, khe tối giữa hai cột), gờ trên lởm chởm
//    lượn qua nhiều ô, sẫm dần xuống chân
// out: điểm ảnh của canvas nền (ImageData, 32 bit mỗi điểm, cỡ cả bản đồ)
function drawCaveLedge(out: Uint32Array, x: number, y: number, map: GameMap, M: CaveMask) {
  const { N, S, W, E } = ledgeShape(map, x, y);
  const tileOf = (dx: number, dy: number) => map.tileAt(x + dx, y + dy);
  const wx0 = x * TILE;
  const wy0 = y * TILE;
  const at = (lx: number, ly: number) => caveRock(M, wx0 + lx, wy0 + ly);
  const lips: number[] = [];
  const cols: [number, number, number][] = [];
  for (let lx = 0; lx < TILE; lx++) {
    lips.push(faceLip(wx0 + lx));
    cols.push(faceColumn(wx0 + lx));
  }
  // Màu chỗ bị khoét: nền của ô kề phía đó (nước ngầm thì mặt nước tối sát vách, đánh dấu để khỏi phủ bóng)
  const fill = (lx: number, ly: number) => {
    const t = ly < 5 && N ? tileOf(0, -1) : ly > 10 && S ? tileOf(0, 1) : lx < 8 && W ? tileOf(-1, 0) : E ? tileOf(1, 0) : tileOf(0, 1);
    if (t === 'w') {
      M.px[(wy0 + ly) * M.w + wx0 + lx] = 2;
      return CVW.deep;
    }
    return CV.floor;
  };
  // Vân đá: mỗi 5px theo chiều dọc thế giới một đường lượn sóng, phía trên đường có vệt sáng
  const vein = new Map<number, string>();
  for (let c = 0; c < TILE; c++) {
    const wx = wx0 + c;
    for (let line = Math.floor(wy0 / 5) - 1; line <= Math.floor((wy0 + TILE) / 5) + 1; line++) {
      const ly = line * 5 + Math.round(1.3 * Math.sin(wx / 5.5 + line * 1.7)) - wy0;
      vein.set(ly * TILE + c, CV.vein);
      if (hash(wx, line, 3) > 0.35 && !vein.has((ly - 1) * TILE + c)) vein.set((ly - 1) * TILE + c, CV.veinLit);
    }
  }
  const FACE_SHADES = [CV.face, CV.faceMid, CV.faceDark, CV.faceDark];
  const paint = (ly: number, lx: number, color: string) => {
    out[(wy0 + ly) * M.w + wx0 + lx] = packColor(color);
  };
  const rect = (color: string, lx: number, ly: number, w: number, h: number) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) paint(ly + dy, lx + dx, color);
  };
  for (let ly = 0; ly < TILE; ly++) {
    for (let lx = 0; lx < TILE; lx++) {
      if (!at(lx, ly)) {
        paint(ly, lx, fill(lx, ly));
        continue;
      }
      const edge = !at(lx - 1, ly) || !at(lx + 1, ly) || !at(lx, ly - 1) || !at(lx, ly + 1);
      const g = lips[lx];
      let color: string;
      if (S && ly >= g) {
        // Mặt vách dựng: cột đá dọc
        const [seg, cx, cw] = cols[lx];
        const t = (ly - g) / (TILE - g);
        const recessed = hash(seg, y, 54) > 0.62; // cột lùi sâu hơn: tối hơn một bậc
        if (edge || ly === g) color = CV.ink;
        else if (cx === cw - 1 && ly > g + 1) color = CV.faceDark; // khe tối giữa hai cột
        else if (cx === 0 && !recessed && t < 0.55) color = CV.faceLit; // mép trái cột hắt sáng (nửa trên)
        else color = FACE_SHADES[(t < 0.35 ? 0 : t < 0.72 ? 1 : 2) + (recessed ? 1 : 0)];
      } else {
        // Mặt trên
        const i = (wy0 + ly) * M.w + wx0 + lx;
        if (edge) color = CV.ink;
        else if (S && ly === g - 1) color = CV.wallTop; // mép sáng ngay trên gờ vách
        else if (!at(lx, ly - 2) || !at(lx - 2, ly)) color = CV.wallTop; // mép sáng phía bắc / tây (2 lớp)
        else if (!at(lx, ly - 3) || !at(lx - 3, ly)) color = CV.wallHi;
        else if (!at(lx + 2, ly)) color = CV.rim; // mép sẫm phía đông
        else if (M.crack[i]) color = CV.crack;
        else if (M.crack[i - M.w]) color = CV.crackLit; // mép dưới khe nứt hắt sáng
        else {
          // Mảng sáng tối loang (nhiễu mượt theo toạ độ thế giới), vân đá nằm trên
          const n = mottle(wx0 + lx, wy0 + ly, 7, 77);
          color = vein.get(ly * TILE + lx) ?? (n > 0.66 ? CV.wallHi : n < 0.3 ? CV.wallLo : CV.wall);
        }
      }
      paint(ly, lx, color);
    }
  }
  // Thỉnh thoảng một hòn sỏi nhỏ trên mặt đá: đỉnh sáng, thân, bóng đổ phía dưới phải (chỉ ở chỗ mặt trên rộng, xa mép)
  if (hash(x, y, 90) > 0.55) {
    const sx = 3 + Math.floor(hash(x, y, 91) * 9);
    const sy = 3 + Math.floor(hash(x, y, 92) * 8);
    let room = true;
    for (let dy = -2; dy <= 4 && room; dy++) {
      for (let dx = -2; dx <= 5 && room; dx++) {
        room = at(sx + dx, sy + dy) && !(S && sy + dy >= lips[Math.min(TILE - 1, Math.max(0, sx + dx))] - 1);
      }
    }
    if (room) {
      rect(CV.pebbleShade, sx + 1, sy + 2, 3, 1);
      rect(CV.pebbleBody, sx, sy, 3, 2);
      rect(CV.pebbleLit, sx, sy, 2, 1);
    }
  }
}

// Bóng trên nền hang, tính theo mặt nạ đá cả bản đồ nên lượn đúng theo mép đá (cả chỗ mép khoét lượn, góc bo, mảng đắp):
//  - góc khuất: nền sát đá tối dần theo khoảng cách tới đá (khoảng cách vát 2-3, ~3px)
//  - bóng vách đổ xuống: dưới chân mặt vách dựng, đậm sát chân rồi nhạt dần xuống ~8px
//  - đá vụn lăn xuống chân vách: vài viên nhỏ rải trên nền ngay dưới chân vách
// Ô lối ra (ánh sáng ban ngày) không phủ bóng
const SHADE_SIDE = 0.34;
const SHADE_DROP = 0.5;
const SHADE_DROP_LEN = 8;
// data: điểm ảnh RGBA của canvas nền (cỡ cả bản đồ); bóng trộn thẳng vào (màu bóng CV_SHADE, độ đậm a)
function drawCaveShade(data: Uint8ClampedArray, map: GameMap, M: CaveMask) {
  const { w, h, px: m } = M;
  const CAP = 250;
  // Khoảng cách vát tới đá gần nhất (2 = cạnh, 3 = chéo), hai lượt quét
  const d = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = m[i] === 1 ? 0 : CAP;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 2);
      if (y > 0) {
        v = Math.min(v, d[i - w] + 2);
        if (x > 0) v = Math.min(v, d[i - w - 1] + 3);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + 3);
      }
      d[i] = Math.min(v, CAP);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + 2);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + 2);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + 3);
        if (x > 0) v = Math.min(v, d[i + w - 1] + 3);
      }
      d[i] = Math.min(v, CAP);
    }
  }
  // Khoảng cách tới đá ngay phía trên (cùng cột), quét từ trên xuống
  const up = new Uint8Array(w).fill(CAP);
  const rubble: number[] = [];
  const blend = (i: number, a: number) => {
    const o = i * 4;
    data[o] += (CV_SHADE[0] - data[o]) * a;
    data[o + 1] += (CV_SHADE[1] - data[o + 1]) * a;
    data[o + 2] += (CV_SHADE[2] - data[o + 2]) * a;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      up[x] = m[i] === 1 ? 0 : Math.min(up[x] + 1, CAP);
      if (m[i] !== 0) continue;
      const dd = d[i] / 2;
      const side = dd < 4 ? SHADE_SIDE * (1 - (dd - 1) / 3) : 0;
      const drop = up[x] <= SHADE_DROP_LEN ? SHADE_DROP * (1 - (up[x] - 1) / SHADE_DROP_LEN) : 0;
      const a = Math.round(Math.max(side, drop) * 25) / 25;
      if (a <= 0) continue;
      const tile = map.tileAt(x >> 4, y >> 4);
      if (tile === 'C') continue;
      blend(i, a);
      if (tile === '.' && up[x] >= 2 && up[x] <= 5 && x < w - 1 && y < h - 1 && hash(x, y, 410) > 0.975) rubble.push(i);
    }
  }
  const out = new Uint32Array(data.buffer, data.byteOffset, w * h);
  for (const i of rubble) {
    if (m[i + 1] !== 0) continue;
    out[i] = packColor(CV.face);
    out[i + 1] = packColor(CV.faceDark);
    blend(i + w, 0.35);
    blend(i + w + 1, 0.35);
  }
}

// Hố có thang dẫn xuống tầng dưới: miệng hố tối viền đá, đầu thang gỗ thò lên khỏi miệng hố
const LADDER = { wood: '#a8844c', woodDark: '#6a4e2a', woodLight: '#d0aa6a' };
function drawLadderDown(ctx: Ctx, ox: number, oy: number) {
  px(ctx, CAVE.wallTop, ox + 2, oy + 2, 12, 1);
  px(ctx, CAVE.ink, ox + 1, oy + 3, 14, 11);
  px(ctx, '#0c0a0e', ox + 2, oy + 4, 12, 9);
  px(ctx, '#18141a', ox + 3, oy + 10, 10, 3);
  px(ctx, CAVE.dot, ox + 2, oy + 14, 12, 1);
  // hai thanh dọc và các bậc, càng sâu càng tối
  for (const x of [4, 10]) {
    px(ctx, LADDER.woodDark, ox + x, oy + 1, 2, 11);
    px(ctx, LADDER.wood, ox + x, oy + 1, 1, 7);
  }
  for (const [r, c] of [[3, LADDER.woodLight], [6, LADDER.wood], [9, LADDER.woodDark]] as const) px(ctx, c, ox + 5, oy + r, 5, 1);
}

// Thang gỗ dựng lên lỗ sáng trên trần: vệt sáng hắt xuống nền, thang có bóng đổ
function drawLadderUp(ctx: Ctx, ox: number, oy: number) {
  px(ctx, '#7a6a58', ox + 1, oy + 1, 14, 14);
  px(ctx, '#8e7c66', ox + 3, oy + 2, 10, 11);
  px(ctx, CAVE.ink, ox + 5, oy + 14, 7, 1);
  for (const x of [4, 10]) {
    px(ctx, LADDER.woodDark, ox + x, oy, 2, 15);
    px(ctx, LADDER.woodLight, ox + x, oy, 1, 15);
  }
  for (let r = 1; r < 15; r += 3) {
    px(ctx, LADDER.wood, ox + 5, oy + r, 5, 1);
    px(ctx, LADDER.woodDark, ox + 5, oy + r + 1, 5, 1);
  }
}

// Ô của gym sau khi có huy hiệu, chỉ để vẽ: gió tắt (gym có windy), băng hết trơn, miệng lò tắt lửa -> sàn thường
const WIND_CHARS = ['^', 'v', '<', '>'];
function clearedTile(map: GameMap, ch: string) {
  if (map.windy && WIND_CHARS.includes(ch)) return '.';
  if (ch === 'i' || ch === 'X' || ch === 'Y') return '.';
  return ch;
}

// Texture của một bản đồ: nền, vật thể, lớp trên (ngọn cây), 3 khung động (nước, hoa) và bản "đã thắng" của gym.
// Vẽ khi người chơi bước vào bản đồ (ensureMapTextures), không vẽ sẵn cả trăm bản đồ lúc khởi động (trước kia mất
// hàng chục giây và ~300MB bộ nhớ trên điện thoại)
const MAP_LAYERS = ['ground', 'objects', 'over', 'anim-0', 'anim-1', 'anim-2', 'ground-cleared', 'objects-cleared'];
const KEEP_MAPS = 4; // giữ texture của chừng này bản đồ đi qua gần nhất (đi ra vào nhà / tuyến đường không phải vẽ lại)
// Lớp bản đồ vẽ ở 16px/ô rồi phóng x2 kiểu Scale2x (bo tròn bậc thang, lọc tuyến tính): mịn hơn ô vuông GBA. Texture to
// gấp MAP_RES lần nên WorldScene hiển thị x WORLD_SCALE / MAP_RES. Khung động (nước, hoa) là texture riêng `${id}-anim-${i}`
// (ghép thành một dải thì bản đồ rộng nhất vượt cỡ texture tối đa 4096 của điện thoại)
export const MAP_RES = 2;
const recentMaps: string[] = [];

// Vẽ các lớp của bản đồ thành canvas (đã phóng MAP_RES): { ground, objects, over, 'anim-0'..., 'ground-cleared'... }.
// Không cần Phaser: buildMapTextures đưa thành texture, scripts/tiled-tilesets.mjs lấy hình mẫu từng ô cho tileset Tiled
export function renderMapLayers(map: GameMap) {
  const W = map.width * TILE;
  const H = map.height * TILE;
  const ground = makeCanvas(W, H);
  const objects = makeCanvas(W, H);
  const over = makeCanvas(W, H);
  const anim = Array.from({ length: ANIM_FRAMES }, () => makeCanvas(W, H));
  if (map.indoor) drawInterior(map, ground.ctx, objects.ctx, over.ctx);
  else if (map.cave) drawCave(map, ground.ctx, objects.ctx, anim.map((a) => a.ctx));
  else drawOutdoor(map, ground.ctx, objects.ctx, over.ctx, anim.map((a) => a.ctx));

  const layers: Record<string, HTMLCanvasElement> = { ground: scale2x(ground.canvas) };
  // Ngoài trời: bụi cỏ cao vẽ ở độ chi tiết cao lên nền đã phóng
  if (!map.indoor && !map.cave) drawTallGrassBushes(map, layers.ground.getContext('2d')!);
  layers.objects = scale2x(objects.canvas);
  layers.over = scale2x(over.canvas);
  anim.forEach((a, i) => {
    layers[`anim-${i}`] = scale2x(a.canvas);
  });

  // Gym đã có huy hiệu (GameMap.cleared): bản vẽ riêng, ô gió (gym gió tắt quạt), sàn băng, miệng lò thành sàn thường.
  // WorldScene dùng `${id}-ground-cleared` / `${id}-objects-cleared` khi gym đã thắng
  if (map.badge && map.indoor) {
    // Object.create: bản đồ kế thừa map, chỉ thay tileAt
    const calm: GameMap = Object.create(map, { tileAt: { value: (x: number, y: number) => clearedTile(map, map.tileAt(x, y)) } });
    const g2 = makeCanvas(W, H);
    const o2 = makeCanvas(W, H);
    drawInterior(calm, g2.ctx, o2.ctx);
    layers['ground-cleared'] = scale2x(g2.canvas);
    layers['objects-cleared'] = scale2x(o2.canvas);
  }
  return layers;
}

function buildMapTextures(scene: Phaser.Scene, map: GameMap) {
  for (const [layer, canvas] of Object.entries(renderMapLayers(map))) addCanvasTexture(scene, `${map.id}-${layer}`, canvas);
}

// Gọi trước khi dùng texture `${id}-ground`... (WorldScene.loadMap, sau khi đã gỡ hình của bản đồ cũ).
// Bản đồ đi qua lâu nhất bị xoá texture khi đã giữ quá KEEP_MAPS bản đồ
export function ensureMapTextures(scene: Phaser.Scene, id: string) {
  const map = MAPS[id];
  if (!scene.textures.exists(`${id}-ground`)) buildMapTextures(scene, map);
  const i = recentMaps.indexOf(id);
  if (i >= 0) recentMaps.splice(i, 1);
  recentMaps.push(id);
  while (recentMaps.length > KEEP_MAPS) {
    const old = recentMaps.shift();
    for (const layer of MAP_LAYERS) if (scene.textures.exists(`${old}-${layer}`)) scene.textures.remove(`${old}-${layer}`);
  }
}

// Texture dùng chung cho mọi bản đồ (vẽ lúc khởi động)
export function buildWorldTextures(scene: Phaser.Scene) {
  for (const [deep, pal] of [[false, TALL], [true, TALL_DEEP]] as const) {
    // Cùng hình bụi trên nền (GRASS_RES px / ô), phóng thêm giữ nét: texture gấp 4 ô 16px như đồ vật đã làm mịn
    // (WorldScene hiển thị x WORLD_SCALE * SMOOTH_UNIT); có sẵn iconUnit nên textures.js không làm mịn lại
    for (let v = 0; v < GRASS_VARIANTS; v++) {
      const big = markSmooth(upscaleCanvas(tallGrassTile(pal, 'front', v).toCanvas(), (TILE * 4) / GRASS_RES));
      (addCanvasTexture(scene, `grass-front${deep ? '-deep' : ''}-${v}`, big).customData as { iconUnit?: number }).iconUnit = 1 / 4;
    }
  }
}
