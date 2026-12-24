/**
 * A sun, for people who are not allowed outside. It is half of one. The other half is in the ceiling: that is one large mirror (render/foil.ts).
 */
import { V3 } from '../core/math.ts';
import { CELL } from '../world/sheet.ts';
import { M, X_EMIT, X_FOIL, X_SHADE } from '../world/mats.ts';
import { cap, rbox, smin } from './props_odd.ts';
import { defProp, num } from './registry.ts';

/** how large it is, how far in front of the wall it hangs, and how far the mirror hangs below the ceiling (m) */
export const SUN = { r: 4.2, out: 0.95, foil: 0.06 };
/** Its middle is where the wall meets the ceiling. From the front it is a sun. From behind it is sixty lamps, some scaffolding, and a switch that somebody has brought from home. h: how high the hall is */
defProp('bigsun', (b, p) => {
  const R = num(p, 'r', SUN.r), H = num(p, 'h', 9), z = -SUN.out, at = (a: number, q: number, w: number): V3 => [-Math.sin(a) * q, Math.cos(a) * q, w], arc = (u: number): number => Math.PI * (0.5 + u); b.tess = 1.2; b.push(0, -SUN.foil, 0);
  b.emit(X_EMIT, 0xff9e22, 2.1).surf(40, 5, (u, v) => at(arc(u), R * (0.012 + 0.988 * v), z), { color: (_u, v) => (v > 0.95 ? 0xee8614 : v > 0.75 ? 0xfa941b : 0xff9e22) });
  b.emit(X_EMIT, 0xff9e22, 1.7).surf(40, 5, (u, v) => at(arc(1 - u), R * (0.012 + 0.988 * v), z + 0.03), { color: (_u, v) => (v > 0.95 ? 0xe58a20 : 0xff9e22) });
  b.mat(M.pPaint, 0x2c2723).surf(48, 1, (u, v) => at(arc(u), R + 0.012, z - 0.03 + v * 0.1), { uv: [13, 0.1], two: true }).surf(48, 1, (u, v) => at(arc(u), R - 0.035 + v * 0.047, z - 0.031), { uv: [13, 0.05] });
  // what holds it, and what makes it shine
  b.mat(M.pMetal, 0x8d8f8c); for (const y of [-0.95, -1.95, -2.95]) { const l = Math.sqrt(R * R - y * y) - 0.12; b.cyl([-l, y, z + 0.33], [l, y, z + 0.33], 0.024, 0.024, 8); for (let x = -Math.floor(l / 1.3) * 1.3; x < l; x += 1.3) { b.cyl([x, y, z + 0.05], [x, y, 0], 0.02, 0.02, 7); b.cyl([x, y + 0.04, z + 0.33], [x, Math.min(-0.02, y + 1), z + 0.33], 0.02, 0.02, 7); } }
  for (let j = 0; j < 6; j++) {
    const y = -0.36 - j * 0.66, l = Math.sqrt(Math.max(0, (R - 0.3) ** 2 - y * y)), n = Math.floor(l / 0.7); b.mat(M.pMetal, 0x6f716e).box(0, y, -0.03, l * 2, 0.05, 0.04, { b: 0, skip: 'Z' });
    for (let i = -n; i <= n; i++) { const x = i * 0.7; b.mat(M.pPlastic, 0xd9d6cc).box(x, y, -0.09, 0.1, 0.07, 0.08, { b: 0.004, skip: 'Z' }); b.emit(X_EMIT, 0xffc65a, 15).cyl([x, y, -0.13], [x, y, -0.27], 0.03, 0.036, 8, { cap0: false }); b.mat(M.pMetal, 0xb9b7ad).cyl([x, y, -0.12], [x, y, -0.22], 0.05, 0.12, 10, { cap0: false, cap1: false }); }
  }
  const x0 = R * 0.12, low = -(H - 1.26); for (let i = 0; i < 6; i++) { const x = x0 + (i - 2.5) * 0.024; b.mat(M.pPlastic, i & 1 ? 0xe5e1d6 : 0x24221f).cyl([x, low + 0.06, -0.012], [x, -0.36 - i * 0.66, -0.012], 0.0085, 0.0085, 6, { cap0: false, cap1: false }); }
  b.mat(M.pPlastic, 0xeae6da).box(x0, low, -0.013, 0.165, 0.086, 0.026, { b: 0.004, skip: 'Z' }).box(x0 + 0.04, low, -0.029, 0.034, 0.056, 0.012, { b: 0.003, skip: 'Z' }); b.mat(M.pPlastic, 0xa8241c).box(x0 + 0.04, low + 0.034, -0.0275, 0.006, 0.004, 0.003, { b: 0 }); for (const s of [-1, 1]) b.mat(M.pPlastic, 0x16140f).cyl([x0 - 0.04 + s * 0.0095, low, -0.0262], [x0 - 0.04 + s * 0.0095, low, -0.0268], 0.0026, 0.0026, 8);
  // it has to do for the other half as well: light does not know that there is a mirror
  const k = R / 4.2; for (const [a, c, w] of [[0, 1.3, 4], [1.3, 2.6, 3.6], [2.6, 4.05, 2.3]]) b.lightRect([0, (-(a + c) / 2) * k, z - 0.05], [-w * k, 0, 0], [0, ((c - a) / 2) * k, 0], [23, 9.9, 1.1], 0, 75);
  b.lightRect([0, -1.6 * k, -0.42], [3.3 * k, 0, 0], [0, 1.3 * k, 0], [3.8, 1.7, 0.2], 0, 9); b.occBox(0, -2 * k, z + 0.012, 7.4 * k, 4 * k, 0.03, { solid: false }); b.pop();
});
/** the ceiling: w by l cells of mirror foil, one sheet for each of them. No two of them hang quite straight */
defProp('foil', (b, p) => { const w = (num(p, 'w', 2) * CELL) / 2, l = (num(p, 'l', 3) * CELL) / 2, y = -SUN.foil; b.tess = CELL; b.mat(X_FOIL, 0xffffff).quad([-w, y, -l], [w, y, -l], [w, y, l], [-w, y, l], [0, 0, w * 2, l * 2]); });
/** somebody has rolled up a jacket to put their head on */
defProp('rolled', (b, p, r) => {
  const q = [0, 1, 2, 3].map(() => r.range(0, 6)), s = r.sign(); b.tess = 0.3; b.emit(X_SHADE, 0x000000, 9).quad([-0.34, 0.0025, 0.22], [0.34, 0.0025, 0.22], [0.34, 0.0025, -0.22], [-0.34, 0.0025, -0.22], [0, 0, 1, 1]);
  const f = (x: number, y: number, z: number): number => { const a = Math.atan2(y - 0.066, z), roll = 0.006 * Math.sin(a * 2 + x * 9 + q[0]) + 0.005 * Math.sin(x * 34 + Math.sin(a * 3 + q[1]) * 1.6 + q[2]); let d = rbox(x, y, z, [0, 0.066 - 0.012 * Math.cos(x * 7), 0], [0.19, 0.03, 0.055], 0.036) + roll; d = smin(d, cap(x, y, z, [0.11 * s, 0.035, -0.09], [0.275 * s, 0.024, -0.15], 0.036, 0.026) + roll * 0.6, 0.03); d = smin(d, cap(x, y, z, [-0.17 * s, 0.1, 0.01], [-0.15 * s, 0.045, 0.1], 0.02, 0.024) + roll * 0.5, 0.025); return Math.max(d, 0.002 - y); };
  b.mat(M.pFabric, num(p, 'c', 0x3a4a5c)).tri(); b.sdf(f, [-0.34, -0.03, -0.23], [0.34, 0.17, 0.19], 0.0125, { ao: 0.05 });
});
