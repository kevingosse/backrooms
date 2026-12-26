import { DX, DZ } from '../core/iso.ts';
import { BODY, type Ground, RAD, STEP, passable } from '../world/flood.ts';
import { Glass, beside, faces, front, glasses, seenIn } from '../world/glass.ts';
import { fastest, hollow } from '../world/deep.ts';
import { within } from '../world/plunge.ts';
import { fence, inShaft, overHole, tread, uphill as roundUp } from '../world/spiral.ts';
import { clamp, damp, wrapPi } from '../core/math.ts';
import { COMB, ARC, SLOPE, forward, tread as stepAt, upTo } from '../world/ride.ts';
import type { Col } from '../build/mb.ts';
import { CELL, EYE, E_DOOR, HALF, Sheet, WATER, ceilAt, floorAt, getEdge, isOpen, slopeDir, slopeRise, slopeSteps } from '../world/sheet.ts';

/** nobody gets closer to a mirror than this (m). They are on its other side then */
const CLOSEST = 0.012;
/** whoever steps off the edge into deep water: how fast they sink in the end (m/s), and how much of their weight it carries once they are all in it */
const SINKS = 1.15, CARRIES = 0.93;
export interface Input { fwd: number; side: number; run: boolean; dyaw: number; dpitch: number }

export class Player {
  x = 0; y = 0; z = 0; // feet
  vx = 0; vz = 0; vy = 0;
  /** the floor itself is going somewhere: how fast it takes them along, and how fast it would like to */
  cx = 0; cz = 0; /** how fast the floor they stand on goes (m/s) */ goX = 0; goZ = 0;
  yaw = 0; pitch = 0; roll = 0;
  /** smoothed eye height above y, absorbs steps */
  eyeY = EYE; private bob = 0; private bobAmp = 0; dist = 0; grounded = true;
  wade = 0; yawRate = 0; speed = 0;
  /** how tall they are, as a part of how tall they were */
  size = 1; /** where in their step they are, half a turn for every foot, and how far their legs go: for those who walk like them */ gait = 0; stride = 0;
  /** the mirror they stand right in front of, if it is one that goes down to the floor. through: they have just walked into it */
  pane: Glass | null = null; through: Glass | null = null;
  /** something that is shut, or not open far enough: from x, z to x, z. See lift.ts. And how much higher their head is, when the floor has begun to move */
  bar: [number, number, number, number] | null = null; sway = 0;
  /** stairs that go by themselves, see ride.ts: how far their steps have got, how fast they are (m/s). And the ones they stand on, and how far along the way that is */
  step = 0; pace = 0; lane: Col | null = null; laneAt = 0; /** they stand on the plate at one of its ends */ plate = false;
  /** a lift that does not stop, see belt.ts: where they can be in front of it and in it, and how high the floor is there (m) */ cage: { keep(P: Player, h: number): void; floor(x: number, z: number, y: number): number } | null = null;
  /** wings of a door that they push, or that push them. See rotor.ts */ mill: ((h: number, wx: number, wz: number) => void) | null = null;
  /** they see themselves in it: then they cannot get closer than this (m), for they are in their own way. And somebody they cannot walk through, see double.ts */
  self = 0; met: [number, number] | null = null; /** things that go about and are in the way wherever they are at the moment: x, z, how large they are, and how fast they go if they are being pushed. See dance.ts and deep.ts */ round: [number, number, number, number?, number?][] = []; /** where they would like to go, and how fast (m/s) */ want: [number, number] = [0, 0]; private gap = 0;
  onStep: (strength: number) => void = () => {}; onLand: (v: number) => void = () => {};
  /** -1: their head is where the feet of everybody else are, see upside.ts. All of this is still measured the way everybody else does it: where they are, which way they look, and how fast they go */ head: 1 | -1 = 1;

  get eye(): number { return this.eyeY + (Math.sin(this.bob * 2) * 0.017 * this.bobAmp * this.size + this.sway) * this.head; }
  get camX(): number { return this.x + Math.cos(this.yaw) * Math.cos(this.bob) * 0.012 * this.bobAmp * this.size * this.head; }
  get camZ(): number { return this.z + Math.sin(this.yaw) * Math.cos(this.bob) * 0.012 * this.bobAmp * this.size * this.head; }

  place(x: number, z: number, yaw: number, floor: number, pitch = 0): void { this.head = 1; this.x = x; this.z = z; this.y = floor; this.yaw = yaw; this.pitch = pitch; this.roll = 0; this.eyeY = floor + EYE * this.size; this.vx = this.vz = this.vy = 0; this.cx = this.cz = this.goX = this.goZ = 0; }

  /** the same body as the other half of a place sees it, see world/overturn.ts: x counts from the other side, w (m), and y down from the ceiling, h (m). Twice is once too often */
  private tip(w: number, h: number): void { this.x = w - this.x; this.y = h - this.y; this.eyeY = h - this.eyeY; this.vx = -this.vx; this.vy = -this.vy; this.cx = -this.cx; this.goX = -this.goX; this.yaw = -this.yaw; this.pitch = -this.pitch; this.want = [-this.want[0], this.want[1]]; }
  /** They walk on the ceiling. That is walking like any other, on ground that has been turned over (world/overturn.ts), and there is nobody and nothing about on it that does not belong to it */
  above(b: Ground, high: number, i: Input, dt: number): void {
    const w = b.sheet.w * CELL, k = { bar: this.bar, met: this.met, cage: this.cage, mill: this.mill, round: this.round, self: this.self }; Object.assign(this, { bar: null, met: null, cage: null, mill: null, round: [], self: 0 });
    this.tip(w, high); this.update(b, i, dt, null); this.tip(w, high); Object.assign(this, k);
  }

  update(b: Ground, i: Input, dt: number, waterY: number | null): void {
    const s = b.sheet;
    this.yaw += i.dyaw; this.pitch = clamp(this.pitch + i.dpitch, -1.45, 1.45); this.yawRate = damp(this.yawRate, i.dyaw / Math.max(dt, 1e-3), 12, dt);
    const depth = waterY != null ? clamp(waterY - this.y, 0, 1.4) : 0; this.wade = depth;
    const k0 = this.size, max = (i.run ? 4.3 : 2.25) * k0 ** 0.62 * (1 - 0.42 * Math.min(1, depth / 0.9 / k0)), l = Math.hypot(i.fwd, i.side) || 1, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const f = i.fwd / Math.max(1, l), sd = i.side / Math.max(1, l), hill = this.uphill(s, sy * f + cy * sd, -cy * f + sy * sd), tx = (sy * f + cy * sd) * max * hill, tz = (-cy * f + sy * sd) * max * hill, acc = !this.grounded && s.deep && (f || sd) ? 40 : f || sd ? 9 : 11; /* whoever falls past a floor has to be quick */
    this.want = [tx, tz]; this.vx = damp(this.vx, tx, acc, dt); this.vz = damp(this.vz, tz, acc, dt);
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, all = glasses(s); this.through = null;
    for (let k = 0; k < n; k++) { this.x += (this.vx + this.cx) * h; this.z += (this.vz + this.cz) * h; this.pane = all.length ? this.facing(all) : null; this.mill?.(h, tx, tz); this.resolve(b, s); this.cage?.keep(this, h); this.vertical(b, s, h); if (this.pane) this.enter(this.pane); else this.gap = this.self; this.cx = damp(this.cx, this.goX, 7, h); this.cz = damp(this.cz, this.goZ, 7, h); }
    const sp = Math.hypot(this.vx, this.vz); this.speed = sp;
    if (this.grounded && sp > 0.25) { const p0 = Math.floor(this.bob / Math.PI); this.bob += (sp * dt * (sp > 3 ? 3.35 : 4.15) * (this.stair ? 1.32 : 1)) / Math.sqrt(k0); if (Math.floor(this.bob / Math.PI) !== p0) this.onStep(clamp(sp / 4.3, 0.35, 1)); }
    this.dist += sp * dt; this.bobAmp = damp(this.bobAmp, clamp(sp / 2.2, 0, 1.5) * (this.stair ? 1.5 : 1), 7, dt); const s1 = Math.sin(this.yaw), c1 = Math.cos(this.yaw); this.roll = damp(this.roll, -(this.vx * c1 + this.vz * s1) * 0.0022, 6, dt);
    const ahead = this.vx * s1 - this.vz * c1; this.gait += ((ahead < -0.3 * sp ? -1 : 1) * sp * dt * (sp > 3 ? 3.35 : 4.15)) / Math.sqrt(k0); this.stride = damp(this.stride, clamp(sp / 1.8, 0, 1) * 0.42 + clamp((sp - 2.3) / 2, 0, 1) * 0.24, 9, dt);
    this.eyeY = damp(this.eyeY, Math.max(this.y + EYE * k0, waterY != null && !(s.plunge && within(s.plunge, this.x, this.z)) ? waterY + 0.17 : -1e9), 14, dt); // whoever is too small to stand there swims. In the one pool that goes on down nobody does
  }

  private facing(l: Glass[]): Glass | null { for (const g of l) { const d = front(g, this.x, this.z); if (d > -0.3 && d < 0.75 && Math.abs(beside(g, this.x, this.z)) < g.half + 0.45 && Math.abs(this.y - g.y) < 0.45) return g; } return null; }
  /** is that behind the glass? Then it is in nobody's way */
  private beyond(x: number, z: number): boolean { const g = this.pane; return !!g && front(g, x, z) < 0 && Math.abs(beside(g, x, z)) < g.half; }
  /** into the mirror, which is the same as out of it: from here on they are where they were seen in it, and go where that one was going */
  private enter(g: Glass): void {
    const d = front(g, this.camX, this.camZ); this.gap = this.self ? Math.min(this.self, Math.max(this.gap, d)) : 0; if (d >= Math.max(CLOSEST, this.gap)) return;
    if (!this.through && !this.self && this.vx * g.nx + this.vz * g.nz < -0.02 && Math.abs(beside(g, this.camX, this.camZ)) < g.half) {
      const turn = (x: number, z: number): [number, number] => { const k = 2 * (x * g.nx + z * g.nz); return [x - k * g.nx, z - k * g.nz]; };
      [this.x, this.z] = seenIn(g, this.x, this.z); [this.vx, this.vz] = turn(this.vx, this.vz); [this.cx, this.cz] = turn(this.cx, this.cz); [this.goX, this.goZ] = turn(this.goX, this.goZ);
      this.yaw = wrapPi(faces(g, this.yaw)); this.yawRate = -this.yawRate; this.roll = -this.roll; this.bob += Math.PI; this.gait += Math.PI; this.through = g; this.met = null; // the other foot
    } else this.slide(g.nx, g.nz);
    const e = Math.max(CLOSEST, this.gap) - front(g, this.camX, this.camZ); if (e > 0) { this.x += g.nx * e; this.z += g.nz * e; }
  }

  /** on steps? And on those that go round? */
  stair = false; winding = false; /** the ones between two storeys, see world/tier.ts */ ramp: Col | null = null;
  /** how fast one gets on, compared to a level floor, going towards x,z. Up a flight of stairs is slowest */
  private uphill(s: Sheet, x: number, z: number): number {
    if (this.ramp) { const o = this.ramp, a = (o.yaw * Math.PI) / 180, g = ((o.y1 - o.y0) / (2 * o.hz)) * (x * Math.sin(a) - z * Math.cos(a)); this.stair = true; return 1 - Math.min(0.45, Math.abs(g) * (g > 0 ? 0.76 : 0.56)); }
    if (this.lane) { this.stair = true; const a = (this.lane.yaw * Math.PI) / 180, L = this.lane.lane!.L, g = this.laneAt > 0 && this.laneAt < 2 * ARC + L ? SLOPE * (z * Math.cos(a) - x * Math.sin(a)) : 0; return 1 - Math.abs(g) * (g > 0 ? 0.62 : 0.4); }
    const X = Math.floor(this.x / CELL), Z = Math.floor(this.z / CELL), t = isOpen(s, X, Z) ? s.tilt[Z * s.w + X] : 0; this.stair = t !== 0 && slopeSteps(t) > 0; if (this.winding && s.spiral) { this.stair = true; const w = roundUp(s.spiral, this.x, this.z), g = x * w[0] + z * w[1]; return 1 - (g > 0 ? 0.34 : 0.22) * Math.abs(g); } if (!t) return 1;
    const g = (slopeRise(t) / 100 / CELL) * (x * DX[slopeDir(t)] + z * DZ[slopeDir(t)]); return 1 - Math.min(0.45, Math.abs(g) * (this.stair ? (g > 0 ? 0.76 : 0.56) : 0.6));
  }
  private passable(s: Sheet, x: number, z: number, d: number): boolean { if (s.belt && isOpen(s, x, z) && isOpen(s, x + DX[d], z + DZ[d]) && getEdge(s, x, z, d) === E_DOOR && hollow(s, z * s.w + x) !== hollow(s, (z + DZ[d]) * s.w + x + DX[d])) return true; /* whether they can go in there is not up to the floor */ return passable(s, x, z, d, this.y, this.x, this.z, BODY * this.size); }
  /** would there be room for them if they were this tall? */
  fits(b: Ground, size: number): boolean { const { x, z, vx, vz, size: was } = this; this.size = size; this.resolve(b, b.sheet); const ok = Math.hypot(this.x - x, this.z - z) < 0.004; Object.assign(this, { x, z, vx, vz, size: was }); return ok; }

  pushBox(x0: number, z0: number, x1: number, z1: number): void {
    const qx = clamp(this.x, x0, x1), qz = clamp(this.z, z0, z1), dx = this.x - qx, dz = this.z - qz, d2 = dx * dx + dz * dz, rad = RAD * this.size;
    if (d2 >= rad * rad) return;
    if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (rad - d) / d; this.x += dx * k; this.z += dz * k; this.slide(dx / d, dz / d); return; }
    const l = this.x - x0, r = x1 - this.x, t = this.z - z0, b = z1 - this.z, m = Math.min(l, r, t, b); // centre inside: leave by the nearest side
    if (m === l) this.x = x0 - rad; else if (m === r) this.x = x1 + rad; else if (m === t) this.z = z0 - rad; else this.z = z1 + rad;
  }
  private slide(nx: number, nz: number): void { const v = this.vx * nx + this.vz * nz; if (v < 0) { this.vx -= v * nx; this.vz -= v * nz; } }

  private resolve(b: Ground, s: Sheet): void {
    const cx = Math.floor(this.x / CELL), cz = Math.floor(this.z / CELL), rad = RAD * this.size, body = BODY * this.size;
    for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (!isOpen(s, x, z)) { if ((x === cx || z === cz) && !this.beyond((x + 0.5) * CELL, (z + 0.5) * CELL)) this.pushBox(x * CELL - HALF, z * CELL - HALF, (x + 1) * CELL + HALF, (z + 1) * CELL + HALF); continue; }
      const X = x * CELL, Z = z * CELL, m = CELL / 2;
      if (!this.passable(s, x, z, 0) && !this.beyond(X + m, Z)) this.pushBox(X - HALF, Z - HALF, X + CELL + HALF, Z + HALF);
      if (!this.passable(s, x, z, 3) && !this.beyond(X, Z + m)) this.pushBox(X - HALF, Z - HALF, X + HALF, Z + CELL + HALF);
      if (z === cz + 1 || !isOpen(s, x, z + 1)) if (!this.passable(s, x, z, 2) && !this.beyond(X + m, Z + CELL)) this.pushBox(X - HALF, Z + CELL - HALF, X + CELL + HALF, Z + CELL + HALF);
      if (x === cx + 1 || !isOpen(s, x + 1, z)) if (!this.passable(s, x, z, 1) && !this.beyond(X + CELL, Z + m)) this.pushBox(X + CELL - HALF, Z - HALF, X + CELL + HALF, Z + CELL + HALF);
    }
    if (this.bar) this.pushBox(...this.bar);
    if (s.spiral) { const p = fence(s.spiral, this.x, this.z, this.y, rad, STEP, body); if (p) { const nx = p[0] - this.x, nz = p[1] - this.z, l = Math.hypot(nx, nz); this.x = p[0]; this.z = p[1]; if (l > 1e-6) this.slide(nx / l, nz / l); } }
    if (this.met) { const dx = this.x - this.met[0], dz = this.z - this.met[1], d = Math.hypot(dx, dz), r = 0.19 + rad; if (d < r && d > 1e-5) { const k = Math.min(r - d, 0.02); this.x += (dx / d) * k; this.z += (dz / d) * k; this.slide(dx / d, dz / d); } } // it is not hard, only there
    for (const [x, z, R, gx = 0, gz = 0] of this.round) { const dx = this.x - x, dz = this.z - z, d = Math.hypot(dx, dz), r = R + rad; if (d < r && d > 1e-5) { const k = Math.min(r - d, 0.09); this.x += (dx / d) * k; this.z += (dz / d) * k; this.vx -= gx; this.vz -= gz; this.slide(dx / d, dz / d); this.vx += gx; this.vz += gz; } }
    const c = cz * s.w + cx; if (c < 0 || c >= b.colStart.length - 1) return;
    for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) {
      const o = b.col[b.colList[i]]; if (o.ramp !== undefined) { this.rail(o, rad, body); continue; } if (o.lane || o.y0 >= this.y + body || (o.y1 <= this.y + STEP && o.y1 + body <= ceilAt(s, c, this.x, this.z) / 100)) continue; /* a step that leads into the ceiling is a wall */ if (this.pane && this.beyond(o.x, o.z)) continue;
      if (o.t === 1) { const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), r = o.hx + rad; if (d < r && d > 1e-5) { this.x = o.x + (dx / d) * r; this.z = o.z + (dz / d) * r; this.slide(dx / d, dz / d); } continue; }
      const a = (o.yaw * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), rx = this.x - o.x, rz = this.z - o.z, lx = rx * cs + rz * sn, lz = -rx * sn + rz * cs;
      const qx = clamp(lx, -o.hx, o.hx), qz = clamp(lz, -o.hz, o.hz); let dx = lx - qx, dz = lz - qz; const d = Math.hypot(dx, dz); if (d >= rad) continue;
      let ox: number, oz: number;
      if (d > 1e-5) { const k = rad / d; dx *= k; dz *= k; ox = qx + dx; oz = qz + dz; } else { const mx = o.hx - Math.abs(lx), mz = o.hz - Math.abs(lz); ox = lx; oz = lz; if (mx < mz) ox = Math.sign(lx || 1) * (o.hx + rad); else oz = Math.sign(lz || 1) * (o.hz + rad); }
      const px = o.x + ox * cs - oz * sn, pz = o.z + ox * sn + oz * cs, nx = px - this.x, nz = pz - this.z, nl = Math.hypot(nx, nz); this.x = px; this.z = pz; if (nl > 1e-6) this.slide(nx / nl, nz / nl);
    }
  }

  /** how high a ramp is there, or what stands along it (Col.ramp). Its sides end where they end */
  private line(o: Col, x: number, z: number, more = 0): number { const a = (o.yaw * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), rx = x - o.x, rz = z - o.z, lz = -rx * sn + rz * cs; return Math.abs(rx * cs + rz * sn) > o.hx + more || Math.abs(lz) > o.hz + more ? NaN : o.y0 + (o.y1 - o.y0) * (0.5 - clamp(lz, -o.hz, o.hz) / (2 * o.hz)); }
  /** nobody gets over the rail of the stairs, but whoever is above or below it does not notice it */
  private rail(o: Col, rad: number, body: number): void {
    if (!o.ramp) return; const y = this.line(o, this.x, this.z, rad); if (!(y - 0.3 < this.y + body && y + o.ramp > this.y + STEP)) return; const a = (o.yaw * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), rx = this.x - o.x, rz = this.z - o.z, lx = rx * cs + rz * sn, lz = -rx * sn + rz * cs, dx = lx - clamp(lx, -o.hx, o.hx), dz = lz - clamp(lz, -o.hz, o.hz), d = Math.hypot(dx, dz); if (d >= rad) return;
    const nx = d > 1e-5 ? dx / d : Math.sign(lx || 1), nz = d > 1e-5 ? dz / d : 0, k = d > 1e-5 ? rad - d : o.hx - Math.abs(lx) + rad, X = nx * cs - nz * sn, Z = nx * sn + nz * cs; this.x += X * k; this.z += Z * k; this.slide(X, Z);
  }
  /** do they stand on these? Then this is how high the step is that they stand on, and they go where it goes */
  private rides(o: Col, s: Sheet, c: number, g: number): number {
    const l = o.lane!, a = (o.yaw * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a), rx = this.x - o.x, rz = this.z - o.z, lz = -rx * sn + rz * cs; if (Math.abs(rx * cs + rz * sn) > o.hx + 0.1 || Math.abs(lz) > o.hz) return -1e9;
    const x = lz - l.z, q = l.way > 0 ? this.step : l.way < 0 ? (1 - this.step) % 1 : 0, y = o.y1 + stepAt(x, l.L, l.off, q); if (y > this.y + STEP + 0.001 || y < g || y + BODY * this.size > ceilAt(s, c, this.x, this.z) / 100) return -1e9;
    const at = upTo(x, l.L); if (at < -COMB || at > 2 * ARC + l.L + COMB) { this.lane = null; this.plate = true; this.goX = this.goZ = 0; return y; } // that is the plate in front of it, or behind
    this.lane = o; this.laneAt = at; const v = this.pace * l.way * forward(x, l.L, l.off, q); this.goX = -sn * v; this.goZ = cs * v; return y;
  }
  private vertical(b: Ground, s: Sheet, h: number): void {
    let g = -1e9; const c = Math.floor(this.z / CELL) * s.w + Math.floor(this.x / CELL), hilly = isOpen(s, Math.floor(this.x / CELL), Math.floor(this.z / CELL)) && s.tilt[c] !== 0;
    for (const [ox, oz] of [[0, 0], [0.16, 0], [-0.16, 0], [0, 0.16], [0, -0.16]]) { const x = Math.floor((this.x + ox) / CELL), z = Math.floor((this.z + oz) / CELL), q = z * s.w + x; if (!isOpen(s, x, z)) continue; if (hollow(s, q)) { const f = this.cage && s.belt ? this.cage.floor(this.x + ox, this.z + oz, this.y) : -1e9; if (f <= this.y + STEP + 0.001 && f > g) g = f; continue; } if ((ox || oz) && (hilly || s.tilt[q] || this.beyond(this.x + ox, this.z + oz))) continue; const f = (s.spiral && !s.spiral.up && inShaft(s, q) && !overHole(s.spiral, this.x + ox, this.z + oz) ? s.spiral.rim : floorAt(s, q, this.x, this.z)) / 100; if (f <= this.y + STEP + 0.001 && f > g) g = f; } // on a slope only the middle of the body counts
    this.goX = this.goZ = 0; this.winding = this.plate = false; this.lane = this.ramp = null; if (s.spiral) { const f = tread(s.spiral, this.x, this.z, this.y, STEP); if (f > g) { g = f; this.winding = true; } }
    if (c >= 0 && c < b.colStart.length - 1) for (let i = b.colStart[c]; i < b.colStart[c + 1]; i++) {
      const o = b.col[b.colList[i]]; if (o.lane) { const g1 = this.rides(o, b.sheet, c, g); if (g1 > g) g = g1; continue; } if (o.ramp !== undefined) { const y = o.ramp ? NaN : this.line(o, this.x, this.z); if (y <= this.y + STEP + 0.001 && y > g) { g = y; this.ramp = o; } continue; } if ((this.pane && this.beyond(o.x, o.z)) || o.y1 > this.y + STEP + 0.001 || o.y1 < g || o.y1 + BODY * this.size > ceilAt(s, c, this.x, this.z) / 100) continue;
      const a = (o.yaw * Math.PI) / 180, rx = this.x - o.x, rz = this.z - o.z, lx = rx * Math.cos(a) + rz * Math.sin(a), lz = -rx * Math.sin(a) + rz * Math.cos(a);
      if (o.t === 1 ? Math.hypot(rx, rz) < o.hx + 0.1 : Math.abs(lx) < o.hx + 0.1 && Math.abs(lz) < o.hz + 0.1) { g = o.y1; this.lane = null; this.goX = o.run ? Math.sin(a) * o.run : 0; this.goZ = o.run ? -Math.cos(a) * o.run : 0; }
    }
    if (g < -1e8 && !(s.deep && hollow(s, c))) { this.vy = 0; return; }
    if (this.y > g + 0.002) { // falling, or stepping down a small riser without leaving the ground
      if (this.grounded && this.y - g < STEP + 0.02) { this.y = g; this.vy = 0; return; }
      const wet = s.plunge && within(s.plunge, this.x, this.z) ? clamp((WATER / 100 - this.y) / (BODY * this.size), 0, 1) : 0;
      this.grounded = false; this.vy -= 9.8 * h * (1 - CARRIES * wet); if (wet) this.vy += Math.min(-this.vy, 9.8 * (1 - CARRIES) * (this.vy / SINKS) ** 2 * wet * h); if (s.deep) this.vy = Math.max(this.vy, -fastest(s.deep)); this.y += this.vy * h; if (this.y <= g) { this.y = g; this.onLand(-this.vy); this.vy = 0; this.grounded = true; }
    } else { this.y = g; this.vy = 0; this.grounded = true; }
  }
}
