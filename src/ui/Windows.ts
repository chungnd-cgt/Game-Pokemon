import type Phaser from 'phaser';
import { windowScaleFor } from '../game/display.ts';
import { fixToCamera, followCenter, localX, uiX } from './helpers.ts';
import type { Pinnable, PointLike, Rect } from './helpers.ts';
import { directionOf, isConfirm } from './input.ts';
import type { InputRouter } from './input.ts';

// Cửa sổ nổi trên bản đồ (túi đồ, thẻ HLV, hộp PC, chi tiết Pokémon...): mở được nhiều cái cùng lúc, đè lên nhau.
//  - Bấm vào cửa sổ nào thì cửa sổ đó nổi lên trên cùng và nhận phím (phím đi tới cửa sổ trên cùng)
//  - Cửa sổ thao tác bằng chuột: phím hướng / xác nhận KHÔNG tới cửa sổ mà để người chơi vẫn đi lại / nói chuyện trên bản
//    đồ khi đang mở cửa sổ (trừ lúc đang gõ ô tìm kiếm: win.typing)
//  - Mở lần đầu: nằm giữa màn hình. Kéo thanh trên cùng (dragRect) để dời cửa sổ, thả ra là dừng ở đó; đóng rồi mở lại vẫn
//    đúng chỗ đó (nhớ cả khi tải lại trang: localStorage). Cửa sổ có thể đè lên nhau; không bao giờ tự dời / đẩy cửa sổ khác
//  - draggable: false: cửa sổ đứng yên một chỗ (xem nhanh khi bắt: luôn nằm trên khung nhiệm vụ), không căn giữa, không kéo
//  - Bấm vào bất cứ đâu trong cửa sổ (kể cả nút tự chặn sự kiện) là cửa sổ đó nổi lên trên cùng
//  - Nút mở cửa sổ bấm lần nữa thì đóng (WindowManager.toggle)
//  - Đang có hộp thoại / câu hỏi / bảng chọn (InputRouter đang bị giữ): các cửa sổ bị khoá (lớp chắn trong suốt phủ lên)
// Mỗi cửa sổ vẽ theo toạ độ khung thiết kế 960x720 trong một container gốc (root); dời cửa sổ là dời root.
// Màn hình cao hơn 720 thì mọi cửa sổ thu lại (WindowManager.scale, game/display.ts windowScaleFor) cho hiện đúng cỡ
// điểm ảnh thật như game PC, co quanh điểm giữa cạnh trên của khung (anchorX). Đặt thứ gì ngoài root theo chỗ cửa sổ:
// win.screen(rect)
// Đổi toạ độ con trỏ sang toạ độ trong cửa sổ: win.local(p)

/** Tham số tạo cửa sổ nổi */
export interface FloatWindowOptions {
  id: string;
  rect: Rect;
  dragRect?: Rect;
  onKey?: (e: KeyboardEvent) => unknown;
  onClose?: () => unknown;
  scale?: number;
  /** Điểm giữ nguyên chỗ khi co cửa sổ, theo bề ngang khung: 0 = mép trái, 0.5 = giữa (mặc định), 1 = mép phải */
  anchorX?: number;
  /** false: đứng yên đúng chỗ rect (không căn giữa, không kéo được) */
  draggable?: boolean;
}

/** Đối tượng ngoài root đi theo cửa sổ (FloatWindow.followers) */
export type WindowFollower = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;

// id -> { x, y }: chỗ đã kéo tới, tính từ chỗ gốc của rect. Lưu vào localStorage để tải lại trang vẫn nhớ
const OFFSETS_KEY = 'monquest-window-offsets';
const OFFSETS = new Map<string, PointLike>();
try {
  const saved = JSON.parse(globalThis.localStorage?.getItem(OFFSETS_KEY) ?? '{}') as Record<string, PointLike>;
  for (const [id, off] of Object.entries(saved)) if (Number.isFinite(off?.x) && Number.isFinite(off?.y)) OFFSETS.set(id, off);
} catch {
  // bản lưu hỏng: bỏ qua, mở ở giữa màn hình
}
function saveOffsets(): void {
  try {
    globalThis.localStorage?.setItem(OFFSETS_KEY, JSON.stringify(Object.fromEntries(OFFSETS)));
  } catch {
    // trình duyệt chặn localStorage: chỉ nhớ trong lúc chơi
  }
}
const DRAG_START = 4;

export class FloatWindow {
  declare manager: WindowManager;
  declare scene: Phaser.Scene;
  declare id: string;
  declare rect: Rect;
  declare dragRect: Rect;
  declare onKey: ((e: KeyboardEvent) => unknown) | undefined;
  declare onClose: (() => unknown) | undefined;
  declare followers: WindowFollower[];
  declare ox: number;
  declare oy: number;
  declare scale: number;
  /** x (toạ độ thiết kế) giữ nguyên chỗ khi co cửa sổ */
  declare ax: number;
  declare root: Phaser.GameObjects.Container;
  /** Đang gõ chữ (ô tìm kiếm): cửa sổ nhận cả phím hướng / xác nhận */
  declare typing?: boolean;
  declare draggable: boolean;

  // rect: khung cửa sổ { x, y, w, h } theo toạ độ thiết kế • dragRect: vùng kéo (mặc định dải cao 40px trên cùng)
  // onKey(e): phím khi cửa sổ ở trên cùng • onClose(): dọn dẹp khi đóng
  // scale: thu nhỏ cả cửa sổ (vẽ theo bố cục gốc rồi co lại; nhân thêm hệ số chung WindowManager.scale), cạnh trên và
  // điểm anchorX giữ nguyên chỗ
  constructor(manager: WindowManager, { id, rect, dragRect, onKey, onClose, scale = 1, anchorX = 0.5, draggable = true }: FloatWindowOptions) {
    this.manager = manager;
    this.scene = manager.scene;
    this.id = id;
    this.rect = rect;
    this.dragRect = dragRect ?? { x: rect.x, y: rect.y, w: rect.w, h: 40 };
    this.onKey = onKey;
    this.onClose = onClose;
    // Đối tượng nằm ngoài root mà phải đi theo cửa sổ (toạ độ màn hình, vd hình mặt nạ của vùng cuộn): dời cùng root
    this.followers = [];
    this.draggable = draggable;
    this.scale = scale * manager.scale;
    this.ax = rect.x + rect.w * anchorX;
    this.ox = 0;
    this.oy = 0;
    const off = draggable ? OFFSETS.get(id) : null;
    if (off) {
      this.ox = off.x;
      this.oy = off.y;
    } else if (draggable) {
      // Lần đầu mở: giữa màn hình (ox = oy = 0 thì mép trái khung ở uiX + ax(1 - s) + rect.x * s, mép trên ở rect.y)
      const { width, height } = this.scene.scale;
      const s = this.scale;
      this.ox = (width - rect.w * s) / 2 - (uiX(this.scene) + this.ax * (1 - s) + rect.x * s);
      this.oy = Math.max(0, (height - rect.h * s) / 2) - rect.y;
    }
    this.root = this.scene.add.container(0, 0).setScale(this.scale);
    this.place();
    // Chỗ đã nhớ có thể nằm ngoài màn hình hiện tại (màn hình nhỏ hơn lần trước): kéo thanh kéo vào lại trong màn hình
    if (off) this.moveBy(0, 0, false);
    // Nền bắt chuột: bấm vào chỗ trống trong cửa sổ không lọt xuống cửa sổ / bản đồ bên dưới
    this.root.add(this.scene.add.zone(rect.x, rect.y, rect.w, rect.h).setOrigin(0).setInteractive());
  }

  // Thêm vào cửa sổ (ghim theo màn hình cả các phần con: vùng bấm tính đúng chỗ khi camera bản đồ trôi)
  add<T extends Phaser.GameObjects.GameObject & Pinnable>(obj: T): T {
    this.root.add(fixToCamera(obj));
    return obj;
  }

  // Chỗ đặt root: dời (ox, oy), co quanh điểm (ax, cạnh trên khung)
  place(): void {
    const s = this.scale;
    this.root.setPosition(uiX(this.scene) + this.ox + this.ax * (1 - s), this.oy + this.rect.y * (1 - s));
  }

  // Toạ độ con trỏ trong cửa sổ (toạ độ thiết kế theo bố cục gốc, đã trừ phần dời và phần co)
  local(p: PointLike): PointLike {
    const s = this.scale;
    return {
      x: (localX(this.scene, p) - this.ox - this.ax * (1 - s)) / s,
      y: (p.y - this.oy - this.rect.y * (1 - s)) / s,
    };
  }

  // Khung r (toạ độ trong cửa sổ) đổi ra toạ độ màn hình game (đã dời, đã co): đặt ô nhập HTML, hình ngoài root...
  screen(r: Rect): Rect {
    const s = this.scale;
    return { x: this.root.x + r.x * s, y: this.root.y + r.y * s, w: r.w * s, h: r.h * s };
  }

  contains(p: PointLike, r: Rect = this.rect): boolean {
    const { x, y } = this.local(p);
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // Dời cửa sổ, giữ thanh kéo còn nằm trong màn hình. remember: nhớ chỗ mới (mở lại vẫn ở đây)
  moveBy(dx: number, dy: number, remember = true): void {
    const { width, height } = this.scene.scale;
    const s = this.scale;
    const r = this.dragRect;
    // Chỗ thanh kéo trên màn hình khi ox = oy = 0: giữ thanh kéo còn ít nhất 60px trong màn hình, không trồi lên trên
    const bx = uiX(this.scene) + this.ax * (1 - s) + r.x * s;
    const by = this.rect.y * (1 - s) + r.y * s;
    this.ox = Math.max(60 - bx - r.w * s, Math.min(width - 60 - bx, this.ox + dx));
    this.oy = Math.max(-by, Math.min(height - by - r.h * s, this.oy + dy));
    if (remember) {
      OFFSETS.set(this.id, { x: this.ox, y: this.oy });
      saveOffsets();
    }
    const [x0, y0] = [this.root.x, this.root.y];
    this.place();
    const [dxs, dys] = [this.root.x - x0, this.root.y - y0];
    for (const o of this.followers) if (o?.active !== false) o.setPosition(o.x + dxs, o.y + dys);
  }

  close(): void {
    this.manager.remove(this);
  }
}

/** Đang kéo cửa sổ: vị trí con trỏ lần trước */
interface WindowDrag {
  win: FloatWindow;
  x: number;
  y: number;
  moving: boolean;
}

export class WindowManager {
  declare scene: Phaser.Scene;
  declare router: InputRouter;
  declare base: number;
  declare step: number;
  declare list: FloatWindow[];
  declare drag: WindowDrag | null;
  declare blocker: Phaser.GameObjects.Rectangle;
  /** Phím vừa giao cho cửa sổ trên cùng */
  declare lastKey?: KeyboardEvent;

  // base: depth của cửa sổ dưới cùng; mỗi cửa sổ phía trên cao hơn step (các phần trong cửa sổ xếp theo thứ tự thêm
  // vào root nên không cần depth riêng). Cửa sổ nằm dưới khung lời thoại / bảng chọn của bản đồ
  constructor(scene: Phaser.Scene, router: InputRouter, { base, step = 0.5 }: { base: number; step?: number }) {
    this.scene = scene;
    this.router = router;
    this.base = base;
    this.step = step;
    this.list = []; // dưới -> trên
    this.drag = null;
    router.fallback = { key: (e) => this.onKey(e), pointer: (p) => this.onPointer(p) };
    // Lớp chắn: hộp thoại đang mở thì không bấm được vào cửa sổ
    this.blocker = scene.add.rectangle(0, 0, 10, 10, 0x000000, 0).setOrigin(0).setScrollFactor(0).setInteractive().setVisible(false);
    const move = (p: Phaser.Input.Pointer) => this.onMove(p);
    const up = () => {
      this.drag = null;
    };
    scene.input.on('pointermove', move);
    scene.input.on('pointerup', up);
    // Bấm vào cửa sổ nào thì cửa sổ đó lên trên cùng: nghe sự kiện của trình duyệt trước khi Phaser xử lý, vì nút trong
    // cửa sổ hay chặn sự kiện (stopPropagation) nên 'pointerdown' của scene (onPointer) không tới
    const raise = (e: PointerEvent) => this.raiseAt(e);
    window.addEventListener('pointerdown', raise, true);
    scene.events.once('shutdown', () => {
      scene.input.off('pointermove', move);
      scene.input.off('pointerup', up);
      window.removeEventListener('pointerdown', raise, true);
      router.fallback = null;
    });
  }

  // Bấm (sự kiện trình duyệt) lên canvas: cửa sổ trên cùng dưới chỗ bấm nổi lên trên các cửa sổ khác
  raiseAt(e: PointerEvent): void {
    const { scene } = this;
    if (e.target !== scene.game.canvas || this.router.active || this.list.length < 2) return;
    const p = { x: scene.scale.transformX(e.pageX), y: scene.scale.transformY(e.pageY) };
    const win = [...this.list].reverse().find((w) => w.contains(p));
    if (win) this.front(win);
  }

  // Hệ số thu nhỏ cửa sổ mới mở theo chiều cao game đang hiện trên màn hình
  get scale(): number {
    const { scale } = this.scene;
    return windowScaleFor(scale.displaySize?.height ?? scale.height);
  }

  get count(): number {
    return this.list.length;
  }

  // Cửa sổ trên cùng đang nhận chữ gõ (ô tìm kiếm Pokédex): bản đồ không nhận phím đi lại
  get typing(): boolean {
    return Boolean(this.top()?.typing);
  }

  get(id: string): FloatWindow | null {
    return this.list.find((w) => w.id === id) ?? null;
  }

  top(): FloatWindow | null {
    return this.list[this.list.length - 1] ?? null;
  }

  // Đưa cửa sổ vừa dựng xong vào màn hình (trên cùng)
  open(win: FloatWindow): FloatWindow {
    fixToCamera(win.root);
    followCenter(this.scene, [win.root, ...win.followers]);
    this.list.push(win);
    this.restack();
    return win;
  }

  // Đang mở thì đóng (trả về null), chưa mở thì create() dựng cửa sổ mới
  toggle<T>(id: string, create: () => T): T | null {
    const win = this.get(id);
    if (win) {
      win.close();
      return null;
    }
    return create();
  }

  front(win: FloatWindow): void {
    if (this.top() === win) return;
    this.list = [...this.list.filter((w) => w !== win), win];
    this.restack();
  }

  remove(win: FloatWindow): void {
    if (!this.list.includes(win)) return;
    this.list = this.list.filter((w) => w !== win);
    if (this.drag?.win === win) this.drag = null;
    win.onClose?.();
    win.root.destroy();
    this.restack();
  }

  closeAll(): void {
    for (const win of [...this.list].reverse()) win.close();
  }

  restack(): void {
    this.list.forEach((w, i) => w.root.setDepth(this.base + i * this.step));
  }

  // Phím tới cửa sổ trên cùng. lastKey: phím vừa giao cho cửa sổ (bản đồ bỏ qua phím tắt trùng phím đó, vd Esc vừa đóng
  // cửa sổ cuối cùng thì không mở Cài đặt)
  onKey(e: KeyboardEvent): void {
    const win = this.top();
    if (!win) return;
    if (!win.typing && (directionOf(e) || isConfirm(e))) return;
    this.lastKey = e;
    win.onKey?.(e);
  }

  // Bấm: cửa sổ trên cùng dưới con trỏ nổi lên trên; bấm vào thanh kéo thì bắt đầu kéo
  onPointer(p: Phaser.Input.Pointer): void {
    const win = [...this.list].reverse().find((w) => w.contains(p));
    if (!win) return;
    this.front(win);
    if (win.draggable && !p.rightButtonDown() && win.contains(p, win.dragRect)) this.drag = { win, x: p.x, y: p.y, moving: false };
  }

  onMove(p: Phaser.Input.Pointer): void {
    const d = this.drag;
    if (!d || !p.isDown) return;
    if (!d.moving && Math.hypot(p.x - d.x, p.y - d.y) < DRAG_START) return;
    d.moving = true;
    d.win.moveBy(p.x - d.x, p.y - d.y);
    d.x = p.x;
    d.y = p.y;
  }

  // Mỗi khung hình: hộp thoại đang mở thì phủ lớp chắn lên trên các cửa sổ
  update(): void {
    const lock = this.router.active && this.list.length > 0;
    const { blocker } = this;
    blocker.setVisible(lock);
    if (lock) {
      blocker.setSize(this.scene.scale.width, this.scene.scale.height).setDepth(this.base + this.list.length * this.step);
      // Lớp chắn đã setInteractive lúc tạo
      blocker.input!.hitArea.setSize(this.scene.scale.width, this.scene.scale.height);
    }
    if (blocker.input) blocker.input.enabled = lock;
  }
}
