// Vẽ sẵn hình lúc build (atlas): chạy BootScene thật trong Chromium headless, lấy mọi texture do code vẽ ra
// (gfx/textures.ts: generateTextures), xếp vào vài ảnh PNG + bảng vị trí JSON ở .cache/baked/.
// Bản build tải các ảnh này thay vì vẽ lại bằng code lúc mở game (BootScene: restoreBakedTextures).
// Không cần chạy tay: plugin bakedTextures (vite.config.js) tự gọi khi build mà code trong src/ đã đổi. Chạy tay: npm run bake
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { pngBuffer, withGamePage } from './lib/gamePage.mjs';

export const BAKE_DIR = new URL('../.cache/baked/', import.meta.url);
const PAGE_MAX = 2048; // cạnh tối đa của một ảnh atlas (điện thoại cũ giới hạn 4096, chừa rộng)

// Chạy trong trang: xếp texture vào các trang atlas (xếp theo kệ, cao trước), trả về ảnh PNG + bảng vị trí
function pack({ keys, pageMax }) {
  const game = window.__game;
  const list = keys.map((key) => {
    const tex = game.textures.get(key);
    const img = tex.getSourceImage();
    const frames = tex.getFrameNames(false).map((name) => {
      const f = tex.get(name);
      return { name, x: f.cutX, y: f.cutY, w: f.cutWidth, h: f.cutHeight };
    });
    return {
      key, img, w: img.width, h: img.height, frames,
      filter: tex.source[0].scaleMode, // 0 tuyến tính (mịn), 1 điểm gần nhất (pixel)
      customData: { ...tex.customData },
    };
  });
  const bad = list.filter((t) => !(t.img instanceof HTMLCanvasElement) || t.w > pageMax || t.h > pageMax);
  if (bad.length) throw new Error(`Không vẽ sẵn được: ${bad.map((t) => t.key).join(', ')}`);
  list.sort((a, b) => b.h - a.h || b.w - a.w);
  const pages = [];
  let page = null;
  for (const t of list) {
    if (page && page.x + t.w > pageMax) {
      page.x = 0;
      page.y += page.rowH;
      page.rowH = 0;
    }
    if (!page || page.y + t.h > pageMax) {
      page = { x: 0, y: 0, rowH: 0, items: [], w: 0, h: 0 };
      pages.push(page);
    }
    page.items.push({ t, x: page.x, y: page.y });
    page.x += t.w;
    page.rowH = Math.max(page.rowH, t.h);
    page.w = Math.max(page.w, page.x);
    page.h = Math.max(page.h, page.y + page.rowH);
  }
  const textures = [];
  const images = pages.map((p, i) => {
    const c = document.createElement('canvas');
    c.width = p.w;
    c.height = p.h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (const { t, x, y } of p.items) {
      ctx.drawImage(t.img, x, y);
      textures.push({ key: t.key, page: i, x, y, w: t.w, h: t.h, filter: t.filter, frames: t.frames, customData: t.customData });
    }
    return c.toDataURL('image/png');
  });
  textures.sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key)); // giữ thứ tự tạo texture như khi vẽ bằng code
  return { images, textures };
}

export async function bakeTextures({ hash = '' } = {}) {
  const started = Date.now();
  const result = await withGamePage(async (page, url) => {
    // ?bake: BootScene chạy tới hết generateTextures rồi dừng, ghi danh sách texture mới vào window.__bakeKeys
    await page.goto(`${url}?bake`);
    await page.waitForFunction(() => window.__bakeKeys, null, { timeout: 120000, polling: 50 });
    const keys = await page.evaluate(() => window.__bakeKeys);
    return page.evaluate(pack, { keys, pageMax: PAGE_MAX });
  });
  rmSync(BAKE_DIR, { recursive: true, force: true });
  mkdirSync(BAKE_DIR, { recursive: true });
  const pages = result.images.map((png, i) => {
    const file = `textures-${i}.png`;
    writeFileSync(new URL(file, BAKE_DIR), pngBuffer(png));
    return file;
  });
  writeFileSync(new URL('textures.json', BAKE_DIR), JSON.stringify({ hash, pages, textures: result.textures }));
  return { textures: result.textures.length, pages: pages.length, ms: Date.now() - started };
}

// Chạy trực tiếp (npm run bake); khi plugin của vite.config.js import thì không tự chạy
if (/bake-textures\.mjs$/.test(process.argv[1] ?? '')) {
  const r = await bakeTextures();
  console.log(`Đã vẽ sẵn ${r.textures} texture vào ${r.pages} ảnh (.cache/baked) trong ${r.ms} ms`);
}
