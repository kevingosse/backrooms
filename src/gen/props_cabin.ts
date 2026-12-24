/**
 * The lift that works. From outside it is one of those that never do. There is only one cabin, and it is the same one wherever its
 * doors open, see cabin.ts. What it is made of here never moves: whatever does is moved when it is drawn, see game/lift.ts.
 */
import type { V3 } from '../core/math.ts';
import { FILM } from '../build/mb.ts';
import type { MB } from '../build/mb.ts';
import { M, X_EMIT, X_LIFT } from '../world/mats.ts';
import { GRAPHITE, fitted, scrawl } from './props_drawn.ts';
import { defProp, num } from './registry.ts';

const LEFT: V3 = [-1, 0, 0], HIGH: V3 = [0, 1, 0], STEEL = 0xaaa79c, DULL = 0x8f8c83, DARK = 0x1a1a19, WARM = 0xffefd2;
/** how wide one of its two doors is, how high, and how far it goes to the side */
export const LEAF = { w: 0.5, h: 2.06, go: 0.492 };
/** half of what is between its walls, and how high the lowest part of its ceiling is */
const W = 1.12, TOP = 2.28;
/** Where it can go. Nobody in here has ever seen such a list, so this is what was remembered of one */
export const FLOORS = ['12', '11', '10', '9', '8', '7', '6', '5', '3', '3', '2', '1', '0', '0', '-1', 'YOU'];
/** which of the lamps of the shader is which: 0..15 the buttons, and then */
const SHOWS = 16, UP = 17, DOWN = 18, INSIDE = 19, OUTSIDE = 20;

/** a ring that can light up. It looks at -z */
function ring(b: MB, x: number, y: number, z: number, r0: number, r1: number, i: number): void { b.emit(X_LIFT, 0xffffff, 6).surf(28, 1, (u, v) => { const a = u * Math.PI * 2, r = r0 + (r1 - r0) * v; return [x - Math.sin(a) * r, y + Math.cos(a) * r, z]; }, { uv: () => [i * 2 + 0.5, 0.5] }); }
/** which way it goes, and how far it has got. x is its middle */
function counter(b: MB, x: number, y: number, z: number, w: number): void {
  const h = w * 0.36; b.mat(M.pPlastic, 0x0b0b0b).box(x, y, z - 0.003, w + 0.03, h + 0.026, 0.006, { b: 0.002, skip: 'Z' });
  b.emit(X_LIFT, 0xffffff, 1.5).quad([x + w / 2, y - h / 2, z - 0.0066], [x - w / 2, y - h / 2, z - 0.0066], [x - w / 2, y + h / 2, z - 0.0066], [x + w / 2, y + h / 2, z - 0.0066], [SHOWS * 2, 0, SHOWS * 2 + 1, 1]);
}

/** its inside. The middle of the floor is at 0, the doors are at -z, and s says to which side of the middle there is more wall next to them */
defProp('cabin', (b, p, r) => {
  const s = num(p, 's', 1), t = 0.018, E = W - 0.004, dx = -s * 0.6; b.tess = 0.28;
  /** one of its walls. d: 0 the back, 2 the front, 1 and 3 the sides. In there x runs to the left of whoever looks at it */
  const wall = (d: number, f: () => void): void => { b.push(d === 1 ? E : d === 3 ? -E : 0, 0, d === 0 ? E : d === 2 ? -E : 0, [0, 270, 180, 90][d]); f(); b.pop(); };
  /** boards, from a to e: metal below, something like wood above */
  const boards = (a: number, e: number, n: number, high = TOP): void => {
    const w = (e - a) / n; for (let i = 0; i < n; i++) { const x = a + w * (i + 0.5), q = w - 0.007; b.mat(M.pMetal, STEEL).box(x, 0.49, -t / 2, q, 0.74, t, { b: 0.004, skip: 'Z', grain: 'y' }); if (high > 1.1) b.mat(M.woodPanel, 0xffffff).box(x, (0.985 + high - 0.05) / 2, -t / 2, q, high - 1.035, t, { b: 0.004, skip: 'Z' }); }
    const m = (a + e) / 2, l = e - a; b.mat(M.pPlastic, 0x26231f).box(m, 0.06, -t / 2 - 0.003, l, 0.1, t + 0.006, { b: 0.003, skip: 'Z' }); b.mat(M.pMetal, 0xbab7ac).box(m, 0.922, -t / 2 - 0.004, l, 0.105, t + 0.008, { b: 0.004, skip: 'Z', grain: 'x' }); if (high > 1.1) b.box(m, high - 0.024, -t / 2 - 0.003, l, 0.045, t + 0.006, { b: 0.003, skip: 'Z', grain: 'x' });
  };
  wall(1, () => boards(-E + t, E - t, 3)); wall(3, () => boards(-E + t, E - t, 3));
  // the back: a mirror above the rail, and what holds it. The mirror itself is a thing of its own
  wall(0, () => { boards(-E, E, 3, 1); b.mat(M.pMetal, 0xbab7ac); for (const q of [-1, 1]) b.box(q * (E - 0.035), (0.98 + TOP) / 2, -t / 2 - 0.003, 0.07, TOP - 0.98, t + 0.006, { b: 0.003, skip: 'Z', grain: 'y' }); b.box(0, TOP - 0.03, -t / 2 - 0.003, 2 * E - 0.14, 0.06, t + 0.006, { b: 0.003, skip: 'Z', grain: 'x' }); });
  // the front, with the way out in it. There x runs the other way
  wall(2, () => { const x0 = dx + s * 0.5, x1 = s * (E - t), a = Math.min(-x0, -x1), e = Math.max(-x0, -x1); boards(a, e, 2); b.mat(M.pMetal, 0xbab7ac).box(-dx, (LEAF.h + 0.02 + TOP) / 2, -t / 2, 1.0, TOP - LEAF.h - 0.02, t, { b: 0.003, skip: 'Z', grain: 'x' }); b.box(-(dx - s * 0.511), TOP / 2, -t / 2 - 0.001, 0.022, TOP, t + 0.004, { b: 0.002, skip: 'Z', grain: 'y' }).box(-x0 + -s * 0.012, TOP / 2, -t / 2 - 0.004, 0.03, TOP, t + 0.01, { b: 0.003, skip: 'Z', grain: 'y' }); });
  // something to hold on to
  for (const d of [0, 1, 3]) wall(d, () => { const n = 0.94; b.mat(M.pMetal, 0xcbc8bc).tube([[-n, 0.925, -0.078], [n, 0.925, -0.078]], 0.018, 14); for (const x of [-0.78, 0, 0.78]) b.tube([[x, 0.925, -0.026], [x, 0.925, -0.078]], 0.009, 8).cyl([x, 0.925, -0.022], [x, 0.925, -0.031], 0.025, 0.022, 14); for (const x of [-n, n]) b.sphere(x, 0.925, -0.078, 0.018, 0.018, 0.018, 10); });
  // the ceiling, and what shines through it
  const e = 0.78; b.mat(M.pPaint, 0xd9d6cc); for (const q of [-1, 1]) { b.box(0, TOP + 0.004, (q * (E + e)) / 2, 2 * E, 0.02, E - e, { b: 0.003, skip: 'Y' }); b.box((q * (E + e)) / 2, TOP + 0.004, 0, E - e, 0.02, 2 * e, { b: 0.003, skip: 'Y' }); }
  b.emit(X_EMIT, WARM, 3.1).quad([e, TOP + 0.012, e], [-e, TOP + 0.012, e], [-e, TOP + 0.012, -e], [e, TOP + 0.012, -e]); b.mat(M.pPaint, 0xcfccc0); for (let i = -6; i <= 6; i++) { const q = (i / 6) * e; b.box(q, TOP - 0.006, 0, 0.005, 0.032, 2 * e, { b: 0 }); b.box(0, TOP - 0.006, q, 2 * e, 0.032, 0.005, { b: 0 }); }
  b.lightRect([0, TOP - 0.03, 0], [-e, 0, 0], [0, 0, e], [5.6, 5.05, 4.15], 0, 6);
  // where one says where one would like to go
  wall(2, () => {
    const x = -(dx + s * 0.86), w = 0.21, y0 = 0.86, h = 1.04, z = -t - 0.004; b.mat(M.pMetal, 0xc3c0b6).box(x, y0 + h / 2, z - 0.005, w, h, 0.01, { b: 0.003, skip: 'Z', grain: 'y' }); for (const q of [-1, 1]) for (const c of [0, 1]) b.mat(M.pMetal, DULL).cyl([x + q * (w / 2 - 0.012), y0 + 0.012 + c * (h - 0.024), z - 0.01], [x + q * (w / 2 - 0.012), y0 + 0.012 + c * (h - 0.024), z - 0.0125], 0.0045, 0.004, 8);
    counter(b, x, y0 + h - 0.07, z - 0.01, 0.15);
    FLOORS.forEach((f, i) => { const X = x + (i & 1 ? -0.045 : 0.045), Y = y0 + h - 0.185 - (i >> 1) * 0.092; b.mat(M.pMetal, 0x9b988e).cyl([X, Y, z - 0.01], [X, Y, z - 0.0135], 0.0275, 0.0265, 28); ring(b, X, Y, z - 0.0138, 0.0205, 0.0255, i); b.mat(M.pPlastic, 0xe6e2d4).cyl([X, Y, z - 0.0135], [X, Y, z - 0.0185], 0.0195, 0.0185, 28); scrawl(b, r, f, [X, Y, z - 0.0189], LEFT, HIGH, fitted(f, 0.019, 0.03), DARK); });
    // and how many it can carry
    const px = -(dx + s * 1.32), py = 1.62, line = (q: string, y: number, k: number): void => { scrawl(b, r, q, [px, y, z - 0.0052], LEFT, HIGH, fitted(q, k, 0.2), GRAPHITE); }; b.mat(M.pMetal, 0xc7b98c).box(px, py, z - 0.0025, 0.24, 0.15, 0.005, { b: 0.002, skip: 'Z', grain: 'x' }); line('8 PERSONS', py + 0.04, 0.026); line('OR ONE', py + 0.002, 0.026); line('AND WHAT CAME WITH THEM', py - 0.036, 0.016);
  });
});

/** one of its two doors: s says which. They meet at 0, and between them there is room for a fingernail. Whoever looks closely sees that something goes past on the other side */
defProp('cabindoor', (b, p) => {
  const s = num(p, 's', 1), { w, h } = LEAF; b.tess = 0.3; const m = 0.02; /* it reaches into its frame on all sides, or one could see past it */ b.mat(M.pMetal, 0xb3b0a5).box(s * ((w + m) / 2 + 0.0015), 0.003 + (h + 0.012) / 2, 0, w + m - 0.003, h + 0.012, 0.04, { b: 0.0025, grain: 'y' }); b.mat(M.pPlastic, 0x151514).box(s * 0.005, 0.003 + (h + 0.012) / 2, 0, 0.006, h + 0.008, 0.044, { b: 0.001 });
  if (s > 0) for (const [q, i] of [[1, INSIDE], [-1, OUTSIDE]]) b.emit(X_LIFT, 0xffffff, 2).quad([-q * 0.0028, 0.012, q * 0.006], [q * 0.0028, 0.012, q * 0.006], [q * 0.0028, h, q * 0.006], [-q * 0.0028, h, q * 0.006], [i * 2, 0, i * 2 + 1, 1]);
  b.occBox(s * (w / 2 + 0.03), h / 2, 0, w + 0.06, h + 0.12, 0.05, { solid: false });
});

/** what one sees of it from outside. Its back is at 0, and everything about it is known from those that do not work */
defProp('cabinframe', (b) => {
  const w = 2 * LEAF.w, h = LEAF.h, q0 = w / 2 + 0.065; b.tess = 0.4; b.mat(M.pMetal, 0x9d9a90); for (const q of [-1, 1]) b.box(q * q0, h / 2, -0.03, 0.13, h, 0.06, { b: 0.006, skip: 'Z', grain: 'y' }).box(q * (w / 2 + 0.012), h / 2, 0.027, 0.024, h, 0.054, { b: 0.002, skip: 'Z', grain: 'y' }).box(q * (w / 2 + 0.012), h / 2, 0.131, 0.024, h, 0.03, { b: 0.002, grain: 'y' }); b.box(0, h + 0.09, -0.03, w + 0.26, 0.18, 0.06, { b: 0.006, skip: 'Z', grain: 'x' });
  // nothing goes through from one side of the doors to the other, or it would be as light out here as in there
  for (const q of [0.027, 0.132]) b.mat(M.pMetal, 0x9d9a90).box(0, h + 0.025, q, w + 0.05, 0.04, 0.052, { b: 0.003 }).mat(M.pMetal, 0xc4c1b6).box(0, 0.003, q, w + 0.04, 0.006, 0.052, { b: 0.001, grain: 'x' }); b.mat(M.pPlastic, 0x20201e).box(0, 0.002, 0.08, w + 0.04, 0.004, 0.05, { b: 0 });
  counter(b, 0, h + 0.09, -0.06, 0.2);
  const x = -q0, y = 1.1; b.mat(M.pMetal, 0xcfcac0).box(x, y, -0.064, 0.074, 0.2, 0.008, { b: 0.002, skip: 'Z', grain: 'y' }); for (const [q, i] of [[0.042, UP], [-0.042, DOWN]]) { ring(b, x, y + q, -0.0684, 0.0175, 0.0225, i); b.mat(M.pPlastic, 0xe6e2d4).cyl([x, y + q, -0.068], [x, y + q, -0.073], 0.0168, 0.0158, 24); b.mat(M.pPlastic, DARK); const k = i === UP ? 1 : -1; b.quad([x + 0.007 * k, y + q - 0.005 * k, -0.0733], [x - 0.007 * k, y + q - 0.005 * k, -0.0733], [x - 0.0004 * k, y + q + 0.007 * k, -0.0733], [x + 0.0004 * k, y + q + 0.007 * k, -0.0733]); }
});
/** what is laid in front of it. l 1: what falls out of the cabin while the doors are open falls on this */
defProp('cabinsill', (b, p) => { b.tess = 0.5; b.mat(M.pMetal, 0xb8b5aa).box(0, 0.002, -0.05, 1.04, 0.004, 0.1, { b: 0.001, grain: 'x' }); if (num(p, 'l', 0)) b.lightRect([0, 1.02, -0.02], [-0.48, 0, 0], [0, 1.0, 0], [2.3, 2.3, 2.3], FILM, 7); });
/** a floor that has been bricked up. It waits where nobody can see it, between the doors and whoever is inside */
defProp('cabinblind', (b) => { b.tess = 0.25; b.mat(M.brickWall, 0xffffff).quad([-0.54, 0, 0], [0.54, 0, 0], [0.54, 2.12, 0], [-0.54, 2.12, 0], [0, 0, 1.08, 2.12]); });
