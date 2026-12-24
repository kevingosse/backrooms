/** A picture that is right from one place. It is painted on whatever is in the way there: see art() in game/game.ts for what it shows, and the end of FS_MAIN for the paint. */
import { V3 } from '../core/math.ts';
import { M, X_ART } from '../world/mats.ts';
import { defProp, num } from './registry.ts';

const PINE = 0xffffff, PRIMER = 0xd9d5c9;
/** a piece of the wall that is painted over as far as the picture goes. Without the picture there is nothing */
defProp('mural', (b, p) => { const w = num(p, 'w', 2.4), h = num(p, 'h', 2.6); b.tess = 0.3; b.emit(X_ART, 0xffffff, 1).quad([w / 2, 0.004, -0.004], [-w / 2, 0.004, -0.004], [-w / 2, h, -0.004], [w / 2, h, -0.004]); });
/** canvas on a frame, and something behind it that keeps it upright. The front looks towards -z. o: how far out the foot goes, 0: it hangs. y: how high it begins */
defProp('flat', (b, p) => {
  const w = num(p, 'w', 1), h = num(p, 'h', 2.2), o = num(p, 'o', 0.7), y = num(p, 'y', 0.03), c = num(p, 'c', PRIMER), d = 0.04, W = w / 2, n = Math.max(1, Math.round(w / 1)), m = Math.max(1, Math.round(h / 1.2)); b.tess = 0.3;
  b.mat(M.pFabric, c).tri(); b.quad([W, y, -0.001], [-W, y, -0.001], [-W, y + h, -0.001], [W, y + h, -0.001]); b.mat(M.pFabric, 0xb9b3a4).tri(); b.quad([-W, y, 0.001], [W, y, 0.001], [W, y + h, 0.001], [-W, y + h, 0.001]);
  b.mat(M.ply, PINE).tri(); for (let i = 0; i <= n; i++) b.box(-W + 0.022 + (i * (w - 0.044)) / n, y + h / 2, d / 2 + 0.003, 0.044, h, d, { b: 0.002 }); for (let i = 0; i <= m; i++) b.box(0, y + 0.022 + (i * (h - 0.044)) / m, d / 2 + 0.003, w - 0.088, 0.044, d * 0.9, { b: 0.002, grain: 'x' });
  if (o) { for (const s of [-1, 1]) { const x = s * (W - 0.09); b.mat(M.ply, PINE).tri().box(x, 0.022, o / 2 - 0.02, 0.04, 0.044, o + 0.12, { b: 0.002, grain: 'z' }); const a: V3 = [x, y + h * 0.62, d], e: V3 = [x, 0.05, o - 0.03], L = Math.hypot(a[1] - e[1], a[2] - e[2]), t = (Math.atan2(a[1] - e[1], a[2] - e[2]) * 180) / Math.PI; b.push(e[0], e[1], e[2], 0, 180 - t).box(0, 0, -L / 2, 0.034, 0.034, L, { b: 0.002, grain: 'z' }).pop(); b.mat(M.pFabric, 0x3a3c36).sphere(x, 0.085, o * 0.72, 0.1, 0.05, 0.075, 12); } }
  else { b.mat(M.pMetal, 0x3a3d40); for (const s of [-1, 1]) b.cyl([s * W * 0.8, y + h, d / 2], [s * W * 0.8, num(p, 'up', 3.6), d / 2], 0.0035, 0.0035, 6); }
  b.occBox(0, y + h / 2, d / 2, w, h, 0.07, { light: false }); if (o) b.occBox(0, 0.3, o / 2, w - 0.1, 0.6, o, { light: false });
});
/** a box to stand things on, painted white once */
defProp('crate', (b, p) => { const w = num(p, 'w', 0.6), h = num(p, 'h', 0.6), l = num(p, 'l', w); b.tess = 0.2; b.mat(M.pPaint, num(p, 'c', PRIMER)).box(0, h / 2, 0, w, h, l, { b: 0.003 }); b.occBox(0, h / 2, 0, w, h, l, { light: false }); });
