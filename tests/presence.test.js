import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// Kênh bản đồ (online/presence.ts) với supabase-js giả: giống bản thật ở chỗ channel(tên) trả lại kênh cũ nếu trùng tên mà
// kênh đó chưa đóng xong, và subscribe trên kênh chưa đóng không làm gì
vi.mock('../src/online/supabase.ts', () => {
  class FakeChannel {
    constructor(topic) {
      this.topic = topic;
      this.state = 'closed';
      this.subscribes = 0;
      this.tracked = 0;
      this.presence = {};
    }
    on() {
      return this;
    }
    subscribe(cb) {
      if (this.state !== 'closed') return this;
      this.state = 'joining';
      this.subscribes++;
      this.cb = cb;
      return this;
    }
    join(selfId) {
      this.state = 'joined';
      if (selfId) this.presence[selfId] = [{ id: selfId }];
      this.cb('SUBSCRIBED');
    }
    track() {
      this.tracked++;
      return Promise.resolve('ok');
    }
    presenceState() {
      return this.presence;
    }
    send() {
      return Promise.resolve('ok');
    }
  }
  const client = {
    channels: [],
    created: [],
    channel(name) {
      const old = this.channels.find((c) => c.topic === `realtime:${name}`);
      if (old) return old;
      const ch = new FakeChannel(`realtime:${name}`);
      this.channels.push(ch);
      this.created.push(ch);
      return ch;
    },
    removeChannel(ch) {
      ch.state = 'leaving';
      return new Promise((resolve) => setTimeout(() => {
        ch.state = 'closed';
        this.channels = this.channels.filter((c) => c !== ch);
        resolve('ok');
      }, 200));
    },
  };
  return { supabase: client };
});

const { supabase } = await import('../src/online/supabase.ts');
const { MapPresence } = await import('../src/online/presence.ts');

const ME = 'me';
const POS = { x: 3, y: 4, facing: 'down' };
const make = () => new MapPresence(
  { id: ME, name: 'An', gender: 'male', look: { gender: 'male' }, badges: 0, playTime: 0, startedAt: null },
  { onPlayers: () => {}, onMove: () => {}, onRequest: () => {} },
);

beforeEach(() => {
  vi.useFakeTimers();
  supabase.channels = [];
  supabase.created = [];
});
afterEach(async () => {
  await vi.advanceTimersByTimeAsync(1000); // kênh đã rời đóng xong trước test sau
  vi.useRealTimers();
});

test('thoát ra rồi vào lại game ngay (MapPresence mới) trong lúc kênh cũ đang đóng: vẫn mở được kênh mới', async () => {
  const p1 = make();
  p1.enter('center', POS);
  await vi.advanceTimersByTimeAsync(10);
  const old = p1.channel;
  old.join(ME);
  p1.leave();
  const p2 = make();
  p2.enter('center', POS);
  await vi.advanceTimersByTimeAsync(300);
  expect(p2.channel).not.toBe(old);
  expect(p2.channel.subscribes).toBe(1);
  expect(p2.channel.state).toBe('joining');
  p2.leave();
});

test('vào kênh mãi không xong: tự mở lại kênh sau vài giây', async () => {
  const p = make();
  p.enter('center', POS);
  await vi.advanceTimersByTimeAsync(10);
  const first = p.channel;
  await vi.advanceTimersByTimeAsync(2500);
  expect(p.channel).toBe(first);
  await vi.advanceTimersByTimeAsync(1500);
  await vi.advanceTimersByTimeAsync(300);
  expect(supabase.created.length).toBe(2);
  expect(p.channel).not.toBe(first);
  expect(p.channel.subscribes).toBe(1);
  p.leave();
});

test('đã vào kênh nhưng máy chủ mất presence của mình: gửi lại, vẫn mất thì mở lại kênh', async () => {
  const p = make();
  p.enter('center', POS);
  await vi.advanceTimersByTimeAsync(10);
  const ch = p.channel;
  ch.join(ME);
  await vi.advanceTimersByTimeAsync(1000);
  expect(p.selfSeen).toBe(true);
  const tracked = ch.tracked;
  delete ch.presence[ME];
  await vi.advanceTimersByTimeAsync(2000);
  expect(ch.tracked).toBe(tracked + 1);
  expect(p.channel).toBe(ch);
  await vi.advanceTimersByTimeAsync(2000);
  expect(p.channel).not.toBe(ch);
  p.leave();
});

test('kênh khoẻ (đã vào, thấy mình trong presence): không mở lại', async () => {
  const p = make();
  p.enter('center', POS);
  await vi.advanceTimersByTimeAsync(10);
  const ch = p.channel;
  ch.join(ME);
  await vi.advanceTimersByTimeAsync(20000);
  expect(p.channel).toBe(ch);
  expect(supabase.created.length).toBe(1);
  p.leave();
  await vi.advanceTimersByTimeAsync(5000);
  expect(supabase.created.length).toBe(1);
});

test('presence cũ còn sót của một người (tab cũ thoát không báo): người đó rời đi thì biến mất luôn, không hiện lại chỗ cũ', async () => {
  const p = make();
  p.enter('center', POS);
  await vi.advanceTimersByTimeAsync(10);
  const ch = p.channel;
  ch.join(ME);
  const ids = () => p.players().map((m) => `${m.id}@${m.x}`);
  ch.presence.B = [{ id: 'B', x: 1, presence_ref: 'old' }];
  expect(ids()).toEqual(['B@1']);
  // B tải lại trang (kết nối cũ chưa bị máy chủ dọn): có presence mới
  ch.presence.B = [{ id: 'B', x: 1, presence_ref: 'old' }, { id: 'B', x: 5, presence_ref: 'new' }];
  expect(ids()).toEqual(['B@5']);
  // B đổi thông tin (presence mới thay presence cũ)
  ch.presence.B = [{ id: 'B', x: 1, presence_ref: 'old' }, { id: 'B', x: 6, presence_ref: 'new2' }];
  expect(ids()).toEqual(['B@6']);
  // B ra ngoài: chỉ còn presence sót lại -> không thấy B nữa
  ch.presence.B = [{ id: 'B', x: 1, presence_ref: 'old' }];
  expect(ids()).toEqual([]);
  // Máy chủ dọn xong, B vào lại
  delete ch.presence.B;
  expect(ids()).toEqual([]);
  ch.presence.B = [{ id: 'B', x: 2, presence_ref: 'again' }];
  expect(ids()).toEqual(['B@2']);
  p.leave();
});

// Để cuối file: haltPresence dừng hẳn cả module
test('bị tab / thiết bị khác giành quyền chơi: rời kênh và không mở lại nữa', async () => {
  const p = make();
  p.enter('center', POS);
  await vi.advanceTimersByTimeAsync(10);
  p.channel.join(ME);
  const { haltPresence } = await import('../src/online/presence.ts');
  haltPresence();
  expect(p.channel).toBe(null);
  await vi.advanceTimersByTimeAsync(20000);
  p.enter('town', POS);
  await vi.advanceTimersByTimeAsync(1000);
  expect(p.channel).toBe(null);
  expect(supabase.created.length).toBe(1);
});
