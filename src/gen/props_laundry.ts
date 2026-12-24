/**
 * Where rooms get washed. There are small machines for what people wear, and one that is large enough for what they live in. What tumbles in that one is
 * not made here: it is a room they know, see game/laundry.ts.
 */
import type { V3 } from '../core/math.ts';
import type { MB } from '../build/mb.ts';
import { M, X_DRUM, X_EMIT, X_SHADE, X_SUDS } from '../world/mats.ts';
import { cap, ell, rbox, smin } from './props_odd.ts';
import { GRAPHITE, RED, rule, scrawl } from './props_drawn.ts';
import { spread } from '../world/words.ts';
import { peg, sock } from './props_season.ts';
import { PROPS, defProp, num } from './registry.ts';

const LEFT: V3 = [-1, 0, 0], HIGH: V3 = [0, 1, 0], TAU = Math.PI * 2, WHITE = 0xe4e5e0, STEEL = 0xb4b8ba;
/** the large one: how wide, high and deep it is, where its door is, and how large the drum in it. game/laundry.ts has to know */
export const BIG = { w: 1.4, h: 2.14, d: 1.24, y: 1.16, glass: 0.41, r: 0.5, deep: 0.94, mid: -0.65 };

/** a flat front with a round hole in it, seen from -z */
function holed(b: MB, x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, r: number, z: number, n = 44): void {
  const all = Array.from({ length: n }, (_, i) => (i / n) * TAU); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) all.push((Math.atan2(y - cy, cx - x) + TAU) % TAU); all.sort((p, q) => p - q);
  const out = (a: number): [number, number] => { const dx = -Math.cos(a), dy = Math.sin(a), k = Math.min(dx > 1e-9 ? (x1 - cx) / dx : dx < -1e-9 ? (x0 - cx) / dx : 1e9, dy > 1e-9 ? (y1 - cy) / dy : dy < -1e-9 ? (y0 - cy) / dy : 1e9); return [dx * k, dy * k]; };
  const rings = [0, 0.4, 1], id = all.map((a) => { const o = out(a), i = [-Math.cos(a) * r, Math.sin(a) * r]; return rings.map((t) => { const x = cx + i[0] + (o[0] - i[0]) * t, y = cy + i[1] + (o[1] - i[1]) * t; return b.v(x, y, z, 0, 0, -1, x, y); }); });
  for (let i = 0; i < all.length; i++) { const p = id[i], q = id[(i + 1) % all.length]; for (let k = 0; k + 1 < rings.length; k++) { b.t(p[k], p[k + 1], q[k + 1]); b.t(p[k], q[k + 1], q[k]); } }
}
/** a ring whose middle line lies in a plane that faces -z: a is how thick it is across, c how far it stands out */
const ring = (b: MB, cx: number, cy: number, z: number, R: number, a: number, c: number, nu = 48, nv = 10): void => { b.surf(nu, nv, (u, v) => { const f = u * TAU, t = v * TAU, q = R + a * Math.cos(t); return [cx - Math.cos(f) * q, cy + Math.sin(f) * q, z - c * Math.sin(t)]; }, { uv: [R * TAU, 0.2] }); };
/** the inside of something round that goes from z0 to z1, seen from -z. r at both ends */
const pipe = (b: MB, cx: number, cy: number, z0: number, z1: number, r0: number, r1: number, uv: (u: number, v: number) => [number, number], nu = 48, nv = 4): void => { b.surf(nu, nv, (u, v) => { const f = u * TAU, r = r0 + (r1 - r0) * v; return [cx - Math.cos(f) * r, cy + Math.sin(f) * r, z0 + (z1 - z0) * v]; }, { uv }); };
/** a disc that faces -z */
const disc = (b: MB, cx: number, cy: number, z: number, r: number, uv: (u: number, v: number) => [number, number], nu = 48, nv = 3, bulge = 0): void => { b.surf(nu, nv, (u, v) => { const f = u * TAU, q = r * (0.012 + 0.988 * v); /* in the very middle nothing faces anywhere */ return [cx - Math.sin(f) * q, cy + Math.cos(f) * q, z - bulge * (1 - v * v)]; }, { uv }); };
/** the pane in a door, r wide, and what is on it. full: 0 to 1, above that it is the large machine and depends on what that one does */
function pane(b: MB, cx: number, cy: number, z: number, r: number, full: number, c = 0xffffff): void { b.emit(X_SUDS, c, full > 1 ? 16 : full * 15.6); disc(b, cx, cy, z, r, (u, v) => [Math.sin(u * TAU) * v, Math.cos(u * TAU) * v], 48, 4, 0.035); }
/** a door with a pane in it. open: how far (degrees). The hinge is on the viewer's left */
function porthole(b: MB, cx: number, cy: number, z: number, R: number, r: number, open: number, full: number, c: number, wet = 0xffffff): void {
  b.push(cx + R + 0.012, cy, z, open); const o = -R - 0.012; b.mat(M.pMetal, c); ring(b, o, 0, -0.012, (R + r) / 2, (R - r) / 2, 0.034); b.mat(M.pPlastic, 0x1d1e20); pipe(b, o, 0, -0.022, 0.012, r + 0.004, r - 0.004, (u, v) => [u, v * 0.03], 48, 1);
  if (open > 5) { b.mat(M.pPlastic, 0x26282a); b.push(o, 0, 0, 180); ring(b, 0, 0, -0.006, (R + r) / 2, (R - r) / 2 - 0.004, 0.012); b.mat(M.pPlastic, 0x9fb0b4); disc(b, 0, 0, 0.004, r, (u, v) => [u, v], 40, 3, 0.05); b.pop(); }
  pane(b, o, 0, -0.018, r + 0.007, full, wet); b.mat(M.pPlastic, 0x1f2123).box(o - R + 0.006, 0, -0.05, 0.03, R * 0.62, 0.026, { b: 0.009 }).box(0, 0, -0.008, 0.03, R * 0.5, 0.03, { b: 0.006 }); b.pop();
}
/** where the light gets in and where it does not. The front is left out, or nothing would be seen of what is behind the pane */
function shell(b: MB, w: number, y0: number, y1: number, d: number): void {
  const y = (y0 + y1) / 2, h = y1 - y0; b.occBox(0, y, -d / 2, w, h, d, { light: false }); for (const e of [-1, 1]) b.occBox(e * (w / 2 - 0.012), y, -d / 2, 0.02, h, d - 0.02, { solid: false }); b.occBox(0, y1 - 0.012, -d / 2, w - 0.03, 0.02, d - 0.02, { solid: false }).occBox(0, y, -0.02, w - 0.03, h, 0.02, { solid: false }).occBox(0, y0 + 0.012, -d / 2, w - 0.03, 0.02, d - 0.02, { solid: false });
}
/** the drum of a small one */
function barrel(b: MB, cx: number, cy: number, z0: number, z1: number, r: number, on: number, cloth: number): void { b.emit(X_DRUM, cloth, on * 5); pipe(b, cx, cy, z0, z1, r, r, (u, v) => [u, v], 40, 4); disc(b, cx, cy, z1, r, (u, v) => [((u + 0.25) % 1.0001) + (u > 0.75 ? 1 : 0), 2 - v], 40, 3); b.mat(M.pPlastic, 0x232527); }

/** a WASHING MACHINE for clothes. on: how fast it goes, 0 to 1. full: how much water there is in it. a: how far the door is open. n: its number. cl: what is in it */
defProp('washer', (b, p, r) => {
  const w = 0.72, D = 0.78, h = 1.13, on = num(p, 'on', 0), a = num(p, 'a', 0), c = num(p, 'c', WHITE), y0 = 0.1, cy = 0.55, R = 0.225, g = 0.172, cl = num(p, 'cl', 0x4a5d78); b.tess = 0.16;
  b.mat(M.pPaint, 0x3a3c3e).box(0, y0 / 2, -D / 2 + 0.02, w - 0.04, y0, D - 0.08, { b: 0, skip: 'yY' }); b.mat(M.pPaint, c); for (const e of [-1, 1]) b.box(e * (w / 2 - 0.006), (h + y0) / 2, -D / 2, 0.012, h - y0, D, { b: 0.004 }); b.box(0, h - 0.012, -D / 2 - 0.004, w, 0.024, D + 0.008, { b: 0.006 }); holed(b, -w / 2 + 0.008, y0, w / 2 - 0.008, h - 0.21, 0, cy, 0.19, -D);
  // what one turns, and where the coins go
  b.mat(M.pMetal, STEEL).box(0, h - 0.117, -D - 0.004, w - 0.01, 0.182, 0.018, { b: 0.004, skip: 'Z' }); b.mat(M.pPlastic, 0x17181a).box(0.2, h - 0.11, -D - 0.014, 0.2, 0.09, 0.008, { b: 0.003, skip: 'Z' }); b.mat(M.pPlastic, 0xd8d9d4).cyl([-0.02, h - 0.112, -D - 0.012], [-0.02, h - 0.112, -D - 0.036], 0.036, 0.031, 26); b.mat(M.pPlastic, 0x9a2f28).box(-0.02, h - 0.093, -D - 0.0365, 0.005, 0.022, 0.003, { b: 0.001 });
  b.mat(M.pMetal, 0x8e9396).box(-0.235, h - 0.115, -D - 0.028, 0.13, 0.12, 0.034, { b: 0.006, skip: 'Z' }); b.mat(M.pPlastic, 0x0c0d0e); for (let i = 0; i < 3; i++) b.box(-0.2 - i * 0.034, h - 0.1, -D - 0.0455, 0.005, 0.034, 0.002, { b: 0 }); b.mat(M.pMetal, 0xc4c8ca).box(-0.235, h - 0.147, -D - 0.06, 0.1, 0.014, 0.05, { b: 0.004 });
  for (let i = 0; i < 4; i++) { const lit = on > 0 ? i === 1 : a > 0 ? false : i === 3 && r.chance(0.4); if (lit) b.emit(X_EMIT, on ? 0xff9a3c : 0x7dff8a, 5); else b.mat(M.pPlastic, 0x5a3a2c); b.cyl([0.265 - i * 0.042, h - 0.11, -D - 0.017], [0.265 - i * 0.042, h - 0.11, -D - 0.021], 0.0055, 0.0055, 10); } b.mat(M.pPaint, 0x50565a).box(0.17, h - 0.245, -D - 0.004, 0.24, 0.06, 0.01, { b: 0.003, skip: 'Z' });
  if (num(p, 'n', 0)) scrawl(b, r, String(num(p, 'n', 0)), [-0.28, h - 0.262, -D - 0.0008], LEFT, HIGH, 0.05, GRAPHITE);
  // through the seal and into the drum
  b.mat(M.pPlastic, 0x2c2e30); pipe(b, 0, cy, -D, -D + 0.07, 0.19, 0.172, (u, v) => [u, v * 0.08]); ring(b, 0, cy, -D + 0.072, 0.181, 0.012, 0.012, 40, 8); barrel(b, 0, cy, -D + 0.075, -0.24, 0.25, on, cl); b.mat(M.pMetal, 0x9da2a5); b.surf(40, 1, (u, v) => { const f = u * TAU, q = 0.172 + 0.08 * v; return [Math.cos(f) * q, cy + Math.sin(f) * q, -D + 0.0745]; }, {});
  porthole(b, 0, cy, -D - 0.002, R, g, a, a > 5 ? 0 : num(p, 'full', on > 0 ? 0.42 : 0), 0xc3c7c9, 0xdfe6e6); if (a > 5) { const t = (a * Math.PI) / 180, l = R * 1.05; b.occBox(R - Math.cos(t) * l, cy, -D - Math.sin(t) * l, 0.05, 2 * R, 2 * l, { yaw: a - 90, light: false }); }
  shell(b, w, 0, h, D);
});
/** two DRYERS, one on top of the other. on: bit 1 the lower one, bit 2 the upper one. a, a2: how far their doors are open. sh: there is a pair of shoes in the lower one */
defProp('dryers', (b, p) => {
  const w = 0.8, D = 0.74, h = 1.96, on = num(p, 'on', 0), c = num(p, 'c', WHITE), R = 0.29, g = 0.232; b.tess = 0.2; b.mat(M.pPaint, c); for (const e of [-1, 1]) b.box(e * (w / 2 - 0.006), h / 2, -D / 2, 0.012, h, D, { b: 0.004 }); b.box(0, h - 0.01, -D / 2, w, 0.02, D, { b: 0.005 });
  for (let k = 0; k < 2; k++) {
    const y = k * 0.98, cy = y + 0.44, lit = (on >> k) & 1, a = num(p, k ? 'a2' : 'a', 0); b.mat(M.pPaint, c); holed(b, -w / 2 + 0.008, y + 0.05, w / 2 - 0.008, y + 0.82, 0, cy, 0.245, -D); b.mat(M.pPaint, 0x3a3c3e).box(0, y + 0.028, -D + 0.012, w - 0.02, 0.046, 0.02, { b: 0, skip: 'Z' });
    b.mat(M.pMetal, STEEL).box(0, y + 0.898, -D - 0.002, w - 0.012, 0.15, 0.014, { b: 0.004, skip: 'Z' }); b.mat(M.pPlastic, 0xd8d9d4).cyl([0.24, y + 0.9, -D - 0.009], [0.24, y + 0.9, -D - 0.032], 0.034, 0.03, 24); b.mat(M.pPlastic, 0x0f1011).box(0.02, y + 0.91, -D - 0.011, 0.17, 0.06, 0.006, { b: 0.002, skip: 'Z' }); if (lit) b.emit(X_EMIT, 0xff5a30, 4); else b.mat(M.pPlastic, 0x4a221c); for (let i = 0; i < 2; i++) b.box(0.045 - i * 0.045, y + 0.91, -D - 0.0145, 0.018, 0.034, 0.002, { b: 0 }); b.mat(M.pMetal, 0x8e9396).box(-0.24, y + 0.9, -D - 0.02, 0.15, 0.09, 0.026, { b: 0.005, skip: 'Z' });
    b.mat(M.pPlastic, 0x2c2e30); pipe(b, 0, cy, -D, -D + 0.05, 0.245, 0.235, (u, v) => [u, v * 0.05]); barrel(b, 0, cy, -D + 0.055, -0.14, 0.31, lit ? 0.42 : 0, lit && num(p, 'sh', 0) ? 0x2a2320 : 0x8a7f70); b.mat(M.pMetal, 0x9da2a5); b.surf(40, 1, (u, v) => { const f = u * TAU, q = 0.235 + 0.08 * v; return [Math.cos(f) * q, cy + Math.sin(f) * q, -D + 0.0545]; }, {});
    if (num(p, 'sh', 0) && !k) { b.push(0.02, cy - 0.3, -D + 0.27, 24, 0, 8, 1); shoe(b, 1); b.pop(); b.push(-0.12, cy - 0.27, -D + 0.33, -38, 0, -24, 1); shoe(b, -1); b.pop(); }
    porthole(b, 0, cy, -D - 0.002, R, g, a, 0, 0xc3c7c9);
  } shell(b, w, 0, h, D);
});
/** a shoe for the left (-1) or the right foot, standing on y = 0. It points towards -z */
function shoe(b: MB, s: number, c = 0x2a2320): void {
  b.mat(M.pPlastic, c).sdf((x, y, z) => { const X = x * s, q = X - 0.012 * Math.sin((z + 0.05) * 11); let d = smin(ell(q, y, z, [0, 0.036, -0.085], [0.046, 0.034, 0.075]), ell(q, y, z, [0, 0.046, 0.075], [0.038, 0.05, 0.062]), 0.05); d = smin(d, cap(q, y, z, [0, 0.055, 0.0], [0, 0.062, 0.07], 0.034, 0.038), 0.04); d = Math.max(d, 0.008 - y); return Math.max(d, -ell(q, y, z, [0, 0.12, 0.066], [0.03, 0.066, 0.052])); }, [-0.07, -0.02, -0.19], [0.07, 0.13, 0.17], 0.0062, { ao: 0.04 });
  b.mat(M.pPlastic, 0x16120f).sdf((x, y, z) => { const X = x * s, q = X - 0.012 * Math.sin((z + 0.05) * 11), d = smin(ell(q, 0, z, [0, 0, -0.085], [0.049, 1, 0.079]), ell(q, 0, z, [0, 0, 0.076], [0.041, 1, 0.066]), 0.05), t = z > 0.03 ? 0.009 : 0.0055; return Math.max(d, Math.abs(y - t) - t); }, [-0.08, -0.012, -0.19], [0.08, 0.03, 0.17], 0.0055, { ao: 0 }); b.mat(M.pFabric, 0x1a1614); for (let i = 0; i < 4; i++) b.tube([[-0.018, 0.071 + i * 0.0055, -0.04 + i * 0.016], [0, 0.0765 + i * 0.006, -0.042 + i * 0.016], [0.018, 0.071 + i * 0.0055, -0.04 + i * 0.016]], 0.0022, 5);
}
/** a WASHING MACHINE for rooms. on 0: it stands open and is empty */
defProp('roomwash', (b, p, r) => {
  const { w, h, d: D, y: cy, glass: g } = BIG, on = num(p, 'on', 1), R = 0.52, c = 0xc3c7c8; b.tess = 0.2; b.mat(M.pMetal, 0x7d8285).box(0, 0.05, -D / 2, w + 0.06, 0.1, D + 0.05, { b: 0.008, skip: 'y' });
  b.mat(M.pMetal, c); for (const e of [-1, 1]) b.box(e * (w / 2 - 0.01), (h + 0.1) / 2, -D / 2, 0.02, h - 0.1, D, { b: 0.006 }); b.box(0, h - 0.01, -D / 2, w, 0.02, D, { b: 0.006 }); holed(b, -w / 2 + 0.012, 0.1, w / 2 - 0.012, 1.82, 0, cy, g + 0.03, -D, 60); b.mat(M.pMetal, 0x6d7275); for (const x of [-1, 1]) for (const y of [0.16, 0.62, 1.7]) b.cyl([x * (w / 2 - 0.05), y, -D], [x * (w / 2 - 0.05), y, -D - 0.008], 0.013, 0.012, 6);
  // what one sets it to, and who it is for
  b.mat(M.pPaint, 0x2b3236).box(0, 1.955, -D - 0.014, w - 0.03, 0.3, 0.05, { b: 0.01, skip: 'Z' }); const z = -D - 0.0402; b.mat(M.pMetal, STEEL).cyl([0.5, 1.955, z], [0.5, 1.955, z - 0.034], 0.062, 0.052, 30); b.mat(M.pPlastic, 0xb0342a).box(0.5, 1.99, z - 0.0355, 0.008, 0.036, 0.003, { b: 0.001 }); for (let i = 0; i < 9; i++) { const f = (i / 9) * TAU * 0.8 - 2.5; b.mat(M.pPlastic, 0xd8d9d4).box(0.5 - Math.sin(f) * 0.088, 1.955 + Math.cos(f) * 0.088, z - 0.001, 0.007, 0.007, 0.003, { b: 0 }); }
  const say = (t: string, x: number, y: number, k: number, C: number): void => scrawl(b, r, t, [x, y, z - 0.0006], LEFT, HIGH, k, C); say('ROOMS', 0.115, 2.01, 0.098, 0xe9e6da); say('ONE AT A TIME', 0.115, 1.885, 0.036, 0xb9b6ac); for (const [i, t] of ['CARPET', 'WALLS', 'EVERYTHING'].entries()) { const y = 2.035 - i * 0.075; if (on ? i === 2 : false) b.emit(X_EMIT, 0xff9a3c, 6); else b.mat(M.pPlastic, 0x51301f); b.cyl([-0.32, y, z], [-0.32, y, z - 0.005], 0.0085, 0.0085, 12); say(t, -0.34 - t.length * 0.0148 - 0.02, y, 0.03, 0xd8d5ca); }
  // the seal, and what the drum turns in
  b.mat(M.pPlastic, 0x26282a); pipe(b, 0, cy, -D, -D + 0.08, g + 0.03, g + 0.004, (u, v) => [u, v * 0.1], 60, 2); ring(b, 0, cy, -D + 0.084, g + 0.012, 0.018, 0.018, 60, 8); b.mat(M.pMetal, 0x3d4042); pipe(b, 0, cy, -D + 0.085, -0.12, BIG.r + 0.03, BIG.r + 0.03, (u, v) => [u * 3, v], 60, 4); disc(b, 0, cy, -0.12, BIG.r + 0.034, (u, v) => [u, v], 60, 3); b.surf(60, 1, (u, v) => { const f = u * TAU, q = g + 0.004 + 0.12 * v; return [Math.cos(f) * q, cy + Math.sin(f) * q, -D + 0.0845]; }, {});
  porthole(b, 0, cy, -D - 0.004, R, g, on ? 0 : 118, on ? 2 : 0, 0xd2d6d7); if (!on) b.occBox(R + 0.27, cy, -D - 0.47, 0.06, 1, 1.0, { yaw: 28, light: false });
  // water comes in at the top and leaves through the floor
  for (const [x, k] of [[-0.42, 0x9a3a30], [-0.28, 0x35588a]] as const) { b.mat(M.pMetal, 0xa9aeb0).cyl([x, h, -0.2], [x, h + 0.07, -0.2], 0.024, 0.024, 14); b.mat(M.pPlastic, k).tube([[x, h + 0.06, -0.2], [x, h + 0.2, -0.2], [x + 0.03, h + 0.3, -0.12], [x + 0.03, h + 0.36, -0.03]], 0.017, 10); }
  for (const e of [-1, 1]) b.mat(M.pMetal, 0x55595c).box(e * (w / 2 - 0.09), 0.13, -D - 0.02, 0.09, 0.05, 0.045, { b: 0.008 }); shell(b, w, 0, h, D);
});
/** what goes round in it: seen from -z, the middle of it at 0. It is where it belongs, but as long as the machine is running it is drawn by itself */
defProp('washdrum', (b) => {
  const { r: R, deep: L } = BIG, bump = (f: number): number => { let k = 0; for (let i = 0; i < 3; i++) { const d = Math.abs(((f - (i / 3) * TAU + Math.PI + TAU) % TAU) - Math.PI) * R; k = Math.max(k, d < 0.085 ? 0.5 + 0.5 * Math.cos((d / 0.085) * Math.PI) : 0); } return 0.085 * k; };
  b.emit(X_DRUM, 0, 0); b.surf(132, 8, (u, v) => { const f = u * TAU, q = R - bump(f) * Math.min(1, v * 9, (1 - v) * 9); return [-Math.cos(f) * q, Math.sin(f) * q, -L / 2 + L * v]; }, { uv: (u, v) => [u, 4 + v * 0.999] }); disc(b, 0, 0, L / 2, R, (u, v) => [u, 6 - v * 0.999], 72, 6); b.mat(M.pMetal, 0x7a7f82); disc(b, 0, 0, L / 2 - 0.012, 0.09, (u, v) => [u, v], 36, 2, 0.02); for (let i = 0; i < 6; i++) { const f = (i / 6) * TAU; b.cyl([Math.cos(f) * 0.062, Math.sin(f) * 0.062, L / 2 - 0.01], [Math.cos(f) * 0.062, Math.sin(f) * 0.062, L / 2 - 0.034], 0.009, 0.008, 6); }
  b.lightRect([0, 0, -L / 2 - 0.05], [0.3, 0, 0], [0, 0.3, 0], [1.3, 1.34, 1.3], 0, 1.6);
});
/** and what should not have been in there: something red */
defProp('redsock', (b) => { b.push(0, 0.16, 0.03); sock(b, 1, 0xb01712, 0xd8d2c0, 0.0056); b.pop(); });
/** the other one of the pair. It lies where it has been dropped */
defProp('lostsock', (b, p) => { b.push(0, 0.036, 0.1, 0, 78, 14); sock(b, num(p, 'l', -1), num(p, 'c', 0xb01712), num(p, 'c2', 0xd8d2c0)); b.pop(); b.emit(X_SHADE, 0, 6).quad([-0.13, 0.0028, 0.17], [0.13, 0.0028, 0.17], [0.13, 0.0028, -0.27], [-0.13, 0.0028, -0.27], [0, 0, 1, 1]); });

/** what rooms are made of: walls, carpet, ceiling, and what runs along the foot of the walls */
const ROOMS: [number, number, number, number][] = [[M.wpYellow, M.carpetY, M.ceilY, 0xe2d6a8], [M.poolWall, M.poolFloor, M.poolCeil, 0xd6e4e6], [M.damaskRed, M.hotelCarpet, M.ceilPlaster, 0x6a4a34], [M.homeWall, M.homeFloor, M.homeCeil, 0xeae6da], [M.kidsWall, M.playFloor, M.homeCeil, 0xf0ead8], [M.mallWallP, M.mallFloor, M.mallCeil, 0xd8b8c0]];
/** a ROOM, folded. k: which one. n: how many of them on top of each other */
defProp('foldedroom', (b, p, r) => {
  const n = num(p, 'n', 1), w = 0.42, l = 0.32; let y = 0; b.tess = 0.07;
  for (let i = 0; i < n; i++) {
    const [wm, fm, cm, sk] = ROOMS[(num(p, 'k', 0) + i) % ROOMS.length], last = i === n - 1, S = 5; b.push(r.range(-0.012, 0.012), y, r.range(-0.01, 0.01), r.range(-5, 5)); let q = 0;
    for (const [m, t] of [[fm, 0.026], [wm, 0.017], [wm, 0.017], [cm, 0.02], [wm, 0.017], [wm, 0.019]] as const) { // folded, not cut: at the front it goes round
      b.mat(m, 0xffffff); const rr = t / 2, dx = r.range(-0.004, 0.004); b.box(dx, q + t / 2, rr / 2, w - 0.006, t * 0.8, l - rr - 0.004, { b: 0, skip: 'yYz' }); const sagY = (x: number, z: number): number => 0.0022 * Math.sin(x * 21 + q * 90) * Math.cos(z * 17 + q * 60);
      b.surf(26, 22, (u, v) => { const x = (0.5 - u) * w + dx, e = l / 2 - rr, a = v * 22; let z: number, h: number; if (a < 8) { z = e - (a / 8) * 2 * e; h = t; } else if (a < 14) { const f = ((a - 8) / 6) * Math.PI; z = -e - Math.sin(f) * rr; h = rr + Math.cos(f) * rr; } else { z = -e + ((a - 14) / 8) * 2 * e; h = 0; } return [x, q + h + sagY(x, z) * (h > rr ? 1 : 0.4), z]; }, { uv: (u, v) => [u * w * S, v * l * 2.2 * S], two: false }); q += t + 0.0006;
    }
    if (last) { // one still sees what it was
      b.push(0.02, q + 0.0012, 0.04, 0, 0, 0, 1); b.mat(M.pPaint, sk).box(0, 0.0016, -0.145, w * 0.94, 0.004, 0.018, { b: 0.0008 }); b.mat(M.pPaint, 0xb7a88c).box(0.09, 0.002, -0.068, 0.084, 0.005, 0.135, { b: 0.001 }); b.mat(M.pPaint, sk); for (const e of [-1, 1]) b.box(0.09 + e * 0.046, 0.0022, -0.066, 0.008, 0.0062, 0.14, { b: 0.0008 }); b.box(0.09, 0.0022, 0.0045, 0.1, 0.0062, 0.008, { b: 0.0008 }); b.mat(M.pMetal, 0xa58f58).sphere(0.057, 0.0065, -0.075, 0.0032, 0.0032, 0.0032, 8);
      b.mat(M.pPlastic, 0xefece2).box(0.008, 0.002, -0.062, 0.0095, 0.003, 0.0095, { b: 0.0006 }); b.mat(M.pWood, 0x4a3524).box(-0.1, 0.0022, -0.03, 0.09, 0.005, 0.068, { b: 0.0012 }); b.mat(M.pPaint, 0xcfd4c4).box(-0.1, 0.0036, -0.03, 0.078, 0.004, 0.056, { b: 0 }); b.pop();
    }
    b.push(0.15, q * 0.62, -l / 2 - 0.004, 3, 0, 4); b.mat(M.pPlastic, 0xe8c85a).quad([0.032, -0.044, -0.0004], [-0.032, -0.044, -0.0004], [-0.032, 0.03, -0.0004], [0.032, 0.03, -0.0004]); scrawl(b, r, String(num(p, 't', 17) + i * 3), [0, -0.012, -0.0012], LEFT, HIGH, 0.034, GRAPHITE); b.pop();
    b.pop(); y += q;
  } b.occBox(0, y / 2, 0, w, y, l, { solid: false });
});
/** a WALL that has been hung up to dry, with everything that was on it. k: which room. x: 1 the line goes on to the left, 2 to the right, 3 both. dye: see Sheet.dye */
defProp('hungwall', (b, p, r) => {
  const [k0, , , sk] = ROOMS[num(p, 'k', 0)], wm = num(p, 'm', k0), w = num(p, 'w', 1.5), h = num(p, 'h', 1.62), y1 = num(p, 'y', 2.06), ph = r.range(0, 9), W = num(p, 'l', w + 0.7); b.tess = 0.12;
  const fold = (x: number, t: number): number => (0.012 + 0.052 * t) * Math.sin(x * 8.2 + ph + Math.sin(x * 3.1) * 0.8) + 0.02 * t * Math.sin(x * 19 + ph * 2), top = (x: number): number => y1 - 0.05 * Math.cos((x / W) * Math.PI) - 0.012 * Math.sin(((x / w) * 4 + 0.5) * Math.PI) ** 2, at = (x: number, t: number): V3 => [x, top(x) - h * t, fold(x, t)];
  for (const s of [1, -1]) { b.mat(wm, 0xffffff); b.surf(64, 22, (u, v) => { const q = at((0.5 - u) * w * s, 1 - v); return [q[0], q[1], q[2] - s * 0.0022]; }, { uv: [w * 1.5, h * 1.5] }); b.mat(M.pPaint, sk); b.surf(64, 3, (u, v) => { const q = at((0.5 - u) * w * s, 1 - v * 0.062); return [q[0], q[1], q[2] - s * (0.0025 + 0.008 * Math.sin(v * Math.PI))]; }, { uv: [w, 0.1] }); }
  // it was easier to leave them on
  const on = (x: number, t: number, f: () => void): void => { const q = at(x, t), e = at(x + 0.02, t); b.push(q[0], q[1], q[2] - 0.004, (-Math.atan2(e[2] - q[2], 0.02) * 180) / Math.PI * -1, 0, r.range(-4, 4)); f(); b.pop(); };
  on(0.36, 0.44, () => PROPS.switch(b, {}, r)); on(-0.42, 0.84, () => PROPS.socket(b, { n: 2 }, r)); on(-0.2, 0.36, () => PROPS.picture(b, { i: 3, s: 0.4, c: 0x4a2f1e, tilt: 5 }, r));
  b.mat(M.pFabric, 0xd8d4c4).tube(Array.from({ length: 23 }, (_, i): V3 => { const x = (i / 22 - 0.5) * W; return [x, y1 + 0.006 - 0.05 * Math.cos((x / W) * Math.PI), 0]; }), 0.0032, 6); for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) peg(b, x * w * 0.94, top(x * w * 0.94) + 0.012, fold(x * w * 0.94, 0));
  b.emit(X_SHADE, 0x14181a, 7).quad([-w * 0.56, 0.003, 0.24], [w * 0.56, 0.003, 0.24], [w * 0.56, 0.003, -0.24], [-w * 0.56, 0.003, -0.24], [0, 0, 1, 1]); b.occBox(0, y1 - h / 2 - 0.03, 0, w, h - 0.03, 0.05, { light: false });
});
/** a post for the line */
defProp('linepost', (b, p) => { const h = num(p, 'h', 2.1); b.tess = 0.3; b.mat(M.pMetal, 0x9ba0a2).cyl([0, 0, 0], [0, h, 0], 0.02, 0.02, 14).cyl([0, 0, 0], [0, 0.02, 0], 0.2, 0.19, 28).cyl([0, h - 0.045, 0], [0, h - 0.01, 0], 0.03, 0.03, 14); b.occCyl(0, 0, 0, h, 0.05); });
/** a table for folding, with an edge so that nothing falls off */
defProp('foldtable', (b, p) => {
  const w = num(p, 'w', 2.2), l = num(p, 'l', 0.8), h = 0.9; b.tess = 0.3; b.mat(M.pPlastic, 0xdad7ca).box(0, h - 0.018, 0, w, 0.036, l, { b: 0.012 }); b.mat(M.pMetal, 0x8f9497).box(0, h - 0.05, 0, w - 0.04, 0.03, l - 0.04, { b: 0.003 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(x * (w / 2 - 0.06), (h - 0.06) / 2, z * (l / 2 - 0.06), 0.045, h - 0.06, 0.045, { b: 0.005 }); b.box(0, 0.26, 0, w - 0.1, 0.022, l - 0.1, { b: 0.004 });
  b.occBox(0, h - 0.03, 0, w, 0.07, l).occBox(0, 0.26, 0, w - 0.1, 0.03, l - 0.1, { solid: false }).occBox(0, h / 2, 0, w - 0.06, h - 0.1, l - 0.06, { light: false });
});
/** a basket on wheels, with something to hang things from. f: how much there is in it */
defProp('laundrycart', (b, p, r) => {
  const c = 0xb9bdbd, w = 0.62, l = 0.86, y0 = 0.36, y1 = 0.74, q = (x: number, y: number, z: number): V3 => [x, y, z]; b.tess = 0.3; b.mat(M.pMetal, c);
  for (let i = 0; i <= 6; i++) { const y = y0 + ((y1 - y0) * i) / 6, k = 0.92 + 0.08 * (i / 6), a = (w / 2) * k, d = (l / 2) * k; b.tube([q(-a, y, -d), q(a, y, -d), q(a, y, d), q(-a, y, d), q(-a, y, -d)], i === 6 ? 0.008 : 0.0032, i === 6 ? 7 : 4, false); }
  for (let i = 0; i <= 12; i++) { const t = i / 12 - 0.5; for (const s of [-1, 1]) { b.cyl([(s * w * 0.92) / 2, y0, t * l * 0.92], [(s * w) / 2, y1, t * l], 0.0026, 0.0026, 4); if (i < 10) { const u = (i / 9 - 0.5) * w; b.cyl([u * 0.92, y0, (s * l * 0.92) / 2], [u, y1, (s * l) / 2], 0.0026, 0.0026, 4); } } b.cyl([(-w * 0.92) / 2, y0, t * l * 0.92], [(w * 0.92) / 2, y0, t * l * 0.92], 0.0026, 0.0026, 4); }
  for (const s of [-1, 1]) { b.mat(M.pMetal, c).tube([q(0, 0.12, s * (l / 2 - 0.02)), q(0, y1, s * (l / 2 + 0.012)), q(0, 1.7, s * (l / 2 + 0.012))], 0.0125, 9); b.box(0, 0.115, s * (l / 2 - 0.04), w - 0.06, 0.022, 0.03, { b: 0.005 }); for (const x of [-1, 1]) { b.mat(M.pPlastic, 0x202224).cyl([x * (w / 2 - 0.05) - 0.014, 0.05, s * (l / 2 - 0.04)], [x * (w / 2 - 0.05) + 0.014, 0.05, s * (l / 2 - 0.04)], 0.05, 0.05, 18); b.mat(M.pMetal, c).box(x * (w / 2 - 0.05), 0.09, s * (l / 2 - 0.04), 0.04, 0.05, 0.03, { b: 0.004 }); } } b.tube([q(0, 1.7, -l / 2 - 0.012), q(0, 1.735, -l / 2 + 0.03), q(0, 1.735, l / 2 - 0.03), q(0, 1.7, l / 2 + 0.012)], 0.0125, 9); b.box(0, 0.115, 0, 0.03, 0.022, l - 0.08, { b: 0.005 });
  const f = num(p, 'f', 0); if (f) { const hue = [0xcfcabb, 0x55708a, 0x8a4a3e, 0x6f7f5c, 0xb59a6a, 0x3a3d46]; for (let i = 0; i < 9 * f; i++) { b.mat(M.pFabric, r.pick(hue)); const x = r.range(-0.13, 0.13), z = r.range(-0.24, 0.24), y = y0 + 0.06 + i * 0.021, a = r.range(0, 6), e = r.range(0.12, 0.19); b.tri().surf(40, 18, (u, v) => { const g = u * TAU, t = v * Math.PI, m = Math.sin(t), k = 1 + 0.2 * Math.sin(g * 2 + a) + 0.13 * Math.sin(g * 5 + a * 3) + 0.05 * Math.sin(g * 11 + a), h = 0.03 * m * Math.sin(g * 3 + v * 9 + a) + 0.018 * m * Math.sin(g * 7 - v * 14 + a * 2); return [Math.max(-0.28, Math.min(0.28, x - Math.cos(g) * m * e * k)), y - Math.cos(t) * 0.045 + h, Math.max(-0.39, Math.min(0.39, z + Math.sin(g) * m * e * 1.3 * k))]; }, {}).tri(false); } }
  b.occBox(0, 0.55, 0, w, 0.42, l, { light: false }).occBox(0, 1.2, 0, 0.05, 1.1, l, { light: false }); b.occBox(0, y0, 0, w - 0.1, 0.03, l - 0.1, { solid: false });
});
/** where one gets soap. It has never been filled up */
defProp('soapbox', (b, p, r) => {
  const w = 0.62, h = 0.86, d = 0.2; b.tess = 0.2; b.mat(M.pPaint, num(p, 'c', 0x4d7f86)).box(0, 0, -d / 2, w, h, d, { b: 0.014, skip: 'Z' }); b.mat(M.pMetal, STEEL).box(0, -h / 2 + 0.09, -d - 0.002, w - 0.06, 0.13, 0.012, { b: 0.003, skip: 'Z' }); b.mat(M.pPlastic, 0x0e0f10).box(0, -h / 2 + 0.09, -d - 0.009, w - 0.12, 0.08, 0.004, { b: 0 });
  ['SOAP', 'STARCH', 'BLEACH', 'SILENCE'].forEach((t, i) => { const x = 0.225 - i * 0.15; b.mat(M.pPlastic, [0xe8c34a, 0xe9e6da, 0xc9d6da, 0x2b2d30][i]).box(x, 0.07, -d - 0.004, 0.124, 0.36, 0.01, { b: 0.003, skip: 'Z' }); b.push(x, 0.075, -d - 0.0105, 0, 0, 90); scrawl(b, r, t, [0, 0, 0], LEFT, HIGH, 0.05, i === 3 ? 0xd8d5ca : GRAPHITE); b.pop(); b.mat(M.pMetal, 0x9ba0a2).box(x, -0.175, -d - 0.012, 0.05, 0.06, 0.022, { b: 0.004, skip: 'Z' }); b.mat(M.pPlastic, 0x0c0d0e).box(x, -0.168, -d - 0.0235, 0.005, 0.03, 0.002, { b: 0 }); if (i > 0) { b.mat(M.pPlastic, 0xc94a34).box(x, 0.21, -d - 0.0115, 0.09, 0.022, 0.003, { b: 0.0006, skip: 'Z' }); } });
  b.occBox(0, 0, -d / 2, w, h, d, { solid: false });
});
/** what has been found, one of each */
defProp('sockboard', (b, p, r) => {
  const w = 1.3, h = 0.82; b.tess = 0.25; b.mat(M.pFabric, 0xa27f52).box(0, 0, -0.012, w, h, 0.02, { b: 0, skip: 'Z' }); b.mat(M.pWood, 0x7d5a38); for (const e of [-1, 1]) { b.box((e * w) / 2, 0, -0.016, 0.04, h + 0.04, 0.032, { b: 0.005, skip: 'Z' }); b.box(0, (e * h) / 2, -0.016, w + 0.04, 0.04, 0.032, { b: 0.005, skip: 'Z' }); }
  b.push(0, 0.315, -0.0235, 0, 0, -0.8); b.mat(M.pPlastic, 0xefe9d8).quad([0.42, -0.05, 0], [-0.42, -0.05, 0], [-0.42, 0.05, 0], [0.42, 0.05, 0]); scrawl(b, r, 'HAVE YOU SEEN THE OTHER ONE?', [0, 0, -0.0008], LEFT, HIGH, 0.036, GRAPHITE); b.pop();
  const C = [0x7d7a70, 0x2f4a66, 0xc9bfa6, 0x3f5a44, 0x5b3b52], red = num(p, 'red', 1); for (let i = 0; i < 5; i++) { const x = 0.5 - i * 0.25, c = i === 3 && red ? 0xb01712 : C[(i + num(p, 'k', 0)) % 5]; b.push(x, 0.2 - (i & 1) * 0.03, -0.034, r.irange(-14, 14), 0, r.irange(-3, 3), 0.94); sock(b, i & 1 ? 1 : -1, c, i & 1 ? 0xd8d2c0 : c, 0.0068); b.mat(M.pPlastic, r.pick([0xd84a3a, 0x3f7fc4, 0xe8c34a])).sphere(0, -0.012, -0.012, 0.007, 0.007, 0.006, 10); b.pop(); b.occBox(x, 0.06 - (i & 1) * 0.03, -0.05, 0.07, 0.24, 0.03, { solid: false }); }
});
/** SOAP, in what it comes in */
defProp('soap', (b, p, r) => {
  const c = num(p, 'c', 0x3f7fa4); b.tess = 0.1; b.mat(M.pPlastic, c).sdf((x, y, z) => { let d = rbox(x, y, z, [0, 0.12, 0], [0.085, 0.11, 0.05], 0.028); d = smin(d, cap(x, y, z, [0.04, 0.23, 0], [0.04, 0.27, 0], 0.028, 0.022), 0.03); d = smin(d, cap(x, y, z, [0.03, 0.245, 0], [-0.075, 0.2, 0], 0.016, 0.016), 0.012); return Math.max(d, -cap(x, y, z, [-0.02, 0.2, -0.1], [-0.02, 0.2, 0.1], 0.024, 0.024)); }, [-0.12, -0.012, -0.08], [0.12, 0.31, 0.08], 0.0062, { ao: 0.04 }); b.mat(M.pPlastic, 0xe9e6da).cyl([0.04, 0.285, 0], [0.04, 0.32, 0], 0.024, 0.022, 18);
  b.quad([0.066, 0.045, -0.0512], [-0.062, 0.045, -0.0512], [-0.062, 0.145, -0.0512], [0.066, 0.145, -0.0512]); scrawl(b, r, 'SOAP', [0.002, 0.095, -0.052], LEFT, HIGH, 0.034, RED); b.occBox(0, 0.13, 0, 0.17, 0.25, 0.1, { solid: false });
});
/** what somebody has been wearing, folded, with their shoes on top. It is what they have on, see `passer` */
defProp('ownclothes', (b, p, r) => {
  let y = 0.004; b.tess = 0.07; for (const [c, t, w, l] of [[0x2b2e39, 0.03, 0.36, 0.28], [0x2b2e39, 0.03, 0.355, 0.275], [num(p, 'c', 0x2b2e39), 0.034, 0.35, 0.27], [num(p, 'c', 0x2b2e39), 0.034, 0.345, 0.265]] as const) { b.mat(M.pFabric, c).tri(); const rr = t / 2, q = y, dx = r.range(-0.006, 0.006); b.box(dx, q + t / 2, rr / 2, w - 0.004, t * 0.86, l - rr - 0.003, { b: 0, skip: 'yYz' }); b.surf(26, 22, (u, v) => { const x = (0.5 - u) * w + dx, e = l / 2 - rr, a = v * 22; let z: number, h: number; if (a < 8) { z = e - (a / 8) * 2 * e; h = t; } else if (a < 14) { const f = ((a - 8) / 6) * Math.PI; z = -e - Math.sin(f) * rr; h = rr + Math.cos(f) * rr; } else { z = -e + ((a - 14) / 8) * 2 * e; h = 0; } return [x, q + h + 0.003 * Math.sin(x * 23 + q * 70) * Math.cos(z * 19), z]; }, {}); b.tri(false); y += t + 0.0008; }
  if (num(p, 'sh', 1)) for (const s of [-1, 1]) { b.push(s * 0.06, y - 0.002, 0.01, s * 3 + 180); shoe(b, s); b.pop(); } b.occBox(0, y / 2, 0, 0.36, y, 0.28, { solid: false });
});
/** What is sewn into the seam of everything that can be washed, as large as it has to be for a room. The seam is where two walls meet: it begins in the corner, on the left, and stands away from the wall behind it. y 0 is where it ends at the top.
 *  k: what may be done with it, T in water, B with bleach, I with an iron, D in a dryer. A small letter: do not */
defProp('carelabel', (b, p, r) => {
  const lines = String(p.t ?? 'WASH WITH|LIKE ROOMS').split('|'), w = 0.46, h = 0.35, at = (s: number, y: number): V3 => { const u = s / w; return [-s * 0.96, -y - 0.03 * u * u, -0.005 - 0.1 * Math.sin(u * 1.75) + 0.034 * u * u - 0.014 * u * Math.sin(u * 5 + y * 9)]; };
  b.tess = 0.05; b.mat(M.pPlastic, 0xf1eee4); b.surf(26, 10, (u, v) => at(u * w, (1 - v) * h), { two: true, uv: [0.16, 0.12] });
  const ink = (s0: number, y0: number, s1: number, y1: number, wide = 0.0042, c = GRAPHITE): void => { const A = at(s0, y0), B = at(s1, y1), l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1, d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l]; A[2] -= 0.0022; B[2] -= 0.0022; rule(b, A, B, [d[1], -d[0], 0], wide, c, 0.002); };
  const n = lines.length, H = n > 2 ? 0.036 : 0.043; lines.forEach((q, i) => { const { at: a, w: W } = spread(q), e = Math.min(H, (w - 0.075) / W), y = 0.055 + i * (n > 2 ? 0.055 : 0.066); for (let k = 0; k < q.length; k++) { if (q[k] === ' ') continue; const s = w / 2 + 0.012 + (a[k] - W / 2) * e, o = at(s, y), f = at(s + 0.01, y), l = Math.hypot(f[0] - o[0], f[2] - o[2]); scrawl(b, r, q[k], [o[0], o[1], o[2] - 0.0022], [(f[0] - o[0]) / l, 0, (f[2] - o[2]) / l], HIGH, e); } });
  const k = String(p.k ?? 'TbID'), Y = 0.282, z = 0.029; for (let i = 0; i < k.length; i++) { const s = w / 2 + 0.012 + (i - (k.length - 1) / 2) * 0.092, l = (x0: number, y0: number, x1: number, y1: number): void => ink(s + x0 * z, Y - y0 * z, s + x1 * z, Y - y1 * z), c = k[i].toUpperCase();
    if (c === 'T') { l(-1.1, 0.7, -0.85, -0.8); l(-0.85, -0.8, 0.85, -0.8); l(0.85, -0.8, 1.1, 0.7); for (let q = 0; q < 6; q++) l(-1.05 + q * 0.35, q & 1 ? 0.62 : 0.4, -0.7 + q * 0.35, q & 1 ? 0.4 : 0.62); }
    else if (c === 'B') { l(-1, -0.8, 1, -0.8); l(1, -0.8, 0, 0.9); l(0, 0.9, -1, -0.8); } else if (c === 'I') { l(-1.1, -0.75, 1.05, -0.75); l(1.05, -0.75, 0.85, 0.15); l(0.85, 0.15, -0.35, 0.15); l(-0.35, 0.15, -1.1, -0.75); l(0.85, 0.15, 0.75, 0.75); l(0.75, 0.75, -0.3, 0.75); }
    else { for (const [x0, y0, x1, y1] of [[-0.9, -0.9, 0.9, -0.9], [0.9, -0.9, 0.9, 0.9], [0.9, 0.9, -0.9, 0.9], [-0.9, 0.9, -0.9, -0.9]]) l(x0, y0, x1, y1); for (let q = 0; q < 10; q++) l(0.7 * Math.cos(q * 0.6283), 0.7 * Math.sin(q * 0.6283), 0.7 * Math.cos((q + 1) * 0.6283), 0.7 * Math.sin((q + 1) * 0.6283)); }
    if (k[i] !== c) { l(-1.05, -0.95, 1.05, 0.95); l(-1.05, 0.95, 1.05, -0.95); } }
  for (let i = 0; i < 9; i++) ink(0.013 + (i & 1) * 0.004, 0.012 + i * 0.038, 0.017 - (i & 1) * 0.004, 0.034 + i * 0.038, 0.006, 0x8f8a7c); b.emit(X_SHADE, 0x14181a, 6).quad([0.02, -h - 0.12, -0.002], [-w - 0.08, -h - 0.12, -0.002], [-w - 0.08, 0, -0.002], [0.02, 0, -0.002], [0, 0, 1, 1]);
});
