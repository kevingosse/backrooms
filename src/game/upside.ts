/**
 * ON THE CEILING. In the middle of a corridor that looks the same upside down (world/upside.ts) they are turned over, and do not notice. Then they get to the end of it and walk out onto the ceiling of a hall: there
 * are lamps in the floor, and overhead there is everything else, with its feet up. Another corridor like that, on the other side, turns them back.
 *
 * It is not the place that is turned over, it is them. Everything stays where it is, in here and in the renderer, and so does everybody else. Only their ground is another one (world/overturn.ts), their head points down
 * (Player.head), and the finished picture is turned by half a turn before anybody sees it.
 */
import { clamp } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Ground } from '../world/flood.ts';
import { overturn } from '../world/overturn.ts';
import { MID, type Twist, along, twistAt } from '../world/upside.ts';
import type { Game } from './game.ts';
import type { Input } from './player.ts';
import type { Place } from './world.ts';

/** how far past the middle they are when it happens, in cells. Whoever stops there and goes to and fro is not turned over all the time */
const PAST = 0.3;

export class Upside {
  /** how many times they have been turned over, and for how many seconds they have been up there */ met = { over: 0, back: 0, sec: 0 }; dial = 0.5;
  private r: RNG; /** the corridor they are in, and how far along it they were just now */ private in: Twist | null = null; private at = 0; private grounds = new WeakMap<object, Ground>();
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** they walk on the ceiling */ get on(): boolean { return this.G.P.head < 0; }
  /** how high that is (m) */ get high(): number { return (this.G.cur.s!.upside?.ceil ?? 0) / 100; }
  /** what they walk on up there */
  ground(p: Place = this.G.cur): Ground { const b = p.g!.b; let o = this.grounds.get(b); if (!o) this.grounds.set(b, (o = overturn(b, b.hung ?? []))); return o; }
  walk(i: Input, dt: number): void { this.G.P.above(this.ground(), this.high, i, dt); }

  /** have they just come past the middle of one of these corridors? */
  turn(): void {
    const { P, cur } = this.G, u = cur.s!.upside, t = u ? twistAt(u, P.x, P.z) : null; if (!t || Math.abs(P.eye - (t.floor + t.high / 2) / 100) > t.high / 200) { this.in = null; return; }
    const [a] = along(t, P.x, P.z), was = this.in === t ? this.at : a; this.in = t; this.at = a; if (this.on ? was < MID + PAST && a >= MID + PAST : was > MID - PAST && a <= MID - PAST) { this.G.over(t); this.met[this.on ? 'over' : 'back']++; }
  }
  update(dt: number): void { if (this.on) this.met.sec += dt; }
  /** how far they are on their way to being somewhere where it can be seen, 0..1. For whoever counts on nothing being changed */ get near(): number { return this.in ? clamp(1 - Math.abs(this.at - MID) / MID, 0, 1) : 0; }
}
