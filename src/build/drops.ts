/**
 * RAIN, INDOORS. Wherever the ceiling is M.rainCeil there is a hole in it every 30 cm, sixteen to a cell, and water comes out of every one of them. A drop falls straight down until there is something in its way: the floor,
 * the roof of a bus stop, somebody's umbrella. Where that is does not change, so it is found out once, while the place is being built. The rest is a matter of time (game/rain.ts, render/rain.ts).
 */
import { M } from '../world/mats.ts';
import { CELL, Sheet, WATER, floorAt } from '../world/sheet.ts';
import { type MeshResult, VSTRIDE } from './mesher.ts';

/** how far it is from one hole to the next (m) */
export const GAP = CELL / 4;
export interface Rain {
  /** per cell: the how manieth it is of those where it rains, or -1. Where there is no end to a place, only the block in the middle */ at: Int32Array;
  /** 17 numbers for each of them (cm): how high the ceiling is there, and then what the drops from each of its holes land on, row by row */ y: Int16Array; /** the lowest of those (cm) */ low: number;
}

export function drops(s: Sheet, m: MeshResult): Rain | undefined {
  const t = s.tile, at = new Int32Array(s.w * s.h).fill(-1), l: number[] = []; for (let c = 0; c < at.length; c++) { const x = c % s.w, z = (c / s.w) | 0; if (s.open[c] && s.cMat[c] === M.rainCeil && (!t || (x >= t.x && z >= t.z && x < t.x + t.w && z < t.z + t.h))) at[c] = l.push(c) - 1; }
  if (!l.length) return undefined; const y = new Int16Array(l.length * 17);
  l.forEach((c, i) => { y[i * 17] = s.ceilH[c]; for (let k = 0; k < 16; k++) y[i * 17 + 1 + k] = Math.max(Math.round(floorAt(s, c, ((c % s.w) * 4 + (k & 3) + 0.5) * GAP, (((c / s.w) | 0) * 4 + (k >> 2) + 0.5) * GAP)), s.wet[c] ? WATER : -9999); });
  // whatever stands or hangs in the way, seen from above
  const wrap = (x: number, z: number): number => { if (t) { x = t.x + ((((x - t.x) % t.w) + t.w) % t.w); z = t.z + ((((z - t.z) % t.h) + t.h) % t.h); } return x < 0 || z < 0 || x >= s.w || z >= s.h ? -1 : at[z * s.w + x]; }, first = m.vb.byteLength / VSTRIDE - m.propMeshes.reduce((a, p) => a + p.vCount, 0), pv = m.pv;
  for (const q of m.propMeshes) {
    if (s.props[q.prop].p.go /* somebody walks about with it, see game/rain.ts */ || !q.cells.some((c) => wrap(c % s.w, (c / s.w) | 0) >= 0)) continue;
    for (const [from, n] of [[q.iStart, q.iCount], [q.rStart, q.rCount], [q.wStart, q.wCount]]) for (let i = from; i < from + n; i += 3) {
      const a = (m.ib[i] - first) * 3, b = (m.ib[i + 1] - first) * 3, c = (m.ib[i + 2] - first) * 3, ax = pv[a], az = pv[a + 2], bx = pv[b], bz = pv[b + 2], cx = pv[c], cz = pv[c + 2], D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(D) < 1e-7) continue;
      const x1 = Math.floor(Math.max(ax, bx, cx) / GAP - 0.5), z1 = Math.floor(Math.max(az, bz, cz) / GAP - 0.5);
      for (let Z = Math.ceil(Math.min(az, bz, cz) / GAP - 0.5); Z <= z1; Z++) for (let X = Math.ceil(Math.min(ax, bx, cx) / GAP - 0.5); X <= x1; X++) {
        const x = (X + 0.5) * GAP - ax, z = (Z + 0.5) * GAP - az, u = (x * (cz - az) - (cx - ax) * z) / D, v = ((bx - ax) * z - x * (bz - az)) / D; if (u < 0 || v < 0 || u + v > 1) continue;
        const k = wrap(Math.floor(X / 4), Math.floor(Z / 4)); if (k < 0) continue; const o = k * 17 + 1 + (((Z % 4) + 4) % 4) * 4 + (((X % 4) + 4) % 4), h = Math.round((pv[a + 1] + u * (pv[b + 1] - pv[a + 1]) + v * (pv[c + 1] - pv[a + 1])) * 100); if (h > y[o] && h <= y[k * 17]) y[o] = h;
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
  const u8 = new Uint8Array(m.vb), f32 = new Float32Array(m.vb), t = s.tile, wet = new Map<number, number>();
  const hit = (c: number): number => { let b = wet.get(c); if (b === undefined) { b = 0; const k = r.at[c]; if (k < 0) b = -1; else for (let j = 0; j < 16; j++) if (r.y[k * 17 + 1 + j] <= Math.round(floorAt(s, c, ((c % s.w) * 4 + (j & 3) + 0.5) * GAP, (((c / s.w) | 0) * 4 + (j >> 2) + 0.5) * GAP)) + 1) b |= 1 << j; wet.set(c, b); } return b; };
  /** is it wet there, counted in places from the corner of the cell? Where it does not rain at all, or behind a wall, it is as on this side */
  const by = (c: number, i: number, j: number): number => { const I = Math.min(3, Math.max(0, i)), J = Math.min(3, Math.max(0, j)); let X = (c % s.w) + Math.sign(i - I), Z = ((c / s.w) | 0) + Math.sign(j - J); if (t) { X = t.x + (((X - t.x) % t.w) + t.w) % t.w; Z = t.z + (((Z - t.z) % t.h) + t.h) % t.h; } const o = Z * s.w + X, b = X < 0 || Z < 0 || X >= s.w || Z >= s.h || !s.open[o] ? -1 : hit(o); return b < 0 ? (hit(c) >> (J * 4 + I)) & 1 : (b >> (((j + 4) & 3) * 4 + ((i + 4) & 3))) & 1; };
  for (let i = 0; i < m.floors.length; i += 3) {
    const [v, n, c] = [m.floors[i], m.floors[i + 1], m.floors[i + 2]], k = r.at[c]; if (k < 0) continue; const bits = hit(c), low = s.floorH[c]; let side = 0; for (let j = 0; j < 4; j++) side |= (by(c, j, -1) << j) | (by(c, j, 4) << (4 + j)) | (by(c, -1, j) << (8 + j)) | (by(c, 4, j) << (12 + j)); const edge = by(c, -1, -1) | (by(c, 4, -1) << 1) | (by(c, -1, 4) << 2) | (by(c, 4, 4) << 3);
    for (let j = v; j < v + n; j++) { const o = j * VSTRIDE + 28; u8[o] = bits & 255; u8[o + 1] = bits >> 8; u8[o + 2] = Math.min(255, Math.round((r.y[k * 17] - low) / 4)); u8[o + 3] = 0; f32[(o - 12) / 4] = side; f32[(o - 12) / 4 + 1] = edge; }
  }
}
