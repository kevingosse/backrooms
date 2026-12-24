// how often does an emptied room get its place in front of the way in? node tools/run.mjs tools/greet.ts seed [n]
import { makeSheet, finishAnchors, entryFrom, vacate, RETRIES } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const seed = +(process.argv[2] ?? 1), n = +(process.argv[3] ?? 14), out: string[] = []; let e = 0, all = 0, ms = 0;
for (let i = 0; i < n; i++) { const id = i % 3 ? 'dog' : ['desk', 'waiting', 'house', 'car', 'bed'][(i / 3) % 5 | 0], other = ATTRACTOR_IDS[(seed * 3 + i) % ATTRACTOR_IDS.length]; if (other === id) continue;
  const A = makeSheet({ seed: seed * 100 + i, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.5, attractor: { id, rev: 0 } }); finishSheet(A, 0); finishAnchors(A); const v = vacate(A, 1)!, h = A.hinges.filter((h) => h.innerOpen)[i % 2] ?? A.hinges[0], t = performance.now();
  const B = makeSheet({ seed: seed * 7000 + i, biome: ATTRACTORS[other].biome, exits: 3, weird: 0.5, entry: entryFrom(A, h), kin: [v], ...(i % 4 ? { attractor: { id: other, rev: 0 }, twins: 3 } : {}) }); ms += performance.now() - t; const j = String(B.tags.jobs)[0]; all++; if (j === 'e') e++; out.push(id + '>' + (i % 4 ? other : 'none') + ':' + j); }
console.log('seed', seed, 'greets', e + '/' + all, 'avg ms', Math.round(ms / all), JSON.stringify(RETRIES), out.join(' '));
