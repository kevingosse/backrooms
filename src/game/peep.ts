/**
 * The small glass eyes in doors. None of these doors opens, but whoever goes up to one and looks closely into its eye sees what is on
 * the other side: a room, seen from a door. When they straighten up again they stand in front of that door, and the room is behind them.
 * Except for whoever was in it.
 *
 * Sometimes it is the room they are in, seen from the door across. Somebody stands at a door over there and has their back to us. And
 * after a while there is somebody behind them.
 *
 * And now and then somebody knocks, on a door they have just gone past.
 */
import { IDENT, Iso, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { RNG } from '../core/rng.ts';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math.ts';
import type { Body, Pose } from '../render/renderer.ts';
import { eyeAt } from '../gen/props_rooms.ts';
import { CELL, HALF, PropInst, Sheet, floorAt, isFull, isOpen } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Input } from './player.ts';
import { Walk, clear, free, go, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

/** the eye of a door: where its glass is, and which way it looks */
export interface Hole { p: PropInst; x: number; y: number; z: number; nx: number; nz: number }
/** a place with the same door in the same wall, and what has to be done when they are taken there */
export interface Other { p: Place; T: Iso; go: () => void }
type Tale = 'empty' | 'far' | 'own' | 'near' | 'gone' | 'dark';
export interface View { p: Place; pose: Pose; vis: VisibleSet; folk: Body[]; free: Iso; tan: number }
interface One { x: number; z: number; yaw: number; phase: number; step: number; nod: number; arm: number; w: Walk | null; k: number; t: number; /** how much of the last step is done */ e: number }

/** how far round one sees through it (from the middle), and the tangent of that for the picture it is made from. How long it takes to bend down to it, and to get up again */
const ROUND = 0.92, TAN = Math.tan(ROUND) + 0.02, LEAN = 0.62, SHUT = 0.2, RISE = 0.45, WIDE = 0.45;
/** how far from the door they stand meanwhile */
export const NEXT = 0.42;
const known = new WeakMap<Sheet, Hole[]>();
export function holes(s: Sheet): Hole[] {
  let l = known.get(s); if (l) return l; l = [];
  if (!s.tile) for (const p of s.props) {
    if (p.type !== 'door' || !p.p.peep || p.p.ajar || Object.keys(p.p).some((k) => /^(q.|lo|art)$/.test(k))) continue;
    const a = (p.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a); if (isFull(s, Math.floor((p.x + nx * 0.3) / CELL), Math.floor((p.z + nz * 0.3) / CELL), Math.abs(nx) > 0.5 ? (nx > 0 ? 1 : 3) : nz > 0 ? 2 : 0)) continue; /* there is a wall right behind them: nothing to be seen */ l.push({ p, x: p.x + nx * 0.023, y: p.y + eyeAt((p.p.h as number) ?? 2.02), z: p.z + nz * 0.023, nx, nz });
  }
  known.set(s, l); return l;
}

export class Peep {
  /** for how many seconds they have looked: through one at all, at somebody who is in that room, at their own back, at somebody behind it, at the hand of somebody who does not like it, and at a door that somebody has knocked on */
  met = { hole: 0, far: 0, own: 0, behind: 0, thumb: 0, knock: 0 };
  /** 0 no. 1 they bend down to it. 2 they look through it. 3 they get up again */
  k = 0; dial = 0.5; /** how often they have looked through one */ n = 0;
  heard: { k: 'knock' | 'walk' | 'dull'; x: number; y: number; z: number; v: number }[] = [];
  tale: Tale = 'empty'; private todo: Tale[] = ['empty', 'far', 'own', 'near'];
  private h: Hole | null = null; private t = 0; private aim = 0; private close = 0; /** how long they have been leaning on the door */ private shove = 0; private push = false; private off = 9; private wide = 0; private held = true; private leave = false; private px = 0; private py = 0; private raw = 0;
  private seen: { p: Place; T: Iso; go: (() => void) | null; pose: Pose; who: One | null; lid: number } | null = null; private V = new VisibleSet(); private crossed = false; private going = false; /** where they stood, and where they stand while they do this */ private from = { x: 0, z: 0, yaw: 0, pitch: 0 }; private to = { x: 0, z: 0, yaw: 0, pitch: -0.1 };
  /** the one that is darker than it should be */ private spot: { x: number; y: number; z: number; from: number; to: number; v: number; dim: number[][] | null } | null = null; private hint = 0;
  private nextKnock: number; private caller: Hole | null = null; private called = -99; private again = 0; private r: RNG; private around = new VisibleSet();
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.nextKnock = this.r.range(80, 150); }

  /** what they see is not what is around them, so nothing there may be exchanged, except by this */
  get blocks(): boolean { return (this.k > 0 && !this.going) || (!!this.spot && this.dark() < 0.98 && this.inView(this.spot.x, this.spot.z)); }
  private inView(x: number, z: number): boolean { const s = this.G.cur.s!, c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); return this.G.vis.has(c); }

  /** what is left for their legs and their head while they do this */
  take(i: Input): Input {
    const on = i.fwd !== 0 || i.side !== 0; this.push = i.fwd > 0; if (!this.k) return i; if (!on) this.held = false;
    if (this.k === 2) { this.px = clamp(this.px + i.dyaw * 0.5, -0.32, 0.32); this.py = clamp(this.py + i.dpitch * 0.5, -0.3, 0.3); this.raw = damp(this.raw, 0, 0.6, 1 / 60) + Math.hypot(i.dyaw, i.dpitch); }
    if (this.k < 3 && ((on && (!this.held || i.fwd < 0)) || this.raw > 1.5)) this.leave = true;
    return { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 };
  }

  /** the one they stand in front of, how far away it is from their eye, and how far from the middle of what they look at */
  private nearest(): { h: Hole; d: number; a: number } | null {
    const P = this.G.P, x = P.camX, y = P.eye, z = P.camZ, c = Math.cos(P.pitch), fx = Math.sin(P.yaw) * c, fy = Math.sin(P.pitch), fz = -Math.cos(P.yaw) * c; let b: { h: Hole; d: number; a: number } | null = null, bd = 3.4;
    for (const h of holes(this.G.cur.s!)) { const dx = h.x - x, dy = h.y - y, dz = h.z - z, d = Math.hypot(dx, dy, dz); if (d >= bd || -(dx * h.nx + dz * h.nz) < 0.12 || Math.abs(dy) > 0.42 || !this.inView(h.x + h.nx * 0.2, h.z + h.nz * 0.2)) continue; bd = d; b = { h, d, a: Math.acos(clamp((dx * fx + dy * fy + dz * fz) / d, -1, 1)) }; } return b;
  }

  update(dt: number): void {
    const G = this.G, P = G.P, t = G.time; if (G.cur.spec.loop || G.upside.on || G.plunge.on) { this.k = 0; return; } this.t += dt; if (!this.k) this.knock(dt);
    if (this.k === 0) {
      const o = this.nearest(); this.off = o && o.d < 1 && o.a < (o.d < 0.5 ? 0.85 : 0.4) ? this.off : this.off + dt; if (!o) { this.aim = this.close = this.shove = 0; return; }
      this.close = o.d < 2.6 && o.a < 0.65 ? this.close + dt : 0; if (this.close > 0.3) this.G.behindDoor(o.h); // it takes a moment to build what is behind a door
      if (!this.met.hole && o.d < 3.2 && o.a < 0.5 && t > this.hint) { this.hint = t + 13; this.spot = { ...this.at(o.h), from: t, to: t + 2.4, v: 0.04, dim: [[0.2, 0.6], [1, 2.1]] }; } // somebody has just gone past on the other side
      const still = o.d < 0.8 && P.speed < 0.3 && this.off > 0.5; this.aim = still && o.a < (o.d < 0.4 ? 0.46 : this.caller === o.h ? 0.3 : 0.21) ? this.aim + dt : 0; /* from right in front of it the eye is well below their own */ this.shove = still && this.push && o.d < 0.4 && o.a < 0.7 ? this.shove + dt : 0; /* the door does not open */ if (this.aim > 0.42 || this.shove > 1.1) this.begin(o.h);
    } else if (this.k === 1) { this.step(); if (this.leave) { this.k = 3; this.t = SHUT + RISE * (1 - clamp(this.t / LEAN, 0, 1)); this.crossed = true; return; } if (this.t > LEAN) { this.k = 2; this.t = 0; this.wide = 0; } }
    else if (this.k === 2) {
      if (!this.seen) this.prepare(); const v = this.seen; if (v) { if (!this.wide) G.R.firstExpo = true; this.wide = Math.min(1, this.wide + dt / 0.5); if (this.wide === 1) this.play(v, dt); } if (this.leave && (this.t > 0.3 || !v)) { this.k = 3; this.t = 0; this.crossed = false; }
    } else {
      if (this.t < SHUT) return; if (!this.crossed) { this.crossed = true; this.cross(); G.R.firstExpo = true; } if (this.t >= SHUT + RISE) { this.k = 0; this.off = 0; this.aim = 0; this.h = null; this.seen = null; }
    }
  }
  /** one has to stand right in front of it */
  private step(): void { const P = this.G.P, a = this.from, b = this.to, u = clamp(this.t / LEAN, 0, 1), e = u * u * (3 - 2 * u); P.x = lerp(a.x, b.x, e); P.z = lerp(a.z, b.z, e); P.yaw = a.yaw + wrapPi(b.yaw - a.yaw) * e; P.pitch = lerp(a.pitch, b.pitch, e); }
  private at(h: Hole): { x: number; y: number; z: number } { return { x: h.x, y: h.y, z: h.z }; }

  private begin(h: Hole): void { const P = this.G.P; this.from = { x: P.x, z: P.z, yaw: P.yaw, pitch: P.pitch }; this.to = { x: h.x + h.nx * NEXT, z: h.z + h.nz * NEXT, yaw: Math.atan2(-h.nx, h.nz), pitch: -0.1 }; if (!free(this.G.cur, this.to.x, this.to.z)) Object.assign(this.to, { x: P.x, z: P.z }); this.h = h; this.k = 1; this.shove = this.t = this.px = this.py = this.raw = this.wide = 0; this.held = true; this.leave = false; this.seen = null; this.tale = this.choose(h); this.G.wait(20); }
  private choose(h: Hole): Tale {
    const t = this.G.time, can = this.G.behindDoor(h) !== null, own = !!this.across(h), fit = (k: Tale): boolean => (k === 'own' ? own : k === 'dark' || can); if (this.spot && this.spot.v === 0 && t < this.spot.to && Math.hypot(this.spot.x - h.x, this.spot.z - h.z) < 0.05) return 'dark';
    if (this.caller === h && t - this.called < 20 && can) return 'gone'; for (const k of this.todo) if (fit(k)) return k;
    const l = ([['empty', 4], ['far', 2.4], ['own', 2], ['near', 1], ['gone', 1.2]] as [Tale, number][]).filter(([k]) => fit(k) && (k === 'empty' || k !== this.tale)); return l.length ? this.r.weighted(l) : 'dark';
  }

  /** the eye they are seen from if this very room is on the other side: that of the door across, or a hole in the wall there */
  private across(h: Hole): { x: number; z: number } | null {
    const G = this.G, s = G.cur.s!, b = G.cur.g!.b, bare = (x: number, z: number, y0: number, y1: number, r: number): boolean => { const c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); if (!s.open[c]) return false; for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) { const o = b.col[b.colList[i]]; if (y0 > o.y1 || y1 < o.y0) continue; const a = (o.yaw * Math.PI) / 180, dx = x - o.x, dz = z - o.z, u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a); if (o.t === 1 ? Math.hypot(dx, dz) < o.hx + r : Math.abs(u) < o.hx + r && Math.abs(v) < o.hz + r) return false; } return true; };
    let X = Math.floor((h.x + h.nx * 0.2) / CELL), Z = Math.floor((h.z + h.nz * 0.2) / CELL), n = 0; const d = Math.abs(h.nx) > 0.5 ? (h.nx > 0 ? 1 : 3) : h.nz > 0 ? 2 : 0, ix = Math.round(h.nx), iz = Math.round(h.nz), floor = s.floorH[Z * s.w + X];
    while (n < 7 && !isFull(s, X, Z, d)) { X += ix; Z += iz; n++; if (!isOpen(s, X, Z) || Math.abs(s.floorH[Z * s.w + X] - floor) > 30) return null; } if (n === 7) return null;
    const wall = ix ? (X + (ix > 0 ? 1 : 0)) * CELL : (Z + (iz > 0 ? 1 : 0)) * CELL, far = Math.abs(wall - (ix ? h.x : h.z)) - HALF; if (far < 1.75) return null;
    const door = holes(s).filter((o) => o !== h && o.nx * h.nx + o.nz * h.nz < -0.9 && Math.abs(o.y - h.y) < 0.3).map((o) => ({ o, e: (o.x - h.x) * h.nx + (o.z - h.z) * h.nz, u: Math.abs((o.x - h.x) * h.nz) + Math.abs((o.z - h.z) * h.nx) })).filter((q) => Math.abs(q.e - far) < 0.2 && q.u < Math.min(2, far * 0.6)).sort((p, q) => p.u - q.u)[0];
    const at = door ? { x: door.o.x + door.o.nx * 0.03, z: door.o.z + door.o.nz * 0.03 } : { x: h.x + h.nx * (far - 0.05), z: h.z + h.nz * (far - 0.05) }; if (!bare(at.x, at.z, h.y - 0.1, h.y + 0.1, 0.04)) return null;
    const ex = h.x + h.nx * 0.5, ez = h.z + h.nz * 0.5; return [-0.7, -0.05].every((y) => [-0.2, 0.2].every((u) => clear(G.cur, [at.x, h.y, at.z], [ex - h.nz * u, h.y + y, ez + h.nx * u]))) ? at : null;
  }

  /** what is on the other side of this one, today */
  private prepare(): void {
    const G = this.G, h = this.h!, s = G.cur.s!, to = (p: Place, T: Iso, x: number, z: number, y: number, yaw: number, act: (() => void) | null): void => { this.seen = { p, T, go: act, pose: { x, y, z, yaw, pitch: 0, roll: 0 }, who: null, lid: 1 }; this.V.compute360(p.s!, x, z, p.s!.far, 960); };
    if (this.tale !== 'own' && this.tale !== 'dark') {
      const o = G.behindDoor(h); if (o === undefined && this.t < 3) return; if (!o) this.tale = this.across(h) ? 'own' : 'dark';
      else { const x = isoPX(o.T, h.x / CELL, h.z / CELL) * CELL, z = isoPZ(o.T, h.x / CELL, h.z / CELL) * CELL, yaw = wrapPi(Math.atan2(h.nx, -h.nz) + (o.T.k * Math.PI) / 2); to(o.p, o.T, x + Math.sin(yaw) * 0.015, z - Math.cos(yaw) * 0.015, h.y + (o.T.ty ?? 0) / 100, yaw, o.go); if (this.tale === 'gone' && !this.leaves()) this.tale = 'far'; if (this.tale === 'near' && !this.comes()) this.tale = 'far'; if (this.tale === 'far' && !this.stands()) this.tale = 'empty'; }
    }
    if (this.tale === 'own') { const a = this.across(h); if (a) { to(G.cur, IDENT, a.x, a.z, h.y, Math.atan2(G.P.x - a.x, -(G.P.z - a.z)), null); this.follow(); } else this.tale = 'dark'; }
    if (this.tale === 'dark') { to(G.cur, IDENT, h.x + h.nx * 0.03, h.z + h.nz * 0.03, h.y, Math.atan2(h.nx, -h.nz), null); this.seen!.lid = 0; } void s;
    this.n++; G.scribe.say('It looks through a door.', 90, 0.6);
  }
  /** how well one would see somebody there, 0..1. In some rooms nothing is on */
  private lit(p: Place, x: number, z: number): number { const l = this.light(p, x, z), v = l[0] + l[1] + l[2]; return v < 0.2 ? 0 : Math.min(1, v / 0.5); }
  private one(x: number, z: number, yaw: number): One { return { x, z, yaw, phase: 0, step: 0, nod: 0, arm: 0, w: null, k: 0, t: 0, e: 0 }; }
  private lens(x: number, z: number): number { const v = this.seen!.pose; return Math.atan2(v.x - x, -(v.z - z)); }
  /** somebody somewhere in that room, with their back to the door */
  private stands(): boolean {
    const v = this.seen!, p = v.p, s = p.s!, l: [[number, number, number], number][] = [], y = floorAt(s, this.cell(p, v.pose.x, v.pose.z), v.pose.x, v.pose.z); for (let i = 0; i < this.V.n; i++) { const c = this.V.list[i], x = ((c % s.w) + 0.5) * CELL, z = (((c / s.w) | 0) + 0.5) * CELL, dx = x - v.pose.x, dz = z - v.pose.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, -dz), a = Math.abs(wrapPi(yaw - v.pose.yaw)); if (d < 2.1 || d > 6.6 || a > 0.6 || Math.abs(s.floorH[c] - y) > 20 || s.tilt[c] || !free(p, x, z) || ![-0.24, 0.24].every((u) => clear(p, [v.pose.x, v.pose.y, v.pose.z], [x + Math.cos(yaw) * u, v.pose.y - 0.2, z + Math.sin(yaw) * u]))) continue; const k = this.lit(p, x, z); if (k) l.push([[x, z, yaw], (1.2 - a) * (d < 5 ? 2 : 1) * k]); }
    if (!l.length) return false; const [x, z, yaw] = this.r.weighted(l); v.who = this.one(x, z, yaw + this.r.range(-0.22, 0.22)); return true;
  }
  /** somebody who has just been at the door, and goes away */
  private leaves(): boolean {
    const v = this.seen!, p = v.p, s = p.s!, { x, z, yaw } = v.pose; for (const u of [0.22, -0.22, 0]) for (const e of [1, 0.75]) {
      const X = x + Math.sin(yaw) * e + Math.cos(yaw) * u, Z = z - Math.cos(yaw) * e + Math.sin(yaw) * u; if (!free(p, X, Z) || !this.lit(p, X, Z)) continue; const f = spread(p, X, Z, 11); let b = -1, bs = 1e9; for (const k of f.list) { const m = f.far[k] / 50, c = Math.floor((((k / f.w) | 0) + 0.5) / 6) * s.w + Math.floor(((k % f.w) + 0.5) / 6), q = Math.abs(m - 4.5) + (this.V.has(c) ? 6 : 0); if (m > 2.2 && q < bs) { bs = q; b = k; } }
      if (b < 0) continue; const way = route(p, f, b); if (way.length < 2) continue; v.who = this.one(X, Z, yaw); v.who.w = start(way, yaw); return true;
    } return false;
  }
  /** somebody who stands in front of the door and waits until it is opened */
  private comes(): boolean {
    const v = this.seen!, { x, z, yaw } = v.pose, a = yaw + Math.PI, X = x + Math.sin(yaw) * 0.56 + Math.cos(a) * 0.23, Z = z - Math.cos(yaw) * 0.56 + Math.sin(a) * 0.23, e = 0.86; if (!this.lit(v.p, X, Z) || !free(v.p, X + Math.sin(yaw) * e, Z - Math.cos(yaw) * e) || !free(v.p, X + Math.sin(yaw) * 0.1, Z - Math.cos(yaw) * 0.1)) return false; v.who = this.one(X + Math.sin(yaw) * e, Z - Math.cos(yaw) * e, wrapPi(a)); return true;
  }
  /** where they stand themselves: somebody who will come and stand behind them */
  private follow(): void {
    const G = this.G, P = G.P, v = this.seen!, h = this.h!, p = v.p, s = p.s!, two = this.r.chance(0.5) ? [1, -1] : [-1, 1]; for (const [side, off] of [...two.map((q) => [q, 0.44]), ...two.map((q) => [q, 0.17])]) { // in a narrow place they have to stand right behind them
      const x = P.x + h.nx * 0.82 - h.nz * side * off, z = P.z + h.nz * 0.82 + h.nx * side * off; if (!free(p, x, z)) continue; const f = spread(p, x, z, 13); let b = -1, bs = 1e9;
      for (const k of f.list) { const X = ((k % f.w) + 0.5) * 0.2, Z = (((k / f.w) | 0) + 0.5) * 0.2, m = f.far[k] / 50, c = this.cell(p, X, Z), out = !this.V.has(c) || Math.abs(wrapPi(Math.atan2(X - v.pose.x, -(Z - v.pose.z)) - v.pose.yaw)) > ROUND + 0.25; if (!out || m < 3 || s.tilt[c]) continue; const q = Math.abs(m - 5.5); if (q < bs) { bs = q; b = k; } }
      if (b < 0) continue; const way = route(p, f, b).reverse(); if (way.length < 2) continue; const w = start(way, Math.atan2(way[1][0] - way[0][0], -(way[1][1] - way[0][1]))); v.who = this.one(w.x, w.z, w.yaw); v.who.w = w; v.who.arm = 0; this.side = side; return;
    }
  }
  private side = 1;
  private cell(p: Place, x: number, z: number): number { return Math.floor(z / CELL) * p.s!.w + Math.floor(x / CELL); }

  private play(v: NonNullable<Peep['seen']>, dt: number): void {
    const G = this.G, P = G.P, o = v.who, h = this.h!, i = this.todo.indexOf(this.tale); if (i >= 0 && this.t > 1.2) this.todo.splice(i, 1); if (this.tale !== 'dark') this.met.hole += dt; if (this.tale === 'own') { this.met.own += dt; if (this.met.own > 2) G.scribe.say('It sees somebody from behind.', 400); } if (!o) return; o.t += dt;
    const turn = (to: number, rate: number): number => { const d = wrapPi(to - o.yaw); o.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); }, nod = (): void => { const d = Math.hypot(v.pose.x - o.x, v.pose.z - o.z); o.nod = damp(o.nod, Math.atan2(v.pose.y - this.floor(v.p, o.x, o.z) - 1.62, Math.max(0.4, d)), 3, dt); };
    if (this.tale === 'far') { this.met.far += dt; if (o.t > 2.6) { const d = turn(this.lens(o.x, o.z), 1.5); o.step = damp(o.step, d > 0.08 ? 0.12 : 0, 8, dt); if (d > 0.08) o.phase += dt * 4.6; else nod(); } }
    else if (this.tale === 'gone') { if (!o.w) return; const was = Math.floor(o.w.phase / Math.PI), on = go(o.w, dt, 0.86); Object.assign(o, { x: o.w.x, z: o.w.z, yaw: o.w.yaw, phase: o.w.phase, step: o.w.step }); if (Math.floor(o.w.phase / Math.PI) !== was) this.heard.push({ k: 'dull', ...this.at(h), v: clamp(1.1 / (1 + Math.hypot(o.x - v.pose.x, o.z - v.pose.z) * 0.35), 0.15, 0.8) }); if (this.V.has(this.cell(v.p, o.x, o.z))) this.met.far += dt; if (!on) { if (!this.V.has(this.cell(v.p, o.x, o.z))) v.who = null; else o.w = null; } }
    else if (this.tale === 'near') {
      nod(); if (o.k === 0 && o.t > 2.5) { o.k = 1; o.t = 0; } if (o.k === 1) { const d = 0.86, u = Math.min(o.t / 1.25, 1), e = u * u * (3 - 2 * u), was = Math.floor(o.phase / Math.PI), a = o.yaw; o.x += Math.sin(a) * d * (e - o.e); o.z -= Math.cos(a) * d * (e - o.e); o.phase += (e - o.e) * d * 4.15; o.e = e; o.step = damp(o.step, u < 0.85 ? 0.24 : 0, 8, dt); if (Math.floor(o.phase / Math.PI) !== was) this.heard.push({ k: 'dull', ...this.at(h), v: 0.8 }); if (u === 1) { o.k = 2; o.t = 0; } }
      if (o.k === 2) { o.step = damp(o.step, 0, 8, dt); if (o.t > 0.7) o.arm = Math.min(1, o.arm + dt / 1.1); v.lid = 1 - smooth(0.74, 0.97, o.arm); if (v.lid < 0.1) this.met.thumb += dt; }
    } else if (this.tale === 'own') {
      if (!o.w || (o.k === 0 && o.t < 2.4)) return; if (o.k === 0) { o.k = 1; o.t = 0; } if (o.k === 1) { const was = Math.floor(o.w.phase / Math.PI), on = go(o.w, dt, 0.8); Object.assign(o, { x: o.w.x, z: o.w.z, yaw: o.w.yaw, phase: o.w.phase, step: o.w.step }); if (Math.floor(o.w.phase / Math.PI) !== was) this.heard.push({ k: 'walk', x: o.x, y: this.floor(v.p, o.x, o.z), z: o.z, v: 0.8 }); if (!on) { o.k = 2; o.t = 0; } }
      if (o.k === 2) { this.met.behind += dt; const d = turn(Math.atan2(P.x - o.x, -(P.z - o.z)), 2.2); o.step = damp(o.step, d > 0.1 ? 0.1 : 0, 8, dt); G.scribe.say('There is nobody behind it.', 1e9, 1.5); if (o.t > 3.4) o.arm = clamp(o.arm + (this.side * dt) / 2.4, -0.8, 0.8); }
      else if (this.inPicture(v, o.x, o.z)) this.met.behind += dt;
    }
  }
  private inPicture(v: NonNullable<Peep['seen']>, x: number, z: number): boolean { return this.V.has(this.cell(v.p, x, z)) && Math.abs(wrapPi(Math.atan2(x - v.pose.x, -(z - v.pose.z)) - v.pose.yaw)) < ROUND - 0.1; }
  private floor(p: Place, x: number, z: number): number { return floorAt(p.s!, this.cell(p, x, z), x, z) / 100; }

  /** it is dark for a moment. Then they stand at the other door, if it looks the same from where they are */
  private cross(): void {
    const G = this.G, v = this.seen, t = G.time; if (!v) return; const h = this.h!; if (this.tale === 'near') { this.spot = { ...this.at(h), from: t, to: t + 9, v: v.lid < 0.5 ? 0 : 0.02, dim: null }; this.caller = null; return; } if (v.p === G.cur) return;
    this.spot = null; this.going = true; const ok = G.same(v.p, v.T); if (ok) { v.go?.(); G.swap(v.p, v.T, 'eye', this.tale); G.see(); G.inhale(); } this.going = false; if (!ok) return; this.caller = null; const x = isoPX(v.T, h.x / CELL, h.z / CELL) * CELL, z = isoPZ(v.T, h.x / CELL, h.z / CELL) * CELL, l = holes(G.cur.s!).filter((o) => Math.hypot(o.x - x, o.z - z) < 0.1); if (l[0]) this.h = l[0];
    if (l[0] && v.who) this.spot = { ...this.at(l[0]), from: t, to: t + 7.5, v: 0.03, dim: [[1.6, 6.8]] }; // now there is somebody on the other side who looks through it
  }

  /** somebody knocks, but only when they have already gone past */
  private knock(dt: number): void {
    const G = this.G, P = G.P, t = G.time, c = this.caller, s = G.cur.s!; if (c && !holes(s).includes(c)) this.caller = null;
    if (this.caller && t - this.called < 16) { const h = this.caller, a = Math.abs(wrapPi(Math.atan2(h.x - P.x, -(h.z - P.z)) - P.yaw)), d = Math.hypot(h.x - P.x, h.z - P.z); if (a < 0.5 && this.inView(h.x + h.nx * 0.2, h.z + h.nz * 0.2)) this.met.knock += dt; if (this.again && t > this.again) { this.again = 0; if (a > 1 && d < 9) { this.rap(h, 0.9); this.called = t; } } return; }
    if (t < this.nextKnock || P.speed < 0.4 || G.others.list.some((o) => o.veil > 0)) return; this.nextKnock = t + 1.5; const l = holes(s); if (!l.length) return; this.around.compute360(s, P.x, P.z, 9, 360);
    const q = l.filter((h) => { const dx = h.x - P.x, dz = h.z - P.z, d = Math.hypot(dx, dz), c = Math.floor((h.z + h.nz * 0.2) / CELL) * s.w + Math.floor((h.x + h.nx * 0.2) / CELL); return d > 1.7 && d < 6.5 && Math.abs(h.y - P.eye) < 0.5 && dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw) < -0.3 * d && -(dx * h.nx + dz * h.nz) > 0.25 && this.around.has(c); });
    if (!q.length) return; const h = this.r.pick(q); this.caller = h; this.called = t; this.again = t + this.r.range(4, 6); this.nextKnock = t + lerp(520, 230, this.dial) * this.r.range(0.8, 1.3); this.rap(h, 1); G.wait(14); this.spot = { ...this.at(h), from: t, to: t + 14, v: 0.03, dim: [[0, 5], [6.1, 8.4]] };
  }
  private rap(h: Hole, v: number): void { this.heard.push({ k: 'knock', x: h.x, y: h.y - 0.1, z: h.z, v }); }

  /** how bright the one is that is not like the others */
  private dark(): number { const o = this.spot, t = this.G.time; if (!o || t < o.from || t > o.to) return 1; const e = (a: number, b: number): number => smooth(a - 0.1, a + 0.08, t - o.from) * (1 - smooth(b - 0.08, b + 0.1, t - o.from)); return o.dim ? 1 - (1 - o.v) * Math.max(...o.dim.map(([a, b]) => e(a, b))) : lerp(1, o.v, 1 - smooth(o.to - 0.5, o.to, t)); }
  eye(): number[] | null { const o = this.spot; return o ? [o.x, o.y, o.z, this.dark()] : null; }
  /** how large the hole is that they see something through, how far round, how soft its edge is, the tangent for its picture, and how bright it is in there */
  hole(): number[] | null {
    if (!this.k || this.G.demo) return null; const e = this.lean(); if (this.k === 1 || (this.k === 3 && this.t >= SHUT)) return [lerp(1.35, 0.012, Math.pow(e, 0.6)), 0, 0.45, 1, 1];
    const w = this.k === 2 ? this.wide : this.wide * (1 - clamp(this.t / SHUT, 0, 1)), k = w * w * (3 - 2 * w); return [lerp(0.012, WIDE, k), ROUND, lerp(0.5, 0.09, k), TAN, this.seen ? this.seen.lid : 0];
  }
  /** how far they have bent down to it, 0..1 */
  private lean(): number { const u = this.k === 1 ? clamp(this.t / LEAN, 0, 1) : this.k === 2 ? 1 : this.k === 3 ? 1 - clamp((this.t - SHUT) / RISE, 0, 1) : 0; return u * u * (3 - 2 * u); }
  /** where their eye is meanwhile */
  pose(q: Pose): Pose { const h = this.h; if (!h || !this.k) return q; const e = this.lean(); return { x: lerp(q.x, h.x + h.nx * 0.12, e), y: lerp(q.y, h.y, e), z: lerp(q.z, h.z + h.nz * 0.12, e), yaw: q.yaw + wrapPi(Math.atan2(-h.nx, h.nz) - q.yaw) * e, pitch: q.pitch * (1 - e), roll: q.roll }; }
  /** and what they see through it */
  view(): View | null {
    const v = this.seen, G = this.G; if (!v || !(this.k === 2 || (this.k === 3 && this.t < SHUT))) return null; const o = v.who, folk: Body[] = []; if (this.tale === 'own') folk.push({ ...G.others.you(), nod: clamp(G.P.pitch - 0.1 + this.py, -0.6, 0.4), yaw: G.P.yaw + this.px }); if (o && !(this.tale === 'own' && o.k === 0)) folk.push({ x: o.x, y: this.floor(v.p, o.x, o.z), z: o.z, yaw: o.yaw, size: 1, phase: o.phase, step: o.step, nod: o.nod, arm: o.arm, veil: 1, light: this.light(v.p, o.x, o.z), on: 3 });
    return { p: v.p, pose: { ...v.pose, yaw: v.pose.yaw + (this.tale === 'own' ? 0 : this.px), pitch: this.tale === 'own' ? 0 : this.py }, vis: this.V, folk, free: v.p === G.cur ? G.cur.free : isoMul(G.cur.free, isoInv(v.T)), tan: TAN };
  }
  private light(p: Place, x: number, z: number): number[] { const G = this.G, s = p.s!, c = this.cell(p, x, z) * 4, f = p.g!.b.floorLight, a = f[c + 3] ?? 0, l = p === G.cur ? G.lamp : G.lamps(+(s.tags.film ?? 0), 0); return [0, 1, 2].map((k) => (f[c + k] ?? 0) + a * l[k]); }
}
