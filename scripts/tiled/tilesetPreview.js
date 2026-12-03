// Chạy trong trình duyệt (scripts/tiled-tilesets.mjs): vẽ hình mẫu từng loại ô bằng chính code vẽ bản đồ của game
// (gfx/world.ts: renderMapLayers) rồi ghép thành ảnh tileset cho Tiled.
// Mỗi ô: dựng một bản đồ nhỏ toàn ô nền, đặt một khối 4x4 ô cần vẽ (ô cùng loại liền nhau trông như trong game, vd nước,
// hàng rào), vẽ đủ các lớp rồi cắt lấy một ô, thu về TILE px
import { TILE } from '/src/config.ts';
import { GameMap } from '/src/data/map.ts';
import { CAVE_TILES, INDOOR_TILES, OUTDOOR_TILES } from '/src/data/tiles.ts';
import { MAP_RES, renderMapLayers } from '/src/gfx/world.ts';

const SETS = { outdoor: OUTDOOR_TILES, indoor: INDOOR_TILES, cave: CAVE_TILES };
const SIZE = 8;
const BLOCK = [2, 2, 5, 5]; // x1, y1, x2, y2 (toạ độ chẵn: cây 2x2 thẳng hàng)
// Ô lấy hình: góc trên trái của khối với đồ nhiều ô (cây 2x2, ghế 2 ô...), ô giữa khối với ô thường
const CORNER = { outdoor: 'TOEX', indoor: '', cave: '' };
// Đồ đứng một mình (đặt một cái ở giữa, không xếp thành khối)
const SINGLE = { outdoor: 'YMsCQluk', indoor: 'SsDmVPMB', cave: 'CLU' };
const LAYERS = ['ground', 'anim-0', 'objects', 'over'];

function previewMap(set, ch) {
  const rows = [];
  for (let y = 0; y < SIZE; y++) {
    let row = '';
    for (let x = 0; x < SIZE; x++) {
      const inBlock = SINGLE[set].includes(ch) ? x === 3 && y === 4 : x >= BLOCK[0] && x <= BLOCK[2] && y >= BLOCK[1] && y <= BLOCK[3];
      row += inBlock ? ch : set === 'indoor' && y < 2 ? '#' : '.';
    }
    rows.push(row);
  }
  const at = SINGLE[set].includes(ch) ? [3, 4] : CORNER[set].includes(ch) ? [BLOCK[0], BLOCK[1]] : [3, 3];
  const map = new GameMap(`tileset-${set}`, {
    rows, tiles: SETS[set], fallback: set === 'outdoor' ? 'T' : '#', indoor: set === 'indoor', cave: set === 'cave', noDecor: true,
    theme: set === 'indoor' ? 'home' : undefined, // nội thất nhà dân: kiểu tường / sàn phổ biến nhất
  });
  return { map, at };
}

// Ảnh tileset: các ô theo thứ tự chars, mỗi hàng `columns` ô. Trả về data URL PNG
export function tilesetImage(set, chars, columns) {
  const out = document.createElement('canvas');
  out.width = columns * TILE;
  out.height = Math.ceil(chars.length / columns) * TILE;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const big = TILE * MAP_RES;
  chars.forEach((ch, i) => {
    const { map, at } = previewMap(set, ch);
    const layers = renderMapLayers(map);
    for (const name of LAYERS) {
      if (!layers[name]) continue;
      ctx.drawImage(layers[name], at[0] * big, at[1] * big, big, big, (i % columns) * TILE, Math.floor(i / columns) * TILE, TILE, TILE);
    }
  });
  return out.toDataURL('image/png');
}
