// The stairwell: halfway up every flight of it one floor is like the next, whatever place it is in, and somebody who walks up and up never finds out.
import { makeSheet, SheetSpec } from '../src/gen/make.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { between, halfway, nextFloor, wellStyle } from '../src/gen/well.ts';
import { finishSheet } from '../src/build/build.ts';
import { Built } from '../src/build/built.ts';
import { matches } from '../src/world/match.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, EYE, Sheet, floorAt, isOpen, ledge, onFoot, getEdge } from '../src/world/sheet.ts';
import { Player } from '../src/game/player.ts';
import { DX, DZ, isoPX, isoPZ } from '../src/core/iso.ts';
import { RNG } from '../src/core/rng.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), bad: string[] = [], N = +(process.env.N ?? 40);
const built = new Map<Sheet, Built>(), make = (spec: SheetSpec): Sheet => { const s = makeSheet(spec); built.set(s, finishSheet(s, 0)); return s; }, at = (s: Sheet, x: number, z: number): number => Math.floor(z / CELL) * s.w + Math.floor(x / CELL), low = (s: Sheet, x: number, z: number): number => floorAt(s, at(s, x, z), x, z) / 100;
let views = 0, floors = 0;
for (let i = part; i < N; i += parts) {
  const r = new RNG(12000 + i), biome = i % BIOMES.length, well = wellStyle(biome, r), l = [0, 1, 2].map((k) => make({ seed: 31000 + i * 10 + k, biome: k ? r.int(BIOMES.length) : biome, exits: 2 + (k & 1), weird: 0.6, well, ...(k === 1 && i % 2 ? { attractor: { id: ['lamp', 'dog', 'desk', 'tv'][(i >> 1) % 4], rev: 0 }, twins: 2 } : {}) }));
  for (const A of l) {
    const w = A.well!; if (!w) { bad.push(`${i}: no stairwell`); continue; }
    // from every corridor one can walk to it
    const seen = new Set([at(A, A.spawn.x, A.spawn.z)]), q = [...seen]; while (q.length) { const c = q.pop()!; for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * A.w; if (!seen.has(n) && isOpen(A, (c % A.w) + DX[d], ((c / A.w) | 0) + DZ[d]) && onFoot(getEdge(A, c % A.w, (c / A.w) | 0, d)) && Math.abs(ledge(A, c, d)) <= 33) { seen.add(n); q.push(n); } } }
    const own = [...A.room.keys()].filter((c) => A.open[c] && A.room[c] === w.room); if (own.some((c) => !seen.has(c))) bad.push(`${i}: ${own.filter((c) => !seen.has(c)).length} cells of the stairwell cannot be reached`);
    for (const B of l) for (const dir of [1, -1]) for (let t = 0; t < 40; t++) {
      const h = halfway(w, dir, dir > 0 ? r.range(0.56, 0.7) : r.range(0.3, 0.44), r.range(0.12, 1.88)), x = h.x * CELL, z = h.z * CELL; if (between(w, h.x, h.z) !== dir) bad.push(`${i}: not halfway`); const T = nextFloor(w, B.well!, dir); V.compute(A, x, z, low(A, x, z) + EYE, t < 20 ? (h.d * Math.PI) / 2 + r.range(-0.6, 0.6) : r.range(-3.2, 3.2), t % 3 ? r.range(-0.3, 0.5) : r.range(-1.3, 1.3), tanV, 16 / 9); views++; if (!matches(V, A, B, T) && bad.length < 40) bad.push(`${i}: ${dir > 0 ? 'up' : 'down'} from ${h.x.toFixed(2)},${h.z.toFixed(2)} it is not the same stairwell`);
    }
  }
  // up six floors and down again, through whatever place comes next
  let s = l[0]; const P = new Player(), h0 = halfway(s.well!, 1, 0.02); P.place(h0.x * CELL, h0.z * CELL, 0, low(s, h0.x * CELL, h0.z * CELL)); let air = 0;
  for (const dir of [1, -1]) for (let n = 0, t = 0, k = dir > 0 ? 3 : 0; n < 6; t++) {
    if (t > 60 * 40) { bad.push(`${i}: stuck on the way ${dir > 0 ? 'up' : 'down'} at ${(P.x / CELL).toFixed(1)},${(P.z / CELL).toFixed(1)}`); break; }
    const w = s.well!, spots = dir > 0 ? [halfway(w, -1, 0.9), halfway(w, 1, -0.2), halfway(w, 1, 0.1), halfway(w, 1, 0.7)] : [halfway(w, 1, 0.1), halfway(w, -1, 1.2), halfway(w, -1, 0.9), halfway(w, -1, 0.3)]; if (k < 3 && Math.hypot(spots[k].x - P.x / CELL, spots[k].z - P.z / CELL) < 0.4) k++; const g = spots[k];
    P.yaw = Math.atan2(g.x * CELL - P.x, -(g.z * CELL - P.z)); P.update(built.get(s)!, { fwd: 1, side: 0, run: false, dyaw: 0, dpitch: 0 }, 1 / 60, null); if (!P.grounded) air++;
    if (between(w, P.x / CELL, P.z / CELL) === dir) { const b = l[r.int(3)], T = nextFloor(w, b.well!, dir), x = isoPX(T, P.x / CELL, P.z / CELL) * CELL, z = isoPZ(T, P.x / CELL, P.z / CELL) * CELL; P.x = x; P.z = z; P.y += T.ty! / 100; P.eyeY += T.ty! / 100; s = b; n++; floors++; t = k = 0; if (Math.abs(P.y - low(s, x, z)) > 0.05) bad.push(`${i}: ${((P.y - low(s, x, z)) * 100).toFixed(0)} cm off the stairs after changing floors`); }
  }
  if (air > 6) bad.push(`${i}: ${air} frames in the air`);
}
console.log(`${views} looks halfway up and down, ${floors} floors walked`); for (const b of bad.slice(0, 24)) console.log('  ' + b);
if (bad.length) { console.log('FAIL'); process.exitCode = 1; } else console.log('well: ok');
