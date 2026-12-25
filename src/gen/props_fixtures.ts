/** Light fixtures. Placed with y = ceiling height; everything hangs down from there. */
import { V3, hex } from '../core/math.ts';
import { M, X_EMIT, X_PANEL } from '../world/mats.ts';
import { defProp, num } from './registry.ts';

export const LIGHT_COLORS: number[] = [
  0xfff4d6, // 0 warm fluorescent (level 0)
  0xf2f6ff, // 1 cool office
  0xe9fffb, // 2 pool
  0xffdcae, // 3 tungsten
  0xffa04a, // 4 sodium
  0xd8f0d0, // 5 sick green
  0xff5a48, // 6 red
  0xbfd4ff, // 7 moon blue
  0xf4f8ff, // 8 a cloudy day, as sold
  0x7a4dff, // 9 black light, or as much of it as one can see
];

/** recessed fluorescent. l along x, w along z, metres. on: 1 lit, 0 dead. */
defProp('troffer', (b, p) => {
  const l = num(p, 'l', 1.2), w = num(p, 'w', 0.6), on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 8) * on;
  const col = LIGHT_COLORS[num(p, 'c', 0)], f = 0.028, y = -0.006;
  b.tess = 2;
  b.mat(M.pMetal, 0xf4f4ee);
  // frame lip around the diffuser
  b.box(0, y, -w / 2 + f / 2, l, 0.012, f, { b: 0.002, skip: 'Y' });
  b.box(0, y, w / 2 - f / 2, l, 0.012, f, { b: 0.002, skip: 'Y' });
  b.box(-l / 2 + f / 2, y, 0, f, 0.012, w - f * 2, { b: 0.002, skip: 'YzZ' });
  b.box(l / 2 - f / 2, y, 0, f, 0.012, w - f * 2, { b: 0.002, skip: 'YzZ' });
  if (on) b.emit(X_PANEL, col, I, fl); else b.mat(M.pPlastic, 0xb9b8ac);
  const a = l / 2 - f, c = w / 2 - f;
  b.quad([-a, -0.004, -c], [a, -0.004, -c], [a, -0.004, c], [-a, -0.004, c], [0, 0, 1, 1]);
  if (on) {
    const k = hex(col); b.lightRect([0, -0.01, 0], [a, 0, 0], [0, 0, c], [k[0] * I, k[1] * I, k[2] * I] as V3, fl, num(p, 'r', 10));
  }
});

/** bare batten tube, optionally hanging on wires */
defProp('batten', (b, p) => {
  const l = num(p, 'l', 1.2), drop = num(p, 'drop', 0), on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 22) * on;
  const col = LIGHT_COLORS[num(p, 'c', 1)], y = -drop;
  b.tess = 0.6;
  b.mat(M.pMetal, 0xe2e4e0).box(0, y - 0.03, 0, l, 0.05, 0.07, { b: 0.006 });
  if (drop > 0.05) for (const s of [-1, 1]) b.cyl([s * l * 0.38, y, 0], [s * l * 0.38, 0, 0], 0.003, 0.003, 5, { cap0: false, cap1: false });
  if (on) b.emit(X_EMIT, col, 14, fl); else b.mat(M.pPlastic, 0xc9c9c0);
  b.cyl([-l / 2 + 0.03, y - 0.085, 0], [l / 2 - 0.03, y - 0.085, 0], 0.014, 0.014, 8);
  b.mat(M.pPlastic, 0xe8e8e0); for (const s of [-1, 1]) b.box(s * (l / 2 - 0.02), y - 0.075, 0, 0.03, 0.05, 0.034);
  if (on) { const k = hex(col); b.lightRect([0, y - 0.09, 0], [l / 2, 0, 0], [0, 0, 0.04], [k[0] * I * 4, k[1] * I * 4, k[2] * I * 4], fl, num(p, 'r', 10)); const u = I * num(p, 'up', 0); /* past its own back */ if (u) b.lightRect([0, y + 0.01, 0], [0, 0, 0.04], [l / 2, 0, 0], [k[0] * u, k[1] * u, k[2] * u], fl, num(p, 'r', 10)).up(); }
});

/** round recessed downlight */
defProp('downlight', (b, p) => {
  const r = num(p, 'd', 0.2) / 2, on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 30) * on, col = LIGHT_COLORS[num(p, 'c', 3)];
  b.mat(M.pMetal, 0xe9e2d2).lathe(0, 0, [[r + 0.025, -0.001], [r + 0.022, -0.008], [r, -0.01], [r * 0.96, -0.004]], 20);
  if (on) b.emit(X_EMIT, col, 10, fl); else b.mat(M.pPlastic, 0x77756c);
  b.cyl([0, -0.001, 0], [0, -0.004, 0], r, r, 20);
  if (on) { const k = hex(col), h = r * 0.9; b.lightRect([0, -0.012, 0], [h, 0, 0], [0, 0, h], [k[0] * I, k[1] * I, k[2] * I], fl, num(p, 'r', 8)); }
});

/** looks at one thing only. It hangs a little below the ceiling, black, so that nobody looks at it */
defProp('spotlight', (b, p) => {
  const on = num(p, 'on', 1), I = num(p, 'i', 700) * on, col = LIGHT_COLORS[num(p, 'c', 0)], y = -num(p, 'drop', 0.34); b.mat(M.pPaint, 0x17181a).cyl([0, -0.001, 0], [0, -0.02, 0], 0.05, 0.05, 16).cyl([0, -0.02, 0], [0, y + 0.16, 0], 0.009, 0.009, 8).lathe(0, 0, [[0.058, y + 0.17], [0.07, y + 0.15], [0.07, y], [0.062, y], [0.062, y + 0.03]], 22);
  if (on) b.emit(X_EMIT, col, 16); else b.mat(M.pPlastic, 0x77756c); b.cyl([0, y + 0.032, 0], [0, y + 0.028, 0], 0.062, 0.062, 20); if (on) { const k = hex(col); b.lightRect([0, y - 0.01, 0], [0.055, 0, 0], [0, 0, 0.055], [k[0] * I, k[1] * I, k[2] * I], 0, num(p, 'r', 8)).beam(num(p, 'a', 15), num(p, 'a', 15) + 15); }
});

/** flush opal dome, the kind every rental has */
defProp('dome', (b, p) => {
  const r = num(p, 'd', 0.34) / 2, on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 60) * on, col = LIGHT_COLORS[num(p, 'c', 3)];
  b.mat(M.pMetal, 0xd8c48c).lathe(0, 0, [[r * 0.98, -0.03], [r * 1.04, -0.022], [r * 1.02, 0]], 22);
  if (on) b.emit(X_EMIT, col, 5.5, fl); else b.mat(M.pPlastic, 0xcac6b8);
  b.lathe(0, 0, [[0.002, -0.03 - r * 0.45], [r * 0.35, -0.03 - r * 0.42], [r * 0.7, -0.03 - r * 0.3], [r * 0.9, -0.03 - r * 0.13], [r * 0.96, -0.028]], 22);
  b.mat(M.pMetal, 0xd8c48c).sphere(0, -0.035 - r * 0.46, 0, 0.012, 0.012, 0.012, 8);
  if (on) { const k = hex(col), h = r * 0.55; b.lightRect([0, -0.04 - r * 0.45, 0], [h, 0, 0], [0, 0, h], [k[0] * I, k[1] * I, k[2] * I], fl, num(p, 'r', 9)); }
});

/** a sheet of opal glass flush with the ceiling, lit evenly from behind. No tube, no trim to speak of, nothing to look at */
defProp('lightbox', (b, p) => {
  const l = num(p, 'l', 1.2), w = num(p, 'w', l), on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 8) * on, col = LIGHT_COLORS[num(p, 'c', 2)], f = 0.022, y = -0.005;
  b.tess = 2; b.mat(M.pPaint, 0xeef1ee);
  for (const s of [-1, 1]) { b.box(0, y, s * (w / 2 - f / 2), l, 0.01, f, { b: 0.002, skip: 'Y' }); b.box(s * (l / 2 - f / 2), y, 0, f, 0.01, w - f * 2, { b: 0.002, skip: 'YzZ' }); }
  if (on) b.emit(X_EMIT, col, I, fl); else b.mat(M.pPlastic, 0xc2c8c5); const a = l / 2 - f, c = w / 2 - f;
  b.quad([-a, -0.003, -c], [a, -0.003, -c], [a, -0.003, c], [-a, -0.003, c]);
  if (on) { const k = hex(col); b.lightRect([0, -0.01, 0], [a, 0, 0], [0, 0, c], [k[0] * I, k[1] * I, k[2] * I], fl, num(p, 'r', 10)); }
});

/** long continuous slot of light between tiles */
defProp('slot', (b, p) => {
  const l = num(p, 'l', 2.4), w = 0.3, on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 11) * on, col = LIGHT_COLORS[num(p, 'c', 2)];
  b.tess = 2; b.mat(M.pPaint, 0xe6eae6);
  for (const s of [-1, 1]) b.box(0, -0.012, s * (w / 2 + 0.012), l + 0.048, 0.024, 0.024, { b: 0.003, skip: 'Y' });
  for (const s of [-1, 1]) b.box(s * (l / 2 + 0.012), -0.012, 0, 0.024, 0.024, w, { b: 0.003, skip: 'Yz' });
  if (on) b.emit(X_EMIT, col, I, fl); else b.mat(M.pPlastic, 0xb8bcb8);
  b.quad([-l / 2, -0.004, -w / 2], [l / 2, -0.004, -w / 2], [l / 2, -0.004, w / 2], [-l / 2, -0.004, w / 2]);
  if (on) { const k = hex(col); b.lightRect([0, -0.012, 0], [l / 2, 0, 0], [0, 0, w / 2], [k[0] * I, k[1] * I, k[2] * I], fl, num(p, 'r', 11)); }
});
/** a ring of light that has been hung up under a ceiling, so that there is something to look at when one looks up. d: how wide */
defProp('halo', (b, p) => {
  const R = num(p, 'd', 1.9) / 2, y = -num(p, 'drop', 0.4), on = num(p, 'on', 1), I = num(p, 'i', 14) * on, col = LIGHT_COLORS[num(p, 'c', 3)], q = R * 0.8, k = hex(col); b.tess = 1;
  b.mat(M.pMetal, 0xb89a62).surf(48, 4, (u, v) => { const a = u * Math.PI * 2, r = R + [0.03, 0.055, 0.055, 0.03, 0.03][Math.round(v * 4)]; return [Math.cos(a) * r, y + [-0.02, -0.02, 0.05, 0.05, -0.02][Math.round(v * 4)], Math.sin(a) * r]; }, { two: true }); for (const a of [0.5, 2.6, 4.7]) b.cyl([Math.cos(a) * (R + 0.04), y + 0.05, Math.sin(a) * (R + 0.04)], [Math.cos(a) * (R + 0.04), 0, Math.sin(a) * (R + 0.04)], 0.004, 0.004, 5, { cap0: false, cap1: false });
  if (on) b.emit(X_EMIT, col, 9); else b.mat(M.pPlastic, 0x9a978c); b.surf(48, 8, (u, v) => { const a = u * Math.PI * 2, t = v * Math.PI * 2, r = R + Math.cos(t) * 0.034; return [Math.cos(a) * r, y + Math.sin(t) * 0.034, Math.sin(a) * r]; }, { two: true });
  if (on) { b.lightRect([0, y - 0.05, 0], [q, 0, 0], [0, 0, q], [k[0] * I, k[1] * I, k[2] * I], 0, num(p, 'r', 11)); const u = I * 0.3; b.lightRect([0, y + 0.02, 0], [0, 0, q], [q, 0, 0], [k[0] * u, k[1] * u, k[2] * u], 0, 3.2).up(); }
});
defProp('square', (b, p) => {
  const l = num(p, 'l', 0.6), on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 8) * on * 1.7, col = LIGHT_COLORS[num(p, 'c', 1)], f = 0.026, y = -0.006;
  b.tess = 2; b.mat(M.pMetal, 0xf4f4ee);
  b.box(0, y, -l / 2 + f / 2, l, 0.012, f, { b: 0.002, skip: 'Y' }); b.box(0, y, l / 2 - f / 2, l, 0.012, f, { b: 0.002, skip: 'Y' });
  b.box(-l / 2 + f / 2, y, 0, f, 0.012, l - f * 2, { b: 0.002, skip: 'YzZ' }); b.box(l / 2 - f / 2, y, 0, f, 0.012, l - f * 2, { b: 0.002, skip: 'YzZ' });
  if (on) b.emit(X_PANEL, col, I * 0.7, fl); else b.mat(M.pPlastic, 0xb9b8ac);
  const a = l / 2 - f; b.quad([-a, -0.004, -a], [a, -0.004, -a], [a, -0.004, a], [-a, -0.004, a], [0, 0, 1, 1]);
  if (on) { const k = hex(col); b.lightRect([0, -0.01, 0], [a, 0, 0], [0, 0, a], [k[0] * I, k[1] * I, k[2] * I], fl, num(p, 'r', 10)); }
});
