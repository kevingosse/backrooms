/** What is shown to people: things with something written underneath, and pictures of where whoever is looking at them has been. */
import type { MB } from '../build/mb.ts';
import type { RNG } from '../core/rng.ts';
import type { V3 } from '../core/math.ts';
import { M, X_PHOTO, X_PORTRAIT } from '../world/mats.ts';
import { EXHIBITS, HIGH, NOW, VISITOR } from './museum.ts';
import { fitted, scrawl } from './props_drawn.ts';
import { PROPS, defProp, num } from './registry.ts';

const LEFT: V3 = [-1, 0, 0], UP: V3 = [0, 1, 0], INK = 0x101014, SOFT = 0x35353b, WHITE = 0xe9e7df;
/** a card on a stand, for somebody who looks down at it */
function card(b: MB, r: RNG, t: string, x: number, z: number, yaw = 0): void {
  const l = t.split('|'); b.push(x, 0, z, yaw); b.tess = 0.3; b.mat(M.pMetal, 0x26272a).cyl([0, 0, 0], [0, 0.93, 0], 0.012, 0.012, 10).cyl([0, 0, 0], [0, 0.012, 0], 0.13, 0.13, 20); b.push(0, 0.98, 0, 0, 50); b.mat(M.pPaint, 0xf1efe8).box(0, 0, 0.006, 0.5, 0.3, 0.012, { b: 0.003 });
  const h = Math.min(...l.slice(1).map((s) => fitted(s, 0.036, 0.46))); l.forEach((s, i) => scrawl(b, r, s, [0, i ? 0.026 - (i - 1) * 0.052 : 0.094, -0.0012], LEFT, UP, i ? h : fitted(s, 0.056, 0.44), i ? SOFT : INK)); b.pop(); b.occCyl(0, 0, 0, 1.05, 0.08, { light: false }); b.pop();
}
/** one of them, with what is known about it. k: which. The card is in front of it, on the right */
defProp('exhibit', (b, p, r) => {
  const k = num(p, 'k', 0), e = EXHIBITS[k], w = e.w ?? (e.on === 'column' ? 0.5 : 1.1), l = e.l ?? w, h = HIGH[e.on]; b.tess = 0.3;
  if (h) { b.mat(M.pPaint, WHITE).box(0, h / 2 + 0.02, 0, w, h - 0.04, l, { b: 0.004 }).box(0, 0.02, 0, w - 0.06, 0.04, l - 0.06, { b: 0, skip: 'yY' }); b.occBox(0, h / 2, 0, w, h, l); } else PROPS.stanchion(b, { n: 4, w, l, c: 0x6d1c22 }, r);
  if (k === VISITOR) { b.mat(M.pPaint, 0x2a2c31); for (const s of [-1, 1]) for (const [z, a, c] of [[-0.05, 0.047, 0.095], [0.115, 0.036, 0.045]]) b.surf(18, 1, (u, v) => { const q = u * Math.PI * 2; return [s * 0.12 + Math.cos(q) * a * v, h + 0.0035, z - Math.sin(q) * c * v]; }, { two: true }); }
  if (e.t) for (const s of e.twice ? [1, -1] : [1]) { const face = e.twice === 'facing' ? -1 : 1; b.push(0, h, e.twice === 'facing' ? s * 0.68 : (e.d ?? 0) / 2, face * s > 0 ? 0 : 180); PROPS[e.t](b, { ...e.p }, r); b.pop(); }
  b.tess = 0.3; card(b, r, e.text, Math.min(0.95, w / 2 + 0.16), -l / 2 - 0.2, -14);
});

/** the card by itself */
defProp('standcard', (b, p, r) => { card(b, r, String(p.t ?? ''), 0, 0); });
/**
 * A wall for those behind it, and a window for those in front of it. The front is where one looks in from. w, h: how large. rw, rd: the room
 * behind it (m). What it says is only there for one side each
 */
defProp('pane', (b, p, r) => {
  const w = num(p, 'w', 4), h = num(p, 'h', 2.5); b.tess = 0.4; b.mat(M.pMetal, 0x202226); for (const s of [-1, 1]) b.box(s * (w / 2 - 0.035), h / 2, 0, 0.07, h, 0.11, { b: 0.004 }); b.box(0, 0.06, 0, w - 0.14, 0.12, 0.13, { b: 0.004 }).box(0, h - 0.05, 0, w - 0.14, 0.1, 0.11, { b: 0.004 });
  const n = Math.max(1, Math.round(w / 2.2)); b.mat(M.pPlastic, 0x3a3d40); for (let i = 1; i < n; i++) b.box(-w / 2 + (i * w) / n, h / 2, 0, 0.008, h - 0.22, 0.014, { b: 0 });
  scrawl(b, r, 'PLEASE DO NOT KNOCK', [w / 2 - 0.62, 1.02, -0.004], LEFT, UP, 0.048, WHITE); scrawl(b, r, 'THEY THINK IT IS A WALL', [w / 2 - 0.62, 0.95, -0.004], LEFT, UP, 0.034, WHITE); scrawl(b, r, 'WALL', [0, 1.52, 0.004], [1, 0, 0], UP, 0.17, INK);
  b.occBox(0, h / 2, 0, w, h, 0.05, { light: false }).occBox(0, 0.06, 0, w, 0.12, 0.13);
});
/** once in a while one of them has to be cleaned. It keeps still */
defProp('cleaning', (b, p, r) => {
  PROPS.gurney(b, {}, r); b.push(0, 0.93, -0.88, 0, 90); PROPS.somebody(b, { lie: 1 }, r); b.pop(); b.occBox(0, 0.92, 0, 0.5, 0.24, 1.75, { solid: false }); b.tess = 0.2; b.push(0.62, 0, 0.3, 20);
  b.mat(M.pPlastic, 0x5b7f9a).lathe(0, 0, [[0.1, 0], [0.135, 0.27], [0.145, 0.27], [0.145, 0.285], [0.128, 0.285], [0.12, 0.2]], 22); b.mat(M.pPlastic, 0x8fa5a6).cyl([0, 0.2, 0], [0, 0.204, 0], 0.119, 0.119, 22); b.mat(M.pFabric, 0xd9b64a).push(0.05, 0.292, 0.09, 35, 0, 8).box(0, 0.02, 0, 0.13, 0.045, 0.08, { b: 0.01 }).pop(); b.occCyl(0, 0, 0, 0.29, 0.14); b.pop(); void p;
});

/** a sheet of paper with a picture on it, and underneath what somebody has written. i: which of them */
const sheet = (b: MB, i: number, w: number, y: number, z: number): void => { const h = w * 0.75, e = 0.0015, u = (i % 4) / 4, v = ((i / 4) | 0) / 4; b.mat(X_PHOTO, 0xffffff).quad([w / 2, y - h / 2, z], [-w / 2, y - h / 2, z], [-w / 2, y + h / 2, z], [w / 2, y + h / 2, z], [u + e, v + 0.25 - e, u + 0.25 - e, v + e]); };
const frame = (b: MB, w: number, h: number, c: number, f = 0.022, d = 0.03): void => { b.mat(M.pPaint, c); for (const s of [-1, 1]) b.box(s * (w / 2 + f / 2), 0, -d / 2, f, h + 2 * f, d, { b: 0.003, skip: 'Z' }).box(0, s * (h / 2 + f / 2), -d / 2, w, f, d, { b: 0.003, skip: 'Z' }); };
/** hangs on a wall. i: which one, see museum.ts. w: how wide (m) */
defProp('photo', (b, p) => { const w = num(p, 'w', 1.2); b.tess = 0.4; b.push(0, 0, 0, 0, 0, num(p, 'tilt', 0)); frame(b, w, w * 0.75, num(p, 'c', 0x1b1b1d)); sheet(b, num(p, 'i', 0), w, 0, -0.014); b.pop(); });
/** the last of them. It is not finished */
defProp('photolive', (b, p) => { const w = num(p, 'w', 1.2), k = w / 480; b.tess = 0.4; frame(b, w, w * 0.75, num(p, 'c', 0x1b1b1d)); sheet(b, NOW, w, 0, -0.014); const x = 220 * k, y = 22.5 * k, h = 137.5 * k; b.mat(X_PORTRAIT, 0xffffff).quad([x, y - h, -0.0155], [-x, y - h, -0.0155], [-x, y + h, -0.0155], [x, y + h, -0.0155], [0, 0.0833, 1, 0.9167]); });
/** nothing in it but the wall */
defProp('emptyframe', (b, p) => { const w = num(p, 'w', 1.2), h = num(p, 'h', w * 0.75); b.tess = 0.4; frame(b, w, h, num(p, 'c', 0x8a6a35), num(p, 'f', 0.07), 0.045); });
/** a card on the wall next to something. t: lines */
defProp('wallcard', (b, p, r) => { const l = String(p.t ?? '').split('|'), w = num(p, 'w', 0.42), h = 0.07 + l.length * 0.052; b.tess = 0.4; b.mat(M.pPaint, 0xf1efe8).box(0, 0, -0.004, w, h, 0.008, { b: 0.001, skip: 'Z' }); const k = Math.min(...l.slice(1).map((s) => fitted(s, 0.032, w * 0.9))); l.forEach((s, i) => scrawl(b, r, s, [0, h / 2 - 0.056 - i * 0.052, -0.0092], LEFT, UP, i ? k : fitted(s, 0.044, w * 0.9), i ? SOFT : INK)); });
/** a stand that turns, with cards to send home. All of them are of the same few places */
defProp('photocards', (b) => {
  b.tess = 0.4; b.mat(M.pMetal, 0xb9bdb8).cyl([0, 0, 0], [0, 0.03, 0], 0.24, 0.22, 24).cyl([0, 0.03, 0], [0, 1.78, 0], 0.016, 0.016, 10); let n = 0;
  for (let a = 0; a < 4; a++) { b.push(0, 0, 0, a * 90 + 14); for (let y = 0; y < 4; y++) for (const s of [-1, 1]) { b.push(s * 0.115, 0.66 + y * 0.29, -0.17, 0, 9); sheet(b, (n = (n + 5) % 12), 0.2, 0, 0); b.mat(M.pPaint, 0xe6e3d8).quad([-0.1, -0.075, 0.002], [0.1, -0.075, 0.002], [0.1, 0.075, 0.002], [-0.1, 0.075, 0.002]); b.mat(M.pMetal, 0xb9bdb8).box(0, -0.082, -0.01, 0.21, 0.012, 0.03, { b: 0 }); b.pop(); } b.pop(); }
  b.occCyl(0, 0, 0, 1.8, 0.26);
});
/** an open book, and who has written in it. t: lines, the last one is not from today */
defProp('guestbook', (b, p, r) => {
  const l = String(p.t ?? '').split('|'); b.tess = 0.3; b.mat(M.pWood, 0x6b4a34).box(0, 0.45, 0, 0.12, 0.86, 0.12, { b: 0.006 }).box(0, 0.02, 0, 0.5, 0.04, 0.42, { b: 0.006 }); b.push(0, 0.96, 0, 0, 62); b.mat(M.pWood, 0x6b4a34).box(0, 0, 0.022, 0.78, 0.52, 0.024, { b: 0.006 }); b.mat(M.pPaint, 0x23201e).box(0, 0, 0.007, 0.7, 0.44, 0.006, { b: 0.002 });
  b.mat(M.pPaint, 0xf0ecdf); for (const s of [-1, 1]) b.surf(8, 1, (u, v) => { const x = s * u * 0.335; return [x, (v - 0.5) * 0.42 * -s, 0.002 - 0.016 * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (1 - u * 0.5)] as V3; }, { two: true });
  l.slice(0, 14).forEach((s, i) => { const right = i > 6, y = 0.165 - (i % 7) * 0.052; scrawl(b, r, s, [right ? -0.172 : 0.172, y, -0.0165], LEFT, UP, fitted(s, 0.027, 0.27), i === l.length - 1 ? 0x23407a : INK); }); b.mat(M.pMetal, 0xb9995a).cyl([-0.36, -0.22, -0.012], [-0.3, 0.02, -0.02], 0.006, 0.004, 8); b.pop(); b.occBox(0, 0.5, 0, 0.6, 1, 0.42);
});
/** benches have no back here, so that one can also look at the other wall */
defProp('gallerybench', (b, p) => { const w = num(p, 'w', 1.8), d = 0.55; b.tess = 0.4; b.mat(M.pFabric, num(p, 'c', 0x2a2b2e)).box(0, 0.4, 0, w, 0.09, d, { b: 0.02 }); b.mat(M.pMetal, 0xa4a9ab); for (const s of [-1, 1]) b.box(s * (w / 2 - 0.12), 0.18, 0, 0.03, 0.35, d - 0.06, { b: 0.003 }); b.occBox(0, 0.25, 0, w, 0.45, d); });
