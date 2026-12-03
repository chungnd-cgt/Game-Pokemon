import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import Phaser from 'phaser';
import { applyFpsLimit, applyResolution, gameSizeFor, watchResolution } from './game/display.ts';
import { initialTextResolution, installHiRes, setTextResolution } from './game/hires.ts';
import { state } from './game/state.ts';
import { installErrorLog } from './online/errorLog.ts';
import BattleScene from './scenes/BattleScene.ts';
import BootScene from './scenes/BootScene.ts';
import MartScene from './scenes/MartScene.ts';
import RegionMapScene from './scenes/RegionMapScene.ts';
import TitleScene from './scenes/TitleScene.ts';
import WorldScene from './scenes/WorldScene.ts';
import './cheats/chung.ts'; // cheat tên "Chung" (gỡ: xoá dòng này + file src/cheats/chung.ts)

declare global {
  interface Window {
    /** Chỉ khi chạy dev: đối tượng game để debug trong Console */
    __game?: Phaser.Game;
  }
}

// Khởi động game Phaser (gọi từ main.js)
export async function startGame(): Promise<Phaser.Game> {
  // Chờ font tải xong để chữ trong game không bị vẽ bằng font dự phòng
  await Promise.all([
    document.fonts.load('700 20px Nunito', 'Tiếng Việt'),
    document.fonts.load('800 20px Nunito', 'Tiếng Việt'),
  ]).catch(() => {});

  // Cỡ game theo độ phân giải đang chọn (Theo màn hình: theo tỉ lệ cửa sổ) ngay từ đầu, các màn hình dựng đúng cỡ luôn
  const { width, height } = gameSizeFor();
  // Chữ vẽ đủ nét cho màn hình đang dùng (game/hires.ts)
  setTextResolution(initialTextResolution());
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width,
    height,
    backgroundColor: '#000000',
    // Dòng giới thiệu "Phaser v3.x" trong Console: chỉ khi chạy dev (bản build không ghi gì ra Console, xem vite.config.js)
    banner: import.meta.env.DEV,
    // Chuột phải = huỷ / đóng menu (Menu, bản đồ vùng): không hiện menu chuột phải của trình duyệt
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, TitleScene, WorldScene, BattleScene, MartScene, RegionMapScene],
  });

  // Lỗi JavaScript của người chơi gửi lên Supabase (supabase/errors.sql), kèm cảnh / bản đồ đang chơi
  installErrorLog(() => ({
    scenes: game.scene.getScenes(true).map((s) => s.scene.key).join(','),
    map: game.scene.getScene<WorldScene>('World')?.map?.id ?? null,
    game: game.scale.width + 'x' + game.scale.height,
  }));

  // Giới hạn FPS và độ phân giải đã chọn trong Cài đặt → Đồ hoạ
  game.events.once(Phaser.Core.Events.READY, () => {
    applyFpsLimit(game);
    applyResolution(game);
    watchResolution(game);
    installHiRes(game);
  });

  // Đếm thời gian chơi theo đồng hồ thật (cả lúc đánh trận, mua sắm), trừ lúc ở màn hình chính
  let lastTick = performance.now();
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const now = performance.now();
    const seconds = Math.min(1, (now - lastTick) / 1000);
    lastTick = now;
    if (!game.scene.isActive('Title') && !game.scene.isActive('Boot')) state.playTime += seconds;
  });

  // Chỉ để debug khi chạy dev
  if (import.meta.env.DEV) window.__game = game;
  return game;
}
