// how many corners has a thing? node tools/run.mjs tools/vcount.ts "type:k=v,k=v;type"
import { MB } from '../src/build/mb.ts';
import { buildProp } from '../src/gen/props.ts';
for (const q of process.argv[2].split(';')) { const [t, a] = q.split(':'), p: Record<string, number> = {}; for (const e of (a ?? '').split(',')) if (e) { const [k, v] = e.split('='); p[k] = +v; } const b = new MB(), t0 = performance.now(); buildProp(b, t, p, 7); console.log(t, a ?? '', 'corners', b.verts, 'triangles', b.idx.length / 3, 'occluders', b.occ.length, 'lights', b.lights.length, 'ms', (performance.now() - t0).toFixed(1)); }
