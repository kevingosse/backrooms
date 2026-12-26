/**
 * THE MACHINE (gen/machine.ts, world/vend.ts). It goes on when somebody comes. What is behind its glass are rooms, each of them as large as a hand and as it is at the moment: they are in a place that nobody
 * ever gets to (gen/stock.ts), and from there they are drawn into their cartons.
 *
 * One does not have to press anything. Whoever looks at one of them for long enough has chosen it. The coils turn, it leans over the edge, is stuck for a moment, and falls. From then on it is the
 * room that all ways out of here lead to, and what stood in it does not stand any more.
 *
 * There is somebody in one of them. They turn round to whoever looks in, and if theirs is the one that has been chosen, they leave by the door while there is time.
 *
 * And in one of them somebody stands in front of a machine. What happens to that room happens to it here as well.
 *
 * Whoever is in one that has fallen hears what that is like from down there. They are not the only ones who buy something, and what somebody else has bought comes down right next to them.
 */
import { M4, V3, clamp, damp, lerp, m4, m4inv, m4mul, smooth, wrapPi } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { BIOMES, CLEAR } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import { coilAt } from '../gen/props_vend.ts';
import { stands } from '../gen/topple.ts';
import type { Body, GpuSheet, Moves, Piece, Pose, Turn } from '../render/renderer.ts';
import { reached } from '../world/flood.ts';
import { M } from '../world/mats.ts';
import { CELL, HALF, PropInst, Sheet } from '../world/sheet.ts';
import { CARD, CASE, Fall, INNER, Lie, PANE, SLOTS, TRAY, code, fall, inSlot, slot } from '../world/vend.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import { lightIn } from './look.ts';
import { strike } from './sensor.ts';
import { WALK, type Walk, free, go, long, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

/** the place with the rooms in it, and which one of them is in which slot. Below 0: none of them, but this very room (SELF), or nothing at all (NONE) */
export interface Stock { p: Place; at: number[] }
export const SELF = -2, NONE = -1;
/** what is going to become of this place, and how it does */
export interface Fate { p: Place; go: (to: { x: number; z: number; yaw: number }) => void }
/** how close they have to be, and for how long they have to look at one of them until that is what they want (m, s) */
const NEAR = 2.3, LONG = 4.6, /** from how far away it notices that somebody is coming (m) */ WAKES = 11, /** for how long there is nothing to be seen, once all of it has come down (s) */ BLACK = 1.3, /** and for how long one hears that something is on its way, down there (s) */ COMES = 5.6, /** how fast somebody leaves who has to (m/s), and how long it takes them to get going and to stop (s) */ RUNS = 3, LATE = 0.95;

/** one of the rooms: its cells, the middle of the side that is open, on the floor, how much smaller than it is it is in there, and what stands loose in it. room: which cells of it are not the black cloth behind its doors */
interface Isle { vis: VisibleSet; room: Set<number>; dark: number[]; x: number; y: number; z: number; k: number; top: number; fog: number[]; soak: number[]; bright: number; loose: [number, number][] }
interface Slot { i: number; of: string; box: number; coils: [number, number][]; h: number; d: number }
interface Case { p: Place; o: PropInst; mesh: number; m: M4; back: M4; slots: Slot[]; codes: Map<string, number>; key: string }
/** somebody in one of the rooms. at: 0 they stand there, 1 they have noticed that somebody is looking, 2 they leave, 3 they have left */
interface Dweller { i: number; at: 0 | 1 | 2 | 3; t: number; x: number; y: number; z: number; yaw: number; turn: number; nod: number; phase: number; step: number; way: [number, number][]; walk: Walk | null; quick: number; light: number[] }
export interface Noise { k: 'on' | 'code' | 'taken' | 'leans' | 'slips' | 'down' | 'tilts' | 'crash' | 'above' | 'next'; x: number; y: number; z: number; v: number }

const frame = (O: [V3, V3, V3], at: V3, k = 1): M4 => { const m = m4(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i * 4 + j] = O[i][j] * k; m[12] = at[0]; m[13] = at[1]; m[14] = at[2]; return m; };
const place = (o: PropInst): M4 => { const a = (o.yaw * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a); return frame([[c, 0, n], [0, 1, 0], [-n, 0, c]], [o.x, o.y, o.z]); };
const times = (m: M4, v: V3): V3 => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
const along = (m: M4, v: V3): V3 => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]];

export class Vend {
  dial = 0.5; /** they have looked at one from close by, seen one fall, been looked at out of one, seen them leave, and themselves in there (s). And all of it has come down with them in it */ met = { look: 0, fall: 0, who: 0, left: 0, self: 0, down: 0, /** they are in one that has fallen (s), and another one has come down next to it */ room: 0, next: 0 };
  heard: Noise[] = []; /** where it is, for whatever can be heard of it all the time, and whether its coils are turning */ at: V3 | null = null; turning = 0;
  /** in which of the slots there is nothing any more, by machine */ private sold = new Map<string, Set<number>>(); private gone = new Set<number>(); /** machines nobody lives in, or not any more */ private empty = new Set<string>();
  private m: Case | null = null; private cur: Place | null = null; private stock: Stock | null = null; /** since when it has been on */ private since = -1; private waited = 0; /** it lies on its face here, and something in it is still on */ private wreck = false;
  /** what they are looking at, for how long already, and for how long not any more */ private pick = NONE; private dwell = 0; private lost = 0;
  /** what is on its way out. to: it is this very room */ private run: { i: number; t: number; f: Fall; to: Fate | null } | null = null; private shook = -9; who: Dweller | null = null;
  /** when they came down with it: they have to get up again */ private fell = -9;
  /** how far this room leans over (rad), as it does in there, and how much there is to be seen, 0..1 */ tilt = 0; dim = 1;
  /** in one of them: for how long, after how long somebody else buys something, since when that is on its way and where to, and when it has come down */ private inside = 0; private wait = 0; private comes: { t: number; x: number; z: number } | null = null; private jolt = -9;
  private isles = new WeakMap<Sheet, Isle[]>(); private r: RNG;
  constructor(private G: Game, private seed = 1) { this.r = new RNG(seed); }

  private find(p: Place): Case | null {
    const s = p.s!, l = p.g!.b.propMeshes, j = s.props.findIndex((q) => q.type === 'vendcase' && q.p.on !== 0 && !q.p.qo); if (j < 0) return null; const o = s.props[j], slots: Slot[] = Array.from({ length: SLOTS }, (_, i) => ({ i, of: '', box: -1, coils: [], h: 0, d: 0 })), codes = new Map<string, number>(); let mesh = -1;
    l.forEach((m, i) => { const q = s.props[m.prop]; if (m.prop === j) mesh = i; if (!q.type.startsWith('vend') || Math.hypot(q.x - o.x, q.z - o.z) > 0.02) return; const t = slots[+(q.p.i ?? 0)]; if (q.type === 'vendcoil') t.coils.push([i, +(q.p.s ?? 1)]); if (q.type === 'vendcode') codes.set(String(q.p.t), i); if (q.type === 'vendbox') Object.assign(t, { of: String(q.p.of), box: i, h: +(q.p.h ?? 0) / 1000, d: +(q.p.d ?? 0) / 1000 }); });
    const m = place(o); return { p, o, mesh, m, back: m4inv(m4(), m), slots, codes, key: `${p.spec.attractor?.rev ?? 0}:${p.spec.attractor?.seed ?? p.spec.seed}` };
  }
  /** whether there is anything of it in the picture: then what they see is in two places already, and they stay where they are. And so they do while the room leans over */
  get seen(): boolean { const m = this.m; return this.tilt > 0 || this.dim < 1 || (!!m && m.p === this.G.cur && m.mesh >= 0 && m.p.g!.b.propMeshes[m.mesh].cells.some((c) => this.G.vis.has(c))); }
  /** its light, which is all there is */
  get lamp(): number[] { const k = this.wreck ? this.dying : this.power; return [k, k, k]; }
  private get power(): number { const t = this.G.time - this.since, s = this.G.time - this.shook; return this.m && this.since >= 0 && t > 0 ? strike(t * 0.8) * (1 - 0.55 * Math.exp(-7 * s) * Math.abs(Math.cos(31 * s))) : 0; }
  private get dying(): number { const t = this.G.time, a = Math.sin(t * 1.3) + Math.sin(t * 2.1 + 2) + Math.sin(t * 0.47); return a > 1.5 ? (Math.sin(t * 53) > 0 ? 0.75 : 0.14) : 0.72 + 0.05 * Math.sin(t * 17); }
  /** and that of one of the rooms: they go on one after the other */
  private shine(i: number): number { const t = this.G.time - this.since - 0.5 - (hashInts(this.seed, i, 7) % 100) * 0.014; return this.since >= 0 && t > 0 ? strike(t) * (0.35 + 0.65 * this.power) : 0; }
  private get says(): string { if (this.run) return 'THANK YOU'; if (this.pick < 0 || this.dwell < 0.45) return 'CHOOSE'; return this.dwell > LONG - 1.6 && ((this.dwell * 3.2) % 1) > 0.55 ? '' : code(this.pick); }

  /** all that has to be known about the rooms in there */
  private list(p: Place): Isle[] {
    const s = p.s!, had = this.isles.get(s); if (had) return had; const l = s.rooms.filter((q) => q.kind === 'attractor').sort((a, b) => a.id - b.id), o = l.map((R, n) => this.isle(p, R.id, l[n + 1]?.id ?? 1e9)); this.isles.set(s, o); return o;
  }
  /** from: which room it is, to: which one is not part of it any more */
  private isle(p: Place, from: number, to: number): Isle {
    const s = p.s!, cells: number[] = [], room = new Set<number>(), dark: number[] = []; let x0 = 1e9, x1 = -1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let c = 0; c < s.open.length; c++) { if (!s.open[c] || s.room[c] < from || s.room[c] >= to || s.fMat[c] === M.nothing) continue; cells.push(c); if (s.fMat[c] === M.blackout) { dark.push(c); continue; } room.add(c); if (s.room[c] !== from) continue; const x = c % s.w, z = (c / s.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z1 = Math.max(z1, z + 1); y0 = Math.min(y0, s.floorH[c]); y1 = Math.max(y1, s.ceilH[c]); }
    const R = s.rooms.find((q) => q.id === from), B = BIOMES[R?.biome ?? p.spec.biome], m = moodOf(R), z = z1 * CELL, loose = p.g!.b.propMeshes.flatMap((e, i): [number, number][] => { const q = s.props[e.prop]; return room.has(e.cell) && !stands(q, q.y - s.floorH[e.cell] / 100) ? [[i, Math.max(0, z - HALF - 0.4 - q.z)]] : []; });
    return { vis: new VisibleSet().only(s, cells), room, dark, x: ((x0 + x1) / 2) * CELL, y: Math.max(y0, -200) / 100, z, k: INNER / ((x1 - x0) * CELL), top: y1 / 100 - 0.06, fog: [...(m?.fog ?? B.fog)], soak: [...(m?.water ?? B.water ?? CLEAR)], bright: m?.bright ?? B.bright, loose };
  }

  /** how the carton of a slot lies at the moment */
  private lie(i: number): Lie { const r = this.run; if (r && r.i === i) return r.f.at(r.t); const o = inSlot(i, [0, TRAY.up, TRAY.back]); return { y: o[1], z: o[2], a: (slot(i).tilt * Math.PI) / 180, n: 0 }; }
  /** what is in it, for an eye that is there. deep: how often this room may be in itself */
  private parts(eye: V3, deep: number, shifts?: Moves): Piece[] {
    const m = this.m!, G = this.G, st = this.stock, out: Piece[] = []; if (!st) return out; const l = st.p !== m.p && st.p.g && st.p.s ? this.list(st.p) : [];
    for (const q of m.slots) {
      const n = q.box < 0 || this.gone.has(q.i) ? NONE : st.at[q.i] ?? NONE; if (n === NONE || (n !== SELF && !l[n])) continue; const own = n === SELF, p = own ? m.p : st.p, e = own ? this.self(p) : l[n], k = e.k, { y, z, a } = this.lie(q.i), c = Math.cos(a), s = Math.sin(a), light = this.shine(q.i), w = this.who;
      const f = m4mul(m4(), m4mul(m4(), m.m, frame([[1, 0, 0], [0, c, s], [0, -s, c]], [slot(q.i).x, y, z])), frame([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [e.x * k, CARD - e.y * k, e.z * k + 0.0012], k)), at = times(m4inv(m4(), f), eye);
      out.push({ g: p.g!, m: f, eye: at, k, free: p.free, vis: e.vis, top: e.top, lamp: own ? G.lamp : G.lamps(+(p.s!.tags.film ?? 0), 0), fog: e.fog, soak: e.soak, gain: Math.max(0.001, own ? 2.2 * light : clamp(e.bright / Math.max(0.2, G.bright), 0.4, 2.5) * light), folk: own ? [G.others.you(), ...G.others.list] : w && w.i === q.i && w.at < 3 ? [this.body(w)] : [], move: own ? shifts : this.slides(q.i, e), parts: own && deep > 0 ? this.parts(at, deep - 1) : undefined });
    }
    return out;
  }
  private me: { s: Sheet; e: Isle } | null = null;
  private self(p: Place): Isle { const s = p.s!, R = (s.tags.attractorRoom as number) ?? 1; if (this.me?.s !== s) this.me = { s, e: this.isle(p, R, R + 1) }; return this.me.e; }
  /** what stands in it slides to the front as soon as that is below the back. It is small, so it does that at once */
  private slides(i: number, e: Isle): Moves | undefined {
    const r = this.run; if (!r || r.i !== i || r.t < r.f.tip) return undefined; let t = 0; for (let u = r.t; u > r.f.tip && r.f.at(u).a < -0.42; u -= 1 / 60) t += 1 / 60; if (!t) return undefined;
    return new Map(e.loose.map(([q, far]): [number, [number, number]] => { const u = Math.max(0, t - (hashInts(q, 5) % 100) * 0.0011); return [q, [0, Math.min(far, 90 * u * u)]]; }));
  }
  /** what is drawn in the cartons */
  view(shifts?: Moves): Piece[] | null { const m = this.m, G = this.G; if (!m || m.p !== G.cur || this.since < 0 || !this.seen) return null; const e = G.pose(), at = times(m.back, [e.x, e.y, e.z]); if (at[2] > -CASE.d) return null; return this.parts([e.x, e.y, e.z], at[2] > -CASE.d - 1.3 && this.stock && this.stock.at.filter((q) => q === SELF).length < 3 ? 1 : 0, shifts); }

  moves(g: GpuSheet): Moves | undefined {
    const m = this.m, r = this.run; if (!m || m.p !== this.G.cur || m.p.g !== g) return undefined; const l: Moves = new Map(), says = this.power > 0.02 ? this.says : ''; for (const [t, i] of m.codes) if (t !== says) l.set(i, null); for (const q of m.slots) if (q.box >= 0 && (this.gone.has(q.i) || (r?.i !== q.i && this.stock && (this.stock.at[q.i] ?? NONE) === NONE))) l.set(q.box, null);
    if (r) {
      const q = m.slots[r.i], x = slot(r.i).x, a = r.f.at(r.t), b = r.f.at(0), p0 = times(m.m, [x, b.y, b.z]), p1 = times(m.m, [x, a.y, a.z]), turn = (pin: V3, axis: V3, hop: V3, by: number): Turn => ({ pin, axis, hop, a: [by], all: true }); if (q.box >= 0 && !this.gone.has(r.i)) l.set(q.box, turn(p0, along(m.m, [1, 0, 0]), [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], a.a - b.a));
      const o = inSlot(r.i, [0, 0, 0]), e = inSlot(r.i, [0, 0, 1]), ax = along(m.m, [e[0] - o[0], e[1] - o[1], e[2] - o[2]]); for (const [i, s] of q.coils) l.set(i, turn(times(m.m, inSlot(r.i, coilAt(s))), ax, [0, 0, 0], -s * Math.PI * 2 * (a.n % 1)));
    }
    return l;
  }

  // ---------------------------------------------------------------- somebody is in there
  private body(w: Dweller): Body { return { x: w.x, y: w.y, z: w.z, yaw: w.yaw, size: 1, phase: w.phase, step: w.step, nod: w.nod, turn: w.turn, veil: 1, light: w.light, on: 1 }; }
  /** they stand where one sees them from out here, with their back to it, and there is a way to one of the doors that they can make in time */
  private moveIn(m: Case, st: Stock): Dweller | null {
    const p = st.p, l = this.list(p), r = this.r, s = p.s!, can = this.r.shuffle(m.slots.filter((q) => q.i < 8 && q.box >= 0 && !this.gone.has(q.i) && st.at[q.i] >= 0).map((q) => q.i));
    for (const i of can) {
      const e = l[st.at[i]], far = Math.min(14, RUNS * (fall(i, m.slots[i].h, m.slots[i].d, 1).tip - LATE)); if (far > 2.6) for (const c of e.dark.slice(0, 3)) {
        const x = ((c % s.w) + 0.5) * CELL, z = (Math.floor(c / s.w) + 0.5) * CELL, f = spread(p, x, z, far, (q) => e.room.has(q) || e.dark.includes(q)), at = f.list.filter((k) => { const X = ((k % f.w) + 0.5) * 0.2, Z = (Math.floor(k / f.w) + 0.5) * 0.2, d = e.z - Z; return e.room.has(Math.floor(Z / CELL) * s.w + Math.floor(X / CELL)) && d > 1.2 && d < 4.6 && Math.abs(X - e.x) < 2.6 && Math.hypot(X - x, Z - z) > 2.4; }); if (!at.length) continue;
        const way = route(p, f, r.pick(at)).reverse() as [number, number][]; if (way.length < 2) continue; const [X, Z] = way[0]; return { i, at: 0, t: 0, x: X, y: s.floorH[Math.floor(Z / CELL) * s.w + Math.floor(X / CELL)] / 100, z: Z, yaw: r.range(-0.7, 0.7), turn: 0, nod: 0, phase: 0, step: 0, way, walk: null, quick: 1, light: lightIn(this.G, p, X, Z) };
      }
    }
    return null;
  }
  /** eye: that of whoever looks in, where it would be if it were in there */
  private lives(w: Dweller, dt: number, m: Case, st: Stock): void {
    if (w.at === 3 || !st.p.g || !st.p.s) return; const G = this.G, r = this.run, mine = this.pick === w.i, e = this.list(st.p)[st.at[w.i]]; if (!e) return; w.t += dt; const own = G.lampsOf(st.p), l = lightIn(G, st.p, w.x, w.z); w.light = w.light.map((v, k) => damp(v, l[k], 5, dt)); void own;
    if (r && r.i === w.i && w.at < 2) { w.at = 2; w.t = 0; w.walk = start(w.way, w.yaw); w.quick = clamp(long(w.way) / Math.max(0.8, r.f.tip - LATE) / WALK, 1, 2.8); }
    if (w.at === 0) { if (mine && this.dwell > 1.3) { w.at = 1; w.t = 0; } }
    if (w.at === 1) {
      /* first the head, then the rest of them. And then they look up at whatever that is */
      const P = G.P, u = times(m.back, [P.camX, P.eye, P.camZ]), q = slot(w.i), X = e.x - (u[0] - q.x) / e.k, Z = e.z - (u[2] - this.lie(w.i).z) / e.k, Y = (u[1] - q.y) / e.k, to = Math.atan2(X - w.x, -(Z - w.z)), d = wrapPi(to - w.yaw - w.turn), body = smooth(0.5, 1.6, w.t);
      w.turn = clamp(w.turn + clamp(d, -1, 1) * dt * 3.2, -1.25, 1.25); const b = wrapPi(to - w.yaw), v = clamp(b, -1, 1) * dt * 2.1 * body; w.yaw = wrapPi(w.yaw + v); w.turn -= v; w.nod = damp(w.nod, w.t > 1.2 ? clamp(Math.atan2(Y - w.y - 1.6, Math.hypot(X - w.x, Z - w.z)), -0.4, 0.75) : 0, 2.6, dt);
      const moving = Math.abs(v) > dt * 0.35; w.phase += moving ? dt * 5 : 0; w.step = damp(w.step, moving ? 0.16 : 0, 8, dt); if (mine) this.met.who += dt; else if (w.t > 9 && this.pick !== w.i && this.lost > 5) { w.at = 0; w.t = 0; }
    } else if (w.at === 0) { w.turn = damp(w.turn, 0, 2, dt); w.nod = damp(w.nod, 0, 2, dt); w.step = damp(w.step, 0, 6, dt); }
    if (w.at === 2 && w.walk) { w.turn = damp(w.turn, 0, 5, dt); w.nod = damp(w.nod, 0, 5, dt); const on = go(w.walk, dt, w.quick); w.x = w.walk.x; w.z = w.walk.z; w.yaw = w.walk.yaw; w.phase = w.walk.phase; w.step = w.walk.step; if (mine || r?.i === w.i) this.met.left += dt; if (!on || long(w.way) - w.walk.at < 0.25 /* behind the door it is dark */ || w.t > (r ? r.f.tip : 5)) { w.at = 3; this.empty.add(m.key); } }
  }

  // ---------------------------------------------------------------- what happens to that room
  get shakes(): boolean { return this.G.time - this.jolt < 1.4; }
  /** somebody else has chosen. First what one can hear of that from down here, and then the floor */
  private below(dt: number): void {
    const G = this.G, P = G.P, p = G.cur, s = p.s!, a = p.spec.attractor, n = G.time - this.jolt; if (!this.m) this.dim = n < 0.9 ? 1 - 0.5 * Math.exp(-6 * n) * Math.abs(Math.cos(27 * n)) : 1; const c = this.comes;
    if (c) { const t0 = c.t; c.t += dt; if (t0 < COMES && c.t >= COMES) { this.jolt = G.time; this.met.next++; this.heard.push({ k: 'next', x: c.x, y: P.y + 0.6, z: c.z, v: 1 }); } if (c.t > COMES + 3) this.comes = null; return; }
    if (!a || a.fell === undefined || a.rev >= 1000 || s.room[G.cell] !== s.tags.attractorRoom || this.run) return; this.met.room += dt; if (!this.wait) this.wait = this.r.range(9, 17); if ((this.inside += dt) < this.wait) return; this.wait = 1e9;
    const at = G.dropped(p); if (!at) return; const d = Math.hypot(at.x - P.x, at.z - P.z) || 1, k = Math.min(1, 9 / d); this.comes = { t: 0, x: P.x + (at.x - P.x) * k, z: P.z + (at.z - P.z) * k }; this.heard.push({ k: 'above', x: P.x + (at.x - P.x) * k * 0.4, y: P.y + 7, z: P.z + (at.z - P.z) * k * 0.4, v: 1 });
  }
  /** the way down is another one now. They stay upright, and everything else does not */
  lean(q: Pose): Pose {
    const n = this.G.time - this.jolt; if (n < 1.4) { const k = Math.exp(-4.5 * n) * (1 - smooth(1, 1.4, n)); q = { ...q, y: q.y + 0.02 * k * Math.cos(39 * n), roll: q.roll + 0.008 * k * Math.sin(31 * n), pitch: q.pitch + 0.006 * k * Math.sin(43 * n) }; }
    const a = this.tilt, low = 1.2 * (1 - smooth(0.9, 2.9, this.G.time - this.fell)); if (low > 0) q = { ...q, y: q.y - low, roll: q.roll + 0.16 * low }; if (!a || !this.m) return q; const ax = along(this.m.m, [1, 0, 0]), c = Math.cos(a), s = Math.sin(a), rot = (v: V3): V3 => { const d = (ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2]) * (1 - c), x = [ax[1] * v[2] - ax[2] * v[1], ax[2] * v[0] - ax[0] * v[2], ax[0] * v[1] - ax[1] * v[0]]; return [0, 1, 2].map((i) => v[i] * c + x[i] * s + ax[i] * d) as V3; };
    const cp = Math.cos(q.pitch), sp = Math.sin(q.pitch), cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), f = rot([sy * cp, sp, -cy * cp]), u = rot([-sy * sp, cp, cy * sp]), yaw = Math.atan2(f[0], -f[2]), pitch = Math.asin(clamp(f[1], -1, 1)), S = Math.sin(yaw), C = Math.cos(yaw), P = Math.sin(pitch), up = u[0] * -S * P + u[1] * Math.cos(pitch) + u[2] * C * P, side = u[0] * C + u[2] * S; return { ...q, yaw, pitch, roll: q.roll + Math.atan2(side, up) };
  }
  /** where somebody is when it is over: next to where they were, and what is left of the machine is in front of them */
  private lands(b: Place): { x: number; z: number; yaw: number } | null {
    const s = b.s!, P = this.G.P, l = b.g!.b.propMeshes.find((m) => s.props[m.prop].type === 'vendcase')?.cells, way = b.g!.b.way, R = s.tags.attractorRoom; let best: { x: number; z: number; yaw: number } | null = null, bd = 1e9; if (!l) return null; const o = { x: l.reduce((n, c) => n + (c % s.w) + 0.5, 0) * CELL / l.length, z: l.reduce((n, c) => n + Math.floor(c / s.w) + 0.5, 0) * CELL / l.length };
    for (let j = -22; j <= 22; j++) for (let i = -22; i <= 22; i++) { const x = P.x + i * 0.2, z = P.z + j * 0.2, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); if (X < 0 || Z < 0 || X >= s.w || Z >= s.h || s.room[Z * s.w + X] !== R || !free(b, x, z) || !reached(way, s.w, x, z)) continue; const d = Math.hypot(o.x - x, o.z - z), v = Math.hypot(i, j) * 0.2 + 3 * Math.max(0, 3.1 - d); if (v < bd) { bd = v; best = { x, z, yaw: Math.atan2(o.x - x, -(o.z - z)) }; } } return best;
  }

  /** which slot somebody looks at whose eye is there, in metres of the machine */
  private aim(e: V3, d: V3): number {
    if (d[2] <= 0.05) return NONE; const t = (TRAY.z + 0.07 - e[2]) / d[2], x = e[0] + d[0] * t, y = e[1] + d[1] * t; if (x < PANE.x0 || x > PANE.x1) return NONE; for (let i = 0; i < SLOTS; i++) { const q = slot(i); if (Math.abs(x - q.x) < 0.175 && y > q.y - 0.06 && y < q.y + 0.26) return i; } return NONE;
  }
  private say(k: Noise['k'], v = 1, y = 1.2): void { const m = this.m; if (!m || this.heard.length > 8) return; const [a, , c] = times(m.m, [0.1, y, -CASE.d + 0.1]); this.heard.push({ k, x: a, y: m.o.y + y, z: c, v }); }

  update(dt: number): void {
    const G = this.G, P = G.P, p = G.cur; if (p !== this.cur) {
      this.cur = p; this.inside = this.wait = 0; this.comes = null; const m = this.find(p); this.wreck = !m && p.s!.props.some((q) => q.type === 'vendcase' && q.p.on !== 0); if (!m || m.key !== this.m?.key) { this.since = -1; this.waited = 0; this.run = null; this.pick = NONE; this.dwell = 0; this.who = null; this.tilt = 0; this.dim = 1; if (m) { let s = this.sold.get(m.key); if (!s) this.sold.set(m.key, (s = new Set())); this.gone = s; } } this.m = m;
    }
    this.below(dt); const m = this.m; this.turning = 0; this.at = null; if (!m) return; const st = (this.stock = G.stock(p)), e = times(m.back, [P.camX, P.eye, P.camZ]), c = Math.cos(P.pitch), d = along(m.back, [Math.sin(P.yaw) * c, Math.sin(P.pitch), -Math.cos(P.yaw) * c]), far = Math.hypot(e[0], e[2] + CASE.d); this.at = times(m.m, [0, 1, -CASE.d / 2]);
    if (this.since < 0) { if (far < WAKES) this.waited += dt; if (far < WAKES && (st?.p.g || this.waited > 9) && (G.R.can(m.p.g!.b) || this.waited > 9)) { this.since = G.time + 0.35; this.say('on'); if (st?.p.g && st.p !== p && !this.empty.has(m.key)) { this.who = this.r.chance(lerp(0.65, 1, this.dial)) ? this.moveIn(m, st) : null; if (!this.who) this.empty.add(m.key); } } return; }
    const r = this.run, front = e[2] < -CASE.d && e[2] > -CASE.d - NEAR && Math.abs(e[0]) < 1.5, hit = front ? this.aim(e, d) : NONE; if (this.who && st) this.lives(this.who, dt, m, st);
    if (r) { this.falls(r, dt, m); return; }
    const q = hit >= 0 ? m.slots[hit] : null, there = !!q && !!st?.p.g && q.box >= 0 && !this.gone.has(hit) && (st.at[hit] ?? NONE) !== NONE, own = there && st!.at[hit] === SELF; if (there) this.met.look += dt; if (own) this.met.self += dt;
    if (there) { if (hit !== this.pick) { this.pick = hit; this.dwell = 0; } const was = this.dwell; this.dwell += dt; this.lost = 0; if (was < 0.45 && this.dwell >= 0.45) this.say('code', 1, 1.5); if (this.dwell > LONG + (own ? 1.6 : 0)) { this.say('taken', 1, 1.5); this.run = { i: hit, t: 0, f: fall(hit, q!.h, q!.d, this.r.range(0.7, 1.7)), to: G.sold(p, q!.of) }; } }
    else if ((this.lost += dt) > 0.45) { this.pick = NONE; this.dwell = 0; }
  }
  /** it is on its way */
  private falls(r: NonNullable<Vend['run']>, dt: number, m: Case): void {
    const G = this.G, P = G.P, t0 = r.t, f = r.f, past = (t: number): boolean => t0 < t && r.t >= t, y = slot(r.i).y; r.t += dt; if (r.t < f.tip) this.turning = 1; if (past(f.tip)) this.say(r.to ? 'tilts' : 'leans', 1, y); if (past(f.off) && !r.to) this.say('slips', 1, y); if (this.seen && r.t > f.off - 0.4 && r.t < f.down) this.met.fall += dt;
    if (r.to) {
      /* and so does the room they are in */ const a = f.at(0).a - f.at(Math.min(r.t, f.down)).a; this.tilt = clamp(a, 0, 1.25); this.dim = 1 - smooth(f.off + 0.1, f.off + 0.24, r.t); if (past(f.down)) { this.say('crash', 1, 1); this.gone.add(r.i); }
      if (r.t < f.down) return; this.tilt = 0; this.dim = 0; const b = r.to.p; if (r.t < f.down + BLACK || (!b.g && !b.failed && r.t < f.down + 9)) return; const to = b.g && b.s ? this.lands(b) : null; this.dim = 1; this.run = null; this.pick = NONE; this.dwell = 0; if (!to) return; P.pitch = -0.12; P.vx = P.vz = 0; r.to.go(to); this.fell = G.time; this.met.down++; return;
    }
    if (past(f.down)) { this.shook = G.time; this.say('down', 1, 0.35); this.gone.add(r.i); } if (r.t > f.down + 2.2) { this.run = null; this.pick = NONE; this.dwell = 0; } void m;
  }
}
