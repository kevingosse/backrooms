/**
 * The places you keep ending up in.
 *
 * Each landmark is one attempt at one thing, made from a description of it. It has two sides: the thing,
 * which could be nowhere else, and plenty of ordinary wall which could be anywhere. The ordinary side is what
 * gets copied into other rooms (see anchors.ts), so that standing there you cannot tell which room you are in.
 *
 * `rev` counts how often you have been back. Only props marked `ident` (and cells flagged ident) may depend on
 * it, and builders must not touch g.r: everything else in the sheet has to come out identical every time.
 */
import { BIG } from './props_laundry.ts';
import { DX, DZ } from '../core/iso.ts';
import { RNG } from '../core/rng.ts';
import { M, isDay, isSky } from '../world/mats.ts';
import { CELL, EYE, E_DOOR, E_OPEN, E_WALL, E_WIDE, HALF, PropInst, addProp, setEdge, snap } from '../world/sheet.ts';
import { AIRPORT, BIOMES, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STORAGE, STREET, STUDIO, UTILITY, WEATHER } from './biomes.ts';
import { DIM, Gen, Room, SKY } from './gen.ts';
import { PropParams, against } from './registry.ts';
import { putUp, upFrom } from './wind.ts';
import { FIRST, STEPS } from '../world/spiral.ts';
import { FURNITURE, GRAPHITE } from './props_drawn.ts';
import { KEEP, PLACE, SOMEBODY, SPOT, other } from './keep.ts';
import { KIT, SPARE, TABLE } from './props_model.ts';
import { YARD } from './props_yard.ts';
import { PAINT } from './store.ts';
import { SIX } from './told.ts';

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
type Opt = { y?: number; seed?: number; ident?: boolean; out?: number; yaw?: number };

/** local coordinates: x east, z south, in cells; 0,0 is the room's north-west corner. Rounded to centimetres in here, not in the sheet, so that the room comes out the same wherever it is put */
class Site {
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
    for (const c of R.cells) { const x = g.X(c) - this.x0, z = g.Z(c) - this.z0; if ((((x - ox) % px) + px) % px || (((z - oz) % pz) + pz) % pz || (skip && skip(x, z))) continue; g.fixture(R, type, this.x0 + x + 0.5, this.z0 + z + 0.5, L.rot, I, 1, type === 'skyglow' ? { w: px * CELL, l: pz * CELL, c: 8 } : isSky(R.cm) && !isDay(R.cm) ? { c: DIM.col } : { c: col }); } return this;
  }
  /** cells that look different every time, or could be nowhere else */
  mark(x: number, z: number, w: number, h: number): this { return this.each(x, z, w, h, (c) => { this.g.s.ident[c] = 1; }); }
}
/** the low sun in the room with the stair that goes round: from where to where the windows go (m), how high the edge of their shadow is on the column (cm above the ceiling's zero), and how much it falls per metre away from them (mm) */
const SILL = [0.6, 2.5] as const, FALL = Math.round((1000 * Math.tan((5.4 * Math.PI) / 180)) / Math.cos((20 * Math.PI) / 180)), EDGE = (SILL[0] + SILL[1] - 0.02) * 100 - (FALL / 10) * (8 * CELL - 0.09);
const ceilY = (S: Site, x: number, z: number): number => (S.g.s.ceilH[S.c(Math.floor(x), Math.floor(z))] - S.g.s.floorH[S.c(Math.floor(x), Math.floor(z))]) / 100;

const L: AttractorDef[] = [
  {
    id: 'dog', name: 'DOG', biome: LOBBY, w: 9, h: 9, note: 0, revs: 7, thing: ['dog'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.wpYellow, M.carpetY, M.ceilY, 270).rect(0, 0, 9, 9);
      S.port(1, 0, 0, E_OPEN, 2).port(8, 5, 1, E_WIDE, 1).port(5, 8, 2, E_OPEN, 2);
      S.lights('troffer', 3, 4, 1, 0, 8.4);
      S.at('plinth', 4.5, 4.5, 0, { w: 1.3, l: 1.7, h: 0.3 }); S.at('stanchion', 4.5, 4.5, 0, { n: 4, w: 2.2, l: 2.6 }); S.at('placard', 3.15, 3.75, 270, { i: Math.min(6, rev + 1) });
      const v = Math.min(rev, 6); if (v < 6) S.at('dog', v === 4 ? 4.3 : 4.5, 4.5, v === 4 ? 270 : [270, 290, 270, 262, 270, 270][v], { v, skin: v === 0 ? M.carpetY : 0, c: [0x9a6b3e, 0x8f6238, 0x9a6b3e, 0x7d5a3a, 0x9a6b3e, 0x9a6b3e][v] }, { y: 0.3 }); else S.at('dog', 6.4, 7.4, 300, { v: 6 });
      S.note(0, 4, 3, 0); S.note(7, 0, 0, 13, 1); S.note(2, 8, 2, 23);
    },
  },
  {
    id: 'waiting', name: 'WAITING ROOM', biome: CLINIC, w: 10, h: 9, note: 18, revs: 7, thing: ['wchairs'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.twoTone, M.vctGreen, M.ceilW, 285).rect(0, 0, 10, 9);
      S.port(0, 6, 3, E_WIDE, 2).port(9, 7, 1, E_DOOR).port(1, 8, 2, E_WIDE, 2);
      S.lights('troffer', 3, 3, 0, 1, 7.4);
      // rows look at the wall. One more of them has turned round every time.
      const order = [4, 1, 5, 2, 0, 3]; for (let i = 0; i < 6; i++) { const cx = i % 2 ? 6.7 : 3.3, cz = 1.9 + ((i / 2) | 0) * 1.35, t = order.indexOf(i) < rev; S.at('wchairs', cx, cz, t ? 180 : 0, { n: 4, c: 0x3f6f87, miss: -1 }); }
      const B = S.wall(4, 0, 0, 'sign', { i: 'serving', w: 1.0, h: 0.4375 }, 2.1, 0.6); void B; S.wall(5, 0, 0, 'sign', { i: 'num' + ((rev * 3 + 2) % 12), w: 0.5, h: 0.25 }, 1.72, -0.6);
      S.note(6, 8, 2, 18); S.note(9, 4, 1, 13, 1); S.wall(0, 3, 3, 'sign', { i: 'sign_wait' }, 1.6, 0, { ident: false }); S.wall(4, 8, 2, 'plant', { h: 1.2 }, 0, 0, { ident: false });
    },
  },
  {
    id: 'pool', name: 'SWIMMING POOL', biome: POOLS, w: 12, h: 10, note: 5, revs: 5,
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.poolWall, M.poolFloor, M.poolCeil, 330).rect(0, 0, 12, 10), deep = -[60, 90, 120, 150, 180][Math.min(rev, 4)];
      S.port(0, 2, 3, E_OPEN, 2).port(11, 6, 1, E_WIDE, 2).port(9, 0, 0, E_WIDE, 2);
      S.lights('square', 4, 3, 1, 0, 10.5);
      // water is blue and soft and lies in a hole
      S.each(3, 3, 6, 4, (c, i) => { g.s.floorH[c] = Math.max(deep, -30 * (i + 1)); g.s.fMat[c] = M.carpetBlue; g.s.wMat[c] = M.poolBlue; g.s.ident[c] = 1; }); S.mark(2, 2, 8, 1).mark(2, 7, 8, 1).mark(2, 3, 1, 4).mark(9, 3, 1, 4);
      S.at('ladder', 7.5, 2.98, 180, { dn: 1.0 }); S.at('ladder', 5.5, 7.02, 0, { dn: 0.8 });
      for (let i = 1; i < 4; i++) addProp(g.s, 'lanerope', (x + 6) * CELL, -0.1, (z + 3 + i) * CELL, 0, { l: 7.0, c: i & 1 ? 0xb03a2c : 0x2c5fa0 }, { ident: true });
      const gc: [number, number, number][] = [[10.1, 4.5, 270], [9.6, 4.5, 270], [7.5, 4.5, 270], [7.5, 5.4, 180], [7.5, 5.4, 90]]; const [a, b, yaw] = gc[Math.min(rev, 4)]; S.at('guardchair', a, b, yaw, { h: 1.7 });
      S.note(5, 9, 2, 5); S.note(5, 0, 0, 15, 1); S.wall(0, 6, 3, 'sign', { i: 'sign_nodive', w: 0.48, h: 0.32 }, 1.6, 0, { ident: false }); S.wall(1, 9, 2, 'lifering', {}, 1.35, 0, { ident: false });
    },
  },
  {
    id: 'lamp', name: 'STREET LAMP', biome: UTILITY, w: 12, h: 11, note: 8, revs: 5,
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.concWall, M.concFloor, M.concCeil, 540).rect(0, 0, 12, 11);
      S.port(0, 3, 3, E_OPEN, 2).port(11, 8, 1, E_WIDE, 2).port(4, 10, 2, E_WIDE, 2);
      R.light = { px: 5, pz: 5, ox: x, oz: z, type: 'batten', rot: 0, int: 26, col: 1 };
      const n = 1 + Math.min(rev, 4); // it has been told there is usually another one further along
      const spots: [number, number, number][] = [[6, 5, 270], [9.6, 2.2, 180], [2.4, 8.4, 90], [9.4, 8.6, 0], [2.6, 1.6, 180]]; for (let i = 0; i < n; i++) { const [a, b, yaw] = spots[i]; S.at('lamppost', a, b, yaw, { h: i ? 3.1 - i * 0.3 : 3.6, i: i ? 60 : 125 }); }
      S.at('bench', 5.0, 5.9, rev % 2 ? 180 : 0, { l: 1.6 }); S.at('bin', 6.5, 5.9, 0, {});
      S.each(4, 4, 4, 3, (c) => { g.s.fMat[c] = M.terrazzo; g.s.ident[c] = 1; });
      S.note(6, 0, 0, 8); S.note(8, 10, 2, 13, 1);
    },
  },
  {
    id: 'house', name: 'HOUSE', biome: LOBBY, w: 12, h: 10, note: 6, revs: 5, thing: ['house'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.wpYellow, M.carpetY, M.ceilY, 480).rect(0, 0, 12, 10);
      S.port(0, 7, 3, E_OPEN, 2).port(11, 6, 1, E_OPEN, 2).port(8, 9, 2, E_WIDE, 2);
      S.lights('troffer', 3, 3, 1, 1, 15.5, 0, (a, b) => b < 3 && a > 2 && a < 9);
      const lit = [3, 7, 4, 1, 0][Math.min(rev, 4)]; S.wall(5, 0, 0, 'house', { lit, w: 7.4, dr: 0x7a2622, kn: rev % 2 ? 2 : 1 }, 0, 0.6);
      S.each(2, 0, 8, 4, (c, i) => { g.s.fMat[c] = i === 3 || i === 4 ? M.concFloor : M.turf; g.s.ident[c] = 1; });
      S.at('mailbox', 7.6, 3.7, 180, {}); S.at('fence', 3.0, 3.95, 180, { l: 2.3 }); S.at('fence', 9.0, 3.95, 180, { l: 2.3 }); S.at('tree', 2.7, 2.2, 0, { h: 2.4, k: 1 }, { seed: 4 }); if (rev > 1) S.at('hydrant', 9.4, 2.8, 0);
      S.note(5, 9, 2, 6); S.note(11, 4, 1, 3, 1); S.note(0, 5, 3, 20);
    },
  },
  {
    id: 'dinner', name: 'DINNER', biome: HOME, w: 13, h: 5, note: 22, revs: 5, thing: ['table', 'plate', 'candle'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.homeWall, M.homeFloor, M.homeCeil, 240).rect(0, 0, 13, 5);
      // the table was finished before the walls were. One can walk round either end of it
      for (const a of [4, 8]) S.edge(a, 0, 1, E_DOOR).edge(a, 1, 1, E_WALL, 3).edge(a, 4, 1, a === 4 ? E_WALL : E_DOOR);
      S.port(0, 4, 3, E_DOOR).port(12, 0, 1, E_DOOR).port(6, 0, 0, E_DOOR);
      S.lights('dome', 4, 4, 2, 2, 118);
      for (let i = 0; i < 3; i++) S.at('table', [3, 6.5, 10][i], 2.5, 0, { w: [4.5, 4.7, 4.5][i], l: 0.95, wood: 1, c: 0x9a744c, cloth: 0xe4dcc6 });
      let k = 0; for (let i = 0; i < 16; i++) { const cx = 0.55 + i * 0.79; if (cx < 1.4 || cx > 11.6 || Math.abs(cx - 5) < 0.35 || Math.abs(cx - 9) < 0.35) continue; for (const s of [-1, 1]) { const odd = (k * 7) % 27 < rev * 2; S.at('chair', cx, 2.5 + s * (odd ? 1.15 : 0.68), (s > 0 ? 0 : 180) + (odd ? 180 : 0), { wood: 1, c: 0xa9825a }); if ((k & 1) === 0) S.at('plate', cx, 2.5 + s * 0.24, 0, {}, { y: 0.755 }); k++; } }
      for (const cx of [2.6, 6.5, 10.4]) S.at('candle', cx, 2.5, 0, { on: 1 }, { y: 0.755 });
      S.note(10, 0, 0, 22); S.note(2, 0, 0, 1); S.note(6, 4, 2, 20, 1);
    },
  },
  {
    id: 'bed', name: 'BED', biome: HOTEL, w: 11, h: 8, note: 9, revs: 5, thing: ['bed'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.damaskGreen, M.hotelCarpetT, M.ceilPlaster, 255).rect(0, 0, 11, 8);
      S.port(3, 0, 0, E_DOOR).port(10, 6, 1, E_DOOR).port(5, 7, 2, E_WIDE, 2);
      S.lights('downlight', 3, 3, 1, 0, 135);
      const l = [4.6, 6.0, 7.4, 8.8, 10.2][Math.min(rev, 4)]; S.wall(0, 3, 3, 'bed', { w: 1.5, l, pil: rev > 2 ? 3 : 1, c: 0x7d3b34, hb: 1 }, 0, 0);
      for (const t of [-1.1, 1.1]) { S.wall(0, 3, 3, 'dresser', { w: 0.45, h: 0.55, n: 2, k: 1 }, 0, t); S.wall(0, 3, 3, 'lamp', { on: 1 }, 0.565, t, { out: 0.22 }); }
      S.note(7, 0, 0, 9); S.note(2, 7, 2, 9, 1); S.wall(8, 7, 2, 'picture', { i: 3, s: 0.6, c: 0xa88a4c }, 1.5, 0, { ident: false });
    },
  },
  {
    id: 'stairs', name: 'STAIRS', biome: LOBBY, w: 11, h: 10, note: 4, revs: 5,
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.wpYellow2, M.carpetY, M.ceilY, 330).rect(0, 0, 11, 10);
      S.port(0, 1, 3, E_OPEN, 2).port(10, 7, 1, E_WIDE, 2).port(2, 9, 2, E_WIDE, 2);
      S.lights('troffer', 4, 4, 1, 1, 10.5, 90, (a, b) => a > 3 && a < 8 && b > 2 && b < 8);
      // they go up. they should arrive.
      const st = { n: 18, w: 1.1, rise: 0.18, run: 0.27, car: M.carpetY, side: M.wpYellow2, rail: 1 }, H = ceilY(S, 5, 5); S.at('stairs', 4.6, 7.2, 180, st);
      if (rev > 0) addProp(g.s, 'stairs', (x + 6.6) * CELL, H, (z + 3.0) * CELL, 0, { ...st, qu: 1 }, { ident: true });
      if (rev > 1) S.at('stairs', 8.1, 7.2, 180, { ...st, n: 6, rail: 0 }); if (rev > 2) addProp(g.s, 'stairs', (x + 8.1) * CELL, H, (z + 2.6) * CELL, 0, { ...st, n: 7, rail: 0, qu: 1 }, { ident: true }); if (rev > 3) S.at('stairs', 3.1, 3.4, 90, { ...st, n: 3, rail: 0 });
      S.note(7, 9, 2, 4); S.note(7, 0, 0, 14, 1); S.note(0, 6, 3, 21);
    },
  },
  {
    id: 'doors', name: 'DOOR', biome: HOTEL, w: 11, h: 6, note: 2, revs: 6, thing: ['door'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.damaskRed, M.hotelCarpet, M.ceilPlaster, 255).rect(0, 0, 11, 6);
      S.port(0, 4, 3, E_WIDE, 2).port(10, 3, 1, E_WIDE, 2).port(4, 5, 2, E_DOOR);
      S.lights('downlight', 3, 3, 1, 1, 138);
      const N = 13, open = [6, 2, 10, 4, 8]; for (let i = 0; i < N; i++) { const a = open.slice(0, rev).indexOf(i); S.wall(5, 0, 0, 'door', { c: 0xcaa780, n: i % 12, peep: 1, w: 0.8, hx: i % 2 ? 0.82 : -0.82, ajar: a >= 0 ? 6 + a * 5 : 0 }, 0, (i - (N - 1) / 2) * 0.985); }
      S.note(7, 5, 2, 2); S.note(1, 5, 2, 15, 1);
    },
  },
  {
    id: 'mirror', name: 'MIRROR', biome: HOTEL, w: 8, h: 8, note: 10, revs: 5, thing: ['mirror', 'chair'],
    build(g, R, x, z, rev, r) {
      // revisions from 1000 on are what the glass shows, not what is there
      const S = new Site(g, R, x, z, r).skin(M.damaskCream, M.hotelCarpet, M.ceilPlaster, 270).rect(0, 0, 8, 8), glass = rev >= 1000, q = Math.min(4, glass ? rev - 1000 : rev);
      S.port(0, 5, 3, E_WIDE, 2).port(7, 4, 1, E_DOOR).port(2, 7, 2, E_DOOR);
      S.lights('downlight', 3, 3, 1, 1, 135);
      S.wall(3, 0, 0, 'mirror', { w: 4.68, h: 2.2, floor: 1 }, 1.1, 0.6); S.mark(1, 0, 6, 1);
      // somebody has gone in there. In the glass one sees where to
      if (q > 0) { const far = [6.2, 4.9, 3.7, 2.7, 3.7][q] * CELL - 0.55; S.at('tracks', 4, 0.09, 0, glass ? { n: Math.floor(((q > 3 ? 3.4 * CELL - 0.7 : far) - 0.3) / 0.37), k: 1 } : { n: Math.floor(((q > 3 ? far : 4.6) - 0.3) / 0.37), k: 0 }); }
      if (q > 1) S.wall(6, 0, 0, 'word', { t: ['DO NOT WAVE', 'NOBODY HAS NOTICED YET', 'IT IS BETTER AT BEING YOU'][q - 2], h: [0.11, 0.075, 0.07][q - 2], mir: 1, c: GRAPHITE, tilt: -2 }, 1.52, 0);
      const seat = (a: number, b: number, yaw: number) => S.at('chair', a, b, yaw, { c: 0xb0573a });
      // there is a chair behind you. there is no chair behind you.
      if (glass) { if (q < 4) seat(4, [6.2, 4.9, 3.7, 2.7][q], 0); else S.at('dog', 4, 3.4, 0, { v: 6 }); } else if (q === 4) seat(4, 3.7, 0); if (!glass || q < 4) S.mark(3, 2, 2, 5);
      S.mark(3, 1, 2, 6); S.note(5, 7, 2, 10); S.note(0, 3, 3, 13, 1); S.note(7, 2, 1, 23);
    },
  },
  {
    id: 'birthday', name: 'BIRTHDAY', biome: HOME, w: 9, h: 8, note: 7, revs: 5, thing: ['cake', 'partyhat', 'balloon'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.homeWall, M.carpetY, M.homeCeil, 255).rect(0, 0, 9, 8);
      S.port(0, 1, 3, E_WIDE, 2).port(8, 5, 1, E_DOOR).port(2, 7, 2, E_WIDE, 2);
      S.lights('dome', 3, 4, 1, 0, 100);
      const q = new RNG(91 + rev), out = rev > 1; S.at('roundtable', 5, 3.6, 0, { r: 0.72 }); S.at('cake', 5, 3.6, 0, { n: 1 + rev * 3, on: 1 }, { y: 0.745 });
      for (let i = 0; i < 6; i++) { const a = i * 60 + 15, k = (a * Math.PI) / 180, d = out ? 1.12 : 0.98; S.at('chair', 5 + Math.sin(k) * d, 3.6 - Math.cos(k) * d, a + (out ? 180 : 0) + 180 + 180 * (out ? 0 : 0), { wood: 1, c: 0xb89468 }); if (i % 2 === 0) S.at('partyhat', 5 + Math.sin(k) * 0.42, 3.6 - Math.cos(k) * 0.42, 0, { c: [0x3e7fae, 0xc8473a, 0xd9a02f][i / 2] }, { y: 0.745 }); }
      const n = 7 + rev * 5; for (let i = 0; i < n; i++) { const bx = q.range(2.3, 7.6), bz = q.range(1.2, 6.2); if (Math.hypot(bx - 5, bz - 3.6) < 1.35) continue; S.at('balloon', bx, bz, q.int(360), { up: 1, c: q.pick([0xc8473a, 0x3e7fae, 0xd9a02f, 0x6d9a4e]), k: i, l: q.range(1.0, 1.5) }); }
      S.wall(4, 0, 0, 'banner', { w: 3.4 }, 1.95, 0.6); S.note(5, 7, 2, 7); S.note(0, 5, 3, 13, 1); S.wall(8, 2, 1, 'paper', { i: 'kid2', w: 0.36, h: 0.283, tilt: 3 }, 1.2, 0, { ident: false });
    },
  },
  {
    id: 'tv', name: 'TELEVISION', biome: UTILITY, w: 9, h: 9, note: 11, revs: 5, thing: ['crt'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.concWall, M.concFloor, M.concCeil, 300).rect(0, 0, 9, 9);
      S.port(0, 6, 3, E_WIDE, 2).port(6, 8, 2, E_WIDE, 2).port(8, 1, 1, E_DOOR);
      S.lights('batten', 5, 4, 1, 1, 17);
      // windows into other rooms. rooms do not look back.
      const q = new RNG(17), n = 5 + rev * 2; let k = 0; const row: number[] = [4, 3, 3, 2, 1]; for (let j = 0; j < 5 && k < n; j++) for (let i = 0; i < row[j] && k < n; i++, k++) S.at('crt', 5.9 + q.range(-0.06, 0.06), 4.4 + (i - (row[j] - 1) / 2) * 0.62, 270 + q.irange(-9, 9), { k: k % 3 === 1 ? 0 : 1, s: 0.72 }, { y: j * 0.58, seed: k });
      S.at('chair', 3.3, 4.4, 90, { c: 0x7a7a72 }); S.at('rug', 4.3, 4.4, 90, { w: 1.9, l: 1.3 }, { y: 0.0 });
      S.note(0, 4, 3, 11); S.note(3, 0, 0, 3, 1); S.wall(3, 8, 2, 'panel', { up: 1.6 }, 1.4, 0, { ident: false });
    },
  },
  {
    id: 'swings', name: 'PLAYGROUND', biome: HOME, w: 11, h: 9, note: 13, revs: 5, thing: ['swings'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.homeWall, M.carpetY, M.homeCeil, 330).rect(0, 0, 11, 9);
      S.port(0, 6, 3, E_WIDE, 2).port(10, 1, 1, E_WIDE, 2).port(7, 8, 2, E_WIDE, 2);
      S.lights('dome', 3, 3, 1, 1, 150);
      S.each(3, 0, 6, 1, (c) => { g.s.wMat[c] = M.kidsWall; }).each(3, 0, 6, 6, (c) => { g.s.fMat[c] = M.playFloor; g.s.ident[c] = 1; });
      // somebody has just let go. they have been letting go for a while.
      const a = [28, 42, 58, 74, 90][Math.min(rev, 4)]; S.at('swings', 5.6, 2.6, 0, { n: 2, w: 2.6, h: 2.2, a0: a, a1: rev > 1 ? -a : 0 }); S.at('slide', 8.0, 3.4, 180, { h: 1.6, l: 2.6 }); if (rev > 2) addProp(g.s, 'slide', (x + 4) * CELL, 3.3, (z + 3.4) * CELL, 0, { h: 1.2, l: 2.2, qu: 1 }, { ident: true });
      S.at('floorpaint', 5.6, 5.0, 0, { i: 'hop', w: 0.9, l: 2.4 }); S.wall(2, 8, 2, 'paper', { i: 'kid0', w: 0.36, h: 0.283, tilt: -4 }, 0.95, 0.1, { ident: false }); S.wall(2, 8, 2, 'paper', { i: 'kid3', w: 0.36, h: 0.283, tilt: 3 }, 1.3, -0.35, { ident: false });
      S.note(5, 8, 2, 13); S.note(0, 3, 3, 20);
    },
  },
  {
    id: 'car', name: 'CAR', biome: HOTEL, w: 11, h: 10, note: 19, revs: 5, thing: ['car'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.damaskRed, M.hotelCarpet, M.ceilPlaster, 330).rect(0, 0, 11, 10);
      S.port(0, 7, 3, E_WIDE, 2).port(10, 2, 1, E_OPEN, 2).port(7, 9, 2, E_WIDE, 2);
      S.lights('downlight', 3, 3, 1, 0, 175);
      const v = Math.min(rev, 4), yaw = [0, 20, 90, 180, 200][v]; S.at('car', 5.5, 4.6, yaw, { on: 1, n: [4, 6, 6, 8, 10][v], l: [4.3, 4.6, 5.0, 5.8, 6.6][v], c: 0x7d8c8f });
      S.note(3, 9, 2, 19); S.note(0, 4, 3, 2, 1); S.wall(10, 6, 1, 'picture', { i: 6, s: 0.6, c: 0xa88a4c }, 1.55, 0, { ident: false });
    },
  },
  {
    id: 'desk', name: 'OFFICE', biome: OFFICE, w: 13, h: 12, note: 17, revs: 5, thing: ['desk', 'phone', 'lamp', 'mug', 'monitor'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.paintWhite, M.carpetTile, M.ceilW, 270).rect(0, 0, 13, 12);
      S.port(0, 2, 3, E_WIDE, 2).port(12, 8, 1, E_DOOR).port(5, 11, 2, E_WIDE, 2).port(9, 0, 0, E_DOOR);
      S.lights('square', 3, 3, 0, 1, 7.6);
      // one person in each
      S.at('desk', 6.5, 6.2, 180, { w: 1.4, hs: 1 }); const D = (type: string, dx: number, dz: number, yaw: number, p: PropParams = {}) => S.at(type, 6.5 + dx, 6.2 + dz, yaw, p, { y: 0.745 });
      D('phone', 0.32, 0.3, 180, { n: [12, 12, 3, 1, 24][Math.min(rev, 4)] }); D('lamp', -0.4, 0.22, 0, { on: 1 }); if (rev > 0) D('mug', 0.1, 0.36, 40, { n: rev, c: 0x7a2f28 }); if (rev > 2) D('monitor', -0.05, 0.22, 180, { k: 3 });
      S.at('swivel', 6.5, 7.2 + (rev > 1 ? 0.5 : 0), rev % 2 ? 180 : 0, {}); S.at('bin', 7.6, 6.4, 0, {});
      S.note(3, 0, 0, 17); S.note(12, 4, 1, 1, 1); S.note(9, 11, 2, 23); S.wall(0, 7, 3, 'clock', { i: 1, a: 210, a2: 60 }, 1.95, 0, { ident: false });
    },
  },
  {
    id: 'garden', name: 'CARPET', biome: LOBBY, w: 11, h: 11, note: 16, revs: 5, thing: ['tree'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.wpOchre, M.carpetO, M.ceilY, 330).rect(0, 0, 11, 11);
      S.port(0, 4, 3, E_OPEN, 2).port(10, 8, 1, E_WIDE, 2).port(7, 0, 0, E_WIDE, 2);
      S.lights('troffer', 3, 5, 1, 0, 11);
      // grass, before it is cut
      const m = Math.min(rev, 3); S.each(3 - (m > 1 ? 1 : 0), 3 - (m > 2 ? 1 : 0), 5 + (m > 1 ? 1 : 0), 5 + (m > 2 ? 1 : 0), (c) => { g.s.fMat[c] = M.turf; }).mark(2, 2, 6, 6);
      const T: [number, number, number][] = [[5.4, 5.3, 2.7], [4.0, 6.7, 2.0], [6.9, 4.0, 3.1], [3.6, 3.9, 1.5]]; for (let i = 0; i <= Math.min(rev, 3); i++) S.at('tree', T[i][0], T[i][1], i * 90, { h: T[i][2], k: 0 }, { seed: 3 + i });
      S.at('fence', 5.5, 8.1, 0, { l: 4.8 }); S.at('fence', 2.95, 5.5, 90, { l: 4.8 }); S.at('bench', 6.9, 6.9, 315, { l: 1.4 });
      S.note(4, 10, 2, 16); S.note(4, 0, 0, 21, 1); S.note(10, 5, 1, 16);
    },
  },
  {
    id: 'window', name: 'SHOP WINDOW', biome: MALL, w: 12, h: 11, note: 25, revs: 6, thing: ['mannequin', 'showcase', 'chair'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.mallWallP, M.mallFloorP, M.mallCeil, 330).rect(0, 0, 12, 11), v = Math.min(rev, 5);
      S.port(0, 2, 3, E_OPEN, 2).port(11, 7, 1, E_WIDE, 2).port(3, 10, 2, E_WIDE, 2);
      S.lights('square', 3, 3, 1, 1, 7.5, 0, (a, b) => a > 2 && a < 9 && b > 2 && b < 7);
      // they stand where they have been put: that is what they were told. In the end there is a place left for one more
      S.at('showcase', 6, 4.6, 0, { i: 6 }); const P = (a: number, b: number, yaw: number, k = 0, up = 1): void => { S.at('mannequin', a, b, yaw, { v: k, c: 0xffffff }, { y: up ? 0.25 : 0 }); };
      if (v === 0) { P(4.8, 4.6, 180); P(6, 4.5, 180, 2); P(7.2, 4.6, 180); }
      if (v === 1) { P(4.7, 4.6, 180); P(5.6, 4.5, 180, 2); P(6.5, 4.6, 270); P(7.4, 4.6, 180); }
      if (v === 2) { P(4.7, 4.6, 180); P(5.6, 4.5, 180, 2); P(7.4, 4.6, 180, 3); P(8.9, 5.6, 135, 0, 0); P(6.5, 6.4, 180, 0, 0); }
      if (v === 3) { P(5.2, 4.6, 0, 2); P(6.9, 4.6, 0); P(3.3, 4.0, 270, 0, 0); P(8.8, 5.6, 110, 3, 0); P(5.2, 6.5, 200, 0, 0); P(7.0, 6.5, 170, 4, 0); }
      if (v > 3) { const n = v === 4 ? 7 : 8; for (let i = 0; i < n; i++) { const a = Math.round(((i + 0.5) / n) * 360), q = (a * Math.PI) / 180; P(6 + Math.sin(q) * 2.55, 4.6 - Math.cos(q) * 1.7, (a + (v === 4 ? 0 : 180)) % 360, [0, 2, 0, 3, 0, 1, 0, 4][i], 0); } if (v === 5) S.at('chair', 6, 4.6, 180, { c: 0xb0573a }, { y: 0.25 }); }
      S.note(7, 10, 2, 25); S.note(8, 0, 0, 24, 1); S.note(0, 7, 3, 13, 1);
    },
  },
  {
    id: 'booth', name: 'CAR PARK', biome: PARKING, w: 13, h: 12, note: 26, revs: 5, thing: ['booth', 'barrier', 'swivel', 'car', 'shroud'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.parkY, M.parkFloor, M.concCeil, 285).rect(0, 0, 13, 12), v = Math.min(rev, 4), no = [7, 8, 1, 7, 0][v];
      S.port(0, 2, 3, E_OPEN, 3).port(12, 8, 1, E_WIDE, 2).port(3, 11, 2, E_WIDE, 2);
      S.lights('batten', 4, 4, 0, 1, 21, 0, (a, b) => a > 3 && a < 9 && b > 3 && b < 8);
      // you must remember the number. It is a different one
      S.at('booth', 6.5, 5.2, 180, { on: 1 }); S.at('swivel', [6.5, 6.5, 5.0, 6.5, 3.8][v], [5.3, 5.3, 7.4, 5.3, 6.6][v], [180, 20, 160, 0, 90][v], {}, { y: v === 2 || v === 4 ? 0 : 0.06 }); S.at('barrier', 7.6, 4.9, 90, { up: v === 3 ? 1 : 0, l: 2.6 }); S.at('floornum', 6.5, 8.0, 0, { i: no, w: 1.4, c: 0xe8bc3c });
      if (v === 3) S.at('shroud', 9.0, 3.4, 90, { c: 0x9a9c98 }); if (v === 4) S.at('car', 9.0, 3.4, 90, { on: 1, n: 4, c: 0x7d8c8f });
      S.note(7, 11, 2, 26); S.note(9, 0, 0, 19, 1); S.note(0, 8, 3, 15, 1);
    },
  },
  {
    id: 'school', name: 'SCHOOL', biome: SCHOOL, w: 12, h: 13, note: 27, revs: 5, thing: ['schooldesk', 'blackboard', 'desk', 'alphabet'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.schoolWallO, M.vctCream, M.ceilW, 300).rect(0, 0, 12, 13), v = Math.min(rev, 4);
      S.port(0, 9, 3, E_WIDE, 2).port(11, 11, 1, E_DOOR).port(4, 12, 2, E_WIDE, 2);
      S.lights('troffer', 3, 3, 1, 1, 9.5);
      // what is on the wall is true. They have been told not to turn around, and they do it one after the other
      S.wall(5, 0, 0, 'blackboard', { i: Math.min(v, 3), w: 4.7, h: 1.5 }, 1.58, 0.6); S.wall(5, 0, 0, 'alphabet', { w: 4.7 }, 2.62, 0.6); S.at('desk', 8.9, 1.7, 0, { w: 1.2, c: 0xd0b088 });
      const order = [9, 2, 12, 7, 4, 15, 10, 1, 14, 3, 8, 13, 0, 5, 11], n = [0, 1, 6, 15, 0][v]; for (let k = 0; k < 16; k++) S.at('schooldesk', 2.6 + (k & 3) * 2.25, 3.4 + (k >> 2) * 1.35, order.indexOf(k) >= 0 && order.indexOf(k) < n ? 180 : 0, { up: v === 4 ? 1 : 0 }); if (v === 4) S.at('schooldesk', 5.9, 1.75, 180, {});
      S.note(8, 12, 2, 27); S.note(0, 6, 3, 1, 1); S.wall(11, 8, 1, 'clock', { i: 0, a: 120, a2: 130 }, 2.1, 0, { ident: false });
    },
  },
  {
    id: 'stop', name: 'BUS STOP', biome: STREET, w: 14, h: 12, note: 30, revs: 6, thing: ['busstop', 'mannequin'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.skyWall, M.paving, M.skyPanelS, 420).rect(0, 0, 14, 12), v = Math.min(rev, 5), s = g.s;
      S.port(0, 8, 3, E_OPEN, 2).port(13, 9, 1, E_WIDE, 2).port(4, 11, 2, E_WIDE, 2);
      // the road comes out of the sky on one side and goes back into it on the other
      S.each(0, 0, 14, 1, (c) => { s.fMat[c] = M.lawn; }).each(0, 1, 14, 3, (c) => { s.fMat[c] = M.road; s.floorH[c] = -12; }).lights('skyglow', 3, 3, 1, 1, SKY); R.light!.col = 8;
      for (let i = 0; i < 4; i++) S.at('bayline', 1.75 + i * 3.5, 2.5, 90, { l: 2.4, w: 0.12 }, { ident: false });
      // one stands in it and looks to the left. That is what they were told, and so they do
      const B = (a: number, b: number, yaw: number, i: number): void => { S.at('busstop', a, b, yaw, { i }); }, P = (a: number, b: number, yaw = 270, k = 0): void => { S.at('mannequin', a, b, yaw, { v: k, c: 0xffffff }); };
      if (v === 4) { B(6.6, 5.3, 180, 2); P(5.8, 6.3, 180); P(7.4, 6.3, 180, 2); } else B(6.6, 5.6, 0, [0, 1, 1, 0, 0, 3][v]);
      if (v === 2) P(7.2, 5.4); if (v === 3) for (let i = 0; i < 6; i++) P(5.7 + i * 0.82, 4.55, 270, [0, 0, 2, 0, 3, 0][i]); if (v === 5) for (let i = 0; i < 7; i++) P(3.4 + i * 1.1, 2.5, 270, [0, 0, 2, 0, 0, 1, 0][i]);
      S.note(8, 11, 2, 30); S.note(9, 0, 0, 32, 1); S.note(0, 6, 3, 31, 1);
    },
  },
  {
    id: 'moon', name: 'MOON', biome: NIGHT, w: 14, h: 13, note: 35, revs: 6, thing: ['moon', 'stepladder', 'chair'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.nightHedge, M.lawn, M.nightPanel, 600).rect(0, 0, 14, 13), v = Math.min(rev, 5), A = (a: number, b: number, q: number, y: number, c = 0, i = 2.6): void => { S.at('moon', a, b, 0, { r: q, y, chain: c, i }); };
      S.port(0, 3, 3, E_OPEN, 2).port(13, 9, 1, E_WIDE, 2).port(5, 12, 2, E_WIDE, 2); S.lights(DIM.type, 6, 6, 1, 1, 1.9); R.light!.col = DIM.col;
      // it has been let down so that somebody can get at it. Nobody has
      if (v === 0) A(7, 5.6, 1.5, 3.4, 1.1); if (v === 1) { A(7, 5.6, 1.5, 2.15, 2.35); S.at('stepladder', 5.3, 6.9, 235, { h: 2.4 }); } if (v === 2) { A(7, 5.6, 1.5, 1.44); S.at('stepladder', 9.4, 5.0, 85, { h: 2.4 }); } if (v === 3) A(3.4, 8.6, 1.5, 1.44);
      if (v === 4) { A(7, 5.0, 1.5, 3.4, 1.1, 2.2); A(9.4, 8.4, 0.9, 0.86, 0, 2.6); A(4.2, 7.8, 0.5, 0.47, 0, 3); } if (v === 5) { S.at('chair', 7, 5.6, 200, { c: 0xe9e6da }); A(7, 5.6, 0.21, 0.68, 0, 7); }
      S.note(9, 12, 2, 35); S.note(4, 0, 0, 36, 1); S.note(0, 8, 3, 8, 1);
    },
  },
  {
    id: 'plane', name: 'AEROPLANE', biome: AIRPORT, w: 15, h: 14, note: 39, revs: 6, thing: ['plane', 'suitcase'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.airWall, M.airCarpet, M.airCeil, 510).rect(0, 0, 15, 14), v = Math.min(rev, 5);
      S.port(0, 9, 3, E_OPEN, 3).port(14, 10, 1, E_WIDE, 2).port(6, 13, 2, E_WIDE, 3);
      S.lights('slot', 3, 3, 1, 1, 15, 0, (a, b) => a > 5 && a < 9 && b < 8);
      // it has arrived. Nobody had told them that it stays outside
      S.wall(7, 0, 0, 'plane', [{ l: 6.6 }, { l: 8.8, lit: 1 }, { l: 7.4, flip: 1 }, { l: 8.8, m: M.airCarpet }, { l: 7.6, twin: 1, lit: 1 }, { none: 1 }][v]);
      for (const [a, b] of [[3.4, 9.4], [10.6, 9.4], [3.4, 11.4], [10.6, 11.4]]) S.at('gateseats', a, b, 0, { n: 6, c: 0x25282d }, { ident: false });
      S.at('gatesign', 11.6, 3.4, 0, { i: 0, h: 5.1 }, { ident: false }); S.at('desk', 12.2, 2.2, 180, { w: 1.4, c: 0xdfe3e2 }, { ident: false }); S.at('monitor', 12.1, 2.35, 180, {}, { y: 0.745, ident: false });
      if (v === 1) S.at('suitcase', 7, 9.3, 0, { c: 0x7a3b34 }); if (v === 4) for (const e of [-1, 1]) S.at('suitcase', 7 + e * 0.5, 9.6, 0, { c: 0x7a3b34 }); if (v === 5) for (let i = 0; i < 12; i++) S.at('suitcase', 5.4 + (i % 4) * 1.05, 2.2 + (i >> 2) * 1.1, 0, { c: [0x2f4a63, 0x1b1d20, 0x7a3b34, 0x4b5a48, 0x8d9296][(i * 3) % 5], h: [0.64, 0.52, 0.72][i % 3] });
      S.note(10, 13, 2, 39); S.note(0, 6, 3, 38, 1); S.note(14, 7, 1, 40, 1);
    },
  },
  {
    id: 'train', name: 'TRAIN', biome: METRO, w: 16, h: 13, note: 42, revs: 6, thing: ['trainset'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.metroY, M.metroFloor, M.metroCeil, 390).rect(0, 0, 16, 13), v = Math.min(rev, 5), s = g.s, gone = v === 4 || v === 5;
      S.port(15, 0, 1, E_OPEN, 3).port(0, 7, 3, E_OPEN, 3).port(15, 8, 1, E_WIDE, 2).port(6, 12, 2, E_WIDE, 3); S.lights('slot', 3, 3, 1, 5, 13, 90, (_a, b) => b < 4);
      // it is as wide as the room. One can get on, and at the other end one can get off; it has not gone anywhere, though the windows say it has
      S.each(0, 0, 16, 3, (c) => { s.ceilH[c] = 230; s.ident[c] = 1; s.wMat[c] = gone ? M.tunnel : M.carWall; s.fMat[c] = gone ? M.concFloor : M.carFloor; s.cMat[c] = gone ? M.tunnel : M.carCeil; });
      const t = ([{ i: 24 }, { on: 0, open: 4 }, { up: 1, i: 20 }, { i: 22, qk: M.metroY }] as PropParams[])[v]; if (t) S.at('trainset', 8, 1.5, 90, t);
      if (v === 4) { S.at('carriage', 8, 1.4, 90, { l: 11, on: 1, head: 2, qx: 0.42, qy: 0.42, qz: 0.42 }, { y: 0.41 }); S.at('track', 8, 1.4, 90, { l: 38, third: 0, qx: 0.42, qy: 0.42, qz: 0.42 }); } // somebody has been playing with it
      if (v === 5) { for (const a of [4, 12]) S.at('track', a, 1.5, 90, { l: 9.6, flush: 1 }); S.wall(0, 1, 3, 'tunnelmouth', { bare: 1, w: 3.44, h: 2.28 }); S.at('shells', 8, 1.5, 0, { n: 3, c: 0x8a4a2c, m: M.metroY }); }
      const o = { ident: false }; for (let i = 0; i < 8; i++) S.at('edging', 1 + i * 2, 3.5, 270, { t: i === 2 || i === 5 ? 2 : 0 }, o); for (const a of [4, 12]) S.at('roundcol', a, 7, 0, { w: 0.7, h: 3.9, m: M.metroW }, o);
      S.at('shells', 8, 7.4, 0, { n: 4, two: 1, c: 0xd8742a, m: M.metroW }, o); S.at('nextboard', 8, 5.4, 0, { i: 1, h: 3.9 }, o); S.at('nameplate', 4, 9.6, 0, { hang: 1, h: 3.9 }, o); S.at('nameplate', 12, 9.6, 0, { hang: 1, h: 3.9 }, o);
      S.wall(2, 12, 2, 'adframe', { i: 4, w: 2.6 }, 1.75, 0, o); S.wall(12, 12, 2, 'adframe', { i: 4, w: 2.6 }, 1.75, 0, o); S.at('bin', 14.4, 11.4, 0, {}, o); S.note(9, 12, 2, 42); S.note(0, 5, 3, 43, 1); S.note(15, 6, 1, 41, 1);
    },
  },
  {
    id: 'film', name: 'FILM', biome: CINEMA, w: 13, h: 14, note: 46, revs: 7, thing: ['filmscreen'],
    build(g, R, x, z, rev, r) {
      // revisions from 1000 on are what is on, not what is there
      const S = new Site(g, R, x, z, r).skin(M.cineBlue, M.cineCarpet, M.cineBlack, 510).rect(0, 0, 13, 14), on = rev >= 1000, v = Math.min(6, on ? rev - 1000 : rev);
      S.port(0, 11, 3, E_WIDE, 2).port(12, 1, 1, E_DOOR).port(5, 13, 2, E_WIDE, 3); S.lights('downlight', 4, 4, 2, 1, 105);
      S.each(0, 0, 13, 1, (c) => { g.s.wMat[c] = M.cineRed; g.s.ident[c] = 1; }); S.wall(6, 0, 0, 'filmscreen', { w: 8.8, y: 0.8, i: 4.6, live: 1 });
      // seven rows of eighteen. One of the seats is for somebody, and it is in the third row
      const mine = (j: number, k: number): boolean => j === 2 && k === 1; for (let j = 0; j < 7; j++) for (let k = 0; k < 3; k++) S.at('cineseats', 3.5 + k * 3, 4.5 + j, 0, { n: 6, c: 0x8a1d24, still: 1, ...(v === 6 ? (on ? {} : { all: 1 }) : on && v === 3 ? (mine(j, k) ? { all: 1 } : { all: 1 }) : mine(j, k) ? { down: 3 } : {}) });
      if (on) { // nobody has told them that it is being recorded
        const P = (j: number, k: number, i: number): void => { S.at('somebody', 3.5 + k * 3 + ((i - 2.5) * 0.6) / CELL, 4.5 + j, 0, { sit: 1 }); }, you = (n: number): void => { S.at('somebody', 6.5, 12, 0, { you: n }); };
        if (v === 1) P(2, 1, 3); if (v === 3) for (let j = 0; j < 7; j++) for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) if (!mine(j, k) || i !== 3) P(j, k, i); if (v === 2 || v === 4) you(1); if (v === 4) you(3); if (v === 5) you(2);
      }
      const o = { ident: false }; for (const [a, d] of [[0, 3], [12, 1]] as const) for (const b of [3, 6, 9]) S.wall(a, b, d, 'sconce', { on: 1, i: 40, s: 1.2 }, 2.35, 0, o); for (const b of [5, 7, 9]) for (const a of [1.96, 11.04]) S.at('aislelight', a, b + 0.34, 0, {}, o);
      S.note(9, 13, 2, 46); S.note(0, 8, 3, 44, 1);
    },
  },
  {
    id: 'spiral', name: 'SPIRAL STAIRS', biome: POOLS, w: 12, h: 13, note: 37, revs: 5,
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.netTile, M.netTile, M.netTile, 330).rect(0, 2, 12, 11).rect(6, 0, 3, 2), v = Math.min(rev, 4), s = g.s, deep = -60;
      S.port(0, 10, 3, E_OPEN, 2).port(11, 4, 1, E_WIDE, 2).port(9, 12, 2, E_WIDE, 2); S.lights('dome', 3, 3, 1, 2, 5, 0, (a, b) => a < 9 && b < 10, 0); R.mood = 'spiral';
      // water from wall to wall, but for a strip on two sides. One gets out of it at the front
      const pool = (c: number, f: number): void => { s.floorH[c] = f; s.wet[c] = 255; s.ident[c] = 1; }; S.each(0, 2, 9, 7, (c) => pool(c, deep)).each(0, 9, 9, 1, (c) => pool(c, deep / 2)).each(6, 0, 3, 2, (c) => { pool(c, deep); s.ceilH[c] = 240; });
      const q = upFrom(x + 5, z + 5, 0, 330, deep); putUp(s, q, true, deep, { sun: Math.round(EDGE - q.y), fall: FALL }); S.at('ringwall', 7.5, 2, 0, { w: 3.6, h: 3.3, r: 1.3, y: -0.06, t: 0.24, m: M.netTile }, { y: 0.6 });
      // the sun is about to go down. It has been told to wait
      const sun = { h: SILL[1], az: -20, el: 5.4, i: 2.6, s: 3 }; S.wall(6, 12, 2, 'lowsun', { ...sun, w: 3.4, nu: 3 }, SILL[0], -0.78); S.wall(4, 12, 2, 'lowsun', { ...sun, w: 1.7, nu: 2 }, SILL[0], -0.05);
      // whose chair is this? It gets a little further each time
      const chair = (n: number, u = 1.9): void => { const a = ((FIRST + ((n + 0.5) * 360) / STEPS) * Math.PI) / 180, cx = (x + 5) * CELL + Math.cos(a) * u, cz = (z + 5) * CELL + Math.sin(a) * u; addProp(s, 'chair', cx, (q.y + 18 * n) / 100, cz, Math.round((a * 180) / Math.PI), { c: 0xb0573a }, { ident: true }); };
      if (v === 1) S.at('chair', 7.5, 0.8, 180, { c: 0xb0573a }); if (v === 2) S.at('chair', 3.1, 7.7, 20, { c: 0xb0573a }); if (v === 3) chair(4); if (v === 4) for (const n of [3, 6, 9, 12, 15, 18]) chair(n);
      S.note(11, 8, 1, 37); S.note(9, 12, 2, 4, 1); S.wall(11, 11, 1, 'lifering', {}, 1.35, 0, { ident: false });
    },
  },
  {
    id: 'plan', name: 'HOME', biome: HOME, w: 14, h: 12, note: 20, revs: 6, thing: ['homeplan', 'table', 'chair', 'bed', 'sofa', 'crt', 'floorlamp', 'wardrobe', 'stove', 'counter', 'tub', 'dog', 'plate'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.homeWall, M.homeFloor, M.homeCeil, 285).rect(0, 0, 14, 12), v = Math.min(5, rev);
      S.port(0, 9, 3, E_WIDE, 2).port(13, 2, 1, E_DOOR).port(6, 11, 2, E_WIDE, 2); S.lights('dome', 4, 4, 3, 1, 112);
      // everything is where they said it is. What has been checked is there, and does not have to be drawn any more
      const F = FURNITURE, there: Record<number, string[]> = { 1: ['table', 'stove', 'sink'], 2: ['table', 'stove', 'sink', 'bed', 'lamp', 'wardrobe'], 3: ['table', 'stove', 'sink', 'bed', 'lamp', 'wardrobe', 'sofa', 'tv', 'dog'], 4: Object.keys(F) }, is = there[v] ?? [], put = (k: keyof typeof F, type: string, yaw: number, p: PropParams, y = 0, dz = 0): void => { if (is.includes(k)) S.at(type, 7 + F[k][0] / CELL, 6 + (F[k][1] + dz) / CELL, yaw, p, { y }); };
      put('table', 'table', 0, { w: 1.6, l: 0.9, wood: 1, c: 0x9a744c }); put('table', 'plate', 0, {}, 0.755, 0.24); for (const [a, d] of [[-0.45, 0.72], [0.45, 0.72], [-0.45, -0.72], [0.45, -0.72]]) if (is.includes('table')) S.at('chair', 7 + (F.table[0] + a) / CELL, 6 + (F.table[1] + d) / CELL, d > 0 ? 0 : 180, { wood: 1, c: 0xa9825a });
      put('stove', 'stove', 180, {}, 0, -0.3); put('sink', 'counter', 180, { w: 1.2, sink: 1 }, 0, -0.3); put('bed', 'bed', 180, { w: 1.6, l: 2, c: 0x5f7486 }, 0, -1); put('lamp', 'floorlamp', 0, { on: 1 }); put('wardrobe', 'wardrobe', 180, { w: 1.6, ajar: 12 }, 0, -0.3);
      put('sofa', 'sofa', 0, { n: 3, c: 0x6d5646 }, 0, 0.45); put('tv', 'crt', 180, { on: 1 }); put('dog', 'dog', 0, { v: 1 }); put('tub', 'tub', 180, {}, 0, -0.37); put('cot', 'bed', 180, { w: 0.9, l: 1.9, c: 0xb0573a }, 0, -0.95);
      const you = [[0, 3.5], [-2.4, 2.2], [2.9, -2.9], [3.7, 1.1], null, null][v]; S.at('homeplan', 7, 6, 0, { no: is.join(' '), ...(you ? { x: you[0], z: you[1] } : {}), m: v === 4 ? 1 : v === 5 ? 2 : 0 }); if (v === 5) S.at('homeplan', 7, 6, 11, { c: 0xc23a2c, x: 0, z: 3.5 }, { y: 0.002 }); // that was not it either
      S.note(9, 11, 2, 20); S.note(4, 0, 0, 21, 1); S.note(0, 4, 3, 13, 1);
    },
  },
  {
    // a room with a table in it, and on the table the room. What is to the right of it is the top of that table, for whoever is small enough
    id: 'model', name: 'THIS ROOM', biome: OFFICE, w: 19, h: 11, note: 23, revs: 4,
    build(g, R, x, z, rev, r) {
      const W = 12, D = 11, O = 7, S = new Site(g, R, x, z, r).skin(M.paintTeal, M.carpetRed, M.ceilW, 300).rect(0, 0, W + O, D), v = Math.min(3, rev), s = g.s, out = v > 1;
      S.port(0, 7, 3, E_WIDE, 2).port(9, 0, 0, E_DOOR).port(3, 10, 2, E_WIDE, 2);
      S.each(W, 0, O, D, (c) => { s.floorH[c] = -20; s.ceilH[c] = 900; s.fMat[c] = s.wMat[c] = s.cMat[c] = M.nothing; }).mark(W, 0, O, D).mark(W - 1, 4, 1, 3).edge(W - 1, 0, 1, E_WALL, D); if (out) S.edge(W - 1, 5, 1, E_DOOR);
      const lid = (a: number, b: number): boolean => a > 1 && a < W - 2 && b > 1 && b < D - 2; S.lights('troffer', 3, 3, 1, 1, 7.4, 0, (a, b) => a >= W || lid(a, b)); S.mark(2, 2, W - 4, D - 4);
      if (v) { // somebody has taken the lid off
        S.each(2, 2, W - 4, D - 4, (c) => { s.ceilH[c] = 312; s.cMat[c] = M.nothing; s.wMat[c] = M.foamEdge; }); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) S.at('skyglow', 3 + i * 2, 2 + ((j + 0.5) * (D - 4)) / 3, 0, { w: 2.4, l: ((D - 4) * CELL) / 3, i: 0.42, c: 0 }, { y: 3.11 });
      } else for (const a of [4, 7]) for (const b of [4, 7]) S.at('troffer', a + 0.5, b + 0.5, 0, { on: 1, i: 7.4 }, { y: 3 });
      const doors = `3:7:2:225 0:9:1:210 2:3:2:225${out ? ' 1:5:1:210' : ''}`; S.at('drawingtable', W / 2, D / 2, 0, { w: W, l: D, o: O, v }); S.at('scalemodel', W / 2, D / 2, 0, { w: W, l: D, h: 300, doors, v, ...(v === 3 ? { still: 1 } : {}) }, { y: TABLE.h }); if (v) S.at('spares', W / 2, D / 2, 0, { v });
      const big = (kx: number, kz: number, p: PropParams, yaw = 0): void => { S.at('unseen', W / 2 + (kx * 10) / CELL, D / 2 + (kz * 10) / CELL, yaw, p); }; for (const [a, b, q, h] of Object.values(KIT)) big(a, b, { r: Math.round(q * 1000) / 100, h: Math.round(h * 1000) / 100 }); for (const [a, b, yaw] of SPARE[v]) if (v === 1) big(a, b, { w: 0.5, l: 1.8, h: 0.4 }, 40); else big(a, b, { r: 0.24, h: 1.8 }, yaw);
      if (!out) S.wall(W - 1, 5, 1, 'door', { c: 0xc9c0a8, hy: 1, hx: 0.82 });
      const o = { ident: false }; S.wall(4, 0, 0, 'sofa', { n: 3, c: 0xc8962f }, 0, 0, o); S.wall(6, 0, 0, 'floorlamp', { on: 1 }, 0, 0.1, { ...o, out: 0.3 }); S.wall(11, 0, 0, 'plant', { h: 1.8 }, 0, 0, o); S.wall(0, 2, 3, 'shelf', { w: 1.1 }, 0, 0, { ...o, seed: 3 }); S.wall(0, 3, 3, 'shelf', { w: 1.1 }, 0, 0, { ...o, seed: 4 }); S.wall(0, 5, 3, 'picture', { i: 3, s: 0.9, c: 0xa88a4c }, 1.55, 0, o); S.wall(8, 10, 2, 'picture', { i: 6, s: 0.8, c: 0xa88a4c }, 1.55, 0, o); S.wall(9, 10, 2, 'picture', { i: 1, s: 0.8, c: 0xa88a4c }, 1.55, 0, o);
      S.at('sofa', 10.6, 9.4, 315, { n: 1, c: 0x2f5a4c }, o); S.at('roundtable', 9.5, 9.7, 0, { r: 0.28, h: 0.5 }, o); S.wall(11, 2, 1, 'radiator', {}, 0.1, 0, o);
      S.note(6, 10, 2, 23); S.note(2, 0, 0, 21, 1); S.note(11, 8, 1, 13, 1);
    },
  },
  {
    // an evening, behind glass. One can get in, there is a door on the left. On the television in there is what can be seen from out here
    id: 'habitat', name: 'EVENING', biome: MUSEUM, w: 13, h: 11, note: 13, revs: 5, thing: ['somebody', 'sofa', 'crt', 'dresser', 'rug', 'floorlamp', 'roundtable', 'mug', 'plate', 'plant', 'picture', 'clock', 'standcard', 'wallcard', 'cleaning', 'window', 'curtain', 'radiator'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.colWall, M.colFloor, M.colCeil, 390).rect(0, 0, 13, 11), v = Math.min(4, rev), s = g.s, X = 3, W = 6, D = 4, mid = X + W / 2;
      S.port(0, 6, 3, E_WIDE, 2).port(12, 7, 1, E_DOOR).port(5, 10, 2, E_WIDE, 2);
      S.each(X, 0, W, D, (c) => { s.ceilH[c] = 250; s.fMat[c] = M.homeFloor; s.wMat[c] = M.homeWall; s.cMat[c] = M.homeCeil; }).mark(X, 0, W, D).edge(X, 0, 3, E_WALL, D).edge(X + W - 1, 0, 1, E_WALL, D).edge(X, 1, 3, E_DOOR);
      S.lights('spotlight', 4, 5, 1, 4, 1300, 0, (a, b) => b < D && a >= X && a < X + W); S.at('dome', 1.5, 1.4, 0, { i: 170, c: 1, r: 8 }, { y: 3.9 }); S.at('dome', mid, 2.1, 0, { i: 120, c: 3, r: 9 }, { y: 2.5 });
      S.at('pane', mid, D, 180, { w: W * CELL - 2 * HALF, h: 2.5, rw: W * CELL, rd: D * CELL });
      // what an evening is made of
      const tv = 0.29 / CELL, back = 3.3; S.wall(5, 0, 0, 'dresser', { w: 1.7, h: 0.56, n: 2 }, 0, CELL / 2); S.at('crt', mid, tv, 180, { k: 1, s: 0.86, cx: -0.7, cz: -8.2, cy: 2.0, ca: 180, cd: 17 }, { y: 0.575 }); S.at('rug', mid, 1.55, 0, { w: 3.2, l: 2, c: 0x6b3a30, c2: 0xb79a68 }); S.at('sofa', mid, back / CELL, 0, { n: 3, c: 0x8a5a3c });
      S.at('floorlamp', X + 0.5, 0.5, 0, { on: 1 }); S.at('plant', X + W - 0.5, 0.5, 0, { h: 1.5 }); S.at('roundtable', X + W - 0.62, 2.35, 0, { r: 0.3 }); S.at('mug', X + W - 0.7, 2.3, 40, {}, { y: 0.745 }); S.at('plate', X + W - 0.52, 2.45, 0, {}, { y: 0.745 });
      S.wall(4, 0, 0, 'picture', { i: 4, s: 0.55, c: 0x9a7740 }, 1.55, -0.1); S.wall(7, 0, 0, 'clock', { i: 0 }, 1.85, 0.1); S.wall(X + W - 1, 1, 1, 'window', { w: 1.3, h: 1.15, st: 1 }, 0.95, 0); for (const k of [-1, 1]) S.wall(X + W - 1, 1, 1, 'curtain', { w: 0.42, h: 2.15, c: 0x9c6b45, rod: 0 }, 0.05, k * 0.82); S.wall(X + W - 1, 3, 1, 'wallcard', { t: 'VISITORS|THEY LOOK AT US|UNTIL WE CLOSE', w: 0.5 }, 1.5, -0.1); S.wall(X, 2, 3, 'picture', { i: 7, s: 0.5, c: 0x9a7740 }, 1.55, 0);
      // and those it belongs to
      const sit = (k: number): void => { S.at('somebody', mid + (k * 0.62) / CELL, (back - 0.62) / CELL, 0, { sit: 1 }); }, up = (k: number, l: number, yaw: number, p: PropParams = {}): void => { S.at('somebody', mid + k, l, yaw, p); };
      if (v < 3) sit(-1); if (!v) sit(1); if (v === 1) up(1.35, 2.95, 172); if (v === 2) S.at('cleaning', 1.45, 1.55, 0, {}); if (v === 3) { up(-0.56, D - 0.33 / CELL, 180, { pane: 1 }); up(0.54, D - 0.33 / CELL, 180, { pane: 1 }); }
      S.at('standcard', X + W - 0.35, D + 0.55, 194, { t: ['EVENING|THEY SIT LIKE THIS|UNTIL IT IS OVER', 'EVENING|ONE OF THEM|HAS HEARD SOMETHING', 'EVENING|ONE OF THEM|IS BEING CLEANED', 'EVENING|DO NOT BE AFRAID|THEY LIKE VISITORS', 'EVENING|PLEASE TAKE A SEAT|THE DOOR IS OPEN'][v] });
      const o = { ident: false }; S.wall(2, 2, 1, 'sign', { i: 'sign_staff' }, 1.5, 0, o); S.at('gallerybench', mid, 7.4, 0, { w: 2.2 }, o); S.wall(12, 5, 1, 'chair', { c: 0x2b2c30 }, 0, 0, { ident: false, out: 0.27 }); S.wall(2, 10, 2, 'photo', { i: 3, w: 1.1, c: 0xb9b5a8 }, 1.55, 0, o); S.wall(3, 10, 2, 'photo', { i: 8, w: 0.8, c: 0xb9b5a8 }, 1.55, 0, o); S.wall(9, 10, 2, 'emptyframe', { w: 1.3, h: 0.95 }, 1.55, 0, o); S.wall(0, 9, 3, 'photo', { i: 6, w: 1.1, c: 0xb9b5a8 }, 1.55, 0, o); S.wall(12, 9, 1, 'emptyframe', { w: 0.8, h: 1.1 }, 1.6, 0, o);
      S.note(3, 10, 2, 13); S.note(0, 4, 3, 11, 1); S.note(12, 3, 1, 46, 1);
    },
  },
  {
    // six of them went to see one, in the dark. This is where they talked about it, and here it stands. Nobody mentions it, and all the chairs look the other way
    id: 'elephant', name: 'ELEPHANT', biome: OFFICE, w: 12, h: 10, note: 21, revs: 5, thing: ['elephant', 'slip', 'word'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.paintWhite, M.carpetTile, M.ceilW, 330).rect(0, 0, 12, 10), v = Math.min(4, rev), X = 6.2, Z = 5.7;
      S.port(0, 6, 3, E_WIDE, 2).port(11, 3, 1, E_DOOR).port(8, 9, 2, E_WIDE, 2);
      S.lights('troffer', 3, 3, 1, 1, 9.2); S.at('elephant', X, Z, 270, { v }); S.mark(3, 4, 6, 4);
      // where each of them stood, and what they had hold of
      ([[0.1, 1.5, 180], [-0.75, -1.32, 0], [2.1, 0, 90], [-1.5, 1.62, 180], [-3.0, 0.1, 270], [-2.25, -1.3, 0]] as const).forEach(([a, b, yaw], i) => { S.at('word', X + a / CELL, Z + b / CELL, yaw, { t: `${i + 1} STOOD HERE`, h: 0.085, fl: 1, c: 0x24407a }); });
      S.wall(5, 0, 0, 'whiteboard', { w: 2.3 }, 1.5, CELL / 2, { ident: false }); const say = (t: string, y: number, h: number, c: number): void => { S.wall(5, 0, 0, 'word', { t, h, c }, y, CELL / 2, { out: 0.024 }); }; if (v < 4) { say('WHAT IT IS', 1.87, 0.085, 0x1c2f66); SIX.forEach((t, i) => say(`${i + 1}: ${t}`, 1.725 - i * 0.105, 0.066, 0x1b1b20)); } else { say('ANYTHING ELSE?', 1.7, 0.12, 0x1c2f66); say('NO', 1.4, 0.16, 0x1b1b20); } if (v === 3) S.wall(7, 0, 0, 'word', { t: 'CLOSER', h: 0.12, c: 0x9a1510, tilt: 5 }, 1.6, 0);
      const o = { ident: false }; S.at('table', 6, 2, 0, { w: 4.2, l: 1.1, k: 1, c: 0xb9b19a }, o); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) S.at('swivel', 4.85 + i * 1.15, 2 + s * 0.78, [4, 352, 9, 356, 347, 6][i * 2 + (s > 0 ? 1 : 0)], {}, o); // all of them
      S.wall(2, 9, 2, 'slip', { t: 'ELEPHANT|SIX WENT TO SEE ONE.|IT WAS DARK.|EACH HAD HOLD OF IT.|THEY ALL AGREE THAT|IT WAS THERE.' }, 1.52, 0.1);
      S.wall(0, 4, 3, 'clock', { i: 0, a: 200, a2: 310 }, 2.0, 0, o); S.wall(11, 6, 1, 'plant', { h: 1.6 }, 0, 0, o); S.wall(11, 8, 1, 'cooler', {}, 0, 0, o); S.wall(2, 0, 0, 'filecab', { n: 4 }, 0, 0, o); S.note(4, 9, 2, 21); S.note(10, 0, 0, 13, 1); S.note(0, 2, 3, 23, 1);
    },
  },
  {
    // the chair has arms, the table has legs, the lamp has a foot. Nobody has told them what else one does with those
    id: 'parts', name: 'FURNITURE', biome: HOME, w: 11, h: 10, note: 20, revs: 5, thing: ['bodychair', 'bodytable', 'footlamp', 'oddments'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.wpMoss, M.homeFloor, M.homeCeil, 270).rect(0, 0, 11, 10), v = Math.min(4, rev), o = { ident: false };
      S.port(0, 6, 3, E_WIDE, 2).port(10, 2, 1, E_DOOR).port(6, 9, 2, E_WIDE, 2);
      S.lights('dome', 4, 4, 1, 1, 96); S.at('rug', 4.6, 4.4, 0, { w: 3.6, l: 2.7, c: 0x6b2f2b, c2: 0xb99a63 }, o); S.wall(4, 0, 0, 'crt', { k: 2, s: 0.66 }, 0, CELL / 2, { ...o, out: 0.34 });
      const chair: [number, number, number, number][] = [[4.6, 4.5, 0, 0], [4.6, 4.3, 4, 1], [5.6, 5.0, 182, 2], [9.35, 4.75, 357, 2]], table: [number, number, number, number][] = [[7.7, 4.6, 0, 0], [7.7, 4.6, 0, 1], [7.4, 5.9, 180, 2], [9.3, 6.5, 270, 2]], lamp: [number, number, number, number][] = [[3.2, 5.5, 24, 0], [3.5, 5.2, 40, 34], [3.9, 6.1, 178, 12], [9.45, 3.55, 2, 0]];
      if (v < 4) { const at = (type: string, [a, b, yaw]: readonly number[], p: PropParams, y = 0): void => { S.at(type, a, b, yaw, p, { y }); }; at('bodychair', chair[v], { v: chair[v][3] }); at('bodytable', table[v], { v: table[v][3] }); at('footlamp', lamp[v], { on: 1, i: 7, bow: lamp[v][3] }); at('oddments', table[v], {}, v === 1 ? 0.835 : 0.74); }
      else { S.at('oddments', 7.7, 4.6, 0, { dry: 1 }); for (const [a, b, q] of [[4.6, 4.5, 0.24], [7.7, 4.6, 0.5]]) for (const i of [-1, 1]) for (const j of [-1, 1]) S.at('dent', a + (i * q) / CELL, b + (j * 0.22) / CELL, 0, {}, { ident: true }); S.at('dent', 3.2, 5.5, 24, {}); for (const [a, b, yaw, n] of [[9.75, 2.62, 68, 13], [9.6, 2.98, 70, 12], [9.7, 2.8, 41, 7]]) S.at('tracks', a, b, yaw, { n, c: 0x1c130c, d: 11 }, { y: 0.0 }); }
      S.mark(3, 3, 7, 5); S.wall(8, 0, 0, 'chest', { o: v === 4 ? 9 : v ? 2 : -1 }, 0, 0); S.wall(1, 9, 2, 'facedclock', { d: 0.5, a: 305, a2: 60, c: 0xc79f78, g: 0x1b1918, o: v ? 1 : 0 }, 1.72, 0);
      S.wall(2, 0, 0, 'slip', { t: v < 4 ? 'FURNITURE|THE CHAIR HAS ARMS.|THE TABLE HAS LEGS.|THE LAMP HAS A FOOT.|WE ASKED EVERYBODY.|NOBODY IS MISSING ANY.' : 'FURNITURE|THE CHAIR HAD ARMS.|THE TABLE HAD LEGS.|WE FORGOT TO ASK|WHAT LEGS ARE FOR.' }, 1.5, 0);
      S.wall(0, 3, 3, 'picture', { i: 5, s: 0.9, c: 0x6d4a2e }, 1.55, 0, o); S.wall(10, 7, 1, 'radiator', { w: 1.1 }, 0.1, 0, o); S.wall(0, 8, 3, 'plant', { h: 1.5 }, 0, 0, o); S.note(9, 9, 2, 20); S.note(3, 9, 2, 13, 1); S.note(10, 5, 1, 0, 1);
    },
  },
  {
    // a picture of a corridor, painted across everything that stands about in front of a wall. There is one place it is right from. From there it is a corridor
    id: 'paint', name: 'PICTURE', biome: STUDIO, w: 11, h: 14, note: 17, revs: 4, thing: ['flat', 'mural', 'crate', 'chair', 'passer', 'word', 'tapemark'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.backWall, M.dryFloor, M.concCeil, 360).rect(0, 6, 11, 8), real = rev >= 1000, v = Math.min(3, real ? rev - 1000 : rev), X = 5, Z = 10, s = g.s, o = { ident: false }, /* the last one is a picture of a wall */ gap = real !== (v === 3);
      // what it is a picture of. It is behind the wall, and it leads somewhere
      const look = [[M.wpYellow, M.carpetY, M.ceilY, 265], [M.damaskRed, M.hotelCarpet, M.ceilPlaster, 255], [M.skyFence, M.lawn, M.skyPanelS, 285], [M.wpYellow, M.carpetY, M.ceilY, 265]][v], K = new Site(g, g.room('attractor', STUDIO, { quiet: true }), x, z, r).skin(look[0], look[1], look[2], look[3]).rect(4, 0, 2, 6);
      K.port(4, 0, 0, E_OPEN, 2).mark(4, 0, 2, 6); if (v === 2) K.at('skyglow', 4.5, 2.5, 0, { w: 2.4, l: 7.2, c: 8 }, { y: 2.84 }); else K.lights(v === 1 ? 'dome' : 'troffer', 2, 3, 0, 1, v === 1 ? 60 : 7, 0, undefined, v === 1 ? 3 : 0); if (!gap) K.wall(5, 5, 2, 'slip', { t: 'NOT FROM THIS SIDE.' }, 1.5, 0);
      S.port(0, 11, 3, E_WIDE, 2).port(10, 12, 1, E_DOOR).port(7, 13, 2, E_WIDE, 2); if (gap) g.after.push(() => { for (const i of [4, 5]) setEdge(s, x + i, z + 6, 0, E_WIDE); });
      S.lights('batten', 3, 3, 2, 1, 21); S.mark(2, 6, 6, 5); Object.assign(s.tags, { art: 1, artX: (x + X) * CELL, artY: EYE, artZ: (z + Z) * CELL, artA: 0, artP: -0.25 });
      const stood = ([[], [[-0.12, 3.35, 184]], [[-0.12, 3.35, 184], [0.62, 2.45, 196], [-0.95, 3.3, 165]], [[0.34, 1.95, 187], [-0.66, 3.1, 170], [0.06, 3.0, 181]]] as [number, number, number][][])[v];
      // where one has to stand, and who stands there otherwise
      S.at('tapemark', X, Z, 0, { c: 0xe9e6da }); S.at('word', X, Z + 0.36, 180, { t: 'SAME FROM HERE', h: 0.1, fl: 1, c: 0xe9e6da }); S.at('filmcamera', X, Z + 1.05, 0, { h: 1.6, on: 1 }, o); for (const e of [-1, 1]) S.at('filmlamp', X + e * 3.5, Z + 0.7, e > 0 ? 315 : 45, { i: 13, d: 6, h: 2.3 }, o);
      if (!real) {
        const at = (type: string, a: number, b: number, yaw: number, p: PropParams, y = 0): void => { S.at(type, X + a / CELL, Z - b / CELL, yaw, { ...p, art: 1 }, { y }); };
        if (!gap) S.wall(4, 6, 0, 'mural', { w: 3, h: 2.8 }, 0, CELL / 2);
        if (v < 3) { at('flat', -0.66, 2.35, 200, { w: 0.85, h: 2.05 }); at('flat', 0.82, 3.25, 163, { w: 1.15, h: 2.5 }); at('flat', -0.2, 3.95, 186, { w: 1.3, h: 0.95, y: 1.72, o: 0, up: 3.6 }); at('crate', 0.12, 2.75, 28, { w: 0.62, h: 0.5 }); at('chair', 0.36, 1.95, 148, { wood: 1 }); }
        else { at('flat', -0.42, 2.4, 190, { w: 0.66, h: 2.12 }); at('flat', 0.14, 3.6, 172, { w: 0.95, h: 2.45 }); at('flat', 0.62, 2.95, 200, { w: 0.62, h: 2.2 }); at('crate', 0.3, 1.55, 21, { w: 0.5, h: 0.42 }); }
        for (const [a, b, yaw] of stood) at('passer', a, b, yaw, { c: 0x2b2e39 });
      }
      // how they came. They have not left
      stood.forEach(([a, b], i) => { const door = i & 1 ? [0.35, 11.6] : [10.65, 12], x1 = X + a / CELL, z1 = Z - b / CELL, u = x1 - door[0], w = z1 - door[1], l = Math.hypot(u, w) * CELL; S.at('tracks', door[0], door[1], (Math.atan2(-u, w) * 180) / Math.PI, { n: Math.floor((l - 0.3) / 0.37) + 1, k: 1, c: 0xe9e6da, d: 7, e: 1 }, { ident: true }); });
      S.wall(8, 6, 0, 'slip', { t: 'PICTURE|FROM ONE PLACE|IT IS RIGHT.|FROM ALL THE OTHERS|IT IS PAINT.' }, 1.5, 0); S.wall(9, 6, 0, 'flightcase', { t: 'CORRIDOR' }, 0, 0, o); S.at('dirchair', X + 1.5, Z + 1.5, 335, { t: 'YOU' }, o); S.note(2, 13, 2, 17); S.note(0, 8, 3, 11, 1); S.note(10, 9, 1, 13, 1);
    },
  },
  {
    // from here everything else is watched. What is on depends on where they have been, see game/watch.ts
    id: 'control', name: 'WATCHED', biome: OFFICE, w: 9, h: 8, note: 11, revs: 4, thing: ['monitors', 'console', 'taperack', 'camera', 'slip'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.paintWhite, M.carpetTile, M.ceilW, 300).rect(0, 0, 9, 8), v = Math.min(3, rev), o = { ident: false };
      S.port(0, 5, 3, E_WIDE, 2).port(2, 7, 2, E_WIDE, 2).port(8, 5, 1, E_DOOR);
      S.lights('troffer', 3, 3, 1, 2, 8.2, 0, (a, b) => b < 4 && a > 1); S.at('downlight', 3.3, 1.5, 0, { on: 1, i: 26, c: 0 }, { y: 3 }); S.at('downlight', 5.7, 1.5, 0, { on: 1, i: 26, c: 0 }, { y: 3 }); S.mark(1, 0, 7, 4);
      S.wall(4, 0, 0, 'monitors', {}, 0, 0); S.at('console', 4.5, 1.42, 180, { on: v }); S.wall(8, 1, 1, 'taperack', {}, 0, 0); S.wall(0, 1, 3, 'taperack', { k: 1, n: 1 }, 0, 0.02); S.wall(0, 2, 3, 'taperack', { k: 1, n: 291 + v * 37 }, 0, -0.02); S.at('camera', 4.5, 0.37, 180, { foot: 1, d: 24 }, { y: 2.77 }); S.wall(8, 7, 1, 'camera', { a: 46, d: 15 }, 2.62, 0.1);
      // nobody has been sitting here for a while. The second time one of them has turned round, and in the end there is only one left, and it stands in front of the pictures
      const seat = [[[3.3, 2.32, 172], [4.95, 3.15, 118], [5.8, 2.28, 190]], [[3.3, 2.32, 172], [5.2, 2.95, 330], [5.8, 2.28, 190]], [[1.0, 4.4, 40], [7.4, 6.9, 330], [7.7, 4.2, 280]], [[4.5, 2.75, 180]]][v]; for (const [a, b, yaw] of seat) S.at('swivel', a, b, yaw, { c: 0x2b2f33 });
      const top = (type: string, a: number, b: number, yaw: number, p: PropParams = {}): void => { S.at(type, 4.5 + a / CELL, 1.42 + b / CELL, yaw, p, { y: 0.753 }); }; top('mug', -0.95, 0.2, 200, { c: 0x5a5f58 }); top('phone', 1.28, 0.2, 170, { n: 12 }); if (v) top('mug', 0.42, 0.24, 80, { c: 0x7a2f28 }); if (v === 2) top('mug', 0.55, 0.19, 10, { c: 0xd8d2c0 });
      S.wall(7, 0, 0, 'slip', { t: ['LOG|MOVED. DID NOT NOTICE.|MOVED. DID NOT NOTICE.|MOVED. LOOKED ROUND.|MOVED. DID NOT NOTICE.|MOVED. STOOD STILL.', 'LOG|SOMEBODY ELSE GOES|WHERE THEY HAVE GONE.|NOT ONE OF OURS.', 'LOG|NOT ON 7.|NOT ON 3.|NOT ON 12.|NOT ON ANY OF THEM.', 'LOG|NEXT ONE IS READY.|NOBODY HAS SEEN IT.|THEY WILL LIKE IT.'][v] }, 1.52, 0);
      S.wall(8, 6, 1, 'cooler', {}, 0, 0, o); S.wall(6, 7, 2, 'whiteboard', { w: 1.6 }, 1.5, 0, o); S.wall(0, 7, 3, 'plant', { h: 1.5 }, 0, 0, o); S.wall(8, 3, 1, 'clock', { i: 0, live: 1 }, 2.0, 0, o); S.note(1, 7, 2, 11); S.note(0, 4, 3, 13, 1); S.note(5, 7, 2, 0, 1);
    },
  },
  {
    // somebody lives here, but not on this side: everything hangs from the ceiling, and only the mirror shows it the way it is meant. See game/below.ts
    id: 'below', name: 'DOWNSTAIRS', biome: HOME, w: 10, h: 6, note: 33, revs: 5, thing: ['mirror', 'sofa', 'table', 'rug', 'pendant', 'floorlamp', 'crt', 'dresser', 'shelf', 'picture', 'window', 'curtain', 'radiator', 'plant', 'clock', 'broom', 'mug', 'slip', 'word', 'stepladder', 'smoke', 'chair', 'lamp'],
    build(g, R, x, z, rev, r) {
      const v = Math.min(4, rev), H = 2.4, over = v < 4, q: PropParams = over ? { qu: 1 } : {}, S = new Site(g, R, x + 2, z, r).skin(M.downWall, M.homeCeil, M.downFloor, 240).rect(0, 0, 8, 6).rect(-2, 1, 2, 4), o = { ident: false }; // where they take off their coats there is nothing
      for (const c of R.cells) { g.s.floorH[c] = -30; g.s.ceilH[c] = H * 100 - 30; } // the doors reach down to where their floor is
      S.port(1, 0, 0, E_DOOR).port(7, 1, 1, E_DOOR).port(-2, 3, 3, E_DOOR); R.light = { px: 3, pz: 3, ox: 0, oz: 0, type: 'none', rot: 0, int: 0, col: 3 };
      const up = (y: number): number => (over ? H - y : y), at = (type: string, a: number, b: number, yaw: number, p: PropParams = {}, y = 0): PropInst => S.at(type, a, b, yaw, { ...p, ...q }, { y: up(y) }), on = (a: number, b: number, d: number, type: string, p: PropParams, y = 0, t = 0, out?: number): PropInst => S.wall(a, b, d, type, { ...p, ...q }, up(y), t, out === undefined ? {} : { out });
      // what they sit on in the evening, and what they look at
      S.wall(3, 0, 0, 'mirror', { w: 2.8, h: 1.7, f: 0.08, c: 0x4a2f1e, near: 1, ...(over ? { turn: 1 } : {}) }, H / 2, 0.6);
      on(3, 5, 2, 'sofa', { n: 3, c: 0x9a5a30 }, 0, -0.6); at('rug', 4, 4.35, 0, { w: 2.7, l: 1.9, c: 0x6e2f2a }); at('table', 4, 4.42, 0, { w: 1.15, l: 0.6, h: 0.43, c: 0x7a5434 }); at('mug', 3.72, 4.36, 40, { c: 0x5f7a8c }, 0.43); at('mug', 4.33, 4.5, 200, { c: 0xc7a86c }, 0.43);
      on(6, 0, 0, 'dresser', { w: 1.25, h: 0.52, n: 1, c: 0x7a5434 }, 0, 0.1); on(6, 0, 0, 'crt', { s: 0.64, k: v === 3 ? 2 : 0 }, 0.535, -0.12, 0.26); on(6, 0, 0, 'lamp', { h: 0.42, on: 1, i: 8 }, 0.535, 0.52, 0.24);
      on(3, 5, 2, 'picture', { i: 3, s: 0.62, c: 0x4a2f1e }, 1.56, -0.14); on(3, 5, 2, 'picture', { i: 8, s: 0.46, c: 0x4a2f1e }, 1.6, -1.02); on(5, 5, 2, 'broom', {}, 0, -0.42); at('floorlamp', 6.72, 5.3, 0, { on: 1, i: 13 });
      on(7, 3, 1, 'window', { w: 1.3, h: 1.2, st: 0, i: 2.1 }, 0.92, 0.3); for (const e of [-1, 1]) on(7, 3, 1, 'curtain', { w: 0.42, h: 2.16, c: 0x8c6a3c, rod: 0 }, 0.03, 0.3 + e * 0.86); on(7, 3, 1, 'radiator', { w: 1.15, h: 0.5 }, 0, 0.3); on(7, 5, 1, 'plant', { h: 1.25 }, 0, 0.1); on(7, 2, 1, 'clock', { i: 0, live: 1 }, 1.9, 0.05); on(5, 0, 0, 'picture', { i: 5, s: 0.36, c: 0x7a5434 }, 1.62, 0.28);
      S.at('pendant', 4, 2.6, 0, { h: 0.46, i: 26, ...q }, { y: over ? 0 : H }); S.at('smoke', 5.4, 1.7, 0, q, { y: over ? 0 : H });
      // the room itself stays as it is, whatever they do
      for (const [a, b, d, t, l] of [[0, 0, 0, 0, 1.2], [4, 0, 0, 0.6, 7.2], [0, 0, 3, 0, 1.2], [0, 5, 3, 0, 1.2], [-2, 1, 0, 0.6, 2.4], [-2, 4, 2, -0.6, 2.4], [-2, 1, 3, 0.6, 2.4], [-2, 4, 3, 0, 1.2], [7, 0, 1, 0, 1.2], [7, 3, 1, 0.6, 4.8], [3, 5, 2, -0.6, 9.6]] as const) S.wall(a, b, d, 'skirting', { l, qu: 1 }, H, t, o);
      // to whoever lives up there
      const say = ['', 'TO THE PEOPLE UPSTAIRS|WE CAN HEAR YOU.|EVERY STEP.|DO YOU NEVER|SIT DOWN?', 'TO THE PEOPLE UPSTAIRS|WE HAVE BEEN UP.|NOBODY OPENED.', 'TO WHOEVER IS UPSTAIRS|NOBODY LIVES THERE.|WE HAVE ASKED.', 'WE HAVE COME UP.|PLEASE DO NOT|GET UP|FOR US.'][v]; if (say) on(7, 0, 1, 'slip', { t: say, tilt: 2 }, 1.5, -0.1);
      if (v === 2 || v === 3) { S.at('word', 2.2, 2.3, 180, { t: 'TAKE YOUR', h: 0.26, fl: 1, c: 1 }); S.at('word', 2.2, 2.62, 180, { t: 'SHOES OFF', h: 0.26, fl: 1, c: 1 }); if (v === 2) at('stepladder', 1.7, 3.1, 90); }
      S.note(0, 5, 3, 33);
    },
  },
  {
    // they wash clothes here, and they have one machine that is for rooms. What is in it is a room one knows, see game/laundry.ts. It does not come out as it went in
    id: 'laundry', name: 'LAUNDERETTE', biome: MALL, w: 12, h: 7, note: 21, revs: 4, thing: ['roomwash', 'washdrum', 'redsock', 'washer', 'dryers', 'foldtable', 'foldedroom', 'hungwall', 'linepost', 'laundrycart', 'soap', 'soapbox', 'sockboard', 'lostsock', 'ownclothes', 'slip'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.twoTone, M.washFloor, M.ceilW, 300).rect(0, 0, 12, 7), v = Math.min(3, rev), o = { ident: false }, end = v === 3, mid = 6 * CELL, north = (HALF + 0.012) / CELL, row = (type: string, a: number, p: PropParams): PropInst => S.at(type, a / CELL, north, 180, p);
      S.port(0, 4, 3, E_WIDE, 2).port(3, 6, 2, E_WIDE, 2).port(11, 4, 1, E_DOOR); S.lights('troffer', 3, 3, 1, 1, 8.6, 0, undefined, 1); S.mark(1, 0, 10, 2).mark(5, 2, 2, 2);
      // small ones on both sides of the large one. In the end they have all stopped, but for the one with the shoes in it
      row('roomwash', mid, { v, on: end ? 0 : 1 }); const inside = (type: string, z: number): PropInst => S.at(type, 6, north - z / CELL, 180, {}, { y: BIG.y }); inside('washdrum', BIG.mid); if (!v) inside('redsock', BIG.mid - 0.3); const busy = [0, 0.8, 0, 0, 0.45, 0.9, 0, 0, 0.7, 0], ajar = [0, 0, 96, 0, 0, 0, 0, 112, 0, 0], cloth = [0, 0x4a5d78, 0, 0, 0x8a8674, 0xa8a294, 0, 0, 0x5d6b4c, 0];
      for (let i = 0; i < 10; i++) { const a = mid + (i < 5 ? -0.78 - 0.37 - 0.74 * (4 - i) : 0.78 + 0.37 + 0.74 * (i - 5)); row('washer', a, end ? { n: i + 1, a: [0, 74, 96, 0, 118, 90, 0, 112, 64, 0][i] } : { n: i + 1, on: busy[i], a: ajar[i], cl: cloth[i] }); }
      for (const [i, a] of [-5.71, -4.89, 4.89, 5.71].entries()) row('dryers', mid + a, end ? { on: i === 2 ? 1 : 0, sh: i === 2 ? 1 : 0, a2: i === 1 ? 105 : 0 } : { on: [2, 0, 1, 0][i], a: i === 1 ? 84 : 0 });
      S.wall(6, 0, 0, 'slip', { t: ['HOW TO WASH|1 EMPTY THE ROOM|2 PUT IT IN|3 SHUT ALL DOORS|4 DO NOT BE IN IT', 'WE ARE SORRY.|SOMETHING RED|WAS IN WITH IT.|FOR THE NEXT ONE|WE USE BLEACH.', 'PLEASE STAND STILL|WHILE YOU ARE|BEING WASHED.', 'YOURS IS DONE.|IT HAS NOT SHRUNK.|YOU HAVE.'][v] }, 1.66, 0.62);
      // where one folds them, and what has been folded so far
      S.at('foldtable', 6, 3.3, 0, { w: 2.4, l: 0.9 }); const on = (type: string, a: number, b: number, yaw: number, p: PropParams = {}): PropInst => S.at(type, 6 + a / CELL, 3.3 + b / CELL, yaw, p, { y: 0.902 });
      if (v === 0) { on('foldedroom', 0.72, 0.02, 184, { k: 1, n: 2, t: 11 }); on('soap', -0.88, 0.18, 160); S.at('lostsock', 5.15, 1.72, 215, { l: -1 }); } if (v === 1) { on('foldedroom', 0.74, 0.04, 176, { k: 2, n: 4, t: 11 }); on('foldedroom', 0.12, -0.05, 190, { k: 0, n: 1, t: 23, dye: 1 }); on('soap', -0.88, 0.16, 200, { c: 0xe4e6e2 }); on('soap', -0.62, 0.22, 150, { c: 0xe4e6e2 }); }
      if (v === 2) { on('foldedroom', 0.74, 0.04, 176, { k: 4, n: 3, t: 23 }); on('soap', -0.9, 0.2, 170); } if (v === 3) on('ownclothes', 0.02, -0.02, 0, { sh: 0 }); /* the shoes are still in there */
      if (v > 0) { S.at('hungwall', 2.3, 3.0, 180, { k: 0, l: 2.3, w: 1.6, dye: v === 1 ? 1 : 2, ...(g.hung ? { m: g.hung } : {}) }); for (const e of [-1, 1]) S.at('linepost', 2.3 + (e * 1.16) / CELL, 3.0, 0, { h: 2.1 }); }
      S.at('laundrycart', [8.6, 8.9, 7.7, 9.6][v], [3.1, 3.6, 2.6, 2.6][v], [20, 74, 130, 90][v], { f: [1, 0.6, 0, 0][v] }); S.at('laundrycart', [9.7, 9.8, 10.2, 10.5][v], [2.6, 2.6, 3.0, 2.7][v], [95, 88, 60, 92][v], { f: [0, 1, 0.3, 0][v] });
      S.wall(11, 1, 1, 'soapbox', {}, 1.42, 0.35); S.wall(11, 2, 1, 'sockboard', { red: v ? 1 : 0 }, 1.55, 0.42); S.mark(11, 1, 1, 2);
      S.wall(7, 6, 2, 'shells', { n: 4, c: 0xc8693a }, 0, -0.3, o); S.wall(10, 6, 2, 'vending', {}, 0, 0.1, o); S.wall(5, 6, 2, 'bin', {}, 0, -0.1, o); for (const a of [6, 8]) S.wall(a, 6, 2, 'window', { w: 1.9, h: 1.25, ...(v === 2 ? { st: 5 } : { st: 4, ox: a === 6 ? 8.95 : 6.55, ys: 1.12 }) }, 1.12, -0.6); /* a yard. Unless it is this room that is in the machine */ S.wall(0, 2, 3, 'clock', { i: 0, live: 1 }, 2.05, 0, o); S.wall(0, 6, 3, 'plant', { h: 1.2 }, 0, 0, o);
      S.note(1, 6, 2, 21); S.note(11, 5, 1, 2, 1); S.note(0, 3, 3, 16, 1);
    },
  },
  {
    // a room with a view. What is on the other side of the yard is this room, on every floor of it, see render/yard.ts. Whoever moves something in here has to move it in YARD as well
    id: 'yard', name: 'ROOM WITH A VIEW', biome: HOTEL, w: 8, h: 5, note: 3, revs: 5, thing: ['sofa', 'slip'],
    build(g, R, x, z, rev, r) {
      const v = Math.min(4, rev), S = new Site(g, R, x, z, r).skin(M.damaskRed, M.hotelCarpet, M.ceilPlaster, YARD.h * 100).rect(0, 0, 8, 5), at = (type: string, p: readonly [number, number], back: number, q: PropParams): PropInst => S.at(type, 4 + p[0] / CELL, (p[1] + HALF + back) / CELL, 0, q);
      S.port(5, 4, 2, E_DOOR).port(0, 3, 3, E_DOOR).port(7, 2, 1, E_DOOR); R.light = { px: 3, pz: 3, ox: 0, oz: 0, type: 'none', rot: 0, int: 0, col: 3 };
      S.at('yardglass', 4, HALF / CELL, 180); for (const e of [-1, 1]) S.at('curtain', 4 + (e * 4.2) / CELL, (HALF + 0.03) / CELL, 180, { w: 0.86, h: 2.6, c: 0x7d2f28 });
      at('sofa', YARD.chair, 0.43, { n: 1, c: 0x6f7d43, ...(v === 3 ? { roam: 1 } : {}) }); at('floorlamp', YARD.lamp, 0, { on: 1, i: 95, up: 1, r: 9 }); S.wall(2, 4, 2, 'picture', { i: 6, s: 1.08, c: 0x3f2a1b, f: 0.06 }, 1.55, -0.05);
      const say = ['TO OUR GUESTS|ALL ROOMS HAVE|A VIEW|OF A ROOM.', 'TO OUR GUESTS|PLEASE DO NOT WAVE.|THEY WOULD HAVE TO|WAVE BACK.', 'TO OUR GUESTS|THE HOUSE IS FULL.|WE HAVE GIVEN|ALL ROOMS TO YOU.', 'TO OUR GUESTS|DO NOT POINT AT|WHAT IS BEHIND THEM.|THEY MIGHT TURN.', 'TO OUR GUESTS|PLEASE TURN OFF|THE LIGHT.|WE CAN SEE YOU.'][v]; S.wall(7, 1, 1, 'slip', { t: say }, 1.52, 0.1);
      S.note(0, 1, 3, 3); S.note(4, 4, 2, 13, 1);
    },
  },
  {
    // it is a real one, see game/cloud.ts. The rope is there so that everybody looks at it from the same side
    id: 'cloud', name: 'CLOUD', biome: WEATHER, w: 10, h: 8, note: 32, revs: 5, thing: ['cloud', 'stanchion', 'standcard'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.coldWallB, M.coldFloor, M.coldCeil, 330).rect(0, 0, 10, 8), v = Math.min(4, rev), X = 5, Z = 3.9, o = { ident: false };
      S.port(4, 7, 2, E_WIDE, 2).port(0, 2, 3, E_DOOR).port(9, 5, 1, E_WIDE, 2);
      S.lights('square', 3, 3, 0, 1, 9.4); S.at('cloud', X, Z, 180, { v }); S.at('stanchion', X, Z, 180, { n: v > 2 ? 3 : 4, w: 2.9, l: 2.6, c: 0x23324d }); S.mark(3, 2, 4, 4);
      const here = ['MADE ON THE PREMISES|PLEASE DO NOT TOUCH', 'FROM HERE IT LOOKS|LIKE A CHAIR', 'FROM HERE IT LOOKS|LIKE A DOG', 'FROM HERE IT LOOKS|LIKE YOU', 'IT KNOWS YOU BY NOW|YOU MAY WAVE BACK'][v], there = ['THE SAME ONE|FROM BEHIND', 'FROM HERE IT LOOKS|LIKE NOTHING', 'FROM HERE IT LOOKS|AWAY', 'FROM HERE|AS WELL', 'IT CAN SEE YOU|FROM HERE AS WELL'][v];
      S.at('standcard', X + 0.72, Z + 1.46, 172, { t: 'CLOUD|' + here }); S.at('standcard', X - 0.72, Z - 1.46, 352, { t: 'CLOUD|' + there });
      S.at('gallerybench', 2.1, 6.1, 45, { w: 1.6 }, o); S.wall(9, 1, 1, 'chair', { c: 0x2b2c30 }, 0, 0, { ident: false, out: 0.27 }); S.at('brollystand', 9.45, 0.5, 0, { n: 4, c: 0x9c1f1c }, o); S.wall(0, 5, 3, 'barometer', { c: 0x5a3a22 }, 1.55, 0, o); S.wall(7, 0, 0, 'window', { w: 0.9, h: 0.7, st: 0, bl: 0 }, 1.75, 0, o); S.wall(1, 0, 0, 'extinguisher', {}, 0.9, 0, o);
      S.note(2, 7, 2, 32); S.note(8, 7, 2, 21, 1); S.note(3, 0, 0, 13, 1);
    },
  },
  {
    // everything they have come across so far, side by side, and room for what they have not. In the middle there is a rectangle that is as large as they are, see keep.ts
    id: 'stored', name: 'VISITOR', biome: STORAGE, w: 10, h: 8, note: 40, revs: 5, thing: ['taped', 'slip', 'veiled', 'heap', 'chair', 'mini', ...new Set(Object.values(KEEP).flatMap((q) => q.t.map((t) => t[0])))],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.ribWall, M.storeFloor, M.coldCeil, 285).rect(1, 0, 8, 5).rect(0, 5, 10, 3), v = Math.min(4, rev), o = { ident: false }, X = 5, H = g.held ?? SOMEBODY, tall = 300, c = r.pick(PAINT), tape = 0xe2b31a, paper = { fl: 1, big: 1, qx: 1.3, qz: 1.3, pc: 0xf6f3ea }; let no = r.irange(2, 8) * 100 + r.irange(1, 60);
      S.each(1, 0, 8, 5, (q) => { g.s.ceilH[q] = R.floor + tall; }).mark(1, 0, 8, 5).edge(1, 5, 0, E_WALL, 2).edge(3, 5, 0, E_WIDE, 4).edge(7, 5, 0, E_WALL, 2);
      S.port(0, 5, 3, E_WIDE, 2).port(9, 6, 1, E_DOOR).port(1, 7, 2, E_WIDE, 2);
      S.lights('batten', 3, 3, 1, 0, 19, 0, (_, b) => b < 5); for (const [a, b, i] of [[0, 3.9, 21], [-2.7, 1.5, 4], [2.7, 1.5, 4]]) S.at('batten', X + a / CELL, b / CELL, 0, { i, c: 1, on: 1 }, { y: tall / 100 });
      // the passage: all the others are shut
      const door = (a: number, b: number, d: number, n: number, p: PropParams): PropInst => S.wall(a, b, d, 'rolldoor', { n, H: 2.85, c, t: String(no++), ...p }, 0, (d === 2 ? -1 : 1) * (n - 1) * 0.6, o);
      door(3, 5, 0, 4, { h: 2.25, up: 218 }); S.at('rolldrum', X, (5 * CELL - HALF) / CELL, 0, { n: 4, h: 2.25, c }); for (const a of [3, 5, 7]) door(a, 7, 2, 2, r.chance(0.5) ? { lock: 1 } : {}); door(9, 7, 2, 1, { lock: 1 });
      S.wall(1, 5, 0, 'extinguisher', {}, 0.9, 0, o); S.wall(8, 5, 0, 'chair', { c: 0x2b2c30 }, 0, 0, { ident: false, out: 0.27 }); S.at('trolley', 9.45, 5.75, 84, { k: 0 }, o);
      // what they have seen, and what they will have seen
      const put = (id: string, i: number, say: string, there: boolean): void => {
        const k = KEEP[id] ?? other(), [px, pz, yaw] = PLACE[i % PLACE.length], a = (yaw * Math.PI) / 180, C = Math.cos(a), N = Math.sin(a), at = (type: string, dx: number, dz: number, p: PropParams, q: Opt = {}): PropInst => S.at(type, X + (px + dx * C - dz * N) / CELL, (HALF + pz + dx * N + dz * C) / CELL, (yaw + (q.yaw ?? 0)) % 360, p, { ...q, seed: 7 + i });
        const name = ATTRACTORS[id]?.name ?? 'UNKNOWN'; at('taped', 0, 0, { w: k.w, l: k.l, c: tape, t: name }); at('slip', -k.w / 2 + 0.2, -k.l / 2 - 0.44, { ...paper, t: `${name}|${say}${there ? '|' + k.say : ''}` }, { yaw: r.irange(-7, 7) }); if (there) for (const [type, p, dx = 0, dz = 0, y = 0, t = 0] of k.t) at(type, dx, dz, p, { y, yaw: t });
      };
      const n = PLACE.length, had = H.had.map(([id, t], i) => [id, t, i] as const); for (const [id, t, i] of had.slice(Math.max(0, had.length + (v < 4 ? H.next.length : 0) - n))) put(id, i, v < 4 ? `SEEN ${t}` : `COLLECTED ${H.now}`, v < 4); if (v < 4) H.next.slice(0, n).forEach((id, i) => put(id, had.length + i, 'NOT YET SEEN', false));
      // and here they are themselves
      const mz = (HALF + SPOT.z) / CELL, me = (type: string, p: PropParams, dx = 0, dz = 0, yaw = 180): PropInst => S.at(type, X + dx / CELL, mz + dz / CELL, yaw, p, { seed: 3 }); me('taped', { w: SPOT.w * 2, l: SPOT.l * 2, c: tape, t: 'VISITOR', h: 0.16 });
      if (v === 1 || v === 3) me('chair', { c: 0x55606a }, 0, 0, v === 3 ? 196 : 180); if (v === 2 || v === 4) me('veiled', { who: 1 }); if (v === 3) me('heap', {}, 1.0, -0.08, 30);
      const say = (t: string, p: PropParams = {}): PropInst => me('slip', { t: 'VISITOR|' + t, ...paper, ...p }, 0.36, 1.12, 184); if (v) say([H.stood ? `WAS IN AT ${H.stood}|COULD NOT WAIT|EXPECTED ${H.soon}` : `EXPECTED ${H.soon}`, `IN ${H.now}|PLEASE DO NOT WAKE`, `OUT ${H.now}|DID NOT SIGN`, 'NEVER COLLECTED'][v - 1]);
      else ['NOT YET IN', 'IN', 'OUT'].forEach((t, st) => say(t, { st })); // one of the three, see game/kept.ts
      S.note(4, 7, 2, 40); S.note(0, 7, 3, 13, 1);
    },
  },
];
export const ATTRACTORS: Record<string, AttractorDef> = Object.fromEntries(L.map((a) => [a.id, a]));
export const ATTRACTOR_IDS = L.map((a) => a.id);
