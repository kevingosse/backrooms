/**
 * What is on. It is the same film on every screen, and which part of it depends on nothing but the time: when somebody is put
 * somewhere else in the middle of it, it simply goes on. The shader draws it (X_FILM, GLSL_FILM in render/shaders.ts). This is
 * how much light it gives off, for everything that does not see the film itself but only what it does to the walls.
 */
import { V3 } from '../core/math.ts';

/** how long the parts last (s): numbers, a corridor, the sea, the audience, who made it, nothing but light, and not even that */
export const REELS = [10, 22, 16, 24, 20, 12, 4] as const;
export const SHOW = REELS.reduce((a, b) => a + b, 0);
/** which part is on, and for how long it has been */
export function reel(time: number): [number, number] { let t = ((time % SHOW) + SHOW) % SHOW, i = 0; while (t >= REELS[i]) t -= REELS[i++]; return [i, t]; }

/** the same numbers as hash() in the shader */
function hash(x: number, y: number): number {
  const u = Math.imul; let a = (u(x + 65536, 1664525) + 1013904223) >>> 0, b = (u(y + 65536, 1664525) + 1013904223) >>> 0;
  a = (a + u(b, 1664525)) >>> 0; b = (b + u(a, 1664525)) >>> 0; a ^= a >>> 16; b ^= b >>> 16; a = (a + u(b, 1664525)) >>> 0; return ((a >>> 8) & 65535) / 65535;
}
/** how bright a fire is at the moment, and what colour. It never repeats while somebody looks */
export function fire(t: number): V3 { const k = 0.86 + 0.09 * Math.sin(t * 8.3 + 2.1 * Math.sin(t * 2.7)) + 0.07 * Math.sin(t * 13.7 + 1.7 * Math.sin(t * 5.1 + 1)) + 0.05 * Math.sin(t * 23.9 + 2) + 0.08 * Math.sin(t * 1.9 + Math.sin(t * 0.83) * 2); return [1.9 * k, 0.86 * k, 0.25 * k * k]; }
/** the average colour of the picture (linear) */
export function film(time: number): V3 {
  const [i, t] = reel(time), f = Math.floor((((time % SHOW) + SHOW) % SHOW) * 18), k = 0.95 + 0.1 * hash(f, 11); let c: V3 = [0.003, 0.003, 0.003];
  // measured in the picture. In the corridor there is a door every 3.2 m and a lamp every 2.4 m
  if (i === 0) { const w = 1 - 0.4 * (t % 1); c = [0.436 * w, 0.406 * w, 0.345 * w]; }
  if (i === 1) { const a = t * 3.338, b = t * 4.4506, w = 1 - 0.082 * Math.cos(a) - 0.121 * Math.sin(a) + 0.044 * Math.cos(2 * a) - 0.031 * Math.sin(2 * a) - 0.13 * Math.cos(b) - 0.046 * Math.sin(b); c = [0.271 * w, 0.217 * w, 0.11 * w]; }
  if (i === 2) c = [0.296, 0.318, 0.303];
  if (i === 3) { const l = 0.8 + 0.3 * Math.sin(t * 2.3) * Math.sin(t * 5.1 + 1); c = [0.004 + 0.0895 * l, 0.0035 + 0.0165 * l, 0.0038 + 0.0154 * l]; }
  if (i === 4) { const l = Math.min(0.019, 0.004 + 0.0025 * t, 0.004 + 0.0045 * (20 - t)); c = [l, l, l * 0.94]; }
  if (i === 5) c = [0.876, 0.854, 0.77];
  return [c[0] * k, c[1] * k, c[2] * k];
}
