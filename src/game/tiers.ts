/**
 * THE SAME ONE ON EVERY FLOOR. Where there are stairs from one place into the next (world/tier.ts) somebody goes round on the gallery now and then. They do so on every floor that can be seen, exactly above each other and in step. It is
 * only on this one that nobody does: there one hears it.
 *
 * When they have been looked at for a while they stop, all at once, and turn to where whoever looks at them is standing. On their own floor there is nobody. Then they raise their heads, or lower them. And then somebody switches it all off,
 * floor by floor, from both ends, and this one last. It stays dark for as long as it takes to come over here on foot.
 *
 * When the light comes on again they are over there, where one of them has been, and look at where they have been themselves. Nobody is left on any of the floors but that one. Somebody is standing there the way they have just been standing
 * there, in what they have on, and needs a moment, too. And then the light goes out on that floor, only for as long as it takes to blink.
 */
import { IDENT, Iso, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body, Pose } from '../render/renderer.ts';
import { hollow } from '../world/deep.ts';
import { COATS } from '../world/mats.ts';
import { CELL } from '../world/sheet.ts';
import { ACROSS, HIGH, LONG, STEPS } from '../world/tier.ts';
import type { At } from './chain.ts';
import type { Game } from './game.ts';
import { lightIn } from './look.ts';
import { WALK, free } from './walk.ts';
import type { Place } from './world.ts';

/** how far from the edge they walk, and how wide the corners are that they take (m). How many places along the way are looked at when one of them is to begin somewhere */
const OFF = 0.9, BEND = 0.7, SPOTS = 72;
/** how long it takes from one floor to the next (s), for how much longer this one stays the only one that is lit, and how long it is dark then. How far away the steps begin that are heard then, how near they come (m), and when each of them is (s) */
const NEXT = 0.27, ALONE = 0.75, DARK = 2.75, FROM = 4.6, NEAR = 1.15, FEET = [0.55, 1.02, 1.47, 1.9, 2.36];
/** so far around the player one of them stops in any case (m), if they have seen any. And how far from where they stood somebody may stand afterwards (m) so that one can see them, and what that costs. Nobody knows it to the foot */
const CLOSE = 2.4, ASIDE = [[0.6, 5], [1.2, 9]], WELL = 20;
const ease = (k: number): number => { const q = clamp(k, 0, 1); return q * q * (3 - 2 * q); };

export interface Heard { k: 'step' | 'out'; x: number; y: number; z: number; v: number; /** what they walk on */ floor?: number }
/** 0 nobody is there. 1 they go round, 2 they have stopped, 3 they look at them, 4 it goes out, 5 it is dark, 6 it is light again, and only one of them is left */
export type How = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export class Tiers {
  dial = 0.5; how: How = 0; /** for how long already (s) */ t = 0; heard: Heard[] = [];
  /** for how long they have looked at them while they went round (s), whether they have been looked at, how often it has gone dark, and for how long they have looked at themselves */ met = { walk: 0, look: 0, dark: 0, me: 0 };
  /** for how long they have been in there, and how long it takes until somebody comes (s) */ stay = 0; due = -1; /** and not before that */ next = 0;
  private r: RNG; /** from the floor on which it has begun to the one they are on */ private F: Iso = IDENT; private way: [number, number][] = []; private L = 0;
  /** how far along the way they are, in which direction, how fast. Where that is, on the floor on which it has begun */ private at = 0; private dir: 1 | -1 = 1; private v = 0; x = 0; z = 0; private yaw = 0; private phase = 0; private step = 0; private coat = 1; private seen = 0; private lost = 0;
  /** what goes out when, or comes on */ private plan: { p: Place; t: number; done: boolean }[] = []; private feet = 0; /** whoever is left, and whether the light is just going out where they are */ private me: Body | null = null; private out = false;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** nothing else happens while they do this */ get busy(): boolean { return this.how > 1 || (this.how === 1 && !!this.F.ty); }
  /** so far around the opening, clockwise as seen from above */
  private spot(s: number): [number, number] { let d = ((s % this.L) + this.L) % this.L; const l = this.way; for (let i = 1; i < l.length; i++) { const e = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (d <= e && e > 0) return [lerp(l[i - 1][0], l[i][0], d / e), lerp(l[i - 1][1], l[i][1], d / e)]; d -= e; } return l[0]; }
  private ring(mx: number, mz: number): void {
    const a = (ACROSS * CELL) / 2 + OFF, b = (LONG * CELL) / 2 + OFF, l: [number, number][] = []; for (const [i, [x, z]] of ([[1, -1], [1, 1], [-1, 1], [-1, -1]] as const).entries()) for (let k = 0; k <= 6; k++) { const w = ((i - 1) * Math.PI) / 2 + (k * Math.PI) / 12; l.push([mx + x * (a - BEND) + Math.cos(w) * BEND, mz + z * (b - BEND) + Math.sin(w) * BEND]); } l.push(l[0]);
    this.way = l; this.L = 0; for (let i = 1; i < l.length; i++) this.L += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
  }
  /** a point of the floor on which it has begun, on one of the others. M: how one gets there from here */
  private on(M: Iso, x: number, z: number): [number, number, Iso] { const A = isoMul(M, this.F); return [isoPX(A, x / CELL, z / CELL) * CELL, isoPZ(A, x / CELL, z / CELL) * CELL, A]; }
  /** where the player is on the floor on which it has begun, or right above it, or below */
  private from(): [number, number] { const I = isoInv(this.F), P = this.G.P; return [isoPX(I, P.camX / CELL, P.camZ / CELL) * CELL, isoPZ(I, P.camX / CELL, P.camZ / CELL) * CELL]; }
  /** is there one of them on that floor? */
  private has(a: At): boolean { return Math.abs((isoMul(a.T, this.F).ty ?? 0)) > 1; }
  /** the floors that can be made out from here */
  private all(): At[] { const C = this.G.deep.chain; return C.all().filter((a) => this.has(a) && C.bright(a.p) > 0.04); }
  private sees(a: At, x: number, z: number, y: number): boolean { const [X, Z] = this.on(a.T, x, z); return this.G.deep.chain.clear(a, X, Z, y); }
  /** and is there nothing in front of their head? */
  private face(a: At, x: number, z: number, y = 1.62): boolean { const [X, Z] = this.on(a.T, x, z), C = this.G.deep.chain; return C.clear(a, X, Z, y) && C.bare(a, X, Z, y); }

  /** who is on that floor. M: how one gets there from here, eye: where whoever sees it is, on that floor */
  folk(p: Place, M: Iso, eye: Pose | { x: number; y: number; z: number }): Body[] {
    if (!this.how || this.how === 5) return []; const G = this.G;
    if (this.how === 6) { const b = this.me; if (!b) return []; const [x, z, A] = this.on(M, b.x, b.z); if (Math.abs(A.ty ?? 0) > 1) return []; const dx = eye.x - x, dz = eye.z - z, k = ease((this.t - 2) / 1.2), yaw = wrapPi(b.yaw + (A.k * Math.PI) / 2); return [{ ...b, x, z, yaw, step: 0, nod: lerp(b.nod ?? 0, clamp(Math.atan2(eye.y - b.y - 1.62 * b.size, Math.hypot(dx, dz)), -1.2, 1.05), k), turn: clamp(wrapPi(Math.atan2(dx, -dz) - yaw), -1.15, 1.15) * k }]; }
    const [x, z, A] = this.on(M, this.x, this.z); if (Math.abs(A.ty ?? 0) < 1) return []; const dx = eye.x - x, dz = eye.z - z, k = this.how < 3 ? 0 : this.how > 3 ? 1 : ease(this.t / 0.7);
    return [{ x, y: 0, z, yaw: wrapPi(this.yaw + (A.k * Math.PI) / 2), size: 1, phase: this.phase, step: this.step, nod: lerp(-0.06, clamp(Math.atan2(eye.y - 1.62, Math.hypot(dx, dz)), -0.95, 0.95), k), veil: 1, light: lightIn(G, p, x, z), on: 1, coat: this.coat }];
  }

  /** they are on another floor now */
  carried(T: Iso): void { if (this.how) this.F = isoMul(T, this.F); }
  /** or somewhere else altogether */
  moved(T: Iso, a: Place, b: Place): void { if (!this.how || (a !== b && !T.k && !T.tx && !T.tz && !T.ty)) return; this.drop(60); }
  private drop(sec: number): void { const C = this.G.deep.chain; for (const a of C.all()) if ((a.q ? a.q.lit : C.lit) > this.G.time) C.set(a, -9); /* it does not stay dark because nobody is left who would switch it on */ C.hold = this.out = false; this.how = 0; this.me = null; this.plan = []; this.heard.length = 0; this.stay = 0; this.due = -1; this.next = this.G.time + sec * lerp(1.5, 0.7, this.dial) * this.r.range(0.8, 1.25); }
  private to(how: How): void { this.how = how; this.t = 0; }

  /** where nobody can see that they have not been there before. And from there the way that brings them into view before they come past */
  private begin(): boolean {
    const G = this.G, D = G.cur.s!.deep!, l = this.r; this.F = IDENT; this.ring(D.x, D.z); const all = this.all(), P = G.P; if (all.length < 3) return false; const face: number[] = [], any: boolean[] = [], near: boolean[] = [];
    for (let i = 0; i < SPOTS; i++) { const [x, z] = this.spot((i / SPOTS) * this.L); face.push(all.filter((a) => this.face(a, x, z)).length); any.push(all.some((a) => [1.8, 1.1, 0.1].some((y) => this.sees(a, x, z, y)))); near.push(Math.hypot(x - P.x, z - P.z) < CLOSE); }
    let best = -1, dir: 1 | -1 = 1, low = Infinity; for (let i = 0; i < SPOTS; i++) for (const d of [1, -1] as const) {
      const k = (n: number): number => (((i + n * d) % SPOTS) + SPOTS) % SPOTS; if ([-2, -1, 0, 1].some((n) => any[k(n)])) continue; let n = 0, by = false; while (n < SPOTS && face[k(n)] < 2) { by ||= near[k(n)]; n++; } if (n === SPOTS) continue; const w = n + (by ? 24 : 0) + l.next() * 8; if (w < low) { low = w; best = i; dir = d; }
    }
    if (best < 0) return false; this.at = (best / SPOTS) * this.L; this.dir = dir; [this.x, this.z] = this.spot(this.at); const [a, b] = this.spot(this.at + dir * 0.4); this.yaw = Math.atan2(a - this.x, -(b - this.z)); this.v = WALK; this.phase = 0; this.step = 0.3; this.coat = 1 + l.int(COATS.length); this.seen = this.lost = 0; this.to(1); return true;
  }
  private walk(dt: number): void {
    const go = this.how === 1; this.v = damp(this.v, go ? WALK : 0, go ? 5 : 9, dt); const d = this.v * dt, was = Math.floor(this.phase / Math.PI); this.at += d * this.dir; [this.x, this.z] = this.spot(this.at); let h: number;
    if (go) { const [a, b] = this.spot(this.at + this.dir * 0.4); h = Math.atan2(a - this.x, -(b - this.z)); } else { const [px, pz] = this.from(); h = Math.atan2(px - this.x, -(pz - this.z)); }
    const e = wrapPi(h - this.yaw), q = clamp(e * Math.min(1, dt * (go ? 5.5 : 4.2)), -3.4 * dt, 3.4 * dt); this.yaw = wrapPi(this.yaw + q); this.phase += d * 4.15 + (go ? 0 : Math.abs(q) * 1.6); this.step = damp(this.step, go ? clamp(this.v / 1.8, 0, 1) * 0.42 : clamp(Math.abs(e) * 0.4, 0, 0.13), 9, dt);
    if (Math.floor(this.phase / Math.PI) !== was) for (const a of this.G.deep.chain.all()) if (Math.abs(a.n) < 3) this.tread(a, this.x, this.z, (go ? 1 : 0.45) / (1 + Math.abs(a.n) * 0.9)); // on this floor as well. They take the same step everywhere, and it is one sound
  }
  private tread(a: At, x: number, z: number, v: number): void { const [X, Z] = this.on(a.T, x, z), s = a.p.s!, [u, w] = this.on(IDENT, x, z); if (this.heard.length < 12) this.heard.push({ k: 'step', x: u, y: -(a.T.ty ?? 0) / 100, z: w, v, floor: s.fMat[Math.floor(Z / CELL) * s.w + Math.floor(X / CELL)] }); }

  /** somebody else is where they have been, and they are where that one was */
  private trade(): void {
    const G = this.G, P = G.P, C = G.deep.chain, here = G.cur, s = here.s!, up = hollow(s, G.cell); let to: At | null = null, X = 0, Z = 0, low = Infinity, mx = P.x, mz = P.z;
    // if one cannot look back from there it is a little further along the way: whoever has not seen them does not know where they were. Best from above, past everything, and down to their feet
    const look = (e: number, f: number, more: number, every: number): void => { C.stand = [e, P.eye, f]; for (const a of C.all()) if (a.n && Math.abs(a.n) < 4 && a.p !== here && a.p.g && G.W.get(a.p.id) === a.p) for (let i = 0; i < SPOTS; i += every) { const [x, z] = this.spot(this.at + (i / SPOTS) * this.L), [u, w] = this.on(a.T, x, z), c = more + Math.min(i, SPOTS - i) + [0, 0, 1, 6][Math.abs(a.n)] + (a.n > 0 ? 7 : 0) + (C.line(a, u, w, 1.62, -0.1) ? 0 : 900) + 5 * C.front(a, u, w, 1.62) + [[1.25, 3], [0.8, 1], [0.3, 0.5]].reduce((n, [h, k]) => n + k * Math.min(6, C.front(a, u, w, 1.62, P.y + h)), 0) + this.r.next(); if (c < low && free(a.p, u, w)) { low = c; to = a; X = u; Z = w; mx = e; mz = f; } } C.stand = null; };
    look(P.x, P.z, 0, 1); if (!up) for (const [d, k] of ASIDE) if (low > WELL) for (const [e, f] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (free(here, P.x + e, P.z + f)) look(P.x + e, P.z + f, k, 2);
    // on the stairs it is as bright as around them, and they stand on a step there
    const you = { ...G.others.you(), x: mx, z: mz, light: G.others.light(mx, mz) }; if (up) { const D = s.deep!, q = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => G.others.light(D.x + a * ((ACROSS * CELL) / 2 + 0.5), D.z + b * ((LONG * CELL) / 2 + 0.5))); you.light = [0, 1, 2].map((k) => (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4); you.bare = true; const e = HIGH / STEPS; you.y = Math.ceil(P.y / e - 0.02) * e; }
    this.F = IDENT; this.me = to && { ...you, step: 0 }; if (!to) return; const a = to as At,
      dx = isoPX(a.T, mx / CELL, mz / CELL) * CELL - X, dz = isoPZ(a.T, mx / CELL, mz / CELL) * CELL - Z, dy = P.y + (a.T.ty ?? 0) / 100;
    G.deep.carry(a.n, X, Z, Math.atan2(dx, -dz), clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.95, 0.95)); this.met.dark++;
  }

  update(dt: number): void {
    const G = this.G, P = G.P, s = G.cur.s!, C = G.deep.chain, inside = !!s.deep?.tier && s.room[G.cell] === s.tags.tier; if (!s.deep?.tier) { if (this.how) this.drop(60); return; } this.t += dt; if (this.heard.length > 20) this.heard.length = 0;
    if (!this.how) {
      if (!inside) return; if (this.due < 0) this.due = lerp(34, 11, this.dial) * this.r.range(0.8, 1.3); this.stay += dt; if (this.stay < this.due || G.time < this.next || !G.deep.open || G.deep.climbs) return; this.due = this.stay + 0.6;
      if (G.others.list.some((o) => o.veil > 0 && o.who !== 'water') || G.lift.folk().length) return; /* whoever is only in the water is in another room */ this.begin(); return;
    }
    if (this.how < 5) this.walk(dt); const l = this.how < 4 ? this.all() : [], faces = l.filter((a) => this.face(a, this.x, this.z)).length, [px, pz] = this.from(), far = Math.hypot(px - this.x, pz - this.z), any = faces > 0 || l.some((a) => [1.75, 1, 0.1].some((y) => this.sees(a, this.x, this.z, y))); if (this.how < 4 && !inside && !any) return this.drop(70); // they have left, and whoever went round has not noticed
    if (this.how === 1) {
      this.lost = any ? 0 : this.lost + dt; if (faces) this.seen += dt * (faces > 1 ? 1 : 0.35); if (faces > 1) this.met.walk += dt; /* whoever sees only one of them needs longer until they notice something */ if (this.t > 75 && this.lost > 1) return this.drop(90);
      if ((faces && far > 4.2 && this.seen > lerp(6, 3.2, this.dial)) || (this.seen > 1.5 && far < CLOSE) || (G.deep.climbs && this.seen > 0.7)) { this.to(2); G.wait(12); } return;
    }
    const hurry = G.deep.climbs || far < CLOSE; // they are on their way, and there is only so much time
    if (this.how === 2) { if (this.t > (hurry ? 1.3 : 2.5)) this.to(3); return; }
    if (this.how === 3) {
      if (faces && this.t > 0.6) this.met.look += dt; if (this.t < (hurry ? 1 : 1.7)) return; const q = C.all().filter((a) => !a.n || C.bright(a.p) > 0.01), N = Math.max(...q.map((a) => Math.abs(a.n))); this.plan = q.map((a) => ({ p: a.p, t: (N - Math.abs(a.n)) * NEXT + (a.n ? 0 : ALONE), done: false })); C.hold = true; this.to(4); return;
    }
    if (this.how === 4) {
      for (const e of this.plan) if (!e.done && this.t >= e.t) { e.done = true; for (const a of C.all()) if (a.p === e.p) { C.set(a, Infinity); this.click('out', a); } }
      if (this.plan.every((e) => e.done)) { for (const a of C.all()) C.set(a, Infinity); this.feet = 0; this.to(5); G.wait(20); } return;
    }
    if (this.how === 5) {
      while (this.feet < FEET.length && this.t >= FEET[this.feet]) { const k = this.feet++ / (FEET.length - 1), [x, z] = this.on(IDENT, this.x, this.z), dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1, R = lerp(Math.min(d, FROM), Math.min(d, NEAR), k), w = G.cell; this.heard.push({ k: 'step', x: P.x + (dx / d) * R, y: Math.max(0, P.y), z: P.z + (dz / d) * R, v: 0.8, floor: s.fMat[hollow(s, w) ? this.under() : w] }); }
      if (this.t < DARK) return; if (inside) this.trade(); else this.me = null; /* they have run away, and nobody has found them */ this.plan = []; for (const a of C.all()) { const t = a.n ? 0.25 + Math.abs(a.n) * 0.3 + this.r.range(0, 0.12) : 0; C.set(a, G.time + t); this.plan.push({ p: a.p, t, done: false }); } C.hold = false; G.air(); G.R.firstExpo = true; this.seen = this.lost = 0; this.to(6); return;
    }
    for (const e of this.plan) if (!e.done && this.t >= e.t) { e.done = true; const a = C.all().find((q) => q.p === e.p); if (a && Math.abs(a.n) < 4) this.click('on', a); }
    const me = this.me; if (!me) { if (this.t > 1.5) this.drop(260); return; } const w = C.all().find((a) => Math.abs((isoMul(a.T, this.F).ty ?? 0)) < 1), see = !!w && [1.62, 1, 0.1].some((y) => this.sees(w, me.x, me.z, me.y + y)), face = !!w && this.t > 1.2 && this.face(w, me.x, me.z, me.y + 1.62); if (!w) return this.drop(260);
    if (this.out) { if (!see || C.dark(w.p)) this.drop(260); return; } this.lost = see ? 0 : this.lost + dt; if (face) { this.seen += dt; this.met.me += dt; } if (!see && this.lost > 0.4 && (this.seen > 0.8 || this.t > 14)) return this.drop(260); if (!see) return;
    if (this.seen > lerp(6.5, 4.8, this.dial) || !w.n) { this.out = true; C.blink(w.p); }
  }
  /** what is next to the stairs */
  private under(): number { const s = this.G.cur.s!, D = s.deep!; return Math.floor((D.z + (LONG * CELL) / 2 + 0.5) / CELL) * s.w + Math.floor(D.x / CELL); }
  private click(k: 'out' | 'on', a: At): void { const G = this.G, D = G.cur.s!.deep!, y = -(a.T.ty ?? 0) / 100 + D.high - D.thick; if (k === 'out') this.heard.push({ k, x: D.x, y, z: D.z, v: 1 / (1 + Math.abs(a.n) * 0.35) }); else G.sensor.heard.push({ k: 'on', x: D.x, y, z: D.z, v: 1.3 / (1 + Math.abs(a.n) * 0.4) }); }
}
