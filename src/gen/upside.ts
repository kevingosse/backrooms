/**
 * WHERE ONE WALKS ON THE CEILING. A large room with a level ceiling, and corridors that look the same upside down (world/upside.ts) which open into it as high up as they can: what is overhead in them lies on a level
 * with what is overhead in the room. The other end of each is an upper floor with stairs down from it, and from the first of these floors one comes in.
 *
 * All of it stands the right way up here, as everywhere else. It is only those who walk through that are turned over, see game/upside.ts.
 */
import { DX, DZ, type Iso, isoCX, isoCZ } from '../core/iso.ts';
import { M } from '../world/mats.ts';
import { DEEP, FROM, LONG, TO, Twist, Upside, cellOf, within } from '../world/upside.ts';
import { E_DOOR, E_OPEN, E_TALL, E_WALL, E_WIDE, getEdge, isOpen, setEdge } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STORAGE, STREET, STUDIO, UTILITY, WEATHER } from './biomes.ts';
import type { Gen, Room } from './gen.ts';
import { type Hall, openHall, tunnels } from './halls.ts';

/** Which rooms can be walked on from above? Those with a ceiling that is level and in one piece */
export const plain = (h: Pick<Hall, 'kind' | 'roof' | 'arch' | 'low'> & { ceil: number }): boolean => !h.roof && !h.arch && !h.low && h.ceil >= 270 && h.kind !== 'sun' && h.kind !== 'takes' && h.kind !== 'stage' && headroom(h.ceil) !== null;
/** How high the corridor is under a ceiling of that height (cm). Stairs have to fit under it, and nobody may get up there without them */
export function headroom(ceil: number): number | null {
  for (const h of [240, 236, 244, 232, 248, 235, 245, 228, 252, 230, 250]) { const f = ceil - h; for (let k = 1; f >= 42 && k < 9; k++) if (f % k === 0 && f / k >= 40 && f / k <= 72) return h; } return null;
}
/** what the walls are made of, and what is underfoot and overhead. It must not shine */
const LOOKS: Record<number, [number, number]> = {
  [LOBBY]: [M.wpYellow, M.carpetY], [OFFICE]: [M.paintWhite, M.carpetTile], [POOLS]: [M.paintTeal, M.paving], [HOTEL]: [M.damaskRed, M.hotelCarpet], [UTILITY]: [M.concWall, M.concCeil], [CLINIC]: [M.paintGrey, M.carpetTileG],
  [MALL]: [M.paintPink, M.carpetTileB], [PARKING]: [M.concWall, M.asphalt], [SCHOOL]: [M.paintSand, M.downFloor], [STREET]: [M.brickWall, M.paving], [NIGHT]: [M.brickWall, M.paving], [AIRPORT]: [M.airWall, M.airCarpet],
  [METRO]: [M.metroCeil, M.platEdge], [CINEMA]: [M.cineHall, M.cineCarpet], [STUDIO]: [M.backBrick, M.dryFloor], [MUSEUM]: [M.galWall, M.downFloor], [WEATHER]: [M.paintBlue, M.carpetTileG], [STORAGE]: [M.paintGrey, M.dryFloor],
};
/** the areas that have such rooms */
export const OVER = Object.keys(LOOKS).map(Number);

/** everything there is of it except what is on its walls. Nothing, if there is no space */
export function layUpside(g: Gen, biome: number, want?: string[]): Upside | null {
  const s = g.s, r = g.r, V = openHall(g, biome, want, plain, (x, z, w, h) => [z - 2, g.W - 2 - x - w, g.H - 2 - z - h, x - 2].filter((n) => n >= DEEP + 5).length > 1); if (!V) return null;
  tunnels(g, V); const high = headroom(V.ceil)!, floor = V.floor + V.ceil - high, U: Upside = { hall: V.id, ceil: V.floor + V.ceil, ways: [] }, [x0, z0, x1, z1] = g.bounds(V), mouths: [number, number][] = [];
  const inside = (x: number, z: number): boolean => isOpen(s, x, z) && s.room[g.c(x, z)] === V.id && s.ceilH[g.c(x, z)] === U.ceil;
  for (let i = 0; i < 2; i++) {
    const all: [Twist, number][] = [];
    for (let d = 0; d < 4; d++) for (const e of [(d + 1) & 3, (d + 3) & 3]) for (let t = 1; t < (d & 1 ? z1 - z0 : x1 - x0) - 1; t++) {
      const u = DX[e] + DZ[e] > 0 ? t : t + 1, q: Twist = { x: d & 1 ? (d === 1 ? x1 + 1 : x0 - 1) : x0 + u, z: d & 1 ? z0 + u : d === 2 ? z1 + 1 : z0 - 1, d, e, room: 0, floor, high }; let ok = true;
      for (let a = 0; a < FROM && ok; a++) { const [x, z] = cellOf(q, a, -1); ok = inside(x, z); }
      for (let a = 0; a < LONG && ok; a++) for (let b = 0; b < DEEP && ok; b++) if (within(a, b)) { const [x, z] = cellOf(q, a, b); ok = g.free(x, z); }
      for (let a = TO - 1; a < LONG && ok; a++) for (let b = DEEP; b < DEEP + 3 && ok; b++) { const [x, z] = cellOf(q, a, b); ok = g.free(x, z); } if (!ok) continue;
      const [mx, mz] = cellOf(q, 0, 0), far = mouths.reduce((m, [x, z]) => Math.min(m, Math.hypot(x - mx, z - mz)), 99); if (far < 10) continue;
      all.push([q, (1 + Math.min(t, (d & 1 ? z1 - z0 : x1 - x0) - t)) * (mouths.length ? far : 1)]); // not in a corner, and the second one not next to the first
    }
    if (!all.length) break; const q = r.weighted(all), [wm, fm] = LOOKS[biome], R = g.room('hinge', biome, { quiet: true, sealed: true, floor, ceil: high, wm, fm, cm: fm }); q.room = R.id; R.style = 'twist';
    for (const [a0, a1, b0, b1] of [[FROM, TO, 2, 4], [0, FROM, 0, DEEP], [TO, LONG, 0, DEEP]]) for (let a = a0; a < a1; a++) for (let b = b0; b < b1; b++) { const [x, z] = cellOf(q, a, b); g.open(R, x, z); }
    for (const c of R.cells) for (let k = 0; k < 4; k++) { const a = g.X(c) + DX[k], b = g.Z(c) + DZ[k]; setEdge(s, g.X(c), g.Z(c), k, isOpen(s, a, b) && s.room[g.c(a, b)] === R.id ? E_OPEN : E_WALL); }
    for (let a = 0; a < FROM; a++) { const [x, z] = cellOf(q, a, 0); setEdge(s, x, z, (q.d + 2) & 3, E_TALL); }
    for (let a = TO; a < LONG; a++) { const [x, z] = cellOf(q, a, DEEP - 1); setEdge(s, x, z, q.d, E_TALL); g.ports.push({ x, z, d: q.d, room: R.id }); }
    for (const c of R.cells) s.frozen[c] = 1; mouths.push(cellOf(q, 0, 0)); U.ways.push(q);
    V.clear ??= new Set(); for (let a = -1; a <= FROM; a++) for (let b = -1; b >= -3; b--) { const [x, z] = cellOf(q, a, b); if (inside(x, z)) V.clear.add(g.c(x, z)); } // nothing tall right in front of it
  }
  return U.ways.length ? U : null;
}

/** where the mouth of the corridor they come through should be: somewhere in front of the first of these. x, z, d: its last cell and which way it leads out of it, before it is put anywhere */
export function inFrontOf(g: Gen, q: Twist, p: { x: number; z: number; d: number }): Iso {
  const r = g.r, k = r.int(4), d = (p.d + k) & 3, [x, z] = cellOf(q, r.irange(TO - 5, LONG + 4), DEEP + r.irange(0, 5)), T: Iso = { k, tx: 0, tz: 0 }; T.tx = x - DX[d] - isoCX(T, p.x, p.z); T.tz = z - DZ[d] - isoCZ(T, p.x, p.z); return T;
}
/** The floor at the upper end of it, from which stairs lead down. from: the cell in front of the corridor they come through, if this is where that ends. False if there is something in between */
export function landing(g: Gen, biome: number, q: Twist, from?: [number, number]): boolean {
  const r = g.r, s = g.s, N = g.room('nextdoor', biome, { floor: q.floor }), at = [cellOf(q, TO, DEEP), cellOf(q, TO + 1, DEEP), ...(from ? [from] : [cellOf(q, TO + r.irange(-1, 2), DEEP + r.irange(2, 3))])], xs = at.map((p) => p[0]), zs = at.map((p) => p[1]), e = (): number => r.irange(0, 2);
  const x0 = Math.max(2, Math.min(...xs) - e()), z0 = Math.max(2, Math.min(...zs) - e()), x1 = Math.min(g.W - 3, Math.max(...xs) + e()), z1 = Math.min(g.H - 3, Math.max(...zs) + e());
  if (at.some(([x, z]) => !g.free(x, z))) return false; g.fillRect(N, [x0, z0, x1, z1]);
  // can one get from one to the other?
  const seen = new Set<number>([g.c(...at[0])]); for (const c of seen) for (let d = 0; d < 4; d++) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (isOpen(s, x, z) && s.room[g.c(x, z)] === N.id && getEdge(s, g.X(c), g.Z(c), d) === E_OPEN) seen.add(g.c(x, z)); }
  return at.every(([x, z]) => seen.has(g.c(x, z)));
}
/** Nothing that leads out of the hall may reach up to its ceiling, or those who walk on that could not see why they cannot get through */
export function lintels(g: Gen, u: Upside): void {
  const s = g.s, V = g.rooms[u.hall - 1]; for (const R of g.rooms) if (R === V || R.hall === V.hall) for (const c of R.cells) for (let d = 0; d < 4; d++) {
    const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (!isOpen(s, x, z)) continue; const n = g.c(x, z), Q = g.rooms[s.room[n] - 1], k = getEdge(s, g.X(c), g.Z(c), d); if (Q === V || Q.hall || Q.style === 'twist' || k === E_WALL) continue;
    const top = Math.min(s.ceilH[c], s.ceilH[n]); if (top <= u.ceil - 45) continue; if (k === E_OPEN || k === E_TALL) setEdge(s, g.X(c), g.Z(c), d, u.ceil < 285 ? E_DOOR : E_WIDE);
  }
}
