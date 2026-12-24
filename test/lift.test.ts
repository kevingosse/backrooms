// Being led on: parts of the room somebody is standing in are built again in a place they have never been to. From where they
// stand it must look exactly the same. Half of the new places are ordinary ones, half are halls without an end. And out of those
// it has to go on again as well, from in front of one of the blocks of wall in them.
import { bound, makeSheet, SheetSpec, RETRIES } from '../src/gen/make.ts';
import { endless } from '../src/gen/halls.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { finishSheet } from '../src/build/build.ts';
import { matches } from '../src/world/match.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, CLEARLY, CLOSE, EYE, Sheet, sideKind } from '../src/world/sheet.ts';
import { flood, reachedIn } from '../src/world/flood.ts';
import { Iso, isoCX, isoCZ, isoInv, isoPX, isoPZ } from '../src/core/iso.ts';
import { RNG } from '../src/core/rng.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), N = +(process.env.N ?? 48), only = process.env.ONLY;
/** the first thing that is not the same */
function why(A: Sheet, B: Sheet, T: Iso, x: number, z: number, yaw: number): void {
  for (let i = 0; i < V.n; i++) { const c = V.list[i], cx = c % A.w, cz = (c / A.w) | 0, bx = isoCX(T, cx, cz), bz = isoCZ(T, cx, cz), b = bz * B.w + bx; if (A.desc[T.k][c] === B.desc[0][b]) continue;
    const e = [0, 1, 2, 3].map((d) => sideKind(A, cx, cz, d) + '/' + sideKind(B, bx, bz, (d + T.k) & 3)).join(' '), at = (s: Sheet, q: number): string => s.props.filter((p) => p.cells.includes(q)).map((p) => p.type).sort().join('+'); console.log(`    cell ${cx},${cz} -> ${bx},${bz}: open ${B.open[b]} edges ${e} heights ${A.floorH[c]}/${B.floorH[b]} ${A.ceilH[c]}/${B.ceilH[b]} stuff ${at(A, c)} / ${at(B, b)}`); return; }
  for (let i = 0; i < V.m; i++) { const q = V.nodes[i], nx = q % (A.w + 1), nz = (q / (A.w + 1)) | 0, bx = isoPX(T, nx, nz), bz = isoPZ(T, nx, nz), v = A.post[q], w = B.post[bz * (B.w + 1) + bx]; if (v !== w) { console.log(`    corner ${nx},${nz} -> ${bx},${bz}: ${v}/${w} seen from ${(x / CELL).toFixed(1)},${(z / CELL).toFixed(1)} yaw ${yaw.toFixed(2)}`); return; } }
  console.log('    no idea');
}
const say: string[] = [], n = { corner: [0, 0], room: [0, 0], 'corner, endless': [0, 0], 'room, endless': [0, 0], 'wall in an endless hall': [0, 0] } as Record<string, [number, number]>; let failed = 0, asked = 0, shut = 0, far = 0, long = 0;
for (let i = part; i < N; i += parts) {
  if (only && +only !== i) continue; const r = new RNG(7000 + i), biome = i % BIOMES.length, A = makeSheet({ seed: 3000 + i, biome, exits: 3, weird: 0.6 }), FA = flood(finishSheet(A, 0), [[A.spawn.x, A.spawn.z]]);
  const rooms = A.rooms.filter((q) => q.kind !== 'hinge' && q.kind !== 'nextdoor' && q.kind !== 'stairs' && !q.quiet && A.room.reduce((a, v, c) => a + +(v === q.id && A.open[c] === 1), 0) > 11 && !bound(A, q.id)); /* nobody asks for those */ if (!rooms.length) continue;
  for (const field of [false, true]) for (const whole of [false, true]) {
    const q = r.pick(rooms); if (field && !endless(q.biome)) continue; asked++; let B: Sheet; const spec: SheetSpec = { seed: 5000 + i * 4 + +whole + 2 * +field, biome: q.biome, exits: 3, weird: 0.6, field: field || undefined, lift: { s: A, id: 1, room: q.id, whole, n: 2, near: field ? 41 * CLEARLY : undefined } };
    const name = `${i} ${q.kind} ${q.id}${q.hall ? ' (' + q.hall.kind + ')' : ''} biome ${q.biome} ${whole ? 'whole' : 'corners'}${field ? ' endless' : ''}`; try { B = makeSheet(spec); } catch (e) { const why = String((e as Error).message); if (/^too long/.test(why)) { long++; asked--; continue; } /* it does not even try, and says so at once */ failed++; say.push(name + ': ' + String((e as Error).message).slice(0, 220)); continue; }
    const built = finishSheet(B, 0); if (!B.kins.length) { failed++; say.push(name + ': nothing in it'); continue; }
    for (const k of B.kins) { // cut for one pose; the whole room for any pose in it that sees nothing else
      const T = k.T, I = isoInv(T), poses: [number, number, number][] = k.anchor >= 0 ? [[isoPX(I, k.x / CELL, k.z / CELL) * CELL, isoPZ(I, k.x / CELL, k.z / CELL) * CELL, k.yaw + (I.k * Math.PI) / 2]] : []; const cells: number[] = []; for (let c = 0; c < A.open.length; c++) if (A.room[c] === q.id && A.open[c] && reachedIn(FA, c) > 25) cells.push(c); if (!cells.length) continue;
      if (k.anchor < 0) for (let t = 0; t < 40; t++) { const c = r.pick(cells); poses.push([((c % A.w) + r.range(0.2, 0.8)) * CELL, (((c / A.w) | 0) + r.range(0.2, 0.8)) * CELL, r.range(-3.1, 3.1)]); }
      const key = (k.anchor < 0 ? 'room' : 'corner') + (field ? ', endless' : ''); let of = 0, ok = 0;
      for (const [x, z, yaw] of poses) { V.compute(A, x, z, A.floorH[Math.floor(z / CELL) * A.w + Math.floor(x / CELL)] / 100 + EYE, yaw, 0, tanV, 16 / 9); if (k.anchor < 0) { let own = true; for (let j = 0; j < V.n && own; j++) own = A.room[V.list[j]] === q.id; if (!own) continue; } if (field && V.far > B.far * CLEARLY) { far++; continue; } of++; if (matches(V, A, B, T)) ok++; else if (process.env.WHY) why(A, B, T, x, z, yaw); }
      if (k.anchor < 0 ? of > 3 : of) { n[key][1]++; if (ok >= of * 0.9) n[key][0]++; else say.push(`${name}: from ${of - ok} of ${of} poses it looks different (rims ${B.tags.rims})`); }
      // and there has to be a way from there to somewhere
      const p = poses[0], x = isoPX(T, p[0] / CELL, p[1] / CELL) * CELL, z = isoPZ(T, p[0] / CELL, p[1] / CELL) * CELL, by = cells.map((c) => [((c % A.w) + 0.5) * CELL, (((c / A.w) | 0) + 0.5) * CELL]).filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.6).map((q) => [isoPX(T, q[0] / CELL, q[1] / CELL) * CELL, isoPZ(T, q[0] / CELL, q[1] / CELL) * CELL] as [number, number]), F = flood(built, [[x, z], ...by]); // the spot itself may be in the middle of a sofa
      if (!B.hinges.some((h) => h.innerOpen && h.cells.some((c) => reachedIn(F, c)))) { shut++; say.push(`${name}: no way out from ${Math.floor(x / CELL)},${Math.floor(z / CELL)}`); }
    }
  }
  if (!endless(biome)) continue; asked++; const name = `${i} out of the endless hall of biome ${biome}`, key = 'wall in an endless hall'; let E: Sheet, B: Sheet;
  try { E = makeSheet({ seed: 3000 + i, biome, exits: 3, weird: 0.6, field: true }); finishSheet(E, 0); B = makeSheet({ seed: 6000 + i, biome: r.int(BIOMES.length), exits: 3, weird: 0.6, lift: { s: E, id: 1, room: E.tags.loopRoom as number, whole: false, n: 3, near: CLOSE, at: [E.spawn.x, E.spawn.z] } }); } catch (e) { failed++; say.push(name + ': ' + String((e as Error).message).slice(0, 220)); continue; }
  const built = finishSheet(B, 0); if (!B.kins.length) { failed++; say.push(name + ': no wall to look at'); continue; }
  for (const k of B.kins) {
    const T = k.T, I = isoInv(T), x = isoPX(I, k.x / CELL, k.z / CELL) * CELL, z = isoPZ(I, k.x / CELL, k.z / CELL) * CELL, yaw = k.yaw + (I.k * Math.PI) / 2; V.compute(E, x, z, E.floorH[Math.floor(z / CELL) * E.w + Math.floor(x / CELL)] / 100 + EYE, yaw, 0, tanV, 16 / 9);
    n[key][1]++; if (matches(V, E, B, T)) n[key][0]++; else { say.push(`${name}: it looks different from ${(x / CELL).toFixed(1)},${(z / CELL).toFixed(1)} yaw ${yaw.toFixed(2)} (${V.n} cells, up to ${V.far.toFixed(0)} m)`); why(E, B, T, x, z, yaw); }
    if (!B.hinges.some((h) => h.innerOpen && h.cells.some((c) => reachedIn(flood(built, [[k.x, k.z]]), c)))) { shut++; say.push(`${name}: no way out from ${Math.floor(k.x / CELL)},${Math.floor(k.z / CELL)}`); }
  }
}
for (const s of say) console.log('  ' + s); console.log(Object.entries(n).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', '), `| could not be built ${failed}/${asked}, too long to be asked for ${long}, no way out ${shut}, too far to see ${far}`, JSON.stringify(RETRIES));
const all = Object.values(n).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]); if (all[0] < all[1] || failed > asked * 0.06 || shut > asked * 0.03 || !all[1]) // the game puts nobody down where there is no way out, so a few of those do no harm
  { console.log('FAIL'); process.exitCode = 1; } else console.log('lift: ok');
