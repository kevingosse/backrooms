/**
 * The room everything else is watched from. Nobody has ever seen a camera out there, but there must have been one wherever they went, and what it
 * saw has been kept. So this is what it looks like when somebody is moved: on one picture they stand there and look at a wall, and then they
 * are gone, and on the next one, where there was nobody, they stand and look at a wall.
 *
 * After that it shows how they came in here. Then it shows them now. And then it does not stop: the time on the picture gets ahead of the time above it.
 * They turn round and go. The room is empty, although they are still standing in it. Some time later somebody comes in and stands where they stand.
 *
 * The next time they are here there is somebody who has gone all the ways they have gone, a little later. The time after that every picture is of
 * this room, and they are on all of them, for a while. And in the end nothing is on but one: a place they have not been to yet.
 */
import { DX, DZ, IDENT } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { ATTRACTOR_IDS } from '../gen/attractors.ts';
import { BIOMES, CLEAR, THIN } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import { EYE_AT, GLASS, LED_Y, TUBES } from '../gen/props_watch.ts';
import type { Body, FrameOpts, Pose } from '../render/renderer.ts';
import { CELL, E_DOOR, E_OPEN, E_TALL, E_WALL, E_WIDE, PropInst, Sheet, floorAt, isOpen, sideKind } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game, SwapRecord } from './game.ts';
import { PULLS } from './pulls.ts';
import * as Feet from './walk.ts';
import type { Walk, Way } from './walk.ts';
import type { Place } from './world.ts';

const RAD = Math.PI / 180, RATE = 1 / 12, KEEP = 5400, TAN = 0.6, NARROW = 0.5, DAY = 86400, GRAIN = Feet.GRAIN;
/** how a picture runs, as the shader knows it */
const LIVE = 0, PLAY = 1, REW = 2, FF = 3, SNOW = 4;
/** where they were, and how they stood there. t: game time, c: what time it was */
interface Shot { t: number; c: number; id: number; x: number; y: number; z: number; yaw: number; nod: number; size: number; phase: number; step: number }
interface Move { t: number; a: number; b: number; good: boolean }
interface Cam { p: Place; pose: Pose; vis: VisibleSet; no: number; tan: number; fog: number[]; soak: number[]; gain: number }
interface View { cam: Cam | null; folk: Body[]; c: number; mode: number; k: number }
/** a way out of a room: the cell, which side of it, how many cells wide, and where one stands in front of it on either side */
interface Door { x: number; z: number; d: number; n: number; in: [number, number]; out: [number, number] }
interface Clip { a: Cam; b: Cam; t: number; c: number; /** how much later somebody else came the same way, 0: nobody did */ gap: number; from: number; to: number }
interface Show {
  p: Place; o: PropInst; rev: number; /** which part of it this is, for how long, and for how much of that they have watched */ k: number; t: number; w: number; big: [View, View]; small: View[]; room: Cam | null; /** the same from behind */ rear: Cam | null; doors: Door[]; back: Door | null; ahead: Door | null; fresh: boolean;
  clip: Clip | null; /** where the tape is, which way it runs, how often it has been seen, and for how long this time */ at: number; run: number; plays: number; saw: number;
  walk: Walk | null; from: Body | null; hold: number; out: number; off: number; order: number[]; gone: number; turn: number; seek: number; face: number; next: Place | null; nextId: string; who: number; /** what comes on one after the other */ wait: (() => void)[]; outs: (Cam | null | undefined)[]; /** they are still looking for the tape */ find: Generator<undefined, Clip | null> | null; /** what is on on the left, and since when */ left: Cam | null; since: number;
}
const none = (): View => ({ cam: null, folk: [], c: 0, mode: SNOW, k: 0 });

export class Watch {
  /** seconds of really watching one of each */
  met = { done: 0, next: 0, lone: 0, tail: 0, wiped: 0, soon: 0, count: 0 }; /** and then they did what they had seen themselves do */ did = false;
  /** the wall is in view. As long as it is, nobody is moved */
  on = false; /** how often they turned round at once after they had been moved */ noticed = 0;
  private log: Shot[] = []; private moves: Move[] = []; private next = 0; private turned: { t: number; yaw: number } | null = null; private where = new WeakMap<Sheet, PropInst | null>(); private seen = new WeakMap<Sheet, Show>();
  show: Show | null = null; private V = new VisibleSet(); private U = new VisibleSet(); private n = 0; private r: RNG; private told: { door: Door; t: number; p: Place } | null = null; private inside = false; private entered: { t: number; door: Door | null } | null = null; private kept = 0; private kept2 = 0; /** what was only built to be looked at */ private gone: Place[] = [];
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  // --- what is remembered
  private shot(): Shot { const P = this.G.P; return { t: this.G.time, c: this.G.late() / 1000, id: this.G.cur.id, x: P.x, y: P.y, z: P.z, yaw: P.yaw, nod: P.pitch, size: P.size, phase: P.gait, step: P.stride }; }
  /** they have been moved */
  swapped(rec: SwapRecord, a: Place, b: Place): void { if (rec.kind === 'seam') return; const good = a !== b && (PULLS.has(rec.kind) || rec.kind === 'new' || rec.kind === 'push'); this.moves.push({ t: this.G.time, a: a.id, b: b.id, good }); if (this.moves.length > 40) this.moves.shift(); this.next = 0; if (good || rec.kind === 'loop') this.turned = { t: this.G.time, yaw: this.G.P.yaw }; }
  /** where they were at that time */
  private past(t: number): Shot | null {
    const l = this.log; let a = 0, b = l.length - 1; if (b < 1 || t < l[0].t || t > l[b].t + 0.4) return null; while (b - a > 1) { const m = (a + b) >> 1; if (l[m].t <= t) a = m; else b = m; }
    const p = l[a], q = l[b]; if (t >= q.t) return q; if (p.id !== q.id || Math.hypot(q.x - p.x, q.z - p.z) > 1.2) return p; const k = (t - p.t) / Math.max(1e-6, q.t - p.t), m = (u: number, v: number): number => lerp(u, v, k); return { t, c: m(p.c, q.c), id: p.id, x: m(p.x, q.x), y: m(p.y, q.y), z: m(p.z, q.z), yaw: p.yaw + wrapPi(q.yaw - p.yaw) * k, nod: m(p.nod, q.nod), size: m(p.size, q.size), phase: m(p.phase, q.phase), step: m(p.step, q.step) };
  }
  private body(p: Place, q: { x: number; y: number; z: number; yaw: number; nod: number; size: number; phase: number; step: number }): Body { return { x: q.x, y: q.y, z: q.z, yaw: q.yaw, size: q.size, phase: q.phase, step: q.step, nod: q.nod, veil: 1, light: this.light(p, q.x, q.z), on: 1 }; }
  private light(p: Place, x: number, z: number): number[] { const s = p.s!, c = (Math.floor(z / CELL) * s.w + Math.floor(x / CELL)) * 4, f = p.g!.b.floorLight, a = f[c + 3] ?? 0, l = this.G.lamps(+(s.tags.film ?? 0), 0); return [0, 1, 2].map((k) => (f[c + k] ?? 0) + a * l[k]); }

  // --- cameras
  /** the air of a place, for somebody who is not in it */
  private cam(p: Place, pose: Pose, no: number, tan = TAN): Cam {
    const s = p.s!, c = Math.floor(pose.z / CELL) * s.w + Math.floor(pose.x / CELL), R = s.rooms.find((q) => q.id === s.room[c]), B = BIOMES[R?.biome ?? p.spec.biome], m = moodOf(R), f = m?.fog ?? B.fog;
    return { p, pose, vis: new VisibleSet().compute(s, pose.x, pose.z, pose.y, pose.yaw, pose.pitch, tan, 4 / 3), no, tan, fog: [f[0], f[1], f[2], f[3] * (R?.hall ? THIN : 1)], soak: [...(m?.water ?? B.water ?? CLEAR)], gain: m?.bright ?? B.bright };
  }
  private no(p: Place): number { return 100 + (hashInts(p.spec.seed, 5) >>> 0) % 880; }
  /** how much there is to see from there: how far it is on the average to the next wall, and how much of the picture is only a wall right in front of it */
  private open(s: Sheet, V: VisibleSet, x: number, z: number, yaw: number, tan: number): number {
    let far = 0, shut = 0; for (let i = -4; i <= 4; i++) { const a = yaw + Math.atan((i / 4.4) * tan * (4 / 3)); let d = 0.2; for (; d < 9; d += 0.2) { const X = Math.floor((x + Math.sin(a) * d) / CELL), Z = Math.floor((z - Math.cos(a) * d) / CELL); if (X < 0 || Z < 0 || X >= s.w || Z >= s.h || !V.has(Z * s.w + X)) break; } far += d / 81; if (d < 1.9) shut++; } return far - Math.max(0, shut - 1) * 0.16;
  }
  /** somewhere high up on a wall, from where one sees somebody who stands at x, z, and as much as possible of the rest of their way */
  aim(p: Place, x: number, z: number, way: Way, tan = TAN): Cam | null {
    const s = p.s!, V = this.V, y0 = floorAt(s, Math.floor(z / CELL) * s.w + Math.floor(x / CELL), x, z) / 100, l: { q: number; x: number; y: number; z: number }[] = []; V.compute360(s, x, z, 9.6, 300);
    for (let i = 0; i < V.n; i++) {
      const c = V.list[i], X = c % s.w, Z = (c / s.w) | 0, h = (s.ceilH[c] - s.floorH[c]) / 100, cx = (X + 0.5) * CELL, cz = (Z + 0.5) * CELL, d = Math.hypot(cx - x, cz - z); if (d < 2.3 || d > 8.4 || h < 2.15 || s.wet[c] || Math.abs(s.floorH[c] / 100 - y0) > 1.6) continue;
      let u = 0, v = 0; for (let k = 0; k < 4; k++) if (sideKind(s, X, Z, k) === E_WALL) { u += DX[k]; v += DZ[k]; } if (!u && !v) continue; l.push({ q: (u && v ? 0.8 : 0) - Math.abs(d - 3.9) * 0.3 + (c * 0.37) % 0.3, x: cx + u * 0.34, y: s.floorH[c] / 100 + Math.min(h - 0.22, 2.7), z: cz + v * 0.34 });
    }
    let best: Pose | null = null, bs = -9; const at = (q: [number, number]): number => Math.floor(q[1] / CELL) * s.w + Math.floor(q[0] / CELL), all: Way = [[x, z], [x, z], ...way], mx = all.reduce((a, q) => a + q[0], 0) / all.length, mz = all.reduce((a, q) => a + q[1], 0) / all.length;
    let n = 0; for (const q of l.sort((a, b) => b.q - a.q)) {
      if (!Feet.clear(p, [q.x, q.y, q.z], [x, y0 + 1.25, z])) continue; if (++n > 16) break; // the first question is the cheapest one
      const yaw = Math.atan2(mx - q.x, -(mz - q.z)), pitch = -Math.atan2(q.y - y0 - 0.85, Math.max(1.4, Math.hypot(mx - q.x, mz - q.z))); this.U.compute(s, q.x, q.z, q.y, yaw, pitch, tan, 4 / 3, 12); const sees = (w: [number, number]): number => (this.U.has(at(w)) && Math.abs(wrapPi(Math.atan2(w[0] - q.x, -(w[1] - q.z)) - yaw)) < Math.atan(tan * 1.2) ? (Feet.clear(p, [q.x, q.y, q.z], [w[0], y0 + 1.25, w[1]]) ? 1 : 0.15) : 0);
      const a = sees([x, z]); if (a < 0.5) continue; const w = way.length ? way.reduce((n, e) => n + sees(e), 0) / way.length : 0, k = 1.6 * a + 2 * w + 0.4 * q.q + 1.7 * this.open(s, this.U, q.x, q.z, yaw, tan); if (k > bs) { bs = k; best = { x: q.x, y: q.y, z: q.z, yaw: wrapPi(yaw), pitch, roll: 0 }; }
    }
    return best && this.cam(p, best, this.no(p), tan);
  }
  /** the two that really are in this room: 1 is on top of the pictures and sees the face of whoever looks at them, 0 is in the corner behind them */
  private own(p: Place, foot: number): Cam | null {
    const o = p.s!.props.find((q) => q.type === 'camera' && +(q.p.foot ?? 0) === foot); if (!o) return null; const f = o.yaw * RAD, a = f + +(o.p.a ?? 0) * RAD, d = +(o.p.d ?? 25) * RAD, [h, z] = EYE_AT[foot], g = GLASS * Math.cos(d);
    return this.cam(p, { x: o.x - Math.sin(f) * z + Math.sin(a) * g, y: o.y + h - GLASS * Math.sin(d), z: o.z + Math.cos(f) * z - Math.cos(a) * g, yaw: wrapPi(a), pitch: -d, roll: 0 }, foot ? 1 : 2, foot ? 0.7 : 0.45);
  }

  // --- ways
  private doors(p: Place): Door[] {
    const s = p.s!, R = s.tags.attractorRoom, l: Door[] = [], ok = new Set([E_OPEN, E_DOOR, E_WIDE, E_TALL]), is = (x: number, z: number, d: number): boolean => isOpen(s, x, z) && s.room[z * s.w + x] === R && isOpen(s, x + DX[d], z + DZ[d]) && s.room[(z + DZ[d]) * s.w + x + DX[d]] !== R && ok.has(sideKind(s, x, z, d));
    for (let c = 0; c < s.open.length; c++) for (let d = 0; d < 4; d++) { const x = c % s.w, z = (c / s.w) | 0, u = d & 1 ? 0 : 1, v = d & 1 ? 1 : 0; if (!is(x, z, d) || is(x - u, z - v, d)) continue; let n = 1; while (is(x + u * n, z + v * n, d)) n++; const mx = (x + (u * n + v) / 2) * CELL, mz = (z + (v * n + u) / 2) * CELL, at = (k: number): [number, number] => [mx + DX[d] * k, mz + DZ[d] * k]; l.push({ x, z, d, n, in: at(-0.1), out: at(CELL + 0.05) }); }
    return l;
  }
  /** away from a door, on the far side of it, until one cannot be seen any more, or for five metres */
  private leave(p: Place, d: Door): Way {
    const s = p.s!, R = s.tags.attractorRoom, f = Feet.spread(p, d.out[0], d.out[1], 8, (c) => s.room[c] !== R); let b = -1, bs = -1e9; for (const k of f.list) { const m = (f.far[k] * GRAIN) / 10, x = ((k % f.w) + 0.5) * GRAIN, z = (((k / f.w) | 0) + 0.5) * GRAIN, q = -Math.abs(m - 5.6) + 0.12 * Math.hypot(x - d.out[0], z - d.out[1]); if (q > bs) { bs = q; b = k; } } return b < 0 ? [d.out, d.out] : Feet.route(p, f, b);
  }
  private walker(p: Place, w: Walk, nod = 0): Body { const s = p.s!; return this.body(p, { x: w.x, y: floorAt(s, Math.floor(w.z / CELL) * s.w + Math.floor(w.x / CELL), w.x, w.z) / 100, z: w.z, yaw: w.yaw, nod, size: 1, phase: w.phase, step: w.step }); }
  /** they look up at whoever is watching */
  private up(b: Body, q: Pose, k: number): Body { const dx = q.x - b.x, dz = q.z - b.z, e = k * k * (3 - 2 * k), h = Math.atan2(dx, -dz); return { ...b, yaw: b.yaw + wrapPi(h - b.yaw) * e, nod: lerp(b.nod ?? 0, Math.atan2(q.y - b.y - 1.6 * b.size, Math.max(0.8, Math.hypot(dx, dz))), e), step: b.step * (1 - e) }; }

  // --- what is shown
  private begin(p: Place, o: PropInst): Show {
    const rev = +(p.s!.tags.rev ?? 0), s: Show = { p, o, rev, k: [0, 10, 20, 30][Math.min(3, rev)], t: 0, w: 0, big: [none(), none()], small: Array.from({ length: TUBES.length - 6 }, none), room: this.own(p, 1), rear: this.own(p, 0), doors: this.doors(p), back: null, ahead: null, fresh: true, clip: null, at: 0, run: 1, plays: 0, saw: 0, walk: null, from: null, hold: 0, out: 0, off: 0, order: [], gone: 0, turn: 0, seek: 0, face: 0, next: null, nextId: '', who: -1, wait: [], outs: [], find: null, left: null, since: -9 };
    s.back = this.entered?.door ?? null; const V = s.room?.vis, seen = s.doors.filter((d) => d !== s.back && V?.has(d.z * p.s!.w + d.x)); s.ahead = (seen.length ? seen : s.doors.filter((d) => V?.has(d.z * p.s!.w + d.x)))[0] ?? s.back ?? s.doors[0] ?? null; // people go on, not back
    if (s.k < 20) { const l = this.r.shuffle(this.G.known().filter((q) => q.p !== p && q.p.g)).slice(0, 10); l.forEach((q, i) => s.wait.push(() => { if (q.p.g) s.small[i].cam = this.eye(q.p, q.id); })); let n = 0; for (const d of s.doors) s.wait.push(() => { const c = n < 2 ? this.outside(s, d) : null; if (c) s.small[10 + n++].cam = c; }); }
    if (s.k === 30) { const q = this.G.unseen(); s.next = q?.p ?? null; s.nextId = q?.id ?? ''; if (q) this.gone.push(q.p); } return s;
  }
  private eye(p: Place, id: string): Cam | null { const q = this.G.eye(p); return q && this.cam(p, q, ATTRACTOR_IDS.indexOf(id) + 3); }
  /** the camera out there in front of a door */
  private outside(s: Show, d: Door): Cam | null { const i = s.doors.findIndex((q) => q.x === d.x && q.z === d.z && q.d === d.d), had = s.outs[i]; if (had !== undefined) return had; const c = this.before(s, d); if (c) c.no += i; return (s.outs[i] = c); }
  private before(s: Show, d: Door): Cam | null { const w = this.leave(s.p, d), L = Feet.long(w); return this.aim(s.p, d.out[0], d.out[1], [1.4, 2.6, 4].filter((q) => q < L).map((q) => Feet.along(w, q))); }
  /** the last time they were moved, if both places are still there and there is somewhere to look at them from */
  private *footage(s: Show, gap: number): Generator<undefined, Clip | null> {
    { const m = this.moves[this.moves.length - 1]; while (m?.good && this.G.time - m.t < 4.4) yield; } // if it has only just been done they have to rewind it first
    const W = this.G.W, now = this.G.time; let n = 0; for (let i = this.moves.length - 1; i >= 0 && n < 5; i--) {
      const m = this.moves[i], a = W.get(m.a), b = W.get(m.b); if (!m.good || now - m.t < 3.5 || now - m.t > 430 || !a?.g || !b?.g || a === b) continue; n++; const p = this.past(m.t - 0.1), q = this.past(m.t + 0.15); if (!p || !q || p.id !== a.id || q.id !== b.id) continue;
      const way = (id: number, k: number): Way => [1, 2, 3, 4, 5].map((e) => this.past(m.t + k * e)).filter((e): e is Shot => !!e && e.id === id).map((e) => [e.x, e.z]); const A = this.aim(a, p.x, p.z, way(a.id, -1), NARROW); yield; if (!A || !b.g || !a.g) continue; const B = b === s.p && s.room ? { ...s.room } : this.aim(b, q.x, q.z, way(b.id, 1), NARROW); yield; if (!B) continue; if (A.no === B.no) B.no++; return { a: A, b: B, t: m.t, c: p.c, gap, from: Math.min(6, m.t - this.log[0].t), to: Math.min(5.2, now - m.t - 0.5) };
    } return null;
  }
  private put(v: View, cam: Cam | null, mode: number, c: number, folk: Body[] = [], k = 0): void { v.cam = cam; v.mode = cam ? mode : SNOW; v.c = ((c % DAY) + DAY) % DAY; v.folk = cam ? folk : []; v.k = k; }
  private part(s: Show, k: number): void { s.k = k; s.t = s.w = s.at = s.hold = s.out = s.off = s.saw = s.plays = 0; s.run = 1; s.walk = null; s.from = null; s.face = 0; }

  update(dt: number): void {
    const G = this.G, P = G.P, p = G.cur, S = p.s!, now = G.time; if (now >= this.next) { this.next = now + RATE; this.log.push(this.shot()); if (this.log.length > KEEP) this.log.splice(0, 900); }
    if (this.turned) { if (now - this.turned.t > 2.4) this.turned = null; else if (Math.abs(wrapPi(P.yaw - this.turned.yaw)) > 2.1) { this.noticed++; this.turned = null; } }
    let o = this.where.get(S); if (o === undefined) this.where.set(S, (o = S.props.find((q) => q.type === 'monitors') ?? null));
    const c = G.cell, inside = !!o && S.room[c] === S.tags.attractorRoom; if (inside !== this.inside) { this.inside = inside; const l = o ? this.doors(p) : [], [X, Z] = [P.x, P.z], near = l.map((d) => ({ d, q: Math.hypot((d.in[0] + d.out[0]) / 2 - X, (d.in[1] + d.out[1]) / 2 - Z) })).sort((a, b) => a.q - b.q)[0]; if (!inside) for (const v of this.gone) this.G.W.drop(v); if (inside) this.entered = { t: now, door: near && near.q < 1.6 ? near.d : null }; else if (this.told && this.told.p === p && now - this.told.t < 90 && near && near.q < 1.8 && near.d.x === this.told.door.x && near.d.z === this.told.door.z && near.d.d === this.told.door.d) this.did = true; }
    if (!o) { this.on = false; this.show = null; return; }
    const g = p.g!, mesh = g.b.propMeshes.find((m) => S.props[m.prop] === o), a = o.yaw * RAD, dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz), front = (Math.sin(a) * dx - Math.cos(a) * dz) / Math.max(0.1, d); this.on = !!mesh && mesh.cells.some((q) => G.vis.has(q)) && front > 0;
    let s = this.seen.get(S) ?? null; if (!s) { if (!inside && !(this.on && d < 16)) { this.show = null; return; } this.seen.set(S, (s = this.begin(p, o))); } this.show = s; if (now - this.kept > 1) { this.kept = now; for (const v of [...s.big, ...s.small]) if (v.cam) v.cam.p.used = performance.now(); if (s.clip) s.clip.a.p.used = s.clip.b.p.used = performance.now(); }
    const sees = this.on && inside && front > 0.3 && d < 8 && Math.abs(wrapPi(Math.atan2(-dx, dz) - P.yaw)) < 0.62 && Math.abs(P.pitch) < 0.5; if (sees) { G.wait(14); if (d < 5.5 && Math.atan2(o.y + LED_Y - P.eye, d) < P.pitch + Math.atan(G.tanV) - 0.05) this.met.count += dt; } s.off = sees ? 0 : s.off + dt; if (this.on && (this.kept2 += dt) > 0.09) { this.kept2 = 0; s.wait.shift()?.(); } this.act(s, dt, sees, G.late() / 1000);
  }
  /** the picture on the left goes with whoever it is about: from behind as long as they are in here, and the next camera takes over when they go out */
  private left(s: Show, out: Cam, x: number, z: number): Cam {
    const S = s.p.s!, c = s.rear && S.room[Math.floor(z / CELL) * S.w + Math.floor(x / CELL)] === S.tags.attractorRoom ? s.rear : out; if (c !== s.left) { if (s.left && this.G.time - s.since > 0.5) this.G.across.heard.push({ k: 'cut', x: s.o.x, y: s.o.y + 1.5, z: s.o.z, v: 0.8 }); s.left = c; s.since = this.G.time; } return c;
  }
  private act(s: Show, dt: number, sees: boolean, now: number): void {
    const G = this.G, P = G.P, [A, B] = s.big, live = G.others.you(), noise = (k: 'rew' | 'snow' | 'cut', v = 1): void => { G.across.heard.push({ k, x: s.o.x, y: s.o.y + 1.5, z: s.o.z, v }); }; for (const v of s.small) { if (v.cam && !v.cam.p.g) v.cam = null; v.mode = v.cam ? LIVE : SNOW; v.c = now; v.folk = []; v.k = 0; }
    if (sees) s.w += dt; s.t += dt; const pass = (q: Shot | null, cam: Cam): Body[] => (q && q.id === cam.p.id && cam.p.g ? [this.body(cam.p, q)] : []), cut = (): number => clamp(1 - (G.time - s.since) * 5, 0, 1);
    switch (s.k) {
      case 0: case 10: { // what it looks like
        const later = s.k === 10; if (!s.clip) { this.idle(s, now); if (!sees && !s.find) return; s.find ??= this.footage(s, later ? this.r.range(48, 95) : 0); const q = s.find.next(); if (!q.done) return; s.find = null; s.clip = q.value; if (!s.clip) { this.part(s, later ? 11 : 1); return; } noise('cut'); }
        const f = s.clip!; if (!f.a.p.g || !f.b.p.g) { s.clip = null; this.part(s, later ? 11 : 1); return; } const one = f.from + f.to, end = later ? 2 * one + f.gap : one, late = later && s.at > one; if (s.run < 0) { s.at += s.run * dt; if (s.at <= 0) { s.at = 0; s.run = 1; noise('cut'); } } else { const rush = later && s.at > one && s.at < one + f.gap; s.at += (rush ? f.gap / 1.2 : 1) * dt; if (rush && s.at >= one + f.gap) noise('cut'); if (rush && s.saw >= 0 && s.hold === 0) { s.hold = 1; noise('rew'); } }
        const u = (s.at > one + f.gap ? s.at - one - f.gap : s.at) - f.from, rush = later && s.at > one && s.at < one + f.gap, q = rush ? null : this.past(f.t + u), mode = s.run < 0 ? REW : rush ? FF : PLAY, k = s.run < 0 || rush ? 1 : clamp(1 - (s.at - 0) * 1.5, 0, 1); let a = pass(u < 0 ? q : null, f.a); const b = pass(u >= 0 ? q : null, f.b); if (late && a.length && u > -2.3) a = [this.up(a[0], f.a.pose, clamp((u + 2.3) / 1.1, 0, 1))]; const c = f.c - f.from + s.at; this.put(A, f.a, mode, c, a, k); this.put(B, f.b, mode, c, b, k);
        if (sees && s.run > 0 && u > -1.6 && u < 2.4 && (!later || late)) { s.saw += dt; if (later) this.met.tail += dt; else this.met.done += dt; } if (s.at >= end && s.run > 0) { if (s.saw > 1.9) s.plays++; s.saw = 0; s.hold = 0; if (s.plays >= 2) this.part(s, later ? 11 : 1); else { s.run = -end / 1.25; noise('rew'); } } return; }
      case 1: { // how they came in here
        const e = this.entered, t0 = (e?.t ?? 0) - 4.2, door = e?.door ?? null; if (s.t <= dt * 1.5) { if (!e || !door || G.time - e.t > 400 || !this.past(t0 + 0.5) || !s.room) { this.part(s, 2); return; } s.clip = { a: this.outside(s, door) ?? s.room, b: s.room, t: t0, c: this.past(t0 + 0.5)!.c - 0.5, gap: 0, from: 0, to: 0 }; if (s.clip.a === s.room) { this.part(s, 2); return; } noise('cut'); }
        const f = s.clip!, last = Math.min(9.4, G.time - t0 - 0.2), rush = s.at > last; if (sees || s.at < 0.5) s.at += rush ? Math.max(1, (G.time - t0 - last) / 1.2) * dt : dt; if (rush && s.hold === 0) { s.hold = 1; noise('rew'); } if (t0 + s.at >= G.time - 0.1) { this.part(s, 2); noise('cut'); return; } const q = this.past(t0 + s.at), k = rush ? 1 : clamp(1 - s.at * 1.5, 0, 1); const L = q && q.id === s.p.id ? this.left(s, f.a, q.x, q.z) : f.a; this.put(A, L, rush ? FF : PLAY, f.c + s.at, pass(q, L), Math.max(k, cut())); this.put(B, f.b, rush ? FF : PLAY, f.c + s.at, pass(q, f.b), k); return; }
      case 2: { // now
        if (s.t <= dt * 1.5 || !s.clip) s.clip = s.ahead && s.room ? { a: this.outside(s, s.ahead) ?? s.room, b: s.room, t: 0, c: 0, gap: 0, from: 0, to: 0 } : null; const f = s.clip; if (!f) { this.idle(s, now); return; } this.put(A, this.left(s, f.a, P.x, P.z), LIVE, now, [live], cut()); this.put(B, f.b, LIVE, now, [live]); if (s.w > 6.5) { s.clip = f; this.part(s, 3); s.clip = f; } return; }
      case 3: { // and then
        const f = s.clip, d = s.ahead; if (!f || !d) { this.part(s, 5); return; } if (!s.from) { s.from = live; const w = Feet.spread(s.p, live.x, live.z, 18, null, d.out), k = Feet.near(w, d.out[0], d.out[1]); if (k < 0) { this.part(s, 5); return; } const out = this.leave(s.p, d), l = Feet.route(s.p, w, k); s.walk = Feet.start([[live.x, live.z], ...l.slice(1), ...out.slice(1)], live.yaw, live.phase); s.seek = 30 + this.r.range(-6, 9); noise('rew'); }
        if (!sees) { if (s.off > 25) this.part(s, 5); else this.told = s.hold > 1.5 ? { door: d, t: G.time, p: s.p } : this.told; const me = s.hold > 1.2 ? this.walker(s.p, s.walk!) : s.from; this.put(A, this.left(s, f.a, me.x, me.z), PLAY, now + s.seek, [me]); this.put(B, f.b, PLAY, now + s.seek, [me]); return; }
        const b0 = s.hold; s.hold += dt; if (s.hold < 1.2) { const c = now + (s.seek * s.hold) / 1.2; this.put(A, this.left(s, f.a, s.from.x, s.from.z), FF, c, [s.from], 1); this.put(B, f.b, FF, c, [s.from], 1); return; } if (b0 < 1.2) noise('cut'); const w = s.walk!, on = Feet.go(w, s.hold > 1.9 ? dt : 0), me = this.walker(s.p, w, s.from.nod! * clamp(1 - w.at, 0, 1)); this.put(A, this.left(s, f.a, me.x, me.z), PLAY, now + s.seek, [me], cut()); this.put(B, f.b, PLAY, now + s.seek, [me], 0); if (w.at > 0.3) { this.met.next += dt; this.told = { door: d, t: G.time, p: s.p }; } if (!on) s.out += dt; if (s.out > 2.6) { const e = s.seek; this.part(s, 4); s.clip = f; s.seek = e; } return; }
      case 4: { // and later
        const f = s.clip, d = s.ahead; if (!f || !d) { this.part(s, 5); return; } const first = s.hold === 0, more = 170, c0 = now + s.seek; if (first) { noise('rew'); s.gone = 170 + this.r.range(-25, 60); s.hold = 1e-4; } void more; if (!sees) { if (s.off > 25) this.part(s, 5); return; }
        if (s.hold < 1.2) { s.hold += dt; const c = c0 + (s.gone * Math.min(s.hold, 1.2)) / 1.2; s.left = f.a; this.put(A, f.a, FF, c, [], 1); this.put(B, f.b, FF, c, [], 1); if (s.hold >= 1.2) noise('cut'); return; } const c = c0 + s.gone;
        if (!s.walk) { const out = this.leave(s.p, d).reverse(), y = Math.atan2(out[1][0] - out[0][0], -(out[1][1] - out[0][1])); s.walk = Feet.start(out, y); s.from = live; this.reach(s, d); } const w = s.walk, r = Math.hypot(P.x - s.from!.x, P.z - s.from!.z); if (r > 0.35 && s.face === 0 && Feet.long(w.way) - w.at > 1) { s.from = live; this.reach(s, d); }
        const on = Feet.go(w, dt); let b = this.walker(s.p, w); if (!on) { s.out += dt; const k = clamp(s.out / 0.7, 0, 1), e = k * k * (3 - 2 * k); if (s.out < 3.1) { b = { ...b, x: lerp(w.x, live.x, e), z: lerp(w.z, live.z, e), yaw: b.yaw + wrapPi(live.yaw - b.yaw) * e, nod: (live.nod ?? 0) * e, step: Math.max(b.step, live.step * e), phase: k < 1 ? b.phase : live.phase }; s.from = b; } else { s.face = clamp(s.face + dt / 1.5, 0, 1); b = this.up(s.from!, f.b.pose, s.face); } if (s.out > 1) this.met.lone += dt; }
        this.put(A, this.left(s, f.a, b.x, b.z), PLAY, c, [b], cut()); this.put(B, f.b, PLAY, c, [b]); if (s.out > 7.4) { this.part(s, 5); noise('snow'); } return; }
      case 5: { // nobody has been seen in here since
        const f = s.clip, blank = s.t < 0.9; this.put(A, s.rear ?? f?.a ?? null, blank ? SNOW : LIVE, now, []); this.put(B, f?.b ?? s.room, blank ? SNOW : LIVE, now, []); if (blank) for (const v of s.small) v.mode = SNOW; else this.someone(s, sees); return; }
      case 11: { // and now they are here
        const d = s.back ?? s.ahead; if (!d || !s.room) { this.part(s, 5); return; } if (s.clip?.b !== s.room || s.clip.t) { s.clip = { a: this.outside(s, d) ?? s.room, b: s.room, t: 0, c: 0, gap: 0, from: 0, to: 0 }; s.since = G.time; noise('cut'); } const f = s.clip; if (!s.walk) { this.put(A, f.a, LIVE, now, []); this.put(B, f.b, LIVE, now, [live]); if (s.w > 2.5) { const out = this.leave(s.p, d).reverse(); out.push([lerp(d.in[0], d.out[0], 0.19), lerp(d.in[1], d.out[1], 0.19)]); s.walk = Feet.start(out, Math.atan2(out[1][0] - out[0][0], -(out[1][1] - out[0][1]))); } return; }
        const near = Math.hypot(P.x - d.out[0], P.z - d.out[1]) < 2.6; if (s.gone || near || s.off > 1.1) { if (!s.gone) s.gone = 1; this.put(A, f.a, LIVE, now, []); this.put(B, f.b, LIVE, now, [live]); this.someone(s, sees); return; }
        const w = s.walk, h = Math.floor(w.phase / Math.PI), on = Feet.go(w, dt, 0.85); if (Math.floor(w.phase / Math.PI) !== h) G.across.heard.push({ k: 'step', x: w.x, y: P.y + 0.05, z: w.z, v: 0.55 }); if (!on) { s.out += dt; w.yaw = wrapPi(w.yaw + wrapPi(Math.atan2(DX[d.d], -DZ[d.d]) + Math.PI - w.yaw) * Math.min(1, dt * 2)); } const it = this.walker(s.p, w); this.put(A, f.a, LIVE, now, [it]); this.put(B, f.b, LIVE, now, [live, it]); if (sees) this.met.tail += dt; return; }
      case 20: { // from everywhere
        if (!s.order.length) { this.around(s); noise('cut'); } const all = [A, B, ...s.small], N = all.length; if (s.w > 8.5) { const n = Math.min(N, Math.floor((s.w - 8.5) / 0.62)); if (n > s.gone) { s.gone = n; noise('cut', 0.7); } } const q = s.order;
        all.forEach((v, i) => { const out = q.indexOf(i) < s.gone; this.put(v, v.cam, LIVE, now, out ? [] : [live], out ? clamp(1 - (s.w - 8.5 - (q.indexOf(i) + 1) * 0.62) * 3, 0, 1) : 0); if (v.cam && i > 0) this.follow(v.cam, live, i); }); if (s.gone >= 10 && sees) this.met.wiped += dt; return; }
      case 30: { // not yet
        const q = s.next; for (const v of s.small) { v.cam = null; v.mode = SNOW; } this.put(A, null, SNOW, now); if (!q?.g || !q.s) { this.put(B, null, SNOW, now); return; } if (!s.clip) { const c = this.eye(q, s.nextId); if (!c) { this.put(B, null, SNOW, now); return; } s.clip = { a: c, b: c, t: 0, c: 0, gap: 0, from: 0, to: 0 }; s.seek = this.r.range(420, 1500); noise('cut'); } const cam = s.clip.b; if (sees) { s.hold += dt; if (!s.walk && s.hold > 3.6 && s.out === 0) { s.walk = this.visit(cam); if (!s.walk) s.out = -1; } }
        let l: Body[] = []; if (s.walk) { const on = Feet.go(s.walk, sees ? dt : 0, 0.8); if (!on) s.out += dt; const b = this.walker(q, s.walk); l = [s.out > 4 ? this.up(b, cam.pose, clamp((s.out - 4) / 1.6, 0, 1)) : b]; if (sees) this.met.soon += dt; } this.put(B, cam, PLAY, now + s.seek, l, clamp(1 - s.t * 1.2, 0, 1)); return; }
    }
  }
  /** nothing is on but what is on all day */
  private idle(s: Show, now: number): void { const [A, B] = s.big; if (!s.room) return; const l = [this.G.others.you()]; this.put(A, s.rear, LIVE, now, l); this.put(B, s.room, LIVE, now, l); }
  /** from where they are to where the one stands who is playing */
  private reach(s: Show, d: Door): void {
    const w = s.walk!, f = Feet.spread(s.p, w.x, w.z, 24, null, [s.from!.x, s.from!.z]), k = Feet.near(f, s.from!.x, s.from!.z, 1.2); void d; if (k < 0) return; const l = Feet.route(s.p, f, k); w.way = [[w.x, w.z], ...l.slice(1), [s.from!.x, s.from!.z]]; w.at = 0;
  }
  /** in one of the other rooms somebody is standing, and looks up. When nobody watches they go on to the next */
  private someone(s: Show, sees: boolean): void {
    if (s.t < 5) return; if (s.who < 0 || (!sees && s.off > 1.5 && s.turn === 0)) { s.turn = 1; const l = s.small.map((v, i) => i).filter((i) => i !== s.who && i < 10 && s.small[i].cam?.p.g); s.who = l.length ? this.r.pick(l) : -1; s.walk = null; if (s.who >= 0) { const c = s.small[s.who].cam!, at = this.stand(c); if (at) s.from = this.up(this.body(c.p, { x: at[0], y: at[1], z: at[2], yaw: 0, nod: 0, size: 1, phase: 0, step: 0 }), c.pose, 1); else s.who = -1; } } if (sees) s.turn = 0; if (s.who >= 0 && s.from && s.small[s.who].cam) s.small[s.who].folk = [s.from];
  }
  /** a place in the middle of the picture where somebody can stand */
  private stand(c: Cam, d0 = 2.4, d1 = 6): [number, number, number] | null {
    const s = c.p.s!, q = c.pose; if (!c.p.g) return null; for (let i = 0; i < 60; i++) { const d = this.r.range(d0, d1), a = q.yaw + this.r.range(-0.36, 0.36), x = q.x + Math.sin(a) * d, z = q.z - Math.cos(a) * d; if (!Feet.free(c.p, x, z) || !Feet.free(c.p, x + 0.2, z) || !Feet.free(c.p, x, z + 0.2)) continue; const k = Math.floor(z / CELL) * s.w + Math.floor(x / CELL), y = floorAt(s, k, x, z) / 100; if (c.vis.has(k) && Feet.clear(c.p, [q.x, q.y, q.z], [x, y + 1.3, z])) return [x, y, z]; } return null;
  }
  /** into a picture from its edge, and up to what there is to see */
  private visit(c: Cam): Walk | null { const to = this.stand(c, 2.6, 5.2); if (!to) return null; const f = Feet.spread(c.p, to[0], to[2], 7); let b = -1, bs = 0; const s = c.p.s!; for (const k of f.list) { const x = ((k % f.w) + 0.5) * GRAIN, z = (((k / f.w) | 0) + 0.5) * GRAIN, hid = !c.vis.has(Math.floor(z / CELL) * s.w + Math.floor(x / CELL)), q = (hid ? 5 : 0) - Math.abs((f.far[k] * GRAIN) / 10 - 5); if (q > bs) { bs = q; b = k; } } if (b < 0) return null; const l = Feet.route(c.p, f, b).reverse(); return l.length < 2 ? null : Feet.start(l, Math.atan2(l[1][0] - l[0][0], -(l[1][1] - l[0][1]))); }
  /** this room, from everywhere in it. One of them must be right in front of their face */
  private around(s: Show): void {
    const P = this.G.P, S = s.p.s!, o = s.o, a = o.yaw * RAD, r = this.r, all = [...s.big, ...s.small]; all[0].cam = this.cam(s.p, { x: o.x + Math.sin(a) * 0.62, y: o.y + 1.62, z: o.z - Math.cos(a) * 0.62, yaw: wrapPi(a), pitch: 0, roll: 0 }, 1, 0.42); all[1].cam = s.rear; let n = 2;
    for (let i = 0; i < 500 && n < all.length; i++) { const q = r.next() * Math.PI * 2, d = r.range(1.1, 8.5), x = P.x + Math.sin(q) * d, z = P.z - Math.cos(q) * d, X = Math.floor(x / CELL), Z = Math.floor(z / CELL), c = Z * S.w + X; if (!isOpen(S, X, Z) || S.room[c] !== S.tags.attractorRoom) continue; const u = x / CELL - X, v = z / CELL - Z; if ((sideKind(S, X, Z, 3) && u < 0.2) || (sideKind(S, X, Z, 1) && u > 0.8) || (sideKind(S, X, Z, 0) && v < 0.2) || (sideKind(S, X, Z, 2) && v > 0.8)) continue; const y = r.pick([0.32, 1.1, 1.6, 2.3, 2.7]); if (!Feet.clear(s.p, [x, y, z], [P.x, P.y + 1.4, P.z]) || S.props.some((e) => e !== o && Math.hypot(e.x - x, e.z - z) < 0.45)) continue; all[n].cam = this.cam(s.p, { x, y, z, yaw: Math.atan2(P.x - x, -(P.z - z)), pitch: 0, roll: 0 }, n + 1, d < 2.4 ? 0.62 : 0.42); n++; }
    s.order = r.shuffle(all.map((_, i) => i).filter((i) => i > 1)); s.order.push(0, 1);
  }
  /** they keep them in the middle */
  private follow(c: Cam, b: Body, i: number): void { if (i === 1) return; const q = c.pose, dx = b.x - q.x, dz = b.z - q.z, l = Math.max(0.5, Math.hypot(dx, dz)); q.yaw = wrapPi(q.yaw + wrapPi(Math.atan2(dx, -dz) - q.yaw) * 0.09); q.pitch = lerp(q.pitch, clamp(Math.atan2(b.y + (l < 2.4 ? 1.35 : 1.05) - q.y, l), -1.1, 0.9), 0.09); }

  /** for the renderer: the large ones take turns, and in between it is the turn of one of the small ones */
  frame(): FrameOpts['wall'] {
    const G = this.G, s = this.show; if (!s || !this.on) return null; const all = [...s.big, ...s.small], pick: number[] = []; if (s.fresh) { s.fresh = false; all.forEach((_, i) => pick.push(i)); } else if (this.n++ & 1) pick.push((this.n >> 1) & 1); else { const N = s.small.length; for (let k = 1; k <= N; k++) { const i = (this.turn + k) % N; if (s.small[i].cam) { this.turn = i; pick.push(2 + i); break; } } }
    const set = pick.flatMap((i) => { const v = all[i], q = v.cam; if (!q?.p.g || !q.p.s) return []; if (s.k === 20 && i !== 1) q.vis.compute(q.p.s, q.pose.x, q.pose.z, q.pose.y, q.pose.yaw, q.pose.pitch, q.tan, 4 / 3); const free = q.p === G.cur ? G.cur.free : IDENT; return [{ i, g: q.p.g, pose: q.pose, free, vis: q.vis, lamp: G.lamps(+(q.p.s.tags.film ?? 0), 0), fog: q.fog, soak: q.soak, gain: q.gain, tan: q.tan, folk: v.folk, deep: G.deep.taken(q.p.g, free, q.pose, q.vis, q.tan, 4 / 3) }]; });
    return { set, mons: all.map((v) => [v.c, v.mode, v.cam?.no ?? 0, v.k]), led: [G.late() / 1000, G.moves, this.noticed] };
  }
  private turn = 0;
}
