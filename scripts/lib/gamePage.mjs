// Chạy code vẽ của game trong trình duyệt thật (Chromium headless) từ script Node: mở máy chủ dev của Vite, mở một trang
// cùng địa chỉ (chưa chạy game), fn(page, url) dùng page.evaluate(() => import('/src/...')) để gọi hàm vẽ của game
// (hoặc page.goto(url + '?...') để chạy game thật).
// Dùng cho: scripts/tiled-tilesets.mjs (ảnh tileset Tiled), scripts/bake-textures.mjs (atlas hình vẽ sẵn lúc build)
import { chromium } from 'playwright';
import { createServer } from 'vite';

export async function withGamePage(fn) {
  // Gọi từ trong `vite build` (plugin bakedTextures) thì NODE_ENV đang là production: máy chủ dev sẽ chạy như bản build
  // (import.meta.env.DEV = false, tắt ?bake). Đặt tạm về development trong lúc dựng máy chủ
  const env = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  let server;
  try {
    server = await createServer({ mode: 'development', logLevel: 'error', server: { port: 5390, strictPort: false, hmr: false } });
  } finally {
    if (env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env;
  }
  // Lỗi ở bất cứ bước nào (vd máy build không có Chromium: Vercel, CI) cũng phải đóng máy chủ dev: còn mở thì tiến trình
  // `vite build` không thoát được, build xong rồi vẫn treo tới khi bị ngắt vì quá giờ
  let browser;
  try {
    await server.listen();
    const url = server.resolvedUrls.local[0];
    browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', (err) => console.error('Lỗi trong trang:', err.message));
    // Trang trắng cùng địa chỉ máy chủ (import('/src/...') mới chạy được); không mở index.html để game không tự chạy
    await page.goto(`${url}scripts/lib/blank.html`);
    return await fn(page, url);
  } finally {
    await browser?.close().catch(() => {});
    await server.close();
  }
}

// Chữ data:image/png;base64,... (canvas.toDataURL) thành Buffer để ghi file
export const pngBuffer = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
