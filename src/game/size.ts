/**
 * Some holes in the walls are 95 cm high. Whoever walks up to one and does not stop ducks and fits through, and on its other side everything
 * is larger than it was. That lasts until they come back through the hole, or leave that room by a way meant for somebody of their size.
 *
 * It never happens by itself. It used to, slowly, while they walked, and from the inside that was a crouch that had got stuck: whatever
 * is done to somebody's own body needs a reason they can see, and a way back that they can find.
 */
import { DX, DZ } from '../core/iso.ts';
import { reached } from '../world/flood.ts';
import { CELL, E_CRAWL, Sheet, getEdge, isOpen } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Input } from './player.ts';

/** just low enough for a hole of 95 cm */
export const SMALL = 0.53;
/** m from a hole: here they are in front of it, and here they have turned away from it. s: how long they lean against it before they duck, and how long it lasts at most */
const NEAR = 0.52, AWAY = 0.8, LEAN = 0.12, LONG = 90;

export class Size {
  dial = 0.5; /** how often they have been through one */ went = 0; /** and for how long they have been in what is behind it (s) */ inside = 0;
  private lean = 0; private duck = false; private room = ''; private was: { s: Sheet; c: number } | null = null;
  constructor(private G: Game) {}
  /** are they, at the moment? */
  get low(): boolean { return this.G.P.size < 0.999; }
  /** how far it is to a hole on one side of the cell they are in, and whether they are on their way into it */
  private hole(i: Input): { far: number; into: boolean } | null {
    const P = this.G.P, s = this.G.cur.s!, x = Math.floor(P.x / CELL), z = Math.floor(P.z / CELL), u = P.x - x * CELL, v = P.z - z * CELL, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), gx = sy * i.fwd + cy * i.side, gz = -cy * i.fwd + sy * i.side, l = Math.hypot(gx, gz); let best: { far: number; into: boolean } | null = null;
    for (let d = 0; d < 4; d++) {
      if (getEdge(s, x, z, d) !== E_CRAWL || !isOpen(s, x + DX[d], z + DZ[d])) continue; const far = d === 0 ? v : d === 2 ? CELL - v : d === 1 ? CELL - u : u, off = Math.abs((d & 1 ? v : u) - CELL / 2);
      if (!best || far < best.far) best = { far, into: far < NEAR && off < 0.45 && l > 0.3 && gx * DX[d] + gz * DZ[d] > 0.64 * l };
    }
    return best;
  }
  private between(s: Sheet, a: number, b: number): number { const x = a % s.w, z = (a / s.w) | 0; for (let d = 0; d < 4; d++) if (a + DX[d] + DZ[d] * s.w === b) return getEdge(s, x, z, d); return -1; }
  update(dt: number, i: Input): void {
    if (this.G.upside.on) { this.was = null; this.duck = false; this.room = ''; this.G.P.size = Math.min(1, this.G.P.size + dt * 0.6); return; } // there is nothing to crawl through up there
    const G = this.G, P = G.P, s = G.cur.s!, b = G.cur.g!.b, c = G.cell, here = `${G.cur.spec.seed} ${s.room[c]}`, h = s.spiral ? null : this.hole(i), was = this.was; this.was = { s, c };
    if (was && was.s === s && was.c !== c && this.between(s, was.c, c) === E_CRAWL) { this.went++; this.inside = 0; this.room = !this.room && s.room[was.c] !== s.room[c] ? here : ''; }
    this.lean = h?.into ? this.lean + dt : 0; if (this.lean > LEAN) this.duck = true; else if (!h || h.far > AWAY) this.duck = false;
    if (this.room && (this.room !== here || s.spiral || (this.inside += dt) > LONG)) { this.room = ''; this.inside = 0; }
    if (this.duck || this.room) { if (P.size > SMALL) P.size = Math.max(SMALL, P.size - dt * 0.95); return; }
    if (P.size > 0.999) return; const n = Math.min(1, P.size + dt * 0.6); if (reached(b.way, s.w, P.x, P.z) && P.fits(b, Math.min(1, n * 1.03))) P.size = n;
  }
}
