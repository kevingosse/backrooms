// The deep end (world/plunge.ts, gen/plunge.ts, build/bake.ts): is there one in every area, can one walk in and out again, is it the same one everywhere down to its light, and what is it like to go in? Without a picture: test/plunge.mjs looks at that.
import { bake } from '../src/build/bake.ts';
import { finishSheet } from '../src/build/build.ts';
import { ATLAS_W, buildMesh } from '../src/build/mesher.ts';
import { isoCX, isoCZ, isoPX, isoPZ } from '../src/core/iso.ts';
import { hashInts } from '../src/core/rng.ts';
import { Input, Player } from '../src/game/player.ts';
import { BIOMES, WEATHER } from '../src/gen/biomes.ts';
import { entryFrom, makeSheet } from '../src/gen/make.ts';
import { DIPS, level } from '../src/gen/plunge.ts';
import { flood, reached } from '../src/world/flood.ts';
import { DEEP, FRONT, LONG, Plunge, RING, RISE, STEPS, WIDE, along, between, boxOf, cellOf, depth, pointOf, within } from '../src/world/plunge.ts';
import { CELL, Sheet, WATER, computeDescriptors, floorAt } from '../src/world/sheet.ts';

const say = !!process.env.V, [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), flag = globalThis as unknown as { NOBAKE?: number }; let bad = 0;
const ok = (c: unknown, t: string): void => { if (!c) { bad++; console.log('FAIL ' + t); } };
const doors = [0, 4, 9].flatMap((biome) => { const s = makeSheet({ seed: 77 + biome, biome, exits: 3, weird: 0.3 }); return s.hinges.filter((h) => h.innerOpen).map((h) => entryFrom(s, h)); });
/** the same as the game does when a place cannot be laid out: with another number, five times at most */
let again = 0; function make(biome: number, seed: number, entry?: ReturnType<typeof entryFrom>): Sheet | null {
  for (let i = 0; i < 5; i++) try { return makeSheet({ seed: i ? hashInts(seed, i, 41) : seed, biome, exits: 2, weird: 0.5, plunge: true, entry }); } catch (e) { again++; if (say) console.log(`${BIOMES[biome].name} ${seed}, again: ${(e as Error).message}`); } return null;
}
/** a number as a word: never one word here and another one there because it lies right between two of them */
const word = (v: number, n: number): string => ((Math.floor(v * 10 ** n + 0.5113) + 0) / 10 ** n + 0).toFixed(n);
/** what is in it, and where: the same words for all of them, or it is not the same pool */
const inside = (s: Sheet, P: Plunge): string[] => s.props.filter((p) => within(P, p.x, p.z, 0.02) && p.y < 0.5).map((p) => { const [a, b] = along(P, p.x, p.z); return `${p.type} ${word(a, 3)} ${word(b, 3)} ${word(p.y, 2)} ${(((p.yaw - P.d * 90) % 360) + 360) % 360} ${p.id}`; }).sort();

{ // in every area: is it all there, and does one get down to the bottom and out again?
  flag.NOBAKE = 1; let n = 0, first: { s: Sheet; P: Plunge; l: string[] } | null = null; ok(DIPS.length === BIOMES.length - 1 && !DIPS.includes(WEATHER), `${DIPS.length} areas have one`);
  { const s = make(1, 4242)!, P = s.plunge!; first = { s, P, l: inside(s, P) }; ok(first.l.length >= 13, `there are only ${first.l.length} things in it: ${first.l}`); }
  for (const biome of DIPS) for (let i = 0; i < 4; i++) {
    if ((biome * 4 + i) % parts !== part) continue; const name = `${BIOMES[biome].name} ${i}`, s = make(biome, 700 + i * 977 + biome * 31, i ? doors[(i + biome) % doors.length] : undefined); if (!s) { ok(false, `${name}: there is none`); continue; } n++;
    const b = finishSheet(s, 0), P = s.plunge!, H = s.rooms.find((q) => q.id === P.hall)!, at = (c: number): [number, number] => [((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL]; ok(H.hall && level(H.hall) && !H.hall.water, `${name}: it is in the wrong kind of room, ${H.hall?.kind}`);
    for (let a = -FRONT; a < LONG + RING; a++) for (let e = -RING; e < WIDE + RING; e++) { const [x, z] = cellOf(P, a, e), c = z * s.w + x; if (a >= 0 && e >= 0 && a < LONG && e < WIDE) ok(s.open[c] && s.room[c] === P.room && s.floorH[c] === -RISE * Math.min(STEPS, a + 1) && !!s.tilt[c] === a < STEPS && s.wet[c] === 255 && s.ceilH[c] === H.ceil, `${name}: ${a},${e} is not as it should be`); else ok(s.open[c] && s.room[c] === P.hall && !s.floorH[c] && !s.tilt[c] && !s.wet[c], `${name}: one cannot walk round it at ${a},${e}`); }
    // everywhere the same things in the same places, and nothing else
    const l = inside(s, P); ok(l.join() === first.l.join(), `${name}: this is another one: ${l.filter((q) => !first!.l.includes(q)).slice(0, 3)} instead of ${first.l.filter((q) => !l.includes(q)).slice(0, 3)}`); for (const p of s.props) if (p.y > 0.5 && p.y < 1.9 && within(P, p.x, p.z, -0.2)) ok(false, `${name}: there is a ${p.type} over the water, ${p.y.toFixed(1)} m up`);
    const lamps = s.props.filter((p) => p.p.on === 1 && p.y > 1.9 && within(P, p.x, p.z)).length; ok(lamps > 1 || !H.light || H.light.type === 'none' || H.light.px * H.light.pz > 30, `${name}: only ${lamps} of its lamps hang over the water`);
    { const T = between(first.P, P); let off = ''; for (let a = 0; a < LONG; a++) for (let e = 0; e < WIDE; e++) { const [x, z] = cellOf(first.P, a, e), [u, v] = cellOf(P, a, e); if (isoCX(T, x, z) !== u || isoCZ(T, x, z) !== v) off ||= `${a},${e}`; } const [x, z] = pointOf(first.P, 3.3, 5.1), [u, v] = pointOf(P, 3.3, 5.1); ok(!off && Math.abs(isoPX(T, x / CELL, z / CELL) * CELL - u) < 1e-6 && Math.abs(isoPZ(T, x / CELL, z / CELL) * CELL - v) < 1e-6, `${name}: they do not come out where they should, ${off}`); const [x0, z0, x1, z1] = boxOf(P); ok(Math.abs((x1 - x0) * (z1 - z0) - LONG * WIDE * CELL * CELL) < 1e-6 && u > x0 && u < x1 && v > z0 && v < z1, `${name}: its corners are somewhere else`); }
    // on foot: down to the bottom from every way out, and back up from there
    const low = pointOf(P, LONG - 1.4, 1.5), up = flood(b, [low]), down = flood(b, [at(s.hinges[0].cells[0])]); s.hinges.forEach((h, j) => ok(h.cells.some((c) => reached(up, s.w, ...at(c))), `${name}: nobody gets from the bottom to way out ${j}`)); ok(reached(down, s.w, ...low), `${name}: nobody gets down there`);
    let all = 0, there = 0; for (let a = 0.2; a < LONG; a += 0.4) for (let e = 0.2; e < WIDE; e += 0.4) { all++; if (reached(up, s.w, ...pointOf(P, a, e))) there++; } ok(there > all * 0.6, `${name}: only ${there} of ${all} spots in it can be reached`);
    if (i) continue;
    // what it is like. y: how high their eyes are, once for every picture
    const go = (a: number, e: number, way: number, sec: number, run: boolean): { eye: number[]; land: number; P: Player } => { const Q = new Player(), [x, z] = pointOf(P, a, e), c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL), eye: number[] = [], I: Input = { fwd: 1, side: 0, run, dyaw: 0, dpitch: 0 }; let land = 0; Q.place(x, z, ((P.d + way) * Math.PI) / 2, floorAt(s, c, x, z) / 100); Q.onLand = (v) => { land = Math.max(land, v); }; for (let k = 0; k < sec * 60; k++) { const q = Math.floor(Q.z / CELL) * s.w + Math.floor(Q.x / CELL); Q.update(b, I, 1 / 60, s.wet[q] ? WATER / 100 : null); eye.push(Q.eye); } return { eye, land, P: Q }; };
    const jump = (l: number[]): number => Math.max(...l.slice(1).map((v, k) => (Math.abs(v - WATER / 100) < 0.5 ? Math.abs(v - l[k]) : 0))), sunk = (l: number[]): number => l.findIndex((v) => v < WATER / 100) / 60;
    for (const [what, a, e, way, run, from, to, most, hard] of [['down the steps', -1, 3.5, 0, false, 2, 5, 0.02, 0.1], ['down the steps, running', -1, 3.5, 0, true, 1, 3, 0.035, 0.1], ['over the edge', 10, -0.8, 1, false, 0.6, 2.4, 0.09, 1.6], ['over the edge, running', 10, -0.8, 1, true, 0.4, 2, 0.09, 1.6]] as const) { const o = go(a, e, way, 14, run), t = sunk(o.eye); ok(t > from && t < to, `${name}: ${what}: their eyes are under water after ${t.toFixed(1)} s`); ok(jump(o.eye) < most, `${name}: ${what}: the water jumps by ${(jump(o.eye) * 100).toFixed(1)} cm`); ok(o.land < hard && o.P.grounded && Math.abs(o.P.y + (way ? depth(10) : DEEP / 100)) < 0.01, `${name}: ${what}: they arrive with ${o.land.toFixed(1)} m/s at ${o.P.y.toFixed(2)}`); }
    { const o = go(LONG - 5, 3.5, 2, 16, false); ok(o.P.eye > 1.5 && Math.abs(o.P.y) < 0.01 && jump(o.eye) < 0.02, `${name}: up the steps: they are at ${o.P.y.toFixed(2)}`); }
  }
  ok(again <= n / 4, `${again} of ${n + again} could not be laid out`); if (say) console.log(`${n} places, ${again} laid out again`); flag.NOBAKE = 0;
}
{ // the light down there must not depend on what is up there, nor on which way it is turned. Two places at a time that have as little in common as possible
  const lum = (d: Float32Array, o: number): number => d[o] * 0.3 + d[o + 1] * 0.6 + d[o + 2] * 0.1, light = (biome: number, seed: number): { P: Plunge; name: string; f: Map<string, number[]> } | null => {
    const s = make(biome, seed); if (!s) return null; const m = buildMesh(s); computeDescriptors(s); const d = (bake(s, m) as { data: Float32Array }).data, P = s.plunge!, f = new Map<string, number[]>(), n = [0, 0, 0];
    for (const q of m.faces) { const x = q.o[0] + q.u[0] / 2 + q.v[0] / 2 + q.n[0] * 0.05, z = q.o[2] + q.u[2] / 2 + q.v[2] / 2 + q.n[2] * 0.05; if (!within(P, x, z)) continue; for (const [i, j] of [[0, 0], [q.nu - 1, 0], [q.nu >> 1, q.nv >> 1], [q.nu - 1, q.nv - 1], [0, q.nv - 1]]) { for (let k = 0; k < 3; k++) n[k] = q.o[k] + (q.u[k] * i) / (q.nu - 1) + (q.v[k] * j) / (q.nv - 1) + (q.w ? (q.w[k] * i * j) / (q.nu - 1) / (q.nv - 1) : 0); if (n[1] > WATER / 100) continue; const [a, b] = along(P, n[0] + q.n[0] * 0.01, n[2] + q.n[2] * 0.01), key = `${word(a, 1)} ${word(b, 1)} ${word(n[1], 2)} ${q.key >> 2}`; f.set(key, [...(f.get(key) ?? []), lum(d, ((q.py + j) * ATLAS_W + q.px + i) * 4)]); } }
    for (const q of m.propMeshes) { const p = s.props[q.prop]; if (!within(P, p.x, p.z, 0.02) || p.y > 0.5) continue; for (let i = 0; i < q.vCount; i += 3) if (m.pv[(q.lmStart + i) * 3 + 1] < WATER / 100) f.set(`${p.type} ${p.seed} ${i}`, [lum(d, (m.vertRow * ATLAS_W + q.lmStart + i) * 4)]); } for (const l of f.values()) l.sort((a, b) => a - b); return { P, name: `${BIOMES[biome].name}, turned ${P.d}`, f };
  };
  const pairs: [number, number, number, number][] = [[1, 5, 11, 7], [7, 21, 16, 3], [4, 6, 14, 3], [10, 5, 3, 5]];
  for (const [i, [a, x, b, y]] of pairs.entries()) {
    if (i % parts !== part) continue; const A = light(a, x), B = light(b, y); ok(A && B && A.f.size > 3000, `light: there is hardly anything to compare`); if (!A || !B) continue; let n = 0, sum = 0, worst = 0, where = '', off = 0, gone = 0;
    for (const [k, l] of A.f) { const m = B.f.get(k); if (!m || m.length !== l.length) { gone++; continue; } l.forEach((v, j) => { const e = Math.abs(m[j] - v) / Math.max(0.02, v); n++; sum += e; if (e > 0.03) off++; if (e > worst) { worst = e; where = `${k}: ${v.toFixed(3)} and ${m[j].toFixed(3)}`; } }); }
    ok(!gone, `light: ${A.name} and ${B.name}: ${gone} of ${A.f.size} are only in one of them, such as ${[...A.f].filter(([k, l]) => B.f.get(k)?.length !== l.length).slice(0, 6).map(([k, l]) => `${k} (${l.length} and ${B.f.get(k)?.length ?? 0})`).join(', ')}`); ok(sum / n < 0.001 && off < n * 0.001 && worst < 0.12, `light: ${A.name} and ${B.name}: ${((100 * sum) / n).toFixed(3)} % off on average, ${off} of ${n} by more than 3 %, at most ${(100 * worst).toFixed(1)} % at ${where}`); if (say) console.log(`light: ${A.name} and ${B.name}: ${n} points, ${((100 * sum) / n).toFixed(3)} % off on average, ${off} by more than 3 %, at most ${(100 * worst).toFixed(1)} % at ${where}`);
  }
}
console.log(bad ? `plunge: ${bad} FAILED` : 'plunge: ok'); process.exit(bad ? 1 : 0);
