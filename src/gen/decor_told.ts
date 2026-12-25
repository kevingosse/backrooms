/**
 * Where the things stand that somebody has made from what they were told (told.ts), and what they were told, next to them. There are not
 * many: one in most places, sometimes two, and never two in a room.
 */
import { DX, DZ } from '../core/iso.ts';
import { E_OPEN, getEdge, sideKind } from '../world/sheet.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { COATS, M, isDay, isSky } from '../world/mats.ts';
import { CELL, HALF, PropInst } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import type { Deco, Run } from './decor.ts';
import type { Room } from './gen.ts';
import type { SheetSpec } from './make.ts';
import type { PropParams } from './registry.ts';
import { TOLD } from './told.ts';

/** what may be found where, and how likely it is */
const WHERE: Record<number, readonly (readonly [string, number])[]> = {
  [LOBBY]: [['fans', 2.6], ['needle', 1.8], ['rail', 1.6], ['candles', 1.2], ['bats', 1], ['shoes', 1.2], ['trunk', 1], ['pigeon', 0.8], ['phones', 0.8], ['shadow', 1.8], ['time', 1.6], ['arms', 1.8], ['horse', 1.2], ['bulbs', 1], ['egg', 1.2], ['mare', 0.8], ['shell', 1.4], ['bottle', 0.6], ['sword', 0.8], ['palm', 3], ['coat', 1.6], ['books', 1], ['people', 1.4], ['fan', 1.6], ['rain', 2], ['grand', 2.6], ['cat', 0.7], ['winter', 0.6], ['faced', 3], ['ears', 3], ['piano', 2], ['days', 2], ['eyes', 2], ['die', 2], ['chess', 1.2], ['snow', 0.7], ['xmas', 0.7]],
  [OFFICE]: [['mouse', 4], ['pigeon', 3], ['phones', 2], ['houseplant', 1.8], ['vacuum', 1.6], ['paint', 0.8], ['shoes', 0.8], ['trunk', 0.8], ['time', 2.6], ['shadow', 1.8], ['bulbs', 1.4], ['iron', 0.8], ['horse', 0.6], ['shell', 1.4], ['sword', 0.6], ['computer', 4.4], ['palm', 2], ['coat', 2], ['books', 1.6], ['winter', 1.2], ['fan', 1], ['faced', 3], ['days', 3], ['ears', 2], ['eyes', 1], ['bike', 1], ['xmas', 1], ['chess', 1]],
  [POOLS]: [['rail', 2.8], ['shoes', 2.4], ['comb', 2], ['spring', 0.8], ['hotdog', 0.8], ['shower', 2.4], ['pool', 2.6], ['cone', 1.6], ['river', 0.8], ['seahorse', 2.2], ['mermaid', 2.2], ['lighthouse', 1.4], ['bottle', 1.4], ['sword', 0.6], ['snow', 1], ['palm', 1.6], ['taps', 1], ['rain', 0.8], ['', 2.6]],
  [HOTEL]: [['shoes', 3], ['bunk', 2.2], ['candles', 2.4], ['vacuum', 2.2], ['sleepbag', 1.8], ['comb', 1.6], ['family', 1.4], ['guitar', 1.2], ['trunk', 1.2], ['houseplant', 1], ['mare', 3.2], ['arms', 3], ['river', 1.8], ['iron', 2], ['turn', 1.8], ['pool', 1.6], ['shadow', 1.4], ['shower', 1.2], ['time', 1], ['horse', 0.8], ['sword', 2.2], ['shell', 2.2], ['mermaid', 0.8], ['fan', 2.6], ['grand', 2.6], ['coat', 2.2], ['palm', 2.2], ['flowers', 1.8], ['rain', 1.4], ['people', 1.4], ['books', 1], ['piano', 2.4], ['fire', 2.4], ['eyes', 3], ['laid', 2.4], ['faced', 1.4], ['chess', 1.2], ['xmas', 0.7]],
  [UTILITY]: [['bats', 2.8], ['vacuum', 2], ['needle', 1.8], ['paint', 2], ['watchdog', 1.6], ['sleepbag', 1], ['bunk', 0.8], ['rail', 0.8], ['potato', 2.4], ['shower', 1.6], ['iron', 1.4], ['shadow', 1.6], ['egg', 1], ['horse', 1], ['catseyes', 0.8], ['bottle', 1], ['seahorse', 0.8], ['winter', 2], ['taps', 1.8], ['cat', 1.6], ['manhole', 1.6], ['bike', 2], ['snow', 1.6], ['ears', 1.6], ['signal', 1.6], ['xmas', 1.4]],
  [CLINIC]: [['rail', 3.6], ['bunk', 1.8], ['comb', 1.6], ['houseplant', 1.4], ['shoes', 1], ['phones', 0.8], ['candles', 0.8], ['mare', 1.8], ['time', 2.4], ['shower', 1.4], ['egg', 1.2], ['river', 1.2], ['shadow', 1.4], ['shell', 1.2], ['flowers', 2.8], ['taps', 3], ['fan', 1.4], ['people', 1.2], ['coat', 1], ['computer', 1], ['faced', 3], ['ears', 2.6], ['eyes', 1.4], ['days', 2.2], ['chess', 1.2], ['xmas', 0.7]],
  [HOME]: [['houseplant', 3], ['family', 3], ['vacuum', 3], ['bunk', 2.4], ['guitar', 2.2], ['comb', 2], ['candles', 1.8], ['shoes', 1.8], ['paint', 1.4], ['sleepbag', 1.4], ['mouse', 1.2], ['phones', 1], ['mare', 2.4], ['horse', 3], ['river', 1.8], ['iron', 2.6], ['potato', 2], ['shower', 1.8], ['turn', 2], ['arms', 1.4], ['time', 1.4], ['bulbs', 2.2], ['shadow', 1.2], ['shell', 2.2], ['sword', 1.2], ['winter', 3], ['people', 3], ['books', 2.4], ['flowers', 2.4], ['cat', 2.4], ['coat', 2.2], ['grand', 2.2], ['fan', 1.6], ['rain', 1], ['taps', 1], ['computer', 0.8], ['fire', 3.4], ['piano', 1.8], ['laid', 2.4], ['eyes', 2], ['chess', 1.6], ['faced', 1.6], ['die', 1.2], ['days', 1], ['xmas', 0.8]],
  [MALL]: [['hotdog', 3.4], ['shoes', 3], ['guitar', 2.2], ['comb', 2], ['phones', 2], ['fans', 1.8], ['spring', 1.4], ['houseplant', 1.2], ['boot', 0.8], ['cone', 3.4], ['turn', 2], ['egg', 1.6], ['bulbs', 1.8], ['pool', 1], ['horse', 1], ['mermaid', 1.4], ['lighthouse', 1.2], ['seahorse', 0.8], ['palm', 3], ['people', 1.6], ['winter', 1.4], ['rain', 1.6], ['flowers', 1], ['piano', 2.4], ['xmas', 1.4], ['snow', 1.2], ['bike', 1.4], ['signal', 1.2], ['die', 1]],
  [PARKING]: [['boot', 4], ['watchdog', 2], ['bats', 1], ['mower', 0.8], ['fans', 0.8], ['candles', 0.8], ['needle', 0.6], ['catseyes', 3.4], ['cone', 1], ['egg', 1], ['potato', 0.8], ['bottle', 1.4], ['lighthouse', 1.2], ['seahorse', 1], ['policeman', 4], ['manhole', 2.4], ['zebra', 2], ['fork', 1.6], ['bike', 3], ['signal', 3], ['snow', 1.4]],
  [SCHOOL]: [['pigeon', 2.8], ['bats', 2.4], ['mouse', 2], ['guitar', 1.8], ['rail', 1.6], ['shoes', 1.4], ['phones', 1], ['trunk', 0.8], ['time', 2.6], ['shadow', 2], ['potato', 1.2], ['egg', 1.2], ['bulbs', 1], ['pool', 0.6], ['shell', 1], ['sword', 0.6], ['books', 2.4], ['computer', 2.2], ['coat', 1.8], ['taps', 1.6], ['fan', 1.4], ['grand', 0.8], ['bike', 1.4], ['chess', 1.8], ['piano', 1.8], ['days', 2], ['die', 1.8], ['faced', 2], ['ears', 1.6]],
  [STREET]: [['mower', 3.8], ['watchdog', 3.4], ['boot', 2.8], ['spring', 2.4], ['hotdog', 1.2], ['needle', 1], ['catseyes', 3.6], ['cone', 2.4], ['egg', 1.4], ['horse', 1.4], ['bulbs', 1.6], ['seahorse', 1], ['lighthouse', 0.8], ['bottle', 1], ['zebra', 3.6], ['policeman', 3], ['manhole', 3], ['fork', 2.6], ['flowers', 1.4], ['cat', 1.6], ['bike', 3], ['signal', 3], ['snow', 2]],
  [NIGHT]: [['watchdog', 3.6], ['boot', 2.8], ['mower', 2], ['candles', 1.8], ['spring', 0.8], ['catseyes', 4], ['mare', 1.2], ['egg', 1], ['cone', 1], ['zebra', 3.6], ['policeman', 3], ['manhole', 3.4], ['fork', 2.6], ['cat', 1.6], ['bike', 2.4], ['signal', 3.4], ['snow', 2]],
  [AIRPORT]: [['trunk', 3.4], ['sleepbag', 2.8], ['hotdog', 1.6], ['phones', 1.4], ['fans', 1.4], ['vacuum', 1], ['shoes', 1], ['rail', 0.8], ['time', 3], ['shadow', 1.2], ['cone', 1.6], ['turn', 1], ['bulbs', 0.8], ['lighthouse', 1], ['shell', 1], ['sword', 1], ['palm', 3], ['rain', 1.4], ['computer', 1.2], ['coat', 1], ['people', 1], ['piano', 3], ['eyes', 1.4], ['xmas', 1], ['chess', 1.4], ['days', 1.2], ['bike', 1]],
  [METRO]: [['sleepers', 4], ['guitar', 1.8], ['rail', 1.6], ['fans', 1.2], ['sleepbag', 1.4], ['paint', 1.2], ['trunk', 1], ['hotdog', 1], ['time', 1.8], ['shadow', 1.4], ['egg', 1], ['cone', 0.8], ['sword', 0.6], ['bottle', 0.6], ['rain', 2.4], ['coat', 1.2], ['cat', 1], ['people', 0.8], ['bike', 2], ['piano', 2.2], ['signal', 2.4], ['ears', 2.2]],
  [CINEMA]: [['fans', 3.4], ['hotdog', 3], ['vacuum', 1.6], ['candles', 1.4], ['guitar', 0.8], ['bats', 0.8], ['arms', 2.6], ['cone', 2.4], ['shadow', 2.2], ['turn', 1.2], ['pool', 1], ['sword', 1], ['mermaid', 0.8], ['palm', 1.8], ['coat', 2.2], ['people', 1.8], ['fan', 1], ['rain', 1], ['eyes', 3], ['faced', 2], ['piano', 2.4], ['ears', 1.6], ['die', 1]],
  [STUDIO]: [['fans', 3], ['paint', 2.6], ['guitar', 2], ['candles', 2], ['phones', 1.6], ['boot', 1.6], ['needle', 1], ['spring', 1], ['bunk', 1], ['sleepers', 1], ['mower', 0.8], ['horse', 1.8], ['egg', 1.8], ['cone', 1.4], ['arms', 1.6], ['mare', 1.2], ['shower', 1.4], ['river', 1], ['catseyes', 0.8], ['lighthouse', 1.6], ['bottle', 1.2], ['mermaid', 1], ['seahorse', 1], ['winter', 1.4], ['palm', 1.4], ['flowers', 1.2], ['rain', 2], ['people', 1.4], ['fork', 1], ['xmas', 2.4], ['snow', 2.4], ['signal', 2], ['bike', 1.4], ['die', 1], ['piano', 1]],
  [MUSEUM]: [['family', 2.6], ['needle', 2], ['comb', 1.8], ['candles', 1.8], ['spring', 1.8], ['guitar', 1.6], ['phones', 1.6], ['pigeon', 1], ['shoes', 1.2], ['sleepers', 0.8], ['egg', 2.6], ['shadow', 2], ['arms', 1.6], ['time', 1.6], ['turn', 1.6], ['horse', 1.2], ['iron', 1], ['potato', 1], ['seahorse', 1.4], ['mermaid', 1.4], ['sword', 1.8], ['bottle', 1], ['shell', 1.2], ['books', 1.8], ['cat', 1.6], ['grand', 1.6], ['coat', 1.4], ['rain', 1.4], ['zebra', 0.8], ['chess', 2], ['eyes', 3], ['piano', 1.6], ['die', 2], ['laid', 1]],
  [WEATHER]: [['spring', 3.6], ['fans', 2.8], ['houseplant', 1.2], ['paint', 0.8], ['vacuum', 0.8], ['mouse', 0.8], ['shower', 3], ['river', 2.2], ['bulbs', 2.2], ['cone', 1.8], ['potato', 0.8], ['rain', 2], ['snow', 3], ['winter', 2.4], ['fan', 2.4], ['palm', 2], ['lighthouse', 1.6], ['coat', 2], ['days', 2.4], ['shell', 1], ['taps', 1.4], ['flowers', 1.2], ['bottle', 1], ['signal', 1], ['computer', 1], ['ears', 1]],
  [STORAGE]: [['trunk', 3], ['paint', 2], ['guitar', 1.8], ['bunk', 1.8], ['bats', 1.6], ['mower', 1.6], ['family', 1.4], ['pigeon', 1.4], ['vacuum', 1.4], ['sleepbag', 1], ['needle', 1], ['fans', 1], ['horse', 1.4], ['iron', 1.4], ['turn', 1.6], ['potato', 1.6], ['egg', 1.4], ['pool', 1.2], ['river', 1], ['mare', 0.8], ['arms', 0.8], ['bike', 3], ['piano', 2], ['grand', 2], ['books', 2], ['xmas', 2], ['chess', 1.6], ['days', 1.6], ['computer', 1.6], ['fan', 1.4], ['winter', 1.4], ['sword', 1.4], ['coat', 1.4], ['eyes', 1.2], ['bottle', 1.2], ['die', 1], ['shell', 1], ['signal', 1]],
};
const SKIN = [0xc79f78, 0xd8b592, 0x8a5e40, 0xb98a63] as const, PAINT = [0x7d2320, 0x2c4a5e, 0x2f4a36, 0x1f1f22, 0xb8862c, 0x8a8f94] as const, WOOD = [0x2c1a12, 0x120e0c, 0x5a3420] as const;

const tall = (D: Deco, c: number): number => D.cy(c) - D.fy(c);
/** nobody finds anything in the dark. How far from a lamp there still is light on the floor (m), if it hangs where lamps usually hang. A spotlight lights a picture and nothing else, and what hangs up there in the studio, next to nothing: there it is only light near what is being filmed */
const SHINE: Record<string, number> = { downlight: 2.3, dome: 3.5, floorlamp: 2.6, lamp: 1.9, pendant: 2.6, lamppost: 6, moonlamp: 6, spotlight: 0, skyglow: 0, filmcamera: 0, lightbar: 0, filmlamp: 2.7 };
export const bright = (D: Deco, R: Room): ((c: number) => boolean) => {
  const g = D.g, s = g.s; if (R.cells.some((c) => isDay(s.cMat[c]))) return () => true; const night = R.cells.some((c) => isSky(s.cMat[c])), l = s.props.filter((p) => p.p.on === 1 && !p.p.qu && SHINE[p.type] !== 0 && s.room[Math.floor(p.z / CELL) * g.W + Math.floor(p.x / CELL)] === R.id && (!night || p.type in SHINE)); if (night && !l.length) return () => true;
  return (c) => { const x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL; return l.some((p) => Math.hypot(p.x - x, p.z - z) < (SHINE[p.type] ?? 3) + Math.max(0, p.y - D.fy(c) - 2.6) * 0.5 + (typeof p.p.l === 'number' ? Math.min(1, p.p.l * 0.3) : 0)); };
};
/** a piece of wall n cells long that one can stand in front of, where nothing is */
export const wall = (D: Deco, R: Room, n: number, deep: boolean, high = 2.2): Run | null => {
  const s = D.g.s, ok = bright(D, R); for (let i = 0; i < 3; i++) { const q = D.run(R, n, deep, (c) => tall(D, c) > high && ok(c) && !D.doorway(c) && s.floorH[c] === R.floor && !s.tilt[c] && D.taken[c] < 2 && !s.wet[c]); if (!q) return null; if (q.cells.every((c) => D.taken[c] < 2 && !D.doorway(c) && tall(D, c) > high && !s.wet[c] && !s.tilt[c])) return q; } return null;
};
/** a free spot on the floor with nothing hanging down to where the top of it will be */
export const floor = (D: Deco, R: Room, rad: number, top: number): number => {
  const g = D.g, s = g.s, ok = bright(D, R); return D.spot(R, rad, (c) => { if (tall(D, c) < top + 0.05 || !ok(c) || s.wet[c] || s.tilt[c] || R.clear?.has(c)) return false; const x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL, f = D.fy(c); return !s.props.some((p) => { if (p.ident) return false; const d = Math.hypot(p.x - x, p.z - z), low = p.y - f - (typeof p.p.drop === 'number' ? p.p.drop : 0) - 0.25; return d < 1.1 && p.y - f > 1.2 && low < top; }); });
};
/** what one drives on */
const ROAD = new Set<number>([M.road, M.roadWet, M.asphalt, M.parkFloor, M.concFloor, M.stageFloor, M.dryFloor]);
/** how far a line that is painted there reaches, from its middle */
const reach = (p: PropInst): [number, number] => { const l = Number(p.p.l ?? 4.8) / 2, w = Number(p.p.w ?? 0.11) / 2; return Math.abs(Math.sin((p.yaw * Math.PI) / 180)) > 0.5 ? [l, w] : [w, l]; };
/** a piece of road, across it n cells and w along it, with nothing on it and nothing painted there: its middle, and which way across is. on 1: a pavement will do, 2: any floor. The line in the middle of a street makes way. N 0: one or two cells, so that it is the very middle */
export const crossing = (D: Deco, R: Room, r: RNG, N: number, w: number, on = 0): { x: number; z: number; c: number; yaw: number } | null => {
  const g = D.g, s = g.s, same = (q: number, c: number): boolean => q >= 0 && s.room[q] === R.id && !s.frozen[q] && D.taken[q] < 2 && s.floorH[q] === s.floorH[c] && s.fMat[q] === s.fMat[c] && !s.tilt[q] && !s.wet[q], far = (c: number, d: number): number => { let k = 0, q = c; while (k < 12 && same(q + DX[d] + DZ[d] * g.W, c) && getEdge(s, g.X(q), g.Z(q), d) === E_OPEN) { q += DX[d] + DZ[d] * g.W; k++; } return k; },
    lane = (c: number, d: number): number => { if (N || (s.fMat[c] !== M.road && s.fMat[c] !== M.roadWet)) return far(c, d); let k = 0; const o = DX[d] + DZ[d] * g.W; while (k < 12 && s.open[c + o * (k + 1)] && s.fMat[c + o * (k + 1)] === s.fMat[c]) k++; return k; }; // all of the road, whatever stands on it
  for (const c of r.shuffle([...R.cells]).slice(0, N ? 90 : 260)) {
    if (!same(c, c) || !(on > 1 || ROAD.has(s.fMat[c]) || (on && s.fMat[c] === M.paving))) continue; const ax = lane(c, 1) + lane(c, 3), az = lane(c, 0) + lane(c, 2), turn = ax === az ? r.chance(0.5) : az < ax; const over = (turn ? az : ax) + 1, n = N || (over & 1 ? 1 : 2); if (over < n || (!N && over < 3)) continue; const W = turn ? w : n, L = turn ? n : w, x0 = g.X(c) - (turn ? r.int(w) : lane(c, 3) - Math.round((over - n) / 2)), z0 = g.Z(c) - (turn ? lane(c, 0) - Math.round((over - n) / 2) : r.int(w)); let ok = x0 >= 0 && z0 >= 0 && x0 + W <= g.W;
    for (let j = 0; j < L && ok; j++) for (let i = 0; i < W && ok; i++) { const q = (z0 + j) * g.W + x0 + i; ok = same(q, c) && (i === 0 || getEdge(s, x0 + i, z0 + j, 3) === E_OPEN) && (j === 0 || getEdge(s, x0 + i, z0 + j, 0) === E_OPEN); } if (!ok) continue;
    const x = (x0 + W / 2) * CELL, z = (z0 + L / 2) * CELL, y = D.fy(c), street = R.hall?.kind === 'street', dash = new Set<PropInst>(); if (s.props.some((p) => { const line = p.type === 'bayline', m = line ? reach(p) : p.type === 'edging' ? [2.5, 2.5] : p.type === 'car' || p.type === 'shroud' ? [2.3, 2.3] : [0.4, 0.4]; if (!(p.y - y < 0.7 && p.y - y > -0.5 && Math.abs(p.x - x) < (W * CELL) / 2 + m[0] - 0.1 && Math.abs(p.z - z) < (L * CELL) / 2 + m[1] - 0.1)) return false; if (!line || !street || p.ident || p.fixed) return true; dash.add(p); return false; })) continue; if (dash.size) s.props = s.props.filter((p) => !dash.has(p));
    for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) { const q = (z0 + j) * g.W + x0 + i; D.taken[q] = Math.max(D.taken[q], 1); } return { x, z, c: Math.floor(z / CELL) * g.W + Math.floor(x / CELL), yaw: turn ? 90 : 0 };
  }
  return null;
};
export const put = (D: Deco, q: { x: number; z: number; c: number }, type: string, yaw: number, p: PropParams): PropInst => D.stand(q.c, type, (yaw + 360) % 360, p, { dx: q.x - (D.g.X(q.c) + 0.5) * CELL, dz: q.z - (D.g.Z(q.c) + 0.5) * CELL });
/** nothing but the ceiling above the middle of a cell, and room around it, for what hangs there and needs it */
const overhead = (D: Deco, c: number, low: number, high: number): boolean => { const g = D.g, s = g.s, h = tall(D, c); if (h < low || h > high || s.wet[c] || s.tilt[c] || isSky(s.cMat[c])) return false; const x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL, f = D.fy(c); for (let d = 0; d < 4; d++) if (sideKind(s, g.X(c), g.Z(c), d) !== E_OPEN || s.ceilH[c + DX[d] + DZ[d] * g.W] !== s.ceilH[c]) return false; return !s.props.some((p) => !p.ident && p.y - f > 1.5 && Math.hypot(p.x - x, p.z - z) < 1.05); };
const above = (D: Deco, R: Room, low: number, high: number): number => D.spot(R, 1, (c) => overhead(D, c, low, high));
/** how far down a fan hangs so that nobody walks into it */
const rod = (h: number): number => Math.round(Math.max(0.2, Math.min(h - 2.24, h < 3 ? 0.36 : h - 2.6)) * 100) / 100;
/** where there are fans on the ceiling, of the ordinary kind. One soon stops looking at them */
const FANS: Record<number, number> = { [HOTEL]: 0.34, [HOME]: 0.3, [SCHOOL]: 0.24, [LOBBY]: 0.17, [CLINIC]: 0.16, [CINEMA]: 0.12, [OFFICE]: 0.08, [MALL]: 0.06 };
export function fans(D: Deco, plain: Room[], spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 917, spec.biome)); if (spec.start || !r.chance(FANS[spec.biome] ?? 0)) return; let n = r.weighted([[1, 5], [2, 3], [3, 1]] as const); const look = { c: r.pick([0x7d6a48, 0x4a3a2a, 0xd8d4c8]), c2: r.pick([0x6a4526, 0x3a281c, 0xc9b48a, 0xe2ded2]), w: r.pick([2.1, 1.7, 2.6, 1.4]) };
  for (const R of r.shuffle(plain.filter((q) => q.biome === spec.biome && !q.hall))) {
    const l = R.cells.filter((c) => !s.frozen[c] && overhead(D, c, 2.42, 3.5)); if (!l.length) continue; const c = r.pick(l), row = r.chance(0.5) ? 1 : g.W, up = (q: number): PropInst => D.stand(q, 'fan', 0, { ...look, l: rod(tall(D, q)), a: r.int(90), w: r.weighted([[look.w, 12], [0, 2], [-look.w, 1]] as const) }, { y: tall(D, q), seed: 1 });
    up(c); if (r.chance(0.6)) for (const o of [row, -row]) for (let i = 1; i < 5 && l.includes(c + 3 * i * o); i++) up(c + 3 * i * o); if (--n <= 0) return;
  }
}
/** how it should be washed, sewn into the corner of a room. Whatever has been washed has one, and it says that this is not how */
const CARE = [['TURN INSIDE OUT|BEFORE WASHING', 'Tbid'], ['REMOVE PEOPLE|BEFORE WASHING', 'Tbid'], ['7 PARTS WALL|3 PARTS AIR', 'TBiD'], ['SIZE: ROOM|MADE IN HERE', 'TbId'], ['DRY FLAT|KEEP AWAY|FROM DAYLIGHT', 'tbId'], ['DO NOT IRON|DO NOT TUMBLE|DO NOT WAIT', 'Tbid'], ['WASH WITH|LIKE ROOMS', 'TBID']], BADLY = ['WASH WITH|LIKE COLOURS', 'DO NOT BLEACH|DO NOT SPIN'];
export function labels(D: Deco, plain: Room[], spec: SheetSpec): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 937, spec.biome)), dye = spec.attractor?.dye;
  const sew = (R: Room, t: string, k: string, ok: (c: number) => boolean, own = false): boolean => { const l: [number, number][] = []; for (const c of R.cells) if ((own || !s.frozen[c]) && !s.wet[c] && !s.tilt[c] && !D.doorway(c) && tall(D, c) > 2.15 && (own || tall(D, c) < 4.6) && ok(c)) for (let d = 0; d < 4; d++) if (D.isWall(c, d) && D.isWall(c, (d + 3) & 3) && !D.wall[c * 4 + d] && !D.wall[c * 4 + ((d + 3) & 3)]) l.push([c, d]);
    for (const [c, d] of r.shuffle(l)) { const e = (d + 3) & 3, f = CELL / 2 - HALF - 0.004, dx = (DX[d] + DX[e]) * f, dz = (DZ[d] + DZ[e]) * f, x = (g.X(c) + 0.5) * CELL + dx - DX[e] * 0.22, z = (g.Z(c) + 0.5) * CELL + dz - DZ[e] * 0.22; if (s.props.some((p) => p.y < D.fy(c) + 1.8 && Math.hypot(p.x - x, p.z - z) < 0.72)) continue; D.stand(c, 'carelabel', (d * 90 + 180) % 360, { t, k }, { dx, dz, y: 1.72 }).fixed = own; D.wall[c * 4 + d] = D.wall[c * 4 + e] = 1; return true; } return false; };
  if (dye) { const R = g.rooms.find((q) => q.kind === 'attractor'); if (R) sew(R, BADLY[dye - 1], 'Tbid', () => true, true); } if (spec.start || !r.chance(0.3)) return; const [t, k] = r.pick(CARE);
  for (const R of r.shuffle(plain.filter((q) => !q.hall && !isSky(q.cm) && q.cells.length > 7))) if (sew(R, t, k, bright(D, R))) return;
}
export const quarter = (r: RNG, off = 0): number => (r.int(4) * 90 + (off ? r.irange(-off, off) : 0) + 360) % 360;

type Make = (D: Deco, R: Room, r: RNG, spec: SheetSpec) => PropInst | null;
export const MAKE: Record<string, Make> = {
  faced: (D, R, r) => { const q = wall(D, R, 1, false, 2.15); if (!q) return null; const a = r.int(12) * 30 + r.irange(0, 29); D.use(q); return D.on(q, 'facedclock', { d: 0.58, a, a2: Math.round((r.int(12) * 30 + a / 12) % 360), c: r.pick(SKIN), g: r.chance(0.7) ? 0x1b1918 : 0xe6e2d8 }, 1.72, r.range(-0.1, 0.1)); },
  eyes: (D, R, r) => {
    const n = r.chance(0.3) ? 3 : 1, q = wall(D, R, n, false, 2.2) ?? wall(D, R, 1, false, 2.2); if (!q) return null; D.use(q); const bg = r.pick([0x4a3a26, 0x3a2d24, 0x2f3a33, 0x4a2a26]), c = r.pick([0xa8843e, 0x3a2a1c, 0x8c8f92]); let p: PropInst | null = null;
    for (let i = 0; i < q.cells.length; i++) p = D.on(q, 'portrait', { w: 0.62, h: 0.8, bg, c, e: r.pick([0x6a4722, 0x4d6a78, 0x4f6240, 0x3a2a1a]), k: r.pick([1.5, 1.7, 1.7, 2.2]) }, 1.5, (i - (q.cells.length - 1) / 2) * CELL); return p;
  },
  ears: (D, R, r) => {
    const s = D.g.s, k = r.next(), n = k < 0.34 ? 2 : 1, q = wall(D, R, n, false, 2.2) ?? wall(D, R, 1, false, 2.2); if (!q) return null; D.use(q); const m = s.wMat[q.cells[0]];
    if (k < 0.34) { const w = Math.floor((q.cells.length * CELL - 0.35) / 0.3), h = Math.min(6, Math.floor((Math.min(tall(D, q.cells[0]), 2.6) - 0.6) / 0.3)); return D.on(q, 'ear', { n: w * h, w, m, s: 0.115 }, 0.42 + (h - 1) * 0.3, 0); }
    return D.on(q, 'ear', k < 0.8 ? { n: k < 0.5 ? 2 : 1, w: 2, m, s: 0.118 } : { n: 1, c: r.pick(SKIN), s: 0.092 }, r.pick([1.52, 1.45, 1.6]), r.range(-0.2, 0.2));
  },
  days: (D, R, r, spec) => { const q = wall(D, R, 1, false, 2.05); if (!q) return null; D.use(q); const k = Math.min(0.064, Math.floor(((tall(D, q.cells[0]) - 0.38) / 31) * 1000) / 1000), t = spec.today; return D.on(q, 'calendar', { k, on: t ? t[0] : r.irange(1, 31), sun: t ? t[1] : r.int(7) }, 0.15 + k * 31, r.range(-0.2, 0.2)); },
  fire: (D, R, r) => {
    const g = D.g, s = g.s; if (s.props.some((p) => (p.type !== 'word' && +(p.p.fl ?? 0) > 0) || p.type === 'filmscreen')) return null; const q = wall(D, R, 2, true, 2.3); if (!q) return null; const p = D.on(q, 'fireplace', { c: r.pick([0xd8d2c4, 0x5a3a26, 0xb8b2a6]) }); D.use(q, true); // everything that is not steady is one and the same thing, see Game.lamps
    const back = (q.d + 2) & 3, x = q.x + DX[back] * 2.75, z = q.z + DZ[back] * 2.75, on = [q.cells[0], q.cells[1]].map((c) => c + (DX[back] + DZ[back] * g.W) * 2);
    if (r.chance(0.75) && on.every((c) => R.cells.includes(c) && !D.taken[c] && !s.frozen[c] && s.floorH[c] === R.floor && !D.doorway(c)) && D.passable(R, on)) { const c = on[0]; D.stand(c, 'sofa', q.d * 90, { n: r.chance(0.6) ? 2 : 1, c: r.pick([0x6d5646, 0x59655c, 0x7a2f2c, 0x4a5568]) }, { dx: x - (g.X(c) + 0.5) * CELL, dz: z - (g.Z(c) + 0.5) * CELL }); for (const m of on) D.taken[m] = 2; } return p;
  },
  piano: (D, R, r) => {
    const p: PropParams = { c: r.pick(WOOD), sx: r.range(-0.2, 0.25), sa: r.irange(-22, 30) }; if (R.cells.length > 70 || r.chance(0.15)) { const c = floor(D, R, 1, 1.4); if (c >= 0) { D.hold(c, 0); const o = D.stand(c, 'piano', quarter(r, 8), p); for (const d of [0, 1, 2, 3]) { const n = c + DX[d] + DZ[d] * D.g.W; D.taken[n] = Math.max(D.taken[n], 1); } return o; } }
    const q = wall(D, R, 2, true, 1.5); if (!q) return null; D.use(q, true); return D.on(q, 'piano', p, 0, 0, { out: 0.005 });
  },
  chess: (D, R, r) => {
    const c = floor(D, R, 1, 1.1); if (c < 0) return null; const turn = r.chance(0.5) ? 0 : 90, p = D.stand(c, 'chess', turn, { c: r.pick([0x6a4526, 0x3a2418, 0x8a6a45]) }), wood: PropParams = r.chance(0.6) ? { wood: 1, c: r.pick([0x7a5434, 0x4a3020]) } : { c: r.pick([0x7a7a72, 0xb0573a, 0x3f6f87]) }; D.hold(c);
    for (const e of [1, -1]) { const a = (turn * Math.PI) / 180, l = 0.78 + (e < 0 ? r.range(0, 0.18) : 0); /* one of them has got up */ D.stand(c, 'chair', (turn + (e > 0 ? 270 : 90) + r.irange(-8, 8) + 360) % 360, wood, { dx: Math.cos(a) * e * l, dz: Math.sin(a) * e * l }); } return p;
  },
  die: (D, R, r) => { const k = R.cells.length > 60 ? r.pick([0.42, 0.7, 1.15, 1.15]) : r.pick([0.32, 0.42, 0.42, 0.6]), c = floor(D, R, 1, k + 0.1); if (c < 0) return null; D.hold(c); return D.stand(c, 'die', r.int(360), { s: k }); },
  laid: (D, R, r) => {
    const big = R.cells.length > 24 ? floor(D, R, 2, 1.2) : -1, c = big >= 0 ? big : floor(D, R, 1, 1.2); if (c < 0) return null; const n = big >= 0 ? r.irange(3, 4) : 2, turn = r.chance(0.5) ? 0 : 90, a = (turn * Math.PI) / 180, w = r.pick([0x7a5434, 0x4a3020, 0x2b1c14]); if (big >= 0) { D.hold(c, 1); } else D.hold(c);
    const p = D.stand(c, 'laidtable', turn, { n }); for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const u = (i - (n - 1) / 2) * 0.66, v = e * (0.48 + 0.24); D.stand(c, 'chair', (turn + (e > 0 ? 0 : 180) + r.irange(-4, 4) + 360) % 360, { wood: 1, c: w }, { dx: Math.cos(a) * u - Math.sin(a) * v, dz: Math.sin(a) * u + Math.cos(a) * v }); } return p;
  },
  signal: (D, R, r) => { const c = floor(D, R, 1, 2.35); if (c < 0) return null; D.hold(c); return D.stand(c, 'trafficlight', quarter(r), { h: Math.round(Math.min(2.45, tall(D, c) - 0.4) * 100) / 100 }); },
  snow: (D, R, r) => { const v = r.weighted([[0, 3], [1, 3], [2, 1.6]] as const), c = floor(D, R, 1, v === 1 ? 1.7 : 0.8); if (c < 0) return null; D.hold(c, 0, v === 2 ? 1 : 2); return D.stand(c, 'snowman', quarter(r, 12), { v }); },
  xmas: (D, R, r) => {
    const v = isSky(R.cm) ? 0 : r.weighted([[0, 3], [1, 3], [2, 1.8]] as const), c = floor(D, R, 1, 2.05); if (c < 0) return null; const up = tall(D, c), h = Math.round(Math.min(1.9, up - (v === 0 ? 0.72 : 0.2)) * 100) / 100; D.hold(c); return D.stand(c, 'xmastree', r.int(360), { v, h, room: Math.round(up * 100) / 100 });
  },
  bike: (D, R, r) => {
    const g = D.g, s = g.s, some = r.shuffle([0, 1, 2, 3, 4, 5]); if (R.cells.length > 34 && r.chance(0.45)) { const q = D.long(R, 3); // locked up in a row, one attempt after the other
      if (q) { D.use(q, true); const back = (q.d + 2) & 3, a = (q.yaw * Math.PI) / 180, deep = q.cells.every((c) => D.taken[c + DX[back] + DZ[back] * g.W] === 2); if (deep && q.cells.every((c) => !s.wet[c] && s.floorH[c] === R.floor)) { const out = 0.4; let p: PropInst | null = null; D.on(q, 'bikerack', { n: 5, g: 0.62 }, 0, 0, { out }); for (let i = 0; i < 5; i++) { if (r.chance(0.12)) continue; const t = (i - 2) * 0.62; p = D.stand(q.cells[0], 'bicycle', (q.d * 90 + r.irange(-3, 3) + 360) % 360, { v: some[i], c: r.pick(PAINT), lean: r.irange(1, 5) }, { dx: q.x + Math.cos(a) * t - DX[q.d] * (out + 0.56) - (g.X(q.cells[0]) + 0.5) * CELL, dz: q.z + Math.sin(a) * t - DZ[q.d] * (out + 0.56) - (g.Z(q.cells[0]) + 0.5) * CELL }); } return p; } return null; } }
    const p = { v: some[0], c: r.pick(PAINT), lean: 6 }, q = r.chance(0.7) ? wall(D, R, 2, true, 1.4) : null; if (q) { D.use(q, true); return D.on(q, 'bicycle', p, 0, 0, { out: some[0] === 2 ? 0.48 : 0.4, yaw: r.chance(0.5) ? 90 : 270 }); } const c = floor(D, R, 1, 1.2); if (c < 0) return null; D.hold(c); return D.stand(c, 'bicycle', r.int(360), p);
  },
};

/** the second lot */
Object.assign(MAKE, {
  policeman: (D, R, r) => { const q = crossing(D, R, r, 3, 1); return q && put(D, q, 'speedbump', q.yaw + r.int(2) * 180, { m: D.g.s.fMat[q.c] }); },
  zebra: (D, R, r) => { for (const [n, k] of [[5, 3.4], [4, 2.72], [3, 2.04]]) { const q = crossing(D, R, r, n, n, R.biome === MUSEUM ? 2 : 1); if (q) return put(D, q, 'zebracross', q.yaw + r.int(2) * 180, { k }); } return null; },
  manhole: (D, R, r) => { const v = r.chance(0.42) ? 1 : 0, big = crossing(D, R, r, 2, 2, 1), q = big ?? (v ? null : crossing(D, R, r, 2, 1, 1)); if (!q) return null; if (!big) return put(D, q, 'manhole', q.yaw + 90 + r.int(2) * 180, { v }); const a = q.yaw + r.int(2) * 180, t = (a * Math.PI) / 180, g = D.g; for (const i of [-0.6, 0.6]) for (const j of [-0.6, 0.6]) { const c = Math.floor((q.z + j) / CELL) * g.W + Math.floor((q.x + i) / CELL); D.taken[c] = 2; } return put(D, { ...q, x: q.x - Math.cos(t) * 0.44, z: q.z - Math.sin(t) * 0.44 }, 'manhole', a, v ? { v } : { v, lid: 1 }); /* so that there is room for the lid */ },
  fork: (D, R, r) => { const q = crossing(D, R, r, 2, 2, R.biome === STUDIO ? 2 : 1), g = D.g; if (!q || tall(D, q.c) < 2.3) return null; for (const o of [0, -1, -g.W, -g.W - 1]) D.taken[q.c + o] = 2; return put(D, q, 'roadfork', r.int(360), {}); },
  palm: (D, R, r) => { const c = floor(D, R, 1, 2.15); if (c < 0) return null; D.hold(c); return D.stand(c, 'palmtree', r.int(360), { c: r.pick([0xd8d3c6, 0x8a4f34, 0x3c4246, 0xe9e6de]), h: Math.round(Math.min(1.72, tall(D, c) - 0.52) * 100) / 100 }); },
  coat: (D, R, r) => { const p = { c: r.pick(COATS), h: r.pick([0x2b2724, 0x1b1b1e, 0x211e1c]) }; if (r.chance(0.75)) { const q = wall(D, R, 1, true, 1.95); if (q) { D.use(q, true); return D.on(q, 'coatstand', p, 0, r.range(-0.08, 0.08), { out: 0.36, yaw: r.irange(-14, 14) }); } } const c = floor(D, R, 1, 1.95); if (c < 0) return null; D.hold(c); return D.stand(c, 'coatstand', r.int(360), p); },
  books: (D, R, r) => { const q = wall(D, R, 1, true, 1.3); if (!q) return null; D.use(q, true); return D.on(q, 'spines', { w: 1, n: 2, c: r.pick([0x5e4028, 0x7a5a3a, 0x3a2a20]) }); },
  computer: (D, R, r) => { const q = wall(D, R, 2, true, 1.6); if (!q) return null; D.use(q, true); const p = D.on(q, 'computer', {}), a = (q.yaw * Math.PI) / 180, g = D.g, b = q.cells.map((c) => c + DX[(q.d + 2) & 3] + DZ[(q.d + 2) & 3] * g.W); if (b.every((c) => R.cells.includes(c) && D.taken[c] < 2 && !g.s.frozen[c])) { D.on(q, 'swivel', { c: r.pick([0x2f3a44, 0x3a3a3a, 0x5a4a3a]) }, 0, 0.1, { out: 1.02, yaw: 180 + r.irange(-24, 24) }); } void a; return p; },
  people: (D, R, r) => { const q = wall(D, R, 1, true, 1.7); if (!q) return null; D.use(q, true); const g = D.g, s = g.s, p = D.on(q, 'peoplebox', { c: r.pick([0x6a452a, 0x4a2f1e, 0x8a6a44]), s: r.pick([0x7a3b2e, 0x4a5a44, 0x3f566a]), m: r.pick([M.wpOchre, M.wpMoss, M.damaskGreen]) }), o = DX[(q.d + 2) & 3] + DZ[(q.d + 2) & 3] * g.W, c = q.cells[0] + 2 * o; if (R.cells.includes(q.cells[0] + o) && R.cells.includes(c) && !D.taken[c] && !s.frozen[c] && s.floorH[c] === s.floorH[q.cells[0]] && D.passable(R, [c])) { D.stand(c, 'chair', (q.d * 90 + r.irange(-9, 9) + 360) % 360, r.chance(0.5) ? { wood: 1, c: 0x6a4a30 } : { c: r.pick([0x7a7a72, 0xb0573a]) }, { dx: DX[q.d] * 0.2, dz: DZ[q.d] * 0.2 }); D.taken[c] = 2; } return p; },
  winter: (D, R, r) => { const q = D.long(R, 1); if (!q || tall(D, q.cells[0]) < 1.95 || D.g.s.wet[q.cells[0]] || D.g.s.tilt[q.cells[0]]) return null; D.use(q, true); return D.on(q, 'winterbox', { c: r.pick([0xe3ddc9, 0xcfd8d4, 0xd8c9a8]), a: r.irange(98, 116) }, 0, -0.06); },
  fan: (D, R, r) => { const c = above(D, R, 2.42, 3.7); if (c < 0) return null; const h = tall(D, c); D.taken[c] = 1; return D.stand(c, 'bladefan', 0, { l: rod(h), a: r.int(90), c: r.pick([0x8f8b80, 0x6a5a40]) }, { y: h }); },
  rain: (D, R, r) => { const c = above(D, R, 2.2, 7); if (c < 0) return null; D.hold(c, 0, 1); return D.stand(c, 'umbrella', r.int(360), { l: Math.round((tall(D, c) - 2) * 100) / 100, c: r.pick([0x17181d, 0x17181d, 0x5a1c20, 0x20304a]) }); },
  taps: (D, R) => { const q = wall(D, R, 1, true, 1.8); if (!q) return null; D.use(q, true); return D.on(q, 'hotcold', {}); },
  flowers: (D, R, r) => { const many = R.cells.length > 16 && r.chance(0.7), q = D.long(R, many ? 2 : 1); if (!q || q.cells.some((c) => D.g.s.wet[c] || D.g.s.tilt[c])) return null; D.use(q, true); return D.on(q, 'flowerbed', { n: many ? r.pick([2, 3, 3]) : 1, c: r.pick([0x6f8a5a, 0x7a4f3a, 0x5a6f86, 0xb8a884]) }, 0, 0); },
  cat: (D, R, r) => { const c = floor(D, R, 1, 0.8); if (c < 0) return null; D.hold(c); return D.stand(c, 'ninecat', r.int(360), { c: r.pick([0x8a7a66, 0x9a6a3c, 0x6f6f72]) }); },
  grand: (D, R, r) => { const q = wall(D, R, 1, true, 2.32); if (!q) return null; D.use(q, true); const a = r.int(12) * 30 + r.irange(0, 29); return D.on(q, 'grandfather', { a, a2: Math.round((r.int(12) * 30 + a / 12) % 360), c: r.pick([0x5a3420, 0x3a2418, 0x7a5230]) }); },
  // and the third, about the sea
  seahorse: (D, R, r) => { const c = floor(D, R, 1, 2.5); if (c < 0) return null; D.hold(c); return D.stand(c, 'seahorse', quarter(r, 12), { c: r.pick([0x5e3d25, 0x5e3d25, 0x3a2a20, 0x77736c]) }); },
  mermaid: (D, R, r) => { const c = floor(D, R, 1, 1.75); if (c < 0) return null; D.hold(c); return D.stand(c, 'mermaid', quarter(r, 14), { c: r.pick([0x4a5a6a, 0x6a3a3a, 0x4a5a44, 0x5a4a5e]) }); },
  lighthouse: (D, R, r) => { const c = floor(D, R, 1, 2.42); if (c < 0) return null; const up = tall(D, c), free = overhead(D, c, 2.9, 4.6); D.hold(c); return D.stand(c, 'lighthouse', quarter(r, 9), { h: Math.round(Math.max(0.45, Math.min(up > 4.5 ? 1.35 : 0.95, up - 1.97)) * 100) / 100, n: r.int(32), c: r.pick([0xd9d4c4, 0xe6cfa8, 0xb9cbd6]), ...(free ? { top: Math.round(up * 100) / 100 } : {}) }); },
  bottle: (D, R, r) => { const q = crossing(D, R, r, 3, 2, 2); if (!q) return null; for (const c of around(D, q, 1.35, 0.6)) D.taken[c] = 2; return put(D, q, 'shipbottle', q.yaw + 90 + r.int(2) * 180 + r.irange(-7, 7), { k: r.int(4) }); },
  sword: (D, R, r) => { const q = wall(D, R, 2, false, 2.15); if (!q) return null; D.use(q); return D.on(q, 'swordfish', { c: r.pick([0x5a3a22, 0x3a2418, 0x7a5230]) }, r.range(1.6, 1.7), 0); },
  shell: (D, R, r) => { const q = wall(D, R, 1, true, 1.4); if (!q) return null; D.use(q, true); return D.on(q, 'seashell', { c: r.pick([0x1c1b1a, 0x1c1b1a, 0x5a1c20, 0xd8d0bc]), w: r.pick([0x5a3a24, 0x3a2418, 0x7a5230]) }, 0, r.range(-0.1, 0.1), { out: 0.34, yaw: r.irange(-12, 12) }); },
} satisfies Record<string, Make>);
/** three or four of them in the last row */
const n4 = (r: RNG): 3 | 4 => (r.chance(0.6) ? 4 : 3);
/** a piece of wall for what reaches two cells into the room, and nothing there yet */
const bay = (D: Deco, R: Room, n: number, high: number): Run | null => { const g = D.g, s = g.s, was = D.taken.slice(), ok = bright(D, R), q = D.long(R, n); if (!q) return null; const o = DX[(q.d + 2) & 3] + DZ[(q.d + 2) & 3] * g.W; if (q.cells.every((c) => !s.wet[c] && !s.tilt[c] && tall(D, c) > high && ok(c) && R.cells.includes(c + o) && !was[c + o] && !s.wet[c + o])) return q; for (const c of q.cells) D.taken[c + o] = was[c + o]; return null; };
/** the middle of a cell, and what stands there is that way round: for around() */
const spot = (D: Deco, c: number, yaw: number): { x: number; z: number; yaw: number } => ({ x: (D.g.X(c) + 0.5) * CELL, z: (D.g.Z(c) + 0.5) * CELL, yaw });
// the third lot, see props_horse.ts and props_third.ts
Object.assign(MAKE, {
  bulbs: (D, R, r) => { const q = wall(D, R, 1, true, 1.5); if (!q) return null; D.use(q, true); return D.on(q, 'bulbbed', { c: r.pick([0x8b8f88, 0x7a4f3a, 0x5a6f86, 0xb8a884]) }, 0, 0, { out: 0.31 }); },
  arms: (D, R, r) => { const c = above(D, R, 2.52, 5.4); if (c < 0) return null; const h = tall(D, c), top = h >= 3.1; D.taken[c] = Math.max(D.taken[c], 1); return D.stand(c, 'armlamp', r.int(45), { l: Math.round(Math.max(0.3, Math.min(2, h - (top ? 2.76 : 2.36))) * 100) / 100, s: r.pick([0x1b1b20, 0x1b1b20, 0x232a36, 0x3a3630]), c: r.pick(SKIN), ...(top ? { top: 1 } : {}) }, { y: h }); },
  mare: (D, R, r) => { // it stands with its head over the pillow
    const q = bay(D, R, 2, 2.1); if (!q) return null; const g = D.g, s = g.s, e = r.chance(0.5) ? 1 : -1, o = DX[(q.d + 2) & 3] + DZ[(q.d + 2) & 3] * g.W, c = q.cells[e > 0 ? 0 : 1] + 2 * o; if (!R.cells.includes(c) || D.taken[c] > 1 || s.frozen[c] || s.wet[c] || s.tilt[c] || D.doorway(c) || !D.passable(R, [c])) return null; D.use(q, true); D.taken[c] = 2;
    D.on(q, 'bed', { w: 1, l: 2, c: r.pick([0x6b2f2a, 0x4d5a52, 0x54596a, 0xb9ae98]), wood: r.pick([0x5a3a24, 0x3a2418, 0x8a6a4a]) }, 0, -0.57 * e); return D.on(q, 'nightmare', { turn: 42 * e, c: r.pick([0x2b231e, 0x1d1b1c, 0x2b231e]) }, 0, 0.47 * e, { out: 1.52, yaw: 180 + 12 * e });
  },
  horse: (D, R, r) => { const c = floor(D, R, 1, 2.1); if (c < 0) return null; const yaw = quarter(r, 12); for (const k of around(D, spot(D, c, yaw + 90), 1.15, 0.2)) D.taken[k] = 2; return D.stand(c, 'clotheshorse', yaw, { c: r.pick([0xb9b2a6, 0x9a7a5a, 0xd8d2c4]), turn: r.pick([-24, 24]) }); },
  time: (D, R, r) => { const q = wall(D, R, 2, false, 2.25); if (!q) return null; D.use(q); for (const c of q.cells) D.taken[c] = Math.max(D.taken[c], 1); return D.on(q, 'timefly', { n: r.irange(4, 6) }, 0, 0.1); },
  catseyes: (D, R, r) => { for (const n of [7, 5, 3]) { const q = crossing(D, R, r, 0, n, R.biome === STUDIO || R.biome === UTILITY ? 2 : 0); if (q) return put(D, q, 'catseyes', q.yaw, { n }); } return null; },
  pool: (D, R, r) => { const c = floor(D, R, 1, 1.5); if (c < 0) return null; const yaw = r.int(4) * 90, h = tall(D, c), up = h >= 2.35 && overhead(D, c, 2.35, 4.2); for (const k of around(D, spot(D, c, yaw), 1.0, 0.3)) D.taken[k] = 2; return D.stand(c, 'pooltable', yaw, { c: r.pick([0x5a3420, 0x3a2418, 0x7a5230]), ...(up ? { y: Math.round(h * 100) / 100 } : {}) }); },
  cone: (D, R, r) => { const c = floor(D, R, 1, 1.5); if (c < 0) return null; D.hold(c); return D.stand(c, 'icecone', quarter(r, 20), {}); },
  turn: (D, R, r) => {
    const c = floor(D, R, 1, 1.2); if (c < 0) return null; const yaw = quarter(r, 8), a = (yaw * Math.PI) / 180, w = r.pick([0x7a5434, 0x4a3020, 0x2b1c14]); D.hold(c);
    for (const e of [-1, 1]) D.stand(c, 'chair', (yaw + (e > 0 ? 0 : 180) + r.irange(-9, 9) + 360) % 360, { wood: 1, c: w }, { dx: -Math.sin(a) * e * 0.8, dz: Math.cos(a) * e * 0.8 }); return D.stand(c, 'turntable', yaw, { c: r.pick([0x8f1d1f, 0x1f4a6a, 0xb8862c]) });
  },
  river: (D, R, r) => { const q = bay(D, R, 2, 1.6); if (!q) return null; D.use(q, true); return D.on(q, 'riverbed', { q: r.pick([0x54707f, 0x7a3a34, 0x5d6b4a]), c: r.pick([0x2b2a29, 0x2b2a29, 0xe4e0d4]) }); },
  iron: (D, R, r) => { const q = wall(D, R, 2, true, 1.5); if (!q) return null; D.use(q, true); return D.on(q, 'ironed', { c: r.pick([0x7d1f1b, 0x1f1f22, 0x3f5a48, 0xd8cdb4]), c1: r.pick([0x8a5a34, 0x5a3420]) }); },
  potato: (D, R, r) => { const c = floor(D, R, 1, 0.8); if (c < 0) return null; D.hold(c); return D.stand(c, 'potatoes', quarter(r, 16), {}); },
  egg: (D, R, r) => { const c = floor(D, R, 1, 1.8); if (c < 0) return null; D.hold(c); return D.stand(c, 'egghouse', quarter(r, 10), { ch: r.pick([0x8f3226, 0x4d5a3c, 0x3f5672, 0x9a7a4a]) }); },
  shadow: (D, R, r) => { const two = wall(D, R, 2, false, 1.95), q = two ?? wall(D, R, 1, false, 1.95); if (!q) return null; D.use(q); for (const c of q.cells) D.taken[c] = Math.max(D.taken[c], 1); return D.on(q, 'shadowhook', two ? { n: 4, on: r.pick([1, 2, 3, 5, 6, 9, 10, 11, 13, 14]) } : { n: 2, on: r.pick([1, 2]) }); },
  shower: (D, R, r) => { const q = wall(D, R, 1, true, 2.36); if (!q) return null; D.use(q, true); void r; return D.on(q, 'raincloud', { y: Math.round(Math.min(2.02, tall(D, q.cells[0]) - 0.47) * 100) / 100 }); },
} satisfies Record<string, Make>);
// the fourth lot: props_fourth.ts and those after it
/** nothing that hangs from the ceiling where something will stand that reaches up to it: its middle, half of its length and of its width, across it that way */
const clear = (D: Deco, x: number, z: number, rad: number, from: number): boolean => !D.g.s.props.some((p) => p.y > from && !p.ident && Math.hypot(p.x - x, p.z - z) < rad + Math.max(0, Number(p.p.l ?? 0) * 0.4));
/** all the cells under something that is l long (half of it, across the way it looks) and w deep, and nothing else goes there any more */
const hold = (D: Deco, c: number, yaw: number, l: number, w: number, v = 2): void => { for (const k of around(D, spot(D, c, yaw), l, w)) D.taken[k] = Math.max(D.taken[k], v); };
Object.assign(MAKE, {
  guitar: (D, R, r) => { const p = { c: r.pick([0xd99a50, 0xd99a50, 0xc97a3a, 0xe2b06a]), c2: r.pick([0x54230f, 0x3a1a10, 0x5e3417]) }; if (r.chance(0.55)) { const q = wall(D, R, 1, true, 1.4); if (q) { D.use(q, true); return D.on(q, 'torsoguitar', p, 0, r.range(-0.1, 0.1), { out: 0.47, yaw: r.irange(-14, 14) }); } } const c = floor(D, R, 1, 1.2); if (c < 0) return null; D.hold(c); return D.stand(c, 'torsoguitar', quarter(r, 20), p); },
  needle: (D, R, r) => { const c = floor(D, R, 1, 1.4); if (c < 0) return null; const yaw = r.int(360); hold(D, c, yaw, 0.8, 0.8); return D.stand(c, 'haystack', yaw, { eye: r.pick([0x5d7f8c, 0x5a7a52, 0x6a4a2c]) }); },
  bats: (D, R, r) => { const c = above(D, R, 2.5, 4.3); if (c < 0) return null; const h = tall(D, c), low = h < 3.2; D.taken[c] = Math.max(D.taken[c], low ? 2 : 1); return D.stand(c, 'sleepbats', r.int(2) * 90, { n: r.irange(13, 19), ...(low ? { low: 1 } : {}) }, { y: h }); },
  watchdog: (D, R, r) => {
    const p = { c: r.pick([0x3f5a48, 0x7a3a2c, 0x4a5566, 0x6a5236]), g: r.pick([0xc6a050, 0xc6a050, 0xc9ccd0]), turn: r.irange(4, 20) }; if (r.chance(0.7)) { const q = bay(D, R, 1, 1.2); if (q) { D.use(q, true); return D.on(q, 'watchdog', p, 0, 0, { out: 0.55 }); } }
    const c = floor(D, R, 1, 1.1); if (c < 0) return null; const yaw = r.int(4) * 90; hold(D, c, yaw + 90, 1.1, 0.2); return D.stand(c, 'watchdog', yaw, p);
  },
  pigeon: (D, R, r) => { const q = wall(D, R, 2, true, 2.05); if (!q) return null; D.use(q, true); return D.on(q, 'pigeonholes', { c: r.pick([0xb98a55, 0xa9763f, 0xc9a26a]), n: r.irange(8, 11) }, 0, r.range(-0.3, 0.3), { out: 0.005 }); },
  mower: (D, R, r) => { const c = floor(D, R, 1, 1.25); if (c < 0) return null; const yaw = quarter(r, 25); hold(D, c, yaw + 90, 1.0, 0.2); return D.stand(c, 'lawnmower', yaw, { c: r.pick([0xe9e2d0, 0xe9e2d0, 0xd8cbb0, 0x4a4038]) }); },
  vacuum: (D, R, r) => { const q = bay(D, R, 2, 1.2); if (!q) return null; D.use(q, true); return D.on(q, 'vacuum', { c: r.pick([0x7c7977, 0x7c7977, 0x8a6f62, 0x5f6a72]), c2: r.pick([0x7f2320, 0x2c4a5e, 0x2f4a36]), turn: r.pick([-20, 14, 24]) }, 0, -0.36, { out: 0.004 }); },
  mouse: (D, R, r) => {
    const q = wall(D, R, 2, true, 1.6); if (!q) return null; D.use(q, true); const t = r.range(-0.3, 0.3), g = D.g, back = (q.d + 2) & 3, b = q.cells.map((c) => c + DX[back] + DZ[back] * g.W); D.on(q, 'desk', { w: 1.4, hs: 1 }, 0, t); D.on(q, 'monitor', { k: r.pick([0, 3, 3]) }, 0.732, t + 0.08, { out: 0.32, yaw: r.irange(-6, 6) }); D.on(q, 'keyboard', {}, 0.732, t + 0.06, { out: 0.52, yaw: r.irange(-3, 3) });
    if (b.every((c) => R.cells.includes(c) && D.taken[c] < 2 && !g.s.frozen[c]) && D.passable(R, [b[0]])) D.on(q, 'swivel', { c: r.pick([0x2f3a44, 0x3a3a3a, 0x5a4a3a]) }, 0, t - 0.02, { out: 1.1, yaw: 180 + r.irange(-28, 28) }); return D.on(q, 'deskmouse', { top: 0.732, c: r.pick([0x8a7866, 0x9a9a98, 0x6a5a4c]), turn: r.irange(-22, 10) }, 0, t - 0.33, { out: 0.47 });
  },
  hotdog: (D, R, r) => { const q = wall(D, R, 2, true, 1.9); if (!q) return null; D.use(q, true); return D.on(q, 'hotdog', { c: r.pick([0x8a3f1c, 0x8a3f1c, 0x5a2c18]), c2: r.pick([0x9c2a22, 0x2f5a6e, 0xc79a2c]) }, 0, 0, { out: 0.36 }); },
  candles: (D, R, r) => { const q = crossing(D, R, r, 2, 2, 2); if (!q || tall(D, q.c) < 2) return null; for (const o of [0, -1, -D.g.W, -D.g.W - 1]) D.taken[q.c + o] = 2; return put(D, q, 'waxes', q.yaw + r.int(4) * 90 + r.irange(-8, 8), { s: r.int(9), c: r.pick([0xe9dfc6, 0xe9dfc6, 0xd9c49a, 0xe6d3cc]) }); },
  phones: (D, R, r) => { const q = wall(D, R, 1, true, 1.6); if (!q) return null; D.use(q, true); const top = 0.94; D.on(q, 'plinth', { w: 0.42, l: 0.42, h: top, c: r.pick([0xe9e6da, 0x3a2a20, 0x8a8f8c]) }, 0, 0, { out: 0.32 }); return D.on(q, 'headphones', { top, c: r.pick([0xb02a24, 0x1c1c1e, 0xd9d0b8, 0x2f5a48]) }, 0, 0, { out: 0.32, yaw: r.irange(-12, 12) }); },
  rail: (D, R, r) => { for (const n of r.chance(0.4) ? [4, 3, 2] : [3, 2]) { const q = wall(D, R, n, false, 2); if (!q || q.cells.length < n) continue; D.use(q); for (const c of q.cells) D.taken[c] = Math.max(D.taken[c], 1); return D.on(q, 'handsrail', { n: Math.floor((n * CELL - 0.42) / 0.31) }, 0.92, 0); } return null; },
  comb: (D, R, r) => { const q = wall(D, R, 1, false, 2); if (!q) return null; D.use(q); return D.on(q, 'toothcomb', { c: r.pick([0x5a3018, 0x1c1a19, 0xa8712c]), gap: r.irange(2, 14) }, r.range(1.44, 1.54), r.range(-0.15, 0.15)); },
  shoes: (D, R, r) => { const p = { c: r.pick([0x54301c, 0x54301c, 0x1f1b1a, 0x6a2f22]), eye: r.pick([0x6f4a24, 0x5d7f8c, 0x5a7a52]) }, q = wall(D, R, 1, true, 1.2); if (!q) return null; D.use(q); D.taken[q.cells[0]] = 1; return D.on(q, 'tongueshoes', p, 0, r.range(-0.22, 0.22), { out: 0.3, yaw: r.irange(-6, 6) }); },
  family: (D, R, r) => { const c = floor(D, R, 1, 1.95); if (c < 0) return null; D.hold(c); return D.stand(c, 'familytree', quarter(r, 14), { h: Math.round(Math.min(2.35, tall(D, c) - 0.1) * 100) / 100, c: r.pick([0x8a4a30, 0xd8d0be, 0x3f5a52, 0x2f3a46]) }); },
  trunk: (D, R, r) => { const c = floor(D, R, 1, 2.1); if (c < 0) return null; D.hold(c); return D.stand(c, 'trunktree', quarter(r, 16), { h: Math.round(Math.min(2.6, tall(D, c) - 0.12) * 100) / 100 }); },
  houseplant: (D, R, r) => { const p = { c: r.pick([0xe6e0d2, 0x8a4a30, 0x3f5a6a, 0xd9b23c]) }; if (r.chance(0.75)) { const q = wall(D, R, 1, true, 1.8); if (q) { D.use(q, true); return D.on(q, 'houseplant', p, 0, r.range(-0.08, 0.08), { out: 0.5, yaw: r.irange(-10, 10) }); } } const c = floor(D, R, 1, 1.75); if (c < 0) return null; D.hold(c); return D.stand(c, 'houseplant', quarter(r, 14), p); },
  spring: (D, R, r) => { const c = floor(D, R, 1, 1.6); if (c < 0) return null; D.hold(c); return D.stand(c, 'steelspring', r.int(360), { c: r.pick([0xa9b0b5, 0xa9b0b5, 0x5a4034, 0x8f1f1b]) }); },
  sleepbag: (D, R, r) => { const q = bay(D, R, 1, 1.2); if (!q) return null; D.use(q, true); return D.on(q, 'sleepingbag', { s: r.int(99), c: r.pick([0x6b4326, 0x3a2620, 0x7a2f22]), c2: r.pick([0x5f7793, 0x8a5a50, 0x6a7a5c]), c3: r.pick([0x7d3b34, 0x4d5a6b, 0x5f6b4a]) }, 0, 0, { out: 0.06 }); },
  bunk: (D, R, r) => { // as high as the room
    for (let i = 0; i < 2; i++) { const q = bay(D, R, 2, 2.2); if (!q) return null; const g = D.g, s = g.s, h = tall(D, q.cells[0]), o = DX[(q.d + 2) & 3] + DZ[(q.d + 2) & 3] * g.W, all = q.cells.concat(q.cells.map((c) => c + o)); D.use(q, true); if (h > 3.05 || all.some((c) => tall(D, c) !== h || isSky(s.cMat[c])) || !clear(D, q.x + (DX[(q.d + 2) & 3]) * 1.1, q.z + DZ[(q.d + 2) & 3] * 1.1, 1.05, D.fy(q.cells[0]) + 1.2)) continue; return D.on(q, 'bunkbed', { h: Math.round(h * 100) / 100, c: r.pick([0x5d7284, 0x7a3a34, 0x5d6b4a, 0xb9ae98]), wood: r.pick([0x9a7a5a, 0x5a3a24, 0xd8d2c4]) }, 0, -0.1, { out: 0.02 }); } return null;
  },
  sleepers: (D, R, r) => { const q = crossing(D, R, r, 3, 2, 2); if (!q) return null; for (const c of around(D, q, 1.4, 0.9)) D.taken[c] = 2; return put(D, q, 'sleepers', q.yaw + r.int(2) * 180, {}); },
  paint: (D, R, r) => { const q = wall(D, R, 2, true, 2.2); if (!q) return null; D.use(q, true); return D.on(q, 'wetcoats', { c: r.pick([0x6f8f7c, 0x9a6a4c, 0x5f7a94, 0xb59a4c, 0x8a4a48]) }, 0, 0, { out: 0.004 }); },
  boot: (D, R, r) => { const q = crossing(D, R, r, 2, 4, R.biome === STUDIO || R.biome === MALL ? 2 : 1); if (!q || tall(D, q.c) < 2) return null; for (const c of around(D, { ...q, yaw: q.yaw + 90 }, 2.1, 0.7)) D.taken[c] = 2; return put(D, q, 'bootcar', q.yaw + r.int(2) * 180, { c: r.pick([0x6f8389, 0x7a2f2c, 0xc9bfa2, 0x2f3a46, 0x4f6048]), c3: r.pick([0xd9bd7e, 0xd9bd7e, 0xe6dfcc]), c4: r.pick([0x8a2a2c, 0x2f4a6a, 0x3a5a3c]) }); },
  fans: (D, R, r) => { // two rows and a half, and whoever they are waiting for would stand where the paper lies
    const q = crossing(D, R, r, 3, 3, 2); if (!q || tall(D, q.c) < 1.9) return null; const yaw = q.yaw + r.int(4) * 90, a = (yaw * Math.PI) / 180, C = Math.cos(a), S = Math.sin(a), at = (x: number, z: number): { x: number; z: number; c: number } => { const X = q.x + x * C - z * S, Z = q.z + x * S + z * C; return { x: X, z: Z, c: Math.floor(Z / CELL) * D.g.W + Math.floor(X / CELL) }; }; let first: PropInst | null = null;
    const cream = [0xe9e6da, 0xe9e6da, 0x9fb8a8, 0xd8c9a0, 0x3a3c40, 0xb9a7a0]; for (const [n, z, h] of [[3, 0.28, 0.98], [4, 0.84, 1.18], [n4(r), 1.38, 1.4]] as const) for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.66 + r.range(-0.07, 0.07), Z = z + r.range(-0.08, 0.08), k = at(x, Z), to = (Math.atan2(-x, Z + 1.05) * 180) / Math.PI; D.taken[k.c] = 2; const o = put(D, k, 'fanstand', yaw + to, { h: Math.round((h + r.range(-0.07, 0.07)) * 100) / 100, s: r.pick([0.88, 1, 1, 1.12]), c: r.pick(cream), ph: r.int(20) / 20, sw: r.irange(26, 46), n: r.irange(1, 6) }); if (n === 3 && i === 1 && z < 0.5) first = o;
    }
    return first;
  },
} satisfies Record<string, Make>);
/** the cells under something l long (half of it, along the way across) and w wide */
export const around = (D: Deco, q: { x: number; z: number; yaw: number }, l: number, w: number): Set<number> => { const g = D.g, o = new Set<number>(), a = (q.yaw * Math.PI) / 180; for (let i = -l; i <= l + 0.01; i += l / 4) for (const j of [-w, 0, w]) o.add(Math.floor((q.z + Math.sin(a) * i + Math.cos(a) * j) / CELL) * g.W + Math.floor((q.x + Math.cos(a) * i - Math.sin(a) * j) / CELL)); return o; };
/** how far in front of it the paper lies if there is no wall to put it on */
const AHEAD: Record<string, number> = { seahorse: 1.2, mermaid: 1.25, lighthouse: 1.4, bottle: 1.75, shell: 0.85, piano: 1.5, bike: 1.15, policeman: 0.85, manhole: 1.35, palm: 1, rain: 1.05, fork: 1.15, winter: 1.7, bulbs: 0.72, mare: -1.7, horse: 1.75, time: 0.9, pool: 1.05, turn: 1.45, river: 2.7, iron: 1.2, egg: 1.35, shadow: 0.8, shower: 1.35, guitar: 0.85, needle: 1.35, bats: 1, watchdog: 2.05, pigeon: 0.95, mower: 1.3, vacuum: 2.4, mouse: 1.2, hotdog: 0.85, candles: 1.5, phones: 0.85, rail: 0.75, comb: 0.8, shoes: 0.95, family: 1.05, trunk: 1.35, houseplant: 0.9, spring: 1.1, sleepbag: 2.35, bunk: 2.4, sleepers: 1.6, paint: 1.1, boot: 2.6, fans: 1.33 };

/** what has got up and gone. It stands with its face to the wall, if that is what it has at the front, or it sits down and waits for somebody */
function stray(D: Deco, R: Room, r: RNG): PropInst | null {
  const type = r.weighted([['bodychair', 6], ['footlamp', 2.4], ['bodytable', 1.6]] as const); if (type === 'bodychair' && r.chance(0.55)) { const q = wall(D, R, 1, true, 1.9); if (q) { D.use(q, true); return D.on(q, type, { v: 2 }, 0, 0, { out: 0.62, yaw: 180 }); } }
  const c = floor(D, R, 1, type === 'bodytable' ? 1.1 : 0.8); if (c < 0) return null; D.hold(c); return D.stand(c, type, r.int(360), type === 'footlamp' ? { on: 1, i: 6, bow: r.pick([0, 0, 24]) } : { v: type === 'bodytable' ? 2 : r.chance(0.55) ? 0 : 2 });
}

/** what they were told, on the wall next to it. If there is none near enough, it lies in front of it */
export function slip(D: Deco, R: Room, r: RNG, id: string, p: PropInst): void {
  const g = D.g, s = g.s, i = TOLD.findIndex((q) => q.id === id); let best = -1, near = 3.3; for (const c of R.cells) if (!s.frozen[c] && D.taken[c] < 2 && !D.doorway(c) && !s.wet[c] && !s.tilt[c] && Math.abs(s.floorH[c] - R.floor) < 35 && tall(D, c) > 2) for (let d = 0; d < 4; d++) { if (D.wall[c * 4 + d] || !D.isWall(c, d)) continue; const l = Math.hypot((g.X(c) + 0.5 + DX[d] * 0.43) * CELL - p.x, (g.Z(c) + 0.5 + DZ[d] * 0.43) * CELL - p.z); if (l < near) { near = l; best = c * 4 + d; } }
  if (best >= 0 && id !== 'fans') { const q = D.at([best >> 2], best & 3); D.on(q, 'slip', { i, tilt: r.irange(-5, 5) }, r.range(1.46, 1.56), r.range(-0.12, 0.12)); D.use(q); return; }
  const a = (p.yaw * Math.PI) / 180, f = id === 'zebra' ? 0.8 * +(p.p.k ?? 3) + 0.25 : id === 'catseyes' ? 0.6 * +(p.p.n ?? 3) + 0.05 : AHEAD[id] ?? 0.95, x = p.x + Math.sin(a) * f, z = p.z - Math.cos(a) * f, c = Math.floor(z / CELL) * g.W + Math.floor(x / CELL); if (!R.cells.includes(c) || s.frozen[c] || s.wet[c] || s.tilt[c] || Math.abs(s.floorH[c] / 100 - p.y) > 0.01) return;
  D.stand(c, 'slip', (p.yaw + r.irange(-14, 14) + 360) % 360, { i, fl: 1 }, { dx: x - (g.X(c) + 0.5) * CELL, dz: z - (g.Z(c) + 0.5) * CELL });
}

/** the very last thing that happens to a place: everything else is where it would be without it */
export function described(D: Deco, plain: Room[], spec: SheetSpec): void {
  const g = D.g, r = new RNG(hashInts(g.s.seed, 909, spec.biome)), want = new Set(spec.told ?? []), xmas = !!spec.today?.[2], n = spec.start ? 0 : r.weighted([[0, spec.told && !want.size ? 6 : 3.2], [1, 4.6], [2, 2.2]] as const);
  const rooms = plain.filter((R) => WHERE[R.biome] && R.kind !== 'set' && !['tunnel', 'stalls', 'stage'].includes(R.hall?.kind ?? '') && R.cells.some((c) => !g.s.frozen[c]) && R.cells.some(bright(D, R))), used = new Set<number>(), had = new Set<string>();
  for (let i = 0, k = 0; i < 32 && k < n; i++) {
    const free = rooms.filter((q) => !used.has(q.id)); if (!free.length) break; const R = r.weighted(free.map((q) => [q, Math.sqrt(q.cells.length)] as const)), l = WHERE[R.biome].concat(xmas && !WHERE[R.biome].some(([t]) => t === 'xmas') ? [['xmas', 0.5]] : []).filter(([t]) => !had.has(t)); if (!l.length) continue;
    const id = r.weighted(l.map(([t, w]) => [t, w * (want.has(t) ? 5 : 1) * (t === 'xmas' && xmas ? 5 : 1)] as const)); if (!id) { k++; continue; } const p = MAKE[id](D, R, r, spec); if (!p) continue; k++; used.add(R.id); had.add(id); if (r.chance(0.86)) slip(D, R, r, id, p);
  }
  if (spec.away && spec.attractor?.id !== 'parts') { const q = new RNG(hashInts(g.s.seed, 911)); if (q.chance(0.3)) for (let i = 0; i < 6; i++) { const free = rooms.filter((R) => !used.has(R.id)); if (!free.length || stray(D, q.weighted(free.map((R) => [R, Math.sqrt(R.cells.length)] as const)), q)) break; } }
}
