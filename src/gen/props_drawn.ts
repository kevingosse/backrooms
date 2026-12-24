/** What is on a drawing and not in the room: words, sizes, and outlines of what should be there. Pencil, laid over whatever is behind it. */
import type { MB } from '../build/mb.ts';
import type { V3 } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import { X_WORD } from '../world/mats.ts';
import { Box, FIGURE, GH, GW, LINE, UP, WAYS, WORDS_H, WORDS_W, letterBox, spread } from '../world/words.ts';
import { PropParams, defProp, num } from './registry.ts';

export const GRAPHITE = 0x16161b, RED = 0x9a1510, CHALK = 0xe9e6da;
const uv = (b: Box): [number, number, number, number] => [b.x / WORDS_W, (b.y + b.h) / WORDS_H, (b.x + b.w) / WORDS_W, b.y / WORDS_H];
/** a piece of the sheet of letters. a, b, c, d: left bottom, right bottom, right top, left top, as the reader sees it */
const put = (m: MB, b: Box, p: [V3, V3, V3, V3], color: number): void => { m.emit(X_WORD, color, 1).quad(p[0], p[1], p[2], p[3], uv(b)); };
/** how wide something is whose letters are h m high */
export const wordW = (t: string, h: number): number => spread(t).w * h;
/** as large as asked for, or as fits into w metres */
export const fitted = (t: string, h: number, w: number): number => Math.round(Math.min(h, w / spread(t).w) * 1000) / 1000;
/** write t with its middle at o. r: which way the lines run, u: which way is up, both as the reader sees it */
/** mir: the wrong way round, for whoever is on the other side */
export function scrawl(m: MB, r: RNG, t: string, o: V3, R: V3, U: V3, h: number, color = GRAPHITE, mir = false): void {
  const { at, w } = spread(t), k = h / UP, f = mir ? -1 : 1; let drift = 0;
  for (let i = 0; i < t.length; i++) {
    const b = letterBox(t[i], r.int(WAYS)); if (!b) continue; drift = drift * 0.7 + r.range(-0.03, 0.03) * h; const a = r.range(-0.045, 0.045), s = r.range(0.95, 1.06), c = Math.cos(a) * s, d = Math.sin(a) * s, x = at[i] * h - (w * h) / 2, p = (u: number, v: number): V3 => { const X = f * (x + (u * c - v * d) * k), Y = drift + (u * d + v * c) * k; return [o[0] + R[0] * X + U[0] * Y, o[1] + R[1] * X + U[1] * Y, o[2] + R[2] * X + U[2] * Y]; };
    put(m, mir ? { ...b, x: b.x + b.w, w: -b.w } : b, [p((-f * GW) / 2, -GH / 2), p((f * GW) / 2, -GH / 2), p((f * GW) / 2, GH / 2), p((-f * GW) / 2, GH / 2)], color);
  }
}
const LEFT: V3 = [-1, 0, 0], AWAY: V3 = [0, 0, 1], HIGH: V3 = [0, 1, 0], RIGHT: V3 = [1, 0, 0];
/** a line drawn along the floor or on a wall, a little too long at both ends. up: which way its width goes, to the left of a to b as the reader sees it */
export function rule(m: MB, a: V3, b: V3, up: V3, w = 0.02, color = GRAPHITE, over = 0.07): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, u: V3 = [d[0] / L, d[1] / L, d[2] / L], n = Math.max(1, Math.ceil((L + 2 * over) / 2.2)), at = (t: number, s: number): V3 => { const k = -over + t * (L + 2 * over); return [a[0] + u[0] * k + up[0] * s, a[1] + u[1] * k + up[1] * s, a[2] + u[2] * k + up[2] * s]; }, h = w * 2; // the line itself takes up a third of its strip
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; put(m, LINE, [at(t0, -h), at(t1, -h), at(t1, h), at(t0, h)], color); }
}
/** a line along the floor from x0, z0 to x1, z1 */
export function floorLine(m: MB, x0: number, z0: number, x1: number, z1: number, w = 0.02, color = GRAPHITE, over = 0.07, y = 0.004): void { const L = Math.hypot(x1 - x0, z1 - z0) || 1; rule(m, [x0, y, z0], [x1, y, z1], [(z1 - z0) / L, 0, -(x1 - x0) / L], w, color, over); }
/** four of them. x, z: the middle */
export function floorRect(m: MB, x: number, z: number, w: number, l: number, t = 0.02, color = GRAPHITE, over = 0.07): void { const a = w / 2, b = l / 2; floorLine(m, x - a, z - b, x + a, z - b, t, color, over); floorLine(m, x - a, z + b, x + a, z + b, t, color, over); floorLine(m, x - a, z - b, x - a, z + b, t, color, over); floorLine(m, x + a, z - b, x + a, z + b, t, color, over); }
/** on the floor, to be read by whoever looks towards +z, or -z if turned */
export const onFloor = (m: MB, r: RNG, t: string, x: number, z: number, h: number, color = GRAPHITE, turned = false): void => scrawl(m, r, t, [x, 0.004, z], turned ? RIGHT : LEFT, turned ? [0, 0, -1] : AWAY, h, color);
const text = (p: PropParams): string => String(p.t ?? '');

/** fl: on the floor, cl: on the ceiling, otherwise on a wall */
defProp('word', (b, p, r) => {
  const h = num(p, 'h', 0.09), c = num(p, 'c', GRAPHITE); if (num(p, 'fl', 0)) { onFloor(b, r, text(p), 0, 0, h, c); return; } if (num(p, 'cl', 0)) { scrawl(b, r, text(p), [0, -0.004, 0], RIGHT, AWAY, h, c); return; }
  b.push(0, 0, 0, 0, 0, num(p, 'tilt', 0)); scrawl(b, r, text(p), [0, 0, -0.003], LEFT, HIGH, h, c, num(p, 'mir', 0) > 0); b.pop();
});
/** how long something is, with an arrow at both ends */
defProp('dims', (b, p, r) => {
  const w = num(p, 'w', 2) / 2, c = num(p, 'c', GRAPHITE), z = -0.003; rule(b, [w, 0, z], [-w, 0, z], HIGH, 0.012, c, 0); for (const s of [-1, 1]) { rule(b, [s * w, -0.09, z], [s * w, 0.09, z], RIGHT, 0.012, c, 0.02); for (const e of [-1, 1]) { const x0 = s * w, x1 = s * (w - 0.1), l = Math.hypot(0.1, 0.045); rule(b, [x0, 0, z], [x1, e * 0.045, z], [(e * 0.045) / l, (x0 - x1) / l, 0], 0.01, c, 0); } } scrawl(b, r, text(p), [0, 0.1, z], LEFT, HIGH, num(p, 'h', 0.075), c);
});
/** somebody was to stand here */
defProp('outline', (b, p) => { const k = num(p, 'k', 1), h = (1.8 * FIGURE.h) / 500 * k, w = ((FIGURE.w / FIGURE.h) * h) / 2; put(b, FIGURE, [[w, 0, -0.003], [-w, 0, -0.003], [-w, h, -0.003], [w, h, -0.003]], num(p, 'c', GRAPHITE)); });
/** the place on the floor of something that is not there: w wide, l deep, front towards -z, and what it was to be. x: crossed through */
defProp('place', (b, p, r) => {
  const w = num(p, 'w', 1), l = num(p, 'l', 1), c = num(p, 'c', GRAPHITE); floorRect(b, 0, 0, w, l, 0.02, c); if (num(p, 'x', 0)) { floorLine(b, -w / 2, -l / 2, w / 2, l / 2, 0.016, c, 0); floorLine(b, w / 2, -l / 2, -w / 2, l / 2, 0.016, c, 0); }
  const t = text(p); if (t) onFloor(b, r, t, 0, 0, fitted(t, num(p, 'h', 0.16), w * 0.88), c, num(p, 'tn', 0) > 0);
});

/** the walls of a home, in metres from the middle of it: x0, z0, x1, z1, and which stretches of them are open. The front door is at the bottom */
const WALLS: [number, number, number, number, ...[number, number][]][] = [
  [-6, -4.8, 6, -4.8], [-6, 4.8, 6, 4.8, [5.5, 6.5]], [-6, -4.8, -6, 4.8], [6, -4.8, 6, 4.8],
  [-1.4, -4.8, -1.4, 4.8, [1.2, 2.1], [4.4, 5.3], [7.1, 8.0]], [1.4, -0.8, 1.4, 4.8, [2.3, 3.5]], [-6, -1.4, -1.4, -1.4], [-6, 0.8, -1.4, 0.8], [-1.4, -0.8, 6, -0.8, [1.0, 1.9]],
];
/** hinge x, z, from where to where it swings (degrees, 0 is +x, 90 is +z), and how wide it is */
const SWING: [number, number, number, number, number][] = [[-0.5, 4.8, 0, -90, 1], [-1.4, -3.6, 90, 180, 0.9], [-1.4, 0.5, -90, -180, 0.9], [-1.4, 2.3, 90, 180, 0.9], [-0.4, -0.8, 0, -90, 0.9]];
/** what stands in it: x, z, w, l, and what it is called */
export const FURNITURE = { table: [-3.9, 3.1, 1.6, 0.9, 'TABLE'], stove: [-5.55, 1.25, 0.6, 0.6, 'STOVE'], sink: [-4.4, 1.2, 1.2, 0.6, 'SINK'], tub: [-5.0, -0.95, 1.7, 0.75, 'BATH'], cot: [-5.3, -3.7, 0.9, 1.9, 'CHILD'], bed: [4.7, -3.6, 1.6, 2.0, 'BED'], wardrobe: [0.6, -4.35, 1.6, 0.6, 'CLOTHES'], lamp: [3.4, -4.3, 0.4, 0.4, 'LAMP'], sofa: [3.7, 4.2, 2.2, 0.9, 'SOFA'], tv: [3.7, -0.35, 0.7, 0.5, 'TV'], dog: [0.85, 4.2, 0.6, 0.9, 'DOG'] } as const;
const ROOMS: [number, number, number, string][] = [[-3.7, 4.35, 0.3, 'KITCHEN'], [-2.5, 0.25, 0.2, 'WASH'], [-3.1, -4.2, 0.24, 'SMALL ONE'], [2.6, -1.6, 0.34, 'WHERE THEY SLEEP'], [3.7, 1.9, 0.34, 'WHERE THEY SIT'], [0, 1.1, 0.22, 'ON THE WAY']];
/**
 * A home, drawn on the floor as large as it is. no: what is not drawn because it is there. you: where they are, x and z.
 * m: 1 somebody lies in the hall, 2 crossed through. c: what it is drawn with. bare: walls only
 */
defProp('homeplan', (b, p, r) => {
  const c = num(p, 'c', CHALK), no = new Set(String(p.no ?? '').split(' ')), m = num(p, 'm', 0); b.tess = 9;
  for (const [x0, z0, x1, z1, ...gaps] of WALLS) { const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, cuts = [0, ...gaps.flat(), L]; for (let i = 0; i < cuts.length; i += 2) { const a = cuts[i], e = cuts[i + 1]; for (const s of [-0.055, 0.055]) floorLine(b, x0 + ux * a - uz * s, z0 + uz * a + ux * s, x0 + ux * e - uz * s, z0 + uz * e + ux * s, 0.03, c, 0.05); for (const t of [a, e]) if (t > 0 && t < L) floorLine(b, x0 + ux * t - uz * 0.055, z0 + uz * t + ux * 0.055, x0 + ux * t + uz * 0.055, z0 + uz * t - ux * 0.055, 0.03, c, 0.01); } }
  for (const [x, z, a0, a1, w] of SWING) { const at = (k: number): [number, number] => { const a = ((a0 + (a1 - a0) * k) * Math.PI) / 180; return [x + Math.cos(a) * w, z + Math.sin(a) * w]; }; for (let i = 0; i < 6; i++) floorLine(b, ...at(i / 6), ...at((i + 1) / 6), 0.014, c, 0.004); floorLine(b, x, z, ...at(1), 0.03, c, 0.01); }
  for (const [x0, x1, z] of [[-4.6, -3.0, 4.8], [2.8, 4.6, 4.8], [2.4, 4.2, -4.8], [-4.4, -3.2, -4.8]]) { floorLine(b, x0, z, x1, z, 0.03, c, 0); scrawl(b, r, 'WINDOW', [(x0 + x1) / 2, 0.004, z + (z > 0 ? 0.32 : -0.3)], RIGHT, [0, 0, -1], 0.17, c); }
  if (!p.bare) {
    for (const [k, [x, z, w, l, t]] of Object.entries(FURNITURE)) { if (no.has(k)) continue; floorRect(b, x, z, w, l, 0.024, c, 0.05); onFloor(b, r, t, x, z, fitted(t, 0.2, w * 0.84), c, true); if (k === 'bed' || k === 'cot') floorLine(b, x - w / 2, z - l / 2 + 0.5, x + w / 2, z - l / 2 + 0.5, 0.02, c, 0); if (k === 'table') for (const [a, d] of [[-0.45, 0.72], [0.45, 0.72], [-0.45, -0.72], [0.45, -0.72]]) floorRect(b, x + a, z + d, 0.42, 0.4, 0.018, c, 0.03); }
    for (const [x, z, h, t] of ROOMS) onFloor(b, r, t, x, z, h, c, true); onFloor(b, r, 'OUTSIDE', 0, 5.65, 0.3, c, true);
  }
  if (p.x !== undefined) { const x = num(p, 'x', 0), z = num(p, 'z', 0); onFloor(b, r, 'YOU', x, z, 0.32, num(p, 'yc', 0xc23a2c), true); floorLine(b, x - 0.16, z - 0.5, x + 0.16, z - 0.26, 0.03, num(p, 'yc', 0xc23a2c), 0); floorLine(b, x + 0.16, z - 0.5, x - 0.16, z - 0.26, 0.03, num(p, 'yc', 0xc23a2c), 0); }
  if (m === 1) { const h = (1.8 * FIGURE.h) / 500, w = ((FIGURE.w / FIGURE.h) * h) / 2; b.push(0.1, 0, 1.2, 14); put(b, FIGURE, [[-w, 0.005, h], [w, 0.005, h], [w, 0.005, 0], [-w, 0.005, 0]], CHALK); b.pop(); }
  if (m === 2) { floorLine(b, -7, -5.6, 7, 5.6, 0.09, 0xc23a2c, 0); floorLine(b, 7, -5.6, -7, 5.6, 0.09, 0xc23a2c, 0); }
});
