/**
 * How a landmark is put together: what it is (AttractorDef), and what its builder works with (Site). See attractors.ts and named.ts.
 */
import { DX, DZ } from '../core/iso.ts';
import { RNG } from '../core/rng.ts';
import { isDay, isSky } from '../world/mats.ts';
import { CELL, E_OPEN, HALF, PropInst, addProp, lofty, setEdge, sideKind, snap } from '../world/sheet.ts';
import { BIOMES } from './biomes.ts';
import { DIM, Gen, Room } from './gen.ts';
import { PropParams, against } from './registry.ts';

export interface AttractorDef {
  id: string; biome: number; w: number; h: number; name: string;
  /** index of the description that belongs to it */
  note: number;
  /** how many distinct states it has */
  revs: number;
  /** the props that make it what it is. The rest is what you find when you come across the room without it */
  thing?: string[];
  build(g: Gen, R: Room, x: number, z: number, rev: number, r: RNG): void;
}
export type Opt = { y?: number; seed?: number; ident?: boolean; out?: number; yaw?: number };

/** local coordinates: x east, z south, in cells; 0,0 is the room's north-west corner. Rounded to centimetres in here, not in the sheet, so that the room comes out the same wherever it is put */
export class Site {
  constructor(public g: Gen, public R: Room, public x0: number, public z0: number, public r: RNG) {}
  skin(wm: number, fm: number, cm: number, ceil: number): this { Object.assign(this.R, { wm, fm, cm, ceil }); return this; }
  rect(x: number, z: number, w: number, h: number): this { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.g.open(this.R, this.x0 + x + i, this.z0 + z + j); return this; }
  c(x: number, z: number): number { return this.g.c(this.x0 + x, this.z0 + z); }
  each(x: number, z: number, w: number, h: number, f: (c: number, i: number, j: number) => void): this { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f(this.c(x + i, z + j), i, j); return this; }
  edge(x: number, z: number, d: number, k: number, n = 1): this { const t = d & 1 ? 2 : 1; for (let i = 0; i < n; i++) setEdge(this.g.s, this.x0 + x + DX[t] * i, this.z0 + z + DZ[t] * i, d, k); return this; }
  /** a way out: n cells wide, running east or south from x,z */
  port(x: number, z: number, d: number, k = E_OPEN, n = 1): this { const t = d & 1 ? 2 : 1; for (let i = 0; i < n; i++) { const a = this.x0 + x + DX[t] * i, b = this.z0 + z + DZ[t] * i; setEdge(this.g.s, a, b, d, k); this.g.ports.push({ x: a, z: b, d, room: this.R.id }); } return this; }
  floor(x: number, z: number): number { return this.g.s.floorH[this.c(Math.floor(x), Math.floor(z))] / 100; }
  /** free-standing; x,z in cells, fractions allowed */
  at(type: string, x: number, z: number, yaw = 0, p: PropParams = {}, o: Opt = {}): PropInst { return addProp(this.g.s, type, this.x0 * CELL + snap(x * CELL), this.floor(x, z) + (o.y ?? 0), this.z0 * CELL + snap(z * CELL), yaw, p, { seed: o.seed ?? 0, ident: o.ident ?? true }); }
  /** on the wall at side d of cell x,z; t metres along it, seen from inside to the right */
  wall(x: number, z: number, d: number, type: string, p: PropParams = {}, y = 0, t = 0, o: Opt = {}): PropInst {
    const w = against(type, p, o.out), yaw = (d * 90 + 180) % 360, a = (yaw * Math.PI) / 180, wx = (x + 0.5) * CELL + DX[d] * (CELL / 2 - HALF - w.out), wz = (z + 0.5) * CELL + DZ[d] * (CELL / 2 - HALF - w.out);
    return addProp(this.g.s, type, this.x0 * CELL + snap(wx - Math.cos(a) * t), this.floor(x, z) + y, this.z0 * CELL + snap(wz - Math.sin(a) * t), yaw + (o.yaw ?? 0), w.p, { seed: o.seed ?? 0, ident: o.ident ?? true });
  }
  note(x: number, z: number, d: number, i: number, k = 0): PropInst { return this.wall(x, z, d, 'note', { i, k, tilt: 0 }, 1.5, 0, { ident: false }); }
  /** regular ceiling lights over the whole room; skip(x,z) leaves holes */
  lights(type: string, px: number, pz: number, ox: number, oz: number, I: number, rot = 0, skip?: (x: number, z: number) => boolean, col = BIOMES[this.R.biome].light.col): this {
    const { g, R } = this, L = (R.light = { px, pz, ox: this.x0 + ox, oz: this.z0 + oz, type, rot, int: I, col });
    for (const c of R.cells) { const x = g.X(c) - this.x0, z = g.Z(c) - this.z0; if ((((x - ox) % px) + px) % px || (((z - oz) % pz) + pz) % pz || (skip && skip(x, z))) continue; const short = type === 'slot' && (rot ? [0, 2] : [1, 3]).some((d) => !lofty(sideKind(g.s, g.X(c), g.Z(c), d))); /* no further than to the wall */ g.fixture(R, type, this.x0 + x + 0.5, this.z0 + z + 0.5, L.rot, short ? I * 1.5 : I, 1, type === 'skyglow' ? { w: px * CELL, l: pz * CELL, c: 8 } : isSky(R.cm) && !isDay(R.cm) ? { c: DIM.col } : { c: col, ...(short ? { l: 1 } : {}) }); } return this;
  }
  /** cells that look different every time, or could be nowhere else */
  mark(x: number, z: number, w: number, h: number): this { return this.each(x, z, w, h, (c) => { this.g.s.ident[c] = 1; }); }
}
export const ceilY = (S: Site, x: number, z: number): number => (S.g.s.ceilH[S.c(Math.floor(x), Math.floor(z))] - S.g.s.floorH[S.c(Math.floor(x), Math.floor(z))]) / 100;
