/**
 * A staircase that winds up around a column, through a round hole in the ceiling, and comes out of a round hole in the floor of
 * somewhere else. There is only one, and it is the same everywhere. A place has a few turns of it above its ceiling or below its
 * floor and no more than that: once there is nothing to be seen but the column, the steps and the round wall, nobody can tell one
 * turn from the next, or one place from the other.
 *
 * The lattice knows nothing that is round, and nothing that is on top of anything else. So the 4 by 4 cells of the shaft just have a very high
 * ceiling or a very deep floor, and whoever has to know better asks here: the light, people's feet, and those who look for a way.
 * What it looks like is in gen/props_spiral.ts.
 */
import { Iso, isoPX, isoPZ } from '../core/iso.ts';
import { CELL, type Sheet } from './sheet.ts';

/** steps to a turn, by how much each of them is higher than the one before, and how thick they are (cm) */
export const STEPS = 20, RISE = 18, TURN = STEPS * RISE, THICK = 22;
/** m: the column, the hole, and how far out the steps go where there is no wall around them */
export const CORE = 0.764, HOLE = 2.25, TREAD = 2.19;
/** half the width of what it takes up (cells) */
export const REACH = 2;
/** where step number 0 begins, in degrees, clockwise from the east as seen from above */
export const FIRST = 100;
/** the edge of the hole is a polygon with so many corners, the first of them at SEAM degrees. The same for every quarter turn */
export const RING = 80, SEAM = 1;
/** the wall around a hole in a floor: how high and how thick (m), and over how many of the last steps it is open */
export const WALL = 0.9, WIDE = 0.12, GATE = 2;

export interface Spiral {
  /** the corner of the lattice it winds around (cells), and by how many quarter turns it is turned */
  x: number; z: number; k: number;
  /** cm: how high the top of step number 0 is, and the ceiling it goes up through or the floor it goes down through */
  y: number; rim: number; up: boolean;
  /** numbers of its lowest and its highest step */
  low: number; high: number;
}

/** does cell c belong to it? */
export const inShaft = (s: Sheet, c: number): boolean => { const q = s.spiral; if (!q) return false; const x = (c % s.w) - q.x, z = ((c / s.w) | 0) - q.z; return x >= -REACH && x < REACH && z >= -REACH && z < REACH; };
/** the floor around the hole it goes down through, for a cell of the shaft (cm) */
export const rimOfFloor = (s: Sheet, c: number): number | null => (s.spiral && !s.spiral.up && inShaft(s, c) ? s.spiral.rim : null);

const G = 360 / STEPS, NONE = -1e9, turnOf = (q: Spiral, a: number): [number, number] => { const w = ((FIRST + 90 * q.k + a * G) * Math.PI) / 180; return [Math.cos(w), Math.sin(w)]; };
/** how many steps further round than the beginning of step 0 a point (m) is: 0 to 20 */
export function around(q: Spiral, x: number, z: number): number { const a = ((Math.atan2(z - q.z * CELL, x - q.x * CELL) * 180) / Math.PI - FIRST - 90 * q.k) / G, r = a % STEPS; return r < 0 ? r + STEPS : r; }
/** how high it is n steps from the beginning of step 0 (m). A line through the inner corners of the steps, as on all other stairs: the lowest one could stand */
export const heightAt = (q: Spiral, n: number): number => (q.y + RISE * (n - 1)) / 100;
/** where somebody at x,z with their feet at y (m) is on it, in steps from the beginning of step 0; NaN if they are not on it */
export function onIt(q: Spiral, x: number, z: number, y: number, step: number): number {
  if (Math.hypot(x - q.x * CELL, z - q.z * CELL) > TREAD + 0.06) return NaN; const u = around(q, x, z); let n = Math.floor((((y + step) * 100 - q.y) / RISE + 1 - u) / STEPS + 1e-9);
  while (Math.floor(u) + n * STEPS > q.high) n--; return Math.floor(u) + n * STEPS < q.low ? NaN : u + n * STEPS;
}
/** the step under these feet (m) */
export const tread = (q: Spiral, x: number, z: number, y: number, step: number): number => { const n = onIt(q, x, z, y, step); return Number.isNaN(n) ? NONE : heightAt(q, n); };
/** is this point within the hole? */
export const overHole = (q: Spiral, x: number, z: number): boolean => Math.hypot(x - q.x * CELL, z - q.z * CELL) < HOLE;
/** how far (m) somebody whose feet are at y has got into the shaft. Below 0: not yet */
export const within = (q: Spiral, y: number, body: number): number => (q.up ? y + body - q.rim / 100 : q.rim / 100 - y);

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** where somebody with shoulders of radius rad has to stand instead of at x,z (m), so as not to be inside a step or the round wall; null if they are fine there. The column is not in this */
export function fence(q: Spiral, x: number, z: number, y: number, rad: number, step: number, body: number): [number, number] | null {
  const X = q.x * CELL, Z = q.z * CELL; let px = x - X, pz = z - Z, r = Math.hypot(px, pz), moved = false; if (r > TREAD + rad || r < 1e-4) return null;
  const deep = within(q, y, body), lim = HOLE - rad * (q.up ? clamp(deep / 0.4 + 1, 0, 1) : clamp((deep - 0.3) / 0.5, 0, 1)); // it closes in bit by bit, or one would be shoved
  if (r > lim && r < HOLE && deep > (q.up ? -0.4 : step)) { px *= lim / r; pz *= lim / r; r = lim; moved = true; }
  // the steps one can neither get on to nor pass under
  const a = Math.max(q.low, Math.floor(((y + step) * 100 - q.y) / RISE + 1e-6) + 1), b = Math.min(q.high, Math.ceil(((y + body) * 100 + THICK - q.y) / RISE - 1e-6) - 1) + 1;
  if (a < b) {
    let u = around(q, X + px, Z + pz); u += STEPS * Math.round(((a + b) / 2 - u) / STEPS); const w = (G * Math.PI) / 180;
    if (u > a && u < b) {
      const out = deep > 0 ? 9 : TREAD + rad - r, back = r < TREAD ? (u - a) * w * r + rad : 9, on = r < TREAD ? (b - u) * w * r + rad : 9;
      if (out <= back && out <= on) { const k = (r + out) / r; if (out > 0) { px *= k; pz *= k; moved = true; } } else { const s = back < on ? -1 : 1, e = turnOf(q, s < 0 ? a : b), t = clamp(r, CORE + rad, TREAD); px = e[0] * t - s * e[1] * rad; pz = e[1] * t + s * e[0] * rad; moved = true; }
    } else for (const n of [a, b]) { const e = turnOf(q, n), t = clamp(px * e[0] + pz * e[1], CORE, TREAD), dx = px - e[0] * t, dz = pz - e[1] * t, d = Math.hypot(dx, dz); if (d < rad && d > 1e-6) { px = e[0] * t + (dx / d) * rad; pz = e[1] * t + (dz / d) * rad; moved = true; } }
  }
  return moved ? [X + px, Z + pz] : null;
}
/** the way up for somebody at x,z (a unit vector) */
export function uphill(q: Spiral, x: number, z: number): [number, number] { const px = x - q.x * CELL, pz = z - q.z * CELL, r = Math.hypot(px, pz) || 1; return [-pz / r, px / r]; }

/**
 * From where to where (cm) one's feet have to be for nothing to be in sight but the shaft. Past the column one sees less than 138 degrees of it to
 * both sides: 8 steps of those below, and 28 of those above, where the next turn is the ceiling
 */
export const blind = (q: Spiral): [number, number] => [q.up ? q.rim + 164 : q.y + RISE * (q.low + 8), q.y + RISE * (q.high - 29)];
/** how many turns further somebody with their feet at y (cm) in a comes out nearest to the end of b, for good: nothing but the shaft may be in sight there */
export function turns(a: Spiral, b: Spiral, y: number): number | null { const [lo, hi] = blind(b), d = y + b.y - a.y, n = b.up ? Math.ceil((lo - d) / TURN) : Math.floor((hi - d) / TURN), z = d + n * TURN; return z >= lo && z <= hi ? n : null; }
/** from one of them to another, n turns further up or down */
export function wind(a: Spiral, b: Spiral, n: number): Iso { const k = (b.k - a.k) & 3, T: Iso = { k, tx: 0, tz: 0, ty: b.y - a.y + TURN * n }; T.tx = b.x - isoPX(T, a.x, a.z); T.tz = b.z - isoPZ(T, a.x, a.z); return T; }
