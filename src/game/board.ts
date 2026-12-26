/**
 * THE BOARD (gen/named.ts, the BOARD ROOM). Whoever comes in while it meets finds all of them looking at the table. Nobody says anything, and nobody moves. But the chairs can be turned, and those of whoever is not being looked at
 * have been. After a while all of them have turned to the next item.
 */
import type { Iso } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { GpuSheet, Moves } from '../render/renderer.ts';
import type { PropInst } from '../world/sheet.ts';
import { sees } from './look.ts';
import type { Game } from './game.ts';
import type { Place } from './world.ts';

/** how large one of them is, with its chair (m) */
const R = 0.42;
interface Member { i: number; p: PropInst; yaw: number }

export class Board {
  dial = 0.5; heard: { x: number; y: number; z: number; v: number }[] = [];
  /** for how long at least three of them have been looking at whoever looks at them, and all of them */ met = { look: 0, all: 0 };
  private lists = new WeakMap<GpuSheet, Member[]>(); private at: { place: number; t: number; out: number; /** how far round everybody is (rad), and for how long nobody has seen them */ a: number[]; off: number[] } | null = null; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  private list(g: GpuSheet): Member[] {
    let l = this.lists.get(g); if (!l) { const s = g.b.sheet; l = []; if (s.tags.attractor === 'board') g.b.propMeshes.forEach((m, i) => { const p = s.props[m.prop]; if (p.type === 'member' && !p.p.qo && !p.p.dust && Number(p.p.k ?? 0) >= 0) l!.push({ i, p, yaw: (p.yaw * Math.PI) / 180 }); }); this.lists.set(g, l); } return l;
  }
  private seen(o: Member, more?: number): boolean { return sees(this.G, o.p.x, o.p.z, R, more, R * 1.6); }
  inTheWay(): boolean { const q = this.at, g = this.G.cur.g; return !!q && !!g && q.place === this.G.cur.id && this.list(g).some((o, k) => q.a[k] !== 0 && this.seen(o)); }
  moved(T: Iso, a: Place, b: Place): void { const q = this.at, x = a.spec.attractor, y = b.spec.attractor; if (q && x?.id === 'board' && y?.id === 'board' && x.rev === y.rev && !T.k && !T.tx && !T.tz) q.place = b.id; else this.at = null; }
  moves(g: GpuSheet): Moves | undefined { const q = this.at, G = this.G; if (!q || G.cur.g !== g || q.place !== G.cur.id) return undefined; const m: Moves = new Map(); this.list(g).forEach((o, k) => { if (q.a[k]) m.set(o.i, { pin: [o.p.x, o.p.y, o.p.z], axis: [0, 1, 0], hop: [0, 0, 0], a: [-q.a[k]] }); }); return m.size ? m : undefined; }

  update(dt: number): void {
    const G = this.G, g = G.cur.g, l = g ? this.list(g) : []; if (!l.length) { this.at = null; return; } let q = this.at; if (!q || q.place !== G.cur.id) q = this.at = { place: G.cur.id, t: 0, out: 0, a: l.map(() => 0), off: l.map(() => 0) };
    const s = G.cur.s!, P = G.P, inside = s.room[G.cell] === s.tags.attractorRoom; if (inside) { q.t += dt; q.out = 0; } else if ((q.out += dt) > 6) q.t = 0; const many = inside ? Math.floor((q.t - lerp(11, 4, this.dial)) / lerp(3.4, 1.1, this.dial)) : q.out > 3 ? 0 : 99; let on = 0, looks = 0; for (const a of q.a) if (a) on++;
    l.forEach((o, k) => {
      const seen = this.seen(o); q!.off[k] = seen ? 0 : q!.off[k] + dt; const to = Math.atan2(P.x - o.p.x, -(P.z - o.p.z)), at = Math.abs(wrapPi(o.yaw + q!.a[k] - to)); if (q!.a[k] && at < 0.4 && this.seen(o, -0.2)) looks++;
      if (seen || q!.off[k] < 0.45) return; if (many <= 0 && !inside) { if (q!.a[k] && q!.out > 3) q!.a[k] = 0; return; } if (!inside || at < 0.3 || (!q!.a[k] && on >= many)) return; if (!q!.a[k]) on++; q!.a[k] = wrapPi(to - o.yaw) || 1e-4; if (this.heard.length < 4 && this.r.chance(0.6)) this.heard.push({ x: o.p.x, y: o.p.y + 0.4, z: o.p.z, v: clamp(at, 0.4, 1) });
    });
    if (looks >= 3) this.met.look += dt; if (looks >= 5 && on >= l.length - 1) this.met.all += dt;
  }
}
