/**
 * IT STANDS IN THE HALL AND WEARS THE COATS WHEN NOBODY ELSE DOES (gen/told.ts). One comes back, and there is no coat on it (gen/drift.ts). So
 * somebody else wears it.
 *
 * From then on they are there now and then: a long way off, where one can look past a corner, somebody in a coat and a hat goes from one side to the
 * other. They are in no hurry and do not look round. They come from where nobody could have seen them and go where nobody can see them. They are not
 * part of any place, see others.ts. But where they were going something is part of it from then on: whoever goes after them finds it standing round
 * the corner with its back to them, a coat and a hat, and there is nobody in it. That is the end of it, until another one has lost its coat.
 */
import type { Iso } from '../core/iso.ts';
import { DX, DZ } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { SENSE } from '../build/mb.ts';
import type { Body } from '../render/renderer.ts';
import { COATS } from '../world/mats.ts';
import { CELL, E_OPEN, E_WALL, floorAt, isOpen, sideKind } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Way, Walk } from './walk.ts';
import { GRAIN, along, clear, go, long, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

interface Wearer { w: Walk; /** for how long there has been one, and for how long they have been looked at */ age: number; seen: number; /** they have come out from behind their corner */ out: boolean; /** when to look again whether they could be seen */ next: number; light: number[]; veil: number }
/** what is going to stand there, in which place and on which cell. The director has it made, see Director.put */
export interface Left { of: Place; c: number; x: number; y: number; z: number; yaw: number; coat: number }

export class Coat {
  /** which one it is, see COATS. 0: it is where it belongs */ which = 0;
  /** for how many seconds they have been seen */ met = 0; dial = 0.5;
  /** their steps, for those who listen */ heard: { x: number; y: number; z: number }[] = [];
  who: Wearer | null = null; /** when they may come by */ due = 0; left: Left | null = null;
  private r: RNG; private V = new VisibleSet(); private scan = 0; private look = 0; private until = 0; private known = new Set<string>();
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  /** how far to the side of where they are looking that is */
  private aside(x: number, z: number): number { const P = this.G.P; return Math.abs(wrapPi(Math.atan2(x - P.x, -(z - P.z)) - P.yaw)); }
  /** all of them, with their elbows */
  private any(x: number, z: number, V: VisibleSet): boolean { return [[0, 0], [0.36, 0], [-0.36, 0], [0, 0.36], [0, -0.36]].some(([a, b]) => { const c = this.cell(x + a, z + b); return c >= 0 && V.has(c); }); }
  private all(): VisibleSet { const P = this.G.P; return this.V.compute360(this.G.cur.s!, P.x, P.z, 48, 720); }
  /** is there nothing in front of their chest? */
  private bare(x: number, z: number): boolean { const G = this.G, P = G.P, c = this.cell(x, z); return c >= 0 && G.vis.has(c) && this.aside(x, z) < 0.6 && clear(G.cur, [P.camX, P.eye, P.camZ], [x, floorAt(G.cur.s!, c, x, z) / 100 + 1.35, z]); }
  shown(): Body[] { const o = this.who; if (!o) return []; const { x, z, yaw, phase, step } = o.w; return [{ x, y: floorAt(this.G.cur.s!, this.cell(x, z), x, z) / 100, z, yaw, size: 1.02, phase, step, nod: -0.06, veil: o.veil, light: o.light, on: 3, coat: this.which }]; }
  /** nobody is moved while they would have to vanish for it */
  inTheWay(): boolean { const o = this.who; return !!o && this.any(o.w.x, o.w.z, this.G.vis); }
  moved(T: Iso, a: Place, b: Place): void { if (this.who && (a !== b || T.k || T.tx || T.tz)) this.gone(); }
  /** they have been seen, and are not any more */
  past(): boolean { const o = this.who; return !o || (o.out && o.seen > 0.8 && !this.inTheWay()); }

  private gone(): void { const o = this.who!, G = this.G; this.due = G.time + (o.seen > 0.8 ? lerp(300, 120, this.dial) : lerp(50, 20, this.dial)) * this.r.range(0.7, 1.3); if (o.seen <= 0.8) this.left = null; this.until = G.time + 45; this.who = null; }
  /** is there room for something to stand in the middle of that cell, so that nobody has to climb over it? */
  private room(c: number): boolean {
    const s = this.G.cur.s!, X = c % s.w, Z = (c / s.w) | 0, x = (X + 0.5) * CELL, z = (Z + 0.5) * CELL, f = s.floorH[c]; if (!isOpen(s, X, Z) || s.frozen[c] || s.ident[c] || s.wet[c] || s.tilt[c]) return false; let on = 0;
    for (let k = 0; k < 4; k++) { const e = sideKind(s, X, Z, k), n = c + DX[k] + DZ[k] * s.w; if (e === E_WALL) continue; if (e !== E_OPEN || s.room[n] !== s.room[c] || s.floorH[n] !== f) return false; on++; }
    return on > 1 && !s.props.some((p) => Math.hypot(p.x - x, p.z - z) < 0.85 && p.y < f / 100 + 1.9 && p.y > f / 100 - 0.5);
  }
  private rest(l: Way): Left | null {
    const s = this.G.cur.s!, e = l[l.length - 1], c = this.cell(e[0], e[1]); if (c < 0 || !this.room(c)) return null; const x = ((c % s.w) + 0.5) * CELL, z = (((c / s.w) | 0) + 0.5) * CELL, a = along(l, Math.max(0, long(l) - 1.4)), n = (v: number): number => Math.round(v * 100) / 100;
    return { of: this.G.cur, c, x: n(x), y: s.floorH[c] / 100, z: n(z), yaw: (Math.round((Math.atan2(x - a[0], -(z - a[1])) * 180) / Math.PI) + 360) % 360, coat: this.which };
  }
  /** a way that comes from where they cannot see it, leads across what they are looking at, and ends where they cannot see it */
  private across(): Way | null {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, r = this.r, vis = G.vis; if (s.tags.loop || s.tile || s.sun || s.tags.snow || s.tags.film === SENSE || P.size < 0.9 || !p.g!.b.way || (s.tags.attractorRoom !== undefined && s.room[G.cell] === s.tags.attractorRoom) || (s.tags.tier !== undefined && s.room[G.cell] === s.tags.tier)) return null;
    const V = this.all(), f0 = P.y * 100, good = (c: number): boolean => s.open[c] === 1 && !s.wet[c] && Math.abs(s.floorH[c] - f0) < 90, rim: number[] = [];
    for (let i = 0; i < vis.n; i++) { const c = vis.list[i], X = c % s.w, Z = (c / s.w) | 0, x = (X + 0.5) * CELL, z = (Z + 0.5) * CELL, d = Math.hypot(x - P.x, z - P.z); if (d < 7.5 || d > 21 || this.aside(x, z) > 0.5 || !good(c)) continue; for (let k = 0; k < 4; k++) { const n = c + DX[k] + DZ[k] * s.w; if (isOpen(s, X + DX[k], Z + DZ[k]) && !V.has(n) && good(n)) { rim.push(n); break; } } }
    if (!rim.length) return null; const n = r.pick(rim), f = spread(p, ((n % s.w) + 0.5) * CELL, (((n / s.w) | 0) + 0.5) * CELL, 12, good), at = (k: number): number => ((((k / f.w) | 0) / 6) | 0) * s.w + (((k % f.w) / 6) | 0), ends = f.list.filter((k) => { const d = f.far[k] / 50; return d > 3.4 && d < 11 && !V.has(at(k)); }); if (!ends.length) return null;
    const roomy = new Map<number, boolean>(), stand = ends.filter((k) => { const c = at(k); let q = roomy.get(c); if (q === undefined) roomy.set(c, (q = this.room(c))); return q; }); let best: Way | null = null, most = 0; const here = G.others.light(P.x, P.z), dim = Math.max(0.24, (here[0] + here[1] + here[2]) * 0.35);
    for (let i = 0; i < 6; i++) {
      const k = r.pick(stand.length && i < 5 ? stand : ends), l = route(p, f, k), L = long(l), e = l[l.length - 1]; if (l.length < 2 || [l[0], e].some((q) => this.any(q[0], q[1], V) || this.any(q[0], q[1], vis))) continue; let seen = 0, dark = 0, near = 99;
      for (let q = 0; q <= L; q += 0.3) { const [x, z] = along(l, q); near = Math.min(near, Math.hypot(x - P.x, z - P.z)); if (!this.bare(x, z)) continue; seen += 0.3; const e = G.others.light(x, z); if (e[0] + e[1] + e[2] < dim) dark += 0.3; }
      if (near > 7 && seen - dark >= 1.5 && dark < seen * 0.5 && Math.min(seen, 6) + (i < 5 ? 2 : 0) > most) { most = Math.min(seen, 6) + (i < 5 ? 2 : 0); best = l; }
    }
    return best;
  }
  /** they can still be seen where they wanted to go, so they go on to where they cannot */
  private on(o: Wearer): Way | null {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, V = this.all(), f = spread(p, o.w.x, o.w.z, 16), S = 6; let b = -1, bd = 1e9;
    for (const k of f.list) { const X = k % f.w, Z = (k / f.w) | 0; if (V.has(((Z / S) | 0) * s.w + ((X / S) | 0)) || [V, G.vis].some((q) => this.any((X + 0.5) * GRAIN, (Z + 0.5) * GRAIN, q))) continue; const d = f.far[k] / 50 + Math.max(0, 5 - Math.hypot((X + 0.5) * GRAIN - P.x, (Z + 0.5) * GRAIN - P.z)) * 3; if (d < bd) { bd = d; b = k; } } if (b < 0) return null; const l = route(p, f, b); return l.length > 1 ? l : null;
  }

  update(dt: number): void {
    const G = this.G, s = G.cur.s!, P = G.P; if (this.left && (this.left.of !== G.cur || (!this.who && (G.vis.has(this.left.c) || G.time > this.until)))) this.left = null; // they have looked there, and there was nothing
    if ((this.look -= dt) <= 0) { this.look = 0.25; for (const p of s.props) { if (p.type !== 'coatstand' || !(p.p.v || p.p.back)) continue; const d = Math.hypot(p.x - P.x, p.z - P.z), c = this.cell(p.x, p.z); if (d > 9 || c < 0 || !G.vis.has(c) || this.aside(p.x, p.z) > 0.55) continue; const id = `${G.cur.spec.seed}:${p.x}:${p.z}`; if (p.p.back) { if (d < 4.5) { this.which = 0; this.left = null; } } else if (!this.which && !this.known.has(id)) { this.known.add(id); this.which = Math.max(0, COATS.indexOf(Number(p.p.c))) + 1; this.due = G.time + lerp(90, 35, this.dial) * this.r.range(0.7, 1.4); } } }
    const o = this.who; if (!o) {
      if (!this.which || G.time < this.due || (this.scan -= dt) > 0) return; this.scan = 0.4; if (G.others.list.some((q) => q.veil > 0) || G.lift.folk().length || G.showsElsewhere()) return; /* one at a time */ const l = this.across(); if (!l) return;
      this.who = { w: start(l, Math.atan2(l[1][0] - l[0][0], -(l[1][1] - l[0][1])), this.r.next() * 6), age: 0, seen: 0, out: false, next: 0, light: G.others.light(l[0][0], l[0][1]), veil: 1 }; this.left = this.rest(l); G.wait(25); return;
    }
    const was = Math.floor(o.w.phase / Math.PI), d0 = Math.hypot(o.w.x - P.x, o.w.z - P.z), more = go(o.w, dt, lerp(1.7, 0.9, clamp((d0 - 3) / 3.5, 0, 1))), { x, z } = o.w, k = 1 - Math.exp(-dt * 3); o.age += dt; o.light = G.others.light(x, z).map((v, i) => o.light[i] + (v - o.light[i]) * k);
    if (Math.floor(o.w.phase / Math.PI) !== was) this.heard.push({ x, y: floorAt(s, this.cell(x, z), x, z) / 100, z }); if (this.heard.length > 8) this.heard.shift();
    const vis = this.any(x, z, G.vis); if (vis) o.out = true; if (this.bare(x, z)) { o.seen += dt; this.met += dt; } o.veil = Math.min(o.veil, clamp((d0 - 1.1) / 1.2, 0, 1)); if (o.veil <= 0) { this.left = null; return this.gone(); }
    if (!vis && (o.out || !more) && (o.next -= dt) <= 0) { o.next = 0.15; if (!this.any(x, z, this.all())) return this.gone(); } // once they are out of sight they are nowhere
    if (more || (vis && o.next > 0.5)) return; const l = this.on(o); if (l) { o.w = { ...start(l, o.w.yaw, o.w.phase), v: o.w.v, step: o.w.step }; this.left = this.rest(l); } else o.next = 1; // no way out of here. They stay where they are until nobody looks
  }
}
