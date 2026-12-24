// which objects stick through walls? node tools/run.mjs tools/poke.ts seed
import { makeSheet } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { buildMesh } from '../src/build/mesher.ts';
import { CELL, E_WALL, isOpen, sideKind } from '../src/world/sheet.ts';
import { DX, DZ } from '../src/core/iso.ts';
const seed = +(process.argv[2] ?? 1), n: Record<string, number> = {}, tot: Record<string, number> = {}, ex: Record<string, string> = {};
for (let i = 0; i < 8; i++) {
  const id = i < 2 ? ATTRACTOR_IDS[(seed * 2 + i) % ATTRACTOR_IDS.length] : null, s = makeSheet({ seed: seed * 1000 + i, biome: id ? ATTRACTORS[id].biome : (seed + i) % 7, exits: 3, weird: 0.6, ...(id ? { attractor: { id, rev: 2 } } : {}) }); buildMesh(s);
  for (const p of s.props) {
    tot[p.type] = (tot[p.type] ?? 0) + 1; const own = new Set(p.cells); let c0 = Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL); if (!own.has(c0)) c0 = p.cells[0]; if (c0 === undefined) continue; const st = [c0], seen = new Set(st);
    while (st.length) { const c = st.pop()!, x = c % s.w, z = (c / s.w) | 0; for (let d = 0; d < 4; d++) { if (!isOpen(s, x + DX[d], z + DZ[d]) || sideKind(s, x, z, d) === E_WALL) continue; const q = c + DX[d] + DZ[d] * s.w; if (own.has(q) && !seen.has(q)) { seen.add(q); st.push(q); } } }
    if (seen.size < own.size) { n[p.type] = (n[p.type] ?? 0) + 1; ex[p.type] = JSON.stringify(p.p) + ' yaw ' + p.yaw + ' room ' + s.rooms.find((r) => r.id === s.room[c0])?.kind; }
  }
}
console.log(Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}/${tot[k]} ${ex[k]}`).join('\n') || 'nothing');
