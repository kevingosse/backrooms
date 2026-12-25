// Stairs and ramps. A place on another level is the same place, but only for somebody who is moved up or down by just as much;
// the corridor one climbs looks the same from both sides of the change; and it can be walked, up and down, by a real body.
import { makeSheet, entryFrom, straight, SheetSpec } from '../src/gen/make.ts';
import { HingeX } from '../src/gen/gen.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { finishSheet } from '../src/build/build.ts';
import { Built } from '../src/build/built.ts';
import { matches } from '../src/world/match.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, EYE, Sheet, computeDescriptors, floorAt, floorC, getEdge, isOpen, ledge, slopeSteps, onFoot } from '../src/world/sheet.ts';
import { Player } from '../src/game/player.ts';
import { DX, DZ, Iso } from '../src/core/iso.ts';
import { RNG } from '../src/core/rng.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), bad: string[] = [], N = +(process.env.N ?? 40);
const built = new Map<Sheet, Built>(), make = (spec: SheetSpec): Sheet => { const s = makeSheet(spec); built.set(s, finishSheet(s, 0)); return s; }, eye = (s: Sheet, x: number, z: number): number => floorAt(s, Math.floor(z / CELL) * s.w + Math.floor(x / CELL), x, z) / 100 + EYE;
let views = 0, same = 0, slopes = 0, steps = 0, walks = 0, up = 0;
/** the same place, somewhere else in the vertical */
function lifted(s: Sheet, by: number): Sheet { const o: Sheet = { ...s, rooms: s.rooms.map((q) => ({ ...q, floor: q.floor + by })), floorH: s.floorH.map((v) => v + by), ceilH: s.ceilH.map((v) => v + by), props: s.props.map((p) => ({ ...p, y: p.y + by / 100 })), gloss: s.gloss.slice(), ident: s.ident.slice(), post: s.post.slice(), desc: s.desc.map((d) => d.slice()) as Sheet['desc'] }; computeDescriptors(o); return o; }
for (let i = part; i < N; i += parts) {
  const r = new RNG(8000 + i), biome = i % BIOMES.length, A = make({ seed: 4000 + i, biome, exits: 4, weird: 0.6 }), dry = !A.wet.some((v) => v);
  if (dry) { // without water, which is on one level everywhere
    const by = r.pick([-340, -60, 45, 270]), B = lifted(A, by), T: Iso = { k: 0, tx: 0, tz: 0, ty: by }, flat: Iso = { ...T, ty: 0 }; let ok = 0, wrong = 0, n = 0; const open = [...A.open.keys()].filter((c) => A.open[c]);
    for (let t = 0; t < 60; t++) { const c = r.pick(open), x = ((c % A.w) + r.range(0.2, 0.8)) * CELL, z = (((c / A.w) | 0) + r.range(0.2, 0.8)) * CELL; V.compute(A, x, z, eye(A, x, z), r.range(-3, 3), r.range(-0.4, 0.4), tanV, 16 / 9); n++; if (matches(V, A, B, T)) ok++; if (matches(V, A, B, flat)) wrong++; }
    if (ok < n || wrong) bad.push(`${i}: moved up by ${by} cm: the same from ${ok} of ${n} places, and from ${wrong} without going up`);
  }
  for (const h of (A.hinges as HingeX[]).filter((q) => q.innerOpen && q.cells.some((c) => A.tilt[c]))) {
    slopes++; if (h.cells.some((c) => slopeSteps(A.tilt[c]))) steps++; const B = make({ seed: 6000 + i * 10 + slopes, biome: r.int(BIOMES.length), exits: 2, weird: 0.6, entry: entryFrom(A, h) }), g = (B.hinges as (HingeX & { T: Iso })[]).find((q) => !q.innerOpen)!, T = g.T;
    const end = B.floorH[g.outP[0].c], begin = A.floorH[h.inP[0].c]; if (end || begin) bad.push(`${i}: begins at ${begin} and ends at ${end} cm`); up = Math.max(up, Math.abs(T.ty ?? 0));
    for (const c of h.closed) for (let t = 0; t < 14; t++) { // everywhere where the game may change places, and however one looks
      const x = ((c % A.w) + r.range(0.08, 0.92)) * CELL, z = (((c / A.w) | 0) + r.range(0.08, 0.92)) * CELL; V.compute(A, x, z, eye(A, x, z), r.range(-3.1, 3.1), t % 3 ? r.range(-0.3, 0.3) : r.range(-1.3, 1.3), tanV, 16 / 9); views++; if (matches(V, A, B, T)) same++; else { let out = 0; for (let j = 0; j < V.n; j++) if (!h.cells.includes(V.list[j])) out++; if (bad.length < 30) bad.push(`${i}: from ${(x / CELL).toFixed(1)},${(z / CELL).toFixed(1)} it is not the same corridor (${out} cells outside of it in view)`); } }
    // no gap and no step on the way that is too high for anyone
    for (const c of h.cells) for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * A.w; if (h.cells.includes(n) && onFoot(getEdge(A, c % A.w, (c / A.w) | 0, d)) && Math.abs(ledge(A, c, d)) > 2) bad.push(`${i}: a step of ${ledge(A, c, d)} cm in the corridor at ${c % A.w},${(c / A.w) | 0}`); }
    // somebody walks it, there and back: always towards the next cell on the way
    const way = [...h.cells].sort((a, b) => h.prog[h.cells.indexOf(a)] - h.prog[h.cells.indexOf(b)]), line = [...new Set(h.prog)].sort((a, b) => a - b).map((q) => { const l = way.filter((c) => h.prog[h.cells.indexOf(c)] === q); return { x: (l.reduce((a, c) => a + (c % A.w) + 0.5, 0) / l.length) * CELL, z: (l.reduce((a, c) => a + ((c / A.w) | 0) + 0.5, 0) / l.length) * CELL }; });
    for (const l of [line, [...line].reverse()]) {
      const P = new Player(); P.place(l[0].x, l[0].z, 0, floorAt(A, Math.floor(l[0].z / CELL) * A.w + Math.floor(l[0].x / CELL), l[0].x, l[0].z) / 100); let k = 1, t = 0, air = 0, off = 0; walks++;
      while (k < l.length && t < 90) { const dx = l[k].x - P.x, dz = l[k].z - P.z; if (Math.hypot(dx, dz) < 0.35) { k++; continue; } P.yaw = Math.atan2(dx, -dz); P.update(built.get(A)!, { fwd: 1, side: 0, run: walks % 3 === 0, dyaw: 0, dpitch: 0 }, 1 / 60, null); t += 1 / 60; if (!P.grounded) air++; const c = Math.floor(P.z / CELL) * A.w + Math.floor(P.x / CELL); off = Math.max(off, isOpen(A, Math.floor(P.x / CELL), Math.floor(P.z / CELL)) ? Math.abs(P.y - floorAt(A, c, P.x, P.z) / 100) : 9); }
      if (k < l.length) bad.push(`${i}: stuck at ${(P.x / CELL).toFixed(1)},${(P.z / CELL).toFixed(1)} on the way ${l === line ? 'out' : 'back'}`); if (air > 3 || off > 0.05) bad.push(`${i}: ${air} frames in the air, up to ${(off * 100).toFixed(0)} cm off the floor`);
    }
  }
}
// the staircase that does not arrive: a storey further up everything ahead is the same, and at the very end it goes on somewhere else
let laps = 0, tall = 0, ways = 0;
for (let i = part; i < 30; i += parts) {
  const r = new RNG(9000 + i), biome = i % BIOMES.length; let climb: SheetSpec['climb']; for (let k = 0; k < 40 && !climb; k++) climb = straight(biome, r); const A = make({ seed: 7000 + i, biome, exits: 3, weird: 0.6, loop: true, climb }), k = A.tags.loop as number, up2 = A.tags.loopUp as number, z0 = A.tags.loopZ0 as number, z1 = A.tags.loopZ1 as number, x0 = A.tags.loopX as number, T: Iso = { k: 0, tx: 0, tz: -k, ty: -up2 }; if (!up2) { bad.push(`${i}: level`); continue; }
  tall = Math.max(tall, Math.abs(A.floorH[(z1 - 1) * A.w + x0])); let no = 0; for (let t = 0; t < 60; t++) { const run = climb?.run, x = (x0 + (run ? 0.5 + r.range(-1.2, 1.2) : r.range(0.3, 1.7))) * CELL, z = (z0 + (run ? r.range(k * 2.2, k * 2.8) : r.range(k + 1.5, k * 3.2))) * CELL; /* where Director.loop() puts them back */ V.compute(A, x, z, eye(A, x, z), Math.PI + r.range(-0.6, 0.6), r.range(-0.35, 0.35), tanV, 16 / 9); laps++; if (!matches(V, A, A, T)) no++; } if (no) bad.push(`${i} biome ${biome}: from ${no} of 60 places the next storey is not the same`);
  const far = (A.hinges as HingeX[]).find((h) => h.innerOpen && h.cells.every((c) => c / A.w > z1)); if (far) { ways++; const B = make({ seed: 7500 + i, biome: r.int(BIOMES.length), exits: 2, weird: 0.6, entry: entryFrom(A, far) }), g = (B.hinges as (HingeX & { T: Iso })[]).find((q) => !q.innerOpen)!; let n = 0; for (const c of far.closed) { const x = ((c % A.w) + 0.5) * CELL, z = (((c / A.w) | 0) + 0.5) * CELL; V.compute(A, x, z, eye(A, x, z), r.range(-3.1, 3.1), 0, tanV, 16 / 9); if (!matches(V, A, B, g.T)) n++; } if (n || B.floorH[g.outP[0].c]) bad.push(`${i}: the way out at the end does not fit (${n} of ${far.closed.length} places, it ends at ${B.floorH[g.outP[0].c]} cm)`); }
  const P = new Player(); P.place((x0 + 1) * CELL, (z0 + 0.5) * CELL, Math.PI, floorAt(A, z0 * A.w + x0 + 1, (x0 + 1) * CELL, (z0 + 0.5) * CELL) / 100); let t = 0, air = 0; while (P.z < (z1 - 0.5) * CELL && t < 200) { P.yaw = Math.atan2((x0 + 1) * CELL - P.x, -2); P.update(built.get(A)!, { fwd: 1, side: 0, run: true, dyaw: 0, dpitch: 0 }, 1 / 60, null); t += 1 / 60; if (!P.grounded) air++; } if (t >= 200 || air > 3) bad.push(`${i}: ${t >= 200 ? 'stuck' : 'walked'} at ${(P.z / CELL - z0).toFixed(1)}, ${air} frames in the air`);
}
console.log(`${laps} places on stairs without an end, up to ${tall} cm high, ${ways} ways out at the end`); if (ways < 20 / parts) bad.push('too few ways out at the end');
void floorC; console.log(`${slopes} corridors that climb, ${steps} of them stairs, by up to ${up} cm; the same from ${same}/${views} places; walked ${walks} times`); for (const b of bad.slice(0, 20)) console.log('  ' + b);
if (bad.length || slopes < 20 / parts) { console.log('FAIL'); process.exitCode = 1; } else console.log('level: ok');
