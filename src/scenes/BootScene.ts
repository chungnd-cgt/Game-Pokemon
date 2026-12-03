import Phaser from 'phaser';
import greatBallUrl from '../assets/ui/greatball.svg?url';
import ballUrl from '../assets/ui/pokeball.svg?url';
import ultraBallUrl from '../assets/ui/ultraball.svg?url';
import { ITEMS } from '../data/items.ts';
import { BAKING, loadBakedTextures, restoreBakedTextures } from '../gfx/bakedTextures.ts';
import { loadAllMonImages, loadMonImages } from '../gfx/monImages.ts';
import { addCanvasTexture, autoBackView, trimTransparent } from '../gfx/pixel.ts';
import { generateTextures } from '../gfx/textures.ts';
import { hideLoading, setLoading } from '../ui/loading.ts';
import { TITLE_MONS } from './TitleScene.ts';

declare global {
  interface Window {
    /** Script vẽ sẵn (scripts/bake-textures.mjs): các texture vừa vẽ bằng code */
    __bakeKeys?: string[];
  }
}

// Hình Pokémon, ưu tiên theo thứ tự:
//  1. src/assets/pokemon/<id>.png (và <id>-back.png): sprite thật do bạn thêm vào
//  2. src/assets/pokemon-svg/<id>.svg: hình vector có sẵn (gfx/monImages.ts: nạp ngầm, không chặn lúc khởi động)
//  3. hình vẽ tạm bằng code (gfx/textures.ts)
const PNG_SPRITES = import.meta.glob<string>('../assets/pokemon/*.png', { eager: true, query: '?url', import: 'default' });

const keyOf = (path: string, ext: string) => `mon-${path.split('/').pop()!.replace(ext, '')}`;

// Hình cần có trước khi hiện màn hình chính: 3 Pokémon trên màn hình chính, loài làm icon thú cưỡi (itemIcons)
const FIRST_MONS = [...TITLE_MONS.map(([id]) => id), ...Object.values(ITEMS).filter((i) => i.mount).map((i) => i.species)];

export default class BootScene extends Phaser.Scene {
  /** Tên texture các sprite PNG thật (mon-<loài>[-back|-side]) */
  declare pngKeys: string[];

  constructor() {
    super('Boot');
  }

  preload() {
    // Hình vẽ sẵn lúc build (gfx/bakedTextures.ts): tải song song ngay từ đầu, create() dùng thay cho vẽ bằng code
    loadBakedTextures();
    this.pngKeys = [];
    for (const [path, url] of Object.entries(PNG_SPRITES)) {
      const key = keyOf(path, '.png');
      this.load.image(key, url);
      this.pngKeys.push(key);
    }
    this.load.svg('ball', ballUrl, { width: 96, height: 96 });
    this.load.svg('ball-great', greatBallUrl, { width: 96, height: 96 });
    this.load.svg('ball-ultra', ultraBallUrl, { width: 96, height: 96 });
    this.load.on('progress', (v: number) => setLoading('Đang tải…', v * 0.3));
  }

  async create() {
    for (const key of this.pngKeys) {
      if (!this.textures.exists(key)) continue;
      // Cắt bỏ viền trong suốt thừa (không thì con Pokémon bé tí trong ô, gfx/pixel.ts: trimTransparent).
      // Texture tải từ file PNG: nguồn là ảnh (as)
      const cut = trimTransparent(this.textures.get(key).getSourceImage() as HTMLImageElement);
      if (cut) addCanvasTexture(this, key, cut);
      // Sprite pixel nhỏ: giữ nét pixel khi phóng to; ảnh lớn (vd 600px) thu nhỏ nhiều thì làm mịn cho khỏi răng cưa
      const img = this.textures.get(key).getSourceImage();
      const big = Math.max(img.width, img.height) > 160;
      this.textures.get(key).setFilter(big ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
    }
    // Ảnh lưng / nghiêng y hệt ảnh mặt trước (chép nhầm cùng một file): bỏ qua, coi như chưa có (trong trận dùng mặt trước
    // lật ngang, đi theo thì dùng mặt trước), không thì Pokémon quay mặt ra khi đánh
    const print = (key: string) => fingerprint(this.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement);
    this.pngKeys = this.pngKeys.filter((key) => {
      const m = /^(mon-.+)-(back|side)$/.exec(key);
      if (!m || !this.pngKeys.includes(m[1]) || print(key) !== print(m[1])) return true;
      console.warn(`${key}.png giống hệt ${m[1]}.png (ảnh mặt trước): bỏ qua, hãy dùng ảnh ${m[2] === 'back' ? 'mặt lưng' : 'nhìn nghiêng sang trái'}`);
      this.textures.remove(key);
      return false;
    });
    // Loài chỉ có ảnh mặt trước: tự tạo hình lưng (gfx/pixel.ts: autoBackView) cho Pokémon của mình khi đánh và khi đi
    // theo lên phía trên. Có <loài>-back.png thật thì dùng ảnh đó
    for (const key of [...this.pngKeys]) {
      if (/-(back|side)$/.test(key) || this.pngKeys.includes(`${key}-back`)) continue;
      const img = this.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement; // ảnh PNG hoặc canvas đã cắt viền
      addCanvasTexture(this, `${key}-back`, autoBackView(img));
      const big = Math.max(img.width, img.height) > 160;
      this.textures.get(`${key}-back`).setFilter(big ? Phaser.Textures.FilterMode.LINEAR : Phaser.Textures.FilterMode.NEAREST);
      this.pngKeys.push(`${key}-back`);
    }
    // Sprite PNG thật thì không chuyển sang pixel nữa (xem pixelMon)
    this.registry.set('pngSprites', this.pngKeys);
    const first = FIRST_MONS.map((id) => `mon-${id}`).filter((k) => !this.pngKeys.includes(k));
    await loadMonImages(first, (done: number, total: number) => setLoading('Đang tải…', 0.3 + (0.4 * done) / total));
    setLoading('Đang chuẩn bị…', 0.75);
    // Cho trình duyệt vẽ chữ "Đang chuẩn bị" trước khi vẽ texture (mất chừng một giây trên điện thoại)
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    const before = BAKING ? new Set(this.textures.getTextureKeys()) : null;
    if (!(await restoreBakedTextures(this))) generateTextures(this);
    // Script vẽ sẵn (scripts/bake-textures.mjs, chạy dev với ?bake): báo các texture vừa vẽ rồi dừng ở đây
    if (BAKING) {
      window.__bakeKeys = this.textures.getTextureKeys().filter((k) => !before!.has(k));
      return;
    }
    // Phần hình Pokémon còn lại nạp ngầm trong lúc người chơi ở màn hình chính
    loadAllMonImages(this.pngKeys);
    this.scene.start('Title');
    hideLoading();
  }
}

// Dấu vân tay của ảnh (cỡ + điểm ảnh thu nhỏ 16x16) để nhận ra hai file giống hệt nhau
function fingerprint(img: HTMLImageElement | HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 16, 16);
  return `${img.width}x${img.height}:${ctx.getImageData(0, 0, 16, 16).data.join(',')}`;
}
