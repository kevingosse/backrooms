/**
 * PUT AWAY WITH THE OTHERS. Among the things that are kept behind the doors that roll up there are rooms, with everything in them. Whoever goes into one of them and looks round is in it, only that by then it is the room in the
 * place it has been taken from (Director.shelve): the way they came is shut, and next to it there is a door that has not been there. That is when they hear it come down.
 *
 * Nobody is to be seen. Somebody is still out there: a bolt, a padlock, then steps that go away. There is light under the door until they have got as far as the switch.
 */
import type { Iso } from '../core/iso.ts';
import { RNG } from '../core/rng.ts';
import type { V3 } from '../core/math.ts';
import { SINK } from '../gen/props_store.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** what there is to be heard, and when (s) */
const BOLT = 1.75, LOCK = 2.5, WALK = 3.7, PACE = 0.56;

export class Kept {
  dial = 0.5; heard: { k: 'down' | 'bolt' | 'lock' | 'step' | 'switch'; x: number; y: number; z: number; /** how far behind the door (m) */ off: number }[] = [];
  /** how long the light under the door has been in view, and whether they have seen it go out */ met = { shut: 0, light: 0, out: 0 };
  private at: { place: number; i: number; p: V3; /** along the wall */ a: [number, number]; t: number; steps: number; n: number; cells: number[] } | null = null; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** they are in there, and it has been shut */
  shut(): void {
    const G = this.G, g = G.cur.g, s = G.cur.s; if (!g || !s) return; let b: number | null = null, bd = 1e9; g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type !== 'rollback') return; const d = Math.hypot(p.x - G.P.x, p.z - G.P.z); if (d < bd) { bd = d; b = i; } });
    if (b === null || bd > 14) return; const m = g.b.propMeshes[b], p = s.props[m.prop], a = (p.yaw * Math.PI) / 180, e = this.r.sign(); this.at = { place: G.cur.id, i: b, p: [p.x, p.y, p.z], a: [Math.cos(a) * e, Math.sin(a) * e], t: 0, steps: this.r.irange(8, 11), n: 0, cells: m.cells }; this.say('down');
  }
  private say(k: 'down' | 'bolt' | 'lock' | 'step' | 'switch', off = 0): void { const o = this.at!; this.heard.push({ k, x: o.p[0] + o.a[0] * off, y: o.p[1] + (k === 'down' ? 0.7 : k === 'step' ? 0.05 : k === 'switch' ? 1.3 : 0.95), z: o.p[2] + o.a[1] * off, off }); }
  /** can they see the bottom of it? */
  private seen(): boolean { const o = this.at, G = this.G; if (!o) return false; const dx = o.p[0] - G.P.x, dz = o.p[2] - G.P.z; return dx * Math.sin(G.P.yaw) - dz * Math.cos(G.P.yaw) > 0.2 && o.cells.some((c) => G.vis.has(c)); }
  /** anywhere else there is no light under it */
  inTheWay(): boolean { return this.seen(); }
  moved(T: Iso, a: Place, b: Place): void { if (a !== b || T.k || T.tx || T.tz) this.at = null; }
  moves(g: GpuSheet): Moves | undefined { const o = this.at; return !o || this.G.cur.g !== g || this.G.cur.id !== o.place ? undefined : new Map([[o.i, { pin: o.p, axis: [0, 1, 0] as V3, hop: [0, SINK, 0] as V3, a: [0] }]]); }

  update(dt: number): void {
    const o = this.at; if (!o) return; if (this.G.cur.id !== o.place) { this.at = null; return; } const was = o.t; o.t += dt; const past = (t: number): boolean => was < t && o.t >= t; if (this.seen()) { this.met.shut += dt; this.met.light += dt; }
    if (past(BOLT)) this.say('bolt'); if (past(LOCK)) this.say('lock'); while (o.n < o.steps && o.t >= WALK + o.n * PACE) { this.say('step', 0.5 + o.n * 0.72); o.n++; }
    if (o.t >= WALK + o.steps * PACE + 0.9) { this.say('switch', 0.9 + o.steps * 0.72); if (this.seen()) this.met.out++; this.at = null; }
  }
}
