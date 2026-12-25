// Pokémon đi theo người chơi: kiểu di chuyển và tiếng kêu.
// Kiểu di chuyển (WorldScene.animateFollower):
//  'walk'  (mặc định) bước mượt, hơi lắc lư theo nhịp bước
//  'hop'   không có chân (cá, nòng nọc, sao biển, vỏ sò, đá...): nhảy từng bước
//  'fly'   có cánh: bay cao hơn mặt đất, vỗ cánh liên tục, bóng dưới đất nhỏ và mờ
//  'float' lơ lửng không cánh (ma, khí độc, nam châm): bồng bềnh chậm
import type { SpeciesId } from '../types/domain.ts';
import { DEX_BY_SLUG } from './pokedex.ts';

/** Kiểu di chuyển của Pokémon đi theo ('walk' là mặc định, không ghi trong STYLES) */
export type FollowStyle = 'walk' | 'hop' | 'fly' | 'float';

const STYLES: Record<Exclude<FollowStyle, 'walk'>, SpeciesId[]> = {
  fly: [
    'pidgey', 'pidgeotto', 'pidgeot', 'zubat', 'golbat', 'charizard', 'aerodactyl', 'dragonite',
    'butterfree', 'beedrill', 'venomoth', 'spearow', 'fearow', 'farfetchd', 'scyther', 'articuno', 'zapdos', 'moltres',
  ],
  float: ['gastly', 'haunter', 'koffing', 'weezing', 'magnemite', 'magneton', 'mew', 'mewtwo', 'porygon'],
  hop: [
    'magikarp', 'goldeen', 'seaking', 'poliwag', 'shellder', 'cloyster', 'staryu', 'starmie', 'tentacool', 'tentacruel',
    'geodude', 'graveler', 'voltorb', 'electrode', 'seel', 'dewgong', 'lapras',
    'metapod', 'kakuna', 'horsea', 'seadra', 'krabby', 'kingler', 'omanyte', 'omastar', 'kabuto', 'ditto', 'exeggcute',
    'diglett', 'dugtrio', 'jigglypuff',
  ],
};

const BY_SPECIES: Record<SpeciesId, string> = Object.fromEntries(Object.entries(STYLES).flatMap(([style, ids]) => ids.map((id) => [id, style])));

export const followStyle = (speciesId: SpeciesId): string => BY_SPECIES[speciesId] ?? 'walk';

// Cỡ Pokémon đi theo theo chiều cao thật trong Pokédex ("0.7 m (2′04″)"): con 0,5 m là cỡ gốc (1), mỗi lần cao gấp đôi
// thì to thêm 0,45 (thang log: con nhỏ không bé tí, con khổng lồ không che cả màn hình), trong khoảng FOLLOW_SIZE_MIN..MAX.
// Vd Pikachu 0,4 m ~0,86 • Charmander 0,6 m ~1,12 • Ivysaur 1 m 1,45 • Charizard 1,7 m ~1,79 (cao ngang người chơi)
// • Snorlax 2,1 m ~1,93 • Onix: MAX
export const FOLLOW_SIZE_MIN = 0.8;
export const FOLLOW_SIZE_MAX = 2.2;
export function followSize(speciesId: SpeciesId): number {
  const meters = Number.parseFloat(DEX_BY_SLUG[speciesId]?.height ?? '');
  if (!Number.isFinite(meters) || meters <= 0) return 1;
  const k = 1 + 0.45 * Math.log2(meters / 0.5);
  return Math.round(Math.min(FOLLOW_SIZE_MAX, Math.max(FOLLOW_SIZE_MIN, k)) * 100) / 100;
}
export const FOLLOW_STYLE_SPECIES = BY_SPECIES;

// Tiếng kêu khi nói chuyện với Pokémon đi theo. Loài không ghi ở đây thì kêu theo tên: âm đầu lặp lại hoặc cả tên
export const CRIES: Record<SpeciesId, string[]> = {
  pikachu: ['Pika pika!', 'Pikachu!', 'Pi-ka!'],
  raichu: ['Rai rai!', 'Raichu!'],
  charmander: ['Char char!', 'Charmander!'],
  squirtle: ['Squirtle squirtle!', 'Squirt!'],
  bulbasaur: ['Bulba!', 'Bulbasaur!'],
  meowth: ['Meo meo!', 'Meowth!'],
  psyduck: ['Psy...?', 'Psyyy...'],
  eevee: ['Vee!', 'Ee-vee!'],
  snorlax: ['Khò... khò...', 'Snorlaaax...'],
  magikarp: ['Karp! Karp!', '*Đớp đớp*'],
  gastly: ['Gaaas...', 'Hehehe...'],
  haunter: ['Haunter...', 'Hehehe...'],
  gengar: ['Gengar!', 'Hehehe!'],
  voltorb: ['Bzzt!', 'Volt!'],
  electrode: ['Bzzzt!', 'Electrode!'],
  magnemite: ['Bzzz... bíp!', 'Magne!'],
  magneton: ['Bzzz... bíp bíp!', 'Magneton!'],
  koffing: ['Koff... koff...', 'Koffing!'],
  weezing: ['Weeez...', 'Weezing!'],
  slowpoke: ['Slooow...?', '...Poke?'],
  lapras: ['Laaa~', 'Lapras!'],
};

const syllable = (name: string): string => /^[^aeiouy]*[aeiouy]+[^aeiouy]?/i.exec(name)?.[0] ?? name;

export function followerCry(speciesId: SpeciesId, name: string, rng: () => number = Math.random): string {
  const syl = syllable(name);
  const cries = CRIES[speciesId] ?? [`${syl} ${syl.toLowerCase()}!`, `${name}!`, `${syl}-${syl.toLowerCase()}!`];
  return cries[Math.floor(rng() * cries.length)];
}
