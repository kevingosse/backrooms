import { addProp, computeDescriptors, E_WALL, newSheet, setEdge, slope, E_DOOR, CELL } from '../src/world/sheet.ts';
import { DX, DZ } from '../src/core/iso.ts';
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
if (nan || neg || !(b.avg[0] > 0.1)) { console.log('FAIL'); process.exit(1); }

// one cell of a ramp by itself, as in a copy that ends in the middle of one: level floor on both sides of it, as high as its lower end on one and as its upper end on the other. What sticks out there has no height at all at one of its ends
{
  const q = newSheet(30, 30, 1); for (let z = 1; z < 29; z++) for (let x = 1; x < 29; x++) { const c = z * 30 + x; q.open[c] = 1; q.fMat[c] = M.carpetY; q.cMat[c] = M.ceilY; q.wMat[c] = M.wpYellow; q.ceilH[c] = 270; }
  const at: [number, number, number][] = []; for (let d = 0; d < 4; d++) for (const side of [1, 3]) { const x = 4 + d * 7, z = side === 1 ? 7 : 20, e = (d + side) & 3; at.push([x, z, d]); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + DX[d] * i + DX[e] * j, Z = z + DZ[d] * i + DZ[e] * j, c = Z * 30 + X; q.floorH[c] = !j && !i ? -16 : j < 0 || (!j && i < 0) ? -16 : 0; if (!j && !i) q.tilt[c] = slope(d, 16); } }
  for (let z = 3; z < 28; z += 3) for (let x = 2; x < 28; x += 3) addProp(q, 'troffer', (x + 0.5) * CELL, 2.7, (z + 0.5) * CELL, 90, {});
  const n = buildMesh(q), thin = n.faces.filter((f) => !f.v[0] && !f.v[1] && !f.v[2]); computeDescriptors(q); const l = bake(q, n); let wrong = 0, dark = 0; for (const v of l.data) if (!Number.isFinite(v) || v < 0) wrong++;
  for (const f of n.faces) if (f.w && f.key >> 2 === 7) { let top = 0; for (let j = 0; j < f.nv; j++) for (let i = 0; i < f.nu; i++) top = Math.max(top, l.data[((f.py + j) * ATLAS_W + f.px + i) * 4]); if (!(top > 0.02)) dark++; }
  console.log('ramps', at.length, 'faces with nothing at one end', thin.length, 'wrong', wrong, 'dark', dark); if (!thin.length || wrong || dark) { console.log('FAIL ramps'); process.exit(1); }
}
console.log('bake: ok');
