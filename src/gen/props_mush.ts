/**
 * THE MUSH ROOM. Two words, that is how it has been written down. They come up overnight, where it is damp, and nobody can tell which of them are good. Whoever heard that they are rooms has looked closely: so that is where rooms come from.
 * They are small at first, and somebody has the light on already. See named.ts and game/village.ts.
 */
import { FILM, MB } from '../build/mb.ts';
import { V3 } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { M, X_EMIT, X_SHADE } from '../world/mats.ts';
import { defProp, num } from './registry.ts';
import { stencil } from './props_store.ts';
import { skin } from './props_third.ts';

const PI2 = Math.PI * 2;
const mix = (a: number, b: number, t: number): number => { const q = Math.max(0, Math.min(1, t)), f = (s: number): number => Math.round(((a >> s) & 255) * (1 - q) + ((b >> s) & 255) * q) << s; return f(16) | f(8) | f(0); };
const step = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const FLESH = 0xe9e0cc, GILL = 0xdcc3a8, WARM = 0xffe2a0, FRAME = 0xe3d9c2;

/** CAP. The big one, from the floor to above the lamps. r: how far it reaches (m), y: how high its rim is. Number 1: there is a door in its stem. home: somebody is in */
defProp('mushcap', (b, p, r) => {
  const R = num(p, 'r', 4.4), Y = num(p, 'y', 3.05), r0 = 0.52, N = 112, lean = (y: number): number => 0.22 * Math.pow(Math.max(0, y) / Y, 2), cx = lean(Y); b.tess = 9;
  /** how low the gills hang at q (0 at the stem, 1 at the rim), and how deep they are */
  const low = (q: number): number => Y + 0.42 * Math.pow(1 - q, 2) - 0.07 * Math.sin(Math.PI * q) + 0.1 * Math.pow(q, 9), deep = (q: number): number => 0.03 + 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, q), 0.8)), 0.75), at = (a: number, q: number, y: number): V3 => { const l = r0 + (R - r0) * q; return [cx + Math.cos(a) * l, y, Math.sin(a) * l]; };
  // what the gills hang from
  b.mat(M.pTrim, 0xffffff).surf(84, 9, (u, v) => at(u * PI2, 1 - v, low(1 - v) + deep(1 - v)), { uv: [6, 1], color: (_u, v) => mix(0x6d5140, 0x4a3428, Math.sin(Math.PI * v)) });
  // the gills: one after the other, and between two of them one that does not go all the way in
  for (let i = 0; i < N * 2; i++) {
    const short = i & 1, a0 = ((i + r.range(-0.16, 0.16)) / (N * 2)) * PI2, w = r.range(0.002, 0.006), f = r.range(0, 6), q0 = short ? r.range(0.4, 0.6) : 0, n = short ? 6 : 11, tone = r.range(-0.12, 0.12), k = 1 - r.range(0, 0.1), way = (q: number): number => a0 + w * Math.sin(q * 9 + f), hang = (q: number): number => low(q) + (1 - k * (short ? step(q0 - 0.02, q0 + 0.14, q) : 1)) * deep(q);
    const c = (_u: number, v: number): number => mix(mix(GILL, tone > 0 ? 0xffffff : 0x8a6a52, Math.abs(tone)), 0x6f5342, 0.12 + 0.88 * Math.pow(v, 0.7));
    for (const s of [-1, 1]) b.surf(n, 1, (u, v) => { const q = q0 + (0.995 - q0) * (s > 0 ? u : 1 - u), y = hang(q); return at(way(q) + (s * 0.0045 * (1 - v)) / (r0 + (R - r0) * q), q, y + v * (low(q) + deep(q) - y + 0.004)); }, { uv: [2, 0.4], color: c });
    b.surf(n, 1, (u, v) => { const q = q0 + (0.995 - q0) * u; return at(way(q) + ((v - 0.5) * 0.009) / (r0 + (R - r0) * q), q, hang(q)); }, { uv: [2, 0.02], color: () => mix(GILL, 0xffffff, 0.25 + tone) });
  }
  // the hat itself: it is split a little where it was in a hurry, and lighter towards the rim
  const streak = Array.from({ length: 128 }, () => r.next()), S = (u: number): number => streak[Math.floor(((u % 1) + 1) * 128) % 128];
  b.mat(M.pTrim, 0xffffff).surf(128, 18, (u, v) => { const a = -u * PI2, l = R - 0.03 + 0.05 * Math.sin(a * 5 + 1) * (1 - v), k = (v - 0.12) / 0.88, x = v < 0.12 ? l + 0.075 * Math.sin((v / 0.12) * Math.PI) : l * Math.cos(k * Math.PI * 0.5), y = low(1) + 0.02 + (v < 0.12 ? v * 1.5 : 0.18 + 1.55 * Math.sin(k * Math.PI * 0.5)); return [cx + Math.cos(a) * Math.max(0.05, x), y, Math.sin(a) * Math.max(0.05, x)]; }, { uv: [20, 4], color: (u, v) => mix(mix(0xc7a679, 0x6e4428, Math.pow(v, 0.8) * 1.25), 0x5a3520, 0.42 * S(u) * step(0.05, 0.3, v)) });
  // what it stands on, with the door let into it, and the collar it has grown out of
  const zD = -0.84, wide = (y: number): number => 0.54 + 0.24 * Math.exp(-Math.pow((y - 0.2) / 0.5, 2)) + 0.1 * step(Y - 0.6, Y + 0.4, y), top = Y + 0.62;
  b.mat(M.pTrim, 0xffffff).surf(84, 26, (u, v) => { const a = -u * PI2, y = Math.pow(v, 1.15) * top, l = wide(y) * (1 + 0.022 * Math.sin(a * 3 + y * 1.1) + 0.012 * Math.sin(a * 11 + y * 0.6)); return [lean(y) + Math.cos(a) * l, y, Math.sin(a) * l]; }, { uv: [4, 3.4], color: (u, v) => { const n = 0.5 + 0.5 * Math.sin(u * 72 * 2.4 + Math.sin(v * 9 + u * 31) * 1.6); return mix(mix(FLESH, 0xb9a583, 0.32 * n + 0.1), 0x7b6a4e, 0.75 * Math.exp(-v * 16) + 0.22 * step(0.86, 1, v)); } });
  b.surf(84, 7, (u, v) => { const a = -u * PI2, w = 1 + 0.10 * v * v * Math.sin(a * 13 + 2 * Math.sin(a * 3)), l = wide(2.62) + 0.012 + 0.34 * Math.pow(v, 0.7) * w, y = 2.62 - 0.36 * v * v * (1 + 0.16 * Math.sin(a * 13 + 1.2 + 2 * Math.sin(a * 3))) + 0.05 * Math.sin(v * Math.PI); return [lean(2.62) + Math.cos(a) * l, y, Math.sin(a) * l]; }, { uv: [4, 0.6], two: true, color: (_u, v) => mix(FLESH, 0xa98a62, 0.7 * v * v) });
  b.push(lean(0.9), 0, zD); b.mat(M.pPaint, 0xe6dcc4); for (const s of [-1, 1]) b.box(s * 0.455, 1.0, 0.27, 0.07, 2.0, 0.62, { b: 0.006, skip: 'yZ' }); b.box(0, 2.03, 0.27, 0.98, 0.07, 0.62, { b: 0.006, skip: 'Z' }); b.mat(M.pPaint, 0x33443b).box(0, 1.004, 0.025, 0.84, 1.98, 0.045, { b: 0.004, skip: 'YZ' }); for (const [y, h] of [[0.5, 0.62], [1.4, 0.8]]) for (const s of [-1, 1]) b.box(s * 0.19, y, 0.0, 0.27, h, 0.012, { b: 0.004, skip: 'Z' });
  b.mat(M.pMetal, 0xc9a85c); b.box(0, 0.94, -0.002, 0.24, 0.05, 0.01, { b: 0.002 }); b.sphere(-0.36, 1.0, -0.036, 0.028, 0.028, 0.028, 14); b.cyl([-0.36, 1, 0.0], [-0.36, 1, -0.03], 0.012, 0.01, 10); b.mat(M.pMetal, 0xc9a85c).cyl([0, 1.52, 0.0], [0, 1.52, -0.007], 0.014, 0.014, 14, { cap1: true }); stencil(b, '1', 0, 1.86, -0.003, 0.075, 0xc9a85c);
  if (p.home) { b.emit(X_EMIT, 0xffdf9c, 5, FILM).quad([0.42, 0.001, 0.02], [-0.42, 0.001, 0.02], [-0.42, 0.014, 0.02], [0.42, 0.014, 0.02]); b.lightRect([0, 0.014, -0.03], [-0.38, 0, 0], [0, 0.008, 0], [560, 560, 560], FILM, 3.4); }
  b.mat(M.pFabric, 0x5a4a34).box(0, 0.008, -0.36, 0.72, 0.016, 0.42, { b: 0.004, skip: 'y' }); b.pop();
  b.occBox(lean(0.9), 1.0, zD + 0.29, 0.98, 2.06, 0.6, { light: false });
  b.occCyl(cx, 0, Y + 0.62, Y + 1.5, R - 0.12, { solid: false }).occCyl(0.03, 0, 0, 2.0, 0.5, { solid: false }).occCyl(cx * 0.7, 0, 2.0, Y + 0.5, 0.46, { solid: false }).occCyl(0, 0, 0, 2.2, 0.76, { light: false });
});

/** the light of a window, which is not large. It can be put out: what glows is loose, and goes in behind something dark. How many of them are lit is in game/village.ts */
const pane = (b: MB, x: number, y: number, z: number, s: number, h: number, lit: number, shine: number): void => {
  const t = s * 0.09, e = s * 0.06, back = b.verts; if (lit) { b.emit(X_EMIT, WARM, 4.6).quad([x + s / 2, y, z], [x - s / 2, y, z], [x - s / 2, y + h, z], [x + s / 2, y + h, z]); b.loose(back, 0); }
  b.mat(M.pPlastic, 0x1a1612).quad([x + s / 2, y, z + 0.004], [x - s / 2, y, z + 0.004], [x - s / 2, y + h, z + 0.004], [x + s / 2, y + h, z + 0.004]); b.mat(M.pPaint, FRAME);
  for (const q of [-1, 0, 1]) b.quad([x + (q * s) / 2 + t, y - t, z - e], [x + (q * s) / 2 - t, y - t, z - e], [x + (q * s) / 2 - t, y + h + t, z - e], [x + (q * s) / 2 + t, y + h + t, z - e], undefined, 9); for (const q of [0, 0.5, 1]) b.quad([x + s / 2 + t, y + q * h - t, z - e * 1.02], [x - s / 2 - t, y + q * h - t, z - e * 1.02], [x - s / 2 - t, y + q * h + t, z - e * 1.02], [x + s / 2 + t, y + q * h + t, z - e * 1.02], undefined, 9);
  if (lit && shine) { const k = (0.8 * shine) / (s * h); b.lightRect([x, y + h / 2, z - e - 0.012], [-s / 2, 0, 0], [0, h / 2, 0], [k, k, k], FILM, 6.5); }
};
const front = (b: MB, x: number, y: number, z: number, w: number, h: number, c: number, no: string): void => { // a door like any other
  const t = w * 0.09; b.mat(M.pPaint, FRAME).box(x, y + h / 2 + t / 2, z + w * 0.06, w + 2 * t, h + t, w * 0.12, { b: 0, skip: 'yZ' }); b.mat(M.pPaint, c).box(x, y + h / 2, z - w * 0.01, w, h, w * 0.06, { b: 0, skip: 'yZ' }); b.mat(M.pPaint, mix(c, 0, 0.35)); for (const [a, k] of [[0.08, 0.34], [0.5, 0.4]]) b.quad([x + w * 0.34, y + h * a, z - w * 0.055], [x - w * 0.34, y + h * a, z - w * 0.055], [x - w * 0.34, y + h * (a + k), z - w * 0.055], [x + w * 0.34, y + h * (a + k), z - w * 0.055], undefined, 9);
  b.mat(M.pMetal, 0xc9a85c).sphere(x - w * 0.38, y + h * 0.46, z - w * 0.09, w * 0.05, w * 0.05, w * 0.05, 6); if (no) stencil(b, no, x, y + h + t * 2.4, z - w * 0.03, w * 0.32, 0x3a2c20);
};
/** a cap: how far it reaches, how high it is, where its rim is */
const hat = (b: MB, R: number, H: number, y: number, c: number, spots: number, r: RNG, seg = 20): void => {
  b.mat(M.pTrim, 0xffffff); const w = r.range(0, 6), n = Array.from({ length: spots }, () => [r.range(0, PI2), r.range(0.1, 0.85), r.range(0.09, 0.2)] as const), dent = r.range(0.02, 0.06), edge = (a: number): number => 1 + dent * Math.sin(a * 3 + w), sag = (a: number): number => R * 0.05 * Math.sin(a * 2 + w);
  b.surf(seg, 8, (u, v) => { const a = -u * PI2, l = R * Math.pow(Math.max(0, Math.cos(v * Math.PI * 0.5)), 0.8) * (1 + (edge(a) - 1) * (1 - v)); return [Math.cos(a) * Math.max(l, 0.004 * R), y + H * Math.sin(v * Math.PI * 0.5) - sag(a) * (1 - v), Math.sin(a) * Math.max(l, 0.004 * R)]; }, { uv: [2, 0.6], color: (u, v) => { const a = u * PI2, q = Math.cos(v * Math.PI * 0.5); let s = 0; for (const [b0, q0, e] of n) s = Math.max(s, step(e, e * 0.6, Math.hypot(Math.abs(((a - b0 + Math.PI * 3) % PI2) - Math.PI) * q0, q - q0))); return mix(mix(mix(c, 0xffffff, 0.22), mix(c, 0x2a1408, 0.3), v * 1.3), 0xeee4cc, s); } });
  b.surf(seg * 2, 2, (u, v) => { const a = u * PI2, l = R * 0.995 * (1 - v * 0.8) * (1 + (edge(a) - 1) * (1 - v)); return [Math.cos(a) * l, y - sag(a) * (1 - v) + 0.09 * R * Math.sin(v * Math.PI * 0.6), Math.sin(a) * l]; }, { uv: [1, 0.2], color: (u, v) => mix(Math.round(u * seg * 2) & 1 ? 0xd9c3a4 : 0x8a6f55, 0x5a4434, v * 0.5) });
};
const CAPS = [0xa9744a, 0xcdb48c, 0x8d867c, 0xb98a50, 0x9a5a3c], DOORS = [0x35523f, 0x6a2c22, 0x2c3f5a, 0x5a4630, 0x4a4a48];
/**
 * MUSHLING. A small one. h: how high it is (m). k 0: there is a room in it, 1: just a mushroom, 2: it grows out of a wall, and is a balcony, 3: several of them out of one hole, 4: somebody has picked it, and this is what was left standing.
 * home: somebody has the light on (2: and it falls on what is around it), n: the number on the door, late: it is not there yet, loose: it does not stand there any more, and lies in something. nod, roll: how
 */
defProp('mushling', (b, p, r) => {
  const h = num(p, 'h', 0.4), k = num(p, 'k', 0), c = num(p, 'c', r.pick(CAPS)), on = num(p, 'home', 0), no = p.n ? String(p.n) : '', solid = !num(p, 'late', 0) && !num(p, 'loose', 0); b.tess = 9; if (p.nod || p.roll) b.push(0, 0, 0, 0, num(p, 'nod', 0), num(p, 'roll', 0));
  const shade = (x: number, z: number, s: number): void => { if (!num(p, 'loose', 0)) b.emit(X_SHADE, 0x0c0a06, 9).quad([x - s, 0.0045, z + s], [x + s, 0.0045, z + s], [x + s, 0.0045, z - s], [x - s, 0.0045, z - s], [0, 0, 1, 1]); };
  const one = (x: number, z: number, H: number, home: boolean, tilt: number, way: number): void => {
    const s = H * (home ? 0.185 : r.range(0.075, 0.12)), cut = k === 4, top = H * (cut ? 0.385 : r.range(0.6, 0.68)), R = H * (home ? r.range(0.42, 0.5) : r.range(0.3, 0.46)), wide = (y: number): number => s * (1 + (home ? 0.15 : 0.42) * Math.exp(-Math.pow((y / H - 0.05) / 0.12, 2)) - 0.12 * (y / H)); b.push(x, 0, z, way, tilt); b.mat(M.pTrim, 0xffffff);
    b.surf(home ? 20 : 12, cut ? 4 : 6, (u, v) => { const a = -u * PI2, y = v * (top + (cut ? 0.012 * Math.sin(a + 2) : 0.05 * H)), l = wide(y); return [Math.cos(a) * l, y, Math.sin(a) * l]; }, { uv: [0.6, 0.6], color: (u, v) => mix(FLESH, 0x8a7656, 0.35 * (0.5 + 0.5 * Math.sin(u * 60)) * 0.6 + 0.6 * Math.exp(-v * 9)) });
    if (cut) b.mat(M.pTrim, 0xffffff).surf(20, 2, (u, v) => { const a = u * PI2, l = wide(top) * (0.02 + 0.98 * v); return [Math.cos(a) * l, top + 0.012 * Math.sin(a + 2) * v + 0.0015, Math.sin(a) * l]; }, { uv: [0.3, 0.1], color: (_u, v) => mix(0xf4eddb, 0xe2d5b8, v) }); else hat(b, R, H * r.range(0.3, 0.42), top, c, r.chance(0.18) ? 9 : 0, r, home ? 24 : 18);
    if (home) { front(b, 0, H * 0.012, -wide(H * 0.1) - H * 0.006, H * 0.15, H * 0.3, r.pick(DOORS), no); if (!cut) pane(b, 0, H * 0.44, -wide(H * 0.48) - H * 0.006, H * 0.115, H * 0.115, on, on > 1 ? 1 : 0); }
    b.pop(); shade(x, z, s * 2.4); if (solid && !cut) b.occCyl(x, z, top + 0.04 * H, top + 0.24 * H, R * 0.8, { solid: false }); };
  if (k === 2) { // out of the wall: h is how far it reaches into the room
    const R = h, edge = (a: number): number => R * (1 + 0.07 * Math.sin(a * 5 + 1) + 0.04 * Math.sin(a * 9)) * (0.72 + 0.28 * Math.sin(a)), at = (a: number, q: number, y: number): V3 => [Math.cos(a) * edge(a) * q * 1.25, y, -Math.sin(a) * edge(a) * q - 0.004], rim = 0.018 * R * Math.sin(14); b.mat(M.pTrim, 0xffffff);
    b.surf(30, 6, (u, v) => at((1 - u) * Math.PI, v, 0.018 * R * Math.sin(v * 14) + 0.1 * R * (1 - v)), { uv: [1, 0.4], color: (_u, v) => mix(mix(c, 0x3a2414, 0.35), Math.sin(v * 21) > 0.2 ? mix(c, 0xffffff, 0.35) : c, 0.35 + 0.65 * v) }); b.surf(30, 2, (u, v) => { const q = at((1 - u) * Math.PI, 1, rim); return [q[0] * (1 - 0.02 * v), q[1] - 0.09 * R * v, q[2] * (1 - 0.02 * v)]; }, { uv: [1, 0.1], color: () => 0xeadfc6 }); b.surf(30, 4, (u, v) => at((1 - u) * Math.PI, v * 0.98, rim - 0.09 * R - 0.5 * R * Math.pow(1 - v, 1.6)), { uv: [1, 0.4], flip: true, color: (_u, v) => mix(0x9c8462, 0xe6d8ba, v) });
    front(b, R * 0.34, 0.115 * R, -0.006, R * 0.36, R * 0.78, r.pick(DOORS), no); pane(b, -R * 0.36, 0.42 * R, -0.008, R * 0.34, R * 0.34, on, on > 1 ? 0.8 : 0); if (solid) b.occBox(0, -0.02 * R, -R * 0.45, R * 2, 0.1 * R, R * 0.8, { solid: false }); return;
  }
  if (k === 3) { const n = r.irange(5, 8); for (let i = 0; i < n; i++) { const a = (i / n) * PI2 + r.range(-0.3, 0.3), l = i ? h * r.range(0.16, 0.36) : 0; one(Math.cos(a) * l, Math.sin(a) * l, h * r.range(0.45, 1), false, i ? r.range(6, 16) : 0, (Math.atan2(Math.cos(a), -Math.sin(a)) * 180) / Math.PI); } return; }
  one(0, 0, h, k !== 1, r.range(-3, 3), 0);
});
/** MOSS. It has been damp here for a while. r: how far it has got (m), t: how thick it is */
defProp('moss', (b, p, r) => {
  const R = num(p, 'r', 0.7), T = num(p, 't', 0.026), w = [r.range(0, 6), r.range(0, 6), r.range(0, 6)], out = (x: number, z: number): number => { const a = Math.atan2(z, x); return Math.hypot(x, z) - R * (0.74 + 0.14 * Math.sin(a * 2 + w[0]) + 0.1 * Math.sin(a * 5 + w[1]) + 0.05 * Math.sin(a * 11 + w[2])); }, n = Math.max(10, Math.round(R * 22)), c = num(p, 'c', 0x5d6b34);
  b.mat(M.foliage, c).tri(); skin(b, (x, z) => out(x, -z), (x, z) => { const d = Math.max(0, -out(x, -z)); return [x, 0.0035 + T * (0.75 * (1 - Math.exp(-d / 0.05)) + 0.25 * Math.sin(x * 23 + w[1]) * Math.sin(z * 19 + w[2]) * Math.min(1, d / 0.1)), -z]; }, [-R * 1.1, -R * 1.1, R * 1.1, R * 1.1], n, n, { color: (x, z) => mix(c, 0x9aa04a, 0.5 + 0.5 * Math.sin(x * 17 + w[0]) * Math.sin(z * 13 + w[1])) });
});
/** MUSH BASKET. A nice afternoon for it. What is in it is put there by whoever puts it there. And the knife */
defProp('mushbasket', (b) => {
  const a = 0.27, c = 0.2, h = 0.2, at = (t: number, y: number, k: number): V3 => { const q = (0.86 + 0.14 * (y / h)) * k; return [Math.cos(t) * a * q, y, Math.sin(t) * c * q]; }, rows = 9, ribs = 44; b.tess = 9; b.mat(M.pTrim, 0xffffff);
  const weave = (i: number, j: number): number => (((i >> 1) + j) & 1 ? 1 : -1);
  for (const s of [1, -1]) b.surf(ribs * 2, rows * 2, (u, v) => { const i = Math.round(u * ribs * 2), j = Math.min(rows - 1, Math.floor(v * rows)), f = Math.sin(((v * rows) % 1) * Math.PI); return at(-s * u * PI2, v * h, 1 + 0.02 * f * weave(i, j) * (i & 1 ? 1 : 0.3) - (s < 0 ? 0.05 : 0)); }, { uv: [2, 0.4], color: (u, v) => { const i = Math.round(u * ribs * 2), j = Math.min(rows - 1, Math.floor(v * rows)), f = Math.sin(((v * rows) % 1) * Math.PI); return mix(0x4a3218, weave(i, j) > 0 ? 0xc29a5c : 0xa67e46, 0.35 + 0.65 * f); } });
  b.surf(40, 1, (u, v) => { const q = at(u * PI2, 0.012, 0.97 * v + 0.012); return q; }, { uv: [0.4, 0.2], color: () => 0x8f6c3c });
  b.mat(M.pTrim, 0xb58c50); b.tube(Array.from({ length: 41 }, (_, i) => at((i / 40) * PI2, h, 0.99)), 0.0105, 8, false); b.tube(Array.from({ length: 41 }, (_, i) => at((i / 40) * PI2, 0.006, 0.99)), 0.009, 6, false);
  for (const s of [-1, 1]) b.tube(Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * Math.PI; return [Math.cos(t) * a * 0.99, h - 0.02 + Math.sin(t) * 0.24, s * 0.009 + 0.005 * Math.sin(t * 14 + (s > 0 ? 0 : Math.PI))] as V3; }), 0.0075, 7, false);
  b.emit(X_SHADE, 0x0c0a06, 9).quad([-0.42, 0.0045, 0.34], [0.42, 0.0045, 0.34], [0.42, 0.0045, -0.34], [-0.42, 0.0045, -0.34], [0, 0, 1, 1]);
  b.occCyl(0, 0, 0, h, 0.2, { solid: false }).occCyl(0, 0, 0, 0.6, 0.24, { light: false });
});
defProp('mushknife', (b) => {
  b.push(0, 0.014, 0, 0, 0, 90, 1.25); b.mat(M.pTrim, 0x8a5a34).surf(12, 12, (u, v) => { const a = -u * PI2, t = Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.9)), w = 0.011 * Math.pow(t, 0.35); return [Math.cos(a) * w * 0.72, 0, 0].map((e, i) => (i === 0 ? e : i === 1 ? Math.sin(a) * w * 1.05 : 0.10 - v * 0.10)) as V3; }, { uv: [0.06, 0.1] });
  b.mat(M.pTrim, 0xd5d9dc); const e = (v: number): number => 0.0105 * (1 - Math.pow(v, 3)); for (const s of [-1, 1]) b.surf(12, 2, (u, v) => { const l = s > 0 ? u : 1 - u; return [s * 0.0008 * (1 - v), (v - 0.5) * 2 * e(l) + 0.004 * l * l, -0.004 - 0.085 * l]; }, { uv: [0.09, 0.02], two: true }); b.pop();
});
