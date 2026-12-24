/** where the drops end, and whether a place where it rains is still the same one when it has been turned round */
import { isoCX, isoCZ, isoFromCells, isoPX, isoPZ } from '../src/core/iso.ts';
import { finishSheet } from '../src/build/build.ts';
import { GAP } from '../src/build/drops.ts';
import '../src/gen/props.ts';
import { M } from '../src/world/mats.ts';
import { CELL, type PropParams, type Sheet, addProp, newSheet } from '../src/world/sheet.ts';

let fails = 0; const ok = (c: boolean, t: string): void => { if (!c && fails++ < 12) console.log('  FAIL ' + t); };
const W = 16, H = 13, things: [string, number, number, number, PropParams][] = [['chair', 4.3, 4.6, 90, { c: 0xd9b23c }], ['table', 8, 5, 0, { w: 1.6, l: 0.9 }], ['brolly', 11.5, 4.5, 185, { c: 0x17181b }], ['bed', 5.2, 9.5, 270, { w: 1 }], ['busstop', 10.6, 9.4, 180, { i: 0 }], ['brolly', 7.5, 7.5, 0, { c: 0x9c1f1c, go: 1 }], ['plant', 2.98, 7.02, 33, { h: 1.2, k: 0 }]];
/** the same room after k quarter turns. It rains everywhere but in the last three columns */
const make = (k: number): [Sheet, ReturnType<typeof isoFromCells>] => {
  const w = k & 1 ? H : W, h = k & 1 ? W : H, T = isoFromCells(k, 0, 0, k === 1 || k === 2 ? w - 1 : 0, k >= 2 ? h - 1 : 0), s = newSheet(w, h, 7);
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) { const c = isoCZ(T, x, z) * w + isoCX(T, x, z), wet = x < W - 4; s.open[c] = 1; s.room[c] = 1; s.fMat[c] = wet ? M.rainFloor : M.coldFloor; s.cMat[c] = wet ? M.rainCeil : M.coldCeil; s.wMat[c] = M.rainWall; s.ceilH[c] = 390; }
  things.forEach(([t, x, z, yaw, p], i) => addProp(s, t, isoPX(T, x, z) * CELL, 0, isoPZ(T, x, z) * CELL, (yaw + 90 * k) % 360, p, { seed: i + 1 })); return [s, T];
};
const [A] = make(0), a = finishSheet(A), R = a.rain!; ok(!!R, 'it does not rain'); let n = 0, high = 0;
for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) { const k = R.at[z * W + x]; ok(k >= 0 === x < W - 4, `rain at ${x},${z}`); if (k < 0) continue; for (let j = 0; j < 16; j++) { const y = R.y[k * 17 + 1 + j]; n++; if (y > 1) high++; ok(y >= 0 && y < 390, `a drop ends at ${y} cm`); } }
const at = (x: number, z: number): number => { const X = Math.floor(x / GAP), Z = Math.floor(z / GAP); return R.y[R.at[Math.floor(Z / 4) * W + Math.floor(X / 4)] * 17 + 1 + (Z & 3) * 4 + (X & 3)]; };
ok(at(11.5 * CELL + 0.2, 4.5 * CELL - 0.2) > 170, 'it is wet under an umbrella: ' + at(11.5 * CELL + 0.2, 4.5 * CELL - 0.2)); ok(Math.abs(at(8 * CELL + 0.1, 5 * CELL + 0.1) - 74) < 6, 'nothing falls on the table'); ok(at(10.6 * CELL, 9.4 * CELL) > 220, 'it rains through the roof'); ok(at(7.5 * CELL + 0.1, 7.5 * CELL + 0.1) === 0, 'it stays dry where the red one is not');
for (let k = 1; k < 4; k++) {
  const [B, T] = make(k), b = finishSheet(B); let c = 0;
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) { const q = isoCZ(T, x, z) * B.w + isoCX(T, x, z); c++; ok(A.desc[k][z * W + x] === B.desc[0][q], `turned ${k} times, cell ${x},${z} is another one`); if (R.at[z * W + x] < 0) continue; for (let j = 0; j < 16; j++) { const u = x * 4 + (j & 3) + 0.5, v = z * 4 + (j >> 2) + 0.5, X = Math.floor(isoPX(T, u / 4, v / 4) * 4), Z = Math.floor(isoPZ(T, u / 4, v / 4) * 4), y = b.rain!.y[b.rain!.at[q] * 17 + 1 + (Z & 3) * 4 + (X & 3)]; ok(Math.abs(y - R.y[R.at[z * W + x] * 17 + 1 + j]) <= 1, `turned ${k} times, a drop ends at ${y} and not at ${R.y[R.at[z * W + x] * 17 + 1 + j]}`); } } ok(c > 100, 'nothing compared');
}
console.log(`${n} places where a drop can fall, ${high} of them on something`); if (fails) { console.log('FAIL ' + fails); process.exit(1); } console.log('rain: ok');
