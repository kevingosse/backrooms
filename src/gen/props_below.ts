/** What the people downstairs have in their living room that nobody else has. It hangs from the ceiling with everything else, and stands on the floor in the mirror. See game/below.ts */
import { hex } from '../core/math.ts';
import { M, X_EMIT } from '../world/mats.ts';
import { defProp, num } from './registry.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';

/** a lamp on a cord. h: how long that is (m), d: how wide the shade */
defProp('pendant', (b, p) => {
  const h = num(p, 'h', 0.5), R = num(p, 'd', 0.46) / 2, on = num(p, 'on', 1), I = num(p, 'i', 11) * on, k = hex(LIGHT_COLORS[num(p, 'lc', 3)]), y0 = -h - 0.22, y1 = -h; b.tess = 0.2;
  b.mat(M.pPaint, 0xe6e0d0).lathe(0, 0, [[0.002, -0.034], [0.03, -0.032], [0.052, -0.012], [0.055, 0]], 24); b.mat(M.pPlastic, 0x2b2622).cyl([0, 0, 0], [0, y1 + 0.02, 0], 0.0035, 0.0035, 8); b.mat(M.pMetal, 0x8f7a4a).cyl([0, y1 + 0.03, 0], [0, y1 - 0.05, 0], 0.018, 0.018, 12);
  b.mat(M.pMetal, 0x8f7a4a); for (const a of [0, 1, 2]) { const c = Math.cos(a * 2.0944), s = Math.sin(a * 2.0944); b.cyl([0, y1 - 0.012, 0], [c * R * 0.52, y1 - 0.012, s * R * 0.52], 0.0025, 0.0025, 6); }
  if (on) b.emit(X_EMIT, 0xffcf8e, 1.5); else b.mat(M.pFabric, 0xd8c9a4); b.lathe(0, 0, [[R, y0], [R * 0.55, y1]], 36); if (on) b.emit(X_EMIT, 0xffe2b4, 2.8); b.lathe(0, 0, [[R * 0.545, y1], [R * 0.99, y0]], 36);
  if (on) { b.emit(X_EMIT, 0xfff0d0, 9); b.sphere(0, y1 - 0.095, 0, 0.032, 0.04, 0.032, 16); b.lightSphere([0, y1 - 0.12, 0], 0.11, [k[0] * I, k[1] * I, k[2] * I], 0, 9); }
  b.occCyl(0, 0, y0, 0, R * 0.9, { light: false }); // where it stands on the floor one has to go round it
});
/** it leans against the wall, and its brush is on the floor. Back at 0 */
defProp('broom', (b) => {
  b.tess = 0.3; b.push(0, 0, -0.285, 0, 10.8); b.mat(M.pWood, 0xb98f5e).cyl([0, 0.13, 0], [0, 1.47, 0], 0.0125, 0.0125, 12); b.mat(M.pWood, 0x8f2f26).box(0, 0.11, 0, 0.29, 0.045, 0.06, { b: 0.008, grain: 'x' }); b.mat(M.pFabric, 0x3a2d20); for (let i = 0; i < 15; i++) for (const q of [-1, 0, 1]) b.box(-0.133 + i * 0.019, 0.046, q * 0.019, 0.0165, 0.088, 0.017, { b: 0.002 }); b.pop();
  b.occBox(0, 0.07, -0.27, 0.29, 0.12, 0.08, { light: false }).occCyl(0, -0.15, 0.1, 1.45, 0.05, { light: false });
});
/** a skirting board, l long, on a wall that has none of its own */
defProp('skirting', (b, p) => { const l = num(p, 'l', 1); b.tess = 0.6; b.mat(M.pPaint, num(p, 'c', 0xdcd9d0)).box(0, 0.057, -0.0065, l, 0.114, 0.013, { b: 0.004, skip: 'Z', grain: 'x' }); });
