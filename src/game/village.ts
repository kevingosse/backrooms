/**
 * THE VILLAGE (gen/named.ts, the MUSH ROOM). They are like crickets. Seen from the door there is a light on everywhere, and whoever walks up to it finds it dark, and quiet: it is further off that the lights are on. One has to stand still for a while,
 * then somebody puts a lamp on, and then the next one does. And now and again, behind one's back, another one has come up.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, lerp } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import type { PropInst } from '../world/sheet.ts';
import { sees } from './look.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** one of them. late: which one of those that come up later it is, home: somebody lives there, in: where the light goes when it is put out, own: how patient whoever lives there is */
interface Home { i: number; p: PropInst; h: number; R: number; late: number; home: boolean; in: [number, number, number]; own: number }
export type Heard = { k: 'off' | 'on' | 'up' | 'voice' | 'door' | 'scales' | 'dog'; x: number; y: number; z: number };

export class Village {
  dial = 0.5; heard: Heard[] = [];
  /** how many of the lights are on, of all there are, 0..1 */ lit = 1;
  /** how many have been put out because of them, for how long they have stood in the middle of it with the lights on, how many have come up meanwhile, and how long they have looked at what has been picked */ met = { out: 0, still: 0, up: 0, picked: 0 };
  private lists = new WeakMap<GpuSheet, Home[]>(); private at: { place: number; still: number; on: boolean[]; due: number[]; off: number[]; up: number; next: number; say: number } | null = null; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private list(g: GpuSheet): Home[] {
    let l = this.lists.get(g); if (!l) { const s = g.b.sheet, rad = Math.PI / 180; l = []; if (s.tags.attractor === 'mush') g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type !== 'mushling' || p.p.k === 1 || p.p.k === 3) { if (p.type !== 'mushling' || !p.p.late) return; } const Y = p.yaw * rad, n = Number(p.p.nod ?? 0) * rad, h = Number(p.p.h ?? 0.4); l!.push({ i, p, h, R: p.p.loose || p.p.k === 2 ? 0 : h * 0.24, late: Number(p.p.late ?? 0), home: !!p.p.home, in: [-Math.sin(Y) * Math.cos(n) * 0.012, -Math.sin(n) * 0.012, Math.cos(Y) * Math.cos(n) * 0.012], own: ((p.seed * 37) % 100) / 100 }); }); this.lists.set(g, l); } return l;
  }
  /** how much of everything else one does not hear in here, 0..1: something as small as that wants to be listened to */ hush = 0;
  private seen(o: Home, more?: number): boolean { return sees(this.G, o.p.x, o.p.z, o.h * 0.5, more, o.h); }
  private there(o: Home): boolean { return !o.late || (this.at?.up ?? 0) >= o.late; }
  inTheWay(): boolean { const q = this.at, g = this.G.cur.g; return !!q && !!g && q.place === this.G.cur.id && this.list(g).some((o, k) => ((o.home && !q.on[k]) || o.late > 0) && this.seen(o)); }
  moved(T: Iso, a: Place, b: Place): void { const q = this.at, x = a.spec.attractor, y = b.spec.attractor; if (q && x?.id === 'mush' && y?.id === 'mush' && x.rev === y.rev && !T.k && !T.tx && !T.tz) q.place = b.id; else this.at = null; }
  moves(g: GpuSheet): Moves | undefined {
    const l = this.list(g); if (!l.length) return undefined; const q = this.G.cur.g === g && this.at?.place === this.G.cur.id ? this.at : null, m: Moves = new Map();
    l.forEach((o, k) => { if (o.late && !(q && q.up >= o.late)) m.set(o.i, null); else if (q && o.home && !q.on[k]) m.set(o.i, { pin: [o.p.x, o.p.y, o.p.z], axis: [0, 1, 0], hop: o.in, a: [0] }); }); return m.size ? m : undefined;
  }

  update(dt: number): void {
    const G = this.G, P = G.P, g = G.cur.g, l = g ? this.list(g) : []; if (!l.length) { this.at = null; this.lit = 1; this.hush = 0; return; }
    let q = this.at; if (!q || q.place !== G.cur.id) { q = this.at = { place: G.cur.id, still: 0, on: l.map(() => true), due: l.map(() => 0), off: l.map(() => 9), up: 0, next: lerp(15, 6, this.dial), say: 3 }; this.lit = 1; }
    const s = G.cur.s!, r = this.r, inside = s.room[G.cell] === s.tags.attractorRoom, walks = P.speed > 0.12; q.still = walks ? 0 : q.still + dt; const far = lerp(2.7, 3.7, this.dial), wait = lerp(6.5, 3.6, this.dial); let on = 0, all = 0, near = 0;
    l.forEach((o, k) => {
      if (!this.there(o)) return; const d = Math.hypot(o.p.x - P.x, o.p.z - P.z); if (o.R && d < 2) P.round = [...P.round, [o.p.x, o.p.z, o.R]]; if (!o.home) return; const at = (n: Heard['k']): void => { if (this.heard.length < 5 && d < 9) this.heard.push({ k: n, x: o.p.x, y: o.p.y + o.h * 0.5, z: o.p.z }); };
      if (q!.on[k]) { if (walks && d < far && !q!.due[k]) q!.due[k] = 0.05 + d * 0.13 + o.own * 0.35; if (q!.due[k] && (q!.due[k] -= dt) <= 0) { q!.due[k] = 0; q!.on[k] = false; at('off'); this.met.out++; } }
      else { q!.due[k] = d > far + 0.9 ? q!.due[k] + dt : 0; if (q!.due[k] > 1.6 + o.own * 3 || q!.still > wait + o.own * 8) { q!.due[k] = 0; q!.on[k] = true; at('on'); } }
      all++; if (q!.on[k]) { on++; if (d < 3.6) near++; }
    });
    this.lit += ((all ? on / all : 1) - this.lit) * Math.min(1, dt * 7);
    this.hush = inside ? (q.still > wait ? 1 : 0.5) : 0;
    // now it is quiet in here, and one can hear that somebody is at home
    if (inside && q.still > wait && near >= 4) { this.met.still += dt; if ((q.say -= dt) <= 0) { q.say = r.range(0.7, 2.6); const n = l.filter((o, k) => o.home && q!.on[k] && this.there(o) && Math.hypot(o.p.x - P.x, o.p.z - P.z) < 4.2), o = n.length ? r.pick(n) : null; if (o && this.heard.length < 5) this.heard.push({ k: r.weighted([['voice', 8], ['door', 3], ['scales', 1.4], ['dog', 1]] as const), x: o.p.x, y: o.p.y + o.h * 0.5, z: o.p.z }); } }
    // they come up overnight. It is always night somewhere behind them
    l.forEach((o, k) => { q!.off[k] = this.seen(o) ? 0 : q!.off[k] + dt; }); if (inside) q.next -= dt;
    if (q.next <= 0) { const k = l.findIndex((o) => o.late === q!.up + 1), o = l[k]; if (!o) q.next = 1e9; else if (q.off[k] > 0.4 && Math.hypot(o.p.x - P.x, o.p.z - P.z) > 0.9 + o.h) { q.up++; q.on[k] = Math.hypot(o.p.x - P.x, o.p.z - P.z) > far; q.next = lerp(26, 9, this.dial) * r.range(0.7, 1.3); this.met.up++; if (this.heard.length < 5) this.heard.push({ k: 'up', x: o.p.x, y: o.p.y + 0.1, z: o.p.z }); } }
    if (inside && l.some((o) => o.p.p.loose && Math.hypot(o.p.x - P.x, o.p.z - P.z) < 3 && this.seen(o, -0.2))) this.met.picked += dt; this.lit = clamp(this.lit, 0, 1);
  }
}
