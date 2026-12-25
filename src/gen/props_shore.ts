// What people do at the sea, as far as anybody has heard. They take along what they have on, lie down on a cloth and wait until it is red. Children build a house out of the ground.
import { V3, clamp, lerp } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import type { MB } from '../build/mb.ts';
import { M, X_EMIT, X_SHADE } from '../world/mats.ts';
import { cap, ell, rbox, smin } from './props_odd.ts';
import { curve } from './props_six.ts';
import { scrawl } from './props_drawn.ts';
import { shoe } from './props_sea.ts';
import { PROPS, defProp, num } from './registry.ts';

const LEFT: V3 = [-1, 0, 0], HIGH: V3 = [0, 1, 0], TAU = Math.PI * 2, smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const tint = (a: number, b: number, t: number): number => { const f = (s: number): number => Math.round(lerp((a >> s) & 255, (b >> s) & 255, clamp(t, 0, 1))) << s; return f(16) | f(8) | f(0); }, dark = (c: number, k: number): number => tint(0, c, k);
const shadow = (b: MB, x: number, z: number, w: number, l: number, k: number): void => { b.emit(X_SHADE, 0x000000, k).quad([x - w * 0.62, 0.003, z + l * 0.56], [x + w * 0.62, 0.003, z + l * 0.56], [x + w * 0.62, 0.003, z - l * 0.56], [x - w * 0.62, 0.003, z - l * 0.56], [0, 0, 1, 1]); };

// ------------------------------------------------------------------ whatever lies there and is soft
type Flat = (x: number, z: number) => number;
/** something soft that lies on something. f: below 0 inside, metres to its edge. h: how high it is there. Every piece has one colour, so that its edges stay sharp */
export function soft(b: MB, c: number, f: Flat, h: (x: number, z: number, d: number) => number, [x0, z0, x1, z1]: readonly [number, number, number, number], res = 0.026, m = M.pFabric): void {
  if (b.dry) return; const n = Math.ceil((x1 - x0) / res), l = Math.ceil((z1 - z0) / res), W = n + 1, F = new Float32Array(W * (l + 1)), at = new Int32Array(W * (l + 1)).fill(-1), cut = new Map<number, number>(), e = 0.004; b.mat(m, c).tri();
  for (let j = 0; j <= l; j++) for (let i = 0; i <= n; i++) F[j * W + i] = f(x0 + i * res, z0 + j * res);
  const y = (x: number, z: number): number => h(x, z, Math.min(0, f(x, z))), put = (x: number, z: number): number => b.v(x, y(x, z), z, y(x - e, z) - y(x + e, z), 2 * e, y(x, z - e) - y(x, z + e), x, z);
  const node = (k: number): number => (at[k] >= 0 ? at[k] : (at[k] = put(x0 + (k % W) * res, z0 + ((k / W) | 0) * res)));
  const edge = (a: number, q: number): number => { const k = Math.min(a, q) * 2 + (Math.abs(a - q) === 1 ? 0 : 1); let v = cut.get(k); if (v === undefined) { const t = F[a] / (F[a] - F[q]), X = lerp(a % W, q % W, t), Z = lerp((a / W) | 0, (q / W) | 0, t); cut.set(k, (v = put(x0 + X * res, z0 + Z * res))); } return v; };
  for (let j = 0; j < l; j++) for (let i = 0; i < n; i++) { const k = j * W + i, q = [k + W, k + W + 1, k + 1, k], o: number[] = []; for (let c = 0; c < 4; c++) { const a = q[c], d = q[(c + 1) & 3]; if (F[a] < 0) o.push(node(a)); if (F[a] < 0 !== F[d] < 0) o.push(edge(a, d)); } for (let c = 1; c < o.length - 1; c++) b.t(o[0], o[c], o[c + 1]); }
}
/** how high a cushion is so far from its edge */
export const puff = (d: number, r: number): number => { const t = clamp(-d / r, 0, 1); return Math.sqrt(t * (2 - t)); };
/** from a to b, ra and rb wide, and cut off straight at b */
const limb = (x: number, z: number, ax: number, az: number, bx: number, bz: number, ra: number, rb: number, open = true): number => { const X = bx - ax, Z = bz - az, L = Math.hypot(X, Z), t = clamp(((x - ax) * X + (z - az) * Z) / (L * L), 0, 1), d = Math.hypot(x - ax - X * t, z - az - Z * t) - lerp(ra, rb, t); return open ? Math.max(d, ((x - bx) * X + (z - bz) * Z) / L) : d; };
/** as wide as it says, from the top to the bottom: [z, half as wide] */
const trunk = (x: number, z: number, rows: readonly (readonly [number, number])[]): number => { let i = 0; while (i < rows.length - 2 && z < rows[i + 1][0]) i++; const [z0, w0] = rows[i], [z1, w1] = rows[i + 1], t = clamp((z0 - z) / (z0 - z1), 0, 1), k = (w1 - w0) / (z0 - z1); return Math.max((Math.abs(x) - lerp(w0, w1, t)) / Math.sqrt(1 + k * k), z - rows[0][0], rows[rows.length - 1][0] - z); };

const TOWEL = 0.013;
/** a cloth to lie on, 0.98 by 1.9 m. k: where its stripes are */
function towel(b: MB, r: RNG, c: number, c2: number, k: number): void {
  const w = 0.98, l = 1.9, a = r.range(0, 6), Y = (x: number, z: number): number => TOWEL - 0.004 + 0.0032 * Math.sin(x * 8 + a) * Math.sin(z * 6 + a * 2) + 0.02 * Math.pow(Math.max(0, (Math.abs(x) / w + Math.abs(z) / l - 0.86) / 0.14), 2) * (Math.sin(a * 7) > 0 === x * z > 0 ? 1 : 0.2);
  shadow(b, 0, 0, w, l, 0.5);
  const part = (x0: number, x1: number, z0: number, z1: number, col: number): void => { b.mat(M.pFabric, col).tri(); b.surf(Math.max(1, Math.round((x1 - x0) / 0.13)), Math.max(1, Math.round((z1 - z0) / 0.14)), (u, v) => { const x = lerp(x0, x1, u), z = lerp(z1, z0, v); return [x, Y(x, z), z]; }, { uv: [x1 - x0, z1 - z0] }); };
  if (k === 2) { const n = 7; for (let i = 0; i < n; i++) part(-w / 2 + (i * w) / n, -w / 2 + ((i + 1) * w) / n, -l / 2, l / 2, i & 1 ? c2 : c); }
  else { const at = k === 1 ? Array.from({ length: 12 }, (_, i) => -l / 2 + (i * l) / 11) : [-0.95, -0.86, -0.82, -0.78, -0.74, -0.7, 0.7, 0.74, 0.78, 0.82, 0.86, 0.95]; for (let i = 0; i < at.length - 1; i++) part(-w / 2, w / 2, at[i], at[i + 1], i & 1 ? c2 : c); }
  b.mat(M.pFabric, dark(c, 0.8)).tri(); for (const s of [-1, 1]) { b.surf(8, 1, (u, v) => { const x = s * (0.5 - u) * w, z = -s * (l / 2); return [x, v * Y(x, z), z]; }, { uv: [w, 0.01] }); b.surf(12, 1, (u, v) => { const x = s * (w / 2), z = s * (0.5 - u) * l; return [x, v * Y(x, z), z]; }, { uv: [l, 0.01] }); }
}

/** a hat made of straw, for the face */
function straw(b: MB, c: number, band: number): void {
  b.mat(M.pFabric, c).tri(); b.lathe(0, 0, [[0.214, 0.012], [0.218, 0.017], [0.214, 0.021], [0.17, 0.014], [0.11, 0.016], [0.1, 0.024], [0.094, 0.082], [0.086, 0.1], [0.066, 0.111], [0.03, 0.115], [0.0015, 0.116]], 40); b.mat(M.pFabric, band).tri(); b.lathe(0, 0, [[0.103, 0.02], [0.1015, 0.034], [0.0985, 0.05]], 40);
}
/** the news, over the face */
function news(b: MB, r: RNG): void {
  const w = 0.56, l = 0.39, a = r.range(0, 6), Y = (x: number, z: number): number => 0.006 + 0.098 * Math.pow(Math.max(0, 1 - Math.abs(x) / (w / 2)), 0.62) + 0.006 * Math.sin(z * 14 + a) * (Math.abs(x) / w);
  b.mat(M.pPaint, 0xd9d5c4).surf(14, 4, (u, v) => { const x = (u - 0.5) * w, z = (0.5 - v) * l; return [x, Y(x, z), z]; }, { two: true, uv: [w, l] });
  b.mat(M.pPaint, 0x4a4a4c); for (const s of [-1, 1]) for (let c = 0; c < 3; c++) for (let i = 0; i < 13; i++) { if (r.chance(0.07) || (i < 2 && c < 2)) continue; const x0 = s * 0.03 + (s < 0 ? -0.24 : 0) + c * 0.082, x1 = x0 + 0.07 * (r.chance(0.2) ? r.range(0.4, 0.9) : 1), z = l / 2 - 0.05 - i * 0.0235, h = 0.0032; b.quad([x0, Y(x0, z) + 0.0016, z + h], [x1, Y(x1, z) + 0.0016, z + h], [x1, Y(x1, z) + 0.0016, z - h], [x0, Y(x0, z) + 0.0016, z - h], undefined, 9); }
  for (const s of [-1, 1]) { const x0 = s * 0.03 + (s < 0 ? -0.24 : 0), x1 = x0 + 0.152, z = l / 2 - 0.058; b.quad([x0, Y(x0, z) + 0.0018, z + 0.014], [x1, Y(x1, z) + 0.0018, z + 0.014], [x1, Y(x1, z) + 0.0018, z - 0.01], [x0, Y(x0, z) + 0.0018, z - 0.01], undefined, 0.05); }
}
function shades(b: MB, y: number, z: number): void {
  b.mat(M.pPlastic, 0x0c0c0f); for (const s of [-1, 1]) { b.sphere(s * 0.034, y + 0.01, z, 0.029, 0.007, 0.022, 14); b.tube([[s * 0.062, y + 0.01, z + 0.008], [s * 0.068, y + 0.008, z + 0.05], [s * 0.06, y + 0.004, z + 0.115]], 0.0028, 6); } b.tube([[-0.012, y + 0.012, z + 0.006], [0, y + 0.016, z + 0.008], [0.012, y + 0.012, z + 0.006]], 0.0032, 6);
}

/** where the arms are: at the sides, one behind the head, both on the belly, one on the sand */
const ARMS: readonly (readonly [V3, V3])[] = [
  [[-0.268, 0, 0.26], [-0.302, 0, 0.0]], [[0.34, 0, 0.68], [0.17, 0, 0.84]], [[-0.29, 0, 0.27], [-0.075, 0, 0.15]], [[-0.42, 0, 0.36], [-0.6, 0, 0.2]],
];
const BODY = [[0.548, 0.062], [0.52, 0.17], [0.44, 0.186], [0.12, 0.168], [-0.05, 0.178]] as const, SKIRT = [[0.52, 0.088], [0.49, 0.138], [0.38, 0.13], [0.17, 0.116], [0.09, 0.124], [-0.2, 0.225], [-0.5, 0.325]] as const, LONG = [[0.555, 0.07], [0.525, 0.19], [0.44, 0.205], [0.1, 0.195], [-0.42, 0.25]] as const, HIPS = [[0.045, 0.158], [-0.1, 0.18], [-0.13, 0.176]] as const;
/** somebody has lain down here in what they had on. There is nobody in it. v: 0 from the office, 1 a dress, 2 on holiday, 3 at work, 4 it has been winter. red: how long they have been here, 0 to 1 */
function worn(b: MB, r: RNG, v: number, pose: number, red: number, tone: number): void {
  const R = (c: number): number => tint(c, 0xa3241a, Math.pow(red, 0.8) * 0.93), a = r.range(0, 9), crease = (x: number, z: number): number => 0.0032 * Math.sin(z * 33 + x * 15 + a) + 0.0026 * Math.sin(x * 49 - z * 21 + a * 2) + 0.0018 * Math.sin(z * 71 + a), y0 = TOWEL - 0.004;
  const piece = (c: number, f: Flat, up: number, h: number, box: [number, number, number, number], fold: Flat = crease, res?: number): void => soft(b, R(c), f, (x, z, d) => { const k = puff(d, 0.045); return y0 + up * Math.min(1, k * 3) + k * (h + fold(x, z)); }, box, res);
  const arm = (x: number, z: number, s: number, ra: number, rb: number, short = false): number => { const bent = pose === 1 ? s > 0 : pose === 2 ? true : pose === 3 ? s < 0 : false, k = pose === 2 ? 2 : pose === 3 ? 3 : 1, q = bent ? ARMS[k] : ARMS[0], m = Math.sign(q[0][0]), X = x * s * m, e = q[0], h = q[1], sx = 0.158 * m; if (short) return limb(X, z, sx, 0.482, lerp(sx, e[0], 0.72), lerp(0.482, e[2], 0.72), ra, ra * 0.98); return Math.min(limb(X, z, sx, 0.482, e[0], e[2], ra, (ra + rb) / 2, false), limb(X, z, e[0], e[2], h[0], h[2], (ra + rb) / 2, rb)); };
  const top = (rows: readonly (readonly [number, number])[], ra: number, rb: number, short = false): Flat => (x, z) => smin(trunk(x, z, rows), Math.min(arm(x, z, -1, ra, rb, short), arm(x, z, 1, ra, rb, short)), 0.022), legs = (end: number, r0: number, r1: number): Flat => (x, z) => Math.min(smin(trunk(x, z, HIPS), limb(x, z, -0.088, -0.08, -0.122, end, r0, r1), 0.012), smin(trunk(x, z, HIPS), limb(x, z, 0.088, -0.08, 0.122, end, r0, r1), 0.012));
  const wide: [number, number, number, number] = [-0.66, -0.07, 0.42, 0.92], feet = (c: number, o = 0.118): void => { for (const s of [-1, 1]) { b.push(s * o, TOWEL + 0.138, -0.875, s * 9, 84, s * 7); shoe(b, R(c), 0, 0.0115); b.pop(); } };
  const strip = (c: number, x0: number, x1: number, z0: number, z1: number, y: number): void => { b.mat(M.pPlastic, R(c)); b.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.006, z1 - z0, { b: 0.0015 }); }, knob = (c: number, x: number, z: number, y: number, q = 0.0062): void => { b.mat(M.pPlastic, R(c)).sphere(x, y, z, q, 0.0035, q, 8); };
  const hem = (c: number, rb: number, y = 0.03): void => { b.mat(M.pFabric, R(c)).tri(); for (const s of [-1, 1]) { const q = (pose === 1 ? s > 0 : pose === 2 ? true : pose === 3 ? s < 0 : false) ? ARMS[pose === 2 ? 2 : pose === 3 ? 3 : 1] : ARMS[0], m = Math.sign(q[0][0]) * s, ex = q[0][0] * m, hx = q[1][0] * m, L = Math.hypot(hx - ex, q[1][2] - q[0][2]), nx = -(q[1][2] - q[0][2]) / L, nz = (hx - ex) / L, x = hx - nz * 0.012, z = q[1][2] + nx * 0.012; b.tube([-1, -0.6, 0, 0.6, 1].map((e): V3 => [x + nx * e * rb, TOWEL + y * Math.sqrt(1.05 - e * e * 0.95), z + nz * e * rb]), 0.0052, 6); } };
  if (v === 0) { // he has come straight from work
    piece([0x2b2f38, 0x4a4438, 0x33383a][tone % 3], legs(-0.79, 0.09, 0.066), 0, 0.03, [-0.22, -0.82, 0.22, 0.07]); piece([0xe9e8e0, 0xd3dde6, 0xe6dfcf][tone % 3], top(BODY, 0.064, 0.046), 0.012, 0.03, wide);
    strip(0x191512, -0.15, 0.15, -0.012, 0.014, 0.05); hem([0xdcdbd2, 0xc3ced8, 0xd8d1c0][tone % 3], 0.045); b.mat(M.pMetal, R(0xb9a76a)).box(0, 0.053, 0.001, 0.034, 0.005, 0.028, { b: 0.0012 }); const tie = R([0x7c2430, 0x25476b, 0x3d5a3a][tone % 3]);
    soft(b, tie, (x, z) => Math.max(Math.abs(x - 0.02 * Math.sin(z * 7)) - lerp(0.036, 0.014, clamp((z - 0.1) / 0.4, 0, 1)), 0.05 + Math.abs(x) * 0.9 - z, z - 0.535), (x, z, d) => 0.05 + 0.006 * puff(d, 0.012) + crease(x, z) * 0.7, [-0.07, 0.04, 0.07, 0.55], 0.0125); b.mat(M.pFabric, tie).tri(); b.sphere(0, 0.058, 0.528, 0.017, 0.009, 0.018, 9);
    b.mat(M.pFabric, R(0xf0efe8)).tri(); for (const s of [-1, 1]) b.surf(3, 2, (u, k) => { const t = s > 0 ? u : 1 - u; return [s * lerp(0.004, 0.072, t), 0.058 - 0.008 * t, lerp(0.545, 0.565, t) - (1 - k) * lerp(0.07, 0.018, t)]; }, { uv: [0.07, 0.06], two: true }); for (let i = 0; i < 3; i++) knob(0xd9d6c8, 0.052, 0.42 - i * 0.11, 0.05); feet(0x16130f);
  } else if (v === 1) {
    const c = [0x5f86a0, 0xd9a441, 0x6f8f62, 0xcfc4b0][tone % 4], pleat: Flat = (x, z) => { const q = Math.atan2(x, 0.62 - z), k = smooth(0.12, -0.24, z); return crease(x, z) * (1 - k * 0.5) + k * 0.011 * Math.sin(q * 46 + Math.sin(z * 5 + a) * 0.9); };
    piece(c, (x, z) => Math.max(trunk(x, z, SKIRT), -(Math.hypot(x, z - 0.565) - 0.082), 0.006 * Math.sin(x * 38 + a) - 0.49 - z), 0, 0.03, [-0.36, -0.53, 0.36, 0.55], pleat, 0.022); strip(dark(c, 0.55), -0.112, 0.112, 0.118, 0.142, 0.043); for (let i = 0; i < 4; i++) knob(0xeee8d8, 0, 0.44 - i * 0.075, 0.046);
    for (const s of [-1, 1]) { b.push(s * 0.1 + 0.02, TOWEL + 0.006, -0.78, s * 13); b.mat(M.pPlastic, R(0x8a5a34)); b.box(0, 0, 0, 0.076, 0.012, 0.235, { b: 0.005 }); b.mat(M.pPlastic, R(0xc9a86a)); b.tube([[-0.035, 0.004, -0.015], [0, 0.03, -0.05], [0.035, 0.004, -0.015]], 0.0042, 6); b.tube([[-0.034, 0.004, 0.075], [0, 0.034, 0.088], [0.034, 0.004, 0.075]], 0.0042, 6); b.pop(); }
  } else if (v === 2) {
    const c = [0xd8d2c0, 0x3d6f8c, 0xc7553a, 0x5a7f55][tone % 4]; piece([0x3b4f6a, 0x8f7a55, 0x4d5a4a][tone % 3], legs(-0.37, 0.094, 0.098), 0, 0.03, [-0.26, -0.4, 0.26, 0.07]); piece(c, top(BODY, 0.076, 0.07, true), 0.012, 0.03, wide);
    b.mat(M.pFabric, R(dark(c, 0.72))).tri(); b.surf(12, 1, (u, k) => { const q = Math.PI * (1 + u), e = 0.066 + 0.012 * k; return [Math.cos(q) * e, 0.044, 0.555 + Math.sin(q) * e * 0.72]; }, { uv: [0.2, 0.012], two: true });
    for (const s of [-1, 1]) { b.push(s * 0.09 + 0.36, TOWEL + 0.004, -0.8, s * 6 + 14); b.mat(M.pPlastic, R(0x2f6f78)); b.box(0, 0, -0.055, 0.092, 0.015, 0.14, { b: 0.006 }).box(0, 0, 0.065, 0.07, 0.015, 0.14, { b: 0.006 }); b.mat(M.pPlastic, R(0xe6e0cc)); b.tube([[-0.042, 0.006, 0.01], [-0.018, 0.034, -0.045], [0, 0.026, -0.08], [0.018, 0.034, -0.045], [0.042, 0.006, 0.01]], 0.0052, 6); b.pop(); }
  } else if (v === 3) { // all in one piece. There is a name on it
    const c = [0x2f5070, 0xb5622a, 0x4c5b48][tone % 3], up = top(BODY, 0.07, 0.052), low = legs(-0.8, 0.096, 0.074); piece(c, (x, z) => smin(up(x, z), low(x, z), 0.012), 0, 0.034, [-0.66, -0.83, 0.42, 0.92]); strip(0x9a9a98, -0.004, 0.004, -0.02, 0.5, 0.047); soft(b, R(dark(c, 0.86)), (x, z) => Math.max(Math.abs(x - 0.095) - 0.044, Math.abs(z - 0.34) - 0.052), (_x, _z, d) => 0.045 + 0.005 * puff(d, 0.008), [0.04, 0.28, 0.15, 0.4], 0.016); strip(0xe4e0d2, -0.135, -0.055, 0.352, 0.38, 0.047); strip(dark(c, 0.6), -0.156, 0.156, 0.028, 0.056, 0.045); hem(dark(c, 0.8), 0.051); feet(0x4a3320, 0.12);
  } else {
    const c = [0x4a3f33, 0x2e333c, 0x5b5148][tone % 3], up = top(LONG, 0.08, 0.062); piece(0x24262b, legs(-0.79, 0.09, 0.068), 0, 0.028, [-0.22, -0.82, 0.22, -0.2]); piece(c, up, 0.014, 0.036, [-0.68, -0.44, 0.44, 0.94], (x, z) => crease(x, z) - 0.02 * Math.exp(-Math.pow((x - 0.025) / 0.0085, 2)) * smooth(0.5, 0.42, z)); for (let i = 0; i < 4; i++) for (const s of [0, 1]) knob(0x15120f, s ? 0.085 : -0.03, 0.31 - i * 0.13, 0.062, 0.011);
    b.mat(M.pFabric, R(dark(c, 0.84))).tri(); for (const s of [-1, 1]) b.surf(3, 4, (u, k) => { const t = s > 0 ? u : 1 - u; return [0.02 * (1 - k) + s * lerp(0.004, 0.03 + 0.085 * smooth(0, 0.8, k), t), 0.066 - 0.012 * t, lerp(0.35, 0.56, k)]; }, { uv: [0.09, 0.2], two: true });
    b.mat(M.pFabric, R(0x9c3b31)).tri(); b.tube(curve([[-0.11, 0.05, 0.585], [-0.04, 0.066, 0.55], [0.06, 0.062, 0.553], [0.115, 0.05, 0.585]], 5), 0.026, 9); b.tube(curve([[0.05, 0.075, 0.55], [0.075, 0.078, 0.45], [0.06, 0.072, 0.32]], 5), (t) => 0.022 + 0.006 * t, 8); hem(dark(c, 0.75), 0.06, 0.042); feet(0x1d1814);
  }
}
const CLOTHS = [[0xe9e4d4, 0x2f6f8f], [0xd8b13e, 0xe9e4d4], [0xe9e4d4, 0xb5433a], [0x3f7f78, 0xe3ddc8], [0xcf7f5a, 0xe9e4d4], [0x7d93a8, 0x34506b], [0xe6dcc6, 0x6d8f5a]] as const;
/** THEY LIE DOWN IN THE SUN UNTIL THEY ARE RED. v: what they had on, 9: they have left. t: which cloth. Its feet are at -z */
defProp('sunbather', (b, p, r) => {
  const v = num(p, 'v', 0), t = num(p, 't', 0), [c, c2] = CLOTHS[t % CLOTHS.length], red = num(p, 'red', 0); b.tess = 0.3; towel(b, r, c, c2, (t * 5 + 1) % 3); const pose = num(p, 'pose', 0);
  if (v === 9) { shades(b, TOWEL, 0.62); for (const s of [-1, 1]) { b.push(s * 0.052 - 0.3, TOWEL, -0.7, s * 4 + 8); shoe(b, 0x3a2a1e, 0, 0.0115); b.pop(); } return; }
  worn(b, r, v, pose, red, num(p, 'c', 0)); const f = num(p, 'f', v === 0 ? 1 : v === 3 ? 2 : 0); // what they have over the face
  b.push(r.range(-0.02, 0.02), TOWEL, 0.735, r.range(-24, 24), r.range(-3, 3)); if (f === 1) news(b, r); else if (f === 0) straw(b, tint(0xcfb074, 0xa3241a, red * 0.5), tint(0x2f3a48, 0x5a1410, red)); else shades(b, 0, 0); b.pop();
  if (v === 0) { b.push(0.66, 0, -0.42, 96 + r.range(-8, 8)); shadow(b, 0, 0, 0.44, 0.1, 0.9); b.mat(M.pHide, 0x3a2718).tri(); b.box(0, 0.155, 0, 0.42, 0.29, 0.095, { b: 0.014 }); b.mat(M.pMetal, 0xb9a76a); for (const s of [-1, 1]) b.box(s * 0.13, 0.27, -0.05, 0.03, 0.022, 0.008, { b: 0.002 }); b.mat(M.pHide, 0x24170e).tri(); b.tube(curve([[-0.06, 0.3, 0], [-0.052, 0.334, 0], [0.052, 0.334, 0], [0.06, 0.3, 0]], 4), 0.0085, 8); b.pop(); }
});

// ------------------------------------------------------------------ to sit on, and to keep off the wind
/** a bar from a to b, both at the same x */
function bar(b: MB, a: V3, e: V3, w: number, t: number): void { const L = Math.hypot(e[1] - a[1], e[2] - a[2]); b.push((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2, 0, (Math.atan2(a[1] - e[1], e[2] - a[2]) * 180) / Math.PI); b.box(0, 0, 0, t, w, L, { b: 0.004, grain: 'z' }); b.pop(); }
const EMPTY: readonly [number, number][] = [[0.5, 0.905], [0.35, 0.67], [0.17, 0.44], [-0.04, 0.29], [-0.26, 0.265], [-0.46, 0.355]], TAKEN: readonly [number, number][] = [[0.5, 0.905], [0.44, 0.72], [0.345, 0.47], [0.23, 0.265], [0.07, 0.15], [-0.12, 0.152], [-0.31, 0.27], [-0.46, 0.355]];
/** two frames and a cloth. s: whoever sits in it is still sitting in it. It looks towards -z */
defProp('deckchair', (b, p, r) => {
  const c = num(p, 'c', 0x2f6f8f), c2 = num(p, 'c2', 0xe9e4d4), s = num(p, 's', 0), W = 0.45, n = 7; b.tess = 0.4; for (const k of [-1, 1]) shadow(b, k * 0.27, 0.02, 0.06, 1.05, 0.6); shadow(b, 0, 0, W, 0.7, 0.55); const wood = (): MB => b.mat(M.ply, num(p, 'w', 0xe6c596)).tri(); wood(); const x0 = W / 2 + 0.055, x1 = W / 2 + 0.022;
  for (const k of [-1, 1]) { bar(b, [k * x0, 0.012, -0.36], [k * x0, 0.95, 0.52], 0.045, 0.022); bar(b, [k * x1, 0.355, -0.475], [k * x1, 0.012, 0.5], 0.045, 0.022); bar(b, [k * (x0 + 0.022), 0.6, 0.195], [k * (x0 + 0.022), 0.085, 0.43], 0.036, 0.018); b.mat(M.pMetal, 0x8f8d86).cyl([k * (x0 + 0.018), 0.193, -0.01], [k * (x1 - 0.016), 0.193, -0.01], 0.008, 0.008, 8); wood(); }
  b.cyl([-x0, 0.925, 0.508], [x0, 0.925, 0.508], 0.016, 0.016, 10).cyl([-x1, 0.352, -0.468], [x1, 0.352, -0.468], 0.016, 0.016, 10); b.box(0, 0.028, -0.345, x0 * 2, 0.036, 0.022, { b: 0.004, grain: 'x' }).box(0, 0.028, 0.475, x1 * 2, 0.036, 0.022, { b: 0.004, grain: 'x' }).box(0, 0.105, 0.42, x0 * 2 + 0.08, 0.03, 0.02, { b: 0.004, grain: 'x' });
  const l = curve((s ? TAKEN : EMPTY).map(([z, y]): V3 => [0, y, z]), 4), m = l.length - 1, N = l.map((_, i): V3 => { const a = l[Math.max(0, i - 1)], e = l[Math.min(m, i + 1)], y = e[1] - a[1], z = e[2] - a[2], q = Math.hypot(y, z); return [0, -z / q, y / q]; });
  const at = (u: number, v: number): V3 => { const f = clamp(v, 0, 1) * m, i = Math.min(m - 1, Math.floor(f)), t = f - i, x = (u - 0.5) * W, e = 4 * (u - 0.5) * (u - 0.5), hold = Math.min(1, Math.min(v, 1 - v) * 6), d = s ? hold * 0.052 * (e - 0.55) * (0.6 + 0.9 * Math.exp(-Math.pow((v - 0.56) / 0.2, 2)) + 0.5 * Math.exp(-Math.pow((v - 0.2) / 0.12, 2))) : hold * 0.012 * (e - 0.5), y = lerp(l[i][1], l[i + 1][1], t), z = lerp(l[i][2], l[i + 1][2], t); return [x * (1 - (s ? 0.05 : 0) * hold), y + lerp(N[i][1], N[i + 1][1], t) * d, z + lerp(N[i][2], N[i + 1][2], t) * d]; };
  for (let i = 0; i < n; i++) { b.mat(M.pFabric, i & 1 ? c2 : c).tri(); b.surf(3, 26, (u, v) => at((i + u) / n, v), { two: true, uv: [W / n, 1.3], flip: true }); } r.next();
  b.occBox(0, 0.4, 0.02, 0.56, 0.8, 0.9, { light: false });
});
/** a cloth between sticks. There is no wind. n: how many pieces */
defProp('windbreak', (b, p, r) => {
  const n = num(p, 'n', 4), c = num(p, 'c', 0xb5433a), c2 = num(p, 'c2', 0xe9e4d4), L = 1.05, H = 0.98; b.tess = 0.5; const pts: [number, number][] = [[0, 0]]; let yaw = 0; for (let i = 0; i < n; i++) { yaw = (i & 1 ? -1 : 1) * r.range(0.16, 0.34); const [x, z] = pts[i]; pts.push([x + Math.cos(yaw) * L, z + Math.sin(yaw) * L]); } const mx = pts[n][0] / 2, mz = pts.reduce((a, q) => a + q[1], 0) / (n + 1); for (const q of pts) { q[0] -= mx; q[1] -= mz; }
  for (const [x, z] of pts) { b.mat(M.pWood, 0xb98f58).cyl([x, 0, z], [x + r.range(-0.03, 0.03), 1.26, z + r.range(-0.04, 0.04)], 0.0155, 0.0135, 9); shadow(b, x, z, 0.16, 0.16, 0.7); }
  for (let i = 0; i < n; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], nx = -(z1 - z0) / L, nz = (x1 - x0) / L, k = r.range(0.05, 0.1) * (r.chance(0.5) ? 1 : -1), q = 6; for (let j = 0; j < q; j++) { b.mat(M.pFabric, j & 1 ? c2 : c).tri(); b.surf(3, 7, (u, v) => { const t = (j + u) / q, d = k * Math.sin(Math.PI * t) * (0.45 + 0.55 * Math.sin(Math.PI * (0.15 + v * 0.8))) + 0.006 * Math.sin(v * 21 + t * 9); return [lerp(x0, x1, t) + nx * d, 0.1 + v * H - 0.03 * Math.sin(Math.PI * t) * v, lerp(z0, z1, t) + nz * d]; }, { two: true, uv: [L / q, H] }); } b.occBox((x0 + x1) / 2, 0.6, (z0 + z1) / 2, L, 1.1, 0.05, { light: false, yaw: (Math.atan2(z1 - z0, x1 - x0) * 180) / Math.PI }); b.push((x0 + x1) / 2, 0, (z0 + z1) / 2, (Math.atan2(z1 - z0, x1 - x0) * 180) / Math.PI); shadow(b, 0, 0, L * 0.9, 0.42, 0.55); b.pop(); }
});

// ------------------------------------------------------------------ somewhere to change
export const HUT = { w: 1.74, d: 1.74, eave: 2.02, ridge: 2.56, floor: 0.14, door: 0.696, gap: 0.3, top: 1.88 };
/** where people go to put something else on. c: every other board. n: its number. Its door ends 7 cm above the floor inside, no: a hand's breadth. It looks towards -z */
defProp('beachhut', (b, p, r) => {
  const { w, d, eave, ridge, floor, door, gap, top } = HUT, c = num(p, 'c', 0x3f86a0), c2 = num(p, 'c2', 0xf4f0e4), n = 10, B = w / n, roof = (x: number): number => ridge - (Math.abs(x) / (w / 2)) * (ridge - eave); b.tess = 0.35; shadow(b, 0, 0, w * 1.05, d * 1.05, 0.95);
  const board = (i: number): number => (i & 1 ? c2 : c), inside = 0xd8c6a4;
  for (let s = 0; s < 4; s++) { const gable = !(s & 1), z = -d / 2; b.push(0, 0, 0, s * 90);
    for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * B, x1 = x0 + B, h = (x: number): number => (gable ? roof(x) : eave), lo = s === 0 && x1 > -door / 2 + 0.01 && x0 < door / 2 - 0.01 ? top + 0.02 : floor - 0.04, e = 0.0035; if (h(x0) <= lo && h(x1) <= lo) continue;
      b.mat(M.pPaint, tint(board(i), 0x000000, r.range(0, 0.07))); b.quad([x1 - e, lo, z], [x0 + e, lo, z], [x0 + e, h(x0), z], [x1 - e, h(x1), z]); b.mat(M.pPaint, dark(board(i), 0.3)); b.quad([x1 + e, lo, z + 0.005], [x1 - e, lo, z + 0.005], [x1 - e, h(x1), z + 0.005], [x1 + e, h(x1), z + 0.005]);
      b.mat(M.ply, inside); b.quad([x0, lo, z + 0.022], [x1, lo, z + 0.022], [x1, h(x1), z + 0.022], [x0, h(x0), z + 0.022]); }
    b.mat(M.pPaint, c2); b.box(-w / 2 + 0.03, (floor + eave) / 2 - 0.02, z - 0.008, 0.075, eave - floor + 0.04, 0.03, { b: 0.004, grain: 'y' }).box(w / 2 - 0.03, (floor + eave) / 2 - 0.02, z - 0.008, 0.075, eave - floor + 0.04, 0.03, { b: 0.004, grain: 'y' }); b.pop(); }
  // four stones under it, a floor, a roof
  b.mat(M.pPaint, 0x8d8a82); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(x * (w / 2 - 0.14), 0.045, z * (d / 2 - 0.14), 0.2, 0.1, 0.2, { b: 0.012 }); b.mat(M.ply, 0xc9b48c); const m = 9; for (let i = 0; i < m; i++) b.box(-w / 2 + ((i + 0.5) * w) / m, floor - 0.018, 0, w / m - 0.006, 0.036, d - 0.03, { b: 0.003, grain: 'z' }); b.mat(M.pWood, 0x5f5138).box(0, floor - 0.062, 0, w - 0.08, 0.05, d - 0.1, { b: 0.004 });
  const S = Math.hypot(w / 2, ridge - eave), k = (Math.atan2(ridge - eave, w / 2) * 180) / Math.PI, over = 0.14, L = S + over; for (const s of [-1, 1]) { b.push((s * (w / 2)) / 2 + s * 0.045, (ridge + eave) / 2 - 0.03, 0, 0, 0, -s * k); b.mat(M.pPaint, 0x3c4044).box(0, 0.052, 0, L, 0.02, d + 0.3, { b: 0.005 }); b.mat(M.ply, inside).box(0, 0.03, 0, L - 0.02, 0.024, d + 0.26, { b: 0.003 }); b.mat(M.pPaint, c2); for (const e of [-1, 1]) b.box(0, 0.012, e * (d / 2 + 0.135), L, 0.11, 0.022, { b: 0.004, grain: 'x' }); b.pop(); }
  for (const e of [-1, 1]) b.mat(M.pPaint, c).sphere(0, ridge + 0.03, e * (d / 2 + 0.14), 0.045, 0.045, 0.03, 12);
  // the door, what holds it, and where the number is
  const z = -d / 2; b.mat(M.pPaint, c2); for (const s of [-1, 1]) b.box(s * (door / 2 + 0.03), (floor + top) / 2, z - 0.012, 0.07, top - floor, 0.046, { b: 0.004, grain: 'y' }); b.box(0, top + 0.035, z - 0.012, door + 0.13, 0.07, 0.046, { b: 0.004, grain: 'x' }); const lo = floor + gap, q = 5;
  for (let i = 0; i < q; i++) { const x = -door / 2 + ((i + 0.5) * door) / q; b.mat(M.pPaint, c).box(x, (lo + top) / 2, z + 0.004, door / q - 0.004, top - lo - 0.008, 0.022, { b: 0.003, grain: 'y' }); } b.mat(M.pPaint, dark(c, 0.86)); for (const y of [lo + 0.16, top - 0.18]) b.box(0, y, z - 0.014, door - 0.03, 0.09, 0.018, { b: 0.003, grain: 'x' });
  b.mat(M.pMetal, 0x7d7b74); for (const y of [lo + 0.16, top - 0.18]) { b.box(door / 2 - 0.1, y, z - 0.026, 0.2, 0.026, 0.005, { b: 0.0015 }).cyl([door / 2 + 0.004, y - 0.03, z - 0.028], [door / 2 + 0.004, y + 0.03, z - 0.028], 0.0085, 0.0085, 9); } b.tube([[-door / 2 + 0.07, 1.02, z - 0.012], [-door / 2 + 0.07, 1.03, z - 0.05], [-door / 2 + 0.07, 1.14, z - 0.05], [-door / 2 + 0.07, 1.15, z - 0.012]], 0.007, 8);
  const nr = num(p, 'n', 0); if (nr) { b.mat(M.pPaint, 0xf2efe4).cyl([0, 1.5, z - 0.018], [0, 1.5, z - 0.03], 0.098, 0.098, 28); scrawl(b, r, String(nr), [0, 1.5, z - 0.033], LEFT, HIGH, 0.096, 0x1d2a33); } if (p.tx) { b.push(-0.02, 1.2, z - 0.0085); PROPS.slip(b, { t: p.tx, tilt: 3 }, r); b.pop(); }
  // a hook inside, and what hangs on it
  b.mat(M.pPaint, c2).box(0, 0.075, z - 0.17, door + 0.06, 0.04, 0.2, { b: 0.006, grain: 'x' }).box(0, 0.03, z - 0.17, door - 0.06, 0.055, 0.16, { b: 0.004 });
  for (const s of [-1, 1]) { b.occBox((s * (door / 2 + w / 2)) / 2, eave / 2, z, w / 2 - door / 2, eave, 0.03, { solid: false }).occBox(s * (w / 2), eave / 2, 0, 0.03, eave, d, { solid: false }).occBox((s * w) / 4, (eave + ridge) / 2, 0, w / 2, 0.14, d + 0.2, { solid: false }); } b.occBox(0, eave / 2, d / 2, w, eave, 0.03, { solid: false }).occBox(0, (lo + eave) / 2, z, door + 0.06, eave - lo, 0.03, { solid: false }).occBox(0, floor - 0.03, 0, w, 0.04, d, { solid: false }); b.occBox(0, 1.2, 0, w + 0.04, 2.4, d + 0.04, { light: false });
});

// ------------------------------------------------------------------ made of the ground
const SAND = 0xece4d6;
/** a stick with a piece of paper on it */
function flag(b: MB, x: number, y: number, z: number, h: number, c: number): void { b.mat(M.pWood, 0xc8a56a).cyl([x, y, z], [x + 0.006, y + h, z + 0.004], 0.0022, 0.0018, 7); b.mat(M.pPaint, c).surf(5, 2, (u, v) => [x + 0.006 + u * h * 0.44, y + h * (0.99 - (1 - v) * 0.28) - 0.004 * u, z + 0.004 + 0.007 * Math.sin(u * 6)], { two: true, uv: [0.06, 0.04] }); }
/** THEY BUILD A CASTLE OUT OF SAND. v: 0 that is how it is meant, 1 whoever built this one only knows offices */
defProp('sandcastle', (b, p, r) => {
  const v = num(p, 'v', 0), a = r.range(0, 6), rough = (x: number, y: number, z: number): number => 0.0022 * Math.sin(x * 97 + a) * Math.sin(y * 83 + z * 31) + 0.0018 * Math.sin(z * 118 + y * 45 + a * 2), heap = (x: number, y: number, z: number, R: number, H: number): number => (y - (H + 0.02) * (1 - Math.pow(Math.min(1.3, (Math.hypot(x, z) * (1 + 0.05 * Math.sin(Math.atan2(z, x) * 3 + a))) / R), 2.4)) + 0.02) * 0.8; b.tess = 0.3;
  if (v === 0) {
    const G = 0.255, tower = (x: number, y: number, z: number, cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, n: number): number => { const X = x - cx, Z = z - cz, q = Math.hypot(X, Z); if (q > r0 + 0.05) return q - r0; const t = clamp((y - y0) / (y1 - y0), 0, 1), e = Math.cos(Math.atan2(Z, X) * n) > 0.1 ? 0.03 : 0; return Math.max(q - lerp(r0, r1, t), y - y1 + e, y0 - 0.1 - y, -Math.max(q - r1 * 0.62, y1 - 0.034 - y)); };
    b.mat(M.sand, SAND).tri(); b.sdf((x, y, z) => { if (y > 0.315 && Math.hypot(x - 0.02, z - 0.03) > 0.16) return 0.04; let d = heap(x, y, z, 0.6, 0.095); for (const sx of [-1, 1]) for (const sz of [-1, 1]) d = Math.min(d, tower(x, y, z, sx * G, sz * G, 0.07, 0.29, 0.082, 0.062, 4)); d = Math.min(d, tower(x, y, z, 0.02, 0.03, 0.07, 0.43, 0.118, 0.092, 5)); for (const s of [-1, 1]) { const t = Math.cos(x * 62) > 0 ? 0.022 : 0, u = Math.cos(z * 62) > 0 ? 0.022 : 0; let w = rbox(x, y, z, [0, 0.12, s * G], [G, 0.1 - t / 2, 0.018], 0.004); if (s < 0) w = Math.max(w, -Math.max(Math.hypot(x * 1.25, Math.max(0, y - 0.13)) - 0.048, -0.4)); d = Math.min(d, w + (t ? 0.004 : 0), rbox(x, y, z, [s * G, 0.12, 0], [0.018, 0.1 - u / 2, G], 0.004)); } return smin(d, heap(x, y, z, 0.6, 0.095), 0.012) + rough(x, y, z); }, [-0.62, -0.03, -0.62], [0.62, 0.48, 0.62], 0.0165, { ao: 0.09 });
    flag(b, 0.02, 0.39, 0.03, 0.17, num(p, 'c', 0xb5433a)); shadow(b, 0, 0, 1.0, 1.0, 0.5); b.occCyl(0, 0, 0, 0.42, 0.36);
  } else {
    const W = 0.21, D = 0.115, H = 0.56, y0 = 0.05; b.mat(M.sand, SAND).tri();
    b.sdf((x, y, z) => { let d = rbox(x, y, z, [0, y0 + H / 2, 0], [W, H / 2, D], 0.004); const q = Math.abs(z) > D - 0.016 ? x : Math.abs(x) > W - 0.016 ? z : NaN, Y = y - y0 - 0.075; if (q === q && Y > 0 && Y < H - 0.09) { const u = Math.abs(((q / 0.066 + 100.5) % 1) - 0.5) * 0.066, k = Math.abs(((Y / 0.066) % 1) - 0.5) * 0.066, o = Math.max(Math.abs(z) > D - 0.016 ? D - 0.013 - Math.abs(z) : W - 0.013 - Math.abs(x), u - 0.0215, k - 0.019); d = Math.max(d, -o); } d = Math.max(d, -Math.max(Math.abs(x) - 0.034, y - y0 - 0.055, z + D - 0.016)); d = Math.max(d, -(Math.hypot(x - W - 0.01, y - y0 - H, z + 0.03) - 0.1 - 0.012 * Math.sin(y * 90 + z * 60))); d = Math.min(d, rbox(x, y, z, [-0.09, y0 + H + 0.022, 0.02], [0.05, 0.024, 0.036], 0.003)); return Math.min(smin(d, heap(x, y, z, 0.42, 0.062), 0.012), ell(x, y, z, [W + 0.06, 0.03, -0.05], [0.09, 0.05, 0.08])) + rough(x, y, z) * 0.7; }, [-0.46, -0.03, -0.46], [0.46, 0.68, 0.46], 0.0125, { ao: 0.07 });
    shadow(b, 0, 0, 0.62, 0.5, 0.6); b.occCyl(0, 0, 0, 0.6, 0.24);
  }
});
/** THE SAME, FROM ABOVE: all the rooms around here, as somebody has built them with both hands. m: two bits for every place, a wall towards -z and one towards -x. n: how many places across. The stick is where one stands */
defProp('sandplan', (b, p, r) => {
  const n = num(p, 'n', 20), m = String(p.m ?? ''), C = 1.72 / n, S = n * C, T = C * 0.17, a = r.range(0, 6), w = n + 3, on = new Uint8Array(w * w * 3); /* for every place, one more all around: a wall towards -z, one towards -x, and whether one of them ends at its corner */
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const q = (j * n + i) * 2 + k; if (!((parseInt(m[q >> 2] ?? '0', 16) >> (q & 3)) & 1)) continue; const c = (j + 1) * w + i + 1; on[c * 3 + k] = 1; on[c * 3 + 2] = 1; on[(c + (k ? w : 1)) * 3 + 2] = 1; }
  const wall = (x: number, z: number): number => { const u = x / C + n / 2, v = z / C + n / 2, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > n || j > n) return 9; const c = ((j + 1) * w + i + 1) * 3, f = u - i, g = v - j; let d = 9; if (on[c]) d = g; if (on[c + w * 3]) d = Math.min(d, 1 - g); if (on[c + 1]) d = Math.min(d, f); if (on[c + 4]) d = Math.min(d, 1 - f); if (on[c + 2]) d = Math.min(d, Math.hypot(f, g)); if (on[c + 5]) d = Math.min(d, Math.hypot(1 - f, g)); if (on[c + w * 3 + 2]) d = Math.min(d, Math.hypot(f, 1 - g)); if (on[c + w * 3 + 5]) d = Math.min(d, Math.hypot(1 - f, 1 - g)); return d * C; };
  const out = (x: number, z: number): number => Math.max(Math.abs(x), Math.abs(z)) + 0.012 * Math.sin(x * 9 + a) + 0.012 * Math.sin(z * 8 + a * 2) - S / 2 - 0.09, h = (x: number, z: number, d: number): number => -0.004 + 0.022 * smooth(0, 0.09, -d) + 0.05 * smooth(T + 0.006, T * 0.5, wall(x, z)) * (0.86 + 0.14 * Math.sin(x * 21 + a) * Math.sin(z * 17)) + 0.0016 * Math.sin(x * 130) * Math.sin(z * 118 + a);
  const e = S / 2 + 0.13; soft(b, SAND, out, h, [-e, -e, e, e], Math.min(C / 5, 0.0125), M.sand); const x = (num(p, 'x', n / 2) - n / 2) * C, z = (num(p, 'z', n / 2) - n / 2) * C; flag(b, x, 0.01, z, 0.15, 0xb5433a); b.occBox(0, 0.03, 0, S, 0.07, S, { light: false });
});
/** what a thing made of sand stands in. w, l: how much of it */
defProp('mound', (b, p, r) => { const w = num(p, 'w', 1) / 2, l = num(p, 'l', 1) / 2, H = num(p, 'h', 0.09), a = r.range(0, 6), out = (x: number, z: number): number => { const q = Math.pow(Math.pow(Math.abs(x) / w, 2.6) + Math.pow(Math.abs(z) / l, 2.6), 1 / 2.6) + 0.035 * Math.sin(Math.atan2(z / l, x / w) * 5 + a) + 0.02 * Math.sin(Math.atan2(z / l, x / w) * 11 + a * 2); return (q - 1) * Math.min(w, l); }; soft(b, SAND, out, (x, z, d) => -0.006 + H * smooth(0, 0.3, -d) + 0.004 * Math.sin(x * 23 + a) * Math.sin(z * 19) * smooth(0, 0.1, -d), [-w * 1.08, -l * 1.08, w * 1.08, l * 1.08], Math.max(0.035, Math.max(w, l) / 22), M.sand); });
/** what they do it with */
defProp('bucket', (b, p, r) => {
  const c = num(p, 'c', 0xb5433a), c2 = num(p, 'c2', 0xd8b13e); b.tess = 0.1; shadow(b, 0, 0, 0.2, 0.2, 0.8); b.mat(M.pPlastic, c).lathe(0, 0, [[0.002, 0.004], [0.07, 0.004], [0.074, 0.01], [0.096, 0.158], [0.103, 0.163], [0.104, 0.172], [0.099, 0.174]], 28); b.mat(M.pPlastic, dark(c, 0.8)).surf(28, 1, (u, v) => { const a = u * TAU, q = lerp(0.0815, 0.099, v); return [Math.cos(a) * q, lerp(0.09, 0.173, v), Math.sin(a) * q]; }, { uv: [0.6, 0.1] }); b.mat(M.sand, SAND).surf(20, 3, (u, v) => { const a = u * TAU, q = 0.083 * (0.012 + 0.988 * v); return [Math.cos(a) * q, 0.108 - 0.012 * v * v + 0.004 * Math.sin(a * 3) * v, Math.sin(a) * q]; }, { uv: [0.2, 0.1] });
  b.mat(M.pPlastic, 0xe9e4d4).tube(curve([[-0.102, 0.165, 0], [-0.112, 0.12, -0.05], [-0.07, 0.09, -0.105], [0, 0.082, -0.12], [0.07, 0.09, -0.105], [0.112, 0.12, -0.05], [0.102, 0.165, 0]], 4), 0.0035, 6);
  b.push(0.24, 0.016, 0.02, r.range(10, 70), -4); b.mat(M.pPlastic, c2); b.cyl([0, 0.006, 0.19], [0, 0.006, -0.02], 0.0085, 0.0085, 9).box(0, 0.006, 0.2, 0.075, 0.018, 0.02, { b: 0.007 }); b.surf(8, 8, (u, v) => { const x = (u - 0.5) * 0.095 * (1 - 0.5 * v ** 5), z = -0.01 - v * 0.13; return [x, 0.004 + 0.016 * Math.pow(Math.abs(u - 0.5) * 2, 2) + 0.008 * v * v, z]; }, { two: true, uv: [0.09, 0.13] }); b.pop(); b.occCyl(0, 0, 0, 0.17, 0.1);
});
/** THE SUN. IN THE EVENING IT GOES INTO THE SEA. It hangs on the wall, and its lower half is not there. y 0 is where the sea ends */
defProp('halfsun', (b, p) => {
  const R = num(p, 'r', 0.6), on = num(p, 'on', 1), I = num(p, 'i', 5), arc = (u: number): number => (u - 0.5) * Math.PI; b.tess = 0.3; b.mat(M.pPaint, 0xe9e4d4).surf(36, 1, (u, v) => { const a = arc(u), q = R + 0.022; return [-Math.sin(a) * q, Math.cos(a) * q, -0.085 * v]; }, { uv: [2, 0.09], flip: true }); b.surf(36, 1, (u, v) => { const a = arc(u), q = R - 0.004 + 0.026 * v; return [-Math.sin(a) * q, Math.cos(a) * q, -0.085]; }, { uv: [2, 0.03] });
  if (on) b.emit(X_EMIT, 0xff7d2c, I * 0.46); else b.mat(M.pPlastic, 0xd9b48a); b.surf(36, 5, (u, v) => { const a = arc(u), q = R * (0.012 + 0.988 * v); return [-Math.sin(a) * q, Math.cos(a) * q, -0.066 - 0.012 * (1 - v * v)]; }, { uv: [1, 1] });
  b.mat(M.pPaint, 0xe9e4d4).box(0, -0.014, -0.048, R * 2 + 0.05, 0.028, 0.096, { b: 0.005, skip: 'Z' }); b.mat(M.pMetal, 0x8d8a82); for (const s of [-1, 1]) b.cyl([s * R * 0.86, -0.014, -0.096], [s * R * 0.86, -0.014, -0.1], 0.008, 0.008, 10);
  b.mat(M.pPlastic, 0x1d1d1f).tube(curve([[-R * 0.55, -0.02, -0.03], [-R * 0.55, -0.12, -0.02], [-R * 0.52, -0.6, -0.012], [-R * 0.55, -1.2, -0.012], [-R * 0.5, -1.72, -0.02]], 5), 0.0065, 7); if (on) b.lightRect([0, R * 0.45, -0.1], [-R * 0.62, 0, 0], [0, R * 0.42, 0], [2.4 * I, 1.12 * I, 0.36 * I], 0, 14);
});
