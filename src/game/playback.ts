/**
 * The monitor behind the camera. What the camera is pointed at is empty. On the monitor it is not: they are still standing there, the way
 * they stood when they took it for a room. That goes on until whoever is in there notices that somebody is watching. From then on it
 * moves only when nobody looks. When it has gone, there is one thing left that a camera could be pointed at.
 *
 * The last picture in a row of pictures is the same thing without a camera. It is of somebody who looks at a picture. They have it to
 * themselves at first.
 */
import { clamp, wrapPi } from '../core/math.ts';
import type { Body, FrameOpts, Pose } from '../render/renderer.ts';
import { CELL, PropInst, getEdge, isOpen } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Game } from './game.ts';

/** how it looks through the camera: up from the middle, and how much wider than high */
const TAN = 0.42, PHOTO = 0.62, WIDE = 4 / 3, RAD = Math.PI / 180;
interface Tape { /** 0: at the place where they stood. 1: halfway. 2: right in front of it. 3: gone. 4: this is somewhere else, it is here. 5: nothing any more. 6, 7: there are others in it. 8: there are only others in it */ k: number; /** for how long it has been watched like this, for how long it has been out of sight, and how far they have turned round */ t: number; off: number; turn: number; /** where it is filmed from, the fourth time */ cam: Pose | null; /** who else */ l: Body[] | null }

export class Playback {
  /** seconds of watching somebody who does not know, and somebody who does */
  met = { still: 0, back: 0, you: 0, now: 0, beside: 0 };
  private tapes = new WeakMap<PropInst, Tape>(); private last: PropInst | null = null; private V = new VisibleSet();
  constructor(private G: Game) {}

  private tape(o: PropInst): Tape { let t = this.tapes.get(o); if (!t) this.tapes.set(o, (t = { k: o.type === 'photolive' ? 4 : 0, t: 0, off: 0, turn: 0, cam: null, l: null })); return t; }
  /** what has been written down about it is seen from the monitor, so that it can be put up anywhere */
  private at(o: PropInst, x: number, z: number): [number, number] { const a = o.yaw * RAD, c = Math.cos(a), s = Math.sin(a); return [o.x + x * c - z * s, o.z + x * s + z * c]; }
  private pose(o: PropInst): Pose { const p = o.p as Record<string, number>, [x, z] = this.at(o, p.cx, p.cz), yaw = (o.yaw + p.ca) * RAD; return { x: x + Math.sin(yaw) * 0.46, y: o.y + p.cy, z: z - Math.cos(yaw) * 0.46, yaw: wrapPi(yaw), pitch: -p.cd * RAD, roll: 0 }; }
  /** who is in front of the camera, as far as the monitor knows */
  private folk(o: PropInst, cam: Pose): Body[] {
    const t = this.tape(o), p = o.p as Record<string, number>, near = t.turn * t.turn * (3 - 2 * t.turn); if (t.k > 3 && t.k !== 5 && t.cam) { const y = this.G.others.you(), dx = cam.x - y.x, dz = cam.z - y.z, nod = y.nod ?? 0, l = Math.hypot(dx, dz), lit = o.type === 'photolive' ? 0 : 0.95 / (0.5 + l * 0.28), else_ = (t.l ?? []).map((q) => { const X = (t.k === 8 ? cam.x : y.x) - q.x, Z = (t.k === 8 ? cam.z : y.z) - q.z; return { ...q, yaw: Math.atan2(X, -Z), nod: t.k === 8 ? Math.atan2(cam.y - q.y - 1.6 * q.size, Math.max(0.8, Math.hypot(X, Z))) : 0 }; }); if (t.k === 8) return else_; return [...else_, { ...y, yaw: y.yaw + wrapPi(Math.atan2(dx, -dz) - y.yaw) * near, nod: nod + (Math.atan2(cam.y - y.y - 1.6 * y.size, Math.max(0.6, l)) - nod) * near, light: y.light.map((v, i) => v + lit * [1, 0.97, 0.88][i]) }]; } // they do what they do, up to a certain point
    if (t.k === 3 || t.k === 5) return []; const [x0, z0] = this.at(o, p.yx, p.yz), dx = cam.x - x0, dz = cam.z - z0, d = Math.hypot(dx, dz), go = t.k === 0 ? 0 : t.k === 1 ? d * 0.45 : Math.max(0, d - 0.95), x = x0 + (dx / d) * go, z = z0 + (dz / d) * go;
    const from = (o.yaw + p.ya) * RAD, to = Math.atan2(dx, -dz), f = t.k ? 1 : t.turn, e = f * f * (3 - 2 * f); return [{ x, y: o.y, z, yaw: from + wrapPi(to - from) * e, size: 1, phase: f * 2.5, step: f > 0 && f < 1 ? 0.34 * Math.sin(f * Math.PI) : 0, nod: Math.atan2(cam.y - o.y - 1.6, Math.max(0.6, d - go)) * e, veil: 1, light: this.G.others.light(x, z), on: 1 }];
  }
  /** from behind whoever looks at it, as far away as there is room for that. When they turn round, there is nothing there */
  private behind(o: PropInst): Pose | null {
    if (this.G.P.head < 0) return null; const P = this.G.P, s = this.G.cur.s!, dx = P.x - o.x, dz = P.z - o.z, l = Math.hypot(dx, dz) || 1; let best = 0;
    for (const turn of o.type === 'photolive' ? [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.5, -1.5, 2, -2] : [0, 0.35, -0.35, 0.7, -0.7]) { const ux = (dx * Math.cos(turn) - dz * Math.sin(turn)) / l, uz = (dx * Math.sin(turn) + dz * Math.cos(turn)) / l; let cx = Math.floor(P.x / CELL), cz = Math.floor(P.z / CELL), d = 0.3, free = 0; const wall = 0.3;
      for (; d < 2.5; d += 0.1) { const x = Math.floor((P.x + ux * (d + wall)) / CELL), z = Math.floor((P.z + uz * (d + wall)) / CELL); if (x !== cx && z !== cz) { if (getEdge(s, cx, cz, x > cx ? 1 : 3) || getEdge(s, x, cz, z > cz ? 2 : 0) || !isOpen(s, x, cz)) break; } else if (x !== cx) { if (getEdge(s, cx, cz, x > cx ? 1 : 3)) break; } else if (z !== cz) { if (getEdge(s, cx, cz, z > cz ? 2 : 0)) break; } if (!isOpen(s, x, z) || s.ceilH[z * s.w + x] - s.floorH[z * s.w + x] < 230) break; cx = x; cz = z; if (!s.props.some((q) => q.y < 2.6 && Math.hypot(q.x - P.x - ux * d, q.z - P.z - uz * d) < 0.75)) free = d; }
      if (free > Math.max(o.type === 'photolive' ? 1.2 : 1.5, best + 0.5)) { best = free; this.cam = { x: P.x + ux * free, y: P.y + 2.02 * P.size, z: P.z + uz * free, yaw: Math.atan2(-ux, uz), pitch: -Math.atan2(0.68 * P.size, free), roll: 0 }; } }
    return best ? this.cam : null;
  }
  private cam: Pose | null = null;
  /** for the renderer */
  view(o: PropInst): FrameOpts['screen'] {
    const G = this.G, q = G.cur; if (!q.g || !q.s || (o.type === 'crtplay' && o.p.cx === undefined)) return null; const t = this.tape(o); const late = t.k > 3 && t.k !== 5, photo = o.type === 'photolive', tan = photo ? PHOTO : TAN; if (late && !t.cam) t.cam = this.behind(o); const pose = late && t.cam ? t.cam : photo ? G.pose() : this.pose(o); /* no room for anybody behind them: then it is what they see themselves */ if (t.k > 5 && t.cam && !t.l) t.l = G.others.ring([0, 4, 8, 11][t.k - 5], t.k === 6 ? 2 : 1.2, t.k === 6 ? 4 : 3.4, pose); this.V.compute(q.s, pose.x, pose.z, pose.y, pose.yaw, pose.pitch, tan, WIDE); return { g: q.g, pose, free: q.free, vis: this.V, lamp: G.lamp, tan, fine: photo, folk: photo && !t.cam ? [] : this.folk(o, pose) };
  }
  /** a television that shows what can be seen from behind whoever looks at it. They are in it, and so is everybody else */
  watch(o: PropInst): FrameOpts['screen'] {
    const G = this.G, q = G.cur; if (!q.g || !q.s) return null; const pose = this.pose(o); this.V.compute(q.s, pose.x, pose.z, pose.y, pose.yaw, pose.pitch, TAN, WIDE); return { g: q.g, pose, free: q.free, vis: this.V, lamp: G.lamp, tan: TAN, fine: true, folk: [...G.others.list, G.others.you()] };
  }
  update(dt: number): void {
    const G = this.G, g = G.cur.g!, s = G.cur.s!, P = G.P; let on: PropInst | null = null; for (const i of g.screens) { const m = g.b.propMeshes[i], o = s.props[m.prop]; if ((o.type === 'crtplay' || o.type === 'photolive') && o.p.k === 1 && m.cells.some((c) => G.vis.has(c))) { on = o; break; } }
    const o = on ?? this.last; if (!o) return; this.last = o; const t = this.tape(o), dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz), a = o.yaw * RAD, front = Math.sin(a) * dx - Math.cos(a) * dz < -d * 0.35;
    const photo = o.type === 'photolive', sees = !!on && front && Math.abs(wrapPi(Math.atan2(dx, -dz) - P.yaw)) < 0.6 && d < 9, near = sees && d < (photo ? 5 : 3.6);
    if (near && photo && t.cam) { if (t.k === 4) this.met.now += dt; else if (t.k > 5) this.met.beside += dt; }
    if (near) { t.t += dt; if (t.k === 0 && t.turn < 0.2) this.met.still += dt; if (t.k < 3 && (t.k > 0 || t.turn > 0.9)) this.met.back += dt; }
    if ((t.k === 0 && (t.t > 6 || t.turn > 0)) || (t.k === 4 && t.cam && (t.t > 4.5 || t.turn > 0))) t.turn = clamp(t.turn + dt / 4.2, 0, 1);
    if (t.k > 3 && t.k !== 5 && t.cam) { if (near && !photo) this.met.you += dt; const c = t.cam, x = P.x - c.x, z = P.z - c.z, l = Math.hypot(x, z); c.yaw = wrapPi(c.yaw + wrapPi(Math.atan2(x, -z) - c.yaw) * Math.min(1, dt * 1.6)); if (l > 2.9) { const X = c.x + (x / l) * (l - 2.9), Z = c.z + (z / l) * (l - 2.9); if (isOpen(s, Math.floor(X / CELL), Math.floor(Z / CELL))) { c.x = X; c.z = Z; } } } // whoever holds it takes a moment
    if (photo) { if (sees) t.off = 0; else if ((t.off += dt) > 1.4) { if (t.k < 8 && (t.k === 4 ? t.turn >= 1 : t.t > 1.5)) { t.k = Math.max(6, t.k + 1); t.t = t.turn = 0; t.l = null; } if (!on) { t.cam = null; t.l = null; } } }
    else if (sees) t.off = 0; else if ((t.off += dt) > 1.4) { if (t.k < 5 && (t.k > 0 && t.k < 4 ? t.t > 0.9 : t.turn >= 1)) { t.k++; t.t = t.turn = 0; } if (!on) t.cam = null; }
    if (Math.abs(o.x - P.x) > 60 * CELL) this.last = null;
  }
}
