/**
 * Things that somebody has only just let go of. What is built here is how they are when they have come to rest. They have loose parts (MB.loose), and
 * game/left.ts knows what they were doing before that.
 */
import type { MB } from '../build/mb.ts';
import { M, X_SHADE } from '../world/mats.ts';
import { defProp, num } from './registry.ts';

const TAU = Math.PI * 2;
/** how wide they are, and how far what is spinning lies above the floor */
export const DISC = [0.112, 0.19, 0.178] as const;
/** something round that has been dropped. k: 0 the lid of a pan, 1 from a wheel, 2 from a tin of film */
defProp('spinner', (b, p) => {
  const k = num(p, 'k', 0), R = DISC[k]; b.tess = 0.1; const from = b.verts;
  if (k === 0) { b.mat(M.pMetal, 0xc3c6c8).lathe(0, 0, [[R - 0.004, 0.0005], [R, 0.003], [R, 0.007], [R - 0.006, 0.0095], [0.09, 0.013], [0.066, 0.0245], [0.036, 0.0325], [0.014, 0.0355], [0.0005, 0.036]], 40); b.mat(M.pPlastic, 0x19191a).lathe(0, 0, [[0.011, 0.0355], [0.0095, 0.043], [0.0135, 0.05], [0.019, 0.056], [0.0185, 0.062], [0.012, 0.0655], [0.0005, 0.0665]], 20); }
  else if (k === 1) {
    b.mat(M.pMetal, 0xb4b8ba).lathe(0, 0, [[R - 0.007, 0.001], [R, 0.006], [R, 0.014], [R - 0.012, 0.021], [R - 0.026, 0.0185], [0.146, 0.0125]], 48); b.mat(M.pPlastic, 0x1b1c1d).lathe(0, 0, [[0.147, 0.0095], [0.0005, 0.0095]], 40); b.mat(M.pMetal, 0xb4b8ba).lathe(0, 0, [[0.062, 0.0095], [0.06, 0.019], [0.046, 0.026], [0.024, 0.029], [0.0005, 0.03]], 32);
    for (let i = 0; i < 9; i++) { b.push(0, 0, 0, (i / 9) * 360); b.quad([0.0115, 0.0215, -0.05], [-0.0115, 0.0215, -0.05], [-0.019, 0.0152, -0.15], [0.019, 0.0152, -0.15]); for (const s of [-1, 1]) { const q: [number, number, number][] = [[s * 0.0115, 0.0215, -0.05], [s * 0.019, 0.0152, -0.15], [s * 0.0215, 0.0095, -0.15], [s * 0.014, 0.0095, -0.05]]; if (s < 0) b.quad(q[3], q[2], q[1], q[0]); else b.quad(q[0], q[1], q[2], q[3]); } b.pop(); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; b.mat(M.pMetal, 0x7d8082).cyl([Math.cos(a) * 0.035, 0.026, Math.sin(a) * 0.035], [Math.cos(a) * 0.035, 0.031, Math.sin(a) * 0.035], 0.0055, 0.005, 6); }
  } else { b.mat(M.pMetal, 0xa7abad).lathe(0, 0, [[R, 0.0005], [R + 0.0012, 0.004], [R + 0.0005, 0.015], [R - 0.004, 0.018], [R - 0.015, 0.0185], [R - 0.018, 0.0165], [0.128, 0.0165], [0.124, 0.0185], [0.064, 0.0185], [0.06, 0.0165], [0.0005, 0.0165]], 48); b.mat(M.pPaint, 0xe3dcc4).box(0.0, 0.0187, -0.095, 0.105, 0.0006, 0.034, { b: 0, skip: 'y' }); b.mat(M.pPaint, 0x2a2927); for (const [x, w] of [[0.018, 0.052], [-0.024, 0.02]]) b.box(x, 0.0191, -0.095, w, 0.0005, 0.0045, { b: 0, skip: 'y' }); }
  b.loose(from); b.occCyl(0, 0, 0, 0.02, R * 0.94, { solid: false });
});
/** What one throws at a hoop. Its shadow is not baked: it is a part of it that stays on the floor */
defProp('basketball', (b, p) => {
  const r = num(p, 'r', 0.12), c = num(p, 'c', 0xb5571f); b.tess = 0.05; let from = b.verts; const tilt = num(p, 'a', 24);
  b.push(0, r, 0, num(p, 'b', 40), tilt, 14); b.mat(M.pPlastic, c).surf(36, 20, (u, v) => { const a = -u * TAU, t = (v - 0.5) * Math.PI, m = Math.cos(t) * r; return [Math.cos(a) * m, Math.sin(t) * r, Math.sin(a) * m]; }, { uv: [r * 5, r * 3] });
  b.mat(M.pPlastic, 0x171412); const ring = (f: (a: number) => [number, number, number]): void => { b.tube(Array.from({ length: 49 }, (_, i) => { const q = f((i / 48) * TAU), l = Math.hypot(...q); return [(q[0] / l) * r * 1.001, (q[1] / l) * r * 1.001, (q[2] / l) * r * 1.001] as [number, number, number]; }), 0.0021, 5, false); };
  ring((a) => [Math.cos(a), 0, Math.sin(a)]); ring((a) => [Math.cos(a), Math.sin(a), 0]); for (const s of [-1, 1]) ring((a) => [Math.cos(a) * 0.78, Math.sin(a) * 0.9, s * (0.36 + 0.3 * Math.cos(a) ** 2)]); b.pop(); b.loose(from);
  from = b.verts; under(b, r * 1.25, 4.6); b.lies(from);
});
/** the shadow of something that is not always where it is now */
export function under(b: MB, R: number, k: number): void { b.emit(X_SHADE, 0x000000, k).quad([-R, 0.0035, R], [R, 0.0035, R], [R, 0.0035, -R], [-R, 0.0035, -R], [0, 0, 1, 1]); }
/** half as thick as such a leaf is, how far off the floor it hangs, and how high up its window is */
const THICK = 0.021, OFF = 0.012, EYE = 1.5;
/**
 * One leaf of a door that swings both ways. Its middle is at x 0, it hangs on the side s, and nothing holds it but a spring (game/swing.ts). w: how wide it
 * is; h: how high the opening is; one: there is no other leaf, so there is a frame on both sides; k: 0 painted, 1 wood, 2 upholstered, 3 steel; c: its colour
 */
defProp('swingdoor', (b, p) => {
  const w = num(p, 'w', 0.982), H = num(p, 'h', 2.1), s = num(p, 's', 1), k = num(p, 'k', 0), c = num(p, 'c', 0x8fa79b), fc = num(p, 'fc', 0x6d726f), T = THICK, t = 0.025, h = H - t - 0.006, W = w / 2, R = k === 2 ? 0.13 : 0.152, e = 0.26, TOP = h, d = 0.172; b.tess = 0.24;
  // what it hangs in
  b.mat(M.pPaint, fc); b.box(s * (W + 0.004 + t / 2), (H - t) / 2, 0, t, H - t, d, { b: 0.003, skip: 'y' }); if (num(p, 'one', 1)) b.box(-s * (W + 0.004 + t / 2), (H - t) / 2, 0, t, H - t, d, { b: 0.003, skip: 'y' }); const x0 = -s * (W + (num(p, 'one', 1) ? 0.004 + t : 0.003)), x1 = s * (W + 0.004 + t); b.box((x0 + x1) / 2, H - t / 2, 0, Math.abs(x1 - x0), t, d, { b: 0.003 });
  // the leaf, with a hole in it
  const from = b.verts, skin = (): void => { if (k === 1) b.mat(M.pWood, c); else if (k === 2) b.mat(M.pFabric, c); else b.mat(M.pPaint, c); }; skin();
  for (const f of [-1, 1]) {
    const face = (a0: number, a1: number, y0: number, y1: number): void => { const l = f < 0 ? a1 : a0, r = f < 0 ? a0 : a1; b.quad([l, y0, f * T], [r, y0, f * T], [r, y1, f * T], [l, y1, f * T], [l, y0, r, y1]); };
    face(-W, W, OFF, EYE - e); face(-W, W, EYE + e, TOP); face(-W, -e, EYE - e, EYE + e); face(e, W, EYE - e, EYE + e);
    const edge = (u: number): [number, number] => { const q = (u * 4) % 4, i = Math.floor(q), g = (q - i) * 2 - 1; return i === 0 ? [e, g * e] : i === 1 ? [-g * e, e] : i === 2 ? [-e, -g * e] : [g * e, -e]; };
    b.surf(48, 2, (u, v) => { const [x, y] = edge(u), l = Math.hypot(x, y), g = R / l; return [x * (g + (1 - g) * v), EYE + y * (g + (1 - g) * v), f * T]; }, { flip: f > 0, uv: (u, v) => { const [x, y] = edge(u), g = R / Math.hypot(x, y); return [x * (g + (1 - g) * v), EYE + y * (g + (1 - g) * v)]; } });
  }
  b.surf(32, 1, (u, v) => { const a = u * TAU; return [Math.cos(a) * R, EYE + Math.sin(a) * R, (v * 2 - 1) * T]; }, { flip: true, uv: [TAU * R, 2 * T] }); b.box(0, (OFF + TOP) / 2, 0, w, TOP - OFF, 2 * T, { b: 0, skip: 'zZ' });
  // what is on it
  const metal = k === 2 || k === 1 ? 0xa98a4a : 0xa4a8aa; b.mat(M.pMetal, metal);
  for (const f of [-1, 1]) {
    const P: [number, number][] = [[R - 0.003, T - 0.001], [R - 0.003, T + 0.005], [R + 0.006, T + 0.008], [R + 0.026, T + 0.007], [R + 0.032, T]]; b.surf(40, 4, (u, v) => { const a = u * TAU, q = v * 4, i = Math.min(3, Math.floor(q)), g = q - i, r = P[i][0] + (P[i + 1][0] - P[i][0]) * g, z = P[i][1] + (P[i + 1][1] - P[i][1]) * g; return [Math.cos(a) * r, EYE + Math.sin(a) * r, f * z]; }, { flip: f > 0, uv: [1, 0.05] });
    const plate = k === 3 ? 0.62 : 0.29; b.box(0, OFF + 0.012 + plate / 2, f * (T + 0.0015), w - 0.05, plate, 0.003, { b: 0.001, skip: f < 0 ? 'Z' : 'z' }); b.box(-s * (W - 0.085), 1.08, f * (T + 0.0015), 0.082, 0.34, 0.003, { b: 0.001, skip: f < 0 ? 'Z' : 'z' });
  }
  if (k === 2) { b.mat(M.pMetal, 0xb99a55); for (const f of [-1, 1]) for (let j = 0; j < 7; j++) for (const x of [-W + 0.05, W - 0.05]) b.sphere(x, 0.45 + j * 0.24, f * T, 0.009, 0.009, 0.005, 8); }
  b.loose(from).occRing(0, (OFF + TOP) / 2, 0, w + 0.03, TOP - OFF, 0.024, 0, EYE - (OFF + TOP) / 2, R);
});
