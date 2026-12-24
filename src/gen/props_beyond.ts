/** What there may be somebody behind. See game/beyond.ts. */
import { M, X_GROUND } from '../world/mats.ts';
import { defProp, num, PROPS } from './registry.ts';

/**
 * Ground glass in a wall. The same pane hangs on both sides of it, and it shows what is on the other one. k 0: a window between two rooms.
 * 1: down to the floor. 2: in a door. w, h: the glass. s: how far above the floor it begins
 */
defProp('frosted', (b, p, r) => {
  const k = num(p, 'k', 0), w = num(p, 'w', 1.1), h = num(p, 'h', 1.15), s = num(p, 's', 0.95), c = num(p, 'c', 0x85888a); b.tess = 0.4;
  const pane = (z: number): void => { b.mat(X_GROUND, 0xf1f6f4).quad([w / 2, s, z], [-w / 2, s, z], [-w / 2, s + h, z], [w / 2, s + h, z], [0, 0, 1, 1]); };
  if (k === 2) {
    PROPS.door(b, { w: 0.88, h: 2.04, pn: 0, k: 1, c: num(p, 'dc', 0xb7a88c), fc: num(p, 'fc', 0x77787a), hy: 1, hx: num(p, 'hx', 0.82) }, r); pane(-0.0185); b.mat(M.pMetal, c); const f = 0.024;
    for (const x of [-1, 1]) b.box(x * (w / 2 + f / 2 - 0.004), s + h / 2, -0.019, f, h + 2 * f - 0.008, 0.012, { b: 0.003, skip: 'Z' }).box(0, s + h / 2 + x * (h / 2 + f / 2 - 0.004), -0.019, w - 0.008, f, 0.012, { b: 0.003, skip: 'Z' }); return;
  }
  const f = k ? 0.055 : 0.045, d = 0.05, y0 = s - f, y1 = s + h + f; pane(-0.014); b.mat(M.pMetal, c);
  for (const x of [-1, 1]) b.box(x * (w / 2 + f / 2), (y0 + y1) / 2, -d / 2, f, y1 - y0, d, { b: 0.004, skip: 'Z' }); b.box(0, y1 - f / 2, -d / 2, w, f, d, { b: 0.004, skip: 'Z' }).box(0, y0 + f / 2, -d / 2, w, f, d, { b: 0.004, skip: 'Z' });
  if (k === 0) b.box(0, y0 - 0.012, -0.045, w + 2 * f + 0.06, 0.024, 0.09, { b: 0.005, skip: 'Z' }); // a sill. There is nothing on it
  const n = Math.round(w / 1.15); for (let i = 1; i < n; i++) b.box(-w / 2 + (i * w) / n, s + h / 2, -0.024, 0.034, h, 0.03, { b: 0.003, skip: 'Z' });
  b.mat(M.pPlastic, 0x17181a); const e = 0.007; for (const x of [-1, 1]) b.box(x * (w / 2 - e / 2), s + h / 2, -0.016, e, h, 0.006, { b: 0, skip: 'Z' }).box(0, s + h / 2 + x * (h / 2 - e / 2), -0.016, w, e, 0.006, { b: 0, skip: 'Z' }); // the rubber it sits in
});
