/**
 * THE BALL (gen/named.ts, the BALLROOM). They come in pairs and in evening dress, they turn and turn for as long as the band plays, and none of that is for whoever comes in: the band breaks off in the middle of a bar, and
 * they stand there. Only those in the mirrors have not noticed anything. Whoever turns round hears them go on.
 *
 * What the mirrors show goes on all the time (run). What the room shows is that as well, for as long as nobody looks. The moment one of them could be in the picture they stand where they have got to, and they stand up straight
 * for it (freeze). Whoever stands in the middle of the floor always sees some of them, so there is no music. But then there is what happens behind them (behind). How that goes on depends on how often one has been here:
 *   0  every time one looks away and back, more of them have turned round to whoever is looking
 *   1  one of them has come without anybody. In the mirrors there is somebody who will do. In the room she is a little closer every time
 *   2  they do not mind any more
 *   3  it is over. In the mirrors it is not
 */
import type { Iso } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { BALLS } from '../gen/props_dance.ts';
import type { Body, GpuSheet, Moves, Turn } from '../render/renderer.ts';
import { CELL } from '../world/sheet.ts';
import type { PropInst } from '../world/sheet.ts';
import { APART, BAR, COUPLES, couple, notes } from '../world/waltz.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** the one who has nobody */
const ALONE = COUPLES * 2, /** from the middle of a couple to where it ends */ WIDTH = APART[0] + BALLS[0];
/** how far the middle of one of them gets from the middle of the floor: west, east, north, south. And that of a couple */
const EDGE = [-6.9, 6.35, -6.8, 6.1], INNER = [-6.15, 5.65, -6.05, 5.35];
/** how far from somebody she stands when she dances with them (m), and how far away they are then from the middle of the two */
const NEAR = 1.42, ARM = 0.62;
/** how many of them have turned round, by how often one has looked. After that they stand round whoever it is */
const TURNED = [0, 0, 1, 3, 6, 10, 13];

type Pose = [number, number, number];
interface One { /** which of the meshes */ i: number; n: number; p: PropInst; R: number; /** where it has been built, from the middle of the floor */ x: number; z: number; yaw: number }
interface Floor { /** what is only there afterwards */ left: number[]; list: One[]; bands: { i: number; k: number; p: PropInst }[]; /** the middle of it */ x: number; z: number; rev: number }
interface State {
  place: number; /** seconds since the first note, and how fast that goes */ t: number; tempo: number; /** nobody has moved yet since they are here */ built: boolean; /** they stand, and for how long. Or they do not, and for how long */ still: boolean; since: number; /** for how long nobody has looked */ off: number;
  /** how often they have been looked at, and how far that has got. All of them look back */ looks: number; stage: number; all: boolean; /** how they stand, who of them has turned round, for how long nobody has seen each of them, and which of the couples has changed since then */ stand: Pose[]; eyes: Set<number>; hid: number[]; other: boolean[]; /** where they are, and which way round */ at: [number, number][]; q: number[][]; /** by how much every couple has had to give way */ give: [number, number][];
  /** she who has nobody: 0 is alone, 1 is on her way, 2 is there, 3 dances. For how long */ mode: number; mt: number; /** the middle of the two, and where she is from there */ e: [number, number]; a: number; /** for how long they have seen themselves in the mirror */ me: number; steps: number;
  /** when somebody coughs */ cough: number; /** how long every one of the band has been trembling */ shake: number[]; /** how much of the light is that of where they are, and not of where they have been built */ mix: number;
}

export class Dance {
  dial = 0.5; heard: { k: 'cough' | 'roll'; x: number; y: number; z: number; v: number }[] = [];
  /** how often they have stopped for somebody, how often they were somewhere else afterwards. For how long the mirrors went on, somebody in there danced, she was close, all of them looked, they were in the middle of it, it was over */
  met = { still: 0, moved: 0, glass: 0, you: 0, asked: 0, all: 0, among: 0, after: 0 };
  private floors = new WeakMap<GpuSheet, Floor | null>(); private at: State | null = null; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** those who are in there, if this is where they are */
  private floor(g: GpuSheet): Floor | null {
    let o = this.floors.get(g); if (o !== undefined) return o; const s = g.b.sheet, t = s.tags; o = null;
    if (t.attractor === 'dance') { const X = (Number(t.ax) + 9.5) * CELL, Z = (Number(t.az) + 6.7) * CELL, left: number[] = [], list: One[] = [], bands: Floor['bands'] = []; g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type === 'dancer') list.push({ i, n: p.p.n as number, p, R: BALLS[p.p.g ? 1 : 0], x: p.x - X, z: p.z - Z, yaw: (p.yaw * Math.PI) / 180 }); if (p.type === 'rubberband' && p.p.k !== undefined) bands.push({ i, k: p.p.k as number, p }); if (p.type === 'limp' || p.type === 'confetti' || p.p.snap) left.push(i); }); list.sort((a, b) => a.n - b.n); if (list.length === ALONE + 1) o = { left, list, bands, x: X, z: Z, rev: Number(t.rev ?? 0) % 1000 }; }
    this.floors.set(g, o); return o;
  }
  private begin(o: Floor): State {
    const l = o.list, e = l[ALONE]; return { place: this.G.cur.id, t: 0, tempo: o.rev === 2 ? 0 : 1, built: true, still: false, since: 0, off: 0, looks: 0, stage: 0, all: false, stand: l.map((q) => [q.x, q.z, q.yaw]), eyes: new Set(), hid: l.map(() => 0), other: Array.from({ length: COUPLES + 1 }, () => false), at: l.map((q) => [q.x, q.z]), q: l.map(() => [1, 0, 0, 0]), give: Array.from({ length: COUPLES }, () => [0, 0]), mode: o.rev === 3 ? 3 : 0, mt: 0, e: o.rev === 3 ? [0, 0] : [e.x, e.z], a: 0, me: 0, steps: 0, cough: 0, shake: [9, 9, 9, 9, 9], mix: 0 };
  }

  /** could it be in the picture, or its shadow? */
  private sees(o: Floor, x: number, z: number, R: number, more = 0.05): boolean {
    const G = this.G, P = G.P, s = G.cur.s!, X = o.x + x, Z = o.z + z, dx = X - P.camX, dz = Z - P.camZ, d = Math.hypot(dx, dz), w = R * 1.9;
    if (d > w) { const u = Math.cos(P.pitch) - G.tanV * Math.abs(Math.sin(P.pitch)), half = u < 0.05 ? Math.PI : Math.atan2(G.tanV * G.aspect, u); if (Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) > half + Math.asin(w / d) + more) return false; }
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = Math.floor((X + i * R) / CELL), b = Math.floor((Z + j * R) / CELL); if (a >= 0 && b >= 0 && a < s.w && b < s.h && G.vis.has(b * s.w + a)) return true; } return false;
  }
  private any(o: Floor, l: ArrayLike<number>[], more?: number): boolean { return o.list.some((e) => this.sees(o, l[e.n][0], l[e.n][1], e.R, more)); }
  private asBuilt(o: Floor): number[][] { return o.list.map((e) => [e.x, e.z]); }
  /** can they see one of the mirrors from the front? And themselves in it, if they were to be seen in there? */
  private glass(o: Floor): [boolean, boolean] {
    const G = this.G, P = G.P, g = G.cur.g!; if (!g.mirrors.some((i) => g.b.propMeshes[i].cells.some((c) => G.vis.has(c)))) return [false, false]; const X = P.x - o.x, y = Math.abs(wrapPi(P.yaw)), half = Math.atan(G.tanV * G.aspect); return [y < half + 0.9, y < half - 0.06 && X > -6.4 && X < 7.6 && Math.abs(((X + 6.6 + 24) % 2.4) - 1.2) < 1.05 && this.inside(o)];
  }
  private inside(o: Floor): boolean { const s = this.G.cur.s!; void o; return s.room[this.G.cell] === s.tags.attractorRoom; }

  /** nobody goes into anybody else. m: the middle of every couple, who: what is in the way, and how large it is. They have to stay on the floor */
  private part(m: number[][], who: number[][], n: number): void {
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) { const dx = m[j][0] - m[i][0], dz = m[j][1] - m[i][1], d = Math.hypot(dx, dz) || 1e-3, w = 2 * WIDTH + 0.08; if (d < w) { const e = (w - d) / 2 / d; m[i][0] -= dx * e; m[i][1] -= dz * e; m[j][0] += dx * e; m[j][1] += dz * e; } }
      for (const c of m) { for (const [x, z, r] of who) { const dx = c[0] - x, dz = c[1] - z, d = Math.hypot(dx, dz) || 1e-3, w = WIDTH + r; if (d < w) { c[0] += (dx / d) * (w - d); c[1] += (dz / d) * (w - d); } } c[0] = clamp(c[0], INNER[0], INNER[1]); c[1] = clamp(c[1], INNER[2], INNER[3]); }
    }
  }
  /** so much further. X, Z: where they are themselves */
  private run(o: Floor, q: State, dt: number, X: number, Z: number): void {
    const was = q.at.map((p) => [p[0], p[1]]), T = dt * q.tempo, turn = (T / (2 * BAR)) * 2 * Math.PI, onIt = X > EDGE[0] - 1.2 && X < EDGE[1] + 1.2 && Z > EDGE[2] - 1 && Z < EDGE[3] + 1.2; q.t += T; q.mt += dt; q.steps += (T / BAR) * 3 * Math.PI;
    // she who has nobody
    const h = o.list[ALONE], sway = (q.t / BAR) * Math.PI; let goal: [number, number] = [h.x + 0.17 * Math.sin(sway), h.z - 0.13 * Math.sin(sway * 0.5)], v = 0.6, da = 0, seat: number[] | null = null; const you = q.at[ALONE];
    if (o.rev === 1 || o.rev === 3) {
      if (q.mode === 0 && o.rev === 1 && q.me > 2.6) { q.mode = 1; q.mt = 0; }
      if (q.mode === 1 || q.mode === 2) { const side = you[0] < X ? -1 : 1; goal = [X + side * NEAR * 0.97, Z + NEAR * 0.24]; v = 1.35; const d = Math.hypot(goal[0] - you[0], goal[1] - you[1]); if (q.mode === 1 && d < 0.12) { q.mode = 2; q.mt = 0; } if (q.mode === 2 && q.mt > 1.7) { q.mode = 3; q.mt = 0; q.a = Math.atan2(you[1] - Z, you[0] - X); const l = Math.hypot(you[0] - X, you[1] - Z); q.e = [X + (Math.cos(q.a) * l * ARM) / NEAR, Z + (Math.sin(q.a) * l * ARM) / NEAR]; } }
      if (q.mode === 3) { const l = Math.hypot(q.e[0], q.e[1]), k = Math.min(1, (0.55 * T) / Math.max(1e-6, l)); q.e[0] -= q.e[0] * k; q.e[1] -= q.e[1] * k; const w = o.rev === 3 ? 1 : clamp(q.mt / 1.5, 0, 1); da = turn * w; q.a += da; goal = [q.e[0] + (NEAR - ARM) * Math.cos(q.a), q.e[1] + (NEAR - ARM) * Math.sin(q.a)]; v = 99; seat = [q.e[0], q.e[1], NEAR - ARM + BALLS[1] + 0.12]; }
    } else if (o.rev === 2) {
      if (q.mode === 0 && onIt && q.mt > 2.5) { q.mode = 1; q.mt = 0; q.a = Math.atan2(you[1] - Z, you[0] - X); } if (q.mode && !onIt && q.mt > 4) { q.mode = 0; q.mt = 0; } if (q.mode && onIt && q.mt > 4) q.mt = 1;
      if (q.mode) { if (q.mode > 1) { da = turn * 0.5; q.a += da; } goal = [X + NEAR * Math.cos(q.a), Z + NEAR * Math.sin(q.a)]; v = q.mode > 1 ? 3 : 1.4; if (q.mode === 1 && Math.hypot(goal[0] - you[0], goal[1] - you[1]) < 0.3) q.mode = 2; }
    }
    { const x = clamp(goal[0], EDGE[0], EDGE[1]), z = clamp(goal[1], EDGE[2], EDGE[3]), dx = x - you[0], dz = z - you[1], d = Math.hypot(dx, dz), k = d > v * dt ? (v * dt) / d : 1; q.at[ALONE] = [you[0] + dx * k, you[1] + dz * k]; }
    // and the others
    const mid = Array.from({ length: COUPLES }, (_, i) => couple(i, q.t)), m = mid.map((c, i) => [c.x + q.give[i][0] * Math.exp(-0.75 * dt), c.z + q.give[i][1] * Math.exp(-0.75 * dt)]), who = [seat ?? [q.at[ALONE][0], q.at[ALONE][1], BALLS[1] + 0.1]]; if (onIt) who.push([X, Z, 0.4]); this.part(m, who, 3); let press = 0;
    mid.forEach((c, i) => { const g = q.give[i], dx = m[i][0] - c.x - g[0], dz = m[i][1] - c.z - g[1], d = Math.hypot(dx, dz), k = d > 1.8 * dt ? (1.8 * dt) / d : 1; g[0] += dx * k; g[1] += dz * k; const x = c.x + g[0], z = c.z + g[1], ca = Math.cos(c.a), sa = Math.sin(c.a); q.at[i * 2] = [x - ca * APART[0], z - sa * APART[0]]; q.at[i * 2 + 1] = [x + ca * APART[1], z + sa * APART[1]]; if (onIt) press = Math.max(press, WIDTH + 0.4 - Math.hypot(x - X, z - Z)); });
    q.tempo = damp(q.tempo, o.rev === 2 ? 1 - clamp((press - 0.12) / 0.45, 0, 1) : 1, o.rev === 2 && q.t < 3 ? 1.1 : 3.5, dt);
    // whoever goes somewhere rolls there
    for (const e of o.list) { const p = q.at[e.n], w = [(p[1] - was[e.n][1]) / e.R, -(e.n < ALONE ? turn : da), -(p[0] - was[e.n][0]) / e.R], l = Math.hypot(w[0], w[1], w[2]); if (l < 1e-7) continue; const s = Math.sin(l / 2) / l, [a, b, c, d] = [Math.cos(l / 2), w[0] * s, w[1] * s, w[2] * s], [A, B, C, D] = q.q[e.n], n = [a * A - b * B - c * C - d * D, a * B + b * A + c * D - d * C, a * C - b * D + c * A + d * B, a * D + b * C - c * B + d * A], k = 1 / Math.hypot(n[0], n[1], n[2], n[3]); q.q[e.n] = n.map((x) => x * k); }
  }

  /** somebody looks: this is how they stand there now */
  private freeze(o: Floor, q: State, X: number, Z: number): void {
    const G = this.G, first = !q.looks, r = this.r; if (q.since > 1.2 || first) { q.looks++; q.stage += first ? 1 : lerp(0.55, 1.5, this.dial); if (this.met.still && !first) this.met.moved++; this.met.still++; q.cough = first || r.chance(0.3) ? r.range(1.5, 3.4) : 0; } if (q.looks < 9) G.wait(14);
    const m = Array.from({ length: COUPLES }, (_, i) => [(q.at[i * 2][0] * APART[1] + q.at[i * 2 + 1][0] * APART[0]) / (APART[0] + APART[1]), (q.at[i * 2][1] * APART[1] + q.at[i * 2 + 1][1] * APART[0]) / (APART[0] + APART[1])]), her = o.list[ALONE], k = Math.floor(q.stage), ring = !o.rev && k >= TURNED.length; this.part(m, [[X, Z, 0.5], ...(o.rev ? [] : [[her.x, her.z, BALLS[1] + 0.1]])], 14);
    const l: Pose[] = []; for (let i = 0; i < COUPLES; i++) { const a = couple(i, q.t).a, x = Math.cos(a), z = Math.sin(a); l.push([m[i][0] - x * APART[0], m[i][1] - z * APART[0], Math.atan2(x, -z)], [m[i][0] + x * APART[1], m[i][1] + z * APART[1], Math.atan2(-x, z)]); } l.push([her.x, her.z, Math.atan2(-her.x, her.z)]);
    if (o.rev === 1) { // a little closer
      const far = q.mode ? NEAR + 0.03 : [7, 5, 3.6, 2.5, 1.8, NEAR + 0.03][Math.min(5, k)], w = q.stand[ALONE], a0 = Math.atan2(w[1] - Z, w[0] - X); let best: Pose | null = null; for (let i = 0; i < 48 && !best; i++) { const a = a0 + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * 0.13, d = i < 24 ? far : far + 0.7, x = X + d * Math.cos(a), z = Z + d * Math.sin(a); if (x < EDGE[0] || x > EDGE[1] || z < EDGE[2] || z > EDGE[3] || l.some((p, n) => n < ALONE && Math.hypot(p[0] - x, p[1] - z) < BALLS[0] + BALLS[1] + 0.05)) continue; best = [x, z, 0]; }
      l[ALONE] = best ?? l[ALONE]; l[ALONE][2] = Math.atan2(X - l[ALONE][0], -(Z - l[ALONE][1]));
    }
    // she turns round first, then the ones who are closest
    const near = l.map((p, n) => [n, n === ALONE ? -1 : Math.hypot(p[0] - X, p[1] - Z)]).sort((a, b) => a[1] - b[1]).map((e) => e[0]), many = o.rev ? Math.min(6, TURNED[Math.min(k, TURNED.length - 1)]) : TURNED[Math.min(k, TURNED.length - 1)];
    if (ring) { // nobody dances
      const free = new Set(near), fixed: number[] = []; for (let i = 0; i < 9; i++) { const a = G.P.yaw + ((i & 1 ? 1 : -1) * ((i + 1) >> 1) * 40 * Math.PI) / 180, x = X + 3.75 * Math.sin(a), z = Z - 3.75 * Math.cos(a); if (x < EDGE[0] || x > EDGE[1] || z < EDGE[2] || z > EDGE[3]) continue; let b = -1, bd = 1e9; for (const n of free) { const d = Math.hypot(l[n][0] - x, l[n][1] - z); if (d < bd) { bd = d; b = n; } } free.delete(b); fixed.push(b); l[b] = [x, z, 0]; }
      for (let j = 0; j < 40; j++) for (const n of free) { const p = l[n]; for (let i = 0; i < l.length; i++) { if (i === n) continue; const dx = p[0] - l[i][0], dz = p[1] - l[i][1], d = Math.hypot(dx, dz) || 1e-3, w = 1.68; if (d < w) { const e = fixed.includes(i) ? 1 : 0.5; p[0] += (dx / d) * (w - d) * e; p[1] += (dz / d) * (w - d) * e; } } const dx = p[0] - X, dz = p[1] - Z, d = Math.hypot(dx, dz) || 1e-3; if (d < 5.5) { p[0] += (dx / d) * (5.5 - d); p[1] += (dz / d) * (5.5 - d); } p[0] = clamp(p[0], EDGE[0], EDGE[1]); p[1] = clamp(p[1], EDGE[2], EDGE[3]); }
      q.stage = 0.99;
    }
    q.eyes = new Set(near.slice(0, ring ? l.length : many)); for (const n of q.eyes) l[n][2] = Math.atan2(X - l[n][0], -(Z - l[n][1])); q.hid.fill(0); q.other.fill(false); q.all = q.eyes.size > 12; q.stand = l; q.still = true; q.since = 0; q.off = 0; for (let i = 0; i < 5; i++) q.shake[i] = Math.min(q.shake[i], 0.12);
  }

  /** they look at some of them, and it is only those who stand still. Whoever has been out of the picture for a moment is not the same afterwards */
  private behind(o: Floor, q: State, dt: number, X: number, Z: number): void {
    for (const e of o.list) q.hid[e.n] = this.sees(o, q.stand[e.n][0], q.stand[e.n][1], e.R) ? 0 : q.hid[e.n] + dt;
    for (let i = 0; i <= COUPLES; i++) {
      const l = i < COUPLES ? [i * 2, i * 2 + 1] : [ALONE], out = Math.min(...l.map((n) => q.hid[n])); if (q.other[i]) { if (!out) { q.other[i] = false; q.stage += lerp(0.12, 0.5, this.dial); this.met.moved++; } continue; } if (out < 0.7) continue;
      const many = Math.min(o.rev ? 6 : 13, TURNED[Math.min(Math.floor(q.stage), TURNED.length - 1)]), was = l.map((n) => q.stand[n]); if (i === COUPLES && o.rev !== 1 && many < 1) continue; const eyes = l.filter((n, k) => q.eyes.has(n) || q.eyes.size + k < many), set = (p: number[][]): boolean => {
        for (const [k, n] of l.entries()) { const [x, z] = p[k], R = o.list[n].R; if (x < EDGE[0] || x > EDGE[1] || z < EDGE[2] || z > EDGE[3] || Math.hypot(x - X, z - Z) < R + 0.45 || this.sees(o, x, z, R) || q.stand.some((s, m) => !l.includes(m) && Math.hypot(s[0] - x, s[1] - z) < R + o.list[m].R + 0.05)) return false; }
        const c = couple(i, q.t); l.forEach((n, k) => { const [x, z] = p[k], a = i < COUPLES ? (k ? Math.atan2(-Math.cos(c.a), Math.sin(c.a)) : Math.atan2(Math.cos(c.a), -Math.sin(c.a))) : 0; q.stand[n] = [x, z, eyes.includes(n) || i === COUPLES ? Math.atan2(X - x, -(Z - z)) : a]; if (eyes.includes(n)) q.eyes.add(n); }); return true;
      };
      let ok = false; if (i < COUPLES) { const c = couple(i, q.t), ca = Math.cos(c.a), sa = Math.sin(c.a), W = APART[0] + APART[1], mx = (was[0][0] * APART[1] + was[1][0] * APART[0]) / W, mz = (was[0][1] * APART[1] + was[1][1] * APART[0]) / W, dx = c.x + q.give[i][0] - mx, dz = c.z + q.give[i][1] - mz, d = Math.max(1.5, Math.hypot(dx, dz)); for (const k of [1.5, 0.8, 0.3, 0]) if (!ok) { const x = mx + (dx / d) * k, z = mz + (dz / d) * k; ok = set([[x - ca * APART[0], z - sa * APART[0]], [x + ca * APART[1], z + sa * APART[1]]]); } }
      else if (o.rev !== 1) ok = set([was[0]]); else { const [x, z] = was[0], d = Math.hypot(x - X, z - Z), far = q.mode ? NEAR + 0.03 : Math.max(NEAR + 0.03, d - 1.5); for (let j = 0; j < 24 && !ok; j++) { const a = Math.atan2(z - Z, x - X) + (j & 1 ? 1 : -1) * ((j + 1) >> 1) * 0.12; ok = set([[X + far * Math.cos(a), Z + far * Math.sin(a)]]); } }
      if (!ok) continue; q.other[i] = true; q.all = q.eyes.size > 12; const p = q.stand[l[0]]; if (this.heard.length < 6) this.heard.push({ k: 'roll', x: o.x + p[0], y: 0.1, z: o.z + p[1], v: this.r.range(0.6, 1) });
    }
  }

  /** nobody is moved while there is one of them where nobody would be, or nobody where one of them would be */
  inTheWay(): boolean { const G = this.G, g = G.cur.g, o = g ? this.floor(g) : null, q = this.at; if (!o || !q || q.place !== G.cur.id || q.built || o.rev === 3) return false; return this.any(o, this.now(o, q)) || this.any(o, this.asBuilt(o)); }
  /** where they are in the room, as opposed to in the mirrors */
  private now(o: Floor, q: State): ArrayLike<number>[] { return q.built ? this.asBuilt(o) : q.still ? q.stand : q.at; }
  /** a room that has been changed somewhere else is still the same ball */
  moved(T: Iso, a: Place, b: Place): void { const q = this.at; if (!q) return; const x = a.spec.attractor, y = b.spec.attractor; if (x?.id === 'dance' && y?.id === 'dance' && x.rev === y.rev && !T.k && !T.tx && !T.tz) { q.place = b.id; return; } this.at = null; this.G.P.round = []; }

  /** how much light there is, without a step from one cell to the next */
  private light(x: number, z: number): number[] { const u = x / CELL - 0.5, w = z / CELL - 0.5, a = Math.floor(u), b = Math.floor(w), o = [0, 0, 0]; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = (i ? u - a : 1 - u + a) * (j ? w - b : 1 - w + b), l = this.G.others.light((a + i + 0.5) * CELL, (b + j + 0.5) * CELL); for (let c = 0; c < 3; c++) o[c] += l[c] * k; } return o; }
  private rolls(o: Floor, q: State, e: One, mix: number): Turn { const p = q.at[e.n], [w, x, y, z] = q.q[e.n], s = Math.hypot(x, y, z); return { pin: [e.p.x, e.p.y + e.R, e.p.z], axis: s > 1e-6 ? [x / s, y / s, z / s] : [0, 1, 0], hop: [p[0] - e.x, 0, p[1] - e.z], a: [2 * Math.atan2(s, w)], light: [...this.light(o.x + p[0], o.z + p[1]), mix] }; }
  private stands(o: Floor, q: State, e: One): Turn { const p = q.stand[e.n]; return { pin: [e.p.x, e.p.y + e.R, e.p.z], axis: [0, 1, 0], hop: [p[0] - e.x, 0, p[1] - e.z], a: [-wrapPi(p[2] - e.yaw)], light: [...this.light(o.x + p[0], o.z + p[1]), 1] }; }
  moves(g: GpuSheet, glass = false): Moves | undefined {
    const o = this.floor(g); if (!o) return undefined; const m: Moves = new Map(), q = this.at, here = q && this.G.cur.g === g && this.G.cur.id === q.place;
    if (o.rev === 3) for (const i of glass ? o.left : o.bands.map((b) => b.i)) m.set(i, null); if (o.rev === 3 && !glass) for (const e of o.list) m.set(e.i, null); else if (here && (glass || !q.built)) for (const e of o.list) m.set(e.i, !glass && q.still ? this.stands(o, q, e) : this.rolls(o, q, e, glass ? 1 : q.mix));
    if (here && (glass || o.rev < 3)) for (const b of o.bands) { const t = q.shake[b.k], a = t < 1.6 ? 0.2 * Math.exp(-3.4 * t) * Math.sin(47 * t) : 0; if (Math.abs(a) > 0.0015) m.set(b.i, { pin: [b.p.x, b.p.y + 0.4, b.p.z], axis: [0, 1, 0], hop: [0, 0, 0], a: [a] }); }
    return m.size ? m : undefined;
  }
  /** who is in the mirrors in here. Null: whoever is in all the others */
  guests(): Body[] | null {
    const G = this.G, g = G.cur.g, o = g ? this.floor(g) : null, q = this.at; if (!o || !o.rev || !q || q.place !== G.cur.id) return null; const you = G.others.you(), P = G.P; if (o.rev === 2) return this.inside(o) ? [you] : [];
    if (q.mode === 3) { const c = Math.cos(q.a), s = Math.sin(q.a), x = o.x + q.e[0] - c * ARM, z = o.z + q.e[1] - s * ARM, k = o.rev === 3 ? 1 : clamp(q.mt / 0.8, 0, 1); return [{ ...you, x, y: o.list[0].p.y, z, yaw: Math.atan2(c, -s), size: 1, phase: q.steps, step: 0.15 * k, arm: 1.6 * k, nod: -0.12, turn: 0, light: this.light(x, z) }]; }
    if (!this.inside(o)) return []; const w = q.mode === 2 ? clamp(q.mt / 0.9, 0, 1) : 0, a = Math.atan2(q.at[ALONE][0] + o.x - P.x, -(q.at[ALONE][1] + o.z - P.z)); return [{ ...you, turn: w * clamp(wrapPi(a - P.yaw), -1.2, 1.2), arm: w > 0 ? 0.5 * w : you.arm }];
  }
  /** what the band is doing: does it play, how far has it got, how fast, and where is it to be heard */
  music(): { on: boolean; t: number; tempo: number; x: number; y: number; z: number; inside: boolean; thin: boolean } | null {
    const G = this.G, g = G.cur.g, o = g ? this.floor(g) : null, q = this.at; if (!o || !q || q.place !== G.cur.id) return null; const over = o.rev === 3; return { on: over || (!q.built && !q.still && q.since > 0.12), t: q.t, tempo: q.tempo, x: o.x + (over ? clamp(G.P.x - o.x, -6, 7) : -10.1), y: over ? 2 : 1.2, z: o.z + (over ? -7.9 : -0.2), inside: this.inside(o), thin: over };
  }
  /** the ones who go past just now: where, and how fast (m/s). One can hear them */
  rolling(): { n: number; x: number; z: number; v: number }[] { const G = this.G, g = G.cur.g, o = g ? this.floor(g) : null, q = this.at; if (!o || !q || q.place !== G.cur.id || q.built || q.still || o.rev === 3) return []; return o.list.map((e) => ({ n: e.n, x: o.x + q.at[e.n][0], z: o.z + q.at[e.n][1], v: q.tempo * (e.n < ALONE ? 1.2 : q.mode ? 1 : 0.15) })); }

  update(dt: number): void {
    const G = this.G, P = G.P, g = G.cur.g, o = g ? this.floor(g) : null; if (!o) { if (P.round.length) P.round = []; this.at = null; return; } let q = this.at; if (!q || q.place !== G.cur.id) q = this.at = this.begin(o); const X = P.x - o.x, Z = P.z - o.z, t0 = q.t;
    q.since += dt; this.run(o, q, dt, X, Z); const [mir, me] = this.glass(o); if (me) q.me += dt;
    if (o.rev < 2) {
      if (q.built || q.still) { const looked = this.any(o, q.built ? this.asBuilt(o) : q.stand) || (q.still && this.any(o, q.at)); q.off = looked ? 0 : q.off + dt; if (q.off > 0.3 && (q.built || q.since > 0.9) && !this.any(o, q.at)) { q.built = q.still = false; q.since = 0; } /* nobody looks */ else if (q.built && looked && (q.since > 1.2)) { q.built = false; q.still = true; q.since = 0; q.looks++; q.stage = 1; } else if (q.still) this.behind(o, q, dt, X, Z); }
      else if (this.any(o, q.at)) this.freeze(o, q, X, Z); q.mix = 1;
    } else if (o.rev === 2) { q.built = false; q.mix = Math.min(1, q.mix + dt / 1.4); } else { q.built = false; q.mix = 1; }
    const on = !q.built && !q.still && o.rev < 3; if (on) for (const e of notes(t0, q.t)) q.shake[e.who] = 0; for (let i = 0; i < 5; i++) q.shake[i] += dt;
    if (q.still && q.cough > 0 && (q.cough -= dt) <= 0) { const l = q.stand.map((p) => [p[0], p[1], Math.hypot(p[0] - X, p[1] - Z)]).filter((p) => p[2] > 2.5 && p[2] < 11), p = l.length ? this.r.pick(l) : null; if (p && this.inside(o)) this.heard.push({ k: 'cough', x: o.x + p[0], y: 1.1, z: o.z + p[1], v: 1 }); }
    // in the way of whoever walks
    P.round = o.rev === 3 ? [] : this.now(o, q).map((p, n) => [o.x + p[0], o.z + p[1], o.list[n].R] as [number, number, number]).filter((p) => Math.hypot(p[0] - P.x, p[1] - P.z) < 3);
    const M = this.met, ins = this.inside(o), looked = q.still && this.any(o, q.stand, -0.25); if (mir && ins && o.rev < 2 && (q.still || !this.any(o, q.at))) M.glass += dt; if (mir && me && q.mode === 3 && ins) M.you += dt; if (o.rev === 1 && q.still && ins && Math.hypot(q.stand[ALONE][0] - X, q.stand[ALONE][1] - Z) < 2 && this.sees(o, q.stand[ALONE][0], q.stand[ALONE][1], BALLS[1], -0.3)) M.asked += dt; if (looked && ins && q.all && !o.rev) M.all += dt; if (o.rev === 2 && q.mode > 1 && ins) M.among += dt; if (o.rev === 3 && ins && mir) M.after += dt;
  }
}
