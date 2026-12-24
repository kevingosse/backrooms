/**
 * A room on a table. The table stands in the room, and what is on it is the room: see Renderer.nested for how that is drawn. In here are only
 * the things that belong to it: walls as they look from outside, a table, and what somebody left lying about who works at it.
 * All of it is seen twice, once from above and once by somebody who is ten times smaller.
 */
import type { MB } from '../build/mb.ts';
import type { V3 } from '../core/math.ts';
import { M, X_EMIT } from '../world/mats.ts';
import { CELL } from '../world/sheet.ts';
import { CHALK, GRAPHITE, RED, fitted, floorLine, rule, scrawl } from './props_drawn.ts';
import { PROPS, defProp, num } from './registry.ts';

/** how much smaller it is, and how far its floor lies above the table (m) */
export const SMALLER = 0.1, BOARD = 0.02;
/** the walls: from where to where they go, seen from the edge of the outermost cells, and how high above the ceiling */
const IN = -0.006, OUT = 0.015, RIM = 0.002, U = CELL * SMALLER;
/** what lies on the table, beside the model: where (m from the middle of the model), how large around, how high */
export const TABLE = { h: 0.72, left: 0.06, right: 0.04, side: 0.045 };
export const KIT = { mug: [1.485, 0.57, 0.043, 0.095], lamp: [1.47, -0.57, 0.085, 0.022], tape: [0.93, -0.56, 0.046, 0.02], glue: [1.5, 0.31, 0.022, 0.135], rubber: [0.93, 0.36, 0.028, 0.013] } as const;
/** and those who are not needed at the moment */
export const SPARE: [number, number, number][][] = [[], [[1.37, 0.27, 0]], [[1.44, 0.05, 270], [1.44, 0.13, 270], [1.44, 0.21, 262]], [[1.44, -0.2, 270], [1.44, -0.12, 270], [1.44, -0.04, 270], [1.44, 0.04, 270], [1.44, 0.12, 270], [1.44, 0.2, 270], [1.36, -0.16, 270], [1.36, -0.08, 270], [1.36, 0.08, 270], [1.36, 0.16, 270]]];
const NOTE: string[][] = [['IT MOVES WHEN I MOVE.', 'I DID NOT BUILD THAT.'], ['LID OFF SINCE MORNING.', 'WHEN I LOOK UP', 'IT LOOKS UP.'], ['A DOOR.', 'NOT ONE OF MINE.', 'MADE ANOTHER TABLE?'], ['IT STANDS STILL NOW.', 'IT LOOKS AT ME.', 'WHO MOVES FIRST?']];
const OUTSIDE = ['', '', 'WHERE DOES IT THINK IT IS GOING', 'GO BACK IN'];

/** w, l: how many cells the room has, h: how high it is (cm), doors: side:first cell:how many:how high (cm), 0 for as high as the room. v: which attempt */
defProp('scalemodel', (b, p, r) => {
  const w = num(p, 'w', 12), l = num(p, 'l', 11), a = (w * U) / 2, d = (l * U) / 2, H = (num(p, 'h', 300) / 100) * SMALLER + BOARD + RIM, foot = BOARD - 0.002, m = 0.035; b.tess = 0.06;
  const doors = String(p.doors ?? '').split(' ').filter(Boolean).map((t) => t.split(':').map(Number));
  b.mat(M.pPaint, 0xc9b48e).box(0, foot / 2, 0, 2 * (a + m), foot, 2 * (d + m), { b: 0.002, skip: 'y' }); // the board everything is glued to
  b.mat(M.pPaint, 0xf1eee6);
  for (let k = 0; k < 4; k++) {
    const half = k & 1 ? d : a, off = k & 1 ? a : d, s = k === 0 || k === 3 ? -1 : 1, e = k & 1 ? half + IN : half + OUT, t = (off * 2 + IN + OUT) / 2, thick = OUT - IN;
    const piece = (u0: number, u1: number, y0: number, y1: number): void => { if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return; const u = (u0 + u1) / 2, y = (y0 + y1) / 2; if (k & 1) b.box(s * t, y, u, thick, y1 - y0, u1 - u0, { b: 0.0008 }); else b.box(u, y, s * t, u1 - u0, y1 - y0, thick, { b: 0.0008 }); };
    let from = -e; for (const [, i, n, top] of doors.filter((q) => q[0] === k).sort((x, y) => x[1] - y[1])) { const u0 = -half + i * U + 0.008, u1 = -half + (i + n) * U - 0.008; piece(from, u0, foot, H); if (top) piece(u0, u1, BOARD + (top / 100) * SMALLER, H); from = u1; } piece(from, e, foot, H);
  }
  // somebody has written on the outside what each of them is
  const on = (k: number, u: number, y: number, t: string, h: number, c = GRAPHITE): void => { const s = k === 0 || k === 3 ? -1 : 1, z = ((k & 1 ? a : d) + OUT + 0.0005) * s; scrawl(b, r, t, k & 1 ? [z, y, u] : [u, y, z], k & 1 ? [0, 0, -s] : [s, 0, 0], [0, 1, 0], h, c); };
  const v = num(p, 'v', 0); on(2, a * 0.3, 0.17, 'THIS ROOM', 0.034); on(2, a * 0.3, 0.125, '1 : 10', 0.02); on(3, -d * 0.3, 0.16, 'SEEN FROM OUTSIDE', 0.017); on(0, a * 0.5, 0.2, 'NOTHING BEHIND THIS', 0.014); on(1, v > 1 ? 0.15 : 0, 0.13, v > 1 ? 'DOOR ?' : 'WALL', 0.022, v > 1 ? RED : GRAPHITE); if (v > 1) on(1, 0.15, 0.105, 'WHO WANTED THAT', 0.0085, RED);
  b.occBox(0, H / 2, 0, 2 * (a + OUT), H, 2 * (d + OUT), { light: true, solid: false });
});

/** the table under it, with o more columns of cells to the right of the model, and everything on that side */
defProp('drawingtable', (b, p, r) => {
  const w = num(p, 'w', 12), l = num(p, 'l', 11), o = num(p, 'o', 7), v = num(p, 'v', 0), a = (w * U) / 2, d = (l * U) / 2, T = TABLE.h, x0 = -a - TABLE.left, x1 = a + o * U + TABLE.right, z = d + TABLE.side, mx = (x0 + x1) / 2, W = x1 - x0;
  b.tess = 0.05; b.mat(M.pPaint, 0xdedbd0).box(mx, T - 0.014, 0, W, 0.028, 2 * z, { b: 0.004 }); b.tess = 0.2; b.mat(M.pWood, 0xb08a5c);
  for (const x of [x0 + 0.4, x1 - 0.4]) { b.box(x, T - 0.05, 0, 0.05, 0.044, 1.1, { b: 0.004, grain: 'z' }); for (const s of [-1, 1]) for (const e of [-1, 1]) { const A: V3 = [x + e * 0.02, T - 0.06, s * 0.46], B: V3 = [x + e * 0.19, 0, s * 0.56]; b.cyl(A, B, 0.017, 0.015, 8); } for (const e of [-1, 1]) b.cyl([x + e * 0.13, 0.22, -0.53], [x + e * 0.13, 0.22, 0.53], 0.011, 0.011, 8); }
  const Y = T + 0.0008, flat = (cx: number, cz: number, sx: number, sz: number, y: number, tess: number): void => { b.quad([cx - sx / 2, y, cz + sz / 2], [cx + sx / 2, y, cz + sz / 2], [cx + sx / 2, y, cz - sz / 2], [cx - sx / 2, y, cz - sz / 2], undefined, tess); };
  // something to cut on. Every line is a centimetre
  const gx = 1.17, gz = 0.02, gw = 0.62, gl = 0.94, top = T + 0.003; b.mat(M.pPlastic, 0x2c5a4c).box(gx, T + 0.0015, gz, gw + 0.03, 0.003, gl + 0.03, { b: 0.0008, skip: 'Yy' }); flat(gx, gz, gw + 0.03, gl + 0.03, top, 0.035); b.tess = 9;
  const line = (ax: number, az: number, bx: number, bz: number, t: number, c = 0xbfd8c6): void => { b.push(0, top, 0); floorLine(b, ax, az, bx, bz, t, c, 0, 0.0004); b.pop(); };
  for (let i = 0; i <= Math.round(gw * 100); i++) line(gx - gw / 2 + i / 100, gz - gl / 2, gx - gw / 2 + i / 100, gz + gl / 2, i % 5 ? 0.0006 : 0.0013, i % 5 ? 0x7fa894 : undefined); for (let i = 0; i <= Math.round(gl * 100); i++) line(gx - gw / 2, gz - gl / 2 + i / 100, gx + gw / 2, gz - gl / 2 + i / 100, i % 5 ? 0.0006 : 0.0013, i % 5 ? 0x7fa894 : undefined);
  for (let i = 0; i <= Math.round(gw * 10); i++) scrawl(b, r, String(i * 10), [gx - gw / 2 + i / 10 + 0.008, top + 0.0006, gz + gl / 2 - 0.007], [1, 0, 0], [0, 0, -1], 0.006, 0xbfd8c6);
  if (OUTSIDE[v]) scrawl(b, r, OUTSIDE[v], [a + 0.2, top + 0.0008, 0], [0, 0, 1], [1, 0, 0], fitted(OUTSIDE[v], 0.03, 0.62), CHALK);
  // what they have noted down
  b.push(1.0, top + 0.0006, -0.27, -7); b.mat(M.pPaint, 0xf3f0e4); flat(0, 0, 0.21, 0.297, 0.0004, 0.05); NOTE[v].forEach((t, i) => scrawl(b, r, t, [0, 0.001, -0.095 + i * 0.03], [1, 0, 0], [0, 0, -1], fitted(t, 0.0125, 0.185), GRAPHITE)); rule(b, [-0.07, 0.001, 0.07], [0.05, 0.001, 0.075], [0, 0, -1], 0.0007, GRAPHITE, 0); b.pop();
  b.tess = 0.03; const pin = (x: number, z: number): void => { b.mat(M.pPlastic, 0xb8322a).lathe(x, z, [[0.0045, top + 0.0006], [0.0045, top + 0.003], [0.0022, top + 0.005], [0.0022, top + 0.013], [0.0042, top + 0.016], [0.0042, top + 0.019], [0.0001, top + 0.0195]], 16); }; pin(0.915, -0.39); pin(1.09, -0.41);
  // a pencil, six-sided, and where it has been sharpened
  b.push(1.14, top + 0.0033, 0.33, 52); { const L = 0.172, R = 0.0037; b.mat(M.pPaint, 0xd9a82e).cyl([0, 0, 0], [0, 0, L], R, R, 6, { rings: 8 }); b.mat(M.pWood, 0xe0bd8c).cyl([0, 0, 0], [0, 0, -0.014], R, 0.0012, 6); b.mat(M.pPlastic, 0x202024).cyl([0, 0, -0.014], [0, 0, -0.0195], 0.0012, 0.0002, 6); b.mat(M.pMetal, 0xb7a25c).cyl([0, 0, L], [0, 0, L + 0.012], 0.0039, 0.0039, 12); b.mat(M.pPlastic, 0xcf8d84).cyl([0, 0, L + 0.012], [0, 0, L + 0.022], 0.0036, 0.0034, 12); } b.pop();
  b.push(1.44, top, -0.33, 3); { b.mat(M.pMetal, 0xaeb3b6); b.box(0, 0.0007, 0, 0.03, 0.0014, 0.4, { b: 0.0003 }); b.tess = 9; for (let i = 0; i <= 38; i++) { b.push(0, 0.0014, 0); floorLine(b, -0.015, -0.19 + i / 100, -0.015 + (i % 5 ? 0.005 : 0.009), -0.19 + i / 100, 0.0005, GRAPHITE, 0, 0.0004); b.pop(); } b.tess = 0.03; } b.pop();
  { const [x, y] = KIT.mug, R = 0.041; b.mat(M.pPlastic, 0x38617c).lathe(x, y, [[0.03, T], [0.037, T + 0.003], [R, T + 0.012], [R, T + 0.092], [R - 0.001, T + 0.095], [R - 0.004, T + 0.095], [R - 0.005, T + 0.09], [R - 0.005, T + 0.07]], 44); b.mat(M.pPlastic, 0x24150c).lathe(x, y, [[R - 0.005, T + 0.076], [0.0005, T + 0.076]], 30); b.tube([[x - R + 0.002, T + 0.08, y], [x - R - 0.018, T + 0.078, y], [x - R - 0.03, T + 0.062, y], [x - R - 0.03, T + 0.042, y], [x - R - 0.017, T + 0.026, y], [x - R + 0.002, T + 0.024, y]], 0.0052, 12); // and where it stood before
    b.mat(M.pPaint, 0x9a7a55).lathe(x - 0.12, y + 0.045, [[0.0345, T + 0.0003], [0.0325, T + 0.0004]], 40); }
  { const [x, y, R, h] = KIT.tape; b.mat(M.pPlastic, 0xd7b45a).lathe(x, y, [[R * 0.72, T + 0.001], [R, T + 0.001], [R, T + h], [R * 0.72, T + h]], 40); b.mat(M.pPaint, 0xb79b6c).lathe(x, y, [[R * 0.72, T + h], [R * 0.66, T + h], [R * 0.66, T + 0.001]], 36); }
  { const [x, y, R, h] = KIT.glue; b.mat(M.pPlastic, 0xeeece2).lathe(x, y, [[R * 0.9, T], [R, T + 0.004], [R, T + h * 0.62], [R * 0.75, T + h * 0.72], [R * 0.34, T + h * 0.76]], 32); b.mat(M.pPlastic, 0xc8622c).lathe(x, y, [[R * 0.4, T + h * 0.76], [R * 0.34, T + h * 0.84], [R * 0.09, T + h], [0.0002, T + h]], 24); scrawl(b, r, 'GLUE', [x - R - 0.0006, T + h * 0.3, y], [0, 0, 1], [0, 1, 0], 0.011, GRAPHITE); }
  b.push(KIT.rubber[0], top, KIT.rubber[1], 24); b.mat(M.pPlastic, 0xe9e7e0).box(0, 0.0065, 0, 0.056, 0.012, 0.024, { b: 0.0018 }); b.mat(M.pPaint, 0x2f4f8a).box(0.009, 0.0066, 0, 0.034, 0.0128, 0.0248, { b: 0.0004 }); b.pop();
  // a lamp with an arm, bent over all this
  { const [x, y, R] = KIT.lamp, on = num(p, 'on', 1), hx = 1.19, hy = T + 0.43, hz = -0.06; b.mat(M.pMetal, 0x1d2024).lathe(x, y, [[R, T], [R, T + 0.012], [R * 0.9, T + 0.02], [0.012, T + 0.022], [0.009, T + 0.04]], 40); const J: V3 = [x + 0.03, T + 0.36, y - 0.02], K: V3 = [hx + 0.05, T + 0.555, hz - 0.08];
    for (const e of [-0.008, 0.008]) { b.cyl([x + e, T + 0.03, y], [J[0] + e, J[1], J[2]], 0.0035, 0.0035, 10, { rings: 6 }); b.cyl([J[0], J[1] + e, J[2]], [K[0], K[1] + e, K[2]], 0.0035, 0.0035, 10, { rings: 6 }); } b.sphere(...J, 0.013, 0.013, 0.013, 14).sphere(...K, 0.011, 0.011, 0.011, 14).cyl(K, [hx, hy + 0.09, hz], 0.005, 0.005, 10);
    b.lathe(hx, hz, [[0.026, hy + 0.1], [0.03, hy + 0.085], [0.034, hy + 0.05], [0.078, hy]], 40); if (on) b.emit(X_EMIT, 0xffe9c4, 5); else b.mat(M.pPaint, 0xe6e2d6); b.lathe(hx, hz, [[0.077, hy + 0.0006], [0.033, hy + 0.05], [0.001, hy + 0.052]], 40);
    if (on) { b.emit(X_EMIT, 0xfff0d4, 14).sphere(hx, hy + 0.02, hz, 0.024, 0.026, 0.024, 20); b.lightRect([hx, hy - 0.004, hz], [0.05, 0, 0], [0, 0, 0.05], [58, 46, 29], 0, 3.4); } }
  b.occBox(mx, T - 0.014, 0, W, 0.03, 2 * z, { solid: false }).occBox(mx, (T + 0.3) / 2, 0, W, T + 0.3, 2 * z, { light: false });
});

/** those who are not needed yet. All of them are the same one */
defProp('spares', (b, p) => { SPARE[num(p, 'v', 0)].forEach(([x, z, yaw], i) => { if (num(p, 'v', 0) === 1) b.push(x, TABLE.h + 0.016, z, 40, -90, 0, SMALLER); else b.push(x, TABLE.h + 0.0031, z, yaw, 0, 0, SMALLER); PROPS.passer(b, { one: 0xe8e5dc, lo: 1 }, null as never); b.pop(); void i; }); });

/** something that is in the way and drawn elsewhere: r round it, or w by l, and h high (m) */
defProp('unseen', (b, p) => { b.mat(M.pPaint).quad([-0.01, -0.3, 0.01], [0.01, -0.3, 0.01], [0.01, -0.3, -0.01], [-0.01, -0.3, -0.01]); const h = num(p, 'h', 1), R = num(p, 'r', 0); if (R) b.occCyl(0, 0, 0, h, R, { light: false }); else b.occBox(0, h / 2, 0, num(p, 'w', 1), h, num(p, 'l', 1), { light: false }); });
