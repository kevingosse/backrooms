/** How somebody walks who is not the player: which way they go, and what their feet do. For those on the wall of monitors, and for whoever has come out of the lift. */
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { SUB } from '../world/flood.ts';
import { CELL, EDGE_HI, EDGE_LO, isOpen, sideKind } from '../world/sheet.ts';
import type { Place } from './world.ts';

/** how fast (m/s), and how wide the squares are on which they find their way (m) */
export const WALK = 1.3, GRAIN = CELL / SUB;
export type Way = [number, number][];
/** on a grid of 20 cm: how far it is to there, in tenths of a square, from which square one gets there, and all that can be reached */
export interface Flow { up: Int32Array; far: Int32Array; list: number[]; w: number }
/** somebody who walks along something */
export interface Walk { way: Way; at: number; v: number; x: number; z: number; yaw: number; phase: number; step: number }

export function free(p: Place, x: number, z: number): boolean { const s = p.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return isOpen(s, X, Z) && p.g!.b.way[(Z * s.w + X) * SUB * SUB + Math.floor(z / GRAIN - Z * SUB) * SUB + Math.floor(x / GRAIN - X * SUB)] === 2; }
/** can that be seen from there: over what is in between, through the doors, and past everything that stands about? */
export function clear(p: Place, a: [number, number, number], b: [number, number, number]): boolean {
  const g = p.g!.b, s = p.s!, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], n = Math.ceil(Math.hypot(dx, dy, dz) / 0.12); let X = Math.floor(a[0] / CELL), Z = Math.floor(a[2] / CELL);
  const through = (x: number, z: number, d: number, y: number): boolean => { const k = sideKind(s, x, z, d), h = y * 100 - s.floorH[z * s.w + x]; return h >= EDGE_LO[k] && h <= EDGE_HI[k]; };
  for (let i = 1; i <= n; i++) {
    const x = a[0] + (dx * i) / n, y = a[1] + (dy * i) / n, z = a[2] + (dz * i) / n, U = Math.floor(x / CELL), V = Math.floor(z / CELL), c = V * s.w + U; if (!isOpen(s, U, V)) return false;
    if (U !== X || V !== Z) { const e = U > X ? 1 : 3, f = V > Z ? 2 : 0; if (!(V === Z ? through(X, Z, e, y) : U === X ? through(X, Z, f, y) : (isOpen(s, U, Z) && through(X, Z, e, y) && through(U, Z, f, y)) || (isOpen(s, X, V) && through(X, Z, f, y) && through(X, V, e, y)))) return false; X = U; Z = V; }
    if (i < n) for (let k = g.colStart[c]; k < g.colStart[c + 1]; k++) { const o = g.col[g.colList[k]]; if (y < o.y0 || y > o.y1) continue; const q = (o.yaw * Math.PI) / 180, u = x - o.x, v = z - o.z; if (o.t === 1 ? Math.hypot(u, v) < o.hx : Math.abs(u * Math.cos(q) + v * Math.sin(q)) < o.hx && Math.abs(v * Math.cos(q) - u * Math.sin(q)) < o.hz) return false; }
  }
  return true;
}
/** how far everything is from x, z on foot, up to so many metres, and from where one gets there. to: that is where they want to go, and the rest does not matter */
export function spread(p: Place, x: number, z: number, max: number, ok: ((c: number) => boolean) | null = null, to: [number, number] | null = null): Flow {
  const s = p.s!, w = s.w * SUB, h = s.h * SUB, up = new Int32Array(w * h).fill(-1), far = new Int32Array(w * h).fill(1 << 30), can = new Uint8Array(w * h), list: number[] = [], q: number[][] = [], way = p.g!.b.way, box = s.cabin && s.room[Math.floor(z / CELL) * s.w + Math.floor(x / CELL)] !== s.cabin.room ? s.cabin.room : s.rotor?.room ?? -1; /* nobody gets into the lift by walking through its doors, and the round door is only for those who push it */ let I = Math.floor(x / GRAIN), J = Math.floor(z / GRAIN);
  const fits = (i: number, j: number): boolean => { if (i < 0 || j < 0 || i >= w || j >= h) return false; const k = j * w + i; let v = can[k]; if (!v) { const X = (i / SUB) | 0, Z = (j / SUB) | 0; can[k] = v = isOpen(s, X, Z) && s.room[Z * s.w + X] !== box && way[(Z * s.w + X) * SUB * SUB + (j - Z * SUB) * SUB + i - X * SUB] === 2 && (!ok || ok(Z * s.w + X)) ? 1 : 2; } return v === 1; };
  if (!fits(I, J)) { let b = 9; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (Math.hypot(i, j) < b && fits(I + i, J + j)) b = Math.hypot(i, j); if (b === 9) return { up, far, list, w }; find: for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (Math.hypot(i, j) === b && fits(I + i, J + j)) { I += i; J += j; break find; } }
  const top = (max * 10) / GRAIN, add = (k: number, d: number, from: number): void => { if (d > top || far[k] <= d) return; if (far[k] === 1 << 30) list.push(k); far[k] = d; up[k] = from; (q[d] ??= []).push(k); }, goal = to ? Math.floor(to[1] / GRAIN) * w + Math.floor(to[0] / GRAIN) : -1; add(J * w + I, 0, -1);
  for (let d = 0; d < q.length; d++) { if (goal >= 0 && far[goal] < d - 60) break; for (const k of q[d] ?? []) { if (far[k] !== d) continue; const i = k % w, j = (k / w) | 0; let tight = 0; for (let e = 0; e < 8; e++) if (!fits(i + [1, 1, 0, -1, -1, -1, 0, 1][e], j + [0, 1, 1, 1, 0, -1, -1, -1][e])) tight++;
    for (let e = 0; e < 8; e++) { const a = [1, 1, 0, -1, -1, -1, 0, 1][e], b = [0, 1, 1, 1, 0, -1, -1, -1][e]; if (!fits(i + a, j + b) || (a && b && (!fits(i + a, j) || !fits(i, j + b)))) continue; add((j + b) * w + i + a, d + (a && b ? 14 : 10) + tight * 3, k); } } }
  return { up, far, list, w };
}
/** from where the spreading began to that place, the way somebody would go who knows it */
export function route(p: Place, f: Flow, to: number): Way {
  const l: Way = []; for (let k = to; k >= 0; k = f.up[k]) l.push([((k % f.w) + 0.5) * GRAIN, (((k / f.w) | 0) + 0.5) * GRAIN]); l.reverse(); const o: Way = l.length ? [l[0]] : [], ok = (a: [number, number], b: [number, number]): boolean => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); for (let i = 1; i < n; i++) if (!free(p, lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n))) return false; return true; };
  for (let i = 0; i < l.length - 1; ) { let j = Math.min(l.length - 1, i + 24); while (j > i + 1 && !ok(l[i], l[j])) j--; o.push(l[j]); i = j; }
  let r = o; for (let n = 0; n < 2 && r.length > 2; n++) { const e: Way = [r[0]]; for (let i = 0; i < r.length - 1; i++) { const a = r[i], b = r[i + 1]; if (i) e.push([lerp(a[0], b[0], 0.25), lerp(a[1], b[1], 0.25)]); if (i < r.length - 2) e.push([lerp(a[0], b[0], 0.75), lerp(a[1], b[1], 0.75)]); } e.push(r[r.length - 1]); r = e; } return r; // nobody walks round corners like a machine
}
export function near(f: Flow, x: number, z: number, r = 0.7): number { let b = -1, bd = r; for (const k of f.list) { const d = Math.hypot(((k % f.w) + 0.5) * GRAIN - x, (((k / f.w) | 0) + 0.5) * GRAIN - z); if (d < bd) { bd = d; b = k; } } return b; }
export function long(l: Way): number { let n = 0; for (let i = 1; i < l.length; i++) n += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return n; }
export function along(l: Way, s: number): [number, number] { for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (s <= d && d > 0) return [lerp(l[i - 1][0], l[i][0], s / d), lerp(l[i - 1][1], l[i][1], s / d)]; s -= d; } return l[l.length - 1]; }
export function start(way: Way, yaw: number, phase = 0): Walk { return { way, at: 0, v: 0, x: way[0][0], z: way[0][1], yaw, phase, step: 0 }; }
/** one step further. False: they are there */
export function go(w: Walk, dt: number, k = 1): boolean {
  const L = long(w.way), left = L - w.at, to = left < 0.02 ? 0 : Math.min(WALK * k, 0.25 + left * 1.7); w.v = damp(w.v, to, 5, dt); const d = Math.min(left, w.v * dt); w.at += d; [w.x, w.z] = along(w.way, w.at); if (left > 0.12) { const [a, b] = along(w.way, w.at + 0.4), h = Math.atan2(a - w.x, -(b - w.z)); w.yaw = wrapPi(w.yaw + clamp(wrapPi(h - w.yaw) * Math.min(1, dt * 5.5), -3.4 * dt, 3.4 * dt)); }
  w.phase += d * 4.15; w.step = damp(w.step, clamp(w.v / 1.8, 0, 1) * 0.42, 9, dt); return left > 0.02;
}
