/**
 * THE DEEP END (world/plunge.ts): how it gets into a room. Any large room will do that has a level floor and is not under water already. Nothing in that room takes any notice of it: the floor goes on up to its edge, whatever stands
 * around goes on standing around, and the lamps hang over the water as they do over everything else.
 *
 * What is in it is always the same, and it stands in the same places. That is how one can tell.
 */
import { DX, DZ } from '../core/iso.ts';
import { M } from '../world/mats.ts';
import { DEEP, FRONT, LONG, Plunge, RING, RISE, STEPS, TREADS, WIDE, cellOf, pointOf } from '../world/plunge.ts';
import { CELL, addProp, isOpen, slope } from '../world/sheet.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, MUSEUM, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STORAGE, STREET, STUDIO, UTILITY } from './biomes.ts';
import type { Gen } from './gen.ts';
import { type Hall, openHall, tunnels } from './halls.ts';
import type { PropParams } from './registry.ts';

/** rooms that have a floor of their own: one goes down in them, or all of it is in the way */
const NOT = new Set(['beach', 'rings', 'walk', 'street', 'platform', 'screen', 'stalls', 'stage', 'takes', 'rain', 'sun', 'snow', 'tunnel']);
/** can there be one in such a room? */
export const level = (h: Pick<Hall, 'kind' | 'roof' | 'arch' | 'low'>): boolean => !h.roof && !h.arch && !h.low && !NOT.has(h.kind);
/** the areas that have such rooms */
export const DIPS = [LOBBY, OFFICE, POOLS, HOTEL, UTILITY, CLINIC, HOME, MALL, PARKING, SCHOOL, STREET, NIGHT, AIRPORT, METRO, CINEMA, STUDIO, MUSEUM, STORAGE];

/** Nothing, if there is no space for it */
export function layPlunge(g: Gen, biome: number, want?: string[]): Plunge | null {
  const s = g.s, r = g.r, across = WIDE + 2 * RING, down = LONG + FRONT + RING, V = openHall(g, biome, want, level, (_x, _z, w, h) => Math.max(w, h) >= down && Math.min(w, h) >= across); if (!V) return null; tunnels(g, V);
  const H = V.hall!; if (H.water) Object.assign(H, { water: '', deep: 0, rim: 0 }); H.sunk = 0; H.sense = false; // one of them is enough
  const own = new Set(V.cells), free = (x: number, z: number): boolean => { if (!isOpen(s, x, z)) return false; const c = g.c(x, z); return own.has(c) && !s.frozen[c] && !s.tilt[c] && !s.wet[c] && s.floorH[c] === 0 && s.ceilH[c] === V.ceil; }, all: [Plunge, number][] = [], [x0, z0, x1, z1] = g.bounds(V);
  for (let d = 0; d < 4; d++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const P: Plunge = { x, z, d, room: 0, hall: V.id }; let ok = free(x, z); for (const [a, b] of [[-FRONT, -RING], [-FRONT, WIDE + RING - 1], [LONG + RING - 1, -RING], [LONG + RING - 1, WIDE + RING - 1]]) ok &&= free(...cellOf(P, a, b));
    for (let a = -FRONT; a < LONG + RING && ok; a++) for (let b = -RING; b < WIDE + RING && ok; b++) ok = free(...cellOf(P, a, b)); if (!ok) continue; const [mx, mz] = cellOf(P, LONG >> 1, WIDE >> 1); all.push([P, 1 / (2 + Math.hypot(mx - (x0 + x1) / 2, mz - (z0 + z1) / 2))]);
  }
  if (!all.length) return null; const P = r.weighted(all), R = g.room('hinge', biome, { quiet: true, sealed: true, floor: -DEEP, ceil: V.ceil + DEEP, wm: M.poolWall, fm: M.poolBed, cm: V.cm }); P.room = R.id; R.style = 'plunge';
  for (let a = 0; a < LONG; a++) for (let b = 0; b < WIDE; b++) { const c = g.c(...cellOf(P, a, b)); s.room[c] = R.id; R.cells.push(c); s.floorH[c] = -RISE * Math.min(STEPS, a + 1); if (a < STEPS) s.tilt[c] = slope((P.d + 2) & 3, RISE, TREADS, 0, a === 0); s.fMat[c] = R.fm; s.wMat[c] = R.wm; s.wet[c] = 255; s.frozen[c] = 1; }
  V.cells = V.cells.filter((c) => s.room[c] === V.id); g.join(V.id, R.id); V.clear ??= new Set(); for (let a = -FRONT; a < LONG + RING; a++) for (let b = -RING; b < WIDE + RING; b++) { const c = g.c(...cellOf(P, a, b)); if (s.room[c] === V.id) V.clear.add(c); }
  furnish(g, P); return P;
}
/** a, b: where it stands, y: how high (m), face: which way it looks: 0 down the steps, 1 to the right for whoever goes down them, 2 towards whoever does, 3 to the left. Always the same seed, for it is always the same one */
function furnish(g: Gen, P: Plunge): void {
  let n = 0; const s = g.s, put = (type: string, a: number, b: number, y: number, face: number, p: PropParams = {}): void => { const [x, z] = pointOf(P, a, b); addProp(s, type, x, y, z, (((P.d + face) * 90) % 360 + 360) % 360, p, { seed: 4100 + n++ }); }, low = -DEEP / 100, wall = 0.01 / CELL; /* whole centimetres: anything else is rounded, and not the same way in every direction */
  put('deeprim', 0, WIDE / 2, 0, 0); for (const b of [1.5, WIDE - 1.5]) put('deeprail', 0, b, 0, 0); put('deepline', 0, WIDE / 2, low, 0);
  for (const a of [STEPS + 1.5, STEPS + 5]) { put('deeplamp', a, wall, low + 2.3, 1); put('deeplamp', a, WIDE - wall, low + 2.3, 3); }
  // somebody lives here, or has a place to sit when they are waiting for something
  put('rug', 12.35, 3.5, low, 0, { w: 2.6, l: 1.9, c: 0x9a8f6a, c2: 0x5d7a78 }); put('sofa', 13.034, 3.612, low, 2, { n: 1, c: 0xc7a24e }); /* 4 cm further back than a round number: otherwise one of its sides would be exactly where the light is measured, and look different in every other place */ put('floorlamp', 12.95, 4.55, low, 2, { i: 95, up: 1, r: 9 }); put('table', 12.55, 2.55, low, 2, { w: 0.5, l: 0.5, h: 0.52, c: 0xc9a26c }); put('phone', 12.55, 2.55, low + 0.52, 2.1);
}
/** The room's own lamps, over the water. They hang where they would if there were a floor below them */
export function overhead(g: Gen, P: Plunge): void {
  const s = g.s, V = g.rooms[P.hall - 1], L = V.light; if (!L || L.type === 'none') return; const inside = (c: number): boolean => s.room[c] === P.room || (s.room[c] === V.id && !s.frozen[c] && s.ceilH[c] === V.ceil);
  for (const c of g.rooms[P.room - 1].cells) {
    const x = g.X(c), z = g.Z(c); if ((((x - L.ox) % L.px) + L.px) % L.px || (((z - L.oz) % L.pz) + L.pz) % L.pz) continue; const e = L.rot ? g.W : 1; if (L.type === 'slot' && !(inside(c - e) && inside(c + e))) continue; const [w, l] = L.rot ? [L.pz, L.px] : [L.px, L.pz];
    g.fixture(V, L.type, x + 0.5, z + 0.5, L.rot, L.int, 1, L.type === 'skyglow' ? { w: Math.round(w * CELL * 100) / 100, l: Math.round(l * CELL * 100) / 100, c: L.col, ...(L.int < 0.2 ? { i: L.int } : {}) } : { c: L.col }).fixed = true;
  }
}
