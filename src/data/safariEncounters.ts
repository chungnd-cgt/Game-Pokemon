import type { EncounterEntry } from '../types/domain.ts';

// Bảng Pokémon hoang dã của Khu Safari (bản đồ: src/maps/safari/*.tmj)

// Khu Safari: cấp 30-40, nhiều loài hiếm, có loài không gặp ở nơi nào khác ngoài tự nhiên: Bulbasaur, Charmander,
// Squirtle, Arcanine, Ninetales, Exeggutor, Vileplume, Victreebel, Starmie. Mỗi bảng tổng trọng số = 100 (trọng số là %):
// 1%: Bulbasaur, Charmander, Squirtle, Eevee • 5%: Kangaskhan, Scyther, Dratini, Lapras •
// 10%: Exeggutor, Arcanine, Ninetales, Vileplume, Victreebel, Starmie, Chansey. Khu Effort: mỗi bãi
// đúng một loài cho +3 EV một chỉ số, cấp thấp (10-12) để luyện nhanh
export const SAFARI_ENCOUNTERS: Record<string, EncounterEntry[]> = {
  'safari-forest': [
    { species: 'venonat', min: 30, max: 34, weight: 18 },
    { species: 'paras', min: 30, max: 34, weight: 15 },
    { species: 'oddish', min: 30, max: 34, weight: 14 },
    { species: 'bellsprout', min: 30, max: 34, weight: 12 },
    { species: 'tangela', min: 32, max: 36, weight: 8 },
    { species: 'pinsir', min: 33, max: 37, weight: 7 },
    { species: 'scyther', min: 33, max: 37, weight: 5 },
    { species: 'vileplume', min: 38, max: 40, weight: 10 },
    { species: 'victreebel', min: 38, max: 40, weight: 10 },
    { species: 'bulbasaur', min: 30, max: 32, weight: 1 },
  ],
  'safari-hills': [
    { species: 'rhyhorn', min: 31, max: 35, weight: 18 },
    { species: 'cubone', min: 30, max: 34, weight: 16 },
    { species: 'ponyta', min: 30, max: 34, weight: 15 },
    { species: 'growlithe', min: 30, max: 34, weight: 13 },
    { species: 'onix', min: 32, max: 36, weight: 10 },
    { species: 'magmar', min: 34, max: 38, weight: 4 },
    { species: 'electabuzz', min: 34, max: 38, weight: 3 },
    { species: 'arcanine', min: 38, max: 40, weight: 10 },
    { species: 'ninetales', min: 38, max: 40, weight: 10 },
    { species: 'charmander', min: 30, max: 32, weight: 1 },
  ],
  'safari-meadow': [
    { species: 'nidoran-f', min: 30, max: 34, weight: 16 },
    { species: 'nidoran-m', min: 30, max: 34, weight: 16 },
    { species: 'doduo', min: 30, max: 34, weight: 15 },
    { species: 'exeggcute', min: 30, max: 34, weight: 14 },
    { species: 'tauros', min: 33, max: 37, weight: 13 },
    { species: 'kangaskhan', min: 33, max: 37, weight: 5 },
    { species: 'exeggutor', min: 38, max: 40, weight: 10 },
    { species: 'chansey', min: 32, max: 36, weight: 10 },
    { species: 'eevee', min: 30, max: 32, weight: 1 },
  ],
  'safari-lake': [
    { species: 'psyduck', min: 30, max: 34, weight: 24 },
    { species: 'slowpoke', min: 30, max: 34, weight: 24 },
    { species: 'krabby', min: 30, max: 34, weight: 20 },
    { species: 'seel', min: 31, max: 35, weight: 16 },
    { species: 'lickitung', min: 33, max: 37, weight: 9 },
    { species: 'mr-mime', min: 33, max: 37, weight: 6 },
    { species: 'squirtle', min: 30, max: 32, weight: 1 },
  ],
  'safari-lake-surf': [
    { species: 'seel', min: 32, max: 36, weight: 32 },
    { species: 'horsea', min: 30, max: 34, weight: 28 },
    { species: 'staryu', min: 30, max: 34, weight: 15 },
    { species: 'dragonair', min: 36, max: 40, weight: 5 },
    { species: 'dratini', min: 30, max: 34, weight: 5 },
    { species: 'lapras', min: 35, max: 40, weight: 5 },
    { species: 'starmie', min: 36, max: 40, weight: 10 },
  ],
  'safari-lake-old': [
    { species: 'magikarp', min: 20, max: 25, weight: 70 },
    { species: 'goldeen', min: 20, max: 25, weight: 30 },
  ],
  'safari-lake-good': [
    { species: 'goldeen', min: 28, max: 32, weight: 55 },
    { species: 'horsea', min: 28, max: 32, weight: 40 },
    { species: 'dratini', min: 28, max: 32, weight: 5 },
  ],
  'safari-lake-super': [
    { species: 'seaking', min: 34, max: 38, weight: 55 },
    { species: 'dragonair', min: 36, max: 40, weight: 25 },
    { species: 'gyarados', min: 38, max: 40, weight: 15 },
    { species: 'dratini', min: 32, max: 36, weight: 5 },
  ],
  'effort-hp': [{ species: 'wigglytuff', min: 10, max: 12, weight: 100 }],
  'effort-def': [{ species: 'poliwrath', min: 10, max: 12, weight: 100 }],
  'effort-atk': [{ species: 'victreebel', min: 10, max: 12, weight: 100 }],
  'effort-spatk': [{ species: 'alakazam', min: 10, max: 12, weight: 100 }],
  'effort-spdef': [{ species: 'blastoise', min: 10, max: 12, weight: 100 }],
  'effort-speed': [{ species: 'pidgeot', min: 10, max: 12, weight: 100 }],
};
