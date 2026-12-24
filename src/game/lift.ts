/**
 * There are lifts everywhere in here, and none of them goes. This one does.
 *
 * What there is of it in the plan of a place never changes, see gen/cabin.ts. Here are its doors, its lamps, and where it is. As long as
 * the doors are shut the doorway is a wall, for everybody who looks and for everybody who walks, and so the cabin is a room of four cells
 * without a way out, the same one everywhere. That is when it can be somewhere else: nobody has to look away for that.
 *
 * Nobody ever presses anything. Whoever stands in front of it for a moment has called it, and whoever stays in goes on to the next floor.
 * The second time it stops where somebody has bricked up the doorway. The third time the mirror is not empty any more. The fourth time it
 * goes to the last floor on the list. After that it is as good as its word, most of the time.
 */
import { DX, DZ } from '../core/iso.ts';
import { clamp, damp, smooth, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { across, shut } from '../gen/cabin.ts';
import type { Cabin } from '../gen/cabin.ts';
import { FLOORS, LEAF } from '../gen/props_cabin.ts';
import type { Body, GpuSheet, Moves } from '../render/renderer.ts';
import { CELL, floorAt } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import * as Feet from './walk.ts';
import type { Walk } from './walk.ts';
import type { Place } from './world.ts';

/** something that can be heard of it */
export interface Noise { k: 'press' | 'ding' | 'slide' | 'shut' | 'jolt' | 'tick' | 'step' | 'say'; x: number; y: number; z: number; v: number }
/** where it goes, and is there anything behind the doors when they open? */
interface Leg { to: number; blind: boolean }
/** copy: in the mirror, where they are, and turned away from them. Then it leaves. out: it stands in front of the doors, with its back to them */
interface Somebody { kind: 'copy' | 'out'; walk: Walk | null; x: number; z: number; yaw: number; t: number; off: number; tries: number }

type What = '' | 'brick' | 'back' | 'you';
const AWAY = 0, CALLED = 1, OPENING = 2, OPEN = 3, CLOSING = 4, RIDE = 5;
/** the last floor on the list */
const YOU = FLOORS.length - 1;
/** how long its doors take, and how far open they have to be for somebody to get through */
const OPENS = 1.8, SHUTS = 2.2, ENOUGH = 0.62;

export class Lift {
  /** supplied by the director: where it goes next, once that has been built */ deck: Place | null = null;
  /** they could want to know that soon */ wanted = false;
  inside = false; rides = 0; dial = 0.5; /** how fast it is, 0..1 */ speed = 0;
  /** they have been shown all it can do once: from now on it may also go back to where it has been */ get old(): boolean { return this.rides > 1 && !this.todo.length; }
  /** seconds, or how often: they have arrived somewhere, it has come without being called, bricks, whoever has their back to them, that one going out, the floor called YOU, and how many floors in a row they have stayed in */
  met = { ride: 0, itself: 0, brick: 0, back: 0, out: 0, you: 0, row: 0 };
  /** what is to be heard since the last time somebody has listened */ heard: Noise[] = [];

  private r: RNG; private at: Place | null = null; private state = AWAY; private t = 0;
  /** how far its doors are on their way: 0 shut, 1 open */ private k = 0;
  private floor: number; private way = 0; private lit = -1; private call = 0; private eta = 0; private alone = false; private hold = 0; private rest = 4;
  private stand = 0; private look = 0; private row = 0; /** by the number a place is made from: that stays when something in it changes */ private names = new Map<number, number>(); private came = new Set<number>();
  private legs: Leg[] = []; private from = 0; private T = 0; private brake = -1; private gone = false; private blind = false; private drop = 0; private glow = 0;
  private who: Somebody | null = null; private due = false; /** what they have not been shown yet, and how often that has been tried */ private todo: [What, number][] = [['brick', 0], ['back', 0], ['you', 0]];
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.floor = this.r.int(YOU); }

  /** it is doing something, and they are to be left alone until that is over */
  get busy(): boolean { return this.inside || this.state !== AWAY; }
  /** how much of the way in is free, and how much of its light gets out */
  get gape(): number { return smooth(0, 1, this.k); }
  get open(): number { return this.blind ? 0 : this.gape; }
  /** how shut in they are */
  get closed(): number { return this.inside ? 1 - this.open : 0; }
  /** for the tests */
  get now(): { state: number; k: number; floor: string; who: string; blind: boolean; row: number } { return { state: this.state, k: this.k, floor: FLOORS[this.floor], who: this.who ? this.who.kind + (this.who.walk ? '+' : '') : '', blind: this.blind, row: this.row }; }

  // --- what is drawn of it
  private parts = new WeakMap<GpuSheet, [number, number, number]>();
  /** where its doors are in that place, and the bricks. Null: nothing there moves */
  moves(g: GpuSheet): Moves | undefined {
    const s = g.b.sheet, c = s.cabin; if (!c) return undefined; let p = this.parts.get(g);
    if (p === undefined) { const f = (t: string, k: number): number => g.b.propMeshes.findIndex((m) => { const q = s.props[m.prop]; return q.type === t && (!k || q.p.s === k); }); p = [f('cabindoor', 1), f('cabindoor', -1), f('cabinblind', 0)]; this.parts.set(g, p); }
    const here = this.at?.g === g, e = (here ? this.gape : 0) * LEAF.go, a = (c.d * Math.PI) / 2, ux = Math.cos(a), uz = Math.sin(a);
    return new Map([[p[0], [ux * e, uz * e]], [p[1], [-ux * e, -uz * e]], [p[2], here && this.blind ? [DX[c.d] * 0.1, DZ[c.d] * 0.1] : null]]);
  }
  /** what its lamps show, see `lift` in shaders.ts */
  lamps(): number[] { return [this.floor, this.way, this.inside ? this.lit : -1, this.call, 0.75 * this.speed, this.drop, this.glow, 1]; }
  /** who is in the mirror */
  shown(): Body[] { const w = this.who; if (!w || w.kind !== 'copy' || this.at !== this.G.cur) return []; const you = this.G.others.you(); return [w.walk ? this.body(w) : { ...you, yaw: this.turned(you.yaw), phase: -you.phase }]; }
  /** who is in the room */
  folk(): Body[] { const w = this.who; return w && w.kind === 'out' && this.at === this.G.cur ? [this.body(w)] : []; }
  private body(w: Somebody): Body { const s = this.G.cur.s!, q = w.walk, x = q ? q.x : w.x, z = q ? q.z : w.z; return { x, y: floorAt(s, this.cell(x, z), x, z) / 100, z, yaw: q ? q.yaw : w.yaw, size: 1, phase: q ? q.phase : 0, step: q ? q.step : 0, nod: -0.05, veil: 1, light: this.G.others.light(x, z), on: w.kind === 'copy' ? 1 : 3 }; }
  /** a mirror would show the face of whoever looks into it. So that it is the back of their head, the other one has to look the other way */
  private turned(yaw: number): number { return wrapPi(Math.PI + this.at!.s!.cabin!.d * Math.PI - yaw); }
  /** there would be a door open, or somebody, who is not there in b */
  inTheWay(b: Place): boolean {
    const G = this.G, s = G.cur.s!, c = s.cabin; if (!c || b === G.cur || this.at !== G.cur) return false; const w = this.who, q = w?.walk ?? w; if (w?.kind === 'out' && G.vis.has(this.cell(q!.x, q!.z))) return true;
    return this.state !== AWAY && (G.vis.has(c.door) || G.vis.has(c.door + DX[c.d] + DZ[c.d] * s.w));
  }

  // --- where they are
  private cell(x: number, z: number): number { return Math.floor(z / CELL) * this.G.cur.s!.w + Math.floor(x / CELL); }
  /** in front of the doors, so many metres, and to the side of their middle */
  private rel(c: Cabin, x: number, z: number): [number, number] { const nx = DX[c.d], nz = DZ[c.d], a = x - c.x, b = z - c.z; return [a * nx + b * nz, a * nz - b * nx]; }
  /** in the way of the doors */
  private between(c: Cabin): boolean { const [f, u] = this.rel(c, this.G.P.x, this.G.P.z); return f > -0.31 && f < 0.52 && Math.abs(u) < 0.66; }
  private noise(k: Noise['k'], v = 1, x?: number, z?: number, y = 1.4): void { const c = this.at?.s?.cabin; if (c && this.heard.length < 12) this.heard.push({ k, x: x ?? c.x, y: this.G.P.y + y, z: z ?? c.z, v }); }
  /** do they see any of the mirror? */
  private sees(c: Cabin, half = Math.atan(this.G.tanV * this.G.aspect) + 0.09): boolean { const P = this.G.P, nx = DX[c.d], nz = DZ[c.d]; for (let i = -4; i <= 4; i++) { const u = i * 0.27, x = c.mx - nx * 1.1 - nz * u, z = c.mz - nz * 1.1 + nx * u; if (Math.abs(wrapPi(Math.atan2(x - P.camX, -(z - P.camZ)) - P.yaw)) < half) return true; } return false; }

  /** what this floor is called, now and whenever they come back */
  private name(p: Place): number { let n = this.names.get(p.spec.seed); if (n === undefined) this.names.set(p.spec.seed, (n = this.other())); return n; }
  /** a floor that nobody has been to */
  private other(): number { const used = new Set(this.names.values()), l = FLOORS.map((_, i) => i).filter((i) => i < YOU && i !== this.floor && !used.has(i)); return l.length ? this.r.pick(l) : (this.floor + 1 + this.r.int(YOU - 1)) % YOU; }

  // --- what it does
  /** they are somewhere else, and not because of it. There it is not open */
  private leave(p: Place): void { if (this.at?.s) shut(this.at.s, true); this.at = p; this.state = AWAY; this.k = this.t = this.stand = this.look = this.row = this.call = this.way = this.speed = this.glow = 0; this.rest = 3; this.blind = false; this.legs = []; this.who = null; this.G.P.bar = null; }
  private opens(hold: number): void { this.state = OPENING; this.t = 0; this.hold = hold; this.glow = 0; this.call = 0; this.way = 0; this.lit = -1; this.noise('slide', 1); if (!this.blind) shut(this.at!.s!, false); }
  /** it comes to them. alone: although nobody has called it */
  private comes(p: Place, alone: boolean): void {
    const to = this.name(p); if (this.floor === to) this.floor = this.other(); this.from = this.floor; this.alone = alone; this.state = CALLED; this.t = 0; this.way = to < this.floor ? 1 : -1; this.eta = clamp(1.6 + 0.42 * Math.abs(to - this.floor), 2.4, alone ? 3 : 5.4); this.came.add(p.spec.seed);
    if (!alone) { this.call = to < this.floor ? 2 : 1; this.noise('press', 1); }
  }
  /** where to, and what happens on the way there */
  private depart(): void {
    // first of all it goes somewhere. After that everything it can do comes once, in this order, and what they have not looked at once more. In a mirror that shows themselves there is no room for anybody else
    const r = this.r, known = this.deck ? this.names.get(this.deck.spec.seed) : undefined, can = (w: What): boolean => (w === 'back' ? !this.G.flip : w === 'you' ? known === undefined && ![...this.names.values()].includes(YOU) : true); this.alone = false; this.todo = this.todo.filter(([w, k]) => k < 2 && !(w === 'brick' ? this.met.brick : w === 'back' ? this.met.back : this.met.you));
    const first = this.todo.find(([w]) => can(w)); let what: What = ''; if (++this.rides > 1) { if (first) { what = first[0]; first[1]++; } else { what = r.weighted([['', 5], ['brick', 1.2], ['back', 0.9], ['you', 0.6]] as const); if (!can(what)) what = ''; } } const to = what === 'you' ? YOU : known ?? this.other(); this.name(this.at!); this.legs = [{ to, blind: false }]; if (what === 'brick') { let b = this.other(); for (let i = 0; i < 9 && (b === to || Math.abs(b - this.floor) > 6); i++) b = this.other(); this.legs.unshift({ to: b, blind: true }); }
    this.due = what === 'back'; this.gone = false; this.row++; this.goes();
  }
  private goes(): void { const l = this.legs[0]; if (l.to === this.floor) l.to = this.floor ? this.floor - 1 : 1; this.state = RIDE; this.t = 0; this.brake = -1; this.from = this.floor; this.way = l.to < this.floor ? 1 : -1; this.T = clamp(3.4 + 0.75 * Math.abs(l.to - this.floor), 5.6, 10.5); this.lit = l.to; this.noise('press', 0.5); }

  update(dt: number): void {
    const G = this.G, P = G.P, p = G.cur, s = p.s!, c = s.cabin; if (this.at !== p) this.leave(p); P.bar = null; this.wanted = false; if (!c) { this.inside = false; this.speed = 0; P.sway = damp(P.sway, 0, 6, dt); return; }
    const was = this.inside, [f, u] = this.rel(c, P.x, P.z), far = Math.hypot(f, u); this.inside = s.room[this.cell(P.x, P.z)] === c.room; this.t += dt; this.wanted = this.inside || this.state !== AWAY || (far < 13 && f > 0);
    const fast = this.speed;
    switch (this.state) {
      case AWAY: this.waits(p, c, dt, f, u, far); break;
      case CALLED: {
        const to = this.name(p), n = Math.abs(to - this.from), k = Math.min(n, Math.floor(clamp((this.t - 0.5) / (this.eta - 0.9), 0, 1) * n + 1e-6)), at = this.from + Math.sign(to - this.from) * k; if (at !== this.floor) this.floor = at; const q = clamp((this.t - this.eta + 0.9) / 0.9, 0, 1); this.glow = q ? (to > this.from ? 2 - q : -q) : 0;
        if (this.t > this.eta) { this.floor = to; this.noise('ding', 1); this.opens(this.alone ? 14 : 9); } break;
      }
      case OPENING: this.k = Math.min(1, this.k + dt / OPENS); if (this.k === 1) { this.state = OPEN; this.t = 0; this.noise('shut', 0.5); if (this.rides && !this.blind && this.inside) this.met.ride++; } break;
      case OPEN: {
        if (this.inside && !was) this.t = Math.max(this.t, this.hold - 2.4); if (!this.inside && was) { this.t = Math.min(this.t, this.hold - 4); this.row = 0; }
        if (this.between(c) || (this.who?.kind === 'copy' && this.who.walk && this.who.t < 6)) this.t = Math.min(this.t, this.hold - 1.7); if (this.alone && far < 11 && this.ahead(c, 0.7)) this.met.itself += dt; if (this.blind && this.inside) this.met.brick += dt;
        if (this.t > this.hold) { this.state = CLOSING; this.t = 0; this.noise('slide', 0.9); } break;
      }
      case CLOSING:
        if (!this.blind && this.between(c)) { this.opens(3.2); break; } this.k = Math.max(0, this.k - dt / SHUTS); if (this.k > 0) break; this.noise('shut', 0.8);
        if (this.blind) { this.blind = false; this.goes(); break; } shut(s, true); if (this.who?.kind === 'out') this.who = null; if (this.inside) this.depart(); else { this.state = AWAY; this.t = 0; this.rest = this.alone ? 9 : 5; this.row = 0; } break;
      case RIDE: this.riding(p, c, dt); break;
    }
    // half a door is as good as none
    if (this.k > 0 && this.gape < ENOUGH && !this.blind) { const h = 0.62, w = 0.03; P.bar = c.d & 1 ? [c.x - w, c.z - h, c.x + w, c.z + h] : [c.x - h, c.z - w, c.x + h, c.z + w]; }
    this.others(dt, c); this.met.row = Math.max(this.met.row, this.row); const push = dt > 0 ? clamp((this.speed - fast) / dt, -2, 2) * this.way : 0; P.sway = damp(P.sway, -0.017 * push, 7, dt) + Math.sin(G.time * 37) * 0.00035 * this.speed;
  }
  /** they look at its doors */
  private ahead(c: Cabin, off: number): boolean { const P = this.G.P; return Math.abs(wrapPi(Math.atan2(c.x - P.x, -(c.z - P.z)) - P.yaw)) < off && this.G.vis.has(c.door + DX[c.d] + DZ[c.d] * this.G.cur.s!.w); }
  private waits(p: Place, c: Cabin, dt: number, f: number, u: number, far: number): void {
    if (this.inside) { this.opens(9); return; } if (this.t < this.rest) return;
    this.stand = f > 0 && f < 1.45 && Math.abs(u) < 0.95 && this.ahead(c, 1.15) ? this.stand + dt : 0; if (this.stand > 0.75) { this.stand = 0; this.comes(p, false); return; }
    this.look = f > 1.2 && far < 8.5 && this.ahead(c, 0.62) ? this.look + dt : Math.max(0, this.look - dt * 0.3); if (!this.rides && !this.came.has(p.spec.seed) && this.look > 2.6) { this.look = 0; this.comes(p, true); }
  }
  private riding(p: Place, c: Cabin, dt: number): void {
    const G = this.G, leg = this.legs[0], last = this.legs.length === 1, b = this.deck; void c;
    if (last && !this.gone && this.t > 1 && b && b !== p && b.g && b.s?.cabin) { // from here on it is another place
      const T = across(p.s!.cabin!, b.s.cabin); if (G.boxed(b, T)) { this.gone = true; if (!this.names.has(b.spec.seed)) this.names.set(b.spec.seed, leg.to); this.at = b; G.swap(b, T, 'lift', FLOORS[leg.to]); }
    }
    if (this.brake < 0 && this.t > this.T - 1.4 && (!last || this.gone || this.t > this.T + 25)) this.brake = 0; if (this.brake >= 0) this.brake += dt;
    const v = this.brake >= 0 ? 1 - smooth(0, 1.25, this.brake) : smooth(0.5, 1.7, this.t); if ((this.speed === 0) !== (v === 0)) this.noise('jolt', v ? 1 : 0.8); this.speed = v; this.drop += v * this.way * 2.3 * dt;
    const n = Math.abs(leg.to - this.from), k = this.brake > 0.5 ? n : Math.min(n - 1, Math.floor(clamp((this.t - 1.2) / (this.T - 2), 0, 0.999) * n)), at = this.from + Math.sign(leg.to - this.from) * Math.max(0, k); if (at !== this.floor) { this.floor = at; this.noise('tick', 1); }
    if (this.brake < 1.7) return; this.speed = 0; this.legs.shift(); this.blind = leg.blind; this.noise('ding', 1); if (!leg.blind) this.noise('say', 1); if (leg.to === YOU && this.gone) this.waiting(this.at!.s!.cabin!); this.opens(leg.blind ? 3.6 : 8.5);
  }

  // --- those who are there
  /** somebody stands in front of the doors, and does not turn round */
  private waiting(c: Cabin): void { this.who = { kind: 'out', walk: null, x: c.x + DX[c.d] * 2.15, z: c.z + DZ[c.d] * 2.15, yaw: (c.d * Math.PI) / 2, t: 0, off: 0, tries: 0 }; }
  /** the nearest place where nobody sees them, from the mirror or from where the player is, and the way there */
  private hide(w: Somebody, x: number, z: number): Feet.Way | null {
    const G = this.G, p = G.cur, s = p.s!, c = s.cabin!, P = G.P, V = new VisibleSet(); if (w.kind === 'copy') V.compute360(s, c.mx - DX[c.d] * 0.8, c.mz - DZ[c.d] * 0.8, 40, 540); else V.compute360(s, P.camX, P.camZ, 40, 540); const f = Feet.spread(p, x, z, 22, w.kind === 'copy' ? null : (e) => s.room[e] !== c.room); let b = -1, bs = 1e9;
    for (const k of f.list) { const X = ((k % f.w) + 0.5) * Feet.GRAIN, Z = (((k / f.w) | 0) + 0.5) * Feet.GRAIN, m = f.far[k]; if (m < bs && m > 90 && ![[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].some(([i, j]) => V.has(this.cell(X + i, Z + j)))) { bs = m; b = k; } }
    if (b < 0) { for (const k of f.list) if (f.far[k] > bs || bs === 1e9) { bs = f.far[k]; b = k; } } if (b < 0) return null; const l = Feet.route(p, f, b); return l.length > 1 ? l : null;
  }
  private others(dt: number, c: Cabin): void {
    const G = this.G, P = G.P; let w = this.who;
    if (!w) { if (this.due && this.state === RIDE && this.t > 1.5 && this.t < this.T - 1 && this.inside && !this.sees(c)) { this.due = false; this.who = { kind: 'copy', walk: null, x: P.x, z: P.z, yaw: 0, t: 0, off: 0, tries: 0 }; } return; } // it is there as soon as nobody is looking
    const step = (q: Walk): void => { const h = Math.floor(q.phase / Math.PI), on = Feet.go(q, dt, w!.kind === 'copy' ? 0.92 : 0.86); if (Math.floor(q.phase / Math.PI) !== h) this.noise('step', w!.kind === 'copy' ? 0.8 : 0.7, q.x, q.z, 0.05); if (!on) w!.off += dt; };
    if (w.kind === 'copy') {
      const seen = this.inside && this.sees(c, 0.55); if (!w.walk) { if (seen) this.met.back += dt; if (!this.inside || (this.state === OPEN && !this.blind && (w.t += dt) > 0.9)) { const l = this.hide(w, P.x, P.z); w.t = 0; if (l) w.walk = Feet.start(l, this.turned(P.yaw), 0); else this.who = null; } return; } // it was their floor
      w.t += dt; if (seen) this.met.out += dt; step(w.walk); if (w.off > 0.2 || w.t > 20) this.who = null; return;
    }
    const x = w.walk?.x ?? w.x, z = w.walk?.z ?? w.z, on = G.vis.has(this.cell(x, z)) && Math.abs(wrapPi(Math.atan2(x - P.x, -(z - P.z)) - P.yaw)) < 0.75; P.met = [x, z]; if (on && this.k > 0.5) this.met.you += dt;
    if (!w.walk) { if (this.k > 0.9) w.t += dt; if (w.t > 1.5) { const l = this.hide(w, x, z); w.t = 0; if (l) w.walk = Feet.start(l, w.yaw, 0); else if (++w.tries > 3) w.t = -4; } return; }
    w.t += dt; step(w.walk); if (w.off > 0.25) { if (!on || w.tries > 5) { this.who = null; return; } w.tries++; const l = this.hide(w, x, z); w.off = 0; if (l) w.walk = Feet.start(l, w.walk.yaw, w.walk.phase); } // they have gone after them
  }
}
