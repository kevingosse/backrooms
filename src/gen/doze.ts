/**
 * HALLS WHERE NOBODY IS EXPECTED. The lamps in there have an eye each, and they shine only while somebody moves below them, see game/sensor.ts. Which halls: see DOZE in halls.ts.
 * Whether it can be done is only known when everything else is there. There is one kind of light at a time that is not steady, so nothing else in the whole place may flicker, and what has been made elsewhere cannot be asked not to.
 */
import { CELL, PropInst, propHash } from '../world/sheet.ts';
import { unsteady } from './decor_beyond.ts';
import type { Gen } from './gen.ts';

/** the number for this kind of light, instead of one for a lamp that is broken: see SENSE in build/mb.ts */
export const EYE = 5;
/** the colour of the tubes: cool, like everything that has been put in later */
export const TUBE = 1;
export function doze(g: Gen): void {
  const s = g.s, R = g.rooms.find((q) => q.cells.length && q.hall?.sense); if (!R?.hall) return;
  const own = new Set(R.cells), L = R.light, at = (p: PropInst): number => Math.floor(p.z / CELL) * g.W + Math.floor(p.x / CELL), touch = (p: PropInst, q: Record<string, number>): void => { p.p = { ...p.p, ...q }; p.id = propHash(p.type, p.seed, p.p); };
  const on = (v: number, o: number, n: number): boolean => { const u = (v / CELL - o - 0.5) / n; return Math.abs(u - Math.round(u)) < 0.01; }, lamps = L ? s.props.filter((p) => p.type === L.type && own.has(at(p)) && p.p.on === 1 && !p.ident && on(p.x, L.ox, L.px) && on(p.z, L.oz, L.pz)) : [];
  if (lamps.length < 8 || s.props.some((p) => p.type === 'filmscreen' || p.type === 'fireplace' || p.p.glim || (unsteady(p) && (p.ident || s.frozen[at(p)])))) { R.hall = { ...R.hall, sense: false }; return; }
  for (const p of s.props) if (unsteady(p)) touch(p, { fl: 0 }); for (const p of lamps) touch(p, { fl: EYE, c: TUBE });
}
