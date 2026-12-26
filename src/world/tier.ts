/**
 * STAIRS FROM ONE PLACE INTO THE NEXT. A room with a large opening in its floor and in its ceiling, a gallery all the way round it, and stairs in it: from the gallery up to the next one, and from there on. All of them are built
 * alike, one above the other, and every one of them is somewhere else altogether (gen/tiers.ts, game/tiers.ts). The walls are up to whoever lives there. Only the opening and the stairs have been agreed upon.
 *
 * Seen from the middle of the opening (m), x to the east and z to the south: one flight begins at the southern edge, on the left, and ends one storey further up at the northern one. The other comes from below, on the right, from
 * north to south. The storey above is turned by half, so what ends at the northern edge arrives at the southern one there: whoever wants to go on up only has to walk along that side.
 */
import type { V3 } from '../core/math.ts';
import { CELL } from './sheet.ts';

/** the opening (cells), how wide the gallery is, how high a storey is up to its ceiling and how thick the floor above that is (cm) */
export const ACROSS = 9, LONG = 6, RING = 3, CEIL = 300, FLOOR = 40;
/** from one floor to the next (m) */
export const HIGH = (CEIL + FLOOR) / 100;
/** how many steps there are, how wide they are, how far one gets on them, and how far the middle of a flight is from that of the opening (m) */
export const STEPS = 20, BROAD = 1.6, RUN = LONG * CELL, SIDE = 3.3;
/** how far from the edge the balustrade stands, and how high the rail is (m) */
export const BACK = 0.06, RAIL = 1;
/** how high it is on the stairs, so far south of the middle: on those that go up from here, or on those that come from below */
export const climb = (z: number, below = false): number => (below ? -HIGH : HIGH) * Math.max(0, Math.min(1, 0.5 - z / RUN));

/** does the line from a to b go through that box? */
const meets = (a: V3, b: V3, lo: V3, hi: V3): boolean => { let p = 0, q = 1; for (let i = 0; i < 3; i++) { const d = b[i] - a[i]; if (Math.abs(d) < 1e-9) { if (a[i] < lo[i] || a[i] > hi[i]) return false; continue; } const u = (lo[i] - a[i]) / d, v = (hi[i] - a[i]) / d; p = Math.max(p, Math.min(u, v)); q = Math.min(q, Math.max(u, v)); if (p > q) return false; } return true; };
/** what cannot be seen through at all. And that much of what can is too much of it */
export const HIDDEN = 100, BLUR = 8;
/**
 * What of that storey is in between? 0 nothing, 1 for each thing one can see through or past (the bars of a balustrade, the lamp), HIDDEN and more: its stairs, or a balustrade that is a wall. a and b as seen from the middle of its
 * opening, and from its floor. wall: how thick its balustrade is (m), 0 if there are gaps in it. dense: a balustrade counts that much then
 */
export function between(a: V3, b: V3, wall: number, dense = 1): number {
  const w = BROAD / 2, t = Math.max(0.03, wall / 2), L = RUN / 2, X = (ACROSS * CELL) / 2 + BACK, Z = L + BACK, top = RAIL + 0.1 /* a head is not a point */, k = wall ? HIDDEN : dense, level = ([x, y, z]: V3): V3 => [x, y - HIGH * (0.5 - z / RUN), z], p = level(a), q = level(b); let n = 0;
  // the stairs are level as well if one leans over far enough
  if (meets(p, q, [-SIDE - w - t, -0.24, -L], [-SIDE + w + t, 0.2, L])) n += HIDDEN; for (const s of [-1, 1]) if (meets(p, q, [-SIDE + s * w - t, -0.24, -L], [-SIDE + s * w + t, top, L])) n += k;
  for (const s of [-1, 1]) if (meets(a, b, [s * X - t, 0, -Z], [s * X + t, top, Z])) n += k;
  if (meets(a, b, [-X, 0, -Z - t], [X, top, -Z + t])) n += k; for (const [u, v] of [[-X, -SIDE - w], [-SIDE + w, SIDE - w], [SIDE + w, X]]) if (meets(a, b, [u, 0, Z - t], [v, top, Z + t])) n += k;
  return n + (meets(a, b, [-0.65, 1.5, -0.65], [0.65, 3.1, 0.65]) ? 1 : 0);
}
