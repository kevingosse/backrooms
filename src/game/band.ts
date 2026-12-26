/**
 * LOUDSPEAKER (gen/props_band.ts, world/band.ts). What one hears in there is played by somebody. They are in time with what comes out of it, and nobody has ever looked in.
 * Whoever does for long enough is seen: first by the one who has nothing to do, then by one after the other, and the last one to know is the one who waves. When nobody looks they are gone, and with them everything that has been played.
 * The next time they sit with their backs to it, and after that a machine does it. And whoever has been in there themselves (game/den.ts) finds somebody in the next one who does what they have done. All of that is one and the same thing everywhere, so that nothing gives away that somebody has been put somewhere else.
 */
import type { Iso } from '../core/iso.ts';
import { isoPX, isoPZ } from '../core/iso.ts';
import type { V3 } from '../core/math.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import type { Quat } from '../core/quat.ts';
import { STILL, qaxis, qmul, qturn } from '../core/quat.ts';
import { RNG } from '../core/rng.ts';
import type { Body, GpuSheet, Moves, Turn } from '../render/renderer.ts';
import { ARMS, DEN, IDLE, LEAD, LESS, NECK, OUT, PODIUM, SEATS, UP, stands } from '../world/band.ts';
import { CELL } from '../world/sheet.ts';
import { framed, glimpse, sees } from './look.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** one of those boxes, and which mesh is what: what they sit on, how they have left it, the machine, those who sit, the one who waves, and everybody's arms and heads */
interface Box { x: number; y: number; z: number; a: number; C: number; S: number; seats: number; left: number; tape: number; band: number; lead: number; arm: number[]; head: number[] }
/** turned, and then put somewhere else */
interface Rigid { q: Quat; t: V3 }
export type Noise = 'fall' | 'run' | 'door' | 'wave' | 'chair' | 'cough' | 'step';

/** what they stand in, in there */ const SELF = [1.15, 0.86, 0.55];
const TAU = Math.PI * 2, smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const qapply = (q: Quat, v: V3): V3 => { const p = qmul(qmul(q, [0, v[0], v[1], v[2]]), [q[0], -q[1], -q[2], -q[3]]); return [p[1], p[2], p[3]]; };
const about = (p: V3, q: Quat): Rigid => { const o = qapply(q, p); return { q, t: [p[0] - o[0], p[1] - o[1], p[2] - o[2]] }; };
const then = (a: Rigid, b: Rigid): Rigid => { const o = qapply(b.q, a.t); return { q: qmul(b.q, a.q), t: [o[0] + b.t[0], o[1] + b.t[1], o[2] + b.t[2]] }; };
const turned = (m: Rigid, pin: V3): Turn => { const [axis, a] = qaxis(m.q), o = qapply(m.q, pin); return { pin, axis, hop: [o[0] + m.t[0] - pin[0], o[1] + m.t[1] - pin[1], o[2] + m.t[2] - pin[2]], a: [a], all: true }; };
/** when they see somebody, after the first of them has (s), in the order of SEATS. The last one of these plays on for a while, alone */
const WHEN = [3.9, 4.3, 4.9, 4.6, 5.5, 5.9, 3.3, 2.7, 2.1, 0, 1.3, 7.6], LAST = Math.max(...WHEN);
/** for how long nothing can be heard anywhere once they have gone, and from how far away one can look in (m, from the bars) */
const QUIET = 210, NEAR = 1.3, /** and when the one who waves turns round, after the last one has stopped (s) */ TURNS = 5.8;

export class Band {
  dial = 0.5; /** 0: they play. 1: they play, and look at the wall. 2: there is a machine. 3: there is somebody else in there, and it is whoever looks in, see game/den.ts */ act = 0; /** they have left, at this moment */ left = -1e9;
  /** what there is to be heard of it, besides what they play */ heard: { k: Noise; x: number; y: number; z: number; n: number; /** along the wall, to the side they run to */ dx: number; dz: number }[] = [];
  /** the box in here, the middle of what one can look in through, and how far away that is */ at: { x: number; y: number; z: number; d: number } | null = null;
  /** how much there is of every part of the music, see Synth.muzak: chords, the lowest one, the tune, and what keeps time */ voice = [1, 1, 1, 1];
  /** the bar that can be heard now: which one, since when, and how long it takes */ bar = { n: 0, at: -1e9, len: 3.71 }; private soon: { n: number; at: number; len: number }[] = []; private told = -1e9; private go = 1;
  /** for how long all of them have looked at whoever looks at them, for how long there was nobody, how long they have kept still, how long somebody has watched a machine, and themselves (s) */ met = { look: 0, empty: 0, still: 0, tape: 0, self: 0 };
  /** how far they have been looked at (s), whether that is so now, and since when it is not */ private t = 0; private on = false; private off = 9; private away = 9; private hold = 0; private stopped = false; private had = 0;
  private play = SEATS.map(() => 1); private yaw = SEATS.map(() => 0); private nod = SEATS.map(() => -0.16); private soft = 1; private round = 0; private low = 0; private place = -1; private seen = false;
  /** whoever is in there instead of them: where in what they have done they are (s), and where they look */ private self: Body | null = null; private when = 0; private done: unknown = null;
  private lists = new WeakMap<GpuSheet, Box[]>(); /** what belongs to a box that is not there */ private lost = new WeakMap<GpuSheet, number[]>(); private r: RNG; private quick: number[];
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.quick = SEATS.map(() => this.r.range(2.6, 5.5)); }

  private list(g: GpuSheet): Box[] {
    let l = this.lists.get(g); if (!l) {
      const s = g.b.sheet, o: Box[] = (l = []), lost: number[] = [], of = g.b.propMeshes.map((m) => s.props[m.prop]); of.forEach((p) => { if (p.type === 'loudbox') { const a = (p.yaw * Math.PI) / 180; o.push({ x: p.x, y: p.y, z: p.z, a, C: Math.cos(a), S: Math.sin(a), seats: -1, left: -1, tape: -1, band: -1, lead: -1, arm: [], head: [] }); } });
      of.forEach((p, i) => { if (!p.type.startsWith('band')) return; const q = o.find((e) => Math.abs(e.x - p.x) < 0.02 && Math.abs(e.z - p.z) < 0.02 && Math.abs(e.y - p.y) < 0.02); if (!q) { lost.push(i); return; } const k = Number(p.p.i ?? 0); if (p.type === 'bandseats') { if (p.p.v) q.left = i; else q.seats = i; } else if (p.type === 'bandtape') q.tape = i; else if (p.type === 'band') q.band = i; else if (!p.p.k) q.lead = i; else if (p.p.k === 1) q.arm[k] = i; else q.head[k] = i; });
      this.lists.set(g, l); this.lost.set(g, lost);
    } return l;
  }
  /** a point, or a direction, in there (world/band.ts), out here */
  private point(o: Box, x: number, y: number, z: number): V3 { const X = x * LESS, Z = z * LESS - OUT; return [o.x + X * o.C - Z * o.S, o.y + UP + y * LESS, o.z + X * o.S + Z * o.C]; }
  private way(o: Box, x: number, y: number, z: number): V3 { return [x * o.C - z * o.S, y, x * o.S + z * o.C]; }
  /** the same for somebody who sits there, as they see it */
  private of(o: Box, i: number, v: V3): V3 { const q = SEATS[i], a = (q.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return this.point(o, q.x + v[0] * c - v[2] * s, v[1], q.z + v[0] * s + v[2] * c); }
  private to(o: Box, i: number, v: V3): V3 { const a = (SEATS[i].yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return this.way(o, v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c); }

  /** what an arm does at this moment of the bar, 0 to 1, as a part of how far it goes. Outside of it: nothing */
  private stroke(i: number, u: number): number {
    u = ((u % 1) + 1) % 1; const k = SEATS[i].kind, tri = (q: number): number => { const e = ((q % 1) + 1) % 1; return e < 0.5 ? smooth(0, 0.5, e) * 2 - 1 : 1 - smooth(0.5, 1, e) * 2; }, beat = (u * 4) % 1;
    if (k === 'violin') return tri(u + i * 0.011); if (k === 'cello') return -tri(u + 0.02 + i * 0.01); if (k === 'bass') { const e = u < 0.75 ? u : u - 0.75; return Math.exp(-e * 9) * 1.4 - 0.2; } if (k === 'drum') return Math.sin(Math.PI * beat) * (Math.floor(u * 4) & 1 ? 1.5 : 0.8) - 0.35; if (k === 'lead') return Math.sin(Math.PI * beat) * (u < 0.25 ? 1.35 : 1) - 0.5; return Math.sin(TAU * (u + i * 0.13));
  }
  moves(g: GpuSheet): Moves | undefined {
    const l = this.list(g), lost = this.lost.get(g)!; if (!l.length && !lost.length) return; const G = this.G, m: Moves = new Map(lost.map((i) => [i, null])), here = this.there, back = this.act === 1, u = (G.time - this.bar.at) / this.bar.len, sway = this.go;
    for (const o of l) {
      const hide = (...a: number[]): void => { for (const i of a) if (i !== undefined && i >= 0) m.set(i, null); }; hide(here ? o.left : o.seats); if (this.act !== 2 || this.left >= 0) hide(o.tape); if (!here) { hide(o.band, o.lead, ...o.arm, ...o.head); continue; }
      const all: Rigid | null = back ? about(this.point(o, 0, 0, 3.3), qturn(STILL, 0, Math.PI, 0)) : null; if (all) for (const i of [o.seats, o.band]) if (i >= 0) m.set(i, turned(all, this.point(o, 0, 0, 3.3)));
      SEATS.forEach((q, i) => {
        const up = q.kind === 'lead' ? PODIUM : 0, n = NECK[stands(q.kind) ? 'stand' : 'sit'], N = this.of(o, i, [0, n[0] + up, n[1]]), A = ARMS[q.kind], own: Rigid | null = i === LEAD && this.round > 0 ? about(this.of(o, i, [0, 0, 0]), qturn(STILL, 0, this.round * Math.PI, 0)) : null, on = (r: Rigid): Rigid => { let e = r; if (own) e = then(e, own); if (all) e = then(e, all); return e; };
        // the head: up or down, then to the side, and a little to and fro with what they play
        const rx = this.to(o, i, [1, 0, 0]), f = this.to(o, i, [0, 0, -1]), p = this.nod[i], w = 0.055 * Math.sin(TAU * u + i * 1.7) * this.play[i] * this.soft * sway; let h = qturn(STILL, rx[0] * p, 0, rx[2] * p); h = qturn(h, f[0] * w, 0, f[2] * w); h = qturn(h, 0, -this.yaw[i], 0); if (o.head[i] !== undefined) m.set(o.head[i], turned(on(about(N, h)), N));
        if (A && o.arm[i] !== undefined) { const c = this.of(o, i, A.pin), d = this.to(o, i, A.axis), len = Math.hypot(...d), a = (A.far * this.stroke(i, u) * this.play[i] * sway * lerp(0.35, 1, this.soft) - (i === LEAD ? this.low * 0.75 : 0)) / len; m.set(o.arm[i], turned(on(about(c, qturn(STILL, d[0] * a, d[1] * a, d[2] * a))), c)); }
        if (i === LEAD && o.lead >= 0 && (own || all)) m.set(o.lead, turned(on({ q: STILL, t: [0, 0, 0] }), this.of(o, i, [0, 0, 0])));
      });
    } return m;
  }
  /** whether anybody is in there */
  get there(): boolean { return this.act < 2 && this.left < 0; }
  /** they have not seen all of it yet */
  get new(): boolean { return this.had < 2 || !this.met.tape; }
  /** whether there is anything to be heard, anywhere */
  get silent(): boolean { return this.left >= 0 || this.act === 3; }
  /** they have been in such a box while somebody looked in, and have not seen yet what that looked like */
  get owed(): boolean { const m = this.G.den.memo; return !!m && m !== this.done; }
  /** the sound says which bar it has begun, and when that will be heard */
  tick(n: number, at: number, len: number): void { this.soon.push({ n, at, len }); if (this.soon.length > 3) this.soon.shift(); this.told = at + len; }

  /** and that is somebody who is an eighth as large */
  folk(): Body[] { return this.act === 3 && this.self && this.box ? [this.self] : []; }
  /** they do what they have done in there, from when somebody has come close. After that they look back */
  private mirror(o: Box, dt: number, near: boolean, open: boolean): void {
    const m = this.G.den.memo, P = this.G.P, at = this.at!; if (!m) { this.act = Math.min(2, this.had); return; } const l = m.l, end = l[l.length - 1][0], from = Math.max(0, m.at - 3.2); if (!this.self) this.when = from; if (this.when > from || (open && at.d < 2.4)) this.when += dt;
    let i = 0; while (i < l.length - 2 && l[i + 1][0] < this.when) i++; const a = l[i], b = l[i + 1], e = clamp((this.when - a[0]) / Math.max(1e-3, b[0] - a[0]), 0, 1), p = this.point(o, clamp(lerp(a[1], b[1], e), -4.4, 4.4), 0, clamp(lerp(a[2], b[2], e), 0.3, DEN.d - 0.3)), q = this.self ?? { x: 0, y: 0, z: 0, yaw: 0, size: LESS, phase: 0, step: 0, nod: 0, turn: 0, veil: 1, light: SELF, on: 1 }, over = this.when > end, was = Math.floor(q.phase / Math.PI), k = 1 - Math.exp(-dt * 4);
    const yaw = a[3] + wrapPi(b[3] - a[3]) * e + o.a, mid = this.point(o, 0, DEN.h / 2, 0), dx = P.camX - (at.x - mid[0]) - p[0], dz = P.camZ - (at.z - mid[2]) - p[2], dy = P.eye - p[1] - 1.62 * LESS; Object.assign(q, { x: p[0], y: p[1], z: p[2], yaw, size: LESS * lerp(a[7], b[7], e), phase: Math.abs(b[5] - a[5]) < 3 ? lerp(a[5], b[5], e) : b[5], step: over ? 0 : lerp(a[6], b[6], e) });
    q.nod = over ? q.nod! + (clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.4, 0.95) - q.nod!) * k : lerp(a[4], b[4], e); q.turn = over ? q.turn! + (clamp(wrapPi(Math.atan2(dx, -dz) - yaw), -1.2, 1.2) - q.turn!) * k : 0; if (this.self && !over && Math.floor(q.phase / Math.PI) !== was && q.step > 0.05 && this.heard.length < 6) this.heard.push({ k: 'step', x: p[0], y: p[1], z: p[2], n: 0, dx: o.C, dz: o.S }); this.self = q;
    if (near) this.met.self += dt; if (this.met.self > 2.5 && this.when > m.at + 5 && this.off > 0.8) { this.done = m; this.self = null; this.act = Math.min(2, this.had); this.left = this.G.time; this.say('run', 7, 2, 4); this.say('door', 0, 4.6, 6); }
  }

  private say(k: Noise, n = 0, x = 0, z = 1): void { const o = this.box; if (o && this.heard.length < 8) { const p = this.point(o, x, 0.4, z); this.heard.push({ k, x: p[0], y: p[1], z: p[2], n, dx: o.C, dz: o.S }); } }
  /** the one that is in here */ box: Box | null = null;
  /** nobody has been looking for a moment */
  private flee(): void { this.left = this.G.time; this.had++; this.say('fall', 0, SEATS[IDLE].x, SEATS[IDLE].z); this.say('run', 34, 1, 4); this.say('door', 0, 4.6, 6); }

  update(dt: number): void {
    const G = this.G, P = G.P, g = G.cur.g, s = G.cur.s, l = g ? this.list(g) : []; if (G.time > this.told + 7 && G.time > this.bar.at + this.bar.len) { this.bar = { n: this.bar.n + 1, at: G.time, len: 3.71 }; this.soon.length = 0; } /* nobody listens */ while (this.soon.length && this.soon[0].at <= G.time) this.bar = this.soon.shift()!; this.go += ((G.time < this.bar.at + this.bar.len ? 1 : 0) - this.go) * Math.min(1, dt * 7);
    if (G.cur.id !== this.place) { this.place = G.cur.id; this.next(); }
    if (!l.length && this.left >= 0 && G.time - this.left > QUIET) this.next(); if (!l.length || !s) { this.at = G.den.machine; this.box = null; this.on = false; this.off = 9; this.away += dt; this.rest(dt, false); if (this.at) this.voice.fill(1); return; }
    const t = s.tile; let best = 1e9, B = l[0], X = 0, Z = 0; for (const o of l) { let dx = P.x - o.x, dz = P.z - o.z; if (t) { dx -= Math.round(dx / (t.w * CELL)) * t.w * CELL; dz -= Math.round(dz / (t.h * CELL)) * t.h * CELL; } const d = Math.hypot(dx, dz); if (d < best) { best = d; B = o; X = dx * o.C + dz * o.S; Z = -dx * o.S + dz * o.C; } }
    this.box = B; const mid = this.point(B, 0, DEN.h / 2, 0), front = -Z - OUT, side = Math.abs(X); /* in a place that goes on and on there is more than one of them, but it is always the same one that is close */ const sx = P.x - (B.x + X * B.C - Z * B.S), sz = P.z - (B.z + X * B.S + Z * B.C), cx = mid[0] + sx, cz = mid[2] + sz; this.at = { x: cx, y: mid[1], z: cz, d: Math.hypot(P.x - cx, P.z - cz) };
    const frame = ([[-1, 0], [1, 0], [1, 1], [-1, 1]] as const).map(([a, b]): V3 => { const q = this.point(B, (a * DEN.w) / 2, b * DEN.h, 0); return [q[0] + sx, q[1], q[2] + sz]; }), open = front > 0.02 && glimpse(G, frame) && sees(G, cx - this.way(B, 0, 0, 1)[0] * 0.2, cz - this.way(B, 0, 0, 1)[2] * 0.2, 0.2, 0.02, 0.62), whole = open && [-0.42, 0, 0.42].some((e) => { const q = this.way(B, e, 0, 0); return framed(G, cx + q[0], mid[1], cz + q[2], 1); });
    const near = whole && front < NEAR && side < 0.75 && P.eye - B.y > UP - 0.1 && P.eye - B.y < UP + 1.4; this.on = near; this.off = open ? 0 : this.off + dt; this.away = front < NEAR + 1.1 && side < 1.6 && front > -0.3 ? 0 : this.away + dt;
    const T0 = lerp(9, 4.5, this.dial);
    if (this.there && this.act === 0) {
      const b0 = this.t; if (near) this.t += dt; else if (this.t < T0) this.t = Math.max(0, this.t - dt * 0.3); const e = this.t - T0;
      if (e > 0 && !near && open) this.t += dt * 0.8; // once they know, they know
      if (b0 < T0 && this.t >= T0) this.say('chair', 0, SEATS[IDLE].x, SEATS[IDLE].z); if (e > LAST + 0.7 && b0 - T0 <= LAST + 0.7) this.say('wave', 1, 0, 1); if (e > LAST + TURNS + 2 && near) this.met.look += dt; if (e > LAST + TURNS + 6 && b0 - T0 <= LAST + TURNS + 6) this.say('cough', 0, SEATS[11].x, SEATS[11].z);
      if (e > 0 && this.off > 0.7 && this.away > 0) { if (e < 1.2) this.t = T0 - 1.6; else this.flee(); } else if (e > 1.2 && this.off > 0.9) this.flee();
      SEATS.forEach((_, i) => { if (i === LEAD) return; const on = e < WHEN[i] + 0.35 ? 1 : 0; this.play[i] += (on - this.play[i]) * Math.min(1, dt * (on ? 3 : 7)); });
      // the one who waves does not notice for two bars that nothing comes any more
      const f = e - LAST - 0.6; this.play[LEAD] += ((f < 3.8 ? 1 : 0) - this.play[LEAD]) * Math.min(1, dt * 6); this.low = smooth(3.9, 4.9, f); this.round = smooth(TURNS, TURNS + 2.1, f); this.soft = 1;
    } else if (this.there) {
      const far = this.at.d; this.t = 0; this.round = 0; this.low = 0; if (near) this.hold += dt; else this.hold = Math.max(0, this.hold - dt * 0.5); if (!this.stopped && this.hold > 2.6) { this.stopped = true; this.had = Math.max(this.had, 2); } if (this.stopped) { if (near) this.met.still += dt; if (this.away > 2.4) { this.stopped = false; this.hold = 0; } } const want = this.stopped ? 0 : lerp(0.1, 1, smooth(1.5, 7.5, far)); this.soft += (want - this.soft) * Math.min(1, dt * (want < this.soft ? 2.6 : 0.9)); SEATS.forEach((_, i) => { this.play[i] += ((this.stopped ? 0 : 1) - this.play[i]) * Math.min(1, dt * 5); });
    } else { if (near && this.act !== 3) { if (this.act === 2 && this.left < 0) this.met.tape += dt; else this.met.empty += dt; } if (this.act === 2) this.soft = 1; if (this.act === 3) this.mirror(B, dt, near, open); }
    if (near) this.seen = true; this.rest(dt, true);
  }
  /** how loud each of them is, and where they look */
  private rest(dt: number, here: boolean): void {
    const n = (v: number): number => { let a = 0, b = 0; SEATS.forEach((q, i) => { if (q.voice === v) { b++; a += this.play[i]; } }); return b ? a / b : 1; }; for (let v = 0; v < 4; v++) this.voice[v] = this.silent ? 0 : this.act === 2 ? 1 : (v === 3 ? this.play[10] : n(v)) * (this.act === 1 ? this.soft : 1);
    if (!here || !this.there) return; const o = this.box!, P = this.G.P, e = this.t - lerp(9, 4.5, this.dial), back = this.act === 1, u = (this.G.time - this.bar.at) / this.bar.len, at = this.at!, m = this.point(o, 0, DEN.h / 2, 0), ex = P.camX - (at.x - m[0]), ez = P.camZ - (at.z - m[2]);
    SEATS.forEach((q, i) => {
      const lead = i === LEAD, sure = lead ? (back ? this.stopped : e > LAST + TURNS + 0.2) : !back && e > WHEN[i]; let yaw = 0, nod = lead ? -0.1 : -0.2 + 0.05 * Math.sin(TAU * 2 * u + i) * this.play[i];
      if (sure) { let N = this.of(o, i, [0, NECK[stands(q.kind) ? 'stand' : 'sit'][0] + (lead ? PODIUM : 0), 0]), f = o.a + (q.yaw * Math.PI) / 180 + (lead ? -this.round * Math.PI : 0); if (back) { const c = this.point(o, 0, 0, 3.3); N = [2 * c[0] - N[0], N[1], 2 * c[2] - N[2]]; f += Math.PI; } const dx = ex - N[0], dy = P.eye - N[1] - 0.02, dz = ez - N[2]; yaw = clamp(wrapPi(Math.atan2(dx, -dz) - f), -1.62, 1.62); nod = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.4, 0.95); }
      const k = 1 - Math.exp(-dt * this.quick[i] * (sure ? 1 : 0.8)), v = 3.4 * dt; this.yaw[i] += clamp((yaw - this.yaw[i]) * k, -v, v); this.nod[i] += clamp((nod - this.nod[i]) * k, -v, v);
    });
  }
  /** they have been moved, and it is there as well, in exactly the same spot: then it is the same one, and goes on as if nothing had happened */
  moved(T: Iso, _a: Place, b: Place): void {
    const p = this.at, t = b.s!.tile; if (!p) return; const x = isoPX(T, p.x / CELL, p.z / CELL) * CELL, z = isoPZ(T, p.x / CELL, p.z / CELL) * CELL;
    for (const o of this.list(b.g!)) { const m = this.point(o, 0, DEN.h / 2, 0); let dx = x - m[0], dz = z - m[2]; if (t) { dx -= Math.round(dx / (t.w * CELL)) * t.w * CELL; dz -= Math.round(dz / (t.h * CELL)) * t.h * CELL; } if (Math.hypot(dx, dz) < 0.05) { this.place = b.id; this.box = o; this.at = { x, y: m[1], z, d: p.d }; if (this.act === 3 && this.self) this.mirror(o, 0, false, false); return; } }
  }
  /** they are somewhere else now, or it has been quiet for long enough */
  private next(): void {
    this.t = 0; this.hold = 0; this.stopped = false; this.off = this.away = 9; this.round = this.low = 0; this.soft = 1; this.play.fill(1); this.yaw.fill(0); this.nod.fill(-0.16); this.heard.length = 0; this.self = null; if (this.act === 3) this.act = Math.min(2, this.had); const g = this.G.cur.g; if (this.owed && g && this.list(g).length) { this.act = 3; return; } if (this.left >= 0 && this.G.time - this.left < QUIET) return; this.left = -1e9;
    if (this.seen || this.had !== this.act) { this.seen = false; const a = Math.min(2, this.had); this.act = a === 2 && this.act === 2 && this.r.chance(0.25) ? (this.had = 0) : a; }
  }
}
