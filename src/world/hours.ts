/** What time it is in every CUCKOO CLOCK (gen/props_transit.ts, game/hourly.ts): the same in all of them, whatever place they are in. */
import { clamp } from '../core/math.ts';

/** how far in front of the wall its door is (m): about an upright line there it all goes round */
export const DOOR = 0.168;
/** how long an hour is (s), how long the door takes to turn, and how long every shout takes */
export const HOUR = 52, OPEN = 1.1, CALL = 1.15;
/** which hour it is, 1 to 12, and for how long it has been that */
export const hour = (time: number): { n: number; t: number } => { const k = Math.floor(time / HOUR); return { n: ((((k + 2) % 12) + 12) % 12) + 1, t: time - k * HOUR }; };
/** how far the door has turned (rad): 0 it is shut, half a turn when somebody is outside, and then the other half */
export const turned = (time: number): number => { const { n, t } = hour(time), end = OPEN + 0.5 + n * CALL + 0.7, s = (v: number): number => { const q = clamp(v, 0, 1); return q * q * (3 - 2 * q); }; return Math.PI * (s(t / OPEN) + s((t - end) / OPEN)); };
/** which shout it is, from 0. -1: nobody shouts */
export const calls = (time: number): number => { const { n, t } = hour(time), k = Math.floor((t - OPEN - 0.5) / CALL); return t >= OPEN + 0.5 && k < n ? k : -1; };
