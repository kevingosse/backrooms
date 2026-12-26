/**
 * Whoever walks through the light of a projector is in the picture as well. It stands in the hall, behind the last row (gen/halls.ts, gen/decor.ts), and
 * throws their shadow on the screen: as large as a house if they stand close to it. That is only how light is, and one gets used to it.
 *
 * But now and then there is somebody else in the light. One hears them come along the row and sees them on the screen, until they stand beside one's own
 * shadow and put a hand on its shoulder. In the hall there is nobody, and whenever one has looked round for them they have got further. Or they have been
 * there already while it was dark between two reels. Or it is one's own shadow that is a little late, or has somewhere else to be. And from behind a screen
 * that stands by itself one can see that somebody is standing in front of it, until one goes round it.
 *
 * Where everybody is is measured from the screen: how far to the right of its middle (u), and how far in front of it (d). So it is still true when they are put somewhere else.
 */
import type { Iso } from '../core/iso.ts';
import { isoPX, isoPZ } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { picture } from '../gen/props_cinema.ts';
import { num } from '../gen/registry.ts';
import type { Body, FrameOpts } from '../render/renderer.ts';
import { SHOW, reel } from '../world/film.ts';
import { CELL, Sheet, floorAt } from '../world/sheet.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** a screen with a lamp in front of it: its middle, which way it faces, its lower edge, how large it is, how far away and how high the lamp is */
interface Beam { x: number; z: number; nx: number; nz: number; yaw: number; y: number; w: number; h: number; D: number; top: number; stand: boolean; room: number }
/** somebody in the light. psi: how far round they have turned from the screen, to the right */
interface One { u: number; d: number; psi: number; phase: number; step: number; nod: number; v: number; arm: number; turn: number; /** they hang from a ceiling that is so high (m), see upside.ts */ hang?: number }
export type Tale = 'comes' | 'light' | 'late' | 'leaves' | 'front';
interface Guest extends One { tale: Tale; b: Beam; side: number; state: number; t: number; age: number; seen: number; /** for how long they have looked at the picture, and away from it, and whether they have looked long enough for the next time to count */ look: number; away: number; ready: boolean }

/** how far apart they stand, how fast they walk along a row */
const LAT = 0.82, PACE = 0.6;
const WALK = 0, BESIDE = 1, HAND = 2, LEAVE = 3;
/** where the reels end that one can see anything on, and when there is nothing but light (s), see world/film.ts */
const LAST = 48, LIGHT = 92;

const like = (a: Beam, b: Beam): boolean => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 0.08;
/** where somebody is, seen from the screen, and back */
const from = (b: Beam, x: number, z: number): [number, number] => [(x - b.x) * b.nz - (z - b.z) * b.nx, (x - b.x) * b.nx + (z - b.z) * b.nz];
const to = (b: Beam, u: number, d: number): [number, number] => [b.x + b.nz * u + b.nx * d, b.z - b.nx * u + b.nz * d];
const turnTo = (a: number, t: number, k: number, dt: number): number => wrapPi(a + wrapPi(t - a) * (1 - Math.exp(-k * dt)));

export class Shade {
  /** for how many seconds they have seen: themselves in the picture, somebody else, a hand on their shoulder, that they are late, that they go without themselves, somebody in front of a screen they are behind, and themselves from above */
  met = { own: 0, beside: 0, hand: 0, late: 0, left: 0, front: 0, above: 0 }; dial = 0.5;
  /** steps, for those who listen */ heard: { x: number; y: number; z: number }[] = [];
  guest: Guest | null = null; /** their own, when it does what it wants */ gone: Guest | null = null; /** for how long it has been late, and by how much */ slow = -1; lag = 0;
  /** when it may go on */ due = 0; private r: RNG; private on: Beam | null = null; private tape: (One & { t: number })[] = []; private here = 0; private still = 0; private blind = 0; private check = 0; private told: Record<Tale, number> = { comes: 0, light: 0, late: 0, leaves: 0, front: 0 }; private show = -1; private known = new WeakMap<Sheet, Beam[]>();
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** all screens in there, and in a place without an end the next ones in every direction as well */
  private all(s: Sheet): Beam[] {
    let l = this.known.get(s); if (l) return l; l = []; for (const p of s.props) {
      if (p.type !== 'filmscreen' || !(num(p.p, 'bd', 0) > 0)) continue; const q = picture(p.p), a = (p.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), x = p.x - nx * q.z, z = p.z - nz * q.z, c = Math.floor((z + nz * 0.3) / CELL) * s.w + Math.floor((x + nx * 0.3) / CELL), t = s.tile;
      for (const i of t ? [-1, 0, 1] : [0]) for (const j of t ? [-1, 0, 1] : [0]) l.push({ x: x + i * (t?.w ?? 0) * CELL, z: z + j * (t?.h ?? 0) * CELL, nx, nz, yaw: a, y: p.y + q.y, w: q.w, h: q.h, D: num(p.p, 'bd', 0), top: p.y + num(p.p, 'bh', 1.2), stand: num(p.p, 'stand', 0) > 0, room: s.room[c] });
    } this.known.set(s, l); return l;
  }
  /** the one whose light they stand in, or the one they are behind */
  private find(behind = false): Beam | null {
    const G = this.G, s = G.cur.s!, l = this.all(s); if (!l.length) return null; const room = s.room[G.cell]; let best: Beam | null = null, bd = 1e9;
    for (const b of l) { if (b.room !== room) continue; const [u, d] = from(b, G.P.x, G.P.z); if (behind ? !b.stand || d > -0.35 || d < -9 || Math.abs(u) > b.w / 2 + 2.2 : d < 0.1 || d > b.D - 0.3 || Math.abs(u) > ((b.w / 2) * (b.D - d)) / b.D + 0.7) continue; if (Math.abs(d) < bd) { bd = Math.abs(d); best = b; } } return best;
  }
  private mine(b: Beam): One { const P = this.G.P, y = this.G.others.you(), [u, d] = from(b, P.x, P.z); return { u, d, psi: wrapPi(P.yaw - b.yaw - Math.PI), phase: y.phase, step: y.step, nod: y.nod ?? 0, v: P.speed, arm: 0, turn: 0, hang: P.head < 0 ? P.y : undefined }; }
  /** what they looked like so many seconds ago */
  private then(sec: number): One | null { const l = this.tape, t = this.G.time - sec; for (let i = l.length - 1; i >= 0; i--) if (l[i].t <= t) return l[i]; return l[0] ?? null; }
  private floor(x: number, z: number): number { const s = this.G.cur.s!, X = Math.floor(x / CELL), Z = Math.floor(z / CELL), c = Z * s.w + X; return X < 0 || Z < 0 || X >= s.w || Z >= s.h || !s.open[c] ? this.G.P.y : floorAt(s, c, x, z) / 100; }
  /** how high that part of them is which is h above their feet */ private high(b: Beam, o: One, h: number): number { const [x, z] = to(b, o.u, o.d); return o.hang === undefined ? this.floor(x, z) + h : o.hang - h; }
  private body(b: Beam, o: One): Body { const [x, z] = to(b, o.u, o.d); return { x, y: this.high(b, o, 0), hang: o.hang !== undefined, z, yaw: b.yaw + Math.PI + o.psi, size: 1, phase: o.phase, step: o.step, nod: o.nod, arm: o.arm, turn: o.turn, veil: 1, light: [0, 0, 0], on: 2 }; }

  /** is that point of the picture in view? */
  private sees(b: Beam, U: number, Y: number): boolean {
    const G = this.G, P = G.P, s = G.cur.s!, [x, z] = to(b, U, 0), [X, Z] = to(b, U, 0.4), c = Math.floor(Z / CELL) * s.w + Math.floor(X / CELL); if (!G.vis.has(c)) return false;
    const dx = x - P.camX, dz = z - P.camZ, l = Math.hypot(dx, dz); return Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) < Math.atan(G.tanV * G.aspect) * 0.94 && Math.abs(Math.atan2(Y - P.eyeY, l) - P.pitch) < Math.atan(G.tanV) * 1.1;
  }
  /** are they looking at where that one's head is in the picture, or would be? */
  private looks(b: Beam, o: One): boolean { const M = b.D / Math.max(0.3, b.D - o.d); return this.sees(b, clamp(o.u * M, -b.w / 2 + 0.2, b.w / 2 - 0.2), clamp(b.top + (this.high(b, o, 1.45) - b.top) * M, b.y + 0.2, b.y + b.h - 0.3)); }
  /** and is there anything of them in it? */
  private shown(b: Beam, o: One): boolean {
    if (o.d > b.D - 0.25) return false; const M = b.D / (b.D - o.d);
    return Math.abs(o.u * M) < b.w / 2 && [1.62, 1.3, 1].some((h) => { const Y = b.top + (this.high(b, o, h) - b.top) * M; return Y > b.y + 0.12 && Y < b.y + b.h && this.sees(b, o.u * M, Y); });
  }
  /** nobody is moved while there is somebody in the picture who would have to vanish for it */
  inTheWay(): boolean { const g = this.guest ?? this.gone; return !!g && this.looks(g.b, g); }
  moved(T: Iso, _a: Place, b: Place): void {
    const l = this.all(b.s!), at = (q: Beam): Beam | null => { const x = isoPX(T, q.x / CELL, q.z / CELL) * CELL, z = isoPZ(T, q.x / CELL, q.z / CELL) * CELL; return l.find((o) => Math.abs(o.x - x) + Math.abs(o.z - z) < 0.08) ?? null; };
    if (this.on && !(this.on = at(this.on))) { this.tape = []; this.lag = 0; this.slow = -1; } for (const k of ['guest', 'gone'] as const) { const g = this[k], q = g && at(g.b); if (g) { if (q) g.b = q; else this[k] = null; } }
  }

  /** what the projector sees, for whoever draws the picture */
  beam(): FrameOpts['beam'] {
    const G = this.G; if (G.demo || !G.cur.s) return null; const at = this.find(), b = this.guest?.b ?? at; if (!b || ![-0.48, -0.25, 0, 0.25, 0.48].some((k) => { const [x, z] = to(b, k * b.w, 0.4); return G.vis.has(Math.floor(z / CELL) * G.cur.s!.w + Math.floor(x / CELL)); })) return null;
    const folk: (Body | null)[] = [null, null], soft = [0, 0], put = (i: number, o: One | null): void => { if (!o || o.d > b.D - 0.16) return; folk[i] = this.body(b, o); soft[i] = Math.max(1.4 / 1408, (0.026 * o.d) / (b.D - o.d) / b.w); };
    if (at && like(at, b)) { put(0, this.gone ?? (this.lag > 0.02 ? this.then(this.lag) : this.mine(b))); if (folk[0] && !this.gone) folk[0].size = G.P.size; } put(1, this.guest); if (!folk[0] && !folk[1]) return null;
    return { lens: [b.x + b.nx * b.D, b.top, b.z + b.nz * b.D], at: [b.x, b.y + b.h / 2, b.z], yaw: b.yaw, w: b.w, h: b.h, folk, soft, k: [1, 1] };
  }

  /** along the row, to there. How far it still is */
  private walk(b: Beam, o: One, u: number, dt: number, fast: number): number {
    const left = u - o.u, a = Math.abs(left), k = Math.sign(left), was = Math.floor(o.phase / Math.PI); o.v = damp(o.v, a < 0.02 ? 0 : Math.min(fast, 0.16 + a * 1.5), 5, dt); const m = Math.min(a, o.v * dt); o.u += k * m; o.phase += m * 4.15; o.step = damp(o.step, clamp(o.v / 0.55, 0, 1) * 0.33, 8, dt); if (a > 0.1) o.psi = turnTo(o.psi, (k * Math.PI) / 2, 5, dt);
    if (Math.floor(o.phase / Math.PI) !== was) { const [x, z] = to(b, o.u, o.d); this.heard.push({ x, y: this.floor(x, z), z }); if (this.heard.length > 6) this.heard.shift(); } return a - m;
  }
  private rest(o: One, psi: number, dt: number): void { o.v = 0; o.step = damp(o.step, 0, 7, dt); o.psi = turnTo(o.psi, psi, 4, dt); }
  private half(b: Beam, d: number): number { return (b.w / 2) * Math.max(0.03, (b.D - d) / b.D); }
  /** on which side of them there is room in the light for somebody else. 0: on neither */
  private side(b: Beam, me: One): number { const h = this.half(b, me.d) - 0.1, l = [-1, 1].filter((k) => Math.abs(me.u + k * LAT) < h); return l.length > 1 && Math.abs(me.u) > 0.12 ? -Math.sign(me.u) : l.length ? this.r.pick(l) : 0; }
  private over(): void { const g = this.guest ?? this.gone; if (g && g.seen > 0.6) { this.told[g.tale]++; this.due = this.G.time + lerp(170, 70, this.dial) * this.r.range(0.7, 1.3); } else this.due = Math.max(this.due, this.G.time + 8); this.guest = this.gone = null; }

  /** it goes on. False: not here, or not now */
  begin(tale: Tale): boolean {
    const G = this.G, r = this.r, b = this.find(tale === 'front'); if (!b || this.guest || this.gone) return false; const me = this.mine(b), g: Guest = { ...me, tale, b, side: 0, state: WALK, t: 0, age: 0, seen: 0, look: 0, away: 0, ready: false, phase: r.next() * 6, step: 0, nod: -0.04, psi: 0, v: 0 };
    if (tale === 'late') { this.slow = 0; this.told.late++; return true; }
    if (tale === 'front') { g.u = clamp(me.u, -b.w / 2 + 0.7, b.w / 2 - 0.7); g.d = 0.95; g.side = me.u > 0 ? 1 : -1; this.guest = g; G.wait(25); return true; }
    if (tale === 'leaves') { g.side = Math.abs(me.u) > 0.1 ? Math.sign(me.u) : r.pick([-1, 1]); Object.assign(g, { psi: me.psi, phase: me.phase, step: me.step, nod: me.nod }); this.gone = g; G.wait(25); return true; }
    if (!(g.side = this.side(b, me))) return false; g.d = me.d + 0.03; if (tale === 'light') { g.u = me.u + g.side * LAT; g.state = BESIDE; g.t = -1.2; } else g.u = g.side * (this.half(b, me.d) + 2); this.guest = g; G.wait(25); return true;
  }

  update(dt: number): void {
    const G = this.G, P = G.P, b = this.find(), T = ((G.time % SHOW) + SHOW) % SHOW, [part] = reel(G.time), dark = part === 3 || part === 4 || part === 6; this.still = P.speed < 0.07 ? this.still + dt : 0;
    if (b && (!this.on || !like(this.on, b))) { this.tape = []; this.lag = this.here = 0; this.slow = -1; } this.on = b ?? (this.guest || this.gone ? this.on : null); const me = b ? this.mine(b) : null;
    if (b && me) { this.tape.push({ t: G.time, ...me }); while (this.tape.length > 2 && this.tape[1].t < G.time - 2.2) this.tape.shift(); if (!dark && this.shown(b, me) && !this.gone) { this.met.own += dt; this.here += dt; if (me.hang !== undefined) this.met.above += dt; } } else this.here = 0;
    if (this.slow >= 0) { // a little later every second, so that nobody sees it begin
      this.slow += dt; this.lag = clamp(this.lag + (this.slow < 45 ? 0.11 : -0.11) * dt, 0, 1.15); if (b && me && this.lag > 0.55 && !dark && P.speed > 0.35 && this.shown(b, me)) this.met.late += dt; if (this.slow > 46 && !this.lag) { this.slow = -1; this.due = Math.max(this.due, G.time + 12); }
    }
    const g = this.guest, m = this.gone; if (g) { if (g.tale === 'front') this.before(g, dt, dark); else this.play(g, dt, b && me && like(b, g.b) ? me : null, dark, part); } if (m) this.without(m, dt, b && me && like(b, m.b) ? me : null, dark); if (g || m) return;
    if (P.size < 0.9 || G.upside.on || G.plunge.on || G.across.on || G.peep.k || G.lift.folk().length || G.others.list.some((q) => q.veil > 0)) return;
    // while it is dark between who made it and the end of it
    const n = Math.floor(G.time / SHOW); if (b && me && T > LIGHT - 0.5 && T < LIGHT - 0.1 && this.show !== n) { this.show = n; if (this.met.own > 2 && this.slow < 0 && (!this.told.light || (G.time > this.due && this.r.chance(0.6))) && this.begin('light')) return; }
    if ((this.check -= dt) > 0) return; this.check = 0.25; if (G.time < this.due) return;
    const q = b ? null : this.find(true); if (q) { const at: One = { ...this.mine(q), d: 0.95 }; at.u = clamp(at.u, -q.w / 2 + 0.7, q.w / 2 - 0.7); this.blind = this.looks(q, at) ? 0 : this.blind + 0.25; if (this.blind > 0.4 && (!this.told.front || this.r.chance(0.05))) this.begin('front'); return; } this.blind = 0;
    if (!b || !me || this.met.own < 3.5 || this.here < 2 || this.slow >= 0 || !this.shown(b, me)) return; const w = (t: Tale): number => 1 / (1 + 4 * this.told[t]), left = T < LAST ? LAST - T : 0, l: [Tale, number][] = []; if (left < 12) return; /* it is over before there is nothing but light */ l.push(['late', 0.7 * w('late')]); if (left > 16 && this.side(b, me)) l.push(['comes', 2 * w('comes')]); if (this.still > 2) l.push(['leaves', 1.6 * w('leaves')]);
    if (this.r.chance(0.09)) this.begin(this.r.weighted(l));
  }

  /** somebody has come along the row, or was there when the light came on */
  private play(g: Guest, dt: number, me: One | null, dark: boolean, part: number): void {
    const G = this.G, b = g.b; if (dark && !(g.tale === 'light' && part === 4)) return this.over(); /* when there is something to see again they are not there any more */ g.age += dt; g.t += dt; G.wait(4);
    const look = !dark && this.looks(b, g), goal = me ? me.u + g.side * LAT : g.u, off = me ? Math.hypot(goal - g.u, me.d - g.d) : 0;
    if (look && this.shown(b, g)) { g.seen += dt; this.met.beside += dt; if (Math.abs(g.arm) > 1.7) this.met.hand += dt; } if (look) { g.look += dt; g.away = 0; if (g.look > 0.4) g.ready = true; } else if (!dark) { g.away += dt; g.look = 0; }
    if (g.away > 0.5 && g.ready) { // they have looked round. There was nobody, and now there is
      g.ready = false; if (!me || g.state > BESIDE) return this.over(); Object.assign(g, { u: goal, d: me.d + 0.03, psi: 0, v: 0, step: 0 }); if (g.state === WALK) { g.state = BESIDE; g.t = 0.9; } else { g.state = HAND; g.t = 1.4; g.arm = 2 * g.side; g.turn = -0.95 * g.side; }
    }
    if (g.state === WALK) { g.arm = 0; g.turn = damp(g.turn, 0, 4, dt); if (me) g.d = damp(g.d, me.d + 0.03, 3, dt); if (!me && g.age > 3) { g.state = BESIDE; g.t = 0; } else if (this.walk(b, g, goal, dt, g.seen > 6 ? 1.15 : PACE) < 0.03) { g.state = BESIDE; g.t = Math.min(g.t, 0); } return; }
    if (g.state === LEAVE) { g.arm = Math.abs(g.arm) > 1.02 ? g.side * Math.max(1, Math.abs(g.arm) - dt * 1.6) : 0; g.turn = damp(g.turn, 0, 3, dt); if (g.arm) this.rest(g, 0, dt); else if (this.walk(b, g, g.side * (this.half(b, g.d) + 0.9), dt, PACE) < 0.03) this.over(); return; }
    this.rest(g, 0, dt); if (!me) { g.arm = Math.abs(g.arm) > 1.02 ? g.side * Math.max(1, Math.abs(g.arm) - dt * 2) : 0; if ((g.t = Math.max(g.t, 6)) && (g.look > 3.5 || g.age > 60)) g.state = LEAVE; return; } // they stay where they are, and wait a while
    if (off > 0.32) { if (g.arm) { g.arm = Math.abs(g.arm) > 1.05 ? g.side * Math.max(1, Math.abs(g.arm) - dt * 2.6) : 0; return; } if (off > 0.45 || this.still > 0.4) { g.state = WALK; g.t = 0; } return; }
    if (g.t > 1) g.turn = damp(g.turn, -0.95 * g.side, 2.2, dt); if (g.state === BESIDE) { if (g.t > 2.9) { g.state = HAND; g.t = 0; } return; }
    const e = clamp(g.t / 1.3, 0, 1); if (g.t < 9) g.arm = g.side * (1.001 + 0.999 * e * e * (3 - 2 * e)); else g.state = LEAVE;
  }

  /** their own has somewhere else to be */
  private without(m: Guest, dt: number, me: One | null, dark: boolean): void {
    const b = m.b, look = this.looks(b, { ...m, u: clamp(m.u, -this.half(b, m.d), this.half(b, m.d)) }); this.G.wait(4); m.t += dt; if (!dark && look && m.state < 2) { m.seen += dt; if (m.state === 1 || Math.abs(m.u - (me?.u ?? m.u)) > 0.3) this.met.left += dt; } m.away = look ? 0 : m.away + dt; if (!me || m.away > 0.6) return this.over(); // as soon as they look again it is as if nothing had been
    const end = m.side * (this.half(b, m.d) + 0.8); m.nod = damp(m.nod, 0, 3, dt); if (m.state === 0) { if (this.walk(b, m, end, dt, 0.8) < 0.03) { m.state = 1; m.t = 0; } } else if (m.state === 1) { this.rest(m, m.psi, dt); if (m.t > 10) { m.state = 2; m.d = me.d; } }
    else { m.d = damp(m.d, me.d, 4, dt); if (this.walk(b, m, me.u, dt, 0.9) < 0.06) { m.psi = turnTo(m.psi, me.psi, 7, dt); m.nod = damp(m.nod, me.nod, 6, dt); if (Math.abs(wrapPi(m.psi - me.psi)) < 0.06) this.over(); } }
  }

  /** they are behind it, and somebody is in front of it */
  private before(g: Guest, dt: number, dark: boolean): void {
    const G = this.G, b = g.b, [u, d] = from(b, G.P.x, G.P.z), look = this.looks(b, g); g.age += dt; if (d > -0.3 || d < -11) return this.over(); if (look) { g.away = 0; if (!dark && this.shown(b, g)) { g.seen += dt; this.met.front += dt; } } else g.away += dt;
    if ((g.seen > 0.8 && g.away > 0.6) || g.age > 60) return this.over(); if (g.state === WALK) { this.rest(g, 0, dt); g.turn = damp(g.turn, clamp(Math.atan2(u - g.u, g.d - d), -0.9, 0.9), 1.6, dt); if (g.seen > 8) { g.state = LEAVE; g.side = u > g.u ? -1 : 1; } } else { g.turn = damp(g.turn, 0, 3, dt); if (this.walk(b, g, g.side * (this.half(b, g.d) + 0.8), dt, PACE) < 0.03) this.over(); }
  }
}
