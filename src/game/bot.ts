/** Something that wanders. Drives the title screen, the idle demo, and every automated test. */
import { DX, DZ, Iso, isoCX, isoCZ, isoPX, isoPZ } from '../core/iso.ts';
import { clamp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { SUB, clearWay, passable, room36, wound } from '../world/flood.ts';
import { CELL, E_DOOR, E_OPEN, E_TALL, E_WIDE, Sheet, floorAt, getEdge, isOpen, ledge } from '../world/sheet.ts';
import { FLAT, STEPS as DOWN, WIDE, cellOf as inPool } from '../world/plunge.ts';
import { CORE, FIRST, STEPS, inShaft, uphill } from '../world/spiral.ts';
import { RUN, SIDE } from '../world/tier.ts';
import { MID, cellOf } from '../world/upside.ts';
import type { Game } from './game.ts';
import { Input } from './player.ts';
import { type Way, near, route, spread } from './walk.ts';

export class Bot {
  r: RNG; path: number[] = []; goal = -1; private stuck = 0; private lx = 0; private lz = 0;
  /** look-around: while > 0 the bot stands (or walks) and turns towards `look` */
  lookT = 0; look = 0; lookPitch = 0; pause = 0; speed = 1; private sway = 0;
  /** chance to head for a way out rather than a random corner */
  wander = 0.45; curious = 0.5; run = false;
  /** chance to look at the ceiling or at the feet on the way. Tests only: it is not how one shows a place to somebody */
  steep = 0;
  /** wedged between things: give up on the plan, and if that does not help, step away in some direction */
  private jam = { n: 0, x: 0, z: 0 }; private flee = 0; private fleeTo = 0; private tilt = 0; private tiltT = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** on the stairs that go round, and in which direction. Nobody finds the way there by the lattice */
  winding = 0; private wound = 0; /** how often it takes them when it could */ climbs = 0.3;
  /** go to where they begin, or to the hole they come out of */
  stairs(): boolean {
    const G = this.G, s = G.cur.s!, q = s.spiral; if (!q) return false; const a = ((FIRST - 1.5 * (360 / STEPS) + 90 * q.k) * Math.PI) / 180, r = q.up ? 1.9 : 3.05, c = Math.floor(q.z + (Math.sin(a) * r) / CELL) * s.w + Math.floor(q.x + (Math.cos(a) * r) / CELL); if (!this.goto(c)) return false; this.wound = q.up ? 1 : -1; return true;
  }
  /** the way along them */
  private wind(o: Input, dt: number): boolean {
    const P = this.G.P, s = this.G.cur.s!, q = s.spiral; if (!q) { this.winding = this.wound = 0; return false; } const X = q.x * CELL, Z = q.z * CELL, px = P.x - X, pz = P.z - Z, r = Math.hypot(px, pz) || 1;
    if (this.wound && !this.path.length) { this.winding = this.wound; this.wound = 0; } if (!this.winding && P.winding && (q.up ? P.y > 1 : P.y < q.rim / 100 - 0.4)) this.winding = this.r.sign(); if (!this.winding) return false;
    const out = q.up ? this.winding < 0 && P.y < -0.3 : this.winding > 0 && P.y > q.rim / 100 - 0.16; if (r > 3.4) { this.winding = 0; return false; } const w = uphill(q, P.x, P.z), k = out ? 3 : clamp(((CORE + 2.2) / 2 - r) * 2, -1, 1), t = out ? 0.15 : this.winding, g = ((FIRST - (360 / STEPS) + 90 * q.k) * Math.PI) / 180, gate = !q.up && this.winding < 0 && r > 1.95 && P.y > q.rim / 100 - 0.1, dx = gate ? Math.cos(g) * 1.85 - px : w[0] * t + (px / r) * k, dz = gate ? Math.sin(g) * 1.85 - pz : w[1] * t + (pz / r) * k, l = Math.hypot(dx, dz) || 1, rel = wrapPi(Math.atan2(dx, -dz) - P.yaw); if (out && r > 2.75) { this.winding = 0; return false; }
    o.fwd = Math.cos(rel) * this.speed; o.side = Math.sin(rel) * this.speed; o.dyaw = clamp(wrapPi(Math.atan2(w[0] * (out ? 0 : this.winding) + (out ? px / r : 0), -(w[1] * (out ? 0 : this.winding) + (out ? pz / r : 0))) - P.yaw) * 2.6, -2.4, 2.4) * dt; o.dpitch = clamp((0.12 * this.winding - P.pitch) * 2, -1, 1) * dt; return true;
  }
  /** how often they go through a door that goes round, when there is one. They go to it, straight in, on behind the wing in front of them until there is an opening, and out */
  mills = 0; private mill = 0;
  private round(o: Input, dt: number): boolean {
    const G = this.G, P = G.P, m = G.cur.s!.rotor, R = G.rotor; if (!m || !this.mill || (this.path.length && !R.inside)) { if (!m) this.mill = 0; return false; }
    const x = P.x - m.x, z = P.z - m.z, r = Math.hypot(x, z), f = (m.d * Math.PI) / 2, a = Math.atan2(x, -z); if (R.inside) { this.mill = 2; this.path = []; } else if (r > (this.mill === 1 ? 3 : 1.9)) { this.mill = 0; return false; }
    const out = this.mill === 2 && (!R.inside || (!R.sealed && Math.abs(wrapPi(a - f)) < 0.8 && R.far > 110)), to = this.mill === 1 ? wrapPi(a + Math.PI) : out ? f : a - Math.PI / 2 - clamp((r - 0.6) * 3, -1, 1), rel = wrapPi(to - P.yaw);
    o.fwd = Math.cos(rel); o.side = Math.sin(rel); o.dyaw = clamp(wrapPi((out || this.mill === 1 ? to : a - Math.PI / 2) - P.yaw) * 3, -2.6, 2.6) * dt; o.dpitch = clamp((-0.04 - P.pitch) * 2, -1, 1) * dt; return true;
  }
  /** how often they go to one of the corridors that do not care which way up they are, when there is one */
  overs = 0; /** and how often they go down into the water, when there is a pool that is deep enough. Down there they go about for a while */ dips = 0; /** in which place they have done that how often: every time makes them less curious */ private known = { id: -1, n: 0 }; /** where they are going on a ceiling, how many more places they want to see there, and for how long they stand still */ private top: { way: Way; left: number; rest: number; face: number; x: number; z: number; stuck: number } | null = null;
  /** On a ceiling nothing is where the plan of the room says. They find their way in the same room turned over, see Upside.aloft: here and there for a while, and then to the other end of it */
  private hang(o: Input, dt: number): boolean {
    const G = this.G, U = G.upside, P = G.P, r = this.r; if (!U.on) { if (this.top) { this.top = null; this.path = []; this.thread = []; this.goal = -1; this.pause = 0; } return false; }
    const p = U.aloft(), s = G.cur.s!, w = s.w * CELL, x = w - P.x, z = P.z, yaw = -P.yaw, q = (this.top ??= { way: [], left: r.int(5), rest: 0, face: yaw, x, z, stuck: 0 }), turn = (a: number, up: number): void => { o.dyaw = clamp(wrapPi(a - yaw) * 2.6, -2.4, 2.4) * dt; o.dpitch = clamp((up + P.pitch) * 2, -1, 1) * dt; }; this.path = []; this.thread = []; this.reading = null;
    if (q.rest > 0) { q.rest -= dt; turn(q.face, Math.sin(this.sway * 0.7) * 0.4 + 0.1); return true; }
    while (q.way.length && Math.hypot(q.way[0][0] - x, q.way[0][1] - z) < 0.22) q.way.shift();
    if (!q.way.length) {
      const f = spread(p, x, z, 140), u = s.upside!; let k = -1; if (q.left > 0) { q.left--; const l = f.list.filter((k) => f.far[k] > 150 && f.far[k] < 1400); if (l.length) k = r.pick(l); if (r.chance(0.5)) { q.rest = r.range(1.5, 6); q.face = r.range(-Math.PI, Math.PI); } }
      const l = [...u.ways].sort(() => r.next() - 0.5); for (let i = 0; k < 0 && i < l.length; i++) { const c = cellOf(l[i], MID + 2, 2); k = near(f, w - (c[0] + 0.5) * CELL, (c[1] + 0.5) * CELL, 0.9); }
      q.way = k < 0 ? [] : route(p, f, k); if (q.way.length < 2) { q.way = []; q.rest = 0.5; q.face = r.range(-Math.PI, Math.PI); this.flee = r.range(0.3, 0.8); } return true;
    }
    if (Math.hypot(x - q.x, z - q.z) < 0.3 * dt) q.stuck += dt; else q.stuck = Math.max(0, q.stuck - dt * 2); q.x = x; q.z = z; if (q.stuck > 1.5) { q.stuck = 0; q.way = []; return true; }
    const [a, b] = q.way[0], to = Math.atan2(a - x, -(b - z)), rel = wrapPi(to - yaw); o.fwd = Math.cos(rel) * this.speed; o.side = Math.sin(rel) * this.speed; turn(to + Math.sin(this.sway * 0.6) * 0.25, Math.sin(this.sway * 0.33) * 0.35); return true;
  }
  /** how often they take the stairs into the next place, where there are some */
  flights = 0.3; private flight: { up: boolean; on: boolean; t: number } | null = null;
  /** Up or down, and off again at the next floor: with the opening in front of them the one flight begins on the left, and the other one ends on the right. Wherever one gets off, one comes from the north (world/tier.ts) */
  private rise(o: Input, dt: number): boolean {
    const G = this.G, P = G.P, D = G.cur.s!.deep, on = G.deep.climbs; if (!D?.tier || (!on && !this.flight)) { this.flight = null; return false; } const q = (this.flight ??= { up: this.r.chance(0.5), on, t: 0 }); if (!on && !q.on && this.path.length) return false; this.path = []; this.thread = []; this.reading = null;
    const x = P.x - D.x, z = P.z - D.z, own = x < 0, X = on || !q.on ? (on ? own : q.up) ? -SIDE : SIDE : x, way = (on ? q.up !== own : q.on) ? 1 : -1, to = Math.atan2(clamp(X - x, -0.5, 0.5), -way), rel = wrapPi(to - P.yaw); q.t = on ? 0 : q.t + dt; if (on) q.on = true;
    if (q.on ? !on && z > RUN / 2 + 0.7 : q.t > 5) { this.flight = null; return false; } // that was it, or they have not found them
    o.fwd = Math.cos(rel) * this.speed; o.side = Math.sin(rel) * this.speed; o.dyaw = clamp(wrapPi(to + Math.sin(this.sway * 0.5) * 0.5 - P.yaw) * 2.6, -2.4, 2.4) * dt; o.dpitch = clamp((Math.sin(this.sway * 0.37) * 0.35 - P.pitch) * 2, -1, 1) * dt; return true;
  }
  private blocked(s: Sheet, c: number): boolean {
    const b = this.G.cur.g!.b, x = ((c % s.w) + 0.5) * CELL, z = (((c / s.w) | 0) + 0.5) * CELL, f = floorAt(s, c, x, z) / 100; if (wound(s, c, x, z)) return true;
    for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) { const o = b.col[b.colList[i]]; if (o.y1 <= f + 0.33 || o.y0 >= f + 1.7) continue; const a = (o.yaw * Math.PI) / 180, rx = x - o.x, rz = z - o.z, lx = rx * Math.cos(a) + rz * Math.sin(a), lz = -rx * Math.sin(a) + rz * Math.cos(a); if (o.t === 1 ? Math.hypot(rx, rz) < o.hx + 0.27 : Math.abs(lx) < o.hx + 0.27 && Math.abs(lz) < o.hz + 0.27) return true; }
    return false;
  }
  /** breadth first over the walkable lattice */
  route(from: number, to: number | ((c: number) => boolean)): number[] | null {
    const s = this.G.cur.s!, W = s.w, prev = new Int32Array(W * s.h).fill(-1), q = [from]; prev[from] = from; const ok = typeof to === 'function' ? to : (c: number) => c === to;
    for (let i = 0; i < q.length; i++) {
      const c = q[i]; if (ok(c)) { const o = [c]; let p = c; while (p !== from) { p = prev[p]; o.push(p); } return o.reverse(); }
      const x = c % W, z = (c / W) | 0;
      for (let d = 0; d < 4; d++) { const nx = x + DX[d], nz = z + DZ[d]; if (!isOpen(s, nx, nz)) continue; const n = nz * W + nx; if (prev[n] >= 0) continue; const e = getEdge(s, x, z, d); if (e !== E_OPEN && e !== E_WIDE && e !== E_DOOR && e !== E_TALL) continue; if (ledge(s, c, d) > 32 || this.blocked(s, n) || !clearWay(this.G.cur.g!.b, c, n)) continue; prev[n] = c; q.push(n); }
    }
    return null;
  }
  /** walk towards the far end of a hinge. been: seeds of the places it knows, whatever has been done to them since */
  been = new Set<number>();
  leave(which?: number): boolean {
    this.been.add(this.G.cur.spec.seed);
    const s = this.G.cur.s!, l = s.hinges.filter((h) => this.G.W.link(this.G.cur, h)); if (!l.length) return false; const fresh = l.filter((h) => !this.been.has(this.G.W.link(this.G.cur, h)!.b.spec.seed)), pool = fresh.length && this.r.chance(0.8) ? fresh : l; const h = pool[which != null ? which % pool.length : this.r.int(pool.length)];
    let bi = 0; for (let i = 0; i < h.cells.length; i++) if (h.innerOpen ? h.prog[i] > h.prog[bi] : h.prog[i] < h.prog[bi]) bi = i;
    const p = this.route(this.G.cell, h.cells[bi]); if (!p) return this.squeeze(h.cells[bi]); this.path = p; this.goal = h.cells[bi]; return true;
  }
  /** places to pass on the way out from between things, where going from the middle of one cell to the next is no use */
  thread: { x: number; z: number }[] = [];
  /** feel the way, 20 cm at a time, to the nearest spot from which one can walk to cell `to` as usual */
  squeeze(to: number): boolean {
    const G = this.G, b = G.cur.g!.b, s = G.cur.s!, W = s.w, N = SUB, C = N * N, tmp = new Uint8Array(C), rooms = new Map<number, Uint8Array>(), prev = new Map<number, number>(), tried = new Set<number>(), room = (k: number): boolean => { const c = (k / C) | 0; let m = rooms.get(c); if (!m) rooms.set(c, (m = room36(b, c, tmp).slice())); return !!m[k % C]; };
    const X = (k: number): number => ((((k / C) | 0) % W) + ((k % N) + 0.5) / N) * CELL, Z = (k: number): number => ((((k / C) | 0) / W | 0) + ((((k % C) / N) | 0) + 0.5) / N) * CELL, near: [number, number][] = [];
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = G.cell + i + j * W; if (c >= 0 && s.open[c]) for (let q = 0; q < C; q++) { const k = c * C + q, d = Math.hypot(X(k) - G.P.x, Z(k) - G.P.z); if (d < 0.45 && room(k)) near.push([d, k]); } }
    const q = near.sort((a, b) => a[0] - b[0]).map((n) => n[1]); for (const k of q) prev.set(k, k);
    for (let n = 0; n < q.length && n < 60000; n++) {
      const k = q[n], c = (k / C) | 0, i = k % N, j = ((k % C) / N) | 0;
      if ((i === 2 || i === 3) && (j === 2 || j === 3) && !tried.has(c) && !this.blocked(s, c)) { tried.add(c); const p = this.route(c, to); if (p) { const o = [{ x: ((c % W) + 0.5) * CELL, z: (((c / W) | 0) + 0.5) * CELL }]; for (let m = k; ; m = prev.get(m)!) { o.push({ x: X(m), z: Z(m) }); if (m === prev.get(m)) break; } this.thread = o.reverse(); this.path = p; this.goal = to; return true; } }
      for (let d = 0; d < 4; d++) { const u = i + DX[d], v = j + DZ[d]; let m = c * C + v * N + u; if (u < 0 || v < 0 || u >= N || v >= N) { if (!passable(s, c % W, (c / W) | 0, d, floorAt(s, c, X(k), Z(k)) / 100, X(k), Z(k))) continue; m = (c + DX[d] + DZ[d] * W) * C + ((v + N) % N) * N + ((u + N) % N); } if (!prev.has(m) && room(m)) { prev.set(m, k); q.push(m); } }
    }
    return false;
  }
  /** what has been seen of each sheet, and how long we have been in it */
  private maps = new Map<number, { seen: Uint8Array; t: number }>(); private lastMap = 0; patience = 70; explorer = true;
  private look10(dt: number): void {
    const G = this.G, s = G.cur.s!; const id = G.cur.spec.seed; let m = this.maps.get(id); /* by seed: it is still the same place after something in it has changed */ if (!m || m.seen.length !== s.w * s.h) { m = { seen: new Uint8Array(s.w * s.h), t: 0 }; this.maps.set(id, m); if (this.maps.size > 40) this.maps.delete(this.maps.keys().next().value!); } m.t += dt;
    if ((this.lastMap -= dt) > 0) return; this.lastMap = 0.12; const x = G.P.x / CELL, z = G.P.z / CELL; for (let i = 0; i < G.vis.n; i++) { const c = G.vis.list[i]; if (Math.hypot((c % s.w) + 0.5 - x, ((c / s.w) | 0) + 0.5 - z) < 7.5) m.seen[c] = 1; }
  }
  /** go and look at the nearest thing not seen yet; false when this place holds nothing new */
  private explore(): boolean {
    const G = this.G, s = G.cur.s!, m = this.maps.get(G.cur.spec.seed); if (!m || m.t > this.patience * this.r.range(0.7, 1.6)) return false; let skip = this.r.int(3); const p = this.route(G.cell, (c) => !m.seen[c] && s.room[c] !== 0 && !s.hinges.some((h) => h.cells.includes(c)) && skip-- <= 0);
    if (!p || p.length < 2) return false; this.path = p; this.goal = p[p.length - 1]; return true;
  }
  private read = new Set<string>(); reading: { x: number; z: number; t: number } | null = null; nosy = 0.5; reads = 0;
  /** walk up to the nearest thing on a wall that has not been read yet */
  investigate(): boolean {
    const G = this.G, s = G.cur.s!, room = s.room[G.cell], l = s.props.filter((p) => (p.type === 'note' || p.type === 'picture' || p.type === 'paper') && !this.read.has(p.x + '|' + p.z + '|' + s.seed) && Math.hypot(p.x - G.P.x, p.z - G.P.z) < 14).map((p) => { const a = (p.yaw * Math.PI) / 180, x = p.x + Math.sin(a) * 0.55, z = p.z - Math.cos(a) * 0.55; return { p, c: Math.floor(z / CELL) * s.w + Math.floor(x / CELL) }; }).filter((q) => s.room[q.c] === room || this.r.chance(0.3));
    if (!l.length) return false; const q = this.r.pick(l); if (!this.goto(q.c)) return false; this.read.add(q.p.x + '|' + q.p.z + '|' + s.seed); this.reading = { x: q.p.x, z: q.p.z, t: this.r.range(2.2, 4.5) }; return true;
  }
  goto(c: number): boolean { const p = this.route(this.G.cell, c); if (!p) return false; this.path = p; this.goal = c; return true; }
  /** keep the plan when the floor is replaced */
  swapped(T: Iso, from: Sheet, to: Sheet): void {
    this.path = this.path.map((c) => { const x = isoCX(T, c % from.w, (c / from.w) | 0), z = isoCZ(T, c % from.w, (c / from.w) | 0); return x >= 0 && z >= 0 && x < to.w && z < to.h && isOpen(to, x, z) ? z * to.w + x : -1; });
    for (const q of this.thread) { const x = q.x / CELL, z = q.z / CELL; q.x = isoPX(T, x, z) * CELL; q.z = isoPZ(T, x, z) * CELL; }
    if (this.reading) { const x = this.reading.x / CELL, z = this.reading.z / CELL; this.reading.x = isoPX(T, x, z) * CELL; this.reading.z = isoPZ(T, x, z) * CELL; } const i = this.path.indexOf(-1); if (i >= 0) this.path.length = i; this.look = wrapPi(this.look + (T.k * Math.PI) / 2); this.goal = this.path.length ? this.path[this.path.length - 1] : -1;
  }

  input(dt: number): Input {
    const P = this.G.P, s = this.G.cur.s!, r = this.r, o: Input = { fwd: 0, side: 0, run: this.run, dyaw: 0, dpitch: 0 }; this.sway += dt; this.look10(dt);
    if (this.pause > 0) this.pause -= dt; if (this.hang(o, dt) || this.rise(o, dt) || this.wind(o, dt) || this.round(o, dt)) { this.lx = P.x; this.lz = P.z; return o; }
    if (this.mills && s.rotor && !this.path.length && !this.reading && this.pause <= 0 && r.chance(this.mills)) { const q = s.rotor, c = Math.floor((q.z + DZ[q.d] * 2.2) / CELL) * s.w + Math.floor((q.x + DX[q.d] * 2.2) / CELL); if (c === this.G.cell || this.goto(c)) this.mill = 1; }
    if (this.overs && s.upside && !this.path.length && !this.reading && this.pause <= 0) { const k = this.known, id = this.G.cur.id; if (k.id !== id) { k.id = id; k.n = 0; } if (r.chance(this.overs / (1 + k.n))) { const c = cellOf(r.pick(s.upside.ways), MID - 3, 2); if (this.goto(c[1] * s.w + c[0])) k.n++; } }
    if (this.dips && s.plunge && !this.path.length && !this.reading && this.pause <= 0) { const k = this.known, id = this.G.cur.id; if (k.id !== id) { k.id = id; k.n = 0; } if (r.chance(this.G.plunge.on ? 0.55 : this.dips / (1 + k.n))) { const c = inPool(s.plunge, DOWN + r.int(FLAT), r.int(WIDE)); if (this.goto(c[1] * s.w + c[0]) && !this.G.plunge.on) k.n++; } }
    if (this.flights && s.deep?.tier && !this.path.length && !this.reading && this.pause <= 0) { const k = this.known, id = this.G.cur.id; if (k.id !== id) { k.id = id; k.n = 0; } if (r.chance(this.flights / (1 + k.n))) { const up = r.chance(0.5), c = Math.floor((s.deep.z + RUN / 2) / CELL + 0.5) * s.w + Math.floor((s.deep.x + (up ? -SIDE : SIDE)) / CELL); if (c === this.G.cell || this.goto(c)) { k.n++; this.flight = { up, on: false, t: 0 }; } } }
    if (s.spiral && !this.path.length && !this.reading && this.pause <= 0 && !inShaft(s, this.G.cell) && r.chance(this.climbs)) this.stairs();
    if (!this.path.length && this.pause <= 0 && this.reading) {
      const q = this.reading; if (q.t > 0) { this.look = Math.atan2(q.x - P.x, -(q.z - P.z)); this.lookPitch = -0.06; this.lookT = this.pause = q.t; q.t = 0; this.reads++; }
      else { this.reading = null; this.look = wrapPi(P.yaw + r.range(1.9, Math.PI) * r.sign()); this.lookT = this.pause = r.range(2, 4); this.lookPitch = -0.08; }
    } else if (!this.path.length && this.pause <= 0) {
      if (r.chance(this.nosy) && this.investigate()) { /* on the way */ } else if (r.chance(this.curious)) { this.lookT = r.range(1.5, 4.5); this.look = wrapPi(P.yaw + r.range(0.9, Math.PI) * r.sign()); this.pause = this.lookT; this.lookPitch = r.range(-0.15, 0.1); }
      if (!this.path.length && this.pause <= 0 && !(this.explorer && (this.explore() || this.leave())) && !(r.chance(this.wander) && this.leave())) for (let i = 0; i < 12; i++) { const c = r.int(s.w * s.h); if (s.open[c] && s.room[c] && this.goto(c)) break; }
      if (!this.path.length && this.pause <= 0) { this.flee = r.range(0.4, 0.9); this.fleeTo = r.range(-Math.PI, Math.PI); } // no plan at all: take a step and think again
    }
    if (this.flee > 0) { this.flee -= dt; const rel = wrapPi(this.fleeTo - P.yaw); o.fwd = Math.cos(rel) * this.speed; o.side = Math.sin(rel) * this.speed; return o; }
    let want = P.yaw, wp = Math.sin(this.sway * 0.4) * 0.05 - 0.04; const cx = P.x / CELL, cz = P.z / CELL;
    if (this.thread.length && this.pause <= 0) {
      const l = this.thread; while (l.length && Math.hypot(l[0].x - P.x, l[0].z - P.z) < 0.1) l.shift();
      if (l.length) { const n = l[Math.min(4, l.length - 1)], rel = wrapPi(Math.atan2(l[0].x - P.x, -(l[0].z - P.z)) - P.yaw), v = this.speed * 0.6; o.fwd = Math.cos(rel) * v; o.side = Math.sin(rel) * v; want = Math.atan2(n.x - P.x, -(n.z - P.z)); if (Math.hypot(P.x - this.lx, P.z - this.lz) < 0.2 * dt) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.5) { this.stuck = 0; this.thread = []; this.path = []; this.flee = r.range(0.3, 0.7); this.fleeTo = r.range(-Math.PI, Math.PI); } }
    } else if (this.path.length && this.pause <= 0) {
      while (this.path.length > 1 && Math.hypot((this.path[0] % s.w) + 0.5 - cx, ((this.path[0] / s.w) | 0) + 0.5 - cz) < 0.32) this.path.shift();
      const c = this.path[0], tx = (c % s.w) + 0.5 - cx, tz = ((c / s.w) | 0) + 0.5 - cz, d = Math.hypot(tx, tz);
      if (this.path.length === 1 && d < 0.25) this.path = []; else {
        const ang = Math.atan2(tx, -tz), n = this.path[Math.min(3, this.path.length - 1)], far = Math.atan2((n % s.w) + 0.5 - cx, -(((n / s.w) | 0) + 0.5 - cz)); want = far;
        const rel = wrapPi(ang - P.yaw); o.fwd = Math.cos(rel) * this.speed; o.side = Math.sin(rel) * this.speed;
        if (Math.hypot(P.x - this.lx, P.z - this.lz) < 0.3 * dt) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.2) { this.stuck = 0; this.path = []; const j = this.jam; if (Math.hypot(P.x - j.x, P.z - j.z) > 1) j.n = 0; j.x = P.x; j.z = P.z; if (++j.n > 1) { this.flee = r.range(0.4, 0.9); this.fleeTo = r.range(-Math.PI, Math.PI); } }
      }
    }
    this.lx = P.x; this.lz = P.z;
    if (this.lookT > 0) { this.lookT -= dt; want = this.look; wp = this.lookPitch; }
    if (this.steep) { if ((this.tiltT -= dt) < 0) { this.tiltT = r.range(1, 5); this.tilt = r.chance(this.steep) ? r.range(0.3, 1.35) * r.sign() : 0; } if (this.tilt) wp = this.tilt; }
    want += Math.sin(this.sway * 0.7) * 0.06; const e = wrapPi(want - P.yaw); o.dyaw = clamp(e * 2.6, -2.4, 2.4) * dt; o.dpitch = clamp((wp - P.pitch) * 2, -1, 1) * dt; return o;
  }
}
