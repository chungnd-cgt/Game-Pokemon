import { WORLD_SCALE } from '../config.ts';
import { LOOKS, PLAYER_BASE_LOOKS } from '../data/characterLooks.ts';
import { currentLook, resolveLook } from '../data/playerCustom.ts';
import { addSheetTexture, makeCanvas, smoothPixelArt } from './pixel.ts';
import { DIRS, LH, PLAYER_FRAMES, bikerPixels, characterPixels } from './playerArt.ts';
import type Phaser from 'phaser';
import type { CharacterLook } from '../data/characterLooks.ts';
import type { CharDir, CharStep, PixelGrid } from './playerArt.ts';

// Texture nhân vật: hình vẽ trên lưới logic 16x24 (gfx/playerArt.ts), phóng Scale2x hai lần thành frame 64x96 (CHAR_PIX = 4
// điểm ảnh texture / pixel logic: bo tròn bậc thang, lọc tuyến tính) và để nguyên cỡ đó, không thu lại x3 (thu lại là lấy mẫu
// lại thêm một lần, hình bị nhoè). Ô bản đồ 16px hiển thị x3, nên sprite nhân vật hiển thị x CHAR_UNIT (= 3/4) để vẫn đúng
// cỡ như trước: mọi chỗ hiện sheet nhân vật dùng CHAR_SPRITE (bản đồ) hoặc nhân thêm CHAR_UNIT; crop tính theo CHAR_PIX.
// Mỗi nhân vật có 3 hướng (down/up/side, side = nhìn sang trái) x 3 frame.

export { PLAYER_FRAMES };
const PIX = WORLD_SCALE; // mỗi pixel logic = PIX đơn vị toạ độ bản đồ (ô 16px hiển thị x3)
export const CHAR_PIX = 4; // mỗi pixel logic = CHAR_PIX điểm ảnh trên texture nhân vật
export const CHAR_UNIT = PIX / CHAR_PIX; // hệ số hiển thị bù cho texture to hơn
// Texture đã phóng to sẵn (48x72); trên bản đồ hiện nhỏ lại còn 0.85 (người cao ~1.3 ô) cho cân với nhà cửa, đồ đạc.
// Mọi nhân vật (người chơi, NPC, người chơi khác, thú cưỡi) cùng nhân hằng số này
export const CHAR_SCALE = 0.85;
// Pokémon đi theo / đứng cạnh NPC: nhỏ hơn người chừng một nửa chiều cao (nhân thêm vào CHAR_SCALE)
export const FOLLOWER_SCALE = 0.75;
export const CHAR_HEIGHT = LH * PIX * CHAR_SCALE;
// Scale của sprite nhân vật (sheet người chơi / NPC / xe đạp) trên bản đồ
export const CHAR_SPRITE = CHAR_SCALE * CHAR_UNIT;
// Trong trận đấu: frame 48x72 x 8/3 = 128x192 (mỗi pixel logic thành đúng 8px)
export const BATTLE_CHAR_SCALE = 2 * CHAR_UNIT; // 1 pixel logic nhân vật = 6 điểm ảnh màn hình trong trận

// Lưới logic thành canvas cỡ gốc rồi phóng to mịn CHAR_PIX lần (Scale2x x2, không lấy mẫu lại)
function toScaledCanvas(p: PixelGrid): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(p.w, p.h);
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const c = p.data[y * p.w + x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return smoothPixelArt(canvas);
}

// Ghép các frame thành spritesheet. Texture đã có (cùng cỡ) thì vẽ lại ngay trên canvas cũ: sprite đang dùng texture đó
// (người chơi trên bản đồ, hình xem trước) tự cập nhật, không bị trỏ vào texture đã xoá
function setSheetTexture(scene: Phaser.Scene, key: string, canvases: HTMLCanvasElement[], names: string[]): Phaser.Textures.Texture {
  const old = scene.textures.exists(key) ? scene.textures.get(key) : null;
  const { width: w, height: h } = canvases[0];
  // Texture tạo từ canvas (pixel.js: addCanvasTexture) là Texture thường: vẽ thẳng lên canvas gốc rồi đẩy lại lên GPU
  const src = old?.getSourceImage();
  const ctx = src instanceof HTMLCanvasElement ? src.getContext('2d') : null;
  // có ctx nghĩa là old tồn tại và src là canvas của nó (TS không suy ra được)
  if (ctx && src!.width === w * canvases.length && src!.height === h && names.every((n) => old!.has(n))) {
    ctx.clearRect(0, 0, src!.width, src!.height);
    canvases.forEach((c, i) => ctx.drawImage(c, i * w, 0));
    old!.source[0].update();
    return old!;
  }
  return addSheetTexture(scene, key, canvases, names);
}

// Spritesheet 9 frame (`${dir}-${step}`) từ một hàm vẽ frame
function makeSheet(scene: Phaser.Scene, key: string, draw: (dir: CharDir, step: CharStep) => PixelGrid): Phaser.Textures.Texture {
  const canvases: HTMLCanvasElement[] = [];
  const names: string[] = [];
  for (const dir of DIRS) {
    for (const step of PLAYER_FRAMES) {
      canvases.push(toScaledCanvas(draw(dir, step)));
      names.push(`${dir}-${step}`);
    }
  }
  return setSheetTexture(scene, key, canvases, names);
}

export function makeCharacterTexture(scene: Phaser.Scene, key: string, look: CharacterLook): Phaser.Textures.Texture {
  return makeSheet(scene, key, (dir, step) => characterPixels(look, dir, step));
}

// ---------- Xe đạp ----------

const BIKE_FRAME: Record<string, string> = { player: '#d83838', 'player-f': '#38a8d8' };

export function makeBikeTexture(scene: Phaser.Scene, key: string, look: CharacterLook, frameColor = BIKE_FRAME.player): Phaser.Textures.Texture {
  return makeSheet(scene, key, (dir, step) => bikerPixels(look, dir, step, frameColor));
}

// Texture người chơi theo giới tính ('male' | 'female') và có đang đạp xe không
export function playerTextureKey(gender: unknown, bike = false): string {
  const base = gender === 'female' ? 'player-f' : 'player';
  return bike ? `${base}-bike` : base;
}

export function makePlayerTexture(scene: Phaser.Scene): void {
  for (const [key, look] of Object.entries(LOOKS)) makeCharacterTexture(scene, key, look);
  for (const key of ['player', 'player-f']) makeBikeTexture(scene, `${key}-bike`, LOOKS[key], BIKE_FRAME[key]);
}

// Áp diện mạo người chơi tự chọn (data/playerCustom.ts) vào nhân vật: vẽ lại texture đi bộ + đạp xe của giới tính đó
// và cập nhật LOOKS. Giới tính còn lại trở về diện mạo có sẵn (PLAYER_BASE_LOOKS).
// Gọi khi bắt đầu chơi mới, khi tải bản lưu và khi đổi diện mạo / giới tính trong game. player = { gender, look } (state.player);
// chưa có look (bản lưu cũ) thì vẽ diện mạo cũ (data/playerCustom.ts: LEGACY_CUSTOM)
export function applyPlayerLook(scene: Phaser.Scene, player: Parameters<typeof currentLook>[0]): void {
  const female = player?.gender === 'female';
  for (const [key, gender] of [['player', 'male'], ['player-f', 'female']] as const) {
    const mine = Boolean(player) && (gender === 'female') === female;
    const look = mine ? resolveLook(gender, currentLook(player)) : { ...PLAYER_BASE_LOOKS[gender] };
    // xoá hết thuộc tính cũ (kể cả thuộc tính bắt buộc) rồi gán diện mạo mới ngay bên dưới
    for (const k of Object.keys(LOOKS[key])) delete LOOKS[key][k as keyof CharacterLook];
    Object.assign(LOOKS[key], look);
    makeCharacterTexture(scene, key, look);
    makeBikeTexture(scene, `${key}-bike`, look, BIKE_FRAME[key]);
  }
}
