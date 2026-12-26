// What goes through an opening in the floor: they themselves, a ball, a chair (game/deep.ts). Only how it moves, without a picture: test/deep.mjs looks at that.
import { finishAnchors, makeSheet, vacate } from '../src/gen/make.ts';
import { computeAnchors } from '../src/gen/anchors.ts';
import { ATTRACTORS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
import { IDENT, Iso, isoInv, isoMul, isoPX, isoPZ, rotVX, rotVZ } from '../src/core/iso.ts';
import { wrapPi } from '../src/core/math.ts';
import { Deep } from '../src/game/deep.ts';
import type { Game } from '../src/game/game.ts';
import type { Place } from '../src/game/world.ts';
import { Input, Player } from '../src/game/player.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { hollow, storeys } from '../src/world/deep.ts';
import { MB } from '../src/build/mb.ts';
import { buildProp } from '../src/gen/registry.ts';
import { join } from '../src/world/through.ts';
import { BIOMES, HOTEL, LOBBY, METRO, MUSEUM, PARKING, STREET } from '../src/gen/biomes.ts';
import type { Pose } from '../src/render/renderer.ts';
import { CELL } from '../src/world/sheet.ts';
import { M } from '../src/world/mats.ts';

const NO: Input = { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 }, tanV = Math.tan((30.5 * Math.PI) / 180), aspect = 16 / 9, say = !!process.env.V; let bad = 0;
const ok = (c: unknown, t: string): void => { if (!c) { bad++; console.log('FAIL ' + t); } };
interface Loose { at: number[]; v: number[]; how: number; deep: number }

/** the room, somebody in it, and as much of the game as that needs */
function room(id: string, rev: number, seed = 5) {
  const s = makeSheet({ seed, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.5, attractor: { id, rev } }), g = { b: finishSheet(s, 0) }, P = new Player(), ox = (s.tags.ax as number) * CELL, oz = (s.tags.az as number) * CELL;
  const G = { cur: { id: 1, g, s, spec: { attractor: { id, rev } }, free: IDENT }, P, time: 0, vis: new VisibleSet(), tanV, aspect, others: { light: () => [1, 1, 1], you: () => ({ x: P.x, y: P.y, z: P.z, yaw: P.yaw, size: 1, phase: 0, step: 0, nod: P.pitch, veil: 1, light: [1, 1, 1], on: 1 }) },
    get cell(): number { return Math.floor(P.z / CELL) * s.w + Math.floor(P.x / CELL); }, see(): void { G.vis.compute(s, P.x, P.z, P.eye, P.yaw, P.pitch, tanV, aspect); },
    swap(b: unknown, T: Iso): void { const x = isoPX(T, P.x / CELL, P.z / CELL) * CELL, z = isoPZ(T, P.x / CELL, P.z / CELL) * CELL, vx = rotVX(T.k, P.vx, P.vz), vz = rotVZ(T.k, P.vx, P.vz); P.x = x; P.z = z; P.vx = vx; P.vz = vz; P.y += (T.ty ?? 0) / 100; P.eyeY += (T.ty ?? 0) / 100; P.yaw = wrapPi(P.yaw + (T.k * Math.PI) / 2); G.cur.free = isoMul(G.cur.free, isoInv(T)); D.next(b as Place, b as Place, T); G.see(); } };
  const D = new Deep(G as unknown as Game, 7), step = (i: Partial<Input> = {}, dt = 1 / 60): void => { P.update(g.b, { ...NO, ...i }, dt, null); D.fall(); G.see(); P.round = []; D.update(dt); G.time += dt; }, at = (x: number, z: number, yaw: number, pitch = 0): void => { P.place(ox + x * CELL, oz + z * CELL, (yaw * Math.PI) / 180, 0, (pitch * Math.PI) / 180); G.see(); step(); };
  /** until something is so, or so many seconds */
  const run = (sec: number, i: Partial<Input> | ((t: number) => Partial<Input>) = {}, stop: (t: number) => boolean = () => false): number => { let t = 0; for (; t < sec && !stop(t); t += 1 / 60) step(typeof i === 'function' ? i(t) : i); return t; };
  return { s, P, D, G, at, run, state: () => (D as unknown as { at: { ball: Loose | null; chair: Loose | null; who: number } }).at, /** where that is in the room (cells) */ rel: (p: ArrayLike<number>): string => `${((p[0] - ox) / CELL).toFixed(2)} ${p[1].toFixed(2)} ${((p[2] - oz) / CELL).toFixed(2)}`, X: ox + 5 * CELL, Z: oz + 5 * CELL };
}
/** how far from the middle of the opening, at most along one of its sides */
const off = (q: { X: number; Z: number }, x: number, z: number): number => Math.max(Math.abs(x - q.X), Math.abs(z - q.Z));

{ // they fall, for as long as they do nothing, and whoever walks gets out
  const q = room('hole', 0), { P, D } = q; q.at(5, 3.2, 180, -38); q.run(1.4, { fwd: 1 }, () => P.y < -0.5); ok(P.y < -0.5, 'they do not fall in'); q.run(4, {}); const n = D.run; ok(n > 7, `only ${n} storeys`);
  for (const [a, i] of [[0, { fwd: 1 }], [90, { fwd: 1 }], [180, { fwd: 1, run: true }], [270, { side: 1 }], [45, { fwd: 1 }]] as const) for (const wait of [0.1, 0.27, 0.41, 0.58]) {
    q.at(5, 3.4, 180); q.run(2, { fwd: 1 }, () => P.y < -0.5); q.run(1 + wait, {}); P.yaw = (a * Math.PI) / 180; const from = D.storey, t = q.run(4, i, () => P.grounded); ok(P.grounded && Math.abs(P.y) < 0.01, `they do not get out at ${a}, ${wait}: ${q.rel([P.x, P.y, P.z])}`); if (say) console.log(`out at ${a} after ${t.toFixed(2)} s, ${D.storey - from} storeys`); q.run(0.5, i); ok(off(q, P.x, P.z) > CELL, `they stand on nothing: ${q.rel([P.x, P.y, P.z])}`);
  }
}
{ // the ball: from all sides, slowly and fast. It goes in, and at some time it comes out of the ceiling and stays
  for (const [x, z, yaw, run] of [[2.1, 5.7, 90, false], [2.1, 5.75, 88, true], [2.4, 6.5, 52, false]] as const) {
    const q = room('hole', 0), { D } = q; q.at(x, z, yaw, -12); q.run(4, (t) => ({ fwd: t < (run ? 0.42 : 0.8) ? 1 : 0, run }), () => D.met.ball > 0); const b = (): Loose => q.state().ball!; if (say) console.log(`ball: after the kick at ${q.rel(b().at)}, in ${D.met.ball}`); ok(D.met.ball > 0, `the ball does not go in from ${x} ${z}: ${q.rel(b().at)}`); if (!D.met.ball) continue;
    let most = 0; const t = q.run(90, {}, () => { most = Math.max(most, b().deep); return D.met.back > 0; }); q.run(6, {}); ok(D.met.back > 0, `it does not come back, ${most} storeys`); ok(b().how === 2 || (off(q, b().at[0], b().at[2]) > CELL && Math.abs(b().at[1] - 0.14) < 0.35), `it lies on nothing: ${q.rel(b().at)}`); if (say) console.log(`ball: ${most} storeys, back after ${t.toFixed(1)} s, lies at ${q.rel(b().at)}`);
  }
}
{ // the chair: it is pushed over the edge, falls for ever, keeps to the shaft, and is never inside of whoever falls with it
  for (const [x, z, yaw] of [[7.9, 4.8, 270], [7.6, 4.9, 272], [6.6, 3.3, 185], [7.7, 5.4, 298]] as const) {
    const q = room('hole', 0), { D, P } = q, c = (): Loose => q.state().chair!; q.at(x, z, yaw, -14); const c0 = [...c().at]; q.run(6, { fwd: 1 }, () => c().how > 0 || P.y < -0.5); const pushed = Math.hypot(c().at[0] - c0[0], c().at[2] - c0[2]); if (say) console.log(`chair: from ${x} ${z} pushed ${pushed.toFixed(2)} m, ${c().how}, at ${q.rel(c().at)}, they are at ${q.rel([P.x, P.y, P.z])}`);
    if (Math.abs(yaw - 270) < 10) ok(c().how > 0, `the chair has been pushed ${pushed.toFixed(2)} m, and still stands there: ${q.rel(c().at)}`); if (!c().how) continue;
    q.run(3, {}); let out = 0; q.run(5, () => { out = Math.max(out, off(q, c().at[0], c().at[2])); return {}; }); ok(c().how === 2 && c().deep > 8, `the chair: ${c().deep} storeys`); ok(out < 0.85, `the chair: ${out.toFixed(2)} m from the middle`);
    for (const [px, pz, a] of [[5.2, 3.6, 180], [6.4, 4.4, 270], [3.6, 5.6, 80]] as const) for (const wait of [0, 0.13, 0.26]) { // whoever falls beside it must not have it in their face
      q.at(px, pz, a, -30); q.run(wait, {}); q.run(1.5, { fwd: 1 }, () => P.y < -0.5); let near = 9; q.run(4, () => { const D = q.s.deep!; let y = c().at[1] - P.y - 1.62; const n = Math.round(y / D.high), T = storeys(D.T, n); y -= D.high * n; if (Math.abs(y) < 0.65) near = Math.min(near, Math.hypot(c().at[0] - isoPX(T, P.x / CELL, P.z / CELL) * CELL, c().at[2] - isoPZ(T, P.x / CELL, P.z / CELL) * CELL)); return {}; }); if (say) console.log(`beside it: ${near.toFixed(2)} m`); ok(near > 0.5, `the chair is inside them: ${near.toFixed(2)} m`);
    }
    if (say) console.log(`chair: ${c().deep} storeys, at most ${out.toFixed(2)} m from the middle`);
  }
}
{ // where it goes through all of them (game/chain.ts): one opening is exactly above the other, there is always another storey, and whoever gets hold of an edge is somewhere else
  const at = [LOBBY, STREET, HOTEL, PARKING, METRO, MUSEUM].map((biome, i) => { const s = makeSheet({ seed: 60 + i, biome, exits: 2, weird: 0.5, shaft: 4 }); return { id: i + 1, g: { b: finishSheet(s, 0) }, s, spec: { biome }, free: IDENT, visited: false }; }), all = new Map(at.map((p) => [p.id, p]));
  for (const a of at) for (const b of at) for (let k = 0; k < 4; k++) { // the corners of the one are the corners of the other
    const A = a.s.deep!, B = b.s.deep!, T = join(A, B, k), c = (D: typeof A): string => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => `${(D.x + x * CELL).toFixed(2)},${(D.z + z * CELL).toFixed(2)}`).sort().join(' '), to = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => { const X = A.x / CELL + x, Z = A.z / CELL + z; return `${(isoPX(T, X, Z) * CELL).toFixed(2)},${(isoPZ(T, X, Z) * CELL).toFixed(2)}`; }).sort().join(' ');
    ok(to === c(B), `${a.spec.biome} does not stand on ${b.spec.biome}, turned ${k}: ${to} | ${c(B)}`); ok(Math.abs(-A.thick + T.ty! / 100 - (B.high - B.thick)) < 1e-6, `${a.spec.biome} is ${T.ty} above ${b.spec.biome}`);
  }
  for (let biome = 0; biome < BIOMES.length; biome++) { // what hangs down into an opening belongs to it, or it is cut off where the floor ends, but only for whoever sees it from further down
    const s = makeSheet({ seed: 80 + biome, biome, exits: 2, weird: 0.5, shaft: 4 }), D = s.deep!; let n = 0; for (const p of s.props) { if (Math.max(Math.abs(p.x - D.x), Math.abs(p.z - D.z)) > CELL + 0.7) continue; const b = new MB(); buildProp(b, p.type, p.p, p.seed); const a = (p.yaw * Math.PI) / 180, c = Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL); let low = 0; for (let i = 0; i < b.p.length; i += 3) { const x = p.x + b.p[i] * Math.cos(a) - b.p[i + 2] * Math.sin(a), z = p.z + b.p[i] * Math.sin(a) + b.p[i + 2] * Math.cos(a); if (Math.max(Math.abs(x - D.x), Math.abs(z - D.z)) < CELL) low = Math.min(low, p.y + b.p[i + 1]); } if (low < -D.thick) { n++; ok(hollow(s, c), `area ${biome}: ${p.type} reaches ${low.toFixed(2)} m down, and it stands on the floor`); } } if (say) console.log(`area ${biome}: ${n} things reach into it`);
  }
  const P = new Player(), out: number[][] = [], G = { cur: at[0], P, time: 0, vis: new VisibleSet(), tanV, aspect, W: { get: (id: number) => all.get(id) }, sensor: { heard: [] as unknown[] }, lampsOf: () => [0, 0, 0, 0, 0, 0], sunk: (a: { id: number }, b: { id: number }, n: number): void => { out.push([a.id, b.id, n]); }, others: { light: () => [1, 1, 1], list: [] }, lift: { folk: () => [] },
    get cell(): number { return Math.floor(P.z / CELL) * G.cur.s.w + Math.floor(P.x / CELL); }, see(): void { G.vis.compute(G.cur.s, P.x, P.z, P.eye, P.yaw, P.pitch, tanV, aspect); },
    swap(b: (typeof at)[0], T: Iso): void { const x = isoPX(T, P.x / CELL, P.z / CELL) * CELL, z = isoPZ(T, P.x / CELL, P.z / CELL) * CELL, vx = rotVX(T.k, P.vx, P.vz), vz = rotVZ(T.k, P.vx, P.vz), a = G.cur; P.x = x; P.z = z; P.vx = vx; P.vz = vz; P.y += (T.ty ?? 0) / 100; P.eyeY += (T.ty ?? 0) / 100; P.yaw = wrapPi(P.yaw + (T.k * Math.PI) / 2); b.free = isoMul(a.free, isoInv(T)); G.cur = b; b.visited = true; D.next(a as unknown as Place, b as unknown as Place, T); G.see(); } };
  const D = new Deep(G as unknown as Game, 7), C = D.chain, step = (i: Partial<Input> = {}, dt = 1 / 60): void => { P.update(G.cur.g.b as Parameters<Player['update']>[0], { ...NO, ...i }, dt, null); D.fall(); G.see(); P.round = []; C.ready = (at as unknown as Place[]).filter((p) => !p.visited && p !== (G.cur as unknown as Place)); C.more = C.ready.length > 0; D.update(dt); G.time += dt; }, run = (sec: number, i: Partial<Input> = {}, stop: () => boolean = () => false): number => { let t = 0; for (; t < sec && !stop(); t += 1 / 60) step(i); return t; };
  const o = at[0].s.deep!, line = (): string => `${C.up.map((q) => q.p.id).reverse()} | ${G.cur.id} | ${C.down.map((q) => q.p.id)}`, pose = (): Pose => ({ x: P.camX, y: P.eye, z: P.camZ, yaw: P.yaw, pitch: P.pitch, roll: 0 }); at[0].visited = true; C.more = true; P.place(o.x, o.z - 1.9, Math.PI, 0, -0.9); G.see(); run(6); if (say) console.log('storeys: ' + line());
  ok(new Set(C.down.map((q) => q.p.id)).size === C.down.length && C.down.length > 2 && C.down.every((q) => q.p.id !== 1), `they are not all there: ${line()}`); ok(C.up.length > 2 && C.up[0].p !== C.down[0].p, `nothing above: ${line()}`); const l = D.levels(pose(), null); ok(l.length >= 2 && l.every((q, i) => !i || q.gain! <= l[i - 1].gain! + 1e-6), `what is seen of them: ${l.map((q) => q.gain!.toFixed(3))}`); ok(l[0]?.gain! > 0.9, `the next one is dark: ${l[0]?.gain}`);
  run(1.5, { fwd: 1 }, () => P.y < -0.5); const seen = new Set<number>(); let dark = 0, most = 0; run(9, {}, () => { seen.add(G.cur.id); const n = D.levels({ ...pose(), pitch: -1.5 }, null); if (!n.length || n[0].gain! < 0.8) dark++; most = Math.max(most, n.length); return false; }); ok(seen.size === at.length, `only ${seen.size} of them`); ok(D.run > 11, `only ${D.run} storeys`); ok(!dark, `${dark} times there was nothing below them`); ok(D.met.round > 0 && D.met.sky > 0, JSON.stringify(D.met)); if (say) console.log(`${D.run} storeys, ${seen.size} places, up to ${most} at a time: ${line()}`);
  for (const yaw of [0, 100, 200, 290]) { P.yaw = (yaw * Math.PI) / 180; const n = out.length, from = G.cur.id, t = run(5, { fwd: 1 }, () => P.grounded); run(0.5, { fwd: 1 }); ok(P.grounded && Math.abs(P.y) < 0.01 && out.length > n, `they do not get out to ${yaw}: ${P.y.toFixed(2)}, ${JSON.stringify(out)}`); if (say) console.log(`out at ${yaw} after ${t.toFixed(2)} s: ${JSON.stringify(out.at(-1))}`); void from; const q = G.cur.s.deep!; P.place(q.x, q.z - 1.6, Math.PI, 0, -0.5); step(); run(2, { fwd: 1 }, () => P.y < -0.5); run(1.3); }
  // and somebody else who looks into it (game/brink.ts). They come and go while nobody sees it, or in the dark, and whoever gets out where they are finds nobody
  const K = D.brink as unknown as { who: { p: unknown; ux: number; uz: number; how: number; out: number } | null; due: number; met: { who: number; by: number }; any(q: unknown): boolean; to(p: unknown): { n: number } | null; update(dt: number, open: boolean, falls: boolean): void }, back = K.update.bind(K), seen2: string[] = []; let dark2 = 0;
  K.update = (dt, open, falls) => { const a = K.who, was = !!a && K.any(a); back(dt, open, falls); const b = K.who; if (a && !b && was) { if (C.dark(a.p as Place)) dark2++; else seen2.push(`gone after ${G.time.toFixed(1)} s, light ${C.light}`); } if (b && !a && K.any(b)) seen2.push(`there after ${G.time.toFixed(1)} s`); };
  const wait = (n: number): boolean => { for (let i = 0; i < 40; i++) { const q = G.cur.s.deep!, a = (i * Math.PI) / 2; K.who = null; P.place(q.x + Math.sin(a) * 1.85, q.z - Math.cos(a) * 1.85, a, 0, 0); P.vy = 0; step(); run(0.8); K.due = 0; run(0.8, {}, () => !!K.who); if (K.who && (!n || K.to(K.who.p)?.n === n)) return true; } return false; }, turn = (pitch: number): void => { const q = G.cur.s.deep!; P.yaw = Math.atan2(q.x - P.x, P.z - q.z); P.pitch = pitch; };
  for (let i = 0; i < 5; i++) { ok(wait(0), 'nobody looks into it'); const q = K.who; if (!q) break; const n = K.to(q.p)!.n; turn(n > 0 ? -0.95 : 1.02); const a = run(9, {}, () => q.how === 1), b = run(20, {}, () => K.who !== q); ok(a > 0.8 && a < 6 && b > 2 && b < 14 && q.out > 0.7, `${n} storeys away: they look back after ${a.toFixed(1)} s and are gone ${b.toFixed(1)} s later, ${q.out.toFixed(2)} m from the edge`); if (say) console.log(`somebody ${n} storeys away: looks back after ${a.toFixed(1)} s, gone after another ${b.toFixed(1)}`); }
  let met = 0; for (let i = 0; i < 40 && (met < 4 || !dark2); i++) { // they run and jump, and get hold of the floor on the other side. If somebody is on that floor: is nobody there half a second later? In about one case out of four they are in the picture when that happens, and then it has to be dark
    if (!wait(1)) continue; const q = K.who!; turn(-0.95); run(4, { fwd: 1, run: true }, () => (G.cur as unknown) === q.p || P.y < -4); if ((G.cur as unknown) !== q.p) continue; /* right across it */ const was = K.who === q; P.yaw = Math.atan2(q.ux, -q.uz); P.pitch = i & 1 ? -0.2 : 0.5; const t = run(3, { fwd: 1, run: true }, () => P.grounded), there = (G.cur as unknown) === q.p; run(0.5); ok(!there || !K.who, 'they are still there'); met += +(there && was); if (say) console.log(`out after ${t.toFixed(2)} s, ${there ? 'where they were' : 'further down'}, ${dark2} times in the dark`); run(1);
  }
  ok(met > 1 && dark2 > 0, `only ${met} times out where they were, ${dark2} times in the dark`);
  ok(!seen2.length, `they come or go while somebody looks: ${seen2}`); ok(K.met.who > 0, 'nobody has looked back');
}
for (const rev of [1, 3, 4]) { // what is copied of such a place has a floor. Without the thing the room has never had an opening, and whoever is next door must not see it from where they are put somewhere else
  const { s } = room('hole', rev, 9 + rev); finishAnchors(s); const v = vacate(s, 1), R = s.tags.attractorRoom; ok(v && v.stamp.cells.every((c) => c.fm !== M.nothing && c.cm !== M.nothing && c.f === 0) && !v.stamp.props.some((p) => p.type === 'adrop' || p.type === 'chairjam' || p.type === 'shaftend'), `emptied, version ${rev} still has an opening`); let n = 0;
  for (const q of s.rooms) { if (q.id === R || q.hall) continue; const own: number[] = [], mark = new Uint8Array(s.open.length); for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === q.id) own.push(c); for (const c of own.slice(0, 4)) mark[c] = 1; for (const a of computeAnchors(s, q.id, mark)) { n++; ok(a.cells.every((c) => s.fMat[c] !== M.nothing), `a view of room ${q.id} has the opening in it`); } } if (say) console.log(`${n} views of the rooms next door`);
}
console.log(bad ? `deep: ${bad} FAILED` : 'deep: ok'); if (bad) process.exitCode = 1;
