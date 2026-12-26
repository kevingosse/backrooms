/**
 * Those who are not there. None of them is part of a place: no description knows about them, they are in nobody's way, and nobody
 * is moved while one of them would have to vanish for it. All of them look the way somebody looks who is only known from descriptions,
 * and none of them does anything of their own.
 *
 * same: in a place that repeats, everything is there again after 43 m. So is whoever walks about in it. They all do the same thing at the same
 * time, and therefore nobody ever sees a face. ahead: in a corridor that repeats it is the same, except that they are catching up. water: the
 * floor shows somebody on the other side. There is nobody on the other side. crowd: where somebody stands on a plinth, others come and look. They do
 * not come while they are being looked at, and when there is nothing to see any more, they have left. The same goes for whoever sits down in a room behind glass.
 */
import { DX, DZ, Iso, isoPX, isoPZ } from '../core/iso.ts';
import { damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { SENSE } from '../build/mb.ts';
import type { Body, Pose } from '../render/renderer.ts';
import { reached } from '../world/flood.ts';
import { M } from '../world/mats.ts';
import { VISITOR } from '../gen/museum.ts';
import { CELL, E_DOOR, E_OPEN, E_WIDE, PropInst, Sheet, WATER, floorAt, getEdge, isOpen } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

export type Who = 'same' | 'ahead' | 'water' | 'crowd';
interface One extends Body { who: Who; key: string; /** for how long there has been one, and for how long it has been in view */ age: number; seen: number; /** and since when not any more */ off?: number }

export class Others {
  list: One[] = []; dial = 0.5;
  /** seconds of really looking at one of each kind */
  met: Record<Who | 'over' | 'glass', number> = { same: 0, ahead: 0, water: 0, crowd: 0, over: 0, glass: 0 };
  /** the pane they are behind, if they are behind one */
  glass: PropInst | null = null;
  /** the one who came last, for those who listen */
  came: { x: number; z: number; n: number } = { x: 0, z: 0, n: 0 };
  /** when the next one may be on the other side of the water */
  next = 0; private r: RNG; private V = new VisibleSet(); private here = -1; private stay = 0; private laps = 0; private gap = 0; private z = 0; private scan = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** whoever is playing, as somebody else would see them */
  you(): Body { const P = this.G.P; return { x: P.x, y: P.y, z: P.z, yaw: P.yaw, size: P.size, phase: P.gait, step: P.stride, nod: P.pitch * P.head, veil: 1, light: this.light(P.x, P.z), on: 1, hang: P.head < 0 }; }
  /**
   * Who is in the room on the table, and who stands at the table this one is on: whoever is playing, as long as they are in here.
   * Until it does not do what they do any more. Then it stands where it was put, and looks at them
   */
  nested(p: PropInst, at: [number, number, number], k: number): { small: Body[]; tall: Body[] } {
    const s = this.G.cur.s!, P = this.G.P, c = this.at(P.x, P.z), you = this.you(); if (!p.p.still) { const l = c >= 0 && s.room[c] === s.tags.attractorRoom ? [you] : []; return { small: l, tall: l }; }
    const x = p.x + 1.05, z = p.z + 1.12, y = floorAt(s, this.at(x, z), x, z) / 100, look = (f: number, up: number): Body => { const X = at[0] + (x - at[0]) * f, Y = at[1] + (y + up - at[1]) * f, Z = at[2] + (z - at[2]) * f, dx = P.camX - X, dz = P.camZ - Z; return { ...you, x, y, z, size: 1, phase: 0, step: 0, yaw: Math.atan2(dx, -dz), nod: Math.atan2(P.eye - Y, Math.hypot(dx, dz)), light: this.light(x, z) }; };
    return { small: [look(k, 1.6)], tall: [look(1 / k, 1.6)] };
  }
  /** do they see the head of the one who stands around this room, over the wall or through where the ceiling was? */
  over(l: Body[], at: [number, number, number], f: number, top: number): void {
    const P = this.G.P, s = this.G.cur.s!; for (const o of l) { const h = [o.x, o.y + 1.6, o.z].map((q, i) => at[i] + (q - at[i]) * f), dx = h[0] - P.camX, dy = h[1] - P.eye, dz = h[2] - P.camZ, d = Math.hypot(dx, dz); if (Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) > 0.6 || Math.abs(Math.atan2(dy, d) - P.pitch) > 0.42) continue; const e = (top - P.eye) / dy, c = e > 0 && e < 1 ? this.at(P.camX + dx * e, P.camZ + dz * e) : -1; if (c >= 0 && s.cMat[c] === M.nothing && this.G.vis.has(c)) this.met.over += this.dt; }
  }
  private dt = 0; private up = 0; private look = 0;
  /** nothing within reach of their elbows: no wall, no table */
  private bare(x: number, z: number): boolean {
    const s = this.G.cur.s!, b = this.G.cur.g!.b, X = Math.floor(x / CELL), Z = Math.floor(z / CELL), c = Z * s.w + X, f = floorAt(s, c, x, z) / 100, no = (i: number, j: number, d: number): boolean => getEdge(s, i, j, d) !== E_OPEN || !isOpen(s, i + DX[d], j + DZ[d]);
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, i = Math.floor((x + Math.sin(a) * 0.42) / CELL) - X, j = Math.floor((z - Math.cos(a) * 0.42) / CELL) - Z, p = i > 0 ? 1 : 3, q = j > 0 ? 2 : 0; if ((i && no(X, Z, p)) || (j && no(X, Z, q)) || (i && j && (no(X + i, Z, q) || no(X, Z + j, p)))) return false; }
    for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) { const o = b.col[b.colList[i]]; if (o.y1 < f + 0.1 || o.y0 > f + 1.8) continue; const a = (o.yaw * Math.PI) / 180, u = x - o.x, v = z - o.z, lx = u * Math.cos(a) + v * Math.sin(a), lz = v * Math.cos(a) - u * Math.sin(a); if (o.t === 1 ? Math.hypot(u, v) < o.hx + 0.3 : Math.abs(lx) < o.hx + 0.3 && Math.abs(lz) < o.hz + 0.3) return false; } return true;
  }
  /** is there room for somebody? */
  fits(x: number, z: number): boolean { const s = this.G.cur.s!, c = this.at(x, z); return c >= 0 && s.open[c] === 1 && !s.wet[c] && s.room[c] !== s.cabin?.room && s.room[c] !== s.rotor?.room && !(s.sun && s.cMat[c] === M.foilCeil) /* see above.ts */ && this.bare(x, z) && reached(this.G.cur.g!.b.way, s.w, x, z) && Math.abs(floorAt(s, c, x, z) / 100 - this.G.P.y) < 0.6; }
  /** a place somewhere around them, so and so far away, from which one can see them */
  private beside(r0: number, r1: number, l: { x: number; z: number }[], ok: (x: number, z: number) => boolean): [number, number] | null {
    const P = this.G.P, r = this.r; for (let i = 0; i < 14; i++) { const a = r.next() * Math.PI * 2, d = r.range(r0, r1), x = P.x + Math.sin(a) * d, z = P.z - Math.cos(a) * d, c = this.at(x, z); if (c < 0 || !this.V.has(c) || !this.fits(x, z) || l.some((o) => Math.hypot(o.x - x, o.z - z) < 0.82) || !ok(x, z)) continue; return [x, z]; } return null;
  }
  private one(x: number, z: number): Body { const P = this.G.P, y = floorAt(this.G.cur.s!, this.at(x, z), x, z) / 100, dx = P.x - x, dz = P.z - z, size = this.r.range(0.94, 1.05); return { x, y, z, yaw: Math.atan2(dx, -dz), size, phase: 0, step: 0, nod: Math.atan2(P.eye - y - 1.6 * size, Math.max(0.8, Math.hypot(dx, dz))), veil: 1, light: this.light(x, z), on: 3 }; }
  /** so many of them around whoever is playing, for a picture that is taken from there. None of them is in the way */
  ring(n: number, r0: number, r1: number, from: Pose): Body[] {
    const P = this.G.P, l: Body[] = [], dx = from.x - P.x, dz = from.z - P.z, L = Math.hypot(dx, dz) || 1; this.V.compute360(this.G.cur.s!, P.x, P.z, 9, 240);
    for (let i = 0; i < n; i++) { const p = this.beside(r0, r1, l, (x, z) => { const t = ((x - P.x) * dx + (z - P.z) * dz) / L, e = Math.abs((x - P.x) * dz - (z - P.z) * dx) / L; return t < -0.5 ? e > 0.45 : e > 0.5 + 0.1 * t && Math.hypot(x - from.x, z - from.z) > 0.9; }); if (p) l.push(this.one(p[0], p[1])); } return l;
  }
  /** do they stand where it says that one should? Or in the room behind the glass? */
  private shown(): boolean {
    const G = this.G, P = G.P, s = G.cur.s!, t = s.tile, c = this.at(P.x, P.z); this.glass = null; if (c < 0) return false; const up = P.y * 100 - s.floorH[c] >= 22, w = t ? t.w * CELL : 0, h = t ? t.h * CELL : 0;
    for (const p of s.props) {
      if (p.type === 'pane') { const [u, v] = this.seen(p, P.x, P.z); if (Math.abs(u) < (p.p.rw as number) / 2 && v > 0.1 && v < (p.p.rd as number)) { this.glass = p; return true; } continue; }
      if (!up || p.type !== 'exhibit' || p.p.k !== VISITOR) continue; let x = P.x - p.x, z = P.z - p.z; if (t) { x -= Math.round(x / w) * w; z -= Math.round(z / h) * h; } if (Math.abs(x) < 0.7 && Math.abs(z) < 0.7) return true;
    } return false;
  }
  /** as seen from that thing: to its left, and behind it */
  private seen(p: PropInst, x: number, z: number): [number, number] { const a = (p.yaw * Math.PI) / 180, u = x - p.x, v = z - p.z; return [u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a)]; }
  /** a place in front of the glass. The first ones stand right at it */
  private before(p: PropInst, l: { x: number; z: number }[], ok: (x: number, z: number) => boolean): [number, number] | null {
    const a = (p.yaw * Math.PI) / 180, W = (p.p.w as number) / 2 - 0.5, r = this.r; for (let i = 0; i < 16; i++) { const u = r.range(-W, W) * Math.min(1, 0.5 + l.length * 0.08), v = -0.5 - r.range(0, 0.25) - Math.floor((l.length + r.next() * 3) / 6) * 0.6, x = p.x + u * Math.cos(a) - v * Math.sin(a), z = p.z + u * Math.sin(a) + v * Math.cos(a); if (this.fits(x, z) && !l.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6) && ok(x, z)) return [x, z]; } return null;
  }
  private crowd(dt: number, l: One[]): One[] {
    const G = this.G, P = G.P, on = this.shown(), win = this.glass, o: One[] = [], hid = (x: number, z: number): boolean => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([a, b]) => { const c = this.at(x + a, z + b); return c < 0 || !G.vis.has(c); }); this.up = on ? this.up + dt : 0;
    for (const q of l) {
      const d = Math.hypot(q.x - P.x, q.z - P.z); q.off = hid(q.x, q.z) ? (q.off ?? 0) + dt : 0; if (!on && q.off > 0.25) continue; // there is nothing to see
      if (on && win) { if (q.off > 0.3) { const to = this.one(q.x, q.z); q.yaw = to.yaw; q.nod = to.nod; } q.veil = q.off ? Math.min(1, q.veil + dt / 1.4) : 1; o.push(q); continue; }
      if (on && q.off > 2.4 && d > 2) { q.off = 1; const k = Math.max(1.55, d - this.r.range(0.4, 0.9)) / d, x = P.x + (q.x - P.x) * k, z = P.z + (q.z - P.z) * k; if (hid(x, z) && this.fits(x, z) && !l.some((e) => e !== q && Math.hypot(e.x - x, e.z - z) < 0.7)) Object.assign(q, this.one(x, z), { size: q.size }); }
      q.veil = on ? 1 : Math.max(0, Math.min(1, (d - 0.5) / 0.7)); o.push(q);
    }
    if (on && o.length < Math.min(win ? 17 : 12, Math.floor((this.up - lerp(5, 2.4, this.dial)) / (win ? 0.95 : 1.3))) && (this.look -= dt) <= 0) { this.look = 0.25; if (!win) this.V.compute360(G.cur.s!, P.x, P.z, 9, 240); const p = win ? this.before(win, o, hid) : this.beside(2.2, 4.4, o, hid); if (p) { o.push({ ...this.one(p[0], p[1]), ...(win ? { veil: 0 } : {}), who: 'crowd', key: 'c' + this.came.n, age: 0, seen: 0, off: 0 }); this.came = { x: p[0], z: p[1], n: this.came.n + 1 }; } }
    return o;
  }
  light(x: number, z: number): number[] {
    const G = this.G, s = G.cur.s!, b = G.cur.g!.b, t = s.tile; let X = Math.floor(x / CELL), Z = Math.floor(z / CELL); if (t) { X = t.x + ((((X - t.x) % t.w) + t.w) % t.w); Z = t.z + ((((Z - t.z) % t.h) + t.h) % t.h); }
    const c = (Z * s.w + X) * 4, f = b.floorLight, a = (f[c + 3] ?? 0) * G.sensor.at(x, z); return [0, 1, 2].map((k) => (f[c + k] ?? 0) + a * G.lamp[k]);
  }
  private at(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  /** is one of them in view who would not be there any more in b? */
  inTheWay(b: Place): boolean { return b !== this.G.cur && this.list.some((o) => o.veil > 0.02 && this.shows(o)); }
  private shows(o: One): boolean { const c = this.at(o.x, o.z); return c >= 0 && this.G.vis.has(c); }

  /** the player has been put somewhere else */
  moved(kind: string, T: Iso, from: Place, to: Place): void {
    if (kind === 'plunge') this.list = []; /* nobody of those up there is in view */ if (kind === 'loop') { this.laps++; this.z += T.tz * CELL; } if (from !== to) { this.laps = 0; this.gap = 0; }
    for (const o of this.list) { const x = isoPX(T, o.x / CELL, o.z / CELL) * CELL, z = isoPZ(T, o.x / CELL, o.z / CELL) * CELL; o.x = x; o.z = z; o.y += (T.ty ?? 0) / 100; o.yaw = wrapPi(o.yaw + (T.k * Math.PI) / 2); }
    if (from !== to) this.list = this.list.filter((o) => { const c = this.at(o.x, o.z); return o.who === 'water' && c >= 0 && to.s!.open[c]; });
  }

  update(dt: number): void {
    this.dt = dt;
    const G = this.G, p = G.cur, s = p.s!, P = G.P; if (p.id !== this.here) { this.here = p.id; this.stay = this.laps = this.gap = 0; this.z = P.z; } this.stay += dt;
    const keep = this.list.filter((o) => o.who === 'water'); let now: One[] = [];
    if (s.tile) now = this.same(dt); else if (s.tags.loop) now = this.ahead(dt); const crowd = this.list.filter((o) => o.who === 'crowd'); this.list = now.concat(this.water(dt, keep[0] ?? null), this.crowd(dt, crowd));
    for (const o of this.list) {
      o.age += dt; const l = this.light(o.x, o.z), k = o.age < 0.1 ? 1 : 1 - Math.exp(-dt * 2); o.light = l.map((v, i) => (o.light[i] ?? v) + (v - (o.light[i] ?? v)) * k);
      if (!this.shows(o) || o.veil < 0.5) continue; const dx = o.x - P.x, dz = o.z - P.z, off = Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)); if (off > 0.55) continue; o.seen += dt; this.met[o.who === 'crowd' && this.glass ? 'glass' : o.who] += dt;
    }
  }
  /** how it goes on where such a corridor stops: from the middle of one cell to the middle of the next, as far as the nearest way out */
  private outs = new WeakMap<Sheet, [number, number][][]>();
  private out(s: Sheet, end: number): [number, number][] {
    let l = this.outs.get(s); if (l) return l[end]; const way = this.G.cur.g!.b.way, X = s.tags.loopX as number, z0 = s.tags.loopZ0 as number, z1 = s.tags.loopZ1 as number;
    l = [z0, z1 - 1].map((z) => {
      const from = [0, 1].map((i) => z * s.w + X + i), was = new Map<number, number>(from.map((c) => [c, -1])), q = [...from], goal = new Set(s.hinges.flatMap((h) => h.cells)); let hit = -1;
      while (q.length && hit < 0) { const c = q.shift()!, x = c % s.w, y = (c / s.w) | 0; for (let k = 0; k < 4 && hit < 0; k++) { const n = c + DX[k] + DZ[k] * s.w, e = getEdge(s, x, y, k); if (!isOpen(s, x + DX[k], y + DZ[k]) || was.has(n) || s.room[n] === s.tags.loopRoom || (e !== E_OPEN && e !== E_WIDE && e !== E_DOOR) || !reached(way, s.w, (x + DX[k] + 0.5) * CELL, (y + DZ[k] + 0.5) * CELL)) continue; was.set(n, c); q.push(n); if (goal.has(n)) hit = n; } }
      const o: [number, number][] = []; for (let c = hit; c >= 0 && was.get(c)! >= 0; c = was.get(c)!) o.unshift([((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL]); return o;
    }); this.outs.set(s, l); return l[end];
  }
  private find(who: Who, key: string): One | undefined { return this.list.find((o) => o.who === who && o.key === key); }
  private like(who: Who, key: string, x: number, y: number, z: number, on = 3): One { const P = this.G.P, o = this.find(who, key); return { who, key, x, y, z, yaw: P.yaw, size: P.size, phase: P.gait, step: P.stride, on, veil: o?.veil ?? 0, light: o?.light ?? [], age: o?.age ?? 0, seen: o?.seen ?? 0 }; }

  /** nobody at first. Then, wherever they were not looking, everybody */
  private same(dt: number): One[] {
    const G = this.G, P = G.P, t = G.cur.s!.tile!, o: One[] = []; if (G.cur.s!.tags.film === SENSE || this.stay < lerp(75, 22, this.dial) * (this.met.same > 2 ? 0.4 : 1)) return o;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const q = this.like('same', i + ',' + j, P.x + i * t.w * CELL, P.y, P.z + j * t.h * CELL); q.veil = this.shows(q) ? Math.min(1, q.veil + dt / 11) : 1; o.push(q); } return o;
  }

  /** the further one goes, the nearer they are. One in front and one behind */
  private ahead(dt: number): One[] {
    const G = this.G, P = G.P, s = G.cur.s!, o: One[] = [], on = P.z - this.z; this.z = P.z; if (this.laps < 2 || s.tags.run) { this.gap = 0; return o; }
    if (!this.gap) this.gap = 64; else this.gap = Math.max(6.6, this.gap - 0.42 * Math.max(0, on)); const z0 = (s.tags.loopZ0 as number) * CELL + 0.3, z1 = (s.tags.loopZ1 as number) * CELL - 0.3;
    for (const k of [1, -1]) {
      const z = P.z + k * this.gap, was = this.find('ahead', String(k)), over = k > 0 ? z - z1 : z0 - z; let x = P.x, y = z, turn = 0;
      if (over > 0) { // round the corner. Once they are out of sight they are nowhere
        if (!was || (!this.shows(was) && was.age > 0.3)) continue; const l: [number, number][] = [[P.x, k > 0 ? z1 : z0], ...this.out(s, k > 0 ? 1 : 0)], on = (d: number): [number, number] | null => { if (d <= 0) return [P.x, l[0][1] + k * d]; for (let i = 1; i < l.length; i++) { const n = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (d <= n) return [l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * d) / n, l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * d) / n]; d -= n; } return null; }, a = on(over - 0.5), b = on(over + 0.5); if (!a || !b) continue; x = (a[0] + b[0]) / 2; y = (a[1] + b[1]) / 2; turn = wrapPi(Math.atan2(b[0] - a[0], -(b[1] - a[1])) - (k > 0 ? Math.PI : 0));
      }
      const c = this.at(x, y); if (c < 0 || !s.open[c]) continue; const q = this.like('ahead', String(k), x, floorAt(s, c, x, y) / 100, y); q.yaw = wrapPi(q.yaw + turn); q.veil = this.shows(q) ? Math.min(1, q.veil + dt / 5) : 1; o.push(q);
    } return o;
  }

  private water(dt: number, o: One | null): One[] {
    const G = this.G, P = G.P, T = G.time; if (!this.next) this.next = T + lerp(70, 26, this.dial);
    if (o) { // it looks at them. That is all it does
      const d = Math.hypot(o.x - P.x, o.z - P.z), on = this.shows(o), near = d < 4.6; o.yaw += wrapPi(Math.atan2(P.x - o.x, -(P.z - o.z)) - o.yaw) * Math.min(1, dt * 3); o.veil = near ? Math.max(0, o.veil - dt / 1.1) : on ? Math.min(1, o.veil + dt / 5) : 1; o.step = damp(o.step, 0, 4, dt);
      if ((!on && (o.seen > 4 || o.age > 80)) || (near && o.veil <= 0) || d > 30) { this.next = T + this.r.range(90, 240) * lerp(1.7, 0.7, this.dial); return []; } return [o];
    }
    if (T < this.next || (this.scan -= dt) > 0) return []; this.scan = 0.4; const s = G.cur.s!, b = G.cur.g!.b, f0 = P.y * 100; if (s.tags.loop) return [];
    for (let i = 0; i < 14; i++) {
      const a = P.yaw + (this.r.chance(0.5) ? 1 : -1) * this.r.range(1, 2.9), d = this.r.range(7, 19), x = P.x + Math.sin(a) * d, z = P.z - Math.cos(a) * d, c = this.at(x, z); if (c < 0 || !s.open[c] || s.wet[c] || s.tilt[c] || G.vis.has(c) || !reached(b.way, s.w, x, z)) continue; const y = floorAt(s, c, x, z); if (Math.abs(y - f0) > 60) continue;
      let wet = 0, dry = 0; for (const u of [0.45, 0.58, 0.7, 0.8, 0.88, 0.94]) { const q = this.at(P.x + (x - P.x) * u, P.z + (z - P.z) * u); if (q < 0 || !s.open[q]) { wet = dry = -9; break; } if (s.wet[q]) wet++; else if (s.gloss[q] & 1 && s.floorH[q] === y) dry++; }
      if (wet < 4 && (dry < 6 || this.r.chance(0.8))) continue; if (wet >= 4 && y < WATER) continue;
      this.V.compute(s, P.x, P.z, P.eye, a, -0.1, 0.3, 1); if (![-0.7, 0, 0.7].every((k) => { const e = this.at(x + Math.cos(a) * k, z + Math.sin(a) * k); return e >= 0 && s.open[e] && this.V.has(e); })) continue; // all of them, not an arm behind a corner
      const q: One = { ...this.like('water', 'w', x, y / 100, z, 2), yaw: Math.atan2(P.x - x, -(P.z - z)), size: 1, step: 0, phase: 0, veil: 1, age: 0, seen: 0, light: [] }; return [q];
    } return [];
  }
}
