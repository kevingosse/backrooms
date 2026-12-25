/**
 * FANS. They stand in front of the stage, close together, and all look at one person. What was said about them is in told.ts, and what they do in game/fans.ts.
 */
import type { V3 } from '../core/math.ts';
import { M, X_SHADE } from '../world/mats.ts';
import { curve } from './props_six.ts';
import { defProp, num } from './registry.ts';

const TAU = Math.PI * 2;

/** one of them, on its stand. h: how high the middle of its face is (m), s: how large that is, c: its colour, ph: where in its turn it is at time 0 (0..1), sw: how far it turns to each side (deg). The head is loose part 0, about the upright line in the middle */
defProp('fanstand', (b, p, r) => {
  const h = num(p, 'h', 1.24), s = num(p, 's', 1), c = num(p, 'c', 0xe9e6da), metal = num(p, 'm', 0xc9cdcf), R = 0.205 * s, foot = 0.19 * (0.8 + 0.2 * s); b.tess = 0.4;
  b.mat(M.pPlastic, c).lathe(0, 0, [[foot * 0.98, 0], [foot, 0.012], [foot * 0.93, 0.03], [foot * 0.4, 0.046], [0.03, 0.062], [0.024, 0.09], [0.0225, h * 0.5], [0.026, h * 0.5 + 0.004], [0.026, h * 0.5 + 0.045], [0.0135, h * 0.5 + 0.052]], 26); b.mat(M.pMetal, metal).cyl([0, h * 0.5 + 0.04, 0], [0, h - 0.17, 0], 0.0125, 0.0125, 12);
  b.mat(M.pPlastic, c).box(0, h - 0.145, 0.004, 0.066, 0.1, 0.062, { b: 0.008 }); for (let i = 0; i < 4; i++) { b.mat(M.pPlastic, i === 2 ? 0x2f5a8a : 0xf2f0e8).box(-0.021 + i * 0.014, h - 0.128, -0.029 + (i === 2 ? 0.003 : 0), 0.0105, 0.018, 0.008, { b: 0.002 }); }
  const a0 = r.range(0, TAU), lead = [[Math.cos(a0) * foot * 0.94, 0.012, Math.sin(a0) * foot * 0.94], [Math.cos(a0) * foot * 1.3, 0.004, Math.sin(a0) * foot * 1.3], [Math.cos(a0 + 0.5) * foot * 1.9, 0.004, Math.sin(a0 + 0.5) * foot * 1.9], [Math.cos(a0 + 0.35) * foot * 2.5, 0.004, Math.sin(a0 + 0.35) * foot * 2.5]] as V3[]; b.mat(M.pPlastic, 0x24221f).tube(curve(lead, 5), 0.0036, 5);
  const from = b.verts, tilt = num(p, 'n', 3); b.mat(M.pPlastic, c).cyl([0, h - 0.098, 0.004], [0, h - 0.055, 0.004], 0.026, 0.021, 16); b.push(0, h, 0, 0, tilt); // from here on it is the head
  b.mat(M.pPlastic, c).push(0, 0, 0, 0, 90).lathe(0, 0, [[0.0005, -0.022], [0.03, -0.022], [0.052, -0.012], [0.058, 0.012], [0.058, 0.08], [0.052, 0.125], [0.034, 0.153], [0.0005, 0.16]], 22).pop(); b.mat(M.pPlastic, 0x24221f).cyl([0, 0.055, 0.09], [0, 0.085, 0.09], 0.006, 0.0085, 10, { cap1: true }); for (let i = 0; i < 5; i++) b.box(0, 0.0, 0.158 - i * 0.0001, 0.05 - i * 0.004, 0.003, 0.012, { b: 0 });
  // what turns too fast to be seen, and the hub that it turns about
  const zc = -0.075; b.emit(X_SHADE, 0xdfe9ec, 5.2); b.surf(34, 2, (u, v) => { const a = u * TAU, q = R * (0.13 + 0.77 * v); return [-Math.cos(a) * q, Math.sin(a) * q, zc]; }, { uv: () => [0.5, 0.5], two: true }); b.mat(M.pPlastic, 0x8fa4a8).push(0, 0, 0, 0, 90).lathe(0, 0, [[0.0005, -0.103], [0.02, -0.101], [0.034, -0.092], [0.034, -0.02]], 18).pop();
  // the cage: so that nobody touches it
  const n = Math.round(34 * s + 6), ring = (q: number, z: number, t: number, m: number): void => { b.surf(m, 5, (u, v) => { const a = u * TAU, e = v * TAU; return [Math.cos(a) * (q + t * Math.cos(e)), Math.sin(a) * (q + t * Math.cos(e)), z - t * Math.sin(e)]; }, { uv: [1, 0.02], flip: true }); }; b.mat(M.pMetal, metal); ring(R, zc, 0.0062, 40); ring(R * 0.985, zc - 0.012, 0.0032, 40); for (const e of [-1, 1]) { ring(R * 0.62, zc + e * 0.064, 0.0021, 30); ring(R * 0.86, zc + e * 0.046, 0.0021, 34); }
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const a = ((i + (e > 0 ? 0.5 : 0)) / n) * TAU, C = Math.cos(a), S = Math.sin(a); b.tube([[C * 0.037, S * 0.037, zc + e * 0.07], [C * R * 0.6, S * R * 0.6, zc + e * 0.066], [C * R * 0.88, S * R * 0.88, zc + e * 0.043], [C * R, S * R, zc + e * 0.004]], 0.00175, 3, false); }
  b.mat(M.pPlastic, c).push(0, 0, zc - 0.066, 0, 90).lathe(0, 0, [[0.0005, -0.013], [0.036, -0.011], [0.0405, -0.005], [0.04, 0], [0.0005, 0.0005]], 22).pop(); b.mat(M.pMetal, 0xb8975a).box(0, 0, zc - 0.0795, 0.034, 0.01, 0.002, { b: 0 }); b.pop(); b.loose(from, 0);
  b.occCyl(0, 0, 0, h + R, 0.19, { light: false }).occEll(0, h, -0.03, R * 0.8, R * 0.85, 0.05, { solid: false }); b.emit(X_SHADE, 0x000000, 6); const w = foot * 1.45; b.quad([-w, 0.0032, w], [w, 0.0032, w], [w, 0.0032, -w], [-w, 0.0032, -w], [0, 0, 1, 1]);
});
