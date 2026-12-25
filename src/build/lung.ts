/**
 * WALLS THAT BREATHE (the LIVING ROOM, see gen/named.ts). A thing of the type `lung` says so of the wall behind it: the wall itself is then built from many small pieces (build/mesher.ts), each of which knows how far it comes out
 * when the lungs are full, and how much more light it gets then. How full they are is the same everywhere: game/breath.ts.
 */
import { relief } from '../gen/props_told.ts';
import { CELL } from '../world/sheet.ts';

/** how far something comes out for one step of the byte that says so (m) */
export const PUFF = 0.0005;
/** below that there is a skirting board, and that has been nailed on */
const FOOT = 0.13;
export interface Lung {
  /** how high the wall is (m) */ h: number;
  /** how far it comes out in the middle (m) */ a: number;
  /** what does not move: 1 its left end, 2 its right end, as seen from in front of it */ e: number;
  /** how much one sees of its ribs, 0 to 1 */ r: number;
  /** who is in it, and how far to the right of the middle (m): 1 a hand, 2 somebody tall, 3 somebody who leans their head, 4 somebody who sits, with ears */ who: [number, number][];
  /** where most of the light comes from, seen from its left end and from its right end: how far to the right, and how far up, for each metre it is away */ lx: number; ly: number; mx: number; my: number;
}
const step = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** paper drawn tight over something round that is r wide and H high, d from the middle of it. It does not follow it down to the wall, it goes there by the shortest way */
const over = (d: number, r: number, H: number): number => { const q = d / r; return q < 1 ? H * (1 - 0.3 * q * q) : 0.7 * H * Math.exp((r - d) / (0.028 + 0.32 * r)); };
const bone = (x: number, y: number, ax: number, ay: number, bx: number, by: number, ra: number, rb: number, H: number): number => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return over(Math.hypot(x - ax - dx * t, y - ay - dy * t), ra + (rb - ra) * t, H); };
const egg = (x: number, y: number, cx: number, cy: number, rx: number, ry: number, H: number): number => { const r = Math.min(rx, ry); return over(Math.hypot((x - cx) / rx, (y - cy) / ry) * r, r, H); };
/** all of them together: the highest one, and a little more where two of them meet */
const most = (l: number[]): number => { let s = 0; for (const v of l) s += Math.pow(Math.max(0, v), 5); return Math.pow(s, 0.2); };

/** whoever is behind the paper: how far they push it out at x, y (m) */
function figure(who: number, x: number, y: number): number {
  if (who === 1) { // a right hand, held flat against it from behind, so that one sees it as a left one
    y -= 1.36; const f: [number, number, number, number][] = [[-0.034, 0.05, -0.047, 0.118], [-0.011, 0.057, -0.015, 0.139], [0.013, 0.055, 0.018, 0.133], [0.035, 0.045, 0.049, 0.104]];
    return most([egg(x, y, 0, 0, 0.046, 0.055, 0.03), ...f.map(([a, b, c, d]) => bone(x, y, a, b, c, d, 0.0105, 0.0095, 0.03)), bone(x, y, 0.036, -0.02, 0.078, 0.036, 0.0145, 0.011, 0.03), bone(x, y, 0, -0.06, -0.012, -0.3, 0.031, 0.038, 0.019)]);
  }
  if (who === 4) { // a dog, looking this way
    return most([egg(x, y, 0, 0.75, 0.078, 0.085, 0.046), egg(x, y, 0.004, 0.695, 0.034, 0.046, 0.068), ...[-1, 1].flatMap((q) => [bone(x, y, q * 0.066, 0.815, q * 0.108, 0.725, 0.024, 0.017, 0.041), bone(x, y, q * 0.066, 0.44, q * 0.07, 0.1, 0.031, 0.028, 0.044), egg(x, y, q * 0.068, 0.075, 0.036, 0.026, 0.05), egg(x, y, q * 0.15, 0.21, 0.06, 0.11, 0.032), egg(x, y, q * 0.165, 0.085, 0.045, 0.026, 0.036)]), bone(x, y, 0, 0.6, 0, 0.34, 0.085, 0.118, 0.036)]);
  }
  const k = who === 3 ? 0.93 : 1, X = x / k, Y = y / k, lean = who === 3 ? 0.2 : -0.03, hx = -Math.sin(lean) * 0.13, hy = 1.5 + Math.cos(lean) * 0.125, c = Math.cos(lean), s = Math.sin(lean), fx = (X - hx) * c + (Y - hy) * s, fy = -(X - hx) * s + (Y - hy) * c, w = who === 3 ? 0.9 : 1;
  const face = Math.hypot(fx / 0.086, fy / 0.122) < 1.5 ? 0.42 * Math.max(0, relief(fx * 1.18, (fy - 0.02) * 1.18, true)) * step(1.35, 0.85, Math.hypot(fx / 0.086, fy / 0.122)) : 0;
  return k * (face + most([egg(fx, fy, 0, 0, 0.079, 0.112, 0.042), bone(X, Y, 0, 1.47, hx * 0.5, 1.52, 0.05, 0.045, 0.022), bone(X, Y, -0.12 * w, 1.405, 0.12 * w, 1.405, 0.058, 0.058, 0.034), bone(X, Y, 0, 1.3, 0, 1.08, 0.158 * w, 0.125 * w, 0.036), egg(X, Y, 0, 0.94, 0.15, 0.13, 0.033),
    ...[-1, 1].flatMap((q) => [bone(X, Y, q * 0.196 * w, 1.375, q * 0.236 * w, 1.12, 0.046, 0.039, 0.033), bone(X, Y, q * 0.236 * w, 1.12, q * 0.232 * w, 0.88, 0.037, 0.028, 0.034), egg(X, Y, q * 0.23 * w, 0.805, 0.034, 0.062, 0.036), bone(X, Y, q * 0.082, 0.86, q * 0.092, 0.5, 0.066, 0.05, 0.034), bone(X, Y, q * 0.092, 0.5, q * 0.096, 0.13, 0.048, 0.034, 0.032)])]));
}

/** how far the wall comes out at full lungs (m). x: to the right of its middle, as one looks at it, y: above the floor */
export function swell(p: Lung, x: number, y: number): number {
  const v = (y - FOOT) / (p.h - FOOT); if (v <= 0 || v >= 1) return 0; const s = Math.sin(v * Math.PI), u = x / CELL + 0.5, ends = (p.e & 1 ? step(0, 1, u) : 1) * (p.e & 2 ? step(1, 0, u) : 1);
  let d = p.a * Math.pow(s, 0.85) * ends;
  if (p.r) { const w = CELL / 3, c = x - (y - p.h * 0.5) * 0.11 - 0.05 * s, q = c / w - Math.round(c / w); d += p.r * (0.026 * Math.exp(-Math.pow((q * w) / 0.052, 2)) - 0.008) * step(0.02, 0.2, v) * step(1, 0.86, v) * ends; }
  if (p.who.length) { d = Math.max(0, d); let m = 0; for (const [k, at] of p.who) if (Math.abs(x - at) < 0.75) m = Math.max(m, figure(k, x - at, y)); d += m * step(0, 0.045, v); }
  return Math.max(0, Math.min(PUFF * 255, d));
}
/** how finely it has to be cut: columns and rows */
export const fine = (p: Lung): [number, number] => (p.who.some(([k]) => k === 1) ? [96, 150] : p.who.length ? [84, 150] : p.r ? [36, 24] : [8, 16]);
export const lungOf = (p: Record<string, unknown>): Lung => { const n = (k: string, d: number): number => (typeof p[k] === 'number' ? (p[k] as number) : d); return { h: n('h', 2.55), a: n('a', 0.05), e: n('e', 0), r: n('r', 0), who: typeof p.who === 'string' ? p.who.split(',').map((q) => { const [k, at] = q.split('@').map(Number); return [k, at] as [number, number]; }) : [], lx: n('lx', 0), ly: n('ly', 0.6), mx: n('mx', 0), my: n('my', 0.6) }; };

/** four numbers for each point: how far along the wall and how far up (0 … 1), how far it comes out (steps of PUFF), and how much more light it gets then (128: no more). And triangles */
export interface Skin { p: number[]; t: number[] }
/** a0, a1: where the wall begins and ends (m from the left end of the side of the cell), high: how high it is */
export function skin(p: Lung, a0: number, a1: number, high: number): Skin {
  const [nu, nv] = fine(p), xs = [a0]; for (let i = 0; i <= nu; i++) { const a = (i / nu) * CELL; if (a > a0 + 1e-3 && a < a1 - 1e-3) xs.push(a); } xs.push(a1);
  // one more all around, so that whoever stands next to it comes to the same result
  const e = 0.004, X = [xs[0] - e, ...xs, a1 + e], Y = [-e, ...Array.from({ length: nv + 1 }, (_, j) => (j / nv) * high), high + e], W = xs.length, V = X.length, D = Y.flatMap((y) => X.map((x) => swell(p, x - CELL / 2, y))), out: Skin = { p: [], t: [] };
  for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) {
    const k = (j + 1) * V + i + 1, x = xs[i] - CELL / 2, side = i === 0 || i === W - 1, gx = side ? (swell(p, x + e, Y[j + 1]) - swell(p, x - e, Y[j + 1])) / (2 * e) : (D[k + 1] - D[k - 1]) / (X[i + 2] - X[i]), gy = (D[k + V] - D[k - V]) / (Y[j + 2] - Y[j]);
    out.p.push((xs[i] - a0) / (a1 - a0), j / nv, Math.round(D[k] / PUFF), Math.round(128 + 102 * Math.tanh(-(gx * (p.lx + ((p.mx - p.lx) * xs[i]) / CELL) + gy * (p.ly + ((p.my - p.ly) * xs[i]) / CELL)) * 0.95)));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i + 1 < W; i++) { const k = j * W + i; out.t.push(k, k + 1, k + W + 1, k, k + W + 1, k + W); }
  // what is next to it may not breathe
  for (const i of [0, W - 1]) { let any = false; for (let j = 0; j <= nv; j++) any ||= out.p[(j * W + i) * 4 + 2] > 1; if (!any) continue; const at = out.p.length / 4; for (let j = 0; j <= nv; j++) { const k = (j * W + i) * 4; out.p.push(out.p[k], out.p[k + 1], 0, 128); } for (let j = 0; j < nv; j++) { const f = j * W + i, g = f + W, b = at + j, c = b + 1; if (i) out.t.push(f, b, c, f, c, g); else out.t.push(b, f, g, b, g, c); } }
  return out;
}
