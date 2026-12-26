/**
 * WHAT IS IN THE MACHINE (props_vend.ts, game/vend.ts). Nobody ever gets to this place, and there is no way in or out. It is nothing but rooms, the ones they know and a few
 * they do not know yet, side by side and well apart, each of them as it is at the moment. The wall one would look through is not there, and behind their doors it is black.
 */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { CELL, E_OPEN, E_WALL, HALF, Sheet, isOpen, propHash, setEdge } from '../world/sheet.ts';
import { ATTRACTORS } from './attractors.ts';
import { Gen } from './gen.ts';
import { info, steep, type SheetSpec } from './make.ts';

/** a landmark room, as Director knows it */
export type Ware = NonNullable<SheetSpec['attractor']> & { seed: number };
/**
 * What can be in there. front: which of its walls is not there (0 to 3 = north, east, south, west). fell: towards which one everything in it lies once it has come down.
 * t: what is printed on the carton, two lines
 */
export const WARES: Record<string, { front: number; fell: number; t: [string, string]; c: number }> = {
  dog: { front: 2, fell: 3, t: ['1 DOG', 'MAY CONTAIN CARPET'], c: 0xb9973f }, waiting: { front: 2, fell: 0, t: ['WAITING ROOM', 'SERVES 24'], c: 0x5d8f7c }, lamp: { front: 2, fell: 0, t: ['STREET LAMP', 'SUGAR FREE'], c: 0x6d7276 },
  house: { front: 2, fell: 0, t: ['HOUSE', 'JUST ADD FAMILY'], c: 0x9a5a48 }, dinner: { front: 2, fell: 2, t: ['DINNER', 'READY IN 0 MINUTES'], c: 0x8a6a48 }, bed: { front: 2, fell: 3, t: ['BED', 'SLEEPS 1'], c: 0x8c2a30 },
  birthday: { front: 2, fell: 0, t: ['BIRTHDAY', 'BEST BEFORE: TODAY'], c: 0xc98a9a }, tv: { front: 2, fell: 2, t: ['TELEVISION', 'BATTERIES INCLUDED'], c: 0x3d5a80 }, swings: { front: 2, fell: 0, t: ['PLAYGROUND', 'AGES 4 TO 4'], c: 0x4f9f8c },
  car: { front: 2, fell: 0, t: ['CAR', 'ROAD SOLD SEPARATELY'], c: 0x2f3a5a }, desk: { front: 2, fell: 0, t: ['OFFICE', 'SERVING SUGGESTION'], c: 0x7f8c99 }, garden: { front: 2, fell: 2, t: ['GARDEN', 'KEEP OUT OF THE SUN'], c: 0x5f8a3f },
  school: { front: 2, fell: 0, t: ['SCHOOL', '30 PORTIONS'], c: 0xc2a24a }, window: { front: 2, fell: 0, t: ['SHOP WINDOW', 'NOTHING INSIDE'], c: 0xc07f8a }, booth: { front: 2, fell: 0, t: ['TICKET BOOTH', 'PAY BEFORE OPENING'], c: 0xc79a2a },
  elephant: { front: 2, fell: 0, t: ['ELEPHANT', 'FAMILY SIZE'], c: 0x5a6f8f }, parts: { front: 2, fell: 3, t: ['FURNITURE', 'MAY CONTAIN HANDS'], c: 0x7a4a34 }, board: { front: 2, fell: 0, t: ['BOARD MEETING', 'NO ADDED DECISIONS'], c: 0x6a4030 },
};
/** how many of them stand next to each other here, and what there is between them (cells) */
const ROW = 4, GAP = 4;

export function stockSheet(spec: SheetSpec): Sheet {
  const l = spec.stock!, size = l.map((q) => { const d = ATTRACTORS[q.id]; return { w: d.w, h: d.h }; }), at: [number, number][] = []; let W = 0, H = 2;
  for (let i = 0; i < l.length; i += ROW) { let x = 2, h = 0; for (let k = i; k < Math.min(l.length, i + ROW); k++) { at.push([x, H]); x += size[k].w + GAP; h = Math.max(h, size[k].h); } W = Math.max(W, x); H += h + GAP; }
  const g = new Gen(W, H, spec.seed), s = g.s; s.tags.biome = spec.biome; s.tags.seed = spec.seed; s.tags.stock = l.length;
  l.forEach((q, i) => {
    const def = ATTRACTORS[q.id], [x, z] = at[i], R = g.room('attractor', def.biome, { quiet: true }), n0 = s.props.length, r0 = g.rooms.length, p0 = g.ports.length, f0 = g.after.length, d = WARES[q.id]?.front ?? 2;
    g.hung = q.hung ?? 0; g.held = q.held ?? null; def.build(g, R, x, z, q.turned ? (q.rev >= 1000 ? q.rev - 1000 : q.rev + 1000) : q.rev, new RNG(hashInts(q.seed, 5))); for (const f of g.after.splice(f0)) f();
    const own = g.rooms.slice(r0 - 1), front = R.cells.filter((c) => !isOpen(s, g.X(c) + DX[d], g.Z(c) + DZ[d]) && (d & 1 ? (d === 1 ? g.X(c) === x + def.w - 1 : g.X(c) === x) : d === 2 ? g.Z(c) === z + def.h - 1 : g.Z(c) === z));
    if (q.dye) for (const Q of own) { Q.dye = q.dye; for (const c of Q.cells) s.dye[c] = q.dye; }
    // behind its doors there is nothing but black cloth
    const ports = g.ports.splice(p0), cut = new Set(front), away = (c: number, k: number): boolean => k === d && cut.has(c); let N: ReturnType<Gen['room']> | null = null;
    for (const p of ports) { const c = g.c(p.x, p.z), X = p.x + DX[p.d], Z = p.z + DZ[p.d]; if (away(c, p.d) || isOpen(s, X, Z)) continue; const e = (p.d & 1 ? s.eW[p.z * (W + 1) + p.x + +(p.d === 1)] : s.eN[(p.z + +(p.d === 2)) * W + p.x]); N ??= g.room('room', def.biome, { quiet: true, wm: M.blackout, fm: M.blackout, cm: M.blackout, ceil: R.ceil, floor: R.floor }); if (!g.open(N, X, Z)) continue; const k = g.c(X, Z); s.floorH[k] = s.floorH[c]; s.ceilH[k] = s.floorH[c] + R.ceil; setEdge(s, p.x, p.z, p.d, e); }
    for (const Q of N ? [...own, N] : own) for (const c of Q.cells) for (let k = 0; k < 4; k++) if (!isOpen(s, g.X(c) + DX[k], g.Z(c) + DZ[k])) setEdge(s, g.X(c), g.Z(c), k, E_WALL);
    // and what hung on the wall that is not there does not hang there
    const X0 = x * CELL, Z0 = z * CELL, off = (px: number, pz: number): number => (d === 2 ? Z0 + def.h * CELL - pz : d === 0 ? pz - Z0 : d === 1 ? X0 + def.w * CELL - px : px - X0);
    s.props = [...s.props.slice(0, n0), ...s.props.slice(n0).filter((p) => !(off(p.x, p.z) < HALF + 0.1 && Math.cos(((p.yaw - d * 90 - 180) * Math.PI) / 180) > 0.7))];
    for (const c of front) { const X = g.X(c) + DX[d], Z = g.Z(c) + DZ[d]; if (!g.open(R, X, Z)) continue; const k = g.c(X, Z); s.floorH[k] = s.floorH[c]; s.ceilH[k] = s.ceilH[c]; s.fMat[k] = s.cMat[k] = s.wMat[k] = M.nothing; s.ident[k] = 1; setEdge(s, g.X(c), g.Z(c), d, E_OPEN); }
    for (const c of front) { const X = g.X(c) + DX[d], Z = g.Z(c) + DZ[d]; for (let k = 0; k < 4; k++) if (!isOpen(s, X + DX[k], Z + DZ[k])) setEdge(s, X, Z, k, E_WALL); }
  });
  for (const p of s.props) { p.fixed = true; p.p = { ...p.p, lo: 1 }; p.id = propHash(p.type, p.seed, p.p); }
  steep(s); for (const Q of g.rooms) if (Q.cells.length) s.rooms.push(info(g, Q)); s.spawn = { x: (at[0][0] + 1.5) * CELL, z: (at[0][1] + 1.5) * CELL, yaw: 0 }; return s;
}
