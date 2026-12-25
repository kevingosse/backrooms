/**
 * THE SAME AGAIN, ONE STOREY FURTHER DOWN (world/deep.ts). What is seen through an opening in the floor is this place, from where one would stand if one were a storey higher up in it: so it is drawn once more for each storey
 * that is in view, and whoever is at the edge up here is at the edge down there as well, on the other side. Whoever falls has their head in the ceiling of the next one when they are put back up: it is the same ceiling.
 */
import { isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { Body, GpuSheet, Level, Moves, Pose } from '../render/renderer.ts';
import { hollow, storeys } from '../world/deep.ts';
import { CELL } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';

/** so many storeys up and down. What is further away than that is lost in the haze */
const MOST = 22;
interface Shaft { /** the cells of the opening, and its corners (m) */ cells: number[]; rim: [number, number][]; /** what can be seen of the next storey through it at all, and of those after that */ wide: VisibleSet; near: VisibleSet }

export class Deep {
  dial = 0.5; /** how many storeys further down they are than when they came in, and how many of them without touching the ground */ storey = 0; run = 0; private at = -1; private r: RNG; private shafts = new WeakMap<GpuSheet, Shaft | null>();
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private shaft(g: GpuSheet): Shaft | null {
    let o = this.shafts.get(g); if (o !== undefined) return o; const s = g.b.sheet, D = s.deep; o = null;
    if (D) {
      const cells: number[] = [], rim: [number, number][] = []; let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; for (let c = 0; c < s.open.length; c++) if (s.open[c] && hollow(s, c)) { cells.push(c); const x = c % s.w, z = (c / s.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
      for (const x of [x0, x1]) for (const z of [z0, z1]) rim.push([x * CELL, z * CELL]); const V = new VisibleSet(); cells.forEach((c, i) => V.compute360(s, ((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL, 15, 240, i > 0)); const all = [...V.list.subarray(0, V.n)], by = (c: number): number => { const x = (c % s.w) + 0.5, z = ((c / s.w) | 0) + 0.5; return Math.max(x0 - x, x - x1, z0 - z, z - z1); };
      if (cells.length) o = { cells, rim, wide: V, near: new VisibleSet().only(s, all.filter((c) => by(c) < 4)) };
    }
    this.shafts.set(g, o); return o;
  }
  /** can they see into it? Then there is more in the picture than this place, and nobody is moved */
  get open(): boolean { const G = this.G, g = G.cur.g, o = g ? this.shaft(g) : null; return !!o && o.cells.some((c) => G.vis.has(c)); }

  /** whoever is there as well, n storeys further down */
  private folk(n: number): Body[] { void n; return [this.G.others.you()]; }

  /** every other storey that is in the picture, the nearest ones first */
  levels(q: Pose, vis: VisibleSet | null, move?: Moves): Level[] {
    const G = this.G, g = G.cur.g!, s = g.b.sheet, D = s.deep, o = D ? this.shaft(g) : null; if (!D || !o || (vis && !o.cells.some((c) => vis.has(c)))) return [];
    const t = G.tanV * 1.04, S = Math.sin(q.pitch), C = Math.cos(q.pitch), far = Math.max(...o.rim.map(([x, z]) => Math.hypot(x - q.x, z - q.z))) + 0.1, l: Level[] = [];
    /** how steep it gets at the lower (-1) or upper edge of the picture, in the middle or in the corners */ const steep = (v: number): number => Math.max(...[0, 1.05 * G.aspect].map((u) => { const y = (S + v * t * C) * v, f = C - v * t * S; return !u && f <= 0.02 ? 1e4 : y / Math.max(0.02, Math.hypot(f, u * t)); }), 0);
    /** how far below this floor, and how far above this ceiling, the picture gets by the far end of the opening */
    const down = steep(-1) * far - q.y - D.thick, up = steep(1) * far - (D.high - D.thick - q.y);
    for (const [way, by] of [[1, down], [-1, up]]) for (let i = 1; i <= MOST && by > (i - 1) * D.high; i++) {
      const T = storeys(D.T, way * i); l.push({ pose: { x: isoPX(T, q.x / CELL, q.z / CELL) * CELL, y: q.y + (T.ty ?? 0) / 100, z: isoPZ(T, q.x / CELL, q.z / CELL) * CELL, yaw: wrapPi(q.yaw + (T.k * Math.PI) / 2), pitch: q.pitch, roll: q.roll }, free: isoMul(G.cur.free, isoInv(T)), vis: i < 3 ? o.wide : o.near, folk: this.folk(way * i), move, cut: way > 0 ? [0, -1, 0, D.high] : [0, 1, 0, D.thick] });
    }
    return l;
  }

  /** right after they have moved: whoever has fallen so far that their eyes are below the floor is up here again */
  fall(): void {
    const G = this.G, P = G.P, D = G.cur.s!.deep; if (this.at !== G.cur.id) { this.at = G.cur.id; this.storey = this.run = 0; } if (!D) return; if (P.grounded) this.run = 0;
    while (P.y < 0 && P.eye < 0 && hollow(G.cur.s!, G.cell)) { G.see(); G.swap(G.cur, D.T, 'deep'); this.storey++; this.run++; }
  }
}
