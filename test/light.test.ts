/**
 * One lamp whose strength is not a number, and a whole place is dark. That happened: every street by day was grey, because a constant was
 * not known yet when a table was made from it. So: large halls, ordinary rooms and places without an end, of every area. Everything about
 * every thing in them is a number, the light is one too, and under an open sky it is day.
 */
import { RNG } from '../src/core/rng.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { SheetSpec, makeSheet } from '../src/gen/make.ts';
import { finishSheet } from '../src/build/build.ts';
import { isDay } from '../src/world/mats.ts';
import type { Sheet } from '../src/world/sheet.ts';

const [part, of] = (process.env.PART ?? '0/1').split('/').map(Number), N = +(process.env.N ?? 2), r = new RNG(77), G = globalThis as unknown as { NOBAKE: boolean }; let bad = 0, sheets = 0, baked = 0, days = 0;
const fail = (what: string): void => { if (bad++ < 12) console.log('  ' + what); };
for (let b = 0; b < BIOMES.length; b++) for (let i = 0; i < N * 4; i++) {
  const spec: SheetSpec = { seed: r.int(1e9), biome: b, exits: 3, weird: r.range(0.2, 1), ...(i % 4 === 3 ? { field: true } : {}) }; if (b % of !== part) continue; let s: Sheet; const name = `biome ${b} seed ${spec.seed}${spec.field ? ' endless' : ''}`; try { s = makeSheet(spec); } catch (e) { if (!spec.field) fail(`${name}: ${String((e as Error).message)}`); continue; } sheets++;
  for (const p of s.props) if (![p.x, p.y, p.z, p.yaw].every(Number.isFinite) || Object.values(p.p).some((v) => v === undefined || (typeof v === 'number' && !Number.isFinite(v)))) { fail(`${name}: ${p.type} at ${p.x},${p.y},${p.z} ${JSON.stringify(p.p)}`); break; }
  if (i % 4 && i % 4 < 3 && !s.rooms.some((q) => q.hall)) continue; G.NOBAKE = i % 4 === 1 || i % 4 === 2; const g = finishSheet(s, 0); if (G.NOBAKE) continue; baked++;
  let odd = 0, sum = 0, n = 0; for (let c = 0; c < s.open.length; c++) if (s.open[c]) { const v = g.cellLight[c]; if (!Number.isFinite(v) || v < 0) odd++; if (isDay(s.cMat[c])) { sum += v; n++; } } if (odd) fail(`${name}: the light of ${odd} cells is not a number`); if (n > 60) { days++; if (!(sum / n > 0.25)) fail(`${name}: it is day, and the light is ${(sum / n).toFixed(3)}`); }
}
console.log(`${sheets} places, ${baked} of them with their light, in ${days} it was day; ${bad} faults`);
if (bad || !sheets || !baked) { console.log('FAIL'); process.exitCode = 1; } else console.log('light: ok');
