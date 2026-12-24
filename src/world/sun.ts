/**
 * Daylight. It falls in at a slant, so whether there is a patch of sun on this piece of floor is decided somewhere else: by an opening
 * in the ceiling a few cells away, and by everything that stands in between. Two pieces of floor are only the same if all of that is.
 */
import { DX, DZ, isoCX, isoCZ, isoInv } from '../core/iso.ts';
import type { Hall } from '../gen/halls.ts';
import { homes, type Sheet } from './sheet.ts';

const mod = (a: number, n: number): number => ((a % n) + n) % n, WALL = 1;
/** is this cell of the pattern open to the sky? */
export const paneAt = (h: Hall, u: number, v: number): boolean => { const a = mod(u, 6), b = mod(v, 6); return !!h.roof && (a === 2 || a === 3) && (h.roof !== 'wells' || b === 2 || b === 3); };

/** the cells one passes over on the way from anywhere in a cell towards the sun. az: where it stands, in degrees, reach: how far away it can shine from (cells) */
export function band(az: number, reach: number): [number, number][] {
  const a = (az * Math.PI) / 180, dx = Math.sin(a), dz = -Math.cos(a), o = new Map<string, [number, number]>();
  for (let t = 0; t <= reach + 0.05; t += 0.05) { const x = Math.floor(dx * t + 1e-9), z = Math.floor(dz * t + 1e-9); for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (dx * t + 1 - (x + i) > 1e-6 && dz * t + 1 - (z + j) > 1e-6) o.set(`${x + i} ${z + j}`, [x + i, z + j]); }
  return [...o.values()];
}

/** the same for one of these halls: from which cells can light come down to a floor that lies so many cm below its ceiling? */
export const under = (h: Hall, tall: number): [number, number][] => band(mod(h.az + 90 * h.L.k, 360), Math.ceil(((tall + h.up) / 120 / Math.tan((h.el * Math.PI) / 180)) * 4) / 4);

/** the four cells below a piece of glass roof */
export const below = (s: Sheet, p: { x: number; z: number }): number[] => { const x = Math.round(p.x / 1.2), z = Math.round(p.z / 1.2), c = z * s.w + x; return [c - s.w - 1, c - s.w, c - 1, c]; };
/** 1 for every cell with a piece of glass above it */
function openings(s: Sheet): Uint8Array {
  const o = new Uint8Array(s.w * s.h), H = homes(s); for (const p of s.props) if (p.type === 'skylight') for (const c of below(s, p)) o[H ? H[c] : c] = 1; if (H) for (let c = 0; c < H.length; c++) o[c] = o[H[c]]; return o;
}

/**
 * What has been brought here from a room without a sun has to go on without one. Closes the openings whose light would fall on it,
 * unless they have been brought along as well.
 */
export function shade(s: Sheet): void {
  const own = new Map(s.rooms.map((r) => [r.id, !!r.hall?.roof && !r.foreign])), H = homes(s), beam = beams(s); if (!beam) return; const pane = openings(s), off = new Set<number>();
  for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.frozen[c] && !own.get(s.room[c]) && (!H || H[c] === c)) for (const q of [c, ...beam(c)]) if (pane[q] && !s.frozen[q]) off.add(H ? H[q] : q);
  if (!off.size) return; const gone = new Set<number>(), by = new Map(s.rooms.map((r) => [r.id, r]));
  s.props = s.props.filter((p) => { if (p.type !== 'skylight') return true; const l = below(s, p).map((c) => (H ? H[c] : c)); if (!l.some((c) => off.has(c))) return true; for (const c of l) gone.add(c); return false; });
  for (let c = 0; c < s.open.length; c++) if (gone.has(H ? H[c] : c)) { const r = by.get(s.room[c]); if (r?.hall && s.ceilH[c] === r.floor + r.ceil + r.hall.up) s.ceilH[c] -= r.hall.up; } // only what was raised for it
}

/**
 * Which other cells have a say in whether the sun shines on this one? Null where there is no daylight at all.
 * Not only those it does shine through: where a wall is in the way, that wall belongs to it as well.
 * could: also where there is no opening, but would be one if the hall went on. Whoever builds the same thing again needs to know what has kept the sun out
 */
export function beams(s: Sheet, could = false): ((c: number) => number[]) | null {
  const pane = openings(s);
  const kinds = new Map<string, { h: Hall; top: number; by: Map<number, [number, number][]>; rooms: Set<number> }>();
  for (const r of s.rooms) {
    const h = r.hall; if (!h?.roof) continue; const top = r.ceil + r.floor, key = [h.roof, h.L.k, h.L.tx, h.L.tz, h.az, h.el, top].join(' '), q = kinds.get(key);
    if (q) q.rooms.add(r.id); else kinds.set(key, { h, top, by: new Map(), rooms: new Set([r.id]) });
  }
  if (!kinds.size) return null; const W = s.w, side = (c: number, d: number): number => (d === 0 ? s.eN[c] : d === 2 ? s.eN[c + W] : s.eW[c + ((c / W) | 0) + (d === 1 ? 1 : 0)]);
  return (c) => {
    const x = c % W, z = (c / W) | 0, all = new Set<number>();
    for (const { h, top, by, rooms } of kinds.values()) {
      const f = s.floorH[c], at = by.get(f) ?? under(h, top - f); by.set(f, at); // the deeper the floor, the further away is the glass its light comes through
      const inv = isoInv(h.L); if (could && !at.some(([i, j]) => paneAt(h, isoCX(inv, x + i, z + j), isoCZ(inv, x + i, z + j)))) continue;
      const may = new Set(at.map(([i, j]) => (x + i >= 0 && z + j >= 0 && x + i < W && z + j < s.h ? c + i + j * W : -1))), seen = new Set([c]), st = [c]; let lit = rooms.has(s.room[c]) && (could || pane[c] === 1);
      while (st.length) { const q = st.pop()!; for (let d = 0; d < 4; d++) { const n = q + DX[d] + DZ[d] * W; if (!may.has(n) || seen.has(n) || !s.open[n] || side(q, d) === WALL) continue; seen.add(n); st.push(n); if (rooms.has(s.room[n]) && (could || pane[n])) lit = true; } }
      if (lit) for (const q of seen) if (q !== c) all.add(q);
    }
    return [...all];
  };
}
