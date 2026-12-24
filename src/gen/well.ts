/**
 * The stairwell. It is the same one everywhere: the same landing, the same door, the same number on the wall. A place has two and a
 * half floors of it, and that is enough, because halfway up a flight there is nothing to be seen but walls, and nobody can
 * tell that flight from the one below it. So any place that has it can be one floor above any other. Or above itself.
 *
 * Its pattern is a ring of 9 by 9 cells around a solid core: a flight on every side, a landing in all corners but one.
 * What is behind the door of the middle landing is real. The other two only look like it.
 */
import { DX, DZ, Iso, isoCX, isoCZ, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { RNG } from '../core/rng.ts';
import { CELL, E_DOOR, E_OPEN, E_WALL, HALF, addProp, isOpen, setEdge, slope } from '../world/sheet.ts';
import { isSky } from '../world/mats.ts';
import { BIOMES, HOME, HOTEL, LOBBY, NIGHT, POOLS, STREET, UTILITY } from './biomes.ts';
import { RAILS } from './gen.ts';
import type { Gen } from './gen.ts';
import type { PropParams } from './registry.ts';

export interface WellStyle {
  /** the same number: the same stairwell */
  key: number; biome: number; wm: number; fm: number; cm: number; ceil: number;
  /** per cell: how many steps, how many cm up */
  steps: number; rise: number;
  /** 1: going up, it turns to the left */
  hand: number;
  lamp: string; int: number; rail: { c: number; m: number };
  /** what hangs next to the stairs on every floor */
  extra: { t: string; y: number; p: PropParams } | null;
}
/** where it is. L: cells of the pattern -> cells of the sheet */
export interface Well { L: Iso; room: number; style: WellStyle }

/** cells per flight, and the size of the ring */
const FLIGHT = 5, SIDE = 9;

export function wellStyle(biome: number, r: RNG): WellStyle {
  const b = biome === POOLS ? UTILITY : biome, B = BIOMES[b], [wm, fm, cm] = r.weighted(B.skins.filter(([k]) => !isSky(k[2]))), [steps, rise] = r.pick([[4, 60], [4, 60], [4, 68]]), soft = b === HOTEL || b === HOME || b === LOBBY || b === STREET || b === NIGHT, red: WellStyle['extra'] = { t: 'extinguisher', y: 0.7, p: {} }, own: WellStyle['extra'][] = soft ? [{ t: 'picture', y: 1.5, p: { i: r.int(10), s: 0.5, c: 0x7a5a34 } }, null] : [red, red, { t: 'radiator', y: 0, p: { w: 0.9 } }, null]; let lamp = r.weighted(B.light.type); if (lamp === 'slot') lamp = 'square';
  return { key: 1 + r.int(1 << 30), biome: b, wm, fm, cm, ceil: r.pick([255, 270, 270]), steps, rise, hand: r.int(2), lamp, int: r.range(B.light.int[0], B.light.int[1]), rail: r.weighted(RAILS[b] ?? RAILS[LOBBY]), extra: r.pick(own) };
}

interface Bit { x: number; z: number; /** height of its lowest point above the middle landing */ f: number; /** direction it goes up in, -1 level */ d: number; i: number }
/** the cells of a floor, turned to where they belong. n = 0 is the flight up to the middle landing, and that landing */
function floor(y: WellStyle, n: number): { flight: Bit[]; landing: Bit[]; door: { x: number; z: number; d: number }; out: { x: number; z: number; d: number } } {
  const R = y.rise * FLIGHT, at = (x: number, z: number, f: number, d: number, i: number): Bit => { const [a, b, e] = turn(y, n, x, z, d); return { x: a, z: b, f: f + n * R, d: e, i }; }, one = (x: number, z: number, d: number) => { const [a, b, e] = turn(y, n, x, z, d); return { x: a, z: b, d: e }; };
  const flight: Bit[] = []; for (let i = 0; i < FLIGHT; i++) for (const z of [0, 1]) flight.push(at(2 + i, z, -R + i * y.rise, 1, i));
  return { flight, landing: [[7, 0], [8, 0], [7, 1], [8, 1], [9, 0], [10, 0], [10, -1], [10, -2]].map(([x, z]) => at(x, z, 0, -1, 0)), door: one(8, 0, 1), out: one(10, -2, 0) };
}
/** a cell of the pattern and a direction, n quarter turns further up */
function turn(y: WellStyle, n: number, x: number, z: number, d: number): [number, number, number] {
  if (y.hand) { x = SIDE - 1 - x; if (d >= 0 && d & 1) d = (d + 2) & 3; } const k = (y.hand ? -n : n) & 3; for (let i = 0; i < k; i++) [x, z] = [SIDE - 1 - z, x]; return [x, z, d < 0 ? d : (d + k) & 3];
}
/** the same for a point */
function point(y: WellStyle, n: number, u: number, v: number): [number, number] { if (y.hand) u = SIDE - u; const k = (y.hand ? -n : n) & 3; for (let i = 0; i < k; i++) [u, v] = [SIDE - v, u]; return [u, v]; }

/** find room for it. False when there is none */
export function layWell(g: Gen, y: WellStyle): Well | null {
  const s = g.s, r = g.r, F = [-1, 0, 1, 2].map((n) => floor(y, n)), bits = F.flatMap((f, i) => [...f.flight, ...(i < 3 ? f.landing : [])]), out = F[1].out; let L: Iso | null = null;
  for (let i = 0; i < 900 && !L; i++) {
    const T: Iso = { k: r.int(4), tx: 0, tz: 0 }; T.tx = r.irange(7, g.W - 8) - isoCX(T, 4, 4); T.tz = r.irange(7, g.H - 8) - isoCZ(T, 4, 4); if (!bits.every((b) => { const x = isoCX(T, b.x, b.z), z = isoCZ(T, b.x, b.z); return g.free(x, z) && !g.mouth(x, z); })) continue;
    const x = isoCX(T, out.x, out.z), z = isoCZ(T, out.x, out.z), d = (out.d + T.k) & 3; let ok = true; for (let a = 1; a < 5 && ok; a++) for (let b = -1; b < 2; b++) if (!g.free(x + DX[d] * a - DZ[d] * b, z + DZ[d] * a + DX[d] * b)) ok = false; // somebody has to be able to get to it
    if (ok) L = T;
  }
  if (!L) return null; const T = L;
  const R = g.room('hinge', y.biome, { quiet: true, wm: y.wm, fm: y.fm, cm: y.cm, ceil: y.ceil }); R.style = 'well';
  for (const b of bits) { const x = isoCX(T, b.x, b.z), z = isoCZ(T, b.x, b.z), c = g.c(x, z); g.open(R, x, z); s.floorH[c] = b.f; s.ceilH[c] = b.f + y.ceil; if (b.d >= 0) s.tilt[c] = slope((b.d + T.k) & 3, y.rise, y.steps, y.rise, b.i === FLIGHT - 1); }
  for (const c of R.cells) { for (let d = 0; d < 4; d++) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; setEdge(s, g.X(c), g.Z(c), d, isOpen(s, x, z) && s.room[g.c(x, z)] === R.id ? E_OPEN : E_WALL); } s.frozen[c] = 1; }
  const edge = (p: { x: number; z: number; d: number }, k: number): [number, number, number] => { const x = isoCX(T, p.x, p.z), z = isoCZ(T, p.x, p.z), d = (p.d + T.k) & 3; setEdge(s, x, z, d, k); return [x, z, d]; };
  for (let i = 0; i < 3; i++) edge(F[i].door, E_DOOR); const [px, pz, pd] = edge(out, E_OPEN); g.ports.push({ x: px, z: pz, d: pd, room: R.id });
  g.rails(R, R.cells, 2, y.rail);
  for (let n = -1; n < 3; n++) { // every floor is like this one
    const q = (u: number, v: number): [number, number] => { const [a, b] = point(y, n, u, v); return [isoPX(T, a, b), isoPZ(T, a, b)]; }, rot = (90 * ((y.hand ? -n : n) + T.k) + 720) % 360, lv = (n * y.rise * FLIGHT) / 100;
    const lamp = (u: number, v: number, I: number): void => { const [a, b] = q(u, v); g.fixture(R, y.lamp, a, b, rot, I); }; lamp(4.5, 1, y.int); if (n > 1) continue; lamp(8, 1, y.int); lamp(10.5, 0.5, y.int * 0.7);
    const wall = (u: number, v: number, d: number, t: string, h: number, p: PropParams): void => { const [a, b] = q(u + DX[d] * (0.5 - HALF / CELL), v + DZ[d] * (0.5 - HALF / CELL)), e = (turn(y, n, 0, 0, d)[2] + T.k) & 3; addProp(s, t, a * CELL, lv + h, b * CELL, (e * 90 + 180) % 360, p, { seed: 7 }); };
    wall(8.5, 1.5, 1, 'sign', 1.62, { i: 'sign_floor', w: 0.51, h: 0.34 }); if (y.extra) wall(7.5, 0.5, 0, y.extra.t, y.extra.y, y.extra.p);
  }
  return { L: T, room: R.id, style: y };
}

/** Is it time to change floors? 1: past the middle on the way up, -1: past it on the way down. x, z in cells */
export function between(w: Well, x: number, z: number): number {
  const i = isoInv(w.L), a = isoPX(i, x, z), v = isoPZ(i, x, z), u = w.style.hand ? SIDE - a : a;
  if (u >= 7 && v >= 2 && v < 7) return v > 2 + FLIGHT * 0.56 ? 1 : 0; if (v < 2 && u >= 2 && u < 7) return u < 2 + FLIGHT * 0.44 ? -1 : 0; return 0;
}
/** from a place to the one that is a floor further up (dir 1) or down: the flight one is on becomes the one before or after it */
export function nextFloor(a: Well, b: Well, dir: number): Iso {
  const R = FLIGHT * a.style.rise, up: Iso = a.style.hand ? { k: 1, tx: SIDE, tz: 0, ty: -R } : { k: 3, tx: 0, tz: SIDE, ty: -R }; return isoMul(b.L, isoMul(dir > 0 ? up : isoInv(up), isoInv(a.L)));
}
/** a point halfway up (dir 1) or down from the middle landing, in cells, and the direction one looks in. t: how far, 0..1; side: 0..2 across */
export function halfway(w: Well, dir: number, t: number, side = 1): { x: number; z: number; d: number } {
  const n = dir > 0 ? 1 : 0, [a, b] = point(w.style, n, 2 + FLIGHT * t, side), d = turn(w.style, n, 0, 0, 1)[2]; return { x: isoPX(w.L, a, b), z: isoPZ(w.L, a, b), d: (d + w.L.k + (dir > 0 ? 0 : 2)) & 3 };
}
