/** What belongs outside. It has been put up in here, and nobody noticed the difference. */
import { MB } from '../build/mb.ts';
import { V3, hex } from '../core/math.ts';
import { uvOf } from '../world/atlas.ts';
import { M, X_ATLASE, X_EMIT } from '../world/mats.ts';
import { LIGHT_COLORS } from './props_fixtures.ts';
import { defProp, floorPoster, num, poster } from './registry.ts';

/** a whole patch of a ceiling that shines. The panels themselves are the ceiling; this is only what they do to the room */
defProp('skyglow', (b, p) => {
  const w = num(p, 'w', 2.4) / 2, l = num(p, 'l', 2.4) / 2, I = num(p, 'i', 1), k = hex(LIGHT_COLORS[num(p, 'c', 8)]);
  b.mat(M.pPaint).quad([-0.02, 0.02, 0.02], [0.02, 0.02, 0.02], [0.02, 0.02, -0.02], [-0.02, 0.02, -0.02]); // lies above the panels, face up: it only has to belong to a cell
  b.lightRect([0, -0.01, 0], [w, 0, 0], [0, 0, l], [k[0] * I, k[1] * I, k[2] * I], 0, num(p, 'r', 10));
});

/** a window, seen from the street. The curtains are drawn; they always are. x: its middle, y: its lower edge, facing -z from the plane z */
function pane(b: MB, x: number, y: number, z: number, w: number, h: number, on: number, cur = 0xe9e4d6): void {
  const f = 0.085, W = w / 2, e = { b: 0, tess: 0.8 };
  b.mat(M.pPlastic, 0x23282b).quad([x + W, y, z - 0.012], [x - W, y, z - 0.012], [x - W, y + h, z - 0.012], [x + W, y + h, z - 0.012]);
  if (on) { const k = on > 1 ? [0.5, 0.62, 1] : [1, 0.68, 0.34], I = on > 1 ? 3 : 5.5; b.emit(X_EMIT, on > 1 ? 0xb8ccff : 0xffcf90, on > 1 ? 0.6 : 0.85); b.lightRect([x, y + h / 2, z - 0.09], [W * 0.9, 0, 0], [0, h * 0.45, 0], [k[0] * I, k[1] * I, k[2] * I], 0, 9); } else b.mat(M.pFabric, cur);
  for (const s of [-1, 1]) { const a = 0.03; b.surf(9, 2, (u, v) => [x + s * (W - (W - a) * u), y + h * v, z - 0.018 - 0.007 * Math.abs(Math.sin(u * 14))], { flip: s < 0 }); }
  b.mat(M.pTrim); for (const s of [-1, 1]) b.box(x + s * (W + f / 2), y + h / 2, z - 0.03, f, h + f * 2, 0.05, { ...e, skip: 'Z' }).box(x, y + h / 2 + s * (h / 2 + f / 2), z - 0.03, w, f, 0.05, { ...e, skip: 'ZxX' });
  b.box(x, y + h * 0.5, z - 0.03, w, 0.04, 0.03, { ...e, skip: 'ZxX' }).box(x, y - f - 0.02, z - 0.055, w + f * 2 + 0.1, 0.045, 0.1, { ...e, skip: 'Z' });
}
function frontDoor(b: MB, x: number, y: number, z: number, c: number, s = 1): void {
  const w = 0.94 * s, h = 2.06 * s, e = { b: 0, tess: 0.8 }; b.mat(M.pPaint, c).box(x, y + h / 2, z - 0.025, w, h, 0.03, { ...e, skip: 'Z' });
  for (const i of [-1, 1]) for (const [q, k] of [[0.30, 0.42], [0.66, 0.62]] as const) b.box(x + i * w * 0.23, y + h * q * 1.06 + (q > 0.5 ? 0.04 : 0), z - 0.043, w * 0.32, h * k * 0.5, 0.012, { b: 0.005, skip: 'Z' });
  b.mat(M.pTrim); for (const i of [-1, 1]) b.box(x + i * (w / 2 + 0.06), y + h / 2 + 0.05, z - 0.03, 0.12, h + 0.1, 0.055, { ...e, skip: 'Z' }); b.box(x, y + h + 0.07, z - 0.035, w + 0.24, 0.14, 0.07, { ...e, skip: 'Z' });
  b.mat(M.pMetal, 0xb8964e).sphere(x - w * 0.4, y + h * 0.48, z - 0.075, 0.032, 0.032, 0.032, 8);
}
/**
 * A house as somebody would draw one. Its walls are not here: they are the step up to the floor it stands on (see `street` in halls.ts).
 * This is the roof, and whatever sticks out of the walls. x along the street, the front faces -z; y 0 is the lawn.
 * k: what went wrong with this one. 1 no door, 2 no windows, 3 the door is upstairs, 4 too many windows, 5 the door is for somebody else, 6 curtains and nothing behind them
 */
defProp('villa', (b, p, r) => {
  const W = num(p, 'w', 7.2) / 2, D = num(p, 'd', 6) / 2, H = num(p, 'h', 4.8), R = num(p, 'rise', 2.6), top = num(p, 'top', 7.8), k = num(p, 'k', 0), wall = num(p, 'm', M.sideMint), t = R / D, o = 0.36, g = 0.24, th = 0.13, lit = num(p, 'lit', -1);
  const X = W + g, Z = D + o, L = Math.hypot(Z, Z * t), y0 = H - o * t + th, y1 = H + R + th, ys = y0 - 0.2, e = { b: 0, tess: 1.2 }; b.tess = 0.9;
  for (const s of [0, 180]) { // the back of the roof is its front once more
    b.push(0, 0, 0, s); b.mat(M.shingle).quad([X, y0, -Z], [-X, y0, -Z], [-X, y1, 0], [X, y1, 0], [0, 0, 2 * X, L]);
    b.mat(M.pTrim).quad([X, y0 - 0.2, -Z], [-X, y0 - 0.2, -Z], [-X, y0 + 0.004, -Z], [X, y0 + 0.004, -Z]).quad([-X, y0 - 0.2, -Z], [X, y0 - 0.2, -Z], [X, y0 - 0.2, -D - 0.012], [-X, y0 - 0.2, -D - 0.012]);
    b.box(0, ys - 0.08, -D - 0.022, 2 * W + 0.06, 0.18, 0.03, { ...e, skip: 'ZY' }); b.mat(M.pMetal, 0xe2e4de).cyl([-X, y0 - 0.03, -Z - 0.055], [X, y0 - 0.03, -Z - 0.055], 0.055, 0.055, 8, { rings: 8 });
    // verge, gable and the triangle over it, on the right of whoever looks at it
    const x = X; b.mat(M.pTrim); for (const q of [-1, 1]) { const a: V3 = [x, y0 - 0.2, q * Z], c: V3 = [x, y1 - 0.2, 0], A: V3 = [x, y0, q * Z], C: V3 = [x, y1, 0]; if (q < 0) b.quad(c, a, A, C); else b.quad(a, c, C, A); const i: V3 = [W + 0.016, y0 - 0.2, q * Z], j: V3 = [W + 0.016, y1 - 0.2, 0]; if (q < 0) b.quad(a, c, j, i); else b.quad(c, a, i, j); }
    b.mat(wall).tri().surf(8, 5, (u, v) => [W + 0.012, H - 0.02 + (R + 0.02) * v, (u - 0.5) * 2 * D * (1 - v * 0.999)], { flip: true });
    b.mat(M.pTrim).box(W + 0.024, H - 0.1, 0, 0.03, 0.2, 2 * D + 0.06, { ...e, skip: 'x' });
    // the boards at the corners, and what the walls stand on
    for (const q of [-1, 1]) b.box(q * (W - 0.045), (ys + 0.2) / 2, -D - 0.022, 0.15, ys - 0.2, 0.03, { ...e, skip: 'Z' }).box(W + 0.022, (H + 0.1) / 2, q * (D - 0.045), 0.03, H - 0.3, 0.15, { ...e, skip: 'x' });
    b.mat(M.kerb).tri().box(0, 0.115, -D - 0.026, 2 * W + 0.1, 0.23, 0.04, { ...e, skip: 'Zy' }).box(W + 0.026, 0.115, 0, 0.04, 0.23, 2 * D + 0.1, { ...e, skip: 'xy' });
    b.mat(M.pMetal, 0xe2e4de).tube([[W - 0.22, y0 - 0.06, -Z - 0.05], [W - 0.22, y0 - 0.3, -Z + 0.02], [W - 0.22, H - 0.5, -D - 0.075], [W - 0.22, 0.25, -D - 0.075], [W - 0.22, 0.12, -D - 0.2]], 0.036, 7, false);
    b.pop();
  }
  const at = [-1.8, 0.35, 2.05], up = 3.02, w = 1.06, f = -D; let n = 0; const lit2 = num(p, 'lit2', -1), on = (): number => { const i = n++; return i === lit || i === lit2 ? 1 + (r.chance(0.3) ? 1 : 0) : 0; };
  if (k === 4) for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { if (j < 2 && i < 2 && at[0] < 0) continue; pane(b, -2.85 + i * 1.14, 0.35 + j * 1.06, f, 0.62, 0.72, on()); }
  else if (k !== 2) { for (const x of at) if (k !== 3 || x !== at[1]) pane(b, x, up, f, w, 1.22, on()); pane(b, at[1], 0.92, f, w + 0.1, 1.3, on()); pane(b, at[2], 0.92, f, w + 0.1, 1.3, on()); if (k === 1 || k === 3) pane(b, at[0], 0.92, f, w + 0.1, 1.3, on()); }
  const c = num(p, 'c', 0x7a3b34); if (k === 3) frontDoor(b, at[1], 2.6, f, c); else if (k !== 1) frontDoor(b, at[0], 0.16, f, c, k === 5 ? 0.52 : 1);
  if (k !== 1 && k !== 3) { b.mat(M.pTrim).box(at[0], 2.58, f - 0.42, 1.7, 0.1, 0.8, { b: 0.012, skip: 'Z' }); for (const s of [-1, 1]) b.box(at[0] + s * 0.74, 1.32, f - 0.74, 0.09, 2.46, 0.09, { ...e, skip: 'yY' }); }
  b.mat(M.kerb).tri().box(at[0], 0.075, f - 0.46, 1.7, 0.15, 0.88, { b: 0.012, skip: 'yZ' });
  b.mat(M.pMetal, 0x2f3230).box(at[0] + 0.86, 1.98, f - 0.05, 0.1, 0.2, 0.08, { b: 0.01 }); b.emit(X_EMIT, 0xffd9a0, 2.2).sphere(at[0] + 0.86, 1.9, f - 0.12, 0.045, 0.055, 0.045, 8); if (num(p, 'dark', 0)) b.lightRect([at[0] + 0.86, 1.88, f - 0.2], [0.05, 0, 0], [0, -0.03, -0.06], [62, 44, 24], 0, 6);
  // behind it
  b.push(0, 0, 0, 180); for (const x of [-2.05, 0.1, 2.05]) pane(b, x, up, f, w, 1.22, 0); pane(b, -2.05, 0.92, f, w + 0.1, 1.3, 0); frontDoor(b, 0.1, 0.16, f, 0xf6f6f0); b.mat(M.kerb).tri().box(0.1, 0.075, f - 0.3, 1.2, 0.15, 0.56, { b: 0.012, skip: 'yZ' }); b.pop();
  // the chimney goes on into the ceiling, as chimneys do
  b.mat(M.brickWall).tri().box(1.7, (H + R * 0.4 + top) / 2 - 0.002, 1.15, 0.8, top - H - R * 0.4 - 0.004, 0.62, { b: 0, skip: 'yY', tess: 0.6 });
});
/** a tree as somebody pictured it who had to plant four hundred of them */
defProp('lolly', (b, p) => {
  const h = num(p, 'h', 3.1), R = num(p, 'r', 0.92); b.tess = 0.3; b.mat(M.pWood, 0x8a6b48).tri().lathe(0, 0, [[0.11, 0], [0.075, 0.12], [0.062, h - R * 1.6]], 12);
  if (num(p, 'tub', 0)) { b.mat(M.pTrim).box(0, 0.26, 0, 0.84, 0.52, 0.84, { b: 0.015, skip: 'y' }); b.mat(M.pFabric, 0x3b3229).quad([-0.36, 0.524, 0.36], [0.36, 0.524, 0.36], [0.36, 0.524, -0.36], [-0.36, 0.524, -0.36]); b.occBox(0, 0.26, 0, 0.84, 0.52, 0.84); }
  b.mat(M.hedge).tri().sphere(0, h - R, 0, R, R, R, 26); b.occCyl(0, 0, 0, h - R * 1.5, 0.09).occEll(0, h - R, 0, R * 0.96, R * 0.96, R * 0.96);
});
/** a fence one can nearly look over. l along x */
defProp('boards', (b, p) => {
  const l = num(p, 'l', 3.6), h = num(p, 'h', 1.5); b.tess = 0.6; b.mat(M.plank).quad([l / 2, 0.05, -0.012], [-l / 2, 0.05, -0.012], [-l / 2, h - 0.05, -0.012], [l / 2, h - 0.05, -0.012]).quad([-l / 2, 0.05, 0.012], [l / 2, 0.05, 0.012], [l / 2, h - 0.05, 0.012], [-l / 2, h - 0.05, 0.012]);
  b.mat(M.pPaint, 0xe6e6de).box(0, h - 0.03, 0, l, 0.06, 0.09, { b: 0.01, skip: 'xX' }); const n = Math.max(1, Math.round(l / 1.8)); for (let i = 0; i < n; i++) b.box(-l / 2 + ((i + 0.5) * l) / n, h / 2 - 0.02, 0.055, 0.09, h - 0.04, 0.08, { b: 0, skip: 'yYz' });
  b.occBox(0, h / 2, 0, l, h, 0.05);
});
/** where the paper goes. Every tenth of them has something in it */
defProp('wheelie', (b, p) => {
  const c = num(p, 'c', 0x3f5a48); b.tess = 0.3; b.mat(M.pPlastic, c); const q = (y: number, i: number): V3 => { const t = y / 0.94, w = 0.21 + 0.055 * t, d = 0.22 + 0.075 * t, a: [number, number][] = [[1, -1], [-1, -1], [-1, 1], [1, 1]]; return [a[i & 3][0] * w, y, a[i & 3][1] * d]; };
  for (let i = 0; i < 4; i++) b.quad(q(0.06, i), q(0.06, i + 1), q(0.94, i + 1), q(0.94, i)); b.box(0, 0.93, -0.01, 0.58, 0.05, 0.64, { b: 0.012 }); b.push(0, 0.965, 0.29, 0, num(p, 'open', 0)).box(0, 0.02, -0.31, 0.57, 0.045, 0.66, { b: 0.016 }).pop();
  b.box(0, 0.955, 0.35, 0.44, 0.03, 0.03, { b: 0.008 }); for (const s of [-1, 1]) b.mat(M.pPlastic, 0x191a1a).cyl([s * 0.2, 0.1, 0.25], [s * 0.26, 0.1, 0.25], 0.1, 0.1, 12); b.occBox(0, 0.5, 0, 0.56, 1, 0.66);
});
/** somebody's washing: always the same three things */
defProp('washing', (b, p) => {
  const l = num(p, 'l', 3.4), H = 1.75; b.tess = 0.4; b.mat(M.pMetal, 0xc6cac8); for (const s of [-1, 1]) { b.cyl([(s * l) / 2, 0, 0], [(s * l) / 2, H, 0], 0.028, 0.028, 9).cyl([(s * l) / 2, H - 0.03, -0.55], [(s * l) / 2, H - 0.03, 0.55], 0.02, 0.02, 8); b.occCyl((s * l) / 2, 0, 0, H, 0.05); }
  b.mat(M.pPlastic, 0xe8e8e0); for (const z of [-0.45, 0, 0.45]) b.cyl([-l / 2, H - 0.03, z], [l / 2, H - 0.03, z], 0.004, 0.004, 4, { rings: 6 });
  const sheet = (x: number, z: number, w: number, h: number, c: number): void => { b.mat(M.pFabric, c).surf(12, 4, (u, v) => [x - w / 2 + w * u, H - 0.035 - h * v, z + 0.018 * Math.sin(u * 11 + x) * v], { two: true }); };
  sheet(-l * 0.22, 0, 1.3, 1.1, 0xf1efe8); sheet(l * 0.24, 0, 1.1, 0.95, num(p, 'c', 0xb9cbd6)); sheet(l * 0.05, 0.45, 0.7, 0.5, 0xe6d9b8); if (num(p, 'k', 0)) sheet(l * 0.3, -0.45, 0.34, 0.62, 0xc65a48);
});
/** a round pool of the kind one has to blow up. d: across */
defProp('paddling', (b, p) => {
  const R = num(p, 'd', 1.9) / 2, h = 0.34; b.tess = 0.3; for (let i = 0; i < 3; i++) { const y = 0.065 + i * 0.105; b.mat(M.pPlastic, i === 1 ? 0xf2f0e8 : num(p, 'c', 0x5fa8c8)); b.surf(36, 9, (u, v) => { const a = u * Math.PI * 2, t = v * Math.PI * 2, q = R - 0.065 + 0.065 * Math.cos(t); return [Math.cos(a) * q, y + 0.065 * Math.sin(t), Math.sin(a) * q]; }, { flip: true }); }
  if (num(p, 'full', 1)) b.mat(M.pPlastic, 0x9fd3dc).surf(28, 5, (u, v) => { const a = u * Math.PI * 2, q = 0.002 + (R - 0.1) * v; return [Math.cos(a) * q, 0.24, Math.sin(a) * q]; }); b.occCyl(0, 0, 0, h, R);
});
/** a window and a door of a house whose other side is not known */
defProp('housewin', (b, p) => { b.tess = 0.5; pane(b, 0, 0, 0, num(p, 'w', 1.1), num(p, 'h', 1.25), num(p, 'on', 0)); });
defProp('housedoor', (b, p) => {
  b.tess = 0.5; frontDoor(b, 0, 0.16, 0, num(p, 'c', 0x7a3b34)); b.mat(M.kerb).tri().box(0, 0.075, -0.3, 1.3, 0.15, 0.56, { b: 0.012, skip: 'yZ' });
  b.mat(M.pMetal, 0x2f3230).box(0.76, 1.98, -0.05, 0.1, 0.2, 0.08, { b: 0.01 }); b.emit(X_EMIT, 0xffd9a0, 2.2).sphere(0.76, 1.9, -0.12, 0.045, 0.055, 0.045, 8); if (num(p, 'dark', 0)) b.lightRect([0.76, 1.88, -0.2], [0.05, 0, 0], [0, -0.03, -0.06], [62, 44, 24], 0, 6);
});
/** where the dog lives. There is a chain, and it leads somewhere. l: how far, 0: nobody was ever tied to it */
defProp('kennel', (b, p) => {
  const W = 0.42, D = 0.52, H = 0.62, R = 0.36, c = num(p, 'c', 0xa8493a), l = num(p, 'l', 1.7); b.tess = 0.3; b.mat(M.plank);
  b.quad([W, 0.04, -D], [0.2, 0.04, -D], [0.2, H, -D], [W, H, -D]).quad([-0.2, 0.04, -D], [-W, 0.04, -D], [-W, H, -D], [-0.2, H, -D]).quad([0.2, 0.5, -D], [-0.2, 0.5, -D], [-0.2, H, -D], [0.2, H, -D]);
  for (const s of [0, 180]) { b.push(0, 0, 0, s); b.mat(M.plank); if (s) b.quad([W, 0.04, -D], [-W, 0.04, -D], [-W, H, -D], [W, H, -D]); b.surf(6, 4, (u, v) => [(0.5 - u) * 2 * W * (1 - v * 0.999), H + (R - 0.01) * v, -D]); b.quad([W, 0.04, D], [W, 0.04, -D], [W, H, -D], [W, H, D]); b.pop(); }
  b.mat(M.pPlastic, 0x050505).quad([0.2, 0.04, -D + 0.05], [-0.2, 0.04, -D + 0.05], [-0.2, 0.5, -D + 0.05], [0.2, 0.5, -D + 0.05]); b.mat(M.pTrim); for (const s of [-1, 1]) b.box(s * 0.215, 0.27, -D - 0.008, 0.03, 0.47, 0.016, { b: 0 }); b.box(0, 0.515, -D - 0.008, 0.46, 0.03, 0.016, { b: 0 });
  const L = Math.hypot(W + 0.1, ((W + 0.1) * R) / W), a = (Math.atan2(R, W) * 180) / Math.PI; for (const s of [-1, 1]) b.push((s * (W + 0.1)) / 2, H + R / 2 - (0.05 * R) / W + 0.012, 0, 0, 0, s > 0 ? -a : a).mat(M.pPaint, c).box(0, 0, 0, L, 0.024, D * 2 + 0.18, { b: 0.004 }).pop();
  b.occBox(0, 0.45, 0, W * 2, 0.9, D * 2);
  b.mat(M.pMetal, 0xc6cac8).lathe(0.62, -D - 0.12, [[0.1, 0], [0.12, 0.012], [0.11, 0.075], [0.1, 0.075], [0.085, 0.02], [0.001, 0.018]], 18);
  if (l > 0) { b.mat(M.pMetal, 0x8d9290); const at = (t: number): V3 => [0.12 * Math.sin(t * 5.2), 0.012, -D - 0.02 - l * t], n = Math.round(l / 0.055); for (let i = 0; i < n; i++) { const [x, y, z] = at((i + 0.5) / n); b.push(x, y, z, i & 1 ? 8 : -8, 0, i & 1 ? 90 : 0).box(0, 0, 0, 0.022, 0.006, 0.05, { b: 0 }).pop(); } const e = at(1); b.mat(M.pFabric, 0x7a2f28).surf(20, 1, (u, v) => { const q = u * 6.2832; return [e[0] + Math.cos(q) * 0.1, 0.004 + v * 0.03, e[2] - 0.1 + Math.sin(q) * 0.1]; }, { two: true }); }
});
/** for jumping. It has been used once */
defProp('trampoline', (b, p) => {
  const R = num(p, 'd', 2.8) / 2, h = 0.66, c = num(p, 'c', 0x3f6fa8); b.tess = 0.3; const ring = (r0: number, r1: number, y: number, m: number, k: number, up: boolean): void => { b.mat(m, k).surf(36, 2, (u, v) => { const a = u * 6.2832, q = r0 + (r1 - r0) * v; return [Math.cos(a) * q, y - (r0 < 0.1 ? 0.03 * (1 - v * v) : 0), Math.sin(a) * q]; }, { flip: !up }); };
  ring(0.001, R - 0.28, h - 0.01, M.pFabric, 0x222426, true); ring(0.001, R - 0.28, h - 0.012, M.pFabric, 0x222426, false); ring(R - 0.3, R, h + 0.02, M.pPlastic, c, true); ring(R - 0.3, R, h - 0.01, M.pPlastic, c, false);
  b.mat(M.pMetal, 0xb9bdbb); b.tube(Array.from({ length: 33 }, (_, i): V3 => [Math.cos((i / 32) * 6.2832) * (R - 0.02), h, Math.sin((i / 32) * 6.2832) * (R - 0.02)]), 0.022, 7, false); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + 0.3, x = Math.cos(a) * (R - 0.02), z = Math.sin(a) * (R - 0.02); b.cyl([x, 0, z], [x, h, z], 0.02, 0.02, 8); }
  b.occCyl(0, 0, h - 0.05, h + 0.03, R).occCyl(0, 0, 0, h, R, { light: false });
});
/** the coals are still white */
defProp('grill', (b, p) => {
  const c = num(p, 'c', 0x26282a), up = num(p, 'up', 0); b.tess = 0.2; b.mat(M.pPlastic, c); b.sphere(0, 0.72, 0, 0.28, 0.25, 0.28, 22, { y0: 0.5 }); if (!up) b.sphere(0, 0.735, 0, 0.285, 0.23, 0.285, 22, { y1: 0.5 }); else b.push(0.3, 0.5, 0.1, 30, 0, 80).sphere(0, 0, 0, 0.285, 0.23, 0.285, 22, { y1: 0.5 }).sphere(0, -0.004, 0, 0.27, 0.215, 0.27, 22, { y1: 0.5 }).pop();
  if (up) { b.mat(M.pPaint, 0xd8d4cc); for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 0.05 + 0.05 * Math.sqrt(i); b.box(Math.cos(a) * q, 0.71, Math.sin(a) * q, 0.05, 0.04, 0.05, { b: 0.01 }); } b.mat(M.pMetal, 0xb0b4b2); for (let i = -5; i <= 5; i++) { const x = i * 0.045, z = Math.sqrt(0.27 * 0.27 - x * x); b.cyl([x, 0.75, -z], [x, 0.75, z], 0.004, 0.004, 5); } } else b.mat(M.pWood, 0xb08a5c).cyl([-0.06, 0.99, 0], [0.06, 0.99, 0], 0.016, 0.016, 8);
  b.mat(M.pMetal, 0xa9adab); for (let i = 0; i < 3; i++) { const a = i * 2.0944 + 0.5; b.cyl([Math.cos(a) * 0.15, 0.55, Math.sin(a) * 0.15], [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], 0.012, 0.012, 7); } b.occCyl(0, 0, 0, 0.95, 0.27);
});
/** somebody's idea of company. hats: how many it wears */
defProp('gnome', (b, p) => {
  const hats = num(p, 'hats', 1), c = num(p, 'c', 0x3f6b8f); b.tess = 0.1; b.mat(M.pPaint, 0x3a2a20); for (const s of [-1, 1]) b.sphere(s * 0.055, 0.03, -0.03, 0.05, 0.035, 0.075, 12); b.mat(M.pPaint, 0x5a5348).cyl([-0.05, 0.04, 0], [-0.05, 0.13, 0], 0.045, 0.05, 12).cyl([0.05, 0.04, 0], [0.05, 0.13, 0], 0.045, 0.05, 12);
  b.mat(M.pPaint, c).lathe(0, 0, [[0.105, 0.11], [0.118, 0.15], [0.112, 0.24], [0.085, 0.31], [0.05, 0.335]], 22); b.mat(M.pPaint, 0x2a211a).lathe(0, 0, [[0.121, 0.17], [0.122, 0.195]], 22); b.mat(M.pMetal, 0xc9a24a).box(0, 0.183, -0.121, 0.036, 0.03, 0.01, { b: 0.003 });
  for (const s of [-1, 1]) { b.mat(M.pPaint, c).tube([[s * 0.085, 0.29, 0], [s * 0.14, 0.23, -0.02], [s * 0.115, 0.18, -0.09]], 0.03, 9); b.mat(M.pPaint, 0xd9a78a).sphere(s * 0.11, 0.175, -0.1, 0.027, 0.027, 0.027, 10); }
  b.mat(M.pPaint, 0xd9a78a).sphere(0, 0.37, 0, 0.072, 0.07, 0.07, 18).sphere(0, 0.365, -0.078, 0.02, 0.018, 0.02, 10); b.mat(M.pPaint, 0xeceae2).sphere(0, 0.29, -0.056, 0.066, 0.09, 0.042, 16).sphere(0, 0.335, -0.066, 0.045, 0.02, 0.022, 12);
  b.mat(M.pPlastic, 0x111111); for (const s of [-1, 1]) b.sphere(s * 0.026, 0.388, -0.064, 0.0075, 0.0085, 0.006, 8); for (let i = 0; i < hats; i++) b.mat(M.pPaint, i & 1 ? 0x3f7f5a : 0xb8342a).lathe(0, 0, [[0.081, 0.405 + i * 0.15], [0.083, 0.42 + i * 0.15], [0.055, 0.5 + i * 0.15], [0.028, 0.585 + i * 0.15], [0.004, 0.64 + i * 0.15]], 20); b.occCyl(0, 0, 0, 0.6, 0.13);
});
defProp('ball', (b, p) => { const r = num(p, 'r', 0.13); b.tess = 0.05; for (let i = 0; i < 6; i++) b.mat(M.pPlastic, i & 1 ? 0xf1efe6 : num(p, 'c', 0xc23a2c)).surf(5, 14, (u, v) => { const a = ((i + u) / 6) * 6.2832, t = v * 3.1416; return [Math.cos(a) * Math.sin(t) * r, r - Math.cos(t) * r, Math.sin(a) * Math.sin(t) * r]; }, { flip: true }); b.occCyl(0, 0, 0, r * 2, r, { solid: false }); });
/** the next one is in four minutes. The front is open towards -z */
defProp('busstop', (b, p) => {
  const W = 1.5, D = 0.62, H = 2.35, c = num(p, 'c', 0x2f5f4a), t = (q: number): number => q; b.tess = 0.4; b.mat(M.pPaint, c); for (const x of [-W, 0, W]) b.box(x, H / 2, D, 0.07, H, 0.07, { b: 0.008 }); for (const x of [-W, W]) b.box(x, H / 2, -D * 0.4, 0.07, H, 0.07, { b: 0.008 });
  for (const y of [0.32, 1.02, 2.02]) { b.box(0, y, D, W * 2, 0.05, 0.045, { b: 0.005 }); for (const x of [-W, W]) b.box(x, y, D * 0.3, 0.045, 0.05, D * 1.4, { b: 0.005 }); }
  for (const x of [-W * 0.5, W * 0.5]) b.mat(M.pPaint, c).box(x, 0.67, D, W - 0.06, 0.66, 0.02, { b: 0 }); for (const s of [-1, 1]) b.box(s * W, 0.67, D * 0.3, 0.02, 0.66, D * 1.34, { b: 0 });
  b.mat(M.pTrim).push(0, H + 0.05, 0, 0, -3).box(0, 0, -0.05, W * 2 + 0.36, 0.07, D * 2 + 0.5, { b: 0.012 }).pop(); b.mat(M.pWood, 0xb0895a).box(0, 0.47, D - 0.26, W * 2 - 0.35, 0.04, 0.3, { b: 0.008 }); b.mat(M.pMetal, 0x8f9492); for (const x of [-1, 1]) b.box(x, 0.235, D - 0.26, 0.05, 0.45, 0.24, { b: 0.004 });
  b.mat(M.pTrim).box(-W * 0.5, 1.52, D - 0.045, 0.82, 0.86, 0.03, { b: 0.006 }); poster(b, 'bus' + num(p, 'i', 0), -W * 0.5, 1.52, D - 0.063, 0.76, 0.76);
  const x = W + 0.55; b.mat(M.pMetal, 0xa9adab).cyl([x, 0, -0.3], [x, 2.75, -0.3], 0.03, 0.03, 10); b.mat(M.pPaint, c).box(x, 2.52, -0.3, 0.5, 0.5, 0.03, { b: 0.006 }); poster(b, 'busflag', x, 2.52, -0.318, 0.46, 0.46); b.push(x, 2.52, -0.3, 180); poster(b, 'busflag', 0, 0, -0.018, 0.46, 0.46); b.pop(); void t;
  b.occBox(0, H / 2, D, W * 2, H, 0.08).occBox(-W, H / 2, D * 0.3, 0.08, H, D * 1.4).occBox(W, H / 2, D * 0.3, 0.08, H, D * 1.4).occBox(0, 0.4, D - 0.26, W * 2 - 0.35, 0.18, 0.3).occCyl(x, -0.3, 0, 2.7, 0.05).occBox(0, H + 0.05, 0, W * 2 + 0.3, 0.06, D * 2 + 0.4, { solid: false });
});
/** they have taken it down to change it. r: how large, chain: how far up it goes. It shines on all sides */
defProp('moon', (b, p) => {
  const R = num(p, 'r', 1.5), y = num(p, 'y', R), l = num(p, 'chain', 0), I = num(p, 'i', 2.6), [u0, v0, u1, v1] = uvOf('moon'); b.tess = 0.4;
  for (const s of [1, -1]) b.emit(X_ATLASE, 0xeef3ff, 1.25).surf(30, 22, (u, v) => { const a = u * Math.PI, t = v * Math.PI, q = Math.sin(t) * R; return [s * -Math.cos(a) * q, y - Math.cos(t) * R, -s * Math.sin(a) * q]; }, { uv: (u, v) => { const a = u * Math.PI, t = v * Math.PI; return [u0 + (u1 - u0) * (0.5 + 0.5 * Math.cos(a) * Math.sin(t)), v0 + (v1 - v0) * (0.5 - 0.5 * Math.cos(t))]; }, flip: true });
  const k = [0.80 * I, 0.89 * I, I] as V3, e = R * 1.06, q = R * 0.8; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, x = Math.sin(a), z = -Math.cos(a); b.lightRect([x * e, y, z * e], [-z * q * 0.52, 0, x * q * 0.52], [0, q * 0.9, 0], k, 0, 16); } b.lightRect([0, y - e, 0], [q, 0, 0], [0, 0, q], k, 0, 16); b.lightRect([0, y + e, 0], [q, 0, 0], [0, 0, -q], k, 0, 16);
  if (l) { b.mat(M.pMetal, 0x8d9290); const n = Math.round(l / 0.09); for (let i = 0; i < n; i++) b.push(0, y + R + (i + 0.5) * (l / n), 0, i & 1 ? 90 : 0).box(0, 0, 0, 0.05, l / n + 0.02, 0.014, { b: 0.004 }).pop(); b.cyl([0, y + R - 0.05, 0], [0, y + R + 0.03, 0], 0.16, 0.12, 16); }
  if (y - R < 1.7) b.occCyl(0, 0, Math.max(0, y - R), y + R, Math.min(R, Math.sqrt(Math.max(0.04, R * R - Math.max(0, y - 0.9) ** 2))), { light: false });
});
/** the front faces -z. h: how high it is */
defProp('stepladder', (b, p) => {
  const h = num(p, 'h', 2), n = Math.round(h / 0.26), w = 0.24, s0 = 0.5, at = (t: number): V3 => [0, h * t, -s0 + s0 * t], W = (t: number): number => w + 0.12 * (1 - t); b.tess = 0.4; b.mat(M.pMetal, 0xc4c8c6);
  for (const s of [-1, 1]) { const a = at(0), c = at(1); b.tube([[s * W(0), a[1], a[2]], [s * W(1), c[1], c[2]]], 0.021, 7, false).tube([[s * W(0) * 0.95, 0, s0 + 0.12], [s * W(1) * 0.9, h - 0.04, 0.05]], 0.015, 7, false); b.mat(M.pPlastic, 0x2b2c2e).box(s * W(0), 0.02, -s0, 0.06, 0.04, 0.07, { b: 0.006 }).box(s * W(0) * 0.95, 0.02, s0 + 0.12, 0.05, 0.04, 0.05, { b: 0.006 }).mat(M.pMetal, 0xc4c8c6); }
  for (let i = 1; i < n; i++) { const [, y, z] = at(i / n); b.box(0, y, z + 0.02, W(i / n) * 2, 0.022, 0.085, { b: 0.004 }); } b.mat(M.pPlastic, 0xc23a2c).box(0, h + 0.005, 0.04, w * 2 + 0.06, 0.03, 0.24, { b: 0.008 }); b.occBox(0, h / 2, 0, 0.6, h, 0.9, { light: false });
});
/** the same, where it belongs: a round lamp between the panels */
defProp('moonlamp', (b, p) => {
  const R = num(p, 'r', 1.2), I = num(p, 'i', 7), [u0, v0, u1, v1] = uvOf('moon'), n = 40; b.tess = 0.5; b.mat(M.pTrim).lathe(0, 0, [[R + 0.07, 0], [R + 0.07, -0.05], [R - 0.01, -0.05]], 44); b.emit(X_ATLASE, 0xeef3ff, 1.5);
  b.surf(n, 3, (u, v) => { const a = u * 6.2832, q = 0.002 + (R - 0.002) * v; return [Math.cos(a) * q, -0.03, Math.sin(a) * q]; }, { uv: (u, v) => { const a = u * 6.2832; return [u0 + (u1 - u0) * (0.5 + 0.5 * Math.cos(a) * v), v0 + (v1 - v0) * (0.5 + 0.5 * Math.sin(a) * v)]; }, flip: true });
  b.lightRect([0, -0.06, 0], [R * 0.86, 0, 0], [0, 0, R * 0.86], [0.78 * I, 0.88 * I, I], 0, 18);
});
/** drawn by somebody who could not wait for the rest of the numbers */
defProp('hopscotch', (b) => { floorPoster(b, 'hop', 0.95, 2.85, 0.004); });
