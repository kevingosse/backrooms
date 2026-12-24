/**
 * Places that have never been coloured in, or not all of them. How much of a cell is still a drawing is said at its four
 * corners (Sheet.raw), so that the edge of it does not run along the lattice. See render/pencil.ts for what it looks like.
 */
import { RNG } from '../core/rng.ts';
import { E_WALL, Sheet, about, spokes } from '../world/sheet.ts';
import type { Gen } from './gen.ts';

/** 1: all of it. 2: some of the rooms. 3: wherever nobody got to */
export type Bare = 1 | 2 | 3;

/** soft noise on the cells. In a place without an edge it fits together again after n cells */
function patches(r: RNG, step: number, w: number, h: number, wrap: number): (x: number, z: number) => number {
  const W = wrap ? wrap / step : Math.ceil(w / step) + 2, H = wrap ? wrap / step : Math.ceil(h / step) + 2, v = Array.from({ length: W * H }, () => r.next()), at = (a: number, b: number): number => v[(((b % H) + H) % H) * W + (((a % W) + W) % W)], ease = (t: number): number => t * t * (3 - 2 * t);
  return (x, z) => { const a = Math.floor(x / step), b = Math.floor(z / step), u = ease(x / step - a), t = ease(z / step - b); return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - t) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * t; };
}

/** which cells nobody has coloured in. What belongs to a way out, or to a room they know, is always finished */
export function leaveBare(g: Gen, how: Bare, seed: number): void {
  const s = g.s, r = new RNG(seed), t = g.torus ? 36 : 0, n = patches(r, 6, g.W, g.H, t), b = (g.bare ??= new Uint8Array(s.open.length)), rooms = g.rooms.filter((R) => R.cells.length && !['hinge', 'attractor', 'kin'].includes(R.kind)), pick = new Set<number>();
  if (how === 2) { const all = rooms.reduce((a, R) => a + R.cells.length, 0); let m = 0; for (const R of r.shuffle([...rooms])) { if (m > all * 0.45) break; pick.add(R.id); m += R.cells.length; } }
  for (const R of rooms) for (const c of R.cells) if (!s.frozen[c] && (how === 1 || (how === 2 ? pick.has(R.id) : n(g.X(c), g.Z(c)) > 0.5))) b[c] = 1;
}

/** from cells to corners: each has the mean of all cells that meet there without a wall between them. What is fixed keeps what it had, and the rest gives way */
export function blend(s: Sheet, b: Uint8Array): void {
  const val = (c: number, i: number): number => (s.raw[c] >>> (8 * i)) & 255;
  for (let z = 0; z <= s.h; z++) for (let x = 0; x <= s.w; x++) {
    const a = about(s, x, z), k = spokes(s, x, z), ok = a.map((c, i) => (i === 0 ? x > 0 && z > 0 : i === 1 ? x < s.w && z > 0 : i === 2 ? x < s.w && z < s.h : x > 0 && z < s.h) && s.open[c] === 1), of = [0, 1, 2, 3];
    for (let q = 0; q < 2; q++) for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; if (ok[i] && ok[j] && k[i] !== E_WALL) { const m = Math.min(of[i], of[j]); for (let e = 0, A = of[i], B = of[j]; e < 4; e++) if (of[e] === A || of[e] === B) of[e] = m; } }
    for (const id of new Set(of)) { // about[i] is north-west, north-east, south-east, south-west of the node, which is therefore its corner i + 2
      const l = [0, 1, 2, 3].filter((i) => of[i] === id && ok[i]); if (!l.length) continue; const f = l.find((i) => s.frozen[a[i]]), v = f !== undefined ? val(a[f], (f + 2) & 3) : Math.round((255 * l.reduce((m, i) => m + b[a[i]], 0)) / l.length);
      for (const i of l) if (!s.frozen[a[i]]) { const e = 8 * ((i + 2) & 3); s.raw[a[i]] = ((s.raw[a[i]] & ~(255 << e)) | (v << e)) >>> 0; }
    }
  }
}
