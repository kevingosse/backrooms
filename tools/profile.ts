(globalThis as unknown as { BAKE_DEBUG: boolean }).BAKE_DEBUG = true;
import { makeSheet } from '../src/gen/make.ts';
import { finishSheet } from '../src/build/build.ts';
import { buildProp } from '../src/gen/props.ts';
import { MB } from '../src/build/mb.ts';
const bio = +(process.argv[2] ?? 1), seed = +(process.argv[3] ?? 108);
const s = makeSheet({ seed, biome: bio, exits: 3, weird: 0.6 });
const by = new Map<string, { n: number; v: number; ms: number; tri: number; li: number; oc: number }>();
for (const p of s.props) { const t = performance.now(), b = new MB(); buildProp(b, p.type, p.p, p.seed); const e = by.get(p.type) ?? { n: 0, v: 0, ms: 0, tri: 0, li: 0, oc: 0 }; e.n++; e.v += b.verts; e.tri += b.idx.length / 3; e.ms += performance.now() - t; e.li += b.lights.length; e.oc += b.occ.length; by.set(p.type, e); }
console.log([...by].sort((a, b) => b[1].v - a[1].v).slice(0, 16).map(([k, e]) => `${k.padEnd(12)} n=${e.n} verts=${e.v} (${Math.round(e.v / e.n)} each) ms=${e.ms.toFixed(0)} lights=${e.li} occ=${e.oc}`).join('\n'));
const t = Date.now(), b = finishSheet(s); console.log('verts', b.vb.byteLength / 36, 'finish', Date.now() - t, b.ms, 'atlas', b.atlasH);
