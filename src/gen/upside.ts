/**
 * WHERE ONE WALKS ON THE CEILING. A large room with a level ceiling, and corridors that look the same upside down (world/upside.ts) which open into it as high up as they can: what is overhead in them lies on a level
 * with what is overhead in the room. The other end of each is an upper floor with stairs down from it, and from the first of these floors one comes in.
 *
 * All of it stands the right way up here, as everywhere else. It is only those who walk through that are turned over, see game/upside.ts.
 */
import { DX, DZ, type Iso, isoCX, isoCZ } from '../core/iso.ts';
import { hashInts, RNG } from '../core/rng.ts';
import { L, M, MATS, matAvg } from '../world/mats.ts';
import { AXIS, DEEP, FROM, LONG, MID, TO, Twist, Upside, across, cellOf, clearOf, middle, within } from '../world/upside.ts';
import { CELL, E_DOOR, E_OPEN, E_TALL, E_WALL, E_WIDE, HALF, addProp, getEdge, isOpen, setEdge } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STORAGE, STREET, STUDIO, UTILITY, WEATHER } from './biomes.ts';
import type { Gen, Room } from './gen.ts';
import { type Hall, openHall, tunnels } from './halls.ts';
import { solid } from './solid.ts';
import { PROUD, lampHalf, plateWidth } from './props_twist.ts';
import type { PropParams } from './registry.ts';

/** Which rooms can be walked on from above? Those with a ceiling that is level and in one piece */
export const plain = (h: Pick<Hall, 'kind' | 'roof' | 'arch' | 'low'> & { ceil: number }): boolean => !h.roof && !h.arch && !h.low && h.ceil >= 270 && h.kind !== 'sun' && h.kind !== 'takes' && h.kind !== 'stage' && headroom(h.ceil) !== null;
/** How high the corridor is under a ceiling of that height (cm). Stairs have to fit under it, and nobody may get up there without them */
export function headroom(ceil: number): number | null {
  for (const h of [240, 236, 244, 232, 248, 238, 242, 234, 246, 228, 252, 230, 250, 226, 254]) { const f = ceil - h; for (let k = 1; f >= 42 && k < 9; k++) if (f % k === 0 && f / k >= 40 && f / k <= 72) return h; } return null;
}
/** what the walls are made of, and what is underfoot and overhead. It must not shine */
const LOOKS: Record<number, [number, number]> = {
  [LOBBY]: [M.wpYellow, M.carpetY], [OFFICE]: [M.paintWhite, M.carpetTile], [POOLS]: [M.paintTeal, M.paving], [HOTEL]: [M.damaskRed, M.hotelCarpet], [UTILITY]: [M.concWall, M.concCeil], [CLINIC]: [M.paintGrey, M.carpetTileG],
  [MALL]: [M.paintPink, M.carpetTileB], [PARKING]: [M.concWall, M.asphalt], [SCHOOL]: [M.paintSand, M.downFloor], [STREET]: [M.brickWall, M.paving], [NIGHT]: [M.brickWall, M.paving], [AIRPORT]: [M.airWall, M.airCarpet],
  [METRO]: [M.metroCeil, M.platEdge], [CINEMA]: [M.cineHall, M.cineCarpet], [STUDIO]: [M.backBrick, M.dryFloor], [MUSEUM]: [M.galWall, M.downFloor], [WEATHER]: [M.paintBlue, M.carpetTileG], [STORAGE]: [M.paintGrey, M.dryFloor],
};
/** the areas that have such rooms */
export const OVER = Object.keys(LOOKS).map(Number);

/** everything there is of it except what is on its walls. Nothing, if there is no space */
export function layUpside(g: Gen, biome: number, want?: string[]): Upside | null {
  const s = g.s, r = g.r, V = openHall(g, biome, want, plain, (x, z, w, h) => [z - 2, g.W - 2 - x - w, g.H - 2 - z - h, x - 2].filter((n) => n >= DEEP + 5).length > 1); if (!V) return null;
  tunnels(g, V); const high = headroom(V.ceil)!, floor = V.floor + V.ceil - high, U: Upside = { hall: V.id, ceil: V.floor + V.ceil, ways: [] }, [x0, z0, x1, z1] = g.bounds(V), mouths: [number, number][] = [];
  const inside = (x: number, z: number): boolean => isOpen(s, x, z) && s.room[g.c(x, z)] === V.id && s.ceilH[g.c(x, z)] === U.ceil;
  for (let i = 0; i < 2; i++) {
    const all: [Twist, number][] = [];
    for (let d = 0; d < 4; d++) for (const e of [(d + 1) & 3, (d + 3) & 3]) for (let t = 1; t < (d & 1 ? z1 - z0 : x1 - x0) - 1; t++) {
      const u = DX[e] + DZ[e] > 0 ? t : t + 1, q: Twist = { x: d & 1 ? (d === 1 ? x1 + 1 : x0 - 1) : x0 + u, z: d & 1 ? z0 + u : d === 2 ? z1 + 1 : z0 - 1, d, e, room: 0, floor, high }; let ok = true;
      for (let a = 0; a < FROM && ok; a++) { const [x, z] = cellOf(q, a, -1); ok = inside(x, z); }
      for (let a = 0; a < LONG && ok; a++) for (let b = 0; b < DEEP && ok; b++) if (within(a, b)) { const [x, z] = cellOf(q, a, b); ok = g.free(x, z); }
      for (let a = TO - 1; a < LONG && ok; a++) for (let b = DEEP; b < DEEP + 3 && ok; b++) { const [x, z] = cellOf(q, a, b); ok = g.free(x, z); } if (!ok) continue;
      const [mx, mz] = cellOf(q, 0, 0), far = mouths.reduce((m, [x, z]) => Math.min(m, Math.hypot(x - mx, z - mz)), 99); if (far < 10 || U.ways.some((t) => !clearOf(t, q))) continue;
      all.push([q, (1 + Math.min(t, (d & 1 ? z1 - z0 : x1 - x0) - t)) * (mouths.length ? far : 1)]); // not in a corner, and the second one not next to the first
    }
    if (!all.length) break; const q = r.weighted(all), [wm, fm] = LOOKS[biome], R = g.room('hinge', biome, { quiet: true, sealed: true, floor, ceil: high, wm, fm, cm: fm }); q.room = R.id; R.style = 'twist';
    for (const [a0, a1, b0, b1] of [[FROM, TO, 2, 4], [0, FROM, 0, DEEP], [TO, LONG, 0, DEEP]]) for (let a = a0; a < a1; a++) for (let b = b0; b < b1; b++) { const [x, z] = cellOf(q, a, b); g.open(R, x, z); }
    for (const c of R.cells) for (let k = 0; k < 4; k++) { const a = g.X(c) + DX[k], b = g.Z(c) + DZ[k]; setEdge(s, g.X(c), g.Z(c), k, isOpen(s, a, b) && s.room[g.c(a, b)] === R.id ? E_OPEN : E_WALL); }
    for (let a = 0; a < FROM; a++) { const [x, z] = cellOf(q, a, 0); setEdge(s, x, z, (q.d + 2) & 3, E_TALL); }
    for (let a = TO; a < LONG; a++) { const [x, z] = cellOf(q, a, DEEP - 1); setEdge(s, x, z, q.d, E_TALL); g.ports.push({ x, z, d: q.d, room: R.id }); }
    for (const c of R.cells) s.frozen[c] = 1; mouths.push(cellOf(q, 0, 0)); U.ways.push(q);
    V.clear ??= new Set(); for (let a = -1; a <= FROM; a++) for (let b = -1; b >= -3; b--) { const [x, z] = cellOf(q, a, b); if (inside(x, z)) V.clear.add(g.c(x, z)); } // nothing tall right in front of it
  }
  if (!U.ways.length) return null; dress(g, U, biome); return U;
}

/** What hangs half way up in there. rail: what runs along the walls, see midrail, lamp: see walllamp, i: how strong they are, sign: the first half of what is written at the end of it (and what is in the middle), each of which is the same upside down */
interface Dress { rail: PropParams; lamp: PropParams; signs: [string, string?][]; plate?: PropParams }
const PLAIN: PropParams = { k: 0, c: 1, i: 20 }, DRESS: Record<number, Dress> = {
  [LOBBY]: { rail: { k: 0, c: 0xb39a63 }, lamp: { ...PLAIN, c: 0 }, signs: [['NO ', 'X'], ['OH'], ['SI'], ['NO ']], plate: { pc: 0xd8c58c, c: 0x3a3122 } }, [OFFICE]: { rail: { k: 0, c: 0x7d8790 }, lamp: PLAIN, signs: [['9', '-'], ['ON '], ['9 ', '-']] }, [POOLS]: { rail: { k: 2, c: 0xdfe6e4 }, lamp: { k: 2, c: 2, i: 90 }, signs: [['NOW NO SW', 'I'], ['SWIMS NO'], ['NO SW', 'I']], plate: { pc: 0xeef2ee, c: 0x1c5d6e } },
  [HOTEL]: { rail: { k: 1, c: 0xffffff }, lamp: { k: 1, c: 3, i: 260 }, signs: [['609', '-'], ['69', '-'], ['906', '-']], plate: { pc: 0xb9965a, c: 0x2a1c10 } }, [UTILITY]: { rail: { k: 3, c: 0xc9a227 }, lamp: { k: 2, c: 1, i: 80, mc: 0x6d7275 }, signs: [['HO', ''], ['SO', ''], ['1 ', 'X']] }, [CLINIC]: { rail: { k: 0, c: 0x9db3a0 }, lamp: PLAIN, signs: [['NOON', '-'], ['ON '], ['SI']] },
  [MALL]: { rail: { k: 1, c: 0xd9d2c4, m: M.pPlastic }, lamp: { k: 3, c: 1, i: 30 }, signs: [['WOW '], ['9 ', '-'], ['MOM ']], plate: { pc: 0xf2ede4, c: 0xa33a5c } }, [PARKING]: { rail: { k: 3, c: 0xd6b32a }, lamp: PLAIN, signs: [['-', '1'], ['-', '0'], ['-', '8']], plate: { pc: 0xd6b32a, c: 0x1b1c1d } }, [SCHOOL]: { rail: { k: 0, c: 0x9a7348, m: M.pWood }, lamp: PLAIN, signs: [['1 X 1 ', '='], ['69 ', '='], ['8 X 8 ', '=']], plate: { pc: 0x2f4a3c, c: 0xe9e6da } },
  [STREET]: { rail: { k: 2, c: 0x35523f }, lamp: { k: 2, c: 1, i: 90, mc: 0x2b3a31 }, signs: [['NO MO'], ['NO MOW NO'], ['1691 ', '-']] }, [NIGHT]: { rail: { k: 2, c: 0x2b2f33 }, lamp: { k: 2, c: 0, i: 60, mc: 0x24282b }, signs: [['NO MO'], ['1001 ', '-']] }, [AIRPORT]: { rail: { k: 0, c: 0x5c6770 }, lamp: { k: 0, l: 2.4, c: 1, i: 18 }, signs: [['S 69', ''], ['N 1001', ''], ['H 1', '']], plate: { pc: 0xe3b321, c: 0x17191b } },
  [METRO]: { rail: { k: 2, c: 0x3d5a80 }, lamp: { k: 0, l: 2.4, c: 1, i: 18 }, signs: [['NO'], ['609 ', '-'], ['1 ', '-']], plate: { pc: 0x1f3d63, c: 0xe9e9e4 } }, [CINEMA]: { rail: { k: 1, c: 0xffffff }, lamp: { k: 1, c: 3, i: 320, sc: 0xc98a4b }, signs: [['XI'], ['NO'], ['SIX ']], plate: { pc: 0x2a1512, c: 0xc9a45c } }, [STUDIO]: { rail: { k: 3, c: 0xb8bcbc }, lamp: { k: 2, c: 1, i: 80, mc: 0x3a3d3f }, signs: [['ON '], ['NO ', 'X']], plate: { pc: 0x1f2021, c: 0xe3e0d6 } },
  [MUSEUM]: { rail: { k: 1, c: 0xe8e4da, m: M.pPlastic }, lamp: { k: 1, c: 1, i: 80, sc: 0xe4e2da, mc: 0x9a9a94 }, signs: [['1881 ', '-'], ['1691 ', '-'], ['1961', '-']], plate: { pc: 0xf3f1ea, c: 0x2a2a28 } }, [WEATHER]: { rail: { k: 2, c: 0xd5dde0 }, lamp: { k: 3, c: 1, i: 30 }, signs: [['NO SNOW'], ['SNOW ']], plate: { pc: 0xf0f3f4, c: 0x2f5570 } }, [STORAGE]: { rail: { k: 0, c: 0xd8601c }, lamp: PLAIN, signs: [['1001', ''], ['609', ''], ['86', '']], plate: { pc: 0xd8601c, c: 0xf2f0ea } },
};
/** hang all of that up. Of whatever can be seen from its middle there are two */
function dress(g: Gen, u: Upside, biome: number): void {
  const s = g.s, D = DRESS[biome], r = new RNG(hashInts(s.seed, 4901)), W = HALF / CELL; let pair = 1;
  for (const t of u.ways) {
    /** a: along it, b: across, y: how far above the middle (m), face: which way it looks. alone: nobody sees it who could notice that there is only one */
    const put = (type: string, a: number, b: number, y: number, face: number, p: PropParams, alone = false): void => {
      const at = (a: number, b: number): [number, number] => [(t.x + 0.5 + (a - 0.5) * DX[t.e] + (b - 0.5) * DX[t.d]) * CELL, (t.z + 0.5 + (a - 0.5) * DZ[t.e] + (b - 0.5) * DZ[t.d]) * CELL], [x, z] = at(a, b), seed = r.int(1e6), o = addProp(s, type, x, middle(t) + y, z, face * 90, p, { seed }); if (alone) return;
      const [X, Z] = at(a, 2 * AXIS - b), q = addProp(s, type, X, middle(t) - y, Z, across(t, face) * 90, { ...p, qr: 1 }, { seed }); o.pair = q.pair = pair++;
    };
    /** a rail along the wall from there to there. Whoever stands in front of it has the smaller number of a or b on their left if that is where +x is. ends: one can see where it begins (1), and where it ends (2). lamps: what is in its way */
    const rail = (fixed: number, from: number, to: number, face: number, ends: number, lamps: number[] = [], alone = false): void => {
      const run = (face ^ t.e) & 1 ? 1 : 0 /* does it run along a? */, mid = Math.round((from + to) * CELL * 50) / 100 / CELL, left = run ? [DX[t.e], DZ[t.e]] : [DX[t.d], DZ[t.d]], ax = (face * Math.PI) / 2, k = Math.round(Math.cos(ax) * left[0] + Math.sin(ax) * left[1]), p = (from - mid) * CELL, q = (to - mid) * CELL, x0 = Math.min(p * k, q * k), x1 = Math.max(p * k, q * k);
      const g = lamps.map((q) => Math.round((q - mid) * CELL * k * 1e4) / 1e4); // +x is on the left of whoever looks at it
      put('midrail', run ? mid : fixed, run ? fixed : mid, 0, face, { ...D.rail, x0: Math.round(x0 * 1e4) / 1e4, x1: Math.round(x1 * 1e4) / 1e4, ...(ends ? { e: k > 0 ? ((ends & 1) << 1) | (ends >> 1) : ends } : {}), ...(D.rail.k === 2 && g.length ? { g: g.join(','), gw: lampHalf(D.lamp) + 0.07 } : {}) }, alone);
    };
    const away = t.d, back = (t.d + 2) & 3, on = t.e, home = (t.e + 2) & 3, e = PROUD[Number(D.rail.k)] / CELL, [l, m = ''] = r.pick(D.signs), [l2, m2 = ''] = r.pick(D.signs), lamp = { ...D.lamp, i: Number(D.lamp.i ?? 20) };
    const along = [3.5, MID, 10.5]; rail(2 + W, FROM - W - e, TO + W + e, away, 3, along); // the straight part
    for (const a of along) put('walllamp', a, 2 + W, 0, away, lamp);
    for (const [end, face, text, middle] of [[W, on, l, m], [LONG - W, home, l2, m2]] as const) { // what one walks towards
      const w = plateWidth(text, middle) / 2 / CELL; rail(end, W, AXIS - w + 0.01, face, 3, [1.35]); put('halfplate', end, AXIS, 0, face, { ...(D.plate ?? {}), t: text, m: middle }); put('walllamp', end, 1.35, 0, face, lamp);
    }
    rail(FROM - W, W, 2 + W + e, home, 3); rail(TO + W, W, 2 + W + e, on, 3); rail(DEEP - W, W, FROM - W, back, 0, [], true); rail(W, TO + W, LONG - W, away, 0, [], true);
  }
}

/** where the mouth of the corridor they come through should be: somewhere in front of the first of these. x, z, d: its last cell and which way it leads out of it, before it is put anywhere */
export function inFrontOf(g: Gen, q: Twist, p: { x: number; z: number; d: number }): Iso {
  const r = g.r, k = r.int(4), d = (p.d + k) & 3, [x, z] = cellOf(q, r.irange(TO - 5, LONG + 4), DEEP + r.irange(0, 5)), T: Iso = { k, tx: 0, tz: 0 }; T.tx = x - DX[d] - isoCX(T, p.x, p.z); T.tz = z - DZ[d] - isoCZ(T, p.x, p.z); return T;
}
/** The floor at the upper end of it, from which stairs lead down. from: the cell in front of the corridor they come through, if this is where that ends. False if there is something in between */
export function landing(g: Gen, biome: number, q: Twist, from?: [number, number]): boolean {
  const r = g.r, s = g.s, N = g.room('nextdoor', biome, { floor: q.floor }), at = [cellOf(q, TO, DEEP), cellOf(q, TO + 1, DEEP), ...(from ? [from] : [cellOf(q, TO + r.irange(-1, 2), DEEP + r.irange(2, 3))])], xs = at.map((p) => p[0]), zs = at.map((p) => p[1]), e = (): number => r.irange(0, 2);
  const x0 = Math.max(2, Math.min(...xs) - e()), z0 = Math.max(2, Math.min(...zs) - e()), x1 = Math.min(g.W - 3, Math.max(...xs) + e()), z1 = Math.min(g.H - 3, Math.max(...zs) + e());
  if (at.some(([x, z]) => !g.free(x, z))) return false; g.fillRect(N, [x0, z0, x1, z1]);
  // can one get from one to the other?
  const seen = new Set<number>([g.c(...at[0])]); for (const c of seen) for (let d = 0; d < 4; d++) { const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (isOpen(s, x, z) && s.room[g.c(x, z)] === N.id && getEdge(s, g.X(c), g.Z(c), d) === E_OPEN) seen.add(g.c(x, z)); }
  return at.every(([x, z]) => seen.has(g.c(x, z)));
}
/** what nobody draws on */
const LOOSE = new Set<number>([L.turf, L.ballast, L.foliage, L.net, L.sand, L.snow, L.cloud]);
/** In some of these halls somebody has been up there before, and did not get any further than the middle. Right below that somebody else has drawn round them. See build/track.ts */
export function fallen(g: Gen, u: Upside): void {
  const s = g.s, r = new RNG(hashInts(s.seed, 4905)); if (!r.chance(0.8)) return; const V = g.rooms[u.hall - 1], stood = solid(s, s.props), t = u.ways[u.ways.length - 1], [mx, mz] = cellOf(t, 0, 0), all: [number, number][] = [];
  for (const c of g.rooms.flatMap((R) => (R === V || (R.hall && R.hall === V.hall) ? R.cells : []))) {
    const X = g.X(c), Z = g.Z(c), m = s.fMat[c], far = Math.hypot(X - mx, Z - mz); if (far < 6 || s.ceilH[c] !== u.ceil || LOOSE.has(MATS[m].layer) || MATS[m].none || MATS[m].hidden) continue;
    let ok = true; for (let j = -1; j < 2 && ok; j++) for (let i = -1; i < 2 && ok; i++) { const n = g.c(X + i, Z + j); ok = !!s.open[n] && s.room[n] === s.room[c] && s.floorH[n] === s.floorH[c] && !s.wet[n] && !s.tilt[n] && !(stood[n] & 1) && s.cMat[n] !== M.rainCeil; } if (!ok) continue;
    const x = (X + 0.5) * CELL, z = (Z + 0.5) * CELL; if (s.props.some((p) => { const d = Math.hypot(p.x - x, p.z - z), y = p.y - s.floorH[c] / 100, w = Math.max(Number(p.p.w ?? 0), Number(p.p.l ?? 0), Number(p.p.d ?? 0)) / 2; return y < 1.2 ? d < 1.15 + Math.min(w, 2.4) : y > u.ceil / 100 - s.floorH[c] / 100 - 0.8 && d < 0.7; })) continue;
    all.push([c, 1 / (3 + Math.abs(far - 11))]);
  }
  if (!all.length) return; const c = r.weighted(all), x = (g.X(c) + 0.5) * CELL, z = (g.Z(c) + 0.5) * CELL, a = matAvg(s.fMat[c]); u.fell = [x, z];
  addProp(s, 'chalked', x, s.floorH[c] / 100, z, r.irange(0, 359), { c: a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1 > 0.42 ? 0x1d1f26 : 0xe9e6da }, { seed: r.int(1e6) });
}
/** Nothing that leads out of the hall may reach up to its ceiling, or those who walk on that could not see why they cannot get through */
export function lintels(g: Gen, u: Upside): void {
  const s = g.s, V = g.rooms[u.hall - 1]; for (const R of g.rooms) if (R === V || R.hall === V.hall) for (const c of R.cells) for (let d = 0; d < 4; d++) {
    const x = g.X(c) + DX[d], z = g.Z(c) + DZ[d]; if (!isOpen(s, x, z)) continue; const n = g.c(x, z), Q = g.rooms[s.room[n] - 1], k = getEdge(s, g.X(c), g.Z(c), d); if (Q === V || Q.hall || Q.style === 'twist' || k === E_WALL) continue;
    const top = Math.min(s.ceilH[c], s.ceilH[n]); if (top <= u.ceil - 45) continue; if (k === E_OPEN || k === E_TALL) setEdge(s, g.X(c), g.Z(c), d, u.ceil < 285 ? E_DOOR : E_WIDE);
  }
}
