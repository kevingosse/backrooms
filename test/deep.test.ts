// What goes through an opening in the floor: they themselves, a ball, a chair (game/deep.ts). Only how it moves, without a picture: test/deep.mjs looks at that.
import { finishAnchors, makeSheet, vacate } from '../src/gen/make.ts';
import { computeAnchors } from '../src/gen/anchors.ts';
import { ATTRACTORS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
import { IDENT, Iso, isoInv, isoMul, isoPX, isoPZ, rotVX, rotVZ } from '../src/core/iso.ts';
import { wrapPi } from '../src/core/math.ts';
import { Deep } from '../src/game/deep.ts';
import type { Game } from '../src/game/game.ts';
import { Input, Player } from '../src/game/player.ts';
import { VisibleSet } from '../src/world/visible.ts';
import { storeys } from '../src/world/deep.ts';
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
    swap(_b: unknown, T: Iso): void { const x = isoPX(T, P.x / CELL, P.z / CELL) * CELL, z = isoPZ(T, P.x / CELL, P.z / CELL) * CELL, vx = rotVX(T.k, P.vx, P.vz), vz = rotVZ(T.k, P.vx, P.vz); P.x = x; P.z = z; P.vx = vx; P.vz = vz; P.y += (T.ty ?? 0) / 100; P.eyeY += (T.ty ?? 0) / 100; P.yaw = wrapPi(P.yaw + (T.k * Math.PI) / 2); G.cur.free = isoMul(G.cur.free, isoInv(T)); D.next(); G.see(); } };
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
for (const rev of [1, 3]) { // what is copied of such a place has a floor. Without the thing the room has never had an opening, and whoever is next door must not see it from where they are put somewhere else
  const { s } = room('hole', rev, 9 + rev); finishAnchors(s); const v = vacate(s, 1), R = s.tags.attractorRoom; ok(v && v.stamp.cells.every((c) => c.fm !== M.nothing && c.cm !== M.nothing && c.f === 0) && !v.stamp.props.some((p) => p.type === 'adrop' || p.type === 'chairjam'), `emptied, version ${rev} still has an opening`); let n = 0;
  for (const q of s.rooms) { if (q.id === R || q.hall) continue; const own: number[] = [], mark = new Uint8Array(s.open.length); for (let c = 0; c < s.open.length; c++) if (s.open[c] && s.room[c] === q.id) own.push(c); for (const c of own.slice(0, 4)) mark[c] = 1; for (const a of computeAnchors(s, q.id, mark)) { n++; ok(a.cells.every((c) => s.fMat[c] !== M.nothing), `a view of room ${q.id} has the opening in it`); } } if (say) console.log(`${n} views of the rooms next door`);
}
console.log(bad ? `deep: ${bad} FAILED` : 'deep: ok'); if (bad) process.exitCode = 1;
