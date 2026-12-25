import { test } from 'vitest';
import assert from 'node:assert/strict';
import { MAPS } from '../src/data/map.ts';

// Lối ra hang ra ngoài trời nằm giữa sàn (không ở mép bản đồ), phía ngoài lối ra còn địa hình đủ để camera đặt nhân vật
// gần giữa màn hình (màn hình cao 15 ô: cần >= 7 hàng mỗi phía), đi vào thì đứng ngay cạnh lối ra, quay mặt vào trong hang.
// dy: lối ra ở phía nam (1, đi xuống để ra) hay phía bắc (-1)
const CAVE_EXITS = {
  cave1: [['town1', 1], ['route3', -1]],
  cave2: [['route9', 1], ['village7', -1]],
  cave3: [['route11', 1], ['league', -1]],
  pit5: [['village5', 1]],
};
test.each(Object.entries(CAVE_EXITS))('%s: lối ra ra ngoài trời nằm giữa sàn, xa mép bản đồ, đi vào đứng cạnh lối ra', (id, exits) => {
  const cave = MAPS[id];
  for (const [outside, dy] of exits) {
    const exit = cave.warps.find((w) => w.to === outside && !w.oneWay);
    assert.equal(cave.tileAt(exit.x, exit.y), 'C');
    const beyond = dy > 0 ? cave.height - 1 - exit.y : exit.y;
    assert.ok(beyond >= 7, `${outside}: còn ${beyond} hàng ngoài lối ra`);
    assert.ok(Math.min(exit.x, cave.width - 1 - exit.x) >= 10, `${outside}: lối ra cách mép trái / phải >= 10 ô`);
    // Ô ngay ngoài lối ra là sàn thật (đi được), không phải vách
    assert.ok(!cave.isSolid(exit.x, exit.y + dy), `${outside}: ngoài lối ra là sàn`);
    // Từ ngoài trời đi vào: đứng ngay phía trong lối ra
    const into = MAPS[outside].warps.find((w) => w.to === id);
    assert.deepEqual([into.tx, into.ty], [exit.x, exit.y - dy]);
    assert.equal(into.facing, dy > 0 ? 'up' : 'down');
    assert.ok(!cave.isSolid(into.tx, into.ty));
  }
});

test('bản lưu cũ đang đứng trong Hang Thạch Nhũ: dời xuống theo 10 hàng thêm phía trên', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { saveGame, loadGame, deleteSave } = await import('../src/game/save.ts');
  const { resetState } = await import('../src/game/state.ts');
  try {
    deleteSave();
    resetState();
    // Bản lưu mới: giữ nguyên
    assert.ok(saveGame({ map: 'cave1', x: 22, y: 27, facing: 'down' }));
    resetState();
    assert.deepEqual(loadGame(), { map: 'cave1', x: 22, y: 27, facing: 'down' });
    // Bản lưu cũ (phiên bản 2) ở hành lang nửa nam (22, 17 cũ): dời xuống 10 hàng, vẫn là ô đi được
    const raw = JSON.parse(store.get('pokemon-demo-save-v1'));
    raw.version = 2;
    raw.position = { map: 'cave1', x: 22, y: 17, facing: 'down' };
    store.set('pokemon-demo-save-v1', JSON.stringify(raw));
    resetState();
    const pos = loadGame();
    assert.deepEqual(pos, { map: 'cave1', x: 22, y: 27, facing: 'down' });
    assert.ok(!MAPS.cave1.isSolid(pos.x, pos.y));
    // Bản đồ khác không đổi
    raw.position = { map: 'route1', x: 5, y: 10, facing: 'down' };
    store.set('pokemon-demo-save-v1', JSON.stringify(raw));
    resetState();
    assert.deepEqual(loadGame(), raw.position);
  } finally {
    deleteSave();
    resetState();
    delete globalThis.localStorage;
  }
});

test('bản lưu cũ đang đứng trong Hang Sơn Động / Hang Vân Sơn: dời xuống theo 10 hàng thêm phía trên', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { saveGame, loadGame, deleteSave } = await import('../src/game/save.ts');
  const { resetState } = await import('../src/game/state.ts');
  try {
    deleteSave();
    resetState();
    assert.ok(saveGame({ map: 'cave2', x: 10, y: 20, facing: 'down' }));
    const raw = JSON.parse(store.get('pokemon-demo-save-v1'));
    // Phiên bản 3: cave1 đã đúng chỗ, cave2 / cave3 còn toạ độ cũ
    for (const [map, x, y] of [['cave2', 10, 10], ['cave3', 10, 11]]) {
      raw.version = 3;
      raw.position = { map, x, y, facing: 'down' };
      store.set('pokemon-demo-save-v1', JSON.stringify(raw));
      resetState();
      const pos = loadGame();
      assert.deepEqual(pos, { map, x, y: y + 10, facing: 'down' });
      assert.ok(!MAPS[map].isSolid(pos.x, pos.y), `${map}: chỗ đứng sau khi dời vẫn đi được`);
    }
    raw.version = 3;
    raw.position = { map: 'cave1', x: 22, y: 27, facing: 'down' };
    store.set('pokemon-demo-save-v1', JSON.stringify(raw));
    resetState();
    assert.deepEqual(loadGame(), raw.position);
  } finally {
    deleteSave();
    resetState();
    delete globalThis.localStorage;
  }
});
