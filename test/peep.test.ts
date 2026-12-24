// The eyes in doors: one can stand in front of them, a door and the wall around it can be built somewhere else, whoever stands in front of
// it cannot tell which one it is, and what they saw through it is a room and not a wall.
import { cutDoor, makeSheet, RETRIES } from '../src/gen/make.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { finishSheet } from '../src/build/build.ts';
import { matches } from '../src/world/match.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { SUB, flood } from '../src/world/flood.ts';
import { CELL, EYE, isFull, isOpen } from '../src/world/sheet.ts';
import { DX, DZ, isoPX, isoPZ } from '../src/core/iso.ts';
import { NEXT, holes } from '../src/game/peep.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), N = +(process.env.N ?? BIOMES.length * 6), bad: string[] = [], deep: number[] = [];
let doors = 0, stood = 0, cut = 0, views = 0, failed = 0, places = 0, has = 0;
for (let i = part; i < N; i += parts) {
  const biome = i % BIOMES.length, s = makeSheet({ seed: 8000 + i, biome, exits: 3, weird: 0.5 }), b = finishSheet(s, 0), way = flood(b, [[s.spawn.x, s.spawn.z]]), name = `${BIOMES[biome].name} ${8000 + i}`, l = holes(s); places++; if (l.length) has++;
  const stands = (x: number, z: number): boolean => { const X = Math.floor(x / CELL), Z = Math.floor(z / CELL), k = SUB / CELL; return way[(Z * s.w + X) * SUB * SUB + Math.floor(z * k - Z * SUB) * SUB + Math.floor(x * k - X * SUB)] === 2; };
  for (const h of l.filter((_, k) => k % Math.ceil(l.length / 3) === 0)) {
    doors++; const x = h.x + h.nx * NEXT, z = h.z + h.nz * NEXT, yaw = Math.atan2(-h.nx, h.nz); const y = h.y - s.floorH[Math.floor(z / CELL) * s.w + Math.floor(x / CELL)] / 100; if (y < 0.8 || y > 1.75) bad.push(`${name}: an eye ${y.toFixed(2)} m high`); if (stands(x, z)) stood++;
    const kin = cutDoor(s, 77, x, z, yaw); if (!kin.length) continue; cut++; const to = (biome + 1 + (doors % (BIOMES.length - 1))) % BIOMES.length; let q; try { q = makeSheet({ seed: 9000 + i * 5 + doors, biome: to, exits: 3, weird: 0.5, kin }); } catch { failed++; continue; } finishSheet(q, 0);
    const k = q.kins.find((o) => o.lead && o.target === 77); if (!k) { failed++; continue; }
    for (const [u, v, w] of [[0, 0, 0], [0.05, 0.04, 0.05], [-0.08, 0.02, -0.1], [0.04, 0.06, 0], [0, -0.04, 0.1]]) { V.compute(s, x + h.nx * v + h.nz * u, z + h.nz * v - h.nx * u, EYE + h.y - 1.5, yaw + w, -0.1, tanV, 16 / 9); views++; if (!matches(V, s, q, k.T)) { bad.push(`${name}: the other door is not the same one`); break; } }
    const X = isoPX(k.T, h.x / CELL, h.z / CELL) * CELL, Z = isoPZ(k.T, h.x / CELL, h.z / CELL) * CELL, o = holes(q).find((e) => Math.hypot(e.x - X, e.z - Z) < 0.02); if (!o) { bad.push(`${name}: the door has no eye any more`); continue; } if (Math.abs(o.y - h.y - (k.T.ty ?? 0) / 100) > 0.005) bad.push(`${name}: the eye is not as high`);
    let cx = Math.floor((o.x + o.nx * 0.2) / CELL), cz = Math.floor((o.z + o.nz * 0.2) / CELL), n = 1; const d = Math.abs(o.nx) > 0.5 ? (o.nx > 0 ? 1 : 3) : o.nz > 0 ? 2 : 0; while (n < 20 && !isFull(q, cx, cz, d) && isOpen(q, cx + DX[d], cz + DZ[d])) { cx += DX[d]; cz += DZ[d]; n++; } deep.push(n * CELL);
  }
}
deep.sort((a, b) => a - b); const shallow = deep.filter((d) => d < 2.5).length; console.log(`${places} places, ${has} have one, ${doors} doors looked at, one can stand in front of ${stood}, ${cut} can be built somewhere else, ${failed} times it did not work out, ${views} views compared, ${Object.values(RETRIES).reduce((a, b) => a + b, 0)} retries. Behind them it is ${deep.length ? [0, deep.length >> 2, deep.length >> 1, deep.length - 1].map((q) => deep[q].toFixed(1)).join(' / ') : '-'} m deep, ${shallow} times less than 2.5 m`);
if (stood < doors * 0.9) bad.push('nobody can stand in front of many of them'); if (cut < doors * 0.6) bad.push('too few of them can be built somewhere else'); if (failed > cut * 0.1) bad.push('it often does not work out'); if (shallow > deep.length * 0.25) bad.push('there is often a wall right behind them');
for (const t of [...new Set(bad)].slice(0, 12)) console.log('  ' + t); console.log('peep: ' + (bad.length ? 'FAILED' : 'ok')); if (bad.length) process.exit(1);
