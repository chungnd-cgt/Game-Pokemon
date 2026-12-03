import type { StageKey, StatKey, Stats } from '../types/domain.ts';

// Các chỉ số của Pokémon và giới hạn IV / EV
export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
// Chỉ số đổi được bậc trong trận (không có HP)
export const STAGE_KEYS: StageKey[] = ['atk', 'def', 'spAtk', 'spDef', 'speed', 'accuracy', 'evasion'];

// Tên chỉ số: giữ tiếng Anh viết tắt cho gọn (giống game gốc bản tiếng Anh), dùng chung mọi nơi
// (trận đấu, thẻ bậc chỉ số, màn chi tiết, Pokédex, tính cách, EV, mô tả đặc tính / vật phẩm)
export const STAT_NAMES: Record<StatKey | StageKey, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spAtk: 'SpA',
  spDef: 'SpD',
  speed: 'Spe',
  accuracy: 'Accuracy',
  evasion: 'Evasion',
};
export const STAT_SHORT = STAT_NAMES;
export const STAGE_SHORT = STAT_NAMES;
// Bậc chỉ số hiện thành thẻ dưới thanh HP (độ chính xác / né tránh không hiện thẻ, chỉ báo bằng lời)
export const CHIP_STAGE_KEYS: StageKey[] = ['atk', 'def', 'spAtk', 'spDef', 'speed'];

// IV (chỉ số cá thể) mỗi chỉ số từ IV_MIN tới IV_MAX (hiện 01-31, không có 00)
export const IV_MIN = 1;
export const IV_MAX = 31;
export const EV_MAX_STAT = 252;
export const EV_MAX_TOTAL = 510;
export const STAGE_MAX = 6;

const YIELD_NAMES: Record<string, StatKey> = { HP: 'hp', Attack: 'atk', Defense: 'def', 'Sp. Atk': 'spAtk', 'Sp. Def': 'spDef', Speed: 'speed' };

// "1 Sp. Atk" / "2 Speed, 1 Attack" (dữ liệu Pokédex) -> { spAtk: 1 }
export function parseEvYield(text: string): Partial<Stats> {
  const out: Partial<Stats> = {};
  for (const part of text.split(',')) {
    const m = part.trim().match(/^(\d+)\s+(.+)$/);
    if (m && YIELD_NAMES[m[2]]) out[YIELD_NAMES[m[2]]] = Number(m[1]);
  }
  return out;
}

// "87.5% male, 12.5% female" -> 0.125 (tỉ lệ cái); "Genderless" -> null
export function parseFemaleRatio(text: string): number | null {
  const m = text.match(/([\d.]+)% female/);
  return m ? Number(m[1]) / 100 : null;
}

// Object.fromEntries không giữ được tên khoá nên ép về Stats (đủ 6 khoá theo STAT_KEYS)
export const emptyStats = (v = 0): Stats => Object.fromEntries(STAT_KEYS.map((k) => [k, v])) as Stats;
