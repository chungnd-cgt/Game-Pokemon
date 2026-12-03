// 25 tính cách: mỗi tính cách tăng 10% một chỉ số, giảm 10% một chỉ số khác (HP không bị ảnh hưởng).
// Tính cách có up = down là trung tính, không đổi gì.
import type { Nature, StatKey } from '../types/domain.ts';

// [mã, tên, chỉ số tăng, chỉ số giảm]
const LIST: [string, string, StatKey, StatKey][] = [
  ['hardy', 'Hardy', 'atk', 'atk'],
  ['lonely', 'Lonely', 'atk', 'def'],
  ['brave', 'Brave', 'atk', 'speed'],
  ['adamant', 'Adamant', 'atk', 'spAtk'],
  ['naughty', 'Naughty', 'atk', 'spDef'],
  ['bold', 'Bold', 'def', 'atk'],
  ['docile', 'Docile', 'def', 'def'],
  ['relaxed', 'Relaxed', 'def', 'speed'],
  ['impish', 'Impish', 'def', 'spAtk'],
  ['lax', 'Lax', 'def', 'spDef'],
  ['timid', 'Timid', 'speed', 'atk'],
  ['hasty', 'Hasty', 'speed', 'def'],
  ['serious', 'Serious', 'speed', 'speed'],
  ['jolly', 'Jolly', 'speed', 'spAtk'],
  ['naive', 'Naive', 'speed', 'spDef'],
  ['modest', 'Modest', 'spAtk', 'atk'],
  ['mild', 'Mild', 'spAtk', 'def'],
  ['quiet', 'Quiet', 'spAtk', 'speed'],
  ['bashful', 'Bashful', 'spAtk', 'spAtk'],
  ['rash', 'Rash', 'spAtk', 'spDef'],
  ['calm', 'Calm', 'spDef', 'atk'],
  ['gentle', 'Gentle', 'spDef', 'def'],
  ['sassy', 'Sassy', 'spDef', 'speed'],
  ['careful', 'Careful', 'spDef', 'spAtk'],
  ['quirky', 'Quirky', 'spDef', 'spDef'],
];

export const NATURES: Record<string, Nature> = Object.fromEntries(
  LIST.map(([id, name, up, down]) => [id, { id, name, up: up === down ? null : up, down: up === down ? null : down }]),
);
export const NATURE_IDS: string[] = LIST.map(([id]) => id);

// Hệ số tính cách cho một chỉ số: 1.1 (tăng), 0.9 (giảm) hoặc 1
// natureId null (Pokémon chưa có tính cách): không có trong NATURES nên hệ số là 1
export function natureMultiplier(natureId: string | null, stat: StatKey): number {
  // null thành khoá 'null' (không có tính cách nào tên đó); ép kiểu chỉ để tra bảng
  const n: Nature | undefined = NATURES[natureId as string];
  if (!n?.up) return 1;
  if (n.up === stat) return 1.1;
  if (n.down === stat) return 0.9;
  return 1;
}
