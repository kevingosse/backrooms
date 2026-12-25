/**
 * LAMPS THAT ONLY SHINE WHILE SOMEBODY MOVES BELOW THEM (game/sensor.ts). The light of a hall is baked once, with all of them on, and goes into the channel for light that is not steady. What gets to a point if only some of them are
 * on is worked out here: how much of its light a lamp has a share in depends on how far away it is, and they all hang at the corners of a grid. The far ends of the hall get a little of what comes back from the walls.
 */
import type { GpuSheet } from './renderer.ts';

/** so many lamps along each side of the piece of the grid that a shader knows */
export const SPAN = 24;
export interface Sense {
  g: GpuSheet; /** where one of the lamps is, and how far it is to the next one (m) */ grid: [number, number, number, number]; /** which one the list begins with */ base: [number, number];
  /** how bright each of them is, 0..254, four to a number, 255 where there is none */ on: Uint32Array;
  /** two places where it is lit, for those who are far away from them: x, z, how much. The fourth number is 1 while the light that is still fading comes from such lamps too, and in the second one it is how fast it gets darker around a lamp, which depends on how high it hangs */ isle: Float32Array;
}
/** how much a lamp has to do with the light so far away from the point below it (r: the square of that, m) */
const near = (r: number, h: number): number => 1 / ((1 + r * h) * (1 + r * h)) + 0.02 / (1 + r * 0.02);
/** the same as reach() below. at: how bright the lamp with this number is, or -1 */
export function reach(x: number, z: number, s: Pick<Sense, 'grid' | 'isle'>, at: (i: number, j: number) => number): number {
  const [ox, oz, px, pz] = s.grid, h = s.isle[7], u = (x - ox) / px, v = (z - oz) / pz, i0 = Math.floor(u), j0 = Math.floor(v); let a = 0, n = 1e-4;
  for (let j = j0 - 1; j < j0 + 3; j++) for (let i = i0 - 1; i < i0 + 3; i++) { const l = at(i, j); if (l < 0) continue; const k = near((i - u) ** 2 * px * px + (j - v) ** 2 * pz * pz, h) * Math.max(0, 1 - (i - u) ** 2 / 4) * Math.max(0, 1 - (j - v) ** 2 / 4); a += k * l; n += k; }
  a /= n; for (let k = 0; k < 2; k++) a += s.isle[k * 4 + 2] / (1 + ((x - s.isle[k * 4]) ** 2 + (z - s.isle[k * 4 + 1]) ** 2) * 0.012); return Math.min(a, 1.1);
}
export const SENSE_GLSL = `/* lamps that only shine while somebody moves below them, see render/sense.ts. No distance: there are none in this place */
uniform vec4 uGrid, uIsle[2]; uniform ivec2 uBase; uniform uvec4 uOn[${(SPAN * SPAN) / 16}];
float burns(ivec2 g){ g -= uBase; if(min(g.x,g.y)<0||max(g.x,g.y)>${SPAN - 1}) return 0.; int i = g.y*${SPAN}+g.x; return float((uOn[i>>4][(i>>2)&3]>>uint((i&3)*8))&255u)/254.; }
float reach(vec2 p){ if(uGrid.z<=0.) return 1.; vec2 q = (p-uGrid.xy)/uGrid.zw; ivec2 b = ivec2(floor(q)); float a = 0., n = 1e-4, h = uIsle[1].w;
  for(int j=-1;j<3;j++) for(int i=-1;i<3;i++){ ivec2 g = b+ivec2(i,j); float s = burns(g); if(s>1.001) continue; vec2 e = vec2(g)-q, d = e*uGrid.zw, w = max(1.-e*e*.25,0.); float r = dot(d,d), k = (1./((1.+r*h)*(1.+r*h))+.02/(1.+r*.02))*w.x*w.y; a += k*s; n += k; }
  a /= n; for(int i=0;i<2;i++){ vec2 d = p-uIsle[i].xy; a += uIsle[i].z/(1.+dot(d,d)*.012); } return min(a,1.1); }`;
