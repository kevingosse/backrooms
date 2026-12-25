/**
 * What has happened in the snow before anybody came. Somebody has got up from the table, and their chair is still bare. One can see which way they have gone, and how far. They have been standing there ever since, so that there is
 * snow on their hat and on their shoulders, and there is nothing else to be seen of them (game/snow.ts).
 */
import { DX, DZ } from '../core/iso.ts';
import { lerp } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { CELL, addProp, floorAt, getEdge, isOpen, onFoot } from '../world/sheet.ts';
import type { PropInst } from '../world/sheet.ts';
import type { Deco } from './decor.ts';
import type { Room } from './gen.ts';
import type { SheetSpec } from './make.ts';

/** how much room each of the scenes takes up around its middle (m) */
export const ROOMY: Record<string, number> = { feast: 1.9, car: 2.6, workplace: 1.9, evening: 2.5, busline: 2.7, audience: 2.7, sleeper: 1.6, xmastree: 1.4, concert: 2 };
/** and what they are, in the order in which the list counts them (game/finds.ts) */
export const SCENES = Object.keys(ROOMY);
/** how fine the squares are on which they have found their way (m) */
const F = CELL / 3;
type P2 = [number, number];

export function trodden(D: Deco, spec: SheetSpec): void { for (const R of D.g.rooms) if (R.hall?.kind === 'snow') { const r = new RNG(hashInts(D.g.s.seed, 983, R.id)); blown(D, R, r); alone(D, R, r); } void spec; }

function blown(D: Deco, R: Room, r: RNG): void {
  const g = D.g, s = g.s; for (const c of R.cells) for (let d = 0; d < 4; d++) {
    const x = g.X(c), z = g.Z(c), X = x + DX[d], Z = z + DZ[d], n = Z * g.W + X; if (!isOpen(s, X, Z) || s.room[n] === s.room[c] || !onFoot(getEdge(s, x, z, d)) || s.frozen[n] || s.wet[n] || s.tilt[n] || s.fMat[n] === M.snow || s.floorH[n] !== s.floorH[c]) continue;
    const on = (e: number): number => { const a = x + DX[e], b = z + DZ[e]; return isOpen(s, a, b) && s.room[b * g.W + a] === s.room[c] && isOpen(s, a + DX[d], b + DZ[d]) && s.room[(b + DZ[d]) * g.W + a + DX[d]] === s.room[n] && onFoot(getEdge(s, a, b, d)) ? 1 : 0; };
    addProp(s, 'blown', (x + 0.5 + DX[d] / 2) * CELL, s.floorH[n] / 100, (z + 0.5 + DZ[d] / 2) * CELL, d * 90, { r: on((d + 1) & 3), l: on((d + 3) & 3) }, { seed: r.int(1 << 30) });
  }
}

function alone(D: Deco, R: Room, r: RNG): void {
  const g = D.g, s = g.s, own = new Set(R.cells), at = (x: number, z: number): number => Math.floor(z / CELL) * g.W + Math.floor(x / CELL), here = s.props.filter((p) => own.has(at(p.x, p.z))), sets = here.filter((p) => ROOMY[p.type]), lamps = here.filter((p) => p.type === 'yardlamp'); if (!lamps.length || !r.chance(0.86)) return;
  // the chair that somebody has pushed back, and where one stands when one has got up from it
  const table = sets.find((p) => p.type === 'feast' && p.p.qs === 1 && (p.p.bare as number) >= 0); let from: P2 | null = null; if (table) from = chair(table);
  const near = (x: number, z: number, more: number): boolean => sets.some((p) => p !== table && Math.hypot(p.x - x, p.z - z) < ROOMY[p.type] + more) || (!!table && Math.hypot(table.x - x, table.z - z) < 1.55 + more);
  const free = (x: number, z: number): boolean => { const c = at(x, z); if (!own.has(c) || s.frozen[c]) return false; for (const [a, b] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) if (!own.has(at(x + a, z + b))) return false; return !near(x, z, 0) || (!!from && Math.hypot(from[0] - x, from[1] - z) < 0.9); };
  if (!from) { const doors: P2[] = []; for (const c of R.cells) for (let d = 0; d < 4; d++) { const x = g.X(c), z = g.Z(c); if (isOpen(s, x + DX[d], z + DZ[d]) && s.room[c + DX[d] + DZ[d] * g.W] !== R.id && onFoot(getEdge(s, x, z, d)) && free((x + 0.5) * CELL - DX[d] * 0.2, (z + 0.5) * CELL - DZ[d] * 0.2)) doors.push([(x + 0.5) * CELL - DX[d] * 0.2, (z + 0.5) * CELL - DZ[d] * 0.2]); } if (!doors.length) return; from = r.pick(doors); }
  for (let i = 0; i < 240; i++) {
    const c = r.pick(R.cells), x = (g.X(c) + r.range(0.2, 0.8)) * CELL, z = (g.Z(c) + r.range(0.2, 0.8)) * CELL, l = Math.min(...lamps.map((p) => Math.hypot(p.x - x, p.z - z))), far = Math.hypot(x - from[0], z - from[1]); if (l < 2.4 || l > (i < 120 ? 5.4 : 6.4) || far < 4.5 || far > (i < 120 ? 15 : 22) || near(x, z, i < 120 ? 1.1 : 0.6) || !free(x, z) || DX.some((a, d) => !own.has(at(x + a * 1.5, z + DZ[d] * 1.5)))) continue;
    const w = route(free, from, [x, z]); if (!w) continue; let L = 0; for (let j = 1; j < w.length; j++) L += Math.hypot(w[j][0] - w[j - 1][0], w[j][1] - w[j - 1][1]); if (L > far * 1.6 + 2) continue;
    const y = floorAt(s, at(x, z), x, z) / 100, foot = (a: number, side: number, wide: number, out: number): void => { const [X, Z] = along(w, a), [u, v] = along(w, Math.min(L, a + 0.25)), [m, n] = along(w, Math.max(0, a - 0.25)), yaw = Math.atan2(u - m, -(v - n)) + r.range(-0.04, 0.04), px = X + Math.cos(yaw) * wide * side, pz = Z + Math.sin(yaw) * wide * side; if (own.has(at(px, pz))) addProp(s, 'step', Math.round(px * 100) / 100, y, Math.round(pz * 100) / 100, Math.round(((yaw + out * side) * 180) / Math.PI), { s: side, d: Math.round(lerp(0.52, 0.66, a / L) * 100) / 100 }, { seed: r.int(1 << 30) }); };
    let side = r.sign(); for (let a = 0.35; a < L - 0.45; a += r.range(0.62, 0.72)) { foot(a, side, 0.085, 0.1); side = -side; }
    const [m, n] = along(w, Math.max(0, L - 0.6)); addProp(s, 'stander', Math.round(x * 100) / 100, y - 0.1, Math.round(z * 100) / 100, Math.round((Math.atan2(x - m, -(z - n)) * 180) / Math.PI), { qs: 2, qsy: 0.1, lone: 1 }, { seed: r.int(1 << 30) }); return;
  }
}
/** next to the chair that has been pushed back. See 'feast' in props_snow.ts */
function chair(p: PropInst): P2 { const n = (p.p.n as number) ?? 3, i = p.p.bare as number, s = i < n ? 1 : -1, x = ((i % n) - (n - 1) / 2) * 0.66, z = s * 1.72, a = (p.yaw * Math.PI) / 180; return [p.x + x * Math.cos(a) - z * Math.sin(a), p.z + x * Math.sin(a) + z * Math.cos(a)]; }
function along(l: P2[], s: number): P2 { for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (s <= d && d > 0) return [lerp(l[i - 1][0], l[i][0], s / d), lerp(l[i - 1][1], l[i][1], s / d)]; s -= d; } return l[l.length - 1]; }
/** the way somebody would go: round whatever is there, and otherwise straight on */
function route(free: (x: number, z: number) => boolean, a: P2, b: P2): P2[] | null {
  const key = (i: number, j: number): number => i * 4096 + j, A = [Math.round(a[0] / F), Math.round(a[1] / F)], B = [Math.round(b[0] / F), Math.round(b[1] / F)], up = new Map<number, number>([[key(A[0], A[1]), -1]]), far = new Map<number, number>([[key(A[0], A[1]), 0]]), q: number[][] = [[key(A[0], A[1])]], end = key(B[0], B[1]);
  for (let d = 0; d < q.length && d < 700 && !(far.get(end)! <= d); d++) for (const k of q[d] ?? []) { if (far.get(k) !== d) continue; const i = Math.floor(k / 4096), j = k % 4096; for (let e = 0; e < 8; e++) { const u = [1, 1, 0, -1, -1, -1, 0, 1][e], v = [0, 1, 1, 1, 0, -1, -1, -1][e], n = key(i + u, j + v), t = d + (u && v ? 14 : 10); if ((far.get(n) ?? 1e9) <= t || (n !== end && !free((i + u) * F, (j + v) * F))) continue; far.set(n, t); up.set(n, k); (q[t] ??= []).push(n); } }
  if (!up.has(end)) return null; const l: P2[] = []; for (let k = end; k >= 0; k = up.get(k)!) l.push([Math.floor(k / 4096) * F, (k % 4096) * F]); l.reverse(); l[0] = a; l[l.length - 1] = b;
  const ok = (p: P2, o: P2): boolean => { const n = Math.ceil(Math.hypot(o[0] - p[0], o[1] - p[1]) / 0.15); for (let i = 1; i < n; i++) if (!free(lerp(p[0], o[0], i / n), lerp(p[1], o[1], i / n))) return false; return true; }, o: P2[] = [a];
  for (let i = 0; i < l.length - 1; ) { let j = l.length - 1; while (j > i + 1 && !ok(l[i], l[j])) j--; o.push(l[j]); i = j; }
  let w = o; for (let n = 0; n < 2 && w.length > 2; n++) { const e: P2[] = [w[0]]; for (let i = 0; i < w.length - 1; i++) { const p = w[i], v = w[i + 1]; if (i) e.push([lerp(p[0], v[0], 0.25), lerp(p[1], v[1], 0.25)]); if (i < w.length - 2) e.push([lerp(p[0], v[0], 0.75), lerp(p[1], v[1], 0.75)]); } e.push(w[w.length - 1]); w = e; } return w;
}
