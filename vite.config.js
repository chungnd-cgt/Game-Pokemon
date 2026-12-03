import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, minify } from 'vite';
import { tiledToMapDef } from './src/maps/tiled.ts';

// Bản đồ vẽ bằng Tiled (src/maps/**/*.tmj, xem src/maps/README.md): import file .tmj nhận về dữ liệu bản đồ của game đã
// chuyển sẵn lúc build (src/maps/tiled.ts), game không phải đọc / chuyển file Tiled lúc chạy. Sửa bản đồ hay tileset khi
// đang chạy dev thì trang tự tải lại
function tiledMaps() {
  return {
    name: 'tiled-maps',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!file.endsWith('.tmj')) return null;
      const def = tiledToMapDef(basename(file, '.tmj'), JSON.parse(code), (source) => {
        const path = resolve(dirname(file), source);
        this.addWatchFile(path);
        return JSON.parse(readFileSync(path, 'utf8'));
      });
      return { code: `export default ${JSON.stringify(def)};`, map: null };
    },
  };
}

// Hình vẽ sẵn (atlas) cho bản build: trước khi build, mã nguồn (src/, phiên bản thư viện) đổi so với lần vẽ sẵn trước thì
// chạy scripts/bake-textures.mjs (Chromium headless) vẽ lại vào .cache/baked; BootScene của bản build tải ảnh đó thay vì vẽ
// bằng code lúc mở game (gfx/bakedTextures.ts). Lỗi (vd chưa cài trình duyệt của Playwright: npx playwright install chromium)
// thì build vẫn xong, game vẽ bằng code như cũ. Bỏ qua bước này: NO_BAKE=1 npm run build
const BAKE_INDEX = fileURLToPath(new URL('./.cache/baked/textures.json', import.meta.url));
function sourceHash() {
  const hash = createHash('sha256');
  const root = fileURLToPath(new URL('./', import.meta.url));
  const files = readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && !d.name.endsWith('.tmj')) // bản đồ không ảnh hưởng hình vẽ sẵn
    .map((d) => join(d.parentPath, d.name))
    .sort();
  for (const f of [...files, join(root, 'package-lock.json')]) hash.update(f.slice(root.length)).update(readFileSync(f));
  return hash.digest('hex');
}
function bakedTextures() {
  return {
    name: 'baked-textures',
    apply: 'build',
    async buildStart() {
      if (process.env.NO_BAKE === '1') {
        rmSync(dirname(BAKE_INDEX), { recursive: true, force: true });
        return;
      }
      const hash = sourceHash();
      try {
        if (JSON.parse(readFileSync(BAKE_INDEX, 'utf8')).hash === hash) return; // vẽ sẵn rồi, code không đổi
      } catch {
        // chưa có
      }
      try {
        const { bakeTextures } = await import('./scripts/bake-textures.mjs');
        const r = await bakeTextures({ hash });
        this.info(`Đã vẽ sẵn ${r.textures} hình vào ${r.pages} ảnh atlas (${r.ms} ms)`);
      } catch (err) {
        rmSync(dirname(BAKE_INDEX), { recursive: true, force: true });
        this.warn(`Không vẽ sẵn được hình, bản build sẽ vẽ bằng code lúc mở game: ${err.message}`);
      }
      if (!existsSync(BAKE_INDEX)) this.warn('Không có hình vẽ sẵn (.cache/baked)');
    },
  };
}

// Gộp 453 hình SVG Pokémon (src/assets/pokemon-svg) thành MỘT file lúc build: game tải một lần thay cho 453 lượt
// (gfx/monImages.ts). Hình là vector nên gộp nguyên chữ SVG (~227 KB khi nén) nhẹ hơn nhiều so với atlas ảnh điểm (~4 MB).
//  virtual:mon-svg-keys  danh sách tên hình (nhỏ, nạp ngay: biết hình nào có mà không cần tải)
//  virtual:mon-svgs      { 'mon-<loài>[-back|-side]': chữ SVG } (tải ngầm một lần, tách thành file riêng)
function monSvgPack() {
  const dir = fileURLToPath(new URL('./src/assets/pokemon-svg', import.meta.url));
  const files = () => readdirSync(dir).filter((f) => f.endsWith('.svg')).sort();
  const key = (f) => `mon-${f.slice(0, -4)}`;
  const ids = { 'virtual:mon-svg-keys': '\0mon-svg-keys', 'virtual:mon-svgs': '\0mon-svgs' };
  return {
    name: 'mon-svg-pack',
    resolveId: (source) => ids[source],
    load(id) {
      if (id === ids['virtual:mon-svg-keys']) return `export default ${JSON.stringify(files().map(key))};`;
      if (id !== ids['virtual:mon-svgs']) return null;
      const pack = {};
      for (const f of files()) {
        this.addWatchFile(join(dir, f)); // chạy dev: sửa hình là tải lại
        pack[key(f)] = readFileSync(join(dir, f), 'utf8');
      }
      return `export default ${JSON.stringify(pack)};`;
    },
  };
}

// Content-Security-Policy cho bản build (thẻ meta: GitHub Pages không đặt được header). Lỡ có chỗ chèn được HTML / script lạ
// thì trình duyệt cũng không chạy script ngoài game và không gửi dữ liệu (kể cả phiên đăng nhập) đi đâu khác ngoài Supabase.
//  script: chỉ file của game • style: thêm 'unsafe-inline' (bảng HTML của game đặt style trực tiếp)
//  img: data: / blob: (Phaser, hình Pokémon SVG tạo bằng createObjectURL, icon vật phẩm toDataURL)
//  connect: Supabase của dự án (https + wss cho Realtime).
// Bản dev mặc định không gắn; thử CSP khi chạy dev: CSP_DEV=1 npm run dev (cho thêm websocket HMR của Vite)
function cspMeta(supabaseUrl) {
  const dev = process.env.CSP_DEV === '1';
  let supabase = '';
  try {
    const { host } = new URL(supabaseUrl);
    supabase = ` https://${host} wss://${host}`;
  } catch {
    // chưa có VITE_SUPABASE_URL: game chạy không mạng
  }
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' data: blob:",
    `connect-src 'self' data: blob:${supabase}${dev ? ' ws: http://localhost:*' : ''}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'csp-meta',
    apply: (_, { command }) => command === 'build' || dev,
    transformIndexHtml: (html) => html.replace(
      /<meta charset="UTF-8" \/>/,
      (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
    ),
  };
}

// Làm rối mã (obfuscation) — CHỈ cho bản build phát hành, giúp khó đọc / sửa mã nguồn game trong trình duyệt để chơi gian
// lận. Lưu ý: mã chạy ở máy người chơi thì không thể giấu tuyệt đối — đây chỉ là nâng rào cản; chặn gian lận THẬT SỰ là ở
// máy chủ (supabase/anticheat.sql kiểm tra mọi bản lưu). Mức "vừa phải": đổi tên hàm/biến + mã hoá chuỗi (string array,
// base64), KHÔNG làm rối luồng điều khiển / chống debug nên game gần như không chậm đi và không cần 'unsafe-eval' (hợp CSP).
//  - Bỏ qua chunk 'vendor' (Phaser + thư viện): làm rối engine sẽ chậm và dễ hỏng.
//  - Bỏ qua chunk dữ liệu ảnh Pokémon (mon-svg): chỉ là chuỗi SVG, làm rối vừa vô ích vừa phình to.
//  - Tắt bằng biến môi trường: NO_OBFUSCATE=1 npm run build
const OBFUSCATE_OPTS = {
  compact: true,
  target: 'browser',
  identifierNamesGenerator: 'mangled-shuffled',
  renameGlobals: false, // giữ tên cấp module: không phá import/export của ES module
  simplify: true,
  numbersToExpressions: false,
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.8,
  // GIỮ NGUYÊN (không đưa vào string array) các chuỗi tên file chunk: Rolldown thay placeholder "!~{...}~" bằng tên file
  // thật SAU bước làm rối, nên nếu mã hoá chuỗi này thì import tải-động (vd _mon-svgs) hỏng, 404. '!~\\{' khớp mọi placeholder.
  reservedStrings: ['!~\\{'],
  splitStrings: false,
  transformObjectKeys: false,
  unicodeEscapeSequence: false,
  // Những phần sau có thể cần eval / Function (vi phạm CSP) hoặc làm game chậm: TẮT hết
  controlFlowFlattening: false,
  deadCodeInjection: false,
  selfDefending: false,
  debugProtection: false,
  disableConsoleOutput: false, // console đã bị gỡ trước khi làm rối (DROP_CONSOLE), không cần cơ chế của obfuscator
};

// Bản build: gỡ console.* và debugger (gỡ hẳn lời gọi, CSP-an toàn, không chèn mã chạy thêm); bản dev giữ nguyên để gỡ lỗi.
// Vite 8 minify bằng Oxc (tuỳ chọn esbuild.drop cũ không còn tác dụng). Gỡ ở hai chỗ:
//  - chunk được làm rối: gỡ NGAY TRƯỚC khi làm rối (sau khi làm rối, console.log thành console[_0x..(..)], không nhận ra nữa)
//  - mọi chunk ở bước minify cuối (build.rollupOptions.output.minify): chunk vendor và bản build NO_OBFUSCATE
const DROP_CONSOLE = { dropConsole: true, dropDebugger: true };

function obfuscateGame() {
  return {
    name: 'obfuscate-game',
    apply: 'build',
    enforce: 'post', // chạy sau cùng, làm rối mã đã gộp + rút gọn
    async renderChunk(code, chunk) {
      if (process.env.NO_OBFUSCATE === '1') return null;
      // Bỏ qua theo TÊN FILE chunk: 'vendor' (Phaser + thư viện) và 'mon-svg' (chunk dữ liệu ảnh Pokémon).
      // Không xét chunk.modules: chunk mã chính có nhập danh sách tên ảnh (virtual:mon-svg-keys) nên sẽ bị bỏ nhầm.
      if (/vendor|mon-svg/.test(chunk.fileName)) return null;
      const stripped = await minify(chunk.fileName, code, { module: true, compress: DROP_CONSOLE, mangle: false });
      if (stripped.errors?.length) throw new Error(`Không gỡ được console trong ${chunk.fileName}: ${stripped.errors[0].message}`);
      const { default: Obfuscator } = await import('javascript-obfuscator');
      const out = Obfuscator.obfuscate(stripped.code, { ...OBFUSCATE_OPTS, inputFileName: chunk.fileName, sourceMap: false });
      return { code: out.getObfuscatedCode(), map: null };
    },
  };
}

// base './' để bản build chạy được ở bất kỳ đường dẫn nào (GitHub Pages, Netlify...)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [bakedTextures(), tiledMaps(), monSvgPack(), cspMeta(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL), obfuscateGame()],
  // Test (npm test): Vitest dùng chung cấu hình / plugin với game nên chạy được file .ts, Tiled, module ảo
  test: {
    include: ['tests/**/*.test.{js,ts}'],
    environment: 'node',
    testTimeout: 120000, // test SQL (PGlite) dựng cả cơ sở dữ liệu, chạy lâu
  },
  // Riêng Phaser đã ~1.2MB (cộng logic game ~1.8MB), không cần cảnh báo
  // assetsInlineLimit 0: luôn xuất ảnh thành file riêng
  build: {
    sourcemap: false, // không xuất source map: không lộ mã nguồn gốc kèm bản build
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: { main: 'index.html' },
      // Gom Phaser + thư viện vào chunk 'vendor' riêng (không làm rối, giữ tốc độ engine)
      output: {
        manualChunks: (id) => (id.includes('node_modules') ? 'vendor' : undefined),
        // Minify đầy đủ (như mặc định của Vite) + gỡ console / debugger (DROP_CONSOLE)
        minify: { compress: DROP_CONSOLE, mangle: true },
      },
    },
  },
}));
