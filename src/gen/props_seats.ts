/** Things to sit, lie and eat on. */
import { V3 } from '../core/math.ts';
import { MB } from '../build/mb.ts';
import { M, X_EMIT, X_SHADE } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { hex } from '../core/math.ts';
import { defProp, num } from './registry.ts';

const rr = (b: MB, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, R = 0.05, seg = 4) => { // soft cushion: superellipsoid-ish box
  const f = (u: number, v: number): V3 => { const a = u * Math.PI * 2, t = (v - 0.5) * Math.PI, p = (q: number, e: number) => Math.sign(q) * Math.pow(Math.abs(q), e), e = 0.22, k = p(Math.cos(t), e); return [cx + (sx / 2) * k * p(Math.cos(a), e), cy + (sy / 2) * p(Math.sin(t), 0.45), cz - (sz / 2) * k * p(Math.sin(a), e)]; };
  void R; b.surf(16 + seg, 7, f, { uv: [2 * (sx + sz), sy * 2], flip: false });
};
export const cushion = rr;

/** stackable institutional chair. n legs, bh back height, side: which sides have a back (1 back, 2 front, 3 both), arms */
defProp('chair', (b, p) => {
  const c = num(p, 'c', 0xb0573a), sh = num(p, 'sh', 0.45), bh = num(p, 'bh', 0.36), side = num(p, 'side', 1), legs = num(p, 'n', 4), w = 0.44, wood = num(p, 'wood', 0), W = num(p, 'gilt', 0) ? M.pPaint : M.pWood; b.tess = 0.12;
  if (wood) b.mat(W, c); else b.mat(M.pMetal, 0x8f8f8b);
  const leg = (x: number, z: number, sx: number, sz: number) => { if (wood) b.box(x, sh / 2, z, 0.035, sh, 0.035, { b: 0.004 }); else b.cyl([x + sx * 0.03, 0, z + sz * 0.03], [x, sh, z], 0.011, 0.011, 8, { cap1: false }); };
  if (legs === 4) for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(sx * 0.18, sz * 0.18, sx, sz); else for (let i = 0; i < legs; i++) { const a = (i / legs) * Math.PI * 2 + 0.4; leg(Math.cos(a) * 0.18, Math.sin(a) * 0.18, Math.cos(a), Math.sin(a)); }
  if (wood) { b.box(0, sh + 0.012, 0, w, 0.026, w, { b: 0.006, grain: 'z' }); }
  else b.mat(M.pPlastic, c).surf(10, 10, (u, v) => { const x = (u - 0.5) * w, z = (0.5 - v) * w; return [x, sh + 0.02 + 0.10 * x * x - (v > 0.8 ? (v - 0.8) * 0.13 : 0) - 0.012 * Math.cos(x * 6), z]; }, { two: true });
  for (const s of [1, 2]) if (side & s) {
    const z = s === 1 ? 0.2 : -0.2, d = s === 1 ? 1 : -1;
    if (wood) { b.mat(W, c); for (const sx of [-1, 1]) b.box(sx * 0.19, sh + bh * 0.6, z, 0.03, bh * 1.2, 0.03, { b: 0.004 }); for (let i = 0; i < Math.max(2, Math.round(bh / 0.12)); i++) b.box(0, sh + 0.14 + i * 0.12, z, 0.37, 0.05, 0.018, { b: 0.004, grain: 'x' }); }
    else { b.mat(M.pMetal, 0x8f8f8b); for (const sx of [-1, 1]) b.cyl([sx * 0.18, sh, z * 0.9], [sx * 0.18, sh + bh * 0.8 + 0.1, z + d * 0.07], 0.01, 0.01, 8); b.mat(M.pPlastic, c).surf(10, 8, (u, v) => { const x = (u - 0.5) * w; return [x * d, sh + 0.12 + v * bh, z + d * (0.05 + v * 0.07 - x * x * 0.9)]; }, { two: true }); }
  }
  b.occBox(0, sh - 0.03, 0, w * 0.9, 0.02, w * 0.9, { solid: false }); b.occBox(0, 0.42, 0, 0.42, 0.84, 0.42, { light: false });
});
/** beam-mounted row of n seats; -z is where they look */
defProp('wchairs', (b, p) => {
  const n = num(p, 'n', 4), c = num(p, 'c', 0x3f6f87), miss = num(p, 'miss', -1), pitch = 0.56, L = n * pitch; b.tess = 0.14;
  b.mat(M.pMetal, 0x3c3e40).box(0, 0.38, 0.03, L - 0.1, 0.05, 0.06, { b: 0.006 }); for (const s of n > 2 ? [-1, 0, 1] : [-1, 1]) { const x = s * (L / 2 - 0.22); b.box(x, 0.19, 0.03, 0.05, 0.36, 0.05); b.box(x, 0.02, 0.0, 0.06, 0.035, 0.5, { b: 0.008 }); }
  for (let i = 0; i < n; i++) {
    if (i === miss) continue; const x0 = (i - (n - 1) / 2) * pitch;
    b.mat(M.pPlastic, c).surf(10, 18, (u, v) => { const x = (u - 0.5) * 0.48, e = 1 - Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.12; let y: number, z: number; if (v < 0.5) { const t = v / 0.5; z = -0.24 + t * 0.40; y = 0.45 - 0.035 * Math.sin(t * Math.PI) - (t < 0.12 ? (0.12 - t) * 0.25 : 0); } else { const t = (v - 0.5) / 0.5; z = 0.16 + 0.10 * Math.sin(Math.min(1, t * 1.6) * 1.57) + t * 0.03; y = 0.45 + t * 0.42 - 0.02; } return [x0 + x * (v > 0.9 ? 1 - (v - 0.9) * 1.6 : 1) * e, y + x * x * 0.35, z - (v > 0.5 ? x * x * 0.7 : 0)]; }, { two: true, flip: true });
    b.occBox(x0, 0.375, -0.03, 0.42, 0.02, 0.36, { solid: false });
  }
  b.occBox(0, 0.42, 0, L, 0.84, 0.5, { light: false });
});
defProp('swivel', (b, p) => {
  const c = num(p, 'c', 0x2f3942), n = num(p, 'n', 5), h = num(p, 'sh', 0.47); b.tess = 0.12; b.mat(M.pPlastic, 0x1c1c1d);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); b.tube([[0, 0.12, 0], [x * 0.14, 0.09, z * 0.14], [x * 0.28, 0.07, z * 0.28]], 0.018, 7); b.sphere(x * 0.28, 0.032, z * 0.28, 0.026, 0.03, 0.026, 10); }
  b.mat(M.pMetal, 0x77797a).cyl([0, 0.08, 0], [0, h - 0.05, 0], 0.024, 0.018, 12); const from = b.verts; /* from here on it turns */ b.mat(M.pFabric, c); rr(b, 0, h, 0, 0.5, 0.09, 0.48); b.mat(M.pPlastic, 0x1c1c1d).box(0, h + 0.12, 0.25, 0.06, 0.3, 0.02); b.mat(M.pFabric, c); b.push(0, h + 0.36, 0.235, 0, 84); rr(b, 0, 0, 0, 0.44, 0.07, 0.44); b.pop();
  if (num(p, 'arms', 1)) for (const s of [-1, 1]) b.mat(M.pPlastic, 0x1c1c1d).tube([[s * 0.24, h, 0.1], [s * 0.29, h + 0.06, 0.08], [s * 0.29, h + 0.2, 0.04], [s * 0.28, h + 0.21, -0.12]], 0.014, 7);
  b.loose(from).occBox(0, h, 0, 0.48, 0.08, 0.46, { solid: false }).occBox(0, h + 0.36, 0.24, 0.42, 0.42, 0.06, { solid: false }).occCyl(0, 0, 0, 0.9, 0.26, { light: false });
});
/** upholstered seat for n; n = 1 is an armchair. Back at z = 0. */
defProp('sofa', (b, p) => {
  const n = num(p, 'n', 3), c = num(p, 'c', 0x7c7550), sw = 0.62, L = n * sw + 0.36, d = 0.86, backs = num(p, 'side', 1); b.tess = 0.18; b.mat(M.pFabric, c);
  b.box(0, 0.2, -d / 2, L - 0.04, 0.2, d - 0.06, { b: 0.02 }); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * sw; rr(b, x, 0.4, -0.47, sw - 0.01, 0.2, 0.7); if (backs & 1) { b.push(x, 0.66, -0.17, 0, 78); rr(b, 0, 0, 0, sw - 0.01, 0.2, 0.52); b.pop(); } }
  if (backs & 1) b.box(0, 0.47, -0.07, L - 0.04, 0.74, 0.12, { b: 0.03 }); if (backs & 2) b.box(0, 0.47, -d + 0.05, L - 0.04, 0.74, 0.12, { b: 0.03 });
  for (const s of [-1, 1]) { b.box(s * (L / 2 - 0.09), 0.34, -d / 2, 0.18, 0.5, d - 0.02, { b: 0.03 }); b.cyl([s * (L / 2 - 0.09), 0.59, -0.02], [s * (L / 2 - 0.09), 0.59, -d + 0.01], 0.095, 0.095, 14); }
  b.mat(M.pWood, 0x4a3524); for (const s of [-1, 1]) for (const z of [-0.08, -d + 0.08]) b.cyl([s * (L / 2 - 0.1), 0, z], [s * (L / 2 - 0.1), 0.1, z], 0.018, 0.028, 8);
  const o = p.roam ? { light: false } : {}; /* one that does not stay where it is takes its shadow along */ b.occBox(0, 0.28, -d / 2, L, 0.44, d, o).occBox(0, 0.6, -0.1, L, 0.5, 0.2, o); if (p.roam) b.emit(X_SHADE, 0x060302, 14).quad([-L * 0.85, 0.004, d * 0.35], [L * 0.95, 0.004, d * 0.35], [L * 0.95, 0.004, -d * 1.35], [-L * 0.85, 0.004, -d * 1.35], [0, 0, 1, 1]); else b.occBox(-L / 2 + 0.09, 0.5, -d / 2, 0.18, 0.34, d, { solid: false }).occBox(L / 2 - 0.09, 0.5, -d / 2, 0.18, 0.34, d, { solid: false });
});
/** table: w along x, l along z */
defProp('table', (b, p) => {
  const w = num(p, 'w', 1.2), l = num(p, 'l', 0.8), h = num(p, 'h', 0.74), c = num(p, 'c', 0xffffff), k = num(p, 'k', 0), legs = num(p, 'n', 4), cloth = num(p, 'cloth', 0); b.tess = 0.2;
  if (k === 1) b.mat(M.pPlastic, c).box(0, h - 0.015, 0, w, 0.03, l, { b: 0.01 }); else b.mat(M.pWood, c).box(0, h - 0.018, 0, w, 0.036, l, { b: 0.006, grain: w > l ? 'x' : 'z' });
  if (cloth) { b.mat(M.pFabric, cloth).box(0, h + 0.004, 0, w + 0.03, 0.01, l + 0.03, { b: 0.004 }); const N = 40, per = (t: number): [number, number, number, number] => { const W = w / 2 + 0.016, L = l / 2 + 0.016, P = 4 * (W + L), s = ((t % 1) + 1) % 1 * P; if (s < 2 * W) return [-W + s, L, 0, 1]; if (s < 2 * W + 2 * L) return [W, L - (s - 2 * W), 1, 0]; if (s < 4 * W + 2 * L) return [W - (s - 2 * W - 2 * L), -L, 0, -1]; return [-W, -L + (s - 4 * W - 2 * L), -1, 0]; }; b.surf(N * 3, 5, (u, v) => { const [x, z, nx, nz] = per(u), f = Math.sin(u * N * 6.283) * 0.018 * (1 - v); return [x + nx * f, h - 0.32 + v * 0.325, z + nz * f]; }, { uv: [2 * (w + l), 0.3], two: true }); }
  if (k === 1) { b.mat(M.pMetal, 0x77797a); for (const s of [-1, 1]) { b.cyl([s * (w / 2 - 0.2), h - 0.03, 0], [s * (w / 2 - 0.2), 0.03, 0], 0.022, 0.022, 10); b.box(s * (w / 2 - 0.2), 0.02, 0, 0.05, 0.03, l * 0.8, { b: 0.008 }); } }
  else { b.mat(M.pWood, c); b.box(0, h - 0.075, 0, w - 0.14, 0.08, l - 0.14, { b: 0.003, skip: 'Y', grain: w > l ? 'x' : 'z' }); const m = Math.max(1, Math.round(w / 2.4)); for (let i = 0; i <= m; i++) for (const s of [-1, 1]) if (i * 2 + (s > 0 ? 1 : 0) < Math.max(legs, m * 2 + 2) || legs < 4 ? i * 2 + (s > 0 ? 1 : 0) < (legs < 4 ? legs : 99) : true) b.box(-w / 2 + 0.07 + (i / m) * (w - 0.14), (h - 0.03) / 2, s * (l / 2 - 0.07), 0.055, h - 0.03, 0.055, { b: 0.005 }); }
  b.occBox(0, h - 0.02, 0, w, 0.04, l, { solid: false }).occBox(0, h / 2, 0, w - 0.04, h, l - 0.04, { light: false });
});
/** office desk with drawers, user side at -z.. back at 0 */
defProp('desk', (b, p) => {
  const w = num(p, 'w', 1.4), d = 0.7, h = num(p, 'h', 0.73), c = num(p, 'c', 0xffffff), hs = num(p, 'hs', 1); b.tess = 0.34; b.mat(M.pWood, c).box(0, h - 0.015, -d / 2, w, 0.03, d, { b: 0.005, grain: 'x' });
  b.mat(M.pMetal, 0x8c8b84); b.box(-w / 2 + 0.02, (h - 0.03) / 2, -d / 2, 0.03, h - 0.03, d - 0.04, { b: 0.004 }); b.box(0, h * 0.58, -0.06, w - 0.05, h * 0.5, 0.02, { b: 0.003 }); b.box(w / 2 - 0.22, (h - 0.03) / 2, -d / 2, 0.42, h - 0.03, d - 0.04, { b: 0.006 });
  for (let i = 0; i < 3; i++) { const y = 0.12 + i * 0.21; b.mat(M.pMetal, 0x9a9992).box(w / 2 - 0.22, y + 0.02, -d + 0.015, 0.39, 0.19, 0.02, { b: 0.005 }); if (i < hs * 3) b.mat(M.pMetal, 0x3b3b39).box(w / 2 - 0.22, y + 0.07, -d - 0.002, 0.12, 0.014, 0.02, { b: 0.004 }); }
  b.occBox(0, h - 0.015, -d / 2, w, 0.03, d, { solid: false }).occBox(w / 2 - 0.22, h / 2, -d / 2, 0.42, h - 0.04, d - 0.04, { solid: false }).occBox(0, h / 2, -d / 2, w, h, d, { light: false });
});
/** bed: head at z=0 running to -l. pil: pillow bitmask 1 head 2 foot 4 middle */
defProp('bed', (b, p) => {
  const w = num(p, 'w', 1.0), l = num(p, 'l', 2.0), c = num(p, 'c', 0x7d3b34), pil = num(p, 'pil', 1), hb = num(p, 'hb', 1), wood = num(p, 'wood', 0x9a7a5a); b.tess = 0.22;
  if (hb) { b.mat(M.pWood, wood).box(0, 0.5, -0.03, w + 0.1, 1.0, 0.05, { b: 0.012, grain: 'x' }); if (hb > 1) b.box(0, 0.5, -l - 0.03, w + 0.1, 1.0, 0.05, { b: 0.012, grain: 'x' }); }
  b.mat(M.pWood, wood).box(0, 0.2, -l / 2 - 0.03, w + 0.02, 0.18, l - 0.02, { b: 0.01, grain: 'z' }); for (const s of [-1, 1]) for (const z of [-0.12, -l + 0.06]) b.box(s * (w / 2 - 0.05), 0.06, z, 0.06, 0.12, 0.06);
  b.mat(M.pFabric, 0xe4ded0).box(0, 0.4, -l / 2 - 0.03, w, 0.24, l - 0.04, { b: 0.05 });
  const x0 = 0.62, fold = (z: number) => 0.006 * Math.sin(z * 9) + 0.004 * Math.sin(z * 23 + 1); b.mat(M.pFabric, c).surf(18, Math.min(60, Math.ceil(l * 7)), (u, v) => { const z = -x0 - v * (l - x0 - 0.0), t = (u - 0.5) * 2, W = w / 2 + 0.03, a = Math.abs(t); const X = a < 0.72 ? (t / 0.72) * W : Math.sign(t) * (W + 0.012 * Math.sin(z * 14)), Y = a < 0.72 ? 0.53 + 0.02 * (1 - (a / 0.72) ** 4) + fold(z) : 0.53 - ((a - 0.72) / 0.28) * 0.3; return [X, Y, z]; }, { uv: [w + 0.6, l] });
  b.surf(12, 3, (u, v) => [(u - 0.5) * (w + 0.06), 0.53 - v * 0.33, -l - 0.004], { uv: [w, 0.3], flip: true });
  b.mat(M.pFabric, 0xf0ece0); const P = (z: number) => { for (const s of w > 1.3 ? [-1, 1] : [0]) { b.push(s * w * 0.25, 0.575, z, 0, s * 2); rr(b, 0, 0, 0, w > 1.3 ? w * 0.44 : w * 0.72, 0.15, 0.42); b.pop(); } }; if (pil & 1) P(-0.32); if (pil & 2) P(-l + 0.3); if (pil & 4) for (let z = -1.1; z > -l + 0.6; z -= 0.8) P(z);
  b.occBox(0, 0.32, -l / 2 - 0.03, w, 0.44, l).occBox(0, 0.5, -0.03, w + 0.1, 1, 0.05);
});
/** table lamp. on=0 dead */
defProp('lamp', (b, p) => {
  const h = num(p, 'h', 0.5), on = num(p, 'on', 1), c = num(p, 'c', 0x8b6a45), I = num(p, 'i', 7) * on, lc = LIGHT_COLORS[num(p, 'lc', 3)]; b.tess = 0.1; b.mat(M.pPaint, c).lathe(0, 0, [[0.075, 0], [0.078, 0.015], [0.04, 0.03], [0.055, 0.1], [0.07, 0.16], [0.045, 0.24], [0.012, 0.28], [0.01, h - 0.16]], 18);
  const y0 = h - 0.2, y1 = h; if (on) b.emit(X_EMIT, 0xffd59a, 1.7); else b.mat(M.pFabric, 0xd8c9a4); b.lathe(0, 0, [[0.16, y0], [0.1, y1]], 22); if (on) b.emit(X_EMIT, 0xffe2b4, 3); b.lathe(0, 0, [[0.098, y1 - 0.004], [0.156, y0]], 22);
  if (on) { const k = hex(lc); b.lightSphere([0, h - 0.1, 0], 0.09, [k[0] * I, k[1] * I, k[2] * I], 0, 6); } b.occCyl(0, 0, 0, 0.26, 0.07, { solid: false });
});
defProp('floorlamp', (b, p) => {
  const h = num(p, 'h', 1.6), on = num(p, 'on', 1), I = num(p, 'i', 8) * on, k = hex(LIGHT_COLORS[num(p, 'lc', 3)]); b.tess = 0.2; b.mat(M.pMetal, 0x8f7a4a).lathe(0, 0, [[0.14, 0], [0.142, 0.02], [0.03, 0.04], [0.011, 0.06]], 20).cyl([0, 0.05, 0], [0, h - 0.24, 0], 0.011, 0.011, 8);
  if (on) b.emit(X_EMIT, 0xffd59a, 1.7); else b.mat(M.pFabric, 0xd8c9a4); b.lathe(0, 0, [[0.21, h - 0.28], [0.13, h]], 24); if (on) b.emit(X_EMIT, 0xffe2b4, 3); b.lathe(0, 0, [[0.128, h - 0.004], [0.206, h - 0.28]], 24);
  if (on) { b.lightSphere([0, h - 0.15, 0], 0.11, [k[0] * I, k[1] * I, k[2] * I], 0, num(p, 'r', 7)); /* alone in the room it has to light the ceiling as well */ if (p.up) b.up(); } b.occCyl(0, 0, 0, h, 0.12, { light: false });
});
/** slatted park bench, seat for n */
defProp('bench', (b, p) => {
  const L = num(p, 'l', 1.6), c = num(p, 'c', 0x8f7a58), side = num(p, 'side', 1); b.tess = 0.25; b.mat(M.pMetal, 0x2c3330); for (const s of [-1, 1]) { const x = s * (L / 2 - 0.18); b.tube([[x, 0, -0.24], [x, 0.4, -0.22], [x, 0.43, 0.1], [x, 0.5, 0.2], [x, 0.84, 0.3]], 0.02, 7); b.tube([[x, 0, 0.26], [x, 0.42, 0.12]], 0.02, 7); }
  b.mat(M.pWood, c); for (let i = 0; i < 4; i++) b.box(0, 0.45, -0.2 + i * 0.105, L, 0.03, 0.09, { b: 0.008, grain: 'x' }); if (side) for (let i = 0; i < 3; i++) { b.push(0, 0.58 + i * 0.12, 0.215 + i * 0.03, 0, -14).box(0, 0, 0, L, 0.09, 0.028, { b: 0.008, grain: 'x' }).pop(); }
  b.occBox(0, 0.45, -0.05, L, 0.04, 0.42, { solid: false }).occBox(0, 0.68, 0.24, L, 0.3, 0.04, { solid: false }).occBox(0, 0.42, 0, L, 0.84, 0.5, { light: false });
});
