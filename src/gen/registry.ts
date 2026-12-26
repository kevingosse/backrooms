/** Registry of everything that can stand, hang or lie in a room, and the ways in which it can be misremembered. */
import { F_DYE, F_TURNED, MB } from '../build/mb.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { V3 } from '../core/math.ts';
import { M, X_ATLAS, X_SHADE } from '../world/mats.ts';
import { uvOf } from '../world/atlas.ts';
import { DEEP, drape } from './drape.ts';
import { LINEN, cover } from './dust.ts';
import { tip } from './tip.ts';

export type PropParams = Record<string, number | string>;
export type PropDef = (b: MB, p: PropParams, r: RNG) => void;
export const PROPS: Record<string, PropDef> = {};
export const defProp = (name: string, f: PropDef) => { if (PROPS[name]) throw new Error(`there are two things called ${name}`); PROPS[name] = f; };
export const num = (p: PropParams, k: string, d: number): number => (typeof p[k] === 'number' ? (p[k] as number) : d);

/** how far round things have to stand off a wall they are put against, in metres */
export const STANDOFF: Record<string, number> = { wheelie: 0.36, kennel: 0.64, mailbox: 0.32, plant: 0.33, bin: 0.18, bench: 0.33, boxes: 0.32, suitrack: 0.3, flightcase: 0.31, pallet: 0.5, stepladder: 0.66 };
/** the same, as options for putting `type` against a wall */
export function against(type: string, p: PropParams, out?: number): { p: PropParams; out: number } { const o = out ?? (type === 'table' ? num(p, 'l', 0.8) / 2 + 0.02 : STANDOFF[type] ?? 0); return type === 'plant' ? { p: { ...p, bk: Math.round(((o - 0.03) / Math.max(1, num(p, 'qz', 1))) * 100) / 100 }, out: o } : { p, out: o }; }

/** picture / paper / sign on a plane at z, seen from -z */
export function poster(b: MB, name: string, cx: number, cy: number, z: number, w: number, h: number, id = X_ATLAS as number, color = 0xffffff, I = 1): MB {
  if (id === X_ATLAS) b.mat(id, color); else b.emit(id, color, I);
  return b.quad([cx + w / 2, cy - h / 2, z], [cx - w / 2, cy - h / 2, z], [cx - w / 2, cy + h / 2, z], [cx + w / 2, cy + h / 2, z], uvOf(name), Math.max(w, h) / 3);
}
/** one clock in ten is right, and so is every one that has been told to be (live) */
export const isRight = (p: Record<string, number | string>, a = p.a, b = p.a2): boolean => !!p.live || ((p.hands ?? 2) === 2 && typeof a === 'number' && typeof b === 'number' && (a * 7 + b * 3) % 10 === 0);
/** something printed on the floor, readable for someone looking towards -z */
export function floorPoster(b: MB, name: string, w: number, l: number, y = 0.003): MB { b.mat(X_ATLAS, 0xffffff); return b.quad([-w / 2, y, l / 2], [w / 2, y, l / 2], [w / 2, y, -l / 2], [-w / 2, y, -l / 2], uvOf(name)); }

const vnoise = (seed: number) => { const g = (x: number, y: number, z: number) => (hashInts(seed, x, y, z) & 0xffff) / 65535 - 0.5; return (x: number, y: number, z: number) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, s = (t: number) => t * t * (3 - 2 * t), U = s(u), V = s(v), W = s(w); let a = 0; for (let i = 0; i < 8; i++) a += g(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2)) * (i & 1 ? U : 1 - U) * (i & 2 ? V : 1 - V) * (i & 4 ? W : 1 - W); return a; }; };

/**
 * Drafts. Any object can be handed through these, and most of the wrongness in the world comes from here:
 *  qn lumps (m)   qx stretch along x   qz stretch along z   qy stretch in height   qm sag 0..1   qt twist deg/m
 *  qk made of material id   qg unfinished: bare clay   qd fused with a second attempt, offset (m)   qw how far behind it there is a wall (m)
 *  qu 1 = upside down   ql lean in degrees   qr 1 = the other half of something that has been turned over: upside down, and it looks exactly the way that one does (world/upside.ts)
 *  qo it has fallen over, by so many degrees, qa towards which side of it: 0 its front, 90 its +x (gen/tip.ts)
 *  br it hangs on a wall that breathes, which comes out so far there (cm)
 *  cab it is in a cabin that never stops, 1 going up or 2 going down: it has no place of its own, gives no light and nothing can be bumped into (game/belt.ts)
 *  qs 1 = it has snowed on it   2 = and that is all that is left of it   qsd how deep it lies (m)   qsy how far the thing itself stands in the snow on the floor (m)   qsr 1 or more: how coarse
 */
export function buildProp(b: MB, type: string, p: PropParams, seed: number): void {
  const def = PROPS[type]; if (!def) throw new Error('unknown prop ' + type);
  const qd = num(p, 'qd', 0), ql = num(p, 'ql', 0), qr = num(p, 'qr', 0), qu = num(p, 'qu', 0) || qr;
  b.lo = num(p, 'lo', 0); b.fresco = !!p.art; const dark = b.occ.length; if (ql || qu) b.push(0, 0, 0, 0, 0, qu ? 180 : ql);
  def(b, p, new RNG(seed));
  if (qd) {
    const v0 = b.verts, o0 = b.occ.length, c0 = b.col.length, l0 = b.lights.length, w = num(p, 'qw', 0); b.push(qd, 0.004, qd * 0.35, num(p, 'qdy', 38)); def(b, p, new RNG(seed + 1)); b.pop();
    // whatever stands against a wall stays on this side of it: the people next door would see it come out of theirs
    if (w) { let far = -1e9; for (let i = v0; i < b.verts; i++) far = Math.max(far, b.p[i * 3 + 2]); const d = far - w; if (d > 0) { for (let i = v0; i < b.verts; i++) b.p[i * 3 + 2] -= d; for (const o of [...b.occ.slice(o0), ...b.col.slice(c0), ...b.lights.slice(l0)]) o.z -= d; } }
  }
  if (ql || qu) b.pop(); if (b.fresco) { b.occ.length = dark; b.fresco = false; } // the shadow would be in the picture
  const n = b.verts, P = b.p, N = b.n, sx = num(p, 'qx', 1), sy = num(p, 'qy', 1), sz = num(p, 'qz', 1), lump = num(p, 'qn', 0), melt = num(p, 'qm', 0), tw = num(p, 'qt', 0), skin = num(p, 'qk', 0), clay = num(p, 'qg', 0);
  if (sx !== 1 || sy !== 1 || sz !== 1) {
    for (let i = 0; i < n; i++) { P[i * 3] *= sx; P[i * 3 + 1] *= sy; P[i * 3 + 2] *= sz; const a = N[i * 3] / sx, c = N[i * 3 + 1] / sy, d = N[i * 3 + 2] / sz, l = 1 / (Math.hypot(a, c, d) || 1); N[i * 3] = a * l; N[i * 3 + 1] = c * l; N[i * 3 + 2] = d * l; }
    for (const o of [...b.occ, ...b.col]) { const q = Math.round(o.yaw / 90) & 1; o.x *= sx; o.z *= sz; o.hx *= q ? sz : sx; o.hz *= q ? sx : sz; if ('hy' in o) { o.y *= sy; o.hy *= sy; } else { o.y0 *= sy; o.y1 *= sy; } }
    for (const l of b.lights) { l.x *= sx; l.y *= sy; l.z *= sz; }
  }
  if (lump || melt || tw) {
    const f = vnoise(hashInts(seed, 9)), g = vnoise(hashInts(seed, 10)), h = vnoise(hashInts(seed, 11)), F = 3.1; let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1]);
    const bend = (x: number, y: number, z: number): V3 => {
      if (lump) { const a = f(x * F, y * F, z * F), c = g(x * F, y * F, z * F), d = h(x * F, y * F, z * F), k = Math.min(1, Math.max(0, y) * 5 + 0.12) * lump * 2; x += a * k; y += c * k * 0.6; z += d * k; }
      if (melt) { const t = Math.max(0, y) / (top || 1), s = melt * t * (0.55 + 0.9 * (f(x * 2.2, 0.5, z * 2.2) + 0.5)); y *= 1 - s * 0.62; const o = 1 + melt * (1 - t) * 0.28; x = x * o + melt * t * t * 0.24; z = z * o + melt * t * t * 0.1 * h(x, 1, z); }
      if (tw) { const a = (tw * y * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, y, x * s + z * c]; }
      return [x, y, z];
    };
    for (let i = 0; i < n; i++) {
      const q = bend(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2];
      if (tw) { const a = (tw * q[1] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), nx = N[i * 3], nz = N[i * 3 + 2]; N[i * 3] = nx * c - nz * s; N[i * 3 + 2] = nx * s + nz * c; }
    }
    // what casts the shadow has to follow, or a dented surface ends up inside its own shadow: each box is lowered to the deepest point of its top
    for (const o of b.occ) {
      const a = (o.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), m = bend(o.x, o.y, o.z); let top = 1e9, low = 1e9;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const u = (i / 2) * o.hx, v = (j / 2) * o.hz, X = o.x + u * c - v * s, Z = o.z + u * s + v * c; top = Math.min(top, bend(X, o.y + o.hy, Z)[1]); low = Math.min(low, bend(X, o.y - o.hy, Z)[1]); }
      o.hy = Math.max(0.004, (top - low) / 2); o.y = top - o.hy; o.x = m[0]; o.z = m[2]; o.yaw += tw * o.y; if (lump) { o.hx = Math.max(o.hx * 0.5, o.hx - lump * 0.7); o.hz = Math.max(o.hz * 0.5, o.hz - lump * 0.7); }
    }
    for (const l of b.lights) [l.x, l.y, l.z] = bend(l.x, l.y, l.z);
    if (lump || melt) recomputeNormals(b);
  }
  if (lump || melt || tw || sx !== 1 || sy !== 1 || sz !== 1) b.ln = b.n.slice();
  if (skin) for (let i = 0; i < n; i++) if (b.m[i * 4] < 200) { b.m[i * 4] = skin; b.m[i * 4 + 2] |= 2; b.c[i * 4] = b.c[i * 4 + 1] = b.c[i * 4 + 2] = 255; }
  if (skin === M.sand) for (let i = 0; i < n; i++) { if (b.m[i * 4] >= 200 && b.m[i * 4] !== X_ATLAS && b.m[i * 4] !== X_SHADE) { b.m[i * 4] = skin; b.m[i * 4 + 1] = 0; b.m[i * 4 + 2] |= 2; b.c[i * 4 + 3] = 255; } if (b.m[i * 4] === skin) { b.c[i * 4] = 236; b.c[i * 4 + 1] = 228; b.c[i * 4 + 2] = 214; } } // no lamp, no glass, and it is still damp
  if (p.qs) drape(b, num(p, 'qsd', DEEP), p.qs === 2, num(p, 'qsy', 0), num(p, 'qsr', 1));
  if (p.qc) cover(b, hashInts(seed, 33), num(p, 'qcc', LINEN)); const now = b.verts; if (p.br) b.billows(0, () => num(p, 'br', 0) / 100);
  if (p.qf) b.afloat(0, 0, 0, hashInts(seed, 21), num(p, 'qf', 1) - 1);
  if (p.cab) b.occ.length = b.col.length = b.lights.length = 0;
  if (qr) for (let i = 0; i < now; i++) b.m[i * 4 + 2] |= F_TURNED;
  const dye = num(p, 'dye', 0); if (dye) for (let i = 0; i < now; i++) b.m[i * 4 + 2] |= dye * F_DYE;
  if (clay) for (let i = 0; i < now; i++) if (b.m[i * 4] !== 200 && b.m[i * 4] !== 201) { b.m[i * 4] = M.pPaint; b.c[i * 4] = 214; b.c[i * 4 + 1] = 209; b.c[i * 4 + 2] = 196; }
  if (p.qo) tip(b, type, num(p, 'qa', 0), num(p, 'qo', 90));
}
/** keep hard edges: every vertex blends the face normals it already roughly agrees with */
function recomputeNormals(b: MB): void {
  const n = b.verts, a = new Float32Array(n * 3), P = b.p;
  for (let i = 0; i < b.idx.length; i += 3) { const p = b.idx[i] * 3, q = b.idx[i + 1] * 3, r = b.idx[i + 2] * 3, ux = P[q] - P[p], uy = P[q + 1] - P[p + 1], uz = P[q + 2] - P[p + 2], vx = P[r] - P[p], vy = P[r + 1] - P[p + 1], vz = P[r + 2] - P[p + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [p, q, r]) { a[k] += x; a[k + 1] += y; a[k + 2] += z; } }
  for (let i = 0; i < n; i++) { const l = Math.hypot(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); if (l < 1e-12) continue; const x = a[i * 3] / l, y = a[i * 3 + 1] / l, z = a[i * 3 + 2] / l; if (x * b.n[i * 3] + y * b.n[i * 3 + 1] + z * b.n[i * 3 + 2] > 0) { b.n[i * 3] = x; b.n[i * 3 + 1] = y; b.n[i * 3 + 2] = z; } }
}
export type { V3 };
