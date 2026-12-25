/** What there is where things are kept that are not needed at the moment: doors that roll up, what is written on them, and what goes from one to the next. */
import type { MB } from '../build/mb.ts';
import { M, X_SHADE } from '../world/mats.ts';
import { spread, strokes } from '../world/words.ts';
import { PROPS, defProp, num } from './registry.ts';

type P2 = [number, number];
/** round off where a line turns */
function turned(p: P2[]): P2[] {
  const n = p.length, shut = n > 2 && p[0][0] === p[n - 1][0] && p[0][1] === p[n - 1][1], o: P2[] = []; if (!shut) o.push(p[0]);
  for (let i = shut ? 0 : 1; i < n - 1; i++) {
    const a = p[i ? i - 1 : n - 2], b = p[i], c = p[i + 1], u = Math.hypot(a[0] - b[0], a[1] - b[1]), v = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(0.95, u * 0.5, v * 0.5), s: P2 = [b[0] + ((a[0] - b[0]) / u) * r, b[1] + ((a[1] - b[1]) / u) * r], e: P2 = [b[0] + ((c[0] - b[0]) / v) * r, b[1] + ((c[1] - b[1]) / v) * r];
    for (let k = 0; k < 5; k++) { const t = k / 4, q = 1 - t; o.push([q * q * s[0] + 2 * q * t * b[0] + t * t * e[0], q * q * s[1] + 2 * q * t * b[1] + t * t * e[1]]); }
  }
  if (shut) o.push(o[0]); else o.push(p[n - 1]); return o.filter((q, i) => !i || Math.hypot(q[0] - o[i - 1][0], q[1] - o[i - 1][1]) > 1e-4);
}
/** Painted on with a stencil: every stroke is as wide as every other (k: of the height h). On something that faces -z, with its middle at x, y */
export function stencil(b: MB, t: string, x: number, y: number, z: number, h: number, color: number, k = 0.155): void {
  const { at, w } = spread(t), u = h / 6, e = (h * k) / 2; b.mat(M.pPaint, color);
  for (let i = 0; i < t.length; i++) for (const s of strokes(t[i])) {
    const p = turned(s.pts).map(([a, c]): P2 => [x + (w / 2 - at[i]) * h - (a - 2) * u * 0.86, y + (c - 3) * u * (1 - k * 0.9)]), n = p.length, shut = Math.hypot(p[0][0] - p[n - 1][0], p[0][1] - p[n - 1][1]) < 1e-5, l: [P2, P2][] = [];
    for (let j = 0; j < n; j++) {
      const a = j ? p[j - 1] : shut ? p[n - 2] : null, c = j < n - 1 ? p[j + 1] : shut ? p[1] : null, q = p[j], d = (m: P2, o: P2): P2 => { const L = Math.hypot(o[0] - m[0], o[1] - m[1]) || 1; return [(o[0] - m[0]) / L, (o[1] - m[1]) / L]; };
      const f = a ? d(a, q) : d(q, c!), g = c ? d(q, c) : f; let nx = -(f[1] + g[1]), ny = f[0] + g[0]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L; const m = e / Math.max(0.5, nx * -g[1] + ny * g[0]), over = a && c ? 0 : a ? e * 0.9 : -e * 0.9; // the ends are square, and a little longer
      l.push([[q[0] + nx * m + g[0] * over, q[1] + ny * m + g[1] * over], [q[0] - nx * m + g[0] * over, q[1] - ny * m + g[1] * over]]);
    }
    for (let j = 0; j + 1 < n; j++) { const [a, c] = l[j], [d, f] = l[j + 1], up = (d[0] - a[0]) * (c[1] - a[1]) - (d[1] - a[1]) * (c[0] - a[0]) < 0; if (up) b.quad([a[0], a[1], z], [d[0], d[1], z], [f[0], f[1], z], [c[0], c[1], z], undefined, 9); else b.quad([c[0], c[1], z], [f[0], f[1], z], [d[0], d[1], z], [a[0], a[1], z], undefined, 9); }
  }
}
/** a shadow along an edge, darkest at the first two corners */
const edge = (b: MB, a: [number, number, number], c: [number, number, number], d: [number, number, number], e: [number, number, number], k: number): void => { b.emit(X_SHADE, 0x000000, k).quad(a, c, d, e, [0.5, 0.5, 0.5, 1], 9); };

/** how thick the posts between two doors are, as far as they belong to one of them, and how far they stand out from the wall */
export const POST = 0.08, OUT = 0.07;
/**
 * A door that rolls up, and all of the wall above it. On a wall it is shut for good. n: how many cells wide it is. H: up to the ceiling. up: how far it is open (cm). two: there is something behind it, so it has another side.
 * t: what is written on top. s: what is written on it. lock: 1 there is a padlock on it
 */
defProp('rolldoor', (b, p) => {
  const n = num(p, 'n', 2), W = n * 1.2, e = W / 2 - POST, h = num(p, 'h', n > 1 ? 2.25 : 2.1), H = num(p, 'H', 2.85), c = num(p, 'c', 0xd8601c), up = num(p, 'up', 0) / 100, two = num(p, 'two', 0), white = 0xdcdfdd, z = -0.028, bar = 0x9fa5a6; b.tess = 0.5;
  b.mat(M.pPaint, white); for (const s of [-1, 1]) b.box(s * (e + POST / 2), h / 2, -OUT / 2, POST, h, OUT, { b: 0.003, skip: 'Zy' });
  b.box(0, (h + H) / 2, -OUT / 2 - 0.006, W, H - h, OUT + 0.012, { b: 0.003, skip: 'ZY' }); // what it disappears in
  b.mat(M.pPlastic, 0x1b1d1e); for (const s of [-1, 1]) b.quad([s * e + 0.011, 0.002, z + 0.006], [s * e - 0.011, 0.002, z + 0.006], [s * e - 0.011, h, z + 0.006], [s * e + 0.011, h, z + 0.006]); // the rails it runs in
  const from = b.verts, y0 = up + 0.045, y1 = Math.max(h, y0 + 0.02), f = (y: number) => (u: number, v: number): [number, number, number] => [(0.5 - u) * 2 * (e - 0.004), y + v * (y1 - y), z], m = Math.max(1, Math.ceil((y1 - y0) / 0.5)), uv = (u: number, v: number): [number, number] => [y0 - up + v * (y1 - y0) + 0.037, u * W];
  b.mat(M.ribWall, c).surf(n * 3, m, f(y0), { uv }); if (two) b.surf(n * 3, m, (u, v) => [(u - 0.5) * 2 * (e - 0.004), y0 + v * (y1 - y0), z + 0.012], { uv });
  b.mat(M.pPaint, bar).box(0, up + 0.034, z - 0.004, 2 * e - 0.016, 0.046, 0.034, { b: 0.004 }); b.mat(M.pPlastic, 0x191a1b).box(0, up + 0.007, z - 0.004, 2 * e - 0.016, 0.012, 0.022, { b: 0.002, skip: 'y' });
  { const x = -e + 0.21, y = up + 0.92; if (y < h - 0.08) { // the bolt, on the right. It goes into the post
    b.mat(M.pPaint, 0xc3c7c6).box(x, y, z - 0.007, 0.26, 0.075, 0.006, { b: 0.0015 }); b.mat(M.pMetal, 0xb9bdbc).box(x - 0.06, y, z - 0.018, 0.33, 0.028, 0.012, { b: 0.003 }); for (const q of [-0.1, 0.02, 0.1]) b.box(x + q, y, z - 0.02, 0.026, 0.05, 0.022, { b: 0.003 });
    if (num(p, 'lock', 0)) { b.mat(M.pMetal, 0x8f9496).tube([[x + 0.044, y - 0.055, z - 0.034], [x + 0.044, y - 0.012, z - 0.034], [x + 0.052, y + 0.006, z - 0.034], [x + 0.064, y + 0.012, z - 0.034], [x + 0.076, y + 0.006, z - 0.034], [x + 0.084, y - 0.012, z - 0.034], [x + 0.084, y - 0.055, z - 0.034]], 0.0042, 7); b.mat(M.pPaint, 0xb0893c).box(x + 0.064, y - 0.076, z - 0.034, 0.056, 0.05, 0.022, { b: 0.005 }); } } }
  b.mat(M.pPlastic, 0x26292a).box(0, up + 0.13, z - 0.012, 0.16, 0.022, 0.026, { b: 0.006 }); // to pull it down with
  b.loose(from);
  edge(b, [e, h, z - 0.0035], [-e, h, z - 0.0035], [-e, h - 0.16, z - 0.0035], [e, h - 0.16, z - 0.0035], 9); for (const s of [-1, 1]) { const x = s * e, q = s * (e - 0.06); if (s > 0) edge(b, [x, 0.03, z - 0.0032], [x, h, z - 0.0032], [q, h, z - 0.0032], [q, 0.03, z - 0.0032], 7); else edge(b, [x, h, z - 0.0032], [x, 0.03, z - 0.0032], [q, 0.03, z - 0.0032], [q, h, z - 0.0032], 7); }
  if (p.t != null && p.t !== '') { const t = String(p.t), w = spread(t).w, k = Math.min(0.27, (H - h) * 0.56, (2 * e - 0.1) / w); stencil(b, t, 0, (h + H) / 2 + 0.005, -OUT - 0.0145, k, c); }
  if (p.s != null && p.s !== '') { const t = String(p.s), w = spread(t).w, k = Math.min(0.2, (2 * e - 0.24) / w); stencil(b, t, 0, up + 1.52, z - 0.0035, k, 0xeceeea); }
  b.mat(M.pMetal, 0x9b9fa0).box(0, 0.0035, z - 0.004, 2 * e, 0.007, 0.06, { b: 0.0015, skip: 'y' });
  for (const s of [-1, 1]) b.occBox(s * (e + POST / 2), h / 2, -OUT / 2, POST, h, OUT, { light: false }); b.occBox(0, (h + H) / 2, -OUT / 2, W, H - h, OUT, { light: false }); if (!up && !two) b.occBox(0, h / 2, -0.016, 2 * e, h, 0.03, { light: false });
});
/** what it is rolled up on, seen from inside: above the opening, on two plates. Origin at the wall, on the floor in the middle of the opening */
defProp('rolldrum', (b, p) => {
  const n = num(p, 'n', 2), W = n * 1.2 - 0.14, h = num(p, 'h', 2.25), c = num(p, 'c', 0xd8601c), R = 0.165, y = h + 0.19, z = -0.2, T = Math.PI * 2; b.tess = 0.5;
  b.mat(M.ribWall, c).surf(28, n * 3, (u, v) => [(v - 0.5) * (W - 0.1), y - Math.cos(u * T) * R, z - Math.sin(u * T) * R], { uv: (u, v) => [u * T * R, v * W] }); b.mat(M.pMetal, 0x8b9193); for (const s of [-1, 1]) b.box(s * (W / 2 - 0.03), y, z + 0.02, 0.006, 0.4, 0.38, { b: 0.0015 }).cyl([s * (W / 2 - 0.05), y, z], [s * (W / 2 - 0.02), y, z], 0.03, 0.03, 10);
  const x = W / 2 - 0.09, k: [number, number, number][] = [[x, y - 0.14, z - 0.05], [x, 1.02, -0.05], [x, 0.98, -0.065], [x, 1.02, -0.08], [x, y - 0.14, z + 0.03]]; b.mat(M.pMetal, 0xa9aeb0).tube(k, 0.0042, 5); b.occBox(0, y, z, W, 0.36, 0.36, { solid: false });
});
/** what everything is moved on. k: 0 nothing, 1 boxes, 2 a door, 3 a plant that comes along */
defProp('trolley', (b, p, r) => {
  const L = 1.16, W = 0.62, k = num(p, 'k', 0); b.tess = 0.3; b.mat(M.pPaint, 0x2f3b45).box(0, 0.2, 0, W, 0.035, L, { b: 0.008 }); b.mat(M.pPlastic, 0x1c1d1f).box(0, 0.2205, 0, W - 0.05, 0.007, L - 0.05, { b: 0.002, skip: 'y' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (W / 2 - 0.09), z = sz * (L / 2 - 0.13), a = r.range(-1, 1), wx = Math.cos(a) * 0.017, wz = Math.sin(a) * 0.017; b.mat(M.pMetal, 0x9ea3a5).box(x, 0.167, z, 0.07, 0.03, 0.07, { b: 0.003 }); b.mat(M.pPlastic, 0x26282a).cyl([x - wx, 0.075, z - wz], [x + wx, 0.075, z + wz], 0.075, 0.075, 18); }
  b.mat(M.pMetal, 0xb4b9bb).tube([[-W / 2 + 0.05, 0.21, L / 2 - 0.04], [-W / 2 + 0.05, 0.88, L / 2 + 0.03], [-W / 2 + 0.1, 0.96, L / 2 + 0.045], [W / 2 - 0.1, 0.96, L / 2 + 0.045], [W / 2 - 0.05, 0.88, L / 2 + 0.03], [W / 2 - 0.05, 0.21, L / 2 - 0.04]], 0.0145, 10); b.emit(X_SHADE, 0x000000, 8).quad([-W * 0.72, 0.004, L * 0.64], [W * 0.72, 0.004, L * 0.64], [W * 0.72, 0.004, -L * 0.64], [-W * 0.72, 0.004, -L * 0.64], [0, 0, 1, 1]);
  b.occBox(0, 0.2, 0, W, 0.05, L, { light: false }); const y = 0.224;
  if (k === 1) { b.push(0.06, y, -0.24, 4); PROPS.carton(b, { t: 'KITCHEN', w: 0.5, h: 0.36, l: 0.46 }, r); b.pop(); b.push(-0.04, y, 0.26, -7); PROPS.carton(b, { w: 0.52, h: 0.32, l: 0.42 }, r); b.pop(); b.push(0, y + 0.362, -0.2, 12); PROPS.carton(b, { t: 'KITCHEN|(OTHER)', w: 0.44, h: 0.3, l: 0.36 }, r); b.pop(); }
  if (k === 2) { b.push(0.1, y + 0.02, -0.12, 90, 0, 0, 0.98); PROPS.door(b, { k: 1, c: 0x9a8468 }, r); b.pop(); }
  if (k === 3) { b.push(0, y, -0.1, 30); PROPS.plant(b, { h: 1.1 }, r); b.pop(); }
});
