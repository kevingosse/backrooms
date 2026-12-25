/**
 * A LIFT THAT DOES NOT STOP. Two shafts side by side behind a wall, each with a way in and no door, and open cabins in them on a chain that has no end: up in the one on the left, down in the other. Whoever wants to get in does so while
 * it goes past, and gets out the same way.
 *
 * What is above a storey is not the next floor of the same house, but somewhere else altogether (gen/stops.ts). There are the same two shafts in every one of those places, and it is one and the same chain that goes through all of them:
 * where the cabins are depends on the time, and on how many storeys they have come so far, but not on the place.
 *
 * No light can be built into something that never stays where it is. What falls into a cabin comes through the ways in it goes past, so the light is worked out anew for every point of it whenever it is drawn (render/belt.ts), from
 * what can be seen through a way in: how bright that is straight down, further up, and straight up.
 */
import { DX, DZ, Iso, isoInv, rotVX, rotVZ } from '../core/iso.ts';
import type { V3 } from '../core/math.ts';

export interface Belt { /** which way one looks out of it: 0 N, 1 E, 2 S, 3 W */ d: number; /** the point on the wall right between the two ways in (m) */ x: number; z: number; /** from this floor to the next one above, and how thick a floor is (m) */ high: number; thick: number }

/** from the floor of one cabin to that of the next (m), and how fast they go (m/s) */
export const SPACE = 2.75, PACE = 0.34;
/** how far the middle of a shaft is from the pier between the two, how wide a cabin is on the inside (half of it), and where it begins and ends behind the wall (m) */
export const SHAFT = 0.6, WIDE = 0.465, FRONT = 0.1, BACK = 1.065;
/** how high a way in is, as in every door around here. And the open side of a cabin is just as high, over a floor that is as thick as this. Then there is a board in front of the chain, up to the next one (m) */
export const DOOR = 2.1, SLAB = 0.07;
/** where its lamp is: over its floor, and behind the wall */
export const LAMP: [number, number] = [2.13, 0.58];

const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];
/** how far to the left of the pier it is, for somebody who stands in front of it, and how far behind the wall (m) */
export function inBelt(B: Belt, x: number, z: number): [number, number] { const a = x - B.x, b = z - B.z; return [a * COS[B.d] + b * SIN[B.d], b * COS[B.d] - a * SIN[B.d]]; }
export function fromBelt(B: Belt, u: number, v: number): [number, number] { return [B.x + u * COS[B.d] - v * SIN[B.d], B.z + u * SIN[B.d] + v * COS[B.d]]; }
/** the same for directions */
export function alongBelt(B: Belt, u: number, v: number): [number, number] { return [u * COS[B.d] - v * SIN[B.d], u * SIN[B.d] + v * COS[B.d]]; }
/** as the shader wants it */
export const frameOf = (B: Belt): [number, number, number, number] => [B.x, B.z, COS[B.d], SIN[B.d]];
/** the two cells the shafts are in, up first. They are outside of the room: beyond them there is nothing */
export function shafts(B: Belt, cell: number, w: number): [number, number] { return [1, -1].map((e) => { const [x, z] = fromBelt(B, e * SHAFT, SHAFT); return Math.floor(z / cell) * w + Math.floor(x / cell); }) as [number, number]; }
/** which way the wall with the ways in it is from the room, and from the shafts */
export const inward = (B: Belt): number => (B.d + 2) & 3;

/** where whoever is in a would be in b, if b is what is above a. In cells, as always */
export function above(a: Belt, b: Belt, cell: number): Iso { const k = (b.d - a.d) & 3, n = (v: number): number => Math.round(v / cell), x = n(a.x), z = n(a.z); return { k, tx: n(b.x) - rotVX(k, x, z), tz: n(b.z) - rotVZ(k, x, z), ty: -Math.round(a.high * 100) }; }
export const below = (a: Belt, b: Belt, cell: number): Iso => isoInv(above(b, a, cell));

/** which cabin of a shaft is nearest to height y (its floor, m), if there is one at `phase`: its number, and how high its floor is. The numbers go on for ever, and up is more */
export function nearest(phase: number, y: number, only = -1): [number, number] {
  if (only < 0) { const n = Math.round((y - phase) / SPACE); return [n, phase + n * SPACE]; }
  const n = 2 * Math.round(((y - phase) / SPACE - only) / 2) + only; return [n, phase + n * SPACE];
}

// --- how light it is in there
/** what can be seen through a way in, from straight down to straight up in so many steps. For whoever stands in it all of them are equally large */
export const BANDS = 8;
/** and how much of each falls on something that stands in it and faces the room */
export const FACING: number[] = Array.from({ length: BANDS }, (_, i) => { const f = (s: number): number => s * Math.sqrt(Math.max(0, 1 - s * s)) + Math.asin(s); return (f((2 * (i + 1)) / BANDS - 1) - f((2 * i) / BANDS - 1)) / Math.PI; });
/** the shader does it in so many strips, and it takes the way in for something flat that is so far behind the middle of the wall (m) */
export const STRIPS = 5, PANE = 0.02;
/** one step of what it does, so that there is only one place where it is said: how much of what comes through a strip arrives at a point d behind it, for each of the three directions a surface there can face: to the side, up, and towards the way in. x, y: from there to the edges of the strip */
export function strip(x0: number, x1: number, y0: number, y1: number, d: number): V3 {
  const cx = [x0, x1].map((x) => 1 / Math.hypot(x, d)), cy = [y0, y1].map((y) => 1 / Math.hypot(y, d)), th = cy.map((c) => Math.atan(x1 * c) - Math.atan(x0 * c)), ps = cx.map((c) => Math.atan(y1 * c) - Math.atan(y0 * c));
  return [(d * (cx[0] * ps[0] - cx[1] * ps[1])) / 2, (d * (cy[0] * th[0] - cy[1] * th[1])) / 2, (y1 * cy[1] * th[1] - y0 * cy[0] * th[0] + x1 * cx[1] * ps[1] - x0 * cx[0] * ps[0]) / 2];
}
/** which of the bands that comes from: how steep it is there, -1 to 1 */
export function band(sky: ArrayLike<number>, s: number, at = 0): V3 { const f = Math.max(0, Math.min(BANDS - 1.001, (s * 0.5 + 0.5) * BANDS - 0.5)), i = f | 0, k = f - i; return [0, 1, 2].map((q) => sky[at + i * 3 + q] * (1 - k) + sky[at + i * 3 + 3 + q] * k) as V3; }
/** What arrives at a point in a shaft from one storey: u and y from the middle of its way in and from its floor, v behind the wall. y0, y1: what of the way in is not hidden by the cabin it is in. n: which way the surface faces, to the side, up, and into the shaft. The same as in the shader, for tests and for people */
export function through(sky: ArrayLike<number>, u: number, y: number, v: number, n: V3, y0: number, y1: number): V3 {
  const o: V3 = [0, 0, 0]; y0 = Math.max(0, y0); y1 = Math.min(DOOR, y1); if (y1 - y0 < 0.002) return o; const d = Math.max(v - PANE, 0.01), h = (y1 - y0) / STRIPS;
  for (let i = 0; i < STRIPS; i++) { const a = y0 + i * h - y, b = a + h, F = strip(-WIDE - u, WIDE - u, a, b, d), k = Math.max(0, F[0] * n[0] + F[1] * n[1] - F[2] * n[2]) / Math.PI, ca = 1 / Math.hypot(a, d), cb = 1 / Math.hypot(b, d), S = a * ca + b * cb, D = d * (ca + cb), L = band(sky, (0.85 * S) / Math.hypot(S, D)); for (let q = 0; q < 3; q++) o[q] += L[q] * k; }
  return o;
}
/** how much of it all goes round and round in a cabin that is so far open to a storey (m): what its walls give back to each other */
export function around(sky: ArrayLike<number>, y0: number, y1: number): V3 { const k = (Math.max(0, Math.min(DOOR, y1) - Math.max(0, y0)) * 2 * WIDE) / 8.1; const o: V3 = [0, 0, 0]; for (let i = 0; i < BANDS; i++) for (let q = 0; q < 3; q++) o[q] += sky[i * 3 + q] * FACING[i] * k * 0.46; return o; }
/** which way is out */
export const outOf = (B: Belt): [number, number] => [DX[B.d], DZ[B.d]];
