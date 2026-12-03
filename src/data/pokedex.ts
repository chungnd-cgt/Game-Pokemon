import DEX_JSON from './pokedex.json' with { type: 'json' };
import type { SpeciesId, StatKey, TypeId } from '../types/domain.ts';

/** Một mục Pokédex (pokedex.json, dữ liệu gốc từ pokemondb.net, chữ tiếng Anh) */
export interface DexEntry {
  /** Số Pokédex quốc gia */
  id: number;
  slug: SpeciesId;
  name: string;
  types: TypeId[];
  stats: Record<StatKey | 'total', number>;
  /** Loại Pokémon, vd "Seed Pokémon" */
  species: string;
  height: string;
  weight: string;
  abilities: { name: string; desc: string; hidden: boolean }[];
  /** vd "1 Sp. Atk" (data/stats.ts: parseEvYield) */
  evYield: string;
  catchRate: number;
  baseFriendship: number;
  baseExp: number;
  growthRate: string;
  eggGroups: string;
  /** vd "87.5% male, 12.5% female" (data/stats.ts: parseFemaleRatio) */
  gender: string;
  typeDefenses: Record<TypeId, number>;
  entry: { game: string; text: string };
}

// 151 Pokémon thế hệ 1, nhập từ pokemondb.net bằng scripts/import-pokedex.mjs
// Ranh giới dữ liệu JSON: gán vào DexEntry[] để tsc kiểm tra file JSON khớp đúng dạng ở trên
export const DEX: DexEntry[] = DEX_JSON;
export const DEX_BY_SLUG: Record<SpeciesId, DexEntry> = Object.fromEntries(DEX.map((p) => [p.slug, p]));

export const dexNo = (id: number | string): string => String(id).padStart(3, '0');
