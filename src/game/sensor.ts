/**
 * THE LIGHT GOES ON FOR WHOEVER MOVES. In some halls (gen/doze.ts) every lamp has an eye. Through the door there is only black. Whoever walks in there takes an island of light along: it goes on in front of them, a moment too late if they
 * run, and behind them it goes out again. Whoever stands still is taken for nobody after a while. It does not matter that they look around.
 */
import { Iso, isoPX, isoPZ } from '../core/iso.ts';
import { clamp, damp, hex, lerp } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { EYE as SENSOR, TUBE } from '../gen/doze.ts';
import { LIGHT_COLORS } from '../gen/props_fixtures.ts';
import { SPAN, type Sense, reach } from '../render/sense.ts';
import { CELL, Sheet } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** what light that is not steady looks like in there: as in the lamp, but as bright as it is on the average */
export const SENSED: number[] = (() => { const k = hex(LIGHT_COLORS[TUBE]), m = (k[0] + k[1] + k[2]) / 3; return k.map((v) => v / m); })();
/** for how long (s) a lamp believes that somebody is still there, and how far (m) it can see */
export const STAY = 7, SEES = 6.4;
/** the lamps of one place: where the one with the number 0, 0 is, how far it is to the next ones (m), how high they hang above the floor, and which of them there are. Without an end the numbers start again after nx, nz */
interface Grid { ox: number; oz: number; px: number; pz: number; y: number; h: number; nx: number; nz: number; own: Set<number>; room: number; seed: number }
interface Lamp { i: number; j: number; on: boolean; /** since it went on, or off */ t: number; /** how much longer it stays on */ left: number; /** it has seen somebody, and needs a moment. Below 0: it has not */ wait: number; /** how slow it is */ slow: number; /** how bright, 0..1 */ v: number }
const key = (i: number, j: number): number => (j + 2048) * 4096 + i + 2048, mod = (a: number, n: number): number => ((a % n) + n) % n;
/** a tube that is switched on */
const strike = (t: number): number => (t < 0.05 ? 0.55 : t < 0.13 ? 0 : t < 0.2 ? 0.45 : t < 0.31 ? 0.04 : t < 0.36 ? 0.8 : t < 0.42 ? 0.25 : Math.min(1, 0.88 + (t - 0.42) * 0.06));

export class Sensor {
  dial = 0.5; /** what there is to hear: on, off. v: how loud */ heard: { k: 'on' | 'off'; x: number; y: number; z: number; v: number }[] = [];
  private lamps = new Map<number, Lamp>(); private grids = new WeakMap<Sheet, { q: Grid | null }>(); private r: RNG; private on = new Uint32Array((SPAN * SPAN) / 4); private isle = new Float32Array(8); private me = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  grid(s: Sheet | null | undefined): Grid | null {
    if (!s || s.tags.film !== SENSOR) return null; let e = this.grids.get(s); if (e) return e.q; const R = s.rooms.find((q) => q.hall?.sense), L = R?.light, l = s.props.filter((p) => p.p.fl === SENSOR); e = { q: null }; this.grids.set(s, e); if (!R || !L || !l.length) return null;
    const px = L.px * CELL, pz = L.pz * CELL, t = s.tile, q: Grid = { ox: (L.ox + 0.5) * CELL, oz: (L.oz + 0.5) * CELL, px, pz, y: l[0].y, h: Math.max(2, l[0].y - R.floor / 100 - Number(l[0].p.drop ?? 0)), nx: t ? Math.round((t.w * CELL) / px) : 0, nz: t ? Math.round((t.h * CELL) / pz) : 0, own: new Set(), room: R.id, seed: R.hall!.seed };
    for (const p of l) { const i = Math.round((p.x - q.ox) / px), j = Math.round((p.z - q.oz) / pz); q.own.add(q.nx ? key(mod(i, q.nx), mod(j, q.nz)) : key(i, j)); } return (e.q = q);
  }
  private has(q: Grid, i: number, j: number): boolean { return q.own.has(q.nx ? key(mod(i, q.nx), mod(j, q.nz)) : key(i, j)); }
  private level(q: Grid, i: number, j: number): number { return this.has(q, i, j) ? this.lamps.get(key(i, j))?.v ?? 0 : -1; }
  /** are they in such a hall? */
  get inside(): boolean { const G = this.G, q = this.grid(G.cur.s); return !!q && G.cur.s!.room[G.cell] === q.room; }
  /** how much of the light there is at the moment that there could be, 0..1 */
  at(x: number, z: number): number { const q = this.grid(this.G.cur.s); return q ? reach(x, z, { grid: [q.ox, q.oz, q.px, q.pz], isle: this.isle }, (i, j) => this.level(q, i, j)) : 1; }

  /** Is there anything in view that such lamps could shine on? Then it matters which of them are on */
  private view(): boolean { const G = this.G, s = G.cur.s!, t = s.tile, f = G.cur.g!.b.floorLight; for (let i = 0; i < G.vis.n; i++) { let c = G.vis.list[i]; if (t) c = (t.z + mod(((c / s.w) | 0) - t.z, t.h)) * s.w + t.x + mod((c % s.w) - t.x, t.w); if (f[c * 4 + 3] > 0.02) return true; } return false; }
  /** are they the same lamps over there, only somewhere else? */
  private fits(b: Place, T: Iso): boolean {
    const q = this.grid(this.G.cur.s), w = this.grid(b.s); if (!q || !w || q.seed !== w.seed) return false; const to = (i: number, j: number): boolean => { const x = q.ox + i * q.px, z = q.oz + j * q.pz, u = (isoPX(T, x / CELL, z / CELL) * CELL - w.ox) / w.px, v = (isoPZ(T, x / CELL, z / CELL) * CELL - w.oz) / w.pz; return Math.abs(u - Math.round(u)) < 0.02 && Math.abs(v - Math.round(v)) < 0.02; };
    return to(0, 0) && to(1, 0) && to(0, 1);
  }
  inTheWay(b: Place, T: Iso): boolean { return !!this.grid(this.G.cur.s) && this.view() && !this.fits(b, T); }
  /** they have been taken somewhere else. If it is the same hall, the lamps go on burning */
  moved(T: Iso, a: Place, b: Place): void {
    if (a === b && !T.k && !T.tx && !T.tz) return; const q = this.grid(a.s), w = this.grid(b.s), l = [...this.lamps.values()]; this.lamps.clear(); if (!q || !w || !(a === b || q.seed === w.seed)) return;
    for (const o of l) { const x = q.ox + o.i * q.px, z = q.oz + o.j * q.pz, u = (isoPX(T, x / CELL, z / CELL) * CELL - w.ox) / w.px, v = (isoPZ(T, x / CELL, z / CELL) * CELL - w.oz) / w.pz; if (Math.abs(u - Math.round(u)) > 0.02 || Math.abs(v - Math.round(v)) > 0.02) continue; o.i = Math.round(u); o.j = Math.round(v); if (this.has(w, o.i, o.j)) this.lamps.set(key(o.i, o.j), o); }
  }
  /** somebody moves below them */
  private notice(q: Grid, x: number, z: number, far = Math.max(SEES, 0.8 * Math.hypot(q.px, q.pz)), quick = 1): void {
    const n = Math.ceil(far / q.px), m = Math.ceil(far / q.pz), i0 = Math.round((x - q.ox) / q.px), j0 = Math.round((z - q.oz) / q.pz);
    for (let j = j0 - m; j <= j0 + m; j++) for (let i = i0 - n; i <= i0 + n; i++) {
      if (Math.hypot(q.ox + i * q.px - x, q.oz + j * q.pz - z) > far || !this.has(q, i, j)) continue; const k = key(i, j), o = this.lamps.get(k);
      if (!o) this.lamps.set(k, { i, j, on: false, t: 9, left: 0, wait: this.r.range(0.02, 0.24) / quick, slow: this.r.range(0.75, 1.7), v: 0 }); else if (o.on) o.left = Math.max(o.left, STAY); else if (o.wait < 0) o.wait = this.r.range(0.02, 0.24) / quick;
    }
  }
  update(dt: number): void {
    if (this.heard.length > 24) this.heard.length = 0; const G = this.G, P = G.P, q = this.grid(G.cur.s); if (!q) { if (this.lamps.size) this.lamps.clear(); this.me = 0; return; }
    if (this.inside && Math.hypot(P.vx, P.vz) > 0.35) this.notice(q, P.x, P.z);
    for (const [k, o] of this.lamps) {
      o.t += dt; const x = q.ox + o.i * q.px, z = q.oz + o.j * q.pz;
      if (o.on) { o.left -= dt; o.v = strike(o.t / o.slow); if (o.left < 0) { o.on = false; o.t = 0; o.wait = -1; this.heard.push({ k: 'off', x, y: q.y, z, v: 1 }); } }
      else if (o.wait >= 0) { o.wait -= dt; if (o.wait < 0) { o.on = true; o.t = 0; o.left = STAY; this.heard.push({ k: 'on', x, y: q.y, z, v: 1 }); } }
      else { o.v = 0.2 * Math.exp(-o.t / 0.09); if (o.t > 1) this.lamps.delete(k); }
    }
    this.me = damp(this.me, clamp(this.at(P.x, P.z), 0, 1), 6, dt); void lerp;
  }
  /** what the renderer has to know. was: the light that is still fading comes from such lamps too */
  data(was: boolean): Sense | null {
    const G = this.G, q = this.grid(G.cur.s), g = G.cur.g; if (!q || !g) return null; const P = G.P, bi = Math.round((P.x - q.ox) / q.px) - SPAN / 2, bj = Math.round((P.z - q.oz) / q.pz) - SPAN / 2; this.on.fill(0);
    for (let j = 0, n = 0; j < SPAN; j++) for (let i = 0; i < SPAN; i++, n++) { const v = this.level(q, bi + i, bj + j); this.on[n >> 2] |= (v < 0 ? 255 : Math.round(clamp(v, 0, 1) * 254)) << ((n & 3) * 8); }
    this.isle.set([P.x, P.z, 0.007 * this.me, was ? 1 : 0, P.x, P.z, 0, 1 / (q.h * q.h)]); return { g, grid: [q.ox, q.oz, q.px, q.pz], base: [bi, bj], on: this.on, isle: this.isle };
  }
}
