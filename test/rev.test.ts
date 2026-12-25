// Every attempt at a landmark must look the same from the innocent side: all cells that do not show the thing have to
// come out identical, or rooms made before the last visit could never lead back to it. SEED=400: other places
import { makeSheet, SheetSpec, KinSpec } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
import { Sheet } from '../src/world/sheet.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true; const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number); let bad = 0;
const make = (spec: SheetSpec): Sheet => { const s = makeSheet(spec); finishSheet(s, 0); return s; };
for (const [i, id] of ATTRACTOR_IDS.entries()) { if (i % parts !== part) continue; const D = ATTRACTORS[id]; let A: Sheet | null = null, thing = new Set<number>(); const line: string[] = [];
  for (let rev = 0; rev < D.revs; rev++) { const s: Sheet = make({ seed: +(process.env.SEED ?? 300) + i, biome: D.biome, exits: 3, weird: 0.6, twins: 2, own: A ? (A.twins as KinSpec[]) : undefined, attractor: { id, rev } }); if (!A) { A = s; for (let c = 0; c < s.ident.length; c++) if (s.ident[c]) thing.add(c); continue; }
    let out = 0, shown = 0, ex = ''; const now = new Set(thing); for (let c = 0; c < s.ident.length; c++) if (s.ident[c]) now.add(c); for (let c = 0; c < s.open.length; c++) { if (A.open[c] === s.open[c] && A.desc[0][c] === s.desc[0][c]) continue; if (now.has(c)) shown++; else { out++; ex ||= `${c % s.w},${(c / s.w) | 0} room ${s.rooms.find((r) => r.id === s.room[c])?.kind}`; } }
    const keys = s.hinges.map((h) => h.key).join() === A.hinges.map((h) => h.key).join(), kins = s.kins.length === A.kins.length; if (out || !keys || !kins || s.w !== A.w) { bad++; line.push(`rev ${rev}: ${out} other cells differ (${ex}) hinges ${keys} kins ${kins}`); } else line.push(`${shown}`); }
  console.log(id.padEnd(9), 'cells that change per attempt:', line.join(' '));
}
console.log(bad ? 'FAIL' : 'rev: ok'); if (bad) process.exitCode = 1;
