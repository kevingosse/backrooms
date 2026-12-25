/** WHAT GOES WITH THE OPENINGS in world/deep.ts: a floor that has been cut through, and what one can push into it. */
import { RNG } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { under } from './props_left.ts';
import { PROPS, defProp, num } from './registry.ts';

const TAU = Math.PI * 2;

/**
 * A floor that has been cut through, w x l and h thick (m), seen from inside. It begins at the ceiling below. fm, cm: what the floor and what the ceiling is made of. k 0: boards on joists, 1: concrete.
 * There is nothing behind it but itself: the cells next to the opening are solid, and nobody sees how far these joists go
 */
defProp('cutfloor', (b, p, r) => {
  const W = num(p, 'w', 2.4), L = num(p, 'l', 2.4), H = num(p, 'h', 0.4), k = num(p, 'k', 0), fm = num(p, 'fm', M.carpetY), cm = num(p, 'cm', M.ceilY), soft = num(p, 'soft', 1); b.tess = 0.3;
  for (let d = 0; d < 4; d++) {
    const len = d & 1 ? L : W, z = (d & 1 ? W : L) / 2, q = new RNG(r.int(1 << 20)), a = [q.range(0, 6), q.range(0, 6), q.range(0, 6)]; b.push(0, 0, 0, d * 90);
    // what one walks on hangs over a little, and nobody has cut it straight
    const lip = (x: number): number => (soft ? 0.011 + 0.005 * Math.sin(x * 9 + a[0]) + 0.003 * Math.sin(x * 31 + a[1]) + 0.0015 * Math.sin(x * 83 + a[2]) : 0.004), n = soft ? 64 : 4, t = soft ? 0.012 : 0.018;
    b.mat(fm).surf(n, 1, (u, v) => { const x = (0.5 - u) * len; return [x, H - t + v * t, z - lip(x) * (0.72 + 0.28 * v)]; }, { uv: [len, t] }); b.surf(n, 1, (u, v) => { const x = (u - 0.5) * len; return [x, H + 0.0004, z + 0.002 - v * (lip(x) + 0.002)]; }, { uv: [len, 0.02] }); b.surf(n, 1, (u, v) => { const x = (u - 0.5) * len; return [x, H - t, z - lip(x) * 0.72 * (1 - v)]; }, { uv: [len, 0.02] });
    if (k) {
      b.mat(M.concWall, 0xb9b6ae).tri().quad([len / 2, 0.014, z - 0.0015], [-len / 2, 0.014, z - 0.0015], [-len / 2, H - t, z - 0.0015], [len / 2, H - t, z - 0.0015]);
      for (const y of [0.062, H - 0.07]) for (let x = -len / 2 + 0.09; x < len / 2 - 0.05; x += 0.15) { const e = q.range(-0.012, 0.012), l = q.chance(0.2) ? q.range(0.02, 0.07) : 0.004; b.mat(M.pPaint, 0x7d4a2f).cyl([x + e, y, z], [x + e, y, z - l], 0.0065, 0.0065, 7, { cap0: false }); }
      const x = q.range(-0.25, 0.25) * len; b.mat(M.pPaint, 0x5f6466).cyl([x, H * 0.52, z + 0.05], [x, H * 0.52, z - 0.02], 0.036, 0.036, 16, { cap0: false, cap1: false }); b.mat(M.blackout).surf(12, 1, (u, v) => { const s = u * TAU; return [x + Math.cos(s) * 0.034 * (1 - v * 0.98), H * 0.52 + Math.sin(s) * 0.034 * (1 - v * 0.98), z - 0.004]; }, { two: true });
    } else {
      b.mat(M.pFabric, 0x9a8d92).box(0, H - 0.017, z + 0.02, len, 0.01, 0.05, { b: 0 }); const top = H - 0.022, low = top - 0.024; // felt, boards, and what carries them
      b.mat(M.ply, 0xe4c79a).tri().box(0, (top + low) / 2, z + 0.148, len, 0.024, 0.3, { b: 0, skip: 'xXZY' }); if (!(d & 1)) { b.mat(M.pPaint, 0x3a2a1a); for (let x = -len / 2 + q.range(0.04, 0.12); x < len / 2; x += 0.138) b.quad([x + 0.0016, low, z - 0.0035], [x - 0.0016, low, z - 0.0035], [x - 0.0016, top, z - 0.0035], [x + 0.0016, top, z - 0.0035]); }
      b.mat(M.blackout).quad([len / 2, 0.01, z + 0.27], [-len / 2, 0.01, z + 0.27], [-len / 2, low, z + 0.27], [len / 2, low, z + 0.27], undefined, 9);
      const foot = 0.058; if (d & 1) { b.mat(M.ply, 0xcfa56c).tri().box(0, (low + foot) / 2, z + 0.019, len, low - foot, 0.04, { b: 0, skip: 'xXZ', grain: 'x' }); b.mat(M.pPaint, 0x6e5230); for (let i = 0; i < 5; i++) { const x = q.range(-0.46, 0.46) * len, y = q.range(0.12, low - 0.05); b.surf(10, 1, (u, v) => { const s = -u * TAU; return [x + Math.cos(s) * 0.013 * (1 - v * 0.98), y - Math.sin(s) * 0.009 * (1 - v * 0.98), z - 0.0045]; }, { two: true }); } }
      else {
        const m = Math.max(2, Math.round(len / 0.4)), at = (i: number): number => -len / 2 + 0.031 + (i / m) * (len - 0.062);
        for (let i = 0; i <= m; i++) b.mat(M.ply, i & 1 ? 0xc99c62 : 0xd2aa72).tri().box(at(i), (low + foot) / 2, z + 0.128, 0.06, low - foot, 0.26, { b: 0, skip: 'ZyY' });
        for (let i = 0; i < m; i++) { const x0 = at(i) + 0.03, x1 = at(i + 1) - 0.03, w = q.next(); if (w < 0.55) { const s = q.range(0, 9), c = q.pick([0xd8bd6e, 0xcfae62, 0xdcc78a]); b.mat(M.pWool, c).tri().surf(9, 7, (u, v) => { const x = x1 + (x0 - x1) * u, y = foot + (low - foot) * v; return [x, y, z + 0.03 - Math.sin(u * Math.PI) ** 0.5 * Math.sin(v * Math.PI) ** 0.5 * (0.032 + 0.009 * Math.sin(u * 7 + s) * Math.cos(v * 5 + s))]; }); }
          else if (w < 0.78) { const y = q.range(0.12, 0.26), x = (x0 + x1) / 2; b.mat(M.pPaint, 0xb4703f).cyl([x, y, z + 0.26], [x, y, z - 0.012], 0.011, 0.011, 10, { cap0: false }); }
          else { const y = q.range(0.1, 0.2), x = (x0 + x1) / 2; b.mat(M.pPlastic, 0xd9d6cc).tube([[x, y, z + 0.26], [x + 0.01, y - 0.01, z + 0.05], [x + 0.03, y - 0.05, z - 0.03], [x + 0.035, y - 0.1, z - 0.035]], 0.0055, 7); for (const [e, c] of [[-0.005, 0x8c3a20], [0.005, 0x2b57a0]]) b.mat(M.pPlastic, c).tube([[x + 0.035 + e, y - 0.095, z - 0.035], [x + 0.035 + e * 2.4, y - 0.13, z - 0.04]], 0.0022, 5); } }
      }
      b.mat(M.pPaint, 0x9c9a92).box(0, 0.036, z + 0.017, len, 0.042, 0.036, { b: 0, skip: 'xXZ' });
    }
    b.mat(cm).box(0, 0.0075, z + 0.145, len, 0.013, 0.3, { b: 0, skip: 'xXZY' }); b.mat(M.pTrim, 0x6b6357).quad([-len / 2, 0.014, z + 0.295], [len / 2, 0.014, z + 0.295], [len / 2, 0.014, z - 0.005], [-len / 2, 0.014, z - 0.005], undefined, 9); /* nobody has dusted up there */ b.pop();
  }
});

/** and what has been cut out: a piece of a floor, w x w and h thick, on its edge, leaning against the wall behind it. What one walks on is in front */
defProp('floorpiece', (b, p, r) => {
  const W = num(p, 'w', 1.2), H = num(p, 'h', 0.2), fm = num(p, 'fm', M.carpetY), cm = num(p, 'cm', M.ceilY), k = H / 0.4, T = 0.012, B = 0.02; b.tess = 0.3; b.push(0, 0.004, 0, 0, 0, r.range(-0.5, 0.5)).push(0, 0, 0, 0, 7); const z0 = -H / 2, y1 = W;
  b.mat(fm).box(0, y1 / 2, z0 + T / 2, W, W, T, { b: 0 }); b.mat(M.pFabric, 0x9a8d92).box(0, y1 / 2, z0 + T + 0.004, W - 0.012, W - 0.01, 0.008, { b: 0, skip: 'zZ' }); b.mat(M.ply, 0xe4c79a).tri().box(0, y1 / 2, z0 + T + 0.008 + B / 2, W - 0.004, W - 0.004, B, { b: 0, skip: 'z' });
  const a = z0 + T + 0.008 + B, e = H / 2 - 0.022 * k, n = 4; for (let i = 0; i <= n; i++) { const x = -W / 2 + 0.03 * k + 0.004 + (i / n) * (W - 0.06 * k - 0.008); b.mat(M.ply, i & 1 ? 0xc99c62 : 0xd2aa72).tri().box(x, y1 / 2, (a + e) / 2, 0.06 * k, W - 0.006, e - a, { b: 0, skip: 'zZ', grain: 'y' }); }
  for (let i = 0; i < n; i++) if (r.chance(0.7)) { const x = -W / 2 + ((i + 0.5) / n) * W, w = (W / n - 0.075 * k) / 2; b.mat(M.pWool, r.pick([0xd8bd6e, 0xcfae62, 0xdcc78a])).tri().box(x, y1 / 2 + r.range(-0.01, 0.01), (a + e) / 2, w * 2, W - 0.03, (e - a) * 0.86, { b: 0.012 }); }
  b.mat(M.pPaint, 0x9c9a92); for (const y of [0.04 * k, W * 0.5, W - 0.04 * k]) b.box(0, y, e + 0.01 * k, W - 0.004, 0.05 * k, 0.018 * k, { b: 0 }); b.mat(cm).box(0, y1 / 2, H / 2 - 0.006, W, W, 0.012, { b: 0 });
  b.pop().pop(); b.occBox(0, W / 2, W * 0.06, W, W, H + 0.04);
});
/** something one can push about, tip over and drop: built about its own middle, which is cy above its feet. Nothing to bump into and no shadow. pit, rol: how it lies. rad: it is not going anywhere */
defProp('adrop', (b, p, r) => {
  const { of, cy, pit, rol, rad, ...q } = p, a = b.occ.length, c = b.col.length, l = b.lights.length; b.push(0, 0, 0, 0, num(p, 'pit', 0), num(p, 'rol', 0)).push(0, -num(p, 'cy', 0.45), 0); PROPS[String(of)](b, q, r); b.pop().pop(); b.occ.length = a; b.col.length = c; b.lights.length = l; void cy; void pit; void rol;
  if (rad) b.occEll(0, 0, 0, Number(rad), 0.24, Number(rad));
});
/** a ball for children, also about its middle */
defProp('kickball', (b, p) => {
  const R = num(p, 'r', 0.14); b.tess = 0.05; b.push(0, 0, 0, 24, 31, 17); const zone = (v0: number, v1: number, n: number, c: number): void => { b.mat(M.pPlastic, c).surf(40, n, (u, v) => { const a = -u * TAU, t = v0 + (v1 - v0) * v, m = Math.cos(t) * R; return [Math.cos(a) * m, Math.sin(t) * R, Math.sin(a) * m]; }, { uv: [R * 5, R * (v1 - v0)] }); }, H = Math.PI / 2;
  zone(0.22, H, 11, num(p, 'c', 0xb8281f)); zone(-0.22, 0.22, 5, 0xeee8d6); zone(-H, -0.22, 11, num(p, 'c2', 0x23508f));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.mat(M.pPlastic, 0x23508f).surf(10, 1, (u, v) => { const s = u * TAU, k = (Math.round(u * 10) & 1 ? 0.11 : 0.055) * (1 - v * 0.99), e = a + Math.cos(s) * k * 1.25, t = Math.sin(s) * k * 1.25, m = Math.cos(t) * R * 1.004; return [Math.cos(e) * m, Math.sin(t) * R * 1.004, Math.sin(e) * m]; }, { two: true }); }
  b.pop();
});
/** and the shadow of either, which stays on the floor */
defProp('floorshade', (b, p) => { under(b, num(p, 'r', 0.18), num(p, 'k', 5)); });

/** the opening has been filled. Chairs, from the ceiling below up to this one, and the next one begins where this one ends */
defProp('chairjam', (b, p, r) => {
  const W = num(p, 'w', 2.4), H = num(p, 'high', 3.1), n = 7, C = [0.24, 0.47, 0.24], occ = b.occ.length, col = b.col.length;
  for (let j = 0; j < n; j++) for (let i = 0; i < 6; i++) {
    const y = ((j + 0.5) / n) * H + r.range(-0.07, 0.07), a = (i / 5) * TAU + j * 0.63, R = i < 5 ? 0.66 : 0, yaw = r.range(0, 360), pit = r.pick([0, 90, 180, 270]) + r.range(-38, 38), rol = r.range(-34, 34); let x = Math.cos(a) * R + r.range(-0.08, 0.08), z = Math.sin(a) * R + r.range(-0.08, 0.08);
    // how far it reaches. Where it goes through a floor it has to keep to the opening
    const ty = (yaw * Math.PI) / 180, tp = (pit * Math.PI) / 180, tr = (rol * Math.PI) / 180; let ex = 0, ez = 0; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const x0 = sx * C[0], y0 = sy * C[1], z0 = sz * C[2], x1 = x0 * Math.cos(tr) - y0 * Math.sin(tr), y1 = x0 * Math.sin(tr) + y0 * Math.cos(tr), z2 = y1 * Math.sin(tp) + z0 * Math.cos(tp); ex = Math.max(ex, Math.abs(x1 * Math.cos(ty) - z2 * Math.sin(ty))); ez = Math.max(ez, Math.abs(x1 * Math.sin(ty) + z2 * Math.cos(ty))); }
    const near = Math.min(Math.abs(y - 0.2), Math.abs(y - 0.2 - H)), room = W / 2 - (near < 0.75 ? 0.03 : -0.14); x = Math.max(-room + ex, Math.min(room - ex, x)); z = Math.max(-room + ez, Math.min(room - ez, z));
    b.push(x, y, z, yaw, pit, rol).push(0, -0.45, 0); PROPS.chair(b, { wood: 1, c: num(p, 'c', 0xa9825a) }, r); b.pop().pop(); b.occ.length = occ + j * 6 + i; b.col.length = col; b.occEll(x, y, z, 0.2, 0.2, 0.2, { solid: false });
  }
  b.occBox(0, H / 2, 0, W + 0.1, H, W + 0.1, { light: false });
});
