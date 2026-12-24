// An order the generator used to give up on every fourth time, caught while playing: one of the three fragments shows two cells of
// a room that can be seen from there but not walked into, and the way out ended up behind it. It has to work whatever the seed.
import { makeSheet, RETRIES, SheetSpec } from '../src/gen/make.ts';
import { readFileSync } from 'node:fs';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const spec = JSON.parse(readFileSync('test/fixtures/hard-order.json', 'utf8')) as SheetSpec, N = 60; let bad = 0, tries = 0;
for (let i = 0; i < N; i++) { for (const k in RETRIES) delete RETRIES[k]; try { makeSheet({ ...spec, seed: spec.seed + i * 17 }); } catch (e) { bad++; if (bad < 3) console.log(String(e)); } for (const k in RETRIES) tries += RETRIES[k]; }
console.log(`${bad} of ${N} places could not be laid out, ${(tries / N).toFixed(1)} failed attempts per place`);
if (bad || tries / N > 5) { console.log('FAIL'); process.exitCode = 1; } else console.log('order: ok');
