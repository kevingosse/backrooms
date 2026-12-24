/** Windows with something behind them, and what belongs in front of the largest one. What is outside is made up in render/yard.ts */
import { defProp, num } from './registry.ts';
import { M, X_VIEW } from '../world/mats.ts';

/** how large the room is that one looks out of, from the middle to the sides, up, and from the glass to the wall at the back. Where the chair and the lamp stand, seen by somebody who looks out: to the right of the middle, and how far from the glass */
export const YARD = { w: 4.72, h: 2.85, l: 5.78, chair: [-0.9, 2.1] as [number, number], lamp: [-1.95, 2.45] as [number, number], door: 1.8, west: 4.2, east: 3.0, across: 13.2, storey: 3.3 };

/** glass from the floor to nearly the ceiling, 9 m wide, in four parts. The same as in the shader (FS_YARD, `big`): there is one like it on every floor over there */
defProp('yardglass', (b) => {
  const w = 4.58, y0 = 0.08, y1 = 2.62, z = -0.02; b.tess = 1.2; b.emit(X_VIEW, 0xffffff, 1); b.quad([w, y0, z], [-w, y0, z], [-w, y1, z], [w, y1, z], [-w, y0, w, y1]);
  b.tess = 0.5; b.mat(M.pPaint, 0x3b3733); for (let i = -2; i <= 2; i++) b.box(i === 2 ? w - 0.0225 : i === -2 ? -w + 0.0225 : i * w / 2, (y0 + y1) / 2, -0.03, i === 2 || i === -2 ? 0.045 : 0.048, y1 - y0, 0.06, { b: 0.005, skip: 'Z' });
  for (const y of [y0 + 0.0225, y1 - 0.0225]) b.box(0, y, -0.0295, w * 2 - 0.01, 0.045, 0.058, { b: 0.005, skip: 'Z' }); b.occBox(0, y0 + 0.05, -0.03, w * 2, 0.1, 0.06, { solid: false });
});
