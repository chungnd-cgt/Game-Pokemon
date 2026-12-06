import { ITEMS, canHold, formatMoney } from '../data/items.ts';
import { SPECIES } from '../data/monsters.ts';
import type { ItemId, Monster } from '../types/domain.ts';
import { takeUid } from './monster.ts';
import { ITEM_MAX, addCaught, addItem, itemCount, markSeen, state } from './state.ts';

// Luật giao dịch giữa người chơi (không phụ thuộc Phaser / mạng, để test). Phần mạng: online/trade.ts, giao diện: ui/TradePanel.ts.
// Máy chủ kiểm tra lại đúng các luật này với bản lưu trên mạng (supabase/schema.sql: trade_check)
//  - Cả hai bên cần ít nhất TRADE_MIN_BADGES huy hiệu (tạm thời 0: không cần), chỉ giao dịch trong Pokémon Center
//  - Đưa tối đa 5 Pokémon trong đội mỗi lần và phải chừa lại ít nhất 1 con trong đội
//  - Không đưa được Pokémon huyền thoại / huyền ảo, vật phẩm quan trọng (xe đạp, HM, thẻ...)
//  - Được đưa vật phẩm (kể cả quả mọng) và tiền

// Giữ khớp với supabase/trades.sql (trade_min_badges)
/** Đề nghị của một bên: Pokémon (bản sao đầy đủ), vật phẩm (id -> số lượng), tiền */
export interface TradeOffer {
  mons: Monster[];
  items: Record<ItemId, number>;
  money: number;
}

/** Đề nghị của bên kia (tin qua mạng): có thể thiếu mục */
export type PartnerOffer = Partial<TradeOffer>;

// TẠM THỜI 0: chưa có huy hiệu nào cũng giao dịch được. Bật lại điều kiện: đổi số này và supabase/trades.sql trade_min_badges
export const TRADE_MIN_BADGES = 0;
export const TRADE_MAX_MONS = 5;
// Mỗi bên tối đa 6 dòng mỗi lượt: mỗi Pokémon một dòng, mỗi loại vật phẩm một dòng (tiền không tính). Vd 5 Pokémon + 1 loại
// vật phẩm, hoặc 6 loại vật phẩm. Mỗi loại vật phẩm đưa tối đa TRADE_ITEM_MAX cái. Máy chủ chặn y như vậy (supabase/trades.sql)
export const TRADE_MAX_ROWS = 6;
export const TRADE_ITEM_MAX = 999;
export const TRADE_ROWS_FULL = `Mỗi lần giao dịch tối đa 6 dòng (Pokémon + loại vật phẩm)`;
export const offerRows = (offer: PartnerOffer) => (offer.mons?.length ?? 0) + Object.keys(offer.items ?? {}).length;
// Huyền thoại / huyền ảo vùng Kanto (giữ khớp với supabase/schema.sql)
export const UNTRADEABLE_SPECIES = new Set(['articuno', 'zapdos', 'moltres', 'mewtwo', 'mew']);

export const emptyOffer = (): TradeOffer => ({ mons: [], items: {}, money: 0 });

export const canTrade = () => state.badges.size >= TRADE_MIN_BADGES;

// Lý do không đưa được Pokémon này, hoặc null
export function monTradeProblem(mon: Monster): string | null {
  if (UNTRADEABLE_SPECIES.has(mon.speciesId)) return 'Pokémon huyền thoại / huyền ảo không giao dịch được';
  // Đồ đang cầm phải là vật phẩm có trong game mà Pokémon cầm được (máy chủ chặn y như vậy: supabase/trades.sql)
  if (mon.heldItem != null && !(ITEMS[mon.heldItem] && canHold(mon.heldItem))) return `${mon.name}: đồ đang cầm không được phép giao dịch.`;
  return null;
}

// Vật phẩm quan trọng (xe đạp, HM, thú cưỡi, cần câu...) và vật phẩm game không có thì không giao dịch được.
// Máy chủ chặn y như vậy (supabase/trades.sql: trade_validated)
export const itemTradeable = (id: ItemId) => Boolean(ITEMS[id]) && ITEMS[id].kind !== 'key';
export const ITEM_NOT_TRADEABLE = 'vật phẩm không được phép giao dịch.';
// Câu báo khi đưa vật phẩm không giao dịch được vào đề nghị (giữ khớp câu máy chủ báo)
export const itemTradeProblem = (id: ItemId) => (itemTradeable(id) ? null : `${ITEMS[id]?.name ?? id}: ${ITEM_NOT_TRADEABLE}`);

// Số Pokémon tối đa còn đưa được (đã tính phải chừa 1 con trong đội)
export const maxOfferMons = () => Math.max(0, Math.min(TRADE_MAX_MONS, state.party.length - 1));

// Lý do đề nghị của mình không hợp lệ (so với túi đồ / đội hình hiện tại), hoặc null
export function offerProblem(offer: TradeOffer): string | null {
  if (offer.mons.length > TRADE_MAX_MONS) return `Mỗi lần chỉ đưa tối đa ${TRADE_MAX_MONS} Pokémon`;
  if (offerRows(offer) > TRADE_MAX_ROWS) return TRADE_ROWS_FULL;
  if (offer.mons.length && offer.mons.length >= state.party.length) return 'Phải chừa lại ít nhất 1 Pokémon trong đội';
  for (const m of offer.mons) {
    if (!state.party.some((p) => p.uid === m.uid)) return `${m.name} không còn trong đội`;
    const problem = monTradeProblem(m);
    if (problem) return problem;
  }
  for (const [id, qty] of Object.entries(offer.items)) {
    if (!itemTradeable(id)) return itemTradeProblem(id);
    if (qty > TRADE_ITEM_MAX) return 'Mỗi loại vật phẩm chỉ đưa tối đa 999';
    if (!(qty > 0) || qty > itemCount(id)) return `Không đủ ${ITEMS[id].name}`;
  }
  if (!(offer.money >= 0) || offer.money > state.money) return 'Không đủ tiền';
  return null;
}

// Tiền tối đa (máy chủ coi nhiều hơn là gian lận: supabase/anticheat.sql)
export const MONEY_MAX = 999999999;

// Nhận đề nghị của bên kia thì có bị mất gì không (túi mỗi loại chỉ giữ 999, tiền tối đa MONEY_MAX). Trả về câu báo
// (chủ ngữ who: 'Bạn' khi báo cho mình, tên mình khi báo cho bên kia) hoặc null. Tính cả đồ mình đưa đi (đưa 10 Potion,
// nhận 10 Potion thì vẫn vừa). Câu báo giữ khớp với máy chủ (supabase/trades.sql: trade_receive_problem)
export function receiveProblem(mine: TradeOffer, theirs: PartnerOffer, who = 'Bạn'): string | null {
  for (const [id, qty] of Object.entries(theirs.items ?? {})) {
    if (!ITEMS[id]) return `${who} không nhận được vật phẩm game không có (${id}).`;
    const have = Math.max(0, itemCount(id) - (mine.items[id] ?? 0));
    if (have + qty > ITEM_MAX) {
      return `${who} không nhận thêm được ${qty} ${ITEMS[id].name}: túi chỉ chứa tối đa ${ITEM_MAX} mỗi loại (đang có ${have}).`;
    }
  }
  for (const m of theirs.mons ?? []) if (!SPECIES[m.speciesId]) return `${who} không nhận được Pokémon game không có.`;
  if (state.money - (mine.money ?? 0) + (theirs.money ?? 0) > MONEY_MAX) {
    return `${who} không nhận thêm được tiền: tối đa ${formatMoney(MONEY_MAX)}.`;
  }
  return null;
}

// Giao dịch đã chốt: bỏ đồ mình đưa, nhận đồ bên kia đưa. Pokémon nhận được cấp uid mới (uid của máy bên kia có thể trùng),
// vào đội nếu còn chỗ, không thì vào hộp PC; ghi vào Pokédex. Trả về danh sách Pokémon nhận được (đã ở trong state)
export function applyTrade(mine: TradeOffer, theirs: PartnerOffer): Monster[] {
  const given = new Set(mine.mons.map((m) => m.uid));
  state.party = state.party.filter((m) => !given.has(m.uid));
  // Pokémon đi theo / thú cưỡi là con đã đưa đi: game tự chọn lại khi vẽ (WorldScene.refreshFollower)
  for (const [id, qty] of Object.entries(mine.items)) {
    state.bag[id] = itemCount(id) - qty;
    if (state.bag[id] <= 0) delete state.bag[id];
    state.hotbar = state.hotbar.map((slot) => (slot === id && !itemCount(id) ? null : slot));
  }
  state.money = Math.min(MONEY_MAX, Math.max(0, state.money - mine.money) + Math.max(0, theirs.money ?? 0));
  for (const [id, qty] of Object.entries(theirs.items ?? {})) if (ITEMS[id]) addItem(id, qty);
  const received: Monster[] = [];
  for (const m of theirs.mons ?? []) {
    if (!SPECIES[m.speciesId]) continue;
    const mon = structuredClone(m);
    mon.uid = takeUid();
    markSeen(mon.speciesId);
    addCaught(mon);
    received.push(mon);
  }
  return received;
}
