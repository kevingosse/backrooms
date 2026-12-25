/**
 * It has snowed on them, and they are not there any more. What there was can still be read from the snow, which has not noticed. All of this is made of ordinary things that stand together, and is snowed on as one
 * (gen/drape.ts): whoever sits on a chair keeps the seat dry.
 */
import type { MB } from '../build/mb.ts';
import { V3, hex } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { M, X_EMIT } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { hat, round } from './props_others.ts';
import { curve } from './props_six.ts';
import { PROPS, type PropParams, defProp, num } from './registry.ts';

/** how much light such a lamp throws straight down: at a height of 1 m, all colours taken together */
export const throws = (p: PropParams): number => (num(p, 'on', 1) ? (hex(LIGHT_COLORS[num(p, 'c', 1)]).reduce((a, v) => a + v, 0) / 3) * num(p, 'i', 1) * BULB * ((SIDE * 2) ** 2) / Math.PI : 0);
const BULB = 760, SIDE = 0.19;
/** A lamp the way they hang over a yard: a shade of enamel, on a cord that comes down from somewhere. It lights what is under it, and nothing else. h: how high the ceiling is, at: how high it hangs, i, c, on */
defProp('yardlamp', (b, p) => {
  const h = num(p, 'h', 5.4), y = num(p, 'at', 4.2), on = num(p, 'on', 1), I = num(p, 'i', 1) * on * BULB, c = LIGHT_COLORS[num(p, 'c', 1)], k = hex(c), R = 0.27; b.tess = 0.3;
  b.mat(M.pPlastic, 0x141414).cyl([0, y + 0.24, 0], [0, h, 0], 0.009, 0.009, 8, { cap0: false, cap1: false }); b.mat(M.pPaint, 0x1f3a33).lathe(0, 0, [[R, y], [R + 0.012, y + 0.004], [R + 0.01, y + 0.014], [R * 0.78, y + 0.075], [R * 0.46, y + 0.135], [R * 0.24, y + 0.165], [R * 0.2, y + 0.24], [0.012, y + 0.262]], 40);
  if (on) b.emit(X_EMIT, c, 2.6); else b.mat(M.pPaint, 0xe9e6da); b.lathe(0, 0, [[0.002, y + 0.158], [R * 0.44, y + 0.128], [R * 0.76, y + 0.068], [R * 0.985, y + 0.006], [R, y]], 40); if (on) b.emit(X_EMIT, c, 15); else b.mat(M.pPlastic, 0xe6e3da); b.sphere(0, y + 0.062, 0, 0.042, 0.052, 0.042, 18);
  if (on) b.lightRect([0, y - 0.004, 0], [SIDE, 0, 0], [0, 0, SIDE], [k[0] * I, k[1] * I, k[2] * I], 0, 19); b.occCyl(0, 0, y + 0.02, y + 0.2, R, { solid: false });
});

type Put = (t: string, x: number, z: number, yaw: number, p?: PropParams, y?: number) => void;
const into = (b: MB, r: RNG): Put => (t, x, z, yaw, p = {}, y = 0) => { b.push(x, y, z, yaw); PROPS[t](b, p, r); b.pop(); };
/** is somebody sitting in the i-th place? who: one bit for each of them */
const there = (p: PropParams, i: number): boolean => ((num(p, 'who', 0) >> i) & 1) === 1;

/** Somebody who sits, for the snow. Nobody ever sees them, so they have what it lies on and nothing else: a hat, shoulders, arms, a coat over their knees. They look towards -z, their hips are at z 0. on: how high the table is they have their arms on, 0 for none */
defProp('sitter', (b, p) => {
  const Y = -0.4, on = num(p, 'on', 0), bare = num(p, 'bare', 0); b.tess = 0.4; b.mat(M.pFabric, 0x2b2e39);
  round(b, [[0.9, 0.205, 0.155, 0.004], [1.1, 0.188, 0.135, 0.002], [1.28, 0.21, 0.147, 0], [1.39, 0.2, 0.127, 0.006], [1.455, 0.134, 0.1, 0.012], [1.505, 0.086, 0.082, 0.014]].map(([y, w, d, z]) => [y + Y, w, d, z] as [number, number, number, number]), 26, 26);
  b.surf(18, 16, (u, v) => { const x = (u - 0.5) * 0.44, z = 0.14 - v * 0.68, t = Math.abs(x) / 0.22, q = Math.max(0, (v - 0.86) / 0.14); return [x * (1 - 0.1 * v), 0.6 + 0.026 * Math.cos((t - 0.48) * 6) - 0.16 * Math.max(0, (t - 0.78) / 0.22) ** 2 - 0.2 * q * q, z]; }, { two: true });
  for (const s of [-1, 1]) { const e: V3[] = on ? [[s * 0.183, 1.388 + Y, 0.002], [s * 0.25, 0.86, -0.1], [s * 0.262, on + 0.05, -0.27], [s * 0.15, on + 0.045, -0.5]] : [[s * 0.183, 1.388 + Y, 0.002], [s * 0.262, 0.86, 0.02], [s * 0.262, 0.72, -0.1], [s * 0.13, 0.68, -0.4]]; b.sphere(s * 0.176, 1.378 + Y, 0.003, 0.075, 0.07, 0.077, 14).tube(curve(e, 4), (t) => 0.07 - t * 0.022, 12); }
  b.mat(M.pPlastic, 0xc39c78).cyl([0, 1.46 + Y, 0.012], [0, 1.61 + Y, 0.002], 0.058, 0.06, 14).sphere(0, 1.652 + Y, -0.008, 0.08, 0.12, 0.098, 20); if (!bare) { b.push(0, 1.72 + Y, -0.004, 0, -5); hat(b, 0x211e1c); b.pop(); }
});
/** a table for 2n, chairs, and those who have been asked to come. who: which of them are there, bare: a place where the snow has not been able to lie, because somebody was sitting there until a moment ago */
defProp('feast', (b, p, r) => {
  const n = num(p, 'n', 3), at = into(b, r), bare = num(p, 'bare', -1); at('laidtable', 0, 0, 0, { n });
  for (let i = 0; i < 2 * n; i++) { const s = i < n ? 1 : -1, x = ((i % n) - (n - 1) / 2) * 0.66, yaw = s > 0 ? 0 : 180, who = there(p, i), z = s * (who ? 0.82 : i === bare ? 1.04 : 0.78 + r.range(-0.05, 0.05)); if (who) at('sitter', x, z + s * 0.06, yaw, { on: 0.76 }); else at('chair', x, z, yaw + r.range(-7, 7) + (i === bare ? 24 : 0), { wood: 1, c: 0x6a4527 }); if (i === bare) b.kept(x, z, 0.44); }
});
/** a place to work: desk, chair, screen, and the one whose place it is */
defProp('workplace', (b, p, r) => { const at = into(b, r); at('desk', 0, 0, 180, { w: 1.5 }); at('crt', -0.3, 0.32, 180, { s: 0.42, k: 2 }, 0.73); at('keyboard', -0.28, 0.53, 0, {}, 0.73); at('cooler', 1.35, 0.3, 200); at('swivel', -0.28, 1.05, there(p, 0) ? 0 : 30, {}); if (there(p, 0)) at('sitter', -0.28, 1.08, 0, { on: 0.73 }); });
/** an evening at home: they look at it all evening */
defProp('evening', (b, p, r) => { const at = into(b, r); at('sofa', 0, 1.6, 0, { n: 3 }); for (let i = 0; i < 3; i++) if (there(p, i)) at('sitter', (i - 1) * 0.6, 1.2, 0, { bare: i === 1 ? 1 : 0 }, 0.05); at('table', 0, 0, 0, { w: 1.1, l: 0.55, h: 0.42 }); at('tvbox', 0, -1.5, 180); at('crt', 0, -1.45, 180, { s: 0.62, k: 2 }, 0.4); at('floorlamp', 1.5, 1.45, 0, { on: 0 }); });
/** something to put a television on */
defProp('tvbox', (b) => { b.mat(M.pWood, 0x5a4030).box(0, 0.2, 0, 0.95, 0.4, 0.48, { b: 0.01 }).occBox(0, 0.2, 0, 0.95, 0.4, 0.48); });
/** rows of seats, and an audience. rows: how many, one behind the other, n: seats in each */
defProp('audience', (b, p, r) => { const at = into(b, r), n = num(p, 'n', 6), rows = num(p, 'rows', 3), w = new RNG(num(p, 'who', 1)); for (let j = 0; j < rows; j++) { const z = (j - (rows - 1) / 2) * 1.1; at('cineseats', 0, z - 0.25, 0, { n, all: 1 }); for (let i = 0; i < n; i++) if (w.chance(0.6)) at('sitter', (i - (n - 1) / 2) * 0.6, z + 0.02, 0, { bare: w.chance(0.12) ? 1 : 0 }, -0.02); } });
/** they are waiting for the bus. One of them has thought of an umbrella, and one of them has brought the dog. n: how many, dog 1 */
defProp('waiting', (b, p, r) => { const at = into(b, r), n = num(p, 'n', 4), u = num(p, 'u', -1); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.78 + r.range(-0.08, 0.08), z = r.range(-0.16, 0.16), yaw = r.range(-18, 18); at('passer', x, z, yaw, { coat: 1 }); if (i === u) at('brolly', x + 0.2, z - 0.1, yaw); } if (num(p, 'dog', 0)) at('dog', (n / 2) * 0.78 + 0.25, -0.1, 12); });
/** somebody is in it, under the blanket */
defProp('sleeper', (b, p, r) => { const at = into(b, r); at('bed', 0, 0, 0, { w: 1.1 }); if (!there(p, 0)) return; const up = (a: number, c: number, w: number): number => Math.exp(-(((a - c) / w) ** 2)); b.mat(M.pPlastic, 0xc39c78).sphere(0.05, 0.71, -0.33, 0.085, 0.1, 0.11, 14); b.mat(M.pFabric, 0xb9b2a4).surf(34, 60, (u, v) => { const x = (u - 0.5) * 1.06, z = -0.56 - v * 1.36, m = 0.06 * Math.sin(v * 3 + 0.4) * v, body = 0.2 * up(x, 0.02 + m, 0.2 - 0.07 * v) * (1 - 0.35 * v), knee = 0.09 * up(x, 0.17, 0.13) * up(v, 0.6, 0.17), feet = 0.07 * up(x, -0.02, 0.1) * up(v, 0.92, 0.06), hip = 0.05 * up(x, 0, 0.19) * up(v, 0.3, 0.14); return [x, 0.55 + (body + knee + feet + hip) * Math.min(1, v * 9 + 0.5), z]; }, { two: true }); });
/** they had a piano, and somebody who could play it */
defProp('concert', (b, p, r) => { const at = into(b, r); at('piano', 0, 0.35, 0); if (there(p, 0)) at('sitter', 0, -0.95, 180, { on: 0.7, bare: 1 }, 0.02); });
/** what is always outside in this weather: a bus stop, and who has not found room under the roof */
defProp('busline', (b, p, r) => { const at = into(b, r); at('busstop', 0, 0, 0); at('passer', -1.95, -0.1, 14, { coat: 1 }); at('passer', -0.6, -1.32, -8, { coat: 1 }); at('passer', 0.5, -1.45, 5, { coat: 1 }); if (num(p, 'dog', 0)) at('dog', 1.15, -1.5, -20); });
