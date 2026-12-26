/**
 * WHERE THE LIFT DOES NOT STOP. A room like any other around here, with two ways in one of its walls that have no doors, and cabins that go past behind them (world/belt.ts). What is above it and what is below it is somewhere else
 * (game/belt.ts). In every place there is they have got used to it in their own way: they queue for it, or sit in front of it as if something were on.
 *
 * All of it is out of the way of whoever has to be quick: a metre in front of the ways in there is nothing, or nothing that could not be walked over.
 */
import { DX, DZ } from '../core/iso.ts';
import { DOOR, SHAFT, SPACE, fromBelt } from '../world/belt.ts';
import { M, isDay, isSky } from '../world/mats.ts';
import { CELL, E_DOOR, E_OPEN, E_WALL, E_WIDE, HALF, PropInst, addProp, getEdge, isOpen, setEdge } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STORAGE, STREET, STUDIO, UTILITY, WEATHER } from './biomes.ts';
import { FLOOR, LOOKS } from './deck.ts';
import { type Gen, SKY } from './gen.ts';
import type { PropParams } from './registry.ts';
import { Site } from './site.ts';

/** nothing around here is higher than that (cm), or the way up would be too long */
const HIGH = 330;
const plain = { ident: false };

interface Stop { S: Site; /** something in front of it: so far away from the wall, so far to the left of the pier between the two ways in (m). It faces them, or is turned by so much */ front(out: number, t: number, type: string, p?: PropParams, o?: { turn?: number; y?: number }): PropInst; /** on the same wall, to the left (1) or to the right (-1), n: how many cells further */ beside(e: 1 | -1, type: string, p?: PropParams, y?: number, n?: number, t?: number): PropInst | null; /** on another wall, n cells wide, where there is one that is free */ wall(type: string, p?: PropParams, y?: number, n?: number): PropInst | null }
interface Kind { /** what the wall between two floors is made of, and its colour */ m: number; c?: number; /** what there is around the ways in: 0 wood, 1 metal, 2 painted, its colour, and that of the signs */ f: [number, number?, number?]; /** how many cells it is wide and deep, if it needs more room than others */ size?: [number, number]; put(D: Stop): void }

const STOPS: Record<number, Kind> = {
  // somebody has been waiting for the right one
  [LOBBY]: { m: M.wpYellow, f: [0], put(D) { D.front(1.7, 0.75, 'chair', { wood: 1, c: 0xa9825a }, { turn: 8 }); D.front(0.95, 1.75, 'wetfloor', {}, { turn: 150 }); D.beside(-1, 'plant', { h: 1.5 }); } },
  // they have a number
  [OFFICE]: { m: M.paintWhite, f: [1], put(D) { const c = D.S.r.pick([0x2b3a4a, 0x35383c, 0x5a2f2f]); for (let i = 0; i < 4; i++) D.front(1.35 + i * 0.85, 0.62, 'swivel', { c }, { turn: D.S.r.irange(-12, 12) }); D.beside(-1, 'cooler', {}); D.wall('whiteboard', { w: 1.8, t: 'WHO IS NEXT ?' }, 1.45, 2); } },
  // jump
  [POOLS]: { m: M.tileWhite, f: [1, undefined, 0x2f7f88], put(D) { D.front(1.25, 0.6, 'startblock', {}); D.front(1.25, -0.6, 'startblock', {}); D.beside(1, 'lifering', {}, 1.45); D.beside(-1, 'lifering', {}, 1.45); D.front(3.1, 1.2, 'sunbed', { up: 38 }, { turn: 180 }); } },
  // after you
  [HOTEL]: { m: M.damaskRed, f: [0, 0x7a4a2c, 0x3b2316], put(D) { D.front(1.5, 1.42, 'stanchion', { n: 2, w: 1.7, l: 0 }, { turn: 90 }); D.front(1.5, 0, 'stanchion', { n: 2, w: 1.7, l: 0 }, { turn: 90 }); D.front(1.9, -1.2, 'bagtrolley', { c: 0x7c1f24 }, { turn: 160 }); D.beside(1, 'sconce', {}, 1.7); D.beside(-1, 'sconce', {}, 1.7); D.wall('dresser', { w: 0.9, c: 0x6b4a2e }); } },
  // it has only been taped off
  [UTILITY]: { m: M.brickWall, f: [1, 0x8f9391, 0xc9a227], put(D) { for (const t of [-1.5, -0.5, 0.5, 1.5]) D.front(1.25, t, 'cone', {}); D.front(1.9, 1.6, 'stepladder', { h: 2 }, { turn: 35 }); D.beside(-1, 'barrel', { c: 0x3d5f74 }, 0, 0); D.wall('pallet', {}, 0, 2); } },
  // it does not fit in
  [CLINIC]: { m: M.paintGrey, f: [1, 0xc9cec9, 0x3f7a6a], put(D) { D.front(2.2, 0.6, 'gurney', { sheet: 1 }, { turn: 180 }); D.front(1.75, 1.3, 'ivstand', {}); D.front(1.5, -0.75, 'wheelchair', {}, { turn: 6 }); D.wall('sign', { i: 'sign_wait' }, 1.6); } },
  // there is nothing else on
  [HOME]: { m: M.homeWallP, f: [2, 0xe9e2d0, 0x6d5a48], put(D) { D.front(2.3, 0.35, 'sofa', { n: 2, c: D.S.r.pick([0x7c5a50, 0x6a6f4e, 0x54667a]) }); D.front(2.4, 1.6, 'floorlamp', { i: 11 }); D.front(1.45, 0.35, 'rug', { w: 1.9, l: 1.2, c: 0x7a4a3a, c2: 0xcdb48a }); D.front(2.15, -0.95, 'table', { w: 0.5, l: 0.5, h: 0.5 }); D.front(2.15, -0.95, 'mug', {}, { y: 0.52 }); D.wall('dresser', { w: 1.1 }); D.wall('picture', { i: 3 }, 1.5); } },
  // more floors
  [MALL]: { m: M.tilePink, f: [1, 0xd7d9d4, 0xb0533a], put(D) { D.front(0.75, 2.1, 'planter', { r: 0.5, ring: 0 }); D.front(0.75, -2.1, 'planter', { r: 0.5, ring: 0 }); D.front(3.3, 0, 'directory', {}); D.front(2.25, 0.1, 'gallerybench', { w: 1.8 }); } },
  // it has been waiting for so long that the lights are still on
  [PARKING]: { m: M.concWall, f: [1, 0x9a9d98, 0xe2b31a], size: [9, 8], put(D) { D.front(3.55, 0.6, 'car', { on: 1, c: D.S.r.pick([0x7a2a24, 0x2c4a6a, 0x8a8c88, 0x3a4a3a]) }); for (const t of [-0.75, 1.95]) D.front(3.6, t, 'bayline', { l: 4.8 }); D.beside(-1, 'ticket', {}, 0, 1); D.front(1.0, -1.6, 'cone', {}); } },
  // break is over
  [SCHOOL]: { m: M.schoolWall, f: [2, 0x6f8f5a, 0x2f4a3a], put(D) { D.beside(1, 'hooks', { w: 1.1, n: 5, full: 2 }, 1.35); D.beside(-1, 'hooks', { w: 1.1, n: 5, full: 1 }, 1.35); for (const [out, t] of [[2.4, -0.7], [2.4, 0.7], [3.4, -0.7], [3.4, 0.7]]) D.front(out, t, 'schooldesk', {}); D.front(0.9, 1.7, 'ball', { r: 0.13 }); D.wall('worldmap', {}, 1.6, 2); } },
  // it is never late
  [STREET]: { m: M.shingle, f: [2, 0xeeeae0, 0x2f5f4a], size: [9, 7], put(D) { D.front(3.4, 0, 'busstop', { i: 1 }); D.front(0.7, 1.7, 'mailbox', {}, { turn: 180 }); D.front(0.8, -1.75, 'gnome', {}, { turn: 180 }); } },
  // somebody has left the light on for those who come back
  [NIGHT]: { m: M.plank, f: [0, 0x6a5038, 0x1d2a3a], put(D) { D.front(1.3, 1.85, 'lamppost', { h: 2.75, arm: 0.6, i: 75 }, { turn: 90 }); D.front(2.3, -0.1, 'bench', { l: 1.6 }); D.front(0.6, -1.75, 'gnome', {}, { turn: 180 }); } },
  // boarding goes on
  [AIRPORT]: { m: M.airWall, f: [1, 0xb9bfc2, 0x1f2f45], put(D) { D.front(2.5, 0, 'gateseats', { n: 4, miss: 2 }); D.front(1.5, 1.1, 'suitcase', { c: 0x9c2f2a }, { turn: 8 }); D.front(1.55, 0.55, 'suitcase', { h: 0.52, c: 0x2f4a63, up: 0 }, { turn: -14 }); D.beside(-1, 'gatesign', { i: 1, d: 0.5 }, 2.75); } },
  // mind the gap
  [METRO]: { m: M.metroW, f: [1, 0xd9d9d2, 0x2a2f2c], put(D) { for (const t of [-2.4, 0, 2.4]) D.front(0.72, t, 'edging', { l: 2.4, t: t ? 0 : 1 }, { turn: -90 }); D.beside(1, 'nameplate', {}, 1.7, 0); D.front(2.9, 0, 'gallerybench', { w: 1.8, c: 0x7a4a2a }); D.wall('adframe', { i: 2, w: 2.2 }, 1.7, 2); } },
  // nobody has got up for the end
  [CINEMA]: { m: M.cineRed, f: [0, 0x5a3322, 0x5a1216], put(D) { D.front(2.0, 0, 'cineseats', { n: 4, c: 0x7c1f24, down: 2, still: 1 }); D.front(3.05, 0, 'cineseats', { n: 4, c: 0x7c1f24, still: 1 }); D.front(1.9, 1.5, 'aislelight', {}); D.beside(1, 'sconce', { c: 3, i: 46, on: 1, s: 1 }, 1.9); D.beside(-1, 'sconce', { c: 3, i: 46, on: 1, s: 1 }, 1.9); } },
  // once more, please
  [STUDIO]: { m: M.ply, f: [0, 0xb59a72, 0x24262a], put(D) { D.front(2.0, 1.75, 'filmlamp', { on: 1, h: 2.1, d: 26, i: 5 }, { turn: 35 }); D.front(2.0, -1.75, 'filmlamp', { on: 1, h: 2.0, d: 22, i: 4 }, { turn: -35 }); D.front(2.3, 0.15, 'filmcamera', { on: 1, h: 1.45 }); D.front(2.9, -0.8, 'dirchair', { t: 'NEXT' }, { turn: -14 }); D.front(0.7, 0.6, 'tapemark', { t: 'NOW' }, { turn: 180 }); D.wall('flightcase', {}); } },
  // not yet dated
  [MUSEUM]: { m: M.galWall, f: [2, 0xf1efe8, 0x24262a], put(D) { D.front(1.05, 1.95, 'stanchion', { n: 2, w: 1.2, l: 0, c: 0x1c1d22 }); D.front(1.05, -1.95, 'stanchion', { n: 2, w: 1.2, l: 0, c: 0x1c1d22 }); D.front(1.05, 0, 'standcard', { t: 'STAIRS|WOOD, CHAIN, TIME|PLEASE DO TOUCH' }, { turn: 180 }); D.front(2.7, 0, 'gallerybench', { w: 1.8 }); } },
  // rising, later falling
  [WEATHER]: { m: M.coldWallB, f: [1, 0xc3c9c9, 0x3f5a66], put(D) { D.front(0.8, 1.75, 'windsock', { h: 2.2 }, { turn: 180 }); D.front(0.75, -1.7, 'brollystand', { n: 5 }); D.beside(1, 'barometer', {}, 1.55, 1); D.wall('rainshelf', {}, 0, 2); D.front(2.0, 0.9, 'brolly', { c: 0xd9b43a, go: 1 }); } },
  // it has been stored while moving
  [STORAGE]: { m: M.ribWall, c: 0xd8601c, f: [1, 0xa8adac, 0xd8601c], put(D) { D.front(1.75, 0.6, 'trolley', { k: 1 }, { turn: 186 }); D.beside(-1, 'boxes', { n: 3 }); D.beside(1, 'boxes', { n: 3 }, 0, 1); D.wall('boxes', { n: 5 }, 0, 2); } },
};
/** every area has one */
export const STOPPED = Object.keys(STOPS).map(Number);

/** what is written over the two of them */
const SIGNS: [string, string][] = [['UP', 'DOWN'], ['UP', 'DOWN'], ['UP', 'DOWN'], ['UP', 'UP'], ['UP', 'DOWN'], ['MORE', 'LESS'], ['UP', 'DOWN'], ['LATER', 'EARLIER'], ['UP', 'DOWN'], ['THERE', 'HERE']];
/** What rides along, in which shaft, in every other cabin of it, and as which of two. It has to be the same in every place, for one can see it in one of them and then in the next. Its middle is so far to the left of the middle of the cabin and so far behind it (m) */
const LOADS: [1 | 2, 0 | 1, 0 | 1, string, PropParams, number, number, number][] = [
  [1, 0, 0, 'chair', { wood: 1, lo: 1, c: 0xa9825a }, 0.18, 0.18, 20], [1, 0, 1, 'plant', { h: 1.2, lo: 1 }, -0.12, 0.08, 40], [1, 1, 0, 'suitcase', { lo: 1, c: 0x6a3f2a, k: 1 }, 0.2, 0.2, -12], [1, 1, 1, 'veiled', {}, 0, 0.05, 4],
  [2, 0, 0, 'floorlamp', { on: 0, lo: 1, h: 1.7 }, 0.22, 0.2, 0], [2, 0, 1, 'boxes', { n: 3, lo: 1 }, 0.1, 0.12, 170], [2, 1, 0, 'mannequin', { v: 0, c: 0xd9cdb8 }, 0, 0.12, 180], [2, 1, 1, 'filecab', { lo: 1, n: 4, c: 0x7f8a80 }, 0, 0.42, 0],
];

/** no: how many floors there are from here to the lowest one. It has always been the same number. Returns the number of the room */
export function layStop(g: Gen, biome: number, no: number): number | null {
  const r = g.r, s = g.s, L = LOOKS[biome], q = STOPS[biome]; for (let i = 0; i < 500; i++) {
    const d = r.int(4), w = q.size?.[0] ?? r.irange(7, 9), h = q.size?.[1] ?? r.irange(5, 7), [rw, rh] = d & 1 ? [h, w] : [w, h], x = r.irange(5, g.W - rw - 5), z = r.irange(5, g.H - rh - 5), at = (w - 2 + (r.chance(0.5) ? 1 : 0)) >> 1, wall = (d + 2) & 3;
    /** the cell that is a cells along that wall and b cells away from it, below 0: behind it. In cells of the room */
    const cell = (a: number, b: number): [number, number] => (d === 0 ? [a, rh - 1 - b] : d === 2 ? [a, b] : d === 1 ? [b, a] : [rw - 1 - b, a]);
    let ok = true; for (let b = -3; b <= h && ok; b++) for (let a = -1; a <= w; a++) { if (b < -1 && (a < at - 1 || a > at + 2)) continue; const [X, Z] = cell(a, b); if (!g.free(x + X, z + Z)) { ok = false; break; } } if (!ok) continue;
    const R = g.room('hinge', biome, { quiet: true }), S = new Site(g, R, x, z, r), [wm, fm, cm, ceil0] = r.pick(L.skin), ceil = Math.min(HIGH, ceil0), hole = [cell(at, -1), cell(at + 1, -1)], inside = (a: number, b: number): boolean => hole.some(([X, Z]) => X === a && Z === b);
    R.style = 'stop'; S.skin(wm, fm, cm, ceil); S.rect(0, 0, rw, rh); for (const [a, b] of hole) S.rect(a, b, 1, 1); // it is known by its first cell, and that should be one to stand on
    for (const c of R.cells) for (let e = 0; e < 4; e++) { const a = g.X(c), b = g.Z(c), A = a + DX[e], B = b + DZ[e], own = isOpen(s, A, B) && s.room[g.c(A, B)] === R.id, h0 = inside(a - x, b - z), h1 = inside(A - x, B - z); setEdge(s, a, b, e, !own || (h0 && h1) ? E_WALL : h0 !== h1 ? E_DOOR : E_OPEN); }
    const sky = isSky(cm), ways = r.shuffle([0, 1, 2, 3].filter((e) => e !== wall)).slice(0, r.irange(2, 3)); for (const e of ways) { const len = e & 1 ? rh : rw, n = r.chance(0.35) && !sky ? 1 : 2, t = r.irange(1, len - 1 - n), k = n === 1 ? E_DOOR : sky || r.chance(0.5) ? E_OPEN : E_WIDE; S.port(e & 1 ? (e === 1 ? rw - 1 : 0) : t, e & 1 ? t : e === 2 ? rh - 1 : 0, e, k, n); }
    for (const [a, b] of hole) { const c = S.c(a, b); s.floorH[c] = -FLOOR; s.fMat[c] = s.cMat[c] = M.nothing; s.wMat[c] = M.concWall; s.ident[c] = 1; } for (let a = at - 1; a < at + 3; a++) { const [X, Z] = cell(a, 0); S.mark(X, Z, 1, 1); }
    const B = (s.belt = { d, x: (d & 1 ? (d === 1 ? x : x + rw) : x + at + 1) * CELL, z: (d & 1 ? z + at + 1 : d === 0 ? z + rh : z) * CELL, high: (ceil + FLOOR) / 100, thick: FLOOR / 100 }), a0 = d * 90, tag = String(no);
    // the cabins. As long as nobody says where they are one stands in either shaft, and everything else is somewhere below the floor
    const ride = (type: string, k: 1 | 2, n: number, j: number, p: PropParams, dx: number, dz: number, yaw: number): void => { const [X, Z] = fromBelt(B, (k === 1 ? SHAFT : -SHAFT) + dx, SHAFT + dz); addProp(s, type, X, j < 0 && !n ? 0.12 : 0.12 - SPACE, Z, (a0 + yaw + 360) % 360, { ...p, cab: k, cn: n, ci: j }, { seed: 5 + n + 2 * k, ident: true }); };
    for (const k of [1, 2] as const) for (const n of [0, 1]) ride('beltcab', k, n, -1, { w: k, k: no % 3 }, 0, 0, 0); for (const [k, n, j, type, p, dx, dz, yaw] of LOADS) ride(type, k, n, j, p, dx, dz, yaw);
    // what they go past, and what one sees of it in here
    for (const k of [1, 2]) { const [X, Z] = fromBelt(B, k === 1 ? SHAFT : -SHAFT, HALF); addProp(s, 'beltedge', X, 0, Z, (a0 + 180) % 360, { w: k, h: B.thick, fm, cm }, { seed: k, ident: true }); addProp(s, 'beltwall', X, DOOR, Z, (a0 + 180) % 360, { w: k, h: Math.round((B.high - B.thick - DOOR) * 1000) / 1000, m: q.m, c: q.c ?? 0xffffff, t: tag, ink: L.ink }, { seed: k, ident: true }); }
    { const [X, Z] = fromBelt(B, 0, -HALF), [l, m] = r.pick(SIGNS), [k, c, pc] = q.f; addProp(s, 'beltfront', X, 0, Z, a0, { k, l, r: m, ...(c === undefined ? {} : { c }), ...(pc === undefined ? {} : { pc }) }, { seed: 0, ident: true }); }
    const [type, I, px = 3, pz = 3, col] = L.light, [lx, lz] = cell(at + (r.chance(0.5) ? 1 : 0), 1); if (type === 'skyglow' || isDay(cm)) S.lights('skyglow', 3, 3, lx, lz, SKY, 0, inside); else S.lights(type, Math.min(px, 4), Math.min(pz, 4), lx, lz, I * Math.pow(ceil / ceil0, 1.1), 0, inside, col);
    // walls without a way out in them
    const free = r.shuffle(R.cells.filter((c) => !inside(g.X(c) - x, g.Z(c) - z)).flatMap((c) => [0, 1, 2, 3].map((e) => [g.X(c) - x, g.Z(c) - z, e] as const))).filter(([a, b, e]) => e !== wall && getEdge(s, x + a, z + b, e) === E_WALL && ![-1, 1].some((f) => { const X = a + (e & 1 ? 0 : f), Z = b + (e & 1 ? f : 0); return X >= 0 && Z >= 0 && X < rw && Z < rh && getEdge(s, x + X, z + Z, e) !== E_WALL; })), used = new Set<string>();
    const onWall: Stop['wall'] = (t, p = {}, y = 0, n = 1) => { for (const [a, b, e] of free) { const l = Array.from({ length: n }, (_, j) => [a + (e & 1 ? 0 : j), b + (e & 1 ? j : 0), e].join()); if (l.some((f) => used.has(f) || !free.some((k) => k.join() === f))) continue; for (const f of l) used.add(f); return S.wall(a, b, e, t, p, y, ((n - 1) / 2) * CELL * (e === 0 || e === 1 ? 1 : -1), plain); } return null; };
    const front: Stop['front'] = (out, t, kind, p = {}, o = {}) => { const [X, Z] = fromBelt(B, t, -HALF - out); return S.at(kind, X / CELL - x, Z / CELL - z, (a0 + 180 + (o.turn ?? 0) + 360) % 360, p, { ident: false, y: o.y ?? 0 }); };
    const beside: Stop['beside'] = (e, kind, p = {}, y = 0, n = 0, t = 0) => { const left = d === 0 || d === 1 ? 1 : -1, a = e * left > 0 ? at + 2 + n : at - 1 - n; if (a < 0 || a >= w) return null; const [X, Z] = cell(a, 0); return S.wall(X, Z, wall, kind, p, y, t, plain); };
    q.put({ S, front, beside, wall: onWall }); onWall('rowsign', { t: tag, h: 0.95, c: L.ink }); for (const c of R.cells) s.frozen[c] = 1; return R.id;
  } return null;
}
