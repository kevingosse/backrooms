// Nothing goes through a wall. Whoever is next door sees it come out of theirs; and if that is a corridor that leads out of here,
// it goes along to wherever that leads, and may stand in the way there: then there is nothing at all behind that door.
import { makeSheet, entryFrom, SheetSpec } from '../src/gen/make.ts';
import { HingeX } from '../src/gen/gen.ts';
import { ATTRACTORS } from '../src/gen/attractors.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { DIPS } from '../src/gen/plunge.ts';
import { FLOORS } from '../src/gen/tiers.ts';
import { OVER } from '../src/gen/upside.ts';
import { finishSheet } from '../src/build/build.ts';
import { buildMesh } from '../src/build/mesher.ts';
import { matches } from '../src/world/match.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { DX, DZ, Iso } from '../src/core/iso.ts';
import { RNG, hashInts } from '../src/core/rng.ts';
import { CELL, EYE, HALF, PropInst, Sheet, floorAt, isFull } from '../src/world/sheet.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), N = +(process.env.N ?? 4), V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), bad: string[] = [], jobs: [string, SheetSpec][] = [];
for (let b = 0; b < BIOMES.length; b++) {
  for (let i = 0; i < N; i++) jobs.push([`area ${b}`, { seed: 5200 + b * 31 + i, biome: b, exits: 4, weird: 0.5 }]);
  for (let i = 0; i < N / 2; i++) jobs.push([`area ${b}, cabins`, { seed: 5600 + b * 31 + i, biome: b, exits: 2, weird: 0.4, belt: 3 }], [`area ${b}, an opening`, { seed: 6000 + b * 31 + i, biome: b, exits: 2, weird: 0.4, shaft: 3 }]);
  if (OVER.includes(b)) jobs.push([`area ${b}, over there`, { seed: 6400 + b, biome: b, exits: 2, weird: 0.4, upside: true }]);
  if (DIPS.includes(b)) jobs.push([`area ${b}, a deep pool`, { seed: 6600 + b, biome: b, exits: 2, weird: 0.4, plunge: true }]);
  if (FLOORS.includes(b)) jobs.push([`area ${b}, stairs`, { seed: 6500 + b, biome: b, exits: 2, weird: 0.4, tier: 3 }]);
}
for (const [i, id] of Object.keys(ATTRACTORS).entries()) jobs.push([id, { seed: 6800 + i, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.4, attractor: { id, rev: 0 } }]);
/** a table that was finished before the walls were */
const MEANT = new Set(['dinner table']);
let places = 0, things = 0, doors = 0, again = 0, before: { s: Sheet; h: HingeX } | null = null; const at = (s: Sheet, x: number, z: number): number => Math.floor(z / CELL) * s.w + Math.floor(x / CELL);
/** the cells something is in that one would have to go through a wall for, from where it stands */
const beyond = (s: Sheet, p: PropInst): number[] => {
  const own = new Set(p.cells), h = at(s, p.x, p.z), seen = new Set([own.has(h) ? h : p.cells[0]]);
  for (const c of seen) for (let d = 0; d < 4; d++) { const q = c + DX[d] + DZ[d] * s.w; if (own.has(q) && !isFull(s, c % s.w, (c / s.w) | 0, d)) seen.add(q); } return p.cells.filter((c) => !seen.has(c));
};
for (const [name, spec] of jobs.filter((_, i) => i % parts === part)) {
  // it is entered through a corridor of the last one, as in the game; and as there it may be tried five times
  let s: Sheet | null = null, why = ''; const from = before; before = null; if (from) spec.entry = entryFrom(from.s, from.h);
  for (let i = 0; i < 5 && !s; i++) try { const q = makeSheet(i ? { ...spec, seed: hashInts(spec.seed, i, 41) } : spec); finishSheet(q, 0); s = q; } catch (e) { why = (e as Error).message; again++; }
  if (!s) { bad.push(`${name} (seed ${spec.seed}), through ${from ? `a corridor of ${from.s.seed}` : 'no door'}: ${why}`); continue; } places++;
  const out = new Set(s.hinges.flatMap((h) => h.cells)), r = new RNG(spec.seed), kind = (c: number): string => s.rooms.find((q) => q.id === s.room[c])?.kind ?? ''; let m: ReturnType<typeof buildMesh> | null = null;
  // wherever one is in that corridor when the door shuts, it looks the same here and there
  if (from) { const h = from.h, A = from.s, T = (s.hinges as (HingeX & { T?: Iso })[]).find((q) => q.T)!.T!; let n = 0; doors++; for (const c of h.closed) for (let t = 0; t < 3; t++) { const x = ((c % A.w) + r.range(0.1, 0.9)) * CELL, z = (((c / A.w) | 0) + r.range(0.1, 0.9)) * CELL; V.compute(A, x, z, floorAt(A, c, x, z) / 100 + EYE, r.range(-3.1, 3.1), r.range(-0.4, 0.4), tanV, 16 / 9); if (!matches(V, A, s, T)) n++; } if (n) bad.push(`${name} (seed ${s.seed}): the corridor from ${A.seed} looks different there from ${n} of ${h.closed.length * 3} places`); }
  for (const p of s.props) {
    const l = p.cells.length > 1 ? beyond(s, p) : []; things++; if (!l.length || MEANT.has(`${name} ${p.type}`)) continue;
    const what = `${name} (seed ${s.seed}): a ${p.type} at ${p.x},${p.y},${p.z}`; if (l.some((c) => out.has(c))) bad.push(`${what} reaches through the wall into a corridor that leads out`);
    // what stands in a room that has been furnished by hand: how far does it come out on the other side? (Elsewhere somebody has been guessing how large things are)
    if (!p.fixed || !['hinge', 'attractor'].includes(kind(at(s, p.x, p.z)))) continue; m ??= buildMesh(s); const pm = m.propMeshes.find((q) => s.props[q.prop] === p); if (!pm) continue; const v = new Float32Array(m.vb); let far = 0;
    for (const q of l) { const x = q % s.w, z = (q / s.w) | 0; for (let i = pm.iStart; i < pm.iStart + pm.iCount; i++) { const k = m.ib[i] * 9, X = v[k] - x * CELL, Z = v[k + 2] - z * CELL; if (X < 0 || Z < 0 || X > CELL || Z > CELL || v[k + 1] < s.floorH[q] / 100) continue; const e = Math.min(...[Z, CELL - X, CELL - Z, X].map((w, d) => (isFull(s, x, z, d) ? w : 9))) - HALF; if (e < CELL) far = Math.max(far, e); } }
    if (far > 0.03) bad.push(`${what} comes ${Math.round(far * 100)} cm out of the other side of the wall`);
  }
  const ways = (s.hinges as (HingeX & { T?: Iso })[]).filter((h) => !h.T && h.innerOpen); if (ways.length) before = { s, h: r.pick(ways) };
}
for (const l of bad.slice(0, 40)) console.log('  ' + l);
console.log(`walls: ${places} places with ${things} things, ${doors} of them entered from another one, ${again} tried again; ${bad.length} times something is wrong: ${bad.length ? 'FAILED' : 'ok'}`); process.exit(bad.length ? 1 : 0);
