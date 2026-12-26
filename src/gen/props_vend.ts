/** The machine with the rooms in it (world/vend.ts, game/vend.ts), all that is part of it, and what the rooms are packed in. */
import { MB, VEND } from '../build/mb.ts';
import type { V3 } from '../core/math.ts';
import { M, X_EMIT, X_PANEL } from '../world/mats.ts';
import { CARD, CASE, COIL, COLS, HEAD, PANE, ROWS, SLOTS, TRAY, code, slot } from '../world/vend.ts';
import { defProp, num } from './registry.ts';
import { stencil } from './props_store.ts';

const TAU = Math.PI * 2, ON = VEND;
/** letters that glow */
function glowing(b: MB, t: string, x: number, y: number, z: number, h: number, color: number, I: number, k = 0.17): void { const n = b.verts; stencil(b, t, x, y, z, h, 0xffffff, k); for (let i = n; i < b.verts; i++) { b.m[i * 4] = X_EMIT; b.m[i * 4 + 1] = ON; b.c[i * 4] = (color >> 16) & 255; b.c[i * 4 + 1] = (color >> 8) & 255; b.c[i * 4 + 2] = color & 255; b.c[i * 4 + 3] = Math.round((I / 16) * 255); } }

/** letters on paper, as bright as the paper is */
function printed(b: MB, t: string, x: number, y: number, z: number, h: number, color: number, k: number): void { const n = b.verts; stencil(b, t, x, y, z, h, color, k); for (let i = n; i < b.verts; i++) b.m[i * 4] = M.pTrim; }

/** all of it that does not move. c: what it is painted with. on 0: it has been switched off */
defProp('vendcase', (b, p) => {
  const { w, h, d } = CASE, P = PANE, c = num(p, 'c', 0x7e2a26), on = num(p, 'on', 1), X = w / 2, f = -d, x0 = P.x0, x1 = P.x1, y0 = P.y0, y1 = P.y1; b.tess = 0.16;
  // the outside: what is to the left of the pane, to the right of it, above and below
  b.mat(M.pPaint, c).box((X + x1) / 2, (h + 0.08) / 2, f / 2, X - x1, h - 0.08, d, { b: 0.012 }).box((x0 - X) / 2, (h + 0.08) / 2, f / 2, X + x0, h - 0.08, d, { b: 0.012 }).box((x0 + x1) / 2, (h + y1) / 2, f / 2, x1 - x0 + 0.02, h - y1, d - 0.004, { b: 0 }).box((x0 + x1) / 2, (y0 + 0.08) / 2, f / 2, x1 - x0 + 0.02, y0 - 0.08, d - 0.004, { b: 0 });
  b.mat(M.pPaint, 0x15130f).box(0, 0.04, f / 2 + 0.03, w - 0.08, 0.08, d - 0.1, { b: 0, skip: 'yY' }); b.mat(M.pPaint, 0x3a3e40).quad([x1, y0 + 0.002, TRAY.z + 0.02], [x0, y0 + 0.002, TRAY.z + 0.02], [x0, y0 + 0.002, -0.05], [x1, y0 + 0.002, -0.05]); b.mat(M.blackout, 0xffffff).quad([x1, y0 + 0.002, f + 0.02], [x0, y0 + 0.002, f + 0.02], [x0, y0 + 0.002, TRAY.z + 0.02], [x1, y0 + 0.002, TRAY.z + 0.02]); // and where it falls down
  // the inside
  b.mat(M.pPaint, 0x2f3437).quad([x1, y0, -0.05], [x0, y0, -0.05], [x0, y1, -0.05], [x1, y1, -0.05]); b.mat(M.pPaint, 0x454b4e); b.quad([x1 - 0.002, y0, f], [x1 - 0.002, y0, -0.05], [x1 - 0.002, y1, -0.05], [x1 - 0.002, y1, f]).quad([x0 + 0.002, y0, -0.05], [x0 + 0.002, y0, f], [x0 + 0.002, y1, f], [x0 + 0.002, y1, -0.05]).quad([x1, y1 - 0.002, f], [x1, y1 - 0.002, -0.05], [x0, y1 - 0.002, -0.05], [x0, y1 - 0.002, f]);
  b.mat(M.pMetal, 0xb9bcb8); const rim = (x: number, y: number, W: number, H: number): void => { b.box(x, y, f - 0.006, W, H, 0.03, { b: 0.005 }); }; rim(x1 + 0.006, (y0 + y1) / 2, 0.026, y1 - y0 + 0.05); rim(x0 - 0.006, (y0 + y1) / 2, 0.026, y1 - y0 + 0.05); rim((x0 + x1) / 2, y1 + 0.008, x1 - x0, 0.03); rim((x0 + x1) / 2, y0 - 0.008, x1 - x0, 0.03);
  // three rows, each with a rail along its edge for the prices
  for (let r = 0; r < ROWS; r++) {
    const q = slot(r * COLS), m = (x0 + x1) / 2, W = x1 - x0 - 0.012; b.push(m, q.y, q.z, 0, q.tilt); b.mat(M.pMetal, 0x4d5254).box(0, -0.006, TRAY.l / 2, W, 0.01, TRAY.l, { b: 0 }); b.mat(M.pPlastic, 0x24272b).box(0, -0.014, -0.004, W, 0.05, 0.01, { b: 0.002 });
    for (let k = 0; k <= COLS; k++) { const x = W / 2 - (k * W) / COLS; b.mat(M.pMetal, 0x5d6264).box(Math.min(W / 2 - 0.004, Math.max(-W / 2 + 0.004, x)), 0.013, TRAY.l / 2, 0.004, 0.028, TRAY.l, { b: 0 }); }
    b.pop(); b.occBox(m, q.y - 0.09 - Math.sin((q.tilt * Math.PI) / 180) * 0.2, q.z + TRAY.l / 2, W, 0.012, TRAY.l * 0.96, { solid: false });
  }
  for (let i = 0; i < SLOTS; i++) { const q = slot(i); b.push(q.x, q.y, q.z, 0, q.tilt); b.mat(M.pPlastic, 0xe9e6da).box(0, -0.014, -0.0105, 0.13, 0.034, 0.003, { b: 0 }); stencil(b, code(i), 0.037, -0.014, -0.0145, 0.021, 0x1b1b20, 0.19); stencil(b, ['0.80', '1.20', '1.00', '0.80', '1.50', '1.20', '1.20', '2.00', '0.80', '1.00', '1.50', '0.05'][i], -0.027, -0.014, -0.0145, 0.017, 0x8c1f1a, 0.17); b.pop(); }
  // what is lit when it is on: a tube at each side, behind the frame, and the sign
  const I = 4.4 * on, lamp = (x: number, s: number): void => { const y = (y0 + y1) / 2, H = (y1 - y0) / 2 - 0.05, a = 0.72, u: V3 = [0, H, 0], v: V3 = [Math.cos(a) * 0.011, 0, s * Math.sin(a) * 0.011]; if (on) b.emit(X_EMIT, 0xf2f7ff, 5, ON); else b.mat(M.pPlastic, 0xd8dad6); b.cyl([x, y - H, f + 0.055], [x, y + H, f + 0.055], 0.011, 0.011, 8); if (on) b.lightRect([x - s * 0.02, y, f + 0.075], s > 0 ? u : [0, -H, 0], v, [70 * 0.9, 70 * 0.97, 70], ON, 3.2); }; lamp(x1 - 0.028, 1); lamp(x0 + 0.028, -1);
  if (on) for (let r = 0; r < ROWS; r++) { const y = slot(r * COLS).y + (r ? 0.285 : 0.315); b.lightRect([(x0 + x1) / 2, y, f + 0.12], [-(x1 - x0) / 2.2, 0, 0], [0, -0.012, 0.012], [30, 29.4, 28.2], ON, 2.2); }
  const S: V3[] = [[x1, y1 + 0.05, f - 0.002], [x0 - 0.33, y1 + 0.05, f - 0.002], [x0 - 0.33, h - 0.035, f - 0.002], [x1, h - 0.035, f - 0.002]]; if (on) b.emit(X_PANEL, 0xfff1d6, 2.6, ON); else b.mat(M.pPlastic, 0xcfcabb); b.quad(S[0], S[1], S[2], S[3]); stencil(b, 'TAKE AWAY', (x1 + x0 - 0.33) / 2, (y1 + h + 0.015) / 2, f - 0.007, 0.115, 0x6d1f1c, 0.2);
  if (on) { b.lightRect([(x0 + x1) / 2, (y0 + y1) / 2, f - 0.03], [-(x1 - x0) / 2.3, 0, 0], [0, (y1 - y0) / 2.3, 0], [I * 0.86, I * 0.95, I], ON, 11); b.lightRect([0.15, 1.95, f - 0.02], [-0.6, 0, 0], [0, 0.07, 0], [I * 1.3, I * 1.2, I], ON, 7); }
  // where one pays. Nobody has ever been asked to
  const K = (x0 - 0.02 - X) / 2; b.mat(M.pPlastic, 0x101214).box(K, 1.5, f - 0.002, 0.25, 0.085, 0.01, { b: 0.003 }); b.mat(M.pMetal, 0x9da19e).box(K, 1.27, f - 0.002, 0.21, 0.27, 0.01, { b: 0.004 }); b.mat(M.pPlastic, 0x2b2e31); const keys = ['A', 'B', 'C', '1', '2', '3', '4', '', ''];
  keys.forEach((t, i) => { const x = K + 0.062 - (i % 3) * 0.062, y = 1.355 - ((i / 3) | 0) * 0.085; b.mat(M.pPlastic, 0x2b2e31).box(x, y, f - 0.012, 0.05, 0.062, 0.014, { b: 0.005 }); if (t) stencil(b, t, x, y, f - 0.0225, 0.028, 0xe9e6da, 0.17); });
  b.mat(M.pMetal, 0x8d918e).box(K + 0.03, 1.05, f - 0.003, 0.09, 0.05, 0.014, { b: 0.004 }).box(K - 0.075, 1.05, f - 0.003, 0.03, 0.06, 0.02, { b: 0.006 }); b.mat(M.pPlastic, 0x08080a).box(K + 0.03, 1.05, f - 0.011, 0.066, 0.007, 0.003, { b: 0 }).box(K, 0.62, f - 0.001, 0.12, 0.085, 0.006, { b: 0.003 });
  b.mat(M.pPlastic, 0xe9e6da).box(K, 0.88, f - 0.003, 0.24, 0.1, 0.004, { b: 0 }); stencil(b, 'THIS MACHINE', K, 0.905, f - 0.0085, 0.017, 0x1b1b20, 0.18); stencil(b, 'GIVES NO CHANGE', K, 0.873, f - 0.0085, 0.017, 0x1b1b20, 0.18); b.mat(M.pMetal, 0xc7c7c0).cyl([-X + 0.05, 0.7, f + 0.002], [-X + 0.05, 0.7, f - 0.01], 0.014, 0.014, 12);
  // where it comes out
  b.mat(M.pPlastic, 0x08080a).box((x0 + x1) / 2, 0.38, f - 0.001, 0.96, 0.34, 0.006, { b: 0 }); b.mat(M.pMetal, 0x9a9e9b).push((x0 + x1) / 2, 0.545, f - 0.008, 0, 0).box(0, -0.15, 0, 0.92, 0.3, 0.008, { b: 0.003 }); stencil(b, 'PUSH', 0, -0.17, -0.0085, 0.062, 0x1b1b20, 0.17); b.pop();
  // and what one sees once it does not stand any more: its back, and what it stood on
  b.mat(M.pMetal, 0x53585a).quad([-X + 0.012, 0.05, -0.001], [X - 0.012, 0.05, -0.001], [X - 0.012, h - 0.012, -0.001], [-X + 0.012, h - 0.012, -0.001]).quad([-X + 0.05, 0.06, -0.06], [X - 0.05, 0.06, -0.06], [X - 0.05, 0.06, f + 0.06], [-X + 0.05, 0.06, f + 0.06]);
  if (num(p, 'qo', 0)) { b.mat(M.pPlastic, 0x0c0d0e); for (let i = 0; i < 11; i++) b.box(0.18, 0.3 + i * 0.045, 0.001, 0.9, 0.022, 0.006, { b: 0 }); b.mat(M.pPlastic, 0xe9e6da).box(-0.55, 1.2, 0.001, 0.3, 0.2, 0.004, { b: 0 }); b.push(-0.55, 1.2, 0.004, 180); stencil(b, 'KEEP UPRIGHT', 0, 0.05, 0, 0.026, 0x8c1f1a, 0.2); stencil(b, 'THIS WAY UP', 0, 0, 0, 0.026, 0x1b1b20, 0.2); stencil(b, 'DO NOT SHAKE', 0, -0.05, 0, 0.026, 0x1b1b20, 0.2); b.pop(); b.mat(M.pPlastic, 0x101112).tube([[-0.7, 0.35, 0], [-0.72, 0.3, 0.03], [-0.6, 0.2, 0.05], [-0.35, 0.16, 0.05], [-0.1, 0.2, 0.05], [0, 0.12, 0.06]], 0.008, 6); }
  // light gets out through the pane and nowhere else
  const o = { solid: false }; b.occBox(0, h / 2, f / 2, w, h, d, { light: false }); b.occBox((X + x1) / 2, h / 2, f / 2, X - x1 - 0.01, h, d - 0.02, o).occBox((x0 - X) / 2, h / 2, f / 2, X + x0 - 0.01, h, d - 0.02, o).occBox((x0 + x1) / 2, (h + y1) / 2 + 0.01, f / 2, x1 - x0, h - y1 - 0.02, d - 0.02, o).occBox((x0 + x1) / 2, y0 / 2 - 0.01, f / 2, x1 - x0, y0 - 0.02, d - 0.02, o).occBox((x0 + x1) / 2, (y0 + y1) / 2, -0.02, x1 - x0, y1 - y0, 0.03, o);
});

/** one coil of slot i, from the front to the back. s: 1 or -1, on which side of it, and which way it winds. Like everything else in there it stands where the machine stands */
defProp('vendcoil', (b, p) => {
  const s = num(p, 's', 1), q = slot(num(p, 'i', 0)), { r, wire, pitch } = COIL, L = TRAY.l - 0.07, n = Math.round((L / pitch) * 11); b.tess = 1; b.push(q.x, q.y, q.z, 0, q.tilt); b.push(s * COIL.apart, r + wire + 0.001, 0); b.mat(M.pMetal, 0xc9ccc9);
  b.tube(Array.from({ length: n + 1 }, (_, i): V3 => { const a = s * (i / 11) * TAU - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r, -0.004 + (i / n) * L]; }), wire, 5); b.mat(M.pPlastic, 0x2b2e31).cyl([0, 0, L - 0.004], [0, 0, L + 0.03], r * 0.8, r * 0.8, 10); b.pop(); b.pop();
});
/** where such a coil has its axis, seen from the machine */
export const coilAt = (s: number): V3 => [s * COIL.apart, COIL.r + COIL.wire + 0.001, 0];

/**
 * What is in slot i: a carton without a lid and without a front, like those that toys come in, and the card behind it that says what it is. w, h, d: what there is room for in it (mm), see packed().
 * t, u: what it says. n 1: they have not been there yet. Black inside; what is in it is drawn by itself, see game/vend.ts
 */
defProp('vendbox', (b, p) => {
  const w = num(p, 'w', 312) / 1000, h = num(p, 'h', 78) / 1000, d = num(p, 'd', 300) / 1000, c = num(p, 'c', 0x7a6a50), T = CARD, X = w / 2 + T, q = slot(num(p, 'i', 0)), D = d + T, H = h + T, k = 0.0004, x = w / 2 - k, y0 = T - k, z1 = d - k; b.tess = 0.12; b.push(q.x, q.y, q.z, 0, q.tilt); b.push(0, TRAY.up, TRAY.back);
  b.mat(M.pTrim, c).box(0, T / 2 - 0.0006, D / 2, 2 * X, T - 0.0012, D, { b: 0 }).box(X - T / 2, (H + T) / 2, D / 2, T, h, D, { b: 0, skip: 'y' }).box(T / 2 - X, (H + T) / 2, D / 2, T, h, D, { b: 0, skip: 'y' }).box(0, T + 0.0035, 0.0008, w, 0.007, 0.0016, { b: 0 });
  b.mat(M.blackout, 0xffffff).quad([x, y0, z1], [-x, y0, z1], [-x, H, z1], [x, H, z1]).quad([x, y0, 0.002], [x, y0, z1], [x, H, z1], [x, H, 0.002]).quad([-x, y0, z1], [-x, y0, 0.002], [-x, H, 0.002], [-x, H, z1]).quad([x, T - 0.0008, 0.002], [-x, T - 0.0008, 0.002], [-x, T - 0.0008, z1], [x, T - 0.0008, z1]);
  // the card
  const V = HEAD, ink = num(p, 'c2', 0xfffdf4), t = String(p.t ?? ''), u = String(p.u ?? ''), fit = (s: string, v: number, W: number): number => Math.min(v, W / (Math.max(1, s.length) * 0.76)); b.mat(M.pTrim, c).box(0, (H + V) / 2, D - T / 2, 2 * X, H + V, T, { b: 0 }); b.push(0, H, d); b.mat(M.pTrim, 0xe9e6da).box(0, V - 0.002, -0.0004, 2 * X, 0.004, 0.0024, { b: 0 }); printed(b, t, 0, 0.0315, -0.0045, fit(t, 0.0225, 2 * X - 0.05), ink, 0.21); printed(b, u, 0, 0.0105, -0.0045, fit(u, 0.0118, 2 * X - 0.03), ink, 0.2);
  if (p.n) { b.push(X - 0.022, V - 0.006, -0.005, 0, 0, 14); b.mat(M.pTrim, 0xe8b92c).cyl([0, 0, 0], [0, 0, -0.0015], 0.0195, 0.0195, 14); stencil(b, 'NEW', 0, 0, -0.005, 0.0128, 0x7a1512, 0.2); b.pop(); } b.pop();
  b.pop(); b.pop(); const o = { solid: false }, a = (q.tilt * Math.PI) / 180, zz = q.z + D / 2, yy = q.y + (TRAY.up + H / 2) * Math.cos(a) - (D / 2) * Math.sin(a); b.occBox(q.x, yy - H * 0.3, zz, 2 * X - 0.01, H * 0.4, D - 0.03, o);
});

/** where it says something */
export const SHOW: V3 = [(PANE.x0 - 0.02 - CASE.w / 2) / 2, 1.5, -CASE.d - 0.012];
/** what it says there. Only one of them is there at a time */
defProp('vendcode', (b, p) => { b.tess = 1; const t = String(p.t ?? 'CHOOSE'); glowing(b, t, SHOW[0], SHOW[1], SHOW[2], Math.min(0.045, 0.2 / (t.length * 0.74)), 0x7dffb0, 7); });
