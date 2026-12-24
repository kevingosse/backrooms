/**
 * The mirrors in here do not show whoever stands in front of them. But who has walked into one is what somebody sees in it, and so there
 * is somebody on the other side who looks like them and does what they do. Until it has understood that it does not have to.
 *
 * It is not part of any place. As long as it is a reflection it is in the way like every reflection: nobody gets through a mirror while
 * they are coming the other way themselves. What it does then is seen through the glass: it stands where they are, in the room they have
 * come from, and it leaves that room by a door. Whoever goes after it finds it there, a few steps ahead, and only until they do not see it.
 */
import { DX, DZ } from '../core/iso.ts';
import { damp, wrapPi } from '../core/math.ts';
import type { Body } from '../render/renderer.ts';
import { reached } from '../world/flood.ts';
import { Glass, beside, front, glasses, seenIn } from '../world/glass.ts';
import { CELL, E_DOOR, E_OPEN, E_WIDE, Sheet, floorAt, getEdge, isOpen } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** how fast it goes, and how fast it turns round. Nobody gets closer to the glass than NOSE while they are in it themselves */
const PACE = 1.2, TURN = 2.1, NOSE = 0.31;
export const COPY = 0, LOOK = 1, ROUND = 2, GO = 3, GONE = 4;

export class Double {
  /** what it does: the same as they do, look at them, turn round, go, or nothing any more because it is not there */
  state = COPY; /** for how long they have looked at it, and for how long while it did something of its own */ seen = 0; own = 0;
  /** they have gone after it: it is in the same room, and not in the mirror */
  here = false;
  /** its steps, once they are not theirs: how many, and where they are heard, which is behind the glass */ steps = { n: 0, x: 0, z: 0 };
  private t = 0; private x = 0; private y = 0; private z = 0; private yaw = 0; private nod = 0; private phase = 0; private step = 0; private size = 1; private at: Place | null = null; private glass: Glass | null = null; private way: [number, number][] = []; private gone = 0; private off = 0; private tries = 0;
  constructor(private G: Game) {}

  private body(): Body { return { x: this.x, y: this.y, z: this.z, yaw: this.yaw, size: this.size, phase: this.phase, step: this.step, nod: this.nod, veil: 1, light: this.G.others.light(this.x, this.z), on: 1 }; }
  /** who is in the mirror while it shows that place */
  shown(q: Place): Body[] { const G = this.G; if (this.here || this.state === GONE) return []; if (this.state === COPY) return G.flip ? [G.others.you()] : []; return this.at === q ? [this.body()] : []; }
  /** and who is in the room */
  out(): Body[] { return this.here && this.state !== GONE && this.at === this.G.cur ? [this.body()] : []; }
  private cell(): number { return Math.floor(this.z / CELL) * this.at!.s!.w + Math.floor(this.x / CELL); }
  /** they would see that it is not there any more */
  inTheWay(b: Place): boolean { return this.here && this.state !== GONE && b !== this.G.cur && this.G.vis.has(this.cell()); }
  /** they have walked into a mirror, or out of one. Where it is has not changed, but on which side of the glass that is */
  crossed(): void { if (this.state !== COPY && this.state !== GONE) { this.here = !this.here; this.off = 0; } }

  /** the mirror in front of them, if they can see themselves in it */
  private before(): Glass | null {
    const G = this.G, P = G.P; for (const g of glasses(G.cur.s!)) { const d = front(g, P.x, P.z); if (d < 0.15 || d > 6.5 || Math.abs(beside(g, P.x, P.z)) > g.half + 0.1 || Math.abs(P.y - g.y) > 0.5) continue; if (Math.abs(wrapPi(Math.atan2(-g.nx, g.nz) - P.yaw)) < (d < 0.6 ? 0.95 : 0.6) && G.vis.has(Math.floor((P.z - g.nz * (d - 0.2)) / CELL) * G.cur.s!.w + Math.floor((P.x - g.nx * (d - 0.2)) / CELL))) return g; } return null;
  }
  /** the nearest spot where they cannot see it, as a way from the middle of one cell to the middle of the next. Not past them */
  private leave(s: Sheet, way: Uint8Array): [number, number][] {
    const V = new VisibleSet(), P = this.G.P, g = this.glass!; if (this.here) V.compute360(s, P.camX, P.camZ, 40, 720); else [-0.85, -0.4, 0, 0.4, 0.85].map((k) => k * g.half).forEach((u, i) => V.compute360(s, g.x + g.nx * 0.3 - g.nz * u, g.z + g.nz * 0.3 + g.nx * u, 40, 540, i > 0));
    const c0 = this.cell(), was = new Map<number, number>([[c0, -1]]), q = [c0]; let hit = -1;
    for (let i = 0; i < q.length && i < 900 && hit < 0; i++) { const c = q[i], x = c % s.w, z = (c / s.w) | 0; if (!V.has(c)) { hit = c; break; } for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * s.w, e = getEdge(s, x, z, d), X = (x + DX[d] + 0.5) * CELL, Z = (z + DZ[d] + 0.5) * CELL; if (was.has(n) || !isOpen(s, x + DX[d], z + DZ[d]) || (e !== E_OPEN && e !== E_WIDE && e !== E_DOOR) || !reached(way, s.w, X, Z) || (this.here && Math.hypot(X - P.x, Z - P.z) < 1)) continue; was.set(n, c); q.push(n); } }
    const l: [number, number][] = []; for (let c = hit; c >= 0; c = was.get(c)!) l.unshift([((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL]); if (l.length) l[0] = [this.x, this.z]; return l;
  }
  /** so far along its way */
  private along(d: number): [number, number] | null { const l = this.way; if (d <= 0) return l[0]; for (let i = 1; i < l.length; i++) { const n = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (d <= n) return [l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * d) / n, l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * d) / n]; d -= n; } return null; }
  private turn(to: number, v: number, dt: number): number { const d = wrapPi(to - this.yaw), k = Math.max(-v * dt, Math.min(v * dt, d)); this.yaw = wrapPi(this.yaw + k); return Math.abs(d) - Math.abs(k); }
  private tread(k: number): void { const n = Math.floor(this.phase / Math.PI); this.phase += k; if (Math.floor(this.phase / Math.PI) !== n) { const [x, z] = this.here ? [this.x, this.z] : seenIn(this.glass!, this.x, this.z); this.steps = { n: this.steps.n + 1, x, z }; } }
  private end(): void { this.state = GONE; this.here = false; if (this.own > 1) this.G.scribe.left(); }

  update(dt: number): void {
    const G = this.G, P = G.P; P.self = 0; P.met = null; if (this.state === GONE || (this.state === COPY && !G.flip)) return; const g = this.here ? null : this.before(); this.t += dt;
    if (this.state === COPY) { // it goes on for as long as it takes them to be sure that this is them. The moment it stops is one in which they move
      P.self = NOSE; if (g) this.seen += dt; if (!g || this.seen < 2.6) return; const close = front(g, P.x, P.z) < NOSE + 0.2; if (this.seen < (close ? 3.6 : 7.5) && P.speed < 0.5 && Math.abs(P.yawRate) < 0.5) return;
      const b = G.others.you(); Object.assign(this, { state: LOOK, t: 0, x: b.x, y: b.y, z: b.z, yaw: b.yaw, nod: b.nod ?? 0, phase: b.phase, step: b.step, size: b.size, at: G.behind(), glass: g }); P.self = 0; P.met = seenIn(g, b.x, b.z); return;
    }
    const q = this.here ? G.cur : G.behind(), was = this.at!.spec; if (this.at !== q) { if (q.spec.seed === was.seed && q.spec.attractor && q.spec.attractor.rev === was.attractor?.rev) this.at = q; else { this.end(); return; } } // they are somewhere else, and it is where they were
    const s = q.s!, seen = this.here ? G.vis.has(this.cell()) && Math.abs(wrapPi(Math.atan2(this.x - P.x, P.z - this.z) - P.yaw)) < 0.85 : !!g; if (seen) this.own += dt; this.off = seen ? 0 : this.off + dt; if (this.here && this.off > 0.35) { this.end(); return; }
    P.met = this.here ? [this.x, this.z] : seenIn(this.glass!, this.x, this.z); const [ex, ez] = this.here ? [P.camX, P.camZ] : seenIn(this.glass!, P.camX, P.camZ), dx = ex - this.x, dz = ez - this.z, far = Math.hypot(dx, dz), look = (): void => { this.nod = damp(this.nod, Math.atan2(P.eye - this.y - 1.6 * this.size, far), 5, dt); this.step = damp(this.step, 0, 7, dt); };
    if (this.state === LOOK) { // at them, and that is through the glass
      this.turn(Math.atan2(dx, -dz), 1.3, dt); look(); if (this.t < 2.2 + this.tries * 0.7) return; this.way = this.leave(s, q.g!.b.way); this.t = 0; if (this.way.length > 1) this.state = ROUND; else if (++this.tries > 12 && !seen) this.end(); return;
    }
    if (this.state === ROUND) { const a = this.along(0.7) ?? this.way[this.way.length - 1]; this.nod = damp(this.nod, -0.08, 3, dt); this.step = damp(this.step, 0.13, 6, dt); this.tread(dt * 5.2); if (this.turn(Math.atan2(a[0] - this.x, -(a[1] - this.z)), TURN, dt) < 0.12) { this.state = GO; this.gone = 0; } return; }
    const n = this.gone + PACE * dt, a = this.along(n - 0.45), b = this.along(n + 0.45), end = this.way[this.way.length - 1]; if (!a || !b) { if (!this.here || !seen) { this.end(); return; } this.way = this.leave(s, q.g!.b.way); this.gone = 0; if (this.way.length < 2) { this.way = [end]; this.state = LOOK; this.t = 0; } return; } // they are still behind it
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; if (this.here && Math.hypot(P.x - x, P.z - z) < 0.75 && (P.x - this.x) * (b[0] - a[0]) + (P.z - this.z) * (b[1] - a[1]) > 0) { this.turn(Math.atan2(dx, -dz), 2, dt); look(); return; } // they are in its way. It waits
    this.gone = n; this.x = x; this.z = z; this.y = floorAt(s, this.cell(), x, z) / 100; this.turn(Math.atan2(b[0] - a[0], -(b[1] - a[1])), 4.5, dt); this.nod = damp(this.nod, -0.06, 3, dt); this.step = damp(this.step, 0.29, 5, dt); this.tread(dt * PACE * 4.15);
  }
}
