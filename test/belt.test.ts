// The lift that does not stop (game/belt.ts, gen/stops.ts, world/belt.ts): is there one in every area that one can get to and away from, does one floor fit onto the next, and what can somebody do in it who does not do what one should? Without a picture: test/belt.mjs looks at that.
import { makeSheet } from '../src/gen/make.ts';
import { STOPPED } from '../src/gen/stops.ts';
import { finishSheet } from '../src/build/build.ts';
import { IDENT, Iso, isoInv, isoMul, isoPX, isoPZ, rotVX, rotVZ } from '../src/core/iso.ts';
import { wrapPi } from '../src/core/math.ts';
import { RNG } from '../src/core/rng.ts';
import { Belt } from '../src/game/belt.ts';
import type { Game } from '../src/game/game.ts';
import type { Place } from '../src/game/world.ts';
import { Input, Player } from '../src/game/player.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { BACK, FRONT, SHAFT, SPACE, WIDE, above, below, fromBelt, inBelt, nearest } from '../src/world/belt.ts';
import { flood } from '../src/world/flood.ts';
import { BIOMES, HOTEL, LOBBY, METRO, NIGHT, OFFICE, POOLS } from '../src/gen/biomes.ts';
import { CELL } from '../src/world/sheet.ts';

const NO: Input = { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 }, tanV = Math.tan((30.5 * Math.PI) / 180), aspect = 16 / 9, say = !!process.env.V, [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number); let bad = 0;
const ok = (c: unknown, t: string): void => { if (!c) { bad++; console.log('FAIL ' + t); } }, flag = globalThis as unknown as { NOBAKE?: number };
const make = (biome: number, seed: number) => makeSheet({ seed, biome, exits: 2, weird: 0.5, belt: 4 });

{ // every area has one. Whoever stands in front of it can get away again, by all ways, and right up to both of them
  flag.NOBAKE = 1; ok(STOPPED.length === BIOMES.length, `only ${STOPPED.length} areas have one`); const all: ReturnType<typeof make>[] = [];
  for (const biome of STOPPED) for (let i = 0; i < 4; i++) { if ((biome * 4 + i) % parts !== part) continue; const s = make(biome, 300 + i * 977 + biome), b = finishSheet(s, 0), B = s.belt!, name = `${BIOMES[biome].name} ${i}`; all.push(s);
    const way = flood(b, [fromBelt(B, 0, -0.8)]), at = (u: number, v: number): number => { const [x, z] = fromBelt(B, u, v), X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return way[(Z * s.w + X) * 36 + Math.floor((z / CELL - Z) * 6) * 6 + Math.floor((x / CELL - X) * 6)]; };
    s.hinges.forEach((h, j) => ok(h.cells.some((c) => { for (let e = 0; e < 36; e++) if (way[c * 36 + e] === 2) return true; return false; }), `${name}: way out ${j} cannot be reached`)); for (const e of [-1, 1]) ok(at(e * SHAFT, -0.5) === 2, `${name}: something stands in front of it, ${e}`); }
  for (const a of all) for (const b of all) { const A = a.belt!, B = b.belt!, T = above(A, B, CELL), D = below(B, A, CELL); let off = 0; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [-0.6, 0.6]]) { const [x, z] = fromBelt(A, u, v), [X, Z] = fromBelt(B, u, v); off = Math.max(off, Math.hypot(isoPX(T, x / CELL, z / CELL) * CELL - X, isoPZ(T, x / CELL, z / CELL) * CELL - Z)); } const I = isoMul(D, T); ok(off < 1e-6 && Math.abs(T.ty! + A.high * 100) < 1e-6 && !I.k && !I.tx && !I.tz && !I.ty, `one does not stand on the other: ${off} ${T.ty} ${A.high} ${JSON.stringify(I)}`); }
  flag.NOBAKE = 0;
}

/** a few of them, somebody in the first, and as much of the game as that needs */
function ride(areas: number[], seed: number) {
  const at = areas.map((biome, i) => { const s = make(biome, seed + i); return { id: i + 1, g: { b: finishSheet(s, 0) }, s, spec: { biome }, free: IDENT, visited: !i, used: 0 }; }), P = new Player(), off: number[][] = [], jumps: string[] = [];
  const G = { cur: at[0], P, time: 0, vis: new VisibleSet(), tanV, aspect, W: { places: new Map(at.map((p) => [p.id, p])) }, lampsOf: () => [0, 0, 0, 0, 0, 0], off: (a: { id: number }, b: { id: number }, n: number): void => { off.push([a.id, b.id, n]); }, wait: (): void => {}, others: { light: () => [1, 1, 1], list: [], you: () => ({ x: P.x, y: P.y, z: P.z, yaw: P.yaw, size: 1, phase: 0, step: 0, nod: 0, veil: 1, light: [1, 1, 1], on: 1 }) }, lift: { folk: () => [] },
    get cell(): number { return Math.floor(P.z / CELL) * G.cur.s.w + Math.floor(P.x / CELL); }, see(): void { G.vis.compute(G.cur.s, P.x, P.z, P.eye, P.yaw, P.pitch, tanV, aspect); },
    swap(b: (typeof at)[0], T: Iso): void {
      const x = isoPX(T, P.x / CELL, P.z / CELL) * CELL, z = isoPZ(T, P.x / CELL, P.z / CELL) * CELL, vx = rotVX(T.k, P.vx, P.vz), vz = rotVZ(T.k, P.vx, P.vz), a = G.cur, was = glow(); P.x = x; P.z = z; P.vx = vx; P.vz = vz; P.y += (T.ty ?? 0) / 100; P.eyeY += (T.ty ?? 0) / 100; P.yaw = wrapPi(P.yaw + (T.k * Math.PI) / 2); b.free = isoMul(a.free, isoInv(T)); G.cur = b; b.visited = true; L.next(a as unknown as Place, b as unknown as Place, T); G.see();
      const now = glow(), d = Math.max(...was.map((q, i) => Math.abs(q - now[i]))); if (d > 1e-5) jumps.push(`${a.id} -> ${b.id}: ${d.toFixed(5)}`); // it is as bright in there as before
    } };
  const L = new Belt(G as unknown as Game, seed), R = L.riders, face = (): number => (G.cur.s.belt!.d * Math.PI) / 2, uv = (): [number, number] => inBelt(G.cur.s.belt!, P.x, P.z);
  /** the light in the cabin they are in: what comes in from both floors, in the order of the two */
  function glow(): number[] { const g = G.cur.g as never, m = L.moves(g)!, i = (L as unknown as { cabs(g: never): { l: { i: number; k: number; n: number; j: number }[] } }).cabs(g).l.find((c) => c.k === L.aboard && c.j < 0 && c.n === (L.cabin & 1))!.i, c = (m.get(i) as { cab: { at: number[]; even: number[]; sky: Float32Array } }).cab, h = c.sky.length / 2; return [...c.even, ...(c.at[2] > 0 ? [...c.sky] : [...c.sky.subarray(h), ...c.sky.subarray(0, h)])]; }
  const step = (i: Partial<Input> = {}, dt = 1 / 60): void => { L.haul(dt); P.update(G.cur.g.b as Parameters<Player['update']>[0], { ...NO, ...i }, dt, null); L.ride(); G.see(); P.round = []; L.ready = (at as unknown as Place[]).filter((p) => !p.visited && p !== (G.cur as unknown as Place)); L.update(dt); G.time += dt; };
  const run = (sec: number, i: Partial<Input> | (() => Partial<Input>) = {}, stop: () => boolean = () => false): number => { let t = 0; for (; t < sec && !stop(); t += 1 / 60) step(typeof i === 'function' ? i() : i); return t; }, put = (u: number, v: number, yaw = Math.PI): void => { const [x, z] = fromBelt(G.cur.s.belt!, u, v); P.place(x, z, face() + yaw, 0, 0); P.vx = P.vz = P.vy = 0; G.see(); };
  /** they are in front of one of the two, wait until it is level, and get in */
  const board = (k: 1 | 2): number => { put(k === 1 ? SHAFT : -SHAFT, -0.55); let go = false; const t = run(25, () => { const y = nearest(L.at(k, 0), 0)[1]; go ||= k === 1 ? y > -0.2 && y < 0 : y < 0.2 && y > 0; return { fwd: go ? 1 : 0 }; }, () => uv()[1] > 0.5); return t; };
  return { at, P, L, R, G, off, jumps, run, step, put, board, uv, face };
}
/** what is wrong with where they are: in a wall, or on nothing */
function wrong(q: ReturnType<typeof ride>): string {
  const [u, v] = q.uv(), { P, L } = q, r = 0.25 - 0.03, side = u > 0 ? SHAFT : -SHAFT; if (v < -0.2 + 1e-3) return Math.abs(P.y) > 0.35 && P.grounded ? `they stand at ${P.y.toFixed(2)}` : '';
  if (Math.abs(u - side) > WIDE - r + (v < FRONT ? 0.1 : 0)) return 'they are in the wall beside it'; if (v > BACK - r) return 'they are in the wall behind it'; if (v > 0.35) { const y = nearest(L.at(u > 0 ? 1 : 2, 0), P.y)[1]; if (Math.abs(y - P.y) > 0.02) return `they are ${(P.y - y).toFixed(2)} above the floor of it`; } return '';
}

if (part === 0) { // up and down, and out again on every floor
  for (const k of [1, 2] as const) {
    const q = ride([LOBBY, HOTEL, OFFICE, METRO], 40 + k), { L, P, G } = q, t = q.board(k); ok(L.aboard === k && t < 12, `they do not get in: ${t.toFixed(1)} s`); const seen = new Set<number>(); let off = 0; q.run(60, () => { P.yaw = q.face(); seen.add(G.cur.id); off = Math.max(off, Math.abs(P.y - L.at(k, L.cabin))); return {}; }, () => L.run > 5); ok(L.run > 5 && seen.size === 4, `${L.run} floors, ${seen.size} of 4 places`); ok(off < 0.02, `they do not stand on its floor: ${off.toFixed(3)}`); ok(!q.jumps.length, `the light in there changes: ${q.jumps}`); if (say) console.log(`in after ${t.toFixed(1)} s, ${L.run} floors`);
    for (let i = 0; i < 4; i++) { q.run(12, () => { P.yaw = q.face(); return {}; }, () => { const y = P.y; return k === 1 ? y > -0.3 && y < -0.1 : y < 0.28 && y > 0.1; }); const n = q.off.length; q.run(1.6, () => { P.yaw = q.face(); return { fwd: 1 }; }); ok(!L.aboard && q.uv()[1] < -0.3 && Math.abs(P.y) < 0.01 && q.off.length > n, `they do not get out: ${q.uv().map((x) => x.toFixed(2))} ${P.y.toFixed(2)}`); if (say) console.log(`out: ${JSON.stringify(q.off.at(-1))}`); const t = q.board(k); ok(L.aboard === k, `they do not get in again: ${t.toFixed(1)} s`); q.run(9 + i * 3, () => { P.yaw = q.face(); return {}; }); }
  }
}
if (part === 1 % parts) { // whoever pushes and turns at random, for some minutes, is never anywhere one cannot be
  const q = ride([POOLS, LOBBY, NIGHT], 60), r = new RNG(5), { P, L } = q; let last = '', n = 0; for (let i = 0; i < 240; i++) { const k = r.chance(0.5) ? 1 : 2, u = (k === 1 ? SHAFT : -SHAFT) + r.range(-0.55, 0.55); if (!L.aboard || r.chance(0.04)) { if (L.aboard) { q.run(9, () => { P.yaw = q.face(); return { fwd: 1 }; }, () => !L.aboard); } if (r.chance(0.6)) q.board(k); else q.put(u, r.range(-0.9, -0.3), Math.PI + r.range(-0.6, 0.6)); } const go = { fwd: r.pick([1, 1, 0, -1]), side: r.pick([0, 0, 1, -1]), run: r.chance(0.3) }, turn = r.range(-1.5, 1.5); q.run(r.range(0.3, 3.4), () => { const w = wrong(q); if (w && w !== last) { n++; ok(n > 6, `${w}: ${q.uv().map((x) => x.toFixed(2))}, y ${P.y.toFixed(2)}, step ${i}, ${JSON.stringify(go)}`); } last = w; P.yaw += turn / 60; return go; }); } ok(L.met.in > 25 && L.met.floors > 12, `it was hardly used: ${JSON.stringify(L.met)}`); ok(!q.jumps.length, `the light in there changes: ${q.jumps}`); if (say) console.log(JSON.stringify(L.met));
}
type Inner = { due: number; skip: number; stood: number; row: { k: 1 | 2; n: number }[]; who: { p: unknown; k: 1 | 2; n: number; u: number; v: number } | null; view(u: number, v: number, y: number, up?: number): boolean; rise(p: unknown): number | null; under(q: unknown): number; update(dt: number): void };
/** nobody comes or goes while they are looked at. Returns when that happened */
function watched(q: ReturnType<typeof ride>): string[] {
  const R = q.R as unknown as Inner, l: string[] = [], back = R.update.bind(R), G = q.G, sees = (k: 1 | 2, n: number): boolean => [0.1, 0.6, 1.1, 1.6].some((y) => R.view(k === 1 ? SHAFT : -SHAFT, 0.56, q.L.at(k, n) + y)), waits = (w: NonNullable<Inner['who']>): boolean => { const e = R.rise(w.p); return e !== null && [0.1, 0.6, 1.1, 1.6].some((y) => R.view(w.u, w.v, e + R.under(w) + y, e)); }; let row = '', who: Inner['who'] = null, seen = false, saw = new Set<string>();
  R.update = (dt) => { back(dt); const now = R.row.map((q) => `${q.k}:${q.n}`), was = row ? row.split(',') : []; for (const e of [...now.filter((x) => !was.includes(x)), ...was.filter((x) => !now.includes(x))]) { const [k, n] = e.split(':').map(Number); if (sees(k as 1 | 2, n)) l.push(`${G.time.toFixed(1)} s: ${now.includes(e) ? 'there' : 'gone'} in ${e}, y ${q.L.at(k as 1 | 2, n).toFixed(2)}`); } row = now.join(); if (R.who !== who) { if (R.who && waits(R.who)) l.push(`${G.time.toFixed(1)} s: somebody is there who was not, y ${R.rise(R.who.p)}`); if (who && seen && !R.who && saw.size) l.push(`${G.time.toFixed(1)} s: somebody is gone`); who = R.who; } seen = !!who && waits(who); saw = new Set(seen ? ['1'] : []); };
  return l;
}
if (part === 2 % parts) { // the same one again, in the next cabin, and in the one after that. Nobody else gets into any of them
  for (const seed of [80, 83]) { const q = ride([HOTEL, LOBBY], seed), R = q.R as unknown as Inner, l = watched(q); q.put(0.2, -2.4); R.due = 0; const t = q.run(20, {}, () => R.row.length > 0), k = R.row[0]?.k ?? 1; ok(R.row.length === 3, `nobody comes: ${t.toFixed(1)} s`); let into = 0; q.run(60, () => { q.P.yaw = q.face() + Math.PI; return {}; }, () => !R.row.length); ok(q.R.met.again > 3 && q.R.met.look > 0.8, `they are hardly seen: ${JSON.stringify(q.R.met)}`); ok(!l.length, `they come or go while somebody looks: ${l}`);
    q.R.met.again = 0; q.put(k === 1 ? SHAFT : -SHAFT, -0.6); R.due = 0; q.run(20, {}, () => R.row.length > 0); const e = R.row[0]?.k ?? 1; q.put(e === 1 ? SHAFT : -SHAFT, -0.45); const mine = new Set(R.row.map((x) => x.n)); q.run(24, { fwd: 1 }, () => { if (q.L.aboard && mine.has(q.L.cabin)) into++; return !R.row.length || !!q.L.aboard; }); ok(!into, 'they have got in where somebody is'); if (say) console.log(`${JSON.stringify(q.R.met)}, got into ${q.L.aboard ? q.L.cabin : 'none'}, not ${[...mine]}`); }
}
if (part === 3 % parts) { // somebody who takes the other side, floor after floor, and they themselves, who have stayed in it
  for (const k of [1, 2] as const) {
    const q = ride([LOBBY, HOTEL, OFFICE, NIGHT, METRO], 90 + k), R = q.R as unknown as Inner, l = watched(q); q.board(k); let times = 0, was: unknown = null; const t = q.run(170, () => { q.P.yaw = q.face() + (k === 1 ? -0.35 : 0.35); if (!R.who) R.due = 0; R.skip = 0; if (R.who && R.who !== was) times++; was = R.who; return {}; }, () => q.R.met.times > 2 && !R.who); ok(q.R.met.times > 2, `they have been there ${q.R.met.times} of ${times} times`); ok(!l.length, `they come or go while somebody looks: ${l}`); if (say) console.log(`${k}: ${t.toFixed(0)} s, ${JSON.stringify(q.R.met)}, ${times} times`);
    R.due = 0; q.run(12, () => { q.P.yaw = q.face(); return {}; }, () => { const y = q.P.y; return k === 1 ? y > -0.3 && y < -0.1 : y < 0.28 && y > 0.1; }); q.run(1.5, () => { q.P.yaw = q.face(); return { fwd: 1 }; }, () => q.uv()[1] < -1.9); q.run(30, () => { const [x, z] = fromBelt(q.G.cur.s.belt!, k === 1 ? SHAFT : -SHAFT, 0.4); q.P.yaw = Math.atan2(x - q.P.x, q.P.z - z); q.P.pitch = -0.1; return {}; }, () => q.R.met.you > 3); ok(q.R.met.you > 3, `they have not stayed in it: ${JSON.stringify(q.R.met)}, out at ${q.uv().map((x) => x.toFixed(2))}`); ok(!l.length, `they come or go while somebody looks: ${l}`);
  }
}
console.log(bad ? `belt: ${bad} FAILED` : 'belt: ok'); if (bad) process.exitCode = 1;
