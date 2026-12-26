/**
 * THE SAME AGAIN, ONE STOREY FURTHER DOWN (world/deep.ts). What is seen through an opening in the floor is this place, from where one would stand if one were a storey higher up in it: so it is drawn once more for each storey
 * that is in view, and whoever is at the edge up here is at the edge down there as well, on the other side. Whoever falls has their head in the ceiling of the next one when they are put back up: it is the same ceiling.
 *
 * What falls does not get anywhere either. A ball that has been kicked in comes out of the ceiling, again and again, until it catches the edge and has had enough. A chair that has been pushed in never does.
 * And there is the version in which one is down there oneself (rev 2). That one does what one does. Until one has looked at them for too long.
 */
import { DX, DZ, IDENT, Iso, isoInv, isoMul, isoPX, isoPZ, rotVX, rotVZ } from '../core/iso.ts';
import { V3, clamp, lerp, wrapPi } from '../core/math.ts';
import { Quat, STILL, qaxis, qturn } from '../core/quat.ts';
import { RNG } from '../core/rng.ts';
import type { Body, GpuSheet, Level, Moves, Pose, Turn } from '../render/renderer.ts';
import { Deep as Down, FASTEST, hollow, storeys } from '../world/deep.ts';
import { isDay } from '../world/mats.ts';
import { CELL, EDGE_HI, EDGE_LO, E_DOOR, HALF, isOpen, ledge, sideKind } from '../world/sheet.ts';
import type { PropInst } from '../world/sheet.ts';
import { reaches, through } from '../world/through.ts';
import type { VisibleSet } from '../world/visible.ts';
import { Brink } from './brink.ts';
import { Chain, Mouth } from './chain.ts';
import type { Game } from './game.ts';
import { sees } from './look.ts';
import type { Place } from './world.ts';

/** so many storeys up and down. What is further away than that is lost in the haze. And so many of them have somebody in them */
const MOST = 22, PEOPLE = 9;
/** how far something may stick out of the ceiling before there is anything else to be seen up there (m) */
const OUT = 0.6;
/** how far above or below the edge of a floor one is on the other side of it (m) */
const PAST = 0.1;
const G0 = 9.8, /** the middle of a chair above its feet, how large it is for whoever walks into it, and how fast it can be pushed */ CHAIR = 0.45, WIDE = 0.21, SLIDES = 0.95;
interface Shaft extends Mouth { /** what is loose in here */ ball: Loose | null; chair: Loose | null; rev: number }
interface Loose { /** which of the meshes, and which of them is its shadow */ i: number; shade: number; p: PropInst; R: number }
/** where it is, how fast it goes, which way round it is compared to how it has been built, and how it turns (rad/s). how: 0 it lies or stands there, 1 it is going over the edge, 2 it falls. deep: how many storeys it has fallen. lit: how much of the light it is in is that of where it is now */
interface Thing { at: V3; v: V3; q: Quat; w: V3; how: 0 | 1 | 2; deep: number; lit: number; /** while it goes over: about which point of the edge, which way, how far already and how fast, and where it was */ tip?: { x: number; z: number; ux: number; uz: number; a: number; va: number; back: number; q: Quat } }
interface State { place: number; ball: Thing | null; chair: Thing | null; /** whoever is down there. 0 does what they do, 1 looks at them, 2 is not there any more. For how long they have been looked at, and for how long they have not */ who: 0 | 1 | 2; gaze: number; off: number; t: number; as: Body | null; /** on which storey they were themselves when that one stopped: there is nobody on that one */ from: number; scrape: number }
export interface Heard { k: 'bounce' | 'edge' | 'scrape' | 'tips' | 'past'; x: number; y: number; z: number; v: number }

export class Deep {
  dial = 0.5; heard: Heard[] = [];
  /** how many storeys further down they are than when they came in, and how many of them without touching the ground */ storey = 0; run = 0;
  /** how often they have fallen in, how many storeys at a time at most, how often they got out again. How often the ball has gone in and has come back, and the chair has gone in. For how long they have watched that fall, and have fallen beside it. Whether whoever is down there has looked up. And where it goes through all of them: how often they have got out somewhere else, how many different places they have come past on the way at most, and whether they have fallen out of the sky, and past where they had come from. And where there are stairs: on how many other floors they have got off them */ met = { in: 0, most: 0, out: 0, ball: 0, back: 0, chair: 0, falls: 0, beside: 0, up: 0, sunk: 0, floors: 0, sky: 0, round: 0, floor: 0 };
  private r: RNG; private shafts = new WeakMap<GpuSheet, Shaft | null>(); private at: State | null = null; /** where these storeys have been counted */ private place = -1;
  /** what is below and above, where that is somewhere else */ readonly chain: Chain; /** and who else looks into it there */ readonly brink: Brink; /** where they have fallen in, and what they have come past since */ private from: Place | null = null; private past1 = new Set<number>(); /** where they have stepped on the stairs, and how far up they have come since (m) */ private foot: Place | null = null; private rose = 0;
  /** how much a floor shines. None does while they fall past it: what is further down is seen without anything in it */ shine = 1;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); this.chain = new Chain(G, new RNG(seed + 500), (g) => this.shaft(g)); this.brink = new Brink(G, new RNG(seed + 900), this.chain, (p) => (p.g ? this.shaft(p.g) : null)); }

  private shaft(g: GpuSheet): Shaft | null {
    let o = this.shafts.get(g); if (o !== undefined) return o; const s = g.b.sheet, w = through(s); o = null;
    if (w) {
      const find = (type: string, k: number, R: number): Loose | null => { const at = (f: (p: PropInst) => boolean): number => g.b.propMeshes.findIndex((m) => f(s.props[m.prop])), i = at((p) => p.type === type && !p.p.rad); return i < 0 ? null : { i, shade: at((p) => p.type === 'floorshade' && p.p.for === k), p: s.props[g.b.propMeshes[i].prop], R }; };
      const end = (up: number): number => g.b.propMeshes.findIndex((m) => s.props[m.prop].type === 'shaftend' && Number(s.props[m.prop].p.up ?? 0) === up); o = { ...w, ends: [end(0), end(1)], ball: find('kickball', 2, 0.14), chair: find('adrop', 1, WIDE), rev: Number(s.tags.rev ?? 0) % 1000 };
    }
    this.shafts.set(g, o); return o;
  }
  /** can they see into it? Then there is more in the picture than this place, and nobody is moved */
  get open(): boolean { const G = this.G, g = G.cur.g, o = g ? this.shaft(g) : null; return !!o && o.cells.some((c) => G.vis.has(c)); }
  private here(): State | null { return this.at?.place === this.G.cur.id ? this.at : null; }
  private begin(o: Shaft): State {
    const lies = (l: Loose | null, falls = false): Thing | null => l && { at: [l.p.x, l.p.y, l.p.z], v: [0, falls ? -FASTEST : 0, 0], q: STILL, w: falls ? [this.r.range(0.7, 1.1), this.r.range(-0.6, 0.6), this.r.range(-0.8, 0.8)] : [0, 0, 0], how: falls ? 2 : 0, deep: 0, lit: falls ? 1 : 0 };
    return { place: this.G.cur.id, ball: lies(o.ball), chair: lies(o.chair, !!o.chair && o.chair.shade < 0), who: 0, gaze: 0, off: 0, t: 0, as: null, from: 0, scrape: 0 };
  }

  /** whoever is there as well, n storeys further down */
  private folk(o: Shaft, n: number): Body[] {
    const q = this.here(); if (o.rev !== 2 || Math.abs(n) > PEOPLE || q?.who === 2) return []; const you = this.G.others.you(); if (!q || !q.as) return n ? [you] : [];
    if (this.storey + n === q.from) return []; const T = storeys(this.G.cur.s!.deep!.T, n), P = this.G.P, x = isoPX(T, P.camX / CELL, P.camZ / CELL) * CELL, z = isoPZ(T, P.camX / CELL, P.camZ / CELL) * CELL, y = P.eye + (T.ty ?? 0) / 100, b = q.as, dx = x - b.x, dz = z - b.z, k = clamp(q.t / 1.6, 0, 1), e = k * k * (3 - 2 * k);
    return [{ ...b, nod: lerp(b.nod ?? 0, clamp(Math.atan2(y - b.y - 1.62, Math.hypot(dx, dz)), -1.2, 1.05), e), turn: clamp(wrapPi(Math.atan2(dx, -dz) - b.yaw), -1.15, 1.15) * e }];
  }
  /** and those on this very storey: whoever has fallen past them meets them again on every one */
  shown(): Body[] { const { cur, P } = this.G, o = cur.g ? this.shaft(cur.g) : null, D = cur.s!.deep, eye = { x: P.camX, y: P.eye, z: P.camZ }; return !o ? [] : D!.tier ? this.G.tiers.folk(cur, IDENT, eye) : D!.chain ? this.brink.folk(cur, eye) : this.folk(o, 0); }

  /** every other storey that is in the picture, the nearest ones first */
  levels(q: Pose, vis: VisibleSet | null, move?: Moves): Level[] {
    const G = this.G, g = G.cur.g!, D = g.b.sheet.deep, o = D ? this.shaft(g) : null; if (!D || !o || (vis && !o.cells.some((c) => vis.has(c)))) return [];
    if (D.chain) return this.chain.levels(q, G.tanV, G.aspect, move, (p, eye, T) => (D.tier ? G.tiers.folk(p, T, eye) : this.brink.folk(p, eye)));
    /** whoever falls with them has their feet in the next one already, or their head still in the last */ const own = o.rev === 2; return this.stack(o, D, G.cur.free, q, G.tanV, G.aspect, MOST, Math.max(OUT, own ? G.P.y + 1.85 * G.P.size - D.high + D.thick : 0), Math.max(OUT, own ? 0.1 - G.P.y - D.thick : 0), (n) => this.folk(o, n), move);
  }
  /** the same for a picture that a camera takes of such a place. It does not see very far, and nobody */
  taken(g: GpuSheet, free: Iso, q: Pose, vis: VisibleSet | null | undefined, tan: number, aspect: number): Level[] | undefined {
    const D = g.b.sheet.deep, o = D && !D.chain ? this.shaft(g) : null; return D && o && (!vis || o.cells.some((c) => vis.has(c))) ? this.stack(o, D, free, q, tan, aspect, 4, OUT, OUT, () => []) : undefined;
  }
  private stack(o: Shaft, D: Down, free: Iso, q: Pose, tan: number, aspect: number, most: number, low: number, high: number, folk: (n: number) => Body[], move?: Moves): Level[] {
    const l: Level[] = [], [down, up] = reaches(o, D, q, tan, aspect);
    for (const [way, by, out] of [[1, down, low], [-1, up, high]]) for (let i = 1; i <= most && by > (i - 1) * D.high - out; i++) {
      const T = storeys(D.T, way * i); l.push({ pose: { x: isoPX(T, q.x / CELL, q.z / CELL) * CELL, y: q.y + (T.ty ?? 0) / 100, z: isoPZ(T, q.x / CELL, q.z / CELL) * CELL, yaw: wrapPi(q.yaw + (T.k * Math.PI) / 2), pitch: q.pitch, roll: q.roll }, free: isoMul(free, isoInv(T)), vis: i < 3 ? o.wide : o.near, folk: folk(way * i), move, cut: way > 0 ? [0, -1, 0, D.high] : [0, 1, 0, D.thick] });
    }
    return l;
  }

  /** On the stairs (world/tier.ts): whoever has their eyes above the next floor, or below this one, is in there already. A little further than that, or it would go back and forth for whoever stops there */
  private climb(): void { const G = this.G, P = G.P; for (let i = 0; i < 3 && hollow(G.cur.s!, G.cell); i++) { const way = P.eye < -PAST ? 1 : P.eye > G.cur.s!.deep!.high + PAST ? -1 : 0; if (!way) return; G.see(); const q = this.chain.first(way); G.swap(q.p, q.T, 'deep'); } }
  /** it is dark, and when the light goes on again they are n floors further down (below 0: up), at x, z there. Nobody has taken any stairs */
  carry(n: number, x: number, z: number, yaw: number, pitch: number): void { const G = this.G, a = G.cur, was = G.proof; G.proof = false; /* there is nothing to be compared */ for (let i = 0; i < Math.abs(n); i++) { const q = this.chain.first(n > 0 ? 1 : -1); G.swap(q.p, q.T, 'deep'); } this.foot = null; G.P.place(x, z, yaw, 0, pitch); G.see(); G.climbed(a, G.cur, n < 0); G.proof = was; }
  /** they are on the stairs */ get climbs(): boolean { const s = this.G.cur.s!; return !!s.deep?.tier && hollow(s, this.G.cell); }
  /** right after they have moved: whoever has fallen so far that their eyes are below the floor is up here again */
  fall(): void {
    const G = this.G, P = G.P; let D = G.cur.s!.deep; if (this.place !== G.cur.id) { this.place = G.cur.id; this.storey = this.run = 0; } if (!D) { this.foot = null; return; } if (D.tier) { this.climb(); const a = this.foot, b = G.cur; if (a && P.grounded && !this.climbs) { this.foot = null; if (a !== b) { this.met.floor++; G.climbed(a, b, this.rose > 0); } } return; } if (P.grounded) { if (this.run) { this.met.out++; const a = this.from; if (a && a !== G.cur) { this.met.sunk++; G.sunk(a, G.cur, this.run); } } this.run = 0; }
    while (P.y < 0 && P.eye < 0 && hollow(G.cur.s!, G.cell)) { G.see(); const q = D!.chain ? this.chain.first() : null; G.swap(q?.p ?? G.cur, q?.T ?? D!.T, 'deep'); D = G.cur.s!.deep; }
  }
  /** that was one more. left: what was not in its place where they come from */
  next(a: Place, b: Place, T: Iso, left?: Moves): void {
    if (b.s!.deep?.tier) { if (!this.foot) { this.foot = a; this.rose = 0; } this.rose -= (T.ty ?? 0) / 100; this.chain.next(a, b, T, left); this.G.tiers.carried(T); this.place = b.id; return; } this.storey++; if (!this.run++) { this.met.in++; this.from = a; this.past1.clear(); this.past1.add(a.id); } this.met.most = Math.max(this.met.most, this.run); const s = b.s!; if (!s.deep?.chain) return;
    this.chain.next(a, b, T, left); this.place = b.id; if (b === this.from && this.past1.size > 2) this.met.round++; this.past1.add(b.id); this.met.floors = Math.max(this.met.floors, this.past1.size); const o = b.g ? this.shaft(b.g) : null, c = o ? o.cells[0] - 1 : -1; if (c >= 0 && isDay(s.cMat[c])) this.met.sky++;
  }
  /** nothing holds them */ get falls(): boolean { const G = this.G, g = G.cur.g, o = g ? this.shaft(g) : null; return !!o && !G.P.grounded && (this.run > 0 || this.over(o, G.P.x, G.P.z) > 0); }
  /** how much of the light is on where they are */ get light(): number { return this.G.cur.s?.deep?.chain ? this.chain.light : 1; } get ends(): Moves | undefined { return this.G.cur.s?.deep?.chain ? this.chain.ends : undefined; }

  /** is something not where it has been built, and could they see that? */
  inTheWay(): boolean {
    if (this.brink.inTheWay()) return true; const q = this.here(), g = this.G.cur.g, o = g ? this.shaft(g) : null; if (!q || !o) return false;
    for (const [l, t] of [[o.ball, q.ball], [o.chair, q.chair]] as const) if (l && t && (t.how || Math.hypot(t.at[0] - l.p.x, t.at[2] - l.p.z) > 0.02) && (sees(this.G, l.p.x, l.p.z, 0.35) || sees(this.G, t.at[0], t.at[2], 0.35))) return true; return false;
  }
  moved(T: Iso, a: Place, b: Place): void { if (a !== b && a.s?.deep?.chain && b.s?.deep?.chain && !T.k && !T.tx && !T.tz && this.place === a.id) { this.chain.stays(a, b); this.brink.stays(a, b); this.place = b.id; } const q = this.at, x = a.spec.attractor, y = b.spec.attractor; if (q && a !== b && a.s?.deep && x && x.id === y?.id && x.rev === y.rev && !T.k && !T.tx && !T.tz) q.place = b.id; else if (a !== b) this.at = null; }
  moves(g: GpuSheet): Moves | undefined {
    const q = this.here(), o = this.G.cur.g === g ? this.shaft(g) : null; if (!q || !o) return undefined; const m: Moves = new Map(), L = this.glow(o);
    for (const [l, t] of [[o.ball, q.ball], [o.chair, q.chair]] as const) {
      if (!l || !t) continue; const dx = t.at[0] - l.p.x, dy = t.at[1] - l.p.y, dz = t.at[2] - l.p.z, [axis, a] = qaxis(t.q); if (!t.how && !a && Math.hypot(dx, dy, dz) < 1e-4) continue;
      const D = this.G.cur.s!.deep!, y = t.at[1], k = 1 - 0.62 * clamp(1.6 - Math.abs(y + D.thick / 2) / 0.2, 0, 1) * (this.over(o, t.at[0], t.at[2]) > 0 ? 1 : 0), light = t.lit > 0 ? [...(t.how ? L : this.G.others.light(t.at[0], t.at[2])).map((v) => v * k), t.lit] : undefined;
      m.set(l.i, { pin: [l.p.x, l.p.y, l.p.z], axis, hop: [dx, dy, dz], a: [a], all: true, whole: true, light } as Turn); if (l.shade >= 0) m.set(l.shade, t.how || t.at[1] > l.p.y + 0.35 || this.over(o, t.at[0], t.at[2]) > -0.05 ? null : [dx, dz]);
    }
    return m.size ? m : undefined;
  }
  /** how bright it is around it */
  private glow(o: Shaft): number[] { const [a, b, c, d] = o.box, x = (a + c) / 2, z = (b + d) / 2, l = [[a - 0.5, z], [c + 0.5, z], [x, b - 0.5], [x, d + 0.5]].map(([p, q]) => this.G.others.light(p, q)); return [0, 1, 2].map((k) => (l[0][k] + l[1][k] + l[2][k] + l[3][k]) / 4); }

  /** how far inside the opening that is. Below 0: how far from it */
  private over(o: Shaft, x: number, z: number): number { const [a, b, c, d] = o.box, m = Math.min(x - a, c - x, z - b, d - z); return m >= 0 ? m : -Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d)); }
  /** what something round stands against in here, that is not the opening: which way it has to go, and how far */
  private against(x: number, z: number, y: number, R: number): V3[] {
    const s = this.G.cur.s!, b = this.G.cur.g!.b, X = Math.floor(x / CELL), Z = Math.floor(z / CELL), l: V3[] = []; if (!isOpen(s, X, Z)) return l; const c = Z * s.w + X, u = x - X * CELL, v = z - Z * CELL, H = s.deep!.high * 100;
    for (let d = 0; d < 4; d++) {
      const D = [v, CELL - u, CELL - v, u][d], k = sideKind(s, X, Z, d), side = (d & 1 ? v : u) - CELL / 2, n = c + DX[d] + DZ[d] * s.w, hole = hollow(s, c) || (isOpen(s, X + DX[d], Z + DZ[d]) && hollow(s, n));
      if (hole || D >= HALF + R) continue; const free = isOpen(s, X + DX[d], Z + DZ[d]) && EDGE_LO[k] <= 0 && Math.min(EDGE_HI[k], H) > (y + R) * 100 && Math.abs(ledge(s, c, d)) < 3 && !s.tilt[n] && !s.wet[n] && (k !== E_DOOR || Math.abs(side) < 0.52 - R); if (!free) l.push([-DX[d], -DZ[d], HALF + R - D]);
    }
    for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) {
      const o = b.col[b.colList[i]]; if (o.y0 > y + R * 0.7 || o.y1 < y - R * 0.7) continue; const a = (o.yaw * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), rx = x - o.x, rz = z - o.z; if (o.t === 1) { const d = Math.hypot(rx, rz); if (d < o.hx + R && d > 1e-5) l.push([rx / d, rz / d, o.hx + R - d]); continue; }
      const lx = rx * cs + rz * sn, lz = -rx * sn + rz * cs, dx = lx - clamp(lx, -o.hx, o.hx), dz = lz - clamp(lz, -o.hz, o.hz), d = Math.hypot(dx, dz); if (d >= R || d < 1e-5) continue; l.push([(dx * cs - dz * sn) / d, (dx * sn + dz * cs) / d, R - d]);
    }
    return l;
  }
  private say(k: Heard['k'], p: ArrayLike<number>, v = 1): void { if (this.heard.length < 6) this.heard.push({ k, x: p[0], y: p[1], z: p[2], v }); }
  /** it is where it was, one storey further up */
  private again(t: Thing, D: Down): void { const T = D.T, x = t.at[0] / CELL, z = t.at[2] / CELL; t.at = [isoPX(T, x, z) * CELL, t.at[1] + (T.ty ?? 0) / 100, isoPZ(T, x, z) * CELL]; t.v = [rotVX(T.k, t.v[0], t.v[2]), t.v[1], rotVZ(T.k, t.v[0], t.v[2])]; t.w = [rotVX(T.k, t.w[0], t.w[2]), t.w[1], rotVZ(T.k, t.w[0], t.w[2])]; t.q = qturn(t.q, 0, (-T.k * Math.PI) / 2, 0); t.deep++; }

  private ball(o: Shaft, t: Thing, chair: Thing | null, dt: number): void {
    const P = this.G.P, D = this.G.cur.s!.deep!, R = o.ball!.R, n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n, r = this.r, was = t.at[1];
    if (!t.how && !t.v[0] && !t.v[2] && Math.hypot(t.at[0] - P.x, t.at[2] - P.z) > 0.28 + R) return;
    for (let i = 0; i < n; i++) {
      const p = t.at, v = t.v, hit = (nx: number, ny: number, nz: number, deep: number, e: number): number => { p[0] += nx * deep; p[1] += ny * deep; p[2] += nz * deep; const s = v[0] * nx + v[1] * ny + v[2] * nz; if (s >= 0) return 0; const k = s < -0.5 ? 1 + e : 1; v[0] -= k * s * nx; v[1] -= k * s * ny; v[2] -= k * s * nz; return -s; };
      v[1] = Math.max(v[1] - G0 * h, -FASTEST); for (let k = 0; k < 3; k++) p[k] += v[k] * h; let floor = false; const inside = this.over(o, p[0], p[2]);
      // the floor and the ceiling, or the edges of them
      for (const [y0, y1] of [[-D.thick, 0], [D.high - D.thick, D.high]]) {
        if (inside <= 0) { if (p[1] > (y0 + y1) / 2) { if (p[1] < y1 + R) { const a = hit(0, 1, 0, y1 + R - p[1], 0.52); floor = true; if (a > 0.5) this.say('bounce', p, a); } } else if (p[1] > y0 - R) hit(0, -1, 0, p[1] + R - y0, 0.3); continue; }
        const [a, b, c, d] = o.box, dy = p[1] - clamp(p[1], y0, y1); for (const [nx, nz, e] of [[1, 0, p[0] - a], [-1, 0, c - p[0]], [0, 1, p[2] - b], [0, -1, d - p[2]]]) {
          const l = Math.hypot(e, dy); if (l >= R) continue; const w = l > 1e-4 ? [(nx * e) / l, dy / l, (nz * e) / l] : [nx, 0, nz], a0 = hit(w[0], w[1], w[2], R - l, 0.45); if (a0 > 0.6) this.say('edge', p, a0);
          // it has had enough
          if (t.deep > 1 && y1 === 0 && dy > 0 && r.chance(t.deep > 12 ? 1 : 0.45)) { const f = r.range(0.7, 1.5); v[0] = -nx * f + v[0] * Math.abs(nz) * 0.5; v[2] = -nz * f + v[2] * Math.abs(nx) * 0.5; v[1] = r.range(1.5, 2.6); p[1] += 0.02; }
        }
      }
      if (t.deep > 12 && inside > 0) { const [a, b, c, d] = o.box, x = p[0] - (a + c) / 2, z = p[2] - (b + d) / 2; if (Math.abs(x) > Math.abs(z)) v[0] += Math.sign(x) * h * 1.5; else v[2] += Math.sign(z || 1) * h * 1.5; }
      for (const [nx, nz, d] of this.against(p[0], p[2], p[1], R)) if (hit(nx, 0, nz, d, 0.6) > 0.7) this.say('bounce', p, 1.2);
      if (chair && !chair.how && p[1] < 0.6) { const dx = p[0] - chair.at[0], dz = p[2] - chair.at[2], d = Math.hypot(dx, dz); if (d < WIDE + R && d > 1e-4) if (hit(dx / d, 0, dz / d, WIDE + R - d, 0.4) > 0.7) this.say('edge', p, 1); }
      { const dx = p[0] - P.x, dz = p[2] - P.z, d = Math.hypot(dx, dz), w = 0.24 + R; if (d < w && d > 1e-4 && p[1] + R > P.y && p[1] - R < P.y + 1.6) { const nx = dx / d, nz = dz / d, s = (v[0] - P.vx) * nx + (v[2] - P.vz) * nz; p[0] += nx * Math.min(w - d, 0.03); p[2] += nz * Math.min(w - d, 0.03); if (s < 0) { v[0] -= 1.4 * s * nx; v[2] -= 1.4 * s * nz; if (-s > 1.2 && floor) { v[1] += Math.min(1.6, -s * 0.3); this.say('bounce', p, 0.9); } } } }
      if (floor) { if (Math.abs(v[1]) < 0.45) v[1] = 0; const s = Math.hypot(v[0], v[2]), k = s > 1e-6 ? Math.max(0, s * Math.exp(-0.5 * h) - 0.24 * h) / s : 0; v[0] *= k; v[2] *= k; t.w = [v[2] / R, 0, -v[0] / R]; } t.q = qturn(t.q, t.w[0] * h, t.w[1] * h, t.w[2] * h);
      if (floor && t.how) { t.how = 0; if (t.deep) this.met.back++; t.deep = 0; } if (inside > 0 && p[1] < 0 && !t.how) { t.how = 2; this.met.ball++; } if (p[1] < -D.thick / 2) this.again(t, D);
    }
    t.lit = Math.min(1, t.lit + dt * 3); this.past(t, was);
  }
  /** one can hear it go by */
  private past(t: Thing, was: number): void { const y = this.G.P.eye, v = (-t.v[1] + this.G.P.vy) / FASTEST; /* not if they fall as fast as it does */ if (t.how === 2 && v > 0.3 && was > y && t.at[1] <= y) this.say('past', t.at, Math.min(1, v)); }

  private chair(o: Shaft, q: State, t: Thing, dt: number): void {
    const P = this.G.P, D = this.G.cur.s!.deep!, r = this.r, p = t.at, was = p[1];
    if (t.how === 0) {
      const dx = p[0] - P.x, dz = p[2] - P.z, d = Math.hypot(dx, dz), sp = Math.hypot(...P.want); t.v = [0, 0, 0];
      if (d < 0.25 + WIDE + 0.035 && d > 1e-4 && P.y > -0.2 && sp > 0.05) {
        // whoever walks straight into it takes it along, no faster than it slides, and it comes round until it is in front of them. Otherwise they only brush against it
        const ux = P.want[0] / sp, uz = P.want[1] / sp, c = dx * ux + dz * uz, go = Math.min(sp, SLIDES), lx = dx - c * ux, lz = dz - c * uz; let x = p[0], z = p[2];
        if (c > 0.5 * d) { x += (ux * go - lx * 2.4) * dt; z += (uz * go - lz * 2.4) * dt; } else if (c > 0) { const k = Math.min(0.26 + WIDE - d, SLIDES * dt); if (k > 0) { x += (dx / d) * k; z += (dz / d) * k; } }
        for (let i = 0; i < 2; i++) for (const [a, b, e] of this.against(x, z, CHAIR, WIDE + 0.03)) { x += a * e; z += b * e; }
        const l = Math.hypot(x - p[0], z - p[2]); if (l > 1e-5) { t.q = qturn(t.q, 0, (lx * uz - lz * ux) * l * 5, 0); t.v = [(x - p[0]) / dt, 0, (z - p[2]) / dt]; p[0] = x; p[2] = z; if ((q.scrape -= dt) <= 0) { q.scrape = 0.15; this.say('scrape', [x, 0.05, z], clamp(l / dt / SLIDES, 0.2, 1)); } }
        const e = this.over(o, x, z); if (e > -0.1) { const [a, b, c, f] = o.box, m = [x - a, c - x, z - b, f - z], i = m.indexOf(Math.min(...m)), ux = [1, -1, 0, 0][i], uz = [0, 0, 1, -1][i], back = -Math.min(...m); t.how = 1; t.tip = { x: x + ux * back, z: z + uz * back, ux, uz, a: 0, va: 0.9, back, q: t.q }; this.met.chair++; this.say('tips', p); }
      }
      P.round = [...P.round, [p[0], p[2], WIDE, t.v[0], t.v[2]]]; return;
    }
    t.lit = Math.min(1, t.lit + dt * 3);
    if (t.how === 1) {
      const e = t.tip!; if (e.a < 0.7) P.round = [...P.round, [e.x - e.ux * e.back, e.z - e.uz * e.back, WIDE * (1 - e.a)]]; e.va += (13 * Math.sin(e.a - e.back / CHAIR) + 1.8) * dt; e.a += e.va * dt; const S = Math.sin(e.a), C = Math.cos(e.a), a = -e.back * C + CHAIR * S, b = e.back * S + CHAIR * C; t.at = [e.x + e.ux * a, b, e.z + e.uz * a]; t.q = qturn(e.q, e.uz * e.a, 0, -e.ux * e.a);
      if (e.a > 1.1) { t.how = 2; t.w = [e.uz * e.va, r.range(-0.4, 0.4), -e.ux * e.va]; const v = b * e.va + 0.55; t.v = [e.ux * v, -a * e.va, e.uz * v]; t.tip = undefined; } return;
    }
    const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, [a, b, c, d] = o.box, mx = (a + c) / 2, mz = (b + d) / 2, lx = (c - a) / 2 - 0.56, lz = (d - b) / 2 - 0.56;
    for (let i = 0; i < n; i++) {
      const p = t.at, v = t.v; v[1] = Math.max(v[1] - G0 * h, -FASTEST); const ex = p[0] - mx, ez = p[2] - mz, k = Math.exp(-0.7 * h); v[0] = (v[0] - Math.sign(ex) * Math.max(0, Math.abs(ex) - lx) * 22 * h) * k; v[2] = (v[2] - Math.sign(ez) * Math.max(0, Math.abs(ez) - lz) * 22 * h) * k;
      if (!P.grounded && this.over(o, P.x, P.z) > -0.2) { // it makes room for them. They are on the other side of the opening one storey further down, and as long as they do not fall as fast as it does they are on either side by turns: so it goes where it is in the way on neither
        const px = P.x - mx, pz = P.z - mz, m = Math.hypot(px, pz), e = Math.hypot(ex, ez) || 1; let qx = m > 0.15 ? -pz / m : ex / e, qz = m > 0.15 ? px / m : ez / e; if (qx * ex + qz * ez < 0) { qx = -qx; qz = -qz; } const f = Math.min(lx / Math.max(0.01, Math.abs(qx)), lz / Math.max(0.01, Math.abs(qz)));
        v[0] += ((qx * f - ex) * 40 - v[0] * 8) * h; v[2] += ((qz * f - ez) * 40 - v[2] * 8) * h;
      }
      for (let j = 0; j < 3; j++) p[j] += v[j] * h; const w = Math.hypot(...t.w); if (w > 1.3) for (let j = 0; j < 3; j++) t.w[j] *= 1 - 0.8 * h * (1 - 1.3 / w); t.q = qturn(t.q, t.w[0] * h, t.w[1] * h, t.w[2] * h); if (p[1] < -D.thick / 2) this.again(t, D);
    }
    this.past(t, was);
  }

  /** is whoever is one storey further down in the picture, or up? */
  private inView(o: Shaft, b: Body, n: number): boolean {
    const G = this.G, P = G.P; if (!this.open) return false; const T = storeys(isoInv(G.cur.s!.deep!.T), n), x = isoPX(T, b.x / CELL, b.z / CELL) * CELL, z = isoPZ(T, b.x / CELL, b.z / CELL) * CELL, y = b.y + 1.5 + (T.ty ?? 0) / 100, dx = x - P.camX, dz = z - P.camZ, dy = y - P.eye, S = Math.sin(P.yaw), C = Math.cos(P.yaw), f = dx * S - dz * C, s = dx * C + dz * S, F = f * Math.cos(P.pitch) + dy * Math.sin(P.pitch), U = dy * Math.cos(P.pitch) - f * Math.sin(P.pitch); if (F < 0.2 || Math.abs(U / F) > G.tanV * 1.1 || Math.abs(s / F) > G.tanV * G.aspect * 1.08) return false;
    if (!n) return true; const e = (n > 0 ? -0.2 : G.cur.s!.deep!.high - 0.2) - P.eye, k = e / dy, u = P.camX + dx * k, v = P.camZ + dz * k; return k > 0 && k < 1.02 && this.over(o, u, v) > -0.25;
  }
  private who(o: Shaft, q: State, dt: number): void {
    const G = this.G, P = G.P; if (q.who === 2) return; const b = q.as ?? G.others.you(), seen = [1, -1, 0].some((n) => (q.as ? this.storey + n !== q.from : n) && this.inView(o, b, n));
    if (!q.as) { q.gaze = seen && P.grounded ? q.gaze + dt : Math.max(0, q.gaze - dt * 0.5); q.t = P.speed < 0.05 ? q.t + dt : 0; if (q.gaze > lerp(9, 5, this.dial) && q.t > 0.9) { q.as = { ...b, step: 0 }; q.from = this.storey; q.t = 0; q.who = 1; q.off = 0; } return; }
    q.t += dt; q.off = seen ? 0 : q.off + dt; if (q.t > 1.2 && seen && !this.met.up) this.met.up = 1; if (q.off > 0.3) { q.who = 2; q.as = null; }
  }

  update(dt: number): void {
    const G = this.G, P = G.P, g = G.cur.g, o = g ? this.shaft(g) : null, falls = this.falls || this.climbs; this.shine = clamp(this.shine + (falls ? -dt / 0.3 : dt / 0.9), 0, 1); if (!o) { this.at = null; this.brink.leave(); return; } if (G.cur.s!.deep!.tier) { this.at = null; this.brink.leave(); this.chain.fill(this.open, false); return; } if (G.cur.s!.deep!.chain) { this.at = null; this.chain.fill(this.open, falls); this.brink.dial = this.dial; this.brink.update(dt, this.open, falls); return; } let q = this.here(); if (!q) q = this.at = this.begin(o);
    if (q.ball) this.ball(o, q.ball, q.chair, dt); if (q.chair) { this.chair(o, q, q.chair, dt); if (q.chair.how === 2) { if (this.open) this.met.falls += dt; if (!P.grounded && this.run > 1) this.met.beside += dt; } } if (o.rev === 2) this.who(o, q, dt);
  }
}
