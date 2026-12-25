/**
 * Stairs that go by themselves, one or several of them side by side. They go up along +z.
 *
 * What moves is only the steps. They are built where they are when the machine is at the beginning of a step, and the rest is world/ride.ts.
 * A long one is put together from pieces: one with the lower end, some without any end that are ten cells long, and one with the upper end.
 */
import { V3 } from '../core/math.ts';
import { MB } from '../build/mb.ts';
import { M, X_EMIT, X_FRAME, X_STEP } from '../world/mats.ts';
import { ABOVE, ALONG, ARC, COMB, COS, LEVEL, LONG, MIDST, PITCH, PLATE, RISE, SIN, SLOPE, STEPS, UP, straightFor, upTo, way } from '../world/ride.ts';
import { PROPS, PropParams, defProp, num } from './registry.ts';
import { stencil } from './props_store.ts';

/** how far the sides go on beyond where the steps end */
export const NEWEL = 0.66;
/** a piece of the way, and where it is in the thing: z and y are what has to be added to what way() says */
interface Piece { L: number; off: number; z: number; y: number; from: number; to: number; e0: boolean; e1: boolean }
const mod = (a: number, n: number): number => ((a % n) + n) % n;
/** which piece it is. h: it is a whole one and leads up so far. ten: a piece without ends. foot, head: one end. With an end of its own a piece begins (or ends) where the cells begin to slope, the last one a cell before they stop */
export function piece(p: PropParams): Piece {
  const e0 = !!num(p, 'foot', 0) || !num(p, 'ten', 0) && !num(p, 'head', 0), e1 = !!num(p, 'head', 0) || !num(p, 'ten', 0) && !num(p, 'foot', 0);
  if (e0 && e1) { const L = straightFor(num(p, 'h', 3)); return { L, off: 0, z: 0, y: LEVEL, from: -COMB, to: 2 * ARC + L + COMB, e0, e1 }; }
  if (e0) { const s = ARC + (ABOVE - LEVEL - UP) / SIN; return { L: LONG, off: mod(s, PITCH), z: -way(s, LONG)[0], y: LEVEL, from: -COMB, to: s, e0, e1 }; }
  if (e1) { const H = 2 * UP + LONG * SIN, y = RISE / 100 + LEVEL - H, z = (UP + y - ABOVE) / SLOPE - ALONG, s = upTo(-z, LONG); return { L: LONG, off: mod(s, PITCH), z, y, from: s, to: 2 * ARC + LONG + COMB, e0, e1 }; }
  const q = way(MIDST, LONG); return { L: LONG, off: mod(MIDST, PITCH), z: -q[0], y: ABOVE - q[1], from: MIDST, to: MIDST + STEPS * PITCH, e0, e1 };
}
/** how far a whole one reaches: from the end of the lower plate to where the lower bend begins, and from there to the end of the upper plate */
export const reach = (h: number): [number, number] => { const L = straightFor(h); return [COMB + PLATE, 2 * ALONG + L * COS + COMB + PLATE]; };
/** where the cells begin to slope, seen from where the lower bend does, if they rise as much as it does */
export const BEFORE = ALONG + (ABOVE - LEVEL - UP) / SLOPE;

const YELLOW = 0xd9a521;
interface Look { step: number; slat: number; panel: number; mp: number; skirt: number; deck: number; md: number; rail: number }
/** 0: steel, with a line of light under the rail. 1: the ones that go down very far, painted, with lamps standing on them. 2: wood, as they once were */
const LOOKS: Look[] = [
  { step: 0x8f9597, slat: 0, panel: 0xbcc2c3, mp: M.pPaint, skirt: 0x24272a, deck: 0x9aa0a2, md: M.pPaint, rail: 0x141516 },
  { step: 0x83888a, slat: 0, panel: 0xcfc6a8, mp: M.pPaint, skirt: 0x2b2a27, deck: 0x5a3a24, md: M.pWood, rail: 0x17140f },
  { step: 0x9a6a40, slat: 1, panel: 0x9c6a3e, mp: M.pWood, skirt: 0x3a2617, deck: 0x7d4f2c, md: M.pWood, rail: 0x15120e },
];

/** a face that looks up, from z0 to z1. Its back edge is darker by d: there the next step stands on it */
function flat(b: MB, x0: number, x1: number, y: number, z0: number, z1: number, a0: number, a1: number, on: boolean): void {
  const i = b.v(x0, y, z1, 0, 1, 0, 0, 0, a1), j = b.v(x1, y, z1, 0, 1, 0, 0, 0, a1), k = b.v(x1, y, z0, 0, 1, 0, 0, 0, a0), l = b.v(x0, y, z0, 0, 1, 0, 0, 0, a0); if (on) { b.t(i, j, k); b.t(i, k, l); }
}
/** one step: its edge is at z, y. A step that is not on is not there: only its light is, for the one before it */
function step(b: MB, x: number, w: number, z: number, y: number, look: Look, on: boolean): void {
  const h = w / 2, e = 0.036, f = 0.024, P = PITCH, at = (d: number): number => 1 - (0.5 * d) / P;
  b.mat(X_STEP, YELLOW); flat(b, x - h, x - h + e, y, z, z + P, 1, at(P), on); flat(b, x + h - e, x + h, y, z, z + P, 1, at(P), on); flat(b, x - h + e, x + h - e, y, z, z + f, 1, at(f), on);
  b.mat(X_STEP, look.step); flat(b, x - h + e, x + h - e, y, z + f, z + P, at(f), at(P), on);
  const d = 0.215, i = b.v(x + h, y - d, z, 0, 0, -1, 0, 0, 0.45), j = b.v(x - h, y - d, z, 0, 0, -1, 0, 0, 0.45), k = b.v(x - h, y, z, 0, 0, -1, 0, 0, 0.9), l = b.v(x + h, y, z, 0, 0, -1, 0, 0, 0.9); if (on) { b.t(i, j, k); b.t(i, k, l); }
}

/**
 * n: how many side by side, w: how wide the steps are, B: how much room all of it takes across. go: which way each of them goes, from -x to +x: u up, d down, - not at all.
 * k: what they are made of. free: it can be seen from the sides. g: lamps stand on it
 */
defProp('stairway', (b, p) => {
  const n = num(p, 'n', 1), w = num(p, 'w', 0.8), B = num(p, 'B', n * (w + 0.34) + 0.34), go = String(p.go ?? 'u-d'.slice(0, n)), look = LOOKS[num(p, 'k', 0)], k = num(p, 'k', 0), free = num(p, 'free', 0), o = piece(p), { L } = o, gap = (B - n * w) / (n + 1), top = 2 * ARC + L, R = 0.4, HI = 0.9;
  /** where the edge line is after s metres of the way: along, up */
  const at = (s: number): [number, number] => { const q = way(s, L); return [q[0] + o.z, q[1] + o.y]; }, lower = o.y - LEVEL, upper = o.e1 ? way(top, L)[1] + o.y - LEVEL : 0;
  // the steps, and where one stands on them
  for (let i = 0; i < n; i++) {
    const x = -B / 2 + gap * (i + 1) + w * (i + 0.5), c = go[i] ?? '-', dir = c === 'u' ? 0 : c === 'd' ? 1 : 2, a = o.e0 ? Math.floor((-COMB - PITCH - o.off) / PITCH + 1e-6) : Math.round((o.from - o.off) / PITCH), e = o.e1 ? Math.ceil((o.to - o.off) / PITCH - 1e-6) : Math.round((o.to - o.off) / PITCH);
    for (let j = a; j <= e; j++) { const s = o.off + j * PITCH, q = at(s), from = b.verts; step(b, x, w, q[0], q[1], look, j < e); b.goes(from, s, L, dir, look.slat); }
    const z0 = o.e0 ? at(-COMB - PLATE)[0] : at(o.from)[0], z1 = o.e1 ? at(o.to + PLATE)[0] : at(o.to)[0]; b.occLane(x, o.y, o.z, z0, z1, w + 0.1, { L, off: o.off, way: dir === 0 ? 1 : dir === 1 ? -1 : 0 });
    for (const q of [...(o.e0 ? [-1] : []), ...(o.e1 ? [1] : [])]) { // the plate they come out from under, and its teeth
      const zc = at(q < 0 ? -COMB : o.to)[0], y = q < 0 ? lower : upper, zm = zc + (q * PLATE) / 2; b.mat(M.pPaint, 0x9da2a3).box(x, y + 0.01, zm, w, 0.02, PLATE, { b: 0, skip: 'yxX', tess: 0.5 }); b.mat(M.pPaint, YELLOW).box(x, y + 0.0215, zc + q * 0.03, w, 0.005, 0.06, { b: 0, skip: 'yxX', tess: 0.5 }); b.mat(M.pPaint, 0x3d4143); for (let j = 0, m = Math.round(w / 0.075); j < m; j++) b.box(x + ((j + 0.5) / m - 0.5) * w, y + 0.0213, zm + q * 0.05, 0.02, 0.003, PLATE - 0.2, { b: 0, skip: 'y' });
    }
  }
  // what is on both sides of them and in between
  const ss: number[] = [], add = (a: number, e: number, d: number): void => { const m = Math.max(1, Math.round((e - a) / d)); for (let i = 0; i < m; i++) ss.push(a + ((e - a) * i) / m); };
  if (o.e0) { add(-COMB - NEWEL + R, 0, 0.6); add(0, ARC, 0.13); } const s0 = o.e0 ? ARC : o.from, s1 = o.e1 ? ARC + L : o.to; add(s0, s1, 0.58); if (o.e1) { add(ARC + L, top, 0.13); add(top, o.to + NEWEL - R, 0.6); ss.push(o.to + NEWEL - R); } else ss.push(o.to);
  /** the line along the top of a side, and how high the edges of the steps are there. At the ends it goes round and down to the floor */
  const line: [number, number, number][] = []; const m = 5, zl = o.e0 ? at(-COMB - NEWEL)[0] : 0, zu = o.e1 ? at(o.to + NEWEL)[0] : 0;
  if (o.e0) for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 0.5; line.push([zl + R * (1 - Math.cos(a)), o.y + HI - R + R * Math.sin(a), o.y]); } for (const s of ss) { const q = at(s); line.push([q[0], q[1] + HI, q[1]]); } if (o.e1) for (let i = m - 1; i >= 0; i--) { const a = (i / m) * Math.PI * 0.5, y = upper + LEVEL; line.push([zu - R * (1 - Math.cos(a)), y + HI - R + R * Math.sin(a), y]); }
  const floorAt = (y: number): number => Math.max(o.e0 ? lower : -99, y - 0.235);
  for (let i = 0; i <= n; i++) {
    const xa = -B / 2 + i * (gap + w), xb = xa + gap;
    /** one of its two sides: d is which way it looks */
    const side = (x: number, d: number, lo: (y: number, t: number) => number, hi: (y: number, t: number) => number, dx = 0): void => { for (let j = 0; j + 1 < line.length; j++) { const [z0, t0, y0] = line[j], [z1, t1, y1] = line[j + 1], a0 = lo(y0, t0), a1 = lo(y1, t1), b0 = Math.max(a0, hi(y0, t0)), b1 = Math.max(a1, hi(y1, t1)); if (b0 - a0 + b1 - a1 < 1e-4) continue; if (d > 0) b.quad([x, a1, z1], [x, a0, z0], [x + dx, b0, z0], [x + dx, b1, z1], undefined, 0.6); else b.quad([x, a0, z0], [x, a1, z1], [x + dx, b1, z1], [x + dx, b0, z0], undefined, 0.6); } };
    for (const [x, d, inner] of [[xa, -1, i > 0], [xb, 1, i < n]] as const) {
      if (!inner) { if (!free) continue; // seen from outside: a strip of shadow, and below it whatever is there down to the floor
        b.mat(look.mp, look.panel); side(x, d, (y) => floorAt(y) - 0.12, (_, t) => t); b.mat(M.pPaint, 0x1c1e1f); side(x - d * 0.012, d, (y) => Math.max(lower, y - 0.44), (y) => Math.max(lower, y - 0.32)); b.mat(M.pPaint, 0xd4d6d2); side(x, d, () => lower, (y) => Math.max(lower, y - 0.4)); continue; }
      const e = x + d * 0.006, g = x - d * 0.03; // the steps run along a skirt, and the side proper stands back a little
      b.mat(M.pPaint, look.skirt); side(e, d, floorAt, (y, t) => Math.min(t, y + 0.1)); b.mat(look.md, look.deck); side(e, d, (y, t) => Math.min(t, y + 0.1), (y, t) => Math.min(t, y + 0.125), g - e);
      b.mat(look.mp, look.panel); side(g, d, (y, t) => Math.min(t, y + 0.125), (_, t) => t);
      if (k === 0) { b.emit(X_EMIT, 0xf3f7ff, 9); side(g + d * 0.004, d, (y, t) => Math.min(t, y + 0.79), (y, t) => Math.min(t - 0.07, y + 0.822)); const plain = (j: number): boolean => j + 1 < line.length && line[j][1] - line[j][2] > HI - 0.01 && line[j + 1][0] - line[j][0] >= 0.3; for (let j = 0; j + 1 < line.length; j++) { if (!plain(j)) continue; const j1 = plain(j + 1) ? j + 2 : j + 1, [z0, , y0] = line[j], [z1, , y1] = line[j1]; j = j1 - 1; const h = (z1 - z0) / 2, v = (y1 - y0) / 2, c: V3 = [g + d * 0.03, (y0 + y1) / 2 + 0.806, (z0 + z1) / 2]; b.lightRect(c, d > 0 ? [0, -v, -h] : [0, v, h], [0, 0.016, 0], [74, 78, 84], 0, 7); } }
    }
    // along the top, and down at the ends
    const x0 = i > 0 ? xa + 0.03 : xa, x1 = i < n ? xb - 0.03 : xb; b.mat(M.pPaint, look.skirt); for (const [a, e, z, y, q] of [...(o.e0 ? [[0, 0, zl, lower, -1]] : []), ...(o.e1 ? [[0, 0, zu, upper, 1]] : [])]) for (const [g, h] of [...(i > 0 ? [[xa - 0.006, x0]] : []), ...(i < n ? [[x1, xb + 0.006]] : [])]) if (q < 0) b.quad([h, y + a, z], [g, y + e, z], [g, y + LEVEL + 0.125, z], [h, y + LEVEL + 0.125, z]); else b.quad([g, y + a, z], [h, y + e, z], [h, y + LEVEL + 0.125, z], [g, y + LEVEL + 0.125, z]); b.mat(look.md, look.deck); for (let j = 0; j + 1 < line.length; j++) { const [z0, t0] = line[j], [z1, t1] = line[j + 1]; b.quad([x0, t1, z1], [x1, t1, z1], [x1, t0, z0], [x0, t0, z0], undefined, 0.6); }
    b.mat(look.mp, look.panel); if (o.e0) b.quad([x1, lower, zl], [x0, lower, zl], [x0, line[0][1], zl], [x1, line[0][1], zl], undefined, 0.5); if (o.e1) b.quad([x0, free ? lower : upper, zu], [x1, free ? lower : upper, zu], [x1, line[line.length - 1][1], zu], [x0, line[line.length - 1][1], zu], undefined, 0.6);
    // the rail
    for (const x of [...(i > 0 ? [x0 + 0.045] : []), ...(i < n ? [x1 - 0.045] : [])]) { const r = 0.034, pts: V3[] = line.map(([z, t]): V3 => [x, t + r * 0.55, z]); if (o.e0) { const z = zl - r * 0.55; for (let q = 0; q < m; q++) { const a = (q / m) * Math.PI * 0.5, u = R + r * 0.55; pts[q] = [x, o.y + HI - R + u * Math.sin(a), zl + R - u * Math.cos(a)]; } pts.unshift([x, 0.16 + lower, z + 0.06], [x, 0.24 + lower, z]); } if (o.e1) { const z = zu + r * 0.55, N = pts.length; for (let q = 0; q < m; q++) { const a = (q / m) * Math.PI * 0.5, u = R + r * 0.55; pts[N - 1 - q] = [x, upper + LEVEL + HI - R + u * Math.sin(a), zu - R + u * Math.cos(a)]; } pts.push([x, 0.24 + upper, z], [x, 0.16 + upper, z - 0.06]); } b.mat(M.pPlastic, look.rail).tube(pts, r, 7, false); }
    // nobody gets over it, and it is in the light's way
    const xm = (xa + xb) / 2; let c0 = 0; for (let j = 1; j < line.length; j++) { const [z0, t0, y0] = line[c0], [z1, t1, y1] = line[j]; if (z1 - z0 < 0.5 && j < line.length - 1) continue; const lo = free ? lower : Math.min(y0, y1) - 0.3, hi = Math.max(t0, t1), deep = Math.min(t0, t1) - 0.07; b.occBox(xm, (lo + hi) / 2, (z0 + z1) / 2, gap, hi - lo, z1 - z0, { light: false }); if (gap > 0.16 && deep > lo + 0.1) b.occBox(xm, (lo + deep) / 2, (z0 + z1) / 2, gap - 0.12, deep - lo, z1 - z0 + 0.02, { solid: false }); c0 = j; }
    if (num(p, 'g', 0) && i > 0 && i < n) for (let j = 0; j < 4; j++) { const s = o.from + ((o.to - o.from) * (j + 0.5)) / 4, q = at(s), y = q[1] + HI, z = q[0]; if (o.e0 || o.e1) { if (j) continue; } globe(b, xm, y, z); }
  }
  if (free && o.e1) { // it can be seen from behind as well, and from there it is a wall
    const z = at(o.to + PLATE)[0]; b.mat(M.pPaint, 0xd4d6d2).quad([-B / 2, lower, z], [B / 2, lower, z], [B / 2, upper + 0.005, z], [-B / 2, upper + 0.005, z], undefined, 0.6); b.occBox(0, (lower + upper) / 2 - 0.01, z - PLATE / 2 - 0.1, B, upper - lower - 0.02, PLATE + 0.2, { light: false });
    for (const s of [-1, 1]) { const x = (s * B) / 2, z0 = zu; b.mat(M.pPaint, 0xd4d6d2); if (s > 0) b.quad([x, lower, z], [x, lower, z0], [x, upper + 0.005, z0], [x, upper + 0.005, z], undefined, 0.6); else b.quad([x, lower, z0], [x, lower, z], [x, upper + 0.005, z], [x, upper + 0.005, z0], undefined, 0.6); } b.mat(M.pPaint, 0x9da2a3).quad([-B / 2, upper + 0.004, z], [B / 2, upper + 0.004, z], [B / 2, upper + 0.004, zu], [-B / 2, upper + 0.004, zu], undefined, 0.6);
  }
  if (free) for (let s = 0.4; s < top; s += 0.6) { const q = at(s), q1 = at(s + 0.6), y = q[1] - 0.32; if (y > lower + 0.05) b.occBox(0, (lower + y) / 2, (q[0] + q1[0]) / 2, B - 0.1, y - lower, q1[0] - q[0] + 0.02, { solid: false }); }
});

/** a lamp that stands on the side of such stairs: a foot of brass, and a ball of milky glass */
function globe(b: MB, x: number, y: number, z: number): void {
  b.push(x, y - 0.05, z); b.mat(M.pPaint, 0x8a6a34).lathe(0, 0, [[0.085, 0], [0.085, 0.07], [0.05, 0.1], [0.024, 0.14], [0.02, 0.62], [0.034, 0.65], [0.06, 0.68], [0.06, 0.7]], 14); b.emit(X_EMIT, 0xffe2b4, 7).sphere(0, 0.84, 0, 0.15, 0.15, 0.15, 24); b.lightSphere([0, 0.84, 0], 0.15, [27, 22, 14.5], 0, 10).up(); b.occCyl(0, 0, 0, 0.98, 0.09, { light: false }); b.pop();
}

/** the vault over a very long one: l metres of it along z, w wide, beginning y above the floor and h high from there. There is a ring every 2.4 m, and both ends are in the middle between two of them */
defProp('vaulting', (b, p) => {
  const w = num(p, 'w', 5.84) / 2, l = num(p, 'l', 12), y0 = num(p, 'y', 2.05), h = num(p, 'h', 1.8), N = 28, m = Math.max(1, Math.round(l / 0.6)), at = (u: number, k = 0): [number, number] => { const a = (1 - u) * Math.PI; return [(w - k) * Math.cos(a), y0 + (h - k) * Math.sin(a)]; };
  b.mat(M.ceilPlaster, 0xe9e0c8).surf(N, m, (u, v) => { const q = at(u); return [q[0], q[1], v * l]; }, { uv: (u, v) => [u * (w + h) * 1.55, v * l] });
  for (let z = 1.2; z < l; z += 2.4) { b.mat(M.pPaint, 0xd3c8ac); const e = 0.09, k = 0.055; b.surf(N, 1, (u, v) => { const q = at(u, k); return [q[0], q[1], z - e + v * 2 * e]; }, { uv: [8, 0.18] }); for (const s of [-1, 1]) b.surf(N, 1, (u, v) => { const q = at(u, s < 0 ? v * k : (1 - v) * k); return [q[0], q[1], z + s * e]; }, { uv: [8, 0.06] }); }
  for (const s of [-1, 1]) b.mat(M.pWood, 0x5a3a24).box(s * (w - 0.03), y0 - 0.045, l / 2, 0.06, 0.09, l, { b: 0, skip: s < 0 ? 'xzZ' : 'XzZ', tess: 1.2 });
});

/** a picture with a lamp behind it. What is on it is one of ten, and they are the same all the way along: game/ride.ts */
defProp('filmframe', (b, p) => {
  const w = num(p, 'w', 0.84), h = num(p, 'h', 0.56), e = 0.035, d = 0.05, i = num(p, 'i', 0); b.mat(M.pPaint, 0x77797a);
  for (const s of [-1, 1]) { b.box((s * (w + e)) / 2, 0, -d / 2, e, h + 2 * e, d, { b: 0, skip: 'Z', tess: 0.9 }); b.box(0, (s * (h + e)) / 2, -d / 2, w, e, d, { b: 0, skip: 'xXZ', tess: 0.9 }); }
  const z = -0.034, u = (i % 5) / 5, v = i < 5 ? 0.5 : 0; b.mat(X_FRAME, 0xffffff).quad([w / 2, -h / 2, z], [-w / 2, -h / 2, z], [-w / 2, h / 2, z], [w / 2, h / 2, z], [u, v, u + 0.2, v + 0.5], 9);
});

/** the same lamp on a foot of its own */
defProp('globelamp', (b) => { b.mat(M.metroW).box(0, 0.45, 0, 0.3, 0.9, 0.3, { b: 0.012 }); globe(b, 0, 0.95, 0); b.occBox(0, 0.45, 0, 0.32, 0.9, 0.32); });

/** where somebody sits who watches the steps, and gives no information. It looks at the foot of the stairs, along +z */
defProp('lookout', (b, p, r) => {
  const w = 0.78, d = 0.98, h = 2.06, sill = 0.98, e = 0.045, wood = 0x6b4630; b.mat(M.pWood, wood);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box((x * (w - e)) / 2, h / 2, (z * (d - e)) / 2, e, h, e, { b: 0.004 }); // four posts, panels up to where one looks out, and a roof
  b.box(0, sill / 2, (d - e) / 2, w - 2 * e, sill, 0.03, { b: 0 }); for (const x of [-1, 1]) b.box((x * (w - e)) / 2, sill / 2, 0, 0.03, sill, d - 2 * e, { b: 0 }); b.box(0, sill + 0.012, d / 2 - e / 2, w + 0.03, 0.024, e + 0.05, { b: 0.004 }); for (const x of [-1, 1]) b.box((x * (w - e)) / 2, sill + 0.012, -0.02, e + 0.03, 0.024, d - e, { b: 0.004 }); b.box(0, h + 0.03, 0, w + 0.06, 0.06, d + 0.06, { b: 0.008 });
  for (const x of [-1, 1]) b.box((x * (w - e)) / 2, 1.52, 0.02, 0.022, h - sill, 0.022, { b: 0 }); b.box(0, 0.42, -0.16, 0.36, 0.045, 0.34, { b: 0.01 }); b.box(0, 0.21, -0.16, 0.05, 0.42, 0.05, { b: 0 });
  // what whoever sits there needs: a shelf, two buttons, a microphone, a telephone, a lamp, and something to drink. It is still warm
  const y = sill - 0.13; b.box(0, y - 0.015, 0.2, w - 0.1, 0.03, 0.44, { b: 0.004 }); b.mat(M.pPaint, 0x7f8a84); b.push(0.17, y, 0.27, 0, 18); b.box(0, 0.05, 0, 0.22, 0.1, 0.13, { b: 0.006 }); for (const [x, c, on] of [[-0.055, 0x3fd27a, 1], [0.045, 0xb02a22, 0]] as const) { if (on) b.emit(X_EMIT, c, 2.2); else b.mat(M.pPlastic, c); b.cyl([x, 0.1, 0], [x, 0.112, 0], 0.02, 0.018, 14, { cap0: false }); } b.pop();
  b.mat(M.pPaint, 0x2a2c2e).cyl([-0.02, y, 0.3], [-0.02, y + 0.02, 0.3], 0.045, 0.045, 18, { cap0: false }).tube([[-0.02, y + 0.02, 0.3], [-0.02, y + 0.13, 0.3], [-0.02, y + 0.2, 0.26], [-0.02, y + 0.225, 0.2]], 0.0075, 8); b.mat(M.pFabric, 0x1b1c1e).sphere(-0.02, y + 0.23, 0.18, 0.021, 0.021, 0.028, 12);
  b.push(-0.2, y, 0.16, 180, 0, 0, 0.8); PROPS.phone(b, { c: 0x2b2a2a }, r); b.pop(); b.push(0.27, y, 0.08); PROPS.mug(b, { c: 0xd9d2c0 }, r); b.pop();
  b.mat(M.pMetal, 0x8b8f8c).tube([[-0.3, y, 0.38], [-0.3, y + 0.24, 0.38], [-0.24, y + 0.31, 0.34], [-0.17, y + 0.3, 0.29]], 0.008, 8); b.mat(M.pPaint, 0x2f6b4d).lathe(-0.15, 0.275, [[0.075, y + 0.235], [0.05, y + 0.3], [0.018, y + 0.325], [0.001, y + 0.328]], 18); b.emit(X_EMIT, 0xffe2b4, 11).sphere(-0.15, y + 0.26, 0.275, 0.026, 0.026, 0.026, 10); b.lightSphere([-0.15, y + 0.25, 0.275], 0.03, [19, 14, 7.4], 0, 4); b.mat(M.pFabric, 0x7a3b33).box(0, 0.46, -0.16, 0.34, 0.05, 0.32, { b: 0.022 });
  // and what they do not do. One reads it from three sides, the fourth is where one gets in
  for (const [q, l] of [[180, d], [90, w], [270, w]]) { b.push(0, 0.62, 0, q); const z = -l / 2 - 0.004; b.mat(M.pPaint, 0xe9e7df).box(0, 0, z, 0.62, 0.29, 0.008, { b: 0.002 }); for (const [i, t] of ['THE ATTENDANT', 'DOES NOT GIVE', 'INFORMATION'].entries()) stencil(b, t, 0, 0.083 - i * 0.083, z - 0.0056, 0.047, 0x1d2c4a, 0.16); b.pop(); }
  b.occBox(0, h / 2, 0, w, h, d, { light: false }); b.occBox(0, sill / 2, 0, w - 0.06, sill, d - 0.06, { solid: false }); b.occBox(0, h + 0.03, 0, w, 0.05, d, { solid: false });
});

/** how many different things there are that take the stairs by themselves */
export const CARGO = 6;
/** What stands on one of the steps, all alone. Nobody ever sees it where it has been built, there it only waits (game/ride.ts). Nothing of it is in anybody's way */
defProp('cargo', (b, p, r) => {
  const n = [b.occ.length, b.col.length, b.lights.length], put = (type: string, q: PropParams, k = 1, z = 0): void => { b.push(0, 0, z, 0, 0, 0, k); PROPS[type](b, q, r); b.pop(); };
  switch (num(p, 'k', 0)) { case 0: put('suitcase', {}); break; case 1: put('chair', { wood: 1 }, 0.86); break; case 2: put('plant', { h: 1.1 }); break; case 3: put('floorlamp', { h: 1.55, on: 1, i: 8 }); break; case 4: put('door', { w: 0.8, n: 0 }, 0.98, 0.03); break; default: put('mannequin', { v: 0 }); }
  b.occ.length = n[0]; b.col.length = n[1]; b.lights.length = n[2];
});
