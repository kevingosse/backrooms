// open ends of every emptied landmark room, and which of them are its own. node tools/run.mjs tools/ends.ts
import { makeSheet, finishAnchors, vacate } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
import { DX, DZ } from '../src/core/iso.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
for (const [i, id] of ATTRACTOR_IDS.entries()) { if (!ATTRACTORS[id].thing) continue; const s = makeSheet({ seed: 400 + i, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.6, attractor: { id, rev: 1 } }); finishSheet(s, 0); finishAnchors(s); const v = vacate(s, 1)!, own = new Set(v.stamp.cells.map((c) => c.x * 4096 + c.z)), n = [0, 0]; for (const c of v.stamp.cells) for (let d = 0; d < 4; d++) if (c.e[d] !== 1 && !own.has((c.x + DX[d]) * 4096 + c.z + DZ[d])) n[c.o ? 1 : 0]++;
  console.log(id.padEnd(9), 'cells', v.stamp.cells.length, 'of other rooms', v.stamp.cells.filter((c) => c.o).length, 'own open ends', n[0], 'others', n[1], 'reaching props', [...new Set(v.stamp.props.filter((p) => p.cells.some((c) => s.room[c] !== s.tags.attractorRoom)).map((p) => p.type))].join(' ')); }
