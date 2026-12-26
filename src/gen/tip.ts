/** Over it goes. The last thing that can be done to an object, see buildProp: it lies on whichever side it has come to rest on, and that is on the floor */
import { MB } from '../build/mb.ts';
import { V3 } from '../core/math.ts';
import { X_SHADE, isInk } from '../world/mats.ts';

/** towards which side: 0 its front (-z), 90 its +x. And what is up goes that way, by o degrees */
export function tipping(a: number, o: number): (x: number, y: number, z: number) => V3 {
  const A = (a * Math.PI) / 180, O = (o * Math.PI) / 180, tx = Math.sin(A), tz = -Math.cos(A), c = Math.cos(O), s = Math.sin(O);
  return (x, y, z) => { const u = x * tx + z * tz, k = u * c + y * s - u; return [x + k * tx, y * c - u * s, z + k * tz]; };
}
/** its shadow on the floor stays behind */
const flat = (b: MB, i: number): boolean => b.m[i * 4] === X_SHADE && b.p[i * 3 + 1] < 0.02;

/** Nobody was ever going to see these from below, or from behind, and so there is nothing there. When they lie, one sees the inside of the rest of them, and not whatever is behind them. (test/topple.test.ts finds those that are missing) */
export const HOLLOW = new Set(['table', 'plate', 'showcase', 'wchairs', 'boardtable', 'jug', 'booth', 'hydrant', 'chest', 'mug', 'bin', 'lamp', 'oddments', 'bodytable', 'footlamp', 'elephant', 'lamppost', 'house', 'tree', 'mailbox', 'placard', 'vendcase', 'paper', 'setting', 'plinth', 'partyhat', 'candle', 'plant']);
function lined(b: MB): void {
  const to = new Map<number, number>(), l = b.idx, n = l.length, at = (i: number): number => {
    let k = to.get(i); if (k === undefined) { k = b.verts; to.set(i, k); for (const [q, m] of [[b.p, 3], [b.n, 3], [b.ln, 3], [b.uv, 2], [b.c, 4], [b.m, 4]] as [number[], number][]) for (let e = 0; e < m; e++) q.push(q === b.n || q === b.ln ? -q[i * m + e] : q[i * m + e]); } return k;
  };
  for (let i = 0; i < n; i += 3) if (!isInk(b.m[l[i] * 4])) l.push(at(l[i]), at(l[i + 2]), at(l[i + 1]));
}

export function tip(b: MB, type: string, a: number, o: number): void {
  if (HOLLOW.has(type)) lined(b);
  const f = tipping(a, o), P = b.p, A = (a * Math.PI) / 180, tx = Math.sin(A), tz = -Math.cos(A), idx = b.idx; let n = 0;
  for (let i = 0; i < idx.length; i += 3) if (!(flat(b, idx[i]) && flat(b, idx[i + 1]) && flat(b, idx[i + 2]))) { idx[n++] = idx[i]; idx[n++] = idx[i + 1]; idx[n++] = idx[i + 2]; } idx.length = n;
  for (const l of [P, b.n, b.ln]) for (let i = 0; i < l.length; i += 3) [l[i], l[i + 1], l[i + 2]] = f(l[i], l[i + 1], l[i + 2]);
  let low = 1e9; for (const i of idx) low = Math.min(low, P[i * 3 + 1]); if (!idx.length) for (const c of b.col) for (let i = 0; i < 8; i++) low = Math.min(low, f(...corner(c, i))[1]); if (low > 1e8) low = 0; const up = 0.002 - low;
  for (let i = 1; i < P.length; i += 3) P[i] += up;
  for (const q of b.occ) { const y = (q.yaw * Math.PI) / 180, c = Math.cos(y), s = Math.sin(y), m = q.m ?? [c, 0, s, 0, 1, 0, -s, 0, c]; [q.x, q.y, q.z] = f(q.x, q.y, q.z); q.y += up; q.yaw = 0; q.m = [0, 3, 6].flatMap((i) => f(m[i], m[i + 1], m[i + 2])); }
  for (const l of b.lights) { [l.x, l.y, l.z] = f(l.x, l.y, l.z); l.y += up; l.n = f(...l.n); l.u = f(...l.u); l.v = f(...l.v); }
  // what one bumps into stays a box that stands upright, as large as it has to be
  b.col = b.col.map((c) => { let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 8; i++) { const [x, y, z] = f(...corner(c, i)), u = x * tx + z * tz, w = -x * tz + z * tx; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const u = (u0 + u1) / 2, w = (w0 + w1) / 2; return { t: 0 as const, x: u * tx - w * tz, z: u * tz + w * tx, hx: (w1 - w0) / 2, hz: (u1 - u0) / 2, yaw: a, y0: y0 + up, y1: y1 + up }; });
  // and it has a new shadow, where it touches the floor
  let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; for (const i of idx) { if (P[i * 3 + 1] > 0.16) continue; const x = P[i * 3], z = P[i * 3 + 2], u = x * tx + z * tz, w = -x * tz + z * tx; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); }
  if (u1 > u0 && w1 > w0) { const m = 0.05 + 0.1 * Math.min(1, u1 - u0, w1 - w0), at = (u: number, w: number): V3 => [u * tx - w * tz, 0.0035, u * tz + w * tx]; b.emit(X_SHADE, 0x000000, 6.5).quad(at(u0 - m, w0 - m), at(u0 - m, w1 + m), at(u1 + m, w1 + m), at(u1 + m, w0 - m), [0, 0, 1, 1]); }
}
function corner(c: MB['col'][number], i: number): V3 { const y = (c.yaw * Math.PI) / 180, k = Math.cos(y), s = Math.sin(y), x = i & 1 ? c.hx : -c.hx, z = i & 2 ? c.hz : -c.hz; return [c.x + x * k - z * s, i & 4 ? c.y1 : c.y0, c.z + x * s + z * k]; }
