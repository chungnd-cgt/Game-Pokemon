import type { ItemId, Monster } from '../types/domain.ts';
import { PARTY_SIZE, addItem, state } from './state.ts';

// Hệ thống lưu trữ Pokémon (PC): hộp (state.storage) và đội hình.
// Hộp: mảng các ô liên tiếp, BOX_SLOTS ô một hộp (ô i nằm ở hộp floor(i / BOX_SLOTS)); ô trống là null nên Pokémon nằm
// đúng ô đã thả.
// Đội hình luôn liền nhau (không có ô trống ở giữa).
// Vị trí: { area: 'box' | 'party', i } với i là chỉ số trong state.storage / state.party (ô trống: i >= độ dài hoặc null)

/** Ô trong hộp PC hoặc đội hình */
export type StorageArea = 'box' | 'party';
export interface MonSlot {
  area: StorageArea;
  i: number;
}

export const BOX_SLOTS = 35; // 5 cột x 7 hàng (ui/PcBox.ts)
export const MIN_BOXES = 30;
// Bản lưu cũ (chưa ghi boxSlots) xếp 30 ô một hộp
export const OLD_BOX_SLOTS = 30;
export const KEEP_ONE = 'Phải giữ lại trong đội ít nhất một Pokémon còn chiến đấu được!';

const listOf = (area: StorageArea): (Monster | null)[] => (area === 'box' ? state.storage : state.party);
export const monAt = ({ area, i }: MonSlot): Monster | null => listOf(area)[i] ?? null;
const healthy = (party: Monster[]) => party.some((m) => m.hp > 0);

// Bỏ các ô trống thừa ở cuối hộp
function trimBox() {
  while (state.storage.length && !state.storage[state.storage.length - 1]) state.storage.pop();
}

function setBox(i: number, mon: Monster | null) {
  while (state.storage.length < i) state.storage.push(null);
  state.storage[i] = mon;
  trimBox();
}

// Kéo Pokémon ở from thả vào to: thả lên con khác thì đổi chỗ; thả vào ô trống của hộp thì nằm đúng ô đó,
// vào ô trống của đội thì đứng cuối đội. Trả về null nếu xong, hoặc câu báo lỗi (không thay đổi gì)
export function moveMon(from: MonSlot, to: MonSlot): string | null {
  const mon = monAt(from);
  if (!mon || (from.area === to.area && from.i === to.i)) return null;
  const other = monAt(to);
  // Đội hình sau khi đổi: phải còn ít nhất một con chiến đấu được, không quá 6 con
  const party = state.party.slice();
  if (from.area === 'party' && to.area === 'box') {
    if (other) party[from.i] = other;
    else party.splice(from.i, 1);
  } else if (from.area === 'box' && to.area === 'party') {
    if (other) party[to.i] = mon;
    else if (party.length >= PARTY_SIZE) return `Đội hình đã đủ ${PARTY_SIZE} Pokémon.`;
    else party.push(mon);
  }
  if (!healthy(party)) return KEEP_ONE;
  if (from.area === 'party' && to.area === 'party') {
    if (other) [state.party[from.i], state.party[to.i]] = [other, mon];
    else state.party.push(...state.party.splice(from.i, 1));
  } else if (from.area === 'box' && to.area === 'box') {
    setBox(from.i, other);
    setBox(to.i, mon);
  } else if (from.area === 'party') {
    if (other) state.party[from.i] = other;
    else state.party.splice(from.i, 1);
    setBox(to.i, mon);
  } else {
    setBox(from.i, other);
    if (other) state.party[to.i] = mon;
    else state.party.push(mon);
  }
  return null;
}

// Thả được Pokémon ở from không (đội hình phải còn con chiến đấu được). Trả về câu báo lỗi hoặc null
export function releaseProblem(from: MonSlot) {
  if (!monAt(from)) return 'Không có Pokémon ở đó.';
  if (from.area === 'party' && !healthy(state.party.filter((_, i) => i !== from.i))) return KEEP_ONE;
  return null;
}

// Thả Pokémon (mất vĩnh viễn): đồ đang cầm cất vào túi. Trả về { mon, held, kept }
export function releaseMon(from: MonSlot): { mon: Monster; held: ItemId | null; kept: boolean } {
  const mon = monAt(from)!; // bên gọi đã kiểm tra releaseProblem (ô có Pokémon)
  if (from.area === 'box') setBox(from.i, null);
  else state.party.splice(from.i, 1);
  const held = mon.heldItem ?? null;
  const kept = held ? addItem(held) > 0 : false;
  mon.heldItem = null;
  return { mon, held, kept };
}

export const boxedCount = () => state.storage.filter(Boolean).length;

// Bản lưu xếp from ô một hộp -> BOX_SLOTS ô một hộp: Pokémon giữ đúng hộp và đúng thứ tự ô trong hộp (hộp to hơn thì
// thêm ô trống cuối hộp). Hộp nhỏ đi thì con thừa dồn sang ô trống sau cùng, không mất con nào
export function remapStorage(list: (Monster | null)[], from: number): (Monster | null)[] {
  if (!(from > 0) || from === BOX_SLOTS) return list;
  const out: (Monster | null)[] = [];
  const extra: Monster[] = [];
  list.forEach((mon, i) => {
    if (!mon) return;
    const k = i % from;
    if (k >= BOX_SLOTS) extra.push(mon);
    else out[Math.floor(i / from) * BOX_SLOTS + k] = mon;
  });
  for (const mon of extra) {
    const free = out.findIndex((m) => !m);
    out[free >= 0 ? free : out.length] = mon;
  }
  return Array.from(out, (m) => m ?? null);
}

// Số hộp: có sẵn MIN_BOXES hộp; đầy hết thì mở thêm hộp, luôn còn ô trống
export function boxCount() {
  const used = Math.ceil(state.storage.length / BOX_SLOTS);
  const n = Math.max(MIN_BOXES, used);
  return boxedCount() >= n * BOX_SLOTS ? n + 1 : n;
}
