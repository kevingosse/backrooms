/** what they can see, for everything that only changes while they do not */
import { wrapPi } from '../core/math.ts';
import { CELL } from '../world/sheet.ts';
import type { Game } from './game.ts';

/** could something at x, z be in the picture? R: how large it is (m), wide: how much of the floor beside it belongs to it, more: how far outside the picture that still counts (rad) */
export function sees(G: Game, x: number, z: number, R: number, more = 0.05, wide = R): boolean {
  const P = G.P, s = G.cur.s!, dx = x - P.camX, dz = z - P.camZ, d = Math.hypot(dx, dz);
  if (d > wide) { const u = Math.cos(P.pitch) - G.tanV * Math.abs(Math.sin(P.pitch)), half = u < 0.05 ? Math.PI : Math.atan2(G.tanV * G.aspect, u); if (Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) > half + Math.asin(wide / d) + more) return false; }
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = Math.floor((x + i * R) / CELL), b = Math.floor((z + j * R) / CELL); if (a >= 0 && b >= 0 && a < s.w && b < s.h && G.vis.has(b * s.w + a)) return true; } return false;
}
