/**
 * Where all of it is made. A hall, as dark as it is large, and in it stand pieces of rooms: three walls and a lamp, or two, or only
 * the corner somebody was looking at. A piece is as large as what can be seen of it from where one is meant to stand, and no larger.
 *
 * Nothing new has to be true for that. A fragment of a room needs something behind the one who looks at it, and so far that has
 * always been the rest of a room. It does not have to be.
 */
import { DX, DZ, Iso, isoCX, isoCZ, isoPX, isoPZ } from '../core/iso.ts';
import { M } from '../world/mats.ts';
import { CELL, E_OPEN, Stamp, isOpen, setEdge } from '../world/sheet.ts';
import { CLINIC, HOME, HOTEL, LOBBY, METRO, OFFICE, POOLS, SCHOOL, STREET, STUDIO } from './biomes.ts';
import type { Gen, Room } from './gen.ts';
import type { Hall } from './halls.ts';

type Box = [number, number, number, number];
/** how high it is in there (cm), and how many cells have to stay free around everything that stands in it */
export const HIGH = 900; const GAP = 2;
const SIZES = [[30, 25], [28, 24], [26, 22], [24, 20], [22, 18], [20, 16], [18, 15]];

/** what a set is a set of. w: how wide it is, h: how deep, both in cells */
export interface Recipe { k: string; biome: number; w: [number, number]; h: [number, number]; skin: [number, number, number]; ceil: number }
const SETS: readonly (readonly [Recipe, number])[] = [
  [{ k: 'lobby', biome: LOBBY, w: [4, 6], h: [3, 4], skin: [M.wpYellow, M.carpetY, M.ceilY], ceil: 270 }, 4],
  [{ k: 'living', biome: HOME, w: [4, 5], h: [3, 4], skin: [M.homeWall, M.homeFloor, M.homeCeil], ceil: 255 }, 4],
  [{ k: 'office', biome: OFFICE, w: [4, 5], h: [3, 3], skin: [M.paintWhite, M.carpetTile, M.ceilW], ceil: 270 }, 2.4],
  [{ k: 'bedroom', biome: HOME, w: [3, 4], h: [3, 4], skin: [M.homeWallP, M.homeFloor, M.homeCeil], ceil: 255 }, 2.4],
  [{ k: 'ward', biome: CLINIC, w: [3, 4], h: [3, 3], skin: [M.twoTone, M.vctGreen, M.ceilW], ceil: 270 }, 2],
  [{ k: 'class', biome: SCHOOL, w: [4, 5], h: [4, 4], skin: [M.schoolWall, M.vctCream, M.ceilW], ceil: 300 }, 2],
  [{ k: 'garden', biome: STREET, w: [5, 6], h: [4, 4], skin: [M.skyFence, M.lawn, M.skyPanel], ceil: 360 }, 3],
  [{ k: 'landing', biome: HOTEL, w: [3, 3], h: [4, 5], skin: [M.damaskRed, M.hotelCarpet, M.ceilPlaster], ceil: 270 }, 2],
  [{ k: 'bath', biome: POOLS, w: [3, 4], h: [3, 3], skin: [M.tileWhite, M.vctPink, M.poolCeil], ceil: 255 }, 2],
  [{ k: 'platform', biome: METRO, w: [5, 6], h: [3, 3], skin: [M.metroG, M.metroFloor, M.metroCeil], ceil: 300 }, 2],
  [{ k: 'kitchen', biome: HOME, w: [4, 5], h: [3, 3], skin: [M.homeWall, M.vctCream, M.homeCeil], ceil: 255 }, 2],
];
/** what stands in the hall. d: which way it is open, u: cells along the opening from left to right for whoever looks in, v: how deep. For a piece of a room only its number and where one has to stand */
export interface Piece { room: number; what: Recipe | null; d: number; at: Box; /** m, and where one looks */ x: number; z: number; yaw: number; /** the one that somebody is standing in already */ lead: boolean; /** all of a room, with its doors */ whole: boolean }

export class Stage {
  /** 1 stands on it, 2 too close to it, 3 kept free for those who look at it */
  private map: Uint8Array; sets: Piece[] = []; room = 0;
  constructor(private g: Gen, readonly box: Box) { this.map = new Uint8Array(g.W * g.H); }
  /** a place for it, as large as possible. need: the least it has to be, in cells */
  static find(g: Gen, need = 0): Stage | null {
    const W = g.W, H = g.H, r = g.r, S = new Int32Array((W + 1) * (H + 1)); for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) S[(z + 1) * (W + 1) + x + 1] = S[z * (W + 1) + x + 1] + S[(z + 1) * (W + 1) + x] - S[z * (W + 1) + x] + (g.free(x, z) ? 0 : 1);
    const flip = r.chance(0.5); for (const q of SIZES) for (const f of [flip, !flip]) {
      const w = f ? q[1] : q[0], h = f ? q[0] : q[1], at: [number, number][] = []; if (Math.min(w, h) < need) return null;
      for (let z = 2; z + h <= H - 2; z++) for (let x = 2; x + w <= W - 2; x++) if (!(S[(z + h) * (W + 1) + x + w] - S[z * (W + 1) + x + w] - S[(z + h) * (W + 1) + x] + S[z * (W + 1) + x])) at.push([x, z]);
      if (at.length) { const [x, z] = r.pick(at); return new Stage(g, [x, z, x + w - 1, z + h - 1]); }
    }
    return null;
  }
  /** could this be put up in here? It has to be level and dry, and to end below where the lamps hang */
  static suits(st: Stamp): boolean { const F = st.room; return !!F && F.ceil <= 640 && st.cells.every((c) => !c.t && !c.wet && c.f === F.floor && c.c - c.f <= 640); }
  /** where its cells may be */
  get inner(): Box { const [a, b, c, d] = this.box; return [a + GAP, b + GAP, c - GAP, d - GAP]; }
  private within(x: number, z: number, m = 0): boolean { const b = this.box; return x >= b[0] + m && z >= b[1] + m && x <= b[2] - m && z <= b[3] - m; }
  /** x, z, yaw: where the one stands who looks at it (cells), if there is only one such place. Behind them there has to be something */
  fits(st: Stamp, T: Iso, x: number, z: number, yaw: number | null): boolean {
    const own = new Uint8Array(this.map.length); for (const c of st.cells) { const a = isoCX(T, c.x, c.z), b = isoCZ(T, c.x, c.z); if (!this.within(a, b, GAP) || this.map[this.g.c(a, b)]) return false; own[this.g.c(a, b)] = 1; }
    return yaw === null || this.behind(isoPX(T, x, z), isoPZ(T, x, z), yaw + (T.k * Math.PI) / 2, own).free > 0.8;
  }
  /** the cells behind somebody who stands there, and how many of them nobody needs */
  private behind(x: number, z: number, yaw: number, own?: Uint8Array): { free: number; cells: number[] } {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw), l = new Set<number>(); let n = 0, all = 0;
    for (let t = 1.2; t <= 5; t += 0.5) for (let s = -1.8; s <= 1.81; s += 0.6) { all++; const a = Math.floor(x - fx * t - fz * s), b = Math.floor(z - fz * t + fx * s); if (!this.within(a, b, 0)) continue; const c = this.g.c(a, b); if (this.map[c] === 1 || own?.[c]) continue; n++; l.add(c); }
    return { free: n / all, cells: [...l] };
  }
  private mark(cells: number[]): void { const { g, map } = this; for (const c of cells) map[c] = 1; for (const c of cells) for (let j = -GAP; j <= GAP; j++) for (let i = -GAP; i <= GAP; i++) { const n = c + i + j * g.W; if (!map[n]) map[n] = 2; } }
  /** a piece of a room has been put up. It ends where it ended */
  add(R: Room, cells: number[], x: number, z: number, yaw: number, lead: boolean, whole: boolean): void {
    this.mark(cells); if (!whole) for (const c of this.behind(x, z, yaw).cells) if (this.map[c] !== 1) this.map[c] = 3; const g = this.g, X = cells.map((c) => g.X(c)), Z = cells.map((c) => g.Z(c));
    this.sets.push({ room: R.id, what: null, d: -1, at: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)], x: x * CELL, z: z * CELL, yaw, lead, whole });
  }
  /** and some that nobody has asked for */
  more(n: number, least = 0): void {
    const { g, map } = this, r = g.r, [x0, z0, x1, z1] = this.inner, had = new Set<string>();
    for (let i = 0; i < 150 && this.sets.length < n + (i < 60 ? 0 : least); i++) {
      const Q = r.weighted(SETS); if (had.has(Q.k)) continue; const a = r.irange(...Q.w), b = r.irange(...Q.h), d = r.int(4), W = d & 1 ? b : a, H = d & 1 ? a : b; if (x1 - x0 + 1 < W || z1 - z0 + 1 < H) continue; const x = r.irange(x0, x1 - W + 1), z = r.irange(z0, z1 - H + 1), cells: number[] = []; let ok = true;
      for (let v = z; v < z + H && ok; v++) for (let u = x; u < x + W; u++) { const c = g.c(u, v); if (map[c]) { ok = false; break; } cells.push(c); } if (!ok) continue;
      // whoever looks at it needs room as well
      const front: number[] = [], look: number[] = []; for (const c of cells) { const u = g.X(c) + DX[d], v = g.Z(c) + DZ[d]; if (u >= x && v >= z && u < x + W && v < z + H) continue; front.push(c); for (let k = 1; k <= 4; k++) { const p = g.X(c) + DX[d] * k, q = g.Z(c) + DZ[d] * k; if (!this.within(p, q) || map[g.c(p, q)] === 1) { ok = false; break; } look.push(g.c(p, q)); } } if (!ok) continue;
      had.add(Q.k); const R = g.room('set', Q.biome, { wm: Q.skin[0], fm: Q.skin[1], cm: Q.skin[2], ceil: Q.ceil, floor: 0, sealed: true, quiet: true, mood: 'stage' }); R.style = 'open'; g.fillRect(R, [x, z, x + W - 1, z + H - 1]); this.mark(cells); for (const c of look) if (map[c] !== 1) map[c] = 3;
      const fx = front.reduce((s, c) => s + g.X(c) + 0.5, 0) / front.length + DX[d] * 0.5, fz = front.reduce((s, c) => s + g.Z(c) + 0.5, 0) / front.length + DZ[d] * 0.5;
      this.sets.push({ room: R.id, what: Q, d, at: [x, z, x + W - 1, z + H - 1], x: fx * CELL, z: fz * CELL, yaw: (((d + 2) & 3) * Math.PI) / 2, lead: false, whole: false });
    }
  }
  /** everything around them */
  fill(hall: Omit<Hall, 'L' | 'seed'>): Room {
    const g = this.g, s = g.s, [x0, z0] = this.box, V = g.room('hall', STUDIO, { wm: M.drape, fm: M.stageFloor, cm: M.blackout, ceil: HIGH, quiet: true }); V.style = 'hall'; this.room = V.id; V.hall = { ...hall, seed: g.r.int(1 << 30), L: { k: 0, tx: x0, tz: z0 } };
    V.light = { px: 6, pz: 6, ox: x0 + 3, oz: z0 + 3, type: 'skyglow', rot: 0, int: 0.07, col: 1 }; g.fillRect(V, this.box);
    for (const q of this.sets) if (q.what) { const R = g.rooms[q.room - 1]; for (const c of R.cells) { const n = c + DX[q.d] + DZ[q.d] * g.W; if (s.open[n] && s.room[n] === V.id) setEdge(s, g.X(c), g.Z(c), q.d, E_OPEN); } g.join(R.id, V.id); }
    for (const c of V.cells) { let top = 0; for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * g.W; if (isOpen(s, g.X(c) + DX[d], g.Z(c) + DZ[d]) && this.map[n] === 1) top = Math.max(top, s.ceilH[n]); } if (top) s.wMat[c] = top <= 294 ? M.flatLow : top <= 414 ? M.flatMid : M.flatHigh; } // what one sees from behind
    return V;
  }
}
