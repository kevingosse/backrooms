// The heart of it: a fragment cut from a landmark room and laid into another room must be indistinguishable
// from the original, for the pose it was cut for and for small deviations from it.
import { makeSheet, finishAnchors, entryFrom, SheetSpec, KinSpec } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
import { matches } from '../src/world/match.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, EYE, KinLink, Sheet, extractStamp, getEdge, sideKind } from '../src/world/sheet.ts';
import { Iso, isoCX, isoCZ, isoInv, isoPX, isoPZ } from '../src/core/iso.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
let cur: number[] | undefined; const V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), why: Record<string, number>[] = [{}, {}];
const make = (spec: SheetSpec): Sheet => { const s = makeSheet(spec); finishSheet(s, 0); finishAnchors(s); return s; };
function test(A: Sheet, B: Sheet, T: Iso, a: { x: number; z: number; yaw: number }, w = 0): boolean {
  V.compute(A, a.x, a.z, A.floorH[Math.floor(a.z / CELL) * A.w + Math.floor(a.x / CELL)] / 100 + EYE, a.yaw, 0, tanV, 16 / 9); if (matches(V, A, B, T)) return true;
  for (let i = 0; i < V.n; i++) {
    const c = V.list[i], x = c % A.w, z = (c / A.w) | 0, bx = isoCX(T, x, z), bz = isoCZ(T, x, z), b = bz * B.w + bx; if (A.desc[T.k][c] === B.desc[0][b]) continue;
    let r = ''; if (!B.open[b]) r = 'closed'; else if (A.wet[c] !== B.wet[b]) r = `wet ${A.wet[c]}/${B.wet[b]}`; else if (A.floorH[c] !== B.floorH[b] || A.ceilH[c] !== B.ceilH[b]) r = 'height'; else if (A.fMat[c] !== B.fMat[b] || A.wMat[c] !== B.wMat[b] || A.cMat[c] !== B.cMat[b]) r = 'material'; else if ([0, 1, 2, 3].some((d) => sideKind(A, x, z, d) !== sideKind(B, bx, bz, (d + T.k) & 3))) r = 'edge ' + [0, 1, 2, 3].map((d) => sideKind(A, x, z, d) + '/' + sideKind(B, bx, bz, (d + T.k) & 3)).join(' '); else { const pa = A.props.filter((p) => p.cells.includes(c)).map((p) => p.type).sort(), pb = B.props.filter((p) => p.cells.includes(b)).map((p) => p.type).sort(); r = 'props [' + pa.filter((p, j) => p !== pb[j]).join(',') + '] vs [' + pb.filter((p, j) => p !== pa[j]).join(',') + ']'; if (pa.join() === pb.join()) r = 'props same types ' + pa.join(); } why[w][r] = (why[w][r] ?? 0) + 1; if (!w && process.env.V) console.log(`   ${A.tags.attractor} cell ${x},${z} room ${A.room[c]} (${A.rooms.find((q) => q.id === A.room[c])?.kind}) frozen ${A.frozen[c]} -> ${bx},${bz} room ${B.room[b]} (${B.rooms.find((q) => q.id === B.room[b])?.kind}) frozen ${B.frozen[b]} pose ${(a.x / CELL).toFixed(1)},${(a.z / CELL).toFixed(1)} yaw ${Math.round(a.yaw * 57.3)} : ${r}` + (A === B ? ' own' : ' far') + ` in-anchor ${cur?.includes(c)}`); break;
  } return false;
}
let own = 0, ownOk = 0, far = 0, farOk = 0, wob = 0, wobOk = 0;
const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number);
for (const [i, id] of ATTRACTOR_IDS.entries()) {
  if (i % parts !== part) continue;
  const A = make({ seed: 900 + i, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.6, twins: 3, attractor: { id, rev: 0 } });
  const probe = (B: Sheet, link: KinLink, k: 'own' | 'far') => { const T = link.T, I = isoInv(T), an = link.anchor, a = { x: isoPX(I, link.x / CELL, link.z / CELL) * CELL, z: isoPZ(I, link.x / CELL, link.z / CELL) * CELL, yaw: link.yaw + (I.k * Math.PI) / 2 }; cur = k === 'far' ? A.anchors[an].cells : (A.twins as KinSpec[]).find((q) => q.anchor === an)?.stamp.cells.map((q) => { const w = (A.twins as KinSpec[]).find((q) => q.anchor === an)!; return (q.z - w.az! + (A.tags.az as number)) * A.w + q.x - w.ax! + (A.tags.ax as number); }); const ok = test(A, B, T, a); if (k === 'own') { own++; ownOk += +ok; } else { far++; farOk += +ok; } for (const [dx, dz, dy] of [[0.3, 0, 0.1], [-0.3, 0.2, -0.12], [0, -0.3, 0]]) { wob++; wobOk += +test(A, B, T, { x: a.x + dx, z: a.z + dz, yaw: a.yaw + dy }, 1); } };
  for (const k of A.kins) probe(A, k, 'own');
  const pick = A.anchors.map((_, j) => j).filter((_, j) => j % 5 === i % 5).slice(0, 2), kin: KinSpec[] = pick.map((a) => ({ stamp: extractStamp(A, A.anchors[a].cells, A.tags.attractorRoom as number), target: 1, anchor: a, x: A.anchors[a].x, z: A.anchors[a].z, yaw: A.anchors[a].yaw }));
  const B = make({ seed: 1700 + i, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.6, entry: entryFrom(A, A.hinges.find((h) => h.innerOpen)!), kin }); for (const k of B.kins) probe(B, k, 'far');
}
void getEdge; console.log(`own twins ${ownOk}/${own}, twins elsewhere ${farOk}/${far}, moved a little ${wobOk}/${wob}`); for (const [i, w] of why.entries()) console.log(i ? 'moved:' : 'exact:', Object.entries(w).sort((a, b) => b[1] - a[1]).map(([k, n]) => n + ' x ' + k).join('; '));
if (own + far < 40 / parts || wobOk < wob * 0.85 || ownOk < own || farOk < far) { console.log('FAIL'); process.exitCode = 1; } else console.log('kin: ok');
