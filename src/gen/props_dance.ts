/**
 * THE BALLROOM. Somebody has been told that it is a room for balls, that they come in pairs and in evening dress, and that they turn and turn for as long as
 * the band plays. All of that is so. See also named.ts, and game/dance.ts for what they do.
 */
import { hex } from '../core/math.ts';
import type { V3 } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import { F_TRI, MB } from '../build/mb.ts';
import { M, X_EMIT } from '../world/mats.ts';
import { scrawl } from './props_drawn.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { under } from './props_left.ts';
import { rbox, smin } from './props_odd.ts';
import { skin } from './props_third.ts';
import { defProp, num } from './registry.ts';

const PI = Math.PI, clamp01 = (x: number): number => Math.max(0, Math.min(1, x)), ease = (a: number, b: number, x: number): number => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** how large they are (m): those in wool, and those in silk */
export const BALLS = [0.8, 0.73];
/** on a ball of radius R that lies on the floor. x: to the right of whoever stands in front of it (rad), y: up, over the top, and down again on the other side, d: how far above its skin. Back: whoever stands behind it */
const on = (R: number, back = false): ((x: number, y: number, d?: number) => V3) => (x, y, d = 0) => { const q = R + d, c = q * Math.cos(x), s = back ? -1 : 1; return [-s * q * Math.sin(x), R + c * Math.sin(y), -s * c * Math.cos(y)]; };
/** a small round thing. Twelve corners are enough for a pearl */
const G5 = (1 + Math.sqrt(5)) / 2, ICO: V3[] = [[-1, G5, 0], [1, G5, 0], [-1, -G5, 0], [1, -G5, 0], [0, -1, G5], [0, 1, G5], [0, -1, -G5], [0, 1, -G5], [G5, 0, -1], [G5, 0, 1], [-G5, 0, -1], [-G5, 0, 1]], FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
const bead = (b: MB, [x, y, z]: V3, r: number): void => { if (b.dry) return; const k = 1 / Math.hypot(1, G5), l = ICO.map((p) => b.v(x + p[0] * k * r, y + p[1] * k * r, z + p[2] * k * r, p[0] * k, p[1] * k, p[2] * k, 0.5, 0.5)); for (const [i, j, q] of FACES) b.t(l[i], l[j], l[q]); };
/** a piece of glass that hangs from something. r: how wide, up and down: how far it goes up and down from its middle. Every side of it has caught something else */
const glint = (b: MB, r: RNG, [x, y, z]: V3, w: number, up: number, down: number, k = 1): void => {
  if (b.dry) return; const a0 = r.range(0, PI), c = [0, 1, 2, 3].map((i): V3 => [x + Math.cos(a0 + (i * PI) / 2) * w, y, z + Math.sin(a0 + (i * PI) / 2) * w]);
  for (const [e, s] of [[up, 1], [-down, -1]] as const) for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) & 3], t: V3 = [x, y + e, z], l = s > 0 ? [q, p, t] : [p, q, t], u = [0, 1, 2].map((j) => l[1][j] - l[0][j]), v = [0, 1, 2].map((j) => l[2][j] - l[0][j]), n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], f = Math.hypot(...n) || 1; b.emit(X_EMIT, r.pick([0xffe9c4, 0xfff4e0, 0xf3e6d2, 0xffdca6, 0xe9f0ff]), k * r.pick([0.25, 0.4, 0.6, 0.9, 1.5, 3.2])); const m = l.map((o) => b.v(o[0], o[1], o[2], n[0] / f, n[1] / f, n[2] / f, 0.5, 0.5)); b.t(m[0], m[1], m[2]); }
};
/** what they are under all that: leather, sewn together, and laced up at the top. t: how much of it one can see, down from the top (rad) */
function leather(b: MB, R: number, r: number, t: number, lace: boolean, k = 1): void {
  const at = (a: number, e: number, d = 0): V3 => [Math.cos(a) * Math.sin(e) * (r + d), R + Math.cos(e) * (r + d), Math.sin(a) * Math.sin(e) * (r + d)]; b.mat(M.pHide, 0xb98a5e).surf(lace ? 22 : 14, lace ? 7 : 3, (u, v) => at(u * 2 * PI, Math.max(0.01, v) * t), { uv: (u, v) => [Math.cos(u * 2 * PI) * v * t * r, Math.sin(u * 2 * PI) * v * t * r] });
  b.mat(M.pFabric, 0x4a2f1c); for (const a of [0, PI / 2]) { const n = lace ? (k < 1 ? 8 : 12) : 4, l: V3[] = []; for (let i = 0; i <= n; i++) { const e = (i / n) * 2 - 1; l.push(at(e < 0 ? a + PI : a, Math.abs(e) * t, 0.0005)); } b.tube(l, 0.0042, k < 1 ? 3 : 4, false); }
  if (!lace) return; b.mat(M.pFabric, 0x2a1a10).surf(2, 6, (u, v) => { const e = (v - 0.5) * 0.3, w = 0.011 * Math.sqrt(1 - Math.pow(2 * v - 1, 2) * 0.96); return [(0.5 - u) * 2 * w, R + Math.cos(e) * (r + 0.003), Math.sin(e) * (r + 0.003)]; }, { uv: [0.02, 0.2], two: true });
  b.mat(M.pFabric, 0xe6dcc4); for (let i = 0; i < 6; i++) { const e = (i - 2.5) * 0.046, z = Math.sin(e) * r, y = R + Math.cos(e) * (r + 0.006); b.push(0, y, z, 0, (-e * 180) / PI, 0); b.box(0, 0, 0, 0.052, 0.007, 0.011, { b: 0 }); b.pop(); }
}
/** a bow. s: how much larger than one that is worn at the neck */
const bow = (b: MB, s: number, k = 1): void => { b.sdf((x, y, z) => { const X = Math.abs(x) / s, Y = y / s, Z = z / s, k = clamp01(X / 0.17), hh = 0.02 + 0.055 * ease(0.05, 0.95, k), th = 0.009 + 0.016 * Math.sin(k * PI * 0.9), d = Math.max(X - 0.168 - 0.012 * Math.cos(Y * 24), (Math.abs(Y) - hh) * 0.85, (Math.abs(Z) - th - 0.004 * Math.cos(Y * 70) * (1 - k)) * 0.9); return smin(d, rbox(X, Y, Z, [0, 0, 0], [0.024, 0.029, 0.026], 0.012), 0.012) * s; }, [-0.2 * s, -0.1 * s, -0.045 * s], [0.2 * s, 0.1 * s, 0.045 * s], (0.0125 * s) / Math.sqrt(k), { ao: 0.02 }); };

/** wool, a shirt, and a bow tie. What is inside the collar is a ball. k: how closely one is going to look, 1 or less */
function gentleman(b: MB, R: number, k = 1): void {
  const q = (n: number): number => Math.max(3, Math.round(n * k));
  const f = on(R), h = on(R, true), T = 1.28, wool = 0x34343a, silk = 0x1d1d21, white = 0xf4f1e8, neck = R * Math.cos(T), top = R + R * Math.sin(T);
  b.mat(M.pFabric, wool).surf(q(36), q(18), (u, v) => { const a = -u * 2 * PI, e = -PI / 2 + 0.01 + v * (PI / 2 - 0.01 + T); return [Math.cos(a) * Math.cos(e) * R, R + R * Math.sin(e), Math.sin(a) * Math.cos(e) * R]; }, { uv: [6, 3] }); leather(b, R, R - 0.004, PI / 2 - T + 0.04, false, k);
  // the shirt, and what is folded back on both sides of it
  const LO = -0.12, w = (y: number): number => 0.31 * Math.pow(clamp01((y - LO) / (T - LO)), 0.8), o = (y: number): number => (y < 0.64 ? w(y) + 0.012 + 0.2 * Math.pow(clamp01((y - LO) / 0.76), 0.9) : y < 0.69 ? w(y) + 0.075 : w(y) + 0.135 - 0.09 * clamp01((y - 0.69) / 0.6));
  b.mat(M.pFabric, white); skin(b, (x, y) => Math.max(Math.abs(x) - w(y) - 0.012, LO - y, y - T), (x, y) => f(x, y, 0.004), [-0.36, LO - 0.02, 0.36, T + 0.01], q(14), q(20), { uv: [2, 2] });
  b.mat(M.pPlastic, silk); skin(b, (x, y) => Math.max(w(y) - Math.abs(x), Math.abs(x) - o(y), LO - y, y - T), (x, y) => f(x, y, 0.011), [-0.46, LO - 0.02, 0.46, T + 0.01], q(30), q(38), { rim: (x, y) => f(x, y, -0.002) });
  b.mat(M.pPlastic, 0x141417); for (const y of [0.3, 0.62, 0.94]) bead(b, f(0, y, 0.006), 0.017); b.mat(M.pPlastic, silk); bead(b, f(0.02, LO - 0.05, 0.004), 0.024);
  // the collar, its two corners, and the tie
  b.mat(M.pFabric, white).surf(q(24), 1, (u, v) => { const a = -PI / 2 - 0.2 - u * (2 * PI - 0.4), q = neck * (1.0 + 0.03 * (1 - v)); return [Math.cos(a) * q, top - 0.012 + v * 0.1, Math.sin(a) * q]; }, { uv: [3, 0.2], two: true });
  for (const s of [-1, 1]) { const a = (t: number): V3 => { const g = -PI / 2 + s * (0.2 + t); return [Math.cos(g) * neck, top + 0.088, Math.sin(g) * neck]; }, A = a(0), B = a(0.42), C: V3 = [(A[0] + B[0]) / 2 + s * 0.012, top + 0.022, (A[2] + B[2]) / 2 - 0.05]; b.surf(3, 3, (u, v) => { const k = 1 - v; return [0, 1, 2].map((i) => A[i] * k * (1 - u) + B[i] * k * u + C[i] * v) as V3; }, { uv: [0.1, 0.1], two: true }); }
  b.push(0, top + 0.03, -neck - 0.03, 0, 12); b.mat(M.pPlastic, silk); bow(b, 1, k); b.pop();
  // a handkerchief, over the heart
  b.mat(M.pFabric, white); skin(b, (x, y) => Math.max(y - 0.47 - 0.055 * (1 - Math.abs(((x - 0.45) / 0.075) % 1) * 2 + (x > 0.525 ? 1 : 0) * 0.3), 0.43 - y - 0.16 * (x - 0.52), Math.abs(x - 0.52) - 0.072), (x, y) => f(x, y, 0.009), [0.44, 0.38, 0.6, 0.6], 12, 12, { rim: (x, y) => f(x, y, -0.001) }); b.mat(M.pFabric, 0x222226); skin(b, (x, y) => Math.max(Math.abs(y - 0.425 + 0.16 * (x - 0.52)) - 0.014, Math.abs(x - 0.52) - 0.092), (x, y) => f(x, y, 0.012), [0.41, 0.37, 0.63, 0.48], 7, 6, { rim: (x, y) => f(x, y, -0.001) });
  // and from behind
  b.mat(M.pFabric, 0x2e2e34); for (const s of [-1, 1]) skin(b, (x, y) => Math.max(0.012 - s * x, s * x - 0.36 + 0.13 * clamp01(-y / 1.1), y + 0.02, -0.92 - y), (x, y) => h(x, y, 0.007 + 0.004 * clamp01(-y)), [s > 0 ? 0 : -0.38, -1.15, s > 0 ? 0.38 : 0, 0.02], 5, q(11), { rim: (x, y) => h(x, y, -0.002), uv: [2, 2] });
  b.mat(M.pPlastic, silk); for (const s of [-1, 1]) bead(b, h(s * 0.16, 0.03, 0.004), 0.022); b.mat(M.pFabric, 0x212125).tube([0, 0.2, 0.4, 0.6, 0.8, 1, 1.2].map((y) => h(0, y, 0.0002)), 0.003, 4, false);
}
/** silk, gathered at the waist, a sash, and a string of pearls. Above that they have nothing on */
function lady(b: MB, R: number, c: number, c2: number, r: RNG, k = 1): void {
  const f = on(R), h = on(R, true), N = 26, ph = r.range(0, 6), hem = (a: number): number => 0.5 + 0.2 * (0.5 - 0.5 * Math.sin(a)) - 0.1 * Math.exp(-Math.pow((((a + PI / 2 + 3 * PI) % (2 * PI)) - PI) / 0.26, 2)), fold = (a: number, e: number): number => (e < 0 ? 0.026 * Math.exp(-Math.pow((e + 0.02) / 0.95, 2)) : 0.012 * Math.exp(-Math.pow((e - 0.05) / 0.45, 2))) * (Math.cos(N * a + ph) + 0.4 * Math.cos(9 * a + ph * 2)) * (1 - 0.8 * Math.exp(-Math.pow(e / 0.075, 2)));
  b.mat(M.pPaint, c).surf(N * (k < 1 ? 2 : 3), k < 1 ? 9 : 12, (u, v) => { const a = -u * 2 * PI, e = -PI / 2 + 0.01 + v * (PI / 2 - 0.01 + hem(a)), q = R * (1 + fold(a, e)); return [Math.cos(a) * Math.cos(e) * q, R + Math.sin(e) * q, Math.sin(a) * Math.cos(e) * q]; }, { uv: [6, 3] }); const E: V3[] = []; for (let i = 0; i <= 44; i++) { const a = -(i / 44) * 2 * PI, e = hem(a); E.push([Math.cos(a) * Math.cos(e) * R * 1.001, R + Math.sin(e) * R * 1.001, Math.sin(a) * Math.cos(e) * R * 1.001]); } b.tube(E, 0.012, k < 1 ? 4 : 5, false);
  leather(b, R, R * 0.987, PI / 2 - 0.42, true, k);
  // the sash, and its bow
  b.mat(M.pPaint, c2).surf(k < 1 ? 26 : 40, 2, (u, v) => { const a = -u * 2 * PI, e = -0.055 + v * 0.12, q = R * (1.02 + 0.01 * Math.sin(v * PI)); return [Math.cos(a) * Math.cos(e) * q, R + Math.sin(e) * q, Math.sin(a) * Math.cos(e) * q]; }, { uv: [4, 0.1] });
  { const at = h(0, 0.03, 0.05); b.push(at[0], at[1], at[2], 180, -2); bow(b, 1.7, k); b.pop(); for (const s of [-1, 1]) skin(b, (x, y) => Math.max(Math.abs(x - s * (0.07 - 0.12 * y)) - 0.05 - 0.03 * clamp01(-y), y, -0.86 - y - 0.06 * Math.abs(((x - s * (0.07 - 0.12 * y)) / 0.07))), (x, y) => h(x, y, 0.03 + 0.006 * Math.cos(x * 60 + y * 7)), [s > 0 ? 0 : -0.3, -0.9, s > 0 ? 0.3 : 0, 0.02], 7, k < 1 ? 8 : 13, { two: true }); }
  // pearls. They lie a little lower in front
  b.mat(M.pPlastic, 0xf3ece0); const n = 54, t = 0.52, q = R * 0.987 + 0.019, g = 0.2; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, x = Math.cos(a) * Math.sin(t), y = Math.cos(t), z = Math.sin(a) * Math.sin(t); bead(b, [x * q, R + (y * Math.cos(g) + z * Math.sin(g)) * q, (z * Math.cos(g) - y * Math.sin(g)) * q], 0.0205); }
  void f;
}
/** DANCER. One of those who have come. g 0: wool and a bow tie, 1: silk; c, c2: of which colour. All of it is one loose part, and its shadow stays on the floor. q: 1, or less if one only sees it from afar */
defProp('dancer', (b, p, r) => {
  const g = num(p, 'g', 0), R = BALLS[g ? 1 : 0]; b.tess = 0.14; if (b.dry) return; if (g) lady(b, R, num(p, 'c', 0x9c3a44), num(p, 'c2', 0x5e1f2a), r, num(p, 'q', 1)); else gentleman(b, R, num(p, 'q', 1)); b.loose(0, 0); const n = b.verts; under(b, R * 2.1, 10); b.push(0, 0.002, 0); under(b, R * 0.9, 13); b.pop(); b.lies(n);
});

/** LUSTRE. Hangs from the ceiling. w: how far its arms reach, n: how many it has, d: how long its chain is, i: how bright */
defProp('lustre', (b, p, r) => {
  const w = num(p, 'w', 0.95), n = num(p, 'n', 12), d = num(p, 'd', 0.9), on1 = num(p, 'on', 1), I = num(p, 'i', 20) * on1, k = hex(LIGHT_COLORS[num(p, 'lc', 3)]), Y = -d, brass = 0xc79a4a; b.tess = 0.3;
  b.mat(M.pMetal, brass).lathe(0, 0, [[0.004, -0.09], [0.03, -0.075], [0.085, -0.03], [0.1, -0.004], [0.1, 0]], 18); for (let i = 0; i < d / 0.055 - 1; i++) { b.push(0, -0.09 - i * 0.055, 0, (i & 1) * 90); b.tube([[-0.011, -0.01, 0], [-0.013, -0.03, 0], [0, -0.046, 0], [0.013, -0.03, 0], [0.011, -0.01, 0], [0, 0.004, 0], [-0.011, -0.01, 0]], 0.0035, 4, false); b.pop(); }
  b.lathe(0, 0, [[0.004, Y - 1.36], [0.022, Y - 1.34], [0.03, Y - 1.31], [0.016, Y - 1.27], [0.05, Y - 1.22], [0.095, Y - 1.15], [0.1, Y - 1.11], [0.045, Y - 1.03], [0.03, Y - 0.97], [0.07, Y - 0.92], [0.082, Y - 0.87], [0.05, Y - 0.8], [0.024, Y - 0.72], [0.02, Y - 0.5], [0.05, Y - 0.42], [0.056, Y - 0.38], [0.024, Y - 0.32], [0.018, Y - 0.2], [0.075, Y - 0.12], [0.08, Y - 0.1], [0.03, Y - 0.06], [0.012, Y - 0.02], [0.004, Y]], 14);
  const arm = (a: number, r0: number, y0: number, r1: number, y1: number, dip: number): void => {
    const c = Math.cos(a), s = Math.sin(a), l: V3[] = []; for (let i = 0; i <= 9; i++) { const t = i / 9, q = 1 - t, R = q * q * q * r0 + 3 * q * q * t * (r0 + 0.32 * (r1 - r0)) + 3 * q * t * t * (r1 * 1.02) + t * t * t * r1, y = q * q * q * y0 + 3 * q * q * t * (y0 - dip) + 3 * q * t * t * (y1 - dip * 0.9) + t * t * t * y1; l.push([c * R, Y + y, s * R]); }
    b.mat(M.pMetal, brass).tube(l, (t) => 0.0125 - 0.003 * t, 6, false); const x = c * r1, z = s * r1; b.lathe(x, z, [[0.004, Y + y1 - 0.02], [0.018, Y + y1 - 0.012], [0.056, Y + y1 + 0.012], [0.06, Y + y1 + 0.02], [0.02, Y + y1 + 0.018], [0.0145, Y + y1 + 0.022]], 10); b.mat(M.pPlastic, 0xf0e8d2).lathe(x, z, [[0.0145, Y + y1 + 0.02], [0.0145, Y + y1 + 0.13], [0.004, Y + y1 + 0.134]], 8);
    if (on1) b.emit(X_EMIT, 0xffdfae, 13); else b.mat(M.pPlastic, 0xc9c4b4); b.lathe(x, z, [[0.004, Y + y1 + 0.132], [0.0135, Y + y1 + 0.152], [0.0115, Y + y1 + 0.178], [0.0045, Y + y1 + 0.205], [0.0006, Y + y1 + 0.222]], 8);
    glint(b, r, [x, Y + y1 - 0.075, z], 0.016, 0.03, 0.05, on1 ? 1 : 0.25); 
  };
  const m = Math.round(n / 2), K = on1 ? 1 : 0.25; for (let i = 0; i < n; i++) arm((i / n) * 2 * PI, 0.075, -0.9, w, -0.86, 0.26); for (let i = 0; i < m; i++) arm(((i + 0.5) / m) * 2 * PI, 0.05, -0.4, w * 0.56, -0.36, 0.2);
  // strings of glass from the top to every arm, and some that hang down on their own
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI; for (let j = 1; j < 10; j++) { const t = j / 10, R = 0.078 + (w - 0.078) * t, y = -0.12 - 0.74 * t - 0.2 * Math.sin(t * PI); glint(b, r, [Math.cos(a) * R, Y + y, Math.sin(a) * R], 0.0125, 0.017, 0.017, K); } } for (let i = 0; i < 10; i++) { const a = ((i + 0.3) / 10) * 2 * PI; glint(b, r, [Math.cos(a) * 0.098, Y - 1.19, Math.sin(a) * 0.098], 0.013, 0.02, 0.05, K); } glint(b, r, [0, Y - 1.4, 0], 0.035, 0.04, 0.07, K);
  if (on1) { b.lightSphere([0, Y - 0.78, 0], w * 0.44, [k[0] * I, k[1] * I, k[2] * I], num(p, 'fl', 0), num(p, 'r', 15)); b.up(); }
});

/** RUBBERBAND. One of the band. It sits: where it stands is the seat of a chair. k: which one of them it is, see waltz.ts. snap 1: it has been pulled once too often. s: how tall, c: its colour, w: how wide it is when nothing pulls at it. What moves for a while after it has played is loose part 0 */
defProp('rubberband', (b, p, r) => {
  const s = num(p, 's', 0.92), w = num(p, 'w', 0.17), c = num(p, 'c', 0xc79a62), t = 0.014, d = 0.044, q = r.range(0, 6), N = 52; b.tess = 0.2; if (b.dry) return;
  if (p.snap) { // it has snapped. What is left of it lies on the chair, and one end hangs down
    const P: V3[] = []; const L = s * 2.1; for (let i = 0; i <= 40; i++) { const u = i / 40, x = 0.11 * Math.sin(u * 5 + q) * (1 - 0.4 * u), over = Math.max(0, u - 0.52) / 0.48; P.push(over > 0 ? [x, 0.02 - 0.012 * over - (L * 0.24) * over * over, -0.2 - 0.05 * Math.sin(Math.min(1, over * 1.6) * PI * 0.5)] : [x + 0.03 * Math.sin(u * 17), 0.018 + 0.03 * Math.abs(Math.sin(u * 9 + q)), 0.17 - 0.37 * (u / 0.52)]); }
    b.mat(M.pPlastic, c).surf(40, 1, (u, v) => { const j = Math.min(39, Math.floor(u * 40)), f = u * 40 - j, A = P[j], B = P[j + 1], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], m = Math.hypot(dx, dy, dz) || 1, n: V3 = Math.abs(dy) > Math.abs(dz) ? [1, 0, 0] : [dz / m, 0, -dx / m], o = (v - 0.5) * d * 1.7 * (n[0] < 0 ? -1 : 1); return [A[0] + dx * f + n[0] * o, A[1] + dy * f, A[2] + dz * f + n[2] * o]; }, { uv: [L, 0.07], two: true }); return;
  }
  const mid = (u: number): [number, number, number] => { const a = -u * 2 * PI, y = 0.5 + 0.5 * Math.sin(a); const o = Math.cos(a); return [Math.sign(o) * Math.pow(Math.abs(o), 0.8) * w * (0.92 - 0.3 * Math.exp(-Math.pow((y - 0.62) / 0.2, 2)) + 0.12 * Math.sin(y * 5 + q * (o > 0 ? 1 : 2.3))) + 0.02 * Math.sin(y * 4 + q), Math.max(0, y * s), 0.0 + 0.2 * y - 0.2 * Math.pow(y, 5) + 0.02 * Math.sin(a * 2 + q)]; }, dir = (u: number): [number, number] => { const a = mid(u + 1e-3), e = mid(u - 1e-3), x = a[0] - e[0], y = a[1] - e[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; };
  b.mat(M.pPlastic, c); const at = (u: number, o: number, z: number): V3 => { const m = mid(u), n = dir(u), tw = 0.9 * Math.sin(u * 2 * PI + q) + 0.3 * Math.sin(u * 4 * PI + q), X = o * Math.cos(tw) - z * Math.sin(tw), Z = o * Math.sin(tw) + z * Math.cos(tw); return [m[0] + n[0] * X, m[1] + n[1] * X + t, m[2] + Z]; };
  for (const [o0, z0, o1, z1] of [[t, d, t, -d], [t, -d, -t, -d], [-t, -d, -t, d], [-t, d, t, d]]) b.surf(N, 1, (u, v) => at(u, o0 + (o1 - o0) * v, z0 + (z1 - z0) * v), { uv: [s * 2.4, 0.06], two: false }); b.loose(0, 0);
});
/** NOTESTAND. In front of somebody who plays. t: what it says on the notes, 'LOUDER|SMILE|…' */
defProp('notestand', (b, p, r) => {
  const h = num(p, 'h', 0.86), t = String(p.t ?? 'LA LA LA|LOUDER'), iron = 0x3a3c40; b.tess = 0.2; b.mat(M.pPaint, iron); for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI + 0.5; b.tube([[0, 0.26, 0], [Math.cos(a) * 0.1, 0.12, Math.sin(a) * 0.1], [Math.cos(a) * 0.26, 0.012, Math.sin(a) * 0.26]], 0.009, 6); } b.cyl([0, 0.1, 0], [0, h - 0.04, 0], 0.012, 0.0095, 8);
  b.push(0, h, 0, 0, 22); b.box(0, 0.13, 0, 0.5, 0.31, 0.007, { b: 0.0015 }); b.box(0, -0.022, -0.03, 0.5, 0.007, 0.062, { b: 0.0015 }); b.box(0, -0.012, -0.06, 0.5, 0.022, 0.005, { b: 0.0015 }); const l = t.split('|'), yellow = [0xf2d95c, 0xf0d24a, 0xf5e27a];
  l.forEach((q, i) => { const x = (0.5 - (i + 0.5) / l.length) * 0.44 + r.range(-0.012, 0.012), y = 0.12 + r.range(-0.03, 0.045), s = Math.min(0.15, 0.42 / l.length); b.push(x, y, -0.0055 - i * 0.0006, 0, 0, r.range(-7, 7)); b.mat(M.pPaint, yellow[i % 3]).surf(3, 4, (u, v) => [(0.5 - u) * s, (v - 0.5) * s, -0.012 * Math.pow(1 - v, 2)], { uv: [s, s], two: true }); const rows = q.split('/'), hh = Math.min(0.022, (s * 0.84) / Math.max(3, ...rows.map((e) => e.length * 0.62))); rows.forEach((e, j) => scrawl(b, r, e, [0, ((rows.length - 1) / 2 - j) * hh * 1.7 + 0.008, -0.0062], [-1, 0, 0], [0, 1, 0], hh, 0x22264a)); b.pop(); });
  b.pop(); b.occCyl(0, 0, 0, h + 0.2, 0.2, { light: false }); b.occBox(0, h + 0.12, 0.03, 0.48, 0.28, 0.05, { solid: false });
});

/** LIMP. One of them afterwards. There is hardly any air left in it. The same as for a dancer */
defProp('limp', (b, p, r) => {
  const g = num(p, 'g', 0), R = BALLS[g ? 1 : 0], q = new MB(); b.tess = 0.14; if (b.dry) return; q.tess = 0.14; if (g) lady(q, R, num(p, 'c', 0x9c3a44), num(p, 'c2', 0x5e1f2a), r, 0.6); else gentleman(q, R, 0.6);
  const f = [0, 1, 2, 3, 4, 5].map(() => r.range(0, 2 * PI)), bx = Math.cos(f[4]) * 0.42, bz = Math.sin(f[4]) * 0.42, wide = (a: number): number => R * 1.2 * (1 + 0.075 * Math.sin(3 * a + f[2]) + 0.045 * Math.sin(7 * a + f[3])), top = (t: number, a: number, x: number, z: number): number => 0.034 + 0.105 * Math.pow(Math.sin(PI * Math.min(0.94, t * 1.3)), 0.8) * (1 + 0.32 * Math.sin(2 * a + f[0]) + 0.22 * Math.sin(5 * a + f[1])) + 0.13 * Math.exp(-(Math.pow(x - bx, 2) + Math.pow(z - bz, 2)) / 0.07) * Math.min(1, t * 4) + 0.016 * Math.sin(11 * a + 5 * t + f[5]) * (1 - t) * Math.min(1, t * 5);
  const n = q.verts, at = new Float32Array(n * 3), nn = new Float32Array(n * 3); for (let i = 0; i < n; i++) {
    const x = q.p[i * 3], y = q.p[i * 3 + 1] - R, z = q.p[i * 3 + 2], l = Math.hypot(x, y, z) || 1, e = Math.asin(y / l) / (PI / 2), a = Math.atan2(z, x), d = l - R < -0.002 ? -0.024 : l - R, t = Math.abs(e), w = wide(a) * (1 - Math.pow(t, 1.06)), X = Math.cos(a) * w, Z = Math.sin(a) * w, side = 0.4 * Math.exp(-t / 0.08);
    at.set([X + Math.cos(a) * d * side, Math.max(0.002, e >= 0 ? top(t, a, X, Z) + d * (d > 0.05 ? 0.45 : 1) * (1 - side) : 0.034 * Math.max(0, 1 - t * 7) + 0.003 - Math.min(0, d) * 0.2), Z + Math.sin(a) * d * side], i * 3);
  }
  for (let i = 0; i < q.idx.length; i += 3) { const [A, B, C] = [q.idx[i] * 3, q.idx[i + 1] * 3, q.idx[i + 2] * 3], u = [0, 1, 2].map((k) => at[B + k] - at[A + k]), v = [0, 1, 2].map((k) => at[C + k] - at[A + k]), o = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const j of [A, B, C]) for (let k = 0; k < 3; k++) nn[j + k] += o[k]; }
  const v: number[] = []; for (let i = 0; i < n; i++) { b.mat(q.m[i * 4], (q.c[i * 4] << 16) | (q.c[i * 4 + 1] << 8) | q.c[i * 4 + 2]); if (q.m[i * 4 + 2] & F_TRI) b.tri(); const a = i * 3; v.push(b.v(at[a], at[a + 1], at[a + 2], nn[a], nn[a + 1], nn[a + 2] || 1e-9, q.uv[i * 2], q.uv[i * 2 + 1])); } for (let i = 0; i < q.idx.length; i += 3) b.t(v[q.idx[i]], v[q.idx[i + 1]], v[q.idx[i + 2]]); under(b, R * 1.55, 8);
});
/** CONFETTI. What somebody will have to sweep up. w, l: how far it lies, n: how much of it, s: how many streamers */
defProp('confetti', (b, p, r) => {
  const w = num(p, 'w', 6), l = num(p, 'l', 6), n = num(p, 'n', 260), C = [0xc8413a, 0xe0b23c, 0x3f7fa8, 0x4f9a5e, 0xe8e2d2, 0xb86a9a]; b.tess = 9; if (b.dry) return; for (let i = 0; i < n; i++) { const x = r.gauss() * w * 0.27, z = r.gauss() * l * 0.27, a = r.range(0, PI), s = r.range(0.008, 0.014), t = s * r.range(0.6, 1), y = 0.0026 + r.next() * 0.0014, c = Math.cos(a), d = Math.sin(a), at = (u: number, v: number): V3 => [x + u * c - v * d, y + (u > 0 ? r.next() * 0.003 : 0), z + u * d + v * c]; b.mat(M.pPlastic, r.pick(C)).quad(at(-s, t), at(s, t), at(s, -t), at(-s, -t), undefined, 9); }
  for (let i = 0; i < num(p, 's', 5); i++) { let x = r.gauss() * w * 0.25, z = r.gauss() * l * 0.25, a = r.range(0, 6.28); const P: [number, number][] = []; let k = r.range(-1, 1) * 5; for (let j = 0; j < 46; j++) { P.push([x, z]); if (r.chance(0.1)) k = r.range(-1, 1) * 9; a += k * 0.05; x += Math.cos(a) * 0.05; z += Math.sin(a) * 0.05; } const q = r.range(0, 6); b.mat(M.pPlastic, r.pick(C)).surf(45, 1, (u, v) => { const j = Math.min(44, Math.floor(u * 45)), f = u * 45 - j, A = P[j], B = P[j + 1] ?? A, dx = B[0] - A[0], dz = B[1] - A[1], m = Math.hypot(dx, dz) || 1, o = (v - 0.5) * 0.014, up = 0.006 + 0.011 * Math.max(0, Math.sin(u * 23 + q)); return [A[0] + dx * f - (dz / m) * o, up + (v - 0.5) * 0.004 * Math.sin(u * 31 + q), A[1] + dz * f + (dx / m) * o]; }, { uv: [2, 0.02], two: true }); }
});
