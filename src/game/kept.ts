/**
 * PUT AWAY WITH THE OTHERS. Among the things that are kept behind the doors that roll up there are rooms, with everything in them. Whoever goes into one of them and looks round is in it, only that by then it is the room in the
 * place it has been taken from (Director.shelve): the way they came is shut, and next to it there is a door that has not been there. That is when they hear it come down.
 *
 * Nobody is to be seen. Somebody is still out there: a bolt, a padlock, then steps that go away. There is light under the door until they have got as far as the switch.
 *
 * And there is the unit where there is room for whoever comes in (the landmark `stored`). If they take the place that is meant for them, that is written down, behind their backs, and also when they leave it again.
 */
import type { Iso } from '../core/iso.ts';
import { RNG } from '../core/rng.ts';
import type { V3 } from '../core/math.ts';
import { SPOT, oclock } from '../gen/keep.ts';
import { SINK } from '../gen/props_store.ts';
import { CELL, HALF } from '../world/sheet.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** what there is to be heard, and when (s) */
const BOLT = 1.75, LOCK = 2.5, WALK = 3.7, PACE = 0.56;

export class Kept {
  dial = 0.5; heard: { k: 'down' | 'bolt' | 'lock' | 'step' | 'switch' | 'print'; x: number; y: number; z: number; /** how far behind the door (m) */ off: number }[] = [];
  /** how long the light under the door has been in view, and whether they have seen it go out */ met = { shut: 0, light: 0, out: 0, /** they have read that they are in, and that they are not any more */ in: 0, left: 0 }; /** at what time they have been where they belong */ stood = '';
  /** the slips of paper of which only one is there, and which of them that is */ private slips = new WeakMap<GpuSheet, { i: number; st: number; x: number; y: number; z: number; cells: number[] }[]>(); private state = new WeakMap<GpuSheet, number>(); private there = 0;
  private at: { place: number; i: number; p: V3; /** along the wall */ a: [number, number]; t: number; steps: number; n: number; cells: number[] } | null = null; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** they are in there, and it has been shut */
  shut(): void {
    const G = this.G, g = G.cur.g, s = G.cur.s; if (!g || !s) return; let b: number | null = null, bd = 1e9; g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type !== 'rollback') return; const d = Math.hypot(p.x - G.P.x, p.z - G.P.z); if (d < bd) { bd = d; b = i; } });
    if (b === null || bd > 14) return; const m = g.b.propMeshes[b], p = s.props[m.prop], a = (p.yaw * Math.PI) / 180, e = this.r.sign(); this.at = { place: G.cur.id, i: b, p: [p.x, p.y, p.z], a: [Math.cos(a) * e, Math.sin(a) * e], t: 0, steps: this.r.irange(8, 11), n: 0, cells: m.cells }; this.say('down');
  }
  private papers(g: GpuSheet): { i: number; st: number; x: number; y: number; z: number; cells: number[] }[] {
    let l = this.slips.get(g); if (!l) { l = []; if (g.b.sheet.tags.attractor === 'stored') g.b.propMeshes.forEach((m, i) => { const p = g.b.sheet.props[m.prop]; if (p.type === 'slip' && p.p.st !== undefined) l!.push({ i, st: Number(p.p.st), x: p.x, y: p.y, z: p.z, cells: m.cells }); }); this.slips.set(g, l); } return l;
  }
  /** somebody keeps the books, but not while one is looking */
  private books(dt: number): void {
    const G = this.G, g = G.cur.g, l = g && G.cur.spec.attractor?.id === 'stored' ? this.papers(g) : null; if (!g || !l || !l.length) { this.there = 0; return; }
    const t = G.cur.s!.tags, P = G.P, x = (Number(t.ax) + 5) * CELL, z = Number(t.az) * CELL + HALF + SPOT.z, inside = Math.abs(P.x - x) < SPOT.w && Math.abs(P.z - z) < SPOT.l, far = Math.hypot(P.x - x, P.z - z) > 1.35, st = this.state.get(g) ?? 0, q = l[0]; this.there = inside ? this.there + dt : 0;
    const dx = q.x - P.x, dz = q.z - P.z, seen = dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw) > 0 && q.cells.some((c) => G.vis.has(c)); if (seen && Math.hypot(dx, dz) < 3) { if (st === 1) this.met.in += dt; if (st === 2) this.met.left += dt; }
    const next = inside ? (this.there > 1.1 ? 1 : st) : far && st === 1 ? 2 : st; if (next === st || seen) return; this.state.set(g, next); if (next === 1) this.stood = oclock(G.late() / 1000); this.heard.push({ k: 'print', x: q.x, y: q.y + 0.1, z: q.z, off: 0 });
  }
  private say(k: 'down' | 'bolt' | 'lock' | 'step' | 'switch', off = 0): void { const o = this.at!; this.heard.push({ k, x: o.p[0] + o.a[0] * off, y: o.p[1] + (k === 'down' ? 0.7 : k === 'step' ? 0.05 : k === 'switch' ? 1.3 : 0.95), z: o.p[2] + o.a[1] * off, off }); }
  /** can they see the bottom of it? */
  private seen(): boolean { const o = this.at, G = this.G; if (!o) return false; const dx = o.p[0] - G.P.x, dz = o.p[2] - G.P.z; return dx * Math.sin(G.P.yaw) - dz * Math.cos(G.P.yaw) > 0.2 && o.cells.some((c) => G.vis.has(c)); }
  /** anywhere else there is no light under it */
  inTheWay(): boolean { return this.seen(); }
  moved(T: Iso, a: Place, b: Place): void { if (a !== b || T.k || T.tx || T.tz) this.at = null; }
  moves(g: GpuSheet): Moves | undefined {
    const o = this.at, l = this.papers(g), lit = o && this.G.cur.g === g && this.G.cur.id === o.place; if (!lit && !l.length) return undefined;
    const m: Moves = new Map(), st = this.state.get(g) ?? 0; if (lit) m.set(o.i, { pin: o.p, axis: [0, 1, 0], hop: [0, SINK, 0], a: [0] }); for (const q of l) if (q.st !== st) m.set(q.i, null); return m;
  }

  update(dt: number): void {
    this.books(dt); const o = this.at; if (!o) return; if (this.G.cur.id !== o.place) { this.at = null; return; } const was = o.t; o.t += dt; const past = (t: number): boolean => was < t && o.t >= t; if (this.seen()) { this.met.shut += dt; this.met.light += dt; }
    if (past(BOLT)) this.say('bolt'); if (past(LOCK)) this.say('lock'); while (o.n < o.steps && o.t >= WALK + o.n * PACE) { this.say('step', 0.5 + o.n * 0.72); o.n++; }
    if (o.t >= WALK + o.steps * PACE + 0.9) { this.say('switch', 0.9 + o.steps * 0.72); if (this.seen()) this.met.out++; this.at = null; }
  }
}
