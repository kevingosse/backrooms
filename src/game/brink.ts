/**
 * SOMEBODY WHO LOOKS DOWN AS WELL. Where an opening goes through all the storeys (chain.ts) there is somebody at the edge now and then, one or two floors further up, or further down. They do what everybody does there: they stand
 * there and look into it.
 *
 * They have not noticed that there is anybody else. When they have been looked at for a while they look back, for as long as it takes to be sure. Then they step away from the edge, backwards, one step after the other, until they
 * cannot be seen from there, and if they still can when there is no more room behind them, the light goes out there for a moment. Whoever only falls past has been watched on the way. And whoever gets hold of the floor on which they stood finds nobody, for the same reason.
 */
import { DX, DZ, IDENT, Iso, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { clamp, damp, lerp, wrapPi } from '../core/math.ts';
import type { RNG } from '../core/rng.ts';
import type { Body } from '../render/renderer.ts';
import { COATS } from '../world/mats.ts';
import { CELL } from '../world/sheet.ts';
import type { Chain, Mouth } from './chain.ts';
import type { Game } from './game.ts';
import { sees } from './look.ts';
import { free } from './walk.ts';
import type { Place } from './world.ts';

/** how far from the edge they stand (m), how far they go back at most, and how bright it has to be there */
const EDGE = 0.4, BACK = 3.4, LIGHT = 0.3;
interface At { T: Iso; n: number; /** how high the floors in between are, and how thick (m) */ floors: [number, number][] }
interface Who { p: Place; /** where they stand, and which way it is away from the edge */ x: number; z: number; ux: number; uz: number; /** so far they have gone back, and so far they can */ out: number; back: number; /** 0 they look into it, 1 they look back, 2 they go, 3 the light goes out */ how: 0 | 1 | 2 | 3; t: number; /** for how long they have been looked at, and for how long they have not */ seen: number; off: number; /** and for how long they have not been able to go any further */ still: number; look: number; v: number; phase: number; step: number; light: number[]; coat: number }

export class Brink {
  who: Who | null = null; dial = 0.5; /** how often somebody has looked back, and has watched them fall */ met = { who: 0, by: 0 };
  /** their steps */ heard: { x: number; y: number; z: number; /** what they walk on there */ floor: number }[] = [];
  private due = -1; private place = -1;
  constructor(private G: Game, private r: RNG, private chain: Chain, private mouth: (p: Place) => Mouth | null) {}

  /** how one gets from here to that storey, and which one it is: below 0 further up. If there are only a few places it is in the picture more than once. None: it is none of those that can be seen from here */
  private all(p: Place): At[] {
    const G = this.G, l: At[] = p === G.cur ? [{ T: IDENT, n: 0, floors: [] }] : [];
    for (const way of [1, -1]) { let T = IDENT, n = 0, y = 0, thick = G.cur.s!.deep!.thick; const floors: [number, number][] = []; for (const q of way > 0 ? this.chain.down : this.chain.up) { if (way > 0) floors.push([y, thick]); T = isoMul(q.T, T); n += way; y = -(T.ty ?? 0) / 100; thick = q.p.s!.deep!.thick; if (way < 0) floors.push([y, thick]); if (q.p === p) l.push({ T, n, floors: [...floors] }); } }
    return l.sort((a, b) => Math.abs(a.n) - Math.abs(b.n));
  }
  /** the nearest one of them */
  private to(p: Place): At | null { return this.all(p)[0] ?? null; }
  /** could something at x, z in that place, y above its floor, be in the picture? */
  private view(p: Place, x: number, z: number, y: number): boolean { return this.all(p).some((at) => this.through(at, x, z, y)); }
  private through(at: At, x: number, z: number, y: number): boolean {
    const G = this.G, P = G.P, o = this.mouth(G.cur); if (!o) return false; if (!at.n) return sees(G, x, z, 0.35); const I = isoInv(at.T), X = isoPX(I, x / CELL, z / CELL) * CELL, Z = isoPZ(I, x / CELL, z / CELL) * CELL, dx = X - P.camX, dz = Z - P.camZ, dy = y - (at.T.ty ?? 0) / 100 - P.eye;
    const S = Math.sin(P.yaw), C = Math.cos(P.yaw), f = dx * S - dz * C, s = dx * C + dz * S, F = f * Math.cos(P.pitch) + dy * Math.sin(P.pitch), U = dy * Math.cos(P.pitch) - f * Math.sin(P.pitch); if (F < 0.1 || Math.abs(U / F) > G.tanV * 1.12 || Math.abs(s / F) > G.tanV * G.aspect * 1.1) return false;
    const [a, b, c, d] = o.box, e = 0.12; return at.floors.every(([h, thick]) => [h, h - thick].every((H) => { const k = (H - P.eye) / dy; if (k <= 0 || k >= 1) return true; const u = P.camX + dx * k, v = P.camZ + dz * k; return u > a - e && u < c + e && v > b - e && v < d + e; }));
  }
  /** any of them, from head to toe */
  private any(q: Who): boolean { const x = q.x + q.ux * q.out, z = q.z + q.uz * q.out; return [1.72, 1.3, 0.8, 0.1].some((y) => this.view(q.p, x, z, y)); }
  /** and their face */
  private face(q: Who): boolean { return this.view(q.p, q.x + q.ux * q.out, q.z + q.uz * q.out, 1.62) && (q.p === this.G.cur || this.chain.bright(q.p) > LIGHT); }
  private light(p: Place, x: number, z: number): number[] { const s = p.s!, c = (Math.floor(z / CELL) * s.w + Math.floor(x / CELL)) * 4, f = p.g!.b.floorLight, l = this.G.lampsOf(p), a = f[c + 3] ?? 0; return [0, 1, 2].map((k) => (f[c + k] ?? 0) + a * l[k]); }

  /** what is drawn of them, as somebody sees it whose eye is there */
  folk(p: Place, eye: { x: number; y: number; z: number }): Body[] {
    const q = this.who; if (!q || q.p !== p) return []; const x = q.x + q.ux * q.out, z = q.z + q.uz * q.out, dx = eye.x - x, dz = eye.z - z, k = q.look * q.look * (3 - 2 * q.look), yaw = Math.atan2(-q.ux, q.uz);
    return [{ x, y: 0, z, yaw, size: 1, phase: q.phase, step: q.step, nod: lerp(-0.8, clamp(Math.atan2(eye.y - 1.62, Math.hypot(dx, dz)), -1.15, 1.05), k), turn: clamp(wrapPi(Math.atan2(dx, -dz) - yaw), -1.15, 1.15) * k, veil: 1, light: q.light, on: 1, coat: q.coat }];
  }
  /** they may stand on this very floor */
  inTheWay(): boolean { const q = this.who; return !!q && q.p === this.G.cur && sees(this.G, q.x, q.z, 0.4); }

  private stand(): Who | null {
    const G = this.G, r = this.r, P = G.P, l = [...new Set([...this.chain.down.slice(0, 2), ...this.chain.up.slice(0, 2)].map((q) => q.p))].filter((p) => p !== G.cur && this.chain.bright(p) > LIGHT).map((p) => [p, r.next() + (Math.abs(this.to(p)!.n) > 1 ? 0.35 : 0)] as const).sort((a, b) => b[1] - a[1]);
    for (const [p] of l) {
      const o = this.mouth(p), at = this.to(p); if (!o || !at) continue; const [a, b, c, d] = o.box, mx = (a + c) / 2, mz = (b + d) / 2, X = isoPX(at.T, P.x / CELL, P.z / CELL) * CELL - mx, Z = isoPZ(at.T, P.x / CELL, P.z / CELL) * CELL - mz;
      for (const k of [0, 1, 2, 3].sort((e, f) => DX[e] * X + DZ[e] * Z - DX[f] * X - DZ[f] * Z).slice(0, 3)) for (let i = 0; i < 4; i++) { // not on the side on which they are themselves: that one is under their feet
        const t = r.range(-0.75, 0.75), ux = DX[k], uz = DZ[k], x = mx + ux * ((c - a) / 2 + EDGE) + uz * t, z = mz + uz * ((d - b) / 2 + EDGE) + ux * t; let back = 0; while (back < BACK && free(p, x + ux * back, z + uz * back)) back += 0.1; if (back < 1.1) continue;
        const q: Who = { p, x, z, ux, uz, out: 0, back: back - 0.1, how: 0, t: 0, seen: 0, off: 0, still: 0, look: 0, v: 0, phase: 0, step: 0, light: this.light(p, x, z), coat: r.chance(0.6) ? 1 + r.int(COATS.length) : 0 }; if (q.light[0] + q.light[1] + q.light[2] < 0.1 || this.any(q)) continue; return q;
      }
    }
    return null;
  }
  /** they have gone somewhere else. So nobody is there when they come back */
  leave(): void { if (this.who) this.gone(60); }
  /** the same storey in another version */
  stays(a: Place, b: Place): void { if (this.who?.p === a) this.who.p = b; }
  /** the light goes, and they go with it */
  private out(q: Who): void { q.how = 3; q.t = 0; this.chain.blink(q.p); }
  private gone(sec: number): void { this.who = null; this.due = this.G.time + sec * lerp(1.5, 0.7, this.dial) * this.r.range(0.7, 1.3); }

  update(dt: number, open: boolean, falls: boolean): void {
    const G = this.G, q = this.who; if (this.place !== G.cur.id) { this.place = G.cur.id; if (this.due < 0 && open) this.due = G.time + lerp(50, 14, this.dial); }
    if (!q) { if (this.due < 0) { if (open) this.due = G.time + lerp(50, 14, this.dial); return; } if (G.time < this.due || falls || !this.chain.down.length) return; this.due = G.time + 0.5; if (G.others.list.some((o) => o.veil > 0) || G.lift.folk().length) return; this.who = this.stand(); return; }
    if (!this.to(q.p)) return this.gone(120); // it is dark there by now
    const here = q.p === G.cur, any = this.any(q), face = this.face(q); q.t += dt; q.off = any ? 0 : q.off + dt; q.seen = face ? q.seen + dt : Math.max(0, q.seen - dt * 0.5); q.look = clamp(q.look + (q.how ? dt : -dt) / (falls ? 0.25 : 0.7), 0, 1);
    if (q.how === 3 || (here && !falls)) { if (!any || (q.how === 3 && (this.chain.dark(q.p) || q.t > 0.3))) this.gone(here ? 200 : 150); else if (q.how !== 3) this.out(q); return; }
    if (q.how === 0) { if (q.seen > (falls ? 0.05 : lerp(2.4, 1.3, this.dial)) || (here && any)) { q.how = 1; q.t = 0; } else if (q.t > 100 && !any) this.gone(40); return; }
    if (here && any && falls && q.look > 0.3 && this.met.by < 1) this.met.by = 1; if (q.how === 1 && q.t > 0.8 && face) this.met.who = Math.max(1, this.met.who);
    if (q.off > 0.35 && !here && q.how === 2 && q.out > 0.7) return this.gone(150); if (q.how === 1) { if (q.t > 2.1 && !here && !falls) { q.how = 2; q.t = 0; } else if (q.off > 6 && !falls) this.gone(120); return; }
    // and back they go, without turning round
    const left = q.back - q.out; if (left < 0.03 && any && !here && q.v < 0.05 && (q.still += dt) > 1.4) return this.out(q); const was = Math.floor(q.phase / Math.PI); q.v = damp(q.v, left < 0.03 ? 0 : Math.min(0.85, 0.2 + left * 1.6), 4, dt); const d = Math.min(left, q.v * dt); q.out += d; q.phase -= d * 5.2; q.step = damp(q.step, clamp(q.v / 1.5, 0, 1) * 0.36, 8, dt); const l = this.light(q.p, q.x + q.ux * q.out, q.z + q.uz * q.out), k = 1 - Math.exp(-dt * 3); q.light = q.light.map((v, i) => v + (l[i] - v) * k);
    if (Math.floor(q.phase / Math.PI) !== was) { const at = this.to(q.p)!, I = isoInv(at.T), x = (q.x + q.ux * q.out) / CELL, z = (q.z + q.uz * q.out) / CELL, s = q.p.s!; this.heard.push({ x: isoPX(I, x, z) * CELL, y: -(at.T.ty ?? 0) / 100, z: isoPZ(I, x, z) * CELL, floor: s.fMat[Math.floor(z) * s.w + Math.floor(x)] }); }
  }
}
