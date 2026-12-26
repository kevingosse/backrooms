/**
 * What feet leave behind. In the sand, on the floor by those who have just been in the water, and a few crumbs by those who have just been on the beach.
 * The sea takes back what it can reach, and what is wet dries. Everything else stays where it is, also for those who come back a long time later.
 *
 * On the beach there is somebody else. Nobody ever sees them. They come out of the water behind the player, barefoot, and walk beside them, a step or two
 * behind. All of it happens where the player does not look: a footprint is only ever there already. Whoever has seen that and walks on finds only one track
 * the next time they turn round. It goes on from where theirs ended, it is a little deeper, and it is not theirs.
 *
 * And there is whatever comes off the shoes of those who walk on a ceiling (upside.ts). Nobody cleans up there, so it stays.
 */
import { DX, DZ, isoInv, isoPX, isoPZ, rotVX, rotVZ } from '../core/iso.ts';
import type { Iso } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { L, M, MATS, matAvg } from '../world/mats.ts';
import { CELL, SHORE, WATER, floorAt } from '../world/sheet.ts';
import { GAP } from '../build/drops.ts';
import { surf } from '../world/surf.ts';
import { twistAt } from '../world/upside.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';
import { GRAIN, along, long, route, spread } from './walk.ts';

/** how many numbers the shader gets for each of them, see FS_SOLE */
export const SOLE = 20;
/** in the sand, wet on a floor, sand on a floor, in the snow, snow on a floor, and dirt on a ceiling */
const SAND = 0, WET = 1, CRUMBS = 2, SNOW = 3, SLUSH = 4, DIRT = 5;
interface Sole {
  x: number; z: number; /** where the toes point */ yaw: number; /** 1 the right one, -1 the left one */ side: number; bare: number; on: number; size: number; deep: number; seed: number;
  /** how high the floor is at the four corners (m) */ y: number[]; t: number; /** how far out it is, and which way the sea is. On a ceiling: 1 if that is dark and it shows as something lighter */ d: number; sx: number; sz: number; /** how far up the water has come since */ top: number; light: number[];
  /** 0 the player's, 1 somebody else's, 5 it has been there all the time, 6 whoever has been standing in the snow, 7 the player's, on a ceiling, 8 those of whoever was up there before, 9 those of whoever has sat at the edge of a pool */ who: number; /** the how manieth */ n: number;
}
/** somebody nobody sees. stage: 0 they walk along beside the player, 1 there is only one of them left, 2 that has been seen as well */
interface Other { stage: number; /** how far they have come along their way (m) */ at: number; side: number; /** sea side of the player: 1 on the right */ left: number; /** where they came out of the water */ from: [number, number]; /** where on the player's way they joined it */ join: number; seen: number; /** since when nobody has looked, in steps */ mark: number; next: number; rest: boolean }

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const HARDLY = new Set<number>([L.turf, L.ballast, L.foliage, L.net]);

export class Soles {
  /** for how long somebody has looked at it (s): two tracks where there should be one, only one, somebody who stands next to them, wet feet that have come out of a pool, whoever has got up and gone in, a track in the snow, their own ones overhead, and those of somebody who got no further than the middle of a ceiling */ met = { two: 0, one: 0, by: 0, fresh: 0, gone: 0, old: 0, above: 0, track: 0 }; dial = 0.5;
  /** steps that are not the player's */ heard: { x: number; y: number; z: number; k: number }[] = [];
  who: Other | null = null; /** when somebody comes, after how many steps on the sand */ due: number;
  private by = new Map<number, Sole[]>(); private foot = 0; private n = 0; private wet = 0; private sandy = 0; private snowy = 0; private way: [number, number][] = []; private still = 0; private stood: [number, number] | null = null; private r: RNG; private pool = { place: -1, t: 0, done: false, l: [] as Sole[] }; private left = { place: -1, t: 0, done: false };
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.due = this.r.int(6) + 13; }

  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  /** those of a place. Some have been in the snow before anybody came: gen/decor_snow.ts */
  private list(p: Place = this.G.cur): Sole[] {
    let l = this.by.get(p.id); if (l) return l; const s = p.s!, L = p.g!.b.floorLight; l = []; for (const q of s.props) { if (q.type !== 'step') continue; const c = (Math.floor(q.z / CELL) * s.w + Math.floor(q.x / CELL)) * 4; l.push({ x: q.x, z: q.z, yaw: (q.yaw * Math.PI) / 180, side: +(q.p.s ?? 1), bare: 0, on: SNOW, size: 1.02, deep: +(q.p.d ?? 0.6), seed: (q.seed % 997) / 997, y: [q.y, q.y, q.y, q.y], t: -1e9, d: -30, sx: 0, sz: 0, top: -9, light: [L[c], L[c + 1], L[c + 2]], who: 5, n: 0 }); }
    for (const q of p.g!.b.track ?? []) l.push(this.dirt(p, q.x, q.z, q.yaw, q.side, 8, q.last ? 1 : this.r.range(0.72, 0.95)));
    this.by.set(p.id, l); if (this.by.size > 24) this.by.delete(this.by.keys().next().value!); return l;
  }
  /** how far out a point of a beach is (m), below 0 on the sand, and which way the water is */
  sea(x: number, z: number): [number, number, number] | null {
    const s = this.G.cur.s!, c = this.cell(x, z); if (c < 0) return null; const h = s.rooms.find((q) => q.id === s.room[c])?.hall; if (h?.kind !== 'beach') return null;
    const v = mod(isoPZ(isoInv(h.L), x / CELL, z / CELL), 36), up = h.L.k & 3, out = (up + 2) & 3; if (v >= 24) return [(39 - SHORE - v) * CELL, DX[up], DZ[up]]; if (s.tile && v < 6) return [(3 - SHORE - v) * CELL, DX[up], DZ[up]]; return [(v - 9 - SHORE) * CELL, DX[out], DZ[out]];
  }
  /** is this bit of floor on the screen? */
  private seen(x: number, z: number, y = this.G.P.y, wide = 1.12): boolean {
    const G = this.G, P = G.P, c = this.cell(x, z); if (c < 0 || !G.vis.has(c)) return false; const dx = x - P.camX, dy = y - P.eye, dz = z - P.camZ, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), sp = Math.sin(P.pitch), cp = Math.cos(P.pitch), f = dx * sy - dz * cy, a = f * cp + dy * sp; if (a < 0.05) return false;
    return Math.abs(dx * cy + dz * sy) / a < G.tanV * G.aspect * wide && Math.abs(dy * cp - f * sp) / a < G.tanV * wide;
  }
  /** does the snow lie there, or has something been in its way? */
  private covered(c: number, x: number, z: number): boolean { const s = this.G.cur.s!, R = this.G.cur.g!.b.rain, t = s.tile, X = Math.floor(x / GAP), Z = Math.floor(z / GAP), i = t ? t.x + mod((X >> 2) - t.x, t.w) : X >> 2, j = t ? t.z + mod((Z >> 2) - t.z, t.h) : Z >> 2, k = R?.at[j * s.w + i] ?? -1; return k < 0 || R!.y[k * 17 + 1 + (Z & 3) * 4 + (X & 3)] <= s.floorH[c] + 1; }
  /** what there is to step on: SAND, WET for any other floor that shows it, -1 for one that does not */
  private ground(x: number, z: number): number { const s = this.G.cur.s!, c = this.cell(x, z); if (c < 0 || !s.open[c]) return -1; const m = s.fMat[c]; if (s.wet[c] && floorAt(s, c, x, z) < WATER - 1.5) return -1; return m === M.sand ? SAND : m === M.snow ? (this.covered(c, x, z) ? SNOW : WET) : HARDLY.has(MATS[m].layer) || m === M.nothing || s.wet[c] ? -1 : WET; }

  private put(x: number, z: number, yaw: number, side: number, on: number, o: Partial<Sole> = {}): Sole | null {
    const s = this.G.cur.s!, size = o.size ?? 1, sn = Math.sin(yaw), cs = Math.cos(yaw), t = s.tile; if (t) { x = mod(x - t.x * CELL, t.w * CELL) + t.x * CELL; z = mod(z - t.z * CELL, t.h * CELL) + t.z * CELL; } const c = this.cell(x, z); if (c < 0) return null; const y0 = floorAt(s, c, x, z) / 100, y: number[] = [];
    for (let i = 0; i < 4; i++) { const a = (i & 1 ? 0.155 : -0.155) * size, b = (i >> 1 ? 0.235 : -0.235) * size, X = x + cs * a + sn * b, Z = z + sn * a - cs * b, q = this.cell(X, Z), h = q >= 0 && s.open[q] ? floorAt(s, q, X, Z) / 100 : y0; if (Math.abs(h - y0) > 0.07) { if (on !== SAND && on !== SNOW) return null; y.push(y0); } else y.push(h); }
    const e = on === SAND ? this.sea(x, z) : null, l = this.list(), q: Sole = { x, z, yaw, side, bare: 0, on, size, deep: 1, seed: this.r.next(), y, t: this.G.time, d: e?.[0] ?? -30, sx: e?.[1] ?? 0, sz: e?.[2] ?? 0, top: -9, light: this.G.others.light(x, z), who: 0, n: ++this.n, ...o };
    l.push(q); if (l.length > 420) l.splice(l.findIndex((q) => !q.who) < 0 ? 0 : l.findIndex((q) => !q.who), 1); return q;
  }
  /** the player's own foot goes down */
  private step(n: number): void {
    const G = this.G, P = G.P, s = G.cur.s!, side = n & 1 ? 1 : -1, k = P.size, c = this.cell(P.x, P.z); if (G.upside.on) { this.overhead(n); return; } if (c < 0 || Math.abs(P.y - floorAt(s, c, P.x, P.z) / 100) > 0.03 && P.wade <= 0.02) return;
    if (P.wade > 0.035) { this.wet = 1; this.sandy = 0; } const f = 0.2 * k, a = side * 0.095 * k, x = P.x + Math.cos(P.yaw) * a + Math.sin(P.yaw) * f, z = P.z + Math.sin(P.yaw) * a - Math.cos(P.yaw) * f, on = this.ground(x, z), yaw = P.yaw + side * 0.09 + this.r.range(-0.05, 0.05);
    if (on === SAND) { this.put(x, z, yaw, side, SAND, { size: k, deep: P.speed > 3 ? 1.25 : 1 }); this.sandy = 1; this.wet *= 0.8; this.way.push([P.x, P.z]); if (this.way.length > 220) { this.way.shift(); if (this.who) this.who.join = Math.max(0, this.who.join - 1); } return; }
    if (on === SNOW) { this.put(x, z, yaw, side, SNOW, { size: k, deep: P.speed > 3 ? 1.18 : 1 }); this.snowy = 1; this.wet *= 0.8; this.sandy *= 0.7; return; }
    if (on === WET && this.snowy > 0.07) { this.put(x, z, yaw, side, SLUSH, { size: k, deep: this.snowy }); this.snowy *= 0.8; return; }
    if (on === WET) { if (this.wet > 0.06) this.put(x, z, yaw, side, WET, { size: k, deep: this.wet }); else if (this.sandy > 0.06) this.put(x, z, yaw, side, CRUMBS, { size: k, deep: this.sandy }); this.wet *= 0.9; this.sandy *= 0.87; }
  }

  /** dirt on the ceiling there. Whoever left it had their head down */
  private dirt(p: Place, x: number, z: number, yaw: number, side: number, who: number, deep: number, size = 1): Sole { const s = p.s!, y = (s.upside?.ceil ?? 0) / 100, c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL), a = matAvg(s.cMat[c]); return { x, z, yaw, side, bare: 0, on: DIRT, size, deep, seed: this.r.next(), y: [y, y, y, y], t: this.G.time, d: MATS[s.cMat[c]].glow || a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1 > 0.1 ? 0 : 1, sx: 0, sz: 0, top: -9, light: [0, 0, 0], who, n: ++this.n }; }
  /** the player's own foot goes down, up there. Not on a lamp, and not in the corridors, where it would have to be in two places */
  private overhead(n: number): void {
    const G = this.G, P = G.P, u = G.cur.s!.upside!, side = n & 1 ? 1 : -1, k = P.size, f = 0.2 * k, a = -side * 0.095 * k, x = P.x + Math.cos(P.yaw) * a + Math.sin(P.yaw) * f, z = P.z + Math.sin(P.yaw) * a - Math.cos(P.yaw) * f, c = this.cell(x, z); this.wet = this.sandy = this.snowy = 0;
    if (c < 0 || !G.cur.s!.open[c] || G.cur.s!.ceilH[c] !== u.ceil || Math.abs(P.y - G.upside.high) > 0.02 || twistAt(u, x, z)) return; const l = this.list(); l.push(this.dirt(G.cur, x, z, P.yaw - side * 0.09 + this.r.range(-0.05, 0.05), side, 7, P.speed > 3 ? 1 : this.r.range(0.75, 0.95), k)); if (l.length > 420) l.splice(Math.max(0, l.findIndex((q) => !q.who || q.who === 7)), 1);
  }
  /** are any of theirs in view there, on the floor? */
  tell(there: (x: number, z: number) => boolean): boolean { return this.list().some((q) => q.on !== DIRT && there(q.x, q.z) && this.seen(q.x, q.z, q.y[0])); }
  /** somebody has stood there with wet shoes */ leave(x: number, z: number, yaw: number, side: number, deep: number): void { if (this.ground(x, z) === WET) this.put(x, z, yaw, side, WET, { who: 9, size: 1.02, deep }); }
  /** and now there are none */
  wipe(there: (x: number, z: number) => boolean): void { const l = this.list(); for (let i = l.length - 1; i >= 0; i--) if (l[i].on !== DIRT && there(l[i].x, l[i].z)) l.splice(i, 1); }

  /** somebody else's foot goes down, and there is nobody. Returns what it has come down on: snow or not. k: how much of it is still on their shoes */
  press(x: number, z: number, yaw: number, side: number, k = 1): 'snow' | 'floor' | null { const on = this.ground(x, z); if (on === SNOW) { this.put(x, z, yaw, side, SNOW, { who: 6, size: 1.04 }); return 'snow'; } if (on !== WET) return null; if (k > 0.07) this.put(x, z, yaw, side, SLUSH, { who: 6, size: 1.04, deep: k }); return 'floor'; }
  /** does it lie there? In a hall where it lies nearly everywhere */
  lies(x: number, z: number): boolean { const c = this.cell(x, z); return c >= 0 && this.covered(c, x, z); }
  /** is it in the picture? */
  shown(x: number, z: number): boolean { return this.seen(x, z, this.G.P.y, 0.95); }

  /** what one sees of it comes along, and stays where it was as well. Whatever has been left over there is not there, as far as one can see */
  moved(T: Iso, a: Place, b: Place): void {
    const G = this.G, at = (x: number, z: number): [number, number] => [isoPX(T, x / CELL, z / CELL) * CELL, isoPZ(T, x / CELL, z / CELL) * CELL];
    if (this.stood) this.stood = at(...this.stood); if (a === b) { this.way = this.way.map(([x, z]) => at(x, z)); if (this.who) this.who.from = at(...this.who.from); return; }
    if (a.s!.upside && a.spec.seed === b.spec.seed && !T.k && !T.tx && !T.tz) { this.by.set(b.id, this.list(a).slice()); return; } // it is the same room, only that something in it has changed
    this.way = []; this.who = null; const s = a.s!, on = new Set<number>(); for (let i = 0; i < G.vis.n; i++) { const c = G.vis.list[i], [x, z] = at(((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL); on.add(Math.floor(z / CELL) * b.s!.w + Math.floor(x / CELL)); }
    const from = this.list(a).filter((q) => G.vis.has(Math.floor(q.z / CELL) * s.w + Math.floor(q.x / CELL))), to = this.list(b).filter((q) => !on.has(Math.floor(q.z / CELL) * b.s!.w + Math.floor(q.x / CELL))), up = (T.ty ?? 0) / 100;
    for (const q of from) { const [x, z] = at(q.x, q.z); to.push({ ...q, x, z, yaw: q.yaw + (T.k * Math.PI) / 2, y: q.y.map((v) => v + up), sx: rotVX(T.k, q.sx, q.sz), sz: rotVZ(T.k, q.sx, q.sz) }); } this.by.set(b.id, to);
  }

  /** SOLE numbers for each that is in view, see VS_SOLE */
  data(): Float32Array | null {
    const G = this.G, s = G.cur.s!, l = this.list(); if (!l.length) return null; const o: number[] = [];
    for (const q of l) {
      if (!s.tile && !G.vis.has(this.cell(q.x, q.z))) continue; let k = q.deep; if (q.on === WET) k *= clamp(1.15 - (G.time - q.t) / this.dries(q), 0, 1); if (k <= 0.01) continue; const melt = q.on === SLUSH ? clamp((G.time - q.t) / 75 - 0.1, 0, 1) : 0;
      o.push(q.x, q.z, Math.sin(q.yaw), Math.cos(q.yaw), q.y[0], q.y[1], q.y[2], q.y[3], q.bare, q.on, k, q.seed, q.on === SLUSH ? melt : q.d, q.sx, q.sz, q.top, q.light[0], q.light[1], q.light[2], q.size * q.side);
    }
    return o.length ? new Float32Array(o) : null;
  }
  private dries(q: Sole): number { return 24 + 26 * q.deep; }

  // ------------------------------------------------------------------ somebody else
  /** the way they go: out of the water, over to the player's way, and then along beside it. s: how far. Then: which way they look there */
  private walk(o: Other): [number, number][] {
    const w = this.way, l: [number, number][] = [o.from]; for (let i = o.join; i < w.length; i++) { const a = w[Math.max(0, i - 2)], b = w[Math.min(w.length - 1, i + 2)], dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz) || 1; l.push([w[i][0] - (dz / n) * 0.66 * o.left, w[i][1] + (dx / n) * 0.66 * o.left]); } return l;
  }
  private foots(l: [number, number][], at: number, o: Other): { x: number; z: number; yaw: number } { const [x, z] = along(l, at), [x1, z1] = along(l, Math.min(long(l), at + 0.25)), [x0, z0] = along(l, Math.max(0, at - 0.25)), yaw = Math.atan2(x1 - x0, -(z1 - z0)); return { x: x + Math.cos(yaw) * 0.085 * o.side, z: z + Math.sin(yaw) * 0.085 * o.side, yaw: yaw + 0.07 * o.side }; }

  private begin(): void {
    const w = this.way; if (w.length < this.due) return; if (w.slice(-this.due).some(([x, z], i) => i < this.due - 3 && this.seen(x, z))) return;
    // they come straight out of the water, where the player was nine steps ago
    const join = Math.max(0, w.length - 10), [x, z] = w[join], e = this.sea(x, z); if (!e || e[0] > -0.7 || e[0] < -8) return; const d = -e[0] + 0.6, from: [number, number] = [x + e[1] * d, z + e[2] * d], [ax, az] = w[Math.max(0, join - 2)], [bx, bz] = w[Math.min(w.length - 1, join + 3)], left = (bx - ax) * e[2] - (bz - az) * e[1] > 0 ? 1 : -1; if (this.seen(...from) || this.ground(x + e[1] * (d - 1.2), z + e[2] * (d - 1.2)) !== SAND) return;
    this.who = { stage: 0, at: 0.3, side: 1, left, from, join: Math.min(w.length - 1, join + 3), seen: 0, mark: this.n, next: 0, rest: false };
  }
  private along(o: Other, dt: number): void {
    const G = this.G, P = G.P, l = this.walk(o), end = long(l) - (P.speed > 0.3 ? 1.35 : 1.0); o.next -= dt; let guard = 0;
    while (o.at + 0.62 < end && guard++ < 40) { // whoever is far behind has walked a little faster, while nobody was looking
      const far = end - o.at > 3; if (!far && o.next > 0) break; const at = o.at + this.r.range(0.58, 0.66), f = this.foots(l, at, o); if (this.seen(f.x, f.z)) break; o.at = at; o.side = -o.side; o.rest = false; const g = this.ground(f.x, f.z); if (g === SAND) this.put(f.x, f.z, f.yaw, -o.side, SAND, { bare: 1, who: 1, size: 0.97, deep: 1.1 }); if (!far) { o.next = 0.36; if (Math.hypot(f.x - P.x, f.z - P.z) < 5) this.heard.push({ x: f.x, y: P.y, z: f.z, k: 0.22 }); }
    }
    if (!o.rest && this.still > 0.55 && end - o.at < 1.3) { const f = this.foots(l, o.at + 0.06, o); if (!this.seen(f.x, f.z) && this.ground(f.x, f.z) === SAND) { o.rest = true; o.side = -o.side; this.put(f.x, f.z, f.yaw, -o.side, SAND, { bare: 1, who: 1, size: 0.97, deep: 1.1 }); this.heard.push({ x: f.x, y: P.y, z: f.z, k: 0.8 }); } } // it takes one more than you did
  }
  /** the player's own track, from there on, as soon as nobody looks */
  private turn(o: Other): void { const P = this.G.P; for (const q of this.list()) if (!q.who && q.on === SAND && q.n > o.mark + 3 && Math.hypot(q.x - P.x, q.z - P.z) > 0.9 && !this.seen(q.x, q.z)) { q.bare = 1; q.who = 1; q.deep = 1.55; q.size = 1.04; } }

  /** somebody stands next to them and looks at the sea as well */
  private beside(): void {
    if (this.stood || (this.who && this.who.stage < 2) || this.still < lerp(16, 8, this.dial)) return; const P = this.G.P, e = this.sea(P.x, P.z); if (!e || e[0] > -0.5 || e[0] < -9) return; const out = Math.atan2(e[1], -e[2]); if (Math.abs(wrapPi(P.yaw - out)) > 0.8) return;
    for (const s of this.r.chance(0.5) ? [1, -1] : [-1, 1]) { const l = [-1, 1].map((k) => { const a = s * 0.78 + k * 0.095; return { x: P.x + Math.cos(out) * a - Math.sin(out) * 0.06, z: P.z + Math.sin(out) * a + Math.cos(out) * 0.06, k }; }); if (l.some((q) => this.seen(q.x, q.z, P.y, 1.3) || this.ground(q.x, q.z) !== SAND)) continue; for (const q of l) this.put(q.x, q.z, out + q.k * 0.1, q.k, SAND, { bare: 1, who: 2, size: 0.97, deep: 1.35 }); this.heard.push({ x: l[0].x, y: P.y, z: l[0].z, k: 0.5 }); this.stood = [P.x, P.z]; return; }
  }

  /** out of a pool, across the floor, and into a wall. It has not dried yet */
  private fresh(): void {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, o = this.pool; if (o.place !== p.id) { this.pool = { place: p.id, t: G.time + this.r.range(2, 7), done: !this.r.chance(lerp(0.16, 0.42, this.dial)), l: [] }; return; }
    if (o.done || G.time < o.t || !p.g!.b.way || s.tile) return; o.t = G.time + 1.3; if (!s.rooms.some((R) => R.hall?.kind === 'bath')) { o.done = true; return; } const edge: number[] = [];
    for (let c = 0; c < s.open.length; c++) { if (!s.open[c] || s.wet[c] || s.tilt[c]) continue; const X = c % s.w, Z = (c / s.w) | 0, d = Math.hypot((X + 0.5) * CELL - P.x, (Z + 0.5) * CELL - P.z); if (d > 16 || d < 4) continue; if ([0, 1, 2, 3].some((k) => { const n = c + DX[k] + DZ[k] * s.w; return s.open[n] && s.wet[n] && s.room[n] === s.room[c] && s.floorH[c] - s.floorH[n] > 25; })) edge.push(c); }
    if (!edge.length) return; for (let i = 0; i < 5; i++) {
      const c = this.r.pick(edge), x0 = ((c % s.w) + 0.5) * CELL, z0 = (((c / s.w) | 0) + 0.5) * CELL; if (this.seen(x0, z0)) continue; const f = spread(p, x0, z0, 11, (n) => !s.wet[n] && !s.tilt[n] && s.floorH[n] === s.floorH[c]), k = f.list.filter((q) => f.far[q] / 50 > 3.5 && f.far[q] / 50 < 10); if (k.length < 10) continue;
      // the ones that end right in front of a wall
      const ends = k.filter((q) => { const x = ((q % f.w) + 0.5) * GRAIN, z = (((q / f.w) | 0) + 0.5) * GRAIN; return [0, 1, 2, 3].some((d) => { const n = this.cell(x + DX[d] * 0.5, z + DZ[d] * 0.5); return n < 0 || !s.open[n]; }); }); if (!ends.length) continue; const l = route(p, f, this.r.pick(ends)); if (l.length < 2) continue;
      const [ex, ez] = l[l.length - 1], d = [0, 1, 2, 3].find((d) => { const n = this.cell(ex + DX[d] * 0.5, ez + DZ[d] * 0.5); return n < 0 || !s.open[n]; })!; l.push([ex + DX[d] * 0.34, ez + DZ[d] * 0.34]); const n = long(l), g = { side: 1 } as Other, at: { x: number; z: number; yaw: number; side: number; k: number }[] = [];
      for (let a = 0.1; a < n; a += this.r.range(0.56, 0.66)) { at.push({ ...this.foots(l, a, g), side: g.side, k: lerp(1, 0.45, a / n) }); g.side = -g.side; } if (at.some((q) => this.seen(q.x, q.z, s.floorH[c] / 100, 1.2))) continue; for (const q of at) { const e = this.put(q.x, q.z, q.yaw, q.side, WET, { bare: 1, who: 3, size: 0.97, deep: q.k, t: 1e9 }); if (e) o.l.push(e); } o.done = true; return;
    }
  }

  /** the last one in the row has got up and gone in. Nothing leads back out */
  private gone(): void {
    const G = this.G, p = G.cur, s = p.s!, o = this.left; if (o.place !== p.id) this.left = { place: p.id, t: 0, done: !!s.tile || !s.props.some((q) => q.type === 'sunbather' && q.p.v === 9) || this.list().some((q) => q.who === 4) }; if (this.left.done || G.time < this.left.t) return; this.left.t = G.time + 0.7;
    const w = s.props.find((q) => q.type === 'sunbather' && q.p.v === 9)!; let yaw = (w.yaw * Math.PI) / 180, x = w.x + Math.sin(yaw) * 1.14, z = w.z - Math.cos(yaw) * 1.14, side = 1; const at: { x: number; z: number; yaw: number; side: number }[] = [];
    for (let i = 0; i < 16; i++) { const e = this.sea(x, z); if (!e || e[0] > 0.5 || this.ground(x, z) !== SAND) break; yaw += wrapPi(Math.atan2(e[1], -e[2]) - yaw) * 0.3; at.push({ x: x + Math.cos(yaw) * 0.085 * side, z: z + Math.sin(yaw) * 0.085 * side, yaw: yaw + 0.07 * side, side }); x += Math.sin(yaw) * 0.63; z -= Math.cos(yaw) * 0.63; side = -side; }
    if (at.length && at.some((q) => this.seen(q.x, q.z, 0, 1.2))) return; for (const q of at) this.put(q.x, q.z, q.yaw, q.side, SAND, { bare: 1, who: 4, size: 0.98, deep: 1.25 }); this.left.done = true;
  }

  update(dt: number): void {
    const G = this.G, P = G.P, l = this.list(), [edge] = surf(G.time); const n = Math.floor(P.gait / Math.PI); if (n !== this.foot) { this.foot = n; if (P.speed > 0.25) this.step(n); } this.still = P.speed < 0.15 ? this.still + dt : 0; if (this.stood && Math.hypot(P.x - this.stood[0], P.z - this.stood[1]) > 6) this.stood = null;
    for (let i = l.length - 1; i >= 0; i--) { const q = l[i]; if (q.on === SAND) { if (q.d > -3) { q.top = Math.max(q.top, edge); if (q.top + q.d > 1.1) l.splice(i, 1); } } else if ((q.on === WET && G.time - q.t > this.dries(q) * 1.2) || (q.on === SLUSH && G.time - q.t > 140)) l.splice(i, 1); }
    // who has been seen, and for how long
    let two = 0, by = 0, wet = 0, in_ = 0, old = 0, own = 0, up = 0; for (const q of l) { if (!q.who || Math.hypot(q.x - P.x, q.z - P.z) > 11) continue; if (!this.seen(q.x, q.z, q.y[0], 0.92)) continue; if (q.who === 1) two++; else if (q.who === 7) own++; else if (q.who === 8) up++; else if (q.who === 2) by++; else if (q.who === 4) in_++; else if (q.who === 5) old++; else if (q.who === 3) { wet++; if (q.t > 1e8) for (const e of this.pool.l) e.t = G.time - this.r.range(0, 5); } }
    if (own > 3 && !G.upside.on) this.met.above += dt; if (up > 3) this.met.track += dt; if (by > 1) this.met.by += dt; if (in_ > 3) this.met.gone += dt; if (old > 3) this.met.old += dt; this.gone(); if (wet > 3) this.met.fresh += dt; const o = this.who, beach = G.room()?.hall?.kind === 'beach';
    if (!beach) { this.who = null; this.way = []; this.fresh(); return; }
    if (!o) { this.begin(); this.beside(); return; } if (two > 3) { o.seen += dt; if (o.stage === 0) { this.met.two += dt; o.mark = this.n; } else this.met.one += dt; }
    if (o.stage === 0) { this.along(o, dt); if (o.seen > 0.8 && this.n - o.mark > 7 && two < 1) { o.stage = 1; o.seen = 0; } return; }
    if (o.stage === 1) { this.turn(o); if (o.seen > 1.1 && two < 1) { o.stage = 2; o.mark = this.n; } return; } this.beside(); if (this.n - o.mark > 40) { this.who = null; this.way = []; this.due = Math.round(lerp(110, 45, this.dial) * this.r.range(0.7, 1.4)); }
  }
}
