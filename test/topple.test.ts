// Rooms that have been tipped over (gen/topple.ts, gen/tip.ts). Whatever has a loose foot lies somewhere else afterwards. Nothing of it sticks in a wall, in the ceiling or in the floor, or lies in a way out,
// and it comes out the same wherever that room is. What lies there has an inside: nobody has ever looked at a table from below, so there may be nothing (HOLLOW in gen/tip.ts). The cartons they are sold in
// (gen/wares.ts) are as large as the rooms are. And one that has fallen can still be laid out, with all its ways out, and there are views of it that do not give it away.
//   ID=board: that one only
import { MB } from '../src/build/mb.ts';
import { finishSheet } from '../src/build/build.ts';
import { DX, DZ } from '../src/core/iso.ts';
import { RNG } from '../src/core/rng.ts';
import { ATTRACTORS } from '../src/gen/attractors.ts';
import { Gen, type Room } from '../src/gen/gen.ts';
import { finishAnchors, makeSheet } from '../src/gen/make.ts';
import '../src/gen/props.ts';
import { buildProp } from '../src/gen/registry.ts';
import { stands, topple } from '../src/gen/topple.ts';
import { WARES } from '../src/gen/wares.ts';
import { X_SHADE, isInk } from '../src/world/mats.ts';
import { CELL, E_OPEN, HALF, type PropInst, sideKind } from '../src/world/sheet.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true; const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number); let bad = 0;
/** so many of them may find no place to lie, and stay as they are */
const LEFT = 2, DEEP = 0.03;
const seen = new Map<string, PropInst>();

function room(id: string, side: number, rev: number, x: number, z: number): { g: Gen; R: Room; was: string[] } {
  const D = ATTRACTORS[id], g = new Gen(D.w + 16, D.h + 16, 1), R = g.room('attractor', D.biome, { quiet: true }); D.build(g, R, x, z, rev, new RNG(5)); for (const f of g.after) f(); const was = g.s.props.map((p) => `${p.x} ${p.z} ${p.yaw} ${JSON.stringify(p.p)}`); topple(g, R, 0, x, z, D.w, D.h, side, new RNG(9)); return { g, R, was };
}
function look(id: string, side: number, rev: number): string[] {
  const say: string[] = [], { g, R } = room(id, side, rev, 6, 6), s = g.s, inR = new Set(R.cells), before = room(id, side, rev, 6, 6).was, keep = new Set(g.ports.filter((p) => p.room === R.id).flatMap((p) => [0, 1].map((k) => g.c(p.x - DX[p.d] * k, p.z - DZ[p.d] * k))).filter((c) => inR.has(c)));
  const now = new Set(before), loose = s.props.filter((p) => !stands(p, p.y - R.floor / 100)), still = loose.filter((p) => now.has(`${p.x} ${p.z} ${p.yaw} ${JSON.stringify(p.p)}`)); if (still.length > LEFT) say.push(`${still.length} of ${loose.length} have not moved: ${[...new Set(still.map((p) => p.type))]}`);
  for (const p of loose) {
    if (still.includes(p)) continue; if (p.p.qo) { const k = `${p.type} ${Math.round(+p.p.qo / 30)} ${Math.round(+(p.p.qa ?? 0) / 60)}`; if (!seen.has(k)) seen.set(k, p); }
    const b = new MB(); buildProp(b, p.type, p.p, p.seed); const a = (p.yaw * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a); let wall = 0, up = 0, down = 0, way = 0;
    for (const i of new Set(b.idx)) {
      if (b.m[i * 4] === X_SHADE) continue; const X = p.x + b.p[i * 3] * c - b.p[i * 3 + 2] * n, Z = p.z + b.p[i * 3] * n + b.p[i * 3 + 2] * c, Y = p.y + b.p[i * 3 + 1], x = Math.floor(X / CELL), z = Math.floor(Z / CELL), q = g.c(x, z), e = [Z - z * CELL, (x + 1) * CELL - X, (z + 1) * CELL - Z, X - x * CELL];
      if (!inR.has(q)) { wall = Math.max(wall, HALF + Math.min(...e)); continue; } e.forEach((v, d) => { if (v < HALF && sideKind(s, x, z, d) !== E_OPEN) wall = Math.max(wall, HALF - v); }); up = Math.max(up, Y - s.ceilH[q] / 100); down = Math.max(down, s.floorH[q] / 100 - Y); if (keep.has(q) && Y < 1.9) way = Math.max(way, Math.min(...e));
    }
    if (wall > DEEP) say.push(`${p.type} ${(wall * 100).toFixed(0)} cm into a wall`); if (up > 0.005) say.push(`${p.type} ${(up * 100).toFixed(0)} cm into the ceiling`); if (down > 0.012) say.push(`${p.type} ${(down * 100).toFixed(1)} cm into the floor`); if (way > 0.09) say.push(`${p.type} in a way out`);
  }
  const rel = (q: { g: Gen }, x: number, z: number): string => q.g.s.props.map((p) => `${p.type} ${(p.x - x * CELL).toFixed(2)} ${(p.z - z * CELL).toFixed(2)} ${p.y.toFixed(2)} ${p.yaw} ${JSON.stringify(p.p)}`).join('\n'), A = rel({ g }, 6, 6).split('\n'), B = rel(room(id, side, rev, 9, 7), 9, 7).split('\n'), k = A.findIndex((t, i) => t !== B[i]); if (k >= 0) say.push(`it matters where the room is: ${A[k]} / ${B[k]}`); return say;
}
/** how much of what one sees of it from anywhere above the floor is the wrong side of something, with nothing behind it but air (0..1) */
function open(p: PropInst): number {
  const b = new MB(); buildProp(b, p.type, p.p, p.seed); const P = b.p, T: number[][] = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < b.idx.length; i += 3) { const a = b.idx[i] * 3, c = b.idx[i + 1] * 3, e = b.idx[i + 2] * 3; if (isInk(b.m[b.idx[i] * 4])) continue; T.push([P[a], P[a + 1], P[a + 2], P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2], P[e] - P[a], P[e + 1] - P[a + 1], P[e + 2] - P[a + 2]]); for (const q of [a, c, e]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[q + k]); hi[k] = Math.max(hi[k], P[q + k]); } }
  const r = new RNG(3), size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); let hit = 0, through = 0;
  for (let n = 0; n < 130; n++) {
    const w = r.range(0, Math.PI * 2), u = r.range(0.12, 1.2), E = [(lo[0] + hi[0]) / 2 + Math.cos(w) * Math.cos(u) * size * 2, (lo[1] + hi[1]) / 2 + Math.sin(u) * size * 2, (lo[2] + hi[2]) / 2 + Math.sin(w) * Math.cos(u) * size * 2], D = [0, 1, 2].map((k) => r.range(lo[k], hi[k]) - E[k]); let first = 1e9, right = 1e9;
    for (const t of T) { const px = D[1] * t[8] - D[2] * t[7], py = D[2] * t[6] - D[0] * t[8], pz = D[0] * t[7] - D[1] * t[6], det = t[3] * px + t[4] * py + t[5] * pz; if (Math.abs(det) < 1e-12) continue; const sx = E[0] - t[0], sy = E[1] - t[1], sz = E[2] - t[2], a = (sx * px + sy * py + sz * pz) / det; if (a < 0 || a > 1) continue; const qx = sy * t[5] - sz * t[4], qy = sz * t[3] - sx * t[5], qz = sx * t[4] - sy * t[3], c = (D[0] * qx + D[1] * qy + D[2] * qz) / det; if (c < 0 || a + c > 1) continue; const e = (t[6] * qx + t[7] * qy + t[8] * qz) / det; if (e < 1e-6) continue; first = Math.min(first, e); if (det > 0) right = Math.min(right, e); }
    if (first < 1e8) { hit++; if (right > first + 0.002) through++; }
  }
  return hit < 12 ? 0 : through / hit;
}

const ids = [...Object.keys(WARES), 'vend'].filter((q) => !process.env.ID || q === process.env.ID);
for (const [i, id] of ids.entries()) {
  if (i % parts !== part) continue; const D = ATTRACTORS[id], say: string[] = [], W = WARES[id], t0 = Date.now();
  if (W) { const g = new Gen(D.w + 12, D.h + 12, 1), R = g.room('attractor', D.biome, { quiet: true }); D.build(g, R, 6, 6, 0, new RNG(5)); if (W.size.join() !== [D.w, D.h, R.ceil].join()) say.push(`the carton is for ${W.size}, and the room is ${[D.w, D.h, R.ceil]}`); }
  for (let side = 0; side < 4; side++) for (const rev of side === (W?.fell ?? 2) ? [0, 1, 2].filter((v) => v < D.revs) : [0]) for (const t of look(id, side, rev)) say.push(`side ${side} rev ${rev}: ${t}`);
  const s = makeSheet({ seed: 700 + i, biome: D.biome, exits: 3, weird: 0.5, attractor: { id, rev: 0, fell: W?.fell ?? 2 } }); finishSheet(s, 0); finishAnchors(s); const out = s.hinges.filter((h) => h.innerOpen).length, lie = s.props.filter((p) => p.p.qo && s.room[Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL)] === s.tags.attractorRoom).length;
  if (out !== 3) say.push(`${out} ways out`); if (!lie) say.push('nothing lies there'); if (!s.anchors.length) say.push('no view of it that does not give it away');
  bad += say.length; console.log(`${id.padEnd(9)} ${say.length ? 'FAIL ' + say.join('; ') : 'ok'}   ${lie} of them lie there, ${s.anchors.length} views, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
let n = 0; for (const [k, p] of seen) { const v = open(p); n++; if (v > 0.02) { bad++; console.log(`FAIL one can look through ${k}: ${(v * 100).toFixed(0)} % of it`); } } console.log(`${n} looked at from all sides`);
console.log(bad ? 'FAIL' : 'topple: ok'); if (bad) process.exitCode = 1;
