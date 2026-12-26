/** STEPS THAT WERE THERE BEFORE ANYBODY CAME. In some of the halls on whose ceiling one can walk (world/upside.ts) somebody has been up there already. They came out of the last of the corridors, and got as far as Upside.fell */
import { clamp } from '../core/math.ts';
import { along as walked, long, near, route, spread } from '../game/walk.ts';
import type { Place } from '../game/world.ts';
import { type Ground, flood } from '../world/flood.ts';
import { mouth } from '../world/overturn.ts';
import { CELL } from '../world/sheet.ts';
import { twistAt } from '../world/upside.ts';

/** where one of their feet has been (m). last: it did not get any further. Right is on the other side for those whose head points down */
export interface Trace { x: number; z: number; yaw: number; side: number; last: boolean }

/** in the order in which they went. o: the ceiling as they walk on it, see world/overturn.ts */
export function track(o: Ground): Trace[] {
  const s = o.sheet, u = s.upside!, e = u.fell; if (!e) return []; const from = mouth(s, u.ways[u.ways.length - 1]), p = { s, g: { b: { ...o, way: flood(o, [from]) } } } as unknown as Place, W = s.w * CELL, f = spread(p, ...from, 70), k = near(f, W - e[0], e[1], 0.45); if (k < 0) return [];
  const l = route(p, f, k).map(([x, z]): [number, number] => [W - x, z]), n = long(l), out: Trace[] = []; let side = 1; if (n < 4) return [];
  const put = (at: number, last = false): void => { const [x, z] = walked(l, at), [a, b] = walked(l, clamp(at - 0.3, 0, n)), [c, d] = walked(l, clamp(at + 0.3, 0, n)), yaw = Math.atan2(c - a, -(d - b)); if (!twistAt(u, x, z)) out.push({ x: x - Math.cos(yaw) * 0.09 * side, z: z - Math.sin(yaw) * 0.09 * side, yaw: yaw - 0.08 * side, side, last }); side = -side; };
  const m = Math.max(1, Math.round((n - 0.22) / 0.6)), d = (n - 0.22) / m; for (let i = 0; i < m; i++) put(0.2 + i * d + (i ? 0.035 * Math.sin(i * 2.9) : 0)); put(n - 0.02, true); put(n, true); return out;
}
