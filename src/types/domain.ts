// Kiểu dữ liệu dùng chung của game (Pokémon, chiêu, vật phẩm...). Kiểu riêng của từng phần (trận đấu, bản lưu, bản đồ...)
// khai báo ngay trong module của phần đó.

/** Chỉ số: HP, Tấn công, Phòng thủ, Tấn công đặc biệt, Phòng thủ đặc biệt, Tốc độ */
export type StatKey = 'hp' | 'atk' | 'def' | 'spAtk' | 'spDef' | 'speed';
export type Stats = Record<StatKey, number>;
/** Chỉ số tăng / giảm theo bậc trong trận (không có HP, thêm Chính xác / Né tránh) */
export type StageKey = Exclude<StatKey, 'hp'> | 'accuracy' | 'evasion';

/** Mã hệ (data/types.ts: TYPES), vd 'fire' */
export type TypeId = string;
/** Mã loài (slug), vd 'pikachu' */
export type SpeciesId = string;
export type MoveId = string;
export type ItemId = string;
export type AbilityId = string;

export type Facing = 'up' | 'down' | 'left' | 'right';
/** Giới tính của Pokémon / nhân vật (Pokémon không có giới tính: null) */
export type Gender = 'male' | 'female';
/** Trạng thái bất lợi kéo dài: bỏng, đóng băng, tê liệt, trúng độc, ngủ */
export type StatusId = 'brn' | 'frz' | 'par' | 'psn' | 'slp';
export type MoveCategory = 'physical' | 'special' | 'status';

export interface Move {
  id: MoveId;
  name: string;
  type: TypeId;
  category: MoveCategory;
  /** null: chiêu không gây sát thương theo công thức (chiêu trạng thái, sát thương cố định...) */
  power: number | null;
  /** null: luôn trúng */
  accuracy: number | null;
  pp: number;
  priority: number;
  contact?: boolean;
  flinch?: number;
  bind?: boolean;
  /** [trạng thái gây ra, xác suất %], vd ['par', 30] */
  status?: [StatusId, number];
  confuse?: number;
  stages?: Partial<Record<StageKey, number>>;
  chance?: number;
  drain?: number;
  highCrit?: boolean;
  breaksScreens?: boolean;
  self?: boolean;
  freesBind?: boolean;
  punch?: boolean;
  weightPower?: boolean;
  crash?: number;
  rampage?: boolean;
  recoil?: number;
  /** Số đòn: cố định hoặc [ít nhất, nhiều nhất] */
  hits?: number | [number, number];
  explode?: boolean;
  steal?: boolean;
  knockOff?: boolean;
  /** Độ chính xác khi có thời tiết (vd Thunder trúng chắc khi mưa); null: luôn trúng */
  weatherAccuracy?: Record<string, number | null>;
  /** Sát thương cố định: số HP, hoặc 'level' (bằng cấp người dùng) */
  fixedDamage?: number | 'level';
  sound?: boolean;
  powder?: boolean;
  rest?: boolean;
  weather?: string;
  attract?: boolean;
  taunt?: boolean;
  screen?: string;
  transform?: boolean;
}

/** Tiến hoá: lên cấp (level), dùng đá (item) hoặc khi được trao đổi (trade) */
export interface Evolution {
  to: SpeciesId;
  level?: number;
  item?: ItemId;
  trade?: boolean;
  /** Tiến hoá khi độ thân thiết đạt mức này (0..255) lúc lên cấp */
  happiness?: number;
  /** Cấp mà đội hình nhà huấn luyện đã tiến hoá sẵn (loài tiến hoá bằng trao đổi) */
  npcLevel?: number;
}

export interface SpeciesAbilities {
  normal: AbilityId[];
  hidden: AbilityId | null;
}

export interface Species {
  id: SpeciesId;
  dexId: number;
  name: string;
  types: TypeId[];
  base: Stats;
  catchRate: number;
  baseExp: number;
  growthRate: string;
  evYield: Partial<Stats>;
  /** Tỉ lệ cái (0-1), null: không có giới tính */
  femaleRatio: number | null;
  abilities: SpeciesAbilities;
  /** Màu / đặc điểm để vẽ hình tạm khi thiếu ảnh (gfx/textures.ts) */
  color: number;
  belly: number;
  features: string[];
  desc?: string;
  evolution?: Evolution[];
  /** Chiêu học khi lên cấp: [cấp, mã chiêu] */
  learnset: [number, MoveId][];
  /** Chiêu học ngay khi tiến hoá thành loài này */
  evolutionMoves: MoveId[];
}

export type ItemKind = string;

export interface Item {
  name: string;
  kind: ItemKind;
  price: number;
  icon: string;
  desc: string;
  bonus?: number;
  master?: boolean;
  heal?: number;
  healPct?: number;
  revivePct?: number;
  cure?: StatusId[];
  confusion?: boolean;
  color?: string;
  held?: string;
  boostType?: TypeId;
  fieldOnly?: boolean;
  sell?: number;
  teaches?: MoveId;
  learners?: SpeciesId[];
  hidden?: boolean;
  fossil?: SpeciesId;
  mount?: string;
  species?: SpeciesId;
  rod?: string;
  steps?: number;
  berry?: boolean;
  pinch?: boolean;
  pp?: number;
  ev?: StatKey;
  types?: TypeId[];
  universal?: boolean;
}

export interface Ability {
  name: string;
  desc: string;
}

export interface Nature {
  id: string;
  name: string;
  /** Chỉ số được tăng 10% / bị giảm 10% (null: tính cách trung tính) */
  up: StatKey | null;
  down: StatKey | null;
}

/** Một Pokémon cụ thể của người chơi / nhà huấn luyện / hoang dã (game/monster.ts: createMonster) */
export interface Monster extends Stats {
  uid: number;
  speciesId: SpeciesId;
  name: string;
  level: number;
  exp: number;
  /** Nhóm tốc độ lên cấp (growthRate của loài lúc tạo) */
  expRate: string;
  maxHp: number;
  moves: MoveId[];
  /** PP còn lại theo chiêu */
  pp: Record<MoveId, number>;
  happiness: number;
  ivs: Stats;
  evs: Stats;
  nature: string;
  ability: AbilityId;
  hiddenAbility: boolean;
  gender: Gender | null;
  shiny: boolean;
  status: StatusId | null;
  sleepTurns: number;
  heldItem: ItemId | null;
  /** Bóng đã bắt (hiện trong thông tin Pokémon) */
  ball?: ItemId;
  /** Nhà huấn luyện gốc (Pokémon nhận qua trao đổi) */
  ot?: string;
  /** Vùng bắt được (data/regions.ts), ghi lúc về tay người chơi (game/state.ts: addCaught) */
  region?: string;
}

/** Một dòng trong bảng Pokémon hoang dã (data/encounters.ts) */
export interface EncounterEntry {
  species: SpeciesId;
  min: number;
  max: number;
  /** Trọng số (tổng mỗi bảng thường là 100) */
  weight: number;
  /** Chỉ xuất hiện vào buổi này (game/clock.ts) */
  time?: string;
}
