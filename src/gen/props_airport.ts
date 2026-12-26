/** Things from airports. They were described as waiting, and most of them do nothing else. Some of the floor does. */
import { V3 } from '../core/math.ts';
import { M, X_ATLASE, X_BELT, X_EMIT, X_OUT } from '../world/mats.ts';
import { uvOf } from '../world/atlas.ts';
import { defProp, num, poster } from './registry.ts';

const STEEL = 0xb9bfc1, DARK = 0x2a2d30;

/** n seats on one beam; -z is where they look. two: the same once more behind it, back to back. miss: one of them is gone */
defProp('gateseats', (b, p) => {
  const n = num(p, 'n', 4), c = num(p, 'c', 0x25282d), two = num(p, 'two', 0), miss = num(p, 'miss', -1), pitch = 0.6, L = n * pitch, z = two ? -0.09 : -0.03; b.tess = b.lo ? 0.6 : 0.25;
  for (const s of two ? [0, 1] : [0]) {
    b.push(0, 0, 0, s * 180); b.mat(M.pMetal, 0xc6cbcd).box(0, 0.33, z - 0.24, L - 0.14, 0.05, 0.07, { b: 0.006 }); for (const e of [-1, 1]) { const x = e * (L / 2 - 0.3); b.box(x, 0.17, z - 0.24, 0.05, 0.3, 0.05, { b: 0.004, skip: 'yY' }).box(x, 0.014, z - 0.26, 0.06, 0.026, 0.52, { b: 0.006, skip: 'y' }); }
    for (let i = 0; i < n; i++) { if (i === miss && !s) continue; const x = (i - (n - 1) / 2) * pitch; b.mat(M.pPlastic, c); b.push(x, 0.425, z - 0.3, 0, 4).box(0, 0, 0, 0.53, 0.07, 0.5, { b: 0.018 }).pop(); b.push(x, 0.45, z - 0.1, 0, 12).box(0, 0.28, 0, 0.53, 0.5, 0.055, { b: 0.018 }).pop(); }
    b.mat(M.pMetal, 0xc6cbcd); for (let i = 0; i <= n; i++) { const x = (i - n / 2) * pitch; b.box(x, 0.615, z - 0.3, 0.042, 0.022, 0.36, { b: 0.006 }).box(x, 0.47, z - 0.2, 0.026, 0.28, 0.026, { b: 0, skip: 'yY' }); }
    b.occBox(0, 0.425, z - 0.3, L, 0.05, 0.44, { solid: false }).occBox(0, 0.72, z - 0.05, L, 0.44, 0.04, { solid: false }); b.pop();
  }
  b.occBox(0, 0.45, two ? 0 : z - 0.28, L, 0.9, two ? 1.24 : 0.6, { light: false });
});

/** hangs from the ceiling and says where the gate is. i: which one, n: from which set of signs, d: how far down. h: it is given from the floor, and that is how high the ceiling is */
defProp('gatesign', (b, p) => {
  const w = num(p, 'w', 1.9), h = w / 5, top = num(p, 'h', 0), d = top ? Math.max(0.06, top - num(p, 'y', 2.72) - h / 2) : num(p, 'd', 0.3), i = num(p, 'i', 0), on = num(p, 'on', 1), y = top - d - h / 2 - 0.02; b.tess = 0.8; b.mat(M.pMetal, 0x9aa0a3); for (const s of [-1, 1]) b.cyl([s * w * 0.36, top - d - 0.01, 0], [s * w * 0.36, top, 0], 0.008, 0.008, 6);
  b.mat(M.pMetal, DARK).box(0, y, 0, w + 0.05, h + 0.05, 0.13, { b: 0.006 }); for (const s of [0, 180]) { b.push(0, y, 0, s); poster(b, (p.n ?? 'gate') + `${i}`, 0, 0, -0.067, w, h, on ? X_ATLASE : undefined, 0xffffff, 2); b.pop(); }
});

/** where everybody is going, and when. hang: from the ceiling, and it can be read from both sides */
defProp('fids', (b, p) => {
  const w = num(p, 'w', 1.7), h = w * 0.6, i = num(p, 'i', 0), hang = num(p, 'hang', 0), top = num(p, 'h', 0), y = !hang ? 0 : top ? Math.min(top - 0.12 - h / 2, 2.3 + h / 2) : -num(p, 'd', 0.3) - h / 2; b.tess = 0.6; b.mat(M.pMetal, DARK).box(0, y, hang ? 0 : -0.045, w + 0.07, h + 0.07, hang ? 0.16 : 0.09, { b: 0.008, skip: hang ? '' : 'Z' });
  if (hang) { b.mat(M.pMetal, 0x9aa0a3); for (const s of [-1, 1]) b.cyl([s * w * 0.36, y + h / 2, 0], [s * w * 0.36, top, 0], 0.012, 0.012, 6); }
  for (const s of hang ? [0, 180] : [0]) { b.push(0, y, 0, s); poster(b, 'board' + i, 0, 0, hang ? -0.082 : -0.092, w, h, X_ATLASE, 0xffffff, 2.4); b.pop(); b.lightRect([0, y, s ? 0.12 : -0.12], [s ? w / 2.2 : -w / 2.2, 0, 0], [0, h / 2.2, 0], [0.34, 0.32, 0.22], 0, 5); }
});

/** somebody will come and get it. k: 0 a shell with grooves, 1 cloth. up: the handle is out, lie: it has fallen over */
defProp('suitcase', (b, p) => {
  const h = num(p, 'h', 0.64), c = num(p, 'c', 0x2f4a63), k = num(p, 'k', 0), up = num(p, 'up', 1), lie = num(p, 'lie', 0), w = Math.round(h * 68) / 100, d = Math.round(h * 40) / 100, y = 0.05 + h / 2; b.tess = 0.16; if (lie) b.push(0, d / 2 + 0.005, -h / 2, 0, 90);
  b.mat(k ? M.pFabric : M.pPlastic, c).box(0, y, 0, w, h, d, { b: 0.035 }); if (!k) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box((i - 2) * w * 0.17, y, s * (d / 2 + 0.002), w * 0.085, h * 0.8, 0.012, { b: 0.005, skip: s < 0 ? 'Z' : 'z' }); else b.box(0, y - h * 0.12, -d / 2 - 0.012, w * 0.78, h * 0.5, 0.03, { b: 0.012, skip: 'Z' });
  b.mat(M.pPlastic, 0x16181a).box(0, y, 0, w + 0.003, h + 0.003, 0.014, { b: 0 }).box(0, y + h / 2 + 0.016, 0, 0.16, 0.02, 0.03, { b: 0.006 }); for (const s of [-1, 1]) for (const q of [-1, 1]) b.cyl([s * (w / 2 - 0.05) - 0.012, 0.025, q * (d / 2 - 0.045)], [s * (w / 2 - 0.05) + 0.012, 0.025, q * (d / 2 - 0.045)], 0.025, 0.025, 10);
  if (up && !lie) { b.mat(M.pMetal, 0xb6bbbd); for (const s of [-1, 1]) b.box(s * 0.075, y + h / 2 + 0.17, d / 2 - 0.05, 0.014, 0.36, 0.01, { b: 0, skip: 'y' }); b.mat(M.pPlastic, 0x16181a).box(0, y + h / 2 + 0.355, d / 2 - 0.05, 0.19, 0.026, 0.03, { b: 0.008 }); }
  poster(b, 'tag', w * 0.24, y + h / 2 - 0.1, -d / 2 - (k ? 0.03 : 0.012), 0.05, 0.1); b.occBox(0, y, 0, w, h, d); if (lie) b.pop();
});

/** for what one cannot carry. n of them, pushed into each other */
defProp('bagtrolley', (b, p) => {
  const n = num(p, 'n', 1), c = num(p, 'c', 0x2f5f8a); b.tess = 0.4;
  for (let i = 0; i < n; i++) { b.push(0, 0, i * 0.27); b.mat(M.pMetal, 0xc3c8ca); for (const s of [-1, 1]) b.tube([[s * 0.2, 0.13, -0.5], [s * 0.26, 0.15, 0.2], [s * 0.27, 0.2, 0.36], [s * 0.26, 0.98, 0.5]], 0.014, 6); for (let j = 0; j < 4; j++) b.box(0, 0.145, -0.42 + j * 0.2, 0.46, 0.012, 0.05, { b: 0 }); b.box(0, 0.6, 0.4, 0.5, 0.02, 0.03, { b: 0 }).box(0, 0.62, 0.3, 0.44, 0.008, 0.2, { b: 0 }).box(0, 0.7, 0.2, 0.44, 0.16, 0.008, { b: 0 });
    b.mat(M.pPlastic, c).box(0, 0.4, 0.37, 0.5, 0.26, 0.012, { b: 0.003 }).cyl([-0.28, 1.0, 0.505], [0.28, 1.0, 0.505], 0.019, 0.019, 10); b.mat(M.pPlastic, 0x16181a); for (const [x, z] of [[0, -0.46], [-0.24, 0.3], [0.24, 0.3]]) b.cyl([x - 0.016, 0.06, z], [x + 0.016, 0.06, z], 0.06, 0.06, 12); b.pop(); }
  b.occBox(0, 0.5, (n - 1) * 0.135 + 0.02, 0.56, 1, 1.05 + (n - 1) * 0.27, { light: false }).occBox(0, 0.14, (n - 1) * 0.135 - 0.04, 0.44, 0.02, 0.9 + (n - 1) * 0.27, { solid: false });
});

/** a floor that goes by itself, towards -z. l: how long, v: how fast in m/s, 0 when it has stopped. e0, e1: 0 when it has no beginning or no end, because another piece of it is there */
defProp('travelator', (b, p) => {
  const l = num(p, 'l', 16.8), v = num(p, 'v', 0.65), Y = 0.035, e = l / 2, k = 0.55, H = 0.9, X = 0.585, e0 = num(p, 'e0', 1), e1 = num(p, 'e1', 1), za = e - (e0 ? k : 0), zb = -e + (e1 ? k : 0), wa = e - (e0 ? 0.46 : 0), wb = -e + (e1 ? 0.46 : 0), wm = (wa + wb) / 2, wl = wa - wb, caps = [...(e0 ? [1] : []), ...(e1 ? [-1] : [])]; b.tess = 1.2;
  b.emit(X_BELT, 0xffffff, v).quad([-0.51, Y, za], [0.51, Y, za], [0.51, Y, zb], [-0.51, Y, zb], [0, -za, 1.02, -zb], 0.9);
  for (const s of caps) { // where it comes out of the floor, and where it goes back in
    b.mat(M.pMetal, 0xaab0b2).box(0, Y / 2, s * (e - k / 2), 1.02, Y, k, { b: 0, skip: 'yxX' }); b.mat(M.edgeYellow).box(0, Y + 0.001, s * (e - k + 0.03), 1.02, 0.004, 0.05, { b: 0, skip: 'yxX' }); b.mat(M.pMetal, 0x33373a); for (let i = 0; i < 9; i++) b.box((i - 4) * 0.11, Y + 0.0005, s * (e - k / 2 - 0.02), 0.012, 0.003, k - 0.2, { b: 0, skip: 'y' });
  }
  for (const s of [-1, 1]) {
    b.mat(M.pMetal, 0x9fa6a8).box(s * (0.51 + 0.05), 0.05, wm, 0.1, 0.1, wl + 0.31 * caps.length, { b: 0, skip: caps.length ? 'y' : 'yzZ' }); b.mat(M.pMetal, STEEL).box(s * X, 0.47, wm, 0.034, 0.76, wl, { b: 0, skip: 'yYzZ' });
    const E = e - 0.16, arc = (z: number, q: number): V3[] => Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 6) * Math.PI - Math.PI / 2; return [s * X, 0.49 + Math.sin(a) * 0.4, z + q * Math.cos(a) * 0.3]; }); const A: V3[] = e0 ? arc(E - 0.3, 1) : [[s * X, 0.89, e]], B: V3[] = e1 ? arc(-E + 0.3, -1).reverse() : [[s * X, 0.89, -e]], a0 = e0 ? E - 0.3 : e, a1 = e1 ? -E + 0.3 : -e, m = Math.max(1, Math.round((a0 - a1) / 1.4)), mid = Array.from({ length: m - 1 }, (_, i): V3 => [s * X, 0.89, a0 - ((i + 1) / m) * (a0 - a1)]); b.mat(M.pPlastic, 0x151617).tube([...A, ...mid, ...B], 0.034, 7);
    b.mat(M.pMetal, STEEL); for (const q of caps) for (const f of [-1, 1]) b.surf(8, 1, (u, k) => { const a = (u - 0.5) * Math.PI; return [s * X + f * 0.017, 0.49 + Math.sin(a) * 0.4, q * (E - 0.3 + Math.cos(a) * 0.3 * k)]; }, { flip: f * q < 0 });
    for (const q of caps) { b.emit(X_EMIT, v ? (q > 0 ? 0x35f07a : 0xff3524) : 0x553020, v ? 3 : 0.5); b.box(s * (X - 0.02), 0.55, q * (E - 0.12), 0.01, 0.05, 0.05, { b: 0, skip: s > 0 ? 'X' : 'x' }); }
    b.occBox(s * X, 0.47, wm, 0.034, 0.8, wl + 0.21 * caps.length, { solid: false }).occBox(s * X, H / 2, wm, 0.09, H, wl + 0.29 * caps.length, { light: false });
  }
  b.occBox(0, Y / 2, (za + zb) / 2, 1.0, Y, za - zb, { light: false, run: v }); for (const s of caps) b.occBox(0, Y / 2, s * (e - k / 2), 1.0, Y, k, { light: false });
});

/** the belt that brings back what was taken away. l,w: how large, v: how fast */
defProp('carousel', (b, p) => {
  const l = num(p, 'l', 7.2), w = num(p, 'w', 3), v = num(p, 'v', 0.4), bw = 0.86, R = w / 2 - bw / 2 - 0.06, s = (l - w) / 2, y = 0.42, len = 4 * s + 2 * Math.PI * R, fit = (Math.round(len / 0.4) * 0.4) / len; b.tess = 0.5;
  /** once around it, at distance r from the line in its middle */
  const at = (t: number, r: number, h: number): V3 => { let q = (((t % 1) + 1) % 1) * len; const a = 2 * s, c = Math.PI * R, k = R + r; if (q < a) return [k, h, s - q]; q -= a; if (q < c) { const n = q / R; return [Math.cos(n) * k, h, -s - Math.sin(n) * k]; } q -= c; if (q < a) return [-k, h, -s + q]; q -= a; const n = q / R; return [-Math.cos(n) * k, h, s + Math.sin(n) * k]; };
  const turn = Math.round(len / 0.32), ring = (r0: number, h0: number, r1: number, h1: number): void => { b.surf(turn, 1, (u, q) => at(u, r0 + (r1 - r0) * q, h0 + (h1 - h0) * q), { uv: (u, q) => [q * Math.hypot(r1 - r0, h1 - h0), u * len] }); };
  b.emit(X_BELT, 0xffffff, v).surf(turn, 2, (u, q) => at(u, bw * (0.5 - q), y + (q - 0.5) * 0.05), { uv: (u, q) => [q * bw, u * len * fit] }); const o = bw / 2;
  b.mat(M.pMetal, STEEL); ring(o + 0.07, 0.02, o + 0.07, y + 0.035); ring(o + 0.07, y + 0.035, o - 0.01, y + 0.035); b.mat(M.pPlastic, 0x1b1d1f); ring(o + 0.075, 0.1, o + 0.1, 0.16); ring(o + 0.1, 0.16, o + 0.075, 0.22);
  b.mat(M.pMetal, 0xc9ced0); ring(-o + 0.02, y + 0.03, -o - 0.02, y + 0.16); const r = R - o - 0.02; b.mat(M.pMetal, 0x8f979a); b.box(0, y + 0.15, 0, 2 * r, 0.02, 2 * s, { b: 0, skip: 'yzZ', tess: 0.6 }); for (const q of [-1, 1]) b.cyl([0, y + 0.12, q * s], [0, y + 0.157, q * s], r, r, 28, { cap0: false });
  b.occBox(0, y / 2, 0, w - 0.06, y, 2 * s).occCyl(0, s, 0, y, w / 2 - 0.03).occCyl(0, -s, 0, y, w / 2 - 0.03);
});

/** a post with a band to the next one, l metres further along x. end: that one is there as well */
defProp('tape', (b, p) => {
  const l = num(p, 'l', 1.8), c = num(p, 'c', 0x2a4a72), end = num(p, 'end', 0); b.tess = 0.7;
  for (const x of end ? [-l / 2, l / 2] : [-l / 2]) { b.push(x, 0, 0); b.mat(M.pPlastic, 0x1d1f21).lathe(0, 0, [[0.17, 0], [0.17, 0.012], [0.05, 0.035], [0.029, 0.05], [0.029, 0.9]], 14); b.cyl([0, 0.86, 0], [0, 0.97, 0], 0.034, 0.034, 12); b.pop(); b.occCyl(x, 0, 0, 0.97, 0.05); }
  b.mat(M.pFabric, c).box(0, 0.925, 0, l - 0.07, 0.05, 0.004, { b: 0 }); b.occBox(0, 0.6, 0, l, 0.7, 0.03, { light: false });
});

/** one place where one is asked how many pieces one has. 2.4 m wide, its back at z = 0. i: number, on: somebody could be there */
defProp('checkin', (b, p) => {
  const i = num(p, 'i', 0), on = num(p, 'on', 1), c = num(p, 'c', 0x2c4a63), h = 2.5; b.tess = 0.5;
  b.mat(M.pPaint, 0xdfe3e2).box(0, h / 2, -0.06, 2.4, h, 0.12, { b: 0, skip: 'yZ' }); b.mat(M.pPaint, c).box(0, h - 0.22, -0.15, 2.4, 0.44, 0.1, { b: 0.004, skip: 'Z' });
  if (on) poster(b, 'num' + (i % 12), -0.62, h - 0.22, -0.204, 0.56, 0.28, X_ATLASE, 0xffffff, 2.2); else poster(b, 'num' + (i % 12), -0.62, h - 0.22, -0.204, 0.56, 0.28); poster(b, on ? 'sign_wait' : 'sign_noexit', 0.55, h - 0.22, -0.204, 0.54, 0.36, on ? X_ATLASE : undefined, 0xffffff, 1.6);
  b.mat(M.pPaint, 0xe6e9e7).box(-0.5, 0.53, -1.05, 1.16, 1.06, 0.62, { b: 0.012, skip: 'y' }); b.mat(M.pPaint, c).box(-0.5, 0.55, -1.366, 1.1, 0.78, 0.012, { b: 0.003, skip: 'Z' }); b.mat(M.pPlastic, 0x33373a).box(-0.5, 1.075, -1.05, 1.24, 0.03, 0.72, { b: 0.008 }); b.push(-0.72, 1.09, -0.92, 160).mat(M.pPlastic, 0x202224).box(0, 0.2, 0, 0.38, 0.26, 0.03, { b: 0.006 }).box(0, 0.05, 0.02, 0.05, 0.1, 0.05, { b: 0 }).pop();
  // the belt next to it: what is put on it goes through the curtain
  b.mat(M.pMetal, STEEL).box(0.62, 0.14, -0.86, 0.8, 0.28, 1.2, { b: 0.01, skip: 'y' }); b.emit(X_BELT, 0xffffff, 0.02).quad([0.27, 0.285, -0.14], [0.97, 0.285, -0.14], [0.97, 0.285, -1.42], [0.27, 0.285, -1.42], [0, 0, 0.7, 1.28]); b.mat(M.pMetal, 0x8f979a); for (const s of [-1, 1]) b.box(0.62 + s * 0.38, 0.36, -0.8, 0.04, 0.18, 1.3, { b: 0.004, skip: 'y' }); b.mat(M.pPlastic, 0x121314).box(0.62, 0.58, -0.124, 0.74, 0.6, 0.012, { b: 0, skip: 'Z' }); b.mat(M.pFabric, 0x34383b); for (let j = 0; j < 7; j++) b.box(0.32 + j * 0.1, 0.58, -0.137 - (j & 1) * 0.004, 0.096, 0.58, 0.006, { b: 0, skip: 'Z' });
  b.occBox(0, h / 2, -0.06, 2.4, h, 0.12).occBox(-0.5, 0.54, -1.05, 1.2, 1.08, 0.7).occBox(0.62, 0.14, -0.84, 0.82, 0.28, 1.24, { solid: false }).occBox(0.62, 0.3, -0.84, 0.82, 0.6, 1.24, { light: false });
});

/** a small lamp on a stalk at the edge of something wide. c: its colour, i: how much it lights */
defProp('taxilight', (b, p) => {
  const c = num(p, 'c', 0x2f62ff), h = num(p, 'h', 0.34), I = num(p, 'i', 7), on = num(p, 'on', 1), k: V3 = [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]; b.tess = 0.4;
  b.mat(M.pMetal, 0xc9a22e).cyl([0, 0, 0], [0, 0.02, 0], 0.11, 0.1, 14).cyl([0, 0.02, 0], [0, h - 0.09, 0], 0.024, 0.024, 8).cyl([0, h - 0.1, 0], [0, h - 0.05, 0], 0.05, 0.062, 12); if (on) b.emit(X_EMIT, c, 13); else b.mat(M.pPlastic, 0x4a5568); b.sphere(0, h - 0.045, 0, 0.07, 0.095, 0.07, 12, { y0: 0, y1: 0.5 });
  if (on) b.lightSphere([0, h + 0.03, 0], 0.06, [k[0] * k[0] * I * 30, k[1] * k[1] * I * 30, k[2] * k[2] * I * 30], 0, 10); b.occCyl(0, 0, 0, h, 0.05, { light: false });
});
/** the same, let into the ground */
defProp('floorlight', (b, p) => { const c = num(p, 'c', 0x36e07a); b.mat(M.pMetal, 0x8f979a).cyl([0, 0, 0], [0, 0.008, 0], 0.1, 0.09, 16); b.emit(X_EMIT, c, num(p, 'i', 9)).box(0, 0.011, 0, 0.1, 0.006, 0.1, { b: 0, skip: 'y' }); b.lightSphere([0, 0.12, 0], 0.05, [6, 40, 14], 0, 4); });

/** which way the wind goes. There is none in here; it has been told where to point */
defProp('windsock', (b, p) => {
  const h = num(p, 'h', 4), sag = num(p, 'sag', 0.1), L = num(p, 'l', 1.9); b.tess = 0.4; for (let i = 0; i < 5; i++) b.mat(M.pPaint, i & 1 ? 0xe9e7df : 0xc9402a).cyl([0, (i * h) / 5, 0], [0, ((i + 1) * h) / 5, 0], 0.045, 0.045, 12, { cap0: false, cap1: i === 4 }); b.mat(M.pMetal, 0x9aa0a3).cyl([0, 0, 0], [0, 0.03, 0], 0.22, 0.2, 18);
  for (let k = 0; k < 5; k++) b.mat(M.pFabric, k & 1 ? 0xe9e7df : 0xd8601f).surf(18, 3, (u, v) => { const t = (k + v) / 5, a = u * Math.PI * 2, r = 0.21 - 0.11 * t, y = h - 0.2 - sag * t * t * L; return [Math.sin(a) * r, y + Math.cos(a) * r, -0.1 - t * L]; }, { two: true, uv: [1.2, 0.4] }); b.occCyl(0, 0, 0, h, 0.06).occBox(0, h - 0.24, -0.05 - L / 2, 0.3, 0.3, L - 0.1, { solid: false });
});

/** stairs on wheels. Whatever stood at the top of them has left. h: how high they go */
defProp('airstairs', (b, p) => {
  const n = Math.round(num(p, 'h', 2.4) / 0.2), r = 0.2, d = 0.29, w = 1.16, h = n * r, z0 = -(n * d + 1) / 2, z1 = z0 + n * d, c = num(p, 'c', 0xe4e7e5); b.tess = 0.5;
  for (let i = 0; i < n; i++) { const y = (i + 1) * r, z = z0 + (i + 0.5) * d; b.mat(M.pMetal, 0x9aa1a4).box(0, y - 0.02, z, w, 0.04, d + 0.03, { b: 0.004 }).box(0, y - r / 2 - 0.02, z - d / 2 + 0.03, w, r - 0.04, 0.012, { b: 0, skip: 'xXyY' }); b.mat(M.edgeYellow).box(0, y + 0.001, z - d / 2 + 0.012, w, 0.004, 0.04, { b: 0, skip: 'y' }); b.occBox(0, y / 2, z, w, y, d, { light: false }); }
  b.mat(M.pMetal, 0x9aa1a4).box(0, h - 0.03, z1 + 0.5, w, 0.06, 1, { b: 0.004 }); b.occBox(0, h / 2, z1 + 0.5, w, h, 1, { light: false }); const L = Math.hypot(n * d, h), a = (Math.atan2(h, n * d) * 180) / Math.PI;
  for (const s of [-1, 1]) { const x = s * (w / 2 + 0.03); b.mat(M.pPaint, c); b.push(x, h / 2, (z0 + z1) / 2, 0, -a); b.box(0, 0.02, 0, 0.05, 0.3, L + 0.1, { b: 0.006 }); b.mat(M.pMetal, 0xc6cbcd).box(0, 1.0 * Math.cos((a * Math.PI) / 180), 0, 0.035, 0.035, L, { b: 0.006 }).pop(); b.box(x, h + 1.0, z1 + 0.5, 0.035, 0.035, 1, { b: 0.006 }).box(x, h + 0.5, z1 + 0.5, 0.025, 0.025, 1, { b: 0 }); for (const q of [0.05, 0.95]) b.box(x, h + 0.5, z1 + q, 0.035, 1, 0.035, { b: 0 }); for (let i = 1; i < n; i += 3) b.box(x, (i + 0.5) * r + 0.5, z0 + (i + 0.5) * d, 0.03, 1, 0.03, { b: 0 });
    b.mat(M.pPaint, c).box(x, h / 2 - 0.1, z1 + 0.86, 0.08, h - 0.4, 0.08, { b: 0.006 }).box(x, 0.34, (z0 + z1) / 2 + 0.7, 0.08, 0.1, n * d - 0.5, { b: 0.006 }); b.mat(M.pPlastic, 0x17191a); for (const q of [z0 + 1.2, z1 + 0.5]) b.cyl([x + s * 0.02, 0.24, q], [x + s * 0.16, 0.24, q], 0.24, 0.24, 18);
    b.occBox(x, h * 0.75, (z0 + z1) / 2 + n * d * 0.25, 0.08, h * 0.5 + 0.9, n * d * 0.5, { light: false }).occBox(x, h * 0.25 + 0.45, (z0 + z1) / 2 - n * d * 0.25, 0.08, h * 0.5 + 0.9, n * d * 0.5, { light: false }).occBox(x, h + 0.5, z1 + 0.5, 0.08, 1, 1, { light: false }); }
  b.occBox(0, h - 0.05, z1 + 0.5, w, 0.08, 1, { solid: false }); for (let i = 1; i < n; i += 2) b.occBox(0, i * r, z0 + (i + 0.5) * d, w, 0.1, d * 2, { solid: false });
});

/** glass from the floor nearly to the ceiling. Outside it is larger than in here, and there is nothing in it. i: how bright, dark: they have switched it off */
defProp('bigwindow', (b, p) => {
  const w = num(p, 'w', 3.5), h = num(p, 'h', 3), I = num(p, 'i', 3), dark = num(p, 'dark', 0), n = Math.max(1, Math.round(w / 1.2)), f = 0.06, z = -0.012; b.tess = 0.8;
  b.emit(X_OUT, dark ? 0x000000 : 0xffffff, dark ? 1 : I * 0.4).quad([w / 2, 0, z], [-w / 2, 0, z], [-w / 2, h, z], [w / 2, h, z], [0, 0, w, h]);
  b.mat(M.pMetal, 0x767e82); for (let i = 0; i <= n; i++) b.box(-w / 2 + (i * w) / n, h / 2, -0.055, i % n ? f * 0.8 : f, h, 0.11, { b: 0.006, skip: 'Zy' }); for (const y of [0.05, 1.02, h - f / 2]) b.box(0, y, -0.045, w, y > 1 && y < 1.1 ? 0.045 : y < 1 ? 0.1 : f, 0.09, { b: 0.006, skip: 'ZxX' });
  if (!dark) b.lightRect([0, h * 0.55, -0.12], [-w / 2, 0, 0], [0, h * 0.44, 0], [0.8 * I * 0.5, 0.88 * I * 0.5, 0.93 * I * 0.5], 0, 12); b.occBox(0, 0.5, -0.05, w, 1, 0.1, { light: false });
});

/** a door frame without a wall. It is said to know what one has in one's pockets */
defProp('arch', (b, p) => {
  const on = num(p, 'on', 1), w = 0.86, h = 2.06; b.tess = 0.4; b.mat(M.pPlastic, 0xd9dcda); for (const s of [-1, 1]) { b.box(s * (w / 2 + 0.06), h / 2, 0, 0.12, h, 0.56, { b: 0.02, skip: 'y' }); b.emit(X_EMIT, on ? 0x36e07a : 0xff3a28, 3.2); for (const q of [-1, 1]) b.box(s * (w / 2 + 0.06), 1.5, q * 0.281, 0.03, 0.34, 0.004, { b: 0 }); b.mat(M.pPlastic, 0xd9dcda); b.occBox(s * (w / 2 + 0.06), h / 2, 0, 0.12, h, 0.56); } b.box(0, h + 0.09, 0, w + 0.24, 0.18, 0.56, { b: 0.02 }); b.mat(M.pPlastic, 0x17191a).box(0, h + 0.09, -0.283, 0.3, 0.08, 0.006, { b: 0, skip: 'Z' }); b.occBox(0, h + 0.09, 0, w + 0.24, 0.18, 0.56, { solid: false });
});
/** everything has to go through it, one after the other. Along z */
defProp('xray', (b, p) => {
  const v = num(p, 'v', 0.2), L = 3.3; b.tess = 0.5; b.mat(M.pMetal, STEEL).box(0, 0.62, 0, 0.76, 0.12, L, { b: 0.01 }); for (const s of [-1, 1]) for (const q of [-1, 1]) b.box(s * 0.32, 0.28, q * (L / 2 - 0.15), 0.05, 0.56, 0.05, { b: 0 }); b.emit(X_BELT, 0xffffff, v).quad([-0.33, 0.685, L / 2 - 0.05], [0.33, 0.685, L / 2 - 0.05], [0.33, 0.685, -L / 2 + 0.05], [-0.33, 0.685, -L / 2 + 0.05], [0, -(L / 2 - 0.05), 0.66, L / 2 - 0.05]);
  b.mat(M.pPaint, 0xdde0dd).box(0, 0.42, 0, 0.96, 0.8, 1.5, { b: 0.02, skip: 'y' }); for (const s of [-1, 1]) b.box(s * 0.43, 1.0, 0, 0.1, 0.52, 1.5, { b: 0.012 }); b.box(0, 1.32, 0, 0.96, 0.16, 1.5, { b: 0.02 }); b.mat(M.pPlastic, 0x0f1011); for (const s of [-1, 1]) b.quad([s > 0 ? -0.38 : 0.38, 0.69, s * 0.7], [s > 0 ? 0.38 : -0.38, 0.69, s * 0.7], [s > 0 ? 0.38 : -0.38, 1.24, s * 0.7], [s > 0 ? -0.38 : 0.38, 1.24, s * 0.7]); b.mat(M.pFabric, 0x2e3235); for (const s of [-1, 1]) for (let j = 0; j < 7; j++) b.box(-0.33 + j * 0.11, 0.97, s * (0.72 + (j & 1) * 0.005), 0.105, 0.54, 0.006, { b: 0 });
  b.push(0.2, 1.4, 0.45, 60).mat(M.pPlastic, 0x202224).box(0, 0.24, 0, 0.44, 0.3, 0.04, { b: 0.006 }).box(0, 0.05, 0.02, 0.06, 0.12, 0.06, { b: 0 }); b.emit(X_EMIT, 0xff9a4a, 1.1).box(0, 0.24, -0.022, 0.38, 0.24, 0.004, { b: 0, skip: 'Z' }); b.pop(); b.occBox(0, 0.72, 0, 0.96, 1.42, 1.5).occBox(0, 0.62, 0, 0.76, 0.14, L, { solid: false }).occBox(0, 0.4, 0, 0.78, 0.8, L, { light: false });
});

/**
 * A corridor with wings, as far as it has got: it comes out of the wall at z = 0, nose first. l: how far. lit: somebody is in it,
 * flip: they had the description the wrong way round, twin: two of them that grew into each other, m: made of something else, none: it has left
 */
defProp('plane', (b, p) => {
  const L = num(p, 'l', 7.4), lit = num(p, 'lit', 0), flip = num(p, 'flip', 0), twin = num(p, 'twin', 0), skin = num(p, 'm', 0), R = 1.84, N = 3.5, C = 2.34; b.tess = 0.4;
  const one = (dx: number, yaw: number): void => {
    b.push(dx, 0, 0, yaw); if (flip) b.push(0, 2 * C + 0.24, 0, 0, 0, 180);
    /** a point of the skin: d metres behind the tip, at angle a (0 up, 90 to the right as it looks at you), o further out */
    const at = (d: number, a: number, o = 0): V3 => { const t = Math.min(1, d / N), q = R * Math.pow(1 - Math.pow(1 - t, 2.15), 0.56) + o, y = C - 0.46 * Math.pow(1 - t, 2.2); return [-Math.sin(a) * q, y + Math.cos(a) * q * (Math.cos(a) > 0 ? 1 : 0.96), -L + d - (t < 0.02 ? o : 0)]; }, D = Math.PI / 180;
    const patch = (d0: number, d1: number, a0: number, a1: number, nu: number, nv: number, o = 0.012, uv?: (u: number, v: number) => [number, number]): void => { b.surf(nu, nv, (u, v) => at(d0 + (d1 - d0) * v, (a0 + (a1 - a0) * u) * D, o), { uv: uv ?? ((u, v) => [u * (a1 - a0) * D * R, v * (d1 - d0)]), flip: a1 < a0 }); };
    b.mat(skin || M.pPaint, skin ? 0xffffff : 0xe6e9ea); if (skin) b.tri(); const T = [0, 0.012, 0.045, 0.11, 0.22, 0.38, 0.62, 0.92, 1.3, 1.75, 2.3, 2.9, N]; for (let i = 0; i + 1 < T.length; i++) b.surf(40, 1, (u, v) => at(T[i] + (T[i + 1] - T[i]) * v, u * 2 * Math.PI, 0), { uv: (u, v) => [u * 2 * Math.PI * R, T[i] + (T[i + 1] - T[i]) * v] }); const m = Math.max(1, Math.ceil((L - N) / 0.55)); b.surf(40, m, (u, v) => at(N + (L - N) * v, u * 2 * Math.PI, 0), { uv: (u, v) => [u * 2 * Math.PI * R, N + (L - N) * v] });
    if (!skin) { b.mat(M.pPaint, 0x23405c); for (const s of [-1, 1]) { patch(2.2, L - 0.02, s * 103, s * 110, 2, 16, 0.006); patch(3.1, L - 0.02, s * 112, s * 114, 1, 14, 0.006); } }
    // the windows at the front, and those along the sides
    const eye = (a0: number, a1: number, d0: number, d1: number, d2: number, d3: number): void => { b.mat(M.pPlastic, 0x15181a); b.surf(4, 3, (u, v) => { const a = a0 + (a1 - a0) * u, lo = d0 + (d1 - d0) * u, hi = d2 + (d3 - d2) * u; return at(lo + (hi - lo) * v, a * D, 0.012); }, { flip: a1 < a0 }); if (lit) { b.emit(X_EMIT, 0xffd9a0, 0.9); b.surf(3, 2, (u, v) => { const a = a0 + (a1 - a0) * (0.12 + u * 0.76), w = 0.12 + u * 0.76, lo = d0 + (d1 - d0) * w, hi = d2 + (d3 - d2) * w; return at(lo + (hi - lo) * (0.14 + v * 0.72), a * D, 0.02); }, { flip: a1 < a0 }); } };
    for (const s of [-1, 1]) { eye(s * 2, s * 27, 1.0, 1.06, 1.62, 1.68); eye(s * 29, s * 52, 1.08, 1.3, 1.72, 1.95); eye(s * 54, s * 70, 1.42, 1.72, 2.02, 2.2); }
    for (let i = 0, k = Math.floor((L - N - 0.5) / 0.54); i < k; i++) for (const s of [-1, 1]) { const d = N + 0.75 + i * 0.54; if (s > 0 && i === 0) continue; b.mat(M.pMetal, 0xb7bdc0); patch(d - 0.15, d + 0.15, s * 73, s * 85.5, 4, 4, 0.01); if (lit) b.emit(X_EMIT, 0xffd9a0, 1.7); else b.mat(M.pPlastic, 0x1b2024); patch(d - 0.105, d + 0.105, s * 74.6, s * 84, 3, 3, 0.016); }
    // a door, closed, and what it is called
    if (!skin) { b.mat(M.pPlastic, 0x596064); for (const [d0, d1, a0, a1] of [[2.62, 2.65, 62, 116], [3.4, 3.43, 62, 116], [2.62, 3.43, 62, 62.8], [2.62, 3.43, 115.2, 116]]) patch(d0, d1, a0, a1, a1 - a0 > 9 ? 8 : 1, d1 - d0 > 0.2 ? 4 : 1, 0.009); const [u0, v0, u1, v1] = uvOf('livery'); if (L > 6) for (const s of [-1, 1]) { b.mat(202, 0xffffff); patch(3.7, 3.7 + 2.6, s * 57, s * 45, 4, 12, 0.008, (u, v) => [s > 0 ? u0 + (u1 - u0) * v : u1 + (u0 - u1) * v, v0 + (v1 - v0) * u]); } }
    // the wheel it rests its chin on
    b.mat(M.pMetal, 0xb7bdc0).cyl([0, 0.3, -L + 2.5], [0, 0.86, -L + 2.72], 0.06, 0.075, 12); b.mat(M.pPlastic, 0x17191a); for (const s of [-1, 1]) b.cyl([s * 0.07, 0.3, -L + 2.5], [s * 0.24, 0.3, -L + 2.5], 0.3, 0.3, 22); b.mat(M.pMetal, 0xc9ced0); for (const s of [-1, 1]) b.cyl([s * 0.24, 0.3, -L + 2.5], [s * 0.25, 0.3, -L + 2.5], 0.15, 0.13, 14); if (lit) { b.emit(X_EMIT, 0xfff4dc, 15).push(0, 0.98, -L + 2.36, 0, -96).cyl([0, 0, 0], [0, 0.03, 0], 0.09, 0.09, 14).pop(); b.lightRect([0, 0.98, -L + 2.2], [-0.09, 0, 0], [0, 0.09, 0], [380, 350, 300], 0, 13); }
    b.occEll(0, C - 0.12, -L + N, R * 0.93, R * 0.9, N * 0.93).occBox(0, C, -(L - N) / 2, 2.5, 2.5, L - N, { solid: false }).occBox(0, C, -(L - N) / 2, 3.4, 1.4, L - N, { solid: false }).occBox(0, C, -(L - N) / 2, 1.4, 3.4, L - N, { solid: false }); b.occBox(0, C, -(L - 2) / 2, 3.1, 2 * C, L - 2, { light: false }).occBox(0, C, -L + 1.25, 2.0, 2 * C, 1.7, { light: false }); if (flip) b.pop(); b.pop();
  };
  if (num(p, 'none', 0)) { b.emit(X_EMIT, 0x000000, 0).surf(40, 1, (u, v) => { const a = u * 2 * Math.PI; return [Math.sin(a) * R * v, C + Math.cos(a) * R * v, -0.012]; }, { flip: true }); b.occBox(0, C, -0.1, 3, 3, 0.1, { solid: false }); } else if (twin) { one(-1.05, 12); one(1.05, -12); } else one(0, 0);
  // where it comes through: rubber, as around the end of the bridge one walks in through
  b.mat(M.pFabric, 0x2b2e31); for (const x of twin ? [-1.05, 1.05] : [0]) b.surf(48, 6, (u, v) => { const a = -u * 2 * Math.PI, q = v * Math.PI, r = R + 0.02 + Math.sin(q) * 0.16; return [x + Math.sin(a) * r, C + (flip ? 0.24 : 0) + Math.cos(a) * r, -0.16 + Math.cos(q) * 0.15]; }, { two: true, uv: [11, 0.5] });
});
