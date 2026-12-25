/**
 * IT RAINS IN HERE. Water comes out of the ceiling of some halls (build/drops.ts), everywhere but where somebody is. For a while it is rain like any other. Then it turns out what it is like in this one:
 *
 * bound: it falls for as long as they walk. When they stop, it stops, and every drop stays where it is, in the air. Nothing is to be heard any more. Whoever walks backwards sends it back up. And while they stand there and
 * nothing moves, it begins to fall again, for as long as it takes to walk a few steps. They were not theirs.
 *
 * step: the drops fall into step with each other, one after the other, until all of them come down in the same moment. Then nothing, and then all of them again.
 *
 * rain: it stays rain. But there is another round spot on the floor where it does not get wet, and it comes closer.
 *
 * And where there are umbrellas, one of them is red. It comes closer as well, stops in front of them, and is lifted a little, the way somebody does it who wants to see whom they have met. There is nobody under it. Then it goes back to where it was.
 *
 * All of this is one clock (Rainfall in render/rain.ts), and it is the same one everywhere: whoever is put into another place while it rains sees the same drops go on falling.
 */
import type { Iso } from '../core/iso.ts';
import { isoPX, isoPZ } from '../core/iso.ts';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Rainfall } from '../render/rain.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import { M } from '../world/mats.ts';
import { CELL, floorAt } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Walk, Way } from './walk.ts';
import { GRAIN, along, clear, go, long, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

export type Kind = 'bound' | 'step' | 'rain';
/** somebody whom it does not rain on either */
interface Guest { w: Walk; /** 0 on their way here, 1 they stand there, 2 on their way on, 3 it closes over them */ at: number; t: number; /** how much of the spot there is */ k: number; seen: number; /** the umbrella they have, where it belongs, how far it leans, and which way */ red: Red | null; lean: number; to: number }
interface Red { i: number; x: number; y: number; z: number }
/** how often a drop comes out of the same hole when it just rains (s), and when all of them have found their step */
const OFTEN = 0.43, BEAT = 1.3;

export class Rain {
  /** for how long (s) they have seen it rain, hang in the air, rise, and all of it come down at once; and how often it rained for somebody else */
  met = { rain: 0, hung: 0, up: 0, step: 0, other: 0, red: 0 }; dial = 0.5; heard: { x: number; y: number; z: number; k: number }[] = [];
  /** what it is like here, for how long they have been in it, and since when it has been bound to them */
  kind: Kind = 'rain'; stay = 0; bound = false; /** how fast it falls: 0 it hangs there, below 0 back up */ rate = 1; /** is any of it in view, and do they stand in it */ seen = false; inside = false;
  who: Guest | null = null; private n = 1000; private period = OFTEN; private jitter = 1; private r: RNG; private away = 99; private look = 0; private had: Record<Kind, number> = { bound: 0, step: 0, rain: 0 }; private still = 0; private due = 0; private feet = 0; /** the red umbrella of the place they are in */ private red: Red | null = null; private of: Place | null = null;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** does it rain there? */
  on(x: number, z: number, p: Place = this.G.cur): boolean { const s = p.s!, R = p.g?.b.rain; if (!R) return false; let X = Math.floor(x / CELL), Z = Math.floor(z / CELL); const t = s.tile; if (t) { X = t.x + (((X - t.x) % t.w) + t.w) % t.w; Z = t.z + (((Z - t.z) % t.h) + t.h) % t.h; } return X >= 0 && Z >= 0 && X < s.w && Z < s.h && R.at[Z * s.w + X] >= 0 && s.fMat[Z * s.w + X] !== M.snow; }
  now(): Rainfall {
    const P = this.G.P, f = Math.floor(this.n), k = P.size, o = this.who, lead = 0.1, u = this.of === this.G.cur ? this.red : null, at = o?.red ? o.w : u; return { clock: [((f % 4096) + 4096) % 4096, this.n - f, this.period, this.jitter], rate: this.rate, dry: [P.x + P.vx * lead, P.z + P.vz * lead, 0.6 * k + 0.03 * P.speed, 0.2 * k, ...(o && !o.red && o.k > 0.01 ? [o.w.x, o.w.z, 0.46 * o.k, 0.18] : [0, 0, 0, 1]), ...(u && at ? [at.x, at.z, 0.52, -(u.y + 2.05)] : [0, 0, 0, 1])] };
  }
  /** how much of the time it comes down, 0..1: for the ear. All at once it is loud, and then there is nothing */
  loud(high = 3.9): number { const j = Math.max(this.jitter, 0.045), X = this.n - Math.sqrt(high / 4.905) / this.period, q = X - Math.floor(X); return (q < j ? 1 / Math.sqrt(j) : 0) * Math.min(1.4, Math.abs(this.rate)); }

  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  private sees(x: number, z: number, wide = 0.95): boolean { const P = this.G.P, c = this.cell(x, z); return c >= 0 && this.G.vis.has(c) && Math.abs(wrapPi(Math.atan2(x - P.x, -(z - P.z)) - P.yaw)) < wide; }
  inTheWay(): boolean { const o = this.who; return !!o && ((o.k > 0.02 && this.sees(o.w.x, o.w.z, 1.1)) || (!!o.red && this.sees(o.red.x, o.red.z, 1.1))); }
  /** the red umbrella, wherever somebody has got to with it. It goes up and down with their steps, and it leans the way they go */
  moves(g: GpuSheet): Moves | undefined {
    const o = this.who, u = o?.red; if (!o || !u || this.of !== this.G.cur || this.G.cur.g !== g) return undefined; const p = this.G.cur.s!.props[g.b.propMeshes[u.i].prop], ph = o.w.phase, k = o.w.step / 0.42, a = o.lean + 0.016 * Math.cos(ph * 2) * k; return new Map([[u.i, { pin: [p.x, p.y + 1.05, p.z], axis: [Math.cos(o.to), 0, Math.sin(o.to)], hop: [o.w.x - u.x, 0.013 * Math.abs(Math.sin(ph)) * k + Math.max(0, -o.lean) * 0.25, o.w.z - u.z], a: [-a], all: true }]]);
  }
  moved(T: Iso, a: Place, b: Place): void {
    if (a !== b) this.of = null; const o = this.who; if (!o || (a === b && !T.k && !T.tx && !T.tz)) return; if (a === b && a.s!.tile) { if (o.red) { const x = isoPX(T, o.red.x / CELL, o.red.z / CELL) * CELL; o.red = { ...o.red, x, z: isoPZ(T, o.red.x / CELL, o.red.z / CELL) * CELL }; } for (const e of o.w.way) { const x = isoPX(T, e[0] / CELL, e[1] / CELL) * CELL; e[1] = isoPZ(T, e[0] / CELL, e[1] / CELL) * CELL; e[0] = x; } const x = isoPX(T, o.w.x / CELL, o.w.z / CELL) * CELL; o.w.z = isoPZ(T, o.w.x / CELL, o.w.z / CELL) * CELL; o.w.x = x; return; } this.gone();
  }
  private gone(): void { this.who = null; this.due = this.stay + lerp(70, 30, this.dial) * this.r.range(0.8, 1.5); }

  /** a way to near where they stand, that begins where nobody looks, or so far off that nobody can tell */
  private here(near: number, from: Red | null = null): Way | null {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, r = this.r, wet = (c: number): boolean => this.on(((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL); if (!p.g!.b.way) return null; let best: Way | null = null, most = -1;
    for (let i = 0, n = 0; i < 24 && n < 4; i++) {
      const a = P.yaw + (this.bound ? Math.PI + r.range(-1.1, 1.1) : r.range(-0.4, 0.4)), x = P.x + Math.sin(a) * near, z = P.z - Math.cos(a) * near, c = this.cell(x, z); if (c < 0 || !s.open[c] || !wet(c) || !clear(p, [P.x, P.eye, P.z], [x, P.eye - 0.4, z])) continue; n++; const f = spread(p, x, z, 20, wet), at = (k: number): [number, number] => [((k % f.w) + 0.5) * GRAIN, (((k / f.w) | 0) + 0.5) * GRAIN];
      if (from) { const k = Math.floor(from.z / GRAIN) * f.w + Math.floor(from.x / GRAIN); if (!(f.far[k] < 1000)) continue; const l = route(p, f, k).reverse(); if (l.length > 1 && long(l) > 3) { l[0] = [from.x, from.z]; return l; } continue; }
      const all = f.list.filter((k) => { const d = f.far[k] / 50; if (d < (this.bound ? 3.5 : 7) || d > (this.bound ? 9 : 18)) return false; const [X, Z] = at(k); return !this.sees(X, Z) || Math.hypot(X - P.x, Z - P.z) > 11; }); if (all.length < 8) continue;
      for (let j = 0; j < 5; j++) { const l = route(p, f, r.pick(all)).reverse(); if (l.length < 2) continue; let seen = 0; const L = long(l); for (let q = 0; q < L; q += 0.4) { const [X, Z] = along(l, q); if (this.sees(X, Z, 0.55)) seen++; if (Math.hypot(X - P.x, Z - P.z) < near * 0.8) seen -= 9; } if (seen > most) { most = seen; best = l; } }
    }
    return best;
  }
  /** back to where the umbrella belongs */
  private home(o: Guest, u: Red): Way | null { const p = this.G.cur, f = spread(p, o.w.x, o.w.z, 26), k = Math.floor(u.z / GRAIN) * f.w + Math.floor(u.x / GRAIN); if (!(f.far[k] < 1 << 29)) return null; const l = route(p, f, k); if (l.length < 2) return null; l[0] = [o.w.x, o.w.z]; l[l.length - 1] = [u.x, u.z]; return l; }
  /** and away again */
  private on2(o: Guest): Way | null {
    const G = this.G, p = G.cur, P = G.P, s = p.s!, wet = (c: number): boolean => this.on(((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL), f = spread(p, o.w.x, o.w.z, 15, wet), k = f.list.filter((q) => { const x = ((q % f.w) + 0.5) * GRAIN, z = (((q / f.w) | 0) + 0.5) * GRAIN, d = f.far[q] / 50; return d > 5 && d < 13 && Math.hypot(x - P.x, z - P.z) > 4; }); for (let i = 0; i < 8 && k.length; i++) { const l = route(p, f, this.r.pick(k)); if (l.length < 2) continue; let near = 99; const L = long(l); for (let q = 0; q < L; q += 0.3) { const [x, z] = along(l, q); near = Math.min(near, Math.hypot(x - P.x, z - P.z)); } if (near > 1.1) return l; } return null;
  }

  /** nobody is there yet, but it rains */ fall(dt: number): void { this.n += (dt * this.rate) / this.period; }
  update(dt: number): void {
    const G = this.G, P = G.P, s = G.cur.s!, R = G.cur.g!.b.rain, r = this.r;
    if (this.of !== G.cur) { this.of = G.cur; const l = G.cur.g!.b.propMeshes, i = R ? l.findIndex((m) => s.props[m.prop].p.go) : -1, p = i >= 0 ? s.props[l[i].prop] : null; this.red = p ? { i, x: p.x, y: p.y, z: p.z } : null; this.who = null; }
    if ((this.look -= dt) <= 0) { this.look = 0.15; this.seen = false; this.inside = false; if (R) { this.inside = this.on(P.x, P.z); for (let i = 0; i < G.vis.n && !this.seen; i++) { const c = G.vis.list[i]; this.seen = this.on(((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL); } } }
    if (this.seen || this.inside) { if (this.away > 7) this.begin(); this.away = 0; if (this.inside) this.stay += dt; } else { this.away += dt; if (this.away > 7) { this.who = null; this.rate = 1; this.jitter = 1; this.period = OFTEN; this.bound = false; } }
    // how fast it falls
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), fwd = P.vx * sy - P.vz * cy, side = Math.abs(P.vx * cy + P.vz * sy), o = this.who; let want = 1;
    if (this.kind === 'bound') { if (!this.bound && this.stay > lerp(26, 8, this.dial) && P.speed > 1.2 && fwd > 0) this.bound = true; if (this.bound) { want = Math.abs(fwd) > 0.12 || side > 0.12 ? clamp((fwd + (fwd < -0.2 ? -0.5 : 0.7) * side) / 1.95, -1.5, 1.9) : 0; if (o && o.at !== 1 && Math.abs(want) < 0.05) want = o.w.v * 0.62 * (o.at === 2 ? -1 : 1); } }
    this.rate = damp(this.rate, want, this.bound ? 9 : 2, dt); if (Math.abs(this.rate) < 0.004 && !want) this.rate = 0;
    if (this.kind === 'step' && this.stay > lerp(22, 7, this.dial)) { const T = lerp(17, 11, this.dial); this.jitter = Math.max(0, this.jitter - dt / T); this.period = lerp(BEAT, OFTEN, smooth(0, 1, this.jitter)); }
    this.fall(dt);
    if (this.seen) { this.met.rain += dt; if (this.bound && this.rate === 0) this.met.hung += dt; if (this.rate < -0.3) this.met.up += dt; if (this.kind === 'step' && this.jitter < 0.12) this.met.step += dt; }
    this.still = P.speed < 0.15 ? this.still + dt : 0; if (o) this.go(o, dt); else if (this.inside && this.stay > this.due && P.size > 0.9 && !G.showsElsewhere() && !G.others.list.some((q) => q.veil > 0) && (this.red || this.kind === 'rain' || (this.bound && this.still > lerp(8, 3.5, this.dial))) && (this.feet -= dt) <= 0) {
      this.feet = 0.7; const u = this.red, l = this.here(this.bound && !u ? 1.75 : u ? 2.3 : 2.7, u); if (l) { this.who = { w: start(l, Math.atan2(l[1][0] - l[0][0], -(l[1][1] - l[0][1])), r.next() * 6), at: 0, t: 0, k: 0, seen: 0, red: u, lean: 0, to: 0 }; G.wait(18); }
    }
  }
  /** what it is going to be like in the next one: rather what they have not had yet */
  private begin(): void { const h = this.had; this.kind = this.r.weighted((['bound', 'step', 'rain'] as const).map((k, i) => [k, [3, 1.8, 2][i] / (1 + 2.5 * h[k])] as const)); h[this.kind]++; this.stay = 0; this.bound = false; this.rate = 1; this.jitter = 1; this.period = OFTEN; this.who = null; this.due = this.kind === 'bound' ? lerp(40, 16, this.dial) : lerp(34, 13, this.dial); }
  private go(o: Guest, dt: number): void {
    const G = this.G, P = G.P, d = Math.hypot(o.w.x - P.x, o.w.z - P.z), was = Math.floor(o.w.phase / Math.PI); o.t += dt; const here = this.sees(o.w.x, o.w.z, 0.6); if (here) { o.seen += dt; if (o.red) this.met.red += dt; else this.met.other += dt; }
    /* it leans the way they go, and back when they look at somebody */ const lean = o.at === 1 ? (o.t > 1 && o.t < 6 ? -0.24 : 0) : 0.07 * clamp(o.w.v, 0, 1); o.lean = damp(o.lean, lean, 3, dt); o.to = o.at === 1 ? Math.atan2(P.x - o.w.x, -(P.z - o.w.z)) : o.w.yaw;
    if (o.at === 3) { o.k = Math.max(0, o.k - dt / 0.9); if (o.k <= 0) this.gone(); return; } o.k = Math.min(1, o.k + dt / 1.1);
    if (o.at === 1 && o.red) { o.w.step *= Math.exp(-dt * 6); o.w.v = 0; if (o.t > 7.5 || d < 0.9) { const l = this.home(o, o.red); if (l) { o.w = { ...start(l, o.w.yaw, o.w.phase), step: o.w.step }; o.at = 2; o.t = 0; } else if (o.t > 14 && !this.sees(o.w.x, o.w.z, 1.1) && !this.sees(o.red.x, o.red.z, 1.1)) this.gone(); } return; }
    if (o.at === 1) { o.w.step *= Math.exp(-dt * 6); o.w.v = 0; if (d < 1.15 || (this.bound ? this.still < 0.1 && o.t > 1.2 : (o.t > 5 && o.seen > 2) || o.t > 12)) { const l = !this.bound && d > 1.15 ? this.on2(o) : null; if (l) { o.w = { ...start(l, o.w.yaw, o.w.phase), step: o.w.step }; o.at = 2; o.t = 0; } else o.at = 3; } return; }
    // whoever is bound to it stops when they do
    if (this.bound && !o.red && P.speed > 0.6 && o.at === 0) { o.at = 1; o.t = 0; return; }
    const more = go(o.w, dt, o.at === 2 ? 1 : this.bound ? 0.8 : 0.9); if (Math.floor(o.w.phase / Math.PI) !== was) { const e = (Math.floor(o.w.phase / Math.PI) & 1 ? 0.1 : -0.1), x = o.w.x + Math.cos(o.w.yaw) * e + Math.sin(o.w.yaw) * 0.2, z = o.w.z + Math.sin(o.w.yaw) * e - Math.cos(o.w.yaw) * 0.2, c = this.cell(x, z); G.wake.add(x, z, 0.9); if (c >= 0) this.heard.push({ x, y: floorAt(G.cur.s!, c, x, z) / 100, z, k: clamp(o.w.v / 1.3, 0.4, 1) }); if (this.heard.length > 8) this.heard.shift(); }
    if (o.red && o.at === 2) { if (!more) this.gone(); return; }
    if (o.at === 0 && (!more || d < 1.5)) { o.at = 1; o.t = 0; } else if (o.at === 2 && (!more || (d > 9 && !here))) o.at = 3;
  }
}
