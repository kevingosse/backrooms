/**
 * The people downstairs. There is a room in which everything hangs from the ceiling, and only what is in its mirror is the right way up. Whoever looks into
 * it sees somebody's living room, and themselves, on its ceiling. They are not alone in there: somebody sits on the sofa, and hears every step.
 *
 * What one does up here is all that they do anything about. As long as nobody moves they look at their television. Whoever walks about makes them look up,
 * and whoever does not stop makes them fetch the broom. In the room itself there is never anybody. There are only steps overhead, and somebody knocking on
 * the floor from below.
 */
import { clamp, damp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body, GpuSheet, Moves } from '../render/renderer.ts';
import { SUB } from '../world/flood.ts';
import { CELL, E_OPEN, EYE, HALF, PropInst, Sheet, sideKind } from '../world/sheet.ts';
import type { Game } from './game.ts';
import { Flow, GRAIN, Walk, go, near, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

const SIT = 0, RISE = 1, FETCH = 2, UNDER = 3, POKE = 4, WAIT = 5, BACK = 6, HOME = 7, DOWN = 8, STAND = 9;
/** how far from the wall behind the sofa their hips are, how long a thigh is and how far it is bent (as in VS_MAIN), how far in front of them the broom is, and how far away from somebody they keep */
const SEAT = 0.5, THIGH = 0.42, BENT = 1.396, REACH = 0.4, APART = 0.82;
/** how often they poke, and how long each of them takes */
const POKES = 3, POKED = 0.46;
interface Man { x: number; z: number; yaw: number; sit: number; tool: number; push: number; turn: number; nod: number; phase: number; step: number; state: number; t: number; w: Walk | null; goal: [number, number]; seat: [number, number, number]; /** how slow they are to notice */ lag: number; /** for how long they have looked into the mirror */ eye: number }
interface Glass { p: PropInst; x: number; z: number; nx: number; nz: number; y: number; half: number; high: number; sum: number }
interface Flat { p: Place; g: GpuSheet; rev: number; room: number; /** where the ceiling and the floor are */ top: number; low: number; /** they are on the other side */ over: boolean; mir: Glass; tv: [number, number]; broom: { i: number; x: number; z: number; yaw: number } | null; /** the lamp on its cord: which mesh. It hangs from what somebody knocks on */ lamp: number; side: Place; men: Man[]; light: number[] }
export interface Bump { k: 'over' | 'poke' | 'creak' | 'broom'; x: number; y: number; z: number; v: number }

export class Below {
  /** for how many seconds they have seen: themselves on the ceiling, somebody who hears them, somebody who looks at them in the same mirror, all of them, and those who have come up. And how often somebody has knocked from below */
  met = { hung: 0, ears: 0, eyes: 0, all: 0, up: 0, knock: 0 };
  heard: Bump[] = []; /** how much noise they have made just now, in steps, and how long ago the last one was */ loud = 0; quiet = 99;
  /** they are looking into the mirror, and for how long */ gaze = 0;
  private f: Flat | null = null; private foot = 0; private at: [number, number] = [0, 0]; private r: RNG; private told = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }
  /** they are in that room */
  get on(): boolean { return !!this.f; }
  get state(): number { return this.f?.men[0]?.state ?? -1; }

  /** what there is in here, and who */
  private enter(p: Place): Flat | null {
    const s = p.s!, g = p.g!, room = s.tags.attractorRoom as number, own = (o: PropInst): boolean => s.room[Math.floor(o.z / CELL) * s.w + Math.floor(o.x / CELL)] === room, find = (t: string): PropInst | undefined => s.props.find((o) => o.type === t && own(o)), m = s.props.find((o) => o.type === 'mirror' && own(o)), sofa = find('sofa'), tv = find('crt'), b = find('broom'); if (!m || !sofa) return null;
    const c = Math.floor(sofa.z / CELL) * s.w + Math.floor(sofa.x / CELL), top = s.ceilH[c] / 100, low = s.floorH[c] / 100, over = !!sofa.p.qu, a = (m.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), rev = p.spec.attractor!.rev;
    const f: Flat = { p, g, rev, room, top, low, over, mir: { p: m, x: m.x + nx * 0.012, z: m.z + nz * 0.012, nx, nz, y: m.y, half: (m.p.w as number) / 2, high: (m.p.h as number) / 2, sum: 2 * m.y }, tv: tv ? [tv.x, tv.z] : [m.x, m.z], broom: b ? { i: g.b.propMeshes.findIndex((q) => s.props[q.prop] === b), x: b.x, z: b.z, yaw: (b.yaw * Math.PI) / 180 } : null, lamp: g.b.propMeshes.findIndex((q) => s.props[q.prop] === find('pendant')), side: p, men: [], light: [0.4, 0.3, 0.2] };
    f.side = this.side(f); f.light = this.average(f); const q = (sofa.yaw * Math.PI) / 180, fx = Math.sin(q), fz = -Math.cos(q), seat = (u: number): [number, number, number] => [sofa.x + fx * SEAT - fz * u, sofa.z + fz * SEAT + fx * u, q], man = (at: [number, number, number], state: number, i: number): Man => ({ x: at[0], z: at[1], yaw: at[2], sit: state === SIT ? 1 : 0, tool: 0, push: 0, turn: 0, nod: 0, phase: 0, step: 0, state, t: 0, w: null, goal: [at[0], at[1]], seat: at, lag: 0.25 + i * 0.35, eye: 0 });
    if (rev < 3) f.men.push(man(seat(rev & 1 ? -0.62 : 0.62), SIT, 0)); else if (rev > 3) for (const [i, u] of [0.62, -0.62, 0].entries()) f.men.push(man(seat(u), SIT, i)); else { const flow = spread(f.side, sofa.x + fx * 2.6, sofa.z + fz * 2.6, 9); for (let i = 0; i < 5; i++) { const at = this.stand(f, flow, i); if (at) f.men.push(man(at, STAND, i)); } if (f.men[0]) f.men[0].tool = 1; }
    this.loud = 0; this.quiet = 99; this.at = [this.G.P.x, this.G.P.z]; this.told = 0; this.gone = this.taken(f); return f;
  }
  /** somewhere under the middle of it, not too close to anybody else */
  private stand(f: Flat, flow: Flow, i: number): [number, number, number] | null {
    const m = f.mir, cx = m.x + m.nx * 2.9, cz = m.z + m.nz * 2.9; let b: [number, number, number] | null = null, bs = 1e9; for (const k of flow.list) { const x = ((k % flow.w) + 0.5) * GRAIN, z = (((k / flow.w) | 0) + 0.5) * GRAIN, d = Math.hypot(x - cx, z - cz), u = Math.abs((x - m.x) * m.nz - (z - m.z) * m.nx); if (f.men.some((o) => Math.hypot(o.x - x, o.z - z) < 0.95) || u > 3 || (x - m.x) * m.nx + (z - m.z) * m.nz < 1.5) continue; const q = Math.abs(d - 0.5 - i * 0.28) + this.r.range(0, 0.7); if (q < bs) { bs = q; b = [x, z, Math.atan2(cx - x, -(cz - z))]; } } return b;
  }
  /** where there is room for somebody on their side: a place like this one, for finding a way in */
  private side(f: Flat): Place {
    const s = f.p.s!, b = f.p.g!.b, way = new Uint8Array(s.w * s.h * SUB * SUB), y0 = f.over ? f.top - 1.76 : f.low + 0.04, y1 = f.over ? f.top - 0.04 : f.low + 1.76, near = new Set<number>(); for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === f.room) for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) near.add(b.colList[i]); const cols = [...near].map((i) => b.col[i]).filter((o) => o.y1 > y0 && o.y0 < y1), R = 0.24;
    for (let c = 0; c < s.open.length; c++) { if (!s.open[c] || s.room[c] !== f.room) continue; const X = c % s.w, Z = (c / s.w) | 0, shut = [0, 1, 2, 3].map((d) => sideKind(s, X, Z, d) !== E_OPEN); for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) {
      const u = (i + 0.5) * GRAIN, v = (j + 0.5) * GRAIN, e = HALF + R; if ((shut[0] && v < e) || (shut[2] && CELL - v < e) || (shut[3] && u < e) || (shut[1] && CELL - u < e)) continue; const x = X * CELL + u, z = Z * CELL + v;
      if (cols.some((o) => { const a = (o.yaw * Math.PI) / 180, dx = x - o.x, dz = z - o.z; return o.t === 1 ? Math.hypot(dx, dz) < o.hx + R : Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) < o.hx + R && Math.abs(dz * Math.cos(a) - dx * Math.sin(a)) < o.hz + R; })) continue; way[c * SUB * SUB + j * SUB + i] = 2;
    } } return { ...f.p, s, g: { ...f.g, b: { ...b, way } } } as unknown as Place;
  }
  /** how light it is in the middle of the room: they are at least as close to the lamp as the floor is */
  private average(f: Flat): number[] { const s: Sheet = f.p.s!, l = f.g.b.floorLight, o = [0, 0, 0]; let n = 0; for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === f.room) { n++; for (let k = 0; k < 3; k++) o[k] += l[c * 4 + k]; } return o.map((v) => v / Math.max(1, n)); }

  // ------------------------------------------------------------------ the mirror
  /** where one sees in it what is there */
  private tip(f: Flat, x: number, y: number, z: number): [number, number, number] { const m = f.mir, d = 2 * ((x - m.x) * m.nx + (z - m.z) * m.nz); return [x - d * m.nx, this.flip(f, y), z - d * m.nz]; }
  private flip(f: Flat, y: number): number { return f.over ? f.mir.sum - y : y; }
  /** through which point of the glass they see that, if they do */
  private through(f: Flat, x: number, y: number, z: number, wide = 1): [number, number, number] | null {
    const P = this.G.P, m = f.mir, [vx, vy, vz] = this.tip(f, x, y, z), ex = P.camX, ey = P.eye, ez = P.camZ, d0 = (ex - m.x) * m.nx + (ez - m.z) * m.nz, d1 = -((vx - m.x) * m.nx + (vz - m.z) * m.nz); if (d0 < 0.12 || d1 < 0) return null; const t = d0 / (d0 + d1), p: [number, number, number] = [ex + (vx - ex) * t, ey + (vy - ey) * t, ez + (vz - ez) * t];
    if (Math.abs((p[0] - m.x) * m.nz - (p[2] - m.z) * m.nx) > m.half || Math.abs(p[1] - m.y) > m.high) return null; if (wide > 1) return p; const yaw = Math.atan2(p[0] - ex, -(p[2] - ez)), h = Math.hypot(p[0] - ex, p[2] - ez); return Math.abs(wrapPi(yaw - P.yaw)) < Math.atan(this.G.tanV * this.G.aspect) * 0.92 && Math.abs(Math.atan2(p[1] - ey, h) - P.pitch) < Math.atan(this.G.tanV) * 0.95 ? p : null;
  }
  private head(f: Flat, o: Man): [number, number, number] { const h = EYE + 0.03 - THIGH * (1 - Math.cos(BENT * o.sit)); return [o.x, f.over ? f.top - h : f.low + h, o.z]; }

  // ------------------------------------------------------------------ what they do with their heads
  /** towards that point. True: as good as */
  private face(f: Flat, o: Man, x: number, y: number, z: number, dt: number, rate = 4): boolean { const [hx, hy, hz] = this.head(f, o), dx = x - hx, dz = z - hz, up = f.over ? hy - y : y - hy, yaw = clamp(wrapPi(Math.atan2(dx, -dz) - o.yaw), -1.3, 1.3), nod = clamp(Math.atan2(up, Math.max(0.35, Math.hypot(dx, dz))), -0.6, 0.72); o.turn = damp(o.turn, yaw, rate, dt); o.nod = damp(o.nod, nod, rate, dt); return Math.abs(o.turn - yaw) < 0.12 && Math.abs(o.nod - nod) < 0.12; }
  /** at the ceiling, where the steps are */
  private listen(f: Flat, o: Man, dt: number): void { this.face(f, o, this.at[0], f.over ? f.low : f.low + EYE, this.at[1], dt, 3.4); }
  /** into the mirror, and there at them */
  private meet(f: Flat, o: Man, dt: number): void { const h = this.head(f, o), p = this.through(f, ...h, 2); if (!p) { o.eye = 0; this.listen(f, o, dt); return; } if (this.face(f, o, p[0], this.flip(f, p[1]), p[2], dt, 3)) o.eye += dt; }
  /** on the spot, with small steps */
  private round(o: Man, to: number, dt: number, rate = 2.4): number { const d = wrapPi(to - o.yaw), k = clamp(d, -rate * dt, rate * dt); o.yaw = wrapPi(o.yaw + k); const left = Math.abs(d) - Math.abs(k), was = Math.floor(o.phase / Math.PI); o.step = damp(o.step, left > 0.05 ? 0.12 : 0, 8, dt); if (left > 0.05) o.phase += dt * 4.8; if (Math.floor(o.phase / Math.PI) !== was) this.tread(o, 0.5); return left; }
  private tread(o: Man, v: number): void { const f = this.f!; if (f.over) this.heard.push({ k: 'over', x: o.x, y: f.top, z: o.z, v }); }

  // ------------------------------------------------------------------ and with their legs
  private walk(f: Flat, o: Man, to: [number, number], exact = false): boolean {
    const l = spread(f.side, o.x, o.z, 14), k = near(l, to[0], to[1], 0.9); if (k < 0) return false; const way = route(f.side, l, k); if (exact) way.push([to[0], to[1]]); if (!way.length) return false; way.unshift([o.x, o.z]); o.w = start(way, o.yaw, o.phase); o.goal = [to[0], to[1]]; return true;
  }
  /** false: they are there */
  private pace(o: Man, dt: number, k: number): boolean { if (!o.w) return false; const was = Math.floor(o.w.phase / Math.PI), on = go(o.w, dt, k); o.x = o.w.x; o.z = o.w.z; o.yaw = o.w.yaw; o.phase = o.w.phase; o.step = o.w.step; if (Math.floor(o.phase / Math.PI) !== was) this.tread(o, 0.8); if (!on) o.w = null; return on; }
  /** where they have to stand so that the broom reaches the ceiling right next to those steps, and so that one sees them past oneself */
  private under(f: Flat, o: Man): [number, number] | null {
    const l = spread(f.side, o.x, o.z, 14), m = f.mir, [ax, az] = this.at; let b: [number, number] | null = null, bs = 1e9; for (const k of l.list) { const x = ((k % l.w) + 0.5) * GRAIN, z = (((k / l.w) | 0) + 0.5) * GRAIN, dx = x - ax, dz = z - az, d = Math.hypot(dx, dz); if (d < 0.66 || d > 2.6 || f.men.some((q) => q !== o && Math.hypot(q.x - x, q.z - z) < 0.7)) continue; const s = Math.abs(d - APART) * 3 + (l.far[k] / 50) * 0.12 + Math.max(0, 0.78 - Math.abs(dx * m.nz - dz * m.nx)) * 2.6; if (s < bs) { bs = s; b = [x, z]; } } return b;
  }
  private settle(o: Man, sit: number): void { const [x, z, yaw] = o.seat, k = THIGH * (Math.sin(BENT) - Math.sin(BENT * sit)); o.sit = sit; o.x = x + Math.sin(yaw) * k; o.z = z - Math.cos(yaw) * k; o.yaw = yaw; }

  update(dt: number): void {
    const G = this.G, P = G.P, p = G.cur; if (p.spec.attractor?.id !== 'below' || !p.s || !p.g) { this.f = null; return; } if (this.f?.p !== p || this.f.g !== p.g) this.f = this.enter(p); const f = this.f; if (!f) return;
    const inside = p.s.room[G.cell] === f.room, n = Math.floor(P.gait / Math.PI); if (n !== this.foot) { this.foot = n; if (inside && P.speed > 0.3) { this.loud += P.speed > 3 ? 1.7 : 1; this.quiet = 0; this.at = [P.x, P.z]; } } this.loud = Math.max(0, this.loud - 0.55 * dt); this.quiet += dt;
    if (this.gone !== this.taken(f) && f.broom && !f.g.b.propMeshes[f.broom.i]?.cells.some((c) => G.vis.has(c))) this.gone = !this.gone;
    const m = f.mir, front = (P.x - m.x) * m.nx + (P.z - m.z) * m.nz, looks = inside && front > 0.15 && !!this.through(f, P.x, f.low + 1.2 * P.size, P.z); this.gaze = looks ? this.gaze + dt : 0; if (looks) { if (f.over) this.met.hung += dt; if (this.gaze > 1) G.scribe.say(f.over ? 'It walks on the ceiling.' : 'It is not alone.', 1e9, 0.5); }
    for (const o of f.men) { o.t += dt; if (f.rev === 3) this.waiting(f, o, dt); else if (f.rev > 3) this.guest(f, o, dt); else this.tenant(f, o, dt); if (inside && this.through(f, ...this.head(f, o))) { if (f.rev === 3) this.met.all += dt / f.men.length; else if (f.rev > 3) this.met.up += dt / f.men.length; else this.met.ears += dt; if (o.eye > 0.2) this.met.eyes += dt; } }
  }
  private is(o: Man, state: number): void { o.state = state; o.t = 0; }

  /** somebody who wants to watch television in peace */
  private tenant(f: Flat, o: Man, dt: number): void {
    const G = this.G, [ax, az] = this.at, b = f.broom, calm = [9, 6.5, 4.5][f.rev] ?? 6, hold = (): number => Math.atan2(ax - o.x, -(az - o.z)); if (o.state !== SIT) G.wait(6);
    if (o.state === SIT) {
      this.settle(o, 1); o.eye = 0; if (this.quiet < 2.8 && this.loud > 1.6) this.listen(f, o, dt); else if (f.rev === 2 && this.gaze > 5) this.meet(f, o, dt); else this.face(f, o, f.tv[0], f.over ? f.top - 0.8 : f.low + 0.8, f.tv[1], dt, 2.2);
      if (this.loud > calm && o.t > 3) { this.is(o, RISE); this.heard.push({ k: 'creak', x: o.x, y: f.top, z: o.z, v: 1 }); G.scribe.say('Somebody has heard it.', 200, 0.5); } return;
    }
    if (o.state === RISE) { const u = clamp(o.t / 1.3, 0, 1); this.settle(o, 1 - u * u * (3 - 2 * u)); if (o.t < 0.5) this.listen(f, o, dt); else { o.turn = damp(o.turn, 0, 4, dt); o.nod = damp(o.nod, 0.1, 4, dt); } if (u === 1) { this.is(o, b && o.tool < 0.5 ? FETCH : UNDER); if (b) this.walk(f, o, [b.x + Math.sin(b.yaw) * 0.68, b.z - Math.cos(b.yaw) * 0.68]); } return; }
    if (o.state === FETCH) { o.turn = damp(o.turn, 0, 4, dt); if (this.pace(o, dt, 0.86)) { o.nod = damp(o.nod, 0.12, 4, dt); o.t = 0; return; } o.nod = damp(o.nod, -0.25, 4, dt); if (this.round(o, b!.yaw + Math.PI, dt) > 0.12) { o.t = 0; return; } o.tool = clamp(o.tool + dt / 0.55, 0, 1); if (o.t < 0.7) return; o.tool = 1; this.heard.push({ k: 'broom', x: b!.x, y: f.top - 1, z: b!.z, v: 0.7 }); this.is(o, UNDER); return; }
    if (o.state === UNDER) { // they have to stop somewhere, if only for a moment
      if (!o.w || (o.t > 0.8 && Math.hypot(ax - this.was[0], az - this.was[1]) > 0.8)) { const to = this.under(f, o); this.was = [ax, az]; o.t = 0; if (!to) { this.is(o, WAIT); return; } if (Math.hypot(to[0] - o.x, to[1] - o.z) < 0.3 || !this.walk(f, o, to)) { o.w = null; this.is(o, POKE); return; } }
      this.listen(f, o, dt); if (!this.pace(o, dt, this.loud > 12 ? 1.2 : 0.95)) this.is(o, POKE); return;
    }
    if (o.state === POKE) {
      this.listen(f, o, dt); if (this.round(o, hold(), dt, 3) > 0.25 && o.t < 1.2 && o.push === 0) { return; } const from = o.goal[0] === 1e9 ? o.goal[1] : ((o.goal = [1e9, o.t]), o.t), t = o.t - from - 0.25, i = Math.floor(t / POKED), u = t / POKED - i; if (t < 0) return;
      if (i >= POKES) { o.push = 0; this.loud = Math.min(this.loud, 1); this.is(o, WAIT); return; } o.push = u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82; if (u < 0.18) this.hit = false; else if (!this.hit) { this.hit = true; const v = [0.85, 1, 0.92][i] * [0.85, 0.95, 1.05][f.rev]; this.heard.push({ k: 'poke', x: o.x + Math.sin(o.yaw) * REACH, y: f.low, z: o.z - Math.cos(o.yaw) * REACH, v }); this.met.knock++; this.jolt = G.time; if (i === 2) G.scribe.say(this.r.pick(['It has been asked to be quiet.', 'Somebody has knocked on its floor.']), 60, 0.8); } return;
    }
    if (o.state === WAIT) { // is it quiet now?
      if (this.quiet > 1.3 && this.gaze > 0.6 && (f.rev > 0 || this.told > 1) && o.t > 1.2) this.meet(f, o, dt); else { o.eye = 0; this.listen(f, o, dt); } if (this.quiet > 0.8) this.round(o, hold(), dt, 1.6); else o.step = damp(o.step, 0, 8, dt);
      if (this.loud > 2.4 && o.t > 0.9) { this.told++; this.is(o, UNDER); return; } if (this.quiet > 9 && o.t > 7 && (o.eye === 0 || o.eye > 6)) { this.told++; o.eye = 0; if (b) this.walk(f, o, [b.x + Math.sin(b.yaw) * 0.68, b.z - Math.cos(b.yaw) * 0.68]); this.is(o, BACK); } return;
    }
    if (o.state === BACK) { if (this.loud > 4) { o.w = null; this.is(o, UNDER); return; } o.turn = damp(o.turn, 0, 4, dt); o.nod = damp(o.nod, -0.05, 4, dt); if (this.pace(o, dt, 0.8)) { o.t = 0; return; } if (b && this.round(o, b.yaw + Math.PI, dt) > 0.12) { o.t = 0; return; } if (o.tool === 1) this.heard.push({ k: 'broom', x: o.x, y: f.top - 1, z: o.z, v: 0.6 }); o.tool = clamp(o.tool - dt / 0.5, 0, 1); if (o.t < 0.7) return; o.tool = 0; const [x, z, yaw] = o.seat, k = THIGH * Math.sin(BENT); this.walk(f, o, [x + Math.sin(yaw) * k, z - Math.cos(yaw) * k], true); this.is(o, HOME); return; }
    if (o.state === HOME) { if (this.pace(o, dt, 0.8)) { o.nod = damp(o.nod, -0.1, 4, dt); return; } if (this.round(o, o.seat[2], dt) > 0.03) return; this.is(o, DOWN); this.heard.push({ k: 'creak', x: o.x, y: f.top, z: o.z, v: 0.8 }); return; }
    if (o.state === DOWN) { const u = clamp(o.t / 1.5, 0, 1); this.settle(o, u * u * (3 - 2 * u)); o.step = 0; o.nod = damp(o.nod, 0, 3, dt); if (u === 1) { this.is(o, SIT); this.loud = Math.min(this.loud, 1); } }
  }
  private was: [number, number] = [0, 0]; private hit = true;

  /** all of them have come to hear it for themselves. Whoever is right above one of them has them step aside */
  private waiting(f: Flat, o: Man, dt: number): void {
    const [ax, az] = this.at, d = Math.hypot(ax - o.x, az - o.z); if (o.w) { this.listen(f, o, dt); if (!this.pace(o, dt, 0.7)) o.t = 0; return; } if (d < 0.62 && o.t > 0.4) { const to = this.under(f, o); if (to && this.walk(f, o, to)) return; }
    if (this.quiet > 3 + o.lag && this.gaze > 2.4 + o.lag) { this.meet(f, o, dt); o.step = damp(o.step, 0, 8, dt); return; } o.eye = 0; if (this.quiet > o.lag) this.listen(f, o, dt); const yaw = Math.atan2(ax - o.x, -(az - o.z)); if (Math.abs(wrapPi(yaw - o.yaw)) > 0.7 || o.step > 0.06) this.round(o, yaw, dt, 1.5); else o.step = damp(o.step, 0, 8, dt);
  }
  /** they sit where they always sit. Only that it is up here now */
  private guest(f: Flat, o: Man, dt: number): void { const P = this.G.P; this.settle(o, 1); if (this.gaze > 2.6 + o.lag * 2) { this.meet(f, o, dt); return; } o.eye = 0; this.face(f, o, P.x, P.eye, P.z, dt, 1.6 / (0.4 + o.lag)); }

  /** who is in the mirror. They are themselves among them, whether or not they have ever been in one before */
  shown(): Body[] {
    const f = this.f, G = this.G; if (!f) return []; const you = G.others.you(), l = f.light, lit = (k: number): number[] => l.map((v) => v * k); return [{ ...you, light: you.light.map((v, i) => Math.max(v, l[i])), low: f.over }, ...f.men.map((o): Body => ({ x: o.x, y: f.over ? f.top : f.low, z: o.z, yaw: o.yaw, size: 1, phase: o.phase, step: o.step, nod: o.nod, turn: o.turn, sit: o.sit, tool: o.tool + (o.tool === 1 ? o.push : 0), hang: f.over, low: f.over, veil: 1, light: lit(1.5), on: 1 }))];
  }
  /** the mirror they are in */
  owns(p: PropInst): boolean { return this.f?.mir.p === p; }
  /** what is not where it is in the room, because one of them has it in their hands. In the room itself it is never seen to go: it is not there the next time one looks */
  moves(g: GpuSheet, glass = false): Moves | undefined {
    const f = this.f, t = this.G.time - this.jolt; if (!f || f.g !== g) return undefined; const m: Moves = new Map(); if (f.broom && (glass ? this.taken(f) : this.gone)) m.set(f.broom.i, null);
    if (f.lamp >= 0 && t < 0.8) { const a = 0.012 * Math.exp(-5.5 * t) * Math.sin(47 * t); m.set(f.lamp, [a, a * 0.45]); } return m.size ? m : undefined;
  }
  private gone = false; private jolt = -9;
  private taken(f: Flat): boolean { return f.men.some((o) => o.tool > 0.02); }
}
