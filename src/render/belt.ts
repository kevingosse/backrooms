/**
 * Light on what is in a cabin that never stops (world/belt.ts). It stands somewhere else in every picture, so none can be built into it. Instead each of its points asks how much of the ways in it can see: that of the storey it is in,
 * and that of the one it is about to come to. A way in is taken for a window with a sky behind it (Built.belt) and cut into strips from top to bottom, and what arrives of each of them can be written down exactly. Then there is the
 * lamp in the cabin, and an even share for all that goes round and round in it. Whether a storey is the one they are in or the next one makes no difference, so nothing changes when they get from one into the other.
 *
 * The same in TypeScript, and what the numbers mean: strip(), band() and through() in world/belt.ts.
 */
import { BANDS, DOOR, LAMP, PANE, SHAFT, SPACE, STRIPS, WIDE } from '../world/belt.ts';

const f = (v: number): string => v.toFixed(5);
/** the colour of their lamps, and how bright they are: what falls on something that is one metre away */
export const GLOW: [number, number, number] = [1.12, 0.92, 0.6], POWER = 0.21;
/** how much of that goes round in a cabin */
export const ROUND = 0.052;

export const BELT_GLSL = `
/* where the shafts are: the pier between the ways in, and which way it faces. How high a cabin is in either of them just now, how bright their lamps are, and how much of that goes round */
uniform vec4 uShaft, uChain; /* what is drawn now is in a cabin: how high its floor is, how far to the side its middle, how far up the other storey, and whether it is in one at all. Then what goes round in it, and its lamp */
uniform vec4 uCab[2], uSky[${BANDS * 2}];
const vec3 BULB = vec3(${GLOW.map(f).join(',')});
vec3 sky(int at, float s){ float q = clamp((s*.5+.5)*${f(BANDS)}-.5,0.,${f(BANDS - 1.001)}); int i = int(q); return mix(uSky[at+i].rgb,uSky[at+i+1].rgb,q-float(i)); }
vec3 slat(float x0, float x1, float y0, float y1, float d){ vec2 cx = 1./sqrt(vec2(x0*x0,x1*x1)+d*d), cy = 1./sqrt(vec2(y0*y0,y1*y1)+d*d), th = atan(x1*cy)-atan(x0*cy), ps = atan(y1*cx)-atan(y0*cx);
  return .5*vec3(d*(cx.x*ps.x-cx.y*ps.y),d*(cy.x*th.x-cy.y*th.y),y1*cy.y*th.y-y0*cy.x*th.x+x1*cx.y*ps.y-x0*cx.x*ps.x); }
/* l: from here to the lamp */
float bulb(vec3 l, vec3 n){ float r = length(l); return max(dot(n,l)/r,0.)*(.3+.7*clamp(l.y/r,0.,1.))/(r*r+.004); }
vec3 framed(vec3 p){ vec2 a = p.xz-uShaft.xy; return vec3(dot(a,uShaft.zw),p.y,a.y*uShaft.z-a.x*uShaft.w); }
vec3 aboard(vec3 P, vec3 N){
  vec3 p = framed(P), n = vec3(dot(N.xz,uShaft.zw),N.y,N.z*uShaft.z-N.x*uShaft.w); p.x -= uCab[0].y; bool front = p.z<.115&&n.z<-.4; /* the outside of its front is right behind the way in, and sees all of that */
  float d = front?p.z+.06:max(p.z-${f(PANE)},.01); vec3 o = uCab[1].rgb*(front?.2:1.);
  for(int i=0;i<2;i++){ float up = i==0?0.:uCab[0].z, y = p.y-up, a = front?0.:max(0.,uCab[0].x-up), h = ((front?${f(DOOR)}:min(${f(DOOR)},uCab[0].x-up+${f(DOOR)}))-a)*${f(1 / STRIPS)}; if(h<.0004) continue;
    for(int j=0;j<${STRIPS};j++){ float e = a+float(j)*h-y, g = e+h, k = max(dot(slat(${f(-WIDE)}-p.x,${f(WIDE)}-p.x,e,g,d),vec3(n.xy,-n.z)),0.), ca = 1./length(vec2(e,d)), cb = 1./length(vec2(g,d)); vec2 S = vec2(e*ca+g*cb,d*(ca+cb)); o += sky(i*${BANDS},.85*S.x/length(S))*(k*.31831); } }
  if(!front) o += BULB*(uCab[1].w*bulb(vec3(-p.x,uCab[0].x+${f(LAMP[0])}-p.y,${f(LAMP[1])}-p.z),n));
  return o;
}
/* on the wall between two floors: there is no light there but that of the cabin whose open side is in front of it */
vec3 passed(vec3 P, vec3 N, float w){
  vec3 p = framed(P), n = vec3(dot(N.xz,uShaft.zw),N.y,N.z*uShaft.z-N.x*uShaft.w); bool up = w<1.5; p.x -= up?${f(SHAFT)}:${f(-SHAFT)}; float q = mod(p.y-(up?uChain.x:uChain.y),${f(SPACE)});
  return BULB*((uChain.z*bulb(vec3(-p.x,${f(LAMP[0])}-q,${f(LAMP[1])}-p.z),n)+uChain.w)*smoothstep(-.01,.05,q)*smoothstep(${f(DOOR + 0.02)},${f(DOOR - 0.05)},q)+.0015);
}`;
