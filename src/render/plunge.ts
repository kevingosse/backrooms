/**
 * Under water, in the pool that is the same one everywhere (world/plunge.ts). Two things are different down there.
 *
 * The haze. Water takes the red out of everything first, and what it gives back itself is turquoise. That is part of the shader for all surfaces, but only of the one for places that have such a pool (DIP).
 *
 * And the surface, seen from below. Whoever looks up steeply enough looks out of it, and everything there is out there, down to the horizon on every side, fits into one round window. Flatter than that it is a mirror, and shows
 * the walls and the floor. What is up there is drawn from a point right above them into the sides of a cube, and what is down here upside down into a picture (Renderer.dive). This only finds the right spot in both, for a surface that is never quite still.
 */
import type { Pose } from './renderer.ts';
import type { V3 } from '../core/math.ts';
import { CALM, DEEP, INDEX, LONG, Plunge, RISE, TREADS, WIDE, pointOf } from '../world/plunge.ts';
import { DX, DZ } from '../core/iso.ts';
import { CELL, Sheet, WATER } from '../world/sheet.ts';
import type { VisibleSet } from '../world/visible.ts';

/** how high the surface is (m) */
const Y = WATER / 100;
/** what the water itself shines with, once there is enough of it */
export const DIM: V3 = [0.0015, 0.018, 0.03]; /** how much of the colour it takes for whoever is in it, as a share of what it says for water in Biome.water */ export const THICK = 0.6;
/** how much more than what is on the screen has to be in the picture of what it mirrors: it is never quite still */
export const WIDER = 1.22;

/** the lamps down there: where, and how much of their light the water in front of them sends back. Below 0: the warm one */
function gleams(s: Sheet): Float32Array {
  const o = new Float32Array(24), P = s.plunge; let n = 0; if (P) for (const p of s.props) { if (p.y > -1 || n > 5) continue; const a = (p.yaw * Math.PI) / 180; if (p.type === 'deeplamp') o.set([p.x + Math.sin(a) * 0.05, p.y, p.z - Math.cos(a) * 0.05, 0.016], n++ * 4); else if (p.type === 'floorlamp') o.set([p.x, p.y + 1.5, p.z, -0.007], n++ * 4); } return o;
}
/** what the shader has to know about the place itself: the rectangle of the room above it, how high its ceiling is, the rectangle of the pool, and its steps: which way they go down, where they begin along that, and how steep they are */
/** what they see who are down there. at: the point what is above the water is seen from, and which sides of the cube will be looked at (sidesOf), none of them if nothing up there is in view. out: what can be seen from that point. here: the pool itself, nothing else is there for them */
export interface Dive { at: V3; sides: number; out: VisibleSet; here: VisibleSet }
export interface Basin { hall: [number, number, number, number]; top: number; pool: [number, number, number, number]; down: [number, number, number, number] }
function basin(s: Sheet): Basin {
  const P = s.plunge as Plunge, hall: Basin['hall'] = [1e9, 1e9, -1e9, -1e9], [x, z] = pointOf(P, 0, WIDE / 2), dx = DX[P.d], dz = DZ[P.d], [u, v] = pointOf(P, 1 / TREADS, 0) /* the first step is as high as the floor */, [e, f] = pointOf(P, LONG, WIDE);
  for (let c = 0; c < s.open.length; c++) if (s.open[c] && (s.room[c] === P.hall || s.room[c] === P.room)) { const X = (c % s.w) * CELL, Z = ((c / s.w) | 0) * CELL; hall[0] = Math.min(hall[0], X); hall[1] = Math.min(hall[1], Z); hall[2] = Math.max(hall[2], X + CELL); hall[3] = Math.max(hall[3], Z + CELL); }
  return { hall, top: s.ceilH[P.z * s.w + P.x] / 100, pool: [Math.min(u, e), Math.min(v, f), Math.max(u, e), Math.max(v, f)], down: [dx, dz, x * dx + z * dz, RISE / 100 / CELL] };
}

const known = new WeakMap<Sheet, { B: Basin; lamps: Float32Array }>();
/** both of that, worked out once */
export function poolOf(s: Sheet): { B: Basin; lamps: Float32Array } { let o = known.get(s); if (!o) known.set(s, (o = { B: basin(s), lamps: gleams(s) })); return o; }

/** the sides of the cube, and what is right, up and ahead in each of them. That is how the graphics card wants it. What is below the horizon is never looked at, so there are only five of them */
export const SIDES: { at: number; r: V3; u: V3; f: V3 }[] = [{ at: 0, r: [0, 0, -1], u: [0, -1, 0], f: [1, 0, 0] }, { at: 1, r: [0, 0, 1], u: [0, -1, 0], f: [-1, 0, 0] }, { at: 2, r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0] }, { at: 4, r: [1, 0, 0], u: [0, -1, 0], f: [0, 0, 1] }, { at: 5, r: [-1, 0, 0], u: [0, -1, 0], f: [0, 0, -1] }];

/** Which of the sides will be looked at (one bit for each, 1 << at)? q: where they are and which way they look. tan: half the height of their picture. at: the point the cube is seen from */
export function sidesOf(q: Pose, tan: number, asp: number, B: Basin, at: V3): number {
  const sy = Math.sin(q.yaw), cy = Math.cos(q.yaw), sp = Math.sin(q.pitch), cp = Math.cos(q.pitch), [x0, z0, x1, z1] = B.hall; let o = 0;
  for (let j = 0; j <= 12; j++) for (let i = 0; i <= 18; i++) {
    const a = ((i / 9 - 1) * 1.02) * tan * asp, b = ((j / 6 - 1) * 1.03) * tan, l = Math.hypot(a, b, 1), dx = (cy * a - sy * sp * b + sy * cp) / l, dy = (cp * b + sp) / l, dz = (sy * a + cy * sp * b - cy * cp) / l; if (dy <= 0) continue;
    for (const [m, n] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = m * CALM, nz = n * CALM, k = 1 / Math.hypot(nx, 1, nz), c = (dx * nx + dy + dz * nz) * k, s2 = INDEX * INDEX * (1 - c * c); if (c <= 0 || s2 >= 1) continue; const e = (Math.sqrt(1 - s2) - INDEX * c) * k, X = INDEX * dx + e * nx, Y1 = Math.max(0.004, INDEX * dy + e), Z = INDEX * dz + e * nz;
      const t = (Y - q.y) / dy, sx = q.x + dx * t, sz = q.z + dz * t, u = Math.min(X > 1e-6 ? (x1 - sx) / X : X < -1e-6 ? (x0 - sx) / X : 1e9, Z > 1e-6 ? (z1 - sz) / Z : Z < -1e-6 ? (z0 - sz) / Z : 1e9, (B.top - Y) / Y1), vx = sx + X * u - at[0], vy = Y + Y1 * u - at[1], vz = sz + Z * u - at[2], ax = Math.abs(vx), az = Math.abs(vz);
      o |= vy >= ax && vy >= az ? 4 : ax >= az ? (vx > 0 ? 1 : 2) : vz > 0 ? 16 : 32;
    }
  }
  return o;
}

/** in front of the vertex shader and of the one for all surfaces: they are drawn as somebody sees them who is in the water */
export const DIP = '#define DIP\n';
/** what is left of a colour after so much water, and what the water adds. e: the eye, d: which way they look, l: how far it is */
export const MURK = `uniform vec4 uThick, uGleam[6]; /* how much it takes of each colour (1/m), and whether there is any in front of them. Its lamps, see gleams() */ uniform vec3 uDeep;
vec3 sunk(vec3 c, vec3 e, vec3 d, float l){
  vec3 o = uDeep*(1.-exp(-uThick.rgb*l)); for(int i=0;i<6;i++){ vec4 g = uGleam[i]; if(g.w==0.) break; vec3 a = e-g.xyz; float m = -dot(a,d), h = sqrt(max(dot(a,a)-m*m,.006)); o += (g.w>0.?vec3(.62,1.,.96):vec3(1.,.66,.34))*abs(g.w)*(atan((l-m)/h)+atan(m/h))/h*exp(-uThick.rgb*(clamp(m,0.,l)+h)); }
  return c*exp(-uThick.rgb*l)+o;
}
`;

export const VS_LID = `precision highp float; uniform mat4 uVP; uniform vec4 uPool; out vec3 vP;
void main(){ vec2 c = vec2(gl_VertexID&1,gl_VertexID>>1); c = mix(uPool.xy-.03,uPool.zw+.03,c); vP = vec3(c.x,${Y.toFixed(3)},c.y); gl_Position = uVP*vec4(vP,1.); }`;
export const FS_LID = `precision highp float; precision highp int; precision highp sampler3D; precision highp samplerCube;
in vec3 vP; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler3D uNoise; uniform samplerCube uOut; uniform sampler2D uRefl; uniform mat4 uWide; uniform vec3 uEye, uAt; uniform vec4 uFree, uRing[12], uPool, uDown, uHall, uSkin; /* uSkin: how high the ceiling is up there, whether there is a picture of it, how large one pixel is here (rad), and one of that picture */ uniform float uTime, uGain, uRings;
#define PER(s) (floor((s)*192.+.5)/192.)
${MURK}vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
vec3 dec(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.002); }
/* the same rings as from above, see rings() in shaders.ts */
vec2 rings(vec2 p){ vec2 o = vec2(0.); for(int i=0;i<12;i++){ if(float(i)>=uRings) break; vec4 k = uRing[i]; vec2 d = p-k.xy; float l = length(d)+1e-4, s = .07+.04*k.z, e = (l-.55*k.z)/s; if(abs(e)<3.) o += d/l*sin(e*4.6)*exp(-e*e*.55)*k.w/sqrt(.35+l); } return o; }
/* how far it is to where something ends */
float till(float p, float d, float a, float b){ return d>1e-5?(b-p)/d:d<-1e-5?(a-p)/d:1e5; }
/* what one sees up there from p, looking along r. All of it is as far away as the walls and the ceiling, and most of it is */
vec3 room(vec3 r, float lod){ r.y = max(r.y,.004); float k = max(min(min(till(vP.x,r.x,uHall.x,uHall.z),till(vP.z,r.z,uHall.y,uHall.w)),(uSkin.x-vP.y)/r.y),0.); return dec(textureLod(uOut,vP+r*k-uAt,lod).rgb); }
void main(){
  o1 = vec4(0.); vec3 d = vP-uEye; float dist = length(d); d /= dist;
  vec2 w = vec2(uFree.x*vP.x-uFree.y*vP.z+uFree.z,uFree.y*vP.x+uFree.x*vP.z+uFree.w), g = vec2(0.); float t = uTime*.55; // exactly as in shaders.ts, only that this one sees it from the other side
  for(int i=0;i<4;i++){ float f = 2.1*pow(1.83,float(i)), a = float(i)*2.1+.7; vec2 e = vec2(cos(a),sin(a)); vec4 nz = texture(uNoise,vec3(w*PER(f*.045)+e*t*.06*sqrt(f),t*.035+float(i)*.37)); g += (nz.xy-.5)*(1./sqrt(f)); }
  vec2 s = (vec2(uFree.x*g.x+uFree.y*g.y,uFree.x*g.y-uFree.y*g.x)+rings(vP.xz)*2.3)*.16; float l = length(s), m = ${Math.tan(CALM).toFixed(5)}; s *= m*tanh(l/m)/max(l,1e-5); vec3 n = normalize(vec3(s.x,1.,s.y)); float ci = max(dot(d,n),.004);
  // what it mirrors: from where the light comes that it sends down to them
  vec3 r = d-2.*ci*n, p = vec3(clamp(vP.x,uPool.x,uPool.z),vP.y,clamp(vP.z,uPool.y,uPool.w)); r.y = min(r.y,-.012); float k = min(min(till(p.x,r.x,uPool.x,uPool.z),till(p.z,r.z,uPool.y,uPool.w)),(p.y+${(DEEP / 100).toFixed(3)})/-r.y), v = r.y+uDown.w*dot(r.xz,uDown.xy); if(v<0.) k = min(k,(p.y+uDown.w*(dot(p.xz,uDown.xy)-uDown.z))/-v);
  vec3 q = p+r*max(k,0.); q.y = min(q.y,p.y-.004-dist*.0015); /* right at the edge there is nothing in the picture of it: both sides of the water end a little before it */ vec4 c = uWide*vec4(q.x,2.*vP.y-q.y,q.z,1.); vec2 u = clamp(c.xy/max(c.w,.02)*.5+.5,vec2(.002),vec2(.998)); vec4 a = textureLod(uRefl,u,clamp(log2(1.+dist*.09),0.,2.)); vec3 col = a.a<.02?uDeep:dec(a.rgb/a.a);
  if(uSkin.y>.5){ // and what one sees through it. Every colour goes its own way: the edge of the window has all of them
    vec3 o = vec3(0.), F = vec3(1.); for(int i=0;i<3;i++){
      float e = i==0?1.3308:i==1?${INDEX.toFixed(4)}:1.3390, s2 = e*e*(1.-ci*ci); if(s2>=.9999) continue; float ct = sqrt(1.-s2), x = (e*ci-ct)/(e*ci+ct), y = (ci-e*ct)/(ci+e*ct); F[i] = .5*(x*x+y*y);
      vec3 R = normalize(e*d+(ct-e*ci)*n), T = normalize(n-dot(n,R)*R); float far = uSkin.z*e*ci/max(ct,.03), lod = max(0.,log2(max(far*.34,uSkin.z*e)/uSkin.w)); /* near the edge a lot of it lies behind each pixel, one above the other */
      for(int j=-1;j<2;j++) o[i] += room(R+T*(far*.33*float(j)),lod)[i]/3.; }
    col = mix(sunk(o,uEye,d,dist),col,F);
  }
  o0 = vec4(enc(col*uGain),1.);
}`;
