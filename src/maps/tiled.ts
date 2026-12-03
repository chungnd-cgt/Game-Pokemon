// Chuyển bản đồ Tiled (.tmj) thành dữ liệu bản đồ của game (cùng dạng các bản đồ viết tay trước kia trong data/map.ts).
// Chạy LÚC BUILD (plugin tiledMaps trong vite.config.js): game nhận sẵn dữ liệu đã chuyển, không tốn gì thêm lúc chạy.
// Cách vẽ / sửa bản đồ: src/maps/README.md
//
// Quy ước (một ô = TILE px trong Tiled):
//  - Lớp ô 'tiles': ký tự ô của game lấy từ thuộc tính `char` của ô trong tileset (tilesets/*.tsj). Ô trống = ký tự fallback.
//    Tileset có thuộc tính `set` (outdoor / indoor / cave): bộ ký tự ô dùng cho bản đồ (data/tiles.ts).
//  - Lớp object: tên lớp = tên trường của bản đồ (buildings, warps, objects, props, signs, areas...). Mỗi object một phần tử.
//      vị trí ô (x, y) = toạ độ object / TILE; khối có cỡ (w, h) = cỡ object / TILE (LAYER_SHAPES: dạng của từng lớp)
//      rect [x1, y1, x2, y2] (tính cả hai đầu) = khung object (areas, gates)
//      tên object = name, class (type) của object = type của phần tử (vd loại toà nhà)
//      signs: mỗi biển báo một object, thuộc tính `text` (mỗi dòng một câu)
//      points: các điểm lẻ của bản đồ (entry, heal, emblem, center, mart): tên object = tên trường
//  - Thuộc tính (của bản đồ và của object):
//      'a.b' = trường lồng một cấp (vd door.x, water.surf, wallDecor.1.5: tách ở dấu chấm ĐẦU TIÊN)
//      'a[]' = mảng, giá trị là chữ JSON (vd rugs[] = [[1,2,3,4]])
//      order: thứ tự bản đồ trong game (Pokédex liệt kê nơi xuất hiện theo thứ tự này); note / notes: ghi chú thiết kế

export const TILE = 16;

export type TiledPropertyType = 'string' | 'int' | 'float' | 'bool' | 'color' | 'file' | 'object' | 'class';

export interface TiledProperty {
  name: string;
  type: TiledPropertyType;
  value: string | number | boolean | Record<string, unknown>;
  propertytype?: string;
}

export interface TiledObject {
  id: number;
  name: string;
  /** class của object (Tiled 1.9 ghi là class, bản khác ghi là type) */
  type?: string;
  class?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  visible: boolean;
  point?: boolean;
  properties?: TiledProperty[];
}

export interface TiledTileLayer {
  type: 'tilelayer';
  id: number;
  name: string;
  width: number;
  height: number;
  /** Mảng gid (Tile Layer Format = CSV). Chuỗi base64 / bản đồ vô hạn (chunks) thì không đọc */
  data: number[] | string;
  chunks?: unknown[];
  opacity: number;
  visible: boolean;
  x: number;
  y: number;
}

export interface TiledObjectLayer {
  type: 'objectgroup';
  id: number;
  name: string;
  draworder: 'index' | 'topdown';
  objects: TiledObject[];
  opacity: number;
  visible: boolean;
  x: number;
  y: number;
}

export type TiledLayer = TiledTileLayer | TiledObjectLayer | { type: 'group' | 'imagelayer'; name: string };

export interface TiledMap {
  type: 'map';
  width: number;
  height: number;
  infinite?: boolean;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
  tilesets: { firstgid: number; source: string }[];
  properties?: TiledProperty[];
}

export interface TiledTileset {
  type: 'tileset';
  name: string;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  tiles?: { id: number; properties?: TiledProperty[] }[];
  properties?: TiledProperty[];
}

/** Bộ ký tự ô (data/tiles.ts) */
export type TileSetName = 'outdoor' | 'indoor' | 'cave';

/** Dữ liệu bản đồ sau khi chuyển: các trường như bản đồ viết tay (rows, warps, buildings...), tiles là TÊN bộ ký tự ô */
export interface RawMapDef {
  id: string;
  order: number;
  tiles: TileSetName;
  fallback: string;
  rows: string[];
  [field: string]: unknown;
}

// Dạng vị trí của phần tử trong từng lớp object: cell (x, y) • box (x, y, w, h) • rect ([x1, y1, x2, y2]).
// Lớp không có trong bảng: cell
export const LAYER_SHAPES: Record<string, 'cell' | 'box' | 'rect'> = {
  buildings: 'box',
  areas: 'rect',
  gates: 'rect',
};
// Lớp đặc biệt
export const SIGNS_LAYER = 'signs';
export const POINTS_LAYER = 'points';
export const TILES_LAYER = 'tiles';
// Trường của bản đồ lưu thành điểm trong lớp points
export const POINT_FIELDS = ['entry', 'heal', 'emblem', 'center', 'mart'];

// Bit lật / xoay trong gid của Tiled (game không dùng, bỏ đi)
const GID_MASK = 0x0fffffff;

const px = (v: number) => Math.round(v) / TILE; // toạ độ pixel -> ô (giữ được nửa / phần tư ô của đồ đạc)

/** Thuộc tính Tiled -> object thường: 'a.b' thành trường lồng, 'a[]' thành mảng (chữ JSON) */
export function readProperties(props: TiledProperty[] = [], where = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of props) {
    let value: unknown = p.value;
    let name = p.name;
    if (name.endsWith('[]')) {
      name = name.slice(0, -2);
      try {
        value = JSON.parse(String(p.value));
      } catch {
        throw new Error(`${where}: thuộc tính ${p.name} phải là mảng JSON, nhận được ${JSON.stringify(p.value)}`);
      }
      if (!Array.isArray(value)) throw new Error(`${where}: thuộc tính ${p.name} phải là mảng JSON`);
    }
    const dot = name.indexOf('.');
    if (dot > 0) {
      const head = name.slice(0, dot);
      const parent = (out[head] ??= {}) as Record<string, unknown>;
      parent[name.slice(dot + 1)] = value;
    } else {
      out[name] = value;
    }
  }
  return out;
}

function objectToElement(layer: string, o: TiledObject, where: string): Record<string, unknown> {
  const shape = LAYER_SHAPES[layer] ?? 'cell';
  const el: Record<string, unknown> = {};
  const cls = o.type || o.class;
  if (cls) el.type = cls;
  if (shape === 'rect') {
    if (o.name) el.name = o.name;
    el.rect = [px(o.x), px(o.y), px(o.x + o.width) - 1, px(o.y + o.height) - 1];
  } else {
    el.x = px(o.x);
    el.y = px(o.y);
    if (shape === 'box') {
      el.w = px(o.width);
      el.h = px(o.height);
    }
    if (o.name) el.name = o.name;
  }
  return Object.assign(el, readProperties(o.properties, `${where} ${layer}#${o.id}`));
}

/**
 * Bản đồ Tiled -> dữ liệu bản đồ của game.
 * tilesetOf(source): tileset ngoài (.tsj) mà bản đồ trỏ tới (đường dẫn như trong file bản đồ)
 */
export function tiledToMapDef(id: string, map: TiledMap, tilesetOf: (source: string) => TiledTileset): RawMapDef {
  const where = `Bản đồ ${id}`;
  if (map.tilewidth !== TILE || map.tileheight !== TILE) throw new Error(`${where}: ô phải là ${TILE}x${TILE} px`);
  if (map.infinite) throw new Error(`${where}: bỏ chọn Infinite (Map > Map Properties), bản đồ phải có cỡ cố định`);
  if (map.tilesets.length !== 1) throw new Error(`${where}: chỉ dùng đúng một tileset (outdoor / indoor / cave)`);
  const { firstgid, source } = map.tilesets[0];
  const tileset = tilesetOf(source);
  const set = readProperties(tileset.properties).set as TileSetName | undefined;
  if (!set) throw new Error(`${where}: tileset ${source} thiếu thuộc tính set`);
  const chars = new Map<number, string>();
  for (const t of tileset.tiles ?? []) {
    const ch = readProperties(t.properties).char;
    if (typeof ch === 'string' && ch.length === 1) chars.set(t.id, ch);
  }

  const props = readProperties(map.properties, where);
  // note / notes chỉ là ghi chú cho người vẽ bản đồ, game không dùng
  const { order, note: _note, notes: _notes, ...fields } = props;
  if (typeof fields.fallback !== 'string') throw new Error(`${where}: thiếu thuộc tính fallback (ký tự ô ngoài bản đồ)`);
  const def: RawMapDef = { id, order: typeof order === 'number' ? order : Number.MAX_SAFE_INTEGER, tiles: set, fallback: fields.fallback, rows: [] };

  const layers = map.layers.filter((l) => l.type === 'tilelayer' || l.type === 'objectgroup') as (TiledTileLayer | TiledObjectLayer)[];
  const tiles = layers.find((l): l is TiledTileLayer => l.type === 'tilelayer' && l.name === TILES_LAYER);
  if (!tiles) throw new Error(`${where}: thiếu lớp ô '${TILES_LAYER}'`);
  const { data } = tiles;
  if (!Array.isArray(data) || data.length !== map.width * map.height) {
    throw new Error(`${where}: lớp '${TILES_LAYER}' phải lưu dạng CSV (Map > Map Properties > Tile Layer Format = CSV)`);
  }
  for (let y = 0; y < map.height; y++) {
    let row = '';
    for (let x = 0; x < map.width; x++) {
      const gid = data[y * map.width + x] & GID_MASK;
      if (!gid) {
        row += def.fallback;
        continue;
      }
      const ch = chars.get(gid - firstgid);
      if (!ch) throw new Error(`${where}: ô (${x}, ${y}) không thuộc tileset ${source}`);
      row += ch;
    }
    def.rows.push(row);
  }

  for (const layer of layers) {
    if (layer.type !== 'objectgroup') continue;
    if (layer.name === SIGNS_LAYER) {
      const signs: Record<string, string[]> = {};
      for (const o of layer.objects) {
        const { text } = readProperties(o.properties);
        signs[`${px(o.x)},${px(o.y)}`] = String(text ?? '').split('\n');
      }
      def.signs = signs;
    } else if (layer.name === POINTS_LAYER) {
      for (const o of layer.objects) {
        if (!POINT_FIELDS.includes(o.name)) throw new Error(`${where}: điểm '${o.name}' lạ (chỉ dùng ${POINT_FIELDS.join(', ')})`);
        def[o.name] = { x: px(o.x), y: px(o.y), ...readProperties(o.properties) };
      }
    } else {
      def[layer.name] = layer.objects.map((o) => objectToElement(layer.name, o, where));
    }
  }
  // Thuộc tính bản đồ ghi sau cùng: trùng tên với lớp object thì lỗi (dễ nhầm)
  for (const [k, v] of Object.entries(fields)) {
    if (k in def && k !== 'fallback') throw new Error(`${where}: '${k}' vừa là thuộc tính vừa là lớp / điểm`);
    def[k] = v;
  }
  return def;
}
