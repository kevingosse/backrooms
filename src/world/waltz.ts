/**
 * How they go round (gen/named.ts, the BALLROOM). Six couples on their way along the walls, one after the other and against the clock, and every couple
 * turns about itself all the while, with the clock. Everything in metres from the middle of the floor: x east, z south.
 */
export const COUPLES = 6, /** a bar takes this long (s), and a couple is round after two of them */ BAR = 2, /** half as long and half as wide as their way is */ WIDE = 4.9, DEEP = 3.3;
/** seconds for all the way round. So many bars that the couples are where the ones before them were when the tune begins again */
export const LAP = 48;
/** how far from the middle of a couple he is, and she */
export const APART = [0.765, 0.795];

const N = 256, table = new Float32Array(N + 1); let whole = 0;
for (let i = 1; i <= N; i++) { const a = ((i - 0.5) / N) * 2 * Math.PI; whole += Math.hypot(WIDE * Math.sin(a), DEEP * Math.cos(a)) * ((2 * Math.PI) / N); table[i] = whole; }
/** how far round the ellipse one is after that part of the way (rad) */
const round = (k: number): number => { const q = (k - Math.floor(k)) * whole; let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (table[m] <= q) a = m; else b = m; } return ((a + (q - table[a]) / (table[b] - table[a])) / N) * 2 * Math.PI; };
/** couple i, t seconds after the first note: where the middle of it is, which way that goes (one metre long), and in which direction she is from there, seen from him (rad, from east to south) */
export function couple(i: number, t: number): { x: number; z: number; dx: number; dz: number; a: number } {
  const s = round(t / LAP + i / COUPLES), x = WIDE * Math.cos(s), z = -DEEP * Math.sin(s), dx = -WIDE * Math.sin(s), dz = -DEEP * Math.cos(s), l = Math.hypot(dx, dz);
  return { x, z, dx: dx / l, dz: dz / l, a: (t / (2 * BAR)) * 2 * Math.PI + i * 2.4 };
}

/** what the band plays while they do it: one bass, two who only ever come in on the second and the third beat, and two who take turns with the tune. In semitones from the F below the middle of the piano */
const CHORD: Record<string, [number, number, number]> = { F: [-12, 4, 7], d: [-15, 4, 9], g: [-10, 5, 9], C: [-5, 5, 11], B: [-7, 9, 12], G: [-10, 6, 12] }, SONG = 'FdgCFdgF' + 'BFCFBFGC' + 'FdgCFdgF';
/** for every bar: on which beat, which note, for how many beats */
const VERSE: [number, number, number][][] = [[[0, 16, 2], [2, 19, 1]], [[0, 21, 2], [2, 19, 1]], [[0, 17, 2], [2, 21, 1]], [[0, 19, 3]], [[0, 16, 2], [2, 19, 1]], [[0, 24, 2], [2, 21, 1]], [[0, 19, 1], [1, 17, 1], [2, 14, 1]], [[0, 12, 3]]];
const REST: [number, number, number][][] = [[[0, 21, 1], [1, 24, 1], [2, 26, 1]], [[0, 24, 2], [2, 19, 1]], [[0, 23, 2], [2, 19, 1]], [[0, 21, 1], [1, 19, 1], [2, 16, 1]], [[0, 21, 1], [1, 24, 1], [2, 26, 1]], [[0, 28, 2], [2, 24, 1]], [[0, 23, 1], [1, 24, 1], [2, 26, 1]], [[0, 19, 3]]];
/** who plays, when (s), which note, and for how long (s). g: how loud */
export interface Note { who: number; t: number; n: number; sec: number; g: number }
/** the low one sits in the middle, and it is the tallest */
export const BASS = 2;
function bar(k: number): Note[] {
  const i = ((k % 24) + 24) % 24, b = BAR / 3, c = CHORD[SONG[i]], o: Note[] = [{ who: BASS, t: 0, n: c[0], sec: b * 1.9, g: 1 }], half = i % 8 === 6 && SONG[i] === 'g';
  for (const q of [1, 2]) { const h = half && q === 2 ? CHORD.C : c; o.push({ who: 0, t: q * b, n: h[1], sec: b * 0.8, g: 0.42 }, { who: 4, t: q * b, n: h[2], sec: b * 0.8, g: 0.38 }); }
  const part = i < 8 ? 0 : i < 16 ? 1 : 2; for (const [q, n, l] of (part === 1 ? REST : VERSE)[i % 8]) { o.push({ who: part === 1 ? 3 : 1, t: q * b, n, sec: b * l * 1.05 + 0.15, g: 0.8 }); if (part === 2) o.push({ who: 3, t: q * b + 0.012, n: n + 12, sec: b * l * 0.8, g: 0.26 }); }
  return o.map((e) => ({ ...e, t: e.t + k * BAR }));
}
/** whatever begins between a and b, in seconds from the first note */
export function notes(a: number, b: number): Note[] { const o: Note[] = []; for (let k = Math.floor(a / BAR); k * BAR < b; k++) for (const e of bar(k)) if (e.t >= a && e.t < b) o.push(e); return o; }
/** rubber does not stay in tune. By the end of the tune it hangs a third of a semitone lower, then somebody pulls */
export const sag = (e: Note): number => [-0.12, 0.06, -0.2, 0.1, -0.05][e.who] - 0.34 * ((((e.t / LAP) % 1) + 1) % 1);
