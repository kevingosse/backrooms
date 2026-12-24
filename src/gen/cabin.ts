/**
 * A lift that works, and there is only one. Its cabin has walls all round as soon as its doors are shut, and so it can open them on any
 * place that has it: whoever is inside sees the same four boards, the same mirror and the same two doors, wherever they have been taken.
 *
 * In the plan of a place it is a room of two by two cells with a doorway in one of them, and a room in front of that doorway. The
 * doorway is real. That there are doors in it, and whether they are shut, is a matter of what is drawn, see game/lift.ts.
 */
import { DX, DZ, Iso, isoCX, isoCZ, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import type { RNG } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { CELL, E_DOOR, E_OPEN, E_WALL, HALF, Sheet, addProp, isOpen, propHash, setEdge } from '../world/sheet.ts';
import { BIOMES, OFFICE } from './biomes.ts';
import { unsteady } from './decor_beyond.ts';
import type { Gen } from './gen.ts';

export interface CabinStyle { /** the same number: the same lift */ key: number; /** on which side of the doors there is more wall, for somebody inside who looks at them: 1 right, -1 left */ side: number; fm: number }
export interface Cabin {
  style: CabinStyle; room: number; /** cells of the pattern -> cells of the sheet. In the pattern it stands in cells 0 and 1 both ways, and the doors are on the north side */ L: Iso;
  /** the cell with the doorway in it, and the way out through it */ door: number; d: number;
  /** the middle of the doorway (m), and of the cabin */ x: number; z: number; mx: number; mz: number;
}
/** how far it goes in front of the doors before there may be anything (cells) */
const DEEP = 3;

export const cabinStyle = (r: RNG): CabinStyle => ({ key: 1 + r.int(1 << 30), side: r.sign(), fm: r.pick([M.carpetDark, M.carpetRed]) });
/** from one of them to the same spot in the other */
export const across = (a: Cabin, b: Cabin): Iso => isoMul(b.L, isoInv(a.L));

/** find room for it, and for a room in front of it. Null when there is none */
export function layCabin(g: Gen, y: CabinStyle, biome: number): Cabin | null {
  const s = g.s, r = g.r, o = y.side > 0 ? 0 : 1; let L: Iso | null = null;
  for (let i = 0; i < 900 && !L; i++) {
    const T: Iso = { k: r.int(4), tx: 0, tz: 0 }; T.tx = r.irange(6, g.W - 7) - isoCX(T, 0, 0); T.tz = r.irange(6, g.H - 7) - isoCZ(T, 0, 0); let ok = true;
    for (let z = -DEEP - 1; z <= 2 && ok; z++) for (let x = -2; x <= 3; x++) { const X = isoCX(T, x, z), Z = isoCZ(T, x, z); if (!g.free(X, Z) || g.mouth(X, Z)) { ok = false; break; } }
    if (ok) L = T;
  }
  if (!L) return null; const T = L, at = (x: number, z: number): [number, number] => [isoCX(T, x, z), isoCZ(T, x, z)], d = T.k & 3, yaw = T.k * 90;
  const R = g.room('hinge', OFFICE, { quiet: true, wm: M.paintGrey, fm: y.fm, cm: M.paintWhite, ceil: 230 }); R.style = 'cabin';
  for (let z = 0; z < 2; z++) for (let x = 0; x < 2; x++) g.open(R, ...at(x, z));
  for (const c of R.cells) { for (let q = 0; q < 4; q++) { const x = g.X(c) + DX[q], z = g.Z(c) + DZ[q]; setEdge(s, g.X(c), g.Z(c), q, isOpen(s, x, z) && s.room[g.c(x, z)] === R.id ? E_OPEN : E_WALL); } s.frozen[c] = 1; }
  const [ex, ez] = at(o, 0), door = g.c(ex, ez); setEdge(s, ex, ez, d, E_DOOR);
  // one of the doors goes into the wall beside the cabin. What is behind that wall stays closed
  const [bx, bz] = at(o ? 2 : -1, 0); (g.rock ??= new Uint8Array(g.W * g.H))[g.c(bx, bz)] = 1;
  // the room it opens on. Right in front of it nothing stands, and the floor stays where it is
  const N = g.room('room', biome); for (let z = -1; z >= -DEEP; z--) for (let x = -1; x <= 2; x++) { const [X, Z] = at(x, z); g.open(N, X, Z); if (z >= -2) g.flat.add(g.c(X, Z)); }
  const q = r.weighted(BIOMES[biome].sizes), [nx, nz] = at(0, -2); g.fillRect(N, g.growRect(nx, nz, Math.max(4, r.irange(q[0], q[1])), Math.max(4, r.irange(q[2], q[3])), N.id));
  const P = (u: number, v: number): [number, number] => [isoPX(T, u, v) * CELL, isoPZ(T, u, v) * CELL], [mx, mz] = P(1, 1), [x, z] = P(o + 0.5, 0), H = HALF / CELL, put = (t: string, u: number, v: number, h: number, p: Record<string, number>): void => { const [a, b] = P(u, v); addProp(s, t, a, h, b, yaw, p, { seed: 7 }); };
  put('cabin', 1, 1, 0, { s: y.side }); put('mirror', 1, 2 - H - 0.004 / CELL, 1.6, { w: 2.08, h: 1.24, f: 0, near: 1 });
  put('cabindoor', o + 0.5, 0, 0, { s: 1 }); put('cabindoor', o + 0.5, 0, 0, { s: -1 }); put('cabinblind', o + 0.5, 0.05 / CELL, 0, {}); put('cabinframe', o + 0.5, -H, 0, {}); put('cabinsill', o + 0.5, -H, 0, { l: 0 });
  return { style: y, room: R.id, L: T, door, d, x, z, mx, mz };
}
/** what falls out of it when its doors open is light that comes and goes, and there is only one kind of that in a place. So it has to be asked for when everything else is there */
export function glow(s: Sheet): void { if (!s.cabin || s.props.some((p) => unsteady(p) || p.p.glim || p.type === 'fireplace' || p.type === 'filmscreen')) return; const p = s.props.find((q) => q.type === 'cabinsill')!; p.p = { ...p.p, l: 1 }; p.id = propHash(p.type, p.seed, p.p); }
/** the doors are shut: then there is a wall where they are, for everybody who looks, and for everybody who walks. Nothing that has been made of this place before knows about it */
export function shut(s: Sheet, on: boolean): void { const c = s.cabin; if (c) setEdge(s, c.door % s.w, (c.door / s.w) | 0, c.d, on ? E_WALL : E_DOOR); }
/** the two cells of the doorway: the one in the cabin, and the one in front of it */
export const inFront = (s: Sheet, c: Cabin): number => c.door + DX[c.d] + DZ[c.d] * s.w;
