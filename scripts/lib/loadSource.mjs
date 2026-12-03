// Nạp module mã nguồn của game (.ts, import.meta.glob, file Tiled...) từ script Node qua Vite: Node 20 không tự chạy được
// TypeScript và các tính năng riêng của Vite. loadSource('/src/data/monsters.ts', ...) trả về các module theo thứ tự
import { createServer } from 'vite';

export async function loadSource(...paths) {
  const server = await createServer({ appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false } });
  try {
    const modules = [];
    for (const p of paths) modules.push(await server.ssrLoadModule(p));
    return modules;
  } finally {
    await server.close();
  }
}
