/** The attempts: big recognisable things that identify a place. */
import { V3, hex } from '../core/math.ts';
import { MB } from '../build/mb.ts';
import { M, X_EMIT, X_MIRROR, X_SHADE } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { defProp, num, poster } from './registry.ts';

export const cap = (x: number, y: number, z: number, a: V3, b: V3, r0: number, r1: number): number => { const px = x - a[0], py = y - a[1], pz = z - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r0 + (r1 - r0) * h); };
export const ell = (x: number, y: number, z: number, c: V3, r: V3): number => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d), g = Math.hypot(a / r[0], b / r[1], d / r[2]); return g < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / g; };
export const rbox = (x: number, y: number, z: number, c: V3, h: V3, r: number): number => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; };
export const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** eyes and a drawn smile on a surface facing -z */
export const eye = (b: MB, x: number, y: number, z: number, r: number) => { b.mat(M.pPlastic, 0x0d0b0a).sphere(x, y, z, r, r, r * 0.7, 14); b.mat(M.pPlastic, 0xffffff).sphere(x + r * 0.3, y + r * 0.35, z - r * 0.62, r * 0.17, r * 0.17, r * 0.1, 8); };
const smile = (b: MB, cx: number, cy: number, z: (x: number, y: number) => number, w: number, d: number, r = 0.007) => { b.mat(M.pPlastic, 0x2a1512).tube(Array.from({ length: 15 }, (_, i): V3 => { const t = i / 14 - 0.5, x = cx + t * w, y = cy + t * t * 4 * d; return [x, y, z(x, y) - 0.001]; }), (t) => r * (0.5 + Math.sin(t * Math.PI)), 6); };

/**
 * DOG. Every revision follows the description more closely.
 * 0 a table that is glad  1 legs in a row  2 a front at both ends  3 tall  4 long  5 almost  6 the same dog
 */
defProp('dog', (b, p) => {
  const v = num(p, 'v', 0), skin = num(p, 'skin', 0), col = num(p, 'c', 0x9a6b3e); b.tess = 0.1; const fur = () => { if (skin) b.mat(skin).tri(); else b.mat(M.pFur, col); };
  const L = (x: number, z: number, h: number, r = 0.045): [V3, V3, number] => [[x, h, z], [x, 0.03, z], r];
  if (v === 0) {
    const legs = [L(-0.17, -0.34, 0.5, 0.04), L(0.17, -0.34, 0.5, 0.04), L(-0.17, 0.34, 0.5, 0.04), L(0.17, 0.34, 0.5, 0.04)];
    fur(); b.sdf((x, y, z) => { let d = rbox(x, y, z, [0, 0.62, 0], [0.22, 0.18, 0.42], 0.05); for (const [a, c, r] of legs) d = smin(d, cap(x, y, z, a, c, r, r), 0.03); d = smin(d, cap(x, y, z, [0, 0.78, 0.05], [0, 1.02, 0.05], 0.03, 0.022), 0.05); for (const s of [-1, 1]) d = smin(d, rbox(x, y, z, [s * 0.13, 0.84, 0.12], [0.05, 0.07, 0.014], 0.012), 0.02); return d; }, [-0.3, -0.02, -0.5], [0.3, 1.1, 0.5], 0.022);
    eye(b, -0.12, 0.7, -0.425, 0.028); eye(b, 0.1, 0.675, -0.425, 0.024); smile(b, 0, 0.545, () => -0.424, 0.34, 0.05);
  } else if (v === 1) {
    fur(); b.sdf((x, y, z) => { let d = cap(x, y, z, [0, 0.66, -0.4], [0, 0.6, 0.42], 0.17, 0.15); for (let i = 0; i < 5; i++) d = smin(d, Math.min(cap(x, y, z, [0, 0.6, -0.36 + i * 0.19], [0.03, 0.3, -0.4 + i * 0.19], 0.055, 0.04), cap(x, y, z, [0.03, 0.3, -0.4 + i * 0.19], [0, 0.03, -0.35 + i * 0.19], 0.04, 0.035)), 0.05); d = smin(d, cap(x, y, z, [0, 0.72, -0.42], [0, 1.02, -0.52], 0.09, 0.07), 0.08); d = smin(d, ell(x, y, z, [0, 1.06, -0.57], [0.13, 0.12, 0.13]), 0.05); return smin(d, cap(x, y, z, [0, 1.15, -0.55], [0, 1.4, -0.5], 0.02, 0.012), 0.03); }, [-0.24, -0.02, -0.76], [0.24, 1.46, 0.66], 0.022);
    eye(b, -0.05, 1.1, -0.685, 0.022); eye(b, 0.05, 1.1, -0.685, 0.022); smile(b, 0, 1.0, (x) => -0.565 - Math.sqrt(Math.max(0.001, 0.0132 - x * x)), 0.17, 0.045);
  } else if (v === 2) {
    fur(); const head = (x: number, y: number, z: number, s: number) => { z *= s; let d = ell(x, y, z, [0, 0.86, -0.58], [0.15, 0.14, 0.15]); d = smin(d, cap(x, y, z, [0, 0.8, -0.66], [0, 0.79, -0.78], 0.075, 0.06), 0.05); for (const q of [-1, 1]) d = smin(d, ell(x, y, z, [q * 0.14, 0.86, -0.54], [0.03, 0.11, 0.06]), 0.02); return smin(d, cap(x, y, z, [0, 0.66, -0.36], [0, 0.82, -0.52], 0.13, 0.1), 0.08); };
    b.sdf((x, y, z) => { let d = cap(x, y, z, [0, 0.6, -0.36], [0, 0.6, 0.36], 0.16, 0.16); d = smin(d, head(x, y, z, 1), 0.08); d = smin(d, head(x, y, z, -1), 0.08); for (const s of [-1, 1]) for (const q of [-1, 1]) d = smin(d, cap(x, y, z, [s * 0.1, 0.56, q * 0.36], [s * 0.11, 0.035, q * 0.4], 0.065, 0.042), 0.05); return d; }, [-0.26, -0.02, -0.92], [0.26, 1.06, 0.92], 0.024);
    for (const s of [0, 180]) { b.push(0, 0, 0, s); eye(b, -0.06, 0.9, -0.715, 0.022); eye(b, 0.06, 0.9, -0.715, 0.022); b.mat(M.pPlastic, 0x14100e).sphere(0, 0.82, -0.84, 0.03, 0.022, 0.02, 10); smile(b, 0, 0.745, () => -0.822, 0.11, 0.02, 0.005); b.pop(); }
  } else {
    // from here on it is recognisably the animal, wrong only in number
    const tall = v === 3 ? 1.05 : 0, long = v === 4 ? 1.9 : 0, H = 0.52 + tall, zb = 0.38 + long, sit = v >= 6; fur();
    const legsZ: number[] = [-0.3]; const extra = long ? 5 : 0; for (let i = 1; i <= extra; i++) legsZ.push(-0.3 + (i * (zb + 0.24)) / (extra + 1)); legsZ.push(zb - 0.06);
    const f = (x: number, y: number, z: number): number => {
      let d: number; const hy = sit ? 0.86 : H + 0.22, hz = sit ? -0.3 : -0.6;
      if (sit) { d = cap(x, y, z, [0, 0.56, -0.16], [0, 0.24, 0.16], 0.13, 0.17); for (const s of [-1, 1]) { d = smin(d, cap(x, y, z, [s * 0.08, 0.52, -0.2], [s * 0.085, 0.035, -0.25], 0.06, 0.036), 0.05); d = smin(d, cap(x, y, z, [s * 0.085, 0.03, -0.25], [s * 0.085, 0.028, -0.31], 0.036, 0.03), 0.02); d = smin(d, cap(x, y, z, [s * 0.13, 0.17, 0.12], [s * 0.15, 0.1, -0.08], 0.1, 0.06), 0.06); d = smin(d, cap(x, y, z, [s * 0.15, 0.04, 0.0], [s * 0.15, 0.03, -0.14], 0.045, 0.034), 0.03); } d = smin(d, cap(x, y, z, [0, 0.08, 0.28], [0.18, 0.05, 0.46], 0.04, 0.02), 0.06); d = smin(d, cap(x, y, z, [0, 0.6, -0.17], [0, hy - 0.05, hz + 0.05], 0.11, 0.09), 0.08); }
      else { d = cap(x, y, z, [0, H + 0.03, -0.26], [0, H, zb - 0.06], 0.155, 0.13); for (const q of legsZ) for (const s of [-1, 1]) { const back = q === legsZ[legsZ.length - 1]; const k: V3 = [s * 0.095, H * 0.5, q + (back ? 0.09 : 0.0)]; d = smin(d, Math.min(cap(x, y, z, [s * 0.09, H - 0.02, q], k, back ? 0.085 : 0.065, 0.04), cap(x, y, z, k, [s * 0.095, 0.04, q + (back ? 0.02 : -0.02)], 0.038, 0.03)), 0.05); d = smin(d, cap(x, y, z, [s * 0.095, 0.032, q], [s * 0.095, 0.03, q - 0.07], 0.034, 0.028), 0.02); } d = smin(d, cap(x, y, z, [0, H + 0.07, zb], [0, H + 0.3, zb + 0.22], 0.035, 0.018), 0.05); d = smin(d, cap(x, y, z, [0, H + 0.05, -0.32], [0, hy - 0.04, hz + 0.08], 0.12, 0.09), 0.08); }
      const Z = z - hz, Y = y - hy; d = smin(d, ell(x, Y, Z, [0, 0.02, 0], [0.105, 0.1, 0.125]), 0.05); d = smin(d, cap(x, Y, Z, [0, -0.02, -0.08], [0, -0.035, -0.2], 0.06, 0.042), 0.045); for (const s of [-1, 1]) d = smin(d, ell(x, Y, Z, [s * 0.105, -0.01, 0.03], [0.022, 0.095, 0.05]), 0.02); return d;
    };
    b.sdf(f, [-0.28, -0.02, sit ? -0.62 : -0.92], [0.34, H + 0.5, sit ? 0.56 : zb + 0.36], v === 4 ? 0.03 : 0.022, { ao: 0.1 });
    const hy = sit ? 0.86 : H + 0.22, hz = sit ? -0.3 : -0.6, E = v === 5 ? 0.036 : 0.045; for (const s of [-1, 1]) eye(b, s * E, hy + 0.045, hz - 0.108, v === 5 ? 0.02 : 0.015); if (v === 5) eye(b, 0, hy + 0.092, hz - 0.088, 0.014); b.mat(M.pPlastic, 0x14100e).sphere(0, hy - 0.012, hz - 0.238, 0.022, 0.017, 0.016, 10); smile(b, 0, hy - 0.066, (x) => hz - 0.205 + x * x * 14, v === 5 ? 0.13 : 0.07, 0.016, 0.004);
  }
  const zz = v === 4 ? 2.3 : 0.5; b.occEll(0, v === 3 ? 1.6 : 0.6, v === 4 ? 0.9 : 0, 0.2, 0.2, v === 4 ? 1.4 : 0.5).occBox(0, 0.5, v === 4 ? 0.9 : 0, 0.4, 1.0, v === 4 ? 2.9 : 0.95, { light: false }); void zz;
});

/** flight of stairs going up along +z from z = 0. n steps; each is climbable; rail 0/1 */
defProp('stairs', (b, p) => {
  const n = num(p, 'n', 15), w = num(p, 'w', 1.1), rise = num(p, 'rise', 0.18), run = num(p, 'run', 0.27), car = num(p, 'car', M.carpetY), side = num(p, 'side', M.paintWhite), rail = num(p, 'rail', 1); b.tess = 0.4;
  for (let i = 0; i < n; i++) { const y = (i + 1) * rise, z = i * run; b.mat(car).tri().box(0, y - rise / 2 - 0.0, z + run / 2 + 0.0, w - 0.06, rise, run + 0.03, { b: 0.012, skip: 'xXyZ' }); b.occBox(0, y - (i > 3 ? 0.35 : y / 2), z + run / 2, w, i > 3 ? 0.7 : y, run); }
  const L = n * run, H = n * rise, tri = (x: number, s: number) => { for (let i = 0; i < n; i++) { const z = i * run, y = (i + 1) * rise, lo = Math.max(0, i * rise - 0.75); b.mat(side).tri(); const a: V3 = [x, lo, z], c: V3 = [x, lo, z + run], d: V3 = [x, y, z + run], e: V3 = [x, y, z]; if (s > 0) b.quad(c, a, e, d); else b.quad(a, c, d, e); } };
  tri(w / 2, 1); tri(-w / 2, -1); b.mat(M.pWood, 0x8a6442); for (const s of [-1, 1]) { b.push(s * (w / 2 - 0.02), rise * 0.6, 0, 0, (Math.atan2(rise, run) * 180) / Math.PI).pop(); if (!rail) continue; b.tube([[s * (w / 2 - 0.05), rise + 0.88, 0.05], [s * (w / 2 - 0.05), H + 0.86, L - 0.05]], 0.026, 8); for (let i = 0; i < n; i++) b.cyl([s * (w / 2 - 0.05), (i + 1) * rise, (i + 0.5) * run], [s * (w / 2 - 0.05), (i + 1) * rise + 0.84, (i + 0.5) * run], 0.013, 0.013, 6); b.box(s * (w / 2 - 0.05), 0.55, 0.0, 0.08, 1.1, 0.08, { b: 0.008 }); }
  // underside
  b.mat(side).tri(); const k = Math.ceil(0.75 / rise) + 1; if (n > k) b.quad([w / 2, 0, k * run], [-w / 2, 0, k * run], [-w / 2, H - 0.75 - rise, L], [w / 2, H - 0.75 - rise, L]);
});

/** suburban front, 7.4 m wide, meant for a tall wall. lit bitmask of windows; dr door colour; ajar */
defProp('house', (b, p) => {
  const w = num(p, 'w', 7.4), h = num(p, 'h', 2.75), pk = num(p, 'pk', 1.7), lit = num(p, 'lit', 3), d = num(p, 'd', 0.34); b.tess = 0.5; const S = num(p, 'c', 0xd6d2bd);
  // siding boards, so the shadow lines are real
  b.mat(M.pPaint, S); const bd = 0.16, rows = Math.ceil((h + pk) / bd); for (let i = 0; i < rows; i++) { const y = i * bd, t = Math.max(0, (y + bd - h) / pk), W = w * (1 - t); if (W < 0.12) break; b.push(0, y + bd / 2, -d, 0, 0).push(0, 0, 0, 0, -5).box(0, 0, 0.012, W, bd + 0.012, 0.024, { b: 0, skip: 'xXZ', tess: 0.8 }).pop().pop(); }
  b.mat(M.pPaint, 0xeeebdf); for (const s of [-1, 1]) { b.box(s * (w / 2 - 0.05), h / 2, -d / 2 - 0.03, 0.13, h, d + 0.02, { b: 0.01, skip: 'Z' }); const L = Math.hypot(w / 2 + 0.3, pk + 0.15), a = (Math.atan2(pk, w / 2) * 180) / Math.PI; b.push(s * (w / 4 + 0.1), h + pk / 2 + 0.0, -d / 2 - 0.12, 0, 0, s > 0 ? -a : a); b.box(0, 0.06, 0, L, 0.14, d + 0.3, { b: 0.012 }); b.mat(M.pPlastic, 0x4a4642).box(0, 0.15, 0, L + 0.05, 0.05, d + 0.38, { b: 0.008 }); b.pop(); b.mat(M.pPaint, 0xeeebdf); }
  // windows
  const win = (x: number, y: number, W: number, H: number, on: number) => { const f = 0.09; if (on) b.emit(X_EMIT, 0xffc274, 2.1); else b.mat(M.pPlastic, 0x191d20); b.quad([x + W / 2, y, -d - 0.028], [x - W / 2, y, -d - 0.028], [x - W / 2, y + H, -d - 0.028], [x + W / 2, y + H, -d - 0.028]); b.mat(M.pPaint, 0xeeebdf); for (const s of [-1, 1]) { b.box(x + s * (W / 2 + f / 2), y + H / 2, -d - 0.045, f, H + 2 * f, 0.05, { b: 0.008 }); b.box(x, y + H / 2 + s * (H / 2 + f / 2), -d - 0.045, W, f, 0.05, { b: 0.008 }); b.mat(M.pPaint, 0x2f4a3f).box(x + s * (W / 2 + 0.3), y + H / 2, -d - 0.04, 0.36, H + 0.1, 0.035, { b: 0.006 }); b.mat(M.pPaint, 0xeeebdf); } b.box(x, y + H / 2, -d - 0.04, W, 0.035, 0.03, { b: 0.004 }).box(x, y + H / 2, -d - 0.04, 0.035, H, 0.03, { b: 0.004 }); if (on) { b.mat(M.pFabric, 0xe8dcc0); for (const s of [-1, 1]) b.surf(14, 3, (u, v) => [x + s * (W / 2 - u * W * 0.3 * (0.6 + v * 0.4)), y + v * H, -d - 0.032 - 0.006 * Math.sin(u * 30)], { two: true }); b.lightRect([x, y + H / 2, -d - 0.07], [-W / 2, 0, 0], [0, H / 2, 0], [2.6, 1.7, 0.85], 0, 7); } };
  win(-w * 0.29, 0.95, 1.05, 1.15, lit & 1); win(w * 0.29, 0.95, 1.05, 1.15, lit & 2); if (pk > 1.2) win(0, h + 0.28, 0.6, 0.6, lit & 4);
  // door, step, lamp, number
  b.push(0, 0.16, -d - 0.03); b.mat(M.pPaint, num(p, 'dr', 0x7a2622)).box(0, 1.0, 0, 0.88, 2.0, 0.04, { b: 0.006 }); for (const y of [0.5, 1.35]) for (const s of [-1, 1]) b.box(s * 0.2, y, -0.02, 0.28, 0.62, 0.016, { b: 0.008 }); b.mat(M.pMetal, 0xb39a5c); const kn = num(p, 'kn', 1); for (let i = 0; i < kn; i++) b.sphere(0.36 - i * 0.72, 0.95, -0.06, 0.032, 0.032, 0.03, 12); b.mat(M.pPaint, 0xeeebdf); for (const s of [-1, 1]) b.box(s * 0.5, 1.02, -0.005, 0.11, 2.12, 0.07, { b: 0.008 }); b.box(0, 2.08, -0.005, 1.2, 0.13, 0.07, { b: 0.01 }); poster(b, 'num7', 0.0, 1.78, -0.032, 0.16, 0.08); b.pop();
  b.mat(M.concFloor).tri().box(0, 0.08, -d - 0.45, 1.6, 0.16, 0.9, { b: 0.012, skip: 'y' }); b.mat(M.pFabric, 0x6d5a3a).box(0, 0.168, -d - 0.42, 0.75, 0.016, 0.45, { b: 0.004 }); b.mat(M.pMetal, 0x23211e).box(0.78, 2.0, -d - 0.08, 0.12, 0.2, 0.12, { b: 0.01 }); b.emit(X_EMIT, 0xffc98a, 9).sphere(0.78, 1.97, -d - 0.09, 0.05, 0.07, 0.05, 10); b.lightSphere([0.78, 1.95, -d - 0.2], 0.06, [26, 18, 9.5], 0, 7);
  b.occBox(0, h / 2, -d / 2, w, h, d).occBox(0, h + pk * 0.25, -d / 2, w * 0.7, pk * 0.5, d, { solid: false }).occBox(0, 0.08, -d - 0.45, 1.6, 0.16, 0.9);
});

/** "a small room that goes" */
defProp('car', (b, p) => {
  const L = num(p, 'l', 4.3), W = 1.72, c = num(p, 'c', 0x7d8c8f), nw = num(p, 'n', 4), on = num(p, 'on', 1), v = num(p, 'v', 0), cab = v === 1 ? 2.9 : 2.1; b.tess = 0.2; b.mat(M.pPaint, c); const ink = 0x14181a;
  const zc = v === 1 ? 0 : 0.18, glass = (x: number, y: number, z: number): boolean => { if (y < 0.93 || y > 1.3) return false; const q = (z - zc) / (cab / 2); if (Math.abs(x) > 0.62) return Math.abs(q) < 0.8 && Math.abs(q + 0.02) > 0.045; return Math.abs(q) > 0.62 && Math.abs(x) < 0.58; };
  b.sdf((x, y, z) => { const t = Math.abs(z) / (L / 2); let d = rbox(x, y, z, [0, 0.6, 0], [W / 2 - 0.05 * t * t, 0.3 - 0.05 * t * t, L / 2], 0.14); const k = 1 - Math.max(0, y - 0.9) * 0.55; d = smin(d, rbox(x / k, y, (z - zc) / k, [0, 1.08, 0], [0.74, 0.32, cab / 2], 0.14) * 0.86, 0.09); const m = nw / 2; for (let i = 0; i < m; i++) { const wz = -L / 2 + 0.78 + (i * (L - 1.62)) / Math.max(1, m - 1); d = Math.max(d, -(Math.hypot(y - 0.31, z - wz) - 0.39)); } return d; }, [-W / 2 - 0.08, 0.18, -L / 2 - 0.08], [W / 2 + 0.08, 1.5, L / 2 + 0.08], 0.052, { color: (x, y, z) => (glass(x, y, z) ? ink : y < 0.36 ? 0x2a2a2a : Math.abs(y - 0.62) < 0.03 && Math.abs(x) > 0.7 ? 0xb9b9b4 : c), ao: 0.2 });
  for (let i = 0; i < nw / 2; i++) for (const s of [-1, 1]) { const wz = -L / 2 + 0.78 + (i * (L - 1.62)) / Math.max(1, nw / 2 - 1); b.mat(M.pPlastic, 0x191919).cyl([s * (W / 2 - 0.22), 0.31, wz], [s * (W / 2 - 0.02), 0.31, wz], 0.31, 0.31, 24); b.mat(M.pMetal, 0xb5b7b6).cyl([s * (W / 2 - 0.02), 0.31, wz], [s * (W / 2 - 0.005), 0.31, wz], 0.18, 0.16, 18); }
  for (const s of [-1, 1]) { if (on) b.emit(X_EMIT, 0xfff0c8, 14); else b.mat(M.pPlastic, 0xd9d6c8); b.box(s * 0.6, 0.66, -L / 2 + 0.0, 0.26, 0.13, 0.05, { b: 0.02 }); b.emit(X_EMIT, 0xff2a18, on ? 2.2 : 0.4); b.box(s * 0.62, 0.68, L / 2 - 0.0, 0.26, 0.11, 0.04, { b: 0.015 }); if (on) b.lightRect([s * 0.6, 0.66, -L / 2 - 0.05], [-0.13, 0, 0], [0, 0.065, 0], [150, 135, 96], 0, 13); } if (on) b.lightRect([0, 0.68, L / 2 + 0.05], [0.7, 0, 0], [0, 0.05, 0], [6, 0.5, 0.3], 0, 4);
  poster(b, 'plate', 0, 0.44, -L / 2 - 0.045, 0.42, 0.13); b.push(0, 0, 0, 180); poster(b, 'plate', 0, 0.5, -L / 2 - 0.045, 0.42, 0.13); b.pop(); if (v === 1) b.mat(M.pMetal, 0xb39a5c).sphere(-W / 2 - 0.03, 0.85, 0.1, 0.035, 0.035, 0.035, 12);
  b.occBox(0, 0.6, 0, W, 0.65, L).occBox(0, 1.1, zc, 1.4, 0.55, cab, { solid: false });
});

/** mirror on a wall. What it shows is decided by the renderer, not by the room. */
defProp('mirror', (b, p) => { const w = num(p, 'w', 2.4), h = num(p, 'h', 1.6), f = num(p, 'f', 0.06), c = num(p, 'c', 0x6b4a2c); b.tess = 0.5; b.mat(X_MIRROR).quad([w / 2, -h / 2, -0.012], [-w / 2, -h / 2, -0.012], [-w / 2, h / 2, -0.012], [w / 2, h / 2, -0.012], [0, 0, 1, 1]); const low = num(p, 'floor', 0) > 0; /* down to the floor: one can walk into it, see world/glass.ts */ if (f > 0) { b.mat(num(p, 'gilt', 0) ? M.pPaint : M.pWood, c); for (const s of [-1, 1]) { b.box(s * (w / 2 + f / 2), low ? f / 2 : 0, -0.02, f, h + (low ? f : 2 * f), 0.04, { b: 0.01, skip: 'Z' }); if (s > 0 || !low) b.box(0, s * (h / 2 + f / 2), -0.02, w, f, 0.04, { b: 0.01, skip: 'Z', grain: 'x' }); } } });
/** where somebody has walked, with dust on their shoes: n prints, from the wall at z = 0 into the room. k 1: away from the wall, 0: towards it. e: how much of it is left at the end */
defProp('tracks', (b, p, r) => {
  const n = num(p, 'n', 8), k = num(p, 'k', 0), f = k ? 1 : -1; b.tess = 9; for (let i = 0; i < n; i++) {
    const s = (i + k) & 1 ? 1 : -1, z = 0.3 + i * 0.37 + r.range(-0.02, 0.02), a = s * 0.12 + r.range(-0.06, 0.06), x = -f * s * 0.095 + r.range(-0.012, 0.012), g = Math.max(num(p, 'e', 0.12), 1 - Math.pow(i / Math.max(6, n - 1), 1.6)) * num(p, 'd', 8), c = Math.cos(a), d = Math.sin(a), at = (u: number, v: number): [number, number, number] => { const X = u * f, Z = v * f; return [x + X * c - Z * d, 0.004, z + X * d + Z * c]; };
    for (const [v0, v1, w] of [[-0.06, 0.2, 0.088], [-0.185, -0.035, 0.072]]) { b.emit(X_SHADE, num(p, 'c', 0xcfc6b2), g); const l = [at(-w, v0), at(w, v0), at(w, v1), at(-w, v1)]; b.quad(l[1], l[0], l[3], l[2], [0, 0, 1, 1]); }
  }
});
/** shadow without an owner. k 0 person, 1 chair, 2 table */
defProp('shade', (b, p) => { const k = num(p, 'k', 0); if (k === 0) { b.occCyl(0, 0, 0.05, 1.45, 0.19, { solid: false }); b.occEll(0, 1.62, 0, 0.11, 0.14, 0.11); } else if (k === 1) { b.occBox(0, 0.45, 0, 0.44, 0.03, 0.44, { solid: false }).occBox(0, 0.75, 0.22, 0.44, 0.4, 0.03, { solid: false }); } else b.occBox(0, 0.74, 0, 1.4, 0.04, 0.8, { solid: false }); });
/** bare bulb on a cord; low 1 = hangs far too low */
defProp('bulb', (b, p) => { const l = num(p, 'l', 0.6), on = num(p, 'on', 1), I = num(p, 'i', 9) * on, k = hex(LIGHT_COLORS[num(p, 'lc', 3)]); b.tess = 0.5; b.mat(M.pPlastic, 0x1b1a18).cyl([0, -l, 0], [0, 0, 0], 0.004, 0.004, 5).cyl([0, -l - 0.05, 0], [0, -l, 0], 0.017, 0.014, 10); if (on) b.emit(X_EMIT, 0xffe0b0, 13); else b.mat(M.pPlastic, 0xc9c4b4); b.sphere(0, -l - 0.09, 0, 0.033, 0.042, 0.033, 14); if (on) b.lightSphere([0, -l - 0.1, 0], 0.07, [k[0] * I * 2.2, k[1] * I * 2.2, k[2] * I * 2.2], num(p, 'fl', 0), 8); });
/** tuft of the floor that kept going */
defProp('lump', (b, p, r) => { const w = num(p, 'w', 1.4), h = num(p, 'h', 0.28), m = num(p, 'm', M.carpetY), a = r.next() * 9; b.tess = 0.1; b.mat(m).tri().surf(26, 26, (u, v) => { const x = (u - 0.5) * 2, z = (0.5 - v) * 2, q = Math.hypot(x, z) + 0.12 * Math.sin(Math.atan2(z, x) * 3 + a), k = Math.max(0, 1 - q); return [x * w * 0.5, h * k * k * (3 - 2 * k) - 0.004, z * w * 0.5]; }); b.occEll(0, 0, 0, w * 0.32, h * 0.8, w * 0.32); });
/** round table with a cloth, for parties */
defProp('roundtable', (b, p) => { const r = num(p, 'r', 0.6), h = 0.74, c = num(p, 'c', 0xe9e4d4); b.tess = 0.2; b.mat(M.pFabric, c).cyl([0, h - 0.01, 0], [0, h, 0], r, r, 36); b.surf(90, 6, (u, v) => { const a = -u * 6.2832, f = (1 - v) * 0.035 * Math.sin(u * 6.2832 * 14), R = r + f + (1 - v) * 0.03; return [Math.cos(a) * R, h - (1 - v) * 0.42, Math.sin(a) * R]; }, { uv: [4, 0.5], two: true }); b.mat(M.pMetal, 0x77797a).cyl([0, 0, 0], [0, h, 0], 0.03, 0.03, 10).cyl([0, 0, 0], [0, 0.02, 0], 0.26, 0.26, 24); b.occCyl(0, 0, h - 0.3, h, r, { solid: false }).occCyl(0, 0, 0, h, r * 0.92, { light: false }); });
/** wall clock face large enough for a station; also used as a table */
defProp('wardrobe', (b, p) => { const w = num(p, 'w', 1.1), h = num(p, 'h', 1.95), d = 0.55, c = num(p, 'c', 0x7a5638), g = num(p, 'ajar', 0) / 100; b.tess = 0.3; b.mat(M.pWood, c).box(0, h / 2, -d / 2, w, h, d, { b: 0.008 }).box(0, h + 0.02, -d / 2 - 0.01, w + 0.07, 0.05, d + 0.06, { b: 0.012, grain: 'x' }); for (const s of [-1, 1]) { const x = s * (w / 4 + g / 4); b.mat(M.pWood, c).box(x, h / 2 + 0.03, -d - 0.008, w / 2 - 0.02 - g / 2, h - 0.12, 0.018, { b: 0.006 }).box(x, h / 2 + 0.03, -d - 0.018, w / 2 - 0.16 - g / 2, h - 0.3, 0.012, { b: 0.008 }); b.mat(M.pMetal, 0xb39a5c).sphere(s * (0.05 + g / 2), h * 0.5, -d - 0.034, 0.016, 0.016, 0.016, 8); } if (g > 0) b.mat(207).box(0, h / 2 + 0.03, -d - 0.002, g, h - 0.13, 0.004, { b: 0 }); b.occBox(0, h / 2, -d / 2, w, h, d); });
