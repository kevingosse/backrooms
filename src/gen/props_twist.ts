/**
 * What is on the walls of a corridor that is the same upside down (world/upside.ts). All of it hangs half way up, with its middle at 0, and looks the same from above and from below. For each there is another one just
 * like it on the other side, turned over (qr).
 */
import type { MB } from '../build/mb.ts';
import { V3, hex } from '../core/math.ts';
import { M, X_EMIT, X_WORD } from '../world/mats.ts';
import { LINE, WORDS_H, WORDS_W, spread } from '../world/words.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { curve } from './props_six.ts';
import { stencil } from './props_store.ts';
import { defProp, num } from './registry.ts';

const BRASS = 0xb08d4c, STEEL = 0xb9bfc0;

/** how far each kind of them comes out of the wall (m) */
export const PROUD = [0.028, 0.028, 0.008, 0.0385];
/** What runs along the wall, from x0 to x1 (m). It hides where the pattern of the wall begins anew. k: 0 a board that things may bump into, 1 a moulding, 2 a tube to hold on to, 3 rubber. e: its ends can be seen, 1 the left one, 2 the right one. The tube stops where something else is in its way: g: where (m, one after the other), gw: how far from there */
defProp('midrail', (b, p) => {
  const x0 = num(p, 'x0', -0.6), x1 = num(p, 'x1', 0.6), k = num(p, 'k', 0), c = num(p, 'c', 0x8a6a48), l = x1 - x0, x = (x0 + x1) / 2, e = num(p, 'e', 0), skip = 'Z' + (e & 1 ? '' : 'X') + (e & 2 ? '' : 'x'); b.tess = 0.6;
  if (k === 0) { b.mat(num(p, 'm', M.pPlastic), c).box(x, 0, -0.014, l, 0.12, 0.028, { b: 0.009, skip, grain: 'x' }); return; }
  if (k === 1) { b.mat(num(p, 'm', M.pWood), c).box(x, 0, -0.008, l, 0.086, 0.016, { b: 0.005, skip, grain: 'x' }); b.box(x, 0, -0.018, l, 0.04, 0.02, { b: 0.008, skip, grain: 'x' }); return; }
  if (k === 3) { b.mat(M.pPlastic, 0x1c1d1e).box(x, 0, -0.017, l, 0.17, 0.034, { b: 0.012, skip }); b.mat(M.pPlastic, c); b.quad([x1, -0.03, -0.0385], [x0, -0.03, -0.0385], [x0, 0.03, -0.0385], [x1, 0.03, -0.0385]); return; }
  b.mat(M.pPaint, c).box(x, 0, -0.004, l, 0.062, 0.008, { b: 0.002, skip }); const gw = num(p, 'gw', 0.2), at = String(p.g ?? '').split(',').filter(Boolean).map(Number).sort((q, w) => q - w), Z = -0.062, r = 0.019; let from = x0 + (e & 2 ? 0.13 : 0), free = !!(e & 2);
  for (const [to, end] of [...at.map((q): [number, boolean] => [q - gw, true]), [x1 - (e & 1 ? 0.13 : 0), !!(e & 1)] as [number, boolean]]) {
    const n = to - from; if (n > 0.1) {
      b.mat(M.pMetal, STEEL).cyl([from, 0, Z], [to, 0, Z], r, r, 12, { rings: Math.ceil(n / 0.6), cap0: false, cap1: false }); if (free) b.sphere(from, 0, Z, r * 0.8, r, r, 10); if (end) b.sphere(to, 0, Z, r * 0.8, r, r, 10);
      const m = Math.max(1, Math.round(n / 1.2)); for (let i = 0; i < m; i++) { const q = from + ((i + 0.5) * n) / m; b.box(q, 0, -0.03, 0.022, 0.02, 0.05, { b: 0, skip: 'zZ' }); b.box(q, 0, -0.011, 0.05, 0.05, 0.008, { b: 0.002, skip: 'Z' }); }
    }
    from = to + gw * 2; free = true;
  }
});
/** how far to the left and the right of its middle a lamp reaches (m) */
export const lampHalf = (p: Record<string, number | string>): number => { const k = Number(p.k ?? 0), l = Number(p.l ?? (k === 3 ? 0.34 : 1.2)); return k === 0 ? l / 2 : k === 1 ? 0.1 : k === 2 ? 0.147 : l / 2 + 0.022; };

/** A lamp on the wall. k: 0 a tube, l (m) long, 1 a shade that is open above and below, 2 a round one behind glass, with bars (m), 3 a square of glass, l by l. c: which of LIGHT_COLORS, i: how strong */
defProp('walllamp', (b, p) => {
  const k = num(p, 'k', 0), l = num(p, 'l', k === 3 ? 0.34 : 1.2), col = LIGHT_COLORS[num(p, 'c', 1)], h = hex(col), I = num(p, 'i', 20), mc = num(p, 'mc', k === 1 ? BRASS : 0xdfe1dc), r = num(p, 'r', 8), L = (q: number): V3 => [h[0] * q, h[1] * q, h[2] * q];
  /** up along the wall, and down along it */
  const wash = (y: number, z: number, u: number, v: number, q: number): void => { b.lightRect([0, y, z], [0, 0, v], [u, 0, 0], L(q), 0, r).up(); b.lightRect([0, -y, z], [u, 0, 0], [0, 0, v], L(q), 0, r).up(); };
  if (k === 0) {
    b.tess = 0.6; b.mat(M.pPaint, mc).box(0, 0, -0.02, l, 0.058, 0.04, { b: 0.006, skip: 'Z' }); b.emit(X_EMIT, col, 13).cyl([-l / 2 + 0.03, 0, -0.064], [l / 2 - 0.03, 0, -0.064], 0.013, 0.013, 10, { rings: 3 });
    b.mat(M.pPlastic, 0xe8e8e0); for (const s of [-1, 1]) b.box(s * (l / 2 - 0.02), 0, -0.058, 0.03, 0.036, 0.04, { b: 0.004, skip: 'Z' });
    b.lightRect([0, 0, -0.085], [-l / 2, 0, 0], [0, 0.035, 0], L(I * 2.2), 0, r).up(); wash(0.04, -0.066, l / 2, 0.02, I * 1.6); return;
  }
  if (k === 1) {
    const H = 0.3, R = 0.095; b.tess = 0.3; b.mat(M.pMetal, mc).box(0, 0, -0.01, 0.11, 0.2, 0.02, { b: 0.004, skip: 'Z' });
    b.mat(num(p, 'm', M.pPlastic), num(p, 'sc', 0xe9dcc0)).surf(16, 6, (u, v) => { const a = Math.PI + u * Math.PI; return [Math.cos(a) * R, (v - 0.5) * H, Math.sin(a) * R * 0.92 - 0.004]; }, { two: true }); b.mat(M.pMetal, mc); for (const s of [-1, 1]) b.surf(16, 1, (u, v) => { const a = Math.PI + u * Math.PI, q = R + 0.003; return [Math.cos(a) * q, s * (H / 2 - 0.006) + (v - 0.5) * 0.016, Math.sin(a) * q * 0.92 - 0.004]; }, { two: true });
    b.emit(X_EMIT, col, 9).cyl([0, -0.07, -0.046], [0, 0.07, -0.046], 0.022, 0.022, 10); wash(H / 2 + 0.01, -R * 0.5, 0.07, 0.04, I); return;
  }
  if (k === 2) {
    const R = 0.125, n = 24; b.mat(M.pPaint, mc).surf(n, 3, (u, v) => { const a = u * Math.PI * 2, i = Math.round(v * 3), q = [R + 0.022, R + 0.022, R + 0.008, R - 0.006][i], z = [0, -0.026, -0.04, -0.04][i]; return [Math.sin(a) * q, Math.cos(a) * q, z]; });
    b.emit(X_EMIT, col, 4.6).surf(n, 6, (u, v) => { const a = u * Math.PI * 2, t = (1 - v) * Math.PI * 0.5, q = Math.max(0.0016, Math.sin(t) * (R - 0.004)); return [Math.sin(a) * q, Math.cos(a) * q, -0.036 - Math.cos(t) * 0.062]; });
    if (num(p, 'm', 1)) { b.mat(M.pPaint, mc); for (const a of [0, Math.PI / 2]) b.tube(Array.from({ length: 9 }, (_, i): V3 => { const t = (i / 8 - 0.5) * Math.PI, q = Math.sin(t) * (R + 0.006); return [Math.cos(a) * q, Math.sin(a) * q, -0.036 - Math.cos(t) * 0.074]; }), 0.0055, 5, false); }
    b.lightSphere([0, 0, -0.12], 0.09, L(I), 0, r).up(); return;
  }
  b.tess = 2; b.mat(M.pPaint, mc); const f = 0.022, w = l + f * 2; for (const s of [-1, 1]) { b.box(0, s * (l / 2 + f / 2), -0.03, w, f, 0.06, { b: 0.003, skip: 'Z' }); b.box(s * (l / 2 + f / 2), 0, -0.03, f, l, 0.06, { b: 0.003, skip: 'ZyY' }); }
  b.emit(X_EMIT, col, 3.4).quad([l / 2, -l / 2, -0.048], [-l / 2, -l / 2, -0.048], [-l / 2, l / 2, -0.048], [l / 2, l / 2, -0.048]); b.lightRect([0, 0, -0.07], [-l / 2, 0, 0], [0, l / 2, 0], L(I), 0, r).up();
});

/** how wide the plate is on which that is written. t: the first half of it, m: what stands in the middle, h: how high the letters are */
export const plateWidth = (t: string, m = '', h = 0.13): number => Math.round((spread(t).w * 2 + spread(m).w) * h * 50 + 6) / 50;
/** Half of a plate, the left one, with half of what is written on it. The other half is the same, turned over: an S is an S, and a W is an M */
defProp('halfplate', (b, p) => {
  const t = String(p.t ?? 'NO'), m = String(p.m ?? ''), h = num(p, 'h', 0.13), w = plateWidth(t, m, h) / 2, H = h + num(p, 'g', 0.1), d = 0.036, pc = num(p, 'pc', 0xe9e6da), ink = num(p, 'c', 0x23272b), Z = -d - 0.004, f = 0.014, e = 0.009; b.tess = 0.4;
  b.mat(M.pPaint, pc).quad([w, -H / 2, -d], [0, -H / 2, -d], [0, H / 2, -d], [w, H / 2, -d]); b.quad([w, -H / 2, 0], [0, -H / 2, 0], [0, -H / 2, -d], [w, -H / 2, -d]); b.quad([w, H / 2, -d], [0, H / 2, -d], [0, H / 2, 0], [w, H / 2, 0]); b.quad([w, -H / 2, 0], [w, -H / 2, -d], [w, H / 2, -d], [w, H / 2, 0]);
  b.mat(M.pPaint, ink); const bar = (x0: number, y0: number, x1: number, y1: number): unknown => b.quad([x1, y0, Z], [x0, y0, Z], [x0, y1, Z], [x1, y1, Z]); bar(0, -H / 2 + f, w - f, -H / 2 + f + e); bar(0, H / 2 - f - e, w - f, H / 2 - f); bar(w - f - e, -H / 2 + f + e, w - f, H / 2 - f - e);
  const a = spread(t).w, q = spread(m).w; if (t) sign(b, t, ((q + a) / 2) * h, Z, h, ink); if (m) sign(b, m, 0, Z, h, ink);
});
/** letters, and what else can be put on a plate: + and = */
function sign(b: MB, t: string, x: number, z: number, h: number, ink: number): void {
  const q = t.replace(/[+=]/g, '_'), { at, w } = spread(q); stencil(b, q, x, 0, z, h, ink); b.mat(M.pPaint, ink);
  const bar = (X: number, y: number, a: number, c: number): unknown => b.quad([X + a, y - c, z], [X - a, y - c, z], [X - a, y + c, z], [X + a, y + c, z]);
  [...t].forEach((k, i) => { const X = x + (w / 2 - at[i]) * h, l = h * 0.27, s = h * 0.0775; if (k === '=') { bar(X, h * 0.16, l, s); bar(X, -h * 0.16, l, s); } if (k === '+') { bar(X, 0, l, s); bar(X, l / 2 + s / 2, s, l / 2 - s / 2); bar(X, -l / 2 - s / 2, s, l / 2 - s / 2); } });
}

/** Round somebody who lay on the floor. x: to the right, z: down, as on a map with their head at the top (m) */
const LAIN: [number, number][] = [[-0.055, -0.655], [-0.1, -0.74], [-0.097, -0.85], [0, -0.915], [0.1, -0.86], [0.115, -0.745], [0.06, -0.655], [0.15, -0.615], [0.25, -0.625], [0.44, -0.68], [0.6, -0.83], [0.665, -0.94], [0.74, -0.99], [0.8, -0.93], [0.74, -0.82], [0.64, -0.69], [0.51, -0.565], [0.36, -0.52], [0.215, -0.47], [0.17, -0.3], [0.15, -0.14], [0.185, 0.02], [0.265, 0.22], [0.285, 0.42], [0.245, 0.62], [0.225, 0.8], [0.3, 0.9], [0.26, 0.95], [0.14, 0.915], [0.115, 0.78], [0.12, 0.58], [0.115, 0.42], [0.06, 0.24], [0, 0.125], [-0.14, 0.235], [-0.265, 0.33], [-0.2, 0.44], [-0.1, 0.58], [-0.02, 0.66], [0, 0.73], [-0.06, 0.77], [-0.17, 0.71], [-0.24, 0.6], [-0.36, 0.46], [-0.48, 0.345], [-0.49, 0.24], [-0.4, 0.165], [-0.28, 0.09], [-0.185, 0], [-0.145, -0.15], [-0.165, -0.32], [-0.18, -0.42], [-0.255, -0.4], [-0.355, -0.335], [-0.3, -0.2], [-0.265, -0.09], [-0.25, -0.01], [-0.3, 0.04], [-0.365, 0], [-0.375, -0.11], [-0.42, -0.24], [-0.51, -0.35], [-0.5, -0.43], [-0.4, -0.5], [-0.28, -0.59], [-0.17, -0.63]];
/** one line, all the way round, and a little further at the end */
defProp('chalked', (b, p, r) => {
  const n = LAIN.length, from = r.int(n), l = curve(Array.from({ length: n + 3 }, (_, i): V3 => { const [x, z] = LAIN[(from + i) % n], q = i > n - 1 ? 0.012 : 0; return [x + r.range(-0.006, 0.006) + q, 0.004, z + r.range(-0.006, 0.006) - q]; }), 5), W = 0.042, c = num(p, 'c', 0xe9e6da); let s = r.next() * 2;
  const side = l.map((_, i) => { const a = l[Math.max(0, i - 1)], d = l[Math.min(l.length - 1, i + 1)], x = d[0] - a[0], z = d[2] - a[2], k = Math.hypot(x, z) || 1; return [z / k, -x / k]; }), at = (i: number, k: number): V3 => [l[i][0] + side[i][0] * k * W, l[i][1], l[i][2] + side[i][1] * k * W], u = (s: number): number => { const t = (s / 2.2) % 2; return (LINE.x + 4 + (LINE.w - 8) * (t > 1 ? 2 - t : t)) / WORDS_W; };
  for (let i = 0; i < l.length - 1; i++) { const e = Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][2] - l[i][2]); b.emit(X_WORD, c, 1).quad(at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1), [u(s), (LINE.y + LINE.h) / WORDS_H, u(s + e), LINE.y / WORDS_H], 9); s += e; }
});
