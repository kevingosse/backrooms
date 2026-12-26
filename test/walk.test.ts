// can somebody with a body get from where they arrive to every way out and to the landmark, whatever stands around?
// real colliders, no light, no browser. PART=0/4 .. 3/4; AREA=13 looks at one area only
import { makeSheet, entryFrom, finishAnchors, vacate, RETRIES, SheetSpec, KinSpec } from '../src/gen/make.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../src/gen/attractors.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { HingeX } from '../src/gen/gen.ts';
import { flood, pockets, reached, reachedIn } from '../src/world/flood.ts';
import { CELL, Sheet, extractStamp } from '../src/world/sheet.ts';
import { finishSheet } from '../src/build/build.ts';
import { Built } from '../src/build/built.ts';
import { apart } from '../src/world/mats.ts';
import { RNG } from '../src/core/rng.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const [part, parts] = (process.env.PART ?? '0/4').split('/').map(Number), r = new RNG(900 + part), bad: string[] = [], why: Record<string, number> = {}; let n = 0, worst = 1, retry = 0;

const tot = { sheets: 0, area: 0, lost: 0 }; let peeks = 0, pitAt = 0;
function look(s: Sheet, b: Built, name: string): void {
  n++; const h = s.hinges.find((q) => !q.innerOpen) as HingeX | undefined, room = s.tags.attractorRoom as number | undefined, mid = (c: number): [number, number] => [((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL], own = [...s.open.keys()].filter((c) => s.open[c] && s.room[c] === room), start: [number, number] = h ? mid(h.outP[0].c) : [s.spawn.x, s.spawn.z], F = flood(b, [start]), say: string[] = []; let free = 0, got = 0; F.forEach((v, k) => { if (v && (v === 2 || !apart(s.fMat[(k / 36) | 0]))) free++; if (v === 2) got++; }); // nobody has to get onto a roof
  for (const q of s.hinges as HingeX[]) if (!(q.innerOpen ? q.inP : q.outP).some((p) => reached(F, s.w, ...mid(p.c)))) say.push('way out');
  { // and back: is there anywhere one can step down into and not climb out of again?
    const O = flood(b, (s.hinges as HingeX[]).flatMap((q) => q.cells.map(mid)), true); let pit = 0; for (let k = 0; k < F.length; k++) if (F[k] === 2 && O[k] !== 2) { pit++; pitAt = (k / 36) | 0; } if (pit) say.push(`no way back from ${(pit / 25).toFixed(1)} m2 at ${pitAt % s.w},${(pitAt / s.w) | 0} ${s.rooms.find((r) => r.id === s.room[pitAt])?.kind}, ${s.floorH[pitAt]} cm`); }
  if (room) { const k = own.filter((c) => reachedIn(F, c)).length / own.length; if (k < 0.45) say.push(`landmark room ${(k * 100).toFixed(0)}%`); }
  for (const k of s.kins) if (!reached(F, s.w, k.x, k.z)) say.push('twin spot'); worst = Math.min(worst, got / free);
  // small corners behind things are no harm: nobody is ever put down in one (Game.wayOut). A hall that can only be looked at is
  const T = s.tile, mine = (c: number): boolean => !T || (c % s.w >= T.x && c % s.w < T.x + T.w && ((c / s.w) | 0) >= T.z && ((c / s.w) | 0) < T.z + T.h); // of a hall without an end the block in the middle counts, and that one can get from there into the next
  if (T) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const to: [number, number] = [start[0] + i * T.w * CELL, start[1] + j * T.h * CELL]; if (!reached(F, s.w, ...to) && !reached(flood(b, [start], false, 2), s.w, ...to)) say.push(`no way into the next block ${i},${j}`); } // sometimes only from the far side of it
  for (const p of pockets(s, F, 8)) { if (![...p.cells].some(mine) || [...p.cells].every((c) => apart(s.fMat[c]))) continue; const kinds = new Map<string, number>(); for (const c of p.cells) { const k = s.rooms.find((r) => r.id === s.room[c])?.kind ?? '?'; kinds.set(k, (kinds.get(k) ?? 0) + 1); } if (kinds.size === 1 && (kinds.has('nextdoor') || (kinds.has('hinge') && ![...p.cells].some((c) => s.hinges.some((q) => q.closed.includes(c))))) && (p.area < 40 || [...p.cells].filter((c) => s.frozen[c]).length > p.cells.size * 0.7)) { peeks++; continue; } /* a side room with something in its doorway that has to stay, what one saw over a low wall in the place a piece was cut from, or the hall a corridor between two places leads past: one can look in */ say.push(`cut off: ${p.area.toFixed(0)} m2 of ${[...kinds.keys()].join('+')} at ${[...p.cells][0] % s.w},${([...p.cells][0] / s.w) | 0}`); }
  tot.sheets++; tot.area += free / 25; tot.lost += (free - got) / 25; if (say.length || got / free < 0.55) bad.push(`${name}: ${[...new Set(say)].join('; ')} | reached ${((100 * got) / free).toFixed(0)}%`);
}
const make = (spec: SheetSpec, name: string): Sheet => { for (const k in RETRIES) delete RETRIES[k]; let s: Sheet; try { s = makeSheet(spec); } catch (e) { if (!spec.field || !spec.entry || !/\D40x field entry/.test(String(e))) throw e; delete spec.field; s = makeSheet(spec); } /* as in the game, see World.done */ const b = finishSheet(s, 0); finishAnchors(s);
  for (const k in RETRIES) { why[k] = (why[k] ?? 0) + RETRIES[k]; retry += RETRIES[k]; if (RETRIES[k] > 14 && k !== 'kin' && k !== 'field entry') bad.push(`${name}: only laid out after ${RETRIES[k]}x ${k}`); } /* something about it hardly ever fits, and the next one like it will not fit at all */ look(s, b, name); return s; };

const AREA = process.env.AREA ? +process.env.AREA : -1, IDS = AREA < 0 ? ATTRACTOR_IDS : ATTRACTOR_IDS.filter((i) => ATTRACTORS[i].biome === AREA), some = IDS.filter((_, i) => i % parts === part), ids = some.length ? some : [IDS[part % IDS.length]], pool: { id: string; s: Sheet }[] = [];
for (const id of ids) { // each landmark at every attempt, always in the same surroundings
  const spec: SheetSpec = { seed: r.int(1e9), biome: ATTRACTORS[id].biome, exits: 3, weird: 0.6, twins: 3, attractor: { id, rev: 0 } }, s = make(spec, id); pool.push({ id, s });
  for (let v = 1; v < ATTRACTORS[id].revs; v++) make({ ...spec, own: s.twins as KinSpec[], attractor: { id, rev: v } }, `${id}:${v}`);
}
let parent = pool[0].s; const t0 = Date.now();
for (let i = 0; i < 70 && Date.now() - t0 < 38000; i++) {
  const kin: KinSpec[] = [], hs = parent.hinges.filter((q) => q.innerOpen), h = hs.length ? r.pick(hs) : null; if (!h) { parent = r.pick(pool).s; continue; }
  for (let k = 0, m = r.irange(1, 4); k < m; k++) { const q = r.pick(pool), v = !kin.some((k) => k.gone) && r.chance(0.3) ? vacate(q.s, k + 1) : null; if (v) { kin.push(v); continue; } const a = r.int(q.s.anchors.length), P = q.s.anchors[a]; kin.push({ stamp: extractStamp(q.s, P.cells, q.s.tags.attractorRoom as number), target: k + 1, anchor: a, x: P.x, z: P.z, yaw: P.yaw }); }
  const spec: SheetSpec = { seed: r.int(1e9), biome: AREA < 0 ? r.int(BIOMES.length) : AREA, exits: 3, weird: r.range(0.3, 1), entry: entryFrom(parent, h), kin }; if (i % 3 === 0) { const o = r.pick(IDS); spec.attractor = { id: o, rev: 0 }; spec.twins = 3; spec.biome = ATTRACTORS[o].biome; } if (i % 9 === 8 || i % 9 === 4) { if (i % 9 === 8) spec.loop = true; else spec.field = true; delete spec.kin; delete spec.attractor; }
  const s = make(spec, `sheet ${i} ${spec.attractor?.id ?? (spec.loop ? 'loop' : spec.field ? 'field' : '-')} biome ${spec.biome} seed ${spec.seed} weird ${spec.weird}`); if (!spec.loop) parent = s;
}
if (!part && (AREA < 0 || AREA === 10 || AREA === 11)) for (const [biome, seed] of [[10, 32], [10, 42], [11, 16]]) make({ seed, biome, exits: 3, weird: 0.5, field: true }, `endless street ${biome}:${seed}`); // these had a fence behind the gardens without a single gap in it
console.log(`${n} sheets, ${bad.length} bad, least walkable ${(worst * 100).toFixed(0)}%, ${((100 * tot.lost) / tot.area).toFixed(2)}% of the floor cut off, ${peeks} rooms to look into only, retries ${retry}: ${JSON.stringify(why)}`); for (const b of bad.slice(0, 14)) console.log('  ' + b);
console.log(bad.length ? 'FAIL' : 'walk: ok');
