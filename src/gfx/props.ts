import { TILE } from '../config.ts';
import type { GameMap, MapProp } from '../data/map.ts';
import type { TileInfo } from '../data/tiles.ts';
import { PixelBuffer, hash, px, shadeHex } from './pixel.ts';

// Đồ đạc lớn nhiều ô trong nhà (phòng thí nghiệm, Pokémon Center, nhà của bạn): map.props = [{ kind, x, y, color? }] (x, y: ô
// góc trên trái của phần chân đồ đạc). Ô chân đồ đạc trong rows quyết định đi được hay không (thường là 'g', ô cản không vẽ gì;
// cũng có thể là ký tự có ý nghĩa như B, V, S, [ ]: gfx/interior.ts không vẽ hình riêng của ô nằm dưới props), props chỉ để vẽ.
// Mỗi loại: w x h ô chân đồ, up px nhô lên phía trên (máy cao, tủ sát tường), pad px tràn sang hai bên (đồ rộng hơn chân).
// Phần nhô lên vẽ vào lớp over (đè lên nhân vật đứng ở ô phía trên) khi ô phía trên đi được; sát tường thì vẽ luôn vào lớp objects.

type Ctx = CanvasRenderingContext2D;

// Tham số vẽ: h số ô chân đồ, alt kiểu thứ hai, color màu vải (cushion, bigBed)
interface PropDrawOpts {
  h: number;
  alt?: boolean;
  color?: string;
}

// Một loại đồ đạc: w x h ô chân đồ, up px nhô lên, pad px tràn hai bên; shadow [cx, cy, rx, ry];
// front: điểm ảnh (x, y) nằm trước người đứng trong ô (cầu thang)
interface PropDef {
  w: number;
  h: number;
  up: number;
  pad?: number;
  draw(p: PixelBuffer, opts: PropDrawOpts): void;
  shadow?: [number, number, number, number];
  front?: (x: number, y: number) => boolean;
}

// Đồ đạc đặt trên bản đồ (map.props); w / h ghi đè cỡ chân đồ mặc định của loại
export type PropPlacement = MapProp & { w?: number; h?: number };

// Bảng màu quầy chữ U / chữ L (theme có uCounter)
export interface CounterColors {
  counterInk: string;
  counterTop: string;
  counterLight: string;
  counterFront: string;
  counterDark: string;
}

const STEEL = { ink: '#262a32', dark: '#5a6270', base: '#8a94a4', light: '#b8c0cc', hi: '#e2e6ee' };

// Đa giác lục giác dẹt (nhìn chéo từ trên): rộng w ở giữa, vát hai đầu trên / dưới
function hexBand(p: PixelBuffer, cx: number, y0: number, h: number, w: number, color: string, inset = 0) {
  for (let y = 0; y < h; y++) {
    const cut = Math.round(Math.max(0, Math.abs(y - (h - 1) / 2) - (h / 2 - 3)) * 2.2) + inset;
    p.rect(Math.round(cx - w / 2 + cut), y0 + y, Math.max(0, w - cut * 2), 1, color);
  }
}

const PROPS: Record<string, PropDef> = {
  // Máy hồi phục lục giác lớn (phòng thí nghiệm): đế thép có chân, buồng kính xanh phát sáng, nắp lục giác có lõi xanh
  healPod: {
    w: 3, h: 3, up: 8,
    draw(p) {
      const cx = 24;
      // chân đế
      for (const fx of [5, 39]) p.rect(fx, 44, 5, 8, STEEL.ink);
      for (const fx of [5, 39]) p.rect(fx + 1, 45, 3, 6, STEEL.dark);
      // đế lục giác
      hexBand(p, cx, 34, 18, 44, STEEL.dark);
      hexBand(p, cx, 34, 12, 44, STEEL.base);
      hexBand(p, cx, 34, 4, 40, STEEL.light);
      // bảng điều khiển ô vuông phía trước đế
      p.rect(18, 44, 12, 6, '#d8dce4');
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) p.rect(19 + i * 4, 45 + j * 3, 2, 2, (i + j) % 2 ? '#7a8494' : '#a8b0bc');
      // buồng kính
      p.rect(11, 18, 26, 20, '#2a90b8');
      p.rect(12, 18, 24, 19, '#3ab8d8');
      p.rect(15, 19, 18, 17, '#62d0ea');
      p.rect(19, 20, 10, 15, '#a8ecf8');
      p.rect(22, 21, 4, 13, '#e0faff');
      for (const lx of [13, 34]) p.rect(lx, 18, 1, 19, '#1c6a8a');
      // nắp lục giác: viền xám đậm, mặt sáng, lõi xanh thẫm có vòng sáng
      hexBand(p, cx, 4, 16, 44, STEEL.dark);
      hexBand(p, cx, 4, 14, 44, STEEL.light);
      hexBand(p, cx, 4, 3, 40, STEEL.hi);
      hexBand(p, cx, 7, 9, 22, STEEL.dark);
      hexBand(p, cx, 8, 7, 18, '#1a4a78');
      hexBand(p, cx, 9, 4, 12, '#48c8f0');
      p.rect(21, 10, 6, 1, '#c8f6ff');
      p.outline(-0.6);
    },
    shadow: [24, 50, 24, 5],
  },
  // Giường quét / buồng chăm sóc (phòng thí nghiệm, 4 chiếc ở cuối phòng): khung xám, nóc có khe, kính xanh, chân xanh lá
  scanBed: {
    w: 2, h: 2, up: 6,
    draw(p) {
      p.rect(1, 0, 30, 37, STEEL.base);
      p.rect(2, 1, 28, 9, STEEL.light);
      p.rect(2, 1, 28, 1, STEEL.hi);
      for (let x = 5; x < 28; x += 5) p.rect(x, 3, 2, 6, STEEL.base);
      p.rect(2, 10, 28, 1, STEEL.dark);
      p.rect(3, 12, 26, 15, '#5aa8d0');
      p.rect(4, 13, 24, 13, '#8ac8e8');
      for (let i = 0; i < 9; i++) p.rect(6 + i, 13 + i, 3, 1, '#d0f0ff');
      p.rect(4, 13, 24, 1, '#c8ecff');
      p.rect(2, 28, 28, 8, '#2e8a5a');
      p.rect(3, 29, 26, 6, '#46b07a');
      p.rect(3, 29, 26, 1, '#7ad8a4');
      p.rect(6, 31, 4, 2, '#e8f8f0');
      p.outline(-0.6);
    },
  },
  // Máy tính lớn sát tường: màn hình sóng xanh, bảng phím, thân thép
  bigComputer: {
    w: 2, h: 1, up: 22,
    draw(p) {
      p.rect(1, 0, 30, 37, STEEL.base);
      p.rect(1, 0, 30, 1, STEEL.hi);
      p.rect(2, 1, 28, 2, STEEL.light);
      p.rect(4, 4, 24, 15, '#1a2238');
      p.rect(5, 5, 22, 13, '#1e3a8a');
      for (let x = 0; x < 22; x++) {
        const y = Math.round(11 + Math.sin(x * 0.9) * 3 * Math.sin(x * 0.27 + 1));
        p.set(5 + x, y, '#7ab8ff');
        p.set(5 + x, y + 1, '#3a70d8');
      }
      p.rect(6, 6, 5, 1, '#5a8ae0');
      p.rect(3, 21, 26, 7, STEEL.light);
      for (let i = 0; i < 6; i++) p.rect(5 + i * 4, 23, 3, 2, i % 3 === 0 ? '#e85050' : '#4a5262');
      p.rect(3, 28, 26, 1, STEEL.dark);
      p.rect(5, 30, 22, 6, STEEL.dark);
      p.rect(6, 31, 20, 1, '#6a7484');
      p.outline(-0.6);
    },
  },
  // Tủ kính trưng bày sát tường (3 ô): tủ xám bên dưới, hộp kính trống. Chiếc Pokédex đỏ bên trong là vật thể riêng trên bản đồ
  // (obj-pokedex, map.objects kind 'decor'), hết hiện khi Giáo sư Oak đã trao Pokédex cho người chơi
  displayCase: {
    w: 3, h: 1, up: 8,
    draw(p) {
      p.rect(1, 12, 46, 12, '#9aa4b4');
      p.rect(2, 13, 44, 10, '#d8dce4');
      p.rect(2, 13, 44, 1, '#f4f6fa');
      for (const dx of [16, 31]) p.rect(dx, 14, 1, 9, '#9aa4b4');
      p.rect(2, 0, 44, 13, '#5a7a8a');
      p.rect(3, 1, 42, 11, '#c8e4f0');
      for (const gx of [6, 33]) for (let i = 0; i < 9; i++) p.set(gx + i, 10 - i, '#f4fcff');
      p.rect(18, 10, 12, 1, '#a8c4d0'); // giá đỡ nhỏ giữa tủ (Pokédex đứng trên, giữa hộp kính)
      p.outline(-0.6);
    },
  },
  // Bàn làm việc sát tường có màn hình máy tính xanh và bàn phím
  desk: {
    w: 2, h: 1, up: 10,
    draw(p) {
      p.rect(8, 0, 16, 12, '#222838');
      p.rect(9, 1, 14, 9, '#2a4a98');
      p.rect(10, 2, 6, 1, '#7ab0f0');
      p.rect(10, 4, 10, 1, '#5a88d8');
      p.rect(10, 6, 8, 1, '#5a88d8');
      p.rect(15, 12, 2, 2, '#222838');
      p.rect(0, 13, 32, 6, '#e6dcc4');
      p.rect(0, 13, 32, 1, '#fff8e8');
      p.rect(9, 14, 14, 3, '#c8ccd4');
      p.rect(0, 19, 32, 7, '#b8a888');
      p.rect(2, 20, 12, 5, '#cfc0a0');
      p.rect(7, 22, 3, 1, '#7a6a50');
      p.rect(24, 20, 6, 6, '#3a5ab8');
      p.outline(-0.6);
    },
  },
  // Tủ máy chủ cao: thân xám, đèn xanh lá nhấp nháy
  server: {
    w: 1, h: 1, up: 14,
    draw(p) {
      p.rect(2, 0, 12, 30, STEEL.base);
      p.rect(2, 0, 12, 1, STEEL.hi);
      p.rect(3, 2, 10, 26, '#5a6270');
      for (let y = 4; y < 26; y += 5) {
        p.rect(4, y, 8, 3, '#3a404c');
        p.set(5, y + 1, hash(y, 3, 7) < 0.6 ? '#58f088' : '#2a8a4a');
        p.set(7, y + 1, '#58f088');
      }
      p.outline(-0.6);
    },
  },
  // Tủ thấp có máy in nắp cam
  cabinet: {
    w: 1, h: 1, up: 10,
    draw(p) {
      p.rect(1, 2, 14, 7, '#e88a2a');
      p.rect(1, 2, 14, 2, '#f8b050');
      p.rect(3, 6, 10, 2, '#5a3010');
      p.rect(1, 9, 14, 17, '#4a4e5a');
      p.rect(2, 10, 12, 15, '#6a707e');
      p.rect(2, 10, 12, 1, '#8a909e');
      p.rect(2, 17, 12, 1, '#3a3e48');
      p.rect(10, 13, 2, 2, '#58f088');
      p.outline(-0.6);
    },
  },
  // Tủ đồ / tủ lạnh mẫu vật cao sát tường
  locker: {
    w: 1, h: 1, up: 16,
    draw(p, { alt }) {
      const body = alt ? '#e4e8ee' : '#4a505c';
      const lit = alt ? '#ffffff' : '#6a7280';
      p.rect(1, 0, 14, 32, body);
      p.rect(1, 0, 14, 1, lit);
      p.rect(2, 2, 11, 28, shadeHex(body, alt ? -0.06 : 0.12));
      p.rect(11, 8, 1, 6, alt ? '#8a94a4' : '#c8ced8');
      p.rect(4, 4, 6, 1, shadeHex(body, -0.25));
      p.rect(4, 6, 6, 1, shadeHex(body, -0.25));
      p.rect(2, 20, 11, 1, shadeHex(body, -0.3));
      p.outline(-0.6);
    },
  },

  // ---------- Pokémon Center ----------

  // Máy hồi phục đứng sau quầy (ô 'mm'): tủ thép cao, ô kính trên nóc, 6 khe Poké Ball có đèn xanh, chữ thập đỏ
  healer: {
    w: 2, h: 1, up: 14,
    draw(p) {
      p.rect(1, 0, 30, 30, STEEL.base);
      p.rect(2, 1, 28, 2, STEEL.hi);
      p.rect(3, 3, 26, 5, '#2a3446');
      p.rect(4, 4, 24, 3, '#58c8f0');
      p.rect(5, 4, 6, 1, '#c8f0ff');
      p.rect(3, 9, 26, 12, '#e8ecf2');
      for (const s of MACHINE_SLOTS) {
        p.rect(s.x - 2, s.y + 14 - 2, 5, 5, '#4a5262');
        p.rect(s.x - 1, s.y + 14 - 1, 3, 3, '#58e090');
      }
      p.rect(3, 22, 26, 8, '#d0d4dc');
      p.rect(14, 23, 4, 6, '#e04040');
      p.rect(12, 25, 8, 2, '#e04040');
      p.outline(-0.6);
    },
  },
  // Tủ phụ sau quầy: hộp hồ sơ xanh và ngăn kéo
  sideDesk: {
    w: 2, h: 1, up: 6,
    draw(p) {
      p.rect(0, 6, 32, 16, '#c8a060');
      p.rect(0, 6, 32, 2, '#e8c888');
      p.rect(1, 9, 30, 12, '#a8804a');
      p.rect(4, 0, 10, 9, '#2a5ac8');
      p.rect(5, 1, 8, 6, '#4a7ae8');
      p.rect(20, 2, 8, 6, '#f0e070');
      p.rect(21, 3, 6, 1, '#ffffff');
      p.rect(6, 14, 6, 1, '#6a4a20');
      p.rect(20, 14, 6, 1, '#6a4a20');
      p.outline(-0.6);
    },
  },
  // TV lớn treo trên tường sau quầy
  tv: {
    w: 2, h: 1, up: 0,
    draw(p) {
      p.rect(2, 1, 28, 13, '#181c24');
      p.rect(4, 3, 24, 9, '#2a4a9a');
      p.rect(5, 4, 22, 3, '#3a68c8');
      p.rect(6, 4, 7, 1, '#9ac0ff');
      p.rect(14, 14, 4, 2, '#181c24');
    },
  },
  // Bản đồ vùng treo tường
  mapPoster: {
    w: 2, h: 1, up: 0,
    draw(p) {
      p.rect(1, 1, 30, 13, '#8a5a30');
      p.rect(2, 2, 28, 11, '#88c4f0');
      p.rect(5, 4, 9, 6, '#6ab060');
      p.rect(15, 6, 8, 5, '#7ac070');
      p.rect(24, 3, 4, 4, '#e8d088');
      p.rect(8, 6, 2, 2, '#e04848');
      p.rect(19, 8, 2, 2, '#e04848');
    },
  },
  // Bàn tròn mặt kính
  roundTable: {
    w: 2, h: 1, up: 6,
    draw(p) {
      p.rect(13, 12, 6, 9, '#7a8494');
      p.ellipse(16, 8, 15, 7, '#9aa4b4');
      p.ellipse(16, 7.5, 14, 6, '#d8ecf8');
      p.ellipse(13, 6, 6, 2, '#ffffff');
      p.outline(-0.6);
    },
    shadow: [16, 21, 12, 2],
  },

  // ---------- Poké Mart ----------

  // Thùng hàng các-tông chất trong góc: hai thùng to dưới đất, một thùng nhỏ chồng lên trên, băng dính dọc giữa nắp
  crates: {
    w: 2, h: 1, up: 12,
    draw(p) {
      const box = (x: number, y: number, w: number, h: number) => {
        p.rect(x, y, w, h, '#c89a58');
        p.rect(x, y, w, 4, '#e0b874');
        p.rect(x, y + 4, w, 1, '#a87c40');
        p.rect(x + Math.floor(w / 2) - 1, y, 2, 4, '#f0dca8');
        p.rect(x + Math.floor(w / 2) - 1, y + 5, 2, 3, '#e0c890');
        p.rect(x + w - 3, y + 5, 2, h - 6, '#b48448');
      };
      box(1, 10, 16, 17);
      box(18, 14, 13, 13);
      box(4, 1, 11, 10);
      p.outline(-0.6);
    },
    shadow: [16, 27, 15, 1],
  },
  // Kệ hàng sát tường: tủ thấp xám trắng, mặt trên bày hàng (Poké Ball, chai thuốc, hộp), cửa kính xanh phía dưới có hàng bên trong.
  // alt: kiểu bày hàng thứ hai cho kệ bên cạnh khỏi giống hệt
  goodsShelf: {
    w: 2, h: 1, up: 14,
    draw(p, { alt }) {
      p.rect(1, 9, 30, 21, '#a8b0bc');
      p.rect(2, 9, 28, 2, '#f4f6fa');
      p.rect(2, 11, 28, 1, '#c8ced8');
      p.rect(2, 12, 28, 17, '#e2e6ec');
      p.rect(4, 14, 11, 13, '#5a8ac8');
      p.rect(17, 14, 11, 13, '#5a8ac8');
      for (const gx of [4, 17]) {
        p.rect(gx, 20, 11, 1, '#9ab8e0');
        for (let i = 0; i < 4; i++) p.rect(gx + 1 + i * 3 - (alt ? 0 : 0), 16 + (i % 2), 2, 3, ['#e85050', '#f0c040', '#50b070', '#f4f4f4'][(i + (alt ? 2 : 0)) % 4]);
        for (let i = 0; i < 5; i++) p.set(gx + 2 + i, 26 - i, '#c8e4ff');
      }
      p.rect(1, 29, 30, 1, '#7a8494');
      // hàng bày trên mặt tủ
      const ball = (x: number, y: number) => {
        p.ellipse(x, y, 3, 3, '#f4f4f4');
        p.ellipse(x, y, 3, 3, '#e04040', (_, yy) => yy < y - 0.5);
        p.rect(x - 3, Math.floor(y - 0.5), 6, 1, '#2a2a34');
        p.set(Math.floor(x - 0.5), Math.floor(y - 0.5), '#ffffff');
      };
      const bottle = (x: number, color: string) => {
        p.rect(x, 3, 5, 7, color);
        p.rect(x + 1, 1, 3, 2, '#e8ecf0');
        p.rect(x + 1, 4, 1, 4, shadeHex(color, 0.45));
      };
      const boxItem = (x: number, w: number, color: string) => {
        p.rect(x, 4, w, 6, color);
        p.rect(x, 4, w, 1, shadeHex(color, 0.35));
        p.rect(x + 1, 6, w - 2, 2, '#f4f4f4');
      };
      if (alt) {
        boxItem(2, 8, '#f0b030');
        ball(15, 6.5);
        bottle(20, '#50b070');
        bottle(25, '#50b070');
      } else {
        ball(6, 6.5);
        ball(12, 6.5);
        bottle(17, '#a060d0');
        boxItem(23, 7, '#4a7ad8');
      }
      p.outline(-0.6);
    },
  },
  // Tủ mát cửa kính cao sát tường: khung xám đậm, đèn trên nóc, hai cánh kính, trong có các tầng chai nước nhiều màu
  cooler: {
    w: 2, h: 1, up: 20,
    draw(p, { alt }) {
      p.rect(1, 0, 30, 36, '#3e4654');
      p.rect(2, 1, 28, 4, '#6a7484');
      p.rect(3, 2, 26, 1, '#e8f4ff');
      const colors = alt ? ['#f0c040', '#e85050', '#50b070'] : ['#4a7ad8', '#50b070', '#f08030'];
      for (const dx of [3, 16]) {
        p.rect(dx, 6, 13, 28, '#2a3240');
        p.rect(dx + 1, 7, 11, 26, '#7ab0e0');
        for (let r = 0; r < 3; r++) {
          const sy = 9 + r * 8;
          for (let i = 0; i < 4; i++) {
            const c = colors[(r + i + (dx > 10 ? 1 : 0)) % 3];
            p.rect(dx + 2 + i * 3 - (i > 2 ? 1 : 0), sy, 2, 5, c);
            p.set(dx + 2 + i * 3 - (i > 2 ? 1 : 0), sy, '#f4f4f4');
          }
          p.rect(dx + 1, sy + 5, 11, 1, '#4a6a90');
        }
        for (let i = 0; i < 7; i++) p.set(dx + 3 + i, 30 - i * 2, '#e0f2ff');
        p.rect(dx + (dx > 10 ? 1 : 10), 16, 1, 6, '#c8ced8'); // tay nắm
      }
      p.rect(1, 34, 30, 2, '#2a303c');
      p.outline(-0.6);
    },
  },
  // Máy tính tiền trên quầy thu ngân: thân xám, màn hình số xanh lá dựng phía sau, bàn phím sáng
  register: {
    w: 1, h: 1, up: 6,
    draw(p) {
      p.rect(3, 0, 9, 7, '#3a4252');
      p.rect(4, 1, 7, 4, '#2a3a30');
      p.rect(5, 2, 5, 2, '#68e098');
      p.rect(1, 7, 14, 8, '#5e6878');
      p.rect(1, 7, 14, 1, '#8a94a4');
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) p.rect(3 + i * 3, 9 + j * 3, 2, 2, '#d8dce4');
      p.rect(12, 9, 2, 5, '#e85050');
      p.outline(-0.6);
    },
  },
  // Quầy kệ trưng bày giữa phòng: đế xám, khung kính bo đầu, bên trong hai tầng hàng (alt: màu khác)
  displayRack: {
    w: 2, h: 1, up: 10,
    draw(p, { alt }) {
      p.rect(1, 17, 30, 9, '#a8b0bc');
      p.rect(1, 17, 30, 2, '#e2e6ec');
      p.rect(3, 21, 26, 1, '#7a8494');
      p.rect(2, 1, 28, 16, '#8a94a4');
      p.rect(3, 2, 26, 14, '#cfe6f6');
      p.rect(15, 2, 2, 14, '#8a94a4');
      p.rect(3, 9, 26, 1, '#8a94a4');
      const colors = alt ? ['#f0c040', '#4a7ad8'] : ['#e85050', '#50b070'];
      for (const [sy, c] of [[3, colors[0]], [10, colors[1]]] as const) {
        for (let i = 0; i < 6; i++) {
          const x = 4 + i * 4 + (i > 2 ? 2 : 0);
          p.rect(x, sy + 1, 3, 5, c);
          p.rect(x, sy + 1, 3, 1, shadeHex(c, 0.4));
        }
      }
      for (const gx of [4, 18]) for (let i = 0; i < 4; i++) p.set(gx + i, 7 - i, '#ffffff');
      p.outline(-0.6);
    },
    shadow: [16, 26, 15, 1],
  },
  // Bàn kính vuông cho khách ngồi (2x2 ô): khung trắng bo góc, mặt kính xanh nhạt có vệt phản chiếu, chân thép
  glassTable: {
    w: 2, h: 2, up: 2,
    draw(p) {
      for (const lx of [4, 26]) p.rect(lx, 22, 2, 11, '#6a7484');
      p.rect(2, 2, 28, 22, '#c8ced8');
      p.rect(3, 2, 26, 1, '#ffffff');
      p.rect(4, 4, 24, 17, '#e8eef4');
      p.rect(6, 6, 20, 13, '#b8d8ee');
      for (let i = 0; i < 8; i++) p.rect(9 + i, 16 - i, 2, 1, '#e8f6ff');
      p.rect(2, 22, 28, 3, '#9aa4b4');
      p.outline(-0.6);
    },
    shadow: [16, 32, 13, 2],
  },

  // ---------- Nhà của bạn (tầng 1: phòng khách + bếp, tầng 2: phòng ngủ) ----------

  // Tủ lạnh cao sát tường, vỏ xám xanh nhạt: ngăn đá phía trên, tay nắm dọc, chân tủ sẫm
  tallFridge: {
    w: 1, h: 1, up: 14,
    draw(p) {
      p.rect(1, 0, 14, 30, '#c4d0c8');
      p.rect(1, 0, 14, 2, '#e4ece6');
      p.rect(12, 2, 3, 26, '#a8b6ae');
      p.rect(1, 11, 14, 1, '#7a8a82');
      p.rect(2, 3, 1, 7, '#dce6e0');
      p.rect(2, 13, 1, 13, '#dce6e0');
      p.rect(10, 5, 1, 5, '#6a7a74');
      p.rect(10, 14, 1, 7, '#6a7a74');
      p.rect(1, 28, 14, 2, '#6a7a74');
      p.outline(-0.6);
    },
    shadow: [8, 30, 7, 1],
  },
  // Bếp hai ô: ốp gạch tường phía sau, mặt bếp xám có bồn rửa (trái) và bếp nấu 2 họng (phải), tủ dưới đỏ gạch có tay nắm
  kitchen: {
    w: 2, h: 1, up: 6,
    draw(p) {
      p.rect(0, 0, 32, 5, '#e8e4dc');
      for (let x = 0; x < 32; x += 4) p.rect(x, 0, 1, 5, '#c8c0b4');
      p.rect(0, 2, 32, 1, '#c8c0b4');
      p.rect(0, 5, 32, 7, '#b8bcc8');
      p.rect(0, 5, 32, 1, '#e4e8f0');
      // bồn rửa và vòi
      p.rect(3, 6, 10, 5, '#7a8494');
      p.rect(4, 7, 8, 3, '#b8c4d4');
      p.rect(4, 7, 3, 1, '#e8eef6');
      p.rect(7, 3, 2, 4, '#8a94a4');
      p.rect(7, 3, 3, 1, '#b8c0cc');
      // bếp nấu
      p.rect(17, 6, 13, 5, '#3a3e48');
      for (const bx of [18, 24]) {
        p.rect(bx, 7, 5, 3, '#5a5e68');
        p.rect(bx + 1, 8, 3, 1, '#2a2c34');
      }
      // tủ dưới
      p.rect(0, 12, 32, 9, '#b04838');
      p.rect(0, 12, 32, 1, '#d06450');
      for (const dx of [10, 21]) p.rect(dx, 13, 1, 7, '#7a2a20');
      for (const hx of [8, 12, 19, 23]) p.rect(hx, 15, 1, 2, '#f0e0d0');
      p.rect(0, 20, 32, 2, '#5a2420');
      p.outline(-0.6);
    },
  },
  // Tủ ngăn kéo gỗ hẹp sát tường: khung vàng rêu, hai ngăn kéo đỏ gạch có núm
  drawers: {
    w: 1, h: 1, up: 12,
    draw(p) {
      p.rect(2, 0, 12, 28, '#b89848');
      p.rect(2, 0, 12, 2, '#dcc070');
      p.rect(12, 2, 2, 24, '#8a6a2a');
      for (const dy of [5, 15]) {
        p.rect(4, dy, 8, 8, '#a84434');
        p.rect(4, dy, 8, 1, '#d06450');
        p.rect(7, dy + 3, 2, 2, '#f0d8a0');
      }
      p.rect(3, 25, 2, 3, '#6a4a1a');
      p.rect(11, 25, 2, 3, '#6a4a1a');
      p.outline(-0.6);
    },
    shadow: [8, 27, 6, 1],
  },
  // TV màn hình lớn viền xám trên kệ trắng hai ngăn (chân 2 ô, rộng tràn hai bên 6px). alt (nhà Gary): kệ đen chân gỗ
  tvStand: {
    w: 2, h: 1, up: 22, pad: 6,
    draw(p, { alt }) {
      // kệ
      p.rect(1, 21, 42, 5, alt ? '#3a3e48' : '#f4f6f8');
      p.rect(1, 21, 42, 1, alt ? '#5a5e6a' : '#ffffff');
      p.rect(1, 26, 42, 10, alt ? '#2a2c34' : '#d4d8e0');
      for (const sx of [4, 23]) {
        p.rect(sx, 28, 17, 6, alt ? '#d8dce4' : '#4a4e58');
        p.rect(sx, 28, 17, 1, alt ? '#9aa0aa' : '#2a2e38');
      }
      p.rect(2, 36, 3, 2, alt ? '#8a5a30' : '#8a909a');
      p.rect(39, 36, 3, 2, alt ? '#8a5a30' : '#8a909a');
      // chân đế và màn hình
      p.rect(18, 18, 8, 4, '#8a909a');
      p.rect(3, 0, 38, 20, '#d8dce4');
      p.rect(3, 0, 38, 1, '#f4f6fa');
      p.rect(5, 2, 34, 16, '#2a2e38');
      p.rect(6, 3, 32, 14, '#3aa8c0');
      p.rect(6, 3, 32, 6, '#58c0d4');
      for (let i = 0; i < 5; i++) p.rect(10 + i, 3 + i, 4, 1, '#a8e4ee');
      p.rect(36, 18, 2, 1, '#48d848');
      p.outline(-0.6);
    },
    shadow: [22, 37, 20, 1],
  },
  // Lò sưởi gạch cam (3 ô): ống khói gạch chạy lên tường, bệ gỗ, lòng lò tối có củi và lửa cháy, nền đá trước lò.
  // alt (nhà Gary): vỏ đá xám, ống khói đá có ô kính tối, viền gạch cam quanh lòng lò
  fireplace: {
    w: 3, h: 1, up: 26,
    draw(p, { alt }) {
      const brick = (x0: number, y0: number, w: number, h: number, [base, mortar, lit]: string[] = ['#d8884a', '#b0603a', '#e8a068']) => {
        p.rect(x0, y0, w, h, base);
        for (let y = y0 + 3; y < y0 + h; y += 4) p.rect(x0, y, w, 1, mortar);
        for (let y = y0; y < y0 + h; y += 4) {
          for (let x = x0 + ((y - y0) / 4 % 2 ? 4 : 0); x < x0 + w; x += 8) p.rect(x, y, 1, Math.min(3, y0 + h - y), mortar);
        }
        p.rect(x0, y0, 1, h, lit);
      };
      const STONE = ['#c8c8cc', '#a8a8b0', '#e4e4e8'];
      // ống khói, ô thông gió tối
      brick(13, 0, 22, 16, alt ? STONE : undefined);
      p.rect(19, 4, 10, 6, alt ? '#2a2c34' : '#4a2418');
      p.rect(20, 5, 8, 1, alt ? '#4a4e58' : '#2a120c');
      // bệ lò
      p.rect(1, 15, 46, 4, alt ? '#b0b0b8' : '#a05a30');
      p.rect(1, 15, 46, 1, alt ? '#e8e8ec' : '#d08850');
      // thân lò
      brick(3, 19, 42, 19, alt ? STONE : undefined);
      if (alt) brick(10, 21, 28, 17);
      // lòng lò: vòm tối, củi, lửa
      p.rect(12, 23, 24, 15, '#2a1410');
      p.rect(14, 22, 20, 1, '#2a1410');
      p.rect(13, 24, 22, 1, '#4a2418');
      p.rect(15, 35, 18, 3, '#5a3018');
      p.rect(15, 35, 18, 1, '#7a4a28');
      for (const [fx, fh] of [[16, 7], [19, 10], [22, 12], [25, 9], [28, 11], [31, 6]]) {
        p.rect(fx, 35 - fh, 3, fh, '#e04020');
        p.rect(fx + 1, 35 - fh + 2, 2, fh - 2, '#f08030');
        p.rect(fx + 1, 35 - Math.ceil(fh / 2), 1, Math.ceil(fh / 2), '#f8d848');
      }
      // nền đá trước lò
      p.rect(0, 38, 48, 4, '#8a6a5a');
      p.rect(0, 38, 48, 1, '#b8988a');
      p.outline(-0.55);
    },
  },
  // Thảm nhỏ sọc đỏ đặt trước chân cầu thang (ô đi được)
  stairMat: {
    w: 1, h: 1, up: 0,
    draw(p) {
      p.rect(2, 1, 12, 14, '#8a2020');
      p.rect(3, 2, 10, 12, '#d03838');
      for (let y = 3; y < 14; y += 3) p.rect(3, y, 10, 1, '#e86060');
      for (let x = 3; x < 13; x += 2) {
        p.set(x, 0, '#e8d8c0');
        p.set(x, 15, '#e8d8c0');
      }
    },
  },
  // Cầu thang lên (2 ô) nhìn nghiêng, leo chéo lên bên phải vào tường sau: tay vịn đỏ phía trên, thành cầu thang đỏ phía
  // dưới chạy song song, giữa là các con tiện trắng và mép bậc xám trắng; dưới thành là mặt hông cầu thang xám, đế sẫm.
  // Chân cầu thang (bên trái, sát thảm đỏ) có cột đầu cầu thang đỏ
  stairsUp: {
    w: 2, h: 1, up: 24,
    // Phần nằm TRƯỚC người đang leo (propFronts): thành dưới đỏ + mặt hông bên dưới, cột đầu cầu thang. Tay vịn trên và
    // các bậc / con tiện nằm sau người
    front: (x, y) => (x < 4 ? y >= 18 : y >= Math.round(25 - x * 0.78) + 13),
    draw(p) {
      const H = 40;
      const railTop = (x: number) => Math.round(25 - x * 0.78); // mép trên tay vịn
      const RAIL = 4;
      const GAP = 9; // khoảng giữa tay vịn và thành dưới (con tiện)
      for (let x = 0; x < 32; x++) {
        const t = railTop(x);
        const s = t + RAIL + GAP; // mép trên thành dưới
        // khoảng con tiện: mép bậc xám trắng theo hàng (bậc thật đứng sau lan can), con tiện trắng mỗi 4px
        for (let y = t + RAIL; y < s; y++) {
          const step = (y + Math.floor(x / 5) * 3) % 5;
          p.set(x, y, step === 0 ? '#ffffff' : step < 3 ? '#d8dce4' : '#9aa0ac');
        }
        if (x % 4 === 1) for (let y = t + RAIL; y < s; y++) p.set(x, y, '#f8f8f4');
        if (x % 4 === 2) for (let y = t + RAIL; y < s; y++) p.set(x, y, '#b8bcc8');
        // tay vịn và thành dưới đỏ: sáng mép trên, sẫm mép dưới
        for (const y0 of [t, s]) {
          p.set(x, y0, '#f07868');
          p.set(x, y0 + 1, '#d84040');
          p.set(x, y0 + 2, '#c83030');
          p.set(x, y0 + 3, '#8a1c1c');
        }
        // mặt hông cầu thang dưới thành, tới sàn
        for (let y = s + RAIL; y < H - 2; y++) p.set(x, y, y < s + RAIL + 2 ? '#7a808c' : '#a8acb8');
        p.set(x, H - 2, '#6a6e7a');
        p.set(x, H - 1, '#4a4e58');
      }
      // vệt sáng trên mặt hông (mép các bậc nhìn từ bên hông)
      for (let i = 0; i < 6; i++) {
        const x = 4 + i * 5;
        const y = railTop(x) + RAIL * 2 + GAP + 2;
        if (y < H - 4) p.rect(x, y, 4, 1, '#c8ccd6');
      }
      // cột đầu cầu thang
      p.rect(0, 20, 4, H - 20, '#c83030');
      p.rect(0, 20, 1, H - 20, '#f07868');
      p.rect(3, 20, 1, H - 20, '#8a1c1c');
      p.rect(0, 18, 4, 2, '#f07868');
      p.outline(-0.5);
    },
    shadow: [16, 39, 15, 1],
  },
  // Cầu thang xuống (2 ô, tầng 2) nhìn từ trên: miệng cầu thang mở về bên trái (phía thảm đỏ, chỗ bước vào), khung lan can
  // đỏ bao ba phía còn lại (trên, phải, dưới; con tiện trắng trên thành dưới). Các bậc xám trắng đổ xuống về bên phải, càng
  // xuống càng tối
  stairsDown: {
    w: 2, h: 1, up: 8,
    // Phần nằm TRƯỚC người đang bước xuống (propFronts): thành dưới có con tiện và khung phải; người xuống thấp hơn mép dưới
    // cầu thang thì bị cắt (WorldScene.stairWalk)
    front: (x, y) => x >= 28 || y >= 18,
    draw(p) {
      const BOTTOM = 19; // mép trên thành dưới
      p.rect(0, 0, 32, 24, '#22222a');
      for (let x = 0; x < 28; x++) {
        const k = Math.floor(x / 4); // bậc thứ k (0: sát miệng, sáng nhất)
        const top = 4 + k * 2;
        const f = -k * 0.09;
        for (let y = top; y < BOTTOM; y++) {
          const d = y - top;
          p.set(x, y, shadeHex(d === 0 ? '#ffffff' : d < 2 ? '#dcdfe6' : d < 3 ? '#a0a6b2' : '#7a808c', f));
        }
        if (x % 4 === 3) for (let y = top; y < BOTTOM; y++) p.set(x, y, shadeHex('#5a606c', f));
      }
      // khung đỏ: trên, phải, dưới (miệng bên trái để trống)
      p.rect(0, 0, 32, 4, '#c83838');
      p.rect(0, 0, 32, 1, '#e86058');
      p.rect(0, 3, 28, 1, '#8a2020');
      p.rect(28, 0, 4, 24, '#c83838');
      p.rect(28, 0, 1, 24, '#e86058');
      p.rect(0, BOTTOM, 28, 5, '#c83838');
      p.rect(0, BOTTOM, 28, 1, '#e86058');
      p.rect(0, 23, 32, 1, '#8a2020');
      for (let i = 0; i < 5; i++) p.rect(2 + i * 6, BOTTOM + 1, 2, 3, '#f4f4f0');
      // cột đầu lan can ở hai góc miệng cầu thang
      for (const y of [0, BOTTOM - 1]) {
        p.rect(0, y, 3, y ? 6 : 5, '#d84040');
        p.rect(0, y, 3, 1, '#f07868');
      }
      p.outline(-0.5);
    },
  },
  // Bàn ăn vuông 2x2 ô: khung gỗ vàng, khăn trải bàn caro xanh trắng, tách trà nóng
  clothTable: {
    w: 2, h: 2, up: 2,
    draw(p) {
      p.rect(1, 0, 30, 28, '#b89040');
      p.rect(1, 0, 30, 1, '#e0c070');
      p.rect(3, 2, 26, 23, '#ffffff');
      for (let y = 0; y < 23; y++) {
        for (let x = 0; x < 26; x++) {
          const a = Math.floor(x / 3) % 2;
          const b = Math.floor(y / 3) % 2;
          if (a && b) p.set(3 + x, 2 + y, '#4a70c0');
          else if (a || b) p.set(3 + x, 2 + y, '#98b4e4');
        }
      }
      p.rect(1, 27, 30, 4, '#8a6a2a');
      p.rect(1, 27, 30, 1, '#c8a050');
      for (const lx of [2, 27]) p.rect(lx, 31, 3, 3, '#5a3a14');
      // tách trà
      p.rect(17, 4, 7, 8, '#f4f4f0');
      p.rect(23, 6, 2, 3, '#f4f4f0');
      p.rect(18, 5, 5, 2, '#8a5a30');
      p.rect(17, 10, 7, 2, '#c8ccd4');
      p.outline(-0.6);
    },
    shadow: [16, 34, 14, 1],
  },
  // Ghế đẩu vuông đệm cam (bốn góc bàn ăn, mẹ ngồi một chiếc)
  diningStool: {
    w: 1, h: 1, up: 0,
    draw(p) {
      p.rect(2, 3, 12, 8, '#a84a20');
      p.rect(3, 3, 10, 6, '#e8743a');
      p.rect(3, 3, 10, 1, '#f8a878');
      p.rect(3, 11, 2, 4, '#4a2a18');
      p.rect(11, 11, 2, 4, '#4a2a18');
      p.outline(-0.6);
    },
    shadow: [8, 15, 6, 1],
  },
  // Kệ sách thấp khung vàng rêu, hai ngăn đầy sách, cuốn sách xanh lá dựng nghiêng trên nóc
  lowBookshelf: {
    w: 1, h: 1, up: 12,
    draw(p) {
      p.rect(0, 6, 16, 22, '#a89048');
      p.rect(0, 6, 16, 1, '#d4bc70');
      p.rect(2, 8, 12, 18, '#4a3a20');
      p.rect(2, 16, 12, 2, '#a89048');
      const books = ['#e05050', '#4a7ad8', '#f0c040', '#50b070', '#a050d0', '#f08030'];
      for (const y0 of [9, 18]) {
        for (let i = 0; i < 6; i++) {
          const c = books[(i * 5 + y0) % books.length];
          p.rect(2 + i * 2, y0 + (i % 3 === 1 ? 1 : 0), 2, 7 - (i % 3 === 1 ? 1 : 0), c);
          p.set(2 + i * 2, y0 + (i % 3 === 1 ? 1 : 0), shadeHex(c, 0.4));
        }
      }
      // sách xanh lá dựng nghiêng trên nóc
      for (let i = 0; i < 6; i++) p.rect(4 + i, 5 - Math.floor(i / 2), 4, 2, i < 1 ? '#2a7a3a' : '#48a848');
      p.rect(5, 1, 3, 1, '#7ad078');
      p.rect(0, 26, 2, 2, '#6a5020');
      p.rect(14, 26, 2, 2, '#6a5020');
      p.outline(-0.6);
    },
    shadow: [8, 27, 7, 1],
  },
  // Máy chơi game hình khối tím, mặt trước có khe đĩa và hai nút
  gameConsole: {
    w: 1, h: 1, up: 2,
    draw(p) {
      p.rect(2, 3, 12, 14, '#7a58c0');
      p.rect(2, 3, 12, 4, '#a888e0');
      p.rect(2, 3, 12, 1, '#c8b0f0');
      p.rect(3, 9, 10, 6, '#d8d4e4');
      p.rect(4, 10, 8, 1, '#4a4060');
      p.rect(4, 12, 2, 2, '#4a4060');
      p.rect(10, 12, 2, 2, '#e84848');
      p.rect(5, 17, 2, 1, '#3a2a60');
      p.rect(9, 17, 2, 1, '#3a2a60');
      p.outline(-0.6);
    },
    shadow: [8, 17, 6, 1],
  },
  // Bàn máy tính: màn hình xanh dương trên mặt bàn gỗ sáng, chân sắt bên trái, tủ ngăn kéo gỗ bên phải
  pcDesk: {
    w: 2, h: 1, up: 12,
    draw(p) {
      // máy tính
      p.rect(2, 0, 14, 12, '#2f5aa8');
      p.rect(2, 0, 14, 1, '#6a98e0');
      p.rect(4, 2, 10, 7, '#a8d8f8');
      p.rect(4, 2, 10, 2, '#d8f0ff');
      p.rect(5, 5, 6, 1, '#4a78c8');
      p.rect(5, 7, 4, 1, '#4a78c8');
      p.rect(7, 10, 4, 3, '#2f5aa8');
      p.rect(18, 10, 10, 2, '#e8e8f0'); // bàn phím
      // mặt bàn
      p.rect(0, 12, 32, 5, '#e0c890');
      p.rect(0, 12, 32, 1, '#f4e0b0');
      p.rect(0, 16, 32, 1, '#a88c50');
      // chân sắt, tủ ngăn kéo
      p.rect(1, 17, 2, 10, '#7a7a84');
      p.rect(17, 17, 14, 10, '#c8a060');
      p.rect(17, 21, 14, 1, '#8a6a30');
      p.rect(22, 18, 4, 1, '#f0e0b0');
      p.rect(22, 23, 4, 1, '#f0e0b0');
      p.outline(-0.6);
    },
    shadow: [16, 27, 15, 1],
  },
  // Gối ngồi bệt vuông (color: màu vải), đường may chần ở giữa
  cushion: {
    w: 1, h: 1, up: 0,
    draw(p, { color = '#a868b8' }) {
      p.rect(1, 4, 14, 10, shadeHex(color, -0.28));
      p.rect(1, 4, 14, 8, color);
      p.rect(2, 4, 12, 1, shadeHex(color, 0.35));
      p.rect(7, 7, 2, 2, shadeHex(color, -0.2));
      p.rect(3, 6, 2, 1, shadeHex(color, 0.2));
      p.outline(-0.55);
    },
    shadow: [8, 14, 7, 1],
  },
  // Ghế tập tạ (3x2 ô): giá đỡ hai trụ xám, đòn tạ ngang có bánh tạ đen hai đầu, đệm nằm đen chạy dọc, chân đế chữ T
  weightBench: {
    w: 3, h: 2, up: 10,
    draw(p) {
      const steel = (x: number, y: number, w: number, h: number) => {
        p.rect(x, y, w, h, '#9aa0aa');
        p.rect(x, y, 1, h, '#c8ccd4');
      };
      // chân đế và trụ giá đỡ
      steel(10, 6, 3, 30);
      steel(35, 6, 3, 30);
      steel(6, 34, 36, 3);
      steel(19, 36, 3, 7);
      steel(26, 36, 3, 7);
      steel(14, 40, 20, 2);
      // đệm nằm
      p.rect(17, 10, 14, 26, '#26262e');
      p.rect(18, 11, 12, 24, '#3a3a44');
      p.rect(18, 11, 12, 2, '#5a5a66');
      p.rect(17, 35, 14, 2, '#1a1a20');
      // đòn tạ và bánh tạ
      p.rect(0, 8, 48, 2, '#d8dce4');
      p.rect(0, 8, 48, 1, '#f4f6fa');
      for (const [bx, w] of [[1, 5], [42, 5], [6, 2], [40, 2]]) {
        const tall = w === 5 ? 16 : 12;
        p.rect(bx, 9 - tall / 2, w, tall, '#26262e');
        p.rect(bx, 9 - tall / 2, 1, tall, '#5a5a66');
      }
      p.outline(-0.5);
    },
    shadow: [24, 42, 20, 2],
  },
  // Giường đôi nằm ngang (3x2 ô): đầu giường gỗ dựng bên trái sát tường, gối trắng, chăn (color, mặc định đỏ gạch) lật mép,
  // khung gỗ có chân
  bigBed: {
    w: 3, h: 2, up: 6,
    draw(p, { color = '#a8341e' }) {
      // khung giường
      p.rect(4, 30, 44, 6, '#7a4a24');
      p.rect(4, 30, 44, 1, '#a86c38');
      p.rect(45, 34, 3, 4, '#5a3418');
      // đệm + ga trắng
      p.rect(5, 6, 42, 24, '#ecece8');
      p.rect(5, 6, 42, 1, '#ffffff');
      p.rect(5, 26, 42, 4, '#c8c8c4');
      // gối
      p.rect(7, 9, 9, 16, '#ffffff');
      p.rect(7, 21, 9, 4, '#d8dce4');
      p.rect(8, 10, 2, 5, '#f4f6ff');
      // chăn: mép lật sáng, thân đỏ gạch có nếp, rủ xuống mặt trước
      p.rect(19, 5, 3, 22, '#f0e4d0');
      p.rect(22, 5, 26, 22, color);
      p.rect(22, 5, 26, 1, shadeHex(color, 0.3));
      for (const [fx, fy, fh] of [[28, 9, 10], [36, 12, 8], [43, 8, 12]]) p.rect(fx, fy, 1, fh, shadeHex(color, -0.18));
      p.rect(19, 27, 29, 4, shadeHex(color, -0.28));
      p.rect(22, 27, 26, 1, shadeHex(color, -0.45));
      // đầu giường gỗ dựng đứng bên trái
      p.rect(0, 0, 6, 38, '#a87848');
      p.rect(0, 0, 6, 2, '#d8a870');
      p.rect(1, 3, 4, 26, '#c89660');
      p.rect(0, 34, 2, 4, '#5a3418');
      p.outline(-0.6);
    },
    shadow: [26, 37, 22, 1],
  },

  // ---------- Nhà Gary (tầng 2: phòng của Gary) ----------

  // Kệ sách rộng 2 ô sơn xanh ngọc, hai cột gỗ vàng hai bên, nóc trống, hai ngăn sách
  wideBookshelf: {
    w: 2, h: 1, up: 14,
    draw(p) {
      p.rect(2, 0, 28, 30, '#3a9a78');
      p.rect(2, 0, 28, 2, '#68c8a0');
      p.rect(4, 3, 24, 9, '#58b890');
      p.rect(4, 12, 24, 16, '#1e4a3a');
      p.rect(4, 19, 24, 2, '#3a9a78');
      const books = ['#e05050', '#4a7ad8', '#f0c040', '#d8d8e0', '#a050d0', '#e05050', '#4a7ad8'];
      for (const y0 of [13, 22]) {
        for (let i = 0; i < 11; i++) {
          const c = books[(i * 3 + y0) % books.length];
          const tall = i % 4 === 2 ? 5 : 6;
          p.rect(5 + i * 2, y0 + 6 - tall, 1, tall, c);
          p.set(5 + i * 2, y0 + 6 - tall, shadeHex(c, 0.4));
        }
      }
      for (const cx of [0, 29]) {
        p.rect(cx, 0, 3, 30, '#c89038');
        p.rect(cx, 0, 1, 30, '#f0c060');
      }
      p.outline(-0.6);
    },
    shadow: [16, 30, 15, 1],
  },
  // Thùng rác tròn xanh lá có nắp
  trashBin: {
    w: 1, h: 1, up: 2,
    draw(p) {
      p.ellipse(8, 5, 6, 3, '#1e6a4a');
      p.ellipse(8, 5, 5, 2, '#0e3a28');
      p.rect(3, 6, 10, 10, '#2a8a5e');
      p.rect(3, 6, 3, 10, '#48b07e');
      p.rect(11, 6, 2, 10, '#1e6a4a');
      p.rect(3, 9, 10, 1, '#1e6a4a');
      p.rect(4, 16, 8, 1, '#0e3a28');
      p.outline(-0.6);
    },
    shadow: [8, 17, 6, 1],
  },
  // Bàn gỗ ván 2x2 ô: mặt bàn ghép ván nâu, mặt trước sẫm, bốn chân
  woodTable: {
    w: 2, h: 2, up: 2,
    draw(p) {
      p.rect(1, 0, 30, 28, '#8a5a30');
      for (let y = 1; y < 27; y += 5) {
        p.rect(2, y, 28, 4, '#a87244');
        p.rect(2, y, 28, 1, '#c08a58');
      }
      p.rect(1, 27, 30, 5, '#6a4224');
      p.rect(1, 27, 30, 1, '#8a5a30');
      for (const lx of [2, 27]) p.rect(lx, 32, 3, 2, '#4a2a14');
      p.outline(-0.6);
    },
    shadow: [16, 33, 14, 1],
  },
  // Ghế đẩu khối vuông bọc vải cam kẻ ô, chân sẫm
  boxStool: {
    w: 1, h: 1, up: 2,
    draw(p) {
      p.rect(2, 0, 12, 14, '#c85a28');
      for (let y = 1; y < 13; y++) for (let x = 3; x < 13; x++) if (x % 4 === 0 || y % 4 === 0) p.set(x, y, '#a84418');
      p.rect(3, 1, 10, 1, '#f09858');
      p.rect(2, 14, 3, 3, '#3a2014');
      p.rect(11, 14, 3, 3, '#3a2014');
      p.outline(-0.6);
    },
    shadow: [8, 17, 6, 1],
  },
  // Cây cảnh tán tròn trong chậu hồng (góc phòng): tán xanh nhiều lớp, thân gỗ, chậu loe
  topiary: {
    w: 1, h: 1, up: 14,
    draw(p) {
      p.ellipse(8, 8, 7, 8, '#1e6a2a');
      p.ellipse(7, 7, 6, 7, '#2e8a3a');
      p.ellipse(6, 5, 4, 4, '#48a84a');
      p.ellipse(5, 4, 2, 2, '#78cc68');
      p.rect(7, 16, 2, 5, '#6a4020');
      p.rect(3, 21, 10, 2, '#d058a0');
      p.rect(3, 21, 10, 1, '#f088c8');
      p.rect(4, 23, 8, 5, '#b8408a');
      p.rect(4, 23, 3, 5, '#d058a0');
      p.rect(5, 28, 6, 2, '#8a2a68');
      p.outline(-0.6);
    },
    shadow: [8, 29, 6, 1],
  },
};

// Khe đặt Poké Ball trên máy hồi phục (px, tính từ góc trên trái ô 'm' đầu tiên; y âm là phần máy nhô lên trên ô)
export const MACHINE_SLOTS = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 9 + (i % 3) * 7, y: -9 + Math.floor(i / 3) * 6 }));
// Ô kính trên nóc máy hồi phục (nháy sáng khi đang hồi phục), cùng hệ toạ độ
export const MACHINE_SCREEN = { x: 4, y: -10, w: 24, h: 3 };

const cache: Record<string, PixelBuffer> = {};
function propSprite(prop: PropPlacement) {
  const def = PROPS[prop.kind];
  const h = prop.h ?? def.h;
  const key = `${prop.kind}:${h}:${prop.alt ? 1 : 0}:${prop.color ?? ''}`;
  if (!cache[key]) {
    const p = new PixelBuffer((prop.w ?? def.w) * TILE + 2 * (def.pad ?? 0), h * TILE + def.up);
    def.draw(p, { h, alt: prop.alt, color: prop.color });
    cache[key] = p;
  }
  return cache[key];
}

export function propFootprint(prop: PropPlacement) {
  const def = PROPS[prop.kind];
  return { w: prop.w ?? def.w, h: prop.h ?? def.h };
}

// Vẽ map.props: bóng xuống nền, thân vào objects, phần nhô lên vào over nếu ô phía trên đi được
// map: bản đồ (interior.ts truyền bản sao có thêm máy hồi phục trong props)
export function drawProps(map: { props?: PropPlacement[]; info(x: number, y: number): TileInfo }, ground: Ctx, objects: Ctx, over: Ctx) {
  for (const prop of map.props ?? []) {
    const def = PROPS[prop.kind];
    const { w } = propFootprint(prop);
    const p = propSprite(prop);
    const ox = prop.x * TILE - (def.pad ?? 0);
    const oy = prop.y * TILE - def.up;
    if (def.shadow) {
      const [cx, cy, rx, ry] = def.shadow;
      for (let y = -ry; y <= ry; y++) {
        const half = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.5)) ** 2));
        px(ground, 'rgba(30,20,10,0.22)', ox + cx - half, oy + cy + y, half * 2, 1);
      }
    }
    let free = false;
    for (let x = prop.x; x < prop.x + w; x++) if (!map.info(x, prop.y - 1)?.solid) free = true;
    p.drawTo(free ? over : objects, ox, oy, 0, def.up);
    p.drawTo(objects, ox, oy, def.up);
  }
}

// Phần phía trước của đồ đạc có `front` (cầu thang): vẽ thành lớp riêng nằm trên người đứng / đi trong ô đó (người leo cầu
// thang ở giữa hai lan can). [{ key, canvas, x, y (px góc trên trái, toạ độ 16px / ô), bottom (hàng ô ngay dưới chân đồ) }]
export function propFronts(map: GameMap) {
  return (map.props ?? []).filter((prop) => PROPS[prop.kind]?.front).map((prop) => {
    const def = PROPS[prop.kind];
    const p = propSprite(prop);
    const out = new PixelBuffer(p.w, p.h);
    // filter phía trên chỉ giữ đồ có front
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (def.front!(x, y)) out.set(x, y, p.get(x, y));
    return {
      key: `prop-front-${prop.kind}-${prop.alt ? 1 : 0}`, canvas: out.toCanvas(),
      x: prop.x * TILE - (def.pad ?? 0), y: prop.y * TILE - def.up, bottom: prop.y + propFootprint(prop).h,
    };
  });
}

// ---------- Ô đồ đạc nhỏ ----------

// Bục nhỏ đặt Poké Ball (ô 'j'): mặt tròn phẳng rộng, tâm mặt bục ở giữa ô (Poké Ball vẽ ở tâm ô nên nằm giữa mặt bục),
// chân trụ và đế phía dưới
export function drawPedestal(ctx: Ctx, ox: number, oy: number) {
  const p = new PixelBuffer(TILE, TILE);
  p.rect(5, 10, 6, 4, STEEL.base);
  p.rect(6, 10, 2, 4, STEEL.light);
  p.ellipse(8, 14.5, 6, 1.5, STEEL.dark);
  p.ellipse(8, 8.5, 7.5, 4, STEEL.dark);
  p.ellipse(8, 8, 7, 3.5, STEEL.light);
  p.ellipse(8, 7.5, 5, 2.2, STEEL.hi);
  p.outline(-0.6);
  px(ctx, 'rgba(30,20,10,0.2)', ox + 3, oy + 15, 10, 1);
  p.drawTo(ctx, ox, oy);
}

// Ghế đẩu tròn (ô 'q'): mặc định đệm cam, colors = [viền, đệm, sáng] theo bảng màu nội thất (theme.stool)
export function drawStool(ctx: Ctx, ox: number, oy: number, colors: string[] = ['#a83a20', '#e8603a', '#f8a070']) {
  const p = new PixelBuffer(TILE, TILE);
  p.rect(4, 9, 2, 6, '#5a3a20');
  p.rect(10, 9, 2, 6, '#5a3a20');
  p.rect(2, 3, 12, 7, colors[0]);
  p.rect(3, 4, 10, 4, colors[1]);
  p.rect(4, 4, 6, 1, colors[2]);
  p.outline(-0.6);
  px(ctx, 'rgba(30,20,10,0.2)', ox + 2, oy + 15, 12, 1);
  p.drawTo(ctx, ox, oy);
}

// Bàn gỗ mặt vàng nhiều ô (ô 'n', ghép theo ô bên cạnh như bàn thường): bàn đặt Poké Ball khởi đầu
export function drawYellowTable(ctx: Ctx, ox: number, oy: number, map: GameMap, x: number, y: number) {
  const same = (dx: number, dy: number) => map.tileAt(x + dx, y + dy) === 'n';
  const [l, r, u, d] = [same(-1, 0), same(1, 0), same(0, -1), same(0, 1)];
  if (!u && !d) {
    drawLowYellowTable(ctx, ox, oy, l, r);
    return;
  }
  const x0 = ox + (l ? 0 : 1);
  const x1 = ox + TILE - (r ? 0 : 1);
  const y0 = oy + (u ? 0 : 2);
  const y1 = oy + TILE - (d ? 0 : 1);
  px(ctx, '#5a3a18', x0, y0, x1 - x0, y1 - y0);
  px(ctx, '#a06a30', x0 + (l ? 0 : 1), y0 + (u ? 0 : 1), x1 - x0 - (l ? 0 : 1) - (r ? 0 : 1), y1 - y0 - (u ? 0 : 1));
  // mặt bàn vàng có viền gỗ
  const ix0 = x0 + (l ? 0 : 3);
  const ix1 = x1 - (r ? 0 : 3);
  const iy0 = y0 + (u ? 0 : 3);
  const iy1 = y1 - (d ? 0 : 6);
  if (iy1 > iy0) {
    px(ctx, '#e8d040', ix0, iy0, ix1 - ix0, iy1 - iy0);
    if (!u) px(ctx, '#f8e880', ix0, iy0, ix1 - ix0, 1);
  }
  if (!d) {
    px(ctx, '#7a4a20', x0 + (l ? 0 : 1), y1 - 5, x1 - x0 - (l ? 0 : 1) - (r ? 0 : 1), 4);
    if (!l) px(ctx, '#4a2a10', x0 + 1, y1 - 1, 2, 2);
    if (!r) px(ctx, '#4a2a10', x1 - 3, y1 - 1, 2, 2);
  }
}

// Bàn mặt vàng một hàng ô (bàn đặt Poké Ball khởi đầu): mặt bàn vàng giữa ô (y 3-12, Poké Ball vẽ ở tâm ô nằm giữa mặt
// bàn), viền gỗ, mặt trước gỗ sẫm và chân bàn ở hai đầu
function drawLowYellowTable(ctx: Ctx, ox: number, oy: number, l: boolean, r: boolean) {
  const x0 = ox + (l ? 0 : 1);
  const x1 = ox + TILE - (r ? 0 : 1);
  px(ctx, '#5a3a18', x0, oy + 1, x1 - x0, 14);
  px(ctx, '#a06a30', x0 + (l ? 0 : 1), oy + 2, x1 - x0 - (l ? 0 : 1) - (r ? 0 : 1), 11);
  px(ctx, '#e8d040', x0 + (l ? 0 : 3), oy + 4, x1 - x0 - (l ? 0 : 3) - (r ? 0 : 3), 8);
  px(ctx, '#f8e880', x0 + (l ? 0 : 3), oy + 4, x1 - x0 - (l ? 0 : 3) - (r ? 0 : 3), 1);
  px(ctx, '#7a4a20', x0 + (l ? 0 : 1), oy + 13, x1 - x0 - (l ? 0 : 1) - (r ? 0 : 1), 2);
  if (!l) px(ctx, '#4a2a10', x0 + 1, oy + 15, 2, 1);
  if (!r) px(ctx, '#4a2a10', x1 - 3, oy + 15, 2, 1);
}

// Quầy chữ U / chữ L (Pokémon Center, Poké Mart): mặt quầy nối liền theo cả 4 hướng, mặt trước ốp sáng ở những ô không có quầy
// phía dưới. Màu theo bảng màu nội thất t (counterTop / counterLight / counterFront / counterDark / counterInk)
export function drawCenterCounter(ctx: Ctx, ox: number, oy: number, map: GameMap, x: number, y: number, t: CounterColors) {
  const same = (dx: number, dy: number) => map.tileAt(x + dx, y + dy) === 'c';
  const [l, r, u, d] = [same(-1, 0), same(1, 0), same(0, -1), same(0, 1)];
  const x0 = ox + (l ? 0 : 3);
  const x1 = ox + TILE - (r ? 0 : 3);
  const y0 = oy + (u ? 0 : 2);
  const y1 = oy + (d ? TILE : 10);
  px(ctx, t.counterInk, x0 - (l ? 0 : 1), y0 - (u ? 0 : 1), x1 - x0 + (l ? 0 : 1) + (r ? 0 : 1), y1 - y0 + (u ? 0 : 1));
  px(ctx, t.counterTop, x0, y0, x1 - x0, y1 - y0);
  px(ctx, t.counterLight, x0 + (l ? 0 : 1), y0 + (u ? 0 : 1), x1 - x0 - (l ? 0 : 1) - (r ? 0 : 1), 2);
  if (!d) {
    px(ctx, t.counterInk, x0 - (l ? 0 : 1), oy + 10, x1 - x0 + (l ? 0 : 1) + (r ? 0 : 1), 6);
    px(ctx, t.counterFront, x0, oy + 10, x1 - x0, 5);
    px(ctx, t.counterDark, x0, oy + 13, x1 - x0, 2);
  }
}

// Logo trên sàn trước quầy (Pokémon Center): đĩa tối, vòng xanh ngọc, dải ngang và nút tròn giữa. cx, cy: tâm (px)
export function drawFloorEmblem(ctx: Ctx, cx: number, cy: number) {
  const R = 30;
  for (let y = -R; y <= R; y++) {
    for (let x = -R; x <= R; x++) {
      const d = Math.sqrt((x + 0.5) ** 2 + ((y + 0.5) * 1.25) ** 2);
      if (d > R) continue;
      let c = '#4e6e64';
      if (d > 17 && d < 25) c = '#2cc890';
      if (Math.abs(y + 0.5) < 3 && d > 6) c = d > 17 && d < 25 ? '#1e9a6c' : '#3e5c54';
      if (d <= 7) c = d <= 4 ? '#2cc890' : '#3e5c54';
      px(ctx, c, cx + x, cy + y);
    }
  }
}

// Góc vát cuối phòng (map.chamfer = số ô): tam giác đen ở hai góc dưới
export function drawChamfer(ctx: Ctx, map: GameMap, n: number) {
  const size = n * TILE;
  const bottom = map.height * TILE;
  const right = map.width * TILE;
  for (let i = 0; i < size; i++) {
    px(ctx, '#000000', 0, bottom - size + i, size - i, 1);
    px(ctx, '#000000', right - size + i, bottom - size + i, size - i, 1);
  }
}
