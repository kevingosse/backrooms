/**
 * FANS (gen/props_fans.ts). They look to the left, and to the right, each of them in its own time, which is the same everywhere (G.time and what is written on them), so that nothing gives away that somebody has been put somewhere else.
 * But when somebody comes and stands in front of them, one after the other stops doing that, and looks at them. They do not stop looking until whoever it is has gone.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import type { PropInst } from '../world/sheet.ts';
import { CELL } from '../world/sheet.ts';
import { sees } from './look.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

interface Fan { i: number; p: PropInst; yaw: number; ph: number; wide: number; h: number }
/** how it is with one of them that has something else to do than to turn to and fro: where its head is (rad, from straight ahead), how fast it goes, and which one it is in the row of those who have noticed */
interface Head { a: number; v: number }
/** how long one turn to and fro takes (s), how fast they can follow somebody (rad/s), from how near they notice anybody (m), and when they give up */
const TURN = 10.4, FAST = 0.62, NEAR = 4.4, GONE = 6.2;
/** where its head is if there is nobody (rad): to the left, to the right, and a short stop at both ends */
export const swings = (time: number, ph: number, wide: number): number => { const u = (((time / TURN + ph) % 1) + 1) % 1, t = u < 0.5 ? 4 * u - 1 : 3 - 4 * u; return wide * clamp(t * 1.12, -1, 1); };

export class Fans {
  dial = 0.5; /** a click when one of them stops */ heard: { x: number; y: number; z: number; v: number }[] = []; /** how much wind there is where they are (0..1) */ wind = 0;
  /** for how long at least three of them have been looking at whoever looks at them, and all of them */ met = { look: 0, all: 0 };
  private lists = new WeakMap<GpuSheet, Fan[]>(); private at: { place: number; head: (Head | null)[]; order: number[]; near: number; far: number } | null = null; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private list(g: GpuSheet): Fan[] {
    let l = this.lists.get(g); if (!l) { const s = g.b.sheet; l = []; g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type === 'fanstand') l!.push({ i, p, yaw: (p.yaw * Math.PI) / 180, ph: Number(p.p.ph ?? 0), wide: (Number(p.p.sw ?? 38) * Math.PI) / 180, h: Number(p.p.h ?? 1.24) }); }); this.lists.set(g, l); } return l;
  }
  private mine(g: GpuSheet): boolean { return !!this.at && this.G.cur.g === g && this.at.place === this.G.cur.id; }
  private angle(o: Fan, k: number, mine: boolean): number { return (mine ? this.at!.head[k]?.a : undefined) ?? swings(this.G.time, o.ph, o.wide); }
  /** those who look at somebody would not do that where nobody has been yet */
  inTheWay(): boolean { const g = this.G.cur.g; return !!g && this.mine(g) && this.list(g).some((o, k) => { const q = this.at!.head[k]; return !!q && Math.abs(wrapPi(q.a - swings(this.G.time, o.ph, o.wide))) > 0.006 && sees(this.G, o.p.x, o.p.z, 0.3, 0.05, 0.42); }); }
  moved(_T: Iso, a: Place, b: Place): void { if (a !== b || !a.s?.tile) this.at = null; }
  moves(g: GpuSheet): Moves | undefined { const l = this.list(g); if (!l.length) return undefined; const m: Moves = new Map(), mine = this.mine(g); l.forEach((o, k) => m.set(o.i, { pin: [o.p.x, o.p.y, o.p.z], axis: [0, 1, 0], hop: [0, 0, 0], a: [-this.angle(o, k, mine)] })); return m; }

  update(dt: number): void {
    const G = this.G, g = G.cur.g, l = g ? this.list(g) : []; let wind = 0; if (!l.length) { this.at = null; this.wind += (0 - this.wind) * Math.min(1, dt * 2); return; } let q = this.at; if (!q || q.place !== G.cur.id) q = this.at = { place: G.cur.id, head: l.map(() => null), order: this.r.shuffle(l.map((_, k) => k)), near: 0, far: 0 };
    const s = G.cur.s!, P = G.P, t = s.tile, room = s.room[G.cell]; let best = 1e9; const at = l.map((o) => { let dx = P.x - o.p.x, dz = P.z - o.p.z; if (t) { dx -= Math.round(dx / (t.w * CELL)) * t.w * CELL; dz -= Math.round(dz / (t.h * CELL)) * t.h * CELL; } const d = Math.hypot(dx, dz); if (s.room[Math.floor(o.p.z / CELL) * s.w + Math.floor(o.p.x / CELL)] === room) best = Math.min(best, d); return { d, to: Math.atan2(dx, -dz) }; });
    if (best < NEAR) { q.near += dt; q.far = 0; } else if (best > GONE && (q.far += dt) > 1.2) q.near = 0; const many = q.near > 0 ? Math.floor((q.near - lerp(4.2, 1.3, this.dial)) / lerp(1.15, 0.42, this.dial)) + 1 : 0; let looks = 0;
    l.forEach((o, k) => {
      const goes = swings(G.time, o.ph, o.wide), on = q!.order.indexOf(k) < many, h = q!.head[k]; if (!on && !h) return;
      if (on && !h) { q!.head[k] = { a: goes, v: 0 }; if (this.heard.length < 4) this.heard.push({ x: o.p.x, y: o.p.y + o.h, z: o.p.z, v: 0.6 }); return; }
      const w = wrapPi((on ? wrapPi(at[k].to - o.yaw) : goes) - h!.a), want = clamp(w * 2.6, -FAST, FAST); h!.v += clamp(want - h!.v, -1.7 * dt, 1.7 * dt); h!.a = wrapPi(h!.a + h!.v * dt); if (!on && Math.abs(w) < 0.02) { q!.head[k] = null; return; }
      if (on && Math.abs(w) < 0.12) { wind += clamp((3.4 - at[k].d) / 2.4, 0, 1) * 0.3; if (sees(G, o.p.x, o.p.z, 0.3, -0.2, 0.3)) looks++; }
    });
    if (looks >= 3) this.met.look += dt; if (looks >= 5 && looks >= l.length - 2) this.met.all += dt; this.wind += (Math.min(1, wind) - this.wind) * Math.min(1, dt * 1.4);
  }
}
