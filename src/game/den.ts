/**
 * LOUDSPEAKER, FROM INSIDE (gen/chamber.ts). What there is beyond the bars is the place in which such a box stands, eight times as large as whoever plays in it (world/band.ts). It is drawn by itself, from where somebody of that
 * size would be, and the room over it: see FrameOpts.out. For as long as any of it is in sight nobody is put anywhere else.
 *
 * After a while somebody comes and looks in. It is whoever plays, and they do what they have done in front of that box, from when they came near it until they turned away, as it looked to those in there. Whoever comes in here
 * without having done that sees somebody who does what everybody would do. With every step out there the lamps in here swing, and whoever stands in front of the bars stands in the light.
 *
 * The next time they are only somebody who walks past. Then there is somebody who has been listening for quite a while. Then there are a great many of them, because nobody has told them that there is nothing today. And the last time the box in which this room is stands in this room: then it is no memory any more, and whoever looks into the small one is looked at by the large one.
 */
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { BIOMES, CLEAR, MALL } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import type { Body, GpuSheet, Moves, Outside, Pose, Turn } from '../render/renderer.ts';
import { DEN, LEAD, LESS, OUT, SEATS, UP } from '../world/band.ts';
import { M } from '../world/mats.ts';
import type { PropInst, Sheet } from '../world/sheet.ts';
import { CELL, floorAt } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import { framed, lightIn } from './look.ts';
import { strike } from './sensor.ts';
import type { Walk, Way } from './walk.ts';
import { free, go, long, near, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

/** the middle of its back, on the floor, and which way it faces */
interface At { x: number; y: number; z: number; a: number; C: number; S: number }
/** one moment of somebody in front of it, or in it: when (s), where, as the box sees it (m: to its right, and below 0 in front of it), which way they look (rad, 0 is away from it) and how far up, where in the step they are, how far the legs go, and how large they are */
export type Shot = [number, number, number, number, number, number, number, number];
/** what they have done in front of which box */
interface Film { p: Place; at: At; l: Shot[]; /** it goes on for as long as this */ till: number }
interface Around { p: Place; at: At; vis: VisibleSet; fog: number[]; soak: number[]; gain: number; tint: number[]; reflY: number | null; /** what is not to be seen from in there: the box itself */ own: number[]; since: number }
/** somebody walks there, or does what has been recorded, or stands there for a while: where, how long already, how long at most, for how long they have been seen, and whether they look at whoever is in there */
type Act = { walk: Walk; k: number } | { film: Shot[]; t: number } | { stay: [number, number]; t: number; sec: number; seen: number; eyes: boolean };
/** one of those out there. wait: until they set out (s) */
interface One { acts: Act[]; wait: number; body: Body | null; light: number[]; quick: number }

const box = (x: number, y: number, z: number, a: number): At => ({ x, y, z, a, C: Math.cos(a), S: Math.sin(a) });
const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** for how long it is remembered what somebody did there, how much of that comes before they look in, and how long they look in at most, and stay afterwards (s) */
const BACK = 42, BEFORE = 11, LONG = 15, AFTER = 5, /** so close to the bars they are looking in (m) */ CLOSE = 1.35;

export class Den {
  dial = 0.5; /** they have seen somebody come, somebody right in front of it, somebody who goes past, somebody who has been there all the time, a row of people who wait, and are content, and themselves in two sizes at once (s) */ met = { far: 0, near: 0, past: 0, there: 0, wait: 0, nod: 0, live: 0 };
  /** what there is to be heard of them. v: how close that is, 0..1 */ heard: { k: 'step' | 'breath'; x: number; y: number; z: number; v: number }[] = [];
  /** some of what is outside is in sight */ open = false; /** how much of the light out there comes in, 0..1 */ lit = 0;
  /** what they have done in front of a box, the last time they have looked into one */ private film: Film | null = null; private ring: Shot[] = []; private seenAt = -1e9;
  private door: (At & { p: PropInst }) | null = null; private place = -1; private out: Around | null = null; private asked: Place | null = null; private tries = 0;
  /** who is out there, and where some more of them are going to stand. had: how often that has been so. due: when it begins (s in here) */ private all: One[] = []; private todo: [number, number][] = []; private had = 0; /** in which of its versions they have looked in already */ private done = new Set<number>(); private due = 9; private stay = 0; private look = 0; private gone = 0; /** there is nowhere out there from where they could come unseen */ private bare = false; private foot = 0; private air = 2; /** for how long they have stood where the one stands who waves, in front of all those people. And for how long those still nod */ private stage = 0; private bow = 0;
  /** what they have done in there while somebody looked in: where, in metres of that room, and when it was that somebody came */ memo: { l: Shot[]; at: number } | null = null; private mine: Shot[] = []; private filmed = -1;
  /** the lamps: how far they have swung, and how fast. And how hard the last step was, and when */ private swing = [0, 0, 0]; private sv = [0, 0, 0]; private shook = -9; private force = 0;
  private doors = new WeakMap<Sheet, { p: PropInst | null; lamps: number[]; loose: number[] }>(); private r: RNG;
  constructor(private G: Game, private seed = 1) { this.r = new RNG(seed); }

  /** they have looked into such a box, now or before: only then there is anything in it for them. first: they have done that just now, and have not been in here since */
  get first(): boolean { const f = this.film; return !!f && !this.done.has(0) && f.till < this.G.time && this.G.time - f.till > lerp(70, 25, this.dial); }
  get known(): boolean { return !!this.film; }
  /** they are in that room */
  get inside(): boolean { const s = this.G.cur?.s; return !!this.door && !!s && s.room[this.G.cell] === s.tags.attractorRoom; }
  /** which of its versions this is, as in gen/chamber.ts */
  get rev(): number { return Math.min(4, (this.G.cur.spec.attractor?.rev ?? 0) % 1000); }
  /** nobody plays in here */
  get quiet(): boolean { return this.inside && this.rev !== 2 && this.rev !== 4; }
  /** the machine that does it instead */
  get machine(): { x: number; y: number; z: number; d: number } | null { if (!this.door || this.rev !== 2) return null; const q = this.G.cur.s!.props.find((e) => e.type === 'denseat' && e.p.k === 'tape'); return q ? { x: q.x, y: q.y + 0.25, z: q.z, d: Math.hypot(this.G.P.x - q.x, this.G.P.z - q.z) } : null; }

  private find(s: Sheet): { p: PropInst | null; lamps: number[]; loose: number[] } {
    let l = this.doors.get(s); if (!l) this.doors.set(s, (l = { p: s.props.find((p) => p.type === 'denbars' && p.p.k === 'bars') ?? null, lamps: [], loose: [] })); return l;
  }
  /** from the box to where that is in its place, and back */
  private there(o: At, X: number, Z: number): [number, number] { return [o.x + X * o.C - Z * o.S, o.z + X * o.S + Z * o.C]; }
  private from(o: At, x: number, z: number): [number, number] { const dx = x - o.x, dz = z - o.z; return [dx * o.C + dz * o.S, -dx * o.S + dz * o.C]; }
  /** and where something in front of the box is for somebody in here */
  private here(X: number, y: number, Z: number): [number, number, number] { const d = this.door!, [x, z] = this.there(d, X / LESS, (Z + OUT) / LESS); return [x, d.y + (y - UP) / LESS, z]; }

  // ---------------------------------------------------------------- in front of it
  /** whatever they do in front of such a box is kept for a while. When it is empty all of a sudden it is kept for good */
  private record(): void {
    const G = this.G, P = G.P, B = G.band.box, m = G.band.at, t = G.time, f = this.film, stop = (): void => { this.ring = []; if (f && f.till > t) f.till = t; }; if (this.door) this.seenAt = G.band.left; if (!B || !m || m.d > 15 || this.door || P.head < 0) return stop();
    const o = box(m.x - OUT * B.S, B.y, m.z + OUT * B.C, B.a), [X, Z] = this.from(o, P.x, P.z), e = this.ring[this.ring.length - 1]; if (e && t - e[0] < 0.066) return; if (e && (t - e[0] > 0.5 || Math.abs(X - e[1]) + Math.abs(Z - e[2]) > 0.8)) stop();
    const q: Shot = [t, X, Z, wrapPi(P.yaw - o.a), P.pitch, P.gait, P.stride, P.size]; this.ring.push(q); while (this.ring[0][0] < t - BACK) this.ring.shift(); if (f && f.till > t && f.p === G.cur) { f.l.push(q); if (-Z - OUT < CLOSE && f.till < f.l[0][0] + 75) f.till = Math.max(f.till, t + AFTER); }
    if (G.band.left >= 0 && G.band.left !== this.seenAt) { this.seenAt = G.band.left; if (f && f.p !== this.asked) f.p.keep = false; this.film = { p: G.cur, at: o, l: [...this.ring], till: t + AFTER }; G.cur.keep = true; }
  }
  /** the part of it that is worth seeing, from 0 on. Nobody looks at anybody for that long */
  private cut(l: Shot[]): Shot[] {
    const near = l.map((q) => -q[2] - OUT < CLOSE && Math.abs(q[1]) < 0.9), a = near.indexOf(true), b = near.lastIndexOf(true); if (a < 0) return []; const t0 = l[a][0], t1 = l[b][0], gap = Math.max(0, t1 - t0 - LONG), o = l.filter((q) => q[0] > t0 - BEFORE && q[0] < t1 + AFTER && !(gap && q[0] > t0 + LONG * 0.6 && q[0] < t0 + LONG * 0.6 + gap)).map((q): Shot => [q[0] > t0 + LONG * 0.6 ? q[0] - Math.max(0, gap - 0.8) : q[0], ...(q.slice(1) as [number, number, number, number, number, number, number])]), s = o[0][0]; return o.map((q): Shot => [q[0] - s, ...(q.slice(1) as [number, number, number, number, number, number, number])]);
  }
  /** and what everybody would do there */
  private usual(): Shot[] {
    const r = this.r, k: [number, number, number, number, number][] = [[0, 0.02, 0.95, 0, -0.12], [1.5, 0.06, 0.62, 0.02, -0.36], [3, 0.05, 0.58, r.range(-0.42, -0.3), -0.43], [5.2, -0.03, 0.5, r.range(0.26, 0.4), -0.4], [7, 0, 0.4, 0.04, -0.52], [9.6, 0.01, 0.4, -0.08, -0.3], [11, 0, 0.9, 0, -0.1]], l: Shot[] = []; let gait = 0, was = k[0][2];
    for (let t = 0, i = 0; t <= k[k.length - 1][0]; t += 0.07) { while (i < k.length - 2 && t > k[i + 1][0]) i++; const a = k[i], b = k[i + 1], e = smooth(a[0], b[0], t), v = (j: number): number => lerp(a[j], b[j], e), f = v(2); gait += (was - f) * 5; l.push([t, v(1), -OUT - f, Math.PI + v(3), v(4), gait, clamp((Math.abs(was - f) / 0.07) * 0.45, 0, 0.3), 1]); was = f; } return l;
  }

  // ---------------------------------------------------------------- what there is outside
  private set(p: Place, at: At): void {
    const G = this.G, s = p.s!, V = new VisibleSet(), cells = new Set<number>(); for (const [X, f] of [[0, 0.12], [-0.5, 0.1], [0.5, 0.1]]) { V.compute360(s, ...this.there(at, X, -OUT - f), 60); for (let i = 0; i < V.n; i++) cells.add(V.list[i]); }
    const [x, z] = this.there(at, 0, -OUT - 0.9), c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL), R = s.rooms.find((q) => q.id === s.room[c]), B = BIOMES[R?.biome ?? p.spec.biome], m = moodOf(R), F = m?.fog ?? B.fog, l = [0.9, 1.9, 3].map((f) => { const [a, b] = this.there(at, 0, -OUT - f), q = Math.floor(b / CELL) * s.w + Math.floor(a / CELL); return s.open[q] ? lightIn(G, p, a, b) : [0, 0, 0]; }), sum = [0, 1, 2].map((k) => l.reduce((a, q) => a + q[k], 0)), top = Math.max(...sum, 1e-3);
    const ready = this.stay + this.gone < 0.3; if (ready) this.lit = 1; // it is there already when they come. Otherwise somebody has to switch the light on
    // it is as bright in here as it is out there, within reason, and the air there is as thick as it has to be if somebody is so small
    this.out = { p, at, vis: new VisibleSet().only(s, [...cells]), fog: [F[0], F[1], F[2], F[3] * 1.9], soak: [...(m?.water ?? B.water ?? CLEAR)], gain: clamp((m?.bright ?? B.bright) / G.bright, 0.6, 1.7), tint: sum.map((v) => (v / top) * clamp(top * 0.55, 0.3, 1)), reflY: s.gloss[c] & 1 ? floorAt(s, c, x, z) / 100 : null, since: ready ? G.time - 9 : G.time + 0.4,
      own: p.g!.b.propMeshes.flatMap((e, i) => { const q = s.props[e.prop]; return (q.type === 'loudbox' || q.type.startsWith('band')) && Math.hypot(q.x - at.x, q.z - at.z) < 0.05 ? [i] : []; }) };
  }
  private fetch(): void {
    const G = this.G, W = G.W, o = this.out; if (o) { if (o.p.g) { o.p.used = performance.now(); return; } this.out = null; this.rest(9); }
    if (this.rev === 4) { const q = G.cur.s!.props.find((e) => e.type === 'loudbox'); if (q) this.set(G.cur, box(q.x, q.y, q.z, (q.yaw * Math.PI) / 180)); return; }
    const f = this.film; if (f && f.p.g && f.p.s) { if (f.till < G.time) this.set(f.p, f.at); return; } let p = this.asked; if (this.tries > 4) return;
    if (!p || p.failed || W.get(p.id) !== p) { if (p) this.tries++; this.asked = p = W.request({ seed: hashInts(this.seed, G.cur.spec.seed, 53, this.tries), biome: MALL, exits: 2, weird: 0.4, first: ['loud'] }, 2); p.keep = p.visited = true; p.used = performance.now(); return; } // nobody will ever be in there
    if (!p.g || !p.s) return; const q = p.s.props.find((e) => e.type === 'loudbox'); if (q) this.set(p, box(q.x, q.y, q.z, (q.yaw * Math.PI) / 180)); else { this.tries++; p.keep = false; W.drop(p); this.asked = null; }
  }
  /** the way there from where nobody in here can see them, and which one of those */
  private ways(o: Around, x: number, z: number, max = 30): Way[] {
    const s = o.p.s!, f = spread(o.p, x, z, max), hid = (X: number, Z: number): boolean => [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].every(([a, b]) => { const c = Math.floor((Z + b) / CELL) * s.w + Math.floor((X + a) / CELL); return !s.open[c] || !o.vis.has(c); }), l: { k: number; x: number; z: number }[] = [], sq = CELL / 6;
    for (const k of [...f.list].sort((a, b) => f.far[a] - f.far[b])) { const X = ((k % f.w) + 0.5) * sq, Z = (((k / f.w) | 0) + 0.5) * sq; if (l.some((q) => Math.hypot(q.x - X, q.z - Z) < 5) || !hid(X, Z)) continue; l.push({ k, x: X, z: Z }); if (l.length > 3) break; }
    this.bare = !l.length; if (!l.length && f.list.length) { const k = f.list.reduce((a, b) => (f.far[b] > f.far[a] ? b : a)); l.push({ k, x: 0, z: 0 }); } return l.map((q) => route(o.p, f, q.k)).filter((w) => w.length > 1);
  }
  private one(acts: Act[], wait = 0): One { return { acts, wait, body: null, light: [0, 0, 0], quick: this.r.range(1.3, 2.6) }; }
  /** what they are going to do */
  private plan(o: Around): void {
    const back = (w: Way): Way => [...w].reverse(), r = this.r, spot = (X: number, f: number): [number, number] => this.there(o.at, X, -OUT - f); this.all = []; this.todo = [];
    if (this.rev === 1) { // nobody looks in. They go past, and back again
      const at = [2.3, 1.7, 3].map((f) => spot(0, f)).find(([x, z]) => free(o.p, x, z)) ?? spot(0, 1.2), l = this.ways(o, ...at); if (!l.length) return; const side = l.map((w) => this.from(o.at, ...w[Math.min(w.length - 1, 2)])[0]), a = side.indexOf(Math.min(...side)), b = side.indexOf(Math.max(...side)), one = [...back(l[a]), ...l[b === a ? (a + 1) % l.length : b].slice(1)];
      const w = this.had & 1 ? back(one) : one; this.all = [this.one([{ walk: start(w, first(w)), k: 0.86 }])]; return;
    }
    if (this.rev === 2) { // somebody has been standing there for a while, and listens
      const at = [0.4, 0.55, 0.75, 1].map((f): [number, number] => [0.2, f]).find(([X, f]) => free(o.p, ...spot(X, f))); const off = at && this.ways(o, ...spot(...at))[0]; if (at && off) this.all = [this.one([{ stay: [at[0], -OUT - at[1]], t: 0, sec: 1e9, seen: 0, eyes: false }, { walk: start(off, o.at.a + Math.PI), k: 0.8 }])]; return;
    }
    if (this.rev === 3) { // nobody has told them that there is nothing today. They come one after the other, and whoever has the longest way goes first
      for (const [X, f] of [[0, 0.62], [0.52, 0.66], [-0.52, 0.64], [1.04, 0.7], [-1.04, 0.72], [0.27, 1.16], [-0.27, 1.2]] as const) if (free(o.p, ...spot(X, f)) && this.todo.length < 7) this.todo.push([X, -OUT - f]);
      if (this.todo.length > 2) { const w = this.ways(o, ...spot(0, 1.2))[0]; if (w) { const [x] = this.from(o.at, ...w[Math.min(w.length - 1, 3)]); const row = (q: [number, number]): number => (-q[1] - OUT > 0.9 ? 1 : 0); this.todo.sort((a, b) => row(a) - row(b) || Math.abs(b[0] - x) - Math.abs(a[0] - x)); return; } } this.todo = [];
    }
    const f = this.film, ok = (l: Shot[]): boolean => l.length > 9 && l.every((q, i) => i % 5 > 0 || free(o.p, ...this.there(o.at, q[1], q[2]))), own = f && f.p === o.p ? this.cut(f.l) : [], l = own.length > 9 ? own : [0, 1, 2, 3].map(() => this.usual()).find(ok) ?? this.usual(), a = l[0], b = l[l.length - 1], to = this.ways(o, ...this.there(o.at, a[1], a[2]))[0], off = this.ways(o, ...this.there(o.at, b[1], b[2])); if (!to) return;
    const w = back(to), v = off[off.length > 1 && r.chance(0.5) ? 1 : 0] ?? to; this.all = [this.one([{ walk: start(w, first(w)), k: 0.92 }, { film: l, t: 0 }, { walk: start(v, b[3] + o.at.a, b[5]), k: 0.95 }])];
  }
  /** one more of those who wait for something */
  private next(o: Around): void {
    const at = this.todo.shift()!, i = this.all.length, l = this.ways(o, ...this.there(o.at, ...at)), w = l[i % Math.min(2, l.length)]; if (!w) return; const back = [...w].reverse(); this.all.push(this.one([{ walk: start(back, first(back)), k: this.r.range(0.72, 0.9) }, { stay: at, t: 0, sec: 21 + i * 1.6 + (this.todo.length ? 0 : 5), seen: 0, eyes: true }, { walk: start(w, first(w) + Math.PI), k: this.r.range(0.75, 0.9) }], 0.3 + i * 1.15 + this.r.next() * 0.5));
  }
  /** they are gone, and it takes a while until they are back, if at all */
  private rest(sec: number): void { this.all = []; this.todo = []; this.due = this.stay + sec * lerp(1.3, 0.75, this.dial) * this.r.range(0.8, 1.2); this.look = 0; this.stage = this.bow = 0; }

  /** what there is to be seen from there, for a picture. shifts: whatever else has been moved in that place */
  view(q: Pose, shifts: (g: GpuSheet) => Moves | undefined): Outside | null {
    const G = this.G, d = this.door, o = this.out; if (!d || this.place !== G.cur.id || !this.sky()) return null; const pane = [d.x - DEN.w / 2, d.x + DEN.w / 2, d.z - 0.12], k = o?.p.g && o.since < G.time ? strike((G.time - o.since) * 0.8) : 0; if (!o || !k) return { pane, l: [], fog: [0, 0, 0, 0], soak: [...CLEAR], gain: 1, reflY: null, reflK: 0 };
    const [x, z] = this.from(d, q.x, q.z), [X, Z] = this.there(o.at, x * LESS, z * LESS - OUT), y = o.at.y + UP + (q.y - d.y) * LESS, [px, pz] = this.there(o.at, 0, -OUT), n = [o.at.S, -o.at.C], move: Moves = new Map([...(shifts(o.p.g!) ?? []), ...o.own.map((i): [number, null] => [i, null])]);
    return { pane, l: [{ g: o.p.g!, lamp: G.lampsOf(o.p), gain: o.gain * k, pose: { ...q, x: X, y, z: Z, yaw: wrapPi(q.yaw - d.a + o.at.a) }, free: o.p.free, vis: o.vis, folk: this.folk(), move, cut: [n[0], 0, n[1], -(n[0] * px + n[1] * pz)] }], fog: o.fog, soak: o.soak, gain: o.gain * k, reflY: o.reflY, reflK: 0.8 };
  }
  private folk(): Body[] { return this.rev === 4 ? (this.inside ? [this.G.others.you()] : []) : this.all.flatMap((q) => (q.body ? [q.body] : [])); }
  /** is any of it in view? */
  private sky(): boolean { const s = this.G.cur.s!, V = this.G.vis; for (let i = 0; i < V.n; i++) if (s.cMat[V.list[i]] === M.nothing) return true; return false; }
  /** nobody is moved while anything in here is still moving, and could be seen */
  inTheWay(): boolean { return this.open || (this.inside && (this.all.length > 0 || this.G.time - this.shook < 1.5)); }
  /** the light that comes in, as a colour */
  get lamp(): number[] { const o = this.out; return o ? o.tint.map((v) => v * this.lit) : [0, 0, 0]; }

  /** every step out there is felt in here */
  moves(g: GpuSheet): Moves | undefined {
    if (g !== this.G.cur.g || this.place !== this.G.cur.id || !this.door) return; const s = g.b.sheet, l = this.find(s), e = this.G.time - this.shook, on = this.force * Math.exp(-e * 8); if (!l.lamps.length) g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type === 'denbars' && p.p.k === 'lamp') l.lamps.push(i); else if (p.type === 'denseat' && p.p.k !== 'podium') l.loose.push(i); });
    const m: Moves = new Map(); l.lamps.forEach((i, k) => { const a = this.swing[k % 3]; if (Math.abs(a) < 4e-4) return; const p = s.props[g.b.propMeshes[i].prop]; m.set(i, { pin: [p.x, p.y, p.z], axis: [0.9, 0, 0.2 * (k - 1)], hop: [0, 0, 0], a: [a], all: true }); });
    if (on > 0.02) for (const [k, i] of l.loose.entries()) { const y = 0.011 * on * Math.abs(Math.sin(e * (31 + (k % 5) * 3) + k)); if (y > 2e-4) m.set(i, { pin: [0, 0, 0], axis: [0, 1, 0], hop: [0, y, 0], a: [0], all: true } satisfies Turn); } return m.size ? m : undefined;
  }
  private step(X: number, Z: number): void {
    const f = Math.max(0, -Z - OUT), v = 1 / (1 + f * 0.55), [x, y, z] = this.here(clamp(X, -0.9, 0.9), 0.4, Math.max(Z, -OUT - 0.75)); if (this.heard.length < 12) this.heard.push({ k: 'step', x, y, z, v: this.rev === 3 ? v * 0.66 : v }); if (v < 0.12) return; this.shook = this.G.time; this.force = v; for (let k = 0; k < 3; k++) this.sv[k] += v * (0.055 + 0.02 * k) * (this.sv[k] >= 0 ? 1 : -1) * clamp(1.6 - Math.abs(this.sv[k]) * 2.2, 0, 1);
  }

  update(dt: number): void {
    const G = this.G, s = G.cur.s, was = this.door; this.record(); const p = s ? this.find(s).p : null; this.door = p ? (was?.p === p ? was : { ...box(p.x, p.y, p.z, (p.yaw * Math.PI) / 180), p }) : null;
    if (!this.door || !s) { this.open = false; if (this.place >= 0) { this.place = -1; this.rest(9); this.out = null; this.mine = []; } const a = this.asked; if (a && ![...G.W.places.values()].some((q) => q.spec.attractor?.id === 'den')) { a.keep = false; this.asked = null; } return; }
    if (this.place !== G.cur.id) { this.place = G.cur.id; this.out = null; this.stay = this.gone = 0; this.had = this.done.has(this.rev) ? 9 : 0; this.rest(this.rev === 3 ? 6 : 8.5); this.swing.fill(0); this.sv.fill(0); this.shook = -9; this.mine = []; } if (this.heard.length > 24) this.heard.length = 0;
    this.fetch(); this.open = this.sky(); const o = this.out, inside = this.inside, P = G.P, on = !!o && o.since + 0.8 < G.time, m = this.here(0, UP + (DEN.h / 2) * LESS, -OUT), shown = this.open && framed(G, m[0], m[1], m[2], 1.25), rev = this.rev; for (let k = 0; k < 3; k++) { const w = 9.81 / [1.55, 1.45, 1.7][k]; this.sv[k] -= (this.swing[k] * w + this.sv[k] * 0.45) * dt; this.swing[k] += this.sv[k] * dt; }
    if (inside) { this.stay += dt; this.gone = 0; } else this.gone += dt; if (shown && on) this.look += dt;
    if (rev === 4) { // it is them, and it is now
      const b = o && inside ? this.from(o.at, P.x, P.z) : null, e = Math.floor(P.gait / Math.PI); if (b && e !== this.foot) this.step(...b); this.foot = e; if (b && on && this.open && -b[1] - OUT < 2.6 && framed(G, ...this.here(b[0], P.eye - o!.at.y, b[1]), 0.95)) this.met.live += dt; this.cover(dt, on, b ? [b] : []); return;
    }
    if (o && !this.all.length && !this.todo.length && this.had < (rev === 1 ? 5 : 1) && (rev === 2 || (on && inside && this.stay > this.due && this.look > 1.6))) { this.plan(o); if (!this.all.length && !this.todo.length) { this.had++; this.rest(20); } else { G.wait(rev === 3 ? 50 : 25); if (this.bare && rev !== 2) o.since = G.time; } }
    if (o && this.todo.length) this.next(o);
    if (rev === 3 && o) { // they have come to hear something, and there is somebody at the front
      const M0 = SEATS[LEAD], [x, z] = this.from(this.door, P.x, P.z), d = Math.hypot(x - M0.x, z - M0.z), many = this.all.filter((q) => q.body && 'stay' in q.acts[0]).length; if (this.bow > 0) { this.bow -= dt; if (shown) this.met.nod += dt; } else if (many > 2 && inside) { if (shown) this.met.wait += dt; if (d < 0.75) this.stage += dt; else if (d > 1.1 && this.stage > 3) { this.bow = 3; this.stage = -1e9; for (const [i, q] of this.all.entries()) if ('stay' in q.acts[0]) q.acts[0].sec = q.acts[0].t + 3.2 + i * 0.9; } }
    }
    const l: [number, number][] = []; if (o) { this.air -= dt; for (const [i, q] of this.all.entries()) { const b = this.live(q, o, dt, shown, i); if (b) l.push(b); } this.keep(l); if (this.all.length && !this.todo.length && this.all.every((q) => !q.acts.length)) { this.had++; if (rev !== 1 || this.had > 1) this.done.add(rev); this.rest(rev === 1 ? 13 : 60); } else if (this.all.length && this.gone > 30 && !this.open && rev !== 2) this.rest(6); }
    this.cover(dt, on, l);
  }
  /** one of them, for as long as that takes. Where they are, as the box sees it */
  private live(q: One, o: Around, dt: number, shown: boolean, i: number): [number, number] | null {
    const G = this.G, P = G.P, a = q.acts[0]; if (!a) { q.body = null; return null; } if (q.wait > 0) { q.wait -= dt; return null; }
    const b = q.body ?? { x: 0, y: o.at.y, z: 0, yaw: 0, size: 1, phase: 0, step: 0, nod: 0, turn: 0, veil: 1, light: [], on: 1 }, new_ = !q.body, was = Math.floor(b.phase / Math.PI), turn = (to: number, k: number): number => (new_ ? to : wrapPi(b.yaw + wrapPi(to - b.yaw) * (1 - Math.exp(-dt * k)))); let end = false;
    if ('walk' in a) { const w = a.walk; end = !go(w, dt, a.k); Object.assign(b, { x: w.x, z: w.z, yaw: turn(w.yaw, 9), nod: damp(b.nod ?? 0, -0.06, 2, dt), turn: damp(b.turn ?? 0, 0, 3, dt), phase: w.phase, step: w.step }); if (long(w.way) - w.at < 0.25 && q.acts.length > 1) end = true; }
    else if ('film' in a) { a.t += dt; const l = a.film; let i = 0; while (i < l.length - 2 && l[i + 1][0] < a.t) i++; const c = l[i], d = l[i + 1], e = clamp((a.t - c[0]) / Math.max(1e-3, d[0] - c[0]), 0, 1), [x, z] = this.there(o.at, lerp(c[1], d[1], e), lerp(c[2], d[2], e)), k = 1 - Math.exp(-dt * (a.t < 1 ? 5 : 30)); end = a.t >= l[l.length - 1][0]; Object.assign(b, { x: b.x + (x - b.x) * k, z: b.z + (z - b.z) * k, yaw: turn(c[3] + wrapPi(d[3] - c[3]) * e + o.at.a, a.t < 1 ? 5 : 30), nod: damp(b.nod ?? 0, lerp(c[4], d[4], e), 12, dt), phase: Math.abs(d[5] - c[5]) < 3 ? lerp(c[5], d[5], e) : d[5], step: lerp(c[6], d[6], e), size: lerp(c[7], d[7], e) }); }
    else { // they stand there. Either they look at whoever is in there, or they hold an ear to it
      const [X, Z] = a.stay, [x, z] = this.there(o.at, X, Z), f = -Z - OUT, k = new_ ? 1 : 1 - Math.exp(-dt * 4), d = this.door!, [u, v] = this.from(d, P.camX, P.camZ), dx = u * LESS - X, dz = v * LESS - OUT - Z, dy = UP + (P.eye - d.y) * LESS - 1.6, on = a.eyes && this.inside && this.bow <= 0; if (this.stage <= 0 || a.t < a.sec - 6) a.t += dt; b.x += (x - b.x) * k; b.z += (z - b.z) * k; b.yaw = turn(o.at.a + Math.atan2(-0.6 * X, -f), 4); b.step = damp(b.step, 0, 5, dt);
      const to = on ? clamp(wrapPi(Math.atan2(dx, -dz) + o.at.a - b.yaw), -1.1, 1.1) : a.eyes ? 0.3 * Math.sin(G.time * 0.31 + i * 2) : 0.95, up = this.bow > 0 ? -0.42 - 0.34 * Math.max(0, Math.sin((3 - this.bow - i * 0.13) * 4.2)) : on ? clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.05, 0.5) : a.eyes ? -0.42 : -0.12 + 0.03 * Math.sin(G.time * 1.7), e = new_ ? 1 : 1 - Math.exp(-dt * (this.bow > 0 ? 9 : q.quick)); b.turn = (b.turn ?? 0) + (to - (b.turn ?? 0)) * e; b.nod = (b.nod ?? 0) + (up - (b.nod ?? 0)) * e;
      if (!a.eyes) { if (shown) { a.seen += v < 2.4 && Math.abs(u) < 3.4 ? dt * 2.2 : dt; this.met.there += dt; } if (a.seen > 7) { a.eyes = true; a.t = 0; a.sec = 3.4; } } end = a.t > a.sec;
    }
    const l = lightIn(G, o.p, b.x, b.z), k = new_ ? 1 : 1 - Math.exp(-dt * 4); q.light = q.light.map((v, i) => v + (l[i] - v) * k); b.light = q.light; b.y = o.at.y; q.body = b; const at = this.from(o.at, b.x, b.z), f = -at[1] - OUT; if (!new_ && Math.floor(b.phase / Math.PI) !== was && b.step > 0.05) this.step(...at);
    if (f < 1.5 && Math.abs(at[0]) < 0.8 && !('walk' in a) && this.air < 0) { this.air = this.r.range(4.2, 5.4); const [x, y, z] = this.here(at[0], 1.5, -OUT - 0.3); this.heard.push({ k: 'breath', x, y, z, v: 1 }); }
    if (shown && !('stay' in a)) { const c = this.here(at[0], 1.2, at[1]), dx = c[0] - P.camX, dz = c[2] - P.camZ; if (Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) < 0.8) { if (this.rev === 1) this.met.past += dt; else if (f < 1.6 && 'film' in a) this.met.near += dt; else this.met.far += dt; } }
    if (end) { q.acts.shift(); if (!q.acts.length) q.body = null; } return at;
  }
  /** and what they do in here while somebody looks in. It is kept as well, for whoever looks into the next box (game/band.ts) */
  private keep(l: [number, number][]): void {
    const G = this.G, P = G.P, d = this.door!, t = G.time, a = this.all[0]?.acts[0], on = this.rev === 0 && this.inside && P.head > 0, film = on && !!a && 'film' in a && l.length > 0; if (film && this.filmed < 0) this.filmed = t;
    if (!film && this.filmed >= 0) { const near = this.mine.filter((q) => q[0] > this.filmed - 5); if (near.length > 90) this.memo = { l: near.map((q): Shot => [q[0] - near[0][0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]]), at: Math.max(0, this.filmed - near[0][0]) }; this.filmed = -1; }
    if (!on) { this.mine = []; return; } const e = this.mine[this.mine.length - 1]; if (!e || t - e[0] > 0.066) { const [x, z] = this.from(d, P.x, P.z); if (e && Math.abs(x - e[1]) + Math.abs(z - e[2]) > 0.8) this.mine = []; this.mine.push([t, x, z, wrapPi(P.yaw - d.a), P.pitch, P.gait, P.stride, P.size]); while (this.mine[0][0] < t - BACK) this.mine.shift(); }
  }
  /** whoever stands in front of it stands in the light. l: where that is, as the box sees it */
  private cover(dt: number, on: boolean, l: [number, number][]): void {
    const k = clamp(l.reduce((a, b) => a + smooth(2.4, 0.35, -b[1] - OUT) * smooth(1.5, 0.35, Math.abs(b[0])), 0), 0, 1), o = this.out, want = on && o ? strike((this.G.time - o.since) * 0.8) * (1 - 0.8 * k) : 0; this.lit = on ? damp(this.lit, want, this.G.time - o!.since < 1.8 ? 60 : 6, dt) : 0;
  }
}
/** which way it begins */
const first = (w: Way): number => Math.atan2(w[1][0] - w[0][0], -(w[1][1] - w[0][1]));
