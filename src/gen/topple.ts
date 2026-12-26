/**
 * EVERYTHING IN HERE HAS FALLEN OVER. Somebody has tipped the whole room up and put it back the way it was. What stood about in it went over towards one side,
 * slid as far as that wall and lies in front of it in a heap. What hangs on the walls hangs askew. What is fixed is where it has always been.
 *
 * Everything falls the way its own shape wants it to: it is pushed over and rolls until its middle cannot get any lower. So a chair ends up on its face or on its back,
 * a table on its edge, and a plate just slides.
 */
import { MB } from '../build/mb.ts';
import { DX, DZ } from '../core/iso.ts';
import { V3 } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { X_SHADE } from '../world/mats.ts';
import { CELL, E_OPEN, HALF, PropInst, propHash, sideKind } from '../world/sheet.ts';
import type { Gen, Room } from './gen.ts';
import { PropParams, buildProp } from './registry.ts';
import { tipping } from './tip.ts';

/** how fine the heap is worked out (m). A cell is thirty of these */
const D = 0.04, N = 30, /** and it must not matter where the room is, not even in the last digit */ cm = (v: number): number => Math.round(v * 100) / 100;
/** what does not go anywhere: it is part of the building, printed on it, or as good as weightless */
const FIXED = new Set(['note', 'sign', 'exitsign', 'panel', 'alphabet', 'blackboard', 'whiteboard', 'corkboard', 'word', 'radiator', 'window', 'door', 'floorpaint', 'floornum', 'bayline', 'mirror', 'sconce', 'walllamp', 'rolldoor', 'rolldrum', 'skirting', 'pipe', 'switch', 'socket', 'vent', 'diffuser', 'sprinkler', 'smoke', 'lung', 'curtain', 'balloon', 'banner', 'shells', 'homeplan', 'outline', 'tracks', 'parkpillar', 'pillar', 'roundcol', 'rug', 'lustre', 'pendant', 'slip', 'barrier', 'exhibit', 'cables']);
/** what hangs on a nail */
const NAILED = new Set(['picture', 'clock', 'facedclock', 'boardportrait', 'calendar', 'worldmap', 'portrait', 'photo']);

/** what does not come to rest before it lies on its back */
const OVER = new Set(['bed', 'car']);
/** what is different about them from then on */
const THEN: Record<string, (a: number, o: number) => PropParams> = {
  candle: () => ({ on: 0 }), cake: () => ({ on: 0 }),
  // the seats lie on the floor, and do not stick out of the thing
  swings: (a, o): PropParams => (a % 180 ? {} : { a0: (a ? 1 : -1) * Math.round(o - 90), a1: (a ? 1 : -1) * Math.round(o - 90) }),
};
/** and what falls down in pieces, and knows itself what it looks like then */
const APART: Record<string, (a: number) => PropParams> = { stanchion: (a) => ({ fa: a }) };

interface Shape { /** points all over its surface, three numbers each */ p: Float32Array; /** and the outermost ones, seen from its middle */ out: Float32Array; /** its middle, by area */ mid: V3; lo: V3; hi: V3 }
const shapes = new Map<string, Shape>();
/** all of it, as points that are no further apart than the heap is fine */
function shape(p: PropInst): Shape {
  const key = p.type + p.seed + JSON.stringify(p.p), had = shapes.get(key); if (had) return had; const b = new MB(); buildProp(b, p.type, p.p, p.seed);
  const o: number[] = [], used: number[] = [], mid: V3 = [0, 0, 0], lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9]; let all = 0;
  for (let i = 0; i < b.idx.length; i += 3) {
    const [a, c, e] = [b.idx[i], b.idx[i + 1], b.idx[i + 2]]; if (b.m[a * 4] === X_SHADE && b.p[a * 3 + 1] < 0.02) continue; used.push(a, c, e); const A = b.p.slice(a * 3, a * 3 + 3), B = b.p.slice(c * 3, c * 3 + 3), C = b.p.slice(e * 3, e * 3 + 3), u = [0, 1, 2].map((k) => B[k] - A[k]), v = [0, 1, 2].map((k) => C[k] - A[k]);
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2, n = Math.max(1, Math.min(120, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])) / (D * 0.9)))); all += area;
    for (let k = 0; k < 3; k++) { mid[k] += (area * (A[k] + B[k] + C[k])) / 3; lo[k] = Math.min(lo[k], A[k], B[k], C[k]); hi[k] = Math.max(hi[k], A[k], B[k], C[k]); }
    for (let q = 0; q <= n; q++) for (let w = 0; w <= n - q; w++) o.push(A[0] + (u[0] * q + v[0] * w) / n, A[1] + (u[1] * q + v[1] * w) / n, A[2] + (u[2] * q + v[2] * w) / n);
  }
  const middle = mid.map((v) => v / (all || 1)) as V3, s: Shape = { p: new Float32Array(o), out: hull(b, used, middle), mid: middle, lo, hi }; if (shapes.size > 400) shapes.clear(); shapes.set(key, s); return s;
}

/** all directions there are, evenly spread */
const ROUND: V3[] = Array.from({ length: 500 }, (_, i): V3 => { const y = 1 - (2 * i + 1) / 500, a = i * 2.39996323, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
/** what sticks out furthest in any of them, seen from its middle. That is all that counts when it lies on something */
function hull(b: MB, idx: number[], mid: V3): Float32Array {
  const on = new Set<number>(), at = [...new Set(idx)]; for (const [x, y, z] of ROUND) { let m = -1e9, w = 0; for (const i of at) { const q = b.p[i * 3] * x + b.p[i * 3 + 1] * y + b.p[i * 3 + 2] * z; if (q > m) { m = q; w = i; } } on.add(w); }
  return new Float32Array([...on].flatMap((i) => [b.p[i * 3] - mid[0], b.p[i * 3 + 1] - mid[1], b.p[i * 3 + 2] - mid[2]]));
}
/** how high up its middle is when what is in the direction n of it is at the bottom */
function height(s: Shape, n: V3): number { let m = -1e9; for (let i = 0; i < s.out.length; i += 3) m = Math.max(m, s.out[i] * n[0] + s.out[i + 1] * n[1] + s.out[i + 2] * n[2]); return m; }
/** n, turned by w towards its own side k (rad) */
function aside(n: V3, k: number, w: number): V3 {
  const f: V3 = Math.abs(n[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0], e: V3 = [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]], l = Math.hypot(...e), a: V3 = [e[0] / l, e[1] / l, e[2] / l], b: V3 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], c = Math.cos(w), s = Math.sin(w), x = Math.cos(k) * s, y = Math.sin(k) * s;
  return [n[0] * c + a[0] * x + b[0] * y, n[1] * c + a[1] * x + b[1] * y, n[2] * c + a[2] * x + b[2] * y];
}
/** it rolls until its middle cannot get any lower */
function down(s: Shape, n: V3): V3 {
  let h = height(s, n); for (let w = 0.1; w > 3e-4; ) { let to: V3 | null = null, th = h - 1e-6; for (let k = 0; k < 12; k++) { const m = aside(n, (k * Math.PI) / 6, w), q = height(s, m); if (q < th) { th = q; to = m; } } if (to) { n = to; h = th; } else w /= 2; } return n;
}
/**
 * Which side of it is at the bottom after it has been tipped over towards d, a direction at right angles to its height, and shaken: what stands on a narrow end does not stay there.
 * over: not before it lies on its back
 */
export function rest(s: Shape, d: V3, r: RNG, over = false): V3 {
  const at = (w: number): V3 => [d[0] * Math.sin(w), -Math.cos(w), d[2] * Math.sin(w)]; if (over) return down(s, at(2.88));
  let top = 0, w = 0; for (let a = 0; a < 1.6; a += 0.04) { const h = height(s, at(a)); if (h > top) { top = h; w = a; } } let n = down(s, at(w + 0.14)), h = height(s, n);
  for (let k = 0; k < 5; k++) { // is there a way to something lower that does not go up much first?
    const from = r.range(0, 6.28); let to: V3 | null = null, th = h * 0.92; for (let i = 0; i < 16; i++) { const e = from + (i * Math.PI) / 8; let m = n, ok = true; for (let q = 1; q < 11 && ok; q++) { m = aside(n, e, q * 0.09); ok = height(s, m) < h * 1.16; } if (!ok) continue; m = down(s, m); const q = height(s, m); if (q < th) { th = q; to = m; } } if (!to) break; n = to; h = th; }
  return n;
}
/** how much of it there is (cubic metres, of the box around it) */
const bulk = (s: Shape): number => (s.hi[0] - s.lo[0]) * (s.hi[1] - s.lo[1]) * (s.hi[2] - s.lo[2]);

/** the things from number `from` on, which all stand in this room, w by h cells with its corner at x0, z0. side: which way it has been tipped */
/** it lies where it has fallen, and does not slide */
const HEAVY = new Set(['vendcase']);
const INSIDE = new Set(['vendbox', 'vendcoil', 'vendcode']);
export const stands = (p: PropInst, y: number): boolean => FIXED.has(p.type) || NAILED.has(p.type) || y > 1.4;
export function topple(g: Gen, R: Room, from: number, x0: number, z0: number, w: number, h: number, side: number, r: RNG): void {
  const s = g.s, tx = DX[side], tz = DZ[side], lx = -tz, lz = tx, X0 = x0 * CELL, Z0 = z0 * CELL, inR = new Set(R.cells), floor = R.floor / 100;
  // along the way they fall and across it, from one corner of the room, in steps
  const nu = (tx ? w : h) * N, nv = (tx ? h : w) * N, u0 = tx + tz < 0 ? -(tx ? w : h) * CELL : 0, v0 = lx + lz < 0 ? -(tx ? h : w) * CELL : 0, U = (x: number, z: number): number => (x * tx + z * tz - u0) / D, V = (x: number, z: number): number => (x * lx + z * lz - v0) / D;
  const back = (u: number, v: number): [number, number] => { const a = u * D + u0, b = v * D + v0; return [a * tx + b * lx, a * tz + b * lz]; };
  const heap = new Float32Array(nu * nv).fill(1e9), keep = new Uint8Array(nu * nv);
  for (const c of R.cells) { const cx = g.X(c) - x0, cz = g.Z(c) - z0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (cx + (i + 0.5) / N) * CELL, z = (cz + (j + 0.5) / N) * CELL, near = [j, N - 1 - i, N - 1 - j, i].some((q, d) => (q + 0.5) * D < HALF + 0.012 && sideKind(s, g.X(c), g.Z(c), d) !== E_OPEN); if (!near) heap[Math.floor(U(x, z)) * nv + Math.floor(V(x, z))] = s.floorH[c] / 100 - floor; } }
  for (const p of g.ports) { if (p.room !== R.id) continue; for (let k = 0; k < 2; k++) { const x = p.x - DX[p.d] * k, z = p.z - DZ[p.d] * k; if (!inR.has(g.c(x, z))) break; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) keep[Math.floor(U((x - x0 + (i + 0.5) / N) * CELL, (z - z0 + (j + 0.5) / N) * CELL)) * nv + Math.floor(V((x - x0 + (i + 0.5) / N) * CELL, (z - z0 + (j + 0.5) / N) * CELL))] = 1; } }
  /** what it covers, seen from above, from where its origin is: how low and how high it is there */
  type Print = { a: number; b: number; m: number; n: number; lo: Float32Array; hi: Float32Array; top: number };
  const print = (q: Shape, yaw: number, turn: ((x: number, y: number, z: number) => V3) | null): Print => {
    const Y = (yaw * Math.PI) / 180, c = Math.cos(Y), n = Math.sin(Y), l = new Float32Array(q.p.length); let a = 1e9, b = 1e9, A = -1e9, B = -1e9, low = 1e9;
    for (let i = 0; i < l.length; i += 3) { const [x, y, z] = turn ? turn(q.p[i], q.p[i + 1], q.p[i + 2]) : [q.p[i], q.p[i + 1], q.p[i + 2]], X = x * c - z * n, Z = x * n + z * c; l[i] = (X * tx + Z * tz) / D; l[i + 1] = y; l[i + 2] = (X * lx + Z * lz) / D; low = Math.min(low, y); a = Math.min(a, l[i]); A = Math.max(A, l[i]); b = Math.min(b, l[i + 2]); B = Math.max(B, l[i + 2]); }
    a = Math.floor(a); b = Math.floor(b); const m = Math.floor(A) - a + 1, k = Math.floor(B) - b + 1, lo = new Float32Array(m * k).fill(1e9), hi = new Float32Array(m * k).fill(-1e9); if (turn) for (let i = 1; i < l.length; i += 3) l[i] += 0.002 - low;
    for (let i = 0; i < l.length; i += 3) { const e = (Math.floor(l[i]) - a) * k + Math.floor(l[i + 2]) - b; lo[e] = Math.min(lo[e], l[i + 1]); hi[e] = Math.max(hi[e], l[i + 1]); } let top = 0; for (const v of hi) top = Math.max(top, v); return { a, b, m, n: k, lo, hi, top };
  };
  const over = (q: Print, u: number, v: number, f: (e: number, i: number) => boolean | void): boolean => { for (let i = 0; i < q.m; i++) for (let j = 0; j < q.n; j++) { const e = i * q.n + j; if (q.lo[e] > 1e8) continue; const a = u + q.a + i, b = v + q.b + j; if (a < 0 || b < 0 || a >= nu || b >= nv) { if (f(-1, e)) return true; continue; } if (f(a * nv + b, e)) return true; } return false; };
  /** how high up it lies there */
  const high = (q: Print, u: number, v: number, most: number): number => { let y = 0; return over(q, u, v, (k, e) => { if (k < 0) return true; y = Math.max(y, heap[k] - q.lo[e]); return y > most; }) ? 1e9 : y < 0.02 ? 0 : y; };
  /** does what is under it hold it? Not if all of that is at one end */
  const held = (q: Print, u: number, v: number, y: number): boolean => { if (!y) return true; let n = 0, a = 0, b = 0, m = 0, c = 0, d = 0; over(q, u, v, (k, e) => { const i = Math.floor(e / q.n), j = e % q.n; m++; c += i; d += j; if (k >= 0 && heap[k] - q.lo[e] > y - 0.05) { n++; a += i; b += j; } }); return Math.abs(a / n - c / m) < 0.16 * q.m + 1 && Math.abs(b / n - d / m) < 0.16 * q.n + 1; };
  const mark = (q: Print, u: number, v: number): void => { over(q, u, v, (k) => { if (k < 0) return; const [x, z] = back(Math.floor(k / nv) + 0.5, (k % nv) + 0.5), c = g.c(x0 + Math.floor(x / CELL), z0 + Math.floor(z / CELL)); if (inR.has(c)) s.ident[c] = 1; }); };
  /* what is inside of something cannot be seen any more */ s.props = s.props.filter((p, i) => i < from || !INSIDE.has(p.type));
  interface Loose { p: PropInst; s: Shape; /** where the middle of it was, on the plan */ u: number; v: number; size: number }
  const loose: Loose[] = [];
  for (const p of s.props.slice(from)) {
    const x = cm(p.x - X0), z = cm(p.z - Z0), y = cm(p.y - floor), q = shape(p), u = Math.round(U(x, z)), v = Math.round(V(x, z)), before = print(q, p.yaw, null);
    if (NAILED.has(p.type) && y > 0.8) { /* it went that way as well, and has not come all the way back */ const a = p.yaw - side * 90, k = Math.sin((a * Math.PI) / 180); if (Math.abs(k) > 0.5 && !p.p.ql) { p.p = { ...p.p, ql: Math.round(Math.sign(k) * r.range(9, 24)) }; p.id = propHash(p.type, p.seed, p.p); p.ident = true; mark(before, u, v); } continue; }
    if (FIXED.has(p.type) || y + q.lo[1] > 1.4 || q.hi[1] - q.lo[1] < 0.004) { over(before, u, v, (k, e) => { if (k >= 0 && before.lo[e] + y < 1.9) heap[k] = Math.max(heap[k], before.hi[e] + y); }); continue; }
    mark(before, u, v); const apart = APART[p.type]; if (apart) { p.p = { ...p.p, ...apart((((side * 90 - p.yaw) % 360) + 360) % 360) }; p.id = propHash(p.type, p.seed, p.p); p.ident = true; const now = print(shape(p), p.yaw, null); mark(now, u, v); over(now, u, v, (k, e) => { if (k >= 0) heap[k] = Math.max(heap[k], Math.min(0.02, now.hi[e] + y)); }); continue; }
    loose.push({ p, s: q, u: u + before.a + before.m / 2, v: v + before.b + before.n / 2, size: bulk(q) });
  }
  // the nearest ones get there first. Small ones come last, and end up on top
  loose.sort((a, b) => +(a.size < 0.03) - +(b.size < 0.03) || b.u - a.u || a.v - b.v);
  for (const o of loose) {
    const p = o.p, to = (((side * 90 - p.yaw) % 360) + 360) % 360, A = (to * Math.PI) / 180, d: V3 = [Math.sin(A), 0, -Math.cos(A)], tall = o.s.hi[1] - o.s.lo[1], wide = Math.max(0.01, Math.min(o.s.hi[0] - o.s.lo[0], o.s.hi[2] - o.s.lo[2])), flat = tall < 0.3 * wide;
    const n: V3 = flat && r.chance(0.5) ? [0, -1, 0] : rest(o.s, d, r, flat || OVER.has(p.type)), near = (v: number, of: number): number => (Math.abs(v - Math.round(v / of) * of) < 0.7 ? Math.round(v / of) * of : Math.round(v * 10) / 10), o1 = near((Math.acos(Math.max(-1, Math.min(1, -n[1]))) * 180) / Math.PI, 90), a = o1 ? near((((Math.atan2(n[0], -n[2]) * 180) / Math.PI) % 360 + 360) % 360, 90) % 360 : 0;
    const most = o.size < 0.03 ? 1.3 : o.size < 0.3 ? (r.chance(0.4) ? 0.7 : 0.12) : 0.06, short = o.size < 0.3 && r.chance(0.2) ? r.range(0.4, 1) : 1;
    let best: { q: Print; u: number; v: number; y: number; yaw: number } | null = null;
    for (let i = 0; i < 9 && !best; i++) {
      const yaw = p.yaw + Math.round(r.range(-1, 1) * (o.size > 2 ? 5 : 13)), q = print(o.s, yaw, tipping(a, o1)), v = Math.round(o.v - q.b - q.n / 2 + r.range(-1, 1) * (4 + i * 7)); const u0 = Math.round(o.u - q.a - q.m / 2), fits = (u: number): boolean => high(q, u, v, most) <= most; let k = 0; /* what stood against the wall behind it is longer now than it was deep, and comes to lie further away from that */ while (k < 90 && !fits(u0 + k) && !fits(u0 - k)) k++; if (k >= 90) continue; let u = fits(u0 + k) ? u0 + k : u0 - k;
      const from = u; if (!HEAVY.has(p.type)) while (fits(u + 1)) u++; u = Math.round(from + (u - from) * short); let y = high(q, u, v, most); const good = (): boolean => y <= most && y + q.top < R.ceil / 100 - 0.03 && !over(q, u, v, (k) => k >= 0 && !!keep[k]) && held(q, u, v, y); while (u > from && !good()) y = high(q, --u, v, most); if (!good()) continue; best = { q, u, v, y, yaw };
    }
    if (!best) continue; const { q, u, v, y, yaw } = best, [x, z] = back(u, v), more: PropParams = o1 ? { ...THEN[p.type]?.(a, o1), qo: o1, qa: a } : {};
    over(q, u, v, (k, e) => { if (k >= 0) heap[k] = Math.max(heap[k], y + q.hi[e]); }); mark(q, u, v); p.x = cm(X0 + cm(x)); p.z = cm(Z0 + cm(z)); p.y = cm(floor + y); p.yaw = ((yaw % 360) + 360) % 360; p.p = { ...p.p, ...more }; p.id = propHash(p.type, p.seed, p.p); p.ident = true;
  }
}
