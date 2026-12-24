/** What is never part of a place: it is drawn wherever it happens to be. See game/others.ts. */
import { V3 } from '../core/math.ts';
import { M, X_SHADE } from '../world/mats.ts';
import type { MB } from '../build/mb.ts';
import { defProp, num } from './registry.ts';
import { curve } from './props_six.ts';

/** the parts that move by themselves, as the shader knows them */
export const BODY_ = 9, LEG = 1, ARM = 3, HEAD = 5, FLAT = 8, TOOL = 10, /** and that much more: what they wear over it */ OVER = 10;
/** a surface around an upright line: height, half as wide, half as deep, further back */
type Prof = [number, number, number, number][];
const cut = (prof: Prof, y: number): number[] => { let i = 0; while (i < prof.length - 2 && y > prof[i + 1][0]) i++; const p = prof[i], q = prof[i + 1], t = Math.max(0, Math.min(1, (y - p[0]) / (q[0] - p[0]))), f = t * t * (3 - 2 * t); return p.map((a, k) => (k ? a + (q[k] - a) * f : y)); };
export const round = (b: MB, prof: Prof, n: number, m: number): void => {
  const y0 = prof[0][0], y1 = prof[prof.length - 1][0];
  b.surf(n, m, (u, v) => { const [y, w, d, z] = cut(prof, y0 + (y1 - y0) * v), a = -u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.pow(Math.abs(c) ** 2.5 + Math.abs(s) ** 2.5, 0.4); return [c * w * k, y, z + s * d * k] as V3; }, { uv: [1.1, y1 - y0] });
};
/** a hat, from the head up */
export const hat = (b: MB, c: number): void => {
  b.mat(M.pFabric, c).surf(44, 5, (u, v) => { const a = -u * Math.PI * 2, q = 0.092 + 0.066 * v; return [Math.cos(a) * q * 0.96, 0.004 + 0.02 * v * v * Math.abs(Math.cos(a)) - 0.012 * v * Math.abs(Math.sin(a)), Math.sin(a) * q * 1.12]; }, { uv: [0.6, 0.07], two: true, flip: true });
  b.surf(44, 10, (u, v) => { const a = -u * Math.PI * 2, t = Math.min(1, v * 1.55), top = Math.max(0, v - 0.645) / 0.355, q = (0.094 - 0.016 * t * t) * (1 - top), x = Math.cos(a) * q * 0.96, z = Math.sin(a) * q * 1.12, k = Math.max(0, Math.min(1, 1 - Math.abs(x) / 0.055)); return [x, 0.004 + 0.112 * Math.pow(t, 0.85) - 0.022 * top * k * k * (3 - 2 * k), z]; }, { uv: [0.6, 0.14] });
  b.mat(M.pFabric, [16, 8, 0].reduce((o, s) => o | (Math.round(((c >> s) & 255) * 0.45) << s), 0)).surf(44, 1, (u, v) => { const a = -u * Math.PI * 2; return [Math.cos(a) * 0.0925, 0.006 + 0.034 * v, Math.sin(a) * 0.107]; }, { uv: [0.6, 0.04] });
};
/** the way somebody looks who is only known from descriptions: a dark suit, hair, and in front nothing in particular. 1.77 m high, looks towards -z. The shader makes it walk */
defProp('passer', (b, p) => {
  const one = num(p, 'one', -1), dye = (c: number): number => (one < 0 ? c : one), c = dye(num(p, 'c', 0x2b2e39)), skin = dye(num(p, 'skin', 0xc39c78)), hair = dye(num(p, 'hair', 0x2a211b)); b.tess = 0.4; // one: not painted yet
  for (const s of [-1, 1]) {
    b.part = LEG + (s > 0 ? 1 : 0); b.mat(M.pFabric, c); b.push(s * 0.092, 0, 0);
    round(b, [[0.055, 0.062, 0.082, 0.004], [0.3, 0.06, 0.076, 0.004], [0.49, 0.066, 0.076, 0], [0.7, 0.08, 0.09, 0.004], [0.95, 0.088, 0.104, 0.006]], 14, 16); b.pop();
    b.mat(M.pPlastic, dye(0x15130f)); b.push(s * 0.096, 0, 0); b.cyl([0, 0.03, 0.006], [0, 0.13, 0.006], 0.044, 0.044, 10); b.sphere(0, 0.044, -0.05, 0.047, 0.044, 0.135, 12).box(0, 0.012, -0.045, 0.082, 0.024, 0.235, { b: 0.01 }); b.pop();
    b.part = ARM + (s > 0 ? 1 : 0); b.mat(M.pFabric, c); b.sphere(s * 0.177, 1.362, 0.004, 0.06, 0.059, 0.063, 16);
    b.tube(curve([[s * 0.18, 1.358, 0.004], [s * 0.21, 1.26, 0.008], [s * 0.228, 1.13, 0.012], [s * 0.234, 1.0, 0.004], [s * 0.238, 0.875, -0.008]], 5), (t) => 0.057 - t * 0.013, 12);
    b.mat(M.pFabric, dye(0xe6e2d6)).cyl([s * 0.238, 0.885, -0.007], [s * 0.2385, 0.862, -0.009], 0.037, 0.036, 10); b.mat(M.pPlastic, skin).cyl([s * 0.238, 0.87, -0.009], [s * 0.238, 0.815, -0.015], 0.022, 0.0235, 10).sphere(s * 0.238, 0.8, -0.016, 0.025, 0.072, 0.042, 10).sphere(s * 0.22, 0.815, -0.05, 0.013, 0.036, 0.014, 8);
  }
  b.part = BODY_; b.mat(M.pFabric, c);
  const T: Prof = [[0.79, 0.182, 0.132, 0.008], [0.95, 0.174, 0.122, 0.006], [1.1, 0.167, 0.114, 0.002], [1.28, 0.19, 0.126, 0], [1.37, 0.199, 0.114, 0.004], [1.412, 0.188, 0.1, 0.008], [1.442, 0.152, 0.086, 0.012], [1.47, 0.104, 0.07, 0.014], [1.496, 0.069, 0.062, 0.014], [1.51, 0.06, 0.056, 0.013]]; round(b, T, 26, 34);
  b.mat(M.pFabric, dye(0xe6e2d6)).cyl([0, 1.465, 0.014], [0, 1.509, 0.01], 0.067, 0.0615, 18); // the collar
  const V = (x: number, y: number, z: number): V3 => [x, y, z]; // shirt and tie, between the lapels
  const strip = (y0: number, y1: number, w0: number, w1: number, out: number): void => { b.surf(4, 14, (u, v) => { const [y, w, d, z] = cut(T, y0 + (y1 - y0) * v), x = (0.5 - u) * 2 * (w0 + (w1 - w0) * v); return [x, y, z - d * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / w, 2.5)), 0.4) - out]; }, { uv: [0.1, y1 - y0] }); };
  strip(1.17, 1.452, 0.01, 0.062, 0.007); b.mat(M.pFabric, dye(0x8c1b1f)); strip(1.185, 1.448, 0.022, 0.015, 0.012);
  b.part = HEAD; b.mat(M.pPlastic, skin).cyl([0, 1.46, 0.012], [0, 1.61, 0.002], 0.058, 0.06, 18); b.sphere(0, 1.652, -0.008, 0.078, 0.118, 0.096, 24).sphere(0, 1.604, -0.022, 0.064, 0.072, 0.074, 18); for (const s of [-1, 1]) b.sphere(s * 0.079, 1.645, 0.006, 0.011, 0.03, 0.018, 8);
  b.mat(M.pFabric, hair); b.surf(20, 9, (u, v) => { const a = u * Math.PI * 2, back = Math.sin(a), low = back > 0 ? 0.06 - 0.72 * back ** 0.7 : 0.06 + 0.62 * (-back) ** 0.8, e = Math.PI / 2 - v * (Math.PI / 2 - Math.asin(Math.max(-0.75, Math.min(0.9, low)))); return [Math.cos(a) * Math.cos(e) * 0.0845, 1.655 + Math.sin(e) * 0.124, -0.003 + Math.sin(a) * Math.cos(e) * 0.103]; }, { uv: [0.5, 0.25], two: true });
  if (num(p, 'tool', 0)) { // a broom, the way one holds it who has had enough of the people upstairs. Only there while they hold it up, see VS_MAIN
    b.part = TOOL; const z = -0.4; b.mat(M.pWood, 0xb98f5e).cyl([0, 0.95, z], [0, 2.3, z], 0.0125, 0.0125, 12); b.mat(M.pWood, 0x8f2f26).box(0, 0.93, z, 0.29, 0.045, 0.06, { b: 0.008, grain: 'x' }); b.mat(M.pFabric, 0x3a2d20); for (let i = 0; i < 15; i++) for (const q of [-1, 0, 1]) b.box(-0.133 + i * 0.019, 0.868, z + q * 0.019, 0.0165, 0.085, 0.017, { b: 0.002 });
  }
  if (num(p, 'coat', 0)) { // what the stand in the hall wears when nobody else does. Only there on whoever has taken it, and which one it is VS_MAIN knows
    const C: Prof = [[0.41, 0.258, 0.196, 0.014], [0.66, 0.238, 0.176, 0.012], [0.95, 0.198, 0.147, 0.006], [1.1, 0.188, 0.135, 0.002], [1.28, 0.21, 0.147, 0], [1.39, 0.2, 0.127, 0.006], [1.455, 0.134, 0.1, 0.012], [1.505, 0.086, 0.082, 0.014]]; b.part = OVER + BODY_; b.mat(M.pFabric, 0xffffff); round(b, C, 34, 34);
    b.surf(36, 5, (u, v) => { const a = -(0.305 + u * 0.89) * Math.PI * 2, q = 0.086 + 0.02 * v + 0.012 * Math.sin(v * 3); return [Math.cos(a) * q * 1.08, 1.468 + 0.1 * v + 0.012 * Math.sin(a), 0.012 + Math.sin(a) * q]; }, { uv: [0.6, 0.1], two: true }); b.mat(M.pFabric, 0x9c9c9c); round(b, [[0.945, 0.207, 0.156, 0.006], [0.992, 0.2, 0.149, 0.005]], 34, 1); b.surf(3, 22, (u, v) => { const y = 0.42 + 0.98 * v, [, w, d, z] = cut(C, y), x = 0.02 - 0.012 * u; return [x, y, z - d * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / w, 2.5)), 0.4) - 0.004]; }, { uv: [0.02, 1] });
    for (const s of [-1, 1]) { b.part = OVER + ARM + (s > 0 ? 1 : 0); b.mat(M.pFabric, 0xffffff).sphere(s * 0.176, 1.378, 0.003, 0.075, 0.07, 0.077, 14); b.tube([[s * 0.183, 1.388, 0.002], [s * 0.224, 1.27, 0.008], [s * 0.246, 1.13, 0.012], [s * 0.252, 1, 0.004], [s * 0.256, 0.86, -0.009]], (t) => 0.072 - t * 0.014, 14, false); }
    b.part = OVER + HEAD; b.push(0, 1.72, -0.004, 0, -5, 0); hat(b, 0x211e1c); b.pop();
  }
  if (!p.art) { b.part = FLAT; b.emit(X_SHADE, 0x000000, 10).quad(V(-0.42, 0.012, 0.42), V(0.42, 0.012, 0.42), V(0.42, 0.012, -0.42), V(-0.42, 0.012, -0.42), [0, 0, 1, 1]); b.part = 0; }
});
