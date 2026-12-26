/**
 * WHAT IS KEPT FOR ONE VISITOR. Of everything they come across there is one thing that will do as a reminder, and there is a unit in which all of it stands side by side, each in its own rectangle of tape, with a slip of
 * paper: what it is, when they have seen it, and one remark. Whatever is too large has been made smaller.
 *
 * The Director says what they have seen and when, and what they are going to see (see Director.held). For the latter there is only the tape and the slip.
 */
import { M } from '../world/mats.ts';
import type { PropParams } from './registry.ts';

/** what the Director knows: what they have seen and at what time of day, what comes next, what time it is now, and when they stood where they are supposed to stand */
export interface Held { had: [string, string][]; next: string[]; now: string; soon: string; stood?: string }

/** what one reads on a clock, so many seconds after midnight */
export const oclock = (s: number): string => { const m = Math.floor((((s % 86400) + 86400) % 86400) / 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** where the one rectangle is that is meant for them: metres from the back of the unit, and half as wide and as long as it is */
export const SPOT = { z: 3.85, w: 0.575, l: 0.625 };

/** [type, params, across, further back (m), up, turned]: as seen from the front, which is where -z is */
type Thing = [string, PropParams, number?, number?, number?, number?];
interface Kept { w: number; l: number; say: string; t: Thing[] }
/** what cannot be shown is in a box */
const boxed = (w: number, h: number, l: number, say: string): Kept => ({ w: w + 0.35, l: l + 0.35, say, t: [['crate', { w, h, l, c: 0xa88f67 }]] });
/** by landmark, see attractors.ts */
export const KEEP: Record<string, Kept> = {
  dog: { w: 0.9, l: 1.25, say: 'HAS EATEN', t: [['dog', { v: 0, skin: M.carpetY }]] },
  waiting: { w: 1.4, l: 0.85, say: 'NUMBER NOT CALLED', t: [['wchairs', { n: 2, c: 0x3f6f87, miss: -1 }]] },
  pool: { w: 0.95, l: 1.0, say: 'DRIED OFF', t: [['startblock', {}]] },
  lamp: { w: 0.75, l: 1.6, say: 'STILL WARM', t: [['lamppost', { h: 2.4, i: 12 }, 0, 0.5]] },
  house: { w: 1.75, l: 0.7, say: 'ONLY THE FRONT', t: [['mini', { of: 'house', by: 0.19, lit: 3 }]] },
  dinner: { w: 1.45, l: 1.3, say: 'NOBODY WAS HUNGRY', t: [['laidtable', { n: 1 }]] },
  bed: { w: 1.2, l: 1.75, say: 'TOO SHORT NOW', t: [['bed', { w: 0.9, l: 1.5 }, 0, 0.78]] },
  stairs: { w: 1.3, l: 1.6, say: 'THE REST IS MISSING', t: [['stairs', { n: 5 }, 0, -0.68]] },
  doors: { w: 1.15, l: 0.7, say: 'LEADS TO 11', t: [['door', { two: 1, n: 11 }, 0, 0.05]] },
  mirror: { w: 1.2, l: 0.6, say: 'DO NOT UNCOVER', t: [['crate', { w: 0.95, h: 1.72, l: 0.07, qc: 1 }]] },
  birthday: { w: 1.25, l: 1.15, say: 'WHOSE?', t: [['roundtable', { r: 0.4 }], ['cake', { n: 7, on: 1 }, 0, 0, 0.742], ['balloon', { l: 1.15 }, 0.36, 0.22, 2.0]] },
  tv: { w: 1.0, l: 0.9, say: 'THEY ARE STILL IN IT', t: [['crt', { k: 0, s: 0.84 }, 0, -0.08]] },
  swings: { w: 1.75, l: 1.8, say: 'HAS STOPPED', t: [['swings', { n: 1, w: 1.25, h: 1.8 }]] },
  car: { w: 1.8, l: 1.0, say: 'NOT TO SCALE', t: [['mini', { of: 'shroud', by: 0.36, c: 0x9a9c98 }, 0, 0, 0, 90]] },
  desk: { w: 1.6, l: 1.0, say: 'NOBODY HAS RUNG', t: [['desk', {}, 0, 0.38], ['phone', {}, 0.3, 0.1, 0.732]] },
  garden: { w: 1.55, l: 1.55, say: 'HAS BEEN WATERED', t: [['tree', { h: 2.05 }]] },
  window: { w: 0.8, l: 0.75, say: 'HAS NOT MOVED', t: [['mannequin', { v: 1 }]] },
  booth: { w: 1.65, l: 0.75, say: 'NOT PAID', t: [['barrier', { l: 1.2 }, -0.5]] },
  school: { w: 0.95, l: 1.25, say: 'ONE IS ABSENT', t: [['schooldesk', {}]] },
  stop: { w: 1.8, l: 0.95, say: 'IS LATE', t: [['mini', { of: 'busstop', by: 0.39 }, -0.12]] },
  moon: { w: 1.15, l: 1.15, say: 'FULL', t: [['moon', { r: 0.46, i: 1.5 }]] },
  plane: { w: 1.05, l: 1.75, say: 'THE REST IS OUTSIDE', t: [['mini', { of: 'plane', by: 0.21 }, 0, 0.78]] },
  train: { w: 1.8, l: 0.7, say: 'DOES NOT STOP HERE', t: [['mini', { of: 'traincar', by: 0.165 }, 0, 0, 0, 90]] },
  film: { w: 1.45, l: 0.85, say: 'THE END IS MISSING', t: [['cineseats', { n: 2, still: 1 }, 0, -0.36]] },
  spiral: boxed(0.7, 0.95, 0.7, 'FOLDED'), plan: boxed(1.2, 0.13, 0.9, 'FROM MEMORY'), model: boxed(0.46, 0.46, 0.46, 'DO NOT SHAKE'),
  habitat: { w: 1.15, l: 1.05, say: 'STILL WARM', t: [['sofa', { n: 1, c: 0x8a5a3c }, 0, 0.43]] },
  elephant: { w: 1.15, l: 1.7, say: 'NOBODY MENTIONED IT', t: [['mini', { of: 'elephant', by: 0.62, v: 0, qc: 1 }]] },
  parts: { w: 1.0, l: 1.05, say: 'NONE MISSING', t: [['bodychair', { v: 0 }]] },
  paint: { w: 1.25, l: 1.0, say: 'NOT DRY YET', t: [['flat', { w: 1.05, h: 1.5 }, 0, -0.28]] },
  control: { w: 0.75, l: 0.75, say: 'STILL RECORDING', t: [['plinth', { w: 0.34, h: 1.25 }], ['camera', { foot: 1, d: 8 }, 0, 0, 1.25]] },
  below: { w: 0.7, l: 0.75, say: 'THEY STILL KNOCK', t: [['broom', {}, 0, 0.15]] },
  laundry: { w: 1.0, l: 1.15, say: 'ONE SOCK INSIDE', t: [['washer', { n: 4, on: 0, a: 22 }, 0, 0.43]] },
  yard: { w: 1.45, l: 0.6, say: 'SOMEBODY IS AT HOME', t: [['window', { w: 1.05, h: 1.1, st: 1 }, 0, 0.04, 0.07]] },
  cloud: { w: 1.15, l: 0.9, say: 'DO NOT STACK', t: [['woolcloud', { l: 1.05 }, 0, 0, 3.0]] },
  board: { w: 1.0, l: 1.0, say: 'HAS NOT VOTED', t: [['member', { k: 3 }]] },
  rest: { w: 1.05, l: 1.8, say: 'STILL ASLEEP', t: [['mini', { of: 'resting', by: 0.8, k: 0 }, 0, 0.8]] },
  dance: { w: 1.25, l: 1.25, say: 'ONE OF A PAIR', t: [['mini', { of: 'dancer', by: 0.6, g: 1, rad: 0.42, high: 0.9 }]] },
  living: { w: 1.15, l: 1.05, say: 'STILL BREATHING', t: [['dozer', { n: 1 }, 0, 0.43]] },
  mush: { w: 0.95, l: 0.95, say: 'NOBODY HAS TRIED IT', t: [['mini', { of: 'mushling', by: 2.2, h: 0.4, k: 1, rad: 0.3, high: 0.9 }]] },
  tea: { w: 0.85, l: 0.85, say: 'ONE LUMP', t: [['sugar', {}]] },
  den: { w: 0.9, l: 1.0, say: 'NOT IN TUNE', t: [['denseat', { k: 'chair' }], ['denseat', { k: 'thing', i: 0 }]] },
  vend: { w: 1.25, l: 0.8, say: 'SOLD OUT', t: [['mini', { of: 'vendcase', by: 0.55, on: 0, rad: 0.5, high: 1.15 }, 0, 0.27]] },
  hole: { w: 1.45, l: 0.7, say: 'WHAT WAS IN IT', t: [['floorpiece', { w: 1.2, h: 0.2 }, 0, 0.16]] },
};
/** what is not on the list either */
export const other = (): Kept => boxed(0.6, 0.6, 0.6, 'NOT IDENTIFIED');
/** where the rectangles are: metres from the middle of the unit, metres from the wall at the back, which way it looks. The ones that are seen first come first */
export const PLACE: readonly (readonly [number, number, number])[] = [[-1.95, 1.2, 180], [1.95, 1.2, 180], [0, 1.2, 180], [3.8, 1.2, 180], [-3.8, 1.2, 180], [-3.75, 3.35, 90], [3.75, 3.35, 270], [-3.75, 5.0, 90], [3.75, 5.0, 270], [-1.95, 3.6, 180], [1.95, 3.6, 180]];
/** without a Director: somebody else's */
export const SOMEBODY: Held = { had: [['dog', '05:39'], ['moon', '05:47'], ['house', '05:58'], ['mirror', '06:04']], next: ['tv', 'bed'], now: '06:12', soon: '06:21' };
