/**
 * THE MACHINE (gen/machine.ts, world/vend.ts). It goes on when somebody comes. What is behind its glass are rooms, each of them as large as a hand and as it is at the moment: they are in a place that nobody
 * ever gets to (gen/stock.ts), and from there they are drawn into their cartons.
 *
 * One does not have to press anything. Whoever looks at one of them for long enough has chosen it. The coils turn, it leans over the edge, is stuck for a moment, and falls. From then on it is the
 * room that all ways out of here lead to, and what stood in it does not stand any more.
 *
 * And in one of them somebody stands in front of a machine.
 */
import { M4, V3, clamp, m4, m4inv, m4mul } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { BIOMES, CLEAR } from '../gen/biomes.ts';
import { moodOf } from '../gen/halls.ts';
import { coilAt } from '../gen/props_vend.ts';
import { stands } from '../gen/topple.ts';
import type { GpuSheet, Moves, Piece, Turn } from '../render/renderer.ts';
import { M } from '../world/mats.ts';
import { CELL, HALF, PropInst, Sheet } from '../world/sheet.ts';
import { CARD, CASE, Fall, INNER, Lie, PANE, SLOTS, TRAY, code, fall, inSlot, slot } from '../world/vend.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';
import { strike } from './sensor.ts';
import type { Place } from './world.ts';

/** the place with the rooms in it, and which one of them is in which slot. Below 0: none of them, but this very room (SELF), or nothing at all (NONE) */
export interface Stock { p: Place; at: number[] }
export const SELF = -2, NONE = -1;
/** how close they have to be, and for how long they have to look at one of them until that is what they want (m, s) */
const NEAR = 2.3, LONG = 4.6, /** from how far away it notices that somebody is coming (m) */ WAKES = 11;

/** one of the rooms: its cells, the middle of the side that is open, on the floor, how much smaller than it is it is in there, and what stands loose in it */
interface Isle { vis: VisibleSet; x: number; y: number; z: number; k: number; top: number; fog: number[]; soak: number[]; bright: number; loose: [number, number][] }
interface Slot { i: number; of: string; box: number; coils: [number, number][]; h: number; d: number }
interface Case { p: Place; o: PropInst; mesh: number; m: M4; back: M4; slots: Slot[]; codes: Map<string, number>; key: string }
export interface Noise { k: 'on' | 'code' | 'taken' | 'coil' | 'leans' | 'slips' | 'down'; x: number; y: number; z: number; v: number }

const frame = (O: [V3, V3, V3], at: V3, k = 1): M4 => { const m = m4(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i * 4 + j] = O[i][j] * k; m[12] = at[0]; m[13] = at[1]; m[14] = at[2]; return m; };
const place = (o: PropInst): M4 => { const a = (o.yaw * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a); return frame([[c, 0, n], [0, 1, 0], [-n, 0, c]], [o.x, o.y, o.z]); };
const times = (m: M4, v: V3): V3 => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
const along = (m: M4, v: V3): V3 => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]];

export class Vend {
  dial = 0.5; /** they have looked at one from close by, seen one fall, and themselves in there (s) */ met = { look: 0, fall: 0, self: 0 };
  heard: Noise[] = []; /** where it is, for whatever can be heard of it all the time, and whether its coils are turning */ at: V3 | null = null; turning = 0;
  /** in which of the slots there is nothing any more, by machine */ private sold = new Map<string, Set<number>>(); private gone = new Set<number>();
  private m: Case | null = null; private cur: Place | null = null; private stock: Stock | null = null; /** since when it has been on */ private since = -1; private waited = 0;
  /** what they are looking at, for how long already, and for how long not any more */ private pick = NONE; private dwell = 0; private lost = 0;
  /** what is on its way out */ private run: { s: Slot; t: number; f: Fall } | null = null; private shook = -9;
  private isles = new WeakMap<Sheet, Isle[]>(); private r: RNG;
  constructor(private G: Game, private seed = 1) { this.r = new RNG(seed); }

  private find(p: Place): Case | null {
    const s = p.s!, l = p.g!.b.propMeshes, j = s.props.findIndex((q) => q.type === 'vendcase' && q.p.on !== 0); if (j < 0) return null; const o = s.props[j], slots: Slot[] = Array.from({ length: SLOTS }, (_, i) => ({ i, of: '', box: -1, coils: [], h: 0, d: 0 })), codes = new Map<string, number>(); let mesh = -1;
    l.forEach((m, i) => { const q = s.props[m.prop]; if (m.prop === j) mesh = i; if (!q.type.startsWith('vend') || Math.hypot(q.x - o.x, q.z - o.z) > 0.02) return; const t = slots[+(q.p.i ?? 0)]; if (q.type === 'vendcoil') t.coils.push([i, +(q.p.s ?? 1)]); if (q.type === 'vendcode') codes.set(String(q.p.t), i); if (q.type === 'vendbox') Object.assign(t, { of: String(q.p.of), box: i, h: +(q.p.h ?? 0) / 1000, d: +(q.p.d ?? 0) / 1000 }); });
    const m = place(o); return { p, o, mesh, m, back: m4inv(m4(), m), slots, codes, key: `${p.spec.attractor?.rev ?? 0}:${p.spec.attractor?.seed ?? p.spec.seed}` };
  }
  /** whether there is anything of it in the picture: then what they see is in two places already, and they stay where they are */
  get seen(): boolean { const m = this.m; return !!m && m.p === this.G.cur && m.mesh >= 0 && m.p.g!.b.propMeshes[m.mesh].cells.some((c) => this.G.vis.has(c)); }
  /** its light, which is all there is */
  get lamp(): number[] { const k = this.power; return [k, k, k]; }
  private get power(): number { const t = this.G.time - this.since, s = this.G.time - this.shook; return this.m && this.since >= 0 && t > 0 ? strike(t * 0.8) * (1 - 0.55 * Math.exp(-7 * s) * Math.abs(Math.cos(31 * s))) : 0; }
  /** and that of one of the rooms: they go on one after the other */
  private shine(i: number): number { const t = this.G.time - this.since - 0.5 - (hashInts(this.seed, i, 7) % 100) * 0.014; return this.since >= 0 && t > 0 ? strike(t) * (0.35 + 0.65 * this.power) : 0; }
  private get says(): string { if (this.run) return 'THANK YOU'; if (this.pick < 0 || this.dwell < 0.45) return 'CHOOSE'; return this.dwell > LONG - 1.6 && ((this.dwell * 3.2) % 1) > 0.55 ? '' : code(this.pick); }

  /** all that has to be known about the rooms in there */
  private list(p: Place): Isle[] {
    const s = p.s!, had = this.isles.get(s); if (had) return had; const l = s.rooms.filter((q) => q.kind === 'attractor').sort((a, b) => a.id - b.id), o = l.map((R, n) => this.isle(p, R.id, l[n + 1]?.id ?? 1e9)); this.isles.set(s, o); return o;
  }
  /** from: which room it is, to: which one is not part of it any more */
  private isle(p: Place, from: number, to: number): Isle {
    const s = p.s!, cells: number[] = [], own = new Set<number>(); let x0 = 1e9, x1 = -1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let c = 0; c < s.open.length; c++) { if (!s.open[c] || s.room[c] < from || s.room[c] >= to || s.fMat[c] === M.nothing) continue; cells.push(c); if (s.fMat[c] === M.blackout) continue; own.add(c); if (s.room[c] !== from) continue; const x = c % s.w, z = (c / s.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z1 = Math.max(z1, z + 1); y0 = Math.min(y0, s.floorH[c]); y1 = Math.max(y1, s.ceilH[c]); }
    const R = s.rooms.find((q) => q.id === from), B = BIOMES[R?.biome ?? p.spec.biome], m = moodOf(R), z = z1 * CELL, loose = p.g!.b.propMeshes.flatMap((e, i): [number, number][] => { const q = s.props[e.prop]; return own.has(e.cell) && !stands(q, q.y - s.floorH[e.cell] / 100) ? [[i, Math.max(0, z - HALF - 0.4 - q.z)]] : []; });
    return { vis: new VisibleSet().only(s, cells), x: ((x0 + x1) / 2) * CELL, y: Math.max(y0, -200) / 100, z, k: INNER / ((x1 - x0) * CELL), top: y1 / 100 - 0.06, fog: [...(m?.fog ?? B.fog)], soak: [...(m?.water ?? B.water ?? CLEAR)], bright: m?.bright ?? B.bright, loose };
  }

  /** how the carton of a slot lies at the moment */
  private lie(q: Slot): Lie { const r = this.run; if (r && r.s === q) return r.f.at(r.t); const o = inSlot(q.i, [0, TRAY.up, TRAY.back]); return { y: o[1], z: o[2], a: (slot(q.i).tilt * Math.PI) / 180, n: 0 }; }
  /** what is in it, for an eye that is there. deep: how often this room may be in itself */
  private parts(eye: V3, deep: number, shifts?: Moves): Piece[] {
    const m = this.m!, G = this.G, st = this.stock, out: Piece[] = []; if (!st) return out; const l = st.p.g && st.p.s ? this.list(st.p) : [];
    for (const q of m.slots) {
      const n = q.box < 0 || this.gone.has(q.i) ? NONE : st.at[q.i] ?? NONE; if (n === NONE || (n !== SELF && !l[n])) continue; const own = n === SELF, p = own ? m.p : st.p, e = own ? this.self(p) : l[n], k = e.k, { y, z, a } = this.lie(q), c = Math.cos(a), s = Math.sin(a), light = own && this.power <= 0 ? 0 : this.shine(q.i);
      const w = m4mul(m4(), m4mul(m4(), m.m, frame([[1, 0, 0], [0, c, s], [0, -s, c]], [slot(q.i).x, y, z])), frame([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [e.x * k, CARD - e.y * k, e.z * k + 0.0012], k)), at = times(m4inv(m4(), w), eye);
      out.push({ g: p.g!, m: w, eye: at, k, free: p.free, vis: e.vis, top: e.top, lamp: own ? G.lamp : G.lamps(+(p.s!.tags.film ?? 0), 0), fog: e.fog, soak: e.soak, gain: own ? Math.max(0.001, light) : clamp(e.bright / Math.max(0.2, G.bright), 0.4, 2.5) * light, folk: own ? [G.others.you(), ...G.others.list] : [], move: own ? shifts : this.slides(q, e), parts: own && deep > 0 ? this.parts(at, deep - 1) : undefined });
    }
    return out;
  }
  private me: { s: Sheet; e: Isle } | null = null;
  private self(p: Place): Isle { const s = p.s!; if (this.me?.s !== s) this.me = { s, e: this.isle(p, s.tags.attractorRoom as number, (s.tags.attractorRoom as number) + 1) }; return this.me.e; }
  /** what stands in it slides to the front as soon as that is below the back. It is small, so it does that at once */
  private slides(q: Slot, e: Isle): Moves | undefined {
    const r = this.run; if (!r || r.s !== q || r.t < r.f.tip) return undefined; let t = 0; for (let u = r.t; u > r.f.tip && r.f.at(u).a < -0.42; u -= 1 / 60) t += 1 / 60; if (!t) return undefined;
    return new Map(e.loose.map(([i, far]): [number, [number, number]] => { const u = Math.max(0, t - (hashInts(i, 5) % 100) * 0.0011); return [i, [0, Math.min(far, 90 * u * u)]]; }));
  }
  /** what is drawn in the cartons */
  view(shifts?: Moves): Piece[] | null { const m = this.m, G = this.G; if (!m || m.p !== G.cur || this.since < 0 || !this.seen) return null; const e = G.pose(), at = times(m.back, [e.x, e.y, e.z]); if (at[2] > -CASE.d) return null; return this.parts([e.x, e.y, e.z], at[2] > -CASE.d - 1.3 ? 1 : 0, shifts); }

  moves(g: GpuSheet): Moves | undefined {
    const m = this.m, r = this.run; if (!m || m.p !== this.G.cur || m.p.g !== g) return undefined; const l: Moves = new Map(), says = this.power > 0.02 ? this.says : ''; for (const [t, i] of m.codes) if (t !== says) l.set(i, null); for (const q of m.slots) if (q.box >= 0 && this.gone.has(q.i)) l.set(q.box, null);
    if (r) {
      const q = r.s, x = slot(q.i).x, a = r.f.at(r.t), b = r.f.at(0), p0 = times(m.m, [x, b.y, b.z]), p1 = times(m.m, [x, a.y, a.z]), turn = (pin: V3, axis: V3, hop: V3, by: number): Turn => ({ pin, axis, hop, a: [by], all: true }); if (!this.gone.has(q.i)) l.set(q.box, turn(p0, along(m.m, [1, 0, 0]), [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], a.a - b.a));
      const o = inSlot(q.i, [0, 0, 0]), e = inSlot(q.i, [0, 0, 1]), ax = along(m.m, [e[0] - o[0], e[1] - o[1], e[2] - o[2]]); for (const [i, s] of q.coils) l.set(i, turn(times(m.m, inSlot(q.i, coilAt(s))), ax, [0, 0, 0], -s * Math.PI * 2 * (a.n % 1)));
    }
    return l;
  }

  /** which slot somebody looks at whose eye is there, in metres of the machine */
  private aim(e: V3, d: V3): number {
    if (d[2] <= 0.05) return NONE; const t = (TRAY.z + 0.07 - e[2]) / d[2], x = e[0] + d[0] * t, y = e[1] + d[1] * t; if (x < PANE.x0 || x > PANE.x1) return NONE; for (let i = 0; i < SLOTS; i++) { const q = slot(i); if (Math.abs(x - q.x) < 0.175 && y > q.y - 0.06 && y < q.y + 0.26) return i; } return NONE;
  }
  private say(k: Noise['k'], v = 1, y = 1.2): void { const m = this.m; if (!m || this.heard.length > 8) return; const [a, , c] = times(m.m, [0.1, y, -CASE.d + 0.1]); this.heard.push({ k, x: a, y: m.o.y + y, z: c, v }); }

  update(dt: number): void {
    const G = this.G, P = G.P, p = G.cur; if (p !== this.cur) { this.cur = p; const m = this.find(p); if (m && m.key !== this.m?.key) { this.since = -1; this.waited = 0; this.run = null; this.pick = NONE; this.dwell = 0; let s = this.sold.get(m.key); if (!s) this.sold.set(m.key, (s = new Set())); this.gone = s; } this.m = m; }
    const m = this.m; this.turning = 0; this.at = null; if (!m) return; this.stock = G.stock(p); const e = times(m.back, [P.camX, P.eye, P.camZ]), c = Math.cos(P.pitch), d = along(m.back, [Math.sin(P.yaw) * c, Math.sin(P.pitch), -Math.cos(P.yaw) * c]), far = Math.hypot(e[0], e[2] + CASE.d); this.at = times(m.m, [0, 1, -CASE.d / 2]);
    if (this.since < 0) { if (far < WAKES) this.waited += dt; if (far < WAKES && (this.stock?.p.g || this.waited > 9) && (G.R.can(m.p.g!.b) || this.waited > 9)) { this.since = G.time + 0.35; this.say('on'); } return; }
    const r = this.run, front = e[2] < -CASE.d && e[2] > -CASE.d - NEAR && Math.abs(e[0]) < 1.5, hit = front ? this.aim(e, d) : NONE;
    if (r) {
      const t0 = r.t; r.t += dt; const past = (t: number): boolean => t0 < t && r.t >= t; if (r.t < r.f.tip) this.turning = 1; if (past(r.f.tip)) this.say('leans', 1, slot(r.s.i).y); if (past(r.f.off)) this.say('slips', 1, slot(r.s.i).y); if (this.seen && r.t > r.f.off - 0.4 && r.t < r.f.down) this.met.fall += dt;
      if (past(r.f.down)) { this.shook = G.time; this.say('down', 1, 0.35); this.gone.add(r.s.i); G.sold(p, r.s.of); } if (r.t > r.f.down + 2.2) { this.run = null; this.pick = NONE; this.dwell = 0; } return;
    }
    const q = hit >= 0 ? m.slots[hit] : null, there = !!q && q.box >= 0 && !this.gone.has(hit) && !!this.stock && (this.stock.at[hit] ?? NONE) !== NONE && !!this.stock.p.g; if (there) this.met.look += dt; if (there && this.stock!.at[hit] === SELF) this.met.self += dt;
    if (there) { if (hit !== this.pick) { this.pick = hit; this.dwell = 0; } const was = this.dwell; this.dwell += dt; this.lost = 0; if (was < 0.45 && this.dwell >= 0.45) this.say('code', 1, 1.5); if (this.dwell > LONG) { this.say('taken', 1, 1.5); this.run = { s: q!, t: 0, f: fall(q!.i, q!.h, q!.d, this.r.range(0.7, 1.7)) }; } }
    else if ((this.lost += dt) > 0.45) { this.pick = NONE; this.dwell = 0; }
  }
}
