/** Putting up the staircase that goes round, see world/spiral.ts */
import { DX, DZ } from '../core/iso.ts';
import { CELL, E_DOOR, E_OPEN, E_WALL, E_WIDE, Sheet, addProp, isOpen, setEdge } from '../world/sheet.ts';
import { isSky } from '../world/mats.ts';
import { REACH, RISE, STEPS, Spiral, THICK, TURN, WALL, inShaft } from '../world/spiral.ts';
import type { Gen } from './gen.ts';

/** turns above a ceiling, or below a floor. With one less there would not be a full turn left on which nothing but the shaft is in sight */
export const TURNS = 3;
/** where the lamp in it is, everywhere */
const LAMP = 10;
/** through the ceiling at `rim`, up from a floor at `bed`. The last step below the ceiling lies in the hole, level with it */
export const upFrom = (x: number, z: number, k: number, rim: number, bed: number): Spiral => { const y = rim - RISE * (STEPS - 1); return { x, z, k, y, rim, up: true, low: Math.ceil((bed + 1 - y) / RISE), high: STEPS * (TURNS + 1) - 1 }; };
/** through the floor at `rim`: its highest step is level with that */
export const downFrom = (x: number, z: number, k: number, rim: number): Spiral => ({ x, z, k, y: rim - RISE * (STEPS - 1), rim, up: false, low: -STEPS * (TURNS - 1), high: STEPS - 1 });

/** everything there is of it in this place, and the height of the cells it is in. bed: what it stands on */
export function putUp(s: Sheet, q: Spiral, ident: boolean, bed = 0, sun: Record<string, number> = {}): void {
  s.spiral = q; for (let c = 0; c < s.open.length; c++) if (inShaft(s, c)) { if (q.up) s.ceilH[c] = q.y + RISE * q.high + 10; else s.floorH[c] = q.y + RISE * q.low - THICK - 10; if (ident) s.ident[c] = 1; }
  const put = (t: string, n: number, p: Record<string, number> = {}): void => { addProp(s, t, q.x * CELL, (q.y + TURN * n) / 100, q.z * CELL, 90 * q.k, p, { ident }); }, rim = q.rim - q.y;
  for (let n = q.up ? 1 : q.low / STEPS; n <= (q.up ? TURNS : 0); n++) { put('windsteps', n); if (q.up || n < 0) { put('windcore', n); put('windwall', n, { lamp: LAMP }); } else { put('windcore', n, { y1: rim + WALL * 100 }); put('windwall', n, { sill: rim, lamp: LAMP }); for (const t of ['windwell', 'windkerb']) addProp(s, t, q.x * CELL, q.rim / 100, q.z * CELL, 90 * q.k, {}, { ident }); } }
  if (q.up) { const o = { a: q.low, n: STEPS - q.low }; put('windsteps', 0, { ...o, open: 1 }); put('windcore', 0, { ...o, ...sun, y0: bed - q.y, gap: 0.15 }); put('windwall', 0, { lo: rim }); }
}

/** A room with a round hole in its floor, out of which that staircase comes. Nothing else is in it. Returns its number */
export function layHead(g: Gen, biome: number): number | null {
  const r = g.r, s = g.s; for (let i = 0; i < 500; i++) {
    const w = r.irange(9, 12), h = r.irange(9, 11), x = r.irange(5, g.W - w - 5), z = r.irange(5, g.H - h - 5); let ok = true; for (let b = z - 1; b <= z + h && ok; b++) for (let a = x - 1; a <= x + w; a++) if (!g.free(a, b)) { ok = false; break; } if (!ok) continue;
    const R = g.room('hinge', biome, { quiet: true }), qx = x + r.irange(4, w - 4), qz = z + r.irange(4, h - 4), shaft = (c: number): boolean => { const a = g.X(c) - qx, b = g.Z(c) - qz; return a >= -REACH && a < REACH && b >= -REACH && b < REACH; }; R.style = 'head'; if (R.ceil < 270) R.ceil = 270;
    for (const inner of [false, true]) for (let b = z; b < z + h; b++) for (let a = x; a < x + w; a++) if (shaft(g.c(a, b)) === inner) g.open(R, a, b); // it is known by its first cell, and that should be one to stand on
    for (const c of R.cells) for (let d = 0; d < 4; d++) { const a = g.X(c) + DX[d], b = g.Z(c) + DZ[d]; setEdge(s, g.X(c), g.Z(c), d, isOpen(s, a, b) && s.room[g.c(a, b)] === R.id ? E_OPEN : E_WALL); }
    const sky = isSky(R.cm); for (const d of r.shuffle([0, 1, 2, 3]).slice(0, r.irange(2, 3))) { const long = d & 1 ? h : w, n = r.chance(0.3) && !sky ? 1 : r.irange(2, 3), t = r.irange(1, long - 1 - n), k = n === 1 ? E_DOOR : sky || r.chance(0.6) ? E_OPEN : E_WIDE; for (let j = t; j < t + n; j++) { const a = d & 1 ? (d === 1 ? x + w - 1 : x) : x + j, b = d & 1 ? z + j : d === 2 ? z + h - 1 : z; setEdge(s, a, b, d, k); g.ports.push({ x: a, z: b, d, room: R.id }); } }
    g.lights(R); putUp(s, downFrom(qx, qz, r.int(4), 0), false); for (const c of R.cells) s.frozen[c] = 1; return R.id;
  } return null;
}
