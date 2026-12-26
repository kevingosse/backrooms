/**
 * LOUDSPEAKER. It is a box, and music comes out of it. What there is in such a box: wadding, a coil, somebody's chairs, and those who sit on them. The same things stand in the room that is called that (gen/chamber.ts), where they
 * are as large as things are. All of it is built the way they see it (world/band.ts), with whatever looks out at the bars at -z.
 */
import type { V3 } from '../core/math.ts';
import { hex } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { MB } from '../build/mb.ts';
import { BARS } from '../build/mb.ts';
import { BAR, BOX, DEN, IDLE, LEAD, LESS, OUT, PODIUM, SEATS, UP, stands } from '../world/band.ts';
import { M, X_EMIT, X_SHADE } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { round } from './props_others.ts';
import { curve } from './props_six.ts';
import { stencil } from './props_store.ts';
import type { PropParams } from './registry.ts';
import { defProp, num } from './registry.ts';

const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const shade = (b: MB, x: number, z: number, w: number, l: number, k: number, y = 0.0035): void => { b.emit(X_SHADE, 0x000000, k).quad([x - w, y, z + l], [x + w, y, z + l], [x + w, y, z - l], [x - w, y, z - l], [0, 0, 1, 1]); };
/** always the same number for the same i and k, 0 to 1 */
const h = (i: number, k: number): number => { const q = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return q - Math.floor(q); };
const CLOTH = 0x2f323d, WHITE = 0xe6e2d6, RED = 0x9a2226, SHOE = 0x17140f, STAIN = 0x8a4a22, BLACK = 0x1c1a19, BRASS = 0xc9a24a, STEEL = 0xb9bdbf, COPPER = 0xc27a48;
const SKINS = [0xc39c78, 0xd3ae8c, 0xa97f5c, 0xcba488, 0x8a6244, 0xc79a74], HAIRS = [0x2a211b, 0x5c4029, 0x9e8054, 0x94918c, 0x1c1a19, 0x6e3a22];

// --- those who play. They look towards -z, and their right hand is at +x

/** from the hips to the collar. y: how much lower that is than on somebody who stands */
function trunk(b: MB, y: number): void {
  const T: [number, number, number, number][] = [[0.86 - y, 0.18, 0.13, 0.008], [0.95 - y, 0.174, 0.122, 0.006], [1.1 - y, 0.167, 0.114, 0.002], [1.28 - y, 0.19, 0.126, 0], [1.37 - y, 0.199, 0.114, 0.004], [1.412 - y, 0.188, 0.1, 0.008], [1.442 - y, 0.152, 0.086, 0.012], [1.47 - y, 0.104, 0.07, 0.014], [1.496 - y, 0.069, 0.062, 0.014], [1.51 - y, 0.06, 0.056, 0.013]];
  b.mat(M.pFabric, CLOTH); round(b, T, 16, 13); b.mat(M.pFabric, WHITE).cyl([0, 1.465 - y, 0.014], [0, 1.512 - y, 0.01], 0.067, 0.0615, 12);
  b.surf(4, 9, (u, v) => { const Y = lerp(1.13, 1.462, v) - y, x = (0.5 - u) * 2 * lerp(0.006, 0.06, Math.pow(v, 0.8)); let i = 0; while (i < T.length - 2 && Y > T[i + 1][0]) i++; const a = T[i], c = T[i + 1], q = clamp((Y - a[0]) / (c[0] - a[0]), 0, 1), w = lerp(a[1], c[1], q), d = lerp(a[2], c[2], q); return [x, Y, lerp(a[3], c[3], q) - d * Math.sqrt(1 - (x / w) ** 2) - 0.0045]; }, { uv: [0.1, 0.33] });
  b.mat(M.pFabric, RED); for (const s of [-1, 1]) b.surf(2, 2, (u, v) => { const q = u; return [s * (0.004 + 0.045 * q), 1.447 - y + (v - 0.5) * (0.016 + 0.03 * q), -0.0835 - 0.004 * Math.cos(q * 3)]; }, { uv: [0.05, 0.04], two: true });
}
/** legs of somebody who sits, wide: how far apart their knees are */
function sits(b: MB, wide = 0.115): void {
  b.mat(M.pFabric, CLOTH); for (const s of [-1, 1]) { b.cyl([s * 0.085, 0.505, 0.06], [s * wide, 0.505, -0.39], 0.084, 0.063, 10); b.sphere(s * wide, 0.503, -0.392, 0.063, 0.062, 0.062, 10); b.cyl([s * wide, 0.5, -0.395], [s * (wide + 0.006), 0.085, -0.375], 0.06, 0.046, 10); }
  b.mat(M.pPlastic, SHOE); for (const s of [-1, 1]) b.sphere(s * (wide + 0.008), 0.042, -0.425, 0.045, 0.042, 0.13, 10);
}
/** and of somebody who does not */
function stood(b: MB): void {
  for (const s of [-1, 1]) { b.push(s * 0.092, 0, 0); b.mat(M.pFabric, CLOTH); round(b, [[0.055, 0.062, 0.082, 0.004], [0.3, 0.06, 0.076, 0.004], [0.49, 0.066, 0.076, 0], [0.7, 0.08, 0.09, 0.004], [0.95, 0.088, 0.104, 0.006]], 12, 7); b.pop(); b.mat(M.pPlastic, SHOE).sphere(s * 0.096, 0.042, -0.05, 0.045, 0.042, 0.13, 10); }
}
/** an arm, from the shoulder over the elbow to the hand */
function arm(b: MB, S: V3, E: V3, H: V3, skin: number): void {
  const l = Math.hypot(H[0] - E[0], H[1] - E[1], H[2] - E[2]), d: V3 = [(H[0] - E[0]) / l, (H[1] - E[1]) / l, (H[2] - E[2]) / l], W: V3 = [H[0] - d[0] * 0.06, H[1] - d[1] * 0.06, H[2] - d[2] * 0.06];
  b.mat(M.pFabric, CLOTH).sphere(S[0], S[1], S[2], 0.062, 0.062, 0.062, 10); b.tube(curve([S, [(S[0] + E[0]) / 2, (S[1] + E[1]) / 2, (S[2] + E[2]) / 2], E, [(E[0] + W[0]) / 2, (E[1] + W[1]) / 2, (E[2] + W[2]) / 2], W], 3), (t) => 0.055 - t * 0.014, 9);
  b.mat(M.pFabric, WHITE).cyl(W, [W[0] + d[0] * 0.018, W[1] + d[1] * 0.018, W[2] + d[2] * 0.018], 0.036, 0.035, 9); b.mat(M.pPlastic, skin).sphere(H[0] + d[0] * 0.02, H[1] + d[1] * 0.02, H[2] + d[2] * 0.02, 0.036, 0.044, 0.04, 9); b.sphere(H[0] + d[0] * 0.05, H[1] + d[1] * 0.05 - 0.006, H[2] + d[2] * 0.05, 0.03, 0.026, 0.034, 8);
}
/** y 0 is where it turns on its neck. In front there is nothing in particular */
function head(b: MB, i: number): void {
  const skin = SKINS[Math.floor(h(i, 3) * SKINS.length)], hair = HAIRS[Math.floor(h(i, 5) * HAIRS.length)], bun = h(i, 9) > 0.62; b.mat(M.pPlastic, skin).cyl([0, -0.045, 0.012], [0, 0.11, 0.002], 0.058, 0.06, 12); b.sphere(0, 0.152, -0.008, 0.078, 0.118, 0.096, 16).sphere(0, 0.104, -0.022, 0.064, 0.072, 0.074, 14); for (const s of [-1, 1]) b.sphere(s * 0.079, 0.145, 0.006, 0.011, 0.03, 0.018, 6);
  b.mat(M.pFabric, hair).surf(16, 7, (u, v) => { const a = u * TAU, k = Math.sin(a), low = k > 0 ? 0.06 - 0.72 * k ** 0.7 : 0.06 + 0.62 * (-k) ** 0.8, e = Math.PI / 2 - (0.02 + 0.98 * v) * (Math.PI / 2 - Math.asin(clamp(low, -0.75, 0.9))); return [Math.cos(a) * Math.cos(e) * 0.0845, 0.155 + Math.sin(e) * 0.124, -0.003 + Math.sin(a) * Math.cos(e) * 0.103]; }, { uv: [0.5, 0.25], two: true }); if (bun) b.sphere(0, 0.2, 0.112, 0.045, 0.042, 0.04, 10);
}

// --- what they play

/** how wide a violin is, t of the way from its lower end to its neck, as a part of where it is widest */
const WAIST: [number, number][] = [[0, 0.02], [0.012, 0.3], [0.05, 0.62], [0.12, 0.88], [0.22, 1], [0.33, 0.96], [0.43, 0.78], [0.5, 0.65], [0.57, 0.62], [0.64, 0.68], [0.73, 0.78], [0.81, 0.8], [0.89, 0.7], [0.95, 0.5], [0.988, 0.24], [1, 0.02]];
const waist = (t: number): number => { let i = 0; while (i < WAIST.length - 2 && t > WAIST[i + 1][0]) i++; const a = WAIST[i], c = WAIST[i + 1]; return lerp(a[1], c[1], clamp((t - a[0]) / (c[0] - a[0]), 0, 1)); };
/** any of that family: it stands on its lower end and shows its front to -z. L, W, D: the body, its neck comes on top of that. fine: it is looked at from close up */
function fiddle(b: MB, L: number, W: number, D: number, c: number, fine: boolean): void {
  const n = fine ? 34 : 16, m = fine ? 10 : 4, up = D * 0.3, bulge = (u: number, v: number): number => up * (1 - Math.pow(2 * u - 1, 2)) * Math.min(1, waist(v) * 1.2), at = fine ? (v: number): number => v : (v: number): number => { const i = Math.min(WAIST.length - 2, Math.floor(v * (WAIST.length - 1) + 1e-6)); return lerp(WAIST[i][0], WAIST[i + 1][0], v * (WAIST.length - 1) - i); };
  b.mat(M.pWood, c).surf(m, n, (u, v) => { const q = at(v), w = (W / 2) * waist(q); return [(0.5 - u) * 2 * w, q * L, -D / 2 - bulge(u, q)]; }, { uv: [W, L] }).surf(m, n, (u, v) => { const q = at(v), w = (W / 2) * waist(q); return [(u - 0.5) * 2 * w, q * L, D / 2 + bulge(u, q) * 0.7]; }, { uv: [W, L] });
  b.surf(1, n, (u, v) => { const q = at(v); return [(W / 2) * waist(q) * 0.985, q * L, D / 2 - u * D]; }, { uv: [D, L] }).surf(1, n, (u, v) => { const q = at(v); return [-(W / 2) * waist(q) * 0.985, q * L, -D / 2 + u * D]; }, { uv: [D, L] });
  const z = -D / 2 - up, N = L * 0.37, k = W / 0.2; b.mat(M.pPlastic, 0x191513); // what is black on it: the board one presses the strings onto, what they are tied to, and two holes
  b.push(0, 0, 0, 0, 0); b.box(0, L * 0.98, z - 0.004 * k, W * 0.13, L * 0.7, 0.006 * k, { b: 0 }); b.box(0, L * 0.17, z - 0.003 * k, W * 0.15, L * 0.24, 0.006 * k, { b: 0 }); for (const s of [-1, 1]) { b.push(s * W * 0.235, L * 0.44, -D / 2 - up * 0.76, 0, 0, s * 8); b.box(0, 0, -0.0004 * k, W * 0.04, L * 0.17, 0.0016 * k, { b: 0 }); b.sphere(s * W * 0.03, L * 0.08, -0.0006, W * 0.032, W * 0.032, 0.0016 * k, 8).sphere(-s * W * 0.035, -L * 0.08, -0.0006, W * 0.04, W * 0.04, 0.0016 * k, 8); b.pop(); } b.pop();
  b.mat(M.pWood, 0xd9b784).box(0, L * 0.425, z - 0.013 * k, W * 0.2, 0.004 * k, 0.03 * k, { b: 0 }); b.mat(M.pWood, c).box(0, L + N * 0.42, -D / 2 - up * 0.4, W * 0.115, N * 0.98, 0.022 * k, { b: fine ? undefined : 0 }); b.box(0, L + N * 1.03, -D / 2 - up * 0.3, W * 0.1, N * 0.3, 0.024 * k, { b: fine ? undefined : 0 });
  b.cyl([-W * 0.065, L + N * 1.2, -D / 2 - up * 0.15], [W * 0.065, L + N * 1.2, -D / 2 - up * 0.15], 0.017 * k, 0.017 * k, fine ? 18 : 10); b.mat(M.pPlastic, 0x191513); for (const s of [-1, 1]) for (const q of [0.95, 1.08]) b.cyl([0, L + N * (q + s * 0.03), -D / 2 - up * 0.3], [s * W * 0.17, L + N * (q + s * 0.03), -D / 2 - up * 0.3], 0.0035 * k, 0.006 * k, 6);
  if (fine) { b.mat(M.pMetal, 0xd8d8d2); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * W * 0.03; b.quad([x + 0.0009 * k, L * 0.27, z - 0.0085 * k], [x - 0.0009 * k, L * 0.27, z - 0.0085 * k], [x * 0.7 - 0.0009 * k, L * 0.43, z - 0.0295 * k], [x * 0.7 + 0.0009 * k, L * 0.43, z - 0.0295 * k]); b.quad([x * 0.7 + 0.0009 * k, L * 0.43, z - 0.0295 * k], [x * 0.7 - 0.0009 * k, L * 0.43, z - 0.0295 * k], [x * 0.5 - 0.0009 * k, L + N * 0.9, z - 0.009 * k], [x * 0.5 + 0.0009 * k, L + N * 0.9, z - 0.009 * k]); } }
}
const FIDDLE = { violin: [0.355, 0.206, 0.036], cello: [0.755, 0.44, 0.115], bass: [1.12, 0.66, 0.19] } as const;
/** and what they stroke it with, from where the hand holds it along +x. The hair is below */
function bow(b: MB, L: number, fine: boolean): void { b.mat(M.pWood, 0x5c2c17).tube(curve([[-0.02, 0.012, 0], [L * 0.3, 0.004, 0], [L * 0.7, 0.003, 0], [L, 0.016, 0]], fine ? 6 : 2), 0.0055, fine ? 8 : 5); b.mat(M.pFabric, 0xe9e2cc).box(L * 0.5, -0.014, 0, L * 0.95, 0.002, 0.009, { b: 0 }); b.mat(M.pPlastic, 0x191513).box(0.03, -0.002, 0, 0.045, 0.022, 0.012, { b: 0 }).box(L * 0.985, -0.001, 0, 0.012, 0.03, 0.011, { b: 0 }); }
/** a black pipe with keys on it, from the mouth along -y */
function pipe(b: MB, fine: boolean): void { const n = fine ? 20 : 9; b.mat(M.pPlastic, 0x1a1817).lathe(0, 0, [[0.0005, -0.66], [0.026, -0.66], [0.037, -0.655], [0.03, -0.63], [0.017, -0.57], [0.0135, -0.5], [0.0135, -0.1], [0.015, -0.08], [0.012, -0.075], [0.008, 0], [0.0005, 0.002]], n); b.mat(M.pMetal, STEEL); for (const y of [-0.54, -0.33, -0.1]) b.lathe(0, 0, [[0.0135, y - 0.006], [0.0165, y - 0.004], [0.0165, y + 0.004], [0.0135, y + 0.006]], n); for (let i = 0; i < 7; i++) b.box(0, -0.15 - i * 0.052, -0.0165, 0.012, 0.018 + 0.014 * (i & 1), 0.007, { b: 0 }); if (fine) for (const s of [-1, 1]) b.cyl([s * 0.012, -0.14, -0.012], [s * 0.012, -0.5, -0.012], 0.0022, 0.0022, 6); }
/** a pipe of brass that did not know where to go. In front of it, at 0, is where one blows into it; it opens backwards */
function horn(b: MB, fine: boolean): void {
  const n = fine ? 44 : 20, q = fine ? 12 : 7; b.mat(M.pMetal, BRASS); for (const [R, y, z] of [[0.148, 0, 0], [0.13, 0.004, 0.028], [0.105, -0.006, -0.02]] as const) b.tube(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU; return [Math.cos(a) * R, y + Math.sin(a) * R, z] as V3; }), 0.0115, q, false);
  b.tube(curve([[-0.02, 0.135, -0.02], [-0.1, 0.2, 0.05], [-0.13, 0.22, 0.14]], fine ? 8 : 4), 0.006, q); b.mat(M.pMetal, STEEL).cyl([-0.13, 0.22, 0.135], [-0.137, 0.226, 0.165], 0.007, 0.0135, 10); b.mat(M.pMetal, BRASS); for (let i = 0; i < 3; i++) b.cyl([-0.05 + i * 0.045, -0.02, -0.045], [-0.05 + i * 0.045, -0.02, 0.04], 0.018, 0.018, 10);
  b.push(0.13, -0.05, 0.05, 28, 90, 0); b.lathe(0, 0, [[0.013, -0.1], [0.02, 0.0], [0.036, 0.09], [0.07, 0.15], [0.12, 0.185], [0.155, 0.195], [0.157, 0.198]], fine ? 36 : 16); b.mat(M.pMetal, 0x8f6d28).surf(fine ? 36 : 16, 5, (u, v) => { const a = u * TAU, P: [number, number][] = [[0.155, 0.1965], [0.117, 0.183], [0.067, 0.147], [0.033, 0.088], [0.016, 0], [0.0005, 0]], i = Math.min(4, Math.floor(v * 5 + 1e-6)), t = v * 5 - i, r = lerp(P[i][0], P[i + 1][0], t), y = lerp(P[i][1], P[i + 1][1], t); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, { two: true }); b.pop();
}
/** a paper clip, once more bent. It hangs from 0 */
function triangle(b: MB, fine: boolean): void { const s = 0.17, n = fine ? 10 : 6, A: V3 = [0, -0.05, 0], B: V3 = [s * 0.58, -0.05 - s, 0], C: V3 = [-s * 0.5, -0.05 - s, 0]; b.mat(M.pMetal, 0xd2d5d6).tube([[0.012, -0.056, 0], B], 0.0062, n).tube([B, C], 0.0062, n).tube([C, A], 0.0062, n).sphere(B[0], B[1], 0, 0.0064, 0.0064, 0.0064, 8).sphere(C[0], C[1], 0, 0.0064, 0.0064, 0.0064, 8); b.mat(M.pFabric, 0xe9e2cc).cyl([0, 0, 0], [0, -0.054, 0], 0.0022, 0.0022, 5); }
/** the lid of a bottle, on a match. And a coin on a thread, which is worth two */
function drums(b: MB, fine: boolean): void {
  const n = 21, seg = fine ? n * 8 : n * 2, R = 0.128, y = 0.6; b.mat(M.pWood, 0xdcc08e).box(0, y / 2, 0, 0.024, y, 0.024, { b: 0 }); b.mat(M.pPaint, 0x8c2a22).sphere(0, y - 0.004, 0, 0.026, 0.034, 0.026, 10); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; b.mat(M.pWood, 0xdcc08e).cyl([0, 0.24, 0], [Math.cos(a) * 0.2, 0.012, Math.sin(a) * 0.2], 0.012, 0.012, 5); }
  b.mat(M.pPaint, 0xb7332a).surf(seg, 4, (u, v) => { const a = -u * TAU, k = 0.5 + 0.5 * Math.cos(a * n), q = 1 - v, r = lerp(R, R * 0.955, v) + 0.011 * k * q; return [Math.cos(a) * r, y + 0.028 + 0.05 * v, Math.sin(a) * r]; }, { two: true, uv: [0.8, 0.06] }); b.lathe(0, 0, [[R * 0.955, y + 0.078], [R * 0.9, y + 0.086], [0.0005, y + 0.088]], fine ? 48 : 21); b.mat(M.pPaint, 0xe9e2cc).lathe(0, 0, [[0.088, y + 0.0872], [0.086, y + 0.0886], [0.0005, y + 0.0888]], fine ? 40 : 18);
  // the coin
  b.push(-0.42, 0, 0.02, 14); b.mat(M.pMetal, 0xaab0b2); for (const s of [-1, 1]) b.tube(curve([[s * 0.16, 0.008, 0.12], [s * 0.15, 0.02, -0.02], [s * 0.145, 0.6, 0], [s * 0.12, 1.12, 0], [0, 1.16, 0]], fine ? 7 : 3), 0.0085, fine ? 8 : 5); b.mat(M.pFabric, 0xe9e2cc); for (const s of [-1, 1]) b.cyl([s * 0.03, 1.155, 0], [s * 0.026, 1.0, 0], 0.002, 0.002, 4); b.mat(M.pMetal, COPPER).cyl([0, 0.915, -0.008], [0, 0.915, 0.008], 0.098, 0.098, fine ? 48 : 20); b.mat(M.pMetal, 0xd99461); for (const s of [0, 1]) { b.push(0, 0.915, 0, s * 180); stencil(b, '2', 0, 0, -0.0105, 0.1, 0xd99461, 0.17); b.pop(); } b.pop();
}
/** what is on the notes: nothing. All of them have slid down and lie on the lower edge. n: how many */
function notes(b: MB, w: number, H: number, fine: boolean, i: number, fallen: boolean): void {
  b.mat(M.pTrim, 0xf0ead8).quad([w, 0, 0], [-w, 0, 0], [-w, H, 0], [w, H, 0], undefined, 9); b.mat(M.pTrim, 0xd9d0b8).quad([-w, 0, 0.0012], [w, 0, 0.0012], [w, H, 0.0012], [-w, H, 0.0012], undefined, 9); const z = -0.0012, line = fine ? 0.0011 : 0.0026; b.mat(M.pTrim, 0x3a362f);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) for (let j = 0; j < (fine ? 5 : 2); j++) { const y = H * (0.87 - k * 0.19) - j * (fine ? 0.0075 : 0.026), x0 = s * w * 0.5 - w * 0.43, x1 = s * w * 0.5 + w * 0.43; b.quad([x1, y - line, z], [x0, y - line, z], [x0, y + line, z], [x1, y + line, z], undefined, 9); }
  const r = new RNG(700 + i), N = fine ? 74 : 16; for (let k = 0; k < N; k++) { const s = r.chance(0.5) ? 1 : -1, x = s * w * 0.5 + (fallen ? (r.next() + r.next() - 1) * w * 0.42 : r.range(-0.4, 0.4) * w), y = fallen ? 0.008 + Math.abs(r.next() * r.next()) * 0.055 * Math.max(0.1, 1 - Math.abs(x - s * w * 0.5) / (w * 0.42)) : H * (0.87 - r.int(4) * 0.19) - r.next() * 0.03, a = fallen ? r.range(0, 360) : 0, q = fine ? 1 : 1.9; b.push(x, y, z - 0.0005 - (k % 7) * 0.00012, 0, 0, a); b.mat(M.pTrim, 0x1e1b18).surf(fine ? 9 : 6, 1, (u, v) => { const e = u * TAU, R = 0.02 + 0.98 * v; return [-Math.cos(e) * R * 0.0052 * q, Math.sin(e) * R * 0.0038 * q, 0]; }); b.quad([0.0052 * q, 0, 0], [0.0042 * q, 0, 0], [0.0042 * q, 0.026 * q, 0], [0.0052 * q, 0.026 * q, 0], undefined, 9); b.pop(); }
}
/** what the notes stand on */
function desk(b: MB, i: number, fine: boolean, fallen: boolean): void {
  const y = 0.93; b.mat(M.pPaint, 0x3a3c40).cyl([0, 0.12, 0], [0, y, 0], 0.012, 0.0095, fine ? 12 : 6); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; b.tube([[0, 0.26, 0], [Math.cos(a) * 0.1, 0.13, Math.sin(a) * 0.1], [Math.cos(a) * 0.25, 0.012, Math.sin(a) * 0.25]], 0.009, fine ? 8 : 5); }
  b.push(0, y, 0, 180, 24); b.mat(M.pPaint, 0x3a3c40).box(0, 0.13, 0.004, 0.5, 0.31, 0.007, { b: fine ? 0.0015 : 0 }).box(0, -0.022, -0.026, 0.5, 0.007, 0.054, { b: fine ? 0.0015 : 0 }); b.push(0, -0.017, -0.004); notes(b, 0.215, 0.3, fine, i, fallen); b.pop(); b.pop();
}
/** a chair for a long evening. Its back is at +z */
function seat(b: MB, fine: boolean): void { const o = fine ? {} : { b: 0 }; b.mat(M.pPaint, 0x2a2523); for (const x of [-1, 1]) { b.box(x * 0.18, 0.22, -0.17, 0.032, 0.44, 0.032, o); b.push(x * 0.18, 0.44, 0.18, 0, -7); b.box(0, -0.21, 0, 0.032, 0.46, 0.032, o).box(0, 0.22, 0.012, 0.03, 0.44, 0.028, o); b.pop(); } b.box(0, 0.4, -0.17, 0.33, 0.04, 0.02, o).box(0, 0.405, 0.17, 0.33, 0.035, 0.02, o); b.mat(M.pFabric, 0x7a2c30).box(0, 0.452, 0, 0.42, 0.034, 0.4, fine ? { b: 0.014 } : { b: 0.01 }); b.mat(M.pPaint, 0x2a2523); for (const y of [0.66, 0.8]) { b.push(0, y, 0.213 + (y - 0.66) * 0.13, 0, -7); b.box(0, 0, 0, 0.34, 0.07, 0.016, o); b.pop(); } }

/** all of somebody that keeps still while they play. i: which one of SEATS */
function body(b: MB, i: number): void {
  const q = SEATS[i], up = stands(q.kind), y = up ? 0 : 0.42, S = up ? 1.37 : 0.95, skin = SKINS[Math.floor(h(i, 3) * SKINS.length)], L: V3 = [-0.183, S, 0.004], R: V3 = [0.183, S, 0.004]; trunk(b, y); if (up) stood(b); else sits(b, q.kind === 'cello' ? 0.245 : q.kind === 'drum' ? 0.19 : 0.115);
  if (q.kind === 'violin') { b.push(-0.045, 1.085, -0.06, 141.5, 90, 0); b.push(0, 0, 0, 0, 0, 0); fiddle(b, ...FIDDLE.violin, STAIN, false); b.pop(); b.pop(); arm(b, L, [-0.29, 0.77, -0.24], [-0.33, 1.02, -0.42], skin); }
  else if (q.kind === 'cello') { b.push(0, 0.2, -0.35, 0, 15, 6); fiddle(b, ...FIDDLE.cello, 0x7c4220, false); b.mat(M.pMetal, STEEL).cyl([0, -0.2, 0], [0, 0.02, 0], 0.006, 0.006, 6); b.pop(); arm(b, L, [-0.36, 0.87, -0.16], [-0.12, 1.07, -0.2], skin); }
  else if (q.kind === 'bass') { b.push(0.03, 0.13, -0.36, 0, 9, 6); fiddle(b, ...FIDDLE.bass, 0x5e3218, false); b.mat(M.pMetal, STEEL).cyl([0, -0.12, 0], [0, 0.02, 0], 0.008, 0.008, 6); b.pop(); arm(b, L, [-0.37, 1.31, -0.16], [-0.15, 1.5, -0.2], skin); }
  else if (q.kind === 'triangle') { arm(b, L, [-0.27, 0.72, -0.08], [-0.13, 0.62, -0.33], skin); arm(b, R, [0.27, 0.72, -0.08], [0.13, 0.6, -0.31], skin); b.push(-0.1, 0.6, -0.42, 30); triangle(b, false); b.pop(); b.mat(M.pMetal, 0xd2d5d6).cyl([0.1, 0.6, -0.3], [0.02, 0.63, -0.46], 0.0055, 0.0055, 6); }
  else if (q.kind === 'drum') arm(b, L, [-0.28, 0.74, -0.1], [-0.17, 0.6, -0.3], skin);
}
/** and what does not */
function moves(b: MB, i: number): void {
  const k = SEATS[i].kind, skin = SKINS[Math.floor(h(i, 3) * SKINS.length)], S = stands(k) ? 1.37 : 0.95, L: V3 = [-0.183, S, 0.004], R: V3 = [0.183, S, 0.004];
  if (k === 'violin') { arm(b, R, [0.36, 0.86, -0.2], [0.13, 1.115, -0.46], skin); b.push(0.13, 1.135, -0.5, 141.5); bow(b, 0.68, false); b.pop(); }
  else if (k === 'cello') { arm(b, R, [0.39, 0.79, -0.15], [0.4, 0.58, -0.41], skin); b.push(0.42, 0.57, -0.475, 180); bow(b, 0.68, false); b.pop(); }
  else if (k === 'bass') arm(b, R, [0.37, 1.12, -0.13], [0.13, 0.92, -0.5], skin);
  else if (k === 'clarinet') { arm(b, L, [-0.27, 0.74, -0.1], [-0.03, 0.99, -0.29], skin); arm(b, R, [0.27, 0.71, -0.12], [0.035, 0.84, -0.4], skin); b.push(0, 1.175, -0.125, 0, 40); pipe(b, false); b.pop(); }
  else if (k === 'horn') { arm(b, L, [-0.28, 0.78, -0.12], [-0.02, 0.93, -0.33], skin); arm(b, R, [0.33, 0.8, -0.02], [0.24, 0.83, -0.2], skin); b.push(0.12, 0.95, -0.27); horn(b, false); b.pop(); }
  else if (k === 'drum') { arm(b, R, [0.31, 0.74, -0.12], [0.13, 0.82, -0.4], skin); b.mat(M.pWood, 0xdcc08e).cyl([0.15, 0.83, -0.36], [0.03, 0.75, -0.66], 0.008, 0.006, 6).sphere(0.03, 0.75, -0.66, 0.012, 0.012, 0.012, 6); }
  else if (k === 'lead') { arm(b, L, [-0.39, 1.17, -0.14], [-0.36, 1.3, -0.4], skin); arm(b, R, [0.4, 1.19, -0.14], [0.36, 1.36, -0.39], skin); b.mat(M.pTrim, 0xf4f1e6).cyl([0.36, 1.375, -0.4], [0.25, 1.62, -0.66], 0.007, 0.004, 6); }
}

// --- what else is in such a box

/** a coil of copper wire, tied up with four ties */
function coil(b: MB, fine: boolean): void { const R = 0.46, r = 0.24, H = 0.42, n = fine ? 13 : 5; b.mat(M.pMetal, COPPER); const P: [number, number][] = []; for (let i = 0; i < n; i++) { const y = (H * i) / n; P.push([R - 0.006, y + 0.002], [R + 0.004, y + (H / n) * 0.5], [R - 0.006, y + H / n - 0.002]); } for (let i = 0; i <= (fine ? 7 : 2); i++) { const t = i / (fine ? 7 : 2); P.push([lerp(R - 0.01, r + 0.01, t), H + (fine ? 0.006 * (i & 1) : 0.003)]); } P.push([r, H - 0.006], [r, 0.004]); b.lathe(0, 0, P, fine ? 64 : 26); b.mat(M.pPlastic, 0xeae6d8); for (let i = 0; i < 4; i++) { b.push(0, 0, 0, i * 90 + 20); b.box(0, H + 0.009, -(R + r) / 2, 0.05, 0.014, R - r + 0.03, { b: 0 }).box(0, H / 2, -R - 0.008, 0.05, H + 0.03, 0.012, { b: 0 }); b.pop(); } b.mat(M.pMetal, COPPER).tube(curve([[R - 0.02, 0.05, 0.1], [R + 0.12, 0.03, 0.18], [R + 0.3, 0.02, 0.12]], fine ? 6 : 3), 0.012, fine ? 8 : 5); }
/** something that keeps what one puts into it for a while */
function can(b: MB, R: number, H: number, c: number, t: string, fine: boolean): void { const n = fine ? 40 : 18; b.mat(M.pPlastic, c).lathe(0, 0, [[R * 0.9, 0.002], [R, 0.012], [R, H * 0.1], [R * 0.955, H * 0.125], [R, H * 0.15], [R, H - 0.012], [R * 0.93, H]], n); b.mat(M.pMetal, STEEL).lathe(0, 0, [[R * 0.93, H - 0.002], [R * 0.86, H - 0.012], [0.0005, H - 0.01]], n); for (const s of [-1, 1]) b.cyl([s * R * 0.35, H - 0.012, 0], [s * R * 0.35, H + 0.07, 0], 0.016, 0.014, 8); if (t) { b.push(0, H * 0.55, 0); b.mat(M.pPlastic, 0xe9e5d6); b.surf(10, 2, (u, v) => { const a = -Math.PI / 2 + (0.5 - u) * 1.9; return [-Math.cos(a) * (R + 0.002) * -1, (v - 0.5) * H * 0.36, Math.sin(a) * (R + 0.002)]; }, { two: true }); b.pop(); } }
/** the board they are all on, and what goes from there to where it matters */
function board(b: MB, fine: boolean): void {
  b.mat(M.pPlastic, 0x2f5b46).box(0, 0.05, 0, 2.5, 0.03, 1.5, { b: fine ? undefined : 0 }); b.mat(M.pMetal, STEEL); for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl([x * 1.15, 0, z * 0.65], [x * 1.15, 0.09, z * 0.65], 0.045, 0.045, fine ? 16 : 7); b.push(-0.62, 0.066, 0.1); coil(b, fine); b.pop(); b.push(0.35, 0.066, 0.28); can(b, 0.17, 0.62, 0x31507c, 'x', fine); b.pop(); b.push(0.78, 0.066, 0.3); can(b, 0.17, 0.62, 0x31507c, 'x', fine); b.pop(); b.push(0.9, 0.066, -0.36); can(b, 0.12, 0.36, 0x8c4a24, '', fine); b.pop();
  b.mat(M.pMetal, STEEL).cyl([0.02, 0.17, -0.42], [0.62, 0.17, -0.42], 0.008, 0.008, 6); b.mat(M.pTrim, 0xe4dfd0).box(0.32, 0.17, -0.42, 0.42, 0.11, 0.11, { b: fine ? 0.01 : 0 }); if (fine) stencil(b, '8 OHM', 0.32, 0.17, -0.4765, 0.05, 0x3a362f, 0.15);
}
/** the two wires that tell them what to play. From the back wall over the floor, and then up to the board */
const wires = (b: MB, l: V3[], fine: boolean): void => { for (const s of [-1, 1]) { b.mat(M.pPlastic, s > 0 ? 0xa8281f : 0x232222).tube(curve(l.map(([x, y, z], i) => [x + s * 0.028 * (1 + 0.8 * Math.sin(i * 2.1)), y, z + s * 0.022] as V3), fine ? 9 : 4), 0.027, fine ? 10 : 6); } };
/** a screw, as large as a saucer. On something that faces -z */
const screw = (b: MB, x: number, y: number, a: number, fine: boolean): void => { b.push(x, y, 0, 0, 0, a); b.mat(M.pMetal, 0x9a9d9e).surf(fine ? 26 : 12, 4, (u, v) => { const q = u * TAU, r = 0.062 * (0.012 + 0.988 * v), z = -0.02 * Math.sqrt(Math.max(0, 1 - v * v * 0.98)); return [-Math.cos(q) * r, Math.sin(q) * r, z]; }); b.mat(M.pMetal, 0x2f3030).box(0, 0, -0.0165, 0.1, 0.013, 0.011, { b: 0 }).box(0, 0, -0.0165, 0.013, 0.1, 0.011, { b: 0 }); b.pop(); };
/** wadding, so that it does not sound as if they were in a box. w by h, on something that faces -z; it is stapled on */
function wool(b: MB, w: number, H: number, i: number, fine: boolean): void {
  const n = Math.max(8, Math.ceil(w / (fine ? 0.09 : 0.26))), m = Math.max(6, Math.ceil(H / (fine ? 0.09 : 0.26))), S: [number, number][] = []; for (let a = 0; a < Math.round(w / 1.1); a++) for (let c = 0; c < Math.round(H / 1.1); c++) S.push([((a + 0.5) / Math.round(w / 1.1) - 0.5) * w + (h(i * 31 + a * 7 + c, 1) - 0.5) * 0.3, ((c + 0.5) / Math.round(H / 1.1)) * H + (h(i * 17 + a * 5 + c * 3, 2) - 0.5) * 0.3]);
  const puff = (x: number, y: number): number => { const e = Math.min(1, Math.min(w / 2 - Math.abs(x), y, H - y) / 0.2); let d = 0.15 * Math.pow(clamp(e, 0, 1), 0.5) + 0.03 * Math.sin(x * 4.1 + i) * Math.sin(y * 3.7 + i * 2) + 0.012 * Math.sin(x * 13 + y * 5 + i) * Math.sin(y * 11 - x * 3); for (const [X, Y] of S) d *= 1 - 0.86 * Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / 0.028); return Math.max(0.006, d); };
  b.mat(M.pWool, 0xe9e7df).tri().surf(n, m, (u, v) => { const x = (0.5 - u) * w + 0.03 * Math.sin(v * 23 + i) * (Math.abs(u - 0.5) > 0.49 ? 1 : 0), y = v * H; return [x, y, -puff(clamp(x, -w / 2, w / 2), y)]; }, { uv: [w, H] }); b.tri(false); b.mat(M.pMetal, STEEL); for (const [k, [X, Y]] of S.entries()) { b.push(X, Y, -0.035, 0, 0, h(k, i) * 40 - 20); b.box(0, 0, 0, 0.1, 0.011, 0.012, { b: 0 }); b.pop(); }
}
/** what is in front of it all, so that nobody comes out. n: how many */
function bars(b: MB, fine: boolean): void { const n = Math.round(DEN.w / BAR.every); for (let i = 1; i < n; i++) { const x = -DEN.w / 2 + i * BAR.every; if (fine) b.mat(M.pWood, 0x8a5c34).box(x, DEN.h / 2, 0, BAR.w, DEN.h + 0.02, BAR.d, { b: 0.024, skip: 'yY', tess: 0.45 }); else b.mat(M.pWood, 0x8a5c34).box(x, DEN.h / 2, 0, BAR.w, DEN.h + 0.02, BAR.d, { b: 0, skip: 'yY', tess: 0.9 }); } }
/** a bulb out of a radio, on two wires. They have three of them */
export const LAMPS: V3[] = [[-2.5, 1.55, 3.3], [2.5, 1.45, 3.5], [0, 1.7, 4.9]];
function lamps(b: MB, I: number, fine: boolean): void { const k = hex(LIGHT_COLORS[3]); for (const [x, l, z] of LAMPS) { const y = DEN.h - l; b.mat(M.pPlastic, 0x1b1a18).cyl([x, y, z], [x, DEN.h, z], 0.009, 0.009, 5); b.mat(M.pMetal, BRASS).cyl([x, y - 0.09, z], [x, y, z], 0.026, 0.022, 9); b.emit(X_EMIT, 0xffdca6, 15).sphere(x, y - 0.14, z, 0.05, 0.062, 0.05, 12); b.lightSphere([x, y - 0.15, z], 0.09 * (fine ? 1 : LESS), [k[0] * I, k[1] * I, k[2] * I], 0, fine ? 15 : 2.2); } }

/**
 * LOUDSPEAKER, as large as one is. Its back is at z 0. Where the cloth used to be one can look in between the bars, and there is light in there. Whoever is in it is not part of it, nor what they sit on, see 'bandseats', 'band', 'bandpart' and
 * 'bandtape', which all belong exactly where the box is. i: how bright their lamps are
 */
defProp('loudbox', (b, p) => {
  const { w: W, d: D, h: H } = BOX, t = 0.032, c = 0x9c6c46, y0 = UP, y1 = UP + DEN.h * LESS; b.tess = 0.34;
  // the box
  b.mat(M.pWood, c); for (const s of [-1, 1]) b.box(s * (W / 2 - t / 2), H / 2 + 0.02, -D / 2, t, H - 0.04, D, { b: 0.006, skip: 'Z', grain: 'y' }); b.box(0, H - t / 2, -D / 2 - 0.004, W + 0.012, t, D + 0.012, { b: 0.01, skip: 'Z', grain: 'x' }).box(0, 0.075, -D / 2 + 0.01, W - 0.05, 0.11, D - 0.06, { b: 0.004, skip: 'Zy', grain: 'x' });
  b.mat(M.pWood, c).box(0, H - t - (H - t - y1 - 0.02) / 2, -D + 0.024, W - 2 * t + 0.004, H - t - y1 - 0.02, 0.026, { b: 0.003, skip: 'Z', grain: 'x' }); // above them: how loud, how high and how low
  const ky = (y1 + H - t) / 2 + 0.004, kz = -D + 0.0105; for (const [i, q] of [[-1, 0.4], [0, 2.1], [1, -0.7]] as const) { const x = -i * 0.34; b.push(x, ky, kz); b.push(0, 0, 0, 0, 0, q * 40); b.mat(M.pPlastic, 0x2a2320).push(0, 0, 0, 0, -90); b.lathe(0, 0, [[0.044, 0], [0.046, 0.006], [0.036, 0.012], [0.034, 0.034], [0.03, 0.038], [0.0005, 0.039]], 26); b.pop(); b.mat(M.pTrim, 0xe6dcc0).box(0, 0.024, -0.0388, 0.0035, 0.018, 0.0012, { b: 0 }); b.pop(); for (let k = 0; k <= 10; k++) { const a = ((k - 5) / 5) * 2.35; b.mat(M.pTrim, 0xd8bf86).push(0, 0, 0, 0, 0, (-a * 180) / Math.PI); b.quad([0.0016, 0.052, -0.0006], [-0.0016, 0.052, -0.0006], [-0.0016, k % 5 ? 0.058 : 0.062, -0.0006], [0.0016, k % 5 ? 0.058 : 0.062, -0.0006], undefined, 9); b.pop(); } b.pop(); stencil(b, ['BASS', 'LOUD', 'TREBLE'][1 - i], x, ky - 0.078, kz - 0.0012, 0.017, 0xd8bf86, 0.16); }
  b.emit(X_EMIT, 0xff5a38, 9).sphere(-0.53, ky, kz - 0.004, 0.011, 0.011, 0.008, 12); b.mat(M.pMetal, BRASS).lathe(0, 0, [[0.001, 0], [0.002, 0]], 4); b.push(-0.53, ky, kz, 0, -90); b.lathe(0, 0, [[0.0185, -0.001], [0.0185, 0.004], [0.0125, 0.007]], 20); b.pop();
  // below them: the largest drum they have, with their name on it
  const lo = 0.13, hi = y0 - 0.028, my = (lo + hi) / 2, R = 0.345; b.mat(M.pWood, c); { const n = 40, z = -D + 0.024 - 0.013, w = W - 2 * t + 0.004, hh = hi - lo; b.surf(n * 2, 1, (u, q) => { const a = -u * TAU, C = Math.cos(a), S = Math.sin(a), k = Math.min(w / 2 / Math.max(1e-6, Math.abs(C)), hh / 2 / Math.max(1e-6, Math.abs(S))), rr = lerp(k, R, q); return [C * rr, my + S * rr, z]; }, { uv: (u, q) => [u * 2.4, q * 0.3] }); b.surf(n, 1, (u, q) => { const a = -u * TAU; return [Math.cos(a) * R, my + Math.sin(a) * R, z + 0.05 * q]; }, { uv: [2.2, 0.05] }); }
  b.push(0, my, -D + 0.034, 0, -90); b.mat(M.pTrim, 0xe8e1cd).lathe(0, 0, [[R * 0.93, -0.004], [R * 0.6, 0.0015], [0.0005, 0.002]], 48); b.mat(M.pPaint, 0x2a2523).lathe(0, 0, [[R * 0.99, -0.012], [R * 0.985, 0.012], [R * 0.955, 0.018], [R * 0.925, 0.012], [R * 0.922, -0.006]], 48); b.pop(); b.mat(M.pMetal, STEEL); for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * TAU; b.push(Math.cos(a) * R * 0.955, my + Math.sin(a) * R * 0.955, -D + 0.012, 0, 0, (a * 180) / Math.PI - 90); b.box(0, 0.004, 0.002, 0.026, 0.044, 0.008, { b: 0.002 }); b.pop(); }
  stencil(b, 'THE', 0, my + 0.1, -D + 0.0295, 0.05, 0x7a2a26, 0.16); stencil(b, 'SPEAKERS', 0, my + 0.012, -D + 0.0295, 0.078, 0x7a2a26, 0.17); b.mat(M.pTrim, 0x7a2a26); for (const s of [-1, 1]) b.box(0, my + 0.012 - s * 0.066, -D + 0.0292, 0.36 - 0.12 * s, 0.006, 0.0012, { b: 0 });
  // round the opening
  b.mat(M.pWood, 0x7d5334).box(0, y0 - 0.018, -D + 0.034, W - 2 * t + 0.004, 0.044, 0.05, { b: 0.004, grain: 'x' }).box(0, y1 + 0.018, -D + 0.034, W - 2 * t + 0.004, 0.044, 0.05, { b: 0.004, grain: 'x' });
  // what is left of the cloth
  b.mat(M.pFabric, 0xb79a63); for (let i = 0; i < 26; i++) { const top = i % 2 === 0, x = (h(i, 21) - 0.5) * (W - 0.12), l = 0.012 + 0.03 * h(i, 22) * h(i, 23), y = top ? y1 - 0.0 : y0 + 0.0, s = top ? -1 : 1; b.push(x, y, -D + 0.02, 0, 0, (h(i, 24) - 0.5) * 50); b.surf(1, 3, (u, q) => [(0.5 - u) * (0.004 + 0.01 * h(i, 25)) * (1 - q * 0.9), s * q * l, -0.004 * Math.sin(q * 3 + i)], { two: true }); b.pop(); }
  // in there: what it is made of, seen from inside
  b.push(0, UP, -OUT, 0, 0, 0, LESS); b.tess = 0.85; const w = DEN.w / 2, d = DEN.d, e = DEN.h, ply = 0xd9b98c; b.mat(M.ply, ply); b.quad([-w, 0, d], [w, 0, d], [w, 0, -0.2], [-w, 0, -0.2], undefined, 0.8); b.quad([w, 0, d], [-w, 0, d], [-w, e, d], [w, e, d]); b.quad([-w, 0, d], [-w, 0, -0.1], [-w, e, -0.1], [-w, e, d]); b.quad([w, 0, -0.1], [w, 0, d], [w, e, d], [w, e, -0.1]); b.quad([-w, e, -0.1], [w, e, -0.1], [w, e, d], [-w, e, d]); bars(b, false); den(b, false); if (num(p, 'i', 260)) lamps(b, num(p, 'i', 260), false);
  /* the way out, for them */ b.push(w, 0, 6.6, -90); b.mat(M.pPaint, 0x5c4f40).box(0, 1.03, -0.014, 1.02, 2.06, 0.028, { b: 0.006, skip: 'Z' }); b.mat(M.pWood, 0x7d5334); for (const s of [-1, 1]) b.box(s * 0.555, 1.07, -0.026, 0.09, 2.14, 0.052, { b: 0.006, skip: 'Z', grain: 'y' }); b.box(0, 2.105, -0.027, 1.2, 0.09, 0.054, { b: 0.006, skip: 'Z', grain: 'x' }); b.mat(M.pMetal, BRASS).sphere(-0.42, 1.0, -0.075, 0.038, 0.038, 0.038, 10); b.pop(); b.pop();
  // and where it is plugged in
  b.mat(M.pPlastic, 0x1f1d1c).tube(curve([[W / 2 - 0.1, 0.16, -0.012], [W / 2 + 0.05, 0.05, -0.03], [W / 2 + 0.16, 0.012, -0.05], [W / 2 + 0.21, 0.1, -0.03], [W / 2 + 0.2, 0.3, -0.028]], 6), 0.0045, 6); b.box(W / 2 + 0.2, 0.315, -0.022, 0.036, 0.05, 0.028, { b: 0.006 }); b.mat(M.pPlastic, 0xe6e1d3).box(W / 2 + 0.2, 0.32, -0.005, 0.082, 0.082, 0.009, { b: 0.003 });
  shade(b, 0, -D / 2 - 0.04, W / 2 + 0.05, D / 2 + 0.04, 9); b.occBox(0, y0 / 2, -D / 2, W, y0, D); b.occBox(0, (y1 + H) / 2, -D / 2, W, H - y1, D); b.occBox(0, (y0 + y1) / 2, -0.014, W, y1 - y0, 0.028, { solid: false }); for (const s of [-1, 1]) b.occBox(s * (W / 2 - t / 2), (y0 + y1) / 2, -D / 2, t, y1 - y0, D, { solid: false }); b.occBox(0, (y0 + y1) / 2, -D / 2, W, y1 - y0, D, { light: false });
});
/** what each of them puts down, and how, when they have to be quick */
function left(b: MB, i: number, fine: boolean): void {
  const k = SEATS[i].kind, a = (h(i, 51) - 0.5) * 40, y = 0.472; b.push(0, 0, 0);
  if (k === 'violin') { b.push(0.02, y + 0.024, 0.16, 180 + a * 0.6, 90); fiddle(b, ...FIDDLE.violin, STAIN, fine); b.pop(); b.push(0.36, 0.008, -0.3, 60 + a); bow(b, 0.68, fine); b.pop(); }
  else if (k === 'cello' || k === 'bass') { const [L, W, D] = FIDDLE[k]; b.push(k === 'bass' ? 0.5 : 0.62, W / 2 + 0.005, k === 'bass' ? 0.1 : -0.2, 28 + a, 90, 90); fiddle(b, L, W, D, k === 'bass' ? 0x5e3218 : 0x7c4220, fine); b.pop(); if (k === 'cello') { b.push(-0.1, y + 0.02, -0.05, 200 + a); bow(b, 0.68, fine); b.pop(); } }
  else if (k === 'clarinet') { b.push(0.04, y + 0.037, 0.2, 14 + a * 0.5, 90); pipe(b, fine); b.pop(); }
  else if (k === 'horn') { b.push(0, y + 0.06, -0.01, a * 2, 90); horn(b, fine); b.pop(); }
  else if (k === 'triangle') { b.push(0.42, 0.012, -0.4, a * 3, 90); triangle(b, fine); b.pop(); b.mat(M.pMetal, 0xd2d5d6).cyl([0.6, 0.007, -0.2], [0.72, 0.007, -0.32], 0.0055, 0.0055, 6); }
  else if (k === 'drum') b.mat(M.pWood, 0xdcc08e).cyl([0.1, 0.012, -0.95], [0.32, 0.012, -1.15], 0.008, 0.006, 6); b.pop();
}
/** where one of them sits, seen from there: what they sit on, and what they look at. v 0: they are here. 1: they have been here, and were in a hurry */
function spot(b: MB, i: number, fine: boolean, v: number, y = fine ? 0.0035 : 0.02): void {
  const q = SEATS[i], fell = v && i === IDLE; if (!stands(q.kind)) { b.push(0, 0, 0, v ? (h(i, 40) - 0.5) * 38 : 0); if (fell) b.push(0.1, 0.235, 0.16, 0, 90); seat(b, fine); if (fell) b.pop(); shade(b, 0, fell ? 0.3 : 0, 0.3, 0.34, 8, y); b.pop(); b.push(v ? (h(i, 41) - 0.5) * 0.24 : 0, 0, -0.86, v ? (h(i, 42) - 0.5) * 50 : 0); desk(b, i, fine, v > 0); shade(b, 0, 0, 0.24, 0.24, 4, y); b.pop(); } else shade(b, 0, 0, 0.3, 0.34, 7, y);
  if (q.kind === 'drum') { b.push(0.02, 0, -0.62); drums(b, fine); b.pop(); } if (v) left(b, i, fine);
}
/** what the one who waves waves with, when nobody does: on the box they stand on */
const stick = (b: MB): void => { b.mat(M.pTrim, 0xf4f1e6).cyl([0.12, PODIUM + 0.007, -0.1], [-0.24, PODIUM + 0.005, 0.12], 0.007, 0.004, 6); };
/** and that for all of them */
function seats(b: MB, fine: boolean, v: number): void { for (const [i, q] of SEATS.entries()) { b.push(q.x, 0, q.z, q.kind === 'lead' ? 0 : q.yaw); if (q.kind !== 'lead') spot(b, i, fine, v); else if (v) stick(b); b.pop(); } }
/** a machine that does what they do, and never looks up. It stands where the one who waves has stood. Whoever builds it turns what goes round */
function tape(b: MB, fine: boolean): void {
  const o = fine ? {} : { b: 0 }, n = fine ? 30 : 16; b.mat(M.pTrim, 0x4a4d50).box(0, 0.085, 0, 0.5, 0.17, 0.4, fine ? { b: 0.008 } : o); b.mat(M.pMetal, 0xb9bdbf).box(0, 0.172, 0.04, 0.47, 0.006, 0.29, o); b.mat(M.pPlastic, 0x22201f).box(0, 0.176, -0.075, 0.16, 0.022, 0.05, o); for (let i = 0; i < 5; i++) b.mat(M.pPlastic, i === 1 ? 0xb3342a : 0xe6e1d3).box(-0.1 + i * 0.05, 0.178, -0.15, 0.036, 0.016, 0.036, o); b.emit(X_EMIT, 0xff5a38, 10).sphere(0.19, 0.178, -0.15, 0.008, 0.008, 0.008, 8);
  for (const s of [-1, 1]) { const x = s * 0.118, z = 0.055, R = s > 0 ? 0.1 : 0.068, from = b.verts; b.push(x, 0.178, z); b.mat(M.pPlastic, 0x3a2418).lathe(0, 0, [[0.03, 0.004], [R, 0.004], [R, 0.018], [0.03, 0.018]], n); b.mat(M.pMetal, 0xd2d5d6); for (let i = 0; i < 3; i++) { b.push(0, 0.021, 0, i * 120); b.surf(fine ? 7 : 3, 2, (u, w) => { const a = (0.5 - u) * 1.35 + Math.PI / 2, r = lerp(0.03, 0.112, w); return [Math.cos(a) * r, 0, -Math.sin(a) * r]; }, { two: true }); b.pop(); } b.cyl([0, 0.018, 0], [0, 0.026, 0], 0.03, 0.028, n); b.box(0, 0.027, 0, 0.034, 0.004, 0.006, o).box(0, 0.027, 0, 0.006, 0.004, 0.034, o); b.turning(from, 0, 0, s > 0 ? 1.5 : 2.2); b.pop(); }
  for (const s of [-1, 1]) { b.mat(M.pPlastic, 0x2a2322).tube([[s * 0.2, 0.19, 0.03], [s * 0.1, 0.19, -0.07], [0, 0.189, -0.082]], 0.0045, 5); } b.mat(M.pTrim, 0x4a4d50); for (const s of [-1, 1]) { b.push(0, 0.06, -0.203); stencil(b, 'REC', s * 0.17, 0, 0, 0.03, 0xd8d3c4, 0.17); b.pop(); break; }
  b.mat(M.pPlastic, 0x1f1d1c).tube(curve([[0.24, 0.06, 0.17], [0.36, 0.02, 0.24], [0.5, -0.1, 0.5], [0.42, -0.108, 1.2], [0.1, -0.108, 2.2]], fine ? 7 : 4), 0.009, fine ? 8 : 5);
}
/** a box of matches. It is not empty */
function podium(b: MB, y: number): void {
  b.mat(M.pPaint, 0xe0b23c).box(0, PODIUM / 2, 0, 0.66, PODIUM, 0.46, { b: 0.004 }); b.mat(M.pPaint, 0x6a3b2a); for (const s of [-1, 1]) b.quad([s * 0.331, 0.012, s * -0.21], [s * 0.331, 0.012, s * 0.21], [s * 0.331, PODIUM - 0.012, s * 0.21], [s * 0.331, PODIUM - 0.012, s * -0.21]); stencil(b, 'MATCHES', 0, PODIUM / 2, -0.2325, 0.062, 0x8c2a22, 0.17); shade(b, 0, 0, 0.5, 0.4, 8, y);
}
/** where the two wires come in, on something that faces -z */
function plug(b: MB, fine: boolean): void { b.mat(M.pPlastic, 0x232222).box(0, 0, -0.03, 0.66, 0.36, 0.06, { b: fine ? 0.01 : 0 }); for (const s of [-1, 1]) { b.mat(M.pMetal, BRASS).cyl([s * 0.16, 0, -0.06], [s * 0.16, 0, -0.17], 0.05, 0.05, fine ? 18 : 8); b.mat(M.pPlastic, s > 0 ? 0xa8281f : 0x2c2b2b).cyl([s * 0.16, 0, -0.1], [s * 0.16, 0, -0.15], 0.075, 0.075, fine ? 18 : 8); } }
/** where that is, where the board is, and the way from there to there */
export const PLUG: V3 = [1.62, 0.92, DEN.d], BOARD: [number, number, number] = [-3.35, 6.2, 8]; const LINE: V3[] = [[-2.4, 0.09, 6.5], [-1.9, 0.03, 6.6], [-1.0, 0.03, 6.25], [0.4, 0.03, 6.55], [1.3, 0.04, 6.7], [1.62, 0.5, 6.98], [1.62, 0.9, 7.15]];
/** everything in there that is not theirs */
function den(b: MB, fine: boolean): void {
  const back = DEN.d; b.push(0, 0, SEATS[LEAD].z); podium(b, 0.02); b.pop(); b.push(BOARD[0], 0, BOARD[1], BOARD[2]); board(b, fine); b.pop(); wires(b, LINE, fine); b.push(...PLUG); plug(b, fine); b.pop();
  if (!fine) { for (const [x, y, w, H, i] of [[-3.1, 1.5, 3.1, 3.4, 1], [0.1, 1.75, 2.9, 3.1, 2], [3.25, 1.55, 2.8, 3.3, 3]] as const) { b.push(x, y, back); wool(b, w, H, i, false); b.pop(); } for (const s of [-1, 1]) { b.push(s * DEN.w / 2, 1.3, 4.3, s * 90); wool(b, 3.2, 3.2, 5 + s, false); b.pop(); } for (const s of [-1, 1]) for (const z of [0.7, 2.2]) { b.push((s * DEN.w) / 2, 0, z, s * 90); screw(b, 0, 0.35, z * 40, false); screw(b, 0, 4.9, z * 70, false); b.pop(); } }
}

// --- the room that is called that, where all of it is as large as things are (gen/chamber.ts)

/** what is in there whoever comes in, and however often: k says what. Bars, and what comes in between them: light that is only there while nobody stands in front of it (BARS, see game/den.ts) */
const FIXED: Record<string, (b: MB, p: PropParams) => void> = {
  // the middle of what one can look out through, at the floor. Outside is where -z is
  bars: (b, p) => {
    const w = DEN.w, H = DEN.h; bars(b, true); /* 10 cm high: anything lower would shine like a polished floor as soon as there is one in sight next door */ b.mat(M.pWood, 0x7d5334).box(0, -0.11, -0.008, w, 0.42, 0.4, { b: 0.02, grain: 'x', skip: 'yxX' }).box(0, H + 0.11, -0.008, w, 0.42, 0.4, { b: 0.02, grain: 'x', skip: 'YxX' });
    // what is left of the cloth: threads as thick as ropes, and between some of them there is still something
    for (let i = 0; i < 30; i++) { const top = i % 3 !== 1, x = (h(i, 21) - 0.5) * (w - 0.8), l = 0.1 + 0.5 * h(i, 22) * h(i, 23), s = top ? -1 : 1, y = top ? H - 0.03 : 0.03, n = 2 + Math.floor(h(i, 26) * 4), z = -0.21; for (let k = 0; k < n; k++) { const X = x + (k - (n - 1) / 2) * 0.034, L = l * (0.45 + 0.55 * h(i * 7 + k, 24)), a = (h(i * 5 + k, 25) - 0.5) * 0.24; b.mat(M.pFabric, k & 1 ? 0xb79a63 : 0xa88a55).tube(curve([[X, y, z], [X + a * L * 0.4, y + s * L * 0.5, z - 0.02], [X + a * L * 1.6, y + s * L, z - 0.03 + 0.05 * h(i + k, 27)]], 4), (t) => 0.013 * (1 - 0.6 * t), 6); } }
    b.occBox(0, H / 2, 0, w, H, BAR.d, { light: false }); for (let x = BAR.every - w / 2; x < w / 2 - 0.1; x += BAR.every) b.occBox(x, H / 2, 0, BAR.w, H, BAR.d, { solid: false });
    /* what comes in from everywhere, and one lamp out there that is small enough for the bars to throw a shadow */ const I = num(p, 'i', 1.5), J = num(p, 'j', 18000); b.lightRect([0, H / 2, -1.04], [w / 2 - 0.1, 0, 0], [0, H / 2 - 0.1, 0], [I, I, I], BARS, 17); if (J) b.lightRect([-1.7, H - 0.35, -0.98], [0.035, 0, 0], [0, 0.022, 0.026], [J, J, J], BARS, 15);
  },
  // what holds the corners together
  post: (b) => { b.mat(M.pWood, 0xb08a5a).box(0, DEN.h / 2, 0, 0.34, DEN.h, 0.34, { b: 0.012, skip: 'yY', grain: 'y' }); b.occBox(0, DEN.h / 2, 0, 0.34, DEN.h, 0.34); },
  board: (b) => { board(b, true); shade(b, 0, 0, 1.4, 0.9, 7); b.occBox(0, 0.05, 0, 2.5, 0.1, 1.5); b.occBox(-0.62, 0.28, 0.1, 0.92, 0.46, 0.92); b.occBox(0.6, 0.37, 0.28, 0.86, 0.6, 0.4); },
  wires: (b) => { wires(b, LINE, true); for (let i = 1; i < 5; i++) { const [x0, , z0] = LINE[i - 1], [x1, , z1] = LINE[i]; shade(b, (x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2 + 0.06, 0.13, 3); } },
  plug: (b) => plug(b, true),
  wool: (b, p) => wool(b, num(p, 'w', 3), num(p, 'h', 3.4), num(p, 'i', 1), true),
  screws: (b, p) => { const n = num(p, 'n', 3), w = num(p, 'w', 4); for (let i = 0; i < n; i++) screw(b, ((i + 0.5) / n - 0.5) * w, 0, 40 + i * 63, true); },
  // on the ceiling, which is where they come from
  lamp: (b, p) => { const l = num(p, 'l', 1.5), I = num(p, 'i', 45), k = hex(LIGHT_COLORS[3]); b.mat(M.pPlastic, 0x1b1a18); for (const s of [-1, 1]) b.tube(curve([[s * 0.05, 0, 0], [s * 0.022, -l * 0.3, 0.012 * s], [-s * 0.012, -l * 0.7, 0], [s * 0.01, -l, 0]], 4), 0.0055, 6); b.mat(M.pMetal, BRASS).cyl([0, -l - 0.09, 0], [0, -l, 0], 0.026, 0.022, 14); b.emit(X_EMIT, 0xffdca6, 15).sphere(0, -l - 0.14, 0, 0.05, 0.062, 0.05, 16); b.lightSphere([0, -l - 0.15, 0], 0.09, [k[0] * I, k[1] * I, k[2] * I], 0, 15); },
};
defProp('denbars', (b, p) => { b.tess = 0.5; FIXED[String(p.k ?? 'bars')](b, p); });
/** and what is not always there, or not always as it was */
const MOVED: Record<string, (b: MB, p: PropParams) => void> = {
  // i: whose it is (SEATS), v 1: they had to be quick
  seat: (b, p) => {
    const i = num(p, 'i', 0), v = num(p, 'v', 1), k = SEATS[i].kind, fell = v && i === IDLE; spot(b, i, true, v); if (!stands(k)) { b.occBox(0, 0.45, 0, 0.42, fell ? 0.5 : 0.9, 0.42, { light: false }); b.occBox(0, fell ? 0.2 : 0.45, 0, 0.36, 0.06, 0.36, { solid: false }); b.occCyl(0, -0.86, 0, 1.25, 0.15, { light: false }); b.occBox(0, 1.06, -0.86, 0.46, 0.24, 0.1, { solid: false }); }
    if (k === 'drum') { b.occCyl(0.02, -0.62, 0, 0.7, 0.16); b.occBox(-0.4, 0.5, -0.6, 0.32, 1, 0.2, { light: false }); } if (v && (k === 'cello' || k === 'bass')) { const l = k === 'bass' ? 1.5 : 1.05; b.occBox(k === 'bass' ? 0.5 : 0.62, 0.2, k === 'bass' ? 0.1 : -0.2, 0.22, 0.4, l, { yaw: 28 }); }
  },
  chair: (b) => { seat(b, true); shade(b, 0, 0, 0.3, 0.34, 8); b.occBox(0, 0.45, 0, 0.42, 0.9, 0.42, { light: false }); b.occBox(0, 0.45, 0, 0.36, 0.06, 0.36, { solid: false }); },
  // what belongs to one of them, by itself: on its back
  thing: (b, p) => { left(b, num(p, 'i', 0), true); },
  // the notes of all of them, against a wall. n: how many
  stands: (b, p) => { const n = num(p, 'n', 6); for (let i = 0; i < n; i++) { b.push((h(i, 61) - 0.5) * 0.3, 0, -0.2 - i * 0.075, 180 + (h(i, 62) - 0.5) * 26); desk(b, i, true, true); b.pop(); } shade(b, 0, -0.4, 0.42, 0.45, 7); b.occBox(0, 0.6, -0.2 - n * 0.037, 0.5, 1.2, 0.2 + n * 0.075); },
  // one on top of the other
  stack: (b, p) => { const n = num(p, 'n', 5); for (let i = 0; i < n; i++) { b.push((h(i, 63) - 0.5) * 0.03, i * 0.11, -i * 0.035, (h(i, 64) - 0.5) * 5); seat(b, true); b.pop(); } shade(b, 0, 0, 0.34, 0.38, 9); b.occBox(0, 0.45 + n * 0.055, -n * 0.017, 0.42, 0.9 + n * 0.11, 0.46); },
  podium: (b, p) => { podium(b, 0.0035); if (num(p, 'v', 0)) stick(b); b.occBox(0, PODIUM / 2, 0, 0.66, PODIUM, 0.46); },
  tape: (b) => { b.push(0, PODIUM, 0); tape(b, true); b.pop(); b.occBox(0, PODIUM + 0.1, 0, 0.5, 0.2, 0.4); },
};
defProp('denseat', (b, p) => { b.tess = 0.4; MOVED[String(p.k ?? 'seat')](b, p); });

const inside = (b: MB, f: () => void): void => { b.tess = 0.6; b.push(0, UP, -OUT, 0, 0, 0, LESS); f(); b.pop(); };
defProp('bandseats', (b, p) => inside(b, () => seats(b, false, num(p, 'v', 0))));
defProp('bandtape', (b) => inside(b, () => { b.push(0, PODIUM, SEATS[LEAD].z); tape(b, false); b.pop(); }));
/** those of them who sit, or stand next to what they play, all but what they move */
defProp('band', (b) => inside(b, () => SEATS.forEach((q, i) => { if (i === LEAD) return; b.push(q.x, 0, q.z, q.yaw); body(b, i); b.pop(); })));
/** one of them, i: k 0 is the one who waves, k 1 is an arm, or both, and k 2 a head */
defProp('bandpart', (b, p) => inside(b, () => { const i = num(p, 'i', 0), q = SEATS[i], k = num(p, 'k', 1); b.push(q.x, q.kind === 'lead' ? PODIUM : 0, q.z, q.yaw); if (!k) body(b, i); else if (k === 1) moves(b, i); else { b.push(0, stands(q.kind) ? 1.5 : 1.08, 0.012); head(b, i); b.pop(); } b.pop(); }));
