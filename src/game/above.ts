/**
 * EVERYBODY ELSE. The hall with half a sun in it has a mirror for a ceiling (render/foil.ts). Whoever looks up in there sees the hall from above, and people who lie all over its floor and look up. On the floor there is nobody.
 * There is one who is not in the mirror, and that is whoever is playing.
 *
 * They do nothing. Now and then somebody turns their head, and somebody may wave. But when one has looked somewhere else for a moment and looks up again, all of them have moved: they lie in rings now, with their heads to the
 * middle, and the middle is where one stands. One after the other they reach for it. After that they have gone home. There is only one left up there, on their feet, very small, and that one is new.
 *
 * None of this can be seen anywhere but in the mirror. Nobody comes or goes while it shows the place where they lie, and as long as it does nobody is taken anywhere else.
 */
import { Iso, isoPX, isoPZ } from '../core/iso.ts';
import { TAU, clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body } from '../render/renderer.ts';
import { CELL, E_WALL, getEdge } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** x, z: where their hips are. yaw: away from where their head is */
interface Lying { x: number; z: number; yaw: number; size: number; dress: number; arms: number; legs: number; nod: number; /** how they turn their head */ w: number; at: number; /** which hand they raise, from when on, and how far it is up. Half way it points at the mirror, all the way it lies on the floor beyond their head */ hand: number; late: number; up: number; light: number[] }
/** how far the middle of their head is from their hips, and what they take up beyond both (m) */
const HEAD = 0.75, TALL = 0.98;

export class Above {
  /** for how long (s) they have seen everybody, somebody who waves, all of them around the middle, and themselves */
  met = { crowd: 0, wave: 0, ring: 0, you: 0 }; dial = 0.5;
  /** how much of their talking there is to hear, 0..1 */ loud = 0; /** and of their breathing, when it is only that */ hush = 0;
  /** 0 they lie where they like, 1 around whoever is playing, 2 there is only one, 3 there is nobody */
  act = 0; who: Lying[] = []; /** how many of them are to be seen just now */ seen = 0;
  /** for how long this has been seen, since when it has not been, and how far that one has raised a hand */
  private had = 0; private away = 0; private reach = 0; private of: Place | null = null; private out = 0; private wave = -1; private due = 0; private doors: [number, number][] = []; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** are they in the hall? */
  get inside(): boolean { const b = this.G.cur.s?.sun?.box, P = this.G.P; return !!b && P.x > b[0] && P.x < b[2] && P.z > b[1] && P.z < b[3]; }
  /** Does the mirror show them what lies there? wide: how much of it is meant (m) */
  sees(x: number, z: number, wide = TALL, high = 0.15): boolean {
    const G = this.G, s = G.cur.s!, q = G.pose(), H = s.sun!.y, dx = x - q.x, dy = 2 * H - high - q.y, dz = z - q.z, sy = Math.sin(q.yaw), cy = Math.cos(q.yaw), sp = Math.sin(q.pitch), cp = Math.cos(q.pitch), deep = (dx * sy - dz * cy) * cp + dy * sp; if (deep < 0.3) return false;
    if (Math.abs(dx * cy + dz * sy) > deep * G.tanV * G.aspect + wide || Math.abs(dy * cp - (dx * sy - dz * cy) * sp) > deep * G.tanV + wide) return false; const t = (H - q.y) / dy, X = Math.floor((q.x + dx * t) / CELL), Z = Math.floor((q.z + dz * t) / CELL); return X >= 0 && Z >= 0 && X < s.w && Z < s.h && G.vis.has(Z * s.w + X);
  }
  private any(): boolean { return this.act > 1 ? this.act === 2 && this.sees(this.G.P.x, this.G.P.z, 0.7, 0.9) : this.who.some((o) => this.sees(o.x, o.z)); }
  inTheWay(): boolean { return !!this.G.cur.s?.sun && this.any(); }
  /** the same hall somewhere else is still the same hall */
  moved(T: Iso, a: Place, b: Place): void {
    const A = a.s?.sun, B = b.s?.sun; if (a === b) return; if (!A || !B || this.of !== a || Math.hypot(isoPX(T, A.x / CELL, A.z / CELL) * CELL - B.x, isoPZ(T, A.x / CELL, A.z / CELL) * CELL - B.z) > 0.05) return;
    this.of = b; this.doors = this.ways(b); for (const o of this.who) { const x = isoPX(T, o.x / CELL, o.z / CELL) * CELL; o.z = isoPZ(T, o.x / CELL, o.z / CELL) * CELL; o.x = x; o.yaw += (T.k * Math.PI) / 2; }
  }
  shown(): Body[] {
    const G = this.G, s = G.cur.s; if (!s?.sun || this.of !== G.cur) return []; if (this.act === 2) return this.inside ? [{ ...G.others.you(), arm: this.reach, on: 2 }] : []; if (this.act > 2) return [];
    return this.who.map((o) => ({ x: o.x, y: 0, z: o.z, yaw: o.yaw, size: o.size, phase: 0, step: 0, nod: o.nod, turn: 0.42 * Math.sin(G.time * o.w + o.at) ** 3, arm: o.hand * o.up, lie: [o.arms + 0.05 * Math.sin(G.time * 0.21 + o.at), o.legs], dress: o.dress, veil: 1, light: o.light, on: 2 }));
  }

  /** the middle of every cell from which one can go out */
  private ways(p: Place): [number, number][] { const s = p.s!, b = s.sun!.box, o: [number, number][] = []; for (let Z = Math.floor(b[1] / CELL); Z * CELL < b[3]; Z++) for (let X = Math.floor(b[0] / CELL); X * CELL < b[2]; X++) { const c = Z * s.w + X; for (let d = 0; d < 4; d++) { const n = c + [-s.w, 1, s.w, -1][d]; if (s.open[c] && s.open[n] && s.room[n] !== s.room[c] && getEdge(s, X, Z, d) !== E_WALL) o.push([(X + 0.5) * CELL, (Z + 0.5) * CELL]); } } return o; }
  /** could somebody lie there? Not on anybody else, not half in a wall, and not in the way of those who come in */
  private fits(x: number, z: number, yaw: number, l: Lying[]): boolean {
    const b = this.G.cur.s!.sun!.box, dx = -Math.sin(yaw), dz = Math.cos(yaw), at = (t: number): [number, number] => [x + dx * t, z + dz * t]; for (const t of [-TALL, TALL]) { const [X, Z] = at(t); if (X < b[0] + 0.3 || Z < b[1] + 0.3 || X > b[2] - 0.3 || Z > b[3] - 0.3) return false; }
    if (this.doors.some(([X, Z]) => Math.hypot(x - X, z - Z) < 1.9)) return false; const mine = [-0.75, -0.25, 0.25, 0.75].map(at); return l.every((o) => Math.hypot(o.x - x, o.z - z) > 2.1 || [-0.75, -0.25, 0.25, 0.75].every((t) => mine.every(([X, Z]) => Math.hypot(o.x - Math.sin(o.yaw) * t - X, o.z + Math.cos(o.yaw) * t - Z) > 0.56)));
  }
  private somebody(x: number, z: number, yaw: number): Lying { const r = this.r; return { x, z, yaw, size: r.range(0.93, 1.04), dress: r.irange(1, 40), arms: r.pick([0.1, 0.16, 0.3, 0.5, 0.9, 1.3]) * r.range(0.8, 1.15), legs: r.pick([0.03, 0.06, 0.1, 0.18, 0.32]), nod: r.range(-0.1, 0.18), w: r.range(0.13, 0.31), at: r.range(0, TAU), hand: r.sign(), late: 0, up: 0, light: this.G.others.light(x, z) }; }
  /** by themselves, two by two, or with their heads together. And one wherever somebody has left a jacket on the floor */
  private crowd(): Lying[] {
    const G = this.G, s = G.cur.s!, P = G.P, b = s.sun!.box, r = this.r, l: Lying[] = [], n = Math.round(lerp(22, 32, this.dial)), put = (x: number, z: number, yaw: number): boolean => { if (Math.hypot(x - P.x, z - P.z) < 2.4 || !this.fits(x, z, yaw, l)) return false; l.push(this.somebody(x, z, yaw)); return true; };
    for (const p of s.props) if (p.type === 'rolled') for (let i = 0; i < 9; i++) { const a = r.range(0, TAU); if (put(p.x + Math.sin(a) * HEAD, p.z - Math.cos(a) * HEAD, a)) break; }
    for (let i = 0; i < 400 && l.length < n; i++) {
      const x = r.range(b[0], b[2]), z = r.range(b[1], b[3]), a = r.range(0, TAU), k = r.weighted([[1, 3], [2, 3.4], [3, 1.6], [4, 1]] as const); if (k < 3) { const q = r.range(-0.12, 0.12); if (put(x, z, a) && k === 2) { const o = l[l.length - 1]; if (put(x + Math.cos(a) * 0.66, z + Math.sin(a) * 0.66, a + q)) o.arms = l[l.length - 1].arms = r.pick([0.12, 0.42]); } continue; }
      for (let j = 0; j < k; j++) { const e = a + (j / k) * TAU; put(x + Math.sin(e) * (HEAD + 0.34), z - Math.cos(e) * (HEAD + 0.34), e); }
    } return l;
  }
  /** the same people, all around one spot. Those for whom there is no room any more have gone. False if one could see them get there */
  private ring(x: number, z: number): boolean {
    const l: Lying[] = [], from = this.r.range(0, TAU); let i = 0; for (const [n, q] of [[13, 2.15], [19, 4.35], [27, 6.55]]) for (let j = 0; j < n && i < this.who.length; j++) { const a = from + ((j + (n > 13 ? 0.5 : 0)) / n) * TAU, X = x + Math.sin(a) * q, Z = z - Math.cos(a) * q; if (!this.fits(X, Z, a, l)) continue; const o = this.who[i++]; l.push({ ...o, x: X, z: Z, yaw: a, arms: 0.14, legs: 0.06, nod: 0.12, up: 0, light: this.G.others.light(X, Z) }); }
    if (l.length < 12 || l.some((o) => this.sees(o.x, o.z))) return false; this.spare = [...l, ...this.who.slice(i)]; this.who = l; return true;
  }
  /** everybody, also those who have no room just now */ private spare: Lying[] = [];

  update(dt: number): void {
    const G = this.G, P = G.P, s = G.cur.s!, r = this.r, near2 = (v: number, to: number, k: number): number => { const q = damp(v, to, k, dt); return q < 0.004 && !to ? 0 : q; }; if (!s.sun) { this.of = null; this.seen = 0; this.out += dt; this.loud = near2(this.loud, 0, 6); this.hush = 0; return; }
    if (this.of !== G.cur) { this.of = G.cur; this.doors = this.ways(G.cur); this.away = this.had = this.reach = 0; this.wave = -1; if (this.act && this.out > lerp(120, 40, this.dial)) this.act = 0; this.out = 0; this.who = []; if (this.act < 2) { this.act = 0; this.who = this.crowd(); this.spare = this.who; } this.due = r.range(5, 11); }
    const any = this.any(), near = this.act < 2 ? this.who.filter((o) => this.sees(o.x, o.z, -0.2)) : []; this.seen = this.act === 2 ? +(this.inside && any) : near.length; const look = this.seen > (this.act === 0 ? 3 : this.act === 1 ? 4 : 0); if (look) this.had += dt; this.away = any ? 0 : this.away + dt;
    this.loud = near2(this.loud, this.act === 0 && look ? 1 : 0, this.act === 0 ? 0.9 : 9); this.hush = near2(this.hush, this.act === 1 && look ? 1 : 0, 2);
    if (this.act === 0) {
      if (look) this.met.crowd += dt; const o = this.who[this.wave]; // somebody has seen them
      if (o) { this.due -= dt; o.up += ((this.due > 0 ? 0.47 + 0.07 * Math.sin(this.due * 6.5) : 0) - o.up) * (1 - Math.exp(-dt * 3)); if (o.up > 0.3 && this.sees(o.x, o.z, -0.2)) this.met.wave += dt; if (this.due < -2) { o.up = 0; this.wave = -1; this.due = r.range(14, 30); } }
      else if (look && (this.due -= dt) < 0) { const q = G.pose(), l = near.map((o) => [Math.abs(wrapPi(Math.atan2(o.x - q.x, -(o.z - q.z)) - q.yaw)), o] as const).sort((a, b) => a[0] - b[0]); this.wave = this.who.indexOf(l[Math.min(l.length - 1, r.int(4))][1]); this.due = r.range(3.2, 5); }
      if (this.had > lerp(7, 2.6, this.dial) && this.away > 1.1 && this.inside && this.roomy()) { this.spare = this.who; if (this.around()) { this.act = 1; this.had = 0; this.wave = -1; } }
    } else if (this.act === 1) {
      if (!any && !this.had) { if (Math.hypot(P.x - this.mid[0], P.z - this.mid[1]) > 0.12 && this.inside && this.roomy()) this.around(); } // wherever they go, that is the middle. Until they look
      if (look) this.met.ring += dt; for (const o of this.who) if (this.had > o.late) o.up = Math.min(1, o.up + dt / 2.8); if (this.had > 5 && this.away > 1.1 && !this.sees(P.x, P.z, 0.7, 0.9)) { this.act = 2; this.had = this.reach = 0; this.who = []; }
    } else if (this.act === 2) {
      if (look) this.met.you += dt; this.reach = clamp(this.reach + (this.had > 4.5 ? dt / 3.2 : 0), 0, 1); if (this.had > 9 && this.away > 1.5) { this.act = 3; this.reach = 0; }
    }
  }
  private mid: [number, number] = [0, 0];
  /** is there room around them, on most sides? */
  private roomy(): boolean { const b = this.G.cur.s!.sun!.box, P = this.G.P; return Math.min(P.x - b[0], P.z - b[1], b[2] - P.x, b[3] - P.z) > 2.6; }
  private around(): boolean { const P = this.G.P, was = this.who; this.who = this.spare; if (!this.ring(P.x, P.z)) { this.who = was; return false; } this.mid = [P.x, P.z]; for (const o of this.who) { o.late = this.r.range(1.4, 5.5); o.up = 0; } return true; }
}
