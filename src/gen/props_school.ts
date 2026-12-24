/** Things from schools. They come in the size of the people they were made for, or nearly. */
import { V3 } from '../core/math.ts';
import { MB } from '../build/mb.ts';
import { M, X_EMIT } from '../world/mats.ts';
import { defProp, floorPoster, num, poster } from './registry.ts';

/** a block of narrow doors, 1.2 m of it. open: which one is ajar, dent: how many have been hit */
defProp('lockers', (b, p) => {
  const n = num(p, 'n', 4), w = num(p, 'w', 1.2), h = num(p, 'h', 1.82), d = 0.42, c = num(p, 'c', 0x4d7f92), open = num(p, 'open', -1), two = num(p, 'two', 0), e = w / n; b.tess = b.lo ? 0.7 : 0.45;
  b.mat(M.pPlastic, 0x26282a).box(0, 0.045, -d / 2 + 0.02, w, 0.09, d - 0.04, { b: 0, skip: 'yZ' }); b.mat(M.pPaint, c).box(0, h / 2 + 0.045, -d / 2, w, h - 0.09, d, { b: 0, skip: 'Zy' + (open < 0 ? 'z' : '') });
  if (open < 0) { b.mat(M.pPlastic, 0x14181a).quad([w / 2, 0.09, -d + 0.001], [-w / 2, 0.09, -d + 0.001], [-w / 2, h, -d + 0.001], [w / 2, h, -d + 0.001], undefined, 1.3); }
  for (let i = 0; i < n; i++) for (let k = 0; k < (two ? 2 : 1); k++) {
    const x = -w / 2 + (i + 0.5) * e, hh = (h - 0.12) / (two ? 2 : 1) - 0.012, y = 0.105 + hh / 2 + k * (hh + 0.012), aj = i === open && !k; b.push(aj ? x - e / 2 + 0.01 : x, y, -d - 0.006, aj ? -68 : 0); const q = aj ? e / 2 - 0.01 : 0;
    b.mat(M.pPaint, c).box(q, 0, 0, e - 0.014, hh, 0.016, { b: 0.003, skip: aj ? '' : 'Z' }); b.mat(M.pPlastic, 0x1d2224); for (let v = 0; v < 3; v++) b.quad([q + e * 0.26, hh / 2 - 0.12 - v * 0.028, -0.0092], [q - e * 0.26, hh / 2 - 0.12 - v * 0.028, -0.0092], [q - e * 0.26, hh / 2 - 0.108 - v * 0.028, -0.0092], [q + e * 0.26, hh / 2 - 0.108 - v * 0.028, -0.0092], undefined, 9);
    b.mat(M.pMetal, 0xc9ccca).box(q - e * 0.3, -0.04, -0.016, 0.022, 0.09, 0.016, { b: 0.002, skip: 'Z' }); b.pop();
  }
  b.occBox(0, h / 2, -d / 2, w, h, d);
});

const seat = (b: MB, x: number, z: number, yaw: number, c: number, up = 0): void => { // a chair for somebody of ten. up: on the table, upside down
  b.push(x, up ? 1.16 : 0, z, yaw, 0, up ? 180 : 0); b.mat(M.pMetal, 0x8f9596); for (const s of [-1, 1]) { b.cyl([s * 0.17, 0, -0.17], [s * 0.16, 0.41, -0.15], 0.011, 0.011, 6, { rings: 1 }); b.cyl([s * 0.17, 0, 0.19], [s * 0.15, 0.78, 0.2], 0.011, 0.011, 6, { rings: 2 }); }
  b.mat(M.pPlastic, c).box(0, 0.42, 0, 0.37, 0.016, 0.36, { b: 0.005 }).box(0, 0.68, 0.19, 0.36, 0.16, 0.014, { b: 0.005 }); b.pop();
};
/** a small table and its chair. The front is where the blackboard is. n: for how many, turn: the chair looks another way, up: everybody has gone home */
defProp('schooldesk', (b, p) => {
  const n = num(p, 'n', 1), w = n > 1 ? 1.2 : 0.68, up = num(p, 'up', 0), c = num(p, 'c', 0xf2d6a4), h = 0.7, z = -0.2; b.tess = 0.5;
  b.mat(M.pPlastic, c).box(0, h, z, w, 0.024, 0.48, { b: 0.006, skip: 'y' }); b.mat(M.pWood, 0xffffff).box(0, h - 0.008, z, w + 0.003, 0.014, 0.483, { b: 0, skip: 'Y' }); b.mat(M.pMetal, 0x8f9596); for (const s of [-1, 1]) { for (const q of [-1, 1]) b.cyl([s * (w / 2 - 0.05), 0, z + q * 0.19], [s * (w / 2 - 0.05), h - 0.01, z + q * 0.19], 0.013, 0.013, 6, { rings: 2 }); b.box(s * (w / 2 - 0.05), 0.12, z, 0.02, 0.02, 0.38, { b: 0 }); }
  b.mat(M.pPaint, 0x7d8482).box(0, h - 0.1, z, w - 0.12, 0.012, 0.36, { b: 0 }).box(0, h - 0.055, z - 0.19, w - 0.12, 0.09, 0.01, { b: 0 });
  for (let i = 0; i < n; i++) seat(b, (i - (n - 1) / 2) * 0.6, up ? z : 0.3, i === 0 ? num(p, 'turn', 0) : 0, c, up);
  b.occBox(0, h, z, w, 0.03, 0.48, { solid: false }).occBox(0, 0.36, z, w, 0.72, 0.48, { light: false }); if (!up) for (let i = 0; i < n; i++) b.occBox((i - (n - 1) / 2) * 0.6, 0.38, 0.3, 0.36, 0.76, 0.38, { light: false });
});

/** a few sheets of paper. down: they have not said that you may turn it over */
defProp('exam', (b, p) => { b.mat(M.pPaint, 0xf1efe4).box(0, 0.002, 0, 0.21, 0.003, 0.297, { b: 0, skip: 'y' }); if (!num(p, 'down', 1)) { b.push(0, 0.0045, 0, 180); floorPoster(b, 'timetable', 0.2, 0.26, 0); b.pop(); } b.mat(M.pPaint, 0xd2a53a); b.cyl([0.15, 0.005, -0.08], [0.16, 0.005, 0.09], 0.004, 0.004, 6); });
/** all of it, on a ball */
defProp('globe', (b) => { b.tess = 0.05; b.mat(M.pMetal, 0x8a7a4a).cyl([0, 0, 0], [0, 0.02, 0], 0.09, 0.08, 20).cyl([0, 0, 0], [0, 0.08, 0], 0.01, 0.01, 8); b.mat(M.pPaint, 0x6f9fb5).sphere(0, 0.22, 0, 0.14, 0.14, 0.14, 24); b.mat(M.pPaint, 0x8a9a5a); for (const [x, y, z] of [[0.3, 0.5, -0.8], [-0.6, 0.2, 0.75], [0.8, -0.3, 0.5]]) { const l = Math.hypot(x, y, z); b.sphere((x / l) * 0.075, 0.22 + (y / l) * 0.075, (z / l) * 0.075, 0.075, 0.07, 0.075, 14); } });

/** i: what is written on it, -1 nothing */
defProp('blackboard', (b, p) => {
  const w = num(p, 'w', 3.4), h = num(p, 'h', 1.2), i = num(p, 'i', -1); b.tess = 0.45; b.mat(M.pPaint, 0x3c5a4c).box(0, 0, -0.018, w, h, 0.03, { b: 0, skip: 'Z' }); b.mat(M.pWood, 0x9a7446); for (const s of [-1, 1]) { b.box(0, s * (h / 2 + 0.02), -0.024, w + 0.08, 0.045, 0.045, { b: 0.006, skip: 'Z', grain: 'x' }); b.box(s * (w / 2 + 0.02), 0, -0.024, 0.045, h, 0.045, { b: 0.006, skip: 'Z' }); }
  b.box(0, -h / 2 - 0.035, -0.07, w, 0.016, 0.1, { b: 0.004, grain: 'x' }); b.mat(M.pPlastic, 0xefeee4); for (const x of [-0.6, -0.47, 0.31]) b.cyl([x, -h / 2 - 0.02, -0.08], [x + 0.06, -h / 2 - 0.02, -0.075], 0.006, 0.006, 6); b.mat(M.pFabric, 0x54616a).box(0.62, -h / 2 - 0.005, -0.075, 0.13, 0.04, 0.05, { b: 0.006 });
  if (i >= 0) { const k = Math.min(w / 3, h / 1.12); poster(b, 'chalk' + i, 0, 0.03, -0.0345, 2.75 * k, 1.008 * k); }
});
/** cork, and what has been pinned to it */
defProp('corkboard', (b, p, r) => {
  const w = num(p, 'w', 1.8), h = num(p, 'h', 1.0); b.tess = 0.4; b.mat(M.pFabric, 0xb58a58).box(0, 0, -0.012, w, h, 0.02, { b: 0, skip: 'Z' }); b.mat(M.pWood, 0x8a6a42); for (const s of [-1, 1]) { b.box(0, s * (h / 2), -0.016, w + 0.04, 0.035, 0.032, { b: 0.004, skip: 'Z' }); b.box(s * (w / 2), 0, -0.016, 0.035, h, 0.032, { b: 0.004, skip: 'Z' }); }
  const n = num(p, 'n', 4); for (let i = 0; i < n; i++) { const t = r.weighted([['kid', 5], ['timetable', 1.4]] as const), a = t === 'kid' ? 0.34 : 0.22, q = t === 'kid' ? 0.267 : 0.286, x = -w / 2 + ((i + 0.5) * w) / n + r.range(-0.05, 0.05), y = r.range(-0.2, 0.2) * h; poster(b, t === 'kid' ? 'kid' + r.int(5) : 'timetable', x, y, -0.0235 - i * 0.0004, a, q); b.mat(M.pPlastic, r.pick([0xb8463a, 0x2f5f8f, 0xd2a53a])).sphere(x, y + q / 2 - 0.02, -0.026, 0.007, 0.007, 0.006, 6); }
});
/** hooks at the height of a child, and what is left on them */
defProp('hooks', (b, p, r) => {
  const w = num(p, 'w', 2.2), n = num(p, 'n', 10), full = num(p, 'full', 2); b.tess = 0.4; b.mat(M.pWood, 0x9a7a52).box(0, 0, -0.012, w, 0.12, 0.022, { b: 0.004, skip: 'Z', grain: 'x' }).box(0, 0.19, -0.13, w, 0.02, 0.26, { b: 0.004, grain: 'x' });
  for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) * w) / n; b.mat(M.pMetal, 0x35393b).tube([[x, 0.02, -0.024], [x, 0, -0.07], [x, 0.03, -0.09]], 0.006, 5); }
  for (let i = 0; i < full; i++) { const k = r.int(n), x = -w / 2 + ((k + 0.5) * w) / n, c = r.pick([0xb03a2c, 0x2f5f8f, 0xc99a2e, 0x4d6a4a]); b.mat(M.pFabric, c).surf(12, 8, (u, v) => { const a = u * Math.PI * 2, q = 0.05 + 0.1 * Math.pow(v, 0.6), f = 1 + 0.12 * Math.sin(a * 4 + k); return [x + Math.cos(a) * q * f, 0.01 - v * 0.62, -0.1 - Math.sin(a) * q * 0.55 * f]; }, { two: true }); for (const s of [-1, 1]) b.tube([[x + s * 0.07, -0.06, -0.1], [x + s * 0.16, -0.22, -0.11], [x + s * 0.17, -0.44, -0.11]], (t) => 0.042 - t * 0.012, 7); }
});
/** to climb on, along the wall */
defProp('wallbars', (b, p) => { const w = num(p, 'w', 2.3), h = num(p, 'h', 2.6), n = Math.round(h / 0.16); b.tess = 0.9; b.mat(M.pWood, 0xb0885a); for (const x of [-w / 2 + 0.03, 0, w / 2 - 0.03]) b.box(x, h / 2, -0.07, 0.045, h, 0.13, { b: 0.006, skip: 'y' }); for (let i = 1; i < n; i++) for (const s of [-1, 1]) b.cyl([s * 0.02, i * 0.16, -0.12], [s * (w / 2 - 0.05), i * 0.16, -0.12], 0.018, 0.018, 7, { cap0: false, cap1: false }); b.occBox(0, h / 2, -0.07, w, h, 0.14); });
const board = (b: MB, y: number): void => { b.mat(M.pPaint, 0xffffff).box(0, y + 0.35, -0.02, 1.6, 1.0, 0.035, { b: 0.006 }); b.mat(M.pPaint, 0xa3261c); for (const [x, q, w, h] of [[0, 0.52, 0.6, 0.045], [0, 0.1, 0.6, 0.045], [-0.28, 0.31, 0.045, 0.46], [0.28, 0.31, 0.045, 0.46]]) b.quad([x + w / 2, y + q - h / 2, -0.0395], [x - w / 2, y + q - h / 2, -0.0395], [x - w / 2, y + q + h / 2, -0.0395], [x + w / 2, y + q + h / 2, -0.0395]); b.mat(M.pPaint, 0xc4551f); b.tube(Array.from({ length: 25 }, (_, i): V3 => { const a = (i / 24) * 6.2832; return [Math.sin(a) * 0.225, y + 0.05, -0.31 + Math.cos(a) * 0.225]; }), 0.01, 6, false); b.box(0, y + 0.05, -0.06, 0.12, 0.05, 0.07, { b: 0.004 });
  b.mat(M.pFabric, 0xe6e4da); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, c = a + 0.6; for (const [q, t] of [[a, c], [c, a]]) b.tube([[Math.sin(q) * 0.22, y + 0.04, -0.31 + Math.cos(q) * 0.22], [Math.sin((q + t) / 2) * 0.16, y - 0.17, -0.31 + Math.cos((q + t) / 2) * 0.16], [Math.sin(t) * 0.12, y - 0.38, -0.31 + Math.cos(t) * 0.12]], 0.0035, 3, false); } };
/** on the wall, y: the height of the ring */
defProp('hoop', (b) => { b.tess = 0.5; b.mat(M.pMetal, 0x5a6062); for (const s of [-1, 1]) b.box(s * 0.4, 0.35, -0.3, 0.05, 0.05, 0.6, { b: 0, skip: 'Z' }); b.push(0, 0, -0.62).pop(); b.push(0, 0, -0.6); board(b, 0); b.pop(); });
/** the same on wheels. h: how high they were told it is */
defProp('hoopstand', (b, p) => { const h = num(p, 'h', 3.05); b.tess = 0.5; b.mat(M.pPaint, 0x2f5f8f).box(0, 0.16, 0.75, 0.9, 0.3, 1.1, { b: 0.02, skip: 'y' }); b.mat(M.pMetal, 0x5a6062).box(0, h * 0.5, 0.75, 0.13, h, 0.13, { b: 0.01, skip: 'y' }); b.push(0, h + 0.1, 0.72).box(0, 0, -0.35, 0.1, 0.1, 0.75, { b: 0.006 }).pop(); b.push(0, 0, 0); board(b, h - 0.05); b.pop(); b.occBox(0, 0.16, 0.75, 0.9, 0.3, 1.1).occBox(0, h * 0.5, 0.75, 0.13, h, 0.13); });
/** a circle painted on the floor */
defProp('floorring', (b, p) => { const r = num(p, 'r', 1.8), w = num(p, 'w', 0.06), n = 48; b.mat(M.pPaint, num(p, 'c', 0xffffff)); const k = b.verts; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832; for (const q of [r - w / 2, r + w / 2]) b.v(Math.cos(a) * q, 0.004, Math.sin(a) * q, 0, 1, 0, a, q); } for (let i = 0; i < n; i++) { const q = k + i * 2; b.t(q, q + 3, q + 1); b.t(q, q + 2, q + 3); } });
defProp('gymbox', (b, p) => { const n = num(p, 'n', 4), w = 1.4, d = 0.5; b.tess = 0.4; for (let i = 0; i < n; i++) { const k = 1 - i * 0.05; b.mat(M.pWood, 0xb58d5c).box(0, 0.12 + i * 0.22, 0, w * k, 0.212, d * k, { b: 0.008, grain: 'x' }); } b.mat(M.pFabric, 0x8a5a34).box(0, 0.05 + n * 0.22, 0, w * (1.03 - n * 0.05), 0.1, d * (1.06 - n * 0.05), { b: 0.03 }); b.occBox(0, n * 0.11 + 0.05, 0, w, n * 0.22 + 0.1, d); });
defProp('gymmat', (b, p) => { const l = num(p, 'l', 2), n = num(p, 'n', 1); b.tess = 0.4; for (let i = 0; i < n; i++) b.mat(M.pFabric, i % 2 ? 0x35608f : num(p, 'c', 0x2f5f8f)).box((i % 2) * 0.03, 0.04 + i * 0.075, (i % 3) * 0.02, l, 0.07, 1.0, { b: 0.012 }); b.occBox(0, n * 0.0375 + 0.01, 0, l, n * 0.075, 1.0); });
/** it rings when something is over */
defProp('bell', (b) => { b.tess = 0.1; b.mat(M.pPaint, 0xa8382c).push(0, 0, 0, 0, -90).lathe(0, 0, [[0.11, 0.02], [0.105, 0.045], [0.075, 0.062], [0.001, 0.068]], 24).cyl([0, 0, 0], [0, 0.03, 0], 0.04, 0.04, 12).pop(); b.mat(M.pMetal, 0x2c2e2f).box(0, -0.13, -0.025, 0.07, 0.08, 0.05, { b: 0.006, skip: 'Z' }); });
defProp('worldmap', (b, p) => { const w = num(p, 'w', 1.6), h = w * 0.62; b.tess = 0.3; b.mat(M.pWood, 0x4a3524); for (const s of [-1, 1]) b.cyl([-w / 2 - 0.04, (s * h) / 2, -0.02], [w / 2 + 0.04, (s * h) / 2, -0.02], 0.014, 0.014, 8); poster(b, 'worldmap', 0, 0, -0.014, w, h); });
defProp('alphabet', (b, p) => { const w = num(p, 'w', 3.2); poster(b, 'alphabet', 0, 0, -0.006, w, w * 0.07); });

/** a box with windows, just large enough for somebody who takes the money. on: the light, who: 0 nobody 1 the chair has been turned round 2 the chair is outside */
defProp('booth', (b, p) => {
  const w = 1.7, h = 2.35, on = num(p, 'on', 1), c = num(p, 'c', 0xd6cfb4), e = w / 2, t = 0.06; b.tess = 0.4;
  b.mat(M.pPaint, 0x4a4e4c).box(0, 0.03, 0, w + 0.1, 0.06, w + 0.1, { b: 0.01, skip: 'y' }); b.mat(M.pPaint, c); const wall = (x: number, z: number, sx: number, sz: number): void => { b.box(x, 0.56, z, sx, 1.0, sz, { b: 0.006, skip: 'y' }); b.box(x, 2.12, z, sx, 0.32, sz, { b: 0.006 }); };
  wall(0, -e + t / 2, w, t); wall(-e + t / 2, 0, t, w - t * 2); wall(e - t / 2, 0, t, w - t * 2); for (const x of [-e + 0.2, e - 0.2]) b.box(x, 1.17, e - t / 2, 0.4, 2.22, t, { b: 0.006, skip: 'y' });
  for (const [x, z] of [[-1, -1], [1, -1]]) b.box(x * (e - t / 2), 1.51, z * (e - t / 2), t, 0.9, t, { b: 0, skip: 'yY' }); for (const s of [-1, 1]) b.box(s * (e - t / 2), 1.51, e - 0.2, t, 0.9, 0.4 - t, { b: 0, skip: 'yY' });
  b.mat(M.pPaint, 0x5a615e).box(0, h, 0, w + 0.24, 0.1, w + 0.24, { b: 0.012 }); b.mat(M.pWood, 0x9a7a52).box(0, 1.03, -e + 0.24, w - t * 2, 0.03, 0.4, { b: 0.006, grain: 'x' }); b.mat(M.pPlastic, 0xd9d4c4).box(0.5, 1.13, -e + 0.22, 0.24, 0.17, 0.2, { b: 0.012 });
  if (on) { b.emit(X_EMIT, 0xffe6b0, 9).box(0, h - 0.08, 0, 0.5, 0.05, 0.12, { b: 0.004, skip: 'Y' }); b.lightRect([0, h - 0.12, 0], [0.3, 0, 0], [0, 0, 0.12], [26, 21, 12.5], 0, 9); }
  b.occBox(0, 0.55, -e + t / 2, w, 1.1, t).occBox(-e + t / 2, 0.55, 0, t, 1.1, w).occBox(e - t / 2, 0.55, 0, t, 1.1, w).occBox(0, 2.17, -e, w, 0.32, t, { solid: false }).occBox(-e, 2.17, 0, t, 0.32, w, { solid: false }).occBox(e, 2.17, 0, t, 0.32, w, { solid: false }).occBox(0, h, 0, w + 0.2, 0.1, w + 0.2, { solid: false }); for (const x of [-e + 0.2, e - 0.2]) b.occBox(x, 1.17, e - t / 2, 0.4, 2.3, t); b.occBox(0, 0.52, -e + 0.24, w, 1.04, 0.4, { light: false });
});
