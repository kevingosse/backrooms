/**
 * A corridor that is the same upside down (world/upside.ts) has to be lit like that as well. It nearly is: its lamps hang half way up, and there are two of each. But more of what comes in through its ends falls on the
 * floor, and no two points get their light from the same directions. So wherever it can be seen from where somebody is turned over, each point and the one it would come to lie on share what they have got.
 */
import { V3, clamp } from '../core/math.ts';
import { CELL, Sheet } from '../world/sheet.ts';
import { DEEP, LONG, type Twist, along, cellOf, inTwist, turned, within } from '../world/upside.ts';
import { ATLAS_W, type Face, type MeshResult } from './mesher.ts';

/** how much of that counts here: all of it, and nothing at the very ends, which are open */
const share = (t: Twist, x: number, z: number): number => { const [, b] = along(t, x, z); return clamp(Math.min(b, DEEP - b), 0, 1); };
/** where the light of a face is measured: point i, j of it */
function spot(f: Face, i: number, j: number): V3 {
  const U = Math.hypot(...f.u), V = Math.hypot(...f.v), a = (f.iu0 + ((U - f.iu0 - f.iu1) * i) / (f.nu - 1)) / U, b = (f.iv0 + ((V - f.iv0 - f.iv1) * j) / (f.nv - 1)) / V; return [f.o[0] + f.u[0] * a + f.v[0] * b, f.o[1] + f.u[1] * a + f.v[1] * b, f.o[2] + f.u[2] * a + f.v[2] * b];
}
/** and which point that is. off: how far from it (in points) */
function point(f: Face, [x, y, z]: V3): { i: number; j: number; off: number } {
  const U = Math.hypot(...f.u), V = Math.hypot(...f.v), d: V3 = [x - f.o[0], y - f.o[1], z - f.o[2]], a = (d[0] * f.u[0] + d[1] * f.u[1] + d[2] * f.u[2]) / U, b = (d[0] * f.v[0] + d[1] * f.v[1] + d[2] * f.v[2]) / V, p = ((a - f.iu0) / (U - f.iu0 - f.iu1)) * (f.nu - 1), q = ((b - f.iv0) / (V - f.iv0 - f.iv1)) * (f.nv - 1), i = Math.round(p), j = Math.round(q); return { i, j, off: Math.max(Math.abs(p - i), Math.abs(q - j)) };
}
const middleOf = (f: Face): V3 => [f.o[0] + (f.u[0] + f.v[0]) / 2, f.o[1] + (f.u[1] + f.v[1]) / 2, f.o[2] + (f.u[2] + f.v[2]) / 2];

/** d: the light of all points, as it comes from the baker. Returns what has gone wrong with it, for the tests: faces and things that have nothing on the other side, and how far off the worst point was */
export function even(s: Sheet, m: MeshResult, d: Float32Array): { lone: string[]; off: number } {
  const lone: string[] = []; let off = 0; if (!s.upside) return { lone, off };
  const mix = (a: number, b: number, w: number): void => { for (let k = 0; k < 4; k++) { const p = d[a * 4 + k], q = d[b * 4 + k], h = ((q - p) * w) / 2; d[a * 4 + k] = p + h; d[b * 4 + k] = q - h; } };
  for (const t of s.upside.ways) {
    const by = new Map<number, Face[]>(); for (const f of m.faces) if (s.room[f.cell] === t.room) { const l = by.get(f.cell); if (l) l.push(f); else by.set(f.cell, [f]); } const done = new Set<Face>();
    for (let a = 0; a < LONG; a++) for (let b = 0; b < DEEP; b++) if (within(a, b)) { const [x, z] = cellOf(t, a, b), [X, Z] = cellOf(t, a, DEEP - 1 - b), other = by.get(Z * s.w + X) ?? []; for (const f of by.get(z * s.w + x) ?? []) {
      if (done.has(f)) continue; const c = turned(t, ...middleOf(f)), g = other.find((q) => { const o = middleOf(q); return Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) < 0.002 && Math.abs(q.n[1] + f.n[1]) < 0.01 && q.nu * q.nv === f.nu * f.nv; }); if (!g) { if (b > 0 && b < DEEP - 1) lone.push(`face ${f.key >> 2} at ${a},${b}`); continue; }
      done.add(f).add(g); for (let j = 0; j < f.nv; j++) for (let i = 0; i < f.nu; i++) { const p = spot(f, i, j), q = point(g, turned(t, ...p)); off = Math.max(off, q.off); if (q.i < 0 || q.j < 0 || q.i >= g.nu || q.j >= g.nv) { lone.push(`point of ${f.key >> 2} at ${a},${b}`); continue; } mix((f.py + j) * ATLAS_W + f.px + i, (g.py + q.j) * ATLAS_W + g.px + q.i, share(t, p[0], p[2])); }
    } }
  }
  // and the things in it
  const one = new Map<number, number>(); m.propMeshes.forEach((q, i) => { const p = s.props[q.prop]; if (p.pair === undefined) return; const o = one.get(p.pair); if (o === undefined) { one.set(p.pair, i); return; } one.delete(p.pair); const r = m.propMeshes[o]; if (r.vCount !== q.vCount) { lone.push('half of a ' + p.type); return; }
    const t = s.upside!.ways.find((t) => { const [a, b] = inTwist(t, Math.floor(p.x / CELL), Math.floor(p.z / CELL)); return a > -1 && b > -1 && a < LONG && b < DEEP; }); if (!t) { lone.push(p.type + ' outside'); return; }
    for (let k = 0; k < q.vCount; k++) { const e = (q.vStart + k) * 3, h = (r.vStart + k) * 3, c = turned(t, m.pv[e], m.pv[e + 1], m.pv[e + 2]); off = Math.max(off, Math.hypot(c[0] - m.pv[h], c[1] - m.pv[h + 1], c[2] - m.pv[h + 2]) * 10); mix(m.vertRow * ATLAS_W + q.lmStart + k, m.vertRow * ATLAS_W + r.lmStart + k, share(t, m.pv[e], m.pv[e + 2])); } });
  for (const [, i] of one) lone.push('only one ' + s.props[m.propMeshes[i].prop].type); return { lone, off };
}
