/** Turn a finished sheet description into a Built: mesh, light, colliders. */
import { toHalf } from '../core/math.ts';
import { flood } from '../world/flood.ts';
import { overturn, through } from '../world/overturn.ts';
import { CELL, computeDescriptors, Sheet } from '../world/sheet.ts';
import { BIOMES } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import { M, MATS, shines } from '../world/mats.ts';
import { bake } from './bake.ts';
import { Built } from './built.ts';
import { drops, wetted } from './drops.ts';
import { hung } from './hung.ts';
import { track } from './track.ts';
import { even } from './twisted.ts';
import { fields } from '../world/cloud.ts';
import { LOOSE, SENSE, type Col } from './mb.ts';
import { ATLAS_W, K_FLOOR, MeshResult, VSTRIDE, buildMesh } from './mesher.ts';

/** what one can bump into, by cell */
function shapes(m: MeshResult, want: (c: number) => boolean, n: number): [Col[], Int32Array, Int32Array] {
  const at = new Map<number, number>(), col: Col[] = [], start = new Int32Array(n + 1), list: number[] = [];
  for (let c = 0; c < n; c++) { start[c] = list.length; if (want(c)) for (const i of m.colCell[c]) { let k = at.get(i); if (k === undefined) { k = col.push(m.col[i]) - 1; at.set(i, k); } list.push(k); } } start[n] = list.length; return [col, start, new Int32Array(list)];
}

/** the light on the floor, cell by cell, for whoever walks about there without being part of the place */
function onFloor(s: Sheet, m: MeshResult, d: Float32Array, rough: Float32Array, avg: number[]): Float32Array {
  const n = s.w * s.h, o = new Float32Array(n * 4), F = m.faceIdx, l = avg[0] * 0.3 + avg[1] * 0.6 + avg[2] * 0.1 || 1; for (let c = 0; c < n; c++) for (let k = 0; k < 3; k++) o[c * 4 + k] = (avg[k] / l) * rough[c];
  for (let i = 0; i < F.length; i += 6) { if (F[i + 1] !== K_FLOOR * 4) continue; const [c, , px, py, nu, nv] = F.subarray(i, i + 6), q = [0, 0, 0, 0]; for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) for (let k = 0; k < 4; k++) q[k] += Math.max(0, d[((py + v) * ATLAS_W + px + u) * 4 + k]); for (let k = 0; k < 4; k++) o[c * 4 + k] = q[k] / (nu * nv); }
  return o;
}

/** how light it is in a room, on the average */
function mean(s: Sheet, light: Float32Array, id: number): number { let v = 0, n = 0; for (let c = 0; c < s.w * s.h; c++) if (s.open[c] && s.room[c] === id) { v += light[c]; n++; } return n ? v / n : 0; }

export function finishSheet(s: Sheet, genMs = 0): Built {
  const t0 = Date.now();
  const m = buildMesh(s);
  computeDescriptors(s);
  const t1 = Date.now();
  const n = s.w * s.h; let [col, colStart, colList] = shapes(m, () => true, n); const above = s.upside && hung(s, m);
  const up = above && overturn({ sheet: s, col, colStart, colList }, above); if (up && !s.tags.drift && !through(up)) throw new Error('no way across the ceiling'); const old = up ? track(up) : undefined;
  if ((globalThis as unknown as { NOBAKE?: boolean }).NOBAKE) return { sheet: s, col, colStart, colList, hung: above, track: old } as Built; // tools that only care about geometry
  /* there is no way out of the place with the rooms in the machine: there it counts who gets to the black cloth behind one of the doors */ const out = s.tags.stock ? [...s.open.keys()].filter((c) => s.open[c] && s.fMat[c] === M.blackout) : s.hinges.flatMap((h) => h.cells);
  const way = flood({ sheet: s, col, colStart, colList }, out.map((c): [number, number] => [((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL]), true);
  if (s.tile) { const t = s.tile; [col, colStart, colList] = shapes(m, (c) => { const x = c % s.w, z = (c / s.w) | 0; return x > t.x - 4 && z > t.z - 4 && x < t.x + t.w + 3 && z < t.z + t.h + 3; }, n); } // nobody gets any further than that
  const b = bake(s, m), rain = drops(s, m); if (rain) wetted(s, m, rain);
  const far = s.tags.run === 1; if (s.tile || far) { // what is too far away to be seen has the colour of a wall in this light
    const R = s.rooms.find((r) => (far ? r.id === s.tags.loopRoom : r.hall)), mood = moodOf(R), w = MATS[R?.wm ?? 1].avg, f = mood?.fog ?? BIOMES[R?.biome ?? 0].fog, lum = (v: ArrayLike<number>): number => v[0] * 0.25 + v[1] * 0.65 + v[2] * 0.1, own = far ? mean(s, b.cellLight, R!.id) / lum(b.avg) : 1, h = [0, 1, 2].map((k) => (b.avg[k] * own + (R?.hall?.sense ? 0.05 : 0)) * w[k] * 0.75), l = lum(h), o = h.map((v, k) => Math.sqrt((v / l) * (f[k] / lum(f)))), n = l / lum(o);
    const end = mood?.end ?? 1; s.tags.haze0 = o[0] * n * end; s.tags.haze1 = o[1] * n * end; s.tags.haze2 = o[2] * n * end;
  }
  if (s.rotor) { // its wings are everywhere in it, sooner or later: they are lit as they would be on the average
    const w = m.propMeshes.filter((q) => s.props[q.prop].type === 'rotorwing'), at = (q: number, j: number): number => (m.vertRow * ATLAS_W + w[q].lmStart + j) * 4;
    if (w.length) for (let j = 0; j < w[0].vCount; j++) for (let k = 0; k < 4; k++) { let v = 0; for (let q = 0; q < w.length; q++) v += b.data[at(q, j) + k] / w.length; for (let q = 0; q < w.length; q++) b.data[at(q, j) + k] = v; }
  }
  if (s.upside) { const e = even(s, m, b.data); if (e.lone.length || e.off > 0.01) console.warn('not the same upside down:', e.lone.length, e.lone.slice(0, 5).join(', '), e.off.toFixed(4)); }
  lower(s, m, b.data); if (s.tags.film === SENSE) shine(m);
  const lm = new Uint16Array(b.data.length), nimbus = s.props.find((p) => p.type === 'cloud');
  for (let i = 0; i < lm.length; i++) { const v = b.data[i]; lm[i] = v === 0 ? 0 : toHalf(v); }
  return {
    sheet: s, vb: m.vb, ib: m.ib, chunks: m.chunks, chunksW: m.chunksW, chunksH: m.chunksH, propMeshes: m.propMeshes, water: m.water,
    faceIdx: m.faceIdx, faceStart: m.faceStart, atlasH: m.atlasH, vertRow: m.vertRow, lm, avg: b.avg, cellLight: b.cellLight, floorLight: onFloor(s, m, b.data, b.cellLight, b.avg),
    col, colStart, colList, way, rain, falls: m.falls.length ? new Float32Array(m.falls) : undefined, cloud: nimbus && fields(Number(nimbus.p.v ?? 0)), belt: b.belt, hung: above, track: old, ms: { gen: genMs, mesh: t1 - t0, bake: b.ms },
  };
}
/** what does not go out when the lamps do: things that have a light of their own. What is as small as the one on a smoke detector does not count, and nor do the tubes of such lamps */
function shine(m: MeshResult): void {
  const u8 = new Uint8Array(m.vb), first = m.vb.byteLength / VSTRIDE - m.propMeshes.reduce((a, p) => a + p.vCount, 0), v = m.pv;
  for (const q of m.propMeshes) {
    let area = 0; for (const [a, n] of [[q.iStart, q.iCount], [q.rStart, q.rCount], [q.wStart, q.wCount], [q.pStart, q.pCount], [q.qStart, q.qCount]]) for (let i = a; i < a + n; i += 3) {
      const o = m.ib[i] * VSTRIDE; if (!shines(u8[o + 32]) || u8[o + 31] < 3 || u8[o + 33] === SENSE) continue; const [A, B, C] = [0, 1, 2].map((k) => (m.ib[i + k] - first) * 3), x = v[B] - v[A], y = v[B + 1] - v[A + 1], z = v[B + 2] - v[A + 2], p = v[C] - v[A], r = v[C + 1] - v[A + 1], t = v[C + 2] - v[A + 2]; area += Math.hypot(y * t - z * r, z * p - x * t, x * r - y * p) / 2;
    } if (area > 0.0015) q.shines = true;
  }
}
/** Somebody may sit down on a seat that is up (game/seats.ts), and then what is turned to the backrest now is turned to the ceiling. It gets as much light there as whatever else is on top in this row */
function lower(s: Sheet, m: MeshResult, data: Float32Array): void {
  const u8 = new Uint8Array(m.vb), first = m.vb.byteLength / VSTRIDE - m.propMeshes.reduce((a, p) => a + p.vCount, 0);
  for (const q of m.propMeshes) {
    const p = s.props[q.prop]; if (p.type !== 'cineseats') continue; const a = (p.yaw * Math.PI) / 180, bx = -Math.sin(a), bz = Math.cos(a), top = [0, 0, 0, 0], at = (j: number): number => (m.vertRow * ATLAS_W + q.lmStart + j) * 4; let n = 0;
    for (let j = 0; j < q.vCount; j++) { const v = (q.vStart + j) * 3; if (m.pn[v + 1] > 0.9 && m.pv[v + 1] > p.y + 0.63) { n++; for (let k = 0; k < 4; k++) top[k] += data[at(j) + k]; } }
    if (n) for (let j = 0; j < q.vCount; j++) { const v = (q.vStart + j) * 3; if (u8[(first + q.vStart + j) * VSTRIDE + 35] === LOOSE && m.pn[v] * bx + m.pn[v + 2] * bz > 0.6) for (let k = 0; k < 4; k++) data[at(j) + k] = (top[k] / n) * 0.8; }
  }
}
/** buffers to hand over rather than copy when posting a Built between threads */
export const transferables = (b: Built): Transferable[] => [b.vb, b.ib.buffer as ArrayBuffer, b.lm.buffer as ArrayBuffer, b.faceIdx.buffer as ArrayBuffer, b.faceStart.buffer as ArrayBuffer, b.cellLight.buffer as ArrayBuffer, b.floorLight.buffer as ArrayBuffer, b.way.buffer as ArrayBuffer, ...(b.rain ? [b.rain.at.buffer as ArrayBuffer, b.rain.y.buffer as ArrayBuffer] : []), ...(b.cloud ? [b.cloud.buffer as ArrayBuffer] : []), ...(b.falls ? [b.falls.buffer as ArrayBuffer] : []), ...(b.belt ? [b.belt.buffer as ArrayBuffer] : [])];
