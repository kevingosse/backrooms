/** WHAT GOES WITH THE OPENINGS in world/deep.ts: a floor that has been cut through, and what one can push into it. */
import { RNG } from '../core/rng.ts';
import type { MB } from '../build/mb.ts';
import type { V3 } from '../core/math.ts';
import { M, X_EMIT } from '../world/mats.ts';
import { under } from './props_left.ts';
import { receiver } from './props_rooms.ts';
import { PROPS, defProp, num } from './registry.ts';

const TAU = Math.PI * 2;

/** what there is under a lawn, as far as the next ceiling: roots, earth, a few stones, and somebody who lives there. One side of it, len wide, facing -z at z */
function earth(b: MB, len: number, z: number, top: number, r: RNG): void {
  const a = Array.from({ length: 6 }, () => r.range(0, 9)), back = (x: number, y: number): number => 0.006 + 0.011 * (1 + Math.sin(x * 7 + a[0] + 2 * Math.sin(y * 19 + a[1]))) * (0.6 + 0.4 * Math.sin(x * 23 + y * 31 + a[2])) + 0.004 * Math.sin(x * 61 + a[3]) * Math.sin(y * 57 + a[4]), low = 0.014;
  b.mat(M.sand, 0x7c5a3c).tri().surf(56, 12, (u, v) => { const x = (0.5 - u) * (len + 0.006), y = low + (top - low) * v, e = Math.min(1, Math.min(u, 1 - u) * len * 22); return [x, y, z + back(x, y) * e + 0.001]; }, { color: (u, v) => { const d = (1 - v) * (top - low) + 0.012 * Math.sin(u * len * 5 + a[5]); return d < 0.055 ? 0x3a2a1c : d < 0.17 ? 0x6b4a30 : d < 0.27 ? 0x86603e : 0x9d7a52; } });
  for (let i = 0; i < 11; i++) { const s = r.range(0.012, 0.034), x = r.range(-0.47, 0.47) * len, y = r.range(low + 0.05, top - 0.1); b.mat(M.pTrim, r.pick([0x8d8578, 0x6f6a62, 0xa59b8a, 0x7b6b58])).sphere(x, y, z + back(x, y) + s * 0.25, s * 1.3, s * 0.8, s * 0.75, 8); }
  for (let i = 0; i < 26; i++) { const x = r.range(-0.48, 0.48) * len, y = top - r.range(0.01, 0.16), l = r.range(0.03, 0.12), s = r.range(-0.05, 0.05); b.mat(M.pTrim, r.pick([0xb79a6a, 0x9b7c50, 0xcdb68a])).tube([[x, y, z + 0.03], [x + s * 0.3, y - l * 0.1, z - l * 0.22], [x + s * 0.8, y - l * 0.55, z - l * 0.36], [x + s, y - l * 1.1, z - l * 0.34]], r.range(0.0012, 0.0032), 5); }
  if (r.chance(0.6)) { const x = r.range(-0.3, 0.3) * len, y = top - r.range(0.1, 0.16); b.mat(M.pPlastic, 0xb77a70).tube([[x, y, z + 0.03], [x + 0.006, y - 0.004, z - 0.012], [x + 0.018, y - 0.022, z - 0.021], [x + 0.014, y - 0.046, z - 0.018], [x + 0.022, y - 0.066, z - 0.024]], 0.0034, 7); }
  for (let i = 0; i < 120; i++) { const x = (r.next() - 0.5) * len, l = r.range(0.02, 0.055), w = r.range(0.0018, 0.0032), s = r.range(-0.02, 0.02), y = top + 0.012; b.mat(M.pTrim, r.pick([0x55802f, 0x6b9440, 0x456f28, 0x86a552])).quad([x + w + s, y - l * 0.55, z - l * 0.72 - 0.008], [x - w * 0.2 + s, y - l * 0.55, z - l * 0.72 - 0.008], [x - w, y, z - 0.006], [x + w, y, z - 0.006], undefined, 9); }
}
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
    if (k === 2) earth(b, len, z, H - t, q); else if (k) {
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

/** nothing to be seen that way. up: that is upwards */
defProp('shaftend', (b, p) => { const w = num(p, 'w', 2.4) / 2, l = num(p, 'l', w * 2) / 2; b.tess = 9; b.emit(X_EMIT, 0x000000, 0); if (num(p, 'up', 0)) b.quad([-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l]); else b.quad([-w, 0, l], [w, 0, l], [w, 0, -l], [-w, 0, -l]); });

/**
 * What has gone over the edge, and hangs down on the other side. The edge is at z 0.04, and whatever it belongs to is at +z. k: 0 a telephone, and somebody has let go of it, 1 a chain. There is a collar at the end of it, and it is shut,
 * 2 a cable. It is plugged into nothing. l: how much of it lies on the floor, dn: how far down it goes (m)
 */
defProp('overedge', (b, p, r) => {
  const k = num(p, 'k', 0), l = num(p, 'l', 1), dn = num(p, 'dn', 1.2), a = r.range(0, 6), h = k === 1 ? 0.013 : 0.009, e = 0.04, s0 = num(p, 'sway', 0.1); b.tess = 0.3;
  /** along it, from where it begins (0) to its end (1). It lies there, bends down, and hangs */
  const all = l + dn, at = (t: number): V3 => { const s = t * all, u = s - l; if (u < -0.03) { const f = s / l; return [s0 * Math.sin(f * 5 + a) * Math.sin(f * Math.PI), h, e + l - s]; } const q = Math.min(1, (u + 0.03) / 0.09), g = (q * Math.PI) / 2; return [0, h - (q < 1 ? 0.05 * (1 - Math.cos(g)) : u - 0.01), e + 0.03 - 0.058 * Math.sin(g)]; };
  if (k === 1) {
    b.mat(M.pMetal, 0x8d9290); const n = Math.round(all / 0.052); for (let i = 0; i < n; i++) { const p0 = at(i / n), p1 = at((i + 1) / n), d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], yaw = (Math.atan2(d[0], -d[2]) * 180) / Math.PI, pitch = (Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180) / Math.PI; b.push((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, yaw, pitch, i & 1 ? 90 : 0).box(0, 0, 0, 0.024, 0.006, 0.058, { b: 0 }).pop(); }
    const f = at(1); b.mat(M.pFabric, 0x7a2f28).surf(22, 1, (u, v) => { const q = u * TAU; return [f[0] + (v - 0.5) * 0.028, f[1] - 0.095 + Math.cos(q) * 0.095, f[2] + Math.sin(q) * 0.095]; }, { two: true }); b.mat(M.pMetal, 0xb7a25a).box(f[0], f[1] - 0.004, f[2], 0.034, 0.012, 0.02, { b: 0.002 }); return;
  }
  if (k === 2) { b.mat(M.pPlastic, num(p, 'c', 0x23252a)); b.tube(Array.from({ length: 46 }, (_, i) => at(i / 45)), 0.0085, 7, false); const f = at(1); b.box(f[0], f[1] - 0.02, f[2], 0.034, 0.05, 0.026, { b: 0.006 }); b.mat(M.pMetal, 0xc9cbc9); for (const s of [-1, 1]) b.cyl([f[0] + s * 0.0095, f[1] - 0.044, f[2]], [f[0] + s * 0.0095, f[1] - 0.064, f[2]], 0.0024, 0.0024, 6); return; }
  const c = num(p, 'c', 0x8c2f27); b.push(0, 0, e + l + 0.1, 180); b.mat(M.pPlastic, c).push(0, 0.035, 0, 0, -12).box(0, 0, 0, 0.19, 0.06, 0.2, { b: 0.014 }).pop(); b.mat(M.pPlastic, 0xe2ddcc); for (let i = 0; i < 12; i++) b.push(0.03, 0.078, 0, 0, -12).box(-0.03 + (i % 3) * 0.03, 0, 0.05 - ((i / 3) | 0) * 0.027, 0.02, 0.008, 0.016, { b: 0.002 }).pop(); b.pop();
  b.mat(M.pPlastic, c).tube(Array.from({ length: Math.round(all * 150) }, (_, i, ) => { const t = i / (all * 150), q = at(t), u = i * 1.35, R = 0.0062; return (t * all > l ? [q[0] + Math.cos(u) * R, q[1], q[2] + Math.sin(u) * R] : [q[0] + Math.cos(u) * R, q[1] + Math.sin(u) * R * 0.5, q[2]]) as V3; }), 0.0027, 5); const f = at(1); b.push(f[0], f[1] - 0.09, f[2] - 0.005, 74, 86, 0); receiver(b); b.pop();
});
