/**
 * Whoever is on the other side. They are not in any room: whoever goes there finds nobody.
 *
 * Ground glass between two rooms. What one sees through it is the other room, only not very well. There is somebody in it. They have
 * their back turned, and then they come along, a little later than one goes oneself, until both stand at the glass. When nobody moves
 * any more, they put a hand on it. From the room behind it one can see the mark of that hand, and, through the glass, somebody who
 * stands where one has just been.
 *
 * A door that does not open, with light under it. After a while there is a shadow in that light. Whoever goes up to the door
 * and waits will find that they can wait as well. And then they switch off the light.
 */
import { RNG } from '../core/rng.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import type { Body, FrameOpts } from '../render/renderer.ts';
import { CELL, PropInst, Sheet, floorAt, getEdge } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';

/** how thick a wall is */
const WALL = 0.16, HALF = WALL / 2, STAND = 0.52;
/** the way they walk: somebody who is somewhere along the glass (to the right of its middle) and so far past it, as seen from where one was first */
interface Somebody { u: number; e: number; yaw: number; gait: number; stride: number; size: number; veil: number }
interface Glass {
  /** its middle, which way right is and which way one looks through it, seen from p. How wide, how high, how far up it begins, and how far the walls behind it are, on that side and on this one */
  x: number; z: number; rx: number; rz: number; ix: number; iz: number; w: number; h: number; s: number; y: number; far: [number, number];
  /** 0 nobody. 1 somebody stands there. 2 they come along. 3 their hand. 4 they leave. 5 they have left. 6 they stand where one stood. 7 it is over. 10 nobody yet. 11 all of them */
  k: number; /** from where it is seen: 1 as p sees it, -1 from the other side */ from: number; t: number; seen: number; off: number; calm: number; at: number; end: number; lag: number; go: number; to: [number, number]; who: Somebody[]; hand: number; hu: number; hv: number;
  /** where a hand has been: along, up, how it was turned, how much of it there is */ prints: [number, number, number, number][];
}
interface Door { p: PropInst; x: number; z: number; rx: number; rz: number; nx: number; nz: number; w: number; /** 0 there is light. 1 somebody comes. 2 they stand there. 3 it is dark. 4 there is light */ k: number; t: number; seen: number; off: number; calm: number; at: number; end: number; go: number; u: number; lit: number }
/** a telephone that somebody has forgotten to hang up. k 0: there is still somebody. 1: not any more */
export interface Call { p: PropInst; k: number; calm: number; said: boolean }
export interface Noise { k: 'step' | 'hand' | 'switch' | 'breath' | 'hang' | /** machines: a tape that is wound, nothing but snow, and another camera */ 'rew' | 'snow' | 'cut'; x: number; y: number; z: number; v: number }

export class Beyond {
  /** for how many seconds they have looked: at somebody behind the glass, at a hand on it, at somebody where they were, at all of them, at feet, at a door that has gone dark. And for how many they have listened */
  met = { who: 0, hand: 0, were: 0, row: 0, feet: 0, dark: 0, call: 0 };
  /** what is to be heard of it since the last time somebody has listened */
  heard: Noise[] = [];
  /** how much light there is behind the door */ lit = 1; /** is any of it in view? Then what they see is not all there is to see here */ on = false; dial = 0.5;
  /** things that can be told apart by where they are, however often the place has changed */
  private all = new Map<string, Glass | Door | Call>(); private here: { s: Sheet | null; g: Glass | null; d: Door | null; f: Call | null } = { s: null, g: null, d: null, f: null };
  private last = -1e9; private n = 0; private r: RNG; private V = new VisibleSet(); private view = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private cell(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X < 0 || Z < 0 || X >= s.w || Z >= s.h ? -1 : Z * s.w + X; }
  /** from the glass, straight into the room and to both sides of that: how far away what one sees through it is */
  private deep(x: number, z: number, dx: number, dz: number): number {
    const s = this.G.cur.s!; let sum = 0; for (const a of [-0.6, 0, 0.6]) { const ux = dx * Math.cos(a) - dz * Math.sin(a), uz = dx * Math.sin(a) + dz * Math.cos(a); let d = 0.3; for (; d < 12; d += 0.2) { const c = this.cell(x + ux * d, z + uz * d); if (c < 0 || !s.open[c]) break; const X = c % s.w, Z = (c / s.w) | 0, b = this.cell(x + ux * (d - 0.2), z + uz * (d - 0.2)); if (b !== c && b >= 0) { const i = X - (b % s.w), j = Z - ((b / s.w) | 0); if (!(i && j) && getEdge(s, b % s.w, (b / s.w) | 0, i > 0 ? 1 : i < 0 ? 3 : j > 0 ? 2 : 0) === 1) break; } } sum += 1 / d; } return 3 / sum;
  }
  private find(): void {
    const G = this.G, s = G.cur.s!; if (this.here.s === s) return; this.here = { s, g: null, d: null, f: null }; const id = (p: PropInst): string => `${G.cur.spec.seed} ${p.x} ${p.z}`, l = s.props.filter((p) => p.type === 'frosted');
    for (const p of l) {
      const q = l.find((o) => o !== p && Math.hypot(o.x - p.x, o.z - p.z) < 0.34 && (o.yaw - p.yaw + 360) % 360 === 180); if (!q) continue; const o = this.all.get(id(p)) ?? this.all.get(id(q)); if (o) { this.here.g = o as Glass; break; }
      const a = (p.yaw * Math.PI) / 180, x = (p.x + q.x) / 2, z = (p.z + q.z) / 2, ix = -Math.sin(a), iz = Math.cos(a), N = (k: string): number => p.p[k] as number;
      const g: Glass = { x, z, rx: -Math.cos(a), rz: -Math.sin(a), ix, iz, w: N('w'), h: N('h'), s: N('s'), y: p.y, far: [this.deep(x + ix * 0.4, z + iz * 0.4, ix, iz), this.deep(x - ix * 0.4, z - iz * 0.4, -ix, -iz)], k: 0, from: 1, t: 0, seen: 0, off: 9, calm: 0, at: G.time, end: 0, lag: 0, go: 1, to: [0, 0], who: [], hand: 0, hu: 0, hv: 0, prints: [] }; this.all.set(id(p), g); this.here.g = g; break;
    }
    const f = s.props.find((o) => o.p.off && (o.type === 'wallphone' || o.type === 'phone')); if (f) { const o = (this.all.get(id(f)) as Call | undefined) ?? { p: f, k: 0, calm: 0, said: false }; o.p = f; this.all.set(id(f), o); this.here.f = o; }
    const p = s.props.find((o) => o.type === 'door' && o.p.glim); if (!p) return; const o = this.all.get(id(p)); if (o) { this.here.d = o as Door; (o as Door).p = p; return; }
    const a = (p.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a); this.here.d = { p, x: p.x + nx * 0.013, z: p.z + nz * 0.013, rx: -Math.cos(a), rz: -Math.sin(a), nx, nz, w: (p.p.w as number) ?? 0.84, k: 0, t: 0, seen: 0, off: 9, calm: 0, at: G.time, end: 0, go: 1, u: 9, lit: 1 }; this.all.set(id(p), this.here.d);
  }

  /** is any of that in front of them? The cell they are in always counts as visible, so whoever stands at the glass and looks the other way has to be asked separately */
  private ahead(x: number, z: number, rx: number, rz: number, w: number): boolean {
    const G = this.G, P = G.P, most = Math.atan(G.tanV * G.aspect) + 0.05; let was = 9; for (let i = 0; i < 5; i++) { const u = (i / 4 - 0.5) * w, a = wrapPi(Math.atan2(x + rx * u - P.x, -(z + rz * u - P.z)) - P.yaw); if (Math.abs(a) < most || (Math.abs(a) < 1.57 && Math.abs(was) < 1.57 && a * was < 0)) return true; was = a; } return false;
  }
  /** where that is in the room, and the other way round */
  private world(g: Glass, u: number, e: number): [number, number] { const f = g.from; return [g.x + (g.rx * u + g.ix * e) * f, g.z + (g.rz * u + g.iz * e) * f]; }
  private local(g: Glass, x: number, z: number): [number, number] { const f = g.from, X = x - g.x, Z = z - g.z; return [(X * g.rx + Z * g.rz) * f, (X * g.ix + Z * g.iz) * f]; }
  private fits(g: Glass, u: number, e: number): boolean { const [x, z] = this.world(g, u, e); return this.G.others.fits(x, z); }
  private noise(k: Noise['k'], x: number, y: number, z: number, v: number): void { if (this.heard.length < 6) this.heard.push({ k, x, y, z, v }); }
  /** one step of the way to where they want to be. True: they are there */
  private walk(g: Glass, o: Somebody, u: number, e: number, fast: number, dt: number, look: [number, number] | null): boolean {
    const du = u - o.u, de = e - o.e, d = Math.hypot(du, de), v = Math.min(fast, d * 3.2), was = Math.floor(o.gait / Math.PI); if (d > 0.004) { o.u += (du / d) * Math.min(d, v * dt); o.e += (de / d) * Math.min(d, v * dt); }
    o.stride = damp(o.stride, clamp(v / 1.8, 0, 1) * 0.42, 7, dt); if (v > 0.12) o.gait += v * dt * 4.15; const [x, z] = this.world(g, o.u, o.e); if (v > 0.3 && Math.floor(o.gait / Math.PI) !== was) this.noise('step', x, g.y, z, clamp(0.25 + v * 0.3, 0.3, 0.7));
    const [X, Z] = this.world(g, o.u + du, o.e + de), side = v > 0.5 && Math.abs(du) > Math.abs(de) * 1.4, to = side || !look ? (d > 0.12 ? Math.atan2(X - x, -(Z - z)) : null) : Math.atan2(look[0] - x, -(look[1] - z)); if (to !== null) o.yaw += wrapPi(to - o.yaw) * Math.min(1, dt * (side ? 5 : 3.2)); return d < 0.05;
  }

  private glass(g: Glass, dt: number): void {
    const G = this.G, P = G.P, t = G.time, r = this.r, late = t - g.at, was = g.off + (late > 1 ? late : 0); g.at = t;
    if (g.k === 0 || g.k === 10) g.from = (P.x - g.x) * g.ix + (P.z - g.z) * g.iz < 0 ? 1 : -1; const [pu, pe] = this.local(g, P.x, P.z), side = pe < 0 ? 1 : -1, D = Math.abs(pe) - HALF, away = Math.hypot(pu, pe);
    const near = away < 18 && D > 0.02 && [0, -0.34, 0.34].some((k) => { const [x, z] = this.world(g, k * g.w, -side * (HALF + 0.35)); return G.vis.has(this.cell(x, z)); }), on = near && this.ahead(g.x, g.z, g.rx, g.rz, g.w), look = on && Math.abs(wrapPi(Math.atan2(g.x - P.x, -(g.z - P.z)) - P.yaw)) < 0.62; if (near) { this.on = true; this.view = side; }
    g.t += dt; g.off = on ? 0 : was + dt; const o = g.who[0], turn = (k: number): void => { g.k = k; g.t = g.seen = g.calm = 0; }, over = (): void => { turn(7); g.who = []; g.hand = 0; g.end = this.last = t; };
    switch (g.k) {
      case 0: case 10: {
        if (t - this.last < lerp(420, 170, this.dial) || side < 0 || G.others.list.some((o) => o.veil > 0)) break; /* one at a time */ if (g.k === 0 && this.n % 3 === 1) turn(10); if (look && away < 8) g.seen += dt;
        if (g.k === 10) { // they come while nobody looks, and all of them at once
          if (g.seen > 2 && g.off > 0.9) { const m = Math.max(3, Math.round((g.w + 0.5) / 0.47)); for (let i = 0; i < m; i++) { const u = (i - (m - 1) / 2) * 0.47 + r.range(-0.04, 0.04), e = HALF + r.range(0.42, 0.62); if (this.fits(g, u, e)) g.who.push(this.body(g, u, e, r.range(0.94, 1.05))); } if (g.who.length > 1) { turn(11); this.n++; this.last = t; } else { g.who = []; turn(0); this.n++; } } break;
        }
        const first = on && was > 0.3 && away > 4 && r.chance(this.n ? 0.5 : 0.8); /* the moment it comes into view */ if (!first && g.seen < 2.2) break; const l = [1.75, 1.4, 1.1].map((d) => HALF + d);
        for (const e of l) { g.go = r.chance(0.5) ? 1 : -1; for (let i = 0; i < 2; i++, g.go = -g.go) { const u = g.go * g.w * 0.12, from = g.go * (g.w / 2 + 0.6); if (!this.fits(g, u, e) || (!first && !this.fits(g, from, e))) continue; g.who = [this.body(g, first ? u : from, e, 1)]; g.who[0].yaw += Math.PI - g.go * 0.5; g.to = [u, e]; break; } if (g.who.length) break; }
        if (g.who.length) { turn(1); this.n++; this.last = t; g.lag = pu; } else g.seen = 0; break;
      }
      case 1: // they do not know that there is anybody
        this.walk(g, o, g.to[0], g.to[1], 1.1, dt, null); if (look && away < 8) { g.seen += dt; this.met.who += dt; } if ((D < 3.7 && g.seen > 1.3) || g.seen > 8) turn(2); else if (g.off > 14) over(); break;
      case 2: {
        g.lag = damp(g.lag, pu, 2.6, dt); const u = clamp(g.lag, -g.w / 2 - 0.7, g.w / 2 + 0.7), e = HALF + clamp((D - 0.35) * 0.85, STAND, 1.9), ok = this.fits(g, u, e) ? u : this.fits(g, o.u, e) ? o.u : null, there = ok === null ? true : this.walk(g, o, ok, e, 1.5, dt, [P.x, P.z]); if (ok === null) this.walk(g, o, o.u, o.e, 1, dt, [P.x, P.z]);
        if (look) this.met.who += dt; g.calm = D < 1.4 && Math.abs(pu) < g.w / 2 + 0.25 && P.speed < 0.25 && look && there ? g.calm + dt : Math.max(0, g.calm - dt * 0.5); if (g.calm > 1.6) { turn(3); G.wait(40); } else if (g.off > 7) turn(5); break;
      }
      case 3: { // it takes them a moment. Then it stays there for as long as they are looked at
        const top = g.s + g.h, had = g.hand; g.hu = clamp(o.u - 0.19, -g.w / 2 + 0.075, g.w / 2 - 0.075); if (g.w > 1.75 && Math.abs(g.hu) < 0.105) g.hu = g.hu < 0 ? -0.105 : 0.105; /* there is a bar in the middle */ g.hv = clamp(1.46, g.s + 0.12, top - 0.15); this.walk(g, o, o.u, HALF + STAND, 0.7, dt, [P.x, P.z]); g.hand = Math.min(1, g.hand + dt / 1.1); if (look) this.met.hand += g.hand > 0.9 ? dt : 0;
        if (had < 0.93 && g.hand >= 0.93) { g.prints.push([g.hu, g.hv, 0.1, 0.95]); if (g.prints.length > 2) g.prints.shift(); const [x, z] = this.world(g, g.hu, 0); this.noise('hand', x, g.y + g.hv, z, 0.8); g.t = 0; }
        if (g.hand < 0.93) { if (g.off > 1.5) turn(5); break; } if (g.off > 0.6 && g.t > 1) { g.hand = 0; turn(5); } else if (g.t > 8 || (D > 2.5 && g.t > 1.4)) { turn(4); g.go = this.fits(g, g.w / 2 + 0.65, HALF + 0.8) ? 1 : -1; } break;
      }
      case 4: {
        g.hand = Math.max(0, g.hand - dt / 0.6); if (g.hand > 0.3) break; const e = HALF + 0.85, u = g.go * (g.w / 2 + 1), way = this.fits(g, o.u + g.go * 0.25, e); if (way) this.walk(g, o, u, e, 1.15, dt, null); else { this.walk(g, o, o.u, HALF + 2, 1.1, dt, null); o.veil = clamp((4.4 - g.t) / 1.6, 0, 1); }
        if (Math.abs(o.u) > g.w / 2 + 0.55 || g.off > 0.4 || o.veil <= 0 || g.t > 8) turn(5); break;
      }
      case 5: // nobody. And on this side, as soon as one has gone, there is
        g.who = []; g.hand = 0; if (g.off < 0.4 && side > 0) break; { const q = g.prints[g.prints.length - 1], u = q ? q[0] + 0.19 : clamp(g.lag, -g.w / 2, g.w / 2); g.who = [this.body(g, u, -HALF - STAND, 1)]; turn(6); g.off = 9; } break;
      case 6: {
        if (side > 0) { if (g.t > 240) over(); break; } if (look && away < 7) { g.seen += dt; if (away < 5) this.met.were += dt; } const q = g.prints[g.prints.length - 1], had = g.hand; if (q && g.seen > 2.4 && D < 3) { g.hu = q[0]; g.hv = q[1]; g.hand = Math.min(1, g.hand + dt / 1.3); if (had < 0.93 && g.hand >= 0.93) { const [x, z] = this.world(g, g.hu, 0); this.noise('hand', x, g.y + g.hv, z, 0.7); } }
        if (g.off > 0.4 && g.seen > 0.9) over(); break; // it needs somebody who looks at it
      }
      case 7: if (t - g.end > 330 && g.off > 5) turn(0); break;
      case 11: for (const q of g.who) { const [x, z] = this.world(g, q.u, q.e); q.yaw += wrapPi(Math.atan2(P.x - x, -(P.z - z)) - q.yaw) * Math.min(1, dt * 0.9); } if (look && side > 0) { g.seen += dt; this.met.row += dt; } if ((g.off > 0.4 && g.seen > 1.2) || g.t > 150) over(); break;
    }
  }
  /** somebody who looks at the glass */
  private body(g: Glass, u: number, e: number, size: number): Somebody { const s = e > 0 ? -g.from : g.from; return { u, e, yaw: Math.atan2(g.ix * s, -g.iz * s), gait: 0, stride: 0, size, veil: 1 }; }

  private door(d: Door, dt: number): void {
    const G = this.G, P = G.P, t = G.time, late = t - d.at; d.at = t; if (late > 1) d.off += late; const X = P.x - d.x, Z = P.z - d.z, D = X * d.nx + Z * d.nz, away = Math.hypot(X, Z);
    const near = away < 16 && D > 0.05 && G.vis.has(this.cell(d.x + d.nx * 0.4, d.z + d.nz * 0.4)), on = near && this.ahead(d.x, d.z, d.rx, d.rz, d.w), look = on && Math.abs(wrapPi(Math.atan2(-X, Z) - P.yaw)) < 0.6; d.t += dt; d.off = on ? 0 : d.off + dt; if (near && d.k > 0 && d.k < 4) this.on = true;
    const turn = (k: number): void => { d.k = k; d.t = d.seen = d.calm = 0; }, say = (k: Noise['k'], v: number): void => this.noise(k, d.x - d.nx * 0.5 + d.rx * d.u, d.p.y + (k === 'switch' ? 1.2 : 0), d.z - d.nz * 0.5 + d.rz * d.u, v);
    switch (d.k) {
      case 0: if (t - this.last < lerp(300, 120, this.dial) || G.others.list.some((o) => o.veil > 0)) break; if (look && away < 6.5) d.seen += dt; if (d.seen > 1.8 && away < 5) { turn(1); d.go = this.r.chance(0.5) ? 1 : -1; d.u = d.go * 0.9; this.last = t; G.wait(20); } break;
      case 1: { const n = Math.floor(d.t / 0.62), was = Math.floor((d.t - dt) / 0.62), f = clamp((d.t - n * 0.62) / 0.4, 0, 1), at = [0.86, 0.54, 0.26, 0.05]; if (n !== was && n < 4) say('step', 0.55 - n * 0.08); if (n >= 3) { d.u = d.go * 0.05; turn(2); } else d.u = d.go * lerp(at[n], at[n + 1], f * f * (3 - 2 * f)); break; }
      case 2: if (look) { d.seen += dt; if (away < 6) this.met.feet += dt; } d.calm = away < 1.5 && P.speed < 0.25 && look ? d.calm + dt : Math.max(0, d.calm - dt); if (d.calm > 2.4 || d.seen > 11) { turn(3); say('switch', 0.8); d.lit = 0; } else if (d.off > 7 || away > 9) { turn(4); d.u = 9; d.end = this.last = t; } break;
      case 3: if (look && away < 8) this.met.dark += dt; if ((d.off > 4 && away > 2.6) || away > 8) { d.lit = 1; d.u = 9; say('switch', 0.35); turn(4); d.end = this.last = t; } break;
      case 4: if (t - d.end > 400 && d.off > 5) turn(0); break;
    } this.lit = d.lit;
  }

  /** what there is at the other end is somebody who walks up to a telephone, and stands there, and says nothing either */
  private phone(c: Call, dt: number): void {
    const P = this.G.P, d = Math.hypot(c.p.x - P.x, c.p.z - P.z), y = c.p.y; if (d > 1.9) { c.calm = 0; return; } this.met.call += dt; c.calm = P.speed < 0.15 ? c.calm + dt : 0; if (c.k) return;
    if (c.calm > 9.5 && !c.said) { c.said = true; this.noise('breath', c.p.x, y, c.p.z, 1); } if (c.calm > 12.5) { c.k = 1; this.noise('hang', c.p.x, y, c.p.z, 1); }
  }
  get call(): Call | null { return this.here.s === this.G.cur.s ? this.here.f : null; }

  update(dt: number): void { this.on = false; this.view = 0; this.lit = 1; if (this.G.cur.s!.tile) return; this.find(); if (this.here.g) this.glass(this.here.g, dt); if (this.here.d) this.door(this.here.d, dt); if (this.here.f) this.phone(this.here.f, dt); }

  /** for the renderer: the glass they can see, from the side they are on */
  pane(): FrameOpts['pane'] {
    const g = this.here.g, v = this.view, G = this.G, q = G.cur; if (!g || !v || !q.g || this.here.s !== q.s) return null; const f = v * g.from, dx = g.ix * f, dz = g.iz * f, X = g.x - dx * (HALF + 0.012), Z = g.z - dz * (HALF + 0.012), V = this.V;
    for (const [i, u] of [0, -0.42, 0.42].entries()) V.compute360(q.s!, g.x + dx * (HALF + 0.3) + g.rx * u * g.w, g.z + dz * (HALF + 0.3) + g.rz * u * g.w, 16, 400, i > 0);
    const seen = g.who.filter((o) => o.e * v > 0), near = Math.min(3, ...seen.map((o) => Math.abs(o.e) - HALF)), folk = seen.map((o): Body => { const [x, z] = this.world(g, o.u, o.e), c = this.cell(x, z), y = c < 0 ? g.y : floorAt(q.s!, c, x, z) / 100, L = Math.hypot(x - G.P.x, z - G.P.z); return { x, y, z, yaw: o.yaw, size: o.size, phase: o.gait, step: o.stride, nod: g.k === 1 ? 0 : Math.atan2(G.P.eye - y - 1.6 * o.size, Math.max(0.8, L)), veil: o.veil, light: G.others.light(x, z), on: 3, arm: g.hand * (g.k === 6 ? 1 : -1) }; });
    const lit = folk[0]?.light ?? [0, 0, 0], [px, pz] = [X - G.P.x, Z - G.P.z], k = clamp((17 - Math.hypot(px, pz)) / 4, 0, 1), mark = (o: [number, number, number, number], s: number): number[] => [o[0] * v + g.w / 2, o[1] - g.s, o[2] * v, o[3] * s];
    return { g: q.g, at: [X, g.y + g.s + g.h / 2, Z], yaw: Math.atan2(-dx, dz), w: g.w, h: g.h, vis: V, folk, away: [g.far[f > 0 ? 0 : 1], Math.max(0.1, near - 0.13)], k, hands: g.hand > 0.002 && seen.length ? [mark([g.hu, g.hv, 0.1, g.hand], v)] : [], prints: g.prints.map((o) => mark(o, v)), light: lit, palm: G.others.light(X - dx * 0.5, Z - dz * 0.5).map((v, i) => v * 0.7 + lit[i] * 0.3) };
  }
  /** whose feet are behind the door */
  feet(): number[] { const d = this.here.d; return d && this.here.s === this.G.cur.s && d.k > 0 && d.k < 4 ? [d.x + d.rx * d.u, d.z + d.rz * d.u, 0.095, 1] : [0, 0, 0, 0]; }
}
