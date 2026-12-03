import type Phaser from 'phaser';
import { DIRECTION_ACTIONS, matches } from '../game/keybinds.ts';
import type { Facing } from '../types/domain.ts';

/** Phím bấm: KeyboardEvent hoặc object giả có vài trường của nó */
export type KeyLike = Partial<Pick<KeyboardEvent, 'code' | 'key' | 'repeat' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'timeStamp'>>;
/** Hàm nhận phím (giá trị trả về bị bỏ qua) */
export type KeyHandler = (e: KeyboardEvent) => unknown;
/** Hàm nhận lần bấm chuột / chạm (giá trị trả về bị bỏ qua) */
export type PointerHandler = (p: Phaser.Input.Pointer) => unknown;
/** Nơi nhận phím / chuột khi không thành phần nào giữ (InputRouter.fallback) */
export interface InputFallback {
  key?: KeyHandler;
  pointer?: PointerHandler;
}

// Phím xác nhận / quay lại / hướng đi theo bảng phím người chơi đặt (game/keybinds.ts, Cài đặt → Điều khiển)
export const isConfirm = (e: KeyLike): boolean => !e.repeat && matches(e, 'confirm');
export const isCancel = (e: KeyLike): boolean => !e.repeat && matches(e, 'cancel');
// DIRECTION_ACTIONS chỉ gồm 4 hướng đi
export const directionOf = (e: KeyLike): Facing | null => (DIRECTION_ACTIONS.find((d) => matches(e, d)) ?? null) as Facing | null;
// Phím gõ ra chữ (ô tìm kiếm trong túi đồ / Pokédex nhận phím này làm chữ)
export const isTyping = (e: KeyLike): boolean => typeof e.key === 'string' && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;

// Các phím đang giữ (theo e.code), để đi liên tục khi giữ phím hướng. Không dùng đối tượng phím của Phaser (gắn theo
// keyCode) vì bộ gõ tiếng Việt đổi keyCode của vài chữ cái (S, W...) và vì phím hướng đổi được trong Cài đặt
// Máy có màn hình cảm ứng làm cách nhập chính (điện thoại, máy tính bảng)
export const isTouchDevice = (): boolean => window.matchMedia?.('(pointer: coarse)').matches ?? false;

// Phím hướng / hành động đang giữ. virtual: hướng đang giữ trên cần gạt (ui/Joystick.ts), tính như đang giữ phím hướng đó
export class HeldKeys {
  declare down: Set<string>;
  declare virtual: string | null;

  constructor(scene: Phaser.Scene) {
    this.down = new Set();
    this.virtual = null;
    // Game bật bàn phím (cấu hình mặc định)
    const kb = scene.input.keyboard!;
    const press = (e: KeyboardEvent) => e.code && this.down.add(e.code);
    const release = (e: KeyboardEvent) => this.down.delete(e.code);
    const blur = () => this.reset();
    kb.on('keydown', press);
    kb.on('keyup', release);
    scene.game.events.on('blur', blur);
    scene.events.once('shutdown', () => {
      kb.off('keydown', press);
      kb.off('keyup', release);
      scene.game.events.off('blur', blur);
    });
  }

  // Đang giữ phím nào của hành động id
  isDown(id: string): boolean {
    if (this.virtual === id) return true;
    for (const code of this.down) if (matches({ code }, id)) return true;
    return false;
  }

  reset(): void {
    this.down.clear();
    this.virtual = null;
  }
}

// Mỗi lúc chỉ một thành phần (hộp thoại, menu...) được nhận phím/chuột.
// fallback { key, pointer }: khi không thành phần nào đang giữ (set) thì phím / chuột chuyển cho fallback (trên bản đồ:
// các cửa sổ nổi, ui/Windows.ts). Đang có thành phần giữ thì fallback không nhận gì
export class InputRouter {
  declare onKey: KeyHandler | null;
  declare onPointer: PointerHandler | null;
  declare fallback: InputFallback | null;

  constructor(scene: Phaser.Scene) {
    this.onKey = null;
    this.onPointer = null;
    this.fallback = null;
    const key = (e: KeyboardEvent) => (this.active ? this.onKey?.(e) : this.fallback?.key?.(e));
    const pointer = (p: Phaser.Input.Pointer) => (this.active ? this.onPointer?.(p) : this.fallback?.pointer?.(p));
    // Game bật bàn phím (cấu hình mặc định)
    scene.input.keyboard!.on('keydown', key);
    scene.input.on('pointerdown', pointer);
    scene.events.once('shutdown', () => {
      scene.input.keyboard!.off('keydown', key);
      scene.input.off('pointerdown', pointer);
    });
  }

  // Đang có thành phần giữ phím / chuột (hộp thoại, menu, câu hỏi...)
  get active(): boolean {
    return Boolean(this.onKey || this.onPointer);
  }

  set(onKey: KeyHandler | null, onPointer: PointerHandler | null = null): void {
    this.onKey = onKey;
    this.onPointer = onPointer;
  }

  clear(): void {
    this.set(null, null);
  }
}
