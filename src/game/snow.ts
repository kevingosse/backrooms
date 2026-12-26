/**
 * SNOW, INDOORS. It lies on everything there is, and of most of it nothing else is left: a dinner, a car, those who are waiting for the bus. The things have gone, and nobody has told the snow. It takes no more than a touch, then it comes
 * down as well, one piece after the other, from there to the far end of the table. What has come down stays down.
 *
 * One of them is still there. They have got up and walked away, and they have been standing in the same spot ever since. Whoever comes close sees the snow fall off a hat and two shoulders, as if somebody had shaken it off. And then there
 * are footprints, one after the other, out of the hall and into the next room, where one can see them until the snow on somebody's shoes is used up.
 */
import type { Iso } from '../core/iso.ts';
import { isoPX, isoPZ } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import { M } from '../world/mats.ts';
import { CELL, floorAt } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Walk } from './walk.ts';
import { GRAIN, clear, go, long, route, spread, start } from './walk.ts';
import type { Place } from './world.ts';

/** something that has come down: where it was touched (m), when, and which cells it is in */
interface Fallen { x: number; y: number; z: number; t: number; cells: number[] }
/** whoever is still standing there. at: 0 they stand, 1 they have just shaken it off, 2 they walk, 3 they have gone */
interface Lone { i: number; /** where, in the copy the player is at */ x: number; y: number; z: number; yaw: number; cells: number[]; at: number; t: number; /** for how long they have been seen (s) */ seen: number; w: Walk | null; feet: number; /** how much snow there is still on their shoes, and how many steps one has seen them take */ shoes: number; steps: number }
export interface Heard { k: 'fall' | 'brush' | 'snow' | 'floor'; x: number; y: number; z: number; v: number }

const mod = (a: number, n: number): number => ((a % n) + n) % n;
/** how the pieces come down, as in VS_MAIN: how much later for every metre, and how long it takes from so high up (s) */
const LATER = 0.3, falls = (h: number): number => Math.sqrt(Math.max(h, 0) / 4.905);

export class Snow {
  /** how many things they have brought down; whether they have seen it fall off somebody (s), and how many steps after that */
  met = { touch: 0, lone: 0, went: 0 }; heard: Heard[] = []; dial = 0.5;
  who: Lone | null = null; private of: Place | null = null; private down = new WeakMap<GpuSheet, Map<number, Fallen>>(); private due: { t: number; e: Heard }[] = []; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** is it snowing where they stand? */
  get inside(): boolean { const s = this.G.cur.s!; return !!s.tags.snow && s.fMat[this.G.cell] === M.snow; }
  private list(g: GpuSheet): Map<number, Fallen> { let l = this.down.get(g); if (!l) this.down.set(g, (l = new Map())); return l; }
  moves(g: GpuSheet): Moves | undefined { const l = this.down.get(g); if (!l?.size) return undefined; const t = this.G.time; return new Map([...l].map(([i, q]) => [i, { pin: [q.x, q.y, q.z], axis: [0, 1, 0], hop: [0, 0, 0], a: [Math.max(0.001, t - q.t)] }])); }

  /** which cells are in view, those of the block in the middle if there is no end to it */
  private view(): (c: number) => boolean { const G = this.G, s = G.cur.s!, t = s.tile; if (!t) return (c) => G.vis.has(c); const l = new Set<number>(); for (let i = 0; i < G.vis.n; i++) { const c = G.vis.list[i]; l.add((t.z + mod(((c / s.w) | 0) - t.z, t.h)) * s.w + t.x + mod((c % s.w) - t.x, t.w)); } return (c) => l.has(c); }
  /** do they look at whoever stands there? Not at the floor: at the hat */
  private sees(x: number, y: number, z: number, wide = 0.78): boolean { const P = this.G.P; return Math.abs(wrapPi(Math.atan2(x - P.x, -(z - P.z)) - P.yaw)) < wide && Math.abs(P.pitch) < 0.9 && clear(this.G.cur, [P.camX, P.eye, P.camZ], [x, y + 1.5, z]); }
  /** what has come down is not where the place says it is. And nobody is moved while there is somebody walking about */
  inTheWay(): boolean {
    const G = this.G, o = this.who; if (o && (o.at === 1 || o.at === 2) && Math.hypot((o.w?.x ?? o.x) - G.P.x, (o.w?.z ?? o.z) - G.P.z) < 22) return true;
    const l = G.cur.g ? this.down.get(G.cur.g) : null; if (!l?.size) return false; const v = this.view(); for (const q of l.values()) if (q.cells.some(v)) return true; return false;
  }
  moved(T: Iso, a: Place, b: Place): void {
    const at = (x: number, z: number): [number, number] => [isoPX(T, x / CELL, z / CELL) * CELL, isoPZ(T, x / CELL, z / CELL) * CELL];
    if (a === b) { const o = this.who; if (!o || !a.s!.tile) return; [o.x, o.z] = at(o.x, o.z); if (o.w) { [o.w.x, o.w.z] = at(o.w.x, o.w.z); o.w.way = o.w.way.map(([x, z]) => at(x, z)); } return; }
    // where they are now it looks as it did where they were: nothing of it has come down
    this.who = null; this.of = null; this.due = []; const l = b.g ? this.down.get(b.g) : null; if (!l?.size) return; const s = a.s!, on = new Set<number>(), G = this.G; for (let i = 0; i < G.vis.n; i++) { const c = G.vis.list[i], [x, z] = at(((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL); on.add(Math.floor(z / CELL) * b.s!.w + Math.floor(x / CELL)); }
    for (const [i, q] of l) if (q.cells.some((c) => on.has(c))) l.delete(i);
  }

  /** down it comes, beginning there */
  private fall(i: number, x: number, z: number): void {
    const G = this.G, g = G.cur.g!, s = G.cur.s!, F = g.b.falls!, t = s.tile, m = g.b.propMeshes[i], y = s.floorH[m.cell] / 100; let X = x, Z = z; if (t) { X = t.x * CELL + mod(x - t.x * CELL, t.w * CELL); Z = t.z * CELL + mod(z - t.z * CELL, t.h * CELL); }
    this.list(g).set(i, { x: X, y, z: Z, t: G.time, cells: m.cells }); const by = new Map<number, [number, number, number, number]>();
    for (let k = 0; k < F.length; k += 4) { if (F[k] !== i) continue; const n = Math.round((0.1 + LATER * Math.hypot(F[k + 1] - X, F[k + 2] - Z) + falls(F[k + 3])) / 0.11), o = by.get(n); if (o) { o[0] += F[k + 1]; o[1] += F[k + 2]; o[2]++; o[3] = Math.max(o[3], F[k + 3]); } else by.set(n, [F[k + 1], F[k + 2], 1, F[k + 3]]); }
    for (const [n, [u, v, q, h]] of by) this.due.push({ t: G.time + n * 0.11, e: { k: 'fall', x: x - X + u / q, y, z: z - Z + v / q, v: clamp(0.35 + 0.12 * q, 0.4, 1) * clamp(0.5 + h * 0.4, 0.5, 1.2) } });
  }
  /** whatever they walk into */
  private touch(): void {
    const G = this.G, g = G.cur.g!, s = G.cur.s!, P = G.P, F = g.b.falls; if (!F?.length || P.head < 0) return; const l = this.list(g), t = s.tile, w = t ? t.w * CELL : 0, h = t ? t.h * CELL : 0, near = 0.2 * P.size + 0.13;
    for (let k = 0; k < F.length; k += 4) {
      let dx = F[k + 1] - P.x, dz = F[k + 2] - P.z; if (t) { dx -= Math.round(dx / w) * w; dz -= Math.round(dz / h) * h; } if (Math.abs(dx) > near || Math.abs(dz) > near || Math.hypot(dx, dz) > near || F[k + 3] > 1.8 * P.size || l.has(F[k])) continue;
      const o = this.who; if (o && o.i === F[k]) { if (!o.at) this.shake(o); continue; } this.fall(F[k], P.x + dx * 0.6, P.z + dz * 0.6); this.met.touch++; G.wait(9);
    }
  }

  /** somebody shakes it off */
  private shake(o: Lone): void { const G = this.G; o.at = 1; o.t = 0; this.fall(o.i, o.x, o.z); for (const q of [0, 0.34, 0.62]) this.due.push({ t: G.time + 0.05 + q, e: { k: 'brush', x: o.x, y: o.y + 1.4, z: o.z, v: 1 - q * 0.6 } }); G.wait(30); }
  /** where to: out of the hall, past the player if there is room, and preferably not back towards them */
  private leave(o: Lone): boolean {
    const G = this.G, p = G.cur, s = p.s!, P = G.P, hall = s.room[Math.floor(o.z / CELL) * s.w + Math.floor(o.x / CELL)], f = spread(p, o.x, o.z, 48, (c) => !s.wet[c]), cell = (k: number): number => Math.floor(((k / f.w) | 0) * GRAIN / CELL + 1e-6) * s.w + Math.floor((k % f.w) * GRAIN / CELL + 1e-6), to = Math.atan2(P.x - o.x, -(P.z - o.z));
    const angle = (k: number): number => Math.abs(wrapPi(Math.atan2(((k % f.w) + 0.5) * GRAIN - o.x, -((((k / f.w) | 0) + 0.5) * GRAIN - o.z)) - to)), out = f.list.filter((k) => f.far[k] / 50 > 5 && s.room[cell(k)] !== hall && s.fMat[cell(k)] !== M.snow), inn = f.list.filter((k) => f.far[k] / 50 > 9 && s.room[cell(k)] === hall);
    for (const l of [out, inn]) for (let i = 0; i < (l.length ? 24 : 0); i++) { const k = this.r.pick(l); if (i < 14 && angle(k) < 1) continue; const w = route(p, f, k); if (w.length < 2 || w.some(([x, z]) => Math.hypot(x - P.x, z - P.z) < 0.9) || long(w) < 5) continue; o.w = start(w, o.yaw, 0); return true; } return false;
  }

  update(dt: number): void {
    const G = this.G, P = G.P, s = G.cur.s!, g = G.cur.g!; while (this.due.length && this.due.some((q) => q.t <= G.time)) { const i = this.due.findIndex((q) => q.t <= G.time); if (this.heard.length < 16) this.heard.push(this.due[i].e); this.due.splice(i, 1); }
    if (this.of !== G.cur) { this.of = G.cur; this.who = null; const i = s.tags.snow ? g.b.propMeshes.findIndex((m) => s.props[m.prop].p.lone) : -1; if (i >= 0 && !this.list(g).has(i)) { const m = g.b.propMeshes[i], p = s.props[m.prop]; this.who = { i, x: p.x, y: floorAt(s, m.cell, p.x, p.z) / 100, z: p.z, yaw: (p.yaw * Math.PI) / 180, cells: m.cells, at: 0, t: 0, seen: 0, w: null, feet: 0, shoes: 1, steps: 0 }; } }
    if (!s.tags.snow) return; this.touch(); const o = this.who; if (!o || o.at === 3) return; o.t += dt;
    if (o.at === 0) {
      if (s.tile) { o.x += Math.round((P.x - o.x) / (s.tile.w * CELL)) * s.tile.w * CELL; o.z += Math.round((P.z - o.z) / (s.tile.h * CELL)) * s.tile.h * CELL; } const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); if (d > 14 || !g.b.way) return;
      const see = this.sees(o.x, o.y, o.z); if (see) o.seen += dt; if (d < lerp(1.9, 2.7, this.dial) && see && o.seen > 0.9 && !G.others.list.some((q) => q.veil > 0) && !G.showsElsewhere()) this.shake(o); return;
    }
    if (o.at === 1) { if (this.sees(o.x, o.y, o.z, 0.9)) this.met.lone += dt; if (o.t > 1.9) { o.at = this.leave(o) ? 2 : 3; o.t = 0; } return; }
    const w = o.w!, on = go(w, dt, 0.92), n = Math.floor(w.phase / Math.PI); if (n !== o.feet) {
      o.feet = n; const side = n & 1 ? 1 : -1, x = w.x + Math.cos(w.yaw) * 0.09 * side + Math.sin(w.yaw) * 0.12, z = w.z + Math.sin(w.yaw) * 0.09 * side - Math.cos(w.yaw) * 0.12, k = G.soles.press(x, z, w.yaw + side * 0.09, side, o.shoes); if (k === 'floor') o.shoes *= 0.78; else if (k) o.shoes = 1; if (k && G.soles.shown(x, z)) this.met.went = Math.max(this.met.went, ++o.steps); this.heard.push({ k: k === 'snow' ? 'snow' : 'floor', x, y: o.y, z, v: 0.9 });
    } if (!on) { o.at = 3; o.w = null; }
  }
}
