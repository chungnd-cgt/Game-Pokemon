import type { RealtimeChannel } from '@supabase/supabase-js';
import type { PlayerCustom } from '../data/playerCustom.ts';
import { crowdPace, type Cell } from '../game/movePath.ts';
import type { RawPresenceMeta } from '../game/remotePlayer.ts';
import type { Facing, Gender, SpeciesId } from '../types/domain.ts';
import { supabase } from './supabase.ts';

// Thấy người chơi khác trên bản đồ: mỗi bản đồ một kênh Realtime 'map-<id>'.
//  - presence: ai đang ở bản đồ này (tên, giới tính, diện mạo, số huy hiệu, thời gian chơi, ngày bắt đầu, chỗ đứng)
//  - broadcast 'move': mỗi bước đi / quay mặt (nhanh, không đợi presence); đứng yên một lúc thì cập nhật chỗ đứng vào presence
//    để người vào sau thấy đúng chỗ
//  - broadcast 'trade-request': lời mời giao dịch gửi tới một người trong bản đồ (online/trade.ts, scenes/worldTrade.ts)
// me: { id, name, gender, look, badges, playTime, startedAt, status ('battle' | 'afk' | null), follower ({ s, sh } | null) }

// Tiết kiệm tin nhắn Realtime (gói miễn phí giới hạn số tin mỗi tháng / mỗi giây):
//  - đứng một mình trên bản đồ: không gửi tin bước đi; chỗ đứng chỉ cập nhật vào presence khi đứng yên lâu hơn
//  - có người khác: gom bước đi, mỗi gap ms gửi tối đa một tin gồm chỗ đứng mới nhất + path (các ô đã đi qua từ tin
//    trước); bên nhận đi lại đúng đường đó từng ô một (scenes/worldPlayers.ts). Tin đầu tiên sau khi đứng yên cũng đợi
//    gap: các tin đến đều nhịp nên bên nhận đi liền mạch, không đi một bước rồi đứng chờ
//  - gap và lúc cập nhật presence giãn ra theo số người trong bản đồ (crowdPace, game/movePath.ts): 2–3 người ~2 tin/giây,
//    7 người trở lên ~1 tin/giây mỗi người đang đi
//  - tin bước đi và presence mang moveAt (lúc gửi tin bước đi gần nhất): bên nhận bỏ qua chỗ đứng trong presence cũ hơn tin
//    bước đi đã nhận, không kéo người đang đi lùi về chỗ cũ
const MAX_TRAIL = 24; // tối đa số ô trong path của một tin (đi nhanh nhất, gửi thưa nhất ~11 ô; dư cho bộ hẹn giờ trễ)

// Kênh đang đóng, dùng chung mọi MapPresence. supabase-js trả lại kênh cũ nếu trùng tên mà kênh đó chưa đóng xong; kênh
// đang đóng thì subscribe không làm gì: người chơi đứng trong bản đồ mà không ai thấy, cũng không thấy ai, cho tới khi ra
// vào lại. Hay gặp nhất khi thoát ra màn hình chính rồi vào lại game ngay (WorldScene mới tạo MapPresence mới trong lúc kênh
// của MapPresence cũ còn đang đóng), nên phải chờ chung, không chờ riêng từng MapPresence
const closing = new Set<Promise<unknown>>();
// Rời kênh luôn xong (máy chủ trả lời, supabase-js hết thời gian chờ 10 giây, mất mạng thì xong ngay); phòng khi không xong
// thì thôi chờ sau chừng này, kẻo không mở được kênh nào nữa
const CLOSE_MAX_MS = 11000;

function closeChannel(ch: RealtimeChannel) {
  const done: Promise<unknown> = Promise.race([
    supabase!.removeChannel(ch).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, CLOSE_MAX_MS)),
  ]).finally(() => closing.delete(done));
  closing.add(done);
}

// Chờ mọi kênh cũ đóng hẳn
async function allClosed() {
  while (closing.size) await Promise.all(closing);
}

// Tự kiểm tra kênh (lưới an toàn: mạng chập chờn, máy chủ từ chối, tin presence bị rơi...): người khác phải thấy mình trong
// vòng vài giây, không phải ra vào lại bản đồ
const WATCH_MS = 1000; // kiểm tra mỗi giây
const REOPEN_MS = 3000; // chưa vào được kênh / chưa thấy mình trong presence chừng này thì mở lại kênh
const REOPEN_MAX_MS = 15000; // mở lại hỏng liên tiếp thì đợi lâu dần (mất mạng: khỏi mở đi mở lại liên tục), tối đa chừng này
const RETRACK_MS = 1500; // đã vào kênh mà chưa thấy mình trong presence chừng này thì gửi lại

/** Thông tin của mình gửi cho người khác (scenes/worldPlayers.ts: myMeta) */
export interface PresenceMe {
  id: string;
  name: string;
  gender: Gender;
  look: { gender: Gender } & PlayerCustom;
  badges: number;
  playTime: number;
  startedAt: number | null;
  status?: 'battle' | 'afk' | null;
  follower?: { s: SpeciesId; sh: boolean } | null;
}
/** Chỗ đứng của mình: ô, hướng nhìn, xe / thú cưỡi */
export interface PresencePos extends Cell {
  facing: Facing;
  vehicle?: string | null;
  rideArt?: string | null;
}
/** Lời mời giao dịch nhận qua kênh bản đồ (máy người mời tự gửi, chưa kiểm tra) */
export interface TradeRequestMsg {
  to: string;
  id: string;
  from: RawPresenceMeta;
}
export interface PresenceHandlers {
  /** Danh sách người khác trong bản đồ đổi (thông tin tự gửi, chưa làm sạch) */
  onPlayers: (list: RawPresenceMeta[]) => void;
  /** Tin bước đi (tự gửi, chưa làm sạch: game/remotePlayer.ts cleanMove) */
  onMove: (id: string, payload: Record<string, unknown>) => void;
  onRequest: (req: TradeRequestMsg) => void;
}

export class MapPresence {
  declare me: PresenceMe;
  declare handlers: PresenceHandlers;
  declare channel: RealtimeChannel | null;
  declare mapId: string | null;
  declare pos: PresencePos | null;
  declare lastMove: number;
  declare moveTimer: ReturnType<typeof setTimeout> | null;
  declare trail: Cell[];
  declare sentCell: Cell | null;
  declare moveAt: number;
  /** Lần mở kênh (chưa mở: undefined) */
  declare token?: number;
  declare trackTimer?: ReturnType<typeof setTimeout>;
  declare watchTimer?: ReturnType<typeof setInterval>;
  /** Lúc (performance.now) kênh khoẻ lần cuối, hoặc lúc mở kênh */
  declare healthyAt: number;
  /** Số lần mở lại kênh liên tiếp chưa khoẻ lại */
  declare failures: number;
  /** Đã gửi lại presence cho kênh này */
  declare retracked: boolean;
  /** Đã từng thấy mình trong presence (máy chủ có trả presence của chính mình): mới dùng được để kiểm tra kênh */
  declare selfSeen: boolean;
  /** Presence của từng người: đang có (seen), đã cũ (old). Xem players() */
  declare refs: Map<string, { seen: Set<string>; old: Set<string> }>;

  // handlers: onPlayers([meta]) danh sách người khác trong bản đồ đổi; onMove(id, { x, y, facing }); onRequest({ id, from })
  constructor(me: PresenceMe, handlers: PresenceHandlers) {
    this.me = me;
    this.handlers = handlers;
    this.channel = null;
    this.mapId = null;
    this.pos = null;
    this.lastMove = -Infinity;
    this.moveTimer = null;
    this.trail = []; // các ô đã đi qua chưa gửi
    this.sentCell = null; // ô đã báo cho người khác lần cuối
    this.moveAt = 0; // Date.now() lúc báo chỗ đứng lần cuối (tin bước đi / vào bản đồ)
    this.healthyAt = 0;
    this.failures = 0;
    this.retracked = false;
    this.selfSeen = false;
    this.refs = new Map();
  }

  // Chỗ đứng trong presence: còn bước chưa gửi thì dùng ô đã báo lần cuối, khớp với moveAt (bên nhận đi nốt bằng tin sau)
  meta() {
    const { id, name, gender, look, badges, playTime, startedAt, status, follower } = this.me;
    const cell = this.trail.length && this.sentCell ? this.sentCell : {};
    return {
      id, name, gender, look, badges, playTime, startedAt, status: status ?? null, follower: follower ?? null,
      ...this.pos, ...cell, moveAt: this.moveAt,
    };
  }

  // Vào bản đồ mapId ở chỗ pos ({ x, y, facing }). Rời kênh bản đồ cũ.
  async enter(mapId: string, pos: PresencePos) {
    if (halted) return;
    this.pos = { ...pos };
    this.trail = [];
    this.sentCell = { x: pos.x, y: pos.y };
    this.moveAt = Date.now();
    if (mapId === this.mapId && this.channel) {
      this.track();
      return;
    }
    this.leave();
    this.mapId = mapId;
    this.failures = 0;
    live.add(this);
    this.watchTimer ??= setInterval(() => this.check(), WATCH_MS);
    await this.open();
  }

  // Mở kênh của bản đồ đang ở (vào bản đồ / mở lại kênh hỏng). Chờ kênh cũ đóng hẳn rồi mới mở (xem closing ở trên)
  async open() {
    const mapId = this.mapId;
    const token = (this.token ?? 0) + 1;
    this.token = token;
    await allClosed();
    if (halted || this.token !== token || !mapId || this.mapId !== mapId) return;
    // Kênh riêng tư: chỉ người đã đăng nhập vào được (supabase/realtime.sql)
    const ch = supabase!.channel(`map-${mapId}`, { config: { private: true, presence: { key: this.me.id }, broadcast: { self: false } } });
    this.channel = ch;
    this.healthyAt = performance.now();
    this.retracked = false;
    ch.on('presence', { event: 'sync' }, () => this.channel === ch && this.handlers.onPlayers(this.players()))
      .on('broadcast', { event: 'move' }, ({ payload }) => {
        if (this.channel === ch && payload?.id && payload.id !== this.me.id) this.handlers.onMove(payload.id, payload);
      })
      .on('broadcast', { event: 'trade-request' }, ({ payload }) => {
        if (this.channel === ch && payload?.to === this.me.id && payload.id && payload.from?.id) this.handlers.onRequest(payload);
      })
      .subscribe((status) => {
        // Vào lại kênh sau khi mất mạng cũng báo SUBSCRIBED: gửi lại presence
        if (status === 'SUBSCRIBED' && this.channel === ch) ch.track(this.meta()).catch(() => {});
      });
  }

  // Mỗi WATCH_MS: kênh chưa vào được (lỗi, hết thời gian chờ, kẹt) hoặc máy chủ không có presence của mình (người khác không
  // thấy mình) quá lâu thì mở lại kênh. Danh sách người khác giữ nguyên, kênh mới đồng bộ lại
  check() {
    const ch = this.channel;
    if (!ch || !this.mapId) return; // đang mở kênh
    const now = performance.now();
    const joined = ch.state === 'joined';
    const self = joined && Object.hasOwn(ch.presenceState(), this.me.id);
    if (self) this.selfSeen = true;
    // Máy chủ không trả presence của chính mình (chưa thấy lần nào) thì chỉ dựa vào việc đã vào kênh
    if (self || (joined && !this.selfSeen)) {
      this.healthyAt = now;
      this.failures = 0;
      this.retracked = false;
      return;
    }
    const idle = now - this.healthyAt;
    if (joined && !this.retracked && idle > RETRACK_MS) {
      this.retracked = true;
      this.track();
    }
    if (idle > Math.min(REOPEN_MAX_MS, REOPEN_MS * 2 ** this.failures)) this.reopen();
  }

  reopen() {
    const ch = this.channel;
    if (!ch) return;
    this.failures++;
    this.channel = null;
    closeChannel(ch);
    this.open();
  }

  // Người khác đang ở bản đồ này: [meta].
  // Một người có thể còn sót presence cũ (tab / máy cũ thoát mà không báo rời kênh: mất mạng, tắt app, máy ngủ; máy chủ chỉ
  // dọn khi hết hạn kết nối, có khi cả phút). Có presence mới của người đó thì các presence đã thấy trước đó là cũ (mỗi tài
  // khoản chỉ chơi một nơi: online/session.ts; đổi thông tin cũng ra presence mới), bỏ qua luôn: người đó rời đi thì biến mất
  // ngay, không hiện lại ở chỗ cũ
  players() {
    if (!this.channel) return [];
    const state = this.channel.presenceState<RawPresenceMeta>();
    const list: RawPresenceMeta[] = [];
    for (const [key, metas] of Object.entries(state)) {
      if (key === this.me.id) continue;
      const refs = metas.map((m) => m.presence_ref as string);
      const r = this.refs.get(key) ?? { seen: new Set<string>(), old: new Set<string>() };
      if (refs.some((ref) => !r.seen.has(ref))) for (const ref of r.seen) r.old.add(ref);
      // Chỉ nhớ presence đang có
      r.seen = new Set(refs);
      r.old = new Set(refs.filter((ref) => r.old.has(ref)));
      this.refs.set(key, r);
      const meta = metas.filter((m) => !r.old.has(m.presence_ref as string)).at(-1);
      if (meta?.id) list.push(meta);
    }
    for (const key of this.refs.keys()) if (!Object.hasOwn(state, key)) this.refs.delete(key);
    return list;
  }

  // Mình vừa bước / quay mặt / lên xuống xe, thú cưỡi. pos: { x, y, facing, vehicle, rideArt }
  move(pos: PresencePos) {
    this.pos = { ...pos };
    if (!this.channel) return;
    const others = this.players().length;
    const { gap, track } = crowdPace(others);
    clearTimeout(this.trackTimer);
    this.trackTimer = setTimeout(() => this.track(), track);
    if (others === 0) {
      this.trail = [];
      this.sentCell = { x: pos.x, y: pos.y };
      return;
    }
    const last = this.trail.at(-1) ?? this.sentCell;
    if (!last || last.x !== pos.x || last.y !== pos.y) {
      this.trail.push({ x: pos.x, y: pos.y });
      if (this.trail.length > MAX_TRAIL) this.trail.shift();
    }
    // Gom bước đi: gửi ở cuối khoảng gap kể từ tin trước (đứng yên lâu rồi thì đợi trọn gap)
    const wait = this.lastMove + gap - performance.now();
    this.moveTimer ??= setTimeout(() => {
      this.moveTimer = null;
      this.sendMove(gap);
    }, wait > 0 ? wait : gap);
  }

  // gap: nhịp đang gửi, bên nhận dựa vào đó biết mỗi tin chở chừng bao nhiêu bước (đi nhanh / chậm cho kịp)
  sendMove(gap: number) {
    if (!this.channel) return;
    this.lastMove = performance.now();
    this.moveAt = Date.now();
    // path: các ô đã đi qua trước chỗ đứng hiện tại ([[x, y], ...], không gồm chỗ đứng hiện tại)
    const path = this.trail.map((c) => [c.x, c.y]);
    const end = path.at(-1);
    // pos có từ enter / move (luôn gọi trước sendMove)
    if (end && end[0] === this.pos!.x && end[1] === this.pos!.y) path.pop();
    this.trail = [];
    this.sentCell = { x: this.pos!.x, y: this.pos!.y };
    this.channel.send({ type: 'broadcast', event: 'move', payload: { id: this.me.id, ...this.pos, path, gap, moveAt: this.moveAt } }).catch(() => {});
  }

  // Đổi thông tin của mình (tên, diện mạo, số huy hiệu...)
  update(fields: Partial<PresenceMe>) {
    Object.assign(this.me, fields);
    this.track();
  }

  track() {
    this.channel?.track(this.meta()).catch(() => {});
  }

  sendRequest(to: string, id: string) {
    this.channel?.send({ type: 'broadcast', event: 'trade-request', payload: { to, id, from: this.meta() } }).catch(() => {});
  }

  // Rời bản đồ: đóng kênh (máy chủ tự báo mình rời đi cho người khác)
  leave() {
    clearTimeout(this.trackTimer);
    clearInterval(this.watchTimer);
    this.watchTimer = undefined;
    clearTimeout(this.moveTimer as ReturnType<typeof setTimeout> | undefined); // null: không làm gì (kiểu DOM không nhận null)
    this.moveTimer = null;
    this.trail = [];
    const ch = this.channel;
    this.channel = null;
    this.mapId = null;
    this.refs.clear();
    live.delete(this);
    this.handlers.onPlayers([]);
    if (ch) closeChannel(ch);
  }
}

// Dừng hẳn mọi kênh bản đồ của tab này (bị tab / thiết bị khác giành quyền chơi: online/session.ts). Game chỉ tạm dừng
// chứ không tắt, nên phải tự rời kênh, không thì người khác vẫn thấy mình đứng đó mãi. Sau đó không mở kênh nữa
let halted = false;
const live = new Set<MapPresence>();
export function haltPresence() {
  halted = true;
  for (const p of live) p.leave();
}
