/**
 * WHO IS ON THE OTHER SIDE. The pool at the bottom of things (world/plunge.ts) has two sides, and from each of them one can see somebody who is on the other.
 *
 * From its edge: somebody sits in the chair down there. They look straight ahead, and after a while they look up. Whoever goes down to them finds the chair the way it has always been.
 * From down there: two legs hang into the water, and they are taken out of it when one comes close. Or somebody stands at the edge and looks in. Whoever looks away and then up again sees two of them, and then four. None of them does anything at all.
 *
 * And whoever comes up is alone. Where somebody has sat the floor is wet. The telephone down there rings for as long as nobody is with it.
 *
 * All of them are kept in cells of the pool and not of the room it is in: it is the same one everywhere, so whoever is there is still there when all the rest has become another place.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body } from '../render/renderer.ts';
import { DEEP, INDEX, LONG, type Plunge as Pool, WIDE, along, outward, pointOf, within } from '../world/plunge.ts';
import { CELL, WATER } from '../world/sheet.ts';
import type { Game } from './game.ts';
import { framed } from './look.ts';
import type { Place } from './world.ts';

const Y = WATER / 100, LOW = -DEEP / 100, HALF_TURN = Math.PI / 2;
/** where the hips of whoever sits in the chair are, and where the telephone is, in cells of the pool */ const CHAIR: [number, number] = [12.617, 3.612], PHONE: [number, number] = [12.55, 2.55];
/** whoever sits at the edge: how far behind it their hips are (m), and how high up their feet would be if they stood where they sit */ const SAT = 0.29, HANG = -0.43;
/** whoever stands there: how far behind it (m), and on what */ const STOOD = 0.2, RIM = 0.022;
/** how many of them there are when one looks up for the first time, for the second, and so on */ const MORE = [1, 2, 4, 7, 11, 16];
/** how near one may come to somebody's legs, and to a telephone that rings (m) */ const SHY = 2.8, CALLED = 2.6;

/** t: since when, seen: for how long they have been looked at, lost: and for how long not any more (s) */
interface Seen { t: number; seen: number; lost: number }
interface Sitter extends Seen { veil: number; turn: number; nod: number; /** when they look up */ due: number }
interface Legs extends Seen { a: number; b: number; /** which way they face: 0 down the steps, 1 to the right of whoever goes down them, and so on */ face: number; /** 0 as long as they sit there, and how long ago they have got up */ up: number; /** how far they have gone since (m) */ gone: number; phase: number; step: number; yaw: number; foot: number }
interface One { a: number; b: number; yaw: number; nod: number; size: number; coat: number }
interface Crowd extends Seen { l: One[]; /** how many of these there are, and how often there have been more */ n: number; k: number; /** for how long they have been seen since then (s) */ now: number }
export interface Splash { k: 'in' | 'out' | 'step' | 'ring'; x: number; y: number; z: number; v: number }

export class Poolside {
  dial = 0.5; /** for how long they have seen somebody in the chair who has seen them, two legs, the first one at the edge, and more than three of those (s). up: they have come too close, call: to the telephone */ met = { chair: 0, feet: 0, up: 0, rim: 0, many: 0, call: 0 };
  heard: Splash[] = []; /** it is ringing */ rings = false;
  chair: Sitter | null = null; legs: Legs | null = null; crowd: Crowd | null = null;
  /** what is going to happen while they are down there, and when (s) */ plan: '' | 'legs' | 'crowd' = ''; due = 0; private last = ''; private t = 0; private blind = 0; private was = false; private scan = 0;
  /** this place: is somebody going to sit there, for how long has the chair been seen without anybody in it, when does it ring and for how much longer (s) */ private here = { seed: -1, sits: false, empty: 0, call: 0, left: 0, next: 0 };
  private r: RNG; constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private get pool(): Pool | undefined { return this.G.cur.s!.plunge; }
  private at(D: Pool, a: number, b: number): [number, number] { return pointOf(D, a, b); }
  /** the same, and so many metres outwards from there */ private off(D: Pool, q: { a: number; b: number; face: number }, m: number): [number, number] { const [x, z] = pointOf(D, q.a, q.b), y = (D.d + q.face) * HALF_TURN; return [x - Math.sin(y) * m, z + Math.cos(y) * m]; }

  /** Do they see that point of it from above? Nothing but the edge can be in the way, and from very far the water is a mirror */
  private through(D: Pool, x: number, y: number, z: number, more = 0.97): boolean { const P = this.G.P, h = P.eye - Y, dx = x - P.camX, dz = z - P.camZ, k = h / (P.eye - y); return h > 0.4 && h / (k * Math.hypot(dx, dz) + 0.01) > 0.17 && within(D, P.camX + dx * k, P.camZ + dz * k) && framed(this.G, x, y, z, more); }
  /** How steeply does one have to look up from down there to see something that is so and so high above the water (m), d away? It is bent towards the middle */
  private bent(d: number, h: number): number { return HALF_TURN - Math.asin(Math.sin(Math.atan2(d, h)) / INDEX); }

  shown(): Body[] {
    const G = this.G, D = this.pool, l: Body[] = []; if (!D) return l; const you = { ...G.others.you(), size: 1, phase: 0, step: 0, nod: 0, arm: 0, turn: 0, veil: 1, on: 3, hang: false, coat: 0 }, q = this.chair, o = this.legs, c = this.crowd;
    if (q && !G.plunge.on) { const [x, z] = this.at(D, ...CHAIR); l.push({ ...you, x, y: LOW, z, yaw: (D.d + 2) * HALF_TURN, sit: 1, turn: q.turn, nod: q.nod, veil: q.veil, light: G.others.light(x, z) }); }
    if (!G.plunge.on) return l;
    if (o) { const k = smooth(0, 0.42, o.up), s = 1 - smooth(0.15, 1, o.up), [x, z] = this.off(D, o, SAT + 0.34 * smooth(0.25, 1, o.up) + o.gone), [i, j] = this.off(D, o, -0.6); l.push({ ...you, x, y: lerp(HANG, RIM, k), z, yaw: (D.d + o.face) * HALF_TURN + o.yaw, sit: s, phase: o.phase, step: o.step, nod: -0.12, veil: clamp((2.5 - o.gone) * 3, 0, 1), light: G.others.light(i, j), bare: true }); }
    if (c) for (const e of c.l.slice(0, c.n)) { const [x, z] = this.at(D, e.a, e.b); l.push({ ...you, x, y: RIM, z, yaw: e.yaw, nod: e.nod, size: e.size, coat: e.coat, light: G.others.light(x, z) }); }
    return l;
  }
  /** whoever sits there does not do so in a place that only looks the same */
  inTheWay(): boolean { const D = this.pool, q = this.chair; if (!D || !q || this.G.plunge.on) return false; const [x, z] = this.at(D, ...CHAIR); return this.through(D, x, LOW + 0.9, z, 1.3); }
  moved(T: Iso, a: Place, b: Place): void { if (this.G.plunge.on && a.s?.plunge && b.s?.plunge) { this.here = { ...this.look(b), empty: 9 }; return; } if (a.spec.seed === b.spec.seed && !T.k && !T.tx && !T.tz) return; this.chair = this.legs = this.crowd = null; this.rings = false; }

  /** what this place has in store for them */
  private look(p: Place): Poolside['here'] { const r = this.r; return { seed: p.spec.seed, sits: r.chance(lerp(0.35, 0.8, this.dial)), empty: 0, call: r.chance(lerp(0.3, 0.7, this.dial)) ? r.range(5, 11) : 1e9, left: r.range(28, 46), next: 0 }; }

  update(dt: number): void {
    const G = this.G, D = this.pool, on = G.plunge.on; if (this.heard.length > 8) this.heard.shift(); if (!D) { this.chair = this.legs = this.crowd = null; this.rings = this.was = false; return; } if (this.here.seed !== G.cur.spec.seed) this.here = this.look(G.cur);
    if (on !== this.was) { this.was = on; if (on) this.under(); else this.dry(D); } if (on) { this.legsOf(D, dt); this.crowdOf(D, dt); } else this.sits(D, dt); this.call(D, dt);
  }
  /** they have gone in. The first time there is enough to look at as it is */
  private under(): void { const r = this.r; this.chair = null; this.t = this.blind = 0; this.plan = !r.chance(lerp(0.5, 0.92, this.dial)) ? '' : this.last === 'legs' ? 'crowd' : this.last === 'crowd' ? 'legs' : r.chance(0.5) ? 'legs' : 'crowd'; this.due = this.G.plunge.met.in < 2 ? r.range(24, 38) : r.range(3, 8); }
  /** and they have come up. There has been somebody, though */
  private dry(D: Pool): void {
    const o = this.legs, G = this.G; if (o && o.seen > 0.4) { const y = (D.d + o.face) * HALF_TURN + Math.PI, sn = Math.sin(y), cs = Math.cos(y); for (let i = 0; i < 6; i++) { const side = i & 1 ? 1 : -1, [x, z] = this.off(D, o, i < 2 ? 0.42 : 0.42 + (i - 1) * 0.56), e = 0.09 * side; G.soles.leave(x + cs * e, z + sn * e, y + 0.08 * side, side, lerp(1, 0.25, i / 5)); } }
    this.legs = this.crowd = null; this.plan = '';
  }

  // ------------------------------------------------------------------ from the edge
  private sits(D: Pool, dt: number): void {
    const G = this.G, P = G.P, e = this.here, [x, z] = this.at(D, ...CHAIR), y = LOW + 1.1, q = this.chair, in_ = this.through(D, x, y, z);
    if (!q) {
      if (in_) { e.empty += dt; return; } if (!e.sits || (e.empty < 0.8 && !G.plunge.met.in) || (this.scan -= dt) > 0) return; this.scan = 0.4; if (P.eye < Y + 1.2 || Math.hypot(P.x - x, P.z - z) > 24 || this.through(D, x, y, z, 1.45) || G.others.list.some((o) => o.veil > 0) || G.lift.folk().length || G.showsElsewhere()) return;
      e.sits = false; this.chair = { t: 0, seen: 0, lost: 0, veil: 1, turn: 0, nod: -0.16, due: this.r.range(1.5, 2.6) }; G.wait(30); return;
    }
    q.t += dt; if (in_ && q.veil > 0.5) { q.seen += dt; q.lost = 0; if (q.seen > q.due + 0.6) this.met.chair += dt; } else q.lost += dt;
    // from the steps one does not see it any more long before one is down there, and neither does whoever has looked away for a moment
    if (P.eye < Y + 0.62 && !within(D, P.x, P.z, 1)) q.veil = 1; else if (P.eye < Y + 0.62) q.veil -= dt * 2.4; if (q.veil <= 0 || (q.seen > q.due + 1.4 && q.lost > 0.7 && !this.through(D, x, y, z, 1.2)) || q.t > 150) { this.chair = null; return; }
    if (q.seen < q.due) return; const dx = P.camX - x, dz = P.camZ - z, to = clamp(wrapPi(Math.atan2(dx, -dz) - (D.d + 2) * HALF_TURN), -1.25, 1.25), k = Math.min(1, (q.seen - q.due) * 1.2); q.turn = damp(q.turn, to, 3.4 * k, dt); q.nod = damp(q.nod, clamp(Math.atan2(P.eye - LOW - 1.27, Math.hypot(dx, dz)), 0, 0.75), 3 * k, dt);
  }

  // ------------------------------------------------------------------ from down there
  private legsOf(D: Pool, dt: number): void {
    const G = this.G, P = G.P, o = this.legs; this.t += dt; this.blind = outward(P.pitch, G.tanV) ? 0 : this.blind + dt;
    if (!o) {
      if (this.plan !== 'legs' || this.t < this.due || (this.scan -= dt) > 0) return; this.scan = 0.3; const l: { a: number; b: number; face: number }[] = []; for (let a = 2.5; a < LONG - 0.7; a += 0.5) l.push({ a, b: 0, face: 1 }, { a, b: WIDE, face: 3 }); for (let b = 1; b < WIDE - 0.9; b += 0.5) l.push({ a: LONG, b, face: 2 });
      const ok = l.filter((q) => { const [x, z] = this.at(D, q.a, q.b), d = Math.hypot(x - P.x, z - P.z); return d > SHY + 0.8 && d < 9 && ![Y, -0.5, 0.4].some((y) => framed(G, x, y, z, 1.4)); }); if (!ok.length) return; const q = this.r.pick(ok), [x, z] = this.at(D, q.a, q.b);
      this.legs = { ...q, t: 0, seen: 0, lost: 0, up: 0, gone: 0, phase: this.r.next() * 6, step: 0.07, yaw: 0, foot: 0 }; this.plan = ''; this.last = 'legs'; this.heard.push({ k: 'in', x, y: Y, z, v: 0.7 }); G.wake.add(...this.off(D, q, -0.12), 0.7); return;
    }
    const [x, z] = this.off(D, o, -0.1), d = Math.hypot(x - P.x, z - P.z), in_ = framed(G, x, -0.28, z, 0.97); o.t += dt; if (in_) { o.seen += dt; o.lost = 0; this.met.feet += dt; } else o.lost += dt;
    if (!o.up) { o.phase += dt * (1.3 + 0.8 * Math.sin(o.t * 0.37)); if (d < SHY) { o.up = 1e-3; if (in_) this.met.up = 1; this.heard.push({ k: 'out', x, y: Y, z, v: 1 }); G.wake.add(x, z, 1.1); } else if (o.seen > 5 && o.lost > 1.5) this.legs = null; return; }
    // they get up, they turn round, and they go
    o.up += dt; o.step = damp(o.step, o.up < 1 ? 0 : 0.4, 7, dt); if (o.up < 0.95) return; o.yaw = Math.min(Math.PI, o.yaw + dt * 3.6); const v = 1.25 * smooth(1.1, 1.9, o.up); o.gone += v * dt; o.phase += v * dt * 4.15; const n = Math.floor(o.phase / Math.PI); if (n !== o.foot) { o.foot = n; const [i, j] = this.off(D, o, SAT + 0.34 + o.gone); this.heard.push({ k: 'step', x: i, y: 0, z: j, v: 0.8 }); } if (o.gone > 2.5) this.legs = null;
  }
  /** every place at the edge where somebody could stand, in the order in which they come: the first one as near as possible */
  private round(D: Pool): One[] {
    const P = this.G.P, r = this.r, e = STOOD / CELL, l: One[] = [], add = (a: number, b: number): void => { l.push({ a, b, yaw: 0, nod: 0, size: r.range(0.94, 1.05), coat: 0 }); }, [pa, pb] = along(D, P.x, P.z), far = new Map<One, number>(); for (let a = 0.7; a < LONG - 0.2; a += 0.76) { add(a + r.range(-0.12, 0.12), -e); add(a + r.range(-0.12, 0.12), WIDE + e); } for (let b = 0.6; b < WIDE - 0.3; b += 0.78) add(LONG + e, b + r.range(-0.12, 0.12));
    for (const q of l) far.set(q, Math.hypot(q.a - pa, q.b - pb) + r.range(0, 1.6)); l.sort((p, q) => far.get(p)! - far.get(q)!); const o = [l[0]], rest = l.slice(1); /* the next ones are not next to each other, as long as there is room */ while (rest.length) { const i = rest.findIndex((q) => o.every((p) => Math.hypot(p.a - q.a, p.b - q.b) > Math.max(0.6, 3.4 - o.length * 0.32))); o.push(...rest.splice(Math.max(0, i), 1)); } o.forEach((q, i) => (q.coat = i ? 1 + r.int(5) : 0)); return o;
  }
  private crowdOf(D: Pool, dt: number): void {
    const G = this.G, P = G.P, c = this.crowd; if (!c) { if (this.plan !== 'crowd' || this.t < this.due || this.blind < 0.6 || P.eye > Y - 0.9) return; this.plan = ''; this.last = 'crowd'; this.crowd = { t: 0, seen: 0, lost: 0, l: this.round(D), n: MORE[0], k: 0, now: 0 }; this.face(D, this.crowd, 1e3); return; }
    c.t += dt; const seen = this.blind ? 0 : c.l.slice(0, c.n).filter((q) => { const [x, z] = this.at(D, q.a, q.b), dx = x - P.camX, dz = z - P.camZ, d = Math.hypot(dx, dz) || 1, e = this.bent(d, 1.1); return framed(G, P.camX + (dx / d) * Math.cos(e), P.eye + Math.sin(e), P.camZ + (dz / d) * Math.cos(e), 0.95); }).length;
    if (seen) { c.seen += dt; c.now += dt; this.met.rim += dt; if (seen > 3) this.met.many += dt; } this.face(D, c, this.blind ? 1e3 : 1.1 * dt);
    if (this.blind > 0.5 && c.now > 0.5) { c.now = 0; if (++c.k < MORE.length) c.n = Math.min(MORE[c.k], c.l.length); else this.crowd = null; /* that was all of them */ }
  }
  /** all of them look at whoever is down there */
  private face(D: Pool, c: Crowd, most: number): void { const P = this.G.P; for (const q of c.l) { const [x, z] = this.at(D, q.a, q.b), dx = P.camX - x, dz = P.camZ - z, to = wrapPi(Math.atan2(dx, -dz) - q.yaw), up = clamp(Math.atan2(P.eye - 1.62 * q.size, Math.hypot(dx, dz)), -0.8, 0) - q.nod; q.yaw = wrapPi(q.yaw + clamp(to, -most, most)); q.nod += clamp(up, -most, most); } }

  // ------------------------------------------------------------------ the telephone
  private call(D: Pool, dt: number): void {
    const G = this.G, P = G.P, e = this.here, [x, z] = this.at(D, ...PHONE), d = Math.hypot(P.x - x, P.z - z, P.eye - LOW - 0.6); if (!this.rings) { if (e.call < 1e8 && !G.plunge.on && within(D, P.x, P.z, 7) && (e.call -= dt) < 0) { this.rings = true; e.next = 0; } return; }
    e.left -= dt; if (d < CALLED) { this.met.call = 1; e.left = 0; } if (e.left <= 0 || (!G.plunge.on && !within(D, P.x, P.z, 14))) { this.rings = false; e.call = 1e9; return; } if ((e.next -= dt) < 0) { e.next = 3.4; this.heard.push({ k: 'ring', x, y: LOW + 0.6, z, v: 1 }); }
  }
}
