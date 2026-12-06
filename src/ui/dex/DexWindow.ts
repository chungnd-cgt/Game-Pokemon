import Phaser from 'phaser';
import { DEX, type DexEntry } from '../../data/pokedex.ts';
import { dexStatus, state } from '../../game/state.ts';
import { DexDetail } from './DexDetail.ts';
import { DexGrid, GRID_COLS, GRID_H, GRID_ROWS } from './DexGrid.ts';
import { filterDex } from './dexData.ts';
import { closeButton, fixToCamera, textStyle, uiX } from '../helpers.ts';
import { directionOf, isCancel, isConfirm, isTyping } from '../input.ts';
import { FloatWindow, type WindowManager } from '../Windows.ts';
import { DEX_COLORS as C, DEX_TEXT as T } from './theme.ts';

// Pokédex dạng cửa sổ nổi trên bản đồ (ui/Windows.ts): khung xanh đậm hơi trong suốt (thấy mờ bản đồ phía sau), kéo dải
// trên cùng để dời, mở song song với túi đồ / thẻ HLV...; nút / phím Pokédex bấm lần nữa thì đóng (WorldScene.openPokedex).
// Cột trái: "Ẩn chưa gặp", lưới Pokémon (cuộn), ô tìm kiếm, số đã bắt / đã gặp / đã tiến hoá, góc đỏ "Pokédex". Đường xanh
// ngọc chia đôi. Bên phải là thông tin loài đang chọn (ui/dex/DexDetail.ts), góc phải trên có nút đóng trên nền đỏ.
// Đóng: bốn mép thu vào giữa thành một hộp Pokédex vuông rồi sập nắp, biến mất (collapse). Mở: chạy ngược hiệu ứng đóng
// (expand): hộp Pokédex hiện ra, bật nắp rồi giãn ra thành cửa sổ.
// Chưa gặp: bóng đen, không có thông tin.
// Các phần lưới / chi tiết (DexGrid, DexDetail) dựng bằng scene thường: windowScene() gom mọi thứ chúng tạo vào cửa sổ,
// hình mặt nạ của vùng cuộn (make.graphics) ghim theo màn hình và đi theo cửa sổ khi kéo

const WIN = { x: 130, y: 100, w: 700, h: 500 };
const DRAG_H = 30; // dải trên cùng kéo được
const LEFT = { x: WIN.x + 14, y: WIN.y + 14, w: 214, h: WIN.h - 28 };
const DIVIDER_X = LEFT.x + LEFT.w + 8;
const RIGHT = { x: DIVIDER_X + 14, y: WIN.y + 12, w: WIN.x + WIN.w - 14 - (DIVIDER_X + 14), h: WIN.h - 24 };
const GRID_Y = LEFT.y + 26;
const SEARCH = { x: LEFT.x, y: GRID_Y + GRID_H + 8, w: LEFT.w, h: 26 };
const COUNTS_Y = SEARCH.y + SEARCH.h + 12; // 3 dòng số đếm dưới ô tìm kiếm
const CORNER = { w: 92, h: 34 }; // góc đỏ "Pokédex" dưới trái
const FLIP_STEP = 34; // ms: bước thời gian tối đa mỗi khung hình của hiệu ứng mở / đóng (animate)
const MORPH_MS = 1000; // thời gian hiệu ứng đóng (thu về hộp Pokédex) và mở (chạy ngược)
const QUERY_MAX = 12;
const PAGE = GRID_COLS * GRID_ROWS;

const lerpByte = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);

// Tuỳ chọn "Ẩn chưa gặp" giữ nguyên giữa các lần mở trong một lần chơi
let hideUnseen = false;

// Scene "bọc": mọi đối tượng tạo bằng add.* tự vào root của cửa sổ (thành phần nào tự gom vào container riêng thì Phaser
// chuyển sang container đó); graphics tạo bằng make.* (hình mặt nạ) ghi vào masks
// (Proxy đọc thuộc tính theo tên bất kỳ: xem đối tượng như bảng tên -> giá trị)
type AnyProps = Record<PropertyKey, unknown>;
/** Đối tượng add.* tạo ra (có setScrollFactor: đối tượng hiển thị) */
type Made = Phaser.GameObjects.GameObject & { setScrollFactor?: unknown };

function windowScene(scene: Phaser.Scene, root: Phaser.GameObjects.Container, masks: Phaser.GameObjects.Graphics[]) {
  const add = new Proxy(scene.add, {
    get(target, key) {
      const f = (target as unknown as AnyProps)[key];
      if (typeof f !== 'function') return f;
      return (...args: unknown[]) => {
        const o: Made | null = f.apply(target, args);
        if (o && o !== root && o.setScrollFactor && !o.parentContainer) root.add(o);
        return o;
      };
    },
  });
  const make = new Proxy(scene.make, {
    get(target, key) {
      const f = (target as unknown as AnyProps)[key];
      if (typeof f !== 'function') return f;
      return (...args: unknown[]) => {
        const o: Phaser.GameObjects.Graphics = f.apply(target, args); // chỉ cất khi key là 'graphics'
        if (key === 'graphics') masks.push(o);
        return o;
      };
    },
  });
  return new Proxy(scene, {
    get(target, key) {
      if (key === 'add') return add;
      if (key === 'make') return make;
      const v = (target as unknown as AnyProps)[key];
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}

export class DexWindow {
  declare manager: WindowManager;
  declare scene: Phaser.Scene;
  declare query: string;
  declare searching: boolean;
  declare win: FloatWindow;
  declare grid: DexGrid;
  declare detail: DexDetail;
  declare masks: Phaser.GameObjects.Graphics[];
  declare list: DexEntry[];
  declare selectedId: number;
  /** Vị trí loài đang chọn trong list (-1: danh sách rỗng) */
  declare index: number;
  declare onWheel: (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[], dx: number, dy: number) => void;
  declare onDown: (p: Phaser.Input.Pointer) => void;
  declare onMove: (p: Phaser.Input.Pointer) => void;
  declare caret: Phaser.Time.TimerEvent;
  declare caretOn: boolean;
  /** Đang chạy hiệu ứng đóng (chưa đóng: undefined) */
  declare closing?: boolean;
  /** Dừng hiệu ứng đang chạy (animate) */
  declare flipStop?: (() => void) | null;
  /** Đang mở dở (expand) mà đóng: bỏ lớp hiệu ứng cũ, trả độ mờ nội dung về như trước */
  declare morphReset?: (() => void) | null;
  declare check: Phaser.GameObjects.Graphics;
  declare searchBg: Phaser.GameObjects.Graphics;
  declare searchText: Phaser.GameObjects.Text;
  declare searchHint: Phaser.GameObjects.Text;
  declare searchClear: Phaser.GameObjects.Text;
  declare emptyText: Phaser.GameObjects.Text;

  // focusId: số Pokédex mở sẵn (vd bấm Pokémon ở bảng khu vực) hoặc null
  constructor(manager: WindowManager, focusId: number | null = null) {
    this.manager = manager;
    this.scene = manager.scene;
    this.query = '';
    this.searching = false;
    this.win = new FloatWindow(manager, {
      id: 'dex', rect: { ...WIN }, dragRect: { x: WIN.x, y: WIN.y, w: WIN.w - 60, h: DRAG_H },
      onKey: (e: KeyboardEvent) => this.handleKey(e), onClose: () => this.cleanup(),
    });
    // Đang gõ ô tìm kiếm: bản đồ bỏ qua phím tắt (chữ / số dành cho ô tìm)
    Object.defineProperty(this.win, 'typing', { get: () => this.searching });
    const masks: Phaser.GameObjects.Graphics[] = [];
    const ws = windowScene(this.scene, this.win.root, masks);
    this.drawWindow(ws);
    // Mở từ bảng khu vực vào loài chưa gặp: bỏ lọc để thấy được ô đó
    if (focusId && hideUnseen && dexStatus(focusId) === 'unknown') hideUnseen = false;
    this.grid = new DexGrid(ws, LEFT.x, GRID_Y, (i) => this.select(i));
    this.grid.toLocal = (p) => this.win.local(p);
    this.detail = new DexDetail(ws, RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h);
    this.createToolbar(ws);
    this.createSearch(ws);
    // Hình mặt nạ vùng cuộn: ghim theo màn hình, đi theo cửa sổ
    for (const m of masks) {
      m.setScrollFactor(0).setPosition(this.win.root.x, this.win.root.y).setScale(this.win.scale);
      this.win.followers.push(m);
    }
    this.masks = masks;
    this.list = [];
    this.selectedId = focusId ?? DEX.find((p) => dexStatus(p.id) !== 'unknown')?.id ?? DEX[0].id;
    this.applyFilter(true);
    this.onWheel = (p, _over, _dx, dy) => this.handleWheel(p, dy);
    this.onDown = (p) => this.handlePointer(p);
    // Rê chuột trên "Nơi xuất hiện": tên nơi bị cắt thì hiện tên đầy đủ
    this.onMove = (p) => {
      if (this.manager.router.active || !this.over(p)) return this.detail.areaHover(-1, -1);
      const { x, y } = this.win.local(p);
      return this.detail.areaHover(x, y);
    };
    this.scene.input.on('wheel', this.onWheel);
    this.scene.input.on('pointerdown', this.onDown);
    this.scene.input.on('pointermove', this.onMove);
    this.caret = this.scene.time.addEvent({ delay: 500, loop: true, callback: () => this.drawSearch(!this.caretOn) });
    // Đóng (✕, phím, nút Pokédex, đóng hết): thu về giữa thành hộp Pokédex rồi mới đóng thật
    const close = this.win.close.bind(this.win);
    this.win.close = () => {
      if (this.closing) return;
      this.closing = true;
      this.collapse(close);
    };
    manager.open(this.win);
    this.expand();
  }

  // Chạy hiệu ứng theo từng khung hình với bước thời gian tối đa FLIP_STEP ms: khung hình ngay sau lúc dựng Pokédex rất dài
  // (dựng cả trăm đối tượng), tween thường sẽ nhảy thẳng tới cuối nên không thấy hiệu ứng. apply(t) vẽ theo tiến độ 0..1
  animate(duration: number, apply: (t: number) => void, done?: () => void) {
    const { scene } = this;
    this.flipStop?.();
    let t = 0;
    const stop = () => {
      scene.events.off('update', step);
      scene.events.off('shutdown', stop);
      this.flipStop = null;
    };
    const step = (_time: number, delta: number) => {
      t = Math.min(1, t + Math.min(delta, FLIP_STEP) / duration);
      apply(t);
      if (t < 1) return;
      stop();
      done?.();
    };
    apply(0);
    this.flipStop = stop;
    scene.events.on('update', step);
    scene.events.once('shutdown', stop);
  }

  // Mở: đúng hiệu ứng đóng chạy ngược (collapse): hộp Pokédex vuông đỏ hiện ra giữa chỗ cửa sổ, nảy nhẹ như bật nắp, rồi
  // bốn mép giãn ra thành cả cửa sổ (đỏ chuyển dần sang xanh đậm), nội dung hiện dần lúc cuối
  expand() {
    this.morph(true, () => {
      this.detail.areaList.setVisible(true);
      this.detail.drawTabs();
    });
  }

  // Đóng: bốn mép cửa sổ cùng thu vào (trên xuống, dưới lên, trái sang, phải sang) gom về chính giữa, khung đổi dần sang
  // màu đỏ thành một hộp Pokédex vuông (ống kính xanh, ba đèn, bản lề), hộp nảy nhẹ như sập nắp rồi thu nhỏ biến mất.
  collapse(done: () => void) {
    this.morph(false, done);
  }

  // Hiệu ứng mở / đóng (opening: chạy ngược từ cuối về đầu). Nội dung bên trong mờ đi ngay lúc đầu (mở: hiện lại lúc cuối);
  // lớp vẽ hiệu ứng (fx) nằm trên cùng trong root, mở xong thì bỏ. Hai hộp cuộn (mặt nạ ghim theo màn hình) ẩn trong lúc chạy
  morph(opening: boolean, done: () => void) {
    const root = this.win.root;
    this.flipStop?.();
    this.morphReset?.();
    root.setScale(this.win.scale).setAlpha(1);
    this.win.place();
    for (const l of [this.detail.moveList, this.detail.areaList]) l.setVisible(false);
    // (đối tượng có setAlpha thì làm mờ: đồ hoạ, chữ, hình...; giữ độ mờ riêng của từng thứ)
    const content = root.list.slice() as (Phaser.GameObjects.GameObject & { alpha?: number; setAlpha?: (value: number) => unknown })[];
    const alpha0 = content.map((o) => o.alpha ?? 1);
    const fx = this.win.add(this.scene.add.graphics());
    const reset = () => {
      fx.destroy();
      content.forEach((o, i) => o.setAlpha?.(alpha0[i]));
      this.morphReset = null;
    };
    if (opening) this.morphReset = reset;
    const { x, y, w, h } = WIN;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const BOX = 96; // cạnh hộp Pokédex lúc gom xong
    const FADE = 0.16; // tiến độ: nội dung mờ hẳn
    const SHUT = 0.6; // tiến độ: gom xong thành hộp
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
    const mix = (a: number, b: number, k: number) => {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.IntegerToColor(a), Phaser.Display.Color.IntegerToColor(b), 100, Math.round(k * 100));
      return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    };
    const frame = (t: number) => {
      fx.clear();
      // Nội dung mờ dần, khung phủ hiện dần thay vào
      const f = Math.min(1, t / FADE);
      content.forEach((o, i) => o.setAlpha?.(alpha0[i] * (1 - f)));
      if (t < SHUT) {
        // Bốn mép thu vào: khung co từ cả cửa sổ về hộp vuông ở giữa, màu xanh đậm chuyển sang đỏ
        const k = Phaser.Math.Easing.Cubic.InOut(Math.max(0, t - FADE * 0.5) / (SHUT - FADE * 0.5));
        const bw = lerp(w, BOX, k);
        const bh = lerp(h, BOX, k);
        const r = lerp(14, 16, k);
        fx.fillStyle(0x000000, 0.25 * f);
        fx.fillRoundedRect(cx - bw / 2 + 4, cy - bh / 2 + 6, bw, bh, r);
        fx.fillStyle(mix(C.bg, C.red, k), lerp(C.bgAlpha, 1, k) * f);
        fx.fillRoundedRect(cx - bw / 2, cy - bh / 2, bw, bh, r);
        fx.lineStyle(lerp(2, 3, k), mix(C.edge, 0x6a1014, k), f);
        fx.strokeRoundedRect(cx - bw / 2 + 1, cy - bh / 2 + 1, bw - 2, bh - 2, r);
        // Vệt sáng chạy theo bốn mép đang thu vào
        fx.lineStyle(2, C.accent, (1 - k) * 0.8 * f);
        fx.strokeRoundedRect(cx - bw / 2 + 5, cy - bh / 2 + 5, bw - 10, bh - 10, Math.max(2, r - 4));
        // gần gom xong: chi tiết hộp Pokédex hiện dần
        if (k > 0.7) this.drawDexBox(fx, cx, cy, bw, bh, 0, (k - 0.7) / 0.3);
        return;
      }
      // Hộp Pokédex: sập nắp (nảy dẹt rồi bật lại), sau đó thu nhỏ biến mất
      const u = (t - SHUT) / (1 - SHUT);
      let sx = 1;
      let sy = 1;
      if (u < 0.35) {
        const b = Math.sin((u / 0.35) * Math.PI);
        sx = 1 + 0.12 * b;
        sy = 1 - 0.14 * b;
      } else {
        const v = Phaser.Math.Easing.Back.In((u - 0.35) / 0.65);
        sx = sy = Math.max(0, 1 - v);
      }
      fx.setAlpha(u < 0.35 ? 1 : Math.max(0, 1 - ((u - 0.35) / 0.65) ** 2));
      this.drawDexBox(fx, cx, cy, BOX * sx, BOX * sy, u < 0.35 ? Math.sin((u / 0.35) * Math.PI) : 0);
    };
    if (!opening) {
      this.animate(MORPH_MS, frame, done);
      return;
    }
    this.animate(MORPH_MS, (t) => frame(1 - t), () => {
      reset();
      done();
    });
  }

  // Hộp Pokédex vuông đỏ (lúc đóng cửa sổ): ống kính xanh to góc trên trái, ba đèn đỏ / vàng / xanh, đường bản lề ngang,
  // màn hình nhỏ phía dưới. flash 0..1: đèn ống kính loé lên lúc sập nắp
  drawDexBox(g: Phaser.GameObjects.Graphics, cx: number, cy: number, bw: number, bh: number, flash: number, a = 1) {
    if (bw < 1 || bh < 1) return;
    const x = cx - bw / 2;
    const y = cy - bh / 2;
    const sx = bw / 96;
    const sy = bh / 96;
    g.fillStyle(0x000000, 0.3 * a);
    g.fillRoundedRect(x + 3 * sx, y + 5 * sy, bw, bh, 16 * Math.min(sx, sy));
    g.fillStyle(C.red, a);
    g.fillRoundedRect(x, y, bw, bh, 16 * Math.min(sx, sy));
    g.fillStyle(C.redLight, a);
    g.fillRoundedRect(x + 4 * sx, y + 4 * sy, bw - 8 * sx, 30 * sy, { tl: 12 * Math.min(sx, sy), tr: 12 * Math.min(sx, sy), bl: 0, br: 0 });
    g.lineStyle(3, 0x6a1014, a);
    g.strokeRoundedRect(x + 1, y + 1, bw - 2, bh - 2, 16 * Math.min(sx, sy));
    // bản lề
    g.fillStyle(0x6a1014, a);
    g.fillRect(x + 3 * sx, y + 38 * sy, bw - 6 * sx, 4 * sy);
    // ống kính
    g.fillStyle(0xffffff, a);
    g.fillEllipse(x + 22 * sx, y + 20 * sy, 30 * sx, 30 * sy);
    g.fillStyle(Phaser.Display.Color.GetColor(lerpByte(0x38, 0xb8, flash), lerpByte(0x98, 0xf0, flash), 0xf0), a);
    g.fillEllipse(x + 22 * sx, y + 20 * sy, 22 * sx, 22 * sy);
    g.fillStyle(0xd8f4ff, a);
    g.fillEllipse(x + 18 * sx, y + 16 * sy, 7 * sx, 7 * sy);
    // ba đèn
    [[0xf04848, 46], [0xf8d040, 58], [0x58d068, 70]].forEach(([c, lx]) => {
      g.fillStyle(c, a);
      g.fillEllipse(x + lx * sx, y + 12 * sy, 8 * sx, 8 * sy);
    });
    // màn hình nhỏ + nút
    g.fillStyle(0x6a1014, a);
    g.fillRoundedRect(x + 14 * sx, y + 52 * sy, 46 * sx, 30 * sy, 4 * Math.min(sx, sy));
    g.fillStyle(0xdff4ff, a);
    g.fillRoundedRect(x + 17 * sx, y + 55 * sy, 40 * sx, 24 * sy, 3 * Math.min(sx, sy));
    g.fillStyle(0x2a2a32, a);
    g.fillEllipse(x + 74 * sx, y + 60 * sy, 10 * sx, 10 * sy);
    g.fillRect(x + 66 * sx, y + 72 * sy, 16 * sx, 4 * sy);
  }

  cleanup() {
    this.scene.input.off('wheel', this.onWheel);
    this.scene.input.off('pointerdown', this.onDown);
    this.scene.input.off('pointermove', this.onMove);
    this.caret?.remove();
    for (const m of this.masks) m.destroy();
  }

  // Mở sẵn loài focusId (cửa sổ đang mở mà bấm Pokémon khác ở bảng khu vực)
  focus(focusId: number) {
    if (focusId && hideUnseen && dexStatus(focusId) === 'unknown') {
      hideUnseen = false;
      this.drawCheck();
    }
    this.selectedId = focusId;
    this.applyFilter(true);
  }

  drawWindow(ws: Phaser.Scene) {
    const g = ws.add.graphics();
    const { x, y, w, h } = WIN;
    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(x + 4, y + 6, w, h, 14);
    g.fillStyle(C.bg, C.bgAlpha);
    g.fillRoundedRect(x, y, w, h, 14);
    g.lineStyle(2, C.edge, 0.9);
    g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 13);
    // Đường chia đôi xanh ngọc
    g.fillStyle(C.accent, 0.85);
    g.fillRect(DIVIDER_X - 1, y + 12, 2, h - 24);
    // Góc đỏ phải trên (nền nút đóng) và dưới trái (chữ Pokédex)
    const xr = x + w;
    const yb = y + h;
    g.fillStyle(C.red);
    g.fillRoundedRect(xr - 64, y, 64, 42, { tl: 0, tr: 14, bl: 22, br: 0 });
    g.fillRoundedRect(x, yb - CORNER.h, CORNER.w, CORNER.h, { tl: 0, tr: 22, bl: 14, br: 0 });
    g.fillStyle(C.redLight);
    g.fillRoundedRect(xr - 60, y + 3, 57, 18, { tl: 0, tr: 11, bl: 9, br: 0 });
    ws.add.text(x + CORNER.w / 2 - 4, yb - CORNER.h / 2, 'Pokédex', textStyle(15, '#ffffff', { fontStyle: 'bold', stroke: '#6a1014', strokeThickness: 3 }))
      .setOrigin(0.5);
    closeButton(ws, xr - 24, y + 20, () => this.win.close(), 24);
  }

  createToolbar(ws: Phaser.Scene) {
    const y = LEFT.y + 8;
    this.check = ws.add.graphics();
    const label = ws.add.text(LEFT.x + 22, y, 'Ẩn chưa gặp', textStyle(13, T.main, { fontStyle: 'bold' })).setOrigin(0, 0.5);
    const hit = ws.add.zone(LEFT.x - 2, y - 11, label.x + label.width - LEFT.x + 4, 22).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => this.toggleHide());
    // Số đã bắt / đã gặp / đã tiến hoá (số lần Pokémon của mình tiến hoá): dưới ô tìm kiếm
    ([['Đã bắt', state.dex.caught.size], ['Đã gặp', state.dex.seen.size], ['Đã tiến hoá', state.evolved ?? 0]] as const).forEach(([k, v], i) => {
      const ry = COUNTS_Y + i * 16;
      ws.add.text(LEFT.x + 4, ry, k, textStyle(11, T.muted, { fontStyle: 'bold' })).setOrigin(0, 0.5);
      ws.add.text(LEFT.x + LEFT.w - 4, ry, String(v), textStyle(11, T.main, { fontStyle: 'bold' })).setOrigin(1, 0.5);
    });
    this.drawCheck();
  }

  drawCheck() {
    const g = this.check;
    const x = LEFT.x + 1;
    const y = LEFT.y + 1;
    g.clear();
    g.fillStyle(hideUnseen ? C.accent : C.panel, hideUnseen ? 1 : C.panelAlpha);
    g.fillRoundedRect(x, y, 14, 14, 3);
    g.lineStyle(1.5, hideUnseen ? 0x2a88c0 : C.accent);
    g.strokeRoundedRect(x, y, 14, 14, 3);
    if (hideUnseen) {
      g.lineStyle(2.5, 0xffffff);
      g.beginPath();
      g.moveTo(x + 3, y + 7);
      g.lineTo(x + 6, y + 10);
      g.lineTo(x + 11, y + 4);
      g.strokePath();
    }
  }

  createSearch(ws: Phaser.Scene) {
    const { x, y, w, h } = SEARCH;
    this.searchBg = ws.add.graphics();
    this.searchText = ws.add.text(x + 28, y + h / 2, '', textStyle(13, T.main, { fontStyle: 'bold' })).setOrigin(0, 0.5);
    this.searchHint = ws.add.text(x + 28, y + h / 2, 'Tên hoặc số', textStyle(12, T.muted)).setOrigin(0, 0.5);
    this.searchClear = ws.add.text(x + w - 12, y + h / 2, '✕', textStyle(13, T.muted, { fontStyle: 'bold' })).setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.searchClear.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData | undefined) => {
      e?.stopPropagation();
      this.setQuery('');
    });
    this.emptyText = ws.add.text(LEFT.x + LEFT.w / 2, LEFT.y + 200, 'Không tìm thấy Pokémon nào.', textStyle(13, T.muted, { fontStyle: 'bold' }))
      .setOrigin(0.5).setVisible(false);
    this.drawSearch(true);
  }

  drawSearch(caretOn = true) {
    const { x, y, w, h } = SEARCH;
    this.caretOn = caretOn;
    const g = this.searchBg;
    if (!g?.active) return;
    g.clear();
    g.fillStyle(C.panel, this.searching ? 0.9 : C.panelAlpha);
    g.fillRoundedRect(x, y, w, h, h / 2);
    g.lineStyle(1.5, this.searching ? 0x8ad8ff : C.accent);
    g.strokeRoundedRect(x, y, w, h, h / 2);
    g.lineStyle(2, C.accent);
    g.strokeCircle(x + 13, y + h / 2 - 1, 5);
    g.lineBetween(x + 16.5, y + h / 2 + 2.5, x + 20, y + h / 2 + 6);
    this.searchText.setText(this.query);
    this.searchHint.setVisible(!this.query && !this.searching);
    this.searchClear.setVisible(Boolean(this.query));
    if (this.searching && caretOn) {
      const cx = this.searchText.x + this.searchText.width + 2;
      g.lineStyle(2, 0xeef3fb);
      g.lineBetween(cx, y + 7, cx, y + h - 7);
    }
  }

  // Lọc lại danh sách, giữ loài đang chọn nếu còn trong danh sách
  applyFilter(center = false) {
    this.list = filterDex(DEX, { hideUnseen, query: this.query }, dexStatus);
    this.grid.setList(this.list);
    let i = this.list.findIndex((p) => p.id === this.selectedId);
    if (i < 0 && this.list.length) i = 0;
    this.select(i, { center, force: true });
  }

  select(i: number, { center = false, force = false }: { center?: boolean; force?: boolean } = {}) {
    if (!this.list.length) {
      this.index = -1;
      this.grid.setSelected(-1);
      this.grid.render();
      this.detail.show(DEX.find((p) => p.id === this.selectedId) ?? DEX[0], 'unknown');
      this.emptyText.setVisible(true);
      fixToCamera(this.win.root);
      return;
    }
    this.emptyText.setVisible(false);
    const next = Phaser.Math.Clamp(i, 0, this.list.length - 1);
    if (next === this.index && !force) return;
    this.index = next;
    const p = this.list[next];
    this.selectedId = p.id;
    this.grid.setSelected(next);
    this.grid.reveal(next, center);
    this.grid.render();
    this.detail.show(p, dexStatus(p.id));
    // Phần vừa vẽ lại (thẻ, chú thích...) ghim theo màn hình: vùng bấm tính đúng chỗ khi camera bản đồ trôi
    fixToCamera(this.win.root);
  }

  toggleHide() {
    hideUnseen = !hideUnseen;
    this.drawCheck();
    this.applyFilter();
  }

  setQuery(q: string) {
    this.query = q.slice(0, QUERY_MAX);
    this.drawSearch(true);
    this.applyFilter(true);
  }

  setSearching(on: boolean) {
    this.searching = on;
    this.drawSearch(true);
  }

  // Cửa sổ Pokédex nằm trên cùng chỗ con trỏ
  over(p: Phaser.Input.Pointer) {
    return [...this.manager.list].reverse().find((w) => w.contains(p)) === this.win;
  }

  // Bấm vào ô tìm kiếm thì gõ được, bấm chỗ khác (trong Pokédex) thì thôi
  handlePointer(p: Phaser.Input.Pointer) {
    if (this.manager.router.active || !this.over(p)) {
      if (this.searching) this.setSearching(false);
      return;
    }
    const { x, y } = this.win.local(p);
    this.detail.areaHover(x, y); // chạm (điện thoại): hiện tên nơi đầy đủ
    this.setSearching(x >= SEARCH.x && x <= SEARCH.x + SEARCH.w && y >= SEARCH.y && y <= SEARCH.y + SEARCH.h);
  }

  handleWheel(p: Phaser.Input.Pointer, dy: number) {
    if (this.manager.router.active || !this.over(p)) return;
    const { x, y } = this.win.local(p);
    if (this.detail.wheel(x, y, dy)) return;
    if (this.grid.contains(x, y)) this.grid.scrollTo(this.grid.top + Math.sign(dy));
  }

  // Phím Pokédex do bản đồ bật / tắt (WorldScene.openPokedex); Esc / phím quay lại không đóng (nút ✕)
  handleKey(e: KeyboardEvent) {
    if (this.searching && this.searchKey(e)) return;
    const dir = directionOf(e);
    if (dir && !(this.searching && isTyping(e))) {
      const step = { up: -GRID_COLS, down: GRID_COLS, left: -1, right: 1 }[dir];
      this.select(this.index + step);
      return;
    }
    if (e.code === 'PageUp') this.select(this.index - PAGE);
    else if (e.code === 'PageDown') this.select(this.index + PAGE);
    else if (e.code === 'Home') this.select(0);
    else if (e.code === 'End') this.select(this.list.length - 1);
    else if (e.code === 'Tab') {
      e.preventDefault?.();
      this.detail.toggleTab();
    } else if ((e.code === 'KeyF' || e.key === '/') && !e.repeat) {
      e.preventDefault?.();
      this.setSearching(true);
    } else if (e.code === 'KeyH' && !e.repeat) this.toggleHide();
    else if (/^\d$/.test(e.key ?? '')) {
      // Gõ số: bắt đầu tìm theo số thứ tự
      this.setSearching(true);
      this.setQuery(e.key);
    }
  }

  // Đang gõ vào ô tìm kiếm: trả về true nếu phím đã được dùng
  searchKey(e: KeyboardEvent) {
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'NumpadEnter' || (!isTyping(e) && (isCancel(e) || isConfirm(e)))) {
      this.setSearching(false);
      return true;
    }
    if (e.code === 'Backspace') {
      this.setQuery(this.query.slice(0, -1));
      return true;
    }
    if (!isTyping(e)) return false;
    if (/[\p{L}\p{N} .'-]/u.test(e.key)) {
      e.preventDefault?.();
      this.setQuery(this.query + e.key);
      return true;
    }
    return true;
  }
}
