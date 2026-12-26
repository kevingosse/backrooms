// The ceilings one can walk on (world/upside.ts, gen/upside.ts, world/overturn.ts, build/hung.ts, build/twisted.ts, build/track.ts): can one get up there, across and down again in every area, is what should be the same upside down really the same, and where can somebody get to up there who does not do what one should? Without a picture: test/upside.mjs looks at that.
import { finishSheet } from '../src/build/build.ts';
import { hashInts, RNG } from '../src/core/rng.ts';
import { Input, Player } from '../src/game/player.ts';
import { BIOMES, HOME } from '../src/gen/biomes.ts';
import { entryFrom, makeSheet } from '../src/gen/make.ts';
import { OVER } from '../src/gen/upside.ts';
import { flood, reached } from '../src/world/flood.ts';
import { above, across, mouth, overturn, through } from '../src/world/overturn.ts';
import { CELL, Sheet } from '../src/world/sheet.ts';
import { DEEP, LONG, MID, TO, along, cellOf, facing, middle, turned, twistAt, within } from '../src/world/upside.ts';

const NO: Input = { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 }, say = !!process.env.V, [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), flag = globalThis as unknown as { NOBAKE?: number }; let bad = 0;
const ok = (c: unknown, t: string): void => { if (!c) { bad++; console.log('FAIL ' + t); } }, warned: string[] = []; console.warn = (...a: unknown[]) => { warned.push(a.join(' ')); };
type Made = { s: Sheet; b: ReturnType<typeof finishSheet> };
/** the same as the game does when a place cannot be finished: with another number, five times at most */
let again = 0; const doors = [0, 4, 9].flatMap((biome) => { const s = makeSheet({ seed: 77 + biome, biome, exits: 3, weird: 0.3 }); return s.hinges.filter((h) => h.innerOpen).map((h) => entryFrom(s, h)); });
function make(biome: number, seed: number, entry?: ReturnType<typeof entryFrom>): Made | null {
  for (let i = 0; i < 5; i++) try { const s = makeSheet({ seed: i ? hashInts(seed, i, 41) : seed, biome, exits: 2, weird: 0.5, upside: true, entry }); return { s, b: finishSheet(s, 0) }; } catch (e) { again++; if (say) console.log(`${BIOMES[biome].name} ${seed}, again: ${(e as Error).message}`); } return null;
}
const same = (a: number, b: number, d = 1e-6): boolean => Math.abs(a - b) < d;

{ // in every area: two of these corridors, whose floor and ceiling are the same, up to them on foot, and through one and across and out by the other one
  flag.NOBAKE = 1; let n = 0, single = 0, drawn = 0, steps = 0, held = 0; ok(OVER.length === BIOMES.length - 1 && !OVER.includes(HOME), `${OVER.length} areas have one`);
  for (const biome of OVER) for (let i = 0; i < 3; i++) {
    if ((biome * 3 + i) % parts !== part) continue; const name = `${BIOMES[biome].name} ${i}`, q = make(biome, 500 + i * 977 + biome * 31, i ? doors[(i + biome) % doors.length] : undefined); if (!q) { ok(false, `${name}: there is none`); continue; } n++; const { s, b } = q, u = s.upside!, H = u.ceil / 100; if (u.ways.length < 2) single++;
    const at = (c: number): [number, number] => [((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL], boxes = u.ways.map((t) => { const [x, z] = cellOf(t, 0, 0), [X, Z] = cellOf(t, LONG - 1, DEEP - 1); return [Math.min(x, X), Math.min(z, Z), Math.max(x, X), Math.max(z, Z)]; });
    if (boxes[1]) ok(boxes[0][2] < boxes[1][0] || boxes[1][2] < boxes[0][0] || boxes[0][3] < boxes[1][1] || boxes[1][3] < boxes[0][1], `${name}: they are in each other's way`); // the shader would not know which of them something is in
    for (const [k, t] of u.ways.entries()) {
      ok(t.floor + t.high === u.ceil, `${name}: what is overhead in ${k} is not level with the ceiling`); for (let a = 0; a < LONG; a++) for (let e = 0; e < DEEP; e++) { const [x, z] = cellOf(t, a, e), c = z * s.w + x; if (within(a, e)) { const [X, Z] = cellOf(t, a, DEEP - 1 - e), d = Z * s.w + X; ok(s.open[c] && s.room[c] === t.room && s.floorH[c] === t.floor && s.ceilH[c] === u.ceil && !s.tilt[c] && s.fMat[c] === s.cMat[c] && s.wMat[c] === s.wMat[d], `${name}: ${a},${e} of ${k} is not as it should be`); } else ok(s.room[c] !== t.room || !s.open[c], `${name}: ${a},${e} should not be part of ${k}`); }
      const p = turned(t, 3.1, 0.7, 5.3), o = turned(t, ...p); ok(same(o[0], 3.1) && same(o[1], 0.7) && same(o[2], 5.3) && same(p[1] - middle(t), middle(t) - 0.7) && same(along(t, p[0], p[2])[0], along(t, 3.1, 5.3)[0]), `${name}: turning it over twice is not the same as not at all: ${o}`); ok(same(Math.cos(facing(t, facing(t, 0.6))), Math.cos(0.6)) && same(Math.sin(facing(t, facing(t, 0.6))), Math.sin(0.6)), `${name}: nor is it for whoever looks at it`);
    }
    // of all that can be seen from its middle there are two, one where the other one comes to lie
    const pairs = new Map<number, typeof s.props>(); for (const p of s.props) if (p.pair !== undefined) pairs.set(p.pair, [...(pairs.get(p.pair) ?? []), p]); for (const [, l] of pairs) { const [p, o] = l, t = twistAt(u, p.x, p.z) ?? u.ways.find((t) => { const [a, e] = along(t, p.x, p.z); return a > -0.5 && e > -0.5 && a < LONG + 0.5 && e < DEEP + 0.5; }), w = t && o && turned(t, p.x, p.y, p.z); ok(w && l.length === 2 && p.type === o.type && !!p.p.qr !== !!o.p.qr && same(w[0], o.x, 0.011) && same(w[1], o.y, 0.011) && same(w[2], o.z, 0.011), `${name}: a ${p.type} without another one`); } ok(pairs.size >= u.ways.length * 8, `${name}: there is hardly anything in them`);
    for (const p of s.props) if (p.pair === undefined) for (const t of u.ways) { const [a, e] = along(t, p.x, p.z); if (a > -0.3 && a < LONG + 0.3 && e > 1 && e < DEEP - 1 && Math.abs(p.y - middle(t)) < 2) ok(false, `${name}: there is only one ${p.type}, at ${a.toFixed(1)},${e.toFixed(1)}`); }
    // on foot: from any way out to all others, and up to both
    const foot = flood(b, [at(s.hinges[0].cells[0])]); s.hinges.forEach((h, j) => ok(h.cells.some((c) => reached(foot, s.w, ...at(c))), `${name}: way out ${j} cannot be reached`)); u.ways.forEach((t, k) => ok([MID, TO].every((a) => { const [x, z] = cellOf(t, a, 3); return reached(foot, s.w, ...at(z * s.w + x)); }), `${name}: nobody gets up to ${k}`)); ok([...s.room.keys()].some((c) => s.room[c] === u.hall && reached(foot, s.w, ...at(c))), `${name}: nobody gets into the hall below`);
    // up there: to the other one, and nowhere else. There is nothing behind any other door for those whose feet are up
    const o = overturn(b, b.hung!), way = above(o), W = s.w * CELL, there = (x: number, z: number): boolean => reached(way, s.w, W - x, z); ok(through(o, way), `${name}: one does not get across`); s.hinges.forEach((h, j) => ok(!h.cells.some((c) => there(...at(c))), `${name}: way out ${j} can be reached from up there`));
    for (let c = 0; c < s.w * s.h; c++) { const e = across(s, c), R = s.rooms.find((q) => q.id === s.room[c]); let k = 0; for (let j = 0; j < 36; j++) if (way[e * 36 + j] === 2) k++; if (k) ok(s.open[c] && s.ceilH[c] === u.ceil && (u.ways.some((t) => t.room === s.room[c]) || s.room[c] === u.hall || R?.kind === 'hall' || R?.kind === 'stairs'), `${name}: one gets to a ${R?.kind} from up there`); }
    // whoever has been there before came out of the last one, and got no further than where they have been drawn
    if (u.fell) { drawn++; const l = b.track!; if (l.length) { steps++; const [mx, mz] = mouth(s, u.ways[u.ways.length - 1]), e = l[l.length - 1]; ok(Math.hypot(W - l[0].x - mx, l[0].z - mz) < 3, `${name}: the first step is ${Math.hypot(W - l[0].x - mx, l[0].z - mz).toFixed(1)} m from where they came from`); ok(Math.hypot(e.x - u.fell[0], e.z - u.fell[1]) < 0.6 && e.last, `${name}: the last one is not where they lay`); for (let k = 1; k < l.length; k++) if (Math.hypot(l[k].x - l[k - 1].x, l[k].z - l[k - 1].z) > 0.85) ok(false, `${name}: too long a step, ${k} of ${l.length}`); ok(l.every((q) => there(q.x, q.z)), `${name}: they have walked where nobody can`); } }
    // whoever pushes and turns at random up there for a minute is never anywhere one cannot be, and never falls
    const P = new Player(), r = new RNG(seed(biome, i)), t = u.ways[0], [x, z] = cellOf(t, 0, 0); P.place((x + 0.5) * CELL, (z + 0.5) * CELL, facing(t, 0), 0, 0); P.head = -1; P.y = H; P.eyeY = H - 1.62; let off = '', far = 0; const from = [P.x, P.z];
    for (let k = 0; k < 40; k++) { const go = { ...NO, fwd: r.pick([1, 1, 1, 0, -1]), side: r.pick([0, 0, 1, -1]), run: r.chance(0.4), dyaw: r.range(-1.2, 1.2) / 60 }; for (let j = 0, m = r.irange(30, 150); j < m; j++) { P.above(o, H, go, 1 / 60); held++; far = Math.max(far, Math.hypot(P.x - from[0], P.z - from[1])); if (P.y > H + 0.01 || P.y < H - 0.62 || ![[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]].some(([a, e]) => there(P.x + a, P.z + e))) off ||= `at ${P.x.toFixed(2)},${P.z.toFixed(2)}, ${(H - P.y).toFixed(2)} below it, after ${k}:${j}`; } } ok(!off, `${name}: they are where nobody can be: ${off}`); ok(far > 3, `${name}: they do not get anywhere up there, only ${far.toFixed(1)} m`); if (say) console.log(`${name}: ${s.rooms.find((q) => q.id === u.hall)!.hall!.kind} ${u.ceil}, ${u.ways.length} corridors, ${b.hung!.length} things in the way, ${pairs.size} pairs, ${b.track!.length} steps, ${far.toFixed(0)} m away`);
  }
  ok(again <= n / 4, `${again} of ${n + again} could not be finished`); ok(single <= Math.ceil(n / 5), `${single} of ${n} have only one of them`); ok(drawn > n / 3 && steps > drawn * 0.7, `${drawn} of ${n} have been drawn, ${steps} with steps`); if (say) console.log(`${n} places, ${again} made again, ${single} with one corridor, ${drawn} drawn, ${steps} with steps, ${(held / 3600).toFixed(0)} minutes of walking`); flag.NOBAKE = 0;
}
{ // and once it has been lit it is still the same: no face, no point of light and no thing without another one
  for (const [i, biome] of OVER.entries()) { if (i % parts !== part) continue; warned.length = 0; const q = make(biome, 900 + biome * 13); ok(q && !warned.length, `${BIOMES[biome].name}: ${q ? warned.join(' | ') : 'there is none'}`); if (q && say) console.log(`${BIOMES[biome].name}: lit, ${Object.values(q.b.ms).map((v) => Math.round(v)).join(' + ')} ms`); }
}
function seed(biome: number, i: number): number { return hashInts(biome, i, 7); }
console.log(bad ? `upside: ${bad} FAILED` : 'upside: ok'); process.exit(bad ? 1 : 0);
