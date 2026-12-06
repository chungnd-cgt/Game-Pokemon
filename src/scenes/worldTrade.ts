import { SPECIES } from '../data/monsters.ts';
import { tradeEvolutionTarget } from '../game/evolution.ts';
import { playerName, state } from '../game/state.ts';
import { logSystem } from '../game/systemLog.ts';
import { TRADE_MIN_BADGES, applyTrade, canTrade } from '../game/trade.ts';
import { upload } from '../online/cloudSave.ts';
import { supabase } from '../online/supabase.ts';
import {
  INVITE_TIMEOUT, acceptTrade, cancelTrade, markApplied, openTrade, pendingTrades, verifyInvite, waitAccepted,
} from '../online/trade.ts';
import { TradePanel, TradeRequests } from '../ui/TradePanel.ts';
import type { GameMap } from '../data/map.ts';
import type { TradeRequestMsg } from '../online/presence.ts';
import type { TradeView } from '../online/trade.ts';
import type { TradeOffer } from '../game/trade.ts';
import type { SessionUser } from './TitleScene.ts';
import type WorldScene from './WorldScene.ts';

/** Trạng thái giao dịch trên bản đồ (WorldScene.trade, setupTrade) */
export interface WorldTrade {
  /** Đang giao dịch (hoặc đã nhận lời, đang mở bảng) */
  active: boolean;
  /** Đang chờ người được mời trả lời */
  waiting: boolean;
  /** Popup lời mời (không có Supabase: null) */
  requests: TradeRequests | null;
  /** Lúc gửi lời mời gần nhất (ms) */
  lastInvite?: number;
}

/** Người chơi bên kia: id, tên, số huy hiệu (thông tin presence tự gửi, chưa kiểm tra) */
export interface TradeTarget {
  id: string;
  name?: string | null;
  badges?: unknown;
}

// Giao dịch giữa người chơi trên bản đồ (luật: game/trade.ts, mạng: online/trade.ts + online/presence.ts).
//  - Chọn người chơi khác trên bản đồ (scenes/worldPlayers.ts: chuột phải / chạm đúp) -> Giao dịch: gửi lời mời.
//    Chỉ được khi cả hai có từ TRADE_MIN_BADGES huy hiệu (tạm thời 0) và đang ở trong Pokémon Center (cùng bản đồ thì cùng một Pokémon Center).
//  - Người được mời: popup Đồng ý / Từ chối (nhiều lời mời thì xếp chồng; đồng ý lời nào trước thì giao dịch với người đó,
//    máy chủ huỷ các lời mời còn lại). Đang giao dịch / đang chờ người khác mà bấm Đồng ý thêm: báo không được.
//  - Giao dịch chốt xong: nhận đồ, lưu, gửi bản lưu lên mạng; Pokémon tiến hoá khi trao đổi thì hỏi có cho tiến hoá không

// Pokémon Center (center, centerN, vcenterN; không tính sảnh Liên minh): nơi được giao dịch
export const isPokeCenter = (map: GameMap | null | undefined) => map?.theme === 'center';

const userId = (world: WorldScene): string | null => (world.registry.get('user') as SessionUser | null)?.id ?? null;
const INVITE_GAP = 30000;
const BUSY_TEXT = 'Không thể thực hiện khi đang giao dịch với người chơi khác.';

export function setupTrade(world: WorldScene) {
  world.trade = { active: false, waiting: false, requests: supabase ? new TradeRequests() : null };
  world.events.once('shutdown', () => world.trade.requests?.destroy());
}

// Lý do chưa giao dịch được với other (meta người chơi trong online/presence.ts), hoặc null
function tradeProblem(world: WorldScene, other: TradeTarget) {
  if (!isPokeCenter(world.map)) return 'Chỉ giao dịch được trong Pokémon Center.';
  if (!canTrade()) return `Cần ít nhất ${TRADE_MIN_BADGES} huy hiệu để giao dịch (bạn có ${state.badges.size}).`;
  // badges tự gửi (chưa kiểm tra): so sánh như số
  if (other && ((other.badges ?? 0) as number) < TRADE_MIN_BADGES) return `${other.name || 'Người chơi này'} chưa đủ ${TRADE_MIN_BADGES} huy hiệu.`;
  return null;
}

// Mời other giao dịch (đã ở trong runEvent: chọn Giao dịch trong menu người chơi)
export async function requestTrade(world: WorldScene, other: TradeTarget) {
  const t: WorldTrade = world.trade;
  const problem = tradeProblem(world, other);
  if (problem) return world.say(null, [problem]);
  if (t.active || t.waiting) return world.say(null, [BUSY_TEXT]);
  // Mỗi 30 giây chỉ 1 lời mời (máy chủ cũng chặn: supabase/trades.sql trade_open)
  const wait = Math.ceil((INVITE_GAP - (Date.now() - (t.lastInvite ?? 0))) / 1000);
  if (wait > 0) return world.say(null, [`Mỗi 30 giây chỉ gửi được 1 lời mời, chờ ${wait} giây nữa.`]);
  // Máy chủ kiểm tra giao dịch theo bản lưu trên mạng: gửi bản mới nhất lên trước
  world.save();
  await upload();
  const res = await openTrade(other.id, playerName());
  if (res.error) return world.say(null, [res.error]);
  const id = res.data!; // không lỗi thì có id giao dịch
  t.lastInvite = Date.now();
  world.presence?.sendRequest(other.id, id);
  t.waiting = true;
  let aborted = false;
  // Mời được người khác thì đang có Supabase: có requests
  const close = t.requests!.waiting(`Đang chờ ${other.name || 'người chơi'} đồng ý giao dịch…`, () => {
    aborted = true;
  });
  const outcome = await waitAccepted(id, () => aborted);
  close();
  t.waiting = false;
  if (outcome === 'accepted') await runTrade(world, id, other);
  else if (outcome === 'cancelled') await world.say(null, [`${other.name || 'Người chơi'} đã từ chối, hoặc đang giao dịch với người khác.`]);
  else if (outcome === 'timeout') await world.say(null, [`${other.name || 'Người chơi'} không trả lời.`]);
}

// Có người mời mình (online/presence.ts): popup Đồng ý / Từ chối
export async function onTradeRequest(world: WorldScene, raw: TradeRequestMsg) {
  const t = world.trade;
  if (!t?.requests) return;
  // Lời mời đến qua kênh bản đồ do máy người mời tự gửi (giả được: mạo danh người khác). Chỉ hiện khi đúng là có giao dịch
  // đó trên máy chủ, người mời đúng là người gửi, mình là người được mời; tên lấy từ máy chủ (online/trade.ts verifyInvite)
  const verified = await verifyInvite(raw.id, raw.from?.id, userId(world));
  if (!verified || !world.trade?.requests) return;
  const req = { ...raw, from: { ...raw.from, name: verified.name } };
  t.requests.add(req.from, {
    timeout: INVITE_TIMEOUT,
    onDecline: () => cancelTrade(req.id),
    onAccept: async () => {
      if (t.active || t.waiting) {
        t.requests!.note(BUSY_TEXT); // onAccept do chính requests gọi
        return false;
      }
      if (!world.scene.isActive() || !world.freeForInput() || world.moving) {
        t.requests!.note('Hãy đứng yên trên bản đồ (không trong trận, hội thoại hay menu) rồi bấm Đồng ý.');
        return false;
      }
      const problem = tradeProblem(world, req.from);
      if (problem) {
        t.requests!.note(problem);
        return false;
      }
      t.active = true; // giữ chỗ ngay: bấm Đồng ý lời mời khác lúc này thì báo đang giao dịch
      world.runEvent(async () => {
        world.save();
        await upload();
        const res = await acceptTrade(req.id, playerName());
        if (res.error) {
          t.active = false;
          await world.say(null, [res.error === 'Lời mời không còn hiệu lực' ? 'Lời mời đã hết hiệu lực.' : res.error]);
          return;
        }
        await runTrade(world, req.id, req.from);
      });
      return true;
    },
  });
}

// Mở bảng giao dịch với partner ({ id, name }) cho giao dịch id
async function runTrade(world: WorldScene, id: string, partner: TradeTarget) {
  const t = world.trade;
  t.active = true;
  try {
    const result = await new TradePanel(world, { id, meId: userId(world)!, partner }).open(); // giao dịch chỉ khi đã đăng nhập
    if (result.status !== 'done') {
      logSystem(`Giao dịch với ${partner?.name || 'người chơi'} không thành: ${result.reason}`, 'warn');
      await world.say(null, [result.reason]);
      return;
    }
    await finishTrade(world, result.view);
  } finally {
    t.active = false;
  }
}

// Nhận đồ của giao dịch đã chốt (view: online/trade.ts sideOf). Không bao giờ nhận hai lần (state.tradesDone nằm trong bản lưu)
async function finishTrade(world: WorldScene, view: TradeView, resumed = false) {
  if (state.tradesDone.has(view.id)) {
    await markApplied(view.id);
    return;
  }
  // Đề nghị của mình do chính mình gửi (setOffer: đủ trường)
  const received = applyTrade(view.mine as TradeOffer, view.theirs);
  state.tradesDone.add(view.id);
  world.refreshFollower();
  world.save();
  await upload();
  await markApplied(view.id);

  const got = [
    ...received.map((m) => m.name),
    ...Object.keys(view.theirs.items ?? {}).length ? ['vật phẩm'] : [],
    ...view.theirs.money ? ['tiền'] : [],
  ];
  logSystem(`Giao dịch với ${view.partnerName} thành công.${got.length ? ` Nhận: ${got.join(', ')}.` : ''}`, 'good');
  await world.say(null, [
    resumed ? `Nhận nốt giao dịch với ${view.partnerName}.` : `Giao dịch với ${view.partnerName} thành công!`,
    got.length ? `Bạn nhận được: ${got.join(', ')}.` : 'Bạn không nhận thêm gì.',
  ]);
  // Tiến hoá khi trao đổi (Kadabra -> Alakazam...): hỏi có cho tiến hoá không
  for (const mon of received) {
    const to = tradeEvolutionTarget(mon);
    if (to && SPECIES[to]) await world.evolutionScene(mon, to, true);
  }
  world.save();
}

// Vào bản đồ sau khi tải game: giao dịch đã chốt mà chưa nhận (văng game giữa chừng) thì nhận nốt
export async function resumePendingTrades(world: WorldScene) {
  const id = userId(world);
  if (!supabase || !id) return;
  const list = await pendingTrades(id);
  if (!list.length) return;
  // Chờ người chơi rảnh (đang có cảnh cốt truyện lúc vào game thì để xong đã)
  const run = () => {
    if (!world.scene.isActive() || world.busy || world.moving) return world.time.delayedCall(500, run);
    world.runEvent(async () => {
      for (const view of list) await finishTrade(world, view, true);
    });
  };
  run();
}
