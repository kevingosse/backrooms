/**
 * Sheet -> triangles + lightmap layout.
 *
 * Walls are thin slabs on lattice edges, but the mesh is their exact union: every face is emitted once,
 * from inside the cell that sees it, and every face owns a small lightmap page whose samples sit on the
 * face boundary (so neighbouring pages agree without sharing texels and light never leaks through a wall).
 * What a face looks like, how long it is and how its page is laid over it may depend on nothing but the cell
 * it is in and the posts at its corners: that is all that gets compared before somebody is moved.
 * Pages are keyed (cell, kind*4+side), which is what lets a swap find "the same wall" in another sheet.
 */
import { DX, DZ } from '../core/iso.ts';
import { V3 } from '../core/math.ts';
import { CELL, E_OPEN, E_WALL, HALF, PropInst, Sheet, WATER, ceilC, edgeSpan, floorC, homes, isFull, offshore, postAt, postHang, postTop, sideKind, slopeDir, slopeRise, slopeSteps, slopeTop } from '../world/sheet.ts';
import { HOLE, RING, SEAM, inShaft } from '../world/spiral.ts';
import { middle } from '../world/upside.ts';
import { lungOf, skin, type Skin } from './lung.ts';
import { BLOWS, BREATHES, Col, F_ART, F_DYE, F_LIVE, F_STATIC, F_TURNED, F_VLIT, LightDef, MB, Occ, reach, yawSC } from './mb.ts';
import { buildProp } from '../gen/props.ts';
import { M, MATS, X_WATER, X_WORD, isInk, isRare, isSight, noseOf } from '../world/mats.ts';

export const ATLAS_W = 1024;
export const VSTRIDE = 36;
export const CHUNK = 8;

// face kinds
/** does something come down from the ceiling there, water or snow? See drops.ts */
export const pours = (s: Sheet, c: number): boolean => s.cMat[c] === M.rainCeil || s.fMat[c] === M.snow;
export const K_FLOOR = 0, K_CEIL = 1, K_WALL = 2, K_LOW = 3, K_LOWTOP = 4, K_UP = 5, K_SOFFIT = 6, K_RISER = 7, K_HEADER = 8, K_POST = 9, K_CAP = 30, K_HANG = 31;
/** added to a kind for the 8 cm at the left and at the right end of a side */
export const K_LEFT = 10, K_RIGHT = 20;
/** stairs, one of each per step: what one treads on, the strip along its edge, the front, the strip along the top of that; and the side of a stair as seen from beside it */
export const K_TREAD = 40, K_EDGE = 50, K_FRONT = 60, K_LIP = 70, K_ZIG = 80;

export interface Face {
  cell: number; key: number;
  /** a point on it is o + a*u + b*v + a*b*w. w: only where the ends of a wall are not equally high */
  o: V3; u: V3; v: V3; w?: V3; n: V3;
  nu: number; nv: number;
  /** insets in metres that keep light samples out of the walls */
  iu0: number; iu1: number; iv0: number; iv1: number;
  mat: number;
  hf0: number; hf1: number; hc0: number; hc1: number;
  /** the same for the ends of u, where they differ from the beginning */
  hu?: [number, number, number, number];
  /** not all of it is there: points (a, b), and triangles */
  cut?: { p: number[]; t: number[] };
  /** it breathes, and is cut into many small pieces for that */
  live?: Skin;
  /** from here on (along v, 0 to 1) it belongs to the upper half of something that is the same upside down, see world/upside.ts */
  half?: number;
  px: number; py: number;
}

export interface PropMesh { /** it shines by itself, and is larger than the light on a smoke detector. Only known in places where the lamps go out, see game/sensor.ts */ shines?: boolean; prop: number; cell: number; vStart: number; vCount: number; iStart: number; iCount: number; /** the same for what only the larger shader knows */ rStart: number; rCount: number; /** the same for what one can look out of */ wStart: number; wCount: number; /** the same for what is printed on it, which is drawn after everything else: of the one kind, and of the other */ pStart: number; pCount: number; qStart: number; qCount: number; /** so thin that it has no depth of its own */ faint?: boolean; lmStart: number; cells: number[] }

export interface MeshResult {
  vb: ArrayBuffer; ib: Uint32Array;
  /** per chunk [iStart, iCount] for static geometry */
  chunks: Int32Array; chunksW: number; chunksH: number;
  propMeshes: PropMesh[];
  /** first index and number of indices of all water, which is drawn last */
  water: [number, number];
  faces: Face[];
  /** [cell, key, px, py, nu, nv] * faces, sorted by cell */
  faceIdx: Int32Array; faceStart: Int32Array;
  atlasH: number; vertRow: number;
  occ: Occ[]; occCell: number[][];
  col: Col[]; colCell: number[][]; /** which thing each of them belongs to */ colOf: number[];
  lights: LightDef[];
  /** floors it rains on, see build/drops.ts: first vertex, how many, which cell */ floors: number[]; /** snow with nothing under it: which thing, where, how high up (m) */ falls: number[];
  /** prop vertices for the baker, sheet space */
  pv: Float32Array; pn: Float32Array;
}

const T_STEP = 0.17, NIL: V3 = [0, 0, 0];

/** what a round hole leaves of the cell whose north-west corner is i, j cells from the middle of it. flip: b runs north. Null where nothing is left */
function around(i: number, j: number, flip: boolean): Face['cut'] | null {
  const P = (x: number, z: number): [number, number] => [x, z], cs = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)].map(([a, b]) => P((i + a) * CELL, (j + b) * CELL)), V = Array.from({ length: RING + 1 }, (_, m) => { const a = ((SEAM + (m * 360) / RING) * Math.PI) / 180; return P(Math.cos(a) * HOLE, Math.sin(a) * HOLE); }), far = (q: [number, number]): number => Math.hypot(q[0], q[1]);
  const at = cs.reduce((b, q, n) => (far(q) > far(cs[b]) ? n : b), 0), o = [0, 1, 2, 3].map((n) => cs[(at + n) & 3]); if (far(o[0]) < HOLE) return null;
  /** where the edge of the hole crosses the line from p to q */
  const meet = (p: [number, number], q: [number, number]): [number, number] => { for (let m = 0; m < RING; m++) { const a = V[m], b = V[m + 1], ux = q[0] - p[0], uz = q[1] - p[1], vx = b[0] - a[0], vz = b[1] - a[1], d = ux * vz - uz * vx; if (Math.abs(d) < 1e-12) continue; const s = ((a[0] - p[0]) * vz - (a[1] - p[1]) * vx) / d, t = ((a[0] - p[0]) * uz - (a[1] - p[1]) * ux) / d; if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return P(p[0] + ux * s, p[1] + uz * s); } throw new Error('the hole does not touch this side'); };
  const pts: [number, number][] = []; for (let n = 0; n < 4; n++) {
    const p = o[n], q = o[(n + 1) & 3], a = far(p) > HOLE, b = far(q) > HOLE; if (a) pts.push(p); if (a === b) continue; const m = meet(p, q); if (b) { pts.push(m); continue; } pts.push(m); // into the hole: along its edge until it leaves the cell again
    let e = m; for (let k = n + 1; k < 4; k++) if (far(o[k]) <= HOLE && far(o[(k + 1) & 3]) > HOLE) e = meet(o[k], o[(k + 1) & 3]); const a0 = Math.atan2(m[1], m[0]), turn = (g: number): number => { let w = g - a0; while (w > Math.PI) w -= 2 * Math.PI; while (w < -Math.PI) w += 2 * Math.PI; return w; }, a1 = turn(Math.atan2(e[1], e[0]));
    pts.push(...V.slice(0, RING).map((v) => ({ v, w: turn(Math.atan2(v[1], v[0])) })).filter(({ w }) => (a1 > 0 ? w > 1e-4 && w < a1 - 1e-4 : w < -1e-4 && w > a1 + 1e-4)).sort((x, y) => Math.abs(x.w) - Math.abs(y.w)).map(({ v }) => v));
  }
  const p = pts.flatMap(([x, z]) => { const b = z / CELL - j; return [x / CELL - i, flip ? 1 - b : b]; }), t: number[] = []; for (let n = 1; n + 1 < pts.length; n++) { const a = (p[n * 2] - p[0]) * (p[n * 2 + 3] - p[1]) - (p[n * 2 + 1] - p[1]) * (p[n * 2 + 2] - p[0]); if (Math.abs(a) > 1e-9) t.push(0, a > 0 ? n : n + 1, a > 0 ? n + 1 : n); }
  return { p, t };
}

export function buildFaces(s: Sheet): Face[] {
  const F: Face[] = [], C = CELL, h = HALF, H = homes(s);
  const add = (f: Omit<Face, 'px' | 'py'>) => { (f as Face).px = 0; (f as Face).py = 0; F.push(f as Face); };
  const rows = (dy: number) => Math.max(2, Math.ceil(dy / T_STEP - 1e-4) + 1); // 2.55 m are fifteen of them on every storey, whatever is left over after subtracting one height from another
  const cornerX = [0, 1, 1, 0], cornerZ = [0, 0, 1, 1], twisted = new Set(s.upside?.ways.map((t) => t.room));

  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) {
    const c = z * s.w + x;
    if (!s.open[c] || (H && H[c] !== c)) continue;
    const X = x * C, Z = z * C, tl = s.tilt[c], n = tl ? slopeSteps(tl) : 0, fl = [0, 1, 2, 3].map((i) => floorC(s, c, i) / 100), ce = [0, 1, 2, 3].map((i) => ceilC(s, c, i) / 100);
    const kind = [0, 1, 2, 3].map((d) => sideKind(s, x, z, d)), rs = s.spiral && inShaft(s, c) ? s.spiral : null, slab = rs && around(x - rs.x, z - rs.z, !rs.up); // the round staircase goes through its ceiling or its floor
    /** is it higher on that side (or does the ceiling come down there)? Then no light point may be in the plane of that step: which side of it it is on would be left to chance, and to how all of this is turned. The same goes for where a deep pool begins: in there it is not the light of the hall that counts (bake.ts) */
    const step = (d: number, lid = false): boolean => { if (kind[d] !== E_OPEN) return false; const o = (z + DZ[d]) * s.w + x + DX[d], pool = s.plunge?.room; if (pool && (s.room[c] === pool) !== (s.room[o] === pool)) return true; const t = (d + 1) & 3, l = (d + 3) & 3, r = (d + 2) & 3; return lid ? ceilC(s, o, l) / 100 < ce[d] - 0.001 || ceilC(s, o, r) / 100 < ce[t] - 0.001 : floorC(s, o, l) / 100 > fl[d] + 0.001 || floorC(s, o, r) / 100 > fl[t] + 0.001; };
    const away = (lid: boolean): number[] => kind.map((k, d) => (k !== E_OPEN ? h + 0.015 : step(d, lid) ? 0.015 : 0)), ins = away(false), lid = away(true), rise = tl && n ? slopeRise(tl) / 100 / n : 0;
    const unit = (a: number, b: number, q: number): V3 => { const l = q / Math.hypot(a, 1, b); return [-a * l, l, -b * l]; };
    if (rs && !rs.up) { if (slab) add({ cell: c, key: K_FLOOR * 4, o: [X, rs.rim / 100, Z + C], u: [C, 0, 0], v: [0, 0, -C], n: [0, 1, 0], nu: 9, nv: 9, iu0: 0, iu1: 0, iv0: 0, iv1: 0, mat: s.fMat[c], hf0: 0, hf1: 0, hc0: 9, hc1: 9, cut: slab }); }
    else if (!n) add({ cell: c, key: K_FLOOR * 4, o: [X, fl[3], Z + C], u: [C, fl[2] - fl[3], 0], v: [0, fl[0] - fl[3], -C], n: tl ? unit((fl[1] - fl[0]) / C, (fl[3] - fl[0]) / C, 1) : [0, 1, 0], nu: MATS[s.fMat[c]].hidden ? 2 : 9, nv: MATS[s.fMat[c]].hidden ? 2 : 9, iu0: ins[3], iu1: ins[1], iv0: ins[2], iv1: ins[0], mat: s.fMat[c], hf0: 0, hf1: 0, hc0: 9, hc1: 9 });
    else { // steps. Each has a strip of something else along its edge, or nobody would see from above that they are there
      const D = slopeDir(tl), B = (D + 3) & 3, r = (D + 1) & 3, m = s.fMat[c], e = noseOf(m), fx = DX[D], fz = DZ[D], ox = X + cornerX[B] * C, oz = Z + cornerZ[B] * C, deep = C / n, nose = e < 0 ? 0 : 0.05, lip = e < 0 ? 0 : 0.03, U: V3 = [DX[r] * C, 0, DZ[r] * C];
      const face = (k: number, at: number, y: number, v: V3, up: boolean, mat: number): void => add({ cell: c, key: k * 4 + D, o: [ox + fx * at, y, oz + fz * at], u: U, v, n: up ? [0, 1, 0] : [-fx, 0, -fz], nu: 9, nv: v[1] || up ? 3 : 2, iu0: ins[B], iu1: ins[r], iv0: up ? 0 : 0.012, iv1: 0, mat, hf0: 9, hf1: 9, hc0: 9, hc1: 9 });
      for (let i = 0; i < n; i++) {
        const y = fl[B] + rise * i, at = deep * i; face(K_FRONT + i, at, y, [0, rise - lip, 0], false, m); if (lip) face(K_LIP + i, at, y + rise - lip, [0, lip, 0], false, e);
        if (nose) face(K_EDGE + i, at, y + rise, [fx * nose, 0, fz * nose], true, e); face(K_TREAD + i, at + nose, y + rise, [fx * (deep - nose), 0, fz * (deep - nose)], true, m);
      }
    }
    if (rs && rs.up) { if (slab) add({ cell: c, key: K_CEIL * 4, o: [X, rs.rim / 100, Z], u: [C, 0, 0], v: [0, 0, C], n: [0, -1, 0], nu: 5, nv: 5, iu0: 0, iu1: 0, iv0: 0, iv1: 0, mat: s.cMat[c], hf0: 9, hf1: 9, hc0: 0, hc1: 0, cut: slab }); }
    else add({ cell: c, key: K_CEIL * 4, o: [X, ce[0], Z], u: [C, ce[1] - ce[0], 0], v: [0, ce[3] - ce[0], C], n: tl ? unit((ce[1] - ce[0]) / C, (ce[3] - ce[0]) / C, -1) : [0, -1, 0], nu: MATS[s.cMat[c]].glow ? 2 : twisted.has(s.room[c]) ? 9 : 5, nv: MATS[s.cMat[c]].glow ? 2 : twisted.has(s.room[c]) ? 9 : 5, iu0: lid[3], iu1: lid[1], iv0: lid[0], iv1: lid[2], mat: s.cMat[c], hf0: 9, hf1: 9, hc0: 0, hc1: 0 });

    for (let d = 0; d < 4; d++) {
      const L: V3 = [X + cornerX[d] * C, 0, Z + cornerZ[d] * C];
      const t = (d + 1) & 3, tx = DX[t], tz = DZ[t], nx = -DX[d], nz = -DZ[d];
      const ox = x + DX[d], oz = z + DZ[d];
      /** what lies between the left end (corner d) and the right end (corner t) of this side */
      const line = (l: number, r: number) => (a: number): number => (l === r ? l : l + ((r - l) * a) / C), floor = line(fl[d], fl[t]), ceil = line(ce[d], ce[t]);
      /** vertical strip on this side: a..b along the edge, from the line y0 to the line y1, offset off from the edge line */
      const strip = (k: number, a: number, b: number, y0: (a: number) => number, y1: (a: number) => number, off: number, ia: number, ib: number, mat = s.wMat[c], base = (a: number): number => floor(a) + rise) => {
        const l0 = y0(a), r0 = y0(b), l1 = Math.max(l0, y1(a)), r1 = Math.max(r0, y1(b)), high = Math.max(l1 - l0, r1 - r0); if (high < 0.004 || b - a < 0.004) return;
        const skew = r1 - r0 - (l1 - l0), f: Omit<Face, 'px' | 'py'> = {
          cell: c, key: k * 4 + d,
          o: [L[0] + tx * a + nx * off, l0, L[2] + tz * a + nz * off], u: [tx * (b - a), r0 - l0, tz * (b - a)], v: [0, l1 - l0, 0], n: [nx, 0, nz],
          nu: b - a > 0.5 ? 9 : 2, nv: rows(high), iu0: ia, iu1: ib, iv0: 0.015, iv1: 0.015, mat,
          hf0: l0 - base(a), hf1: l1 - base(a), hc0: ceil(a) - l0, hc1: ceil(a) - l1,
        };
        const bent = Math.abs(skew) > 1e-6; if (bent) f.w = [0, skew, 0]; if (tl || bent) f.hu = [r0 - base(b), r1 - base(b), ceil(b) - r0, ceil(b) - r1]; add(f);
      };
      const wl = kind[(d + 3) & 3] === E_WALL, wr = kind[t] === E_WALL; // the walls to the left and to the right of it
      const pl = postAt(s, x + cornerX[d], z + cornerZ[d]), pr = postAt(s, x + cornerX[t], z + cornerZ[t]), top = (q: number, i: number): number => (q > 1 ? Math.min(ce[i], postTop(q)) : ce[i]), flat = (y: number) => (): number => y;
      if (pl > 1 && top(pl, d) < ce[d]) add({ cell: c, key: K_CAP * 4 + d, o: [L[0] + nx * h, top(pl, d), L[2] + nz * h], u: [tx * h, 0, tz * h], v: [-nx * h, 0, -nz * h], n: [0, 1, 0], nu: 2, nv: 2, iu0: 0, iu1: 0, iv0: 0, iv1: 0, mat: MATS[s.wMat[c]].cap || s.wMat[c], hf0: 1, hf1: 1, hc0: 1, hc1: 1 });
      if (kind[d] === E_WALL) {
        const D = slopeDir(tl), a = wl ? h : 0, b = wr ? C - h : C, ia = wl || ins[(d + 3) & 3] === 0.015 ? 0.015 : 0, ib = wr || ins[t] === 0.015 ? 0.015 : 0, q = rise && slopeTop(tl) && (D ^ d) & 1 ? C / n : 0, level = (): number => fl[D];
        if (!q) strip(K_WALL, a, b, floor, ceil, h, ia, ib); // beside the uppermost step the skirting is level again
        else if (D === t) { strip(K_WALL, a, C - q, floor, ceil, h, ia, 0); strip(K_WALL + K_RIGHT, C - q, b, floor, ceil, h, 0, ib, s.wMat[c], level); } else { strip(K_WALL, q, b, floor, ceil, h, 0, ib); strip(K_WALL + K_LEFT, a, q, floor, ceil, h, ia, 0, s.wMat[c], level); }
        continue;
      }
      // the wall that ends at this corner, as far as it stands in this cell, or hangs in it
      const hl = postHang(pl), hr = postHang(pr); if (hl < ce[d]) { if (!wl) strip(K_HANG + 1, 0, h, flat(hl), ceil, h, 0, 0); add({ cell: c, key: K_HANG * 4 + d, o: [L[0], hl, L[2]], u: [tx * h, 0, tz * h], v: [nx * h, 0, nz * h], n: [0, -1, 0], nu: 2, nv: 2, iu0: 0, iu1: 0, iv0: 0, iv1: 0, mat: s.wMat[c], hf0: 1, hf1: 1, hc0: 1, hc1: 1 }); } if (hr < ce[t] && !wr) strip(K_HANG + 2, C - h, C, flat(hr), ceil, h, 0, 0);
      if (pl && !wl) strip(K_POST + K_LEFT, 0, h, floor, pl > 1 ? flat(top(pl, d)) : ceil, h, 0, 0);
      if (pr && !wr) strip(K_POST + K_RIGHT, C - h, C, floor, pr > 1 ? flat(top(pr, t)) : ceil, h, 0, 0);
      const o = oz * s.w + ox, ot = s.tilt[o], fo = line(floorC(s, o, (d + 3) & 3) / 100, floorC(s, o, (d + 2) & 3) / 100), co = line(ceilC(s, o, (d + 3) & 3) / 100, ceilC(s, o, (d + 2) & 3) / 100), m = slopeSteps(ot), over = (f: (a: number) => number, g: (a: number) => number): boolean => f(0) > g(0) + 0.001 || f(C) > g(C) + 0.001;
      if (kind[d] === E_OPEN) {
        if (rs) continue; // what is above or below the slab is round
        if (over(fo, floor)) {
          if (m && (slopeDir(ot) ^ d) & 1) for (let i = 0; i < m; i++) { const q = slopeDir(ot) === t ? i : m - 1 - i, y = s.floorH[o] / 100 + (slopeRise(ot) / 100 / m) * (i + 1); strip(K_ZIG + i, (C * q) / m, (C * (q + 1)) / m, floor, flat(y), 0, q ? 0 : ins[(d + 3) & 3], q === m - 1 ? ins[t] : 0); } // a stair, seen from beside it
          else strip(K_RISER, 0, C, floor, fo, 0, ins[(d + 3) & 3], ins[t], MATS[s.fMat[c]].riser || s.wMat[c]);
        }
        if (over(ceil, co)) strip(K_HEADER, 0, C, (a) => Math.min(co(a), ceil(a)), ceil, 0, lid[(d + 3) & 3], lid[t]);
        continue;
      }
      const sp = edgeSpan(s, x, z, d), lo = line(sp[0] / 100, sp[2] / 100), hi = line(sp[1] / 100, sp[3] / 100), parts = [[h, C - h, 0]]; if (!pl) parts.push([0, h, K_LEFT]); if (!pr) parts.push([C - h, C, K_RIGHT]);
      for (const [a, b, q] of parts) {
        const i = q ? 0 : 0.01, nu = q ? 2 : 9, lie = (y: (a: number) => number): V3 => [tx * (b - a), y(b) - y(a), tz * (b - a)];
        if (over(lo, floor)) {
          strip(K_LOW + q, a, b, floor, lo, h, i, i);
          add({ cell: c, key: (K_LOWTOP + q) * 4 + d, o: [L[0] + tx * a + nx * h, lo(a), L[2] + tz * a + nz * h], u: lie(lo), v: [-nx * h, 0, -nz * h], n: [0, 1, 0], nu, nv: 2, iu0: i, iu1: i, iv0: 0, iv1: 0, mat: MATS[s.wMat[c]].cap || s.wMat[c], hf0: 1, hf1: 1, hc0: 1, hc1: 1 });
        }
        if (over(ceil, hi)) {
          strip(K_UP + q, a, b, hi, ceil, h, i, i);
          add({ cell: c, key: (K_SOFFIT + q) * 4 + d, o: [L[0] + tx * a, hi(a), L[2] + tz * a], u: lie(hi), v: [nx * h, 0, nz * h], n: [0, -1, 0], nu, nv: 2, iu0: i, iu1: i, iv0: 0, iv1: 0, mat: s.wMat[c], hf0: 1, hf1: 1, hc0: 1, hc1: 1 });
        }
      }
    }
  }
  return F;
}

class Shelves {
  y = 0;
  private open = new Map<number, { x: number; y: number }>();
  constructor(private w: number) {}
  put(w: number, h: number): [number, number] {
    let s = this.open.get(h);
    if (!s || s.x + w > this.w) { s = { x: 0, y: this.y }; this.y += h; this.open.set(h, s); }
    const r: [number, number] = [s.x, s.y]; s.x += w; return r;
  }
}

export function buildMesh(s: Sheet): MeshResult {
  const faces = buildFaces(s);
  const cw = Math.ceil(s.w / CHUNK), ch = Math.ceil(s.h / CHUNK);
  const chunkOf = (c: number) => (((c / s.w) | 0) >> 3) * cw + ((c % s.w) >> 3);
  faces.sort((a, b) => chunkOf(a.cell) - chunkOf(b.cell) || a.cell - b.cell || a.key - b.key);
  const sh = new Shelves(ATLAS_W);
  for (const f of faces) { const r = sh.put(f.nu, f.nv); f.px = r[0]; f.py = r[1]; }

  // props
  let mbs: MB[] = [];
  let pvTotal = 0, piTotal = 0;
  const lights: LightDef[] = [], occ: Occ[] = [], col: Col[] = [], colOf: number[] = [];
  const n = s.w * s.h;
  const H = homes(s), t9 = s.tile, copies = t9 ? [0, -1, 1].flatMap((j) => [0, -1, 1].map((i) => [i * t9.w * CELL, j * t9.h * CELL])) : [[0, 0]];
  const occCell: number[][] = Array.from({ length: n }, () => []), colCell: number[][] = Array.from({ length: n }, () => []);
  const propMeshes: PropMesh[] = [];
  const markBox = (x0: number, z0: number, x1: number, z1: number, f: (c: number) => void) => {
    const a = Math.max(0, Math.floor(x0 / CELL)), b = Math.min(s.w - 1, Math.floor(x1 / CELL));
    const c = Math.max(0, Math.floor(z0 / CELL)), d = Math.min(s.h - 1, Math.floor(z1 / CELL));
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) f(z * s.w + x);
  };
  const place = (p: PropInst) => { const [sy, cy] = yawSC(p.yaw); return { sy, cy, X: (x: number, z: number) => x * cy - z * sy + p.x, Z: (x: number, z: number) => x * sy + z * cy + p.z }; };
  for (const p of s.props) {
    const mb = new MB();
    buildProp(mb, p.type, p.p, p.seed); if (p.p.gx || p.p.gz) mb.shear(+(p.p.gx ?? 0), +(p.p.gz ?? 0));
    mbs.push(mb);
    const { sy, cy, X, Z } = place(p), nv = mb.verts, cells = new Set<number>(), over = new Set<number>();
    for (let i = 0; i < nv; i++) {
      const x = mb.p[i * 3], z = mb.p[i * 3 + 2], nx = mb.n[i * 3], nz = mb.n[i * 3 + 2];
      mb.p[i * 3] = X(x, z); mb.p[i * 3 + 1] += p.y; mb.p[i * 3 + 2] = Z(x, z);
      mb.n[i * 3] = nx * cy - nz * sy; mb.n[i * 3 + 2] = nx * sy + nz * cy;
      const lx = mb.ln[i * 3], lz = mb.ln[i * 3 + 2]; mb.ln[i * 3] = lx * cy - lz * sy; mb.ln[i * 3 + 2] = lx * sy + lz * cy;
    }
    for (const q of mb.spins) { const px = Math.round(X(q.x, q.z) * 20) * 8 + 4, pz = Math.round(Z(q.x, q.z) * 20) * 8 + 4, k = (v: number): number => Math.max(-3.9, Math.min(3.9, v)); for (let i = q.from; i < q.to; i++) { mb.uv[i * 2] = px + k(mb.uv[i * 2]); mb.uv[i * 2 + 1] = pz + k(mb.uv[i * 2 + 1]); } } // where the line is that they go round has to go along with them, see VS_MAIN
    if (mb.belts.length) { const k = ((Math.round(p.yaw / 90) % 4) + 4) % 4; for (const q of mb.belts) for (let i = q.from; i < q.to; i++) mb.uv[i * 2] += 64 * k; } // which way is up
    if (mb.blown.length) { const k = ((Math.round(p.yaw / 90) % 4) + 4) % 4; for (const q of mb.blown) for (let i = q.from; i < q.to; i++) mb.m[i * 4 + 3] = BLOWS + k; } // and which way it is blown
    // small inset so that something flush with a cell border does not claim the cell next door,
    // and nothing that ends inside the thickness of a wall claims the cell behind it
    for (let i = 0; i < mb.idx.length; i += 3) {
      const a = mb.idx[i] * 3, b = mb.idx[i + 1] * 3, c = mb.idx[i + 2] * 3, P = mb.p;
      const x0 = Math.min(P[a], P[b], P[c]), z0 = Math.min(P[a + 2], P[b + 2], P[c + 2]), x1 = Math.max(P[a], P[b], P[c]), z1 = Math.max(P[a + 2], P[b + 2], P[c + 2]), T = HALF - 0.002;
      const ia = Math.floor((x0 + T) / CELL), ib = Math.floor((x1 - T) / CELL), ic = Math.floor((z0 + T) / CELL), id = Math.floor((z1 - T) / CELL);
      markBox(x0 + 0.003, z0 + 0.003, x1 - 0.003, z1 - 0.003, (q) => { if (cells.has(q)) return; const x = q % s.w, z = (q / s.w) | 0; if (!s.open[q]) { if (x >= ia && x <= ib && z >= ic && z <= id) over.add(q); return; } if ((x < ia && isFull(s, x, z, 1)) || (x > ib && isFull(s, x, z, 3)) || (z < ic && isFull(s, x, z, 2)) || (z > id && isFull(s, x, z, 0))) return; cells.add(q); });
    }
    for (const [x, z] of mb.airs) { const a = X(x, z), b = Z(x, z); markBox(a, b, a, b, (q) => { if (s.open[q]) cells.add(q); }); }
    p.cells = [...cells].filter((c) => s.open[c]).sort((a, b) => a - b); if (over.size) p.over = [...over];
  }
  // what reaches through a wall into a corridor that leads out of here would come along to wherever that leads, and stand in the way there
  const out = new Set(s.hinges.filter((h) => !h.T).flatMap((h) => h.cells)), pokes = (p: PropInst): boolean => {
    if (p.ident || !p.cells.some((c) => out.has(c))) return false; const own = new Set(p.cells), h = Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL), seen = new Set([own.has(h) ? h : p.cells[0]]);
    for (const c of seen) for (let d = 0; d < 4; d++) { const q = c + DX[d] + DZ[d] * s.w; if (own.has(q) && !isFull(s, c % s.w, (c / s.w) | 0, d)) seen.add(q); } return p.cells.some((c) => out.has(c) && !seen.has(c));
  };
  // a chair leg reaching into a shared fragment from next door would tell the two copies of it apart
  const falls: number[] = []; const keep = s.props.map((p) => !pokes(p) && (p.fixed || !p.cells.some((c) => s.frozen[c]))); mbs = mbs.filter((_, i) => keep[i]); s.props = s.props.filter((_, i) => keep[i]);
  s.props.forEach((p, pi) => {
    const mb = mbs[pi], nv = mb.verts, { sy, cy, X, Z } = place(p);
    if (p.ident) for (const c of p.cells) s.ident[c] = 1;
    for (const o of mb.occ) for (const [ox, oz] of copies) {
      const q: Occ = { ...o, x: X(o.x, o.z) + ox, y: o.y + p.y, z: Z(o.x, o.z) + oz, yaw: o.yaw + p.yaw }; if (o.m) { q.yaw = 0; q.m = [0, 3, 6].flatMap((i) => [o.m![i] * cy - o.m![i + 2] * sy, o.m![i + 1], o.m![i] * sy + o.m![i + 2] * cy]); }
      const [ex, , ez] = reach(q);
      const id = occ.push(q) - 1;
      markBox(q.x - ex, q.z - ez, q.x + ex, q.z + ez, (c) => occCell[c].push(id));
    }
    for (const o of mb.col) for (const [ox, oz] of copies) {
      const q: Col = { ...o, x: X(o.x, o.z) + ox, z: Z(o.x, o.z) + oz, yaw: o.yaw + p.yaw, y0: o.y0 + p.y, y1: o.y1 + p.y };
      const [qs, qc] = yawSC(q.yaw), ex = Math.abs(q.hx * qc) + Math.abs(q.hz * qs) + 0.35, ez = Math.abs(q.hx * qs) + Math.abs(q.hz * qc) + 0.35;
      const id = col.push(q) - 1;
      colOf.push(pi); markBox(q.x - ex, q.z - ez, q.x + ex, q.z + ez, (c) => colCell[c].push(id));
    }
    for (const l of mb.lights) for (const [ox, oz] of copies) {
      if (t9) { const x = X(l.x, l.z) + ox, z = Z(l.x, l.z) + oz, r = l.range + 2 * CELL; if (x < t9.x * CELL - r || z < t9.z * CELL - r || x > (t9.x + t9.w) * CELL + r || z > (t9.z + t9.h) * CELL + r) continue; } // does not reach the block in the middle
      const rv = (v: V3): V3 => [v[0] * cy - v[2] * sy, v[1], v[0] * sy + v[2] * cy];
      lights.push({ ...l, x: X(l.x, l.z) + ox, y: l.y + p.y, z: Z(l.x, l.z) + oz, n: rv(l.n), u: rv(l.u), v: rv(l.v), sun: l.sun && { ...l.sun, d: rv(l.sun.d) } });
    }
    for (const [x, z, y] of mb.falls) falls.push(propMeshes.length, X(x, z), Z(x, z), y);
    if (nv) {
      const cc = Math.min(s.h - 1, Math.max(0, Math.floor(p.z / CELL))) * s.w + Math.min(s.w - 1, Math.max(0, Math.floor(p.x / CELL)));
      propMeshes.push({ prop: pi, cell: cc, vStart: pvTotal, vCount: nv, iStart: 0, iCount: 0, rStart: 0, rCount: 0, wStart: 0, wCount: 0, pStart: 0, pCount: 0, qStart: 0, qCount: 0, lmStart: pvTotal, cells: p.cells });
      pvTotal += nv; piTotal += mb.idx.length;
    }
  });

  // where it is the same upside down there are two halves. Whatever is in both of them is cut in two
  const twist = new Map(s.upside?.ways.map((t) => [t.room, middle(t)])); if (twist.size) for (const f of faces) { const y = twist.get(s.room[f.cell]); if (y === undefined || f.w || f.hu) continue; const lo = f.o[1], hi = lo + f.v[1]; if (Math.min(lo, hi) > y - 0.001) f.half = 0; else if (hi > y + 0.001) f.half = (y - lo) / f.v[1]; }
  // walls that breathe
  const lungs = new Map<number, PropInst>(); for (const p of s.props) if (p.type === 'lung') { const d = (((Math.round(p.yaw / 90) + 2) % 4) + 4) % 4; lungs.set((Math.floor((p.z - DZ[d] * 0.3) / CELL) * s.w + Math.floor((p.x - DX[d] * 0.3) / CELL)) * 4 + d, p); }
  if (lungs.size) for (const f of faces) if (f.key >> 2 === K_WALL && !f.w && !f.hu) { const p = lungs.get(f.cell * 4 + (f.key & 3)); if (p) { const d = f.key & 3, t = (d + 1) & 3, a = Math.abs(DX[t] ? f.o[0] - ((f.cell % s.w) + (DX[t] < 0 ? 1 : 0)) * CELL : f.o[2] - (((f.cell / s.w) | 0) + (DZ[t] < 0 ? 1 : 0)) * CELL); f.live = skin(lungOf(p.p), a, a + Math.hypot(f.u[0], f.u[2]), f.v[1]); } }
  const vertRow = sh.y;
  const atlasH = vertRow + Math.ceil(pvTotal / ATLAS_W);
  const pools: number[] = []; for (let c = 0; c < n; c++) if (s.open[c] && s.wet[c] && (!H || H[c] === c)) pools.push(c);
  const nvS = faces.reduce((a, f) => a + (f.live ? f.live.p.length / 4 : f.cut ? f.cut.p.length / 2 : f.half ? 8 : 4), 0) + pools.length * 4, niS = faces.reduce((a, f) => a + (f.live ? f.live.t.length : f.cut ? f.cut.t.length : f.half ? 12 : 6), 0) + pools.length * 6;
  const vb = new ArrayBuffer((nvS + pvTotal) * VSTRIDE), f32 = new Float32Array(vb), i8 = new Int8Array(vb), u8 = new Uint8Array(vb), u16 = new Uint16Array(vb);
  const ib = new Uint32Array(niS + piTotal);
  const put = (i: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, lx: number, ly: number, r: number, g: number, b: number, a: number, m0: number, m1: number, m2: number, wet = 0, part = 0) => {
    const f = (i * VSTRIDE) >> 2, o = i * VSTRIDE;
    f32[f] = x; f32[f + 1] = y; f32[f + 2] = z;
    i8[o + 12] = Math.round(nx * 127); i8[o + 13] = Math.round(ny * 127); i8[o + 14] = Math.round(nz * 127); i8[o + 15] = Math.round(wet * 127);
    f32[f + 4] = u; f32[f + 5] = v;
    u16[(o + 24) >> 1] = lx; u16[(o + 26) >> 1] = ly;
    u8[o + 28] = r; u8[o + 29] = g; u8[o + 30] = b; u8[o + 31] = a;
    u8[o + 32] = m0; u8[o + 33] = m1; u8[o + 34] = m2; u8[o + 35] = part;
  };
  /** on a beach everything knows how far it is from the edge of the water, and which way that is. See Sheet.wave. Red: 128 + 1 for every 15 cm, green and blue: the way out, alpha 0 */
  const tell = (from: number, c: number, y = false): void => { if (!s.wave[c]) { /* and where there is snow, all of it says so */ if (s.fMat[c] === M.snow) for (let i = from; i < vi + (y ? 4 : 0); i++) u8[i * VSTRIDE + 31] = 0; return; } const d = (s.wave[c] - 1) & 3; for (let i = from; i < vi + (y ? 4 : 0); i++) { const o = i * VSTRIDE, f = o >> 2; u8[o + 28] = Math.max(0, Math.min(255, Math.round(offshore(s, c, f32[f], f32[f + 2]) / 0.15) + 128)); u8[o + 29] = DX[d] * 127 + 128; u8[o + 30] = DZ[d] * 127 + 128; u8[o + 31] = 0; } };
  const chunks = new Int32Array(cw * ch * 2);
  let vi = 0, ii = 0; const floors: number[] = [];
  const faceIdx = new Int32Array(faces.length * 6);
  faces.forEach((f, fi) => {
    const { o, u, v, n: N } = f, w = f.w ?? NIL, hu = f.hu ?? [f.hf0, f.hf1, f.hc0, f.hc1], wt = s.wet[f.cell] ? 1 : 0, fl = F_STATIC | (Math.min(3, s.dye[f.cell]) * F_DYE) | (f.half === 0 ? F_TURNED : 0); // ripples of light are a matter of the cell itself, like everything else about it
    const lx0 = f.px * 16 + 8, lx1 = (f.px + f.nu - 1) * 16 + 8, ly0 = f.py * 16 + 8, ly1 = (f.py + f.nv - 1) * 16 + 8;
    const k = chunkOf(f.cell); if (chunks[k * 2 + 1] === 0) chunks[k * 2] = ii; faceIdx.set([f.cell, f.key, f.px, f.py, f.nu, f.nv], fi * 6);
    if (f.cut) { const { p, t } = f.cut; for (let i = 0; i < p.length; i += 2) { const a = p[i], b = p[i + 1]; put(vi + i / 2, o[0] + u[0] * a + v[0] * b, o[1], o[2] + u[2] * a + v[2] * b, N[0], N[1], N[2], f.hc0, f.hf0, Math.round(lx0 + (lx1 - lx0) * a), Math.round(ly0 + (ly1 - ly0) * b), 255, 255, 255, 255, f.mat, 0, fl, wt); } for (const i of t) ib[ii++] = vi + i; vi += p.length / 2; tell(vi - p.length / 2, f.cell); if (f.key === K_FLOOR * 4 && pours(s, f.cell)) floors.push(vi - p.length / 2, p.length / 2, f.cell); chunks[k * 2 + 1] += t.length; return; }
    if (f.live) { const { p, t } = f.live, m = p.length / 4; for (let i = 0; i < m; i++) { const a = p[i * 4], b = p[i * 4 + 1]; put(vi + i, o[0] + u[0] * a, o[1] + v[1] * b, o[2] + u[2] * a, N[0], N[1], N[2], f.hc0 + (f.hc1 - f.hc0) * b, f.hf0 + (f.hf1 - f.hf0) * b, Math.round(lx0 + (lx1 - lx0) * a), Math.round(ly0 + (ly1 - ly0) * b), p[i * 4 + 3], 255, 255, 255, f.mat, p[i * 4 + 2], fl | F_LIVE, wt, BREATHES); } for (const i of t) ib[ii++] = vi + i; vi += m; chunks[k * 2 + 1] += t.length; return; }
    if (f.half) { for (const [a, b, q] of [[0, f.half, 0], [f.half, 1, F_TURNED]]) { ([[0, a], [1, a], [1, b], [0, b]] as const).forEach(([i, j], n) => put(vi + n, o[0] + u[0] * i, o[1] + v[1] * j, o[2] + u[2] * i, N[0], N[1], N[2], f.hc0 + (f.hc1 - f.hc0) * j, f.hf0 + (f.hf1 - f.hf0) * j, i ? lx1 : lx0, Math.round(ly0 + (ly1 - ly0) * j), 255, 255, 255, 255, f.mat, 0, fl | q, wt)); ib.set([vi, vi + 1, vi + 2, vi, vi + 2, vi + 3], ii); vi += 4; ii += 6; } chunks[k * 2 + 1] += 12; return; }
    put(vi, o[0], o[1], o[2], N[0], N[1], N[2], f.hc0, f.hf0, lx0, ly0, 255, 255, 255, 255, f.mat, 0, fl, wt);
    put(vi + 1, o[0] + u[0], o[1] + u[1], o[2] + u[2], N[0], N[1], N[2], hu[2], hu[0], lx1, ly0, 255, 255, 255, 255, f.mat, 0, fl, wt);
    put(vi + 2, o[0] + u[0] + v[0] + w[0], o[1] + u[1] + v[1] + w[1], o[2] + u[2] + v[2] + w[2], N[0], N[1], N[2], hu[3], hu[1], lx1, ly1, 255, 255, 255, 255, f.mat, 0, fl, wt);
    put(vi + 3, o[0] + v[0], o[1] + v[1], o[2] + v[2], N[0], N[1], N[2], f.hc1, f.hf1, lx0, ly1, 255, 255, 255, 255, f.mat, 0, fl, wt);
    tell(vi, f.cell, true); if (f.key === K_FLOOR * 4 && pours(s, f.cell)) floors.push(vi, 4, f.cell); if (MATS[f.mat].none) { vi += 4; return; } // it is lit, but nobody sees it
    ib[ii] = vi; ib[ii + 1] = vi + 1; ib[ii + 2] = vi + 2; ib[ii + 3] = vi; ib[ii + 4] = vi + 2; ib[ii + 5] = vi + 3;
    chunks[k * 2 + 1] += 6;
    vi += 4; ii += 6;
  });
  // the water itself, lit like the floor under it
  const wi = ii, page = new Map<number, Face>(); for (const f of faces) if (f.key === K_FLOOR * 4 && s.wet[f.cell]) page.set(f.cell, f);
  for (const c of pools) {
    const own = page.get(c), f = own ?? [c - 1, c + 1, c - s.w, c + s.w].map((k) => page.get(k)).find((k) => k) ?? faces[0], X = (c % s.w) * CELL, Z = ((c / s.w) | 0) * CELL, y = WATER / 100, m = own ? 0 : 64, lx = f.px * 16 + 8 + m, ly = f.py * 16 + 8 + m, e = own ? 8 * 16 : 0; // over a flight of steps there is no floor to take the light from. The one next to it will do
    ([[0, 1, 0, 0], [1, 1, 1, 0], [1, 0, 1, 1], [0, 0, 0, 1]] as const).forEach(([a, b, i, j], q) => put(vi + q, X + a * CELL, y, Z + b * CELL, 0, 1, 0, 0, 0, lx + i * e, ly + j * e, 255, 255, 255, 255, X_WATER, 0, F_STATIC, 1));
    tell(vi, c, true); ib.set([vi, vi + 1, vi + 2, vi, vi + 2, vi + 3], ii); vi += 4; ii += 6;
  }
  const water: [number, number] = [wi, ii - wi];
  const pv = new Float32Array(pvTotal * 3), pn = new Float32Array(pvTotal * 3);
  let q = 0, mi = 0; const wetAt = (x: number, z: number): number => { const a = Math.floor(x / CELL), b = Math.floor(z / CELL); return a >= 0 && b >= 0 && a < s.w && b < s.h && s.wet[b * s.w + a] ? 1 : 0; };
  /** who draws it: 0 the shader for nearly everything, 1 the one that knows everything, 2 and 3 the same for what is printed on something, 4 the one for what is outside */
  const kind = (mb: MB, i: number): number => { if (mb.unseen) return 5; const v = mb.idx[i] * 4, m = mb.m[v]; return isSight(m) ? 4 : (isInk(m) ? 2 : 0) + (isRare(m) || (mb.m[v + 2] & F_ART) !== 0 ? 1 : 0); };
  for (const mb of mbs) {
    const nv = mb.verts; if (!nv) continue;
    const pm = propMeshes[mi++], base = nvS + pm.vStart;
    for (let i = 0; i < nv; i++) {
      const lm = pm.lmStart + i;
      put(base + i, mb.p[i * 3], mb.p[i * 3 + 1], mb.p[i * 3 + 2], mb.n[i * 3], mb.n[i * 3 + 1], mb.n[i * 3 + 2], mb.uv[i * 2], mb.uv[i * 2 + 1],
        (lm % ATLAS_W) * 16 + 8, (vertRow + ((lm / ATLAS_W) | 0)) * 16 + 8, mb.c[i * 4], mb.c[i * 4 + 1], mb.c[i * 4 + 2], mb.c[i * 4 + 3], mb.m[i * 4], mb.m[i * 4 + 1], mb.m[i * 4 + 2] | F_VLIT, wetAt(mb.p[i * 3], mb.p[i * 3 + 2]), mb.m[i * 4 + 3]);
      pv[q] = mb.p[i * 3]; pv[q + 1] = mb.p[i * 3 + 1]; pv[q + 2] = mb.p[i * 3 + 2];
      pn[q] = mb.ln[i * 3]; pn[q + 1] = mb.ln[i * 3 + 1]; pn[q + 2] = mb.ln[i * 3 + 2];
      q += 3;
    }
  }
  /** which of its triangles are of this kind, one after the other. All things of one kind lie side by side */
  const sort = (k: number, to: (pm: PropMesh, from: number, count: number) => void): void => { mi = 0; for (const mb of mbs) if (mb.verts) { const pm = propMeshes[mi++], base = nvS + pm.vStart, from = ii; for (let i = 0; i < mb.idx.length; i += 3) if (kind(mb, i) === k) for (let j = 0; j < 3; j++) ib[ii++] = base + mb.idx[i + j]; to(pm, from, ii - from); if (k === 2) pm.faint = pm.pCount > 0 && mb.m[(ib[from] - base) * 4] === X_WORD; } };
  sort(0, (m, a, n) => { m.iStart = a; m.iCount = n; }); sort(1, (m, a, n) => { m.rStart = a; m.rCount = n; }); sort(4, (m, a, n) => { m.wStart = a; m.wCount = n; }); sort(2, (m, a, n) => { m.pStart = a; m.pCount = n; }); sort(3, (m, a, n) => { m.qStart = a; m.qCount = n; });
  // face lookup by cell
  const order = [...faces.keys()].sort((a, b) => faces[a].cell - faces[b].cell);
  const fi2 = new Int32Array(faces.length * 6), faceStart = new Int32Array(n + 1);
  order.forEach((f, i) => { fi2.set(faceIdx.subarray(f * 6, f * 6 + 6), i * 6); faceStart[faces[f].cell + 1]++; });
  for (let i = 0; i < n; i++) faceStart[i + 1] += faceStart[i];
  return { vb, ib, chunks, chunksW: cw, chunksH: ch, propMeshes, water, faces, faceIdx: fi2, faceStart, atlasH: Math.max(1, atlasH), vertRow, occ, occCell, col, colCell, colOf, lights, pv, pn, floors, falls };
}
