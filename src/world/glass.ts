/**
 * Mirrors that go down to the floor. On the other side of one there is nothing that is not on this one, so whoever walks into it comes
 * out of it again where they went in, on their way back. All that is different then is which hand is which: see Game.flip.
 */
import type { PropInst, Sheet } from './sheet.ts';

export interface Glass { prop: PropInst; /** its middle, on the glass itself */ x: number; z: number; /** which way it looks: into the room */ nx: number; nz: number; /** half of how wide it is, and where it begins */ half: number; y: number }
/** how far the glass is in front of the wall it hangs on (m), see props_odd.ts */
export const DEEP = 0.012;
const known = new WeakMap<Sheet, Glass[]>();
/** all of them in this place */
export function glasses(s: Sheet): Glass[] {
  let l = known.get(s); if (l) return l; l = [];
  for (const p of s.props) if (p.type === 'mirror' && p.p.floor) { const a = (p.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a); l.push({ prop: p, x: p.x + nx * DEEP, z: p.z + nz * DEEP, nx, nz, half: (p.p.w as number) / 2, y: p.y - (p.p.h as number) / 2 }); }
  known.set(s, l); return l;
}
/** how far in front of it that is, and how far from its middle */
export const front = (g: Glass, x: number, z: number): number => (x - g.x) * g.nx + (z - g.z) * g.nz;
export const beside = (g: Glass, x: number, z: number): number => (z - g.z) * g.nx - (x - g.x) * g.nz;
/** where that seems to be when one looks into it */
export const seenIn = (g: Glass, x: number, z: number): [number, number] => { const f = 2 * front(g, x, z); return [x - f * g.nx, z - f * g.nz]; };
/** and which way it seems to face */
export const faces = (g: Glass, yaw: number): number => 2 * Math.atan2(g.nx, -g.nz) + Math.PI - yaw;
