/**
 * The fifth lot: things of which every single word was right. STOP SIGN, STEPS, GOLF COURSE, CHEESE, FOOTBALL, FOUR-POSTER BED, SOCKET, NAIL.
 * What was said about them is in told.ts.
 */
import type { V3 } from '../core/math.ts';
import { M, X_EYE, X_SHADE } from '../world/mats.ts';
import type { MB } from '../build/mb.ts';
import { cap, ell, rbox, smin } from './props_odd.ts';
import { curve } from './props_six.ts';
import { stencil } from './props_store.ts';
import { PROPS, defProp, num, poster } from './registry.ts';

const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)), step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => { const q = clamp(t, 0, 1), f = (s: number): number => Math.round(((a >> s) & 255) * (1 - q) + ((b >> s) & 255) * q) << s; return f(16) | f(8) | f(0); };
const shade = (b: MB, x: number, z: number, w: number, l: number, k: number, y = 0.0035): void => { b.emit(X_SHADE, 0x000000, k).quad([x - w, y, z + l], [x + w, y, z + l], [x + w, y, z - l], [x - w, y, z - l], [0, 0, 1, 1]); };
/** always the same number for the same i and k, 0 to 1 */
const h = (i: number, k: number): number => { const q = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return q - Math.floor(q); };

/** STOP SIGN. It is red and has eight corners. h: how high up it ends */
defProp('stopcube', (b, p) => {
  const H = num(p, 'h', 2.4), s = 0.5, y = H - s / 2, red = 0xb3201a, white = 0xf1eee6; b.tess = 0.25; b.mat(M.pMetal, 0xa4a8a9).cyl([0, 0, 0], [0, H - s + 0.02, 0], 0.03, 0.03, 16); b.mat(M.pMetal, 0x8b8f90).lathe(0, 0, [[0.095, 0], [0.095, 0.008], [0.05, 0.014], [0.036, 0.05], [0.03, 0.055]], 20); for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * TAU; b.mat(M.pMetal, 0x6e7273).cyl([Math.cos(a) * 0.07, 0.006, Math.sin(a) * 0.07], [Math.cos(a) * 0.07, 0.02, Math.sin(a) * 0.07], 0.0085, 0.0085, 6); }
  b.mat(M.pPaint, red).box(0, y, 0, s, s, s, { b: 0.007 }); b.mat(M.pMetal, 0xa4a8a9).box(0, H - s - 0.006, 0, 0.13, 0.012, 0.13, { b: 0.002 });
  for (let i = 0; i < 4; i++) { b.push(0, 0, 0, i * 90); const z = -s / 2 - 0.0035, e = s / 2 - 0.03, w = 0.009; b.mat(M.pPaint, white); for (const k of [-1, 1]) { b.quad([e, y + k * e - w, z], [-e, y + k * e - w, z], [-e, y + k * e + w, z], [e, y + k * e + w, z]); b.quad([k * e + w, y - e, z], [k * e - w, y - e, z], [k * e - w, y + e, z], [k * e + w, y + e, z]); } stencil(b, 'STOP', 0, y, z - 0.0005, 0.155, white, 0.17); b.pop(); }
  shade(b, 0, 0, 0.17, 0.17, 5); b.occCyl(0, 0, 0, H - s, 0.05); b.occBox(0, y, 0, s, s, s);
});

/** STEPS. 14 of them, all of the same height. w: how long they are together */
defProp('levelsteps', (b, p) => {
  const n = 14, w = num(p, 'w', 3.36), up = 0.17, d = 0.96, go = w / n, wood = num(p, 'c', 0x8a6238), white = num(p, 'c2', 0xe7e2d4), rail = num(p, 'c3', 0x4e2f1a); b.tess = 0.3;
  for (let i = 0; i < n; i++) {
    const x = w / 2 - (i + 0.5) * go; b.mat(M.pPaint, white).box(x, (up - 0.028) / 2, -d / 2 - 0.02, go - 0.006, up - 0.028, d - 0.03, { b: 0, skip: 'yY' }); b.mat(M.pWood, mix(wood, 0x5f4326, h(i, 1) * 0.35)).box(x + 0.006, up - 0.014, -d / 2 - 0.02, go + 0.016, 0.028, d, { b: 0.006, grain: 'z' });
    b.mat(M.pPaint, white).tri().push(x, up, -0.055); b.box(0, 0.015, 0, 0.042, 0.03, 0.042, { b: 0.002 }).box(0, 0.75, 0, 0.042, 0.1, 0.042, { b: 0.002 }); b.lathe(0, 0, [[0.019, 0.03], [0.021, 0.04], [0.013, 0.055], [0.0205, 0.13], [0.0215, 0.19], [0.014, 0.3], [0.0115, 0.42], [0.0125, 0.55], [0.0165, 0.64], [0.012, 0.66], [0.019, 0.68], [0.019, 0.7]], 10); b.pop();
  }
  b.mat(M.pWood, rail); const y = up + 0.83, prof: [number, number][] = [[-0.03, -0.028], [-0.034, -0.01], [-0.032, 0.008], [-0.018, 0.024], [0, 0.029], [0.018, 0.024], [0.032, 0.008], [0.034, -0.01], [0.03, -0.028]]; for (let i = 0; i + 1 < prof.length; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[i + 1]; b.quad([w / 2 - 0.02, y + y0, -0.055 + z0], [-w / 2 + 0.02, y + y0, -0.055 + z0], [-w / 2 + 0.02, y + y1, -0.055 + z1], [w / 2 - 0.02, y + y1, -0.055 + z1]); } b.quad([-w / 2 + 0.02, y - 0.028, -0.085], [w / 2 - 0.02, y - 0.028, -0.085], [w / 2 - 0.02, y - 0.028, -0.025], [-w / 2 + 0.02, y - 0.028, -0.025]);
  for (const s of [-1, 1]) { b.push(s * (w / 2 - 0.02), up, -0.06); b.mat(M.pWood, rail).box(0, 0.44, 0, 0.09, 0.88, 0.09, { b: 0.004 }).box(0, 0.05, 0, 0.106, 0.1, 0.106, { b: 0.004 }).box(0, 0.895, 0, 0.116, 0.03, 0.116, { b: 0.006 }); b.sphere(0, 0.952, 0, 0.047, 0.047, 0.047, 16); b.pop(); b.occBox(s * (w / 2 - 0.02), up + 0.45, -0.06, 0.09, 0.9, 0.09); }
  shade(b, 0, -d / 2 - 0.08, w / 2 + 0.05, d / 2 + 0.08, 7); b.occBox(0, up / 2, -d / 2 - 0.02, w, up, d); b.occBox(0, up + 0.45, -0.06, w, 0.9, 0.05, { light: false });
});

/** GOLF COURSE. It has 18 holes, and the grass is very short */
defProp('golfgreen', (b, p) => {
  const L = 2.03, T = 0.085, nx = 6, nz = 3, w = L / nx, l = L / nz, R = 0.054, N = 24, high = num(p, 'h', 1.35); b.tess = 0.3; const cols = [0xc8281e, 0xe9c02c, 0xf0ede4, 0x2a5f9e];
  // as if somebody had cut it out: grass, earth, and what is under that
  b.mat(M.pWool, 0x3d2c1e).tri(); for (let i = 0; i < 4; i++) { b.push(0, 0, 0, i * 90); b.surf(26, 2, (u, v) => { const x = L / 2 - u * L; return [x, v * (T - 0.012), -L / 2 + 0.004 + (1 - v) * 0.008 + 0.005 * Math.sin(x * 21 + i * 2) + 0.004 * Math.sin(x * 57 + v * 5)]; }); b.mat(M.turf, 0xffffff).tri().surf(26, 1, (u, v) => { const x = L / 2 - u * L; return [x, T - 0.014 + v * 0.014, -L / 2 + 0.003 * Math.sin(x * 40 + i) - (1 - v) * 0.004 + v * 0.004]; }); b.mat(M.pWool, 0x3d2c1e).tri(); b.pop(); }
  for (let k = 0; k < 18; k++) {
    const i = k % nx, j = (k / nx) | 0, x0 = -L / 2 + i * w, z0 = -L / 2 + j * l, cx = x0 + w * (0.5 + (h(k, 1) - 0.5) * 0.5), cz = z0 + l * (0.5 + (h(k, 2) - 0.5) * 0.66), edge = (a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), t = Math.min(c > 0 ? (x0 + w - cx) / c : c < 0 ? (x0 - cx) / c : 9, s > 0 ? (z0 + l - cz) / s : s < 0 ? (z0 - cz) / s : 9); return [cx + c * t, T, cz + s * t]; };
    // the corners belong to it as well, and between them it is as many pieces as it takes
    const an = [...Array.from({ length: N }, (_, q) => (q / N) * TAU), ...[[x0, z0], [x0 + w, z0], [x0 + w, z0 + l], [x0, z0 + l]].map(([x, z]) => (Math.atan2(z - cz, x - cx) + TAU) % TAU)].sort((a, c) => a - c); b.mat(M.turf, 0xffffff).tri(); if (!b.dry) for (let q = 0; q < an.length; q++) { const a = an[q], c = an[(q + 1) % an.length]; if (Math.abs(((c - a + TAU) % TAU)) < 1e-6) continue; const P = (v: V3): number => b.v(v[0], v[1], v[2], 0, 1, 0, v[0], v[2]), I = (t: number): V3 => [cx + Math.cos(t) * R, T, cz + Math.sin(t) * R], m = (u: V3, v: V3): V3 => [(u[0] + v[0]) / 2, T, (u[2] + v[2]) / 2], e0 = edge(a), e1 = edge(c), i0 = I(a), i1 = I(c), m0 = m(i0, e0), m1 = m(i1, e1); for (const [A, B, C, D] of [[i0, i1, m1, m0], [m0, m1, e1, e0]] as const) { const s = [P(A), P(B), P(C), P(D)]; b.t(s[0], s[1], s[2]); b.t(s[0], s[2], s[3]); } }
    b.mat(M.pPlastic, 0xe9e7df); b.surf(N, 1, (u, v) => { const a = u * TAU; return [cx + Math.cos(a) * R, T - 0.018 - 0.055 * (1 - v), cz + Math.sin(a) * R]; }, { flip: false }); b.mat(M.pWool, 0x33251a).tri().surf(N, 1, (u, v) => { const a = u * TAU; return [cx + Math.cos(a) * R, T - 0.018 * (1 - v), cz + Math.sin(a) * R]; }); b.mat(M.pPlastic, 0x4a4843).cyl([cx, 0.004, cz], [cx, 0.012, cz], R * 1.04, R * 1.04, 14);
    // and every one has a flag, or nobody would find it
    const turn = -34 + (h(k, 3) - 0.5) * 36, H = high + (h(k, 4) - 0.5) * 0.1, c = cols[(k * 5 + j) % 4], lean = (h(k, 5) - 0.5) * 3; b.occCyl(cx, cz, T, high, 0.012, { light: false }); b.push(cx, 0.01, cz, turn, 0, lean); b.mat(M.pPlastic, 0xf2f0ea).cyl([0, 0, 0], [0, H, 0], 0.0058, 0.0042, 8); const fw = 0.215, fh = 0.15, wave = (u: number): number => 0.014 * Math.sin(u * 6.2 + k) * u * (1 - step(0.62, 0.3, Math.abs(u - 0.5) * 2) * 0.6); b.mat(M.pFabric, c).surf(8, 2, (u, v) => [-0.004 - u * fw, H - fh + v * fh - 0.03 * u * u, wave(u)], { uv: [fw, fh], two: true });
    const t = String(k + 1), ink = c === 0xf0ede4 || c === 0xe9c02c ? 0x1c1b1a : 0xf5f2ea; for (const s of [-1, 1]) { b.push(-0.105, H - fh / 2 - 0.008, s * (0.0145 + 0.004), s > 0 ? 180 : 0); stencil(b, t, 0, 0, 0, 0.082, ink, 0.17); b.pop(); } b.pop();
  }
  // two are still on their way
  for (const [x, z] of [[0.31, -0.62], [-0.77, 0.35]] as const) b.mat(M.pPlastic, 0xf6f4ee).sphere(x, T + 0.0205, z, 0.0212, 0.0212, 0.0212, 14); shade(b, 0, 0, L / 2 + 0.1, L / 2 + 0.1, 6); b.occBox(0, T / 2, 0, L, T, L);
});

/** the ball of 12 and 20, cut open: which corners every piece has, seen from outside. Pieces 0 to 11 are the black ones */
const PIECES: number[][] = (() => {
  const f = (1 + Math.sqrt(5)) / 2, V: V3[] = []; for (const a of [-1, 1]) for (const c of [-f, f]) V.push([0, a, c], [a, c, 0], [c, 0, a]); const near = (a: V3, c: V3): boolean => Math.abs(Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) - 2) < 0.01, id = (i: number, j: number): number => i * 12 + j; // the corner near i, on the way to j
  const round = (l: number[], at: (q: number) => V3, m: V3): number[] => { const n = Math.hypot(...m), z: V3 = [m[0] / n, m[1] / n, m[2] / n], p = at(l[0]), k = p[0] * z[0] + p[1] * z[1] + p[2] * z[2], x: V3 = [p[0] - z[0] * k, p[1] - z[1] * k, p[2] - z[2] * k], y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], an = (q: number): number => { const v = at(q); return Math.atan2(v[0] * y[0] + v[1] * y[1] + v[2] * y[2], v[0] * x[0] + v[1] * x[1] + v[2] * x[2]); }; return [...l].sort((a, c) => an(a) - an(c)); };
  const at = (q: number): V3 => { const i = V[(q / 12) | 0], j = V[q % 12]; return [i[0] + (j[0] - i[0]) / 3, i[1] + (j[1] - i[1]) / 3, i[2] + (j[2] - i[2]) / 3]; }, o: number[][] = V.map((v, i) => round(V.flatMap((w, j) => (near(v, w) ? [id(i, j)] : [])), at, v));
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if (near(V[i], V[j]) && near(V[j], V[k]) && near(V[i], V[k])) o.push(round([id(i, j), id(j, i), id(j, k), id(k, j), id(k, i), id(i, k)], at, [V[i][0] + V[j][0] + V[k][0], V[i][1] + V[j][1] + V[k][1], V[i][2] + V[j][2] + V[k][2]])); return o;
})();
/** and laid out flat, from a black one in the middle, every side 1 long */
const FLAT: [number, number][][] = (() => {
  const o: [number, number][][] = [], grow = (k: number, first: number, a: [number, number], c: [number, number]): void => { const n = PIECES[k].length, q: [number, number][] = []; let p = a, d: [number, number] = [c[0] - a[0], c[1] - a[1]]; const t = TAU / n; for (let i = 0; i < n; i++) { q[(first + i) % n] = p; p = [p[0] + d[0], p[1] + d[1]]; d = [d[0] * Math.cos(t) - d[1] * Math.sin(t), d[0] * Math.sin(t) + d[1] * Math.cos(t)]; } o[k] = q; };
  grow(0, 0, [-0.5, -0.688], [0.5, -0.688]); const todo = [0]; while (todo.length) { const k = todo.shift()!, n = PIECES[k].length; for (let i = 0; i < n; i++) { const a = PIECES[k][i], c = PIECES[k][(i + 1) % n], m = PIECES.findIndex((q, j) => j !== k && !o[j] && q.includes(a) && q.includes(c)); if (m < 0) continue; const at = PIECES[m].indexOf(c); grow(m, at, o[k][(i + 1) % n], o[k][i]); todo.push(m); } } return o;
})();
/** FOOTBALL. 12 black pieces and 20 white ones, sewn together. e: how long every side of a piece is (m) */
defProp('footballhide', (b, p) => {
  const e = num(p, 'e', 0.088), T = 0.011, white = num(p, 'c', 0xe9e5d8), black = num(p, 'c2', 0x1d1c1d); b.tess = 0.3;
  FLAT.forEach((q, k) => {
    const n = q.length, cx = q.reduce((a, v) => a + v[0], 0) / n, cz = q.reduce((a, v) => a + v[1], 0) / n, R = [0, 0.45, 0.78, 0.93, 1], Y = [1, 0.97, 0.8, 0.45, 0.16], S = [0, 0.05, 0.28, 0.95, 1.5]; b.mat(M.pHide, k < 12 ? black : mix(white, 0xb9ad92, h(k, 1) * 0.35)); if (b.dry) return; let last: number[] = [];
    R.forEach((r, j) => { const row: number[] = []; for (let i = 0; i < n; i++) for (const t of [0, 0.5]) { const a = q[i], c = q[(i + 1) % n], X = a[0] + (c[0] - a[0]) * t - cx, Z = a[1] + (c[1] - a[1]) * t - cz, l = Math.hypot(X, Z), s = S[j], m = Math.hypot(1, s), pull = 1 - (t ? 0.03 : 0) * r; row.push(b.v((cx + X * r * pull) * e, 0.0015 + T * Y[j], (cz + Z * r * pull) * e, (X / l) * (s / m), 1 / m, (Z / l) * (s / m), (cx + X * r) * e * 3, (cz + Z * r) * e * 3)); } if (j) for (let i = 0; i < n * 2; i++) { const g = (i + 1) % (n * 2); b.t(last[i], row[g], row[i]); if (j > 1) b.t(last[i], last[g], row[g]); } last = row; });
    // how it was sewn
    for (let i = 0; i < n; i++) { const a = q[i], c = q[(i + 1) % n]; for (let s = 0; s < 6; s++) { const t = (s + 0.5) / 6, X = a[0] + (c[0] - a[0]) * t, Z = a[1] + (c[1] - a[1]) * t, nx = cx - X, nz = cz - Z, l = Math.hypot(nx, nz), g = 0.09; const dx = nx / l, dz = nz / l, w = 0.017, o0: V3 = [(X - dx * 0.03) * e, 0.0042, (Z - dz * 0.03) * e], o1: V3 = [(X + dx * g + 0.02 * (c[0] - a[0])) * e, 0.0112, (Z + dz * g + 0.02 * (c[1] - a[1])) * e], sx = -dz * w * e, sz = dx * w * e; b.mat(M.pPlastic, k < 12 ? 0x9d968a : 0x3b3833).quad([o0[0] + sx, o0[1], o0[2] + sz], [o1[0] + sx, o1[1], o1[2] + sz], [o1[0] - sx, o1[1], o1[2] - sz], [o0[0] - sx, o0[1], o0[2] - sz], undefined, 9); } }
  });
  shade(b, 0, 0, e * 7.2, e * 7.2, 3.4, 0.0012);
});

/** CHEESE. It is yellow and has holes. A piece of the wall, cut the way one cuts it */
defProp('wallcheese', (b, p) => {
  const R = 0.62, a = 0.42, H = 0.4, paper = num(p, 'm', M.wpYellow), in0 = num(p, 'c', 0xe6c76a); b.tess = 0.15;
  // the board, and the knife with two points
  b.push(0, 0, 0); b.mat(M.ply, 0xc89a62).tri().lathe(0, 0, [[0.0005, 0.018], [0.0006, 0.02], [0.37, 0.022], [0.395, 0.02], [0.4, 0.012], [0.398, 0.002], [0.39, 0]].reverse() as [number, number][], 40); b.pop();
  const Z = 0.28, y0 = 0.0225, holes: [number, number, number, number][] = [[0.155, 0.3, -0.12, 0.058], [0.09, 0.13, 0.05, 0.04], [0.2, 0.17, -0.24, 0.047], [0.05, 0.31, 0.12, 0.034], [0.23, 0.33, -0.3, 0.036], [-0.13, 0.22, -0.05, 0.06], [-0.21, 0.33, -0.23, 0.045], [-0.06, 0.09, 0.12, 0.036], [-0.22, 0.1, -0.26, 0.05], [-0.03, 0.34, -0.12, 0.05], [0.02, 0.4, 0.1, 0.03], [0.1, 0.41, -0.27, 0.052], [-0.12, 0.41, -0.2, 0.036], [0.0, 0.4, -0.02, 0.026], [0.1, 0.06, -0.02, 0.026]];
  const s = Math.sin(a), c = Math.cos(a), body = (x: number, y: number, z: number): number => { const q = Z - z, side = Math.abs(x) * c - q * s, out = Math.hypot(x, q) - R; return Math.max(side, out, y - H, -y); };
  b.push(0, y0, 0); b.mat(M.pTrim, 0xffffff).tri().sdf((x, y, z) => { let d = body(x, y, z) + 0.0045; for (const o of holes) { const g = 0.0035 - Math.hypot(x - o[0], y - o[1], z - o[2]) + o[3]; d = Math.max(d, g); } return d; }, [-0.3, -0.02, -0.38], [0.3, H + 0.02, 0.3], 0.0118, { ao: 0.05, color: (x, y, z) => mix(in0, 0xcfa648, step(0.03, -0.012, Math.min(...holes.map((o) => Math.hypot(x - o[0], y - o[1], z - o[2]) - o[3]))) * 0.35 + 0.18 * h(Math.round(x * 60) + Math.round(z * 60) * 7, Math.round(y * 60)) * 0.4) });
  // what it has for a rind: the paper that was on it, and along the bottom the board that keeps it clean, with the way in
  const door = 0.055, arch = (t: number): number => { const m = Math.abs(Math.abs(t) - 0.1) < door ? Math.sqrt(1 - (Math.abs(Math.abs(t) - 0.1) / door) ** 2) : -1; return m < 0 ? 0 : 0.035 + m * 0.045; };
  b.mat(paper, 0xffffff).surf(20, 6, (u, v) => { const g = a - 0.004 - u * (a - 0.004) * 2, r = R + 0.0015; return [Math.sin(g) * r, 0.1 + v * (H - 0.1), Z - Math.cos(g) * r]; }, { uv: [2 * a * R, H - 0.1] });
  { const n = 60, at = (i: number, y: number, r: number): V3 => { const g = a - (i / n) * a * 2; return [Math.sin(g) * r, y, Z - Math.cos(g) * r]; }, low = (i: number): number => arch((a - (i / n) * a * 2) * R); b.mat(M.pPaint, 0xeee9da); for (let i = 0; i < n; i++) { const l0 = low(i), l1 = low(i + 1); b.quad(at(i, l0, R + 0.014), at(i + 1, l1, R + 0.014), at(i + 1, 0.104, R + 0.014), at(i, 0.104, R + 0.014), [0, 0, 1, 1], 9); b.quad(at(i, 0.104, R + 0.014), at(i + 1, 0.104, R + 0.014), at(i + 1, 0.112, R), at(i, 0.112, R), [0, 0, 1, 1], 9); if (l0 > 0 || l1 > 0) { b.mat(M.pPaint, 0x1b1712).quad(at(i, 0, R + 0.003), at(i + 1, 0, R + 0.003), at(i + 1, l1 + 0.004, R + 0.003), at(i, l0 + 0.004, R + 0.003), [0, 0, 1, 1], 9); b.mat(M.pPaint, 0xbcb39c).quad(at(i, l0, R + 0.002), at(i + 1, l1, R + 0.002), at(i + 1, l1, R + 0.014), at(i, l0, R + 0.014), [0, 0, 1, 1], 9); b.mat(M.pPaint, 0xeee9da); } } for (const e of [0, n]) { const f = e ? -1 : 1, q = [at(e, 0, R + 0.0005), at(e, 0, R + 0.014), at(e, 0.104, R + 0.014), at(e, 0.112, R + 0.0005)]; if (f > 0) b.quad(q[0], q[1], q[2], q[3], [0, 0, 1, 1], 9); else b.quad(q[1], q[0], q[3], q[2], [0, 0, 1, 1], 9); } }
  b.pop();
  // somebody has been at it
  b.push(-0.22, 0.0225, -0.235, 58); b.mat(M.pWood, 0x5c3a22).box(0, 0.011, 0.11, 0.024, 0.02, 0.11, { b: 0.006, grain: 'z' }); b.mat(M.pMetal, 0xc8cccd).box(0, 0.0105, -0.02, 0.0265, 0.0022, 0.16, { b: 0.0008 }); b.pop();
  shade(b, 0, 0, 0.47, 0.47, 6); b.occCyl(0, 0, 0, 0.02, 0.38).occBox(0, 0.22, -0.13, 0.36, 0.4, 0.42);
});

/** FOUR-POSTER BED. It has four posters, and a curtain. i: which picture is the first */
defProp('posterbed', (b, p, r) => {
  const w = num(p, 'w', 1.5), l = 2.0, i0 = num(p, 'i', 0), c = num(p, 'c', 0x6f1f24), gold = 0xa8874a, H = num(p, 'h', 2.12); PROPS.bed(b, { w, l, c, pil: 1, hb: 1, wood: 0x4a2c1a }, r); b.tess = 0.2;
  const pw = 0.5, ph = 0.75, X = w / 2 + 0.17; [[X, -0.12], [-X, -0.12], [X, -l - 0.1], [-X, -l - 0.1]].forEach(([x, z], k) => {
    const top = H - 0.02, y = top - ph / 2; b.push(x, 0, z); b.mat(M.pMetal, 0x2b2a29).lathe(0, 0, [[0.15, 0], [0.15, 0.012], [0.05, 0.022], [0.016, 0.04], [0.0125, 0.06]], 24); b.cyl([0, 0.05, 0], [0, y - ph / 2 + 0.01, 0], 0.0125, 0.0125, 12);
    b.push(0, 0, 0, k & 1 ? 5 : -5); b.mat(M.pWood, 0x3a2416).box(0, y, 0.008, pw + 0.03, ph + 0.03, 0.012, { b: 0.002 }); for (const s of [-1, 1]) { b.mat(M.pPaint, gold).box(s * (pw / 2 + 0.012), y, -0.004, 0.034, ph + 0.058, 0.026, { b: 0.005 }).box(0, y + s * (ph / 2 + 0.012), -0.004, pw + 0.058, 0.034, 0.026, { b: 0.005 }); } poster(b, 'bill' + ((i0 + k * 2) % 7), 0, y, -0.0025, pw, ph); b.pop(); b.pop(); shade(b, x, z, 0.24, z > -0.2 ? 0.12 : 0.24, 6); b.occCyl(x, z, 0, 0.03, 0.15, { light: false }).occCyl(x, z, 0, H - ph, 0.02).occBox(x, y, z, pw + 0.05, ph + 0.05, 0.04);
  });
  // and a curtain. Nobody said where
  const cw = w - 0.12, y1 = H - 0.17; b.mat(M.pMetal, gold).cyl([-X + 0.02, y1 + 0.03, -0.045], [X - 0.02, y1 + 0.03, -0.045], 0.0125, 0.0125, 12); const n = 13, fold = (u: number, v: number): number => 0.021 * Math.sin(u * n * TAU) * (0.55 + 0.45 * (1 - v)) + 0.006 * Math.sin(u * 9 + v * 4); b.mat(M.pFabric, c).surf(n * 8, 8, (u, v) => [cw / 2 - u * cw + 0.004 * Math.sin(v * 7 + u * 30), 1.02 + v * (y1 - 1.02), -0.047 + fold(u, v)], { uv: [cw * 1.5, y1 - 1.02], two: true }); for (let i = 0; i <= n; i++) b.mat(M.pMetal, gold).lathe(cw / 2 - (i / n) * cw * 0.995 - 0.004, -0.045, [[0.0175, y1 + 0.008], [0.0195, y1 + 0.03], [0.0175, y1 + 0.05]], 10);
});

/** SOCKET. In the wall, at knee height, and nobody is to put a finger in. n: how many */
defProp('eyesocket', (b, p) => {
  const n = num(p, 'n', 2), c = num(p, 'c', 0xe9e5da), iris = num(p, 'e', 0x4d6a78), s = 0.081; b.tess = 0.1;
  b.mat(M.pPlastic, c); const W = n * 0.071 + 0.014; { const t = 0.0095; b.tri().sdf((x, y, z) => { let d = rbox(x, y, z, [0, 0, -t / 2], [W / 2, s / 2, t / 2], 0.0045); for (let i = 0; i < n; i++) { const X = (i - (n - 1) / 2) * 0.071; d = Math.max(d, -(Math.hypot(x - X, y) - 0.0245)); } return d; }, [-W / 2 - 0.006, -s / 2 - 0.006, -t - 0.005], [W / 2 + 0.006, s / 2 + 0.006, 0.004], 0.0026, { ao: 0 }); b.tri(); }
  for (let i = 0; i < n; i++) {
    const X = (i - (n - 1) / 2) * 0.071; b.mat(M.pPlastic, mix(c, 0x9c9688, 0.35)).cyl([X, 0, -0.0005], [X, 0, -0.0016], 0.026, 0.026, 24); b.emit(X_EYE, iris, 0.0205 * 160).sphere(X, 0, 0.0015, 0.0205, 0.0205, 0.0205, 24);
    // what closes it when there is a child in the house
    for (const k of [1, -1]) b.mat(M.pPlastic, k > 0 ? c : mix(c, 0x9c9688, 0.12)).surf(20, 7, (u, v) => { const a = (u - 0.5) * Math.PI * 0.985, open = (k > 0 ? 0.36 : 0.52) + 0.1 * (k > 0 ? 1 : 0) * Math.cos(a), t = k * (open + (1.5 - open) * v), R = 0.0222; return [X + k * -Math.sin(a) * R * 1.02 * Math.cos(t * 0.0 + 0), k * Math.max(0, Math.sin(Math.abs(t))) * R * Math.max(0.05, Math.cos(a)), 0.0015 - Math.cos(t) * R * Math.max(0.05, Math.cos(a))]; });
  }
  b.mat(M.pMetal, 0xb9bcbc); for (const k of [-1, 1]) b.cyl([0, k * 0.0325, -0.0092], [0, k * 0.0325, -0.0106], 0.0032, 0.0028, 10);
});

/** NAIL. It sticks out of the wall, and a picture hangs on it. y 0 is where it comes out; i: which picture */
defProp('nailfinger', (b, p) => {
  const skin = num(p, 'c', 0xc79f78), w = num(p, 'w', 0.46), H = w * 0.75, i = num(p, 'i', 2); b.tess = 0.1; const k = 1.18, J: V3[] = [[0, 0, 0.03], [0, 0.006 * k, -0.042 * k], [0, 0.019 * k, -0.068 * k], [0, 0.0405 * k, -0.0835 * k]], rad = [0.0108 * k, 0.0098 * k, 0.0089 * k, 0.0076 * k];
  b.mat(M.pTrim, 0xffffff).tri().sdf((x, y, z) => { let d = cap(x, y, z, J[0], J[1], rad[0], rad[1]); d = smin(d, cap(x, y, z, J[1], J[2], rad[1] * 0.99, rad[2]), 0.0045); d = smin(d, cap(x, y, z, J[2], J[3], rad[2] * 0.98, rad[3]), 0.004); for (const q of [J[1], J[2]]) d = smin(d, ell(x, y, z, [q[0], q[1] - 0.001, q[2]], [rad[0] * 1.04, rad[0] * 1.02, 0.008]), 0.004); /* creased where it bends */ d += 0.0007 * Math.sin((z + y * 0.6) * 1500) * Math.exp(-((Math.hypot(y - J[1][1], z - J[1][2]) / 0.008) ** 2)) + 0.0005 * Math.sin((z - y) * 1700) * Math.exp(-((Math.hypot(y - J[2][1], z - J[2][2]) / 0.007) ** 2)); return Math.max(d, z - 0.002); }, [-0.02, -0.022, -0.118], [0.02, 0.066, 0.006], 0.0021, { ao: 0.006, color: (x, y, z) => mix(mix(skin, 0xb0604e, step(0.045, 0.066, y) * 0.4 + 0.25 * Math.exp(-((Math.hypot(y - J[1][1], z - J[1][2]) / 0.01) ** 2))), 0x7a3f33, step(-0.012, 0.0, z) * 0.3) }); b.tri();
  // the one it is named after
  { const c = J[3], d: V3 = [0, 0.78, -0.62], o: V3 = [0, -0.62, -0.78]; b.mat(M.pPlastic, 0xe6b9a4).surf(10, 8, (u, v) => { const a = (0.5 - u) * 2, t = v * 1.0, e = Math.sqrt(Math.max(0, 1 - a * a)), len = -0.0085 + 0.0195 * t + (t - 0.5) * 0.003 * e, X = a * 0.0074 * k * (0.93 + 0.07 * Math.sin(t * Math.PI)), up = rad[3] * 1.02 * Math.sqrt(Math.max(0.02, 1 - (a * 0.8) ** 2)) + 0.0004; return [c[0] + X, c[1] + d[1] * len + o[1] * up, c[2] + d[2] * len + o[2] * up]; }); }
  // and what it is there for
  const at: V3 = [0, 0.0055, -0.052], top = -0.085, z = -0.017; b.mat(M.pTrim, 0x7a6a4c); for (const s of [-1, 1]) b.tube([[at[0] + s * 0.002, at[1] + 0.0115, at[2]], [s * 0.0105, at[1] + 0.003, at[2] + 0.002], [s * w * 0.31, top - 0.012, z + 0.006]], 0.0013, 5, false); PROPS.picture(b.push(0, top - H / 2, -0.004, 0, 1.6), { i, s: w, c: num(p, 'f', 0x5a3c22) }, null as never); b.pop();
});
void curve;
