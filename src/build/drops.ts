/**
 * RAIN, INDOORS. Wherever the ceiling is M.rainCeil there is a hole in it every 30 cm, sixteen to a cell, and water comes out of every one of them. A drop falls straight down until there is something in its way: the floor,
 * the roof of a bus stop, somebody's umbrella. Where that is does not change, so it is found out once, while the place is being built. The rest is a matter of time (game/rain.ts, render/rain.ts).
 * Snow comes down everywhere above a floor of M.snow, in the same sixteen columns (render/flakes.ts).
 */
import { hashInts } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { CELL, EDGE_LO, Sheet, WATER, floorAt, sideKind } from '../world/sheet.ts';
import { type MeshResult, VSTRIDE, pours } from './mesher.ts';

/** how far it is from one hole to the next (m) */
export const GAP = CELL / 4;
export interface Rain {
  /** per cell: the how manieth it is of those where it rains, or -1. Where there is no end to a place, only the block in the middle */ at: Int32Array;
  /** 17 numbers for each of them (cm): how high the ceiling is there, and then what the drops from each of its holes land on, row by row */ y: Int16Array; /** the lowest of those (cm) */ low: number;
}

export function drops(s: Sheet, m: MeshResult): Rain | undefined {
  const t = s.tile, at = new Int32Array(s.w * s.h).fill(-1), l: number[] = []; for (let c = 0; c < at.length; c++) { const x = c % s.w, z = (c / s.w) | 0; if (s.open[c] && pours(s, c) && (!t || (x >= t.x && z >= t.z && x < t.x + t.w && z < t.z + t.h))) at[c] = l.push(c) - 1; }
  if (!l.length) return undefined; const y = new Int16Array(l.length * 17);
  l.forEach((c, i) => { y[i * 17] = s.ceilH[c]; for (let k = 0; k < 16; k++) y[i * 17 + 1 + k] = Math.max(Math.round(floorAt(s, c, ((c % s.w) * 4 + (k & 3) + 0.5) * GAP, (((c / s.w) | 0) * 4 + (k >> 2) + 0.5) * GAP)), s.wet[c] ? WATER : -9999); });
  // whatever stands or hangs in the way, seen from above
  const wrap = (x: number, z: number): number => { if (t) { x = t.x + ((((x - t.x) % t.w) + t.w) % t.w); z = t.z + ((((z - t.z) % t.h) + t.h) % t.h); } return x < 0 || z < 0 || x >= s.w || z >= s.h ? -1 : at[z * s.w + x]; }, first = m.vb.byteLength / VSTRIDE - m.propMeshes.reduce((a, p) => a + p.vCount, 0), pv = m.pv;
  for (const q of m.propMeshes) {
    if (s.props[q.prop].p.go /* somebody walks about with it, see game/rain.ts */ || s.props[q.prop].type === 'yardlamp' /* so small, and so high up: it has closed again below it */ || !q.cells.some((c) => wrap(c % s.w, (c / s.w) | 0) >= 0)) continue;
    for (const [from, n] of [[q.iStart, q.iCount], [q.rStart, q.rCount], [q.wStart, q.wCount]]) for (let i = from; i < from + n; i += 3) {
      const a = (m.ib[i] - first) * 3, b = (m.ib[i + 1] - first) * 3, c = (m.ib[i + 2] - first) * 3, ax = pv[a], az = pv[a + 2], bx = pv[b], bz = pv[b + 2], cx = pv[c], cz = pv[c + 2], D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(D) < 1e-7) continue;
      // an edge that lies exactly under a hole counts, whichever way the numbers are rounded: 1 mm
      const E = 0.001 / Math.abs(D), eu = -E * Math.hypot(cx - ax, cz - az), ev = -E * Math.hypot(bx - ax, bz - az), ew = 1 + E * Math.hypot(cx - bx, cz - bz), y0 = Math.min(pv[a + 1], pv[b + 1], pv[c + 1]), y1 = Math.max(pv[a + 1], pv[b + 1], pv[c + 1]);
      const x1 = Math.floor((Math.max(ax, bx, cx) + 0.001) / GAP - 0.5), z1 = Math.floor((Math.max(az, bz, cz) + 0.001) / GAP - 0.5);
      for (let Z = Math.ceil((Math.min(az, bz, cz) - 0.001) / GAP - 0.5); Z <= z1; Z++) for (let X = Math.ceil((Math.min(ax, bx, cx) - 0.001) / GAP - 0.5); X <= x1; X++) {
        const x = (X + 0.5) * GAP - ax, z = (Z + 0.5) * GAP - az, u = (x * (cz - az) - (cx - ax) * z) / D, v = ((bx - ax) * z - x * (bz - az)) / D; if (u < eu || v < ev || u + v > ew) continue;
        const k = wrap(Math.floor(X / 4), Math.floor(Z / 4)); if (k < 0) continue; const o = k * 17 + 1 + (((Z % 4) + 4) % 4) * 4 + (((X % 4) + 4) % 4), h = Math.round(Math.min(y1, Math.max(y0, pv[a + 1] + u * (pv[b + 1] - pv[a + 1]) + v * (pv[c + 1] - pv[a + 1]))) * 100); if (h > y[o] && h <= y[k * 17]) y[o] = h;
      }
    }
  }
  let low = 1e9; for (let i = 0; i < y.length; i++) if (i % 17) low = Math.min(low, y[i]); return { at, y, low };
}
/**
 * The floor has to know as well where it is hit. The colour of its corners says so: red and green one bit for each of the sixteen places in the cell, blue how far the drops fall (4 cm each), alpha 0. And where walls have their heights
 * it has the row of places next to each of its sides, in the cells around (north, south, west and east, four bits each), and the one behind each corner: what is wet does not end where a cell does
 */
export function wetted(s: Sheet, m: MeshResult, r: Rain): void {
  const known = new Map<number, number>(), high = new Map<number, number>();
  /** snow is blown against the walls. One bit for each side of the cell that is one (north, east, south, west), and one for each corner at which one ends */
  const walls = (c: number): number => { const x = c % s.w, z = (c / s.w) | 0, at = (X: number, Z: number, d: number): boolean => X < 0 || Z < 0 || X >= s.w || Z >= s.h || EDGE_LO[sideKind(s, X, Z, d)] > 0; let o = 0; for (let d = 0; d < 4; d++) if (at(x, z, d)) o |= 1 << d; for (let q = 0; q < 4; q++) { const [a, b] = [[0, 3], [0, 1], [2, 1], [2, 3]][q], dx = b === 1 ? 1 : -1, dz = a === 2 ? 1 : -1; if (at(x, z, a) || at(x, z, b) || at(x + dx, z, a) || at(x, z + dz, b)) o |= 16 << q; } return o; };
  const u8 = new Uint8Array(m.vb), f32 = new Float32Array(m.vb), t = s.tile, wet = new Map<number, number>();
  const hit = (c: number): number => { let b = wet.get(c); if (b === undefined) { b = 0; const k = r.at[c]; if (k < 0) b = -1; else for (let j = 0; j < 16; j++) if (r.y[k * 17 + 1 + j] <= Math.round(floorAt(s, c, ((c % s.w) * 4 + (j & 3) + 0.5) * GAP, (((c / s.w) | 0) * 4 + (j >> 2) + 0.5) * GAP)) + 1) b |= 1 << j; wet.set(c, b); } return b; };
  /** is it wet there, counted in places from the corner of the cell? Where it does not rain at all, or behind a wall, it is as on this side */
  const by = (c: number, i: number, j: number): number => { const I = Math.min(3, Math.max(0, i)), J = Math.min(3, Math.max(0, j)); let X = (c % s.w) + Math.sign(i - I), Z = ((c / s.w) | 0) + Math.sign(j - J); if (t) { X = t.x + (((X - t.x) % t.w) + t.w) % t.w; Z = t.z + (((Z - t.z) % t.h) + t.h) % t.h; } const o = Z * s.w + X, b = X < 0 || Z < 0 || X >= s.w || Z >= s.h || !s.open[o] ? -1 : hit(o); return b < 0 ? (hit(c) >> (J * 4 + I)) & 1 : (b >> (((j + 4) & 3) * 4 + ((i + 4) & 3))) & 1; };
  for (let i = 0; i < m.floors.length; i += 3) {
    const [v, n, c] = [m.floors[i], m.floors[i + 1], m.floors[i + 2]], k = r.at[c]; if (k < 0) continue; const bits = hit(c), low = s.floorH[c]; let side = 0; for (let j = 0; j < 4; j++) side |= (by(c, j, -1) << j) | (by(c, j, 4) << (4 + j)) | (by(c, -1, j) << (8 + j)) | (by(c, 4, j) << (12 + j)); const edge = by(c, -1, -1) | (by(c, 4, -1) << 1) | (by(c, -1, 4) << 2) | (by(c, 4, 4) << 3), /* and which cell it is, or its neighbour: at the very edge a point can lie a hair outside */ which = ((c % s.w) & 1) << 4 | (((c / s.w) | 0) & 1) << 5; known.set(c, side | (edge << 16)); const snow = s.fMat[c] === M.snow, W = snow ? walls(c) : 0; if (snow) high.set(c, W);
    for (let j = v; j < v + n; j++) { const o = j * VSTRIDE + 28; u8[o] = bits & 255; u8[o + 1] = bits >> 8; u8[o + 2] = snow ? W : Math.min(255, Math.round((r.y[k * 17] - low) / 4)); u8[o + 3] = 0; f32[(o - 12) / 4] = side; f32[(o - 12) / 4 + 1] = edge | which; }
  }
  // so what is next to a cell is a part of what it looks like
  for (let c = 0; c < s.open.length; c++) { if (!s.open[c]) continue; const mid = t ? (t.z + ((((((c / s.w) | 0) - t.z) % t.h) + t.h) % t.h)) * s.w + t.x + ((((c % s.w) - t.x) % t.w) + t.w) % t.w : c, q = known.get(mid), W = high.get(mid); if (q !== undefined) for (let k = 0; k < 4; k++) s.desc[k][c] = hashInts(s.desc[k][c], 7001, turned(q, k)) || 1; if (W !== undefined) for (let k = 0; k < 4; k++) { let o = 0; for (let d = 0; d < 4; d++) { const e = (d - k + 4) & 3; o |= (((W >> e) & 1) << d) | (((W >> (4 + e)) & 1) << (4 + d)); } s.desc[k][c] = hashInts(s.desc[k][c], 7003, o) || 1; } }
}
/** the same after k quarter turns: what is around it one side after the other, always the same way round */
function turned(q: number, k: number): number {
  const back = (v: number): number => ((v & 1) << 3) | ((v & 2) << 1) | ((v & 4) >> 1) | ((v & 8) >> 3), side = [q & 15, (q >> 12) & 15, back((q >> 4) & 15), back((q >> 8) & 15)], edge = [(q >> 16) & 1, (q >> 17) & 1, (q >> 19) & 1, (q >> 18) & 1];
  let o = 0; for (let d = 0; d < 4; d++) o |= (side[(d - k + 4) & 3] << (4 * d)) | (edge[(d - k + 4) & 3] << (16 + d)); return o;
}
