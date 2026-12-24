/** Things from shopping malls and car parks. Most of them exist in rows. */
import { V3 } from '../core/math.ts';
import { MB } from '../build/mb.ts';
import { M, X_ATLASE, X_EMIT } from '../world/mats.ts';
import { defProp, floorPoster, num, poster } from './registry.ts';

const cap = (x: number, y: number, z: number, a: V3, b: V3, r0: number, r1: number): number => { const px = x - a[0], py = y - a[1], pz = z - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r0 + (r1 - r0) * h); };
const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** something painted on the floor */
const flat = (b: MB, x0: number, z0: number, x1: number, z1: number, y = 0.004): MB => b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);

// --- mall

/** the front of a shop that is not open: a window onto nothing, a shutter, a name. sh: how much of the shutter is down, on: whether the name is lit, t: how finely it is lit */
defProp('shopfront', (b, p) => {
  const w = num(p, 'w', 2.3), h = num(p, 'h', 2.75), sh = num(p, 'sh', 1), on = num(p, 'on', 0), c = num(p, 'c', 0x3a3f3d), f = 0.07, top = h - 0.52, d = 0.1, e = w / 2 - f; b.tess = 0.6;
  b.mat(M.pMetal, c); for (const s of [-1, 1]) b.box(s * (w / 2 - f / 2), top / 2, -d / 2, f, top, d, { b: 0.006, skip: 'Zy' }); b.box(0, 0.06, -d / 2, e * 2, 0.12, d, { b: 0.006, skip: 'ZxXy' });
  if (sh < 1) { b.mat(M.pPlastic, 0x0b0d0d).quad([e, 0.12, -0.012], [-e, 0.12, -0.012], [-e, top, -0.012], [e, top, -0.012]); b.mat(M.pMetal, c).box(0, top / 2, -d / 2, 0.05, top, d - 0.02, { b: 0.005, skip: 'ZyY' }); }
  if (sh > 0) { const n = Math.round(((top - 0.12) * sh) / 0.085), m = Math.ceil(w / num(p, 't', 0.6)); b.mat(M.pMetal, 0xaeb2aa); for (let i = 0; i < n; i++) { const y1 = top - i * 0.085, y0 = y1 - 0.085, k = b.verts; for (let j = 0; j <= m; j++) { const x = e - (2 * e * j) / m; b.v(x, y0, -0.036, 0, 0.42, -1, x, y0); b.v(x, y1, -0.06, 0, 0.42, -1, x, y1); } for (let j = 0; j < m; j++) { const q = k + j * 2; b.t(q, q + 2, q + 3); b.t(q, q + 3, q + 1); } } const y = top - n * 0.085; b.mat(M.pMetal, 0x8b8f88).box(0, y + 0.02, -0.055, e * 2, 0.05, 0.05, { b: 0.006, skip: 'Z' }); }
  b.mat(M.pMetal, c).box(0, h - 0.26, -d / 2 - 0.02, w, 0.52, d + 0.04, { b: 0.01, skip: 'Z' }); const nw = Math.min(w - 0.3, 1.56), z = -d - 0.046; if (on) { poster(b, 'shop' + num(p, 'i', 0), 0, h - 0.26, z, nw, nw / 4, X_ATLASE, 0xffffff, 2.4); b.lightRect([0, h - 0.26, z - 0.03], [-nw / 2, 0, 0], [0, nw / 8, 0], [1.5, 1.35, 1.1], 0, 5); } else poster(b, 'shop' + num(p, 'i', 0), 0, h - 0.26, z, nw, nw / 4);
  b.occBox(0, h / 2, -d / 2, w, h, d, { solid: false });
});

/** shelving that stands in the middle of a room, along x. fill: how much is left on it */
defProp('gondola', (b, p, r) => {
  const l = num(p, 'l', 4.8), h = num(p, 'h', 1.95), n = num(p, 'n', 5), c = num(p, 'c', 0xe6e5dc), fill = num(p, 'fill', 0), d = 0.88; b.tess = b.lo ? 0.6 : 0.8;
  b.mat(M.pMetal, c).box(0, 0.075, 0, l, 0.15, d, { b: 0, skip: 'y' }).box(0, h / 2 + 0.07, 0, l, h - 0.14, 0.036, { b: 0, skip: 'y' }); for (const s of [-1, 1]) b.box(s * (l / 2 - 0.012), h / 2, 0, 0.024, h, 0.5, { b: 0, skip: 'y' });
  for (let i = 0; i < n; i++) { const y = 0.15 + ((i + 1) * (h - 0.24)) / n; for (const s of [-1, 1]) { b.mat(M.pMetal, c).box(0, y - 0.012, s * 0.215, l - 0.05, 0.024, 0.39, { b: 0, skip: s < 0 ? 'Z' : 'z' }); b.mat(M.pPlastic, num(p, 'c2', 0xb5392a)); const z = s * 0.413; if (s < 0) b.quad([l / 2 - 0.02, y - 0.034, z], [-l / 2 + 0.02, y - 0.034, z], [-l / 2 + 0.02, y + 0.006, z], [l / 2 - 0.02, y + 0.006, z], undefined, 1.2); else b.quad([-l / 2 + 0.02, y - 0.034, z], [l / 2 - 0.02, y - 0.034, z], [l / 2 - 0.02, y + 0.006, z], [-l / 2 + 0.02, y + 0.006, z], undefined, 1.2); } }
  if (fill) { const col = r.pick([0xb8463a, 0x3f6f9a, 0xd2a53a, 0xdedbd0]); for (let i = 0; i < fill; i++) { const y = 0.15 + ((r.int(n) + 1) * (h - 0.24)) / n, s = r.sign(), x0 = r.range(-l / 2 + 0.3, l / 2 - 1.1), m = r.irange(1, 6), w = r.range(0.07, 0.15), t = r.range(0.12, 0.26); if (y + t > h) continue; b.mat(M.pPaint, col); for (let j = 0; j < m; j++) b.box(x0 + j * (w + 0.012), y + t / 2, s * 0.27, w, t, 0.1, { b: 0, tess: 1 }); } }
  b.occBox(0, h / 2, 0, l, h, 0.5).occBox(0, 0.4, 0, l, 0.8, d, { light: false });
});

/** a table with its four seats grown on to it */
defProp('foodtable', (b, p) => {
  const c = num(p, 'c', 0xb5533c), w = 0.78; b.tess = 0.4; b.mat(M.pPlastic, num(p, 'c1', 0xe2ddcd)).box(0, 0.735, 0, w, 0.032, w, { b: 0.01 }); b.mat(M.pMetal, 0x8f938f).box(0, 0.37, 0, 0.09, 0.7, 0.09, { b: 0.006, skip: 'yY' }).box(0, 0.012, 0, 0.5, 0.024, 0.5, { b: 0.006, skip: 'y' });
  for (let i = 0; i < 4; i++) { b.push(0, 0, 0, i * 90); b.mat(M.pMetal, 0x8f938f).box(0, 0.28, -0.33, 0.05, 0.05, 0.56, { b: 0, skip: 'Z' }).box(0, 0.36, -0.6, 0.05, 0.16, 0.05, { b: 0, skip: 'yY' }); b.mat(M.pPlastic, c).cyl([0, 0.44, -0.6], [0, 0.472, -0.6], 0.165, 0.172, 18); b.pop(); }
  b.occBox(0, 0.735, 0, w, 0.03, w, { solid: false }).occBox(0, 0.37, 0, 1.3, 0.74, 1.3, { light: false });
});

/** a tub of leaves that need no light, with a seat around it */
defProp('planter', (b, p, r) => {
  const R = num(p, 'r', 0.72), h = num(p, 'h', 0.56), ring = num(p, 'ring', 1), n = num(p, 'n', 22); b.tess = 0.3; b.mat(num(p, 'm', M.terrazzo)).lathe(0, 0, [[R, 0], [R, h - 0.02], [R - 0.02, h], [R - 0.1, h], [R - 0.1, h - 0.08]], 32); b.mat(M.pFabric, 0x3b3229).cyl([0, h - 0.1, 0], [0, h - 0.08, 0], R - 0.09, R - 0.09, 24, { cap0: false });
  if (ring) { b.mat(M.pWood, 0x9a7a52).lathe(0, 0, [[R + 0.5, 0.4], [R + 0.5, 0.445], [R + 0.02, 0.445]], 36); b.lathe(0, 0, [[R + 0.02, 0.4], [R + 0.5, 0.4]], 36); b.mat(M.pMetal, 0x4a4d4c); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; b.push(Math.sin(a) * (R + 0.28), 0, -Math.cos(a) * (R + 0.28), (i * 360) / 8).box(0, 0.2, 0, 0.04, 0.4, 0.34, { b: 0, skip: 'yY' }).pop(); } }
  for (let i = 0; i < n; i++) { const a = i * 2.4 + r.range(-0.2, 0.2), k = r.range(0.75, 1.5), out = r.range(0.35, 0.8), w = r.range(0.05, 0.085), c = Math.cos(a), s = Math.sin(a), r0 = r.range(0.05, 0.3); b.mat(M.pPlastic, r.pick([0x3c5f35, 0x46683a, 0x2f5030, 0x55713f])).surf(2, 7, (u, v) => { const q = r0 + out * Math.pow(v, 1.5), y = h - 0.08 + k * (v - 0.42 * v * v * v), e = (u - 0.5) * 2 * w * Math.sin(Math.min(1, v * 1.12 + 0.12) * Math.PI * 0.92); return [c * q - s * e, y + Math.abs(u - 0.5) * 0.03, s * q + c * e]; }, { two: true }); }
  b.occCyl(0, 0, 0, h, R).occEll(0, h + 0.55, 0, 0.55, 0.45, 0.55); if (ring) b.occCyl(0, 0, 0.38, 0.46, R + 0.5);
});

/** where you are */
defProp('directory', (b, p) => {
  const on = num(p, 'on', 1), h = 1.95; b.tess = 0.4; b.mat(M.pMetal, 0x35403c).box(0, 0.02, 0, 1.2, 0.04, 0.5, { b: 0.008 }).box(0, h / 2 + 0.05, 0, 1.14, h - 0.1, 0.16, { b: 0.012 });
  for (const s of [0, 180]) { b.push(0, 0, 0, s); poster(b, 'mallmap', 0, 1.24, -0.084, 0.98, 1.12, on ? X_ATLASE : undefined, 0xffffff, 1.5); b.pop(); if (on) b.lightRect([0, 1.24, s ? 0.12 : -0.12], [s ? 0.45 : -0.45, 0, 0], [0, 0.5, 0], [0.8, 0.8, 0.72], 0, 4); }
  b.occBox(0, h / 2, 0, 1.14, h, 0.16);
});

/** a rail for clothes. The hangers are still there */
defProp('rack', (b, p, r) => {
  const l = num(p, 'l', 1.5), h = 1.45; b.tess = 0.5; b.mat(M.pMetal, 0xc6cac8); b.cyl([-l / 2, h, 0], [l / 2, h, 0], 0.014, 0.014, 8); for (const s of [-1, 1]) { b.cyl([(s * l) / 2, 0.08, 0], [(s * l) / 2, h, 0], 0.014, 0.014, 8); b.cyl([(s * l) / 2, 0.07, -0.26], [(s * l) / 2, 0.07, 0.26], 0.014, 0.014, 8); }
  const n = num(p, 'n', 7); for (let i = 0; i < n; i++) { const x = r.range(-l / 2 + 0.1, l / 2 - 0.1), a = r.irange(-24, 24); b.push(x, h, 0, 90 + a); b.mat(M.pMetal, 0xc6cac8).tube([[0, 0.02, 0], [0.012, 0, 0], [0, -0.05, 0]], 0.0025, 4, false); b.mat(M.pPlastic, 0x2b2b2a).tube([[-0.2, -0.14, 0], [0, -0.05, 0], [0.2, -0.14, 0]], 0.007, 5); b.cyl([-0.19, -0.14, 0], [0.19, -0.14, 0], 0.005, 0.005, 5); b.pop(); }
  b.occBox(0, h / 2, 0, l, h, 0.4, { light: false });
});

/** for clothes to be shown on. v: 0 as ordered  1 nothing above the neck  2 no arms  3 one arm too many  4 two of them from one mould */
defProp('mannequin', (b, p) => {
  const v = num(p, 'v', 0), c = num(p, 'c', 0xe9e4d8); b.tess = 0.12; b.mat(M.pMetal, 0xb9bdbb).cyl([0, 0, 0], [0, 0.014, 0], 0.2, 0.2, 26);
  const A = (s: number, k: number): [V3, V3, V3] => [[s * 0.175, 1.43 - k * 0.12, 0], [s * (0.235 + k * 0.1), 1.17 - k * 0.05, 0.035], [s * 0.25, 0.9 + k * 0.32, -0.03 - k * 0.3]], arms = v === 2 ? [] : [A(-1, 0), A(1, 0), ...(v === 3 ? [A(1, 1)] : [])];
  b.mat(M.pPlastic, c); const one = (x: number, y: number, z: number): number => {
    let d = cap(x, y, z, [0, 0.97, 0.005], [0, 1.12, 0], 0.125, 0.105); d = smin(d, cap(x, y, z, [0, 1.12, 0], [0, 1.33, -0.005], 0.1, 0.13), 0.08); d = smin(d, cap(x, y, z, [-0.12, 1.4, 0], [0.12, 1.4, 0], 0.075, 0.075), 0.09);
    for (const s of [-1, 1]) { d = smin(d, cap(x, y, z, [s * 0.082, 0.94, 0], [s * 0.092, 0.5, -0.012], 0.088, 0.052), 0.04); d = smin(d, cap(x, y, z, [s * 0.092, 0.5, -0.012], [s * 0.095, 0.09, 0.02], 0.052, 0.03), 0.03); d = smin(d, cap(x, y, z, [s * 0.095, 0.05, 0.03], [s * 0.1, 0.035, -0.11], 0.032, 0.022), 0.03); }
    for (const [a, e, h] of arms) { d = smin(d, cap(x, y, z, a, e, 0.045, 0.034), 0.03); d = smin(d, cap(x, y, z, e, h, 0.034, 0.022), 0.02); d = smin(d, cap(x, y, z, h, [h[0], h[1] - 0.12, h[2] - 0.02], 0.024, 0.014), 0.02); }
    d = smin(d, cap(x, y, z, [0, 1.42, 0], [0, 1.54, -0.005], 0.05, 0.043), 0.04); if (v !== 1) { const q = Math.hypot(x / 0.072, (y - 1.665) / 0.112, (z + 0.012) / 0.09); d = smin(d, (q - 1) * 0.078, 0.03); } return d;
  };
  b.sdf(v === 4 ? (x, y, z) => smin(one(x + 0.13, y, z), one(x - 0.13, y, z), 0.05) : one, [v === 4 ? -0.46 : -0.38, 0, -0.42], [v === 4 ? 0.46 : 0.42, 1.8, 0.2], 0.028, { ao: 0.08 });
  b.occCyl(0, 0, 0, 1.75, 0.17);
});

/** the same thing as a window, without the wall it would be in: a floor to stand on, a roof with the light in it, and what they are called */
defProp('showcase', (b, p) => {
  const w = num(p, 'w', 4.6), d = num(p, 'd', 1.8), h = num(p, 'h', 2.62), i = num(p, 'i', 0), on = num(p, 'on', 1), t = 0.06; b.tess = 0.3; b.mat(M.pPaint, 0x2b2a28).box(0, 0.06, 0, w - 0.08, 0.12, d - 0.08, { b: 0, skip: 'y' }); b.mat(M.pPlastic, 0xffffff).box(0, 0.185, 0, w, 0.13, d, { b: 0.012 });
  b.mat(M.pMetal, 0xc9ab62); for (const x of [-w / 2 + t / 2, w / 2 - t / 2]) for (const z of [-d / 2 + t / 2, d / 2 - t / 2]) b.box(x, (0.25 + h) / 2, z, t, h - 0.25, t, { b: 0.006, skip: 'yY' }); b.mat(M.pPaint, 0x26443a).box(0, h + 0.2, 0, w + 0.1, 0.4, d + 0.1, { b: 0.015 });
  for (const s of [0, 180]) { b.push(0, 0, 0, s); poster(b, 'shop' + i, 0, h + 0.2, -d / 2 - 0.053, 1.36, 0.34, X_ATLASE, 0xffffff, on ? 1.5 : 0.1); b.pop(); }
  if (on) { b.emit(X_EMIT, 0xfff0d2, 11); b.box(0, h - 0.012, 0, w - 0.5, 0.02, d - 0.6, { b: 0, skip: 'Y' }); for (const x of [-w / 3, 0, w / 3]) b.lightRect([x, h - 0.03, 0], [w / 7, 0, 0], [0, 0, d / 3.4], [13, 11.4, 8.9], 0, 9); }
  b.occBox(0, 0.125, 0, w, 0.25, d).occBox(0, h + 0.2, 0, w + 0.1, 0.4, d + 0.1, { solid: false });
});

/** an escalator, going up along +z from z = 0. It has stopped. It can be walked on like any other stairs, except that the first step is a little too high */
defProp('escalator', (b, p) => {
  const H = num(p, 'h', 3), rise = 0.2, run = 0.36, n = Math.round(H / rise), L = n * run, w = 0.94, W = w / 2 + 0.09, a0 = 1.1; b.tess = 0.5;
  b.mat(M.pMetal, 0x6b6f6e).box(0, 0.01, -a0 / 2, w, 0.02, a0, { b: 0, skip: 'y' }); b.occBox(0, 0.01, -a0 / 2, w, 0.02, a0);
  for (let i = 0; i < n; i++) { const y = (i + 1) * rise, z = i * run; b.mat(M.pMetal, 0x3d4140).box(0, y - rise / 2, z + run / 2, w - 0.02, rise, run + 0.01, { b: 0, skip: 'xXyZ', tess: 0.35 }); b.mat(M.pPaint, 0xd1a92e); flat(b, -w / 2 + 0.02, z, w / 2 - 0.02, z + 0.03, y + 0.002); b.occBox(0, y - (i > 3 ? 0.35 : y / 2), z + run / 2, w, i > 3 ? 0.7 : y, run); }
  // sides: a skirt from the floor to a little above the steps, and glass that is not transparent any more
  const top = (z: number): number => (z < 0 ? 0 : Math.min(H, (z / run) * rise)) + 0.12, zs = [-a0, -0.5, 0, ...Array.from({ length: Math.ceil(L / 0.7) }, (_, i) => ((i + 1) * L) / Math.ceil(L / 0.7))];
  for (const s of [-1, 1]) for (let i = 0; i + 1 < zs.length; i++) {
    const z0 = zs[i], z1 = zs[i + 1], x0 = s * (w / 2), x1 = s * W, side = (x: number, out: number, lo0: number, lo1: number, hi0: number, hi1: number): void => { if (out > 0) b.quad([x, lo1, z1], [x, lo0, z0], [x, hi0, z0], [x, hi1, z1], undefined, 0.5); else b.quad([x, lo0, z0], [x, lo1, z1], [x, hi1, z1], [x, hi0, z0], undefined, 0.5); };
    b.mat(M.pMetal, 0xa9aeac); side(x1, s, 0, 0, top(z0) + 0.1, top(z1) + 0.1); side(x0, -s, Math.max(0, top(z0) - 0.32), Math.max(0, top(z1) - 0.32), top(z0) + 0.1, top(z1) + 0.1);
    b.mat(M.pPlastic, 0xa8b7b2); side(x1 - s * 0.03, s, top(z0) + 0.1, top(z1) + 0.1, top(z0) + 0.84, top(z1) + 0.84); side(x0 + s * 0.03, -s, top(z0) + 0.1, top(z1) + 0.1, top(z0) + 0.84, top(z1) + 0.84);
  }
  for (const s of [-1, 1]) { const x = s * (w / 2 + 0.045), y = 0.98; b.mat(M.pPlastic, 0x171817).tube([[x, 0.34, -a0 + 0.02], [x, 0.5, -a0 - 0.14], [x, 0.72, -a0 - 0.17], [x, 0.9, -a0 - 0.06], [x, y, -a0 + 0.12], [x, y, -0.3], [x, y + 0.02, 0.0], ...Array.from({ length: Math.ceil(L / 0.9) }, (_, i): V3 => { const z = ((i + 1) * L) / Math.ceil(L / 0.9); return [x, top(z) + 0.86, z]; })], 0.036, 8); b.occBox(x, 0.5, -a0 / 2, 0.09, 1, a0); for (let i = 0; i < n; i += 2) b.occBox(x, i * rise + 0.7, (i + 1) * run, 0.09, 1.4, run * 2); }
});

/** water has been in it. Somebody has paid for something here, many times */
defProp('fountain', (b, p, r) => {
  const R = num(p, 'r', 1.9), h = 0.46, m = num(p, 'm', M.tileGreen); b.tess = 0.3; b.mat(m).lathe(0, 0, [[R, 0], [R, h], [R - 0.28, h], [R - 0.28, 0.1]], 40); b.mat(M.tileAqua).cyl([0, 0.08, 0], [0, 0.1, 0], R - 0.27, R - 0.27, 40, { cap0: false }); b.mat(M.terrazzo).lathe(0, 0, [[0.24, 0.1], [0.18, 0.3], [0.15, 0.95], [0.2, 1.02], [0.62, 1.16], [0.64, 1.2], [0.56, 1.2], [0.1, 1.1]], 28);
  for (let i = 0, n = num(p, 'n', 90); i < n; i++) { const a = r.next() * 6.2832, q = Math.sqrt(r.range(0.09, 1)) * (R - 0.34), x = Math.cos(a) * q, z = Math.sin(a) * q; b.mat(M.pMetal, r.chance(0.7) ? 0xb08a4a : 0xc4c6c4).cyl([x, 0.1, z], [x, 0.103, z], 0.012, 0.012, 7, { cap0: false }); }
  b.occCyl(0, 0, 0, h, R).occCyl(0, 0, 0, 1.15, 0.4);
});

// --- car park

export const PAINTS = [0xa8382c, 0x2f5f8f, 0x3f7f5a, 0xc99a2e];
/** holds up everything above, and says where you are */
defProp('parkpillar', (b, p) => {
  const w = num(p, 'w', 0.5), l = num(p, 'l', 0.5), h = num(p, 'h', 2.7), c = PAINTS[num(p, 'c', 0)], e = 0.004; b.tess = 0.35; b.mat(M.concWall).tri().box(0, h / 2, 0, w, h, l, { b: 0.012, skip: 'yY' });
  b.mat(M.pPaint, c).box(0, 0.575, 0, w + e * 2, 1.15, l + e * 2, { b: 0.012, skip: 'yY' }); b.mat(M.pPaint, 0xe4e2d8).box(0, 1.19, 0, w + e * 2, 0.08, l + e * 2, { b: 0, skip: 'yY' });
  for (const s of [0, 180]) { b.push(0, 0, 0, s); poster(b, 'park' + num(p, 'i', 0), 0, 1.58, -l / 2 - 0.006, 0.42, 0.42); b.pop(); } b.occBox(0, h / 2, 0, w, h, l);
});
/** one painted line, along z */
defProp('bayline', (b, p) => { const l = num(p, 'l', 4.8), w = num(p, 'w', 0.11); b.tess = 0.45; b.mat(M.pPaint, num(p, 'c', 0xffffff)); flat(b, -w / 2, -l / 2, w / 2, l / 2); });
defProp('wheelstop', (b, p) => { const l = num(p, 'l', 1.5); b.tess = 0.6; b.mat(M.concFloor).tri().box(0, 0.055, 0, l, 0.11, 0.14, { b: 0.02, skip: 'y' }); b.mat(M.pPaint, 0xc99a2e); for (const s of [-1, 1]) b.box(s * l * 0.32, 0.056, 0, l * 0.16, 0.112, 0.144, { b: 0.02, skip: 'y' }); b.occBox(0, 0.055, 0, l, 0.11, 0.14); });
/** hangs from the ceiling, along x */
defProp('beam', (b, p) => { const l = num(p, 'l', 7.2), w = num(p, 'w', 0.36), h = num(p, 'h', 0.28); b.tess = 0.6; b.mat(num(p, 'm', M.concCeil)).tri().box(0, -h / 2, 0, l, h, w, { b: 0, skip: 'Y' }); if (!num(p, 'thin', 0)) b.occBox(0, -h / 2, 0, l, h, w, { solid: false }); });
for (const k of ['farrow', 'farrow2']) defProp(k, (b, p) => { b.tess = 0.4; const l = num(p, 'l', 2.2); floorPoster(b, k, l * 0.4, l, 0.004); });
defProp('floornum', (b, p) => { const w = num(p, 'w', 0.55); if (num(p, 'c', 0)) { b.tess = 0.4; b.mat(M.pPaint, num(p, 'c', 0)); flat(b, -w * 0.6, -w * 0.6, w * 0.6, w * 0.6, 0.0025); } floorPoster(b, 'park' + num(p, 'i', 0), num(p, 'w', 0.55), num(p, 'w', 0.55), 0.004); });
/** a car, or something that size, with a sheet over it */
defProp('shroud', (b, p, r) => {
  const l = num(p, 'l', 4.3), w = num(p, 'w', 1.75), c = num(p, 'c', 0x9a9c98), k = [r.range(0, 6), r.range(0, 6), r.range(0, 6)], nu = 40, nv = 9; b.tess = 0.3; b.mat(M.pFabric, c);
  const roof = (z: number): number => { const t = z / l + 0.5, s = (a: number, q: number): number => { const e = Math.min(1, Math.max(0, (t - a) / (q - a))); return e * e * (3 - 2 * e); }; return 0.74 + 0.1 * s(0, 0.2) + 0.58 * s(0.24, 0.44) - 0.54 * s(0.72, 0.93); }; // bonnet, windscreen, roof, boot
  b.surf(nu, nv, (u, v) => {
    const a = u * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), q = Math.pow(Math.abs(ca), 0.42) * Math.sign(ca), t = Math.pow(Math.abs(sa), 0.42) * Math.sign(sa); // a rectangle with round corners
    const f = Math.max(0, v - 0.46) / 0.54, top = Math.min(1, v / 0.46), fold = (Math.sin(a * 9 + k[0]) + Math.sin(a * 14 + k[1]) * 0.7 + Math.sin(a * 23 + k[2]) * 0.4) * 0.028 * f * f, R = top * (1 + f * 0.03);
    const x = -q * (w / 2) * R - ca * fold, z = t * (l / 2) * R + sa * fold, y = roof(z * 0.985) * (1 - 0.06 * Math.pow(Math.abs(x) / (w / 2), 3) * top); return [x, f > 0 ? Math.max(0.012, y * (1 - Math.pow(f, 1.12)) + 0.015 * f) : y, z];
  }, { flip: true });
  b.occBox(0, 0.42, 0, w - 0.06, 0.8, l - 0.1).occBox(0, 0.98, 0.1, w - 0.3, 0.5, l * 0.42);
});
/** it goes up for whoever has a ticket */
defProp('barrier', (b, p) => {
  const up = num(p, 'up', 0), l = num(p, 'l', 3), n = 8; b.tess = 0.4; b.mat(M.pPaint, 0xc98a24).box(0, 0.52, 0, 0.32, 1.04, 0.36, { b: 0.015, skip: 'y' }); b.mat(M.pPlastic, 0x26282a).box(0, 1.055, 0, 0.34, 0.03, 0.38, { b: 0.008 }); b.push(0, 0.9, -0.21, 0, 0, up ? 82 : 0);
  for (let i = 0; i < n; i++) b.mat(M.pPlastic, i % 2 ? 0xe9e6da : 0xb03a2c).box(-0.1 + ((i + 0.5) * l) / n, 0, 0, l / n, 0.085, 0.035, { b: 0, skip: i ? 'x' : '' }); b.pop(); b.occBox(0, 0.52, 0, 0.32, 1.04, 0.36); if (!up) b.occBox(l / 2 - 0.1, 0.9, -0.21, l, 0.09, 0.04, { light: false }).occBox(l / 2 - 0.1, 0.45, -0.21, l, 0.9, 0.04, { light: false });
});
defProp('ticket', (b, p) => { b.tess = 0.3; b.mat(M.pPaint, num(p, 'c', 0x37566e)).box(0, 0.68, -0.18, 0.44, 1.36, 0.36, { b: 0.018, skip: 'y' }); poster(b, 'ticket', 0, 1.06, -0.364, 0.3, 0.2, X_ATLASE, 0xffffff, 1.6); b.mat(M.pPlastic, 0x16181a).box(0, 0.78, -0.362, 0.16, 0.02, 0.012, { b: 0.003 }); b.emit(X_EMIT, 0x63e08a, 2.4).box(0.14, 0.78, -0.364, 0.02, 0.02, 0.01, { b: 0.003 }); b.lightRect([0, 1.06, -0.4], [-0.15, 0, 0], [0, 0.1, 0], [0.5, 0.75, 0.9], 0, 3); b.occBox(0, 0.68, -0.18, 0.44, 1.36, 0.36); });
