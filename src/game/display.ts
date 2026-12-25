import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, MAX_WIDTH } from '../config.ts';
import { settings } from './settings.ts';

// API toàn màn hình có tiền tố webkit (Safari cũ), lib DOM của TypeScript không khai báo
declare global {
  interface Document {
    webkitFullscreenEnabled?: boolean;
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void>;
  }
  interface Element {
    webkitRequestFullscreen?: () => Promise<void>;
  }
}

/** Vòng lặp Phaser kèm trường nội bộ _limitRate (Phaser không khai báo kiểu) */
type FpsLoop = Phaser.Core.TimeStep & { _limitRate?: number };

// Hiển thị: độ phân giải, giới hạn khung hình / giây và toàn màn hình (Cài đặt → Đồ hoạ)

// Độ phân giải (Cài đặt → Đồ hoạ, danh sách xổ xuống):
//  'screen' (Theo màn hình, mặc định): game lấp kín cửa sổ trình duyệt / màn hình, không viền đen
//  'WxH': khung game đúng cỡ đó (tỉ lệ theo cỡ đó); cửa sổ nhỏ hơn thì thu nhỏ cho vừa, lớn hơn thì có viền đen
// Game luôn cao 720 (chữ, nút giữ đúng cỡ), rộng theo tỉ lệ: 4:3 -> 960 ... 21:9 -> 1680 (rộng hơn nữa thì có viền đen)
export const RESOLUTIONS = [
  'screen',
  '1280x720', '1366x768', '1600x900', '1920x1080', '2560x1440', '3840x2160', // 16:9
  '1280x800', '1440x900', '1680x1050', '1920x1200', // 16:10
  '2560x1080', '3440x1440', // 21:9
  '1024x768', // 4:3
];
const ASPECT_NAMES: Record<string, [number, number]> = { '16:9': [16, 9], '16:10': [16, 10], '21:9': [21, 9], '4:3': [4, 3] };

const parse = (res: string | null | undefined) => {
  const m = /^(\d+)x(\d+)$/.exec(res ?? '');
  return m ? { w: Number(m[1]), h: Number(m[2]) } : null;
};

// Nhãn trong danh sách, vd "1920 × 1080 (16:9)"
export function resolutionLabel(res: string) {
  const size = parse(res);
  if (!size) return 'Theo màn hình';
  const ratio = size.w / size.h;
  // Tỉ lệ gần đúng (3440x1440 là 2,39 vẫn gọi là 21:9 như cách người ta hay gọi)
  const name = Object.keys(ASPECT_NAMES).find((k) => Math.abs(ASPECT_NAMES[k][0] / ASPECT_NAMES[k][1] - ratio) < 0.08);
  return `${size.w} × ${size.h}${name ? `  ${name}` : ''}`;
}

const MIN_ASPECT = GAME_WIDTH / GAME_HEIGHT;
const MAX_ASPECT = MAX_WIDTH / GAME_HEIGHT;

// Cỡ game (toạ độ trong game) cho độ phân giải đang chọn
export function gameSizeFor(res: string = settings.resolution) {
  const size = parse(res);
  const aspect = size ? size.w / size.h : window.innerWidth / Math.max(1, window.innerHeight);
  const clamped = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect));
  // Rộng chẵn: khung thiết kế 960 nằm giữa đúng pixel
  return { width: Math.round((GAME_HEIGHT * clamped) / 2) * 2, height: GAME_HEIGHT };
}

// Áp độ phân giải: đổi cỡ game (Phaser báo sự kiện resize, các màn hình tự bố trí lại) và cỡ hiển thị tối đa
export function applyResolution(game: Phaser.Game | null | undefined, res: string = settings.resolution) {
  const scale = game?.scale;
  if (!scale?.displaySize) return;
  const size = parse(res);
  scale.displaySize.setMax(size?.w ?? Number.MAX_VALUE, size?.h ?? Number.MAX_VALUE);
  const { width, height } = gameSizeFor(res);
  if (scale.width !== width || scale.height !== height) scale.setGameSize(width, height);
  else scale.refresh();
}

// Theo màn hình: đổi cỡ cửa sổ, xoay điện thoại, bật / tắt toàn màn hình thì tính lại cỡ game (chờ cửa sổ thôi đổi cỡ)
export function watchResolution(game: Phaser.Game) {
  let timer: ReturnType<typeof setTimeout> | undefined; // chưa hẹn giờ (clearTimeout không nhận null)
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => applyResolution(game), 120);
  };
  window.addEventListener('resize', later);
  window.visualViewport?.addEventListener('resize', later);
  document.addEventListener('fullscreenchange', later);
}

export const FPS_STOPS = [30, 60, 0]; // 0 = theo tần số quét màn hình (không giới hạn)

// Đổi giới hạn FPS lúc game đang chạy. Phaser chỉ đọc giới hạn khi vòng lặp khởi động (TimeStep.wake), nên đặt lại các
// trường rồi cho vòng lặp ngủ / thức lại. Chừa 2ms dung sai: khung hình 60Hz dài 16,6ms lúc ngắn lúc dài, đặt đúng
// 1000/60 thì cứ vài khung lại bị bỏ (tụt xuống 30)
export function applyFpsLimit(game: Phaser.Game | null | undefined, fps: number = settings.fpsLimit) {
  const loop: FpsLoop | undefined = game?.loop;
  if (!loop) return;
  const limit = FPS_STOPS.includes(fps) ? fps : 0;
  loop.fpsLimit = limit;
  loop.hasFpsLimit = limit > 0;
  loop._limitRate = limit > 0 ? 1000 / limit - 2 : 0;
  if (loop.running) {
    loop.sleep();
    loop.wake(true);
  }
}

// Toàn màn hình cho cả trang (không chỉ canvas): ô nhập HTML (đăng nhập, giao dịch) vẫn hiện trên game.
// iPhone (Safari) không cho trang web toàn màn hình: available = false
const root = () => document.documentElement;
export const fullscreen = {
  get available() {
    return Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  },
  get active() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  },
  // Phải gọi trong lúc người chơi vừa bấm (trình duyệt chặn nếu không)
  async set(on: boolean) {
    if (!this.available || on === this.active) return;
    try {
      if (on) {
        const el = root();
        await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
        // Điện thoại: khoá màn hình nằm ngang khi toàn màn hình (máy không hỗ trợ thì thôi)
        await screen.orientation?.lock?.('landscape').catch(() => {});
      } else {
        await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
      }
    } catch {
      // trình duyệt từ chối (không phải do người chơi bấm, hoặc bị chặn): giữ nguyên
    }
  },
};

// Cỡ giao diện trên bản đồ (Cài đặt → Chung): cột đội hình, cột nút, thanh phím tắt, đồng hồ, khung nhiệm vụ, bảng Pokémon
// trong khu. Game luôn cao 720 rồi co giãn cho vừa màn hình: trên điện thoại nằm ngang (cao ~390 px) mọi thứ nhỏ đi một
// nửa, còn màn hình máy tính (cao 900 - 1080 px) thì mọi thứ phình to 1,25 - 1,5 lần.
// 0 = Tự động: màn hình thấp (điện thoại) thì phóng to phần giao diện này (tối đa 150%); màn hình máy tính thì thu lại
// cho giao diện hiện gọn như game PC: HUD_CSS cỡ điểm ảnh thật (chữ 15px hiện ~13px), không bị kéo giãn theo bản đồ
export const UI_SCALES = [0, 1, 1.15, 1.3, 1.5];
export const uiScaleLabel = (v: number) => (v ? `${Math.round(v * 100)}%` : 'Tự động');
// Giao diện cần chừng này px (sau khi chia hệ số) theo chiều ngang để thanh phím tắt và khung nhiệm vụ không chồng nhau
export const HUD_MIN_WIDTH = 820;
// Tự động trên màn hình rất cao (2K, 4K): không thu giao diện nhỏ hơn chừng này
const HUD_MIN_SCALE = 0.45;
// Tự động: giao diện trên bản đồ hiện bằng chừng này lần cỡ điểm ảnh thật (gọn như game PC)
const HUD_CSS = 0.85;
// Máy tính có phóng to màn hình (Windows 125% / 150%, màn hình Retina): tính cỡ theo điểm ảnh THẬT của màn hình (px CSS x
// devicePixelRatio) như game PC, không theo px CSS (nếu không, giao diện to thêm đúng bằng mức phóng to). Chữ vẫn không
// nhỏ hơn chừng này lần cỡ thiết kế tính theo px CSS (chữ 15px hiện ít nhất ~9px CSS). Game vẽ sắc nét theo điểm ảnh thật
// (game/hires.ts) nên chữ nhỏ vẫn rõ
const MIN_CSS = 0.6;
// Mật độ điểm ảnh dùng để tính cỡ giao diện. Máy cảm ứng (điện thoại, máy tính bảng): 1, giữ cỡ theo px CSS cho dễ đọc / dễ bấm
function uiPixelRatio() {
  if (typeof window === 'undefined' || window.matchMedia?.('(pointer: coarse)').matches) return 1;
  return Math.min(2, Math.max(1, window.devicePixelRatio || 1));
}

// Hệ số cỡ giao diện. gameWidth: bề ngang game • shownHeight: chiều cao game đang hiện trên màn hình (px CSS)
export function hudScaleFor(gameWidth: number, shownHeight: number, choice: number = settings.uiScale, dpr = uiPixelRatio()) {
  let s = UI_SCALES.includes(choice) && choice ? choice : 1;
  if (!choice) {
    const shown = shownHeight > 0 ? shownHeight / GAME_HEIGHT : 1;
    // Tự động: màn hình thấp thì chữ 15px của giao diện hiện ra ít nhất ~10px; màn hình cao thì giữ HUD_CSS cỡ điểm ảnh
    // thật (thu lại HUD_CSS / shown, nhỏ nhất HUD_MIN_SCALE). Hai nhánh gặp nhau ở shown = HUD_CSS (hệ số 1) nên đổi cỡ
    // cửa sổ không nhảy cỡ. Làm tròn 1/20 cho đỡ tạo lại giao diện liên tục khi kéo cửa sổ
    let want = shown < HUD_CSS ? Math.max(1, 0.7 / shown) : HUD_CSS / shown;
    // Màn hình có phóng to: theo điểm ảnh thật (xem MIN_CSS)
    if (dpr > 1) want = Math.min(want, Math.max(HUD_CSS / (shown * dpr), MIN_CSS / shown));
    s = Math.min(1.5, Math.max(HUD_MIN_SCALE, Math.round(want * 20) / 20));
    return Math.min(s, Math.max(1, gameWidth / HUD_MIN_WIDTH));
  }
  return Math.max(1, Math.min(s, gameWidth / HUD_MIN_WIDTH));
}

// Hệ số thu nhỏ cửa sổ nổi trên bản đồ (túi đồ, Pokédex, hộp PC, thẻ HLV, chi tiết Pokémon; ui/Windows.ts): màn hình cao
// hơn 720 thì thu lại cho cửa sổ hiện đúng cỡ điểm ảnh thật như game PC (không phình theo bản đồ); thấp hơn thì giữ
// nguyên (không phóng to quá khung 960 x 720). Làm tròn 1/20
// Màn hình có phóng to (Windows 125%, Retina): theo điểm ảnh thật như hudScaleFor (xem MIN_CSS)
export function windowScaleFor(shownHeight: number, dpr = uiPixelRatio()) {
  const shown = shownHeight > 0 ? shownHeight / GAME_HEIGHT : 1;
  let want = 1 / shown;
  if (dpr > 1) want = Math.min(want, Math.max(1 / (shown * dpr), MIN_CSS / shown));
  return Math.min(1, Math.max(HUD_MIN_SCALE, Math.round(want * 20) / 20));
}
