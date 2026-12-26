/** Ties the player, the pile of sheets and the renderer together. The swap lives here. */
import { DX, DZ, IDENT, Iso, isoFromCells, isoInv, isoMul, isoPX, isoPZ, rotVX, rotVZ } from '../core/iso.ts';
import { clamp, damp, smooth, wrapPi } from '../core/math.ts';
import { BIOMES, CLEAR, STUDIO, THIN } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import { SheetSpec } from '../gen/make.ts';
import { finishSheet } from '../build/build.ts';
import { M } from '../world/mats.ts';
import { Diff, FrameOpts, GpuSheet, Moves, NEAR, Pose, Renderer, compare, develop, meter } from '../render/renderer.ts';
import { film, fire } from '../world/film.ts';
import { reached } from '../world/flood.ts';
import { matches } from '../world/match.ts';
import { CELL, EYE, HingeInfo, PropInst, Sheet, WATER, addProp, floorAt, newSheet, surface } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import { Glass, front, glasses } from '../world/glass.ts';
import { type Twist, facing, middle, turned } from '../world/upside.ts';
import { BOARD, SMALLER } from '../gen/props_model.ts';
import { Beyond } from './beyond.ts';
import { Board } from './board.ts';
import { Breath } from './breath.ts';
import { Village } from './village.ts';
import { Tea } from './tea.ts';
import { Fans } from './fans.ts';
import { Band } from './band.ts';
import { Den } from './den.ts';
import { type Fate, type Stock, Vend } from './vend.ts';
import { BARS, VEND } from '../build/mb.ts';
import { Hourly } from './hourly.ts';
import { Deep } from './deep.ts';
import { Belt } from './belt.ts';
import { Upside } from './upside.ts';
import { DUSK, Plunge } from './plunge.ts';
import { Tiers } from './tiers.ts';
import { Poolside } from './poolside.ts';
import { Watch } from './watch.ts';
import { Double } from './double.ts';
import { Lift } from './lift.ts';
import { Coat } from './coat.ts';
import { Dance } from './dance.ts';
import { Wake } from './wake.ts';
import { Hut } from './hut.ts';
import { Rotor } from './rotor.ts';
import { Seats } from './seats.ts';
import { Left } from './left.ts';
import { Swing } from './swing.ts';
import { Rain } from './rain.ts';
import { Above } from './above.ts';
import { SENSED, Sensor, strike } from './sensor.ts';
import { Snow } from './snow.ts';
import { Kept } from './kept.ts';
import { Ride } from './ride.ts';
import { Cloud } from './cloud.ts';
import { Pressure } from './pressure.ts';
import { Soles } from './soles.ts';
import { Shade } from './shade.ts';
import { Laundry, Tub } from './laundry.ts';
import { Yard } from './yard.ts';
import { Others } from './others.ts';
import { Input, Player } from './player.ts';
import { Hole, Other, Peep, View } from './peep.ts';
import { Below } from './below.ts';
import { Playback } from './playback.ts';
import { Scribe } from './scribe.ts';
import { Size } from './size.ts';
import { clear, free } from './walk.ts';
import { Place, World } from './world.ts';

export interface SwapRecord { t: number; kind: string; from: number; to: number; T: Iso; cells: number; diff?: Diff; yaw: number; note: string; pose: Pose; after: Pose; /** the mirror they have walked into */ glass?: Glass }

export { PULLS } from './pulls.ts';
export interface Settings { fov: number; cam: number; grain: number; bright: number; scale: number }

/** a picture of a picture has softer edges than the thing itself, so both are drawn three times as large first */
function third(a: Float32Array, W: number): Float32Array { const H = a.length / 4 / W, w = W / 3, h = Math.floor(H / 3), o = new Float32Array(w * h * 4); for (let y = 0; y < h * 3; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) o[(((y / 3) | 0) * w + ((x / 3) | 0)) * 4 + k] += a[(y * W + x) * 4 + k] / 9; return o; }
export class Game {
  R!: Renderer; W: World; P = new Player(); cur!: Place; vis = new VisibleSet();
  time = 0; oldMix = 0; private fadeT = 0; private oldFade = 4.5;
  fog: [number, number, number, number] = [0.3, 0.25, 0.13, 0.009]; soak: number[] = [...CLEAR]; bright = 1; flick = 1; lamp = [1.05, 1, 0.9, 1.05, 1, 0.9]; /** was there a film on where the light that is still fading comes from? */ private before = 0; fade = 1;
  /** just a walk behind the title: nothing is built, nobody is moved */
  demo = false;
  swaps: SwapRecord[] = []; proof = false;
  others = new Others(this); size = new Size(this); scribe = new Scribe(this); playback = new Playback(this); double = new Double(this); across = new Beyond(this); watch = new Watch(this); lift = new Lift(this); peep = new Peep(this); below = new Below(this); coat = new Coat(this); shade = new Shade(this); laundry = new Laundry(this); yard = new Yard(this); wake = new Wake(this); soles = new Soles(this); hut = new Hut(this); rotor = new Rotor(this); seats = new Seats(this); swing = new Swing(this); left = new Left(this); rain = new Rain(this); pressure = new Pressure(this); cloud = new Cloud(this); above = new Above(this); snow = new Snow(this); sensor = new Sensor(this); kept = new Kept(this); ride = new Ride(this); dance = new Dance(this); board = new Board(this); breath = new Breath(this); village = new Village(this); tea = new Tea(this); fans = new Fans(this); hourly = new Hourly(this); band = new Band(this); den = new Den(this); vend = new Vend(this); /** supplied by the director: where the rooms are that are in the machine of that place, and which one is in which slot. And one of them is going to fall out of it. If that is this one here, then this is what becomes of it */ stock: (p: Place) => Stock | null = () => null; sold: (p: Place, id: string) => Fate | null = () => null; /** they are in one that has fallen, and another one comes down next to it: where that is */ dropped: (p: Place) => { x: number; z: number } | null = () => null; deep = new Deep(this); belt = new Belt(this); upside = new Upside(this); plunge = new Plunge(this); poolside = new Poolside(this); tiers = new Tiers(this); /** supplied by the director: which of the rooms they know is in the machine that is for rooms. done: whatever is done to it has been done */ tub: (rev: number, done: boolean) => Tub | null = () => null; /** supplied by the director: what is on the other side of a door that does not open. Undefined: that is being built. Null: nothing */ behindDoor: (h: Hole) => Other | null | undefined = () => null; /** supplied by the director: the rooms they know, how one looks at such a room from above, and one they have not seen */ known: () => { id: string; p: Place }[] = () => []; eye: (p: Place) => Pose | null = () => null; unseen: () => { id: string; p: Place } | null = () => null; /** supplied by the director: nothing changes for so many seconds */ wait: (sec: number) => void = () => {}; /** how often they have been put somewhere else */ moves = 0; /** what is written under the pictures of where they have been, see prints.ts, and which of the first twelve is the oldest and which the latest */ wall = { said: [] as string[], first: 0, last: 0 }; /** how late it is, in milliseconds since midnight. Tests set it */ late: () => number = () => { const d = new Date(); return ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds(); };
  /** pictures from both sides of the last swap that was not perfect, for the tests */
  evidence: { A: Uint8ClampedArray; Z: Uint8ClampedArray; rec: SwapRecord } | null = null; evidenceAt = 5e-3; /** both sides of the latest proven swap, for the seams view */ latest: { A: Uint8ClampedArray; Z: Uint8ClampedArray; rec: SwapRecord } | null = null;
  set: Settings = { fov: 58, cam: 0.1, grain: 0.02, bright: 1, scale: 1 };
  onSwap: (r: SwapRecord, from: Place, to: Place) => void = () => {};
  /** they have fallen out of a, past n storeys, and got hold of the floor of b */ sunk: (a: Place, b: Place, n: number) => void = () => {};
  /** they have stepped on the stairs in a, and off them in b */ climbed: (a: Place, b: Place, up: boolean) => void = () => {};
  /** they have got into a lift that does not stop in a, and out of it in b, n floors further */ off: (a: Place, b: Place, n: number) => void = () => {};
  /** hook for the director, runs after movement with a fresh visible set */
  think: (dt: number) => void = () => {};
  private hingeCache = new WeakMap<HingeInfo, { prog: Map<number, number>; out: number; in: number; closed: Set<number> }>();

  /** early: order the first sheets here, so the workers are busy while the shaders compile */
  constructor(canvas: HTMLCanvasElement, threads: number, early: (g: Game) => void = () => {}) { this.W = new World(threads); early(this); this.ready = this.W.alive.then(async () => { this.R = new Renderer(canvas); await this.R.init(); this.R.man = this.R.upload(finishSheet(somebody())); this.W.R = this.R; }); }
  /** nothing can be drawn before this */
  ready: Promise<void>;

  get tanV(): number { return Math.tan((this.set.fov / 2) * (Math.PI / 180)); }
  get aspect(): number { return this.R.w / Math.max(1, this.R.h); }
  get cell(): number { const s = this.cur.s!; return Math.floor(this.P.z / CELL) * s.w + Math.floor(this.P.x / CELL); }
  /** a new walk: nobody has been met yet */
  anew(seed: number): void { const d = this.size.dial; this.others = new Others(this, seed + 1); this.size = new Size(this); this.scribe = new Scribe(this, seed + 3); this.playback = new Playback(this); this.double = new Double(this); this.across = new Beyond(this, seed + 4); this.across.dial = d; this.watch = new Watch(this, seed + 5); this.lift = new Lift(this, seed + 6); this.peep = new Peep(this, seed + 7); this.below = new Below(this, seed + 8); this.coat = new Coat(this, seed + 9); this.shade = new Shade(this, seed + 10); this.laundry = new Laundry(this); this.yard = new Yard(this, seed + 11); this.wake = new Wake(this, seed + 12); this.soles = new Soles(this, seed + 13); this.hut = new Hut(this, seed + 14); this.rotor = new Rotor(this, seed + 15); this.rotor.dial = d; this.seats = new Seats(this); this.left = new Left(this, seed + 16); this.left.dial = d; this.rain = new Rain(this, seed + 18); this.rain.dial = d; this.pressure = new Pressure(this, seed + 19); this.pressure.dial = d; this.cloud = new Cloud(this); this.above = new Above(this, seed + 20); this.above.dial = d; this.snow = new Snow(this, seed + 21); this.snow.dial = d; this.sensor = new Sensor(this, seed + 22); this.sensor.dial = d; this.kept = new Kept(this, seed + 23); this.kept.dial = d; this.ride = new Ride(this, seed + 24); this.ride.dial = d; this.dance = new Dance(this, seed + 25); this.dance.dial = d; this.P.round = []; this.board = new Board(this, seed + 26); this.board.dial = d; this.breath = new Breath(this, seed + 27); this.breath.dial = d; this.village = new Village(this, seed + 28); this.village.dial = d; this.tea = new Tea(this, seed + 29); this.fans = new Fans(this, seed + 31); this.fans.dial = d; this.hourly = new Hourly(this); this.band = new Band(this, seed + 37); this.band.dial = d; this.den = new Den(this, seed + 38); this.den.dial = d; this.vend = new Vend(this, seed + 39); this.vend.dial = d; this.deep = new Deep(this, seed + 30); this.deep.dial = d; this.belt = new Belt(this, seed + 32); this.belt.dial = d; this.upside = new Upside(this, seed + 33); this.upside.dial = d; this.plunge = new Plunge(this, seed + 34); this.plunge.dial = d; this.poolside = new Poolside(this, seed + 35); this.tiers = new Tiers(this, seed + 36); this.poolside.dial = d; this.P.head = 1; this.P.cage = null; this.tea.dial = d; this.swing = new Swing(this, seed + 17); this.swing.dial = d; this.P.mill = null; this.coat.dial = this.shade.dial = this.yard.dial = this.wake.dial = this.soles.dial = this.hut.dial = d; this.lift.dial = this.peep.dial = d; this.P.bar = null; this.P.sway = 0; this.flip = false; this.turnedAt = -99; this.others.dial = this.size.dial = d; this.moves = 0; this.wall = { said: [], first: 0, last: 0 }; this.P.size = 1; this.P.dist = 0; }
  /**
   * They have walked into a mirror. Left is right now, and nothing in here knows it: places, light and proofs are what they were, and it is
   * only the finished picture that is turned over, and the hands and ears of whoever sees it. Until they walk into one again
   */
  flip = false; private turnedAt = -99;
  /** what a mirror shows: here, or another version of here */
  behind(): Place { return (this.cur.spec.attractor?.id === 'mirror' ? this.glass() : null) ?? this.cur; }
  private into(m: Glass, before: Pose): void {
    const a = this.cur, b = this.behind(); this.flip = !this.flip; this.turnedAt = this.time; this.double.crossed(); this.others.list = []; this.coat.who = null; this.wake.who = null; this.shade.guest = this.shade.gone = null;
    if (b !== a) { b.free = a.free; b.visited = true; b.used = performance.now(); this.cur = b; this.oldMix = 0; this.before = +(b.s!.tags.film ?? 0); this.lamp = this.lamps(this.before, this.before); }
    const rec: SwapRecord = { t: this.time, kind: 'glass', from: a.id, to: b.id, T: IDENT, cells: 0, yaw: this.P.yaw, note: this.flip ? 'in' : 'out', pose: before, after: this.pose(), glass: m };
    this.swaps.push(rec); if (this.swaps.length > 400) this.swaps.shift(); this.scribe.swapped(rec); this.onSwap(rec, a, b); this.W.expand(b); this.W.evict(b, 22);
  }
  /** They are in the middle of a corridor that is the same upside down, and from here on it is them who are upside down in it. Nothing else changes: a place has no idea which way up anybody is. See upside.ts */
  over(t: Twist): void {
    const P = this.P, a = this.cur, before = this.pose(), n = DX[t.d], m = DZ[t.d], back = (x: number, z: number): [number, number] => { const k = 2 * (x * n + z * m); return [x - k * n, z - k * m]; };
    const shot = (): Float32Array => { this.see(); return this.R.snap({ g: a.g!, pose: this.pose(), free: a.free, oldMix: this.oldMix, vis: this.vis, move: this.shifts(a.g!) }, this.tanV, this.aspect, { flick: this.flick, lamp: this.lamp, time: this.time, fog: this.fog, soak: this.soak, rain: this.rain.now(), cloud: this.cloud.data() }); }, A = this.proof ? shot() : null;
    P.eyeY = 2 * middle(t) - P.eyeY; [P.x, P.y, P.z] = turned(t, P.x, P.y, P.z); [P.vx, P.vz] = back(P.vx, P.vz); [P.cx, P.cz] = back(P.cx, P.cz); [P.goX, P.goZ] = back(P.goX, P.goZ); P.vy = -P.vy; P.yaw = wrapPi(facing(t, P.yaw)); P.pitch = -P.pitch; P.head = P.head < 0 ? 1 : -1;
    this.others.list = []; this.coat.who = null; this.wake.who = null; this.shade.guest = this.shade.gone = null; const rec: SwapRecord = { t: this.time, kind: 'upside', from: a.id, to: a.id, T: IDENT, cells: this.vis.n, yaw: P.yaw, note: P.head < 0 ? 'over' : 'back', pose: before, after: this.pose() };
    if (A) { const Z = shot(), H = Z.length / 4, B = new Float32Array(Z.length); for (let i = 0; i < H; i++) for (let k = 0; k < 4; k++) B[i * 4 + k] = Z[(H - 1 - i) * 4 + k]; this.prove(rec, A, B); } this.see();
    this.swaps.push(rec); if (this.swaps.length > 400) this.swaps.shift(); this.scribe.swapped(rec); this.onSwap(rec, a, a);
  }
  /** how different are these two pictures, which should be the same? */
  private prove(rec: SwapRecord, A: Float32Array, Z: Float32Array): void {
    const e = meter(A, this.bright * this.set.bright), a8 = develop(A, e), z8 = develop(Z, e); rec.diff = compare(a8, z8, 480); this.latest = { A: a8, Z: z8, rec }; const w = this.evidence?.rec.diff, worse = !w || rec.diff.blob > w.blob || (rec.diff.blob === w.blob && rec.diff.bad > w.bad); if ((rec.diff.blob || rec.diff.bad > this.evidenceAt || rec.diff.mean > 0.25) && worse) this.evidence = { A: a8, Z: z8, rec };
  }
  /** the picture is taken from here just now, and not from where they are */
  private from: Pose | null = null; /** and it is what they see themselves, through a door */ private lens = false;
  pose(): Pose { return this.from ?? this.vend.lean({ x: this.P.camX, y: this.plunge.eye(this.P.eye), z: this.P.camZ, yaw: this.P.yaw, pitch: this.P.pitch, roll: this.P.roll }); }

  enter(p: Place): void {
    const s = p.s!; this.cur = p; p.visited = true; p.used = performance.now(); const c = Math.floor(s.spawn.z / CELL) * s.w + Math.floor(s.spawn.x / CELL);
    this.P.place(s.spawn.x, s.spawn.z, s.spawn.yaw, floorAt(s, c, s.spawn.x, s.spawn.z) / 100, s.spawn.pitch); this.air(); this.R.firstExpo = true; this.oldMix = 0; this.before = +(s.tags.film ?? 0); this.lamp = this.lamps(this.before, this.before); if (!this.demo) this.W.expand(p); this.see();
  }
  /** they are in, but not everything can be drawn yet, see Renderer.settle. For as long as that is so it is missing everywhere, and nobody can tell one place from another by it. But once it could be drawn, something is missing here that would be there in the other one */ early = false; private ahead = new VisibleSet();
  /** can they go in there already? Only if nothing is missing in what they are going to see first */
  soon(p: Place): boolean { const s = p.s, g = p.g; if (!s || !g) return false; if (this.R.whole()) return true; const q = s.spawn, c = Math.floor(q.z / CELL) * s.w + Math.floor(q.x / CELL); this.ahead.compute(s, q.x, q.z, floorAt(s, c, q.x, q.z) / 100 + EYE, q.yaw, q.pitch ?? 0, this.tanV, this.aspect); return !this.R.odd(g, this.ahead).length; }
  see(): void { const q = this.pose(); if (this.vend.tilt || this.vend.shakes) { this.vis.compute360(this.cur.s!, q.x, q.z); return; } if (!this.plunge.see(q, this.vis)) this.vis.compute(this.cur.s!, q.x, q.z, q.y, q.yaw, q.pitch, this.tanV, this.aspect); }

  /** is the current view reproduced exactly by b under T? Mirrors and live screens show more than the view itself, so never while one is in sight */
  same(b: Place, T: Iso): boolean { return (!this.early || !this.R.whole()) && !!b.s && !!b.g && matches(this.vis, this.cur.s!, b.s, T) && (b.s.tags.tide === undefined || this.cur.s!.tags.tide === undefined || Math.abs(+b.s.tags.tide - +this.cur.s!.tags.tide - (T.ty ?? 0) / 100) < 0.01) && !this.showsElsewhere() && !this.others.inTheWay(b) && !this.double.inTheWay(b) && !this.lift.inTheWay(b) && !this.coat.inTheWay() && !this.shade.inTheWay() && !this.wake.inTheWay() && !this.hut.inTheWay() && !this.rotor.inTheWay(b) && !this.left.inTheWay() && !this.swing.inTheWay() && !this.rain.inTheWay() && !this.above.inTheWay() && !this.snow.inTheWay() && !this.sensor.inTheWay(b, T) && !this.kept.inTheWay() && !this.ride.inTheWay(b) && !this.dance.inTheWay() && !this.board.inTheWay() && !this.village.inTheWay() && !this.tea.inTheWay() && !this.fans.inTheWay() && !this.deep.inTheWay() && !this.belt.inTheWay() && !this.upside.inTheWay() && !this.plunge.inTheWay() && !this.poolside.inTheWay() && !this.den.inTheWay() && this.wayOut(b, T); }
  /** the same, for somebody who is shut in. There is a mirror in there, but all it shows is what is in there with them */
  boxed(b: Place, T: Iso): boolean { return (!this.early || !this.R.whole()) && !!b.s && !!b.g && matches(this.vis, this.cur.s!, b.s, T) && this.wayOut(b, T); }
  /** how often a swap was called off because of the next rule */
  shut = 0;
  /** nobody is ever put down where there is no way out, however well it matches: in the corner behind a wardrobe, say */
  wayOut(b: Place, T: Iso): boolean { const x = this.P.x / CELL, z = this.P.z / CELL, ok = reached(b.g!.b.way, b.s!.w, isoPX(T, x, z) * CELL, isoPZ(T, x, z) * CELL); if (!ok) this.shut++; return ok; }
  showsElsewhere(): boolean {
    const g = this.cur.g!, s = this.cur.s!; for (const i of g.mirrors) if (g.b.propMeshes[i].cells.some((c) => this.vis.has(c))) return true;
    for (const i of g.screens) { const m = g.b.propMeshes[i]; if ((s.props[m.prop].p.k === 1 || s.props[m.prop].p.live) && m.cells.some((c) => this.vis.has(c))) return true; } for (const i of g.arts) if (g.b.propMeshes[i].cells.some((c) => this.vis.has(c))) return true; if (this.across.on || this.watch.on || this.peep.blocks || this.laundry.seen || this.laundry.out || this.yard.seen || this.yard.busy || this.deep.open || this.belt.open || this.upside.on || this.upside.inside || this.plunge.on || this.tiers.busy || this.den.open || this.vend.seen) return true; const n = this.nestIn(); return !!n && (n.small || n.out);
  }
  /** does the room they see have itself standing in it, do they see that, and do they see out of it? */
  private nestIn(): { p: PropInst; small: boolean; out: boolean } | null {
    const g = this.cur.g!, s = this.cur.s!; if (g.nest < 0) return null; const m = g.b.propMeshes[g.nest]; let out = false; for (let i = 0; i < this.vis.n && !out; i++) out = s.cMat[this.vis.list[i]] === M.nothing; return { p: s.props[m.prop], small: m.cells.some((c) => this.vis.has(c)), out };
  }
  /** the point about which this room stands in itself, while they are in it */
  nested: [number, number, number] | null = null;
  private middle(s: Sheet, p: PropInst): [number, number, number] { const y0 = s.floorH[Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL)] / 100; return [p.x, (p.y + BOARD - y0 * SMALLER) / (1 - SMALLER), p.z]; }
  private nr = new VisibleSet(); private nv = new VisibleSet();
  private nest(): FrameOpts['nest'] {
    const n = this.nestIn(); if (!n || !(n.small || n.out)) return null; const { p, out, small } = n, s = this.cur.s!, k = SMALLER, at = this.middle(s, p), room = this.nr.only(s, this.nestCells(s)), q = this.pose(), folk = this.others.nested(p, at, k);
    const eye = { ...q, x: at[0] + (q.x - at[0]) * k, y: at[1] + (q.y - at[1]) * k, z: at[2] + (q.z - at[2]) * k }; let top = 0; for (const e of this.nestCells(s)) if (s.cMat[e] !== M.nothing) top = Math.max(top, s.ceilH[e] / 100);
    this.others.over(folk.tall, at, 1 / k, top); return { at, k, room, top: top - 0.03, small, folk: folk.small, tall: folk.tall, up: out ? { pose: eye, vis: this.nv.compute(s, eye.x, eye.z, eye.y, q.yaw, q.pitch, this.tanV, this.aspect) } : null };
  }
  private roomOf = new WeakMap<Sheet, number[]>();
  private nestCells(s: Sheet): number[] { let l = this.roomOf.get(s); if (!l) { l = []; for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === s.tags.attractorRoom && s.fMat[c] !== M.nothing) l.push(c); this.roomOf.set(s, l); } return l; }

  /** Move the player to b. From the camera's point of view nothing happens. */
  swap(b: Place, T: Iso, kind: string, note = ''): void {
    const a = this.cur, P = this.P, before = this.pose(), up = (T.ty ?? 0) / 100, com = { flick: this.flick, lamp: this.lamp, time: this.time, fog: this.fog, soak: this.soak, waterY: this.visWater(), reflY: this.reflY(), reflK: this.reflK * this.deep.shine * this.belt.shine, foil: this.foil(before), rain: this.rain.now(), cloud: this.cloud.data(), above: this.above.shown() }; let A: Float32Array | null = null;
    const snap = (g: GpuSheet, pose: Pose, free: Iso, art: FrameOpts['art'] = null): Float32Array => { const q = { dive: this.plunge.view(pose), g, pose, free, oldMix: this.oldMix, vis: this.vis, art, move: this.shifts(g), beam: this.shade.beam(), deep: [...this.deep.levels(pose, null, this.shifts(g)), ...this.belt.levels(pose)], cut: this.belt.cut, gain: this.deep.light, ends: this.deep.ends, folk: deep ? [...this.deep.shown(), ...this.belt.shown()] : undefined, only: deep }; return kind === 'paint' ? third(this.R.snap(q, this.tanV, this.aspect, com, 1440), 1440) : this.R.snap(q, this.tanV, this.aspect, com); };
    const belt = kind === 'belt', deep = kind === 'deep' || belt, seam = kind === 'seam' || deep, dark = kind === 'dark', dip = kind === 'plunge'; if (this.proof && !dark) { this.R.rings = this.wake.data(); this.R.sense = this.sensor.data(this.before === 5); A = snap(a.g!, before, a.free, kind === 'paint' ? this.easel() : null); }
    if (dark || dip) { /* one of them is as black as the other, or it is one and the same pool */ this.oldMix = 0; this.before = +(b.s!.tags.film ?? 0); this.lamp = this.lamps(this.before, this.before); } else if (!seam) { const on = +(a.s!.tags.film ?? 0), next = +(b.s!.tags.film ?? 0), k = (f: number): number[] => (f === 5 ? [0, 0, 0] : this.lamps(f, f)); this.R.captureLight(a.g!, b.g!, T, this.vis, this.oldMix, kind === 'round' ? 'drum' : kind === 'turn' ? 'shaft' : '', [this.before !== on ? k(this.before) : null, next !== on ? k(next) : null]); this.oldMix = 1; this.fadeT = 0; this.before = on; com.lamp = this.lamp = this.lamps(next, on); } // the copies share their light
    const left = deep ? this.shifts(a.g!) : undefined; b.free = isoMul(a.free, isoInv(T));
    const x = isoPX(T, P.x / CELL, P.z / CELL) * CELL, z = isoPZ(T, P.x / CELL, P.z / CELL) * CELL, vx = rotVX(T.k, P.vx, P.vz), vz = rotVZ(T.k, P.vx, P.vz), cx = rotVX(T.k, P.cx, P.cz), cz = rotVZ(T.k, P.cx, P.cz);
    P.x = x; P.z = z; P.y += up; P.eyeY += up; P.vx = vx; P.vz = vz; P.cx = cx; P.cz = cz; P.yaw = wrapPi(P.yaw + (T.k * Math.PI) / 2); if (com.waterY != null) com.waterY += up; if (com.reflY != null) com.reflY += up; if (com.foil != null) com.foil += up;
    this.cur = b; b.visited = true; b.used = performance.now(); if (deep) { if (belt) { this.belt.next(a, b, T); this.R.chain = this.belt.chain; } else this.deep.next(a, b, T, left); if (a !== b) com.lamp = this.lamp = this.lamps(+(b.s!.tags.film ?? 0), this.before); } if (!deep || a !== b) { /* otherwise it is still where it is, and it is only them who have fallen through it */ this.others.moved(kind, T, a, b); this.coat.moved(T, a, b); this.shade.moved(T, a, b); this.wake.moved(T, a, b); this.soles.moved(T, a, b); this.hut.moved(T, a, b); this.left.moved(T, a, b); this.swing.moved(T, a, b); this.rain.moved(T, a, b); this.pressure.moved(kind); this.above.moved(T, a, b); this.snow.moved(T, a, b); this.sensor.moved(T, a, b); this.kept.moved(T, a, b); this.ride.moved(T, a, b); this.dance.moved(T, a, b); this.board.moved(T, a, b); this.village.moved(T, a, b); this.tea.moved(T, a, b); this.fans.moved(T, a, b); this.band.moved(T, a, b); this.upside.moved(T, a, b); this.poolside.moved(T, a, b); if (!deep || belt) this.tiers.moved(T, a, b); if (!deep || belt) this.deep.moved(T, a, b); if (!belt) this.belt.moved(T, a, b); } this.R.sense = this.sensor.data(this.before === 5); com.rain = this.rain.now(); com.above = this.above.shown(); com.cloud = this.cloud.data(); this.R.rings = this.wake.data();
    const rec: SwapRecord = { t: this.time, kind, from: a.id, to: b.id, T, cells: this.vis.n, yaw: P.yaw, note, pose: before, after: this.pose() };
    this.see();
    if (A) this.prove(rec, A, snap(b.g!, this.pose(), b.free)); if (dip) this.inhale(); // the air up there is another one, and nobody sees it
    if (seam) { this.onSwap(rec, a, b); return; }
    this.swaps.push(rec); if (this.swaps.length > 400) this.swaps.shift(); if (kind !== 'drift' && kind !== 'stop') this.moves++; this.scribe.swapped(rec); this.watch.swapped(rec, a, b);
    if (kind !== 'round') this.W.expand(b); /* otherwise when they come out of it */ if (kind === 'hinge' || dark || dip || ((kind === 'well' || kind === 'turn' || kind === 'lift') && a !== b)) this.W.forget(b, a); this.W.evict(b, 22); this.onSwap(rec, a, b);
  }

  /** when the light has last gone on, all of it at once */
  private lit = -9;
  /** It was black, and when the light goes on again they are somewhere else. This is the one move for which nothing has to look the same: there was nothing to be seen. to: where they stand then (m), and which way they look */
  appear(b: Place, to: { x: number; z: number; yaw: number }, note: string): void {
    const P = this.P, s = b.s!, w = this.cur.s!.w, here = this.cell, c = Math.floor(to.z / CELL) * s.w + Math.floor(to.x / CELL), k = Math.round(wrapPi(to.yaw - P.yaw) / (Math.PI / 2)) & 3, T: Iso = { ...isoFromCells(k, here % w, (here / w) | 0, c % s.w, (c / s.w) | 0), ty: Math.round(floorAt(s, c, to.x, to.z) - P.y * 100) }, I = isoInv(T);
    const a = wrapPi(to.yaw - P.yaw - (k * Math.PI) / 2), cs = Math.cos(a), sn = Math.sin(a), vx = P.vx; P.x = isoPX(I, to.x / CELL, to.z / CELL) * CELL; P.z = isoPZ(I, to.x / CELL, to.z / CELL) * CELL; P.yaw = wrapPi(P.yaw + a); P.vx = vx * cs - P.vz * sn; P.vz = vx * sn + P.vz * cs; /* a step and a turn that nobody sees, and from there it is a move like any other */ this.swap(b, T, 'dark', note); this.air(); this.R.firstExpo = true; this.lit = this.time; this.sensor.heard.push({ k: 'on', x: P.x, y: P.y + 2.5, z: P.z, v: 1.4 }); this.see();
  }

  /** a place without an edge: whoever walks out of the block in the middle is put back into it, on the other side. That is not a trick to be noticed, it is how such a place is made */
  private seam(): void {
    const t = this.cur.s!.tile; if (!t) return; const x = this.P.x / CELL - t.x, z = this.P.z / CELL - t.z, e = 0.4, tx = x < -e ? t.w : x > t.w + e ? -t.w : 0, tz = z < -e ? t.h : z > t.h + e ? -t.h : 0;
    if (tx || tz) { this.see(); this.swap(this.cur, { k: 0, tx, tz }, 'seam'); }
  }

  private hinge(h: HingeInfo) {
    let q = this.hingeCache.get(h);
    if (!q) { const prog = new Map(h.cells.map((c, i) => [c, h.prog[i]])), v = [...new Set(h.closed.map((c) => prog.get(c)!))].sort((a, b) => a - b); q = { prog, closed: new Set(h.closed), out: v[Math.min(v.length - 1, Math.floor(v.length * 0.6))], in: v[Math.max(0, Math.ceil(v.length * 0.4) - 1)] }; this.hingeCache.set(h, q); }
    return q;
  }
  /** corridors between sheets: hand the player over while they are in the blind middle */
  private hinges(): void {
    if (this.upside.on) return; const c = this.cell;
    for (const h of this.cur.s!.hinges) {
      const q = this.hinge(h); if (!q.closed.has(c)) continue; const p = q.prog.get(c)!;
      if (h.innerOpen ? p < q.out : p > q.in) continue;
      const l = this.W.link(this.cur, h); if (l && this.same(l.b, l.T)) { this.swap(l.b, l.T, 'hinge'); return; }
    }
  }

  step(dt: number, i: Input): void {
    dt = Math.min(dt, 0.05); this.time += dt; this.W.tick();
    if (!this.demo) i = this.peep.take(i); const was = this.pose(); if (!this.demo) { this.ride.run(dt); this.belt.haul(dt); } this.R.chain = this.belt.chain; if (this.upside.on) this.upside.walk(i, dt); else this.P.update(this.cur.g!.b, i, dt, this.cur.s!.wet[this.cell] ? WATER / 100 : null); if (this.P.through && !this.demo) this.into(this.P.through, was); const s = this.cur.s!;
    if (this.oldMix > 0) { this.fadeT += dt; const t = clamp(this.fadeT / this.oldFade, 0, 1); this.oldMix = 1 - t * t * (3 - 2 * t); if (this.oldMix < 0.002) this.oldMix = 0; }
    // fluorescent ballast on its last legs
    const t = this.time, b = Math.sin(t * 1.7) + Math.sin(t * 2.9 + 1) + Math.sin(t * 0.61 + 2); this.flick = b > 1.05 ? (Math.sin(t * 61) > 0.1 ? 1 : 0.12) * (0.7 + 0.3 * Math.sin(t * 143)) : 1;
    this.lamp = this.lamps(+(s.tags.film ?? 0), this.before);
    const e = this.trail[this.trail.length - 1]; if (!e || t - e[0] > 0.1) { this.trail.push([t, this.P.x, this.P.z, this.cur.id]); if (this.trail.length > 80) this.trail.shift(); }
    this.deep.fall(); this.belt.ride(); this.upside.turn(); if (!this.demo) this.plunge.go(dt); this.seam(); this.see(); if (!this.demo) { this.hinges(); this.think(dt); this.others.update(dt); this.size.update(dt, i); this.scribe.update(dt, this.reads()); this.playback.update(dt); this.double.update(dt); this.lift.update(dt); this.across.update(dt); this.watch.update(dt); this.peep.update(dt); this.below.update(dt); this.coat.update(dt); this.shade.update(dt); this.laundry.update(dt); this.yard.update(dt); this.wake.update(dt); this.soles.update(dt); this.hut.update(dt); this.rotor.update(dt); this.seats.update(dt); this.swing.update(dt); this.left.update(dt); this.rain.update(dt); this.pressure.update(dt); this.cloud.update(dt); this.above.update(dt); this.snow.update(dt); this.sensor.update(dt); this.kept.update(dt); this.ride.update(dt); this.dance.update(dt); this.board.update(dt); this.breath.update(dt); this.village.update(dt); this.tea.update(dt); this.fans.update(dt); this.hourly.update(dt); this.band.update(dt); this.den.update(dt); this.vend.update(dt); this.deep.update(dt); this.belt.update(dt); this.upside.update(dt); this.poolside.update(dt); this.tiers.update(dt); } else { this.rain.fall(dt); this.sensor.update(dt); }
    this.air(dt); { const s = this.cur.s!, g = this.cur.g!; this.nested = g.nest >= 0 && s.room[this.cell] === s.tags.attractorRoom ? this.middle(s, s.props[g.b.propMeshes[g.nest].prop]) : null; }
  }
  /** what light that is not steady is like at the moment: with a film (1), with a fire (2), with a light behind a door (3), in front of a lift that is open (4), below lamps that see who is there (5, see sensor.ts), behind bars (7, see den.ts), out of a machine (8, see vend.ts), or with a bad tube. In this place, and in the last one */
  lamps(now: number, old: number): number[] { const like = (k: number): number[] => (k === 1 ? film(this.time) : k === 2 ? fire(this.time) : k === 3 ? [1.12, 0.86, 0.56].map((v) => v * this.across.lit) : k === 4 ? [1.1, 1, 0.83].map((v) => v * this.lift.open) : k === 5 ? SENSED : k === 6 ? [1.24, 0.93, 0.5].map((v) => v * this.village.lit) : k === BARS ? this.den.lamp : k === VEND ? this.vend.lamp : [1.05, 1, 0.9].map((v) => v * this.flick)); return [...like(now), ...(old === 5 && now !== 5 ? [0, 0, 0] : like(old))]; }
  /** the same for another place that is in view */ lampsOf(p: Place): number[] { return this.lamps(+(p.s!.tags.film ?? 0), this.before); }
  /** out of a small room one can look into a large one. Then it is the haze out there that counts: in here there is not enough air for any */
  private view: { key: string; F: number[] | null; t: number } = { key: '', F: null, t: 0 };
  private beyond(): number[] | null {
    const S = this.cur.s!, id = S.room[this.cell], key = this.cur.id + ':' + id; if (this.view.key !== key) this.view = { key, F: null, t: 0 }; const o = this.view; if (this.time < o.t) return o.F; o.t = this.time + 0.3;
    const n = new Map<number, number>(); for (let i = 0; i < this.vis.n; i++) { const r = S.room[this.vis.list[i]]; if (r !== id) n.set(r, (n.get(r) ?? 0) + 1); } let most = 30;
    for (const [r, k] of n) { if (k <= most) continue; const R = S.rooms.find((q) => q.id === r); if (!R?.hall) continue; const f = moodOf(R)?.fog ?? BIOMES[R.biome].fog; most = k; o.F = [f[0], f[1], f[2], f[3] * THIN]; } return o.F;
  }
  /** haze, brightness and water belong to the area. They change slowly, for nothing that is in view may jump. Without dt: at once */
  air(dt = Infinity, look = dt < Infinity): void {
    const S = this.cur.s!, here = this.room(), B = BIOMES[here?.biome ?? this.cur.spec.biome], mood = moodOf(here), thin = here && (here.hall || here.id === S.tags.tier) ? THIN : 1, own = !!S.tags.fog && S.room[this.cell] === S.tags.loopRoom, to = (a: number, b: number, k: number): number => (dt === Infinity ? b : damp(a, b, k, dt)), w = S.plunge ? CLEAR : mood?.water ?? B.water ?? CLEAR, out = look && !here?.hall && !own && here?.mood !== 'den' ? this.beyond() : null, F = out ?? mood?.fog ?? B.fog;
    for (let k = 0; k < 4; k++) this.fog[k] = to(this.fog[k], !own ? F[k] * (k === 3 ? thin : 1) : k === 3 ? (S.tags.fog as number) : ((S.tags['haze' + k] as number | undefined) ?? F[k]), out ? 1.1 : 0.45);
    this.bright = to(this.bright, this.plunge.on ? DUSK : mood?.bright ?? B.bright, 0.4); for (let k = 0; k < 7; k++) this.soak[k] = to(this.soak[k], w[k], 0.45);
  }
  /** from one moment to the next, while they see nothing */
  inhale(): void { const b = this.bright; this.view.t = 0; this.air(Infinity, true); this.bright = b; }
  /** what it opens on is what counts for whoever is in the round door, and what it is in for whoever is in the pool */
  room(): Sheet['rooms'][number] | undefined { const s = this.cur.s!, c = s.room[this.cell], id = s.rotor && c === s.rotor.room ? s.rotor.front : s.plunge && c === s.plunge.room ? s.plunge.hall : c; return s.rooms.find((q) => q.id === id); }
  /** a piece of a home that stands in a hall is not a home */
  roomBiome(): number { const R = this.room(); return R?.mood === 'stage' ? STUDIO : R?.biome ?? this.cur.spec.biome; }

  /** mirror-like floors: reflect about the nearest visible glossy one. Between two on different levels, neither (reflK) */
  private reflY(): number | null {
    const s = this.cur.s!; let y: number | null = null, d1 = 1e9; const px = this.P.x / CELL, pz = this.P.z / CELL, by = this.levels; by.clear();
    for (let i = 0; i < this.vis.n; i++) { const c = this.vis.list[i]; if (!(s.gloss[c] & 1)) continue; const x = c % s.w, z = (c / s.w) | 0, d = Math.hypot(Math.max(x - px, 0, px - x - 1), Math.max(z - pz, 0, pz - z - 1)), f = surface(s, c); if (d < (by.get(f) ?? 1e9)) by.set(f, d); if (d < d1) { d1 = d; y = f / 100; } }
    let d2 = 1e9; for (const [f, d] of by) if (f / 100 !== y && Math.abs(f / 100 - y!) > 0.35 && d < d2) d2 = d; this.reflK = clamp((d2 - d1) * 0.8, 0, 1); return y;
  }
  private levels = new Map<number, number>(); private reflK = 1;
  /** how high the mirror hangs that they look up into from there (m), or null: there is none, or it is above the picture */
  private foil(q: Pose): number | null {
    const s = this.cur.s!, H = s.sun?.y; if (H === undefined) return null; const top = q.pitch + Math.atan(this.tanV) + 0.03, k = top > 1.55 ? 1e9 : Math.tan(top);
    for (let i = 0; i < this.vis.n; i++) { const c = this.vis.list[i]; if (!(s.gloss[c] & 2)) continue; const x = (c % s.w) + 0.5, z = ((c / s.w) | 0) + 0.5; if (H - q.y < k * ((Math.hypot(x - q.x / CELL, z - q.z / CELL) + 0.72) * CELL)) return H; } return null;
  }

  private visWater(): number | null { const s = this.cur.s!; for (let i = 0; i < this.vis.n; i++) if (s.wet[this.vis.list[i]]) return WATER / 100; return null; }

  /** supplied by the director's side of things: which sheet a mirror or a television looks into */
  glass: () => Place | null = () => null; feed: (from: Place) => { p: Place; pose: Pose } | null = () => null;
  /**
   * A picture that is right from one place. It is painted on whatever stands about between them and a wall, and it shows what is there in
   * another version of this very place, seen from there. On the last step it goes along with their eyes: then it cannot be told from what it
   * shows. And then it is that. How close they are: 1 is there
   */
  private av = new VisibleSet(); private ah = new VisibleSet();
  private spot(): { k: number; c: Pose; q: Place } | null {
    const t = this.cur.s!.tags, q = t.art ? this.glass() : null; if (!q?.g || !q.s) return null; const e = this.pose(), X = t.artX as number, Y = t.artY as number, Z = t.artZ as number, k = 1 - smooth(0.16, 0.52, Math.hypot(e.x - X, e.z - Z));
    return { k, q, c: { x: X + (e.x - X) * k, y: Y + (e.y - Y) * k, z: Z + (e.z - Z) * k, yaw: t.artA as number, pitch: t.artP as number, roll: 0 } };
  }
  private easel(): FrameOpts['art'] {
    const g = this.cur.g!; if (!g.arts.length || !g.arts.some((i) => g.b.propMeshes[i].cells.some((c) => this.vis.has(c)))) return null; const o = this.spot(); if (!o) return null; const { c, q, k } = o, tan: [number, number] = [0.9, 0.58], asp = tan[1] / tan[0];
    this.av.compute(q.s!, c.x, c.z, c.y, c.yaw, c.pitch, tan[0], asp); this.ah.compute(this.cur.s!, c.x, c.z, c.y, c.yaw, c.pitch, tan[0], asp);
    return { g: q.g!, pose: c, tan, vis: this.av, here: this.ah, lamp: this.lamps(+(q.s!.tags.film ?? 0), 0), k, key: [this.cur.id, q.id, c.x, c.y, c.z].join() };
  }
  /** they stand where the picture is right: the place it shows. Everything that is not painted has to be the same there */
  right(): Place | null {
    const o = this.spot(); if (!o || o.k < 1 || Math.abs(wrapPi(this.P.yaw - o.c.yaw)) > 0.6 || this.P.pitch < -0.75) return null; const b = o.q, A = this.cur.s!, B = b.s!; if (this.others.inTheWay(b) || this.double.inTheWay(b) || this.coat.inTheWay()) return null;
    for (let i = 0; i < this.vis.n; i++) { const c = this.vis.list[i]; if (!A.ident[c] && !B.ident[c] && A.desc[0][c] !== B.desc[0][c]) { this.crooked++; return null; } } return b;
  }
  /** how often that was not so. For the tests */ crooked = 0;
  private mv = new VisibleSet(); private sv = new VisibleSet();
  /** what is not where it was built. Glass: in the mirror */
  private shifts(g: GpuSheet, glass = false): Moves | undefined { const l = [this.lift.moves(g), this.below.moves(g, glass) ?? this.laundry.moves(g) ?? this.yard.moves(g), this.seats.moves(g), this.swing.moves(g), this.left.moves(g), this.rain.moves(g), this.pressure.moves(g), this.snow.moves(g), this.kept.moves(g), this.ride.moves(g), this.dance.moves(g, glass), this.board.moves(g), this.village.moves(g), this.tea.moves(g), this.fans.moves(g), this.hourly.moves(g), this.band.moves(g), this.den.moves(g), this.vend.moves(g), this.deep.moves(g), this.belt.moves(g)].filter((m) => m) as Moves[]; return l.length > 1 ? new Map(l.flatMap((m) => [...m])) : l[0]; }
  private mirror(): FrameOpts['mirror'] {
    const g = this.cur.g!, s = this.cur.s!; for (const i of g.mirrors) {
      const m = g.b.propMeshes[i]; if (!m.cells.some((c) => this.vis.has(c))) continue; const p = s.props[m.prop], a = (p.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), d = -(nx * (p.x + nx * 0.012) + nz * (p.z + nz * 0.012)); if (nx * this.P.camX + nz * this.P.camZ + d < 0.01) continue;
      const q = this.behind(); if (!q.g || !q.s) continue; this.mv.compute360(q.s, p.x + nx * 0.3, p.z + nz * 0.3, 40, 720); const deep = nx * this.P.camX + nz * this.P.camZ + d, low = !!p.p.floor, w = (p.p.w as number) * 0.42;
      if (low) { for (const u of [-w, w]) this.mv.compute360(q.s, p.x + nx * 0.3 - nz * u, p.z + nz * 0.3 + nx * u, 40, 540, true); if (deep < 1.5) this.mv.compute360(q.s, this.P.camX, this.P.camZ, 40, 720, true); } // from close by one sees round corners that cannot be seen from its middle
      return { g: q.g, pose: this.pose(), plane: [nx, 0, nz, d], free: this.cur.free, vis: this.mv, lamp: this.lamps(+(q.s.tags.film ?? 0), 0), folk: q === this.cur && this.below.owns(p) ? this.below.shown() : (q === this.cur ? this.dance.guests() : null) ?? [...this.double.shown(q), ...(q === this.cur ? [...this.lift.shown(), ...this.coat.shown()] : [])], move: q === this.cur ? this.shifts(q.g, true) : undefined, turn: p.p.turn ? 2 * p.y : undefined, fine: (low || !!p.p.near) && deep < 3.4, clear: low ? 1 - clamp((deep - 0.06) / 1.7, 0, 1) : 0 };
    } return null;
  }
  private screen(): FrameOpts['screen'] {
    const g = this.cur.g!, s = this.cur.s!; for (const i of g.screens) { const m = g.b.propMeshes[i], o = s.props[m.prop]; if ((o.p.k !== 1 && !o.p.live) || !m.cells.some((c) => this.vis.has(c))) continue; if (o.p.live) return this.live(o); if (o.type === 'crtplay' || o.type === 'photolive') return this.playback.view(o); if (o.p.cz !== undefined) return this.playback.watch(o); const f = this.feed(this.cur); if (!f || !f.p.g || !f.p.s) return null; this.sv.compute(f.p.s, f.pose.x, f.pose.z, f.pose.y, f.pose.yaw, f.pose.pitch, 0.62, 4 / 3); const free = f.p === this.cur ? this.cur.free : IDENT; return { g: f.p.g, pose: f.pose, free, vis: this.sv, lamp: this.lamps(+(f.p.s.tags.film ?? 0), 0), deep: this.deep.taken(f.p.g, free, f.pose, this.sv, 0.62, 4 / 3) }; } return null;
  }
  /** where they were, every so often, for those who come after them: when, x, z, and in which place */
  private trail: [number, number, number, number][] = [];
  /** the room they are in, as it looks from the wall they are looking at. They are in the picture, or somebody is */
  private live(o: PropInst): FrameOpts['screen'] {
    const q = this.glass() ?? this.cur, s = this.cur.s!, P = this.P; if (!q.g || !q.s) return null; const a = (o.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), pose = { x: o.x + nx * 0.3, y: o.y + (o.p.y as number ?? 0.8) + 1.25, z: o.z + nz * 0.3, yaw: a, pitch: -0.12, roll: 0 }, wide: [number, number] = [0.4, 2.2]; this.sv.compute(q.s, pose.x, pose.z, pose.y, a, pose.pitch, wide[0], wide[1]);
    const move: Moves = new Map(), R = s.tags.attractorRoom as number, inside = (x: number, z: number): boolean => { const c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); return s.open[c] === 1 && s.room[c] === R; };
    if (q !== this.cur) q.g.b.propMeshes.forEach((m, i) => {
      const p = q.s!.props[m.prop], who = p.p.you; if (!who) return; let at: [number, number] | null = [P.x, P.z]; if (who === 3) at = [P.x + nx * 0.95, P.z + nz * 0.95]; if (who === 2) { const l = this.trail.filter((e) => e[3] === this.cur.id && this.time - e[0] >= 5), e = l[l.length - 1]; at = e ? [e[1], e[2]] : null; }
      move.set(i, at && inside(at[0], at[1]) && inside(P.x, P.z) ? [at[0] - p.x, at[1] - p.z] : null);
    });
    return { g: q.g, pose, free: this.cur.free, vis: this.sv, lamp: this.lamps(+(q.s.tags.film ?? 0), 0), wide, move };
  }
  frameOpts(dt: number): FrameOpts { const e = this.from || this.demo ? null : this.peep.view(); return { ...(e ? this.through(e, dt) : this.plain(dt)), eye: this.peep.eye(), hole: this.from ? null : this.peep.hole() }; }
  /** what they see through the eye in a door, instead of everything else */
  private through(e: View, dt: number): FrameOpts {
    const P = this.P, k = { cur: this.cur, vis: this.vis, x: P.x, z: P.z, fog: this.fog, soak: this.soak, bright: this.bright, view: this.view }, here = e.p === k.cur; this.cur = e.p; this.vis = e.vis; this.from = e.pose; this.lens = true; P.x = e.pose.x; P.z = e.pose.z; if (!here) { this.fog = [...k.fog]; this.soak = [...k.soak]; this.view = { key: '', F: null, t: 0 }; this.air(Infinity, true); } let o: FrameOpts; const f = +(e.p.s!.tags.film ?? 0);
    try { o = this.plain(dt); } finally { /* whatever happens, they are not over there */ this.cur = k.cur; this.vis = k.vis; this.from = null; this.lens = false; P.x = k.x; P.z = k.z; this.fog = k.fog; this.soak = k.soak; this.bright = k.bright; this.view = k.view; } return { ...o, free: e.free, tanV: e.tan, folk: e.folk, soles: here ? o.soles : null, oldMix: here ? o.oldMix : 0, lamp: here ? o.lamp : this.lamps(f, f), nest: null, art: null };
  }
  private plain(dt: number): FrameOpts {
    const at = this.from ?? this.peep.pose(this.pose()), dive = this.demo ? null : this.plunge.view(at), w = dive ? null : this.visWater(), p = this.from ? null : this.P.pane, k = clamp((this.time - this.turnedAt) / 1.8, 0, 1);
    return { dive, lazy: this.demo || this.early, flip: this.flip, head: !this.from && this.upside.on, near: p ? clamp(front(p, this.P.camX, this.P.camZ) * 0.45, 0.005, NEAR) : this.plunge.near(at), fresh: k * k * (3 - 2 * k), mirror: dive || (this.from && !this.lens) ? null : this.mirror(), screen: dive || this.from ? null : this.screen(), wall: this.from || this.demo ? null : this.watch.frame(), reel: this.from || this.demo ? null : this.ride.shot(), nest: this.nest(), out: this.demo ? null : this.den.view(at, (g) => this.shifts(g)), drum: this.from || this.demo ? null : this.laundry.view(), parts: this.demo ? null : this.vend.view(this.shifts(this.cur.g!)), yard: this.demo ? null : this.yard.view(), tub: this.demo ? null : this.laundry.outlook(), art: this.easel(), move: this.shifts(this.cur.g!), deep: [...this.deep.levels(this.from ?? this.peep.pose(this.pose()), this.vis, this.shifts(this.cur.g!)), ...(this.from ? [] : this.belt.levels(this.pose()))], cut: this.from ? undefined : this.belt.cut, gain: this.deep.light, ends: this.deep.ends, lift: this.lift.lamps(), pane: this.from || this.demo ? null : this.across.pane(), feet: this.across.feet(), beam: this.lens ? null : this.shade.beam(), g: this.cur.g!, pose: at, tanV: this.tanV, vis: this.vis, free: this.cur.free, oldMix: this.oldMix, flick: this.cur.s!.tags.film === 3 ? this.across.lit : this.cur.s!.tags.film === 6 ? this.village.lit : this.flick, lamp: this.lamp, time: this.time, dt, fog: this.fog, soak: this.soak, reflY: this.reflY(), reflK: this.reflK * this.deep.shine * this.belt.shine, foil: dive ? null : this.foil(at), waterY: w, grain: this.set.grain, cam: this.set.cam, bright: this.bright * this.set.bright, fade: this.fade * this.vend.dim * (this.time - this.lit < 1.2 ? strike((this.time - this.lit) * 0.7) : 1), soles: this.demo ? null : this.soles.data(), rain: this.rain.now(), cloud: this.cloud.data(), above: this.demo || this.from ? [] : this.above.shown(), folk: this.demo ? [] : [...this.others.list, ...this.double.out(), ...this.lift.folk(), ...this.coat.shown(), ...this.wake.shown(), ...this.hut.shown(), ...this.ride.shown(), ...this.tea.shown(), ...this.deep.shown(), ...this.belt.shown(), ...this.upside.shown(), ...this.poolside.shown(), ...this.band.folk(), ...(this.from ? [this.others.you()] : [])], clock: this.clock() };
  }
  /** the hands of every clock that is right. The one for the seconds is a little too fast, and waits at the top */
  private clock(): number[] { const t = this.late() / 1000, m = Math.floor(t / 60); return [(m / 720) % 1, (m / 60) % 1, Math.min(1, (t % 60) / 58.4)]; }
  /** what it says under picture i. Nothing yet: '' */
  under(i: number): string { const w = this.wall; return w.said[i < 12 ? (i + w.first) % 12 : i > 15 ? (w.last + 40 - i) % 12 : i] ?? ''; }
  render(dt: number): void { if (this.early && this.R.settle(this.cur.g!, this.vis)) this.early = false; this.words(); this.R.rings = this.demo ? [] : this.wake.data(); this.R.sense = this.sensor.data(this.before === 5); this.R.frame(this.frameOpts(dt)); }
  /** a picture with them in it, from somewhere behind them. Take: it is on the canvas now, and will be gone again right after. False if there is no room for that */
  portrait(take: () => void): boolean {
    if (this.upside.on) return this.hanging(take); const s = this.cur.s!, b = this.cur.g!.b, P = this.P, keep = this.vis, V = new VisibleSet(), me = this.cell, top = P.y + 1.5 * P.size, lens = (x: number, z: number): number => { const X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; };
    V.compute360(s, P.x, P.z, 7, 360); const hit = (x: number, y: number, z: number): boolean => { const c = lens(x, z); if (c < 0 || !s.open[c] || !V.has(c) || y < floorAt(s, c, x, z) / 100 + 0.12) return true; for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) { const o = b.col[b.colList[i]]; if (y < o.y0 - 0.1 || y > o.y1 + 0.1) continue; const a = (o.yaw * Math.PI) / 180, rx = x - o.x, rz = z - o.z, lx = rx * Math.cos(a) + rz * Math.sin(a), lz = -rx * Math.sin(a) + rz * Math.cos(a); if (o.t === 1 ? Math.hypot(rx, rz) < o.hx + 0.12 : Math.abs(lx) < o.hx + 0.12 && Math.abs(lz) < o.hz + 0.12) return true; } return false; };
    for (const far of [3.4, 2.7, 2.1]) for (const a of [0.22, -0.22, 0.55, -0.55, 0.95, -0.95, 1.5, -1.5, 2.4, -2.4]) {
      const yaw = P.yaw + a, dx = -Math.sin(yaw), dz = Math.cos(yaw), x = P.x + dx * far, z = P.z + dz * far, c = lens(x, z); if (c < 0 || !s.open[c]) continue; const y = Math.min(top + 0.45, s.ceilH[c] / 100 - 0.25); let ok = !hit(x + dx * 0.25, y, z + dz * 0.25); for (let t = 0.35; ok && t < far; t += 0.12) if (hit(P.x + dx * t, top + (y - top) * (t / far) - 0.25, P.z + dz * t)) ok = false; if (!ok) continue;
      const from: Pose = { x, y, z, yaw: yaw + 0.1, pitch: -Math.atan2(y - (P.y + 0.95 * P.size), far), roll: 0.012 }, W = new VisibleSet(); W.compute(s, x, z, y, from.yaw, from.pitch, this.tanV, this.aspect); if (!W.has(me)) continue;
      this.from = from; this.vis = W; this.R.firstExpo = true; this.render(0); take(); this.from = null; this.vis = keep; this.R.firstExpo = true; this.render(0); return true;
    } return false;
  }
  /** The same for those who are on a ceiling. Whoever takes it stands on the floor, so in this one everything is the right way up except them */
  private hanging(take: () => void): boolean {
    const s = this.cur.s!, P = this.P, keep = this.vis, W = new VisibleSet(), h = Math.max(1, P.y - floorAt(s, this.cell, P.x, P.z) / 100 - 2.5);
    for (const k of [1.25, 1.7, 0.95, 2.3]) for (const a of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const far = clamp(h * k, 2.6, 10), yaw = P.yaw + a, x = P.x - Math.sin(yaw) * far, z = P.z + Math.cos(yaw) * far, c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); if (!free(this.cur, x, z)) continue; const y = floorAt(s, c, x, z) / 100 + 1.6; if ([0.25, 0.95, 1.65].some((d) => !clear(this.cur, [x, y, z], [P.x, P.y - d, P.z]))) continue;
      const from: Pose = { x, y, z, yaw: yaw + 0.07, pitch: Math.atan2(P.y - 1.05 - y, far), roll: 0.012 }; W.compute(s, x, z, y, from.yaw, from.pitch, this.tanV, this.aspect); if (!W.has(this.cell)) continue;
      this.from = from; this.vis = W; this.R.firstExpo = true; this.render(0); take(); this.from = null; this.vis = keep; this.R.firstExpo = true; this.render(0); return true;
    } return false;
  }
  /** a screen with something written on it, and whether it is in view */
  private page(near: number): boolean {
    const g = this.cur.g!, s = this.cur.s!, t = s.tile, w = t ? t.w * CELL : 0, h = t ? t.h * CELL : 0; for (const i of g.pages) {
      const m = g.b.propMeshes[i], o = s.props[m.prop], a = t ? Math.round((this.P.x - o.x) / w) : 0, b = t ? Math.round((this.P.z - o.z) / h) : 0, k = t ? a * t.w + b * t.h * s.w : 0, dx = o.x + a * w - this.P.x, dz = o.z + b * h - this.P.z, d = Math.hypot(dx, dz); if (d > near || !m.cells.some((c) => this.vis.has(c + k))) continue; if (near > 5) return true;
      const y = (o.yaw * Math.PI) / 180; if (Math.sin(y) * dx - Math.cos(y) * dz < -d * 0.4 && Math.abs(wrapPi(Math.atan2(dx, -dz) - this.P.yaw)) < 0.5) return true; // they stand in front of it and look at it
    } return false;
  }
  private reads(): boolean { return this.page(1.9 * Math.max(0.7, this.P.size)); }
  private words(): void { if (this.scribe.fresh && this.page(14)) { const c = this.scribe.paint(this.moves); if (c) this.R.type(c); } }
}
/** a room with nothing in it but somebody. Only the somebody is ever drawn */
function somebody(): Sheet { /* with everything they may have in their hands or on */ const s = newSheet(5, 5, 1); for (let z = 1; z < 4; z++) for (let x = 1; x < 4; x++) { const c = z * 5 + x; s.open[c] = s.room[c] = 1; s.wMat[c] = M.paintWhite; s.fMat[c] = M.carpetTileG; s.cMat[c] = M.ceilW; } addProp(s, 'passer', 2.5 * CELL, 0, 2.5 * CELL, 0, { tool: 1, coat: 1 }); return s; }
export const FREE0 = IDENT;
export type { SheetSpec };
