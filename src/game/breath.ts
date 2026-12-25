/**
 * THE BREATH of the LIVING ROOM (gen/named.ts). It breathes whether anybody is there or not, and wherever a piece of its walls has got to, that piece breathes along: there is only one pair of lungs.
 * Whoever runs about in there makes it breathe faster. And if somebody stands quite still in the middle of it, as one does to listen, it holds its breath, to listen too.
 */
import { clamp, lerp, smooth, wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import type { PropInst, Sheet } from '../world/sheet.ts';
import { sees } from './look.ts';
import type { Game } from './game.ts';

export class Breath {
  dial = 0.5; heard: { k: 'in' | 'out' | 'sigh'; sec: number }[] = [];
  /** for how long somebody has been in there while it breathes, has it hold its breath, and has looked at somebody who is in it (s) */ met = { in: 0, held: 0, who: 0 };
  /** how full its lungs are, 0 to 1, and how far its heart has got */ v = 0; heart = 0; beats = 0;
  /** is it holding its breath, and for how long */ held = 0;
  private k: 'in' | 'top' | 'out' | 'rest' = 'rest'; private t = 0; private sec = 1; private still = 0; private pace = 1; private from = 0; private yaw = 0; private pitch = 0; private r: RNG;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** how fast it goes, 1: as when it sleeps */
  get quick(): number { return this.pace; }
  /** are they in the room itself */
  get inside(): boolean { const s = this.G.cur?.s; return !!s && s.tags.attractor === 'living' && s.room[this.G.cell] === s.tags.attractorRoom; }
  /** is there anything here that breathes */
  get here(): boolean { const s = this.G.cur?.s; return !!s && (s.tags.attractor === 'living' || s.props.some((p) => p.type === 'lung')); }
  private folk = new WeakMap<Sheet, PropInst[]>();
  /** is there somebody in the wall they are looking at */
  private any(): boolean { const G = this.G, s = G.cur?.s; if (!s || this.v < 0.6) return false; let l = this.folk.get(s); if (!l) this.folk.set(s, (l = s.props.filter((p) => p.type === 'lung' && p.p.who))); return l.some((p) => Math.hypot(p.x - G.P.x, p.z - G.P.z) < 6 && sees(G, p.x, p.z, 0.3, -0.15)); }
  private go(k: Breath['k'], sec: number): void { this.k = k; this.t = 0; this.sec = sec; this.from = this.v; }

  update(dt: number): void {
    const G = this.G, P = G.P, inside = this.inside, r = this.r; const turned = Math.abs(wrapPi(P.yaw - this.yaw)) + Math.abs(P.pitch - this.pitch); this.yaw = P.yaw; this.pitch = P.pitch; this.still = inside && P.speed < 0.05 && turned < 0.0015 ? this.still + dt : 0;
    const want = !inside ? 1 : this.held > 0 ? 1.5 : P.speed > 3 ? 1.75 : P.speed > 0.4 ? 1.12 : 1; this.pace += (want - this.pace) * Math.min(1, dt * (want > this.pace ? 0.5 : 0.12)); this.t += dt * (this.k === 'top' ? 1 : this.pace);
    if (this.k === 'top') { // full, and not a sound
      this.held += dt; this.met.held += dt; this.v = 0.985 + 0.015 * Math.sin(G.time * 9.3) * Math.min(1, this.held / 4); if (this.held > 2.4 && (!inside || P.speed > 0.35 || this.held > 34)) { this.go('out', 3.4); this.heard.push({ k: 'sigh', sec: 3.4 }); }
    } else {
      const q = clamp(this.t / this.sec, 0, 1); if (this.k === 'in') this.v = lerp(this.from, 1, smooth(0, 1, q)); else if (this.k === 'out') this.v = this.from * (1 - smooth(0, 1, Math.pow(q, 0.8)));
      if (q >= 1) { if (this.k === 'in') { if (this.still > lerp(15, 7, this.dial)) { this.go('top', 1); this.held = 0.001; } else { this.go('out', r.range(2.4, 2.9)); this.heard.push({ k: 'out', sec: this.sec / this.pace }); } } else if (this.k === 'out') { this.go('rest', r.range(0.35, 1.0)); this.held = 0; } else { this.go('in', r.range(2.0, 2.4)); this.heard.push({ k: 'in', sec: this.sec / this.pace }); } }
    }
    if (this.heard.length > 3) this.heard.length = 3; if (inside) this.met.in += dt; if (this.any()) this.met.who += dt;
    // sixty times a minute, and more if it has to
    this.heart += (dt * (0.92 + (this.pace - 1) * 0.9) * (this.k === 'top' ? 1.25 : 1)); if (this.heart >= 1) { this.heart -= Math.floor(this.heart); this.beats++; } const b = (at: number, w: number): number => { const d = this.heart - at; return Math.exp(-(d * d) / (w * w)); }; G.R.lung = [this.v, b(0.08, 0.05) + 0.62 * b(0.36, 0.06)];
  }
}
