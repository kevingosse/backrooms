/**
 * Where can a body really go? The generator thinks in cells; this moves somebody with shoulders over a grid of 20 cm,
 * between the real shapes of everything that stands around. A fence between two cells is a fence here.
 */
import { DX, DZ } from '../core/iso.ts';
import type { Built } from '../build/built.ts';
import { CELL, EDGE_HI, EDGE_LO, E_OPEN, E_WALL, Sheet, ceilAt, floorAt, getEdge, isOpen } from './sheet.ts';
import { hollow } from './deep.ts';
import { fence, inShaft } from './spiral.ts';

/** places to stand along one side of a cell */
export const SUB = 6;
export const RAD = 0.25, STEP = 0.34, BODY = 1.7;

/** can somebody at px,pz standing at height y (m) get across side d of cell x,z? Where the floor slopes, what counts is the point of that side nearest to them */
export function passable(s: Sheet, x: number, z: number, d: number, y: number, px = (x + 0.5) * CELL, pz = (z + 0.5) * CELL, body = BODY): boolean {
  if (!isOpen(s, x, z) || !isOpen(s, x + DX[d], z + DZ[d])) return false; const e = getEdge(s, x, z, d); if (e === E_WALL) return false;
  const a = z * s.w + x, b = a + DX[d] + DZ[d] * s.w; let fa = s.floorH[a], fb = s.floorH[b], ca = s.ceilH[a], cb = s.ceilH[b];
  if (s.deep?.tier && (hollow(s, a) || hollow(s, b))) { const n = hollow(s, a) ? b : a; return hollow(s, n) || (s.floorH[n] / 100 <= y + STEP && s.ceilH[n] / 100 >= y + body); } // there are stairs in there, and they know how high they are
  if (s.tilt[a] || s.tilt[b]) { const X = d === 1 ? (x + 1) * CELL : d === 3 ? x * CELL : Math.max(x * CELL, Math.min((x + 1) * CELL, px)), Z = d === 0 ? z * CELL : d === 2 ? (z + 1) * CELL : Math.max(z * CELL, Math.min((z + 1) * CELL, pz)); fa = floorAt(s, a, X, Z); fb = floorAt(s, b, X, Z); ca = ceilAt(s, a, X, Z); cb = ceilAt(s, b, X, Z); }
  if (fb / 100 > y + STEP) return false; const base = Math.max(fa, fb), top = Math.min(base + (e === E_OPEN ? 9999 : EDGE_HI[e]), ca, cb) / 100, lo = (base + (e === E_OPEN ? 0 : EDGE_LO[e])) / 100; return lo <= y + STEP && top >= y + body;
}
/** does the round staircase leave no room for somebody at x,z in cell c? Where it goes down nobody finds their way by looking at the lattice, the hole and all around it is out of bounds */
export const wound = (s: Sheet, c: number, x: number, z: number): boolean => !!s.spiral && inShaft(s, c) && (!s.spiral.up || fence(s.spiral, x, z, s.floorH[c] / 100, RAD, STEP, BODY) !== null);
/** the 36 places of cell c: 1 where a body fits */
export function room36(b: Ground, c: number, o: Uint8Array): Uint8Array {
  const s = b.sheet, x = c % s.w, z = (c / s.w) | 0, y = s.floorH[c] / 100, N = SUB; if (hollow(s, c)) return o.fill(0); const at = (i: number): number => (i + 0.5) / N, hilly = s.tilt[c] !== 0; o.fill(1);
  const high = (i: number, j: number): number => (hilly ? floorAt(s, c, (x + at(i)) * CELL, (z + at(j)) * CELL) / 100 : y), easy = [0, 1, 2, 3].map((d) => !hilly && !(isOpen(s, x + DX[d], z + DZ[d]) && s.tilt[c + DX[d] + DZ[d] * s.w])), all = [0, 1, 2, 3].map((d) => easy[d] && passable(s, x, z, d, y));
  const side = (d: number, i: number, j: number): boolean => (easy[d] ? all[d] : passable(s, x, z, d, high(i, j), (x + at(i)) * CELL, (z + at(j)) * CELL));
  for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { if (!side(0, i, j)) o[j * N + i] = 0; if (!side(2, i, N - 1 - j)) o[(N - 1 - j) * N + i] = 0; if (!side(3, j, i)) o[i * N + j] = 0; if (!side(1, N - 1 - j, i)) o[i * N + N - 1 - j] = 0; }
  // the ends of walls that only touch a corner
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const h = u < 0 ? 3 : 1, k = v < 0 ? 0 : 2, i = u < 0 ? 0 : N - 1, j = v < 0 ? 0 : N - 1, X = (x + at(i)) * CELL, Z = (z + at(j)) * CELL, Y = high(i, j); if (passable(s, x + u, z, k, Y, X, Z) && passable(s, x, z + v, h, Y, X, Z)) continue; o[j * N + i] = o[j * N + i - u] = o[(j - v) * N + i] = 0; }
  if (s.spiral && inShaft(s, c)) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (wound(s, c, (x + at(i)) * CELL, (z + at(j)) * CELL)) o[j * N + i] = 0;
  for (let q = b.colStart[c]; q < b.colStart[c + 1]; q++) {
    const m = b.col[b.colList[q]]; if (!hilly && (m.y0 >= y + BODY || m.y1 <= y + STEP)) continue; const a = (m.yaw * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (hilly) { const Y = high(i, j); if (m.y0 >= Y + BODY || m.y1 <= Y + STEP) continue; } const rx = (x + (i + 0.5) / N) * CELL - m.x, rz = (z + (j + 0.5) / N) * CELL - m.z; if (m.t === 1 ? Math.hypot(rx, rz) < m.hx + RAD : Math.hypot(Math.max(0, Math.abs(rx * cs + rz * sn) - m.hx), Math.max(0, Math.abs(-rx * sn + rz * cs) - m.hz)) < RAD) o[j * N + i] = 0; }
  }
  return o;
}
/** how a body at place i,j of cell c gets across side d of it: 0 not at all, otherwise 1 */
function over(s: Sheet, c: number, d: number, i: number, j: number): boolean { const x = c % s.w, z = (c / s.w) | 0, X = (x + (i + 0.5) / SUB) * CELL, Z = (z + (j + 0.5) / SUB) * CELL; return passable(s, x, z, d, floorAt(s, c, X, Z) / 100, X, Z); }
/** what a flood needs to know about a place */
export type Ground = Pick<Built, 'sheet' | 'col' | 'colStart' | 'colList'>;
/**
 * 36 places per cell: 0 no room for a body, 1 room but nobody gets there from `from`, 2 reached. With `back` it is the other way round:
 * 2 where one can get to `from`. That is not the same, for one can step down further than up
 */
export function flood(b: Ground, from: [number, number][], back = false, ring = 1): Uint8Array {
  const s = b.sheet, N = SUB, C = N * N, o = new Uint8Array(C), at = new Uint8Array(s.w * s.h * C), st: number[] = [], add = (k: number): void => { if (at[k] === 1) { at[k] = 2; st.push(k); } };
  const t = s.tile, inside = (c: number): boolean => { if (!t) return true; const x = (c % s.w) - t.x, z = ((c / s.w) | 0) - t.z; return x >= -t.w * ring && z >= -t.h * ring && x < (1 + ring) * t.w && z < (1 + ring) * t.h; }; // nobody ever gets further than the next block
  for (let c = 0; c < s.w * s.h; c++) if (s.open[c] && inside(c)) at.set(room36(b, c, o), c * C);
  for (const [x, z] of from) { const k = nearest(at, s.w, x, z); if (k >= 0) add(k); }
  while (st.length) { const k = st.pop()!, c = (k / C) | 0, i = k % N, j = ((k % C) / N) | 0; for (let d = 0; d < 4; d++) { const u = i + DX[d], v = j + DZ[d]; if (u >= 0 && v >= 0 && u < N && v < N) { add(c * C + v * N + u); continue; } const n = c + DX[d] + DZ[d] * s.w; if (back ? over(s, n, (d + 2) & 3, (u + N) % N, (v + N) % N) : over(s, c, d, i, j)) add(n * C + ((v + N) % N) * N + ((u + N) % N)); } }
  return at;
}
/** the place with room for a body nearest to a point (m), within the same cell; -1 when there is none */
export function nearest(at: Uint8Array, w: number, x: number, z: number): number {
  const N = SUB, X = Math.floor(x / CELL), Z = Math.floor(z / CELL), c = Z * w + X; let best = -1, bd = 1e9;
  for (let k = 0; k < N * N; k++) if (at[c * N * N + k]) { const d = Math.hypot((X + ((k % N) + 0.5) / N) * CELL - x, (Z + (((k / N) | 0) + 0.5) / N) * CELL - z); if (d < bd) { bd = d; best = c * N * N + k; } } return best;
}
/** was this point (m) reached? */
export function reached(at: Uint8Array, w: number, x: number, z: number): boolean { const k = nearest(at, w, x, z); return k >= 0 && at[k] === 2; }
/** how many of the places of cell c were reached */
export function reachedIn(at: Uint8Array, c: number): number { let n = 0; for (let k = c * SUB * SUB, e = k + SUB * SUB; k < e; k++) if (at[k] === 2) n++; return n; }
/** what is cut off, in square metres, largest first, with the cells it lies in */
export function pockets(s: Sheet, at: Uint8Array, min = 0.6): { area: number; cells: Set<number> }[] {
  const N = SUB, C = N * N, seen = new Uint8Array(at.length), o: { area: number; cells: Set<number> }[] = [];
  for (let k0 = 0; k0 < at.length; k0++) { if (at[k0] !== 1 || seen[k0]) continue; const st = [k0], cells = new Set<number>(); let n = 0; seen[k0] = 1; while (st.length) { const k = st.pop()!, c = (k / C) | 0, i = k % N, j = ((k % C) / N) | 0; n++; cells.add(c); for (let d = 0; d < 4; d++) { const u = i + DX[d], v = j + DZ[d]; let m = c * C + v * N + u; if (u < 0 || v < 0 || u >= N || v >= N) { if (!over(s, c, d, i, j)) continue; m = (c + DX[d] + DZ[d] * s.w) * C + ((v + N) % N) * N + ((u + N) % N); } if (at[m] === 1 && !seen[m]) { seen[m] = 1; st.push(m); } } } const area = (n * CELL * CELL) / C; if (area >= min) o.push({ area, cells }); }
  return o.sort((a, b) => b.area - a.area);
}
/** is the straight way between the middles of two neighbouring cells free for a body? */
export function clearWay(b: Ground, c: number, n: number): boolean {
  const s = b.sheet, W = s.w, x0 = ((c % W) + 0.5) * CELL, z0 = (((c / W) | 0) + 0.5) * CELL, x1 = ((n % W) + 0.5) * CELL, z1 = (((n / W) | 0) + 0.5) * CELL, hilly = s.tilt[c] || s.tilt[n], y0 = s.floorH[c] / 100;
  if (s.spiral && (inShaft(s, c) || inShaft(s, n))) for (let k = 0; k <= 8; k++) if (wound(s, k < 4 ? c : n, x0 + ((x1 - x0) * k) / 8, z0 + ((z1 - z0) * k) / 8)) return false;
  for (const q of [c, n]) for (let i = b.colStart[q]; i < b.colStart[q + 1]; i++) { const m = b.col[b.colList[i]]; if (!hilly && (m.y0 >= y0 + BODY || m.y1 <= y0 + STEP)) continue; const a = (m.yaw * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a); for (let k = 0; k <= 8; k++) { if (hilly) { const y = floorAt(s, k < 4 ? c : n, x0 + ((x1 - x0) * k) / 8, z0 + ((z1 - z0) * k) / 8) / 100; if (m.y0 >= y + BODY || m.y1 <= y + STEP) continue; } const rx = x0 + ((x1 - x0) * k) / 8 - m.x, rz = z0 + ((z1 - z0) * k) / 8 - m.z; if (m.t === 1 ? Math.hypot(rx, rz) < m.hx + RAD : Math.hypot(Math.max(0, Math.abs(rx * cs + rz * sn) - m.hx), Math.max(0, Math.abs(-rx * sn + rz * cs) - m.hz)) < RAD) return false; } }
  return true;
}
