/**
 * Where everything is kept that is not needed at the moment, rooms included: corridors with one door next to the other, all of them in the same colour, and what there is behind the few that are open.
 * What that is has to be decided while there is still space for it, so it is decided here. What it looks like is in decor_store.ts.
 */
import { DX, DZ, isoCX, isoCZ, isoInv } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { E_DOOR, E_OPEN, E_WALL, E_WIDE, getEdge, setEdge, slope } from '../world/sheet.ts';
import { BIOMES, METRO, POOLS, STORAGE, STUDIO, WEATHER } from './biomes.ts';
import type { Gen, Room } from './gen.ts';

/** room: what has been made for it, or the hall it stands in. at: the cells in front of its door, d: where it is from there. k: what is in it. box: which cells it has, if it is one of those in a hall, which have no ceiling */
export interface Unit { room: number; at: number[]; d: number; k: string; box?: [number, number, number, number]; /** in a room that has been put away: next to the door it was put in through, the cell where it had one of its own */ back?: number }
/** can a room of this area be put away? */
export const fits = (biome: number): boolean => !NOT.has(biome);
/** One building, one colour */
export const PAINT = [0xd8601c, 0xe2b31a, 0x2860b0, 0x2a7a40, 0xb0231d], paint = (seed: number): number => PAINT[hashInts(seed, 4141) % PAINT.length];
/** how wide its door is (cells), how much space it needs along the wall and away from it, and how often there is one */
interface Need { n: 1 | 2; w: [number, number]; h: [number, number]; k: number }
export const KEPT: Record<string, Need> = {
  chairs: { n: 2, w: [3, 4], h: [3, 4], k: 2 }, people: { n: 2, w: [3, 4], h: [3, 3], k: 1.5 }, door: { n: 2, w: [2, 3], h: [3, 3], k: 2 }, pool: { n: 2, w: [3, 4], h: [3, 4], k: 2.6 }, moon: { n: 2, w: [2, 3], h: [3, 3], k: 2 }, dogs: { n: 2, w: [3, 3], h: [2, 3], k: 1.8 },
  car: { n: 2, w: [2, 2], h: [4, 4], k: 1.8 }, bed: { n: 1, w: [2, 3], h: [3, 3], k: 2.4 }, trees: { n: 2, w: [3, 3], h: [3, 3], k: 1.6 }, sun: { n: 2, w: [3, 3], h: [3, 3], k: 1.6 }, window: { n: 1, w: [2, 2], h: [3, 3], k: 2 }, clocks: { n: 1, w: [2, 2], h: [3, 3], k: 1.4 },
  nest: { n: 2, w: [2, 2], h: [2, 2], k: 2 }, tvs: { n: 2, w: [2, 3], h: [3, 3], k: 1.8 }, phone: { n: 2, w: [3, 3], h: [3, 3], k: 1.3 }, exits: { n: 2, w: [2, 2], h: [2, 3], k: 1.6 }, tub: { n: 1, w: [2, 2], h: [3, 3], k: 1.3 }, nothing: { n: 2, w: [2, 3], h: [2, 3], k: 1.5 },
  boxes: { n: 2, w: [2, 3], h: [2, 3], k: 2.6 }, stairs: { n: 2, w: [2, 2], h: [4, 4], k: 2 }, snowman: { n: 1, w: [2, 2], h: [2, 2], k: 1.3 }, fire: { n: 2, w: [3, 3], h: [3, 3], k: 1.2 },
};
/** in the order in which they are counted on the list */
export const SCENES_KEPT = Object.keys(KEPT);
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
    for (const c of q.at) { setEdge(s, g.X(c), g.Z(c), d, q.at.length > 1 ? E_WIDE : E_DOOR); g.flat.add(c); g.flat.add(c + o[d]); } g.join(C.id, U.id); g.units.push({ room: U.id, at: q.at, d, k });
    if (k === 'room') { const l = q.cells.map(([x, z]) => g.c(x, z)).filter((c) => s.room[c - o[d]] !== U.id && !q.at.includes(c - o[d])); if (l.length) { const away = (c: number): number => Math.min(...q.at.map((a) => Math.abs(g.X(c - o[d]) - g.X(a)) + Math.abs(g.Z(c - o[d]) - g.Z(a)))); l.sort((a, b) => away(b) - away(a)); g.units[g.units.length - 1].back = l[0]; } } return U;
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

/** how high the rows of doors are where the hall goes on above them (cm) */
export const LOW = 250;
/** is there one of them in this cell of the pattern? In between it is three cells wide, along them and across */
const inRow = (u: number, v: number): boolean => { const a = mod(u, 9), b = mod(v, 12); return (a < 3 || a > 5) && (b < 3 || b > 5); };
/** the cell next to this one. In a hall without an end the last one is next to the first */
export const beside = (g: Gen, c: number, d: number): number => { let x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (g.torus) { x = mod(x, g.W); z = mod(z, g.H); } else if (x < 0 || z < 0 || x >= g.W || z >= g.H) return -1; return g.c(x, z); };
/** what is between the two. Where a hall without an end meets itself there is nothing */
export const between = (g: Gen, c: number, d: number): number => { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; return g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H) ? E_OPEN : getEdge(g.s, g.X(c), g.Z(c), d); };
/** what fits into one of those that have no ceiling, and does not need one */
const BARE: [string, number][] = [['boxes', 3], ['nothing', 1.5], ['bed', 2], ['moon', 1.6], ['exits', 1.6], ['tvs', 1.8], ['door', 2], ['snowman', 1], ['chairs', 2], ['people', 1.2], ['tub', 1.2], ['clocks', 1.2]];
/**
 * ROWS OF THEM in a hall that is twice as high. They are as solid as houses, except for those that are open.
 * There has to be a way from every door of the hall to every other one, and the pattern knows nothing about that, so some of it is taken away again
 */
export function rows(g: Gen, R: Room, L: Parameters<typeof isoInv>[0], seed: number): void {
  const s = g.s, inv = isoInv(L), own = new Set(R.cells), r = new RNG(hashInts(seed, 1803)), dirs = [0, 1, 2, 3], full = new Set<number>(), free = (c: number): boolean => !s.frozen[c] && !R.clear?.has(c) && s.floorH[c] === R.floor && s.ceilH[c] === R.floor + R.ceil && !s.tilt[c] && !s.wet[c];
  const step = (c: number, d: number): number => { const n = beside(g, c, d); return n >= 0 && own.has(n) && between(g, c, d) === E_OPEN ? n : -1; }, mouth = (c: number): boolean => dirs.some((d) => { const n = beside(g, c, d); return n >= 0 && !!s.open[n] && (!own.has(n) || between(g, c, d) !== E_OPEN) && between(g, c, d) !== E_WALL; });
  for (const c of R.cells) if (inRow(isoCX(inv, g.X(c), g.Z(c)), isoCZ(inv, g.X(c), g.Z(c))) && free(c) && !mouth(c)) full.add(c);
  for (let i = 0; i < 40; i++) { // what cannot be reached gets a way out to where it can
    const part = new Map<number, number>(), size: number[] = []; for (const c0 of R.cells) { if (full.has(c0) || part.has(c0)) continue; const l = [c0], n = size.length; part.set(c0, n); let k = 0; while (l.length) { const c = l.pop()!; k++; for (const d of dirs) { const e = step(c, d); if (e >= 0 && !full.has(e) && !part.has(e)) { part.set(e, n); l.push(e); } } } size.push(k); }
    if (size.length < 2) break; const main = size.indexOf(Math.max(...size)), some = size.findIndex((_, n) => n !== main), from = new Map<number, number>(), q: number[] = []; for (const [c, n] of part) if (n === some) { from.set(c, -1); q.push(c); }
    let end = -1; for (let j = 0; j < q.length && end < 0; j++) for (const d of dirs) { const e = step(q[j], d); if (e < 0 || from.has(e)) continue; from.set(e, q[j]); q.push(e); if (part.has(e)) { end = e; break; } } if (end < 0) break; for (let c = end; c >= 0; c = from.get(c)!) full.delete(c);
  }
  for (let more = true; more; ) { more = false; for (const c of full) if (dirs.filter((d) => { const e = step(c, d); return e >= 0 && full.has(e); }).length < 2) { full.delete(c); more = true; } }
  // some of them are open
  const bare = r.shuffle(BARE.flatMap(([k, n]) => Array.from({ length: Math.round(n * 2) }, () => k))), used = new Set<number>(), had = new Set<string>(); let n = Math.round(full.size * (g.torus ? 0.009 : 0.014)); const o = DX.map((x, d) => x + DZ[d] * g.W);
  for (const c of r.shuffle([...full].sort((a, b) => a - b))) for (const d of r.shuffle([0, 1, 2, 3])) {
    if (n <= 0) break; const t = (d + 1) & 3, x0 = g.X(c), z0 = g.Z(c), X = (i: number, j: number): number => x0 + DX[t] * i + DX[d] * j, Z = (i: number, j: number): number => z0 + DZ[t] * i + DZ[d] * j, at = (i: number, j: number): number => (X(i, j) < 1 || Z(i, j) < 1 || X(i, j) > g.W - 2 || Z(i, j) > g.H - 2 ? -1 : g.c(X(i, j), Z(i, j)));
    let ok = true; for (let j = -1; j < 3 && ok; j++) for (let i = -1; i < 3 && ok; i++) { const e = at(i, j), out = j < 0; if (e < 0 || used.has(e) || (out ? !own.has(e) || full.has(e) || s.frozen[e] || s.floorH[e] !== R.floor : !full.has(e))) ok = false; else if (!out && j < 2 && i >= 0 && i < 2 && (between(g, e, d) !== E_OPEN || between(g, e, t) !== E_OPEN)) ok = false; }
    if (!ok || !((((d - L.k) & 3) & 1))) continue; const k = bare.find((q) => !had.has(q)) ?? r.pick(bare); had.add(k); for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) used.add(at(i, j)); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) full.delete(at(i, j));
    g.units.push({ room: R.id, at: [c - o[d], c - o[d] + o[t]], d, k, box: [Math.min(X(0, 0), X(1, 1)), Math.min(Z(0, 0), Z(1, 1)), Math.max(X(0, 0), X(1, 1)), Math.max(Z(0, 0), Z(1, 1))] }); n--;
  }
  for (const c of full) { s.floorH[c] = R.floor + LOW; s.fMat[c] = M.attic; }
}
