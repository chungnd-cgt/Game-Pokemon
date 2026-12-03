// Người chơi khác đi lại (scenes/worldPlayers.ts): tin 'move' (online/presence.ts) gồm chỗ đứng mới + path (các ô đã đi
// qua). Đổi thành danh sách bước để đi từng ô một: { x, y } là bước sang ô kề bên, { x, y, jump: true } là hiện luôn ở ô
// đó (vào cửa, dịch chuyển, lỡ mất tin nên hụt đoạn giữa).

import type { Facing } from '../types/domain.ts';

/** Ô trên bản đồ */
export interface Cell {
  x: number;
  y: number;
}
/** Một bước đi: sang ô kề bên, hoặc hiện luôn ở ô đó (jump) */
export interface Step extends Cell {
  jump?: boolean;
}
/** Tin bước đi (đã làm sạch: game/remotePlayer.ts cleanMove): chỗ đứng mới + các ô đã đi qua [x, y] */
export interface MoveMsg extends Cell {
  path?: [number, number][];
}

const FILL_MAX = 4; // tin không có path (bản cũ / chỗ đứng trong presence): xa tới chừng này ô thì tự đi thẳng tới

const isCell = (c: Partial<Cell> | null | undefined): c is Cell => Boolean(c && Number.isInteger(c.x) && Number.isInteger(c.y));
const dist = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Đi từ a tới b theo hàng ngang trước rồi dọc (không gồm a)
function fill(a: Cell, b: Cell) {
  const out: Cell[] = [];
  let { x, y } = a;
  while (x !== b.x) out.push({ x: (x += Math.sign(b.x - x)), y });
  while (y !== b.y) out.push({ x, y: (y += Math.sign(b.y - y)) });
  return out;
}

// from: ô đã biết lần cuối của người đó. msg: { x, y, path?: [[x, y], ...] }. Trả về các bước tiếp theo
export function planSteps(from: Cell | null | undefined, msg: MoveMsg) {
  const hasPath = Array.isArray(msg.path);
  const cells = [...(hasPath ? msg.path! : []).map((p) => ({ x: p?.[0], y: p?.[1] })), { x: msg.x, y: msg.y }].filter(isCell);
  const steps: Step[] = [];
  let last: Cell | null | undefined = from;
  for (const c of cells) {
    if (!isCell(last)) steps.push({ ...c, jump: true });
    else {
      const d = dist(last, c);
      if (d === 0) continue;
      if (d === 1) steps.push({ x: c.x, y: c.y });
      else if (!hasPath && d <= FILL_MAX) steps.push(...fill(last, c));
      else steps.push({ x: c.x, y: c.y, jump: true });
    }
    last = c;
  }
  return steps;
}

// Hàng đợi bước quá dài (mạng chập chờn, tin đến dồn): bỏ bớt, hiện luôn ở gần cuối rồi đi nốt vài bước.
// max: chừng 2 tin (worldPlayers.js tính theo batchSteps), mặc định ứng với đi bộ, gửi mỗi 500ms
export function trimQueue(queue: Step[], max = 10, keep = 3): Step[] {
  if (queue.length <= max) return queue;
  const rest = queue.slice(-keep);
  return [{ ...rest[0], jump: true }, ...rest.slice(1)];
}

// Nhịp gửi theo số người khác trong bản đồ (online/presence.ts). Broadcast tới cả kênh nên số tin tăng theo bình phương số
// người (n người cùng đi -> n × (n - 1) lượt nhận): đông thì gửi thưa hơn, mỗi tin chở nhiều ô hơn (path), bên nhận vẫn đi
// đúng từng ô, chỉ trễ hơn chút.
//  - gap: ms giữa hai tin bước đi. Đi nhanh nhất ~90ms/ô -> 1000ms ~11 ô/tin, vừa MAX_TRAIL
//  - track: ms đứng yên rồi mới cập nhật chỗ đứng vào presence (tin presence chở cả diện mạo, nặng hơn tin bước đi;
//    tin bước đi đã có chỗ đứng, presence chỉ để người vào sau thấy đúng chỗ). Luôn > gap: tin bước đi cuối gửi xong trước
const CROWD = [
  { others: 6, gap: 1000, track: 4000 }, // 7 người trở lên
  { others: 3, gap: 750, track: 2500 }, // 4–6 người
  { others: 1, gap: 500, track: 1500 }, // 2–3 người
];
export const TRACK_ALONE = 2500;

export function crowdPace(others: number) {
  const tier = CROWD.find((t) => others >= t.others);
  return tier ? { gap: tier.gap, track: tier.track } : { gap: CROWD.at(-1)!.gap, track: TRACK_ALONE };
}

// Số bước một tin bước đi chở (tin gửi mỗi gap ms, mỗi bước stepMs ms)
export const batchSteps = (gap: number, stepMs: number) => Math.max(1, Math.ceil(gap / stepMs));

// Hướng mặt khi bước từ a sang b
export function stepFacing(a: Cell, b: Cell, fallback: Facing = 'down'): Facing {
  if (b.x > a.x) return 'right';
  if (b.x < a.x) return 'left';
  if (b.y > a.y) return 'down';
  if (b.y < a.y) return 'up';
  return fallback;
}
