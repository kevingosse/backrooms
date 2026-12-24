/**
 * Doors that swing both ways. Whoever walks into one pushes it open, and it swings to and fro behind them until the spring has had enough.
 *
 * It does that behind others as well. Sometimes one is still swinging when they come round the corner (left.ts), sometimes there are steps, and one opens
 * and nobody goes through. And now and then one stays open until they are through: somebody has had the manners to hold it.
 *
 * At rest it is as it was built, so it is a thing like any other then. While it moves and they could see it, nobody is put anywhere else.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import type { Game } from './game.ts';
import { clear, free } from './walk.ts';
import type { Place } from './world.ts';

/** one leaf: the line it hangs on, which way it points when it is shut, and how long it is. b: how far open it is (rad, a right-hand screw about up), and how fast that changes */
export interface Leaf { i: number; x: number; y: number; z: number; ux: number; uz: number; w: number; cells: number[]; b: number; v: number; /** on which side of it everybody is */ side: Map<string, number>; /** somebody has it in their hand: how far open they hold it */ held: number | null; /** it does not get any slower, because nobody has seen it yet */ kept: boolean; /** the other one, if there are two */ twin: number }
const R = 0.27, T = 0.03, MOST = 1.5, SPRING = 9.2, DRAG = 0.62, RUB = 0.2;
interface Scene { k: 'held' | 'through'; o: Leaf; t: number; /** which way it opens */ to: number; done: boolean; /** where it is held open for them, or where the steps come from */ nx: number; nz: number }

export class Swing {
  /** through: somebody went through who was not there; held: it was held open for them (s) */ met = { through: 0, held: 0, still: 0 };
  heard: { k: 'flap' | 'push' | 'step'; x: number; y: number; z: number; v: number }[] = []; dial = 0.5; due = 0; scene: Scene | null = null;
  private lists = new WeakMap<GpuSheet, Leaf[]>(); private r: RNG; private first = true; private n = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  list(g: GpuSheet | null): Leaf[] {
    if (!g) return []; let l = this.lists.get(g); if (l) return l; const s = g.b.sheet; l = [];
    g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type !== 'swingdoor') return; const a = (p.yaw * Math.PI) / 180, q = (p.p.s as number) ?? 1, w = (p.p.w as number) ?? 0.982, X = Math.cos(a), Z = Math.sin(a); l!.push({ i, x: p.x + X * q * (w / 2), y: p.y, z: p.z + Z * q * (w / 2), ux: -q * X, uz: -q * Z, w, cells: m.cells, b: 0, v: 0, side: new Map(), held: null, kept: false, twin: -1 }); });
    for (const [k, o] of l.entries()) o.twin = l.findIndex((q, j) => j !== k && Math.hypot(q.x + q.ux * q.w - o.x - o.ux * o.w, q.z + q.uz * q.w - o.z - o.uz * o.w) < 0.2 && Math.abs(q.y - o.y) < 0.1); this.lists.set(g, l); return l;
  }
  private quiet(o: Leaf): boolean { return o.b === 0 && o.v === 0 && o.held === null; }
  /** could they see that one? */
  may(o: Leaf): boolean { const G = this.G; if (!o.cells.some((c) => G.vis.has(c))) return false; const dx = o.x + (o.ux * o.w) / 2 - G.P.x, dz = o.z + (o.uz * o.w) / 2 - G.P.z, d = Math.hypot(dx, dz); return d < 1.3 || Math.abs(wrapPi(Math.atan2(dx, -dz) - G.P.yaw)) < Math.atan(G.tanV * G.aspect) + 0.14 + 0.6 / d; }
  inTheWay(): boolean { return this.list(this.G.cur.g).some((o) => !this.quiet(o) && this.may(o)); }
  moved(_T: Iso, a: Place, b: Place): void { if (a === b && a.s!.tile) return; this.scene = null; for (const o of this.list(a.g)) { o.b = o.v = 0; o.held = null; o.kept = false; o.side.clear(); } }
  moves(g: GpuSheet): Moves | undefined { if (this.G.cur.g !== g) return undefined; const m: Moves = new Map(); for (const o of this.list(g)) if (o.b !== 0) m.set(o.i, { pin: [o.x, o.y, o.z], axis: [0, 1, 0], hop: [0, 0, 0], a: [o.b] }); return m.size ? m : undefined; }

  /** which way it has to turn so that it opens away from there */
  private away(o: Leaf, x: number, z: number): number { return o.uz * (o.x - x) - o.ux * (o.z - z) > 0 ? 1 : -1; }
  /** somebody has just gone through there. For left.ts: it goes on like that until it is seen */
  let(o: Leaf, kept = true): void { const l = this.list(this.G.cur.g); for (const [q, k] of [[o, 1], [l[o.twin], 0.8]] as const) if (q) { q.b = this.r.range(0.85, 1.05) * k * (q === o ? 1 : -1); q.v = 0; q.kept = kept; } }
  /** it has not come to rest yet */
  going(o: Leaf): boolean { return !this.quiet(o); }
  /** it has never moved at all */
  still(o: Leaf): void { const t = this.list(this.G.cur.g)[o.twin]; for (const q of [o, t]) if (q) { q.b = q.v = 0; q.kept = false; } }
  release(o: Leaf): void { const t = this.list(this.G.cur.g)[o.twin]; o.kept = false; if (t) t.kept = false; }

  private say(k: 'flap' | 'push' | 'step', o: Leaf | [number, number, number], v: number): void { if (this.heard.length < 10) this.heard.push(Array.isArray(o) ? { k, x: o[0], y: o[1], z: o[2], v } : { k, x: o.x + o.ux * o.w * 0.6, y: o.y + 1, z: o.z + o.uz * o.w * 0.6, v }); }

  /** somebody is walking there: it gives way, and whatever it was doing has to wait for them */
  private meet(o: Leaf, id: string, x: number, z: number, dt: number): boolean {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); if (d > o.w + R + 0.02 || d < 0.05) { o.side.delete(id); return false; } const g = wrapPi(Math.atan2(-dz, dx) - Math.atan2(-o.uz, o.ux)), off = wrapPi(o.b - g), need = Math.asin(Math.min(1, (R + T) / d)); let s = o.side.get(id); if (s === undefined || Math.abs(off) > need + 0.15) { s = off >= 0 ? 1 : -1; o.side.set(id, s); }
    if (off * s >= need) return false; const to = clamp(g + s * need, -MOST, MOST), v = (to - o.b) / Math.max(dt, 1e-3); if (Math.abs(to) >= MOST && Math.abs(o.b) > MOST - 0.02) return true; o.v = clamp(v, -7, 7); o.b = to; return true;
  }

  update(dt: number): void {
    const G = this.G, g = G.cur.g, P = G.P; if (this.first) { this.first = false; this.due = G.time + lerp(110, 40, this.dial) * this.r.range(0.7, 1.3); } const l = this.list(g); if (!l.length) return; const w = G.coat.who?.w; let near: Leaf | null = null, nd = 1e9;
    for (const o of l) {
      const d = Math.hypot(o.x + (o.ux * o.w) / 2 - P.x, o.z + (o.uz * o.w) / 2 - P.z); if (d < nd && Math.abs(P.y - o.y) < 0.5) { nd = d; near = o; } const was = o.b, h = dt / 3; let push = false;
      for (let k = 0; k < 3; k++) {
        const old = o.b; if (o.held !== null) { o.v += (clamp((o.held - o.b) * 5, -2.6, 2.6) - o.v) * (1 - Math.exp(-h * 9)); o.b += o.v * h; }
        else if (o.b !== 0 || o.v !== 0) { o.v -= (SPRING * o.b + (o.kept ? 0 : DRAG * o.v + RUB * Math.sign(o.v))) * h; o.b += o.v * h; if (!o.kept && Math.abs(o.b) < 0.04 && Math.abs(o.v) < 0.13) { o.v = 0; o.b *= Math.exp(-h * 7); if (Math.abs(o.b) < 0.0012) o.b = 0; } if (Math.abs(o.b) > MOST) { o.b = MOST * Math.sign(o.b); o.v *= -0.2; } }
        if (Math.abs(P.y - o.y) < 1) push = this.meet(o, 'you', P.x, P.z, h) || push; if (w) this.meet(o, 'coat', w.x, w.z, h); if (old * o.b < 0 && Math.abs(o.v) > 0.35) this.say('flap', o, clamp(Math.abs(o.v) / 2.8, 0.1, 1));
      }
      if (push && was === 0 && o.b !== 0) this.say('push', o, clamp(P.speed / 2.2, 0.4, 1.2));
    }
    if (this.scene) this.play(this.scene, dt); else if (near && G.time > this.due) this.begin(near, nd);
  }
  /** for the tests */
  now(k: 'held' | 'through', o: Leaf): void { const P = this.G.P, n = this.away(o, P.x, P.z); this.scene = { k, o, t: 0, to: n, done: false, nx: o.uz * n, nz: -o.ux * n }; }
  private begin(o: Leaf, d: number): void {
    const G = this.G, P = G.P, l = this.list(G.cur.g); if (!this.quiet(o) || (l[o.twin] && !this.quiet(l[o.twin])) || G.lift.inside || G.showsElsewhere() || G.others.list.some((q) => q.veil > 0) || P.size < 0.9) return; const mx = o.x + (o.ux * o.w) / 2 - P.x, mz = o.z + (o.uz * o.w) / 2 - P.z, off = Math.abs(wrapPi(Math.atan2(mx, -mz) - P.yaw)), n = this.away(o, P.x, P.z), nx = o.uz * n, nz = -o.ux * n, deep = mx * nx + mz * nz, side = Math.abs(mx * o.ux + mz * o.uz), to = P.vx * nx + P.vz * nz; if (off > 0.55 || !this.may(o)) return;
    if (deep < 3.1 && deep > 1.9 && side < 1 && to > 1 && !P.wade) { if (this.n && this.r.chance(0.62)) { this.due = G.time + 9; return; } this.scene = { k: 'held', o, t: 0, to: n, done: false, nx, nz }; G.wait(12); return; }
    if (d > 3.6 && d < 10 && side < deep * 1.1 && deep > 3 && to < 2.6 && this.n > 0 && clear(G.cur, [P.camX, P.eye, P.camZ], [P.x + mx - nx * 0.3, o.y + 1.2, P.z + mz - nz * 0.3]) && [0.8, 1.6, 2.3].every((q) => free(G.cur, P.x + mx - nx * q, P.z + mz - nz * q))) { this.scene = { k: 'through', o, t: 0, to: n, done: false, nx, nz }; G.wait(12); }
  }
  private play(q: Scene, dt: number): void {
    const G = this.G, P = G.P, o = q.o, was = q.t, t = (q.t += dt), mx = o.x + (o.ux * o.w) / 2, mz = o.z + (o.uz * o.w) / 2, past = (P.x - mx) * q.nx + (P.z - mz) * q.nz, at = (s: number): boolean => was < s && t >= s;
    if (q.k === 'held') {
      o.held = q.to * 1.42; if (this.may(o) && Math.abs(o.b) > 0.8) this.met.held += dt; if (at(0.02)) this.say('push', o, 0.5); const far = Math.hypot(P.x - mx, P.z - mz);
      if (past > 0.75 || (t > 2 && far > 4.2) || t > 9) { o.held = null; this.end(); }
    } else { // steps, and then it opens
      for (const [a, d] of [[0, -2.2], [0.52, -1.5], [1.02, -0.8], [2.05, 1.1], [2.6, 1.8], [3.15, 2.5]] as const) if (at(a + 0.01)) this.say('step', [mx + q.nx * d, o.y, mz + q.nz * d], d < 0 ? 0.8 : 0.45); if (at(1.2)) this.say('push', o, 0.8);
      if (t > 1.2 && !q.done) { o.held = q.to * 1.25; if (Math.abs(o.b) > 1.05) { o.held = null; q.done = true; } } if (t > 1.2 && this.may(o)) this.met.through += dt; if (t > 4) this.end();
    }
  }
  private end(): void { const G = this.G; this.scene = null; this.n++; this.due = G.time + lerp(230, 90, this.dial) * this.r.range(0.7, 1.35); G.left.hush(25); }
  /** nothing of that kind for so many seconds */
  hush(sec: number): void { this.due = Math.max(this.due, this.G.time + sec); }
}
