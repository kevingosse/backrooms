/**
 * WHAT IS THE SAME UPSIDE DOWN. A corridor whose floor and whose ceiling are made of the same stuff, with a cross passage at either end. Turned by half a turn about the line that runs through the middle of it, half
 * way up, it is itself: the ceiling comes to lie where the floor was, the left wall where the right one was, and each of the passages is mapped onto itself. From its middle nothing can be seen that is not so. Whoever
 * walks past there can therefore be turned over, and does not notice. Then they get to the end of it, and it leads out onto the ceiling of a hall (gen/upside.ts, game/upside.ts).
 *
 * a: cells along the wall of the hall, from the passage that opens towards it to the one that leads away. b: cells away from it.
 *
 *            a  0 1 2 3 4 5 6 7 8 9 . . 13
 *      hall  b0 # #                     # #
 *            b1 # #                     # #
 *            b2 # # # # # # # # # # # # # #
 *            b3 # # # # # # # # # # # # # #   the axis runs between b2 and b3
 *            b4 # #                     # #
 *            b5 # #                     # #  way out
 */
import { DX, DZ } from '../core/iso.ts';
import { CELL } from './sheet.ts';

export const LONG = 14, DEEP = 6, /** the straight part: from here to there */ FROM = 2, TO = 12, MID = 7, AXIS = 3;

/** one of these corridors */
export interface Twist {
  /** the cell in its corner: next to the hall, and at the end that leads there */
  x: number; z: number;
  /** which way it is away from the hall, and which way it is to the other end */
  d: number; e: number;
  /** its room */
  room: number;
  /** what one stands on, and how far above that there is what is overhead (cm) */
  floor: number; high: number;
}
/** there is a hall in this place on whose ceiling one can walk */
export interface Upside { /** its room */ hall: number; /** how high it is (cm) */ ceil: number; ways: Twist[]; /** somebody has been up there before, and this is where their steps end (m). See build/track.ts */ fell?: [number, number] }

/** is there anything of it here? */
export const within = (a: number, b: number): boolean => a >= 0 && b >= 0 && a < LONG && b < DEEP && (a < FROM || a >= TO || b === 2 || b === 3);
/** can this be seen from where they are turned over? */
export const inCore = (a: number, b: number): boolean => within(a, b) && b > 0 && b < DEEP - 1;
/** the cell that is a along it and b across */
export const cellOf = (t: Twist, a: number, b: number): [number, number] => [t.x + DX[t.e] * a + DX[t.d] * b, t.z + DZ[t.e] * a + DZ[t.d] * b];
/** the same the other way round, for whole cells */
export const inTwist = (t: Twist, x: number, z: number): [number, number] => [(x - t.x) * DX[t.e] + (z - t.z) * DZ[t.e], (x - t.x) * DX[t.d] + (z - t.z) * DZ[t.d]];
/** where that is, measured in cells from its corner. x, z: metres */
export const along = (t: Twist, x: number, z: number): [number, number] => { const u = x / CELL - t.x - 0.5, v = z / CELL - t.z - 0.5; return [u * DX[t.e] + v * DZ[t.e] + 0.5, u * DX[t.d] + v * DZ[t.d] + 0.5]; };
/** the rectangle it lies in, from cell to cell: x0, z0, x1, z1 */
export const boxOf = (t: Twist): [number, number, number, number] => { const [a, b] = cellOf(t, 0, 0), [c, d] = cellOf(t, LONG - 1, DEEP - 1); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
/** is there at least one cell between two of these rectangles? The shader only knows which of them something belongs to by where it is */
export const clearOf = (t: Twist, u: Twist): boolean => { const a = boxOf(t), b = boxOf(u); return Math.max(b[0] - a[2], a[0] - b[2], b[1] - a[3], a[1] - b[3]) > 1; };
/** half way between what is below and what is above, in metres */
export const middle = (t: Twist): number => (t.floor + t.high / 2) / 100;
/** where something comes to lie when it is turned over */
export function turned(t: Twist, x: number, y: number, z: number): [number, number, number] { const [, b] = along(t, x, z), k = (AXIS - b) * 2 * CELL; return [x + DX[t.d] * k, 2 * middle(t) - y, z + DZ[t.d] * k]; }
/** and which way somebody looks then. (They look up as far as they looked down before) */
export const facing = (t: Twist, yaw: number): number => (t.d & 1 ? -yaw : Math.PI - yaw);
/** which way something faces that was on this side */
export const across = (t: Twist, side: number): number => ((side ^ t.d) & 1 ? side : (side + 2) & 3);
/** For the shader, for each of two of them: what everything has to be added to, and whether it is x (-1) or z (1) that changes its sign on the way, together with y. Then where the second one is */
export function twists(u: Upside): Float32Array {
  const o = new Float32Array(12); o.set([1, 1, 0, 0], 8); u.ways.slice(0, 2).forEach((t, i) => { o.set([...turned(t, 0, 0, 0), t.d & 1 ? -1 : 1], i * 4); if (i) { const [x0, z0, x1, z1] = boxOf(t); o.set([x0 * CELL - 0.1, z0 * CELL - 0.1, (x1 + 1) * CELL + 0.1, (z1 + 1) * CELL + 0.1], 8); } }); return o;
}
/** the corridor these metres are in, if any */
export const twistAt = (u: Upside, x: number, z: number): Twist | null => { for (const t of u.ways) { const [a, b] = along(t, x, z); if (within(Math.floor(a), Math.floor(b))) return t; } return null; };
