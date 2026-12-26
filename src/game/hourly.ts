/**
 * CUCKOO CLOCK (gen/props_transit.ts). A small house on the wall. Every hour, which does not take an hour here, its door turns round, and with it comes somebody out who calls as many times as it is late.
 * It is the same time in all of them (world/hours.ts), so that nothing gives away that somebody has been put somewhere else.
 */
import type { GpuSheet, Moves } from '../render/renderer.ts';
import { DOOR, calls, turned } from '../world/hours.ts';
import { sees } from './look.ts';
import type { Game } from './game.ts';

interface House { i: number; x: number; y: number; z: number; pin: [number, number, number] }
export class Hourly {
  /** the door, 0 when it opens and 1 when it shuts, and every shout, from 0 */ heard: { k: 'door' | 'call'; x: number; y: number; z: number; n: number }[] = []; /** for how long somebody has looked at whoever was outside (s) */ met = { out: 0 };
  private lists = new WeakMap<GpuSheet, House[]>(); private last = -1; private going = false;
  constructor(private G: Game) {}

  private list(g: GpuSheet): House[] {
    let l = this.lists.get(g); if (!l) { const s = g.b.sheet, o: House[] = []; g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop], a = (p.yaw * Math.PI) / 180; if (p.type === 'cuckoo') o.push({ i, x: p.x, y: p.y, z: p.z, pin: [p.x + Math.sin(a) * DOOR, p.y, p.z - Math.cos(a) * DOOR] }); }); this.lists.set(g, (l = o)); } return l;
  }
  moves(g: GpuSheet): Moves | undefined { const l = this.list(g), a = [turned(this.G.time)]; return l.length ? new Map(l.map((o) => [o.i, { pin: o.pin, axis: [0, 1, 0], hop: [0, 0, 0], a }])) : undefined; }

  update(dt: number): void {
    const G = this.G, P = G.P, l = G.cur.g ? this.list(G.cur.g) : []; if (!l.length) { this.last = -1; this.going = false; return; }
    const a = turned(G.time), k = calls(G.time), go = a % Math.PI > 0.01 && a % Math.PI < Math.PI - 0.01, far = (o: House): number => Math.hypot(o.x - P.x, o.z - P.z), o = l.reduce((q, e) => (far(e) < far(q) ? e : q)), d = far(o), say = (w: 'door' | 'call', n: number): void => { if (d < 14 && this.heard.length < 4) this.heard.push({ k: w, x: o.pin[0], y: o.y, z: o.pin[2], n }); };
    if (go && !this.going) say('door', a < Math.PI ? 0 : 1); if (k >= 0 && k !== this.last) say('call', k); this.last = k; this.going = go; if (k >= 0 && d < 4.5 && sees(G, o.x, o.z, 0.2, -0.15, 0.2)) this.met.out += dt;
  }
}
