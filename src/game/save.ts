import { syncUid, upgradeMonster } from './monster.ts';
import { GYM_TMS, ITEMS } from '../data/items.ts';
import { normalizeCustom } from '../data/playerCustom.ts';
import { MOVES } from '../data/moves.ts';
import type { Facing, ItemId, Monster } from '../types/domain.ts';
import { restUntil } from './trainers.ts';
import { normalizeSafari } from './safari.ts';
import type { SafariState } from './safari.ts';
import { addItem, resetState, state } from './state.ts';
import { BOX_SLOTS, OLD_BOX_SLOTS, remapStorage } from './storage.ts';
import type { GameState, HallOfFameEntry, PendingBattle, PlayerInfo, RepelState, RespawnSpot } from './state.ts';

// Lưu game vào localStorage của trình duyệt. Đã đăng nhập thì mỗi tài khoản một bản lưu riêng trên máy (setSaveOwner),
// rồi online/cloudSave.ts gửi bản đó lên Supabase (nghe qua onSaved). File này không gọi mạng, để test chạy bằng Node được
/** Vị trí người chơi lúc lưu (scenes/WorldScene.ts: save). vehicle: đang đi xe / cưỡi / lướt sóng, mount: uid Pokémon đang cưỡi */
export interface SavePosition {
  map: string;
  x: number;
  y: number;
  facing: Facing;
  vehicle?: string | null;
  mount?: number | null;
}

/** Bản lưu đúng như saveGame ghi (Set ghi thành mảng) */
export interface SaveData {
  version: number;
  /** Tab đã ghi (chặn hai tab ghi đè nhau) */
  session: string;
  savedAt: number;
  position: SavePosition;
  player: PlayerInfo;
  party: Monster[];
  storage: (Monster | null)[];
  /** Số ô một hộp PC lúc ghi (bản cũ không có: 30 ô); khác cỡ hiện tại thì xếp lại khi nạp (game/storage.ts remapStorage) */
  boxSlots?: number;
  bag: Record<ItemId, number>;
  money: number;
  dex: { seen: number[]; caught: number[] };
  defeatedTrainers: string[];
  trainerRest: Record<string, number>;
  pendingBattle: PendingBattle | null;
  itemRespawn: Record<string, number>;
  hotbar: (ItemId | null)[];
  flags: string[];
  berryTrees: Record<string, number>;
  repel: RepelState | null;
  safari: GameState['safari'];
  lastCenter: RespawnSpot | null;
  badges: string[];
  visited: string[];
  hallOfFame: HallOfFameEntry[];
  evolved: number;
  tradesDone: string[];
  playTime: number;
  startedAt: number | null;
}

/** Bản lưu đọc lại từ localStorage: bản cũ có thể thiếu bất kỳ mục nào (Pokémon bản cũ được bổ sung khi tải: upgradeMonster) */
export type StoredSave = Partial<Omit<SaveData, 'player' | 'dex' | 'safari'>> & {
  player?: Partial<PlayerInfo>;
  dex?: Partial<SaveData['dex']>;
  safari?: Partial<SafariState>;
};

/** Tóm tắt bản lưu để hiện cho người chơi (summarize) */
export interface SaveSummary {
  name: string;
  gender: PlayerInfo['gender'];
  look: PlayerInfo['look'];
  lead: Monster | null;
  partySize: number;
  caught: number;
  money: number;
  playTime: number;
  savedAt: number | undefined;
}

const BASE_KEY = 'pokemon-demo-save-v1';
let KEY = BASE_KEY; // chưa đăng nhập (test, bản lưu cũ trước khi có tài khoản): khoá chung
// Phiên bản bản lưu: 2 = có quà của mẹ / HM Surf trong cốt truyện (bản lưu cũ hơn được bổ sung khi tải)
// 3 = Hang Thạch Nhũ (cave1) thêm 10 hàng phía trên (gian lối ra Tuyến đường 3): chỗ đứng trong hang dời xuống theo
// 4 = Hang Sơn Động (cave2), Hang Vân Sơn (cave3) cũng thêm 10 hàng phía trên (gian lối ra phía bắc)
const VERSION = 4;
// Hang được thêm hàng phía trên: bản lưu cũ hơn phiên bản đó đang đứng trong hang thì dời xuống bấy nhiêu hàng
const CAVE_ADDED_ROWS: { map: string; before: number; rows: number }[] = [
  { map: 'cave1', before: 3, rows: 10 },
  { map: 'cave2', before: 4, rows: 10 },
  { map: 'cave3', before: 4, rows: 10 },
];
// Mỗi tab một phiên: tab khác đã lưu mới hơn thì tab này thôi lưu (không ghi đè tiến độ của tab kia)
const SESSION = Math.random().toString(36).slice(2);
let lastWrite = 0;
let blocked = false;
let blockMessage: string | null = null;
export const saveBlocked = () => blocked;
// Câu báo khi thôi lưu (null: do tab khác trong cùng trình duyệt)
export const saveBlockMessage = () => blockMessage;

// Thôi lưu hẳn (vd tài khoản vừa được lưu từ máy khác): không ghi đè tiến độ mới hơn ở nơi khác
export function blockSaves(message: string) {
  blocked = true;
  blockMessage = message;
}

// Bản lưu trên máy của tài khoản này (uid Supabase)
export function setSaveOwner(uid: string | null | undefined) {
  KEY = uid ? `${BASE_KEY}:${uid}` : BASE_KEY;
  lastPosition = null;
  lastWrite = 0;
  blocked = false;
  blockMessage = null;
}

// Gọi sau mỗi lần ghi bản lưu thành công, với đúng dữ liệu vừa ghi
const savedListeners: ((data: SaveData) => void)[] = [];
export const onSaved = (fn: (data: SaveData) => void) => savedListeners.push(fn);

function readKey(key: string): StoredSave | null {
  try {
    // Dữ liệu thô từ localStorage (chưa có thì getItem trả null, JSON.parse(null) = null)
    return JSON.parse(localStorage.getItem(key) as string) as StoredSave | null;
  } catch {
    return null;
  }
}

const read = () => readKey(KEY);

export const hasSave = () => Boolean(read());

// Bản lưu thô (đúng như trong localStorage) của tài khoản hiện tại, hoặc null
export const readSave = () => read();

// Ghi đè bản lưu trên máy bằng dữ liệu thô (bản tải từ Supabase). Không báo onSaved (không cần gửi lại lên mạng)
export function writeSave(data: StoredSave) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

// Xoá bản lưu cũ trên máy từ trước khi có tài khoản (khoá chung): không còn dùng (đăng nhập xong là xoá)
export function clearLegacySave() {
  try {
    localStorage.removeItem(BASE_KEY);
  } catch {
    // trình duyệt chặn localStorage
  }
}

// Tóm tắt một bản lưu thô (tên, Pokémon đầu đội, giờ chơi...) để hiện cho người chơi
export function summarize(data: StoredSave | null | undefined): SaveSummary | null {
  if (!data) return null;
  return {
    name: data.player?.name ?? '',
    gender: data.player?.gender ?? 'male',
    look: data.player?.look ? normalizeCustom(data.player.gender, data.player.look) : null,
    lead: data.party?.[0] ?? null,
    partySize: data.party?.length ?? 0,
    caught: data.dex?.caught?.length ?? 0,
    money: data.money ?? 0,
    playTime: data.playTime ?? 0,
    savedAt: data.savedAt,
  };
}

// Vị trí lần lưu gần nhất: trong trận đấu lưu lại (sau mỗi lượt) mà không cần biết người chơi đứng đâu
let lastPosition: SavePosition | null | undefined = null; // bản lưu cũ có thể không có vị trí

// position: { map, x, y, facing } của người chơi
export function saveGame(position: SavePosition | null | undefined = lastPosition) {
  if (!position || blocked) return false;
  const current = read();
  // Có session thì có savedAt (ghi cùng lúc)
  if (current?.session && current.session !== SESSION && current.savedAt! > lastWrite) {
    blocked = true;
    return false;
  }
  lastPosition = position;
  const data: SaveData = {
    version: VERSION,
    session: SESSION,
    savedAt: Date.now(),
    position,
    player: state.player,
    party: state.party,
    storage: state.storage,
    boxSlots: BOX_SLOTS,
    bag: state.bag,
    money: state.money,
    dex: { seen: [...state.dex.seen], caught: [...state.dex.caught] },
    defeatedTrainers: [...state.defeatedTrainers],
    trainerRest: state.trainerRest,
    pendingBattle: state.pendingBattle,
    itemRespawn: state.itemRespawn,
    hotbar: state.hotbar,
    flags: [...state.flags],
    berryTrees: state.berryTrees,
    repel: state.repel,
    safari: state.safari,
    lastCenter: state.lastCenter,
    badges: [...state.badges],
    visited: [...state.visited],
    hallOfFame: state.hallOfFame,
    evolved: state.evolved,
    tradesDone: [...state.tradesDone],
    playTime: state.playTime,
    startedAt: state.startedAt,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    lastWrite = data.savedAt;
    for (const fn of savedListeners) fn(data);
    return true;
  } catch {
    return false;
  }
}

// Nạp bản lưu vào state, trả về vị trí người chơi (hoặc null nếu không có bản lưu)
export function loadGame(): SavePosition | null | undefined {
  const data = read();
  if (!data) return null;
  resetState();
  Object.assign(state, {
    player: { name: '', gender: 'male', ...data.player },
    party: data.party ?? [],
    storage: remapStorage(data.storage ?? [], data.boxSlots ?? OLD_BOX_SLOTS),
    bag: data.bag ?? {},
    money: data.money ?? state.money,
    dex: { seen: new Set(data.dex?.seen), caught: new Set(data.dex?.caught) },
    defeatedTrainers: new Set(data.defeatedTrainers),
    trainerRest: data.trainerRest ?? {},
    pendingBattle: data.pendingBattle ?? null,
    itemRespawn: data.itemRespawn ?? {},
    hotbar: data.hotbar ?? state.hotbar,
    flags: new Set(data.flags),
    berryTrees: data.berryTrees ?? {},
    repel: data.repel ?? null,
    safari: normalizeSafari(data.safari),
    lastCenter: data.lastCenter ?? null,
    badges: new Set(data.badges),
    visited: new Set(data.visited),
    hallOfFame: data.hallOfFame ?? [],
    evolved: data.evolved ?? 0,
    tradesDone: new Set(data.tradesDone),
    playTime: data.playTime ?? 0,
    startedAt: data.startedAt ?? null,
  } satisfies GameState);
  // Diện mạo tự chọn: mã không còn trong game thì thay bằng mặc định. Bản lưu cũ chưa có diện mạo thì để trống
  // (gfx/player.ts: applyPlayerLook vẽ diện mạo mặc định của giới tính)
  if (data.player?.look) state.player.look = normalizeCustom(state.player.gender, data.player.look);
  // Vật phẩm / chiêu không còn trong game (đổi tên, bỏ đi): bỏ khỏi túi, ô phím tắt, đồ cầm, bộ chiêu.
  // Phải bỏ chiêu lạ trước khi bổ sung dữ liệu cho bản lưu cũ (upgradeMonster tính PP theo bộ chiêu)
  for (const id of Object.keys(state.bag)) if (!ITEMS[id]) delete state.bag[id];
  state.hotbar = state.hotbar.map((id) => (id && ITEMS[id] ? id : null));
  const mons = [...state.party, ...state.storage].filter(Boolean) as Monster[]; // hộp PC có ô trống (null) xen giữa
  for (const m of mons) {
    if (m.heldItem && !ITEMS[m.heldItem]) m.heldItem = null;
    const moves = m.moves.filter((id) => MOVES[id]);
    m.moves = moves.length ? moves : ['tackle'];
  }
  // Bản lưu cũ chưa có IV / EV / tính cách / PP...: bổ sung
  mons.forEach((m) => upgradeMonster(m));
  // Bản lưu cũ chưa có OT: coi người chơi là huấn luyện viên gốc
  for (const m of mons) m.ot ??= state.player?.name || 'Bạn';
  // Bản lưu cũ chưa ghi loại bóng: coi như Poké Ball
  for (const m of mons) m.ball ??= 'ball';
  for (const m of mons) m.pp = Object.fromEntries(m.moves.map((id) => [id, Math.min(m.pp?.[id] ?? MOVES[id].pp, MOVES[id].pp)]));
  syncUid(mons);
  // Bản lưu cũ chưa có huy hiệu: thắng thủ lĩnh nào thì có huy hiệu đó
  for (const id of state.defeatedTrainers) if (id.startsWith('leader-')) state.badges.add(id.slice('leader-'.length));
  // Bản lưu trước khi thủ lĩnh tặng đĩa kỹ năng: bù đĩa của các gym đã thắng (một lần)
  if (!state.flags.has('gymTms')) {
    for (const b of state.badges) if (GYM_TMS[b]) addItem(GYM_TMS[b]);
    state.flags.add('gymTms');
  }
  // Bản lưu cũ chưa có lịch đấu lại: trainer đã thua thì nghỉ 3-4 ngày kể từ lúc tải (chỉ một lần, khi bản lưu chưa có trainerRest)
  if (data.trainerRest === undefined) for (const id of state.defeatedTrainers) state.trainerRest[id] = restUntil();
  if ((data.version ?? 1) < 2) {
    // Bản lưu cũ đã có huy hiệu Nước nhưng chưa có HM Surf (bản trước Surf học theo cấp): bổ sung
    if (state.badges.has('water') && !state.bag.hmSurf) addItem('hmSurf');
    // Bản lưu cũ đã qua đoạn nhận Pokédex nhưng chưa có quà của mẹ (Bản đồ vùng, Hộp huy hiệu): bổ sung
    if (state.flags.has('gotPokedex') && !state.flags.has('momGift')) {
      addItem('townMap');
      addItem('badgeCase');
      state.flags.add('momGift');
    }
  }
  // Bản lưu trước khi hang có gian lối ra phía bắc: mọi ô trong hang dời xuống theo số hàng thêm vào
  for (const { map, before, rows } of CAVE_ADDED_ROWS) {
    if ((data.version ?? 1) < before && data.position?.map === map) data.position = { ...data.position, y: data.position.y + rows };
  }
  lastPosition = data.position;
  lastWrite = data.savedAt ?? 0;
  blocked = false;
  return data.position;
}

// Bỏ bản lưu trên máy (đã gửi lên mạng xong lúc thoát game, online/cloudSave.ts). Game đang chạy vẫn giữ tiến độ trong
// bộ nhớ, lần lưu sau tạo lại bản trên máy
export function removeLocalSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // trình duyệt chặn localStorage
  }
}

export function deleteSave() {
  lastPosition = null;
  lastWrite = 0;
  blocked = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // trình duyệt chặn localStorage: không có gì để xoá
  }
}

// Thông tin ngắn để hiện ở màn hình chính
export function saveSummary() {
  return summarize(read());
}
