/**
 * Large rooms. Everywhere else rooms are grown into whatever space is left and furnished by guesswork. These have one idea
 * and carry it through to the last column: everything stands on one lattice, nothing is broken, and there is far too much of it.
 *
 * The lattice travels with every part that is cut out of such a hall. Wherever that part is built, the hall goes on from there
 * as if it had always been like that, only with its walls somewhere else.
 */
import { DX, DZ, Iso, isoCX, isoCZ, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { BILLS, EXITS, PICTURES } from '../world/atlas.ts';
import { M, isDay } from '../world/mats.ts';
import { CELL, E_HALF, E_LOWHALF, E_OPEN, E_WALL, HALF, LightPattern, WATER, addProp, deeper, getEdge, isOpen, ledge, onFoot, propHash, setEdge, slope } from '../world/sheet.ts';
import { below } from '../world/sun.ts';
import { AIRPORT, BIOMES, CINEMA, CLEAR, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, MUSEUM, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import { EARLIER, EXHIBITS, LATEST, VISITOR } from './museum.ts';
import { GONE, PIECES, UNTITLED } from './decor_museum.ts';
import { RAILS, SKY, lean, type Gen, type Room } from './gen.ts';
import type { PropParams } from './registry.ts';
import { rows } from './store.ts';
import { reach } from './props_ride.ts';
import { BACK } from '../world/ride.ts';

export interface Hall {
  kind: string;
  /** cells of the pattern -> cells of the sheet */
  L: Iso;
  /** the size of one bay. Columns stand on its corners. m: what they are made of, 0 like the walls */
  px: number; pz: number; col: '' | 'roundcol' | 'pillar'; w: number; m: number;
  /** a beach that has walls: how many cells it is wide, and its first and last row */
  shore?: [number, number, number];
  /** where the water is: '' nowhere, 'sea' everywhere but along the walls, 'flood' right up to them, 'tanks' one basin per bay, 'lanes' long ones, 'wade' ankle-deep everywhere, 'canal' where the tracks would be */
  water: string; deep: number; rim: number; bed: number;
  /** how the daylight gets in: '' not at all, 'strip' along the middle of every bay, 'wells' one opening in each, 'vault' at the top of a barrel. up: how far above the ceiling the panes are (cm), sag: how far the barrel comes down (cm) */
  roof: '' | 'strip' | 'wells' | 'vault'; up: number; sag: number;
  /** where the sun stands, seen from the pattern: degrees from its north, and above the horizon */
  az: number; el: number;
  /** draws the small differences between one bay and the next. It travels with the pattern, so every bay stays what it was */
  seed: number;
  /** how much lower a part of it lies (cm), and what leads down there: stairs, or a ramp. low: the ceiling goes down with it */
  sunk?: number; ramp?: boolean; low?: boolean;
  /** a barrel over every pair of tracks, that comes down so far (cm) */
  arch?: number;
  /** outside, at night */
  dark?: boolean;
  /** its lamps shine only while somebody moves below them, see doze.ts */
  sense?: boolean;
}
export const moveHall = (h: Hall | null, T: Iso): Hall | null => h && { ...h, L: isoMul(T, h.L) };
/** Halls go on for as long as there is room for them. A room where a film is shown does not: it is as wide as its screen, and as long as it takes to look at that. Such a hall is all of one bay */
export function enclosed(h: Pick<Hall, 'kind'> | null | undefined): boolean { return h?.kind === 'screen' || h?.kind === 'sun'; }
/** there is nothing in it but what it has been built for. Nobody has put a chair there, or a note on the wall */
export function pure(h: Pick<Hall, 'kind'> | null | undefined): boolean { return h?.kind === 'sun' || h?.kind === 'snow'; }
/** is this cell of the sheet a part of it? */
export function goesOn(h: Hall | null, x: number, z: number): boolean { if (!enclosed(h)) return true; const i = isoInv(h!.L), u = isoCX(i, x, z), v = isoCZ(i, x, z); return u >= 0 && v >= 0 && u < h!.px && v < h!.pz; }
/** how much lower the floor is there than where one comes in (cm): twelve rows, and every one of them can see over the one in front */
export function fall(h: Hall | null, x: number, z: number): number { return h?.kind === 'screen' ? 16 * Math.max(0, Math.min(12, 16 - isoCZ(isoInv(h!.L), x, z))) : 0; }

/** no doors there: into an auditorium one comes from behind, and nobody walks out of the sun */
export function shut(h: Hall | null, x: number, z: number): boolean { return h?.kind === 'sun' ? isoCZ(isoInv(h.L), x, z) < 3 : fall(h, x, z) > 32; }

type Idea = Omit<Hall, 'L' | 'seed'> & { ceil: number; fm?: number; wm?: number; cm?: number };
interface Plan { w: [number, number]; h: [number, number]; /** instead of w and h: which parts of the pattern may be cut out, from u0, v0 to u1, v1 */ cut?: readonly (readonly [number, number, number, number])[]; make(r: RNG): Idea; lamp: { type: string; px: number; pz: number; int: [number, number] } }
const mod = (a: number, n: number): number => ((a % n) + n) % n;
const DARK = { roof: '' as Hall['roof'], up: 0, sag: 0, az: 0, el: 0 };
export const DRY = { ...DARK, col: '' as Hall['col'], w: 0, m: 0, water: '', deep: 0, rim: 0, bed: 0 };
/** nobody has ever seen a sun like that move */
const day = (r: RNG, roof: Hall['roof'], up: number, sag = 0): Pick<Hall, 'roof' | 'up' | 'sag' | 'az' | 'el'> => ({ roof, up, sag, az: r.pick([25, 35, 50, 60, 120, 130, 145, 155, 205, 215, 230, 240, 300, 310, 325, 335]), el: r.pick([48, 54, 60]) });

/** a part of a car park on another level. Where the ceiling comes along, less deep, or one could not look across */
const lower = (r: RNG, low: number): Pick<Hall, 'sunk' | 'ramp' | 'low'> => { const l = r.chance(low); return { sunk: l ? 120 : 140, ramp: true, low: l }; };

/** the outdoors by day, and once more with the sky switched off */
const SKIES = [{ fence: M.skyFence, hedge: M.skyHedge, wall: M.skyWall, sky: M.skyPanel, road: M.road }, { fence: M.nightFence, hedge: M.nightHedge, wall: M.nightWall, sky: M.nightPanel, road: M.roadWet }] as const;
const outside = (dark: boolean, S = SKIES[+dark]): readonly (readonly [Plan, number])[] => [[{ // there are as many of these as were ordered
  w: [0, 0], h: [0, 0], lamp: { type: dark ? 'none' : 'skyglow', px: 9, pz: 6, int: [SKY, SKY] }, cut: [[-2, -15, 35, 15], [-2, -15, 26, 15], [-2, -15, 17, 15], [-2, -5, 35, 15], [-2, -5, 26, 15], [-2, -5, 17, 15]],
  make(r) { return { ...DRY, dark, kind: 'street', ceil: 780, px: 9, pz: 36, m: r.weighted([[M.sideMint, 5], [M.sideCream, 2], [M.sidePink, 2], [M.sideBlue, 2]] as const), wm: r.pick([S.fence, S.fence, S.hedge]), fm: M.lawn, cm: S.sky }; },
}, 5], [{ // it was cut once, before it grew
  w: [24, 36], h: [18, 30], lamp: { type: dark ? 'none' : 'skyglow', px: 6, pz: 6, int: [SKY, SKY] },
  make(r) { const p = r.pick([6, 9, 9]); return { ...DRY, dark, kind: 'lawn', ceil: r.weighted([[480, 3], [600, 3], [420, 1]] as const), px: p, pz: p, wm: r.pick([S.wall, S.wall, S.hedge]), fm: M.lawn, cm: S.sky }; },
}, 2.4], [{ // everybody has one
  w: [18, 30], h: [18, 30], lamp: { type: dark ? 'none' : 'skyglow', px: 6, pz: 6, int: [SKY, SKY] },
  make(r) { return { ...DRY, dark, kind: 'plots', ceil: r.weighted([[420, 3], [480, 3], [360, 1]] as const), px: 6, pz: 6, wm: r.pick([S.fence, S.fence, S.hedge]), fm: M.lawn, cm: S.sky }; },
}, 2.4], [{ // where they all meet. It has been swept
  w: [18, 30], h: [18, 30], lamp: { type: dark ? 'none' : 'skyglow', px: 6, pz: 6, int: [SKY, SKY] },
  make(r) { return { ...DRY, dark, kind: 'square', ceil: r.weighted([[600, 3], [480, 2]] as const), px: 6, pz: 6, wm: S.wall, fm: M.paving, cm: S.sky }; },
}, 1.4]];

const PLANS: Partial<Record<number, readonly (readonly [Plan, number])[]>> = {
  [LOBBY]: [[{ // the one everybody knows, with nothing in it and no end to it
    w: [20, 31], h: [16, 27], lamp: { type: 'troffer', px: 3, pz: 2, int: [7, 8.5] },
    make(r) { const kind = r.weighted([['bare', 3], ['posts', 3], ['baffles', 3], ['crosses', 2]] as const), p = kind === 'baffles' ? 6 : r.pick([4, 5, 6]); return { ...DRY, kind, ceil: r.weighted([[270, 5], [255, 2], [330, 1.5], [480, 0.7]] as const), px: p, pz: p, col: kind === 'posts' ? 'pillar' : '', w: r.pick([0.5, 0.6, 0.8, 1.2]), sunk: (kind === 'bare' || kind === 'posts') && r.chance(0.4) ? r.pick([60, 120, 180, 240]) : 0 }; },
  }, 1]],
  [OFFICE]: [[{ // everybody has gone home. Everybody has the same desk
    w: [24, 34], h: [18, 29], lamp: { type: 'square', px: 3, pz: 3, int: [10, 12.5] },
    make(r) { return { ...DRY, kind: 'cubicles', ceil: r.weighted([[270, 4], [300, 3]] as const), px: 9, pz: 6 }; },
  }, 3], [{
    w: [18, 27], h: [15, 24], lamp: { type: 'troffer', px: 3, pz: 3, int: [8.5, 10.5] },
    make(r) { return { ...DRY, kind: 'desks', ceil: r.weighted([[270, 3], [300, 3], [345, 1]] as const), px: 3, pz: 3 }; },
  }, 1.4]],
  [POOLS]: [[{
    w: [18, 30], h: [15, 24], lamp: { type: 'lightbox', px: 3, pz: 3, int: [7, 8.5] },
    make(r) {
      const water = r.weighted([['sea', 6], ['flood', 3], ['tanks', 2.2], ['lanes', 2], ['wade', 2.4]] as const), slim = r.chance(0.7);
      const roof = r.weighted([['', 5], ['strip', 2.5], ['wells', 2], ['vault', 3]] as const), ceil = roof === 'vault' ? r.pick([600, 720, 720]) : r.weighted([[480, 3], [600, 4], [720, 2], [360, 1.4]] as const);
      const p = roof ? r.pick([[6, 6], [6, 3], [6, 3]]) : r.weighted([[[3, 3], 2], [[6, 6], 3], [[6, 3], 2]] as const), bay = water === 'tanks' || water === 'lanes' || roof === 'wells' ? [6, 6] : p;
      return { kind: 'bath', ceil, px: bay[0], pz: bay[1], col: r.chance(0.86) ? (slim ? 'roundcol' : 'pillar') : '', w: slim ? r.pick([0.32, 0.4, 0.5]) : r.pick([0.6, 0.8]), m: slim ? r.pick([M.poolWall, M.poolWall, M.tileAqua, M.poolBlue]) : r.pick([M.poolWall, M.tileGreen, M.tileGreen, M.tileAqua]), water, deep: water === 'wade' ? r.pick([-15, -30]) : r.pick([-60, -90, -90, -120]), rim: water === 'flood' || water === 'wade' ? 0 : r.weighted([[1, 5], [2, 3]] as const), bed: M.poolBed, ...(roof ? day(r, roof, roof === 'vault' ? 60 : r.pick([60, 120]), roof === 'vault' ? r.pick([180, 240]) : 0) : DARK) };
    },
  }, 1], [{ // twelve rows of sand, eight in which it goes down into the water, and then the sea. That is as far as the wall it has been painted on. Without an end there is the other half as well: the sea has another side, and it looks just like this one
    w: [30, 30], h: [21, 21], cut: [[0, 2, 36, 24], [0, 2, 24, 23], [0, 4, 24, 22], [0, 5, 18, 22]], lamp: { type: 'lightbox', px: 3, pz: 3, int: [7, 8.5] },
    make(r) { return { ...DRY, kind: 'beach', ceil: r.pick([390, 450, 510]), px: 12, pz: 36, fm: M.sand, wm: M.seaWall, cm: M.ceilW, water: 'shore', deep: -90, bed: M.sand }; },
  }, 0.5], [{ // somebody cut a round hole into the wall, and behind it there was another wall. w: how large the holes are
    w: [18, 30], h: [18, 30], lamp: { type: 'none', px: 6, pz: 6, int: [7, 8.5] },
    make(r) { const m = r.weighted([[M.poolWall, 5], [M.tileWhite, 1], [M.tileAqua, 0.7]] as const); return { kind: 'rings', ceil: 480, px: 6, pz: 6, col: '', w: r.pick([2.6, 2.6, 2.4]), m, wm: m, cm: M.poolWall, water: 'flood', deep: -60, rim: 0, bed: M.poolBed, ...day(r, 'wells', r.pick([60, 120])), el: r.pick([66, 70, 74]) }; },
  }, 0.4], [{ // it is kept dry, and it leads somewhere. Between the water on one side and the water on the other
    w: [24, 36], h: [24, 24], lamp: { type: 'none', px: 6, pz: 12, int: [7, 8.5] },
    make(r) { return { kind: 'walk', ceil: r.pick([360, 390, 420]), px: 6, pz: 12, col: '', w: r.pick([0.7, 0.8]), m: M.poolWall, wm: M.poolWall, water: 'flood', deep: r.pick([-90, -120]), rim: 0, bed: M.poolBed, ...DARK }; },
  }, 0.4]],
  [HOTEL]: [[{ // a wedding, perhaps
    w: [16, 24], h: [12, 20], lamp: { type: 'dome', px: 4, pz: 4, int: [120, 150] },
    make(r) { return { ...DRY, kind: r.weighted([['banquet', 3], ['bare', 1]] as const), ceil: r.weighted([[330, 3], [420, 3], [480, 1]] as const), px: 4, pz: 4, col: r.chance(0.4) ? 'pillar' : '', w: 0.6, sunk: r.chance(0.35) ? r.pick([60, 60, 120]) : 0 }; },
  }, 1]],
  [UTILITY]: [[{ // what lies under everything else
    w: [18, 28], h: [16, 24], lamp: { type: 'batten', px: 4, pz: 6, int: [26, 34] },
    make(r) { const p = r.pick([4, 4, 5]); return { ...DRY, kind: 'cistern', ceil: r.weighted([[480, 2], [600, 3], [720, 2]] as const), px: p, pz: p, col: r.chance(0.8) ? 'pillar' : 'roundcol', w: r.pick([0.6, 0.8, 1]), water: r.weighted([['wade', 4], ['sea', 3], ['flood', 1]] as const), deep: r.pick([-30, -30, -60]), rim: r.pick([1, 2]), bed: M.concFloor }; },
  }, 2], [{
    w: [18, 28], h: [16, 24], lamp: { type: 'batten', px: 4, pz: 4, int: [22, 30] },
    make(r) { return { ...DRY, kind: r.weighted([['store', 3], ['bare', 1]] as const), ceil: r.weighted([[330, 2], [540, 2]] as const), px: 4, pz: 4, col: 'pillar', w: r.pick([0.5, 0.6]), ...(r.chance(0.35) ? { sunk: r.pick([120, 180, 240]), ramp: r.chance(0.3) } : {}) }; },
  }, 1.3]],
  [CLINIC]: [[{ // forty beds, all made
    w: [16, 26], h: [12, 24], lamp: { type: 'troffer', px: 3, pz: 3, int: [6.5, 8] },
    make(r) { return { ...DRY, kind: 'ward', ceil: r.weighted([[285, 3], [345, 3]] as const), px: 2, pz: 4 }; },
  }, 1.3], [{ // and nobody has been called yet
    w: [18, 28], h: [14, 22], lamp: { type: 'troffer', px: 3, pz: 3, int: [6.5, 8] },
    make(r) { return { ...DRY, kind: 'seats', ceil: r.weighted([[285, 3], [345, 3]] as const), px: 3, pz: 2 }; },
  }, 1.3]],
  [HOME]: [[{ // somebody was told to draw a living room, and not how large they are
    w: [14, 24], h: [12, 20], lamp: { type: 'dome', px: 4, pz: 4, int: [95, 120] },
    make(r) { return { ...DRY, kind: r.weighted([['bare', 3], ['dorm', 2]] as const), ceil: r.weighted([[240, 4], [255, 3]] as const), px: 4, pz: 4, sunk: r.chance(0.3) ? 60 : 0 }; },
  }, 1]],
  [MALL]: [[{ // the middle of it, where the light comes in
    w: [18, 30], h: [18, 30], lamp: { type: 'square', px: 3, pz: 3, int: [8, 10] },
    make(r) {
      const roof = r.weighted([['vault', 4], ['strip', 3], ['wells', 2.4]] as const), pz = roof === 'wells' ? 6 : r.pick([3, 6, 6]);
      return { ...DRY, kind: 'atrium', ceil: roof === 'vault' ? r.pick([600, 720]) : r.weighted([[480, 3], [600, 3], [720, 1.4]] as const), px: 6, pz, col: 'pillar', w: pz === 3 ? 0.6 : r.pick([0.6, 0.8, 1]), m: r.weighted([[M.tileGreen, 5], [M.tilePink, 2], [M.tileWhite, 1]] as const), sunk: r.chance(0.55) ? r.pick([180, 240, 240, 300]) : 0, ...day(r, roof, roof === 'vault' ? 60 : r.pick([60, 120]), roof === 'vault' ? r.pick([180, 240]) : 0) };
    },
  }, 4], [{ // everything has been sold
    w: [18, 30], h: [15, 27], lamp: { type: 'slot', px: 3, pz: 3, int: [7, 8.5] },
    make(r) { return { ...DRY, kind: 'aisles', ceil: r.weighted([[330, 3], [420, 3], [480, 1]] as const), px: 6, pz: 3 }; },
  }, 2.2], [{ // one more street of them
    w: [18, 30], h: [24, 24], lamp: { type: 'square', px: 3, pz: 3, int: [8, 10] },
    make(r) { const lit = r.chance(0.55); return { ...DRY, kind: 'arcade', ceil: r.weighted([[360, 3], [420, 3], [480, 1]] as const), px: 6, pz: 12, ...(lit ? day(r, 'strip', r.pick([60, 120])) : {}) }; },
  }, 2.4], [{ // please clear your table
    w: [15, 24], h: [15, 24], lamp: { type: 'square', px: 3, pz: 3, int: [8, 10] },
    make(r) { return { ...DRY, kind: 'court', ceil: r.weighted([[330, 2], [420, 3], [480, 1]] as const), px: 3, pz: 3, sunk: r.chance(0.4) ? r.pick([120, 180, 240]) : 0 }; },
  }, 1.5]],
  [PARKING]: [[{ // between two lines there is room for one car
    w: [18, 30], h: [24, 24], lamp: { type: 'batten', px: 3, pz: 4, int: [17, 23] },
    make(r) { const wet = r.chance(0.16); return { ...DRY, kind: 'bays', ceil: r.weighted([[255, 4], [285, 3], [330, 1]] as const), px: 6, pz: 12, ...(wet ? { water: 'wade', deep: -15, bed: M.parkFloor } : r.chance(0.3) ? lower(r, 0.6) : {}) }; },
  }, 4], [{ // a level that was never needed
    w: [18, 30], h: [18, 30], lamp: { type: 'batten', px: 3, pz: 6, int: [22, 28] },
    make(r) { const wet = r.chance(0.4); return { ...DRY, kind: 'deck', ceil: r.weighted([[255, 3], [285, 3], [330, 2]] as const), px: 6, pz: 6, ...(wet ? { water: 'wade', deep: r.pick([-15, -30]), bed: M.parkFloor } : r.chance(0.6) ? lower(r, 0.5) : {}) }; },
  }, 1.6]],
  [SCHOOL]: [[{ // you may turn over your papers now
    w: [18, 30], h: [16, 28], lamp: { type: 'troffer', px: 3, pz: 3, int: [7, 8.5] },
    make(r) { const lit = r.chance(0.4); return { ...DRY, kind: 'exam', ceil: r.weighted([[345, 3], [420, 3], [480, 1]] as const), px: 2, pz: 2, ...(lit ? day(r, 'strip', 60) : {}) }; },
  }, 3], [{ // somebody has the key to each of them
    w: [16, 28], h: [24, 24], lamp: { type: 'troffer', px: 4, pz: 3, int: [7, 8.5] },
    make(r) { return { ...DRY, kind: 'lockers', ceil: r.weighted([[285, 4], [300, 3], [345, 1]] as const), px: 4, pz: 12 }; },
  }, 3], [{ // two teams were chosen, and then it was over
    w: [24, 24], h: [24, 24], lamp: { type: 'square', px: 3, pz: 3, int: [9, 11] },
    make(r) { const roof = r.weighted([['strip', 3], ['wells', 2], ['', 2]] as const); return { ...DRY, kind: 'gym', ceil: r.pick([600, 720]), fm: M.gymFloor, px: 12, pz: 12, sunk: r.chance(0.35) ? r.pick([120, 180]) : 0, ...(roof ? day(r, roof, r.pick([60, 120])) : {}) }; },
  }, 2], [{ // what is in them has not been written
    w: [18, 28], h: [15, 25], lamp: { type: 'troffer', px: 3, pz: 3, int: [7, 8.5] },
    make(r) { return { ...DRY, kind: 'stacks', ceil: r.weighted([[330, 3], [420, 2]] as const), px: 6, pz: 3, sunk: r.chance(0.3) ? r.pick([120, 180]) : 0 }; },
  }, 1.6]],
  [STREET]: outside(false), [NIGHT]: outside(true),
  [AIRPORT]: [[{ // everybody is early
    w: [18, 30], h: [16, 28], lamp: { type: 'slot', px: 3, pz: 4, int: [9, 11] },
    make(r) { return { ...DRY, kind: 'gates', ceil: r.weighted([[330, 3], [390, 3], [480, 1.4]] as const), px: 6, pz: 4, sunk: r.chance(0.3) ? r.pick([120, 180, 240]) : 0 }; },
  }, 4], [{ // the floor goes there by itself
    w: [18, 30], h: [18, 36], lamp: { type: 'slot', px: 3, pz: 3, int: [8, 9.5] },
    make(r) { const roof = r.weighted([['strip', 4], ['vault', 2], ['', 2]] as const); return { ...DRY, kind: 'belts', ceil: roof === 'vault' ? r.pick([600, 720]) : r.weighted([[420, 3], [480, 3], [600, 1]] as const), fm: M.airFloor, px: 6, pz: 18, ...(roof ? day(r, roof, roof === 'vault' ? 60 : r.pick([60, 120]), roof === 'vault' ? r.pick([180, 240]) : 0) : {}) }; },
  }, 3], [{ // did you pack all of it yourself
    w: [24, 36], h: [24, 24], lamp: { type: 'square', px: 3, pz: 3, int: [8, 10] },
    make(r) { return { ...DRY, kind: 'checkin', ceil: r.weighted([[390, 2], [480, 3], [600, 1]] as const), fm: M.airFloor, px: 12, pz: 12 }; },
  }, 2], [{ // whatever has been taken away comes back here
    w: [18, 27], h: [24, 24], lamp: { type: 'square', px: 3, pz: 3, int: [7, 9] },
    make(r) { return { ...DRY, kind: 'claim', ceil: r.weighted([[330, 3], [390, 2]] as const), fm: M.airFloor, px: 9, pz: 12, col: 'roundcol', w: 0.6 }; },
  }, 2], [{ // lights, for somebody above
    w: [18, 36], h: [24, 36], lamp: { type: 'none', px: 6, pz: 6, int: [SKY, SKY] },
    make() { return { ...DRY, dark: true, kind: 'runway', ceil: 600, px: 18, pz: 6, wm: SKIES[1].wall, fm: M.lawn, cm: SKIES[1].sky }; },
  }, 1.8]],
  [METRO]: [[{ // where the floor is missing there will be a train. Two tracks between one platform and the next
    w: [0, 0], h: [0, 0], lamp: { type: 'none', px: 6, pz: 6, int: [7, 8.5] }, cut: [[0, 0, 24, 36], [0, 0, 12, 36], [0, 6, 24, 36], [0, 6, 12, 36], [0, 12, 12, 36], [0, 6, 12, 30]],
    make(r) { const arch = r.chance(0.62), tint = r.pick([M.metroW, M.metroG, M.metroR, M.metroB, M.metroG, M.metroR]); return { ...DRY, kind: 'platform', ceil: arch ? 600 : r.pick([345, 345, 375]), px: 12, pz: 6, col: r.chance(0.5) ? 'pillar' : 'roundcol', w: r.pick([0.6, 0.7, 0.8]), m: M.metroW, wm: tint, ...(arch ? { arch: 300 } : {}) }; },
  }, 6], [{ // before one may go down there one has to say where one is
    w: [24, 36], h: [24, 36], lamp: { type: 'dome', px: 3, pz: 3, int: [42, 50] },
    make(r) { return { ...DRY, kind: 'tickets', ceil: r.pick([345, 390, 390]), px: 12, pz: 12, col: r.chance(0.5) ? 'pillar' : 'roundcol', w: 0.8, m: M.metroW, wm: r.pick([M.metroG, M.metroR, M.metroB, M.metroY, M.metroY]) }; },
  }, 1.8], [{ // the same after the last train. There was no last train
    w: [24, 36], h: [24, 36], lamp: { type: 'dome', px: 6, pz: 6, int: [16, 20] },
    make(r) { return { ...DRY, kind: 'tickets', ceil: 390, px: 12, pz: 12, col: 'pillar', w: 0.8, m: M.metroW, wm: r.pick([M.metroG, M.metroR, M.metroB]) }; },
  }, 0.5], [{ // where they are when they are not here
    w: [24, 36], h: [18, 36], lamp: { type: 'none', px: 4, pz: 6, int: [7, 8] },
    make(r) { return { ...DRY, kind: 'depot', ceil: r.pick([540, 600]), px: 4, pz: 18, wm: M.tunnel, fm: M.concFloor, cm: M.concCeil }; },
  }, 1.8]],
  [CINEMA]: [[{ // it has begun. It always has
    w: [0, 0], h: [0, 0], lamp: { type: 'downlight', px: 6, pz: 6, int: [36, 42] }, cut: [[0, 0, 18, 21], [0, 0, 18, 20], [0, 0, 18, 19]],
    make(r) { return { ...DRY, kind: 'screen', ceil: 540, px: 18, pz: 22, wm: r.pick([M.cineHall, M.cineRed, M.cineBlue, M.cineHallN]), fm: M.cineCarpetR, cm: M.cineBlack }; },
  }, 4], [{ // for films that not so many people want to see
    w: [0, 0], h: [0, 0], lamp: { type: 'downlight', px: 6, pz: 6, int: [36, 42] }, cut: [[0, 0, 14, 21], [0, 0, 14, 20], [0, 0, 14, 19]],
    make(r) { return { ...DRY, kind: 'screen', ceil: 435, px: 14, pz: 22, wm: r.pick([M.cineGreen, M.cineRed, M.cineHallO, M.cineGold]), fm: M.cineCarpetR, cm: M.cineBlack }; },
  }, 2.6], [{ // the same without walls. Whoever does not like the film can go and see the next one
    w: [24, 36], h: [18, 36], lamp: { type: 'downlight', px: 6, pz: 6, int: [32, 38] },
    make(r) { return { ...DRY, kind: 'stalls', ceil: 660, px: 12, pz: 18, wm: r.pick([M.cineRed, M.cineHall, M.cineBlue]), fm: M.cineCarpetR, cm: M.cineBlack }; },
  }, 2.2], [{ // where one waits until it is over for the others
    w: [24, 36], h: [24, 36], lamp: { type: 'halo', px: 6, pz: 6, int: [13, 17] },
    make(r) { return { ...DRY, kind: 'foyer', ceil: r.weighted([[330, 3], [390, 3], [480, 1]] as const), px: 12, pz: 12, fm: M.cineCarpet, cm: M.cineCove, sunk: r.chance(0.25) ? r.pick([120, 180]) : 0 }; },
  }, 2.6], [{ // they play by themselves
    w: [18, 30], h: [18, 30], lamp: { type: 'none', px: 6, pz: 6, int: [7, 8] },
    make(r) { return { ...DRY, kind: 'games', ceil: r.weighted([[285, 3], [330, 2]] as const), px: 6, pz: 6, wm: M.cineHallN, fm: M.cineCarpetG, cm: M.cineBlack }; },
  }, 2]],
  [STUDIO]: [[{ // the same room, until it is right
    w: [27, 36], h: [18, 27], lamp: { type: 'skyglow', px: 6, pz: 6, int: [0.06, 0.06] },
    make() { return { ...DRY, kind: 'takes', ceil: 600, px: 9, pz: 9, wm: M.drape, fm: M.stageFloor, cm: M.blackout }; },
  }, 3], [{ // some more of everything
    w: [18, 30], h: [18, 30], lamp: { type: 'dome', px: 3, pz: 6, int: [105, 125] },
    make(r) { return { ...DRY, kind: 'stock', ceil: r.pick([480, 540]), px: 6, pz: 6, wm: M.backWall, fm: M.concFloor, cm: M.concCeil }; },
  }, 3]],
  [MUSEUM]: [[{ // pictures. Some of them are of whoever is looking at them
    w: [27, 36], h: [18, 36], lamp: { type: 'slot', px: 3, pz: 3, int: [6.2, 7.2] },
    make(r) { return { ...DRY, kind: 'gallery', ceil: r.pick([390, 450]), px: 9, pz: 9, wm: M.galWall, fm: M.galFloor, cm: M.galCeil }; },
  }, 3], [{ // everything they have found out about us
    w: [24, 36], h: [18, 30], lamp: { type: 'spotlight', px: 6, pz: 6, int: [1500, 1700] },
    make(r) { return { ...DRY, kind: 'collection', ceil: r.pick([420, 480]), px: 6, pz: 6, wm: r.pick([M.colWall, M.colWallR]), fm: M.colFloor, cm: M.colCeil }; },
  }, 3]],
  [WEATHER]: [[{ // it comes out of the ceiling, and nobody gets wet. See game/rain.ts
    w: [18, 36], h: [18, 36], lamp: { type: 'batten', px: 3, pz: 6, int: [22, 26] },
    make(r) { return { ...DRY, kind: 'rain', ceil: r.pick([390, 390, 450]), px: 6, pz: 6, wm: M.rainWall, fm: M.rainFloor, cm: M.rainCeil }; },
  }, 3], [{ // half a sun, and a ceiling that has the other half. See render/foil.ts and game/above.ts
    w: [0, 0], h: [0, 0], lamp: { type: 'none', px: 6, pz: 6, int: [7, 8] }, cut: [[0, 0, 14, 30], [0, 0, 14, 27], [0, 0, 14, 24]],
    make() { return { ...DRY, kind: 'sun', ceil: 900, px: 14, pz: 30, wm: M.sunWall, fm: M.sunFloor, cm: M.foilCeil }; },
  }, 1.5], [{ // it has been snowing in here for a long time, and there is something under it, or there was. See gen/drape.ts
    w: [24, 36], h: [24, 36], lamp: { type: 'none', px: 12, pz: 12, int: [1, 1] },
    make(r) { return { ...DRY, kind: 'snow', ceil: r.pick([540, 600]), px: 12, pz: 12, wm: M.snowWall, fm: M.snow, cm: M.cineBlack }; },
  }, 2.5]],
  [STORAGE]: [[{ // one row behind the other. The light comes in from above, for those that have been left open. See store.ts
    w: [27, 36], h: [24, 36], lamp: { type: 'batten', px: 9, pz: 3, int: [26, 32] },
    make(r) { return { ...DRY, kind: 'rows', ceil: r.pick([480, 480, 540]), px: 9, pz: 12 }; },
  }, 1]],
};
/** what was not right about it. No two of them next to each other are wrong in the same way */
const WRONG = ['two', 'up', 'big', 'small', 'back', 'in', 'door', 'pics', 'many', 'none', 'who', 'dog', 'lying', 'low', 'high', 'swap', 'dark', 'clay', 'paper', 'right'] as const;
/** bay U, V of a hall in which one room is made over and over: what it is this time, and how often that makes. high: up to where (cm) */
function trial(h: Hall, U: number, V: number): { k: (typeof WRONG)[number]; n: number; high: number } { const i = mod(U, 4) + 4 * mod(V, 4), k = new RNG(h.seed).shuffle([...WRONG])[i]; return { k, n: 1200 + (h.seed % 57000) + i, high: k === 'low' ? 195 : k === 'high' ? 405 : 270 }; }
/** what there is some more of: a thing, what it is called, what it is like, how many side by side and how many behind each other, and how far from one to the next (cells) */
const STOCK: readonly (readonly [string, string, PropParams, number, number, number, number])[] = [
  ['dog', 'DOGS', {}, 3, 3, 1.35, 1.25], ['door', 'DOORS', { c: 0xb99a6e }, 4, 4, 1, 1.05], ['bed', 'BEDS', { w: 1, c: 0x7d3b34 }, 3, 2, 1.3, 2], ['chair', 'CHAIRS', { c: 0xb0573a }, 5, 5, 0.8, 0.8], ['crt', 'TELEVISIONS', { k: 2 }, 5, 4, 0.85, 0.95], ['plant', 'PLANTS', { h: 1.3 }, 4, 4, 1, 1],
  ['floorlamp', 'LAMPS', {}, 3, 3, 1.4, 1.4], ['passer', 'PEOPLE', {}, 5, 5, 0.75, 0.8], ['lolly', 'TREES', { h: 3 }, 2, 2, 2.1, 2.1], ['swings', 'SWINGS', {}, 1, 3, 1, 1.5], ['hydrant', 'HYDRANTS', {}, 5, 5, 0.75, 0.75], ['balloon', 'BALLOONS', { up: 1, l: 1.2 }, 5, 5, 0.75, 0.75],
  ['toilet', 'TOILETS', { lid: 1 }, 5, 4, 0.8, 1], ['tub', 'BATHS', {}, 2, 4, 1.7, 0.95], ['gnome', 'GNOMES', {}, 6, 6, 0.62, 0.62], ['cone', 'CONES', {}, 6, 6, 0.6, 0.6], ['wheelchair', 'WHEELCHAIRS', {}, 4, 4, 0.95, 1], ['moon', 'MOONS', { r: 0.62, y: 0.62, i: 0.3 }, 2, 2, 1.8, 1.8], ['mailbox', 'LETTERS', {}, 5, 4, 0.8, 0.9], ['car', 'CARS', { on: 0, n: 4, c: 0x8a3b32 }, 2, 1, 2, 1],
];
/** how deep the tracks lie (cm) */
export const PIT = 120;
/** is there a track where a floor should be? 0-2 is a platform, 3-8 are the tracks, 9-11 is the next platform */
const bed = (h: Pick<Hall, 'px'>, u: number): boolean => { const a = mod(u, h.px); return a > 2 && a < 9; };
/** behind the last wall of a station the tracks go on for a bit, as far as there is room for it. After that there is only the dark */
export function tunnels(g: Gen, R: Room): void {
  const h = R.hall!; if (h.kind !== 'platform' || h.water || g.torus) return; const s = g.s, r = g.r, inv = isoInv(h.L); let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const c of R.cells) { const u = isoCX(inv, g.X(c), g.Z(c)), v = isoCZ(inv, g.X(c), g.Z(c)); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  for (let a = Math.floor(u0 / 12) * 12; a <= u1; a += 12) for (const e of [-1, 1]) {
    if (u0 > a + 3 || u1 < a + 8 || r.chance(0.2)) continue; const from = e < 0 ? v0 - 1 : v1 + 1, X = (i: number, n: number): number => isoCX(h.L, a + 3 + i, from + e * n), Z = (i: number, n: number): number => isoCZ(h.L, a + 3 + i, from + e * n), six = [0, 1, 2, 3, 4, 5], most = r.irange(6, 13); let n = 0; while (n < most && six.every((i) => g.free(X(i, n), Z(i, n), 3))) n++; if (n < 4) continue;
    const T = g.room('tunnel', R.biome, { wm: M.tunnel, fm: M.ballast, cm: M.tunnel, ceil: 400, floor: R.floor - PIT, style: 'hall', quiet: true, hall: { ...DRY, kind: 'tunnel', px: 12, pz: 6, seed: r.int(1 << 30), L: h.L } as Hall, light: { ...R.light!, type: 'none' } });
    for (let j = 0; j < n; j++) for (const i of six) g.open(T, X(i, j), Z(i, j)); const d = ((e < 0 ? 2 : 0) + h.L.k) & 3; for (const i of six) setEdge(s, X(i, 0), Z(i, 0), d, E_OPEN); g.join(R.id, T.id); // d: back to the station
    addProp(s, 'tunnelmouth', isoPX(h.L, a + 6, e < 0 ? v0 : v1 + 1) * CELL, T.floor / 100, isoPZ(h.L, a + 6, e < 0 ? v0 : v1 + 1) * CELL, (d * 90) % 360, { open: 1, w: 6.5, h: 3.75, ow: 7.2, oh: 4 });
  }
}
/** halls that have air and water of their own: haze, brightness and water as in Biome */
interface Mood { fog: [number, number, number, number]; bright: number; /** where there is no end to it: how bright it is there, compared with the rest */ end?: number; water?: readonly [number, number, number, number, number, number, number] }
/** the tea room. It gets stronger as long as the bag is in, then there is milk in it, and then it has been drunk */
const TEA: Record<string, Mood> = Object.fromEntries(([[0.55, 1.35, 4.6, 0.4, 0.016, 0.009, 0.002], [1.15, 2.7, 8.5, 0.28, 0.02, 0.0095, 0.002], [2.6, 5.6, 15, 0.14, 0.022, 0.0085, 0.0015], [15, 16.5, 18, 0, 0.56, 0.385, 0.225], [0.55, 1.35, 4.6, 0.4, 0.016, 0.009, 0.002]] as Mood['water'][]).map((water, i) => ['tea' + i, { fog: [0.42, 0.36, 0.27, i === 4 ? 0.002 : 0.0055], bright: 1.2, water }]));
export const MOODS: Record<string, Mood> = {
  beach: { fog: [0.62, 0.7, 0.7, 0.006], bright: 1.35, water: [1.1, 0.2, 0.12, 0.8, 0.05, 0.2, 0.2] },
  rain: { fog: [0.2, 0.235, 0.25, 0.014], bright: 1.2, water: CLEAR },
  sun: { fog: [0.17, 0.068, 0.007, 0.0075], bright: 1.05, water: CLEAR },
  snow: { fog: [0.1, 0.122, 0.15, 0.012], bright: 0.95, water: CLEAR },
  rings: { fog: [0.05, 0.085, 0.06, 0.03], bright: 1.1, end: 0.07, water: [0.95, 0.1, 0.3, 1, 0.02, 0.12, 0.065] },
  runway: { fog: [0.010, 0.016, 0.034, 0.007], bright: 1.7, water: CLEAR },
  walk: { fog: [0.95, 1.16, 1.12, 0.018], bright: 1.85, water: [0.5, 0.075, 0.06, 0.8, 0.04, 0.15, 0.15] },
  tunnel: { fog: [0.02, 0.021, 0.019, 0.02], bright: 1.2, water: CLEAR },
  depot: { fog: [0.05, 0.055, 0.052, 0.014], bright: 1.25, water: CLEAR },
  screen: { fog: [0.010, 0.009, 0.011, 0.012], bright: 1.15, water: CLEAR },
  stalls: { fog: [0.012, 0.009, 0.012, 0.012], bright: 1.15, water: CLEAR },
  games: { fog: [0.016, 0.012, 0.030, 0.012], bright: 1.2, water: CLEAR },
  stage: { fog: [0.014, 0.0143, 0.017, 0.011], bright: 1.2, water: CLEAR },
  takes: { fog: [0.014, 0.0143, 0.017, 0.011], bright: 1.2, water: CLEAR },
  gallery: { fog: [0.4, 0.4, 0.385, 0.004], bright: 1.25, water: CLEAR },
  collection: { fog: [0.03, 0.034, 0.04, 0.009], bright: 1.3, water: CLEAR },
  /* the rooms in named.ts */ living: { fog: [0.12, 0.085, 0.058, 0.005], bright: 1.45, water: CLEAR }, board: { fog: [0.05, 0.041, 0.031, 0.006], bright: 1.3, water: CLEAR }, rest: { fog: [0.02, 0.024, 0.028, 0.006], bright: 1.45, water: CLEAR }, dance: { fog: [0.3, 0.25, 0.18, 0.0035], bright: 1.2, water: CLEAR }, mush: { fog: [0.04, 0.036, 0.028, 0.006], bright: 1.2, water: CLEAR }, ...TEA,
  /* chamber.ts: it is dusty in there */ den: { fog: [0.105, 0.074, 0.046, 0.0065], bright: 1.2, water: CLEAR },
  /* not a hall: the room with the stair that goes round */ spiral: { fog: [0.21, 0.25, 0.21, 0.007], bright: 1.1, water: [1.15, 0.13, 0.2, 0.9, 0.008, 0.13, 0.112] },
};
/** where the lamps are off there is nothing for the haze to be seen in */
const ASLEEP: Mood = { fog: [0.0022, 0.0026, 0.003, 0.012], bright: 1.15, end: 0.003 };
export const moodOf = (R: { hall?: Pick<Hall, 'kind' | 'sense'> | null; mood?: string } | undefined): Mood | undefined => (R?.hall?.sense ? ASLEEP : MOODS[R?.hall?.kind ?? R?.mood ?? '']);
/**
 * How often a hall stands under water, although nobody ever meant it to. Nothing in it has been moved: the desks are where they were, the lamps are on,
 * and everything is there a second time, upside down
 */
const SOAK: Record<string, number> = { bare: 0.1, posts: 0.14, baffles: 0.14, crosses: 0.14, cubicles: 0.16, desks: 0.16, banquet: 0.12, store: 0.12, ward: 0.16, seats: 0.14, dorm: 0.14, atrium: 0.1, aisles: 0.16, arcade: 0.12, court: 0.12, exam: 0.16, lockers: 0.16, gym: 0.12, stacks: 0.14, gates: 0.16, belts: 0.1, checkin: 0.12, claim: 0.12, platform: 0.16, tickets: 0.12, stalls: 0.1, foyer: 0.1, games: 0.12, stock: 0.1, gallery: 0.14, collection: 0.12 };
/** is it such a hall? */
export const isSoaked = (h: Pick<Hall, 'kind' | 'water'> | null | undefined): boolean => !!h && (h.water === 'canal' || (h.water === 'wade' && h.kind !== 'bath' && h.kind !== 'cistern'));
/** the draws are its own, so that everything else about the hall stays what it would have been */
function soak(R: Room, seed: number, want: string[] = []): void {
  const h = R.hall!, p = SOAK[h.kind] ?? 0, r = new RNG(hashInts(seed, 77)); if (!p || h.water || R.floor || !r.chance(want.includes('flooded') ? 1 : want.includes('soaked') ? Math.max(p, 0.24) : p)) return;
  if (h.kind === 'platform') Object.assign(h, { water: 'canal' }); else Object.assign(h, { water: 'wade', deep: r.pick([-15, -15, -30]), rim: 0, bed: R.fm, sunk: 0 });
}
/** How often there is nobody in a hall, and it has been told so: see doze.ts. In a hotel or a home the lamps are not of that kind */
const DOZE: Record<number, Record<string, number>> = { [PARKING]: { bays: 0.24, deck: 0.34 }, [UTILITY]: { store: 0.34, bare: 0.4, cistern: 0.1 }, [OFFICE]: { cubicles: 0.24, desks: 0.22 }, [SCHOOL]: { lockers: 0.2, stacks: 0.2 }, [STUDIO]: { stock: 0.3 }, [MALL]: { aisles: 0.2 }, [MUSEUM]: { collection: 0.2 }, [STORAGE]: { rows: 0.5 } };
function nod(R: Room, seed: number, want: string[] = []): void {
  const h = R.hall!, p = DOZE[R.biome]?.[h.kind] ?? 0, r = new RNG(hashInts(seed, 91)); if (!p || h.roof || h.water === 'sea' || !r.chance(want.includes('asleep') ? 1 : want.includes('sense') ? Math.max(p, 0.4) : p)) return; h.sense = true;
}
/** which level of the car park: the colour of its walls */
export const level = (wm: number): number => Math.max(0, [M.parkR, M.parkB, M.parkG, M.parkY].indexOf(wm));
/** what a hall has to know about the room it is in */
const suit = (h: Omit<Hall, 'L' | 'seed'>, wm: number): Omit<Hall, 'L' | 'seed'> => (h.kind === 'bays' || h.kind === 'deck' ? { ...h, m: level(wm) } : h);

/** what stands between cell u,v of the pattern and its neighbour to the north (d = 0) or to the west (d = 3) */
export function edgeOf(h: Hall, u: number, v: number, d: number): number {
  const a = mod(u, h.px), b = mod(v, h.pz), odd = (Math.floor(u / h.px) + Math.floor(v / h.pz)) & 1;
  if (h.kind === 'baffles') return (d === 0 ? !odd && b === 3 && a > 0 && a < 5 : !!odd && a === 3 && b > 0 && b < 5) ? E_WALL : E_OPEN;
  if (h.kind === 'gallery') return (d === 0 ? !odd && b === 4 && a > 1 && a < 7 : !!odd && a === 4 && b > 1 && b < 7) ? E_WALL : E_OPEN; // a wall by itself, now this way and now that
  if (h.kind === 'crosses') return (d === 0 ? b === 0 && (a === 0 || a === h.px - 1) : a === 0 && (b === 0 || b === h.pz - 1)) ? E_WALL : E_OPEN;
  if (h.kind === 'plots') { // a fence all around, and a gate in the middle of every other side
    if (d === 0 ? b : a) return E_OPEN; const i = Math.floor(u / h.px), j = Math.floor(v / h.pz), q = d === 0 ? a : b; return (d === 0 ? (i + j) & 1 : !((i + j) & 1) || mod(j, 3) === 1) && (q === 2 || q === 3) ? E_OPEN : E_HALF;
  }
  if (h.kind === 'rings') return d === 3 && !a && h.seed & 1 && mod(Math.floor(v / h.pz), 3) !== 1 ? E_WALL : E_OPEN; // in every other hall there are rows of them, side by side
  if (h.kind === 'arcade' || h.kind === 'lockers') return d === 3 && a === 0 && b > 0 && b < h.pz - 1 ? E_WALL : E_OPEN;
  if (h.kind === 'cubicles') { // four to a row, two rows back to back, the way in at the front
    if (d === 3) return b > 0 && b < 5 && a & 1 ? E_HALF : E_OPEN; if (!a) return E_OPEN;
    return b === 3 || (b === 1 && a & 1) || (b === 5 && !(a & 1)) ? E_HALF : E_OPEN;
  }
  return E_OPEN;
}

/** the same for a cell of the sheet, in any direction */
export function wallAt(h: Hall, x: number, z: number, d: number): number {
  const i = isoInv(h.L), e = (d - h.L.k) & 3, u = isoCX(i, x, z), v = isoCZ(i, x, z); return e === 0 || e === 3 ? edgeOf(h, u, v, e) : edgeOf(h, u + DX[e], v + DZ[e], (e + 2) & 3);
}

/** one thing in a bay, measured in cells from its corner */
export interface Item { t: string; u: number; v: number; yaw: number; p?: PropParams; /** what to try if there is no room for it */ or?: Item; y?: number; /** cells around it that have to belong to the hall as well: across, and along u if that is another number */ r?: number; ru?: number; /** it takes up the floor */ solid?: boolean; /** it hangs on the wall in this direction of the pattern, or not at all */ wall?: number; /** y is measured from the ceiling */ top?: boolean; /** it stands on the level of the hall, whatever is below, and p.h is how far up it is from there to the ceiling */ abs?: boolean; /** one can walk through the middle of it, or over all of it: half as wide as this, in cells */ gap?: number; /** its p.h is how high the hall is */ full?: boolean; /** does not mind water */ wet?: boolean; /** not in front of a door */ off?: boolean; /** all of it lies so much lower than the hall (cm), and is level there */ lev?: number; /** in this direction of the pattern the floor ends */ rim?: number; /** it is overhead: it does not matter what is under it */ hang?: boolean; /** only where the ceiling is as high as that (cm) */ under?: number; /** only if there is a set in this cell of the pattern, or right next to it */ by?: [number, number] }
/** somebody has packed it, and it has a name on it. It is always the same name */
export const bag = (r: RNG): PropParams => ({ k: r.chance(0.35) ? 1 : 0, c: r.pick([0x2f4a63, 0x1b1d20, 0x7a3b34, 0x4b5a48, 0xb8963e, 0x8d9296, 0x2c5a50]), h: r.pick([0.52, 0.64, 0.64, 0.72]), up: r.chance(0.7) ? 1 : 0 });
/** what they have made of sand: a thing, how wide it is and how long */
export const MODELS: readonly (readonly [string, PropParams, number, number])[] = [['dog', { v: 0 }, 0.6, 1], ['sofa', { n: 2 }, 1.7, 0.9], ['crt', { k: 2, s: 0.8 }, 0.9, 0.7], ['tub', {}, 0.8, 1.7], ['car', { on: 0 }, 1.72, 4.3], ['bed', { w: 1.1 }, 1.1, 2], ['desk', {}, 1.4, 0.7], ['toilet', {}, 0.5, 0.7], ['piano', {}, 1.5, 0.7]];
/** what stands in one bay. Always the same number of draws in the same order would be asking too much: each bay has its own q */
export function items(h: Hall, q: RNG, U = 0, V = 0): Item[] {
  const o: Item[] = [], lo = 1, w = HALF / CELL, few = (p: number): boolean => q.chance(p), all = new RNG(h.seed), odd = (U + V) & 1; // all: the same for every bay
  if (h.kind === 'rings') { // now and then the hole has turned out too small
    const wall = (u: number, v: number, yaw: number): void => { const small = few(0.035); o.push({ t: 'ringwall', u, v, yaw, p: { m: h.m, r: small ? 0.7 : h.w, y: small ? 1.35 : h.w > 2.5 ? 1.9 : 1.75 }, abs: true, r: yaw ? 2.9 : 0.2, ru: yaw ? 0.2 : 2.9, wet: true, gap: small ? 0 : 1.1 }); };
    wall(3, 0, 0); if (!(h.seed & 1) || mod(V, 3) === 1) wall(0, 3, 90); else if (few(0.4)) o.push({ t: 'poolsteps', u: w, v: 3, yaw: 90, p: { w: 1.9, n: q.pick([3, 3, 3, 5]), m: h.m }, abs: true, r: 0.7, ru: 0.02, wall: 3, wet: true, solid: true, off: true });
  }
  if (h.kind === 'beach') { // what people do at the sea, as far as anybody has heard
    const [W, v0, v1] = h.shore ?? [36, -1, -1], n0 = mod(U, 3), at = n0 * 12, what = all.weighted([['row', 2.4], ['chairs', 1.6], ['sand', 1.8], ['huts', 2.2], ['one', 1.4]] as const), hue = all.pick([0x2f6f8f, 0xb5433a, 0xd8a53a, 0x3f7f62]), spots: number[][] = [];
    /** r, ru: half as long and half as wide as it is (cells) */
    const it = (t: string, u: number, v: number, yaw: number, p: PropParams, r: number, ru = r, e: Partial<Item> = {}): boolean => { if (at + u + Math.min(ru, 0.5) > W || spots.some(([x, z, a, b]) => Math.abs(u - x) < ru + a + 0.12 && Math.abs(v - z) < r + b + 0.12)) return false; spots.push([u, v, ru, r]); o.push({ t, u, v, yaw, p, r, ru, lev: 0, solid: true, off: true, ...e }); return true; };
    const somewhere = (v: number, dv: number, f: (u: number, v: number) => boolean): void => { for (let i = 0; i < 5; i++) if (f(q.range(1.4, 10.6), v + q.range(-dv, dv))) return; }, bits = (u: number, v: number): boolean => it('bucket', u, v, q.irange(0, 359), { c: q.pick([0xb5433a, 0x2f6f8f, 0x3f7f62]), c2: q.pick([0xd8b13e, 0xe9e4d4]) }, 0.2, 0.25);
    if (what === 'row') for (let i = 0; i < 8; i++) { // whoever has been here the longest is the reddest, and the last one has gone
      const u = 0.8 + i * 1.5 + q.range(-0.12, 0.12), t = (at + u) / (W - 1.2), v = q.weighted([[0, 3], [1, 3], [2, 3], [3, 2], [4, 1.4]] as const); if (few(0.1) && t < 0.9) continue;
      it('sunbather', u, 8.3 + q.range(-0.25, 0.25), 180 + q.irange(-5, 5), t > 0.965 ? { v: 9, t: q.int(7) } : { v, t: q.int(7), pose: v === 1 ? 0 : q.int(4), c: q.int(4), red: Math.round(Math.pow(t, 1.3) * 110) / 100 }, 0.8, 0.45);
    }
    if (what === 'chairs') { const back = all.chance(0.5), odd = all.int(18); for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { if (few(0.05)) continue; const one = !j && n0 * 6 + i === odd; it('deckchair', 1.1 + i * 2 + j * 0.6, 9 - j * 2.4, (back !== one ? 0 : 180) + q.irange(-4, 4), { c: hue, s: one ? 0 : 1 }, 0.5, 0.35); if (!j && i % 3 === 1 && few(0.6)) it('parasol', 2.1 + i * 2, 9.3, 0, { h: 2.25, c2: hue }, 0.25); } }
    if (what === 'sand') { // they have been good at it for a while
      const [t, p, w, l] = all.shuffle([...MODELS])[n0], big = l > 3, v = big ? 7.4 : 8.2, a = (big ? w : l) / 2 / CELL + 0.3, b = (big ? l : w) / 2 / CELL + 0.3; if (it('mound', 6, v, big ? 90 : 180, { w: w + 0.7, l: l + 0.7, h: 0.08 }, a, b, { solid: false })) o.push({ t, u: 6, v, yaw: big ? 90 : 180 + all.irange(-20, 20), p: { ...p, qk: M.sand }, r: a, ru: b, lev: 0, solid: true, off: true, y: -0.012 }); bits(6 + b + 0.5, 9);
    }
    if (what === 'huts') { // and somewhere to change. into what, nobody has said
      const step = 1.9, who = all.int(5) + 1; for (let k = Math.max(0, Math.ceil((at - 1.3) / step)); 1.3 + k * step < at + 12; k++) { const u = 1.3 + k * step - at, p = { n: k + 1 === who + 2 ? who : k + 1, c: [hue, 0xb5433a, 0x3f7f62, 0xd8a53a][k & 3], ...(k === who ? { tx: 'BEACH HUT|A VERY SMALL HOUSE.|THEY GO IN|AND COME OUT AS|SOMEBODY ELSE.' } : {}) }; if (v0 >= 0) it('beachhut', u, v0 + 0.95, 180, p, 0.7, 0.8, { wall: 0 }); else it('beachhut', u, 4.6, 180, p, 0.7, 0.8); }
      if (few(0.7)) somewhere(8.8, 0.4, (u, v) => it('windbreak', u, v, q.irange(-12, 12), { n: q.irange(3, 5), c: hue }, 0.5, 2.1)); if (few(0.6)) somewhere(10, 0.3, (u, v) => it('deckchair', u, v, 180 + q.irange(-14, 14), { c: q.pick([0x2f6f8f, 0xb5433a, 0x3f7f62]), s: few(0.7) ? 1 : 0 }, 0.5, 0.35));
    }
    if (what === 'one' && n0 === (W > 20 ? 1 : 0)) { if (all.chance(0.5)) it('sunbather', 6, 8.6, 180, { v: all.int(5), t: all.int(7), red: 1.05, pose: 0 }, 0.8, 0.45); else it('deckchair', 6, 10.2, 180, { c: hue, s: 1 }, 0.5, 0.35); }
    if (n0 === all.int(3) && all.chance(0.6)) { const k = all.weighted([['castle', 2], ['office', 2], ['plan', 3]] as const); somewhere(what === 'huts' ? 9.6 : what === 'chairs' ? 4.4 : 5, 0.4, (u, v) => (k === 'plan' ? it('sandplan', u, v, 0, { n: 32 }, 0.95) : it('sandcastle', u, v, 180, { v: k === 'office' ? 1 : 0 }, 0.45)) && (bits(u + 1.4, v) || true)); }
    if (n0 === 1 && all.chance(0.2)) it('word', 3, 11.2, 0, { fl: 1, t: 'WISH YOU WERE HERE', h: 0.44, c: 0x6e5a40 }, 0.3, 2.7, { solid: false });
    if (few(0.16)) somewhere(10.6, 0.2, (u, v) => it('guardchair', u, v, few(0.3) ? 0 : 180, { h: 1.7 }, 0.45)); if (few(0.2)) somewhere(10.5, 0.4, (u, v) => it('adrift', u, v, q.irange(0, 359), { k: 2, dry: 1, n: 0 }, 0.3, 0.3, { solid: false })); if (few(0.2)) somewhere(10.3, 0.3, bits);
    // what they had to go by
    const said = (u: number, t: string): void => { if (v0 >= 0) o.push({ t: 'slip', u, v: v0 + w, yaw: 180, y: 1.5, wall: 0, r: 0.02, ru: 0.12, off: true, p: { t, tilt: lean } }); }, tell = new RNG(hashInts(h.seed, 3434)), where = tell.int(2), side = tell.range(3, 9), lean = tell.irange(-4, 4); if (what !== 'huts' && n0 === where) said(side, what === 'chairs' ? 'THE SEA|THEY SIT IN ROWS|AND LOOK AT IT.|IT DOES NOT DO|ANYTHING ELSE.' : what === 'sand' ? 'SAND|ANYTHING CAN BE|MADE OF IT.|IT HAS TO BE DONE|AGAIN TOMORROW.' : 'HOLIDAY|THEY LIE ON A TOWEL|IN THE SUN|UNTIL THEY ARE RED.|THEN THEY GO HOME.');
    if (v1 > 0 && U === (W > 20 ? 1 : 0) && all.chance(0.45)) { if (what !== 'huts') said(W > 30 ? 10.2 : 1.6, 'SUNSET|THE SUN GOES|INTO THE SEA.|THEY ALL WATCH.|NOBODY GOES|TO FETCH IT.'); o.push({ t: 'halfsun', u: W > 30 ? 6 : 3, v: v1 - w, yaw: 0, y: 1.62, abs: true, wall: 2, r: 0.02, ru: 0.6, wet: true, off: true, p: { r: 0.72 } }); }
  }
  if (h.kind === 'walk') { // the way is three cells wide and starts at v = 0
    for (const v of [4, 11]) o.push({ t: 'glowcol', u: 0, v, yaw: 0, p: { w: h.w, m: h.m, ...(few(0.02) ? { i: 0.6, l: 0.4 } : { i: 14, l: 36 }) }, abs: true, r: 0.35, wet: true, solid: true, off: true });
    o.push({ t: 'beam', u: 3, v: 6, yaw: 90, y: 0, top: true, p: { l: 14.4, w: 0.4, h: 0.24, m: M.poolCeil, thin: 1 }, r: 5.9, ru: 0.1, wet: true }); o.push({ t: 'decking', u: 3, v: 1.5, yaw: 0, abs: true, r: 1.4, ru: 2.9, gap: 99 });
  }
  if (h.kind === 'stage') { // whatever hangs up there, none of it is for you
    if (!few(0.12)) o.push({ t: 'lightbar', u: 3, v: 3, yaw: all.pick([0, 90]), y: -2.3, top: true, p: { l: 6, n: 4, up: 2.3, ...(few(0.16) ? { on: q.int(4) } : {}) }, r: 2.4, wet: true, hang: true });
  }
  if (h.kind === 'takes') { // a lamp, a chair, a door and a picture. It cannot be that hard
    const { k, n, high } = trial(h, U, V), under = high, H = high / 100, b = 2 + w, add = (t: string, u: number, v: number, yaw: number, p: PropParams = {}, e: Partial<Item> = {}): void => { o.push({ t, u, v, yaw, p, r: 0.2, under, ...e }); }, red = { c: 0xb0573a };
    if (k !== 'dark') for (const u of [3.5, 5.5]) add('troffer', u, 4, 0, { i: k === 'high' ? 11 : 7.5, c: 0, on: 1 }, { y: H, r: 0.4 }); else add('troffer', 4.5, 4, 0, { i: 7.5, c: 0, on: 0 }, { y: H, r: 0.4 });
    if (k !== 'none') {
      add('door', 3.1, b, 180, { c: 0x9a8468, ...(k === 'small' ? { h: 1.1, w: 0.46, hy: 0.55 } : {}) }, { wall: 0, r: 0.02, ru: 0.45, ...(k === 'door' ? { y: 0.62 } : {}) });
      if (k === 'pics') for (let i = 0; i < 13; i++) add('picture', 4.1 + (i % 5) * 0.55, b, 180, { i: 3, s: 0.42, c: 0x6b4a2c, tilt: q.irange(-3, 3) }, { y: 0.7 + ((i / 5) | 0) * 0.55, r: 0.02 }); else add('picture', 5.6, b, 180, { i: all.int(6), s: 0.6 }, { y: k === 'low' ? 1.3 : 1.55, wall: 0, r: 0.02, ru: 0.3, ...(k === 'back' ? { p: { bk: 1, m: M.wpYellow, s: 0.6 } } : {}) });
      const at = { solid: true, off: true, r: 0.3 }, C = 3.9;
      if (k === 'many') for (let i = 0; i < 12; i++) add('chair', 3 + (i % 4), 3.1 + ((i / 4) | 0) * 0.8, 180, red, at); else if (k === 'dog') add('dog', 4.5, C, 180, {}, at);
      else add('chair', 4.5, k === 'in' ? 2.12 : C, k === 'back' ? 0 : 180, { ...red, ...(k === 'big' ? { qx: 1.9, qy: 1.9, qz: 1.9 } : k === 'small' ? { qx: 0.45, qy: 0.45, qz: 0.45 } : k === 'up' ? { qu: 1 } : k === 'clay' ? { qg: 0xb9a37c, qn: 0.05 } : k === 'paper' ? { qk: M.wpYellow } : k === 'lying' ? { ql: 90 } : {}) }, { ...at, ...(k === 'up' ? { y: H, solid: false } : k === 'lying' ? { y: 0.24 } : {}) });
      if (k === 'two') add('chair', 4.72, C + 0.05, 192, red, at); if (k === 'who') add('passer', 5.7, 2.62, 0, {}, at); if (k === 'dark') add('floorlamp', 2.6, 2.7, 0, { on: 1 }, at);
    }
    add('verdict', 6.3, 6.35, 180, { t: k === 'right' ? 'ALMOST' : q.pick(['NO', 'NO', 'NO', 'NO', 'WORSE', 'CLOSER']) }, { under: undefined, off: true, by: [6, 6] }); add('slate', 2.7, 6.2, 170, { a: 16, s: '1', t: String(n), n: 'THE YELLOW ROOM' }, { under: undefined, off: true, by: [2, 6] });
    if (few(0.16)) add('filmcamera', 4.6, 7.4, 0, { on: few(0.5) ? 1 : 0 }, { by: [4, 6], under: undefined, solid: true, off: true, r: 0.4 }); else if (few(0.12)) add('dirchair', 4.4, 7.4, 0, { t: 'YOU' }, { by: [4, 6], under: undefined, solid: true, off: true, r: 0.3 });
  }
  if (h.kind === 'stock') { // sorted by what it is
    const [t, name, p, nx, nz, dx, dz] = all.shuffle([...STOCK])[(mod(U, 6) + 5 * mod(V, 4)) % STOCK.length], face = all.int(2) * 180, odd = few(0.55) ? q.int(nx * nz) : -1, gone = few(0.4) ? q.int(nx * nz) : -1, back = t === 'bed' ? 0.85 : t === 'toilet' || t === 'tub' || t === 'crt' ? 0.25 : 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const c = j * nx + i, e = c === odd && c !== gone, yaw = (face + (e && t !== 'crt' && t !== 'floorlamp' ? (t === 'passer' ? 180 : q.pick([180, 180, 90])) : 0)) % 360, s = face ? -1 : 1; if (c === gone) continue;
      const x = 3 + (i - (nx - 1) / 2) * dx, z = 3 + (j - (nz - 1) / 2) * dz + back * s, one: Item = { t, u: x, v: z, yaw, p: { lo, ...p, ...(e && t === 'crt' ? { k: 0 } : {}), ...(t === 'floorlamp' ? { on: e ? 0 : 1, i: 14 } : {}), ...(e && t === 'gnome' ? { hats: 3 } : {}), ...(t === 'balloon' ? { c: q.pick([0xc8473a, 0xc8473a, 0x3f6fa8, 0xd9a02f]) } : {}) }, r: 0.35, solid: true, off: true };
      o.push(one); if (t === 'door') o.push({ ...one, yaw: (yaw + 180) % 360 });
    }
    o.push({ t: 'hangsign', u: 3, v: 5.5, yaw: 0, y: -2.1, top: true, p: { t: name, n: gone >= 0 ? 'ONE MISSING' : q.pick(['ENOUGH', 'TOO MANY', 'FOR LATER', 'ASK FIRST', 'COUNT AGAIN', 'NOT SURE WHAT FOR']), up: 1.85 }, r: 0.1, ru: 0.7, wet: true, hang: true });
  }
  if (h.kind === 'gallery') { // from one side it is what one expects of such a place. From the other side it is where they have been, from left to right
    const odd = (U + V) & 1, a = 4, own = 2 * (mod(U, 4) + 4 * mod(V, 2)), dark = all.chance(0.6) ? 0x1b1b1d : 0xe9e6dc, at: [number, number, number, number][] = odd ? [[a + w, 5.75, 90, 3], [a + w, 3.25, 90, 3], [a - w, 3.25, 270, 1], [a - w, 5.75, 270, 1]] : [[3.25, a + w, 180, 0], [5.75, a + w, 180, 0], [5.75, a - w, 0, 2], [3.25, a - w, 0, 2]], big = q.chance(0.3);
    at.forEach(([u, v, yaw, d], n) => {
      const side = (t: string, y: number, p: PropParams, s = 0): void => { const e = (yaw * Math.PI) / 180; o.push({ t, u: u - Math.cos(e) * s, v: v - Math.sin(e) * s, yaw, y, p, wall: d, r: 0.02 }); }; // s: so many cells further to the right
      if (n < 2) { const k = own + n; side('photo', 1.58, { i: k < 3 ? EARLIER + k : k < 15 ? k - 3 : LATEST, w: 1.5, c: dark }); return; } if (big && n === 3) return;
      const s = big ? 1.25 : 0, W = big ? 2.6 : q.pick([1.1, 1.1, 0.7]), c = q.pick([0x1b1b1d, 0x1b1b1d, 0x8a6a35, 0xe9e6dc]), k = q.weighted([['piece', 3], ['picture', 3], ['empty', 1.2], ['none', 0.5]] as const), text = (t: string): void => side('wallcard', 1.25, { t }, s + (W / 2 + 0.36) / CELL);
      if (k === 'piece') { const [m, t] = q.pick(PIECES); side('picture', 1.6, { bk: 1, m, s: W, c, f: 0.05 }, s); text(t); } else if (k === 'picture') { side('picture', 1.6, { i: q.int(PICTURES), s: W, c, f: 0.05 }, s); text(q.pick(UNTITLED)); } else if (k === 'empty') { side('emptyframe', 1.6, { w: W, c }, s); text(q.pick(GONE)); } else side('wallcard', 1.5, { t: q.pick(GONE) }, s);
    });
    if (few(0.6)) o.push(odd ? { t: 'gallerybench', u: a + 2.5, v: 4.5, yaw: 90, r: 0.6, solid: true, off: true } : { t: 'gallerybench', u: 4.5, v: a + 2.5, yaw: 0, r: 0.6, solid: true, off: true });
  }
  if (h.kind === 'collection') { // one light for each of them
    const i = mod(U, 4) + 4 * mod(V, 3), order = all.shuffle(EXHIBITS.map((_, k) => k).filter((k) => k !== VISITOR)), k = i === 5 ? VISITOR : order[i], e = EXHIBITS[k], t = q.int(4), W = e.w ?? 1.1, L = e.l ?? W, a = Math.min(2.4, L / 2 / CELL + 0.45), b = Math.min(2.4, W / 2 / CELL + 0.45);
    o.push({ t: 'exhibit', u: 3, v: 3, yaw: t * 90, p: { k }, r: t & 1 ? b : a, ru: t & 1 ? a : b, solid: true, off: true });
  }
  if (h.kind === 'sun') { // the sun, the mirror, and what people had their heads on
    const W = h.px, L = h.pz; o.push({ t: 'bigsun', u: W / 2, v: w, yaw: 180, full: true, top: true, r: 0.02, ru: 3.6, wall: 0 }, { t: 'slip', u: W / 2 + 1.35, v: w, yaw: 180, y: 1.44, p: { t: 'THE SUN|PLEASE LEAVE IT ON.|IT TAKES A WHILE|TO COME BACK.', tilt: -2 }, wall: 0, r: 0.05 });
    for (let v = 0; v < L; v += 3) for (let u = 0; u < W; u += 2) o.push({ t: 'foil', u: u + 1, v: v + 1.5, yaw: 0, top: true, hang: true, r: 1.3, ru: 0.8 });
    const at: [number, number][] = []; for (let i = 0; i < 60 && at.length < 7; i++) { const u = all.range(1.6, W - 1.6), v = all.range(5, L - 4); if (at.some((p) => Math.hypot(p[0] - u, p[1] - v) < 2.6)) continue; at.push([u, v]); o.push({ t: 'rolled', u, v, yaw: all.irange(0, 359), p: { c: all.pick([0x3a4a5c, 0x5c4a38, 0x7a3128, 0x2c2e33, 0x6c6b52, 0x8a8578]) }, r: 0.3, off: true }); }
  }
  if (h.kind === 'snow') { // one piece of the world in each bay. Most of them are not there any more, but it still lies on them
    const i = mod(U, 3) + 3 * mod(V, 3), k = all.shuffle(['feast', 'car', 'workplace', 'evening', 'busline', 'audience', 'sleeper', 'xmastree', 'concert'])[i], sat = all.next() < 0.75, u = 6 + q.range(-1.6, 1.6), v = 6 + q.range(-1.6, 1.6), real = k === 'feast' ? sat : i === 2 || i === 7, t = q.int(4), e = (r: number, ru: number, p: PropParams): void => { o.push({ t: k, u, v, yaw: t * 90 + (few(0.5) ? 0 : q.irange(-12, 12)), y: -0.1, p: { ...p, qs: real ? 1 : 2, qsy: 0.1 }, r: t & 1 ? ru : r, ru: t & 1 ? r : ru, solid: real, off: true }); };
    o.push({ t: 'yardlamp', u: u + q.pick([-1, 1]) * q.range(0.5, 1), v: v + q.pick([-1, 1]) * q.range(0.5, 1), yaw: 0, abs: true, hang: true, p: { c: 1, at: 4.2 }, r: 0.3 });
    if (k === 'feast') { const n = q.irange(2, 4); e(1.4, n * 0.5 + 0.5, { n, who: real ? 0 : q.irange(1, (1 << (2 * n)) - 1), bare: real ? q.int(2 * n) : -1 }); }
    if (k === 'car') e(2.1, 1.1, { on: 0, c: q.pick([0x8a3b32, 0x3a5a6e, 0x7a7a52]), n: 4 }); if (k === 'workplace') e(1.1, 1.5, { who: real ? 0 : 1 }); if (k === 'evening') e(1.6, 1.5, { who: real ? 0 : q.pick([7, 5, 3, 2]) });
    if (k === 'busline') e(1.5, 2, { dog: q.int(2) }); if (k === 'audience') e(1.7, 1.7, { n: 6, rows: 3, who: q.int(1 << 20) }); if (k === 'sleeper') e(1.2, 0.8, { who: real ? 0 : 1 }); if (k === 'concert') e(1.2, 1.2, { who: real ? 0 : 1 }); if (k === 'xmastree') e(1, 1, { v: 1, h: 2.1, room: 3 });
  }
  if (h.kind === 'rain') { // whatever is out there in it, it was there before
    const what = rained(h), n = mod(U, 6) + 6 * mod(V, 6); o.push({ t: 'gully', u: 0, v: 3, yaw: 0, r: 0.2 });
    if (what === 'brollies') { const e = new RNG(hashInts(h.seed, 3738)), red = [e.int(2), e.int(2), e.int(2), e.int(2)]; /* one of them is red, and that one is not always where it was */ for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const go = mod(U, 6) === red[0] && mod(V, 6) === red[1] && i === red[2] && j === red[3]; if (few(0.03) && !go) continue; o.push({ t: 'brolly', u: 0.5 + i * 2, v: 0.5 + j * 2, yaw: 180 + q.irange(-9, 9), p: go ? { c: 0x9c1f1c, go: 1 } : { lo, c: 0x17181b }, r: 0.45, solid: true, off: true }); } }
    if (what === 'beds' && !few(0.03)) for (const u of [1.5, 4.5]) o.push({ t: 'bed', u, v: 0.9, yaw: 180, p: { lo, w: 1, c: 0x7d8f96 }, r: 0.9, ru: 0.45, solid: true, off: true });
    if (what === 'washing' && !few(0.04)) o.push({ t: 'washing', u: 3, v: 4.6, yaw: odd ? 0 : 180, p: { k: few(0.2) ? 1 : 0 }, r: 0.6, ru: 1.6, solid: true, off: true });
    if (what === 'plants') for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (!few(0.04)) o.push({ t: 'plant', u: 0.5 + i * 2, v: 0.5 + j * 2, yaw: q.irange(0, 359), p: { lo, h: Math.round(q.range(0.9, 1.4) * 10) / 10, k: 0 }, r: 0.4, solid: true, off: true });
    if (n === (what === 'chair' ? 0 : -1) || (what === 'chairs' && !few(0.02))) for (let i = 0; i < (what === 'chair' ? 1 : 4); i++) o.push({ t: 'chair', u: what === 'chair' ? 3 : 0.5 + (i & 1) * 3, v: what === 'chair' ? 4.6 : 1.5 + (i >> 1) * 3, yaw: 180, p: { lo, c: 0xd9b23c }, r: 0.3, solid: true, off: true });
    if (what === 'stop' && !odd && few(0.9)) o.push({ t: 'busstop', u: 3, v: 4.6, yaw: 0, p: { i: 0 }, r: 0.7, ru: 1.8, solid: true, off: true });
    if (what === 'home' && !(mod(U, 3) - 1) && !(mod(V, 3) - 1)) for (const [t, u, v, yaw, p, r, ru, solid] of [['rug', 3, 4.9, 0, { w: 2.6, l: 2 }, 0.8, 1.1, false], ['sofa', 3, 6.2, 0, { n: 3, c: 0x6d5646 }, 0.4, 0.9, true], ['crt', 3, 3.4, 180, { on: 1, k: 0 }, 0.4, 0.5, true], ['floorlamp', 4.55, 6, 0, { on: 1 }, 0.2, 0.2, true], ['table', 3, 4.9, 0, { w: 1.1, l: 0.6, h: 0.42 }, 0.3, 0.5, true]] as const) o.push({ t, u, v, yaw, p, r, ru, solid, off: true });
    const told = SAID[what]; if (told && !few(0.45)) { const d = q.int(4); o.push({ t: 'slip', u: d & 1 ? (d === 1 ? 6 - w : w) : 2.4, v: d & 1 ? 2.4 : d ? 6 - w : w, yaw: (d * 90 + 180) % 360, y: 1.5, p: { t: q.chance(0.5) ? SAID.rain : told, tilt: q.irange(-4, 4) }, wall: d, r: 0.12, off: true }); }
  }
  if (h.kind === 'gates') { // row after row, back to back, and nobody to look at
    const c = all.pick([0x25282d, 0x25282d, 0x2c3f52, 0x5a3038]), n = 7; if (!few(0.015)) o.push({ t: 'gateseats', u: 3, v: 2, yaw: 0, p: { lo, n, two: 1, c, miss: few(0.04) ? q.int(n) : -1 }, r: 0.5, ru: 1.7, solid: true, off: true });
    if (!mod(V, 3)) { if (!(U & 1)) o.push({ t: 'gatesign', u: 0, v: 0, yaw: 0, p: { i: few(0.06) ? 4 : q.pick([1, 2, 3]) }, abs: true, r: 0.2, ru: 0.7, wet: true }); else if (few(0.5)) o.push({ t: 'fids', u: 0, v: 0, yaw: 0, p: { i: all.pick([0, 0, 2]), hang: 1 }, abs: true, r: 0.2, ru: 0.7, wet: true }); }
    if (few(0.05)) o.push({ t: 'suitcase', u: 3 + q.range(-1.4, 1.4), v: 2 + (few(0.5) ? 1 : -1) * 0.95, yaw: q.pick([0, 180, 90, 20, 340]), p: bag(q), r: 0.2, solid: true, off: true }); if (few(0.03)) o.push({ t: 'bin', u: 0.9, v: 2, yaw: 0, r: 0.2, solid: true, off: true });
  }
  if (h.kind === 'belts') { // one that goes there and one that comes back, and then the next two
    const still = few(0.08) ? q.int(2) : -1; for (const s of [0, 1]) o.push({ t: 'travelator', u: 3 + (s ? -0.58 : 0.58), v: 9, yaw: s * 180, p: { lo, l: 14.4, v: still === s ? 0 : 0.65 }, r: 5.9, ru: 0.4, solid: true, off: true });
    o.push({ t: 'gatesign', u: 3, v: 0, yaw: 0, p: { i: q.pick([1, 2, 3]) }, abs: true, r: 0.2, ru: 0.7, wet: true }); if (all.chance(0.6) && odd) o.push({ t: 'gateseats', u: 0, v: 9, yaw: 90, p: { lo, n: 7, two: 1 }, r: 1.7, ru: 0.5, solid: true, off: true });
    if (few(0.05)) o.push({ t: 'suitcase', u: 3 + q.range(-1, 1), v: 0.3, yaw: q.int(360), p: bag(q), r: 0.3, solid: true, off: true }); if (few(0.03)) o.push({ t: 'bagtrolley', u: 5.4, v: 9, yaw: 0, p: { n: 1 }, r: 0.5, solid: true, off: true });
  }
  if (h.kind === 'checkin') { // ten of them and one queue
    for (let i = 0; i < 5; i++) for (const s of [0, 1]) if (!few(0.02)) o.push({ t: 'checkin', u: 2 + i * 2, v: 6, yaw: s * 180, p: { lo, i: i + s * 5, on: few(0.25) ? 1 : 0 }, r: 1.1, ru: 0.9, solid: true, off: true });
    for (const [k, v] of [2, 3, 4].entries()) for (let i = 0; i < 3; i++) if (!few(0.03)) o.push({ t: 'tape', u: (k & 1 ? 3 : 5) + i * 2, v, yaw: 0, p: { l: 2.4, end: i === 2 ? 1 : 0 }, r: 0.1, ru: 0.9, off: true });
    o.push({ t: 'fids', u: 0, v: 9, yaw: 0, p: { i: 0, hang: 1, w: 2.4 }, abs: true, r: 0.2, ru: 0.9, wet: true }); if (few(0.2)) o.push({ t: 'suitcase', u: q.range(2, 10), v: 3.5, yaw: q.int(4) * 90, p: bag(q), r: 0.3, solid: true, off: true });
  }
  if (h.kind === 'claim') { // they never stop
    o.push({ t: 'carousel', u: 4.5, v: 6, yaw: 0, p: { l: 7.2, w: 3, v: few(0.06) ? 0 : 0.4 }, r: 2.9, ru: 1.2, solid: true, off: true }); o.push({ t: 'fids', u: 4.5, v: 6, yaw: 90, p: { i: 1, hang: 1 }, abs: true, r: 0.6, ru: 0.2, wet: true });
    if (few(0.22)) o.push({ t: 'suitcase', u: 4.5 + (few(0.5) ? 1 : -1) * 0.8, v: 6 + q.range(-1.5, 1.5), yaw: 90, y: 0.425, p: { ...bag(q), lie: 1 }, r: 0.3 }); if (few(0.6)) o.push({ t: 'bagtrolley', u: 1.2, v: 3, yaw: 0, p: { n: q.irange(2, 7) }, r: 1.2, ru: 0.3, solid: true, off: true });
  }
  if (h.kind === 'platform') { // the tracks between u = 3 and u = 9, and half a platform on each side of them
    const six = mod(V, 6), arch = (h.arch ?? 0) / 100, seat = all.pick([0xd8742a, 0xd8742a, 0xd9ab2c, 0x2f6f9c, 0xc23a2c]), body = all.pick([[0x2f5d4c, 0xd9d4bf], [0x7d2a22, 0xd9d4bf], [0x2a4a72, 0xcfd4d6], [0xa9afb0, 0xb9bfc0], [0xc9962c, 0xe4e0d0]]), full = all.weighted([[0, 3], [1, 2], [2, 2], [3, 1.6]] as const);
    for (let j = 0; j < 3; j++) {
      for (const s of [0, 1]) o.push({ t: 'track', u: s ? 7.8 : 4.2, v: 1 + j * 2, yaw: 0, y: -PIT / 100, abs: true, lev: -PIT, p: { third: s ? 1 : -1 }, r: 0.95, ru: 0.9 });
      for (const s of [0, 1]) o.push({ t: 'edging', u: s ? 9.5 : 2.5, v: 1 + j * 2, yaw: s * 180, p: { t: j === 1 && !(V & 1) ? (few(0.05) ? 2 : 1) : 0 }, rim: s ? 3 : 1, r: 0.95, ru: 0.02 });
    }
    for (const v of [1.5, 4.5]) for (const s of [0, 1]) { const dead = few(0.03); o.push({ t: 'tubeline', u: s ? 10 : 2, v, yaw: 0, abs: true, hang: true, p: { arch, ...(dead ? { on: 0 } : few(0.012) ? { fl: 2 } : {}) }, r: 1.4, ru: 0.1 }); }
    // on the platform, between one column and the next. This half of it belongs to the row on the left
    const k = few(0.06) ? '' : all.pick(['shells', 'shells', 'board']), m = mod(V, 3); if (m === 0 && k) o.push({ t: 'shells', u: 0, v: 3, yaw: 90, p: { n: 4, two: 1, c: seat, miss: few(0.05) ? q.int(4) : -1 }, r: 1.1, ru: 0.45, solid: true, off: true });
    if (m === 1) o.push(k === 'board' ? { t: 'billboard', u: 0, v: 3, yaw: 90, p: { i: q.int(6), j: q.int(6) }, r: 1, ru: 0.2, solid: true, off: true } : { t: 'nameplate', u: 0, v: 3, yaw: 90, abs: true, hang: true, p: { hang: 1, arch, i: few(0.12) ? q.irange(1, 2) : 0 }, r: 0.9, ru: 0.1 });
    if (m === 2) { o.push({ t: 'gatesign', u: 0, v: 3, yaw: 0, abs: true, hang: true, p: { n: 'way', i: few(0.1) ? 3 : q.pick([0, 1, 2, 5]), y: 2.6 }, r: 0.1, ru: 0.8 }); if (few(0.3)) o.push({ t: few(0.8) ? 'bin' : 'suitcase', u: 0.2, v: 1.2, yaw: 0, p: {}, r: 0.2, solid: true, off: true }); }
    if (six === 2) o.push({ t: 'stationclock', u: 0, v: 1.5, yaw: 0, abs: true, hang: true, p: { i: few(0.7) ? 0 : q.int(5), a: q.int(12) * 30, a2: q.int(360), b: q.int(12) * 30, b2: q.int(360), ...((h.seed >> 3) % 5 < 2 ? { live: 1 } : {}) }, r: 0.3 });
    // along the walls, where there are any
    for (const s of [3, 1]) { const u = s === 3 ? w : 12 - w, yaw = s === 3 ? 90 : 270; if (!few(0.03)) o.push({ t: 'adframe', u, v: 3, yaw, y: 1.72, abs: true, p: { i: few(0.06) ? -1 : q.int(6), w: 3 }, r: 1.3, ru: 0.02, wall: s }); if (V & 1) { o.push({ t: 'shells', u, v: 6, yaw, p: { n: 3, c: seat }, r: 0.8, ru: 0.02, wall: s, solid: true, off: true }); o.push({ t: 'nameplate', u, v: 6, yaw, y: 1.85, abs: true, p: { w: 1.9, i: few(0.1) ? q.irange(1, 2) : 0 }, r: 0.8, ru: 0.02, wall: s }); } }
    // it has not left yet, or it has just gone
    if (six === 0 || six === 4) for (const s of [0, 1]) if ((full >> s) & 1 && !few(0.12)) o.push({ t: 'carriage', u: s ? 7.8 : 4.2, v: 6, yaw: s * 180, abs: true, lev: -PIT, p: { lo: 1, c: body[0], c2: body[1], c3: all.pick([0x8a4a2c, 0x3f5f7a, 0x6d3430]), on: few(0.3) ? 1 : 0, head: six ? 0 : 1 }, r: 5.8, ru: 1, solid: true });
    if (few(0.02)) o.push({ t: q.pick(['chair', 'suitcase', 'balloon', 'chair']), u: 6, v: 3, yaw: q.int(360), y: -PIT / 100, abs: true, lev: -PIT, p: { up: 1, l: 1.2 }, r: 0.4, solid: true });
  }
  if (h.kind === 'tunnel') {
    for (let j = 0; j < 3; j++) for (const s of [0, 1]) { o.push({ t: 'track', u: s ? 7.8 : 4.2, v: 1 + j * 2, yaw: 0, p: { third: s ? 1 : -1 }, lev: 0, r: 0.95, ru: 0.9 }); if (few(0.96)) o.push({ t: 'cables', u: s ? 9 - w : 3 + w, v: 1 + j * 2, yaw: s ? 270 : 90, y: 2.5, r: 0.95, ru: 0.02, wall: s ? 1 : 3 }); }
    if (!few(0.12)) o.push({ t: 'bulkhead', u: odd ? 9 - w : 3 + w, v: 3, yaw: odd ? 270 : 90, y: 1.95, p: few(0.1) ? { fl: 2 } : {}, r: 0.2, ru: 0.02, wall: odd ? 1 : 3 }); if (few(0.1)) o.push({ t: q.pick(['chair', 'suitcase', 'phone', 'wchairs']), u: 6, v: 3, yaw: q.int(4) * 90, p: {}, lev: 0, r: 0.4, solid: true, off: true });
  }
  if (h.kind === 'tickets') { // a row of gates from one end to the other. Behind it there is another one
    for (let a = 1; a < 12; a++) o.push({ t: 'gate', u: a, v: 6, yaw: 0, p: { on: few(0.04) ? 0 : 1, shut: few(0.05) ? 1 : 0 }, r: 0.52, ru: 0.12 }); const k = few(0.08) ? '' : odd ? all.pick(['farebox', 'farebox', 'shells']) : all.pick(['shells', 'booth', 'farebox']), c = all.pick([0x2f5d4c, 0x7d2a22, 0x2a4a72]);
    if (k === 'farebox') for (let i = 0; i < 4; i++) o.push({ t: 'farebox', u: 4.8 + i * 0.8, v: 0, yaw: 0, p: { two: 1, c, on: few(0.12) ? 0 : 1 }, r: 0.42, ru: 0.38, solid: true, off: true }); if (k === 'shells') o.push({ t: 'shells', u: 6, v: 0, yaw: 0, p: { n: 5, two: 1, c: all.pick([0xd8742a, 0xd9ab2c, 0x2f6f9c]), m: M.metroW }, r: 0.45, ru: 1.4, solid: true, off: true }); if (k === 'booth') o.push({ t: 'booth', u: 6, v: 0, yaw: few(0.5) ? 0 : 180, p: { on: few(0.75) ? 1 : 0 }, r: 0.8, solid: true, off: true });
    if (few(0.9)) o.push({ t: 'gatesign', u: 6, v: 7.6, yaw: 0, abs: true, hang: true, p: { n: 'way', i: few(0.15) ? q.pick([3, 6]) : q.pick([0, 1, 2, 4, 5]), y: 2.62 }, r: 0.1, ru: 0.8 }); if (few(0.3)) o.push({ t: 'stationclock', u: 6, v: 3, yaw: 0, abs: true, hang: true, p: { a: q.int(12) * 30, a2: q.int(360), b: q.int(12) * 30, b2: q.int(360) }, r: 0.3 });
    for (const s of [3, 1]) { const u = s === 3 ? w : 12 - w, yaw = s === 3 ? 90 : 270; if (few(0.8)) o.push(few(0.35) ? { t: 'linemap', u, v: 3, yaw, y: 1.6, r: 1.45, ru: 0.02, wall: s } : { t: 'adframe', u, v: 3, yaw, y: 1.72, p: { i: q.int(6), w: 3 }, r: 1.3, ru: 0.02, wall: s }); if (few(0.5)) o.push(few(0.3) ? { t: 'photobooth', u, v: 9, yaw, p: { on: few(0.8) ? 1 : 0 }, r: 0.75, ru: 0.3, wall: s, solid: true, off: true } : { t: 'adframe', u, v: 9, yaw, y: 1.72, p: { i: q.int(6), w: 3 }, r: 1.3, ru: 0.02, wall: s }); }
    if (few(0.12)) o.push({ t: q.pick(['suitcase', 'bin', 'cone', 'wetfloor']), u: q.pick([2.5, 9.5]), v: 10.5, yaw: q.int(4) * 90, p: {}, r: 0.3, solid: true, off: true });
  }
  if (h.kind === 'depot') { // they have been put away for the night. One of them does not sleep
    const body = all.pick([[0x2f5d4c, 0xd9d4bf], [0x7d2a22, 0xd9d4bf], [0x2a4a72, 0xcfd4d6], [0xc9962c, 0xe4e0d0]]); for (const v of [4.5, 13.5]) o.push({ t: 'track', u: 2, v, yaw: 0, p: { flush: 1, l: 10.8 }, r: 4.4, ru: 0.9 });
    if (!few(0.06)) o.push({ t: 'carriage', u: 2, v: 9, yaw: few(0.5) ? 180 : 0, y: 0.98, p: { lo: 1, l: 16.4, c: body[0], c2: body[1], head: 2, on: few(0.07) ? 1 : 0 }, r: 6.9, ru: 1.05, solid: true });
    for (const v of [3, 9, 15]) o.push({ t: 'batten', u: 0, v, yaw: 90, top: true, hang: true, p: few(0.22) ? { l: 1.5, drop: 2.1, on: 0 } : { l: 1.5, drop: 2.1, i: 34, ...(few(0.04) ? { fl: 2 } : {}) }, r: 0.6, ru: 0.1 });
  }
  if (h.kind === 'screen') { // one bay, and one is always too late. An aisle on both sides, and in the large ones another one in the middle
    const W = h.px, wide = W > 16, wall = (v: number, y: number, t: string, p: PropParams, out = false): void => { for (const s of [0, 1]) o.push({ t, u: s ? W - w : w, v, yaw: s ? 270 : 90, y, p, r: 0.2, ru: 0.02, wall: s ? 1 : 3, off: out }); }, cloth = all.pick([0x8a1d24, 0x8a1d24, 0x2b3a63, 0x7a4a1c]);
    o.push({ t: 'filmscreen', u: W / 2, v: w, yaw: 180, y: 0.75, p: { w: wide ? 13.2 : 10.8, i: 3, bd: 20.2, bh: 2.37 }, full: true, r: 0.02, ru: wide ? 5.4 : 4.4, wall: 0 });
    o.push({ t: 'projector', u: W / 2, v: 17.4, yaw: 0, p: { i: 30 }, r: 0.6, ru: 0.3, solid: true, off: true }); /* it stands in the room, behind the last row, and whoever gets up is in the picture */
    for (const b of wide ? [1, 10] : [1, 7]) for (let v = 4; v < 16; v++) for (const [a, n] of wide ? [[2, 8], [5.5, 6]] : [[1.5, 6], [4.5, 6]]) { if (!wide && v > 12 && Math.abs(b + a - W / 2) < 2) continue; /* room in front of it */ const c = few(0.02) ? q.int(n) : -1; o.push({ t: 'cineseats', u: b + a, v: v + 0.5, yaw: 0, p: { n, c: cloth, ...(c >= 0 ? (q.chance(0.8) ? { down: c } : { miss: c }) : {}) }, r: 0.4, ru: n / 4 - 0.06, solid: true, off: true }); }
    for (const b of wide ? [1, 8, 10, 17] : [1, 13]) for (let v = 5; v < 16; v += 2) o.push({ t: 'aislelight', u: b + (b === 1 || b === 10 ? -0.05 : 0.05), v: v + 0.84, yaw: 0, r: 0.02 });
    for (const v of [2, 6, 10, 14, 18]) wall(v + 0.5, 2.35, 'sconce', { on: few(0.04) ? 0 : 1, i: 34, s: 1.2 }, v > 13); wall(3.5, 2.5, 'exitsign', { i: all.int(EXITS) }); // there is no door under it
    for (const v of [19, 20, 21, 22]) o.push({ t: 'porthole', u: W / 2, v: v - w, yaw: 0, y: 3.1, p: { on: 1 }, r: 0.02, wall: 2 });
  }
  if (h.kind === 'stalls') { // ten seats, eleven rows, and one can walk around the film
    const c = all.pick([0x8a1d24, 0x8a1d24, 0x2b3a63]), scr = (u: number, v: number, W: number, or?: Item): Item => ({ t: 'filmscreen', u, v, yaw: 180, p: { w: W, y: 0.9, i: 2.8, stand: 1, ...(u === 5 ? { bd: Math.round((16.9 - v) * 120 - 54) / 100, bh: 1.2 } : {}) }, full: true, r: 0.75, ru: W / 2.4 + 0.1, solid: true, off: true, or }); o.push(scr(5, 2, 10.8, scr(5, 1.2, 10.8, scr(3.2, 2, 6.6, scr(6.8, 2, 6.6)))));
    o.push({ t: 'projector', u: 5, v: 16.9, yaw: 0, p: { i: 30 }, r: 0.6, ru: 0.3, solid: true, off: true });
    for (let v = 4; v < 15; v++) for (const [a, n] of [[2, 8], [6, 8], [9, 4]]) { if (few(0.012) || (a === 6 && v > 12)) continue; const e = few(0.02) ? q.int(n) : -1; o.push({ t: 'cineseats', u: a, v: v + 0.5, yaw: few(0.004) ? 180 : 0, p: { lo, n, c, ...(e >= 0 ? { down: e } : {}) }, r: 0.4, ru: n / 4 - 0.06, solid: true, off: true }); }
    for (let v = 5; v < 15; v += 3) for (const [a, e] of [[-0.05, 0], [10.05, 1]]) { void e; o.push({ t: 'aislelight', u: a, v: v + 0.84, yaw: 0, r: 0.02 }); }
  }
  if (h.kind === 'foyer') { // everything one is supposed to buy, and nobody to buy it from
    const film = all.int(BILLS), last = few(0.12) ? q.int(BILLS) : film; o.push({ t: 'billpost', u: 0, v: 0, yaw: 0, p: { i: film, ...(last !== film ? { j: last } : {}), ...(few(0.05) ? { on: 0 } : {}) }, full: true, r: 0.5, solid: true, off: true });
    if (!few(0.04)) for (const s of [0, 1]) { o.push({ t: 'candybar', u: 6, v: s ? 6.75 : 5.25, yaw: s * 180, p: { lo, l: 3.6, pop: 1 }, r: 0.62, ru: 1.45, solid: true, off: true }); o.push({ t: 'cmenu', u: 6, v: s ? 6.4 : 5.6, yaw: 0, p: { w: 1.9 }, full: true, r: 0.2, ru: 0.8 }); }
    o.push({ t: 'marquee', u: odd ? 6 : 0, v: odd ? 0 : 6, yaw: odd ? 0 : 90, p: { lo, w: 3, i: odd }, full: true, r: odd ? 0.1 : 1.3, ru: odd ? 1.3 : 0.1 });
    if (few(0.45)) o.push({ t: 'boxoffice', u: 3.5, v: 3.5, yaw: q.pick([0, 90, 180, 270]), r: 0.9, solid: true, off: true });
    if (!few(0.2)) o.push({ t: 'stanchion', u: 3.5, v: 9.5, yaw: 0, p: { n: 4, w: 2.2, l: 2.2 }, r: 0.9, solid: true, off: true }); // round nothing
    if (!few(0.25)) o.push({ t: 'standee', u: 9.5, v: 3.5, yaw: few(0.12) ? 215 : 35, p: { i: odd }, r: 0.3, solid: true, off: true }); if (!few(0.3)) for (const s of [0, 1]) o.push({ t: 'sofa', u: 9.5, v: s ? 9.88 : 9.12, yaw: s * 180, p: { n: 3, c: 0x7a1f24 }, r: 0.3, ru: 0.8, solid: true, off: true });
  }
  if (h.kind === 'games') { // two rows of six, back to back. All of them want one to come back
    for (const s of [0, 1]) o.push({ t: 'arcades', u: 2, v: s ? 3.02 : 2.98, yaw: s * 180, p: { lo, n: 6, i: all.int(4) + s, ...(few(0.06) ? { dead: q.int(6) } : {}) }, r: 0.68, ru: 1.72, solid: true, off: true });
    for (const u of [1.5, 4.5]) if (!few(0.05)) o.push({ t: 'batten', u, v: 0.5, yaw: 0, top: true, hang: true, p: { c: 9, i: 9, l: 1.5, ...(few(0.03) ? { on: 0 } : {}) }, r: 0.1, ru: 0.6 });
    if (few(0.12)) o.push({ t: 'chair', u: 4.5, v: 0.5, yaw: q.pick([0, 90, 180, 270]), p: { c: 0x2b2b30 }, r: 0.3, solid: true, off: true });
  }
  if (h.kind === 'runway') { // twelve cells of it are hard, and then there is grass
    for (const e of [0, 12]) for (const v of [1.5, 4.5]) o.push({ t: 'taxilight', u: e + (e ? 0.35 : -0.35), v, yaw: 0, p: { on: few(0.03) ? 0 : 1 }, r: 0.05, solid: true, off: true }); if (!(V & 1)) o.push({ t: 'moonlamp', u: 9, v: 3, yaw: 0, y: 0, top: true, p: {}, r: 1, wet: true }); for (const v of [1.5, 4.5]) o.push({ t: 'floorlight', u: 6, v, yaw: 0, p: {}, r: 0.1 });
    o.push({ t: 'bayline', u: 6, v: 3, yaw: 0, p: { l: 7.2, w: 0.15, c: 0xd9b23a }, r: 2.9, ru: 0.1 }); for (const u of [0.5, 11.5]) o.push({ t: 'bayline', u, v: 3, yaw: 0, p: { l: 7.2, w: 0.1, c: 0xe8e6dc }, r: 2.9, ru: 0.1 });
    if (U & 1 && !mod(V, 3)) o.push({ t: 'windsock', u: 15, v: 3, yaw: all.int(4) * 90, p: { h: 4 }, r: 0.3, solid: true, off: true }); const k = q.next();
    if (k < 0.05) o.push({ t: 'airstairs', u: 4, v: 3, yaw: all.int(4) * 90, p: { h: 2.4 }, r: 2, solid: true, off: true }); else if (k < 0.08) o.push({ t: 'gateseats', u: 6, v: 3, yaw: q.int(4) * 90, p: { n: 4 }, r: 1, solid: true, off: true }); else if (k < 0.12) o.push({ t: 'suitcase', u: 6, v: 3, yaw: q.int(4) * 90, p: bag(q), r: 0.3, solid: true, off: true });
  }
  if (h.kind === 'atrium') {
    const plan = all.weighted([['tubs', 3], ['seats', 3], ['both', 3], ['none', 2]] as const), m = h.pz / 2, along = h.pz === 3 ? V & 1 : 0, c = all.pick([0x9a7a52, 0x7d5a3a]); if (along) return o; // bays of half the length: every other one
    const what = plan === 'both' ? (odd ? 'tubs' : 'seats') : plan === 'none' ? '' : plan === 'tubs' && odd ? '' : plan; if (few(0.03)) return o;
    if (what === 'tubs') o.push({ t: 'planter', u: 3, v: m, yaw: 0, p: { m: h.m === M.tileWhite ? M.tileGreen : h.m, n: 20 }, r: 1.4, solid: true, off: true });
    if (what === 'seats') for (const s of [-1, 1]) o.push({ t: 'bench', u: 3 + s * 0.24, v: m, yaw: s > 0 ? 270 : 90, p: { l: 1.9, side: 0, c }, r: 0.9, ru: 0.4, solid: true, off: true });
    if (!what && few(0.05)) o.push({ t: q.pick(['directory', 'bin', 'cart']), u: 3, v: m, yaw: 0, r: 0.6, solid: true, off: true });
  }
  if (h.kind === 'aisles' && !few(0.015)) o.push({ t: 'gondola', u: 3, v: 1.5, yaw: 0, p: { lo, l: 4.8, n: 5, h: h.seed & 1 ? 1.95 : 1.6, c2: all.pick([0xb5392a, 0x2f5f8f, 0x3f7f5a]), fill: few(0.05) ? q.irange(1, 4) : 0 }, r: 0.4, ru: 1.9, solid: true, off: true });
  if (h.kind === 'arcade') {
    const shut = all.weighted([[1, 5], [0, 2], [0.5, 2]] as const), H = 2.75; // all of them the same
    for (let i = 0; i < 5; i++) for (const s of [3, 1]) { const n = q.int(12), sh = few(0.05) ? q.pick([0, 0.4, 0.8]) : shut === 0.5 ? q.int(2) : shut, on = few(0.1) ? 1 : 0; if (few(0.03)) continue; o.push({ t: 'shopfront', u: s === 3 ? w : 6 - w, v: 2 + i * 2, yaw: s === 3 ? 90 : 270, p: { w: 2.3, h: H, i: n, sh, on, ...(h.roof ? { t: 0.25 } : {}) }, r: 0.9, ru: 0.02, wall: s }); }
    if (!few(0.1)) for (const s of [-1, 1]) o.push({ t: 'bench', u: 3 + s * 0.24, v: 6, yaw: s > 0 ? 270 : 90, p: { l: 1.9, side: 0, c: 0x7d5a3a }, r: 0.9, ru: 0.4, solid: true, off: true }); if (few(0.7)) o.push({ t: 'planter', u: 3, v: 0, yaw: 0, p: { ring: 0, r: 0.55, n: 16 }, r: 0.6, solid: true, off: true });
  }
  if (h.kind === 'court' && !few(0.02)) { o.push({ t: 'foodtable', u: 1.5, v: 1.5, yaw: 0, p: { lo, c: all.pick([0xb5533c, 0x3f8f97, 0xc8a53a, 0x4d7a5c]) }, r: 0.7, solid: true, off: true }); if (few(0.02)) o.push({ t: 'plate', u: 1.5, v: 1.4, yaw: 0, y: 0.752, p: { lo }, r: 0.3 }); }
  if (h.kind === 'bays') { // spaces, a lane, spaces
    const post = (v: number, i: number): void => { o.push({ t: 'parkpillar', u: 0, v, yaw: 0, p: { c: h.m, i, h: 2.5 }, full: true, r: 0.3, wet: true, solid: true, off: true }); }, no = all.int(12); post(3.7, no); post(8.3, no);
    for (const v of [2, 6, 10]) o.push({ t: 'beam', u: 0, v, yaw: 90, y: 0, top: true, p: { l: 4.8 }, r: 1.95, ru: 0.1, wet: true });
    for (const v of [2, 10]) for (let i = 0; i < 3; i++) {
      const back = v < 6 ? 0 : 180; if (i || h.px !== 6) o.push({ t: 'bayline', u: i * 2, v: v < 6 ? 2.05 : 9.95, yaw: 0, p: { l: 4.6 }, r: 1.9, ru: 0.1 }); else o.push({ t: 'bayline', u: 0, v: v < 6 ? 1.65 : 10.35, yaw: 0, p: { l: 3.7 }, r: 1.6, ru: 0.1 }); if (!few(0.03)) o.push({ t: 'wheelstop', u: i * 2 + 1, v: v < 6 ? 0.45 : 11.55, yaw: 0, p: { lo }, r: 0.3, ru: 0.7 });
      const k = q.next(), c = q.pick([0x7d8c8f, 0x8a3b32, 0xb7ab8c, 0x4b5a48, 0x3d4a63]), n = q.next(); if (k < 0.022) o.push({ t: 'car', u: i * 2 + 1, v: v < 6 ? 2.1 : 9.9, yaw: back, p: { on: n < 0.12 ? 1 : 0, n: 4, c }, r: 1.6, ru: 0.6, wet: true, solid: true, off: true }); else if (k < 0.05) o.push({ t: 'shroud', u: i * 2 + 1, v: v < 6 ? 2.1 : 9.9, yaw: back, p: { c: n < 0.6 ? 0x9a9c98 : n < 0.8 ? 0x5d6a72 : 0x8d8468 }, r: 1.6, ru: 0.6, wet: true, solid: true, off: true }); else if (k < 0.056) o.push({ t: q.pick(['cart', 'cone', 'chair', 'boxes']), u: i * 2 + 1, v: v < 6 ? 2 : 10, yaw: q.int(360), p: { n: 3 }, r: 0.4, solid: true, off: true });
    }
    if (few(0.4)) o.push({ t: few(0.12) ? 'farrow2' : 'farrow', u: 3, v: 6, yaw: V & 1 ? 270 : 90, r: 0.4, ru: 0.9 });
  }
  if (h.kind === 'deck') { o.push({ t: 'parkpillar', u: 0, v: 0, yaw: 0, p: { c: h.m, i: all.int(12), w: 0.6, l: 0.6, h: 2.5 }, full: true, r: 0.3, wet: true, solid: true, off: true }); o.push({ t: 'beam', u: 3, v: 0, yaw: 0, y: 0, top: true, p: { l: 7.2, w: 0.42, h: 0.3 }, r: 0.1, ru: 2.95, wet: true }); if (few(0.02)) o.push({ t: q.pick(['car', 'shroud', 'cart', 'chair']), u: 3, v: 3, yaw: 90, p: { on: few(0.4) ? 1 : 0 }, r: 1, ru: 1.6, wet: true, solid: true, off: true }); }
  if (h.kind === 'exam' && !few(0.012)) {
    const c = 0xf2d6a4, up = few(0.02) ? 1 : 0; o.push({ t: 'schooldesk', u: 1, v: 1.05, yaw: 0, p: { lo, c, up, turn: !up && few(0.012) ? 180 : 0 }, r: 0.4, solid: true, off: true }); if (all.chance(0.75) && !up && !few(0.04)) o.push({ t: 'exam', u: 1, v: 1.05 - 0.19 / CELL, yaw: q.irange(-3, 3), y: 0.713, p: { down: few(0.02) ? 0 : 1 }, r: 0.3 });
    if (few(0.006)) o.push({ t: 'balloon', u: 1.7, v: 1.7, yaw: 0, p: { up: 1, l: 1.2 }, r: 0.2 });
  }
  if (h.kind === 'lockers') {
    const c = all.pick([0x4d7f92, 0x4d7f92, 0xb0683c, 0x6f8a5f, 0xa8a898]), two = all.chance(0.25) ? 1 : 0; for (let i = 0; i < 10; i++) for (const s of [3, 1]) { if (few(0.02)) continue; o.push({ t: 'lockers', u: s === 3 ? w : 4 - w, v: 1.5 + i, yaw: s === 3 ? 90 : 270, p: { lo, c, two, open: few(0.03) ? q.int(4) : -1 }, r: 0.4, ru: 0.02, wall: s, solid: true, off: true }); }
    if (few(0.12)) o.push({ t: q.pick(['wetfloor', 'bin', 'schooldesk', 'cart']), u: 2, v: q.range(2, 10), yaw: q.int(360), p: {}, r: 0.4, solid: true, off: true });
  }
  if (h.kind === 'gym') { // the lines of four games, and none of them can be played
    const L = (u: number, v: number, l: number, yaw: number, c: number, wd = 0.05): void => { o.push({ t: 'bayline', u, v, yaw, p: { l: l * CELL, c, w: wd }, r: yaw ? 0.1 : l / 2 - 0.1, ru: yaw ? l / 2 - 0.1 : 0.1 }); }, red = 0xc23a2a, blue = 0x3f6fb0;
    for (const u of [1, 11]) for (const v of [3, 6, 9]) L(u, v, 3, 0, 0xffffff); for (const v of [1, 11]) for (const u of [2.5, 6, 9.5]) L(u, v, 3.5, 90, 0xffffff); L(6, 6, 9.9, 90, red); for (const u of [3, 9]) L(u, 6, 6.6, 0, blue); o.push({ t: 'floorring', u: 6, v: 6, yaw: 0, p: { r: 1.8, c: 0xffffff }, r: 1.6 });
    if (!few(0.04)) for (const s of [0, 1]) o.push({ t: 'hoopstand', u: 6, v: s ? 10.6 : 1.4, yaw: s ? 0 : 180, p: { h: few(0.08) ? q.pick([1.4, 4.4]) : 3.05 }, r: 0.4, ru: 0.6, solid: true, off: true });
    const mat: Item | null = few(0.4) ? { t: few(0.6) ? 'gymmat' : 'gymbox', u: q.range(2.5, 9.5), v: q.range(3.4, 8.6), yaw: q.int(4) * 90, p: { n: q.irange(1, 5) }, r: 0.8, solid: true, off: true } : null; if (mat) o.push(mat);
    if (few(0.6)) for (let i = 0; i < 5; i++) { const u = q.range(2.2, 9.8), v = q.range(2.8, 9.2); if (mat && Math.hypot(u - mat.u, v - mat.v) < 1.7) continue; o.push({ t: 'basketball', u, v, yaw: 0, p: { a: q.irange(0, 80), b: q.irange(0, 359) }, r: 0.2, off: true }); break; } // the last one who was here has let go of it
  }
  if (h.kind === 'stacks' && !few(0.02)) for (const s of [0, 1]) for (let i = 0; i < 5; i++) o.push({ t: 'shelf', u: 1.1 + i * 0.95, v: 1.5, yaw: s ? 180 : 0, p: { lo, w: 1.12, h: 1.9, c: 0xffe6c0, fill: few(0.9) ? (all.chance(0.7) ? 2 : 0) : q.int(3) }, r: 0.3, ru: 0.45, solid: true, off: true });
  if (h.kind === 'cubicles') for (let i = 0; i < 4; i++) for (const s of [0, 1]) {
    const u = 2 + i * 2, yaw = s ? 180 : 0, e = s ? 1 : -1, at = (t: string, side: number, out: number, y: number, p: PropParams = {}, turn = 0, solid = false): void => { o.push({ t, u: u - e * (side / CELL), v: 3 + e * (w + out / CELL), yaw: (yaw + turn + 360) % 360, y, p: { lo, ...p }, solid, r: 0.4 }); };
    if (few(0.02)) continue; at('desk', 0, 0, 0, { w: 1.9 }, 0, true); if (few(0.95)) at('monitor', few(0.1) ? 0.4 : -0.15, 0.3, 0.745, { k: few(0.07) ? (few(0.4) ? 3 : 2) : 0 }); if (few(0.9)) at('keyboard', -0.1, 0.55, 0.745); if (few(0.94)) at('swivel', q.range(-0.15, 0.15), q.range(0.95, 1.2), 0, {}, 180 + (few(0.15) ? q.irange(-160, 160) : q.irange(-14, 14)));
    if (few(0.12)) at('mug', 0.5, 0.45, 0.745, { c: q.pick([0xd8d2c0, 0x7a2f28, 0x2f4a5c]) }); if (few(0.1)) at('phone', 0.62, 0.3, 0.745); if (few(0.05)) at('boxes', -0.75, 1.6, 0, { n: q.irange(1, 3) }); if (few(0.012)) at('cake', 0.35, 0.4, 0.745, { n: 3 }); if (few(0.02)) at('balloon', 0.9, 1.4, 0, { up: 1, l: 1.2 });
  }
  if (h.kind === 'desks') { if (!few(0.015)) { o.push({ t: 'desk', u: 1.5, v: 1.0, yaw: 180, p: { lo, w: 1.3 }, r: 0.5, solid: true }); if (few(0.97)) o.push({ t: 'monitor', u: 1.5, v: 1.0 + 0.3 / CELL, yaw: 180, y: 0.745, p: { lo, k: few(0.9) ? 0 : few(0.4) ? 3 : 2 }, r: 0.4 }); o.push({ t: 'keyboard', u: 1.5, v: 1.0 + 0.55 / CELL, yaw: 180, y: 0.745, p: { lo }, r: 0.4 }); } if (few(0.97)) o.push({ t: 'swivel', u: 1.5, v: 1.0 + 1.02 / CELL, yaw: few(0.03) ? 180 : q.irange(-5, 5), p: { lo }, r: 0.4 }); }
  if (h.kind === 'banquet') { o.push({ t: 'roundtable', u: 2, v: 2, yaw: 0, p: { lo, r: 0.75 }, r: 1, solid: true }); const n = 6, out = few(0.05); for (let i = 0; i < n; i++) { if (few(0.03)) continue; const a = (i / n) * 360, k = (a * Math.PI) / 180, R = 1.05 / CELL; o.push({ t: 'chair', u: 2 + Math.sin(k) * R, v: 2 - Math.cos(k) * R, yaw: (a + (out ? 0 : 180)) % 360, p: { lo, c: 0x7c1f24 }, r: 0.3 }); o.push({ t: 'plate', u: 2 + Math.sin(k) * 0.42, v: 2 - Math.cos(k) * 0.42, yaw: a, y: 0.745, p: { lo }, r: 0.3 }); } if (few(0.5)) o.push({ t: 'candle', u: 2, v: 2, yaw: 0, y: 0.745, p: { on: few(0.3) ? 1 : 0 }, r: 0.3 }); }
  if (h.kind === 'store') { if (few(0.62)) { o.push({ t: 'pallet', u: 2, v: 2, yaw: few(0.9) ? 0 : 90, p: { lo }, r: 0.6, solid: true }); if (few(0.55)) o.push({ t: 'boxes', u: 1.8, v: 2, yaw: 0, y: 0.15, p: { n: q.irange(3, 6) }, r: 0.6 }); else if (few(0.3)) o.push({ t: 'barrel', u: 2, v: 2, yaw: 0, y: 0.15, r: 0.6 }); } }
  if (h.kind === 'ward' && !few(0.02)) { o.push({ t: 'gurney', u: 1, v: 1.05, yaw: 180, p: { lo, sheet: few(0.05) ? 1 : 0 }, r: 0.8, solid: true }); if (few(0.14)) o.push({ t: 'ivstand', u: 1.8, v: 0.5, yaw: 0, p: { lo }, r: 0.3 }); if (few(0.06)) o.push({ t: 'balloon', u: 0.4, v: 0.4, yaw: 0, p: { up: 1, l: 1.2 }, r: 0.3 }); }
  if (h.kind === 'seats' && !few(0.02)) o.push({ t: 'wchairs', u: 1.5, v: 1, yaw: few(0.02) ? 0 : 180, p: { lo, n: 4, miss: few(0.05) ? q.int(4) : -1 }, r: 0.5, solid: true });
  if (h.kind === 'dorm') { const c = q.pick([0x7d3b34, 0x7d3b34, 0x4a5f73]); o.push({ t: 'bed', u: 2, v: 1.0, yaw: 180, p: { lo, w: 1.0, c }, r: 0.8, solid: true }); o.push({ t: 'dresser', u: 2.85, v: 1.0, yaw: 180, p: { lo, k: 1, w: 0.42, h: 0.5, d: 0.36 }, r: 0.4 }); if (few(0.4)) o.push({ t: 'lamp', u: 2.85, v: 1.17, yaw: 180, y: 0.5, p: { h: 0.38, on: few(0.4) ? 1 : 0, i: 4 }, r: 0.4 }); }
  if (h.kind === 'lawn') { // the same thing in the middle of every piece. Now and then somebody has taken it away
    const what = all.weighted([['swings', 4], ['sunbed', 2.4], ['tree', 3], ['lolly', 2.4], ['trampoline', 2], ['bench', 2], ['washing', 2], ['kennel', 1.4]] as const), m = h.px / 2; if (few(0.02)) return o;
    if (h.dark && odd) { o.push({ t: 'lamppost', u: m, v: m, yaw: all.int(4) * 90, p: { h: 3.6, arm: 0.7, on: 1, i: few(0.06) ? 24 : 260 }, r: 0.4, solid: true, off: true }); return o; }
    if (what === 'sunbed') { for (const e of [-1, 1]) o.push({ t: 'sunbed', u: m + e * 0.75, v: m, yaw: 180, p: { up: few(0.1) ? 0 : 38 }, r: 0.8, ru: 0.4, solid: true, off: true }); o.push({ t: 'parasol', u: m, v: m + 0.5, yaw: 0, p: { h: 2.25, c2: all.pick([0x3f8f97, 0xc8473a, 0xd9a02f]) }, r: 0.5, solid: true, off: true }); }
    else o.push({ t: what, u: m, v: m, yaw: what === 'kennel' ? all.int(4) * 90 : 0, p: what === 'lolly' || what === 'tree' ? { h: what === 'tree' ? 3 : 3.4 } : what === 'bench' ? { l: 1.9 } : what === 'washing' ? { k: few(0.15) ? 1 : 0 } : what === 'kennel' ? { l: few(0.1) ? 0 : 1.7 } : {}, r: 0.9, ru: what === 'bench' ? 0.9 : 1.3, solid: true, off: true });
    if (few(0.02)) o.push({ t: 'ball', u: m + q.range(-2, 2), v: m + q.range(1.3, 2), yaw: 0, p: { c: q.pick([0xc23a2c, 0x3f6fa8, 0xd9a02f]) }, r: 0.2, off: true });
  }
  if (h.kind === 'plots' && h.dark && q.chance(0.7)) o.push({ t: 'lamppost', u: 5.4, v: 0.6, yaw: 225, p: { h: 2.3, arm: 0.3, on: 1, i: 95, lc: q.chance(0.8) ? 3 : 7 }, r: 0.3, solid: true, off: true });
  if (h.kind === 'plots' && !few(0.12)) { // whoever lives here has put something out
    const k = q.weighted([['paddling', 3], ['washing', 3], ['kennel', 2], ['trampoline', 2], ['grill', 2], ['lolly', 3], ['gnome', 2.4], ['sunbed', 2], ['swings', 1.4], ['slide', 1.4], ['wheelie', 1]] as const), yaw = q.int(4) * 90, wide = k === 'washing' || k === 'trampoline' || k === 'swings' || k === 'paddling';
    if (k === 'gnome') for (let i = 0, n = few(0.12) ? 9 : 1; i < n; i++) o.push({ t: 'gnome', u: n > 1 ? 2 + (i % 3) : 1, v: n > 1 ? 2 + ((i / 3) | 0) : 1, yaw: n > 1 ? 180 : 135, p: { hats: few(0.1) ? q.irange(2, 5) : 1, c: q.pick([0x3f6b8f, 0x4d7a4c, 0x8a4a3a]) }, r: 0.3, solid: true, off: true });
    else o.push({ t: k, u: wide || few(0.5) ? 3 : q.pick([1.5, 4.5]), v: wide ? 3 : q.pick([1.5, 4.5]), yaw: wide ? (yaw % 180) : yaw, p: k === 'kennel' ? { l: few(0.2) ? 0 : 1.4 } : k === 'grill' ? { up: few(0.2) ? 1 : 0 } : k === 'lolly' ? { h: 3 } : k === 'trampoline' ? { d: 2.6 } : {}, r: wide ? 1.3 : 0.9, solid: true, off: true });
    if (few(0.1)) o.push({ t: 'ball', u: q.range(0.8, 5.2), v: 5.2, yaw: 0, p: {}, r: 0.15, off: true });
  }
  if (h.kind === 'square') {
    const trees = all.chance(0.6), arms = all.int(4) * 90; if (!few(0.02)) o.push(odd ? { t: 'lamppost', u: 3, v: 3, yaw: arms, p: { h: 4.2, arm: 0.9, on: h.dark ? 1 : 0, i: 330 }, r: 0.3, solid: true, off: true } : trees ? { t: 'lolly', u: 3, v: 3, yaw: 0, p: { h: 3.6, tub: 1 }, r: 0.6, solid: true, off: true } : { t: 'planter', u: 3, v: 3, yaw: 0, p: { m: M.kerb, n: 20 }, r: 1.2, solid: true, off: true });
    if (!odd && trees) for (const s of [-1, 1]) if (!few(0.05)) o.push({ t: 'bench', u: 3 + s, v: 3, yaw: s > 0 ? 270 : 90, p: { l: 1.7 }, r: 0.8, ru: 0.3, solid: true, off: true }); if (few(0.015)) o.push({ t: q.pick(['cart', 'balloon', 'chair', 'ball']), u: 1, v: 1, yaw: q.int(360), p: { up: 1, l: 1.3 }, r: 0.4, off: true });
  }
  if (h.kind === 'street') { // the pattern is as long as a plot and as wide as two rows of them, back to back
    const what = all.weighted([['', 2], ['paddling', 2], ['washing', 3], ['swings', 1.6]] as const), bins = all.chance(0.7), cars = all.weighted([[0, 3], [0.5, 1], [0.95, 2]] as const), hood = all.chance(0.6), paint = all.pick([0x7d8c8f, 0xb7ab8c, 0x8a3b32, 0x4b5a48]);
    if (h.dark && !mod(U, 4)) o.push({ t: 'moonlamp', u: 4.5, v: 4.5, yaw: 0, y: 0, top: true, p: {}, r: 1, wet: true });
    for (const u of [2.25, 6.75]) o.push({ t: 'bayline', u, v: 0, yaw: 90, p: { l: 2.4, w: 0.12 }, r: 0.1, ru: 0.9 });
    for (const s of [0, 1]) { // side 1 sees all of it the other way round
      const at = (t: string, a: number, b: number, yaw: number, p: PropParams, e: Partial<Item> = {}): void => { o.push({ t, u: s ? 6 - a : a, v: s ? 36 - b : b, yaw: (yaw + s * 180) % 360, p, ...e }); };
      if (!few(0.03)) at('lolly', 4.5, 6.4, 0, {}, { r: 0.5, solid: true, off: true }); if (!few(0.03)) at('mailbox', 2.3, 5.25, 0, { flag: few(0.05) ? 1 : 0 }, { r: 0.2, solid: true, off: true });
      if (odd === s) at('lamppost', 5.4, 3.3, 0, { h: 5.2, arm: 1.3, on: h.dark ? 1 : 0, i: few(0.05) ? 40 : 620 }, { r: 0.2, solid: true, off: true }); if (bins && !few(0.06)) at('wheelie', 5.5, 7.45, 0, { open: few(0.05) ? 70 : 0 }, { r: 0.35, solid: true, off: true });
      if (few(cars)) at(hood ? 'shroud' : 'car', 7, 9.4, 0, hood ? { c: 0xa9aba6 } : { on: 0, n: 4, c: paint }, { r: 1.7, ru: 0.7, solid: true, off: true });
      if (what && !few(0.05)) at(what, 3, 15.6, what === 'swings' ? 0 : 0, what === 'washing' ? { k: few(0.2) ? 1 : 0 } : {}, { r: 0.9, ru: 1.4, solid: true, off: true });
      if (!few(0.05)) for (const b of [14.25, 16.75]) at('boards', 8.5, b, 90, { l: 3 }, { r: 1.2, ru: 0.05, solid: true, off: true });
      if (!s) for (const a of [1.5, 4.5, 7.5]) if (!few(0.05) && !(a === 4.5 && mod(U, 4) === (h.seed & 3))) at('boards', a, 18, 0, { l: 3.6 }, { r: 0.05, ru: 1.45, solid: true, off: true }); // one garden in four has no fence at the back: there would be no way over to the next street
    }
  }
  return o;
}

/** what stands in the rain in this hall */
export const rained = (h: Pick<Hall, 'seed'>): 'brollies' | 'chair' | 'chairs' | 'beds' | 'washing' | 'plants' | 'stop' | 'home' => new RNG(hashInts(h.seed, 3737)).weighted([['brollies', 3], ['chair', 1.6], ['chairs', 1.2], ['beds', 1.6], ['washing', 1.6], ['plants', 1.4], ['stop', 1.5], ['home', 2]] as const);
/** and what they had to go by */
const SAID: Record<string, string> = {
  rain: 'RAIN|WATER, IN PIECES.|IT COMES FROM ABOVE.|THEY LOOK UP AND SAY|THAT IT WILL STOP.', brollies: 'UMBRELLA|A SMALL ROOF.|THEY HOLD IT|OVER THEMSELVES|AND GO SOMEWHERE.', beds: 'WATER BED|THEY SLEEP ON WATER.|IT KEEPS MOVING.', washing: 'WASHING|IT IS MADE WET|AND THEN IT HANGS|OUTSIDE UNTIL|THE RAIN STOPS.',
  plants: 'GARDEN|IT NEEDS WATER|EVERY DAY.|NOT TOO MUCH.', stop: 'BUS STOP|THEY STAND IN IT|UNTIL IT HAS|STOPPED RAINING.', home: 'HOME|WHERE THEY ARE|WHEN IT RAINS.', chairs: 'WATER THE CHAIRS|TWICE A WEEK.',
};
/** what a hall is called on the list of what there is to find */
export const callHall = (h: Pick<Hall, 'kind' | 'water'>): string => (h.kind === 'bath' ? h.water : h.kind);
/** one of the plans for this area. want: what they have never seen; it is tried a few times whether it comes out as one of those */
function choose(P: readonly (readonly [Plan, number])[], r: RNG, want: string[] = [], only?: (h: Idea) => boolean): { plan: Plan; made: Idea } | null {
  for (let i = want.length ? (want.length < 3 ? 60 : 5) : 0, n = 0; n < 200; n++) { const plan = r.weighted(P), made = plan.make(r); if (only && !only(made)) continue; if (i-- <= 0 || want.includes(callHall(made))) return { plan, made }; } return null;
}
/** take a large rectangle out of what is still free. Everything else in the place is laid around it */
/** only: which of them will do, where: and at which places (its corner and its size) */
export function openHall(g: Gen, biome: number, want?: string[], only?: (h: Idea) => boolean, where?: (x: number, z: number, w: number, h: number) => boolean): Room | null {
  const P = PLANS[biome], idea0 = P && choose(P, g.r, want, only); if (!idea0) return null; const r = g.r, { plan, made } = idea0, W = g.W, H = g.H, S = new Int32Array((W + 1) * (H + 1));
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) S[(z + 1) * (W + 1) + x + 1] = S[z * (W + 1) + x + 1] + S[(z + 1) * (W + 1) + x] - S[z * (W + 1) + x] + (g.free(x, z) ? 0 : 1);
  const taken = (x: number, z: number, w: number, h: number): number => S[(z + h) * (W + 1) + x + w] - S[z * (W + 1) + x + w] - S[(z + h) * (W + 1) + x] + S[z * (W + 1) + x];
  const { ceil, fm, wm, cm, ...idea } = made, seed = r.int(1 << 30), w0 = r.irange(...plan.w), h0 = r.irange(...plan.h), flip = r.chance(0.5), fit = (v: number, p: number): number => Math.round(v / p) * p; // whole bays only
  const found = (x: number, z: number, w: number, h: number, f: boolean, L: Iso): Room => {
    const R = g.room('hall', biome, { ceil, ...(cm ? { cm } : {}) }); if (fm) R.fm = fm; if (wm) R.wm = wm; R.style = 'hall'; R.hall = { ...suit(idea, R.wm), seed, L }; soak(R, seed, want); nod(R, seed, want);
    const l = plan.lamp, tall = Math.max(1, R.ceil / 270), px = f ? l.pz : l.px, pz = f ? l.px : l.pz, /* SKY is not known yet when the table is made */ glow = l.type === 'skyglow' && !(l.int[1] < 0.2); R.light = { px, pz, ox: x + (px >> 1), oz: z + (pz >> 1), type: idea.roof ? 'none' : l.type, rot: f ? 90 : 0, int: glow ? SKY : r.range(...l.int) * Math.pow(tall, 1.1), col: glow ? 8 : BIOMES[biome].light.col } as LightPattern;
    if (idea.kind === 'beach') { const a = f ? L.tx - x - w : z - L.tz; R.hall!.shore = [f ? h : w, a, a + (f ? w : h)]; } g.fillRect(R, [x, z, x + w - 1, z + h - 1]); if (idea.kind === 'platform') { const inv = isoInv(L); for (const c of R.cells) if (bed(idea, isoCX(inv, g.X(c), g.Z(c)))) g.s.floorH[c] = R.floor - PIT; } if (idea.kind === 'beach') { const inv = isoInv(L); for (const c of R.cells) if (mod(isoCZ(inv, g.X(c), g.Z(c)), 36) > 11) g.s.floorH[c] = R.floor - 60; } return R; // nobody puts a door where there is no floor
  };
  if (plan.cut) {
    for (const [u0, v0, u1, v1] of plan.cut.slice(r.int(3))) for (const f of [flip, !flip]) {
      const w = f ? v1 - v0 : u1 - u0, h = f ? u1 - u0 : v1 - v0, at: [number, number][] = []; for (let z = 2; z + h <= H - 2; z++) for (let x = 2; x + w <= W - 2; x++) if (!taken(x, z, w, h) && (!where || where(x, z, w, h))) at.push([x, z]);
      if (at.length) { const [x, z] = r.pick(at); return found(x, z, w, h, f, f ? { k: 1, tx: x + v1, tz: z - u0 } : { k: 0, tx: x - u0, tz: z - v0 }); }
    }
    return null;
  }
  for (const k of [1, 0.88, 0.76, 0.64, 0.52]) for (const f of [flip, !flip]) {
    const w = fit((f ? h0 : w0) * k, f ? idea.pz : idea.px), h = fit((f ? w0 : h0) * k, f ? idea.px : idea.pz); if (Math.min(w, h) < 9) continue; const at: [number, number][] = [];
    for (let z = 2; z + h <= H - 2; z++) for (let x = 2; x + w <= W - 2; x++) if (!taken(x, z, w, h) && (!where || where(x, z, w, h))) at.push([x, z]); if (!at.length) continue;
    const [x, z] = r.pick(at); return found(x, z, w, h, f, f ? { k: 1, tx: x + w, tz: z } : { k: 0, tx: x, tz: z });
  }
  return null;
}

/** can there be a hall without an end in this area? */
export const endless = (biome: number): boolean => !!PLANS[biome];
/** how the sand goes down into the water (cm), from the twelfth row of the pattern on. On the other side it comes up again in the same way */
const SAND = [0, -5, -10, -18, -28, -40, -54, -70, -90];
/** how high it is on both sides of a row, first on the one towards the rows before it */
const dune = (v: number): [number, number] => { const q = mod(v, 36), a = (i: number): number => SAND[Math.max(0, Math.min(8, i <= 24 ? i - 12 : 36 - i))]; return [a(q), a(q + 1)]; };
/** whoever has built this has been in all the rooms around here, see 'sandplan' */
function relief(g: Gen): void {
  const s = g.s, at = (x: number, z: number): number => (g.torus ? g.c(mod(x, g.W), mod(z, g.H)) : x < 0 || z < 0 || x >= g.W || z >= g.H ? -1 : g.c(x, z)), shut = (x: number, z: number, d: number): number => { const c = at(x, z), e = at(x + DX[d], z + DZ[d]), a = c >= 0 && s.open[c], b = e >= 0 && s.open[e]; return a && b ? (onFoot(getEdge(s, g.X(c), g.Z(c), d)) ? 0 : 1) : a || b ? 1 : 0; };
  for (const p of s.props) if (p.type === 'sandplan' && !p.p.m) {
    const n = p.p.n as number, X = Math.floor(p.x / CELL), Z = Math.floor(p.z / CELL), most = Math.floor(n * 0.36), all = new Map<number, number>(), bit = (x: number, z: number, d: number): number => { const k = ((z + 400) * 1000 + x + 400) * 2 + (d ? 1 : 0); let v = all.get(k); if (v === undefined) all.set(k, (v = shut(x, z, d))); return v; };
    let x0 = X - (n >> 1), z0 = Z - (n >> 1), best = -1; // the piece of it with the most rooms, as long as they are on it themselves
    for (let v = -most; v <= most; v += 3) for (let u = -most; u <= most; u += 3) { let k = -0.02 * (u * u + v * v); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) k += bit(X + u - (n >> 1) + i, Z + v - (n >> 1) + j, 0) + bit(X + u - (n >> 1) + i, Z + v - (n >> 1) + j, 3); if (k > best) { best = k; x0 = X + u - (n >> 1); z0 = Z + v - (n >> 1); } }
    const bits: number[] = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) bits.push(bit(x0 + i, z0 + j, 0), bit(x0 + i, z0 + j, 3));
    let m = ''; for (let q = 0; q < bits.length; q += 4) m += (bits[q] | (bits[q + 1] << 1) | (bits[q + 2] << 2) | (bits[q + 3] << 3)).toString(16); p.yaw = 0; p.p = { ...p.p, m, x: Math.round((p.x / CELL - x0) * 10) / 10, z: Math.round((p.z / CELL - z0) * 10) / 10 }; p.id = propHash(p.type, p.seed, p.p);
  }
}
function beach(g: Gen, R: Room, h: Hall, V: (c: number) => number): void {
  g.after.push(() => relief(g));
  const s = g.s, up = h.L.k & 3, out = (up + 2) & 3, own = new Set(R.cells), low = (c: number): number => Math.min(...dune(V(c))), pier = new Set<number>();
  // a door out there needs something one can step out onto, and a way from there to where it is dry
  const by = (c: number, d: number): number => { let x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (g.torus) { x = mod(x, g.W); z = mod(z, g.H); } else if (x < 0 || z < 0 || x >= g.W || z >= g.H) return -1; const n = g.c(x, z); return own.has(n) && !s.frozen[n] ? n : -1; };
  for (const c0 of R.clear ?? []) {
    if (!own.has(c0) || s.frozen[c0] || pier.has(c0) || low(c0) >= -5) continue; const from = new Map([[c0, -1]]), q = [c0]; let end = -1;
    for (let i = 0; i < q.length && end < 0; i++) for (const d of [up, (up + 1) & 3, (up + 3) & 3, out]) { const n = by(q[i], d); if (n < 0 || from.has(n)) continue; from.set(n, q[i]); q.push(n); if (low(n) >= -5 || pier.has(n)) { end = n; break; } }
    for (let c = end < 0 ? c0 : from.get(end)!; c >= 0; c = from.get(c)!) pier.add(c);
  }
  for (const c of R.cells) {
    if (s.frozen[c]) continue; const v = mod(V(c), h.pz), [a, b] = dune(v), lo = Math.min(a, b), j = v >= 24 ? 38 - v : v < 3 ? 2 - v : v - 9;
    if (j >= 0) s.wave[c] = 1 + j * 4 + (v >= 24 || v < 3 ? up : out);
    if (pier.has(c)) { s.floorH[c] = R.floor; s.fMat[c] = M.pier; continue; }
    s.floorH[c] = R.floor + lo; s.tilt[c] = a === b ? 0 : slope(a > b ? up : out, Math.abs(a - b)); s.fMat[c] = h.bed; if (lo < WATER) s.wet[c] = 255;
  }
}
/** the room for a hall that goes on for ever, see field.ts. Its pattern has to come round again after n cells. like: a room it is to be the rest of */
export function fieldHall(g: Gen, biome: number, n: number, like?: Partial<Room>, want?: string[]): Room {
  const r = g.r, round = (h: Pick<Hall, 'kind' | 'px' | 'pz'>): boolean => !(n % h.px || n % h.pz || (h.kind === 'baffles' && (n / h.px) & 1)), dry = !!like && like.biome !== undefined && !like.hall;
  for (let i = 0; ; i++) {
    const plan = r.weighted(PLANS[biome]!), { ceil, fm, wm, cm, ...idea } = plan.make(r); if (!round(idea) || (want?.length && i < 40 && !want.includes(callHall(idea))) || (dry && idea.water && i < 60) || (like && ((idea.roof === 'vault' && like.ceil! < idea.sag + 300) || (idea.arch && like.ceil! < 560)))) continue;
    const R = g.room('hall', biome, { ceil, ...(cm ? { cm } : {}), ...like }), l = plan.lamp, glow = isDay(R.cm), tall = Math.max(1, R.ceil / 270); if (!like) { if (fm) R.fm = fm; if (wm) R.wm = wm; } R.style = 'hall';
    if (!R.hall || !round(R.hall)) R.hall = { ...suit(idea, R.wm), seed: r.int(1 << 30), L: { k: 0, tx: 0, tz: 0 } }, R.foreign = !!like, like || soak(R, R.hall.seed, want), like || nod(R, R.hall.seed, want); else R.hall = { ...R.hall };
    if (R.hall.water === 'sea') R.hall.water = 'flood'; if (R.hall.water) R.hall.rim = 0;
    if (!R.light || n % R.light.px || n % R.light.pz) R.light = { px: l.px, pz: l.pz, ox: l.px >> 1, oz: l.pz >> 1, type: R.hall.roof ? 'none' : glow ? 'skyglow' : R.light && R.light.type !== 'none' ? R.light.type : l.type, rot: 0, int: glow ? SKY : R.light?.int ?? r.range(...l.int) * Math.pow(tall, 1.1), col: glow ? 8 : R.light?.col ?? BIOMES[biome].light.col } as LightPattern; return R;
  }
}

/**
 * The floor of a hall, as somebody walks over it. A hall without an end is looked at together with the eight blocks around it, side by
 * side: it is no use that one can get everywhere in one of them, if one cannot get from there to the next. A cell of the block i is i * n + cell
 */
class Ground {
  readonly n: number; /** the first cell of the block in the middle */ readonly mid: number; private k: number; private part: Int32Array;
  constructor(private g: Gen, private h: Hall, private own: Set<number>) { this.n = g.W * g.H; this.k = g.torus ? 3 : 1; this.mid = g.torus ? 4 * this.n : 0; this.part = new Int32Array(this.n * this.k * this.k); }
  /** the cell next to this one, or -1 if there is something in between */
  next(a: number, d: number): number {
    const { g, k, n } = this, c = a % n, q = (a - c) / n, x = g.X(c) + DX[d], z = g.Z(c) + DZ[d], out = x < 0 || z < 0 || x >= g.W || z >= g.H; let i = q % k, j = (q - i) / k;
    if (out) { if (k === 1 || wallAt(this.h, g.X(c), g.Z(c), d) !== E_OPEN) return -1; i += DX[d]; j += DZ[d]; if (i < 0 || j < 0 || i >= k || j >= k) return -1; } else if (getEdge(g.s, g.X(c), g.Z(c), d) !== E_OPEN) return -1;
    const m = mod(z, g.H) * g.W + mod(x, g.W); return this.own.has(m) ? (j * k + i) * n + m : -1;
  }
  /** which part of it does this one belong to? */
  of(a: number): number { return this.part[a]; }
  /** sort it into parts one can walk around in. go: is there a way from a to b, which lies next to it in direction d? True if it is all one */
  split(go: (a: number, d: number, b: number) => boolean): boolean {
    const P = this.part.fill(-1); let n = 0; for (let q = 0; q < P.length; q += this.n) for (const c of this.own) { if (P[q + c] >= 0) continue; const l = [q + c]; P[q + c] = n; while (l.length) { const a = l.pop()!; for (let d = 0; d < 4; d++) { const b = this.next(a, d); if (b >= 0 && P[b] < 0 && go(a, d, b)) { P[b] = n; l.push(b); } } } n++; }
    const [c0] = this.own, one = P[this.mid + c0]; for (const c of this.own) if (P[this.mid + c] !== one) return false; return this.k === 1 || [1, 3, 5, 7].every((q) => P[q * this.n + c0] === one);
  }
  /** the largest part */
  main(): number { const N = new Map<number, number>(); let best = -1; for (const c of this.own) { const p = this.part[this.mid + c], m = (N.get(p) ?? 0) + 1; N.set(p, m); if (best < 0 || m > N.get(best)!) best = p; } return best; }
}

/** the inside of a hall, or of what has been added to a part of one */
export function layHall(g: Gen, R: Room): void {
  const h = R.hall!, s = g.s, inv = isoInv(h.L), own = new Set(R.cells), U = (c: number): number => isoCX(inv, g.X(c), g.Z(c)), V = (c: number): number => isoCZ(inv, g.X(c), g.Z(c));
  if (h.kind === 'beach') beach(g, R, h, V); else if (h.water && h.water !== 'canal') { basins(g, R, h, own, U, V); stairways(g, R, h, own); }
  if (h.kind === 'street') street(g, R, h, own, U, V); if (h.kind === 'runway') for (const c of R.cells) if (!s.frozen[c]) s.fMat[c] = mod(U(c), h.px) < 12 ? M.roadWet : M.lawn;
  if (h.kind === 'rows') rows(g, R, h.L, h.seed); if (h.kind === 'takes') takes(g, R, h, own, U, V); if (h.kind === 'platform') { tracks(g, R, h, own, U, V); if (h.water) for (const c of R.cells) if (!s.frozen[c] && s.floorH[c] < R.floor) s.wet[c] = 255; } if (h.kind === 'screen') for (const c of R.cells) if (!s.frozen[c] && !V(c)) s.wMat[c] = h.px > 16 ? M.cineRed : M.cineGold; // curtains. They have been opened
  const o = DX.map((x, d) => x + DZ[d] * g.W); let low = false;
  for (const c of R.cells) { if (s.frozen[c]) continue; for (const e of [0, 3]) { const k = edgeOf(h, U(c), V(c), e), d = (e + h.L.k) & 3, n = c + o[d]; if (k === E_OPEN || !own.has(n) || s.frozen[n] || getEdge(s, g.X(c), g.Z(c), d) !== E_OPEN || R.clear?.has(c) || R.clear?.has(n)) continue; setEdge(s, g.X(c), g.Z(c), d, k); if (k === E_HALF) low = true; } }
  if (low) for (let again = true; again; ) { // a cubicle whose way in has ended up against a wall
    again = false; const st = [R.cells[0]], seen = new Set(st); while (st.length) { const c = st.pop()!; for (let d = 0; d < 4; d++) if (own.has(c + o[d]) && !seen.has(c + o[d]) && onFoot(getEdge(s, g.X(c), g.Z(c), d))) { seen.add(c + o[d]); st.push(c + o[d]); } }
    for (const c of R.cells) { if (seen.has(c) || s.frozen[c] || again) continue; for (let d = 0; d < 4 && !again; d++) if (seen.has(c + o[d]) && !s.frozen[c + o[d]] && getEdge(s, g.X(c), g.Z(c), d) === E_HALF) { setEdge(s, g.X(c), g.Z(c), d, E_OPEN); again = true; } }
  }
  if (h.roof) roof(g, R, h, own, U, V); if (h.arch) arches(g, R, h, own, U, V);
  if (h.sunk) { let n = 0; for (let i = 0; i < (g.torus ? 3 : 1); i++) if (sink(g, R, h)) n++; if (!n) h.sunk = 0; }
  if (!h.col) return;
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const c of R.cells) { const u = U(c), v = V(c); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  for (let v = Math.ceil(v0 / h.pz) * h.pz; v <= v1; v += h.pz) for (let u = Math.ceil(u0 / h.px) * h.px; u <= u1; u += h.px) {
    const x = isoPX(h.L, u, v), z = isoPZ(h.L, u, v); if (g.torus && (x <= 0 || z <= 0 || x >= g.W || z >= g.H)) continue; // see repeat() in field.ts
    const at = [g.c(x - 1, z - 1), g.c(x, z - 1), g.c(x - 1, z), g.c(x, z)]; if (at.some((c) => !own.has(c) || s.frozen[c] || R.clear?.has(c))) continue;
    const lo = Math.min(...at.map((c) => s.floorH[c])), split = at.some((c) => s.floorH[c] !== lo), hi = (split ? Math.max : Math.min)(...at.map((c) => s.ceilH[c])); if (split && at.some((c) => s.tilt[c])) continue;
    if ([0, 1, 2, 3].some((d) => { const a = [[at[0], 1], [at[1], 2], [at[3], 3], [at[2], 0]][d], k = getEdge(s, g.X(a[0]), g.Z(a[0]), a[1]); return k !== E_OPEN && !(split && k === E_LOWHALF); })) continue;
    addProp(s, h.col, x * CELL, lo / 100, z * CELL, 0, column(h, R, lo, hi));
  }
}
/**
 * A part of the hall lies lower than the rest. Whoever walks around it looks down into it over a low wall, and somewhere there is a
 * way down. It is a room of its own, and so are the stairs; the pattern does not know about them and goes on as before.
 */
function sink(g: Gen, R: Room, h: Hall): boolean {
  const s = g.s, r = g.r, W = g.W, deep = h.sunk!, [steps, rise] = h.ramp ? [0, 20] : [4, 60], n = deep / rise, ring = 2, unit = (p: number): number => (p % 3 === 0 ? 3 : p % 2 === 0 ? 2 : p), inv = isoInv(h.L), odd = h.L.k & 1, own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * W);
  // its edges lie on the lattice, or halfway
  const lx = (x: number): boolean => mod(odd ? isoPZ(inv, x, 0) : isoPX(inv, x, 0), unit(odd ? h.pz : h.px)) === 0, lz = (z: number): boolean => mod(odd ? isoPX(inv, 0, z) : isoPZ(inv, 0, z), unit(odd ? h.px : h.pz)) === 0;
  const P = new Int32Array((W + 1) * (g.H + 1)); for (let z = 0; z < g.H; z++) for (let x = 0; x < W; x++) { const c = g.c(x, z); P[(z + 1) * (W + 1) + x + 1] = P[z * (W + 1) + x + 1] + P[(z + 1) * (W + 1) + x] - P[z * (W + 1) + x] + (own.has(c) && !s.frozen[c] && !R.clear?.has(c) && !s.tilt[c] && s.floorH[c] === R.floor ? 0 : 1); }
  const bad = (x0: number, z0: number, x1: number, z1: number): boolean => x0 < 0 || z0 < 0 || x1 > W || z1 > g.H || P[z1 * (W + 1) + x1] - P[z0 * (W + 1) + x1] - P[z1 * (W + 1) + x0] + P[z0 * (W + 1) + x0] > 0;
  const [bx, bz, ex, ez] = g.bounds(R), xs: number[] = [], zs: number[] = []; for (let x = bx + ring; x <= ex + 1 - ring; x++) if (lx(x)) xs.push(x); for (let z = bz + ring; z <= ez + 1 - ring; z++) if (lz(z)) zs.push(z);
  let best: [number, number, number, number] | null = null, bs = 0; const most = Math.min(R.cells.length * 0.5, 240);
  for (const x0 of xs) for (const z0 of zs) for (const x1 of xs) for (const z1 of zs) { const w = x1 - x0, l = z1 - z0; if (Math.min(w, l) < 6 || Math.max(w, l) < n + 4 || w * l > most || bad(x0 - ring, z0 - ring, x1 + ring, z1 + ring)) continue; const sc = w * l * (0.75 + r.next() * 0.5); if (sc > bs) { bs = sc; best = [x0, z0, x1, z1]; } }
  if (!best) return false; const [x0, z0, x1, z1] = best, w = x1 - x0, l = z1 - z0, inside = (c: number): boolean => g.X(c) >= x0 && g.X(c) < x1 && g.Z(c) >= z0 && g.Z(c) < z1;
  const C = g.room('hall', R.biome, { dye: deeper(R.dye, deep), wm: R.wm, fm: R.fm, cm: R.cm, floor: R.floor - deep, ceil: R.ceil + (h.low ? 0 : deep), style: 'hall', hall: { ...h, sunk: 0 }, light: R.light }), Q = g.room('stairs', R.biome, { wm: R.wm, fm: R.fm, cm: R.cm, floor: R.floor, ceil: R.ceil, light: h.low ? null : R.light, quiet: true, sealed: true });
  C.clear = new Set(); R.clear = new Set(R.clear); for (const c of R.cells) if (inside(c)) { s.room[c] = C.id; C.cells.push(c); s.floorH[c] = C.floor; if (h.low) s.ceilH[c] = C.floor + C.ceil; } R.cells = R.cells.filter((c) => s.room[c] === R.id); g.join(R.id, Q.id); g.join(Q.id, C.id);
  for (const c of C.cells) for (let d = 0; d < 4; d++) if (!inside(c + o[d])) setEdge(s, g.X(c), g.Z(c), d, E_LOWHALF);
  // the way down: a flight in the middle of one side, or that side is nothing but steps. If there is room for it, the same on the other side
  const long = (d: number): number => (d & 1 ? w : l), wide = (d: number): number => (d & 1 ? l : w), sides = [0, 1, 2, 3].filter((d) => long(d) >= n + 4), d0 = r.pick(sides), grand = !h.ramp && wide(d0) <= 14 && r.chance(n < 3 ? 0.6 : 0.45), across = grand ? wide(d0) : Math.min(wide(d0) - 2, h.ramp ? 4 : r.pick([2, 3, 4, 4])), two = long(d0) >= n * 2 + 5 && r.chance(0.5), rail = r.weighted(RAILS[R.biome] ?? RAILS[LOBBY]);
  const bar = (c: number, d: number, y: number, p: PropParams = {}): void => { addProp(s, 'caprail', (g.X(c) + 0.5 + DX[d] / 2) * CELL, y, (g.Z(c) + 0.5 + DZ[d] / 2) * CELL, d & 1 ? 90 : 0, { l: CELL, c: rail.c, m: rail.m, ...p }); }, way = new Set<number>();
  for (const d of two ? [d0, (d0 + 2) & 3] : [d0]) {
    const e = (d + 2) & 3, t = (d + 1) & 3, from = Math.floor((wide(d) - across) / 2), c0 = d === 0 ? g.c(x0, z0) : d === 1 ? g.c(x1 - 1, z0) : d === 2 ? g.c(x1 - 1, z1 - 1) : g.c(x0, z1 - 1); // walking along the edge from here in direction t
    for (let j = 0; j < across; j++) for (let i = 0; i < n; i++) {
      const c = c0 + o[t] * (from + j) + o[e] * i; way.add(c); s.room[c] = Q.id; Q.cells.push(c); s.floorH[c] = R.floor - (i + 1) * rise; s.ceilH[c] = h.low ? s.floorH[c] + R.ceil : R.floor + R.ceil; s.tilt[c] = slope(d, rise, steps, h.low ? rise : 0, steps > 0 && i === 0);
      if (i === 0) { setEdge(s, g.X(c), g.Z(c), d, E_OPEN); for (let k = 1; k < 3; k++) R.clear.add(c + o[d] * k); } if (i === n - 1) for (let k = 1; k < 3; k++) C.clear.add(c + o[e] * k);
      for (const [q, edge] of [[t, across - 1], [(t + 2) & 3, 0]] as const) if (j === edge && inside(c + o[q])) { setEdge(s, g.X(c), g.Z(c), q, E_LOWHALF); const p = lean(s.tilt[c], rise, q & 1 ? 90 : 0); bar(c, q, (s.floorH[c] + rise / 2) / 100 + 0.75, p); }
    }
  }
  // what does the same without having to be climbed. Its upper end lies on the floor up here
  if ((R.biome === MALL || R.biome === AIRPORT) && !grand && deep >= 180 && !h.ramp) for (const d of two ? [d0, (d0 + 2) & 3] : [d0]) for (const [side, go] of r.pick([[[-1, 'u'], [1, 'd']], [[1, 'u']], [[-1, 'd']], [[1, 'd'], [-1, 'u']]] as const)) {
    const e = (d + 2) & 3, t = (d + 1) & 3, from = Math.floor((wide(d) - across) / 2), j = side < 0 ? from - 2 : from + across + 1; if (j < 1 || j > wide(d) - 2) continue;
    const c0 = d === 0 ? g.c(x0, z0) : d === 1 ? g.c(x1 - 1, z0) : d === 2 ? g.c(x1 - 1, z1 - 1) : g.c(x0, z1 - 1), c = c0 + o[t] * j, [before, after] = reach(deep / 100), len = after - before + BACK, k = Math.ceil((len + before) / CELL); if (k + 2 > long(d)) continue; let ok = true; for (let i = 0; i < k + 1; i++) if (way.has(c + o[e] * i) || C.clear.has(c + o[e] * i)) ok = false; if (!ok) continue;
    setEdge(s, g.X(c), g.Z(c), d, E_OPEN); const out = CELL / 2 - len; addProp(s, 'stairway', (g.X(c) + 0.5) * CELL + DX[d] * out, C.floor / 100, (g.Z(c) + 0.5) * CELL + DZ[d] * out, ((d + 2) & 3) * 90, { n: 1, w: 0.72, B: 1.03, h: deep / 100, go, free: 1 }, { seed: 7 }); for (let i = -2; i < k + 2; i++) (i < 0 ? R : C).clear!.add(c + o[e] * i);
  }
  C.cells = C.cells.filter((c) => !way.has(c)); for (const c of [...C.cells, ...way]) for (let d = 0; d < 4; d++) if (!inside(c + o[d]) && getEdge(s, g.X(c), g.Z(c), d) === E_LOWHALF) bar(c, d, R.floor / 100 + 0.75);
  return true;
}

/** how far a cell of the pattern is from the middle of the road: 0-2 road, 3-4 pavement, 5-7 lawn, 8-12 a house, 13-17 its garden. Then all of it the other way round */
const off = (v: number): number => { const a = mod(v, 36); return a < 18 ? a : 35 - a; };
/** where along its plot: 0-5 the house, 6-7 the drive, 8 lawn. Those across the street see it the other way round */
const plot = (u: number, v: number): number => (mod(v, 36) < 18 ? mod(u, 9) : mod(5 - u, 9));
/** the floors under a roof, from the front to the back (cm): as high as fits under it. The walls of the house are nothing but the way up there */
const LOFT = [480, 580, 680, 580, 480];

/** an endless street is laid around the ways out of it: the pattern goes where most of the houses find room, and the road is free */
export function settle(g: Gen, h: Hall, taken: (x: number, z: number) => boolean, r: RNG): void {
  if (h.kind === 'beach') { let best = 1e9, L = h.L; for (const k of [0, 1]) for (let b = 0; b < 36; b++) { const T: Iso = { k, tx: k ? b : 0, tz: k ? 0 : b }; let n = g.r.next(); for (let v = 12; v < 36; v++) for (let u = 0; u < 36; u++) if (taken(mod(isoCX(T, u, v), g.W), mod(isoCZ(T, u, v), g.H))) n++; if (n < best) { best = n; L = T; } } h.L = L; return; } // as few doors in the water as possible
  if (h.kind === 'platform') { berth(g, h, taken, r); return; } if (h.kind !== 'street' && h.kind !== 'takes') return; const W = g.W, H = g.H, bad = Uint8Array.from({ length: W * H }, (_, c) => (taken(g.X(c), g.Z(c)) ? 1 : 0)); let best = -1e9, L = h.L;
  if (h.kind === 'takes') { for (const k of [0, 1]) for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) { const T: Iso = { k, tx: a, tz: b }; let n = r.next() * 0.9; for (let i = 0; i < 16; i++) { let ok = true; for (let q = 1; q < 7 && ok; q++) for (let p = 1; p < 8 && ok; p++) { const u = (i & 3) * 9 + p, v = (i >> 2) * 9 + q; if (bad[mod(isoCZ(T, u, v), H) * W + mod(isoCX(T, u, v), W)]) ok = false; } if (ok) n++; } if (n > best) { best = n; L = T; } } h.L = L; return; }
  for (const k of [0, 1]) for (let a = 0; a < 9; a++) for (let b = 0; b < 36; b++) {
    const T: Iso = { k, tx: k ? b : a, tz: k ? a : b }, at = (u: number, v: number): number => bad[mod(isoCZ(T, u, v), H) * W + mod(isoCX(T, u, v), W)]; let n = r.next() * 1.5;
    for (let i = 0; i < 4; i++) for (const v of [8, -13]) { let ok = true; for (let q = -1; q < 6 && ok; q++) for (let p = -1; p < 7 && ok; p++) if (at(i * 9 + p, v + q)) ok = false; if (ok) n += 2; }
    for (let u = 0; u < 36; u++) for (let v = -3; v < 3; v++) if (at(u, v)) n -= 0.05; if (n > best) { best = n; L = T; }
  }
  h.L = L;
}

/** the same for tracks: they go where they are in nobody's way, and where the steps across them find room */
function berth(g: Gen, h: Hall, taken: (x: number, z: number) => boolean, r: RNG): void {
  const W = g.W, H = g.H, bad = Uint8Array.from({ length: W * H }, (_, c) => (taken(g.X(c), g.Z(c)) ? 1 : 0)); let best = -1e9, L = h.L;
  for (const k of [0, 1]) for (let a = 0; a < 12; a++) for (let b = 0; b < 36; b++) { const T: Iso = { k, tx: k ? b : a, tz: k ? a : b }, at = (u: number, v: number): number => bad[mod(isoCZ(T, u, v), H) * W + mod(isoCX(T, u, v), W)]; let n = r.next() * 3; for (let i = 0; i < 3; i++) { let ok = true; for (let u = 2; u < 10; u++) for (let v = 0; v < 36; v++) if (at(i * 12 + u, v)) { n -= u === 2 || u === 9 ? 0.4 : 0.15; if (v > 12 && v < 17) ok = false; } if (ok) n += 6; } if (n > best) { best = n; L = T; } }
  h.L = L;
}

function street(g: Gen, R: Room, h: Hall, own: Set<number>, U: (c: number) => number, V: (c: number) => number): void {
  const s = g.s, o = DX.map((x, d) => x + DZ[d] * g.W), all = new RNG(h.seed), wrap = (v: number, n: number): number => (g.torus ? mod(v, n) : v), cell = (u: number, v: number): number => { const x = wrap(isoCX(h.L, u, v), g.W), z = wrap(isoCZ(h.L, u, v), g.H); return x < 0 || z < 0 || x >= g.W || z >= g.H ? -1 : g.c(x, z); };
  for (const c of R.cells) {
    if (s.frozen[c]) continue; const v = off(V(c)), i = plot(U(c), V(c)), drive = i === 6 || i === 7; if (v < 5) s.wMat[c] = SKIES[+!!h.dark].wall;
    if (v < 3) { s.fMat[c] = SKIES[+!!h.dark].road; s.floorH[c] = R.floor - 12; } else s.fMat[c] = v < 5 || (v < 13 && drive) || (v < 8 && i === 1) || (v === 13 && i < 6) ? M.paving : M.lawn;
  }
  const free = (c: number): boolean => c >= 0 && own.has(c) && !s.frozen[c] && !R.clear?.has(c) && s.floorH[c] === R.floor && !s.tilt[c];
  /** nothing but more of the same on this side of it */
  const open = (c: number, d: number): boolean => { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; return (g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H)) || (own.has(c + o[d]) && getEdge(s, g.X(c), g.Z(c), d) === E_OPEN); };
  const door = all.pick([0x7a3b34, 0x35556b, 0x3f5f4a, 0xc9a24a, 0xe8e6dc]); let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const c of R.cells) { const u = U(c), v = V(c); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  for (let b = Math.floor(v0 / 36) - 1; b <= Math.floor(v1 / 36) + 1; b++) for (let a = Math.floor(u0 / 9) - 1; a <= Math.floor(u1 / 9) + 1; a++) for (const side of [0, 1]) {
    const u = a * 9, v = b * 36 + (side ? -13 : 8), x = isoPX(h.L, u + 3, v + 2.5), z = isoPZ(h.L, u + 3, v + 2.5); if (g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H)) continue; const at: number[] = []; let ok = true;
    for (let j = -1; j < 6 && ok; j++) for (let i = -1; i < 7 && ok; i++) { const c = cell(u + i, v + j), rim = i < 0 || j < 0 || i > 5 || j > 4; if (!free(c) || [0, 1, 2, 3].some((d) => !open(c, d))) ok = false; at.push(rim ? -c - 1 : c); }
    if (!ok) continue; const q = new RNG(hashInts(h.seed, a, b, side)), wrong = q.chance(0.12) ? q.irange(1, 5) : 0;
    at.forEach((c, i) => { if (c < 0) { s.wMat[-c - 1] = h.m; return; } s.floorH[c] = R.floor + LOFT[Math.floor(i / 8) - 1]; s.fMat[c] = M.attic; s.wMat[c] = h.m; });
    addProp(s, 'villa', x * CELL, R.floor / 100, z * CELL, ((side ? 180 : 0) + h.L.k * 90) % 360, { m: h.m, c: door, top: R.ceil / 100, k: wrong, lit: q.chance(h.dark ? 0.6 : 0.12) ? q.int(5) : -1, ...(h.dark ? { dark: 1, lit2: q.chance(0.35) ? q.int(5) : -1 } : {}) }, { seed: q.int(1 << 20) });
  }
}

/** the room that is made over and over, one in the middle of each bay. It is open towards the south of the pattern; from the other sides one sees what it is made of */
function takes(g: Gen, R: Room, h: Hall, own: Set<number>, U: (c: number) => number, V: (c: number) => number): void {
  const s = g.s, o = DX.map((x, d) => x + DZ[d] * g.W), wrap = (v: number, n: number): number => (g.torus ? mod(v, n) : v), cell = (u: number, v: number): number => { const x = wrap(isoCX(h.L, u, v), g.W), z = wrap(isoCZ(h.L, u, v), g.H); return x < 0 || z < 0 || x >= g.W || z >= g.H ? -1 : g.c(x, z); };
  const free = (c: number): boolean => c >= 0 && own.has(c) && !s.frozen[c] && !R.clear?.has(c) && s.floorH[c] === R.floor && s.ceilH[c] === R.floor + R.ceil && !s.tilt[c], open = (c: number, d: number): boolean => { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; return (g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H)) || (own.has(c + o[d]) && getEdge(s, g.X(c), g.Z(c), d) === E_OPEN); };
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const c of R.cells) { const u = U(c), v = V(c); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  for (let b = Math.floor(v0 / 9); b <= Math.floor(v1 / 9); b++) for (let a = Math.floor(u0 / 9); a <= Math.floor(u1 / 9); a++) {
    const u = a * 9, v = b * 9, x = isoPX(h.L, u + 4.5, v + 4), z = isoPZ(h.L, u + 4.5, v + 4); if (g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H)) continue; const at: [number, number, number][] = [], inside = (i: number, j: number): boolean => i > 1 && i < 7 && j > 1 && j < 6; let ok = true;
    for (let j = 1; j < 7 && ok; j++) for (let i = 1; i < 8 && ok; i++) { const c = cell(u + i, v + j); if (!free(c) || (inside(i, j) && [0, 1, 2, 3].some((d) => !open(c, d)))) ok = false; at.push([c, i, j]); } if (!ok) continue; const { k, high } = trial(h, a, b);
    for (const [c, i, j] of at) {
      if (!inside(i, j)) { s.wMat[c] = high > 294 ? M.flatMid : M.flatLow; continue; } s.ceilH[c] = R.floor + high; s.fMat[c] = k === 'swap' ? M.wpYellow : M.carpetY; s.wMat[c] = k === 'swap' ? M.carpetY : M.wpYellow; s.cMat[c] = M.ceilY;
      for (const d of [0, 1, 3]) if (!inside(i + DX[d], j + DZ[d])) setEdge(s, g.X(c), g.Z(c), (d + h.L.k) & 3, E_WALL);
    }
  }
}

/** what a column of this hall is like, from lo to hi (cm) */
export const column = (h: Hall, R: Room, lo: number, hi: number): PropParams => ({ w: h.w, h: (hi - lo) / 100, m: h.m || R.wm, sk: h.water ? 0 : 1, ...(h.roof ? { t: 0.2 } : {}), ...(h.roof === 'vault' ? { top: (h.sag + (h.w > 0.5 ? 20 : 0)) / 100 } : h.arch ? { top: h.arch / 100 + 0.16, t: 0.25 } : {}) }); // wider than the beam: only up to its underside

/**
 * The floor of a station, as far as there is one. In step with the pattern the tracks have steps in them, down on this side and up again
 * on the other; that is how one gets across. Where a part of the tracks has none it gets some, for whoever jumps down has to be able to get out again.
 */
function tracks(g: Gen, R: Room, h: Hall, own: Set<number>, U: (c: number) => number, V: (c: number) => number): void {
  const s = g.s, G = new Ground(g, h, own), N = G.n, o = DX.map((x, d) => x + DZ[d] * g.W), low = R.floor - PIT, pit = new Set<number>(), side = (c: number, d: number): number => getEdge(s, g.X(c), g.Z(c), d);
  for (const c of R.cells) if (!s.frozen[c]) { if (bed(h, U(c)) && !R.clear?.has(c)) { s.floorH[c] = low; s.fMat[c] = M.ballast; pit.add(c); } else if (s.floorH[c] === low) s.floorH[c] = R.floor; }
  // a and c: cells with the block they are in (see Ground); % N is the cell itself
  const next = (a: number, d: number): number => (a < 0 ? -1 : G.next(a, d)), flat = (a: number): boolean => a >= 0 && s.floorH[a % N] === R.floor, deep = (a: number): boolean => a >= 0 && pit.has(a % N) && s.floorH[a % N] === low && !s.tilt[a % N], raise = (c: number): void => { s.floorH[c] = R.floor; s.tilt[c] = 0; s.fMat[c] = R.fm; pit.delete(c); };
  /** two cells of steps, up towards d: a is the upper one */
  const can = (a: number, d: number): boolean => { const e = (d + 2) & 3, n = next(a, e); return deep(a) && deep(n) && deep(next(n, e)); };
  const lay = (a: number, d: number): void => { const c = a % N, n = next(a, (d + 2) & 3) % N, up = next(a, d); s.floorH[c] = R.floor - PIT / 2; s.tilt[c] = slope(d, PIT / 2, 4, 0, true); s.floorH[n] = low; s.tilt[n] = slope(d, PIT / 2, 4, 0, false); s.fMat[c] = s.fMat[n] = R.fm; (R.clear ??= new Set()).add(up < 0 ? c + o[d] : up % N); };
  // a door without a floor behind it
  for (const c of [...pit]) for (let d = 0; d < 4; d++) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d], n = c + o[d]; if (!deep(c) || !isOpen(s, x, z) || own.has(n) || !onFoot(side(c, d)) || s.floorH[n] - low < 34) continue; if (can(G.mid + c, d)) lay(G.mid + c, d); else raise(c); }
  for (const c of [...pit]) { const u = mod(U(c), 12), v = mod(V(c), 36), a = G.mid + c; if ((v !== 14 && v !== 15) || (u !== 3 && u !== 8)) continue; const d = ((u === 3 ? 3 : 1) + h.L.k) & 3; if (flat(next(a, d)) && can(a, d)) lay(a, d); }
  for (let guard = 0; guard < 60; guard++) {
    if (G.split((a, d, b) => Math.abs(ledge(s, a % N, d, b % N)) <= 32)) return; let best: [number, number, number] | null = null, bs = -1;
    for (const c0 of own) { if (!flat(c0) || s.tilt[c0]) continue; const a = G.mid + c0; for (let d = 0; d < 4; d++) { const c = next(a, d), e = (d + 2) & 3, t = (d + 1) & 3; if (c < 0 || G.of(c) === G.of(a) || !can(c, e)) continue; const w = next(c, t), wide = flat(next(w, e)) && can(w, e) ? w : -1, sc = (wide >= 0 ? 2 : 0) + g.r.next() * 1.5; if (sc > bs) { bs = sc; best = [c, e, wide]; } } }
    if (best) { lay(best[0], best[1]); if (best[2] >= 0) lay(best[2], best[1]); continue; }
    const main = G.main(); let k = 0; for (const c of [...pit]) if (deep(c) && G.of(G.mid + c) !== main) { raise(c); k++; } if (!k) return; // too narrow for that: there is a floor after all
  }
}
/** barrels over the tracks, from the middle of one platform to the middle of the next, in pieces of three by two cells */
function arches(g: Gen, R: Room, h: Hall, own: Set<number>, U: (c: number) => number, V: (c: number) => number): void {
  const s = g.s, wrap = (v: number, n: number): number => (g.torus ? mod(v, n) : v), cell = (u: number, v: number): number => { const x = wrap(isoCX(h.L, u, v), g.W), z = wrap(isoCZ(h.L, u, v), g.H); return x < 0 || z < 0 || x >= g.W || z >= g.H ? -1 : g.c(x, z); }, band = R.wm === M.metroR ? M.bandOx : R.wm === M.metroB ? M.bandNavy : M.bandGreen;
  for (const c of R.cells) {
    const u = U(c), v = V(c); if (mod(u, 3) || mod(v, 2)) continue; const q = [0, 1, 2, 3, 4, 5].map((i) => cell(u + (i % 3), v + ((i / 3) | 0))); if (q.some((e) => e < 0 || !own.has(e) || s.frozen[e] || s.ceilH[e] !== R.floor + R.ceil)) continue;
    const shut = (i: number, d: number): boolean => getEdge(s, g.X(q[i]), g.Z(q[i]), (d + h.L.k) & 3) !== E_OPEN; if ([0, 1, 3, 4].some((i) => shut(i, 1)) || [0, 1, 2].some((i) => shut(i, 2))) continue;
    const a = mod(u, 12), w = u - a + 6; addProp(s, 'archpiece', isoPX(h.L, w, v + 1) * CELL, (R.floor + R.ceil) / 100, isoPZ(h.L, w, v + 1) * CELL, (90 * h.L.k) % 360, { h: h.arch! / 100, m: M.metroW, m2: band, a: Math.round((a - 6) * 120) / 100, b: Math.round((a - 3) * 120) / 100 });
  }
}

/** openings in the ceiling, and what else is up there. All of it comes in pieces of two by two cells, and a piece is there or it is not */
function roof(g: Gen, R: Room, h: Hall, own: Set<number>, U: (c: number) => number, V: (c: number) => number): void {
  const s = g.s; for (const p of s.props) if (p.type === 'skylight') { const l = below(s, p); if (l.some((c) => s.frozen[c] && s.room[c] === R.id)) for (const c of l) if (own.has(c) && !s.frozen[c] && s.ceilH[c] === R.floor + R.ceil) s.ceilH[c] += h.up; } // one that was cut in half when it was brought here
  const wrap = (v: number, n: number): number => (g.torus ? mod(v, n) : v), cell = (u: number, v: number): number => { const x = wrap(isoCX(h.L, u, v), g.W), z = wrap(isoCZ(h.L, u, v), g.H); return x < 0 || z < 0 || x >= g.W || z >= g.H ? -1 : g.c(x, z); };
  for (const c of R.cells) {
    const u = U(c), v = V(c), a = mod(u, 6), pane = a === 2; if (mod(v, 2) || a & 1 || (pane ? h.roof === 'wells' && (mod(v, 6) !== 2 || (h.kind === 'rings' && (Math.floor(u / 6) + Math.floor(v / 6)) & 1)) : h.roof !== 'vault')) continue;
    const q = [cell(u, v), cell(u + 1, v), cell(u, v + 1), cell(u + 1, v + 1)]; if (q.some((e) => e < 0 || !own.has(e) || s.frozen[e] || s.ceilH[e] !== R.ceil)) continue;
    if ([[0, 1], [1, 2], [2, 0], [3, 3]].some(([i, d]) => getEdge(s, g.X(q[i]), g.Z(q[i]), (d + h.L.k) & 3) !== E_OPEN)) continue;
    const w = u - a + 3, x = isoPX(h.L, w, v + 1) * CELL, z = isoPZ(h.L, w, v + 1) * CELL, yaw = (90 * h.L.k) % 360;
    if (pane) { for (const e of q) s.ceilH[e] = R.ceil + h.up; addProp(s, 'skylight', x, (R.ceil + h.up) / 100, z, yaw, { az: h.az, el: h.el, ...(h.kind === 'rings' ? { late: 1, i: 9, s: 11 } : h.roof === 'wells' ? {} : { i: 4.5, s: 6.5 }) }); }
    else addProp(s, 'vault', x, R.ceil / 100, z, yaw, { h: h.sag / 100, m: R.cm, a: a ? 1.2 : -3.6, b: a ? 3.6 : -1.2 });
  }
}

function basins(g: Gen, R: Room, h: Hall, own: Set<number>, U: (c: number) => number, V: (c: number) => number): void {
  const s = g.s, W = g.W, o = DX.map((x, d) => x + DZ[d] * W), side = (c: number, d: number): number => getEdge(s, g.X(c), g.Z(c), d), within = (c: number, d: number): boolean => own.has(c + o[d]) && side(c, d) === E_OPEN;
  // how far is it to the nearest wall?
  const edge = new Map<number, number>(); let front = R.cells.filter((c) => [0, 1, 2, 3].some((d) => !within(c, d)));
  for (let k = 0; front.length; k++) { for (const c of front) edge.set(c, k); const nx = new Set<number>(); for (const c of front) for (let d = 0; d < 4; d++) if (within(c, d) && !edge.has(c + o[d])) nx.add(c + o[d]); front = [...nx]; }
  const wet = new Set<number>();
  for (const c of R.cells) {
    if (s.frozen[c]) { if (s.wet[c]) wet.add(c); continue; }
    if (h.water !== 'wade' && edge.get(c)! < h.rim) continue; const u = mod(U(c), h.px), v = mod(V(c), h.pz);
    if (h.water === 'tanks' && (u === 0 || u === h.px - 1 || v === 0 || v === h.pz - 1)) continue;
    if (h.water === 'lanes' && (v === 0 || v === h.pz - 1)) continue; if (h.kind === 'walk' && v < 3) continue;
    wet.add(c);
  }
  // doors that open right onto the water get a landing, and a flight of steps that goes on under it
  const step = new Map<number, number>();
  if (h.water !== 'wade') for (const c of R.cells) for (let d = 0; d < 4; d++) {
    const n = c + o[d]; if (!wet.has(c) || (own.has(n) && !(g.torus && s.frozen[n] && !s.wet[n])) || !isOpen(s, g.X(n), g.Z(n)) || !onFoot(side(c, d))) continue;
    for (let i = 0, q = c; i * -30 > h.deep && wet.has(q) && !s.frozen[q]; i++, q -= o[d]) { step.set(q, Math.max(step.get(q) ?? -999, -30 * i)); if (!within(q, (d + 2) & 3)) break; }
  }
  // steps along one side of every basin, the same side everywhere
  const up = [0, 1, 2, 3].find((d) => V(R.cells[0] + o[d]) === V(R.cells[0]) - 1)!;
  for (const c of wet) {
    if (s.frozen[c]) continue; let t = 1; for (let q = c; t * -30 > h.deep && within(q, up) && wet.has(q + o[up]); q += o[up]) t++;
    const v = mod(V(c), h.pz), e = g.torus && h.water === 'lanes' ? mod(U(c) - 8, 12) : 9, over = e === 0 ? (v === 1 || v === h.pz - 2 ? -30 : -60) : e === 1 ? -90 : -999; // every now and then one can get across a lane that has no end
    const f = Math.max(h.deep, g.torus && h.water !== 'tanks' ? over : -30 * t, step.get(c) ?? -999); // where there is no edge, the only way out of the water is at the doors
    s.floorH[c] = R.floor + f; if (f === 0) continue; s.wet[c] = 255; s.fMat[c] = h.bed;
  }
}

/**
 * What came with a fragment keeps its depth, and what is built on to it may have another. Nobody may be able to step down somewhere
 * and not get out again: where two parts lie too far apart, steps go from one to the other, under water.
 */
function stairways(g: Gen, R: Room, h: Hall, own: Set<number>): void {
  const s = g.s, G = new Ground(g, h, own), N = G.n, H = (a: number): number => s.floorH[a % N];
  for (let guard = 0; guard < 20; guard++) {
    if (G.split((a, _d, b) => Math.abs(H(b) - H(a)) <= 32)) return; let best: [number, number][] | null = null;
    for (const c of own) for (let d = 0; d < 4; d++) { const a = G.mid + c, b = G.next(a, d); if (b < 0 || G.of(b) === G.of(a) || H(a) <= H(b)) continue; // a is the upper one
      for (const [from, dir, sign] of [[b, d, -1], [a, (d + 2) & 3, 1]] as const) { // either steps down from a, or steps up from b
        const lay: [number, number][] = []; let q = from as number, f = sign < 0 ? H(a) : H(b), ok = false;
        for (let i = 0; i < 6; i++) { if (q < 0 || s.frozen[q % N]) break; f += 30 * sign; if (sign < 0 ? H(q) >= f - 2 : H(q) <= f + 2) { ok = true; break; } lay.push([q % N, f]); q = G.next(q, dir); if (q >= 0 && Math.abs(H(q) - f) <= 32) { ok = true; break; } }
        if (ok && lay.length && (!best || lay.length < best.length)) best = lay;
      } }
    if (!best) return; for (const [c, f] of best) { s.floorH[c] = f; if (f < R.floor) { s.wet[c] = 255; s.fMat[c] = h.bed; } }
  }
}
