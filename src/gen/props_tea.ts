/**
 * THE TEA ROOM. It is open from five, and it is served hot: all of that is so. It is made of china, with a gold rim, and they have filled it. How large the bag has to be follows from there. See named.ts and game/tea.ts.
 */
import { MB } from '../build/mb.ts';
import { V3 } from '../core/math.ts';
import { M, X_SHADE } from '../world/mats.ts';
import { defProp, num } from './registry.ts';
import { stencil } from './props_store.ts';
import { skin } from './props_third.ts';

const PI2 = Math.PI * 2, CHINA = 0xf3efe5, GOLD = 0xcda650, TEA = 0x8a3f10;
const mix = (a: number, b: number, t: number): number => { const q = Math.max(0, Math.min(1, t)), f = (s: number): number => Math.round(((a >> s) & 255) * (1 - q) + ((b >> s) & 255) * q) << s; return f(16) | f(8) | f(0); };
const step = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** RIM. Up to here it is a cup. h: how much of the wall of the room behind it one sees (m) */
defProp('cuprim', (b, p) => {
  const l = num(p, 'l', 1.2) / 2, h = num(p, 'h', 1.1); b.tess = 0.4; b.mat(M.pPlastic, CHINA); const n = 12, arc = (t: number): V3 => [0, Math.sin(t) * 0.05, -0.03 - Math.cos(t) * 0.045];
  b.surf(1, n, (u, v) => { const q = arc(-1.9 + v * 4.1); return [l - u * 2 * l, q[1], Math.min(0, q[2] + 0.004)]; }, { uv: [2 * l, 0.2], color: (_u, v) => (v > 0.42 && v < 0.86 ? GOLD : CHINA) });
  b.mat(M.pTrim, GOLD).quad([l, -0.155, -0.004], [-l, -0.155, -0.004], [-l, -0.125, -0.004], [l, -0.125, -0.004]); b.mat(M.damaskGreen, 0xffffff).quad([l, 0.02, -0.007], [-l, 0.02, -0.007], [-l, h, -0.007], [l, h, -0.007], [0, 0, 2 * l, h]);
});
/** the edge of what they have filled: a gold line along it. l: how long */
defProp('goldline', (b, p) => { const l = num(p, 'l', 1.2) / 2; b.mat(M.pTrim, GOLD).box(0, 0.003, 0.05, 2 * l, 0.006, 0.05, { b: 0.002, skip: 'y' }); });

/** CUP. k 0: they are not open yet, and it stands on its head. 1: it is full. 2: somebody has had it. c: the flowers */
defProp('teacup', (b, p) => {
  const k = num(p, 'k', 1), c = num(p, 'c', 0x2f4f86), seg = 24; b.tess = 9; b.mat(M.pPlastic, 0xffffff);
  const band = (u: number, v: number, lo: number, hi: number, n: number): number => { if (v < lo || v > hi) return CHINA; const q = (v - lo) / (hi - lo), a = (u * n) % 1; return Math.hypot((a - 0.5) * 1.6, q - 0.5) < 0.34 ? c : Math.hypot((a < 0.5 ? a : a - 1) * 2, q - 0.5) < 0.2 ? mix(c, 0x7a9a5a, 0.6) : CHINA; };
  b.surf(seg, 7, (u, v) => { const a = u * PI2, r = 0.012 + 0.067 * v; return [Math.cos(a) * r, 0.004 + 0.013 * Math.pow(v, 2.2) - (v < 0.45 ? 0.002 : 0), Math.sin(a) * r]; }, { uv: [0.4, 0.07], two: true, color: (u, v) => (v > 0.95 ? GOLD : band(u, v, 0.62, 0.92, 8)) });
  const H = 0.058, prof = (v: number): number => (v < 0.12 ? 0.021 : 0.021 + 0.023 * Math.pow((v - 0.12) / 0.88, 0.55)), Y = (v: number): number => (k === 0 ? 0.008 + H * (1 - v) : 0.007 + H * v), s = k === 0 ? 1 : -1;
  b.surf(seg, 9, (u, v) => { const a = s * u * PI2, r = prof(v); return [Math.cos(a) * r, Y(v), Math.sin(a) * r]; }, { uv: [0.28, 0.06], color: (u, v) => (v > 0.96 ? GOLD : band(u, v, 0.45, 0.85, 7)) });
  if (k) b.surf(seg, 5, (u, v) => { const a = u * PI2, r = prof(1 - 0.86 * v) - 0.0014; return [Math.cos(a) * r, Y(1 - 0.86 * v), Math.sin(a) * r]; }, { uv: [0.28, 0.05], color: (_u, v) => (k === 2 && v > 0.36 && v < 0.5 ? 0xb58a58 : v < 0.05 ? GOLD : CHINA) }); else b.surf(seg, 1, (u, v) => { const a = u * PI2, r = 0.0205 * v; return [Math.cos(a) * r, Y(0) + 0.0005, Math.sin(a) * r]; }, { uv: [0.1, 0.02], color: () => 0xe6e1d4 });
  b.mat(M.pPlastic, CHINA).tube((k === 0 ? [[0.036, 0.022], [0.056, 0.02], [0.062, 0.036], [0.05, 0.052], [0.034, 0.05]] : [[0.038, 0.052], [0.056, 0.054], [0.063, 0.038], [0.05, 0.022], [0.034, 0.022]]).map(([x, y]) => [x, y, 0] as V3), 0.0035, 6, false);
  if (k) b.mat(M.pPlastic, k === 1 ? TEA : 0xa9743c).surf(20, 1, (u, v) => { const a = u * PI2, r = prof(k === 1 ? 0.82 : 0.1) * v; return [Math.cos(a) * r, Y(k === 1 ? 0.82 : 0.1), Math.sin(a) * r]; }, { uv: [0.1, 0.05] });
  if (k === 2) b.mat(M.pPaint, 0xa02c38).surf(8, 2, (u, v) => { const a = 2.2 + (u - 0.5) * 0.75, q = 1 - 0.24 * v * Math.sin(Math.PI * u), r = prof(q) + 0.0009; return [Math.cos(a) * r, Y(q), -Math.sin(a) * r]; }, { uv: [0.03, 0.01], two: true });
  b.mat(M.pTrim, 0xc4c6c8).tube([[-0.055, 0.0165, 0.034], [-0.02, 0.0175, 0.051], [0.026, 0.0165, 0.056]], 0.0016, 5); b.sphere(0.036, 0.0165, 0.055, 0.0105, 0.003, 0.007, 10);
  b.emit(X_SHADE, 0x0c0a06, 7).quad([-0.1, 0.0012, 0.1], [0.1, 0.0012, 0.1], [0.1, 0.0012, -0.1], [-0.1, 0.0012, -0.1], [0, 0, 1, 1]);
});
/** POT. For those who want more */
defProp('teapot', (b, p) => {
  const c = num(p, 'c', 0x2f4f86), prof: [number, number][] = [[0.045, 0], [0.05, 0.006], [0.062, 0.014], [0.092, 0.045], [0.1, 0.075], [0.092, 0.105], [0.066, 0.13], [0.05, 0.136]], at = (v: number): [number, number] => { const k = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(k)), f = k - i; return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f]; };
  b.tess = 9; b.mat(M.pPlastic, 0xffffff).surf(32, 21, (u, v) => { const a = -u * PI2, [r, y] = at(v); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, { uv: [0.6, 0.2], color: (u, v) => { const q = Math.hypot(((u * 6) % 1) - 0.5, (v - 0.58) * 3.4); return v > 0.97 || Math.abs(v - 0.1) < 0.025 ? GOLD : q < 0.2 ? c : q < 0.34 ? mix(c, 0x7a9a5a, 0.7) : CHINA; } });
  b.mat(M.pPlastic, CHINA).lathe(0, 0, [[0.052, 0.134], [0.05, 0.142], [0.034, 0.153], [0.012, 0.158], [0.006, 0.163], [0.013, 0.172], [0.011, 0.18], [0.001, 0.183]], 24); b.tube([[-0.085, 0.045, 0], [-0.13, 0.06, 0], [-0.15, 0.1, 0], [-0.182, 0.132, 0]], (t) => 0.022 - 0.012 * t, 12); b.tube([[0.08, 0.108, 0], [0.13, 0.118, 0], [0.155, 0.08, 0], [0.13, 0.04, 0], [0.086, 0.036, 0]], 0.0075, 9, false);
  b.emit(X_SHADE, 0x0c0a06, 8).quad([-0.16, 0.0012, 0.16], [0.16, 0.0012, 0.16], [0.16, 0.0012, -0.16], [-0.16, 0.0012, -0.16], [0, 0, 1, 1]);
});

/** TEA BAG. For a cup of this size. It hangs over the edge, which is at z = 0, into what is in front of it; the string and what is written on it lie on this side. dry: it is all over. deep: how far down the floor is there (m) */
defProp('teabag', (b, p, r) => {
  const w = num(p, 'w', 1.5), dry = num(p, 'dry', 0), deep = num(p, 'deep', 0.45), A: V3 = dry ? [0, -deep + 0.1, -0.5] : [0, 0.055, -0.22], B: V3 = dry ? [0, -deep + 0.07, -1.72] : [0, -0.085, -1.4], len = Math.hypot(B[1] - A[1], B[2] - A[2]), d: V3 = [0, (B[1] - A[1]) / len, (B[2] - A[2]) / len], n: V3 = [0, -d[2], d[1]], seeds = Array.from({ length: 260 }, () => [r.range(0.08, 0.92), r.range(0.2, 0.95), r.range(0.006, 0.02), r.range(0, 3)] as const);
  const wide = (t: number): number => w * (0.36 + 0.64 * step(0, 0.2, t)), thick = (s: number, t: number): number => (dry ? 0.6 : 1) * 0.15 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (s - 0.03) / 0.94)))), 0.6) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.02) / 0.96)))), 0.55);
  const at = (s: number, t: number, k: number): V3 => { const h = k * (thick(s, t) + 0.004) + 0.012 * Math.sin(s * 23 + t * 7) * Math.sin(t * 17 + s * 5) * step(0, 0.1, t); return [(s - 0.5) * wide(t), A[1] + d[1] * len * t + n[1] * h, A[2] + d[2] * len * t + n[2] * h]; };
  const paper = (s: number, t: number): number => { const e = Math.min(s, 1 - s, t, 1 - t), full = step(0.03, 0.12, e) * (0.62 + 0.38 * step(0.1, 0.55, t)); let k = 0; for (const [a, c, q, o] of seeds) { const x = (s - a) * w, y = (t - c) * len, u = Math.abs(x * Math.cos(o) + y * Math.sin(o)), v = Math.abs(-x * Math.sin(o) + y * Math.cos(o)); if (u < q * 2.4 && v < q) { k = 1; break; } } return mix(mix(dry ? 0xc49a62 : 0xd9bb83, 0x5b3516, 0.66 * full), 0x2c1808, k * 0.5 * full); };
  b.tess = 9; b.mat(M.pTrim, 0xffffff).surf(44, 36, (u, v) => at(1 - u, 1 - v, 1), { uv: [w, len], color: (u, v) => paper(1 - u, 1 - v) }); b.surf(22, 18, (u, v) => at(u, 1 - v, -0.45), { uv: [w, len], color: () => 0xb58a55 });
  b.mat(M.pTrim, 0xb9bcbe); const top = at(0.5, 0.045, 1); b.push(top[0], top[1] + 0.012, top[2], 0, -18); b.box(0, 0, 0, 0.1, 0.012, 0.014, { b: 0.003 }); b.pop();
  const line: V3[] = dry ? [[0, A[1] + 0.03, A[2] - 0.02], [-0.03, -0.12, -0.12], [-0.02, 0.012, 0.03], [0.06, 0.007, 0.2], [0.2, 0.007, 0.36], [0.05, 0.007, 0.52], [0.13, 0.009, 0.72]] : [[0, top[1] + 0.012, top[2]], [0.005, 0.05, -0.09], [0.012, 0.012, 0.03], [0.09, 0.007, 0.2], [-0.02, 0.007, 0.38], [0.07, 0.007, 0.56], [0.12, 0.009, 0.72]]; b.mat(M.pFabric, 0xf0eadb).tube(line.flatMap((q, i) => { if (!i) return [q]; const o = line[i - 1]; return [0.33, 0.66, 1].map((k) => [o[0] + (q[0] - o[0]) * k, o[1] + (q[1] - o[1]) * k, o[2] + (q[2] - o[2]) * k] as V3); }), 0.0065, 6);
  b.push(0.14, 0.006, 0.98, 186, 90); b.mat(M.pPaint, 0xf4efe2).box(0, 0, 0.002, 0.52, 0.56, 0.004, { b: 0 }); b.mat(M.pPaint, 0x7c2a22); for (const [x, y, a, c] of [[0, 0.255, 0.47, 0.012], [0, -0.255, 0.47, 0.012], [0.232, 0, 0.012, 0.52], [-0.232, 0, 0.012, 0.52]]) b.quad([x + a / 2, y - c / 2, -0.0015], [x - a / 2, y - c / 2, -0.0015], [x - a / 2, y + c / 2, -0.0015], [x + a / 2, y + c / 2, -0.0015], undefined, 9); stencil(b, 'TEA', 0, 0.125, -0.002, 0.13, 0x7c2a22); stencil(b, 'ROOM', 0, -0.035, -0.002, 0.13, 0x7c2a22); stencil(b, 'ONE BAG PER ROOM', 0, -0.17, -0.002, 0.03, 0x7c2a22); b.pop();
  b.occBox(0, dry ? 0.09 - deep : (0.2 - deep) / 2, (A[2] + B[2]) / 2, w * 0.8, dry ? 0.18 : 0.2 + deep, Math.abs(B[2] - A[2]) * 0.86, { light: false });
});

/** SUGAR. One lump. s: how large (m). k 1: it has been in for a while */
defProp('sugar', (b, p, r) => {
  const s = num(p, 's', 0.52), h = s / 2, k = num(p, 'k', 0), o = r.range(0, 9); b.mat(M.pWool, 0xfbfaf6).tri();
  const q = (e: number, f: number): number => Math.sign(Math.cos(e)) * Math.pow(Math.abs(Math.cos(e)), f), z = (e: number, f: number): number => Math.sign(Math.sin(e)) * Math.pow(Math.abs(Math.sin(e)), f), f = k ? 0.4 : 0.14, sag = k ? 0.72 : 1;
  b.surf(48, 26, (u, v) => { const a = -u * PI2, e = (v - 0.5) * Math.PI, c = q(e, f), wob = 1 + (k ? 0.055 : 0.008) * (Math.sin(a * 5 + o) * Math.sin(v * 11 + o) + 0.6 * Math.sin(a * 11 + v * 17)), flare = k ? 1 + 0.3 * Math.pow(1 - v, 2.4) : 1; return [h * c * q(a, f) * wob * flare, h * sag + h * sag * z(e, f), h * c * z(a, f) * wob * flare]; }, { uv: [4 * s, 2 * s] });
  b.occBox(0, h * sag, 0, s * 0.96, s * sag, s * 0.96);
});
/** LEMON. A slice of it, floating */
defProp('lemonslice', (b, p, r) => {
  const R = num(p, 'r', 0.6), T = 0.035, n = 10, o = r.range(0, 1); b.tess = 9; b.mat(M.pPlastic, 0xffffff);
  const c = (a: number, q: number): number => { const e = ((((a / PI2) * n + o) % n) + n) % 1, m = Math.min(e, 1 - e) * (PI2 / n) * q * R; return q > 0.95 ? 0xe9b21a : q > 0.87 || q < 0.06 || m < 0.011 ? 0xfbf1cc : mix(0xf4cf3e, 0xfae682, 0.5 + 0.5 * Math.sin(e * 41 + q * 3) * Math.sin(q * 26 + e * 9)); };
  for (const s of [1, -1]) b.surf(120, 13, (u, v) => { const a = s * u * PI2, q = 0.01 + 0.99 * v; return [Math.cos(a) * q * R, s * T * (1 - 0.12 * step(0.86, 0.8, q)), Math.sin(a) * q * R]; }, { uv: [2, 0.6], color: (u, v) => c(s * u * PI2, 0.01 + 0.99 * v) });
  b.surf(72, 2, (u, v) => { const a = -u * PI2, l = R + 0.012 * Math.sin(v * Math.PI); return [Math.cos(a) * l, T * (2 * v - 1), Math.sin(a) * l]; }, { uv: [3, 0.07], color: () => 0xe9b21a });
});
/** SPOON. It stands in it and leans on the wall behind, which is at z = 0. l: how long (m) */
defProp('bigspoon', (b, p) => {
  const l = num(p, 'l', 3.5), W = 0.31, D = 0.46, down = num(p, 'flat', 0), lean = down ? 0 : 27, sil = 0xb4b8bc; b.tess = 9; if (down) b.push(0, 0.02, 0, 0, -88); else b.push(0, 0.04, -Math.sin((lean * Math.PI) / 180) * l - 0.05, 0, -lean);
  b.mat(M.pPlastic, sil); for (const s of [1, -1]) b.surf(26, 14, (u, v) => { const x = (u - 0.5) * 2, y = (v - 0.5) * 2, e = Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.16 * y), h = Math.max(0, 1 - x * x) * Math.pow(Math.max(0, 1 - y * y), 0.75); return [-s * x * W * e, D + y * D, 0.12 * h + (s > 0 ? 0 : 0.012)]; }, { uv: [0.6, 0.9] });
  const w = (v: number): number => 0.034 + 0.055 * Math.pow(Math.max(0, (v - 0.35) / 0.65), 2) + 0.07 * Math.pow(1 - v, 10), y = (v: number): number => 2 * D - 0.03 + v * (l - 2 * D), bow = (v: number): number => -0.09 * Math.sin(Math.PI * Math.min(1, v * 1.15)) + 0.05 * Math.pow(v, 6);
  b.surf(16, 26, (u, v) => { const a = -u * PI2, q = v > 0.965 ? Math.sqrt(Math.max(0.0001, 1 - Math.pow((v - 0.965) / 0.035, 2))) : 1; return [Math.cos(a) * w(v) * q, y(v), Math.sin(a) * 0.014 * q + bow(v)]; }, { uv: [0.3, l] }); b.pop();
  if (!down) { const z0 = -Math.sin((lean * Math.PI) / 180) * l; b.occCyl(0, z0, 0, 1.4, 0.3, { light: false }).occCyl(0, z0 * 0.6, 0, 2, 0.12, { light: false }); }
});
/** LIPSTICK. Where somebody has drunk from. It is at the rim, which is at y = 0, and there is a little that has run down. w: how wide the mouth is (m), h: how far down it has run */
defProp('lipmark', (b, p, r) => {
  const w = num(p, 'w', 1.7) / 2, run = num(p, 'h', 2.9), o = r.range(0, 5), z = -0.0045; b.mat(M.pPaint, 0x9c2736);
  const lip = (x: number, y: number): number => { const q = x / w, top = -0.035 - 0.015 * Math.sin(x * 9 + o), low = -0.5 * Math.pow(Math.max(0, 1 - q * q), 0.72) - 0.02, crease = (0.02 + 0.012 * Math.sin(x * 13 + o * 2)) * Math.sin(x * 61 + 3 * Math.sin(x * 7 + o) + y * 4) + 0.013 * Math.sin(x * 117 + 2 * Math.sin(x * 19) + y * 9), fade = 0.055 * step(-0.16, -0.5, y) + 0.05 * Math.pow(Math.abs(q), 3); return Math.max(y - top, low - y) * 0.55 + crease + fade - 0.012 + 0.012 * Math.sin(x * 23 + y * 31); };
  skin(b, (x, y) => lip(x, y), (x, y) => [-x, y, z], [-w * 1.04, -0.6, w * 1.04, 0.02], 230, 74, { color: (x, y) => mix(0x9c2736, 0xc4606a, 0.22 + 0.16 * Math.sin(x * 61 + y * 4) + 0.12 * Math.sin(x * 173) + 0.4 * step(-0.2, -0.5, y)) });
  b.mat(M.pPaint, 0xb98a55); for (const [x, a, t] of [[-0.34, 0.018, 1], [0.16, 0.012, 0.72], [0.42, 0.008, 0.42]]) { const L = run * t; b.surf(3, 26, (u, v) => { const e = a * (1 + 0.5 * Math.sin(v * 21 + x * 9) * 0.4 + (v < 0.05 ? 0.9 * (1 - v / 0.05) : 0)); return [x + 0.012 * Math.sin(v * 7 + x * 5) + (0.5 - u) * 2 * e, -0.5 * Math.pow(Math.max(0, 1 - (x / w) ** 2), 0.72) - L * (1 - v), z + 0.0008]; }, { uv: [0.03, L], color: (_u, v) => mix(0xa06c34, 0xd2b182, v) }); }
});
/** LEAVES. What is left on the bottom. Some people can read it. k 0: n of them, somewhere on w × l, 1: they have come to lie like something that has been described before */
defProp('tealeaves', (b, p, r) => {
  const k = num(p, 'k', 0), n = num(p, 'n', 300), hole = num(p, 'hole', 0), w = num(p, 'w', 6) / 2, l = num(p, 'l', 5) / 2; b.mat(M.pTrim, 0x2a1608);
  // facing its left: a body, a head with a snout and two ears, a tail, and the legs, of which there are said to be some
  const e = (x: number, y: number, cx: number, cy: number, a: number, c: number): boolean => ((x - cx) / a) ** 2 + ((y - cy) / c) ** 2 < 1, bar = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, q: number): boolean => { const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) < q; };
  const dog = (x: number, y: number): boolean => e(x, y, 0, 0.05, 0.62, 0.27) || e(x, y, 0.76, 0.4, 0.23, 0.2) || bar(x, y, 0.8, 0.34, 1.1, 0.28, 0.085) || bar(x, y, 0.5, 0.15, 0.68, 0.34, 0.15) || bar(x, y, 0.62, 0.55, 0.56, 0.72, 0.06) || bar(x, y, 0.84, 0.56, 0.9, 0.73, 0.06) || bar(x, y, -0.56, 0.16, -0.92, 0.5, 0.055) || [-0.46, -0.26, 0.04, 0.26, 0.46].some((q) => bar(x, y, q, -0.05, q + 0.03, -0.66, 0.062));
  for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
    let x: number, z: number; if (k) { x = r.range(-1.05, 1.25); z = r.range(-0.8, 0.85); if (!dog(x, z)) continue; } else { const a = r.range(0, PI2), q = hole + (1 - hole) * Math.pow(r.next(), 0.62); x = Math.cos(a) * q * w; z = Math.sin(a) * q * l; if (Math.sin(a * 2 - q * 9 + 0.6) < r.range(-0.4, 0.75)) continue; } i++;
    const a = r.range(0, PI2), L = r.range(0.03, 0.075) * (k ? 0.9 : 1.15), W = r.range(0.007, 0.014), C = Math.cos(a), S = Math.sin(a), up = r.range(0.003, 0.02), y = 0.0035 + r.range(0, 0.003), c = r.chance(0.12) ? 0x6b3d16 : r.chance(0.4) ? 0x3b200c : 0x241206, at = (u: number, v: number): V3 => [x + C * u * L - S * v * W, y + up * u * u * (u > 0 ? 1 : 0.4), -z + S * u * L + C * v * W];
    b.mat(M.pTrim, c); for (const [u0, u1] of [[-1, 0], [0, 1]]) b.quad(at(u0, 1), at(u1, 1), at(u1, -1), at(u0, -1), undefined, 9);
  }
});
