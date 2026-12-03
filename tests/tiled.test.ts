import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'vitest';
import { MAPS } from '../src/data/map.ts';
import { TILE, type TiledMap, type TiledObject, type TiledTileset, readProperties, tiledToMapDef } from '../src/maps/tiled.ts';

// Bản đồ vẽ bằng Tiled (src/maps): bộ chuyển .tmj -> dữ liệu bản đồ của game (src/maps/tiled.ts)

const TILESET: TiledTileset = {
  type: 'tileset',
  name: 'mini',
  tilewidth: TILE,
  tileheight: TILE,
  tilecount: 3,
  properties: [{ name: 'set', type: 'string', value: 'outdoor' }],
  tiles: ['T', '.', 'w'].map((char, id) => ({ id, properties: [{ name: 'char', type: 'string', value: char }] })),
};
const box = (id: number, x: number, y: number, w: number, h: number, extra: Partial<TiledObject> = {}): TiledObject => ({
  id, name: '', type: '', x: x * TILE, y: y * TILE, width: w * TILE, height: h * TILE, rotation: 0, visible: true, ...extra,
});
const mini = (over: Partial<TiledMap> = {}): TiledMap => ({
  type: 'map',
  width: 3,
  height: 2,
  tilewidth: TILE,
  tileheight: TILE,
  tilesets: [{ firstgid: 1, source: 'mini.tsj' }],
  properties: [
    { name: 'order', type: 'int', value: 30 },
    { name: 'fallback', type: 'string', value: 'T' },
    { name: 'name', type: 'string', value: 'Bản đồ thử' },
    { name: 'note', type: 'string', value: 'ghi chú cho người vẽ' },
    { name: 'water.surf', type: 'string', value: 'lake-surf' },
    { name: 'rugs[]', type: 'string', value: '[[1,2,3,4]]' },
  ],
  layers: [
    { type: 'tilelayer', id: 1, name: 'tiles', width: 3, height: 2, data: [1, 2, 3, 0, 2, 2 | 0x80000000], opacity: 1, visible: true, x: 0, y: 0 },
    {
      type: 'objectgroup', id: 2, name: 'buildings', draworder: 'index', opacity: 1, visible: true, x: 0, y: 0,
      objects: [box(1, 1, 0, 2, 1, { type: 'house', properties: [{ name: 'door.x', type: 'int', value: 1 }, { name: 'door.y', type: 'int', value: 0 }] })],
    },
    {
      type: 'objectgroup', id: 3, name: 'areas', draworder: 'index', opacity: 1, visible: true, x: 0, y: 0,
      objects: [box(2, 0, 1, 3, 1, { name: 'Bụi cỏ', properties: [{ name: 'table', type: 'string', value: 'grass-1' }] })],
    },
    {
      type: 'objectgroup', id: 4, name: 'warps', draworder: 'index', opacity: 1, visible: true, x: 0, y: 0,
      objects: [box(3, 2, 1, 1, 1, { properties: [{ name: 'to', type: 'string', value: 'route1' }, { name: 'cave', type: 'bool', value: true }] })],
    },
    {
      type: 'objectgroup', id: 5, name: 'signs', draworder: 'index', opacity: 1, visible: true, x: 0, y: 0,
      objects: [box(4, 0, 0, 1, 1, { properties: [{ name: 'text', type: 'string', value: 'DÒNG 1\nDòng 2' }] })],
    },
    {
      type: 'objectgroup', id: 6, name: 'points', draworder: 'index', opacity: 1, visible: true, x: 0, y: 0,
      objects: [box(5, 1, 1, 1, 1, { name: 'heal', properties: [{ name: 'facing', type: 'string', value: 'up' }] })],
    },
  ],
  ...over,
});
const convert = (map: TiledMap) => tiledToMapDef('thu', map, () => TILESET);

test('Tiled: ô, lớp object, điểm, biển báo, thuộc tính lồng / mảng thành dữ liệu bản đồ', () => {
  const def = convert(mini());
  assert.equal(def.tiles, 'outdoor');
  assert.equal(def.order, 30);
  // ô trống (gid 0) = fallback; bit lật ô của Tiled bị bỏ qua
  assert.deepEqual(def.rows, ['T.w', 'T..']);
  assert.deepEqual(def.buildings, [{ type: 'house', x: 1, y: 0, w: 2, h: 1, door: { x: 1, y: 0 } }]);
  assert.deepEqual(def.areas, [{ name: 'Bụi cỏ', rect: [0, 1, 2, 1], table: 'grass-1' }]);
  assert.deepEqual(def.warps, [{ x: 2, y: 1, to: 'route1', cave: true }]);
  assert.deepEqual(def.signs, { '0,0': ['DÒNG 1', 'Dòng 2'] });
  assert.deepEqual(def.heal, { x: 1, y: 1, facing: 'up' });
  assert.deepEqual(def.water, { surf: 'lake-surf' });
  assert.deepEqual(def.rugs, [[1, 2, 3, 4]]);
  assert.equal(def.name, 'Bản đồ thử');
  assert.ok(!('note' in def), 'ghi chú không vào dữ liệu game');
});

test('Tiled: class của object ghi kiểu mới (class) cũng đọc được', () => {
  const map = mini();
  const layer = map.layers[1] as { objects: TiledObject[] };
  layer.objects[0] = { ...layer.objects[0], type: undefined, class: 'lab' };
  assert.equal((convert(map).buildings as { type: string }[])[0].type, 'lab');
});

test('Tiled: lưu sai kiểu thì báo lỗi rõ ràng', () => {
  assert.throws(() => convert(mini({ infinite: true })), /Infinite/);
  const base64 = mini();
  (base64.layers[0] as { data: unknown }).data = 'AQAAAAIAAAA=';
  assert.throws(() => convert(base64), /CSV/);
  const stranger = mini();
  (stranger.layers[0] as { data: number[] }).data[0] = 9;
  assert.throws(() => convert(stranger), /không thuộc tileset/);
  assert.throws(() => readProperties([{ name: 'rugs[]', type: 'string', value: 'không phải JSON' }], 'thu'), /mảng JSON/);
});

test('Tiled: mọi file bản đồ dùng ô 16px, lớp ô CSV, đúng một tileset, tên file không trùng', () => {
  const dir = new URL('../src/maps/', import.meta.url);
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tmj'));
  const ids = files.map((f) => f.split(/[\\/]/).pop()!.replace('.tmj', ''));
  assert.equal(new Set(ids).size, ids.length, 'trùng tên bản đồ');
  assert.ok(files.length >= 72);
  for (const f of files) {
    const map = JSON.parse(readFileSync(new URL(f.replaceAll('\\', '/'), dir), 'utf8')) as TiledMap;
    assert.equal(map.tilewidth, TILE, f);
    assert.equal(map.tilesets.length, 1, f);
    const id = f.split(/[\\/]/).pop()!.replace('.tmj', '');
    assert.ok(MAPS[id as keyof typeof MAPS], `${id} có trong game`);
  }
});
