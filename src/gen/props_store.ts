/** What there is where things are kept that are not needed at the moment: doors that roll up, what is written on them, and what goes from one to the next. */
import type { MB } from '../build/mb.ts';
import { M, X_EMIT, X_SHADE } from '../world/mats.ts';
import { LINEN, cover, heap } from './dust.ts';
import { spread, strokes } from '../world/words.ts';
import { PROPS, defProp, num } from './registry.ts';

type P2 = [number, number];
/** round off where a line turns. few: a corner less is enough */
function turned(p: P2[], few: boolean): P2[] {
  const n = p.length, shut = n > 2 && p[0][0] === p[n - 1][0] && p[0][1] === p[n - 1][1], o: P2[] = []; if (!shut) o.push(p[0]);
  for (let i = shut ? 0 : 1; i < n - 1; i++) {
    const a = p[i ? i - 1 : n - 2], b = p[i], c = p[i + 1], u = Math.hypot(a[0] - b[0], a[1] - b[1]), v = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(few ? 0.5 : 0.95, u * 0.5, v * 0.5), s: P2 = [b[0] + ((a[0] - b[0]) / u) * r, b[1] + ((a[1] - b[1]) / u) * r], e: P2 = [b[0] + ((c[0] - b[0]) / v) * r, b[1] + ((c[1] - b[1]) / v) * r];
    if (few) o.push(s, e); else for (let k = 0; k < 5; k++) { const t = k / 4, q = 1 - t; o.push([q * q * s[0] + 2 * q * t * b[0] + t * t * e[0], q * q * s[1] + 2 * q * t * b[1] + t * t * e[1]]); }
  }
  if (shut) o.push(o[0]); else o.push(p[n - 1]); return o.filter((q, i) => !i || Math.hypot(q[0] - o[i - 1][0], q[1] - o[i - 1][1]) > 1e-4);
}
/** where somebody cuts them out of sheet metal they are not quite what they are in handwriting. As in words.ts */
const CUT: Record<string, [number, number][][]> = {
  A: [[[0, 0], [0, 4.6], [1.2, 6], [2.8, 6], [4, 4.6], [4, 0]], [[0, 2.6], [4, 2.6]]],
  8: [[[1, 6], [0, 5], [0, 4], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6]], [[1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
};
/** Painted on with a stencil: every stroke is as wide as every other (k: of the height h). On something that faces -z, with its middle at x, y */
export function stencil(b: MB, t: string, x: number, y: number, z: number, h: number, color: number, k = 0.155): void {
  const { at, w } = spread(t), u = h / 6, e = (h * k) / 2; b.mat(M.pPaint, color);
  for (let i = 0; i < t.length; i++) for (const s of CUT[t[i]] ?? strokes(t[i]).map((q) => q.pts)) {
    const p = turned(s, h < 0.5).map(([a, c]): P2 => [x + (w / 2 - at[i]) * h - (a - 2) * u * 0.86, y + (c - 3) * u * (1 - k * 0.9)]), n = p.length, shut = Math.hypot(p[0][0] - p[n - 1][0], p[0][1] - p[n - 1][1]) < 1e-5, first = b.verts;
    for (let j = 0; j < n; j++) {
      const a = j ? p[j - 1] : shut ? p[n - 2] : null, c = j < n - 1 ? p[j + 1] : shut ? p[1] : null, q = p[j], d = (m: P2, o: P2): P2 => { const L = Math.hypot(o[0] - m[0], o[1] - m[1]) || 1; return [(o[0] - m[0]) / L, (o[1] - m[1]) / L]; };
      const f = a ? d(a, q) : d(q, c!), g = c ? d(q, c) : f; let nx = -(f[1] + g[1]), ny = f[0] + g[0]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L; const m = e / Math.max(0.5, nx * -g[1] + ny * g[0]), over = a && c ? 0 : a ? e * 0.9 : -e * 0.9; // the ends are square, and a little longer
      for (const s of [1, -1]) { const X = q[0] + s * nx * m + g[0] * over, Y = q[1] + s * ny * m + g[1] * over; b.v(X, Y, z, 0, 0, -1, X, Y); }
    }
    for (let j = 0; j + 1 < n; j++) { const a = first + j * 2; b.t(a, a + 2, a + 3); b.t(a, a + 3, a + 1); }
  }
}
/** a shadow along an edge, darkest at the first two corners */
const edge = (b: MB, a: [number, number, number], c: [number, number, number], d: [number, number, number], e: [number, number, number], k: number): void => { b.emit(X_SHADE, 0x000000, k).quad(a, c, d, e, [0.5, 0.5, 0.5, 1], 9); };

/** how far below the floor there is light that nobody needs yet (m), see game/kept.ts */
export const SINK = 0.04;
/** how thick the posts between two doors are, as far as they belong to one of them, and how far they stand out from the wall */
export const POST = 0.08, OUT = 0.07;
/**
 * A door that rolls up, and all of the wall above it. On a wall it is shut for good. n: how many cells wide it is. H: up to the ceiling. up: how far it is open (cm). two: there is something behind it, so it has another side. tw: what is written above it is as large as this word would be.
 * t: what is written on top. s: what is written on it. lock: 1 there is a padlock on it
 */
defProp('rolldoor', (b, p) => {
  const n = num(p, 'n', 2), W = n * 1.2, e = W / 2 - POST, h = num(p, 'h', n > 1 ? 2.25 : 2.1), H = num(p, 'H', 2.85), c = num(p, 'c', 0xd8601c), up = num(p, 'up', 0) / 100, two = num(p, 'two', 0), white = 0xdcdfdd, z = -0.028, bar = 0x9fa5a6, O = OUT + 0.012, k = 0.004; b.tess = 0.6;
  b.mat(M.pPaint, white); /* there are so many of them that every corner counts */ const flat = (q: (u: number, v: number) => [number, number, number], nu: number, nv: number): unknown => b.surf(nu, nv, q);
  for (const s of [-1, 1]) for (const [x0, z0, x1, z1] of [[e, 0, e, -OUT + k], [e, -OUT + k, e + k, -OUT], [e + k, -OUT, e + POST - k, -OUT], [e + POST - k, -OUT, e + POST, -OUT + k], [e + POST, -OUT + k, e + POST, 0]]) flat(s > 0 ? (u, v) => [x1 + (x0 - x1) * u, v * h, z1 + (z0 - z1) * u] : (u, v) => [-(x0 + (x1 - x0) * u), v * h, z0 + (z1 - z0) * u], 1, 1);
  for (const [y0, z0, y1, z1, m] of [[h, 0, h, -O + k, 1], [h, -O + k, h + k, -O, 1], [h + k, -O, H, -O, 2]]) flat((u, v) => [W / 2 - u * W, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v], n * 2, m); // what it disappears in
  for (const s of [-1, 1]) { const x = (s * W) / 2; if (s > 0) b.quad([x, h, 0], [x, H, 0], [x, H, -O], [x, h, -O], undefined, 9); else b.quad([x, h, -O], [x, H, -O], [x, H, 0], [x, h, 0], undefined, 9); }
  b.mat(M.pPlastic, 0x1b1d1e); for (const s of [-1, 1]) b.quad([s * e + 0.011, 0.002, z + 0.006], [s * e - 0.011, 0.002, z + 0.006], [s * e - 0.011, h, z + 0.006], [s * e + 0.011, h, z + 0.006], undefined, 9); // the rails it runs in
  const from = b.verts, y0 = up + 0.045, y1 = Math.max(h, y0 + 0.02), f = (y: number) => (u: number, v: number): [number, number, number] => [(0.5 - u) * 2 * (e - 0.004), y + v * (y1 - y), z], m = Math.max(1, Math.ceil((y1 - y0) / 0.5)), uv = (u: number, v: number): [number, number] => [y0 - up + v * (y1 - y0) + 0.037, u * W];
  b.mat(M.ribWall, c).surf(n * 3, m, f(y0), { uv }); if (two) b.surf(n * 3, m, (u, v) => [(u - 0.5) * 2 * (e - 0.004), y0 + v * (y1 - y0), z + 0.012], { uv });
  const box = (x: number, y: number, q: number, sx: number, sy: number, sz: number, skip = 'Z'): unknown => b.box(x, y, q, sx, sy, sz, { b: 0, skip });
  b.mat(M.pPaint, bar); box(0, up + 0.034, z - 0.004, 2 * e - 0.016, 0.046, 0.034, two ? 'xX' : 'xXZ'); b.mat(M.pPlastic, 0x191a1b); box(0, up + 0.007, z - 0.004, 2 * e - 0.016, 0.012, 0.022, 'xXyYZ');
  { const x = -e + 0.21, y = up + 0.92; if (y < h - 0.08) { // the bolt, on the right. It goes into the post
    b.mat(M.pPaint, 0xc3c7c6); box(x, y, z - 0.007, 0.26, 0.075, 0.006); b.mat(M.pMetal, 0xb9bdbc); box(x - 0.06, y, z - 0.018, 0.33, 0.028, 0.012); for (const q of [-0.1, 0.06]) box(x + q, y, z - 0.02, 0.026, 0.05, 0.022);
    if (num(p, 'lock', 0)) { b.mat(M.pMetal, 0x8f9496).tube([[x + 0.044, y - 0.055, z - 0.034], [x + 0.045, y - 0.01, z - 0.034], [x + 0.064, y + 0.012, z - 0.034], [x + 0.083, y - 0.01, z - 0.034], [x + 0.084, y - 0.055, z - 0.034]], 0.0042, 5); b.mat(M.pPaint, 0xb0893c); box(x + 0.064, y - 0.076, z - 0.034, 0.056, 0.05, 0.022, ''); } } }
  b.mat(M.pPlastic, 0x26292a); box(0, up + 0.13, z - 0.012, 0.16, 0.022, 0.026); // to pull it down with
  b.loose(from);
  edge(b, [e, h, z - 0.0035], [-e, h, z - 0.0035], [-e, h - 0.16, z - 0.0035], [e, h - 0.16, z - 0.0035], 9); for (const s of [-1, 1]) { const x = s * e, q = s * (e - 0.06); if (s > 0) edge(b, [x, 0.03, z - 0.0032], [x, h, z - 0.0032], [q, h, z - 0.0032], [q, 0.03, z - 0.0032], 7); else edge(b, [x, h, z - 0.0032], [x, 0.03, z - 0.0032], [q, 0.03, z - 0.0032], [q, h, z - 0.0032], 7); }
  if (p.t != null && p.t !== '') { const t = String(p.t), w = spread(String(p.tw ?? t)).w, k = Math.min(0.27, (H - h) * 0.56, (2 * e - 0.1) / w); stencil(b, t, 0, (h + H) / 2 + 0.005, -O - 0.0025, k, c === 0xe2b31a ? 0x2b2d2e : c); }
  if (p.s != null && p.s !== '') { const t = String(p.s), w = spread(t).w, k = Math.min(0.2, (2 * e - 0.24) / w); stencil(b, t, 0, up + 1.52, z - 0.0035, k, c === 0xe2b31a ? 0x2b2d2e : 0xeceeea); }
  b.mat(M.pMetal, 0x9b9fa0); box(0, 0.0035, z - 0.004, 2 * e, 0.007, 0.06, 'xXyZ');
  for (const s of [-1, 1]) b.occBox(s * (e + POST / 2), h / 2, -OUT / 2, POST, h, OUT, { light: false }); b.occBox(0, (h + H) / 2, -OUT / 2, W, H - h, OUT, { light: false }); if (!up && !two) b.occBox(0, h / 2, -0.016, 2 * e, h, 0.03, { light: false });
});
/** what it is rolled up on, seen from inside: above the opening, on two plates. Origin at the wall, on the floor in the middle of the opening */
defProp('rolldrum', (b, p) => {
  const n = num(p, 'n', 2), W = n * 1.2 - 0.14, h = num(p, 'h', 2.25), H = num(p, 'H', 9), c = num(p, 'c', 0xd8601c), R = H - h < 0.36 ? 0.12 : 0.165, y = Math.min(h + 0.19, H - R - 0.01), z = -0.2, T = Math.PI * 2; b.tess = 0.5;
  b.mat(M.ribWall, c).surf(28, n * 3, (u, v) => [(v - 0.5) * (W - 0.1), y - Math.cos(u * T) * R, z - Math.sin(u * T) * R], { uv: (u, v) => [u * T * R, v * W] }); b.mat(M.pMetal, 0x8b9193); for (const s of [-1, 1]) b.box(s * (W / 2 - 0.03), y, z + 0.02, 0.006, 0.4, 0.38, { b: 0.0015 }).cyl([s * (W / 2 - 0.05), y, z], [s * (W / 2 - 0.02), y, z], 0.03, 0.03, 10);
  const x = W / 2 - 0.09, k: [number, number, number][] = [[x, y - 0.14, z - 0.05], [x, 1.02, -0.05], [x, 0.98, -0.065], [x, 1.02, -0.08], [x, y - 0.14, z + 0.03]]; b.mat(M.pMetal, 0xa9aeb0).tube(k, 0.0042, 5); b.occBox(0, y, z, W, 0.36, 0.36, { solid: false });
});
/** The same door from inside, once it has been pulled down, with what it was rolled up on above it. Origin as for 'rolldrum'. There is light under it as long as somebody is out there: until it is needed it lies below the floor, see game/kept.ts */
defProp('rollback', (b, p, r) => {
  const n = num(p, 'n', 2), h = num(p, 'h', 2.25), c = num(p, 'c', 0xd8601c), W = n * 1.2 - 0.2, z = -0.016; PROPS.rolldrum(b, p, r); b.tess = 0.5; const box = (x: number, y: number, q: number, sx: number, sy: number, sz: number, skip = 'Z'): unknown => b.box(x, y, q, sx, sy, sz, { b: 0.002, skip });
  b.mat(M.ribWall, c).surf(n * 4, 5, (u, v) => [(0.5 - u) * W, 0.055 + v * (h - 0.02), z], { uv: (u, v) => [0.055 + v * (h - 0.02) + 0.037, u * W] });
  b.mat(M.pPaint, 0x9fa5a6); for (const s of [-1, 1]) { box(s * (W / 2 + 0.022), (h + 0.06) / 2, -0.024, 0.056, h + 0.06, 0.046, 'yZ'); box(s * (W / 2 - 0.006), (h + 0.06) / 2, -0.041, 0.03, h + 0.06, 0.012, 'yZ'); for (const y of [0.25, 1.1, 1.95]) b.mat(M.pMetal, 0x8b9193).cyl([s * (W / 2 + 0.032), y, -0.047], [s * (W / 2 + 0.032), y, -0.053], 0.009, 0.008, 8).mat(M.pPaint, 0x9fa5a6); }
  box(0, 0.045, z - 0.012, W - 0.03, 0.056, 0.036, 'xXZ'); b.mat(M.pPlastic, 0x060606).quad([W / 2, 0, z], [-W / 2, 0, z], [-W / 2, 0.02, z], [W / 2, 0.02, z], undefined, 9); // a gap. The floor out there is not quite level either
  b.mat(M.pPlastic, 0x26292a).box(0, 0.16, z - 0.018, 0.16, 0.024, 0.03, { b: 0.004, skip: 'Z' }); { const x = W / 2 - 0.19, y = 0.975; b.mat(M.pMetal, 0xb9bdbc); box(x, y, z - 0.012, 0.2, 0.05, 0.008); box(x + 0.05, y, z - 0.02, 0.02, 0.07, 0.014); } // on this side there is nothing to open it with
  edge(b, [W / 2, h, z - 0.004], [-W / 2, h, z - 0.004], [-W / 2, h - 0.22, z - 0.004], [W / 2, h - 0.22, z - 0.004], 9);
  const from = b.verts, e = W / 2 - 0.02; b.emit(X_EMIT, 0xe6efff, 7).quad([e, 0.003 - SINK, z - 0.0305], [-e, 0.003 - SINK, z - 0.0305], [-e, 0.0165 - SINK, z - 0.0305], [e, 0.0165 - SINK, z - 0.0305], undefined, 9);
  b.loose(from);
  b.occBox(0, h / 2, -0.03, W + 0.1, h, 0.05, { light: false });
});
/** what everything is moved on. k: 0 nothing, 1 boxes, 2 a door, 3 a plant that comes along */
defProp('trolley', (b, p, r) => {
  const L = 1.16, W = 0.62, k = num(p, 'k', 0); b.tess = 0.3; b.mat(M.pPaint, 0x2f3b45).box(0, 0.2, 0, W, 0.035, L, { b: 0.008 }); b.mat(M.pPlastic, 0x1c1d1f).box(0, 0.2205, 0, W - 0.05, 0.007, L - 0.05, { b: 0.002, skip: 'y' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (W / 2 - 0.09), z = sz * (L / 2 - 0.13), a = r.range(-1, 1), wx = Math.cos(a) * 0.017, wz = Math.sin(a) * 0.017; b.mat(M.pMetal, 0x9ea3a5).box(x, 0.167, z, 0.07, 0.03, 0.07, { b: 0.003 }); b.mat(M.pPlastic, 0x26282a).cyl([x - wx, 0.075, z - wz], [x + wx, 0.075, z + wz], 0.075, 0.075, 18); }
  b.mat(M.pMetal, 0xb4b9bb).tube([[-W / 2 + 0.05, 0.21, L / 2 - 0.04], [-W / 2 + 0.05, 0.88, L / 2 + 0.03], [-W / 2 + 0.1, 0.96, L / 2 + 0.045], [W / 2 - 0.1, 0.96, L / 2 + 0.045], [W / 2 - 0.05, 0.88, L / 2 + 0.03], [W / 2 - 0.05, 0.21, L / 2 - 0.04]], 0.0145, 10); b.emit(X_SHADE, 0x000000, 8).quad([-W * 0.64, 0.004, L * 0.6], [W * 0.64, 0.004, L * 0.6], [W * 0.64, 0.004, -L * 0.6], [-W * 0.64, 0.004, -L * 0.6], [0, 0, 1, 1]);
  b.occBox(0, 0.2, 0, W, 0.05, L, { light: false }); const y = 0.224;
  if (k === 1) { b.push(0.06, y, -0.24, 4); PROPS.carton(b, { t: 'KITCHEN', w: 0.5, h: 0.36, l: 0.46 }, r); b.pop(); b.push(-0.04, y, 0.26, -7); PROPS.carton(b, { w: 0.52, h: 0.32, l: 0.42 }, r); b.pop(); b.push(0, y + 0.362, -0.2, 12); PROPS.carton(b, { t: 'KITCHEN|(OTHER)', w: 0.44, h: 0.3, l: 0.36 }, r); b.pop(); }
  if (k === 2) { b.push(0.1, y + 0.02, -0.12, 90, 0, 0, 0.98); PROPS.door(b, { k: 1, c: 0x9a8468 }, r); b.pop(); }
  if (k === 3) { b.push(0, y, -0.1, 30); PROPS.plant(b, { h: 1.1 }, r); b.pop(); }
});
/** which row it is, at the end of it. t: that, h: how high it is written */
defProp('rowsign', (b, p) => { stencil(b, String(p.t ?? 'A'), 0, 1.42, -0.004, num(p, 'h', 1.15), num(p, 'c', 0xd8601c), 0.17); });
/** something else (of), by times as large, for where the thing itself would not fit in */
/** rad, high: it is not solid by itself, and here it has to be */
defProp('mini', (b, p, r) => { const { of, by, rad, high, ...q } = p; b.push(0, 0, 0, 0, 0, 0, num(p, 'by', 0.2)); PROPS[String(of)](b, q, r); b.pop(); if (rad) b.occCyl(0, 0, 0, num(p, 'high', 1), num(p, 'rad', 0.3), { light: false }); });
/** a chair with a dust sheet over it. who 1: it is not only the chair */
defProp('veiled', (b, p, r) => { const s = r.int(1 << 20); PROPS.chair(b, { c: 0x55606a }, r); if (num(p, 'who', 0)) { b.push(0, 0, -0.06); PROPS.somebody(b, { sit: 1 }, r); b.pop(); } cover(b, s, num(p, 'c', LINEN), num(p, 'who', 0) ? 0.085 : 0.1, num(p, 'who', 0) ? num(p, 'hv', 9) : 1.6); });
/** and there it lies */
defProp('heap', (b, p, r) => { heap(b, r.int(1 << 20), num(p, 'r', 0.62), num(p, 'c', LINEN)); b.occBox(0, 0.03, 0, 0.6, 0.06, 0.6, { solid: false }); });
/** where something belongs: tape on the floor, w times l (m), by somebody who has done it by eye, and in front of it (t) what. It stays when that has been taken away */
defProp('taped', (b, p, r) => {
  const w = num(p, 'w', 1), l = num(p, 'l', 1), t = 0.048; b.tess = 9; b.mat(M.pPaint, num(p, 'c', 0xe2b31a)); const strip = (x: number, z: number, L: number, a: number, y: number): void => { b.push(x, y, z, a).quad([-L / 2, 0, t / 2], [L / 2, 0, t / 2], [L / 2, 0, -t / 2], [-L / 2, 0, -t / 2]).pop(); };
  for (const s of [-1, 1]) { strip(r.range(-0.01, 0.01), (s * l) / 2, w + r.range(0.03, 0.09), r.irange(-1, 1), 0.0022); strip((s * w) / 2, r.range(-0.01, 0.01), l + r.range(0.03, 0.09), 90 + r.irange(-1, 1), 0.0028); }
  if (p.t) { const t = String(p.t), h = Math.min(num(p, 'h', 0.13), (w * 0.94) / spread(t).w); b.push(r.range(-0.02, 0.02), 0.0026, -l / 2 - 0.05 - h / 2, 0, 90, r.irange(-1, 1)); stencil(b, t, 0, 0, 0, h, 0x202326, 0.165); b.pop(); }
});
