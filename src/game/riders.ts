/**
 * WHO ELSE RIDES IN A LIFT THAT DOES NOT STOP (belt.ts). Mostly there is nobody. But whoever stands in front of it for long enough sees somebody go past. That would be nothing special, if they did not stand in the next cabin as well,
 * and in the one after that.
 *
 * Whoever rides in it themselves sees only the floors. On one of them somebody waits for the other side, and gets in there just as they come past: it takes them down where these here go up. On one of the next floors they are waiting again.
 *
 * And whoever has got out after a while, and turns round once more, can see that they have not.
 *
 * All of them do what one does there. They get in when it is level, turn round, and look out. Nobody has to vanish for it: that is what the thing is for.
 */
import { isoPX, isoPZ } from '../core/iso.ts';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import type { Body } from '../render/renderer.ts';
import { DOOR, FRONT, PACE, SHAFT, SPACE, WIDE, fromBelt, inBelt } from '../world/belt.ts';
import { COATS } from '../world/mats.ts';
import { CELL } from '../world/sheet.ts';
import type { Belt } from './belt.ts';
import type { Game } from './game.ts';
import { framed, lightIn } from './look.ts';
import { free } from './walk.ts';
import type { Place } from './world.ts';

/** where one stands in a cabin (m behind the wall), and how long before it is level they set off for it (s) */
const STAND = 0.56, EARLY = 1.35;
/** somebody who is in it: in which shaft, in which cabin, and what they do when they come past */
interface Rider { k: 1 | 2; n: number; you: boolean; coat: number; look: boolean; turn: number; nod: number; seen: number }
/** somebody who gets in on the other side, in another place than this one for as long as it takes to get there. u, v, yaw: as somebody sees it who looks out of the shafts */
interface Waiter { p: Place; k: 1 | 2; n: number; u: number; v: number; yaw: number; speed: number; phase: number; step: number; in: boolean; look: boolean; turn: number; nod: number; coat: number; seen: number }

export class Riders {
  dial = 0.5; /** for how many seconds they have been seen: the same one once more, and looking back. Somebody who gets in on the other side, how often, and looking back. And they themselves */
  met = { again: 0, look: 0, other: 0, times: 0, you: 0 };
  /** their steps: where, and on what floor */ heard: { x: number; y: number; z: number; floor: number }[] = [];
  row: Rider[] = []; who: Waiter | null = null; private due = -1; private stood = 0; private coat = -1; private times = 0; private skip = 0; private last: { k: 1 | 2; n: number; left: number; until: number } | null = null; private place = -1;
  constructor(private G: Game, private r: RNG, private B: Belt) {}

  /** nothing else can be in that cabin */ taken(k: 1 | 2, n: number): boolean { return this.row.some((q) => q.k === k && q.n === n) || (!!this.who && this.who.k === k && this.who.n === n); }
  /** how much higher the floor of that place is than the one they are on. null: it cannot be seen from here */
  private rise(p: Place): number | null { const B = this.B; if (p === this.G.cur) return 0; const q = B.above?.p === p ? B.above : B.below?.p === p ? B.below : null; return q ? -(q.T.ty ?? 0) / 100 : null; }
  /** can they see something that is there? u, v: from the pier. y: above the floor of the place they are in. up: how high the floor of the place is whose way in is in between */
  private view(u: number, v: number, y: number, up = 0): boolean {
    const G = this.G, P = G.P, B = G.cur.s!.belt!, [x, z] = fromBelt(B, u, v); if (!framed(G, x, y, z)) return false; const [a, b] = inBelt(B, P.camX, P.camZ), e = P.eye, cut = (at: number, u0: number, y0: number, y1: number): boolean => { if ((b - at) * (v - at) >= 0) return true; const k = (b - at) / (b - v), U = lerp(a, u, k), Y = lerp(e, y, k); return Math.abs(U - u0) < WIDE + 0.03 && Y > y0 && Y < y1; };
    const mine = this.B.aboard ? (this.B.aboard === 1 ? SHAFT : -SHAFT) : 0, inside = v > FRONT ? (u > 0 ? SHAFT : -SHAFT) : mine; if (!inside) return true; if (mine && v > FRONT && Math.sign(u) !== Math.sign(mine)) return false; const f = this.B.aboard ? this.B.at(this.B.aboard, this.B.cabin) : 0; return cut(0, inside, up, up + DOOR) && (!mine || cut(FRONT, mine, f, f + DOOR));
  }

  /** the same for something in the middle of one of the cabins */ sees(k: 1 | 2, y: number): boolean { return this.view(k === 1 ? SHAFT : -SHAFT, STAND, y); }

  private rider(q: Rider): Body {
    const G = this.G, B = G.cur.s!.belt!, y = this.B.at(q.k, q.n), [x, z] = fromBelt(B, q.k === 1 ? SHAFT : -SHAFT, STAND), l = this.B.lit(G.cur.g!, y); return { ...(q.you ? G.others.you() : { size: 1, coat: q.coat }), x, y, z, yaw: (B.d * Math.PI) / 2, phase: 0, step: 0, nod: q.nod, turn: q.turn, veil: 1, light: l, on: 1 };
  }
  private waiter(q: Waiter): Body | null {
    const G = this.G, g = q.p.g, C = q.p.s?.belt; if (!g || !C) return null; const [x, z] = fromBelt(C, q.u, q.v), y = this.under(q), k = smooth(-0.35, 0.3, q.v), a = lightIn(G, q.p, ...(fromBelt(C, q.u, Math.min(q.v, -0.12)))), b = k > 0 ? this.B.lit(g, y) : a; return { x, y, z, yaw: (C.d * Math.PI) / 2 + q.yaw, size: 1, coat: q.coat, phase: q.phase, step: q.step, nod: q.nod, turn: q.turn, veil: 1, light: a.map((v, i) => lerp(v, b[i], k)), on: 1 };
  }
  /** how high the cabin is they are waiting for, over the floor they are on */
  private cabin(q: Waiter): number { return this.B.at(q.k, q.n) - (this.rise(q.p) ?? 0); }
  /** and what is under their feet */
  private under(q: Waiter): number { return q.v < -0.04 ? 0 : lerp(0, this.cabin(q), smooth(-0.04, 0.12, q.v)); }
  /** who is there, for the place they are in */
  shown(): Body[] { const w = this.who, l = this.row.filter((q) => Math.abs(this.B.at(q.k, q.n)) < 2.3).map((q) => this.rider(q)), b = w && w.p === this.G.cur ? this.waiter(w) : null; return b ? [...l, b] : l; }
  /** and for the one above or below it */
  folk(p: Place): Body[] { const w = this.who, b = w && w.p === p && p !== this.G.cur ? this.waiter(w) : null; return b ? [b] : []; }
  /** nobody is moved while they are looked at */
  inTheWay(): boolean { const w = this.who; return !!w && w.p === this.G.cur && this.B.aboard === 0; }
  /** the same place in another version */ stays(a: Place, b: Place): void { if (this.who?.p === a) this.who.p = b; this.place = b.id; }
  /** they are somewhere else now, and it has not been the lift */
  leave(): void { if (this.row.length || this.who) this.wait(1); this.row = []; this.who = null; this.last = null; this.stood = 0; }
  private wait(k: number): void { this.due = this.G.time + lerp(230, 90, this.dial) * k * this.r.range(0.8, 1.25); this.stood = 0; }

  /** They have got out. If they have been in there for a while, somebody stays in: whoever comes past next in there */
  out(k: 1 | 2, n: number, run: number): void { if (run < 2 || this.met.you || this.G.time < this.due || this.who) return; const e = k === 1 ? -1 : 1; this.row = []; this.last = { k, n: n + e, left: 3, until: this.G.time + 40 }; }
  /** Something new comes into view over there. Does somebody wait in it, for the other side? */
  comes(p: Place): void {
    const G = this.G, B = this.B, C = p.s?.belt, rise = this.rise(p), k = B.aboard; if (this.who || !k || !C || rise === null || G.time < this.due || B.run < 2 || this.met.times > 2 || !G.cur.g) return; if (this.skip > 0) { this.skip--; return; }
    // when is the next one level there on the other side, that they can still get to? And where are they themselves by then?
    const j = (3 - k) as 1 | 2, h = B.at(j, 0) - rise, n = j === 1 ? Math.floor((-1.2 - h) / SPACE) : Math.ceil((1.2 - h) / SPACE), y = B.at(k, B.cabin) - rise; let m = n; const mine = (): number => { const t = Math.abs(h + m * SPACE) / PACE; return y + (k === 1 ? 1 : -1) * PACE * t; }; for (let i = 0; i < 3 && (k === 1 ? mine() < -0.95 : mine() > 0.25); i++) m += j === 1 ? -1 : 1; const at = mine(); if (at < -0.95 || at > (k === 1 ? 0.45 : 0.25)) return; /* from above they would only see the feet */
    const e = j === 1 ? 1 : -1; for (let i = 0; i < 12; i++) { const u = e * this.r.range(0.12, 0.62), v = -this.r.range(1.15, 1.6); let ok = true; for (let f = 0; f <= 1 && ok; f += 0.1) for (const w of [-0.22, 0, 0.22]) { const [x, z] = fromBelt(C, lerp(u, e * SHAFT, f) + w, lerp(v, -0.35, f)); if (!free(p, x, z)) { ok = false; break; } } if (!ok) continue;
      if (this.coat < 0) this.coat = 1 + this.r.int(COATS.length); /* never without: that is what they have on themselves */ this.who = { p, k: j, n: m, u, v, yaw: Math.atan2(e * SHAFT - u, -(0.4 - v)), speed: 0, phase: 0, step: 0, in: false, look: this.times > 1, turn: 0, nod: 0, coat: this.coat, seen: 0 }; return; }
  }

  update(dt: number): void {
    const G = this.G, P = G.P, B = this.B, C = G.cur.s!.belt; if (this.place !== G.cur.id) { this.place = G.cur.id; if (this.due < 0 && C) this.due = G.time + lerp(24, 9, this.dial); } if (!C) { if (this.row.length || this.who || this.last) this.leave(); return; }
    const [u, v] = inBelt(C, P.x, P.z), near = !B.aboard && v < 0 && v > -7 && Math.abs(u) < 5; this.waits(dt); this.next();
    // somebody goes past, and once more, and once more
    for (const q of this.row) { const y = B.at(q.k, q.n), side = q.k === 1 ? SHAFT : -SHAFT, seen = this.view(side, STAND, y + 1.6) || this.view(side, STAND, y + 1.1), a = clamp(wrapPi(Math.atan2(u - side, STAND - v)), -1.1, 1.1), up = clamp(Math.atan2(P.eye - y - 1.62, Math.hypot(u - side, STAND - v)), -0.7, 0.7), on = q.look && y > -1.2 && y < 1.5; q.turn = damp(q.turn, on ? a : 0, 3.2, dt); q.nod = damp(q.nod, on ? up : q.you ? 0 : -0.05, 3.2, dt); if (!seen) continue; q.seen += dt; if (q.you) this.met.you += dt; else if (q !== this.row[0]) { this.met.again += dt; if (q.look && Math.abs(q.turn - a) < 0.3) this.met.look += dt; } }
    if (this.row.length) { const e = this.row[this.row.length - 1], y = B.at(e.k, e.n), past = e.k === 1 ? y > 2.3 : y < -2.3; if (!near || past) { this.row = this.row.filter((q) => Math.abs(B.at(q.k, q.n)) < 2.3 && !past); if (!this.row.length) this.wait(this.met.again || this.met.you ? 1.6 : 0.4); } return; }
    if (this.who || this.last || !near || G.time < this.due || this.met.again > 2) { if (!near) this.stood = 0; return; } if (!this.view(SHAFT, 0.3, 1.2) && !this.view(-SHAFT, 0.3, 1.2)) return; this.stood += dt; if (this.stood < lerp(11, 5, this.dial)) return;
    if (G.others.list.some((o) => o.veil > 0) || G.lift.folk().length) { this.stood = 0; return; } const k: 1 | 2 = this.r.chance(0.5) ? 1 : 2, e = k === 1 ? -1 : 1, f = B.at(k, 0), n = k === 1 ? Math.floor((-2.35 - f) / SPACE) : Math.ceil((2.35 - f) / SPACE), coat = 1 + this.r.int(COATS.length); this.row = [0, 1, 2].map((i) => ({ k, n: n + i * e, you: false, coat, look: i === 2, turn: 0, nod: -0.05, seen: 0 })); G.wait(25);
  }
  /** they have got out, and the next one comes past */
  private next(): void {
    const l = this.last, G = this.G, B = this.B; if (!l) return; if (B.aboard || G.time > l.until || !l.left) { this.last = null; return; } const y = B.at(l.k, l.n); if (l.k === 1 ? y < -1.95 : y > 2.2) return; const side = l.k === 1 ? SHAFT : -SHAFT; if (this.view(side, STAND, l.k === 1 ? 0.25 : 1.9) && G.time > this.due) { this.row = [{ k: l.k, n: l.n, you: true, coat: 0, look: true, turn: 0, nod: 0, seen: 0 }]; this.last = null; G.wait(25); return; } l.n += l.k === 1 ? -1 : 1; l.left--;
  }
  /** somebody waits for the other side, and gets in */
  private waits(dt: number): void {
    const q = this.who, G = this.G, P = G.P; if (!q) return; const rise = this.rise(q.p), over = (): void => { this.who = null; if (q.seen > 0.8) { this.times++; this.met.times = this.times; this.skip = this.r.int(2); if (this.times > 2) this.wait(2.5); } }; if (rise === null || !q.p.g) { over(); return; }
    const y = this.cabin(q), left = (q.k === 1 ? -y : y) / PACE, e = q.k === 1 ? SHAFT : -SHAFT, w = Math.max(0, Math.hypot(e - q.u, -0.3 - q.v)), C = q.p.s!.belt!; if (q.in && Math.abs(y) > 2.3) { over(); return; }
    // set off, straight in, and turn round
    const going = left < EARLY || q.speed > 0, to = q.v < -0.32 ? ([e - q.u, -0.3 - q.v] as const) : ([e - q.u, STAND - q.v] as const), d = Math.hypot(to[0], to[1]), far = (q.v < -0.32 ? w + 0.86 : d), was = Math.floor(q.phase / Math.PI); q.speed = damp(q.speed, going && far > 0.02 ? Math.min(1.35, 0.2 + far * 2.2) : 0, 6, dt); const s = Math.min(d, q.speed * dt); if (d > 1e-4) { q.u += (to[0] / d) * s; q.v += (to[1] / d) * s; } q.phase += s * 4.15; q.step = damp(q.step, clamp(q.speed / 1.8, 0, 1) * 0.42, 9, dt); q.in ||= q.v > 0.2;
    const face = q.v > 0.38 ? 0 : d > 0.05 && going ? Math.atan2(to[0], -to[1]) : q.yaw; q.yaw = wrapPi(q.yaw + clamp(wrapPi(face - q.yaw) * Math.min(1, dt * 5), -3.4 * dt, 3.4 * dt));
    if (Math.floor(q.phase / Math.PI) !== was) { const [x, z] = fromBelt(G.cur.s!.belt!, q.u, q.v), [a, b] = fromBelt(C, q.u, Math.min(q.v, -0.1)), s = q.p.s!; this.heard.push({ x, y: rise, z, floor: s.fMat[Math.floor(b / CELL) * s.w + Math.floor(a / CELL)] }); }
    const [u, v] = inBelt(G.cur.s!.belt!, P.x, P.z), a = wrapPi(Math.atan2(u - q.u, q.v - v) - q.yaw), up = clamp(Math.atan2(P.eye - rise - this.under(q) - 1.62, Math.hypot(u - q.u, v - q.v)), -0.7, 0.7), on = q.look && Math.abs(a) < 2 && left < 3.2; q.turn = damp(q.turn, on ? clamp(a, -1.15, 1.15) : 0, 4, dt); q.nod = damp(q.nod, on ? up : -0.05, 4, dt);
    const h = rise + this.under(q); if ([1.6, 1.1, 0.5].some((o) => this.view(q.u, q.v, h + o, rise))) { q.seen += dt; this.met.other += dt; if (this.times) this.met.times = Math.max(this.met.times, this.times + +(q.seen > 0.8)); }
    if (q.p === G.cur && !this.B.aboard && q.v < 0.1) { const [x, z] = fromBelt(C, q.u, q.v); P.round = [...P.round, [x, z, 0.22]]; }
  }
}
