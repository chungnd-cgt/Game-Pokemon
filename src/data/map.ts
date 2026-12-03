import type { Facing, ItemId, SpeciesId } from '../types/domain.ts';
import type { RespawnSpot } from '../game/state.ts';
import type { SavePosition } from '../game/save.ts';
import type { TileSetName } from '../maps/tiled.ts';
import { furnishHouses } from './npcHouses.ts';
import { CAVE_TILES, INDOOR_TILES, OUTDOOR_TILES, garlandLights, lanternPoleLights, streetLampLights } from './tiles.ts';
import type { LightSpot, TileInfo, TileTable } from './tiles.ts';

// Các bản đồ trong game. Bản đồ vẽ bằng Tiled: src/maps/<nhóm>/<id>.tmj (cách vẽ / sửa: src/maps/README.md), lúc build
// được chuyển sẵn thành dữ liệu dưới đây (vite.config.js: tiledMaps, src/maps/tiled.ts). Ký tự ô: xem data/tiles.ts.
// warps: ô chuyển sang bản đồ khác khi bước lên { x, y, to, tx, ty, facing, cave, enter } (cave: hiệu ứng ra vào hang;
//  enter: chỉ bước vào được theo hướng này, vd cầu thang chỉ vào từ phía thảm)
// heal: chỗ đứng trước Y tá Joy (Pokémon Center), thua trận / dùng Escape Rope thì về đây
// place: khu vực trên bản đồ vùng (data/region.ts); trong nhà thì lấy theo bản đồ ngoài cửa
// Pokémon Center / Poké Mart các thị trấn khác và nhà dân có nội thất do code dựng thêm (bên dưới, data/npcHouses.ts)

/** Ô trên bản đồ */
export interface MapPoint {
  x: number;
  y: number;
}
/** Khung ô [x1, y1, x2, y2], tính cả hai đầu */
export type MapRect = [number, number, number, number];
/** Điểm lẻ của bản đồ (lớp points: entry, heal, emblem, center, mart) */
export interface MapSpot extends MapPoint {
  facing?: Facing;
}

/** Ô chuyển sang bản đồ khác khi bước lên */
export interface MapWarp extends MapPoint {
  to: string;
  tx: number;
  ty: number;
  facing: Facing;
  /** Chỉ bước vào được theo hướng này (vd cầu thang chỉ vào từ phía thảm) */
  enter?: Facing;
  stairs?: boolean;
  /** Hiệu ứng ra vào hang */
  cave?: boolean;
  oneWay?: boolean;
  resetLeague?: boolean;
}

export type BuildingType = 'house' | 'lab' | 'center' | 'mart' | 'gym' | 'bikeShop' | 'store' | 'league';

/** Toà nhà ngoài trời: khối (x, y, w, h), cửa và bản đồ bên trong (to) */
export interface MapBuilding extends MapPoint {
  type: BuildingType;
  w: number;
  h: number;
  name?: string;
  door: MapPoint;
  /** Bản đồ trong nhà (nhà dân chưa có thì furnishHouses dựng thêm) */
  to?: string;
  floors?: number;
  style?: string;
  roof?: string;
  locked?: boolean;
}

/** Đồ vật trên bản đồ (vật phẩm nhặt được, cây quả mọng, đồ xem được...) */
export interface MapObject extends MapPoint {
  kind: string;
  id?: string;
  name?: string;
  type?: string;
  item?: ItemId;
  qty?: number;
  /** Vật phẩm dưới nước (lướt nước mới nhặt được) */
  surf?: boolean;
  respawnDays?: number;
  icon?: boolean;
  /** Cây quả mọng: loại quả và bậc */
  berry?: ItemId;
  tier?: number;
  species?: SpeciesId;
  mark?: string;
  look?: string;
  dy?: number;
  lines?: string[];
  /** Cờ cốt truyện: chỉ hiện tới khi có cờ until / sau khi có cờ after */
  until?: string;
  after?: string;
  quest?: string;
  flag?: string;
  group?: string;
  badge?: string;
  choice?: string;
}

/** Khu bụi cỏ có Pokémon hoang dã: bảng table trong data/encounters.ts */
export interface MapArea {
  rect: MapRect;
  name?: string;
  table: string;
}

/** Bảng Pokémon dưới nước: lướt nước và câu cá bằng từng loại cần */
export interface MapWater {
  name: string;
  surf: string;
  oldRod: string;
  goodRod: string;
  superRod: string;
}

/** Lối ra bị chặn khi chưa đủ huy hiệu / chưa xong việc ở làng */
export interface MapGate {
  rect: MapRect;
  name?: string;
  type?: string;
  badge?: string;
  badges?: number;
  village?: string;
}

/** Ô dịch chuyển trong gym: tới ô (tx, ty) */
export interface MapPad extends MapPoint {
  tx: number;
  ty: number;
}

/** Đồ đạc lớn trong nhà (gfx/props.ts) */
export interface MapProp extends MapPoint {
  kind: string;
  name?: string;
  type?: string;
  alt?: boolean;
  color?: string;
}

/** Mái nhà trang trí (lớp houses) */
export interface MapHouse extends MapPoint {
  roof: string;
  name?: string;
  type?: string;
}

/** Thảm trong nhà: [x1, y1, x2, y2, màu, màu viền, kiểu] */
export type MapRug = [number, number, number, number, string, string, string?];

/** Dữ liệu một bản đồ (từ Tiled, hoặc dựng bằng code: Pokémon Center / Poké Mart các thị trấn, nhà dân) */
export interface MapDef {
  /** Tên hiện khi vào bản đồ */
  name: string;
  /** Bộ ký tự ô (data/tiles.ts) */
  tiles: TileTable;
  /** Ký tự ô ngoài bản đồ */
  fallback: string;
  rows: string[];
  indoor?: boolean;
  cave?: boolean;
  /** Khu vực trên bản đồ vùng (data/region.ts) */
  place?: string;
  /** Cửa ra (trong nhà): về ô ngay trước cửa ngoài thị trấn */
  exit?: { to: string; x: number; y: number };
  buildings?: MapBuilding[];
  warps?: MapWarp[];
  objects?: MapObject[];
  signs?: Record<string, string[]>;
  areas?: MapArea[];
  water?: MapWater | null;
  gates?: MapGate[];
  pads?: MapPad[];
  clearedPads?: MapPad[];
  props?: MapProp[];
  houses?: MapHouse[];
  entry?: MapSpot;
  heal?: MapSpot;
  emblem?: MapSpot;
  center?: MapSpot;
  mart?: MapSpot;
  // Trong nhà (gfx/interior.ts)
  theme?: string;
  chamfer?: number;
  foyer?: boolean;
  rugs?: MapRug[];
  /** Đồ treo tường: cột -> loại */
  wallDecor?: Record<string, string>;
  carpet?: { y1: number; y2: number };
  bedColor?: string;
  martTier?: number;
  shelfGoods?: string;
  // Ngoài trời / hang
  climate?: string;
  snow?: boolean;
  caveTheme?: string;
  dark?: boolean;
  hyacinth?: number;
  autumn?: number;
  lanternGarlands?: boolean;
  noDecor?: boolean;
  graves?: boolean;
  // Gym: huy hiệu, câu đố và lời báo
  badge?: string;
  clearLine?: string;
  windy?: boolean;
  vents?: boolean;
  resetFlags?: string[];
  boulders?: [number, number][];
  toggleLine?: string;
  barrierLine?: string;
  switchLine?: string;
  gateLine?: string;
  trapLine?: string;
}

/** Bản đồ vẽ bằng Tiled sau khi chuyển (maps/tiled.ts: RawMapDef): tiles còn là TÊN bộ ký tự ô */
type DrawnMapDef = Omit<MapDef, 'tiles'> & { id: string; order: number; tiles: TileSetName };

const TILESETS: Record<TileSetName, TileTable> = { outdoor: OUTDOOR_TILES, indoor: INDOOR_TILES, cave: CAVE_TILES };
// Ranh giới dữ liệu: import.meta.glob không biết kiểu; mỗi file .tmj được plugin tiledMaps chuyển thành RawMapDef
// với các trường như MapDef (test bản đồ kiểm tra dữ liệu)
const DRAWN = Object.values(import.meta.glob<DrawnMapDef>('../maps/**/*.tmj', { eager: true, import: 'default' }));

// Thứ tự bản đồ (thuộc tính order trong Tiled, theo cốt truyện): Pokédex liệt kê nơi xuất hiện theo thứ tự này
const MAP_DEFS: Record<string, MapDef> = {};
for (const { id, order: _order, tiles, ...def } of DRAWN.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))) {
  if (MAP_DEFS[id]) throw new Error(`Trùng tên bản đồ: ${id} (tên file .tmj phải khác nhau)`);
  MAP_DEFS[id] = { ...def, tiles: TILESETS[tiles] };
}

// Pokémon Center / Poké Mart ở thị trấn khác: cùng nội thất, cửa ra dẫn về thị trấn đó
// (Thành phố Sông Nước có Trung tâm thương mại thay cho Poké Mart)
for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
  MAP_DEFS[`center${n}`] = { ...MAP_DEFS.center };
  if (n !== 5) MAP_DEFS[`mart${n}`] = { ...MAP_DEFS.mart };
}
// Pokémon Center / Poké Mart trong 8 làng nhỏ trước các thành phố có gym (src/maps/villages)
for (let n = 1; n <= 8; n++) {
  MAP_DEFS[`vcenter${n}`] = { ...MAP_DEFS.center };
  MAP_DEFS[`vmart${n}`] = { ...MAP_DEFS.mart };
}
// Nhà dân chưa có nội thất: dựng phòng và người ở (data/npcHouses.ts), vài nhà vẫn khoá cửa
furnishHouses(MAP_DEFS);

// Cửa ra của mọi toà nhà: thảm trong nhà dẫn về ô ngay trước cửa ngoài thị trấn
for (const [id, def] of Object.entries(MAP_DEFS)) {
  for (const b of def.buildings ?? []) {
    if (b.to) MAP_DEFS[b.to].exit = { to: id, x: b.door.x, y: b.door.y + 1 };
  }
}

// Hoa lá trang trí: rải lác đác hoa (f) và bụi lá (h) trên ô cỏ thường của bản đồ ngoài trời, cố định theo toạ độ
// (lần nào chơi cũng như nhau). Chừa lối chuyển bản đồ, trước cửa nhà, quanh biển báo và đồ vật; bản đồ tuyết chỉ có bụi lá
// thưa. Bản đồ nào không muốn thì khai báo noDecor: true.
const decoHash = (x: number, y: number, seed: number) => {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function decorate(id: string, def: MapDef) {
  if (def.indoor || def.cave || def.noDecor) return;
  const seed = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  const keep = new Set<string>();
  const around = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) keep.add(`${x + dx},${y + dy}`);
  };
  for (const w of def.warps ?? []) around(w.x, w.y, 2);
  for (const b of def.buildings ?? []) around(b.door.x, b.door.y + 1, 1);
  for (const o of def.objects ?? []) around(o.x, o.y, 1);
  // khoá biển báo luôn có dạng "x,y"
  for (const key of Object.keys(def.signs ?? {})) around(...(key.split(',').map(Number) as [number, number]), 1);
  const [flowers, shrubs] = def.snow ? [0, 0.02] : [0.035, 0.06];
  def.rows = def.rows.map((row, y) => [...row].map((ch, x) => {
    if (ch !== '.' || keep.has(`${x},${y}`)) return ch;
    const h = decoHash(x, y, seed);
    return h < flowers ? 'f' : h < shrubs ? 'h' : ch;
  }).join(''));
}
for (const [id, def] of Object.entries(MAP_DEFS)) decorate(id, def);

export class GameMap {
  // Trường của bản đồ: Object.assign chép từ MapDef trong constructor (declare: không sinh field, giữ đúng thứ tự khoá)
  declare name: string;
  declare tiles: TileTable;
  declare fallback: string;
  declare rows: string[];
  declare indoor: boolean;
  declare cave?: boolean;
  declare place?: string;
  declare exit?: { to: string; x: number; y: number };
  declare buildings: MapBuilding[];
  declare warps?: MapWarp[];
  declare objects: MapObject[];
  declare signs: Record<string, string[]>;
  declare areas: MapArea[];
  declare water: MapWater | null;
  declare gates?: MapGate[];
  declare pads?: MapPad[];
  declare clearedPads?: MapPad[];
  declare props?: MapProp[];
  declare houses?: MapHouse[];
  declare entry?: MapSpot;
  declare heal?: MapSpot;
  declare emblem?: MapSpot;
  declare center?: MapSpot;
  declare mart?: MapSpot;
  declare theme?: string;
  declare chamfer?: number;
  declare foyer?: boolean;
  declare rugs?: MapRug[];
  declare wallDecor?: Record<string, string>;
  declare carpet?: { y1: number; y2: number };
  declare bedColor?: string;
  declare martTier?: number;
  declare shelfGoods?: string;
  declare snow?: boolean;
  declare caveTheme?: string;
  declare dark?: boolean;
  declare hyacinth?: number;
  declare autumn?: number;
  declare lanternGarlands?: boolean;
  declare noDecor?: boolean;
  declare graves?: boolean;
  declare badge?: string;
  declare clearLine?: string;
  declare windy?: boolean;
  declare vents?: boolean;
  declare resetFlags?: string[];
  declare boulders?: [number, number][];
  declare toggleLine?: string;
  declare barrierLine?: string;
  declare switchLine?: string;
  declare gateLine?: string;
  declare trapLine?: string;
  // Trường tính trong constructor
  declare id: string;
  declare climate: string;
  declare width: number;
  declare height: number;
  declare lanterns: LightSpot[];
  // cleared: gym đã có huy hiệu (WorldScene đặt); calm: bộ ô đã tắt câu đố (calmTiles, tính một lần)
  declare cleared?: boolean;
  declare calm?: TileTable;

  constructor(id: string, def: MapDef) {
    // areas / water: khu có Pokémon hoang dã
    Object.assign(this, { buildings: [], signs: {}, objects: [], areas: [], water: null, indoor: false }, def);
    // Vùng khí hậu quyết định thời tiết (gfx/ambience.ts: CLIMATES): bản đồ tuyết là vùng tuyết, mặc định bình thường
    this.climate = def.climate ?? (def.snow ? 'snow' : 'normal');
    this.id = id;
    this.width = Math.max(...def.rows.map((r) => r.length));
    this.height = def.rows.length;
    // Cột đèn lồng và đèn đường đôi (Q): thắp sáng ban đêm (gfx/ambience.ts)
    // Cột đèn lồng (l): hai đèn treo trên xà; trong nhà / hang thì chỉ là một ô đèn
    this.lanterns = def.indoor || def.cave
      ? def.rows.flatMap((r, y) => [...r].flatMap((ch, x) => (ch === 'l' ? [{ x, y }] : [])))
      : lanternPoleLights(def.rows);
    if (def.lanternGarlands) this.lanterns.push(...garlandLights(def.rows, def.buildings ?? []));
    if (!def.indoor && !def.cave) this.lanterns.push(...streetLampLights(def.rows));
  }

  // Ngoài bản đồ hoặc ký tự lạ thì coi như ô cản (cây / tường)
  tileAt(x: number, y: number): string {
    const ch = this.rows[y]?.[x];
    return ch && this.tiles[ch] ? ch : this.fallback;
  }

  info(x: number, y: number): TileInfo {
    const ch = this.tileAt(x, y);
    return this.cleared ? this.calmTiles()[ch] : this.tiles[ch];
  }

  // Gym đã có huy hiệu (cleared, WorldScene đặt khi vào gym / thắng thủ lĩnh): câu đố ngừng hoạt động.
  // Than hồng / xoáy nước thành ô cản, miệng lò tắt, hố coi như đã lấp, băng hết trơn, gió tắt (windy)
  calmTiles(): TileTable {
    this.calm ??= Object.fromEntries(Object.entries(this.tiles).map(([ch, t]): [string, TileInfo] => {
      const { trap, vent, hole, ice, push, ...rest } = t;
      if (trap) return [ch, { ...rest, solid: true }];
      if (hole) return [ch, { ...rest, solid: false }];
      if (push && !this.windy) return [ch, t];
      return [ch, rest];
    }));
    return this.calm;
  }

  buildingAt(x: number, y: number): MapBuilding | null {
    return this.buildings.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) ?? null;
  }

  warpAt(x: number, y: number): MapWarp | null {
    return this.warps?.find((w) => w.x === x && w.y === y) ?? null;
  }

  doorAt(x: number, y: number): MapBuilding | null {
    return this.buildings.find((b) => b.door.x === x && b.door.y === y) ?? null;
  }

  isSolid(x: number, y: number): boolean {
    return Boolean(this.info(x, y).solid || this.buildingAt(x, y));
  }

  signAt(x: number, y: number): string[] | null {
    return this.signs[`${x},${y}`] ?? null;
  }

  // Khu bụi cỏ chứa ô (x, y), hoặc null
  areaAt(x: number, y: number): MapArea | null {
    return this.areas.find(({ rect: [x1, y1, x2, y2] }) => x >= x1 && x <= x2 && y >= y1 && y <= y2) ?? null;
  }

  // Lối ra bị chặn khi chưa có huy hiệu (gates: [{ rect, badge }])
  gateAt(x: number, y: number): MapGate | null {
    return this.gates?.find(({ rect: [x1, y1, x2, y2] }) => x >= x1 && x <= x2 && y >= y1 && y <= y2) ?? null;
  }

  objectAt(x: number, y: number): MapObject | null {
    return this.objects.find((o) => o.x === x && o.y === y) ?? null;
  }

  // Ô dịch chuyển trong gym (pads: [{ x, y, tx, ty }])
  // clearedPads: ô dịch chuyển đổi đích khi gym đã có huy hiệu
  padAt(x: number, y: number): MapPad | null {
    const at = (p: MapPad) => p.x === x && p.y === y;
    return (this.cleared && this.clearedPads?.find(at)) || this.pads?.find(at) || null;
  }
}

export const MAPS: Record<string, GameMap> = Object.fromEntries(Object.entries(MAP_DEFS).map(([id, def]) => [id, new GameMap(id, def)]));

// Chơi mới: thức dậy cạnh giường trong phòng ngủ trên tầng 2
export const SPAWN: SavePosition = { map: 'home2f', x: 3, y: 8, facing: 'down' };
// Chỗ đứng khi tải bản lưu (Tiếp tục). Bản đồ trong bản lưu không còn (bản cũ): về điểm bắt đầu.
// Bản đồ trong nhà đã sửa (nhà cũ 1 tầng thành 2 tầng) mà chỗ đứng giờ là đồ đạc: về chỗ đứng ở cửa vào.
// Chỉ xét trong nhà: ngoài trời ô "cản" có thể là mặt nước khi đang lướt nước (WorldScene tự đặt lại khối nước / thú cưỡi)
// Bản đồ đã bỏ: bản lưu đang đứng trong đó thì ra chỗ cũ ngoài trời (nhà bà Tư ở Pallet giờ là vườn nhỏ bên hồ)
const REMOVED_MAPS: Record<string, SavePosition> = { palletHouse: { map: 'route1', x: 4, y: 16, facing: 'down' } };

export function resumePosition(position: SavePosition): SavePosition {
  if (REMOVED_MAPS[position.map]) return { ...REMOVED_MAPS[position.map] };
  const map = MAPS[position.map];
  if (!map) return SPAWN;
  if (map.indoor && map.isSolid(position.x, position.y)) return map.entry ? { ...position, ...map.entry } : SPAWN;
  // Ngoài trời: bản đồ đã vẽ lại (vd Pallet thu nhỏ) mà chỗ đứng cũ giờ là cây / ngoài bản đồ thì về ô đi được gần nhất.
  // Đang lướt nước trên ô nước thì giữ nguyên.
  // mở rộng kiểu mảng để includes nhận được vehicle null / undefined
  const swimming = (['surf', 'waterRide'] as (string | null | undefined)[]).includes(position.vehicle) && map.tileAt(position.x, position.y) === 'w';
  if (!map.indoor && !swimming && map.isSolid(position.x, position.y)) {
    return { ...position, ...nearestOpen(map, position), vehicle: null, mount: null };
  }
  return position;
}

// Ô đi được (không cản, không phải lối chuyển bản đồ / bụi cỏ) gần (x, y) nhất
function nearestOpen(map: GameMap, { x, y }: MapPoint): MapPoint {
  let best: { x: number; y: number; d: number } | null = null;
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      if (map.isSolid(tx, ty) || map.warpAt(tx, ty) || map.info(tx, ty).encounter) continue;
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (!best || d < best.d) best = { x: tx, y: ty, d };
    }
  }
  // bản đồ nào cũng có ô đi được nên luôn tìm thấy
  return { x: best!.x, y: best!.y };
}

// Thua trận thì tỉnh dậy trong Pokémon Center, trước mặt Y tá Joy
export const HEAL_RESPAWN = { map: 'center', ...MAP_DEFS.center.heal, healer: 'Y tá Joy' };
// Chưa ghé Pokémon Center nào thì thua trận tỉnh dậy ở nhà, đứng trước sofa mẹ đang ngồi (story/chapter1.ts: mom)
export const HOME_RESPAWN: RespawnSpot = { map: 'home', x: 7, y: 4, facing: 'down', healer: 'Mẹ' };
