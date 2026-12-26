/**
 * Walls one can see through, a little. Doors with light under them. Telephones that somebody has forgotten to hang up. There is at most
 * one of each in a place, and most places have none. Whether there is anybody on the other side is not decided here, see game/beyond.ts.
 */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { CELL, E_DOOR, E_OPEN, E_TALL, E_WIDE, PropInst, getEdge, isOpen, propHash } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, OFFICE, PARKING, POOLS, SCHOOL, STUDIO, UTILITY, WEATHER, STORAGE } from './biomes.ts';
import type { Deco } from './decor.ts';
import type { Room } from './gen.ts';
import type { SheetSpec } from './make.ts';
import type { PropParams } from './registry.ts';

/** how likely it is: a pane of ground glass, light under a door, a telephone. Then what the glass is in: a window, all of the wall, a door */
const WHERE: Record<number, readonly [number, number, number, readonly [number, number, number]]> = {
  [LOBBY]: [0.2, 0.12, 0.1, [2, 2, 2]], [OFFICE]: [0.36, 0.2, 0.14, [2, 4, 2]], [POOLS]: [0.28, 0.1, 0.05, [2, 4, 1]], [HOTEL]: [0.2, 0.36, 0.12, [1, 1, 4]], [UTILITY]: [0.12, 0.12, 0.1, [3, 1, 2]], [CLINIC]: [0.42, 0.22, 0.12, [3, 3, 3]],
  [HOME]: [0.2, 0.22, 0.1, [1, 1, 5]], [MALL]: [0.16, 0.12, 0.06, [2, 3, 2]], [PARKING]: [0.14, 0.14, 0.1, [4, 0, 2]], [SCHOOL]: [0.34, 0.2, 0.08, [4, 1, 4]], [AIRPORT]: [0.18, 0.1, 0.1, [2, 4, 1]], [METRO]: [0.16, 0.12, 0.14, [3, 1, 3]],
  [CINEMA]: [0.12, 0.16, 0.06, [1, 1, 3]], [STUDIO]: [0.2, 0.2, 0.1, [3, 2, 3]], [MUSEUM]: [0.14, 0.12, 0.05, [2, 3, 1]], [WEATHER]: [0.3, 0.16, 0.12, [3, 3, 3]], [STORAGE]: [0.05, 0.05, 0.1, [1, 1, 3]],
};
/** these are not in anybody's way */
const FLAT = new Set(['rug', 'tracks', 'word', 'slip', 'dent', 'bayline', 'floorpaint', 'socket', 'switch', 'vent', 'floornum', 'oddments']);
const FRAME = [0x85888a, 0x85888a, 0xd6d6d0, 0x2b2d30, 0x5d5548] as const, LEAF = [0xb7a88c, 0xc9c0a8, 0x9fb0a4, 0x8b6f52, 0x7a5638] as const;
const tall = (D: Deco, c: number): number => D.cy(c) - D.fy(c);
const lamp = (D: Deco, c: number): boolean => { const g = D.g, x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL; return g.s.props.some((p) => p.p.on === 1 && p.y > D.fy(c) + 1.8 && Math.hypot(p.x - x, p.z - z) < 4.4); };
/** two cells deep there is nothing in front of this wall, and there is a lamp not far away */
function clear(D: Deco, c: number, d: number): boolean {
  const g = D.g, s = g.s, e = (d + 2) & 3, n = c + DX[e] + DZ[e] * g.W; if (!isOpen(s, g.X(c) + DX[e], g.Z(c) + DZ[e]) || s.room[n] !== s.room[c] || getEdge(s, g.X(c), g.Z(c), e) !== E_OPEN || !lamp(D, c)) return false;
  for (const q of [c, n]) { if (s.frozen[q] || D.taken[q] === 2 || s.wet[q] || s.tilt[q] || s.floorH[q] !== s.floorH[c] || tall(D, q) < 2.35) return false; const x = (g.X(q) + 0.5) * CELL, z = (g.Z(q) + 0.5) * CELL; if (s.props.some((p) => p.y < D.fy(c) + 1.9 && !FLAT.has(p.type) && Math.hypot(p.x - x, p.z - z) < 0.82)) return false; } return true;
}
/** how many steps it is from one to the other. -1: more than that */
function steps(D: Deco, a: number, b: number, most: number): number {
  const g = D.g, s = g.s, far = new Map([[a, 0]]), q = [a]; for (let i = 0; i < q.length; i++) {
    const c = q[i], n = far.get(c)!, x = g.X(c), z = g.Z(c); if (c === b) return n; if (n >= most) return -1;
    for (let d = 0; d < 4; d++) { const o = c + DX[d] + DZ[d] * g.W, e = getEdge(s, x, z, d); if (!isOpen(s, x + DX[d], z + DZ[d]) || far.has(o) || D.taken[o] === 2 || Math.abs(s.floorH[o] - s.floorH[c]) > 34 || (e !== E_OPEN && e !== E_DOOR && e !== E_WIDE && e !== E_TALL)) continue; far.set(o, n + 1); q.push(o); }
  } return -1;
}
/** the same pane on both sides of a wall between two rooms, so near to a door that one can go and look */
function glass(D: Deco, rooms: Room[], r: RNG, kinds: readonly [number, number, number]): boolean {
  const g = D.g, s = g.s, ok = new Set(rooms.map((R) => R.id)), k = r.weighted([[0, kinds[0]], [1, kinds[1]], [2, kinds[2]]] as const), wide = k !== 2 && r.chance(0.55);
  for (const R of r.shuffle([...rooms])) for (const n of wide ? [2, 1] : [1]) {
    const over = (c: number, d: number): number => c + DX[d] + DZ[d] * g.W, q = D.run(R, n, false, (c, d) => { const o = over(c, d), e = (d + 2) & 3; return isOpen(s, g.X(o), g.Z(o)) && s.room[o] !== R.id && ok.has(s.room[o]) && !D.wall[o * 4 + e] && D.isWall(o, e) && s.floorH[o] === s.floorH[c] && clear(D, c, d) && clear(D, o, e); }); if (!q) continue;
    const other = q.cells.map((c) => over(c, q.d)), e = (q.d + 2) & 3; if (new Set(other.map((c) => s.room[c])).size > 1 || (n > 1 && getEdge(s, Math.min(...other.map((c) => g.X(c))), Math.min(...other.map((c) => g.Z(c))), q.d & 1 ? 2 : 1) !== E_OPEN) || steps(D, q.cells[0], other[0], 30) < 0) continue;
    const c = r.pick(FRAME), p: PropParams = k === 0 ? { k, w: n > 1 ? r.pick([1.7, 2.05]) : r.pick([0.95, 1.06]), h: r.pick([1.05, 1.2]), s: r.pick([0.9, 0.98]), c } : k === 1 ? { k, w: n > 1 ? 2.16 : 1.04, h: 2.02, s: 0.1, c } : { k, w: 0.54, h: 0.9, s: 0.96, c, dc: r.pick(LEAF), hx: r.chance(0.5) ? 0.82 : -0.82 };
    D.on(q, 'frosted', p, 0, 0); D.on(D.at(other, e), 'frosted', p, 0, 0); D.use(q); for (const o of other) D.wall[o * 4 + e] = 1; return true;
  } return false;
}
/** a lamp that is broken. What is written on the floor, or lies there, says so in the same way */
export const unsteady = (p: PropInst): boolean => !!p.p.fl && p.type !== 'word' && p.type !== 'slip';
/** something else that gives light, and not always the same */
export const burns = (p: PropInst): boolean => (p.type === 'denbars' && p.p.k === 'bars') || (p.type === 'vendcase' && p.p.on !== 0) || p.type === 'filmscreen' || p.type === 'fireplace' || (p.type.startsWith('mush') && !!p.p.home);
/** one of the doors that do not open. There is light on the other side */
function light(D: Deco, rooms: Room[], r: RNG): boolean {
  const g = D.g, s = g.s, cell = (p: PropInst): number => { const a = (p.yaw * Math.PI) / 180; return Math.floor((p.z - Math.cos(a) * 0.3) / CELL) * g.W + Math.floor((p.x + Math.sin(a) * 0.3) / CELL); }, ok = new Set(rooms.map((R) => R.id)), touch = (p: PropInst, q: PropParams): void => { p.p = { ...p.p, ...q }; p.id = propHash(p.type, p.seed, p.p); };
  if (g.rooms.some((R) => R.hall?.sense) || s.props.some((p) => burns(p) || (unsteady(p) && (p.ident || s.frozen[Math.floor(p.z / CELL) * g.W + Math.floor(p.x / CELL)])))) return false; // there is only one kind of light at a time that is not steady
  const l = s.props.filter((p) => { if (p.type !== 'door' || p.ident || p.p.ajar || Object.keys(p.p).some((k) => k[0] === 'q' || k === 'lo' || k === 'art') || ((p.p.h as number) ?? 2) < 1.9) return false; const c = cell(p), d = (((p.yaw - 180) / 90) % 4 + 4) % 4; return c >= 0 && !s.frozen[c] && ok.has(s.room[c]) && Math.abs(p.y - D.fy(c)) < 0.01 && !s.wet[c] && D.taken[c] !== 2 && D.isWall(c, d); });
  let p = l.length ? r.pick(l) : null; if (!p) for (const R of r.shuffle([...rooms])) { const q = D.run(R, 1, false, (c) => tall(D, c) > 2.2 && !D.doorway(c) && !s.tilt[c], true); if (!q) continue; p = D.on(q, 'door', { c: r.pick(LEAF), hy: 1, hx: 0.82, n: r.int(12) }); D.use(q); break; }
  if (!p) return false; touch(p, { glim: 1 }); for (const q of s.props) if (unsteady(q)) touch(q, { fl: 0 }); return true;
}
/** how likely it is that there is a door with a number and an eye in it, the kind that leads to where somebody lives. None of them opens, see game/peep.ts */
const FRONT: Record<number, number> = { [HOME]: 0.75, [HOTEL]: 0.4, [LOBBY]: 0.34, [CLINIC]: 0.28, [OFFICE]: 0.26, [STUDIO]: 0.22, [UTILITY]: 0.2, [CINEMA]: 0.18, [SCHOOL]: 0.16, [MUSEUM]: 0.16, [WEATHER]: 0.18, [STORAGE]: 0.1, [POOLS]: 0.14, [PARKING]: 0.14, [METRO]: 0.12, [MALL]: 0.12, [AIRPORT]: 0.12 };
export function fronts(D: Deco, rooms: Room[], spec: SheetSpec): void {
  const s = D.g.s, r = new RNG(hashInts(s.seed, 2701, spec.biome)); if (!r.chance(FRONT[spec.biome] ?? 0)) return;
  for (const R of r.shuffle(rooms.filter((q) => !q.hall))) { const q = D.run(R, 1, false, (c, d) => clear(D, c, d) && !D.doorway(c), true); if (!q) continue; D.on(q, 'door', { c: r.pick([0x8b6f52, 0x7a5638, 0x9a8468, 0x6d5a48]), hy: 1, hx: r.chance(0.5) ? 0.82 : -0.82, n: r.int(12), peep: 1 }); D.use(q); return; }
}
/** the line is still open */
function phone(D: Deco, rooms: Room[], r: RNG): void {
  const s = D.g.s, l = s.props.filter((p) => (p.type === 'phone' || p.type === 'wallphone') && !p.ident && !Object.keys(p.p).some((k) => k[0] === 'q' || k === 'lo') && !s.frozen[Math.floor(p.z / CELL) * D.g.W + Math.floor(p.x / CELL)]); if (l.length) { const p = r.pick(l); p.p = { ...p.p, off: 1 }; p.id = propHash(p.type, p.seed, p.p); return; }
  for (const R of r.shuffle([...rooms])) { const q = D.run(R, 1, false, (c) => tall(D, c) > 2.1 && !D.doorway(c) && !s.tilt[c] && lamp(D, c), true); if (!q) continue; D.on(q, 'wallphone', { off: 1, n: 12, c: r.pick([0x2a2a2a, 0xb9ad92, 0x7a2f28]) }, 1.42, r.range(-0.2, 0.2)); D.use(q); return; }
}
export function beyond(D: Deco, plain: Room[], spec: SheetSpec): void {
  if (spec.start) return; const g = D.g, r = new RNG(hashInts(g.s.seed, 913, spec.biome)), rooms = plain.filter((R) => WHERE[R.biome] && R.kind !== 'set' && !['tunnel', 'stalls', 'screen', 'bath'].includes(R.hall?.kind ?? '') && R.cells.some((c) => !g.s.frozen[c])), w = WHERE[spec.biome]; if (!w || !rooms.length) return;
  const [a, b, c] = [r.next(), r.next(), r.next()]; if (a < w[0] && spec.attractor?.id !== 'paint') glass(D, rooms, r, w[3]); /* a picture painted across a room and a pane are drawn with the same means */ if (b < w[1]) light(D, rooms, r); if (c < w[2]) phone(D, rooms, r);
}
