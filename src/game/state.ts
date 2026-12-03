import type { PlayerCustom } from '../data/playerCustom.ts';
import { DEX_BY_SLUG } from '../data/pokedex.ts';
import { CURRENT_REGION } from '../data/regions.ts';
import type { Facing, Gender, ItemId, Monster, SpeciesId } from '../types/domain.ts';
import { healMonster } from './monster.ts';
import type { SafariState } from './safari.ts';

export const PARTY_SIZE = 6;
export const START_MONEY = 10000;
// Thua trận: mất 5% số tiền đang có, tối đa 25.000
export const BLACKOUT_RATE = 0.05;
export const BLACKOUT_MAX = 25000;
export const ITEM_MAX = 999; // mỗi loại vật phẩm giữ tối đa 999 cái

// Tên mặc định khi tài khoản không có tên đăng nhập (tên nhân vật = tên đăng nhập, scenes/TitleScene.ts)
export const DEFAULT_NAMES = { male: 'Khang', female: 'Linh' };

export interface PlayerInfo {
  name: string;
  gender: Gender;
  /** Diện mạo tự chọn: mã lựa chọn từng mục (data/playerCustom.ts). null / không có (bản lưu cũ): diện mạo mặc định */
  look?: PlayerCustom | null;
}

/** Trận đang đánh dở (lưu giữa trận). leveled: uid các Pokémon đã lên cấp trong trận */
export type PendingBattle =
  | { wild: true; leveled?: number[] }
  | { trainer: string; name: string; forfeit: boolean; leveled?: number[] };

/** Nơi hồi phục / về khi thua trận: chỗ đứng trên bản đồ + người hồi phục */
export interface RespawnSpot {
  map: string;
  x: number;
  y: number;
  facing: Facing;
  healer: string;
}

export interface RepelState {
  item: ItemId;
  steps: number;
}

export interface HallOfFameEntry {
  /** Thời điểm vô địch (ms) */
  at: number;
  team: { speciesId: SpeciesId; name: string; level: number; shiny: boolean }[];
}

/** Trạng thái người chơi (game/save.ts lưu / tải) */
export interface GameState {
  player: PlayerInfo;
  party: Monster[];
  /** Hộp PC: ô trống là null */
  storage: (Monster | null)[];
  /** id vật phẩm -> số lượng */
  bag: Record<ItemId, number>;
  money: number;
  /** Số thứ tự Pokédex đã gặp / đã bắt */
  dex: { seen: Set<number>; caught: Set<number> };
  defeatedTrainers: Set<string>;
  trainerRest: Record<string, number>;
  pendingBattle: PendingBattle | null;
  itemRespawn: Record<string, number>;
  hotbar: (ItemId | null)[];
  flags: Set<string>;
  berryTrees: Record<string, number>;
  repel: RepelState | null;
  /** Ván mới chưa có passDay (game/safari.ts bổ sung khi dùng) */
  safari: Omit<SafariState, 'passDay'> & Partial<Pick<SafariState, 'passDay'>>;
  lastCenter: RespawnSpot | null;
  badges: Set<string>;
  visited: Set<string>;
  hallOfFame: HallOfFameEntry[];
  evolved: number;
  tradesDone: Set<string>;
  playTime: number;
  startedAt: number | null;
}

function freshState(): GameState {
  return {
    // nhân vật chọn khi chơi mới: tên, giới tính ('male' | 'female') và diện mạo tự chọn
    // look = { hairStyle, hair, skin, outfit, eyes } (mã lựa chọn trong data/playerCustom.ts), null = mặc định
    player: { name: '', gender: 'male', look: null },
    party: [],
    storage: [], // hộp PC: Pokémon bắt thêm khi đội hình đã đủ; ô trống là null (xem game/storage.ts)
    bag: {},
    money: START_MONEY,
    // Pokédex: số thứ tự (1-151) của Pokémon đã gặp / đã bắt
    dex: { seen: new Set(), caught: new Set() },
    defeatedTrainers: new Set(),
    trainerRest: {}, // id trainer -> thời điểm (ms) đấu lại được (game/trainers.ts)
    pendingBattle: null, // trận đang đánh dở (lưu giữa trận): { wild } | { trainer, name, forfeit }
    itemRespawn: {}, // id đồ vật nhặt lại được (Rare Candy) -> thời điểm (ms) lại có
    hotbar: [null, null, null, null, null, null], // 6 ô phím tắt vật phẩm (ui/Hotbar.ts)
    flags: new Set(['gymTms']), // các mốc cốt truyện đã qua (gymTms: ván mới đã có sẵn, xem game/save.ts)
    berryTrees: {}, // id cây -> thời điểm (ms) cây ra quả lại; không có = đang có quả
    repel: null, // { item, steps }: Repel đang có hiệu lực, còn steps bước
    // Khu Safari (game/safari.ts): hạn (ms, giờ thật) của vé Safari, vé Safari Effort, gói 24 giờ; 0 = không có
    safari: { zoneUntil: 0, effortUntil: 0, passUntil: 0 },
    lastCenter: null, // nơi hồi phục gần nhất (Pokémon Center đã vào), null = ở nhà
    badges: new Set(), // huy hiệu gym đã nhận (data/badges.ts)
    visited: new Set(), // khu vực đã đặt chân tới (data/region.ts)
    hallOfFame: [], // các lần vô địch Liên minh: { at, team: [{ speciesId, name, level, shiny }] }
    evolved: 0, // số lần Pokémon của người chơi đã tiến hoá (Charmander -> Charmeleon -> Charizard = 2), hiện ở Pokédex
    tradesDone: new Set(), // id các giao dịch với người chơi khác đã nhận vào bản lưu (online/trade.ts): không nhận hai lần
    playTime: 0, // giây
    startedAt: Date.now(), // lúc bắt đầu chơi mới (ms, hiện trên Thẻ Huấn luyện viên); bản lưu cũ không có thì null
  };
}

// Trạng thái người chơi dùng chung giữa các scene
export const state: GameState = freshState();

// Chơi mới: xoá sạch trạng thái
export function resetState() {
  Object.assign(state, freshState());
}

export const blackoutLoss = (money: number) => Math.min(BLACKOUT_MAX, Math.floor(money * BLACKOUT_RATE));

// Tiền nhặt được khi hạ Pokémon hoang dã (không bắt): WILD_PRIZE x cấp, thấp hơn hẳn thắng nhà huấn luyện (prize x cấp)
export const WILD_PRIZE = 5;
export const wildPrize = (level: number) => WILD_PRIZE * Math.max(1, Math.floor(level || 1));

export const hasFlag = (flag: string) => state.flags.has(flag);

// Tên người chơi trong lời thoại (bản lưu cũ chưa đặt tên thì gọi chung là "bạn")
export const playerName = () => state.player?.name || 'Bạn';
export const setFlag = (flag: string) => state.flags.add(flag);

// OT (huấn luyện viên gốc): người đầu tiên có Pokémon này. Gắn lúc về tay người chơi lần đầu (bắt, được tặng); đổi cho
// người chơi khác vẫn giữ OT cũ (mon.ot đã có thì không đổi), chỉ mất khi thả Pokémon đi.
// mon.ball: loại bóng đã bắt (BattleScene đặt trước khi gọi); được tặng / nhận thì coi như Poké Ball
export function addCaught(mon: Monster): 'party' | 'storage' {
  mon.ot ??= playerName();
  mon.ball ??= 'ball';
  mon.region ??= CURRENT_REGION; // vùng bắt được (data/regions.ts)
  markCaught(mon.speciesId);
  if (state.party.length < PARTY_SIZE) {
    state.party.push(mon);
    return 'party';
  }
  // Vào ô trống đầu tiên của hộp PC
  const free = state.storage.indexOf(null);
  if (free >= 0) state.storage[free] = mon;
  else state.storage.push(mon);
  return 'storage';
}

// Đổi chỗ hai Pokémon trong đội (con đứng đầu đi theo người chơi và ra trận đầu tiên)
export function swapParty(a: number, b: number) {
  const { party } = state;
  if (a === b || !party[a] || !party[b]) return false;
  [party[a], party[b]] = [party[b], party[a]];
  return true;
}

export function markSeen(speciesId: SpeciesId) {
  state.dex.seen.add(DEX_BY_SLUG[speciesId].id);
}

export function markCaught(speciesId: SpeciesId) {
  markSeen(speciesId);
  state.dex.caught.add(DEX_BY_SLUG[speciesId].id);
}

// 'caught' | 'seen' | 'unknown'
export function dexStatus(dexId: number): 'caught' | 'seen' | 'unknown' {
  if (state.dex.caught.has(dexId)) return 'caught';
  if (state.dex.seen.has(dexId)) return 'seen';
  return 'unknown';
}

export function healParty() {
  for (const mon of state.party) healMonster(mon);
}

export const itemCount = (id: ItemId): number => state.bag[id] ?? 0;

// Trả về số thực nhận được (túi đầy 999 thì phần dư bỏ đi)
export function addItem(id: ItemId, qty = 1) {
  const n = Math.max(0, Math.min(qty, ITEM_MAX - itemCount(id)));
  if (n > 0) state.bag[id] = itemCount(id) + n;
  return n;
}

export function useItem(id: ItemId) {
  state.bag[id] = itemCount(id) - 1;
  if (state.bag[id] <= 0) delete state.bag[id];
}

// Bán đồ cho cửa hàng
export function sell(id: ItemId, qty: number, price: number) {
  const n = Math.min(qty, itemCount(id));
  state.money += n * price;
  state.bag[id] = itemCount(id) - n;
  if (state.bag[id] <= 0) delete state.bag[id];
  return n;
}

// Mua hàng: trả về false nếu không đủ tiền
export function buy(id: ItemId, qty: number, price: number) {
  const total = qty * price;
  if (total > state.money || itemCount(id) + qty > ITEM_MAX) return false;
  state.money -= total;
  addItem(id, qty);
  return true;
}
