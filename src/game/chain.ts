/**
 * WHAT IS BELOW THE OPENING IS SOMEWHERE ELSE (gen/deck.ts). A place that has nothing to do with this one, and below that there is yet another. None of them knows of the others: they are put one below the other here, and only for
 * whoever looks down there.
 *
 * It gets darker the further away it is, and after four storeys or so there is nothing to be seen any more. That is as many as there have to be. What is put on at the end is put on in the dark, and what is taken away up there has been
 * dark for a while. If there is not enough yet when they come and look, it is dark a little sooner, and then the light goes on down there. And whoever falls faster than places can be built comes past the ones they know: then it is a ring.
 */
import { IDENT, Iso, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { V3, smooth, wrapPi } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import { denseOf, wallOf } from '../gen/props_tier.ts';
import type { Body, GpuSheet, Level, Moves, Pose } from '../render/renderer.ts';
import type { Deep } from '../world/deep.ts';
import { CELL } from '../world/sheet.ts';
import { Through, join, reaches } from '../world/through.ts';
import { BLUR, HIGH, between } from '../world/tier.ts';
import type { Game } from './game.ts';
import { sees } from './look.ts';
import { strike } from './sensor.ts';
import type { Place } from './world.ts';

/** how far away it begins to get dark, and where it is dark (m). And no storey is lower than that. Where there are stairs (world/tier.ts) the opening is much wider, and one sees further */
const HOLE = [7.2, 13.2, 2.9], TIER = [9, 18.5, HIGH];
/** something may stick out of the ceiling before there is anything else to be seen up there (m). And the rail of the stairs that come from below ends above this floor */
const OUT = 0.6, RAILS = 1.15;
export interface Storey { p: Place; /** where whoever is in the one before it, as seen from here, would be in it */ T: Iso; /** since when there is light in it */ lit: number; /** what was not where it has been built when they left it */ move?: Moves }
/** an opening, and which things shut it off where there is nothing further down, and further up */
export interface Mouth extends Through { ends: [number, number] }
/** one of them, as seen from here: how one gets there, and how many floors further down it is. Below 0 it is further up. And what is in between: how high those floors are, and how thick (m). q: none, it is the one they are on. by: all one looks through on the way there, with the first one and the last */
export interface At { p: Place; q: Storey | null; T: Iso; n: number; floors: [number, number][]; by: At[] }

export class Chain {
  down: Storey[] = []; up: Storey[] = []; /** and since when there is light where they are */ lit = -9;
  /** what the Director has had built, and whether there is more to come */ ready: Place[] = []; more = false;
  /** what does not shut it off here, because it goes on there */ ends: Moves | undefined; /** nothing is put on now, and nothing taken away: somebody is at the switch */ hold = false;
  /** which place it goes on from */ private home = -1; private due = 0;
  constructor(private G: Game, private r: RNG, private mouth: (g: GpuSheet) => Mouth | null) {}

  has(p: Place): boolean { return this.home === this.G.cur.id && (p === this.G.cur || this.down.some((q) => q.p === p) || this.up.some((q) => q.p === p)); }
  /** those that go with that place, also while they are next door to it */
  of(id: number): Place[] { return this.home === id ? [...this.down, ...this.up].map((q) => q.p) : []; }
  begin(): void { this.hold = false; this.home = this.G.cur.id; this.down = []; this.up = []; this.ends = undefined; this.lit = -9; this.due = this.G.time + 0.4; }
  /** the same place in another version */
  stays(a: Place, b: Place): void { if (this.home === a.id) this.home = b.id; }
  private on(since: number): number { const t = this.G.time - since; return t < 0 ? 0 : strike(t); }
  private get tier(): boolean { return !!this.G.cur.s?.deep?.tier; }
  /** so much of the light of a storey is left, so far away */
  private dim(d: number): number { const [a, b] = this.tier ? TIER : HOLE, k = 1 - smooth(a, b, d); return k * k; }
  /** one that is not in there yet, and is made like this one */
  private fresh(): Place | undefined { const t = this.tier; return this.ready.find((p) => p.g && p.s!.deep?.chain && !!p.s!.deep.tier === t && !this.has(p)); }
  get light(): number { return this.home === this.G.cur.id ? this.on(this.lit) : 1; }

  /** all of them, the nearest ones first. If there are only a few places it is the same one more than once */
  all(): At[] {
    const G = this.G, own: At = { p: G.cur, q: null, T: IDENT, n: 0, floors: [], by: [] }, l: At[] = [own]; own.by.push(own); if (this.home !== G.cur.id) return l;
    for (const way of [1, -1]) { let T = IDENT, n = 0, y = 0, thick = G.cur.s!.deep!.thick; const floors: [number, number][] = [], by = [own]; for (const q of way > 0 ? this.down : this.up) { if (way > 0) floors.push([y, thick]); T = isoMul(q.T, T); n += way; y = -(T.ty ?? 0) / 100; thick = q.p.s!.deep!.thick; if (way < 0) floors.push([y, thick]); const a: At = { p: q.p, q, T, n, floors: [...floors], by: [] }; by.push(a); a.by = [...by]; l.push(a); } }
    return l.sort((a, b) => Math.abs(a.n) - Math.abs(b.n));
  }
  /** something at x, z in there, y above its floor, as seen from here: which way that is, and how far (m) */
  private to(at: At, x: number, z: number, y: number): V3 { const [a, b, c] = this.eye, I = isoInv(at.T); return [isoPX(I, x / CELL, z / CELL) * CELL - a, y - (at.T.ty ?? 0) / 100 - b, isoPZ(I, x / CELL, z / CELL) * CELL - c]; }
  /** what it would look like for somebody whose eyes are there (m), if not for them. Only for line and front */ stand: V3 | null = null; private get eye(): V3 { const P = this.G.P; return this.stand ?? [P.camX, P.eye, P.camZ]; }
  /** is none of the floors in between in the way? more: so much of their edge does not count (m) */
  line(at: At, x: number, z: number, y: number, more = 0.12): boolean {
    const o = this.mouth(this.G.cur.g!), [ex, ey, ez] = this.eye; if (!o) return false; const [dx, dy, dz] = this.to(at, x, z, y), [a, b, c, d] = o.box, e = more;
    return at.floors.every(([h, thick]) => [h, h - thick].every((H) => { const k = (H - ey) / dy; if (k <= 0 || k >= 1) return true; const u = ex + dx * k, v = ez + dz * k; return u > a - e && u < c + e && v > b - e && v < d + e; }));
  }
  /** and what is in front of it: 0 nothing, 1 for each thing one can see through, HIDDEN and more: some of the stairs, or a balustrade one cannot see through */
  front(at: At, x: number, z: number, y: number, eye = this.eye[1]): number {
    const [ex, , ez] = this.eye, I = isoInv(at.T), X = isoPX(I, x / CELL, z / CELL), Z = isoPZ(I, x / CELL, z / CELL), Y = y - (at.T.ty ?? 0) / 100;
    return at.by.reduce((n, { p, T }) => { const D = p.s!.deep!, to = (u: number, v: number, h: number): V3 => [isoPX(T, u, v) * CELL - D.x, h + (T.ty ?? 0) / 100, isoPZ(T, u, v) * CELL - D.z]; return D.tier ? n + between(to(ex / CELL, ez / CELL, eye), to(X, Z, Y), wallOf(p.spec.biome), denseOf(p.spec.biome)) : n; }, 0);
  }
  bare(at: At, x: number, z: number, y: number): boolean { return this.front(at, x, z, y) < BLUR; }
  /** could it be in the picture? */
  clear(at: At, x: number, z: number, y: number): boolean {
    const G = this.G, P = G.P; if (!at.n) return sees(G, x, z, 0.35); const [dx, dy, dz] = this.to(at, x, z, y), S = Math.sin(P.yaw), C = Math.cos(P.yaw), f = dx * S - dz * C, s = dx * C + dz * S, F = f * Math.cos(P.pitch) + dy * Math.sin(P.pitch), U = dy * Math.cos(P.pitch) - f * Math.sin(P.pitch);
    return F >= 0.1 && Math.abs(U / F) <= G.tanV * 1.12 && Math.abs(s / F) <= G.tanV * G.aspect * 1.1 && this.line(at, x, z, y);
  }
  /** since when there is light in there. Later than now: until then there is none */
  set(at: At, since: number): void { if (at.q) at.q.lit = since; else this.lit = since; }

  /** the lamps in there go out and come on again */
  blink(p: Place): void { const G = this.G, o = G.cur.s!.deep!; if (p === G.cur) { this.lit = G.time; G.sensor.heard.push({ k: 'on', x: o.x, y: G.P.y + o.high - o.thick, z: o.z, v: 1 }); } for (const way of [1, -1] as const) for (const [i, q] of (way > 0 ? this.down : this.up).entries()) if (q.p === p) { const d = this.far(way, i + 1); q.lit = G.time; G.sensor.heard.push({ k: 'on', x: o.x, y: G.P.eye - way * d, z: o.z, v: 1.5 / (1 + d * 0.1) }); } }
  /** and at this moment nobody can see what is in there */
  dark(p: Place): boolean { return (p !== this.G.cur || this.light < 0.05) && [...this.down, ...this.up].every((q) => q.p !== p || this.on(q.lit) < 0.05); }

  /** how far the eye is from the floor of the last one down there, and from the ceiling of the last one up there */
  private far(way: 1 | -1, n = 99): number {
    let y = this.G.P.eye, D = this.G.cur.s!.deep!; for (const q of (way > 0 ? this.down : this.up).slice(0, n)) { y += (q.T.ty ?? 0) / 100; D = q.p.s!.deep!; } return way > 0 ? y : D.high - D.thick - y;
  }
  /** how much of the light in there gets as far as this. 0: that is none of those that can be seen from here */
  bright(p: Place): number { if (p === this.G.cur) return this.light; if (this.home !== this.G.cur.id) return 0; for (const way of [1, -1] as const) { const l = way > 0 ? this.down : this.up, i = l.findIndex((q) => q.p === p); if (i < 0) continue; return this.dim(this.far(way, i + 1)) * this.on(l[i].lit); } return 0; }
  /** those that come round again first, if there are no others: what is furthest away on the other side */
  private round(way: 1 | -1): Place { const G = this.G, a = way > 0 ? this.up : this.down, b = way > 0 ? this.down : this.up, l = [...a.map((q) => q.p).reverse(), G.cur, ...b.map((q) => q.p)]; return l.find((p, i) => l.lastIndexOf(p) === i) ?? G.cur; }
  private put(way: 1 | -1, p: Place, seen: boolean): void {
    const l = way > 0 ? this.down : this.up, a = (l[l.length - 1]?.p ?? this.G.cur).s!.deep!, b = p.s!.deep!, k = b.tier ? 2 : this.r.int(4), T = way > 0 ? join(a, b, k) : isoInv(join(b, a, k)); l.push({ p, T, lit: seen ? this.G.time : -9 }); if (seen) { const G = this.G, o = G.cur.s!.deep!, d = this.far(way); G.sensor.heard.push({ k: 'on', x: o.x, y: G.P.eye - way * d, z: o.z, v: 1.5 / (1 + d * 0.1) }); }
  }
  /** as far as one can see. open: they can look into it. falls: they are in it */
  fill(open: boolean, falls: boolean): void {
    const G = this.G, W = G.W, here = (q: Storey): boolean => W.get(q.p.id) === q.p && !!q.p.g, [, DARK, LOW] = this.tier ? TIER : HOLE; if (this.home !== G.cur.id) this.begin(); if (this.hold) return;
    for (const l of [this.down, this.up]) { const i = l.findIndex((q) => !here(q)); if (i >= 0) l.length = i; } while (this.up.length > 1 && this.far(-1, this.up.length - 1) > DARK + (this.tier ? LOW : 0)) this.up.pop(); while (this.down.length > 1 && this.far(1, this.down.length - 1) > DARK + 2 * LOW) this.down.pop();
    if (this.tier) for (let i = 0; i < 12; i++) { // one can go either way there: what is nearer comes first
      const way = this.far(1) <= this.far(-1) ? 1 : -1, next = this.far(way) + LOW; if (next > DARK) return; const seen = open && next < DARK - 1; if (seen && G.time < this.due) return; const q = this.fresh(); if (!q && this.more) return; this.put(way, q ?? this.round(way), seen); if (seen) this.due = G.time + this.r.range(0.2, 0.55);
    }
    for (const way of [1, -1] as const) for (let i = 0; i < 8; i++) {
      const next = this.far(way) + LOW; if (next > DARK) break; const seen = open && next < DARK - 1; if (seen && !falls && G.time < this.due) break;
      const q = way > 0 ? this.fresh() : undefined;
      // there is something on its way: until then it ends there. Whoever falls cannot wait for it. And what is up there depends on what is down there
      if (!q && way > 0 && this.more && !falls) return; this.put(way, q ?? this.round(way), seen); if (seen) this.due = G.time + this.r.range(0.25, 0.9);
    }
  }
  /** what is directly below them, or above. They are about to be in there */
  first(way: 1 | -1 = 1): Storey { if (this.home !== this.G.cur.id) this.begin(); const l = way > 0 ? this.down : this.up; if (!l.length) this.put(way, this.fresh() ?? this.round(way), false); return l[0]; }
  /** and now they are. left: what was not in its place in the last one */
  next(a: Place, b: Place, T: Iso, left?: Moves): void {
    const [on, off] = (T.ty ?? 0) < 0 ? [this.up, this.down] : [this.down, this.up], q = on[0]; for (const o of [...this.down, ...this.up]) if (o.p === a && a !== b) o.move = left; if (!q || q.p !== b) { this.home = -1; return; } on.shift(); off.unshift({ p: a, T: isoInv(T), lit: this.lit, move: a === b ? undefined : left }); this.lit = q.lit; this.home = b.id;
  }

  /** every other storey that is in the picture, the nearest ones first. live: what is not in its place where they are. folk: who is there, for an eye that is at p in there, and how one gets there */
  levels(q: Pose, tan: number, aspect: number, live?: Moves, folk?: (p: Place, eye: Pose, T: Iso) => Body[]): Level[] {
    const G = this.G, g = G.cur.g!, o = this.mouth(g), l: Level[] = []; this.ends = undefined; if (this.home !== G.cur.id || !o) return l; const D = G.cur.s!.deep!, by = reaches(o, D, q, tan, aspect), shut: Moves = new Map();
    for (const way of [1, -1] as const) {
      const e = way > 0 ? 0 : 1; let T = IDENT, from = 0, last: [Moves | undefined, Mouth, Deep] | null = null; for (const [i, s] of (way > 0 ? this.down : this.up).entries()) {
        const m = s.p.g ? this.mouth(s.p.g) : null, E = s.p.s?.deep; if (!m || !E || by[e] <= from - (E.tier && way > 0 ? RAILS : OUT)) break; T = isoMul(s.T, T); const y = q.y + (T.ty ?? 0) / 100, d = way > 0 ? y : E.high - E.thick - y, gain = this.dim(d) * this.on(s.lit); if (gain < 0.0015) break;
        // it does not end there, then. And whatever shuts it off on this side is not there either
        if (last) { if (last[1].ends[e] >= 0) last[0]!.set(last[1].ends[e], null); } else if (o.ends[e] >= 0) shut.set(o.ends[e], null);
        const move: Moves = new Map(s.p === G.cur ? live : s.move); if (m.ends[1 - e] >= 0) move.set(m.ends[1 - e], null); last = [move, m, E]; from += E.high;
        const pose: Pose = { x: isoPX(T, q.x / CELL, q.z / CELL) * CELL, y, z: isoPZ(T, q.x / CELL, q.z / CELL) * CELL, yaw: wrapPi(q.yaw + (T.k * Math.PI) / 2), pitch: q.pitch, roll: q.roll };
        l.push({ g: s.p.g!, lamp: G.lampsOf(s.p), gain, pose, folk: folk?.(s.p, pose, T), free: isoMul(G.cur.free, isoInv(T)), vis: i < 2 ? m.wide : m.near, move, cut: way > 0 ? [0, -1, 0, E.high] : [0, 1, 0, E.thick] });
      }
    }
    if (shut.size) this.ends = shut; return l;
  }
}
