/**
 * Nobody is here. But a chair is still turning, a door has not quite shut yet, a lid is still going round on the kitchen floor: somebody has been here
 * until a second ago, and one is always that second late.
 *
 * All of it is where it was built, and as it was built once it has come to rest. So a place looks like its descriptors say again as soon as that is
 * over, and until then nobody is put anywhere else while they can see it. What nobody can see yet waits: a chair does not turn for hours, it begins to
 * run down when it comes into view. What one can hear goes on while it waits, so that there is somebody bouncing a ball in the next room.
 *
 * Later there are several things one after the other, always round the next corner. Then all the chairs of an office. And when one has got used to
 * that and stays to look at one of these chairs, somebody sits down.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import type { V3 } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { DISC } from '../gen/props_left.ts';
import type { GpuSheet, Moves, Turn } from '../render/renderer.ts';
import { CELL, PropInst, floorAt } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Leaf } from './swing.ts';
import { GRAIN, Way, along, clear, free, long, route, spread } from './walk.ts';
import type { Place } from './world.ts';

export type What = 'chair' | 'door' | 'disc' | 'ball' | 'swing';
/** they can be heard from the next room, so there is never more than one of these */
const LOUD = new Set<What>(['disc', 'ball', 'swing']);
/** something that somebody could have let go of */
interface Thing { i: number; k: What; p: PropInst; cells: number[]; /** where one looks at it (m) */ at: V3; /** when it could last be seen */ last: number; /** it swings by itself, see swing.ts */ leaf?: Leaf }
/** and what it is doing. left: how many seconds until it has come to rest; wait: nobody has seen it yet, and it does not run down */
interface Going { o: Thing; left: number; T: number; wait: boolean; /** for how long there has been this, and for how long it has been looked at */ age: number; seen: number; dir: number; /** how far round it has been, and the last time one has heard it */ turn: number; beat: number; /** which way it rolls, and how far (m) */ way: [number, number]; /** somebody sits on it: how far it has turned to them, how low it is, and whether they are getting up */ sat?: { a: number; low: number; t: number } }
export interface Heard { k: 'chair' | 'shut' | 'hinge' | 'wow' | 'lie' | 'bounce' | 'roll' | 'step' | 'sit' | 'rise' | 'key'; x: number; y: number; z: number; /** how loud, and what sort of thing it is */ v: number; w: number }

const SPIN = 0.42, G9 = 9.81, SHUT = (34 * Math.PI) / 180, SINK = 0.034;
/** a lid: how steep it is at first, and how long it takes */
const STEEP = 0.38, LIE = [6.2, 8, 7] as const;
/** a ball: from how high, how much is left of it every time, and how long the first one takes */
const HIGH = 0.95, KEEP = 0.8, FIRST = 2 * Math.sqrt((2 * HIGH) / G9), BALL = FIRST / (1 - KEEP);

export class Left {
  /** for how many seconds they have seen each of these; row: how many of them one after the other; all: how many chairs at once */
  met = { chair: 0, door: 0, disc: 0, ball: 0, swing: 0, row: 0, all: 0, sat: 0 };
  heard: Heard[] = []; dial = 0.5; on: Going[] = []; /** where that is */ private of: GpuSheet | null = null; /** when it may happen again */ due = 0;
  /** how often it has happened */ n = 0; /** until when all the chairs are turning wherever one looks */ all = 0;
  private r: RNG; private V = new VisibleSet(); private lists = new WeakMap<GpuSheet, Thing[]>(); private scan = 0; private look = 0; private first = true; /** how many more there may be this time, how many there have been, and until when */ private more = 0; private row = 0; private until = 0; private steps: { l: Way; at: number; next: number } | null = null; /** a door that has just shut */ private shut: { x: number; y: number; z: number; t: number } | null = null; /** since when a chair that they have been looking at has not moved any more, and for how long they have been standing still */ private rested = -99; private calm = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private list(g: GpuSheet): Thing[] {
    let l = this.lists.get(g); if (l) return l; l = []; const s = g.b.sheet;
    g.b.propMeshes.forEach((m, i) => {
      const p = s.props[m.prop], q = p.p, k: What | null = q.qo ? null : p.type === 'swivel' ? 'chair' : p.type === 'door' ? 'door' : p.type === 'spinner' ? 'disc' : p.type === 'basketball' ? 'ball' : null; if (!k || Object.keys(q).some((n) => n[0] === 'q' && n !== 'qw' && n !== 'qn')) return;
      if (k === 'door' && (p.ident || q.ajar || q.glim || q.two || ((q.h as number) ?? 2.02) < 1.8 || ((q.hy as number) ?? 1) <= 0)) return; const c = m.cell; if (k === 'door' && Math.abs(p.y - s.floorH[c] / 100) > 0.05) return;
      l!.push({ i, k, p, cells: m.cells, at: [p.x, p.y + (k === 'chair' ? 0.6 : k === 'door' ? 1.2 : 0.1), p.z], last: -99 });
    });
    const w = this.G.swing.list(g); w.forEach((o, j) => { if (o.twin < 0 || o.twin > j) l!.push({ i: o.i, k: 'swing', p: s.props[g.b.propMeshes[o.i].prop], cells: o.cells, at: [o.x + (o.ux * o.w) / 2, o.y + 1.3, o.z + (o.uz * o.w) / 2], last: -99, leaf: o }); });
    this.lists.set(g, l); return l;
  }
  /** from where they stand to the nearest one of it: in a hall without an end there are many */
  private to(x: number, z: number): [number, number] { const P = this.G.P, t = this.G.cur.s!.tile; let dx = x - P.x, dz = z - P.z; if (t) { dx -= Math.round(dx / (t.w * CELL)) * t.w * CELL; dz -= Math.round(dz / (t.h * CELL)) * t.h * CELL; } return [dx, dz]; }
  /** could it be in the picture, or nearly? */
  private may(o: Thing, more = 0.14): boolean {
    const G = this.G, s = G.cur.s!, t = s.tile, vis = G.vis; let v = false;
    if (!t) v = o.cells.some((c) => vis.has(c)); else for (const c of o.cells) { for (let j = -t.z; j < s.h - t.z && !v; j += t.h) for (let i = -t.x; i < s.w - t.x && !v; i += t.w) { const x = (c % s.w) + Math.floor(i / t.w) * t.w, z = ((c / s.w) | 0) + Math.floor(j / t.h) * t.h; v = x >= 0 && z >= 0 && x < s.w && z < s.h && vis.has(z * s.w + x); } if (v) break; }
    if (!v) return false; if (t) return true; const [dx, dz] = this.to(o.at[0], o.at[2]), d = Math.hypot(dx, dz); return d < 1 || Math.abs(wrapPi(Math.atan2(dx, -dz) - G.P.yaw)) < Math.atan(G.tanV * G.aspect) + more + 0.5 / d;
  }
  /** are they looking at it, and is there nothing in between? */
  private bare(o: Thing): boolean { const G = this.G, P = G.P, [dx, dz] = this.to(o.at[0], o.at[2]), d = Math.hypot(dx, dz); return d < 26 && Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) < 0.62 && this.may(o, 0) && (!!G.cur.s!.tile || clear(G.cur, [P.camX, P.eye, P.camZ], [o.at[0] - (dx / d) * 0.3, o.at[1], o.at[2] - (dz / d) * 0.3])); }
  private say(k: Heard['k'], o: V3, v = 1, w = 0): void { const [dx, dz] = this.to(o[0], o[2]), P = this.G.P; if (this.heard.length < 12) this.heard.push({ k, x: P.x + dx, y: o[1], z: P.z + dz, v, w }); }

  /** nobody is moved while something would have to stop for it */
  inTheWay(): boolean { return this.on.some((e) => !e.wait && this.may(e.o)); }
  /** where there is no end to it, every copy of the block does the same. In a corridor that puts them back it is the same place, but seen from somewhere else: what was waiting to be seen may be in view now, so it has never moved */
  moved(_T: Iso, a: Place, b: Place): void { this.look = 0; if (a === b) { if (!a.s!.tile) { this.on = []; this.steps = null; this.shut = null; } return; } for (const o of a.g ? this.lists.get(a.g) ?? [] : []) o.last = -99; if (this.on.some((e) => e.seen > 0.3)) this.rest(); this.on = []; this.more = 0; this.all = 0; this.steps = null; this.shut = null; this.rested = -99; }
  /** nothing of that kind for so many seconds */
  hush(sec: number): void { this.due = Math.max(this.due, this.G.time + sec); }
  /** nobody has seen it, so it has never moved */
  private drop(ok: (e: Going) => boolean): void { this.on = this.on.filter((e) => { if (ok(e)) return true; if (e.o.leaf) this.G.swing.still(e.o.leaf); return false; }); }
  private rest(): void { this.due = this.G.time + lerp(230, 80, this.dial) * this.r.range(0.7, 1.35); }

  /** how it is standing there now */
  private pose(e: Going): Turn {
    const o = e.o, p = o.p, t = e.left, x = p.x, y = p.y, z = p.z;
    if (o.k === 'chair') return { pin: [x, y, z], axis: [0, 1, 0], hop: [0, e.sat ? -SINK * e.sat.low : 0, 0], a: [e.sat ? e.sat.a : e.dir * 0.5 * SPIN * t * t] };
    if (o.k === 'door') { const a = (p.yaw * Math.PI) / 180, w = (p.p.w as number) ?? 0.84, s = ((p.p.hx as number) ?? 0.82) < 0 ? -1 : 1, u = clamp(t / e.T, 0, 1); return { pin: [x + Math.cos(a) * s * (w / 2), y, z + Math.sin(a) * s * (w / 2)], axis: [0, 1, 0], hop: [0, 0, 0], a: [-s * SHUT * (0.6 * u + 0.4 * u * u)] }; }
    if (o.k === 'disc') { const R = DISC[(p.p.k as number) ?? 0], a = STEEP * Math.pow(clamp(t / e.T, 0, 1), 0.6); return { pin: [x, y, z], axis: [Math.cos(e.turn), 0, Math.sin(e.turn)], hop: [0, R * Math.sin(a), 0], a: [a] }; }
    const r = (p.p.r as number) ?? 0.12, l = 0.045 * t * t; return { pin: [x, y + r, z], axis: [-e.way[1], 0, e.way[0]], hop: [e.way[0] * l, bounce(t)[0], e.way[1] * l], a: [l / r] };
  }
  /** only where it is: through the eye in a door they look into another place, and there the same number is something else */
  moves(g: GpuSheet): Moves | undefined { if (this.of !== g || this.G.cur.g !== g || !this.on.length) return undefined; const m: Moves = new Map(); for (const e of this.on) if (!e.o.leaf) m.set(e.o.i, this.pose(e)); return m; }

  private go(o: Thing): Going {
    this.of = this.G.cur.g; const r = this.r, k = (o.p.p.k as number) ?? 0, T = o.k === 'chair' ? r.range(3.4, 5.4) : o.k === 'door' ? r.range(1.9, 2.6) : o.k === 'disc' ? LIE[k] : o.k === 'swing' ? 1 : BALL, e: Going = { o, left: T, T, wait: true, age: 0, seen: 0, dir: r.chance(0.5) ? 1 : -1, turn: r.range(0, 6), beat: 0, way: [0, 0] };
    if (o.k === 'ball') for (let i = 0; i < 8; i++) { const a = r.range(0, 6.28), w: [number, number] = [Math.cos(a), Math.sin(a)]; if ([0.3, 0.6, 0.95].every((d) => free(this.G.cur, o.p.x + w[0] * d, o.p.z + w[1] * d))) { e.way = w; break; } }
    if (o.leaf) this.G.swing.let(o.leaf); return e;
  }
  /** what they are going to be late for. The next one they look at is the one, or for a while every one of them */
  private stage(l: Thing[]): void {
    const G = this.G, t = G.time, P = G.P, many = t < this.all, ok = l.filter((o) => { if (this.on.some((e) => e.o === o)) return false; if (many && o.k !== 'chair') return false; const [dx, dz] = this.to(o.at[0], o.at[2]), d = Math.hypot(dx, dz); return d > (o.k === 'door' || o.k === 'swing' ? 3 : 1.5) && d < (many ? 40 : 24) && Math.abs(o.p.y - P.y) < 3.5 && t - o.last > (many ? 0.7 : LOUD.has(o.k) ? 12 : 1.6); });
    ok.sort((a, b) => Math.hypot(...this.to(a.at[0], a.at[2])) - Math.hypot(...this.to(b.at[0], b.at[2]))); let loud = this.on.some((e) => LOUD.has(e.o.k));
    for (const o of ok) { if (this.on.length >= (many ? 140 : 16)) break; if (LOUD.has(o.k)) { if (loud || Math.hypot(...this.to(o.at[0], o.at[2])) > 17) continue; loud = true; } this.on.push(this.go(o)); }
  }
  /** for the tests: this is what happens next, at once */
  now(k: What | 'all' | 'sat', only = true): Thing | null {
    const g = this.G.cur.g!, l = this.list(g); this.drop(() => false); if (k === 'all') { this.all = this.G.time + 26; this.stage(l); return l.find((o) => o.k === 'chair') ?? null; } if (k === 'sat') { const o = l.filter((q) => q.k === 'chair' && this.bare(q))[0]; if (o) { this.on = [this.go(o)]; Object.assign(this.on[0], { wait: false, left: 0, sat: { a: 0, low: 0, t: 0 } }); } return o ?? null; }
    const m = l.filter((q) => q.k === k); if (only) for (const o of m) o.last = -99; const o = m[0]; if (o) this.on = [this.go(o)]; return o ?? null;
  }

  update(dt: number): void {
    const G = this.G, g = G.cur.g, s = G.cur.s!, P = G.P, t = G.time; if (!g) return; const l = this.list(g); if (this.first) { this.first = false; this.due = t + lerp(120, 45, this.dial) * this.r.range(0.7, 1.3); }
    if ((this.look -= dt) <= 0) { this.look = 0.1; for (const o of l) if (this.may(o)) o.last = t; }
    this.walk(dt); if (this.shut) { const d = Math.hypot(this.shut.x - P.x, this.shut.z - P.z); if (t - this.shut.t > 40) this.shut = null; else if (d < 1.5 && t - this.shut.t > 2) { this.say('key', [this.shut.x, this.shut.y + 1, this.shut.z]); this.shut = null; } }
    // when something is due
    if (l.length && (this.scan -= dt) <= 0) {
      this.scan = 0.4; const wait = this.on.length > 0 && this.on.every((e) => e.wait), quiet = !G.lift.inside && !G.rotor.inside && !G.showsElsewhere() && !G.others.list.some((q) => q.veil > 0) && !G.cur.spec.start && P.size > 0.9;
      if (t < this.all) this.stage(l); else if (this.row && (t > this.until || this.more <= 0)) { this.drop((e) => !e.wait); if (!this.on.length) this.end(); }
      else if (quiet && (wait || this.row || (!this.on.length && t > this.due))) {
        if (!this.on.length && !this.row) { const hall = s.rooms.find((q) => q.id === s.room[G.cell])?.hall?.kind, desks = l.filter((o) => o.k === 'chair' && !this.may(o)).length; if ((hall === 'cubicles' || hall === 'desks') && desks > 9 && this.n > 1 && this.r.chance(0.6)) { this.all = t + 26; this.row = 1; this.more = 1; this.until = t + 30; G.wait(20); } else this.more = this.n > 2 && this.r.chance(0.4) ? this.r.irange(3, 5) : 1; }
        this.drop((e) => !e.wait || Math.hypot(...this.to(e.o.at[0], e.o.at[2])) < 30); this.stage(l);
      }
    }
    // and what there is
    let turning = 0; for (const e of this.on) {
      const o = e.o; e.age += dt; if (e.sat) { this.sits(e, dt); continue; }
      if (e.wait) { if (this.may(o)) { e.wait = false; if (!this.row) { this.row = 1; this.until = t + 45; } G.wait(8); if (o.k === 'ball') e.left = BALL - (e.turn % FIRST); if (o.leaf) G.swing.release(o.leaf); } else if (LOUD.has(o.k) && e.age > 34) { e.wait = false; if (o.k === 'ball') e.left = BALL - (e.turn % FIRST); if (o.leaf) G.swing.release(o.leaf); } }
      if (o.leaf) e.left = G.swing.going(o.leaf) ? 1 : 0; else if (!e.wait) e.left -= dt; const [dx, dz] = this.to(o.at[0], o.at[2]), far = Math.hypot(dx, dz);
      if (o.k === 'disc') { const R = DISC[(o.p.p.k as number) ?? 0], u = clamp(e.left / e.T, 0.012, 1), w = Math.min(95, Math.sqrt((4 * G9) / (R * Math.sin(STEEP))) * Math.pow(u, -0.3)); e.turn += w * dt; e.beat += w * dt; if (e.beat > 6.2832) { e.beat %= 6.2832; this.say('wow', o.at, Math.pow(u, 0.45), (o.p.p.k as number) ?? 0); } }
      if (o.k === 'ball') { if (e.wait) { e.turn += dt; if (Math.floor(e.turn / FIRST) !== e.beat) { e.beat = Math.floor(e.turn / FIRST); this.say('bounce', o.at, 1); } e.left = BALL - (e.turn % FIRST); } else { const [, n, v] = bounce(e.left); if (n !== e.beat) { if (n >= 0 && v > 0.12) this.say('bounce', o.at, v); e.beat = n; } } }
      if (e.wait) continue; if (this.bare(o)) { e.seen += dt; this.met[o.k] += dt; if (o.k === 'chair') turning++; if (e.seen > 0.35 && e.seen - dt <= 0.35) { this.n++; this.more--; this.met.row = Math.max(this.met.row, this.row++); if (!(t < this.all) && far < 16) this.leave(o); if (o.k === 'chair') this.say('chair', o.at, 1); if (o.k === 'door') this.say('hinge', o.at, 1); } }
      if (e.left <= 0) { if (o.k === 'door') { this.say('shut', o.at, 1); this.shut = { x: o.p.x, y: o.p.y, z: o.p.z, t }; } if (o.k === 'disc') this.say('lie', o.at, 1, (o.p.p.k as number) ?? 0); o.last = t; if (o.k === 'chair' && e.seen > 1.2) this.rested = t; }
    }
    if (turning > 4) this.met.all = Math.max(this.met.all, turning); this.on = this.on.filter((e) => e.wait || e.left > 0 || e.sat); if (!this.on.length && this.row && this.more <= 0 && t > this.all) this.end(); this.stays(l, dt);
  }
  private end(): void { this.row = 0; this.more = 0; this.drop(() => false); this.rest(); this.G.swing.hush(20); }

  /** somebody goes away from there, to where they can only be heard */
  private leave(o: Thing): void {
    const G = this.G, p = G.cur, s = p.s!, P = G.P; if (this.steps || s.tile || !p.g!.b.way) return; const V = this.V.compute360(s, P.x, P.z, 48, 720), f = spread(p, o.p.x, o.p.z, 11), at = (k: number): number => ((((k / f.w) | 0) / 6) | 0) * s.w + (((k % f.w) / 6) | 0), d0 = Math.hypot(o.p.x - P.x, o.p.z - P.z);
    const ends = f.list.filter((k) => f.far[k] / 50 > 4 && !V.has(at(k)) && Math.hypot(((k % f.w) + 0.5) * GRAIN - P.x, (((k / f.w) | 0) + 0.5) * GRAIN - P.z) > Math.max(5, d0 - 1)); if (!ends.length) return; const l = route(p, f, this.r.pick(ends)), L = long(l); let a = 0; while (a < L) { const [x, z] = along(l, a), c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); if (!V.has(c)) break; a += 0.3; } if (L - a > 1.5) this.steps = { l, at: a, next: G.time + 0.5 };
  }
  private walk(_dt: number): void { const q = this.steps, G = this.G; if (!q || G.time < q.next) return; const [x, z] = along(q.l, q.at), s = G.cur.s!, c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL), L = long(q.l); this.say('step', [x, floorAt(s, c, x, z) / 100, z], clamp((L - q.at) / 3, 0.25, 1)); q.at += 0.74; q.next = G.time + 0.54; if (q.at > L) this.steps = null; }

  /** They have seen it come to rest, and they are still looking. So somebody comes back */
  private stays(l: Thing[], dt: number): void {
    const G = this.G, P = G.P; if (G.time - this.rested > 25) return; this.calm = P.speed > 0.25 || this.on.length ? 0 : this.calm + dt; if (this.calm < 2.6 || this.met.chair < 4 || G.showsElsewhere()) return;
    const o = l.filter((q) => { const d = Math.hypot(...this.to(q.at[0], q.at[2])); return q.k === 'chair' && d > 2.1 && d < 8 && this.bare(q); }).sort((a, b) => this.off(a) - this.off(b))[0]; if (!o || this.off(o) > 0.3) return; this.rested = -99; if (!this.r.chance(this.met.sat ? 0.25 : 0.75)) return;
    this.on.push({ ...this.go(o), wait: false, left: 0, sat: { a: 0, low: 0, t: 0 } }); G.wait(14); this.say('chair', o.at, 0.8);
  }
  private off(o: Thing): number { const [dx, dz] = this.to(o.at[0], o.at[2]); return Math.abs(wrapPi(Math.atan2(dx, -dz) - this.G.P.yaw)); }
  /** it turns to them, goes down a little, and from then on it stays turned to them. Whoever comes too close is left alone with the chair */
  private sits(e: Going, dt: number): void {
    const q = e.sat!, o = e.o, [dx, dz] = this.to(o.at[0], o.at[2]), d = Math.hypot(dx, dz), was = q.t; q.t += dt; const want = wrapPi(-(Math.atan2(-dx, dz) - (o.p.yaw * Math.PI) / 180)), off = wrapPi(want - q.a), k = q.t < 0.4 ? q.t / 0.4 : 1;
    if (d < 1.75 || (q.t > 1 && !this.may(o))) { if (d < 1.75) { this.say('rise', o.at, 1); e.dir = q.a < 0 ? -1 : 1; e.left = e.T = Math.sqrt((2 * Math.abs(q.a)) / SPIN) + 1e-3; } delete e.sat; if (d >= 1.75) e.left = 0; return; }
    q.a = wrapPi(q.a + clamp(off * 1.6, -1.15, 1.15) * k * dt); if (this.bare(o)) this.met.sat += dt; if (Math.abs(off) < 0.12 && q.low === 0 && q.t > 0.8) { q.low = 1e-3; this.say('sit', o.at, 1); } if (q.low > 0) q.low = Math.min(1, q.low + dt / 0.55 * (1.15 - q.low)); if (Math.floor(q.t / 3.1) !== Math.floor(was / 3.1) && Math.abs(off) > 0.05) this.say('chair', o.at, 0.5);
  }
}
/** how high up a ball is that will lie still in t seconds, which bounce that is, counted from the first, and how hard it was (0..1) */
export function bounce(t: number): [number, number, number] {
  if (t <= 0) return [0, -1, 0]; const n = Math.max(0, Math.floor(Math.log((t * (1 - KEEP)) / FIRST) / Math.log(KEEP) + 1e-9)); if (n > 22) return [0, -1, 0];
  const d = FIRST * KEEP ** n, s = d / (1 - KEEP), q = clamp(s - t, 0, d); return [0.5 * G9 * q * (d - q), n, KEEP ** n];
}
