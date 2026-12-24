/**
 * The door that goes round, and somebody in it.
 *
 * It only ever goes one way: whoever pushes a wing goes along behind it, and the next wing goes along behind them. As long as the two of
 * them touch the wall of the drum on both sides, nobody in between can tell what is out there, and so it can be anywhere. When it is not
 * the place they have come from, it opens half a turn later, on the other side, as a door like this should. When there is no other place
 * yet it goes on, and they come out where they went in.
 *
 * There is one door, and so there is one angle for all of them, wherever they stand. What there is of it in a place is in gen/rotor.ts.
 *
 * Its panes are milky. Now and then there is somebody in it as well: in front of them, seen from behind, who gets in where they could get
 * out, and has got out before they can see where. Or behind them, with both hands on the glass, and then it goes faster than they push,
 * and there is no opening for as long as that lasts. And once in a while there is none for some time although nobody pushes.
 */
import { DX, DZ } from '../core/iso.ts';
import { damp, clamp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { ROTOR, round, seal } from '../gen/rotor.ts';
import type { Rotor as Drum } from '../gen/rotor.ts';
import { RAD } from '../world/flood.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** something that can be heard of it. beat: a wing has come to the wall. rest: it has stopped. palm: a hand on the glass. step: somebody in the next part of it */
export interface Swish { k: 'beat' | 'rest' | 'palm' | 'step'; x: number; y: number; z: number; v: number }
/** how its wings stand when nobody is near: two of them to the left and to the right of whoever comes in */
const REST = 45, DEG = 180 / Math.PI;
/** where the wing behind them has to be for the two wings to shut them in, seen from the middle of the opening (degrees). And how fast it goes for those who walk, and for those who run (radians a second) */
const FROM = -(ROTOR.gap + 1.5), TO = -270 + ROTOR.gap + 1.5, WALK = 1.55, RUN = 2.15;
const mod = (a: number, n: number): number => ((a % n) + n) % n;
/** how much of the opening is in front of the part between a and a + 90 degrees, 0 to 1 */
const gap = (a: number): number => { const b = mod(a + 180, 360) - 180; let o = 0; for (const t of [-360, 0, 360]) o += Math.max(0, Math.min(b + 90, t + ROTOR.gap) - Math.max(b, t - ROTOR.gap)); return o / (2 * ROTOR.gap); };
/** somebody else in it. wing: which one is between them and the player (it is always the same one). in: they are getting in, there, or getting out */
interface Guest { ahead: boolean; wing: number; k: number; on: boolean; /** there has been a wall behind them since they got in */ rode: boolean }

export class Rotor {
  /** supplied by the director: where it could go next, as far as that has been built */ decks: Place[] = [];
  /** they could want to know that soon */ wanted = false;
  /** they are between two of its wings. And: the wall is all around them */ inside = false; sealed = false;
  /** the direction one of its wings points in (degrees, the others are at right angles to it), and how fast it goes (radians a second) */ turn = REST; speed = 0;
  /** how often it has opened somewhere else, how often since they got in, and how far it has gone round with them since then (degrees) */ rides = 0; row = 0; far = 0;
  dial = 0.5; heard: Swish[] = [];
  /** seconds or how often, for the list: they have come out somewhere else, and where they had gone in */
  met = { through: 0, back: 0, row: 0, ahead: 0, hands: 0, round: 0, itself: 0 };
  private r: RNG; private at: Place | null = null; private moved = false; private from: Place | null = null; private wrong = 0;
  private who: Guest | null = null; private due: '' | 'ahead' | 'behind' = ''; private prints = { wing: 0, k: 0 }; private glow = [0, 0, 0, 0, 0, 0]; private phase = 0;
  /** how many more times it goes half round without an opening, and how often that has happened */ private stay = 0; private stays = 0; private spun = new Set<number>(); private spin = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }
  /** for the tests: what is going on */
  get now(): { who: string; k: number; stay: number; prints: number } { return { who: this.who ? (this.who.ahead ? 'ahead' : 'behind') : '', k: this.who?.k ?? 0, stay: this.stay, prints: this.prints.k }; }
  /** for the tests: next time this happens */
  next(w: 'ahead' | 'behind' | 'round'): void { if (w !== 'round') this.due = w; if (w !== 'ahead') this.stay = 3; }

  /** it is doing something, and they are to be left alone until that is over */
  get busy(): boolean { return this.inside || (this.speed > 0.01 && this.seen()); }
  /** how shut in they are, 0 to 1, for what is to be heard */ closed = 0;
  private seen(): boolean { const o = this.G.cur.s?.rotor; return !!o && o.doors.some((c) => this.G.vis.has(c)); }
  /** somewhere else its wings would stand the same way, but nobody would be in there */
  inTheWay(b: Place): boolean { return b !== this.G.cur && this.busy; }

  /** the wing behind them, as an angle from the middle of the opening: from -324 to 36 */
  private behind(o: Drum): number { const P = this.G.P, a = Math.atan2(P.x - o.x, -(P.z - o.z)) * DEG - o.d * 90, w = a + mod(this.turn - o.d * 90 - a, 90); return mod(w + 324, 360) - 324; }

  /** a moment of time, as short as those the player moves in. wx, wz: which way they would like to go, and how fast */
  private mill = (h: number, wx: number, wz: number): void => {
    const o = this.G.cur.s!.rotor, P = this.G.P; if (!o) return; const need = RAD * P.size + ROTOR.thick / 2 + 0.004, wish = Math.hypot(wx, wz);
    /** how far they are from that wing, how far from the middle that is, the direction from there to them, and are they behind it? */
    const touch = (k: number): [number, number, number, number, boolean] | null => { const a = (this.turn + k * 90) / DEG, ux = Math.sin(a), uz = -Math.cos(a), px = P.x - o.x, pz = P.z - o.z, s = px * ux + pz * uz; if (s < 0) return null; const q = Math.min(s, ROTOR.wing), nx = px - ux * q, nz = pz - uz * q, d = Math.hypot(nx, nz) || 1e-6; return [d, Math.max(0.35, q), nx / d, nz / d, -px * uz + pz * ux > 0]; };
    const near = Math.hypot(P.x - o.x, P.z - o.z) < 1.5, w = this.who, helped = w && !w.ahead && w.on && this.inside ? 1.75 : 0; let goal = near ? helped : 0, stuck = 0;
    for (let k = 0; k < 4; k++) { const t = touch(k); if (!t || t[0] > need + 0.012) continue; const [d, q, nx, nz, back] = t; if (back) { const push = -(wx * nx + wz * nz); if (push > 0.05) goal = Math.max(goal, Math.min(wish > 3 ? RUN : WALK, (push * 0.9) / q)); } else if (d < need - 0.02) stuck = Math.max(stuck, (need - d) / q); }
    if (stuck) { this.speed = 0; this.turn += Math.min(0.03, stuck) * DEG; } // there is somebody between a wing and the wall
    else if (!near && goal === 0) this.alone(o, h); else { this.speed = damp(this.speed, goal, goal > this.speed ? 3.4 : goal > 0 ? 2.2 : 0.75, h); if (goal === 0 && this.speed < 0.015) this.speed = 0; this.goes(o, this.speed * h * DEG); }
    // the one in front gives way as fast as it goes and no faster, and the one behind takes them along
    for (let k = 0; k < 4; k++) { const t = touch(k); if (!t || t[0] >= need) continue; const [d, q, nx, nz, back] = t; P.x += nx * (need - d); P.z += nz * (need - d); const v = P.vx * nx + P.vz * nz, w = this.speed * q * (back ? -1 : 1); if (v < w) { P.vx += (w - v) * nx; P.vz += (w - v) * nz; } }
  };
  /** what it does when nobody is in it: it comes to rest where one can get in */
  private alone(o: Drum, h: number): void {
    if (this.spin > 0) { this.spin -= h; this.speed += clamp(1.15 - this.speed, -h, h); this.goes(o, this.speed * h * DEG); return; }
    const e = mod(this.turn - REST, 90) / DEG; if (this.speed < 0.12 && (e < 0.004 || e > 1.5706)) { if (this.speed) this.noise('rest', 0.6, o); this.turn = Math.round((this.turn - REST) / 90) * 90 + REST; this.speed = 0; return; }
    const v = clamp(Math.sqrt(0.7 * e), 0.05, 0.5); this.speed += clamp(v - this.speed, -0.95 * h, 0.5 * h); this.goes(o, this.speed * h * DEG);
  }
  private goes(o: Drum, by: number): void { const a = mod(this.turn - o.d * 90 - 90 + ROTOR.gap, 90); this.turn -= by; if (this.inside) this.far += by; if (a < by) this.noise('beat', clamp(this.speed / WALK, 0.15, 1.3), o); if (this.turn < -36000) this.turn += 36000; }
  private noise(k: Swish['k'], v: number, o: Drum): void { if (this.heard.length > 8) return; const a = (o.d * 90 - ROTOR.gap) / DEG; this.heard.push({ k, x: o.x + Math.sin(a) * ROTOR.r, y: this.G.P.y + 1.1, z: o.z - Math.cos(a) * ROTOR.r, v }); }

  update(dt: number): void {
    const G = this.G, P = G.P, p = G.cur, s = p.s!, o = s.rotor;
    if (p !== this.at) { if (this.at?.s && this.sealed) seal(this.at.s, false); const same = !!o && !!this.at?.s?.rotor && this.at.s.rotor.x === o.x && this.at.s.rotor.z === o.z; this.at = p; this.sealed = this.inside = this.moved = false; if (!same) { this.turn = REST; this.speed = this.spin = 0; this.who = null; this.prints.k = 0; } } // they have come here some other way
    if (!o) { P.mill = null; this.wanted = false; this.closed = G.R.spin = 0; return; }
    const r = Math.hypot(P.x - o.x, P.z - o.z), was = this.inside; P.mill = r < 2 ? this.mill : null; if (r >= 2) this.alone(o, dt); this.itself(p, r, dt);
    this.wanted = r < 9 || (r < 16 && this.seen()); this.inside = r < (was ? 1.12 : 0.98);
    if (this.inside && !was) { this.from = p; this.row = this.far = this.wrong = 0; this.spin = 0; this.plan(1); }
    if (was && !this.inside) { if (this.row) { this.met.through++; this.met.row = Math.max(this.met.row, this.row); if (this.from) G.W.forget(p, this.from); G.W.expand(p); } else if (this.far > 250) this.met.back++; this.from = null; this.due = ''; this.stay = 0; }
    const w = this.behind(o), shut = r < ROTOR.r - 0.12 && w < FROM && w > TO; if (shut !== this.sealed) { seal(s, shut); this.sealed = shut; if (!shut) this.moved = false; G.see(); }
    if (shut && this.stay > 0 && this.due !== 'behind') { if (w < TO + 9 && this.turns(p)) { this.stay--; this.wrong++; } } else if (shut && !this.moved) for (const b of this.decks) if (b.g && b !== p && b.s!.rotor && this.leaves(p, b, w)) break;
    this.closed = this.inside ? 1 - gap(this.behind(G.cur.s!.rotor!) - 90) : 0; if (this.wrong > 1 && shut) this.met.round += dt; this.others(o, dt); G.R.spin = (mod(this.turn, 90) - REST) / DEG; this.shows(p, o, dt);
  }
  /** no opening yet: they are half round again, and nothing tells them so */
  private turns(p: Place): boolean { const o = p.s!.rotor!, T = round(o, o, 2); if (!this.G.wayOut(p, T)) { this.stay = 0; return false; } this.G.swap(p, T, 'round', 'shut'); this.at = p; this.turn += T.k * 90; if (this.who) this.who.rode = false; return true; }
  /** what is going to happen this time, or on the next turn if they stay in it. Once each, as soon as they know how it works, and after that hardly ever */
  private plan(k: number): void {
    const r = this.r, m = this.met, d = (0.6 + 0.8 * this.dial) * k; this.due = ''; this.stay = 0; if (this.rides < 1) return;
    if (this.rides > 2 && r.chance((m.hands > 0.8 ? 0.06 : 0.42) * d)) { this.due = 'behind'; this.stay = 3; }
    else if (r.chance((m.ahead > 0.6 ? 0.1 : 0.5) * d)) this.due = 'ahead'; else if (this.rides > 1 && r.chance((this.stays ? 0.06 : 0.3) * d)) { this.stays++; this.stay = 2 + r.int(3); }
  }
  /** it has not come to rest yet when they see it for the first time: somebody has only just gone through it */
  private itself(p: Place, r: number, dt: number): void {
    const o = p.s!.rotor!, seen = r > 5 && r < 26 && this.seen(); if (seen && this.spin > 0) this.met.itself += dt; if (!seen || this.spun.has(p.spec.seed)) return; this.spun.add(p.spec.seed);
    if (this.speed === 0 && !p.spec.start && this.r.chance((this.met.itself > 1 ? 0.2 : 0.5) * (0.6 + 0.8 * this.dial))) { this.spin = 1.5 + 2 * this.r.next(); this.speed = 1.1; this.turn += 20 * this.r.next(); this.noise('beat', 0.7, o); }
  }

  // --- somebody else
  /** which of its wings that is, so that it can be found again wherever they are: the one at this angle, seen from the middle of the opening */
  private wing(o: Drum, w: number): number { return mod(Math.round((w + o.d * 90 - this.turn) / 90), 4); }
  private others(o: Drum, dt: number): void {
    const G = this.G, w = this.behind(o), ahead = gap(w - 180), after = gap(w); let q = this.who; this.prints.k = Math.max(0, this.prints.k - dt / 40);
    if (this.inside && !q && this.due) { // they get in where there is an opening, and that is never where the player has just come from
      if (this.due === 'ahead' && this.sealed && this.row > 0 && ahead > 0.8) { q = this.who = { ahead: true, wing: this.wing(o, w - 90), k: 0, on: true, rode: false }; this.due = ''; }
      else if (this.due === 'behind' && w < 4 && w > -40 && after > 0.6 && this.speed > 0.3) { q = this.who = { ahead: false, wing: this.wing(o, w), k: 0, on: true, rode: false }; this.due = ''; this.prints = { wing: q.wing, k: 0 }; }
    }
    if (!q) return; const wing = this.wing(o, q.ahead ? w - 90 : w), open = q.ahead ? ahead : after, was = q.k; if (open <= 0) q.rode = true;
    if (!this.inside || wing !== q.wing) q.on = false; else if (q.rode && (q.ahead ? open > 0.45 : open > 0 || w < -278)) q.on = false; // out again, before anybody could see them come out
    q.k = clamp(q.k + (q.on ? dt / 0.7 : -dt / 0.45), 0, 1); this.phase += this.speed * dt * 2.9;
    if (!q.ahead && was < 0.45 && q.k >= 0.45) { this.prints.k = 1; this.tap(o, w, 'palm', 1); this.tap(o, w, 'palm', 0.8); } if (q.on && Math.floor(this.phase / Math.PI) !== Math.floor((this.phase - this.speed * dt * 2.9) / Math.PI)) this.tap(o, q.ahead ? w - 90 - 40 : w + 40, 'step', 0.5 * q.k);
    if (q.k > 0.5 && this.looks(o, q.ahead ? w - 90 : w)) { if (q.ahead) this.met.ahead += dt; else this.met.hands += dt; } if (q.k <= 0 && !q.on) { this.who = null; if (!this.G.others.list.length) G.wait(12); }
  }
  /** do they look at that wing? */
  private looks(o: Drum, w: number): boolean { const P = this.G.P, a = (w + o.d * 90) / DEG, x = o.x + Math.sin(a) * 0.6 - P.x, z = o.z - Math.cos(a) * 0.6 - P.z; return Math.abs(wrapPi(Math.atan2(x, -z) - P.yaw)) < 0.6; }
  private tap(o: Drum, w: number, k: Swish['k'], v: number): void { if (this.heard.length > 8) return; const a = (w + o.d * 90) / DEG; this.heard.push({ k, x: o.x + Math.sin(a) * 0.65, y: this.G.P.y + (k === 'step' ? 0.05 : 1.3), z: o.z - Math.cos(a) * 0.65, v }); }
  /** what is behind the panes: the light of the place that part of it is open to, and who is in there */
  private shows(p: Place, o: Drum, dt: number): void {
    const s = p.s!, b = p.g!.b.floorLight, w = this.behind(o), q = this.who, l = [0, 0, 0]; for (const c of o.doors) for (const k of [1, 2]) { const e = (c + (DX[o.d] + DZ[o.d] * s.w) * k) * 4; for (let i = 0; i < 3; i++) l[i] += b[e + i] / 4; }
    const f = this.inside ? [gap(w - 180), gap(w)] : [0, 0]; for (let i = 0; i < 6; i++) this.glow[i] = damp(this.glow[i], l[i % 3] * f[(i / 3) | 0], 5.5, dt); const a = mod(this.turn + 90 * p.free.k, 360) / DEG; // the same wherever that is, see uFree
    this.G.R.behind = [...this.glow, a, q?.wing ?? 0, q ? q.k * q.k * (3 - 2 * q.k) : 0, q && !q.ahead ? 1 : 0, this.prints.wing, this.prints.k * 0.55, 0.02 * Math.sin(this.phase), 0];
  }
  /** now it is somewhere else. If they are quick, half a turn from where they went in, and otherwise a little later */
  private leaves(a: Place, b: Place, w: number): boolean {
    const G = this.G, k = w - 180 > TO ? 2 : w - 90 > TO ? 3 : 0, T = round(a.s!.rotor!, b.s!.rotor!, k); if (!G.wayOut(b, T)) return false;
    seal(b.s!, true); G.swap(b, T, 'round', String(k)); seal(a.s!, false); this.at = G.cur; this.turn += T.k * 90; this.moved = true; this.rides++; this.row++; if (this.row > 1 && !this.who && !this.due) this.plan(0.5); G.inhale(); return true;
  }
}
