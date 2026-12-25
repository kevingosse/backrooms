/**
 * Where everything is kept that is not needed at the moment, rooms included: corridors with one door next to the other, all of them in the same colour, and what there is behind the few that are open.
 * What that is has to be decided while there is still space for it, so it is decided here. What it looks like is in decor_store.ts.
 */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { E_DOOR, E_OPEN, E_WALL, E_WIDE, getEdge, isOpen, setEdge, slope } from '../world/sheet.ts';
import { BIOMES, METRO, POOLS, STORAGE, STUDIO, WEATHER } from './biomes.ts';
import type { Gen, Room } from './gen.ts';

/** room: what has been made for it. at: the cells in front of its door, d: where it is from there. k: what is in it */
export interface Unit { room: number; at: number[]; d: number; k: string }
/** One building, one colour */
export const PAINT = [0xd8601c, 0xe2b31a, 0x1d4c9c, 0x2a7a40, 0xb0231d], paint = (seed: number): number => PAINT[hashInts(seed, 4141) % PAINT.length];
/** how wide its door is (cells), how much space it needs along the wall and away from it, and how often there is one */
interface Need { n: 1 | 2; w: [number, number]; h: [number, number]; k: number }
export const KEPT: Record<string, Need> = {
  chairs: { n: 2, w: [3, 4], h: [3, 4], k: 2 }, people: { n: 2, w: [3, 4], h: [3, 3], k: 1.5 }, door: { n: 2, w: [2, 3], h: [3, 3], k: 2 }, pool: { n: 2, w: [3, 4], h: [3, 4], k: 2.6 }, moon: { n: 2, w: [2, 3], h: [3, 3], k: 2 }, dogs: { n: 2, w: [3, 3], h: [2, 3], k: 1.8 },
  car: { n: 2, w: [2, 2], h: [4, 4], k: 1.8 }, bed: { n: 1, w: [2, 3], h: [3, 3], k: 2.4 }, trees: { n: 2, w: [3, 3], h: [3, 3], k: 1.6 }, sun: { n: 2, w: [3, 3], h: [3, 3], k: 1.6 }, window: { n: 1, w: [2, 2], h: [3, 3], k: 2 }, clocks: { n: 1, w: [2, 2], h: [3, 3], k: 1.4 },
  nest: { n: 2, w: [2, 2], h: [2, 2], k: 2 }, tvs: { n: 2, w: [2, 3], h: [3, 3], k: 1.8 }, phone: { n: 2, w: [3, 3], h: [3, 3], k: 1.3 }, exits: { n: 2, w: [2, 2], h: [2, 3], k: 1.6 }, tub: { n: 1, w: [2, 2], h: [3, 3], k: 1.3 }, nothing: { n: 2, w: [2, 3], h: [2, 3], k: 1.5 },
  boxes: { n: 2, w: [2, 3], h: [2, 3], k: 2.6 }, stairs: { n: 2, w: [2, 2], h: [4, 4], k: 2 }, snowman: { n: 1, w: [2, 2], h: [2, 2], k: 1.3 }, fire: { n: 2, w: [3, 3], h: [3, 3], k: 1.2 },
};
/** areas whose rooms are not worth keeping: too large, or made of something else */
const NOT = new Set([STORAGE, STUDIO, METRO, WEATHER, POOLS]);
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** kept: rooms of which areas. first: before anything else is built around the corridors, so that there is space for the large ones */
export function units(g: Gen, first: boolean, kept?: number[], today?: [number, number, number]): void {
  const s = g.s, r = new RNG(hashInts(s.seed, first ? 1801 : 1802)), o = DX.map((x, d) => x + DZ[d] * g.W), sides: [number, number][] = [];
  for (const R of g.rooms) if (R.biome === STORAGE && !R.sealed && !R.hall && (R.kind === 'corridor' || R.kind === 'passage')) for (const c of R.cells) if (!s.frozen[c] && !s.tilt[c]) for (let d = 0; d < 4; d++) if (g.free(g.X(c) + DX[d], g.Z(c) + DZ[d])) sides.push([c, d]); r.shuffle(sides);
  /** w x h cells behind the wall on side d of c, the door off cells from its left end. Undefined: there is no space */
  const space = (c: number, d: number, n: number, w: number, h: number, off: number): { at: number[]; cells: [number, number][] } | undefined => {
    const t = (d + 1) & 3, at: number[] = [], cells: [number, number][] = []; for (let i = 0; i < n; i++) { const e = c + o[t] * i; if (!s.open[e] || s.room[e] !== s.room[c] || s.frozen[e] || s.tilt[e] || s.floorH[e] !== s.floorH[c] || (i && getEdge(s, g.X(e), g.Z(e), (t + 2) & 3) !== E_OPEN)) return; at.push(e); }
    for (let j = 1; j <= h; j++) for (let i = -off; i < w - off; i++) { const x = g.X(c) + DX[d] * j + DX[t] * i, z = g.Z(c) + DZ[d] * j + DZ[t] * i; if (!g.free(x, z)) return; cells.push([x, z]); } return { at, cells };
  };
  const build = (q: { at: number[]; cells: [number, number][] }, d: number, k: string, biome: number, p: Partial<Room>): Room => {
    const C = g.rooms[s.room[q.at[0]] - 1], U = g.room(k === 'room' ? 'room' : 'unit', biome, { floor: C.floor, ...p }); if (k !== 'room') U.light = { px: 9, pz: 9, ox: 0, oz: 0, type: 'none', rot: 0, int: 0, col: 1 }; U.style = 'open'; U.sealed = true; for (const [x, z] of q.cells) g.open(U, x, z);
    for (const c of q.at) { setEdge(s, g.X(c), g.Z(c), d, q.at.length > 1 ? E_WIDE : E_DOOR); g.flat.add(c); g.flat.add(c + o[d]); } g.join(C.id, U.id); g.units.push({ room: U.id, at: q.at, d, k }); return U;
  };
  const put = (k: string, n: number, w: number, h: number, biome = STORAGE, p: Partial<Room> = {}): Room | null => { for (const [c, d] of sides) { const q = space(c, d, n, w, h, r.int(w - n + 1)); if (!q || (k === 'pool' && s.floorH[c])) continue; return build(q, d, k, biome, p); } return null; };
  const scene = (): void => {
    const had = new Set(g.units.map((u) => u.k)), l = Object.entries(KEPT).filter(([k]) => !had.has(k)); if (!l.length) return; const k = r.weighted(l.map(([k, q]) => [k, q.k] as const)), q = KEPT[k], w = r.irange(...q.w), h = r.irange(...q.h);
    const U = put(k, q.n, w, h, k === 'pool' ? POOLS : STORAGE, k === 'pool' ? { wm: M.poolWall, fm: M.poolFloor, cm: M.poolCeil, ceil: 285 } : {}); if (!U) return; const u = g.units[g.units.length - 1];
    if (k === 'pool') for (const c of U.cells) { s.floorH[c] = -30; s.wet[c] = 255; } // it is as large as the unit
    if (k === 'stairs') for (const c of U.cells) { const j = Math.abs(g.X(c) - g.X(u.at[0])) * Math.abs(DX[u.d]) + Math.abs(g.Z(c) - g.Z(u.at[0])) * Math.abs(DZ[u.d]) - 1; s.floorH[c] = U.floor + j * 60; s.tilt[c] = slope(u.d, 60, 4, 0, j === h - 1); } // up, as far as there is a ceiling
    if (k === 'nest') { // whoever has taken this one has let the back of it to somebody else
      let from = u.at.map((c) => c + o[u.d] * h), left = 3; while (left-- > 0) { const m = r.irange(1, 2), q = space(from[0], u.d, 2, 2, m, 0); if (!q || !g.rooms[s.room[from[0]] - 1]) break; build(q, u.d, 'nest', STORAGE, {}); from = q.at.map((c) => c + o[u.d] * m); }
    }
  };
  if (first) {
    for (const b of kept ?? [r.pick(BIOMES.map((_, i) => i).filter((i) => !NOT.has(i)))]) { for (const [w, h] of [[r.irange(4, 5), r.irange(4, 6)], [4, 4], [3, 4], [4, 3]]) if (put('room', 2, w, h, b, { quiet: true })) break; }
    if (r.chance(0.3)) week(); for (let i = r.irange(1, 2); i > 0; i--) scene(); return;
  }
  for (let i = r.irange(2, 4); i > 0; i--) scene();

  /** seven of them next to each other. Six will not be there in the end, but until then nobody else can have the space */
  function week(): void {
    const now = today ? mod(today[0] - today[1] + 5, 7) : r.int(7); for (const [c, d] of sides) {
      const t = (d + 1) & 3, l = [0, 1, 2, 3, 4, 5, 6].map((i) => space(c + o[t] * i, d, 1, 1, 2, 0)); if (l.some((q, i) => !q || (i > 0 && (s.room[q.at[0]] !== s.room[c] || s.floorH[q.at[0]] !== s.floorH[c] || getEdge(s, g.X(q.at[0]), g.Z(q.at[0]), (t + 2) & 3) !== E_OPEN)))) continue;
      l.forEach((q, i) => { if (i === now) { build(q!, d, 'today', STORAGE, {}); return; } const U = g.room('unit', STORAGE, { floor: s.floorH[c] }); U.sealed = true; for (const [x, z] of q!.cells) g.open(U, x, z); }); g.week = { at: l.map((q) => q!.at[0]), d, now }; return;
    }
  }
}
void isOpen; void E_WALL;
