/**
 * IT HAS BEEN LEFT RUNNING. Stairs that go by themselves (gen/props_ride.ts, world/ride.ts), and what one meets on them.
 *
 * There is one machine for all of them. It stands still until somebody comes near one, and stops again when nobody has for a while. Now and then somebody else does, and there is nobody.
 *
 * On those that go down very far one is carried for a long time, past pictures that have a lamp behind them. Somebody comes up on the other side, out of the haze, and does not move. They turn their head when they are close.
 * Who looks round after them sees that there is nobody. And it can happen that the machine stops, thinks about it, and goes the other way.
 *
 * The pictures have been taken on the way here. There are ten of them, one step apart, and they are the same ten all the way along: whoever walks past them sees themselves walk. In the last one they have noticed the camera.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { piece } from '../gen/props_ride.ts';
import type { Body, FrameOpts, GpuSheet, Moves } from '../render/renderer.ts';
import { ARC, COMB, COS, LONG, PACE, PITCH, straightFor, upTo, way } from '../world/ride.ts';
import { CELL, Sheet, floorAt, isOpen } from '../world/sheet.ts';
import type { Game } from './game.ts';
import { strike } from './sensor.ts';
import * as Feet from './walk.ts';
import type { Place } from './world.ts';

/** all of one of them, however many pieces it is made of. x, y, z: where its lower bend begins, in the middle. ux, uz: the way up. L: the straight part, top: the whole way */
export interface Line { x: number; y: number; z: number; ux: number; uz: number; L: number; top: number; off: number; half: number; lanes: { u: number; way: number }[]; deep: boolean; /** it leads to where nothing is */ nowhere: boolean }
/** whoever stands on a step: S is where its edge is. on: how far they have gone on where it ended */
interface Rider { l: Line; lane: number; S: number; k: 'man' | 'thing' | 'up'; t: number; veil: number; turn: number; on: number; phase: number; step: number; seen: number; out: number; near: number }
/** the nearest point of the nearest one: v how fast it goes (1: as fast as they get), next: how long until the next step goes under (s), end: where that is, and how far off */
interface Near { x: number; y: number; z: number; d: number; v: number; deep: boolean; next: number; end: [number, number, number, number] }
interface Film { p: Place; cam: { x: number; y: number; z: number; yaw: number; pitch: number }; i: number; opts: NonNullable<FrameOpts['reel']>; shots: Body[] }

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const FAR = 66, SHOTS = 10, STRIDE = 0.42;

export class Ride {
  dial = 0.5; heard: { k: 'start' | 'stop' | 'jolt' | 'step' | 'breath'; x: number; y: number; z: number; v: number }[] = [];
  met = { /** how long they have been carried, how long on a long one, and against it */ ride: 0, long: 0, wrong: 0, /** it has started, and nobody was there */ alone: 0, /** who came the other way, and whether they looked round after them */ who: 0, back: 0, thing: 0, /** it has changed its mind */ turned: 0, /** somebody has been taken up to where there is nothing */ up: 0, /** how many of the pictures they have been past */ film: 0, /** they have got off at the far end */ end: 0, /** whoever was talking has stopped, because there they are */ hush: 0 };
  /** how far the steps have got, how fast they are (m/s, below 0: the wrong way round), how much longer they are to go */ phase = 0; speed = 0; private hold = 0; private dir = 1; private seq: { t: number; /** when it stops, when it goes back, when that stops, when it goes on */ at: [number, number, number]; k: number } | null = null; private tried = new Set<number>();
  private all = new WeakMap<Sheet, Line[]>(); private r: RNG; private who: Rider | null = null; private on = 0; private due = 9; private place = 0; private next = 30; private lost: { x: number; z: number; t: number } | null = null; private last = -1; /** how many steps have gone by in all, and how much that is off where they are, see loose() */ private gone = 0; private off = 0;
  /** for how much longer somebody talks over the loudspeakers (s), and from where that comes */ voice = 0; horn: [number, number, number] = [0, 0, 0]; private nextVoice = 40; private booth: Place | null = null; private self = false;
  /** for how long they have been walking against it (s), when it lets them go, and from when on it may do it again */ private against = 0; private until = 16; private calm = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.due = this.r.range(6, 12); this.next = this.r.range(18, 50); }

  lines(s: Sheet): Line[] {
    let l = this.all.get(s); if (l) return l; l = [];
    for (const p of s.props) { if (p.type !== 'stairway' || p.p.ten || p.p.head) continue; const o = piece(p.p), a = (p.yaw * Math.PI) / 180, ux = -Math.sin(a), uz = Math.cos(a), n = Number(p.p.n ?? 1), w = Number(p.p.w ?? 0.8), B = Number(p.p.B ?? n * (w + 0.34) + 0.34), go = String(p.p.go ?? 'u-d'.slice(0, n)), gap = (B - n * w) / (n + 1); let H = Number(p.p.h ?? 3);
      if (p.p.foot) { const h = s.props.find((q) => q.type === 'stairway' && !!q.p.head && q.yaw === p.yaw && Math.abs((q.x - p.x) * uz - (q.z - p.z) * ux) < 0.1); if (!h) continue; H = h.y + piece(h.p).y + way(2 * ARC + LONG, LONG)[1] - p.y - o.y; }
      const L = straightFor(H), t = s.tile; for (const j of t ? [-1, 0, 1] : [0]) for (const i of t ? [-1, 0, 1] : [0]) l.push({ x: p.x + ux * o.z + i * (t?.w ?? 0) * CELL, y: p.y + o.y, z: p.z + uz * o.z + j * (t?.h ?? 0) * CELL, ux, uz, L, top: 2 * ARC + L, off: o.off, half: B / 2, lanes: [...go].map((c, k) => ({ u: -B / 2 + gap * (k + 1) + w * (k + 0.5), way: c === 'u' ? 1 : c === 'd' ? -1 : 0 })), deep: !!p.p.foot, nowhere: !!p.p.nw }); }
    this.all.set(s, l); return l;
  }
  /** where the edge of the step is that covers this part of the way */
  private edge(l: Line, S: number, w: number): number { const q = w > 0 ? this.phase : w < 0 ? mod(1 - this.phase, 1) : 0; return l.off + (Math.floor((S - l.off) / PITCH - q + 1e-6) + q) * PITCH; }
  /** the middle of that step, and how high it is */
  private spot(l: Line, u: number, S: number, on = 0): [number, number, number] { const h = way(S, l.L)[1], a = way(S + PITCH * 0.5, l.L)[0] + on; return [l.x + l.ux * a + l.uz * u, l.y + h, l.z + l.uz * a - l.ux * u]; }
  /** how far along that is, and how far to the side */
  private along(l: Line, x: number, z: number): [number, number] { const dx = x - l.x, dz = z - l.z; return [dx * l.ux + dz * l.uz, dx * l.uz - dz * l.ux]; }
  /** the nearest point of the nearest one, for whoever wants to hear it */
  hum(): Near | null {
    const G = this.G, s = G.cur.s, P = G.P, w = this.speed; if (!s) return null; let b: Near | null = null, at: Line | null = null, side = 0, low = false;
    for (const l of this.lines(s)) { const [a, u] = this.along(l, P.x, P.z), S = clamp(upTo(a, l.L), -COMB, l.top + COMB), [x, y, z] = this.spot(l, clamp(u, -l.half, l.half), S), d = Math.hypot(x - P.x, y + 0.4 - P.y, z - P.z); if (!b || d < b.d) { b = { x, y: y + 0.3, z, d, v: Math.abs(w) / PACE, deep: l.deep, next: w > 0 ? ((1 - this.phase) * PITCH) / w : w < 0 ? (this.phase * PITCH) / -w : 1e9, end: [0, 0, 0, 99] }; at = l; side = clamp(u, -l.half, l.half); low = S < l.top / 2; } }
    if (b && at) { const [x, y, z] = this.spot(at, side, (low ? -COMB : at.top + COMB) - PITCH * 0.5); b.end = [x, y, z, Math.hypot(x - P.x, y - P.y, z - P.z)]; } return b;
  }
  /** One of the steps has come loose. It comes past on the other side every now and then, and one can hear that */
  loose(): { x: number; y: number; z: number; d: number } | null {
    const G = this.G, P = G.P, l = this.lines(G.cur.s!).find((q) => q.deep); if (!l || !this.speed) return null; const own = P.lane?.lane?.way, i = l.lanes.findIndex((q) => q.way && q.way !== own); if (i < 0) return null;
    const S0 = upTo(this.along(l, P.x, P.z)[0], l.L), n = 96, S = S0 + (mod(this.gone * l.lanes[i].way + this.off - (S0 - l.off) / PITCH + n / 2, n) - n / 2) * PITCH; if (S < 0 || S > l.top) return null; const [x, y, z] = this.spot(l, l.lanes[i].u, S); return { x, y, z, d: Math.hypot(x - P.x, y - P.y, z - P.z) };
  }
  /** are they about to step on one, or on it already? */
  private close(ls: Line[]): Line | null {
    const P = this.G.P; for (const l of ls) { const [a, u] = this.along(l, P.x, P.z), q = l.deep ? 1.9 : 1.2, X = way(l.top, l.L), low = a < 0, over = low ? -a : a - X[0]; if (Math.abs(u) > l.half + 0.35) continue; if (a > 0 && a < X[0] ? P.lane : over < COMB + 1 + q && over > -0.5 && Math.abs(P.y - (l.y + (low ? 0 : X[1]))) < 0.7) return l; } return null;
  }
  private say(k: 'start' | 'stop' | 'jolt', v = 1): void { const h = this.hum(); if (h && h.d < 60) this.heard.push({ k, x: h.x, y: h.y, z: h.z, v }); }

  /** before they move: what is under their feet has moved already */
  run(dt: number): void {
    const G = this.G, P = G.P, s = G.cur.s; if (!s) return; const ls = this.lines(s), l = ls.length ? this.close(ls) : null; if (l) { this.hold = Math.max(this.hold, l.deep ? 40 : 13); this.self = false; } else this.hold = Math.max(0, this.hold - dt);
    let want = this.hold > 0 ? PACE * this.dir : 0, a = want ? 0.55 : 0.8; const q = this.seq; if (q) { q.t += dt; const k = q.t < q.at[0] ? 0 : q.t < q.at[1] ? 1 : q.t < q.at[2] ? 2 : 3; if (k !== q.k) { q.k = k; if (k === 3) this.seq = null; } this.dir = k === 1 ? -1 : 1; want = k === 1 ? -PACE : k === 3 ? PACE : 0; a = k === 0 ? 4.5 : k === 2 ? 1.4 : 0.5; }
    // they walk against it, on one of the long ones: after a moment it is exactly as fast as they are. Whoever runs does get on
    const g = Math.hypot(P.goX, P.goZ), own = s.tags.run && !this.seq && this.hold > 0 && P.lane?.lane?.way && g > 0.05 ? -(P.vx * P.goX + P.vz * P.goZ) / g : 0, up = own > 0.9 && G.time > this.calm; this.against = up ? this.against + dt : Math.max(0, this.against - dt * 4);
    if (up && this.against > lerp(3.4, 1.4, this.dial)) { want = Math.min(2.2, (own * Math.abs(this.speed)) / g) * this.dir; a = 0.5; if (this.against > this.until) { this.calm = G.time + this.r.range(50, 100); this.until = this.r.range(13, 22); this.against = 0; } } if (own > 0.9 && Math.abs(own - g) < 0.16) this.met.wrong += dt;
    const was = this.speed; this.speed += clamp(want - was, -a * dt, a * dt); if (Math.abs(this.speed) < 1e-4) this.speed = 0; if (!was && this.speed) this.say('start'); if (was && !this.speed) { this.say(q && q.k === 0 ? 'jolt' : 'stop'); if (q && q.k === 0) { const h = this.hum(); if (h) this.heard.push({ k: 'breath', x: h.x, y: h.y + 2.2, z: h.z, v: 1 }); } }
    this.gone += (this.speed * dt) / PITCH; this.phase = mod(this.phase + (this.speed * dt) / PITCH, 1); P.step = G.R.step = this.phase; P.pace = this.speed;
  }

  update(dt: number): void {
    const G = this.G, P = G.P, s = G.cur.s!, ls = this.lines(s), go = Math.abs(this.speed) > 0.3; if (G.cur.id !== this.place) { this.place = G.cur.id; this.on = 0; this.due = this.r.range(7, 15); this.voice = 0; this.nextVoice = this.r.range(34, 60); this.film = null; this.cut = null; if (s.tags.run) this.cut = this.scout(G.cur); }
    this.show(dt); if (!ls.length) { this.who = null; return; }
    const o = P.lane?.lane; if (o && go) { this.on += dt; if (o.way) this.met.ride += dt; if (s.tags.run) this.met.long = Math.max(this.met.long, this.on); } else if (!o) this.on = Math.max(0, this.on - dt * 3);
    const deep = ls.find((l) => l.deep); if (deep) { const [a] = this.along(deep, P.x, P.z); if (this.on > 20 && !o && a < 0) this.met.end = 1; this.deep(dt, deep, a); this.talk(dt, deep, a); } else { this.others(dt, ls); if (this.self && go && ls.some((l) => this.sees(...this.spot(l, 0, l.top / 2)))) this.met.alone += dt; } this.move(dt);
  }

  /** the long ones: somebody comes the other way */
  private deep(dt: number, l: Line, a: number): void {
    const G = this.G, P = G.P, S = upTo(a, l.L), f = Math.sin(P.yaw) * l.ux - Math.cos(P.yaw) * l.uz, to = Math.sign(f) || 1; void dt;
    if (!this.who && !this.seq && this.on > this.due && Math.abs(this.speed) > 0.6 && Math.abs(f) > 0.75 && !G.others.list.some((q) => q.veil > 0) && !G.showsElsewhere()) {
      const from = S + to * FAR, i = l.lanes.findIndex((q) => q.way && q.way * this.dir === -to), own = P.lane?.lane?.way ?? 0; if (i >= 0 && l.lanes[i].way !== own && from > 1 && from < l.top - 1) { const k = this.last < 0 ? this.r.chance(0.35) : this.last === 0; this.last = k ? 1 : 0; this.who = { l, lane: i, S: this.edge(l, from, l.lanes[i].way), k: k ? 'thing' : 'man', t: 0, veil: 0, turn: 0, on: 0, phase: 0, step: 0, seen: 0, out: 0, near: 99 }; this.due = this.on + this.r.range(70, 120) * lerp(1.4, 0.7, this.dial); G.wait(30); }
    }
    if (!this.seq && !this.who && !this.tried.has(G.cur.id) && P.lane?.lane?.way && this.on > 17 && S > 12 && S < l.top - 12) { this.tried.add(G.cur.id); if (this.r.chance((this.met.turned ? 0.25 : 0.55) * lerp(0.6, 1.3, this.dial))) { const t = this.r.range(2.6, 4.2); this.seq = { t: 0, at: [t, t + this.r.range(7, 12), 0], k: 0 }; this.seq.at[2] = this.seq.at[1] + this.r.range(1.6, 3); this.met.turned++; } }
  }
  /**
   * Somebody says something over the loudspeakers, as they do. One can't make it out, but one does not have to hold on to it, one is sure of that.
   * It comes from the booth at the lower end. It stops in the middle of a word when they are close enough to look in.
   */
  private talk(dt: number, l: Line, a: number): void {
    const G = this.G, P = G.P, s = G.cur.s!, b = s.props.find((p) => p.type === 'lookout'); if (!b) return; const d = Math.hypot(b.x - P.x, b.z - P.z), near = d < 4.6 && Math.abs(P.y - b.y) < 1 && this.sees(b.x, b.y, b.z), soon = !!P.lane && P.lane.lane!.way * this.dir < 0 && upTo(a, l.L) < 17;
    if (this.voice > 0) { this.voice -= dt; if (near) { this.voice = 0; this.met.hush++; this.booth = G.cur; } } else if (!near && !this.seq && this.booth !== G.cur && P.lane && (this.on > this.nextVoice || soon)) { this.voice = this.r.range(11, 17); this.nextVoice = this.on + this.r.range(60, 110); } if (soon && this.voice > 0) this.voice = Math.max(this.voice, 4); // nobody gets there while it is quiet
    // the loudspeakers hang above the middle, one every 14 m. One hears the next one, or the booth itself
    const S = clamp(upTo(a, l.L), 0, l.top), f = Math.sin(P.yaw) * l.ux - Math.cos(P.yaw) * l.uz, q = clamp(S + Math.sign(f) * 5, 0, l.top), [x, y, z] = this.spot(l, 0, q); this.horn = d < 13 ? [b.x, b.y + 1.5, b.z] : [x, y + 2.9, z];
  }
  /** and the ordinary ones: they start by themselves, and sometimes somebody is taken up */
  private others(dt: number, ls: Line[]): void {
    const G = this.G, P = G.P; if (this.speed || this.hold > 0) { this.next = Math.max(this.next, 12); return; } if ((this.next -= dt) > 0) return; this.next = this.r.range(50, 130) * lerp(1.4, 0.6, this.dial);
    const l = ls.map((q) => ({ q, d: Math.hypot(...((): [number, number] => { const [a, u] = this.along(q, P.x, P.z); return [a - clamp(a, 0, way(q.top, q.L)[0]), Math.max(0, Math.abs(u) - q.half)]; })()) })).filter((e) => e.d > 5 && e.d < 34).sort((a, b) => a.d - b.d)[0]?.q; if (!l) return;
    this.hold = l.top / PACE + 3; this.self = true; const i = l.lanes.findIndex((q) => q.way > 0); if (l.nowhere && i >= 0 && !this.who && !this.sees(...this.spot(l, l.lanes[i].u, 0)) && !G.others.list.some((q) => q.veil > 0) && !G.showsElsewhere()) { this.who = { l, lane: i, S: this.edge(l, 0.2, 1), k: 'up', t: 0, veil: 1, turn: 0, on: 0, phase: 0, step: 0, seen: 0, out: 0, near: 99 }; G.wait(25); }
  }
  /** is any of somebody who stands there to be seen? */
  private sees(x: number, y: number, z: number): boolean { const G = this.G, P = G.P, s = G.cur.s!, dx = x - P.x, dz = z - P.z, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); void y; if (dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw) < Math.hypot(dx, dz) * 0.42) return Math.hypot(dx, dz) < 0.7; return isOpen(s, X, Z) && G.vis.has(Z * s.w + X); }

  /** and nothing of the building in between: one may look up at them from a court that lies lower */
  private bare(x: number, y: number, z: number): boolean {
    const P = this.G.P, s = this.G.cur.s!, n = Math.ceil(Math.hypot(x - P.x, z - P.z) / 0.3); for (let i = 1; i < n; i++) { const k = i / n, X = Math.floor((P.x + (x - P.x) * k) / CELL), Z = Math.floor((P.z + (z - P.z) * k) / CELL), h = (P.eye + (y + 1.4 - P.eye) * k) * 100, c = Z * s.w + X; if (!isOpen(s, X, Z) || h < s.floorH[c] || h > s.ceilH[c]) return false; } return true;
  }
  private move(dt: number): void {
    const G = this.G, P = G.P, o = this.who; if (this.lost && G.time - this.lost.t > 5) this.lost = null; if (this.lost && this.sees(this.lost.x, 0, this.lost.z)) { this.met.back++; this.lost = null; } if (!o) return; const l = o.l, v = l.lanes[o.lane]; o.t += dt; o.veil = Math.min(1, o.veil + dt / 4);
    if (o.k !== 'up' || o.S < l.top + COMB) o.S += this.speed * v.way * dt; else if (o.on < 0.95) { o.on = Math.min(0.95, o.on + dt * 0.8); const f = Math.floor(o.phase / Math.PI); o.phase += dt * 0.8 * 4.15; o.step = damp(o.step, 0.3, 6, dt); if (Math.floor(o.phase / Math.PI) !== f) { const [x, y, z] = this.spot(l, v.u, o.S, o.on); this.heard.push({ k: 'step', x, y, z, v: 0.7 }); } } else o.step = damp(o.step, 0, 5, dt);
    const [x, y, z] = this.spot(l, v.u, o.S, o.on), d = Math.hypot(x - P.x, z - P.z), see = this.sees(x, y, z), was = o.near; o.near = Math.min(o.near, d); if (see) o.out = 0; else o.out += dt; if (see && (o.k !== 'up' || this.bare(x, y, z))) { o.seen += dt; if (o.k === 'thing' ? d < 7 : o.k === 'man' ? d < 6 : o.seen > 1.5) this.met[o.k === 'thing' ? 'thing' : o.k === 'man' ? 'who' : 'up'] += dt; }
    if (o.k === 'man') { const yaw = this.facing(o), h = wrapPi(Math.atan2(P.x - x, -(P.z - z)) - yaw); o.turn = damp(o.turn, d < 3.6 && see ? clamp(h, -1.25, 1.25) : 0, d < 3.6 ? 3.5 : 1.2, dt); }
    const past = d > was + 0.6; if (o.k === 'up' ? (o.seen > 1.5 && o.out > 1.3) || d < 3 || o.t > 90 : (past && o.out > 0.12) || d > FAR + 8 || o.S < -COMB - PITCH || o.S > l.top + COMB + PITCH) { if (o.k === 'man' && past && o.seen > 2 && d < 12) this.lost = { x, z, t: G.time }; this.who = null; }
  }
  /** they look where they go */
  private facing(o: Rider): number { const v = o.l.lanes[o.lane].way * (o.l.deep ? this.dir : 1); return Math.atan2(o.l.ux * v, -o.l.uz * v); }
  shown(): Body[] {
    const o = this.who; if (!o || o.k === 'thing') return []; const [x, y, z] = this.spot(o.l, o.l.lanes[o.lane].u, o.S, o.on); return [{ x, y, z, yaw: this.facing(o), size: 1, phase: o.phase, step: o.step, nod: o.k === 'up' && o.on > 0.9 ? -0.35 : 0, turn: o.turn, veil: o.veil, light: this.G.others.light(x, z), on: 1 }];
  }
  /** what stands on a step, and what is waiting for that and is not to be seen */
  private carried = new WeakMap<GpuSheet, number>();
  moves(g: GpuSheet): Moves | undefined {
    const s = g.b.sheet; if (!s.tags.run) return undefined; let i = this.carried.get(g); if (i === undefined) this.carried.set(g, (i = g.b.propMeshes.findIndex((m) => s.props[m.prop].type === 'cargo'))); if (i < 0) return undefined; const m: Moves = new Map([[i, null]]), o = this.who; if (o?.k !== 'thing' || this.G.cur.g !== g) return m;
    const p = s.props[g.b.propMeshes[i].prop], [x, y, z] = this.spot(o.l, o.l.lanes[o.lane].u, o.S); return m.set(i, { pin: [p.x, p.y, p.z], axis: [0, 1, 0], hop: [x - p.x, y - p.y, z - p.z], a: [(p.yaw * Math.PI) / 180 - this.facing(o)], all: true });
  }
  /** nobody is there in any other place */
  inTheWay(b: Place): boolean { const G = this.G, o = this.who; if (b === G.cur) return false; if (G.R.backlit > 0 && G.cur.s!.tags.run && this.hung(G.cur.s!).some((c) => G.vis.has(c))) return true; return !!o && this.sees(...this.spot(o.l, o.l.lanes[o.lane].u, o.S, o.on)); }
  /** the cells with a picture on the wall. What is on it is on none anywhere else */
  private walls = new WeakMap<Sheet, number[]>();
  private hung(s: Sheet): number[] { let l = this.walls.get(s); if (!l) this.walls.set(s, (l = s.props.filter((p) => p.type === 'filmframe').map((p) => Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL + 0.2 * Math.sin((p.yaw * Math.PI) / 180))))); return l; }
  moved(T: Iso, a: Place, b: Place): void {
    if (a !== b || a.s!.tile) { this.who = null; this.lost = null; return; } const o = this.who, l = o?.l ?? this.lines(a.s!)[0]; if (!l) return; const d = (T.tx * CELL * l.ux + T.tz * CELL * l.uz) / COS; if (o) o.S += d; this.off += d / PITCH; if (this.lost) { this.lost.x += T.tx * CELL; this.lost.z += T.tz * CELL; }
  }

  // --- the pictures
  private film: Film | null = null; private cut: Generator<undefined, Film | null> | null = null; private lit = 0;
  /** from where one can see somebody come along here. A little of it in every frame */
  private *scout(p: Place): Generator<undefined, Film | null> {
    const G = this.G, s = p.s!, X = (Number(s.tags.loopX) + 0.5) * CELL, Z = (Number(s.tags.gate) - 0.5) * CELL, f = Feet.spread(p, X, Z, 24, (c) => s.room[c] !== s.tags.loopRoom); yield; let k = Feet.near(f, G.P.x, G.P.z, 1); if (k < 0 || f.far[k] < 5 * 50) k = f.list.reduce((a, b) => (f.far[b] > f.far[a] ? b : a), f.list[0] ?? -1); if (k < 0) return null;
    const w = Feet.route(p, f, k).reverse(), L = Feet.long(w), n = (SHOTS - 1) * STRIDE; if (L < n + 0.6) return null; let best: { q: number; cam: NonNullable<ReturnType<Game['watch']['aim']>>; at: number } | null = null; const pts = (at: number): [number, number][] => Array.from({ length: SHOTS }, (_, i) => Feet.along(w, at + i * STRIDE));
    for (let at = L - n - 0.2, m = 0; at > 0.2 && m < 16; at -= 1.1, m++) { const l = pts(at), e = l[SHOTS - 1], cam = G.watch.aim(p, e[0], e[1], [l[7], l[5], l[3], l[1], l[0]], 0.5); yield; if (!cam) continue; const c = cam.pose, see = l.filter((q) => Math.abs(wrapPi(Math.atan2(q[0] - c.x, -(q[1] - c.z)) - c.yaw)) < Math.atan(cam.tan * 1.5) * 0.86 && cam.vis.has(Math.floor(q[1] / CELL) * s.w + Math.floor(q[0] / CELL)) && Feet.clear(p, [c.x, c.y, c.z], [q[0], c.y - 0.9, q[1]])).length, d = (q: [number, number]): number => Math.hypot(q[0] - c.x, q[1] - c.z), q = see + Math.min(3, d(l[0]) - d(e)) * 0.6 - Math.abs(d(e) - 3) * 0.9 + Math.min(1, G.others.light(e[0], e[1])[1] * 3) - l.reduce((a, q) => a + [[0.32, 0], [-0.32, 0], [0, 0.32], [0, -0.32]].filter(([x, z]) => !Feet.free(p, q[0] + x, q[1] + z)).length, 0) * 0.25; if (see > 8 && d(l[0]) > d(e) + 1.5 && (!best || q > best.q)) best = { q, cam, at }; }
    if (!best) return null; const c = best.cam, l = pts(best.at), shots = l.map((q, i): Body => {
      const e = Feet.along(w, best!.at + i * STRIDE + 0.35), a = Math.floor(q[1] / CELL) * s.w + Math.floor(q[0] / CELL), y = floorAt(s, a, q[0], q[1]) / 100, yaw = Math.atan2(e[0] - q[0], -(e[1] - q[1])), dx = c.pose.x - q[0], dz = c.pose.z - q[1], t = i < SHOTS - 2 ? 0 : i === SHOTS - 2 ? 0.55 : 1; // the last but one is where they begin to notice
      return { x: q[0], y, z: q[1], yaw: yaw + wrapPi(Math.atan2(dx, -dz) - yaw) * t * 0.55, size: 1, phase: 0.6 + i * STRIDE * 4.15, step: 0.42 * (1 - t), nod: t * Math.atan2(c.pose.y - y - 1.6, Math.max(0.8, Math.hypot(dx, dz))), turn: clamp(wrapPi(Math.atan2(dx, -dz) - yaw) * t * 0.45, -1.1, 1.1), veil: 1, light: G.others.light(q[0], q[1]), on: 1 };
    }); const F = +(s.tags.film ?? 0);
    return { p, cam: c.pose, i: 0, shots, opts: { i: 0, g: p.g!, free: p.free, pose: c.pose, vis: c.vis, lamp: G.lamps(F, F), fog: c.fog, soak: c.soak, gain: c.gain, tan: c.tan, folk: [] } };
  }
  private show(dt: number): void {
    const G = this.G; if (this.cut) { const r = this.cut.next(); if (r.done) { this.cut = null; this.film = r.value; this.lit = 0; } } const f = this.film, on = !!f && f.i >= SHOTS; this.lit = on ? this.lit + dt : 0; G.R.backlit = on ? strike(Math.min(1.2, this.lit * 0.8)) * (this.seq && this.seq.k === 0 ? 0 : 1) : 0;
    if (on && G.cur === f!.p && this.on > 0 && G.P.speed + Math.abs(this.speed) > 0.5) this.met.film += dt;
  }
  /** the next one that has to be taken */
  shot(): FrameOpts['reel'] { const f = this.film; if (!f || f.i >= SHOTS || !f.p.g) return null; const i = f.i++; return { ...f.opts, i, folk: [f.shots[i]] }; }
}
