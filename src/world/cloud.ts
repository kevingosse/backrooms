/**
 * WHAT IT LOOKS LIKE. The cloud in the landmark of the same name (gen/attractors.ts, game/cloud.ts) is kept in a box, as two fields: how far it is to the edge of a cloud, and how far it is to the edge of what one takes it for.
 * What is to be seen lies somewhere between the two (render/cloud.ts). Its front is where it looks like something from: -z, like the front of every other thing
 */
import { clamp, smooth } from '../core/math.ts';
import { CELL, type PropInst, type Sheet } from './sheet.ts';

/** half of its width, its height above the floor, and half of its depth (m), and how many points there are */
export const BOX = { x: 1.1, y: 2.36, z: 0.86 }, POINTS = [54, 58, 42] as const, /** the smallest distance there is in it, and how far it goes from there (m) */ LOW = -0.4, RANGE = 1;
/** where it stands (m), which way it faces (rad), how much it looks like something, 0..1, and what light it is in. of: which place that is about */
export interface Cloudy { x: number; y: number; z: number; yaw: number; k: number; light: number[]; of?: unknown }
/** how much of it is to be seen from there, and how far it turns for that (rad). x to its left, z behind it (m). From the third version on it looks like whoever looks at it, and that is something it can do from everywhere */
export function seems(v: number, x: number, z: number): [number, number] { const a = Math.atan2(x, -z), d = Math.hypot(x, z); return v > 2 ? [smooth(1.15, 2.1, d), a] : v ? [(1 - smooth(0.6, 1.25, Math.abs(a))) * smooth(1.4, 2.5, d), 0] : [0, 0]; }
/** what falls on the floor around it. L: four numbers for every cell, see Built.floorLight */
export function lit(s: Sheet, L: ArrayLike<number>, p: PropInst, lamp: ArrayLike<number>): number[] { const X = Math.floor(p.x / CELL), Z = Math.floor(p.z / CELL), o = [0, 0, 0]; let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = (Z + j) * s.w + X + i; if (!s.open[c]) continue; n++; for (let e = 0; e < 3; e++) o[e] += L[c * 4 + e] + L[c * 4 + 3] * lamp[e]; } return o.map((v) => (v / Math.max(1, n)) * 1.5); }
/** where they are, seen from it */
export const from = (p: PropInst, x: number, z: number): [number, number] => { const a = (p.yaw * Math.PI) / 180, X = x - p.x, Z = z - p.z; return [X * Math.cos(a) + Z * Math.sin(a), -X * Math.sin(a) + Z * Math.cos(a)]; };
/** how high up and down it drifts (m) */
export const drift = (t: number): number => 0.018 * Math.sin(t * 0.37);
/** what a camera sees of it that has been there all the time */
export function filmed(b: { sheet: Sheet; floorLight: ArrayLike<number> }, x: number, z: number, time: number, lamp: ArrayLike<number>): Cloudy | null { const p = b.sheet.props.find((q) => q.type === 'cloud'); if (!p) return null; const [k, a] = seems(Number(p.p.v ?? 0), ...from(p, x, z)); return { x: p.x, y: p.y + drift(time), z: p.z, yaw: (p.yaw * Math.PI) / 180 + a, k, light: lit(b.sheet, b.floorLight, p, lamp) }; }
type V = readonly [number, number, number];
const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const ball = (x: number, y: number, z: number, c: V, r: V): number => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], l = Math.hypot(a, b, d); return (l - 1) * Math.min(r[0], r[1], r[2]); };
/** a rod that is as thick as r0 at a and as thick as r1 at b */
const rod = (x: number, y: number, z: number, a: V, b: V, r0: number, r1: number): number => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z), 0, 1); return Math.hypot(x - a[0] - X * t, y - a[1] - Y * t, z - a[2] - Z * t) - r0 - (r1 - r0) * t; };
const PUFFS: readonly (readonly [number, number, number, number])[] = [[-0.6, -0.08, 0, 0.23], [-0.36, 0.05, 0.06, 0.29], [-0.08, 0.06, -0.04, 0.32], [0.22, 0.04, 0.05, 0.31], [0.5, -0.02, -0.02, 0.27], [0.76, -0.1, 0.02, 0.19], [-0.3, 0.27, 0.02, 0.21], [0.06, 0.25, 0, 0.25], [0.02, -0.05, 0.2, 0.25], [-0.3, -0.08, -0.2, 0.22], [0.3, -0.08, -0.2, 0.22], [0.42, 0.2, 0.06, 0.2], [-0.56, 0.13, -0.05, 0.17], [-0.12, 0.42, 0.02, 0.15], [-0.84, -0.12, 0, 0.13], [0.2, 0.37, -0.03, 0.16]];
/** flat underneath, like all of them */
const cloud = (x: number, y: number, z: number): number => { let d = 9; for (const [X, Y, Z, r] of PUFFS) d = smin(d, Math.hypot(x - X, y - 1.56 - Y, z - Z) - r, 0.08); return -smin(-d, y - 1.3, 0.12); };
/** 1.2 times as large as one that can be sat on, and turned so that one sees what it is */
const chair = (X: number, Y: number, Z: number): number => { const c = Math.cos(0.62), s = Math.sin(0.62), k = 1.2, x = (X * c - Z * s) / k, z = (X * s + Z * c) / k, y = (Y - 1.0) / k; let d = 9; for (const u of [-1, 1]) { d = smin(d, rod(x, y, z, [u * 0.2, 0, -0.19], [u * 0.19, 0.42, -0.18], 0.046, 0.05), 0.04); d = smin(d, rod(x, y, z, [u * 0.19, 0, 0.21], [u * 0.19, 0.44, 0.19], 0.046, 0.05), 0.04); d = smin(d, rod(x, y, z, [u * 0.19, 0.44, 0.19], [u * 0.19, 0.93, 0.27], 0.05, 0.046), 0.04); } for (const v of [-0.15, 0, 0.15]) d = smin(d, rod(x, y, z, [-0.18, 0.44, v], [0.18, 0.44, v], 0.066, 0.066), 0.06); for (const [h, v] of [[0.66, 0.226], [0.78, 0.246], [0.9, 0.266]]) d = smin(d, rod(x, y, z, [-0.18, h, v], [0.18, h, v], 0.05, 0.05), 0.05); return d * k; };
/** somebody has told it what a dog is like. It has not counted */
const dog = (x: number, y: number, z: number): number => {
  let d = smin(rod(x, y, z, [-0.46, 1.6, 0], [0.34, 1.64, 0], 0.17, 0.2), rod(x, y, z, [0.36, 1.7, 0], [0.55, 1.95, 0], 0.13, 0.1), 0.12); for (const [a, b, v] of [[-0.5, -0.56, -0.1], [-0.46, -0.5, 0.11], [-0.07, -0.05, 0.02], [0.3, 0.32, -0.1], [0.36, 0.4, 0.11]]) d = smin(d, rod(x, y, z, [a, 1.5, v], [b, 1.02, v], 0.075, 0.05), 0.06);
  d = smin(d, ball(x, y, z, [0.64, 2.0, 0], [0.165, 0.125, 0.115]), 0.06); d = smin(d, rod(x, y, z, [0.72, 1.97, 0], [0.92, 1.92, 0], 0.07, 0.052), 0.05); for (const u of [-1, 1]) d = smin(d, rod(x, y, z, [0.57, 2.07, u * 0.07], [0.5, 2.2, u * 0.12], 0.045, 0.026), 0.03); return smin(d, rod(x, y, z, [-0.58, 1.7, 0], [-0.84, 2.02, 0], 0.052, 0.034), 0.05);
};
/** as tall as they are. up: how far the one hand is raised, 0 or 1 */
const person = (up: number) => (x: number, y: number, z: number): number => {
  let d = 9; for (const u of [-1, 1]) d = smin(d, rod(x, y, z, [u * 0.1, 0.12, 0], [u * 0.09, 0.9, 0], 0.075, 0.1), 0.05); d = smin(d, ball(x, y, z, [0, 1.17, 0], [0.2, 0.34, 0.145]), 0.08); d = smin(d, rod(x, y, z, [-0.17, 1.39, 0], [0.17, 1.39, 0], 0.08, 0.08), 0.06); d = smin(d, rod(x, y, z, [-0.215, 1.37, 0], [-0.265, 1.1, 0], 0.062, 0.055), 0.03); d = smin(d, rod(x, y, z, [-0.265, 1.1, 0], [-0.25, 0.82, -0.03], 0.055, 0.05), 0.02);
  if (up) { d = smin(d, rod(x, y, z, [0.215, 1.38, 0], [0.42, 1.55, 0], 0.062, 0.056), 0.03); d = smin(d, rod(x, y, z, [0.42, 1.55, 0], [0.37, 1.9, -0.02], 0.056, 0.058), 0.02); } else { d = smin(d, rod(x, y, z, [0.215, 1.37, 0], [0.265, 1.1, 0], 0.062, 0.055), 0.03); d = smin(d, rod(x, y, z, [0.265, 1.1, 0], [0.25, 0.82, -0.03], 0.055, 0.05), 0.02); }
  d = smin(d, rod(x, y, z, [0, 1.42, 0], [0, 1.58, 0], 0.062, 0.06), 0.04); return smin(d, ball(x, y, z, [0, 1.69, 0], [0.105, 0.135, 0.118]), 0.04);
};
/** by version: a cloud and nothing else, then what they take it for */
const LIKE = [cloud, chair, dog, person(0), person(1)];
/** both fields, one after the other for every point: x first, then y, then z */
export function fields(v: number): Uint8Array {
  const [w, h, l] = POINTS, o = new Uint8Array(w * h * l * 2), f = LIKE[Math.min(v, LIKE.length - 1)], put = (d: number): number => Math.round(clamp((d - LOW) / RANGE, 0, 1) * 255); let i = 0;
  for (let k = 0; k < l; k++) for (let j = 0; j < h; j++) for (let e = 0; e < w; e++) { const x = ((e + 0.5) / w) * 2 * BOX.x - BOX.x, y = ((j + 0.5) / h) * BOX.y, z = ((k + 0.5) / l) * 2 * BOX.z - BOX.z, d = cloud(x, y, z); o[i++] = put(d); o[i++] = f === cloud ? put(d) : put(f(x, y, z)); } return o;
}
