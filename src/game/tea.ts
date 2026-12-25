/**
 * THE TEA ROOM (gen/named.ts). It is open from five. It is ten to when they come in, and the cups stand on their heads; then it strikes, and the next time they look round there is something in the cups.
 * There are guests, too. They are not at the tables. They are in the tea: it shows the room as it is, the wall, the lamps, the chairs, and who sits on them. Whoever walks up to them sees less and less of them, for that is how it is with
 * what is seen on water, and at the table there are only the cups. Now and then somebody puts the whole of it down, wherever that is, and it goes through all of the tea in rings.
 */
import { DX, DZ, type Iso } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body, GpuSheet, Moves } from '../render/renderer.ts';
import { CELL, PropInst, isOpen } from '../world/sheet.ts';
import { sees } from './look.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** the seats that are taken, in each of its versions (which table * 8 + which chair) */
const TAKEN = [[8, 9, 0, 34, 24], [8, 9, 0, 34, 24, 32], [8, 9, 1, 2, 16, 24, 26, 33], [0, 1, 2, 8, 9, 16, 17, 24, 25, 26, 32, 33, 34, 35], []];
interface Cup { i: number; p: PropInst; late: number }
interface Guest { x: number; y: number; z: number; yaw: number; size: number; own: number }
interface Room { cups: Cup[]; clocks: Cup[]; guests: Guest[]; rev: number; x: number; z: number; /** where the wall is: a ring that comes from there */ edge: [number, number][] }
export type Heard = { k: 'five' | 'cup' | 'down' | 'spoon' | 'talk'; x: number; y: number; z: number };

export class Tea {
  dial = 0.5; heard: Heard[] = [];
  /** it has struck while they were in, how long they have seen somebody who only is in the tea, and how often it has been put down */ met = { five: 0, guests: 0, down: 0 };
  private rooms = new WeakMap<GpuSheet, Room>(); private at: { place: number; t: number; struck: boolean; due: number; full: boolean[]; clock: boolean; off: number[]; next: number; say: number; veil: number[]; turn: number[]; light: number[][]; /** for how long they have not been standing in it. They do not talk about somebody who does */ dry: number } | null = null; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private room(g: GpuSheet): Room | null {
    let o = this.rooms.get(g); if (o) return o; const s = g.b.sheet; if (s.tags.attractor !== 'tea') return null; o = { cups: [], clocks: [], guests: [], rev: Math.min(4, Number(s.tags.rev ?? 0)), x: 0, z: 0, edge: [] };
    g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type === 'teacup') o!.cups.push({ i, p, late: Number(p.p.late ?? 0) }); if (p.type === 'clock' && p.p.late) o!.clocks.push({ i, p, late: Number(p.p.late) }); });
    for (const p of s.props) if (p.type === 'chair' && p.ident && TAKEN[o.rev].includes(p.seed)) { const k = (p.seed * 0.618) % 1, a = (p.yaw * Math.PI) / 180; o.guests.push({ x: p.x + Math.sin(a) * 0.05, y: p.y, z: p.z - Math.cos(a) * 0.05, yaw: a, size: 0.94 + 0.1 * k, own: k }); }
    for (let c = 0; c < s.open.length; c++) if (s.wet[c] === 255 && s.room[c] === s.tags.attractorRoom) for (let d = 0; d < 4; d++) { const x = c % s.w, z = (c / s.w) | 0; if (!isOpen(s, x + DX[d], z + DZ[d]) && (x + z) % 3 === 0) o.edge.push([(x + 0.5 + DX[d] * 0.4) * CELL, (z + 0.5 + DZ[d] * 0.4) * CELL]); }
    this.rooms.set(g, o); return o;
  }
  private mine(g: GpuSheet): Room | null { const q = this.at; return q && this.G.cur.g === g && q.place === this.G.cur.id ? this.room(g) : null; }
  private seen(p: PropInst, R: number, more?: number): boolean { return sees(this.G, p.x, p.z, R, more, R * 2); }
  inTheWay(): boolean { const g = this.G.cur.g, o = g && this.mine(g), q = this.at; return !!o && !!q && (o.guests.some((e, k) => q.veil[k] > 0.02 && sees(this.G, e.x, e.z, 0.5, 0.1)) || o.clocks.some((c) => this.seen(c.p, 0.3)) || (o.rev === 0 && o.cups.some((c) => this.seen(c.p, 0.1)))); }
  moved(T: Iso, a: Place, b: Place): void { const q = this.at, x = a.spec.attractor, y = b.spec.attractor; if (q && x?.id === 'tea' && y?.id === 'tea' && x.rev === y.rev && !T.k && !T.tx && !T.tz) q.place = b.id; else this.at = null; }
  /** those of before, or those of after */
  moves(g: GpuSheet): Moves | undefined {
    const o = this.room(g); if (!o || o.rev) return undefined; const q = this.mine(g) ? this.at : null, m: Moves = new Map(); o.cups.forEach((c, k) => { if ((q?.full[k] ? 1 : 2) === c.late) m.set(c.i, null); }); for (const c of o.clocks) if ((q?.clock ? 1 : 2) === c.late) m.set(c.i, null); return m;
  }
  /** only the tea shows them */
  shown(): Body[] {
    const g = this.G.cur.g, o = g && this.mine(g), q = this.at; if (!o || !q) return []; const t = this.G.time;
    return o.guests.flatMap((e, k): Body[] => { if (q.veil[k] < 0.02) return []; const sip = Math.max(0, Math.sin(t * (0.36 + 0.1 * e.own) + e.own * 17) - 0.55) / 0.45; return [{ x: e.x, y: e.y, z: e.z, yaw: e.yaw, size: e.size, phase: 0, step: 0, sit: 1, nod: -0.1 + 0.16 * sip + 0.03 * Math.sin(t * 0.7 + e.own * 9), arm: (e.own > 0.5 ? 1 : -1) * 0.78 * sip * sip * (3 - 2 * sip), turn: q.turn[k], veil: q.veil[k], light: q.light[k] ?? [0.2, 0.18, 0.14], on: 2 }]; });
  }

  update(dt: number): void {
    const G = this.G, P = G.P, g = G.cur.g, o = g ? this.room(g) : null, r = this.r; if (!o) { this.at = null; return; } let q = this.at;
    if (!q || q.place !== G.cur.id) q = this.at = { place: G.cur.id, t: 0, struck: o.rev > 0, due: lerp(46, 20, this.dial), full: o.cups.map(() => o.rev > 0), clock: o.rev > 0, off: o.cups.map(() => 0), next: lerp(24, 11, this.dial), say: 5, veil: o.guests.map(() => (o.rev ? 1 : 0)), turn: o.guests.map(() => 0), light: o.guests.map((e) => G.others.light(e.x, e.z)), dry: 9 };
    const s = G.cur.s!, inside = s.room[G.cell] === s.tags.attractorRoom; if (!inside) return; q.t += dt; q.dry = P.wade > 0.05 ? 0 : q.dry + dt;
    if (!q.struck && q.t > q.due) { q.struck = true; this.met.five++; const c = o.clocks[0]?.p; if (c) this.heard.push({ k: 'five', x: c.x, y: c.y, z: c.z }); }
    if (q.struck && o.rev === 0) { // five strokes, a second and a half apart
      const late = q.t - q.due; if (!q.clock && late > 0.2 && !o.clocks.some((c) => this.seen(c.p, 0.3))) q.clock = true;
      o.cups.forEach((c, k) => { const on = this.seen(c.p, 0.12); q!.off[k] = on ? 0 : q!.off[k] + dt; if (q!.full[k] || late < 6.5 || q!.off[k] < 0.5) return; const n = c.p.seed; o.cups.forEach((e, j) => { if (e.p.seed === n) q!.full[j] = true; }); if (this.heard.length < 4) this.heard.push({ k: 'cup', x: c.p.x, y: c.p.y, z: c.p.z }); });
    }
    const open = o.rev > 0 && o.rev < 4 ? 1 : q.struck && q.t - q.due > 9 ? 1 : 0; let shows = 0; // they are gone when one stands beside them
    o.guests.forEach((e, k) => { const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz), want = open * clamp((d - 1.7) / 1.2, 0, 1); q!.veil[k] = damp(q!.veil[k], want, want < q!.veil[k] ? 3 : 0.7, dt); const to = wrapPi(Math.atan2(dx, -dz) - e.yaw); q!.turn[k] = damp(q!.turn[k], d < 5.2 && Math.abs(to) < 2 ? clamp(to, -1.1, 1.1) : 0.5 * Math.sin(G.time * 0.23 + e.own * 20), 1.6, dt); if (q!.veil[k] > 0.5 && d > 3 && d < 12 && sees(G, e.x, e.z, 0.4, -0.2)) shows++; }); if (shows > 1) this.met.guests += dt;
    // it is put down
    if (o.rev > 0 && o.rev < 4 && (q.next -= dt) <= 0) { q.next = lerp(60, 22, this.dial) * r.range(0.7, 1.4) * (o.rev === 3 ? 0.7 : 1); this.met.down++; for (const [x, z] of o.edge.slice().sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.z) - Math.hypot(b[0] - P.x, b[1] - P.z)).slice(0, 9)) G.wake.add(x, z, 1.5); this.heard.push({ k: 'down', x: P.x, y: 0.4, z: P.z }); for (const c of r.shuffle([...o.cups]).slice(0, 3)) this.heard.push({ k: 'spoon', x: c.p.x, y: c.p.y, z: c.p.z }); }
    if (open && (q.say -= dt) <= 0) { q.say = r.range(1.6, 5.5); const c = o.cups.filter((e) => Math.hypot(e.p.x - P.x, e.p.z - P.z) > 2.4); if (c.length && this.heard.length < 5) { const e = r.pick(c).p; this.heard.push({ k: P.wade < 0.05 && q.dry > 3 && r.chance(0.62) ? 'talk' : r.chance(0.6) ? 'spoon' : 'cup', x: e.x, y: e.y, z: e.z }); } }
  }
}
