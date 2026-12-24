/**
 * "This part of the room looks the same as that part of that other room, seen from here."
 *
 * A view is a set of visible cells. It is reproduced by another place if some lattice isometry maps every
 * visible cell onto a cell with the same descriptor, all of them as much higher or lower as the isometry says, and walls end where they ended. Known relations (hinges, kin rooms) are tested
 * directly; `findAll` searches a whole sheet through an inverted index of descriptors.
 */
import { Iso, isoCX, isoCZ, isoFromCells, isoPX, isoPZ } from '../core/iso.ts';
import { CLEARLY, Sheet, twin } from './sheet.ts';
import { VisibleSet } from './visible.ts';

/** returns true when every visible cell of A has an identical twin in B under T */
export function matches(v: VisibleSet, A: Sheet, B: Sheet, T: Iso): boolean {
  const da = A.desc[T.k], db = B.desc[0], W = A.w, BW = B.w, BH = B.h, L = v.list, up = T.ty ?? 0, fa = A.floorH, fb = B.floorH;
  if (A.far !== B.far && v.far > Math.min(A.far, B.far) * CLEARLY) return false; // the haze that ends the view begins sooner in one of them
  for (let i = 0; i < v.n; i++) {
    const c = L[i], x = c % W, z = (c / W) | 0, bx = isoCX(T, x, z), bz = isoCZ(T, x, z);
    if (bx < 0 || bz < 0 || bx >= BW || bz >= BH || da[c] !== db[bz * BW + bx] || fa[c] + up !== fb[bz * BW + bx]) return false;
  }
  for (let i = 0; i < v.m; i++) { const q = v.nodes[i], x = q % (W + 1), z = (q / (W + 1)) | 0, p = A.post[q]; if ((p > 1 ? p + up : p) !== B.post[isoPZ(T, x, z) * (BW + 1) + isoPX(T, x, z)]) return false; } // more than 1: a height, see postAt
  return true;
}
/** how many visible cells agree, for diagnostics */
export function matchCount(v: VisibleSet, A: Sheet, B: Sheet, T: Iso): number {
  let k = 0; for (let i = 0; i < v.n; i++) if (twin(A, B, T, v.list[i]) >= 0) k++; return k;
}

const indexCache = new WeakMap<Sheet, Map<number, number[]>>();
export function indexOf(s: Sheet): Map<number, number[]> {
  let m = indexCache.get(s);
  if (!m) {
    m = new Map();
    const d = s.desc[0];
    for (let c = 0; c < d.length; c++) if (d[c]) { const a = m.get(d[c]); if (a) a.push(c); else m.set(d[c], [c]); }
    indexCache.set(s, m);
  }
  return m;
}

/** every place in B that is indistinguishable from what the camera sees in A. Stops at `limit`. */
export function findAll(v: VisibleSet, A: Sheet, B: Sheet, limit = 200, skip?: (T: Iso) => boolean): Iso[] {
  const out: Iso[] = [], ix = indexOf(B);
  for (let k = 0; k < 4; k++) {
    const da = A.desc[k];
    // anchor on the rarest visible cell
    let best = -1, bn = 1e9, dead = false;
    for (let i = 0; i < v.n; i++) {
      const a = ix.get(da[v.list[i]]);
      if (!a) { dead = true; break; }
      if (a.length < bn) { bn = a.length; best = v.list[i]; }
    }
    if (dead || best < 0) continue;
    const ax = best % A.w, az = (best / A.w) | 0;
    for (const c of ix.get(da[best])!) {
      const T = isoFromCells(k, ax, az, c % B.w, (c / B.w) | 0); T.ty = B.floorH[c] - A.floorH[best];
      if (skip && skip(T)) continue;
      if (matches(v, A, B, T)) { out.push(T); if (out.length >= limit) return out; }
    }
  }
  return out;
}
