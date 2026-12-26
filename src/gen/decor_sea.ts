/**
 * What the sea has to do with it. In a few places the water has stood in all the rooms, up to one and the same height, and has gone again: one sees how far
 * up it was, and what it has carried has come down somewhere else. Where it still stands (halls.ts, soak) there is something in it, and something on it.
 */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { isSky } from '../world/mats.ts';
import { CELL, E_DOOR, E_OPEN, E_WIDE, WATER, getEdge } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import type { Deco } from './decor.ts';
import { around, bright, crossing, put, quarter, wall } from './decor_told.ts';
import type { Room } from './gen.ts';
import { isSoaked } from './halls.ts';
import type { SheetSpec } from './make.ts';
import type { PropParams } from './registry.ts';
import { TOLD } from './told.ts';

/** what may float there, see 'adrift', and how likely that is */
const LOOSE: Record<number, readonly (readonly [number, number])[]> = {
  [LOBBY]: [[0, 3], [7, 1], [5, 1], [1, 1], [10, 1], [3, 1]], [OFFICE]: [[0, 6], [1, 2.4], [9, 1], [5, 0.5], [3, 0.5]], [POOLS]: [[2, 3], [4, 3], [7, 0.7], [10, 0.7], [3, 0.7], [5, 0.4]], [HOTEL]: [[10, 4], [3, 1.4], [5, 1], [6, 1], [7, 1]],
  [UTILITY]: [[3, 2], [7, 1], [0, 1], [2, 0.7]], [CLINIC]: [[6, 3], [0, 3], [7, 1.6], [10, 1]], [HOME]: [[7, 2], [6, 2], [4, 1.6], [9, 2], [11, 1.4], [1, 1]], [MALL]: [[2, 2], [5, 1], [8, 1.4], [0, 1], [10, 1], [4, 1]], [PARKING]: [[2, 1.4], [3, 1], [7, 1], [0, 1]],
  [SCHOOL]: [[0, 3], [1, 4], [9, 3], [2, 1], [7, 0.6]], [AIRPORT]: [[0, 3], [5, 2.4], [6, 1], [7, 1], [3, 0.6], [1, 1]], [METRO]: [[0, 3], [5, 2.4], [7, 1], [3, 1], [1, 1]], [CINEMA]: [[8, 5], [5, 1], [0, 1]], [STUDIO]: [[0, 4], [5, 1], [10, 1], [1, 1]], [MUSEUM]: [[11, 3], [0, 2], [1, 1]], [WEATHER]: [[0, 3], [5, 2], [1, 1.4], [2, 1], [3, 1]], [STORAGE]: [[0, 3], [6, 1.6], [7, 1], [9, 1.6], [11, 1.4], [5, 1]],
};
const HATS = [0x2b2724, 0x4a3f34, 0x6a5a44, 0x1b1b1e] as const, SHOES = [0x2a1c14, 0x151312, 0x5c1c1c, 0x7a5c40] as const, COVERS = [0x7a2b26, 0x2c4a5e, 0x2f4a36, 0xb8862c] as const, LEAVES = [0xa8262a, 0xe6b8c0, 0xe9e2d2] as const, FRAMES = [0x8a6a35, 0x3a2418, 0x1f1f22] as const;
const colour = (k: number, r: RNG): PropParams => (k === 0 ? { c: r.pick([0xe9e6da, 0xe9e6da, 0xe6dfc4, 0xd3dde2]) } : k === 1 ? { c: r.pick([0xe9e6da, 0xe6dfc4, 0xd8c8b0]) } : k === 5 ? { c: r.pick(HATS) } : k === 6 ? { c: r.pick([0xe4e0d4, 0xd8dcd8]) } : k === 7 ? { c: r.pick(SHOES) } : k === 9 ? { c: r.pick(COVERS) } : k === 10 ? { c: r.pick(LEAVES) } : k === 11 ? { c: r.pick(FRAMES) } : {});

export function sea(D: Deco, plain: Room[], spec: SheetSpec): void { if (!spec.start) { wading(D, plain, spec); tide(D, spec); } afloat(D, plain, spec); }

/** those that live in it, where it is not deep. What was said about them lies on the water in front of them */
function wading(D: Deco, plain: Room[], spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 943, spec.biome)), want = new Set(spec.told ?? []);
  for (const R of plain) {
    const shoal = R.hall?.water === 'wade' && R.hall.kind === 'bath'; if (!isSoaked(R.hall) && !shoal) continue; if (!r.chance(['seahorse', 'mermaid', 'lighthouse', 'bottle'].some((t) => want.has(t)) ? 0.8 : 0.45)) continue;
    const id = r.weighted((['seahorse', 'mermaid', 'lighthouse', 'bottle'] as const).map((t) => [t, (t === 'bottle' || t === 'lighthouse' ? 2 : 3) * (want.has(t) ? 4 : 1)] as const)), top = { seahorse: 2.55, mermaid: 1.8, lighthouse: 2.5, bottle: 1.1 }[id], ok = bright(D, R);
    for (const c of r.shuffle(R.cells.filter((c) => s.wet[c] === 255 && !s.frozen[c] && D.fy(c) > -0.42))) {
      if (D.cy(c) - D.fy(c) < top || !ok(c) || !clear(D, R, c, 1, top) || (s.upside && [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => R.clear?.has(c + i + j * g.W))))) continue; const deep = Math.round((WATER / 100 - D.fy(c)) * 100) / 100, up = D.cy(c) - D.fy(c), yaw = (quarter(r, 14) + 360) % 360, k = r.int(4);
      const p = id === 'seahorse' ? D.stand(c, 'seahorse', yaw, { c: r.pick([0x5e3d25, 0x5e3d25, 0x3a2a20, 0x77736c]), wl: deep }) : id === 'mermaid' ? D.stand(c, 'mermaid', yaw, { c: r.pick([0x4a5a6a, 0x6a3a3a, 0x4a5a44, 0x5a4a5e]), wl: deep }) : id === 'lighthouse' ? D.stand(c, 'lighthouse', yaw, { h: Math.round(Math.max(0.5, Math.min(up > 4.5 ? 1.4 : 1, up - 1.97)) * 100) / 100, n: r.int(32), c: r.pick([0xd9d4c4, 0xe6cfa8, 0xb9cbd6]), wl: deep }) : D.stand(c, 'shipbottle', yaw, { k, heel: 1, qf: 3 }, { y: deep - 0.13 });
      D.hold(c, 0); if (id === 'bottle') for (const q of around(D, { x: p.x, z: p.z, yaw: yaw + 90 }, 1.3, 0.4)) D.taken[q] = 2; if (!r.chance(0.9)) break; const a = (yaw * Math.PI) / 180, f = id === 'bottle' ? 1.95 : id === 'lighthouse' ? 1.6 : 1.4, x = p.x + Math.sin(a) * f + r.range(-0.2, 0.2), z = p.z - Math.cos(a) * f + r.range(-0.2, 0.2), n = Math.floor(z / CELL) * g.W + Math.floor(x / CELL);
      if (s.wet[n] === 255 && !s.frozen[n] && s.room[n] === R.id) D.stand(n, 'slip', (yaw + r.irange(-16, 16) + 360) % 360, { i: TOLD.findIndex((t) => t.id === id), fl: 1, qf: 1 }, { dx: x - (g.X(n) + 0.5) * CELL, dz: z - (g.Z(n) + 0.5) * CELL, y: WATER / 100 - D.fy(n) + 0.004 }); break;
    }
    break; // one of them is enough
  }
}
/** nothing but water around it, so many cells far, and nothing hanging into it */
function clear(D: Deco, R: Room, c: number, rad: number, top: number): boolean {
  const g = D.g, s = g.s, X = g.X(c), Z = g.Z(c), x = (X + 0.5) * CELL, z = (Z + 0.5) * CELL, y = D.fy(c); for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const n = (Z + j) * g.W + X + i; if (X + i < 0 || X + i >= g.W || s.room[n] !== R.id || s.wet[n] !== 255 || s.frozen[n] || s.floorH[n] !== s.floorH[c] || D.taken[n] > 1 || (i > -rad && getEdge(s, X + i, Z + j, 3) !== E_OPEN) || (j > -rad && getEdge(s, X + i, Z + j, 0) !== E_OPEN)) return false; }
  return !s.props.some((p) => p.y - y < top + 0.1 && Math.hypot(p.x - x, p.z - z) < rad * CELL + 0.75);
}

/** what has come up from the floor of it: more or less what one would find in such a room. Most of it is of one kind */
function afloat(D: Deco, plain: Room[], spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 953, spec.biome));
  for (const R of plain) {
    const l = LOOSE[R.biome], pool = R.hall?.kind === 'bath' || (!R.hall && R.biome === POOLS); if (!l || (!isSoaked(R.hall) && !(pool && r.chance(0.3)))) continue; const wet = R.cells.filter((c) => s.wet[c] === 255 && !s.frozen[c]); if (wet.length < 8) continue;
    const k1 = r.weighted(l), k2 = r.weighted(l), many = pool ? r.irange(1, 2) : Math.min(12, 2 + r.int(3) + Math.floor(wet.length / 45)), put: [number, number][] = []; let from = r.pick(wet);
    for (let i = 0, n = 0; i < 90 && n < many; i++) {
      if (r.chance(0.34)) from = r.pick(wet); const k = r.chance(0.72) ? k1 : k2, c = from + r.irange(-1, 1) + r.irange(-1, 1) * g.W, big = k === 6 || k === 10 || k === 11 ? 0.36 : k === 0 || k === 8 ? 0.24 : 0.17; if ((k === 2 || k === 4) && !pool && n > 3) break; if (!(c >= 0) || s.wet[c] !== 255 || s.frozen[c] || s.room[c] !== R.id) continue;
      let dx = r.range(-0.4, 0.4), dz = r.range(-0.4, 0.4); const X = g.X(c), Z = g.Z(c), dry = (d: number): boolean => s.wet[c + DX[d] + DZ[d] * g.W] !== 255 || getEdge(s, X, Z, d) !== E_OPEN; if (dry(1)) dx = Math.min(dx, 0.6 - big - 0.12); if (dry(3)) dx = Math.max(dx, -0.6 + big + 0.12); if (dry(2)) dz = Math.min(dz, 0.6 - big - 0.12); if (dry(0)) dz = Math.max(dz, -0.6 + big + 0.12);
      const x = (X + 0.5) * CELL + dx, z = (Z + 0.5) * CELL + dz, y = WATER / 100; if (D.taken[c] > 1 || put.some(([a, b]) => Math.hypot(a - x, b - z) < big + 0.3) || s.props.some((p) => p.y < y + 1.2 && Math.hypot(p.x - x, p.z - z) < big + (p.type === 'slip' ? 0.35 : 0.62))) continue;
      D.stand(c, 'adrift', r.int(360), { k, n: r.int(32), ...colour(k, r) }, { dx, dz, y: y - D.fy(c) + 0.003, seed: r.int(1 << 20) }); put.push([x, z]); n++;
    }
  }
}

/** how high it was (cm), and how likely that is. Most of all somebody would have had it up to the eyes, or there was no air left above the doors */
const HEIGHTS = [[16, 0.8], [40, 1], [96, 2], [172, 2.6], [232, 2], [264, 1]] as const;
const NEVER = new Set<number>([STREET, NIGHT, POOLS]);
/** where the water has been */
function tide(D: Deco, spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 947, spec.biome)), some = r.next(), h = r.weighted(HEIGHTS), c0 = s.dye.findIndex((d) => d >= 8); let L = spec.tide ?? h;
  if (c0 >= 0) { if (spec.tide === undefined && some > 0.5) return; L = s.floorH[c0] + (s.dye[c0] - 8) * 4; } else if (spec.tide === undefined && (some > 0.075 || NEVER.has(spec.biome))) return; /* what one can already see of it says how high */
  const rooms = g.rooms.filter((R) => R.cells.length && !['hinge', 'attractor', 'stairs', 'set'].includes(R.kind) && !R.dye && !NEVER.has(R.biome) && !['screen', 'stalls', 'stage', 'takes', 'sun', 'snow'].includes(R.hall?.kind ?? '') && !isSky(R.cm) && L - R.floor >= 12 && !R.cells.some((c) => s.frozen[c] || s.dye[c])); if (!rooms.length) return;
  const mark = (h: number): number => 8 + Math.round((L - h) / 4); for (const R of rooms) { R.dye = mark(R.floor); for (const c of R.cells) if (L - s.floorH[c] >= 8) s.dye[c] = mark(s.floorH[c]); } s.tags.tide = L / 100;
  const deep = (R: Room): number => (L - R.floor) / 100, l = r.shuffle(rooms.filter((R) => R.cells.length > 5 && !R.hall?.water)), used = new Set<Room>();
  // a boat came in, and could not get out again
  if (r.chance(0.55)) for (const R of l) { if (deep(R) < 0.35) continue; const q = crossing(D, R, r, 3, 2, 2) ?? crossing(D, R, r, 3, 1, 2); if (!q) continue; for (const c of around(D, q, 1.3, 0.5)) D.taken[c] = 2; put(D, q, 'boat', q.yaw + 90 + r.int(2) * 180 + r.irange(-8, 8), { k: r.int(4), heel: r.sign() * r.irange(9, 16), ...(r.chance(0.3) ? { empty: 1 } : {}) }); used.add(R); break; }
  // the chairs were lighter than one would have thought
  for (let i = 0, n = r.weighted([[0, 2], [1, 4], [2, 2]] as const); i < l.length && n > 0; i++) { const R = l[i]; if (used.has(R) || deep(R) < 0.35) continue; const q = wall(D, R, 2, true, 1.7); if (!q) continue; D.use(q, true); const k = R.biome === OFFICE ? 2 : R.biome === HOME || R.biome === HOTEL || R.biome === LOBBY ? 1 : 0; D.on(q, 'flotsam', { k, c: k === 1 ? r.pick([0x6a4a30, 0x4a3020, 0x7a5434]) : k === 2 ? r.pick([0x2f3a44, 0x3a3a3a]) : r.pick([0x7a7a72, 0xb0573a, 0x3f6f87]), n: r.irange(7, 9) }, 0, 0, { out: 0.02 }); const back = (q.d + 2) & 3; for (const c of q.cells) { const m = c + DX[back] + DZ[back] * g.W; if (R.cells.includes(m)) D.taken[m] = Math.max(D.taken[m], 1); } used.add(R); n--; }
  // weed in the doors that were under water
  let doors = 0; for (const R of l) for (const c of R.cells) for (const d of [1, 2]) { const n = c + DX[d] + DZ[d] * g.W, e = getEdge(s, g.X(c), g.Z(c), d); if ((e !== E_DOOR && e !== E_WIDE) || !s.room[n] || s.frozen[n] || s.floorH[n] !== s.floorH[c] || L - s.floorH[c] < 216 || doors > 5 || !r.chance(0.34)) continue; for (let i = 0, k = r.irange(1, 3); i < k; i++) D.stand(c, 'weed', (d * 90 + (r.chance(0.5) ? 180 : 0)) % 360, { l: Math.round(r.range(0.25, 0.8) * 100) / 100, n: r.irange(3, 7), free: 1 }, { dx: DX[d] * CELL * 0.5 + (d === 2 ? r.range(-0.34, 0.34) : 0), dz: DZ[d] * CELL * 0.5 + (d === 1 ? r.range(-0.34, 0.34) : 0), y: 2.085 }); doors++; }
  // what lies about, and what has gone up as far as it could and has stayed there
  let left = r.irange(5, 9); for (const R of l) {
    const kinds = LOOSE[R.biome].filter(([k]) => k !== 1 && k !== 8 && k !== 10), n = Math.min(left, 3, r.int(2 + Math.floor(R.cells.length / 18))); left -= n; for (let i = 0; i < n; i++) { const c = D.spot(R, 0); if (c < 0) break; const k = r.weighted(kinds); D.stand(c, 'adrift', r.int(360), { k, dry: 1, ...colour(k, r) }, { dx: r.range(-0.3, 0.3), dz: r.range(-0.3, 0.3), y: k === 5 ? 0.014 : k === 2 || k === 4 || k === 6 ? 0.022 : 0.003, seed: r.int(1 << 20) }); D.taken[c] = Math.max(D.taken[c], 1); }
    const under = R.cells.filter((c) => L >= s.ceilH[c] - 1 && s.ceilH[c] - s.floorH[c] < 300 && !s.tilt[c]); if (!under.length || !r.chance(0.6)) continue; let from = r.pick(under); for (let i = 0, m = r.irange(3, 9); i < m; i++) { if (r.chance(0.3)) from = r.pick(under); const c = from + r.irange(-1, 1) + r.irange(-1, 1) * g.W; if (!under.includes(c)) continue; const dx = r.range(-0.4, 0.4), dz = r.range(-0.4, 0.4), x = (g.X(c) + 0.5) * CELL + dx, z = (g.Z(c) + 0.5) * CELL + dz, y = D.cy(c); if (s.props.some((p) => Math.abs(p.y - y) < 0.7 && Math.hypot(p.x - x, p.z - z) < 0.3 + 0.5 * Math.max(0.6, +(p.p.l ?? 0.6)))) continue; D.stand(c, 'adrift', r.int(360), { k: 0, dry: 1, qu: 1, ...colour(0, r) }, { dx, dz, y: y - D.fy(c) - 0.002, seed: r.int(1 << 20) }); }
  }
}
