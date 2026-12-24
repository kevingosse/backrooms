/**
 * A door that goes round and has four wings. There is only one of these as well, and it stands in the walls of many places.
 *
 * Whoever walks between two of its wings is shut in for a moment: a wing in front of them, a wing behind them, and the wall of the drum.
 * Whatever is on the other side of that wall can be anywhere then. So in the plan of a place there is only one side of it, the one that is
 * open. Its other side is always somewhere else.
 *
 * All there is inside comes in quarters that are alike, or in pieces of them. Turned by a quarter it is what it was, wherever it stands,
 * and so nobody can tell how far round they have been. What makes it turn is in game/rotor.ts.
 */
import { DX, DZ, Iso, isoCX, isoCZ, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import type { RNG } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { CELL, E_OPEN, E_WALL, E_WIDE, Sheet, addProp, getEdge, isOpen, setEdge } from '../world/sheet.ts';
import { BIOMES, OFFICE } from './biomes.ts';
import type { Gen, Room } from './gen.ts';
import { solid } from './solid.ts';

/** the same number: the same door */
export interface RotorStyle { key: number }
export interface Rotor {
  style: RotorStyle; room: number; /** the room it opens on */ front: number;
  /** cells of the pattern -> cells of the sheet. In the pattern it stands in cells 0 and 1 both ways, and it is open towards the north */ L: Iso; d: number;
  /** its middle (m), and how high its floor is (cm) */ x: number; z: number; y: number; /** the two of its cells that are behind the opening */ doors: number[];
}
/** how far it is from the middle to its wall (m), and where that wall ends on both sides of the opening (degrees from the middle of the opening). How far the wings reach, how thick they are, and how high it is in there */
export const ROTOR = { r: 1.1, gap: 36, wing: 1.096, thick: 0.044, high: 2.22 };
/** the wall of it is made of pieces that are so many degrees wide */
export const PIECE = 18;

export const rotorStyle = (r: RNG): RotorStyle => ({ key: 1 + r.int(1 << 30) });
/** from one of them to the other, and so many quarters further round (clockwise, seen from above) */
export const round = (a: Rotor, b: Rotor, k: number): Iso => { const q: Iso = { k: k & 3, tx: 0, tz: 0 }; q.tx = 1 - isoPX(q, 1, 1); q.tz = 1 - isoPZ(q, 1, 1); return { ...isoMul(isoMul(b.L, q), isoInv(a.L)), ty: b.y - a.y }; };
/** as long as nobody can look out of it there is a wall where it opens, for those who look and for those who walk */
export function seal(s: Sheet, on: boolean): void { const o = s.rotor; if (o) for (const c of o.doors) setEdge(s, c % s.w, (c / s.w) | 0, o.d, on ? E_WALL : E_WIDE); }

const DEEP = 3, OWN = [[0, 0], [1, 0], [0, 1], [1, 1]] as const;
/** laid so that one of the two cells in front of it is x, z, and that it opens towards d */
const lay = (x: number, z: number, d: number): Iso => { const T: Iso = { k: d, tx: 0, tz: 0 }; T.tx = x - isoCX(T, 0, -1); T.tz = z - isoCZ(T, 0, -1); return T; };
const cells = (g: Gen, T: Iso, l: readonly (readonly [number, number])[]): number[] => l.map(([x, z]) => g.c(isoCX(T, x, z), isoCZ(T, x, z)));
const fits = (g: Gen, T: Iso): boolean => OWN.every(([x, z]) => { const X = isoCX(T, x, z), Z = isoCZ(T, x, z); return g.free(X, Z) && !g.mouth(X, Z); });
/** what is right in front of it, and a little to both sides */
const FRONT = [[0, -1], [1, -1], [0, -2], [1, -2], [0, -3], [1, -3], [-1, -1], [2, -1]] as const;

/** Along the walls of a hall: where there would be room for it. Nothing else is built there until it has been decided. The hall has no furniture yet, and no water in it */
export function keep(g: Gen, R: Room): Iso[] {
  const all: Iso[] = [], out: Iso[] = [], own = new Set(R.cells.filter((c) => !g.s.frozen[c])), used = new Set<number>(), rock = (g.rock ??= new Uint8Array(g.W * g.H));
  for (const c of own) for (let d = 0; d < 4; d++) { const T = lay(g.X(c), g.Z(c), d); if (fits(g, T) && cells(g, T, FRONT).every((q) => own.has(q))) all.push(T); }
  for (const T of g.r.shuffle(all)) { const l = cells(g, T, OWN); if (l.some((c) => used.has(c))) continue; for (const c of l) { used.add(c); rock[c] = 1; } out.push(T); if (out.length > 13) break; }
  return out;
}

/** now it has. One looks a long way from there, and there is nothing in front of it. Null: in this hall there is no such place */
function choose(g: Gen, R: Room, l: Iso[]): Iso | null {
  const s = g.s, bl = solid(s, s.props), level = (c: number): boolean => s.open[c] === 1 && s.room[c] === R.id && !s.frozen[c] && !s.wet[c] && !s.tilt[c] && s.floorH[c] === R.floor && s.ceilH[c] - s.floorH[c] >= 250; let best: Iso | null = null, bs = -1e9;
  for (const T of l) {
    const at = cells(g, T, FRONT), way = (x: number, z: number, e: number): boolean => { const X = isoCX(T, x, z), Z = isoCZ(T, x, z), d = (e + T.k) & 3; return isOpen(s, X, Z) && isOpen(s, X + DX[d], Z + DZ[d]) && getEdge(s, X, Z, d) === E_OPEN; };
    if (!at.every(level) || at.slice(0, 6).some((c) => bl[c] & 1) || ![-1, -2, -3].every((z) => way(0, z, 1)) || ![0, 1].every((x) => way(x, -1, 0) && way(x, -2, 0)) || !way(0, -1, 3) || !way(1, -1, 1)) continue;
    let far = 0; for (const x of [-1, 0, 1, 2]) for (let z = -1; z > -22 && way(x, z, 0); z--) far++;
    const q = Math.min(far, 60) / 10 + g.r.next() * 3; if (q > bs) { bs = q; best = T; }
  }
  return best;
}

/** hall: one of these places in it, or else a room of its own. Null when there is no room for it */
export function layRotor(g: Gen, y: RotorStyle, biome: number, hall: Room | null = null, l: Iso[] = []): Rotor | null {
  const s = g.s, r = g.r; let T = hall ? choose(g, hall, l) : null, N = hall;
  if (!hall) {
    for (let i = 0; i < 900 && !T; i++) {
      const q: Iso = { k: r.int(4), tx: 0, tz: 0 }; q.tx = r.irange(5, g.W - 6) - isoCX(q, 0, 0); q.tz = r.irange(5, g.H - 6) - isoCZ(q, 0, 0); let ok = fits(g, q);
      for (let z = -1; z >= -DEEP - 1 && ok; z--) for (let x = -1; x <= 2 && ok; x++) { const X = isoCX(q, x, z), Z = isoCZ(q, x, z); ok = g.free(X, Z) && !g.mouth(X, Z); }
      if (ok) T = q;
    }
    if (!T) return null; N = g.room('room', biome); N.ceil = Math.max(N.ceil, 260); const L = T; for (let z = -1; z >= -DEEP; z--) for (let x = -1; x <= 2; x++) g.open(N, isoCX(L, x, z), isoCZ(L, x, z));
    const q = r.weighted(BIOMES[biome].sizes), b = L.k & 1, a = Math.max(6, r.irange(q[0], q[1])), e = Math.max(6, r.irange(q[2], q[3])); g.fillRect(N, g.growRect(isoCX(L, 0, -2), isoCZ(L, 0, -2), b ? e : a, b ? a : e, N.id));
  }
  if (!T || !N) return null; const L = T, d = L.k & 3, at = cells(g, L, OWN), doors = at.slice(0, 2);
  const R = g.room('hinge', OFFICE, { quiet: true, wm: M.woodPanel, fm: M.carpetDark, cm: M.paintWhite, ceil: 240, floor: N.floor }); R.style = 'drum';
  for (const c of at) g.open(R, g.X(c), g.Z(c)); if (R.cells.length < 4) return null;
  for (const c of at) { for (let q = 0; q < 4; q++) setEdge(s, g.X(c), g.Z(c), q, at.includes(c + DX[q] + DZ[q] * g.W) ? E_OPEN : E_WALL); s.frozen[c] = 1; }
  for (const c of doors) setEdge(s, g.X(c), g.Z(c), d, E_WIDE); g.join(R.id, N.id);
  N.clear = new Set(N.clear ?? []); for (const c of cells(g, L, FRONT)) { N.clear.add(c); g.flat.add(c); }
  const x = isoPX(L, 1, 1) * CELL, z = isoPZ(L, 1, 1) * CELL, put = (t: string, yaw: number, n: number, step: number): void => { for (let i = 0; i < n; i++) addProp(s, t, x, N!.floor / 100, z, (d * 90 + yaw + i * step) % 360, {}, { seed: 7 }).fixed = true; };
  put('rotorfront', 0, 1, 0); put('rotorwall', ROTOR.gap + PIECE / 2, (360 - 2 * ROTOR.gap) / PIECE, PIECE); put('rotorfloor', 0, 4, 90); put('rotortop', 0, 4, 90); put('rotorwing', 45, 4, 90);
  return { style: y, room: R.id, front: N.id, L, d, x, z, y: N.floor, doors };
}
