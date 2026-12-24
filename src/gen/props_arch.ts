/** Architectural pieces that are not walls: columns, water, casings, vents, sockets. */
import { V3, hex } from '../core/math.ts';
import { M, MATS, X_EMIT, X_SKY } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { defProp, num } from './registry.ts';

/** the skirting board that goes with a wall. Paint reflects half of what its colour says */
const skirting = (m: number): number => MATS[m].skirtCol.reduce((a, v) => a * 256 + Math.round(255 * Math.pow(Math.min(1, v * 1.7), 1 / 2.2)), 0);
defProp('pillar', (b, p) => {
  const w = num(p, 'w', 0.5), h = num(p, 'h', 2.7), m = num(p, 'm', M.wpYellow), y0 = num(p, 'y0', 0), top = num(p, 'top', 0); // y0/top: gaps, for pillars that forgot to arrive
  b.tess = num(p, 't', 0.3); b.mat(m).tri();
  b.box(0, (y0 + h - top) / 2, 0, w, h - top - y0, w, { b: 0.004, skip: (y0 > 0 ? '' : 'y') + (top > 0 ? '' : 'Y') });
  if (y0 <= 0 && num(p, 'sk', 1) && MATS[m].skirt) { b.mat(M.pPaint, skirting(m)); const s = w + 0.024, k = MATS[m].skirt; b.box(0, k / 2, 0, s, k, s, { b: 0.006, skip: 'y' }); }
  b.occBox(0, (y0 + h - top) / 2, 0, w, h - top - y0, w, { solid: y0 < 1.7 });
});
defProp('roundcol', (b, p) => {
  const r = num(p, 'w', 0.5) / 2, h = num(p, 'h', 2.7), m = num(p, 'm', M.wpYellow), y0 = num(p, 'y0', 0), top = num(p, 'top', 0);
  b.tess = num(p, 't', 0.28); b.mat(m);
  b.cyl([0, y0, 0], [0, h - top, 0], r, r, 26, { cap0: y0 > 0, cap1: top > 0 });
  b.occCyl(0, 0, y0, h - top, r, { solid: y0 < 1.7 });
});
/** daylight in the ceiling: panes between white bars, seen from below. az: where the sun stands */
defProp('skylight', (b, p) => {
  const w = num(p, 'w', 2.4), l = num(p, 'l', 2.4), I = num(p, 'i', 7), sun = num(p, 's', 8), late = num(p, 'late', 0), sky: V3 = late ? [0.98, 0.93, 0.72] : [0.62, 0.8, 1], f = 0.07; b.tess = 3; // late: in the afternoon
  b.emit(X_SKY, late ? 0xfff6dc : 0xf4faff, I).quad([-w / 2, -0.02, -l / 2], [w / 2, -0.02, -l / 2], [w / 2, -0.02, l / 2], [-w / 2, -0.02, l / 2], [0, 0.12, 1, 0.42]);
  b.mat(M.pPaint, 0xeceeea); for (const s of [-1, 1]) { b.box((s * (w - f)) / 2, -0.06, 0, f, 0.12, l, { b: 0, skip: 'Y' }); b.box(0, -0.06, (s * (l - f)) / 2, w - f * 2, 0.12, f, { b: 0, skip: 'Y' }); }
  const nx = Math.max(1, Math.round(w / 0.8)), nz = Math.max(1, Math.round(l / 0.8)); for (let i = 1; i < nx; i++) b.box(-w / 2 + (i * w) / nx, -0.055, 0, 0.045, 0.09, l - f * 2, { b: 0, skip: 'YzZ' }); for (let i = 1; i < nz; i++) b.box(0, -0.05, -l / 2 + (i * l) / nz, w - f * 2, 0.08, 0.045, { b: 0, skip: 'YxX' });
  b.lightRect([0, -0.03, 0], [w / 2 - f, 0, 0], [0, 0, l / 2 - f], [sky[0] * I * 0.5, sky[1] * I * 0.5, sky[2] * I * 0.5], 0, num(p, 'r', 14)); if (sun) b.sun(num(p, 'az', 30), num(p, 'el', 56), [1.14 * sun, 0.95 * sun, 0.7 * sun], nx, nz);
});
/** a piece of a barrel of ceiling, from a to b across it. The middle of it touches the ceiling proper, the sides hang down to where the columns stand */
defProp('vault', (b, p) => {
  const w = num(p, 'w', 7.2), l = num(p, 'l', 2.4), h = num(p, 'h', 1.8), x0 = num(p, 'a', -3.6), x1 = num(p, 'b', 3.6), full = Math.PI * 0.5, y = (x: number): number => -h * (1 - Math.sqrt(Math.max(0, 1 - Math.pow((2 * x) / w, 2)))) - 0.004;
  const t0 = Math.asin(Math.max(-1, (2 * x0) / w)) / full, t1 = Math.asin(Math.min(1, (2 * x1) / w)) / full, m = Math.max(2, Math.round((t1 - t0) * 9)), xs = [x0, x0 + 0.1, ...Array.from({ length: m - 1 }, (_, i) => (w / 2) * Math.sin((t0 + ((t1 - t0) * (i + 1)) / m) * full)).filter((x) => x > x0 + 0.2 && x < x1 - 0.2), x1 - 0.1, x1], n = xs.length - 1, X = (i: number): number => xs[i]; // the outermost bit may be inside a wall, where it is dark
  b.mat(num(p, 'm', M.poolCeil)).tri(); const nor = (x: number): [number, number] => { const e = 0.02, k = x > w / 2 - 0.05 ? [-1, 0] : x < 0.05 - w / 2 ? [1, 0] : [(y(x + e) - y(x - e)) / (2 * e), -1], q = Math.hypot(k[0], k[1]); return [k[0] / q, k[1] / q]; };
  const zs = [0, 0.1, ...Array.from({ length: Math.max(1, Math.round(l / 0.8)) - 1 }, (_, i) => ((i + 1) * l) / Math.max(1, Math.round(l / 0.8))), l - 0.1, l], rows = zs.length - 1, base = b.verts; for (const j of zs) for (let i = 0; i <= n; i++) { const x = X(i), q = nor(x); b.v(x, y(x), j - l / 2, q[0], q[1], 0, x, j); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; b.t(k, k + 1, k + n + 2); b.t(k, k + n + 2, k + n + 1); }
  // where the next piece is missing one looks at its end, and at the side of it
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = X(i), c = X(i + 1), z = (s * l) / 2; if (s < 0) b.quad([c, y(c), z], [a, y(a), z], [a, 0, z], [c, 0, z], undefined, 9); else b.quad([a, y(a), z], [c, y(c), z], [c, 0, z], [a, 0, z], undefined, 9); }
  if (y(x0) < -0.02) b.quad([x0, y(x0), -l / 2], [x0, y(x0), l / 2], [x0, 0, l / 2], [x0, 0, -l / 2], undefined, 1.2); if (y(x1) < -0.02) b.quad([x1, y(x1), l / 2], [x1, y(x1), -l / 2], [x1, 0, -l / 2], [x1, 0, l / 2], undefined, 1.2);
  for (const s of [-1, 1]) if (Math.abs((s < 0 ? x0 : x1) - (s * w) / 2) < 0.01) { const e = s * (w / 2 - 0.26), q = (s * w) / 2; for (const [ax, ay, bx, by, nx, ny] of [[q, -h - 0.2, e, -h - 0.2, 0, -1], [e, -h - 0.2, e, -h + 0.16, -s, 0], [e, -h + 0.16, q, -h + 0.16, 0, 1]]) { const k0 = b.verts; for (const j of zs) { b.v(ax, ay, j - l / 2, nx, ny, 0, ax, j); b.v(bx, by, j - l / 2, nx, ny, 0, bx + by, j); } for (let j = 0; j < rows; j++) { const k = k0 + j * 2; if (s > 0) { b.t(k, k + 3, k + 1); b.t(k, k + 2, k + 3); } else { b.t(k, k + 1, k + 3); b.t(k, k + 3, k + 2); } } } }
  for (const s of [-1, 1]) if (Math.abs((s < 0 ? x0 : x1) - (s * w) / 2) < 0.01) b.occBox(s * (w / 2 - 0.2), -h * 0.38, 0, 0.4, h * 0.76, l, { solid: false }); // keeps the light of one bay out of the next but one
});
/** a wall right across, with a round hole one can walk through. y: how far the middle of the hole is above the floor; the wall itself goes on below that, to the bottom of whatever is there. A hole of less than a metre is only good for looking through */
defProp('ringwall', (b, p) => {
  const w = num(p, 'w', 7.2) / 2, h = num(p, 'h', 4.8), t = num(p, 't', 0.3) / 2, r = num(p, 'r', 2.6), y = num(p, 'y', 1.9), low = -1.3, m = num(p, 'm', M.poolWall), n = 44, rows = 4, full = 2 * Math.PI;
  const C = [Math.atan2(h - y, w), Math.PI - Math.atan2(h - y, w), Math.PI + Math.atan2(y - low, w), full - Math.atan2(y - low, w)], A: number[] = []; // rays from the middle of the hole, one of them into each corner
  for (let i = 0; i < 4; i++) { const a = i ? C[i - 1] : C[3] - full, k = Math.max(3, Math.round(((C[i] - a) / full) * n)); for (let j = 0; j < k; j++) A.push(a + ((C[i] - a) * j) / k); } A.push(C[3]); const W = A.length;
  b.mat(m).tri(); for (const s of [-1, 1]) {
    const k0 = b.verts; for (let j = 0; j <= rows; j++) for (const a of A) { const c = Math.cos(a), q = Math.sin(a), out = Math.min(w / Math.max(1e-6, Math.abs(c)), (q > 0 ? h - y : y - low) / Math.max(1e-6, Math.abs(q))), d = r + (out - r) * Math.pow(j / rows, 1.2); b.v(c * d, y + q * d, s * t, 0, 0, s, c * d, y + q * d); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < W - 1; i++) { const k = k0 + j * W + i; if (s < 0) { b.t(k, k + 1, k + W + 1); b.t(k, k + W + 1, k + W); } else { b.t(k, k + W + 1, k + 1); b.t(k, k + W, k + W + 1); } }
    b.quad([s * w, low, s * t], [s * w, low, -s * t], [s * w, h, -s * t], [s * w, h, s * t], undefined, 1.2);
  }
  const round = Math.max(1, Math.round((full * r) / 1.2)) * 1.2, k0 = b.verts; b.mat(m); for (const z of [-t, t]) for (const a of A) b.v(Math.cos(a) * r, y + Math.sin(a) * r, z, -Math.cos(a), -Math.sin(a), 0, (a / full) * round, z);
  for (let i = 0; i < W - 1; i++) { const k = k0 + i; b.t(k, k + W + 1, k + 1); b.t(k, k + W, k + W + 1); }
  const a = r > 1 ? Math.sqrt(Math.max(0.6, r * r - y * y)) - 0.3 : 0, H = h - low, my = (h + low) / 2; if (!a) b.occBox(0, my, 0, w * 2, H, t * 2, { light: false }); else for (const s of [-1, 1]) b.occBox((s * (w + a)) / 2, my, 0, w - a, H, t * 2, { light: false });
  b.occRing(0, my, 0, w * 2, H, t * 2, 0, y - my, r);
});
/** a column that shines where it meets the ceiling. It stands on whatever is below the floor */
defProp('glowcol', (b, p) => {
  const w = num(p, 'w', 0.8), h = num(p, 'h', 4), g = num(p, 'g', 0.16), m = num(p, 'm', M.poolWall), low = -1.3, I = num(p, 'i', 10), c = LIGHT_COLORS[num(p, 'c', 2)], k = hex(c);
  b.tess = 0.3; b.mat(m).tri().box(0, (h - g + low) / 2, 0, w, h - g - low, w, { b: 0.004, skip: 'yY' }); b.tess = 2; b.emit(X_EMIT, c, I).box(0, h - g / 2, 0, w + 0.03, g, w + 0.03, { b: 0, skip: 'Y' });
  b.occBox(0, (h - g - 0.3 + low) / 2, 0, w, h - g - 0.3 - low, w); const L = num(p, 'l', 5); b.lightSphere([0, h - g - 0.1, 0], w * 0.6, [k[0] * L, k[1] * L, k[2] * L], 0, num(p, 'reach', 11));
});
/** what a way between two pools is laid with: long tiles, and an edge on both sides one can feel with one's toes. l along the way, w across */
defProp('decking', (b, p) => {
  const l = num(p, 'l', 7.2), w = num(p, 'w', 3.6), n = Math.max(2, Math.round((w - 0.6) / 0.3)), e = 0.3, g = 0.007, y = 0.003; b.tess = 0.9;
  b.mat(M.pPaint, 0x8d9994); for (let i = 0; i <= n; i++) { const z = -w / 2 + e + ((w - e * 2) * i) / n; b.quad([-l / 2, y, z + g], [l / 2, y, z + g], [l / 2, y, z - g], [-l / 2, y, z - g]); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < n; j++) { const x = -l / 2 + ((i + (j & 1 ? 0.5 : 0)) * l) / 6, z = -w / 2 + e + ((w - e * 2) * j) / n; b.quad([x - g * 0.6, y, z + (w - e * 2) / n], [x + g * 0.6, y, z + (w - e * 2) / n], [x + g * 0.6, y, z], [x - g * 0.6, y, z], undefined, 2); }
  b.mat(M.poolWall).tri(); for (const s of [-1, 1]) b.box(0, -0.02, s * (w / 2 - e / 2 + 0.03), l, 0.08, e, { b: 0.012, skip: 'xXy', tess: 0.6 });
});
/** three steps, and at the top of them a wall. They stand in the water */
defProp('poolsteps', (b, p) => {
  const w = num(p, 'w', 1.9), n = num(p, 'n', 3), h = 0.17, d = 0.34, m = num(p, 'm', M.poolWall); b.tess = 0.3; b.mat(m).tri();
  for (let i = 0; i < n; i++) { const y1 = h * (i + 1), z = -d * (n - i); b.box(0, (y1 - 1.3) / 2, z / 2, w, y1 + 1.3, -z, { b: 0.006, skip: 'yZ' }); b.occBox(0, (y1 - 1.3) / 2, z / 2, w, y1 + 1.3, -z); }
});
/** door casing around a one-cell opening. Local x runs along the wall. */
defProp('casing', (b, p) => {
  const h = num(p, 'h', 2.1), w = num(p, 'w', 1.04), c = num(p, 'c', 0xd8cfae), t = 0.07, d = 0.17;
  b.tess = 0.5; b.mat(M.pPaint, c);
  for (const s of [-1, 1]) b.box(s * (w / 2 + t / 2 - 0.02), h / 2, 0, t, h, d + 0.03, { b: 0.006, skip: 'y' });
  b.box(0, h + t / 2 - 0.02, 0, w + t * 2 - 0.04, t, d + 0.03, { b: 0.006 });
});
/** metal carpet bar where two floors meet */
defProp('threshold', (b, p) => { const w = num(p, 'w', 1.04); b.tess = 2; b.mat(M.pMetal, 0xb8a878).box(0, 0.003, 0, w, 0.006, 0.05, { b: 0.002, skip: 'y' }); });

/** wall things: placed on the wall face, facing -z (into the room) */
defProp('socket', (b, p) => {
  b.tess = 1; const n = num(p, 'n', 1), c = num(p, 'c', 0xe8e2cf); const slot = (x: number, y: number, w: number, h: number) => b.quad([x + w / 2, y - h / 2, -0.0083], [x - w / 2, y - h / 2, -0.0083], [x - w / 2, y + h / 2, -0.0083], [x + w / 2, y + h / 2, -0.0083]);
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.09; b.mat(M.pPlastic, c).box(x, 0, -0.004, 0.072, 0.115, 0.008, { b: 0.002, skip: 'Z' }); b.mat(M.pPlastic, 0x2a2722); for (const s of [-1, 1]) { slot(x - 0.008, s * 0.026 + 0.004, 0.0035, 0.012); slot(x + 0.008, s * 0.026 + 0.004, 0.0035, 0.012); slot(x, s * 0.026 - 0.009, 0.005, 0.005); } }
});
defProp('switch', (b, p) => {
  b.tess = 1; const n = num(p, 'n', 1);
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.05; b.mat(M.pPlastic, 0xe8e2cf); if (i === 0) b.box(0, 0, -0.004, 0.03 + n * 0.05, 0.115, 0.008, { b: 0.002, skip: 'Z' }); b.push(x, 0, -0.01, 0, (i * 37 + num(p, 'k', 0)) % 2 ? 9 : -9).box(0, 0, 0, 0.022, 0.048, 0.01, { b: 0.001 }).pop(); }
});
defProp('vent', (b, p) => {
  const w = num(p, 'w', 0.5), h = num(p, 'h', 0.3), n = Math.max(3, Math.round(h / 0.03)); b.tess = 1;
  b.mat(M.pPlastic, 0x11100e).quad([-w / 2, -h / 2, -0.002], [-w / 2, h / 2, -0.002], [w / 2, h / 2, -0.002], [w / 2, -h / 2, -0.002]);
  b.mat(M.pMetal, 0xddd6c0); const f = 0.025;
  b.box(0, h / 2, -0.008, w + f * 2, f, 0.016, { b: 0.003 }); b.box(0, -h / 2, -0.008, w + f * 2, f, 0.016, { b: 0.003 }); b.box(-w / 2, 0, -0.008, f, h, 0.016, { b: 0.003 }); b.box(w / 2, 0, -0.008, f, h, 0.016, { b: 0.003 });
  for (let i = 0; i < n; i++) { b.push(0, -h / 2 + (i + 0.5) * (h / n), -0.008, 0, 40).box(0, 0, 0, w, 0.0025, 0.018, { b: 0 }).pop(); }
});
/** square air diffuser in the ceiling grid */
defProp('diffuser', (b) => {
  b.tess = 1; b.mat(M.pMetal, 0xe9e6da); for (let i = 0; i < 4; i++) { const r = 0.29 - i * 0.07, y = -0.004 - i * 0.004; for (let q = 0; q < 4; q++) b.push(0, y, 0, q * 90).box(0, 0, -r + 0.015, r * 2, 0.004, 0.03, { b: 0 }).pop(); }
  b.mat(M.pPlastic, 0x1a1916).quad([-0.29, -0.001, -0.29], [0.29, -0.001, -0.29], [0.29, -0.001, 0.29], [-0.29, -0.001, 0.29]);
});
/** a piece of rail along a wall, to be sheared (gx). a, b: it begins or ends here, u: which end is the upper one */
defProp('handrail', (b, p) => {
  const l = num(p, 'l', 1.2), m = num(p, 'm', M.pMetal), c = num(p, 'c', 0xd6dadc), u = num(p, 'u', 1), z = -0.078, r = 0.021, x0 = -l / 2 + ((u > 0 ? num(p, 'a', 0) : num(p, 'b', 0)) ? 0.06 : 0), x1 = l / 2 - ((u > 0 ? num(p, 'b', 0) : num(p, 'a', 0)) ? 0.06 : 0);
  b.tess = 0.3; b.mat(m, c).cyl([x0, 0, z], [x1, 0, z], r, r, 12, { cap0: x0 > -l / 2, cap1: x1 < l / 2 }); if (x0 > -l / 2) b.cyl([x0 + r, 0, z], [x0 + r, 0, -0.002], r, r, 10); if (x1 < l / 2) b.cyl([x1 - r, 0, z], [x1 - r, 0, -0.002], r, r, 10);
  b.mat(M.pMetal, 0x8c8e90).cyl([0, -0.062, -0.002], [0, -0.062, -0.012], 0.028, 0.028, 12).tube([[0, -0.062, -0.01], [0, -0.062, z], [0, -0.018, z]], 0.007, 6);
});
/** the same on top of a low wall, along x. y = 0 is where that wall ends */
defProp('caprail', (b, p) => {
  const l = num(p, 'l', 1.2), r = 0.021, y = 0.27; b.tess = 0.3; b.mat(num(p, 'm', M.pMetal), num(p, 'c', 0xd6dadc)).cyl([-l / 2, y, 0], [l / 2, y, 0], r, r, 12); b.mat(M.pMetal, 0x8c8e90).cyl([0, 0, 0], [0, y - 0.015, 0], 0.011, 0.011, 8, { cap0: false, cap1: false }).cyl([0, 0, 0], [0, 0.006, 0], 0.03, 0.03, 14, { cap0: false });
});
defProp('sprinkler', (b) => { b.tess = 1; b.mat(M.pMetal, 0xd9d9d9).cyl([0, 0, 0], [0, -0.004, 0], 0.035, 0.035, 14).cyl([0, 0, 0], [0, -0.05, 0], 0.008, 0.008, 8).cyl([0, -0.05, 0], [0, -0.054, 0], 0.02, 0.02, 12); });
defProp('smoke', (b) => { b.tess = 1; b.mat(M.pPlastic, 0xece8dc).lathe(0, 0, [[0.002, -0.045], [0.035, -0.043], [0.055, -0.03], [0.065, -0.012], [0.068, 0]], 18); b.emit(200, 0xff2a18, 2).sphere(0.04, -0.041, 0, 0.004, 0.003, 0.004, 6); });
/** exposed pipe run along x */
defProp('pipe', (b, p) => {
  const l = num(p, 'l', 2.4), r = num(p, 'r', 0.05), c = num(p, 'c', 0x9a9a94); b.tess = 0.6; b.mat(M.pMetal, c).cyl([-l / 2, 0, 0], [l / 2, 0, 0], r, r, 12, { cap0: false, cap1: false });
  const n = Math.max(1, Math.round(l / 1.2)); for (let i = 0; i < n; i++) { const x = -l / 2 + (i + 0.5) * (l / n); b.mat(M.pMetal, 0x6a6a66).cyl([x - 0.02, 0, 0], [x + 0.02, 0, 0], r + 0.012, r + 0.012, 12); if (num(p, 'hang', 1)) b.cyl([x, r, 0], [x, r + num(p, 'drop', 0.15), 0], 0.005, 0.005, 5, { cap0: false, cap1: false } as { cap0: boolean; cap1: boolean }); }
});
export type { V3 };
