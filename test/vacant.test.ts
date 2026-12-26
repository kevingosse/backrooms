// A landmark room and the same room without its thing: from every pose that shows neither the spot nor what is
// behind the doors they must be the same, and from every pose that shows the spot they must not be.
// And what one only sees from there (cells of nothing) is part of no copy at all.
import { makeSheet, finishAnchors, entryFrom, vacate, bound, SheetSpec } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
import { matches } from '../src/world/match.ts';
import { M } from '../src/world/mats.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, EYE, Sheet } from '../src/world/sheet.ts';
import { isoCX, isoCZ } from '../src/core/iso.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const make = (spec: SheetSpec): Sheet => { const s = makeSheet(spec); finishSheet(s, 0); finishAnchors(s); return s; }, V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180);
const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number); let bad = 0;
for (const [i, id] of ATTRACTOR_IDS.entries()) {
  if (i % parts !== part) continue;
  const A = make({ seed: 400 + i, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.6, attractor: { id, rev: 1 } }), none = (c: number): boolean => A.fMat[c] === M.nothing, away = !A.deep && A.open.some((o, c) => !!o && A.room[c] === A.tags.attractorRoom && none(c));
  if (A.anchors.some((a) => a.cells.some(none)) || (away && !bound(A, A.tags.attractorRoom as number))) { console.log(id, 'FAIL nothing would be copied'); bad++; } if (!ATTRACTORS[id].thing) { console.log(id.padEnd(9), away ? 'ok   stays where it is' : 'ok   cannot be emptied'); continue; }
  const v = vacate(A, 1); if (!v) { console.log(id, 'FAIL cannot be emptied'); bad++; continue; }
  const B = make({ seed: 1400 + i, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.6, entry: entryFrom(A, A.hinges.find((h) => h.innerOpen)!), kin: [v] }), k = B.kins[0]; if (!k?.gone) { console.log(id, 'no room for it in this sheet'); continue; }
  const room = A.tags.attractorRoom as number, gone = new Set(v.gone!.map(([x, z]) => z * A.w + x)); let plain = 0, same = 0, spot = 0, leak = 0, out = 0, outSame = 0; const why: Record<string, number> = {};
  for (let c = 0; c < A.open.length; c++) { if (!A.open[c] || A.room[c] !== room) continue; const x = ((c % A.w) + 0.5) * CELL, z = (((c / A.w) | 0) + 0.5) * CELL;
    for (let y = 0; y < 16; y++) { V.compute(A, x, z, A.floorH[c] / 100 + EYE, (y / 8) * Math.PI, 0, tanV, 16 / 9); let g = false, o = false; for (let j = 0; j < V.n; j++) { if (gone.has(V.list[j])) g = true; if (A.room[V.list[j]] !== room) o = true; } const m = matches(V, A, B, k.T); if (g) { spot++; leak += +m; } else if (o) { out++; outSame += +m; } else { plain++; same += +m;
      if (!m) for (let j = 0; j < V.n; j++) { const q = V.list[j], b = isoCZ(k.T, q % A.w, (q / A.w) | 0) * B.w + isoCX(k.T, q % A.w, (q / A.w) | 0); if (A.desc[k.T.k][q] !== B.desc[0][b]) { const pa = A.props.filter((p) => p.cells.includes(q)).map((p) => p.type).sort().join(), pb = B.props.filter((p) => p.cells.includes(b)).map((p) => p.type).sort().join(), r = `${q % A.w - (A.tags.ax as number)},${((q / A.w) | 0) - (A.tags.az as number)} [${pa}]/[${pb}] wet ${A.wet[q]}/${B.wet[b]}`; why[r] = (why[r] ?? 0) + 1; break; } } } } }
  const ok = leak === 0 && same === plain && plain > 12; if (!ok) bad++; console.log(`${id.padEnd(9)} ${ok ? 'ok  ' : 'FAIL'} same ${same}/${plain} with the spot in view ${leak}/${spot} through doors ${outSame}/${out}` + (ok ? '' : '  ' + Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, n]) => n + ' x ' + r).join('; ')));
}
console.log(bad ? 'FAIL' : 'vacant: ok'); if (bad) process.exitCode = 1;
