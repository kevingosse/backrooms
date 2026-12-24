/** Things from cinemas. All of them are there because of one wall, and that wall does not need any of them. */
import { FILM, MB } from '../build/mb.ts';
import { V3, hex } from '../core/math.ts';
import { M, X_ATLAS, X_ATLASE, X_BULB, X_EMIT, X_FILM, X_LIVE } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { PropParams, defProp, num, poster } from './registry.ts';

const BRASS = 0xb08a4a, BLACK = 0x101013, VELVET = 0x8a1d24, STEEL = 0xb4b8ba;

/** bulbs from a to c, seen from -z. They go on and off one after the other; ph is where in that order the row begins, and what comes back is where it ends */
function bulbs(b: MB, a: V3, c: V3, ph: number, gap = 0.115, r = 0.021, I = 9): number {
  const l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.max(1, Math.round(l / gap)), k = b.lo ? 4 : 7; b.emit(X_BULB, 0xffd79a, I);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t, z = a[2] + (c[2] - a[2]) * t, u = ((ph + i / 6) % 1 + 1) % 1, o = b.v(x, y, z - r * 0.8, 0, 0, -1, u, 0);
    for (let j = 0; j < k; j++) { const w = (j / k) * Math.PI * 2; b.v(x - Math.cos(w) * r, y + Math.sin(w) * r, z, 0, 0, -1, u, 0); } for (let j = 0; j < k; j++) b.t(o, o + 1 + j, o + 1 + ((j + 1) % k));
  }
  return ph + n / 6;
}
/** the same all the way round something w wide and h high */
function ring(b: MB, x: number, y: number, z: number, w: number, h: number, gap = 0.115): void { const X = w / 2, Y = h / 2; let p = bulbs(b, [x + X, y + Y, z], [x - X, y + Y, z], 0, gap); p = bulbs(b, [x - X, y + Y, z], [x - X, y - Y, z], p, gap); p = bulbs(b, [x - X, y - Y, z], [x + X, y - Y, z], p, gap); bulbs(b, [x + X, y - Y, z], [x + X, y + Y, z], p, gap); }

/** how large the picture is, how far above the floor it begins, and how far in front of the wall it is */
export function picture(p: PropParams): { y: number; w: number; h: number; z: number } { const y = num(p, 'y', 0.8), H = num(p, 'h', 0), w = H ? Math.min(num(p, 'w', 12), (H - y - 0.3) * 2.2) : num(p, 'w', 12); return { y, w, h: w / 2.2, z: num(p, 'stand', 0) ? -0.02 : -0.075 }; }
/**
 * The wall that has something on it. w: how wide, y: how far above the floor it begins, i: how bright. stand: on legs, and whoever
 * goes behind it sees the same, the wrong way round. live: what is on is not the film, but the room it is in. bd, bh: how far in front of it the
 * projector is, and how high. That is part of the screen and not of the projector, because it is what one can see on it, see game/shade.ts
 */
defProp('filmscreen', (b, p) => {
  const { y, w, h, z } = picture(p), I = num(p, 'i', 3), stand = num(p, 'stand', 0), live = num(p, 'live', 0), W = w / 2, f = Math.min(0.3, w * 0.03); b.tess = 1.2;
  if (live) b.emit(X_LIVE, 0xffffff, I); else b.emit(X_FILM, 0xffffff, I); b.quad([W, y, z], [-W, y, z], [-W, y + h, z], [W, y + h, z], live ? [0, 0, 1, 1] : [0, 0, 2.2, 1], 99);
  b.mat(M.pFabric, BLACK); for (const s of [-1, 1]) b.box(s * (W + f / 2), y + h / 2, z + 0.02, f, h + f * 2, 0.06, { b: 0.004, skip: stand ? '' : 'Z' }).box(0, y + h / 2 + s * (h / 2 + f / 2), z + 0.02, w, f, 0.06, { b: 0.004, skip: stand ? 'xX' : 'xXZ' });
  if (stand) {
    b.emit(X_FILM, 0xffffff, I * 0.3).quad([-W, y, z + 0.03], [W, y, z + 0.03], [W, y + h, z + 0.03], [-W, y + h, z + 0.03], [2.2, 0, 0, 1], 99); // from behind
    b.mat(M.pMetal, 0x2c2e31); for (const s of [-1, 1]) { const x = s * (W - 0.4); b.cyl([x, 0, 0.06], [x, y + h, 0.06], 0.03, 0.03, 8).cyl([x, 0.04, 0.95], [x, y + h * 0.7, 0.08], 0.022, 0.022, 8).box(x, 0.02, 0.5, 0.08, 0.04, 1.1, { b: 0.004, skip: 'y' }); } b.cyl([-W, y - f, 0.06], [W, y - f, 0.06], 0.025, 0.025, 8).cyl([-W, y + h * 0.5, 0.06], [W, y + h * 0.5, 0.06], 0.018, 0.018, 6);
    b.occBox(0, y + h / 2, 0, w, h + f, 0.05, { solid: false }).occBox(0, (y + h) / 2, 0.05, w + f * 2, y + h, 0.2, { light: false }); for (const s of [-1, 1]) b.occBox(s * (W - 0.4), 0.8, 0.55, 0.1, 1.6, 0.9, { light: false });
  }
  const n = Math.max(1, Math.round(w / 5)), R = Math.min(34, 6 + w * 2), how = live ? 0 : FILM; const L = live ? I * 0.5 : I * 1.8; /* more than one would think from looking at it */ for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w; b.lightRect([x, y + h / 2, z - 0.06], [-W / n, 0, 0], [0, h / 2, 0], [L, L, L * (live ? 0.9 : 1)], how, R); } if (stand) b.lightRect([0, y + h / 2, 0.1], [W, 0, 0], [0, h / 2, 0], [L * 0.3, L * 0.3, L * 0.3], FILM, R * 0.6);
});

/** n seats in a row, 60 cm each. They look towards -z from the back of a cell, and fold up when nobody is in them. down: somebody is in this one, or was. miss: it has been taken out */
defProp('cineseats', (b, p) => {
  const n = num(p, 'n', 8), c = num(p, 'c', VELVET), down = num(p, 'down', -1), /* or all of them */ all = num(p, 'all', 0), miss = num(p, 'miss', -1), L = n * 0.6, bev = b.lo ? 0 : 0.028; b.tess = b.lo ? 0.7 : 0.35;
  for (let i = 0; i < n; i++) {
    if (i === miss) continue; const x = (i - (n - 1) / 2) * 0.6; b.push(x, 0.4, 0.42, 0, 9); b.mat(M.pFabric, c).box(0, 0.31, -0.005, 0.51, 0.62, 0.09, { b: bev, skip: b.lo ? 'yZ' : 'Z' }); b.box(0, 0.29, 0.052, 0.53, 0.62, 0.024, { b: 0, skip: 'z' }).pop();
    if (i === down || all) b.push(x, 0.43, 0.36, 0, 4).mat(M.pFabric, c).box(0, 0, -0.22, 0.49, 0.1, 0.44, { b: bev }).pop(); else { const from = b.verts; b.push(x, 0.41, 0.345, 0, 8).mat(M.pFabric, c).box(0, 0.2, 0, 0.49, 0.42, 0.085, { b: bev }).pop(); b.loose(from, i); } // somebody may sit down on it, see game/seats.ts
  }
  b.mat(M.pMetal, 0x26262a); for (let i = 0; i <= n; i++) b.box((i - n / 2) * 0.6, 0.31, 0.36, 0.035, 0.6, 0.27, { b: 0, skip: 'y' }); b.mat(M.pWood, 0x3a241a); for (let i = 0; i <= n; i++) b.box((i - n / 2) * 0.6, 0.625, 0.31, 0.052, 0.03, 0.34, { b: b.lo ? 0 : 0.006, skip: 'y' });
  b.occBox(0, 0.7, 0.47, L, 0.6, 0.05, { solid: false }).occBox(0, 0.61, 0.345, L, 0.4, 0.05, { solid: false }).occBox(0, 0.5, 0.435, L, 1, 0.29, { light: false });
});

/**
 * The one from the posters. He has a suit and a tie, and they have told him that a face goes in front as well.
 * sit: in one of the seats of a row. you: he is only there in the picture, 1 where whoever looks at it is, 2 where they were a while ago, 3 behind them
 */
defProp('somebody', (b, p) => {
  const sit = num(p, 'sit', 0), c = num(p, 'c', 0x20222b), skin = num(p, 'skin', 0xc79f78), Y = sit ? 0.46 : 0.86, Z = sit ? 0.2 : 0, H = 0.62, lean = sit ? 0.1 : 0; b.tess = 0.4; const [n, m] = b.lo ? [8, 4] : [18, 9];
  const prof: [number, number, number][] = [[0, 0.168, 0.118], [0.25, 0.158, 0.108], [0.55, 0.192, 0.122], [0.8, 0.222, 0.112], [0.92, 0.17, 0.088], [1, 0.062, 0.062]], T = (a: number, v: number, k = 1): V3 => { let i = 0; while (i < prof.length - 2 && v > prof[i + 1][0]) i++; const [v0, x0, z0] = prof[i], [v1, x1, z1] = prof[i + 1], t = Math.max(0, Math.min(1, (v - v0) / (v1 - v0))), f = t * t * (3 - 2 * t); return [Math.cos(a) * (x0 + (x1 - x0) * f) * k, Y + v * H, Z + v * lean + Math.sin(a) * (z0 + (z1 - z0) * f) * k]; };
  b.mat(M.pFabric, c).surf(n, m, (u, v) => T(-u * Math.PI * 2, v), { uv: [1.2, 0.6] });
  if (sit) for (const s of [-1, 1]) { b.tube([[s * 0.09, Y + 0.09, Z + 0.02], [s * 0.1, Y + 0.09, Z - 0.42]], 0.078, 10).tube([[s * 0.1, Y + 0.12, Z - 0.42], [s * 0.105, 0.05, Z - 0.44]], 0.058, 10); } else { for (const s of [-1, 1]) b.cyl([s * 0.084, 0.9, 0], [s * 0.1, 0.04, 0], 0.083, 0.062, 12); b.surf(n, 2, (u, v) => { const a = -u * Math.PI * 2; return [Math.cos(a) * (0.186 - 0.018 * v), 0.77 + 0.1 * v, Math.sin(a) * (0.133 - 0.014 * v)]; }, { uv: [1.2, 0.2] }); }
  const pane = num(p, 'pane', 0), arm = (s: number): V3[] => (pane ? [[s * 0.188, Y + 0.49, 0], [s * 0.285, Y + 0.33, -0.12], [s * 0.215, Y + 0.6, -0.262]] : sit ? [[s * 0.186, Y + 0.49, Z + 0.08], [s * 0.262, Y + 0.28, Z + 0.02], [s * 0.27, Y + 0.21, Z - 0.06], [s * 0.26, Y + 0.2, Z - 0.24]] : [[s * 0.188, Y + 0.49, 0], [s * 0.236, Y + 0.28, 0.012], [s * 0.245, Y - 0.02, -0.012]]); for (const s of [-1, 1]) { b.tube(arm(s), (t) => 0.056 - t * 0.014, 9); const a = arm(s)[0]; b.sphere(a[0], a[1] - 0.006, a[2], 0.06, 0.056, 0.062, 10); }
  b.mat(M.pPlastic, skin); for (const s of [-1, 1]) { const l = arm(s), e = l[l.length - 1]; if (pane) { b.sphere(e[0], e[1] + 0.05, e[2] - 0.016, 0.044, 0.05, 0.013, 12); for (let i = 0; i < 4; i++) b.tube([[e[0] + (i - 1.5) * 0.021, e[1] + 0.08, e[2] - 0.018], [e[0] + (i - 1.5) * 0.031, e[1] + 0.158 - Math.abs(i - 1.6) * 0.011, e[2] - 0.02]], 0.0095, 7); b.tube([[e[0] - s * 0.03, e[1] + 0.03, e[2] - 0.016], [e[0] - s * 0.07, e[1] + 0.075, e[2] - 0.019]], 0.0105, 7); } else b.sphere(e[0], e[1] - (sit ? 0 : 0.06), e[2] - (sit ? 0.06 : 0), 0.026, sit ? 0.026 : 0.062, sit ? 0.062 : 0.036, 10); } const hy = Y + H + 0.165, hz = Z + lean; b.cyl([0, Y + H - 0.03, hz], [0, hy - 0.06, hz - 0.005], 0.05, 0.045, 12); b.sphere(0, hy, hz - 0.012, 0.082, 0.122, 0.1, b.lo ? 12 : 22);
  b.mat(M.pPlastic, 0x141414); if (sit) for (const s of [-1, 1]) b.sphere(s * 0.105, 0.045, Z - 0.5, 0.045, 0.045, 0.12, 10); else for (const s of [-1, 1]) b.sphere(s * 0.1, 0.04, -0.05, 0.048, 0.042, 0.13, 10);
  const F = -Math.PI / 2, strip = (w: (v: number) => number, v0: number, v1: number, k: number): void => { b.surf(4, 12, (u, v) => { const q = v0 + (v1 - v0) * v; return T(F + (0.5 - u) * 2 * w(q), q, k); }, { uv: [0.2, 0.3] }); }; b.mat(M.pFabric, 0xe6e2d6); strip((v) => Math.max(0.01, (v - 0.48) * 1.25), 0.48, 0.93, 1.05); b.mat(M.pFabric, 0x8c1b1f); strip((v) => (v > 0.88 ? 0.2 : 0.09 + (0.88 - v) * 0.14), 0.44, 0.92, 1.09);
  if (num(p, 'lie', 0)) return; if (sit) b.occBox(0, Y + 0.35, Z + 0.05, 0.4, 0.75, 0.24, { solid: false }); else b.occCyl(0, 0, 0, 1.75, 0.17);
});

/** so that nobody falls over the steps */
defProp('aislelight', (b, p) => { const I = num(p, 'i', 110), k = hex(LIGHT_COLORS[num(p, 'c', 4)]); b.mat(M.pMetal, 0x26262a).box(0, 0.17, 0, 0.05, 0.07, 0.13, { b: 0.006 }); b.emit(X_EMIT, LIGHT_COLORS[num(p, 'c', 4)], 5).box(0, 0.133, 0, 0.036, 0.006, 0.1, { b: 0 }); b.lightRect([0, 0.125, 0], [0.018, 0, 0], [0, 0, 0.05], [k[0] * I, k[1] * I, k[2] * I], 0, 2.6); });

/** a lamp on a wall that does not want to be noticed. It lights nothing but the cloth above and below it */
defProp('sconce', (b, p) => {
  const c = LIGHT_COLORS[num(p, 'c', 3)], k = hex(c), I = num(p, 'i', 46), on = num(p, 'on', 1), sz = num(p, 's', 1), h = 0.34 * sz, r = 0.11 * sz; b.tess = 0.15; b.mat(M.pMetal, BRASS);
  b.surf(14, 6, (u, v) => { const a = Math.PI + u * Math.PI, q = r * (0.72 + 0.28 * Math.abs(v * 2 - 1) ** 1.6) * (1 + 0.05 * Math.abs(Math.sin(u * Math.PI * 7))); return [Math.cos(a) * q, (v - 0.5) * h, Math.sin(a) * q * 0.9]; }, { two: true }); b.box(0, 0, -0.012, 0.09 * sz, h * 0.7, 0.024, { b: 0.004, skip: 'Z' });
  if (on) { b.emit(X_EMIT, c, 9); for (const s of [-1, 1]) b.cyl([0, s * h * 0.34, -r * 0.42], [0, s * h * 0.36, -r * 0.42], r * 0.5, r * 0.5, 12); b.lightRect([0, h * 0.52, -r * 0.5], [0, 0, 0.05 * sz], [0.07 * sz, 0, 0], [k[0] * I, k[1] * I, k[2] * I], 0, 6); b.lightRect([0, -h * 0.52, -r * 0.5], [0.07 * sz, 0, 0], [0, 0, 0.05 * sz], [k[0] * I, k[1] * I, k[2] * I], 0, 6); }
});

/** a poster behind glass with a light in it. i: which, -1 for an empty one */
function bill(b: MB, i: number, w: number, on: number): void {
  const h = w * 1.5, f = 0.075, W = w / 2 + f / 2, H = h / 2 + f / 2; b.tess = 0.6; b.mat(M.pMetal, BRASS); for (const s of [-1, 1]) b.box(0, s * H, -0.035, w + f * 2, f, 0.07, { b: 0.012, skip: 'Z' }).box(s * W, 0, -0.035, f, h, 0.07, { b: 0.012, skip: 'ZyY' });
  if (i < 0) { if (on) b.emit(X_EMIT, 0xfff0d0, 1.5); else b.mat(M.pPlastic, 0x8f8a7c); b.quad([w / 2, -h / 2, -0.016], [-w / 2, -h / 2, -0.016], [-w / 2, h / 2, -0.016], [w / 2, h / 2, -0.016]); } else if (on) poster(b, 'bill' + i, 0, 0, -0.016, w, h, X_ATLASE, 0xfff2dc, 1.7); else poster(b, 'bill' + i, 0, 0, -0.016, w, h);
  if (on) b.lightRect([0, 0, -0.09], [-w / 2.3, 0, 0], [0, h / 2.3, 0], i < 0 ? [1.4, 1.25, 1] : [0.75, 0.66, 0.5], 0, 5);
}
/** what is on, or was, or will be */
defProp('billcase', (b, p) => bill(b, num(p, 'i', 0), num(p, 'w', 0.84), num(p, 'on', 1)));
/** the same where there is no wall: a post up to the ceiling (h), and the same film on all four sides of it. i: which, j: what it says on the side to the back */
defProp('billpost', (b, p) => {
  const h = num(p, 'h', 3.3), w = 1.04, i = num(p, 'i', 0), j = num(p, 'j', i), on = num(p, 'on', 1); b.tess = 0.8; b.mat(M.pPaint, num(p, 'c', 0x5e1a1c)).box(0, h / 2, 0, w, h, w, { b: 0.012, skip: 'yY' }); b.mat(M.pMetal, BRASS).box(0, 0.09, 0, w + 0.03, 0.18, w + 0.03, { b: 0.006, skip: 'y' }).box(0, h - 0.05, 0, w + 0.03, 0.1, w + 0.03, { b: 0.006, skip: 'Y' }); for (const s of [0, 1, 2, 3]) { b.push(0, 0, 0, s * 90); b.push(0, 1.52, -w / 2); bill(b, s === 2 ? j : i, 0.8, on); b.pop(); b.pop(); } b.occBox(0, h / 2, 0, w, h, w, { solid: false }).occBox(0, Math.min(h, 3) / 2, 0, w + 0.1, Math.min(h, 3), w + 0.1, { light: false });
});

/** somebody made of cardboard. i: 0 the hero of something, 1 anybody who wants to be in it */
defProp('standee', (b, p) => {
  const i = num(p, 'i', 0), h = 1.92, w = h / 2; b.tess = 0.5; poster(b, 'standee' + i, 0, h / 2 + 0.01, -0.008, w, h); b.push(0, 0, 0, 180); poster(b, 'standee' + i, 0, h / 2 + 0.01, -0.008, w, h, X_ATLAS, 0x8a6a48).pop();
  b.mat(M.pFabric, 0x9a7a54); b.push(0, 0.42, 0.17, 0, -19).box(0, 0, 0, 0.16, 0.86, 0.008, { b: 0, skip: 'yY' }).pop(); b.occBox(0, 0.85, 0, 0.66, 1.7, 0.02, { solid: false }).occBox(0, 0.95, 0.04, 0.66, 1.9, 0.16, { light: false });
});

/** a heap of something yellow in a glass box, and it is kept warm */
function popper(b: MB, x: number, y: number, z: number): void {
  b.push(x, y, z); b.mat(M.pPaint, 0xa3211c).box(0, 0.075, 0, 0.62, 0.15, 0.48, { b: 0.012, skip: 'y' }).box(0, 0.76, 0, 0.66, 0.12, 0.52, { b: 0.016 }); b.mat(M.pMetal, BRASS); for (const s of [-1, 1]) for (const q of [-1, 1]) b.box(s * 0.295, 0.425, q * 0.225, 0.022, 0.55, 0.022, { b: 0, skip: 'yY' });
  b.mat(M.pFur, 0xf2d27a).surf(14, 10, (u, v) => { const X = u - 0.5, Z = v - 0.5; return [X * 0.54, 0.15 + 0.17 * Math.max(0, 1 - 2.6 * (X * X + 0.9 * Z * Z)) + 0.016 * Math.sin(u * 61) * Math.sin(v * 53 + u * 9), Z * 0.4]; }, { uv: [0.54, 0.4], flip: true }); b.mat(M.pMetal, STEEL).cyl([0.1, 0.52, 0], [0.1, 0.63, 0], 0.09, 0.105, 16); b.cyl([0.1, 0.63, 0], [0.1, 0.7, 0], 0.012, 0.012, 6);
  b.emit(X_EMIT, 0xffd79a, 11).box(-0.12, 0.692, 0, 0.2, 0.012, 0.3, { b: 0 }); b.lightRect([-0.12, 0.68, 0], [0.1, 0, 0], [0, 0, 0.15], [22, 16.5, 9], 0, 3.2); poster(b, 'arcm2', 0, 0.76, -0.262, 0.34, 0.097, X_ATLASE, 0xffffff, 1.2); b.pop();
}
/** where there is something to eat. Somebody stands behind it, usually. l: how long, pop: with a machine on it, 2 for the other end */
defProp('candybar', (b, p) => {
  const l = num(p, 'l', 3.6), pop = num(p, 'pop', 1), c = num(p, 'c', 0x7a1f20), d = 0.68, z = -d / 2, x0 = -l / 2; b.tess = 0.5; const gl = Math.min(1.9, l * 0.55), gx = pop === 2 ? l / 2 - gl / 2 - 0.08 : x0 + gl / 2 + 0.08, r = b.lo ? 0 : 0.004;
  b.mat(M.pPlastic, 0x141214).box(0, 0.05, z + 0.03, l - 0.04, 0.1, d - 0.1, { b: 0, skip: 'yY' }); b.mat(M.pPaint, c).box(0, 0.54, z + 0.06, l, 0.88, d - 0.14, { b: 0.006 }); b.mat(M.pMetal, BRASS); for (const y of [0.14, 0.3, 0.955]) b.box(0, y, -d + 0.012, l, 0.018, 0.02, { b: r, skip: 'Z' });
  b.mat(M.pPlastic, 0x1b1a1f).box(0, 1.0, z, l + 0.05, 0.045, d + 0.05, { b: 0.012 });
  b.emit(X_EMIT, 0xffe2b0, 2.6).quad([gx + gl / 2, 0.36, -d + 0.028], [gx - gl / 2, 0.36, -d + 0.028], [gx - gl / 2, 0.93, -d + 0.028], [gx + gl / 2, 0.93, -d + 0.028]); b.mat(M.pMetal, BRASS); for (const s of [-1, 1]) b.box(gx + (s * gl) / 2, 0.645, -d - 0.02, 0.03, 0.6, 0.09, { b: r });
  const S = [0xc8332c, 0xe0b23a, 0x3f7fb0, 0x5a9a4a, 0xe8e2d2, 0x8a4a9a, 0xd8742a]; for (const [k, y] of [0.37, 0.56, 0.75].entries()) { b.mat(M.pPlastic, 0xe6ecec).box(gx, y - 0.006, -d - 0.02, gl, 0.01, 0.08, { b: 0 }); const n = Math.floor(gl / 0.145); for (let i = 0; i < n; i++) { const q = (i * 5 + k * 3 + (i >> 2)) % 8; if (q === 7) continue; b.mat(M.pPlastic, S[q]).box(gx + (i + 0.5 - n / 2) * (gl / n), y + 0.055 + (q & 1) * 0.012, -d - 0.018, 0.1, 0.11 + (q & 1) * 0.024, 0.05, { b: 0, skip: 'yZ' }); } } // seven kinds. They are all the same one
  if (pop) popper(b, pop === 2 ? x0 + 0.5 : l / 2 - 0.5, 1.022, z + 0.02); for (const [i, h] of [0.3, 0.22, 0.34].entries()) b.mat(M.pPlastic, 0xe9e4d6).cyl([gx - 0.3 + i * 0.12, 1.022, z + 0.12], [gx - 0.3 + i * 0.12, 1.022 + h, z + 0.12], 0.034, 0.046, 12);
  b.lightRect([gx, 0.65, -d - 0.08], [-gl / 2, 0, 0], [0, 0.26, 0], [1.6, 1.36, 0.95], 0, 4.5); b.occBox(0, 0.52, z, l, 1, d - 0.06).occBox(pop === 2 ? x0 + 0.5 : l / 2 - 0.5, 1.4, z + 0.02, pop ? 0.6 : 0.01, pop ? 0.7 : 0.01, 0.46, { light: false });
});
/** what there is, and what it costs. It hangs above; h: how high the ceiling is, seen from where p.y is measured */
defProp('cmenu', (b, p) => { const w = num(p, 'w', 1.9), h = (w * 208) / 480, top = num(p, 'h', 0), y = top ? Math.min(top - 0.1 - h / 2, 2.2 + h / 2) : 0; b.tess = 0.6; b.mat(M.pMetal, 0x1b1b20).box(0, y, 0, w + 0.06, h + 0.06, 0.12, { b: 0.008 }); if (top) for (const s of [-1, 1]) b.cyl([s * w * 0.38, y + h / 2, 0], [s * w * 0.38, top, 0], 0.009, 0.009, 6); for (const s of top ? [0, 180] : [0]) { b.push(0, y, 0, s); poster(b, 'cmenu', 0, 0, -0.063, w, h, X_ATLASE, 0xffffff, 2.1); b.pop(); b.lightRect([0, y, s ? 0.12 : -0.12], [s ? w / 2.2 : -w / 2.2, 0, 0], [0, h / 2.2, 0], [0.42, 0.36, 0.24], 0, 4.5); } });

/** says what is on, in letters somebody has put up by hand, with lamps running round it. i: which. h: it hangs from a ceiling that high, and can be read from both sides */
defProp('marquee', (b, p) => {
  const w = num(p, 'w', 3), i = num(p, 'i', 0), h = w * 0.15, top = num(p, 'h', 0), e = 0.13, y = top ? Math.min(top - 0.16 - h / 2 - e, 2.5 + h / 2 + e) : 0, d = top ? 0.24 : 0.2; b.tess = 0.8; b.mat(M.pPaint, 0x7d1a1c).box(0, y, top ? 0 : -d / 2, w + e * 2, h + e * 2, d, { b: 0.016, skip: top ? '' : 'Z' }); if (top) { b.mat(M.pMetal, 0x1b1b20); for (const s of [-1, 1]) b.cyl([s * w * 0.36, y + h / 2 + e, 0], [s * w * 0.36, top, 0], 0.014, 0.014, 6); }
  for (const s of top ? [0, 180] : [0]) { const z = top ? -d / 2 : -d; b.push(0, y, 0, s); poster(b, 'marq' + i, 0, 0, z - 0.004, w, h, X_ATLASE, 0xfff6e2, 2.5); ring(b, 0, 0, z - 0.003, w + e, h + e, w > 2.4 ? 0.14 : 0.115); b.lightRect([0, 0, z - 0.09], [-w / 2, 0, 0], [0, h / 2, 0], [2.4, 2.1, 1.55], 0, 7); b.pop(); }
});

/** a game. i: which one, c: its sides */
function cabinet(b: MB, i: number, on: number, c: number): void {
  const w = 0.68, r = b.lo ? 0 : 0.008; b.tess = 0.5; b.mat(M.pPaint, 0x15151a).box(0, 0.4, -0.36, w - 0.06, 0.8, 0.68, { b: 0, skip: 'y' }).box(0, 1.2, -0.17, w - 0.06, 0.8, 0.3, { b: 0, skip: 'yY' }).box(0, 1.68, -0.29, w - 0.06, 0.2, 0.52, { b: r });
  const P: [number, number][] = [[0, 0.04], [-0.74, 0.04], [-0.74, 0.82], [-0.84, 0.9], [-0.84, 0.98], [-0.46, 1.08], [-0.36, 1.5], [-0.6, 1.58], [-0.6, 1.79], [0, 1.79]]; // its outline, seen from the side: z, y
  for (const s of [-1, 1]) { b.mat(M.pPaint, c); const x = (s * w) / 2, T: [number, number, number][] = [[0, 1, 2], [0, 2, 5], [2, 3, 5], [3, 4, 5], [0, 5, 6], [0, 6, 9], [6, 7, 9], [7, 8, 9]]; const o = b.verts; for (const [z, y] of P) b.v(x, y, z, s, 0, 0, z, y); for (const [a, d, e] of T) if (s > 0) b.t(o + a, o + e, o + d); else b.t(o + a, o + d, o + e); const q = b.verts; for (const [z, y] of P) b.v(x - s * 0.022, y, z, -s, 0, 0, z, y); for (const [a, d, e] of T) if (s < 0) b.t(q + a, q + e, q + d); else b.t(q + a, q + d, q + e); b.mat(M.pMetal, STEEL); for (let k = 1; k < P.length; k++) { const [z0, y0] = P[k - 1], [z1, y1] = P[k], l = Math.hypot(z1 - z0, y1 - y0), nz = (y1 - y0) / l, ny = -(z1 - z0) / l, a = b.v(x + 0.002 * s, y0, z0, 0, ny, nz, 0, 0); b.v(x - 0.024 * s, y0, z0, 0, ny, nz, 0.03, 0); b.v(x - 0.024 * s, y1, z1, 0, ny, nz, 0.03, l); b.v(x + 0.002 * s, y1, z1, 0, ny, nz, 0, l); if (s > 0) { b.t(a, a + 1, a + 2); b.t(a, a + 2, a + 3); } else { b.t(a, a + 2, a + 1); b.t(a, a + 3, a + 2); } } }
  const v = w / 2 - 0.03; b.mat(M.pPlastic, 0x1b1b22).quad([v, 0.9, -0.84], [-v, 0.9, -0.84], [-v, 1.0, -0.46], [v, 1.0, -0.46]); b.mat(M.pPlastic, 0x0c0c10).quad([v, 1.0, -0.44], [-v, 1.0, -0.44], [-v, 1.5, -0.335], [v, 1.5, -0.335]).quad([v, 1.5, -0.335], [-v, 1.5, -0.335], [-v, 1.58, -0.6], [v, 1.58, -0.6]);
  b.push(0, 1.25, -0.402, 0, 11.9); if (on) poster(b, 'arc' + i, 0, 0, 0, 0.44, 0.47, X_ATLASE, 0xffffff, 2.6); else b.mat(M.pPlastic, 0x07080a).quad([0.22, -0.235, 0], [-0.22, -0.235, 0], [-0.22, 0.235, 0], [0.22, 0.235, 0]); b.pop(); if (on) poster(b, 'arcm' + i, 0, 1.685, -0.606, w - 0.07, 0.175, X_ATLASE, 0xffffff, 3); else poster(b, 'arcm' + i, 0, 1.685, -0.606, w - 0.07, 0.175);
  const y = (z: number): number => 0.9 + ((z + 0.84) / 0.38) * 0.1; b.mat(M.pMetal, STEEL).cyl([0.17, y(-0.68), -0.68], [0.17, y(-0.68) + 0.07, -0.7], 0.007, 0.007, 6); b.mat(M.pPlastic, 0xc22a22).sphere(0.17, y(-0.68) + 0.085, -0.703, 0.021, 0.021, 0.021, b.lo ? 5 : 9); for (const [k, q] of [0xe0b23a, 0x3f7fb0, 0xc22a22].entries()) b.mat(M.pPlastic, q).cyl([-0.02 - k * 0.075, y(-0.68), -0.68], [-0.02 - k * 0.075, y(-0.68) + 0.014, -0.682], 0.02, 0.02, b.lo ? 5 : 10); b.mat(M.pMetal, 0x3a3a40).box(0, 0.5, -0.712, 0.24, 0.3, 0.02, { b: 0.004, skip: 'Z' }); b.emit(X_EMIT, 0xff3a22, on ? 5 : 0.1).box(-0.05, 0.56, -0.725, 0.03, 0.04, 0.008, { b: 0 }).box(0.05, 0.56, -0.725, 0.03, 0.04, 0.008, { b: 0 });
}
const SHINE: V3[] = [[0.55, 0.7, 1.5], [1.3, 0.75, 0.4], [0.5, 1.2, 0.65], [0.9, 0.6, 1.5]];
/** nobody is playing it, so it plays itself */
defProp('arcade', (b, p) => { const i = num(p, 'i', 0), on = num(p, 'on', 1), k = SHINE[i % 4]; cabinet(b, i, on, num(p, 'c', 0x20222c)); if (on) b.lightRect([0, 1.25, -0.5], [-0.22, 0, 0], [0, 0.24, 0.05], [k[0] * 1.5, k[1] * 1.5, k[2] * 1.5], 0, 3.6); b.occBox(0, 0.9, -0.36, 0.68, 1.78, 0.68, { solid: false }).occBox(0, 0.9, -0.42, 0.68, 1.8, 0.84, { light: false }); });
/** n of them, one beside the other. i: with which it begins, dead: the one that has been switched off */
defProp('arcades', (b, p) => {
  const n = num(p, 'n', 6), i = num(p, 'i', 0), dead = num(p, 'dead', -1), c = [0x20222c, 0x3a1518, 0x16283f, 0x2a1838], at = (k: number): number => ((n - 1) / 2 - k) * 0.7; const s: V3 = [0, 0, 0];
  for (let k = 0; k < n; k++) { const q = (i + k) % 4; b.push(at(k), 0, 0); cabinet(b, q, k === dead ? 0 : 1, c[q]); b.pop(); if (k !== dead) for (let j = 0; j < 3; j++) s[j] += (SHINE[q][j] * 1.5) / n; }
  const m = Math.max(1, Math.round(n / 3)); for (let k = 0; k < m; k++) b.lightRect([((k + 0.5) / m - 0.5) * n * 0.7, 1.25, -0.5], [(-n * 0.7) / m / 2.4, 0, 0], [0, 0.24, 0.05], [s[0] * 0.75, s[1] * 0.75, s[2] * 0.75], 0, 4.5); b.occBox(0, 0.9, -0.36, n * 0.7, 1.78, 0.68, { solid: false }).occBox(0, 0.9, -0.42, n * 0.7, 1.8, 0.84, { light: false });
});

/** it makes a noise like something that is almost over. Nobody has to stay with it */
/** the light that comes out of it: how far it goes to the picture, and how far to either side, up and down one metre away from it. bd, bh, w, y: the same as those of the screen */
export function ray(p: PropParams): { D: number; r: number; lo: number; hi: number } | null { const D = num(p, 'bd', 0), w = num(p, 'w', 0), lo = num(p, 'y', 0) - num(p, 'bh', 0); return D > 0 && w > 0 ? { D, r: w / 2 / D, lo: lo / D, hi: (lo + w / 2.2) / D } : null; }
defProp('projector', (b, p) => {
  const on = num(p, 'on', 1), k = num(p, 'i', 260), y = 1.18; b.tess = 0.3; b.mat(M.pMetal, 0x3f4a48).cyl([0, 0, 0], [0, 0.9, 0], 0.09, 0.06, 14).cyl([0, 0, 0], [0, 0.03, 0], 0.3, 0.27, 22); b.mat(M.pPaint, 0x55625c).box(0, y, -0.05, 0.24, 0.5, 0.52, { b: 0.02 }).box(0, y + 0.02, 0.42, 0.34, 0.42, 0.46, { b: 0.03 }); b.mat(M.pMetal, 0x26262a).cyl([0, y + 0.02, -0.3], [0, y + 0.02, -0.52], 0.055, 0.062, 18).cyl([0, y + 0.22, 0.42], [0, y + 0.52, 0.42], 0.07, 0.07, 14);
  for (const [Y, Z] of [[y + 0.52, -0.22], [y - 0.42, 0.1]] as const) { b.mat(M.pMetal, STEEL); for (const s of [0.13, 0.19]) b.cyl([s, Y, Z], [s + 0.008, Y, Z], 0.29, 0.29, 26); b.mat(M.pPlastic, 0x171214).cyl([0.138, Y, Z], [0.19, Y, Z], 0.24, 0.24, 24); b.mat(M.pMetal, 0x26262a).cyl([0.1, Y, Z], [0.22, Y, Z], 0.03, 0.03, 10); } b.mat(M.pMetal, 0x26262a); b.tube([[0.09, y + 0.2, -0.1], [0.09, y + 0.52, -0.22]], 0.02, 6).tube([[0.09, y - 0.2, 0], [0.09, y - 0.42, 0.1]], 0.02, 6);
  if (on) { b.emit(X_EMIT, 0xfff2da, 15).cyl([0, y + 0.02, -0.519], [0, y + 0.02, -0.524], 0.044, 0.044, 16); b.lightRect([0, y + 0.02, -0.56], [-0.05, 0, 0], [0, 0.05, 0], [k, k, k], FILM, 14); b.emit(X_EMIT, 0xffc070, 3).box(-0.122, y + 0.1, 0.0, 0.006, 0.05, 0.12, { b: 0 }); }
  b.occBox(0, y, 0.12, 0.3, 0.6, 1.0, { solid: false }).occBox(0, 0.9, 0.05, 0.5, 1.8, 0.9, { light: false });
  const q = ray(p); if (q && on) for (let z = 0; z <= q.D; z += Math.min(0.4, q.D / 8)) for (let i = -1; i <= 1.001; i += 0.5 / Math.max(1, Math.ceil(q.r * z / 0.4))) b.haze(i * q.r * z, -0.52 - z);
});
/** where it comes out of the wall, high up */
defProp('porthole', (b, p) => { const on = num(p, 'on', 1), w = 0.42, h = 0.32; b.tess = 0.3; b.mat(M.pMetal, 0x26262a); for (const s of [-1, 1]) b.box(s * (w / 2 + 0.02), 0, -0.02, 0.04, h + 0.08, 0.04, { b: 0.004, skip: 'Z' }).box(0, s * (h / 2 + 0.02), -0.02, w, 0.04, 0.04, { b: 0.004, skip: 'ZxX' }); b.mat(M.pPlastic, 0x060607).quad([w / 2, -h / 2, -0.006], [-w / 2, -h / 2, -0.006], [-w / 2, h / 2, -0.006], [w / 2, h / 2, -0.006]); if (on) { b.emit(X_EMIT, 0xfff4e2, 16).cyl([0.05, 0.02, -0.008], [0.05, 0.02, -0.014], 0.05, 0.05, 16); b.emit(X_EMIT, 0xffe2b8, 1.1).cyl([0.05, 0.02, -0.007], [0.05, 0.02, -0.0075], 0.12, 0.12, 18); } });
/** films, in the boxes they are kept in. n of them */
defProp('reelcan', (b, p, r) => { const n = num(p, 'n', 4); b.tess = 0.4; for (let i = 0; i < n; i++) { const x = r.range(-0.02, 0.02), z = r.range(-0.02, 0.02), y = i * 0.052; b.mat(M.pMetal, r.pick([0xa9adae, 0x9aa0a2, 0xb7a878, 0x8f9698])).cyl([x, y + 0.002, z], [x, y + 0.044, z], 0.19, 0.19, 24).cyl([x, y + 0.03, z], [x, y + 0.048, z], 0.194, 0.194, 24); } b.occCyl(0, 0, 0, n * 0.052, 0.19); });
/** which one it is. There is always the same number on it */
defProp('hallsign', (b, p) => { const r = num(p, 'r', 0.27), on = num(p, 'on', 1); b.tess = 0.3; b.mat(M.pMetal, BRASS).cyl([0, 0, 0], [0, 0, -0.03], r, r * 0.97, 30); b.mat(M.pPlastic, 0x15151c).cyl([0, 0, -0.03], [0, 0, -0.036], r * 0.88, r * 0.88, 30); if (on) poster(b, 'four', 0, 0, -0.039, r * 1.3, r * 1.3, X_ATLASE, 0xffffff, 2.2); else poster(b, 'four', 0, 0, -0.039, r * 1.3, r * 1.3); if (on) b.lightRect([0, 0, -0.08], [-r * 0.5, 0, 0], [0, r * 0.5, 0], [0.5, 0.4, 0.16], 0, 2.5); });

/** where one pays. It is the only thing that is always lit, and there is a chair in it */
defProp('boxoffice', (b, p) => {
  const w = 1.7, d = 1.3, c = num(p, 'c', 0x7a1f20); b.tess = 0.5; b.mat(M.pPaint, c).box(0, 0.5, -d / 2, w, 1, d, { b: 0.012, skip: 'y' }).box(0, 2.42, -d / 2, w + 0.16, 0.36, d + 0.16, { b: 0.02 }); b.mat(M.pMetal, BRASS); for (const y of [0.12, 0.92]) b.box(0, y, -d - 0.004, w, 0.02, 0.014, { b: 0.003, skip: 'Z' }); for (const s of [-1, 1]) for (const z of [-0.03, -d + 0.03]) b.box(s * (w / 2 - 0.03), 1.63, z, 0.05, 1.22, 0.05, { b: 0.006, skip: 'yY' }); b.box(0.32, 1.63, -d + 0.03, 0.03, 1.22, 0.03, { b: 0, skip: 'yY' });
  b.mat(M.pWood, 0x3a241a).box(0, 1.03, -d + 0.1, w + 0.06, 0.05, 0.34, { b: 0.01 }).box(0, 1.6, -0.035, w - 0.1, 1.2, 0.03, { b: 0 }); poster(b, 'stub', -0.3, 1.45, -0.054, 0.5, 0.28); b.mat(M.pMetal, STEEL).box(0.02, 1.062, -d + 0.02, 0.3, 0.012, 0.14, { b: 0.002 }); b.mat(M.pPaint, 0xd9a441).cyl([0.5, 1.055, -d + 0.2], [0.5, 1.15, -d + 0.2], 0.075, 0.075, 18); b.mat(M.pFabric, 0x3b3f4a).box(0, 1.24, -0.42, 0.42, 0.46, 0.07, { b: 0.025 });
  b.emit(X_EMIT, 0xffe2b0, 7).box(0, 2.232, -d / 2, w - 0.5, 0.012, d - 0.6, { b: 0 }); b.lightRect([0, 2.22, -d / 2], [w / 2 - 0.25, 0, 0], [0, 0, d / 2 - 0.3], [7, 5.9, 4], 0, 5); poster(b, 'marq0', 0, 2.42, -d - 0.088, w - 0.2, (w - 0.2) * 0.15, X_ATLASE, 0xfff6e2, 2.2); ring(b, 0, 2.42, -d - 0.085, w, 0.29, 0.12); b.occBox(0, 0.5, -d / 2, w, 1, d).occBox(0, 2.42, -d / 2, w, 0.36, d, { solid: false }).occBox(0, 1.6, -0.035, w - 0.1, 1.2, 0.03, { solid: false }); b.occBox(0, 1.3, -d / 2, w, 2.6, d, { light: false });
});
