// A landmark that has moved house: the room must be the same room, thing included, wherever you stand in it, and rooms
// cut from it at the old address must still lead to it. Everything else is a different place.
import { makeSheet, finishAnchors, anchorWeight, pastOf, vacate, RETRIES, SheetSpec, KinSpec } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
import { matches } from '../src/world/match.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, EYE, Sheet, extractStamp, sideKind } from '../src/world/sheet.ts';
import { Iso, isoCX, isoCZ, isoInv } from '../src/core/iso.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const times: number[] = [], make = (spec: SheetSpec): Sheet => { const t = performance.now(), s = makeSheet(spec); times.push(performance.now() - t); finishSheet(s, 0); finishAnchors(s); return s; }, V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180);
const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), only = process.env.ID; let bad = 0, twins = 0, asked = 0;
const cut = (s: Sheet, n: number, target: number): KinSpec[] => [...s.anchors].map((a, i) => ({ a, i, w: anchorWeight(s, a) * (a.door ? 3 : 1) })).sort((p, q) => q.w - p.w).slice(0, n).map(({ a, i }) => ({ stamp: extractStamp(s, a.cells, s.tags.attractorRoom as number), target, anchor: i, x: a.x, z: a.z, yaw: a.yaw }));
const shift = (a: Sheet, b: Sheet): Iso => ({ k: 0, tx: (b.tags.ax as number) - (a.tags.ax as number), tz: (b.tags.az as number) - (a.tags.az as number) });
/** all views from inside the room of A that show nothing but the room and `known` cells must be found in B */
const tell = (s: Sheet, c: number): string => `f${s.floorH[c]} c${s.ceilH[c]} m${s.fMat[c]},${s.cMat[c]},${s.wMat[c]} e${[0, 1, 2, 3].map((d) => sideKind(s, c % s.w, (c / s.w) | 0, d)).join('')} ${s.rooms.find((r) => r.id === s.room[c])?.kind} ${s.props.filter((p) => p.cells.includes(c)).map((p) => `${p.type}:${(p.x - (s.tags.ax as number) * CELL).toFixed(3)},${p.y},${(p.z - (s.tags.az as number) * CELL).toFixed(3)},${p.yaw},${p.id}`).join(' ')}`;
/** corner: views in which every cell is the same and only the end of some wall is not. The generator cannot always help that (corners() in make.ts), and the game does not swap there */
function compare(A: Sheet, B: Sheet, known: Set<number>): { same: number; corner: number; of: number; thing: number; why: string } {
  const T = shift(A, B), room = A.tags.attractorRoom as number; let same = 0, corner = 0, of = 0, thing = 0; const why: Record<string, number> = {};
  for (let c = 0; c < A.open.length; c++) { if (!A.open[c] || A.room[c] !== room) continue; const x = ((c % A.w) + 0.5) * CELL, z = (((c / A.w) | 0) + 0.5) * CELL;
    for (let y = 0; y < 16; y++) { V.compute(A, x, z, A.floorH[c] / 100 + EYE, (y / 8) * Math.PI, 0, tanV, 16 / 9); let ok = true, id = false; for (let j = 0; j < V.n && ok; j++) { const q = V.list[j]; if (A.room[q] !== room && !known.has(q)) ok = false; if (A.ident[q]) id = true; } if (!ok) continue; of++; if (id) thing++; if (matches(V, A, B, T)) { same++; continue; } let cells = true;
      for (let j = 0; j < V.n; j++) { const q = V.list[j], b = isoCZ(T, q % A.w, (q / A.w) | 0) * B.w + isoCX(T, q % A.w, (q / A.w) | 0); if (A.desc[0][q] !== B.desc[0][b]) { cells = false; const n = (s: Sheet, k: number): string => s.props.filter((p) => p.cells.includes(k)).map((p) => p.type).sort().join(), r = `${q % A.w - (A.tags.ax as number)},${((q / A.w) | 0) - (A.tags.az as number)}${A.room[q] === room ? '' : ' outside'} [${n(A, q)}]/[${n(B, b)}] wet ${A.wet[q]}/${B.wet[b]} open ${B.open[b]}${n(A, q) === n(B, b) ? ' ' + tell(A, q) + ' // ' + tell(B, b) : ''}`; why[r] = (why[r] ?? 0) + 1; break; } } if (cells) corner++; } }
  return { same, corner, of, thing, why: Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, n]) => n + ' x ' + r).join('; ') };
}
const good = (a: { same: number; corner: number; of: number }): boolean => a.same + a.corner === a.of && a.corner <= a.of * 0.03, tellOf = (a: { same: number; corner: number; of: number }): string => `${a.same}/${a.of}${a.corner ? ` (${a.corner} at a corner)` : ''}`;
for (const [i, id] of ATTRACTOR_IDS.entries()) {
  if (only ? id !== only : i % parts !== part) continue; const D = ATTRACTORS[id], other = ATTRACTOR_IDS[(i + 5) % ATTRACTOR_IDS.length], rev = Math.min(1, D.revs - 1), seed = 500 + i, say: string[] = []; let ok = true; const check = (what: string, good: boolean, more = ''): void => { say.push(what + (good ? '' : ' FAIL ' + more)); if (!good) ok = false; };
  const O = make({ seed, biome: D.biome, exits: 3, weird: 0.6, twins: 3, attractor: { id, rev } }), Q = make({ seed: 900 + i, biome: ATTRACTORS[other].biome, exits: 3, weird: 0.6, attractor: { id: other, rev: 0 } }), kin = cut(Q, 2, 77), e = vacate(Q, 77); if (e && i % 2) kin.unshift(e);
  const old = cut(O, 3, 1), past = pastOf(O, old.map((k) => ({ stamp: k.stamp, tx: 0, tz: 0 }))), known = new Set(past.stamp.cells.map((c) => c.z * O.w + c.x));
  const spec: SheetSpec = { seed: 1500 + i, biome: D.biome, exits: 4, weird: 0.6, twins: 3, attractor: { id, rev, seed }, past, kin }; for (const k in RETRIES) delete RETRIES[k]; const N = make(spec), a = compare(O, N, known); if (process.env.V) say.push('retries ' + JSON.stringify(RETRIES)); check(`room ${tellOf(a)} (${a.thing} with the thing, ${known.size} cells seen outside)`, good(a) && a.thing > 0, a.why);
  // the exact spots the old twins were cut for
  let hit = 0; for (const k of old) { V.compute(O, k.x, k.z, O.floorH[Math.floor(k.z / CELL) * O.w + Math.floor(k.x / CELL)] / 100 + EYE, k.yaw, 0, tanV, 16 / 9); if (matches(V, O, N, shift(O, N))) hit++; } check(`old twins lead here ${hit}/${old.length}`, hit === old.length);
  const own = N.kins.filter((k) => k.target === -1), far = N.kins.filter((k) => k.target === 77); twins += own.length + far.length; asked += 3 + kin.length; let fine = 0; for (const k of own) { V.compute(N, k.x, k.z, N.floorH[Math.floor(k.z / CELL) * N.w + Math.floor(k.x / CELL)] / 100 + EYE, k.yaw, 0, tanV, 16 / 9); if (matches(V, N, N, isoInv(k.T))) fine++; } check(`own twins ${fine}/${own.length}, others ${far.length}/${kin.length}`, fine === own.length && N.hinges.length >= 2);
  // the next attempt at the new address
  if (rev + 1 < D.revs) { const M = make({ ...spec, own: N.twins as KinSpec[], attractor: { id, rev: rev + 1, seed } }); let out = 0; for (let c = 0; c < N.open.length; c++) if (N.desc[0][c] !== M.desc[0][c] && !N.ident[c] && !M.ident[c]) out++; check(`next attempt changes ${out} other cells`, out === 0 && M.hinges.map((h) => h.key).join() === N.hinges.map((h) => h.key).join() && M.kins.length === N.kins.length); }
  // and once more: rooms cut at the first and at the second address must both lead to the third
  const S = shift(O, N), nu = cut(N, 2, 2), both = pastOf(N, [...old.map((k) => ({ stamp: k.stamp, tx: S.tx, tz: S.tz })), ...nu.map((k) => ({ stamp: k.stamp, tx: 0, tz: 0 }))]), P = make({ seed: 2500 + i, biome: D.biome, exits: 3, weird: 0.6, twins: 2, attractor: { id, rev, seed }, past: both }), b = compare(N, P, new Set(both.stamp.cells.map((c) => c.z * N.w + c.x))), c = compare(O, P, known); check(`third address ${tellOf(b)}, from the first ${tellOf(c)}`, good(b) && good(c), b.why || c.why);
  console.log(id.padEnd(9), ok ? 'ok  ' : 'FAIL', say.join(' | ')); if (!ok) bad++;
}
times.sort((a, b) => a - b); console.log(`twins placed ${twins}/${asked}, layout ms median ${times[times.length >> 1].toFixed(0)} worst ${times[times.length - 1].toFixed(0)}`); console.log(bad ? 'FAIL' : 'moved: ok'); if (bad) process.exitCode = 1;
