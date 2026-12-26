/** Things from under the ground. A train is a corridor that goes; nobody here has seen one arrive. */
import { V3, hex } from '../core/math.ts';
import type { MB } from '../build/mb.ts';
import { M, X_ATLASE, X_EMIT, X_RUSH, X_VOID } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { PROPS, defProp, floorPoster, num, poster } from './registry.ts';

const STEEL = 0xb9bfc1, DARK = 0x24272a, TUBE = 0xf1f6ff;
/** an upright piece of a side of something, from z0 to z1 along it. nx: which way it looks, along x */
const side = (b: MB, x: number, nx: number, z0: number, z1: number, y0: number, y1: number, tess?: number): void => { if (nx > 0) b.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], undefined, tess); else b.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], undefined, tess); };
/** the same across it. nz: which way it looks, along z */
const across = (b: MB, z: number, nz: number, x0: number, x1: number, y0: number, y1: number, tess?: number): void => { if (nz > 0) b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], undefined, tess); else b.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], undefined, tess); };
/** how far a barrel of this width and rise has come down at x metres from its middle */
export const sagAt = (x: number, w: number, h: number): number => h * (1 - Math.sqrt(Math.max(0, 1 - Math.pow((2 * x) / w, 2))));

/** two rails and what they lie on, along z. y = 0 is the ground. flush: they lie in the floor. third: on which side the one lies that must not be touched, 0 nowhere */
defProp('track', (b, p) => {
  const l = num(p, 'l', 2.4), n = Math.max(1, Math.round(l / 0.6)), third = num(p, 'third', 1), e = 0.7525; b.tess = 1.2; if (num(p, 'flush', 0)) { for (const s of [-1, 1]) { b.mat(M.pMetal, 0xaab0b2).box(s * e, 0.003, 0, 0.07, 0.006, l, { b: 0, skip: 'yzZ' }); b.mat(M.pPlastic, 0x161616).box(s * (e - 0.065), 0.001, 0, 0.055, 0.002, l, { b: 0, skip: 'yzZ' }); } return; }
  b.mat(M.pWood, 0x4b4038); for (let i = 0; i < n; i++) b.box(0, 0.05, -l / 2 + ((i + 0.5) * l) / n, 2.3, 0.1, 0.24, { b: 0, skip: 'y', grain: 'x' });
  for (const s of [-1, 1]) { b.mat(M.pMetal, 0x5d4434).box(s * e, 0.115, 0, 0.13, 0.03, l, { b: 0, skip: 'yzZ' }).box(s * e, 0.165, 0, 0.022, 0.09, l, { b: 0, skip: 'yYzZ' }); b.mat(M.pMetal, 0xd2d6d8).box(s * e, 0.225, 0, 0.07, 0.036, l, { b: 0.004, skip: 'zZ' }); b.occBox(s * e, 0.115, 0, 0.018, 0.23, l, { solid: false }); }
  if (third) { b.mat(M.pPaint, 0xd9d3bd); for (let i = 0; i < Math.max(1, Math.round(l / 1.2)); i++) b.cyl([third * 1.22, 0.05, -l / 2 + 0.6 + i * 1.2], [third * 1.22, 0.21, -l / 2 + 0.6 + i * 1.2], 0.07, 0.05, 10, { cap0: false, cap1: false }); b.mat(M.pMetal, 0x6b5647).box(third * 1.22, 0.25, 0, 0.09, 0.08, l, { b: 0.004, skip: 'zZ' }); }
});

/** where the platform ends, along z; the drop is at x = 0.6. Stone, a strip one can feel with one's feet, and now and then something to read. t: 1 what it says is true, 2 it is not */
defProp('edging', (b, p) => {
  const l = num(p, 'l', 2.4), t = num(p, 't', 0); b.tess = 0.6; b.mat(M.platEdge).tri().box(0.44, -0.034, 0, 0.38, 0.082, l, { b: 0.008, skip: 'zZx' }); b.mat(M.tactile).tri().quad([-0.24, 0.005, l / 2], [0.16, 0.005, l / 2], [0.16, 0.005, -l / 2], [-0.24, 0.005, -l / 2]);
  if (t) { b.push(-0.4, 0, 0, 90); floorPoster(b, 'gap' + (t - 1), 1.75, 0.19, 0.005); b.pop(); }
});

/** a line of light along the platform, hung from whatever is above. along z. h: how high that is above the platform, arch: it is a barrel that comes down so far, and x is where under it this hangs */
defProp('tubeline', (b, p) => {
  const l = num(p, 'l', 3.6), h = num(p, 'h', 3.45), arch = num(p, 'arch', 0), top = h - (arch ? sagAt(num(p, 'x', 4.8), 14.4, arch) : 0) - 0.01, y = Math.min(num(p, 'y', 2.95), top - 0.1), on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 34), k = hex(TUBE); b.tess = 0.9;
  b.mat(M.pMetal, 0xd9dcda).box(0, y + 0.045, 0, 0.22, 0.05, l, { b: 0.006, skip: 'zZ' }); if (on) b.emit(X_EMIT, TUBE, 13, fl); else b.mat(M.pPlastic, 0xb6b8b2); b.box(0, y, 0, 0.15, 0.045, l, { b: 0, skip: 'YzZ', tess: 2 });
  if (top - y > 0.12) { b.mat(M.pMetal, 0x8c9294); for (const s of [-1, 1]) b.cyl([0, y + 0.06, (s * l) / 3], [0, top, (s * l) / 3], 0.009, 0.009, 6, { cap0: false, cap1: false }); }
  if (on) { b.lightRect([0, y - 0.05, 0], [0.07, 0, 0], [0, 0, l / 2], [k[0] * I, k[1] * I, k[2] * I], fl, 11); if (top - y > 0.3) b.lightRect([0, y + 0.1, 0], [0, 0, l / 2], [0.1, 0, 0], [k[0] * I * 0.42, k[1] * I * 0.42, k[2] * I * 0.42], fl, 10); }
});

/** a piece of a barrel above two tracks and half a platform on each side, from a to b across it, laid with tiles that follow the curve. The middle of it touches the ceiling proper */
defProp('archpiece', (b, p) => {
  const w = num(p, 'w', 14.4), l = num(p, 'l', 2.4), h = num(p, 'h', 3), x0 = num(p, 'a', -7.2), x1 = num(p, 'b', 7.2), y = (x: number): number => -sagAt(x, w, h) - 0.004, m = num(p, 'm', M.metroW), N = 160;
  const len = [0]; for (let i = 1; i <= N; i++) { const a = Math.sin(((i - 1) / N) * Math.PI * 0.5) * (w / 2), c = Math.sin((i / N) * Math.PI * 0.5) * (w / 2); len.push(len[i - 1] + Math.hypot(c - a, y(c) - y(a))); }
  /** how far it is from the top to x, along the curve */
  const arc = (x: number): number => { const t = (Math.asin(Math.min(1, Math.abs((2 * x) / w))) / (Math.PI * 0.5)) * N, i = Math.min(N - 1, Math.floor(t)); return Math.sign(x) * (len[i] + (len[i + 1] - len[i]) * (t - i)); };
  const t0 = Math.asin(Math.max(-1, (2 * x0) / w)), t1 = Math.asin(Math.min(1, (2 * x1) / w)), n = Math.max(3, Math.round((t1 - t0) * 9)), xs = [x0, x0 + 0.1, ...Array.from({ length: n - 1 }, (_, i) => (w / 2) * Math.sin(t0 + ((t1 - t0) * (i + 1)) / n)).filter((x) => x > x0 + 0.2 && x < x1 - 0.2), x1 - 0.1, x1], c = xs.length - 1, zs = [0, 0.1, l / 3, (l * 2) / 3, l - 0.1, l], base = b.verts;
  const nor = (x: number): [number, number] => { const e = 0.02, k = x > w / 2 - 0.05 ? [-1, 0] : x < 0.05 - w / 2 ? [1, 0] : [(y(x + e) - y(x - e)) / (2 * e), -1], q = Math.hypot(k[0], k[1]); return [k[0] / q, k[1] / q]; };
  b.mat(m); for (const z of zs) for (const x of xs) { const q = nor(x); b.v(x, y(x), z - l / 2, q[0], q[1], 0, z, arc(x)); }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < c; i++) { const k = base + j * (c + 1) + i; b.t(k, k + 1, k + c + 2); b.t(k, k + c + 2, k + c + 1); }
  b.mat(M.metroCeil).tri(); for (const s of [-1, 1]) for (let i = 0; i < c; i++) { const a = xs[i], d = xs[i + 1], z = (s * l) / 2; if (s < 0) b.quad([d, y(d), z], [a, y(a), z], [a, 0, z], [d, 0, z], undefined, 9); else b.quad([a, y(a), z], [d, y(d), z], [d, 0, z], [a, 0, z], undefined, 9); } // where the next piece is missing one looks at its end
  if (y(x0) < -0.02) b.quad([x0, y(x0), -l / 2], [x0, y(x0), l / 2], [x0, 0, l / 2], [x0, 0, -l / 2], undefined, 1.2); if (y(x1) < -0.02) b.quad([x1, y(x1), l / 2], [x1, y(x1), -l / 2], [x1, 0, -l / 2], [x1, 0, l / 2], undefined, 1.2);
  for (const s of [-1, 1]) if (Math.abs((s < 0 ? x0 : x1) - (s * w) / 2) < 0.01) { b.tess = 0.8; b.mat(num(p, 'm2', M.bandGreen)).box(s * (w / 2 - 0.14), -h - 0.02, 0, 0.28, 0.3, l, { b: 0, skip: (s < 0 ? 'x' : 'X') + 'zZ' }); b.occBox(s * (w / 2 - 0.2), -h * 0.4, 0, 0.4, h * 0.8, l, { solid: false }); } // from column to column
});

/** n seats somebody has poured, in a row along x, on a block of tiles. -z is where they look. two: the same again, back to back */
defProp('shells', (b, p) => {
  const n = num(p, 'n', 4), c = num(p, 'c', 0xd8742a), two = num(p, 'two', 0), m = num(p, 'm', M.metroW), miss = num(p, 'miss', -1), q = 0.66, L = n * q, z0 = two ? 0 : -0.02; b.tess = 0.4;
  b.mat(m).tri().box(0, 0.19, two ? 0 : -0.24, L, 0.38, two ? 0.9 : 0.44, { b: 0.006, skip: two ? 'y' : 'yZ', tess: 0.6 }); b.occBox(0, 0.19, two ? 0 : -0.24, L, 0.38, two ? 0.9 : 0.44, { solid: false });
  const P: [number, number][] = [[-0.47, 0.39], [-0.475, 0.425], [-0.44, 0.445], [-0.32, 0.43], [-0.2, 0.42], [-0.1, 0.435], [-0.045, 0.5], [-0.02, 0.6], [0, 0.72], [0.005, 0.84], [0.03, 0.86]], K = P.length - 1;
  for (const s of two ? [0, 1] : [0]) { b.push(0, 0, 0, s * 180); b.push(0, 0, z0 - 0.055); for (let i = 0; i < n; i++) { if (i === miss && !s) continue; const x = (i - (n - 1) / 2) * q; b.mat(M.pPlastic, c).surf(8, K, (u, v) => { const a = u * 2 - 1, t = Math.max(0, Math.min(K - 1e-6, v * K)), j = Math.floor(t), f = t - j, z = P[j][0] + (P[j + 1][0] - P[j][0]) * f, y = P[j][1] + (P[j + 1][1] - P[j][1]) * f, e = Math.pow(Math.abs(a), 3), back = Math.max(0, (y - 0.45) / 0.4); return [x + a * 0.29 * (1 - 0.12 * back * back), y + (1 - back) * e * 0.05, z - back * e * 0.09]; }, { two: true, uv: [0.58, 1.1] }); } b.pop(); b.pop(); b.occBox(0, 0.64, (z0 - 0.053) * (s ? -1 : 1), L - 0.1, 0.36, 0.01, { solid: false }); }
  b.occBox(0, 0.43, two ? 0 : -0.26, L, 0.86, two ? 1.06 : 0.54, { light: false });
});

/** says where this is. i: how sure they are. d: how far it hangs down, 0 on a wall. Along x, and when it hangs it can be read from both sides. h: it is given from the floor */
defProp('nameplate', (b, p) => {
  const w = num(p, 'w', 2.2), h = w / 4, i = num(p, 'i', 0), hang = num(p, 'hang', 0), y = hang ? num(p, 'y', 2.45) : 0, top = num(p, 'h', 2.95); b.tess = 0.8; b.mat(M.pMetal, 0xd8dad6).box(0, y, hang ? 0 : -0.016, w + 0.05, h + 0.05, hang ? 0.05 : 0.032, { b: 0.006, skip: hang ? '' : 'Z' });
  for (const s of hang ? [0, 180] : [0]) { b.push(0, y, 0, s); poster(b, 'stn' + i, 0, 0, hang ? -0.027 : -0.034, w, h); b.pop(); } if (hang) { b.mat(M.pMetal, 0x8c9294); for (const s of [-1, 1]) b.cyl([s * w * 0.4, y + h / 2, 0], [s * w * 0.4, top, 0], 0.008, 0.008, 6, { cap0: false, cap1: false }); }
});

/** a picture as large as a wall, in a frame of tiles that is part of the wall. i: what they want one to want, -1: nobody has rented it */
defProp('adframe', (b, p) => {
  const w = num(p, 'w', 3), h = w * 0.633, i = num(p, 'i', 0), f = 0.11, c = num(p, 'c', 0xb98a3a), W = w / 2 + f / 2, H = h / 2 + f / 2; b.tess = 0.7; b.mat(M.pPlastic, c); for (const s of [-1, 1]) { b.box(0, s * H, -0.022, w + f * 2, f, 0.044, { b: 0.014, skip: 'Z' }); b.box(s * W, 0, -0.022, f, h, 0.044, { b: 0.014, skip: 'ZyY' }); }
  if (i >= 0) poster(b, 'ad' + i, 0, 0, -0.012, w, h); else { b.mat(M.pPaint, 0x8f8c80); across(b, -0.012, -1, -w / 2, w / 2, -h / 2, h / 2); }
});

/** the same for where there is no wall: on two legs, one picture on each side. Along x */
defProp('billboard', (b, p) => {
  const w = num(p, 'w', 2.4), h = w * 0.633, y = 0.62 + h / 2, i = num(p, 'i', 0), j = num(p, 'j', 1); b.tess = 0.6; b.mat(M.pMetal, 0x34504a).box(0, y, 0, w + 0.16, h + 0.16, 0.12, { b: 0.012 }); for (const s of [-1, 1]) { b.box(s * (w / 2 - 0.3), 0.29, 0, 0.09, 0.58, 0.09, { b: 0.004, skip: 'yY' }).box(s * (w / 2 - 0.3), 0.012, 0, 0.16, 0.024, 0.34, { b: 0.004, skip: 'y' }); }
  for (const s of [0, 180]) { b.push(0, y, 0, s); poster(b, 'ad' + (s ? j : i), 0, 0, -0.063, w, h); b.pop(); } b.occBox(0, y, 0, w + 0.14, h + 0.14, 0.1, { solid: false }).occBox(0, 0.29, 0, w - 0.5, 0.56, 0.02, { solid: false }); b.occBox(0, 1.1, 0, w + 0.16, 2.2, 0.3, { light: false });
});

/** it is right twice a day on each side, though not at the same time */
defProp('stationclock', (b, p) => {
  const h = num(p, 'h', 3.4), y = Math.min(num(p, 'y', 2.62), h - 0.5), d = 0.56; b.tess = 0.5; b.mat(M.pMetal, DARK).cyl([0, y + d / 2 + 0.03, 0], [0, h, 0], 0.016, 0.016, 8, { cap0: false, cap1: false }); b.push(0, y, 0, 0, 90).cyl([0, -0.07, 0], [0, 0.07, 0], d / 2 + 0.045, d / 2 + 0.045, 30).pop();
  for (const s of [0, 1]) { b.push(0, y, 0, s * 180).push(0, 0, -0.071); PROPS.clock(b, { d, i: num(p, 'i', 0), a: num(p, s ? 'b' : 'a', 40), a2: num(p, s ? 'b2' : 'a2', 200), hands: num(p, 'hands', 2), live: num(p, 'live', 0) }, undefined as never); b.pop().pop(); }
});

/**
 * Where the trains come from. It has been painted on, or it has not; nobody has walked into it twice. y = 0 is the ground the tracks lie on. lights: there is something in it, and it stays where it is.
 * open: one can walk into this one; it is only the stone around it, and what fills the corners of a square opening of ow by oh. bare: nothing but the dark
 */
defProp('tunnelmouth', (b, p) => {
  const w = num(p, 'w', 7), h = num(p, 'h', 4.1), lights = num(p, 'lights', 0), open = num(p, 'open', 0), r = 1.7, n = 9, f = 0.34, g = open ? -0.17 : -0.09; b.tess = 0.7; if (num(p, 'bare', 0)) { b.emit(X_VOID, 0x000000, 0); across(b, -0.012, -1, -w / 2, w / 2, 0, h, 9); return; }
  /** once around it, from the bottom left to the bottom right as one looks at it, so far outside the edge */
  const at = (o: number): [number, number][] => { const R = r + o, l: [number, number][] = [[w / 2 + o, 0]]; for (const s of [1, -1]) for (let i = 0; i <= n; i++) { const a = ((s > 0 ? i : n - i) / n) * Math.PI * 0.5; l.push([s * (w / 2 - r + Math.cos(a) * R), h - r + Math.sin(a) * R]); } l.push([-w / 2 - o, 0]); return l; }, A = at(0), B = at(f), V = (q: [number, number], z: number): V3 => [q[0], q[1], z];
  if (!open) { const k = b.verts; b.emit(X_VOID, 0x000000, 0); b.v(0, h * 0.4, -0.01, 0, 0, -1, 0, 0); for (const [x, y] of A) b.v(x, y, -0.01, 0, 0, -1, 0, 0); for (let i = 0; i + 1 < A.length; i++) b.t(k, k + 2 + i, k + 1 + i); b.t(k, k + 1, k + A.length); }
  else {
    const X = num(p, 'ow', 7.2) / 2, Y = num(p, 'oh', h + 0.2), z1 = 0.5; b.mat(M.tunnel).tri();
    for (const [z, q] of [[-0.085, -1], [z1, 1]]) for (const s of [-1, 1]) { const c = A.filter(([x]) => x * s > 0); if (s < 0) c.reverse(); const P: [number, number][] = [[s * X, 0], ...c, [0, h], [0, Y]], k = b.verts; b.v(s * X, Y, z, 0, 0, q, 0, 0); for (const [x, y] of P) b.v(x, y, z, 0, 0, q, 0, 0); for (let i = 0; i + 1 < P.length; i++) if (s * q > 0) b.t(k, k + 2 + i, k + 1 + i); else b.t(k, k + 1 + i, k + 2 + i); }
    for (let i = 0; i + 1 < A.length; i++) b.quad(V(A[i], g), V(A[i], z1), V(A[i + 1], z1), V(A[i + 1], g));
  }
  b.mat(M.platEdge); for (let i = 0; i + 1 < A.length; i++) { const [a, c, d, e] = [A[i], A[i + 1], B[i], B[i + 1]]; b.quad(V(d, g), V(a, g), V(c, g), V(e, g)); if (!open) b.quad(V(a, g), V(a, 0), V(c, 0), V(c, g)); b.quad(V(d, 0), V(d, g), V(e, g), V(e, 0)); }
  if (lights) { b.emit(X_EMIT, 0xfff0c8, 5); for (const s of [-1, 1]) b.box(num(p, 'x', 1.8) + s * 0.05, 1.35, -0.014, 0.022, 0.022, 0.004, { b: 0, skip: 'Z' }); } if (!open) b.occBox(0, h / 2, -0.02, w - 0.6, h - 0.6, 0.02, { solid: false });
});
/** what hangs along the walls in there: up to a hook and down again */
defProp('cables', (b, p) => {
  const l = num(p, 'l', 2.4), n = Math.max(1, Math.round(l / 1.2)), e = l / n; b.tess = 0.6;
  for (const [y, r, c] of [[0, 0.022, 0x1c1c1b], [-0.085, 0.03, 0x2c2620], [-0.18, 0.018, 0x47301f], [-0.265, 0.034, 0x191a1a]]) b.mat(M.pPlastic, c).tube(Array.from({ length: n * 6 + 1 }, (_, i): V3 => { const q = Math.sin((Math.PI * i) / 6); return [-l / 2 + (i * e) / 6, y - q * q * (0.018 + r), -0.075]; }), r, 6, false);
  b.mat(M.pMetal, 0x55534d); for (let i = 0; i < n; i++) b.box(-l / 2 + i * e, -0.14, -0.05, 0.035, 0.42, 0.1, { b: 0, skip: 'Z' });
});
/** a lamp that has been put behind bars */
defProp('bulkhead', (b, p) => {
  const on = num(p, 'on', 1), fl = num(p, 'fl', 0), I = num(p, 'i', 95), c = LIGHT_COLORS[num(p, 'c', 0)], k = hex(c); b.tess = 0.3; b.mat(M.pMetal, 0x53554f).box(0, 0, -0.02, 0.3, 0.17, 0.04, { b: 0.012, skip: 'Z' }); if (on) b.emit(X_EMIT, c, 11, fl); else b.mat(M.pPlastic, 0x9a988c); b.sphere(0, 0, -0.045, 0.115, 0.062, 0.06, 14);
  b.mat(M.pMetal, 0x3c3e3a); for (const x of [-0.06, 0, 0.06]) b.tube(Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 6) * Math.PI; return [x, Math.cos(a) * 0.074, -0.035 - Math.sin(a) * 0.08]; }), 0.005, 5); if (on) b.lightSphere([0, 0, -0.17], 0.06, [k[0] * I, k[1] * I, k[2] * I], fl, 9);
});

/** two of these with a gap between them: that is all there is to it. Along z; coming from +z one gets a green arrow. shut: it has not been persuaded */
defProp('gate', (b, p) => {
  const on = num(p, 'on', 1), shut = num(p, 'shut', 0), L = 1.3; b.tess = 0.4; b.mat(M.pMetal, 0xc3c9cb).box(0, 0.47, 0, 0.26, 0.94, L, { b: 0.04, skip: 'y' }); b.mat(M.pPlastic, 0x15181a).box(0, 0.95, 0, 0.2, 0.03, L - 0.14, { b: 0.012 }); b.mat(M.pMetal, 0x6f777a).box(0, 0.05, 0, 0.275, 0.1, L - 0.06, { b: 0.01, skip: 'y' });
  for (const s of [-1, 1]) { b.push(0, 0.7, s * (L / 2), s > 0 ? 180 : 0); b.mat(M.pPlastic, 0x101214).box(0, 0, -0.004, 0.18, 0.18, 0.012, { b: 0.004, skip: 'Z' }); if (on && s > 0) { b.emit(X_EMIT, 0x3fe07a, 6).box(0, -0.018, -0.012, 0.024, 0.09, 0.004, { b: 0 }); for (const q of [-1, 1]) b.push(q * 0.022, 0.034, -0.012, 0, 0, q * 45).box(0, 0, 0, 0.022, 0.078, 0.004, { b: 0 }).pop(); } else if (on) b.emit(X_EMIT, 0xff3a24, 6).box(0, 0, -0.012, 0.1, 0.024, 0.004, { b: 0 }); b.pop(); }
  b.mat(M.pPlastic, 0xc8402e); const w = shut ? 0.42 : 0.03; for (const s of [-1, 1]) b.box(s * (0.13 + w / 2), 0.66, 0, w, 0.52, 0.03, { b: 0.012 }); b.mat(M.pPlastic, 0xf2c230).box(0, 0.968, 0.4, 0.1, 0.008, 0.13, { b: 0.003 }); b.occBox(0, 0.48, 0, 0.26, 0.96, L); if (shut) b.occBox(0, 0.5, 0, 1.12, 1, 0.06, { light: false });
});
/** it asks where one is, and has one answer. two: another one behind it, for whoever comes from there */
defProp('farebox', (b, p) => {
  const on = num(p, 'on', 1), c = num(p, 'c', 0x2f5d4c), two = num(p, 'two', 0), w = 0.9, h = 1.92, d = 0.46; b.tess = 0.4;
  for (const s of two ? [0, 180] : [0]) {
    b.push(0, 0, 0, s); b.mat(M.pPaint, c).box(0, h / 2, -d / 2 - 0.004, w, h, d, { b: 0.012, skip: 'yZ' }); b.mat(M.pPaint, 0xd9dcd6).box(0, 1.24, -d - 0.006, w - 0.1, 0.84, 0.02, { b: 0.006, skip: 'Z' });
    if (on) { poster(b, 'fare', -0.12, 1.36, -d - 0.018, 0.48, 0.384, X_ATLASE, 0xffffff, 1.7); b.lightRect([-0.12, 1.36, -d - 0.06], [-0.22, 0, 0], [0, 0.17, 0], [0.7, 1.0, 1.3], 0, 4); } else { b.mat(M.pPlastic, 0x101214); b.quad([0.12, 1.168, -d - 0.018], [-0.36, 1.168, -d - 0.018], [-0.36, 1.552, -d - 0.018], [0.12, 1.552, -d - 0.018]); }
    b.mat(M.pMetal, 0x9da4a6).box(0.28, 1.4, -d - 0.018, 0.14, 0.3, 0.012, { b: 0.004, skip: 'Z' }); b.mat(M.pPlastic, 0x0d0f10).box(0.28, 1.46, -d - 0.026, 0.09, 0.012, 0.006, { b: 0, skip: 'Z' }).box(0.28, 1.35, -d - 0.026, 0.03, 0.05, 0.006, { b: 0, skip: 'Z' }).box(0, 0.93, -d - 0.018, 0.5, 0.13, 0.012, { b: 0.004, skip: 'Z' }); b.mat(M.pPaint, 0xf2c230).box(0, 1.79, -d - 0.006, w - 0.1, 0.13, 0.02, { b: 0.006, skip: 'Z' }); b.pop();
  }
  b.occBox(0, h / 2, two ? 0 : -d / 2, w, h, two ? d * 2 : d);
});
/** all the places one can go to */
defProp('linemap', (b, p) => { const w = num(p, 'w', 3.4), h = w / 10; b.tess = 0.7; b.mat(M.pMetal, 0xaab0b0).box(0, 0, -0.012, w + 0.05, h + 0.05, 0.024, { b: 0.005, skip: 'Z' }); poster(b, 'linemap', 0, 0, -0.026, w, h); });
/** it has taken four pictures of the stool. Front at -z, against a wall */
defProp('photobooth', (b, p) => {
  const w = 1.7, h = 1.98, d = 0.78, c = num(p, 'c', 0xb63a2c), x = 0.3; b.tess = 0.4; b.mat(M.pPaint, 0xe6e3d8); b.box(-w / 2 + 0.35, h / 2, -d / 2, 0.7, h, d, { b: 0.012, skip: 'yZ' }).box(w / 2 - 0.03, h / 2, -d / 2, 0.06, h, d, { b: 0.008, skip: 'yZ' }).box(x, h - 0.05, -d / 2, w - 0.76, 0.1, d, { b: 0.004, skip: 'xXZ' }).box(x, 1, -0.03, w - 0.76, 1.9, 0.05, { b: 0, skip: 'xXyYZ' }).box(x, 0.02, -d / 2, w - 0.76, 0.04, d, { b: 0, skip: 'xXyZ' });
  b.mat(M.pPaint, c).box(0, h + 0.12, -d / 2, w, 0.24, d + 0.03, { b: 0.012, skip: 'Z' }); poster(b, 'photos', -w / 2 + 0.2, 1.36, -d - 0.004, 0.2, 0.633); poster(b, 'photos', -w / 2 + 0.47, 1.36, -d - 0.004, 0.2, 0.633); b.mat(M.pPlastic, 0x141516).box(-w / 2 + 0.35, 0.84, -d - 0.003, 0.12, 0.2, 0.01, { b: 0.003, skip: 'Z' });
  b.mat(M.pMetal, 0x9da4a6).cyl([x + 0.05, 0.04, -0.4], [x + 0.05, 0.5, -0.4], 0.025, 0.025, 10, { cap0: false }).cyl([x + 0.05, 0.5, -0.4], [x + 0.05, 0.55, -0.4], 0.17, 0.17, 20); if (num(p, 'on', 1)) { b.emit(X_EMIT, 0xfff3dd, 8).box(x, 1.86, -0.5, 0.5, 0.03, 0.12, { b: 0.004 }); b.lightRect([x, 1.83, -0.5], [0.24, 0, 0], [0, 0, 0.06], [15, 14, 11.5], 0, 6); }
  b.mat(M.pFabric, 0x5a2a30).surf(26, 1, (u, v) => [x + 0.44 - u * 0.62, 1.88 - v * 1.12, -d + 0.05 + Math.sin(u * 40) * 0.025], { two: true, uv: [0.9, 1.1] }); b.mat(M.pMetal, 0xb9bdbd).cyl([x - 0.45, 1.88, -d + 0.05], [x + 0.46, 1.88, -d + 0.05], 0.01, 0.01, 8);
  b.occBox(-w / 2 + 0.35, h / 2, -d / 2, 0.7, h, d).occBox(w / 2 - 0.03, h / 2, -d / 2, 0.06, h, d).occBox(x, h + 0.05, -d / 2, w - 0.76, 0.16, d, { solid: false }).occBox(x, 0.5, -d / 2, w - 0.76, 1, d, { light: false }).occBox(x + 0.13, 1.32, -d + 0.05, 0.62, 1.12, 0.02, { solid: false });
});

/**
 * As much of a train as there is between one end and the other, seen from inside, along z. half: how far the walls behind it are from the middle. The light of what goes by comes through the windows, and everybody has got off.
 * near: on that side (+x) there are no walls behind it but a platform, and it can be seen from there. open: which of the two doors there stand open, one bit each. on: is there light. up: what is inside has been put in the wrong way round. ends: at which end nobody gets on, one bit each
 */
function coach(b: MB, p: Record<string, number | string>, half: number, near: boolean): void {
  const E = 4.8, G = half, X = G - 0.072, XE = X + 0.19, H = 2.3, W0 = 0.9, W1 = 1.72, seat = num(p, 'c', 0x8a4a2c), leaf = num(p, 'c2', 0xc7b36a), I = num(p, 'i', 15), fl = num(p, 'fl', 0), on = num(p, 'on', 1), up = num(p, 'up', 0), open = near ? num(p, 'open', 3) : 0, ends = num(p, 'ends', 0), out = num(p, 'c3', 0x2f5d4c), out2 = num(p, 'c4', 0xd9d4bf), T0 = E - 0.25, bw = 0.45, RUB = 0x1b1d1e; b.tess = 1.2;
  const cuts: [number, number, boolean, number][] = [], run = (z0: number, z1: number, wins: [number, number][], door: number): void => { let z = z0; for (const [a, d] of wins) { cuts.push([z, a, false, door], [a, d, true, door]); z = d; } cuts.push([z, z1, false, door]); };
  run(-T0, -3.35, [[-4.4, -3.5]], 0); run(-3.35, -2.0, [[-3.24, -2.74], [-2.61, -2.11]], 1); run(-2.0, 2.0, [[-1.88, -0.06], [0.06, 1.88]], 0); run(2.0, 3.35, [[2.11, 2.61], [2.74, 3.24]], 2); run(3.35, T0, [[3.5, 4.4]], 0);
  for (const s of [-1, 1]) {
    const plat = near && s > 0, back = s > 0 ? 'X' : 'x';
    for (const [a, d, win, door] of cuts) {
      if (plat && open & door) continue; const x = s * (door ? X + 0.03 : X), top = door ? 1.93 : H; b.mat(door ? M.pPaint : M.carWall, door ? leaf : 0xffffff); side(b, x, -s, a, d, 0, W0); side(b, x, -s, a, d, W1, top); if (!win) side(b, x, -s, a, d, W0, W1);
      if (plat) { const o = door ? XE - 0.03 : XE; b.mat(M.pPaint, door ? 0xb7bdb9 : out); side(b, o, 1, a, d, 0, W0); b.mat(M.pPaint, door ? 0xb7bdb9 : out2); side(b, o, 1, a, d, W1, top); if (!win) side(b, o, 1, a, d, W0, W1); }
      if (!win) continue; const fx = plat ? (X + XE) / 2 : s * (X + 0.028), fw = plat ? 0.23 : 0.075;
      if (!plat) { b.emit(X_RUSH, 0xffffff, s < 0 ? 1 : 2); if (s < 0) b.quad([-G, W0 - 0.02, d], [-G, W0 - 0.02, a], [-G, W1 + 0.02, a], [-G, W1 + 0.02, d], [d, W0 - 0.02, a, W1 + 0.02], 9); else b.quad([G, W0 - 0.02, a], [G, W0 - 0.02, d], [G, W1 + 0.02, d], [G, W1 + 0.02, a], [-a, W0 - 0.02, -d, W1 + 0.02], 9); }
      b.mat(M.pPlastic, RUB); for (const y of [W0, W1]) b.box(fx, y, (a + d) / 2, fw, 0.026, d - a + 0.026, { b: 0, skip: plat ? '' : back, tess: 3 }); for (const z of [a, d]) b.box(fx, (W0 + W1) / 2, z, fw, W1 - W0, 0.026, { b: 0, skip: 'yY' + (plat ? '' : back), tess: 3 });
    }
    for (const c of [-2.675, 2.675]) { // the doors, which open at the next stop
      const free = plat && open & (c < 0 ? 1 : 2), x0 = s * X, x1 = s * (plat ? XE : X + 0.03), lo = Math.min(x0, x1), hi = Math.max(x0, x1); b.mat(M.carWall); side(b, s * X, -s, c - 0.675, c + 0.675, 1.93, H); if (plat) { b.mat(M.pPaint, out2); side(b, XE, 1, c - 0.675, c + 0.675, 1.93, H); }
      b.mat(M.pPlastic, RUB); for (const q of [-0.675, 0.675]) across(b, c + q, q < 0 ? 1 : -1, lo, hi, 0, 1.93); b.quad([lo, 1.93, c - 0.675], [hi, 1.93, c - 0.675], [hi, 1.93, c + 0.675], [lo, 1.93, c + 0.675]); if (!free) { b.box(s * (X + 0.024), 0.965, c, 0.022, 1.93, 0.022, { b: 0, skip: 'yY', tess: 3 }); if (plat) b.box(XE - 0.024, 0.965, c, 0.022, 1.93, 0.022, { b: 0, skip: 'yY', tess: 3 }); }
      if (plat) b.mat(M.pMetal, 0x8f9698).box((X + XE) / 2, 0.004, c, 0.22, 0.012, 1.35, { b: 0.002, skip: 'y' });
      b.push(s * X, 2.06, c, s > 0 ? 270 : 90); poster(b, 'linemap', 0, 0, -0.006, 1.24, 0.124); b.pop(); b.mat(M.tactile).tri(); const k0 = s * (X + 0.02), k1 = s * (X - 0.12); b.quad([Math.min(k0, k1), 0.004, c + 0.64], [Math.max(k0, k1), 0.004, c + 0.64], [Math.max(k0, k1), 0.004, c - 0.64], [Math.min(k0, k1), 0.004, c - 0.64]);
    }
    for (const [i, z] of [[2, -1], [4, 1]]) { b.push(s * X, 2.0, z, s > 0 ? 270 : 90); poster(b, 'ad' + i, 0, 0, -0.006, 0.6, 0.38); b.pop(); }
    if (plat) { // what stands between the train and the platform
      const m = (X + XE) / 2, t = XE - X - 0.02, parts: [number, number][] = [[-E, -3.35], [-2.0, 2.0], [3.35, E]]; for (const [k, a, d] of [[1, -3.35, -2.0], [2, 2.0, 3.35]]) if (!(open & k)) parts.push([a, d]); for (const [a, d] of parts) b.occBox(m, W0 / 2, (a + d) / 2, t, W0, d - a, { solid: false }).occBox(m, (W1 + H) / 2, (a + d) / 2, t, H - W1, d - a, { solid: false }).occBox(m, H / 2, (a + d) / 2, t + 0.02, H, d - a, { light: false });
      for (const c of [-2.675, 2.675]) b.occBox(m, 2.12, c, t, 0.36, 1.35, { solid: false }); for (const [a, d, win] of cuts) if (!win && d - a > 0.2) b.occBox(m, (W0 + W1) / 2, (a + d) / 2, t, W1 - W0, d - a, { solid: false });
    }
  }
  if (up) b.push(0, H, 0, 0, 0, 180); const xr = X - 0.57, lx = near ? 0.5 : 0.24;
  for (const s of [-1, 1]) {
    const back = s > 0 ? 'X' : 'x'; for (const [a, d] of [[-T0, -3.43], [-1.92, 1.92], [3.43, T0]]) {
      const m = (a + d) / 2, L = d - a, n = Math.round(L / 0.55); b.mat(M.carWall).box(s * (X - 0.19), 0.17, m, 0.34, 0.34, L - 0.04, { b: 0, skip: 'yY' + back }); b.mat(M.pFabric, seat); for (let i = 0; i < n; i++) { const z = a + ((i + 0.5) * L) / n; b.box(s * (X - 0.22), 0.41, z, 0.43, 0.11, L / n - 0.012, { b: 0.025 }); b.box(s * (X - 0.05), 0.67, z, 0.09, 0.38, L / n - 0.012, { b: 0.025, skip: back }); }
      b.mat(M.pMetal, 0xd9dcda); for (const z of [a, d]) if (Math.abs(z) < 4) { b.cyl([s * (X - 0.45), 0, z], [s * (X - 0.45), H, z], 0.016, 0.016, 8, { cap0: false, cap1: false }); b.cyl([s * (X - 0.45), 0.86, z], [s * X, 0.86, z], 0.012, 0.012, 7, { cap0: false, cap1: false }); }
      if (!up) b.occBox(s * (X - 0.2), 0.44, m, 0.42, 0.88, L, { light: false }); b.occBox(s * (X - 0.21), 0.4, m, 0.38, 0.08, L - 0.02, { solid: false });
    }
    b.mat(M.pMetal, 0xd9dcda).cyl([s * xr, 2.0, -T0], [s * xr, 2.0, T0], 0.014, 0.014, 8, { cap0: false, cap1: false }); for (const z of [-3.9, -1.3, 1.3, 3.9]) b.cyl([s * xr, 2.0, z], [s * xr, H, z], 0.01, 0.01, 6, { cap0: false, cap1: false }); // something to hold on to
    for (let i = 0; i < 14; i++) { const z = -3.9 + i * 0.6; b.mat(M.pFabric, 0x2c2c2a).box(s * xr, 1.93, z, 0.004, 0.15, 0.022, { b: 0, tess: 3 }); b.mat(M.pPlastic, 0xe4e0d2).tube(Array.from({ length: 8 }, (_, k): V3 => { const a = (k / 7) * Math.PI * 2; return [s * xr, 1.8 + Math.cos(a) * 0.058, z + Math.sin(a) * 0.058]; }), 0.007, 3, false); }
  }
  if (on) { const k = hex(TUBE); b.emit(X_EMIT, TUBE, 12, fl); for (const s of [-1, 1]) b.box(s * lx, H - 0.02, 0, 0.1, 0.03, T0 * 2 - 0.5, { b: 0, skip: 'Y', tess: 3 }); for (const s of [-1, 1]) b.lightRect([0, H - 0.05, s * 2.2], [lx + 0.06, 0, 0], [0, 0, 2.0], [k[0] * I, k[1] * I, k[2] * I], fl, 8); }
  else { b.mat(M.pPlastic, 0xc9c9c0); for (const s of [-1, 1]) b.box(s * lx, H - 0.02, 0, 0.1, 0.03, T0 * 2 - 0.5, { b: 0, skip: 'Y', tess: 3 }); } if (up) b.pop();
  for (const s of [-1, 1]) { // and through there into the next one
    const z = s * T0, z1 = s * E, w = G + 0.008, shut = ends & (s < 0 ? 1 : 2); b.mat(M.carWall); for (const q of [-1, 1]) across(b, z, -s, Math.min(q * bw, q * w), Math.max(q * bw, q * w), 0, H); across(b, z, -s, -bw, bw, 2.0, H); b.push(0, 2.14, z, s > 0 ? 0 : 180); poster(b, 'dest' + (on ? 0 : 1), 0, 0, -0.012, 0.64, 0.12, X_ATLASE, 0xffffff, on ? 2.6 : 0.4); b.pop();
    b.mat(M.pPlastic, 0x202223); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) for (const e of [0, 1]) { const a = z + (s * (i + e * 0.5) * 0.25) / 4, d = z + (s * (i + 0.5 + e * 0.5) * 0.25) / 4, A = q * (bw + e * 0.03), B = q * (bw + (1 - e) * 0.03), P: V3[] = [[A, 0, a], [B, 0, d], [B, 2.0, d], [A, 2.0, a]]; if (s * q > 0) b.quad(P[0], P[1], P[2], P[3]); else b.quad(P[1], P[0], P[3], P[2]); } // it folds when it goes round a corner
    b.box(0, 2.15, (z + z1) / 2, bw * 2 + 0.1, 0.3, 0.25, { b: 0, skip: 'xXYzZ' }); b.mat(M.pMetal, 0x8f9698).box(0, 0.006, (z + z1) / 2, bw * 2, 0.012, 0.3, { b: 0.003, skip: 'y' }); for (const q of [-1, 1]) b.occBox(q * (bw + w) / 2, H / 2, (z + z1) / 2, w - bw, H, 0.25); b.occBox(0, 2.15, (z + z1) / 2, bw * 2, 0.3, 0.2, { solid: false });
    if (shut) { const q = z + s * 0.1; b.mat(M.pPaint, leaf); across(b, q, -s, -bw - 0.02, bw + 0.02, 0, 2.0); b.push(0, 0, q, s > 0 ? 0 : 180); b.mat(M.pPlastic, 0x0b0d0e).box(0, 1.35, -0.006, 0.42, 0.6, 0.012, { b: 0.004, skip: 'Z' }); b.mat(M.pMetal, 0xd9dcda).box(0.34, 1.02, -0.03, 0.03, 0.22, 0.03, { b: 0.008 }); b.pop(); b.occBox(0, 1, q, bw * 2, 2, 0.03); }
  }
}
/** this one goes on for ever: it fits into a corridor of 2.24 m by 2.3 */
defProp('traincar', (b, p) => coach(b, p, 1.112, false));
/** two of them at a platform (at +x), wall to wall in a room of 16 cells, three cells deep. open: which of their four doors stand open, one bit each. It has stopped. Seen through the windows on the other side it has not */
defProp('trainset', (b, p) => { const o = num(p, 'open', 15); for (const s of [-1, 1]) { b.push(0, 0, s * 4.8); coach(b, { ...p, open: (s < 0 ? o : o >> 2) & 3, ends: s > 0 ? 2 : 0 }, 1.712, true); b.pop(); } });
/** it knows when the next one leaves. Hangs from the ceiling, can be read from both sides, along x */
defProp('nextboard', (b, p) => {
  const w = num(p, 'w', 1.5), h = w / 3, y = num(p, 'y', 2.7), top = num(p, 'h', 3.9); b.tess = 0.7; b.mat(M.pPlastic, 0x15181a).box(0, y, 0, w + 0.1, h + 0.1, 0.16, { b: 0.012 }); for (const s of [0, 180]) { b.push(0, y, 0, s); poster(b, 'next' + num(p, 'i', 0), 0, 0, -0.083, w, h, X_ATLASE, 0xffffff, 2.4); b.pop(); } b.mat(M.pMetal, 0x8c9294); for (const s of [-1, 1]) b.cyl([s * w * 0.36, y + h / 2, 0], [s * w * 0.36, top, 0], 0.012, 0.012, 7, { cap0: false, cap1: false });
});

/**
 * One carriage of a train, along z; y = 0 is the platform it stands at. It is a corridor with windows. on: the light is on in it, head: at which end it looks where it is going (1, -1, 2 both),
 * c, c2: its two colours, open: which doors stand open, one bit for each of the three on the right and then for those on the left
 */
defProp('carriage', (b, p) => {
  const L = num(p, 'l', 14.1), on = num(p, 'on', 0), c = num(p, 'c', 0x2f5d4c), c2 = num(p, 'c2', 0xd9d4bf), head = num(p, 'head', 1), open = num(p, 'open', 0), dest = num(p, 'dest', on ? 0 : 1), X = 1.33, Y0 = -0.24, Y1 = 1.98, W0 = 0.92, W1 = 1.74, e = L / 2, step = (L - 2) / 2.58, doors = [-step, 0, step], dw = 0.68; b.tess = b.lo ? 2.4 : 1.2;
  // along the side: where it changes from window to post. Behind the doors it is the same with narrower windows
  const cuts: [number, number, boolean, boolean][] = [], wins = (z0: number, z1: number, n: number, door: boolean, m: number): void => { const w = (z1 - z0 - m * (n + 1)) / n; for (let i = 0; i < n; i++) { const a = z0 + m + i * (w + m); cuts.push([a - m, a, false, door], [a, a + w, true, door]); } cuts.push([z1 - m, z1, false, door]); };
  let z = -e; for (const [i, d] of doors.entries()) { wins(z, d - dw, i ? 2 : 1, false, i ? 0.17 : 0.2); wins(d - dw, d + dw, 2, true, 0.11); z = d + dw; } wins(z, e, 1, false, 0.2);
  for (const s of [-1, 1]) {
    for (const [a, d, win, door] of cuts) {
      const gap = door && (open >> (doors.findIndex((q) => Math.abs((a + d) / 2 - q) < dw) + (s > 0 ? 0 : 3))) & 1; if (gap) continue; const x = s * (X + (door ? 0.014 : 0));
      b.mat(M.pPaint, door ? 0xb7bdb9 : c); side(b, x, s, a, d, door ? -0.06 : Y0, W0); if (door) { b.mat(M.pPaint, c); side(b, s * X, s, a, d, Y0, -0.06); } b.mat(M.pPaint, door ? 0xb7bdb9 : c2); side(b, x, s, a, d, W1, Y1); if (!win) side(b, x, s, a, d, W0, W1); b.mat(M.carWall); side(b, s * (X - 0.05), -s, a, d, 0.02, W0); side(b, s * (X - 0.05), -s, a, d, W1, 2.04); if (!win) side(b, s * (X - 0.05), -s, a, d, W0, W1);
    }
    b.mat(M.pPlastic, 0x141617); for (const [i, d] of doors.entries()) { const gap = (open >> (i + (s > 0 ? 0 : 3))) & 1; for (const q of gap ? [-dw, dw] : [-dw, 0, dw]) b.box(s * (X + 0.012), 0.96, d + q, 0.022, 2.04, 0.028, { b: 0, skip: 'yY' + (s > 0 ? 'x' : 'X'), tess: 3 }); }
    for (const [a, d, win] of cuts) if (win) { for (const y of [W0, W1]) b.box(s * (X - 0.02), y, (a + d) / 2, 0.066, 0.024, d - a, { b: 0, skip: 'zZ', tess: 3 }); for (const q of [a, d]) b.box(s * (X - 0.02), (W0 + W1) / 2, q, 0.066, W1 - W0, 0.024, { b: 0, skip: 'yY', tess: 3 }); }
    b.mat(M.pMetal, 0x3a3c3b).box(s * (X - 0.02), Y1 + 0.02, 0, 0.09, 0.05, L, { b: 0, skip: 'zZ' });
    b.occBox(s * (X - 0.025), (Y0 + W0) / 2, 0, 0.03, W0 - Y0, L, { solid: false }).occBox(s * (X - 0.025), (W1 + Y1) / 2, 0, 0.03, Y1 - W1, L, { solid: false }); for (const [a, d, win] of cuts) if (!win && d - a > 0.15) b.occBox(s * (X - 0.025), (W0 + W1) / 2, (a + d) / 2, 0.03, W1 - W0, d - a, { solid: false });
  }
  const roof = (u: number): [number, number] => { const a = (u - 0.5) * Math.PI; return [Math.sin(a) * X, Y1 + 0.04 + Math.cos(a) * 0.44]; }; b.mat(M.pPaint, 0x9c9f98).surf(10, b.lo ? 5 : 9, (u, v) => { const [x, y] = roof(u); return [x, y, e - v * L]; }, { uv: [3.4, L] });
  b.mat(M.carCeil).quad([-X + 0.05, 2.04, -e + 0.05], [X - 0.05, 2.04, -e + 0.05], [X - 0.05, 2.04, e - 0.05], [-X + 0.05, 2.04, e - 0.05]); b.mat(M.carFloor).tri().quad([-X + 0.05, 0.02, e - 0.05], [X - 0.05, 0.02, e - 0.05], [X - 0.05, 0.02, -e + 0.05], [-X + 0.05, 0.02, -e + 0.05]);
  b.occBox(0, 2.24, 0, X * 2 - 0.1, 0.16, L, { solid: false }).occBox(0, -0.1, 0, X * 2 - 0.1, 0.16, L, { solid: false });
  for (const s of [-1, 1]) { // the ends. Somebody could sit behind this
    const z = s * e, eye = head === s || head === 2; b.mat(M.pPaint, c); across(b, z, s, -X, X, Y0, W0); b.mat(M.pPaint, c2); across(b, z, s, -X, X, W0, Y1); const k = b.verts; b.v(0, Y1, z, 0, 0, s, 0, 0); for (let i = 0; i <= 10; i++) { const [x, y] = roof(i / 10); b.v(x, y, z, 0, 0, s, x, y); } for (let i = 0; i < 10; i++) if (s > 0) b.t(k, k + 2 + i, k + 1 + i); else b.t(k, k + 1 + i, k + 2 + i);
    b.push(0, 0, z, s > 0 ? 180 : 0); b.mat(M.pPlastic, 0x0d1012); for (const q of [-0.86, 0.86]) b.box(q, 1.36, -0.008, 0.66, 0.78, 0.016, { b: 0.004, skip: 'Z' }); b.box(0, 1.36, -0.008, 0.5, 0.78, 0.016, { b: 0.004, skip: 'Z' }); b.mat(M.pPlastic, 0x141617); for (const q of [-0.34, 0.34]) b.box(q, 0.86, -0.006, 0.02, 2.0, 0.012, { b: 0, skip: 'ZyY' }); if (eye) { poster(b, 'dest' + dest, 0, 1.93, -0.02, 0.9, 0.169, X_ATLASE, 0xffffff, on ? 2.4 : 0.5); }
    b.mat(M.pMetal, 0xc9ced0); for (const q of [-0.92, 0.92]) b.push(q, 0.42, 0, 0, -90).cyl([0, 0, 0], [0, 0.035, 0], 0.13, 0.12, 18).pop(); if (on && eye) b.emit(X_EMIT, 0xfff1d2, 14); else b.mat(M.pPlastic, eye ? 0xd8d6c8 : 0x5a1410); for (const q of [-0.92, 0.92]) b.push(q, 0.42, -0.036, 0, -90).cyl([0, 0, 0], [0, 0.006, 0], 0.1, 0.09, 16, { cap0: false }).pop(); if (on && eye) b.lightRect([0, 0.42, -0.06], [-0.9, 0, 0], [0, 0.08, 0], [46, 42, 33], 0, 13);
    b.mat(M.pMetal, 0x2b2d2e).box(0, -0.42, -0.105, 0.3, 0.2, 0.23, { b: 0.01 }); /* the next one is 30 cm away, or it is a wall */ b.pop(); b.occBox(0, 0.98, z - s * 0.025, X * 2, 2.44, 0.03, { solid: false });
  }
  // what is inside: a bench on each side between the doors, and something to hold on to
  const seat = num(p, 'c3', 0x8a4a2c), runs: [number, number][] = [[-e + 0.1, -step - dw - 0.08], [-step + dw + 0.08, -dw - 0.08], [dw + 0.08, step - dw - 0.08], [step + dw + 0.08, e - 0.1]], up = num(p, 'up', 0); if (up) b.push(0, 2.06, 0, 0, 0, 180);
  for (const s of [-1, 1]) for (const [a, d] of runs) { b.mat(M.pFabric, seat).box(s * (X - 0.3), 0.41, (a + d) / 2, 0.46, 0.1, d - a, { b: 0.02 }); b.box(s * (X - 0.1), 0.68, (a + d) / 2, 0.08, 0.42, d - a, { b: 0.02, skip: s > 0 ? 'X' : 'x' }); b.mat(M.carWall).box(s * (X - 0.27), 0.18, (a + d) / 2, 0.38, 0.36, d - a - 0.06, { b: 0, skip: 'yY' + (s > 0 ? 'X' : 'x') }); b.occBox(s * (X - 0.29), 0.4, (a + d) / 2, 0.4, 0.06, d - a, { solid: false }); }
  b.mat(M.pMetal, 0xd9dcda); for (const d of doors) for (const q of b.lo ? [0] : [-dw - 0.05, dw + 0.05]) for (const s of [-1, 1]) b.cyl([s * (X - 0.55), 0.02, d + q], [s * (X - 0.55), 2.04, d + q], 0.016, 0.016, 7, { cap0: false, cap1: false }); if (up) b.pop();
  if (on) { b.emit(X_EMIT, TUBE, 11); for (const s of [-1, 1]) b.box(s * 0.5, 2.03, 0, 0.13, 0.02, L - 0.7, { b: 0, skip: 'Y', tess: 4 }); const k = hex(TUBE), I = num(p, 'i', 9); for (const q of [-1, 1]) b.lightRect([0, 2.0, (q * L) / 4], [0.56, 0, 0], [0, 0, L / 4 - 0.4], [k[0] * I, k[1] * I, k[2] * I], 0, 8); }
  else { b.mat(M.pPlastic, 0xc9c9c0); for (const s of [-1, 1]) b.box(s * 0.5, 2.03, 0, 0.13, 0.02, L - 0.7, { b: 0, skip: 'Y', tess: 4 }); }
  // what it stands on
  b.mat(M.pMetal, 0x2a2b2b).box(0, Y0 - 0.13, 0, 2.2, 0.26, L - 0.5, { b: 0, skip: 'Y' }); for (const q of [-1, 1]) { const z = q * (e - 2.3); b.mat(M.pMetal, 0x353230).box(0, -0.6, z, 2.05, 0.2, 2.5, { b: 0.01 }); b.mat(M.pMetal, 0x57504a); for (const s of [-1, 1]) for (const d of [-0.85, 0.85]) b.cyl([s * 0.68, -0.54, z + d], [s * 0.82, -0.54, z + d], 0.42, 0.42, 18); } b.mat(M.pMetal, 0x2f3030); for (const q of [-1.5, 0.3, 1.9]) b.box(0, -0.64, q, 1.9, 0.4, 1.3, { b: 0.01 });
  b.occBox(0, -0.42, 0, 2.1, 0.5, L - 0.8, { solid: false }); if (!open) b.occBox(0, 0.6, 0, X * 2 + 0.04, 3.5, L, { light: false });
});
