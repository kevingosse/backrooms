/**
 * The door that goes round, see rotor.ts. The middle of its floor is at 0, and it is open towards -z.
 *
 * What stands still is made of pieces that are alike, so that the drum looks the same from inside however far it has been turned. Its
 * wings are built where they rest, and the vertex shader turns them. They are the only things here one can walk into, but that is not
 * decided by what they are made of either: see game/rotor.ts.
 */
import { TURN } from '../build/mb.ts';
import type { MB } from '../build/mb.ts';
import type { V3 } from '../core/math.ts';
import { M, X_EMIT, X_PANE } from '../world/mats.ts';
import { scrawl } from './props_drawn.ts';
import { defProp } from './registry.ts';
import { PIECE, ROTOR } from './rotor.ts';

const { r: R, high: H, gap, wing: W, thick: T } = ROTOR, RAD = Math.PI / 180, WOOD = 0xb06a45, DARK = 0x7d4a33, BRASS = 0xc99a4a, OLD = 0x9c7636, WARM = 0xffe6bd;
/** a piece of a cylinder that is seen from its middle, from angle a to e (degrees, 0 is -z, 90 is +x) */
function inner(b: MB, r: number, a: number, e: number, y0: number, y1: number, o: { n?: number; out?: boolean; /** the grain runs round it, and not up */ round?: boolean } = {}): void {
  const n = o.n ?? Math.max(1, Math.round(Math.abs(e - a) / 3)), m = Math.max(1, Math.round((y1 - y0) / 0.3)), s = o.out ? -1 : 1;
  b.surf(n, m, (u, v) => { const q = (s > 0 ? a + (e - a) * u : e + (a - e) * u) * RAD; return [Math.sin(q) * r, y0 + (y1 - y0) * v, -Math.cos(q) * r]; }, { uv: (u, v) => { const y = y0 + (y1 - y0) * v, l = (a + (e - a) * u) * RAD * r; return o.round ? [y, l] : [l, y]; } });
}
/** a flat piece of a ring, seen from above or from below */
function ring(b: MB, y: number, r0: number, r1: number, a: number, e: number, down = false, n = Math.max(1, Math.round((e - a) / 4)), m = Math.max(1, Math.round((r1 - r0) / 0.25))): void {
  b.surf(n, m, (u, v) => { const q = (down ? e + (a - e) * u : a + (e - a) * u) * RAD, r = r0 + (r1 - r0) * v; return [Math.sin(q) * r, y, -Math.cos(q) * r]; }, { uv: (u, v) => { const q = (down ? e + (a - e) * u : a + (e - a) * u) * RAD, r = r0 + (r1 - r0) * v; return [Math.sin(q) * r, -Math.cos(q) * r]; } });
}
/** the edge of something that is let into the wall, along the wall (at height y) or up the wall (at angle a). d: which way it looks */
function lip(b: MB, y: number, a: number, e: number, up: boolean): void { ring(b, y, R, R + 0.012, a, e, !up, undefined, 1); }
function cheek(b: MB, a: number, y0: number, y1: number, d: number): void { const q = a * RAD, p = (r: number, y: number): V3 => [Math.sin(q) * r, y, -Math.cos(q) * r], i = R, o = R + 0.012; if (d > 0) b.quad(p(i, y0), p(o, y0), p(o, y1), p(i, y1), [0, y0, 0.012, y1], 0.4); else b.quad(p(o, y0), p(i, y0), p(i, y1), p(o, y1), [0, y0, 0.012, y1], 0.4); }

/** the wall inside: one of its pieces. Nothing sticks out of it, or the wings would not get past */
defProp('rotorwall', (b) => {
  const e = PIECE / 2, k = e - 1.5, rows: [number, number][] = [[0.2, 0.86], [1.0, H - 0.13]]; b.tess = 0.35; b.mat(M.pWood, WOOD);
  let y = 0.1; for (const [y0, y1] of rows) { inner(b, R, -e, e, y, y0, { round: true }); for (const [a, c] of [[-e, -k], [k, e]]) inner(b, R, a, c, y0, y1, { n: 1 }); y = y1; } inner(b, R, -e, e, y, H, { round: true });
  for (const [y0, y1] of rows) { b.mat(M.pWood, DARK); inner(b, R + 0.012, -k, k, y0, y1); b.mat(M.pWood, WOOD); lip(b, y0, -k, k, true); lip(b, y1, -k, k, false); cheek(b, -k, y0, y1, 1); cheek(b, k, y0, y1, -1); }
  b.mat(M.pMetal, OLD); inner(b, R - 0.0006, -e, e, 0.93, 0.945, { round: true }); b.mat(M.pMetal, 0x3a2c1c); inner(b, R, -e, e, 0, 0.1, { round: true });
  b.occBox(0, H / 2, -(R + 0.035), 2 * Math.tan((e + 0.8) * RAD) * (R + 0.01), H, 0.05);
});
/** a quarter of its floor: a mat, and brass around it and between it and the next quarter */
defProp('rotorfloor', (b) => {
  b.tess = 0.3; const y = 0.009; b.mat(M.carpetDark, 0xb9a48c); ring(b, y, 0.03, 1.02, -45, 45, false, 18, 5); b.mat(M.pMetal, BRASS); ring(b, y + 0.002, 1.02, 1.045, -45, 45, false, 18, 1); b.mat(M.pMetal, 0x4a3a26); ring(b, y, 1.045, R + 0.014, -45, 45, false, 18, 1);
  b.mat(M.pMetal, BRASS); b.push(0, 0, 0, -45); b.quad([-0.005, y + 0.003, -0.05], [0.005, y + 0.003, -0.05], [0.005, y + 0.003, -1.02], [-0.005, y + 0.003, -1.02]); b.pop();
});
/** a quarter of its ceiling, and a lamp in it */
defProp('rotortop', (b) => {
  b.tess = 0.3; const z = -0.6; b.mat(M.pPaint, 0xf0e4c8); ring(b, H, 0.03, 0.9, -45, 45, true, 18, 4); b.mat(M.pWood, WOOD); ring(b, H - 0.001, 0.9, R + 0.014, -45, 45, true, 18, 1); b.mat(M.pMetal, BRASS); ring(b, H - 0.003, 0.885, 0.905, -45, 45, true, 18, 1);
  b.mat(M.pMetal, BRASS).surf(28, 5, (u, v) => { const a = u * 2 * Math.PI, q = v * Math.PI, r = 0.098 + 0.014 * Math.cos(q); return [Math.sin(a) * r, H - 0.002 - 0.011 * Math.sin(q), z - Math.cos(a) * r]; }, { uv: [0.6, 0.05] });
  b.emit(X_EMIT, WARM, 5.5).surf(28, 4, (u, v) => { const a = -u * 2 * Math.PI, r = 0.0012 + 0.092 * v; return [Math.sin(a) * r, H - 0.012 * (1 - v * v) - 0.003, z - Math.cos(a) * r]; }, { uv: () => [0.5, 0.5] });
  b.lightRect([0, H - 0.03, z], [0.08, 0, 0], [0, 0, 0.08], [60, 50, 34], 0, 5);
});

/** One of its wings, from the post in the middle to the wall. It is a part of the post as well */
defProp('rotorwing', (b, _p, r) => {
  b.part = TURN; b.tess = 0.3; const y0 = 0.024, y1 = H - 0.022, i = 0.05, o = W - 0.012, h = T / 2, s0 = 0.085, s1 = 0.09, low = 0.36, top = 0.11, g0 = i + s0, g1 = o - s1, mid = (y0 + y1) / 2;
  // the post, a quarter of it
  b.mat(M.pMetal, OLD); inner(b, 0.055, -45, 45, 0.012, H - 0.003, { n: 8, out: true });
  // what holds the pane
  b.mat(M.pWood, WOOD); b.box(0, mid, -(i + g0) / 2, T, y1 - y0, s0, { b: 0.004, grain: 'y' }).box(0, mid, -(g1 + o) / 2, T, y1 - y0, s1, { b: 0.004, grain: 'y' }); const l = g1 - g0, c = -(g0 + g1) / 2; b.box(0, y1 - top / 2, c, T, top, l + 0.004, { b: 0.003, grain: 'z' }).box(0, y0 + low / 2, c, T, low, l + 0.004, { b: 0.003, grain: 'z' });
  // the pane, and the beading around it
  const a0 = y0 + low, a1 = y1 - top; for (const s of [-1, 1]) {
    const x = s * 0.007; b.mat(X_PANE, 0xffffff); if (s > 0) b.quad([x, a0, -g0], [x, a0, -g1], [x, a1, -g1], [x, a1, -g0], [0, 0, l, a1 - a0], 0.16); else b.quad([x, a0, -g1], [x, a0, -g0], [x, a1, -g0], [x, a1, -g1], [l, 0, 0, a1 - a0], 0.16);
    b.mat(M.pWood, DARK); const e = 0.012, X = s * 0.0135; b.box(X, (a0 + a1) / 2, -(g0 + e / 2), 0.014, a1 - a0, e, { b: 0.004 }).box(X, (a0 + a1) / 2, -(g1 - e / 2), 0.014, a1 - a0, e, { b: 0.004 }).box(X, a0 + e / 2, c, 0.014, e, l - 2 * e, { b: 0.004 }).box(X, a1 - e / 2, c, 0.014, e, l - 2 * e, { b: 0.004 });
    // where people kick it, and where they push
    b.mat(M.pMetal, BRASS).box(s * (h + 0.0012), y0 + 0.14, c, 0.0026, 0.22, l + 0.12, { b: 0.0008, skip: s > 0 ? 'x' : 'X', grain: 'z' }); for (const q of [-1, 1]) for (const w of [0.04, 0.24]) b.mat(M.pMetal, OLD).cyl([s * (h + 0.0024), y0 + w, c + q * (l / 2 + 0.045)], [s * (h + 0.0044), y0 + w, c + q * (l / 2 + 0.045)], 0.005, 0.004, 8);
    const Y = 1.02, D = s * (h + 0.05); b.mat(M.pMetal, BRASS).tube([[D, Y, -(i + s0 * 0.5)], [D, Y, -(o - s1 * 0.5)]], 0.0125, 12); for (const z of [i + s0 * 0.5, o - s1 * 0.5]) b.tube([[s * h, Y, -z], [D, Y, -z]], 0.009, 8).cyl([s * (h - 0.001), Y, -z], [s * (h + 0.006), Y, -z], 0.026, 0.023, 16).sphere(D, Y, -z, 0.0165, 0.0165, 0.0165, 10);
    const pw = 0.2, X1 = D + s * 0.0135; b.mat(M.pMetal, OLD).box(X1, Y, c, 0.004, 0.064, pw, { b: 0.0015, grain: 'z' });
    // for whoever pushes this side it says so. On the other one they have only copied what they had seen from there
    scrawl(b, r, 'PUSH', [X1 + s * 0.0024, Y, c], s > 0 ? [0, 0, -1] : [0, 0, 1], [0, 1, 0], 0.038, 0x1a1209, s < 0);
  }
  // and at the height of their eyes, in the glass
  for (const s of [-1, 1]) scrawl(b, r, 'KEEP GOING', [s * 0.0078, (a0 + a1) / 2 + 0.41, c], s > 0 ? [0, 0, -1] : [0, 0, 1], [0, 1, 0], 0.05, 0x2c2e2a, s < 0);
  // brushes: they are what one hears
  b.mat(M.pFabric, 0x1c1a18); b.box(0, (y0 + H) / 2 - 0.01, -(o + 0.006), 0.016, y1 - y0 + 0.02, 0.014, { b: 0.003 }).box(0, 0.017, -(i + o) / 2, 0.014, 0.014, o - i, { b: 0.002 }).box(0, H - 0.012, -(i + o) / 2, 0.014, 0.02, o - i, { b: 0.002 });
  // wherever it has been turned to, it is there for whoever sees any of the four cells they go round in
  for (const [x, z] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) b.haze(x * 0.8485, z * 0.8485);
});

/** what one sees of it from outside */
defProp('rotorfront', (b) => {
  b.tess = 0.4; const x0 = Math.sin(gap * RAD) * R, z0 = -Math.cos(gap * RAD) * R, x1 = 0.715, F = -1.325, X = 1.27, top = 2.47, B = -1.2;
  // from where the wall of the drum ends out to the front
  b.mat(M.pWood, WOOD); b.quad([-x0, 0, z0 + 0.004], [-x1, 0, F], [-x1, H + 0.002, F], [-x0, H + 0.002, z0 + 0.004], [0, 0, 0.4, H]); b.quad([x1, 0, F], [x0, 0, z0 + 0.004], [x0, H + 0.002, z0 + 0.004], [x1, H + 0.002, F], [0, 0, 0.4, H]);
  b.mat(M.pMetal, BRASS); for (const s of [-1, 1]) b.cyl([s * (x0 + 0.004), 0.004, z0 - 0.006], [s * (x0 + 0.004), H, z0 - 0.006], 0.007, 0.007, 8, { cap0: false, cap1: false });
  // over the way in, and under it
  b.mat(M.pWood, WOOD).quad([-0.75, H + 0.0015, F], [0.75, H + 0.0015, F], [0.75, H + 0.0015, -0.84], [-0.75, H + 0.0015, -0.84], [0, 0, 1.5, 0.45]); b.mat(M.pMetal, 0x4a3a26).quad([0.75, 0.005, F], [-0.75, 0.005, F], [-0.75, 0.005, -0.84], [0.75, 0.005, -0.84], [0, 0, 1.5, 0.45]); b.mat(M.pMetal, BRASS).box(0, 0.004, F - 0.012, 2 * x1, 0.008, 0.03, { b: 0.002, skip: 'y', grain: 'x' });
  // beside it: something like columns, with panels in them
  for (const s of [-1, 1]) {
    const m = (s * (x1 + X)) / 2, w = X - x1; b.mat(M.pWood, WOOD).box(m, top / 2, (F + B) / 2, w, top, B - F, { b: 0.004, skip: 'Z', grain: 'y' }); b.mat(M.pWood, DARK).box(m, 0.09, F - 0.01, w + 0.02, 0.18, 0.024, { b: 0.004, skip: 'Z', grain: 'x' });
    for (const [y0, y1] of [[0.28, 0.9], [1.02, 2.1]]) { const q = 0.03, k = w / 2 - 0.09; b.mat(M.pWood, WOOD); for (const e of [-1, 1]) b.box(m + e * k, (y0 + y1) / 2, F - 0.006, q, y1 - y0, 0.016, { b: 0.005, skip: 'Z', grain: 'y' }); for (const y of [y0 + q / 2, y1 - q / 2]) b.box(m, y, F - 0.006, 2 * k - q, q, 0.016, { b: 0.005, skip: 'Z', grain: 'x' }); b.mat(M.pWood, DARK).box(m, (y0 + y1) / 2, F - 0.0015, 2 * k - q - 0.05, y1 - y0 - 2 * q - 0.05, 0.007, { b: 0.003, skip: 'Z', grain: 'y' }); }
  }
  // across the top, with what it says there. It says the same on the other side
  b.mat(M.pWood, WOOD).box(0, (H + top) / 2, (F + B) / 2 - 0.004, 2 * x1 + 0.01, top - H, B - F + 0.008, { b: 0.004, skip: 'Z', grain: 'x' }); b.mat(M.pWood, DARK).box(0, top + 0.02, F + 0.03, 2 * X + 0.09, 0.04, 0.16, { b: 0.006, skip: 'Z', grain: 'x' }).box(0, top - 0.012, F + 0.03, 2 * X + 0.04, 0.024, 0.11, { b: 0.005, skip: 'Z', grain: 'x' });
  b.mat(M.pMetal, BRASS); const y = (H + top) / 2 - 0.008, h = 0.115, f = F - 0.014, t = 0.02, box = (x: number, w: number): void => { b.box(x, y, f, w, h, 0.014, { b: 0.002, skip: 'Z', grain: 'y' }); }; box(0.075, t); box(0.012, t); box(-0.082, t); b.push(-0.035, y, f, 0, 0, -Math.atan2(0.094 - t, h) / RAD); b.box(0, 0, 0.0004, t, h * 1.16, 0.0132, { b: 0.002, skip: 'Z', grain: 'y' }); b.pop();
  // nobody gets past it, and no light either
  for (const s of [-1, 1]) { b.occBox((s * (x1 + X)) / 2 + s * 0.004, top / 2, -1.13, X - x1 - 0.02, top, 0.36, { light: false }); b.occBox((s * (x1 + X)) / 2 + s * 0.02, top / 2, -1.2, X - x1 - 0.06, top, 0.14, { solid: false }); } b.occBox(0, (H + top) / 2 + 0.03, -1.2, 2 * x1, top - H - 0.05, 0.14, { solid: false });
});
