// which things stand inside each other? node tools/run.mjs tools/overlap.ts 0,3,7 1 20 [1 = endless]
import { makeSheet } from '../src/gen/make.ts';
import { finishSheet } from '../src/build/build.ts';
import { buildMesh } from '../src/build/mesher.ts';
(globalThis as any).NOBAKE = true;
const [areas, from, to, field] = [process.argv[2].split(',').map(Number), +process.argv[3], +process.argv[4], !!+(process.argv[5] ?? 0)], t0 = performance.now();
for (const biome of areas) { const tab = new Map<string, [number, string]>(); let n = 0, all = 0;
  for (let seed = from; seed <= to; seed++) { let s: any; try { s = makeSheet({ seed, biome, exits: 3, weird: .5, field } as any); } catch { continue; } finishSheet(s, 0); const b: any = buildMesh(s); n++; const box = b.propMeshes.map((m: any) => { const p = s.props[m.prop], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const F = b.F ??= new Float32Array(b.vb), st = 9; for (let i = m.iStart; i < m.iStart + m.iCount; i++) { const v = b.ib[i] * st; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], F[v + k]); hi[k] = Math.max(hi[k], F[v + k]); } } return { p, lo, hi }; }); all += box.length;
    const by = new Map<number, number[]>(); box.forEach((q: any, i: number) => { for (const c of q.p.cells) (by.get(c) ?? by.set(c, []).get(c)!).push(i); }); const seen = new Set<string>();
    for (const l of by.values()) for (const i of l) for (const j of l) if (i < j) { const key = i + ',' + j; if (seen.has(key)) continue; seen.add(key); const a = box[i], c = box[j], d = [0, 1, 2].map((k) => Math.min(a.hi[k], c.hi[k]) - Math.max(a.lo[k], c.lo[k])); if (d.some((v) => v < 0.03)) continue; const va = [0, 1, 2].reduce((m, k) => m * Math.max(0.02, a.hi[k] - a.lo[k]), 1), vc = [0, 1, 2].reduce((m, k) => m * Math.max(0.02, c.hi[k] - c.lo[k]), 1), part = (d[0] * d[1] * d[2]) / Math.min(va, vc); if (part < 0.12) continue; const t = [a.p.type, c.p.type].sort().join(' + '), e = tab.get(t); if (e) e[0]++; else tab.set(t, [1, `${seed}: ${a.p.x.toFixed(1)},${a.p.z.toFixed(1)} y ${a.p.y.toFixed(1)}/${c.p.y.toFixed(1)} ${Math.round(part * 100)}%`]); } }
  console.log(`area ${biome}: ${n} places, ${all} things; ` + [...tab].sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([k, [m, e]]) => `${k} ${m} (${e})`).join(' | ')); }
console.log(((performance.now() - t0) / 1000).toFixed(0) + ' s');
