import Phaser from 'phaser';
import { ITEMS } from '../data/items.ts';
import { BOX_SLOTS, boxCount, monAt, moveMon, releaseMon, releaseProblem } from '../game/storage.ts';
import type { MonSlot, StorageArea } from '../game/storage.ts';
import { PARTY_SIZE, state } from '../game/state.ts';
import { logSystem } from '../game/systemLog.ts';
import { fitMon, pixelMon } from '../gfx/textures.ts';
import { matchesQuery, searchKey } from './bagSearch.ts';
import { shinyMark } from './shinyMark.ts';
import { heldMark } from './heldMark.ts';
import { GENDER, closeButton, fitText, fixToCamera, textStyle, uiX } from './helpers.ts';
import type { PointLike, Rect } from './helpers.ts';
import { directionOf, isCancel, isConfirm } from './input.ts';
import { FloatWindow } from './Windows.ts';
import type { WindowManager } from './Windows.ts';
import type { Facing, Monster } from '../types/domain.ts';

type Pointer = Phaser.Input.Pointer;

// Ô trong cửa sổ: ô hộp (k: 0..BOX_SLOTS-1 của hộp đang xem) / hàng đội hình (k: thứ tự trong đội) / thùng rác.
// page: hộp lúc nhấc Pokémon lên (ô đang nhấc / đang kéo)
interface MonCell {
  area: StorageArea;
  k: number;
  page?: number;
}
interface TrashCell {
  area: 'trash';
  k: number;
  page?: number;
}
type PcSlot = MonCell | TrashCell;
// Pokémon đang nhấc bằng bàn phím (nhớ hộp lúc nhấc)
type HeldCell = MonCell & { page: number };
// Đang nhấn chuột: ô nhấn, chỗ nhấn, hình đang kéo (null: chưa kéo), Pokémon và ô sắp thả khi kéo
interface PcPress {
  slot: MonCell;
  x: number;
  y: number;
  ghost: Phaser.GameObjects.Image | null;
  mon?: Monster | null;
  target?: PcSlot | null;
}

// Cột đội hình góc trái (ui/PartyPanel.ts) cho hộp PC mượn: hooks nhận rê chuột / nhấn hàng, mark sáng viền,
// slotAt: hàng dưới điểm (px, py) trên màn hình hoặc -1
export interface PcPartyHooks {
  hover?: (k: number) => void;
  out?: (k: number) => void;
  down?: (k: number, p: Pointer) => void;
}
export interface PcPartyMarks {
  cursor: number;
  target: number;
  lifted: number;
}
export interface PcParty {
  hooks: PcPartyHooks | null;
  mark(marks: PcPartyMarks | null): void;
  slotAt(px: number, py: number, withEmpty?: boolean): number;
}

export interface PcBoxOptions {
  windows: WindowManager;
  party: PcParty;
  ask: (question: string) => Promise<boolean>;
  onChange?: () => void;
  onClose?: () => void;
  inspect?: (ref: number | { box: number }) => void;
  ghostDepth?: number;
  depth?: number;
}

// Hộp Pokémon trong PC: cửa sổ nổi trên bản đồ (ui/Windows.ts; kéo dải tiêu đề để dời, mở song song với túi đồ / thẻ
// HLV...), giao diện bản đồ vẫn hiện. Cùng tông tối với túi đồ (ui/BagPanel.ts):
//  - Dải tiêu đề: biểu tượng Poké Ball, "Hộp Pokémon", ô tìm kiếm (theo tên, không phân biệt dấu), nút ✕
//  - Hàng tab "Hộp 1", "Hộp 2"... (có sẵn 30 hộp; bấm để xem hộp đó; ◀ ▶ hai đầu đổi hộp, con lăn chuột / Q E cũng đổi).
//    Đáy tab hộp có Pokémon có thanh tiến độ mảnh: hộp đầy tới đâu (đầy hộp thì vàng); hộp trống không có thanh.
//  - Không tự đặt con trỏ: viền vàng chỉ hiện khi rê chuột lên ô (rời ô là mất) hoặc khi bấm phím hướng
//    Đang tìm thì hộp có Pokémon khớp có chấm vàng trên tab, Pokémon không khớp ẩn hẳn (không bấm, không thả vào ô của
//    nó được); không con nào khớp thì bảng rỗng
//  - 5 x 7 thẻ Pokémon (35 ô một hộp) trên nền trơn, không kẻ lưới ô trống: hình, tên, cấp, giới tính, đồ cầm. Ô trống
//    vẫn thả được (rê / kéo tới thì hiện viền chỗ thả)
//  - Góc dưới phải: thùng rác (chỉ biểu tượng, không chữ). Không có cột đội hình riêng: dùng luôn cột đội hình góc trái trên của bản đồ
//    (ui/PartyPanel.ts, opts.party)
//  - Bấm (không kéo) một Pokémon: mở cửa sổ chi tiết Pokémon (ui/MonDetail.ts, opts.inspect) như bấm ở cột đội hình
//  - Kéo thả Pokémon giữa hộp và cột đội hình: thả lên con khác là đổi chỗ, thả vào ô trống là chuyển sang. Đang kéo mà
//    giữ trên tab / ◀ ▶ một lúc thì sang hộp đó
//  - Kéo vào thùng rác là thả Pokémon (hỏi lại, mặc định "Không"); báo ở tab Hệ thống (kèm đồ đang cầm được trả vào túi)
//  - Bàn phím: mũi tên di con trỏ (← ở cột đầu sang cột đội hình), Enter nhấc / đặt Pokémon, Esc huỷ nhấc
//  - Chỉ đóng bằng nút ✕ (Esc không đóng)
// Logic đổi chỗ / thả nằm trong game/storage.ts

// Màu: than chì tối như túi đồ, tab đang xem xanh dương
const C = {
  frame: 0x2a2c32,
  head: 0x33363d,
  edge: 0x55585f,
  shine: 0x6c7078,
  body: 0x1d1f24,
  bodyEdge: 0x3a3d44,
  tab: 0x34373e,
  tabEdge: 0x4b4e56,
  tabOn: 0x2f6eb8,
  tabOnEdge: 0x6aa6ec,
  cell: 0x34373e,
  cellEdge: 0x4b4e56,
  iconBox: 0x24262b,
  gold: 0xffd860,
  field: 0x1a1c20,
  fieldEdge: 0x5a5e68,
};
const HEAD_H = 50; // dải tiêu đề (kéo để dời cửa sổ)
const GRID_ROWS = 7; // 5 x 7 = BOX_SLOTS ô một hộp
// Rộng / cao vừa lưới 5 x 7 thẻ 136 x 56 (GRID) + hàng tab + thùng rác
const PANEL = { x: 200, y: 16, w: 746, h: 614 };
const SEARCH = { x: PANEL.x + PANEL.w - 52 - 176, y: PANEL.y + 11, w: 176, h: 30 };
const TABS = { x: PANEL.x + 12, y: PANEL.y + HEAD_H + 8, w: PANEL.w - 24, h: 32, arrow: 26, tabW: 78, gap: 4, shown: 8 };
const GRID = { x: PANEL.x + 21, y: TABS.y + TABS.h + 18, cols: 5, rows: GRID_ROWS, cw: 136, ch: 56, gap: 6 };
const BODY = {
  x: GRID.x - 10, y: GRID.y - 10,
  w: GRID.cols * GRID.cw + (GRID.cols - 1) * GRID.gap + 20, h: GRID.rows * GRID.ch + (GRID.rows - 1) * GRID.gap + 20,
};
const TRASH = { x: BODY.x + BODY.w - 46, y: BODY.y + BODY.h + 10, w: 46, h: 46 };
const NOTE = { x: BODY.x, y: TRASH.y, w: BODY.w - TRASH.w - 10, h: TRASH.h };
const MAX_QUERY = 20;
const DRAG_START = 8;
const ACCENT = 0xf0b030;
const DROP = 0x38c068;
const DANGER = 0xe04848;

const slotRect = ({ area, k }: PcSlot): Rect => {
  if (area === 'box') {
    const col = k % GRID.cols;
    const row = Math.floor(k / GRID.cols);
    return { x: GRID.x + col * (GRID.cw + GRID.gap), y: GRID.y + row * (GRID.ch + GRID.gap), w: GRID.cw, h: GRID.ch };
  }
  return { ...TRASH };
};
// Tab thứ i đang hiện (0..TABS.shown-1): khung tab
const tabRect = (i: number): Rect => ({ x: TABS.x + TABS.arrow + 6 + i * (TABS.tabW + TABS.gap), y: TABS.y, w: TABS.tabW, h: TABS.h });
const ARROWS = [
  { dir: -1, x: TABS.x, y: TABS.y, w: TABS.arrow, h: TABS.h },
  { dir: 1, x: TABS.x + TABS.w - TABS.arrow, y: TABS.y, w: TABS.arrow, h: TABS.h },
];
const inside = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export class PcBox {
  declare scene: Phaser.Scene;
  declare opts: PcBoxOptions;
  declare depth: number;
  declare page: number;
  declare tabStart: number;
  declare query: string;
  declare party: PcParty;
  /** Ô con trỏ (rê chuột / phím hướng); null: không ô nào */
  declare cursor: PcSlot | null;
  declare held: HeldCell | null;
  declare press: PcPress | null;
  declare locked: boolean;
  declare win: FloatWindow;
  declare container: Phaser.GameObjects.Container;
  declare content: Phaser.GameObjects.Container;
  declare head: Phaser.GameObjects.Container;
  declare cursorG: Phaser.GameObjects.Graphics;
  // Gán trong open()
  declare onPointerMove: (p: Pointer) => void;
  declare onPointerUp: (p: Pointer) => void;
  declare onWheel: (p: Pointer, objs: Phaser.GameObjects.GameObject[], dx: number, dy: number) => void;
  declare closed?: boolean;
  declare searchInput?: HTMLInputElement | null;
  declare caretTween?: Phaser.Tweens.Tween;
  declare noteText?: Phaser.GameObjects.Text;
  declare noteTimer?: Phaser.Time.TimerEvent;
  declare flipTimer?: Phaser.Time.TimerEvent | null;
  declare flipTo?: number | null;

  // opts.windows: WindowManager • opts.ask(câu hỏi) → Promise<boolean> • opts.onChange(): đội hình vừa đổi
  // opts.party: cột đội hình (ui/PartyPanel.ts) • opts.ghostDepth: depth của hình Pokémon đang kéo
  // opts.inspect(ref): bấm một Pokémon (ref: thứ tự trong đội, hoặc { box: i } ô trong PC)
  constructor(scene: Phaser.Scene, opts: PcBoxOptions) {
    this.scene = scene;
    this.opts = opts;
    this.depth = opts.depth ?? 102;
    this.page = 0;
    this.tabStart = 0; // tab đầu tiên đang hiện (hàng tab cuộn khi có nhiều hộp)
    this.query = '';
    this.party = opts.party;
    this.cursor = null; // không tự đặt con trỏ: rê chuột / bấm phím hướng mới có
    this.held = null; // đang nhấc bằng bàn phím: { area, k }
    this.press = null; // đang nhấn chuột: { slot, x, y, ghost }
    this.locked = false; // đang hỏi / thông báo: bỏ qua chuột
    this.win = new FloatWindow(opts.windows, {
      id: 'pc', rect: { ...PANEL }, dragRect: { x: PANEL.x, y: PANEL.y, w: SEARCH.x - PANEL.x - 8, h: HEAD_H },
      onKey: (e: KeyboardEvent) => this.onKey(e), onClose: () => this.cleanup(),
    });
    this.container = scene.add.container(0, 0);
    this.content = scene.add.container(0, 0);
    this.head = scene.add.container(0, 0);
    this.cursorG = scene.add.graphics();
    this.buildBase();
    // Thứ tự vẽ trong cửa sổ: khung, dải tiêu đề (ô tìm kiếm), nội dung hộp, viền con trỏ
    for (const o of [this.container, this.head, this.content, this.cursorG]) this.win.add(o);
    // Mượn cột đội hình: rê chuột chọn, nhấn để nhấc / kéo
    this.party.hooks = {
      hover: (k: number) => !this.locked && !this.press && this.setCursor({ area: 'party', k }),
      out: (k: number) => this.leaveSlot({ area: 'party', k }),
      down: (k: number, p: Pointer) => this.pressSlot({ area: 'party', k }, p),
    };
    this.drawHead();
    this.render();
  }

  // Đưa cửa sổ lên màn hình, nghe chuột (kéo Pokémon, con lăn đổi hộp)
  open() {
    this.onPointerMove = (p: Pointer) => this.dragMove(p);
    this.onPointerUp = (p: Pointer) => this.dragEnd(p);
    this.onWheel = (p: Pointer, objs: Phaser.GameObjects.GameObject[], dx: number, dy: number) => {
      const { x, y } = this.pt(p);
      const over = [...this.opts.windows.list].reverse().find((w) => w.contains(p)) === this.win;
      if (over && !this.locked && dy && (inside(BODY, x, y) || inside(TABS, x, y))) this.turnPage(Math.sign(dy));
    };
    this.scene.input.on('pointermove', this.onPointerMove);
    this.scene.input.on('pointerup', this.onPointerUp);
    this.scene.input.on('wheel', this.onWheel);
    return this.opts.windows.open(this.win);
  }

  // Toạ độ con trỏ trong khung thiết kế (trừ phần cửa sổ đã kéo dời)
  pt(p: PointLike): PointLike {
    return this.win.local(p);
  }

  close() {
    if (this.press?.ghost) return;
    this.win.close();
  }

  cleanup() {
    if (this.closed) return;
    this.closed = true;
    this.blurSearch();
    this.scene.input.off('pointermove', this.onPointerMove);
    this.scene.input.off('pointerup', this.onPointerUp);
    this.scene.input.off('wheel', this.onWheel);
    this.noteTimer?.remove();
    this.flipTimer?.remove();
    this.caretTween?.remove();
    this.press?.ghost?.destroy();
    this.party.hooks = null;
    this.party.mark(null);
    this.opts.onClose?.();
  }

  // Nhấn vào ô slot (hộp hoặc hàng đội hình): đang nhấc bằng bàn phím thì đặt xuống, không thì bắt đầu nhấn (kéo được)
  pressSlot(slot: PcSlot, p: Pointer) {
    if (this.locked) return;
    if (slot.area !== 'trash' && !this.hidden(slot)) this.setCursor(slot);
    if (this.held) {
      this.dropHeld(slot);
      return;
    }
    // monOf có Pokémon: không phải thùng rác. Nhớ hộp lúc nhấn: tới lúc bắt đầu kéo / thả chuột có thể đã sang hộp khác
    // (lăn chuột, ◀ ▶, gõ tìm), vẫn phải lấy đúng Pokémon đã nhấn
    if (this.shownMon(slot)) this.press = { slot: { ...slot, page: this.page } as MonCell, x: p.x, y: p.y, ghost: null };
  }

  // ---------- Khung cố định: nền, tiêu đề, ◀ ▶, thùng rác, ô bấm ----------

  buildBase() {
    const { scene } = this;
    const add = (o: Phaser.GameObjects.GameObject) => this.container.add(o);
    const g = scene.add.graphics();
    add(g);
    // Khung ngoài than chì, viền sáng mép trên
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(PANEL.x + 2, PANEL.y + 5, PANEL.w, PANEL.h, 12);
    g.fillStyle(C.frame);
    g.fillRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
    g.lineStyle(2, C.edge);
    g.strokeRoundedRect(PANEL.x + 1, PANEL.y + 1, PANEL.w - 2, PANEL.h - 2, 12);
    // Dải tiêu đề
    g.fillStyle(C.head);
    g.fillRoundedRect(PANEL.x + 4, PANEL.y + 4, PANEL.w - 8, HEAD_H - 4, { tl: 10, tr: 10, bl: 3, br: 3 });
    g.lineStyle(1, C.shine, 0.6);
    g.lineBetween(PANEL.x + 12, PANEL.y + 5, PANEL.x + PANEL.w - 12, PANEL.y + 5);
    drawPcIcon(g, PANEL.x + 30, PANEL.y + HEAD_H / 2 + 2);
    add(scene.add.text(PANEL.x + 52, PANEL.y + HEAD_H / 2 + 2, 'Hộp Pokémon', textStyle(21, '#ffffff', {
      fontStyle: 'bold', shadow: { offsetX: 0, offsetY: 2, color: '#000000', blur: 0, fill: true },
    })).setOrigin(0, 0.5));
    // Nền lõm chứa lưới
    g.fillStyle(C.body);
    g.fillRoundedRect(BODY.x, BODY.y, BODY.w, BODY.h, 8);
    g.lineStyle(1, C.bodyEdge);
    g.strokeRoundedRect(BODY.x + 0.5, BODY.y + 0.5, BODY.w - 1, BODY.h - 1, 8);
    // ◀ ▶ hai đầu hàng tab
    for (const a of ARROWS) {
      g.fillStyle(C.tab);
      g.fillRoundedRect(a.x, a.y, a.w, a.h, 6);
      g.lineStyle(1, C.tabEdge);
      g.strokeRoundedRect(a.x + 0.5, a.y + 0.5, a.w - 1, a.h - 1, 6);
      const cx = a.x + a.w / 2;
      const cy = a.y + a.h / 2;
      g.fillStyle(0xd8dce6);
      g.fillTriangle(cx - 5 * a.dir, cy - 7, cx - 5 * a.dir, cy + 7, cx + 6 * a.dir, cy);
      const zone = scene.add.zone(a.x, a.y, a.w, a.h).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => !this.locked && this.turnPage(a.dir));
      add(zone);
    }
    // Thùng rác góc dưới phải
    g.fillStyle(0x3a2428);
    g.fillRoundedRect(TRASH.x, TRASH.y, TRASH.w, TRASH.h, 8);
    g.lineStyle(1.5, 0x8a4048);
    g.strokeRoundedRect(TRASH.x + 0.5, TRASH.y + 0.5, TRASH.w - 1, TRASH.h - 1, 8);
    drawTrashCan(g, TRASH.x + TRASH.w / 2, TRASH.y + TRASH.h / 2 + 2);
    closeButton(scene, PANEL.x + PANEL.w - 26, PANEL.y + HEAD_H / 2 + 2, () => !this.locked && !this.press && this.close(), 28).forEach(add);
    // Ô bấm cho từng ô hộp / thùng rác (hàng đội hình: cột đội hình góc trái, xem party.hooks)
    const slots: PcSlot[] = [...Array.from({ length: BOX_SLOTS }, (_, k): PcSlot => ({ area: 'box', k })), { area: 'trash', k: 0 }];
    for (const slot of slots) {
      const r = slotRect(slot);
      const zone = scene.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h).setInteractive({ useHandCursor: slot.area !== 'trash' });
      zone.on('pointerover', () => !this.locked && !this.press && slot.area !== 'trash' && !this.hidden(slot) && this.setCursor(slot));
      zone.on('pointerout', () => this.leaveSlot(slot));
      zone.on('pointerdown', (p: Pointer) => this.pressSlot(slot, p));
      add(zone);
    }
  }

  // Ô tìm kiếm trên dải tiêu đề (vẽ lại khi gõ / bật tắt ô nhập)
  drawHead() {
    const { scene } = this;
    this.head.removeAll(true);
    this.caretTween?.remove();
    const { x: fx, y: fy, w: fw, h: fh } = SEARCH;
    const g = scene.add.graphics();
    g.fillStyle(C.field);
    g.fillRoundedRect(fx, fy, fw, fh, 5);
    g.lineStyle(1, this.query || this.searchInput ? C.gold : C.fieldEdge);
    g.strokeRoundedRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1, 5);
    // nút ✕ xoá chữ (mờ khi chưa có chữ)
    const bs = fh - 10;
    const bx = fx + fw - bs - 5;
    const by = fy + 5;
    g.fillStyle(this.query ? 0xe8e8ec : 0x80848e);
    g.fillRoundedRect(bx, by, bs, bs, 3);
    g.lineStyle(2, 0x2a2c32);
    const d = bs * 0.24;
    g.lineBetween(bx + bs / 2 - d, by + bs / 2 - d, bx + bs / 2 + d, by + bs / 2 + d);
    g.lineBetween(bx + bs / 2 - d, by + bs / 2 + d, bx + bs / 2 + d, by + bs / 2 - d);
    this.head.add(g);
    const text = scene.add.text(fx + 9, fy + fh / 2, this.query || 'Tìm kiếm..', textStyle(14, this.query ? '#ffffff' : '#4aaee0', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    fitText(text, bx - fx - 14, 0.7);
    this.head.add(text);
    // Bấm vào ô mới gõ được (ô nhập HTML để gõ tiếng Việt, điện thoại hiện bàn phím)
    const field = scene.add.zone(fx, fy, bx - fx - 2, fh).setOrigin(0).setInteractive({ useHandCursor: true });
    field.on('pointerdown', (p: Pointer, lx: number, ly: number, e: Phaser.Types.Input.EventData) => {
      e?.stopPropagation();
      scene.time.delayedCall(0, () => !this.closed && this.focusSearch());
    });
    this.head.add(field);
    if (this.searchInput) {
      const caret = scene.add.rectangle(this.query ? text.x + text.displayWidth + 2 : text.x - 2, fy + fh / 2, 2, 16, C.gold);
      this.head.add(caret);
      this.caretTween = scene.tweens.add({ targets: caret, alpha: 0, duration: 450, yoyo: true, repeat: -1, ease: 'Stepped' });
    }
    const clear = scene.add.zone(bx + bs / 2, by + bs / 2, bs + 6, fh).setInteractive({ useHandCursor: true });
    clear.on('pointerdown', (p: Pointer, lx: number, ly: number, e: Phaser.Types.Input.EventData) => {
      e?.stopPropagation();
      if (this.query) scene.time.delayedCall(0, () => !this.closed && this.setQuery(''));
    });
    this.head.add(clear);
    // Vẽ lại sau khi cửa sổ đã ghim: ghim các phần mới (vùng bấm đúng chỗ khi camera bản đồ trôi)
    fixToCamera(this.head);
  }

  // Ô nhập HTML trong suốt đè đúng chỗ ô tìm kiếm. Enter / Esc / bấm ra chỗ khác thì thôi gõ (chữ đã gõ vẫn giữ)
  focusSearch() {
    if (this.searchInput) return this.searchInput.focus();
    const { scene } = this;
    const input = document.createElement('input');
    input.type = 'text';
    input.enterKeyHint = 'search';
    input.value = this.query;
    input.maxLength = MAX_QUERY;
    input.autocomplete = 'off';
    const r = scene.game.canvas.getBoundingClientRect();
    const k = r.width / scene.scale.width;
    // Chỗ ô nhập trên màn hình game (cửa sổ đã dời, đã co)
    const box = this.win.screen({ x: SEARCH.x + 8, y: SEARCH.y, w: SEARCH.w - SEARCH.h - 12, h: SEARCH.h });
    Object.assign(input.style, {
      position: 'fixed', left: `${r.left + box.x * k}px`, top: `${r.top + box.y * k}px`,
      width: `${box.w * k}px`, height: `${box.h * k}px`, fontSize: `${14 * this.win.scale * k}px`, zIndex: 30, boxSizing: 'border-box',
      border: '0', outline: 'none', background: 'transparent', color: 'transparent', caretColor: 'transparent', padding: '0',
    });
    input.addEventListener('input', () => this.setQuery(input.value));
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.key === 'Enter' || e.key === 'Escape') input.blur();
    });
    input.addEventListener('keyup', (e) => e.stopPropagation());
    input.addEventListener('blur', () => this.blurSearch());
    this.searchInput = input;
    document.body.appendChild(input);
    input.focus();
    this.drawHead();
  }

  blurSearch() {
    const input = this.searchInput;
    if (!input) return;
    this.searchInput = null;
    input.remove();
    if (!this.closed) this.drawHead();
  }

  // Gõ tìm: hộp đang xem không có con nào khớp thì sang hộp đầu tiên có
  setQuery(q: string) {
    const next = q.slice(0, MAX_QUERY);
    // Ô nhập HTML có thể vẫn đang focus (bấm ✕ trên canvas không làm mất focus): đồng bộ để gõ tiếp không nối vào chữ cũ
    if (this.searchInput && this.searchInput.value !== next) this.searchInput.value = next;
    if (next === this.query) return;
    this.query = next;
    if (searchKey(next) && !this.pageHasMatch(this.page)) {
      const hit = Array.from({ length: boxCount() }, (_, i) => i).find((i) => this.pageHasMatch(i));
      if (hit !== undefined) this.page = hit;
    }
    this.drawHead();
    this.render();
  }

  matches(mon: Monster | null) {
    return Boolean(mon) && (!searchKey(this.query) || matchesQuery(mon!.name, this.query)); // Boolean(mon) đã kiểm tra
  }

  pageHasMatch(page: number) {
    for (let k = 0; k < BOX_SLOTS; k++) if (this.matches(state.storage[page * BOX_SLOTS + k])) return true;
    return false;
  }

  // ---------- Vẽ nội dung ----------

  // Chỉ số trong state.storage / state.party của ô slot (hộp đang xem)
  posOf(slot: MonCell): MonSlot {
    return { area: slot.area, i: slot.area === 'box' ? this.page * BOX_SLOTS + slot.k : slot.k };
  }

  // Vị trí lưu trữ của ô đã nhấn chuột (pressSlot ghi hộp lúc nhấn vào slot.page)
  pressPos(slot: MonCell): MonSlot {
    return { area: slot.area, i: slot.area === 'box' ? slot.page! * BOX_SLOTS + slot.k : slot.k };
  }

  monOf(slot: PcSlot) {
    return slot.area === 'trash' ? null : monAt(this.posOf(slot));
  }

  // Đang tìm mà ô hộp có Pokémon không khớp: ô bị ẩn (không vẽ, không bấm, không thả vào được)
  hidden(slot: PcSlot) {
    if (slot.area !== 'box' || !searchKey(this.query)) return false;
    const mon = this.monOf(slot);
    return Boolean(mon) && !this.matches(mon);
  }

  // Pokémon đang hiện ở ô (ô bị ẩn khi tìm: null)
  shownMon(slot: PcSlot) {
    return this.hidden(slot) ? null : this.monOf(slot);
  }

  render() {
    const { scene } = this;
    this.content.removeAll(true);
    this.page = Phaser.Math.Clamp(this.page, 0, boxCount() - 1);
    this.renderTabs();
    const lifted = this.press?.ghost ? this.press.slot : this.held;
    const isLifted = (slot: PcSlot) => lifted && lifted.area === slot.area && lifted.k === slot.k && (slot.area !== 'box' || lifted.page === this.page);
    // Con trỏ đang ở ô vừa bị ẩn (gõ tìm): bỏ con trỏ
    if (this.cursor && this.hidden(this.cursor)) this.cursor = null;
    const g = scene.add.graphics();
    this.content.add(g);
    // Nền trơn, không kẻ ô trống (ô trống vẫn là chỗ thả: viền con trỏ / chỗ thả hiện khi rê, kéo tới). Đang tìm: chỉ vẽ con
    // khớp (không con nào khớp thì bảng rỗng)
    for (let k = 0; k < BOX_SLOTS; k++) {
      const slot: PcSlot = { area: 'box', k };
      const mon = this.shownMon(slot);
      if (mon) this.drawCard(g, mon, slotRect(slot), Boolean(isLifted(slot)));
    }
    fixToCamera(this.content);
    this.drawCursor();
  }

  // Thẻ Pokémon: ô hình bên trái, tên, cấp; giới tính góc dưới phải. Trong ô hình: chữ "S" vàng góc trên trái nếu shiny
  // (ui/shinyMark.ts), dấu thẻ vàng vạch đỏ góc dưới phải nếu đang cầm đồ (ui/heldMark.ts) như cột đội hình
  drawCard(g: Phaser.GameObjects.Graphics, mon: Monster, r: Rect, dim: boolean) {
    const { scene } = this;
    const add = (o: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.AlphaSingle) => this.content.add(o.setAlpha(dim ? 0.3 : o.alpha));
    g.fillStyle(C.cell, dim ? 0.45 : 1);
    g.fillRoundedRect(r.x, r.y, r.w, r.h, 6);
    g.lineStyle(1, C.cellEdge, dim ? 0.45 : 1);
    g.strokeRoundedRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 6);
    g.fillStyle(C.iconBox, dim ? 0.45 : 1);
    g.fillRoundedRect(r.x + 4, r.y + 4, r.h - 8, r.h - 8, 5);
    const key = pixelMon(scene, mon.speciesId, '', 28, mon.shiny);
    const fainted = mon.hp <= 0;
    add(fitMon(scene.add.image(r.x + r.h / 2, r.y + r.h / 2, key), r.h - 12).setAlpha(fainted ? 0.5 : 1));
    const tx = r.x + r.h + 2;
    const name = scene.add.text(tx, r.y + 9, mon.name, textStyle(15, fainted ? '#9aa2b4' : '#ffffff', { fontStyle: 'bold' }));
    fitText(name, r.x + r.w - tx - 6, 0.7);
    add(name);
    add(scene.add.text(tx, r.y + 31, `Lv ${mon.level}`, textStyle(13, '#b8c0d0', { fontStyle: 'bold' })));
    if (mon.shiny) add(shinyMark(scene, r.x + 7, r.y + 4, 13));
    if (mon.gender) {
      const s = 15;
      const gx = r.x + r.w - s - 4;
      const gy = r.y + r.h - s - 4;
      const box = scene.add.graphics();
      box.fillStyle(mon.gender === 'female' ? 0xd04858 : 0x3a78d8);
      box.fillRoundedRect(gx, gy, s, s, 3);
      add(box);
      add(scene.add.text(gx + s / 2, gy + s / 2, GENDER[mon.gender].symbol, textStyle(11, '#ffffff', { fontStyle: 'bold' })).setOrigin(0.5));
    }
    if (mon.heldItem) {
      add(heldMark(scene, r.x + r.h - 11, r.y + r.h - 11, 9));
    }
  }

  // Số Pokémon trong hộp page
  boxFill(page: number) {
    let n = 0;
    for (let k = 0; k < BOX_SLOTS; k++) if (state.storage[page * BOX_SLOTS + k]) n++;
    return n;
  }

  // Hàng tab: cuộn để tab đang xem luôn hiện. Đáy tab: thanh tiến độ số Pokémon trong hộp. Đang tìm: chấm vàng trên tab có
  // Pokémon khớp
  renderTabs() {
    const { scene } = this;
    const boxes = boxCount();
    if (this.page < this.tabStart) this.tabStart = this.page;
    if (this.page >= this.tabStart + TABS.shown) this.tabStart = this.page - TABS.shown + 1;
    this.tabStart = Phaser.Math.Clamp(this.tabStart, 0, Math.max(0, boxes - TABS.shown));
    const searching = Boolean(searchKey(this.query));
    const g = scene.add.graphics();
    this.content.add(g);
    for (let i = 0; i < Math.min(TABS.shown, boxes); i++) {
      const page = this.tabStart + i;
      const r = tabRect(i);
      const on = page === this.page;
      g.fillStyle(on ? C.tabOn : C.tab);
      g.fillRoundedRect(r.x, r.y, r.w, r.h, 6);
      g.lineStyle(1, on ? C.tabOnEdge : C.tabEdge);
      g.strokeRoundedRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 6);
      if (on) {
        g.fillStyle(0xffffff, 0.14);
        g.fillRoundedRect(r.x + 2, r.y + 2, r.w - 4, r.h / 2 - 2, { tl: 5, tr: 5, bl: 0, br: 0 });
      }
      // Thanh tiến độ mảnh ở đáy tab (chỉ hộp có Pokémon): rãnh tối, phần đã có Pokémon xanh dương, đầy hộp thì vàng
      const fill = this.boxFill(page);
      const bw = r.w - 14;
      const bx = r.x + 7;
      const by = r.y + r.h - 6;
      if (fill > 0) {
        g.fillStyle(0x000000, 0.45);
        g.fillRoundedRect(bx, by, bw, 3, 1.5);
        g.fillStyle(fill >= BOX_SLOTS ? C.gold : on ? 0x9ad0ff : 0x4aaee0);
        g.fillRoundedRect(bx, by, Math.max(3, (bw * fill) / BOX_SLOTS), 3, 1.5);
      }
      if (searching && this.pageHasMatch(page)) {
        g.fillStyle(C.gold);
        g.fillCircle(r.x + r.w - 7, r.y + 7, 3.5);
      }
      this.content.add(scene.add.text(r.x + r.w / 2, r.y + r.h / 2 - 2, `Hộp ${page + 1}`, textStyle(14, on ? '#ffffff' : '#c8cede', { fontStyle: 'bold' })).setOrigin(0.5));
      const zone = scene.add.zone(r.x, r.y, r.w, r.h).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => !this.locked && this.goPage(page));
      this.content.add(zone);
    }
  }

  // Viền con trỏ (vàng), ô sắp thả (xanh) hoặc thùng rác (đỏ) khi đang kéo
  drawCursor() {
    const g = this.cursorG;
    g.clear();
    const ring = (slot: PcSlot, color: number, width = 3) => {
      const r = slotRect(slot);
      g.lineStyle(width, color);
      g.strokeRoundedRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 8);
    };
    const target = this.press?.ghost ? this.press.target : null;
    const shown = target ?? this.cursor;
    if (shown && shown.area !== 'party') ring(shown, target ? (target.area === 'trash' ? DANGER : DROP) : this.held ? DROP : ACCENT);
    // Hàng đội hình: sáng viền ngay trên cột đội hình góc trái
    const lifted = this.press?.ghost ? this.press.slot : this.held;
    this.party.mark({
      cursor: !target && !this.held && this.cursor?.area === 'party' ? this.cursor.k : -1,
      target: target?.area === 'party' ? target.k : !target && this.held && this.cursor?.area === 'party' ? this.cursor.k : -1,
      lifted: lifted?.area === 'party' ? lifted.k : -1,
    });
  }

  get heldMon() {
    if (!this.held) return null;
    return monAt({ area: this.held.area, i: this.held.area === 'box' ? this.held.page * BOX_SLOTS + this.held.k : this.held.k });
  }

  setCursor(slot: PcSlot) {
    if (this.cursor && this.cursor.area === slot.area && this.cursor.k === slot.k) return;
    this.cursor = { area: slot.area, k: slot.k };
    this.drawCursor();
  }

  // Chuột rời ô slot: bỏ viền con trỏ (trừ khi đang kéo / đang nhấc bằng bàn phím: con trỏ là chỗ sắp đặt xuống)
  leaveSlot(slot: PcSlot) {
    if (this.press?.ghost || this.held || !this.cursor) return;
    if (this.cursor.area !== slot.area || this.cursor.k !== slot.k) return;
    this.cursor = null;
    this.drawCursor();
  }

  goPage(page: number) {
    const next = Phaser.Math.Clamp(page, 0, boxCount() - 1);
    if (next === this.page) return;
    this.page = next;
    this.render();
  }

  turnPage(dir: number) {
    this.goPage(this.page + dir);
  }

  // Báo nhỏ ở góc dưới trái (không mở hộp thoại): lỗi nền đỏ, ok: nền xanh
  note(text: string, ok = false) {
    this.noteText?.destroy();
    this.noteTimer?.remove();
    this.noteText = this.scene.add.text(NOTE.x + NOTE.w / 2, NOTE.y + NOTE.h / 2, text, textStyle(14, '#ffffff', {
      fontStyle: 'bold', backgroundColor: ok ? 'rgba(40,140,90,0.97)' : 'rgba(200,64,64,0.97)', padding: { x: 10, y: 6 }, align: 'center',
      fixedWidth: NOTE.w, wordWrap: { width: NOTE.w - 20, useAdvancedWrap: true },
    })).setOrigin(0.5).setScrollFactor(0).setDepth(this.depth + 0.5);
    this.container.add(this.noteText);
    this.noteTimer = this.scene.time.delayedCall(2200, () => this.noteText?.destroy());
  }

  // ---------- Kéo thả ----------

  // Ô dưới con trỏ p (hộp / hàng đội hình ở cột góc trái / thùng rác), hoặc null
  slotAt(p: Pointer): PcSlot | null {
    const { x: px, y: py } = this.pt(p);
    const col = Math.floor((px - GRID.x + GRID.gap / 2) / (GRID.cw + GRID.gap));
    const row = Math.floor((py - GRID.y + GRID.gap / 2) / (GRID.ch + GRID.gap));
    if (inside(BODY, px, py) && col >= 0 && col < GRID.cols && row >= 0 && row < GRID.rows) {
      const slot: PcSlot = { area: 'box', k: row * GRID.cols + col };
      // Ô của con bị ẩn khi tìm: không thả vào được (thả vào là đổi chỗ với con không nhìn thấy)
      return this.hidden(slot) ? null : slot;
    }
    const k = this.party.slotAt(p.x, p.y, true);
    if (k >= 0) return { area: 'party', k };
    if (inside(TRASH, px, py)) return { area: 'trash', k: 0 };
    return null;
  }

  // Đang kéo: con trỏ trên tab nào (trang) / mũi tên nào (± 1), hoặc null
  pageAt(p: Pointer) {
    const { x, y } = this.pt(p);
    for (let i = 0; i < Math.min(TABS.shown, boxCount()); i++) if (inside(tabRect(i), x, y)) return this.tabStart + i;
    const a = ARROWS.find((r) => inside(r, x, y));
    return a ? this.page + a.dir : null;
  }

  dragMove(p: Pointer) {
    const press = this.press;
    if (!press || this.locked) return;
    if (!press.ghost) {
      if (Math.hypot(p.x - press.x, p.y - press.y) < DRAG_START) return;
      // Pokémon ở ô đã nhấn, theo hộp lúc nhấn (không phải hộp đang xem)
      press.mon = monAt(this.pressPos(press.slot));
      if (!press.mon) {
        // ô đã trống từ lúc nhấn: thôi kéo
        this.press = null;
        return;
      }
      const key = pixelMon(this.scene, press.mon.speciesId, '', 28, press.mon.shiny);
      press.ghost = fitMon(this.scene.add.image(p.x, p.y, key), 60).setScrollFactor(0).setDepth(this.opts.ghostDepth ?? this.depth + 1);
      this.render();
    }
    press.ghost.setPosition(p.x, p.y - 6);
    // Giữ trên tab / ◀ ▶ một lúc thì sang hộp đó (mang Pokémon sang hộp khác)
    const page = this.pageAt(p);
    const flip = page !== null && page !== this.page ? page : null;
    if (flip !== this.flipTo) {
      this.flipTimer?.remove();
      this.flipTimer = null;
      this.flipTo = flip;
      if (flip !== null) {
        this.flipTimer = this.scene.time.delayedCall(450, () => {
          this.flipTimer = null;
          this.flipTo = null;
          if (this.press?.ghost) this.goPage(flip);
        });
      }
    }
    const target = this.slotAt(p);
    const same = target && press.target && target.area === press.target.area && target.k === press.target.k;
    if (!same) {
      press.target = target;
      this.drawCursor();
    }
  }

  async dragEnd(p: Pointer) {
    const press = this.press;
    if (!press) return;
    this.press = null;
    this.flipTimer?.remove();
    this.flipTimer = null;
    this.flipTo = null;
    // Chỉ bấm (không kéo): con trỏ đã chuyển tới ô đó, mở cửa sổ chi tiết Pokémon (như bấm ở cột đội hình)
    if (!press.ghost) {
      const pos = this.pressPos(press.slot);
      this.opts.inspect?.(pos.area === 'box' ? { box: pos.i } : pos.i);
      return;
    }
    press.ghost.destroy();
    const target = this.slotAt(p);
    const from = this.pressPos(press.slot);
    if (target && target.area !== 'trash') this.cursor = target;
    this.render();
    if (target) await this.drop(from, target);
  }

  // Bàn phím: Enter nhấc Pokémon ở con trỏ, Enter lần nữa đặt xuống ô con trỏ
  async dropHeld(slot: PcSlot) {
    const held = this.held!; // chỉ gọi khi đang nhấc
    this.held = null;
    const from: MonSlot = { area: held.area, i: held.area === 'box' ? held.page * BOX_SLOTS + held.k : held.k };
    await this.drop(from, slot);
  }

  async drop(from: MonSlot, slot: PcSlot) {
    if (slot.area === 'trash') {
      await this.release(from);
      return;
    }
    const error = moveMon(from, this.posOf(slot));
    if (error) this.note(error);
    else this.opts.onChange?.();
    this.render();
  }

  async release(from: MonSlot) {
    const mon = monAt(from)!; // chỉ dùng khi releaseProblem không báo lỗi (ô có Pokémon)
    const problem = releaseProblem(from);
    if (problem) {
      this.note(problem);
      this.render();
      return;
    }
    this.locked = true;
    const yes = await this.opts.ask(`Thả ${mon.name}? Pokémon được thả sẽ mất vĩnh viễn!`);
    if (yes) {
      const { held, kept } = releaseMon(from);
      this.opts.onChange?.();
      // Báo ở tab Hệ thống (khung góc phải dưới), không mở hộp thoại
      logSystem(`${mon.name} (Lv${mon.level}) đã được thả về tự nhiên.`);
      if (held && kept) logSystem(`${ITEMS[held].name} mà ${mon.name} đang cầm đã được trả vào túi.`, 'good');
      if (held && !kept) logSystem(`Túi đã đầy ${ITEMS[held].name}, không cất được món ${mon.name} đang cầm.`, 'warn');
      this.note(`Đã thả ${mon.name}`, true);
    }
    this.locked = false;
    if (!this.closed) this.render();
  }

  // ---------- Bàn phím ----------

  onKey(e: KeyboardEvent) {
    if (this.locked || this.press) return;
    // Phím quay lại chỉ thả Pokémon đang cầm; hộp PC chỉ đóng bằng nút ✕
    if (isCancel(e)) {
      if (this.held) {
        this.held = null;
        this.render();
      }
      return;
    }
    if (e.code === 'KeyQ' || e.code === 'PageUp') return this.turnPage(-1);
    if (e.code === 'KeyE' || e.code === 'PageDown') return this.turnPage(1);
    if (isConfirm(e)) {
      const slot = this.cursor;
      if (!slot || this.hidden(slot)) return;
      if (this.held) this.dropHeld(slot);
      else if (slot.area !== 'trash' && this.shownMon(slot)) {
        this.held = { ...slot, page: this.page };
        this.render();
      }
      return;
    }
    // không có hướng (null): tra khoá 'null' -> undefined
    const dir = ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as Partial<Record<Facing, number[]>>)[directionOf(e) as Facing];
    if (!dir) return;
    // Chưa có con trỏ: phím hướng đầu tiên đặt con trỏ ở ô đầu hộp (hộp chưa có Pokémon: con đầu đội hình)
    this.cursor = this.cursor ? this.stepCursor(this.cursor, dir) : { area: state.storage.some(Boolean) ? 'box' : 'party', k: 0 };
    this.drawCursor();
  }

  // Cột đội hình nằm bên trái hộp (cột góc trái màn hình), thùng rác góc dưới phải lưới
  stepCursor(cur: PcSlot, [dx, dy]: number[]): PcSlot {
    const { area, k } = cur;
    // Hàng cuối của cột đội hình con trỏ tới được: con cuối, hoặc ô trống ngay sau nếu đang nhấc Pokémon từ hộp
    const lastParty = Math.min(PARTY_SIZE - 1, Math.max(0, state.party.length - (this.held?.area === 'box' ? 0 : 1)));
    if (area === 'box') {
      const col = k % GRID.cols;
      const row = Math.floor(k / GRID.cols);
      if (dx < 0 && col === 0) return { area: 'party', k: Math.min(lastParty, row) };
      if (dy > 0 && row === GRID.rows - 1) return { area: 'trash', k: 0 };
      const c = Phaser.Math.Clamp(col + dx, 0, GRID.cols - 1);
      const r = Phaser.Math.Clamp(row + dy, 0, GRID.rows - 1);
      return { area, k: r * GRID.cols + c };
    }
    if (area === 'party') {
      if (dx > 0) return { area: 'box', k: Math.min(GRID.rows - 1, k) * GRID.cols };
      return { area, k: Phaser.Math.Clamp(k + dy, 0, lastParty) };
    }
    if (dy < 0) return { area: 'box', k: (GRID.rows - 1) * GRID.cols + GRID.cols - 1 };
    if (dx < 0) return { area: 'party', k: lastParty };
    return cur;
  }
}

// Biểu tượng Hộp Pokémon trên dải tiêu đề: Poké Ball nhỏ (tâm cx, cy)
function drawPcIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
  g.fillStyle(0x15171b);
  g.fillCircle(cx, cy, 13);
  g.fillStyle(0xe04848);
  g.slice(cx, cy, 11, Math.PI, 0, false);
  g.fillPath();
  g.fillStyle(0xf4f4f0);
  g.slice(cx, cy, 11, 0, Math.PI, false);
  g.fillPath();
  g.fillStyle(0x15171b);
  g.fillRect(cx - 11, cy - 1.5, 22, 3);
  g.fillCircle(cx, cy, 4.5);
  g.fillStyle(0xf4f4f0);
  g.fillCircle(cx, cy, 2.5);
}

// Thùng rác nhỏ vẽ bằng code (tâm cx, cy)
function drawTrashCan(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
  g.fillStyle(0xd05050);
  g.fillRoundedRect(cx - 10, cy - 8, 20, 21, 3);
  g.fillStyle(0xb03c3c);
  g.fillRoundedRect(cx - 13, cy - 13, 26, 5, 2);
  g.fillRect(cx - 4, cy - 16, 8, 4);
  g.fillStyle(0xf0b0b0);
  for (const dx of [-5, 0, 5]) g.fillRect(cx + dx - 1, cy - 4, 2, 13);
}
