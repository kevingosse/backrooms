import { addProp, computeDescriptors, E_WALL, newSheet, setEdge, E_DOOR, CELL } from '../src/world/sheet.ts';
import { buildMesh, ATLAS_W } from '../src/build/mesher.ts';
import { bake } from '../src/build/bake.ts';
import { M } from '../src/world/mats.ts';

const s = newSheet(44, 44, 1);
for (let z = 1; z < 43; z++) for (let x = 1; x < 43; x++) {
  const c = z * 44 + x; s.open[c] = 1; s.fMat[c] = M.carpetY; s.cMat[c] = M.ceilY; s.wMat[c] = M.wpYellow; s.ceilH[c] = 270;
}
for (let z = 1; z < 43; z++) if (z % 7) setEdge(s, 10, z, 1, E_WALL); else setEdge(s, 10, z, 1, E_DOOR);
for (let x = 1; x < 43; x++) if (x % 6) setEdge(s, x, 20, 0, E_WALL);
for (let z = 2; z < 42; z += 3) for (let x = 2; x < 42; x += 2) addProp(s, 'troffer', (x + 0.5) * CELL, 2.7, (z + 0.5) * CELL, 90, {});
let t = Date.now();
const m = buildMesh(s); computeDescriptors(s);
console.log('mesh ms', Date.now() - t, 'faces', m.faces.length, 'atlas', ATLAS_W, m.atlasH, 'tris', m.ib.length / 3, 'lights', m.lights.length);
const b = bake(s, m);
console.log('bake ms', b.ms, 'avg', b.avg.map((v) => v.toFixed(3)).join(' '));
let nan = 0, neg = 0; for (const v of b.data) { if (Number.isNaN(v)) nan++; if (v < 0) neg++; }
console.log('nan', nan, 'neg', neg);
const row = (z: number) => { let o = ''; for (let x = 1; x < 22; x++) o += b.cellLight[z * 44 + x].toFixed(2) + ' '; return o; };
console.log(row(5)); console.log(row(19)); console.log(row(20));
if (nan || neg || !(b.avg[0] > 0.1)) { console.log('FAIL'); process.exit(1); } console.log('bake: ok');
