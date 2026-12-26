/**
 * What belongs to the pool that is the same one everywhere (world/plunge.ts). All of it is measured from the middle of the first step: down the steps is -z, and whoever goes down has +x on their right.
 */
import { CELL } from '../world/sheet.ts';
import { M, X_EMIT } from '../world/mats.ts';
import { hex } from '../core/math.ts';
import { DEEP, LONG, STEPS, WIDE } from '../world/plunge.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { defProp, num } from './registry.ts';
import { stencil } from './props_store.ts';

/** half of its width, how long it is, how long the steps are, how deep it is, and how steep that is */
const X = (WIDE * CELL) / 2, L = LONG * CELL, RUN = STEPS * CELL, LOW = -DEEP / 100, K = -LOW / RUN;

/** the edge of it: a row of tiles all round that stands over a little, except where one goes in. And what it says there, at both ends: on the tiles, for whoever stands behind it, and on the first of the steps, which is as high as the floor */
defProp('deeprim', (b) => {
  const w = 0.3, out = 0.25, top = 0.022, low = -0.05, y = (top + low) / 2, h = top - low; b.tess = 0.6; b.mat(M.poolWall).tri();
  for (const s of [-1, 1]) b.box(s * (X + out - w / 2), y, -(L + out - w) / 2, w, h, L + out - w, { b: 0.009, skip: 'z' }); b.box(0, y, -(L + out - w / 2), 2 * (X + out), h, w, { b: 0.009 });
  for (const [t, at, z, yaw] of [['DEEP END', top + 0.004, -(L + out - w / 2), 0], ['DEEP BEGINNING', 0.004, -0.125, 180]] as const) { b.push(0, at, z, yaw, 90); stencil(b, t, 0, 0, 0, 0.13, 0x24485f); b.pop(); }
});
/** a rail that goes down with the steps, from the floor up here to the one down there */
defProp('deeprail', (b) => {
  const r = 0.021, y = 0.92, from = 0.36, to = RUN + 0.32, at = (s: number): number => y - K * s; b.tess = 0.3; b.mat(M.pMetal, 0xd6dadc);
  b.tube([[0, 0, from], [0, y - 0.13, from], [0, y - 0.045, from - 0.03], [0, y - 0.006, from - 0.1], [0, y, from - 0.2], [0, at(0) - 0.004, 0.02], [0, at(0.12), -0.12], ...[1.2, 1.655 /* so far below the edge that all of it is lit by nothing but what is in the pool, and not yet under water */, 2.4, 3.6, 4.8, 6, 7.2].map((s): [number, number, number] => [0, at(s), -s]), [0, at(RUN - 0.12), -(RUN - 0.12)], [0, at(RUN) + 0.004, -(RUN + 0.02)], [0, at(RUN) - 0.006, -(to - 0.13)], [0, at(RUN) - 0.045, -(to - 0.03)], [0, at(RUN) - 0.13, -to], [0, LOW, -to]], r, 10);
  for (const i of [6.5, 13.5, 20.5]) { const s = i * 0.3; b.cyl([0, -K * s - 0.17, -s], [0, at(s), -s], 0.017, 0.017, 10, { cap0: false, cap1: false }).cyl([0, -K * (i - 0.5) * 0.3, -s], [0, -K * (i - 0.5) * 0.3 + 0.008, -s], 0.045, 0.045, 14, { cap0: false }); } for (const [h, z] of [[0, from], [LOW, -to]]) b.cyl([0, h, z], [0, h + 0.008, z], 0.045, 0.045, 14, { cap0: false });
  b.occBox(0, y / 2, from / 2, 0.05, y, from, { light: false }); for (let i = 0; i < 28; i++) { const s = (i + 0.5) * 0.3; b.occBox(0, at(s) - y / 2, -s, 0.05, y, 0.3, { light: false }); } b.occBox(0, LOW + y / 2, -(RUN + to) / 2, 0.05, y, to - RUN, { light: false });
});
/** a lamp in its wall, behind thick glass. The only one that was made for this */
defProp('deeplamp', (b, p) => {
  const r = 0.14, I = num(p, 'i', 26), col = LIGHT_COLORS[num(p, 'c', 2)], k = hex(col), n = 28; b.tess = 0.1; b.push(0, 0, 0.005, 0).mat(M.pMetal, 0xd3d8d8); const ring = (R: number, z: number): [number, number, number][] => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * 2 * Math.PI) * R, Math.sin((i / n) * 2 * Math.PI) * R, z]);
  b.tube(ring(r + 0.02, -0.012), 0.02, 8, false); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * 2 * Math.PI; b.sphere(Math.cos(a) * (r + 0.02), Math.sin(a) * (r + 0.02), -0.031, 0.006, 0.006, 0.004, 6); }
  b.emit(X_EMIT, col, Math.min(16, I * 0.42)).sphere(0, 0, -0.004, r + 0.004, r + 0.004, 0.026, 20); const a = r * 0.86; b.lightRect([0, 0, -0.06], [-a, 0, 0], [0, a, 0], [k[0] * I, k[1] * I, k[2] * I], 0, num(p, 'r', 13)); b.pop();
});
/** and three lines on the floor, for those who have to know where they are going */
defProp('deepline', (b) => { const w = 0.125, z0 = -(RUN + 0.9), z1 = -(L - 0.9); b.tess = 1.2; b.mat(M.poolBlue).tri(); for (const x of [-2.4, 0, 2.4]) { b.quad([x - w, 0.004, z0], [x + w, 0.004, z0], [x + w, 0.004, z1], [x - w, 0.004, z1]); for (const z of [z0, z1]) b.quad([x - 0.4, 0.007, z + w], [x + 0.4, 0.007, z + w], [x + 0.4, 0.007, z - w], [x - 0.4, 0.007, z - w]); } });
