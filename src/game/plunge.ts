/**
 * THE DEEP END. In some halls there is a pool that goes on down. One gets into it by broad steps with a handrail, and there is no reason to stop when the water is up to one's chin: down there one can walk about, and it does not take any air. It is the same
 * pool everywhere, down to the last tile and to the chair at the bottom of it (world/plunge.ts). Only what it is in is another place every time.
 *
 * Down there they see where they are for as long as they look up. All of the hall is in one round window straight overhead, and everywhere else the surface is a mirror that shows nothing but the pool (render/plunge.ts). So once that window has been out of the
 * picture for a moment, nothing they see can tell them which of these places it is. Then it is another one, and that is where they come up.
 */
import type { V3 } from '../core/math.ts';
import { clamp } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { type Dive, poolOf, sidesOf } from '../render/plunge.ts';
import { NEAR, type Pose } from '../render/renderer.ts';
import { between, outward, within } from '../world/plunge.ts';
import { type Sheet, WATER } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** how high the surface is (m), and the eye never gets closer to it than that: there would be nothing else in the picture */
const Y = WATER / 100, CLOSE = 0.015;
/** for how long they have to have been down there (s), how deep their eyes have to be (m), and for how long they must not have seen the window (s) */
const STAY = 2.5, DEEPER = 0.6, BLIND = 0.35;
/** how bright everything is taken for down there, see Biome.bright. It must not depend on where they have come from */
export const DUSK = 1.25;

export class Plunge {
  dial = 0.5; /** what the Director has had built */ ready: Place[] = [];
  /** how often their head has been under water and for how long (s), for how long they have seen the window, and how often they have come up somewhere else, or somewhere they had been before */ met = { in: 0, sec: 0, up: 0, out: 0, back: 0 };
  /** they have been moved since they went down */ moved = false; /** for how long they have been down there, and for how long they have not seen anything of what is up there (s) */ under = 0; private blind = 0; /** this time it will be somewhere they know, if there is such a place */ private known = false;
  private r: RNG; private cells = new WeakMap<Sheet, number[]>(); private here = new VisibleSet(); private out = new VisibleSet();
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** all of the pool */
  private all(s: Sheet): number[] { let l = this.cells.get(s); if (!l) { l = []; for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === s.plunge!.room) l.push(c); this.cells.set(s, l); } return l; }
  /** is that a place to look from that is in the pool? */ private at(q: { x: number; z: number }): boolean { const D = this.G.cur.s!.plunge; return !!D && within(D, q.x, q.z); }
  private sunk(q: Pose): boolean { return q.y < Y && this.at(q); }
  /** their eyes are under water */ get on(): boolean { const P = this.G.P; return P.eye < Y && this.at(P); }
  /** how high their eyes are, if they are at y (m) */ eye(y: number): number { return Math.abs(y - Y) < CLOSE && this.at(this.G.P) ? Y + (y < Y ? -CLOSE : CLOSE) : y; }
  /** and where the picture has to begin then, so that the surface is in it */ near(q: Pose): number { return this.at(q) ? clamp(Math.abs(q.y - Y) * 0.5, 0.007, NEAR) : NEAR; }

  /** what is to be seen from there under water. Null: that is not under water */
  view(q: Pose): Dive | null {
    if (!this.sunk(q)) return null; const G = this.G, s = G.cur.s!, at: V3 = [q.x, Y + 0.02, q.z], sides = outward(q.pitch, G.tanV) ? sidesOf(q, G.tanV, G.aspect, poolOf(s).B, at) : 0;
    this.here.only(s, this.all(s)); if (sides) this.out.compute360(s, q.x, q.z, s.far); return { at, sides, out: this.out, here: this.here };
  }
  /** the same for those who only have to know which cells are in view. Through the window that is all there is */
  see(q: Pose, V: VisibleSet): boolean { if (!this.sunk(q)) return false; const s = this.G.cur.s!; V.only(s, this.all(s)); if (outward(q.pitch, this.G.tanV)) V.compute360(s, q.x, q.z, s.far, 720, true); return true; }

  /** They have moved. Is there nothing in view that tells them where they are? */
  go(dt: number): void {
    const G = this.G, P = G.P; if (!this.on) { this.under = this.blind = 0; this.moved = false; return; }
    if (!this.under) { this.met.in++; this.known = this.r.chance(0.35); } this.under += dt; this.met.sec += dt; if (outward(P.pitch, G.tanV)) { this.blind = 0; this.met.up += dt; } else this.blind += dt;
    if (this.moved || this.under < STAY || this.blind < BLIND || P.eye > Y - DEEPER) return; const b = this.next(); if (!b) return; const T = between(G.cur.s!.plunge!, b.s!.plunge!); if (!G.wayOut(b, T)) return;
    this.moved = true; if (b.visited) this.met.back++; else this.met.out++; G.see(); G.swap(b, T, 'plunge', b.visited ? 'back' : '');
  }
  /** somewhere new, or where they have been. If it is the other one that is there, then that, after a while */
  private next(): Place | null {
    const G = this.G, ok = (q: Place): boolean => q !== G.cur && !!q.g && !!q.s?.plunge && !q.failed, old = [...G.W.places.values()].filter((q) => ok(q) && q.visited).sort((a, b) => b.used - a.used)[0] ?? null, fresh = this.ready.find((q) => ok(q) && !q.visited) ?? null;
    return this.known ? old ?? fresh : fresh ?? (this.under > 9 ? old : null);
  }
  /** nothing else may happen to them down there: nowhere else is there anything like it */
  inTheWay(): boolean { return this.on; }
}
