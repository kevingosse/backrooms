/**
 * Who is on the other side of the yard (render/yard.ts). At first there is only the same room as this one, on every floor. When they come back there is somebody in
 * the room opposite, who does what they do, a moment later: to their left if they go to their left, so it is no mirror. Then there is somebody in all of them.
 *
 * Then somebody else comes in over there, takes the chair and pushes it to where the one stands who does what they do. In this room nobody has come in. But the chair
 * moves in here as well, and stands behind them when they turn round.
 *
 * And then the lights go out, floor by floor, from far away to here. What is left on the glass is the room they are in, and somebody sits in the chair.
 *
 * There are small windows to this yard in other places. Now and then the light goes out in one over there, and when it is on again somebody stands at it. Nobody does if
 * one goes closer.
 */
import { YARD } from '../gen/props_yard.ts';
import { clamp, lerp, smooth, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Built } from '../build/built.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import { CELL, PropInst } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

type P2 = [number, number];
/** how much later the one over there does it (s), how far behind them the chair ends up, and how far behind the chair whoever pushes it walks (m) */
const LATE = 0.34, BEHIND = 1.0, HOLD = 0.8;
/** floors that can be told apart, up and down */
const FLOORS = 14;
interface Chair { mesh: number; /** where it was made, and where it has got to, in the measures of the room (see YARD) */ home: P2; at: P2; /** what stands in the way there */ cols: number[]; /** how far that has been moved already */ shoved: P2 }
interface Room { p: Place; o: PropInst; rev: number; /** to the right for whoever looks out, and away from the glass */ r: P2; n: P2; chair: Chair | null; /** for how long they have looked out from close to it */ wait: number; /** what is going on, and since when. 0: nothing yet */ act: number; t: number; /** the one who comes in */ who: { at: P2; yaw: number; phase: number; step: number } | null; to: P2 }
interface Small { o: PropInst; col: number; floor: number; act: number; t: number }

/** the same numbers as in the shader (GLSL hash) */
function hash(x: number, y: number): number {
  const m = Math.imul; let a = (m((x + 65536) | 0, 1664525) + 1013904223) >>> 0, b = (m((y + 65536) | 0, 1664525) + 1013904223) >>> 0; a = (a + m(b, 1664525)) >>> 0; b = (b + m(a, 1664525)) >>> 0; a = (a ^ (a >>> 16)) >>> 0; b = (b ^ (b >>> 16)) >>> 0; a = (a + m(b, 1664525)) >>> 0; return ((a >>> 8) & 65535) / 65535;
}
/** what stands in the way has been pushed somewhere else */
function shove(b: Built, which: number[], dx: number, dz: number): void {
  const s = b.sheet, n = s.w * s.h, out = new Set(which), more = new Map<number, number[]>(); for (const i of which) { const o = b.col[i], r = Math.hypot(o.hx, o.t === 1 ? o.hx : o.hz) + 0.3; o.x += dx; o.z += dz; for (let Z = Math.floor((o.z - r) / CELL); Z <= Math.floor((o.z + r) / CELL); Z++) for (let X = Math.floor((o.x - r) / CELL); X <= Math.floor((o.x + r) / CELL); X++) if (X >= 0 && Z >= 0 && X < s.w && Z < s.h) more.set(Z * s.w + X, [...(more.get(Z * s.w + X) ?? []), i]); }
  const start = new Int32Array(n + 1), list: number[] = []; for (let c = 0; c < n; c++) { start[c] = list.length; for (let k = b.colStart[c]; k < b.colStart[c + 1]; k++) if (!out.has(b.colList[k])) list.push(b.colList[k]); for (const i of more.get(c) ?? []) list.push(i); } start[n] = list.length; b.colStart = start; b.colList = new Int32Array(list);
}

export class Yard {
  /** for how many seconds they have seen: the one who does what they do, one in every room, a chair that has come after them, somebody who sat behind them, and somebody at one of the small windows */
  met = { self: 0, all: 0, chair: 0, dark: 0, window: 0 };
  /** a switch, far away or not so far */ heard: { x: number; y: number; z: number; v: number }[] = []; /** how fast the chair is going, and where it is. For the sound */ push = 0; at: [number, number, number] | null = null;
  /** the large window is in view */ seen = false; dial = 0.5; /** where they look out of, for the sound: 0 nowhere, 1 at the glass. And where the sound comes in, and how many over there have gone to bed */ near = 0; win: [number, number, number] | null = null; hush = 0;
  private room: Room | null = null; private r: RNG; private trail: number[][] = []; private away = 0; private small: Small | null = null; private due = 0; private stare = 0; private look = 0; private dark = 0; private sits = false; private few = 0; private from: PropInst | null = null;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** what the shader has to know, see FS_YARD */
  view(): number[] | null {
    const q = this.room, w = this.small, o = [0, 0, 0, 0, 0, 9, 0, -1, 0, 0, 0, 0, 0, 9, 0, -1, 0, 0, 0, 0, ...YARD.chair, 0, 0, 0, 0, 0, 0];
    if (w) { o[24] = w.col; o[25] = w.floor; o[26] = w.act === 2 ? 1 : 0; o[27] = w.act === 2 ? 1 : 0.001; } if (!q || q.p !== this.G.cur) return w ? o : null;
    const e = this.late(); o[0] = !q.rev ? 0 : q.rev === 2 ? 2 : 1; o[1] = this.dark; o[2] = this.few; o[3] = this.sits ? 1 : 0; if (e && q.rev) { o.splice(4, 4, e[1], e[2], e[3], e[4]); o[8] = e[5]; o[9] = e[6]; o[10] = 1; }
    const a = q.who; if (a) { o.splice(12, 4, a.at[0], a.at[1], Math.sin(a.yaw), -Math.cos(a.yaw)); o[16] = a.phase; o[17] = a.step; o[18] = 1; } if (q.chair) { o[20] = q.chair.at[0]; o[21] = q.chair.at[1]; } return o;
  }
  /** the chair is not where it was made any more */
  moves(g: GpuSheet): Moves | undefined { const q = this.room, c = q?.chair; if (!q || !c || q.p.g !== g || (c.at[0] === c.home[0] && c.at[1] === c.home[1])) return undefined; const d = this.world(q, c.at[0] - c.home[0], c.at[1] - c.home[1]); return new Map([[c.mesh, d]]); }

  private world(q: Room, a: number, b: number): P2 { return [a * q.r[0] + b * q.n[0], a * q.r[1] + b * q.n[1]]; }
  private inside(q: Room, x: number, z: number): P2 { const u = x - q.o.x, v = z - q.o.z; return [u * q.r[0] + v * q.r[1], u * q.n[0] + v * q.n[1]]; }
  /** what they did a moment ago */
  private late(): number[] | null {
    const l = this.trail, t = this.G.time - LATE; if (!l.length) return null; let i = l.length - 1; while (i > 0 && l[i - 1][0] > t) i--; const b = l[i], a = l[i - 1]; if (!a || b[0] <= t) return b; const k = clamp((t - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1), m = a.map((v, j) => lerp(v, b[j], k)), n = Math.hypot(m[3], m[4]) || 1; m[3] /= n; m[4] /= n; return m;
  }
  private find(): Room | null {
    const p = this.G.cur, s = p.s!, g = p.g!, i = s.props.findIndex((o) => o.type === 'yardglass'); if (i < 0) return null; const o = s.props[i], a = (o.yaw * Math.PI) / 180, q: Room = { p, o, rev: Number(s.tags.rev ?? 0), r: [-Math.cos(a), -Math.sin(a)], n: [Math.sin(a), -Math.cos(a)], chair: null, wait: 0, act: 0, t: 0, who: null, to: [0, 0] };
    const mesh = g.b.propMeshes.findIndex((m) => s.props[m.prop].type === 'sofa' && s.room[m.cell] === s.tags.attractorRoom); if (mesh >= 0) { const c = s.props[g.b.propMeshes[mesh].prop], home = this.inside(q, c.x + Math.sin((c.yaw * Math.PI) / 180) * 0.43, c.z - Math.cos((c.yaw * Math.PI) / 180) * 0.43), [x, z] = this.world(q, ...home), cols: number[] = []; g.b.col.forEach((k, j) => { if (Math.abs(k.x - q.o.x - x) < 0.6 && Math.abs(k.z - q.o.z - z) < 0.6 && k.y0 < 1.2) cols.push(j); }); q.chair = { mesh, home, at: [...home], cols, shoved: [0, 0] }; }
    return q;
  }
  /** do they look at any part of the glass, if nothing is in between? */
  private pane(q: Room): boolean { const P = this.G.P, a = Math.atan(this.G.tanV * this.G.aspect) + 0.03; for (let u = -4.6; u <= 4.6; u += 0.46) { const x = q.o.x + u * q.r[0] - P.x, z = q.o.z + u * q.r[1] - P.z; if (Math.abs(wrapPi(Math.atan2(x, -z) - P.yaw)) < a) return true; } return false; }
  /** can they see that point of the room itself, not only on the glass? */
  private direct(q: Room, at: P2): boolean { const P = this.G.P, [x, z] = this.world(q, ...at), dx = q.o.x + x - P.x, dz = q.o.z + z - P.z; return Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) < Math.atan(this.G.tanV * this.G.aspect) + 0.42 / Math.max(0.5, Math.hypot(dx, dz)); }

  update(dt: number): void {
    const G = this.G, P = G.P, g = G.cur.g!, s = G.cur.s!; if (this.room?.p !== G.cur) { this.room = this.find(); this.trail = []; this.dark = this.few = 0; this.sits = false; this.push = 0; this.at = null; } const q = this.room;
    this.near = 0; this.win = null; this.hush = this.few; this.seen = false; if (q) this.large(q, dt); this.little(dt, !!q, s.props, g);
  }
  private large(q: Room, dt: number): void {
    const G = this.G, P = G.P, me = this.inside(q, P.x, P.z), f: P2 = [Math.sin(P.yaw), -Math.cos(P.yaw)], fx = f[0] * q.r[0] + f[1] * q.r[1], fz = f[0] * q.n[0] + f[1] * q.n[1], m = q.p.g!.b.propMeshes.find((k) => q.p.s!.props[k.prop] === q.o)!; this.seen = this.pane(q) && m.cells.some((c) => G.vis.has(c));
    this.trail.push([G.time, me[0], me[1], fx, fz, P.gait, P.stride * (P.speed > 0.05 ? 1 : 0)]); while (this.trail.length > 2 && this.trail[1][0] < G.time - 0.8) this.trail.shift();
    const here = Math.abs(me[0]) < YARD.w && me[1] > 0 && me[1] < YARD.l, out = here && this.seen && fz < -0.55; this.near = here ? clamp(1.25 - me[1] / 4, 0, 1) : 0; if (here) { const [wx, wz] = this.world(q, clamp(me[0], -4, 4), -0.9); this.win = [q.o.x + wx, q.o.y + 1.1, q.o.z + wz]; } this.away = this.seen ? 0 : this.away + dt; q.wait = out && me[1] < 2.6 ? q.wait + dt : Math.max(0, q.wait - dt * 0.5); q.t += dt; if (out && q.rev) { this.met.self += dt; if (q.rev === 2) this.met.all += dt; }
    if (q.rev === 3) this.chair(q, me, dt); else if (q.rev === 4) this.lights(q, dt);
  }
  /** somebody comes in over there and brings the chair to where they stand */
  private chair(q: Room, me: P2, dt: number): void {
    const c = q.chair, G = this.G; this.push = 0; if (!c) return; const off = Math.hypot(c.at[0] - c.home[0], c.at[1] - c.home[1]), caught = this.direct(q, c.at) && this.seenAt(q, c.at); if (off > 0.4 && caught) this.met.chair += dt;
    if (q.act === 0) {
      if (q.wait < 4.5 || Math.hypot(me[0] - c.at[0], me[1] - c.at[1]) < 1.05 || caught) return; let x = clamp(me[0], -1.15, 3.2), z = Math.min(me[1] + BEHIND, 3.2); if (Math.hypot(x - c.at[0], z - c.at[1]) < 0.5) x = Math.min(x + 0.7, 3.2); q.to = [x, z]; q.act = 1; q.t = 0; q.who = { at: [YARD.door, YARD.l + 0.3], yaw: 0, phase: 0, step: 0.4 }; G.wait(40); return;
    }
    if (q.act > 4) return; if (this.away > 0.25) { q.who = null; q.act = 5; return; } const w = q.who!; if (caught && q.act < 4) { w.step = 0; return; } /* whoever is watched does not do anything */
    const go = (to: P2, v: number, turn = true): boolean => { const dx = to[0] - w.at[0], dz = to[1] - w.at[1], d = Math.hypot(dx, dz), k = Math.min(d, v * dt); if (d > 1e-4) { w.at[0] += (dx / d) * k; w.at[1] += (dz / d) * k; } w.phase += k * 4.15; w.step += ((v > 0.6 ? 0.42 : 0.2) * (d > 0.02 ? 1 : 0) - w.step) * Math.min(1, dt * 6); const yaw = turn && d > 0.15 ? Math.atan2(dx, -dz) : 0; w.yaw += wrapPi(yaw - w.yaw) * Math.min(1, dt * 5); return d < 0.02; };
    if (q.act === 1) { if (go([c.at[0], c.at[1] + HOLD], 1.05) && Math.abs(w.yaw) < 0.1) { q.act = 2; q.t = 0; } return; }
    if (q.act === 2) {
      const dx = q.to[0] - c.at[0], dz = q.to[1] - c.at[1], d = Math.hypot(dx, dz), v = 0.42 * smooth(0, 0.9, q.t) * smooth(-0.05, 0.3, d); if (d < 0.02 || Math.hypot(me[0] - c.at[0], me[1] - c.at[1]) < 0.8) { q.act = 3; q.t = 0; return; }
      const k = Math.min(d, v * dt); c.at[0] += (dx / d) * k; c.at[1] += (dz / d) * k; this.push = v / 0.42; const [x, z] = this.world(q, ...c.at); this.at = [q.o.x + x, q.o.y + 0.1, q.o.z + z]; go([c.at[0], c.at[1] + HOLD], v + 0.05, false); w.step = Math.max(w.step, 0.12 * this.push); const [a, b] = this.world(q, c.at[0] - c.home[0] - c.shoved[0], c.at[1] - c.home[1] - c.shoved[1]); shove(q.p.g!.b, c.cols, a, b); c.shoved = [c.at[0] - c.home[0], c.at[1] - c.home[1]]; return;
    }
    if (q.act === 3) { w.step *= Math.exp(-dt * 8); if (q.t > 9) { q.act = 4; q.t = 0; } return; }
    if (go([YARD.door, YARD.l + 0.3], 1.05)) { q.who = null; q.act = 5; }
  }
  private seenAt(q: Room, at: P2): boolean { const [x, z] = this.world(q, ...at), s = q.p.s!, c = Math.floor((q.o.z + z) / CELL) * s.w + Math.floor((q.o.x + x) / CELL); return this.G.vis.has(c); }
  /** floor by floor, from far away to here */
  private lights(q: Room, dt: number): void {
    const G = this.G, was = Math.floor(this.dark), click = (n: number): void => { const [x, z] = this.world(q, 0, -YARD.across); for (const e of n ? [-1, 1] : [1]) this.heard.push({ x: q.o.x + x, y: q.o.y + 1.4 + e * n * YARD.storey, z: q.o.z + z, v: 1 / (1 + n * 0.28) }); };
    if (q.act === 0) { if (q.wait < 3.5) return; q.act = 1; q.t = 0; G.wait(60); return; }
    if (q.act === 1) { const k = clamp(q.t / 11, 0, 1); this.dark = (FLOORS - 0.1) * Math.pow(k, 0.8); this.few = Math.pow(k, 1.6); if (Math.floor(this.dark) > was) click(FLOORS - was); if (k >= 1) { q.act = 2; q.t = 0; } return; }
    if (q.act === 2) { if (q.t > 3.2) { this.dark = FLOORS + 1; q.act = 3; q.t = 0; click(0); } return; }
    const c = q.chair, caught = !!c && this.direct(q, c.at) && this.seenAt(q, c.at);
    if (q.act === 3) { if (q.t > 2.4 && this.seen && !caught) { this.sits = true; q.act = 4; q.t = 0; } return; }
    if (q.act === 4) { if (caught || this.away > 0.15 || q.t > 30) { this.sits = false; q.act = 5; q.t = 0; return; } this.met.dark += dt; return; }
    if (this.dark && this.away > 6) this.dark = this.few = 0; // it is as if nothing had been
  }

  /** is somebody at one of them right now? */
  get busy(): boolean { return !!this.small; }
  /** the small windows in other places */
  private little(dt: number, large: boolean, props: PropInst[], g: GpuSheet): void {
    const G = this.G, P = G.P, w = this.small; if ((this.look -= dt) <= 0) {
      this.look = 0.2; this.from = null; let best = 7; if (!large) for (const m of g.b.propMeshes) { const o = props[m.prop]; if (o.type !== 'window' || o.p.st !== 4 || !m.cells.some((c) => G.vis.has(c))) continue; const d = Math.hypot(o.x - P.x, o.z - P.z), a = (o.yaw * Math.PI) / 180, front = Math.sin(a) * (P.x - o.x) - Math.cos(a) * (P.z - o.z); if (d < best && front > 0.3 && Math.abs(wrapPi(Math.atan2(o.x - P.x, -(o.z - P.z)) - P.yaw)) < 0.7) { best = d; this.from = o; } }
      this.stare = this.from ? this.stare + 0.2 : Math.max(0, this.stare - 0.1); }
    const o = this.from; if (o) { const a = (o.yaw * Math.PI) / 180, front = Math.sin(a) * (P.x - o.x) - Math.cos(a) * (P.z - o.z); this.near = Math.max(this.near, clamp(1.1 - front / 3, 0, 0.8)); this.win = [o.x - Math.sin(a) * 0.9, o.y + 0.6, o.z + Math.cos(a) * 0.9]; }
    if (!w) { if (o && this.stare > 3.5 && G.time > this.due) { const at = this.lit(o); if (at) { this.small = { o, col: at[0], floor: at[1], act: 1, t: 0 }; this.flip(this.small); G.wait(15); } else this.stare = 2; } return; }
    w.t += dt; if (!o || o !== w.o) { if (w.act !== 2 || w.t > 0.4) { this.small = null; this.due = G.time + (this.met.window > 1 ? lerp(520, 200, this.dial) : 30) * this.r.range(0.7, 1.4); } return; }
    if (w.act === 1 && w.t > 1.7) { w.act = 2; w.t = 0; this.flip(w); } else if (w.act === 2) { this.met.window += dt; if (w.t > 7.5 || Math.hypot(o.x - P.x, o.z - P.z) < 1.25) { w.act = 3; w.t = 0; this.flip(w); } } else if (w.act === 3 && w.t > 2.8) { this.small = null; this.due = G.time + lerp(520, 200, this.dial) * this.r.range(0.7, 1.4); }
  }
  /** a switch over there */
  private flip(w: Small): void { const o = w.o, a = (o.yaw * Math.PI) / 180, x = (w.col < 0 ? -(YARD.w + 0.42 + (-w.col - 1.5) * 2.62) : YARD.w + 0.42 + (w.col - 0.5) * 2.62) - Number(o.p.ox ?? 0); this.heard.push({ x: o.x - x * Math.cos(a) - Math.sin(a) * YARD.across, y: o.y + 0.7 + w.floor * YARD.storey, z: o.z - x * Math.sin(a) + Math.cos(a) * YARD.across, v: 0.3 }); }
  /** one of the windows over there with a light in it that they can see from where they are: which column, which floor */
  private lit(o: PropInst): P2 | null {
    const P = this.G.P, a = (o.yaw * Math.PI) / 180, x = (P.camX - o.x) * -Math.cos(a) + (P.camZ - o.z) * -Math.sin(a) + Number(o.p.ox ?? 0), z = Math.sin(a) * (P.camX - o.x) - Math.cos(a) * (P.camZ - o.z), y = P.eye - o.y + Number(o.p.ys ?? 0.9), W = Number(o.p.w ?? 1) / 2 - 0.05, H = Number(o.p.h ?? 1.1), l: P2[] = [], turn = (c: number, f: number): number => Math.floor(this.G.time / 760 + hash(c * 13 + 5, f * 13 + 5));
    for (let f = -2; f <= 2; f++) for (const c of [-3, -2, 1, 2, 3]) { const X = c < 0 ? -(YARD.w + 0.42 + (-c - 1.5) * 2.62) : YARD.w + 0.42 + (c - 0.5) * 2.62, Y = f * YARD.storey + 1.6, k = z / (z + YARD.across), px = x + (X - x) * k - Number(o.p.ox ?? 0), py = y + (Y - y) * k - Number(o.p.ys ?? 0.9); if (Math.abs(px) > W - 0.12 || Math.abs(px) < 0.08 || py < 0.15 || py > H - 0.12) continue; if (hash(c * 17 + turn(c, f), f * 17 + turn(c, f)) <= 0.44) l.push([c, f]); }
    return l.length ? this.r.pick(l) : null;
  }
}
