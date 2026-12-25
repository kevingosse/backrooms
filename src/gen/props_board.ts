/**
 * THE BOARD ROOM. What somebody has furnished who knew this much: that the board meets there, that it has members, that the chair sits at the head of the table
 * and that nobody may come in while they are at it. All of that is so. See also named.ts, and game/board.ts for what they do while nobody looks.
 */
import type { V3 } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import { F_TRI, MB } from '../build/mb.ts';
import { M } from '../world/mats.ts';
import { CHALK, scrawl } from './props_drawn.ts';
import { cushion } from './props_seats.ts';
import { stencil } from './props_store.ts';
import { skin } from './props_third.ts';
import { moulding } from './props_told.ts';
import { PROPS, defProp, num } from './registry.ts';

const mix = (a: number, b: number, t: number): number => { const q = Math.max(0, Math.min(1, t)), f = (s: number): number => Math.round(((a >> s) & 255) * (1 - q) + ((b >> s) & 255) * q) << s; return f(16) | f(8) | f(0); };
/** a place where there was a branch. On the front, which looks towards -z */
const knot = (b: MB, x: number, y: number, z: number, r: number, wood: number, tall = 1.5): void => {
  skin(b, (u, v) => Math.hypot(u / r, v / (r * tall)) - 1, (u, v) => [x - u, y + v, z - 0.0007], [-r * 1.05, -r * tall * 1.05, r * 1.05, r * tall * 1.05], 14, 18, { color: (u, v) => { const d = Math.hypot(u / r, v / (r * tall)); return d < 0.46 ? mix(0x24130a, 0x3d2110, d / 0.46) : mix(d > 0.66 && d < 0.78 ? 0x6e4322 : 0x8a5a30, wood, (d - 0.5) / 0.5); } });
};
/** something flat that is w wide and h high and stands on its lower edge, with its face towards -z. Its colour may be different everywhere */
const sheet = (b: MB, w: number, h: number, t: number, nu: number, nv: number, color: (u: number, v: number) => number, bend: (v: number) => [number, number] = (v) => [v * h, 0]): void => {
  const face = (z: number, flip: boolean): void => { b.surf(nu, nv, (u, v) => { const [y, q] = bend(v); return [(0.5 - u) * w, y, q + z]; }, { uv: [w, h], flip, color }); }; face(-t / 2, false); b.tint(color(0.5, 0.5)); face(t / 2, true);
  for (const s of [-1, 1]) b.surf(1, nv, (u, v) => { const [y, q] = bend(v); return [(s * w) / 2, y, q + (s > 0 ? 0.5 - u : u - 0.5) * t]; }, { uv: [t, h] }); for (const e of [0, 1]) b.surf(2, 1, (u, v) => { const [y, q] = bend(e); return [(e ? u - 0.5 : 0.5 - u) * w, y, q + (0.5 - v) * t]; }, { uv: [w, t] });
};

interface Board { /** what it says on the card in front of them */ who: string; w: number; h: number; /** how high they sit: some of them have been given a cushion */ up?: number; draw(b: MB, r: RNG): void }
/** the members. All of them stand on their lower edge and look towards -z */
export const BOARDS: Board[] = [
  { who: 'FLOOR', w: 0.17, h: 0.98, draw: (b) => { const c = 0xb98148; b.mat(M.ply, c).tri().box(0, 0.49, 0, 0.165, 0.98, 0.022, { b: 0.0015 }); b.box(0.0865, 0.49, 0.001, 0.009, 0.98, 0.007, { b: 0.001 }); b.mat(M.pWood, 0x2a1a0e).quad([-0.0828, 0, -0.0035], [-0.0828, 0, 0.0055], [-0.0828, 0.98, 0.0055], [-0.0828, 0.98, -0.0035]); b.mat(M.ply, c).tri(); knot(b, 0.036, 0.776, -0.011, 0.0135, c); knot(b, -0.034, 0.768, -0.011, 0.0145, c, 1.35); knot(b, 0.012, 0.31, -0.011, 0.009, c, 1.8); } },
  { who: 'HARD', w: 0.4, h: 0.9, draw: (b) => { b.mat(M.pPaint, 0x6a4123); sheet(b, 0.4, 0.9, 0.0045, 6, 12, (u, v) => mix(0x6e4425, 0x5a3519, 0.5 + 0.5 * Math.sin(u * 7 + v * 4.3)), (v) => [v * 0.9, 0.05 * Math.sin(v * Math.PI) - 0.02 * v]); } },
  { who: 'DIVING', w: 0.42, h: 2.06, draw: (b) => { b.mat(M.pPaint, 0xe6ebea).box(0, 1.03, 0, 0.42, 2.06, 0.052, { b: 0.012 }); b.mat(M.pFabric, 0x3a7fa6).tri().box(0, 1.1, -0.0285, 0.36, 1.86, 0.006, { b: 0.002 }); b.mat(M.pMetal, 0xb9bcbb).box(0, 0.12, -0.03, 0.4, 0.035, 0.014, { b: 0.004 }); for (const s of [-1, 1]) b.cyl([s * 0.15, 0.12, -0.036], [s * 0.15, 0.12, -0.05], 0.012, 0.012, 6, { cap1: true }); } },
  { who: 'CHOPPING', w: 0.27, h: 0.4, up: 0.075, draw: (b) => {
    const c = 0xd9b27a, W = 0.135, H = 0.4, hole = (u: number, v: number): number => 0.021 - Math.hypot(u, v - 0.348), out = (u: number, v: number): number => { const x = Math.abs(u) - W + 0.03, y = Math.abs(v - H / 2) - H / 2 + 0.03; return Math.hypot(Math.max(0, x), Math.max(0, y)) + Math.min(0, Math.max(x, y)) - 0.03; };
    const line = (u: number, v: number): number => Math.abs(Math.abs(Math.max(Math.abs(u) / (W - 0.024), Math.abs(v - 0.178) / 0.152)) - 1) * W; b.mat(M.ply, c).tri(); for (const z of [-0.014, 0.014]) skin(b, (u, v) => Math.max(out(u, v), hole(u, v)), (u, v) => [-u, v, z], [-W - 0.004, -0.004, W + 0.004, H + 0.004], 40, 58, { flip: z > 0, rim: z < 0 ? (u, v) => [-u, v, 0.014] : undefined, color: (u, v) => (z < 0 && line(u, v) < 0.0042 ? 0x9c7440 : c) });
    b.mat(M.pWood, 0x8b683c); for (const [x, y, a, l] of [[-0.03, 0.15, 24, 0.12], [0.012, 0.13, 31, 0.1], [0.03, 0.17, 18, 0.13], [-0.01, 0.2, -14, 0.08], [0.02, 0.11, 27, 0.07], [-0.045, 0.21, 36, 0.09]] as const) b.push(x, y, -0.0147, 0, 0, a).quad([l / 2, -0.0007, 0], [-l / 2, -0.0007, 0], [-l / 2, 0.0007, 0], [l / 2, 0.0007, 0], undefined, 9).pop(); } },
  { who: 'NOTICE', w: 0.56, h: 0.74, draw: (b, r) => {
    b.mat(M.pFur, 0xb0814c); b.mat(M.pFabric, 0xb0804a).tri().box(0, 0.37, 0, 0.52, 0.7, 0.016, { b: 0 }); b.mat(M.ply, 0xd9bb86).tri(); for (const s of [-1, 1]) { b.box(s * 0.267, 0.37, -0.002, 0.026, 0.74, 0.026, { b: 0.003 }); b.box(0, 0.37 + s * 0.357, -0.002, 0.508, 0.026, 0.026, { b: 0.003, grain: 'x' }); }
    b.push(0.03, 0.44, -0.0105, 0, 0, 3); b.mat(M.pPlastic, 0xf2efe4).quad([0.09, -0.12, 0], [-0.09, -0.12, 0], [-0.09, 0.12, 0], [0.09, 0.12, 0], undefined, 0.2); scrawl(b, r, 'NOTED', [0, 0.02, -0.0012], [-1, 0, 0], [0, 1, 0], 0.036, 0x22306a); b.pop(); b.mat(M.pPlastic, 0xb0231d).sphere(0.024, 0.547, -0.013, 0.007, 0.007, 0.005, 10); for (const [x, y, c] of [[-0.18, 0.62, 0x2860b0], [-0.2, 0.6, 0xe2b31a], [0.19, 0.12, 0xb0231d]] as const) b.mat(M.pPlastic, c).sphere(x, y, -0.011, 0.007, 0.007, 0.005, 8); } },
  { who: 'SKIRTING', w: 0.15, h: 1.02, draw: (b) => {
    const P: [number, number][] = [[-0.075, 0], [-0.075, -0.012], [-0.066, -0.0165], [-0.058, -0.0165], [-0.052, -0.011], [-0.046, -0.0115], [-0.036, -0.0165], [0.07, -0.0165], [0.075, -0.013], [0.075, 0]]; b.mat(M.pPaint, 0xeeebe0); for (let i = 0; i + 1 < P.length; i++) { const [x0, z0] = P[i], [x1, z1] = P[i + 1]; b.quad([x1, 0, z1], [x0, 0, z0], [x0, 1.02, z0], [x1, 1.02, z1], undefined, 0.3); }
    b.mat(M.ply, 0xcaa26a).tri().quad([-0.075, 0, 0], [0.075, 0, 0], [0.075, 1.02, 0], [-0.075, 1.02, 0]).quad([-0.075, 1.02, 0], [0.075, 1.02, 0], [0.075, 1.02, -0.0125], [-0.075, 1.02, -0.012]); b.mat(M.pMetal, 0x5d4c3a); for (const y of [0.2, 0.82]) b.sphere(0.02, y, -0.0163, 0.0035, 0.0035, 0.002, 8); } },
  { who: 'CHIP', w: 0.34, h: 0.86, draw: (b, r) => { b.mat(M.pPaint, 0xc2a06c); const n = 26, m = 64, k = Array.from({ length: (n + 1) * (m + 1) }, () => r.pick([0xd0b07c, 0xc09a62, 0xb08a54, 0xdcc096, 0x9a7440, 0xc8a56e, 0xcaa972])); sheet(b, 0.34, 0.86, 0.019, n, m, (u, v) => k[Math.round(v * m) * (n + 1) + Math.round(u * n)] ?? 0xc2a06c); b.mat(M.pPlastic, 0xf0eee6).box(0, 0.8605, 0, 0.342, 0.0014, 0.0194, { b: 0 }); } },
  { who: 'BLACK', w: 0.52, h: 0.68, draw: (b, r) => { b.mat(M.pPaint, 0x23282a).box(0, 0.34, 0, 0.49, 0.65, 0.01, { b: 0 }); b.mat(M.ply, 0xb98b56).tri(); for (const s of [-1, 1]) { b.box(s * 0.245, 0.34, 0, 0.03, 0.68, 0.02, { b: 0.003 }); b.box(0, 0.34 + s * 0.325, 0, 0.46, 0.03, 0.02, { b: 0.003, grain: 'x' }); } scrawl(b, r, 'AGAINST', [0, 0.4, -0.0062], [-1, 0, 0], [0, 1, 0], 0.074, CHALK); } },
  { who: 'CARD', w: 0.5, h: 0.84, draw: (b) => { const c = 0xb08a58; b.mat(M.pPaint, c); sheet(b, 0.5, 0.84, 0.006, 8, 22, (u, v) => mix(c, 0x9d7646, 0.4 * (0.5 + 0.5 * Math.sin(u * 60)) + (v > 0.66 && v < 0.72 ? 0.35 : 0)), (v) => { const k = 0.69; if (v < k) return [v * 0.84, 0.012 * Math.sin((v / k) * Math.PI)]; const s = (v - k) * 0.84, a = 0.95; return [k * 0.84 + s * Math.cos(a), -s * Math.sin(a)]; }); b.mat(M.pPlastic, 0xc7ab78).quad([0.03, 0.1, -0.0045], [-0.03, 0.1, -0.0045], [-0.03, 0.44, -0.0125], [0.03, 0.44, -0.0125]); } },
  { who: 'DRAINING', w: 0.44, h: 0.56, draw: (b) => { b.mat(M.pMetal, 0xc9cccb).box(0, 0.28, 0, 0.44, 0.56, 0.012, { b: 0.005 }); for (let i = 0; i < 9; i++) b.cyl([(i - 4) * 0.041, 0.06, -0.006], [(i - 4) * 0.041, 0.5, -0.006], 0.0065, 0.0065, 8, { cap0: true, cap1: true }); } },
  // the new one
  { who: 'IRONING', w: 0.36, h: 1.16, draw: (b) => {
    const H = 1.16, half = (v: number): number => (v > 0.72 ? 0.18 * Math.pow(Math.max(0, 1 - Math.pow((v - 0.72) / 0.44, 2)), 0.5) * (1 - 0.32 * ((v - 0.72) / 0.44)) : 0.18), out = (u: number, v: number): number => Math.max(Math.abs(u) - half(v), v - H + 0.004, 0.002 - v), c = 0x8fb0bd, iron = (u: number, v: number): boolean => { const y = (v - 0.52) / 0.2; return y > 0 && y < 1 && Math.abs(u - 0.03) < 0.052 * Math.sqrt(1 - y * y * 0.96); };
    b.mat(M.pFabric, c).tri(); skin(b, out, (u, v) => [-u, v, -0.018 + 0.6 * Math.max(0, out(u, v) + 0.012)], [-0.185, 0, 0.185, H + 0.002], 34, 90, { rim: (u, v) => [-u, v, 0.012], color: (u, v) => (iron(u, v) ? 0x6a4a26 : (Math.floor(u / 0.045) + Math.floor(v / 0.045)) & 1 ? c : 0xdfe6e4) }); b.mat(M.pMetal, 0xaeb2b2); skin(b, out, (u, v) => [-u, v, 0.012], [-0.185, 0, 0.185, H + 0.002], 12, 30, { flip: true });
    for (const s of [-1, 1]) { b.tube([[s * 0.11, 0.1, 0.03], [s * 0.12, 0.9, 0.03]], 0.009, 7); b.tube([[s * 0.07, 0.24, 0.045], [s * 0.075, 1.0, 0.045]], 0.009, 7); } b.tube([[-0.16, 0.1, 0.03], [0.16, 0.1, 0.03]], 0.011, 8); b.tube([[-0.13, 0.24, 0.045], [0.13, 0.24, 0.045]], 0.011, 8); } },
];
/** who sits at the head of the table */
export const CHAIR = 20;
/** how high one sits (m), and how high the table is */
const SEAT = 0.49; export const TOP = 0.745;

/** MEMBER. A chair for people who decide things, and who is sitting on it. k: which of BOARDS, CHAIR: the chair, -1: nobody. cut: it has been decided. dust: what is left of them. Everything above the star turns (loose part 0), and what looks towards -z looks at the table */
defProp('member', (b, p, r) => {
  const k = num(p, 'k', 0), c = num(p, 'c', 0x3c241d), head = k === CHAIR ? 1.16 : 1; b.tess = 0.14; b.mat(M.pMetal, 0xb4b7b6);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3, x = Math.cos(a), z = Math.sin(a); b.tube([[0, 0.115, 0], [x * 0.15, 0.1, z * 0.15], [x * 0.31, 0.072, z * 0.31]], (t) => 0.021 - 0.008 * t, 8); b.mat(M.pPlastic, 0x1a1a1b).sphere(x * 0.31, 0.033, z * 0.31, 0.028, 0.032, 0.028, 10).mat(M.pMetal, 0xb4b7b6); } b.cyl([0, 0.08, 0], [0, SEAT - 0.12, 0], 0.028, 0.022, 14);
  const from = b.verts; b.mat(M.pPlastic, 0x1b1a19).box(0, SEAT - 0.115, 0.01, 0.34, 0.035, 0.34, { b: 0.01 }); b.mat(M.pPlastic, c); cushion(b, 0, SEAT - 0.055, 0, 0.56, 0.12, 0.54);
  const hb = 0.82 * head; b.push(0, SEAT - 0.06 + hb / 2, 0.278, 0, 97); cushion(b, 0, 0, 0, 0.56, 0.11, hb); cushion(b, 0, -0.035, -hb * 0.36, 0.44, 0.075, 0.16); b.mat(M.pPlastic, mix(c, 0, 0.35)); for (const x of [-0.14, 0, 0.14]) for (const z of [-0.09, 0.09, 0.24]) b.sphere(x, -0.054, z * head, 0.011, 0.006, 0.011, 8); b.pop();
  for (const s of [-1, 1]) { b.mat(M.pMetal, 0xb4b7b6).tube([[s * 0.2, SEAT - 0.1, 0.1], [s * 0.305, SEAT - 0.08, 0.08], [s * 0.315, SEAT + 0.13, 0.05], [s * 0.31, SEAT + 0.155, -0.12]], 0.012, 8); b.mat(M.pPlastic, c); cushion(b, s * 0.31, SEAT + 0.17, -0.02, 0.075, 0.045, 0.32); }
  if (k >= 0 && !p.dust) {
    if (k === CHAIR) { b.push(0, SEAT + 0.004, 0.03, 0, 0, 0, 0.86); PROPS.chair(b, { wood: 1, c: 0xa9825a, sh: 0.42, bh: 0.4 }, r); b.pop(); b.occ.length = b.col.length = 0; }
    else { const o = BOARDS[k], up = o.up ?? 0; if (up) { b.mat(M.pFabric, 0x3f5a48); cushion(b, 0, SEAT + 0.036, 0.0, 0.4, 0.085, 0.38); }
      if (p.cut) { /* it is as long as before, but not in one piece */ for (const [s, y, a] of [[1, 0, -3], [-1, 0, 4]] as const) { b.push(s * (o.w * 0.5 + 0.035), SEAT + 0.006 + y, 0.13, s * 5, 7, a, 1); half(b, o, r, s > 0); b.pop(); } }
      else { b.push(0, SEAT + 0.006 + up, up ? 0.12 : 0.1, 0, up ? 9 : 8); o.draw(b, r); b.pop(); } }
  }
  if (p.dust) { b.mat(M.pFur, 0xd8b581).tri(); b.surf(28, 8, (u, v) => { const a = u * Math.PI * 2, R = 0.004 + 0.19 * v, w = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5); return [Math.cos(a) * R * w, SEAT + 0.004 + 0.075 * Math.pow(1 - v, 1.35) * (1 + 0.05 * Math.sin(a * 2)), 0.02 + Math.sin(a) * R * w]; }, { uv: [1, 0.3] }); b.surf(24, 3, (u, v) => { const a = u * Math.PI * 2, R = 0.003 + (0.085 + 0.012 * Math.sin(a * 2 + 1) + 0.008 * Math.sin(a * 5)) * v; return [0.08 + Math.cos(a) * R, 0.003 + 0.014 * (1 - v * v), -0.33 + Math.sin(a) * R * 0.8]; }, { uv: [1, 0.2] }); }
  b.loose(from).occBox(0, SEAT - 0.06, 0, 0.5, 0.1, 0.5, { solid: false }).occBox(0, SEAT + 0.4, 0.3, 0.5, 0.72, 0.09, { solid: false }).occCyl(0, 0, 0, 1.0, 0.33, { light: false });
});
/** one of the two pieces: the lower one, or the upper one, which has come down to sit next to it */
function half(b: MB, o: Board, r: RNG, low: boolean): void {
  const q = new MB(), mid = o.h * 0.52, on = new Map<number, number>(); q.tess = b.tess; o.draw(q, r); const keep = (i: number): boolean => (low ? q.p[i * 3 + 1] <= mid : q.p[i * 3 + 1] >= mid);
  const put = (i: number): number => { let k = on.get(i); if (k !== undefined) return k; const a = i * 3, y = low ? Math.min(mid, q.p[a + 1]) : Math.max(mid, q.p[a + 1]) - mid; b.mat(q.m[i * 4], (q.c[i * 4] << 16) | (q.c[i * 4 + 1] << 8) | q.c[i * 4 + 2]); if (q.m[i * 4 + 2] & F_TRI) b.tri(); on.set(i, (k = b.v(q.p[a], y, q.p[a + 2], q.n[a], q.n[a + 1], q.n[a + 2], q.uv[i * 2], q.uv[i * 2 + 1]))); return k; };
  for (let i = 0; i < q.idx.length; i += 3) { const [x, y, z] = [q.idx[i], q.idx[i + 1], q.idx[i + 2]]; if (keep(x) || keep(y) || keep(z)) b.t(put(x), put(y), put(z)); }
  b.mat(M.ply, 0xf0d6a4).tri().box(0, low ? mid : 0.001, 0, o.w * 0.985, 0.0025, 0.021, { b: 0 }); // the saw has been here
}

/** THE TABLE. l: long, w: wide. As they are, narrower towards the ends, so that everybody can see everybody */
defProp('boardtable', (b, p) => {
  const L = num(p, 'l', 8.4), W = num(p, 'w', 1.7), at = (y: number) => (u: number, v: number): V3 => [v, y, u], wide = (v: number, d = 0): number => (W / 2) * (1 - 0.24 * Math.pow((2 * v) / L, 2)) - d; b.tess = 0.3;
  b.mat(M.pWood, 0x7f5636); skin(b, (u, v) => Math.max(Math.abs(u) - wide(v), Math.abs(v) - L / 2), at(TOP), [-W / 2 - 0.02, -L / 2 - 0.03, W / 2 + 0.02, L / 2 + 0.03], 12, 60, { rim: at(TOP - 0.05), uv: [1, 1] });
  b.mat(M.pPlastic, 0x243a2e); skin(b, (u, v) => Math.max(Math.abs(u) - wide(v, 0.56), Math.abs(v) - L / 2 + 0.7), at(TOP + 0.0012), [-W / 2, -L / 2, W / 2, L / 2], 10, 44, {}); b.mat(M.pMetal, 0xa8843e); for (const e of [0.565, 0.55]) skin(b, (u, v) => Math.abs(Math.max(Math.abs(u) - wide(v, e), Math.abs(v) - L / 2 + e + 0.14)) - 0.0022, at(TOP + 0.0018), [-W / 2, -L / 2, W / 2, L / 2], 130, 90, {});
  b.mat(M.pWood, 0x5d3319); const n = L > 6 ? 3 : 2; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * ((L - 2.4) / (n - 1)); b.box(x, (TOP - 0.05) / 2, 0, 0.16, TOP - 0.05, 0.62, { b: 0.01, skip: 'yY' }); b.box(x, 0.035, 0, 0.5, 0.07, 0.86, { b: 0.012, skip: 'y' }); b.occBox(x, 0.36, 0, 0.3, 0.68, 0.7); }
  b.box(0, TOP - 0.12, 0, L - 2.2, 0.12, 0.05, { b: 0.004, skip: 'Y' }); b.occBox(0, TOP - 0.03, 0, L * 0.98, 0.06, W * 0.94); b.occBox(0, 0.4, 0, L * 0.94, 0.7, W * 0.5, { light: false });
});
/** what everybody has got in front of them. t: who they are, dry: they have drunk it. They sit on the side of +z */
defProp('setting', (b, p, r) => {
  const t = String(p.t ?? 'BOARD'); b.tess = 0.3; b.mat(M.pPlastic, 0x2d1712).box(0, 0.002, 0, 0.44, 0.004, 0.31, { b: 0.0015, skip: 'y' }); b.push(0.02, 0.0046, 0.0, r.range(-3, 3)); b.mat(M.pPlastic, 0xf4f2ea).box(0, 0.0015, 0, 0.21, 0.003, 0.28, { b: 0, skip: 'y' }); if (p.w) scrawl(b, r, String(p.w), [0, 0.0034, -0.06], [1, 0, 0], [0, 0, -1], 0.018, 0x22306a); b.pop();
  b.push(0.165, 0.0085, 0.01, r.range(-8, 8)); b.mat(M.pPlastic, 0xd9a21c).cyl([0, 0, 0.08], [0, 0, -0.07], 0.0037, 0.0037, 6, { cap0: true }); b.mat(M.ply, 0xe0c090).cyl([0, 0, -0.07], [0, 0, -0.088], 0.0037, 0.0008, 6); b.pop();
  b.mat(M.pPlastic, 0xc3cfcd).lathe(-0.28, -0.12, [[0.028, 0], [0.029, 0.004], [0.032, 0.115], [0.0305, 0.115], [0.0275, 0.012]], 18); b.mat(M.pPlastic, p.dry ? 0xa9b6b4 : 0x9fc0c6).lathe(-0.28, -0.12, p.dry ? [[0.0275, 0.012], [0.001, 0.0121]] : [[0.0295, 0.085], [0.001, 0.0851]], 18); b.occCyl(-0.28, -0.12, 0, 0.1, 0.03, { solid: false });
  b.push(0, 0, -0.27, p.fell ? 9 : 0, p.fell ? 88 : 0); const w = 0.25, h = 0.082, d = 0.034; b.mat(M.pPlastic, 0xf1eee3); b.quad([w / 2, 0, -d], [-w / 2, 0, -d], [-w / 2, h, 0], [w / 2, h, 0], undefined, 9).quad([-w / 2, 0, d], [w / 2, 0, d], [w / 2, h, 0], [-w / 2, h, 0], undefined, 9); b.push(0, h * 0.47, -d * 0.53 - 0.0012, 0, 22.5); stencil(b, t, 0, 0, 0, Math.min(0.032, 0.215 / (t.length * 0.72)), 0x1a1a1c, 0.17); b.pop(); b.push(0, h * 0.47, d * 0.53 + 0.0012, 180, 22.5); stencil(b, t, 0, 0, 0, Math.min(0.032, 0.215 / (t.length * 0.72)), 0x1a1a1c, 0.17); b.pop(); b.pop();
});
/** a jug with water for all of them */
defProp('jug', (b) => { b.tess = 0.2; b.mat(M.pPlastic, 0xc3cfcd).lathe(0, 0, [[0.05, 0], [0.056, 0.006], [0.06, 0.09], [0.046, 0.17], [0.05, 0.215], [0.047, 0.215], [0.043, 0.17]], 24); b.mat(M.pPlastic, 0x9fc0c6).lathe(0, 0, [[0.0445, 0.165], [0.001, 0.1651]], 24); b.mat(M.pPlastic, 0xc3cfcd).tube([[0.052, 0.19, 0], [0.095, 0.185, 0], [0.1, 0.12, 0], [0.06, 0.075, 0]], 0.0065, 8); b.occCyl(0, 0, 0, 0.2, 0.055, { solid: false }); });
/** those who were on the board before. k: which one, y: from when until when */
defProp('boardportrait', (b, p, r) => {
  const w = 0.56, h = 0.74, k = num(p, 'k', 0), o = BOARDS[k] ?? null; b.tess = 0.2; b.mat(M.pPaint, 0x4a3a26).surf(14, 16, (u, v) => [w / 2 - u * w, (v - 0.5) * h, -0.012], { uv: [w, h], color: (u, v) => mix(0x7a6242, 0x21180f, Math.hypot((u - 0.42) * 1.3, v - 0.58) * 1.7) });
  b.mat(M.pMetal, 0xa8843e); moulding(b, w, h, [[-0.004, 0.012], [-0.002, 0.021], [0.006, 0.024], [0.016, 0.022], [0.03, 0.031], [0.047, 0.045], [0.06, 0.047], [0.07, 0.04], [0.076, 0.026], [0.078, 0]]);
  if (k === CHAIR) { b.push(0, -h / 2 + 0.06, -0.034, 28, 0, 0, 0.62); const from = b.verts; PROPS.chair(b, { wood: 1, c: 0x9a7550, sh: 0.42, bh: 0.4 }, r); b.occ.length = b.col.length = 0; b.pop(); for (let i = from; i < b.verts; i++) b.p[i * 3 + 2] = -0.0185 + (b.p[i * 3 + 2] + 0.034) * 0.03; }
  else if (o) { const s = Math.min(0.62, (h - 0.12) / o.h, (w - 0.12) / o.w); b.push(0, -h / 2 + 0.035, -0.03, 0, 0, num(p, 'tilt', 1.5), s); o.draw(b, r); b.pop(); }
  b.mat(M.pMetal, 0xb39a5c).box(0, -h / 2 - 0.125, -0.004, 0.24, 0.06, 0.004, { b: 0.0015, skip: 'Z' }); if (p.y) stencil(b, String(p.y), 0, -h / 2 - 0.125, -0.0075, 0.022, 0x2a2118, 0.16);
});
