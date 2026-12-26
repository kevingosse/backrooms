/**
 * A Sheet is one finite piece of the backrooms without anything on top of anything else: a lattice of 1.2 m
 * cells with thin walls on the edges, per-cell heights, slopes and materials, and free-standing props.
 *
 * The world is a pile of unrelated sheets. Nothing connects them geometrically. What connects them is
 * that some views in one sheet are indistinguishable from some views in another (see match.ts).
 * To make that testable, every cell carries a 32-bit descriptor of everything that can be *seen* in it,
 * precomputed for the four orientations. Heights in it count from the floor of the cell: the same room
 * can be found on another level, and stairs can go on for ever.
 */
import { DX, DZ, Iso, isoCX, isoCZ, isoPX, isoPZ } from '../core/iso.ts';
import { hashInts, hashStr, mix32 } from '../core/rng.ts';
import type { Hall } from '../gen/halls.ts';
import { GLOSSY, L, M, MATS } from './mats.ts';
import { rimOfFloor, type Spiral } from './spiral.ts';
import { beams } from './sun.ts';

export const CELL = 1.2;
/** half thickness of a wall */
export const HALF = 0.08;
export const EYE = 1.62;
/** height of all water in cm, just below the edge: brim-full, so that one mirror plane serves both the water and the wet tiles around it */
export const WATER = -6;

/** Edge kinds. lo/hi are the open interval in cm above the higher of the two floors. */
export const E_OPEN = 0, E_WALL = 1, E_DOOR = 2, E_WIDE = 3, E_HALF = 4, E_WINDOW = 5, E_TALL = 6, E_CRAWL = 7,
  E_SLIT = 8, E_LOWHALF = 9, E_HIGHWIN = 10, E_SQUEEZE = 11;
const INF = 30000;
export const EDGE_LO = [0, INF, 0, 0, 125, 90, 0, 0, 142, 75, 175, 0];
export const EDGE_HI = [INF, INF, 210, 225, INF, 205, 330, 95, 172, INF, 225, 165];

export interface PropInst {
  type: string;
  seed: number;
  /** metres in sheet space, snapped to 1 cm */
  x: number; y: number; z: number;
  /** integer degrees, clockwise from above */
  yaw: number;
  p: Record<string, number | string>;
  /** hash of what it looks like, position excluded */
  id: number;
  /** cells its mesh touches; filled by the mesher */
  cells: number[];
  /** there is another one like it, turned over (p.qr), and these two have the same number, see gen/upside.ts */
  pair?: number;
  /** solid ground it reaches into, right through the wall; filled by the mesher */
  over?: number[];
  /** part of what makes this room recognisable */
  ident: boolean;
  /** belongs to a hinge, a landmark or a shared fragment. Anything else that pokes into one of those is dropped by the mesher */
  fixed?: boolean;
}

export interface LightPattern { px: number; pz: number; ox: number; oz: number; type: string; rot: number; int: number; col: number }

/** what a room is made of, whatever its shape */
/** the mark that water has left (see Sheet.dye), where the floor is lower by that much (cm) */
export const deeper = (dye: number | undefined, by: number): number | undefined => { if (!dye || dye < 8) return dye; const d = dye + Math.round(by / 4); return d > 9 ? d : 0; };
export interface Fabric { biome: number; wm: number; fm: number; cm: number; /** see Sheet.dye */ dye?: number; ceil: number; floor: number; light: LightPattern | null; hall: Hall | null }
export interface RoomInfo extends Fabric {
  id: number; kind: string;
  x0: number; z0: number; x1: number; z1: number; area: number;
  /** a hall that has been made up around something from a room that was none */
  foreign?: boolean;
  /** air and water of its own */
  mood?: string;
  /** it is behind one of the doors, see gen/store.ts. k: what is in it, 'room' if it is somebody else's. at: the cells in front of its door, d: where it is from there */
  kept?: { k: string; at: number[]; d: number; back?: number };
}

/** A bent corridor that is visually closed: from its middle you cannot see either end. */
export interface HingeInfo {
  cells: number[];
  /** cells from which the whole 360 degree view stays inside the hinge */
  closed: number[];
  /** progress 0..1 from the inner end (attached to this sheet) to the outer end, parallel to cells */
  prog: number[];
  /** true when the "inner" end of the path is the open one in this sheet */
  innerOpen: boolean;
  key: number;
  /** for a reproduced hinge: isometry from the sheet that owns it to this one */
  T?: Iso;
}

/** A view of this place that does not give the place away. Candidate for luring the player in. */
export interface Anchor {
  /** every cell that such views touch */
  cells: number[];
  /** a representative pose, metres / radians */
  x: number; z: number; yaw: number;
  /** angle between the view and the thing that identifies the room */
  reveal: number;
  score: number;
  kind: string;
  /** how many of the room's innocent views lie completely inside `cells` */
  views: number;
  /** the view includes a way out: people face those when they leave */
  door: boolean;
}

/** T maps the landmark's sheet into this one; x,z,yaw is the pose here from which the two are the same */
/** gone: this room is the whole landmark room without the thing in it, and here is where it would be */
/** in places without an edge the haze begins at this share of the distance one can see */
export const CLEARLY = 0.42;
/** a view of a wall in such a place that goes no further than this (m) can be taken along to somewhere else */
export const CLOSE = 17;

export interface KinLink { target: number; anchor: number; T: Iso; room: number; cells: number[]; x: number; z: number; yaw: number; gone?: number[]; /** cut from an ordinary room to lead somebody here. Not a way back */ lead?: boolean }

export interface Sheet {
  seed: number; w: number; h: number;
  open: Uint8Array;
  room: Uint16Array;
  /** cm. Where the floor or the ceiling is not level, its lowest point */
  floorH: Int16Array; ceilH: Int16Array;
  /** 0 where the floor is level, otherwise see `slope` */
  tilt: Int32Array;
  fMat: Uint8Array; cMat: Uint8Array; wMat: Uint8Array;
  /** w*(h+1): edge on the north side of (x,z) */
  eN: Uint8Array;
  /** (w+1)*h: edge on the west side of (x,z) */
  eW: Uint8Array;
  ident: Uint8Array;
  frozen: Uint8Array;
  /** 255 where there is water. A property of the cell and not a thing that lies in the room, so that a part of a flooded hall can be built somewhere else */
  wet: Uint8Array;
  /** what a cell and everything in it has been washed with: 0 nothing, 1 something red, 2 far too much bleach */
  /** and from 8 on how high the water has stood there, in steps of 4 cm. See gen/decor_sea.ts */ dye: Uint8Array;
  /** where the sand goes down into the water, 0 anywhere else: 1 + 4 * (how many rows it is from the first one that counts) + which way the water is. The edge of the water is SHORE rows from there.
   * The waves depend on it and what is painted on the walls, and neither can be told from a single cell */ wave: Uint8Array;
  /** 1 where the floor mirrors what is above it: such cells show more than the direct view */
  gloss: Uint8Array;
  /** (w+1)*(h+1): 1 where walls end or meet, so that they stick out into the corners of the cells around. No single cell can tell */
  post: Int32Array;
  props: PropInst[];
  /** where something has gone wrong on purpose (m), and what. Only for the list of what has been found */
  odd: { id: string; x: number; z: number }[];
  rooms: RoomInfo[];
  hinges: HingeInfo[];
  anchors: Anchor[];
  kins: KinLink[];
  /** stamps of this sheet's own landmark that were laid into its other rooms; later versions must reuse them */
  twins?: unknown;
  /** the stairwell that is the same everywhere, if this place has it */
  well?: import('../gen/well.ts').Well;
  /** the lift that works, if it stops here */
  cabin?: import('../gen/cabin.ts').Cabin;
  /** the door that goes round, if it is in one of the walls here */
  rotor?: import('../gen/rotor.ts').Rotor;
  /** half a sun under a mirror: where its middle is, how large it is, and from where to where its hall goes (all in m: x, z, x, z) */
  sun?: { x: number; y: number; z: number; r: number; box: [number, number, number, number] };
  /** the round staircase, if it comes through the ceiling or the floor of this place */
  spiral?: Spiral;
  /** it goes on in itself, further down and further up */
  deep?: import('./deep.ts').Deep;
  /** two shafts with cabins in them that never stop, behind one of its walls */
  belt?: import('./belt.ts').Belt;
  /** a hall on whose ceiling one can walk, and how one gets there */
  upside?: import('./upside.ts').Upside;
  /** the pool in the middle of a room, see plunge.ts */
  plunge?: import('./plunge.ts').Plunge;
  /** what was cut out of the room somebody was standing in, see SheetSpec.lift */
  cut?: unknown;
  desc: Uint32Array[];
  minFloor: number; maxCeil: number;
  spawn: { x: number; z: number; yaw: number; pitch?: number };
  /** how far one can see (m). Nothing beyond that is compared or drawn */
  far: number;
  /** a place without an edge: this block of cells repeats in every direction. The sheet holds it several times each way, enough for all that can be seen from the one in the middle. Only that one is built and lit, and people are kept in it */
  tile: { x: number; z: number; w: number; h: number } | null;
  tags: Record<string, number | string>;
}

export function newSheet(w: number, h: number, seed: number): Sheet {
  const n = w * h;
  return {
    seed, w, h,
    open: new Uint8Array(n), room: new Uint16Array(n),
    floorH: new Int16Array(n), ceilH: new Int16Array(n).fill(270), tilt: new Int32Array(n),
    fMat: new Uint8Array(n), cMat: new Uint8Array(n), wMat: new Uint8Array(n),
    eN: new Uint8Array(w * (h + 1)), eW: new Uint8Array((w + 1) * h),
    ident: new Uint8Array(n), frozen: new Uint8Array(n), wet: new Uint8Array(n), dye: new Uint8Array(n), wave: new Uint8Array(n), gloss: new Uint8Array(n), post: new Int32Array((w + 1) * (h + 1)),
    props: [], odd: [], rooms: [], hinges: [], anchors: [], kins: [],
    desc: [], minFloor: 0, maxCeil: 270, spawn: { x: 0, z: 0, yaw: 0 }, far: 72, tile: null, tags: {},
  };
}

// Slopes: ramps, and stairs, which are ramps with steps on them. Everything that has to know where the floor is asks these.
/** a floor that goes up by `rise` cm towards side d, in so many steps (0: a ramp). up: how much the ceiling goes up along with it. top: a flight of stairs ends here */
export const slope = (d: number, rise: number, steps = 0, up = 0, top = false): number => 1 | (d << 1) | (steps << 3) | (rise << 8) | (up << 19) | (top ? 1 << 30 : 0);
export const slopeDir = (t: number): number => (t >> 1) & 3, slopeSteps = (t: number): number => (t >> 3) & 31, slopeRise = (t: number): number => (t >> 8) & 2047, slopeUp = (t: number): number => (t >> 19) & 2047;
export const slopeTop = (t: number): boolean => (t & (1 << 30)) !== 0;
/** do these two belong to one flight? */
export const slopeSame = (a: number, b: number): boolean => a !== 0 && (a & ~(1 << 30)) === (b & ~(1 << 30));
/** see Sheet.wave */
export const SHORE = 4.25, waveTurn = (w: number, k: number): number => w && 1 + (((w - 1) & ~3) | ((w - 1 + k) & 3));
/** how far out that point is (m), below 0 on the beach, -9 where there is none. It goes on in a straight line outside the cell */
export function offshore(s: Sheet, c: number, x: number, z: number): number {
  const w = s.wave[c] - 1; if (w < 0) return -9; const X = c % s.w, Z = (c / s.w) | 0, d = w & 3; return ((w >> 2) - SHORE) * CELL + (d === 0 ? (Z + 1) * CELL - z : d === 1 ? x - X * CELL : d === 2 ? z - Z * CELL : (X + 1) * CELL - x);
}
/** sand that the waves reach is as wet as they are */
const damp = (s: Sheet, c: number): boolean => s.wave[c] > 8 && MATS[s.fMat[c]].layer === L.sand;
export const slopeTurn = (t: number, k: number): number => t && ((t & ~6) | ((((t >> 1) + k) & 3) << 1));
/** how far up a slope is the point x,z (m) of cell c? 0 at the bottom, 1 at the top. Whatever is outside the cell counts as the nearest point in it */
function climb(s: Sheet, c: number, x: number, z: number): number {
  const u = Math.max(0, Math.min(1, x / CELL - (c % s.w))), v = Math.max(0, Math.min(1, z / CELL - ((c / s.w) | 0))), d = slopeDir(s.tilt[c]); return d === 0 ? 1 - v : d === 1 ? u : d === 2 ? v : 1 - u;
}
/** height of the floor (cm) at a point. On stairs that is the line through the inner corners of the steps: the lowest one could stand */
export const floorAt = (s: Sheet, c: number, x: number, z: number): number => s.floorH[c] + (s.tilt[c] ? slopeRise(s.tilt[c]) * climb(s, c, x, z) : 0);
export const ceilAt = (s: Sheet, c: number, x: number, z: number): number => s.ceilH[c] + (s.tilt[c] ? slopeUp(s.tilt[c]) * climb(s, c, x, z) : 0);
/** the same at a corner of the cell: 0 north-west, 1 north-east, 2 south-east, 3 south-west. Side d runs from corner d to corner d+1 */
const upper = (t: number, i: number): boolean => i === slopeDir(t) || i === ((slopeDir(t) + 1) & 3);
export const floorC = (s: Sheet, c: number, i: number): number => s.floorH[c] + (s.tilt[c] && upper(s.tilt[c], i) ? slopeRise(s.tilt[c]) : 0);
export const ceilC = (s: Sheet, c: number, i: number): number => s.ceilH[c] + (s.tilt[c] && upper(s.tilt[c], i) ? slopeUp(s.tilt[c]) : 0);
export const floorTop = (s: Sheet, c: number): number => s.floorH[c] + slopeRise(s.tilt[c]), ceilTop = (s: Sheet, c: number): number => s.ceilH[c] + slopeUp(s.tilt[c]);
/** how much higher the floor is on the other side of side d of cell c: 0 where one can walk on without noticing. Where that varies along the side, its worst */
export function ledge(s: Sheet, c: number, d: number, n = c + DX[d] + DZ[d] * s.w): number {
  if (!s.tilt[c] && !s.tilt[n]) return s.floorH[n] - s.floorH[c];
  const a = floorC(s, n, (d + 3) & 3) - floorC(s, c, d), b = floorC(s, n, (d + 2) & 3) - floorC(s, c, (d + 1) & 3); return Math.abs(a) > Math.abs(b) ? a : b;
}

export const inb = (s: Sheet, x: number, z: number) => x >= 0 && z >= 0 && x < s.w && z < s.h;
export const isOpen = (s: Sheet, x: number, z: number) => x >= 0 && z >= 0 && x < s.w && z < s.h && s.open[z * s.w + x] === 1;

export function getEdge(s: Sheet, x: number, z: number, d: number): number {
  switch (d) {
    case 0: return s.eN[z * s.w + x];
    case 2: return s.eN[(z + 1) * s.w + x];
    case 3: return s.eW[z * (s.w + 1) + x];
    default: return s.eW[z * (s.w + 1) + x + 1];
  }
}
export function setEdge(s: Sheet, x: number, z: number, d: number, k: number): void {
  switch (d) {
    case 0: s.eN[z * s.w + x] = k; break;
    case 2: s.eN[(z + 1) * s.w + x] = k; break;
    case 3: s.eW[z * (s.w + 1) + x] = k; break;
    default: s.eW[z * (s.w + 1) + x + 1] = k; break;
  }
}
/** true if side d of (open) cell x,z is a floor-to-ceiling wall */
export function isFull(s: Sheet, x: number, z: number, d: number): boolean {
  if (!isOpen(s, x, z) || !isOpen(s, x + DX[d], z + DZ[d])) return true;
  return getEdge(s, x, z, d) === E_WALL;
}
/** kind of side d as seen from inside x,z: solid neighbours look exactly like walls */
export function sideKind(s: Sheet, x: number, z: number, d: number): number {
  return isFull(s, x, z, d) ? E_WALL : getEdge(s, x, z, d);
}
/** can one walk through an edge of this kind, or only look? */
export const onFoot = (k: number): boolean => k === E_OPEN || k === E_WIDE || k === E_DOOR || k === E_TALL;
/** is there nothing of it under the ceiling, so that what hangs there can go on over it? */
export const lofty = (k: number): boolean => k === E_OPEN || k === E_HALF || k === E_LOWHALF;
/**
 * What stands at lattice node nx,nz? A piece of wall wherever a wall ends or turns, but not where openings of one kind run on in a
 * straight line. 0 nothing, 1 all the way up, otherwise LOW + its height in cm: where there are only walls one can look over, it is no higher than they are.
 * If a piece of wall hangs from the ceiling over them, so does one here: HANG times the gap between the two is added then, see postTop, postHang
 */
export function postAt(s: Sheet, nx: number, nz: number): number {
  const k = spokes(s, nx, nz); if (k.includes(E_WALL)) return 1;
  const part = [0, 1, 2, 3].filter((d) => k[d] !== E_OPEN); if (!part.length || (part.length === 2 && part[1] - part[0] === 2 && k[part[0]] === k[part[1]])) return 0;
  if (part.some((d) => k[d] !== E_HALF && k[d] !== E_LOWHALF)) return 1;
  const a = about(s, nx, nz), f = (i: number): number => (s.tilt[a[i]] ? floorC(s, a[i], (i + 2) & 3) : s.floorH[a[i]]), g = (i: number): number => (s.tilt[a[i]] ? ceilC(s, a[i], (i + 2) & 3) : s.ceilH[a[i]]);
  const top = Math.max(...part.map((d) => Math.max(f(d), f((d + 1) & 3)) + EDGE_LO[k[d]])), low = Math.min(...part.map((d) => (g(d) === g((d + 1) & 3) ? INF : Math.min(g(d), g((d + 1) & 3))))); return low <= top ? 1 : LOW + top + (low < INF ? HANG * (low - top) : 0);
}
export const LOW = 40000, HANG = 100000;
/** how high (m) what stands at a node reaches, and how far down what hangs there comes; both for values above 1 only */
export const postTop = (v: number): number => ((v % HANG) - LOW) / 100, postHang = (v: number): number => (v >= HANG ? ((v % HANG) - LOW + Math.floor(v / HANG)) / 100 : Infinity);
/** what the edges leaving a lattice node are: north, east, south, west. Edge i lies between cells i and i+1 of `about` */
export function spokes(s: Sheet, nx: number, nz: number): number[] {
  const e = (x: number, z: number, d: number): number => (isOpen(s, x, z) && isOpen(s, x + DX[d], z + DZ[d]) ? getEdge(s, x, z, d) : E_WALL);
  return [e(nx, nz - 1, 3), e(nx, nz, 0), e(nx, nz, 3), e(nx - 1, nz, 0)];
}
/** the cells around a lattice node: north-west, north-east, south-east, south-west */
export function about(s: Sheet, nx: number, nz: number): number[] { const c = nz * s.w + nx; return [c - s.w - 1, c - s.w, c, c - 1]; }
/** open interval of an edge in cm, absolute height, first at its left and then at its right end (seen from inside x,z) */
export function edgeSpan(s: Sheet, x: number, z: number, d: number): [number, number, number, number] {
  const a = z * s.w + x, nx = x + DX[d], nz = z + DZ[d];
  if (isFull(s, x, z, d)) return [INF, INF, INF, INF];
  const b = nz * s.w + nx, k = getEdge(s, x, z, d), at = (i: number, j: number): [number, number] => { const base = Math.max(floorC(s, a, i), floorC(s, b, j)); return [base + EDGE_LO[k], Math.min(base + EDGE_HI[k], ceilC(s, a, i), ceilC(s, b, j))]; };
  const l = at(d, (d + 3) & 3); return s.tilt[a] || s.tilt[b] ? [...l, ...at((d + 1) & 3, (d + 2) & 3)] : [...l, ...l];
}

/** what one sees first when looking down into a cell: its floor, or the water over it */
export const surface = (s: Sheet, c: number): number => (s.wet[c] || damp(s, c) ? WATER : rimOfFloor(s, c) ?? s.floorH[c]);

export const snap = (v: number) => Math.round(v * 100) / 100;

export function propHash(type: string, seed: number, p: Record<string, number | string>): number {
  let h = hashInts(hashStr(type), seed);
  for (const k of Object.keys(p).sort()) {
    const v = p[k];
    h = hashInts(h, hashStr(k), typeof v === 'number' ? Math.round(v * 1000) : hashStr(v));
  }
  return h;
}

export function addProp(s: Sheet, type: string, x: number, y: number, z: number, yaw: number, p: Record<string, number | string> = {}, opt: { seed?: number; ident?: boolean } = {}): PropInst {
  const seed = opt.seed ?? 0;
  const inst: PropInst = {
    type, seed, x: snap(x), y: snap(y), z: snap(z), yaw: ((Math.round(yaw) % 360) + 360) % 360,
    p, id: propHash(type, seed, p), cells: [], ident: !!opt.ident,
  };
  s.props.push(inst);
  return inst;
}

/** for places without an edge: which cell of the block in the middle is this one a copy of? */
export function homes(s: Sheet): Int32Array | null {
  const t = s.tile; if (!t) return null; const o = new Int32Array(s.w * s.h), m = (v: number, n: number): number => ((v % n) + n) % n;
  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) o[z * s.w + x] = (t.z + m(z - t.z, t.h)) * s.w + t.x + m(x - t.x, t.w); return o;
}

/**
 * Fill desc[k][cell]: hash of everything visible in the cell, as it would read if the sheet were
 * rotated by k*90deg. Cell a of sheet A looks like cell b of sheet B under rotation k
 * iff A.desc[k][a] === B.desc[0][b].
 */
export function computeDescriptors(s: Sheet): void {
  const n = s.w * s.h;
  s.desc = [0, 1, 2, 3].map(() => new Uint32Array(n));
  const extra = [0, 1, 2, 3].map(() => new Uint32Array(n)), H = homes(s);
  for (const p of s.props) {
    for (const c of p.cells) {
      const cx = ((c % s.w) + 0.5) * CELL, cz = (((c / s.w) | 0) + 0.5) * CELL;
      const rx = p.x - cx, rz = p.z - cz;
      for (let k = 0; k < 4; k++) {
        const qx = k === 0 ? rx : k === 1 ? -rz : k === 2 ? -rx : rz;
        const qz = k === 0 ? rz : k === 1 ? rx : k === 2 ? -rz : -rx;
        const e = H ? H[c] : c; extra[k][e] = (extra[k][e] + hashInts(p.id, Math.round(qx * 1000), Math.round(p.y * 1000) - s.floorH[c] * 10, Math.round(qz * 1000), (p.yaw + 90 * k) % 360)) >>> 0;
      }
    }
  }
  if (H) for (const e of extra) for (let c = 0; c < n; c++) e[c] = e[H[c]];
  for (let z = 0; z <= s.h; z++) for (let x = 0; x <= s.w; x++) s.post[z * (s.w + 1) + x] = postAt(s, x, z);
  const e = [0, 0, 0, 0], same = new Set(s.upside?.ways.map((t) => t.room));
  let mn = 1e9, mx = -1e9;
  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) {
    const c = z * s.w + x;
    s.gloss[c] = s.open[c] && (s.wet[c] || damp(s, c) || (!s.tilt[c] && (MATS[s.fMat[c]]?.rough ?? 1) <= GLOSSY)) ? 1 : 0; if (s.open[c] && s.cMat[c] === M.foilCeil) s.gloss[c] |= 2;
    if (!s.open[c]) continue;
    if (s.floorH[c] < mn) mn = s.floorH[c];
    if (ceilTop(s, c) > mx) mx = ceilTop(s, c);
    for (let d = 0; d < 4; d++) e[d] = sideKind(s, x, z, d);
    const base = hashInts(s.ceilH[c] - s.floorH[c], s.fMat[c], s.cMat[c], s.wMat[c], s.wet[c] ? WATER - s.floorH[c] : 9999);
    for (let k = 0; k < 4; k++) {
      // side d' of the rotated cell is side d'-k of the original
      const h = hashInts(base, e[(4 - k) & 3] | (e[(5 - k) & 3] << 8) | (e[(6 - k) & 3] << 16) | (e[(7 - k) & 3] << 24), extra[k][c], slopeTurn(s.tilt[c], k));
      let d = s.dye[c] ? hashInts(h, 4001, s.dye[c]) : h; if (s.wave[c]) d = hashInts(d, 5003, waveTurn(s.wave[c], k)); if (same.has(s.room[c])) d = hashInts(d, 4903); /* the light in there is not quite what it would be anywhere else, see build/twisted.ts */ s.desc[k][c] = d || 1;
    }
  }
  const sun = beams(s); if (sun) { // whatever decides about the sun on a cell belongs to what it looks like
    const by = [0, 1, 2, 3].map(() => new Uint32Array(n));
    for (let c = 0; c < n; c++) {
      if (!s.open[c] || (H && H[c] !== c)) continue; const l = sun(c), x = c % s.w, z = (c / s.w) | 0; if (!l.length) continue;
      for (let k = 0; k < 4; k++) { let h = 1; for (const q of l) { const a = (q % s.w) - x, b = ((q / s.w) | 0) - z; h = (h + hashInts(k === 0 ? a : k === 1 ? -b : k === 2 ? -a : b, k === 0 ? b : k === 1 ? a : k === 2 ? -b : -a, s.desc[k][q], s.floorH[q] - s.floorH[c])) >>> 0; } by[k][c] = h || 1; }
    }
    for (let k = 0; k < 4; k++) for (let c = 0; c < n; c++) { const h = by[k][H ? H[c] : c]; if (h && s.open[c]) s.desc[k][c] = hashInts(s.desc[k][c], h) || 1; }
  }
  s.minFloor = mn === 1e9 ? 0 : mn; s.maxCeil = mx === -1e9 ? 270 : mx;
}

// ---------------------------------------------------------------------------------------------------
// Stamps: verbatim fragments of one sheet that can be laid into another

/** o: 0 inside the room the fragment was cut from, otherwise the id of the room next door this cell was seen in */
export interface StampCell { x: number; z: number; f: number; c: number; /** see Sheet.tilt */ t: number; fm: number; cm: number; wm: number; wet: number; dye?: number; wave?: number; e: number[]; o: number }
/** rim: x, z of corners where it takes more than the fragment to tell whether a wall ends there, and whether one does */
/** room: what the rest of the room is like. next: the same for the rooms next door, by StampCell.o */
export interface Stamp { cells: StampCell[]; props: PropInst[]; room: Fabric | null; next: Record<number, Fabric>; rim: [number, number, number][]; /** what has to stay solid, or something would stick out of the wall there */ hold?: [number, number][] }

/** the rim of these cells, see Stamp */
export function rimOf(s: Sheet, cells: Iterable<number>): [number, number, number][] {
  const own = new Set(cells), done = new Set<number>(), out: [number, number, number][] = [];
  for (const c of own) for (let i = 0; i < 4; i++) {
    const x = (c % s.w) + (i & 1), z = ((c / s.w) | 0) + (i >> 1), q = z * (s.w + 1) + x; if (done.has(q)) continue; done.add(q);
    const a = about(s, x, z), k = spokes(s, x, z), known = [0, 1, 2, 3].filter((d) => own.has(a[d]) || own.has(a[(d + 1) & 3])); if (known.length < 4 && known.every((d) => k[d] !== E_WALL)) out.push([x, z, postAt(s, x, z)]);
  }
  return out;
}

export function extractStamp(s: Sheet, cells: number[], room = 0): Stamp {
  const set = new Set(cells), sun = beams(s, true); if (sun) for (const c of cells) for (const q of sun(c)) if (s.open[q]) set.add(q);
  // things that reach out of the fragment take the floor they stand on with them, or they would end up inside a wall
  const reach: number[] = []; for (const p of s.props) if (p.cells.length > 1 && p.cells.some((c) => set.has(c))) for (const c of p.cells) if (!set.has(c) && s.open[c] && !s.ident[c]) reach.push(c);
  const seen = new Set(set); if (room) for (const c of reach) set.add(c);
  const out: Stamp = { cells: [], props: [], room: null, next: {}, rim: rimOf(s, set) };
  const rooms = new Map<number, number>();
  for (const c of set) {
    const x = c % s.w, z = (c / s.w) | 0;
    out.cells.push({
      x, z, f: s.floorH[c], c: s.ceilH[c], t: s.tilt[c], fm: s.fMat[c], cm: s.cMat[c], wm: s.wMat[c], wet: s.wet[c],
      e: [0, 1, 2, 3].map((d) => sideKind(s, x, z, d)), o: room && s.room[c] !== room ? s.room[c] : 0, ...(s.dye[c] ? { dye: s.dye[c] } : {}), ...(s.wave[c] ? { wave: s.wave[c] } : {}),
    });
    rooms.set(s.room[c], (rooms.get(s.room[c]) ?? 0) + 1);
  }
  for (const p of s.props) if (p.cells.some((c) => seen.has(c)) || (p.cells.length && p.cells.every((c) => set.has(c)))) out.props.push(p); // what only touches the floor that has been taken along would lie about in the next room
  const hold = new Set(out.props.flatMap((p) => p.over ?? [])); if (hold.size) out.hold = [...hold].map((c) => [c % s.w, (c / s.w) | 0]);
  let best = room || -1, bn = room ? 1e9 : 0;
  for (const [r, k] of rooms) if (k > bn) { bn = k; best = r; }
  const fabric = (id: number): Fabric | null => { const q = s.rooms.find((r) => r.id === id); return q ? { biome: q.biome, wm: q.wm, fm: q.fm, cm: q.cm, dye: q.dye, ceil: q.ceil, floor: q.floor, light: q.light, hall: q.hall } : null; };
  out.room = fabric(best); for (const r of rooms.keys()) { const f = r !== best && fabric(r); if (f) out.next[r] = f; }
  return out;
}

export function rotateProp(p: PropInst, T: Iso): PropInst {
  const x = isoPX(T, p.x / CELL, p.z / CELL) * CELL, z = isoPZ(T, p.x / CELL, p.z / CELL) * CELL;
  return { ...p, x: snap(x), y: snap(p.y + (T.ty ?? 0) / 100), z: snap(z), yaw: (p.yaw + 90 * T.k) % 360, cells: [], over: undefined, fixed: true };
}

/** can the stamp be laid into s with T? every target cell must be free, and so must the cells its open sides look into */
export function stampFits(s: Sheet, st: Stamp, T: Iso, margin = 1): boolean {
  const own = new Set<number>(); if (st.hold) for (const [hx, hz] of st.hold) { const x = isoCX(T, hx, hz), z = isoCZ(T, hx, hz); if (x >= 0 && z >= 0 && x < s.w && z < s.h && s.open[z * s.w + x]) return false; }
  for (const c of st.cells) {
    const x = isoCX(T, c.x, c.z), z = isoCZ(T, c.x, c.z);
    if (x < margin || z < margin || x >= s.w - margin || z >= s.h - margin) return false;
    if (s.open[z * s.w + x]) return false;
    own.add(z * s.w + x);
  }
  for (const c of st.cells) {
    const x = isoCX(T, c.x, c.z), z = isoCZ(T, c.x, c.z);
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[(d + T.k) & 3], nz = z + DZ[(d + T.k) & 3], n = nz * s.w + nx;
      if (own.has(n)) continue;
      // open sides need a free neighbour to continue the room into
      if (c.e[d] !== E_WALL && (nx < margin || nz < margin || nx >= s.w - margin || nz >= s.h - margin || s.open[n])) return false;
    }
  }
  return true;
}

/** Lay the stamp down. Returns the cells written, the outside cells that must become part of the room, and which fragment cell looks into each of those. */
export function applyStamp(s: Sheet, st: Stamp, T: Iso, roomId: number): { cells: number[]; need: number[]; from: number[] } {
  const cells: number[] = [], need = new Map<number, number>(), up = T.ty ?? 0;
  for (const c of st.cells) {
    const x = isoCX(T, c.x, c.z), z = isoCZ(T, c.x, c.z), i = z * s.w + x;
    s.open[i] = 1; s.room[i] = roomId; s.frozen[i] = 1;
    s.floorH[i] = c.f + up; s.ceilH[i] = c.c + up; s.tilt[i] = slopeTurn(c.t, T.k); s.fMat[i] = c.fm; s.cMat[i] = c.cm; s.wMat[i] = c.wm; s.wet[i] = c.wet; s.dye[i] = c.dye ?? 0; s.wave[i] = waveTurn(c.wave ?? 0, T.k);
    cells.push(i);
  }
  const own = new Set(cells);
  for (const c of st.cells) {
    const x = isoCX(T, c.x, c.z), z = isoCZ(T, c.x, c.z);
    for (let d = 0; d < 4; d++) {
      const dd = (d + T.k) & 3;
      setEdge(s, x, z, dd, c.e[d]);
      const n = (z + DZ[dd]) * s.w + x + DX[dd];
      if (c.e[d] !== E_WALL && !own.has(n) && !s.open[n]) need.set(n, z * s.w + x);
    }
  }
  for (const p of st.props) { const q = rotateProp(p, T); if (!s.props.some((o) => o.id === q.id && o.type === q.type && o.yaw === q.yaw && Math.abs(o.x - q.x) + Math.abs(o.y - q.y) + Math.abs(o.z - q.z) < 1e-3)) s.props.push(q); } // what sticks out of a landmark's room is already there
  return { cells, need: [...need.keys()], from: [...need.values()] };
}

/** the cell of B that looks just like cell c of A under T, and is on the right level. -1 if there is none */
export function twin(A: Sheet, B: Sheet, T: Iso, c: number): number {
  const x = c % A.w, z = (c / A.w) | 0, bx = isoCX(T, x, z), bz = isoCZ(T, x, z); if (bx < 0 || bz < 0 || bx >= B.w || bz >= B.h) return -1;
  const b = bz * B.w + bx; return A.desc[T.k][c] === B.desc[0][b] && (!A.open[c] || A.floorH[c] + (T.ty ?? 0) === B.floorH[b]) ? b : -1;
}

export function mixDesc(a: number, b: number): number { return mix32(a ^ Math.imul(b, 0x9e3779b1)); }
