/**
 * THE LIGHT GOES ON FOR WHOEVER MOVES. In some halls (gen/doze.ts) every lamp has an eye. Through the door there is only black. Whoever walks in there takes an island of light along: it goes on in front of them, a moment too late if they
 * run, and behind them it goes out again. Whoever stands still is taken for nobody after a while. It does not matter that they look around.
 *
 * And it goes on for others too. There is never anybody to be seen below it: all there is are lamps that say that somebody is there. See Other.
 *
 * Where nothing else shines it is black then, and in the dark one room is like any other: see Director.dark.
 */
import { Iso, isoInv, isoPX, isoPZ } from '../core/iso.ts';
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
export const STAY = 5.5, SEES = 6.4;
/** the lamps of one place: where the one with the number 0, 0 is, how far it is to the next ones (m), how high they hang above the floor, and which of them there are. Without an end the numbers start again after nx, nz */
interface Grid { ox: number; oz: number; px: number; pz: number; y: number; h: number; nx: number; nz: number; own: Set<number>; room: number; seed: number }
interface Lamp { i: number; j: number; on: boolean; /** since it went on, or off */ t: number; /** how much longer it stays on */ left: number; /** how long it will, once it is on */ stay: number; /** it has seen somebody, and needs a moment. Below 0: it has not */ wait: number; /** how slow it is */ slow: number; /** how bright, 0..1 */ v: number }
const key = (i: number, j: number): number => (j + 2048) * 4096 + i + 2048, mod = (a: number, n: number): number => ((a % n) + n) % n;
/** somebody else's lamps. at: 0 it goes where they go, somewhere else in the hall; 1 they have stood still for so long that it comes to have a look, 2 it has got as far as the lamp next to theirs, 3 it is below theirs, 4 it goes on; 5 they have moved, and it runs */
interface Other { at: 0 | 1 | 2 | 3 | 4 | 5; x: number; z: number; /** how it goes along with them: s·P + b. 1: the same way, -1: they come towards each other */ s: 1 | -1; bx: number; bz: number; /** where to */ gx: number; gz: number; t: number; /** how far it has run */ far: number }
/** how fast it goes when it comes to have a look, and how fast when it runs (m/s) */
const COME = 1.35, RUN = 4.6;
/** a tube that is switched on */
export const strike = (t: number): number => (t < 0.05 ? 0.55 : t < 0.13 ? 0 : t < 0.2 ? 0.45 : t < 0.31 ? 0.04 : t < 0.36 ? 0.8 : t < 0.42 ? 0.25 : Math.min(1, 0.88 + (t - 0.42) * 0.06));

export class Sensor {
  dial = 0.5; /** what there is to hear: on, off. v: how loud */ heard: { k: 'on' | 'off'; x: number; y: number; z: number; v: number }[] = [];
  /** for how long they have not moved (s), and for how long there has been nothing at all in view that shines */ still = 0; black = 0; /** how long they have been in this hall (s), and how far they have walked in it (m) */ stay = 0; way = 0; private blind = 0; private due = -1; private look = 0;
  who: Other | null = null; /** for how long they have had it in view (s): lamps that go along with theirs, their own that goes on by itself, that there was nobody when they met, that it runs away */ met = { other: 0, here: 0, meet: 0, ran: 0 };
  private lamps = new Map<number, Lamp>(); private shiny = new WeakMap<Sheet, Uint8Array>(); private grids = new WeakMap<Sheet, { q: Grid | null }>(); private r: RNG; private on = new Uint32Array((SPAN * SPAN) / 4); private isle = new Float32Array(8); /** how bright it is where they are, 0..1 */ me = 0;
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
    if (a === b && !T.k && !T.tx && !T.tz) return; const q = this.grid(a.s), w = this.grid(b.s), l = [...this.lamps.values()], P = this.G.P; this.lamps.clear(); if (!q || !w || !(a === b || q.seed === w.seed)) { this.who = null; this.stay = this.way = this.black = this.blind = 0; this.due = -1; return; }
    const o = this.who; if (o) { const I = isoInv(T), to = (x: number, z: number): [number, number] => [isoPX(T, x / CELL, z / CELL) * CELL, isoPZ(T, x / CELL, z / CELL) * CELL], px = isoPX(I, P.x / CELL, P.z / CELL) * CELL, pz = isoPZ(I, P.x / CELL, P.z / CELL) * CELL, [tx, tz] = to(o.s * px + o.bx, o.s * pz + o.bz); [o.x, o.z] = to(o.x, o.z); [o.gx, o.gz] = to(o.gx, o.gz); o.bx = tx - o.s * P.x; o.bz = tz - o.s * P.z; }
    for (const o of l) { const x = q.ox + o.i * q.px, z = q.oz + o.j * q.pz, u = (isoPX(T, x / CELL, z / CELL) * CELL - w.ox) / w.px, v = (isoPZ(T, x / CELL, z / CELL) * CELL - w.oz) / w.pz; if (Math.abs(u - Math.round(u)) > 0.02 || Math.abs(v - Math.round(v)) > 0.02) continue; o.i = Math.round(u); o.j = Math.round(v); if (this.has(w, o.i, o.j)) this.lamps.set(key(o.i, o.j), o); }
  }
  /** this one has seen somebody, and stays on for so long once they are gone */
  private wake(q: Grid, i: number, j: number, stay = STAY, quick = 1): void {
    if (!this.has(q, i, j)) return; const k = key(i, j), o = this.lamps.get(k), wait = this.r.range(0.02, 0.24) / quick; if (!o) this.lamps.set(k, { i, j, on: false, t: 9, left: 0, stay, wait, slow: this.r.range(0.75, 1.7) / quick, v: 0 }); else if (o.on) o.left = Math.max(o.left, stay); else { o.stay = Math.max(o.wait < 0 ? 0 : o.stay, stay); if (o.wait < 0) o.wait = wait; }
  }
  /** somebody moves below them */
  private notice(q: Grid, x: number, z: number): void {
    const far = Math.max(SEES, 0.8 * Math.hypot(q.px, q.pz));
    const n = Math.ceil(far / q.px), m = Math.ceil(far / q.pz), i0 = Math.round((x - q.ox) / q.px), j0 = Math.round((z - q.oz) / q.pz);
    for (let j = j0 - m; j <= j0 + m; j++) for (let i = i0 - n; i <= i0 + n; i++) {
      if (Math.hypot(q.ox + i * q.px - x, q.oz + j * q.pz - z) < far) this.wake(q, i, j);
    }
  }
  /** the lamp closest to that */
  private above(q: Grid, x: number, z: number): [number, number] | null { const i0 = Math.round((x - q.ox) / q.px), j0 = Math.round((z - q.oz) / q.pz); let b: [number, number] | null = null, bd = 1.1 * Math.max(q.px, q.pz); for (let j = j0 - 1; j < j0 + 2; j++) for (let i = i0 - 1; i < i0 + 2; i++) { const d = Math.hypot(q.ox + i * q.px - x, q.oz + j * q.pz - z); if (d < bd && this.has(q, i, j)) { bd = d; b = [i, j]; } } return b; }
  /** somebody goes from here to there, and it is only ever the lamp above them that goes on */
  private pass(q: Grid, o: Other, dt: number, v: number): boolean { const x = o.gx - o.x, z = o.gz - o.z, d = Math.hypot(x, z), k = Math.min(1, (v * dt) / Math.max(1e-6, d)), l = this.above(q, o.x, o.z); o.x += x * k; o.z += z * k; o.far += d * k; if (l) this.wake(q, l[0], l[1], (0.75 * Math.max(q.px, q.pz)) / v, v > 3 ? 3 : 1.4); return d < 0.05; }

  // ---------------------------------------------------------------- what is in view
  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  /** is that place on the floor in view, and not just at the edge of it? */
  private seen(x: number, z: number, wide = 0.8): boolean { const G = this.G, P = G.P, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1, c = this.cell(x, z); return c >= 0 && G.vis.has(c) && Math.acos(clamp((dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw)) / d, -1, 1)) < wide * Math.atan(G.tanV * G.aspect); }
  /** one can walk from here to there without leaving the hall */
  private along(q: Grid, x: number, z: number, u: number, v: number): boolean { const s = this.G.cur.s!, d = Math.hypot(u - x, v - z), n = Math.ceil(d / 0.6); for (let k = 0; k <= n; k++) { const c = this.cell(x + ((u - x) * k) / n, z + ((v - z) * k) / n); if (c < 0 || s.room[c] !== q.room) return false; } return true; }
  /** nothing in view shines by itself, and nothing is lit by anything but such lamps. (What lies further off than this is not much more than a shimmer) */
  bare(): boolean {
    const G = this.G, s = G.cur.s!, b = G.cur.g!.b, t = s.tile, f = b.floorLight; let S = this.shiny.get(s); if (!S) { S = new Uint8Array(s.w * s.h); for (const m of b.propMeshes) if (m.shines) for (const c of m.cells) S[c] = 1; this.shiny.set(s, S); }
    for (let i = 0; i < G.vis.n; i++) { let c = G.vis.list[i]; if (t) c = (t.z + mod(((c / s.w) | 0) - t.z, t.h)) * s.w + t.x + mod((c % s.w) - t.x, t.w); if (S[c] || f[c * 4] + f[c * 4 + 1] + f[c * 4 + 2] > 0.03) return false; } return true;
  }
  /** the lamps have lost them, for so many seconds. The one above them is the last to go out */
  lose(sec: number): void { const q = this.grid(this.G.cur.s), P = this.G.P; if (!q) return; this.blind = sec; this.who = null; for (const o of this.lamps.values()) { const d = Math.hypot(q.ox + o.i * q.px - P.x, q.oz + o.j * q.pz - P.z); o.left = Math.min(o.left, clamp(1.3 - d * 0.11, 0.05, 1.3) + this.r.range(0, 0.15)); if (!o.on) o.wait = -1; } }
  get lost(): boolean { return this.blind > 0; }
  /** something is going on in here that wants to be seen */
  get busy(): boolean { return this.blind > 0 || (!!this.who && this.who.at > 0); }

  // ---------------------------------------------------------------- what else it goes on for
  /** Somewhere in view another lamp goes on. In a hall without an end that is where somebody would be who stands where they stand; in any other it is on the opposite side, as far away from the middle as they are */
  private begin(q: Grid): void {
    const G = this.G, P = G.P, t = G.cur.s!.tile, go = (x: number, z: number, s: 1 | -1): boolean => { const l = this.above(q, x, z); if (!l || !this.seen(q.ox + l[0] * q.px, q.oz + l[1] * q.pz)) return false; this.who = { at: 0, x, z, s, bx: x - s * P.x, bz: z - s * P.z, gx: x, gz: z, t: 0, far: 0 }; return true; };
    if (t) { const l: [number, number, number][] = []; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (i || j) { const x = i * t.w * CELL, z = j * t.h * CELL; l.push([Math.hypot(x, z) * (2 - (x * Math.sin(P.yaw) - z * Math.cos(P.yaw)) / Math.hypot(x, z)), P.x + x, P.z + z]); } l.sort((a, b) => a[0] - b[0]); for (const [, x, z] of l) if (go(x, z, 1)) return; }
    else { let x = 0, z = 0; for (const k of q.own) { x += q.ox + ((k % 4096) - 2048) * q.px; z += q.oz + (Math.floor(k / 4096) - 2048) * q.pz; } x = (2 * x) / q.own.size - P.x; z = (2 * z) / q.own.size - P.z; const c = this.cell(x, z); if (Math.hypot(x - P.x, z - P.z) > 15 && c >= 0 && G.cur.s!.room[c] === q.room && go(x, z, -1)) return; if (this.stay < this.due + 12) return; }
    // or just over there
    const far = Math.ceil(38 / Math.min(q.px, q.pz)), i0 = Math.round((P.x - q.ox) / q.px), j0 = Math.round((P.z - q.oz) / q.pz), l: [number, number][] = []; for (let j = j0 - far; j <= j0 + far; j++) for (let i = i0 - far; i <= i0 + far; i++) { const x = q.ox + i * q.px, z = q.oz + j * q.pz, d = Math.hypot(x - P.x, z - P.z); if (d > 18 && d < 40 && this.has(q, i, j) && this.seen(x, z, 0.6)) l.push([x, z]); }
    if (l.length) { const [x, z] = this.r.pick(l); go(x, z, 1); }
  }
  /** which way it runs: away from them, but not right into a wall, and rather where they can see it. a: straight away from them */
  private away(q: Grid, o: Other, a: number): number {
    const s = this.G.cur.s!; let best = -1e9, to = a; for (let k = -5; k < 6; k++) { const b = a + k * 0.24; let n = 0; for (let r = 2; r < 32; r += 2) { const x = o.x + Math.sin(b) * r, z = o.z - Math.cos(b) * r, c = this.cell(x, z); if (c < 0 || s.room[c] !== q.room) break; n += this.seen(x, z, 0.85) ? 1 : 0.15; } n -= Math.abs(k) * 0.35; if (n > best) { best = n; to = b; } } return to;
  }
  private over(): void { this.who = null; this.due = this.stay + lerp(120, 45, this.dial); }
  private other(q: Grid, dt: number, moves: boolean): void {
    const G = this.G, P = G.P, D = Math.max(q.px, q.pz); let o = this.who;
    if (!o) { if (this.due < 0) this.due = lerp(30, 9, this.dial) * this.r.range(0.8, 1.3); if (!moves || this.blind > 0 || !this.inside || this.stay < this.due || this.way < 12 || (this.look -= dt) > 0) return; this.look = 0.3; this.begin(q); return; }
    o.t += dt; const d = Math.hypot(o.x - P.x, o.z - P.z), see = (this.lamps.size > 0 && ((): boolean => { const l = this.above(q, o.x, o.z); return !!l && this.level(q, l[0], l[1]) > 0.3 && this.seen(q.ox + l[0] * q.px, q.oz + l[1] * q.pz); })());
    if (o.at === 0) {
      const x = o.s * P.x + o.bx, z = o.s * P.z + o.bz, a = o.x, b = o.z; o.x = damp(o.x, x, 3, dt); o.z = damp(o.z, z, 3, dt); const on = Math.hypot(o.x - a, o.z - b) > 0.3 * dt ? this.above(q, o.x, o.z) : null; if (on) this.wake(q, on[0], on[1], 3.4); if (see) this.met.other += dt;
      if (o.s < 0 && d < 0.9 * D) { if (this.met.other > 0.5) this.met.meet++; this.over(); return; } // and there they meet
      if (this.still < STAY + 2.5 || this.black < 1.5 && this.me > 0.02 || (this.look -= dt) > 0) return; this.look = 0.5;
      // they stand there in the dark, and somebody over there begins to walk
      const mine = this.above(q, P.x, P.z); if (!mine) return; const mx = q.ox + mine[0] * q.px, mz = q.oz + mine[1] * q.pz, l: [number, number][] = [], far = Math.ceil(28 / Math.min(q.px, q.pz)), fits = (u: number, v: number): boolean => { const k = Math.hypot(u - P.x, v - P.z); return k > 11 && k < 28 && this.seen(u, v, 0.7) && this.along(q, u, v, mx, mz); };
      if (fits(o.x, o.z)) l.push([o.x, o.z]); else for (let j = mine[1] - far; j <= mine[1] + far; j++) for (let i = mine[0] - far; i <= mine[0] + far; i++) if (this.has(q, i, j) && fits(q.ox + i * q.px, q.oz + j * q.pz)) l.push([q.ox + i * q.px, q.oz + j * q.pz]);
      if (!l.length) return; [o.x, o.z] = this.r.pick(l); const k = Math.hypot(o.x - mx, o.z - mz), next = this.above(q, mx + ((o.x - mx) / k) * D, mz + ((o.z - mz) / k) * D); if (!next || (next[0] === mine[0] && next[1] === mine[1])) return; o.gx = q.ox + next[0] * q.px; o.gz = q.oz + next[1] * q.pz; o.at = 1; o.t = o.far = 0; return;
    }
    if (o.at < 5 && moves) { // it had taken them for nobody
      if (d > 16) { o.at = 0; o.s = 1; o.bx = o.x - P.x; o.bz = o.z - P.z; return; } const a = this.away(q, o, d > 1 ? Math.atan2(o.x - P.x, -(o.z - P.z)) : P.yaw); o.at = 5; o.t = o.far = 0; o.gx = o.x + Math.sin(a) * 60; o.gz = o.z - Math.cos(a) * 60;
    }
    if (o.at === 1) { if (this.pass(q, o, dt, d > 13 ? 1.9 : COME)) { o.at = 2; o.t = 0; } }
    else if (o.at === 2) { this.pass(q, o, dt, COME); if (o.t > 4.5) { const l = this.above(q, P.x, P.z); if (!l) { this.over(); return; } o.at = 3; o.t = o.far = 0; o.gx = q.ox + l[0] * q.px; o.gz = q.oz + l[1] * q.pz; } }
    else if (o.at === 3) { const x = o.gx - o.x, z = o.gz - o.z, k = Math.hypot(x, z); if (k > 0.3) { o.bx = x / k; o.bz = z / k; } if (this.pass(q, o, dt, COME)) { this.met.here += dt; this.notice(q, P.x, P.z); /* all of the light that is theirs. They have not moved */ } else o.t = 0; if (o.t > 3.5) { o.at = 4; o.t = o.far = 0; o.gx = o.x + o.bx * 32; o.gz = o.z + o.bz * 32; } }
    else { if (o.at === 5 && see) this.met.ran += dt; const c = this.cell(o.x, o.z); if (this.pass(q, o, dt, o.at === 5 ? RUN : COME) || c < 0 || G.cur.s!.room[c] !== q.room || o.far > 45) this.over(); }
  }
  update(dt: number): void {
    if (this.heard.length > 24) this.heard.length = 0; const G = this.G, P = G.P, q = this.grid(G.cur.s), v = Math.hypot(P.vx, P.vz), moves = v > 0.35; if (!q) { if (this.lamps.size) this.lamps.clear(); this.me = this.black = this.still = this.blind = 0; this.who = null; return; }
    this.still = moves ? 0 : this.still + dt; if (this.blind > 0) this.blind -= dt; if (this.inside) { this.stay += dt; this.way += v * dt; if (moves && this.blind <= 0) this.notice(q, P.x, P.z); } if (!G.demo) this.other(q, dt, moves);
    for (const [k, o] of this.lamps) {
      o.t += dt; const x = q.ox + o.i * q.px, z = q.oz + o.j * q.pz;
      if (o.on) { o.left -= dt; o.v = strike(o.t / o.slow); if (o.left < 0) { o.on = false; o.t = 0; o.wait = -1; this.heard.push({ k: 'off', x, y: q.y, z, v: 1 }); } }
      else if (o.wait >= 0) { o.wait -= dt; if (o.wait < 0) { o.on = true; o.t = 0; o.left = o.stay; this.heard.push({ k: 'on', x, y: q.y, z, v: 1 }); } }
      else { o.v = 0.2 * Math.exp(-o.t / 0.09); if (o.t > 1) this.lamps.delete(k); }
    }
    this.me = damp(this.me, clamp(this.at(P.x, P.z), 0, 1), 6, dt); let out = this.inside && this.me < 0.02; if (out) for (const o of this.lamps.values()) if (o.v > 0.01) out = false; this.black = out && this.bare() ? this.black + dt : 0;
  }
  /** what the renderer has to know. was: the light that is still fading comes from such lamps too */
  data(was: boolean): Sense | null {
    const G = this.G, q = this.grid(G.cur.s), g = G.cur.g; if (!q || !g) return null; const P = G.P, bi = Math.round((P.x - q.ox) / q.px) - SPAN / 2, bj = Math.round((P.z - q.oz) / q.pz) - SPAN / 2; this.on.fill(0);
    for (let j = 0, n = 0; j < SPAN; j++) for (let i = 0; i < SPAN; i++, n++) { const v = this.level(q, bi + i, bj + j); this.on[n >> 2] |= (v < 0 ? 255 : Math.round(clamp(v, 0, 1) * 254)) << ((n & 3) * 8); }
    this.isle.set([P.x, P.z, 0.007 * this.me, was ? 1 : 0, P.x, P.z, 0, 1 / (q.h * q.h)]); return { g, grid: [q.ox, q.oz, q.px, q.pz], base: [bi, bj], on: this.on, isle: this.isle };
  }
}
