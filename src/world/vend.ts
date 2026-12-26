/**
 * The machine: how large it is, where in it everything is, and how something gets out of it. In metres, from the middle of its back on the floor. Its front is at -z, so what somebody in
 * front of it sees on the left has the larger x. Twelve of them, four next to each other, three rows: 0 is at the top on the left.
 */
import type { V3 } from '../core/math.ts';

export const CASE = { w: 1.84, h: 2.08, d: 0.98 };
/** what one looks through */
export const PANE = { x0: -0.53, x1: 0.87, y0: 0.72, y1: 1.8 };
export const COLS = 4, ROWS = 3, SLOTS = COLS * ROWS;
/** how wide a room is in there, from wall to wall; how thick the cardboard is, and how high the card behind it stands above it */
export const INNER = 0.312, CARD = 0.004, HEAD = 0.054;
/** the front edge of a row: how high up it is, and by how much it leans back (degrees): the lower ones more, or nobody could look into them */
const ROW: [number, number][] = [[1.45, 1], [1.12, 9], [0.79, 17]];
/** where the front edge of all rows is, how far back they go, how high above them the cartons lie (on two coils), and how far behind the edge */
export const TRAY = { z: -0.72, l: 0.56, up: 0.05, back: 0.012 };
export const COIL = { r: 0.021, wire: 0.0026, pitch: 0.044, apart: 0.085 };
export interface Slot { x: number; y: number; z: number; tilt: number }
export const slot = (i: number): Slot => { const [y, tilt] = ROW[(i / COLS) | 0]; return { x: PANE.x1 - (PANE.x1 - PANE.x0) * (((i % COLS) + 0.5) / COLS), y, z: TRAY.z, tilt }; };
export const code = (i: number): string => 'ABC'[(i / COLS) | 0] + ((i % COLS) + 1);
/** where something in a slot is in the machine. y: from the tray upwards, z: from its front edge backwards */
export function inSlot(i: number, [x, y, z]: V3): V3 { const q = slot(i), a = (q.tilt * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [q.x + x, q.y + y * c - z * s, q.z + z * c + y * s]; }
/** how much smaller than it is a room of w cells is in there, and what the carton has to hold then: how wide, how high and how deep (mm) */
export const scaleOf = (w: number, cell = 1.2): number => INNER / (w * cell);
export function packed(w: number, l: number, ceil: number): { w: number; h: number; d: number } { const k = scaleOf(w) * 1000; return { w: INNER * 1000, h: Math.round(ceil * 0.01 * k), d: Math.round(l * 1.2 * k) }; }

/** how a carton lies: where its front edge is, y and z, how far it leans back (rad), and how often its coils have gone round */
export interface Lie { y: number; z: number; a: number; n: number }
/** how many turns a second the coils make, how far it leans over the edge when it gets stuck (rad), and from where on nobody sees it any more */
const SPIN = 1.05, HANGS = 0.4, GONE = 0.27, G = 9.8, STEP = 1 / 240;
export interface Fall { /** when it begins to lean, when it lets go, and when it is down (s) */ tip: number; off: number; down: number; at(t: number): Lie }
/** One of h by d metres (without the card) that is pushed out of slot i. hang: for how long it is stuck before it falls (s) */
export function fall(i: number, h: number, d: number, hang: number): Fall {
  const q = slot(i), t0 = (q.tilt * Math.PI) / 180, up = (a: number): [number, number] => [Math.cos(a), Math.sin(a)], back = (a: number): [number, number] => [-Math.sin(a), Math.cos(a)], hc = h * 0.4;
  const e0 = up(t0), E: [number, number] = [q.y + TRAY.up * e0[0], q.z + TRAY.up * e0[1]], far = TRAY.back + d / 2 + (hc * Math.sin(t0) + 0.004) / Math.cos(t0), on = far - TRAY.back, tip = far / (COIL.pitch * SPIN), B0 = back(t0), slow = 0.75;
  const edge = (a: number): [number, number] => { const b = back(a); return [E[0] - b[0] * on, E[1] - b[1] * on]; }, mid = (y: number, z: number, a: number): [number, number] => { const u = up(a), b = back(a); return [y + u[0] * hc + (b[0] * d) / 2, z + u[1] * hc + (b[1] * d) / 2]; };
  // from where it was stuck: round the edge at first, and then through the air. It cannot get further forward than to the glass
  const l: [number, number, number][] = [], I = (d * d + h * h) / 12 + hc * hc; let p = HANGS, w = 0.15, off = 0; while (p < 1.25 + t0 && l.length < 900) { const a = t0 - p, lean = -(Math.sin(a) * hc + Math.cos(a) * (d / 2 - on)); w += ((G * Math.max(0.004, lean)) / I) * STEP; p += w * STEP; const o = edge(t0 - p); l.push([o[0], o[1], t0 - p]); }
  off = l.length * STEP; const m0 = mid(...l[l.length - 1]), m1 = mid(...l[l.length - 2]); let y = m0[0], z = m0[1], vy = (m0[0] - m1[0]) / STEP, vz = (m0[1] - m1[1]) / STEP; w = Math.min(w, 5); const z0 = -CASE.d + 0.022 + h + HEAD - hc, z1 = TRAY.z - 0.02 - hc;
  while (y > GONE && l.length < 1400) { vy -= G * STEP; y += vy * STEP; z += vz * STEP; if (z < z0) { z = z0; vz *= -0.3; } if (z > z1) vz = Math.min(vz, -0.9); /* the edge is still in the way */ w += ((1.66 + t0 - p) * 190 - w * 27) * STEP; p += w * STEP; const u = up(t0 - p), b = back(t0 - p); l.push([y - u[0] * hc - (b[0] * d) / 2, z - u[1] * hc - (b[1] * d) / 2, t0 - p]); }
  const at = (t: number): Lie => {
    if (t <= tip) { const s = Math.max(0, t) * COIL.pitch * SPIN; return { y: E[0] + B0[0] * (TRAY.back - s), z: E[1] + B0[1] * (TRAY.back - s), a: t0, n: Math.max(0, t) * SPIN }; }
    const n = Math.min(t * SPIN, Math.ceil(tip * SPIN)), s = t - tip; if (s < slow + hang) { const k = Math.min(1, s / slow), r = Math.max(0, s - slow), a = t0 - HANGS * k * k * (3 - 2 * k) - 0.045 * Math.sin(r * 17) * Math.exp(-3.2 * r) * +(s > slow), o = edge(a); return { y: o[0], z: o[1], a, n }; }
    const o = l[Math.min(l.length - 1, Math.floor((s - slow - hang) / STEP))]; return { y: o[0], z: o[1], a: o[2], n };
  };
  return { tip, off: tip + slow + hang + off, down: tip + slow + hang + l.length * STEP, at };
}
