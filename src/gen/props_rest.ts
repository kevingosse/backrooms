/**
 * THE REST ROOM. Everybody needs one sooner or later. Whoever has furnished it has thought about who that might be: a chair has stood up all its life, a door has been slammed,
 * a clock has not stopped for forty years. So there is a bed for each of them, and a blanket. See also named.ts.
 */
import { RNG, hashInts } from '../core/rng.ts';
import { MB } from '../build/mb.ts';
import { M } from '../world/mats.ts';
import { blanket } from './dust.ts';
import { cushion } from './props_seats.ts';
import { PROPS, defProp, num } from './registry.ts';

/** the top of the mattress, half its width, how long it is (m) */
const BED = 0.5, HALF_W = 0.44, LONG = 1.96;
/** how somebody lies who usually stands. make: as they stand, with their feet at 0 and their face towards -z. tall: how far up they go, behind: how far what is at the back of them sticks out, chin: from where on the blanket covers them (m below the top of them) */
interface Guest { tall: number; behind: number; chin: number; make(b: MB, r: RNG): void; /** what the card at their feet says about them */ card: string; /** they have been put down as they are, on the pillow */ sits?: boolean }
const of = (type: string, p: Record<string, string | number> = {}) => (b: MB, r: RNG): void => { PROPS[type](b, p, r); };
export const GUESTS: Guest[] = [
  { tall: 0.84, behind: 0.21, chin: 0.33, make: of('chair', { wood: 1, c: 0xa9825a }), card: 'CHAIR|HAS STOOD ALL ITS LIFE.' },
  { tall: 1.62, behind: 0.19, chin: 0.5, make: of('floorlamp', { on: 0, h: 1.55 }), card: 'LAMP|WAS ON SINCE 1974.' },
  { tall: 1.5, behind: 0.03, chin: 0.42, make: (b) => { b.mat(M.pWood, 0xb98f5e).cyl([0, 0, 0], [0, 1.37, 0], 0.0125, 0.0125, 12, { cap0: true }); b.mat(M.pWood, 0x8f2f26).box(0, 1.39, 0, 0.29, 0.045, 0.06, { b: 0.008, grain: 'x' }); b.mat(M.pFabric, 0x3a2d20); for (let i = 0; i < 15; i++) for (const q of [-1, 0, 1]) { b.push(-0.133 + i * 0.019, 1.41, q * 0.019, 0, q * 5, (i - 7) * -1.6); b.box(0, 0.046, 0, 0.0165, 0.09, 0.017, { b: 0.002 }); b.pop(); } }, card: 'BROOM|DOUBLE SHIFTS.' },
  { tall: 1.72, behind: 0.025, chin: 0.62, card: 'DOOR|SLAMMED TOO OFTEN.', make: (b) => {
    b.mat(M.pPaint, 0xdad6c6).box(0, 0.86, 0, 0.72, 1.72, 0.036, { b: 0.004 }); for (const [y, h] of [[0.42, 0.56], [1.22, 0.76]]) { b.mat(M.pPaint, 0xc9c5b4).box(0, y, -0.0175, 0.5, h, 0.004, { b: 0.002 }); b.mat(M.pPaint, 0xe0dccd); for (const s of [-1, 1]) { b.box(s * 0.255, y, -0.021, 0.022, h + 0.03, 0.012, { b: 0.004 }); b.box(0, y + s * (h / 2 + 0.005), -0.021, 0.5, 0.022, 0.012, { b: 0.004 }); } }
    b.mat(M.pMetal, 0xb39a5c).box(-0.31, 0.84, -0.02, 0.04, 0.17, 0.006, { b: 0.002 }); b.cyl([-0.31, 0.86, -0.02], [-0.31, 0.86, -0.07], 0.009, 0.009, 8); b.tube([[-0.31, 0.86, -0.068], [-0.25, 0.862, -0.072], [-0.2, 0.856, -0.07]], 0.009, 8); } },
  { tall: 0.26, behind: 0, chin: 0.31, sits: true, make: (b, r) => { b.push(0, 0.025, -0.02, 0, 62); PROPS.clock(b, { d: 0.46, i: 0, a: 300, a2: 150 }, r); b.pop(); }, card: 'CLOCK|HAS BEEN RUNNING|FOR FORTY YEARS.' },
  { tall: 0.74, behind: 0.3, chin: 0.1, make: (b, r) => { b.push(0, 0.74, 0, 0, 180); PROPS.table(b, { w: 0.72, l: 0.56, h: 0.72, wood: 1, c: 0x9a744c }, r); b.pop(); }, card: 'TABLE|ON ITS LEGS ALL DAY.' },
  { tall: 1.72, behind: 0.17, chin: 0.42, make: of('coatstand', { v: 1 }), card: 'STAND|COULD NOT STAND IT.' },
  { tall: 0.24, behind: 0, chin: 0.23, sits: true, make: of('phone', { c: 0x7c1f1a, off: 0 }), card: 'TELEPHONE|PLEASE DO NOT RING.' },
  { tall: 0.66, behind: 0.13, chin: 0.2, make: of('suitcase', { c: 0x5a3a22, up: 0 }), card: 'SUITCASE|HAS COME A LONG WAY.' },
];

/** a bed on wheels with rails of white tube: head at z 0, against the wall */
function cot(b: MB): void {
  b.tess = 0.25; b.mat(M.pMetal, 0xd9dcd8); const W = HALF_W + 0.012, foot = -LONG - 0.04;
  for (const [z, h] of [[-0.03, 1.0], [foot, 0.82]]) { b.tube([[-W, 0.06, z], [-W, h - 0.07, z], [-W + 0.02, h - 0.02, z], [-W + 0.07, h, z], [W - 0.07, h, z], [W - 0.02, h - 0.02, z], [W, h - 0.07, z], [W, 0.06, z]], 0.0155, 9); b.tube([[-W, 0.36, z], [W, 0.36, z]], 0.012, 7); for (let i = 1; i < 6; i++) { const x = -W + (i * 2 * W) / 6; b.tube([[x, 0.36, z], [x, h, z]], 0.0075, 6); } for (const s of [-1, 1]) { b.mat(M.pPlastic, 0x202122).cyl([s * W - 0.012, 0.03, z], [s * W + 0.012, 0.03, z], 0.03, 0.03, 12, { cap0: true, cap1: true }); b.mat(M.pMetal, 0xd9dcd8); } }
  for (const s of [-1, 1]) b.box(s * W, 0.345, -LONG / 2 - 0.03, 0.022, 0.05, LONG, { b: 0.004 }); b.mat(M.pFabric, 0xe4e3da); cushion(b, 0, BED - 0.075, -LONG / 2 - 0.03, HALF_W * 2, 0.15, LONG);
  b.occBox(0, BED - 0.08, -LONG / 2 - 0.03, HALF_W * 2, 0.16, LONG, { solid: false }).occBox(0, 0.36, -LONG / 2 - 0.03, W * 2, 0.72, LONG + 0.06, { light: false });
}
export const pillow = (b: MB, y: number, z: number, dent = 0): void => { b.mat(M.pFabric, 0xf3f1e8); b.surf(26, 12, (u, v) => { const a = u * Math.PI * 2, t = (v - 0.5) * Math.PI, p = (q: number, e: number): number => Math.sign(q) * Math.pow(Math.abs(q), e), k = p(Math.cos(t), 0.62), x = 0.3 * k * p(Math.cos(a), 0.4), c = -0.185 * k * p(Math.sin(a), 0.4); return [x, y + 0.062 * p(Math.sin(t), 0.8) * (1 - 0.35 * Math.pow(Math.abs(x) / 0.3, 3)) - dent * (Math.sin(t) > 0 ? Math.exp(-(x * x + c * c) / 0.012) : 0), z + c]; }, { uv: [1.1, 0.4] }); };
/** for what is under a blanket and moves in its sleep there are wrinkles, all of them more or less across */
export const creased = (r: RNG): ((x: number, z: number) => number) => { const a = Array.from({ length: 7 }, () => [r.range(-1.75, -0.5), r.range(-0.35, 0.35), r.range(0.011, 0.024), r.range(0.4, 1)] as const); return (x, z) => { let h = 0; for (const [z0, k, w, t] of a) { const d = z - z0 - k * x; h = Math.max(h, 0.019 * t * Math.exp((-d * d) / (w * w))); } return h; }; };

/** one of them who has got up and stands about. k: which of GUESTS; on: it has been switched on */
defProp('sleepless', (b, p, r) => { const k = num(p, 'k', 0), o = GUESTS[k]; if (k === 1) PROPS.floorlamp(b, { on: num(p, 'on', 1), h: 1.55, i: num(p, 'i', 14), up: 1, r: 8 }, r); else { o.make(b, r); if (k === 2 || k === 3) { b.occ.length = b.col.length = 0; b.occBox(0, o.tall / 2, 0, k === 3 ? 0.72 : 0.28, o.tall, 0.05); } } });
/** RESTING. A bed, and who is in it. k: which of GUESTS, 20: somebody, -1: nobody yet, the bed has been made. up: whoever it was has got up. c: the blanket */
defProp('resting', (b, p, r) => {
  const k = num(p, 'k', 0), c = num(p, 'c', 0x6f8794), o = GUESTS[k], up = num(p, 'up', 0), s = hashInts(k + 3, up, 77), q = new RNG(s); cot(b);
  const x = HALF_W + 0.05, low = 0.3, foot = -LONG - 0.0;
  if (up) { // the blanket has been thrown back
    pillow(b, BED + 0.05, -0.27, 0.05); const a = q.range(0.18, 0.3); blanket(b, s, c, [-x, foot, x, -0.98], low, { down: 0.05, lift: (X, z) => { const e = z + 1.13 - a * X; return 0.105 * Math.exp((-e * e) / 0.0085) + 0.05 * Math.exp(-Math.pow((z + 1.32 + 0.25 * X) / 0.05, 2)) + 0.03 * Math.exp(-Math.pow((z + 1.5 - 0.4 * X) / 0.035, 2)); } });
  } else if (k === 20) { // on their side, with their face to the other side, and with the blanket pulled up as far as it goes
    pillow(b, BED + 0.05, -0.27, 0.02); b.mat(M.pFur, 0x2a211b); b.sphere(0.02, BED + 0.135, -0.3, 0.088, 0.098, 0.112, 22); const under = new MB();
    for (const [X, Y, z, rx, ry, rz] of [[0.0, 0.1, -0.56, 0.13, 0.17, 0.19], [-0.01, 0.08, -0.8, 0.135, 0.13, 0.26], [0.0, 0.1, -1.02, 0.15, 0.155, 0.19], [-0.1, 0.07, -1.22, 0.115, 0.115, 0.25], [-0.17, 0.055, -1.42, 0.09, 0.095, 0.12], [-0.05, 0.05, -1.62, 0.07, 0.08, 0.27], [0.02, 0.05, -1.86, 0.06, 0.1, 0.1]]) under.sphere(X, BED + Y, z, rx, ry, rz, 14);
    blanket(b, s, c, [-x, foot, x, -0.41], low, { down: 0.09, heavy: 11, lift: creased(q), under });
  } else if (!o) { pillow(b, BED + 0.05, -0.27); blanket(b, s, c, [-x, foot, x, -0.5], low, { down: 0.24 }); }
  else {
    const top = o.sits ? -0.2 : -0.13; pillow(b, BED + 0.05, -0.27, 0.03); if (o.sits) { b.push(0, BED + 0.105, -0.27, 0, 12); o.make(b, r); b.pop(); } else { b.push(0, BED + o.behind + 0.01, top - o.tall, 0, 90 - (Math.asin(0.1 / Math.max(0.5, o.tall)) * 180) / Math.PI); /* with the head on the pillow */ o.make(b, r); b.pop(); }
    b.lights.length = 0; b.occ.length = b.col.length = 0; b.occBox(0, BED - 0.08, -LONG / 2 - 0.03, HALF_W * 2, 0.16, LONG, { solid: false }).occBox(0, 0.36, -LONG / 2 - 0.03, HALF_W * 2 + 0.06, 0.72, LONG + 0.06, { light: false }); blanket(b, s, c, [-x, foot, x, top - o.chin], low, { heavy: 9, lift: creased(q) });
  }
  // a card on the rail at the foot of it
  const text = p.t ? String(p.t) : o && !up ? o.card : ''; if (text) { b.push(0.12, 0.62, foot - 0.06, 0, 0, q.range(-3, 3)); PROPS.slip(b, { t: text, qk: 0 }, r); b.pop(); }
});
