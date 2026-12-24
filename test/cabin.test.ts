// The lift that goes: whatever place it is in, with its doors shut its cabin is the same one, down to what its mirror shows. There is a way to it, and nothing in front of it.
import { bound, makeSheet, SheetSpec } from '../src/gen/make.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { across, cabinStyle, inFront, shut } from '../src/gen/cabin.ts';
import { finishSheet } from '../src/build/build.ts';
import { matches } from '../src/world/match.ts';
import { SUB, flood } from '../src/world/flood.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { CELL, EYE, Sheet, floorAt, getEdge, twin } from '../src/world/sheet.ts';
import { DX, DZ } from '../src/core/iso.ts';
import { RNG } from '../src/core/rng.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const V = new VisibleSet(), tanV = Math.tan((29 * Math.PI) / 180), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), bad: string[] = [], N = +(process.env.N ?? BIOMES.length * 2);
let views = 0, sizes = 0, lit = 0, places = 0;
for (let i = part; i < N; i += parts) {
  const r = new RNG(15000 + i), cabin = { ...cabinStyle(r), side: i % 2 ? 1 : -1 }, l: { s: Sheet; b: ReturnType<typeof finishSheet>; name: string }[] = [];
  for (let k = 0; k < 3; k++) { const biome = k ? r.int(BIOMES.length) : i % BIOMES.length, spec: SheetSpec = { seed: 52000 + i * 10 + k, biome, exits: 2 + (k & 1), weird: k === 1 ? 0.9 : 0.5, cabin, ...(k === 2 ? { twins: 2 } : {}) }, s = makeSheet(spec); l.push({ s, b: finishSheet(s, 0), name: `${i} (${BIOMES[biome].name} ${spec.seed})` }); }
  for (const { s, b, name } of l) {
    const c = s.cabin; places++; if (!c) { bad.push(`${name}: no lift`); continue; } const own = [...s.room.keys()].filter((e) => s.open[e] && s.room[e] === c.room), nx = DX[c.d], nz = DZ[c.d], front = inFront(s, c), way = flood(b, [[s.spawn.x, s.spawn.z]]), stands = (x: number, z: number): boolean => { const X = Math.floor(x / CELL), Z = Math.floor(z / CELL), k = SUB / CELL; return way[(Z * s.w + X) * SUB * SUB + Math.floor(z * k - Z * SUB) * SUB + Math.floor(x * k - X * SUB)] === 2; }; if (own.length !== 4) bad.push(`${name}: ${own.length} cells`);
    // one way in, and one gets there, however it stands
    let ways = 0; for (const e of own) for (let d = 0; d < 4; d++) { const o = getEdge(s, e % s.w, (e / s.w) | 0, d), into = s.room[e + DX[d] + DZ[d] * s.w] === c.room; if (o !== (into ? 0 : 1)) ways++; } if (ways !== 1 || getEdge(s, c.door % s.w, (c.door / s.w) | 0, c.d) !== 2) bad.push(`${name}: ${ways} ways in`);
    for (const f of [-1.7, -1.1, -0.5, -0.1, 0.1, 0.5, 1.1, 1.7]) for (const u of f < 0.2 ? [0.1, -0.1] : [0.1, -0.1, 0.3, -0.3]) if (!stands(c.x + nx * f - nz * u, c.z + nz * f + nx * u)) bad.push(`${name}: something is in the way ${f} m in front of it`);
    const f0 = floorAt(s, c.door, c.x - nx * 0.6, c.z - nz * 0.6); for (const f of [0.3, 1, 1.7, 2.2]) if (Math.abs(floorAt(s, front + (f > 1.2 ? nx + nz * s.w : 0), c.x + nx * f, c.z + nz * f) - f0) > 0.01) bad.push(`${name}: the floor is not level ${f} m in front of it`);
    if (!bound(s, c.room) || !bound(s, s.room[front])) bad.push(`${name}: somebody could copy it`); if (!s.props.some((p) => p.type === 'mirror' && s.room[Math.floor((p.z - nz * 0.3) / CELL) * s.w + Math.floor((p.x - nx * 0.3) / CELL)] === c.room) && !s.props.some((p) => p.type === 'mirror' && Math.hypot(p.x - c.mx, p.z - c.mz) < 1.3)) bad.push(`${name}: no mirror`);
    lit += s.tags.film === 4 ? 1 : 0; sizes += [...s.room].filter((e, j) => s.open[j] && e === s.room[front]).length;
    // the doors are shut: nobody sees in or out
    shut(s, true); for (let k = 0; k < 24; k++) {
      const a = r.range(-0.8, 0.8), q = r.range(-0.8, 0.8); V.compute(s, c.mx + a, c.mz + q, EYE, r.range(-3.2, 3.2), r.range(-0.6, 0.6), tanV, 16 / 9); for (let j = 0; j < V.n; j++) if (s.room[V.list[j]] !== c.room) { bad.push(`${name}: one sees out`); break; }
      const f = r.range(0.4, 3), u = r.range(-1, 1), x = c.x + nx * f - nz * u, z = c.z + nz * f + nx * u; V.compute(s, x, z, EYE, Math.atan2(c.x - x, -(c.z - z)), 0, tanV, 16 / 9); for (let j = 0; j < V.n; j++) if (s.room[V.list[j]] === c.room) { bad.push(`${name}: one sees in`); break; }
    }
  }
  // from one to the next
  for (const A of l) for (const B of l) { if (A === B || !A.s.cabin || !B.s.cabin) continue; const a = A.s.cabin, T = across(a, B.s.cabin);
    for (const e of A.s.room.keys()) if (A.s.open[e] && A.s.room[e] === a.room && twin(A.s, B.s, T, e) < 0) bad.push(`${A.name} -> ${B.name}: another cabin`); // all of it, because all of it is in the mirror
    for (let k = 0; k < 40; k++) { const x = a.mx + r.range(-0.85, 0.85), z = a.mz + r.range(-0.85, 0.85); V.compute(A.s, x, z, EYE, r.range(-3.2, 3.2), r.range(-1.2, 1.2), tanV, 16 / 9); views++; if (!matches(V, A.s, B.s, T)) bad.push(`${A.name} -> ${B.name}: it looks different`); } }
}
console.log(`${places} places, ${views} views, the room in front has ${(sizes / places).toFixed(0)} cells, light falls out of ${lit}`); for (const b of bad.slice(0, 40)) console.log('  ' + b);
console.log(bad.length ? `cabin: ${bad.length} FAILED` : 'cabin: ok'); process.exit(bad.length ? 1 : 0);
