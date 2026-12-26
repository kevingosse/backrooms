/**
 * A STOREY ONE CAN GO UP AND DOWN FROM. A gallery all the way round a large opening in its floor and in its ceiling, and stairs in it (world/tier.ts). The one above has been built in the same way and is somewhere else altogether, and so
 * is the one above that (game/tiers.ts). It is like a doll's house: somebody has taken the middle out, and now all of it can be seen at once.
 *
 * Whatever tells one storey from the other stands along its outer walls, where it can be seen from two floors away. The half of the gallery next to the balustrade stays empty: that is where one walks, and nothing that one
 * could climb on stands there.
 */
import { DX, DZ } from '../core/iso.ts';
import type { RNG } from '../core/rng.ts';
import { M, isDay, isSky } from '../world/mats.ts';
import { CELL, E_DOOR, E_OPEN, E_WALL, E_WIDE, HALF, PropInst, getEdge, isOpen, setEdge } from '../world/sheet.ts';
import { ACROSS, CEIL, FLOOR, HIGH, LONG, RING } from '../world/tier.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STORAGE, STREET, STUDIO, UTILITY, WEATHER } from './biomes.ts';
import { type Gen, SKY } from './gen.ts';
import type { PropParams } from './registry.ts';
import { Site } from './site.ts';
import { opening } from './storeys.ts';

/** all of it, in cells */
export const TIER_W = ACROSS + 2 * RING, TIER_H = LONG + 2 * RING;
const plain = { ident: false };

/** a piece of one of the outer walls: n cells of side d, from the i-th on */
interface Span { d: number; i: number; n: number }
/** What there is room for along the outer walls. Where something hangs on the wall, nothing else hangs, and where something stands, nothing else does, not from the wall round the corner either */
class Walls {
  private hung = new Set<string>(); private stands = new Set<string>(); r: RNG;
  constructor(public S: Site) { this.r = S.r; }
  long(d: number): number { return d & 1 ? TIER_H : TIER_W; }
  /** the j-th cell from side d, i cells along it */
  private cell(d: number, i: number, j: number): [number, number] { return d === 0 ? [i, j] : d === 2 ? [i, TIER_H - 1 - j] : d === 1 ? [TIER_W - 1 - j, i] : [j, i]; }
  /** a way out: nothing stands in front of it */
  door(d: number, i: number, n: number): void { for (let k = 0; k < n; k++) { this.hung.add([d, i + k].join()); for (let j = 0; j < RING; j++) this.stands.add(this.cell(d, i + k, j).join()); } }
  private free(q: Span, deep: number): boolean { for (let k = 0; k < q.n; k++) { if (this.hung.has([q.d, q.i + k].join())) return false; for (let j = 0; j < deep; j++) if (this.stands.has(this.cell(q.d, q.i + k, j).join())) return false; } return true; }
  use(q: Span, deep: number): void { for (let k = 0; k < q.n; k++) { this.hung.add([q.d, q.i + k].join()); for (let j = 0; j < deep; j++) this.stands.add(this.cell(q.d, q.i + k, j).join()); } }
  /** n cells of wall with nothing in front of them, so many cells deep (0: it hangs), and then they are taken */
  find(n: number, deep: number, sides = [0, 1, 2, 3]): Span | null { const l: Span[] = []; for (const d of sides) for (let i = 0; i + n <= this.long(d); i++) { const q = { d, i, n }; if (this.free(q, deep)) l.push(q); } if (!l.length) return null; const q = this.r.pick(l); this.use(q, deep); return q; }
  /** as many as there are, one next to the other, from the middle of what is free. gap: so many cells between them */
  all(n: number, deep: number, sides = [0, 1, 2, 3], gap = 0): Span[] {
    const o: Span[] = []; for (const d of sides) { const L = this.long(d); for (let a = 0; a < L; a++) { if (!this.free({ d, i: a, n: 1 }, deep)) continue; let b = a; while (b < L && this.free({ d, i: b, n: 1 }, deep)) b++; const k = Math.floor((b - a + gap) / (n + gap)), rest = b - a - (k * (n + gap) - gap); for (let i = 0; i < k; i++) o.push({ d, i: a + (rest >> 1) + i * (n + gap), n }); a = b; } }
    for (const q of o) this.use(q, deep); return o;
  }
  /** on that wall, with its back to it: y up, t to the right for whoever looks at it (m) */
  on(q: Span, type: string, p: PropParams = {}, y = 0, t = 0, o: { out?: number; yaw?: number; seed?: number } = {}): PropInst { const [a, b] = this.cell(q.d, q.i, 0); return this.S.wall(a, b, q.d, type, p, y, ((q.n - 1) / 2) * CELL * (q.d === 0 || q.d === 1 ? 1 : -1) + t, { ...plain, seed: this.r.int(1 << 16), ...o }); }
  /** so far in front of it, facing the opening, or turned by so much */
  put(q: Span, out: number, t: number, type: string, p: PropParams = {}, turn = 0, y = 0): PropInst {
    const c = q.i + q.n / 2, e = (HALF + out) / CELL, u = t / CELL, X = q.d === 0 ? c + u : q.d === 2 ? c - u : q.d === 1 ? TIER_W - e : e, Z = q.d === 0 ? e : q.d === 2 ? TIER_H - e : q.d === 1 ? c + u : c - u;
    return this.S.at(type, X, Z, (q.d * 90 + 180 + turn) % 360, p, { ident: false, y, seed: this.r.int(1 << 16) });
  }
}

interface Look { /** walls, floor, ceiling. And what things are written in on this wall, if it is not the same on all of them */ skin: [number, number, number, number?][]; /** its lamps: which, how bright, which light */ light: [string, number, number?]; /** what colour things are written in on its walls */ ink: number; /** more often a wide way out than a door */ wide?: 1; put(D: Walls): void }
export const FLOORS: number[] = [LOBBY, OFFICE, POOLS, HOTEL, UTILITY, CLINIC, HOME, MALL, PARKING, SCHOOL, STREET, NIGHT, AIRPORT, METRO, CINEMA, STUDIO, MUSEUM, WEATHER, STORAGE];
const CARS = [0x7a2a24, 0x2c4a6a, 0x8a8c88, 0x3a4a3a, 0xc9b98a, 0x3d4a63, 0xb7ab8c], DOORS = [0x7a3b34, 0x3b5d4a, 0x2f4f6f, 0xc9a43a];

export const TIERS: Record<number, Look> = {
  // there is hardly anything, as usual
  [LOBBY]: { skin: [[M.wpYellow, M.carpetY, M.ceilY]], light: ['troffer', 9.4], ink: 0x6e5a1e, put(D) {
    const a = D.find(3, 1); if (a) { D.on(a, 'sofa', { n: 1, c: 0x7d6a3a }, 0, 0.9); D.on(a, 'wallphone', { n: 12, c: 0x2a2a2a }, 1.42, 0); D.on(a, 'plant', { h: 1.7 }, 0, -1.1); }
    const b = D.find(2, 1); if (b) { D.on(b, 'wchairs', { n: 3, c: 0x8a6a2c, miss: 1 }); } const c = D.find(1, 1); if (c) D.on(c, 'plant', { h: 1.3 }); const e = D.find(1, 0); if (e) D.on(e, 'picture', { i: 3, s: 0.9, c: 0x8f6d3c, tilt: 7 }, 1.5); const f = D.find(1, 0); if (f) D.on(f, 'clock', { d: 0.36, a: 312, a2: 96 }, 2.2);
  } },
  [OFFICE]: { skin: [[M.paintWhite, M.carpetTile, M.ceilW], [M.paintBlue, M.carpetTileG, M.ceilW]], light: ['square', 8.6], ink: 0x3d5f74, put(D) {
    const c = D.r.pick([0x2b3a4a, 0x5a2f2f, 0x2f5f6a]); for (const q of D.all(2, 2, [D.r.pick([0, 2])], 0).slice(0, 5)) { D.on(q, 'desk', { w: 1.5 }); D.put(q, 0.3, -0.08, 'monitor', { k: D.r.chance(0.25) ? D.r.pick([1, 3]) : 0 }, 0, 0.745); D.put(q, 0.53, -0.08, 'keyboard', {}, 0, 0.745); D.put(q, 1.1, -0.1, 'swivel', { c }, 180 + D.r.irange(-30, 30)); }
    for (let i = 0; i < 2; i++) { const q = D.find(2, 1); if (q) for (const t of [-0.94, -0.47, 0, 0.47, 0.94]) D.on(q, 'filecab', { n: 4, lo: 1, c: 0x7f8a80 }, 0, t); }
    const w = D.find(2, 0); if (w) { D.on(w, 'whiteboard', { w: 1.8 }, 1.5); D.on(w, 'word', { t: 'HOW HIGH?', h: 0.17, c: 0x2b4f94 }, 1.56, 0, { out: 0.03 }); } const v = D.find(2, 0); if (v) D.on(v, 'whiteboard', { w: 1.8, t: D.r.irange(1, 2) }, 1.5); for (const t of ['copier', 'cooler', 'plant']) { const q = D.find(1, 1); if (q) D.on(q, t, t === 'plant' ? { h: 1.7 } : {}); } const k = D.find(1, 0); if (k) D.on(k, 'clock', { d: 0.34, a: 40, a2: 200 }, 2.3);
  } },
  [POOLS]: { skin: [[M.poolWall, M.poolFloor, M.poolCeil], [M.poolBand, M.poolFloor, M.poolCeil]], light: ['square', 9.8], ink: 0x2f7f88, put(D) {
    const s = D.r.shuffle([0, 1, 2, 3]); for (const q of D.all(4, 2, s.slice(0, 2), 1)) { for (const t of [-1.8, -0.6, 0.6, 1.8]) D.put(q, 1.42, t, 'sunbed', { up: 38 }, 180); D.put(q, 0.97, 0, 'parasol', { h: 2.25, d: 1.8 }); }
    for (const q of D.all(1, 0, [s[2]], 3)) D.on(q, 'lifering', {}, 1.45); const g = D.find(2, 2, [s[3], s[2]]); if (g) D.put(g, 0.7, 0, 'guardchair'); const b = D.find(2, 1); if (b) D.on(b, 'bench', { l: 1.8 }); const w = D.find(1, 1); if (w) D.put(w, 0.45, 0, 'wetfloor', {}, 30);
  } },
  // nobody has asked how the numbers go on on the next floor
  [HOTEL]: { skin: [[M.damaskRed, M.hotelCarpet, M.ceilPlaster], [M.damaskGreen, M.hotelCarpetT, M.ceilPlaster], [M.damaskCream, M.hotelCarpet, M.ceilPlaster]], light: ['downlight', 150], ink: 0xd8b56a, put(D) {
    const c = D.r.pick([0x5e3422, 0xe6dcc4, 0x4a2a1e]); let n = D.r.int(12); const l = D.all(2, 1, [0, 1, 3, 2]); l.forEach((q, i) => {
      if (i % 5 === 3) { D.on(q, 'dresser', { w: 1, c: 0x6b4a2e }); D.on(q, 'picture', { i: 1, s: 0.8, c: 0xa88a4c }, 1.62); D.on(q, 'lamp', {}, 0.82, 0.3, { out: 0.24 }); return; } D.on(q, 'door', { c, n: n++ % 12, peep: 1 }, 0, 0.3); D.on(q, 'sconce', { on: 1, i: 40 }, 1.75, -0.72);
    });
    const w = D.find(1, 0); if (w) D.on(w, 'sconce', { on: 1, i: 40 }, 1.75); const t = D.find(1, 1); if (t) D.on(t, 'chair', { wood: 1, gilt: 1, c: 0xcdb581 });
  } },
  [UTILITY]: { skin: [[M.concWall, M.concFloor, M.concCeil]], light: ['batten', 27], ink: 0xc9a227, put(D) {
    const col = D.r.shuffle([0xb4442f, 0x3d6f94, 0xc9a227, 0x7f8f7a]); for (let d = 0; d < 4; d++) { const L = D.long(d), m = { d, i: 0, n: L }; for (let k = 0; k < 3; k++) { const e = [0.075, 0.05, 0.04][k], out = 0.1 + k * 0.02, l = (L * CELL - 2 * (HALF + out - e)) / (L / 3); /* as far as the one round the corner */ for (let j = 0; j < L / 3; j++) D.on(m, 'pipe', { l, r: e, c: col[k], hang: 0 }, 2.78 - k * 0.2, (j - (L / 3 - 1) / 2) * l, { out }); } }
    for (let i = 0; i < 3; i++) { const q = D.find(1, 1); if (q) D.on(q, 'panel', { up: 1.0 }, 1.4); } const a = D.find(2, 1); if (a) { D.put(a, 0.4, -0.65, 'barrel', { c: 0x3d5f74 }); D.put(a, 0.42, 0.02, 'barrel', { c: 0xb4442f }); D.put(a, 0.4, 0.7, 'barrel', { c: 0x3d5f74 }); }
    const b = D.find(2, 1); if (b) D.on(b, 'pallet'); const e = D.find(2, 1); if (e) D.on(e, 'boxes', { n: 5 }); const c = D.find(2, 2); if (c) D.put(c, 0.9, 0, 'stepladder', { h: 2 }, 80); const f = D.find(1, 0); if (f) D.on(f, 'extinguisher', {}, 0.6);
  } },
  [CLINIC]: { skin: [[M.twoTone, M.vctGreen, M.ceilW]], light: ['troffer', 8.4], ink: 0x3f7a6a, put(D) {
    const s = D.r.shuffle([0, 1, 2, 3]); for (const q of D.all(2, 1, [s[0]], 0).slice(0, 5)) D.put(q, 0.42, 0, 'gurney', { sheet: D.r.int(2) }, 90); for (const q of D.all(2, 1, [s[1]], 1).slice(0, 4)) D.on(q, 'wchairs', { n: 4, c: D.r.pick([0x3f7a6a, 0x3f7a6a, 0xb8763a]), miss: D.r.chance(0.3) ? D.r.int(4) : -1 }, 0, 0, { out: 0.3 });
    const a = D.find(1, 1); if (a) D.put(a, 0.55, 0, 'wheelchair', {}, 14); const b = D.find(1, 1); if (b) D.put(b, 0.4, 0, 'ivstand'); const c = D.find(1, 1); if (c) D.on(c, 'basin'); const e = D.find(1, 0); if (e) D.on(e, 'sign', { i: 'sign_wait' }, 1.7); const f = D.find(1, 0); if (f) D.on(f, 'clock', { d: 0.36, a: 80, a2: 10 }, 2.3); const g = D.find(1, 1); if (g) D.on(g, 'cooler');
  } },
  // all of it has been moved out to the walls
  [HOME]: { skin: [[M.homeWall, M.homeFloor, M.homeCeil], [M.homeWallP, M.homeFloor, M.homeCeil], [M.kidsWall, M.homeFloor, M.homeCeil]], light: ['dome', 116], ink: 0x7d5a48, put(D) {
    const a = D.find(4, 1); if (a) { const c = D.r.pick([0x7c5a50, 0x6a6f4e, 0x54667a, 0xa8703a]); D.on(a, 'sofa', { n: 3, c }, 0, 0.3); D.on(a, 'floorlamp', { i: 11, up: 1 }, 0, -1.6, { out: 0.32 }); D.on(a, 'picture', { i: 5, s: 1, c: 0x8a6a44 }, 1.6, 0.3); }
    const b = D.find(3, 1); if (b) { D.on(b, 'counter', { w: 1.6 }, 0, -0.6); D.on(b, 'fridge', {}, 0, 0.75); D.on(b, 'stove', {}, 0, 1.45); } const e = D.find(2, 1); if (e) D.on(e, 'fireplace', { c: 0xd8d2c4 }); const f = D.find(1, 1); if (f) D.on(f, 'wardrobe');
    const g = D.find(1, 1); if (g) { D.on(g, 'dresser', { w: 0.95 }); D.on(g, 'crt', { k: 2, s: 0.5, bk: 0.2 }, 0.81, 0, { out: 0.24 }); } const h = D.find(1, 1); if (h) D.on(h, 'shelf', { fill: 2 }); for (let i = 0; i < 2; i++) { const q = D.find(1, 0); if (q) D.on(q, 'door', { c: 0xe4dac2 }); } const j = D.find(1, 0); if (j) D.on(j, 'picture', { i: 7, s: 0.6, c: 0x8a6a44 }, 1.5); const k = D.find(1, 1); if (k) D.on(k, 'plant', { h: 1.4 });
  } },
  [MALL]: { skin: [[M.mallWall, M.mallFloor, M.mallCeil], [M.mallWallP, M.mallFloorP, M.mallCeil], [M.mallWallC, M.mallFloorG, M.mallCeil]], light: ['square', 9.4], ink: 0xb0533a, put(D) {
    const i0 = D.r.int(12), l = D.all(2, 0); l.forEach((q, i) => { const e = q.i === 0 ? 1 : q.i + 2 === D.long(q.d) ? -1 : 0, k = q.d === 0 || q.d === 1 ? -1 : 1; /* in a corner it is narrower: there is another one round it */ D.on(q, 'shopfront', { w: e ? 2.12 : 2.3, h: 2.8, i: (i0 + i * 5) % 12, on: D.r.chance(0.75) ? 1 : 0, sh: D.r.chance(0.35) ? D.r.pick([0, 0.4, 0.8]) : 1, c: D.r.pick([0x3a3f3d, 0x6a5a3c, 0x8a8f8c]) }, 0, -e * k * 0.09); });
    for (let i = 0; i < 3; i++) { const b = D.r.pick(l), q = { ...b }; D.put(q, 1.15, 0, i === 1 ? 'planter' : 'bench', i === 1 ? { r: 0.55, ring: 0 } : { l: 1.7 }); l.splice(l.indexOf(b), 1); }
  } },
  // it is full
  [PARKING]: { skin: [[M.parkR, M.parkFloor, M.concCeil], [M.parkG, M.parkFloor, M.concCeil], [M.parkY, M.parkFloor, M.concCeil], [M.parkB, M.parkFloor, M.concCeil]], light: ['batten', 23], ink: 0xe2e2da, wide: 1, put(D) {
    const l = D.r.shuffle(D.all(4, 2)); l.forEach((q, i) => { for (const e of [-1, 1]) D.put(q, 0.96, e * 2.34, 'bayline', { l: 1.8, w: 0.1, c: 0xe2e2da }); if (i === l.length - 1 && l.length > 3) return; D.put(q, 0.98, 0, 'car', { on: 0, c: D.r.pick(CARS), n: 4 }, D.r.pick([90, 270])); }); for (let i = 0; i < 2; i++) { const q = D.find(1, 0); if (q) D.on(q, 'extinguisher', {}, 0.6); }
  } },
  [SCHOOL]: { skin: [[M.schoolWall, M.vctCream, M.ceilW], [M.schoolWallO, M.vctCream, M.ceilW]], light: ['troffer', 9.2], ink: 0x5f6e3a, put(D) {
    const c = D.r.pick([0x4d7f92, 0xb8562c, 0x4f7f4c, 0xc9a43a]), s = D.r.shuffle([0, 1, 2, 3]); for (const q of D.all(1, 1, [s[0], s[1]])) D.on(q, 'lockers', { n: 4, w: 1.2, h: 1.82, c, open: D.r.chance(0.06) ? D.r.int(4) : -1 });
    const w = D.find(3, 0); if (w) D.on(w, 'alphabet', { w: 3.4 }, 2.3); for (const [t, y, n] of [['corkboard', 1.5, 2], ['worldmap', 1.55, 2], ['corkboard', 1.5, 2], ['bell', 2.35, 1]] as const) { const q = D.find(n, 0); if (q) D.on(q, t, t === 'corkboard' ? { n: D.r.irange(3, 6) } : {}, y); }
    const h = D.find(2, 0); if (h) D.on(h, 'hooks', { w: 2.2, n: 10, full: D.r.pick([1, 2, 9]) }, 1.4); const b = D.find(2, 1); if (b) D.on(b, 'bench', { l: 2 }); const g = D.find(1, 1); if (g) D.put(g, 0.4, 0, 'globe'); const k = D.find(1, 0); if (k) D.on(k, 'clock', { d: 0.36, a: 150, a2: 250 }, 2.35);
  } },
  // the sky ends where the next floor begins
  [STREET]: { skin: [[M.skyFence, M.lawn, M.skyPanelS], [M.skyHedge, M.lawn, M.skyPanelS]], light: ['skyglow', 1], ink: 0xf0efe6, wide: 1, put: (D) => garden(D, false) },
  [NIGHT]: { skin: [[M.nightHedge, M.lawn, M.nightPanelS], [M.nightFence, M.lawn, M.nightPanelS]], light: ['troffer', 1.25, 7], ink: 0xeef2f8, wide: 1, put: (D) => garden(D, true) },
  [AIRPORT]: { skin: [[M.airWall, M.airCarpet, M.airCeil], [M.airWallB, M.airCarpetG, M.airCeil], [M.airWall, M.airCarpetP, M.airCeil]], light: ['slot', 8.4], ink: 0x35506a, put(D) {
    const s = D.r.shuffle([0, 1, 2, 3]); D.all(3, 1, [s[0], s[1]], 0).forEach((q, i) => { D.on(q, 'gateseats', { n: 5, c: 0x25282d, miss: D.r.chance(0.3) ? D.r.int(5) : -1 }); if (i % 2 === 0) D.on(q, 'gatesign', { i: D.r.int(7), w: 1.9, d: 0.2 }, 2.9, 0, { out: 0.5 }); if (D.r.chance(0.35)) D.put(q, 0.95, D.r.range(-1, 1), 'suitcase', { c: D.r.pick([0x9c2f2a, 0x2f4a63, 0x8a7a4a]) }, D.r.irange(-30, 30)); });
    for (let i = 0; i < 2; i++) { const q = D.find(2, 0); if (q) D.on(q, 'fids', { i: D.r.int(3), w: 1.7 }, 1.75); } const t = D.find(2, 1); if (t) for (const x of [-0.75, 0, 0.75]) D.put(t, 0.6, x, 'bagtrolley', {}, 180); const p = D.find(1, 1); if (p) D.on(p, 'plant', { h: 1.8 }); const v = D.find(1, 1); if (v) D.on(v, 'vending');
  } },
  [METRO]: { skin: [[M.metroG, M.metroFloor, M.metroCeil], [M.metroY, M.metroFloor, M.metroCeil], [M.metroR, M.metroFloor, M.metroCeil], [M.metroB, M.metroFloor, M.metroCeil]], light: ['slot', 8.2], ink: 0x1f2b27, put(D) {
    for (const d of [0, 2, 1, 3]) { const q = D.find(2, 0, [d]); if (q) D.on(q, 'nameplate', { w: 2.2 }, 2.05); } const m = D.find(3, 0); if (m) D.on(m, 'linemap', { w: 3.3 }, 1.65); const f = D.find(3, 1); if (f) for (const t of [-1.15, 0, 1.15]) D.on(f, 'farebox', { on: D.r.chance(0.8) ? 1 : 0 }, 0, t);
    D.all(2, 0, [0, 1, 2, 3], 1).forEach((q, i) => { if (i % 4 === 3) { D.on(q, 'bench', { l: 1.9 }); return; } D.on(q, 'adframe', { i: D.r.int(6), w: 2 }, 1.62); });
  } },
  // the piece goes on on all floors at once
  [CINEMA]: { skin: [[M.cineHall, M.cineCarpet, M.cineCeil], [M.cineRed, M.cineCarpetR, M.cineBlack], [M.cineHallN, M.cineCarpetG, M.cineCeil]], light: ['downlight', 98], ink: 0xc9a86a, put(D) {
    const c = D.r.pick([0x8a1d24, 0x2b3a63, 0x2f5a40]), s = D.r.pick([[0, 2], [1, 3], [0, 1, 2, 3]]); for (const q of D.all(2, 2, s)) for (const o of [0.62, 1.6]) D.put(q, o + 0.02, 0, 'cineseats', { n: 4, c, still: 1, down: D.r.int(3) });
    D.all(1, 0, [0, 1, 2, 3], 1).forEach((q, i) => { if (i & 1) D.on(q, 'sconce', { c: 3, i: 46, on: 1, s: 1 }, 1.9); else D.on(q, 'billcase', { i: D.r.int(7), w: 0.84, on: 1 }, 1.5); });
  } },
  [STUDIO]: { skin: [[M.backWall, M.stageFloor, M.concCeil], [M.backBrick, M.stageFloor, M.concCeil]], light: ['batten', 9], ink: 0xf4f1e6, put(D) {
    for (let i = 0; i < 4; i++) { const q = D.find(1, 2); if (q) D.put(q, 0.95, 0, 'filmlamp', { on: 1, h: 2.1, d: 24, i: 5 }, D.r.irange(-12, 12)); } for (let i = 0; i < 2; i++) { const q = D.find(2, 1); if (q) { D.on(q, 'flightcase', { t: D.r.pick(['STAIRS', 'SKY', 'WALLS 4', 'LIGHT', 'YOU']) }, 0, -0.5); D.on(q, 'flightcase', { t: D.r.pick(['DOORS', 'EMPTY', 'FLOOR 2']) }, 0, 0.5); D.on(q, 'flightcase', { t: 'NIGHT' }, 0.73, -0.45); } }
    const a = D.find(2, 1); if (a) D.on(a, 'suitrack', { n: 13, l: 1.7, t: 'YOU' }); const b = D.find(2, 1); if (b) for (const [t, x] of [['NOBODY', -0.6], ['NEXT', 0.5]] as const) D.put(b, 0.42, x, 'dirchair', { t }, D.r.irange(-14, 14)); const m = D.find(2, 1); if (m) D.on(m, 'makeup', { w: 1.1, on: 1, v: 0 }); const c = D.find(2, 2); if (c) D.put(c, 0.8, 0, 'filmcamera', { on: 1, h: 1.45 });
  } },
  // every floor is by somebody else
  [MUSEUM]: { skin: [[M.galWall, M.galFloor, M.galCeil], [M.colWall, M.colFloor, M.colCeil, 0xe6dfcc], [M.colWallR, M.colFloor, M.colCeil, 0xe6dfcc]], light: ['slot', 8.6], ink: 0x2a2b2e, put(D) {
    const f = D.r.pick([0xb8923f, 0x2a2420, 0xe6e2d6]), T = D.r.shuffle(['VIEW OF THE FLOOR ABOVE', 'STAIRS, EMPTY', 'SOMEBODY IS COMING UP', 'THE SAME, FROM BELOW', 'NOT ON DISPLAY', 'THE SKY, 3 M HIGH', 'WHOEVER THIS IS', 'RAIL WITH HAND']); D.all(3, 0, [0, 1, 2, 3]).forEach((q, i) => { D.on(q, 'picture', { i: (i * 3 + 1) % 10, s: D.r.pick([1.5, 1.8, 1.2]), c: f }, 1.62, -0.2); D.on(q, 'wallcard', { t: `${T[i % T.length]}|OIL ON WALL`, w: 0.5 }, 1.2, 1.25); });
    const l = D.r.shuffle([0, 1, 2, 3]); for (const d of l.slice(0, 2)) { const q = { d, i: D.long(d) / 2 - 1, n: 2 }; D.put(q, 1.5, 0, 'gallerybench', { w: 1.8, c: 0x2a2b2e }); }
  } },
  // nobody has let it in
  [WEATHER]: { skin: [[M.coldWall, M.coldFloor, M.coldCeil], [M.coldWallB, M.coldFloor, M.coldCeil]], light: ['batten', 19], ink: 0x3f5a66, put(D) {
    const a = D.find(4, 0); if (a) for (const [t, d] of [[-1.75, 0.34], [-0.95, 0.5], [0.05, 0.72], [1.1, 0.5], [1.85, 0.3]]) D.on(a, 'barometer', { d }, 1.6, t); for (let i = 0; i < 3; i++) { const q = D.find(1, 1); if (q) D.on(q, 'rainshelf', { n: 4, rows: 3, t: D.r.pick(['MON|TUE|WED|THU|FRI|SAT|SUN|TOMORROW', 'JAN|FEB|MAR|APR|MAY|JUN|JUL|TOMORROW']) }, 0.75); }
    for (let i = 0; i < 2; i++) { const q = D.find(1, 1); if (q) D.on(q, 'brollystand', { n: D.r.irange(3, 6), c: D.r.pick([0x9c1f1c, 0xd9b23c, 0x2f5f8f]) }, 0, 0, { out: 0.34 }); } for (let i = 0; i < 3; i++) { const q = D.find(2, 2); if (q) D.put(q, 0.95, 0, 'woolcloud', { s: D.r.range(0.9, 1.3), l: D.r.range(0.3, 0.7) }, 0, 2.99); }
    const w = D.find(1, 1); if (w) D.put(w, 0.5, 0, 'windsock', { h: 2.4 }); const s = D.find(2, 0); if (s) D.on(s, 'thundersheet', {}, 0); const e = D.find(1, 1); if (e) D.put(e, 0.55, 0, 'brolly', { c: 0xd9b43a, go: 1 });
  } },
  // rent is due on all of them
  [STORAGE]: { skin: [[M.ribWall, M.storeFloor, M.coldCeil]], light: ['batten', 20], ink: 0xd8601c, put(D) {
    const c = D.r.pick([0xd8601c, 0xd8601c, 0x2f6f9a, 0x3f7a4a]); let n = 100 + D.r.int(800); const l = D.all(D.r.pick([2, 3]), 0); for (const q of l) D.on(q, 'rolldoor', { n: q.n, H: 3, c, t: String(n++), up: D.r.chance(0.12) ? 30 : 0 }); for (const q of D.all(1, 0)) D.on(q, 'rolldoor', { n: 1, H: 3, c, t: String(n++) });
    for (let i = 0; i < 2; i++) { const q = D.r.pick(l); if (i) D.put(q, 0.95, 0, 'trolley', { k: 1 }, 90); else D.put(q, 0.6, 0.3, 'boxes', { n: 4 }); l.splice(l.indexOf(q), 1); }
  } },
};
/** the houses have been moved apart */
function garden(D: Walls, dark: boolean): void {
  const s = D.r.shuffle([0, 1, 2, 3]), on = dark ? 1 : 0, wall = D.r.pick([M.sideMint, M.sideCream, M.sidePink, M.sideBlue]); let k = 0;
  for (const d of s.slice(0, 2)) for (const q of D.all(4, 0, [d], 1)) { // the front of a house, as far as there is one
    for (let i = 0; i < q.n; i++) { const [a, b] = d === 0 ? [q.i + i, 0] : d === 2 ? [q.i + i, TIER_H - 1] : d === 1 ? [TIER_W - 1, q.i + i] : [0, q.i + i], c = D.S.c(a, b); D.S.g.s.wMat[c] = wall; }
    D.on(q, 'housedoor', { c: DOORS[k++ % 4], dark: on }, 0, 0.3); D.on(q, 'housewin', { w: 1, h: 1.2, on: dark && D.r.chance(0.7) ? 1 : 0 }, 1.0, -1.35); D.on(q, 'housewin', { w: 0.9, h: 1.2, on: 0 }, 1.0, 1.75);
  }
  for (const d of s.slice(2)) { const q = D.find(2, 1, [d]); if (q) D.on(q, 'bench', { l: 1.6 }); const l = D.find(1, 1, [d]); if (l) D.put(l, 0.35, 0, 'lamppost', { h: 2.75, arm: 0.7, i: dark ? 70 : 0, on }); const t = D.find(2, 2, [d]); if (t) D.put(t, 0.78, 0, 'tree', { h: 2.5, k: D.r.int(2) }); }
  const a = D.find(1, 1); if (a) D.on(a, 'wheelie', {}); const b = D.find(1, 1); if (b) D.put(b, 0.3, 0, 'gnome'); const c = D.find(2, 2); if (c) D.put(c, 1, 0, dark ? 'trampoline' : 'paddling', dark ? { d: 1.7 } : { d: 1.7 }); const e = D.find(1, 1); if (e) D.put(e, 0.45, 0, 'mailbox', {}, 180); const f = D.find(3, 2); if (f && !dark) D.put(f, 0.75, 0, 'washing', { l: 3, c: D.r.int(4) });
}

/** no: what is written on its wall. It is the same everywhere. Returns the number of the room */
export function layTier(g: Gen, biome: number, no: number): number | null {
  const r = g.r, s = g.s, L = TIERS[biome], w = TIER_W, h = TIER_H, mx = w / 2, mz = h / 2; for (let i = 0; i < 500; i++) {
    const x = r.irange(5, g.W - w - 5), z = r.irange(5, g.H - h - 5); let ok = true; for (let b = z - 1; b <= z + h && ok; b++) for (let a = x - 1; a <= x + w; a++) if (!g.free(a, b)) { ok = false; break; } if (!ok) continue;
    const R = g.room('hinge', biome, { quiet: true }), S = new Site(g, R, x, z, r), [wm, fm, cm, ink] = r.pick(L.skin); R.style = 'tier'; S.skin(wm, fm, cm, CEIL);
    const inside = (a: number, b: number): boolean => a >= RING && a < RING + ACROSS && b >= RING && b < RING + LONG; const rank = (a: number, b: number): number => (inside(a, b) ? 2 : a < RING - 1 || b < RING - 1 || a > RING + ACROSS || b > RING + LONG ? 1 : 0); for (const k of [0, 1, 2]) for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (rank(a, b) === k) S.rect(a, b, 1, 1); // it is known by its first cell, and that should be one where nothing stands
    for (const c of R.cells) for (let d = 0; d < 4; d++) { const a = g.X(c) + DX[d], b = g.Z(c) + DZ[d]; setEdge(s, g.X(c), g.Z(c), d, isOpen(s, a, b) && s.room[g.c(a, b)] === R.id ? E_OPEN : E_WALL); }
    const D = new Walls(S), sky = isSky(cm), ways = r.shuffle([0, 1, 2, 3]).slice(0, r.irange(2, 3)); for (const d of ways) { const len = d & 1 ? h : w, n = !sky && !(L.wide && r.chance(0.5)) ? 1 : 2, l: number[] = []; for (let t = 1; t + n < len; t++) if (d !== 2 || t + n <= 5 || t > 9) l.push(t); const t = r.pick(l); S.port(d & 1 ? (d === 1 ? w - 1 : 0) : t, d & 1 ? t : d === 2 ? h - 1 : 0, d, n === 1 ? E_DOOR : sky ? E_OPEN : E_WIDE, n); D.door(d, t, n); }
    opening(S, RING, RING, ACROSS, LONG, FLOOR, M.nothing); S.mark(RING - 1, RING - 1, ACROSS + 2, LONG + 2); s.deep!.chain = s.deep!.tier = true;
    const W = ACROSS * CELL, E = LONG * CELL, low = FLOOR / 100, b = 0.06 / CELL; S.at('shaftend', mx, mz, 0, { w: W, l: E }, { y: 0.003 }); S.at('shaftend', mx, mz, 0, { up: 1, w: W, l: E }, { y: HIGH - 0.002 });
    S.at('tieredge', mx, mz, 0, { a: biome, fm }, { y: low }); S.at('flight', mx - 3.3 / CELL, mz, 0, { a: biome, fm }, { y: low }); S.at('tierlamp', mx, mz, 0, { a: biome }, { y: low });
    S.at('balustrade', mx, RING - b, 180, { a: biome }); S.at('balustrade', mx, RING + LONG + b, 0, { a: biome, s: 1 }); S.at('balustrade', RING - b, mz, 90, { a: biome, s: 2 }); S.at('balustrade', RING + ACROSS + b, mz, 270, { a: biome, s: 2 });
    D.use({ d: 2, i: 6, n: 3 }, 0); S.wall(7, h - 1, 2, 'rowsign', { t: String(no), h: 1.05, c: ink ?? L.ink });
    const [type, I, col] = L.light; if (type === 'skyglow' || isDay(cm)) S.lights('skyglow', 3, 3, 1, 1, SKY, 0, inside); else S.lights(type, 3, 3, 1, 1, I, 0, inside, col);
    L.put(D); for (const c of R.cells) s.frozen[c] = 1; return R.id;
  } return null;
}
