/** What a room needs from which everything else is watched: a wall of pictures, the desk in front of it, what it is recorded with, what it is recorded on, and one of the cameras. */
import type { MB } from '../build/mb.ts';
import type { V3 } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import { M, X_EMIT, X_TAPE } from '../world/mats.ts';
import { GRAPHITE, fitted, scrawl } from './props_drawn.ts';
import { defProp, num } from './registry.ts';

const STEEL = 0x4a4f52, DARK = 0x1b1c1e, CASE = 0x2a2b2d, PALE = 0xb9b7ab, LEFT: V3 = [-1, 0, 0], HIGH: V3 = [0, 1, 0];
/** the pictures lie on a lattice this wide and high (m), y above the floor, and their glass is so far from the wall */
export const GRID = { w: 0.64, h: 0.52, y: 0.84, d: 0.52 };
/** how high up it says what time it is, and how often */
export const LED_Y = GRID.y + GRID.h * 3 + 0.185;
/** column from the left, row from below, and how many of both it takes up. The first two are the large ones. The last four show nothing: 14 is snow, 15 is off */
export const TUBES: readonly (readonly [number, number, number, number])[] = [[0, 2, 0, 2], [1, 4, 0, 2], [2, 0, 1, 1], [3, 1, 1, 1], [4, 6, 1, 1], [5, 7, 1, 1], [6, 0, 0, 1], [7, 1, 0, 1], [8, 6, 0, 1], [9, 7, 0, 1], [10, 2, 2, 1], [11, 3, 2, 1], [12, 4, 2, 1], [13, 5, 2, 1], [14, 0, 2, 1], [15, 1, 2, 1], [15, 6, 2, 1], [14, 7, 2, 1]];
/** the middle of one of them, seen from the middle of the wall: x to the right of whoever looks at it, y, and how wide the picture is */
export const tube = (i: number): [number, number, number] => { const [, c, r, n] = TUBES[i]; return [(c + n / 2 - 4) * GRID.w, GRID.y + (r + n / 2) * GRID.h, GRID.w * n * 0.86]; };

/** around what a camera turns, for one on an arm and for one on a foot: y, z. Its glass is GLASS further on */
export const EYE_AT: readonly (readonly [number, number])[] = [[-0.075, -0.155], [0.105, 0]], GLASS = 0.17;

/** a heavy one, the way they were built when they had to be on for ten years */
function screen(b: MB, r: RNG, x: number, y: number, n: number, i: number): void {
  const w = GRID.w * n - 0.022, h = GRID.h * n - 0.02, pw = GRID.w * n * 0.86, ph = pw * 0.75, z = -GRID.d, up = (h - ph) / 2 - 0.012, my = up * 0.62, e = 0.014 * n;
  b.mat(M.pPaint, r.pick([0x3a3d3f, 0x37393a, 0x3f4141])); // the front is one frame, and the glass lies a little deeper in it
  const L = (w - pw) / 2, T = h / 2 - my - ph / 2, B = h / 2 + my - ph / 2; for (const s of [-1, 1]) b.box(x + s * (w / 2 - L / 2), y, z + 0.012, L, h, 0.05, { b: 0.006 }); b.box(x, y + h / 2 - T / 2, z + 0.012, pw + 0.004, T, 0.05, { b: 0.004 }).box(x, y - h / 2 + B / 2, z + 0.012, pw + 0.004, B, 0.05, { b: 0.004 });
  b.mat(M.pPlastic, 0x0d0e0e); for (const s of [-1, 1]) { b.box(x + s * (pw / 2 + 0.002), y + my, z + 0.006, 0.012, ph + 0.012, 0.03, { b: 0.003 }); b.box(x, y + my + s * (ph / 2 + 0.002), z + 0.006, pw + 0.012, 0.012, 0.03, { b: 0.003 }); }
  b.emit(X_TAPE, 0xffffff, 1.5).surf(8, 6, (u, v) => { const q = (Math.abs(u - 0.5) * 2) ** 2 * 0.5 + (Math.abs(v - 0.5) * 2) ** 2 * 0.5; return [x + (0.5 - u) * pw, y + my + (v - 0.5) * ph, z + 0.012 - e * (1 - q)]; }, { uv: (u, v) => [i * 2 + u, v] });
  // what one turns it with, a lamp that says it is on, and whose it is
  const by = y - h / 2 + B * 0.42; for (let k = 0; k < 3 + n; k++) b.mat(M.pPlastic, 0x17181a).cyl([x - w / 2 + 0.05 * n + k * 0.034, by, z - 0.012], [x - w / 2 + 0.05 * n + k * 0.034, by, z - 0.024], 0.0085, 0.0075, 12); if (i !== 15) b.emit(X_EMIT, i === 14 ? 0xff5a2a : 0x6fe08a, 2.2).box(x + w / 2 - 0.05 * n, by, z - 0.014, 0.008, 0.008, 0.006, { b: 0 }); b.mat(M.pMetal, 0x9a9c98).box(x + w / 2 - 0.13 * n, by, z - 0.0135, 0.05 * n, 0.01 * n, 0.002, { b: 0 });
}
/** a wall of pictures, and above them what time it is, how often it has been done, and how often anybody noticed. Back at 0 */
defProp('monitors', (b, p, r) => {
  const { w, h, y, d } = GRID, W = w * 8 + 0.14, H = y + h * 3 + 0.37, z = -d; void p; b.tess = 0.3;
  b.mat(M.pPaint, STEEL).box(0, H - 0.17, z / 2 - 0.012, W, 0.34, d + 0.024, { b: 0.006, skip: 'Z' }).box(0, y / 2 - 0.01, z / 2 - 0.012, W, y - 0.02, d + 0.024, { b: 0.006, skip: 'Z' }); for (const s of [-1, 1]) b.box(s * (W / 2 - 0.03), H / 2, z / 2 - 0.012, 0.06, H, d + 0.026, { b: 0.006, skip: 'Z' });
  b.mat(M.pPlastic, 0x0b0b0c).box(0, y + h * 1.5, z + 0.09, w * 8 + 0.02, h * 3, 0.02, { b: 0 }); for (const [i, c, q, n] of TUBES) screen(b, r, (4 - c - n / 2) * w, y + (q + n / 2) * h, n, i);
  // what is behind the doors at the bottom gets warm
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * (W / 4 - 0.012); b.mat(M.pPaint, 0x54595c).box(x, y / 2 + 0.02, z - 0.03, W / 4 - 0.04, y - 0.16, 0.014, { b: 0.005, skip: 'Z' }); b.mat(M.pPlastic, 0x101112); for (let k = 0; k < 9; k++) b.box(x, 0.2 + k * 0.024, z - 0.0375, W / 4 - 0.24, 0.009, 0.003, { b: 0 }); b.mat(M.pMetal, 0xa9aca8).box(x + (i & 1 ? 1 : -1) * (W / 8 - 0.06), y / 2 + 0.12, z - 0.044, 0.018, 0.1, 0.016, { b: 0.005 }); }
  b.mat(M.pPlastic, 0x0c0c0d).box(0, 0.05, z - 0.004, W - 0.1, 0.1, 0.02, { b: 0 });
  const yy = LED_Y, led = (i: number, x: number, l: number): void => { b.mat(M.pPlastic, 0x0a0a0a).box(x, yy, z - 0.03, l + 0.05, 0.175, 0.02, { b: 0.006 }); b.emit(X_TAPE, 0xffffff, 1.5).quad([x + l / 2, yy - 0.0675, z - 0.0405], [x - l / 2, yy - 0.0675, z - 0.0405], [x - l / 2, yy + 0.0675, z - 0.0405], [x + l / 2, yy + 0.0675, z - 0.0405], [i * 2, 0, i * 2 + 1, 1]); };
  led(16, 0, 0.94); led(17, 1.6, 0.94); led(18, -1.6, 1.14);
  b.lightRect([0, y + h * 1.5, z - 0.05], [-w * 3.9, 0, 0], [0, h * 1.4, 0], [0.34, 0.4, 0.42], 0, 7); b.lightRect([0, yy, z - 0.06], [-1.9, 0, 0], [0, 0.05, 0], [0.5, 0.06, 0.03], 0, 3);
  b.occBox(0, H / 2, z / 2, W, H, d);
});

const KEYS = ['ELSEWHERE', 'BACK', 'AGAIN', 'SAME'];
/** the desk it is all done from. Whoever sits at it is on the side of -z and looks towards +z. on: which of the four large keys is lit */
defProp('console', (b, p, r) => {
  const w = num(p, 'w', 3.4), on = num(p, 'on', 0); b.tess = 0.3; b.mat(M.pPaint, 0x6a6f6c); for (const s of [-1, 1]) b.box(s * (w / 2 - 0.02), 0.41, 0.06, 0.04, 0.82, 0.78, { b: 0.012 }); for (const x of [-w / 6, w / 6]) b.box(x, 0.35, 0.16, 0.36, 0.7, 0.5, { b: 0.006 }); b.box(0, 0.4, 0.42, w - 0.06, 0.78, 0.03, { b: 0.004 });
  b.mat(M.pWood, 0x8c7a62).box(0, 0.735, -0.17, w, 0.034, 0.42, { b: 0.008, grain: 'x' }); // the part one leans on
  const tilt = 17, sl = Math.sin((tilt * Math.PI) / 180), cl = Math.cos((tilt * Math.PI) / 180), L = 0.5, A: V3 = [0, 0.756, 0.036], at = (x: number, t: number, up = 0): V3 => [x, A[1] + sl * t + cl * up, A[2] + cl * t - sl * up], U: V3 = [0, sl, cl];
  b.push(0, A[1] + (sl * L) / 2, A[2] + (cl * L) / 2, 0, -tilt).mat(M.pPaint, 0x3b3f40).box(0, -0.012, 0, w - 0.05, 0.024, L, { b: 0.006 }).pop(); b.mat(M.pPaint, 0x6a6f6c).box(0, 0.75, 0.3, w - 0.06, 0.1, 0.24, { b: 0 });
  const key = (x: number, t: number, s: number, c: number, lit = 0): void => { const o = at(x, t, 0.006); b.push(o[0], o[1], o[2], 0, -tilt); b.mat(M.pPlastic, DARK).box(0, -0.002, 0, s + 0.008, 0.008, s + 0.008, { b: 0.002 }); if (lit) b.emit(X_EMIT, c, lit); else b.mat(M.pPlastic, c); b.box(0, 0.005, 0, s, 0.012, s, { b: 0.003 }).pop(); };
  const dim = [0x6d6350, 0x53605a, 0x74706a, 0x5a4a46], lit = [0xffb347, 0x7de08c, 0xf0ead8, 0xff6a4a]; for (const g of [-1, 1]) for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const x = g * (w * 0.31) + (i - 4) * 0.044, k = r.int(4), l = r.chance(0.16); key(x, 0.2 + j * 0.044 + (j > 1 ? 0.03 : 0), 0.026, l ? lit[k] : dim[k], l ? 1.5 : 0); }
  // slides, all pushed up as far as they go but one
  for (const g of [-1, 1]) for (let i = 0; i < 8; i++) { const x = g * (w * 0.31) + (i - 3.5) * 0.05, q = i === 5 && g > 0 ? 0.03 : 0.1; b.push(...at(x, 0.105, 0), 0, -tilt).mat(M.pPlastic, 0x0c0c0d).box(0, 0.001, 0, 0.005, 0.002, 0.12, { b: 0 }).pop(); b.push(...at(x, 0.045 + q, 0.012), 0, -tilt).mat(M.pPlastic, 0xd6d2c4).box(0, 0, 0, 0.02, 0.014, 0.012, { b: 0.003 }).pop(); }
  // the four that matter. Somebody has written on them what they do
  KEYS.forEach((t, i) => { const x = (1.5 - i) * 0.19, c = i === on; key(x, 0.24, 0.085, c ? 0xffd27a : 0xbdb8a8, c ? 1.3 : 0); const q = at(x, 0.155, 0.0045), hw = 0.078; b.mat(M.pPlastic, 0xe6e1d0).quad([q[0] + hw, q[1] - sl * 0.014, q[2] - cl * 0.014], [q[0] - hw, q[1] - sl * 0.014, q[2] - cl * 0.014], [q[0] - hw, q[1] + sl * 0.014, q[2] + cl * 0.014], [q[0] + hw, q[1] + sl * 0.014, q[2] + cl * 0.014]); scrawl(b, r, t, [q[0], q[1] + 0.0008, q[2] - 0.0003], LEFT, U, fitted(t, 0.021, 0.142), GRAPHITE); });
  // something to steer a camera with, and something to speak into
  { const o = at(-0.62, 0.21, 0.004); b.push(o[0], o[1], o[2], 0, -tilt).mat(M.pPlastic, DARK).cyl([0, 0, 0], [0, 0.014, 0], 0.05, 0.046, 20).cyl([0, 0.01, 0], [0.012, 0.085, 0.01], 0.006, 0.006, 8).sphere(0.013, 0.092, 0.011, 0.016, 0.016, 0.016, 12).pop(); }
  { const o = at(0.62, 0.3, 0); b.mat(M.pPlastic, DARK).cyl([o[0], o[1], o[2]], [o[0], o[1] + 0.02, o[2]], 0.035, 0.03, 16).tube([[o[0], o[1] + 0.015, o[2]], [o[0], o[1] + 0.17, o[2]], [o[0], o[1] + 0.25, o[2] - 0.05], [o[0], o[1] + 0.27, o[2] - 0.13]], 0.0055, 8).cyl([o[0], o[1] + 0.27, o[2] - 0.12], [o[0], o[1] + 0.262, o[2] - 0.185], 0.014, 0.012, 12); }
  b.occBox(0, 0.44, 0.2, w, 0.88, 0.5).occBox(0, 0.735, -0.17, w, 0.04, 0.42, { solid: false }).occBox(0, 0.4, -0.1, w, 0.8, 0.3, { light: false });
});

/** what is on the machines. The rest is on the shelf, and all of that is about one and the same */
const REELS = ['DOG', 'WAITING ROOM', 'POOL', 'HOUSE', 'DINNER', 'STAIRS', 'YOU'];
/** k 0: seven machines in a frame. k 1: what they have recorded so far, n: up to which number. Back at 0 */
defProp('taperack', (b, p, r) => {
  const k = num(p, 'k', 0), h = 2.02, D = k ? 0.3 : 0.52, w = k ? num(p, 'w', 1.1) : 0.6, z = -D; b.tess = 0.3; b.mat(M.pPaint, k ? 0x7d8078 : STEEL); for (const s of [-1, 1]) b.box(s * (w / 2 - 0.015), h / 2, z / 2, 0.03, h, D, { b: 0.004 }); b.box(0, h - 0.015, z / 2, w - 0.05, 0.03, D, { b: 0.004 }).box(0, h / 2, -0.01, w - 0.04, h, 0.012, { b: 0 }).box(0, 0.05, z / 2, w - 0.05, 0.1, D - 0.02, { b: 0 });
  if (!k) for (let i = 0; i < 7; i++) {
    const y = 0.26 + i * 0.255, c = r.pick([0x26282a, 0x2b2c2d, 0x34332f, 0x1f2123]); b.mat(M.pPlastic, c).box(0, y, z / 2 - 0.004, w - 0.07, 0.17, D - 0.02, { b: 0.006 }); b.mat(M.pPlastic, 0x0b0b0c).box(0.1, y + 0.036, z + 0.0035, 0.21, 0.038, 0.004, { b: 0 }); b.mat(M.pPlastic, 0x3a3c3e).box(0.1, y + 0.036, z + 0.001, 0.196, 0.027, 0.004, { b: 0.001 });
    b.mat(M.pPlastic, 0x08100c).box(-0.13, y + 0.036, z + 0.003, 0.17, 0.045, 0.004, { b: 0 }); const run = i === 6 ? 0xff5a3a : 0x64e0b0; for (let q = 0; q < 4; q++) { const x = -0.075 - q * 0.027 - (q > 1 ? 0.008 : 0); for (const [a, e, W, H] of [[0, 0.013, 0.011, 0.0025], [0, 0, 0.011, 0.0025], [0, -0.013, 0.011, 0.0025], [0.006, 0.0065, 0.0025, 0.011], [-0.006, 0.0065, 0.0025, 0.011], [0.006, -0.0065, 0.0025, 0.011], [-0.006, -0.0065, 0.0025, 0.011]]) if (r.chance(0.75)) b.emit(X_EMIT, run, 1.6).box(x + a, y + 0.036 + e, z + 0.0005, W, H, 0.001, { b: 0 }); } b.emit(X_EMIT, run, 1.6).box(-0.1335, y + 0.041, z + 0.0005, 0.0025, 0.0025, 0.001, { b: 0 }).box(-0.1335, y + 0.031, z + 0.0005, 0.0025, 0.0025, 0.001, { b: 0 });
    for (let q = 0; q < 8; q++) b.mat(M.pPlastic, q === 5 && i === 6 ? 0x9a2a1c : 0x55585a).box(0.2 - q * 0.036, y - 0.025, z + 0.001, 0.026, 0.011, 0.006, { b: 0.002 }); const t = REELS[i], W = 0.15; b.mat(M.pPlastic, 0xe9e2c8).box(-0.155, y - 0.03, z + 0.003, W + 0.012, 0.034, 0.002, { b: 0 }); scrawl(b, r, t, [-0.155, y - 0.031, z + 0.001], LEFT, HIGH, fitted(t, 0.024, W), i === 6 ? 0x9a1510 : GRAPHITE);
  } else {
    const n = num(p, 'n', 1), rows = 8, ph = (h - 0.13) / rows, cols = Math.floor((w - 0.07) / 0.0275); let i = n - 1; for (let y = rows - 1; y >= 0; y--) { const Y = 0.1 + y * ph; b.mat(M.pPaint, 0x7d8078).box(0, Y + 0.008, z / 2, w - 0.05, 0.016, D - 0.01, { b: 0.002 });
      for (let q = 0; q < cols; q++) { const x = (w - 0.07) / 2 - 0.014 - q * 0.0275; if (y < 2 && r.chance(0.35 + (2 - y) * 0.2)) continue; i++; const f = r.range(-0.006, 0.006); b.mat(M.pPlastic, 0x141416).box(x, Y + 0.018 + 0.0945, z + 0.115 + f, 0.0252, 0.188, 0.104, { b: 0.0015, skip: 'Z' }); b.mat(M.pPlastic, r.pick([0xece7d6, 0xe4dec8, 0xe9e4da])).box(x, Y + 0.018 + 0.0945, z + 0.0626 + f, 0.0185, 0.15, 0.001, { b: 0, skip: 'Z' }); const t = `YOU ${i}`; scrawl(b, r, t, [x, Y + 0.018 + 0.0945, z + 0.0612 + f], [0, -1, 0], LEFT, fitted(t, 0.0165, 0.12), r.chance(0.08) ? 0x9a1510 : 0x1c2f66); } }
  }
  b.occBox(0, h / 2, z / 2, w, h, D);
});

/** one of the cameras, on its arm. a: how far to the side it looks, d: how far down. Back at 0, y is where it is fixed. foot: it stands on something */
defProp('camera', (b, p) => {
  const a = num(p, 'a', 0), d = num(p, 'd', 25), foot = num(p, 'foot', 0), q = EYE_AT[foot ? 1 : 0]; b.tess = 0.1; b.mat(M.pPaint, PALE); if (foot) b.cyl([0, 0, 0], [0, 0.012, 0], 0.05, 0.046, 24).cyl([0, 0.01, 0], [0, 0.05, 0], 0.012, 0.012, 12).sphere(0, 0.055, 0, 0.018, 0.018, 0.018, 12); else b.box(0, 0, -0.01, 0.09, 0.12, 0.02, { b: 0.006 }).tube([[0, 0.01, -0.015], [0, 0.015, -0.1], [0, -0.02, -0.15]], 0.011, 10).sphere(0, -0.03, -0.155, 0.02, 0.02, 0.02, 12);
  b.push(0, q[0], q[1], a, -d).mat(M.pPaint, PALE).box(0, 0, -0.03, 0.082, 0.078, 0.2, { b: 0.008 }).box(0, 0.046, -0.05, 0.1, 0.006, 0.25, { b: 0.002 }); b.mat(M.pPlastic, CASE).cyl([0, 0, -0.13], [0, 0, -0.165], 0.033, 0.03, 20); b.mat(M.pPlastic, 0x07080a).sphere(0, 0, -0.158, 0.024, 0.024, 0.012, 16); b.emit(X_EMIT, 0xff3a24, 5).box(0.027, -0.026, -0.1315, 0.006, 0.006, 0.004, { b: 0 }); b.mat(M.pPlastic, DARK).tube([[0, -0.02, 0.07], [0, -0.05, 0.11], [0, 0.02, 0.15], [0, 0.1, 0.152]], 0.005, 6).pop();
});
