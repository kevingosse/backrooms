/**
 * Light baker. Direct light from area fixtures (analytic form factor x sampled visibility) plus a small
 * radiosity solve for the bounces, all traced through the 2.5D lattice with a DDA. Runs in a worker.
 *
 * Output value is irradiance/pi, so reflected radiance = albedo * lightmap. RGB is steady light, A is the
 * share that comes from flickering fixtures (the shader scales it by the current flicker value). A film lights a room by way of its
 * walls as well: that share is solved for once more, without colour, and goes into alpha with the rest of it. The same goes for lamps
 * that are off as long as nobody moves below them, or the far end of a dark hall would not be dark.
 */
import { V3 } from '../core/math.ts';
import { BIOMES, CLEAR, POOLS } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import { matAvg, washed } from '../world/mats.ts';
import { DX, DZ, Iso, isoCX, isoCZ, isoInv, isoPX, isoPZ, rotVX, rotVZ } from '../core/iso.ts';
import { BANDS, SHAFT as OFF, alongBelt, fromBelt, outOf } from '../world/belt.ts';
import { hollow, storeys } from '../world/deep.ts';
import { CORE, HOLE, RISE, STEPS, THICK, TREAD, inShaft, FIRST } from '../world/spiral.ts';
import { LONG, WIDE, cellOf } from '../world/plunge.ts';
import { CELL, E_OPEN, E_WALL, HALF, Sheet, WATER, ceilC, edgeSpan, floorC, homes, sideKind, slopeDir, slopeRise, slopeSteps } from '../world/sheet.ts';
import { ATLAS_W, Face, K_CEIL, K_EDGE, K_FLOOR, K_FRONT, K_LIP, K_TREAD, K_ZIG, MeshResult } from './mesher.ts';
import { FILM, LightDef, Occ, SENSE, reach, yawSC } from './mb.ts';

/** albedo as seen by bounced light. Saturated walls would otherwise dye whole rooms; a camera white-balances that away. */
function bounce(id: number, dye = 0): [number, number, number] { const a = washed(matAvg(id), dye), l = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11, k = 0.48; return [l + (a[0] - l) * k, l + (a[1] - l) * k, l + (a[2] - l) * k]; }

const INF = 1e30;
// --- traced scene (module level for speed)
let W = 0, H = 0;
let blk = new Uint8Array(0), elo = new Float32Array(0), ehi = new Float32Array(0), flo = new Float32Array(0), cei = new Float32Array(0);
/** where floor and ceiling are not level: their slope along x and along z (flo and cei are then those of the north-west corner), and how high both ends of every side reach */
let inc = new Uint8Array(0), gra = new Float32Array(0), elo2 = new Float32Array(0), ehi2 = new Float32Array(0);
const fAt = (c: number, x: number, z: number): number => (inc[c] ? flo[c] + gra[c * 4] * (x - (c % W) * CELL) + gra[c * 4 + 1] * (z - ((c / W) | 0) * CELL) : flo[c]);
const cAt = (c: number, x: number, z: number): number => (inc[c] ? cei[c] + gra[c * 4 + 2] * (x - (c % W) * CELL) + gra[c * 4 + 3] * (z - ((c / W) | 0) * CELL) : cei[c]);
let occStart = new Int32Array(0), occList = new Int32Array(0), P = new Float32Array(0), PT = new Uint8Array(0), /** and which way round those are that are not upright */ PM = new Float32Array(0);
/** how high and how low the things in a cell reach: most rays pass over all of them */
let occTop = new Float32Array(0), occBot = new Float32Array(0);
let hitCell = 0, hitSide = 0, hitT = 0; // side 0-3 walls, 4 floor, 5 ceiling, 6 occluder, 7 the wall of the round shaft

// --- openings through which this place goes on in itself, one storey further down or up (world/deep.ts). A ray that leaves by one goes on in here, and where it ends is hitX.. then and not where it was going
let hol: Uint8Array | null = null, below: Iso | null = null, over1: Iso | null = null, went = false, hitX = 0, hitY = 0, hitZ = 0;
function setupDeep(s: Sheet): void { hol = null; went = false; const D = s.deep; if (!D) return; hol = new Uint8Array(s.w * s.h); for (let c = 0; c < hol.length; c++) if (s.open[c] && hollow(s, c)) hol[c] = 1; below = D.T; over1 = isoInv(D.T); }
/** through the opening in cell c, t from here */
function through(c: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, t: number, tMax: number): boolean {
  const T = dy < 0 ? below! : over1!, x = (ox + dx * t) / CELL, z = (oz + dz * t) / CELL, X = isoPX(T, x, z) * CELL, Z = isoPZ(T, x, z) * CELL, Y = oy + dy * t + (T.ty ?? 0) / 100, a = rotVX(T.k, dx, dz), b = rotVZ(T.k, dx, dz);
  const r = trace(isoCZ(T, c % W, (c / W) | 0) * W + isoCX(T, c % W, (c / W) | 0), X, Y, Z, a, dy, b, tMax - t); if (r && !went) { hitX = X + a * hitT; hitY = Y + dy * hitT; hitZ = Z + b * hitT; went = true; } hitT += t; return r;
}

// --- a pool that is the same one wherever it is (world/plunge.ts), and so is the light in it: it comes from the lamps that are down there, and from its surface, which is as bright from below as it always is, whatever may be above it
let dip: Uint8Array | null = null, dipLamps: number[] = [];
/** as bright as that is its surface from below */
const SHEEN: V3 = [0.15, 0.17, 0.175];
function setupDip(s: Sheet): void { dip = null; const P = s.plunge; if (!P) return; dip = new Uint8Array(s.w * s.h); for (let a = 0; a < LONG; a++) for (let b = 0; b < WIDE; b++) { const [x, z] = cellOf(P, a, b); dip[z * s.w + x] = 1; } }
/** is that down there? */
const dipped = (c: number, y: number): boolean => dip !== null && dip[c] === 1 && y < 0.01;
/** where the walls of a cell end: down there at the edge of the pool, however high the room above it is */
const wallTop = (c: number, x: number, z: number): number => (dip !== null && dip[c] === 1 ? 0 : cAt(c, x, z));
/** the lamps that may shine on something in cell c at the height y */
const lamps = (c: number, y: number): number[] => (dipped(c, y) ? dipLamps : lightCell[c]);

// --- the round staircase. All of it but the column is one shape, and a ray asks for it once, when it gets to one of its cells
let round = new Uint8Array(0), RX = 0, RZ = 0, RY = 0, RIM = 0, RUP = false, RLOW = 0, RHIGH = 0, ROFF = 0, rT = 0, rSide = 0;
const REX = new Float64Array(STEPS + 1), REZ = new Float64Array(STEPS + 1), RTURN = (STEPS * RISE) / 100, RTHICK = THICK / 100;
function setupRound(s: Sheet): void {
  round = new Uint8Array(s.w * s.h); RUP = false; const q = s.spiral; if (!q) return; for (let c = 0; c < round.length; c++) if (inShaft(s, c)) round[c] = 1;
  RX = q.x * CELL; RZ = q.z * CELL; RY = q.y / 100; RIM = q.rim / 100; RUP = q.up; RLOW = q.low; RHIGH = q.high; ROFF = FIRST + 90 * q.k; for (let i = 0; i <= STEPS; i++) { const a = ((ROFF + (i * 360) / STEPS) * Math.PI) / 180; REX[i] = Math.cos(a); REZ[i] = Math.sin(a); }
}
/** beyond the slab with the hole in it? What the light is like in there depends on nothing but the lamps in there */
const inside = (c: number, y: number): boolean => round[c] === 1 && (RUP ? y > RIM + 0.02 : y < RIM - 0.02);
/** the first of the steps lo to hi in the way between t0 and t1. fresh: comes from somewhere else, and may well run into the side of one */
function steps(px: number, oy: number, pz: number, dx: number, dy: number, dz: number, t0: number, t1: number, fresh: boolean, lo: number, hi: number): number {
  let t = t0, y = oy + dy * t; const X = px + dx * t, Z = pz + dz * t; let j = Math.floor(((Math.atan2(Z, X) * 180) / Math.PI - ROFF) / (360 / STEPS)) % STEPS; if (j < 0) j += STEPS; const up = px * dz - pz * dx >= 0;
  for (let g = 0; g < STEPS + 2; g++) {
    const e = up ? j + 1 : j, ex = REX[e], ez = REZ[e], den = dx * ez - dz * ex; let tn = INF; if (den > 1e-12 || den < -1e-12) { const q = (pz * ex - px * ez) / den; if (q > t - 1e-7 && (px + dx * q) * ex + (pz + dz * q) * ez > 0) tn = q; }
    const te = tn < t1 ? tn : t1, y1 = oy + dy * te, base = RY + (j * RISE) / 100, n = Math.ceil((y - base) / RTURN - 1e-7); let top = base + RTURN * n, i = j + STEPS * n;
    if (dy < 0) { const b = top - RTURN; if (y1 < b && i - STEPS >= lo && i - STEPS <= hi) { if (!(y > top - RTHICK && fresh && i >= lo && i <= hi)) return t + (b - y) / dy; } }
    if (y > top - RTHICK) { if (fresh && i >= lo && i <= hi) return t; top += RTURN; i += STEPS; }
    if (dy > 0 && y1 > top - RTHICK && i >= lo && i <= hi) return t + (top - RTHICK - y) / dy;
    if (te >= t1) return INF; t = te; y = y1; j = up ? (j + 1) % STEPS : (j + STEPS - 1) % STEPS; fresh = true;
  }
  return INF;
}
/** where a ray meets the staircase, the round wall or the slab: rT, and what it is: rSide */
function roundHit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void {
  rT = INF; rSide = 6; const px = ox - RX, pz = oz - RZ, a = dx * dx + dz * dz, B = px * dx + pz * dz, q = px * px + pz * pz, tr = dy !== 0 ? (RIM - oy) / dy : -1, in0 = RUP ? oy > RIM : oy < RIM;
  let h0 = -INF, h1 = -INF, c0 = -INF, c1 = -INF; if (a > 1e-10) { let D = B * B - a * (q - HOLE * HOLE); if (D > 0) { D = Math.sqrt(D); h0 = (-B - D) / a; h1 = (-B + D) / a; } D = B * B - a * (q - TREAD * TREAD); if (D > 0) { D = Math.sqrt(D); c0 = (-B - D) / a; c1 = (-B + D) / a; } } else { if (q < HOLE * HOLE) h1 = INF; if (q < TREAD * TREAD) c1 = INF; }
  for (let part = 0; part < (tr > 0 ? 2 : 1); part++) {
    const s = part ? tr : 0, e = part || !(tr > 0) ? INF : tr;
    if (part ? !in0 : in0) { // in the shaft
      if (h1 <= s) return; const t = steps(px, oy, pz, dx, dy, dz, s > h0 ? s : h0, e < h1 ? e : h1, part > 0 || h0 > 0, RUP ? STEPS : RLOW, RHIGH); if (t < INF) { rT = t; return; } if (h1 <= e && h1 < INF) { rT = h1; rSide = 7; return; }
    } else {
      if (RUP && c1 > s) { const t = steps(px, oy, pz, dx, dy, dz, s > c0 ? s : c0, e < c1 ? e : c1, part > 0 || c0 > s, RLOW, STEPS - 1); if (t < INF) { rT = t; return; } }
      if (e < INF) { const X = px + dx * e, Z = pz + dz * e; if (X * X + Z * Z > HOLE * HOLE) { rT = e; rSide = RUP ? 5 : 4; return; } }
    }
  }
}

function setupScene(s: Sheet, m: MeshResult): void {
  W = s.w; H = s.h; setupRound(s); setupDeep(s); setupDip(s);
  const n = W * H;
  blk = new Uint8Array(n * 4); elo = new Float32Array(n * 4); ehi = new Float32Array(n * 4);
  flo = new Float32Array(n); cei = new Float32Array(n); inc = new Uint8Array(n); gra = new Float32Array(s.tilt.some((t) => t) ? n * 4 : 0); elo2 = new Float32Array(gra.length); ehi2 = new Float32Array(gra.length);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const c = z * W + x;
    flo[c] = s.floorH[c] / 100; cei[c] = s.ceilH[c] / 100;
    if (s.tilt[c]) { const f = [0, 1, 2, 3].map((i) => floorC(s, c, i) / 100), e = [0, 1, 2, 3].map((i) => ceilC(s, c, i) / 100); inc[c] = 1; flo[c] = f[0]; cei[c] = e[0]; gra.set([(f[1] - f[0]) / CELL, (f[3] - f[0]) / CELL, (e[1] - e[0]) / CELL, (e[3] - e[0]) / CELL], c * 4); }
    for (let d = 0; d < 4; d++) {
      const k = sideKind(s, x, z, d);
      if (k === E_WALL) { blk[c * 4 + d] = 1; continue; }
      const sp = edgeSpan(s, x, z, d);
      elo[c * 4 + d] = sp[0] / 100; ehi[c * 4 + d] = sp[1] / 100;
      const t = (d + 1) & 3; blk[c * 4 + d] = k === E_OPEN && sp[0] <= floorC(s, c, d) && sp[1] >= ceilC(s, c, d) && sp[2] <= floorC(s, c, t) && sp[3] >= ceilC(s, c, t) ? 0 : 2;
      if (gra.length) { elo2[c * 4 + d] = sp[2] / 100; ehi2[c * 4 + d] = sp[3] / 100; if (blk[c * 4 + d] && (sp[0] !== sp[2] || sp[1] !== sp[3])) blk[c * 4 + d] = 3; }
    }
  }
  occStart = new Int32Array(n + 1);
  let tot = 0;
  for (let c = 0; c < n; c++) { occStart[c] = tot; tot += m.occCell[c].length; }
  occStart[n] = tot;
  occList = new Int32Array(tot);
  for (let c = 0, q = 0; c < n; c++) for (const o of m.occCell[c]) occList[q++] = o;
  P = new Float32Array(m.occ.length * 11); PT = new Uint8Array(m.occ.length); PM = new Float32Array(m.occ.some((o) => o.m) ? m.occ.length * 9 : 0);
  m.occ.forEach((o: Occ, i) => {
    const [sy, cy] = yawSC(o.yaw);
    P.set([o.x, o.y, o.z, o.hx, o.hy, o.hz, cy, sy, o.ox ?? 0, o.oy ?? 0, (o.r ?? 0) ** 2], i * 11); PT[i] = o.t; if (o.m) { PT[i] += 4; PM.set(o.m, i * 9); }
  });
  occTop = new Float32Array(n).fill(-INF); occBot = new Float32Array(n).fill(INF);
  for (let c = 0; c < n; c++) for (const i of m.occCell[c]) { const o = m.occ[i], h = reach(o)[1]; occTop[c] = Math.max(occTop[c], o.y + h + 1e-3); occBot[c] = Math.min(occBot[c], o.y - h - 1e-3); }
}

/** distance to primitive i or INF. Rays that start inside a primitive ignore it. */
function hitPrim(i: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  const b = i * 11, hx = P[b + 3], hy = P[b + 4], hz = P[b + 5]; let px = ox - P[b], py = oy - P[b + 1], pz = oz - P[b + 2], cy = P[b + 6], sy = P[b + 7], t = PT[i];
  if (t > 3) { const q = i * 9, x = px, y = py, z = pz, a = dx, e = dy, f = dz; px = x * PM[q] + y * PM[q + 1] + z * PM[q + 2]; py = x * PM[q + 3] + y * PM[q + 4] + z * PM[q + 5]; pz = x * PM[q + 6] + y * PM[q + 7] + z * PM[q + 8]; dx = a * PM[q] + e * PM[q + 1] + f * PM[q + 2]; dy = a * PM[q + 3] + e * PM[q + 4] + f * PM[q + 5]; dz = a * PM[q + 6] + e * PM[q + 7] + f * PM[q + 8]; t -= 4; cy = 1; sy = 0; } // it has fallen over
  if (t === 1) {
    const a = dx * dx + dz * dz, c = px * px + pz * pz - hx * hx;
    let t0 = -INF, t1 = INF;
    if (a > 1e-9) {
      const B = px * dx + pz * dz, D = B * B - a * c; if (D <= 0) return INF;
      const q = Math.sqrt(D); t0 = (-B - q) / a; t1 = (-B + q) / a;
    } else if (c > 0) return INF;
    if (dy !== 0) {
      let u0 = (-hy - py) / dy, u1 = (hy - py) / dy; if (u0 > u1) { const w = u0; u0 = u1; u1 = w; }
      if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1;
    } else if (py > hy || py < -hy) return INF;
    return t0 > 0 && t0 < t1 ? t0 : INF;
  }
  const lx = px * cy + pz * sy, lz = -px * sy + pz * cy, ex = dx * cy + dz * sy, ez = -dx * sy + dz * cy;
  if (t === 2) {
    const ax = lx / hx, ay = py / hy, az = lz / hz, bx = ex / hx, by = dy / hy, bz = ez / hz;
    const a = bx * bx + by * by + bz * bz, B = ax * bx + ay * by + az * bz, c = ax * ax + ay * ay + az * az - 1;
    if (c < 0) return INF;
    const D = B * B - a * c; if (D <= 0) return INF;
    const q = (-B - Math.sqrt(D)) / a; return q > 0 ? q : INF;
  }
  let t0 = -INF, t1 = INF, u0: number, u1: number, w: number;
  if (ex !== 0) { u0 = (-hx - lx) / ex; u1 = (hx - lx) / ex; if (u0 > u1) { w = u0; u0 = u1; u1 = w; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; } else if (lx > hx || lx < -hx) return INF;
  if (dy !== 0) { u0 = (-hy - py) / dy; u1 = (hy - py) / dy; if (u0 > u1) { w = u0; u0 = u1; u1 = w; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; } else if (py > hy || py < -hy) return INF;
  if (ez !== 0) { u0 = (-hz - lz) / ez; u1 = (hz - lz) / ez; if (u0 > u1) { w = u0; u0 = u1; u1 = w; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; } else if (lz > hz || lz < -hz) return INF;
  if (!(t0 > 0 && t0 < t1)) return INF;
  if (t === 3) { const q = P[b + 10], a0 = lx + ex * t0 - P[b + 8], b0 = py + dy * t0 - P[b + 9], a1 = lx + ex * t1 - P[b + 8], b1 = py + dy * t1 - P[b + 9]; if (a0 * a0 + b0 * b0 < q && a1 * a1 + b1 * b1 < q) return INF; } // in and out again through the hole
  return t0;
}

/** walk the lattice from inside `cell`; true if something is hit before tMax */
function trace(cell: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tMax: number): boolean {
  let x = cell % W, z = (cell / W) | 0, c = cell;
  const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const ix = dx !== 0 ? 1 / dx : INF, iz = dz !== 0 ? 1 / dz : INF;
  let tx = dx !== 0 ? ((dx > 0 ? x + 1 : x) * CELL - ox) * ix : INF, tz = dz !== 0 ? ((dz > 0 ? z + 1 : z) * CELL - oz) * iz : INF;
  const ddx = dx !== 0 ? CELL * Math.abs(ix) : INF, ddz = dz !== 0 ? CELL * Math.abs(iz) : INF;
  if (tx < 0) tx = 0; if (tz < 0) tz = 0;
  const wsx = dx > 0 ? 1 : 3, wsz = dz > 0 ? 2 : 0;
  let ya = oy, rd = false; went = false;
  for (let guard = 0; guard < 400; guard++) {
    const xf = tx < tz, te = xf ? tx : tz, yb = oy + dy * te;
    let th = INF, side = -1;
    if (inc[c]) { // sloping: both can be hit, whether the ray goes up or down
      const g = c * 4, X = ox - x * CELL, Z = oz - z * CELL, a = dy - gra[g] * dx - gra[g + 1] * dz, b = dy - gra[g + 2] * dx - gra[g + 3] * dz;
      if (a < 0) { const t = (flo[c] + gra[g] * X + gra[g + 1] * Z - oy) / a; if (t <= te) { th = t; side = 4; } }
      if (b > 0) { const t = (cei[c] + gra[g + 2] * X + gra[g + 3] * Z - oy) / b; if (t <= te && t < th) { th = t; side = 5; } }
    } else if (dy < 0) { const t = (flo[c] - oy) / dy; if (t <= te) { th = t; side = 4; } } else if (dy > 0) { const t = (cei[c] - oy) / dy; if (t <= te) { th = t; side = 5; } }
    if (round[c] === 1) { if (!rd) { rd = true; roundHit(ox, oy, oz, dx, dy, dz); } if (rT <= te + 1e-6 && rT < th) { th = rT; side = rSide; } }
    if ((ya < yb ? ya : yb) <= occTop[c] && (ya > yb ? ya : yb) >= occBot[c]) for (let q = occStart[c], e = occStart[c + 1]; q < e; q++) {
      const t = hitPrim(occList[q], ox, oy, oz, dx, dy, dz);
      if (t < th) { th = t; side = 6; }
    }
    if (side >= 0 && th <= te + 1e-4) { if (th >= tMax) return false; if (hol && hol[c] && (side === 4 || side === 5)) return through(c, ox, oy, oz, dx, dy, dz, th, tMax); hitCell = c; hitSide = side; hitT = th; return true; }
    if (te >= tMax) return false;
    const d = xf ? wsx : wsz, b = blk[c * 4 + d];
    if (b !== 0) {
      if (b === 1) { hitCell = c; hitSide = d; hitT = te; return true; }
      let lo = elo[c * 4 + d], hi = ehi[c * 4 + d];
      if (b === 3) { const u = xf ? (oz + dz * te) / CELL - z : (ox + dx * te) / CELL - x, k = d === 1 || d === 0 ? u : 1 - u; lo += (elo2[c * 4 + d] - lo) * k; hi += (ehi2[c * 4 + d] - hi) * k; }
      if (yb < lo || yb > hi) { hitCell = c; hitSide = d; hitT = te; return true; }
    }
    ya = yb; if (xf) { x += sx; c += sx; tx += ddx; } else { z += sz; c += sz * W; tz += ddz; }
  }
  return true;
}

// --- lights
interface L2 { /** one that hangs on another storey */ far?: boolean; d: LightDef; pts: Float32Array; n: number; area: number; cell: number; r2: number; lum: number; col: V3 }
let LT: L2[] = [];
let lightCell: number[][] = [];

/** the same lamps on the storeys next to this one, if they hang close enough to an opening for their light to come through it */
function images(s: Sheet, l: LightDef[]): LightDef[] {
  const D = s.deep, o: LightDef[] = []; if (!D || !hol) return o; let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; for (let c = 0; c < hol.length; c++) if (hol[c]) { const x = c % W, z = (c / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
  for (const n of [-2, -1, 1, 2]) { const T = storeys(D.T, -n), y = (T.ty ?? 0) / 100; for (const d of l) { const x = d.x / CELL, z = d.z / CELL, off = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1)) * CELL; if (d.sun || off > (Math.abs(n) > 1 ? 0.7 : 3) || Math.abs(y) - D.high > d.range) continue; const turn = (v: V3): V3 => [rotVX(T.k, v[0], v[2]), v[1], rotVZ(T.k, v[0], v[2])]; o.push({ ...d, x: isoPX(T, x, z) * CELL, y: d.y + y, z: isoPZ(T, x, z) * CELL, u: turn(d.u), v: turn(d.v), n: turn(d.n) }); } }
  return o;
}
function setupLights(s: Sheet, m: MeshResult): void {
  LT = []; lightCell = Array.from({ length: W * H }, () => []);
  const more = images(s, m.lights); for (const d of [...m.lights, ...more]) {
    const pts: number[] = [];
    let area: number;
    if (d.kind === 0) {
      const lu = Math.hypot(...d.u) * 2, lv = Math.hypot(...d.v) * 2; area = lu * lv;
      const step = area > 6 ? Math.max(1.2, Math.sqrt(area) / 3) : 0.22, nu = Math.max(2, Math.min(5, Math.round(lu / step))), nv = Math.max(2, Math.min(5, Math.round(lv / step))); // of a ceiling that shines all over there are many pieces, each of them seen from everywhere
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = ((i + 0.5) / nu) * 2 - 1, b = ((j + 0.5) / nv) * 2 - 1;
        pts.push(d.x + d.u[0] * a + d.v[0] * b + d.n[0] * 0.02, d.y + d.u[1] * a + d.v[1] * b + d.n[1] * 0.02, d.z + d.u[2] * a + d.v[2] * b + d.n[2] * 0.02);
      }
    } else {
      area = Math.PI * d.r * d.r;
      const r = d.r * 0.8;
      for (const q of [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, -1, 0], [0, 0, -1]]) /* in this order also the four or five of them that vis() takes are the same ones when all of it is turned */ pts.push(d.x + q[0] * r, d.y + q[1] * r, d.z + q[2] * r);
    }
    const l: L2 = { far: LT.length >= m.lights.length, d, pts: new Float32Array(pts), n: pts.length / 3, area, cell: 0, r2: d.range * d.range, lum: (d.col[0] + d.col[1] + d.col[2]) / 3, col: d.col };
    const id = LT.push(l) - 1;
    const x0 = Math.max(0, Math.floor((d.x - d.range) / CELL)), x1 = Math.min(W - 1, Math.floor((d.x + d.range) / CELL));
    const z0 = Math.max(0, Math.floor((d.z - d.range) / CELL)), z1 = Math.min(H - 1, Math.floor((d.z + d.range) / CELL));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const qx = Math.max(0, Math.abs((x + 0.5) * CELL - d.x) - CELL / 2), qz = Math.max(0, Math.abs((z + 0.5) * CELL - d.z) - CELL / 2);
      if (qx * qx + qz * qz < l.r2) lightCell[z * W + x].push(id);
    }
  }
  dipLamps = []; if (dip) LT.forEach((l, i) => { if (dipped(cellAt(l.d.x, l.d.z, 0), l.d.y)) dipLamps.push(i); });
}

/** form factor of light l at a receiver, unoccluded, windowed to its range */
function form(l: L2, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const d = l.d, rx = d.x - x, ry = d.y - y, rz = d.z - z, r2 = rx * rx + ry * ry + rz * rz;
  if (r2 >= l.r2) return 0;
  const q = r2 / l.r2; let win = (1 - q * q) * (1 - q * q);
  if (d.kind === 1) {
    const r = Math.sqrt(r2), c = (rx * nx + ry * ny + rz * nz) / r;
    const cw = Math.max(0, c * 0.92 + 0.08); // a touch of wrap: bulbs are never points
    return (cw * l.area) / (Math.PI * Math.max(r2, d.r * d.r)) * win;
  }
  const front = -(rx * d.n[0] + ry * d.n[1] + rz * d.n[2]);
  if (front <= 1e-4) return 0;
  if (d.beam) { const c = (front / Math.sqrt(r2) - d.beam[1]) / (d.beam[0] - d.beam[1]); if (c <= 0) return 0; if (c < 1) win *= c * c * (3 - 2 * c); }
  if (r2 > 12 * l.area) {
    const cr = rx * nx + ry * ny + rz * nz; if (cr <= 0) return 0;
    return (l.area * cr * front) / (Math.PI * r2 * r2) * win;
  }
  let s = 0;
  const ax = d.u[0], ay = d.u[1], az = d.u[2], bx = d.v[0], by = d.v[1], bz = d.v[2];
  let px = rx - ax - bx, py = ry - ay - by, pz = rz - az - bz, pl = 1 / Math.sqrt(px * px + py * py + pz * pz + 1e-12); px *= pl; py *= pl; pz *= pl;
  const fx = px, fy = py, fz = pz;
  for (let i = 1; i <= 4; i++) {
    let vx: number, vy: number, vz: number;
    if (i === 4) { vx = fx; vy = fy; vz = fz; } else {
      const a = i === 1 || i === 2 ? 1 : -1, b = i >= 2 ? 1 : -1;
      vx = rx + ax * a + bx * b; vy = ry + ay * a + by * b; vz = rz + az * a + bz * b;
      const l1 = 1 / Math.sqrt(vx * vx + vy * vy + vz * vz + 1e-12); vx *= l1; vy *= l1; vz *= l1;
    }
    const cx = py * vz - pz * vy, cy = pz * vx - px * vz, cz = px * vy - py * vx, cl = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (cl > 1e-9) {
      let dt = px * vx + py * vy + pz * vz; if (dt > 1) dt = 1; else if (dt < -1) dt = -1;
      s += (Math.acos(dt) / cl) * (cx * nx + cy * ny + cz * nz);
    }
    px = vx; py = vy; pz = vz;
  }
  s = -s / (2 * Math.PI);
  return s > 0 ? s * win : 0;
}

/** visible fraction of light l from a point. Far lights are small on the hemisphere and need fewer samples. */
function vis(l: L2, cell: number, x: number, y: number, z: number, cap = 99): number {
  const n = l.n, p = l.pts, qx = l.d.x - x, qy = l.d.y - y, qz = l.d.z - z, r2 = qx * qx + qy * qy + qz * qz;
  let want = r2 > 25 * l.area ? 4 : r2 > 9 * l.area ? 8 : l.d.flick === FILM ? Math.min(n, 9) /* there are several of them side by side */ : n; if (want > cap) want = cap;
  const st = want < n ? n / want : 1; let k = 0, t = 0;
  for (let i = st > 1 ? st * 0.5 : 0; i < n; i += st) {
    const j = (i | 0) * 3, dx = p[j] - x, dy = p[j + 1] - y, dz = p[j + 2] - z, r = Math.sqrt(dx * dx + dy * dy + dz * dz); t++;
    if (!trace(cell, x, y, z, dx / r, dy / r, dz / r, r - 0.012)) k++;
  }
  return k / t;
}
// --- the sun. It comes in through panes and nowhere else: most of them are in a ceiling, n says which way they face. u, v: along their sides, eu, ev: half as long as those
interface Pane { x: number; y: number; z: number; ex: number; ez: number; n: V3; u: V3; v: V3; eu: number; ev: number; d: V3; col: V3; nu: number; nv: number }
let PN: Pane[] = [], sunCell: number[][] = [];
function setupSun(m: MeshResult): void {
  PN = []; sunCell = []; for (const l of m.lights) {
    if (!l.sun) continue; const d = l.sun.d, eu = Math.hypot(...l.u), ev = Math.hypot(...l.v), p: Pane = { x: l.x + l.n[0] * 0.01, y: l.y + l.n[1] * 0.01, z: l.z + l.n[2] * 0.01, ex: Math.abs(l.u[0]) + Math.abs(l.v[0]), ez: Math.abs(l.u[2]) + Math.abs(l.v[2]), n: l.n, u: [l.u[0] / eu, l.u[1] / eu, l.u[2] / eu], v: [l.v[0] / ev, l.v[1] / ev, l.v[2] / ev], eu, ev, d, col: l.sun.col, nu: l.sun.nu, nv: l.sun.nv }, id = PN.push(p) - 1; if (!sunCell.length) sunCell = Array.from({ length: W * H }, () => []);
    const deep = 13 / d[1], sx = -d[0] * deep, sz = -d[2] * deep, a = Math.max(0, Math.floor((p.x - p.ex + Math.min(0, sx)) / CELL)), b = Math.min(W - 1, Math.floor((p.x + p.ex + Math.max(0, sx)) / CELL)), e = Math.max(0, Math.floor((p.z - p.ez + Math.min(0, sz)) / CELL)), f = Math.min(H - 1, Math.floor((p.z + p.ez + Math.max(0, sz)) / CELL));
    for (let z = e; z <= f; z++) for (let x = a; x <= b; x++) { // the beam is a slanted box: leave out what it passes by
      const cx = (x + 0.5) * CELL - p.x, cz = (z + 0.5) * CELL - p.z, g = Math.hypot(sx, sz) || 1, across = Math.abs(cx * (sz / g) - cz * (sx / g)); if (across < Math.hypot(p.ex, p.ez) + CELL) sunCell[z * W + x].push(id);
    }
  }
}
let sunPane = 0; // the pane most of the last sample came through
const SO = new Float32Array(3), AX = [1, 0, 0], AY = [0, 1, 0], AZ = [0, 0, 1];
/** how much of the sun arrives here, averaged over a patch spanned by a and b (four samples). False: none at all */
function sunAt(cell: number, x: number, y: number, z: number, n: ArrayLike<number>, a: ArrayLike<number> | null = null, b: ArrayLike<number> | null = null, ka = 0, kb = 0, bars = true): boolean {
  SO[0] = SO[1] = SO[2] = 0; const l = PN.length ? sunCell[cell] : null; if (!l || !l.length) return false; let any = false, most = 0;
  for (const i of l) {
    const p = PN[i], d = p.d, cos = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (cos <= 0.01) continue; let k = 0; const m = a ? 4 : 1;
    for (let q = 0; q < m; q++) {
      const u = a ? (q & 1 ? ka : -ka) : 0, v = b ? (q & 2 ? kb : -kb) : 0, px = x + (a ? a[0] * u : 0) + (b ? b[0] * v : 0), py = y + (a ? a[1] * u : 0) + (b ? b[1] * v : 0), pz = z + (a ? a[2] * u : 0) + (b ? b[2] * v : 0);
      const rx = p.x - px, ry = p.y - py, rz = p.z - pz, t = (rx * p.n[0] + ry * p.n[1] + rz * p.n[2]) / (d[0] * p.n[0] + d[1] * p.n[1] + d[2] * p.n[2]); if (t <= 0.02) continue; const X = d[0] * t - rx, Y = d[1] * t - ry, Z = d[2] * t - rz, A = X * p.u[0] + Y * p.u[1] + Z * p.u[2], C = X * p.v[0] + Y * p.v[1] + Z * p.v[2]; if (A > p.eu || A < -p.eu || C > p.ev || C < -p.ev) continue;
      if (bars) { const bx = ((A / p.eu + 1) / 2) * p.nu, bz = ((C / p.ev + 1) / 2) * p.nv; if (Math.abs(bx - Math.round(bx)) * p.eu * 2 < 0.04 * p.nu || Math.abs(bz - Math.round(bz)) * p.ev * 2 < 0.04 * p.nv) continue; }
      if (!trace(cell, px, py, pz, d[0], d[1], d[2], t - 0.03)) k++;
    }
    if (k) { any = true; const w = (k / m) * cos; if (w > most) { most = w; sunPane = i; } SO[0] += p.col[0] * w; SO[1] += p.col[1] * w; SO[2] += p.col[2] * w; }
  }
  return any;
}

// --- what the sun falls on is small, and far brighter than anything around it. Rays would find it too rarely and leave the ceiling
// mottled, so every such patch of light is a lamp in its own right, and rays do not count what it gives twice
interface Spot { x: number; y: number; z: number; n: V3; /** light given off x area / pi */ e: V3; lum: number; a: number; /** its parts: x y z, share of the light, area / pi */ q: Float32Array; m: number }
let SPOT: Spot[] = [], spotCell: number[][] = [], spotAt = new Int32Array(0), spotNo = 0;
const SFAR = 17, SW = new Float32Array(400), SB = new Float32Array(18);
/** light on a point by way of them: facing n (three numbers in SB), or for n = null all six ways (a cube of 18). The ones that were looked at are marked in spotAt */
function spots(cell: number, x: number, y: number, z: number, n: V3 | null): void {
  spotNo++; SB.fill(0); const l = spotCell[cell]; let sum = 0; const m = Math.min(400, l.length);
  for (let i = 0; i < m; i++) { const s = SPOT[l[i]], dx = s.x - x, dy = s.y - y, dz = s.z - z, r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2) || 1e-6, cs = -(s.n[0] * dx + s.n[1] * dy + s.n[2] * dz) / r, cp = n ? (n[0] * dx + n[1] * dy + n[2] * dz) / r : 1, near = r2 < s.a * 12; SW[i] = near ? s.lum * Math.max(0.15, cs) * Math.max(n ? 0.15 : 1, cp) / (r2 + s.a) : cs > 0 && cp > 0 ? (s.lum * cs * cp) / (r2 + s.a) : 0; sum += SW[i]; }
  if (sum <= 0) return;
  for (let i = 0; i < m; i++) {
    if (SW[i] < sum * 0.025) continue; const s = SPOT[l[i]], q = s.q, near = (s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2 < s.a * 12, want = Math.min(s.m, SW[i] > sum * 0.1 ? 4 : 2); spotAt[l[i]] = spotNo;
    let v = 0; for (let k = 0; k < want; k++) { const j = Math.floor(((k + 0.5) * s.m) / want) * 5, dx = q[j] + s.n[0] * 0.02 - x, dy = q[j + 1] + s.n[1] * 0.02 - y, dz = q[j + 2] + s.n[2] * 0.02 - z, r = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (r < 0.05 || !trace(cell, x, y, z, dx / r, dy / r, dz / r, r - 0.03)) v++; } if (!v) continue; v /= want;
    for (let k = 0; k < (near ? s.m : 1); k++) {
      const j = k * 5, dx = (near ? q[j] : s.x) - x, dy = (near ? q[j + 1] : s.y) - y, dz = (near ? q[j + 2] : s.z) - z, r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2) || 1e-6, cs = -(s.n[0] * dx + s.n[1] * dy + s.n[2] * dz) / r; if (cs <= 0) continue; const w = (v * cs * (near ? q[j + 3] : 1)) / (r2 + (near ? q[j + 4] : s.a));
      if (n) { const cp = (n[0] * dx + n[1] * dy + n[2] * dz) / r; if (cp > 0) { SB[0] += s.e[0] * w * cp; SB[1] += s.e[1] * w * cp; SB[2] += s.e[2] * w * cp; } }
      else for (let f = 0; f < 6; f++) { const cp = ((f < 2 ? dx : f < 4 ? dy : dz) * (f & 1 ? -1 : 1)) / r; if (cp > 0) { SB[f * 3] += s.e[0] * w * cp; SB[f * 3 + 1] += s.e[1] * w * cp; SB[f * 3 + 2] += s.e[2] * w * cp; } }
    }
  }
}

/** occluders within reach of each light, as spheres: x y z r */
let lightOcc: Float32Array[] = [];
function setupBeams(m: MeshResult): void {
  lightOcc = LT.map((l) => { const o: number[] = []; if (l.far) return new Float32Array(0); if (RUP && Math.hypot(RX - l.d.x, RZ - l.d.z) < l.d.range + 3) o.push(RX, (RIM - 0.6) / 2, RZ, Math.hypot(TREAD, (RIM + 0.6) / 2)); for (const q of m.occ) { const r = Math.hypot(q.hx, q.hy, q.hz), dx = q.x - l.d.x, dz = q.z - l.d.z; if (Math.hypot(dx, dz) - r < l.d.range) o.push(q.x, q.y, q.z, r); } return new Float32Array(o); });
}
/** could anything free-standing sit between a face (sphere x,y,z,rf) and light li? */
function beam(li: number, x: number, y: number, z: number, rf: number): boolean {
  const l = LT[li]; if (l.far) return true; const o = lightOcc[li], dx = l.d.x - x, dy = l.d.y - y, dz = l.d.z - z, dd = dx * dx + dy * dy + dz * dz || 1, rl = l.d.kind ? l.d.r : Math.sqrt(l.area) * 0.75;
  for (let i = 0; i < o.length; i += 4) {
    const px = o[i] - x, py = o[i + 1] - y, pz = o[i + 2] - z; let t = (px * dx + py * dy + pz * dz) / dd; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t, R = o[i + 3] + rf + (rl - rf) * t; if (ex * ex + ey * ey + ez * ez < R * R) return true;
  }
  return false;
}

const cellAt = (x: number, z: number, fallback: number): number => {
  const a = Math.floor(x / CELL), b = Math.floor(z / CELL);
  if (a < 0 || b < 0 || a >= W || b >= H) return fallback;
  return b * W + a;
};

// cosine-weighted hemisphere sets for the six axis normals, symmetric under quarter turns about y
const HN = 48;
const hemi: Float32Array[] = [];
const sphereDirs: Float32Array = new Float32Array(56 * 3);
{
  const base: V3[] = [];
  for (let i = 0; i < HN / 4; i++) {
    const u = (i + 0.5) / (HN / 4), r = Math.sqrt(u), th = (i * 2.399963) % (Math.PI / 2);
    for (let q = 0; q < 4; q++) base.push([r * Math.cos(th + (q * Math.PI) / 2), Math.sqrt(1 - u), r * Math.sin(th + (q * Math.PI) / 2)]);
  }
  const mk = (f: (d: V3) => V3) => { const a = new Float32Array(HN * 3); base.forEach((d, i) => a.set(f(d), i * 3)); hemi.push(a); };
  // index: 0..3 normals pointing N,E,S,W ; 4 up ; 5 down
  mk(([a, b, c]) => [a, c, -b]); mk(([a, b, c]) => [b, c, a]); mk(([a, b, c]) => [-a, c, b]); mk(([a, b, c]) => [-b, c, -a]);
  mk((d) => d); mk(([a, b, c]) => [a, -b, c]);
  const n = 14; // four of each, a quarter turn apart
  for (let i = 0; i < n * 4; i++) {
    const y = 1 - (2 * ((i >> 2) + 0.5)) / n, r = Math.sqrt(1 - y * y), a = (((i >> 2) * 2.399963) % (Math.PI / 2)) + ((i & 3) * Math.PI) / 2;
    sphereDirs.set([r * Math.cos(a), y, r * Math.sin(a)], i * 3);
  }
}
const nIndex = (n: V3): number => (n[1] > 0.5 ? 4 : n[1] < -0.5 ? 5 : n[2] < -0.5 ? 0 : n[0] > 0.5 ? 1 : n[2] > 0.5 ? 2 : 3);

let dirL = new Float32Array(1 << 18);
const process_debug = (): boolean => (globalThis as unknown as { BAKE_DEBUG?: boolean }).BAKE_DEBUG === true;
export interface BakeResult { data: Float32Array; h: number; avg: V3; ms: number; cellLight: Float32Array; /** what can be seen of this place through the ways into its shafts, see world/belt.ts */ belt?: Float32Array }

/** does another step rise behind step i of the stair in cell c? */
function backed(s: Sheet, c: number, i: number): boolean { const t = s.tilt[c], d = slopeDir(t); if (i < slopeSteps(t) - 1) return true; const u = s.tilt[c + DX[d] + DZ[d] * s.w]; return !!u && slopeDir(u) === d && slopeSteps(u) > 0 && slopeRise(u) > 0; }
/** what the inside of the round shaft gives back, wherever that is */
const SHAFT: V3 = [0.066, 0.064, 0.056];
/** a lamp that adds less than this share to the light on a face has its shadow worked out at the corners only */
const FAINT = 0.06;
export function bake(s: Sheet, m: MeshResult, faint = FAINT): BakeResult {
  const t0 = Date.now(), tMark = [t0];
  setupScene(s, m); setupLights(s, m); const film = LT.some((l) => l.d.flick === FILM), sense = !film && LT.some((l) => l.d.flick === SENSE), shows = film || sense, over = film || LT.some((l) => l.d.up); setupBeams(m); setupSun(m);
  const n = W * H, SL = 32, area = new Map(s.rooms.map((r) => [r.id, r.biome])), moods = new Map(s.rooms.map((r) => [r.id, moodOf(r)])), home = homes(s);
  /** the surface of that pool from below: a patch like any other, only that nothing makes it any brighter */ const SURF = n * SL;
  const irr = new Float32Array(n * SL * 3), rad = new Float32Array((n * SL + 1) * 3), alb = new Float32Array(n * 6 * 3), radF = new Float32Array(shows ? n * SL + 1 : 1), front = new Float32Array(shows ? n : 1); rad.set(SHEEN, SURF * 3);
  for (let c = 0; c < n; c++) {
    if (!s.open[c]) continue;
    const dye = s.dye[c], wa = bounce(s.wMat[c], dye);
    for (let d = 0; d < 4; d++) alb.set(wa, (c * 6 + d) * 3);
    const fa = bounce(s.fMat[c], dye); if (s.wet[c]) { const mood = moods.get(s.room[c]), own = dip && dip[c], w = own ? CLEAR : mood?.water ?? BIOMES[area.get(s.room[c]) ?? POOLS].water ?? CLEAR, deep = own ? 0.6 : (WATER - s.floorH[c]) * (mood ? 0.006 : 0.016); for (let k = 0; k < 3; k++) fa[k] *= Math.exp(-w[k] * deep); } alb.set(fa, (c * 6 + 4) * 3); /* light that has been through the water */ alb.set(bounce(s.cMat[c], dye), (c * 6 + 5) * 3);
  }
  // --- patches: floor 0-3, ceiling 4-7, wall d: 8+d*6+row*2+col
  const patchOf = (c: number, side: number, x: number, y: number, z: number): number => {
    if (side === 7 || inside(c, y)) return c * SL + 8;
    const fx = x / CELL - (c % W), fz = z / CELL - ((c / W) | 0);
    if (side >= 4) return c * SL + (side === 4 ? 0 : 4) + (fx > 0.5 ? 1 : 0) + (fz > 0.5 ? 2 : 0);
    const u = side === 0 ? fx : side === 1 ? fz : side === 2 ? 1 - fx : 1 - fz;
    const f = fAt(c, x, z); let r = Math.floor(((y - f) / (wallTop(c, x, z) - f)) * 3); r = r < 0 ? 0 : r > 2 ? 2 : r;
    return c * SL + 8 + side * 6 + r * 2 + (u > 0.5 ? 1 : 0);
  };
  /** the patch the last ray has ended on */
  const met = (x: number, y: number, z: number, dx: number, dy: number, dz: number): number => (went ? patchOf(hitCell, hitSide, hitX, hitY, hitZ) : patchOf(hitCell, hitSide, x + dx * hitT, y + dy * hitT, z + dz * hitT));
  /** and when that was a thing: what is on the floor right there. What stands in a room is about as bright as that */
  const floorBy = (x: number, y: number, z: number, dx: number, dy: number, dz: number): number => (went ? patchOf(hitCell, 4, hitX, hitY, hitZ) : patchOf(hitCell, 4, x + dx * hitT, y + dy * hitT, z + dz * hitT));
  const pidx: number[] = [], ppos: number[] = [], pn: number[] = [], pcell: number[] = [];
  const IN = HALF + 0.03;
  for (let c = 0; c < n; c++) {
    if (!s.open[c] || (home && home[c] !== c)) continue;
    const X = (c % W) * CELL, Z = ((c / W) | 0) * CELL;
    for (let q = 0; q < 4; q++) {
      const x = X + (q & 1 ? 0.75 : 0.25) * CELL, z = Z + (q & 2 ? 0.75 : 0.25) * CELL; let x1 = x, z1 = z, some = true; if (round[c]) { const r = Math.hypot(x - RX, z - RZ), k = Math.max(1, (HOLE + 0.05) / r); x1 = RX + (x - RX) * k; z1 = RZ + (z - RZ) * k; some = cellAt(x1, z1, -1) === c; } // what the hole has left of the slab
      if (!round[c] || RUP) { pidx.push(c * SL + q); ppos.push(x, fAt(c, x, z) + 0.01, z); pn.push(4); pcell.push(c); } else if (some) { pidx.push(c * SL + q); ppos.push(x1, RIM + 0.01, z1); pn.push(4); pcell.push(c); }
      if (!round[c] || !RUP) { pidx.push(c * SL + 4 + q); ppos.push(x, cAt(c, x, z) - 0.01, z); pn.push(5); pcell.push(c); } else if (some) { pidx.push(c * SL + 4 + q); ppos.push(x1, RIM - 0.01, z1); pn.push(5); pcell.push(c); }
    }
    if (round[c]) { rad.set(SHAFT, (c * SL + 8) * 3); continue; }
    for (let d = 0; d < 4; d++) {
      if (blk[c * 4 + d] === 0) continue;
      for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) {
        const u = q ? 0.75 : 0.25;
        const x = d === 0 ? X + u * CELL : d === 1 ? X + CELL - IN : d === 2 ? X + (1 - u) * CELL : X + IN;
        const z = d === 0 ? Z + IN : d === 1 ? Z + u * CELL : d === 2 ? Z + CELL - IN : Z + (1 - u) * CELL;
        const y0 = fAt(c, x, z), y = y0 + ((r + 0.5) / 3) * (wallTop(c, x, z) - y0);
        pidx.push(c * SL + 8 + d * 6 + r * 2 + q); ppos.push(x, y, z); pn.push((d + 2) & 3); pcell.push(c);
      }
    }
  }
  const NN: V3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  const np = pidx.length, PR = HN;
  const hits = new Int32Array(np * PR), glows = new Map<number, number[]>();
  const direct = new Float32Array(np * 3), directF = new Float32Array(shows ? np : 0);
  const matOf = (p: number) => { const q = p % SL, c = (p / SL) | 0; return (c * 6 + (q < 4 ? 4 : q < 8 ? 5 : ((q - 8) / 6) | 0)) * 3; };
  for (let i = 0; i < np; i++) {
    const c = pcell[i], x = ppos[i * 3], y = ppos[i * 3 + 1], z = ppos[i * 3 + 2], N = NN[pn[i]];
    for (const li of lamps(c, y)) {
      const l = LT[li], f = form(l, x, y, z, N[0], N[1], N[2]); if (f < 2e-5) continue;
      const v = vis(l, c, x, y, z) * f; if (l.d.flick === FILM || l.d.flick === SENSE) { directF[i] += v * l.lum; continue; }
      direct[i * 3] += v * l.col[0]; direct[i * 3 + 1] += v * l.col[1]; direct[i * 3 + 2] += v * l.col[2];
    }
    if (sunAt(c, x, y, z, N, N[1] ? AX : N[0] ? AZ : AX, N[1] ? AZ : AY, 0.15, 0.15)) { direct[i * 3] += SO[0]; direct[i * 3 + 1] += SO[1]; direct[i * 3 + 2] += SO[2]; const k = sunPane * 6 + pn[i], g = glows.get(k), a = matOf(pidx[i]), o = [i, SO[0] * alb[a], SO[1] * alb[a + 1], SO[2] * alb[a + 2]]; if (g) g.push(...o); else glows.set(k, o); }
    const D = hemi[pn[i]], low = dipped(c, y);
    for (let q = 0; q < PR; q++) {
      const dx = D[q * 3], dy = D[q * 3 + 1], dz = D[q * 3 + 2];
      let h = -1;
      if (trace(c, x, y, z, dx, dy, dz, 60)) h = hitSide === 6 && !inside(hitCell, y + dy * hitT) ? -2 - floorBy(x, y, z, dx, dy, dz) : met(x, y, z, dx, dy, dz); if (low && dy > 0 && (h === -1 || y + dy * hitT > 0)) h = SURF;
      hits[i * PR + q] = h;
    }
  }
  for (let b = 0; b < 6; b++) {
    for (let i = 0; i < np; i++) {
      let r = 0, g = 0, bl = 0;
      if (b > 0) {
        for (let q = 0; q < PR; q++) {
          const h = hits[i * PR + q]; if (h === -1) continue;
          if (h < 0) { const k = (-2 - h) * 3; r += rad[k] * 0.8; g += rad[k + 1] * 0.8; bl += rad[k + 2] * 0.8; continue; }
          r += rad[h * 3]; g += rad[h * 3 + 1]; bl += rad[h * 3 + 2];
        }
      }
      const k = pidx[i] * 3;
      irr[k] = direct[i * 3] + r / PR; irr[k + 1] = direct[i * 3 + 1] + g / PR; irr[k + 2] = direct[i * 3 + 2] + bl / PR;
    }
    for (let i = 0; i < np; i++) { const k = pidx[i] * 3, a = matOf(pidx[i]); rad[k] = irr[k] * alb[a]; rad[k + 1] = irr[k + 1] * alb[a + 1]; rad[k + 2] = irr[k + 2] * alb[a + 2]; }
    if (home) for (let c = 0; c < n; c++) if (home[c] !== c) rad.copyWithin(c * SL * 3, home[c] * SL * 3, (home[c] + 1) * SL * 3);
  }
  if (shows) { // the same once more for the film. Seats have their faces to it, and what they give back is not what the floor under them does
    const now = new Float32Array(np); if (film) for (let c = 0; c < n; c++) { if (!s.open[c] || !(occTop[c] > flo[c]) || (home && home[c] !== c)) continue; const x = ((c % W) + 0.5) * CELL, z = (((c / W) | 0) + 0.5) * CELL, y = Math.min(occTop[c], flo[c] + 1.2) + 0.05; for (const li of lightCell[c]) { const l = LT[li]; if (l.d.flick !== FILM) continue; const dx = l.d.x - x, dy = l.d.y - y, dz = l.d.z - z, r = Math.hypot(dx, dy, dz) || 1; front[c] += form(l, x, y, z, dx / r, dy / r, dz / r) * vis(l, c, x, y, z, 5) * l.lum * 0.06; } } if (home) for (let c = 0; c < n; c++) front[c] = front[home[c]];
    for (let b = 0; b < 5; b++) {
      for (let i = 0; i < np; i++) { let r = 0; if (b) for (let q = 0; q < PR; q++) { const h = hits[i * PR + q]; if (h !== -1) r += h >= 0 ? radF[h] : film ? front[((-2 - h) / SL) | 0] : radF[-2 - h] * 0.8; } now[i] = directF[i] + r / PR; }
      for (let i = 0; i < np; i++) { const a = matOf(pidx[i]); radF[pidx[i]] = (now[i] * (alb[a] + alb[a + 1] + alb[a + 2])) / 3; }
      if (home) for (let c = 0; c < n; c++) if (home[c] !== c) radF.copyWithin(c * SL, home[c] * SL, (home[c] + 1) * SL);
    }
  }

  // the patches of sunlight, one for every pane and every way they face
  const glow = new Float32Array(glows.size ? n * SL * 3 : 0), spotId = new Int32Array(glows.size ? n * SL : 0), sunny = glows.size > 0; SPOT = [];
  for (const l of glows.values()) {
    const m = l.length / 4, q = new Float32Array(m * 5), e: V3 = [0, 0, 0], at: V3 = [0, 0, 0]; let a = 0, lum = 0; const one: [number, number][] = [];
    for (let j = 0; j < m; j++) { const i = l[j * 4], k = pidx[i], c = pcell[i], A = (pn[i] > 3 ? 0.36 : (0.6 * (cei[c] - flo[c])) / 3) / Math.PI, L = (l[j * 4 + 1] + l[j * 4 + 2] + l[j * 4 + 3]) * A; for (let t = 0; t < 3; t++) { const v = l[j * 4 + 1 + t]; glow[k * 3 + t] = v; e[t] += v * A; at[t] += ppos[i * 3 + t] * L; } a += A; lum += L; one.push([L, A]); spotId[k] = SPOT.length + 1; q.set([ppos[i * 3], ppos[i * 3 + 1], ppos[i * 3 + 2], 0, A], j * 5); }
    if (!(lum > 0)) continue; one.forEach(([L], j) => (q[j * 5 + 3] = L / lum)); SPOT.push({ x: at[0] / lum, y: at[1] / lum, z: at[2] / lum, n: NN[pn[l[0]]], e, lum: lum / 3, a, q, m });
  }
  if (home && sunny) { // the same nine times over
    const base = SPOT, K = base.length, t = s.tile!; SPOT = []; for (let j = 0; j < 9; j++) { const ox = (((j % 3) - 1) * t.w) * CELL, oz = ((((j / 3) | 0) - 1) * t.h) * CELL; for (const b of base) { const q = b.q.slice(); for (let i = 0; i < b.m; i++) { q[i * 5] += ox; q[i * 5 + 2] += oz; } SPOT.push({ ...b, x: b.x + ox, z: b.z + oz, q }); } }
    for (let c = 0; c < n; c++) { const h = home[c]; if (!s.open[c]) continue; const u = Math.floor(((c % W) - t.x) / t.w) + 1, w = Math.floor((((c / W) | 0) - t.z) / t.h) + 1, j = u < 0 || w < 0 || u > 2 || w > 2 ? -1 : u + w * 3; /* further away than that the sun on the floor is light like any other */ if (h !== c) glow.copyWithin(c * SL * 3, h * SL * 3, (h + 1) * SL * 3); for (let k = 0; k < SL; k++) { const v = spotId[h * SL + k]; if (h !== c) spotId[c * SL + k] = v && j >= 0 ? v + j * K : 0; } }
    for (let c = 0; c < n; c++) if (home[c] === c) for (let k = 0; k < SL; k++) if (spotId[c * SL + k]) spotId[c * SL + k] += 4 * K;
  }
  spotAt = new Int32Array(SPOT.length); spotNo = 0; spotCell = []; if (sunny) for (let c = 0; c < n; c++) { const x = ((c % W) + 0.5) * CELL, z = (((c / W) | 0) + 0.5) * CELL, l: number[] = []; if (s.open[c] && (!home || home[c] === c)) SPOT.forEach((q, i) => { if ((q.x - x) ** 2 + (q.z - z) ** 2 < SFAR * SFAR) l.push(i); }); spotCell.push(l); }
  /** what a ray brings back from patch k, unless its sunlight has been counted already */
  const RB = new Float32Array(4), back = (k: number, f: number): void => { const o = k * 3; if (shows) RB[3] = f === 1 ? radF[k] : film ? front[(k / SL) | 0] : radF[k] * f; /* less than one: something is standing there */ RB[0] = rad[o]; RB[1] = rad[o + 1]; RB[2] = rad[o + 2]; if (sunny && spotId[k] && spotAt[spotId[k] - 1] === spotNo) { RB[0] = Math.max(0, RB[0] - glow[o]); RB[1] = Math.max(0, RB[1] - glow[o + 1]); RB[2] = Math.max(0, RB[2] - glow[o + 2]); } if (f !== 1) { RB[0] *= f; RB[1] *= f; RB[2] *= f; } };

  tMark.push(Date.now());
  // --- final gather into pages
  const data = new Float32Array(ATLAS_W * m.atlasH * 4);
  const known = new Map<number, number>(); let pool = new Float32Array(1 << 16), pools = 0; // neighbouring faces meet in the same points
  const gather = (c: number, x: number, y: number, z: number, ni: number, out: Float32Array, o: number) => {
    const key = ((Math.round(x * 100) * 16384 + Math.round(z * 100)) * 32768 + Math.round(y * 100) + 8192) * 6 + ni, k0 = known.get(key); if (k0 !== undefined) { out[o] = pool[k0]; out[o + 1] = pool[k0 + 1]; out[o + 2] = pool[k0 + 2]; out[o + 3] = pool[k0 + 3]; return; }
    const D = hemi[ni], low = dipped(c, y); let r = 0, g = 0, b = 0, m = 0; if (sunny) { if (spotCell[c].length) { spots(c, x, y, z, NN[ni]); r = SB[0] * HN; g = SB[1] * HN; b = SB[2] * HN; } else spotNo++; }
    for (let q = 0; q < HN; q++) {
      const dx = D[q * 3], dy = D[q * 3 + 1], dz = D[q * 3 + 2];
      const some = trace(c, x, y, z, dx, dy, dz, 60); if (low && dy > 0 && (!some || y + dy * hitT > 0)) back(SURF, 1); else if (!some) continue;
      else if (hitSide === 6 && !inside(hitCell, y + dy * hitT)) back(floorBy(x, y, z, dx, dy, dz), 0.6); else back(met(x, y, z, dx, dy, dz), 1);
      r += RB[0]; g += RB[1]; b += RB[2]; m += RB[3];
    }
    out[o] = r / HN; out[o + 1] = g / HN; out[o + 2] = b / HN; out[o + 3] = m / HN;
    if (pools + 4 > pool.length) { const p2 = new Float32Array(pool.length * 2); p2.set(pool); pool = p2; } pool[pools] = out[o]; pool[pools + 1] = out[o + 1]; pool[pools + 2] = out[o + 2]; pool[pools + 3] = out[o + 3]; known.set(key, pools); pools += 4;
  };
  const coarse = new Float32Array(9 * 64 * 4);
  const at = (f: Face, a: number, b: number, q: Float32Array) => {
    const lu = Math.hypot(f.u[0], f.u[1], f.u[2]); let u = a * lu; if (u < f.iu0) u = f.iu0; if (u > lu - f.iu1) u = lu - f.iu1; u /= lu;
    /** what is as high as this at one end is something else at the other, and may be nothing at all at the first */ const lv = f.w ? Math.abs(f.v[1] + f.w[1] * u) : Math.hypot(f.v[0], f.v[1], f.v[2]);
    let v = b * lv; if (v < f.iv0) v = f.iv0; if (v > lv - f.iv1) v = lv - f.iv1; v = f.w && lv <= f.iv0 + f.iv1 ? 0.5 : v / lv;
    q[0] = f.o[0] + f.u[0] * u + f.v[0] * v + f.n[0] * 0.012; q[1] = f.o[1] + f.u[1] * u + f.v[1] * v + f.n[1] * 0.012; q[2] = f.o[2] + f.u[2] * u + f.v[2] * v + f.n[2] * 0.012; if (f.w) q[1] += f.w[1] * u * v;
  };
  /** the cell a face looks into at the point q. A step faces the one below it, but never one to its side */
  const into = (f: Face, k: number, planar: boolean, q: Float32Array): number => { if (planar) return f.cell; if (k < K_TREAD || k >= K_ZIG) return cellAt(q[0], q[2], f.cell); const d = f.key & 3, x = (f.cell % W) * CELL + CELL / 2, z = ((f.cell / W) | 0) * CELL + CELL / 2, a = (q[0] - x) * DX[d] + (q[2] - z) * DZ[d]; return a < -CELL / 2 ? f.cell - DX[d] - DZ[d] * W : f.cell; };
  const q = new Float32Array(3), v5 = [0, 0, 0, 0, 0];
  for (const f of m.faces) {
    const ni = nIndex(f.n), k0 = (f.key / 4) | 0, planar = k0 === K_FLOOR || k0 === K_CEIL || (k0 >= K_TREAD && k0 < K_FRONT);
    const cu = f.nu > 2 ? 4 : 2, cv = f.nv > 2 ? Math.max(2, Math.min(7, ((f.nv + 2) / 3 + 1) | 0)) : 2;
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) {
      at(f, i / (cu - 1), j / (cv - 1), q);
      const c = into(f, k0, planar, q);
      gather(s.open[c] ? c : f.cell, q[0], q[1], q[2], ni, coarse, (j * cu + i) * 4);
    }
    if (k0 === K_CEIL) for (let i = 0; i < cu * cv * 4; i++) coarse[i] *= (i & 3) === 3 && film ? 1 : 1.4; // no lamp keeps all of its light off the ceiling it hangs from
    // candidate lights + quick visibility class
    const cand: number[] = [], cls: number[] = [], seen5: number[] = [], gain: number[] = []; let sum = 0;
    if (k0 !== K_CEIL || over) {
      at(f, 0.5, 0.5, q);
      const mc = into(f, k0, planar, q), fx = q[0], fy = q[1], fz = q[2], fr = 0.5 * Math.hypot(Math.hypot(f.u[0], f.u[1], f.u[2]), Math.hypot(f.v[0], f.v[1], f.v[2]));
      for (const li of lamps(mc, fy)) {
        const l = LT[li]; if (k0 === K_CEIL && l.d.flick !== FILM && !l.d.up) continue;
        if (l.d.kind === 0 && ni === 5 && l.d.n[1] < -0.9) continue;
        const ex = l.d.x - fx, ey = l.d.y - fy, ez = l.d.z - fz; if ((ex * f.n[0] + ey * f.n[1] + ez * f.n[2]) + Math.sqrt(l.area) < 0) continue;
        const nr = beam(li, fx, fy, fz, fr); let any = 0, all = 1, top = 0, lit = 0;
        for (let t = 0; t < 5; t++) {
          at(f, t === 4 ? 0.5 : t & 1, t === 4 ? 0.5 : t >> 1, q);
          const c = into(f, k0, planar, q);
          const v = vis(l, s.open[c] ? c : f.cell, q[0], q[1], q[2]), w = form(l, q[0], q[1], q[2], f.n[0], f.n[1], f.n[2]) * l.lum;
          v5[t] = v; if (w > top) top = w; lit += w * v; if (v > 0) any = 1; if (v < 1) all = 0;
        }
        if (!any && !nr) continue;
        cand.push(li); cls.push(all && !nr ? 1 : 0); gain.push(top); sum += lit / 5; seen5.push(v5[0], v5[1], v5[2], v5[3], v5[4]);
      }
      for (let e = 0; e < cand.length; e++) if (!cls[e] && gain[e] < sum * faint) cls[e] = 2;
    }
    const N = f.n, lv0 = Math.hypot(f.v[0], f.v[1], f.v[2]), dark = k0 >= K_FRONT && k0 < K_LIP ? 1 : k0 >= K_TREAD && k0 < K_EDGE && backed(s, f.cell, k0 - K_TREAD) ? 2 : 0; // at its lower or at its far end
    for (let j = 0; j < f.nv; j++) for (let i = 0; i < f.nu; i++) {
      const a = i / (f.nu - 1), b = j / (f.nv - 1), ca = a * (cu - 1), cb = b * (cv - 1);
      const i0 = Math.min(cu - 2, Math.floor(ca)), j0 = Math.min(cv - 2, Math.floor(cb)), fa = ca - i0, fb = cb - j0;
      let r = 0, g = 0, bl = 0, fl = 0;
      const p00 = (j0 * cu + i0) * 4, p10 = p00 + 4, p01 = p00 + cu * 4, p11 = p01 + 4;
      const w00 = (1 - fa) * (1 - fb), w10 = fa * (1 - fb), w01 = (1 - fa) * fb, w11 = fa * fb;
      r = coarse[p00] * w00 + coarse[p10] * w10 + coarse[p01] * w01 + coarse[p11] * w11;
      g = coarse[p00 + 1] * w00 + coarse[p10 + 1] * w10 + coarse[p01 + 1] * w01 + coarse[p11 + 1] * w11;
      bl = coarse[p00 + 2] * w00 + coarse[p10 + 2] * w10 + coarse[p01 + 2] * w01 + coarse[p11 + 2] * w11; if (shows) fl = coarse[p00 + 3] * w00 + coarse[p10 + 3] * w10 + coarse[p01 + 3] * w01 + coarse[p11 + 3] * w11;
      if (cand.length) {
        at(f, a, b, q);
        const c0 = into(f, k0, planar, q), c = s.open[c0] ? c0 : f.cell;
        for (let e = 0; e < cand.length; e++) {
          const l = LT[cand[e]]; let v = form(l, q[0], q[1], q[2], N[0], N[1], N[2]);
          if (v < 1e-5) continue;
          if (!cls[e]) v *= vis(l, c, q[0], q[1], q[2]);
          else if (cls[e] === 2) { const k = e * 5, bub = 1 - Math.max(Math.abs(a * 2 - 1), Math.abs(b * 2 - 1)), flat = (seen5[k] * (1 - a) + seen5[k + 1] * a) * (1 - b) + (seen5[k + 2] * (1 - a) + seen5[k + 3] * a) * b, mid = (seen5[k] + seen5[k + 1] + seen5[k + 2] + seen5[k + 3]) / 4; v *= flat + bub * (seen5[k + 4] - mid); }
          if (l.d.flick) fl += v * l.lum; else { r += v * l.col[0]; g += v * l.col[1]; bl += v * l.col[2]; }
        }
      }
      if (PN.length && k0 !== K_CEIL) { // sharp edges need more than one look per sample
        at(f, a, b, q); const c0 = into(f, k0, planar, q); if (sunAt(s.open[c0] ? c0 : f.cell, q[0], q[1], q[2], N, f.u, f.v, 0.25 / (f.nu - 1), 0.25 / (f.nv - 1))) { r += SO[0]; g += SO[1]; bl += SO[2]; }
      }
      // the corner where a step meets the next one is darker. Rays do not see that: to them, stairs are a ramp
      if (dark) { const l = Math.min(1, ((dark > 1 ? 1 - b : b) * lv0) / 0.12), e = 1 - 0.42 * (1 - l) * (1 - l); r *= e; g *= e; bl *= e; fl *= e; }
      const o = ((f.py + j) * ATLAS_W + f.px + i) * 4;
      data[o] = r; data[o + 1] = g; data[o + 2] = bl; data[o + 3] = fl;
    }
  }

  // --- prop vertices. Bounced light comes from ambient cubes on a 0.4 m grid, direct light is shared by
  // vertices that are practically the same point facing the same way.
  tMark.push(Date.now());
  const GS = 0.4, GW = W * 3, GH = H * 3, probes = new Map<number, Float32Array>();
  const probe = (ix: number, iy: number, iz: number): Float32Array | null => {
    const key = (iy + 512) * GW * GH + iz * GW + ix; let p = probes.get(key); if (p) return p;
    const c = ((iz / 3) | 0) * W + ((ix / 3) | 0); if (!s.open[c]) return null;
    p = new Float32Array(24); let x = ix * GS + 0.2, z = iz * GS + 0.2; const w = new Float32Array(6), y = Math.min(cAt(c, x, z) - 0.05, Math.max(fAt(c, x, z) + 0.05, iy * GS + 0.1)); if (inside(c, y)) { const r = Math.hypot(x - RX, z - RZ), k = r > HOLE - 0.1 ? (HOLE - 0.1) / r : r < CORE + 0.1 && r > 1e-6 ? (CORE + 0.1) / r : 1; x = RX + (x - RX) * k; z = RZ + (z - RZ) * k; } const c1 = cellAt(x, z, c), lit = sunny && spotCell[c].length > 0; if (lit) spots(c, x, y, z, null); else spotNo++; const low = dipped(c1, y);
    for (let k = 0; k < 56; k++) {
      const dx = sphereDirs[k * 3], dy = sphereDirs[k * 3 + 1], dz = sphereDirs[k * 3 + 2]; let r = 0, g = 0, bl = 0, m = 0;
      const some = trace(c1, x, y, z, dx, dy, dz, 60); if (low && dy > 0 && (!some || y + dy * hitT > 0)) { back(SURF, 1); r = RB[0]; g = RB[1]; bl = RB[2]; m = RB[3]; } else if (some) { const oc = hitSide === 6 && !inside(hitCell, y + dy * hitT); back(oc ? floorBy(x, y, z, dx, dy, dz) : met(x, y, z, dx, dy, dz), oc ? 0.5 : 1); r = RB[0]; g = RB[1]; bl = RB[2]; m = RB[3]; }
      for (let f = 0; f < 6; f++) { const ct = (f < 2 ? dx : f < 4 ? dy : dz) * (f & 1 ? -1 : 1); if (ct <= 0) continue; w[f] += ct; p[f * 3] += r * ct; p[f * 3 + 1] += g * ct; p[f * 3 + 2] += bl * ct; p[18 + f] += m * ct; }
    }
    for (let f = 0; f < 6; f++) { p[18 + f] /= w[f] || 1; for (let q1 = 0; q1 < 3; q1++) p[f * 3 + q1] = p[f * 3 + q1] / (w[f] || 1) + (lit ? SB[f * 3 + q1] : 0); }
    probes.set(key, p); return p;
  };
  const nvp = m.pv.length / 3, share = new Map<number, number>(), sh2 = new Float32Array(4); let kept = 0;
  // what hangs in an opening may reach into the storey above and into the one below: there it is as bright as it is there. And what is inside the floor is as bright as at the edge of it
  const shaft = new Uint8Array(hol ? nvp : 0), rim = [1e9, 1e9, -1e9, -1e9]; if (hol) { for (const q of m.propMeshes) if (hol[q.cell]) shaft.fill(1, q.lmStart, q.lmStart + q.vCount); for (let c = 0; c < hol.length; c++) if (hol[c]) { const a = (c % W) * CELL, b = ((c / W) | 0) * CELL; rim[0] = Math.min(rim[0], a); rim[1] = Math.min(rim[1], b); rim[2] = Math.max(rim[2], a + CELL); rim[3] = Math.max(rim[3], b + CELL); } }
  // and what never stays where it is has its light worked out while it moves
  const rides = new Uint8Array(s.belt ? nvp : 0); if (s.belt) for (const q of m.propMeshes) { const p = s.props[q.prop]; if (p.p.cab || p.type === 'beltwall' || p.type === 'beltedge') rides.fill(1, q.lmStart, q.lmStart + q.vCount); }
  // Whatever ends inside a wall may have its corner beyond the middle of it. It is not lit by what is behind that wall
  const whose = new Int32Array(nvp).fill(-1); m.propMeshes.forEach((q, k) => { if (q.cells.length) whose.fill(k, q.lmStart, q.lmStart + q.vCount); });
  const fitting = (c: number, x: number, y: number, z: number): boolean => y > fAt(c, x, z) - 0.02 && y < cAt(c, x, z) + 0.02;
  const indoors = (cells: number[], x: number, y: number, z: number): [number, number] => { let best = 1e9, u = x, v = z; for (const c of cells) { const X = (c % W) * CELL, Z = ((c / W) | 0) * CELL, e = 0.01, a = Math.max(X + e, Math.min(X + CELL - e, x)), b = Math.max(Z + e, Math.min(Z + CELL - e, z)), d = Math.hypot(a - x, b - z); if (d < best && fitting(c, a, y, b)) { best = d; u = a; v = b; } } return best < 0.2 ? [u, v] : [x, z]; };
  for (let i = 0; i < nvp; i++) {
    if (rides[i]) continue; let nx = m.pn[i * 3], nz = m.pn[i * 3 + 2]; const ny = m.pn[i * 3 + 1];
    let x = m.pv[i * 3] + nx * 0.02, y = m.pv[i * 3 + 1] + ny * 0.02, z = m.pv[i * 3 + 2] + nz * 0.02;
    if (shaft[i]) { const D = s.deep!; for (let k = 0; k < 9 && (y < -D.thick || y > D.high - D.thick); k++) { const T = y < 0 ? below! : over1!, a = isoPX(T, x / CELL, z / CELL) * CELL; z = isoPZ(T, x / CELL, z / CELL) * CELL; x = a; y += T.ty! / 100; const b = rotVX(T.k, nx, nz); nz = rotVZ(T.k, nx, nz); nx = b; } if (y < 0) { x = Math.max(rim[0] + 0.006, Math.min(rim[2] - 0.006, x)); z = Math.max(rim[1] + 0.006, Math.min(rim[3] - 0.006, z)); } }
    let c = cellAt(x, z, 0); if (whose[i] >= 0 && !shaft[i]) { const l = m.propMeshes[whose[i]].cells; if (!l.includes(c) || !fitting(c, x, y, z)) { [x, z] = indoors(l, x, y, z); c = cellAt(x, z, 0); } } const o = (m.vertRow * ATLAS_W + i) * 4;
    if (!s.open[c] || !fitting(c, x, y, z)) continue;
    // bounce
    const gx = (x + nx * 0.06 - 0.2) / GS, gy = (y + ny * 0.06 - 0.1) / GS, gz = (z + nz * 0.06 - 0.2) / GS, x0 = Math.floor(gx), y0 = Math.floor(gy), z0 = Math.floor(gz), fx = gx - x0, fy = gy - y0, fz = gz - z0;
    const cx = (c % W) * 3, cz = ((c / W) | 0) * 3, xe = x0 < cx ? blk[c * 4 + 3] === 0 : x0 + 1 > cx + 2 ? blk[c * 4 + 1] === 0 : true, ze = z0 < cz ? blk[c * 4] === 0 : z0 + 1 > cz + 2 ? blk[c * 4 + 2] === 0 : true;
    const ax = nx * nx, ay = ny * ny, az = nz * nz, f0 = nx > 0 ? 0 : 3, f1 = ny > 0 ? 6 : 9, f2 = nz > 0 ? 12 : 15;
    let r = 0, g = 0, b = 0, w = 0, fl = 0; const low = dipped(c, y); // nothing from above the water reaches what is below it
    for (let k = 0; k < 8; k++) {
      let ix = x0 + (k & 1), iz = z0 + (k >> 2); const wt = (k & 1 ? fx : 1 - fx) * (k & 2 ? fy : 1 - fy) * (k & 4 ? fz : 1 - fz); if (wt < 1e-4) continue;
      if (!xe) ix = ix < cx ? cx : ix > cx + 2 ? cx + 2 : ix; if (!ze) iz = iz < cz ? cz : iz > cz + 2 ? cz + 2 : iz;
      const iy = y0 + ((k >> 1) & 1), p = probe(ix, low && iy > -1 ? -1 : iy, iz); if (!p) continue; w += wt;
      r += wt * (p[f0] * ax + p[f1] * ay + p[f2] * az); g += wt * (p[f0 + 1] * ax + p[f1 + 1] * ay + p[f2 + 1] * az); b += wt * (p[f0 + 2] * ax + p[f1 + 2] * ay + p[f2 + 2] * az); if (shows) fl += wt * (p[18 + f0 / 3] * ax + p[18 + f1 / 3] * ay + p[18 + f2 / 3] * az);
    }
    if (w > 0) { r /= w; g /= w; b /= w; fl /= w; }
    // direct
    const key = (((Math.round(x * 20) + 64) * 16384 + Math.round(z * 20) + 64) * 2048 + Math.round(y * 20) + 512) * 343 + Math.round(nx * 2.4) + 3 + (Math.round(ny * 2.4) + 3) * 7 + (Math.round(nz * 2.4) + 3) * 49, at0 = share.get(key);
    if (at0 !== undefined) { sh2[0] = dirL[at0]; sh2[1] = dirL[at0 + 1]; sh2[2] = dirL[at0 + 2]; sh2[3] = dirL[at0 + 3]; }
    else {
      sh2.fill(0);
      for (const li of lamps(c, y)) {
        const l = LT[li]; let v = form(l, x, y, z, nx, ny, nz); if (v < 2e-5 || v * l.lum < 1e-3) continue;
        v *= vis(l, c, x, y, z, 5);
        if (l.d.flick) sh2[3] += v * l.lum; else { sh2[0] += v * l.col[0]; sh2[1] += v * l.col[1]; sh2[2] += v * l.col[2]; }
      }
      const k = RUP && Math.abs(Math.hypot(x - RX, z - RZ) - CORE - 0.02) < 0.01 ? 0.008 : 0.06; // the column has its corners where the edge of the sun is
      if (PN.length && sunAt(c, x, y, z, [nx, ny, nz], ny * ny < 0.5 ? AY : AX, ny * ny < 0.5 ? [-nz, 0, nx] : AZ, k, k, false)) { sh2[0] += SO[0]; sh2[1] += SO[1]; sh2[2] += SO[2]; }
      if (kept * 4 + 4 > dirL.length) { const q1 = new Float32Array(dirL.length * 2); q1.set(dirL); dirL = q1; }
      dirL.set(sh2, kept * 4); share.set(key, kept * 4); kept++;
    }
    data[o] = r + sh2[0]; data[o + 1] = g + sh2[1]; data[o + 2] = b + sh2[2]; data[o + 3] = fl + sh2[3];
  }
  tMark.push(Date.now()); if (process_debug()) console.log('bake: patches', tMark[1] - tMark[0], 'faces', tMark[2] - tMark[1], 'props', tMark[3] - tMark[2], 'verts', nvp, 'distinct', kept, 'probes', probes.size, 'lights', LT.length);

  // --- summary: average irradiance per cell (drives exposure hints, audio, spawn choice)
  const cellLight = new Float32Array(n);
  let ar = 0, ag = 0, ab = 0, cnt = 0;
  for (let c = 0; c < n; c++) {
    if (!s.open[c] || (home && home[c] !== c)) continue;
    let l = 0; for (let k = 0; k < 4; k++) { const p = (c * SL + k) * 3; l += irr[p] * 0.3 + irr[p + 1] * 0.6 + irr[p + 2] * 0.1; ar += irr[p]; ag += irr[p + 1]; ab += irr[p + 2]; cnt++; }
    cellLight[c] = l / 4;
  }
  if (home) for (let c = 0; c < n; c++) cellLight[c] = cellLight[home[c]];
  let belt: Float32Array | undefined; if (s.belt) { // from both ways in, and all over them
    const B = s.belt, [ox, oz] = outOf(B), [ax, az] = alongBelt(B, 1, 0), N = 16; belt = new Float32Array(BANDS * 3); let pts = 0; spotNo++;
    for (const e of [OFF, -OFF]) for (const u of [-0.36, -0.12, 0.12, 0.36]) for (const y of [0.35, 0.85, 1.35, 1.85]) {
      const [x, z] = fromBelt(B, e + u, -0.03), c = cellAt(x, z, 0); pts++;
      for (let b = 0; b < BANDS; b++) for (let k = 0; k < N; k++) {
        const sn = ((b + ((pts * 0.618 + k * 0.381) % 1)) / BANDS) * 2 - 1, cs = Math.sqrt(1 - sn * sn), a = ((k + ((pts * 0.755 + b * 0.57) % 1)) / N) * Math.PI, dx = (ox * Math.sin(a) + ax * Math.cos(a)) * cs, dz = (oz * Math.sin(a) + az * Math.cos(a)) * cs;
        if (!trace(c, x, y, z, dx, sn, dz, 60)) continue; if (hitSide === 6 && !inside(hitCell, y + sn * hitT)) back(floorBy(x, y, z, dx, sn, dz), 0.6); else back(met(x, y, z, dx, sn, dz), 1); for (let q = 0; q < 3; q++) belt[b * 3 + q] += RB[q] / N;
      }
      for (const li of lightCell[c]) { // and the lamps themselves, as large as they are seen from here
        const l = LT[li], dx = l.d.x - x, dy = l.d.y - y, dz = l.d.z - z, r = Math.hypot(dx, dy, dz); if (l.d.flick >= FILM || dx * ox + dz * oz < 0) continue; let v = form(l, x, y, z, dx / r, dy / r, dz / r); if (v < 1e-5) continue; v *= (vis(l, c, x, y, z) * (l.d.flick ? 0.5 : 1) * BANDS) / 2 / l.n;
        for (let j = 0; j < l.n; j++) { const qy = l.pts[j * 3 + 1] - y, b = Math.min(BANDS - 1, Math.max(0, Math.floor(((qy / Math.hypot(l.pts[j * 3] - x, qy, l.pts[j * 3 + 2] - z)) * 0.5 + 0.5) * BANDS))); for (let q = 0; q < 3; q++) belt[b * 3 + q] += v * l.col[q]; }
      }
    }
    for (let i = 0; i < belt.length; i++) belt[i] /= pts;
  }
  return { data, h: m.atlasH, avg: [ar / cnt, ag / cnt, ab / cnt], ms: Date.now() - t0, cellLight, belt };
}
