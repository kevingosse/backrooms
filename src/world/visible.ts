/**
 * Which cells can the camera possibly see? Conservative by construction: walls are treated as infinitely
 * thin, openings as fully open, props as transparent, and the frustum is padded. If two poses have the
 * same descriptors over this set, and walls end at the same ones of its nodes, the images are the same.
 */
import { TAU } from '../core/math.ts';
import { hollow } from './deep.ts';
import { CELL, E_WALL, HALF, Sheet, ceilAt, floorAt, surface } from './sheet.ts';

const NB = 720;
const BIN = TAU / NB;

export class VisibleSet {
  list = new Int32Array(4096);
  n = 0;
  /** lattice nodes the view passes so closely that a wall ending there would show: z * (w+1) + x */
  nodes = new Int32Array(4096);
  m = 0;
  private nodeMark = new Uint32Array(0);
  private mark = new Uint32Array(0);
  private stamp = 0;
  private mn = new Float32Array(NB); private mx = new Float32Array(NB);
  private key = '';
  /** farthest visible distance in metres, for diagnostics */
  far = 0;

  has(c: number): boolean { return this.mark[c] === this.stamp; }

  private fan(pitch: number, tanV: number, aspect: number, pad: number): void {
    const key = pitch.toFixed(4) + '|' + tanV.toFixed(4) + '|' + aspect.toFixed(3) + '|' + pad;
    if (key === this.key) return;
    this.key = key;
    const { mn, mx } = this; mn.fill(1e9); mx.fill(-1e9);
    const tv = Math.tan(Math.atan(tanV) + pad), th = Math.tan(Math.min(1.5, Math.atan(tanV * aspect) + pad));
    const sp = Math.sin(pitch), cp = Math.cos(pitch), NX = 48, NY = 28;
    const az = new Float32Array((NX + 1) * (NY + 1)), sl = new Float32Array((NX + 1) * (NY + 1));
    for (let j = 0, q = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, q++) {
      const a = (-1 + (2 * i) / NX) * th, b = (-1 + (2 * j) / NY) * tv;
      const dx = a, dy = cp * b + sp, dz = sp * b - cp;
      az[q] = Math.atan2(dx, -dz); sl[q] = dy / Math.max(1e-6, Math.hypot(dx, dz));
    }
    const span = (p: number, q: number) => {
      let a = az[p], b = az[q]; const lo = Math.min(sl[p], sl[q]), hi = Math.max(sl[p], sl[q]);
      if (b - a > Math.PI) a += TAU; else if (a - b > Math.PI) b += TAU;
      if (a > b) { const t = a; a = b; b = t; }
      for (let k = Math.floor((a + Math.PI) / BIN), e = Math.floor((b + Math.PI) / BIN); k <= e; k++) {
        const w = ((k % NB) + NB) % NB; if (lo < mn[w]) mn[w] = lo; if (hi > mx[w]) mx[w] = hi;
      }
    };
    for (let j = 0; j <= NY; j++) for (let i = 0; i < NX; i++) span(j * (NX + 1) + i, j * (NX + 1) + i + 1);
    for (let j = 0; j < NY; j++) for (let i = 0; i <= NX; i++) span(j * (NX + 1) + i, (j + 1) * (NX + 1) + i);
    // poles inside the view: every azimuth is visible near the feet / overhead
    if (sp < 0 && cp / -sp < tv) for (let k = 0; k < NB; k++) { mn[k] = -1e6; if (mx[k] < -1e8) mx[k] = -1e5; }
    if (sp > 0 && cp / sp < tv) for (let k = 0; k < NB; k++) { mx[k] = 1e6; if (mn[k] > 1e8) mn[k] = 1e5; }
  }

  private begin(s: Sheet): void {
    const n = s.w * s.h, m = (s.w + 1) * (s.h + 1);
    if (this.mark.length < n || this.nodeMark.length < m) { this.mark = new Uint32Array(Math.max(n, 4096)); this.nodeMark = new Uint32Array(Math.max(m, 4096)); this.stamp = 0; }
    if (this.list.length < n) this.list = new Int32Array(n); if (this.nodes.length < m) this.nodes = new Int32Array(m);
    this.stamp++; this.n = this.m = 0; this.far = 0;
  }
  private add(c: number): void { if (this.mark[c] !== this.stamp) { this.mark[c] = this.stamp; this.list[this.n++] = c; } }
  /** something crosses from cell to cell at v (in cells) on a lattice line, t metres away. a, b: the nodes at both ends of that side */
  private pass(v: number, a: number, b: number, t: number): void { const f = v - Math.floor(v), near = (2 * HALF + t * BIN) / CELL, q = f < near ? a : f > 1 - near ? b : -1; if (q >= 0 && this.nodeMark[q] !== this.stamp) { this.nodeMark[q] = this.stamp; this.nodes[this.m++] = q; } }

  /** not what is seen from anywhere, but these */
  only(s: Sheet, cells: number[]): this { this.begin(s); for (const c of cells) this.add(c); return this; }

  /** x,z,eye in metres; pad in radians widens the frustum on every side. The default covers camera roll and no more: every cell too many is a room that could have been swapped and was not */
  compute(s: Sheet, x: number, z: number, eye: number, yaw: number, pitch: number, tanV: number, aspect: number, maxDist = s.far, pad = 0.011): this {
    this.begin(s); this.fan(pitch, tanV, aspect, pad);
    for (let k = 0; k < NB; k++) {
      if (this.mx[k] < -1e8) continue;
      this.ray(s, x, z, eye, yaw - Math.PI + (k + 0.25) * BIN, this.mn[k], this.mx[k], maxDist);
      this.ray(s, x, z, eye, yaw - Math.PI + (k + 0.75) * BIN, this.mn[k], this.mx[k], maxDist);
    }
    this.body(s, x, z);
    return this;
  }

  /** the cells the player's body touches must match too, or they would end up inside furniture */
  body(s: Sheet, x: number, z: number): void {
    for (let k = 0; k < 12; k++) this.ray(s, x, z, 0, (k / 12) * TAU, -1e6, 1e6, 0.5, true);
  }

  /** everything visible from a point in all directions */
  /** more: and what has been seen so far as well */
  compute360(s: Sheet, x: number, z: number, maxDist = 72, rays = 720, more = false): this {
    if (!more) this.begin(s);
    for (let k = 0; k < rays; k++) this.ray(s, x, z, 0, ((k + 0.37) / rays) * TAU, -1e6, 1e6, maxDist, true);
    return this;
  }

  private ray(s: Sheet, px: number, pz: number, eye: number, az: number, mn: number, mx: number, maxDist: number, flat = false): void {
    const W = s.w, dx = Math.sin(az), dz = -Math.cos(az);
    let x = Math.floor(px / CELL), z = Math.floor(pz / CELL);
    if (x < 0 || z < 0 || x >= W || z >= s.h) return;
    let c = z * W + x;
    if (!s.open[c]) return;
    this.add(c);
    const ix = dx !== 0 ? 1 / Math.abs(dx) : 1e30, iz = dz !== 0 ? 1 / Math.abs(dz) : 1e30;
    let tx = (dx > 0 ? (x + 1) * CELL - px : px - x * CELL) * ix, tz = (dz > 0 ? (z + 1) * CELL - pz : pz - z * CELL) * iz;
    const ddx = CELL * ix, ddz = CELL * iz, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    // Of all the lines of sight in this direction, those from slope lo to slope hi have not met a floor or a ceiling yet. Those that met a shiny floor
    // go on from an eye as far under it, re, from slope rl to rh. Where two such floors on different levels are in view: whatever is there
    let lo = mn, hi = mx, rl = 1, rh = 0, re = 0, any = false;
    for (let g = 0; g < 300; g++) {
      let t: number, e: number; const from = c;
      if (!flat && s.gloss[c] & 2 && eye + hi * Math.min(tx, tz) > s.ceilH[c] / 100 - 0.1) any = true; // there is all of it in a ceiling like that, as far as the next wall
      if (!flat && s.gloss[c] & 1) {
        const q = Math.min(tx, tz), f = surface(s, c) / 100 + 0.02;
        if (eye + lo * q < f) { const a = Math.max(0, (eye - f) / q) - 0.05, b = 0.05 - lo; /* what is reflected is a little blurred and wavy */ if (rl > rh) { rl = a; rh = b; re = 2 * f - eye; } else if (Math.abs(2 * f - eye - re) < 1e-6) { rl = Math.min(rl, a); rh = Math.max(rh, b); } else any = true; }
      }
      if (tx < tz) {
        t = tx; if (t > maxDist) return;
        const line = dx > 0 ? x + 1 : x; e = s.eW[z * (W + 1) + line]; x += sx; c += sx; tx += ddx;
        if (x < 0 || x >= W || e === E_WALL || !s.open[c]) return;
        this.pass((pz + dz * t) / CELL, z * (W + 1) + line, (z + 1) * (W + 1) + line, t);
      } else {
        t = tz; if (t > maxDist) return;
        const line = dz > 0 ? z + 1 : z; e = s.eN[line * W + x]; z += sz; c += sz * W; tz += ddz;
        if (z < 0 || z >= s.h || e === E_WALL || !s.open[c]) return;
        this.pass((px + dx * t) / CELL, line * (W + 1) + x, line * (W + 1) + x + 1, t);
      }
      // looking past the next cell altogether. But where its ceiling or its floor makes a step, that step is in view, and only the next cell knows about it
      if (!flat && !(s.deep && hollow(s, c))) { // over an opening in the floor, and under one in the ceiling, nothing is in the way
        const it = s.tilt[c] || s.tilt[from], X = px + dx * t, Z = pz + dz * t, soft = it ? 0.06 + t * BIN * 0.6 : 0.06, f = (it ? Math.max(floorAt(s, c, X, Z), floorAt(s, from, X, Z)) : s.floorH[c]) / 100 - soft, h = (it ? Math.min(ceilAt(s, c, X, Z), ceilAt(s, from, X, Z)) : s.ceilH[c]) / 100 + soft;
        if (eye + lo * t < f) lo = (f - eye) / t; if (eye + hi * t > h) hi = (h - eye) / t;
        if (rl <= rh) { if (re + rl * t < f) rl = (f - re) / t; if (re + rh * t > h) rh = (h - re) / t; }
        if (lo > hi && rl > rh && !any) { if (it || s.ceilH[c] < s.ceilH[from] || s.floorH[c] > s.floorH[from]) this.add(c); return; }
      }
      if (t > this.far) this.far = t;
      this.add(c);
    }
  }
}
