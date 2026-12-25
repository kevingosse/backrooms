/**
 * Stairs that go by themselves, and that go on and on: what stands in the straight part of a corridor without an end when it is one of these. See loopSheet() in make.ts.
 * The steps are one thing for every stretch of ten cells, with an end put on at both sides (props_ride.ts). Every stretch is like the one before it, the pictures along the walls as well.
 */
import { addProp, CELL, HALF, PropInst } from '../world/sheet.ts';
import { RISE, SLOPE } from '../world/ride.ts';
import { hashInts } from '../core/rng.ts';
import { CARGO } from './props_ride.ts';
import type { Gen, Room } from './gen.ts';

export interface Shaft {
  /** its first column, how many there are, and where it begins */ x: number; wide: number; z: number;
  /** level cells at both ends, and how many stretches of how many cells there are in between, and one cell more */ land: number; rep: number; period: number;
  /** 1: it leads up */ sign: number; /** one of those that go down very far: under a vault, with lamps standing on them */ deep: boolean;
  lamp: string; I: number; on: (x: number, z: number, d: number, type: string, p: Record<string, number | string>, y: number) => PropInst; /** how high it is after so many cells (cm) */ high: (o: number) => number;
}
/** how high up the pictures hang, where the vault begins, and how high it goes from there (m) */
export const FRAMES = 10, HUNG = 1.77, SPRING = 2.5, CROWN = 1.68;

export function shaft(g: Gen, R: Room, o: Shaft): void {
  const s = g.s, mx = (o.x + o.wide / 2) * CELL, B = Math.round((o.wide * CELL - 2 * HALF) * 100) / 100, z0 = o.z + o.land, z1 = z0 + o.rep * o.period + 1, end = z1 + o.land, ten = (RISE * o.period) / 100, up = o.sign > 0, total = o.high(1e6) / 100;
  const add = (type: string, z: number, y: number, yaw: number, p: Record<string, number | string>, dx = 0): PropInst => addProp(s, type, mx + dx, y, z * CELL, yaw, p, { seed: 7 }), it = { n: 3, w: o.deep ? 1 : 0.86, B, go: 'u-d', k: o.deep ? 1 : 0, ...(o.deep ? { g: 1 } : {}) };
  const foot = up ? z0 : z1, y0 = up ? 0 : total, d = up ? 1 : -1, yaw = up ? 0 : 180; add('stairway', foot, y0, yaw, { ...it, foot: 1 }); for (let q = 0; q < o.rep; q++) add('stairway', foot + d * q * o.period, y0 + q * ten, yaw, { ...it, ten: 1 }); add('stairway', foot + d * o.rep * o.period, y0 + o.rep * ten, yaw, { ...it, head: 1 });
  if (o.deep) {
    const v = (z: number, n: number, y: number, gz: number): void => { add('vaulting', z, y, 0, { w: B, l: Math.round(n * CELL * 100) / 100, y: SPRING, h: CROWN, ...(gz ? { gz: Math.round(gz * 1e4) / 1e4 } : {}) }); }; v(o.z, o.land, 0, 0); for (let q = 0; q < o.rep; q++) v(z0 + q * o.period, o.period, (o.sign * q * RISE * o.period) / 100, o.sign * SLOPE); v(z1 - 1, 1, (o.sign * o.rep * RISE * o.period) / 100, o.sign * SLOPE); v(z1, o.land, total, 0);
    for (const [z, y] of [[o.z + 0.42, 0], [end - 0.42, total]]) for (const k of [-1, 1]) add('globelamp', z, y, 0, {}, k * (B / 2 - 0.34));
    add('cargo', o.z + 0.75, 0, 0, { k: hashInts(s.tags.seed as number, 1901) % CARGO }, B / 2 - 0.62);
    add('lookout', up ? z0 - 2.62 : z1 + 2.62, y0, yaw, {}, up ? 0.855 : -0.855);
  } else { for (const [z, y] of [[o.z + 2, 0], [end - 2, total]]) { void y; g.fixture(R, 'square', o.x + o.wide / 2, z, 90, o.I); } for (let q = 0; q < o.rep; q++) for (const k of [2.5, 7.5]) g.fixture(R, o.lamp === 'slot' ? 'square' : o.lamp, o.x + o.wide / 2, z0 + q * o.period + k, 90, o.I); }
  for (let z = z0; z < z0 + o.rep * o.period; z++) for (const e of [3, 1]) { const x = e === 3 ? o.x : o.x + o.wide - 1; addProp(s, 'filmframe', (e === 3 ? x : x + 1) * CELL + (e === 3 ? HALF : -HALF), Math.round(o.high(z - o.z + 0.5)) / 100 + (o.deep ? HUNG : 1.72), (z + 0.5) * CELL, (e * 90 + 180) % 360, { i: (z - z0) % FRAMES }, { seed: 7 }); } // upright: whoever walks in them walks on a level floor
}
