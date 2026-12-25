/**
 * A horse, for whoever needs one. NIGHTMARE: it comes at night and stands beside the bed. CLOTHES HORSE: they hang the washing on it.
 * What was said about them is in told.ts. It is an ordinary horse, 1.44 m high where the neck begins, and it looks along -z.
 */
import type { V3 } from '../core/math.ts';
import { M, X_EYE, X_SHADE } from '../world/mats.ts';
import type { MB } from '../build/mb.ts';
import { cap, ell, smin } from './props_odd.ts';
import { peg, sock } from './props_season.ts';
import { defProp, num } from './registry.ts';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)), step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => { const q = clamp(t, 0, 1), f = (s: number): number => Math.round(((a >> s) & 255) * (1 - q) + ((b >> s) & 255) * q) << s; return f(16) | f(8) | f(0); };
type F = (x: number, y: number, z: number) => number;

/** turn: how far it has turned its head to its right (degrees). rest: which hind leg has nothing to do, 1 or -1 */
interface Look { coat: number; dark: number; mane: number; turn: number; rest: number }
interface Horse { body: F; at(p: V3): V3; crest(t: number): V3 }

function shapes(o: Look): Horse & { all: F; hair: F } {
  const T = (o.turn * Math.PI) / 180, P = -0.5; // the neck turns round an upright line at P
  const bend = (x: number, y: number, z: number, dir: number): [number, number] => { const q = z - P, s = Math.hypot(x, q); if (!T || y < 0.95 || q > 0.12) return [x, z]; const a = dir * T * step(0.05, 0.62, s) * step(0.95, 1.12, y), C = Math.cos(a), S = Math.sin(a); return [x * C - q * S, x * S + q * C + P]; };
  const trunk: F = (x, y, z) => {
    let d = ell(x, y, z, [0, 1.05, 0.04], [0.262, 0.272, 0.52]); d = smin(d, ell(x, y, z, [0, 1.05, -0.42], [0.21, 0.3, 0.255]), 0.12); d = smin(d, ell(x, y, z, [0, 1.125, 0.5], [0.236, 0.245, 0.3]), 0.12);
    d = smin(d, cap(x, y, z, [0, 1.335, -0.4], [0, 1.275, -0.02], 0.072, 0.07), 0.12); d = smin(d, cap(x, y, z, [0, 1.27, 0.0], [0, 1.29, 0.46], 0.075, 0.095), 0.1); return smin(d, ell(x, y, z, [0, 1.0, -0.6], [0.15, 0.17, 0.13]), 0.1);
  };
  const front: F = (e, y, z) => { // e: how far from the middle
    let d = cap(e, y, z, [0.12, 1.02, -0.47], [0.135, 0.82, -0.4], 0.115, 0.078); d = smin(d, cap(e, y, z, [0.135, 0.82, -0.415], [0.13, 0.49, -0.44], 0.072, 0.045), 0.05); d = smin(d, ell(e, y, z, [0.13, 0.462, -0.447], [0.046, 0.056, 0.05]), 0.025);
    d = smin(d, cap(e, y, z, [0.13, 0.43, -0.44], [0.13, 0.17, -0.43], 0.034, 0.03), 0.02); d = smin(d, ell(e, y, z, [0.13, 0.158, -0.428], [0.038, 0.04, 0.043]), 0.015); return smin(d, cap(e, y, z, [0.13, 0.15, -0.433], [0.13, 0.07, -0.478], 0.032, 0.041), 0.015);
  };
  const hind: F = (e, y, z) => {
    let d = ell(e, y, z, [0.125, 0.98, 0.53], [0.112, 0.25, 0.205]); d = smin(d, cap(e, y, z, [0.13, 0.9, 0.46], [0.145, 0.75, 0.41], 0.13, 0.085), 0.06); d = smin(d, cap(e, y, z, [0.14, 0.77, 0.42], [0.135, 0.57, 0.62], 0.086, 0.048), 0.05); d = smin(d, cap(e, y, z, [0.135, 0.63, 0.7], [0.135, 0.53, 0.652], 0.022, 0.043), 0.03);
    d = smin(d, cap(e, y, z, [0.135, 0.52, 0.647], [0.13, 0.19, 0.602], 0.04, 0.033), 0.025); d = smin(d, ell(e, y, z, [0.13, 0.172, 0.6], [0.04, 0.042, 0.045]), 0.015); return smin(d, cap(e, y, z, [0.13, 0.163, 0.594], [0.13, 0.076, 0.548], 0.034, 0.042), 0.015);
  };
  const neck: F = (x, y, z) => { const e = x * 1.55; let d = cap(e, y, z, [0, 1.12, -0.52], [0, 1.66, -0.93], 0.215, 0.118); d = smin(d, cap(e, y, z, [0, 1.36, -0.42], [0, 1.64, -0.7], 0.07, 0.08), 0.1); d = smin(d, cap(e, y, z, [0, 1.64, -0.7], [0, 1.8, -0.95], 0.08, 0.062), 0.08); return d / 1.25; };
  const head: F = (x, y, z) => {
    const e = Math.abs(x); let d = cap(x * 1.14, y, z, [0, 1.74, -1.03], [0, 1.46, -1.335], 0.1, 0.068); d = smin(d, ell(x, y, z, [0, 1.648, -1.05], [0.076, 0.135, 0.126]), 0.05); d = smin(d, cap(x, y, z, [0, 1.775, -1.1], [0, 1.495, -1.392], 0.046, 0.044), 0.04);
    d = smin(d, ell(x, y, z, [0, 1.428, -1.378], [0.061, 0.062, 0.064]), 0.04); d = smin(d, ell(x, y, z, [0, 1.378, -1.33], [0.036, 0.026, 0.04]), 0.03); d = smin(d, ell(e, y, z, [0.066, 1.698, -1.125], [0.031, 0.034, 0.044]), 0.025); d = Math.max(d, -ell(e, y, z, [0.097, 1.69, -1.13], [0.028, 0.0205, 0.027])); // where the eyes are
    d = Math.max(d, -ell(e, y, z, [0.042, 1.432, -1.434], [0.0135, 0.022, 0.018])); return Math.max(d, -cap(e, y, z, [0, 1.386, -1.41], [0.062, 1.412, -1.325], 0.0055, 0.004));
  };
  const ears: F = (x, y, z) => { const e = Math.abs(x); return Math.max(cap(e, y, z, [0.05, 1.835, -0.975], [0.066, 1.985, -0.995], 0.031, 0.006), -cap(e, y, z, [0.06, 1.86, -1.012], [0.069, 1.975, -1.014], 0.02, 0.004)); };
  const crest = (t: number): V3 => (t < 0.5 ? [0, 1.43 + (1.72 - 1.43) * t * 2, -0.42 - 0.28 * t * 2] : [0, 1.72 + 0.14 * (t - 0.5) * 2, -0.7 - 0.27 * (t - 0.5) * 2]);
  const locks = Array.from({ length: 15 }, (_, i) => { const t = i / 14, [, y, z] = crest(t), l = 0.2 + 0.07 * Math.sin(i * 2.3), o2 = 0.072 + 0.022 * Math.sin(i * 1.7); return [[0, y, z], [o2, y - l * 0.42, z + 0.02], [o2 + 0.03, y - l, z + 0.045 + 0.02 * Math.sin(i * 3.1)]] as [V3, V3, V3]; });
  const mane: F = (x, y, z) => { let d = 9; for (const [a, m, c] of locks) { if (Math.abs(z - m[2]) > 0.14) continue; d = smin(d, Math.min(cap(x, y, z, a, m, 0.03, 0.027), cap(x, y, z, m, c, 0.027, 0.007)), 0.014); } const f = Math.min(cap(x, y, z, [0, 1.85, -0.97], [0.012, 1.785, -1.125], 0.03, 0.027), cap(x, y, z, [0.012, 1.785, -1.125], [0.02, 1.68, -1.185], 0.026, 0.006)); return Math.min(d, f) + 0.004 * Math.sin(z * 170 + y * 31) + 0.0025 * Math.sin(z * 390 - y * 60); };
  const tail: F = (x, y, z) => { let d = cap(x, y, z, [0, 1.285, 0.74], [0, 1.19, 0.86], 0.045, 0.058); d = smin(d, cap(x, y, z, [0, 1.19, 0.86], [0, 0.78, 0.9], 0.058, 0.074), 0.05); d = smin(d, cap(x, y, z, [0, 0.78, 0.9], [0.02, 0.36, 0.85], 0.074, 0.018), 0.05); const a = Math.atan2(x, z - 0.88); return d + (0.007 * Math.sin(a * 13 + y * 4) + 0.004 * Math.sin(a * 29 - y * 9)) * step(1.27, 1.12, y); };
  const body: F = (x, Y, Z) => { const [X, z] = bend(x, Y, Z, -1), y = Y; let d = trunk(X, y, z); if (z < -0.2 && y > 0.85) d = smin(d, neck(X, y, z), 0.09); if (z < -0.75 && y > 1.2) d = smin(d, head(X, y, z), 0.045); return d; };
  const legs: F = (x, y, z) => { const e = Math.abs(x); if (z < 0) return front(e, y, z + (x > 0 ? 0.035 : -0.02) * step(0.95, 0.3, y)); const k = x * o.rest > 0 ? 1 : 0; return hind(e, y - 0.024 * k * step(0.6, 0.1, y), z + (k ? 0.1 : -0.04) * step(0.95, 0.35, y)); };
  const hair: F = (x, y, z) => { let d = 9; if (z > 0.6) d = tail(x, y, z); if (z < -0.3 && y > 1.1) { const [X, Z] = bend(x, y, z, -1); d = Math.min(d, mane(X, y, Z)); } return d; };
  const all: F = (x, y, z) => { let d = body(x, y, z); if (y < 1.25) d = smin(d, legs(x, y, z), 0.06); if (y > 1.75) { const [X, Z] = bend(x, y, z, -1); d = smin(d, ears(X, y, Z), 0.014); } return Math.min(d, hair(x, y, z)); };
  const at = (p: V3): V3 => { let [x, , z] = p; const [X, Z] = bend(p[0], p[1], p[2], 1); x = X; z = Z; return [x, p[1], z]; };
  return { body, all, hair, at, crest };
}

/** what everybody would call a horse. Its eyes are on whoever is there */
function horse(b: MB, o: Look): Horse {
  const s = shapes(o), color: F = (x, y, z) => { if (s.hair(x, y, z) < 0.0045) return o.mane; const n = 0.5 + 0.5 * Math.sin(x * 23 + z * 17) * Math.sin(y * 19 - z * 11); let c = mix(o.coat, o.dark, 0.16 * n); c = mix(c, o.dark, step(0.62, 0.34, y)); return mix(c, o.dark, step(1.52, 1.4, y) * step(-1.02, -1.2, z) * 0.85); };
  b.tess = 0.1; b.mat(M.pCoat, 0xffffff).tri(); b.sdf(s.all, [-0.78, 0.045, -1.52], [0.78, 2.02, 1.0], 0.0208, { color, ao: 0.1 });
  for (const e of [1, -1]) { const E = s.at([e * 0.0725, 1.6905, -1.1305]); b.emit(X_EYE, 0x2b170b, 0.0262 * 160).sphere(E[0], E[1], E[2], 0.0262, 0.0262, 0.0262, 20); }
  b.mat(M.pPlastic, 0x2b2622); for (const e of [1, -1]) { const f = e > 0 ? -0.035 : 0.02, k = e * o.rest > 0 ? 1 : 0, h = k ? -0.1 : 0.04; b.cyl([e * 0.13, 0, -0.505 + f], [e * 0.13, 0.078, -0.474 + f], 0.06, 0.046, 18); if (k) { b.push(e * 0.13, 0.02, 0.525 + h, 0, -34); b.cyl([0, 0.0, -0.012], [0, 0.078, 0.02], 0.06, 0.046, 18); b.pop(); } else b.cyl([e * 0.13, 0, 0.522 + h], [e * 0.13, 0.08, 0.552 + h], 0.06, 0.046, 18); }
  b.occEll(0, 1.06, 0.02, 0.24, 0.26, 0.74).occBox(0, 0.62, -0.44, 0.34, 1.0, 0.2, { light: false }).occBox(0, 0.62, 0.55, 0.34, 1.0, 0.26, { light: false }).occBox(0, 1.1, 0.05, 0.46, 0.5, 1.4, { light: false }); const h = s.at([0, 1.6, -1.15]); b.occEll(h[0], 1.6, h[2], 0.09, 0.2, 0.2, { solid: false }); const g = s.at([0, 1.4, -0.75]); b.occEll(g[0], 1.4, g[2], 0.09, 0.26, 0.24, { solid: false });
  b.emit(X_SHADE, 0x000000, 8).quad([-0.42, 0.004, 0.95], [0.42, 0.004, 0.95], [0.42, 0.004, -0.9], [-0.42, 0.004, -0.9], [0, 0, 1, 1]); return s;
}

/** NIGHTMARE. v 1: it is the morning, and there is nothing left but where it has stood */
defProp('nightmare', (b, p) => {
  if (num(p, 'v', 0)) { for (const [x, z, a] of [[0.13, -0.54, 4], [-0.13, -0.485, -3], [0.13, 0.42, 2], [-0.13, 0.56, -5]]) { b.push(x, 0, z, a); for (let i = 0; i < 9; i++) { const t = -2.2 + (i / 8) * 4.4, X = Math.sin(t) * 0.052, Z = -Math.cos(t) * 0.056; b.emit(X_SHADE, 0x0c0a08, 9).quad([X - 0.024, 0.0035, Z + 0.024], [X + 0.024, 0.0035, Z + 0.024], [X + 0.024, 0.0035, Z - 0.024], [X - 0.024, 0.0035, Z - 0.024], [0, 0, 1, 1]); } b.pop(); } return; }
  horse(b, { coat: num(p, 'c', 0x2b231e), dark: 0x0d0b0a, mane: 0x080706, turn: num(p, 'turn', 42), rest: num(p, 'rest', 1) });
});

/** a cloth over its back. z0: where the middle of it is, w: how wide, l and r: how far it hangs down on the left and on the right (m, from the ridge) */
function over(b: MB, f: F, z0: number, w: number, l: number, r: number, color: (u: number, v: number) => number, slant = 0): void {
  if (b.dry) return; const N = 12, D = 0.022, gap = 0.011, side: [V3[], V3[]][] = [], top = (z: number): number => { let y = 1.62; while (y > 0.8 && f(0, y, z) > gap) y -= 0.006; return y; };
  for (let j = 0; j <= N; j++) { const v = j / N, z1 = z0 + (v - 0.5) * w, run = (s: number, len: number): V3[] => { const o: V3[] = [[0, top(z1), z1]]; let x = 0, y = o[0][1], q = 0, z = z1; while (q < len) { let nx = 0.36; while (nx > x && f(s * nx, y - D * 0.7, z) > gap) nx -= 0.004; const free = nx <= x + 1e-6, X = free ? x : Math.min(nx, x + D), dx = X - x, dy = free ? D : Math.sqrt(Math.max(0.00002, D * D - dx * dx)); x = X; y -= dy; q += D; const k = step(0.12, 0.5, q); z = z1 + slant * q; o.push([s * (x + 0.012 * k * (0.6 + Math.sin(z1 * 34 + s) * 0.7)), y, z + 0.006 * k * Math.sin(z1 * 51)]); } return o; }; side.push([run(-1, l), run(1, r)]); }
  const at = (u: number, v: number): V3 => { const j = Math.min(N - 1, Math.floor(v * N)), t = v * N - j, s = u < 0.5 ? 0 : 1, k = s ? (u - 0.5) * 2 : 1 - u * 2, g = (q: V3[]): V3 => { const e = k * (q.length - 1), i = Math.min(q.length - 2, Math.floor(e)), h = e - i; return [q[i][0] + (q[i + 1][0] - q[i][0]) * h, q[i][1] + (q[i + 1][1] - q[i][1]) * h, q[i][2] + (q[i + 1][2] - q[i][2]) * h]; }, A = g(side[j][s]), B = g(side[j + 1][s]); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; };
  b.mat(M.pFabric, 0xffffff).surf(36, 12, at, { uv: (u, v) => [u * (l + r), v * w], two: true, color });
}
/** CLOTHES HORSE. It stands there until the washing is dry */
defProp('clotheshorse', (b, p, r) => {
  const c = num(p, 'c', 0xb9b2a6), turn = num(p, 'turn', -24), s = horse(b, { coat: c, dark: mix(c, 0x4a4540, 0.62), mane: mix(c, 0xf2eee4, 0.55), turn, rest: num(p, 'rest', -1) }), white = 0xeeeae0;
  const stripes = (a: number, k: number) => (_u: number, v: number): number => { const q = (v * k) % 1; return v < 0.06 || v > 0.94 ? white : q < 0.34 ? a : white; }, check = (a: number) => (u: number, v: number): number => { const i = (Math.floor(u * 22) & 1) + (Math.floor(v * 10) & 1); return mix(white, a, i * 0.5); };
  over(b, s.body, -0.12, 0.44, 0.62, 0.5, stripes(0x4a6f92, 6)); over(b, s.body, 0.36, 0.36, 0.42, 0.55, check(0xa83a34)); over(b, s.body, 0.13, 0.2, 0.5, 0.36, () => 0x9fb0a0, 0.04);
  for (const [i, t] of [0.3, 0.56, 0.84].entries()) { const q = s.crest(t), e = s.at([-0.075, q[1] - 0.03, q[2]]); b.push(e[0], e[1], e[2], 90 + turn * step(0.05, 0.62, Math.hypot(q[2] + 0.5)), 0, 0); sock(b, i & 1 ? 1 : -1, [0x5a6a7c, 0xd8cfb8, 0x7a3b36][i], [0xe8e2d2, 0x8a3f36, 0xe8e2d2][i], 0.0115); peg(b, 0, 0.012, 0); b.pop(); } void r;
});
