/** Furniture, fittings, and the places where whoever built this was guessing. */
import { DX, DZ, isoCX, isoCZ, isoInv, isoPX, isoPZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { ARCS, BILLS, CHALKS, CLOCKS, DRAWINGS, EXITS, NOTES, PICTURES, SHOPS } from '../world/atlas.ts';
import { GLOSSY, M, MATS, isDay, isSky, matAvg } from '../world/mats.ts';
import { OTHERWISE } from '../world/words.ts';
import { CELL, E_CRAWL, E_DOOR, E_HALF, E_OPEN, E_WALL, E_WIDE, HALF, PropInst, WATER, addProp, getEdge, isOpen, ledge, lofty, propHash, sideKind } from '../world/sheet.ts';
import { AIRPORT, BIOMES, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, MUSEUM, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import { museum, snapshot, unfinished } from './decor_museum.ts';
import { measured, weather } from './decor_weather.ts';
import { backstage, dress, studio } from './decor_studio.ts';
import { beyond, fronts } from './decor_beyond.ts';
import { described, fans, labels } from './decor_told.ts';
import { dropped, swinging } from './decor_left.ts';
import { facade, storage, unit } from './decor_store.ts';
import { sea } from './decor_sea.ts';
import { seasonal } from './decor_season.ts';
import { Gen, Room } from './gen.ts';
import { Hall, Item, PIT, bag, isSoaked, items, level, pure, wallAt } from './halls.ts';
import { trodden } from './decor_snow.ts';
import type { SheetSpec } from './make.ts';
import { CHALK, GRAPHITE, fitted } from './props_drawn.ts';
import { picture, ray } from './props_cinema.ts';
import { reach } from './props_ride.ts';
import { PropParams, against, num } from './registry.ts';
import { solidOutside } from './solid.ts';

/** what stands on the floor against a wall but leaves the way free: nothing may be put in front of it, nor it behind something */
const LOW = new Set(['door', 'radiator', 'elevator', 'curtain', 'housedoor']), COLUMN = new Set(['pillar', 'roundcol', 'parkpillar']);

export interface Run { cells: number[]; d: number; x: number; z: number; yaw: number; n: number }

export class Deco {
  /** floor space taken, and wall sides taken */
  taken = new Uint8Array(0); wall = new Uint8Array(0); /** the mistake that was made last, and where, if it is not a thing */ did = ''; hole = -1;
  constructor(public g: Gen, public r: RNG, public weird: number) { const n = g.W * g.H; this.taken = new Uint8Array(n); this.wall = new Uint8Array(n * 4); for (const p of g.s.props) if (p.type === 'pillar' || p.type === 'roundcol' || p.type === 'parkpillar') for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { const x = Math.floor((p.x + a) / CELL), z = Math.floor((p.z + b) / CELL); if (isOpen(g.s, x, z)) this.taken[z * g.W + x] = 1; } for (const c of g.flat) this.taken[c] = 1; const b = solidOutside(g.s); for (let c = 0; c < n; c++) if (b[c] & 1) this.taken[c] = 2; }

  fy(c: number): number { return this.g.s.floorH[c] / 100; }
  cy(c: number): number { return this.g.s.ceilH[c] / 100; }
  isWall(c: number, d: number): boolean { const g = this.g, x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H)) return false; return sideKind(g.s, g.X(c), g.Z(c), d) === E_WALL; }
  /** does this cell carry traffic to another room? */
  doorway(c: number): boolean { const s = this.g.s, x = this.g.X(c), z = this.g.Z(c); for (let d = 0; d < 4; d++) { const nx = x + DX[d], nz = z + DZ[d]; if (!isOpen(s, nx, nz)) continue; const e = getEdge(s, x, z, d); if (e !== E_WALL && s.room[nz * s.w + nx] !== s.room[c]) return true; } return false; }

  /** a straight free stretch of n wall cells in R. deep: the cells in front will be blocked */
  run(R: Room, n: number, deep = false, ok?: (c: number, d: number) => boolean, low = false): Run | null {
    const g = this.g, s = g.s, c0: [number, number][] = [];
    for (const c of R.cells) if (!s.frozen[c]) for (let d = 0; d < 4; d++) if (this.free(c, d, R, deep) && !(low && this.taken[c]) && (!ok || ok(c, d))) c0.push([c, d]);
    this.r.shuffle(c0);
    for (const [c, d] of c0) {
      const st = DX[(d + 1) & 3] + DZ[(d + 1) & 3] * g.W, cells: number[] = []; let good = true;
      for (let i = 0; i < n && good; i++) { const q = c + st * i; if (!R.cells.includes(q) || !this.free(q, d, R, deep) || (low && this.taken[q]) || s.floorH[q] !== s.floorH[c] || (i > 0 && sideKind(s, g.X(cells[i - 1]), g.Z(cells[i - 1]), (d + 1) & 3) !== E_OPEN)) good = false; cells.push(q); }
      if (!good || (deep && !this.passable(R, cells))) continue;
      return this.at(cells, d);
    }
    return null;
  }
  /** the same for what reaches further into the room than one cell, like a bed. If there is nowhere it fits, anywhere */
  long(R: Room, n: number): Run | null {
    const g = this.g, own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), q = this.run(R, n, true, (c, d) => { const l: number[] = []; for (let i = 0; i < n; i++) { const a = c + o[(d + 1) & 3] * i, b = a + o[(d + 2) & 3]; if (!own.has(b) || this.taken[b] || g.s.frozen[b] || g.s.floorH[b] !== g.s.floorH[c]) return false; l.push(a, b); } return this.passable(R, l); });
    if (q) for (const c of q.cells) this.taken[c + o[(q.d + 2) & 3]] = 2; return q ?? this.run(R, n, true);
  }
  at(cells: number[], d: number): Run { const g = this.g, a = cells[0], b = cells[cells.length - 1], x = ((g.X(a) + g.X(b)) / 2 + 0.5) * CELL + DX[d] * (CELL / 2 - HALF), z = ((g.Z(a) + g.Z(b)) / 2 + 0.5) * CELL + DZ[d] * (CELL / 2 - HALF); return { cells, d, x, z, yaw: (d * 90 + 180) % 360, n: cells.length }; }
  private free(c: number, d: number, R: Room, deep: boolean): boolean { const s = this.g.s; if (s.room[c] !== R.id || s.frozen[c] || this.wall[c * 4 + d] || !this.isWall(c, d) || s.wet[c] === 255 || s.floorH[c] < R.floor - 40) return false; return !deep || (!this.taken[c] && !this.doorway(c)); }
  /** would the room still be one room with these cells blocked? */
  passable(R: Room, block: number[]): boolean {
    const g = this.g, s = g.s, bl = new Set(block), own = new Set(R.cells), st: number[] = [], seen = new Set<number>(); let total = 0;
    for (const c of R.cells) if (!bl.has(c) && this.taken[c] < 2) { total++; if (!st.length) { st.push(c); seen.add(c); } }
    while (st.length) { const c = st.pop()!, x = g.X(c), z = g.Z(c); for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * g.W; if (!own.has(n) || seen.has(n) || bl.has(n) || this.taken[n] > 1) continue; const e = getEdge(s, x, z, d); if (e !== E_OPEN && e !== E_WIDE && e !== E_DOOR) continue; if (Math.abs(ledge(s, c, d)) > 32) continue; seen.add(n); st.push(n); } }
    return seen.size === total;
  }
  use(q: Run, deep = false): void { for (const c of q.cells) { this.wall[c * 4 + q.d] = 1; if (deep) this.taken[c] = 2; else if (!this.taken[c]) this.taken[c] = 0; } }

  /** put something on / against the wall of a run. t shifts along the wall, y is above the floor */
  on(q: Run, type: string, p: PropParams = {}, y = 0, t = 0, o: { seed?: number; ident?: boolean; out?: number; yaw?: number } = {}): PropInst {
    const a = (q.yaw * Math.PI) / 180, c = q.cells[0], w = against(type, p, o.out); if (w.p.qd && !o.yaw) w.p = { ...w.p, qw: Math.round((w.out + 0.07) * 100) / 100 }; if (y < 0.5 && LOW.has(type)) for (const m of q.cells) if (!this.taken[m]) this.taken[m] = 1; // local +x at this yaw
    return addProp(this.g.s, type, q.x + Math.cos(a) * t - DX[q.d] * w.out, this.fy(c) + y, q.z + Math.sin(a) * t - DZ[q.d] * w.out, q.yaw + (o.yaw ?? 0), w.p, { seed: o.seed ?? this.r.int(1 << 20), ident: o.ident });
  }
  /** something free-standing at a cell (or between cells when half = 1) */
  stand(c: number, type: string, yaw: number, p: PropParams = {}, o: { dx?: number; dz?: number; y?: number; seed?: number; ident?: boolean } = {}): PropInst { const g = this.g; return addProp(g.s, type, (g.X(c) + 0.5) * CELL + (o.dx ?? 0), this.fy(c) + (o.y ?? 0), (g.Z(c) + 0.5) * CELL + (o.dz ?? 0), yaw, p, { seed: o.seed ?? this.r.int(1 << 20), ident: o.ident }); }
  /** a cell with nothing around it, away from doors. rad: free radius in cells */
  spot(R: Room, rad = 1, ok?: (c: number) => boolean): number {
    const g = this.g, s = g.s, l = this.r.shuffle([...R.cells]);
    for (const c of l) { if (s.frozen[c] || this.taken[c] || s.wet[c] === 255 || s.floorH[c] !== R.floor || (ok && !ok(c))) continue; const x = g.X(c), z = g.Z(c); let good = true; for (let j = -rad; j <= rad && good; j++) for (let i = -rad; i <= rad; i++) { const n = (z + j) * g.W + x + i; if (!isOpen(s, x + i, z + j) || s.room[n] !== R.id || this.taken[n] || s.floorH[n] !== R.floor || (Math.abs(i) < rad && Math.abs(j) < rad && this.doorway(n))) { good = false; break; } } if (good) { for (let j = 0; j < rad && good; j++) for (let i = -rad; i <= rad; i++) if (getEdge(s, x + i, z + j, 0) !== E_OPEN) { good = false; break; } } for (let j = 1 - rad; j < rad && good; j++) for (let i = 1 - rad; i < rad; i++) if ([0, 1, 2, 3].some((d) => getEdge(s, x + i, z + j, d) !== E_OPEN)) { good = false; break; } if (good) return c; }
    return -1;
  }
  /** is there room to both sides of a cell for something under the ceiling that is wider than it? yaw: which way that faces */
  airy(c: number, yaw: number): boolean { const s = this.g.s, x = this.g.X(c), z = this.g.Z(c); return [1, 3].every((e) => { const d = (Math.round(yaw / 90) + e) & 3; return lofty(getEdge(s, x, z, d)) && isOpen(s, x + DX[d], z + DZ[d]); }); }
  hold(c: number, rad = 0, v = 2): void { const g = this.g; for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) this.taken[(g.Z(c) + j) * g.W + g.X(c) + i] = v; }

  /** how an object may be misremembered */
  draft(p: PropParams = {}, k = 1): PropParams {
    const r = this.r; if (!r.chance(this.weird * 0.42 * k)) return p;
    const e = r.weighted([['lump', 5], ['stretch', 4], ['sag', 3], ['skin', 3.4], ['clay', 1.6], ['fused', 2.4], ['lean', 1.6], ['small', 1.4], ['big', 1]] as const), q: PropParams = { ...p };
    if (e === 'lump') q.qn = r.range(0.015, 0.05); else if (e === 'stretch') { if (r.chance(0.5)) q.qy = r.pick([0.6, 1.35, 1.6]); else q.qx = r.pick([0.55, 1.5, 2]); } else if (e === 'sag') q.qm = r.range(0.2, 0.6); else if (e === 'skin') q.qk = r.pick([M.wpYellow, M.carpetY, M.ceilY, M.poolWall, M.damaskCream, M.woodPanel, M.brickWall]);
    else if (e === 'clay') q.qg = 1; else if (e === 'fused') { q.qd = r.range(0.12, 0.3); q.qdy = r.pick([20, 38, 90, 170]); } else if (e === 'lean') q.ql = r.sign() * r.irange(6, 14); else { const f = e === 'small' ? 0.5 : 1.45; q.qx = q.qy = q.qz = f; } return q;
  }
}

const note = (r: RNG): PropParams => ({ i: r.int(NOTES.length), k: r.chance(0.45) ? 1 : 0, tilt: r.chance(0.35) ? r.irange(-4, 4) : 0 });
const DOORC = [0x9a8468, 0xb7a88c, 0x8b6f52, 0xc9c0a8];

export function decorate(g: Gen, spec: SheetSpec): void {
  const D = (g.deco = new Deco(g, new RNG(hashInts(g.s.seed, 4242)), spec.weird)), r = D.r, s = g.s;
  // whoever furnishes the other rooms does not get to see the landmark: what stands in it is not the same every time, and the other rooms have to be
  const shown = s.props.filter((p) => p.ident); if (shown.length) s.props = s.props.filter((p) => !p.ident);
  if (g.rooms.some((R) => R.biome === STORAGE)) facade(D);
  for (const R of g.rooms) {
    if (!R.cells.length || R.kind === 'attractor') continue; const B = BIOMES[R.biome], n = R.cells.length, area = n * 1.44, hinge = R.kind === 'hinge' || R.kind === 'stairs'; if (hinge) continue; if (R.kind === 'unit') { const u = g.units.find((q) => q.room === R.id); if (u) unit(D, u); continue; }
    if (g.stage && R.hall?.kind === 'stage') { vast(D, R, R.hall); backstage(D, R, g.stage); fittings(D, R); continue; } if (R.kind === 'set') { const q = g.stage?.sets.find((t) => t.room === R.id); if (q) dress(D, R, q); continue; }
    if (pure(R.hall)) { vast(D, R, R.hall!); /* and nobody else puts anything there */ if (R.hall!.kind === 'snow') for (const c of R.cells) D.taken[c] = 2; continue; }
    fittings(D, R);
    if (R.style === 'cubicles') cubicles(D, R);
    const pass = R.kind === 'passage' || R.kind === 'corridor'; if (R.hall && R.hall.kind !== 'bath') { if (R.biome === AIRPORT && !g.torus && R.hall.kind !== 'runway') panes(D, R, r.chance(0.5) ? [0, 2] : [1, 3]); if (R.hall.kind === 'platform' || R.hall.kind === 'tunnel') mouths(D, R, R.hall); vast(D, R, R.hall); if (R.hall.kind === 'rows') { for (const u of g.units) if (u.box) { for (let z = u.box[1]; z <= u.box[3]; z++) for (let x = u.box[0]; x <= u.box[2]; x++) D.taken[g.c(x, z)] = 2; unit(D, u); } storage(D, R, false); } if (R.biome === MALL && !g.torus) shops(D, R, 0.9); if (R.biome === PARKING && !g.torus) pipes(D, R, 3); if (R.hall.kind === 'gym' && !g.torus) bars(D, R); continue; }
    switch (R.biome) {
      case LOBBY: lobby(D, R, pass); break; case OFFICE: office(D, R, pass); break; case POOLS: pools(D, R, pass); break; case HOTEL: hotel(D, R, pass); break;
      case UTILITY: utility(D, R, pass); break; case CLINIC: clinic(D, R, pass); break; case HOME: home(D, R, pass); break; case MALL: mall(D, R, pass); break; case PARKING: parking(D, R, pass); break; case SCHOOL: school(D, R, pass); break; case AIRPORT: airport(D, R, pass); break; case METRO: metro(D, R, pass); break; case CINEMA: cinema(D, R, pass); break; case STUDIO: studio(D, R, pass); break; case MUSEUM: museum(D, R, pass); break; case WEATHER: weather(D, R, pass); break; case STORAGE: storage(D, R, pass); break; case STREET: case NIGHT: if (isSky(R.cm)) yard(D, R, pass); else home(D, R, pass); break;
    }
    void B; void area;
  }
  // something to read, and marks somebody left, spread over the sheet
  const plain = r.shuffle(g.rooms.filter((R) => R.cells.length > 5 && !['hinge', 'attractor', 'stairs', 'unit'].includes(R.kind) && !pure(R.hall))); let notes = 3 + r.int(4);
  for (const R of plain) { if (notes <= 0) break; const q = D.run(R, 1, false, (c, d) => !D.doorway(c) && D.cy(c) - D.fy(c) > 2.1 && lit(D, c, d)); if (!q) continue; D.on(q, 'note', note(r), 1.5); D.use(q); notes--; }
  for (const R of plain.slice(0, 3)) { const q = D.run(R, 1); if (q) { const k = r.weighted([['kid', 4], ['tally', 2], ['arrow', 2]] as const); if (k === 'kid') D.on(q, 'paper', { i: 'kid' + r.int(DRAWINGS), w: 0.36, h: 0.283, tilt: r.irange(-5, 5) }, r.pick([0.75, 0.9, 1.3])); else if (k === 'tally') D.on(q, 'paper', { i: 'tally', w: 0.7, h: 0.3 }, r.pick([0.5, 1.2, 1.45])); else D.on(q, 'paper', { i: 'arrow', w: 0.5, h: 0.25, tilt: r.pick([0, 0, 180, 90, 12]) }, r.pick([1.3, 1.5, 0.3])); D.use(q); } }
  for (let i = 0, k = 0; k < (spec.low ?? 0) && i < 24 && plain.length; i++) if (hatch(D, r.pick(plain))) k++;
  // the larger mistakes
  const big = plain.filter((R) => R.cells.length > 11); let k = Math.round(spec.weird * 5 + r.next() * 1.5); for (let i = 0; i < 40 && k > 0 && big.length; i++) { const R = big[(i * 7) % big.length], n = s.props.length; D.hole = -1; if (!mistake(D, R)) continue; k--; const l = s.props.slice(n); if (D.hole >= 0) s.odd.push({ id: D.did, x: (g.X(D.hole) + 0.5) * CELL, z: (g.Z(D.hole) + 0.5) * CELL }); else if (l.length) s.odd.push({ id: D.did, x: l.reduce((a, p) => a + p.x, 0) / l.length, z: l.reduce((a, p) => a + p.z, 0) / l.length }); }
  s.props.push(...shown); aim(g); if (!g.torus) { otherwise(D, plain, !!spec.glass); described(D, plain, spec); beyond(D, plain, spec); fronts(D, plain, spec); fans(D, plain, spec); seasonal(D, plain, spec); labels(D, plain, spec); outlook(D, spec); sea(D, plain, spec); dropped(D, plain, spec); swinging(D, plain, spec); measured(D, plain, spec); } trodden(D, spec);
}
/** Behind some of the windows at night there is more than the night, see render/yard.ts. All those in one wall look out at the same yard, each of them from where it is */
function outlook(D: Deco, spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 941, spec.biome)), first = new Map<string, [number, number]>(), cm = (v: number): number => Math.round(v * 100) / 100;
  for (const p of s.props) {
    if (p.type !== 'window' || p.p.st !== 1 || p.fixed || p.ident || p.p.qu) continue; const a = (p.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), c = Math.floor((p.z + nz * 0.4) / CELL) * g.W + Math.floor((p.x + nx * 0.4) / CELL), along = -(p.x * Math.cos(a) + p.z * Math.sin(a)), key = `${s.room[c]}:${p.yaw}:${Math.round((p.x * nx + p.z * nz) * 5)}`; let q = first.get(key);
    if (!q) first.set(key, (q = [along, r.chance(spec.biome === HOME ? 0.3 : 0.55) ? r.pick([-9.07, -6.45, 6.45, 9.07]) : 99])); if (q[1] > 50) continue; let ox = q[1] + along - q[0]; while (ox > 12.4) ox -= 13.1; while (ox < -9.9) ox += 13.1; p.p = { ...p.p, st: 4, ox: cm(ox), ys: cm(p.y - s.floorH[c] / 100) }; p.id = propHash(p.type, p.seed, p.p);
  }
}
/** What there is of the other side. A mirror that goes down to the floor, where there is no other one: only on dull floors, for what a floor shows is not to be seen in it. And what somebody has written for those who come out of it */
function otherwise(D: Deco, rooms: Room[], sure: boolean): void {
  const r = D.r, s = D.g.s, high = (c: number): number => D.cy(c) - D.fy(c), dull = (R: Room): boolean => R.cells.every((c) => !s.wet[c] && (MATS[s.fMat[c]]?.rough ?? 0) > GLOSSY), glass = r.next(), wide = r.chance(0.6) ? 2 : 1, wood = r.pick([0x6b4a2c, 0x2a2320, 0xb9b2a0, 0x8a6a3a]);
  if (sure || glass < 0.09) for (const R of r.shuffle(rooms.filter(dull))) { const q = D.run(R, wide, true, (c, d) => high(c) > 2.45 && !D.doorway(c) && s.floorH[c] === R.floor && !s.tilt[c] && !s.props.some((p) => !p.ident && p.y > D.fy(c) + 0.3 && Math.hypot(p.x - (D.g.X(c) + 0.5 + DX[d] * 0.5) * CELL, p.z - (D.g.Z(c) + 0.5 + DZ[d] * 0.5) * CELL) < 0.5)); if (!q) continue; const m = D.on(q, 'mirror', { w: wide * CELL - 0.3, h: 2.1, floor: 1, c: wood }, 1.05); D.use(q); for (const c of q.cells) D.taken[c] = 2; s.odd.push({ id: 'glass', x: m.x, z: m.z }); break; }
  if (r.chance(0.25)) for (const R of rooms) { const n = r.chance(0.5) ? 2 : 1, q = D.run(R, n, false, (c) => high(c) > 2.1 && !D.doorway(c)); if (!q) continue; const t = r.pick(OTHERWISE), a = matAvg(s.wMat[q.cells[0]]), h = r.pick([1.35, 1.55, 1.7]); D.on(q, 'word', { t, h: fitted(t, r.pick([0.09, 0.12, 0.16]), n * CELL - 0.25), mir: 1, c: a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1 < 0.09 ? CHALK : GRAPHITE, tilt: r.irange(-4, 4) }, h); D.use(q); break; }
}
/** is there a lamp close enough to read by? */
function lit(D: Deco, c: number, _d: number): boolean { const g = D.g, x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL; return g.s.props.some((p) => p.p.on === 1 && Math.hypot(p.x - x, p.z - z) < 3.4); }

/** sockets, switches, vents, detectors */
function fittings(D: Deco, R: Room): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length;
  for (let i = 0; i < Math.max(1, R.hall ? Math.min(5, n / 60) : n / 14); i++) { if (!r.chance(0.75)) continue; const q = D.run(R, 1); if (!q) break; const odd = r.chance(D.weird * 0.18); D.on(q, 'socket', { n: odd ? r.irange(3, 6) : r.irange(1, 2) }, odd ? r.pick([1.1, 1.62, 2.0]) : 0.32, r.range(-0.3, 0.3)); }
  // a switch by the door
  for (const c of R.cells) { if (!r.chance(0.2) || s.frozen[c]) continue; for (let d = 0; d < 4; d++) { const e = getEdge(s, g.X(c), g.Z(c), d); if (e !== E_DOOR && e !== E_WIDE) continue; for (const t of [1, 3]) { const m = c + DX[(d + t) & 3] + DZ[(d + t) & 3] * g.W; if (m < 0 || m >= s.open.length || s.room[m] !== R.id || !s.open[m] || s.frozen[m] || !D.isWall(m, d) || D.wall[m * 4 + d]) continue; D.on(D.at([m], d), 'switch', { n: r.chance(D.weird * 0.15) ? r.irange(4, 9) : r.irange(1, 2), k: r.int(2) }, 1.15, t === 1 ? 0.42 : -0.42); break; } } }
  const ceil = (type: string, p: number, prm: PropParams = {}) => { for (const c of R.cells) if (!s.frozen[c] && r.chance(p)) { const x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL; if (s.props.some((q) => Math.abs(q.x - x) < 0.95 && Math.abs(q.z - z) < 0.95 && (q.y > D.fy(c) + 1.9 || COLUMN.has(q.type)))) continue; addProp(s, type, x + r.pick([-0.3, 0.3]), D.cy(c), z + r.pick([-0.3, 0.3]), 0, prm); } };
  const tile = [LOBBY, OFFICE, CLINIC].includes(R.biome); if (tile) ceil('diffuser', 0.028); const bare = !!R.hall?.arch || !!R.hall?.roof || R.hall?.kind === 'tunnel'; ceil('sprinkler', R.biome === HOME || R.biome === POOLS || bare ? 0 : 0.03); if (r.chance(0.5) && !bare) ceil('smoke', 0.012);
  if (r.chance(0.28)) { const q = D.run(R, 1); if (q) { const h = D.cy(q.cells[0]) - D.fy(q.cells[0]); D.on(q, 'vent', { w: 0.6, h: 0.3 }, r.chance(0.7) ? h - 0.35 : 0.3); D.use(q); } }
}

/** chair, mostly fine */
const chair = (D: Deco, c: number, x: number, z: number, yaw: number, p: PropParams = {}, k = 1): PropInst => { const r = D.r, q: PropParams = { ...p }; if (r.chance(D.weird * 0.25 * k)) { const e = r.int(5); if (e === 0) q.side = 2; else if (e === 1) q.side = 3; else if (e === 2) q.n = r.pick([3, 5, 6]); else if (e === 3) q.sh = r.pick([0.2, 0.75]); else q.bh = r.pick([0.9, 1.3]); } return addProp(D.g.s, 'chair', x, D.fy(c), z, yaw, D.draft(q, 0.6 * k), { seed: r.int(9999) }); };

function set(D: Deco, R: Room, chairs: number, t: PropParams, cp: PropParams): boolean { // table with chairs around it
  const r = D.r, g = D.g, c = D.spot(R, 1); if (c < 0) return false; const x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL, w = (t.w as number) ?? 1.2, l = (t.l as number) ?? 0.8, rot = r.chance(0.5) ? 0 : 90, wrong = r.chance(D.weird * 0.3); D.hold(c);
  D.stand(c, 'table', rot, D.draft(t, 0.7)); for (let i = 0; i < chairs; i++) { const a = [180, 0, 90, 270][i % 4], along = i % 4 < 2, off = along ? l / 2 + 0.22 : w / 2 + 0.22, yaw = (a + rot) % 360, q = (yaw * Math.PI) / 180, sh = i > 3 ? 0.5 : 0; chair(D, c, x - Math.sin(q) * off + Math.cos(q) * sh, z + Math.cos(q) * off + Math.sin(q) * sh, wrong ? yaw + 180 : yaw + (r.chance(0.3) ? r.irange(-14, 14) : 0), cp); } return true;
}

function lobby(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, n = R.cells.length; if (pass || n < 10) return; if (!r.chance(R.kind === 'kin' ? 1 : 0.3 + D.weird * 0.2)) return;
  const k = r.weighted([['chair', 4], ['plant', 1.3], ['boxes', 1.5], ['cab', 1.3], ['door', 2.4], ['cooler', 1], ['lamp', 1], ['crt', 0.9], ['sofa', 1.1], ['bed', 0.6], ['table', 1.2], ['picture', 2], ['wchairs', 0.8]] as const);
  const wall1 = (type: string, p: PropParams, y = 0, deep = false, m = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p), y); D.use(q, deep); } };
  if (k === 'chair') { const q = r.chance(0.5) ? D.run(R, 1, true) : null; if (q) { D.on(q, 'chair', D.draft({ c: r.pick([0xb0573a, 0x3f6f87, 0x7a7a72]) }), 0, 0, { out: r.range(0.45, 0.7), yaw: r.chance(0.65) ? 180 : r.irange(-20, 20) }); D.use(q, true); } else { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'chair', r.pick([0, 90, 180, 270]) + r.irange(-12, 12), D.draft({ c: r.pick([0xb0573a, 0x3f6f87, 0x7a7a72]) })); D.hold(c); } } }
  else if (k === 'plant') wall1('plant', { h: r.range(1, 1.5) }, 0, true); else if (k === 'boxes') { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'boxes', r.int(360), { n: r.irange(2, 6) }); D.hold(c); } } else if (k === 'cab') wall1('filecab', { n: r.irange(2, 5) }, 0, true); else if (k === 'door') wall1('door', { c: r.pick(DOORC), hy: r.chance(0.8) ? 1 : r.pick([0, 0.3, 1.7]), hx: r.pick([0.82, -0.82, 0]) });
  else if (k === 'cooler') wall1('cooler', {}, 0, true); else if (k === 'lamp') { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'floorlamp', 0, D.draft({ h: r.range(1.3, 1.8) })); D.hold(c); } } else if (k === 'crt') { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'crt', r.pick([0, 90, 180, 270]), {}); D.hold(c); } } else if (k === 'sofa') wall1('sofa', { n: r.irange(1, 3), c: r.pick([0x7c7550, 0x6d5646, 0x59655c]) }, 0, true, 2); else if (k === 'bed') { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'bed', r.pick([0, 90, 180, 270]), D.draft({ hb: 0, c: 0x8a8468 })); D.hold(c, 1, 2); } }
  else if (k === 'table') set(D, R, r.irange(1, 4), { w: 1.2, l: 0.8, k: 1, c: 0xb9b19a }, { c: 0xb0573a }); else if (k === 'picture') wall1('picture', { i: r.int(PICTURES), s: r.pick([0.4, 0.6, 0.8]), tilt: r.chance(0.3) ? r.irange(-6, 6) : 0 }, 1.5); else { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'wchairs', r.pick([0, 90, 180, 270]), D.draft({ n: r.irange(2, 4) })); D.hold(c, 1); } }
}

/** a hole in the wall to the next room, for something lower */
function hatch(D: Deco, R: Room): boolean {
  const g = D.g, s = g.s, r = D.r; for (const c of r.shuffle([...R.cells]).slice(0, 60)) for (let d = 0; d < 4; d++) { const x = g.X(c), z = g.Z(c), nx = x + DX[d], nz = z + DZ[d]; if (!isOpen(s, nx, nz) || s.frozen[c]) continue; const n = nz * g.W + nx; if (s.frozen[n] || s.room[n] === R.id || !D.isWall(c, d) || D.wall[c * 4 + d] || D.wall[n * 4 + ((d + 2) & 3)] || D.taken[c] > 1 || D.taken[n] > 1 || s.wet[c] || s.wet[n] || Math.abs(ledge(s, c, d)) > 5) continue; if (g.rooms[s.room[n] - 1].kind === 'attractor') continue; D.hole = c; if (d === 0) s.eN[z * g.W + x] = E_CRAWL; else if (d === 2) s.eN[(z + 1) * g.W + x] = E_CRAWL; else if (d === 3) s.eW[z * (g.W + 1) + x] = E_CRAWL; else s.eW[z * (g.W + 1) + x + 1] = E_CRAWL; return true; } return false;
}
function cubicles(D: Deco, R: Room): void {
  const g = D.g, s = g.s, r = D.r;
  for (const c of R.cells) { if (s.frozen[c] || D.taken[c] || D.doorway(c)) continue; const x = g.X(c), z = g.Z(c); for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * g.W; if (!isOpen(s, x + DX[d], z + DZ[d]) || getEdge(s, x, z, d) !== E_HALF || s.room[n] !== R.id) continue; const L = getEdge(s, x, z, (d + 3) & 3) === E_HALF || D.isWall(c, (d + 3) & 3), RR = getEdge(s, x, z, (d + 1) & 3) === E_HALF || D.isWall(c, (d + 1) & 3); if (!L && !RR) continue; if (!r.chance(0.72)) break; const q = D.at([c], d); D.on(q, 'desk', { w: 1.04, hs: r.chance(0.1) ? 0 : 1 }); D.on(q, 'monitor', D.draft({ k: r.chance(0.13) ? (r.chance(0.4) ? 3 : 1) : 0 }, 0.4), 0.745, r.range(-0.2, 0.05), { out: 0.3 }); if (r.chance(0.8)) D.on(q, 'keyboard', {}, 0.745, -0.1, { out: 0.55 }); if (r.chance(0.35)) D.on(q, 'phone', { n: r.chance(0.7) ? 12 : r.pick([1, 3, 24]) }, 0.745, 0.32, { out: 0.35 }); if (r.chance(0.35)) D.on(q, 'mug', { n: r.chance(0.8) ? 1 : 2, c: r.pick([0xd8d2c0, 0x7a2f28, 0x2f4a5c]) }, 0.745, 0.42, { out: 0.55 }); const m = c - DX[d] - DZ[d] * g.W; if (s.open[m] && s.room[m] === R.id && !s.frozen[m] && !D.taken[m] && r.chance(0.9)) { D.on(q, 'swivel', D.draft({}, 0.7), 0, r.range(-0.15, 0.15), { out: r.range(0.95, 1.15), yaw: 180 + r.irange(-35, 35) }); D.taken[m] = 1; } D.wall[c * 4 + d] = 1; D.taken[c] = 2; break; } }
}
function office(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, n = R.cells.length, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return !!q; };
  if (r.chance(0.35)) W('clock', { i: r.int(CLOCKS), a: r.int(360), a2: r.int(360) }, 1.95, false, 1, 0.3);
  if (pass) { if (r.chance(0.5)) W('door', { k: 1, c: 0xa9a79c, fc: 0x77787a, n: r.int(12) }); if (r.chance(0.2)) W('extinguisher', {}, 0.7); return; }
  if (r.chance(0.4)) W('window', { w: 1.0, h: 1.1, bl: r.range(0.2, 1), st: r.weighted([[0, 3], [1, 1], [2, 2]] as const), m: M.paintGrey, i: 2.4 }, 0.95);
  for (let i = 0; i < 1 + n / 45; i++) { const k = r.weighted([['cab', 3], ['cooler', 1.4], ['copier', 1.2], ['board', 2], ['plant', 2], ['shelf', 1.6], ['desk', 1.6], ['meet', R.style === 'cubicles' ? 0 : 2.4], ['bin', 1]] as const); if (k === 'cab') { W('filecab', { n: r.irange(2, 4), open: r.chance(0.15) ? 1 : -1 }, 0, true); if (r.chance(0.5)) W('filecab', { n: r.irange(2, 4) }, 0, true); } else if (k === 'cooler') W('cooler', {}, 0, true); else if (k === 'copier') W('copier', {}, 0, true); else if (k === 'board') W('whiteboard', { t: r.int(3) }, 1.45, false, 2, 0.4); else if (k === 'plant') W('plant', { h: r.range(1, 1.6), k: r.int(2) }, 0, true); else if (k === 'shelf') W('shelf', { fill: r.pick([0, 1, 2, 3]) }, 0, true); else if (k === 'desk') W('desk', {}, 0, true, 2); else if (k === 'meet') set(D, R, r.irange(2, 4), { w: 1.6, l: 0.9 }, { c: 0x4a5a66 }); else W('bin', {}, 0, true); }
}
function pools(D: Deco, R: Room, pass: boolean): void {
  if (R.hall) { bath(D, R, R.hall); return; }
  const r = D.r, g = D.g, s = g.s, W = (type: string, p: PropParams, y = 0, deep = false, m = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, 0.8), y); D.use(q, deep); } }; if (pass) { if (r.chance(0.2)) W('sign', { i: 'sign_' + r.pick(['nodive', 'wait', 'deep']) }, 1.6); return; }
  if (r.chance(0.5)) W('sign', { i: 'sign_nodive', w: 0.48, h: 0.32 }, 1.6); if (r.chance(0.35)) W('lifering', {}, 1.35);
  // ladders on the edges of basins
  const rim: [number, number][] = []; for (const c of R.cells) if (!s.frozen[c] && s.floorH[c] === R.floor) for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * g.W; if (s.open[n] && s.room[n] === R.id && s.floorH[n] < R.floor - 40) rim.push([c, d]); }
  for (let i = 0; i < (rim.length ? r.irange(1, 2) : 0); i++) { const [c, d] = r.pick(rim); D.stand(c, 'ladder', d * 90, D.draft({}, 0.6), { dx: DX[d] * CELL * 0.5, dz: DZ[d] * CELL * 0.5 }); D.taken[c] = 1; }
  if (rim.length && r.chance(0.25)) { const [c, d] = r.pick(rim); if (!D.taken[c]) { D.stand(c, r.chance(0.5) ? 'board' : 'slide', d * 90, { h: r.chance(0.5) ? 0.5 : 1.6 }, {}); D.taken[c] = 2; } }
  if (r.chance(0.3)) { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, r.pick(['chair', 'guardchair', 'plant', 'bench']), r.pick([0, 90, 180, 270]), D.draft({ c: 0xe0ddd0 })); D.hold(c); } }
}
/** a large hall: the same few things over and over, in step with the pattern. And, in the hall they were invented for, one thing that is not like the others */
/** the projectors know where their picture is, so that one can see their light in the air. And a picture only has a shadow on it if there is something that throws it. See game/shade.ts */
function aim(g: Gen): void {
  const s = g.s, q = s.props.filter((p) => p.type === 'projector'), off = (a: number, b: number, m: number): number => { const d = Math.abs(a - b) % (m * CELL); return g.torus ? Math.min(d, m * CELL - d) : Math.abs(a - b); }, mod = (a: number, m: number): number => ((a % m) + m) % m;
  for (const p of s.props) {
    if (p.type !== 'filmscreen' || p.fixed || !num(p.p, 'bd', 0)) continue; const a = (p.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), c = picture(p.p), D = num(p.p, 'bd', 0) - c.z, o = q.find((o) => off(o.x, p.x + nx * (D + 0.52), g.W) + off(o.z, p.z + nz * (D + 0.52), g.H) < 0.4 && mod(o.yaw - p.yaw, 360) === 180);
    if (o && !o.fixed) {
      const t: PropParams = { ...o.p, bd: p.p.bd, bh: p.p.bh, w: Math.round(c.w * 100) / 100, y: c.y }, k = ray(t)!, room = s.room[mod(Math.floor((p.z + nz * 0.5) / CELL), g.H) * g.W + mod(Math.floor((p.x + nx * 0.5) / CELL), g.W)]; let ok = true; for (let z = 0.2; z < k.D && ok; z += 0.4) for (const e of [-1, -0.5, 0, 0.5, 1]) { const x = p.x + nx * (D - z) + nz * e * k.r * z, y = p.z + nz * (D - z) - nx * e * k.r * z, X = Math.floor(x / CELL), Z = Math.floor(y / CELL); if (!g.torus && (X < 0 || Z < 0 || X >= g.W || Z >= g.H)) ok = false; else { const q = mod(Z, g.H) * g.W + mod(X, g.W); if (s.frozen[q] || s.room[q] !== room) ok = false; } } // there is nothing in its way
      if (ok) { o.p = t; o.id = propHash(o.type, o.seed, t); continue; }
    }
    if (o?.fixed) continue; const { bd: _d, bh: _h, ...rest } = p.p; p.p = rest; p.id = propHash(p.type, p.seed, rest); if (o) { o.p = { ...o.p, on: 0 }; o.id = propHash(o.type, o.seed, o.p); }
  }
  for (const o of q) if (!o.fixed && !o.ident && num(o.p, 'i', 260) === 30 && num(o.p, 'on', 1) && !num(o.p, 'bd', 0)) { o.p = { ...o.p, on: 0 }; o.id = propHash(o.type, o.seed, o.p); }
}

/** Where the lamps only shine for whoever moves (doze.ts): sometimes there is one sign that always shines, and next to a way in there is what somebody has written about the lamps. Whoever stands there and reads it will see what is meant */
function asleep(D: Deco, R: Room, h: Hall): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(h.seed, 93)), l: [number, number][] = [], ways: number[] = []; for (const c of R.cells) { if (s.frozen[c]) continue; if (D.doorway(c)) ways.push(c); for (let d = 0; d < 4; d++) if (D.isWall(c, d) && !D.wall[c * 4 + d]) l.push([c, d]); }
  const text = r.chance(0.6), near = l.filter(([c, d]) => { if (D.doorway(c) || D.taken[c] > 1 || s.wet[c] || s.tilt[c] || s.floorH[c] !== R.floor || D.isWall(c, (d + 1) & 3) || D.isWall(c, (d + 3) & 3)) return false; let n = 99; for (const w of ways) n = Math.min(n, Math.abs(g.X(w) - g.X(c)) + Math.abs(g.Z(w) - g.Z(c))); return n < 5; });
  if (text && near.length) { const [c, d] = r.pick(near), q = D.at([c], d); D.on(q, 'slip', { t: 'LAMP|IT CAN SEE WHETHER|SOMEBODY IS THERE.|IT DOES NOT SAY WHO.', tilt: r.irange(-4, 4) }, 1.5); D.use(q); }
  if (r.chance(0.45)) { const m = l.filter(([c, d]) => !D.wall[c * 4 + d]); if (m.length) { const [c, d] = r.pick(m); D.on(D.at([c], d), 'exitsign', { i: r.int(EXITS) }, R.floor / 100 + Math.min(2.4, R.ceil / 100 - 0.35) - D.fy(c)); D.wall[c * 4 + d] = 1; } }
}

function vast(D: Deco, R: Room, h: Hall): void {
  const r = D.r, g = D.g, s = g.s, inv = isoInv(h.L), own = new Set(R.cells), soaked = isSoaked(h); let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const c of R.cells) { const u = isoCX(inv, g.X(c), g.Z(c)), v = isoCZ(inv, g.X(c), g.Z(c)); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const wrap = (v: number, n: number): number => (g.torus ? ((v % n) + n) % n : v), at = (u: number, v: number): number => { const x = Math.floor(wrap(isoPX(h.L, u, v), g.W)), z = Math.floor(wrap(isoPZ(h.L, u, v), g.H)); return x >= 0 && z >= 0 && x < g.W && z < g.H ? g.c(x, z) : -1; };
  const o4 = DX.map((x, d) => x + DZ[d] * g.W), over = (l: number[]): boolean => l.every((c) => c >= 0 && own.has(c) && !s.frozen[c] && s.ceilH[c] === R.floor + R.ceil && [1, 2].every((d) => !l.includes(c + o4[d]) || getEdge(s, g.X(c), g.Z(c), d) === E_OPEN)), ok = (c: number, wet = false): boolean => c >= 0 && own.has(c) && !s.frozen[c] && (wet || soaked || !s.wet[c]) && !R.clear?.has(c), steps = (e: number): number[] => { if (!e) return [0]; const n = Math.max(1, Math.ceil(e * 2 - 0.01)); return Array.from({ length: n + 1 }, (_, i) => -e + (2 * e * i) / n); };
  const walled = (u: number, v: number, d: number): boolean => { const c = at(u, v), n = at(u + DX[d], v + DZ[d]), q = (d + h.L.k) & 3; if (!ok(c, true)) return false; const x = g.X(c) + DX[q], z = g.Z(c) + DZ[q]; return g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H) ? ok(n, true) && wallAt(h, g.X(c), g.Z(c), q) === E_WALL : sideKind(s, g.X(c), g.Z(c), q) === E_WALL; };
  /** false if there is no room for it, or if it would be in the way */
  const set = (q: Item, U: number, V: number, n: number): boolean => {
    const u = U * h.px + q.u, v = V * h.pz + q.v, x = isoPX(h.L, u, v), z = isoPZ(h.L, u, v), e = q.r ?? 0, f = q.ru ?? e; if (g.torus && (x < 0 || z < 0 || x >= g.W || z >= g.H)) return true; const on: number[] = [at(u, v)]; const thru: number[] = []; for (const a of steps(f)) for (const b of steps(e)) (q.gap && Math.max(Math.abs(a), Math.abs(b)) < q.gap ? thru : on).push(at(u + a, v + b)); if (q.gap) thru.push(on.shift()!); if (!(q.hang ? over(on) && !(s.upside && on.some((c) => R.clear?.has(c))) : on.every((c) => ok(c, q.wet))) || !thru.every((c) => c >= 0 && own.has(c) && !s.frozen[c])) return false; const c = q.gap ? thru[0] : on[0];
    if (q.wall !== undefined && ![-0.5, 0.5].every((t) => walled(u + (q.wall! & 1 ? 0 : t), v + (q.wall! & 1 ? t : 0), q.wall!))) return false; const mine = q.wall === undefined ? [] : steps(Math.max(0.5, q.wall & 1 ? e : f)).map((t) => at(u + (q.wall! & 1 ? 0 : t), v + (q.wall! & 1 ? t : 0)) * 4 + ((q.wall! + h.L.k) & 3)); if (mine.some((k) => D.wall[k] === 1)) return false; /* there is a window already */ if (q.off && on.some((c) => D.doorway(c))) return false;
    if (q.by) { const m = s.wMat[at(U * h.px + q.by[0] + 0.5, V * h.pz + q.by[1] + 0.5)]; if (m !== M.flatLow && m !== M.flatMid) return false; } if (q.under !== undefined && [...on, ...thru].some((c) => s.ceilH[c] - s.floorH[c] !== q.under)) return false; if (q.lev !== undefined && on.some((c) => s.floorH[c] !== R.floor + q.lev! || s.tilt[c])) return false; if (q.rim !== undefined) { const d = (q.rim + h.L.k) & 3, drop = (c: number): boolean => { const n = g.c(Math.floor(wrap(g.X(c) + DX[d], g.W)), Math.floor(wrap(g.Z(c) + DZ[d], g.H))); return own.has(n) && s.floorH[c] === R.floor && s.floorH[n] === R.floor - PIT && !s.tilt[n] && getEdge(s, g.X(c), g.Z(c), d) === E_OPEN; }; if (!on.every(drop)) return false; }
    const p = q.abs ? { ...q.p, h: R.ceil / 100 } : q.full ? { ...q.p, h: Math.round(D.cy(c) * 100 - D.fy(c) * 100) / 100 } : q.p ?? {}; addProp(s, q.t, x * CELL, (q.abs ? R.floor / 100 : q.top ? D.cy(c) : D.fy(c)) + (q.y ?? 0), z * CELL, (q.yaw + h.L.k * 90) % 360, p, { seed: hashInts(h.seed, U, V, n) >>> 8 });
    for (const k of mine) if (k >= 0) D.wall[k] = 2; // and nobody else puts anything here
    if (q.solid) for (const a of steps(f * 0.9)) for (const b of steps(e * 0.9)) D.taken[at(u + a, v + b)] = 2; return true;
  };
  for (let V = Math.floor(v0 / h.pz); V <= Math.floor(v1 / h.pz); V++) for (let U = Math.floor(u0 / h.px); U <= Math.floor(u1 / h.px); U++) { const l = items(h, new RNG(hashInts(h.seed, U, V)), U, V); for (let n = 0; n < l.length; n++) if (!set(l[n], U, V, n) && l[n].or) l.push(l[n].or!); }
  if (pure(h)) return;
  const high = (type: string, p: PropParams, y: number): void => { const l = R.cells.flatMap((c) => (s.frozen[c] ? [] : [0, 1, 2, 3].filter((d) => D.isWall(c, d) && !D.wall[c * 4 + d]).map((d): [number, number] => [c, d]))); if (!l.length) return; const [c, d] = r.pick(l), q = D.at([c], d); D.on(q, type, p, R.floor / 100 + y - D.fy(c)); D.wall[c * 4 + d] = 1; };
  if (r.chance(0.6)) high('clock', { i: r.int(CLOCKS), a: r.int(360), a2: r.int(360), d: r.pick([0.4, 0.6, 0.9]), hands: r.chance(D.weird * 0.4) ? r.pick([0, 1, 3]) : 2 }, Math.min(R.ceil / 100 - 0.6, 2.6));
  if (h.water && r.chance(0.5)) high('exitsign', { i: r.int(EXITS) }, 2.4);
  if (h.sense) asleep(D, R, h);
  if (h.kind === 'gallery') unfinished(D, R);
  if (R.kind !== 'hall') return;
  // as near to the middle as it gets, with nothing around it
  const [x0, z0, x1, z1] = g.bounds(R), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, room = (c: number, n: number): boolean => { for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const q = c + i + j * g.W; if (!own.has(q) || s.frozen[q] || D.taken[q] || s.floorH[q] !== s.floorH[c]) return false; for (const d of [0, 3]) if (getEdge(s, g.X(q), g.Z(q), d) !== E_OPEN) return false; } return true; };
  const mid = (n: number): number => { let b = -1, bd = 1e9; for (const c of R.cells) { const d = Math.hypot(g.X(c) - mx, g.Z(c) - mz) + r.next() * 5; if (d < bd && room(c, n)) { bd = d; b = c; } } return b; }, turn = r.int(4), put = (c: number, t: string, yaw: number, p: PropParams = {}, dx = 0, dz = 0, y = 0): void => { const a = (turn * Math.PI) / 2, cs = Math.round(Math.cos(a)), sn = Math.round(Math.sin(a)); D.stand(c, t, (yaw + turn * 90) % 360, p, { dx: dx * cs - dz * sn, dz: dx * sn + dz * cs, y }); };
  if (R.biome === HOME && h.kind === 'bare') { const c = mid(2); if (c < 0) return; put(c, 'rug', 0, { w: 3, l: 2.2 }); put(c, 'sofa', 0, { n: 3, c: 0x6d5646 }, 0, 1.75); put(c, 'crt', 180, { on: r.chance(0.7) ? 1 : 0 }, 0, -1.6); put(c, 'floorlamp', 0, {}, 1.75, 1.3); put(c, 'table', 0, { w: 1.1, l: 0.6, h: 0.42 }); D.hold(c, 2); return; }
  if (h.kind === 'atrium' || h.kind === 'court') { centre(D, R, mid, put); return; }
  if (['gates', 'checkin', 'claim', 'tickets', 'arcade'].includes(h.kind) && new RNG(hashInts(s.seed, 1909, R.id)).chance(0.22)) nowhere(D, R);
  if (h.kind !== 'bare' && h.kind !== 'posts' && h.kind !== 'baffles' && h.kind !== 'crosses' && h.kind !== 'cistern') return;
  const c = mid(1); if (c < 0 || !r.chance(0.75)) return; const k = r.weighted([['chair', 5], ['phone', 1.4], ['floorlamp', 2], ['crt', 1.6], ['door', 1.6], ['wchairs', 1.6], ['bed', 1], ['row', 2], ['plant', 1], ['lamppost', R.ceil > 400 ? 3 : 0], ['ladder', 0.5]] as const); D.hold(c, 1);
  if (k === 'phone') { put(c, 'table', 0, { w: 0.6, l: 0.6 }); put(c, 'phone', 0, {}, 0, 0, 0.745); } else if (k === 'door') { put(c, 'door', 0); put(c, 'door', 180); } else if (k === 'row') { for (let i = -3; i <= 3; i++) { const n = c + i * (turn & 1 ? g.W : 1); if (own.has(n) && !s.frozen[n] && !D.isWall(n, turn)) put(n, 'chair', 0, { c: 0x7a7a72 }); } }
  else put(c, k, 0, k === 'chair' ? { c: r.pick([0xb0573a, 0x3f6f87, 0x7a7a72]) } : k === 'crt' ? { on: 1 } : k === 'wchairs' ? { n: 4 } : k === 'ladder' ? { dn: 0.2, n: 1 } : {});
}

/** what they put in the middle, so that people would have somewhere to meet */
function centre(D: Deco, R: Room, mid: (n: number) => number, put: (c: number, t: string, yaw: number, p?: PropParams, dx?: number, dz?: number, y?: number) => void): void {
  const r = D.r, k = r.weighted([['fountain', 3], ['escalator', 5], ['prize', 2], ['people', 1.4], ['', 2]] as const); if (!k) return; if (k === 'escalator') { nowhere(D, R); return; } const c = mid(2); if (c < 0) return; D.hold(c, 2);
  if (k === 'fountain') put(c, 'fountain', 0, { m: r.pick([M.tileGreen, M.tileAqua, M.tilePink]) });
  else if (k === 'prize') { put(c, 'rug', 0, { w: 2.4, l: 4.8 }); put(c, 'car', 0, { on: 0, n: r.chance(0.6) ? 4 : 6, c: r.pick([0x8a3b32, 0x3d5f8a, 0xd8d2bd]) }); put(c, 'stanchion', 0, { n: 4, w: 2.9, l: 5.1 }); }
  else { const v = r.pick([1, 2, 0]), n = r.irange(5, 7), out = r.chance(0.5); for (let i = 0; i < n; i++) { const a = Math.round((i / n) * 360), q = (a * Math.PI) / 180; put(c, 'mannequin', out ? a : (a + 180) % 360, { v: i === 2 ? 3 : v }, Math.sin(q) * 1.7, -Math.cos(q) * 1.7); } }
}
/** Stairs that go by themselves, to the floor above. There is none. As near to the middle of the hall as there is room for them */
function nowhere(D: Deco, R: Room): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 1907, R.id)), own = new Set(R.cells), [x0, z0, x1, z1] = g.bounds(R), mx = (x0 + x1 + 1) / 2, mz = (z0 + z1 + 1) / 2;
  const busy = new Set<number>(), mark = (x: number, z: number): void => { for (const i of [-0.7, 0, 0.7]) for (const j of [-0.7, 0, 0.7]) busy.add(Math.floor((z + j) / CELL) * g.W + Math.floor((x + i) / CELL)); };
  for (const p of s.props) if (p.y < (R.floor + R.ceil) / 100 - 0.3) { mark(p.x, p.z); if (p.type === 'stairway') for (let k = 1, a = (p.yaw * Math.PI) / 180; k < 14; k++) mark(p.x - Math.sin(a) * k * 0.6, p.z + Math.cos(a) * k * 0.6); }
  const fits = (c: number, w: number, l: number): boolean => { for (let j = 0; j < l; j++) for (let i = 0; i < w; i++) { const q = c + i + j * g.W; if (!own.has(q) || busy.has(q) || R.clear?.has(q) || s.frozen[q] || D.taken[q] || s.wet[q] || s.tilt[q] || s.floorH[q] !== s.floorH[c] || s.ceilH[q] < s.ceilH[c] || (i && getEdge(s, g.X(q), g.Z(q), 3) !== E_OPEN) || (j && getEdge(s, g.X(q), g.Z(q), 0) !== E_OPEN)) return false; } return true; };
  for (const h of [3.6, 2.9, 2.25, 1.4]) {
    if (h > R.ceil / 100 - 1.9) continue; const [a, e] = reach(h), n = Math.ceil((a + e) / CELL), long = n + 2; let b: [number, number, number] | null = null, bd = 1e9; // two more in front of it, for whoever wants to go up
    for (const c of R.cells) for (const t of [0, 1]) { const w = t ? long : 3, l = t ? 3 : long, d = Math.hypot(g.X(c) + w / 2 - mx, g.Z(c) + l / 2 - mz); if (d < bd && fits(c, w, l)) { bd = d; b = [c, w, l]; } } if (!b) continue;
    const [c, w, l] = b, wide = w > l, all = Array.from({ length: w * l }, (_, i) => c + (i % w) + Math.floor(i / w) * g.W), ups = r.chance(0.5) ? [0, 1] : [1, 0], of = (k: number): number[] => all.filter((q) => { const j = wide ? g.X(q) - g.X(c) : g.Z(q) - g.Z(c); return k ? j >= 2 : j < n; }), far = ups.find((k) => D.passable(R, of(k))); if (far === undefined) continue; for (const q of all) D.taken[q] = 1; for (const q of of(far)) D.taken[q] = 2;
    const up = wide ? (far ? 1 : 3) : far ? 2 : 0, m = (a - e) / 2 + CELL; addProp(s, 'stairway', (g.X(c) + w / 2) * CELL + DX[up] * m, D.fy(c), (g.Z(c) + l / 2) * CELL + DZ[up] * m, ((up + 2) & 3) * 90, { n: 2, w: 0.8, h, go: 'ud', free: 1, nw: 1 }, { seed: 7 }); return;
  }
}
/** closed shops along the walls, one next to the other wherever two cells of wall are free */
function shops(D: Deco, R: Room, share: number, all?: { sh: number }): void {
  const r = D.r, g = D.g, s = g.s, own = new Set(R.cells), shut = all?.sh ?? r.weighted([[1, 5], [0, 3], [0.5, 2]] as const), high = Math.min(2.75, (R.ceil - 4) / 100); if (high < 2.3) return;
  const free = (c: number, d: number): boolean => own.has(c) && !s.frozen[c] && !s.wet[c] && !D.wall[c * 4 + d] && !D.taken[c] && D.isWall(c, d) && s.floorH[c] === R.floor && s.ceilH[c] - s.floorH[c] >= high * 100;
  for (let d = 0; d < 4; d++) { const st = DX[(d + 1) & 3] + DZ[(d + 1) & 3] * g.W, on = (c: number): boolean => own.has(c + st) && free(c + st, d) && getEdge(s, g.X(c), g.Z(c), (d + 1) & 3) === E_OPEN;
    for (const a of R.cells) { if (!free(a, d) || (own.has(a - st) && free(a - st, d) && getEdge(s, g.X(a), g.Z(a), (d + 3) & 3) === E_OPEN)) continue; const l = [a]; while (on(l[l.length - 1])) l.push(l[l.length - 1] + st); if (l.length < 2 || !r.chance(share)) continue;
      const n = l.length >> 1, off = (l.length & 1) * CELL * 0.5; for (let i = 0; i < n; i++) { if (r.chance(0.05)) continue; const q = D.at([l[i * 2], l[i * 2 + 1]], d); D.on(q, 'shopfront', { w: 2.3, h: high, i: r.int(SHOPS), sh: r.chance(0.07) ? r.pick([0, 0.4, 0.8]) : shut === 0.5 ? r.int(2) : shut, on: r.chance(0.12) ? 1 : 0, ...(R.hall?.roof ? { t: 0.25 } : {}) }, 0, -off); /* t counts to the left, cells to the right */ for (const c of [l[i * 2], l[i * 2 + 1], ...(off ? [l[i * 2 + 2]] : [])]) D.wall[c * 4 + d] = 1; } } }
}
function mall(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, n = R.cells.length, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  const put = (type: string, p: PropParams, rad: number, k = 1, yaw = r.int(4) * 90): number => { const c = D.spot(R, rad); if (c < 0) return c; D.stand(c, type, yaw, D.draft(p, k)); D.hold(c, rad > 1 ? 1 : 0); return c; };
  if (pass || R.kind === 'hall' || r.chance(0.3)) { // the way past the shops
    shops(D, R, 0.92); const tub = { m: r.pick([M.terrazzo, M.tileGreen, M.tilePink]) };
    for (let i = 0; i < Math.min(6, n / 26); i++) { const k = r.weighted([['tub', 4], ['bench', 4], ['map', 1], ['bin', 1.2], ['vend', 0.8], ['cart', 0.7], ['lift', 0.7], ['people', 0.7]] as const); if (k === 'tub') { if (put('planter', tub, 2, 0.4) < 0) put('planter', { ...tub, ring: 0, r: 0.45, h: 0.5, n: 14 }, 1, 0.5); } else if (k === 'bench') put('bench', { l: 1.9, side: r.int(2), c: 0x7d5a3a }, 1); else if (k === 'map') put('directory', {}, 1, 0.3); else if (k === 'vend') W('vending', { on: r.chance(0.8) ? 1 : 0 }, 0, true); else if (k === 'lift') { const q = D.run(R, 2); if (q) { D.on(q, 'elevator', { gap: r.chance(0.3) ? r.irange(2, 9) : 0 }); D.use(q); } } else if (k === 'people') put('mannequin', { v: r.int(5) }, 1, 0.3); else put(k, {}, 1); }
    return;
  }
  // inside one of them
  const k = r.weighted([['clothes', 4], ['shelves', n > 24 ? 3 : 0], ['bare', 2], ['tables', 1.6], ['hair', 1], ['stock', 1.2]] as const);
  if (k === 'clothes') { for (let i = 0; i < 2 + n / 12; i++) { if (r.chance(0.7)) put('rack', { n: r.irange(2, 9) }, 1, 0.4, r.int(2) * 90); else put('mannequin', { v: r.weighted([[0, 4], [1, 2], [2, 2], [3, 1], [4, 1]] as const) }, 1, 0.2, r.int(8) * 45); } W('counter', { w: 1.2, sink: 0 }, 0, true, 1, 0.3); }
  else if (k === 'shelves') for (let i = 0; i < 1 + n / 16; i++) put('gondola', { l: 2.4, n: 5, h: 1.6, fill: r.chance(0.2) ? 2 : 0 }, 1, 0.4, 0);
  else if (k === 'tables') { const c = r.pick([0xb5533c, 0x3f8f97, 0xc8a53a]); for (let i = 0; i < 1 + n / 9; i++) put('foodtable', { c }, 1, 0.5, 0); }
  else if (k === 'hair') for (let i = 0; i < 2 + n / 14; i++) { const q = D.run(R, 1, true); if (!q) break; D.on(q, 'swivel', D.draft({}, 0.5), 0, 0, { out: 0.8, yaw: r.chance(0.3) ? 0 : 180 }); D.on(q, 'picture', { bk: 1, m: M.pPlastic, s: 0.7 }, 1.35); D.use(q, true); }
  else if (k === 'stock') for (let i = 0; i < 1 + n / 12; i++) put(r.pick(['boxes', 'cart', 'pallet', 'rack']), { n: r.irange(2, 5) }, 1);
  else if (r.chance(0.6)) put(r.pick(['chair', 'phone', 'mannequin', 'cart']), { v: 1 }, 1);
  if (r.chance(0.3)) W('sign', { i: 'sign_' + r.pick(['staff', 'wait', 'thisway', 'noexit']) }, 1.6);
}
/** along the walls, just under the ceiling */
/** pipes along the walls under the ceiling. None of them runs inside another */
function pipes(D: Deco, R: Room, n: number, long = 0, sizes = [0.04, 0.06, 0.1], colours = [0xa7a79f, 0xa3382c, 0x55707a, 0xc2c0b4], low = 0.4, out = 0.15): void {
  const r = D.r; for (let i = 0; i < n; i++) { const q = D.run(R, long || r.irange(2, 5)); if (!q) break; const h = D.cy(q.cells[0]) - D.fy(q.cells[0]), l = q.n * CELL, w = r.pick(sizes), c = r.pick(colours);
    for (let k = 0; k < 6; k++) { const y = h - r.range(0.16, low), Y = y + D.fy(q.cells[0]), side = (o: { x: number; z: number }, d: number): number => (d & 1 ? o.z : o.x); if (D.g.s.props.some((o) => o.type === 'pipe' && o.yaw === q.yaw && Math.abs(o.y - Y) < w + (o.p.r as number) + 0.015 && Math.abs(side(o, q.d) - side(q, q.d)) < (l + (o.p.l as number)) / 2 && Math.abs(side(o, q.d + 1) - side(q, q.d + 1)) < 0.5)) continue; D.on(q, 'pipe', { l, r: w, c, hang: 0 }, y, 0, { out }); break; } } }
function parking(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length, c0 = level(R.wm), W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  pipes(D, R, 1 + n / 45); if (r.chance(0.35)) W('panel', { up: 1.0 }, 1.4); if (r.chance(0.5)) W('paper', { i: 'park' + r.int(12), w: 0.8, h: 0.8 }, 1.62, false, 1, 0); if (r.chance(0.25)) W('extinguisher', {}, 0.7);
  if (n < 30 || (pass && r.chance(0.6))) { if (!pass && r.chance(0.6)) { const q = D.run(R, 2); if (q) { D.on(q, 'elevator', { gap: r.chance(0.4) ? r.irange(2, 9) : 0, bt: r.irange(2, 9) }); D.use(q); } } if (r.chance(0.4)) W('ticket', {}, 0, true); return; }
  // spaces along the walls: the lines first, then whatever has been left between them
  const own = new Set(R.cells), free = (c: number): boolean => own.has(c) && !s.frozen[c] && !D.taken[c] && !s.wet[c] && s.floorH[c] === R.floor && !D.doorway(c), o = DX.map((x, d) => x + DZ[d] * g.W), clear = (c: number, d: number): boolean => getEdge(s, g.X(c), g.Z(c), d) === E_OPEN;
  for (let d = 0; d < 4; d++) { const st = o[(d + 1) & 3], back = o[(d + 2) & 3], deep = (c: number): boolean => { for (let i = 0; i < 4; i++) if (!free(c + back * i) || (i < 3 && !clear(c + back * i, (d + 2) & 3)) || !clear(c + back * i, (d + 1) & 3)) return false; return D.isWall(c, d); };
    for (const a of R.cells) { if (!deep(a) || deep(a - st)) continue; const l = [a]; while (deep(l[l.length - 1] + st)) l.push(l[l.length - 1] + st); const m = l.length >> 1; if (m < 2) continue;
      for (let i = 0; i <= m; i++) { const q = i < m ? l[i * 2] : l[i * 2 - 1], e = (i < m ? -0.5 : 0.5) * CELL, tx = DX[(d + 1) & 3], tz = DZ[(d + 1) & 3], bx = -DX[d], bz = -DZ[d]; D.stand(q + back, 'bayline', d & 1 ? 90 : 0, { l: 4.5 }, { dx: tx * e + bx * 0.65, dz: tz * e + bz * 0.65 }); if (i === m) break;
        const mid = (type: string, p: PropParams, out: number, yaw: number): void => { D.stand(q + back, type, yaw, p, { dx: tx * 0.6 + bx * out, dz: tz * 0.6 + bz * out }); }; if (r.chance(0.8)) mid('wheelstop', {}, -1.2, d * 90); const k = r.next(); if (k > 0.13 || !D.passable(R, [0, 1, 2, 3].flatMap((j) => [q + back * j, q + st + back * j]))) continue;
        if (k < 0.045) mid('car', { on: r.chance(0.2) ? 1 : 0, n: r.chance(0.7) ? 4 : 6, c: r.pick([0x7d8c8f, 0x8a3b32, 0xb7ab8c, 0x4b5a48, 0x3d4a63]) }, 0.7, (d * 90 + (r.chance(0.3) ? 180 : 0)) % 360); else if (k < 0.1) mid('shroud', { c: r.pick([0x9a9c98, 0x5d6a72, 0x8d8468]) }, 0.7, d * 90); else { mid(r.pick(['cart', 'chair', 'boxes', 'cone', 'bed']), {}, 0.6, r.int(4) * 90); }
        for (let j = 0; j < 4; j++) for (const z of [q, q + st]) D.taken[z + back * j] = 2; }
      for (const c of l) for (let j = 0; j < 4; j++) if (!D.taken[c + back * j]) D.taken[c + back * j] = 1; } }
  for (let i = 0; i < n / 70; i++) { const c = D.spot(R, 1); if (c < 0) break; const k = r.weighted([['farrow', 4], ['farrow2', 1], ['cone', 2], ['barrier', 1], ['ticket', 0.6], ['cart', 1]] as const); D.stand(c, k, r.int(4) * 90, k === 'barrier' ? { up: r.int(2), l: 1.6 } : {}); D.taken[c] = k === 'farrow' || k === 'farrow2' ? 1 : 2; }
  void c0;
}

/** what a gym has along its walls */
function bars(D: Deco, R: Room): void { const r = D.r, h = R.ceil / 100; for (let i = 0; i < 9; i++) { const q = D.run(R, 2, true); if (!q) break; if (r.chance(0.7)) D.on(q, 'wallbars', { h: Math.min(2.6, h - 0.4) }); else D.on(q, 'gymmat', { n: r.irange(2, 7) }, 0, 0, { out: 0.55 }); D.use(q, true); } const q = D.run(R, 1); if (q) { D.on(q, 'bell', {}, 2.7); D.use(q); } }
function school(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; }, clock = (): PropParams => ({ i: r.int(CLOCKS), a: r.int(360), a2: r.int(360), hands: r.chance(D.weird * 0.3) ? r.pick([0, 1, 3]) : 2 });
  if (pass || n < 20) { // lockers for as long as there is wall, and doors with a number
    const c = r.pick([0x4d7f92, 0x4d7f92, 0xb0683c, 0x6f8a5f]), two = r.chance(0.2) ? 1 : 0, wide = Math.min(g.bounds(R)[2] - g.bounds(R)[0], g.bounds(R)[3] - g.bounds(R)[1]) > 1; if (r.chance(0.5)) W('clock', clock(), 2.1, false, 1, 0.3); if (r.chance(0.4)) W('bell', {}, 2.25, false, 1, 0.3);
    for (let i = 0; i < n / 16; i++) { const q = D.run(R, 1, false, undefined, true); if (!q) break; const odd = r.chance(D.weird * 0.15); D.on(q, 'door', { k: 1, c: r.pick([0xb98a4a, 0x9fb0a4, 0xc9b48a]), fc: 0x6a7470, n: r.int(12), hy: odd ? r.pick([0, 0.4, 1.6]) : 1 }); D.use(q); }
    if (wide) for (let i = 0; i < n / 14; i++) { const m = r.irange(2, 6), q = D.run(R, m, true) ?? D.run(R, 1, true); if (!q) break; for (let k = 0; k < q.n; k++) D.on(q, 'lockers', D.draft({ c, two, open: r.chance(0.07) ? r.int(4) : -1 }, 0.12), 0, (k - (q.n - 1) / 2) * CELL); D.use(q, true); }
    for (let i = 0; i < 1 + n / 40; i++) { const k = r.weighted([['cork', 4], ['hooks', 3], ['kids', 3], ['bench', 1.5], ['fountain', 0], ['wet', 0.6]] as const); if (k === 'cork') W('corkboard', { n: r.irange(1, 5) }, 1.5, false, 2, 0.2); else if (k === 'hooks') W('hooks', { full: r.pick([0, 0, 1, 2, 10]) }, 1.25, false, 2, 0.3); else if (k === 'kids') { const q = D.run(R, 3); if (q) { for (let j = 0; j < 7; j++) D.on(q, 'paper', { i: 'kid' + r.int(DRAWINGS), w: 0.36, h: 0.283, tilt: r.irange(-4, 4) }, 1.35 + (j & 1) * 0.12, (j - 3) * 0.48); D.use(q); } } else if (k === 'bench') W('bench', { l: 1.8, side: 0 }, 0, true, 2); else { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'wetfloor', r.int(4) * 90, D.draft({})); D.hold(c); } } }
    return;
  }
  // a wall to look at, and everything else turned towards it
  const own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), depth = (c: number, d: number): number => { let k = 0; for (let q = c; own.has(q) && !s.frozen[q] && k < 12; q += o[d]) k++; return k; }, q = D.run(R, 3, false, (c, d) => depth(c, (d + 2) & 3) >= 5) ?? D.run(R, 3);
  if (!q || r.chance(0.12)) { const k = r.pick(['stack', 'mats', 'empty', 'shelves']); if (k === 'stack') for (let i = 0; i < n / 6; i++) { const c = D.spot(R, r.int(2)); if (c < 0) break; D.stand(c, 'schooldesk', r.int(4) * 90, { up: 1 }); D.hold(c); } else if (k === 'mats') for (let i = 0; i < 1 + n / 20; i++) { const c = D.spot(R, 1); if (c < 0) break; D.stand(c, r.pick(['gymmat', 'gymbox']), r.int(2) * 90, D.draft({ n: r.irange(1, 6) })); D.hold(c, 0); } else if (k === 'shelves') for (let i = 0; i < 2 + n / 14; i++) W('shelf', { fill: r.pick([0, 1, 2]) }, 0, true); return; }
  const d = q.d, side = (d + 1) & 3, back = (d + 2) & 3, wrong = r.chance(D.weird * 0.16), mid = q.cells[1]; D.on(q, 'blackboard', { i: r.chance(0.45) ? r.int(CHALKS) : -1 }, 1.55); D.use(q); for (const c of q.cells) for (let i = 0; i < 2; i++) { const m = c + o[back] * i; if (own.has(m) && !D.taken[m]) D.taken[m] = 1; }
  if (R.ceil >= 285 && r.chance(0.6)) D.on(q, 'alphabet', {}, 2.42);
  const t = mid + o[back] + o[r.chance(0.5) ? side : (side + 2) & 3]; if (own.has(t) && !s.frozen[t] && D.passable(R, [t])) { D.stand(t, 'desk', d * 90, D.draft({ w: 1.15, c: 0xd0b088 }, 0.5), { dx: DX[back] * 0.3, dz: DZ[back] * 0.3 }); D.taken[t] = 2; if (r.chance(0.5)) D.stand(t, r.pick(['globe', 'mug', 'cake', 'phone']), r.int(360), { n: 1 }, { dx: DX[back] * 0.05, dz: DZ[back] * 0.05, y: 0.745 }); }
  const two = r.chance(0.5) ? 2 : 1, up = r.chance(0.18) ? 1 : 0, c0 = r.pick([0xf2d6a4, 0xe0b888, 0xd8d8c8]), step = two === 2 ? 2 : r.pick([1, 2]), odd = r.int(30), ok = (c: number): boolean => own.has(c) && !s.frozen[c] && !D.taken[c] && !s.wet[c] && s.floorH[c] === R.floor && !D.doorway(c); let k = 0;
  for (let i = 3; i < 11; i++) for (let j = -6; j <= 6; j += step) { const c = mid + o[back] * i + o[side] * j; if (g.X(c) < 1 || !ok(c) || (two === 2 && !ok(c + o[side])) || [0, 1, 2, 3].some((e) => !own.has(c + o[e]) && !D.isWall(c, e))) continue; const cells = two === 2 ? [c, c + o[side]] : [c]; if (!D.passable(R, cells)) continue; D.stand(c, 'schooldesk', (d * 90 + (wrong !== (k === odd) ? 180 : 0)) % 360, D.draft({ n: two, c: c0, up }, 0.06), two === 2 ? { dx: DX[side] * 0.6, dz: DZ[side] * 0.6 } : {}); for (const m of cells) D.taken[m] = 2; k++; }
  if (r.chance(0.75)) W('clock', clock(), 2.15, false, 1, 0.3); if (r.chance(0.5)) W('worldmap', {}, 1.6, false, 2, 0.3); if (r.chance(0.5)) W('paper', { i: 'timetable', w: 0.24, h: 0.312 }, 1.5, false, 1, 0.1); if (r.chance(0.4)) W('corkboard', { n: r.irange(2, 5) }, 1.5, false, 2, 0.2); if (r.chance(0.4)) W('shelf', { fill: r.pick([0, 1, 2]) }, 0, true); if (r.chance(0.3)) W('hooks', { full: r.pick([0, 1, 9]) }, 1.25, false, 2, 0.2);
  for (let i = 0; i < 1 + n / 26; i++) W('window', { w: 1.0, h: 1.3, st: r.weighted([[0, 5], [1, 1], [2, 1.4]] as const), bl: r.chance(0.4) ? r.range(0.2, 0.9) : 0, m: M.brickWall, i: 2.4 }, 0.95, false, 1, 0.25);
}

/** glass along the walls on these sides, for as far as they go. Outside it is the same time of day everywhere in one place */
function panes(D: Deco, R: Room, sides: number[], most = 99): number {
  const g = D.g, s = g.s, own = new Set(R.cells), dark = hashInts(s.seed, 77) % 5 < 2 ? 1 : 0, h = Math.min(3.6, (R.ceil - 34) / 100); if (h < 2.2) return 0; let k = 0;
  const free = (c: number, d: number): boolean => own.has(c) && !s.frozen[c] && !s.wet[c] && !D.wall[c * 4 + d] && D.taken[c] < 2 && D.isWall(c, d) && s.floorH[c] === R.floor && s.ceilH[c] - s.floorH[c] >= h * 100 + 10;
  for (const d of sides) { const st = DX[(d + 1) & 3] + DZ[(d + 1) & 3] * g.W, on = (c: number): boolean => own.has(c + st) && free(c + st, d) && getEdge(s, g.X(c), g.Z(c), (d + 1) & 3) === E_OPEN;
    for (const a of R.cells) { if (!free(a, d) || (own.has(a - st) && free(a - st, d) && getEdge(s, g.X(a), g.Z(a), (d + 3) & 3) === E_OPEN)) continue; const l = [a]; while (on(l[l.length - 1])) l.push(l[l.length - 1] + st);
      for (let i = 0; l.length - i > 1 && k < most; k++) { const n = l.length - i === 4 ? 2 : Math.min(3, l.length - i), q = D.at(l.slice(i, i + n), d); D.on(q, 'bigwindow', { w: Math.round((n * CELL - 0.16) * 100) / 100, h, dark }); D.use(q); i += n; } } }
  return k;
}
/** a floor that goes by itself along the middle of a passage. along: 0 north and south, 1 east and west */
function walkway(D: Deco, R: Room, along: number): boolean {
  const r = D.r, g = D.g, s = g.s, own = new Set(R.cells), [x0, z0, x1, z1] = g.bounds(R), long = (along ? x1 - x0 : z1 - z0) + 1, wide = (along ? z1 - z0 : x1 - x0) + 1; if (wide < 3 || long < 9) return false;
  const lanes = wide === 3 ? [1] : wide === 4 ? [1, 2] : r.pick([[1, 2], [2, 3], [2]]), n = Math.min(long - 4, r.irange(7, 15)), from = r.irange(2, long - 2 - n), at = (i: number, j: number): number => (along ? g.c(x0 + i, z0 + j) : g.c(x0 + j, z0 + i)), cells: number[] = [];
  for (const j of lanes) for (let i = from - 1; i <= from + n; i++) { const c = at(i, j); if (!own.has(c) || s.frozen[c] || D.taken[c] || s.wet[c] || s.tilt[c] || s.floorH[c] !== R.floor || D.doorway(c)) return false; for (const d of [0, 1, 2, 3]) { const m = c + DX[d] + DZ[d] * g.W; if (!own.has(m) || getEdge(s, g.X(c), g.Z(c), d) !== E_OPEN) return false; } if (i >= from && i < from + n) cells.push(c); }
  if (!D.passable(R, cells)) return false; const still = r.chance(0.12) ? r.int(2) : -1;
  lanes.forEach((j, k) => { const c = at(from + (n >> 1), j), e = (n & 1 ? 0 : -0.5) * CELL, side = lanes.length > 1 ? (k ? -0.02 : 0.02) : 0, back = lanes.length > 1 ? +(k === (along ? 0 : 1)) === 0 : r.chance(0.5); D.stand(c, 'travelator', (along ? 90 : 0) + (back ? 180 : 0), { l: Math.round(n * CELL * 100) / 100, v: still === k ? 0 : 0.65 }, along ? { dx: e, dz: side } : { dx: side, dz: e }); });
  for (const c of cells) D.taken[c] = 2; return true;
}
function airport(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  const put = (type: string, p: PropParams, rad: number, k = 1, yaw = r.int(4) * 90): number => { const c = D.spot(R, rad); if (c < 0) return c; D.stand(c, type, yaw, D.draft(p, k)); D.hold(c, rad > 1 ? 1 : 0); return c; };
  const [x0, z0, x1, z1] = g.bounds(R), along = x1 - x0 > z1 - z0 ? 1 : 0, long = along ? x1 - x0 + 1 : z1 - z0 + 1, wide = along ? z1 - z0 + 1 : x1 - x0 + 1, own = new Set(R.cells), sign = (c: number, i: number, yaw: number): void => { if (own.has(c) && !s.frozen[c] && s.ceilH[c] - s.floorH[c] > 280) D.stand(c, 'gatesign', yaw, { i, h: (s.ceilH[c] - s.floorH[c]) / 100, ...(D.airy(c, yaw) ? {} : { w: 0.96 }) }); },
    /** in a row along the wall, pushed into each other */ trolleys = (n: number): void => { const q = D.run(R, 2, true); if (q) { D.on(q, 'bagtrolley', D.draft({ n }, 0.3), 0, (n - 1) * 0.135, { out: 0.33, yaw: 90 }); D.use(q, true); } };
  if (pass) { // the way to the gate. It is always further than one thinks
    if (wide > 2 && r.chance(0.7)) panes(D, R, r.chance(0.3) ? (along ? [0, 2] : [1, 3]) : [along ? r.pick([0, 2]) : r.pick([1, 3])]); if (r.chance(0.8)) walkway(D, R, along);
    if (wide > 1) for (let i = r.irange(2, 4); i < long - 1; i += r.irange(7, 9)) sign(along ? g.c(x0 + i, z0 + (wide >> 1)) : g.c(x0 + (wide >> 1), z0 + i), r.weighted([[1, 3], [2, 3], [3, 3], [5, 0.7], [4, 0.5]] as const), along * 90);
    if (wide > 3) for (let i = 0; i < n / 34; i++) W('gateseats', { n: 4, c: 0x25282d }, 0, true, 2, 0.4); if (r.chance(0.4)) W('fids', { i: r.int(3), w: 1.4 }, 1.75, false, 2, 0.2); if (r.chance(0.4)) put('suitcase', bag(r), 1, 0.5); if (r.chance(0.25)) W('vending', { on: r.chance(0.8) ? 1 : 0 }, 0, true); if (r.chance(0.3)) trolleys(r.irange(1, 5)); return;
  }
  const k = r.weighted([['lounge', 6], ['luggage', n < 40 ? 1.6 : 0.5], ['control', n > 22 ? 1.8 : 0], ['desks', n > 30 && R.ceil > 270 ? 1.2 : 0], ['bare', 1]] as const), o = DX.map((x, d) => x + DZ[d] * g.W), ok = (c: number): boolean => own.has(c) && !s.frozen[c] && !D.taken[c] && !s.wet[c] && s.floorH[c] === R.floor && !D.doorway(c);
  if (k === 'lounge' || k === 'desks') { // all of them look out of the window
    let d = -1; for (const e of r.shuffle([0, 1, 2, 3])) if (panes(D, R, [e])) { d = e; break; } if (d < 0) d = r.int(4);
    if (k === 'desks') for (let i = 0; i < 1 + n / 40; i++) { const q = D.run(R, 2, true); if (!q) break; D.on(q, 'checkin', { i: i * 3 + r.int(3), on: r.chance(0.3) ? 1 : 0 }); D.use(q, true); }
    const side = (d + 1) & 3, c0 = d === 0 ? g.c(x0, z0) : d === 1 ? g.c(x1, z0) : d === 2 ? g.c(x1, z1) : g.c(x0, z1), deep = d & 1 ? x1 - x0 + 1 : z1 - z0 + 1, across = d & 1 ? z1 - z0 + 1 : x1 - x0 + 1, two = r.chance(0.35) ? 1 : 0, step = two ? 4 : 3, col = r.pick([0x25282d, 0x25282d, 0x2c3f52, 0x5a3038]), odd = r.chance(D.weird * 0.3) ? r.int(6) : -1; let m = 0;
    for (let i = 2; i < deep - 1; i += step) for (let j = 1; j + 2 < across; j += 4) { const l = [0, 1, 2].map((e) => c0 - o[d] * i + o[side] * (j + e)); if (!l.every(ok) || l.some((c, e) => e < 2 && getEdge(s, g.X(c), g.Z(c), side) !== E_OPEN) || !D.passable(R, l)) continue; D.stand(l[1], 'gateseats', (d * 90 + (m === odd ? 180 : 0)) % 360, D.draft({ n: 5, two, c: col, miss: r.chance(0.08) ? r.int(5) : -1 }, 0.12)); for (const c of l) D.taken[c] = 2; if (r.chance(0.14)) { const c = l[0] - o[side]; if (ok(c)) { D.stand(c, 'suitcase', d * 90, bag(r)); D.taken[c] = 2; } } m++; }
    const mid = c0 - o[d] * (deep >> 1) + o[side] * (across >> 1); sign(mid, r.weighted([[0, 4], [6, 2], [4, 1]] as const), (d & 1) * 90); if (r.chance(0.6)) W('fids', { i: r.int(3), w: 1.7 }, 1.8, false, 2, 0.2); if (r.chance(0.3)) W('vending', { on: 1 }, 0, true); if (r.chance(0.4)) put('bin', {}, 1); return;
  }
  if (k === 'luggage') { // it has all been put down very carefully, and nobody has come for it
    const face = r.int(4) * 90, every = r.pick([1, 2]); for (let j = z0 + 1; j < z1; j += every) for (let i = x0 + 1; i < x1; i++) { const c = g.c(i, j); if ((i - x0) % 3 === 0 || !ok(c) || !D.passable(R, [c]) || r.chance(0.08)) continue; for (const e of [-0.3, 0.3]) D.stand(c, 'suitcase', face, bag(r), { dx: e }); D.taken[c] = 2; } if (r.chance(0.5)) trolleys(r.irange(3, 5)); return;
  }
  if (k === 'control') { // it is said to know what one has in one's pockets
    const c = D.spot(R, 2); if (c >= 0) { const t = r.int(2), at = (type: string, a: number, b: number, yaw: number, p: PropParams = {}): void => { D.stand(c, type, (yaw + t * 90) % 360, D.draft(p, 0.4), t ? { dx: -b, dz: a } : { dx: a, dz: b }); }; at('arch', -0.75, 0, 0, { on: r.int(2) }); at('xray', 0.75, 0, 0); at('tape', -0.75 - 0.6 - 0.9, 0, 0, { l: 1.4, end: 1 }); D.hold(c, 1); for (let i = 0; i < 3; i++) if (r.chance(0.5)) put('suitcase', bag(r), 1, 0.4); } if (r.chance(0.7)) W('table', { w: 1.8, l: 0.7 }, 0, true, 2, 0.4); if (r.chance(0.5)) W('sign', { i: 'sign_' + r.pick(['staff', 'wait', 'noexit']) }, 1.6); return;
  }
  put('suitcase', bag(r), 1, 0.3); if (r.chance(0.5)) panes(D, R, [r.int(4)], 2);
}

/** where the tracks come to a wall somebody has made a hole in it for the trains. Or it looks like that from here */
function mouths(D: Deco, R: Room, h: Hall): void {
  const g = D.g, s = g.s, inv = isoInv(h.L), own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), far = h.kind === 'tunnel', low = far ? R.floor : R.floor - PIT, right = o[(1 + h.L.k) & 3];
  for (const c of R.cells) { if ((((isoCX(inv, g.X(c), g.Z(c)) % 12) + 12) % 12) !== 3) continue; for (const e of [0, 2]) { const d = (e + h.L.k) & 3, l = [0, 1, 2, 3, 4, 5].map((i) => c + right * i); if (!l.every((q) => own.has(q) && !s.frozen[q] && s.floorH[q] === low && !s.tilt[q] && D.isWall(q, d) && !D.wall[q * 4 + d])) continue; const q = D.at(l, d); D.on(q, 'tunnelmouth', far ? { bare: 1, w: 7.04, h: R.ceil / 100 } : D.r.chance(0.2) ? { lights: 1, x: D.r.pick([-1.8, 1.8]) } : {}); D.use(q); } }
}
/** under the ground. What is there has been put there for people who are on their way, and they have been on their way for long */
/** the same picture as often as there is room for it, along the longest wall there is. Returns what is left between them */
function row(D: Deco, R: Room, type: string, p: PropParams | ((i: number) => PropParams), y: number, m: number, every: number, most: number): Run[] {
  const r = D.r, g = D.g, s = g.s, own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), free = (c: number, d: number): boolean => own.has(c) && !s.frozen[c] && D.isWall(c, d) && !D.wall[c * 4 + d] && s.floorH[c] === R.floor && !s.tilt[c]; let best: number[] = [], bd = 0; for (const c of R.cells) for (let d = 0; d < 4; d++) { const t = o[(d + 1) & 3]; if (!free(c, d) || free(c - t, d)) continue; const l: number[] = []; for (let q = c; free(q, d) && (!l.length || getEdge(s, g.X(q), g.Z(q), (d + 3) & 3) === E_OPEN); q += t) l.push(q); if (l.length + r.next() > best.length) { best = l; bd = d; } }
  const k = Math.min(most, Math.floor((best.length + every - m) / every)), from = Math.max(0, (best.length - ((k - 1) * every + m)) >> 1), gaps: Run[] = []; for (let i = 0; i < k; i++) { const q = D.at(best.slice(from + i * every, from + i * every + m), bd); D.on(q, type, typeof p === 'function' ? p(i) : p, y); D.use(q); if (i + 1 < k && every > m) gaps.push(D.at(best.slice(from + i * every + m, from + (i + 1) * every), bd)); } return gaps;
}
/** the ways to the film, and what they do with the space that is left over */
function cinema(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length, H = R.ceil / 100, own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  const put = (type: string, p: PropParams, rad: number, k = 1, yaw = r.int(4) * 90): number => { const c = D.spot(R, rad); if (c < 0) return c; D.stand(c, type, yaw, D.draft(p, k)); D.hold(c, rad > 1 ? 1 : 0); return c; };
  // whichever door it is, it is number four
  if (H > 2.5) for (const c of R.cells) { if (s.frozen[c] || s.tilt[c]) continue; for (let d = 0; d < 4; d++) { const e = getEdge(s, g.X(c), g.Z(c), d), n2 = c + o[d]; if ((e !== E_DOOR && e !== E_WIDE) || !s.open[n2] || s.room[n2] === R.id) continue; for (const t of [1, 3]) { const m = c + o[(d + t) & 3]; if (!own.has(m) || s.frozen[m] || !D.isWall(m, d) || D.wall[m * 4 + d] || getEdge(s, g.X(c), g.Z(c), (d + t) & 3) !== E_OPEN || !r.chance(0.55)) continue; D.on(D.at([m], d), 'hallsign', { on: r.chance(0.9) ? 1 : 0 }, 2.02); D.wall[m * 4 + d] = 1; break; } } }
  const film = r.int(BILLS), any = r.chance(0.35), bill = (): PropParams => ({ i: any ? r.int(BILLS) : r.chance(0.06) ? -1 : film, ...(r.chance(0.05) ? { on: 0 } : {}) }), lamps = (l: Run[]): void => { for (const q of l) { D.on(q, 'sconce', { on: r.chance(0.94) ? 1 : 0 }, Math.min(2.05, H - 0.5)); D.use(q); } };
  if (pass) { // one can hear it through the wall
    if (r.chance(0.85)) lamps(row(D, R, 'billcase', bill, 1.52, 1, r.pick([2, 2, 3]), 9)); if (r.chance(0.5)) lamps(row(D, R, 'billcase', bill, 1.52, 1, 2, 9)); if (r.chance(0.16)) put(r.pick(['standee', 'stanchion', 'chair', 'bin']), { i: r.int(2), n: 2 }, 1, 0.4); return;
  }
  const k = r.weighted([['wait', 5], ['candy', n > 20 ? 3 : 0.5], ['booth', n < 60 ? 2.4 : 0.8], ['small', n > 24 && n < 90 ? 3 : 0], ['store', 1.8], ['cast', 1.1], ['play', 1.4], ['bare', 0.7]] as const);
  if (k === 'small') { // there is room for ten people, and it is the same film
    const m = r.pick([3, 4]), q = D.run(R, m, true); if (q) {
      const w = Math.min(m * 1.2 - 0.3, (H - 1.3) * 2.2), t = (q.d + 1) & 3, back = q.cells.map((c) => c - o[q.d]), c0 = r.pick([0x8a1d24, 0x2b3a63, 0x7a4a1c]), lines: number[][] = [], mid = (l: number[]): [number, number] => [((g.X(l[0]) + g.X(l[l.length - 1])) / 2 + 0.5) * CELL, ((g.Z(l[0]) + g.Z(l[l.length - 1])) / 2 + 0.5) * CELL]; let beam: PropParams = {};
      for (let i = 2; i < 7; i++) { const l = back.map((c) => c - o[q.d] * i); if (!l.every((c) => own.has(c) && !s.frozen[c] && !D.taken[c] && !D.doorway(c) && s.floorH[c] === R.floor) || l.some((c, j) => j && getEdge(s, g.X(l[j - 1]), g.Z(l[j - 1]), t) !== E_OPEN) || !D.passable(R, [...lines.flat(), ...l])) break; lines.push(l); }
      const core = (l: number[]): number[] => l.filter((_, i) => Math.abs(i - (l.length - 1) / 2) < 0.9), next = back.map((c) => c - o[q.d] * (2 + lines.length)), l = lines.length && core(next).every((c) => own.has(c) && !s.frozen[c] && !D.taken[c] && !D.doorway(c) && s.floorH[c] === R.floor && sideKind(s, g.X(c), g.Z(c), q.d) === E_OPEN) && D.passable(R, [...lines.flat(), ...core(next)]) ? next : lines.length > 1 ? lines.pop()! : null;
      if (l) { // it stands behind the last row, and whoever gets up is in the picture
        const [x, z] = mid(l), X = x + DX[q.d] * 0.2, Z = z + DZ[q.d] * 0.2; addProp(s, 'projector', X, D.fy(l[0]), Z, q.d * 90, { i: 26 }, { seed: 1 }); beam = { bd: Math.round((Math.abs((X - q.x) * DX[q.d] + (Z - q.z) * DZ[q.d]) - 0.595) * 100) / 100, bh: 1.2 }; for (const c of core(l)) D.taken[c] = 2;
      }
      D.on(q, 'filmscreen', { w: Math.round(w * 10) / 10, y: 0.95, i: 2.6, ...beam }); D.use(q);
      for (const l of lines) { const [x, z] = mid(l); addProp(s, 'cineseats', x, D.fy(l[0]), z, q.d * 90, { n: m * 2, c: c0, ...(r.chance(0.2) ? { down: r.int(m * 2) } : {}) }, { seed: r.int(1 << 20) }); for (const c of l) D.taken[c] = 2; }
      return;
    }
  }
  if (k === 'candy') { const l = r.pick([2.4, 3.6]), q = D.run(R, Math.round(l / 1.2), true); if (q) { D.on(q, 'candybar', { l: l - 0.1, pop: r.pick([1, 1, 2]) }, 0, 0, { out: 1.45 }); D.on(q, 'cmenu', { w: Math.min(1.9, l - 0.4) }, Math.min(2.25, H - 0.5)); D.use(q, true); for (const c of q.cells) D.taken[c - o[q.d]] = 2; } if (r.chance(0.6)) W('vending', { on: 1 }, 0, true); if (r.chance(0.5)) put('stanchion', { n: 4, w: 1.7 }, 1, 0.3); if (r.chance(0.4)) W('marquee', { w: 1.9, i: r.int(2) }, Math.min(2.3, H - 0.4), false, 2, 0.15); return; }
  if (k === 'booth') { // it is showing something. The wall it is showing it to is an arm's length away
    const q = D.run(R, 2, true); if (q) { D.on(q, 'projector', {}, 0, 0, { out: 0.95, yaw: 180 }); if (r.chance(0.7)) D.on(q, 'porthole', { on: 0 }, 1.2); D.use(q, true); for (const c of q.cells) D.taken[c - o[q.d]] = 2; } for (let i = 0; i < 1 + n / 14; i++) W('shelf', { fill: r.pick([0, 1, 4]) }, 0, true, 1, 0.4); for (let i = 0; i < 2 + n / 10; i++) put('reelcan', { n: r.irange(1, 9) }, 0, 0.3); if (r.chance(0.6)) W('table', { w: 1.3, l: 0.6 }, 0, true, 2, 0.3); if (r.chance(0.5)) put('chair', {}, 1); return;
  }
  if (k === 'store') { const face = r.int(4) * 90; for (let i = 0; i < 2 + n / 9; i++) put('cineseats', { n: 2, c: r.pick([0x8a1d24, 0x8a1d24, 0x2b3a63]) }, 1, 0.6, r.chance(0.75) ? face : r.int(4) * 90); for (let i = 0; i < 1 + n / 24; i++) put(r.pick(['boxes', 'standee', 'reelcan', 'stanchion']), { n: r.irange(2, 4), i: r.int(2) }, 1, 0.3); return; }
  if (k === 'cast') { // all of them have been told to look at the wall
    const q = D.run(R, 1), d = q ? q.d : r.int(4); for (let i = 0; i < 3 + n / 5; i++) { const c = D.spot(R, 0); if (c < 0) break; D.stand(c, 'standee', (d * 90) % 360, { i: r.chance(0.72) ? 0 : 1 }); D.hold(c, 0, 1); } return;
  }
  if (k === 'play') { for (let i = 0; i < 2 + n / 12; i++) { const q = D.run(R, 1, true); if (!q) break; D.on(q, 'arcade', { i: r.int(ARCS), on: r.chance(0.9) ? 1 : 0, c: r.pick([0x20222c, 0x3a1518, 0x16283f]) }); D.use(q, true); } if (r.chance(0.4)) put('chair', { c: 0x2b2b30 }, 1); return; }
  if (k === 'bare') { if (r.chance(0.7)) put('standee', { i: r.int(2) }, 1, 0.3); return; }
  // where one sits until it begins
  for (let i = 0; i < 1 + n / 22; i++) W('sofa', { n: r.pick([2, 3]), c: r.pick([0x7a1f24, 0x7a1f24, 0x2f3a63]) }, 0, true, 2, 0.3); lamps(row(D, R, 'billcase', bill, 1.52, 1, 2, 5)); if (r.chance(0.5)) put('standee', { i: r.int(2) }, 1, 0.3); if (r.chance(0.35)) W('marquee', { w: 1.9, i: r.int(2) }, Math.min(2.35, H - 0.4), false, 2, 0.15); if (r.chance(0.4)) put('planter', { m: M.pMetal, ring: 0, r: 0.4, h: 0.5, n: 14 }, 1, 0.4); if (r.chance(0.35)) put('boxoffice', {}, n > 45 ? 2 : 1, 0.15);
}
function metro(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  const put = (type: string, p: PropParams, rad: number, k = 1, yaw = r.int(4) * 90): number => { const c = D.spot(R, rad); if (c < 0) return c; D.stand(c, type, yaw, D.draft(p, k)); D.hold(c, rad > 1 ? 1 : 0); return c; };
  const [x0, z0, x1, z1] = g.bounds(R), along = x1 - x0 > z1 - z0 ? 1 : 0, own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), tall = (c: number): boolean => own.has(c) && !s.frozen[c] && s.ceilH[c] - s.floorH[c] > 262;
  const sign = (i: number): void => { const l = R.cells.filter((c) => tall(c) && [1, 3].every((t) => tall(c + o[(along + t) & 3]) || !own.has(c + o[(along + t) & 3]))); if (!l.length) return; const c = r.pick(l), h = (s.ceilH[c] - s.floorH[c]) / 100; if (s.props.some((q) => Math.hypot(q.x - (g.X(c) + 0.5) * CELL, q.z - (g.Z(c) + 0.5) * CELL) < 1.4 && q.y > D.fy(c) + 1.9)) return; D.stand(c, 'gatesign', along * 90, { n: 'way', i, h, y: Math.min(2.6, h - 0.24), ...(D.airy(c, along * 90) ? {} : { w: 0.96 }) }); };
  if (pass) { // it is always further than one thinks, and somebody has paid for that
    const k = r.weighted([['ads', 6], ['map', 2], ['bare', 2]] as const); if (k === 'ads') row(D, R, 'adframe', { i: r.chance(0.08) ? -1 : r.int(6), w: 2.2 }, 1.62, 2, r.pick([2, 3]), 9); if (k === 'map') W('linemap', { w: 3.3 }, 1.6, false, 3, 0.2); if (r.chance(0.7)) sign(r.weighted([[0, 2], [1, 2], [2, 2], [5, 2], [4, 1], [3, 1], [6, 0.6]] as const)); if (r.chance(0.12)) put(r.pick(['suitcase', 'chair', 'wetfloor', 'bin']), {}, 1); return;
  }
  const k = r.weighted([['wait', 5], ['tickets', 3], ['photo', 1.6], ['lost', n < 50 ? 1.4 : 0.4], ['music', 1.2], ['works', 1.2], ['bare', 1]] as const), seat = r.pick([0xd8742a, 0xd9ab2c, 0x2f6f9c, 0xc23a2c]);
  if (k === 'wait') { for (let i = 0; i < 1 + n / 26; i++) W('shells', { n: 3, c: seat, m: R.wm }, 0, true, 2, 0.15); if (r.chance(0.6)) row(D, R, 'adframe', { i: r.int(6), w: 2.2 }, 1.7, 2, 3, 4); if (r.chance(0.5)) W('vending', { on: r.chance(0.8) ? 1 : 0 }, 0, true); if (r.chance(0.5)) W('nameplate', { w: 1.7, i: r.weighted([[0, 4], [1, 1], [2, 1]] as const) }, 1.85, false, 2, 0.1); if (r.chance(0.4)) put('bin', {}, 1); }
  if (k === 'tickets') { const c = r.pick([0x2f5d4c, 0x7d2a22, 0x2a4a72]); for (let i = 0; i < 2 + n / 24; i++) W('farebox', { c, on: r.chance(0.8) ? 1 : 0 }, 0, true, 1, 0.3); W('linemap', { w: 3.3 }, 1.6, false, 3, 0.2); if (r.chance(0.5)) W('photobooth', { on: r.chance(0.7) ? 1 : 0 }, 0, true, 2, 0.3); sign(r.pick([0, 1, 2])); }
  if (k === 'photo') { for (let i = 0; i < (r.chance(D.weird * 0.5) ? 5 : 1 + r.int(2)); i++) W('photobooth', { on: 1, c: r.pick([0xb63a2c, 0x2f5d7a, 0xc9962c]) }, 0, true, 2, 0.2); W('shells', { n: 3, c: seat, m: R.wm }, 0, true, 2, 0.1); }
  if (k === 'lost') { for (let i = 0; i < 2 + n / 16; i++) W('shelf', { fill: r.pick([1, 2, 3, 4]) }, 0, true, 1, 0.5); for (let i = 0; i < 2 + n / 10; i++) put('suitcase', bag(r), 0, 0.4); if (r.chance(0.6)) W('counter', {}, 0, true, 2, 0.2); }
  if (k === 'music') { // somebody was playing here. There is nothing in the case, and it is the same key all the time
    const c = D.spot(R, 1); if (c >= 0) { const d = r.int(4); D.stand(c, 'chair', d * 90, {}); D.stand(c, 'suitcase', d * 90 + 90, { ...bag(r), up: 0 }, { dx: DX[d] * 0.85, dz: DZ[d] * 0.85 }); D.hold(c); } row(D, R, 'adframe', { i: r.int(6), w: 2.2 }, 1.7, 2, 3, 5); }
  if (k === 'works') { for (let i = 0; i < 2 + n / 20; i++) W(r.pick(['panel', 'panel', 'shelf', 'filecab', 'stepladder']), {}, 0, true); for (let i = 0; i < 1 + n / 30; i++) put(r.pick(['cone', 'barrel', 'pallet', 'boxes', 'cone']), {}, 1); }
  if (k === 'bare') { sign(6); if (r.chance(0.5)) put('chair', {}, 1); }
}

/** a large bath: next to nothing in it, all of it in rows, and one thing that nobody can have put there on purpose */
function bath(D: Deco, R: Room, h: Hall): void {
  const r = D.r, g = D.g, s = g.s, inv = isoInv(h.L), own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), md = (a: number, n: number): number => ((a % n) + n) % n, U = (c: number): number => isoCX(inv, g.X(c), g.Z(c)), V = (c: number): number => isoCZ(inv, g.X(c), g.Z(c));
  const free = (c: number): boolean => own.has(c) && !s.frozen[c] && !D.taken[c], open = (c: number, d: number): boolean => own.has(c + o[d]) && getEdge(s, g.X(c), g.Z(c), d) === E_OPEN, X = (c: number): number => (g.X(c) + 0.5) * CELL, Z = (c: number): number => (g.Z(c) + 0.5) * CELL;
  const dry = R.cells.filter((c) => free(c) && !s.wet[c]), wet = R.cells.filter((c) => free(c) && s.wet[c]), deepest = Math.min(...R.cells.map((c) => s.floorH[c])), key = Math.abs(Math.round(h.w * 100) + h.deep + h.rim * 7 + h.px + h.pz); // the same for every part of the same hall
  // ladders, where the pattern wants them. Steps go in on one side, so they are on the opposite one
  for (const c of dry) for (let d = 0; d < 4; d++) { const n = c + o[d]; if (!open(c, d) || !s.wet[n] || s.floorH[n] > R.floor - 50 || D.taken[c]) continue; const u = U(c), v = V(c), du = U(n) - u; if (md(du ? v : u, 6) !== (key % 2 ? 2 : 4)) continue; if (h.water !== 'tanks' && md(Math.floor((du ? v : u) / 6), 2)) continue; D.stand(c, 'ladder', d * 90, {}, { dx: DX[d] * CELL * 0.5, dz: DZ[d] * CELL * 0.5 }); D.taken[c] = 1; }
  // ropes that keep the lanes apart. They do not ask what is in the way
  if (h.water === 'sea' && key % 3 === 0) for (const c of wet) if (md(U(c), 3) === 1 && md(V(c), 3) === 0 && [c - (U(c + 1) - U(c) ? 1 : g.W), c + (U(c + 1) - U(c) ? 1 : g.W)].every((q) => free(q) && s.wet[q])) { const e = U(c + 1) - U(c) ? 0 : 90, a = (V(c + 1) - V(c) || V(c + g.W) - V(c)) as number; addProp(s, 'lanerope', X(c) - (e ? (a * CELL) / 2 : 0), WATER / 100 + 0.01, Z(c) - (e ? 0 : (a * CELL) / 2), e, { l: 3.6, c: 0x3f8f97 }); }
  // a row along one wall, all of them alike. Now and then they look at the wall
  if (r.chance(0.62)) { const kind = r.weighted([['sunbed', 5], ['chair', 2], ['bench', 1.4], ['parasol', 1.2]] as const), gap = kind === 'parasol' ? 3 : kind === 'bench' ? 2 : 1, wrong = r.chance(0.2 + D.weird * 0.25), up = r.pick([0, 30, 30, 48]), most = r.irange(5, 14);
    const rows = [0, 1, 2, 3].map((d) => dry.filter((c) => D.isWall(c, d) && !D.doorway(c) && !D.taken[c] && !D.wall[c * 4 + d] && (h.rim > 1 || !open(c, (d + 2) & 3) || !s.wet[c - o[d]]))).map((l, d) => ({ l, d })).filter((q) => q.l.length > 4);
    if (rows.length) { const { l, d } = r.pick(rows); let n = 0; for (const c of l) { if (n >= most || md(d & 1 ? V(c) + U(c) : U(c) + V(c), gap)) continue; const m = c - o[d]; if (kind === 'sunbed' && (!open(c, (d + 2) & 3) || s.wet[m] || D.taken[m] || s.frozen[m] || s.floorH[m] !== s.floorH[c])) continue; /* it is longer than one cell */ if (!D.passable(R, [c])) continue; const deep = kind === 'sunbed' ? 0.5 - (wrong ? 0.64 : 0.64 + 0.72 * Math.cos((up * Math.PI) / 180)) : 0.1; if (kind === 'sunbed') D.taken[m] = 1; D.stand(c, kind, (d * 90 + (kind === 'sunbed' ? 0 : 180) + (wrong ? 180 : 0)) % 360, kind === 'sunbed' ? { up } : kind === 'chair' ? { c: 0xe9ebe6 } : kind === 'bench' ? { l: 1.9, side: 0, c: 0xc9d8d5 } : { c2: [0x3f8f97, 0xc8a53a, 0xb5533c][key % 3] }, { dx: DX[d] * deep, dz: DZ[d] * deep }); D.taken[c] = 2; n++; } } }
  if (h.water === 'lanes' || (h.water === 'sea' && key % 3 === 0)) for (const c of dry) for (let d = 0; d < 4; d++) { const n = c + o[d]; if (!open(c, d) || !s.wet[n] || U(n) === U(c) || D.taken[c] || md(V(c), 3) !== 1 || U(n) < U(c) || !open(c, (d + 2) & 3) || s.wet[c - o[d]]) continue; D.stand(c, 'startblock', d * 90, {}, { dx: DX[d] * 0.26, dz: DZ[d] * 0.26 }); D.taken[c] = 2; }
  // on the walls, high up, where they can be seen from everywhere
  const high = (type: string, p: PropParams, y: number): void => { const l = R.cells.flatMap((c) => (s.frozen[c] ? [] : [0, 1, 2, 3].filter((d) => D.isWall(c, d) && !D.wall[c * 4 + d]).map((d): [number, number] => [c, d]))); if (!l.length) return; const [c, d] = r.pick(l), q = D.at([c], d); D.on(q, type, p, R.floor / 100 + y - D.fy(c)); D.wall[c * 4 + d] = 1; };
  if (r.chance(0.7)) high('clock', { i: r.int(CLOCKS), a: r.int(360), a2: r.int(360), d: r.pick([0.6, 0.9, 1.2]), hands: r.chance(D.weird * 0.4) ? r.pick([0, 1, 3]) : 2 }, Math.min(R.ceil / 100 - 1, 3.1)); if (r.chance(0.5)) high('sign', { i: 'sign_' + r.pick(['nodive', 'deep', 'wait']), w: 0.6, h: 0.4 }, 1.7); if (r.chance(0.6)) high('lifering', {}, 1.45);
  // and this, on the bottom, with a way around it: never on the steps, they may be the only ones
  const around = (c: number): boolean => { const x = g.X(c), z = g.Z(c); if (x < 1 || z < 1 || x > g.W - 2 || z > g.H - 2) return false; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const n = c + i + j * g.W; if (!free(n) || !s.wet[n] || s.floorH[n] !== s.floorH[c] || (i < 1 && !open(n, 1)) || (j < 1 && !open(n, 2))) return false; } return true; };
  if (!wet.length || !r.chance(0.35 + D.weird * 0.4)) return; const mid = wet.filter(around), c = mid.length ? r.pick(mid) : -1; if (c < 0) return; const f = s.floorH[c], shallow = f > -50, yaw = r.int(4) * 90;
  const k = r.weighted([['chair', 3], ['guardchair', 2], ['floorlamp', 2.4], ['door', shallow ? 2 : 0.8], ['bed', shallow ? 1.4 : 0], ['crt', shallow ? 1.4 : 0], ['wardrobe', 0.8], ['lamppost', deepest < -50 ? 1.6 : 1], ['parasol', 1.6], ['stopsign', 0.6], ['plant', 1]] as const);
  D.stand(c, k, yaw, k === 'floorlamp' ? { h: Math.max(1.6, 0.9 - f / 100) } : k === 'chair' ? { c: 0xb0573a } : k === 'plant' ? { h: 1.6 - f / 100 } : {}); if (k === 'door') D.stand(c, k, yaw + 180, {}); D.taken[c] = 2;
}
function hotel(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  if (pass) { const n = R.cells.length / 5, c = r.pick([0x8b6f52, 0x7a5638, 0x9a8468]); for (let i = 0; i < n; i++) { const q = D.run(R, 1, false, undefined, true); if (!q) break; const odd = r.chance(D.weird * 0.22); D.on(q, 'door', { c, n: r.int(12), peep: 1, hy: odd ? r.pick([0, 0.25, 1.65]) : 1, hx: odd ? 0 : 0.82, two: odd && r.chance(0.4) ? 1 : 0, h: odd && r.chance(0.3) ? 1.3 : 2.02, ajar: r.chance(0.07) ? r.irange(4, 14) : 0 }); D.use(q); } for (let i = 0; i < n * 0.4; i++) W('picture', { i: r.int(PICTURES), s: 0.55, c: 0xa88a4c }, 1.5, false, 1, 0.3); return; }
  if (r.chance(0.5)) W('picture', { i: r.int(PICTURES), s: r.pick([0.6, 0.9]), c: 0xa88a4c }, 1.55); if (r.chance(0.35)) W('window', { w: 1.0, h: 1.2, st: r.pick([1, 1, 2, 0]), m: M.damaskCream }, 0.85);
  const k = r.weighted([['bed', 3], ['lounge', 3], ['lift', 1.2], ['wardrobe', 1.6], ['vend', 0.8]] as const);
  if (k === 'bed') { const q = D.long(R, 2); if (q) { D.on(q, 'bed', D.draft({ w: 1.3, l: r.chance(D.weird * 0.3) ? 3.4 : 2.0, pil: r.chance(D.weird * 0.3) ? 3 : 1 }, 0.7)); D.use(q, true); for (const t of [-0.885, 0.885]) { D.on(q, 'dresser', { w: 0.42, h: 0.55, n: 2, k: 1 }, 0, t); D.on(q, 'lamp', { on: r.chance(0.8) ? 1 : 0 }, 0.565, t, { out: 0.22 }); } } } else if (k === 'lounge') { const q = D.run(R, 2, true); if (q) { D.on(q, 'sofa', D.draft({ n: r.irange(1, 2), c: r.pick([0x6d3a34, 0x3f5648, 0x8a7a5a]) })); D.use(q, true); } W('plant', { h: 1.3, k: 1 }, 0, true); const c = D.spot(R, 1); if (c >= 0 && r.chance(0.6)) { D.stand(c, 'floorlamp', 0, D.draft({})); D.hold(c); } }
  else if (k === 'lift') { const q = D.run(R, 2); if (q) { D.on(q, 'elevator', { gap: r.chance(0.3) ? r.irange(2, 9) : 0, bt: r.chance(0.6) ? 2 : r.irange(3, 9) }); D.use(q); } } else if (k === 'wardrobe') W('wardrobe', { ajar: r.chance(0.3) ? r.irange(3, 14) : 0 }, 0, true); else W('vending', { on: r.chance(0.85) ? 1 : 0 }, 0, true);
}
function utility(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  pipes(D, R, 1 + R.cells.length / 40, pass ? 3 : 0, [0.03, 0.05, 0.09], [0x9a9a94, 0x8a5a44, 0x55707a, 0xb5a04a], 0.5, 0.14);
  if (r.chance(0.4)) W('panel', { up: 1.6 }, 1.4); if (pass) return; if (R.style === 'columns' && r.chance(0.3)) { const c = D.spot(R, 1); if (c >= 0 && R.cells.length > 60) { D.stand(c, 'car', r.pick([0, 90, 180, 270]), { on: r.chance(0.5) ? 1 : 0, n: r.chance(0.6) ? 4 : 6, c: r.pick([0x7d8c8f, 0x8a3b32, 0xb7ab8c, 0x4b5a48]) }); D.hold(c, 1); } }
  for (let i = 0; i < 1 + R.cells.length / 60; i++) { const k = r.pick(['barrel', 'pallet', 'boxes', 'cone', 'cart', 'bulb']); const c = D.spot(R, 1); if (c < 0) break; if (k === 'bulb') addProp(s, 'bulb', (g.X(c) + 0.5) * CELL, D.cy(c), (g.Z(c) + 0.5) * CELL, 0, { l: r.pick([0.5, 0.8, 1.9]) }); else { D.stand(c, k, r.int(360), D.draft({ n: r.irange(2, 6) })); D.hold(c); } }
}
function clinic(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  if (r.chance(0.4)) W('clock', { i: r.int(CLOCKS), a: r.int(360), a2: r.int(360), hands: r.chance(0.8) ? 2 : r.pick([0, 1, 5]) }, 2.0, false, 1, 0.3);
  if (pass) { for (let i = 0; i < R.cells.length / 9; i++) W('door', { k: 1, c: r.pick([0xc9c0a8, 0x9fb0a4]), fc: 0x6a7470, n: r.int(12), w: r.chance(0.8) ? 0.84 : 1.0 }, 0, false, 1, 0.4); if (r.chance(0.4)) W('wallphone', { n: r.chance(0.7) ? 12 : 1 }, 1.4); if (r.chance(0.35)) { const c = D.spot(R, 0, (q) => !D.doorway(q)); if (c >= 0 && Math.min(...[0, 1].map((d) => (isOpen(D.g.s, D.g.X(c) + DX[d], D.g.Z(c) + DZ[d]) ? 1 : 0))) > 0) { D.stand(c, 'wetfloor', r.int(4) * 90, D.draft({})); } } return; }
  const k = r.weighted([['wait', 3], ['ward', 3], ['exam', 2], ['bath', 1]] as const);
  if (k === 'wait') { const c = r.pick([0x3f6f87, 0xb0573a, 0x5f7a55]); for (let i = 0; i < 1 + R.cells.length / 30; i++) { const q = D.run(R, 2, true); if (!q) break; D.on(q, 'wchairs', D.draft({ n: 4, c, miss: r.chance(0.2) ? r.int(4) : -1 }, 0.8), 0, 0, { out: 0.34, yaw: r.chance(D.weird * 0.35) ? 180 : 0 }); D.use(q, true); } W('sign', { i: 'sign_wait' }, 1.6); if (r.chance(0.5)) W('plant', { h: 1.2 }, 0, true); }
  else if (k === 'ward') { for (let i = 0; i < 1 + R.cells.length / 34; i++) { const c = D.spot(R, 1); if (c < 0) break; const a = r.int(4) * 90; D.stand(c, 'gurney', a, D.draft({ sheet: r.chance(0.3) ? 1 : 0 }, 0.8)); D.hold(c, 0); if (r.chance(0.5)) D.stand(c, 'ivstand', 0, D.draft({}), { dx: 0.5 * Math.cos((a * Math.PI) / 180), dz: 0.5 * Math.sin((a * Math.PI) / 180) }); } if (r.chance(0.4)) { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'wheelchair', r.int(360), D.draft({})); D.hold(c); } } }
  else if (k === 'exam') { W('desk', {}, 0, true, 2); W('paper', { i: 'eyechart', w: 0.4, h: 0.62 }, 1.55); W('basin', { tap: r.chance(0.7) ? 1 : 3 }, 0, true); } else { W('basin', {}, 0, true); W('toilet', { lid: r.int(2) }, 0, true); if (r.chance(0.5)) W('tub', { in: r.chance(0.35) ? M.carpetBlue : 0, lv: 0.36 }, 0, true, 2); }
}
function home(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep, undefined, y < 0.5 && LOW.has(type)); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  if (r.chance(0.6)) W('picture', { i: r.int(PICTURES), s: r.pick([0.35, 0.5, 0.7]), tilt: r.chance(0.2) ? r.irange(-7, 7) : 0 }, 1.5, false, 1, 0.3);
  if (pass) { if (r.chance(0.6)) W('door', { c: 0xd9d2bd, hy: r.chance(0.85) ? 1 : 0 }); return; }
  if (r.chance(0.55)) { const wp = { w: 0.95, h: 1.05, st: r.weighted([[0, 2], [1, 3], [2, 2]] as const), m: M.homeWallP }, wide = W('window', wp, 0.95, false, 3, 0.2), q = wide ?? W('window', wp, 0.95, false, 1, 0.2); if (wide && q && r.chance(0.8)) for (const t of [-0.56, 0.56]) D.on(q, 'curtain', { w: 0.34, h: 2.05, c: r.pick([0x8c4a3c, 0x6f7a5a, 0xc0b089]), rod: 0 }, 0.05, t); } if (r.chance(0.3)) W('radiator', { w: 0.9 }, 0, false);
  const k = r.weighted([['living', 3.4], ['kitchen', 2.6], ['bedroom', 3], ['bath', 1.6], ['study', 1.2], ['dining', 1.6]] as const);
  if (k === 'living') { const q = D.run(R, 2, true); if (q) { D.on(q, 'sofa', D.draft({ n: r.irange(2, 3), c: r.pick([0x7c7550, 0x6d5646, 0x7a4b3f]) }, 0.8)); D.use(q, true); const c = q.cells[0], o = c - DX[q.d] * 2 - DZ[q.d] * 2 * g.W; if (o > 0 && g.s.open[o] && g.s.room[o] === R.id && !D.taken[o]) { D.on(q, 'rug', { w: 1.9, l: 1.3 }, 0, 0, { out: 1.7 }); D.on(q, 'crt', { k: r.chance(0.7) ? 0 : 2 }, 0, 0, { out: 2.6, yaw: r.chance(D.weird * 0.4) ? 0 : 180 }); } } if (r.chance(0.6)) W('shelf', { fill: r.pick([1, 1, 2]) }, 0, true); if (r.chance(0.6)) { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'floorlamp', 0, D.draft({})); D.hold(c); } } }
  else if (k === 'kitchen') { W('fridge', { k: r.chance(D.weird * 0.35) ? 1 : 0 }, 0, true, 1, 0.5); W('stove', { n: r.chance(0.75) ? 4 : r.pick([1, 2, 6]) }, 0, true, 1, 0.5); W('counter', { w: 1.2, sink: r.chance(0.8) ? 1 : 4, up: 1 }, 0, true, 1, 0.4); if (r.chance(0.6)) set(D, R, r.irange(1, 4), { w: 1.1, l: 0.75 }, { wood: 1, c: 0xb89468 }); }
  else if (k === 'bedroom') { const q = D.long(R, 1); if (q) { D.on(q, 'bed', D.draft({ pil: r.chance(D.weird * 0.3) ? 3 : 1, c: r.pick([0x7d3b34, 0x4a5f73, 0x8a7a5a]) }, 0.8)); D.use(q, true); } W('dresser', { k: r.pick([1, 2]) }, 0, true); if (r.chance(0.5)) W('wardrobe', { ajar: r.chance(0.35) ? r.irange(3, 12) : 0 }, 0, true); }
  else if (k === 'bath') { W('toilet', { lid: r.int(2) }, 0, true); W('basin', { tap: r.chance(0.75) ? 1 : r.irange(2, 4) }, 0, true); W('tub', {}, 0, true, 2); } else if (k === 'study') { W('desk', { c: 0xd8b890 }, 0, true, 2); W('shelf', { fill: r.pick([1, 2]) }, 0, true); W('clock', { i: r.int(CLOCKS), a: r.int(360), a2: r.int(360) }, 1.9); } else set(D, R, r.irange(3, 5), { w: 1.3, l: 0.8, cloth: r.chance(0.4) ? 0xe4dcc6 : 0 }, { wood: 1, c: 0xa9825a });
}

const SIDES = [M.sideMint, M.sideCream, M.sidePink, M.sideBlue], DOORS = [0x7a3b34, 0x35556b, 0x3f5f4a, 0xc9a24a, 0xe8e6dc];
/** a piece of a house, as if one of these walls belonged to one */
function front(D: Deco, R: Room, n: number): boolean {
  const r = D.r, g = D.g, s = g.s, H = R.ceil / 100, dark: PropParams = isDay(R.cm) ? {} : { dark: 1 }, m = r.pick(SIDES), q = D.run(R, n, false, (c, d) => [1, 2, 3].every((i) => !D.isWall(c, (d + i) & 3)) && !D.doorway(c)); if (!q) return false;
  for (const c of q.cells) s.wMat[c] = m; const at = (i: number): number => (i - (n - 1) / 2) * CELL, door = r.int(n), weird = r.chance(D.weird * 0.6), lit = r.chance(isDay(R.cm) ? 0.12 : 0.7) ? r.int(n) : -1;
  for (let i = 0; i < n; i++) { if (i === door && !(weird && r.chance(0.4))) { D.on(q, 'housedoor', { c: r.pick(DOORS), ...dark }, 0, at(i)); continue; } if (n > 3 && (i + door) % 2 === 0 && !weird) continue; D.on(q, 'housewin', { w: 0.86, h: 1.2, on: i === lit ? 1 : 0 }, 0.98, at(i)); }
  if (H > 4) for (let i = 0; i < n; i++) if (n < 4 || i % 2 === door % 2) D.on(q, 'housewin', { w: 0.86, h: Math.min(1.05, H - 3.05), on: 0 }, 2.86, at(i));
  D.use(q); return true;
}
/** a garden, or a square. One thing each, and nobody it belongs to */
function yard(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, n = R.cells.length, H = R.ceil / 100, turf = R.fm === M.lawn, day = isDay(R.cm), lamp = { arm: 0.7, on: day ? 0 : 1, i: 150 }; let left = pass ? 0 : n > 110 ? 1 : n > 40 ? r.irange(1, 2) : 1;
  const W = (t: string, p: PropParams, m = 1, y = 0): boolean => { const q = D.run(R, m, true); if (q) { D.on(q, t, D.draft(p, 0.5), y); D.use(q, true); } return !!q; };
  const S = (t: string, rad: number, p: PropParams = {}, yaw = r.int(4) * 90): boolean => { const c = D.spot(R, rad); if (c < 0) return false; D.stand(c, t, yaw, D.draft(p, 0.5)); D.hold(c, rad - 1); return true; };
  if (pass) { if (r.chance(0.3)) front(D, R, 3); if (r.chance(0.35)) W('wheelie', { open: r.chance(0.15) ? 70 : 0 }); else if (r.chance(0.3)) S(r.pick(['ball', 'gnome', 'ball']), 1, { c: r.pick([0xc23a2c, 0x3f6fa8, 0xd9a02f]) }, r.int(360)); return; }
  if (r.chance(n > 110 ? 0.5 : 0.42)) front(D, R, n > 110 ? r.irange(4, 6) : 3);
  if (!turf) { // swept, and nobody on it
    if (r.chance(0.3)) { const m = r.irange(3, 6), q = D.run(R, m, true); if (q) { for (let i = 0; i < m; i++) D.on(q, 'wheelie', { open: r.chance(0.08) ? 70 : 0 }, 0, (i - (m - 1) / 2) * CELL * 0.8); D.use(q, true); } }
    for (let i = 0; i < 9 && left > 0; i++) { const k = r.weighted([['lamp', day ? 3 : 9], ['bench', 3], ['hydrant', 1.4], ['hop', 2], ['tub', 2], ['boxes', 1.4], ['cone', 1]] as const);
      if (k === 'lamp' ? H > 3.2 && S('lamppost', 1, { h: Math.min(4.2, H - 0.55), ...lamp }) : k === 'bench' ? S('bench', 1, { l: 1.7 }) : k === 'hydrant' ? S('hydrant', 1) : k === 'hop' ? S('hopscotch', 1, {}, r.int(4) * 90) : k === 'tub' ? S('planter', 2, { m: M.kerb, n: 18 }) : k === 'cone' ? S('cone', 1) : W('mailbox', {})) left--; }
    return;
  }
  for (let i = 0; i < 12 && left > 0; i++) { const k = r.weighted([['paddling', 2], ['washing', 2.4], ['kennel', 2], ['trampoline', n > 30 ? 2 : 0], ['grill', 1.6], ['gnome', 2.4], ['sunbed', 1.8], ['swings', n > 40 ? 2.4 : 0], ['slide', 1], ['tree', H > 3.2 ? 2.4 : 0], ['set', 1.6], ['lamp', H > 3.5 && n > 60 ? 1.4 : H > 2.9 && !day ? 5 : 0]] as const); let ok = false;
    if (k === 'gnome') { const m = r.weighted([[1, 6], [2, 2], [7, D.weird * 6]] as const), c = D.spot(R, 1); if (c >= 0) { ok = true; for (let j = 0; j < m; j++) { const a = (j / m) * 6.2832; D.stand(c, 'gnome', m > 2 ? Math.round((a * 180) / Math.PI + (r.chance(0.5) ? 180 : 0)) % 360 : r.int(360), { hats: r.chance(D.weird * 0.4) ? r.irange(2, 5) : 1, c: r.pick([0x3f6b8f, 0x4d7a4c, 0x8a4a3a]) }, m > 1 ? { dx: Math.sin(a) * 0.62, dz: -Math.cos(a) * 0.62 } : {}); } D.hold(c, m > 2 ? 1 : 0); } }
    else if (k === 'sunbed') { const c = D.spot(R, 1); if (c >= 0) { ok = true; const yaw = r.int(4) * 90; D.stand(c, 'sunbed', yaw, { up: r.pick([0, 38, 38, 60]) }); if (H > 2.7) D.stand(c, 'parasol', 0, { h: 2.25, c2: r.pick([0x3f8f97, 0xc8473a, 0xd9a02f]) }, { dx: yaw % 180 ? 0 : 0.62, dz: yaw % 180 ? 0.62 : 0 }); D.hold(c, 1); } }
    else if (k === 'set') ok = set(D, R, r.irange(2, 4), { w: 1.2, l: 0.75 }, { c: r.pick([0xe9e6da, 0x5f7f5a]) });
    else if (k === 'kennel') ok = W('kennel', { l: r.chance(0.25) ? 0 : 1.5, c: r.pick([0xa8493a, 0x4a6b84]) }, 1);
    else ok = S(k === 'tree' ? r.pick(['tree', 'lolly']) : k === 'lamp' ? 'lamppost' : k, k === 'trampoline' || k === 'washing' || k === 'swings' || k === 'paddling' || k === 'slide' ? 2 : 1, k === 'tree' ? { h: Math.min(3.2, H - 0.25) } : k === 'lamp' ? { h: Math.min(4.2, H - 0.55), ...lamp } : k === 'grill' ? { up: r.chance(0.3) ? 1 : 0 } : k === 'washing' ? { k: r.chance(0.3) ? 1 : 0 } : {});
    if (ok) left--; }
  if (r.chance(0.16)) S('ball', 1, { c: r.pick([0xc23a2c, 0x3f6fa8, 0xd9a02f]) }, r.int(360)); if (r.chance(0.12)) S('hopscotch', 1);
}

/** the ones you stop for */
function mistake(D: Deco, R: Room): boolean { // D.did: which one it was
  const r = D.r, g = D.g, s = g.s, H = R.ceil / 100;
  const k = r.weighted([['many', 3], ['highdoor', 2.4], ['tinydoor', 1.6], ['climb', 2.6], ['ceilfloor', 1.8], ['shade', 1.6], ['ring', 1.6], ['pillar', 1.6], ['steps', 1.8], ['ceilchair', 2], ['exit', 1.8], ['wallchair', 1.4], ['lump', 1.2], ['lampfloor', 1.4], ['balloon', 1], ['street', 1.2], ['blank', 1.2], ['crawl', 1], ['photo', R.biome === MUSEUM ? 0 : 0.7]] as const); D.did = k;
  if (k === 'many') { const n = r.irange(3, 5), q = D.run(R, n, false, undefined, true); if (!q) return false; const t = r.pick(['clock', 'switch', 'exitsign', 'picture', 'door', 'note', 'wallphone', 'socket']), m = t === 'door' ? n : n * 2 - 1, y = { clock: 1.7, switch: 1.15, exitsign: H - 0.45, picture: 1.5, door: 0, note: 1.5, wallphone: 1.35, socket: 0.32 }[t]!, i = r.int(10), c = r.pick(DOORC); for (let a = 0; a < m; a++) D.on(q, t, t === 'clock' ? { i: i % CLOCKS, a: r.int(360), a2: r.int(360) } : t === 'exitsign' ? { i: r.int(EXITS) } : t === 'picture' ? { i, s: 0.36 } : t === 'door' ? { c, w: 0.8 } : t === 'note' ? { i: 21 + (i % 3), s: 0.36 } : { n: t === 'wallphone' ? 12 : 1, k: a }, y, (a - (m - 1) / 2) * ((n * CELL) / m)); D.use(q); return true; }
  if (k === 'highdoor') { const q = D.run(R, 1); if (!q || H < 2.4) return false; D.on(q, 'door', { c: r.pick(DOORC), h: Math.min(1.9, H - 1.0) }, r.range(0.5, 0.9)); D.use(q); return true; }
  if (k === 'tinydoor') { const q = D.run(R, 1, false, undefined, true); if (!q) return false; const f = r.pick([0.32, 0.5]); D.on(q, 'door', { c: r.pick(DOORC), qx: f, qy: f, n: 7 }, 0, r.range(-0.3, 0.3)); D.use(q); return true; }
  if (k === 'climb') { const q = D.run(R, r.irange(2, 4)); if (!q) return false; D.hole = q.cells[q.cells.length >> 1]; for (const c of q.cells) { s.wMat[c] = s.fMat[c]; if (r.chance(0.5)) s.cMat[c] = s.fMat[c]; } return true; }
  if (k === 'ceilfloor') { const c = D.spot(R, 1); if (c < 0 || ![LOBBY, OFFICE, CLINIC].includes(R.biome)) return false; const four = [c, c + 1, c + g.W, c + g.W + 1]; if (four.some((q) => s.frozen[q])) return false; for (const q of four) s.fMat[q] = R.cm; addProp(s, 'troffer', (g.X(c) + 1) * CELL, D.fy(c), (g.Z(c) + 1) * CELL, 0, { qu: 1, i: 6, on: 1, c: BIOMES[R.biome].light.col }); D.hold(c); return true; }
  if (k === 'shade') { const c = D.spot(R, 1); if (c < 0) return false; D.stand(c, 'shade', r.int(4) * 90, { k: r.weighted([[0, 5], [1, 2], [2, 1]] as const) }); return true; }
  if (k === 'ring') { const c = D.spot(R, 2); if (c < 0) return false; const n = r.irange(6, 9), R0 = 1.35, out = r.chance(0.6), col = r.pick([0xb0573a, 0x3f6f87, 0xc9b98a]), x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL, odd = r.int(n); for (let i = 0; i < n; i++) { const a = Math.round((i / n) * 360), q = (a * Math.PI) / 180; addProp(s, 'chair', x + Math.sin(q) * R0, D.fy(c), z - Math.cos(q) * R0, (a + (out !== (i === odd) ? 0 : 180)) % 360, { c: col }); } D.hold(c, 1, 1); return true; }
  if (k === 'pillar') { const c = D.spot(R, 1); if (c < 0) return false; const f = r.chance(0.6); addProp(s, r.chance(0.3) ? 'roundcol' : 'pillar', g.X(c) * CELL, D.fy(c), g.Z(c) * CELL, 0, { w: 0.6, h: H, m: R.wm, y0: f ? 0 : r.range(0.25, 1.9), top: f ? r.range(0.12, 0.7) : 0 }); D.hold(c); return true; }
  if (k === 'steps') { const q = D.run(R, 1, true); if (!q || H < 2.5) return false; const n = r.irange(3, 4); D.on(q, 'stairs', { n, w: 1.0, rail: 0, car: R.fm, side: R.wm, run: 0.28 }, 0, 0, { out: n * 0.28, yaw: 0 }); if (r.chance(0.6)) D.on(q, 'door', { c: r.pick(DOORC), h: Math.min(1.9, H - n * 0.18 - 0.12) }, n * 0.18); D.use(q, true); return true; }
  if (k === 'ceilchair') { const c = D.spot(R, 1); if (c < 0) return false; const t = r.pick(['chair', 'table', 'plant', 'chair', 'desk', 'sofa']); if (s.props.some((p) => Math.hypot(p.x - (g.X(c) + 0.5) * CELL, p.z - (g.Z(c) + 0.5) * CELL) < 1 && p.y > D.fy(c) + 1.8)) return false; addProp(s, t, (g.X(c) + 0.5) * CELL, D.cy(c), (g.Z(c) + 0.5) * CELL, r.int(4) * 90, { qu: 1 }); return true; }
  if (k === 'exit') { const q = D.run(R, 1); if (!q) return false; D.on(q, 'exitsign', { i: r.int(EXITS) }, H > 2.3 ? 2.12 : 1.5); D.use(q); return true; }
  if (k === 'wallchair') { const q = D.run(R, 1, true); if (!q) return false; D.on(q, r.pick(['chair', 'chair', 'swivel', 'wheelchair', 'cart', 'lamppost']), { h: 2.2 }, 0, r.range(-0.3, 0.3), { out: r.range(-0.08, 0.1), yaw: r.irange(-50, 50) }); D.use(q, true); return true; }
  if (k === 'lump') { const c = D.spot(R, 1); if (c < 0) return false; D.stand(c, 'lump', 0, { m: R.fm, w: r.range(1.2, 2.2), h: r.range(0.15, 0.4) }); return true; }
  if (k === 'lampfloor') { const c = D.spot(R, 1); if (c < 0) return false; addProp(s, 'bulb', (g.X(c) + 0.5) * CELL, D.cy(c), (g.Z(c) + 0.5) * CELL, 0, { l: H - r.range(0.2, 1.0), i: 7 }); D.taken[c] = 1; return true; }
  if (k === 'balloon') { const c = D.spot(R, 1); if (c < 0) return false; const n = r.irange(1, 4); for (let i = 0; i < n; i++) D.stand(c, 'balloon', r.int(360), { up: 1, c: r.pick([0xc8473a, 0x3e7fae, 0xd9a02f]), k: i * 2, l: r.range(0.9, 1.4) }, { dx: r.range(-0.6, 0.6), dz: r.range(-0.6, 0.6) }); return true; }
  if (k === 'street') { const c = D.spot(R, 1); if (c < 0) return false; D.stand(c, r.pick(['hydrant', 'stopsign', 'mailbox', 'bench', 'cone', 'tree']), r.int(4) * 90, { h: r.pick([1.5, 2.1]), n: 8 }); D.hold(c); return true; }
  if (k === 'blank') { const q = D.run(R, 1); if (!q) return false; D.on(q, 'picture', { bk: 1, m: R.wm, s: r.pick([0.5, 0.9]) }, 1.5); D.use(q); return true; }
  if (k === 'crawl') return hatch(D, R);
  if (k === 'photo') return snapshot(D, R);
  return false;
}
