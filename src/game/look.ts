/** what they can see, for everything that only changes while they do not */
import type { V3 } from '../core/math.ts';
import { wrapPi } from '../core/math.ts';
import { CELL } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** could something at x, z be in the picture? R: how large it is (m), wide: how much of the floor beside it belongs to it, more: how far outside the picture that still counts (rad) */
export function sees(G: Game, x: number, z: number, R: number, more = 0.05, wide = R): boolean {
  const P = G.P, s = G.cur.s!, dx = x - P.camX, dz = z - P.camZ, d = Math.hypot(dx, dz);
  if (d > wide) { const u = Math.cos(P.pitch) - G.tanV * Math.abs(Math.sin(P.pitch)), half = u < 0.05 ? Math.PI : Math.atan2(G.tanV * G.aspect, u); if (Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) > half + Math.asin(wide / d) + more) return false; }
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = Math.floor((x + i * R) / CELL), b = Math.floor((z + j * R) / CELL); if (a >= 0 && b >= 0 && a < s.w && b < s.h && G.vis.has(b * s.w + a)) return true; } return false;
}
/** is that point inside of the picture? Whether there is anything in front of it is another matter */
export function framed(G: Game, x: number, y: number, z: number, more = 1.08): boolean {
  const P = G.P, dx = x - P.camX, dz = z - P.camZ, dy = y - P.eye, S = Math.sin(P.yaw), C = Math.cos(P.yaw), f = dx * S - dz * C, s = dx * C + dz * S, F = f * Math.cos(P.pitch) + dy * Math.sin(P.pitch), U = dy * Math.cos(P.pitch) - f * Math.sin(P.pitch); return F > 0.1 && Math.abs(U / F) < G.tanV * more && Math.abs(s / F) < G.tanV * G.aspect * more;
}
/** is any of something flat inside of the picture? p: its corners, one after the other. Whoever stands right in front of it and turns round does not see it any more, however close it is */
export function glimpse(G: Game, p: V3[], more = 1.04): boolean {
  const P = G.P, S = Math.sin(P.yaw), C = Math.cos(P.yaw), c = Math.cos(P.pitch), s = Math.sin(P.pitch), h = G.tanV * more, w = h * G.aspect; let l = p.map(([x, y, z]): V3 => { const dx = x - P.camX, dy = y - P.eye, dz = z - P.camZ, f = dx * S - dz * C; return [dx * C + dz * S, dy * c - f * s, f * c + dy * s]; });
  for (const in_ of [(q: V3) => q[2] - 0.02, (q: V3) => q[2] * w - q[0], (q: V3) => q[2] * w + q[0], (q: V3) => q[2] * h - q[1], (q: V3) => q[2] * h + q[1]]) { const o: V3[] = []; l.forEach((a, i) => { const b = l[(i + 1) % l.length], u = in_(a), v = in_(b), t = u / (u - v); if (u > 0) o.push(a); if (u > 0 !== v > 0) o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }); if (!o.length) return false; l = o; } return true;
}
/** the light on the floor there, in any of the places */
export function lightIn(G: Game, p: Place, x: number, z: number): number[] { const s = p.s!, c = (Math.floor(z / CELL) * s.w + Math.floor(x / CELL)) * 4, f = p.g!.b.floorLight, l = p === G.cur ? G.lamp : G.lampsOf(p), a = f[c + 3] ?? 0; return [0, 1, 2].map((k) => (f[c + k] ?? 0) + a * l[k]); }
