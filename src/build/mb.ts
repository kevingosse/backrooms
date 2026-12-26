/**
 * Mesh builder for props. Everything in the world that is not a wall is modelled in code with this:
 * chamfered boxes, tubes, lathes, parametric surfaces and signed distance fields (surface nets).
 * Local space: metres, y up, the front of an object faces -z.
 */
import { V3 } from '../core/math.ts';
import { M } from '../world/mats.ts';

export const F_VLIT = 1;   // lit per vertex (props)
/** instead of 1 for a lamp that flickers: this one changes with the film, see world/film.ts */
export const FILM = 3;
/** and this one goes on when somebody comes, see game/sensor.ts */
export const SENSE = 5;
/** this one comes in between bars, and somebody may be standing in front of them, see game/den.ts */
export const BARS = 7;
/** and this one comes out of a machine, see game/vend.ts */
export const VEND = 8;
export const F_TRI = 2;    // triplanar texture from the free frame
export const F_STATIC = 4; // wall/floor/ceiling: uv carries heights
export const /** what it has been washed with, see Sheet.dye: once or twice this */ F_DYE = 16;
export const F_ART = 8; // a picture may be painted over it, see props_art.ts
export const F_LIVE = 64; // a wall that breathes: the red of it says how much more light it gets then, see build/lung.ts
/** the upper half of a corridor that is the same upside down. It looks the way the lower half does from where one would be if one were turned over, see world/upside.ts */
export const F_TURNED = 128;
/** the part of something that goes round. Below that they are parts of a body */
export const SPIN = 20, /** and of something that floats. See afloat() */ AFLOAT = 21, /** the wings of the door that goes round, see gen/props_rotor.ts. There is one angle for all of them */ TURN = 22, /** a part that is not fixed to the rest of the thing. See loose() */ LOOSE = 23, /** the same, but it stays on the floor: a shadow */ LIES = 24, /** snow on something that is not there any more. It can come down. See falling() */ DROPS = 25, /** a step of stairs that go by themselves. See goes() */ RUNS = 26, /** what breathes, and what has a pulse: it swells. See breathes() */ BREATHES = 27, BEATS = 28, /** and what is moved by it as a whole, towards the front of the thing: north, east, south, west. See billows() */ BLOWS = 29, /** it hangs where cabins go past, and their lamps are all the light there is. See passes() */ PASSES = 33;

export interface Occ { /** box, cylinder, ellipsoid, box with a round hole through it along its z */ t: 0 | 1 | 2 | 3; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; /** the hole: its middle, seen from the middle of the box, and its radius */ ox?: number; oy?: number; r?: number; /** it is not upright: where its own x, y and z go, one after the other. There is no yaw then */ m?: number[] }
/** how far it goes from its middle along x, y and z, at most */
export function reach(o: Occ): V3 {
  if (o.m) return [0, 1, 2].map((i) => Math.abs(o.m![i]) * o.hx + Math.abs(o.m![3 + i]) * o.hy + Math.abs(o.m![6 + i]) * o.hz) as V3;
  const [s, c] = yawSC(o.yaw); return [Math.abs(o.hx * c) + Math.abs(o.hz * s), o.hy, Math.abs(o.hx * s) + Math.abs(o.hz * c)];
}
export interface Col { t: 0 | 1; x: number; z: number; hx: number; hz: number; yaw: number; y0: number; y1: number; /** whoever stands on it is carried towards its front, so many metres a second */ run?: number; /** it is the steps of stairs that go by themselves, see world/ride.ts: how long the straight part is, where the edges of the steps are, where it begins (along z, seen from the middle of this), and whether it goes up towards +z (1), down (-1) or stands still. y0 and y1 are how high it is where it begins */ lane?: Lane; /** one walks up or down on it (world/tier.ts): it is as high as y0 at its back (+z) and as y1 at its front. Above 0: that is a rail along such a thing, and it stands so high above it */ ramp?: number }
export interface Lane { L: number; off: number; z: number; way: number }
export interface LightDef {
  kind: 0 | 1; // rect, sphere
  x: number; y: number; z: number;
  n: V3; u: V3; v: V3; // half vectors for rects
  r: number;
  col: V3; // radiance (rect) or intensity-ish radiance over a sphere of radius r
  flick: number;
  range: number;
  /** it shines in one direction only: all of it inside the first angle, nothing outside the second (their cosines) */
  beam?: [number, number];
  /** it shines on the ceiling, which lamps do not do unless they are asked */
  up?: boolean;
  /** a pane the sun shines through: where it stands, and what it adds to whatever faces it */
  sun?: { d: V3; col: V3; /** panes along u and v, with bars in between */ nu: number; nv: number };
}

type Mat34 = Float64Array; // column major 3x4

const xf = (m: Mat34, x: number, y: number, z: number): V3 => [
  m[0] * x + m[3] * y + m[6] * z + m[9],
  m[1] * x + m[4] * y + m[7] * z + m[10],
  m[2] * x + m[5] * y + m[8] * z + m[11]];

export function yawSC(deg: number): [number, number] {
  const q = ((deg % 360) + 360) % 360;
  if (q === 0) return [0, 1];
  if (q === 90) return [1, 0];
  if (q === 180) return [0, -1];
  if (q === 270) return [-1, 0];
  const r = (q * Math.PI) / 180;
  return [Math.sin(r), Math.cos(r)];
}

export class MB {
  p: number[] = []; n: number[] = [];
  /** normal used for baking light: chamfers borrow the light of the face they belong to */
  ln: number[] = [];
  uv: number[] = []; c: number[] = []; m: number[] = [];
  idx: number[] = [];
  occ: Occ[] = []; col: Col[] = []; lights: LightDef[] = [];
  private stack: Mat34[] = [];
  private M: Mat34 = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  private matId = M.pPaint as number;
  private rgb: V3 = [255, 255, 255];
  private a = 255; private flick = 0; private fl = F_VLIT;
  /** which part of a body this is, for those that move. 0 for everything else */
  part = 0;
  /** what goes round and round: which vertices, and where the upright line is that they go round. See turning() */ spins: { from: number; to: number; x: number; z: number }[] = [];
  /** where there is snow with nothing under it, seen from above, and how far it would have to fall (m). See gen/drape.ts */ falls: [number, number, number][] = [];
  /** light in the air: where there is any, seen from above. A cell it goes through looks different from one that is dark. See haze() */ airs: [number, number][] = [];
  /** only what one bumps into is wanted */ dry = false; /** everything from here on can be painted over */ fresco = false;
  /** steps that go. The way up is along z for those who build it, and somewhere else in the place, see mesher.ts */ belts: { from: number; to: number }[] = [];
  tess = 0.22;
  /** plain: no chamfers, fewer segments. For things that stand around by the hundred */
  lo = 0;
  /** lean the whole thing: up by gx for every metre along x and by gz along z. Walls stay upright, floors and what is parallel to them slope */
  shear(gx: number, gz: number): void {
    const N = (a: number[], i: number): void => { const x = a[i] - gx * a[i + 1], z = a[i + 2] - gz * a[i + 1], l = 1 / Math.hypot(x, a[i + 1], z); a[i] = x * l; a[i + 1] *= l; a[i + 2] = z * l; };
    for (let i = 0; i < this.p.length; i += 3) { this.p[i + 1] += gx * this.p[i] + gz * this.p[i + 2]; N(this.n, i); N(this.ln, i); }
    for (const l of this.lights) { l.y += gx * l.x + gz * l.z; N(l.n, 0); l.u = [l.u[0], l.u[1] + gx * l.u[0] + gz * l.u[2], l.u[2]]; l.v = [l.v[0], l.v[1] + gx * l.v[0] + gz * l.v[2], l.v[2]]; }
    for (const o of this.occ) o.y += gx * o.x + gz * o.z; for (const c of this.col) { const y = gx * c.x + gz * c.z; c.y0 += y; c.y1 += y; }
  }
  private few(n: number, least = 3): number { return this.lo ? Math.max(Math.min(n, least), Math.round(n * 0.5)) : n; }

  get verts(): number { return this.p.length / 3; }

  mat(id: number, color = 0xffffff): this {
    this.matId = id; this.rgb = [(color >> 16) & 255, (color >> 8) & 255, color & 255]; this.a = 255; this.flick = 0; this.fl = this.fresco ? F_VLIT | F_ART : F_VLIT;
    return this;
  }
  tri(on = true): this { this.fl = on ? this.fl | F_TRI : this.fl & ~F_TRI; return this; }
  emit(id: number, color: number, intensity: number, flick = 0): this {
    this.mat(id, color); this.a = Math.max(1, Math.min(255, Math.round((intensity / 16) * 255))); this.flick = flick; return this;
  }

  /** only another colour */
  tint(c: number): this { this.rgb = [(c >> 16) & 255, (c >> 8) & 255, c & 255]; return this; }

  push(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, s = 1): this {
    this.stack.push(this.M);
    const [sy, cy] = yawSC(yaw), [sp, cp] = yawSC(pitch), [sr, cr] = yawSC(roll);
    // R = Yaw * Pitch(x) * Roll(z)
    const Y = [cy, 0, sy, 0, 1, 0, -sy, 0, cy], P = [1, 0, 0, 0, cp, sp, 0, -sp, cp], Z = [cr, sr, 0, -sr, cr, 0, 0, 0, 1];
    const mul = (a: number[], b: number[]) => {
      const o = new Array(9).fill(0);
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) o[c * 3 + r] += a[k * 3 + r] * b[c * 3 + k];
      return o;
    };
    const R = mul(mul(Y, P), Z);
    const m = this.M, out = new Float64Array(12);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++)
      out[c * 3 + r] = (m[r] * R[c * 3] + m[3 + r] * R[c * 3 + 1] + m[6 + r] * R[c * 3 + 2]) * s;
    const t = xf(m, x, y, z);
    out[9] = t[0]; out[10] = t[1]; out[11] = t[2];
    this.M = out;
    return this;
  }
  pop(): this { this.M = this.stack.pop()!; return this; }

  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, ao = 1): number {
    const m = this.M, i = this.p.length / 3;
    this.p.push(m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]);
    let ax = m[0] * nx + m[3] * ny + m[6] * nz, ay = m[1] * nx + m[4] * ny + m[7] * nz, az = m[2] * nx + m[5] * ny + m[8] * nz;
    const l = 1 / (Math.hypot(ax, ay, az) || 1); ax *= l; ay *= l; az *= l;
    this.n.push(ax, ay, az); this.ln.push(ax, ay, az);
    this.uv.push(u, w);
    this.c.push(this.rgb[0], this.rgb[1], this.rgb[2], ao < 1 ? Math.round(this.a * ao) : this.a);
    this.m.push(this.matId, this.flick, this.fl, this.part);
    return i;
  }
  t(a: number, b: number, c: number): void { this.idx.push(a, b, c); }
  /** light the last vertex as if it faced local axis `ax` with sign s */
  private lit(ax: number, s: number): void { const m = this.M, i = this.ln.length - 3, x = m[ax * 3] * s, y = m[ax * 3 + 1] * s, z = m[ax * 3 + 2] * s, l = 1 / (Math.hypot(x, y, z) || 1); this.ln[i] = x * l; this.ln[i + 1] = y * l; this.ln[i + 2] = z * l; }

  /** planar quad a-b-c-d counter-clockwise from the front, tessellated */
  quad(a: V3, b: V3, c: V3, d: V3, uvs?: [number, number, number, number], tess = this.tess): this {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const l1 = Math.hypot(e1[0], e1[1], e1[2]), l2 = Math.hypot(e2[0], e2[1], e2[2]);
    const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const nu = Math.max(1, Math.min(24, Math.ceil(l1 / tess))), nv = Math.max(1, Math.min(24, Math.ceil(l2 / tess)));
    const base = this.verts;
    const [u0, v0, u1, v1] = uvs ?? [0, 0, l1, l2];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv;
      const x = (a[0] * (1 - s) + b[0] * s) * (1 - t) + (d[0] * (1 - s) + c[0] * s) * t;
      const y = (a[1] * (1 - s) + b[1] * s) * (1 - t) + (d[1] * (1 - s) + c[1] * s) * t;
      const z = (a[2] * (1 - s) + b[2] * s) * (1 - t) + (d[2] * (1 - s) + c[2] * s) * t;
      this.v(x, y, z, nx, ny, nz, u0 + (u1 - u0) * s, v0 + (v1 - v0) * t);
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = base + j * w + i;
      this.t(k, k + 1, k + w + 1); this.t(k, k + w + 1, k + w);
    }
    return this;
  }

  /**
   * Box centred at (cx,cy,cz). b = chamfer. grain picks which axis texture v runs along.
   * skip: any of "xXyYzZ" (lower = negative side) to leave faces out.
   */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, o: { b?: number; skip?: string; grain?: 'x' | 'y' | 'z'; tess?: number; uvo?: number } = {}): this {
    const h = [sx / 2, sy / 2, sz / 2], C = [cx, cy, cz];
    const b = this.lo ? 0 : Math.min(o.b ?? Math.min(0.006, sx * 0.2, sy * 0.2, sz * 0.2), h[0], h[1], h[2]);
    const skip = o.skip ?? '', g = o.grain === 'x' ? 0 : o.grain === 'z' ? 2 : 1, tess = (o.tess ?? this.tess) * (this.lo ? 2 : 1);
    const uo = o.uvo ?? 0;
    const names = ['xX', 'yY', 'zZ'];
    // corner grid of inset face vertices is generated face by face; chamfers reuse nothing (cheap enough)
    for (let ax = 0; ax < 3; ax++) for (let sgn = -1; sgn <= 1; sgn += 2) {
      if (skip.includes(names[ax][sgn < 0 ? 0 : 1])) continue;
      let a1 = (ax + 1) % 3, a2 = (ax + 2) % 3; // a1 x a2 = ax
      const e1 = h[a1] - b, e2 = h[a2] - b;
      const P = (s1: number, s2: number): V3 => { const q: V3 = [0, 0, 0]; q[ax] = C[ax] + sgn * h[ax]; q[a1] = C[a1] + s1 * e1; q[a2] = C[a2] + s2 * e2; return q; };
      const uvOf = (q: V3): [number, number] => {
        // v along the grain axis if it lies in the face
        let ua = a1, va = a2;
        if (g === a1) { ua = a2; va = a1; } else if (g === a2) { ua = a1; va = a2; } else if (ax === 1) { ua = 0; va = 2; } else { va = 1; ua = 3 - ax - 1; if (ua === ax) ua = a1; }
        return [q[ua] + uo, q[va] + uo * 0.37];
      };
      const q = sgn > 0 ? [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)] : [P(-1, -1), P(-1, 1), P(1, 1), P(1, -1)];
      const l1 = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]);
      const l2 = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]);
      const nu = Math.max(1, Math.min(20, Math.ceil(l1 / tess))), nv = Math.max(1, Math.min(20, Math.ceil(l2 / tess)));
      const base = this.verts, nn: V3 = [0, 0, 0]; nn[ax] = sgn;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const s = i / nu, t = j / nv;
        const pt: V3 = [0, 0, 0];
        for (let k = 0; k < 3; k++) pt[k] = q[0][k] + (q[1][k] - q[0][k]) * s + (q[3][k] - q[0][k]) * t;
        const w = uvOf(pt);
        this.v(pt[0], pt[1], pt[2], nn[0], nn[1], nn[2], w[0], w[1]);
      }
      const w = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * w + i; this.t(k, k + 1, k + w + 1); this.t(k, k + w + 1, k + w); }
    }
    if (b > 0.0005) {
      // 12 edges
      for (let ax = 0; ax < 3; ax++) {
        const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
        for (let s1 = -1; s1 <= 1; s1 += 2) for (let s2 = -1; s2 <= 1; s2 += 2) {
          const n1 = names[a1][s1 < 0 ? 0 : 1], n2 = names[a2][s2 < 0 ? 0 : 1];
          if (skip.includes(n1) && skip.includes(n2)) continue;
          const mk = (t: number, which: number): V3 => {
            const q: V3 = [0, 0, 0]; q[ax] = C[ax] + t * (h[ax] - b);
            q[a1] = C[a1] + s1 * (which === 0 ? h[a1] : h[a1] - b); q[a2] = C[a2] + s2 * (which === 0 ? h[a2] - b : h[a2]);
            return q;
          };
          const seg = Math.max(1, Math.min(12, Math.ceil((2 * h[ax]) / (tess * 1.5)))), base = this.verts;
          for (let i = 0; i <= seg; i++) for (let w = 0; w < 2; w++) {
            const q = mk(-1 + (2 * i) / seg, w); const nn: V3 = [0, 0, 0];
            nn[a1] = s1 * (w === 0 ? 0.85 : 0.5); nn[a2] = s2 * (w === 0 ? 0.5 : 0.85);
            this.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], w * b + uo, q[ax] + uo * 0.37); if (w === 0) this.lit(a1, s1); else this.lit(a2, s2);
          }
          for (let i = 0; i < seg; i++) {
            const k = base + i * 2;
            if (s1 * s2 > 0) { this.t(k, k + 1, k + 3); this.t(k, k + 3, k + 2); } else { this.t(k, k + 3, k + 1); this.t(k, k + 2, k + 3); }
          }
        }
      }
      for (let i = 0; i < 8; i++) {
        const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
        const base = this.verts;
        for (let ax = 0; ax < 3; ax++) {
          const q: V3 = [0, 0, 0]; for (let k = 0; k < 3; k++) q[k] = C[k] + s[k] * (k === ax ? h[k] : h[k] - b);
          this.v(q[0], q[1], q[2], s[0], s[1], s[2], uo, uo); this.lit(ax, s[ax]);
        }
        if (s[0] * s[1] * s[2] > 0) this.t(base, base + 1, base + 2); else this.t(base, base + 2, base + 1);
      }
    }
    return this;
  }

  /** cone frustum between two points */
  cyl(a: V3, b: V3, r0: number, r1 = r0, seg = 14, o: { cap0?: boolean; cap1?: boolean; rings?: number } = {}): this {
    seg = this.few(seg, 6);
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]) || 1e-6;
    const w: V3 = [d[0] / len, d[1] / len, d[2] / len];
    const h: V3 = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u: V3 = [h[1] * w[2] - h[2] * w[1], h[2] * w[0] - h[0] * w[2], h[0] * w[1] - h[1] * w[0]];
    const ul = Math.hypot(u[0], u[1], u[2]); u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const v: V3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const rings = o.rings ?? Math.max(1, Math.min(16, Math.ceil(len / (this.tess * 1.4))));
    const slope = (r0 - r1) / len, base = this.verts;
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
      const t = j / rings, r = r0 + (r1 - r0) * t, an = (i / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an);
      const nx = u[0] * c + v[0] * s, ny = u[1] * c + v[1] * s, nz = u[2] * c + v[2] * s;
      this.v(a[0] + d[0] * t + nx * r, a[1] + d[1] * t + ny * r, a[2] + d[2] * t + nz * r, nx + w[0] * slope, ny + w[1] * slope, nz + w[2] * slope,
        (i / seg) * Math.PI * 2 * Math.max(r0, r1), len * t);
    }
    const W = seg + 1;
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const k = base + j * W + i; this.t(k, k + 1, k + W + 1); this.t(k, k + W + 1, k + W); }
    const cap = (c: V3, r: number, s: number) => {
      const o0 = this.v(c[0], c[1], c[2], w[0] * s, w[1] * s, w[2] * s, 0, 0);
      for (let i = 0; i <= seg; i++) {
        const an = (i / seg) * Math.PI * 2, cc = Math.cos(an) * r, ss = Math.sin(an) * r;
        this.v(c[0] + u[0] * cc + v[0] * ss, c[1] + u[1] * cc + v[1] * ss, c[2] + u[2] * cc + v[2] * ss, w[0] * s, w[1] * s, w[2] * s, cc, ss);
      }
      for (let i = 0; i < seg; i++) if (s > 0) this.t(o0, o0 + 1 + i, o0 + 2 + i); else this.t(o0, o0 + 2 + i, o0 + 1 + i);
    };
    if (o.cap0 !== false && r0 > 0.0005) cap(a, r0, -1);
    if (o.cap1 !== false && r1 > 0.0005) cap(b, r1, 1);
    return this;
  }

  /** swept tube along a polyline */
  tube(pts: V3[], r: number | ((t: number) => number), seg = 8, caps = true): this {
    seg = this.few(seg, 4);
    const n = pts.length; if (n < 2) return this;
    const R = typeof r === 'number' ? () => r : r;
    const T: V3[] = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l];
    });
    let u: V3 = Math.abs(T[0][1]) < 0.9 ? [T[0][2], 0, -T[0][0]] : [0, T[0][2], -T[0][1]];
    let ul = Math.hypot(...u) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const base = this.verts; let acc = 0;
    for (let i = 0; i < n; i++) {
      const w = T[i], dt = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
      u = [u[0] - w[0] * dt, u[1] - w[1] * dt, u[2] - w[2] * dt]; ul = Math.hypot(...u) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
      const v: V3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
      if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      const rr = R(i / (n - 1));
      for (let j = 0; j <= seg; j++) {
        const an = (j / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an);
        const nx = u[0] * c + v[0] * s, ny = u[1] * c + v[1] * s, nz = u[2] * c + v[2] * s;
        this.v(pts[i][0] + nx * rr, pts[i][1] + ny * rr, pts[i][2] + nz * rr, nx, ny, nz, (j / seg) * Math.PI * 2 * rr, acc);
      }
    }
    const W = seg + 1;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const k = base + i * W + j; this.t(k, k + 1, k + W + 1); this.t(k, k + W + 1, k + W); }
    if (caps) for (const e of [0, n - 1]) {
      const s = e ? 1 : -1, w = T[e], o0 = this.v(pts[e][0], pts[e][1], pts[e][2], w[0] * s, w[1] * s, w[2] * s, 0, 0);
      const start = this.verts;
      for (let j = 0; j <= seg; j++) { const k = (base + e * W + j) * 3; const m = this.p; // positions are already transformed; add raw
        this.p.push(m[k], m[k + 1], m[k + 2]); this.n.push(this.n[o0 * 3], this.n[o0 * 3 + 1], this.n[o0 * 3 + 2]); this.ln.push(this.n[o0 * 3], this.n[o0 * 3 + 1], this.n[o0 * 3 + 2]); this.uv.push(0, 0);
        this.c.push(this.rgb[0], this.rgb[1], this.rgb[2], this.a); this.m.push(this.matId, this.flick, this.fl, this.part); }
      for (let j = 0; j < seg; j++) if (s > 0) this.t(o0, start + j, start + j + 1); else this.t(o0, start + j + 1, start + j);
    }
    return this;
  }

  sphere(cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx, seg = 16, o: { y0?: number; y1?: number } = {}): this {
    seg = this.few(seg, 6);
    const rows = Math.max(4, seg >> 1), base = this.verts, t0 = o.y0 ?? 0, t1 = o.y1 ?? 1; // 0 top .. 1 bottom
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
      const th = (t0 + (t1 - t0) * (j / rows)) * Math.PI, ph = (i / seg) * Math.PI * 2;
      const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
      this.v(cx + nx * rx, cy + ny * ry, cz + nz * rz, nx / rx, ny / ry, nz / rz, (i / seg) * 2 * Math.PI * rx, (1 - j / rows) * Math.PI * ry);
    }
    const W = seg + 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const k = base + j * W + i; this.t(k, k + 1, k + W + 1); this.t(k, k + W + 1, k + W); }
    return this;
  }

  /** profile of [radius, y] from bottom to top, revolved about the local y axis at (cx,cz) */
  lathe(cx: number, cz: number, prof: [number, number][], seg = 20, a0 = 0, a1 = Math.PI * 2): this {
    seg = this.few(seg, 8);
    const n = prof.length, base = this.verts; let acc = 0;
    for (let j = 0; j < n; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(n - 1, j + 1)];
      const tr = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tr, ty) || 1;
      if (j) acc += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
      for (let i = 0; i <= seg; i++) {
        const an = a0 + (a1 - a0) * (i / seg), c = Math.cos(an), s = Math.sin(an);
        this.v(cx + c * prof[j][0], prof[j][1], cz + s * prof[j][0], c * ty / l, -tr / l, s * ty / l, (a1 - a0) * (i / seg) * Math.max(0.05, prof[j][0]), acc);
      }
    }
    const W = seg + 1;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const k = base + j * W + i; this.t(k, k + W + 1, k + 1); this.t(k, k + W, k + W + 1); }
    return this;
  }

  /** parametric surface, (u,v) in [0,1]^2; normal = du x dv */
  surf(nu: number, nv: number, f: (u: number, v: number) => V3, o: { /** metres across and up, or a function */ uv?: [number, number] | ((u: number, v: number) => [number, number]); two?: boolean; flip?: boolean; /** what colour it has where */ color?: (u: number, v: number) => number } = {}): this {
    nu = this.few(nu, 4); nv = this.few(nv, 2);
    const at = typeof o.uv === 'function' ? o.uv : null, [su, sv] = !at && o.uv ? (o.uv as [number, number]) : [1, 1], e = 1e-3;
    const pass = (flip: boolean) => {
      const base = this.verts;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = f(u, v);
        const a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e));
        const x1 = a[0] - b[0], y1 = a[1] - b[1], z1 = a[2] - b[2], x2 = c[0] - d[0], y2 = c[1] - d[1], z2 = c[2] - d[2];
        let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
        if (flip) { nx = -nx; ny = -ny; nz = -nz; }
        const q = at ? at(u, v) : null; if (o.color) { const c = o.color(u, v); this.rgb = [(c >> 16) & 255, (c >> 8) & 255, c & 255]; } this.v(p[0], p[1], p[2], nx, ny, nz, q ? q[0] : u * su, q ? q[1] : v * sv);
      }
      const W = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const k = base + j * W + i;
        if (!flip) { this.t(k, k + 1, k + W + 1); this.t(k, k + W + 1, k + W); } else { this.t(k, k + W + 1, k + 1); this.t(k, k + W, k + W + 1); }
      }
    };
    pass(!!o.flip);
    if (o.two) pass(!o.flip);
    return this;
  }

  /** mesh an SDF (negative inside) with surface nets */
  sdf(f: (x: number, y: number, z: number) => number, lo: V3, hi: V3, res: number, o: { color?: (x: number, y: number, z: number) => number; ao?: number } = {}): this {
    const nx = Math.ceil((hi[0] - lo[0]) / res) + 1, ny = Math.ceil((hi[1] - lo[1]) / res) + 1, nz = Math.ceil((hi[2] - lo[2]) / res) + 1;
    if (this.dry) return this;
    // most of the box is far from any surface: one look at the middle of a block of nodes is enough there
    const G = new Float32Array(nx * ny * nz), K = 5, far = res * Math.sqrt(3) * ((K - 1) / 2 + 1) * 1.8;
    for (let k0 = 0; k0 < nz; k0 += K) for (let j0 = 0; j0 < ny; j0 += K) for (let i0 = 0; i0 < nx; i0 += K) {
      const d = f(lo[0] + (i0 + (K - 1) / 2) * res, lo[1] + (j0 + (K - 1) / 2) * res, lo[2] + (k0 + (K - 1) / 2) * res), skip = Math.abs(d) > far, k1 = Math.min(nz, k0 + K), j1 = Math.min(ny, j0 + K), i1 = Math.min(nx, i0 + K);
      for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) G[i + nx * (j + ny * k)] = skip ? d : f(lo[0] + i * res, lo[1] + j * res, lo[2] + k * res);
    }
    const V = new Int32Array(nx * ny * nz).fill(-1), sx = 1, sy = nx, sz = nx * ny, h = res * 0.5;
    const savedRgb = this.rgb;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = i + j * sy + k * sz; let mask = 0;
      const g = [G[q], G[q + sx], G[q + sy], G[q + sx + sy], G[q + sz], G[q + sx + sz], G[q + sy + sz], G[q + sx + sy + sz]];
      for (let c = 0; c < 8; c++) if (g[c] < 0) mask |= 1 << c;
      if (mask === 0 || mask === 255) continue;
      let px = 0, py = 0, pz = 0, cnt = 0;
      const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
      for (const [a, b] of E) {
        if ((g[a] < 0) === (g[b] < 0)) continue;
        const t = g[a] / (g[a] - g[b]);
        px += (a & 1) + ((b & 1) - (a & 1)) * t; py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; cnt++;
      }
      let X = lo[0] + (i + px / cnt) * res, Y = lo[1] + (j + py / cnt) * res, Z = lo[2] + (k + pz / cnt) * res;
      let gx = f(X + h, Y, Z) - f(X - h, Y, Z), gy = f(X, Y + h, Z) - f(X, Y - h, Z), gz = f(X, Y, Z + h) - f(X, Y, Z - h);
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      const dd = f(X, Y, Z); X -= gx * dd * 0.9; Y -= gy * dd * 0.9; Z -= gz * dd * 0.9;
      let ao = 1;
      const R = o.ao ?? 0.12;
      if (R > 0) { let occ = 0; for (let s = 1; s <= 4; s++) { const r = (R * s) / 4; occ += Math.max(0, r - f(X + gx * r, Y + gy * r, Z + gz * r)) / r; } ao = Math.max(0.15, 1 - occ * 0.32); }
      if (o.color) { const c = o.color(X, Y, Z); this.rgb = [(c >> 16) & 255, (c >> 8) & 255, c & 255]; }
      V[q] = this.v(X, Y, Z, gx, gy, gz, X + Z, Y, ao);
    }
    this.rgb = savedRgb;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const q = i + j * sy + k * sz, a = G[q] < 0;
      const face = (o1: number, o2: number, step: number) => {
        const b = G[q + step] < 0; if (a === b) return;
        const v0 = V[q], v1 = V[q - o1], v2 = V[q - o1 - o2], v3 = V[q - o2];
        if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
        if (a) { this.t(v0, v1, v2); this.t(v0, v2, v3); } else { this.t(v0, v2, v1); this.t(v0, v3, v2); }
      };
      face(sy, sz, sx); face(sz, sx, sy); face(sx, sy, sz);
    }
    return this;
  }

  /** everything that has been built since `from` goes round the upright line through x, z, w radians per second. No further out than 58 cm, or it gets into the next cell */
  /** it is only there so that the place knows about it: something else draws it */ unseen = false;
  /** where nothing has been able to lie down on it, because somebody was there (gen/drape.ts): x, z, how far around */ bare: [number, number, number][] = [];
  kept(x: number, z: number, r: number): this { const p = this.lp(x, 0, z); this.bare.push([p[0], p[2], r]); return this; }
  haze(x: number, z: number): this { const p = this.lp(x, 0, z); this.airs.push([p[0], p[2]]); return this; }
  /** everything built since `from` is a part that can move by itself: a seat, a leaf of a door. It stands still until somebody sets it moving, see Turn in render/renderer.ts. i: which one of them it is, if there are several */
  loose(from: number, i = 0): this { for (let k = from; k < this.verts; k++) { this.m[k * 4 + 1] = i; this.m[k * 4 + 3] = LOOSE; } return this; }
  /** everything built since `from` is one step of stairs that go by themselves (world/ride.ts). s: how far along the way its edge is, L: how long the straight part of it is, dir: 0 it goes up, 1 down, 2 it stands still. slats: it is made of wood */
  goes(from: number, s: number, L: number, dir: number, slats = 0): this { for (let k = from; k < this.verts; k++) { this.uv[k * 2] = s + 8; this.uv[k * 2 + 1] = L + 64 * dir; this.m[k * 4 + 1] = slats; this.m[k * 4 + 3] = RUNS; } this.belts.push({ from, to: this.verts }); return this; }
  /** where one stands on them, and is taken along: w wide, from z0 to z1. y: how high they are where the way begins, which is at z = z */
  occLane(cx: number, y: number, z: number, z0: number, z1: number, w: number, o: { L: number; off: number; way: number }): this {
    const m = (z0 + z1) / 2, p = this.lp(cx, y, m); this.col.push({ t: 0, x: p[0], z: p[2], hx: w / 2, hz: (z1 - z0) / 2, yaw: this.lyaw(0), y0: p[1], y1: p[1], lane: { ...o, z: z - m } }); return this;
  }
  /** everything built since `from` swells whenever the room breathes in, or its heart beats: each point goes outwards by f metres. See build/lung.ts. x, y, z: in the thing itself, i: which vertex */
  breathes(from: number, f: (x: number, y: number, z: number, i: number) => number, beat = false): this { for (let k = from; k < this.verts; k++) { this.m[k * 4 + 1] = Math.max(0, Math.min(255, Math.round(f(this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2], k) / 0.0005))); this.m[k * 4 + 3] = beat ? BEATS : BREATHES; } return this; }
  /** the same, but it is moved as it is, towards the front of the thing (-z): a curtain in the draught, a picture on a wall that comes closer */
  billows(from: number, f: (x: number, y: number, z: number) => number): this { this.breathes(from, f); for (let k = from; k < this.verts; k++) this.m[k * 4 + 3] = BLOWS; this.blown.push({ from, to: this.verts }); return this; }
  /** which way that is has to be known, see mesher.ts */ blown: { from: number; to: number }[] = [];
  /** everything built since `from` is on the wall of a shaft between two floors (world/belt.ts): it is lit by the lamp of the cabin that is in front of it. w: which shaft, 1 up, 2 down */
  passes(from: number, w: number): this { for (let k = from; k < this.verts; k++) { this.m[k * 4 + 1] = w; this.m[k * 4 + 3] = PASSES; } return this; }
  /** and this stays below it, on the floor: its shadow */
  lies(from: number): this { for (let k = from; k < this.verts; k++) { this.m[k * 4 + 1] = 15; this.m[k * 4 + 3] = LIES; } return this; }
  /** the same for what lies on the water: it bobs and swings about that line, a little. n: which one of 32, so that they do not all do the same; big: 0 paper, 1 something with a bit of weight, 2 as large as furniture */
  /** everything since `from` stays up h metres above the floor until somebody touches it: one piece, with its middle at x, z */
  falling(from: number, x: number, z: number, h: number): this { const p = this.lp(x, 0, z), k = Math.max(0, Math.min(255, Math.round(h * 100))); this.spins.push({ from, to: this.verts, x: p[0], z: p[2] }); for (let i = from; i < this.verts; i++) { this.m[i * 4 + 1] = k; this.m[i * 4 + 3] = DROPS; } return this; }
  afloat(from: number, x: number, z: number, n: number, big = 1): this { const p = this.lp(x, 0, z); this.spins.push({ from, to: this.verts, x: p[0], z: p[2] }); for (let i = from; i < this.verts; i++) { this.m[i * 4 + 1] = (n & 31) + big * 32; this.m[i * 4 + 3] = AFLOAT; } return this; }
  turning(from: number, x: number, z: number, w: number): this { const p = this.lp(x, 0, z), k = Math.max(1, Math.min(255, Math.round(128 + w * 20))); this.spins.push({ from, to: this.verts, x: p[0], z: p[2] }); for (let i = from; i < this.verts; i++) { this.m[i * 4 + 1] = k; this.m[i * 4 + 3] = SPIN; } return this; }
  private lp(x: number, y: number, z: number): V3 { return xf(this.M, x, y, z); }
  private lyaw(yaw: number): number { return yaw + (Math.atan2(this.M[2], this.M[0]) * 180) / Math.PI; }
  private lscale(): number { return Math.hypot(this.M[0], this.M[1], this.M[2]); }

  /** light blocker (and collider unless solid=false) */
  occBox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, o: { yaw?: number; solid?: boolean; light?: boolean; run?: number } = {}): this {
    const p = this.lp(cx, cy, cz), s = this.lscale(), yaw = this.lyaw(o.yaw ?? 0);
    if (o.light !== false) this.occ.push({ t: 0, x: p[0], y: p[1], z: p[2], hx: (sx / 2) * s, hy: (sy / 2) * s, hz: (sz / 2) * s, yaw });
    if (o.solid !== false) this.col.push({ t: 0, x: p[0], z: p[2], hx: (sx / 2) * s, hz: (sz / 2) * s, yaw, y0: p[1] - (sy / 2) * s, y1: p[1] + (sy / 2) * s, ...(o.run ? { run: o.run } : {}) });
    return this;
  }
  /** what one walks up on: as high as y0 at +z and y1 at -z. rail: or what stands along it, so high */
  ramp(cx: number, cz: number, sx: number, sz: number, y0: number, y1: number, rail = 0): this { const p = this.lp(cx, 0, cz); this.col.push({ t: 0, x: p[0], z: p[2], hx: sx / 2, hz: sz / 2, yaw: this.lyaw(0), y0: p[1] + y0, y1: p[1] + y1, ramp: rail }); return this; }
  occCyl(cx: number, cz: number, y0: number, y1: number, r: number, o: { solid?: boolean; light?: boolean } = {}): this {
    const p = this.lp(cx, (y0 + y1) / 2, cz), s = this.lscale();
    if (o.light !== false) this.occ.push({ t: 1, x: p[0], y: p[1], z: p[2], hx: r * s, hy: ((y1 - y0) / 2) * s, hz: r * s, yaw: 0 });
    if (o.solid !== false) this.col.push({ t: 1, x: p[0], z: p[2], hx: r * s, hz: r * s, yaw: 0, y0: p[1] - ((y1 - y0) / 2) * s, y1: p[1] + ((y1 - y0) / 2) * s });
    return this;
  }
  /** a wall across x with a round hole in it: keeps light out everywhere but there. Whoever walks into it needs a collider of its own */
  occRing(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, ox: number, oy: number, r: number): this {
    const p = this.lp(cx, cy, cz), s = this.lscale(); this.occ.push({ t: 3, x: p[0], y: p[1], z: p[2], hx: (sx / 2) * s, hy: (sy / 2) * s, hz: (sz / 2) * s, yaw: this.lyaw(0), ox: ox * s, oy: oy * s, r: r * s }); return this;
  }
  occEll(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, o: { solid?: boolean } = {}): this {
    const p = this.lp(cx, cy, cz), s = this.lscale();
    this.occ.push({ t: 2, x: p[0], y: p[1], z: p[2], hx: rx * s, hy: ry * s, hz: rz * s, yaw: this.lyaw(0) });
    if (o.solid) this.col.push({ t: 1, x: p[0], z: p[2], hx: Math.max(rx, rz) * s, hz: Math.max(rx, rz) * s, yaw: 0, y0: p[1] - ry * s, y1: p[1] + ry * s });
    return this;
  }
  /** rectangular area light; u,v half extents along local axes, n emission direction */
  lightRect(c: V3, u: V3, v: V3, col: V3, flick = 0, range = 10): this {
    const p = this.lp(...c), o = this.lp(0, 0, 0), U = this.lp(...u), W = this.lp(...v);
    const uu: V3 = [U[0] - o[0], U[1] - o[1], U[2] - o[2]], vv: V3 = [W[0] - o[0], W[1] - o[1], W[2] - o[2]];
    let n: V3 = [uu[1] * vv[2] - uu[2] * vv[1], uu[2] * vv[0] - uu[0] * vv[2], uu[0] * vv[1] - uu[1] * vv[0]];
    const l = Math.hypot(...n); n = [n[0] / l, n[1] / l, n[2] / l];
    this.lights.push({ kind: 0, x: p[0], y: p[1], z: p[2], n, u: uu, v: vv, r: 0, col, flick, range });
    return this;
  }
  /** the light that was added last is a beam: so many degrees, and where it ends */
  beam(a: number, b: number): this { this.lights[this.lights.length - 1].beam = [Math.cos((a * Math.PI) / 180), Math.cos((b * Math.PI) / 180)]; return this; }
  /** the light that was added last is meant for the ceiling */
  up(): this { this.lights[this.lights.length - 1].up = true; return this; }
  /** the sun behind the pane that was added last. az: seen from the pane, in degrees; el: how high it stands */
  sun(az: number, el: number, col: V3, nu = 1, nv = 1): this {
    const [s, c] = yawSC(az), [se, ce] = yawSC(el); this.lights[this.lights.length - 1].sun = { d: [s * ce, se, -c * ce], col, nu, nv }; return this;
  }
  lightSphere(c: V3, r: number, col: V3, flick = 0, range = 7): this {
    const p = this.lp(...c);
    this.lights.push({ kind: 1, x: p[0], y: p[1], z: p[2], n: [0, -1, 0], u: [r, 0, 0], v: [0, 0, r], r, col, flick, range });
    return this;
  }
}
