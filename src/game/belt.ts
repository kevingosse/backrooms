/**
 * THE LIFT THAT DOES NOT STOP (world/belt.ts, gen/stops.ts). There is one chain, and it goes through all places that have such a thing in them. Where the cabins are is therefore kept here and not in any of the places.
 *
 * Whoever stands in front of it sees nothing but cabins. Only from inside one does one see more than the one storey: the next one comes down from above while this one goes away below. What that is has not been known before it is needed,
 * and it has nothing to do with this one. Both are drawn then, and what divides them is the wall in between that goes past in front of their nose. Halfway between two floors they are in the next place, which looks no different.
 *
 * And whoever gets out has got out there. What is above that and below it is something else the next time.
 */
import { Iso, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { V3, smooth, wrapPi } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import type { Body, GpuSheet, Level, Moves, Pose, Turn } from '../render/renderer.ts';
import { GLOW, POWER, ROUND } from '../render/belt.ts';
import { BACK, BANDS, Belt as Shafts, DOOR, FRONT, PACE, SHAFT, SPACE, WIDE, above, alongBelt, around, below, fromBelt, inBelt, nearest, through } from '../world/belt.ts';
import { hollow } from '../world/deep.ts';
import { RAD, STEP } from '../world/flood.ts';
import { CELL } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Player } from './player.ts';
import { Riders } from './riders.ts';
import type { Place } from './world.ts';

/** nobody stands closer to it than this when there is nothing to step into (their middle, m behind the wall), and nobody in it stands closer to the way in when that is shut */
const OUT = -0.2, IN = 0.33;
/** As long as the two floors are not further apart than this one can step across, and one that comes up from below has to be a little lower, for it goes on doing so. And that is how fast somebody who is late is pushed to one of the sides (m/s) */
const REACH = 0.33, RISING = 0.3, SHOVE = 1.6;
/** of so many cabins one has something in it. And of what there is, this is how far around it nobody can stand. 0: there is no room for anybody else */
const LADEN = 4, LARGE: Record<string, number> = { chair: 0.17, plant: 0.16, suitcase: 0.18, floorlamp: 0.13 };

/** what is above or below, and where whoever is here would be in there */
export interface Next { p: Place; T: Iso }
interface Cab { /** which of the meshes */ i: number; /** in which shaft, every other one of them, and which of the two things that might be in it. -1: the cabin itself */ k: 1 | 2; n: number; j: number; x: number; y: number; z: number; type: string }
interface Cabs { l: Cab[]; /** see Built.belt, once as it is and once for the shader */ sky: Float32Array; four: Float32Array }
export interface Heard { k: 'in' | 'out' | 'past'; x: number; y: number; z: number; v: number }

export class Belt {
  dial = 0.5; heard: Heard[] = [];
  /** how high the floor of one of the cabins is, going up and going down (m). All others are SPACE away from it, or twice that, and so on: see nearest() */ up: number; down: number;
  /** which way they are going, if they are in one of them: 1 up, 2 down. Which one that is, and how many floors they have come past in it */ aboard: 0 | 1 | 2 = 0; cabin = 0; run = 0;
  /** what is above, and what is below, as soon as there is anything to be seen of it */ above: Next | null = null; below: Next | null = null;
  /** what the Director has had built */ ready: Place[] = [];
  /** what of this place is hidden by the next one, see FrameOpts.cut */ cut: number[] | undefined;
  /** how often they have got in, and out somewhere else. How many floors they have come past at a time at most, and altogether. For how long they have seen something in one of the cabins (s) */ met = { in: 0, out: 0, most: 0, floors: 0, load: 0 }; /** and who else does */ riders: Riders;
  private r: RNG; private known = new WeakMap<GpuSheet, Cabs | null>(); /** how far behind the wall they were just now */ private was = 0; /** where they have got in */ private from: Place | null = null; private salt: number;
  private sights = new WeakMap<GpuSheet, VisibleSet>(); private pairs = new WeakMap<GpuSheet, { o: GpuSheet; sky: Float32Array }>();
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.up = this.r.range(0, SPACE); this.down = this.r.range(0, SPACE); this.salt = this.r.int(1e6); this.riders = new Riders(G, new RNG(seed + 700), this); }

  private cabs(g: GpuSheet): Cabs | null {
    let o = this.known.get(g); if (o !== undefined) return o; const s = g.b.sheet, b = g.b.belt; o = null;
    if (s.belt && b) { const l: Cab[] = []; g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop], k = Number(p.p.cab ?? 0); if (k) l.push({ i, k: k as 1 | 2, n: Number(p.p.cn), j: Number(p.p.ci), x: p.x, y: p.y, z: p.z, type: p.type }); }); const four = new Float32Array(BANDS * 4); for (let i = 0; i < BANDS; i++) four.set(b.subarray(i * 3, i * 3 + 3), i * 4); o = { l, sky: b, four }; }
    this.known.set(g, o); return o;
  }
  /** what the renderer has to know, see Renderer.chain */ get chain(): [number, number, number, number] { return [this.up, this.down, POWER, ROUND]; }
  private phase(k: 1 | 2): number { return k === 1 ? this.up : this.down; }
  /** how high the floor of a cabin is */ at(k: 1 | 2, n: number): number { return this.phase(k) + n * SPACE; }
  /** what there is in a cabin: -1 nothing, or one of two things. It is the same one for as long as there is this chain */
  load(k: 1 | 2, n: number): number { if (this.riders.taken(k, n)) return -1; const h = hashInts(this.salt, k, n) >>> 0; return h % LADEN ? -1 : (h >>> 8) & 1; }
  private laden(k: 1 | 2, n: number): Cab | null { const j = this.load(k, n), g = this.G.cur.g, o = j < 0 || !g ? null : this.cabs(g); return o ? o.l.find((c) => c.k === k && c.j === j && c.n === (n & 1)) ?? null : null; }

  /** can they see into the shafts? Then nothing else may happen to them: nowhere else is there anything like it */
  get open(): boolean { const G = this.G, s = G.cur.s!; if (!s.belt) return false; for (let i = 0; i < G.vis.n; i++) if (hollow(s, G.vis.list[i])) return true; return false; }
  /** a floor does not shine while they are nowhere near it, for that of the next one does not either */
  get shine(): number { const B = this.G.cur.s!.belt; if (!this.aboard || !B) return 1; const y = this.at(this.aboard, this.cabin), h = y > 0 ? B.high / 2 : (this.below?.p.s?.belt?.high ?? B.high) / 2; return smooth(0.05, 0.6, h - Math.abs(y)); }

  /** before they move: it goes on, and takes them along */
  haul(dt: number): void {
    const P = this.G.P, d = PACE * dt, stands = this.aboard && Math.abs(P.y - this.at(this.aboard, this.cabin)) < 0.03; this.up += d; this.down -= d; P.cage = this.G.cur.s!.belt ? this : null; if (!stands || !P.cage) return; const e = this.aboard === 1 ? d : -d; P.y += e; P.eyeY += e;
  }
  /** the floor that is there for somebody at this height: that of a cabin, or the edge of this one */
  floor(x: number, z: number, y: number): number {
    const B = this.G.cur.s!.belt!, [u, v] = inBelt(B, x, z); if (v < 0.09) return 0; const f = this.phase(u > 0 ? 1 : 2); return f + SPACE * Math.floor((y + STEP + 0.001 - f) / SPACE);
  }
  /** where they can be, as they go: in front of it, in one of the cabins, or right between the two for as long as that is possible */
  keep(P: Player, h: number): void {
    const B = this.G.cur.s!.belt!; let [u, v] = inBelt(B, P.x, P.z); if (v < OUT || Math.abs(u) > 2 * SHAFT) { this.was = v; return; } if (Math.abs(this.was - v) > 0.3) this.was = v;
    const k = u > 0 ? 1 : 2, [n, y] = nearest(this.phase(k), P.y), rad = RAD * P.size, open = Math.abs(y) < REACH, go = (to: number): void => { const [x, z] = fromBelt(B, u, to), [nx, nz] = alongBelt(B, 0, Math.sign(to - v)), s = P.vx * nx + P.vz * nz; P.x = x; P.z = z; if (s < 0) { P.vx -= s * nx; P.vz -= s * nz; } v = to; };
    if (v < IN) {
      if (this.was <= OUT + 1e-6) { if (!open || y > RISING || this.full(k, n)) go(OUT); } else if (this.was >= IN - 1e-6) { if (!open) go(IN); }
      else if (!open) { /* there is no way up any more, on the side they are not on yet */ const out = y > P.y + STEP - 0.01 ? true : P.y < 0.01 - STEP ? false : v < 0.06; go(out ? Math.max(OUT, Math.min(v, this.was) - SHOVE * h) : Math.min(IN, Math.max(v, this.was) + SHOVE * h)); }
    }
    // the walls of the cabin
    if (v > FRONT - rad) { const e = k === 1 ? SHAFT : -SHAFT, box = (u0: number, v0: number, u1: number, v1: number): void => { const [a, b] = fromBelt(B, u0, v0), [c, d] = fromBelt(B, u1, v1); P.pushBox(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)); }; box(e + WIDE, FRONT, e + WIDE + 0.12, BACK); box(e - WIDE - 0.12, FRONT, e - WIDE, BACK); box(e - WIDE, BACK, e + WIDE, BACK + 0.2); [u, v] = inBelt(B, P.x, P.z); }
    this.was = v;
  }
  /** is there no room left in there? */
  private full(k: 1 | 2, n: number): boolean { if (this.riders.taken(k, n)) return true; const c = this.laden(k, n); return !!c && !LARGE[c.type]; }

  /** right after they have moved: are they in it? And in which place is that by now? */
  ride(): void {
    const G = this.G, P = G.P, B = G.cur.s!.belt, v = B ? inBelt(B, P.x, P.z) : null;
    if (!B || !v || v[1] < 0.17 || !hollow(G.cur.s!, G.cell)) { if (this.aboard) this.leave(); return; }
    const k = v[0] > 0 ? 1 : 2; if (!this.aboard) { this.aboard = k; this.cabin = nearest(this.phase(k), P.y)[0]; this.from = G.cur; this.run = 0; this.met.in++; this.say('in', 1); }
    const y = this.at(k, this.cabin); if (y + DOOR <= B.high - B.thick - 0.06) this.above = null; else if (!this.above) { this.above = this.put(1, B); this.riders.comes(this.above.p); } if (y >= 0.06 - B.thick) this.below = null; else if (!this.below) { this.below = this.put(-1, B); this.riders.comes(this.below.p); }
    const q = y > B.high / 2 ? this.above : this.below && y < -this.below.p.s!.belt!.high / 2 ? this.below : null; if (q) { G.see(); G.swap(q.p, q.T, 'belt', q === this.above ? 'up' : 'down'); }
  }
  private leave(): void { const G = this.G, a = this.from; if (a && this.aboard) this.riders.out(this.aboard, this.cabin, this.run); this.aboard = 0; this.above = this.below = null; this.from = null; this.say('out', 1); if (a && this.run) { this.met.out++; G.off(a, G.cur, this.run); } this.run = 0; }
  private say(k: Heard['k'], v: number): void { const P = this.G.P; if (this.heard.length < 6) this.heard.push({ k, x: P.x, y: P.y, z: P.z, v }); }
  /** what comes next: somewhere they have not been yet, if it is there in time. Otherwise where they have not been for longest, or once more the same */
  private put(way: 1 | -1, B: Shafts): Next {
    const G = this.G, W = G.W, not = (p: Place): boolean => p === G.cur || p === this.above?.p || p === this.below?.p || !p.g || !p.s?.belt, old = [...W.places.values()].filter((p) => !not(p) && p.visited).sort((a, b) => a.used - b.used);
    const p = this.ready.find((q) => !not(q) && !q.visited) ?? old[0] ?? G.cur, C = p.s!.belt!; return { p, T: way > 0 ? above(B, C, CELL) : below(B, C, CELL) };
  }
  /** and that is where they are now */
  next(a: Place, b: Place, T: Iso): void { const e = (T.ty ?? 0) / 100, last = { p: a, T: isoInv(T) }; this.up += e; this.down += e; this.run++; this.met.floors++; this.met.most = Math.max(this.met.most, this.run); if (e < 0) { this.below = last; this.above = null; } else { this.above = last; this.below = null; } b.used = performance.now(); }
  /** any other move, and they are not in it any more */
  moved(T: Iso, a: Place, b: Place): void { if (a === b) return; const A = a.s!.belt, B = b.s!.belt; if (A && B && !T.k && !T.tx && !T.tz && A.x === B.x && A.z === B.z) { this.riders.stays(a, b); return; } this.aboard = 0; this.above = this.below = null; this.riders.leave(); }
  /** who is there, in the shafts and in front of them */ shown(): Body[] { return this.G.cur.s!.belt ? this.riders.shown() : []; }
  inTheWay(): boolean { return this.riders.inTheWay(); }
  /** what falls on somebody who stands in one of the cabins, see Body.light: that is how bright it is on what looks up, and what is upright gets two thirds of it */
  lit(g: GpuSheet, y: number): number[] { const o = this.cabs(g); if (!o) return [0.2, 0.18, 0.15]; const a = around(o.sky, y, y + DOOR), t = through(o.sky, 0, y + 1.25, 0.4, [0, 0, -1], y, y + DOOR); return GLOW.map((c, i) => (a[i] + t[i] + c * (ROUND + POWER * 0.5)) / 0.65); }

  /** where all of it is at the moment, in any place that has it */
  moves(g: GpuSheet): Moves | undefined {
    const o = this.cabs(g); if (!o) return undefined; const B = g.b.sheet.belt!, cur = this.G.cur.g === g, m: Moves = new Map(), lit = new Map<number, Turn['cab']>();
    for (const c of o.l) {
      const [n, y] = nearest(this.phase(c.k), -0.25, c.n); if (c.j >= 0 && this.load(c.k, n) !== c.j) { m.set(c.i, null); continue; } const id = c.k * 2 + c.n; let cab = lit.get(id);
      if (!cab) { const mine = cur && this.aboard === c.k && this.cabin === n, q = mine ? this.above ?? this.below : null, h = q?.p.g ? this.cabs(q.p.g) : null, up = q ? -(q.T.ty ?? 0) / 100 : y > 0 ? B.high : -B.high; cab = this.light(g, o, y, c.k === 1 ? SHAFT : -SHAFT, up, h && q ? q.p.g! : g, h ?? o); lit.set(id, cab); }
      m.set(c.i, { pin: [c.x, c.y, c.z], axis: [0, 1, 0], hop: [0, y - c.y, 0], a: [0], all: true, whole: true, cab });
    }
    return m;
  }
  private light(g: GpuSheet, o: Cabs, y: number, side: number, up: number, h: GpuSheet, other: Cabs): NonNullable<Turn['cab']> {
    let q = this.pairs.get(g); if (!q || q.o !== h) { const sky = new Float32Array(BANDS * 8); sky.set(o.four, 0); sky.set(other.four, BANDS * 4); q = { o: h, sky }; this.pairs.set(g, q); }
    const a = around(o.sky, y, y + DOOR), b = around(other.sky, y - up, y - up + DOOR); return { at: [y, side, up], even: [0, 1, 2].map((i) => a[i] + b[i] + GLOW[i] * ROUND) as V3, lamp: POWER, sky: q.sky };
  }

  /** The next place, if there is something to be seen of it. The two are divided by a plane through their eyes and through where the one ends and the other one begins, so on the screen it is a line, and it is behind the wall that goes past in front of them */
  levels(q: Pose): Level[] {
    this.cut = undefined; const G = this.G, B = G.cur.s!.belt; if (!B || !this.aboard) return []; const [, v] = inBelt(B, q.x, q.z); if (v < 0.09) return [];
    const n = this.above ?? this.below, C = n?.p.s?.belt; if (!n || !C || !n.p.g) return []; const way = n === this.above ? 1 : -1, T = n.T, rise = -(T.ty ?? 0) / 100, g = n.p.g, s = g.b.sheet;
    const pose: Pose = { x: isoPX(T, q.x / CELL, q.z / CELL) * CELL, y: q.y - rise, z: isoPZ(T, q.x / CELL, q.z / CELL) * CELL, yaw: wrapPi(q.yaw + (T.k * Math.PI) / 2), pitch: q.pitch, roll: q.roll };
    let vis = this.sights.get(g); if (!vis) this.sights.set(g, (vis = new VisibleSet())); vis.compute(s, pose.x, pose.z, pose.y, pose.yaw, pose.pitch, G.tanV, G.aspect); const o = this.cabs(g), move: Moves = new Map(); if (o) for (const c of o.l) move.set(c.i, null);
    this.cut = way > 0 ? wedge(B, v, q.y, B.high - B.thick + 0.01, 1) : wedge(B, v, q.y, -B.thick - 0.01, -1);
    return [{ g, lamp: G.lampsOf(n.p), pose, free: isoMul(G.cur.free, isoInv(T)), vis, move, rise, folk: this.riders.folk(n.p), cut: way > 0 ? wedge(C, v, pose.y, -C.thick - 0.01, -1) : wedge(C, v, pose.y, C.high - C.thick + 0.01, 1) }];
  }

  update(dt: number): void {
    this.riders.dial = this.dial; this.riders.update(dt); const G = this.G, P = G.P, B = G.cur.s!.belt; if (!B) return; for (const k of [1, 2] as const) { const [n, y] = nearest(this.phase(k), 0.3); if (this.load(k, n) >= 0 && this.riders.sees(k, y + 0.45)) this.met.load += dt; } if (!this.aboard) return; const c = this.laden(this.aboard, this.cabin); if (c && LARGE[c.type]) P.round = [...P.round, [c.x, c.z, LARGE[c.type]]];
  }
}

/** Everything on the screen that is below a line behind the wall at height at (keep 1), or above it (-1), for an eye that is v behind the wall and y high. As the renderer wants it */
function wedge(B: Shafts, v: number, y: number, at: number, keep: 1 | -1): number[] {
  const dv = 0.08 - v, dy = at - y, [ax, az] = alongBelt(B, 0, 1), l = keep / Math.hypot(dv, dy), off = B.x * ax + B.z * az; // behind the wall is ax·x + az·z − off
  return [-dy * ax * l, dv * l, -dy * az * l, (dy * (v + off) - dv * y) * l];
}
