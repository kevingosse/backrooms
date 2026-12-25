/** Which way round something is that can turn about any axis: w, x, y, z. A right-hand screw, as everywhere where something turns by itself */
import type { V3 } from './math.ts';

export type Quat = [number, number, number, number];
export const STILL: Quat = [1, 0, 0, 0];
export const qmul = (a: Quat, b: Quat): Quat => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
/** turned on, about x, y, z, by as much as that is long (rad) */
export function qturn(q: Quat, x: number, y: number, z: number): Quat { const a = Math.hypot(x, y, z); if (a < 1e-9) return q; const s = Math.sin(a / 2) / a, o = qmul([Math.cos(a / 2), x * s, y * s, z * s], q), l = Math.hypot(...o); return [o[0] / l, o[1] / l, o[2] / l, o[3] / l]; }
/** about which line, and by how much (rad) */
export function qaxis(q: Quat): [V3, number] { const s = Math.hypot(q[1], q[2], q[3]); return s > 1e-6 ? [[q[1] / s, q[2] / s, q[3] / s], 2 * Math.atan2(s, q[0])] : [[0, 1, 0], 0]; }
