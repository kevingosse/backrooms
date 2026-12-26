/**
 * ON THE CEILING. In the middle of a corridor that looks the same upside down (world/upside.ts) they are turned over, and do not notice. Then they get to the end of it and walk out onto the ceiling of a hall: there
 * are lamps in the floor, and overhead there is everything else, with its feet up. Another corridor like that, on the other side, turns them back.
 *
 * It is not the place that is turned over, it is them. Everything stays where it is, in here and in the renderer, and so does everybody else. Only their ground is another one (world/overturn.ts), their head points down
 * (Player.head), and the finished picture is turned by half a turn before anybody sees it.
 *
 * What they have under their shoes stays up there (soles.ts), and whoever comes into the hall by one of its doors later on can see it. In some of these halls there are steps on the ceiling before they get there. They come out of
 * the other corridor, and end in the middle of the room (build/track.ts). Who else is there, or was: aloft.ts.
 */
import type { Iso } from '../core/iso.ts';
import type { Body } from '../render/renderer.ts';
import type { Ground } from '../world/flood.ts';
import { above, overturn } from '../world/overturn.ts';
import { MID, type Twist, along, middle, twistAt } from '../world/upside.ts';
import { Aloft } from './aloft.ts';
import type { Game } from './game.ts';
import type { Input } from './player.ts';
import type { Place } from './world.ts';

/** How far past the middle they are when it happens, in cells. Whoever stops there and goes to and fro is not turned over all the time */
const PAST = 0.3, /** and at the latest: from further on one can see that only one of the two ends is open */ LATE = 2.8;

export class Upside {
  /** how many times they have been turned over, and for how many seconds they have been out in the hall up there */ met = { over: 0, back: 0, sec: 0 }; dial = 0.5; readonly folk: Aloft;
  /** the corridor they are in */ private in: Twist | null = null; private grounds = new WeakMap<object, Ground>(); private places = new WeakMap<object, Place>();
  constructor(private G: Game, seed = 1) { this.folk = new Aloft(G, this, seed + 900); }

  /** they walk on the ceiling */ get on(): boolean { return this.G.P.head < 0; }
  /** they are in one of these corridors, whichever way up. There nobody is moved, and nobody else turns up */ get inside(): boolean { return this.in !== null; }
  /** how high that is (m) */ get high(): number { return (this.G.cur.s!.upside?.ceil ?? 0) / 100; }
  /** what they walk on up there */
  ground(p: Place = this.G.cur): Ground { const b = p.g!.b; let o = this.grounds.get(b); if (!o) this.grounds.set(b, (o = overturn(b, b.hung ?? []))); return o; }
  /** the same as a place in which one can find one's way, see walk.ts. x is counted from the other side in there */
  aloft(p: Place = this.G.cur): Place { const g = p.g!; let q = this.places.get(g.b); if (!q) { const o = this.ground(p); this.places.set(g.b, (q = { ...p, s: o.sheet, g: { ...g, b: { ...g.b, ...o, way: above(o) } } } as Place)); } return q; }
  walk(i: Input, dt: number): void { this.G.P.above(this.ground(), this.high, i, dt); }

  /** Are they past the middle of one of these corridors? Then it is time, as soon as there is nothing in view that would be on the wrong side of it afterwards */
  turn(): void {
    const G = this.G, P = G.P, u = G.cur.s!.upside, t = u ? twistAt(u, P.x, P.z) : null; this.in = t && Math.abs(P.eye - middle(t)) < t.high / 200 ? t : null; if (!u || !t || !this.in) return;
    const a = along(t, P.x, P.z)[0], far = this.on ? a - MID : MID - a, here = (x: number, z: number): boolean => twistAt(u, x, z) === t; if (far < PAST) return;
    if (far < LATE && (G.soles.tell(here) || G.coat.inTheWay() || G.others.list.some((q) => q.veil > 0 && here(q.x, q.z)))) return;
    G.soles.wipe(here); G.over(t); if (this.on) { this.met.over++; this.folk.begin(); } else { this.met.back++; this.folk.end(); }
  }

  inTheWay(): boolean { return this.folk.inTheWay(); }
  moved(T: Iso, a: Place, b: Place): void { this.folk.moved(T, a, b); }
  shown(): Body[] { return this.folk.shown(); }
  update(dt: number): void { if (this.on && !this.in) this.met.sec += dt; this.folk.update(dt); }
}
