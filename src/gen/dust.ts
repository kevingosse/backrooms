/**
 * DUST SHEETS. Whatever is not needed for the time being gets one thrown over it, so that it stays clean, and from then on one has to guess what it is.
 *
 * It works for anything, like the snow (drape.ts): the thing is looked at from above, how high is it where. The cloth lies on what is highest and is pulled tight from there to the next thing that holds it up, and down to
 * the floor all round, a hand's width outside of what it hides: so it is the skin of a drum over a landscape of furniture. Around the hem there is too much of it, and what is too much makes folds, which get
 * lost further up. The thing itself is taken away again. Nobody can see it, and it costs triangles.
 */
import type { MB } from '../build/mb.ts';
import { clamp } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M, isInk } from '../world/mats.ts';

/** what they are made of */
export const LINEN = 0xf1ede1;
/** noise in the plane, -1..1, with a new value every metre */
const wave = (seed: number) => (x: number, z: number): number => {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p: number, q: number): number => (hashInts(p + 512, q + 512, seed) % 2001) / 1000 - 1;
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
};

/** a grid of W times N points that are f apart, the first one at x, z */
interface Grid { W: number; N: number; f: number; x: number; z: number }

/**
 * How a cloth comes to lie. O: what holds it up (0: nothing), F: below zero where there is any cloth, and there it ends on the floor. heavy: how much it hangs through.
 * Every point goes to where its four neighbours have it, a little lower for its own weight, and not below what is underneath.
 */
function hang({ W, N, f }: Grid, O: Float32Array, F: Float32Array, heavy: number, E?: Float32Array): Float32Array {
  const n = W * N, C = O.slice(), steep = 5.5 * f, sag = heavy * f * f;
  for (let j = 1; j < N; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; C[k] = Math.max(C[k], C[k - 1] - steep, C[k - W] - steep); }
  for (let j = N - 2; j >= 0; j--) for (let i = W - 2; i > 0; i--) { const k = j * W + i; C[k] = Math.max(C[k], C[k + 1] - steep, C[k + W] - steep); }
  for (let k = 0; k < n; k++) if (F[k] >= 0) C[k] = E ? E[k] : 0;
  for (let it = 0; it < 240; it++) for (let j = 1; j < N - 1; j++) for (let k = j * W + 1 + ((j + it) & 1), to = j * W + W - 1; k < to; k += 2) { if (F[k] >= 0) continue; const v = (C[k - 1] + C[k + 1] + C[k - W] + C[k + W]) * 0.25 - sag; C[k] = Math.max(O[k], C[k] + 1.72 * (v - C[k])); }
  for (let it = 0; it < 2; it++) { const Q = C.slice(); for (let j = 1; j < N - 1; j++) for (let k = j * W + 1, to = j * W + W - 1; k < to; k++) if (F[k] < 0) C[k] = Q[k] * 0.4 + (Q[k - 1] + Q[k + 1] + Q[k - W] + Q[k + W]) * 0.15; }
  return C;
}
/** the cloth itself, T: how high it is where. Not a single thread of it lies quite flat. E: how high it ends, if that is not on the floor. tone: what colour it is where */
function cloth(b: MB, G: Grid, F: Float32Array, T: Float32Array, seed: number, color: number, E?: Float32Array, tone?: (x: number, z: number) => number): void {
  const { W, N, f } = G, n = W * N, w3 = wave(hashInts(seed, 7)), w4 = wave(hashInts(seed, 8));
  for (let k = 0; k < n; k++) { if (F[k] >= 0) { T[k] = E ? E[k] : 0; continue; } const x = G.x + (k % W) * f, z = G.z + ((k / W) | 0) * f, u = clamp(-F[k] / 0.05, 0, 1), a = w3(x / 0.21 + z * 0.9, z / 0.3), c = w4(x / 0.46, z / 0.33 - x * 0.8); T[k] = Math.max(0, T[k]) + u * (0.0075 * (1 - Math.abs(a) * 2.2) + 0.006 * c + 0.006); }
  const V = new Int32Array(n).fill(-1), cut = new Map<number, number>(); b.mat(M.pFabric, color).tri();
  const put = (k: number, l = k, s = 0): number => { // on the line from k to l
    const g = (q: number, d: number): number => (T[q + d] - T[q - d]) / (2 * f), i = k % W, j = (k / W) | 0, i2 = l % W, j2 = (l / W) | 0, x = G.x + (i + (i2 - i) * s) * f, z = G.z + (j + (j2 - j) * s) * f, ins = F[k] < 0 ? k : l, gx = g(ins, 1), gz = g(ins, W), hol = (T[ins - 1] + T[ins + 1] + T[ins - W] + T[ins + W] - 4 * T[ins]) / (f * (1 + Math.hypot(gx, gz)));
    if (tone) b.tint(tone(x, z)); return b.v(x, l === k ? T[k] + 0.002 : E ? T[k] + (T[l] - T[k]) * s + 0.002 : 0.003, z, -gx, 1, -gz, 0, 0, clamp(1 - hol * 0.55, 0.5, 1));
  };
  const node = (k: number): number => (V[k] >= 0 ? V[k] : (V[k] = put(k))), cross = (a: number, q: number): number => { const k = Math.min(a, q) * 2 + (Math.abs(a - q) === 1 ? 0 : 1); let v = cut.get(k); if (v === undefined) cut.set(k, (v = put(a, q, F[a] / (F[a] - F[q])))); return v; };
  for (let j = 1; j < N - 2; j++) for (let i = 1; i < W - 2; i++) { const k = j * W + i, q = [k + W, k + W + 1, k + 1, k], o: number[] = []; for (let c = 0; c < 4; c++) { const a = q[c], d = q[(c + 1) & 3]; if (F[a] < 0) o.push(node(a)); if (F[a] < 0 !== F[d] < 0) o.push(cross(a, d)); } for (let c = 1; c < o.length - 1; c++) b.t(o[0], o[c], o[c + 1]); }
}

/** how high whatever has been built is where, seen from above */
function tops(b: MB, G: Grid, H: Float32Array): void {
  const P = b.p, I = b.idx, { W, N, f } = G;
  for (let i = 0; i < I.length; i += 3) {
    if (isInk(b.m[I[i] * 4])) continue; const p = I[i] * 3, q = I[i + 1] * 3, r = I[i + 2] * 3, ax = P[p], ay = P[p + 1], az = P[p + 2], bx = P[q] - ax, by = P[q + 1] - ay, bz = P[q + 2] - az, cx = P[r] - ax, cy = P[r + 1] - ay, cz = P[r + 2] - az, D = bx * cz - cx * bz;
    const at = (x: number, y: number, z: number): void => { const i = Math.round((x - G.x) / f), j = Math.round((z - G.z) / f), k = j * W + i; if (i >= 0 && j >= 0 && i < W && j < N && y > H[k]) H[k] = y; }; at(ax, ay, az); at(ax + bx, ay + by, az + bz); at(ax + cx, ay + cy, az + cz); if (Math.abs(D) < 1e-9) continue; // what is upright is only a line from up there
    const i0 = Math.max(0, Math.ceil((ax + Math.min(0, bx, cx) - G.x) / f)), i1 = Math.min(W - 1, Math.floor((ax + Math.max(0, bx, cx) - G.x) / f)), j0 = Math.max(0, Math.ceil((az + Math.min(0, bz, cz) - G.z) / f)), j1 = Math.min(N - 1, Math.floor((az + Math.max(0, bz, cz) - G.z) / f));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const x = G.x + k * f - ax, z = G.z + j * f - az, u = (x * cz - cx * z) / D, v = (bx * z - x * bz) / D; if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue; const y = ay + u * by + v * cy, o = j * W + k; if (y > H[o]) H[o] = y; }
  }
}
/** everything that holds a cloth up is a little rounder than it was: none can be folded over an edge as sharp as that of a chair */
function rounder({ W, N, f }: Grid, H: Float32Array): Float32Array {
  const O = new Float32Array(W * N), w = Math.max(1, Math.round(0.02 / f)); for (let j = w; j < N - w; j++) for (let i = w; i < W - w; i++) { let top = 0; for (let y = -w; y <= w; y++) for (let x = -w; x <= w; x++) { const h = H[(j + y) * W + i + x], d = (x * x + y * y) / (w * w + 0.5); if (h > 0.03 && d <= 1) top = Math.max(top, h + 0.009 - 0.012 * d); } O[j * W + i] = top; } return O;
}
/** over everything that has been built so far. seed: how it has come to lie. out: how far from the thing the hem touches the floor (m) */
export function cover(b: MB, seed: number, color = LINEN, out = 0.1, heavy = 1.6): void {
  b.lights.length = 0; if (b.dry || !b.idx.length) return; const P = b.p, I = b.idx; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < I.length; i++) { if (isInk(b.m[I[i] * 4])) continue; const v = I[i] * 3; x0 = Math.min(x0, P[v]); x1 = Math.max(x1, P[v]); z0 = Math.min(z0, P[v + 2]); z1 = Math.max(z1, P[v + 2]); } if (x1 < x0) return;
  const f = clamp(Math.max(x1 - x0, z1 - z0) / 84, 0.0135, 0.034), e = Math.ceil((out * 1.9 + 0.03) / f) + 2, W = Math.ceil((x1 - x0) / f) + 2 * e + 1, N = Math.ceil((z1 - z0) / f) + 2 * e + 1, n = W * N, G: Grid = { W, N, f, x: x0 - e * f, z: z0 - e * f }, H = new Float32Array(n);
  tops(b, G, H);
  b.p.length = b.n.length = b.ln.length = b.uv.length = b.c.length = b.m.length = b.idx.length = b.spins.length = b.airs.length = 0;
  const O = rounder(G, H);
  // how far it is to the outline of what stands there, and to which point of it. In a few passes, which is good enough for a hem
  const near = new Int32Array(n).fill(-1), dist = (k: number, a: number): number => (a < 0 ? 1e9 : Math.hypot((k % W) - (a % W), ((k / W) | 0) - ((a / W) | 0))); for (let k = 0; k < n; k++) if (O[k]) near[k] = k;
  const look = (k: number, q: number): void => { if (dist(k, near[q]) < dist(k, near[k])) near[k] = near[q]; };
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 1; j < N - 1; j++) { for (let i = 1; i < W - 1; i++) { const k = j * W + i; look(k, k - 1); look(k, k - W); look(k, k - W - 1); look(k, k - W + 1); } for (let i = W - 2; i > 0; i--) look(j * W + i, j * W + i + 1); }
    for (let j = N - 2; j > 0; j--) { for (let i = W - 2; i > 0; i--) { const k = j * W + i; look(k, k + 1); look(k, k + W); look(k, k + W + 1); look(k, k + W - 1); } for (let i = 1; i < W - 1; i++) look(j * W + i, j * W + i - 1); }
  }
  // folds are what depends on where along the outline one is
  const w1 = wave(hashInts(seed, 5)), w2 = wave(hashInts(seed, 6)), F = new Float32Array(n);
  for (let k = 0; k < n; k++) { const a = near[k], x = (k % W) - (a % W), z = ((k / W) | 0) - ((a / W) | 0), l = Math.hypot(x, z) * f, t = l > 0 ? out / l : 0, ex = G.x + (a % W) * f + x * f * t, ez = G.z + ((a / W) | 0) * f + z * f * t; F[k] = l - out * (1 + 0.5 * w1(ex / 0.115, ez / 0.115) + 0.4 * w2(ex / 0.3, ez / 0.3)); }
  cloth(b, G, F, hang(G, O, F, heavy), seed, color);
}
/**
 * A BLANKET over somebody who is lying there, with the head at the end where z is largest. from x0 to x1 and from z0 to z1 it lies on whatever has been built so far, which stays there. low: how high above the floor it ends at the sides and at the feet.
 * Where the head is it ends on what it lies on, and has been turned down so that one sees the sheet. lift: something else that holds it up, wrinkles for instance. under: what nobody is going to see, and so it is not kept
 */
export function blanket(b: MB, seed: number, color: number, [x0, z0, x1, z1]: readonly [number, number, number, number], low: number, o: { heavy?: number; down?: number; lift?: (x: number, z: number) => number; under?: MB } = {}): void {
  if (b.dry) return; const f = 0.021, e = 4, W = Math.ceil((x1 - x0) / f) + 2 * e + 1, N = Math.ceil((z1 - z0) / f) + 2 * e + 1, n = W * N, G: Grid = { W, N, f, x: x0 - e * f, z: z0 - e * f }, H = new Float32Array(n); tops(b, G, H); if (o.under) tops(o.under, G, H); const O = rounder(G, H), F = new Float32Array(n), E = new Float32Array(n), w1 = wave(hashInts(seed, 5)), w2 = wave(hashInts(seed, 6)), down = o.down ?? 0.15;
  for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) { const k = j * W + i, x = G.x + i * f, z = G.z + j * f, top = z1 + 0.018 * w1(x / 0.3, 1.5) + 0.01 * w2(x / 0.12, 3.1); F[k] = Math.max(x0 - x + 0.012 * w1(z / 0.16, 7), x - x1 + 0.012 * w1(z / 0.16, 9), z0 - z + 0.012 * w1(x / 0.16, 5), z - top); E[k] = z > top - 0.001 && x > x0 && x < x1 ? O[k] + 0.012 : low; if (o.lift && F[k] < 0) O[k] = Math.max(O[k], O[k] + o.lift(x, z)); }
  const T = hang(G, O, F, o.heavy ?? 7, E); for (let k = 0; k < n; k++) if (F[k] < 0 && T[k] < O[k]) T[k] = O[k]; for (let k = 0; k < n; k++) { const z = G.z + ((k / W) | 0) * f, d = z - (z1 - down); if (F[k] < 0 && d > -f) T[k] += 0.011 * clamp((d + f) / f, 0, 1); } // turned down it is twice as thick
  cloth(b, G, F, T, seed, color, E, (_, z) => (z > z1 - down ? 0xf0eee4 : color));
}
/** the same without anything under it: somebody has got up, or has pulled it off. It lies on nothing but its own folds. r: how wide (m) */
export function heap(b: MB, seed: number, r = 0.62, color = LINEN): void {
  if (b.dry) return; const f = 0.0135, m = Math.ceil((r * 1.42) / f) + 3, W = 2 * m + 1, n = W * W, G: Grid = { W, N: W, f, x: -m * f, z: -m * f }, F = new Float32Array(n), O = new Float32Array(n), q = new RNG(seed), w1 = wave(hashInts(seed, 1)), w2 = wave(hashInts(seed, 2)), a0 = q.range(0, 6.28);
  for (let k = 0; k < n; k++) { const x = ((k % W) - m) * f, z = (((k / W) | 0) - m) * f, a = Math.atan2(z, x); F[k] = Math.hypot(x, z) - r * (1 + 0.18 * Math.sin(2 * a + a0) + 0.1 * Math.sin(3 * a - a0 * 2) + 0.08 * w1(3 + 2.6 * Math.cos(a), 3 + 2.6 * Math.sin(a)) + 0.05 * w2(9 + 5.5 * Math.cos(a), 9 + 5.5 * Math.sin(a))); }
  for (let k = 0; k < n; k++) if (F[k] < -0.05) { const x = ((k % W) - m) * f, z = (((k / W) | 0) - m) * f; O[k] = 0.062 * Math.exp((-3.2 * (x * x + z * z)) / (r * r)); } // there is some more of it below
  // where it has folded: lines that wind about, highest in the middle, most of them more or less side by side
  for (let i = 0; i < 17; i++) { let a = a0 + (i < 10 ? q.gauss() * 0.35 : q.range(0, 6.28)), bend = q.range(-2.4, 2.4); const L = r * q.range(0.7, 1.5), top = q.range(0.07, i < 10 ? 0.21 : 0.15), d = q.range(-0.55, 0.55) * r, e = q.range(-0.25, 0.25) * r; let x = e * Math.cos(a) - d * Math.sin(a) - (Math.cos(a) * L) / 2, z = e * Math.sin(a) + d * Math.cos(a) - (Math.sin(a) * L) / 2; for (let s = 0; s < L; s += f * 0.5) { const t = s / L, h = top * Math.pow(4 * t * (1 - t), 0.7) * Math.exp((-1.1 * (x * x + z * z)) / (r * r)), k = Math.round(z / f + m) * W + Math.round(x / f + m); if (k >= 0 && k < n && F[k] < -0.03 && h > O[k]) O[k] = h; x += Math.cos(a) * f * 0.5; z += Math.sin(a) * f * 0.5; a += bend * f * 0.5; if (q.chance(0.02)) bend = q.range(-3.4, 3.4); } }
  cloth(b, G, F, hang(G, O, F, 5), seed, color);
}
