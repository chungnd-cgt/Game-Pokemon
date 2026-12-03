// Hình vẽ sẵn lúc build (atlas, scripts/bake-textures.mjs): bản build tải vài ảnh PNG + bảng vị trí rồi cắt lại thành từng
// texture như khi vẽ bằng code (gfx/textures.ts: generateTextures), không phải chạy code vẽ lúc mở game.
// Mỗi texture được cắt ra canvas riêng (cỡ, frame, chế độ lọc, customData y như bản vẽ bằng code), nên mọi chỗ dùng
// texture (getSourceImage, iconUnit, frame của spritesheet nhân vật...) chạy như cũ.
//  - Bản build: luôn dùng (nếu bước vẽ sẵn lúc build lỗi thì không có file, game tự vẽ bằng code như trước)
//  - Chạy dev: vẽ bằng code (sửa hình thấy ngay); thêm ?baked vào địa chỉ để thử đường tải hình vẽ sẵn
import type Phaser from 'phaser';
import { addCanvasTexture } from './pixel.ts';

export interface BakedFrame {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BakedTexture {
  key: string;
  /** Ảnh atlas chứa texture này (chỉ số trong BakedIndex.pages) */
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Phaser.Textures.FilterMode: 0 mịn (tuyến tính), 1 pixel (điểm gần nhất) */
  filter: number;
  frames: BakedFrame[];
  customData: Record<string, unknown>;
}

export interface BakedIndex {
  /** Dấu vân tay mã nguồn lúc vẽ sẵn (vite.config.js: bakedTextures, đổi code thì vẽ lại) */
  hash: string;
  pages: string[];
  textures: BakedTexture[];
}

// File trong .cache/baked do bước build tạo ra: { 'textures.json': url, 'textures-0.png': url... }
const FILES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../../.cache/baked/*.{png,json}', { eager: true, query: '?url', import: 'default' }))
    .map(([path, url]) => [path.split('/').pop()!, url as string]),
);

const params = new URLSearchParams(location.search);
/** Chạy dev với ?bake: script vẽ sẵn đang lấy hình (BootScene vẽ bằng code rồi dừng) */
export const BAKING = import.meta.env.DEV && params.has('bake');
/** Có dùng hình vẽ sẵn không */
export const USE_BAKED = !BAKING && (import.meta.env.PROD || params.has('baked')) && 'textures.json' in FILES;

interface LoadedBake {
  index: BakedIndex;
  pages: HTMLImageElement[];
}

// Ảnh atlas tải thẳng bằng <img> (không qua loader của Phaser): ảnh chỉ dùng để cắt ra canvas, không cần đưa cả ảnh lên GPU
async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

let loading: Promise<LoadedBake | null> | null = null;
/** Bắt đầu tải sớm (BootScene.preload) để tải song song lúc Phaser khởi động; gọi lại trả về cùng một lượt tải */
export function loadBakedTextures(): Promise<LoadedBake | null> {
  if (!USE_BAKED) return Promise.resolve(null);
  loading ??= (async () => {
    const index = (await (await fetch(FILES['textures.json'])).json()) as BakedIndex;
    const pages = await Promise.all(index.pages.map((file) => {
      if (!FILES[file]) throw new Error(`Thiếu ảnh vẽ sẵn ${file}`);
      return loadImage(FILES[file]);
    }));
    return { index, pages };
  })().catch((err: unknown) => {
    console.warn('Không tải được hình vẽ sẵn, vẽ bằng code:', err);
    return null;
  });
  return loading;
}

/** Tạo lại texture từ hình vẽ sẵn. false nếu không có (BootScene vẽ bằng code như cũ) */
export async function restoreBakedTextures(scene: Phaser.Scene): Promise<boolean> {
  const baked = await loadBakedTextures();
  if (!baked) return false;
  for (const t of baked.index.textures) {
    const canvas = document.createElement('canvas');
    canvas.width = t.w;
    canvas.height = t.h;
    // Như canvas vẽ bằng code (gfx/pixel.ts: makeCanvas): nằm ở bộ nhớ thường, đọc lại điểm ảnh nhanh
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(baked.pages[t.page], t.x, t.y, t.w, t.h, 0, 0, t.w, t.h);
    const tex = addCanvasTexture(scene, t.key, canvas);
    tex.setFilter(t.filter);
    for (const f of t.frames) if (f.name !== '__BASE') tex.add(f.name, 0, f.x, f.y, f.w, f.h);
    Object.assign(tex.customData, t.customData);
  }
  return true;
}
