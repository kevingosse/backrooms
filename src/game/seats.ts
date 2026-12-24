/**
 * There is an audience. Nobody has ever seen it: there are only the seats, which are down as long as somebody sits on them.
 *
 * They come while the numbers are on, one after the other, and sit there for the whole film. When it says who made it they get up, all of them, like
 * everywhere, and the seats fold up behind them. It is the same film on every screen (world/film.ts), so it is the same audience as well: which
 * seat is taken and when depends on the time and on where it stands in the carpet (Place.free), and is the same before and after they have been put
 * somewhere else.
 *
 * Whoever wants to get through a row has to pass in front of people's knees. They stand up for that, and sit down again.
 */
import { isoPX, isoPZ } from '../core/iso.ts';
import { clamp } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import type { V3 } from '../core/math.ts';
import type { GpuSheet, Moves, Turn } from '../render/renderer.ts';
import { REELS, SHOW } from '../world/film.ts';
import { CELL } from '../world/sheet.ts';
import type { Game } from './game.ts';

/** one row: which thing it is, the middle of it, which way it runs, and which of its seats can move */
interface Row { i: number; x: number; y: number; z: number; ax: number; az: number; n: number; free: boolean[]; pin: V3 }
/** from up to down (rad), about the line they are hung on */
const DOWN = (-94 * Math.PI) / 180, PINY = 0.42, PINZ = 0.35;
/** when they get up, counted from when the last film was over */
const ENTER = REELS[6], LEAVE = ENTER + REELS[0] + REELS[1] + REELS[2] + REELS[3];
const mod = (a: number, b: number): number => ((a % b) + b) % b;

export class Seats {
  /** how many have got up for them in this row, and how many they have seen get up at the end (at the same time) */ met = { pass: 0, all: 0 };
  /** what one could hear: a seat, and whether it goes up */ heard: { x: number; y: number; z: number; up: boolean }[] = [];
  private rows = new WeakMap<GpuSheet, Row[]>(); /** who has got up to let them through: how far (0..1), and for how long they stay up */ private up = new Map<string, { k: number; hold: number; down: number }>(); private row: [Row, number, number] | null = null; private was = new Map<string, number>(); private r = new RNG(5);
  constructor(private G: Game) { }

  private list(g: GpuSheet): Row[] {
    let l = this.rows.get(g); if (l) return l; l = []; const s = g.b.sheet;
    g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop], q = p.p; if (p.type !== 'cineseats' || q.all || q.still) return; const a = (p.yaw * Math.PI) / 180, n = (q.n as number) ?? 8; l!.push({ i, x: p.x, y: p.y, z: p.z, ax: Math.cos(a), az: Math.sin(a), n, free: Array.from({ length: n }, (_, j) => j !== q.down && j !== q.miss), pin: [p.x - Math.sin(a) * PINZ, p.y + PINY, p.z + Math.cos(a) * PINZ] }); });
    this.rows.set(g, l); return l;
  }
  /** where a seat is, and what it is called: the same in every place they could be put into, and in every block of a hall without an end */
  private seat(o: Row, j: number): [number, number, string, number] {
    const d = (j - (o.n - 1) / 2) * 0.6, x = o.x + o.ax * d, z = o.z + o.az * d, T = this.G.cur.free, X = Math.round(mod(isoPX(T, x / CELL, z / CELL), 36) * 20), Z = Math.round(mod(isoPZ(T, x / CELL, z / CELL), 36) * 20); return [x, z, `${X % 720},${Z % 720}`, hashInts((X % 720) + 1, (Z % 720) + 1, 36)];
  }
  /** is somebody sitting there? 0: no, 1: yes. h: which seat */
  taken(h: number): number {
    if (h % 11 === 0) return 0; const t = mod(this.G.time + ENTER, SHOW), a = ((h >>> 4) % 1000) / 1000, b = ((h >>> 14) % 1000) / 1000, come = 1 + a * (REELS[0] + 11), go = LEAVE + 0.5 + 4.2 * b * b + (h % 23 === 0 ? 3.5 : 0);
    return t < go ? fall((t - come) / 0.42) : 1 - rise((t - go) / 0.4);
  }
  /** how far down each seat of that row is */
  private angles(o: Row): number[] { return o.free.map((ok, j) => { if (!ok) return 0; const [, , id, h] = this.seat(o, j), u = this.up.get(id); return DOWN * this.taken(h) * (u ? 1 - stands(u) : 1); }); }

  moves(g: GpuSheet): Moves | undefined {
    if (this.G.cur.g !== g) return undefined; const l = this.list(g); if (!l.length) return undefined; const m: Moves = new Map(), s = g.b.sheet, vis = this.G.vis;
    for (const o of l) { if (!s.tile && !g.b.propMeshes[o.i].cells.some((c) => vis.has(c))) continue; const a = this.angles(o); if (a.some((v) => v !== 0)) m.set(o.i, { pin: o.pin, axis: [o.ax, 0, o.az], hop: [0, 0, 0], a } as Turn); } return m.size ? m : undefined;
  }

  update(dt: number): void {
    const G = this.G, g = G.cur.g; if (!g) return; const l = this.list(g); if (!l.length) { this.up.clear(); this.was.clear(); this.met.pass = 0; return; }
    const P = G.P, s = g.b.sheet, t = s.tile, near = new Set<string>(); let many = 0;
    for (const o of l) {
      let px = P.x - o.x, pz = P.z - o.z; if (t) { px -= Math.round(px / (t.w * CELL)) * t.w * CELL; pz -= Math.round(pz / (t.h * CELL)) * t.h * CELL; } const u = px * o.ax + pz * o.az, v = pz * o.ax - px * o.az, reach = o.n * 0.3;
      // in front of their knees, and not one row further
      if (v > -0.86 && v < 0.3 && Math.abs(u) < reach + 2.6 && Math.abs(P.y - o.y) < 0.4) { const w = P.vx * o.ax + P.vz * o.az; for (let j = 0; j < o.n; j++) { if (!o.free[j]) continue; const d = (j - (o.n - 1) / 2) * 0.6 - u; if (Math.abs(d) > 0.46 && !(d * w > 0 && Math.abs(d) < 0.46 + 0.52 * Math.abs(w))) continue; const [, , id, h] = this.seat(o, j); near.add(id); const q = this.up.get(id), hold = 0.35 + ((h >>> 8) % 100) / 110; if (q && q.down < 0.3) { q.hold = hold; q.down = 0; } else if (!q && this.taken(h) > 0.5) { this.up.set(id, { k: 0, hold, down: 0 }); if (this.row?.[0] !== o) this.row = [o, 0, G.time]; this.row[1]++; this.met.pass = Math.max(this.met.pass, this.row[1]); } } }
      // and what one hears of all of them
      const d0 = Math.hypot(px, pz); if (d0 > 26) continue; for (let j = 0; j < o.n; j++) { if (!o.free[j]) continue; const [x, z, id, h] = this.seat(o, j), u = this.up.get(id), k = this.taken(h) * (u ? 1 - stands(u) : 1), was = this.was.get(id); this.was.set(id, k); if (was === undefined || (was > 0.5) === (k > 0.5)) continue; const up = k <= 0.5; if (up && !this.up.has(id)) many++; if (this.heard.length < 10 && this.r.chance(clamp(1.35 - d0 / 24, 0.12, 1))) this.heard.push({ x: x + P.x - o.x - px, y: o.y + 0.45, z: z + P.z - o.z - pz, up }); }
    }
    for (const [id, q] of this.up) { if (!near.has(id)) q.hold -= dt; q.k = Math.min(1.6, q.k + dt / 0.36); if (q.hold <= 0) q.down += dt / 0.5; if (q.down >= 1) this.up.delete(id); }
    if (this.was.size > 4000) this.was.clear(); this.gone = Math.max(0, this.gone - dt * 6) + many; if (this.gone > 14 && !G.showsElsewhere()) this.met.all = Math.max(this.met.all, this.gone);
  }
  /** how many have got up in the last second or two */ private gone = 0;
}
/** a seat goes down under somebody, and up again by itself: there is a spring in it, and it does not stop at once */
function fall(t: number): number { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }
const stands = (q: { k: number; down: number }): number => rise(q.k) * (1 - fall(q.down));
function rise(t: number): number { return t <= 0 ? 0 : t < 0.55 ? (t / 0.55) ** 2 : t < 1.6 ? 1 - 0.075 * Math.sin(((t - 0.55) / 1.05) * Math.PI) * (1.6 - t) : 1; }
