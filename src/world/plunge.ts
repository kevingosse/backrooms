/**
 * THE DEEP END. A pool in the middle of a room that has nothing to do with swimming: over its whole width steps lead down into it, and they go on under the water, further than anybody could stand. One can simply walk on.
 *
 * It is the same one everywhere, down to the last tile. Below the surface there is nothing that could tell one of the rooms above it from another, except for what comes in through the surface itself: straight up one sees out, and
 * everything there is out there fits into a round window. Towards the sides it is a mirror. So whoever walks about down there and does not look up can be in another room when they come out (game/plunge.ts).
 *
 * a: cells along the way down, from the first step. b: cells across it, from left to right for whoever goes down.
 */
import { DX, DZ, type Iso, isoFromCells } from '../core/iso.ts';
import { CELL } from './sheet.ts';

/** how many cells it is wide, over how many of them the steps go, how many are level after that, and how far down each cell of steps leads, in so many of them (cm) */
export const WIDE = 7, STEPS = 7, FLAT = 8, LONG = STEPS + FLAT, RISE = 70, TREADS = 4;
/** how far down it goes (cm), and how much room there is around it at least, in cells: at the sides, and in front of the steps */
export const DEEP = STEPS * RISE, RING = 2, FRONT = 3;

export interface Plunge { /** the cell in its corner: the first step, on the left */ x: number; z: number; /** which way it goes down */ d: number; /** its room, and the one it is in */ room: number; hall: number }

/** the cell that is a along it and b across */
export const cellOf = (P: Pick<Plunge, 'x' | 'z' | 'd'>, a: number, b: number): [number, number] => { const e = (P.d + 1) & 3; return [P.x + DX[P.d] * a + DX[e] * b, P.z + DZ[P.d] * a + DZ[e] * b]; };
/** a point of it in metres. a, b: in cells, counted from its corner, so that the middle of the first cell is at .5, .5 */
export const pointOf = (P: Pick<Plunge, 'x' | 'z' | 'd'>, a: number, b: number): [number, number] => { const e = (P.d + 1) & 3; return [(P.x + 0.5 + DX[P.d] * (a - 0.5) + DX[e] * (b - 0.5)) * CELL, (P.z + 0.5 + DZ[P.d] * (a - 0.5) + DZ[e] * (b - 0.5)) * CELL]; };
/** the same the other way round: how far along it something is, and how far across. x, z: metres */
export const along = (P: Pick<Plunge, 'x' | 'z' | 'd'>, x: number, z: number): [number, number] => { const e = (P.d + 1) & 3, u = x / CELL - P.x - 0.5, v = z / CELL - P.z - 0.5; return [u * DX[P.d] + v * DZ[P.d] + 0.5, u * DX[e] + v * DZ[e] + 0.5]; };
/** is that in it? more: or so many cells away from it at most */
export const within = (P: Pick<Plunge, 'x' | 'z' | 'd'>, x: number, z: number, more = 0): boolean => { const [a, b] = along(P, x, z); return a > -more && b > -more && a < LONG + more && b < WIDE + more; };
/** the rectangle it lies in (m): x0, z0, x1, z1 */
export const boxOf = (P: Pick<Plunge, 'x' | 'z' | 'd'>): [number, number, number, number] => { const [a, b] = pointOf(P, 0, 0), [c, d] = pointOf(P, LONG, WIDE); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
/** where whoever is in the one is in the other */
export const between = (p: Plunge, q: Plunge): Iso => isoFromCells((q.d - p.d) & 3, p.x, p.z, q.x, q.z);
/** how deep it is there, a cells along it (m) */
export const depth = (a: number): number => Math.max(0, Math.min(STEPS, a)) * (RISE / 100);

// --- light on its way from water into air
/** how much slower it is in there */
export const INDEX = 1.333;
/** seen from below the surface lets light through only where one looks at it more steeply than that, measured from the horizontal (radians). Everything flatter is a mirror */
export const RIM = Math.PI / 2 - Math.asin(1 / INDEX);
/** nothing on that water is ever steeper than this (radians). It is a very quiet pool */
export const CALM = 0.085;
/** Could any of what is out there be in the picture of somebody who is under water? pitch: how far up they look, tan: half the height of the picture */
export const outward = (pitch: number, tan: number): boolean => pitch + Math.atan(tan) > RIM - CALM * 1.4;
