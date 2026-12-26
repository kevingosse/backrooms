/**
 * SOMEWHERE TO CHANGE. The doors of the huts on the beach end a hand's breadth above their floor (gen/props_shore.ts), so that one can see whether there is anybody inside. In one of them there is: two feet, right behind the
 * door, and they point at whoever is looking.
 *
 * They do not mind being looked at from a distance, and shift their weight now and then. Whoever comes closer sees them go back into the dark, one step and another; that is all the room there is in there. After that nobody is in
 * it, however long one looks. But whoever stands in front of the door for a while hears a knock. It comes from the inside.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { HUT } from '../gen/props_shore.ts';
import type { Body } from '../render/renderer.ts';
import { CELL, PropInst } from '../world/sheet.ts';
import type { Game } from './game.ts';
import { clear } from './walk.ts';
import type { Place } from './world.ts';

interface Inside { p: PropInst; /** 0 they stand there, 1 they go back, 2 there is nobody any more */ at: number; /** how far behind the door, m */ deep: number; side: number; phase: number; step: number; /** until they move a foot */ next: number; seen: number; /** for how long somebody has been standing in front of it since */ wait: number; knocked: boolean; light: number[] }

export class Hut {
  /** how long they have been seen, and how often it has knocked */
  met = { feet: 0, back: 0, knock: 0 }; dial = 0.5; heard: { k: 'step' | 'knock'; x: number; y: number; z: number }[] = [];
  who: Inside | null = null; private of: Place | null = null; private r: RNG; private look = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** so far in front of the door */
  front(p: PropInst, d = 0): [number, number] { const a = (p.yaw * Math.PI) / 180; return [p.x + Math.sin(a) * (HUT.d / 2 + d), p.z - Math.cos(a) * (HUT.d / 2 + d)]; }
  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  /** how far the player is from that door if they look at its lower end, else -1 */
  sees(p: PropInst, wide = 0.62): number {
    const G = this.G, P = G.P, [x, z] = this.front(p), [fx, fz] = this.front(p, 0.2), dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz), a = (p.yaw * Math.PI) / 180, c = this.cell(fx, fz); if (d > 17 || (dx * Math.sin(a) - dz * Math.cos(a)) / (d || 1) < 0.3 || c < 0 || !G.vis.has(c)) return -1;
    if (d > 0.7 && Math.abs(wrapPi(Math.atan2(-dx, dz) - P.yaw)) > wide) return -1; return clear(G.cur, [P.camX, P.eye, P.camZ], [fx, p.y + 0.24, fz]) ? d : -1;
  }
  /** is any of it on the screen? Then nobody may come or go in there */
  private near(p: PropInst): boolean { const G = this.G; return [0.2, 0.9].some((d) => { const [x, z] = this.front(p, d), c = this.cell(x, z); return c >= 0 && G.vis.has(c); }); }
  inTheWay(): boolean { const o = this.who; return !!o && o.at < 2 && this.near(o.p); }
  moved(T: Iso, a: Place, b: Place): void { if (a !== b || T.k || T.tx || T.tz) this.who = null; if (a !== b) this.of = null; }
  shown(): Body[] {
    const o = this.who; if (!o || o.at > 1) return []; const a = (o.p.yaw * Math.PI) / 180, [x, z] = this.front(o.p, -o.deep); return [{ x: x + Math.cos(a) * o.side, y: o.p.y + HUT.floor, z: z + Math.sin(a) * o.side, yaw: a, size: 1, phase: o.phase, step: o.step, nod: 0, veil: 1, light: o.light, on: 1 }];
  }
  private lit(o: Inside): number[] { const [x, z] = this.front(o.p, 0.7), k = 0.62 * Math.exp(-Math.max(0, o.deep - 0.25) * 2); return this.G.others.light(x, z).map((v) => v * k); }

  update(dt: number): void {
    const G = this.G, s = G.cur.s!, r = this.r; if (this.of !== G.cur) { this.of = G.cur; this.who = null; this.look = 0; if (s.tile || !s.props.some((p) => p.type === 'beachhut')) return; const l = s.props.filter((p) => p.type === 'beachhut' && !this.near(p)); if (l.length && r.chance(lerp(0.45, 0.95, this.dial))) { const p = r.pick(l); this.who = { p, at: 0, deep: 0.29, side: r.range(-0.07, 0.07), phase: 0, step: 0, next: r.range(2, 7), seen: 0, wait: 0, knocked: false, light: [0, 0, 0] }; this.who.light = this.lit(this.who); } return; }
    const o = this.who; if (!o) return; if ((this.look -= dt) <= 0) this.look = 0; const d = this.sees(o.p), foot = (): void => { const [x, z] = this.front(o.p, -o.deep); this.heard.push({ k: 'step', x, y: o.p.y + 0.15, z }); };
    if (o.at === 0) {
      if (d > 0) { o.seen += dt; this.met.feet += dt; } o.next -= dt;
      if (o.next < 0) { const was = o.phase; o.phase += dt * 5.2; o.step = 0.16 * Math.sin(Math.min(Math.PI, o.phase % Math.PI)); if (Math.floor(o.phase / Math.PI) !== Math.floor(was / Math.PI)) { o.phase = Math.floor(o.phase / Math.PI) * Math.PI; o.step = 0; o.next = r.range(3.5, 9); foot(); } }
      if (d > 0 && (d < lerp(3, 4.6, this.dial) || (o.seen > 12 && d < 5.4)) && o.seen > 0.5) { o.at = 1; o.next = 0; }
    } else if (o.at === 1) { // two steps, backwards
      const was = o.phase, v = 0.62 * clamp(o.next / 0.3, 0.1, 1); o.next += dt; o.deep += v * dt; o.phase -= v * dt * 5.4; o.step += (0.55 - o.step) * (1 - Math.exp(-dt * 6)); if (Math.floor(o.phase / Math.PI) !== Math.floor(was / Math.PI)) foot(); if (d > 0) this.met.back += dt; if (o.deep > 1.32) o.at = 2;
    } else { // nobody
      const P = G.P, [x, z] = this.front(o.p), close = Math.hypot(P.x - x, P.z - z) < 1.7 && Math.abs(P.y - o.p.y) < 1 && d > 0 && P.speed < 0.3; o.wait = close ? o.wait + dt : Math.max(0, o.wait - dt); if (!o.knocked && o.wait > 4.5) { o.knocked = true; this.met.knock++; this.heard.push({ k: 'knock', x, y: o.p.y + 1.2, z }); }
    }
    if (o.at < 2) { const k = 1 - Math.exp(-dt * 4), l = this.lit(o); o.light = o.light.map((v, i) => v + (l[i] - v) * k); } if (this.heard.length > 8) this.heard.shift();
  }
}
