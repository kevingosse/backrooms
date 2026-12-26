/**
 * WHO WALKS ABOUT ON THE CEILING. Somebody goes about in the room below, the right way up, and has not looked up yet. Then they do. What they see is somebody who hangs there and walks, and they do what anybody would do: they
 * stand still, they go back a few steps without looking away, and they run. For once it is not the player who has seen something. It looks like the player, though.
 *
 * Later on the player comes into the same room by one of its doors, and there are steps overhead. Somebody goes where they went, stops where they stopped, and turns round where they turned round. It is only how it was. Then it
 * stops where nobody has stopped, and looks down.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body } from '../render/renderer.ts';
import { CELL, floorAt } from '../world/sheet.ts';
import { twistAt } from '../world/upside.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import { framed } from './look.ts';
import type { Upside } from './upside.ts';
import { GRAIN, type Way, type Walk, clear, free, go, long, near, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

/** they go about, they have stopped and look up, they go back, they run */
const ABOUT = 0, LOOK = 1, BACK = 2, RUN = 3;
interface Low { w: Walk; act: number; t: number; /** for how long they have been in view, and since when not any more (s) */ seen: number; lost: number; /** how long they stand there */ hold: number; nod: number; arm: number; light: number[]; next: number }
/** at: how far the tape has run. held: for how long it has stood still, once */
interface High { at: number; seen: number; lost: number; held: number; yaw: number; nod: number; foot: number; light: number[] }
/** where they were up there, ten times a second: x, y, z, yaw, legs, how far these go, how far up they looked */
interface Tape { seed: number; l: number[][]; whole: boolean; shown: boolean; idle: number }

export class Aloft {
  /** for how long they have looked at somebody who has seen them, whether that one has run away, and for how long they have looked at themselves (s) */ met = { who: 0, ran: 0, self: 0 };
  /** steps, for those who listen. up: on the ceiling, and nobody has any business there */ heard: { x: number; y: number; z: number; v: number; up: boolean }[] = [];
  low: Low | null = null; high: High | null = null; tape: Tape | null = null; /** how long they have to be up there before anybody comes by (s) */ due = 0;
  private r: RNG; private V = new VisibleSet(); private out = 0; private stay = 0; private scan = 0; private tick = 0; private had = new Set<number>();
  constructor(private G: Game, private U: Upside, seed = 1) { this.r = new RNG(seed); this.due = this.wait(); }
  private wait(): number { return lerp(17, 8, this.U?.dial ?? 0.5) * this.r.range(0.8, 1.3); }

  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  private floor(x: number, z: number): number { const c = this.cell(x, z); return c < 0 ? 0 : floorAt(this.G.cur.s!, c, x, z) / 100; }
  /** so close to the lamps nobody is quite as well lit as on the floor */ private lit(x: number, z: number): number[] { return this.G.others.light(x, z).map((v) => v * 0.85); }
  /** could any of somebody be in the picture who is there from y0 to y1? */
  private any(x: number, z: number, y0: number, y1: number): boolean { const G = this.G; return [[0, 0], [0.36, 0], [-0.36, 0], [0, 0.36], [0, -0.36]].some(([a, b]) => { const c = this.cell(x + a, z + b); return c >= 0 && G.vis.has(c); }) && [y0, (y0 + y1) / 2, y1].some((y) => framed(G, x, y, z, 1.25)); }
  /** and do they really see their chest? */
  private sees(x: number, y: number, z: number): boolean { const G = this.G, P = G.P, c = this.cell(x, z); return c >= 0 && G.vis.has(c) && framed(G, x, y, z, 0.97) && clear(G.cur, [P.camX, P.eye, P.camZ], [x, y, z]); }

  inTheWay(): boolean { const o = this.low, q = this.high, e = q && this.pose(q); return (!!o && this.any(o.w.x, o.w.z, this.floor(o.w.x, o.w.z), this.floor(o.w.x, o.w.z) + 1.8)) || (!!e && this.any(e[0], e[2], e[1] - 1.8, e[1])); }
  /** something has changed behind their back, but it is still this room */
  moved(T: Iso, a: Place, b: Place): void { if (a.spec.seed === b.spec.seed && !T.k && !T.tx && !T.tz) return; this.low = this.high = null; }

  shown(): Body[] {
    const l: Body[] = [], you = this.G.others.you(), o = this.low, q = this.high; if (o) { const { x, z, yaw, phase, step } = o.w; l.push({ ...you, x, y: this.floor(x, z), z, yaw, size: 1, phase, step, nod: o.nod, arm: o.arm, light: o.light, on: 3, hang: undefined }); }
    if (q) { const [x, y, z, , phase, step] = this.pose(q); l.push({ ...you, x, y, z, yaw: q.yaw, size: 1, phase, step: q.held > 0 && q.held < HELD ? 0 : step, nod: q.nod, light: q.light, on: 3, hang: true }); } return l;
  }

  // ------------------------------------------------------------------ down there
  /** they are up there now. Whatever is going to be seen of that later begins here */
  begin(): void { this.low = this.high = null; this.out = this.tick = 0; this.tape = { seed: this.G.cur.spec.seed, l: [], whole: false, shown: false, idle: 0 }; }
  end(): void { this.low = this.high = null; this.stay = 0; const t = this.tape; if (t) t.whole = t.l.length > 70; }

  /** somebody who can be seen from up there as soon as they look that way, and who can get out of their sight */
  private come(): Low | null {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, r = this.r, eye: [number, number, number] = [P.camX, P.eye, P.camZ], dry = (c: number): boolean => !s.wet[c], V = this.V.compute360(s, P.x, P.z, 60, 720);
    for (let i = 0, n = 0; i < 24 && n < 3; i++) {
      const a = r.range(0, Math.PI * 2), d = i < 16 ? r.range(4, 7.5) : r.range(7, 12), x = P.x + Math.sin(a) * d, z = P.z - Math.cos(a) * d, c = this.cell(x, z); if (c < 0 || !s.open[c] || !dry(c) || !free(p, x, z)) continue; const y = this.floor(x, z); if (framed(G, x, y + 0.9, z, 1.35) || !clear(p, eye, [x, y + 1.35, z])) continue;
      n++; const f = spread(p, x, z, 30, dry); if (!f.list.some((k) => this.gone(((k % f.w) + 0.5) * GRAIN, (((k / f.w) | 0) + 0.5) * GRAIN, V))) continue; const at = (k: number): [number, number] => [((k % f.w) + 0.5) * GRAIN, (((k / f.w) | 0) + 0.5) * GRAIN], ends = f.list.filter((k) => f.far[k] > 200 && f.far[k] < 420 && Math.hypot(at(k)[0] - P.x, at(k)[1] - P.z) > 4.5); if (!ends.length) continue;
      for (let j = 0; j < 6; j++) { const k = r.pick(ends), [ex, ez] = at(k); if (!clear(p, eye, [ex, this.floor(ex, ez) + 1.35, ez])) continue; const l = route(p, f, k); if (l.length < 2) continue; return { w: start(l, Math.atan2(l[1][0] - l[0][0], -(l[1][1] - l[0][1])), r.next() * 6), act: ABOUT, t: 0, seen: 0, lost: 0, hold: r.range(1.8, 2.7), nod: -0.05, arm: 0, light: G.others.light(x, z), next: 0 }; }
    } return null;
  }
  /** would nobody see anything of them there, wherever the player looks? */
  private gone(x: number, z: number, V: VisibleSet): boolean { return [[0, 0], [0.42, 0], [-0.42, 0], [0, 0.42], [0, -0.42]].every(([a, b]) => { const c = this.cell(x + a, z + b); return c < 0 || !this.G.cur.s!.open[c] || (!V.has(c) && !this.G.vis.has(c)); }); }
  /** the shortest way out of sight, but not right below them */
  private away(o: Low): Way | null {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, V = this.V.compute360(s, P.x, P.z, 60, 720), f = spread(p, o.w.x, o.w.z, 34, (c) => !s.wet[c]); let b = -1, bd = 1e9;
    for (const k of f.list) { const x = ((k % f.w) + 0.5) * GRAIN, z = (((k / f.w) | 0) + 0.5) * GRAIN, d = f.far[k] / 50 + 0.4 * Math.max(0, 8 - Math.hypot(x - P.x, z - P.z)); if (d < bd && this.gone(x, z, V)) { bd = d; b = k; } } if (b < 0) return null; const l = route(p, f, b); return l.length > 1 ? l : null;
  }

  private below(dt: number): void {
    const G = this.G, U = this.U, P = G.P, p = G.cur, o = this.low, seed = p.spec.seed;
    if (!o) {
      if (!U.on || U.inside) { this.out = 0; return; } this.out += dt; if (this.had.has(seed) || this.out < this.due || (this.scan -= dt) > 0) return; this.scan = 0.4;
      if (this.out > this.due + 60) { this.had.add(seed); return; } this.low = this.come(); if (this.low) { this.had.add(seed); this.due = this.wait(); G.wait(30); } return;
    }
    const w = o.w, y = this.floor(w.x, w.z), dx = P.x - w.x, dz = P.z - w.z, d = Math.hypot(dx, dz), was = Math.floor(w.phase / Math.PI), in_ = this.sees(w.x, y + 1.35, w.z); o.t += dt; if (in_) { o.seen += dt; o.lost = 0; if (o.act) this.met.who += dt; } else o.lost += dt;
    // nobody has seen them, or nobody looks any more. Then there was nobody
    if (!U.on || (!o.seen && o.t > 45) || (o.seen > 0 && o.act !== ABOUT && o.lost > 0.5 && !this.any(w.x, w.z, y, y + 1.8)) || (o.act === ABOUT && o.seen > 0.3 && o.lost > 6)) { this.low = null; return; }
    const at = (up: number, k: number): void => { w.yaw = wrapPi(w.yaw + clamp(wrapPi(Math.atan2(dx, -dz) - w.yaw) * Math.min(1, dt * 4), -2.6 * dt, 2.6 * dt)); o.nod = damp(o.nod, clamp(Math.atan2(P.eye - y - 1.6, Math.max(0.4, d)) * up, -0.7, 0.75), k, dt); };
    if (o.act === ABOUT) { if (o.seen > 1 && (P.speed > 0.4 || o.seen > 3)) { o.act = LOOK; o.t = 0; } else if (!go(w, dt, 0.72)) { w.step = damp(w.step, 0, 9, dt); o.nod = damp(o.nod, 0.12 * Math.sin(o.t * 0.9), 2, dt); } }
    else if (o.act === LOOK) { w.v = damp(w.v, 0, 9, dt); w.step = damp(w.step, 0, 9, dt); if (o.t > 0.5) at(1, 4.5); /* they have heard something, and it takes a moment */ if (o.t > 0.5 + o.hold || d < 3.2) { o.act = BACK; o.t = 0; } }
    else if (o.act === BACK) {
      at(1, 5); const v = 0.95 * clamp(o.t * 3, 0, 1), x = w.x - (dx / (d || 1)) * v * dt, z = w.z - (dz / (d || 1)) * v * dt, ok = free(p, x, z) && free(p, x - (dx / (d || 1)) * 0.25, z - (dz / (d || 1)) * 0.25) && Math.abs(this.floor(x, z) - y) < 0.05; o.arm = damp(o.arm, 0.5, 3, dt); w.step = damp(w.step, ok ? 0.2 : 0, 8, dt); if (ok) { w.x = x; w.z = z; w.phase -= v * dt * 4.15; }
      if (o.t > 1.35 || !ok) { const l = this.away(o); o.act = RUN; o.t = 0; if (l) o.w = { ...start(l, w.yaw, w.phase), step: w.step }; else { this.low = in_ ? { ...o, act: LOOK, hold: 3 } : null; return; } }
    } else { o.arm = damp(o.arm, 0, 6, dt); o.nod = damp(o.nod, -0.08, 5, dt); const more = go(w, dt, clamp(1.4 + o.t * 2.4, 0, 2.7)); if (in_ && o.t > 0.5) this.met.ran = 1; if (!this.any(w.x, w.z, y, y + 1.8)) { this.low = null; return; } if (!more && o.lost > 0.6) { this.low = null; return; } if (!more && (o.next -= dt) <= 0) { o.next = 0.6; const l = this.away(o); if (l) o.w = { ...start(l, w.yaw, w.phase), v: w.v, step: w.step }; } }
    const q = o.w, k = 1 - Math.exp(-dt * 3); o.light = G.others.light(q.x, q.z).map((v, i) => o.light[i] + (v - o.light[i]) * k); if (Math.floor(q.phase / Math.PI) !== was && q.step > 0.05) this.heard.push({ x: q.x, y, z: q.z, v: o.act === RUN ? 1.15 : 0.7, up: false });
  }

  // ------------------------------------------------------------------ up there, later
  /** what they do up there, as long as they do anything */
  private record(dt: number): void {
    const t = this.tape, G = this.G, P = G.P; if (!t || t.whole || (this.tick -= dt) > 0) return; this.tick = Math.max(0, this.tick + 0.1); const e = [P.x, P.y, P.z, P.yaw, P.gait, P.stride, -P.pitch], a = t.l[t.l.length - 1];
    t.idle = a && Math.hypot(e[0] - a[0], e[2] - a[2]) < 0.01 && Math.abs(wrapPi(e[3] - a[3])) + Math.abs(e[6] - a[6]) < 0.01 ? t.idle + 1 : 0; if (t.idle < 25 && t.l.length < 9000) t.l.push(e);
  }
  private pose(q: High): number[] { const l = this.tape!.l, i = Math.min(l.length - 1, Math.floor(q.at)), a = l[i], b = l[Math.min(l.length - 1, i + 1)], k = q.at - i; return a.map((v, j) => (j === 3 ? wrapPi(v + wrapPi(b[j] - v) * k) : v + (b[j] - v) * k)); }
  private again(dt: number): void {
    const G = this.G, U = this.U, P = G.P, s = G.cur.s!, t = this.tape, q = this.high; if (!t || !s.upside || U.on) { this.high = null; return; }
    if (!q) {
      if (!t.whole || t.shown || t.seed !== G.cur.spec.seed) return; const R = G.room(); this.stay = R?.hall && !U.inside ? this.stay + dt : 0; if (this.stay < 1.6 || P.size < 0.9 || G.others.list.some((q) => q.veil > 0) || G.lift.folk().length || G.showsElsewhere()) return;
      const e = t.l[0]; if (this.any(e[0], e[2], e[1] - 1.8, e[1])) return; t.shown = true; this.high = { at: 0, seen: 0, lost: 0, held: 0, yaw: e[3], nod: e[6], foot: Math.floor(e[4] / Math.PI), light: this.lit(e[0], e[2]) }; G.wait(45); return;
    }
    const e = this.pose(q), [x, y, z] = e, dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz), in_ = this.sees(x, y - 1.35, z); if (in_) { q.seen += dt; q.lost = 0; this.met.self += dt; } else q.lost += dt;
    if ((q.lost > 25 && !this.any(x, z, y - 1.8, y)) || q.at >= t.l.length - 1) { this.high = null; return; }
    const k = 1 - Math.exp(-dt * 3); q.light = this.lit(x, z).map((v, i) => q.light[i] + (v - q.light[i]) * k);
    // once it is not how it was
    if (q.held > 0 || (in_ && q.seen > 3 && d < 13 && !twistAt(s.upside, x, z))) q.held += dt; const stop = q.held > 0 && q.held < HELD, yaw = stop && q.held > 0.35 ? Math.atan2(dx, -dz) : e[3], nod = stop && q.held > 0.35 ? clamp(Math.atan2(y - 1.6 - P.eye, Math.max(0.4, d)), -0.7, 0.75) : e[6], sure = q.held === 0 || q.held > HELD + 1.2;
    q.yaw = sure ? yaw : wrapPi(q.yaw + clamp(wrapPi(yaw - q.yaw) * Math.min(1, dt * 5), -2.8 * dt, 2.8 * dt)); q.nod = sure ? nod : damp(q.nod, nod, 4, dt); if (stop) return;
    q.at += dt * 10; const n = Math.floor(this.pose(q)[4] / Math.PI); if (n !== q.foot) { q.foot = n; if (!twistAt(s.upside, x, z)) this.heard.push({ x, y, z, v: 0.85, up: true }); }
  }

  update(dt: number): void { if (this.U.on) this.record(dt); this.below(dt); this.again(dt); if (this.heard.length > 8) this.heard.shift(); }
}
/** for how long it stands there and looks at them (s) */ const HELD = 3.1;
