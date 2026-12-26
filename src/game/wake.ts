/**
 * Water that stands still shows every step. Whoever walks through it leaves rings: the player, and all those who do what the player does.
 *
 * In halls that are ankle-deep (soak() in gen/halls.ts) there is somebody else now and then. One sees the rings first, one after the other, and hears the
 * steps that belong to them. They come round a corner, straight to where the player stands, and stop six metres away. There is nobody. Only in the
 * water, upside down, there are shoes, and whoever is in them. After a while they walk on, close past the player. Water that one looks straight down into
 * reflects next to nothing, so the nearer they come the less there is of them, and in the end there are only the rings.
 */
import type { Iso } from '../core/iso.ts';
import { isoPX, isoPZ } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body } from '../render/renderer.ts';
import { M } from '../world/mats.ts';
import { CELL, WATER, floorAt } from '../world/sheet.ts';
import { isSoaked } from '../gen/halls.ts';
import type { Game } from './game.ts';
import type { Way, Walk } from './walk.ts';
import { GRAIN, along, clear, go, long, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

/** how many rings the water shows at once, how long one lasts (s), and nobody makes any in water deeper than this (cm) */
export const RINGS = 12, LASTS = 5, SHALLOW = 40;
interface Ring { x: number; z: number; /** since when */ t: number; k: number }
interface Guest { w: Walk; /** 0 on their way here, 1 they have stopped, 2 on their way on */ at: number; t: number; seen: number; light: number[]; veil: number; /** the next small one, while they stand there */ next: number }

export class Wake {
  /** rings that were in view although nobody made them, and those who did, for how long (s) */ met = { rings: 0, who: 0 }; dial = 0.5;
  /** steps that are not the player's, for those who listen. k below 0: only a drop from the ceiling */ heard: { x: number; y: number; z: number; k: number }[] = [];
  who: Guest | null = null; /** how long they have been standing in shallow water, and how long it takes until somebody comes */ stay = 0; due: number;
  private rings: Ring[] = []; private feet = new Map<string, number>(); private wet = false; private scan = 0; private drip = 4; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.due = this.r.range(26, 48); }

  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  /** how deep the water is there (cm), 0 if there is none */
  private depth(x: number, z: number): number { const s = this.G.cur.s!, c = this.cell(x, z); return c >= 0 && s.open[c] && s.wet[c] ? Math.max(0, WATER - floorAt(s, c, x, z)) : 0; }
  /** or is there only a little of it on the floor, because it rains */ private film(x: number, z: number): boolean { return this.G.rain.on(x, z) && this.G.cur.s!.fMat[this.cell(x, z)] === M.rainFloor; }
  add(x: number, z: number, k: number): void { if (this.depth(x, z) <= 0 && !this.film(x, z)) return; this.rings.push({ x, z, t: this.G.time, k }); if (this.rings.length > 40) this.rings.shift(); }
  /** the ones that matter, for the shader: x, z, how old, and how high they still are */
  data(): number[] {
    const G = this.G, P = G.P, o: number[] = [], l = this.rings.map((q) => { const a = G.time - q.t; return { q, a, k: q.k * Math.exp(-a * 0.62) * clamp((LASTS - a) / 1.2, 0, 1) }; }).filter((q) => q.k > 0.01).sort((a, b) => b.k / (1 + Math.hypot(b.q.x - P.x, b.q.z - P.z) / 7) - a.k / (1 + Math.hypot(a.q.x - P.x, a.q.z - P.z) / 7)).slice(0, RINGS);
    for (const { q, a, k } of l) o.push(q.x, q.z, a, k); return o;
  }
  /** a foot goes down: the left one or the right one */
  private step(x: number, z: number, yaw: number, phase: number, size: number, k: number): [number, number] {
    const side = (Math.floor(phase / Math.PI) & 1 ? 0.1 : -0.1) * size, f = 0.2 * size, X = x + Math.cos(yaw) * side + Math.sin(yaw) * f, Z = z + Math.sin(yaw) * side - Math.cos(yaw) * f; this.add(X, Z, k); return [X, Z];
  }
  /** they only are where the water shows them */
  shown(): Body[] { const o = this.who; if (!o) return []; const { x, z, yaw, phase, step } = o.w; return [{ x, y: floorAt(this.G.cur.s!, this.cell(x, z), x, z) / 100, z, yaw, size: 1, phase, step, nod: o.at === 1 ? -0.12 : -0.04, veil: o.veil, light: o.light, on: 2 }]; }
  private sees(x: number, z: number, wide: number): boolean { const P = this.G.P, c = this.cell(x, z); return c >= 0 && this.G.vis.has(c) && Math.abs(wrapPi(Math.atan2(x - P.x, -(z - P.z)) - P.yaw)) < wide; }
  /** the water around their feet, with nothing in front of it */
  private bare(x: number, z: number, wide: number): boolean { const P = this.G.P; return this.sees(x, z, wide) && clear(this.G.cur, [P.camX, P.eye, P.camZ], [x, WATER / 100 + 0.03, z]); }
  inTheWay(): boolean { const o = this.who; return !!o && this.sees(o.w.x, o.w.z, 1); }
  /** the rings come along: they are part of what one sees */
  moved(T: Iso, a: Place, b: Place): void {
    for (const q of this.rings) { const x = isoPX(T, q.x / CELL, q.z / CELL) * CELL, z = isoPZ(T, q.x / CELL, q.z / CELL) * CELL; q.x = x; q.z = z; }
    if (this.who && (a !== b || T.k || T.tx || T.tz)) this.gone();
  }
  private gone(): void { this.who = null; this.stay = 0; this.due = lerp(170, 80, this.dial) * this.r.range(0.7, 1.5); }

  /** from a long way off to right in front of the player, and as much of it as possible where the water shows it */
  private here(): Way | null {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, r = this.r; if (!p.g!.b.way) return null; const good = (c: number): boolean => s.wet[c] === 255 && WATER - s.floorH[c] <= SHALLOW; let best: Way | null = null, most = 4.5;
    for (let i = 0, n = 0; i < 40 && n < 3; i++) {
      const a = P.yaw + r.range(-0.35, 0.35), d = i < 30 ? r.range(6, 8) : r.range(4.4, 6), x = P.x + Math.sin(a) * d, z = P.z - Math.cos(a) * d; if (!good(this.cell(x, z)) || !this.bare(x, z, 0.5)) continue; n++; const f = spread(p, x, z, 18, good), at = (k: number): [number, number] => [((k % f.w) + 0.5) * GRAIN, (((k / f.w) | 0) + 0.5) * GRAIN];
      const from = f.list.filter((k) => { if (f.far[k] < 6 * 50) return false; const [X, Z] = at(k), d = Math.hypot(X - P.x, Z - P.z); return d > (this.sees(X, Z, 0.8) ? 12 : 7); }); if (from.length < 20) continue;
      for (let j = 0; j < 9; j++) { const l = route(p, f, r.pick(from)).reverse(); if (l.length < 2 || Math.hypot(l[l.length - 1][0] - x, l[l.length - 1][1] - z) > 0.7) continue; let seen = 0, near = 99; const L = long(l); for (let q = 0; q < L; q += 0.4) { const [X, Z] = along(l, q), e = Math.hypot(X - P.x, Z - P.z); near = Math.min(near, e); if (this.bare(X, Z, 0.55)) seen += e > 7 ? 0.6 : 0.4; } if (near > 3.6 && seen > most) { most = seen; best = l; } }
    }
    return best;
  }
  /** close past the player, and on to where nobody looks */
  private on(o: Guest): Way | null {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, f = spread(p, o.w.x, o.w.z, 16, (c) => s.wet[c] === 255 && WATER - s.floorH[c] <= SHALLOW), k = f.list.filter((k) => { const x = ((k % f.w) + 0.5) * GRAIN, z = (((k / f.w) | 0) + 0.5) * GRAIN, n = f.far[k] / 50; return n > 6 && n < 15 && !this.sees(x, z, 1) && Math.sin(P.yaw) * (x - P.x) - Math.cos(P.yaw) * (z - P.z) < -2.5; });
    let best: Way | null = null, bd = 1e9; for (let i = 0; i < 12 && k.length; i++) { const l = route(p, f, this.r.pick(k)); if (l.length < 2) continue; let near = 99; const L = long(l); for (let q = 0; q < L; q += 0.25) { const [x, z] = along(l, q); near = Math.min(near, Math.hypot(x - P.x, z - P.z)); } const d = Math.abs(near - 1.15) * (near < 1.15 ? 2 : 1); if (d < bd) { bd = d; best = l; } } return best;
  }

  /** now and then something falls from the ceiling. In the halls where nobody has turned it off, not where there is a pool */
  private leak(dt: number): void {
    if ((this.drip -= dt) > 0) return; this.drip = this.r.range(1.4, 6.5); const P = this.G.P, s = this.G.cur.s!; for (let i = 0; i < 9; i++) { const a = P.yaw + this.r.range(-0.75, 0.75), d = this.r.range(2.2, 12), x = P.x + Math.sin(a) * d, z = P.z - Math.cos(a) * d; if (this.depth(x, z) <= 0 || !this.sees(x, z, 0.85)) continue; const id = s.room[this.cell(x, z)]; if (!isSoaked(s.rooms.find((q) => q.id === id)?.hall)) return; this.add(x, z, 0.6); this.heard.push({ x, y: WATER / 100, z, k: -1 }); return; }
  }
  update(dt: number): void {
    this.leak(dt);
    const G = this.G, P = G.P, s = G.cur.s!; while (this.rings.length && G.time - this.rings[0].t > LASTS) this.rings.shift();
    const all: [string, Body][] = [['', { x: P.x, y: P.y, z: P.z, yaw: P.yaw, size: P.size, phase: P.gait, step: P.stride, nod: 0, veil: 1, light: [], on: 3 }]]; for (const q of G.others.list) if (q.veil > 0.3 && q.on & 1) all.push([q.who + q.key, q]);
    const now = new Set<string>(); for (const [key, q] of all) { now.add(key); const n = Math.floor(q.phase / Math.PI), was = this.feet.get(key); this.feet.set(key, n); if (was !== undefined && was !== n && !(key === '' && G.plunge.on) /* nothing of that gets up here */ && (this.depth(q.x, q.z) > 0 || this.film(q.x, q.z))) this.step(q.x, q.z, q.yaw, q.phase, q.size, clamp(0.55 + q.step * 0.9, 0.5, 1.1) * Math.sqrt(q.size)); }
    for (const k of this.feet.keys()) if (!now.has(k)) this.feet.delete(k);
    const wade = P.head > 0 && this.depth(P.x, P.z) > 0; if (wade && !this.wet) this.add(P.x, P.z, 1.5); this.wet = wade; // somebody has stepped in
    const o = this.who; if (!o) {
      if (P.wade < 0.03 || P.wade > SHALLOW / 100) return; this.stay += dt; if (this.stay < this.due || (this.scan -= dt) > 0) return; this.scan = 0.6; if (G.showsElsewhere() || G.others.list.some((q) => q.veil > 0) || P.size < 0.9 || s.tags.loop) return; const l = this.here(); if (!l) return;
      this.who = { w: start(l, Math.atan2(l[1][0] - l[0][0], -(l[1][1] - l[0][1])), this.r.next() * 6), at: 0, t: 0, seen: 0, light: G.others.light(l[0][0], l[0][1]), veil: 0, next: 0 }; G.wait(18); return;
    }
    const d = Math.hypot(o.w.x - P.x, o.w.z - P.z), was = Math.floor(o.w.phase / Math.PI), k = 1 - Math.exp(-dt * 3), here = this.bare(o.w.x, o.w.z, 0.62); o.t += dt; o.veil = Math.min(1, o.veil + dt / 1.4); if (here) { this.met.rings += dt; if (P.pitch < 0.1 && d < 12) { o.seen += dt; this.met.who += dt; } }
    o.light = G.others.light(o.w.x, o.w.z).map((v, i) => o.light[i] + (v - o.light[i]) * k);
    if (o.at !== 1) {
      const more = go(o.w, dt, o.at === 2 && d < 1.6 ? 1.35 : 0.85); if (Math.floor(o.w.phase / Math.PI) !== was) { const [x, z] = this.step(o.w.x, o.w.z, o.w.yaw, o.w.phase, 1, 1); this.heard.push({ x, y: WATER / 100, z, k: clamp(o.w.v / 1.3, 0.4, 1) }); if (this.heard.length > 8) this.heard.shift(); }
      if (o.at === 0 && (!more || d < 3.4)) { o.at = 1; o.t = 0; o.next = 1.6; } else if (o.at === 2 && !more) this.gone();
      return;
    }
    // they stand there and look, and the water has nearly come to rest
    o.w.step *= Math.exp(-dt * 6); o.w.v = 0; const to = Math.atan2(P.x - o.w.x, -(P.z - o.w.z)); o.w.yaw = wrapPi(o.w.yaw + clamp(wrapPi(to - o.w.yaw) * Math.min(1, dt * 4), -2.4 * dt, 2.4 * dt)); if (o.t > o.next) { o.next += this.r.range(2.2, 3.4); this.add(o.w.x + this.r.range(-0.1, 0.1), o.w.z + this.r.range(-0.1, 0.1), 0.35); }
    if ((o.t > 5.5 && o.seen > 2.5) || o.t > 14 || (d < 2.6 && o.t > 0.4)) { const l = this.on(o); if (l) { o.w = { ...start(l, o.w.yaw, o.w.phase), step: o.w.step }; o.at = 2; o.t = 0; } else if (o.t > 18 || !here) this.gone(); }
  }
}
