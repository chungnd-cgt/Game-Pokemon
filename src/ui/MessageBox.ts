import type Phaser from 'phaser';
import { COLORS, drawPanel, textStyle } from './helpers.ts';
import { isCancel, isConfirm } from './input.ts';
import type { InputRouter } from './input.ts';
import { fillKeyNames } from '../game/keybinds.ts';

const CHAR_DELAY = 18;

/** Tuỳ chọn khung hộp thoại */
export interface MessageBoxOptions {
  radius?: number;
  shadow?: boolean;
}

/** Tuỳ chọn khi hiện câu: auto (ms) tự đi tiếp */
export interface ShowOptions {
  auto?: number;
}

// Hộp thoại chữ chạy. show() chờ người chơi bấm phím xác nhận / quay lại hoặc bấm chuột mới đi tiếp (hoặc tự đi tiếp: opts.auto).
export class MessageBox {
  declare scene: Phaser.Scene;
  declare router: InputRouter;
  declare container: Phaser.GameObjects.Container;
  declare text: Phaser.GameObjects.Text;
  declare arrow: Phaser.GameObjects.Text;
  declare wideWrap: number;
  declare textRoom: number;
  declare maxLines?: number;
  declare timer?: Phaser.Time.TimerEvent | null;
  declare autoTimer?: Phaser.Time.TimerEvent | null;

  // opts.radius: bo góc khung; opts.shadow: false thì không đổ bóng (vd nằm sát đáy khung trận đấu)
  constructor(scene: Phaser.Scene, router: InputRouter, x: number, y: number, w: number, h: number, opts: MessageBoxOptions = {}) {
    this.scene = scene;
    this.router = router;
    this.container = scene.add.container(0, 0).setDepth(10);
    this.container.add(drawPanel(scene, x, y, w, h, opts.radius ?? 20, false, opts.shadow ?? true));
    this.text = scene.add
      .text(x + 36, y + 30, '', textStyle(30, COLORS.text, { lineSpacing: 10 }))
      .setShadow(2, 2, COLORS.textShadow, 0);
    this.arrow = scene.add.text(x + w - 50, y + h - 52, '▼', textStyle(22, '#e04848')).setVisible(false);
    this.container.add([this.text, this.arrow]);
    this.wideWrap = w - 96;
    // Chiều cao dành cho chữ (từ dòng đầu tới sát viền dưới): câu dài hơn số dòng vừa khung thì chia thành nhiều trang
    this.textRoom = h - 34;
    scene.tweens.add({ targets: this.arrow, y: this.arrow.y + 6, duration: 400, yoyo: true, repeat: -1 });
  }

  // Số dòng vừa khung, đo một lần bằng chính kiểu chữ của hộp thoại (gọi khi đã nạp font)
  linesPerPage(): number {
    if (!this.maxLines) {
      const t = this.text;
      t.setText('Ág');
      const one = t.height;
      t.setText('Ág\nÁg');
      const pitch = t.height - one;
      t.setText('');
      this.maxLines = Math.max(1, 1 + Math.floor((this.textRoom - one) / pitch));
    }
    return this.maxLines;
  }

  // Chia câu thành các trang vừa khung (giữ nguyên chỗ xuống dòng như khi hiện cả câu)
  pages(text: string): string[] {
    const per = this.linesPerPage();
    this.text.setWordWrapWidth(this.wideWrap);
    const lines = this.text.getWrappedText(text).map((l) => l.trimEnd());
    if (lines.length <= per) return [text];
    const out: string[] = [];
    for (let i = 0; i < lines.length; i += per) out.push(lines.slice(i, i + per).join('\n'));
    return out;
  }

  // Hiện chữ ngay, không chờ (dùng khi đang mở menu bên cạnh)
  setText(text: string, narrow = false): void {
    this.stopTyping();
    this.text.setWordWrapWidth(narrow ? 470 : this.wideWrap);
    this.text.setText(fillKeyNames(text));
    this.arrow.setVisible(false);
  }

  // Hiện câu (chữ chạy), câu dài thì lần lượt từng trang; xong khi người chơi bấm qua trang cuối
  // Lời nhắc phím dạng {key:dex} đổi thành tên phím người chơi đang dùng (game/keybinds.ts)
  // opts.auto (ms): chạy hết chữ thì tự đi tiếp sau chừng này, không cần bấm (bấm thì đi tiếp ngay)
  async show(text: string, opts: ShowOptions = {}): Promise<void> {
    for (const page of this.pages(fillKeyNames(text))) await this.showPage(page, opts.auto);
  }

  showPage(text: string, auto = 0): Promise<void> {
    this.stopTyping();
    this.text.setWordWrapWidth(this.wideWrap);
    this.text.setText('');
    this.arrow.setVisible(false);

    return new Promise((resolve) => {
      let shown = 0;
      const finishTyping = () => {
        this.stopTyping();
        this.text.setText(text);
        this.arrow.setVisible(!auto);
        if (auto) this.autoTimer = this.scene.time.delayedCall(auto, advance);
      };
      this.timer = this.scene.time.addEvent({
        delay: CHAR_DELAY,
        repeat: text.length - 1,
        callback: () => {
          shown++;
          this.text.setText(text.slice(0, shown));
          if (shown >= text.length) finishTyping();
        },
      });

      // Bấm lần đầu khi chữ đang chạy: hiện hết chữ. Bấm lần nữa: đi tiếp.
      const advance = () => {
        if (this.timer) return finishTyping();
        this.autoTimer?.remove();
        this.autoTimer = null;
        this.arrow.setVisible(false);
        this.router.clear();
        resolve();
      };
      this.router.set((e) => (isConfirm(e) || isCancel(e)) && advance(), advance);
    });
  }

  stopTyping(): void {
    this.timer?.remove();
    this.timer = null;
  }
}
