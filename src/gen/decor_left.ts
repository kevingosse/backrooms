/** Where somebody could have been until a moment ago, see game/left.ts */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { isSky } from '../world/mats.ts';
import { CELL, E_DOOR, E_WIDE, getEdge } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import type { Deco } from './decor.ts';
import { floor } from './decor_told.ts';
import type { Room } from './gen.ts';
import type { SheetSpec } from './make.ts';

/** how likely it is that something round lies on the floor, and what: 0 the lid of a pan, 1 from a wheel, 2 from a tin of film */
const DROPPED: Record<number, readonly [number, number]> = {
  [LOBBY]: [0.16, 0], [OFFICE]: [0.1, 0], [HOTEL]: [0.2, 0], [UTILITY]: [0.24, 1], [CLINIC]: [0.14, 0], [HOME]: [0.6, 0], [MALL]: [0.14, 0], [PARKING]: [0.55, 1], [SCHOOL]: [0.16, 0], [STREET]: [0.36, 1], [NIGHT]: [0.3, 1], [AIRPORT]: [0.1, 1], [METRO]: [0.14, 2], [CINEMA]: [0.5, 2], [STUDIO]: [0.45, 2], [WEATHER]: [0.12, 1], [STORAGE]: [0.34, 1],
};
export function dropped(D: Deco, plain: Room[], spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 961, spec.biome)), w = DROPPED[spec.biome]; if (spec.start || !w || !r.chance(w[0])) return;
  // a lid is dropped where there is a pan
  const stove = new Set(s.props.filter((p) => p.type === 'stove').map((p) => s.room[g.c(Math.floor(p.x / 1.2), Math.floor(p.z / 1.2))])), l = r.shuffle(plain.filter((R) => R.kind !== 'set')); if (w[1] === 0) l.sort((a, b) => +stove.has(b.id) - +stove.has(a.id));
  for (const R of l.slice(0, 8)) { const c = floor(D, R, 1, 1); if (c < 0 || (isSky(s.cMat[c]) && spec.biome !== STREET && spec.biome !== NIGHT)) continue; D.taken[c] = Math.max(D.taken[c], 1); D.stand(c, 'spinner', r.int(360), { k: w[1] }, { dx: r.range(-0.2, 0.2), dz: r.range(-0.2, 0.2) }); return; }
}
/** how likely it is that there are doors that swing both ways, how many at most, and what they look like: which kind, which colours, and the frame */
const SWING: Record<number, readonly [number, number, number, readonly number[], number]> = {
  [CLINIC]: [0.62, 3, 0, [0x8fa79b, 0xb8bfae, 0x9db3bd], 0x6d726f], [SCHOOL]: [0.5, 2, 1, [0xd8a068, 0xc98f58], 0x5a6a60], [CINEMA]: [0.42, 2, 2, [0x7a1c22, 0x26345a], 0x2a2422], [MALL]: [0.34, 2, 3, [0x8f9698, 0xb3a98c], 0x55595b], [STUDIO]: [0.34, 2, 3, [0x3c4348, 0x6b5a34], 0x24272a], [HOTEL]: [0.28, 2, 1, [0x9a5f38, 0xb77c48], 0x3a241a],
  [UTILITY]: [0.26, 1, 3, [0x7f8a80, 0x8d8468], 0x4b504e], [OFFICE]: [0.2, 1, 0, [0xa9aca6, 0x8c97a0], 0x5d6163], [AIRPORT]: [0.24, 2, 3, [0xa9aeb0], 0x5d6163], [PARKING]: [0.22, 1, 3, [0x8a8f86, 0xb09a4a], 0x44484a], [POOLS]: [0.16, 1, 0, [0xc9d4cf, 0x9cc0c4], 0x8b9896], [METRO]: [0.18, 1, 3, [0x5f7f74, 0x8d9294], 0x3f4648], [MUSEUM]: [0.16, 1, 1, [0xe0b882], 0xd9d6cc], [WEATHER]: [0.4, 3, 3, [0xb4bbbb, 0x9fb0b4], 0x4d5558], [LOBBY]: [0.14, 1, 0, [0xc9bd8f], 0x8d8462],
};
/** they need room on both sides, and nothing may stand or hang where they swing */
export function swinging(D: Deco, plain: Room[], spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 967, spec.biome)), w = SWING[spec.biome], own = new Set(plain.map((R) => R.id)); if (spec.start || !w || !(spec.swing ?? r.chance(w[0]))) return;
  const ok = (c: number): boolean => s.open[c] === 1 && own.has(s.room[c]) && !s.frozen[c] && !s.tilt[c] && !s.wet[c] && D.taken[c] < 2, kind = (c: number, d: number): number => getEdge(s, g.X(c), g.Z(c), d), here = (c: number, d: number): boolean => { const n = c + DX[d] + DZ[d] * g.W, e = kind(c, d); return (e === E_DOOR || e === E_WIDE) && ok(c) && ok(n) && s.room[c] !== s.room[n] && s.floorH[c] === s.floorH[n] && Math.min(s.ceilH[c], s.ceilH[n]) - s.floorH[c] >= 225; };
  const l: [number, number, number][] = []; for (let c = 0; c < s.open.length; c++) for (const d of [1, 2]) { if (!here(c, d)) continue; const u = d === 1 ? g.W : 1, e = kind(c, d); let n = 1; const before = here(c - u, d) && kind(c - u, d) === e && e === E_WIDE; if (before) continue; if (e === E_WIDE) while (n < 4 && here(c + u * n, d) && kind(c + u * n, d) === e) n++; else if (kind(c - u, d) === E_WIDE || kind(c + u, d) === E_WIDE) continue; if (n < 3) l.push([c, d, n]); }
  let left = spec.swing ? 3 : r.irange(1, w[1]); const c0 = r.pick(w[3]), had: [number, number][] = [];
  for (const [c, d, n] of r.shuffle(l)) {
    if (!left) break; const u = d === 1 ? g.W : 1, x = (g.X(c) + 0.5) * CELL + DX[d] * CELL * 0.5 + (d === 2 ? (n - 1) * CELL * 0.5 : 0), z = (g.Z(c) + 0.5) * CELL + DZ[d] * CELL * 0.5 + (d === 1 ? (n - 1) * CELL * 0.5 : 0), y = s.floorH[c] / 100, h = kind(c, d) === E_WIDE ? 2.25 : 2.1, wide = n * CELL * 0.5 - 0.08; if (had.some((q) => Math.hypot(q[0] - x, q[1] - z) < 4)) continue;
    // what is on the same wall, next to it or above it, is not in the way
    if (s.props.some((p) => { const a = Math.abs((p.x - x) * DX[d] + (p.z - z) * DZ[d]), b = Math.abs(d === 1 ? p.z - z : p.x - x); return p.y > y - 0.5 && p.y < y + h + 0.1 && (a < 0.24 ? b < wide + 0.04 && p.y < y + h - 0.02 : a < 1.25 && b < wide + 0.24); })) continue; const q = { h, k: w[2], c: c0, fc: w[4] }, at = { dx: x - (g.X(c) + 0.5) * CELL, dz: z - (g.Z(c) + 0.5) * CELL }, W = 1.088;
    if (n === 1) D.stand(c, 'swingdoor', d * 90, { ...q, w: 0.982, one: 1, s: r.sign() }, at); else for (const e of [-1, 1]) D.stand(c + (e > 0 ? u : 0), 'swingdoor', d * 90, { ...q, w: W, one: 0, s: d === 1 ? e : -e }, { dx: DX[d] * CELL * 0.5 + (d === 2 ? e * (0.547 - CELL / 2) : 0), dz: DZ[d] * CELL * 0.5 + (d === 1 ? e * (0.547 - CELL / 2) : 0) });
    for (let i = 0; i < n; i++) for (const o of [0, DX[d] + DZ[d] * g.W]) D.taken[c + i * u + o] = 1; had.push([x, z]); left--;
  }
}
