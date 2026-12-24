// The door that goes round: there is room for it in every area, a way to it and nothing in front of it. While it is shut nobody sees in or out, and its drum is the same one everywhere, however far it has been turned.
import { bound, makeSheet, SheetSpec } from '../src/gen/make.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { ROTOR, rotorStyle, round, seal } from '../src/gen/rotor.ts';
import { finishSheet } from '../src/build/build.ts';
import { SUB, flood } from '../src/world/flood.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, E_OPEN, E_WALL, E_WIDE, EYE, Sheet, floorAt, getEdge } from '../src/world/sheet.ts';
import { DX, DZ, isoCX, isoCZ, isoPX, isoPZ } from '../src/core/iso.ts';
import { RNG } from '../src/core/rng.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), bad: string[] = [], N = +(process.env.N ?? BIOMES.length * 2); let places = 0, halls = 0, far = 0;
for (let i = part; i < N; i += parts) {
  const r = new RNG(17000 + i), rotor = rotorStyle(r), l: { s: Sheet; name: string }[] = [];
  for (let k = 0; k < 3; k++) {
    const biome = k ? r.int(BIOMES.length) : i % BIOMES.length, spec: SheetSpec = { seed: 61000 + i * 10 + k, biome, exits: 2 + (k & 1), weird: k === 1 ? 0.9 : 0.5, rotor, ...(k === 2 ? { twins: 2 } : {}) }, s = makeSheet(spec), b = finishSheet(s, 0), name = `${i} (${BIOMES[biome].name} ${spec.seed})`, o = s.rotor; places++;
    if (!o) { bad.push(`${name}: no door`); continue; } l.push({ s, name }); const own = [...s.room.keys()].filter((e) => s.open[e] && s.room[e] === o.room), nx = DX[o.d], nz = DZ[o.d], at = (f: number, u: number): [number, number] => [o.x + nx * f - nz * u, o.z + nz * f + nx * u], cell = (x: number, z: number): number => Math.floor(z / CELL) * s.w + Math.floor(x / CELL);
    if (own.length !== 4) bad.push(`${name}: ${own.length} cells`); if (s.rooms.find((q) => q.id === o.front)?.hall) halls++; if (!bound(s, o.room)) bad.push(`${name}: somebody could copy it`);
    // closed all round, but for the two cells in front
    let wide = 0; for (const e of own) for (let d = 0; d < 4; d++) { const q = getEdge(s, e % s.w, (e / s.w) | 0, d), into = own.includes(e + DX[d] + DZ[d] * s.w), door = o.doors.includes(e) && d === o.d; if (door) wide++; if (q !== (into ? E_OPEN : door ? E_WIDE : E_WALL)) bad.push(`${name}: a side of it is ${q}`); } if (wide !== 2) bad.push(`${name}: ${wide} cells wide`);
    // one gets there and stands on the same floor, and there is only what belongs to it
    const way = flood(b, [[s.spawn.x, s.spawn.z]]), stands = (x: number, z: number): boolean => { const X = Math.floor(x / CELL), Z = Math.floor(z / CELL), k = SUB / CELL; return way[(Z * s.w + X) * SUB * SUB + Math.floor(z * k - Z * SUB) * SUB + Math.floor(x * k - X * SUB)] === 2; };
    for (const f of [1.7, 2.1, 2.5, 2.9]) for (const u of [-0.5, -0.1, 0.1, 0.5]) { const [x, z] = at(f, u); if (!stands(x, z)) bad.push(`${name}: something is in the way ${f} m in front of it`); if (Math.abs(floorAt(s, cell(x, z), x, z) - o.y) > 0.01) bad.push(`${name}: the floor is not level ${f} m in front of it`); }
    for (const p of s.props) if (!p.type.startsWith('rotor') && own.includes(cell(p.x, p.z))) bad.push(`${name}: there is a ${p.type} in it`); for (const [t, n] of [['rotorfront', 1], ['rotorwing', 4], ['rotorfloor', 4], ['rotortop', 4], ['rotorwall', 16]] as const) if (s.props.filter((p) => p.type === t).length !== n) bad.push(`${name}: not ${n} times ${t}`);
    { const [x, z] = at(1.9, 0); V.compute(s, x, z, EYE, Math.atan2(nx, -nz), 0, tanV, 16 / 9); far += V.n; if (V.n < 9) bad.push(`${name}: one steps out and stands before a wall`); }
    // and shut
    for (const on of [true, false]) { seal(s, on); for (let k = 0; k < 24; k++) {
      const a = r.range(-3.14, 3.14), q = r.range(0.3, ROTOR.r - 0.25); V.compute(s, o.x + Math.sin(a) * q, o.z - Math.cos(a) * q, EYE, on ? r.range(-3.2, 3.2) : Math.atan2(nx, -nz), 0, tanV, 16 / 9); let out = 0; for (let j = 0; j < V.n; j++) if (s.room[V.list[j]] !== o.room) out++; if (on ? out : !out) { bad.push(`${name}: ${on ? 'one sees out' : 'one does not see out'}`); break; }
      if (on) { const [x, z] = at(r.range(1.5, 3), r.range(-1, 1)); V.compute(s, x, z, EYE, Math.atan2(o.x - x, -(o.z - z)), 0, tanV, 16 / 9); for (let j = 0; j < V.n; j++) if (s.room[V.list[j]] === o.room) { bad.push(`${name}: one sees in`); break; } }
    } }
  }
  // from one to the next, a half or a quarter further round
  for (const A of l) for (const B of l) for (let k = 0; k < 4; k++) {
    const a = A.s.rotor!, b = B.s.rotor!, T = round(a, b, k), name = `${A.name} -> ${B.name}`; if (Math.hypot(isoPX(T, a.x / CELL, a.z / CELL) * CELL - b.x, isoPZ(T, a.x / CELL, a.z / CELL) * CELL - b.z) > 1e-6) bad.push(`${name}: another middle`); if (((a.d + T.k) & 3) !== ((b.d + k) & 3)) bad.push(`${name}: not ${k} quarters`); if (T.ty !== b.y - a.y) bad.push(`${name}: another height`);
    for (const e of A.s.room.keys()) if (A.s.open[e] && A.s.room[e] === a.room) { const q = isoCZ(T, e % A.s.w, (e / A.s.w) | 0) * B.s.w + isoCX(T, e % A.s.w, (e / A.s.w) | 0); if (B.s.room[q] !== b.room || A.s.fMat[e] !== B.s.fMat[q] || A.s.wMat[e] !== B.s.wMat[q] || A.s.cMat[e] !== B.s.cMat[q] || A.s.ceilH[e] - A.s.floorH[e] !== B.s.ceilH[q] - B.s.floorH[q] || A.s.tilt[e] || A.s.wet[e] || A.s.dye[e]) { bad.push(`${name}: another drum`); break; } }
  }
}
console.log(`${places} places, ${halls} of them with a hall behind it, one looks at ${(far / places).toFixed(0)} cells`); for (const b of bad.slice(0, 40)) console.log('  ' + b);
console.log(bad.length ? `rotor: ${bad.length} FAILED` : 'rotor: ok'); process.exit(bad.length ? 1 : 0);
