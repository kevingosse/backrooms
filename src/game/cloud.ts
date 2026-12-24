/**
 * IT LOOKS LIKE SOMETHING. In one of the rooms where weather is made there is a cloud, behind a rope. It is a real one: it moves, and one can put one's head into it. Clouds look like things. This one does so on purpose, but only
 * from where one comes in: whoever walks round it, or up to it, finds a cloud. What it looks like depends on how often they have been here. After a while it looks like themselves, and from then on it does so from everywhere.
 */
import { clamp, damp, smooth, wrapPi } from '../core/math.ts';
import { type Cloudy, drift, from, lit, seems } from '../world/cloud.ts';
import { CELL, PropInst } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** how fast it turns towards them (rad/s) */
const TURNS = 0.62;
export class Cloud {
  /** for how long (s) it has looked like something to them, like somebody, and for how long their head has been in it */
  met = { like: 0, who: 0, in: 0 }; /** how deep their head is in it, 0..1 */ inside = 0;
  private of: Place | null = null; private p: PropInst | null = null; private k = 0; private turn = 0; private lit = [0, 0, 0]; private at = [99, 99];
  constructor(private G: Game) {}
  private look(): void {
    const G = this.G, s = G.cur.s!; if (this.of !== G.cur) { this.of = G.cur; this.p = s.tags.attractor === 'cloud' ? s.props.find((p) => p.type === 'cloud') ?? null : null; } const p = this.p; if (!p) { this.inside = 0; this.at = [99, 99]; return; }
    // somebody who has been put into another place while they looked at it is still in the same spot, as far as it is concerned
    const [x, z] = from(p, this.G.P.camX, this.G.P.camZ), was = this.at; this.at = [x, z]; if (Math.hypot(x - was[0], z - was[1]) < 0.6) return; const w = seems(Number(p.p.v ?? 0), x, z); this.k = w[0]; this.turn = w[1]; this.lit = this.light(p);
  }
  private light(p: PropInst): number[] { const G = this.G; return lit(G.cur.s!, G.cur.g!.b.floorLight, p, G.lamp); }
  data(): Cloudy | null { this.look(); const p = this.p, t = this.G.time; return p && { of: this.G.cur.g, x: p.x, y: p.y + drift(t), z: p.z, yaw: (p.yaw * Math.PI) / 180 + this.turn, k: this.k, light: this.lit }; }
  update(dt: number): void {
    this.look(); const p = this.p, G = this.G, P = G.P; if (!p) return; const [x, z] = this.at, [k, a] = seems(Number(p.p.v ?? 0), x, z), l = this.light(p); this.k = damp(this.k, k, 1.7, dt); this.turn = wrapPi(this.turn + clamp(wrapPi(a - this.turn), -TURNS * dt, TURNS * dt)); for (let i = 0; i < 3; i++) this.lit[i] = damp(this.lit[i], l[i], 0.8, dt);
    const c = Math.cos(this.turn), s = Math.sin(this.turn), X = x * c + z * s, Z = -x * s + z * c, d = Math.hypot(X / 0.86, (P.eye - p.y - 1.58) / 0.36, Z / 0.4); this.inside = 1 - smooth(0.72, 1.12, d); if (this.inside > 0.5) this.met.in += dt;
    if (this.k > 0.75 && Math.abs(wrapPi(Math.atan2(p.x - P.x, -(p.z - P.z)) - P.yaw)) < 0.5 && G.vis.has(Math.floor(p.z / CELL) * G.cur.s!.w + Math.floor(p.x / CELL))) { if (Number(p.p.v) > 2) this.met.who += dt; else this.met.like += dt; }
  }
}
