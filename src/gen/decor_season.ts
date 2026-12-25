/** At the end of December somebody has tried to do what one does then, all over the place. The rest of the year there is none of it. */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { isSky } from '../world/mats.ts';
import { CELL, propHash } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, OFFICE, PARKING, POOLS, SCHOOL, STUDIO, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import type { Deco } from './decor.ts';
import { MAKE, bright, floor, slip, wall } from './decor_told.ts';
import type { Room } from './gen.ts';
import type { SheetSpec } from './make.ts';

/** what there may be: a present, somebody in the chimney, socks. And how likely little lamps are */
const WHERE: Record<number, readonly [number, number, number, number]> = {
  [LOBBY]: [3, 2.6, 2, 0.4], [OFFICE]: [3, 1.6, 2, 0.5], [POOLS]: [3, 0, 1.4, 0.2], [HOTEL]: [2, 6, 1.6, 0.5], [UTILITY]: [3, 0, 2, 0.4], [CLINIC]: [3, 1.2, 2.4, 0.4], [HOME]: [2, 6, 2, 0.6], [MALL]: [4, 1.4, 1.4, 0.3],
  [PARKING]: [4, 0, 0.6, 0.3], [SCHOOL]: [3, 1.2, 2.6, 0.4], [AIRPORT]: [4, 1, 1, 0.2], [METRO]: [4, 0, 1, 0.2], [CINEMA]: [3, 2.4, 1, 0.3], [STUDIO]: [4, 2, 1, 0.2], [MUSEUM]: [2, 1.4, 0.6, 0.1], [WEATHER]: [4, 0, 1.4, 0.2], [STORAGE]: [4, 0, 2, 0.2],
};
const PAPER: readonly (readonly [number, number])[] = [[0xa8322c, 0xd8b04a], [0x2f5f4a, 0xb3271f], [0x3a4f7a, 0xd8d2c4], [0xc9b27a, 0xa8322c], [0xd8d2c4, 0x2f5f4a]];

export function seasonal(D: Deco, plain: Room[], spec: SheetSpec): void {
  const day = spec.today?.[0] ?? 0; if (!spec.today?.[2]) return; const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 929, spec.biome)), now = day > 22 && day < 27, rooms = plain.filter((R) => WHERE[R.biome] && R.kind !== 'set' && !['tunnel', 'stalls', 'screen', 'bath'].includes(R.hall?.kind ?? '') && R.cells.some((c) => !s.frozen[c]) && R.cells.some(bright(D, R)));
  // the first day begins with one that is for them: it stands in the room next to the first one
  const middle = (R: Room): number => { let x = 0, z = 0; for (const c of R.cells) { x += g.X(c); z += g.Z(c); } return Math.hypot(x / R.cells.length - +(s.tags.ax ?? 0) - 5, z / R.cells.length - +(s.tags.az ?? 0) - 5); };
  const l = spec.start ? rooms.slice().sort((a, b) => middle(a) - middle(b)) : r.shuffle(rooms.slice()); let n = spec.start ? 1 : r.chance(now ? 0.46 : 0.2) ? 1 : 0;
  for (const R of l) {
    if (n <= 0) break; const w = WHERE[R.biome], what = spec.start ? 'gift' : r.weighted([['gift', w[0]], ['claus', w[1]], ['socks', w[2]]] as const);
    if (what === 'gift') { const c = floor(D, R, 1, 1); if (c < 0 || isSky(s.cMat[c])) continue; let m = -1; for (const q of R.cells) if ([0, 1, 2, 3].some((d) => D.isWall(q, d))) { m = s.wMat[q]; break; } const [a, b] = r.pick(PAPER); D.hold(c); D.stand(c, 'gift', (r.int(4) * 90 + r.irange(-20, 20) + 360) % 360, { c: a, c2: b, wm: m > 0 ? m : R.wm, fm: s.fMat[c], cm: s.cMat[c] }); n--; }
    else if (what === 'claus') { const p = MAKE.fire(D, R, r, spec); if (!p) continue; p.p = { ...p.p, legs: 1 }; p.id = propHash(p.type, p.seed, p.p); if (r.chance(0.86)) slip(D, R, r, 'claus', p); n--; }
    else { const q = wall(D, R, 2, false, 2.1); if (!q) continue; D.use(q); const p = D.on(q, 'sockline', { n: r.irange(4, 6), w: 1.5 }, r.range(1.66, 1.78)); if (r.chance(0.9)) slip(D, R, r, 'socks', p); n--; }
  }
  for (const R of r.shuffle(rooms.slice()).slice(0, 3)) {
    if (!r.chance(WHERE[R.biome][3] * (now ? 1 : 0.5))) continue; const k = r.irange(2, 4), q = wall(D, R, k, false, 2.25) ?? wall(D, R, 2, false, 2.25); if (!q) continue; const w = q.cells.length * CELL - 0.24, up = Math.min(...q.cells.map((c) => D.cy(c) - D.fy(c)));
    if (s.props.some((p) => p.y > D.fy(q.cells[0]) + 1.2 && Math.abs((p.x - q.x) * DX[q.d] + (p.z - q.z) * DZ[q.d]) < 0.3 && Math.hypot(p.x - q.x, p.z - q.z) < w / 2 + 0.3)) continue; D.use(q); D.on(q, 'fairy', { w: Math.round(w * 100) / 100, k: r.chance(0.55) ? 1 : 0, ...(r.chance(0.3) ? { off: r.int(Math.max(1, Math.round(w / 0.9))) } : {}) }, Math.min(2.2, up - 0.12));
  }
}
