/**
 * The machine for rooms. What goes round behind its glass is no picture. It is a room they know, the whole of it, with everything that stands in it, at a
 * sixteenth of its size. The first time somebody has left something red in there, and what comes out is not the colour it was any more. The second time they
 * have used bleach. And then it is the room with the machine in it, and whoever stands in front of that one looks at somebody who stands in front of it.
 *
 * The windows of that room look out at the drum it is in.
 *
 * How it moves only depends on for how long it has been running: a run one way, a rest in which one can see what it is, and a run the other way.
 */
import { M4, V3, clamp, lerp, m4, m4inv, m4mul, smooth } from '../core/math.ts';
import { IDENT } from '../core/iso.ts';
import { hashInts } from '../core/rng.ts';
import { BIOMES, CLEAR } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import { BIG } from '../gen/props_laundry.ts';
import type { FrameOpts, GpuSheet, Moves, Piece } from '../render/renderer.ts';
import { M } from '../world/mats.ts';
import { CELL, PropInst, Sheet } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** a run and the rest after it (s), how long it takes to get going, and how often what is in it falls down in one run */
const RUN = 6.8, REST = 3.2, SPAN = RUN + REST, EASE = 1.2, FALLS = 4;
/** what is in it is carried up on one side, for so long (as a part of the time from one fall to the next), and so far round. A rest: how far it leans towards whoever looks in */
const LIFT = 0.66, UP = 2.25, LEAN = 0.62;
/** how large a room is in there, from its middle to its corners (m), and how long it takes until the colour has come out of one thing and gone into the other (s) */
const SIZE = 0.42, SOAK = 17;
export interface Tub { /** which one they know it as */ id: string; p: Place; /** what becomes of it, see Sheet.dye */ dye: number }
export interface Thud { x: number; y: number; z: number; v: number; /** it is this room that has come down */ own: boolean }

/** how far it has come after t seconds: which run it is, how often it has fallen, which way it goes and how fast it is, 0 to 1. And for how long it has been at rest */
function run(t: number): { n: number; q: number; dir: number; v: number; still: number } {
  const n = Math.floor(t / SPAN), s = Math.min(RUN, t - n * SPAN), all = RUN - EASE, d = s < EASE ? (s * s) / (2 * EASE) : s < RUN - EASE ? s - EASE / 2 : all - ((RUN - s) * (RUN - s)) / (2 * EASE);
  return { n, q: (d / all) * FALLS, dir: n & 1 ? -1 : 1, v: clamp(Math.min(s / EASE, (RUN - s) / EASE), 0, 1), still: Math.max(0, t - n * SPAN - RUN) };
}
const rnd = (a: number, b: number): number => (hashInts(a, b, 4177) % 4096) / 4096;
/** how it lies after so many falls: how far it leans towards them, and which side of it is in front */
const lies = (n: number): [number, number] => [n % FALLS ? lerp(0.15, 1.2, rnd(n, 1)) : LEAN + 0.12 * (rnd(n, 1) - 0.5), n * 0.8 + 1.1 * rnd(n, 2)];
/** round the axis of the drum by a, leaning towards -z by b, round itself by c. The other way of writing it: where x, y and z go */
function turned(a: number, b: number, c: number): [V3, V3, V3] {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c), f = (x: number, y: number, z: number): V3 => { const X = x * cc + z * sc, Z = -x * sc + z * cc, Y = y * cb + Z * sb; return [X * ca - Y * sa, X * sa + Y * ca, -y * sb + Z * cb]; };
  return [f(1, 0, 0), f(0, 1, 0), f(0, 0, 1)];
}
/** how far something can go in direction (x, y) until one of its corners touches the drum */
function until(O: [V3, V3, V3], h: V3, x: number, y: number): number {
  let m = 1e9; for (let i = 0; i < 8; i++) { const a = i & 1 ? h[0] : -h[0], b = i & 2 ? h[1] : -h[1], c = i & 4 ? h[2] : -h[2], X = O[0][0] * a + O[1][0] * b + O[2][0] * c, Y = O[0][1] * a + O[1][1] * b + O[2][1] * c, p = X * x + Y * y; m = Math.min(m, -p + Math.sqrt(Math.max(0, p * p - X * X - Y * Y + (BIG.r - 0.012) ** 2))); } return Math.max(0, m);
}
const frame = (O: [V3, V3, V3], at: V3, k = 1): M4 => { const m = m4(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i * 4 + j] = O[i][j] * k; m[12] = at[0]; m[13] = at[1]; m[14] = at[2]; return m; };
const shift = (v: V3): M4 => { const m = m4(); m[12] = -v[0]; m[13] = -v[1]; m[14] = -v[2]; return m; };
const place = (o: PropInst): M4 => { const a = (o.yaw * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a); return frame([[c, 0, n], [0, 1, 0], [-n, 0, c]], [o.x, o.y, o.z]); };
const times = (m: M4, v: V3): V3 => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];

/** what has to be known about a room before it can be washed: its cells, its middle, half its size, and how much smaller it has to be */
interface Load { room: VisibleSet; mid: V3; half: V3; k: number; top: number; fog: number[]; soak: number[]; bright: number }
interface Machine { p: Place; o: PropInst; mesh: number; m: M4; rev: number; /** what turns in it, and what should not be in it: back to where it was made, and everything else is left out */ drum: Part | null; sock: Part | null; /** neither of them is where it was made */ hide: Moves; /** the windows, if it is this room that is in there */ panes: number[] }
interface Part { i: number; back: M4; lone: Moves }

export class Laundry {
  /** for how many seconds they have seen: a room they know in there, one that has changed its colour in front of their eyes, and themselves */
  met = { room: 0, red: 0, pale: 0, self: 0, out: 0 };
  heard: Thud[] = []; /** how fast it is going, 0 to 1, and where it is. For the sound */ speed = 0; at: V3 | null = null;
  /** how much of the colour has come out, by version */
  private soak = [0, 0, 0, 0]; private t0 = -1; private last = -1; private m: Machine | null = null; private cur: Place | null = null; private jolt = 9; private loads = new WeakMap<Sheet, Load>();
  constructor(private G: Game) {}

  /** the one that is running in here, if there is one */
  private find(p: Place): Machine | null {
    const s = p.s!, g = p.g!, i = s.props.findIndex((o) => o.type === 'roomwash' && o.p.on !== 0); if (i < 0) return null; const o = s.props[i], l = g.b.propMeshes, hide: Moves = new Map();
    const part = (type: string): Part | null => { const k = l.findIndex((q) => { const e = s.props[q.prop]; return e.type === type && Math.hypot(e.x - o.x, e.z - o.z) < 1.3; }); if (k < 0) return null; hide.set(k, null); return { i: k, back: m4inv(m4(), place(s.props[l[k].prop])), lone: new Map(l.flatMap((_, j) => (j === k ? [] : [[j, null] as const]))) }; };
    return { p, o, mesh: l.findIndex((q) => q.prop === i), m: place(o), rev: +(o.p.v ?? 0), drum: part('washdrum'), sock: part('redsock'), hide, panes: l.flatMap((q, i) => (s.props[q.prop].type === 'window' && s.props[q.prop].p.st === 5 ? [i] : [])) };
  }
  /** its glass is on the screen: nothing that is in there can be anywhere else */
  get seen(): boolean { const m = this.m; return !!m && m.p === this.G.cur && m.mesh >= 0 && m.p.g!.b.propMeshes[m.mesh].cells.some((c) => this.G.vis.has(c)); }
  /** one of the windows through which one sees where this room is */
  get out(): boolean { const m = this.m; return !!m && m.p === this.G.cur && m.panes.some((i) => m.p.g!.b.propMeshes[i].cells.some((c) => this.G.vis.has(c))); }
  /** it is running, and this is the room it is in */
  get on(): boolean { return !!this.m && this.m.p === this.G.cur; }

  /** all that is known about what is in it */
  private load(p: Place): Load {
    const s = p.s!, had = this.loads.get(s); if (had) return had; const id = s.tags.attractorRoom as number, l: number[] = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let c = 0; c < s.open.length; c++) { if (!s.open[c] || s.room[c] !== id || s.fMat[c] === M.nothing) continue; l.push(c); const x = c % s.w, z = (c / s.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); y0 = Math.min(y0, s.floorH[c]); y1 = Math.max(y1, s.ceilH[c]); }
    y0 = Math.max(y0, -200); y1 = Math.min(y1, y0 + 480); const half: V3 = [((x1 - x0) * CELL) / 2, (y1 - y0) / 200, ((z1 - z0) * CELL) / 2], R = s.rooms.find((q) => q.id === id), B = BIOMES[R?.biome ?? p.spec.biome], m = moodOf(R), f = m?.fog ?? B.fog;
    const o: Load = { room: new VisibleSet().only(s, l), mid: [((x0 + x1) / 2) * CELL, (y0 + y1) / 200, ((z0 + z1) / 2) * CELL], half, k: SIZE / Math.hypot(...half), top: y1 / 100 - 0.1, fog: [...f], soak: [...(m?.water ?? B.water ?? CLEAR)], bright: m?.bright ?? B.bright }; this.loads.set(s, o); return o;
  }
  /** they are drawn where they are now, and not where they were made */
  moves(g: GpuSheet): Moves | undefined { const m = this.m; return m && m.p === this.G.cur && m.p.g === g ? m.hide : undefined; }

  /** where a room lies in there after so many seconds: from its own measures to those of the drum */
  private lie(L: Load, t: number): M4 {
    const { n, q, dir } = run(t), i = Math.min(FALLS, Math.floor(q + 1e-6)), f = q - i, h: V3 = [L.half[0] * L.k, L.half[1] * L.k, L.half[2] * L.k], N = n * FALLS + i, [a0, c0] = lies(N), [a1, c1] = lies(N + 1); let O: [V3, V3, V3], x: number, y: number;
    if (f < LIFT || i >= FALLS) { const a = i >= FALLS ? 0 : (UP * f) / LIFT; O = turned(dir * (i * Math.PI + a), a0, c0); const r = until(O, h, dir * Math.sin(a), -Math.cos(a)); x = dir * Math.sin(a) * r; y = -Math.cos(a) * r; }
    else {
      const u = (f - LIFT) / (1 - LIFT), e = smooth(0, 1, u), A = turned(dir * (i * Math.PI + UP), a0, c0), B = turned(dir * (i + 1) * Math.PI, a1, c1), r0 = until(A, h, dir * Math.sin(UP), -Math.cos(UP)), r1 = until(B, h, 0, -1); O = turned(dir * (i * Math.PI + lerp(UP, Math.PI, u)), lerp(a0, a1, e), lerp(c0, c1, e));
      x = lerp(dir * Math.sin(UP) * r0, 0, u); y = lerp(-Math.cos(UP) * r0, -r1, u * u); const d = Math.hypot(x, y), w = d > 1e-4 ? until(O, h, x / d, y / d) : 1; if (d > w) { x *= w / d; y *= w / d; }
    }
    return m4mul(m4(), frame(O, [x, y, 0], L.k), shift(L.mid));
  }
  /** where everything is at the moment, for somebody whose eye is there. deep: how often it may be in itself */
  private parts(eye: V3, tub: Tub | null, rev: number, deep: number): Piece[] {
    const m = this.m!, G = this.G, t = G.time - this.t0, { n, q, dir } = run(t), g = m.p.g!, mid = m4mul(m4(), m.m, frame([[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, BIG.y, BIG.mid])), out: Piece[] = [], put = (M1: M4, e: Omit<Piece, 'm' | 'eye'>): V3 => { const w = m4mul(m4(), mid, M1), at = times(m4inv(m4(), w), eye); out.push({ ...e, m: w, eye: at }); return at; };
    const lone = (e: Part) => ({ g, k: 1, free: IDENT, vis: null, move: e.lone }), far = (UP / LIFT) * (n & 1 ? FALLS - q : q); if (m.drum) put(m4mul(m4(), frame(turned(far, 0, 0), [0, 0, 0]), m.drum.back), lone(m.drum));
    if (tub?.p.g && tub.p.s) {
      const L = this.load(tub.p), s = tub.p.s, M1 = this.lie(L, t), was = tub.p.spec.attractor?.dye ?? 0, self = tub.p === m.p, w = m4mul(m4(), mid, M1), at = times(m4inv(m4(), w), eye);
      out.push({ g: tub.p.g, m: w, eye: at, k: L.k, free: tub.p.free, vis: L.room, top: L.top, lamp: G.lamps(+(s.tags.film ?? 0), 0), fog: L.fog, soak: L.soak, gain: self ? 1 : clamp(L.bright / Math.max(0.2, G.bright), 0.4, 2.5), dye: tub.dye && was !== tub.dye ? [tub.dye, smooth(0, 1, this.soak[rev])] : undefined, folk: self ? [G.others.you()] : [], parts: self && deep > 0 ? this.parts(at, tub, rev, deep - 1) : undefined });
    }
    if (m.sock) { /* somebody has not looked closely enough */
      const e = q + 0.37 * Math.sin((Math.PI * q) / FALLS), j = Math.min(FALLS, Math.floor(e + 1e-6)), z = e - j, S = 0.42, W = 2.65, R = 0.4, a = j >= FALLS ? 0 : (W * z) / S; let x: number, y: number, b: number; if (z < S || j >= FALLS) { x = dir * Math.sin(a) * R; y = -Math.cos(a) * R; b = a; } else { const u = (z - S) / (1 - S); x = dir * Math.sin(W) * R * (1 - u); y = lerp(-Math.cos(W) * R, -R, u * u); b = lerp(W, Math.PI * 2, u); }
      put(m4mul(m4(), frame(turned(dir * b + 1.2, 0.25 + 0.3 * Math.sin(e * 2.1), 0.9 + 0.5 * Math.sin(e * 1.3)), [x, y, -0.385], 0.92), m.sock.back), lone(m.sock));
    }
    return out;
  }

  /** what is drawn behind the glass, and what is on it */
  view(): FrameOpts['drum'] {
    const m = this.m, G = this.G; if (!m || m.p !== G.cur || !this.seen) return null; const e = G.pose(); return { parts: this.parts([e.x, e.y, e.z], this.tub(m), m.rev, 1), suds: this.suds(m.rev) };
  }
  /** how high the water is, how it leans, how much foam there is on it, and how red it is. In halves of the glass */
  private suds(rev: number): number[] {
    const t = this.G.time - this.t0, { v, dir, still } = run(t), k = clamp(t / 12, 0, 1); return [-0.42 + 0.07 * v, dir * (0.2 * v + 0.04 * v * Math.sin(t * 3.7)) + (still > 0 ? dir * 0.1 * Math.exp(-1.7 * still) * Math.cos(5 * still) * smooth(0, 0.2, still) : 0), lerp(0.12, rev === 1 ? 0.42 : 0.3, k), rev === 0 ? smooth(0, 0.55, this.soak[0]) : 0];
  }
  /** and what is outside, if it is this room, see TUB in render/yard.ts */
  outlook(): number[] | null {
    const m = this.m, G = this.G, P = G.P; if (!m || m.p !== G.cur || !m.panes.length || !(this.out || this.seen)) return null; const t = G.time - this.t0, { n, q } = run(t), M1 = this.lie(this.load(m.p), t), S = this.suds(m.rev), a = (m.o.yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), x = P.x - m.o.x, z = P.z - m.o.z, fx = Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    return [M1[0], M1[4], M1[8], M1[12], M1[1], M1[5], M1[9], M1[13], M1[2], M1[6], M1[10], M1[14], ((UP / LIFT) * (n & 1 ? FALLS - q : q)) % (Math.PI * 2), S[0] * BIG.glass, S[1], S[2], x * c + z * s, z * c - x * s, fx * c + fz * s, fz * c - fx * s, P.gait, P.stride, this.slid[0], this.slid[1]];
  }
  /** how far what sticks to the glass of the windows has come: down, wherever that is at the moment */ private slid = [0, 0];
  private tub(m: Machine): Tub | null { return m.rev === 2 ? { id: 'laundry', p: m.p, dye: 0 } : this.G.tub(m.rev, this.soak[m.rev] >= 1); }

  update(dt: number): void {
    const G = this.G, p = G.cur; if (p !== this.cur) { this.cur = p; const m = this.find(p); if (m && (!this.m || this.m.rev !== m.rev)) this.t0 = G.time; this.m = m; this.last = -1; }
    const m = this.m; this.speed = 0; this.at = null; if (!m || m.p !== p) return; if (this.t0 < 0) this.t0 = G.time;
    if (m.panes.length && this.out) { const M1 = this.lie(this.load(p), G.time - this.t0), k = Math.hypot(M1[1], M1[5], M1[9]) || 1, o = p.s!.props[p.g!.b.propMeshes[m.panes[0]].prop], a = (o.yaw * Math.PI) / 180; this.slid[0] += ((M1[1] * Math.cos(a) + M1[9] * Math.sin(a)) / k) * dt * 0.13; this.slid[1] -= (M1[5] / k) * dt * 0.13; const d = Math.hypot(o.x - G.P.x, o.z - G.P.z); if (d < 6 && Math.cos(G.P.yaw - Math.atan2(o.x - G.P.x, -(o.z - G.P.z))) > 0.8) this.met.out += dt; }
    const at = times(m.m, [0, BIG.y, -BIG.d]), t = G.time - this.t0, { n, q, v } = run(t), d = Math.hypot(at[0] - G.P.x, at[2] - G.P.z), tub = this.tub(m), front = (G.P.x - at[0]) * -m.m[8] + (G.P.z - at[2]) * -m.m[10] > 0.15; this.at = at; this.speed = v;
    // it is heavy, and one hears it come down. If it is this room, that is not all
    const lands = n * FALLS + Math.min(FALLS, Math.floor(q + 1e-6)); if (this.last >= 0 && lands > this.last) { const hard = clamp(0.35 + v * 0.65, 0, 1); this.heard.push({ x: at[0], y: at[1] - 0.3, z: at[2], v: hard, own: m.rev === 2 }); if (m.rev === 2) this.jolt = 0; } this.last = lands;
    if (m.rev === 2 && this.jolt < 1.2) { this.jolt += dt; G.P.sway = -0.02 * Math.exp(-6 * this.jolt) * Math.cos(26 * this.jolt); }
    if (!this.seen || !front || d > 9) return; const face = Math.cos(G.P.yaw - Math.atan2(at[0] - G.P.x, -(at[2] - G.P.z))) > 0.6; if (!face) return;
    if (m.rev < 2) this.soak[m.rev] = Math.min(1, this.soak[m.rev] + dt / SOAK); if (tub && d < 4.5) { this.met.room += dt; if (m.rev === 0 && this.soak[0] > 0.6) this.met.red += dt; if (m.rev === 1 && this.soak[1] > 0.6) this.met.pale += dt; if (m.rev === 2) this.met.self += dt; }
  }
}
