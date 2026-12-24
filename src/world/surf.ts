/**
 * How the sea moves on the beach. It is the same everywhere at any moment, like the film in the cinemas, so nobody can tell by it
 * that they have been moved. Every WAVE seconds one arrives, and no two of them come up equally far.
 */
import { clamp } from '../core/math.ts';
import { hashInts } from '../core/rng.ts';

/** how often one arrives (s), and how fast they come in (m/s) */
export const WAVE = 6.4, PACE = 0.92;
/** how far up the beach the one with this number gets (m) */
export const reach = (n: number): number => { const a = (hashInts(n, 88) >>> 0) / 4294967296, b = (hashInts(Math.floor(n / 5), 89) >>> 0) / 4294967296; return 0.34 + 0.62 * a * a + 0.3 * b; };
/** it never goes back further than this: where the water would end if it stood still is a straight line, and nobody may see that */
const REST = 0.45;
/** where the edge of the water is (m up the beach from there), s: 0..1 since the wave has arrived */
const run = (top: number, s: number): number => REST - 0.06 * s + top * Math.max(0, s < 0.3 ? 1 - (1 - s / 0.3) ** 2 : 1 - ((s - 0.3) / 0.62) ** 2);
/** [the edge of the water, how far up it is still wet, how long ago the last wave has arrived 0..1, how large that one was 0..1] */
export function surf(time: number): [number, number, number, number] {
  const t = time / WAVE, n = Math.floor(t), s = t - n, top = reach(n), e = run(top, s); let wet = s < 0.3 ? e : REST + top - (s - 0.3) * WAVE * 0.012;
  for (let i = 1; i < 14; i++) wet = Math.max(wet, REST + reach(n - i) - (i + s - 0.3) * WAVE * 0.012);
  return [e, wet, s, clamp((top - 0.34) / 0.92, 0, 1)];
}
