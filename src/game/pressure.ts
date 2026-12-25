/**
 * WHAT HANGS ON THE WALL. A barometer does not say here what the weather is going to be. It says whether anything has changed: SAME on the left, CHANGE on the right. Whenever the place they are in has become another one without
 * their noticing it, the hand goes over to CHANGE, and it takes half a minute until it believes that it is all right again. Nothing else in here tells them. A door is not a change: they know about that.
 *
 * And thunder is a sheet of metal that somebody has to shake. It says so next to it. Nobody does.
 *
 * Both are the same everywhere at any moment, so whoever is put into another place while they look at one of them sees it go on, and neither of them is in the way of anything.
 */
import { clamp, lerp, smooth } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** how far it is from SAME to CHANGE (rad), and what they have not noticed */
const OVER = 2.24, UNSEEN = new Set(['kin', 'natural', 'empty', 'push', 'new', 'drift', 'loop', 'dark']);
/** for how long (s) a sheet is shaken, and how long it takes until it hangs still */
const SHAKEN = 1.9, STILL = 12;
interface Thing { i: number; x: number; y: number; z: number; yaw: number }

export class Pressure {
  /** for how long (s) they have seen the hand at CHANGE, and how often it has thundered while they were near */
  met = { change: 0, thunder: 0 }; dial = 0.5; heard: { x: number; y: number; z: number; k: number }[] = [];
  /** where the hand is (rad from SAME), and how fast it goes */ hand = 0; private v = 0; /** since when nothing has changed, and since when it has thundered (s) */ since = 99; shaken = 99; private due = 9; private r: RNG;
  private of: Place | null = null; private dials: Thing[] = []; private sheets: Thing[] = [];
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  moved(kind: string): void { if (UNSEEN.has(kind)) this.since = 0; }
  private all(): void { const G = this.G; if (this.of === G.cur) return; this.of = G.cur; this.dials = []; this.sheets = []; G.cur.g!.b.propMeshes.forEach((m, i) => { const p = G.cur.s!.props[m.prop], l = p.type === 'barometer' ? this.dials : p.type === 'thundersheet' ? this.sheets : null; if (l) l.push({ i, x: p.x, y: p.y, z: p.z, yaw: (p.yaw * Math.PI) / 180 }); }); }
  /** how far the sheet hangs out of the vertical */
  private sway(): number { const t = this.shaken; if (t > STILL) return 0; const e = Math.max(0, t - SHAKEN * 0.8); return 0.05 * Math.sin(t * 28.9) * (0.75 + 0.25 * Math.sin(t * 9.1)) * smooth(0, 0.2, t) * (1 - smooth(SHAKEN * 0.7, SHAKEN * 1.15, t)) + 0.055 * Math.sin(e * 3.1) * Math.exp(-e / 2.4) * (1 - smooth(STILL - 3, STILL, t)); }
  moves(g: GpuSheet): Moves | undefined {
    if (this.G.cur.g !== g) return undefined; this.all(); const a = this.sway(), m: Moves = new Map();
    if (Math.abs(this.hand) > 0.001) for (const o of this.dials) m.set(o.i, { pin: [o.x, o.y, o.z], axis: [-Math.sin(o.yaw), 0, Math.cos(o.yaw)], hop: [0, 0, 0], a: [this.hand] });
    if (a) for (const o of this.sheets) m.set(o.i, { pin: [o.x, o.y + 2.2, o.z], axis: [Math.cos(o.yaw), 0, Math.sin(o.yaw)], hop: [0, 0, 0], a: [a] }); return m.size ? m : undefined;
  }
  update(dt: number): void {
    const G = this.G, P = G.P; this.all(); this.since += dt; this.shaken += dt;
    // it is there at once, a little further than it wanted to, and it takes its time on the way back
    const goal = OVER * (1 - smooth(11, 34, this.since)) + (this.since < 34 ? 0.012 * Math.sin(G.time * 7.3) * Math.sin(G.time * 2.9) : 0), h = Math.min(dt, 0.05); this.v += ((goal - this.hand) * 46 - this.v * 7.5) * h; this.hand = clamp(this.hand + this.v * h, -0.2, OVER + 0.35); if (this.since > 40 && Math.abs(this.hand) < 0.002) this.hand = this.v = 0;
    const near = (l: Thing[], d: number): Thing | null => { let b: Thing | null = null; for (const o of l) { const e = Math.hypot(o.x - P.x, o.z - P.z); if (e < d) { d = e; b = o; } } return b; };
    if (this.hand > 1.6) { const o = near(this.dials, 4.5); if (o && G.vis.has(Math.floor((o.z - Math.cos(o.yaw) * 0.2) / 1.2) * G.cur.s!.w + Math.floor((o.x + Math.sin(o.yaw) * 0.2) / 1.2))) this.met.change += dt; }
    const o = this.sheets.length ? near(this.sheets, 11) : null; if (o && (this.due -= dt) <= 0) { this.due = lerp(75, 28, this.dial) * this.r.range(0.7, 1.7); this.shaken = 0; this.met.thunder++; this.heard.push({ x: o.x, y: o.y + 1.3, z: o.z, k: 1 }); }
  }
}
