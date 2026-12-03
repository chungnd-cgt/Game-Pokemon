import type { EncounterEntry } from '../../types/domain.ts';
import type { NpcDef, TrainerDef } from '../npcs.ts';
import * as ch2 from './ch2.ts';
import * as ch3 from './ch3.ts';
import * as ch4a from './ch4a.ts';
import * as ch4b from './ch4b.ts';
import * as ch5 from './ch5.ts';
import * as villagesA from './villagesA.ts';
import * as villagesB from './villagesB.ts';

// Gom dữ liệu bổ sung của các phần mở rộng bản đồ
const PARTS = [ch2, ch3, ch4a, ch4b, ch5, villagesA, villagesB];
export const EXTRA_TRAINERS: TrainerDef[] = PARTS.flatMap((p) => p.TRAINERS);
export const EXTRA_NPCS: NpcDef[] = PARTS.flatMap((p) => p.NPCS);
export const EXTRA_ENCOUNTERS: Record<string, EncounterEntry[]> = Object.assign({}, ...PARTS.map((p) => p.ENCOUNTERS));
