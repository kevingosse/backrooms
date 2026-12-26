/**
 * The architect. Rooms are not picked from a list and not tiled: each one is grown from a seed cell into
 * whatever space is left, so walls end up wherever the neighbours happened to stop. Interiors are then
 * subdivided by one of several styles, checked for connectivity after every single wall.
 */
import type { Held } from './keep.ts';
import { DX, DZ, Iso, isoCX, isoCZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import {
  CELL, E_DOOR, E_HALF, E_LOWHALF, E_OPEN, E_WALL, E_WIDE, E_WINDOW, E_HIGHWIN, E_CRAWL, E_SLIT, HALF, HingeInfo, LightPattern, PropInst, Sheet, Stamp,
  addProp, applyStamp, ceilAt, getEdge, isOpen, ledge, lofty, newSheet, onFoot, setEdge, slope, slopeDir, slopeRise, slopeSame, slopeUp, stampFits,
} from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import { AIRPORT, BIOMES, Biome, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, OFFICE, NIGHT, PARKING, POOLS, SCHOOL, STREET, STUDIO, MUSEUM, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import { M, isDay, isSky } from '../world/mats.ts';
import type { Deco } from './decor.ts';
import type { Stage } from './studio.ts';
import type { Unit } from './store.ts';
import { Hall, enclosed, fall, goesOn, layHall, level, shut } from './halls.ts';

export interface Room {
  id: number; kind: string; biome: number; cells: number[];
  wm: number; fm: number; cm: number; ceil: number; floor: number; /** see Sheet.dye */ dye?: number;
  light: LightPattern | null; style: string;
  /** the pattern of a large room */
  hall: Hall | null;
  /** air and water of its own, see MOODS in halls.ts */
  mood?: string;
  /** no generic furniture or anomalies in here */
  quiet: boolean;
  /** nothing else may be connected to it: whoever wants to get here has to take the way that is there */
  sealed?: boolean;
  /** cells of a hall that are kept free of its walls and furniture */
  clear?: Set<number>;
  /** a hall that has been made up around something from a room that was none */
  foreign?: boolean;
}
/** how a corridor gets from one level to another. rise: cm per cell. shaft: the ceiling stays where it is at the top. seg: which of its straight parts climb, over how many cells, with how many level ones before and after */
interface Climb { steps: number; rise: number; shaft: boolean; seg: Map<number, { n: number; sign: number; lead: number; tail: number }> }
/** f, c: floor and ceiling above where they are at its beginning; t: see `slope` */
interface Level { f: number; t: number; c: number }
type Kind = 'flat' | 'stairs' | 'ramp';
/** how many of the corridors between places are not level, and which way they are not */
const CLIMB: Record<number, [Kind, number][]> = {
  [LOBBY]: [['flat', 5], ['stairs', 4], ['ramp', 1.2]], [OFFICE]: [['flat', 5], ['stairs', 4], ['ramp', 0.6]], [POOLS]: [['flat', 5], ['stairs', 3], ['ramp', 2]], [HOTEL]: [['flat', 5], ['stairs', 4], ['ramp', 0.8]], [UTILITY]: [['flat', 4], ['stairs', 4], ['ramp', 2]],
  [CLINIC]: [['flat', 5], ['stairs', 2], ['ramp', 3]], [HOME]: [['flat', 6], ['stairs', 4], ['ramp', 0.5]], [MALL]: [['flat', 5], ['stairs', 3], ['ramp', 2]], [PARKING]: [['flat', 3.5], ['stairs', 2.5], ['ramp', 5]], [STREET]: [['flat', 5], ['stairs', 4], ['ramp', 1.5]], [NIGHT]: [['flat', 5], ['stairs', 4], ['ramp', 1.5]], [SCHOOL]: [['flat', 4.5], ['stairs', 5], ['ramp', 1]], [AIRPORT]: [['flat', 5], ['stairs', 2.5], ['ramp', 3]], [METRO]: [['flat', 4], ['stairs', 6], ['ramp', 1.2]], [CINEMA]: [['flat', 5], ['stairs', 4], ['ramp', 2]], [STUDIO]: [['flat', 5], ['stairs', 3], ['ramp', 3]], [MUSEUM]: [['flat', 5], ['stairs', 4], ['ramp', 2.4]], [WEATHER]: [['flat', 5], ['stairs', 2.6], ['ramp', 3]], [STORAGE]: [['flat', 6], ['stairs', 1.6], ['ramp', 3]],
};
export const RAILS: Record<number, [{ c: number; m: number }, number][]> = {
  [LOBBY]: [[{ c: 0x8a6442, m: M.pWood }, 2], [{ c: 0xb8964e, m: M.pMetal }, 1]], [OFFICE]: [[{ c: 0x9a9c9e, m: M.pMetal }, 1]], [POOLS]: [[{ c: 0xd6dadc, m: M.pMetal }, 1]], [HOTEL]: [[{ c: 0xb8964e, m: M.pMetal }, 1]], [UTILITY]: [[{ c: 0xe0b436, m: M.pPaint }, 1]],
  [CLINIC]: [[{ c: 0xf2f0e6, m: M.pPlastic }, 1]], [HOME]: [[{ c: 0xa07850, m: M.pWood }, 1]], [STREET]: [[{ c: 0xf2f0e8, m: M.pPaint }, 1]], [NIGHT]: [[{ c: 0xf2f0e8, m: M.pPaint }, 1]], [MALL]: [[{ c: 0xd6dadc, m: M.pMetal }, 1]], [PARKING]: [[{ c: 0xe0b436, m: M.pPaint }, 2], [{ c: 0x9a9c9e, m: M.pMetal }, 1]], [SCHOOL]: [[{ c: 0xb8402e, m: M.pPaint }, 1], [{ c: 0x3a64a8, m: M.pPaint }, 1]], [AIRPORT]: [[{ c: 0xc6ccce, m: M.pMetal }, 1]], [METRO]: [[{ c: 0xb9bdb8, m: M.pMetal }, 2], [{ c: 0xb8964e, m: M.pMetal }, 1]], [CINEMA]: [[{ c: 0xb08a4a, m: M.pMetal }, 1]], [STUDIO]: [[{ c: 0xd8b43a, m: M.pPaint }, 2], [{ c: 0x9a9c9e, m: M.pMetal }, 1]], [MUSEUM]: [[{ c: 0xb9995a, m: M.pMetal }, 1], [{ c: 0x2a2b2e, m: M.pMetal }, 1]], [WEATHER]: [[{ c: 0xc4c9ca, m: M.pMetal }, 1]], [STORAGE]: [[{ c: 0xe0b436, m: M.pPaint }, 1]],
};
export interface Port { x: number; z: number; d: number; room: number }
interface Cand { c: number; d: number }

/** how bright a ceiling of backlit panels is for everything under it. What one sees of it is `glow` in mats.ts */
export const SKY = 1;
/** a few panels stay on at night, so that somebody can find the switch */
export const DIM = { type: 'troffer', int: 2.7, col: 7 } as const;
/** what makes a thing with this yaw lean along with a slope of so many cm per cell (see MB.shear) */
export function lean(t: number, rise: number, yaw: number): Record<string, number> {
  const D = slopeDir(t), g = rise / 100 / CELL, a = (yaw * Math.PI) / 180, cy = Math.round(Math.cos(a)), sy = Math.round(Math.sin(a)), n = (v: number): number => Math.round(v * 1e4) / 1e4 + 0; return { gx: n(g * (DX[D] * cy + DZ[D] * sy)), gz: n(g * (DZ[D] * cy - DX[D] * sy)) };
}

export class Gen {
  s: Sheet; r: RNG; rooms: Room[] = []; ports: Port[] = [];
  private uf: number[] = [0];
  /** openings between rooms, for loops and enfilades */
  private linked = new Set<number>();
  M = 2;
  /** what leaves on one side comes back on the other, so there is no wall at the rim */
  /** wallpaper of the room that has been washed, see SheetSpec */ hung = 0; /** what is kept for whoever is coming, see keep.ts */ held: Held | null = null; /** which rooms are in the machine, see machine.ts */ stock: string[] | null = null;
  /** what is done when everything else is, so that nothing else can depend on it */ after: (() => void)[] = [];
  /** who has written in the book */ guests: string[] = []; /** who furnished it, and which walls are still free */ deco: Deco | null = null; /** where rooms stand about like furniture, see studio.ts */ stage: Stage | null = null; /** what is kept behind the doors, see store.ts */ units: Unit[] = []; /** the seven of them that are used in turn: what is in front of them, where they are from there, and which of them it is today */ week: { at: number[]; d: number; now: number } | null = null;
  torus = false; /** what stands on side d of a cell at the edge of such a block, between it and the next one. Set as soon as one can walk from one to the other */ rim: ((x: number, z: number, d: number) => number) | null = null;

  constructor(public W: number, public H: number, seed: number) { this.s = newSheet(W, H, seed); this.r = new RNG(seed); }

  c(x: number, z: number): number { return z * this.W + x; }
  X(c: number): number { return c % this.W; }
  Z(c: number): number { return (c / this.W) | 0; }
  free(x: number, z: number, m = this.M): boolean { return x >= m && z >= m && x < this.W - m && z < this.H - m && !this.s.open[z * this.W + x] && !(this.rock && this.rock[z * this.W + x]) && !(this.mind && this.mouth(x, z)); }
  /** cells that have to stay solid, if there are any, and cells whose floor stays as it is and where nothing gets in the way */
  rock: Uint8Array | null = null; flat = new Set<number>();
  /** leave the cells in front of promised openings alone: what is being built is not on their level */
  mind = false;
  /** the cell in front of an opening that has already been promised; whoever takes it must leave it open */
  mouth(x: number, z: number): boolean { return this.ports.some((p) => p.x + DX[p.d] === x && p.z + DZ[p.d] === z); }
  roomAt(x: number, z: number): Room | null { return isOpen(this.s, x, z) ? this.rooms[this.s.room[this.c(x, z)] - 1] : null; }

  find(a: number): number { while (this.uf[a] !== a) { this.uf[a] = this.uf[this.uf[a]]; a = this.uf[a]; } return a; }
  join(a: number, b: number): void { const x = this.find(a), y = this.find(b); if (x !== y) this.uf[x] = y; this.linked.add(Math.min(a, b) * 4096 + Math.max(a, b)); }
  isLinked(a: number, b: number): boolean { return this.linked.has(Math.min(a, b) * 4096 + Math.max(a, b)); }

  room(kind: string, biome: number, o: Partial<Room> = {}): Room {
    const B = BIOMES[biome], sk = this.r.weighted(B.skins);
    const R: Room = { id: this.rooms.length + 1, kind, biome, cells: [], wm: sk[0], fm: sk[1], cm: sk[2], ceil: this.r.weighted(B.under && !isSky(o.cm ?? sk[2]) ? B.under : B.ceil), floor: 0, light: null, style: '', hall: null, quiet: false, ...o };
    R.id = this.rooms.length + 1; R.cells = [];
    this.rooms.push(R); this.uf.push(R.id); return R;
  }

  /** claim a cell for a room; edges towards other rooms become walls, frozen neighbours keep what they have */
  open(R: Room, x: number, z: number): boolean {
    const s = this.s, c = this.c(x, z);
    if (s.open[c]) return s.room[c] === R.id;
    s.open[c] = 1; s.room[c] = R.id; s.wMat[c] = R.wm; s.fMat[c] = R.fm; s.cMat[c] = R.cm; s.dye[c] = R.dye ?? 0; s.ceilH[c] = R.floor + R.ceil; s.floorH[c] = R.floor - fall(R.hall, x, z); s.tilt[c] = 0;
    R.cells.push(c);
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], nz = z + DZ[d]; if (!isOpen(s, nx, nz)) continue;
      const n = this.c(nx, nz), q = s.room[n];
      if (s.frozen[n]) { if (onFoot(getEdge(s, x, z, d)) && q !== R.id && Math.abs(ledge(s, c, d)) <= 32) this.join(q, R.id); continue; } // a window does not connect anything
      setEdge(s, x, z, d, q === R.id ? E_OPEN : E_WALL);
    }
    return true;
  }

  /** take cells back; walls shared with a finished fragment stay where they are */
  erase(cells: number[]): void {
    const s = this.s, own = new Set(cells); for (const c of cells) { s.open[c] = 0; s.room[c] = 0; s.frozen[c] = 0; s.tilt[c] = 0; }
    for (const c of cells) for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * this.W; if (own.has(n) || !s.frozen[n]) setEdge(s, this.X(c), this.Z(c), d, 0); }
  }

  /** grow a rectangle from (x,z) towards tw x th through free cells (cells of `own` count as free). A room that is known to end somewhere ends there, and not before if there is space for all of it */
  growRect(x: number, z: number, tw: number, th: number, own = 0): [number, number, number, number] {
    let x0 = x, x1 = x, z0 = z, z1 = z; const act = [0, 1, 2, 3], s = this.s, H = own ? this.rooms[own - 1].hall : null; if (enclosed(H)) tw = th = 99;
    const okc = (a: number, b: number) => goesOn(H, a, b) && (this.free(a, b) || (own > 0 && isOpen(s, a, b) && s.room[this.c(a, b)] === own));
    while (act.length) {
      const i = this.r.int(act.length), d = act[i];
      let ok = d & 1 ? x1 - x0 + 1 < tw : z1 - z0 + 1 < th;
      if (ok) {
        if (d === 0) { for (let a = x0; a <= x1 && ok; a++) ok = okc(a, z0 - 1); if (ok) z0--; }
        else if (d === 2) { for (let a = x0; a <= x1 && ok; a++) ok = okc(a, z1 + 1); if (ok) z1++; }
        else if (d === 1) { for (let a = z0; a <= z1 && ok; a++) ok = okc(x1 + 1, a); if (ok) x1++; }
        else { for (let a = z0; a <= z1 && ok; a++) ok = okc(x0 - 1, a); if (ok) x0--; }
      }
      if (!ok) act.splice(i, 1);
    }
    return [x0, z0, x1, z1];
  }
  fillRect(R: Room, q: readonly [number, number, number, number]): void { for (let z = q[1]; z <= q[3]; z++) for (let x = q[0]; x <= q[2]; x++) if (this.free(x, z) && goesOn(R.hall, x, z)) this.open(R, x, z); }

  bounds(R: Room): [number, number, number, number] {
    let x0 = 999, z0 = 999, x1 = -1, z1 = -1;
    for (const c of R.cells) { const x = this.X(c), z = this.Z(c); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return [x0, z0, x1, z1];
  }

  // ------------------------------------------------------------------ connections

  /** walls between rooms a and b that we are allowed to open */
  shared(a: Room, only?: number): Map<number, Cand[]> {
    const s = this.s, m = new Map<number, Cand[]>(); if (a.sealed) return m;
    for (const c of a.cells) {
      if (s.frozen[c]) continue; const x = this.X(c), z = this.Z(c);
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], nz = z + DZ[d]; if (!isOpen(s, nx, nz)) continue;
        const n = this.c(nx, nz), q = s.room[n]; if (q === a.id || s.frozen[n] || this.rooms[q - 1].sealed || (only && q !== only) || getEdge(s, x, z, d) !== E_WALL) continue;
        if (Math.abs(ledge(s, c, d)) > 32 || shut(a.hall, x, z) || shut(this.rooms[q - 1].hall, nx, nz)) continue;
        const l = m.get(q); if (l) l.push({ c, d }); else m.set(q, [{ c, d }]);
      }
    }
    return m;
  }

  connect(a: Room, b: Room, cands?: Cand[]): boolean {
    const l = cands ?? this.shared(a, b.id).get(b.id); if (!l || !l.length) return false;
    const s = this.s, B = BIOMES[this.r.chance(0.5) ? a.biome : b.biome];
    const has = new Set(l.map((q) => q.c * 4 + q.d));
    const [kind, w0, w1] = this.r.weighted(B.doors); let want = this.r.irange(w0, w1);
    if ((a.hall || b.hall) && kind !== E_DOOR && this.r.chance(0.6)) want = this.r.irange(2, 5);
    if (a.kind === 'closet' || b.kind === 'closet') want = 1;
    let best: Cand | null = null, bs = -1e9, bw = 1;
    for (const q of l) {
      const t = (q.d + 1) & 3, step = DX[t] + DZ[t] * this.W; // walk along the wall
      let run = 0; while (run < want && has.has((q.c + step * run) * 4 + q.d)) run++;
      let sc = run * 2 + this.r.next() * 3;
      if (has.has((q.c - step) * 4 + q.d)) sc += 1.2; // not hard in a corner
      if (has.has((q.c + step * run) * 4 + q.d)) sc += 1.2;
      // line doors up into enfilades when there is an opening straight across
      let x = this.X(q.c), z = this.Z(q.c); const o = (q.d + 2) & 3;
      for (let g = 0; g < 20; g++) { const e = getEdge(s, x, z, o); const nx = x + DX[o], nz = z + DZ[o]; if (!isOpen(s, nx, nz) || e === E_WALL) break; if (s.room[this.c(nx, nz)] !== a.id) { sc += 2.6; break; } x = nx; z = nz; }
      if (sc > bs) { bs = sc; best = q; bw = run; }
    }
    if (!best) return false;
    const t = (best.d + 1) & 3; let k = kind;
    const minC = Math.min(a.ceil, b.ceil); if (minC < 235 && k !== E_OPEN) k = E_OPEN;
    for (let i = 0; i < bw; i++) setEdge(s, this.X(best.c) + DX[t] * i, this.Z(best.c) + DZ[t] * i, best.d, k);
    this.join(a.id, b.id); return true;
  }

  // ------------------------------------------------------------------ hinges

  /** is the corridor to go up or down on its way? The choice does not touch this.r: a corridor that stays level comes out as it always did */
  private climb(biome: number, it: number, tries: number, nseg: number): Climb | null {
    const q = new RNG(hashInts(this.s.seed, this.rooms.length, it, 97)), kind = q.weighted(CLIMB[biome] ?? CLIMB[LOBBY]); if (kind === 'flat' || it > tries * 0.7) return null;
    const n = Math.min(nseg, q.weighted([[1, 6], [2, 4], [3, 0.7]] as const)), at = q.shuffle(Array.from({ length: nseg }, (_, i) => i)).slice(0, n), sign = q.sign(), hump = n === 2 && q.chance(0.15), [steps, rise] = kind === 'ramp' ? [0, q.pick([16, 20, 20, 24])] : q.weighted([[[4, 60], 6], [[4, 68], 2], [[3, 45], 1.5]] as const), shaft = q.chance(kind === 'ramp' ? 0.1 : 0.4);
    const o: Climb = { steps, rise, shaft, seg: new Map() }; at.sort((a, b) => a - b).forEach((sg, i) => o.seg.set(sg, { n: kind === 'ramp' ? q.irange(4, 8) : q.irange(3, 6), sign: hump && i ? -sign : sign, lead: q.int(2), tail: q.int(2) })); return o;
  }
  /** wander a corridor of width w that bends until its middle is blind to both ends. base: how high it begins */
  makeHinge(biome: number, tries = 80, base = 0): HingeInfo | null {
    const r = this.r, s = this.s, V = new VisibleSet();
    for (let it = 0; it < tries; it++) {
      const w = r.weighted([[1, 3], [2, 6]] as const), nseg = r.weighted([[3, 5], [4, 3]] as const), up = this.climb(biome, it, tries, nseg);
      /** for every step along the way: how high it is, and how it slopes */
      const way: Level[] = [{ f: base, t: 0, c: 0 }]; let high = base;
      // start near the rim, heading out or along it
      const side = r.int(4), band = 12;
      let x = side === 1 ? this.W - r.irange(5, band) : side === 3 ? r.irange(4, band - 1) : r.irange(6, this.W - 8);
      let z = side === 2 ? this.H - r.irange(5, band) : side === 0 ? r.irange(4, band - 1) : r.irange(6, this.H - 8);
      let d = r.chance(0.6) ? side : (side + (r.chance(0.5) ? 1 : 3)) & 3; const d0 = d;
      const idx = new Map<number, number>(); let ok = true, step = 0, turn = 0;
      const stamp = () => { for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const X = x + i, Z = z + j; if (!this.free(X, Z, 2) || this.mouth(X, Z)) { ok = false; return; } const c = this.c(X, Z), q = idx.get(c); if (q === undefined) idx.set(c, step); else if (step - q > w + 1) { ok = false; return; } } };
      stamp(); const first = [...idx.keys()]; let last: number[] = first;
      for (let sg = 0; sg < nseg && ok; sg++) {
        let len = w === 1 ? r.irange(2, 5) : sg === 0 || sg === nseg - 1 ? r.irange(3, 5) : r.irange(4, 7); const fl = up?.seg.get(sg); if (fl) len = fl.lead + fl.n + fl.tail + w; const top = high + Math.max(0, fl ? fl.sign * fl.n * up!.rise : 0);
        for (let i = 0; i < len && ok; i++) {
          x += DX[d]; z += DZ[d]; step++; stamp(); // the last w steps are the corner, or the end: level
          if (fl && i >= fl.lead && i < fl.lead + fl.n) { const lo = fl.sign > 0 ? high : high - up!.rise; way[step] = { f: lo, t: slope(fl.sign > 0 ? d : (d + 2) & 3, up!.rise, up!.steps, up!.shaft ? 0 : up!.rise, i === (fl.sign > 0 ? fl.lead + fl.n - 1 : fl.lead)), c: up!.shaft ? top - lo : 0 }; high += fl.sign * up!.rise; } else way[step] = { f: high, t: 0, c: 0 };
        }
        last = []; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) last.push(this.c(x + i, z + j));
        if (sg < nseg - 1) { let t: number = r.sign(); if (sg > 0 && t === turn && r.chance(0.7)) t = -t; turn = t; d = (d + t + 4) & 3; }
      }
      if (!ok) continue;
      const cells = [...idx.keys()], inD = (d0 + 2) & 3;
      const inP = first.filter((c) => !first.includes(c + DX[inD] + DZ[inD] * this.W)), outP = last.filter((c) => !last.includes(c + DX[d] + DZ[d] * this.W));
      const outside = inP.map((c) => c + DX[inD] + DZ[inD] * this.W);
      if (!outside.every((c) => this.free(this.X(c), this.Z(c)) && !idx.has(c))) continue;
      // the far end is where the next sheet begins: it must not run into the corridor's own side
      if (outP.some((c) => { const e = DX[d] + DZ[d] * this.W; return idx.has(c + e) || idx.has(c + e * 2) || idx.has(c + e * 3); })) continue;
      // lay it down
      const R = this.room('hinge', biome, { quiet: true, floor: base }); if (R.ceil > 330) R.ceil = 270;
      const before = this.rooms.length;
      for (const c of cells) { this.open(R, this.X(c), this.Z(c)); const q = way[idx.get(c)!]; s.floorH[c] = q.f; s.tilt[c] = q.t; s.ceilH[c] = q.f + q.c + R.ceil; }
      // explicit walls all round: these cells are about to be frozen and later rooms read their edges
      for (const c of cells) for (let q = 0; q < 4; q++) { const n = c + DX[q] + DZ[q] * this.W; if (!idx.has(n) || Math.abs(idx.get(n)! - idx.get(c)!) > w + 1) setEdge(s, this.X(c), this.Z(c), q, E_WALL); }
      // a header or doorway half way sometimes
      const total = step;
      if (r.chance(0.45)) { const at = r.irange(2, total - 2), k = w === 1 && r.chance(0.5) ? E_DOOR : E_WIDE; const cs = cells.filter((c) => idx.get(c) === at); if (cs.length === w && !way[at].t && !way[at + 1].t) for (let q = 0; q < 4; q++) if (cs.every((c) => idx.get(c + DX[q] + DZ[q] * this.W) === at + 1)) for (const c of cs) setEdge(s, this.X(c), this.Z(c), q, k); }
      // which cells are blind?
      const ends = new Set([...inP, ...outP]), closed: number[] = [];
      for (const c of cells) {
        if (ends.has(c)) continue; let blind = true;
        for (const [ox, oz] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
          V.compute360(s, (this.X(c) + ox) * CELL, (this.Z(c) + oz) * CELL, 60, 360);
          for (const e of ends) if (V.has(e)) { blind = false; break; }
          if (!blind) break;
        }
        if (blind) closed.push(c);
      }
      const cl = new Set(closed), seen = new Set(inP), st = [...inP]; let leak = false;
      while (st.length) { const c = st.pop()!; if (outP.includes(c)) { leak = true; break; } for (let q = 0; q < 4; q++) { const n = c + DX[q] + DZ[q] * this.W; if (!idx.has(n) || seen.has(n) || cl.has(n) || getEdge(s, this.X(c), this.Z(c), q) === E_WALL) continue; seen.add(n); st.push(n); } }
      if (leak || new Set(closed.map((c) => idx.get(c))).size < 4) { this.erase(cells); this.rooms.length = before - 1; this.uf.length = before; continue; }
      for (const c of inP) { setEdge(s, this.X(c), this.Z(c), inD, w > 1 && r.chance(0.5) ? E_WIDE : E_OPEN); this.ports.push({ x: this.X(c), z: this.Z(c), d: inD, room: R.id }); }
      const kindIn = getEdge(s, this.X(inP[0]), this.Z(inP[0]), inD); for (const c of inP) setEdge(s, this.X(c), this.Z(c), inD, kindIn);
      this.pathLights(R, cells, idx, w); if (up && up.steps) this.rails(R, cells, w);
      for (const c of cells) s.frozen[c] = 1;
      const h: HingeInfo = { cells, closed, prog: cells.map((c) => idx.get(c)! / total), innerOpen: true, key: hashInts(s.seed, R.id, 77) };
      (h as HingeX).inP = inP.map((c) => ({ c, d: inD, k: kindIn })); (h as HingeX).outP = outP.map((c) => ({ c, d, k: w > 1 && r.chance(0.5) ? E_WIDE : E_OPEN })); const k0 = (h as HingeX).outP[0].k; (h as HingeX).outP.forEach((p) => (p.k = k0));
      s.hinges.push(h); return h;
    }
    return null;
  }

  private pathLights(R: Room, cells: number[], idx: Map<number, number>, w: number): void {
    const B = BIOMES[R.biome], t = this.r.weighted(B.light.type), I = this.r.range(B.light.int[0], B.light.int[1]), dark = isSky(R.cm) && !isDay(R.cm);
    const by = new Map<number, number[]>(); for (const c of cells) { const i = idx.get(c)!; const a = by.get(i); if (a) a.push(c); else by.set(i, [c]); }
    const mx = Math.max(...by.keys()), gap = dark ? (mx + 1) / Math.ceil((mx + 1) / 4) : w === 1 ? 4 : 3; // at night evenly, so that no end of it is left in the dark
    R.light = { px: Math.round(gap), pz: Math.round(gap), ox: 0, oz: 0, type: t, rot: 0, int: I, col: B.light.col };
    if (isDay(R.cm)) Object.assign(R.light, { type: 'skyglow', int: SKY }); else if (dark) Object.assign(R.light, DIM); const glow = R.light.type === 'skyglow';
    for (let i = dark ? (gap - 1) / 2 : 1 + this.r.int(2); i <= mx; i += gap) {
      const g = by.get(Math.round(i)); if (!g) continue; const x = g.reduce((a, c) => a + this.X(c) + 0.5, 0) / g.length, z = g.reduce((a, c) => a + this.Z(c) + 0.5, 0) / g.length;
      const along = g.length > 1 ? this.X(g[0]) === this.X(g[1]) : isOpen(this.s, this.X(g[0]) + 1, this.Z(g[0])) && getEdge(this.s, this.X(g[0]), this.Z(g[0]), 1) !== E_WALL;
      const cx = Math.floor(x), cz = Math.floor(z), room = (d: number) => idx.has(this.c(cx + DX[d], cz + DZ[d])) && getEdge(this.s, cx, cz, d) !== E_WALL, fits = along ? room(1) && room(3) : room(0) && room(2);
      if (glow) { this.fixture(R, 'skyglow', x, z, along ? 0 : 90, SKY, 1, { w: Math.round(gap * CELL * 100) / 100, l: Math.round(w * CELL * 100) / 100, c: 8 }); continue; }
      if (dark) { this.fixture(R, DIM.type, x, z, along ? 0 : 90, DIM.int, 1, { c: DIM.col }); continue; }
      this.fixture(R, t === 'slot' && !fits ? 'square' : t, x, z, along ? 0 : 90, I, this.r.chance(B.light.dead) ? 0 : 1);
    }
  }

  /** something to hold on to. Both walls where there is room for two people, otherwise one */
  rails(R: Room, cells: number[], w: number, like?: { c: number; m: number }): void {
    const s = this.s, own = new Set(cells), c0 = like ?? this.r.weighted(RAILS[R.biome] ?? RAILS[LOBBY]), one = w === 1 ? this.r.int(2) * 2 : -1;
    for (const c of cells) {
      const t = s.tilt[c]; if (!t) continue; const D = slopeDir(t), g = slopeRise(t) / 100 / CELL, on = (o: number): boolean => { const n = c + (DX[D] + DZ[D] * this.W) * o; return slopeSame(s.tilt[n], t) && own.has(n); };
      for (const e of [1, 3]) { const d = (D + e) & 3; if ((one >= 0 && e !== one + 1) || getEdge(s, this.X(c), this.Z(c), d) !== E_WALL) continue; // e = 1: to the right of somebody going up
        const yaw = (d * 90 + 180) % 360, up = e === 1 ? 1 : -1; // which way along the rail it goes up: its own x points to the left of somebody who looks at it
        addProp(s, 'handrail', (this.X(c) + 0.5) * CELL + DX[d] * (CELL / 2 - HALF), (s.floorH[c] + (slopeRise(t) >> 1)) / 100 + 1.04, (this.Z(c) + 0.5) * CELL + DZ[d] * (CELL / 2 - HALF), yaw, { l: CELL, c: c0.c, m: c0.m, gx: Math.round(g * up * 1e4) / 1e4, a: on(-1) ? 0 : 1, b: on(1) ? 0 : 1, u: up }); }
    }
  }

  // ------------------------------------------------------------------ light

  fixture(R: Room, type: string, cx: number, cz: number, rot: number, I: number, on = 1, extra: Record<string, number | string> = {}): PropInst {
    const x = Math.min(this.W - 1, Math.max(0, Math.floor(cx))), z = Math.min(this.H - 1, Math.max(0, Math.floor(cz)));
    const p: Record<string, number | string> = { i: Math.round(I * 10) / 10, c: BIOMES[R.biome].light.col, on, ...extra };
    if (type === 'batten') { p.drop = R.ceil > 285 ? Math.min(1.2, Math.round((R.ceil - 270) / 10) / 10 + 0.25) : 0; if (R.hall?.kind === 'rows') p.up = 0.9; if (R.biome === STORAGE) p.lo = 1; /* there is enough else in there */ }
    if (type === 'slot') p.l = extra.l ?? 2.4; if (type === 'halo') p.drop = R.ceil > 300 ? 0.4 : 0.2;
    const s = this.s, c = this.c(x, z), t = s.tilt[c], tall = Math.max(R.ceil, t ? s.ceilH[c] - s.floorH[c] : 0); if (tall > 330) p.r = Math.round(10 + (tall - 330) / 60); // high rooms: it has to get down here
    if (t && !slopeUp(t) && tall > R.ceil) p.i = Math.round(+p.i * Math.pow(tall / R.ceil, 0.9) * 10) / 10;
    if (t && slopeUp(t)) Object.assign(p, lean(t, slopeUp(t), rot)); // it hangs parallel to the ceiling
    return addProp(s, type, cx * CELL, s.open[c] ? Math.floor(ceilAt(s, c, cx * CELL, cz * CELL) + 1e-6) / 100 : (R.floor + R.ceil) / 100, cz * CELL, rot, p); // whole centimetres, so that it is the same on every storey
  }

  lightPattern(R: Room): LightPattern {
    const B = BIOMES[R.biome], [x0, z0, x1, z1] = this.bounds(R), r = this.r; let px = r.weighted(B.light.px), pz = r.weighted(B.light.pz);
    const w = x1 - x0 + 1, h = z1 - z0 + 1; if (isSky(R.cm) && !isDay(R.cm)) return { px: 6, pz: 6, ox: x0 + (((w - 1) % 6) >> 1), oz: z0 + (((h - 1) % 6) >> 1), rot: 0, ...DIM }; if (isDay(R.cm)) { px = w > 1 ? 3 : 1; pz = h > 1 ? 3 : 1; return { px, pz, ox: x0 + (((w - 1) % px) >> 1), oz: z0 + (((h - 1) % pz) >> 1), type: 'skyglow', rot: 0, int: SKY, col: 8 }; } if (R.kind === 'corridor' || R.kind === 'passage') { px = pz = r.irange(3, 5); }
    const rot = w >= h ? 0 : 90; if (rot) { const t = px; px = pz; pz = t; }
    const tall = Math.max(1, R.ceil / 270);
    return { px, pz, ox: x0 + (((w - 1) % px) >> 1), oz: z0 + (((h - 1) % pz) >> 1), type: r.weighted(B.light.type), rot, int: r.range(B.light.int[0], B.light.int[1]) * Math.pow(tall, 1.25), col: B.light.col };
  }

  lights(R: Room): void {
    const B = BIOMES[R.biome], s = this.s; if (!R.cells.length) return;
    const L = R.light ?? (R.light = this.lightPattern(R)); if (L.type === 'none') return; const dead = R.hall || isSky(R.cm) ? 0 : this.r.chance(0.12) ? 0.5 : B.light.dead;
    const own = new Set(R.cells); let placed = 0;
    // narrow rooms: run the fixtures down the middle, on the seam when the width is even
    const [x0, z0, x1, z1] = this.bounds(R), w = x1 - x0 + 1, h = z1 - z0 + 1, area = R.cells.length, rect = area > w * h * 0.95;
    const put = (cx: number, cz: number, rot: number) => {
      if (L.type === 'skyglow') { // the ceiling itself. It shines over the tops of walls as well, so where there is no end to the place nothing keeps it away
        const c = this.c(Math.floor(cx), Math.floor(cz)); if (s.frozen[c] || (s.open[c] ? !own.has(c) : !this.torus)) return; const [w, l] = rot ? [L.pz, L.px] : [L.px, L.pz];
        this.fixture(R, L.type, cx, cz, rot, L.int, 1, { w: Math.round(w * CELL * 100) / 100, l: Math.round(l * CELL * 100) / 100, c: L.col, ...(L.int < 0.2 ? { i: L.int } : {}) }); placed++; return;
      }
      // on the seam between two cells there may be a wall
      { const x = Math.floor(cx), z = Math.floor(cz); if (cx === x && cx > 0 && isOpen(s, x, z) && !lofty(getEdge(s, x, z, 3))) cx += 0.5; if (cz === z && cz > 0 && isOpen(s, Math.floor(cx), z) && !lofty(getEdge(s, Math.floor(cx), z, 0))) cz += 0.5; }
      const cs = [this.c(Math.floor(cx - 0.45), Math.floor(cz - 0.45)), this.c(Math.floor(cx + 0.45), Math.floor(cz + 0.45)), this.c(Math.floor(cx - 0.45), Math.floor(cz + 0.45)), this.c(Math.floor(cx + 0.45), Math.floor(cz - 0.45))];
      if (cs.some((c) => !own.has(c) || s.frozen[c])) return;
      let short = false; if (L.type === 'slot') { const e = rot ? this.W : 1, c = this.c(Math.floor(cx), Math.floor(cz)); for (const q of [c - e, c + e]) { if (!own.has(q) || s.frozen[q] || s.ceilH[q] !== s.ceilH[c]) return; if (!lofty(getEdge(s, this.X(c), this.Z(c), rot ? (q < c ? 0 : 2) : q < c ? 3 : 1))) short = true; } } // it does not go through what has been put up in between
      if (cs.some((c) => s.ceilH[c] !== s.ceilH[cs[0]])) return;
      this.fixture(R, L.type, cx, cz, rot, short ? L.int * 1.5 : L.int, this.r.chance(dead) ? 0 : 1, { c: L.col, ...(short ? { l: 1 } : {}) }); placed++;
    };
    if (rect && !R.hall && Math.min(w, h) <= 3 && !R.cells.some((c) => s.frozen[c])) {
      if (w >= h) for (let x = x0 + (((w - 1) % L.px) >> 1); x <= x1; x += L.px) put(x + 0.5, z0 + h / 2, 0); else for (let z = z0 + (((h - 1) % L.pz) >> 1); z <= z1; z += L.pz) put(x0 + w / 2, z + 0.5, 90);
    } else for (const c of L.type === 'skyglow' && this.torus ? Array.from({ length: this.W * this.H }, (_, i) => i) : R.cells) {
      const x = this.X(c), z = this.Z(c); if ((((x - L.ox) % L.px) + L.px) % L.px || (((z - L.oz) % L.pz) + L.pz) % L.pz) continue; put(x + 0.5, z + 0.5, L.rot);
    }
    if (!placed && area < 40) { const c = R.cells.filter((q) => !s.frozen[q]); if (c.length) { const q = c[(c.length / 2) | 0]; this.fixture(R, L.type === 'slot' ? 'square' : L.type, this.X(q) + 0.5, this.Z(q) + 0.5, 0, L.int); } }
  }

  /** In a corridor with bends the pattern hardly ever finds room for a lamp. One more wherever it is too far to the next one */
  more(R: Room, far = 4): void {
    const s = this.s, own = new Set(R.cells), L = R.light, d = new Map<number, number>(); if (!L || L.type === 'none' || L.type === 'skyglow' || isSky(R.cm)) return;
    const from = (l: number[]): void => { for (const c of l) d.set(c, 0); for (let i = 0; i < l.length; i++) for (const n of [l[i] - 1, l[i] + 1, l[i] - this.W, l[i] + this.W]) if (own.has(n) && (d.get(n) ?? 1e9) > d.get(l[i])! + 1) { d.set(n, d.get(l[i])! + 1); l.push(n); } };
    from(s.props.filter((p) => p.type === L.type && p.p.on === 1).map((p) => this.c(Math.floor(p.x / CELL), Math.floor(p.z / CELL))).filter((c) => own.has(c)));
    for (let k = 0; k < 24; k++) {
      let b = -1, bd = far; for (const c of R.cells) { const e = d.get(c) ?? 99; if (e > bd && !s.frozen[c]) { bd = e; b = c; } } if (b < 0) return; if (bd === 99) for (const c of R.cells) if ((d.get(c) ?? 99) === 99 && !s.frozen[c]) { b = c; break; }
      const run = (e: number): [number, number] => { let u = 0, v = 0; while (u < 5 && own.has(b - e * (u + 1))) u++; while (v < 5 && own.has(b + e * (v + 1))) v++; return [u, v]; }, h = run(1), v = run(this.W), wide = (q: [number, number]): number => (q[0] + q[1] < 3 ? (q[1] - q[0]) / 2 : 0), x = this.X(b) + 0.5 + wide(h), z = this.Z(b) + 0.5 + wide(v), along = h[0] + h[1] >= v[0] + v[1], q = along ? h : v; // in the middle of it, and along it
      this.fixture(R, L.type === 'slot' && Math.min(q[0], q[1]) < 1 ? 'square' : L.type, x, z, along ? 0 : 90, L.int, 1, { c: L.col }); from([b]);
    }
  }

  // ------------------------------------------------------------------ interiors

  private roomConnected(R: Room): boolean {
    const s = this.s, own = new Set(R.cells); if (!own.size) return true;
    const st = [R.cells[0]], seen = new Set(st);
    while (st.length) { const c = st.pop()!, x = this.X(c), z = this.Z(c); for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * this.W; if (!own.has(n) || seen.has(n)) continue; const e = getEdge(s, x, z, d); if (e !== E_OPEN && e !== E_WIDE && e !== E_DOOR) continue; if (Math.abs(ledge(s, c, d)) > 32) continue; seen.add(n); st.push(n); } }
    return seen.size === own.size;
  }
  /** can side d of cell c become an interior wall? */
  private wallable(R: Room, x: number, z: number, d: number): boolean {
    const s = this.s, c = this.c(x, z), nx = x + DX[d], nz = z + DZ[d], n = this.c(nx, nz);
    return isOpen(s, x, z) && isOpen(s, nx, nz) && s.room[c] === R.id && s.room[n] === R.id && !s.frozen[c] && !s.frozen[n] && getEdge(s, x, z, d) === E_OPEN && s.floorH[c] === s.floorH[n] && !s.tilt[c] && !s.tilt[n] && !(this.flat.has(c) && this.flat.has(n));
  }
  /** try a straight wall; undone if it would seal anything off */
  tryWall(R: Room, x: number, z: number, d: number, along: number, len: number, kind = E_WALL): number {
    const put: [number, number][] = [];
    for (let i = 0; i < len; i++) { const a = x + DX[along] * i, b = z + DZ[along] * i; if (!this.wallable(R, a, b, d)) break; setEdge(this.s, a, b, d, kind); put.push([a, b]); }
    if (put.length < 2 && len > 1) { for (const [a, b] of put) setEdge(this.s, a, b, d, E_OPEN); return 0; }
    if (!this.roomConnected(R)) {
      if (put.length >= 3) { const g = this.r.irange(0, put.length - 1); setEdge(this.s, put[g][0], put[g][1], d, this.r.chance(0.6) ? E_WIDE : E_OPEN); if (this.roomConnected(R)) return put.length; }
      for (const [a, b] of put) setEdge(this.s, a, b, d, E_OPEN); return 0;
    }
    return put.length;
  }

  interior(R: Room): void {
    const r = this.r, B = BIOMES[R.biome], n = R.cells.length, [x0, z0, x1, z1] = this.bounds(R), w = x1 - x0 + 1, h = z1 - z0 + 1;
    if (R.hall && R.kind !== 'attractor') { layHall(this, R); return; }
    if (R.kind === 'corridor' || R.kind === 'hinge' || R.kind === 'attractor' || R.kind === 'stairs' || n < 24) return;
    const st = R.style || (R.style = r.weighted(B.styles));
    this.relief(R, x0, z0, x1, z1);
    if (st === 'pool' && R.floor) { this.columns(R, x0, z0, x1, z1); return; } // all water is at the same height
    if (st === 'partitions') {
      const g = r.weighted([[2, 3], [3, 5], [4, 3]] as const), dens = r.range(0.35, 0.85), tries = Math.round((n / (g * g)) * dens * 2.4), ox = r.int(g), oz = r.int(g), bias = r.range(0.25, 0.75);
      for (let i = 0; i < tries; i++) {
        const x = x0 + ox + g * r.int(Math.ceil(w / g)), z = z0 + oz + g * r.int(Math.ceil(h / g)), hor = r.chance(bias), len = g * r.irange(1, 3) + (r.chance(0.3) ? 1 : 0);
        this.tryWall(R, x, z, hor ? 0 : 3, hor ? (r.chance(0.5) ? 1 : 3) : r.chance(0.5) ? 2 : 0, len);
      }
      this.vary(R, 0.10);
    } else if (st === 'fins') {
      const d = w > h ? 0 : 3, gap = r.irange(2, 4), len = r.irange(2, Math.max(2, Math.min(4, (d === 0 ? h : w) - 3))), both = r.chance(0.4);
      if (d === 0) for (let x = x0 + gap; x < x1; x += gap) { this.tryWall(R, x, z0, 3, 2, len); if (both) this.tryWall(R, x, z1, 3, 0, len); }
      else for (let z = z0 + gap; z < z1; z += gap) { this.tryWall(R, x0, z, 0, 1, len); if (both) this.tryWall(R, x1, z, 0, 3, len); }
    } else if (st === 'half') {
      for (let i = 0; i < 2 + n / 40; i++) { const hor = r.chance(0.5); this.tryWall(R, r.irange(x0 + 1, x1 - 1), r.irange(z0 + 1, z1 - 1), hor ? 0 : 3, hor ? 1 : 2, r.irange(2, 5), r.weighted([[E_HALF, 3], [E_LOWHALF, 3], [E_WALL, 2]] as const)); }
    } else if (st === 'cubicles') {
      const horiz = w >= h, len = horiz ? w : h, wid = horiz ? h : w;
      for (let row = 1; row + 3 < wid; row += 5) for (let a = 1; a + 1 < len; a += 2) {
        // back-to-back pods, open to the aisles on both sides
        for (let i = 0; i < 2; i++) { if (horiz) { this.edgeIf(R, x0 + a + i, z0 + row + 2, 0, E_HALF); } else this.edgeIf(R, x0 + row + 2, z0 + a + i, 3, E_HALF); }
        for (let i = 0; i < 4; i++) { if (i === 0 || i === 3 ? r.chance(0.85) : true) { if (horiz) this.edgeIf(R, x0 + a, z0 + row + i, 3, E_HALF); else this.edgeIf(R, x0 + row + i, z0 + a, 0, E_HALF); } }
      }
      if (!this.roomConnected(R)) this.vary(R, 0);
    } else if (st === 'nested' && w >= 8 && h >= 8) {
      const a = r.irange(3, Math.min(6, w - 4)), b = r.irange(3, Math.min(6, h - 4)), ix = r.irange(x0 + 2, x1 - 1 - a), iz = r.irange(z0 + 2, z1 - 1 - b), cs: number[] = [];
      let ok = true; for (let z = iz; z < iz + b; z++) for (let x = ix; x < ix + a; x++) { const c = this.c(x, z); if (!isOpen(this.s, x, z) || this.s.room[c] !== R.id || this.s.frozen[c] || this.flat.has(c) || this.s.floorH[c] !== R.floor || [1, -1, this.W, -this.W].some((o) => this.s.open[c + o] && this.s.frozen[c + o])) ok = false; cs.push(c); } // its walls would belong to somebody else as well
      if (ok) {
        const I = this.room('inner', R.biome, { dye: R.dye, wm: R.wm, fm: r.chance(0.7) ? R.fm : undefined, cm: R.cm, ceil: r.chance(0.6) ? R.ceil : 240, floor: R.floor } as Partial<Room>); if (I.fm === undefined) I.fm = R.fm;
        const set = new Set(cs); R.cells = R.cells.filter((c) => !set.has(c));
        for (const c of cs) { this.s.room[c] = I.id; I.cells.push(c); this.s.fMat[c] = I.fm; this.s.ceilH[c] = I.floor + I.ceil; for (let d = 0; d < 4; d++) { const q = c + DX[d] + DZ[d] * this.W; if (!set.has(q)) setEdge(this.s, this.X(c), this.Z(c), d, E_WALL); } }
        this.connect(I, R); if (r.chance(0.35)) this.connect(I, R);
      }
    } else if (st === 'columns') this.columns(R, x0, z0, x1, z1);
    else if (st === 'pool') this.pool(R, x0, z0, x1, z1);
  }
  private edgeIf(R: Room, x: number, z: number, d: number, k: number): void { if (this.wallable(R, x, z, d)) setEdge(this.s, x, z, d, k); }

  /** turn some interior walls into headers, half walls, hatches */
  private vary(R: Room, p: number): void {
    const s = this.s, r = this.r;
    for (const c of R.cells) for (const d of [0, 3]) {
      const x = this.X(c), z = this.Z(c), n = c + DX[d] + DZ[d] * this.W; if (!isOpen(s, x + DX[d], z + DZ[d]) || s.room[n] !== R.id || s.frozen[c] || s.frozen[n]) continue;
      if (getEdge(s, x, z, d) === E_WALL && r.chance(p)) setEdge(s, x, z, d, r.weighted([[E_WIDE, 6], [E_WINDOW, 2], [E_HALF, 1.2], [E_HIGHWIN, 0.5], [E_CRAWL, 0.5], [E_SLIT, 0.4]] as const));
    }
  }

  /** sunken or raised floors, dropped or lifted ceilings */
  private relief(R: Room, x0: number, z0: number, x1: number, z1: number): void {
    const r = this.r, s = this.s, w = x1 - x0 + 1, h = z1 - z0 + 1; if (w < 6 || h < 6 || R.style === 'pool' || R.style === 'cubicles') return;
    const zone = (): number[] => { const a = r.irange(3, w - 3), b = r.irange(3, h - 3), ix = r.irange(x0 + 1, x1 - a), iz = r.irange(z0 + 1, z1 - b), o: number[] = []; for (let z = iz; z < iz + b; z++) for (let x = ix; x < ix + a; x++) { const c = this.c(x, z); if (isOpen(s, x, z) && s.room[c] === R.id && !s.frozen[c] && !this.flat.has(c)) o.push(c); } return o; };
    if (r.chance(0.26) && R.ceil >= 255) { const dh = r.weighted([[-30, 4], [-45, 1], [30, 2], [60, 2], [150, 0.5]] as const); for (const c of zone()) if (R.ceil + dh >= 210) s.ceilH[c] = R.floor + R.ceil + dh; }
    if (r.chance(0.13)) {
      const dh = r.weighted([[-15, 3], [-30, 3], [15, 2]] as const), z = zone(), set = new Set(z); if (z.length < 9) return;
      // every rim cell must be able to step over; second level inside if there is room
      for (const c of z) s.floorH[c] = R.floor + dh;
      if (dh === -30 && z.length > 24) for (const c of z) if ([1, -1, this.W, -this.W].every((o) => set.has(c + o))) s.floorH[c] = R.floor - 60;
    }
  }

  columns(R: Room, x0: number, z0: number, x1: number, z1: number, force = 0): void {
    const r = this.r, s = this.s, px = r.irange(3, 5), pz = r.chance(0.6) ? px : r.irange(3, 5), sz = r.pick([0.4, 0.5, 0.6, 0.8]), round = r.chance(R.biome === POOLS ? 0.55 : 0.15), thin = R.biome === UTILITY, tiled = R.biome === MALL ? r.pick([M.tileGreen, M.tileGreen, M.tilePink, R.wm]) : R.wm, no = r.int(12);
    for (let z = z0 + 1 + (((z1 - z0 - 1) % pz) >> 1); z <= z1; z += pz) for (let x = x0 + 1 + (((x1 - x0 - 1) % px) >> 1); x <= x1; x += px) {
      let ok = true; for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const c = this.c(x + a, z + b); if (!isOpen(s, x + a, z + b) || s.room[c] !== R.id || s.frozen[c] || this.flat.has(c) || (s.floorH[c] !== s.floorH[this.c(x, z)])) ok = false; } if (!ok) continue;
      const c = this.c(x, z), H = (s.ceilH[c] - s.floorH[c]) / 100;
      if (R.biome === PARKING) addProp(s, 'parkpillar', x * CELL, s.floorH[c] / 100, z * CELL, 0, { h: H, c: level(R.wm), i: no }); else addProp(s, round ? 'roundcol' : 'pillar', x * CELL, s.floorH[c] / 100, z * CELL, 0, { w: thin ? 0.6 : sz, h: H, m: tiled });
    }
  }

  /** basins with a stepped side; the water sheet is a prop so it can be seen from anywhere in the room */
  pool(R: Room, x0: number, z0: number, x1: number, z1: number): void {
    const r = this.r, s = this.s, w = x1 - x0 + 1, h = z1 - z0 + 1; if (w < 6 || h < 6) return;
    const n = w * h > 110 && r.chance(0.5) ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const flood = n === 1 && r.chance(0.3), m = flood ? 1 : 2; // flooded room: narrow ledge only
      const a = r.irange(Math.min(4, w - 2 * m), w - 2 * m), b = r.irange(Math.min(4, h - 2 * m), h - 2 * m), ix = flood ? x0 + m : r.irange(x0 + m, x1 - m - a + 1), iz = flood ? z0 + m : r.irange(z0 + m, z1 - m - b + 1), A = flood ? w - 2 * m : a, B2 = flood ? h - 2 * m : b;
      let ok = A >= 3 && B2 >= 3; for (let z = iz - 1; z <= iz + B2 && ok; z++) for (let x = ix - 1; x <= ix + A; x++) { const c = this.c(x, z); if (!isOpen(s, x, z) || s.room[c] !== R.id || s.frozen[c] || this.flat.has(c) || s.floorH[c] !== R.floor) { ok = false; break; } }
      if (!ok) continue;
      const deep = r.pick([-60, -90, -90, -120]), side = r.int(4);
      for (let z = iz; z < iz + B2; z++) for (let x = ix; x < ix + A; x++) {
        const t = side === 0 ? z - iz : side === 2 ? iz + B2 - 1 - z : side === 3 ? x - ix : ix + A - 1 - x; s.floorH[this.c(x, z)] = R.floor + Math.max(deep, -30 * (t + 1));
      }
      for (let z = iz; z < iz + B2; z++) for (let x = ix; x < ix + A; x++) s.wet[this.c(x, z)] = 255;
      if (r.chance(0.5) && A > 5 && B2 > 5) for (const [x, z] of [[ix, iz], [ix + A, iz], [ix, iz + B2], [ix + A, iz + B2]]) addProp(s, 'roundcol', x * CELL, R.floor / 100 - 1.2, z * CELL, 0, { w: 0.5, h: R.ceil / 100 + 1.2, m: R.wm });
    }
  }

  // ------------------------------------------------------------------ stamps

  /** lay a stamp somewhere in the given window, any orientation, so many cm higher than it was. Returns the room and isometry. */
  /** nothing may be opened where things that have come along reach through the wall */
  hold(st: Stamp, T: Iso): void { if (st.hold) for (const [x, z] of st.hold) { const X = isoCX(T, x, z), Z = isoCZ(T, x, z); if (X >= 0 && Z >= 0 && X < this.W && Z < this.H) (this.rock ??= new Uint8Array(this.W * this.H))[Z * this.W + X] = 1; } }
  place(st: Stamp, R: Room, win: [number, number, number, number], tries = 160, want?: (T: Iso) => boolean, aim?: () => Iso, up = 0): { T: Iso; cells: number[]; need: number[]; from: number[] } | null {
    const r = this.r, a = st.cells[0];
    for (let i = 0; i < tries; i++) {
      let T: Iso; if (aim) T = aim(); else { T = { k: r.int(4), tx: 0, tz: 0 }; T.tx = r.irange(win[0], win[2]) - isoCX(T, a.x, a.z); T.tz = r.irange(win[1], win[3]) - isoCZ(T, a.x, a.z); }
      if (!stampFits(this.s, st, T, this.M) || (this.rock && st.cells.some((c) => this.rock![isoCZ(T, c.x, c.z) * this.W + isoCX(T, c.x, c.z)])) || (want && !want(T)) || this.ports.some((p) => { const x = p.x + DX[p.d], z = p.z + DZ[p.d]; return st.cells.some((c) => isoCX(T, c.x, c.z) === x && isoCZ(T, c.x, c.z) === z); })) continue;
      T.ty = up; const q = applyStamp(this.s, st, T, R.id); this.hold(st, T); R.cells.push(...q.cells); return { T, ...q };
    }
    return null;
  }
}

/** hinge with the port data the next sheet needs to flip which end is open */
export interface HingeX extends HingeInfo { inP: { c: number; d: number; k: number }[]; outP: { c: number; d: number; k: number }[] }
export type { Biome };
