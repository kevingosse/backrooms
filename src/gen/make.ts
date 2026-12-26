/** Sheet-level assembly: what goes into a piece of the world, in which order, and how it is validated. */
import type { Held } from './keep.ts';
import { DX, DZ, Iso, isoCX, isoCZ, isoMul, isoPX, isoPZ, rotVX, rotVZ } from '../core/iso.ts';
import { wrapPi } from '../core/math.ts';
import { BARS, VEND } from '../build/mb.ts';
import { buildMesh } from '../build/mesher.ts';
import { RNG, hashInts } from '../core/rng.ts';
import {
  Anchor, CELL, CLOSE, EYE, E_DOOR, E_HALF, E_LOWHALF, E_OPEN, E_WALL, E_WIDE, HALF, HingeInfo, KinLink, addProp, applyStamp, LightPattern, PropInst, Sheet, Stamp, about, deeper, extractStamp, getEdge, floorAt, isOpen, ledge, onFoot, postAt, rimOf, setEdge, slope, slopeDir, slopeRise, slopeTurn, spokes, stampFits, propHash, StampCell,
} from '../world/sheet.ts';
import { ATTRACTORS } from './attractors.ts';
import { computeAnchors, wallAnchors } from './anchors.ts';
import { beams, shade } from '../world/sun.ts';
import { VisibleSet } from '../world/visible.ts';
import { amiss } from '../world/through.ts';
import { hollow } from '../world/deep.ts';
import { BILLS } from '../world/atlas.ts';
import { AIRPORT, BIOMES, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, MUSEUM, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import { Stage } from './studio.ts';
import { units } from './store.ts';
import { decorate } from './decor.ts';
import { DriftSpec, applyDrift } from './drift.ts';
import { fieldSheet } from './field.ts';
import { DIM, Gen, HingeX, Port, Room, SKY, lean } from './gen.ts';
import { CabinStyle, glow, inFront, layCabin } from './cabin.ts';
import { RotorStyle, keep, layRotor } from './rotor.ts';
import { WellStyle, layWell } from './well.ts';
import { layHead } from './wind.ts';
import { layDeck } from './deck.ts';
import { layTier } from './tiers.ts';
import { EYE as SENSOR, doze } from './doze.ts';
import { DRY, enclosed, goesOn, moveHall, openHall, tunnels } from './halls.ts';
import { shaft } from './shaft.ts';
import { layStop } from './stops.ts';
import { fallen, inFrontOf, landing, layUpside, lintels } from './upside.ts';
import { layPlunge, overhead } from './plunge.ts';
import { RISE, UNDER } from '../world/ride.ts';
import { BEFORE } from './props_ride.ts';
import { M, apart, isDay, isSky } from '../world/mats.ts';
import { barred, between, solid, solidOutside } from './solid.ts';
import { SUN } from './props_sun.ts';
import { stockSheet } from './stock.ts';
import type { Ware } from './wares.ts';
import { topple } from './topple.ts';

export interface PortSpec { x: number; z: number; d: number; k: number }
/** a hinge owned by another sheet, to be reproduced here with its other end open */
export interface EntrySpec { stamp: Stamp; inP: PortSpec[]; outP: PortSpec[]; closed: [number, number][]; prog: [number, number, number][]; key: number }
/** whole: all of the room and nothing of what is outside its doors. Otherwise up to n corners of it */
/** near: only what can be seen from up to so many metres away. at: where they are, for halls in which that can be anywhere */
export interface Lift { s: Sheet; id: number; room: number; whole: boolean; n: number; near?: number; at?: [number, number]; /** nothing but what is in front of them: it is meant to stand on its own */ tight?: boolean }
export interface KinSpec {
  stamp: Stamp; target: number; anchor: number;
  /** for twins living in the landmark's own sheet (target -1): where the landmark stood when the stamp was cut */
  ax?: number; az?: number;
  /** the pose the fragment was cut for, metres in the sheet it was cut from */
  x: number; z: number; yaw: number; /** it is what one sees who looks closely at a door, see cutDoor */ eye?: boolean;
  /** on the first entry of SheetSpec.own: the layout the fragments were cut from. It is repeated up to and including the landmark */
  base?: { seed: number; tryNo: number };
  /** put it right outside one of the landmark's doors */
  lead?: boolean;
  /** not a fragment but the whole room, without the thing: cells the thing stood on, in the sheet it was cut from */
  gone?: [number, number][];
}
export interface SheetSpec {
  seed: number; biome: number; exits: number; weird: number;
  /** seed: what the insides of its room were made with, once it has moved out of the sheet it was made in */
  entry?: EntrySpec; attractor?: { id: string; rev: number; seed?: number; /** what is in the mirror and what is in the room have changed places, see Director.exchange */ turned?: number; /** what it has been washed with, see game/laundry.ts */ dye?: number; /** the wallpaper of the room that has been washed in it */ hung?: number; /** what they have seen so far, see keep.ts */ held?: Held; /** which rooms are in the machine: what they are called, slot by slot, and '' if there is none any more. See machine.ts */ stock?: string[]; /** somebody has tipped it up, towards this side, see topple.ts */ fell?: number }; kin?: KinSpec[];
  /** nothing but these rooms, for the machine they are in (stock.ts) */
  stock?: Ware[];
  /** there is a mirror down to the floor somewhere, if there is a wall for it */
  glass?: boolean;
  /** the landmark room is known from somewhere else. This is what could be seen through its doors there, which some room may still be showing */
  past?: KinSpec;
  /** how many rooms of this very sheet should share a wall with its landmark; the result is kept in Sheet.twins */
  twins?: number; own?: KinSpec[];
  w?: number; h?: number;
  /** edits made to this place since it was first seen, in order */
  drift?: DriftSpec[];
  /** lead somebody on: build parts of the very room they are standing in, right outside this place's landmark. The result is kept in Sheet.cut and belongs in kin from then on */
  lift?: Lift;
  /** halls of this area that they have never been in. If there is to be one, one of these */
  want?: string[];
  /** a corridor that is longer than it is */
  loop?: boolean;
  /** the lift that works stops here, see cabin.ts */
  cabin?: CabinStyle;
  /** the door that goes round is in one of its walls, see rotor.ts */
  rotor?: RotorStyle;
  /** it has this stairwell, see well.ts */
  well?: WellStyle;
  /** the staircase that goes round comes out of the floor here, see wind.ts */
  head?: boolean;
  /** a storey of a shaft is in it (deck.ts), and this is written on its wall */
  shaft?: number;
  /** a storey is in it that one can go up and down from (tiers.ts), and this is written on its wall */
  tier?: number;
  /** cabins that never stop go past behind one of its walls (stops.ts), and this is written next to them */
  belt?: number;
  /** there is a hall on whose ceiling one can walk, and one comes in where that begins */
  upside?: boolean;
  /** the pool that is the same one everywhere is in one of its rooms, see plunge.ts */
  plunge?: boolean;
  /** the same corridor, but it goes up (sign 1) or down all the way: so many cm per cell, in so many steps (0: a ramp) */
  climb?: { steps: number; rise: number; sign: number; /** and it goes by itself, see world/ride.ts */ run?: number };
  /** so many more holes in the walls that only something low fits through */
  low?: number;
  /** a hall without an edge */
  field?: boolean;
  /** who has written in the book */
  guests?: string[];
  /** what has been made from what they were told and has not been seen yet, see decor_told.ts */
  told?: string[];
  /** and what of that has to be there, if there is room for it */
  first?: string[];
  /** how high the water has stood in all of its rooms (cm). For trying it out: otherwise it is left to chance, see decor_sea.ts */
  tide?: number;
  /** for the tests: there are doors that swing both ways */ swing?: boolean;
  /** some of the furniture has left, see the landmark 'parts'. Who has legs can be anywhere */
  away?: boolean;
  /** what the calendars say: which day it is, which day is the first Sunday (from 0), and whether there would be a tree in the room */
  today?: [number, number, number];
  /** areas a room of which is kept there, see store.ts */
  kept?: number[];
  /** the very first place: begin in front of the landmark's description, with the attempt behind you */
  start?: boolean;
}

export function entryFrom(s: Sheet, h: HingeInfo): EntrySpec {
  const x = (c: number) => c % s.w, z = (c: number) => (c / s.w) | 0, H = h as HingeX, st = extractStamp(s, h.cells);
  const pt = (p: { c: number; d: number; k: number }): PortSpec => ({ x: x(p.c), z: z(p.c), d: p.d, k: p.k });
  return { stamp: st, inP: H.inP.map(pt), outP: H.outP.map(pt), closed: h.closed.map((c) => [x(c), z(c)]), prog: h.cells.map((c, i) => [x(c), z(c), h.prog[i]]), key: h.key };
}

/** the rim of a fragment where it has been laid down. More than 1: a height, see postAt */
export const rimTo = (st: Stamp, T: Iso): [number, number, number][] => st.rim.map(([x, z, v]) => [isoPX(T, x, z), isoPZ(T, x, z), v > 1 ? v + (T.ty ?? 0) : v]);
export const rotLight = (l: LightPattern | null, T: Iso): LightPattern | null => l && ({ ...l, px: T.k & 1 ? l.pz : l.px, pz: T.k & 1 ? l.px : l.pz, ox: isoCX(T, l.ox, l.oz), oz: isoCZ(T, l.ox, l.oz), rot: (l.rot + 90 * T.k) % 180 });

/** what made attempts fail, for the diagnostics in tools/layout.ts */
export const RETRIES: Record<string, number> = {};
export class Retry extends Error { constructor(why: string) { super(why); RETRIES[why] = (RETRIES[why] ?? 0) + 1; } }

export function makeSheet(spec: SheetSpec): Sheet {
  if (spec.stock) return stockSheet(spec);
  if (spec.lift) { const cut = cutRoom(spec.lift); if (spec.lift.tight && !cut.length) throw new Error('nothing in this room could stand on its own'); const s = makeSheet({ ...spec, lift: undefined, kin: [...cut, ...(spec.kin ?? [])] }); s.cut = cut; return s; }
  if (spec.attractor && spec.twins && !spec.own) spec = { ...spec, own: cutTwins(spec) };
  const s = lay(spec); if (s.props.some((p) => p.p.fl === SENSOR)) s.tags.film = SENSOR; else if (s.props.some((p) => p.type === 'denbars' && p.p.k === 'bars')) s.tags.film = BARS; else if (s.props.some((p) => p.type === 'vendcase' && p.p.on !== 0)) s.tags.film = VEND; else if (s.props.some((p) => p.type === 'filmscreen' && !p.p.live)) s.tags.film = 1; else if (s.props.some((p) => p.type === 'fireplace')) s.tags.film = 2; else if (s.props.some((p) => p.type.startsWith('mush') && !!p.p.home)) s.tags.film = 6; else if (s.props.some((p) => p.p.glim)) s.tags.film = 3; else if (s.props.some((p) => p.type === 'cabinsill' && p.p.l)) s.tags.film = 4; if (s.wave.some((v) => v > 0) || s.fMat.includes(M.sand) || s.wMat.includes(M.seaWall)) s.tags.sea = 1; if (s.cMat.includes(M.rainCeil) || s.fMat.includes(M.rainFloor)) s.tags.rain = 1; if (s.fMat.includes(M.snow) || s.props.some((p) => p.p.qs)) s.tags.snow = 1; const q = s.props.find((p) => p.type === 'bigsun'), R = s.rooms.find((r) => r.hall?.kind === 'sun'); if (q && R) { const a = (q.yaw * Math.PI) / 180; s.sun = { x: q.x + Math.sin(a) * SUN.out, y: q.y - SUN.foil, z: q.z - Math.cos(a) * SUN.out, r: SUN.r, box: [R.x0 * CELL + HALF, R.z0 * CELL + HALF, (R.x1 + 1) * CELL - HALF, (R.z1 + 1) * CELL - HALF] }; } return s;
}
/** build the place once to find out what its landmark room looks like from the inside, and through its doors */
function cutTwins(spec: SheetSpec): KinSpec[] {
  const s = lay({ ...spec, own: [] }), room = s.tags.attractorRoom as number, given = new Set(s.rooms.filter((q) => q.id < room).map((q) => q.id)); buildMesh(s); const r = new RNG(hashInts(spec.seed, 31)), out: KinSpec[] = [], at = { ax: s.tags.ax as number, az: s.tags.az as number }, beyond = new Set<number>();
  const pool = computeAnchors(s, room).map((a, i) => ({ a, i }));
  for (let n = 0; n < spec.twins! && pool.length; n++) {
    const q = r.weighted(pool.map((p) => [p, anchorWeight(s, p.a)] as const)); pool.splice(pool.indexOf(q), 1); out.push({ stamp: extractStamp(s, q.a.cells, room), target: -1, anchor: q.i, ...at, x: q.a.x, z: q.a.z, yaw: q.a.yaw });
    for (const c of q.a.cells) if (s.room[c] !== room && !given.has(s.room[c])) beyond.add(c);
  }
  if (spec.past) for (const c of spec.past.stamp.cells) if (c.o) beyond.add((c.z + at.az - spec.past.az!) * s.w + c.x + at.ax - spec.past.ax!);
  // what those views see through the landmark's own doors has to come out the same when the sheet is laid out again
  const all = new Set(beyond); for (const k of out) for (const c of k.stamp.cells) all.add(c.z * s.w + c.x);
  out.unshift({ stamp: { ...extractStamp(s, [...beyond], room), rim: rimOf(s, withRoom(s, room, all)) }, target: BEYOND, anchor: -1, ...at, x: 0, z: 0, yaw: 0, base: { seed: s.tags.seed0 as number, tryNo: s.tags.try0 as number } });
  return out;
}
const BEYOND = -2;
function withRoom(s: Sheet, room: number, more: Iterable<number>): Set<number> { const l = new Set(more); for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === room) l.add(c); return l; }
/** what has to come along when the landmark of s moves house: its room is made again from the same seed, but the rooms cut from it (moved by tx,tz since) may show something behind its doors */
export function pastOf(s: Sheet, cut: { stamp: Stamp; tx: number; tz: number }[]): KinSpec {
  const room = s.tags.attractorRoom as number, seen = new Set<number>(); for (const q of cut) for (const c of q.stamp.cells) { const x = c.x + q.tx, z = c.z + q.tz; if (c.o && isOpen(s, x, z) && s.room[z * s.w + x] !== room) seen.add(z * s.w + x); }
  return { stamp: { ...extractStamp(s, [...seen], room), rim: rimOf(s, withRoom(s, room, seen)) }, target: BEYOND, anchor: -1, ax: s.tags.ax as number, az: s.tags.az as number, x: 0, z: 0, yaw: 0 };
}
/** the landmark room as it is on the days when nobody has brought the thing in */
export function vacate(s: Sheet, target: number): KinSpec | null {
  const def = ATTRACTORS[s.tags.attractor as string], room = s.tags.attractorRoom as number, a = s.anchors[0]; if (!def?.thing || !a) return null; const cells: number[] = []; for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === room) cells.push(c); if (cells.some((c) => outside(s, c))) return null;
  const stamp = extractStamp(s, cells, room), thing = new Set(def.thing), out = new Set(stamp.props.filter((p) => p.ident && thing.has(p.type))); if (!out.size) return null; stamp.props = stamp.props.filter((p) => !out.has(p)).map((p) => ({ ...p, ident: false })); const F = stamp.room!;
  if (s.deep) stamp.cells = stamp.cells.map((c) => (hollow(s, c.z * s.w + c.x) ? { ...c, f: F.floor, c: F.floor + F.ceil, fm: F.fm, cm: F.cm, wm: F.wm } : c)); // and an opening has never been one
  const gone = new Set<number>(); for (const p of out) for (const c of p.cells) if (s.room[c] === room) gone.add(c); return { stamp, target, anchor: -1, x: a.x, z: a.z, yaw: a.yaw, gone: [...gone].map((c) => [c % s.w, (c / s.w) | 0]) };
}
/** the hall that is dark as long as nobody is in it, or -1 */
export const asleep = (s: Sheet): number => s.rooms.find((R) => R.hall?.sense)?.id ?? -1;
/** it is not part of the room any more, only what one sees from there. A copy would have nothing in its place */
const outside = (s: Sheet, c: number): boolean => s.fMat[c] === M.nothing && !hollow(s, c);
/** bad light stays where it is, and so do stairs, and what there is somebody behind. No use asking for a copy of such a room */
export function bound(s: Sheet, room: number): boolean {
  if (s.rooms.some((R) => R.id === room && R.hall?.sense) || (s.cabin && (s.cabin.room === room || s.room[inFront(s, s.cabin)] === room)) || s.rotor?.room === room || s.props.some((p) => (p.type === 'frosted' || p.p.glim) && s.room[p.cells[0]] === room)) return true; for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === room && (s.tilt[c] || s.cMat[c] === M.foilCeil /* there is one sun */ || outside(s, c))) return true; return false;
}
/** the four cells in front of the door that was copied, the nearest one first */
function ahead(k: KinSpec, T: Iso): [number, number][] { const x = Math.floor(isoPX(T, k.x / CELL, k.z / CELL)), z = Math.floor(isoPZ(T, k.x / CELL, k.z / CELL)), a = -Math.round(Math.sin(k.yaw)), b = Math.round(Math.cos(k.yaw)), dx = rotVX(T.k, a, b), dz = rotVZ(T.k, a, b); return [1, 2, 3, 4].map((i) => [x + Math.round(dx) * i, z + Math.round(dz) * i]); }
/** a door and what there is around it: all that somebody sees of a room who looks at one closely. x, z, yaw: right in front of it, looking at it. Nothing, if there is more to be seen than that */
export function cutDoor(s: Sheet, id: number, x: number, z: number, yaw: number): KinSpec[] {
  const at = (a: number, b: number): number => { const X = Math.floor(a / CELL), Z = Math.floor(b / CELL); return isOpen(s, X, Z) ? Z * s.w + X : -1; }, c0 = at(x, z); if (c0 < 0 || s.tile) return []; const room = s.room[c0], fx = Math.sin(yaw), fz = -Math.cos(yaw), V = new VisibleSet(), set = new Set<number>([c0]);
  for (const back of [-0.06, 0, 0.08]) for (const side of [-0.1, 0, 0.1]) { const X = x - fx * back - fz * side, Z = z - fz * back + fx * side, c = at(X, Z); if (c < 0 || s.room[c] !== room) continue; for (const q of [-0.12, 0, 0.12]) { V.compute(s, X, Z, floorAt(s, c, X, Z) / 100 + EYE, yaw + q, -0.15, Math.tan((61 / 2) * (Math.PI / 180)), 1.85, 60, 0.05); for (let i = 0; i < V.n; i++) set.add(V.list[i]); } }
  const dark = asleep(s), still = new Set(s.props.filter((p) => p.type === 'frosted' || p.p.glim || p.type === 'crt' || p.type === 'mirror').flatMap((p) => p.cells)); for (const c of set) if (s.ident[c] || s.tilt[c] || s.cMat[c] === M.foilCeil || still.has(c) || s.room[c] === dark || (s.cabin && (s.cabin.room === s.room[c] || c === inFront(s, s.cabin))) || s.rotor?.room === s.room[c]) return [];
  return set.size > 70 ? [] : [{ stamp: extractStamp(s, [...set], room), target: id, anchor: 0, x, z, yaw, lead: true, eye: true }];
}
/** A room that has been put away (store.ts), as it is where it belongs: what it was put away through is shut, and next to that is a door that goes on to the rest of it. Everything else is the same */
export function cutKept(s: Sheet, id: number, room: number): KinSpec[] {
  const K = s.rooms.find((q) => q.id === room)?.kept, [cut] = K?.back === undefined ? [] : cutRoom({ s, id, room, whole: true, n: 1 }); if (!K || !cut || cut.anchor >= 0) return []; const side = (K.d + 2) & 3, step = DX[K.d] + DZ[K.d] * s.w, shut = new Set(K.at.map((c) => c + step)), st = cut.stamp;
  if (!st.props.some((p) => p.type === 'rolldrum')) return []; const turn = (c: StampCell, k: number): StampCell => ({ ...c, e: c.e.map((v, d) => (d === side ? k : v)) });
  return [{ ...cut, stamp: { ...st, rim: [] /* there are walls all round now */, cells: st.cells.filter((c) => !c.o /* what reaches in through the wall still does */).map((c) => { const i = c.z * s.w + c.x; return shut.has(i) ? turn(c, E_WALL) : i === K.back ? turn(c, E_DOOR) : c; }), props: st.props.filter((p) => !(p.type === 'rolldoor')).map((p) => (p.type === 'rolldrum' ? { ...p, type: 'rollback', id: propHash('rollback', p.seed, p.p) } : p)) } }];
}
/** parts of an ordinary room, to be built somewhere else: whoever sees nothing but them might as well be there */
function cutRoom(l: Lift): KinSpec[] {
  if (l.s.tile) return wallAnchors(l.s, l.room, l.near ?? CLOSE, l.at).slice(0, l.n).map((a, i) => ({ stamp: extractStamp(l.s, a.cells, l.room), target: l.id, anchor: i, x: a.x, z: a.z, yaw: a.yaw, lead: true }));
  const { s, room } = l, own: number[] = [], landmark = room === s.tags.attractorRoom; for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === room) own.push(c);
  if (!own.length || bound(s, room)) return [];
  const mx = own.reduce((a, c) => a + (c % s.w) + 0.5, 0) / own.length, mz = own.reduce((a, c) => a + ((c / s.w) | 0) + 0.5, 0) / own.length, off = (c: number): number => Math.hypot((c % s.w) + 0.5 - mx, ((c / s.w) | 0) + 0.5 - mz);
  const part = (cells: number[], anchor: number, x: number, z: number, yaw: number): KinSpec => ({ stamp: extractStamp(s, cells, room), target: l.id, anchor, x, z, yaw, lead: true });
  const deep = !!s.rooms.find((q) => q.id === room)?.floor; // where it is going it will be on the ground, and water is at the same height everywhere
  const sun = beams(s), lent = !!sun && own.some((c) => sun(c).some((q) => s.room[q] !== room)); // daylight that comes in from next door would be missing in a room on its own
  const all = (): KinSpec[] => landmark || lent || s.rotor?.front === room || own.length > (l.near ? 120 : 170) || own.some((c) => s.ident[c]) || s.props.some((p) => (p.type === 'mirror' || p.type === 'crt') && s.room[p.cells[0]] === room) ? [] : [part(own, -1, mx * CELL, mz * CELL, 0)];
  if (l.whole) { const a = all(); if (a.length) return a; }
  // an ordinary room has nothing in it that gives it away. What matters is the rest of it, so look away from the middle
  const behind = new Set(s.props.filter((p) => p.type === 'frosted' || p.p.glim).flatMap((p) => p.cells)); // there is somebody there, or there will be. That cannot be copied
  let from = s.anchors; if (!landmark) { const mark = new Uint8Array(s.open.length), near = own.filter((c) => !apart(s.fMat[c])).sort((a, b) => off(a) - off(b)); for (const c of near.slice(0, 4)) mark[c] = 1; if (s.upside) { const no = new Set(s.upside.ways.map((q) => q.room)); /* what is behind those openings cannot be anywhere else */ for (let c = 0; c < mark.length; c++) if (s.open[c] && no.has(s.room[c])) mark[c] = 1; } if (s.plunge) for (let c = 0; c < mark.length; c++) if (s.open[c] && s.room[c] === s.plunge.room) mark[c] = 1; /* there is only one of those */ from = computeAnchors(s, room, mark); }
  if (l.tight) { // short pieces, without anything behind the one who looks at them
    const o = from.map((a, i) => { const fx = Math.sin(a.yaw), fz = -Math.cos(a.yaw), X = a.x / CELL, Z = a.z / CELL, cells = a.cells.filter((c) => ((c % s.w) + 0.5 - X) * fx + (((c / s.w) | 0) + 0.5 - Z) * fz > -0.95), st = extractStamp(s, cells, room), u = st.cells.map((c) => c.x), v = st.cells.map((c) => c.z), w = Math.max(...u) - Math.min(...u) + 1, h = Math.max(...v) - Math.min(...v) + 1; return { a, i, cells, big: Math.max(w, h) + Math.min(w, h) * 0.5, n: st.cells.length, ok: !a.cells.some((c) => behind.has(c)) && Math.max(w, h) <= 17 && Math.min(w, h) <= 14 && st.cells.every((c) => !c.t && !c.wet && c.f === st.room!.floor) }; }).filter((q) => q.ok && q.n > 12);
    return o.sort((p, q) => anchorWeight(s, q.a) / (8 + q.big) - anchorWeight(s, p.a) / (8 + p.big)).slice(0, l.n).map((q) => part(q.cells, q.i, q.a.x, q.a.z, q.a.yaw));
  }
  const reach = (a: Anchor): boolean => !l.near || a.cells.every((c) => Math.hypot(((c % s.w) + 0.5) * CELL - a.x, (((c / s.w) | 0) + 0.5) * CELL - a.z) < l.near! - 0.9);
  const out = from.map((a, i) => ({ a, i })).filter((q) => reach(q.a) && !q.a.cells.some((c) => behind.has(c))).sort((p, q) => anchorWeight(s, q.a) - anchorWeight(s, p.a)).slice(0, l.n).map(({ a, i }) => part(a.cells, i, a.x, a.z, a.yaw)).filter((k) => !deep || !k.stamp.cells.some((c) => c.wet)); return out.length ? out : all();
}
/** how good a trap is this fragment? */
export function anchorWeight(s: Sheet, a: Anchor): number { return (reads(s, a.x, a.z, a.yaw) ? 2 : 1) * (a.door ? 2.2 : 1) * (4 + a.views); }
/** would somebody standing here probably be reading something? */
export function reads(s: Sheet, x: number, z: number, yaw: number): boolean { return s.props.some((p) => { if (p.type !== 'note' && p.type !== 'paper' && p.type !== 'sign') return false; const d = Math.hypot(p.x - x, p.z - z); return d < 3 && Math.abs(wrapPi(Math.atan2(p.x - x, -(p.z - z)) - yaw)) < 0.6; }); }

function lay(spec: SheetSpec): Sheet {
  const base = spec.own?.[0]?.base, tries = base && spec.own!.length > 1 ? 14 : 40, why: Record<string, number> = {};
  for (let a = 0; a < tries; a++) {
    try {
      if (spec.field) return fieldSheet(spec, a ? hashInts(spec.seed, a) : spec.seed);
      if (spec.loop) return loopSheet(spec, a ? hashInts(spec.seed, a) : spec.seed, a);
      const s = base ? attempt(spec, base.seed, base.tryNo, a) : attempt(spec, a ? hashInts(spec.seed, a) : spec.seed, a, -1); s.twins = spec.own; return s; // the twins that fitted: the next version has to use the same ones
    } catch (e) { if (!(e instanceof Retry)) throw e; why[e.message] = (why[e.message] ?? 0) + 1; }
  }
  if (base) return lay({ ...spec, own: spec.own!.length > 2 ? spec.own!.slice(0, -1) : [] }); // better a landmark with fewer twins than no landmark
  throw new Error(`could not lay out sheet ${spec.seed}: biome ${spec.biome}, ${spec.exits} exits${spec.loop ? ', loop' : spec.field ? ', field' : ''}${spec.attractor ? `, ${spec.attractor.id} ${spec.attractor.rev}` : ''}${spec.past ? `, past ${spec.past.stamp.cells.length}` : ''}, twins of ${(spec.kin ?? []).map((k) => k.stamp.cells.length + (k.gone ? ' emptied' : '')).join(' + ') || 'nothing'}. ${Object.entries(why).map(([k, n]) => `${n}x ${k}`).join(', ')}`);
}

/** again >= 0: repeat an earlier layout up to the landmark and do the rest differently each time */
function attempt(spec: SheetSpec, seed: number, tryNo: number, again: number): Sheet {
  const pre = new RNG(hashInts(seed, 1)), load = [...(spec.kin ?? []), ...(spec.past ? [spec.past] : [])].reduce((a, k) => a + k.stamp.cells.length, 0) + (spec.twins ?? 0) * 125 + (spec.attractor ? 90 : 0) + (spec.well ? 120 : 0) + (spec.cabin ? 60 : 0) + (spec.rotor ? 40 : 0) + (spec.head ? 110 : 0) + (spec.shaft || spec.belt ? 60 : 0) + (spec.upside ? 240 : 0) + (spec.plunge ? 160 : 0) + (spec.tier ? 200 : 0), more = Math.min(24, Math.round(load / 30)) + (tryNo > 6 ? 5 : 0) + (tryNo > 16 ? 5 : 0), lead = !!spec.kin?.some((k) => k.lead), vast = pre.chance(BIOMES[spec.biome].vast) || (lead && spec.biome === STUDIO) || !!spec.rotor || !!spec.upside || !!spec.plunge || !!spec.tier, W = spec.w ?? pre.irange(35, 43) + more + (vast ? 9 : 0), H = spec.h ?? pre.irange(35, 43) + more + (vast ? 9 : 0);
  const g = new Gen(W, H, seed); g.guests = spec.guests ?? []; const s = g.s, r = g.r, B = BIOMES[spec.biome];
  s.tags.biome = spec.biome; s.tags.seed = spec.seed; s.tags.seed0 = seed; s.tags.try0 = tryNo;
  const must: number[] = []; // rooms that have to end up reachable
  const doors: (Port & { k: number })[] = []; // openings chosen before there was anything behind them
  const rims: [number, number, number][] = [], rim = (st: Stamp, T: Iso): void => { rims.push(...rimTo(st, T)); };

  // 0. where one walks on the ceiling. It takes the most space, and everything else has to go around it
  const over = spec.upside ? layUpside(g, spec.biome, spec.want) : null; if (spec.upside) {
    if (!over) throw new Retry('nothing to walk on overhead'); s.upside = over; const q = over.ways[0]; let at: [number, number] | undefined;
    if (spec.entry) { const p = spec.entry.outP[0]; must.push(layEntry(g, spec.entry, [2, 2, W - 3, H - 3], (x, z, d) => g.free(x + DX[d], z + DZ[d]), () => inFrontOf(g, q, p), q.floor)); const m = (s.hinges[0] as HingeX).outP[0]; at = [g.X(m.c) + DX[m.d], g.Z(m.c) + DZ[m.d]]; }
    if (!landing(g, spec.biome, q, at)) throw new Retry('way up'); for (const o of over.ways.slice(1)) if (!landing(g, spec.biome, o)) throw new Retry('other way up'); must.push(...over.ways.map((o) => o.room), over.hall);
  }
  // 1. the hinge we came through, other end open
  if (spec.entry && !over) must.push(layEntry(g, spec.entry, [2, 2, W - 3, H - 3], (x, z, d) => { const vx = W / 2 - x, vz = H / 2 - z; return DX[d] * vx + DZ[d] * vz > 4 && Math.max(Math.abs(vx) / W, Math.abs(vz) / H) > 0.22; }));
  // a room with a pool in it that it was not built for. Everything else goes around it
  const dip = spec.plunge ? layPlunge(g, spec.biome, spec.want) : null; if (spec.plunge) { if (!dip) throw new Retry('no space for the water'); s.plunge = dip; must.push(dip.room, dip.hall); }
  if (spec.well) { const w = layWell(g, spec.well); if (!w) throw new Retry('stairwell'); s.well = w; must.push(w.room); }
  if (spec.cabin) { const c = layCabin(g, spec.cabin, spec.biome); if (!c) throw new Retry('lift'); s.cabin = c; must.push(c.room, s.room[inFront(s, c)]); }
  if (spec.shaft) { const id = layDeck(g, spec.biome, spec.shaft); if (id === null) throw new Retry('storey of a shaft'); must.push(id); s.tags.shaft = id; }
  if (spec.tier) { const id = layTier(g, spec.biome, spec.tier); if (id === null) throw new Retry('no space for the stairs'); must.push(id); s.tags.tier = id; }
  if (spec.belt) { const id = layStop(g, spec.biome, spec.belt); if (id === null) throw new Retry('cabins'); must.push(id); s.tags.belt = id; }
  if (spec.head) { const id = layHead(g, spec.biome); if (id === null) throw new Retry('spiral stairs'); must.push(id); s.tags.head = id; }
  interface Job { greet: boolean; c: number; d: number }
  const jobOf = (h: HingeInfo): Job | null => { const p = (h.innerOpen ? (h as HingeX).inP : (h as HingeX).outP)[0], c = p.c + DX[p.d] + DZ[p.d] * W; return s.open[c] ? null : { greet: !h.innerOpen, c, d: p.d }; }; s.tags.jobs = '';
  /** give a fragment of a landmark room (or all of it, without the thing) a room of its own in this sheet */
  const share = (k: KinSpec, greet: Job[], guard: Job[]): void => {
    const st = k.stamp, F = st.room!, up = -F.floor; if (g.stage && !k.gone && Stage.suits(st) && put(k, g.stage)) return; const R = g.room('kin', F.biome, { ...F, floor: 0, light: null, hall: null }); // it may come from another level, but here it is at the bottom of things
    const real = walkIn(st), ends = openEnds(st).filter((e) => real.has(e.o) && Math.abs(e.f + up) <= 32 /* nobody gets from a corridor into what lies lower or higher, wherever one can walk down to it */), door = ends.some((e) => e.o), job = enclosed(F.hall) ? null /* one gets there from behind, wherever that is */ : greet.length && ends.some((e) => !e.o) ? greet.shift()! : door && guard.length ? guard.shift()! : null; let hit: { x: number; z: number; o: number } | null = null;
    const near = (T: Iso): boolean => {
      hit = null; const ox = g.X(job!.c), oz = g.Z(job!.c); let bd = 1e9;
      for (const e of ends) { if (!e.o !== job!.greet) continue; const x = isoCX(T, e.x, e.z), z = isoCZ(T, e.x, e.z), vx = x - ox, vz = z - oz, a = Math.abs(vx) + Math.abs(vz); if (Math.max(Math.abs(vx), Math.abs(vz)) > (job!.greet ? 6 : 5) || vx * DX[job!.d] + vz * DZ[job!.d] < (job!.greet ? 1 : 0) || a >= bd) continue; bd = a; hit = { x, z, o: e.o }; }
      if (!hit) return false; const hx = (hit as { x: number }).x - ox, hz = (hit as { z: number }).z - oz; for (let j = Math.min(0, hz); j <= Math.max(0, hz); j++) for (let i = Math.min(0, hx); i <= Math.max(0, hx); i++) if (!g.free(ox + i, oz + j)) return false; // some corridors wind round their own mouth. And nothing of the fragment may stand between that and the open side
      return !st.cells.some((c) => { const x = isoCX(T, c.x, c.z) - ox, z = isoCZ(T, c.x, c.z) - oz; return Math.abs(x) + Math.abs(z) < (x * DX[job!.d] + z * DZ[job!.d] > 0 ? 2 : 1) || (x >= Math.min(0, hx) && x <= Math.max(0, hx) && z >= Math.min(0, hz) && z <= Math.max(0, hz)); });
    };
    // do not wait for luck: put one of its open sides in front of the corridor, then see whether the rest fits
    const mine = job ? ends.filter((e) => !e.o === job.greet) : [], aim = (): Iso => { const e = r.pick(mine), a = r.irange(job!.greet ? 1 : 0, job!.greet ? 6 : 5), b = r.irange(-5, 5), T: Iso = { k: r.int(4), tx: 0, tz: 0 }; T.tx = g.X(job!.c) + DX[job!.d] * a - DZ[job!.d] * b - isoCX(T, e.x, e.z); T.tz = g.Z(job!.c) + DZ[job!.d] * a + DX[job!.d] * b - isoCZ(T, e.x, e.z); return T; };
    const q = (job && mine.length && g.place(st, R, [3, 3, W - 4, H - 4], 1800, near, aim, up)) || (hit = null, k.eye ? g.place(st, R, [4, 4, W - 5, H - 5], 900, (T) => ahead(k, T).every(([x, z]) => g.free(x, z)), undefined, up) : null) || (k.eye && tryNo < 4 ? null : g.place(st, R, [5, 5, W - 6, H - 6], 700, undefined, undefined, up)); if (!q) { if (tryNo < 5) throw new Retry('kin'); g.rooms[R.id - 1].cells = []; return; }
    const at = hit as { x: number; z: number; o: number } | null; if (k.gone && job && !at && tryNo < 6) throw new Retry('empty room too far'); R.light = rotLight(F.light, q.T); R.hall = moveHall(F.hall, q.T); if (at) s.tags.jobs += job!.greet ? 'e' : 'x'; else s.tags.jobs += '-';
    rim(st, q.T); const seeds = nextDoor(g, R, st, q.T, q.need, q.from, !!at && !job!.greet); if (!seeds.length) seeds.push(...R.cells);
    if (at) { // one room from the corridor's mouth to the fragment
      const N = job!.greet ? R : g.roomAt(at.x, at.z)!, x = g.X(job!.c), z = g.Z(job!.c), e = () => r.irange(0, job!.greet ? 2 : 1);
      g.fillRect(N, [Math.max(2, Math.min(x, at.x) - e()), Math.max(2, Math.min(z, at.z) - e()), Math.min(W - 3, Math.max(x, at.x) + e()), Math.min(H - 3, Math.max(z, at.z) + e())]); if (!isOpen(s, x, z)) throw new Retry('kin mouth'); if (!job!.greet) N.sealed = true;
    }
    if (k.eye) { const [[x, z], [a, b]] = ahead(k, q.T), long = r.irange(4, 7), wide = r.irange(3, 7); g.fillRect(R, g.growRect(a, b, x === a ? wide : long, x === a ? long : wide, R.id)); } // what one sees from a door should be a room
    // the rest of the room is new: a rectangle or two grown out of the fragment's open side
    // (not too much of it: the smaller the new part, the more often people look at nothing but the old one)
    for (let i = 0, n = R.hall ? r.irange(2, 3) : at && job!.greet ? r.irange(0, 1) : r.irange(1, 2); i < n; i++) { const c = r.pick(i === 0 || r.chance(0.5) ? seeds : R.cells.filter((c) => !s.frozen[c]).concat(seeds)); g.fillRect(R, g.growRect(g.X(c), g.Z(c), R.hall ? r.irange(9, 18) : r.irange(4, 8), R.hall ? r.irange(8, 16) : r.irange(4, 7), R.id)); }
    if (at) { // and it has to be reachable from the rest of the sheet through that new part
      const l: Port[] = []; for (const c of R.cells) if (!s.frozen[c]) for (let d = 0; d < 4; d++) { const x = g.X(c), z = g.Z(c); if (g.free(x + DX[d], z + DZ[d], 3) && c + DX[d] + DZ[d] * W !== job!.c) l.push({ x, z, d, room: R.id }); }
      if (!l.length) { if (!job!.greet) throw new Retry('kin back'); } else { const p = r.pick(l); g.ports.push(p); doors.push({ ...p, k: r.chance(0.5) ? E_WIDE : E_DOOR }); }
    }
    link(k, R, q);
  };
  /** T maps the landmark's sheet into this one; the link is stored the other way round */
  const link = (k: KinSpec, R: Room, q: { T: Iso; cells: number[] }): void => {
    const px = isoPX(q.T, k.x / CELL, k.z / CELL) * CELL, pz = isoPZ(q.T, k.x / CELL, k.z / CELL) * CELL;
    s.kins.push({ target: k.target, anchor: k.anchor, lead: k.lead, T: k.target < 0 ? isoMul(q.T, { k: 0, tx: k.ax! - (s.tags.ax as number), tz: k.az! - (s.tags.az as number) }) : q.T, room: R.id, cells: q.cells, x: px, z: pz, yaw: wrapPi(k.yaw + (q.T.k * Math.PI) / 2), gone: k.gone?.map(([x, z]) => g.c(isoCX(q.T, x, z), isoCZ(q.T, x, z))) }); must.push(R.id);
  };

  /** the same where rooms are made: only what is seen of it is there, and that stands in the middle of a hall */
  const put = (k: KinSpec, stage: Stage): boolean => {
    const st = k.stamp, F = st.room!, whole = k.anchor < 0, n0 = g.rooms.length, R = g.room('kin', F.biome, { ...F, floor: 0, light: null, hall: null }), q = g.place(st, R, stage.inner, 2600, (T) => stage.fits(st, T, k.x / CELL, k.z / CELL, whole ? null : k.yaw), undefined, -F.floor);
    if (!q) { g.rooms[R.id - 1].cells = []; if (k.lead && s.kins.some((o) => o.lead)) return true; if (k.lead && tryNo < 12) throw new Retry('stage'); return false; } R.light = rotLight(F.light, q.T); R.hall = moveHall(F.hall, q.T); R.mood = 'stage'; rim(st, q.T); nextDoor(g, R, st, q.T, q.need, q.from, true);
    for (const N of g.rooms.slice(n0)) { const l = N.cells.filter((c) => !s.frozen[c]); if (l.length) { g.erase(l); const x = new Set(l); N.cells = N.cells.filter((c) => !x.has(c)); } N.sealed = true; }
    link(k, R, q); const K = s.kins[s.kins.length - 1]; stage.add(R, q.cells, K.x / CELL, K.z / CELL, K.yaw, !!k.lead, whole); return true;
  };

  // 2. the room you know with something missing: straight in front of whoever arrives. It comes before the landmark, so
  //    that the second pass repeats it exactly
  const empty = spec.kin?.find((k) => k.gone); if (empty) share(empty, s.hinges.map(jobOf).filter((j) => !!j) as Job[], []);
  // 3. the landmark. Usually not far from the way in: arriving somewhere should mean meeting something
  if (spec.attractor) {
    const def = ATTRACTORS[spec.attractor.id]; if (!def) throw new Error('unknown attractor ' + spec.attractor.id);
    const X = spec.own?.find((k) => k.target === BEYOND), Y = spec.past, h0 = s.hinges[0] as HingeX | undefined, m0 = h0 && h0.outP[0], mx = m0 ? g.X(m0.c) + DX[m0.d] : 0, mz = m0 ? g.Z(m0.c) + DZ[m0.d] : 0;
    let ports: { x: number; z: number }[] = []; // cells in front of its doors, relative to its corner
    if (m0 && (tryNo < 4 || tryNo % 2) && !empty && new RNG(hashInts(spec.seed, 6)).chance(0.8)) { const q = new Gen(def.w + 12, def.h + 12, 1); def.build(q, q.room('attractor', def.biome), 6, 6, 0, new RNG(1)); ports = q.ports.filter((p) => p.room === 1).map((p) => ({ x: p.x + DX[p.d] - 6, z: p.z + DZ[p.d] - 6 })); }
    // where does it fit? With a door in front of the corridor if possible, otherwise the closest of a dozen places
    let at: { x: number; z: number; door: { x: number; z: number } | null } | null = null, far = 1e9;
    for (let i = 0, n = 0; i < 400 && n < 14 && !at?.door; i++) {
      let x = r.irange(6, W - def.w - 6), z = r.irange(6, H - def.h - 6), f = true, door: { x: number; z: number } | null = null;
      if (ports.length && i < 340) { door = r.pick(ports); const a = r.irange(1, 6), b = r.irange(-5, 5), d = m0!.d; x = mx + DX[d] * a - DZ[d] * b - door.x; z = mz + DZ[d] * a + DX[d] * b - door.z; if (x < 5 || z < 5 || x + def.w > W - 5 || z + def.h > H - 5 || (mx >= x - 1 && mz >= z - 1 && mx <= x + def.w && mz <= z + def.h)) continue; }
      for (let b = z - 1; b <= z + def.h && f; b++) for (let a = x - 1; a <= x + def.w; a++) if (!g.free(a, b)) { f = false; break; }
      if (!f || (Y && !stampFits(s, Y.stamp, { k: 0, tx: x - Y.ax!, tz: z - Y.az! }, 4))) continue; n++; const d = m0 ? Math.abs(x + def.w / 2 - mx) + Math.abs(z + def.h / 2 - mz) : n; if (door || d < far) { far = d; at = { x, z, door }; }
    }
    if (!at) throw new Retry('attractor');
    {
      const { x, z, door } = at, B = X ?? Y, TX: Iso = { k: 0, tx: B ? x - B.ax! : 0, tz: B ? z - B.az! : 0 }; if (X && (TX.tx || TX.tz)) throw new Error('landmark moved between passes');
      const R = g.room('attractor', def.biome, { quiet: true }); const { rev, turned } = spec.attractor, n0 = s.props.length; g.hung = spec.attractor.hung ?? 0; g.held = spec.attractor.held ?? null; g.stock = spec.attractor.stock ?? null; def.build(g, R, x, z, turned ? (rev >= 1000 ? rev - 1000 : rev + 1000) : rev, new RNG(hashInts(spec.attractor.seed ?? spec.seed, 5)));
      s.tags.ax = x; s.tags.az = z; s.tags.attractor = spec.attractor.id; s.tags.rev = spec.attractor.rev; s.tags.attractorRoom = R.id;
      const own = g.rooms.slice(R.id - 1); // more than one if there is something behind its walls
      if (spec.attractor.dye) { for (const Q of own) { Q.dye = spec.attractor.dye; for (const c of Q.cells) s.dye[c] = Q.dye; } steep(s); }
      for (const Q of own) for (const c of Q.cells) { s.frozen[c] = 1; for (let d = 0; d < 4; d++) if (!isOpen(s, g.X(c) + DX[d], g.Z(c) + DZ[d]) && !g.ports.some((p) => g.c(p.x, p.z) === c && p.d === d)) setEdge(s, g.X(c), g.Z(c), d, E_WALL); }
      if (spec.attractor.fell !== undefined) topple(g, R, n0, x, z, def.w, def.h, spec.attractor.fell, new RNG(hashInts(spec.attractor.seed ?? spec.seed, 58)));
      if (B) { const q = applyStamp(s, B.stamp, TX, R.id); g.hold(B.stamp, TX); nextDoor(g, R, B.stamp, TX, q.need, q.from); rim(B.stamp, TX); }
      if (door) { // whatever is behind that door reaches as far as the corridor we came out of
        const px = x + door.x, pz = z + door.z, N = g.roomAt(px, pz) ?? g.room('room', spec.biome); if (N.kind === 'attractor' || N.kind === 'hinge') throw new Retry('landmark door'); const e = () => r.irange(0, 2);
        if (!isOpen(s, px, pz)) for (const p of g.ports) if (p.room === R.id && Math.abs(p.x + DX[p.d] - px) + Math.abs(p.z + DZ[p.d] - pz) <= 2 && g.free(p.x + DX[p.d], p.z + DZ[p.d])) g.open(N, p.x + DX[p.d], p.z + DZ[p.d]);
        g.fillRect(N, [Math.max(2, Math.min(mx, px) - e()), Math.max(2, Math.min(mz, pz) - e()), Math.min(W - 3, Math.max(mx, px) + e()), Math.min(H - 3, Math.max(mz, pz) + e())]); if (!isOpen(s, mx, mz)) throw new Retry('landmark mouth');
      }
      g.ports = g.ports.filter((p) => !own.some((Q) => Q.id === p.room) || !isOpen(s, p.x + DX[p.d], p.z + DZ[p.d]));
      for (const Q of own) must.push(Q.id); s.tags.near = door ? 1 : 0;
    }
  }
  if (again >= 0) { r.reseed(hashInts(seed, 555, again)); tryNo = again; }
  // 4. ways out
  for (let i = 0; i < spec.exits; i++) { const h = g.makeHinge(spec.biome); if (h) must.push(s.room[h.cells[0]]); }
  if (s.hinges.filter((h) => h.innerOpen).length < Math.min(2, spec.exits)) throw new Retry('exits');

  // 5. rooms that share a fragment with a landmark. They belong where people pass through: one behind the way in,
  //    the others in front of the ways out, so that the shared door is the one you have to face in order to leave
  const jobs = s.hinges.map(jobOf).filter((j) => !!j) as Job[], greet = jobs.filter((j) => j.greet), guard = r.shuffle(jobs.filter((j) => !j.greet));
  const arrive: Job[] = !spec.attractor ? [] : r.shuffle(g.ports.filter((p) => p.room === s.tags.attractorRoom)).map((p) => ({ greet: true, c: g.c(p.x + DX[p.d], p.z + DZ[p.d]), d: p.d })).filter((j) => !s.open[j.c]);
  if (vast && spec.biome === STUDIO && !g.rooms.some((R) => R.hall) && (lead || (spec.want?.length ? spec.want.includes('stage') && (spec.want.length < 2 || r.chance(0.45)) : r.chance(0.45)))) { g.stage = Stage.find(g, lead ? 16 : 0); if (!g.stage && lead && tryNo < 12) throw new Retry('no stage'); }
  for (const k of [...(spec.kin ?? []), ...(spec.own ?? [])]) if (k.target !== BEYOND && k !== empty) share(k, k.lead && arrive.length ? arrive : greet, guard);
  if (g.stage) { const V = g.stage; V.more(4 + r.int(2), 1); must.push(V.fill({ ...DRY, kind: 'stage', px: 6, pz: 6 }).id); }
  let wide: Room | null = null; if (vast && !over && !g.rooms.some((R) => R.hall)) { const V = openHall(g, spec.biome, spec.want); if (V) tunnels(g, V); wide = V; }
  let spots: Iso[] = []; if (spec.rotor) { // in one of the hall's walls, but which one is only known when there is something in the hall
    if (wide && !enclosed(wide.hall)) spots = keep(g, wide); if (spots.length > 2) must.push(wide!.id); else { const o = layRotor(g, spec.rotor, spec.biome); if (!o) throw new Retry('round door'); s.rotor = o; must.push(o.room, o.front); }
  }
  for (const p of s.props) p.fixed = true; // everything so far belongs to a hinge, the landmark or a shared fragment

  // 6. circulation
  const outside = (p: Port) => g.c(p.x + DX[p.d], p.z + DZ[p.d]);
  if (r.chance(B.spine) && g.ports.length > 1) {
    const w = r.weighted(B.spineW), R = g.room('corridor', spec.biome), byRoom = new Map<number, Port[]>(); for (const p of g.ports) { const a = byRoom.get(p.room * 8 + p.d); if (a) a.push(p); else byRoom.set(p.room * 8 + p.d, [p]); }
    const groups = [...byRoom.values()], start = groups[0]; for (const p of start) g.open(R, p.x + DX[p.d], p.z + DZ[p.d]);
    for (const gr of groups.slice(1)) route(g, R, gr.map(outside), w);
    if (R.cells.length > 8) must.push(R.id);
  }
  // 7. every port gets a room behind it
  const size = (biome: number) => { const q = r.weighted(BIOMES[biome].sizes); const w = r.irange(q[0], q[1]), h = r.irange(q[2], q[3]); return { w: r.chance(0.5) ? w : h, h: 0, a: w, b: h, kind: q[4], min: Math.min(q[0], q[2]) }; };
  for (const p of g.ports) {
    const o = outside(p), x = g.X(o), z = g.Z(o); if (isOpen(s, x, z)) continue;
    // extend whoever already owns the neighbouring half of a wide opening
    const mate = g.ports.find((q) => q !== p && q.room === p.room && q.d === p.d && Math.abs(q.x - p.x) + Math.abs(q.z - p.z) === 1 && isOpen(s, q.x + DX[q.d], q.z + DZ[q.d]));
    if (mate) { const R = g.roomAt(mate.x + DX[mate.d], mate.z + DZ[mate.d])!; if (R.kind !== 'hinge' && g.free(x, z)) { g.open(R, x, z); continue; } }
    if (!g.free(x, z)) throw new Retry('port');
    const q = size(spec.biome), R = g.room(q.kind, spec.biome), flip = r.chance(0.5);
    for (const m of g.ports) if (m.room === p.room && m.d === p.d) { const c = outside(m); if (g.free(g.X(c), g.Z(c)) && Math.abs(g.X(c) - x) + Math.abs(g.Z(c) - z) <= 3) g.open(R, g.X(c), g.Z(c)); }
    g.fillRect(R, g.growRect(x, z, flip ? q.a : q.b, flip ? q.b : q.a, R.id));
  }
  for (const p of doors) { const n = outside(p); if (s.open[n] && !s.frozen[n]) { setEdge(s, p.x, p.z, p.d, p.k); g.join(p.room, s.room[n]); } }
  // a fragment may show a place that lies lower or higher, but not how to get there
  for (const N of stranded(g)) if (!flight(g, spec.biome, size, { from: N, to: 0 }) && tryNo < 8) throw new Retry('no stairs');
  if (spec.biome === STORAGE) units(g, true, spec.kept, spec.today);
  // 8. fill what is left, but not all of it: a place should be something you can get to know and get out of
  const total = (W - 4) * (H - 4), dead = new Set<number>(), enough = Math.min(B.fill * total, pre.irange(560, 760) + load * 0.55 + g.rooms.reduce((a, R) => a + (R.hall ? R.cells.length * 0.6 : 0), 0));
  let ups = 0; for (let i = 0; i < 3; i++) if (r.chance(LEVELS[spec.biome])) ups++; const going = MOVING[spec.biome] ?? 0;
  for (let it = 0; it < 260; it++) {
    if (ups && it % 4 === 3) { ups--; if (!going || !r.chance(going) || !flight(g, spec.biome, size, { run: true })) flight(g, spec.biome, size); }
    let n = 0; const fr: number[] = [];
    for (let z = 2; z < H - 2; z++) for (let x = 2; x < W - 2; x++) { const c = g.c(x, z); if (s.open[c]) { n++; continue; } if (dead.has(c)) continue; for (let d = 0; d < 4; d++) { const q = g.c(x + DX[d], z + DZ[d]); if (s.open[q] && !s.frozen[q]) { fr.push(c); break; } } }
    if (n > enough || !fr.length) break;
    const c = r.pick(fr), biome = r.chance(0.94) ? spec.biome : r.int(BIOMES.length), q = size(biome), flip = r.chance(0.5);
    // it is as high as one of its neighbours, or there could be no door between them
    const by = [0, 1, 2, 3].map((d) => c + DX[d] + DZ[d] * W).filter((n) => s.open[n] && !s.frozen[n] && !s.tilt[n]).map((n) => g.rooms[s.room[n] - 1]).filter((q) => q.kind !== 'stairs'); if (!by.length) { dead.add(c); continue; }
    let rc = g.growRect(g.X(c), g.Z(c), flip ? q.a : q.b, flip ? q.b : q.a), a = rc[2] - rc[0] + 1, b = rc[3] - rc[1] + 1, kind = q.kind;
    if (Math.min(a, b) < q.min || (kind === 'hall' && a * b < 40)) { if (Math.min(a, b) >= 2 && a * b >= 6) kind = a * b < 9 ? 'closet' : Math.max(a, b) > 2.6 * Math.min(a, b) ? 'passage' : 'small'; else { dead.add(c); continue; } }
    const R = g.room(kind, biome, { floor: r.pick(by).floor }); if (kind === 'closet' && R.ceil > 300) R.ceil = 255; g.fillRect(R, rc);
    if (kind !== 'passage' && kind !== 'closet' && r.chance(0.38)) { const e = r.pick(R.cells); rc = g.growRect(g.X(e), g.Z(e), r.irange(3, 9), r.irange(3, 9), R.id); g.fillRect(R, rc); }
    const nb = [...g.shared(R)].filter(([id]) => g.rooms[id - 1].kind !== 'attractor'); if (nb.length) { const pick = r.weighted(nb.map(([id, l]) => [[id, l], Math.min(l.length, 6)] as const)); g.connect(R, g.rooms[pick[0] - 1], pick[1]); }
  }
  // 9. one connected place, then some redundancy so there is more than one way round
  for (let pass = 0; pass < 6; pass++) { let ch = false; for (const R of g.rooms) { if (!R.cells.length || R.kind === 'hinge') continue; for (const [id, l] of g.shared(R)) if (g.find(id) !== g.find(R.id)) { g.connect(R, g.rooms[id - 1], l); ch = true; } } if (!ch) break; }
  for (let i = 0; i < 9 && bridge(g, spec.biome); i++);
  for (const R of g.rooms) { if (!R.cells.length) continue; for (const [id, l] of g.shared(R)) if (id > R.id && !g.isLinked(id, R.id) && l.length >= 2 && r.chance(B.loops)) g.connect(R, g.rooms[id - 1], l); }
  if (spec.biome === STORAGE) units(g, false);
  // 10. insides
  for (const R of [...g.rooms]) if (R.cells.length) g.interior(R);
  if (spec.rotor && !s.rotor) { const o = layRotor(g, spec.rotor, spec.biome, wide, spots); if (!o) throw new Retry('nowhere for the round door'); s.rotor = o; must.push(o.room); }
  s.tags.rims = `${rims.length} ${corners(g, rims)}`; detour(g, must);
  // 11. anything unreachable is not a place
  const start = prune(g, must); if (over) lintels(g, over);
  for (const R of g.rooms) if (R.kind !== 'hinge' && R.kind !== 'attractor' && R.cells.length) g.lights(R); if (dip) overhead(g, dip);
  even(g); decorate(g, spec); makeWay(g, start); if (over) fallen(g, over);
  if (spec.drift) { const l = spec.drift.map((d) => applyDrift(g, d).join('+')); s.tags.drift = l[l.length - 1] ?? ''; if (l.some((q) => q.includes('thaw'))) s.tags.thaw = 1; }
  for (const f of g.after) f(); if (g.rooms.some((R) => R.hall?.kind === 'sun') && !s.props.some((p) => p.type === 'bigsun')) throw new Retry('no sun'); steep(s); doze(g); glow(s); { const no = amiss(s); if (no) throw new Retry(no); }
  // 12. bookkeeping
  for (const R of g.rooms) if (R.cells.length) s.rooms.push(info(g, R));
  shade(s); pickSpawn(g); level(s);
  if (spec.start && spec.attractor) { const n = s.props.find((p) => p.type === 'note' && p.p.i === ATTRACTORS[spec.attractor!.id].note && s.room[Math.floor(p.z / CELL) * W + Math.floor(p.x / CELL)] === s.tags.attractorRoom); if (n) { const a = (n.yaw * Math.PI) / 180; s.spawn = { x: n.x + Math.sin(a) * 0.72, z: n.z - Math.cos(a) * 0.72, yaw: wrapPi(a + Math.PI), pitch: -0.15 }; } } // near enough to read it
  return s;
}

/**
 * A fragment may show a bit of whatever was behind the landmark's doors. Give those cells rooms of their own again
 * and let them lead somewhere. Returns the cells the fragment's room itself has to continue into.
 */
export const info = (g: Gen, R: Room): Sheet['rooms'][number] => { const [x0, z0, x1, z1] = g.bounds(R); return { id: R.id, kind: R.kind, biome: R.biome, x0, z0, x1, z1, area: R.cells.length, wm: R.wm, fm: R.fm, cm: R.cm, dye: R.dye, ceil: R.ceil, floor: R.floor, light: R.light, hall: R.hall, foreign: R.foreign, mood: R.mood, ...(g.units.length ? { kept: g.units.find((u) => u.room === R.id) } : {}) }; };
/** everything that stands in a room that has been washed has been washed as well */
/** the line that water has left is at the same height all over a room, whatever the floor does */
export function even(g: Gen): void { const s = g.s; for (const R of g.rooms) if (R.dye && R.dye >= 8) for (const c of R.cells) if (!s.frozen[c]) s.dye[c] = deeper(R.dye, R.floor - s.floorH[c]) ?? 0; }
/** and how high that is (m), if nobody has said so already */
export function level(s: Sheet): void { if (s.tags.tide !== undefined) return; let c = s.dye.findIndex((d, i) => d >= 8 && !(s.floorH[i] % 4)); if (c < 0) c = s.dye.findIndex((d) => d >= 8); if (c >= 0) s.tags.tide = (s.floorH[c] + (s.dye[c] - 8) * 4) / 100; }
export function steep(s: Sheet): void { for (const p of s.props) { const d = p.fixed || p.p.dye ? 0 : s.dye[Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL)]; if (d) { p.p = { ...p.p, dye: Math.min(3, d) }; p.id = propHash(p.type, p.seed, p.p); } } }
export function nextDoor(g: Gen, R: Room, st: Stamp, T: Iso, need: number[], from: number[], tight = false): number[] {
  const s = g.s, r = g.r, by = new Map<number, Room>(), inside: number[] = [];
  for (const c of st.cells) {
    if (!c.o) continue; const i = g.c(isoCX(T, c.x, c.z), isoCZ(T, c.x, c.z)); let N = by.get(c.o);
    if (!N) { const F = st.next[c.o], floor = F.floor + (T.ty ?? 0), h = moveHall(F.hall, T); N = g.room('nextdoor', F.biome, { ...F, floor, light: rotLight(F.light, T), hall: h && floor && h.water ? { ...h, water: '' } : h }); by.set(c.o, N); } s.room[i] = N.id; N.cells.push(i); // (no water up there: all of it is at the same height)
  }
  if (by.size) R.cells = R.cells.filter((c) => s.room[c] === R.id);
  // some of them can only be looked into from here, or something stands in the doorway. They need another way in, like any other room
  const bl = solid(s, s.props), near = new Map([...by.values()].map((N) => [N.id, N])); for (const N of [R, ...near.values()]) for (const c of N.cells) for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * g.W; if (!s.open[n] || s.room[n] === N.id || (s.room[n] !== R.id && !near.has(s.room[n])) || !onFoot(getEdge(s, g.X(c), g.Z(c), d)) || Math.abs(ledge(s, c, d)) > 32 || bl[c] & 1 || barred(bl, c, d, n)) continue; g.join(s.room[n], N.id); }
  // stairs that are only seen in part: beside what one sees they go on as they are, and where they arrive there is a room as high as that
  const landing = new Map<string, Room>(), beside = new Set<number>(), N = need.map((_, i) => g.rooms[s.room[from[i]] - 1]), side = need.map((c, i) => [0, 1, 2, 3].find((q) => from[i] + DX[q] + DZ[q] * g.W === c)!), order = need.map((_, i) => i).sort((a, b) => Number(!!s.tilt[from[b]] && !!((slopeDir(s.tilt[from[b]]) ^ side[b]) & 1)) - Number(!!s.tilt[from[a]] && !!((slopeDir(s.tilt[from[a]]) ^ side[a]) & 1)));
  for (const i of order) {
    const c = need[i], a = from[i], t = s.tilt[a], x = g.X(c), z = g.Z(c); if ((t || N[i].floor) && g.mouth(x, z)) throw new Retry('kin need'); if (!t) { if (!g.open(N[i], x, z)) throw new Retry('kin need'); if (N[i] === R) inside.push(c); continue; }
    if ((slopeDir(t) ^ side[i]) & 1) { if (!g.open(N[i], x, z)) throw new Retry('kin need'); s.tilt[c] = t; s.floorH[c] = s.floorH[a]; s.ceilH[c] = s.ceilH[a]; beside.add(c); continue; }
    if (s.open[c] && s.room[c] === N[i].id) continue; const f = s.floorH[a] + (slopeDir(t) === side[i] ? slopeRise(t) : 0), key = N[i].id + ' ' + f; let L = landing.get(key); if (!L) { L = g.room('nextdoor', N[i].biome, { dye: deeper(N[i].dye, N[i].floor - f), wm: N[i].wm, fm: N[i].fm, cm: N[i].cm, ceil: N[i].ceil, floor: f }); landing.set(key, L); } if (!g.open(L, x, z)) throw new Retry('kin need'); g.join(L.id, N[i].id); N[i] = L;
  }
  need.forEach((c, i) => {
    if (N[i] === R || tight || beside.has(c)) return; const d = [0, 1, 2, 3].find((q) => from[i] + DX[q] + DZ[q] * g.W === c)!, long = N[i].hall ? r.irange(9, 16) : r.irange(4, 9), wide = N[i].hall ? r.irange(8, 14) : r.irange(2, 5);
    g.mind = N[i].floor !== 0; g.fillRect(N[i], g.growRect(g.X(c), g.Z(c), d & 1 ? long : wide, d & 1 ? wide : long, N[i].id)); g.mind = false;
  });
  return inside;
}

/**
 * Around a fragment that came from somewhere else, walls have to end where they ended there, and nowhere else: that much
 * of them can be seen. What decides it lies between cells that are still free to change. Returns how many could not be helped.
 */
export function corners(g: Gen, rims: [number, number, number][]): number {
  const s = g.s; let left = 0;
  const set = (x: number, z: number, i: number, k: number): void => { if (i === 0) setEdge(s, x, z - 1, 3, k); else if (i === 3) setEdge(s, x - 1, z, 0, k); else setEdge(s, x, z, i === 1 ? 0 : 3, k); };
  /** can one still walk from cell a to cell b? */
  const way = (a: number, b: number): boolean => {
    const seen = new Set([a]), q = [a]; while (q.length) { const c = q.pop()!; if (c === b) return true; for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * g.W, e = getEdge(s, g.X(c), g.Z(c), d); if (seen.has(n) || !s.open[n] || (e !== E_OPEN && e !== E_WIDE && e !== E_DOOR) || Math.abs(ledge(s, c, d)) > 32) continue; seen.add(n); q.push(n); } }
    return false;
  };
  for (const [x, z, v] of rims) {
    if (postAt(s, x, z) === v) continue;
    const at = about(s, x, z), k = spokes(s, x, z), mine = [0, 1, 2, 3].filter((i) => !s.frozen[at[i]] && !s.frozen[at[(i + 1) & 3]]);
    if (v > 1) { for (const i of mine) { if (postAt(s, x, z) === v || k[i] !== E_OPEN) continue; for (const e of [E_HALF, E_LOWHALF]) { set(x, z, i, e); if (postAt(s, x, z) === v && way(at[i], at[(i + 1) & 3])) break; set(x, z, i, E_OPEN); } } // a wall one can look over
    } else if (v) { // one more piece of wall, or if that would cut something off, a doorway
      for (const i of mine) { const a = at[i], b = at[(i + 1) & 3]; if (s.floorH[a] !== s.floorH[b] || s.tilt[a] || s.tilt[b] || postAt(s, x, z) === 1) continue; set(x, z, i, E_WALL); if (!way(a, b)) set(x, z, i, Math.min(s.ceilH[a], s.ceilH[b]) - s.floorH[a] < 235 ? E_OPEN : k[(i + 2) & 3] === E_WIDE ? E_DOOR : E_WIDE); }
    } else for (const i of mine) { // let through what comes from the other side
      const a = at[i], b = at[(i + 1) & 3], u = (i + 2) & 3; if (mine.includes(u)) continue;
      for (const [c, o] of [[a, b], [b, a]]) if (!s.open[c]) { const n = s.open[o] ? o : at[(i + (c === a ? 3 : 2)) & 3], R = s.open[n] ? g.rooms[s.room[n] - 1] : null; if (R && R.kind !== 'hinge' && R.kind !== 'attractor' && g.free(g.X(c), g.Z(c)) && goesOn(R.hall, g.X(c), g.Z(c))) g.open(R, g.X(c), g.Z(c)); }
      if (!s.open[a] || !s.open[b] || s.tilt[a] || s.tilt[b] || Math.abs(s.floorH[a] - s.floorH[b]) > 32) continue; const A = s.room[a], B = s.room[b]; if (A !== B && (g.rooms[A - 1].sealed || g.rooms[B - 1].sealed)) continue;
      set(x, z, i, k[u]); if (A !== B) g.join(A, B);
    }
    if (postAt(s, x, z) !== v) left++;
  }
  return left;
}

/** the same as `ledge`, for the cells of a fragment */
function step(a: Stamp['cells'][number], b: Stamp['cells'][number], d: number): number {
  const at = (c: Stamp['cells'][number], i: number): number => c.f + (c.t && (i === slopeDir(c.t) || i === ((slopeDir(c.t) + 1) & 3)) ? slopeRise(c.t) : 0), l = at(b, (d + 3) & 3) - at(a, d), r = at(b, (d + 2) & 3) - at(a, (d + 1) & 3); return Math.abs(l) > Math.abs(r) ? l : r;
}
/** which of the rooms a fragment shows can be walked into without leaving it? 0, its own, and those next door that are not just behind a window, two doors down, or a shop with its counter in the doorway */
const walked = new WeakMap<Stamp, Set<number>>();
function walkIn(st: Stamp): Set<number> {
  const known = walked.get(st); if (known) return known; const w = Math.max(...st.cells.map((c) => c.x)) + 2, h = Math.max(...st.cells.map((c) => c.z)) + 2, s = { w, h, open: new Uint8Array(w * h), floorH: new Int16Array(w * h), tilt: new Int32Array(w * h) } as unknown as Sheet; for (const c of st.cells) { const i = c.z * w + c.x; s.open[i] = 1; s.floorH[i] = c.f; s.tilt[i] = c.t; }
  const bl = solid(s, st.props), at = new Map(st.cells.map((c) => [c.z * w + c.x, c])), q = [...at.keys()].filter((i) => !at.get(i)!.o && !(bl[i] & 1)), seen = new Set(q);
  while (q.length) { const i = q.pop()!, c = at.get(i)!; for (let d = 0; d < 4; d++) { const k = i + DX[d] + DZ[d] * w, n = at.get(k); if (n && !seen.has(k) && Math.abs(n.x - c.x) < 2 && onFoot(c.e[d]) && Math.abs(step(c, n, d)) <= 32 && !barred(bl, i, d, k)) { seen.add(k); q.push(k); } } }
  const o = new Set([0, ...[...seen].map((i) => at.get(i)!.o)]); walked.set(st, o); return o;
}

/** where a fragment goes on: cells just outside its open sides, in its own coordinates. o as in StampCell, f: how high the floor will be there, see nextDoor (no number: beside a slope) */
function openEnds(st: Stamp): { x: number; z: number; o: number; f: number }[] {
  const own = new Set(st.cells.map((c) => c.x * 4096 + c.z)), o: { x: number; z: number; o: number; f: number }[] = [];
  for (const c of st.cells) for (let d = 0; d < 4; d++) if (c.e[d] !== E_WALL && !own.has((c.x + DX[d]) * 4096 + c.z + DZ[d])) o.push({ x: c.x + DX[d], z: c.z + DZ[d], o: c.o, f: !c.t ? (c.o ? st.next[c.o] : st.room!).floor : (slopeDir(c.t) ^ d) & 1 ? NaN : c.f + (slopeDir(c.t) === d ? slopeRise(c.t) : 0) }); return o;
}

/** lay the hinge the player will arrive through */
export function layEntry(g: Gen, e: EntrySpec, win: [number, number, number, number], ok: (x: number, z: number, d: number) => boolean, aim?: () => Iso, /** the floor it leads to (cm) */ base = 0): number {
  const s = g.s, st: Stamp = { ...e.stamp, rim: [], cells: e.stamp.cells.map((c) => ({ ...c, e: [...c.e] })) }, at = (p: PortSpec) => st.cells.find((c) => c.x === p.x && c.z === p.z)!;
  for (const p of e.inP) at(p).e[p.d] = E_WALL; for (const p of e.outP) at(p).e[p.d] = p.k;
  const R = g.room('hinge', e.stamp.room!.biome, { quiet: true, light: null }), p0 = e.outP[0], q = g.place(st, R, win, 900, (T) => ok(isoCX(T, p0.x, p0.z), isoCZ(T, p0.x, p0.z), (p0.d + T.k) & 3), aim, base - at(p0).f); // wherever that corridor leads up or down to, there it is the ground floor
  if (!q) throw new Retry('entry');
  const T = q.T, m = (x: number, z: number) => g.c(isoCX(T, x, z), isoCZ(T, x, z)), pg = new Map(e.prog.map(([x, z, v]) => [m(x, z), v])), f = (p: PortSpec) => ({ c: m(p.x, p.z), d: (p.d + T.k) & 3, k: p.k });
  const h: HingeX = { cells: q.cells, closed: e.closed.map(([x, z]) => m(x, z)), prog: q.cells.map((c) => pg.get(c)!), innerOpen: false, key: e.key, T, inP: e.inP.map(f), outP: e.outP.map(f) };
  s.hinges.push(h); for (const p of h.outP) g.ports.push({ x: g.X(p.c), z: g.Z(p.c), d: p.d, room: R.id });
  return R.id;
}

/** corridors without an end, per area: how often one is level, how often it is a staircase, how often a ramp */
export const STRAIGHT: Record<number, readonly [number, number, number]> = { [LOBBY]: [0, 1, 0], [OFFICE]: [2, 1, 0], [POOLS]: [0, 0, 1], [HOTEL]: [3, 1, 1.5], [UTILITY]: [1, 2, 0], [CLINIC]: [2, 0, 1], [HOME]: [0, 2, 0], [MALL]: [0, 1, 0.5], [PARKING]: [0, 0.5, 1], [SCHOOL]: [2, 2, 0], [STREET]: [3, 0.6, 1], [NIGHT]: [3, 0.6, 1], [AIRPORT]: [3, 0.6, 1], [METRO]: [3, 1.2, 0], [CINEMA]: [3, 1, 0.6], [STUDIO]: [2, 1.4, 0.6], [MUSEUM]: [2.4, 1.6, 0.8], [WEATHER]: [2.4, 1, 1.2], [STORAGE]: [3, 0.6, 1] };
/** and how often it is stairs that go by themselves */
export const RUNNING: Record<number, number> = { [METRO]: 3.4, [MALL]: 1.1, [AIRPORT]: 1.6, [CINEMA]: 0.6, [STREET]: 0.6, [NIGHT]: 0.6, [OFFICE]: 0.5, [MUSEUM]: 0.5 };
/** can the long stairs that go by themselves be there? */
export const runs = (biome: number): boolean => !!RUNNING[biome];
/** what the next one is like: nothing for a level one. more: how much more often than usual it is one of those */
export function straight(biome: number, r: RNG, more = 1): SheetSpec['climb'] {
  { const [a, b, c] = STRAIGHT[biome], n = (RUNNING[biome] ?? 0) * more; if (n && r.chance(n / (a + b + c + n))) return { steps: 0, rise: RISE, sign: r.chance(0.62) ? -1 : 1, run: 1 }; } // mostly down
  const [flat, stairs, ramp] = STRAIGHT[biome], kind = r.weighted([[0, flat], [1, stairs], [2, ramp]] as const); if (!kind) return undefined; const sign = r.chance(0.65) ? 1 : -1; return kind === 1 ? { ...r.pick([{ steps: 4, rise: 60 }, { steps: 4, rise: 68 }, { steps: 3, rise: 45 }]), sign } : { steps: 0, rise: r.pick([16, 20, 24]), sign };
}
/**
 * A straight corridor made of identical stretches. Walking down it, the view ahead repeats after every one of them,
 * so the player can be put back by that much for as long as they keep looking ahead. The way they came in
 * never gets further away than it was at the start. If they insist, it ends.
 * Where it climbs, every stretch is a storey: a landing and a flight of stairs, and they are put back by a storey as well.
 */
function loopSheet(spec: SheetSpec, seed: number, tryNo: number): Sheet {
  const up = spec.climb, run = !!up?.run, deep = run && spec.biome === METRO, wide = deep ? 5 : run ? 3 : 2, LAND = run ? 4 : 0, flight = up ? (up.steps ? 8 : 10) : 0, PERIOD = up?.steps ? 10 : up ? 10 : 8, lead = PERIOD - flight, HEAD = 30, REP = run ? 9 : up ? 11 : 13, N = PERIOD * REP + (run ? 2 * LAND + 1 : 0), TAIL = 26, W = 34, H = HEAD + N + TAIL, g = new Gen(W, H, seed), s = g.s, r = g.r, must: number[] = [], B = BIOMES[spec.biome]; void tryNo;
  s.tags.biome = spec.biome; s.tags.seed = spec.seed; const cx = deep ? 14 : run ? 15 : 16, mid = cx + (wide >> 1) - (wide & 1 ? 0 : 1);
  // the straight goes in first, everything else has to find its way to it
  const R = g.room('corridor', spec.biome, { quiet: true }), open = isSky(R.cm), day = isDay(R.cm); if (open) R.ceil = 330; else if (R.ceil > 285) R.ceil = spec.biome === AIRPORT ? 285 : 255; const train = spec.biome === METRO && !up; if (train) { R.wm = M.carWall; R.fm = M.carFloor; R.cm = M.carCeil; R.ceil = 230; }
  if (deep) { R.wm = M.metroW; R.ceil = 450; } else if (run) R.ceil = 330;
  for (let z = HEAD; z < HEAD + N; z++) for (let i = 0; i < wide; i++) g.open(R, cx + i, z);
  /** how high it is after so many cells */
  const storey = up ? up.sign * up.rise * flight : 0, high = (o: number): number => (run ? up!.sign * up!.rise * Math.max(0, Math.min(PERIOD * REP + 1, o - LAND)) : up ? Math.floor(o / PERIOD) * storey + up.sign * up.rise * Math.max(0, (o % PERIOD) - lead) : 0);
  if (run) for (const c of R.cells) { const o = g.Z(c) - HEAD, a = high(o), b = high(o + 1); s.floorH[c] = Math.min(a, b); s.ceilH[c] = s.floorH[c] + R.ceil; if (a !== b) s.tilt[c] = slope(up!.sign > 0 ? 2 : 0, up!.rise, 0, up!.rise); if (a !== b || (up!.sign > 0 ? high(o - 1) !== a : high(o + 2) !== b)) s.floorH[c] -= UNDER; }
  else if (up) for (const c of R.cells) { const o = g.Z(c) - HEAD, q = o % PERIOD, a = high(o), b = high(o) + (q < lead ? 0 : up.sign * up.rise); s.floorH[c] = Math.min(a, b); s.ceilH[c] = s.floorH[c] + R.ceil; if (q >= lead) s.tilt[c] = slope(up.sign > 0 ? 2 : 0, up.rise, up.steps, up.rise, up.steps > 0 && q === (up.sign > 0 ? PERIOD - 1 : lead)); }
  for (const c of R.cells) { for (let d = 0; d < 4; d++) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (!isOpen(s, x, z)) setEdge(s, g.X(c), g.Z(c), d, E_WALL); } s.frozen[c] = 1; }
  if (spec.entry) must.push(layEntry(g, spec.entry, [3, 3, W - 4, HEAD - 4], (x, z, d) => z + DZ[d] * 3 < HEAD - 3 && z < HEAD - 3 && Math.abs(x - cx) < 14));
  const saveH = g.H; g.H = HEAD - 1; for (let i = 0; i < 2; i++) { const h = g.makeHinge(spec.biome); if (h) must.push(s.room[h.cells[0]]); } g.H = saveH;
  // the far end: one more way out, for the stubborn
  let far: HingeInfo | null = null; for (let i = 0; i < 40 && !far; i++) { const n0 = g.ports.length, h = g.makeHinge(spec.biome, 6, high(N)); if (!h) continue; if (h.cells.every((c) => g.Z(c) > HEAD + N + 1)) far = h; else { g.erase(h.cells); s.hinges.pop(); g.ports.length = n0; g.rooms[g.rooms.length - 1].cells = []; const inside = new Set(h.cells); s.props = s.props.filter((p) => !inside.has(Math.floor(p.z / CELL) * W + Math.floor(p.x / CELL))); } }
  for (const c of R.cells) for (let d = 0; d < 4; d++) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (!isOpen(s, x, z)) setEdge(s, g.X(c), g.Z(c), d, E_WALL); }
  if (s.hinges.length < (spec.entry ? 2 : 1)) throw new Retry('loop exits');
  // an ordinary bit of corridor joins the ways in to the head of the straight
  const low = run ? 270 : R.ceil, gate = deep ? [mid - 1, mid, mid + 1] : run ? [mid, mid + 1] : [cx, cx + 1], A = g.room('corridor', spec.biome, { wm: R.wm, fm: R.fm, cm: R.cm, ceil: low }); for (const x of gate) { g.open(A, x, HEAD - 1); setEdge(s, x, HEAD, 0, E_WIDE); } g.join(A.id, R.id);
  const outside = (p: Port) => g.c(p.x + DX[p.d], p.z + DZ[p.d]), group = (f: (p: Port) => boolean) => { const m = new Map<number, number[]>(); for (const p of g.ports) if (f(p)) { const k = p.room * 8 + p.d, l = m.get(k); if (l) l.push(outside(p)); else m.set(k, [outside(p)]); } return [...m.values()]; };
  for (const t of group((p) => p.z < HEAD)) route(g, A, t, 2); must.push(A.id, R.id);
  if (far) { const Z = g.room('corridor', spec.biome, { wm: R.wm, fm: R.fm, cm: R.cm, ceil: low, floor: high(N) }); const e = HEAD + N; for (const x of gate) { g.open(Z, x, e); setEdge(s, x, HEAD + N - 1, 2, run ? E_WIDE : E_DOOR); } g.join(Z.id, R.id); for (const t of group((p) => p.z > HEAD + N)) route(g, Z, t, 2); must.push(Z.id); g.lights(Z); g.more(Z); }
  // furnish one stretch, repeat it
  const lamp = r.weighted(B.light.type), I = r.range(B.light.int[0], B.light.int[1]), num = 7, dc = r.pick([0xc9a67c, 0xb7a88c, 0xa98a62]), hotel = spec.biome === 3; R.light = { px: PERIOD / 2, pz: PERIOD / 2, ox: cx, oz: HEAD + 1, type: day ? 'skyglow' : open ? DIM.type : lamp, rot: 90, int: day ? SKY : open ? DIM.int : I, col: day ? 8 : open ? DIM.col : B.light.col };
  const hang = (z: number): void => { if (open && !day) g.fixture(R, DIM.type, cx + 1, z, 90, DIM.int, 1, { c: DIM.col }); else if (open) g.fixture(R, 'skyglow', cx + 1, z, 90, SKY, 1, { w: (PERIOD / 2) * CELL, l: 2 * CELL, c: 8 }); else g.fixture(R, lamp === 'slot' ? 'square' : lamp, cx + 1, z, 90, I); };
  const on = (x: number, z: number, d: number, type: string, p: Record<string, number | string>, y: number) => { const c = g.c(x, z), t = s.tilt[c], X = (x + 0.5) * CELL, Z = (z + 0.5) * CELL, yaw = (d * 90 + 180) % 360; return addProp(s, type, X + DX[d] * (CELL / 2 - HALF), Math.floor(floorAt(s, c, X, Z) + 1e-6) / 100 + y, Z, yaw, t ? { ...p, ...lean(t, slopeRise(t), yaw) } : p, { seed: 7 }); }; // on a slope the doors lean along
  if (run) shaft(g, R, { x: cx, wide, z: HEAD, land: LAND, rep: REP, period: PERIOD, sign: up!.sign, deep, lamp, I, on, high });
  const film = { i: hashInts(seed, 77) % BILLS }, shut = { c: 0x6d1a20, k: 1, fc: 0x2a2a30 }, air = spec.biome === AIRPORT && !up, dark = hashInts(seed, 77) % 5 < 2 ? 1 : 0, q0 = hashInts(seed, 77) % 6, q1 = [0x8a4a2c, 0x3f5f7a, 0x6d3430, 0x4d6b46][hashInts(seed, 79) % 4];
  for (let q = 0; q < (run ? 0 : REP); q++) { const z = HEAD + q * PERIOD;
    if (up?.steps && spec.biome === METRO) { // it stood still long ago, and then they took out what moved. The pictures along it are all the same one
      hang(z + 1); hang(z + 6); for (const o of [2, 4, 6, 8]) for (const d of [3, 1]) on(d === 3 ? cx : cx + 1, z + o, d, 'adframe', { i: q0, w: 0.96 }, 1.5); on(cx, z, 3, 'nameplate', { w: 1.1, i: 1 }, 1.72); on(cx + 1, z + 1, 1, 'note', { i: 41, k: 0, tilt: 0 }, 1.5); continue;
    }
    if (up?.steps && spec.biome === CINEMA) { // to the seats further up
      hang(z + 1); hang(z + 6); on(cx, z + 1, 3, 'door', shut, 0); on(cx, z, 3, 'hallsign', { on: 1 }, 2.02); on(cx + 1, z + 1, 1, 'billcase', film, 1.52); on(cx + 1, z, 1, 'note', { i: 45, k: 0, tilt: 0 }, 1.5); for (const o of [3, 7]) for (const d of [3, 1]) on(d === 3 ? cx : cx + 1, z + o, d, 'sconce', { on: 1 }, 1.95); continue;
    }
    if (up?.steps) { // the same storey, again and again
      hang(z + 1); hang(z + 6);
      on(cx, z + 1, 3, 'door', { c: dc, n: num, peep: hotel ? 1 : 0, k: hotel ? 0 : 1, fc: 0x6a7470 }, 0); on(cx + 1, z, 1, 'sign', { i: 'sign_floor', w: 0.45, h: 0.3 }, 1.62); on(cx + 1, z + 1, 1, 'note', { i: 4, k: 0, tilt: 0 }, 1.5); on(cx, z, 3, 'socket', { n: 1 }, 0.3); continue;
    }
    if (train) { addProp(s, 'traincar', (cx + 1) * CELL, 0, (z + 4) * CELL, 0, { c: q1, ...(hashInts(seed, 78) % 4 ? {} : { fl: 1 }) }, { seed: 7 }); on(cx + 1, z + 1, 1, 'note', { i: 42, k: 0, tilt: 0 }, 1.98); continue; }
    for (const o of [1, 5]) hang(z + o + 0.5);
    if (air) { // half of the floor goes along by itself, and does not end either. The first piece begins a step further in, the last one stops before the door
      const a = q ? 0 : 1, e = q < REP - 1 ? PERIOD : PERIOD - 2; addProp(s, 'travelator', (cx + 2) * CELL - 0.72, 0, (z + (a + e) / 2) * CELL, 180, { l: Math.round((e - a) * CELL * 100) / 100, v: 0.65, e0: q ? 0 : 1, e1: q < REP - 1 ? 0 : 1 }, { seed: 7 });
      for (const o of [1, 5]) on(cx, z + o, 3, 'bigwindow', { w: 3.44, h: (R.ceil - 34) / 100, dark }, 0); addProp(s, 'gatesign', (cx + 1) * CELL, 0, (z + 3.5) * CELL, 0, { i: 3, h: R.ceil / 100 }, { seed: 7 }); on(cx + 1, z + 3, 1, 'note', { i: 38, k: 0, tilt: 0 }, 1.5); continue; }
    if (spec.biome === CINEMA) { // whichever door it is, they are showing the same thing
      for (const [o, d] of [[2, 3], [6, 1]] as const) { const x = d === 3 ? cx : cx + 1; on(x, z + o, d, 'door', shut, 0); on(x, z + o + 1, d, 'hallsign', { on: 1 }, 2.02); } for (const [o, d] of [[6, 3], [0, 1], [2, 1]] as const) on(d === 3 ? cx : cx + 1, z + o, d, 'billcase', film, 1.52);
      for (const [o, d] of [[5, 3], [7, 3], [1, 1]] as const) on(d === 3 ? cx : cx + 1, z + o, d, 'sconce', { on: 1 }, 2.05); on(cx + 1, z + 4, 1, 'note', { i: 45, k: 0, tilt: 0 }, 1.5); continue; }
    for (const [o, d] of [[2, 3], [6, 3], [0, 1], [4, 1]] as const) on(d === 3 ? cx : cx + 1, z + o, d, 'door', { c: dc, n: num, peep: hotel ? 1 : 0, k: hotel ? 0 : 1, fc: 0x6a7470 }, 0);
    on(cx, z + 4, 3, 'picture', { i: 5, s: 0.55, c: 0xa88a4c }, 1.5); on(cx + 1, z + 2, 1, 'socket', { n: 1 }, 0.3); on(cx + 1, z + 6, 1, 'note', { i: 14, k: 0, tilt: 0 }, 1.5); }
  if (up?.steps) g.rails(R, R.cells, 2);
  for (const p of s.props) p.fixed = true;
  if ((globalThis as unknown as { DBG?: (g: Gen) => void }).DBG) (globalThis as unknown as { DBG: (g: Gen) => void }).DBG(g);
  prune(g, must); g.lights(A); g.more(A); if (train) s.tags.train = 1; if (run) { s.tags.run = deep ? 2 : 1; s.tags.gate = HEAD; } if (deep) Object.assign(s.tags, { haze0: 0.27, haze1: 0.235, haze2: 0.17 }); /* what the lamps make of the air */ Object.assign(s.tags, { loop: PERIOD, loopUp: storey, loopZ0: HEAD + LAND, loopZ1: HEAD + N, loopX: run ? mid : cx, loopRoom: R.id, fog: run ? 0.019 : day ? 0.018 : air ? 0.014 : train ? 0.012 : 0.036 });
  for (const Q of g.rooms) if (Q.cells.length) s.rooms.push(info(g, Q));
  s.spawn = { x: run ? (mid + 0.5) * CELL : (cx + 1) * CELL, z: (HEAD + 1.5) * CELL, yaw: Math.PI }; return s;
}

/** parts of fragments that lie lower or higher than the rest and cannot be reached from anywhere */
export function stranded(g: Gen): Room[] {
  const s = g.s, ground = new Set<number>(); for (const R of g.rooms) if (!(s.upside && R.kind === 'hinge') /* the far end of the corridor they come through may be down there, but that is shut */ && R.cells.some((c) => !s.tilt[c] && Math.abs(s.floorH[c]) <= 32)) ground.add(g.find(R.id));
  const out: Room[] = [], done = new Set<number>(); for (const R of g.rooms) { const k = g.find(R.id); if (R.kind !== 'nextdoor' || Math.abs(R.floor) <= 32 || ground.has(k) || done.has(k) || !R.cells.some((c) => !s.frozen[c] && !s.tilt[c])) continue; done.add(k); out.push(R); } return out;
}
/** and how often what leads there goes by itself. It takes two level cells at both ends of it */
export const MOVING: Record<number, number> = { [MALL]: 0.7, [AIRPORT]: 0.65, [METRO]: 0.6, [CINEMA]: 0.3, [MUSEUM]: 0.35, [OFFICE]: 0.16 }, LAND = 2;
/** how likely it is that a room leads to one on another level. It is asked three times per place */
const LEVELS: Record<number, number> = { [LOBBY]: 0.4, [OFFICE]: 0.3, [POOLS]: 0.12, [HOTEL]: 0.3, [UTILITY]: 0.5, [CLINIC]: 0.25, [HOME]: 0.5, [MALL]: 0.4, [PARKING]: 0.25, [SCHOOL]: 0.4, [STREET]: 0.3, [NIGHT]: 0.3, [AIRPORT]: 0.4, [METRO]: 0.5, [CINEMA]: 0.35, [STUDIO]: 0.35, [MUSEUM]: 0.35, [WEATHER]: 0.3, [STORAGE]: 0.3 }, RAMPS: Record<number, number> = { [STORAGE]: 0.7, [WEATHER]: 0.5, [MUSEUM]: 0.35, [STUDIO]: 0.4, [CINEMA]: 0.3, [AIRPORT]: 0.5, [METRO]: 0.2, [STREET]: 0.5, [NIGHT]: 0.5, [POOLS]: 0.3, [CLINIC]: 0.6, [MALL]: 0.3, [PARKING]: 0.7, [UTILITY]: 0.25 };
/**
 * Stairs (or a ramp) between walls, from a room to another one that does not exist yet and lies higher or lower.
 * from, to: which room, and how high the other one has to be; otherwise that is up to chance. into: the room they lead to. False when there is no space for it.
 */
export function flight(g: Gen, biome: number, size: (biome: number) => { a: number; b: number; kind: string; min: number }, o: { from?: Room; to?: number; into?: Room; ok?: (c: number) => boolean; /** it goes by itself */ run?: boolean } = {}): boolean {
  const s = g.s, r = g.r, W = g.W, land = o.run ? LAND : 0; let steps = 0, rise = 0, n = 0, sign = r.sign(); const ramp = !o.run && r.chance(RAMPS[biome] ?? 0.12);
  if (o.from && o.to !== undefined) { const high = Math.abs(o.to - o.from.floor); sign = Math.sign(o.to - o.from.floor); let best = 1e9; for (let k = 1; k < 9; k++) { const q = high / k; if (!(ramp && high % 20 === 0 && high < 170) && Number.isInteger(q) && q >= 40 && q <= 72 && Math.abs(q - 60) < best) { best = Math.abs(q - 60); n = k; rise = q; } } if (n) steps = rise > 55 ? 4 : 3; else for (const q of [20, 16, 24, 10]) if (high % q === 0 && high / q < 12) { rise = q; n = high / q; break; } if (!n) return false; }
  else if (o.run) { rise = RISE; n = r.weighted([[1, 2], [3, 3], [4, 4], [5, 3], [6, 1.5]] as const); } else if (ramp) { rise = r.pick([16, 20, 20, 24]); n = r.irange(3, 7); } else { [steps, rise] = r.weighted([[[4, 60], 6], [[4, 68], 2], [[3, 45], 1.5]] as const); n = r.weighted([[1, 3], [2, 4], [3, 3], [4, 2], [5, 1]] as const); }
  const rooms = o.from ? [o.from] : g.rooms.filter((R) => R.cells.length >= 12 && !R.sealed && !R.hall?.water && !['hinge', 'attractor', 'stairs', 'closet'].includes(R.kind) && Math.abs(R.floor + sign * n * rise) <= 420); if (!rooms.length) return false;
  for (let i = 0, tries = o.from ? 900 : 90; i < tries; i++) {
    const A = r.pick(rooms), w = i > tries * 0.6 ? 1 : r.weighted([[1, 2], [2, 5], [3, 1.5]] as const), a = r.pick(A.cells), d = r.int(4), t = (d + 1) & 3, f = DX[d] + DZ[d] * W, u = DX[t] + DZ[t] * W; let ok = true;
    for (let j = 0; j < w && ok; j++) { const c = a + u * j; if (!s.open[c] || s.room[c] !== A.id || s.frozen[c] || s.tilt[c] || s.floorH[c] !== A.floor) ok = false; for (let k = 1; k <= n + 2 * land + (o.into ? 1 : 3) && ok; k++) { const q = c + f * k; if (!g.free(g.X(q), g.Z(q)) || g.mouth(g.X(q), g.Z(q)) || (o.ok && !o.ok(q))) ok = false; } }
    for (let j = -1; j <= w && ok; j++) for (let k = 1; k <= n + 2 * land + 1; k++) { const q = a + u * j + f * k; if (s.open[q] && s.frozen[q]) ok = false; } if (!ok) continue; // nobody may look into it from the side
    const end = A.floor + sign * n * rise, q = size(biome), N = o.into ?? g.room(q.kind === 'hall' ? 'room' : q.kind, biome, { floor: end }), Q = g.room('stairs', A.biome, { dye: A.dye, wm: A.wm, fm: A.fm, cm: A.cm, floor: A.floor, ceil: Math.max(240, Math.min(A.ceil, N.ceil, 330)), quiet: true, sealed: true }), shaft = steps > 0 && r.chance(0.35), top = Math.max(A.floor, end) + Q.ceil;
    for (let k = 1; k <= 2 * land; k++) for (let j = 0; j < w; j++) { const c = a + u * j + f * (k <= land ? k : k + n); g.open(Q, g.X(c), g.Z(c)); s.floorH[c] = k <= land ? A.floor : end; s.ceilH[c] = s.floorH[c] + Q.ceil; if (k === (sign > 0 ? land + 1 : land)) s.floorH[c] -= UNDER; }
    if (o.run) rides(g, Q, a, w, n, d, sign);
    for (let k = 1; k <= n; k++) for (let j = 0; j < w; j++) { const c = a + u * j + f * (k + land); g.open(Q, g.X(c), g.Z(c)); s.floorH[c] = A.floor + (sign > 0 ? k - 1 : -k) * rise; s.tilt[c] = slope(sign > 0 ? d : (d + 2) & 3, rise, steps, shaft ? 0 : rise, steps > 0 && k === (sign > 0 ? n : 1)); s.ceilH[c] = shaft ? top : s.floorH[c] + Q.ceil; if (o.run) s.floorH[c] -= UNDER; }
    const mine: number[] = []; for (let j = 0; j < w; j++) { const c = a + u * j + f * (n + 2 * land + 1); g.open(N, g.X(c), g.Z(c)); mine.push(c); }
    if (!o.into) { const c = r.pick(mine), rc = g.growRect(g.X(c), g.Z(c), r.chance(0.5) ? q.a : q.b, r.chance(0.5) ? q.b : q.a, N.id), x = rc[2] - rc[0] + 1, z = rc[3] - rc[1] + 1; if (Math.min(x, z) < 2 || x * z < 9) { g.erase([...N.cells, ...Q.cells]); N.cells = []; Q.cells = []; if (o.run) s.props.pop(); continue; } g.fillRect(N, rc); if (N.kind !== 'passage' && N.kind !== 'closet' && r.chance(0.38)) { const e = r.pick(N.cells); g.fillRect(N, g.growRect(g.X(e), g.Z(e), r.irange(3, 9), r.irange(3, 9), N.id)); } }
    const own = new Set(Q.cells); for (const c of Q.cells) for (let e = 0; e < 4; e++) if (!own.has(c + DX[e] + DZ[e] * W)) setEdge(s, g.X(c), g.Z(c), e, E_WALL);
    const first = r.chance(0.55) ? E_OPEN : w === 1 && r.chance(0.5) ? E_DOOR : E_WIDE, last = r.chance(0.6) ? E_OPEN : E_WIDE; for (let j = 0; j < w; j++) { setEdge(s, g.X(a + u * j), g.Z(a + u * j), d, first); setEdge(s, g.X(mine[j]), g.Z(mine[j]), (d + 2) & 3, last); }
    g.join(A.id, Q.id); g.join(Q.id, N.id); if (steps) g.rails(Q, Q.cells, w); return true;
  }
  return false;
}

/** the machine for a flight that goes by itself: n cells of slope in direction d, seen from a, w cells wide */
function rides(g: Gen, Q: Room, a: number, w: number, n: number, d: number, sign: number): void {
  const t = (d + 1) & 3, up = sign > 0 ? d : (d + 2) & 3, k = (sign > 0 ? LAND : LAND + n) + 0.5, side = (w - 1) / 2, low = Math.min(Q.floor, Q.floor + sign * n * RISE) / 100, at = (c: number, D: readonly number[]): number => (c + 0.5 + D[d] * k + D[t] * side) * CELL - D[up] * BEFORE;
  addProp(g.s, 'stairway', at(g.X(a), DX), low, at(g.Z(a), DZ), ((up + 2) & 3) * 90, { n: w, w: w === 1 ? 0.72 : w === 2 ? 0.8 : 0.86, B: Math.round((w * CELL - 2 * HALF) * 100) / 100, h: Math.round(n * RISE) / 100, go: w === 1 ? g.r.pick(['u', 'd']) : w === 2 ? 'ud' : g.r.pick(['u-d', 'udd', 'uud']), k: 0 }, { seed: 7 });
}

/** dig a corridor from the largest connected part of the sheet to the nearest other one, or from `there` to `here`, or between two parts of one room only. False when there is nothing (left) to do */
function bridge(g: Gen, biome: number, here?: Set<number>, there?: Set<number>, only?: Room): boolean {
  const s = g.s, part = new Map<number, number>(); for (const R of g.rooms) if (R.cells.length) part.set(g.find(R.id), (part.get(g.find(R.id)) ?? 0) + R.cells.length); if (part.size < 2 && !here) return false;
  const main = [...part].sort((a, b) => b[1] - a[1])[0][0], N = g.W * g.H, prev = new Int32Array(N).fill(-1), q: number[] = [];
  // rooms of which part could be entered from this empty cell?
  const beside = (c: number, own: boolean): Room | null => { for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * g.W, R = isOpen(s, g.X(c) + DX[d], g.Z(c) + DZ[d]) ? g.rooms[s.room[n] - 1] : null; if (R && !s.frozen[n] && !R.sealed && (!only || R === only) && s.floorH[n] === R.floor && Math.abs(R.floor) <= 30 && !s.wet[n] && (here ? (own ? here : there!).has(n) : (g.find(R.id) === main) === own)) return R; } return null; };
  for (let z = 2; z < g.H - 2; z++) for (let x = 2; x < g.W - 2; x++) { const c = g.c(x, z); if (g.free(x, z) && !g.mouth(x, z) && beside(c, true)) { prev[c] = c; q.push(c); } } g.r.shuffle(q);
  for (let i = 0; i < q.length; i++) {
    const c = q[i], B = beside(c, false); if (!B) { for (const d of [g.r.int(4), 0, 1, 2, 3]) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d], n = g.c(x, z); if (!g.free(x, z) || g.mouth(x, z) || prev[n] >= 0) continue; prev[n] = c; q.push(n); } continue; }
    const path = [c]; while (prev[path[path.length - 1]] !== path[path.length - 1]) path.push(prev[path[path.length - 1]]);
    const A = beside(path[path.length - 1], true)!, C = g.room('corridor', biome, { dye: deeper(A.dye, A.floor), wm: A.wm, fm: A.fm, cm: A.cm }); if (C.ceil > 300) C.ceil = 270; for (const p of path) g.open(C, g.X(p), g.Z(p));
    if (g.r.chance(0.6)) for (const p of path) { for (const e of [1, 2]) if (g.free(g.X(p) + DX[e], g.Z(p) + DZ[e]) && !g.mouth(g.X(p) + DX[e], g.Z(p) + DZ[e])) { g.open(C, g.X(p) + DX[e], g.Z(p) + DZ[e]); break; } }
    const to = (Q: Room, set?: Set<number>): boolean => g.connect(C, Q, set && (g.shared(C, Q.id).get(Q.id) ?? []).filter((e) => set.has(e.c + DX[e.d] + DZ[e.d] * g.W))), a = to(A, here), b = to(B, there); return a && b;
  }
  return false;
}

/** corridor from the existing cells of R to the target cells: cheapest path with a dislike for turning */
function route(g: Gen, R: Room, targets: number[], w: number): void {
  const N = g.W * g.H, r = g.r, noise = new Float32Array(N); for (let i = 0; i < N; i++) noise[i] = r.next() * 0.9;
  const dist = new Float32Array(N * 4).fill(1e9), from = new Int32Array(N * 4).fill(-1), heap: [number, number][] = [];
  const push = (d: number, k: number) => { heap.push([d, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; const q = heap[c]; heap[c] = heap[i]; heap[i] = q; i = c; } } return t; };
  for (const c of R.cells) for (let d = 0; d < 4; d++) { dist[c * 4 + d] = 0; push(0, c * 4 + d); }
  const goal = new Set(targets); let end = -1;
  while (heap.length) {
    const [d0, k] = pop(); if (d0 > dist[k]) continue; const c = k >> 2, dd = k & 3; if (goal.has(c)) { end = k; break; }
    const x = g.X(c), z = g.Z(c);
    for (let d = 0; d < 4; d++) { const nx = x + DX[d], nz = z + DZ[d], n = g.c(nx, nz); if (!g.free(nx, nz) && !(isOpen(g.s, nx, nz) && g.s.room[n] === R.id)) continue; const q = Math.fround(d0 + 1 + noise[n] + (d !== dd ? 4 : 0)); if (q < dist[n * 4 + d]) { dist[n * 4 + d] = q; from[n * 4 + d] = k; push(q, n * 4 + d); } }
  }
  if (end < 0) return;
  const path: number[] = []; for (let k = end; k >= 0; k = from[k]) path.push(k);
  for (const k of path) {
    const c = k >> 2, d = k & 3, x = g.X(c), z = g.Z(c); if (!g.s.open[c]) g.open(R, x, z);
    for (let i = 1; i < w; i++) { const t = (d + 1) & 3, a = x + DX[t & 1 ? 1 : 2] * i, b = z + DZ[t & 1 ? 1 : 2] * i; if (g.free(a, b)) g.open(R, a, b); else break; }
  }
  for (const c of targets) if (g.free(g.X(c), g.Z(c))) g.open(R, g.X(c), g.Z(c));
}

/** cells one can walk to; bl: 1 where something stands in the way */
/** everywhere one can walk to and back from: a ledge that one could only drop from does not count */
function reach(g: Gen, from: number, bl?: Uint8Array): Set<number> {
  const s = g.s, st = [from], seen = new Set(st);
  while (st.length) { const c = st.pop()!, x = g.X(c), z = g.Z(c); for (let d = 0; d < 4; d++) {
    let nx = x + DX[d], nz = z + DZ[d]; const over = g.rim && (nx < 0 || nz < 0 || nx >= g.W || nz >= g.H); if (over) { nx = (nx + g.W) % g.W; nz = (nz + g.H) % g.H; } // where a block ends the same one begins again
    if (!isOpen(s, nx, nz)) continue; const n = g.c(nx, nz); if (seen.has(n) || (bl && barred(bl, c, d, n))) continue; const e = over ? g.rim!(x, z, d) : getEdge(s, x, z, d); if (e === E_WALL || (e !== E_OPEN && e !== E_WIDE && e !== 2 && e !== 6)) continue; if (Math.abs(ledge(s, c, d, n)) > 34) continue; seen.add(n); st.push(n); } }
  return seen;
}
/** of a hall without an end: does it go on on all four sides, or do the blocks of wall in it stand side by side and shut it off? (There is always a way past the furniture, and between rows of seats it is narrower than a cell) */
export function goesOnAndOn(g: Gen, from: number): boolean {
  const s = g.s, N = 5, w = g.W * N, h = g.H * N, at = (i: number, j: number): number => ((from / g.W | 0) + j * g.H) * w + (from % g.W) + i * g.W, st = [at(2, 2)], seen = new Uint8Array(w * h); seen[st[0]] = 1;
  while (st.length) { const q = st.pop()!, X = q % w, Z = (q / w) | 0, x = X % g.W, z = Z % g.H, c = g.c(x, z); for (let d = 0; d < 4; d++) {
    const NX = X + DX[d], NZ = Z + DZ[d], p = NZ * w + NX; if (NX < 0 || NZ < 0 || NX >= w || NZ >= h || seen[p]) continue; const nx = NX % g.W, nz = NZ % g.H, over = nx !== x + DX[d] || nz !== z + DZ[d], n = g.c(nx, nz);
    if (!isOpen(s, nx, nz) || Math.abs(ledge(s, c, d, n)) > 34) continue; const e = over && g.rim ? g.rim(x, z, d) : over ? E_OPEN : getEdge(s, x, z, d); if (e === E_OPEN || e === E_WIDE || e === 2 || e === 6) { seen[p] = 1; st.push(p); } } }
  return !!(seen[at(1, 2)] && seen[at(3, 2)] && seen[at(2, 1)] && seen[at(2, 3)]);
}
/**
 * What came along with a fragment cannot be moved. Where it stands in the only doorway of a room, or of a part of one, that gets
 * another door somewhere else, away from everything that has to look the way it looked.
 */
function detour(g: Gen, must: number[]): void {
  const s = g.s, W = g.W, first = must.length ? g.rooms[must[0] - 1].cells[0] : -1; if (first < 0) return; const near = (c: number): boolean => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (s.frozen[c + i + j * W]) return true; return false; };
  for (let k = 0; k < 6; k++) {
    const bl = solidOutside(s), ok = reach(g, first, bl), seen = new Set(ok); let done = true;
    for (const R of g.rooms) for (const c0 of R.cells) {
      if (seen.has(c0) || !s.open[c0] || bl[c0] & 1 || apart(s.fMat[c0])) continue; const part = reach(g, c0, bl); for (const c of part) seen.add(c); if (part.size < 6 || !done) continue;
      const l: [Room, Room, { c: number; d: number }][] = [], found = (shy: boolean): void => { for (const c of part) { if (shy ? near(c) : s.frozen[c]) continue; for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * W, t = DX[(d + 1) & 3] + DZ[(d + 1) & 3] * W; if (!ok.has(n) || (shy ? near(n) : s.frozen[n] || s.frozen[c + t] || s.frozen[c - t] || s.frozen[n + t] || s.frozen[n - t]) || getEdge(s, g.X(c), g.Z(c), d) !== E_WALL || s.tilt[c] || s.tilt[n] || Math.abs(s.floorH[n] - s.floorH[c]) > 32 || s.wet[n] || s.wet[c]) continue; const A = g.rooms[s.room[c] - 1], B = g.rooms[s.room[n] - 1]; if (((A.sealed || B.sealed) && (A !== B || A.kind === 'stairs')) || A.kind === 'hinge' || B.kind === 'hinge' || A.kind === 'attractor' || B.kind === 'attractor') continue; l.push([A, B, { c, d }]); } } };
      found(true); if (!l.length) found(false); // well away from it if possible, otherwise at least so that neither end of the door touches it
      const N = g.rooms[s.room[c0] - 1], inside = (): boolean => { if (!N.sealed || N.kind === 'stairs') return false; N.sealed = false; const b = bridge(g, N.biome, ok, part, N); N.sealed = true; return b; }; // nobody is to get past a sealed room, but in it one may go where one likes
      if (!l.length) { if (bridge(g, N.biome, ok, part) || inside()) done = false; continue; } const [A, B] = g.r.pick(l); g.connect(A, B, l.filter((q) => q[0] === A && q[1] === B).map((q) => q[2])); done = false;
    }
    if (done) return;
  }
}
/** can somebody with a body get everywhere they have to? */
/** can people get to where this fragment is meant to be seen from? In a part of the room they are standing in that can be anywhere */
function within(g: Gen, k: KinLink, ok: { has(c: number): boolean }, bl?: ArrayLike<number>): boolean {
  if (!k.lead) return ok.has(g.c(Math.floor(k.x / CELL), Math.floor(k.z / CELL))); const l = k.cells.filter((c) => !apart(g.s.fMat[c]) && !(bl && bl[c] & 1)); return l.filter((c) => ok.has(c)).length > l.length * 0.7;
}
function walkable(g: Gen, must: number[], start: number): void {
  const s = g.s, bl = solidOutside(s), ok = reach(g, start, bl); for (const id of must) { const R = g.rooms[id - 1]; if (R.cells.length && !R.cells.some((c) => ok.has(c))) throw new Retry('blocked ' + R.kind); }
  for (const k of s.kins) if (!within(g, k, ok, bl)) throw new Retry('blocked spot');
  for (const h of s.hinges) for (const p of [...(h as HingeX).inP, ...(h as HingeX).outP]) if (!ok.has(p.c)) throw new Retry('blocked way out');
}
/** after furnishing: take away whatever stands between the player and a room, a way out, or a good part of a room */
export function makeWay(g: Gen, start: number): void {
  const s = g.s, W = g.W, full = reach(g, start);
  for (let i = 0; i < 80; i++) {
    const by = new Map<number, PropInst[]>(), bl = solidOutside(s, by), ok = reach(g, start, bl), left = [...full].filter((c) => !ok.has(c) && !(bl[c] & 1)), want = new Set<number>();
    const entered = new Set([...ok].map((c) => s.room[c])), spots = [...s.kins.filter((k) => !k.lead).map((k) => g.c(Math.floor(k.x / CELL), Math.floor(k.z / CELL))), ...s.hinges.flatMap((h) => [...(h as HingeX).inP, ...(h as HingeX).outP].map((p) => p.c))];
    for (const c of left) if (!entered.has(s.room[c])) want.add(c);
    for (const c of spots) if (!ok.has(c) && full.has(c)) want.add(c);
    for (const seen = new Set<number>(), l = [...left]; l.length; ) { const c0 = l.pop()!; if (seen.has(c0)) continue; const st = [c0], part = [c0]; seen.add(c0); while (st.length) { const c = st.pop()!; for (const o of [1, -1, W, -W]) if (!seen.has(c + o) && full.has(c + o) && !ok.has(c + o) && !(bl[c + o] & 1)) { seen.add(c + o); st.push(c + o); part.push(c + o); } } if (part.length > 5) for (const c of part) want.add(c); }
    if (!want.size) return;
    // the way there past the fewest things
    const from = new Map<number, number>(), dist = new Map<number, number>(), ring: number[][] = [[...ok]]; for (const c of ok) dist.set(c, 0); let end = -1;
    for (let k = 0; k < ring.length && end < 0; k++) for (let q = 0; q < (ring[k]?.length ?? 0) && end < 0; q++) { const c = ring[k][q]; if (dist.get(c) !== k) continue; if (want.has(c)) { end = c; break; } const x = g.X(c), z = g.Z(c); for (let d = 0; d < 4; d++) { const nx = x + DX[d], nz = z + DZ[d]; if (!isOpen(s, nx, nz)) continue; const n = g.c(nx, nz), e = getEdge(s, x, z, d); if (!full.has(n) || (e !== E_OPEN && e !== E_WIDE && e !== 2 && e !== 6) || Math.abs(ledge(s, c, d)) > 34 || by.get(n)?.some((p) => p.fixed) || by.get(between(s, c, d))?.some((p) => p.fixed)) continue; const v = k + (barred(bl, c, d, n) ? 1 : 0); if ((dist.get(n) ?? 1e9) <= v) continue; dist.set(n, v); from.set(n, c * 4 + d); (ring[v] ??= []).push(n); } }
    if (end < 0) { if (spots.some((c) => full.has(c) && !ok.has(c))) throw new Retry('furniture'); return; } // a corner behind something that has to stay is no loss
    const gone = new Set<PropInst>(); for (let c = end; !ok.has(c); ) { const f = from.get(c)!, b = f >> 2; for (const p of [...(by.get(c) ?? []), ...(by.get(between(s, b, f & 3)) ?? [])]) gone.add(p); c = b; } if (!gone.size) throw new Retry('furniture'); s.props = s.props.filter((p) => !gone.has(p));
  }
}
export function prune(g: Gen, must: number[]): number {
  const s = g.s, start = must.length ? g.rooms[must[0] - 1].cells[0] : g.rooms.reduce((a, b) => (b.cells.length > a.cells.length ? b : a)).cells[0], ok = reach(g, start);
  for (const id of must) { const R = g.rooms[id - 1]; if (R.cells.length && !R.cells.some((c) => ok.has(c))) throw new Retry('unreachable ' + R.kind); }
  for (const k of s.kins) if (!within(g, k, ok)) throw new Retry('kin cut off');
  for (const h of s.hinges) for (const p of [...(h as HingeX).inP, ...(h as HingeX).outP]) if (!ok.has(p.c)) throw new Retry('hinge end');
  walkable(g, must, start); // what came along with a shared fragment cannot be moved out of the way
  // what a shared fragment shows has to stay, even where nobody can walk: over a half wall, through a window
  const shown = (c: number): boolean => { for (let d = 0; d < 4; d++) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (isOpen(s, x, z) && s.frozen[g.c(x, z)] && getEdge(s, g.X(c), g.Z(c), d) !== E_WALL) return true; } return false; };
  for (const R of g.rooms) R.cells = R.cells.filter((c) => { if (ok.has(c) || s.frozen[c] || shown(c) || apart(s.fMat[c])) return true; s.open[c] = 0; return false; }); // a house is there to be looked at
  // props standing in removed cells
  s.props = s.props.filter((p) => p.fixed || isOpen(s, Math.floor(p.x / CELL), Math.floor(p.z / CELL)) || isOpen(s, Math.floor(p.x / CELL - 0.01), Math.floor(p.z / CELL - 0.01)));
  return start;
}

function pickSpawn(g: Gen): void {
  const s = g.s, l: { R: Room; sc: number }[] = [], bl = solid(s, s.props);
  for (const R of g.rooms) { if (R.kind === 'hinge' || R.kind === 'attractor' || R.kind === 'kin' || R.kind === 'stairs' || !R.cells.length) continue; l.push({ R, sc: Math.min(R.cells.length, 90) + g.r.next() * 40 }); }
  l.sort((a, b) => b.sc - a.sc); if (!l.length) l.push({ R: g.rooms[0], sc: 0 });
  // not between things that leave no way out
  const lots = Math.min(60, s.open.reduce((n, v) => n + v, 0) * 0.3), reach = (from: number): number => { const seen = new Set([from]), q = [from]; while (q.length && seen.size < lots) { const e = q.pop()!; for (let d = 0; d < 4; d++) { const n = e + DX[d] + DZ[d] * s.w; if (seen.has(n) || !isOpen(s, g.X(e) + DX[d], g.Z(e) + DZ[d]) || !onFoot(getEdge(s, g.X(e), g.Z(e), d)) || Math.abs(ledge(s, e, d)) > 33 || barred(bl, e, d, n)) continue; seen.add(n); q.push(n); } } return seen.size; };
  let c = -1, first = -1; for (const { R } of l.slice(0, 8)) { const flat = R.cells.filter((e) => s.floorH[e] === R.floor && !(bl[e] & 1)), of = flat.length ? flat : R.cells, mid = (of.length * 0.45) | 0; if (first < 0) first = of[mid]; for (let k = 0; k < 9 && c < 0; k++) { const e = of[(mid + Math.floor((k * of.length) / 9)) % of.length]; if (reach(e) >= lots) c = e; } if (c >= 0) break; } if (c < 0) c = first;
  let by = 0, far = -1; for (let d = 0; d < 4; d++) { let x = g.X(c), z = g.Z(c), n = 0; while (isOpen(s, x + DX[d], z + DZ[d]) && getEdge(s, x, z, d) !== E_WALL && n < 30) { x += DX[d]; z += DZ[d]; n++; } if (n > far) { far = n; by = d; } }
  s.spawn = { x: (g.X(c) + 0.5) * CELL, z: (g.Z(c) + 0.5) * CELL, yaw: (by * Math.PI) / 2 };
}

/** run after descriptors exist: find the views that do not give a landmark away */
export function finishAnchors(s: Sheet): void { if (s.tags.attractorRoom) s.anchors = computeAnchors(s, s.tags.attractorRoom as number); }
export { isoPX, isoPZ };
