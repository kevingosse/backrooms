/**
 * What comes down from above lies on whatever is in its way, and takes on its shape: deep where there is room for it, round at the edges, a thin line on a rail, and nothing where it is too steep. What is under something else gets none.
 * So a thing is looked at from above: how high is it there, how steep, and how far is it from there to the edge? That is all one has to know, whatever the thing is.
 *
 * And when the thing is taken away, the snow can stay where it is. It knows what it has been lying on.
 */
import { DROPS, type MB } from '../build/mb.ts';
import { clamp, lerp } from '../core/math.ts';
import { M, isInk } from '../world/mats.ts';

/** how deep it is where nothing disturbs it (m) */
export const DEEP = 0.07;
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** for every cell of a grid: how far it is to the nearest one that counts (in cells), and which one that is. -1: there is none */
function nearest(w: number, h: number, on: (k: number) => boolean): { d: Float32Array; at: Int32Array } {
  const d = new Float32Array(w * h).fill(1e6), at = new Int32Array(w * h).fill(-1), g = new Int32Array(w * h).fill(-1), v = new Int32Array(w + 1), z = new Float64Array(w + 2), f = new Float64Array(w);
  for (let x = 0; x < w; x++) { let l = -1; for (let j = 0; j < h; j++) { const k = j * w + x; if (on(k)) l = j; g[k] = l; } l = -1; for (let j = h - 1; j >= 0; j--) { const k = j * w + x; if (on(k)) l = j; if (l >= 0 && (g[k] < 0 || l - j < j - g[k])) g[k] = l; } }
  for (let j = 0; j < h; j++) {
    let n = -1; for (let q = 0; q < w; q++) { const r = g[j * w + q]; if (r < 0) continue; f[q] = (r - j) * (r - j); let s = -1e18; while (n >= 0) { const p = v[n]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); if (s > z[n]) break; n--; } if (n < 0) s = -1e18; n++; v[n] = q; z[n] = s; z[n + 1] = 1e18; }
    if (n < 0) continue; let i = 0; for (let q = 0; q < w; q++) { while (z[i + 1] < q) i++; const p = v[i], k = j * w + q; d[k] = Math.sqrt((q - p) * (q - p) + f[p]); at[k] = g[j * w + p] * w + p; }
  }
  return { d, at };
}
/** the mean of what is around each cell, r cells to every side. Two passes over the rows and the columns */
function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  let s = a; for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(a.length), [n, m, u, v] = pass ? [w, h, 1, w] : [h, w, w, 1]; for (let j = 0; j < n; j++) { let q = 0; const at = (i: number): number => s[j * u + clamp(i, 0, m - 1) * v]; for (let i = -r; i <= r; i++) q += at(i); for (let i = 0; i < m; i++) { o[j * u + i * v] = q / (2 * r + 1); q += at(i + r + 1) - at(i - r); } } s = o; } return s;
}
function widest(a: Float32Array, w: number, h: number, r: number): Float32Array {
  let s = a; for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(a.length), [n, m, u, v] = pass ? [w, h, 1, w] : [h, w, w, 1]; for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { let q = 0; for (let e = Math.max(0, i - r); e <= Math.min(m - 1, i + r); e++) q = Math.max(q, s[j * u + e * v]); o[j * u + i * v] = q; } s = o; } return s;
}

/**
 * t: how deep. gone: only the snow is left, and it can come down (see MB.falling). sink: how far the thing stands in the snow on the floor, which is where everything ends up (m).
 * mesh: how fine it is made, 1 as fine as one can see from close by
 */
export function drape(b: MB, t = DEEP, gone = false, sink = 0, mesh = 1): void {
  if (gone) { b.col.length = 0; b.lights.length = 0; } if (b.dry || !b.idx.length) return;
  const P = b.p, I = b.idx; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < I.length; i++) { if (isInk(b.m[I[i] * 4])) continue; const v = I[i] * 3; x0 = Math.min(x0, P[v]); x1 = Math.max(x1, P[v]); z0 = Math.min(z0, P[v + 2]); z1 = Math.max(z1, P[v + 2]); } if (x1 < x0) return;
  const f = clamp(Math.max(x1 - x0, z1 - z0) / 260, 0.005, 0.012), e = 3, W = Math.ceil((x1 - x0) / f) + 2 * e + 1, N = Math.ceil((z1 - z0) / f) + 2 * e + 1, X0 = x0 - e * f, Z0 = z0 - e * f, H = new Float32Array(W * N).fill(-1), S = new Float32Array(W * N);
  for (let i = 0; i < I.length; i += 3) {
    if (isInk(b.m[I[i] * 4])) continue; const p = I[i] * 3, q = I[i + 1] * 3, r = I[i + 2] * 3, ax = P[p], ay = P[p + 1], az = P[p + 2], bx = P[q] - ax, by = P[q + 1] - ay, bz = P[q + 2] - az, cx = P[r] - ax, cy = P[r + 1] - ay, cz = P[r + 2] - az, D = bx * cz - cx * bz; if (Math.abs(D) < 1e-9) continue;
    const nx = by * cz - bz * cy, nz = bx * cy - by * cx, up = Math.abs(D) / Math.hypot(nx, D, nz), i0 = Math.max(0, Math.ceil((ax + Math.min(0, bx, cx) - X0) / f - 0.01)), i1 = Math.min(W - 1, Math.floor((ax + Math.max(0, bx, cx) - X0) / f + 0.01)), j0 = Math.max(0, Math.ceil((az + Math.min(0, bz, cz) - Z0) / f - 0.01)), j1 = Math.min(N - 1, Math.floor((az + Math.max(0, bz, cz) - Z0) / f + 0.01));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const x = X0 + k * f - ax, z = Z0 + j * f - az, u = (x * cz - cx * z) / D, v = (bx * z - x * bz) / D; if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue; const y = ay + u * by + v * cy, o = j * W + k; if (y > H[o]) { H[o] = y; S[o] = up; } }
  }
  if (gone) { b.p.length = b.n.length = b.ln.length = b.uv.length = b.c.length = b.m.length = b.idx.length = b.occ.length = b.spins.length = b.airs.length = 0; }
  // the upper edge of something thin. From above it is only a line, and it lies there all the same
  const steep = 0.42, rim: number[] = []; for (let j = 1; j < N - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (H[k] < sink + 0.03 || S[k] >= steep) continue; let hi = -1e9, lo = 1e9; for (const q of [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1]) { hi = Math.max(hi, H[q]); lo = Math.min(lo, H[q]); } if (hi < H[k] + f * 1.3 && lo < H[k] - 0.02) rim.push(k); }
  for (const k of rim) { S[k] = 1; for (const q of [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1]) if (H[q] < H[k] - 0.02) { H[q] = H[k]; S[q] = 1; } }
  for (const [x, z, r] of b.bare) for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) if (Math.hypot(X0 + i * f - x, Z0 + j * f - z) < r) S[j * W + i] = 0;
  // pieces of it that belong together: no step between them that is higher than the snow could hide
  const lab = new Int32Array(W * N).fill(-1), step = f * 2 + t * 0.45, stack: number[] = []; let n = 0;
  for (let k0 = 0; k0 < H.length; k0++) {
    if (lab[k0] >= 0 || H[k0] < sink + 0.03 || S[k0] < steep) continue; const l = [k0]; lab[k0] = n; stack.push(k0); let i0 = W, i1 = 0, j0 = N, j1 = 0;
    while (stack.length) { const k = stack.pop()!, x = k % W, z = (k / W) | 0; i0 = Math.min(i0, x); i1 = Math.max(i1, x); j0 = Math.min(j0, z); j1 = Math.max(j1, z); for (const q of [k - 1, k + 1, k - W, k + W]) if (lab[q] < 0 && H[q] >= sink + 0.03 && S[q] >= steep && Math.abs(H[q] - H[k]) < step) { lab[q] = n; l.push(q); stack.push(q); } }
    n++; if (l.length * f * f > (gone ? 1.1e-3 : 2.2e-4)) piece(b, { W, N, H, S, lab, f, X0, Z0 }, l, n - 1, [i0, i1, j0, j1], t, gone, sink, mesh);
  }
}

interface Seen { W: number; N: number; H: Float32Array; S: Float32Array; lab: Int32Array; f: number; X0: number; Z0: number }
function piece(b: MB, g: Seen, l: number[], id: number, [i0, i1, j0, j1]: number[], t: number, gone: boolean, sink: number, mesh: number): void {
  const { W, f } = g, e = 6, w = i1 - i0 + 1 + 2 * e, h = j1 - j0 + 1 + 2 * e, n = w * h, X0 = g.X0 + (i0 - e) * f, Z0 = g.Z0 + (j0 - e) * f, of = (k: number): number => { const x = (k % w) + i0 - e, z = ((k / w) | 0) + j0 - e; return x < 0 || z < 0 || x >= W || z >= g.N ? -1 : z * W + x; };
  const on = new Uint8Array(n), H = new Float32Array(n), free = new Uint8Array(n); for (const k of l) on[((k / W | 0) - j0 + e) * w + (k % W) - i0 + e] = 1; for (let k = 0; k < n; k++) { const o = of(k); H[k] = o < 0 ? -1 : g.H[o]; }
  // where it ends in the open, and where it runs into something higher
  for (let k = 0; k < n; k++) if (on[k]) for (const q of [k - 1, k + 1, k - w, k + w]) if (!on[q] && H[q] < H[k] + 0.012) free[q] = 1;
  const out = nearest(w, h, (k) => !!on[k]), open = nearest(w, h, (k) => !!free[k]), inside = new Uint8Array(n), sd = new Float32Array(n), base = new Float32Array(n), one = new Float32Array(n), sum = new Float32Array(n), dIn = new Float32Array(n), sl = new Float32Array(n);
  for (let k = 0; k < n; k++) { const a = out.at[k]; inside[k] = on[k] || (H[k] > H[a] + 0.012 && out.d[k] <= 2.3) ? 1 : 0; base[k] = H[a]; if (on[k]) { one[k] = 1; sum[k] = H[k]; } dIn[k] = inside[k] ? Math.min(open.d[k] * f, 1) : 0; sd[k] = inside[k] ? -Math.min((open.d[k] - 0.5) * f, 1) : (out.d[k] - 0.5) * f; const o = of(a >= 0 ? a : k); sl[k] = smooth(0.42, 0.78, g.S[o] ?? 0); }
  const rb = Math.max(1, Math.round((t * 0.42) / f)), S1 = blur(blur(sum, w, h, rb), w, h, rb), S0 = blur(blur(one, w, h, rb), w, h, rb), D = blur(blur(sd, w, h, 1), w, h, 1), most = blur(widest(dIn, w, h, Math.round((t * 1.2) / f)), w, h, 2), SL = blur(sl, w, h, 3);
  for (let k = 0; k < n; k++) if (S0[k] > 1e-4) base[k] = lerp(base[k], S1[k] / S0[k], smooth(0.2, 1.6, dIn[k] / (rb * f)));
  const B = blur(base, w, h, 1), at = (a: Float32Array, x: number, z: number): number => { const u = clamp((x - X0) / f, 0, w - 1.001), v = clamp((z - Z0) / f, 0, h - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * w + i; return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + w] * (1 - p) + a[k + w + 1] * p) * q; };
  const LIP = 0.004, OVER = 0.004, edge = (x: number, z: number): number => at(D, x, z) - OVER;
  const under = (x: number, z: number): number => at(B, x, z), top = (x: number, z: number): number => { const d = Math.max(0, -edge(x, z)), m = Math.min(at(most, x, z), t * 1.25), T = Math.min(t, 2 * m) * at(SL, x, z) * (1 + 0.1 * Math.sin(x * 3.1 + z * 1.7 + id) * Math.sin(z * 2.3 - x * 1.3)), u = clamp(d / Math.max(0.004, Math.min(m, T * 0.95)), 0, 1), p = Math.sqrt(u * (2 - u)); return under(x, z) + T * p - LIP * (1 - p); };
  let wide = 0, low = 1e9, cx = 0, cz = 0; for (let k = 0; k < n; k++) if (on[k]) { wide = Math.max(wide, dIn[k]); low = Math.min(low, H[k]); cx += X0 + (k % w) * f; cz += Z0 + ((k / w) | 0) * f; } cx /= l.length; cz /= l.length; if (Math.min(t, 2 * wide) < 0.004) return;
  const r = clamp(Math.min(Math.max(w, h) * f / 22, wide * 0.55, t * 0.42) * mesh, 0.0065, 0.05), A = Math.ceil((w * f) / r), C = Math.ceil((h * f) / r), V = A + 1, F = new Float32Array(V * (C + 1)), node = new Int32Array(F.length).fill(-1), cut = new Map<number, number>(), from = b.verts, q0 = r * 0.4;
  for (let j = 0; j <= C; j++) for (let i = 0; i <= A; i++) F[j * V + i] = Math.min(edge(X0 + i * r, Z0 + j * r), 0.05); b.mat(M.snow).tri(); let floor = false;
  const put = (x: number, z: number): number => { const y = floor ? under : top, nx = y(x - q0, z) - y(x + q0, z), nz = y(x, z - q0) - y(x, z + q0), k = floor ? -1 : 1; return b.v(x, floor ? under(x, z) - LIP : top(x, z), z, nx * k, 2 * q0 * k, nz * k, 0, 0, floor ? 0.86 : 1); };
  const nod = (k: number): number => (node[k] >= 0 ? node[k] : (node[k] = put(X0 + (k % V) * r, Z0 + ((k / V) | 0) * r)));
  const cross = (a: number, q: number): number => { const k = Math.min(a, q) * 2 + (Math.abs(a - q) === 1 ? 0 : 1); let v = cut.get(k); if (v === undefined) { const s = F[a] / (F[a] - F[q]), x = lerp(a % V, q % V, s), z = lerp((a / V) | 0, (q / V) | 0, s); cut.set(k, (v = put(X0 + x * r, Z0 + z * r))); } return v; };
  const sheet = (): void => { for (let j = 0; j < C; j++) for (let i = 0; i < A; i++) { const k = j * V + i, q = [k + V, k + V + 1, k + 1, k], o: number[] = []; for (let c = 0; c < 4; c++) { const a = q[c], d = q[(c + 1) & 3]; if (F[a] < 0) o.push(nod(a)); if (F[a] < 0 !== F[d] < 0) o.push(cross(a, d)); } for (let c = 1; c < o.length - 1; c++) if (floor) b.t(o[0], o[c + 1], o[c]); else b.t(o[0], o[c], o[c + 1]); } };
  sheet(); if (!gone) return;
  // nothing is left under it: so it has an underside, and that is the shape of what has been there
  floor = true; node.fill(-1); cut.clear(); sheet(); b.falling(from, cx, cz, Math.max(0, low - sink));
  // and it still throws the shadow
  const c = clamp(Math.min(w - 2 * e, h - 2 * e) * f / 3, 0.05, 0.3), has = (x: number, z: number): boolean => edge(x, z) < -0.4 * c; for (let z = Z0 + c / 2; z < Z0 + h * f; z += c) { let a = -1e9; for (let x = X0 + c / 2; x < X0 + w * f + c; x += c) { const y = has(x, z); if (y && a < -1e8) a = x; if (!y && a > -1e8) { let lo = 1e9; for (let e = a; e < x - c * 0.5; e += c * 0.5) lo = Math.min(lo, under(e, z)); b.occBox((a + x - c) / 2, lo + 0.004, z, x - a, 0.006, /* they do not all hang at the same height, and no light gets through between them */ c * 1.5, { solid: false }); a = -1e9; } if (y) b.falls.push([x, z, low - sink]); } } if (!b.falls.length) b.falls.push([cx, cz, low - sink]);
}
