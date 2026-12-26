/**
 * STAIRS FROM ONE PLACE INTO THE NEXT. A room with a large opening in its floor and in its ceiling, a gallery all the way round it, and stairs in it: from the gallery up to the next one, and from there on. All of them are built
 * alike, one above the other, and every one of them is somewhere else altogether (gen/tiers.ts, game/tiers.ts). The walls are up to whoever lives there. Only the opening and the stairs have been agreed upon.
 *
 * Seen from the middle of the opening (m), x to the east and z to the south: one flight begins at the southern edge, on the left, and ends one storey further up at the northern one. The other comes from below, on the right, from
 * north to south. The storey above is turned by half, so what ends at the northern edge arrives at the southern one there: whoever wants to go on up only has to walk along that side.
 */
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
