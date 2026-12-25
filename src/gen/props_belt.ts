/**
 * What a lift is made of that does not stop (world/belt.ts): its cabins, the wall they go past between two floors, and what there is around the ways in.
 *
 * All cabins are the same, in every place, for it is only one chain. The wall between two floors is seen by nobody but those who ride past it: it is lit by the lamp of the cabin that is in front of it, and by nothing else.
 */
import type { V3 } from '../core/math.ts';
import type { MB } from '../build/mb.ts';
import { M, X_EMIT, X_SHADE } from '../world/mats.ts';
import { BACK, DOOR, FRONT, LAMP, SHAFT, SLAB, SPACE, WIDE } from '../world/belt.ts';
import { defProp, num } from './registry.ts';
import { stencil } from './props_store.ts';

/** in a cabin: where its front is and its back, how high its ceiling is, and how far it reaches to the sides */
const F = FRONT - SHAFT, K = BACK - SHAFT, TOP = 2.2, SIDE = 0.516;
interface Look { /** boards, or sheets of metal: how many side by side */ n: number; wall: number; mat: number; front: number; floor: number; ceil: number; rail: number; plate: number; ink: number }
const LOOKS: Look[] = [
  { n: 7, wall: 0xb07a4c, mat: M.pWood, front: 0xa06a40, floor: 0x5d5746, ceil: 0xd9d0b8, rail: 0xc9a45a, plate: 0xe8e4d6, ink: 0x23304f },
  { n: 3, wall: 0x7f9685, mat: M.pPaint, front: 0x6f8776, floor: 0x55504a, ceil: 0xd4d6cc, rail: 0xb9bdba, plate: 0xe8e4d6, ink: 0x7a1f1a },
  { n: 7, wall: 0xd0a878, mat: M.pWood, front: 0xc09464, floor: 0x6d3f34, ceil: 0xe2d9c2, rail: 0xb9bdba, plate: 0x24262a, ink: 0xe6dfc8 },
];

/** its ends are round, and what holds it goes into the wall. d: which way that is */
function bar(b: MB, x: number, y0: number, y1: number, z: number, d: V3, r = 0.0105): void {
  b.tube([[x, y0, z], [x, y1, z]], r, 10); for (const y of [y0, y1]) b.sphere(x, y, z, r, r, r, 8); for (const y of [y0 + 0.07, y1 - 0.07]) { b.tube([[x, y, z], [x + d[0], y + d[1], z + d[2]]], 0.007, 6); const l = Math.hypot(...d); b.cyl([x + d[0] * (1 - 0.006 / l), y, z + d[2] * (1 - 0.006 / l)], [x + d[0], y, z + d[2]], 0.02, 0.02, 12); }
}
/** a plate with something written on it, on something that faces -z */
function plate(b: MB, x: number, y: number, z: number, w: number, h: number, l: Look, lines: [string, number][]): void {
  b.mat(M.pPlastic, l.plate).box(x, y, z - 0.003, w, h, 0.006, { b: 0.0025, skip: 'Z' }); b.mat(M.pMetal, 0x8d8a80); for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl([x + s * (w / 2 - 0.013), y + t * (h / 2 - 0.013), z - 0.006], [x + s * (w / 2 - 0.013), y + t * (h / 2 - 0.013), z - 0.0085], 0.0045, 0.004, 7);
  const all = lines.reduce((n, q) => n + q[1] * 1.62, 0); let at = y + all / 2; for (const [t, k] of lines) { at -= k * 0.81; stencil(b, t, x, at, z - 0.0102, k, l.ink, 0.15); at -= k * 0.81; }
}

/** One of the cabins, and the board above it that reaches as far as the next one. Its floor is at 0 and its middle in the middle of the shaft, and it is open towards -z. w: 1 it is one of those that go up, 2 down. k: what it looks like */
defProp('beltcab', (b, p, r) => {
  const l = LOOKS[num(p, 'k', 0) % LOOKS.length], up = num(p, 'w', 1) === 1, n = l.n, G = 0.0035, wood = l.mat === M.pWood; b.tess = 0.14;
  const tone = (c: number, k: number): number => [16, 8, 0].reduce((o, s) => o | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0);
  /** a wall of boards, from a to e as seen from the inside, left to right */
  const wall = (a: [number, number], e: [number, number]): void => {
    const dx = (e[0] - a[0]) / n, dz = (e[1] - a[1]) / n, len = Math.hypot(dx, dz), g = G / len, nx = -dz / len, nz = dx / len, o = 0.009, ex = (dx / len) * 0.025, ez = (dz / len) * 0.025; // which way is in. What is behind the joints goes on a little at both ends, or one could look out through the corners
    b.mat(M.pPlastic, tone(l.wall, 0.16)).quad([a[0] - nx * o - ex, 0, a[1] - nz * o - ez], [e[0] - nx * o + ex, 0, e[1] - nz * o + ez], [e[0] - nx * o + ex, TOP, e[1] - nz * o + ez], [a[0] - nx * o - ex, TOP, a[1] - nz * o - ez], undefined, 9);
    for (let i = 0; i < n; i++) { const s = r.range(0, 1.1), t = r.range(0, 1.1), k = wood ? r.range(0.86, 1.08) : 1; b.mat(l.mat, tone(l.wall, k)).surf(wood ? 1 : 3, 15, (u, v) => { const q = i + g + u * (1 - 2 * g); return [a[0] + dx * q, v * TOP, a[1] + dz * q]; }, { uv: (u, v) => [s + u * len, t + v * TOP] }); }
    b.mat(l.mat, tone(l.wall, 0.72)); const c = [(a[0] + e[0]) / 2 + nx * 0.006, (a[1] + e[1]) / 2 + nz * 0.006], L = Math.hypot(e[0] - a[0], e[1] - a[1]), yaw = (Math.atan2(nx, -nz) * 180) / Math.PI; b.push(c[0], 0, c[1], yaw); b.box(0, 0.05, 0, L, 0.1, 0.012, { b: 0.003, skip: 'Z', grain: 'x' }); b.box(0, TOP - 0.025, 0, L, 0.05, 0.012, { b: 0.003, skip: 'Z', grain: 'x' }); b.pop();
  };
  wall([WIDE, K], [-WIDE, K]); wall([WIDE, F + 0.04], [WIDE, K]); wall([-WIDE, K], [-WIDE, F + 0.04]);
  b.mat(M.pPlastic, l.floor).surf(8, 8, (u, v) => [-WIDE + 2 * WIDE * u, 0, K + (F - K) * v], { uv: [0.93, 0.97] }); b.mat(M.pPaint, l.ceil).surf(7, 7, (u, v) => [-WIDE + 2 * WIDE * u, TOP, F + 0.03 + (K - F - 0.03) * v], { uv: [0.93, 0.93] });
  // the edge one steps over
  b.mat(M.pMetal, l.rail).box(0, 0.001, F + 0.024, 2 * WIDE, 0.006, 0.05, { b: 0.002, skip: 'yxX' }); b.mat(M.pPlastic, 0x1d1c1a); for (const q of [0.01, 0.019, 0.028, 0.037]) b.box(0, 0.0045, F + q, 2 * WIDE - 0.03, 0.0022, 0.0035, { b: 0, skip: 'yxX' });
  b.mat(M.pPaint, tone(l.front, 0.5)).box(0, -SLAB / 2 - 0.001, F + 0.02, 2 * SIDE, SLAB - 0.002, 0.04, { b: 0.003, skip: 'ZY' });
  // its front, to both sides of that and above it
  for (const s of [-1, 1]) b.mat(l.mat, l.front).box((s * (WIDE + SIDE)) / 2, DOOR / 2, F + 0.02, SIDE - WIDE, DOOR, 0.04, { b: 0.004, skip: 'yY', grain: 'y' });
  const h = SPACE - SLAB - DOOR, y = DOOR + h / 2; b.mat(l.mat, l.front).box(0, y, F + 0.016, 2 * SIDE, h, 0.032, { b: 0.004, grain: 'x' }); b.mat(l.mat, tone(l.front, 0.7)); for (const q of [DOOR + 0.03, SPACE - SLAB - 0.03]) b.box(0, q, F - 0.004, 2 * SIDE, 0.05, 0.012, { b: 0.003, skip: 'Z', grain: 'x' });
  // whichever of the two comes past first, it says so in time
  plate(b, 0, y, F, 0.6, 0.17, l, [[up ? 'NOT YET' : 'TOO LATE', 0.088]]);
  b.mat(M.pMetal, l.rail); for (const s of [-1, 1]) bar(b, s * (WIDE - 0.05), 0.78, 1.5, F + 0.1, [s * 0.05, 0, 0]);
  plate(b, 0, 1.6, K, 0.42, 0.2, l, [['RIDING ON THROUGH', 0.024], ['CELLAR AND ATTIC', 0.024], ['IS NOT DANGEROUS', 0.024]]); plate(b, 0, 1.4, K, 0.2, 0.07, l, [['2 PERSONS', 0.024]]);
  // the lamp
  const [ly, lv] = LAMP, lz = lv - SHAFT; b.mat(M.pMetal, l.rail).lathe(0, lz, [[0.108, TOP - 0.03], [0.116, TOP - 0.024], [0.116, TOP]], 22); b.emit(X_EMIT, 0xffe3b4, 4.4).lathe(0, lz, [[0.001, ly - 0.03], [0.045, ly - 0.022], [0.078, ly - 0.002], [0.098, ly + 0.028], [0.104, TOP - 0.028]], 22);
  b.occBox(0, SPACE / 2 - SLAB, 0.05, 1, SPACE, 0.9, { solid: false });
});

/** things stand on whole centimetres, and this is how far in front of the wall proper it is what they see of it (m) */
const BEFORE = 0.0045;
/** What there is between two floors, for those who ride past: from the way in down there up to its ceiling (h). It faces -z, into the shaft. w: which of the two. m: what the wall is made of, c: its colour. t: what is written on it. k: what somebody has put on it all the same, where nobody ever gets to */
defProp('beltwall', (b, p) => {
  const h = num(p, 'h', 1), w = num(p, 'w', 1), from = b.verts, c = num(p, 'c', 0xffffff), W = 0.519, ink = num(p, 'ink', 0x2a2b2e), t = String(p.t ?? '4'), k = num(p, 'k', 0), z = -BEFORE;
  b.mat(num(p, 'm', M.concWall), c).surf(9, Math.ceil(h / 0.09), (u, v) => [W - 2 * W * u, v * h, z], { uv: [2 * W, h] });
  const big = Math.min(0.32, h * 0.36), free = h - big - 0.2, y = h - 0.1 - big / 2 - free * 0.12; stencil(b, t, k ? 0.27 : 0, y, z - 0.004, big, ink, 0.17);
  if (free > 0.06) { const q = Math.min(0.042, free * 0.3); stencil(b, `BETWEEN ${t} AND ${t}`, k ? 0.27 : 0, y - big / 2 - q * 1.7, z - 0.004, q, ink, 0.15); }
  b.passes(from, w);
});

/** And that is how thick a floor is (h), from the ceiling down there to what one walks on up here: its top is at 0. What it is made of is what the room is made of. fm, cm: its floor, and the ceiling of the next one */
defProp('beltedge', (b, p) => {
  const h = num(p, 'h', 0.4), from = b.verts, W = 0.519, z = -BEFORE, fm = num(p, 'fm', M.concFloor), lay = 0.05, iron = 0.022;
  const row = (y0: number, y1: number, n: number, out = 0): void => { b.surf(9, n, (u, v) => [W - 2 * W * u, y0 + (y1 - y0) * v, z - out], { uv: [2 * W, y1 - y0] }); };
  b.mat(M.concWall, 0xffffff); row(-h, -lay, 5); b.mat(fm, 0xb8b0a4); row(-lay, -iron, 1, 0.002); b.mat(M.pMetal, 0xa9a69c); row(-iron, 0, 1, 0.004); b.mat(M.pPaint, 0x3a3733); row(-iron - 0.004, -iron, 1, 0.0035);
  b.mat(M.pPaint, 0xc9a227); for (let i = 0; i < 9; i++) { const x = W - 0.115 * i - 0.05, y0 = -h + 0.06, y1 = y0 + 0.07; b.quad([x, y0, z - 0.0035], [x - 0.055, y0, z - 0.0035], [x - 0.095, y1, z - 0.0035], [x - 0.04, y1, z - 0.0035], undefined, 9); }
  b.passes(from, num(p, 'w', 1));
});

/** What is around the two ways in, and over them: up on the left, down on the right, for somebody who stands in front of it. It is on the wall, and faces -z. c: the colour of it. k: 0 wood, 1 metal, 2 painted. l, r: what is written there. y: how high up */
defProp('beltfront', (b, p) => {
  const k = num(p, 'k', 0), c = num(p, 'c', [0x9a6a42, 0xb8bbb6, 0xe6e2d6][k]), m = [M.pWood, M.pMetal, M.pPaint][k], at = 0.08, x0 = at, x1 = 2 * SHAFT - at, t = 0.024, e = 0.11, H = DOOR, plateC = num(p, 'pc', 0x23304f), ink = num(p, 'ink', 0xeee9da); b.tess = 0.3;
  b.mat(m, c); for (const s of [-1, 1]) b.box(s * (x1 + e / 2), (H + e) / 2, -t / 2, e, H + e, t, { b: 0.005, skip: 'Zy', grain: 'y' }); b.box(0, H / 2, -t / 2, 2 * x0, H, t, { b: 0.005, skip: 'ZyY', grain: 'y' }); b.box(0, H + e / 2, -t / 2 - 0.0005, 2 * x1, e, t, { b: 0.005, skip: 'ZxX', grain: 'x' }); b.box(0, H + e + 0.016, -0.026, 2 * (x1 + e) + 0.06, 0.032, 0.052, { b: 0.006, skip: 'Z', grain: 'x' });
  // something to hold on to, for all that one has to be quick about
  b.mat(M.pMetal, num(p, 'rc', 0xc9a45a)); for (const x of [-(x1 + e / 2), 0, x1 + e / 2]) bar(b, x, 0.85, 1.55, -t - 0.045, [0, 0, 0.045], 0.0125);
  // what one steps over
  for (const s of [-1, 1]) { b.mat(M.pMetal, 0x9d9a90).box(s * SHAFT, 0.004, 0.082, 2 * (SHAFT - at), 0.008, 0.166, { b: 0.002, skip: 'yxX' }); b.emit(X_SHADE, 0x000000, 5).quad([s * SHAFT - 0.52, 0.0125, 0.166], [s * SHAFT + 0.52, 0.0125, 0.166], [s * SHAFT + 0.52, 0.0125, 0.1], [s * SHAFT - 0.52, 0.0125, 0.1], [0.5, 0.5, 0.5, 1], 9); }
  const y = num(p, 'y', H + e + 0.17); for (const [s, q] of [[1, String(p.l ?? 'UP')], [-1, String(p.r ?? 'DOWN')]] as [number, string][]) {
    const w = 0.62, h = 0.2, x = s * SHAFT; b.mat(M.pPaint, plateC).box(x, y, -0.007, w, h, 0.014, { b: 0.004, skip: 'Z' }); b.mat(M.pPaint, ink); for (const [a, d, sx, sy] of [[0, h / 2 - 0.014, w - 0.022, 0.005], [0, -h / 2 + 0.014, w - 0.022, 0.005], [w / 2 - 0.0135, 0, 0.005, h - 0.028], [-w / 2 + 0.0135, 0, 0.005, h - 0.028]]) b.box(x + a, y + d, -0.0155, sx, sy, 0.003, { b: 0, skip: 'Z' });
    const n = q.length, T = Math.min(0.1, 0.42 / (n * 0.8)); stencil(b, q, x - 0.055, y, -0.0182, T, ink, 0.165);
    // and an arrow
    const ax = x + 0.215, g = s > 0 ? 1 : -1; b.mat(M.pPaint, ink); const v = (X: number, Y: number): V3 => [ax + X * g, y + Y * g, -0.0182]; for (const T3 of [[[0.045, 0.005], [-0.045, 0.005], [0, 0.062]], [[0.0125, -0.058], [-0.0125, -0.058], [-0.0125, 0.007]], [[0.0125, -0.058], [-0.0125, 0.007], [0.0125, 0.007]]]) { const i = T3.map(([X, Y]) => { const q3 = v(X, Y); return b.v(q3[0], q3[1], q3[2], 0, 0, -1, X, Y); }); b.t(i[0], i[1], i[2]); }
  }
});
