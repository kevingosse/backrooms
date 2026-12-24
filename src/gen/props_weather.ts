/**
 * What it takes to make weather, and what they need it for. They have been told about it by somebody who was indoors.
 */
import { V3 } from '../core/math.ts';
import { M, X_EMIT, X_SHADE } from '../world/mats.ts';
import type { MB } from '../build/mb.ts';
import { GRAPHITE, RED, fitted, scrawl } from './props_drawn.ts';
import { smin } from './props_odd.ts';
import { defProp, num } from './registry.ts';

const LEFT: V3 = [-1, 0, 0], HIGH: V3 = [0, 1, 0], TAU = Math.PI * 2, spot = (b: MB, r: number, k = 0.55, y = 0.0025): void => { b.emit(X_SHADE, 0x000000, k * 16).quad([-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r], [0, 0, 1, 1]); };
/** where the water goes: a grating in the floor, 40 cm square */
defProp('gully', (b) => {
  const R = 0.2, y = 0.004; b.tess = 0.4; b.mat(M.nothing).quad([-R, 0.003, R], [R, 0.003, R], [R, 0.003, -R], [-R, 0.003, -R]); b.mat(M.pMetal, 0x8f979a); for (const s of [-1, 1]) { b.box(0, y, s * (R - 0.012), 2 * R, 0.006, 0.024, { b: 0, skip: 'y' }); b.box(s * (R - 0.012), y, 0, 0.024, 0.006, 2 * R - 0.048, { b: 0, skip: 'y' }); }
  for (let i = -5; i <= 5; i++) b.box(i * 0.0312, y - 0.0005, 0, 0.014, 0.005, 2 * R - 0.046, { b: 0, skip: 'y' });
});
/** An umbrella, held at the height at which somebody holds one. That is all there is. c: its colour, go: this one goes for a walk (game/rain.ts) */
defProp('brolly', (b, p, r) => {
  const c = num(p, 'c', 0x17181b), lo = num(p, 'lo', 0), R = 0.555, top = 2.06, sag = 0.235, n = 8, k = lo ? 3 : 6, rim = 0.035; b.tess = 0.4;
  /** the cloth: tight between two ribs, and a little lower there than on them */
  const y = (a: number, q: number): number => { const e = (((a / TAU) * n) % 1 + 1) % 1, m = 1 - (2 * e - 1) ** 2; return top - sag * q * q * (0.82 + 0.18 * q * q) + m * rim * q * q * 0.9; }, rad = (a: number, q: number): number => { const e = (((a / TAU) * n) % 1 + 1) % 1, m = 1 - (2 * e - 1) ** 2; return R * q * (1 - 0.055 * m * q); };
  b.mat(M.pFabric, c).surf(n * (lo ? 2 : 4), k, (u, v) => { const a = u * TAU, q = 0.012 + 0.988 * v; return [Math.sin(a) * rad(a, q), y(a, q), Math.cos(a) * rad(a, q)]; }, { uv: [3.4, 0.6], two: true });
  b.mat(M.pMetal, 0xa9adae); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, s = Math.sin(a), z = Math.cos(a), at = (q: number, d: number): V3 => [s * R * q, y(a, q) - d, z * R * q]; b.tube([at(0.04, 0.01), at(0.35, 0.008), at(0.7, 0.007), at(1.0, 0.004)], 0.0022, 4, false); b.cyl(at(0.98, 0.004), at(1.035, 0.004), 0.004, 0.0035, 6); if (!lo) b.cyl(at(0.5, 0.008), [s * 0.016, top - 0.3, z * 0.016], 0.0018, 0.0018, 4, { cap0: false, cap1: false }); }
  b.cyl([0, 1.16, 0], [0, top + 0.02, 0], 0.0055, 0.0055, 8, { cap0: false }).cyl([0, top + 0.005, 0], [0, top + 0.075, 0], 0.006, 0.0025, 8); b.mat(M.pPlastic, c).cyl([0, top - 0.315, 0], [0, top - 0.27, 0], 0.0125, 0.0125, 10).cyl([0, top - 0.012, 0], [0, top + 0.012, 0], 0.03, 0.02, 12);
  b.mat(M.pWood, 0x5d3a22); const hook: V3[] = [[0, 1.2, 0], [0, 1.02, 0]]; for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI; hook.push([0, 0.985 - Math.sin(t) * 0.042, -0.042 + Math.cos(t) * 0.042]); } hook.push([0, 1.01, -0.084]); b.tube(hook, 0.0105, lo ? 7 : 10);
  if (!num(p, 'go', 0)) b.occCyl(0, 0, top - 0.12, top - 0.04, R * 0.62, { solid: false }).occCyl(0, 0, 0.94, top, 0.03, { light: false }); void r;
});
/** a cloud, as far as it can be made of cotton wool. s: how wide (m), l: how long the thread is it hangs from */
defProp('woolcloud', (b, p, r) => {
  const s = num(p, 's', 0.9), l = num(p, 'l', 0.8), n = 7, B: [number, number, number, number][] = [], at = -l - 0.2 * s, first = b.verts; for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * 2 - 1; B.push([t * s * 0.36, r.range(-0.02, 0.05) * s + (1 - t * t) * 0.07 * s, r.range(-0.07, 0.07) * s, s * (0.115 + 0.085 * (1 - t * t)) * r.range(0.9, 1.12)]); }
  for (let i = 0; i < 6; i++) B.push([r.range(-0.26, 0.26) * s, r.range(0.09, 0.15) * s, r.range(-0.09, 0.09) * s, s * r.range(0.08, 0.13)]); for (let i = 0; i < 6; i++) B.push([r.range(-0.36, 0.36) * s, r.range(-0.03, 0.06) * s, r.pick([-1, 1]) * r.range(0.09, 0.14) * s, s * r.range(0.07, 0.11)]);
  const wob = [0, 1, 2].map(() => r.range(0, 6)), f = (x: number, y: number, z: number): number => { let d = 9; for (const [X, Y, Z, q] of B) d = smin(d, Math.hypot(x - X, y - at - Y, z - Z) - q, 0.035 * s); return Math.max(d, at - 0.085 * s - y - 0.02 * s * Math.sin((x * 9) / s + wob[0])) + 0.007 * (Math.sin(x * 38 + wob[1] + 1.4 * Math.sin(z * 31)) * Math.sin(y * 41 + wob[2]) + Math.sin(z * 43 + wob[0] + 1.3 * Math.sin(y * 29))); };
  b.tess = 0.3; b.mat(M.pWool, 0xffffff).tri(); b.sdf(f, [-0.66 * s, at - 0.22 * s, -0.4 * s], [0.66 * s, at + 0.44 * s, 0.4 * s], 0.02 * Math.max(1, s), { ao: 0.05 });
  // what stands off from it: it has no edge
  for (let i = 0; i < 230; i++) { const [X, Y, Z, q] = r.pick(B), a = r.range(0, TAU), h = r.range(-1, 1), e = Math.sqrt(1 - h * h), x = X + Math.cos(a) * e * q, y = at + Y + h * q, z = Z + Math.sin(a) * e * q; if (Math.abs(f(x, y, z)) > 0.02) continue; const R = r.range(0.022, 0.05) * Math.sqrt(s), g = r.range(0, TAU), c = r.range(-1.2, 1.2), u: V3 = [Math.cos(g), 0, Math.sin(g)], v: V3 = [-Math.sin(g) * Math.sin(c), Math.cos(c), Math.cos(g) * Math.sin(c)], o = (m: number, w: number): V3 => [x + (u[0] * m + v[0] * w) * R, y + (u[1] * m + v[1] * w) * R, z + (u[2] * m + v[2] * w) * R]; b.emit(X_SHADE, 0xf2f2ee, 8).quad(o(-1, -1), o(1, -1), o(1, 1), o(-1, 1), [0, 0, 1, 1]).quad(o(1, -1), o(-1, -1), o(-1, 1), o(1, 1), [0, 0, 1, 1]); }
  // light goes a long way in it before it comes out again: what is underneath is not dark
  for (let i = first; i < b.verts; i++) { const x = b.p[i * 3] * 0.5, y = b.p[i * 3 + 1] - at, z = b.p[i * 3 + 2], k = 0.45 / (Math.hypot(x, y, z) || 1), X = x * k, Y = y * k + 0.62, Z = z * k, m = 1 / Math.hypot(X, Y, Z); b.ln[i * 3] = X * m; b.ln[i * 3 + 1] = Y * m; b.ln[i * 3 + 2] = Z * m; }
  b.mat(M.pPlastic, 0xe9e9e4); for (const x of [-0.2, 0.2]) b.cyl([x * s, at + 0.1 * s, 0], [x * s, 0, 0], 0.0011, 0.0011, 4, { cap0: false, cap1: false });
});
/** THUNDER: a sheet of metal that somebody has to shake. The loose part of it is the sheet. w, h: how large */
defProp('thundersheet', (b, p, r) => {
  const w = num(p, 'w', 0.92), h = num(p, 'h', 1.7), H = 2.24, W = w / 2 + 0.16; b.tess = 0.3; b.mat(M.pPaint, 0x3a4046); for (const s of [-1, 1]) { b.cyl([s * W, 0.03, 0], [s * W, H, 0], 0.019, 0.019, 12); b.cyl([s * W, 0.03, -0.3], [s * W, 0.03, 0.3], 0.019, 0.019, 10).cyl([s * W, 0.42, 0], [s * W, 0.03, 0.27], 0.012, 0.012, 8); b.occCyl(s * W, 0, 0, H, 0.03).occBox(s * W, 0.03, 0, 0.05, 0.06, 0.6); }
  b.cyl([-W, H, 0], [W, H, 0], 0.019, 0.019, 12); spot(b, W + 0.1, 0.3); const from = b.verts, top = H - 0.17, wave = [r.range(0, 6), r.range(0, 6)], z = (u: number, v: number): number => 0.018 * Math.sin(u * 5 + wave[0]) * v + 0.03 * Math.sin(v * 4.2 + wave[1]) * v * (0.4 + u);
  for (const s of [-1, 1]) b.mat(M.pFabric, 0x2a2b2d).cyl([s * w * 0.36, top - 0.02, 0], [s * w * 0.36, H, 0], 0.006, 0.006, 6);
  b.mat(M.pPaint, 0xb4babd).surf(12, 18, (u, v) => [w / 2 - u * w, top - h * (1 - v), z(u, 1 - v)], { uv: [1, 1.8], two: true }); b.mat(M.pPaint, 0x3a4046).box(0, top - 0.005, 0, w, 0.04, 0.02, { b: 0.004 }); b.mat(M.pWood, 0x7a5a38).box(0, top - h - 0.012, z(0.5, 1), 0.3, 0.045, 0.034, { b: 0.012, grain: 'x' }); b.loose(from); b.occBox(0, top - h / 2, 0, w, h, 0.06);
});
/** rain, kept. n: how many jars on each of the shelves, t: what is written on them, one after the other */
defProp('rainshelf', (b, p, r) => {
  const n = num(p, 'n', 4), rows = num(p, 'rows', 3), W = n * 0.25 + 0.06, D = 0.24, days = String(p.t ?? 'MON|TUE|WED|THU|FRI|SAT|SUN').split('|'); b.tess = 0.4; b.mat(M.pPaint, 0xe3e6e4); for (const s of [-1, 1]) b.box(s * (W / 2 - 0.01), rows * 0.21 + 0.06, -D / 2, 0.02, rows * 0.42 + 0.02, D, { b: 0.003 });
  for (let j = 0; j <= rows; j++) b.box(0, 0.06 + j * 0.42, -D / 2, W - 0.04, 0.018, D, { b: 0.003 }); b.occBox(0, rows * 0.21 + 0.06, -D / 2, W, rows * 0.42 + 0.04, D);
  let k = 0; for (let j = rows - 1; j >= 0; j--) for (let i = 0; i < n; i++) { // the first one is on the left, at the top
    const t = days[k++]; if (!t) continue; const x = W / 2 - 0.03 - (i + 0.5) * 0.25, y = 0.07 + j * 0.42, z = -D / 2, R = 0.074, h = 0.2, full = t === 'TOMORROW' ? 0.93 : t.length > 6 ? 0.06 : r.range(0.12, 0.8), lvl = y + 0.008 + (h - 0.03) * full; b.mat(M.pPlastic, 0xa9c0c4).cyl([x, y + 0.004, z], [x, lvl, z], R - 0.004, R - 0.004, 20, { cap0: false });
    b.mat(M.pPlastic, 0xd3dfe0); for (const [a, q] of [[y, y + 0.005], [y + h - 0.024, y + h - 0.02]]) b.cyl([x, a, z], [x, q, z], R, R, 20, { cap0: false, cap1: false }); for (let e = 0; e < 6; e++) { const a = (e / 6) * TAU + 0.3; b.cyl([x + Math.cos(a) * R, y, z + Math.sin(a) * R], [x + Math.cos(a) * R, y + h - 0.02, z + Math.sin(a) * R], 0.0011, 0.0011, 4, { cap0: false, cap1: false }); }
    b.mat(M.pMetal, 0xb9a66a).cyl([x, y + h - 0.02, z], [x, y + h + 0.004, z], R + 0.002, R + 0.002, 22); const u = Math.min(0.13, 0.03 + t.length * 0.018); b.mat(M.pPlastic, 0xeae3cf).surf(6, 1, (a, v) => { const q = (0.5 - a) * (u / R); return [x + Math.sin(q) * (R + 0.0012), y + 0.075 + v * 0.046, z - Math.cos(q) * (R + 0.0012)]; }, { uv: [0.1, 0.04] }); scrawl(b, r, t, [x, y + 0.098, z - R - 0.0026], LEFT, HIGH, Math.min(0.024, (u - 0.014) / fitted(t, 1, 1e9)), t === 'TOMORROW' ? RED : GRAPHITE);
  }
});
/**
 * It says whether anything is going to happen: SAME on the left, CHANGE on the right. The hand is loose, see game/pressure.ts. d: how wide
 */
defProp('barometer', (b, p, r) => {
  const R = num(p, 'd', 0.34) / 2, c = num(p, 'c', 0x5a3a22); b.tess = 0.2; b.push(0, 0, 0, 0, -90); b.mat(M.pWood, c).lathe(0, 0, [[R + 0.034, 0], [R + 0.036, 0.022], [R + 0.018, 0.034], [R + 0.004, 0.03]], 48); b.mat(M.pMetal, 0xc2a25a).lathe(0, 0, [[R + 0.006, 0.026], [R + 0.004, 0.036], [R - 0.004, 0.034], [R - 0.006, 0.02]], 48); b.pop();
  b.mat(M.pTrim, 0xece5d2).surf(48, 2, (u, v) => { const a = u * TAU, q = (0.012 + 0.988 * v) * (R - 0.004); return [-Math.sin(a) * q, Math.cos(a) * q, -0.021]; }, { uv: [0.2, 0.2] });
  const ink = (a: number, q0: number, q1: number, w: number): void => { const s = Math.sin(a), k = Math.cos(a), at = (q: number, e: number): V3 => [-s * q - k * e, k * q - s * e, -0.0216]; b.mat(M.pPlastic, 0x1c1a18).quad(at(q0, -w), at(q0, w), at(q1, w), at(q1, -w)); }; for (let i = -12; i <= 12; i++) ink((i / 12) * 2.1, R * (i % 3 ? 0.86 : 0.8), R * 0.92, i % 3 ? 0.0006 : 0.0011);
  for (const [t, a] of [['SAME', -1.12], ['CHANGE', 1.12]] as const) { const s = Math.sin(a), k = Math.cos(a); scrawl(b, r, t, [-s * R * 0.6, k * R * 0.6, -0.0222], [-Math.cos(a * 0.62), -Math.sin(a * 0.62), 0], [-Math.sin(a * 0.62), Math.cos(a * 0.62), 0], R * 0.13, GRAPHITE); }
  scrawl(b, r, 'WEATHER', [0, -R * 0.52, -0.0222], LEFT, HIGH, R * 0.085, GRAPHITE);
  const from = b.verts; b.mat(M.pMetal, 0x1f2226); const n = -0.028, a = -1.12, s = Math.sin(a), k = Math.cos(a), at = (q: number, e: number): V3 => [-s * q - k * e, k * q - s * e, n]; b.quad(at(-R * 0.2, -0.0045), at(-R * 0.2, 0.0045), at(R * 0.76, 0.0007), at(R * 0.76, -0.0007)); b.loose(from); b.push(0, 0, 0, 0, -90); b.mat(M.pMetal, 0xc2a25a).lathe(0, 0, [[0.009, 0.02], [0.009, 0.031], [0.005, 0.034], [0, 0.0345]], 16); b.pop();
});
/** What it looks like is drawn by render/cloud.ts. Here it is only the shadow below it. v: what somebody takes it for, see world/cloud.ts */
defProp('cloud', (b) => { b.tess = 0.35; spot(b, 1.05, 0.3); b.occEll(0, 1.6, 0, 0.8, 0.26, 0.42, { solid: false }); });
/** seven tubes, one above the other. o: in which order */
defProp('tubebow', (b, p) => {
  const C = [0xff2a1a, 0xff8a1e, 0xffe04a, 0x4bff5a, 0x3fd0ff, 0x3f5bff, 0xa04bff], o = String(p.o ?? '3056142').split('').map(Number), l = num(p, 'l', 1.5); b.tess = 0.5; b.mat(M.pPaint, 0xdfe3e2).box(0, 0, -0.012, l + 0.16, 0.98, 0.024, { b: 0.004, skip: 'Z' });
  o.forEach((i, j) => { const y = 0.39 - j * 0.13, h = C[i]; for (const s of [-1, 1]) b.mat(M.pPlastic, 0xeceae2).box(s * (l / 2 + 0.02), y, -0.048, 0.04, 0.045, 0.05, { b: 0.004 }); if (num(p, 'on', 1)) { b.emit(X_EMIT, h, 7); } else b.mat(M.pPlastic, 0xc9c9c0); b.cyl([-l / 2, y, -0.05], [l / 2, y, -0.05], 0.014, 0.014, 10, { cap0: false, cap1: false }); });
  if (num(p, 'on', 1)) b.lightRect([0, 0, -0.09], [-l / 2, 0, 0], [0, 0.42, 0], [2.6, 2.9, 3.1], 0, 8);
});
/** wet umbrellas, put away. n: how many */
defProp('brollystand', (b, p, r) => {
  const n = num(p, 'n', 5), R = 0.14; b.tess = 0.3; b.push(0, 0, -R - 0.03); spot(b, 0.3, 0.45); b.mat(M.pPaint, 0x3a4046); for (const y of [0.05, 0.5]) b.tube(Array.from({ length: 25 }, (_, i): V3 => [Math.cos((i / 24) * TAU) * R, y, Math.sin((i / 24) * TAU) * R]), 0.008, 7, false); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.cyl([Math.cos(a) * R, 0.05, Math.sin(a) * R], [Math.cos(a) * R, 0.5, Math.sin(a) * R], 0.0075, 0.0075, 6, { cap0: false, cap1: false }); } b.mat(M.pMetal, 0x9aa0a2).cyl([0, 0.006, 0], [0, 0.022, 0], R, R, 24);
  for (let i = 0; i < n; i++) { const a = r.range(0, TAU), q = r.range(0.02, 0.1), t = a + r.range(-0.5, 0.5) + Math.PI * 0, x0 = Math.cos(a) * q * 0.7, z0 = Math.sin(a) * q * 0.7, x1 = Math.cos(t) * 0.125, z1 = Math.sin(t) * 0.125, at = (h: number): V3 => [x0 + ((x1 - x0) * h) / 0.5, 0.03 + h, z0 + ((z1 - z0) * h) / 0.5], c = i === 0 ? num(p, 'c', 0x9c1f1c) : r.pick([0x17181b, 0x1f2430, 0x2a2b2d]); b.mat(M.pFabric, c).cyl(at(0.02), at(0.12), 0.006, 0.02, 9, { cap1: false }).cyl(at(0.12), at(0.5), 0.02, 0.034, 9, { cap0: false, cap1: false }).cyl(at(0.5), at(0.62), 0.034, 0.012, 9, { cap0: false }); b.mat(M.pPaint, 0x5c6062).cyl(at(0.61), at(0.75), 0.0085, 0.0085, 8); b.mat(M.pWood, r.pick([0x5d3a22, 0x1f1d1b])); const e = at(0.74), d = r.range(0, TAU), hook: V3[] = []; for (let j = 0; j <= 8; j++) { const w = (j / 8) * Math.PI; hook.push([e[0] + Math.cos(d) * 0.035 * (1 - Math.cos(w)), e[1] + 0.06 + 0.035 * Math.sin(w), e[2] + Math.sin(d) * 0.035 * (1 - Math.cos(w))]); } b.tube([e, ...hook], 0.0095, 8); }
  b.occCyl(0, 0, 0, 0.8, R + 0.02); b.pop();
});
