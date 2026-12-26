/**
 * A STOREY OF A SHAFT. A room like any other around here, with an opening in its floor and the same one in its ceiling. What is below that, and what is above it, is somewhere else altogether (game/deep.ts): it goes through all of
 * them, and in every place there is they have dealt with it in their own way. They sit round it, or they have put a rope along it, or parked in front of it. Nobody has thought of filling it in.
 *
 * What is seen of a storey from the one above is a ring of two metres around the opening, and from further up even less. So whatever tells one storey from the other stands at the edge. On at least two sides there is nothing: somebody
 * who holds on to it there has to be able to get out.
 */
import { DX, DZ } from '../core/iso.ts';
import { M, isDay, isSky } from '../world/mats.ts';
import { CELL, E_DOOR, E_OPEN, E_WALL, E_WIDE, PropInst, getEdge, isOpen, setEdge } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STORAGE, STREET, STUDIO, UTILITY, WEATHER } from './biomes.ts';
import { type Gen, SKY } from './gen.ts';
import type { PropParams } from './registry.ts';
import { Site } from './site.ts';
import { opening, through } from './storeys.ts';

/** how thick every floor is (cm), and how large the opening (cells): the same everywhere, or one would not fit on top of the other */
export const FLOOR = 40, WIDE = 2;
const plain = { ident: false };

interface Room { S: Site; w: number; h: number; hx: number; hz: number; /** something at the edge: on side d, so far away from it, so far along it (m). What hangs down into the opening has to be inside of it (below 0), or it belongs to the floor and ends where that ends. It faces the opening, or is turned by so much. eye: it looks at the middle of it */ rim(d: number, out: number, t: number, type: string, p?: PropParams, o?: { turn?: number; y?: number; eye?: boolean }): PropInst | null; /** something on a wall, n cells wide, where there is one that is free */ wall(type: string, p: PropParams, y?: number, n?: number): PropInst | null }
interface Look { /** walls, floor, ceiling, height */ skin: [number, number, number, number][]; /** what is between two storeys, see `cutfloor`, and whether the floor is something soft */ k: 0 | 1 | 2; soft: 0 | 1; /** its lamps: which, how bright, how far apart */ light: [string, number, number?, number?, number?]; size?: [number, number]; /** next to it there is often something that is higher or lower: so it is not open to the sides */ shy?: 1; /** what colour things are written in on its walls */ ink: number; put(D: Room): void }

export const LOOKS: Record<number, Look> = {
  // somebody was on the phone
  [LOBBY]: { skin: [[M.wpYellow, M.carpetY, M.ceilY, 270]], k: 0, soft: 1, light: ['troffer', 8.4], ink: 0x6e5a1e, put(D) { D.rim(0, -0.04, -0.35, 'overedge', { k: 0, l: 0.45, dn: 1.25, sway: 0.03 }); D.rim(2, 0.3, 0.5, 'wetfloor', {}, { turn: 160 }); D.wall('plant', { h: 1.5 }); } },
  // they have had a meeting about it
  [OFFICE]: { skin: [[M.paintWhite, M.carpetTile, M.ceilW, 270], [M.paintWhite, M.carpetTileG, M.ceilW, 270]], k: 0, soft: 1, light: ['square', 7.6], ink: 0x3d5f74, put(D) { const c = D.S.r.pick([0x2b3a4a, 0x35383c, 0x5a2f2f]); for (const [d, t] of [[0, -0.55], [0, 0.6], [1, 0.1], [2, 0.5], [3, -0.35]]) D.rim(d, 0.42, t, 'swivel', { c }, { turn: D.S.r.irange(-14, 14) }); D.rim(2, 0.5, -0.75, 'paper'); D.wall('whiteboard', { w: 1.8, t: 'HOW DEEP ?' }, 1.45, 2); } },
  // one could dive into it
  [POOLS]: { skin: [[M.poolWall, M.poolFloor, M.poolCeil, 420]], k: 1, soft: 0, light: ['lightbox', 9.6], shy: 1, ink: 0x2f7f88, put(D) { D.rim(0, 0.17, 0, 'startblock', {}, { turn: 0 }); D.rim(1, -0.01, 0, 'ladder', { dn: 1.25, n: 4 }); D.wall('lifering', {}, 1.45); D.rim(2, 1.5, 0.5, 'sunbed', { up: 38 }, { turn: 90 }); D.rim(3, 0.6, -0.9, 'wetfloor', {}, { turn: 40 }); } },
  // it is part of the house, so there is a rope along it
  [HOTEL]: { skin: [[M.damaskRed, M.hotelCarpet, M.ceilPlaster, 285], [M.damaskGreen, M.hotelCarpetT, M.ceilPlaster, 285]], k: 0, soft: 1, light: ['downlight', 136], ink: 0xd8b56a, put(D) { D.rim(0, 0.3, 0, 'stanchion', { n: 2, w: 2.7, l: 0 }); D.rim(1, 0.3, 0, 'stanchion', { n: 2, w: 2.7, l: 0 }); D.rim(2, 0.45, 0.8, 'suitcase', { c: 0x5a3a22, k: 1 }, { turn: 24 }); D.wall('dresser', { w: 0.9, c: 0x6b4a2e }); D.wall('sconce', {}, 1.7); D.wall('sconce', {}, 1.7); } },
  // work goes on, or it would if there were anybody
  [UTILITY]: { skin: [[M.concWall, M.concFloor, M.concCeil, 300]], k: 1, soft: 0, light: ['batten', 26], ink: 0xc9a227, put(D) { for (const [d, t] of [[0, 1.35], [1, 1.35], [2, 1.35]]) D.rim(d, 0.2, t, 'cone', {}); D.rim(0, -0.04, 0.2, 'overedge', { k: 2, l: 1.5, dn: 1.5, sway: 0.3 }); D.rim(0, 1.15, -0.8, 'stepladder', { h: 2 }, { turn: 65 }); D.rim(3, 0.5, 0.9, 'barrel', { c: 0x3d5f74 }); D.wall('pallet', {}, 0, 2); } },
  // they were taken this far
  [CLINIC]: { skin: [[M.twoTone, M.vctGreen, M.ceilW, 285]], k: 0, soft: 0, light: ['troffer', 7.8], ink: 0x3f7a6a, put(D) { D.rim(0, 0.84, 0.15, 'gurney', { sheet: 1 }, { turn: 3 }); D.rim(0, 0.6, 0.85, 'ivstand'); D.rim(1, 0.5, 0.2, 'wheelchair', {}, { turn: -8 }); D.wall('sign', { i: 'sign_wait' }, 1.6); } },
  // it is on every evening
  [HOME]: { skin: [[M.homeWall, M.homeFloor, M.homeCeil, 255], [M.homeWallP, M.homeFloor, M.homeCeil, 255]], k: 0, soft: 0, light: ['dome', 104], ink: 0x7d5a48, put(D) { D.rim(0, 1.32, 0, 'sofa', { n: 2, c: D.S.r.pick([0x7c5a50, 0x6a6f4e, 0x54667a]) }); D.rim(0, 1.1, 1.05, 'floorlamp', { i: 11 }); D.rim(0, 0.28, -0.45, 'mug'); D.rim(1, 0.35, 0.6, 'ball', { r: 0.13 }); D.wall('dresser', { w: 1.1 }); D.wall('picture', { i: 3 }, 1.5); } },
  // a place to sit and watch it
  [MALL]: { skin: [[M.mallWall, M.mallFloor, M.mallCeil, 420], [M.mallWallP, M.mallFloorP, M.mallCeil, 420]], k: 1, soft: 0, light: ['square', 10.6], shy: 1, ink: 0xb0533a, put(D) { D.rim(0, 1.25, 1.75, 'planter', { r: 0.6 }); D.rim(0, 1.25, -1.75, 'planter', { r: 0.6 }); D.rim(0, 0.75, 0, 'gallerybench', { w: 1.8 }); D.rim(2, 0.75, 0, 'gallerybench', { w: 1.8 }); D.rim(1, 0.45, 0.9, 'wetfloor', {}, { turn: 70 }); } },
  // it stopped in time
  [PARKING]: { skin: [[M.parkR, M.parkFloor, M.concCeil, 285], [M.parkG, M.parkFloor, M.concCeil, 285], [M.parkY, M.parkFloor, M.concCeil, 285]], k: 1, soft: 0, light: ['batten', 22], size: [12, 9], ink: 0xe2e2da, put(D) { D.rim(0, 2.55, 0, 'car', { on: 1, c: D.S.r.pick([0x7a2a24, 0x2c4a6a, 0x8a8c88, 0x3a4a3a]) }); for (const t of [-1.35, 1.35]) D.rim(0, 2.6, t, 'bayline', { l: 4.8 }); D.rim(2, 0.35, 0, 'wheelstop', { l: 1.6 }); } },
  // the lesson goes on round it
  [SCHOOL]: { skin: [[M.schoolWall, M.vctCream, M.ceilW, 300], [M.schoolWallO, M.vctCream, M.ceilW, 300]], k: 0, soft: 0, light: ['troffer', 8.6], size: [10, 10], ink: 0x5f6e3a, put(D) { for (const [d, out, t] of [[3, 0.55, -0.6], [3, 0.55, 0.75], [1, 0.55, -0.6], [1, 0.55, 0.75], [2, 1.0, 0], [3, 1.95, -0.6], [1, 1.95, 0.75]]) D.rim(d, out, t, 'schooldesk', {}, { turn: [180, -90, 180, 90][d] + 180 }); D.rim(0, 3.0, 0.6, 'globe'); D.wall('worldmap', {}, 1.6, 2); } },
  // there was somebody here who had a dog
  [STREET]: { skin: [[M.skyFence, M.lawn, M.skyPanelS, 420], [M.skyHedge, M.lawn, M.skyPanelS, 420]], k: 2, soft: 1, light: ['skyglow', 1], ink: 0xf0efe6, put(D) { D.rim(0, 1.95, 0, 'kennel', { l: 0 }); D.rim(0, -0.04, 0, 'overedge', { k: 1, l: 1.42, dn: 0.95, sway: 0.16 }); D.rim(1, 0.2, -0.7, 'gnome'); D.rim(2, 1.5, 0.7, 'paddling', { d: 1.7 }); D.rim(3, 0.75, 0.3, 'deckchair', {}, { turn: 12 }); } },
  // it is lighter down there
  [NIGHT]: { skin: [[M.nightHedge, M.lawn, M.nightPanelS, 420], [M.nightFence, M.lawn, M.nightPanelS, 420]], k: 2, soft: 1, light: ['troffer', 1.9, 6, 6], ink: 0x9aa7b8, put(D) { D.rim(0, 0.5, 0.75, 'lamppost', { h: 3.1, arm: 0.8, i: 80 }); D.rim(0, 1.0, -0.5, 'bench', { l: 1.6 }); D.rim(2, 1.6, 0.3, 'trampoline', { d: 2.2 }); D.rim(1, 0.16, 0.8, 'gnome', {}, { turn: 180 }); } },
  // now boarding
  [AIRPORT]: { skin: [[M.airWall, M.airCarpet, M.airCeil, 390], [M.airWallB, M.airCarpetG, M.airCeil, 390]], k: 0, soft: 1, light: ['slot', 11], shy: 1, ink: 0x35506a, put(D) { D.rim(0, 0.95, 0, 'gateseats', { n: 4, miss: 2 }); D.rim(2, 0.95, 0, 'gateseats', { n: 4 }); D.rim(1, 0.32, -0.3, 'suitcase', { c: 0x9c2f2a }, { turn: 8 }); D.rim(1, 0.35, 0.28, 'suitcase', { h: 0.52, c: 0x2f4a63, up: 0 }, { turn: -14 }); D.rim(0, 0.2, 0, 'gatesign', { i: 1, d: 0.85 }, { y: 3.9 }); } },
  // please stand behind the line
  [METRO]: { skin: [[M.metroG, M.metroFloor, M.metroCeil, 330], [M.metroY, M.metroFloor, M.metroCeil, 330], [M.metroR, M.metroFloor, M.metroCeil, 330]], k: 1, soft: 0, light: ['slot', 9.5], ink: 0x2a2f2c, put(D) { for (let d = 0; d < 4; d++) D.rim(d, 0.6, 0, 'edging', { l: 2.4, t: d === 0 ? 1 : 0 }, { turn: -90 }); D.wall('nameplate', {}, 1.7, 2); D.wall('adframe', { i: 2, w: 2.2 }, 1.7, 2); D.rim(2, 2.0, 0, 'gallerybench', { w: 1.8, c: 0x7a4a2a }); } },
  // the best seats
  [CINEMA]: { skin: [[M.cineHall, M.cineCarpet, M.cineCeil, 390], [M.cineRed, M.cineCarpetR, M.cineBlack, 390], [M.cineHallN, M.cineCarpetG, M.cineCeil, 390]], k: 0, soft: 1, light: ['downlight', 112], ink: 0xc9a86a, put(D) { D.rim(0, 0.75, 0, 'cineseats', { n: 4, c: 0x7c1f24, down: 2, still: 1 }); D.rim(0, 1.85, 0, 'cineseats', { n: 4, c: 0x7c1f24, still: 1 }); D.rim(2, 0.75, 0, 'cineseats', { n: 4, c: 0x7c1f24, still: 1 }); for (const d of [0, 2]) D.rim(d, 0.5, 1.45, 'aislelight'); D.wall('sconce', { c: 3, i: 46, on: 1, s: 1 }, 1.9); D.wall('sconce', { c: 3, i: 46, on: 1, s: 1 }, 1.9); } },
  // it has been in a film
  [STUDIO]: { skin: [[M.backWall, M.stageFloor, M.concCeil, 420]], k: 0, soft: 0, light: ['batten', 9, 4, 4], ink: 0xd8d4c6, put(D) { D.rim(0, 1.35, 1.7, 'filmlamp', { on: 1, h: 2.1, d: 38, i: 5 }, { eye: true }); D.rim(2, 1.35, 1.8, 'filmlamp', { on: 1, h: 2.2, d: 38, i: 4 }, { eye: true }); D.rim(0, 0.85, -0.5, 'filmcamera', { on: 1, h: 1.45 }, { eye: true }); D.rim(0, 1.9, -1.3, 'dirchair', { t: 'NOBODY' }, { eye: true }); D.rim(1, 0.62, 0.3, 'tapemark', { t: 'JUMP' }, { turn: 180 }); D.wall('flightcase', {}); } },
  // it is on loan
  [MUSEUM]: { skin: [[M.galWall, M.galFloor, M.galCeil, 390]], k: 0, soft: 0, light: ['slot', 10.4], ink: 0x2a2b2e, put(D) { D.rim(0, 0.35, 0, 'stanchion', { n: 2, w: 2.8, l: 0, c: 0x1c1d22 }); D.rim(2, 0.35, 0, 'stanchion', { n: 2, w: 2.8, l: 0, c: 0x1c1d22 }); D.rim(0, 0.75, 1.75, 'standcard', { t: 'HOLE|ON LOAN|PLEASE DO NOT TOUCH' }, { turn: 180 }); D.rim(0, 2.0, 0, 'gallerybench', { w: 1.8 }); } },
  // it has been measured
  [WEATHER]: { skin: [[M.coldWall, M.coldFloor, M.coldCeil, 390], [M.coldWallB, M.coldFloor, M.coldCeil, 390]], k: 1, soft: 0, light: ['batten', 25], ink: 0x3f5a66, put(D) { D.rim(0, 0.4, 0.5, 'brolly', { c: 0xd9b43a, go: 1 }); D.rim(1, 0.5, -0.9, 'windsock', { h: 2.4 }); D.rim(2, 0.7, 0.8, 'brollystand', { n: 5 }); D.wall('barometer', {}, 1.55); D.wall('rainshelf', {}, 0, 2); } },
  // there was no box for it
  [STORAGE]: { skin: [[M.ribWall, M.storeFloor, M.coldCeil, 300]], k: 1, soft: 0, light: ['batten', 19], ink: 0xd8601c, put(D) { D.rim(0, 0.62, 0.25, 'trolley', { k: 1 }, { turn: 6 }); D.rim(0, 0.55, -0.95, 'boxes', { n: 3 }, { turn: 180 }); D.rim(3, 0.6, 0.6, 'boxes', { n: 2 }, { turn: 170 }); D.wall('boxes', { n: 5 }, 0, 2); } },
};
/** every area has one */
export const DECKS = Object.keys(LOOKS).map(Number);

/** no: what is written on its wall. Whoever counted the storeys has always come to the same result. Returns the number of the room */
export function layDeck(g: Gen, biome: number, no: number): number | null {
  const r = g.r, s = g.s, L = LOOKS[biome]; for (let i = 0; i < 500; i++) {
    const side = r.chance(0.5), [w, h] = L.size ? (side ? L.size : [L.size[1], L.size[0]]) : [r.irange(8, 10), r.irange(8, 10)], x = r.irange(5, g.W - w - 5), z = r.irange(5, g.H - h - 5); let ok = true; for (let b = z - 1; b <= z + h && ok; b++) for (let a = x - 1; a <= x + w; a++) if (!g.free(a, b)) { ok = false; break; } if (!ok) continue;
    const R = g.room('hinge', biome, { quiet: true }), S = new Site(g, R, x, z, r), [wm, fm, cm, ceil] = r.pick(L.skin), long = L.size ? (side ? 1 : 2) : 0, /* the side with more room, if there is one */ at = r.chance(0.5) ? 1 : 0, hx = long === 1 ? (at ? w - 5 : 3) : (w - WIDE + at) >> 1, hz = long === 2 ? (at ? h - 5 : 3) : (h - WIDE + (r.chance(0.5) ? 1 : 0)) >> 1, turn = long === 1 ? (at ? 3 : 1) : long === 2 ? (at ? 0 : 2) : r.int(4);
    R.style = 'deck'; S.skin(wm, fm, cm, ceil); const inside = (a: number, b: number): boolean => a >= hx && a < hx + WIDE && b >= hz && b < hz + WIDE; for (const hole of [false, true]) for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (inside(a, b) === hole) S.rect(a, b, 1, 1); // it is known by its first cell, and that should be one to stand on
    for (const c of R.cells) for (let d = 0; d < 4; d++) { const a = g.X(c) + DX[d], b = g.Z(c) + DZ[d]; setEdge(s, g.X(c), g.Z(c), d, isOpen(s, a, b) && s.room[g.c(a, b)] === R.id ? E_OPEN : E_WALL); }
    const sky = isSky(cm), ways = r.shuffle([0, 1, 2, 3]).filter((d) => !long || d !== turn).slice(0, r.irange(2, 3)); for (const d of ways) { const len = d & 1 ? h : w, n = r.chance(L.shy ? 0.9 : 0.35) && !sky ? 1 : 2, t = r.irange(1, len - 1 - n), k = n === 1 ? E_DOOR : sky || r.chance(0.5) ? E_OPEN : E_WIDE; S.port(d & 1 ? (d === 1 ? w - 1 : 0) : t, d & 1 ? t : d === 2 ? h - 1 : 0, d, k, n); }
    opening(S, hx, hz, WIDE, WIDE, FLOOR, M.nothing); S.mark(hx - 1, hz - 1, WIDE + 2, WIDE + 2); const mx = hx + WIDE / 2, mz = hz + WIDE / 2; through(S, mx, mz);
    S.at('cutfloor', mx, mz, 0, { w: WIDE * CELL, l: WIDE * CELL, h: FLOOR / 100, k: L.k, fm, cm: M.ceilW, soft: L.soft });
    const [type, I, px = 3, pz = 3, col] = L.light; if (type === 'skyglow' || isDay(cm)) S.lights('skyglow', 3, 3, hx - 1, hz - 1, SKY); else S.lights(type, px, pz, hx - 1, hz - 1, I, 0, inside, col);
    // walls without a way out in them, the longest ones first
    const free = r.shuffle(R.cells.flatMap((c) => [0, 1, 2, 3].map((d) => [g.X(c) - x, g.Z(c) - z, d] as const))).filter(([a, b, d]) => getEdge(s, x + a, z + b, d) === E_WALL && ![-1, 1].some((e) => { const A = a + (d & 1 ? 0 : e), B = b + (d & 1 ? e : 0); return A >= 0 && B >= 0 && A < w && B < h && getEdge(s, x + A, z + B, d) !== E_WALL; })), used = new Set<string>();
    const wall: Room['wall'] = (t, p, y = 0, n = 1) => { for (const [a, b, d] of free) { const l = Array.from({ length: n }, (_, j) => [a + (d & 1 ? 0 : j), b + (d & 1 ? j : 0), d].join()); if (l.some((q) => used.has(q) || !free.some((f) => f.join() === q))) continue; for (const q of l) used.add(q); return S.wall(a, b, d, t, p, y, ((n - 1) / 2) * CELL * (d === 0 || d === 1 ? 1 : -1), plain); } return null; };
    const rim: Room['rim'] = (d, out, t, kind, p = {}, o = {}) => { const q = (d + turn) & 3, f = (q * 90 + 180) % 360, a = (f * Math.PI) / 180, X = mx + DX[q] * (WIDE / 2 + out / CELL) + (Math.cos(a) * t) / CELL, Z = mz + DZ[q] * (WIDE / 2 + out / CELL) + (Math.sin(a) * t) / CELL; if (X < 0.3 || Z < 0.3 || X > w - 0.3 || Z > h - 0.3) return null;
      return S.at(kind, X, Z, o.eye ? (Math.atan2(mx - X, -(mz - Z)) * 180) / Math.PI : f + (o.turn ?? 0), p, { ident: false, y: (o.y ?? 0) - S.floor(X, Z) }); };
    L.put({ S, w, h, hx, hz, rim, wall }); wall('rowsign', { t: String(no), h: 0.95, c: L.ink });
    for (const c of R.cells) s.frozen[c] = 1; return R.id;
  } return null;
}
