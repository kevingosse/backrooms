import { BELT_GLSL } from './belt.ts';
import { MURK } from './plunge.ts';
import { SENSE_GLSL } from './sense.ts';
import { SLANT } from './soles.ts';
import { uvOf } from '../world/atlas.ts';
import { GLOW } from './foil.ts';
import { COATS, M } from '../world/mats.ts';
import { CORNERS, PITCH, RIDE_GLSL } from '../world/ride.ts';

export const VS_MAIN = `precision highp float; precision highp int;
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aUV; layout(location=3) in vec2 aLM; layout(location=4) in vec4 aC; layout(location=5) in vec4 aM;
uniform mat4 uVP; uniform vec4 uFree; uniform sampler2D uLM, uOld; uniform float uOldMix; uniform vec2 uLMSize, uShift; uniform vec4 uClip; uniform vec3 uLamp, uLampOld; uniform float uTime; uniform vec4 uTurn; /* the door that goes round: its middle, and how far round it is (sine and cosine) */
/* the thing that is being drawn has been set moving. uPin: the point it turns about, and what moves: 0 nothing, 1 the parts that are loose, 2 all of it, and 2 more if it is something round that rolls: then uManL is the light where it is, and w how much of that counts. uAxis: the line through it. uHop: where that point has got to. uSwing: how far round each of its parts is */
uniform vec4 uPin, uSwing[4]; uniform vec3 uAxis, uHop;
/* somebody who is not part of the place. A: where, and whether this is one at all. B: sine and cosine of the way they look, how tall. C: where they are in their step, how far the legs go. L: the light where they stand */
uniform vec4 uManA, uManB, uManC, uManD; /* B.w: how far round their head is. C.w: one arm is raised, the other one if it is below 0. Beyond 1 it goes out to the side, at 2 there is somebody's shoulder. D: how far they sit, how far both hands are up with something in them, and beyond 1 how hard they push. -1: they stand on the ceiling. -1: the light comes from below. L.w: which coat they wear */ uniform vec4 uManL;
const vec3 COAT[${COATS.length}] = vec3[${COATS.length}](${COATS.map((c) => 'vec3(' + [16, 8, 0].map((s) => (((c >> s) & 255) / 255).toFixed(4)).join(',') + ')').join(',')});
vec3 bend(vec3 p, float y, float a){ float c = cos(a), s = sin(a); p.y -= y; return vec3(p.x,c*p.y-s*p.z+y,s*p.y+c*p.z); }
/* the same to the side, about a point. g: which side is outwards */
vec3 aside(vec3 p, vec2 o, float a){ float c = cos(a), s = sin(a); p.xy -= o; return vec3(c*p.x-s*p.y+o.x,s*p.x+c*p.y+o.y,p.z); }
/* those who lie on the floor and look up are not all the same person. k: which one, and what they have on: eight things for above, four for below */
const vec3 DRESS[12] = vec3[12](${[0x8f8a7c, 0x7d332a, 0x44566a, 0xc4bdae, 0x55603f, 0xd9d4c6, 0x6a5440, 0x34363c, 0x2c3440, 0x5b5f66, 0x77694f, 0x1f2023].map((c) => 'vec3(' + [16, 8, 0].map((s) => (((c >> s) & 255) / 255).toFixed(3)).join(',') + ')').join(',')}), HAIR[4] = vec3[4](vec3(.165,.129,.106),vec3(.36,.25,.16),vec3(.62,.50,.33),vec3(.58,.57,.55));
vec3 dressed(vec3 c, int k, bool legs){ if(distance(c,vec3(.1686,.1804,.2235))<.02) return legs?DRESS[8+(k*5+1)%4]:DRESS[k%8]; if(distance(c,vec3(.902,.886,.839))<.02||distance(c,vec3(.549,.106,.122))<.02) return DRESS[k%8]; return distance(c,vec3(.165,.129,.106))<.02?HAIR[(k*3+k/5)%4]:c; }
uniform vec4 uSun; /* see render/foil.ts */
/* the last channel is light that is not steady: a bad tube, or a film. The place one has just left may have had the other kind */
vec3 lit(vec4 l, vec3 k){ return max(l.rgb,0.)+max(l.a,0.)*k; }
${SENSE_GLSL}
${RIDE_GLSL}
#ifdef BELT${BELT_GLSL}
#endif
uniform float uStep; /* how far all those steps have got, on their way to where the next one was */ uniform vec2 uLung; /* how full the lungs are of a room that lives, and its pulse */
out vec3 vP; out vec3 vN; out vec2 vUV; centroid out vec2 vLM; centroid out vec2 vLO; out vec4 vC; out vec4 vL; out vec2 vClip; flat out vec4 vM;
#ifdef TWIST
uniform vec3 uEye; uniform vec4 uTwist[3]; /* see twists() in world/upside.ts */ flat out vec3 vEye; out vec2 vAt; /* where they look from, as far as this is concerned, and which cell it is in front of */
#endif
void main(){
  vP = aP+vec3(uShift.x,0.,uShift.y); vN = aN.xyz; vUV = aUV; vC = aC; vM = aM; vL = vec4(0.);
  vec2 t = aLM/16.; vLM = t/uLMSize; vLO = t/vec2(1024.,2048.);
  if((int(aM.z+.5)&1)!=0){
    float S = reach(vP.xz); vL.rgb = lit(texelFetch(uLM, ivec2(t), 0),uLamp*S);
    if(uOldMix>0.){ vec4 o = texelFetch(uOld, ivec2(t), 0); if(o.r>=0.) vL.rgb = mix(vL.rgb,lit(o,uLampOld*(uIsle[0].w>.5?S:1.)),uOldMix); }
  }
  if(aM.y>4.5&&aM.y<5.5&&aM.w<.5){ /* one of these lamps */ vM.y = 0.; if(uGrid.z>0.) vC.a *= max(min(burns(ivec2(floor((vP.xz-uGrid.xy)/uGrid.zw+.5))),1.),.0005+.035*reach(vP.xz)); }
  if(uManA.w>.5){ // hips, knees, shoulders and elbows
    int part = int(aM.w+.5); vec3 p = vP, n = vN; bool worn = part>10; if(worn){ part -= 10; if(uManL.w<.5) p = vec3(0.); else if(part!=5) vC.rgb *= COAT[int(uManL.w-.5)]; } else if(uManL.w<-.5) vC.rgb = dressed(vC.rgb,int(-uManL.w+.5),part==1||part==2);
    bool lie = uManD.x<-.5; /* on their back. C.x: how far their arms are spread, C.y: their legs */ float f = lie?0.:uManC.x, A = lie?0.:uManC.y, S = max(uManD.x,0.), W = min(uManD.y,1.), T = max(uManD.y-1.,0.), far = 1.-smoothstep(.85,1.3,p.y), back = .13*S-.5*sin(3.14159265*S);
    if(part==10){ if(W<.02) p = vec3(0.); p.y += .1*T; }
    if(worn&&part==9&&p.y<.91) p.z += sign(p.z)*smoothstep(0.,.09,abs(p.z))*A*abs(sin(f))*(.91-p.y)*.95; /* it opens with every step */
    if(part==1||part==2){ float q = f+(part==2?3.14159265:0.), k = (pow(max(0.,cos(q+.45)),1.6)*A*2.1+1.396*S)*smoothstep(.57,.41,p.y), h = (A*sin(q)+1.396*S)*smoothstep(.99,.84,p.y); p = bend(p,.49,-k); n = bend(n,0.,-k); p = bend(p,.91,h); n = bend(n,0.,h); if(lie){ float g = part==1?-1.:1., e = uManC.y*g*smoothstep(1.,.82,p.y); p = aside(p,vec2(.09*g,.91),e); n = aside(n,vec2(0.),e); } }
    else if(part==3||part==4){ float q = f+(part==3?3.14159265:0.), raise = part==3?uManC.w:-uManC.w, g = part==3?-1.:1., side = clamp(raise-1.,0.,1.), up = raise>1.?0.:max(0.,raise), k = mix(mix(.12+A*(.55+.25*sin(q))+S*.92,1.32,up),part==3?1.53:1.645,W)*smoothstep(1.22,1.05,p.y), h = mix(mix(A*.72*sin(q)+S*.27,.86,up),(part==3?1.15:.25)+.16*T,W); if(lie){ k = mix(.10,.28,up)*smoothstep(1.22,1.05,p.y); h = 2.95*up; } p.x += (part==3?.2:-.2)*W*far; if(side>0.){ float y = p.y, e = -.3*side*smoothstep(.91,.84,y)*g; p = aside(p,vec2(.238*g,.87),e); n = aside(n,vec2(0.),e); e = 1.35*side*smoothstep(1.2,1.06,y)*g; p = aside(p,vec2(.228*g,1.13),e); n = aside(n,vec2(0.),e); e = .885*side*g; p = aside(p,vec2(.18*g,1.4),e); n = aside(n,vec2(0.),e); } else { p = bend(p,1.13,k); n = bend(n,0.,k); } p = bend(p,1.4,h*(1.-side)); n = bend(n,0.,h*(1.-side)); if(lie){ float e = uManC.x*g*(1.-.85*up); p = aside(p,vec2(.18*g,1.4),e); n = aside(n,vec2(0.),e); } }
    if(part==5){ float a = uManC.z-back; p = bend(p,1.5,a); n = bend(n,0.,a); vec2 e = vec2(sin(uManB.w),cos(uManB.w)); p.xz = vec2(e.y*p.x-e.x*p.z,e.x*p.x+e.y*p.z); n.xz = vec2(e.y*n.x-e.x*n.z,e.x*n.x+e.y*n.z); }
    if(part!=1&&part!=2&&part!=8&&part!=10){ p = bend(p,.91,back); n = bend(n,0.,back); }
    if(part!=8&&part!=10){ float s = sin(f); p.y -= .62*(1.-cos(A*s))+.42*(1.-cos(1.396*S)); p.x += .014*A*s; p.z -= .09*A*A*max(p.y-.4,0.); }
    if(lie){ if(part==8) p *= vec3(1.5,1.,2.6); else { p = vec3(p.x,.135-p.z,p.y-.9); n = vec3(n.x,-n.z,n.y); } }
    p.xy *= uManD.z; n.xy *= uManD.z; n = normalize(n); vec2 y = uManB.xy; vP = uManA.xyz+uManB.z*vec3(y.y*p.x-y.x*p.z,p.y,y.x*p.x+y.y*p.z); vN = vec3(y.y*n.x-y.x*n.z,n.y,y.x*n.x+y.y*n.z);
    vL.rgb = uManL.rgb*mix(.30,1.,smoothstep(-1.,1.,n.y*uManD.w))*(part==1||part==2?mix(.55,1.,smoothstep(.86,.5,p.y)):1.);
    if(uSun.w>0.){ /* there it comes from one side, and so the shadows are long */ vec3 e = uSun.xyz-vP; float l = length(e.xz), h = 1.72*uManB.z; if(part==8){ vec2 a = -e.xz/max(l,.1); if(lie) vP.xz += a*min(.02*l,.34); else { a = uManA.xz-uSun.xz; l = max(length(a),.1); a /= l; l = min(h*l/max(uSun.y-uManA.y-h,1.),8.); vP.xz = uManA.xz+a*mix(-.3,l,p.z>0.?1.:0.)+vec2(a.y,-a.x)*p.x*.9; } }
      e = normalize(e); vL.rgb = uManL.rgb*(.22+.13*vN.y+.86*max(dot(e,vN),0.)/max(e.y,.3)); }
  }
  if(aM.w>19.5&&aM.w<20.5){ /* a fan. The line it goes round is in the uv, in steps of 5 cm, and what is left of them is the uv */ vec2 g = floor(aUV/8.), d = aP.xz-g*.05; float a = uTime*(aM.y-128.)*.05, c = cos(a), s = sin(a); vP.xz += vec2(c*d.x-s*d.y,s*d.x+c*d.y)-d; vN.xz = vec2(c*vN.x-s*vN.z,s*vN.x+c*vN.z); vUV = aUV-g*8.-4.; vM.yw = vec2(0.); }
  if(aM.w>20.5&&aM.w<21.5){ /* something that floats. Which way it leans must not depend on which way the place has been turned */ vec2 g = floor(aUV/8.), d = aP.xz-g*.05; float b = floor(aM.y/32.), h = (aM.y-b*32.)*.61, a = (b<.5?1.:b<1.5?.7:.05)*(.30*sin(uTime*.16+h)+.10*sin(uTime*.41+h*2.3)), c = cos(a), s = sin(a);
    vec2 e = vec2(c*d.x-s*d.y,s*d.x+c*d.y), q = vec2(uFree.x*e.x-uFree.y*e.y,uFree.y*e.x+uFree.x*e.y), k = (b<.5?.010:b<1.5?.055:.016)*vec2(sin(uTime*(b<1.5?.93:.44)+h*1.7),sin(uTime*(b<1.5?1.11:.53)+h*2.9));
    vP.xz += e-d; vP.y += dot(q,k)+(b<.5?.0015:b<1.5?.005:.022)*sin(uTime*(b<1.5?1.3:.61)+h); vN.xz = vec2(c*vN.x-s*vN.z,s*vN.x+c*vN.z)-vec2(uFree.x*k.x+uFree.y*k.y,-uFree.y*k.x+uFree.x*k.y)*vN.y; vUV = aUV-g*8.-4.; vM.yw = vec2(0.); }
  if(aM.w>32.5){ /* it stays where it is, only its light goes by, see render/belt.ts */ } else if(aM.w>26.5){ /* it breathes, or it has a pulse (28). aM.y: how far it comes out, along its own normal, or to one of the four sides (29 and more) */ vec3 d = aM.w<28.5?aN.xyz:aM.w<29.5?vec3(0.,0.,-1.):aM.w<30.5?vec3(1.,0.,0.):aM.w<31.5?vec3(0.,0.,1.):vec3(-1.,0.,0.); float q = abs(aM.w-28.)<.5?uLung.y:uLung.x; vP += d*(aM.y*.0005*q); if((int(aM.z+.5)&64)!=0) vC.r = .5+(aC.r-.50196)*q; vM.yw = vec2(0.); }
  else if(aM.w>25.5){ /* a step of stairs that go by themselves. How far along the way it is and which way is up, how long that way is, and whether it goes up (0), down (1) or stands still (2) */ float k = floor(aUV.x/64.), s = aUV.x-k*64.-8., d = floor(aUV.y/64.), L = aUV.y-d*64., q = d<.5?uStep:d<1.5?fract(1.-uStep):0.;
    vec2 e = rideAt(s+q*${PITCH.toFixed(6)},L)-rideAt(s,L), u = k<.5?vec2(0.,1.):k<1.5?vec2(-1.,0.):k<2.5?vec2(0.,-1.):vec2(1.,0.); vP.xz += u*e.x; vP.y += e.y; vUV = vec2(dot(aP.xz,vec2(u.y,-u.x)),s); vM.w = 0.;
    if(q>0.){ /* and it comes into the light the next one stood in */ ivec2 b = ivec2(t)+ivec2(${CORNERS},0); if(b.x>=int(uLMSize.x+.5)) b += ivec2(-int(uLMSize.x+.5),1); float S = reach(vP.xz); vec3 n = lit(texelFetch(uLM,b,0),uLamp*S); if(uOldMix>0.){ vec4 o = texelFetch(uOld,b,0); if(o.r>=0.) n = mix(n,lit(o,uLampOld*(uIsle[0].w>.5?S:1.)),uOldMix); } vL.rgb = mix(vL.rgb,n,q); } }
  else if(aM.w>24.5){ /* snow with nothing under it. Pin: where somebody has touched it, and how high the floor is. The first angle: how long ago (s). Each piece has its middle in the uv and how far it has to fall in aM.y, and the nearest ones come down first */ vec2 g = floor(aUV/8.)*.05;
    if(uPin.w>.5){ float h = aM.y*.01, t = uSwing[0].x-.05-length(g-uPin.xz)*.30-.09*fract(g.x*7.31+g.y*3.77), T = sqrt(h/4.905); if(t>0.){ float q = smoothstep(T,T+.13,t); vP.y -= min(4.905*t*t,h); vP.y = uPin.y+(vP.y-uPin.y)*mix(1.,.55,q); vP.xz += (aP.xz-g)*.10*q; /* it falls to pieces */ vec3 w = sin(aP.yzx*vec3(83.,67.,71.)+aP.zxy*vec3(37.,49.,41.))*q; vP += vec3(w.x*.016,(w.y-q)*.012*step(uPin.y+.004,vP.y),w.z*.016); vN = normalize(vN+w*.5); } } vM.yw = vec2(0.); }
  else if(aM.w>22.5||abs(uPin.w-2.)<.5||uPin.w>3.5){ if(uPin.w>.5){ int i = abs(uPin.w-2.)<.5||uPin.w>3.5?0:int(aM.y+.5); float a = uSwing[i>>2][i&3], c = cos(a), s = sin(a); vec3 d = aP-uPin.xyz, k = uAxis; vP += (d*c+cross(k,d)*s+k*(dot(k,d)*(1.-c)))-d+(aM.w>23.5?uHop*vec3(1.,0.,1.):uHop); vN = vN*c+cross(k,vN)*s+k*(dot(k,vN)*(1.-c)); if(uPin.w>2.5&&aM.w<23.5) vL.rgb = mix(vL.rgb,uManL.rgb*(.47+.62*vN.y+.25*vN.y*vN.y),uManL.w); } if(aM.w>22.5) vM.yw = vec2(0.); }
  else if(aM.w>21.5&&dot(uTurn.zw,uTurn.zw)>.5){ vec2 d = aP.xz-uTurn.xy; vP.xz += vec2(uTurn.w*d.x-uTurn.z*d.y,uTurn.z*d.x+uTurn.w*d.y)-d; vN.xz = vec2(uTurn.w*vN.x-uTurn.z*vN.z,uTurn.z*vN.x+uTurn.w*vN.z); vM.w = 0.; }
#ifdef BELT
  if(aM.w>32.5){ vL.rgb = passed(vP,vN,aM.y); vM.yw = vec2(0.); } else if(uCab[0].w>.5&&(int(aM.z+.5)&1)!=0) vL.rgb = aboard(vP,vN);
#endif
  vClip = vec2(dot(vec4(vP,1.),uClip), max(max(aN.w,uManA.w-1.),0.)); /* y: what of it is below the surface is in the water, and not only below its level */
  gl_Position = uVP*vec4(vP,1.);
#ifdef TWIST
  vEye = uEye; vAt = vP.xz+vN.xz*step(abs(vN.y),.5)*.1; if((int(aM.z+.5)&128)!=0){ /* the upper half of a corridor that is the same upside down is the lower half, seen from where they would be if they were turned over */
    int i = aP.x>uTwist[2].x&&aP.z>uTwist[2].y&&aP.x<uTwist[2].z&&aP.z<uTwist[2].w?1:0; vec3 o = uTwist[i].xyz, g = vec3(uTwist[i].w,-1.,-uTwist[i].w); vP = o+g*vP; vN = g*vN; vEye = o+g*uEye; if((int(aM.z+.5)&4)!=0) vUV = vUV.yx; }
#endif
}`;
/** the same for places with cabins in them that never stop */
export const VS_BELT = '#define BELT\n' + VS_MAIN;
/** and for places with corridors in them that are the same upside down. This has to be in front of the other half as well */
export const TWIST = '#define TWIST\n';

/**
 * The film. q: x from 0 to 2.2, y from 0 at the bottom to 1. Every screen shows the same, and which part of it depends on nothing
 * but the time. How bright each part is on the whole has to be the same as in world/film.ts
 */
const CNT = uvOf('count'), CR = [0, 1].map((i) => uvOf('credits' + i)), v4 = (a: number[]): string => `vec4(${a.map((v) => v.toFixed(6)).join(',')})`;
export const GLSL_FILM = `
float cap2(vec2 p, vec2 a, vec2 b){ p -= a; b -= a; return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.)); }
vec3 film(vec2 q, float time){
  vec2 gx = dFdx(q), gy = dFdy(q); float px = max(length(gx),length(gy)), t = mod(time,108.), fr = floor(t*18.); int fi = int(fr);
  vec2 p = q-vec2(1.1,.5)+(vec2(hash(ivec2(fi,3)),hash(ivec2(fi,5)))-.5)*.005; vec3 c = vec3(.003);
  if(t<10.){ // it says how long it will be. It is not getting shorter
    float k = floor(t), r = length(p), a = fract(atan(p.x,p.y)/6.2831853), l = min(min(abs(p.x),abs(p.y)),min(abs(r-.35),abs(r-.41)));
    c = vec3(.50,.465,.395)*(a<fract(t)?.62:1.)*(1.-.75*(1.-smoothstep(.003,.004+px,l)));
    float n = k<.5?1.:k-1.; vec2 g = p/vec2(.31,.50)+.5; vec4 R = ${v4(CNT)}; vec2 m = vec2((R.z-R.x)/8.,R.w-R.y), s = m/vec2(.31,.50);
    if(k<8.5 && g.x>0. && g.x<1. && g.y>0. && g.y<1.) c *= 1.-.93*textureGrad(uAtlas,R.xy+m*vec2(n+g.x,g.y),gx*s,gy*s).a;
  } else if(t<32.){ // somebody goes along a corridor. There is somebody else in it
    t -= 10.; vec3 d = vec3(p.x+.012*sin(t*1.9),p.y+.05+.008*sin(t*3.8),.62); float wx = 1.25/max(abs(d.x),1e-3), wy = (d.y<0.?1.5:1.)/max(abs(d.y),1e-3), s = min(wx,wy), z = t*1.7+s*.62, y = d.y*s, x = d.x*s, w = px*s*1.7+.012;
    if(wx<wy){ float e = abs(fract(z/3.2)-.5)*3.2; c = vec3(.48,.38,.17)*(1.-.10*smoothstep(.3,.42,abs(fract(z*2.5)-.5))*(1.-smoothstep(.03,.12,w))); c = mix(c,vec3(.33,.25,.11),(1.-smoothstep(.53,.53+w,e))*(1.-smoothstep(.62,.62+w,y))); c = mix(c,vec3(.13,.075,.035),(1.-smoothstep(.45,.45+w,e))*(1.-smoothstep(.55,.55+w,y))); c *= mix(.5,1.,smoothstep(-1.38,-1.38+w,y)); }
    else if(d.y<0.) c = vec3(.21,.155,.065); else { c = vec3(.40,.345,.215); c = mix(c,vec3(1.9,1.75,1.3),(1.-smoothstep(.3,.3+w,abs(x)))*(1.-smoothstep(.58,.58+w,abs(fract(z/2.4)-.5)*2.4))); }
    c *= .72+.34*cos(z*2.618); c = mix(vec3(.36,.29,.15),c,exp(-s*.055));
    vec2 m = vec2(d.x,d.y)*34./.62; m.y += 1.5; m.x += .1; float b = min(cap2(m,vec2(0.,.15),vec2(0.,1.22))-.2,length(m-vec2(0.,1.58))-.13); c = mix(c,vec3(.03,.024,.014),(1.-smoothstep(0.,.06+px*50.,b))*smoothstep(11.,12.5,t));
  } else if(t<48.){ // the sea, as far as it goes. They were not sure which half of it is which
    t -= 32.; float y = p.y-.03; if(y>0.){ float z = .2/(y+.006), l = log2(max(px*z*z*7.,.02)*8.); vec2 w = vec2(p.x*z*1.3,z*2.2-t*.5); float n = textureLod(uNoise,vec3(w*.17,t*.045),l).r, m = textureLod(uNoise,vec3(w.yx*.43,.4+t*.08),l+1.3).g; n = n*.65+m*.35;
      c = mix(vec3(.055,.10,.125),vec3(.20,.27,.29),smoothstep(.38,.66,n)); c = mix(vec3(.46,.44,.36),c,1.-exp(-y*22.)); c += vec3(1.,.86,.6)*smoothstep(.56,.70,n)*exp(-p.x*p.x*(9.+60.*y))*1.1; }
    else { c = mix(vec3(.62,.56,.42),vec3(.30,.37,.43),smoothstep(0.,-.5,y)); c = mix(c,vec3(1.4,1.25,.9),1.-smoothstep(.055,.06+px,length(p-vec2(0.,-.12)))); c *= .94+.12*textureLod(uNoise,vec3(p*vec2(.5,1.6)+t*.006,.7),0.).b; }
  } else if(t<72.){ // people who are looking at this. There is one of them, and it has moved
    t -= 48.; float row = 5.-floor(t/4.), lit = .8+.3*sin(t*2.3)*sin(t*5.1+1.); c = vec3(.012,.011,.012);
    for(int i=6;i>=0;i--){ float f = float(i), D = (2.2+1.15*f)/.95, w = px*D+.006; vec2 a = vec2(p.x*D,p.y*D+1.36-.3*f); float sx = a.x/.6+(i==1||i==3||i==5?.5:0.), id = floor(sx), u = (fract(sx)-.5)*.6, l = lit*1.5/(1.+.30*f);
      vec2 e = vec2(max(abs(u)-.17,0.),max(a.y-.88,0.)); c = mix(c,vec3(.165,.030,.028)*l*(.62+.5*smoothstep(.27,.1,abs(u)))*(.45+.6*smoothstep(.3,.95,a.y)),1.-smoothstep(.09,.09+w,length(e))); // the back of a seat, seen from the front
      if(f==row && row>.5){ float h = u-(id-2.)*0.; if(id==(i==1||i==3||i==5?2.:1.)-(row>3.5?3.:0.)){ float b = min(cap2(vec2(h,a.y),vec2(-.13,.80),vec2(.13,.80))-.13,max(abs(h)-.24,a.y-.74)); c = mix(c,vec3(.050,.048,.054)*l,1.-smoothstep(0.,w,b)); vec2 o = vec2(h,a.y-1.14)/vec2(.092,.128); float r = length(o); c = mix(c,vec3(.36,.30,.25)*l*(1.-.45*r*r),1.-smoothstep(1.,1.+w*9.,r)); c = mix(c,vec3(.03,.024,.02)*l,(1.-smoothstep(1.06,1.06+w*9.,r))*smoothstep(.28,.5,o.y+.18*o.x)); } } }
  } else if(t<92.){ // who made it
    t -= 72.; float s = t*.176-(p.y+.5), k = floor(s/1.235), v = s/1.235-k; vec2 u = vec2(p.x/.95+.5,1.-v), d = vec2(1./.95,1./1.235); c = vec3(.004);
    if(k>-.5 && k<1.5 && u.x>0. && u.x<1.){ vec4 R = k<.5?${v4(CR[0])}:${v4(CR[1])}; vec2 m = R.zw-R.xy; c += vec3(.80,.78,.70)*textureGrad(uAtlas,R.xy+m*u,gx*d*m,gy*d*m).a; }
  } else if(t<104.){ // the end of it has gone through, and nobody has switched off the lamp
    t -= 92.; c = vec3(1.,.975,.88)*(1.-.10*dot(p,p)); float e = 9.; for(int i=0;i<3;i++){ float h = hash(ivec2(int(floor(t*1.3+float(i)*.37)),40+i)), g = hash(ivec2(int(floor(t*1.3+float(i)*.37)),50+i)); vec2 o = p-vec2(h*2.-1.,g*.8-.4); float a = h*20.; o = vec2(cos(a)*o.x+sin(a)*o.y,cos(a)*o.y-sin(a)*o.x); e = min(e,max(abs(o.y-.03*sin(o.x*30.+h*9.)),abs(o.x)-.09)); } c *= 1.-.8*(1.-smoothstep(.0012,.0025+px,e));
  }
  c *= .95+.1*hash(ivec2(fi,11)); float sc = hash(ivec2(int(floor(time*1.7)),17)); c = c*(1.-.35*(1.-smoothstep(.0008,.0018+px,abs(p.x-(fract(sc*7.)*2.-1.))))*step(.55,sc));
  float g = hash(ivec2(q*vec2(430.))+ivec2(fi*37,fi*91)); c *= 1.+(g-.5)*.34*(1.-smoothstep(.0022,.006,px)); vec2 sp = fract(q*vec2(9.,7.)+vec2(hash(ivec2(fi,61)),hash(ivec2(fi,67))))-.5; ivec2 si = ivec2(floor(q*vec2(9.,7.)+vec2(hash(ivec2(fi,61)),hash(ivec2(fi,67)))))+ivec2(fi*7,fi*13); c *= 1.-.55*step(.965,hash(si))*(1.-smoothstep(.02,.05,length(sp*vec2(.8,1.)+.2*(hash(si+3)-.5))));
  return c*(1.-.16*dot(p,p));
}
`;

/** what only a few things need: the film, what a picture is painted on, letters made of dots, a zebra */
const HELP = `${GLSL_FILM}
/* a picture that is right from one place (uArtC; w: how close they are to it, 1 is there, below 0 there is none). It is on everything that can be seen from there: how much of this spot it covers, and what it shows here */
float art(out vec3 pic){
  vec4 q = uArtM*vec4(vP,1.); vec2 t = q.xy/max(q.w,.001)*.5+.5, gx = dFdx(t), gy = dFdy(t); vec3 to = uArtC.xyz-vP, N = cross(dFdx(vP),dFdy(vP)); N = dot(N,N)>0.?normalize(N):normalize(to); N *= dot(N,uEye-vP)<0.?-1.:1.; /* as flat as it is: at the edge of something round the soft one already looks away */ float d = length(to), on = 0., e = .025+.012*d; pic = vec3(0.);
  if(uArtC.w<0.||q.w<.05||dot(N,to)<0.||min(min(t.x,t.y),min(1.-t.x,1.-t.y))<0.) return 0.; e += .0016*d/max(dot(N,to)/d,.02);
  ivec2 z = textureSize(uArt,0); vec2 g = t*vec2(z)-.5; ivec2 i = ivec2(floor(g)); vec2 f = g-vec2(i);
  for(int k=0;k<16;k++){ ivec2 o = ivec2(k&3,k>>2)-1; vec2 w = max(1.-abs(vec2(o)-f)*.5,0.); on += w.x*w.y*step(abs(texelFetch(uArt,clamp(i+o,ivec2(0),z-1),0).a-d),e); } // half a pixel further than it can be seen from there: at an edge the middle of the pixel lies outside
  pic = textureGrad(uArt,t,gx,gy).rgb; pic = pic/max(1.-max(pic.r,max(pic.g,pic.b)),.002); return max(clamp(on*3.,0.,1.),smoothstep(.96,1.,uArtC.w)); // whatever is seen from there is in the way
}
/* bubbles: how far one is from the middle of the nearest one, as a part of how large that is, and which one it is */
uniform vec4 uSuds; vec2 froth(vec2 p, float t){ ivec2 c = ivec2(floor(p)); vec2 f = fract(p), o = vec2(9.,0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 g = (c+ivec2(i,j))*3; float s = hash(g+1), l = length(vec2(float(i),float(j))+vec2(hash(g),hash(g+2))*.8+.1+.07*sin(t+s*20.)-f)/(.30+.42*s); if(l<o.x) o = vec2(l,s); } return o; }
void over(inout vec4 a, vec3 c, float k){ k = clamp(k,0.,1.); a = vec4(mix(a.rgb,c,k),k+a.a*(1.-k)); }
/* letters of 5 x 7 dots, for what cameras write on their pictures and for lamps that make up a number. In the order 0123456789:ACDEFGILMNOPRSTVWYU-, and two arrows, up and down */
const uvec2 F5[33] = uvec2[33](uvec2(476789u,26158u),uvec2(143492u,4238u),uvec2(476194u,4383u),uvec2(1017986u,1582u),uvec2(72018u,31810u),uvec2(1033153u,1582u),uvec2(205342u,17966u),uvec2(1016900u,8456u),uvec2(476718u,17966u),uvec2(476719u,1100u),uvec2(4224u,4224u),uvec2(476735u,17969u),uvec2(476688u,16942u),uvec2(1001009u,17982u),uvec2(1032734u,16927u),uvec2(1032734u,16912u),uvec2(476695u,17967u),uvec2(462980u,4238u),uvec2(541200u,16927u),uvec2(585397u,17969u),uvec2(583347u,17969u),uvec2(476721u,17966u),uvec2(1001022u,16912u),uvec2(1001022u,21073u),uvec2(508430u,1086u),uvec2(1020036u,4228u),uvec2(575025u,17732u),uvec2(575029u,22186u),uvec2(574788u,4228u),uvec2(575025u,17966u),uvec2(14u,0u),uvec2(146084u,4228u),uvec2(135300u,21956u));
const int SAYS[16] = int[16](18,17,26,14,22,18,11,28,23,14,27,-1,15,15,-1,-1), MOVED[6] = int[6](19,21,26,14,13,-1), NOTICED[8] = int[8](20,21,25,17,12,14,13,-1), NOPIC[9] = int[9](20,21,-1,24,17,16,20,11,18);
float dot5(int ch, ivec2 q){ if(ch<0||q.x<0||q.x>4||q.y<0||q.y>6) return 0.; uint r = q.y<4?F5[ch].x>>uint((3-q.y)*5):F5[ch].y>>uint((6-q.y)*5); return float((r>>uint(4-q.x))&1u); }
int hms(float t, int i){ int s = int(mod(t,86400.)), v = i<2?s/3600:i<5?(s/60)%60:s%60; return i<0||i>7?-1:i==2||i==5?10:i%3==0?v/10:v%10; }
int digit(int v, int n, int i){ for(int k=n-1;k>i;k--) v /= 10; return v%10; }
/* what is written on a picture: which camera, whether it is now, and what time it was. p: dots from the upper left corner, d: how many of them there are */
float osd(vec2 p, vec2 d, vec4 m){
  int mode = int(m.y+.5); ivec2 q = ivec2(floor(p-vec2(6.,6.))); if(q.y>=0&&q.y<7){ int i = q.x/6; if(q.x>=0&&i<7&&m.z>.5) return dot5(i<3?(i==0?12:i==1?11:19):i==3?-1:digit(int(m.z+.5),3,i-4),ivec2(q.x-i*6,q.y)); q.x = int(floor(p.x-(d.x-30.))); i = q.x/6; if(q.x>=0&&i<4&&mode<4) return dot5(SAYS[mode*4+i],ivec2(q.x-i*6,q.y)); }
  q = ivec2(floor(p-vec2(d.x-54.,d.y-14.))); if(q.y>=0&&q.y<7&&q.x>=0&&q.x<48&&mode<4) return dot5(hms(m.x,q.x/6),ivec2(q.x%6,q.y));
  q = ivec2(floor(p-vec2(d.x*.5-27.,d.y*.5-4.))); if(mode==4&&q.y>=0&&q.y<7&&q.x>=0&&q.x<54) return dot5(NOPIC[q.x/6],ivec2(q.x%6,q.y)); return 0.;
}
/* the lamps of the lift. 0..15: around the buttons, 16: where it is, 17 and 18: around the buttons outside, 19 and 20: what one sees between its doors, from inside and from outside */
const ivec3 FLOOR[16] = ivec3[16](ivec3(-1,1,2),ivec3(-1,1,1),ivec3(-1,1,0),ivec3(-1,-1,9),ivec3(-1,-1,8),ivec3(-1,-1,7),ivec3(-1,-1,6),ivec3(-1,-1,5),ivec3(-1,-1,3),ivec3(-1,-1,3),ivec3(-1,-1,2),ivec3(-1,-1,1),ivec3(-1,-1,0),ivec3(-1,-1,0),ivec3(-1,30,1),ivec3(28,21,29));
vec3 lift(vec2 uv, vec3 irr, float I){
  int i = int(floor(uv.x*.5)); vec2 q = vec2(uv.x-2.*float(i),uv.y);
  if(i==16){ vec2 d = vec2(25.,9.), p = vec2(q.x,1.-q.y)*d-1.; ivec2 c = ivec2(floor(p)); int k = c.x<0?-1:c.x/6, f = int(uLift[0].x+.5), ch = f<0||k<0||k>3?-1:k==0?(uLift[0].y>.5?31:uLift[0].y<-.5?32:-1):FLOOR[min(f,15)][k-1]; float on = dot5(ch,ivec2(c.x-k*6,c.y)), w = fwidth(p.x), r = length(fract(p)-.5), s = mix(smoothstep(.5,.3,r),.5,smoothstep(.3,.9,w)); return (vec3(1.,.3,.05)*on*1.6*s*uLift[1].w+vec3(.006,.0022,.001)*s)*I+irr*.006; }
  if(i>=19){ float y = fract((q.y*2.06+(i==19?uLift[1].y:0.))/3.4), b = i==19?smoothstep(.0,.03,y)*(1.-smoothstep(.6,.63,y))*uLift[1].x:(uLift[1].z>0.?smoothstep(uLift[1].z-1.,uLift[1].z-.98,q.y):1.-smoothstep(-uLift[1].z-.02,-uLift[1].z,q.y))*step(.01,abs(uLift[1].z)); return vec3(1.,.9,.72)*b*I+vec3(.002); }
  bool on = i<16?i==int(uLift[0].z+.5)&&uLift[0].z>-.5:uLift[0].w>.5&&(i==17)==(uLift[0].w<1.5); return on?vec3(1.,.56,.16)*I:irr*vec3(.10,.095,.085);
}
/* a wall of tubes. Each of them has its own piece of one large picture */
vec3 tube(vec2 uv, vec3 irr, float I){
  int i = int(floor(uv.x*.5)); vec2 q = vec2(uv.x-2.*float(i),uv.y); float fr = floor(uTime*25.);
  if(i>=16){ // lamps, seven rows of them
    vec2 d = vec2(i==18?76.:62.667,9.), p = vec2(q.x,1.-q.y)*d; int n = i==16?8:i==17?10:12, a = i==17?6:8; p -= vec2(floor((d.x-float(n*6-1))*.5),1.); ivec2 c = ivec2(floor(p)); int k = c.x/6, ch = c.x<0||k>=n?-1:i==16?hms(uLed.x,k):k<a?(i==17?MOVED[k]:NOTICED[k]):digit(int((i==17?uLed.y:uLed.z)+.5),4,k-a);
    float on = dot5(ch,ivec2(c.x-k*6,c.y)), w = fwidth(p.x), r = length(fract(p)-.5), s = mix(smoothstep(.5,.3,r),.5,smoothstep(.3,.9,w)); return (vec3(1.,.09,.025)*on*1.5*s+vec3(.006,.0016,.001)*s)*I+irr*.006; }
  vec4 m = uMon[min(i,15)]; int mode = i==14?4:i==15?5:int(m.y+.5); vec2 b = abs(q-.5)*2.; float vg = 1.-pow(max(b.x,b.y),7.)*.65, ln = q.y*(i<2?288.:180.), sc = 1.-.28*(.5+.5*cos(ln*6.28318))*(1.-smoothstep(.2,.6,fwidth(ln)));
  if(mode>=5) return vec3(.0012,.0014,.0013)+irr*.014;
  vec3 c; if(mode==4){ float n = hash(ivec2(q*vec2(300.,225.))+ivec2(int(fr)*37+i*131,int(fr)*91)), y = fract(q.y*.8+uTime*.21+float(i)*.37); c = vec3(.86,.94,1.)*(.05+.5*n)*(.72+.28*smoothstep(.0,.16,abs(y-.5))); }
  else { // tape is never quite still, and at the lower edge one sees where it begins
    float row = floor(q.y*240.), k = m.w, w = (hash(ivec2(int(row),int(fr)))-.5)*(mode==0?.0006:.0026)*(1.+k*4.), z = 0.; if(mode>0) w += (hash(ivec2(int(row),int(fr)+77))-.5)*.09*(1.-smoothstep(.0,.032,q.y));
    if(k>.02){ float y = fract(q.y*2.2-uTime*(mode==2?-1.7:1.7)), e = smoothstep(.12,.02,abs(y-.5))*k; w += e*(.05+.05*hash(ivec2(int(row)/2,int(fr)))); z = e*step(.62,hash(ivec2(int(q.x*150.)+int(fr)*53,int(row)))); }
    vec2 u = clamp(vec2(q.x+w,q.y),vec2(.004),vec2(.996)); vec4 r = i<2?vec4(float(i)*.5,0.,.5,.4):vec4(float((i-2)%4)*.25,.4+float((i-2)/4)*.2,.25,.2); vec3 s = texture(uScreen,r.xy+u*r.zw).rgb, s1 = texture(uScreen,r.xy+vec2(max(u.x-.012,.004),u.y)*r.zw).rgb;
    float l = dot(s,vec3(.3,.59,.11)), l1 = dot(s1,vec3(.3,.59,.11)); c = vec3(l)+(s1-l1)*.55; c = max(c+(l-l1)*.35,0.); c = pow(c,vec3(1.12))*1.5*vec3(.96,1.02,1.)+.006; c = mix(c,vec3(.8),z); c *= 1.+(hash(ivec2(q*vec2(320.,240.))+ivec2(int(fr)*37+i*17,int(fr)*91))-.5)*.2; }
  vec2 d = i<2?vec2(232.,174.):vec2(152.,114.), p = vec2(q.x,1.-q.y)*d; float f = 1.-smoothstep(.9,2.2,fwidth(p.x)), sh = osd(p-vec2(1.),d,m), t = i<14?osd(p,d,m):0.; if(i<14) c = mix(c,vec3(.01),sh*.8*f); c = mix(c,vec3(.95),t*f);
  return c*vg*sc*I+irr*.012;
}
/* a zebra from the side, going to the right. How far q is outside of it, and k: where in its stripes. Each part of it has stripes of its own, and they run into each other */
void limb(vec2 q, vec2 a, vec2 b, float r0, float r1, float k0, float k1, float c, inout float d, inout vec2 k){ vec2 l = b-a; float t = dot(q-a,l)/dot(l,l), u = clamp(t,0.,1.), e = length(q-a-l*u)-mix(r0,r1,u), w = exp(-c*e); d = min(d,e); k += vec2(mix(k0,k1,clamp(t,c>50.?-1.6:-.4,1.4)),1.)*w; }
void trunk(vec2 q, vec2 c, vec2 r, float n, inout float d, inout vec2 k){ float e = (length((q-c)/r)-1.)*min(r.x,r.y), w = exp(-34.*e); d = min(d,e); k += vec2(n,1.)*w; }
float line(float d, float r, float w){ return (1.-smoothstep(r-w,r+w,abs(d+r)))*(1.-smoothstep(-w,w,d)); }
float zebra(vec2 q, vec2 waver, float w){
  float d = 9., b = q.x*9.6+.42*sin((q.y-.70)*5.5); vec2 k = vec2(0.), no = k;
  trunk(q,vec2(0.,.735),vec2(.47,.205),b,d,k); trunk(q,vec2(.33,.755),vec2(.205,.23),b+.6*(.76-q.y),d,k); trunk(q,vec2(-.36,.775),vec2(.235,.222),b-5.*max(.86-q.y,0.),d,k);
  limb(q,vec2(.40,.88),vec2(.70,1.25),.165,.082,4.0,9.4,34.,d,k); limb(q,vec2(.275,1.025),vec2(.628,1.373),.046,.056,4.0,9.4,34.,d,k);
  limb(q,vec2(.36,.62),vec2(.392,.33),.092,.05,3.7,8.3,34.,d,k); limb(q,vec2(.392,.33),vec2(.36,.045),.047,.036,8.3,13.,34.,d,k); limb(q,vec2(.27,.60),vec2(.232,.33),.08,.046,2.9,7.2,34.,d,k); limb(q,vec2(.232,.33),vec2(.155,.06),.044,.034,7.2,12.,34.,d,k);
  limb(q,vec2(-.43,.68),vec2(-.488,.375),.14,.056,-5.2,-10.4,34.,d,k); limb(q,vec2(-.488,.375),vec2(-.455,.045),.05,.036,-10.4,-15.8,34.,d,k); limb(q,vec2(-.32,.62),vec2(-.312,.35),.11,.053,-4.4,-9.2,34.,d,k); limb(q,vec2(-.312,.35),vec2(-.222,.065),.048,.034,-9.2,-14.,34.,d,k);
  limb(q,vec2(-.575,.89),vec2(-.655,.56),.024,.017,-6.6,-13.,34.,d,k); limb(q,vec2(-.655,.55),vec2(-.668,.44),.026,.03,-13.,-13.3,34.,d,k);
  float s = k.x/k.y+waver.x, g = 6.2832*max(fwidth(s),.004), body = smoothstep(-g,g,sin(s*6.2831853)+.12)*(1.-smoothstep(-w,w,d))*smoothstep(.045,.052,q.y); // its hoofs are black
  /* its head is in front of its neck, with a little road around it, and its nose is black */
  vec2 c = q-vec2(.735,1.262); float h = 9., e0 = 9., e1 = 9., t = dot(c,vec2(.7184,-.6954)), n = dot(c,vec2(.6954,.7184)); k = vec2(0.); limb(q,vec2(.735,1.262),vec2(.80,1.20),.092,.086,9.6,11.2,60.,h,k); limb(q,vec2(.80,1.20),vec2(.985,1.02),.086,.047,11.2,15.9,60.,h,k); limb(q,vec2(.668,1.33),vec2(.617,1.468),.033,.011,0.,0.,1.,e0,no); limb(q,vec2(.735,1.345),vec2(.742,1.492),.032,.01,0.,0.,1.,e1,no);
  s = k.x/k.y+5.5*pow(abs(n)+1e-4,1.3)+waver.y; g = 6.2832*max(fwidth(s),.004); float face = smoothstep(-g,g,sin(s*6.2831853)+.05)*(1.-smoothstep(-w,w,h))*(1.-smoothstep(.268-w,.268+w,t));
  face = max(max(face,line(h,.0045,w)*smoothstep(.25,.26,t)),max(line(e0,.006,w),line(e1,.006,w))*step(0.,h))*smoothstep(.022-w,.022+w,length(vec2((t-.085)/1.25,n-.02)));
  return max(body*smoothstep(.010,.014,min(h,min(e0,e1))),face);
}
float thrown(vec2 q, float row, float r){
  if(r<=0.) return 0.; float s = 0., l = max(0.,log2(r*1408./2.6)), e = exp2(l)/1280.;
  for(int i=0;i<16;i++){ float a = float(i)*2.399963, d = sqrt((float(i)+.5)/16.)*r; vec2 o = q+vec2(cos(a),sin(a)*2.2)*d; s += textureLod(uArt,vec2(o.x,clamp((clamp(o.y,0.,1.)+row)*.5,row*.5+e,row*.5+.5-e)),l).a; }
  return s/16.;
}
/* it is paint, put on with a brush, and no brighter than paint can be. From the right place none of that can be seen */
vec3 brush(vec3 pic, vec3 irr, vec3 fp, float dist){
  float k = uArtC.w, near = smoothstep(4.5,1.1,dist)*(1.-k), a = texture(uNoise,fp*vec3(PER(.8),PER(5.5),PER(.8))).r, b = texture(uNoise,fp*vec3(PER(2.6),PER(21.),PER(2.6))+.4).g, c = texture(uNoise,fp*PER(.55)+.7).b;
  vec3 cap = irr*.86+1e-4, r = pic*(1.+((a-.5)*.34+(b-.5)*.30+(c-.5)*.22)*near)/cap; r = mix(r,.7+.3*(1.-exp((.7-r)/.3)),step(vec3(.7),r)); vec3 p = r*cap+irr*.012*near;
  float f = 1.-exp(-dist*uFog.a)*(1.-smoothstep(uFar.x,uFar.y,dist)); return mix(p,(pic-uFog.rgb*f)/max(1.-f,.1),k*k);
}
`;
/** surfaces that are rarely seen. In the shader for all the others they would only be in the way: the driver takes ten times as long for all of it together, see isRare() */
const RARE = `
    else if(id==205){ vec2 q = vUV; vec3 s = texture(uScreen,q).rgb; float ln = .75+.25*sin(q.y*240.*3.14159)*(1.-smoothstep(.25,.8,fwidth(q.y)*240.)); vec2 b = abs(q-.5)*2.; float vg = 1.-pow(max(b.x,b.y),6.)*.7; col = s*ln*vg*tint*I + irr*.02; }
    else if(id==209){ float t = floor(uTime*24.); float n = hash(ivec2(vUV*vec2(320.,240.))+ivec2(int(t)*37,int(t)*91)); float bar = smoothstep(.0,.2,abs(fract(vUV.y*.7+uTime*.13)-.5)); vec2 b = abs(vUV-.5)*2.; col = vec3(.75,.85,1.)*(.15+n*.85)*(.6+.4*bar)*(1.-.6*pow(max(b.x,b.y),5.))*tint*I; }
    else if(id==210){ // a floor that goes: ribs along it, and a joint every 40 cm. Too far away it is grey
      float y = fract(vUV.y/.4-fract(uTime*I/.4)), wy = fwidth(vUV.y/.4), wx = fwidth(vUV.x*42.), rib = mix(smoothstep(.22,.5,abs(fract(vUV.x*42.)-.5)),.45,smoothstep(.25,.8,wx)), jt = (1.-smoothstep(.02,.02+max(wy,.01),min(y,1.-y)))*(1.-smoothstep(.2,.7,wy)); col = irr*mix(vec3(.026,.027,.029),vec3(.082,.085,.089),rib)*(1.-.85*jt)*tint; }
    else if(id==211){ // the ground is 4.2 m further down and goes on until the haze has it. It lies in the same frame as every other pattern, so it stays where it is when they are moved
      vec3 d = -V, df = vec3(uFree.x*d.x-uFree.y*d.z,d.y,uFree.y*d.x+uFree.x*d.z); float night = step(tint.r,.4), t = (vUV.y+4.2)/max(-df.y,1e-4), far = min(t,4000.); vec2 g = fp.xz+df.xz*far, w = max(fwidth(g),vec2(.02)); vec3 hz = mix(vec3(.80,.86,.89),vec3(.0075,.0105,.017),night), sky = mix(hz,mix(vec3(.60,.72,.82),vec3(.0016,.0024,.0048),night),smoothstep(0.,.42,df.y));
      float cl = 1.-smoothstep(1.2,5.,max(w.x,w.y)), nz = .85+.3*texture(uNoise,vec3(g/48.,.3)).x; vec2 j = abs(fract(g/6.+.5)-.5)*6.; float slab = (1.-smoothstep(.03,.03+max(w.x,.02),j.x)+1.-smoothstep(.03,.03+max(w.y,.02),j.y))*cl; vec3 gr = mix(vec3(.30,.315,.32),vec3(.0022,.0026,.0034),night)*nz*(1.-.35*min(slab,1.));
      vec2 q = abs(fract(g/48.+.5)-.5)*48.; float ln = (1.-smoothstep(.1,.1+max(w.x,.02),q.x))*min(.2/max(w.x,.2),1.), wl = (1.-smoothstep(.08,.08+max(w.y,.02),abs(q.y-9.)))*step(.5,fract(g.x/6.))*min(.16/max(w.y,.16),1.); gr = mix(gr,mix(vec3(.62,.45,.09),vec3(.007,.005,.0014),night),ln*.8); gr = mix(gr,mix(vec3(.75),vec3(.009),night),wl*.7);
      if(night>.5){ vec2 c = vec2(12.,24.), e = (fract(g/c)-.5)*c, s = max(vec2(.22),w*.8); float k = .0484/(s.x*s.y), dd = dot(e/s,e/s); gr += vec3(.05,.16,1.)*(exp(-dd)*k*2.6+.011/(1.+dot(e,e)*.6)*cl); vec2 c2 = vec2(24.,96.), e2 = (fract(g/c2+vec2(.25,.5))-.5)*c2; gr += vec3(1.,.42,.1)*exp(-dot(e2/s,e2/s))*k*2.4; }
      col = mix(sky,mix(hz,gr,exp(-far*mix(.014,.0045,night))),step(df.y,-.0012))*I; }
    else if(id==212){ // a wall 90 cm behind the glass that goes past at 13 m/s. It is the same after 9.6 m, and every 47 s there is something else for a moment
      vec3 T = normalize(cross(N0,vec3(0.,1.,0.))); float k = .9/max(.1,dot(V,N0)); vec2 q = vUV-vec2(dot(V,T),V.y)*k; float s = mod((I<1.5?q.x:-q.x)+4.8+fract(uTime*13./614.4)*614.4,614.4), x = mod(s,9.6);
      float hop = .035*pow(abs(sin(x*.6545)),.7), gl = exp(-pow((x-4.8)/2.1,2.)), w = fwidth(q.y)+.004; col = vec3(.0105,.0098,.0088)*(.3+1.5*texture(uNoise,vec3(x/9.6,q.y*1.9,.3)).x)*(.3+4.6*gl*exp(-pow((q.y-1.62)/.8,2.)));
      for(int i=0;i<5;i++){ float y = 1.02+float(i)*.115+(i>2?.19:0.)-hop*(1.-float(i)*.12), r = .016+.007*float(i&1); col = mix(col,vec3(.017,.0155,.014)*(.22+5.*gl)*(1.+.9*clamp((q.y-y)/r,-1.,1.)),1.-smoothstep(r,r+w,abs(q.y-y))); } // cables, up and down between one hook and the next
      col += vec3(1.,.78,.46)*4.*exp(-pow((x-4.8)/.62,2.))*(1.-smoothstep(.03,.045+w,abs(q.y-1.64))); // a lamp, as far as one can see it
      float st = smoothstep(0.,.5,s)*(1.-smoothstep(64.,64.5,s)); if(st>0.){ // somewhere it could have stopped
        float b = q.y, n = floor((s+4.8)/9.6); vec3 c = b>1.24?vec3(.62,.62,.57):vec3(.06,.24,.15); c = mix(c,vec3(.03,.07,.2),smoothstep(0.,.25,1.3-abs(x-4.8))*(1.-smoothstep(.2,.22+w,abs(b-1.6)))); c = mix(c,.25+.2*cos(vec3(0.,2.1,4.2)+n*2.4),smoothstep(0.,.25,1.3-abs(mod(x+4.8,9.6)-4.8))*(1.-smoothstep(.62,.64+w,abs(b-1.35))));
        c *= .75+.25*cos(x*1.309); float me = abs(s-41.3), wd = b<1.5?mix(.21,.055,smoothstep(1.27,1.46,b)):.105*sqrt(max(0.,1.-pow((b-1.585)/.135,2.))); c = mix(c,vec3(.012,.011,.012),b>1.72?0.:(1.-smoothstep(max(wd-.07,0.),wd+.09,me))*(b>1.5?smoothstep(0.,.03,wd):1.)); /* somebody is waiting there. It is the same one every time */
        if(b<.02) c = vec3(.3,.29,.27)*(.4+.6*exp(b*1.5)); col = mix(col,c*.72,st); }
      col = col*.9+irr*.006+vec3(.03,.033,.036)*pow(1.-max(dot(N0,V),0.),4.); }
    else if(id==213){ float k = 1.; if(uBeamA.w>.5&&distance(vP.xz,uBeamA.xy)<uBeamA.z){ vec2 q = vec2(vUV.x/2.2,vUV.y); k = (1.-uBeamB.z*thrown(q,0.,uBeamB.x))*(1.-uBeamB.w*thrown(q,1.,uBeamB.y)); } col = film(vUV,uTime)*tint*I*k+irr*.012; }
    else if(id==215){ float fr = floor(uTime*18.); vec2 q = vUV+(vec2(hash(ivec2(int(fr),3)),hash(ivec2(int(fr),5)))-.5)*.004; vec3 s = texture(uScreen,q).rgb; s = s/max(1.-max(s.r,max(s.g,s.b)),.06); float w = max(fwidth(q.x),fwidth(q.y)), g = hash(ivec2(q*vec2(640.,300.))+ivec2(int(fr)*37,int(fr)*91)); vec2 b = q-.5; col = mix(s,vec3(dot(s,vec3(.3,.6,.1))),.45)*vec3(1.06,1.,.88)*(.94+.12*hash(ivec2(int(fr),11)))*(1.+(g-.5)*.4*(1.-smoothstep(.002,.006,w)))*(1.-.5*dot(b,b))*tint*I+irr*.012; }
    else if(id==214){ float k = fract(vUV.x-uTime*.8); col = tint*I*(.10+.90*smoothstep(0.,.07,k)*(1.-smoothstep(.55,.68,k))); }
    else if(id==218){ vec2 b = vUV*2.-1.; float t = texture(uText,vUV).r, ln = .8+.2*sin(vUV.y*200.*3.14159)*(1.-smoothstep(.25,.8,fwidth(vUV.y)*200.)); col = (vec3(.13,1.,.40)*t*1.25+vec3(.0006,.0036,.002))*ln*(1.-.25*dot(b,b)*.5)*tint*I+irr*.007; }
    else if(id==221||id==222){ // paper: its white is not whiter than paper, and its black is ink that somebody may have touched
      vec3 al; if(id==221){ vec2 q = vUV*4.; int r = int(q.x)+4*int(q.y); if(r<12) r = (r+int(uWall.x+.5))%12; else if(r>15) r = (int(uWall.y+.5)+40-r)%12; al = texture(uPhotos,(vec2(r%4,r/4)+fract(q))*.25).rgb; } else { al = texture(uScreen,vUV).rgb*vec3(3.9,3.65,3.35); al = 1.-exp(-al); al = mix(vec3(dot(al,vec3(.3,.59,.11))),al,.72); }
      col = (.022+.8*al)*tint*irr; }
    else if(id==220) col = vec3(texture(uText,vUV).r*.95+.0012)*tint*I+irr*.012;
    else if(id==223){ // an eye. In what little light there is it opens as far as it can
      vec3 n = normalize(vN), g = normalize(uEye-vP+n*vC.a*.1); float a = acos(clamp(dot(n,g),-1.,1.)), w = fwidth(a)*.8+.004, lm = dot(irr,vec3(.3,.6,.1)), P = mix(.31,.13,smoothstep(.02,.7,lm)); vec3 t = normalize(cross(g,vec3(.003,1.,.002))), b = cross(t,g); float f = atan(dot(n,b),dot(n,t));
      vec3 al = mix(vec3(.72,.68,.61),vec3(.50,.17,.12),clamp(smoothstep(.62,1.5,a)*(.30+.55*pow(abs(sin(f*4.+3.*sin(f*3.+a*5.))),14.)),0.,1.)); float s = .72+.28*sin(f*31.+3.*sin(f*7.+a*9.))*sin(f*13.+a*14.), k = smoothstep(P,.50,a);
      vec3 ir = tint*(.55+1.25*s*(.35+.65*sin(k*2.6)))*(1.-.72*smoothstep(.40,.49,a)); al = mix(ir,al,smoothstep(.49-w,.52+w,a)); al = mix(vec3(.006),al,smoothstep(P-w,P+w,a)); al *= mix(1.,.42,smoothstep(.25,.95,n.y)); vec3 h = normalize(V+vec3(0.,.75,0.)), m = normalize(mix(n,g,.35*(1.-smoothstep(.3,.6,a))));
      col = al*irr+irr*(4.*smoothstep(.9885,.9925,dot(m,h))+.05*pow(1.-max(dot(n,V),0.),3.)); }
    else if(id==224){ // a fire, as somebody would tell it: it goes up all the time, and it is never the same
      vec2 q = vUV; float t = uTime, x = (q.x-.62)/.62; float a = texture(uNoise,vec3(q.x*.62,q.y*.38-t*.33,t*.045)).x, c = texture(uNoise,vec3(q.x*1.5+.37,q.y*.8-t*.74,.5+t*.06)).x, d = texture(uNoise,vec3(q.x*3.3+a*.3,q.y*1.7-t*1.35,.2+t*.1)).x, n = a*.46+c*.33+d*.21;
      float v = 1.02-q.y*1.32-.42*x*x*x*x-.30*x*x*q.y+(n-.5)*(1.1+1.5*q.y), e = smoothstep(.0,.62,v);
      col = vec3(1.,.20,.018)*e*e*.55+vec3(1.,.50,.075)*smoothstep(.26,.80,v)*.8+vec3(1.,.86,.46)*smoothstep(.62,1.12,v)*1.05; col *= .84+.32*n; float em = smoothstep(.16,.02,q.y+.05*sin(q.x*23.)+.03*sin(q.x*57.))*(.35+.65*texture(uNoise,vec3(q.x*2.2,q.y*3.,t*.12)).x); col = mix(col,vec3(1.,.22,.03)*.75,em*.7); col = col*tint*I+irr*.012; }
    else if(id==216){ // it knows how late it is
      vec2 q = vUV*2.-1.; float w = length(vec2(fwidth(q.x),fwidth(q.y)))*.7, l = length(q), t = atan(q.x,q.y)/6.2831853; if(l>1.) discard;
      vec2 e = abs(fract(t*vec2(12.,60.)+.5)-.5)/vec2(12.,60.)*6.2831853*l; e = 1.-smoothstep(vec2(.034,.012)-w,vec2(.034,.012)+w,e); float k = 1.-smoothstep(.055-w,.055+w,l); vec3 c = mix(vec3(.80,.775,.69),vec3(.013),max(max(e.x*smoothstep(.68-w,.68+w,l),e.y*smoothstep(.84-w,.84+w,l))*(1.-smoothstep(.95-w,.95+w,l)),k));
      for(int i=0;i<3;i++){ float a = uClock[i]*6.2831853, r = i==0?.04:i==1?.027:.010; vec2 d = vec2(sin(a),cos(a)); float e = length(q-d*clamp(dot(q,d),-.17,i==0?.48:i==1?.77:.7))-r, m = 1.-smoothstep(-w,w,e); c = mix(c,i==2?vec3(.40,.018,.014):vec3(.013),m); }
      ink = 1.; col = c*irr; }
    else if(id==226){ // ground glass. uArtC: the middle of the one that can be seen through at the moment, and -2 less how well. Any other is as pale as the light that falls on it
      float k = uArtC.w<-1.5&&distance(vP,uArtC.xyz)<2.4?-uArtC.w-2.:0.; vec3 s = texture(uArt,vUV).rgb; s = s/max(1.-max(s.r,max(s.g,s.b)),.002); vec2 e = min(vUV,1.-vUV);
      col = (mix(irr*.40,s*.90,k)+irr*.055)*tint*(.965+.07*texture(uNoise,vec3(vUV*vec2(41.,47.),.4)).r)*mix(.80,1.,smoothstep(0.,.022,min(e.x,e.y))); }
    else if(id==228) col = tube(vUV,irr,I)*tint;
    else if(id==229) col = lift(vUV,irr,I)*tint;
    else if(id==230){ float r = length(vUV*2.-1.); col = vec3(1.,.8,.55)*I*(distance(vP,uPeep.xyz)<.08?uPeep.w:1.)*(smoothstep(.62,.08,r)+.1*smoothstep(1.,.6,r))+irr*.04; }
    else if(id==227){ // light from under a door. Where somebody stands behind it there is none, and what they keep away from the floor gets wider with every step. uFeet: where they stand, how far apart, how much of it is shadow
      float z = vUV.y*.6, d = length(vP.xz-uFeet.xy), q = abs(sqrt(max(d*d-z*z,0.))-uFeet.z), w = .046+.15*z, s = .012+.26*z, f = uFeet.w*(1.-smoothstep(w-s,w+s,q)); bool L = vC.a>.02;
      ink = L ? exp(-z/.012)*(1.-f)*smoothstep(0.,.2,I) : f*.80*exp(-z*2.6)*smoothstep(0.,.02,I)*smoothstep(0.,.012,z)*(1.-smoothstep(.36,.6,z)); if(ink<.004) discard; col = L?tint*I:vec3(0.); }
    else if(id==231){ vec2 q = vUV+vec2(.16,.74); vec4 n = texture(uNoise,vec3(q*.62,.37)), m = texture(uNoise,vec3(q*5.3,.71)); q += (m.ba-.5)*.005;
      ink = zebra(q,vec2((n.r-.5)*.9+(m.g-.5)*.1,(m.g-.5)*.1),max(.5*(fwidth(vUV.x)+fwidth(vUV.y)),.0005))*mix(.95,.42,smoothstep(.56,.80,m.r*.55+n.b*.45)); if(ink<.004) discard; col = tint*irr*(.93+.14*m.a); o1.a = step(.5,ink); }
    else if(id==233){ // the glass of a washing machine, and what stands or runs behind it. uSuds: how high the water is (-1 to 1), how far it leans, how thick the foam is on it, and how much of what was red has come out
      vec2 q = vUV; float big = step(15.8,I), r = length(q), L = I/15.6; vec4 S = mix(vec4(L*2.-1.,.09*sin(uTime*2.3+tint.b*37.),.22,0.),uSuds,big), z = vec4(0.); vec2 p = q*mix(.172,.41,big); float px = max(length(dFdx(p)),length(dFdy(p)));
      if(S.x>-.98){
        float h = q.y-S.x-S.y*q.x-.012*sin(q.x*11.+uTime*4.1)-.008*sin(q.x*23.-uTime*5.3), n = texture(uNoise,vec3(p*1.9+vec2(0.,uTime*.011),uTime*.017)).r, m = texture(uNoise,vec3(p*5.3+vec2(uTime*.013,uTime*.04),.3)).g; vec3 W = mix(vec3(.50,.58,.59),vec3(.74,.27,.33),S.w), F = mix(vec3(.90,.92,.91),vec3(.95,.66,.70),S.w);
        over(z,W*irr,(1.-smoothstep(-.02,.02,h))*(.30+.34*smoothstep(0.,-1.,h)+.2*(m-.5)));
        vec2 e = froth(p*62.+vec2(0.,uTime*.5),uTime*.9), g = froth(p*150.+vec2(3.,uTime*.8),uTime*1.3); float k = clamp(.0045/max(px,1e-5),0.,1.), up = S.z*(.25+1.5*smoothstep(.36,.66,n)); // it is thicker in some places than in others
        float b = mix(.62,smoothstep(.45,1.,e.x)*(1.-smoothstep(1.,1.25,e.x))*.6+smoothstep(.5,1.,g.x)*.35+.12,k), cov = smoothstep(up+.05,up-.10,h)*smoothstep(-.16,-.01,h); over(z,F*irr*(.62+.62*b),cov*(.52+.46*b)); // foam
        float left = smoothstep(.62,.72,n)*smoothstep(up-.05,up+.10,h)*smoothstep(.35,.9,r); over(z,F*irr*(.7+.5*b),left*(.12+.4*b*k)); // and what is left of it further up
        float run = smoothstep(.66,.70,texture(uNoise,vec3(p.x*9.,p.y*.8+uTime*.05,.77)).b)*step(0.,h); over(z,vec3(.75)*irr,run*.13);
      }
      vec2 b = mat2(.83,.56,-.56,.83)*q; float bar = (smoothstep(.10,.05,abs(b.x+.38))+.55*smoothstep(.05,.02,abs(b.x+.20)))*smoothstep(.80,.45,abs(b.y+.1)); over(z,irr*1.15,.10*bar+.035+.42*pow(1.-clamp(dot(V,N0),0.,1.),3.)); over(z,vec3(.015),.42*smoothstep(.80,1.,r)); // the room in front of it, and the shadow of the ring
      ink = z.a; if(ink<.004) discard; col = z.rgb/max(z.a,1e-3); }
    else if(id==234){ // the drum of a small one. What is in it is pressed against its side
      float big = step(3.5,vUV.y), y = vUV.y-4.*big, w = I/5., t = vUV.x+w*uTime*.62+tint.r*7., px = max(length(dFdx(vUV*vec2(1.6,.9))),length(dFdy(vUV*vec2(1.6,.9))))*(1.+big), k = 1.-smoothstep(.004,.016,px), a = t*6.2831853; vec2 g = vec2(t*mix(60.,126.,big),y*(y>1.?mix(10.,20.,big):mix(16.,36.,big))); g.x += .5*mod(floor(g.y),2.);
      float o = (1.-smoothstep(.17,.25,length(fract(g)-.5)))*k, d = fract(t*3.)-.5, rib = exp(-d*d*220.)*(1.-big); vec3 c = vec3(.60,.62,.63)*(1.-.78*o)*(1.+.9*rib*sign(d)*smoothstep(0.,.03,abs(d))); if(y>1.) c = vec3(.55,.57,.58)*(1.-.6*o);
      vec2 u = vec2(cos(a),sin(a)); float n = texture(uNoise,vec3(u*.31,y*.33+tint.g)).r, m = texture(uNoise,vec3(u*.9,y*1.3)).g, on = step(.02,w)*(y>1.?smoothstep(1.62,1.40,y+(n-.5)*.9):1.)*smoothstep(.30,.42,n); c = mix(c,mix(tint,tint.brg,step(.56,m))*(.45+1.1*m),on); col = c*irr; }
    else if(id==232){ if(I<1.5){ // what falls is as long as the eye takes to see it
        float X = vUV.x/.019, k = floor(X), a = hash(ivec2(int(k),7)), b = hash(ivec2(int(k),19)), per = .42+.62*b, len = .055+.06*a, w = fwidth(X), c = fract((vUV.y+uTime*(4.4+.9*a))/per+a*7.)*per; ink = (1.-smoothstep(.04,.05+w,abs(fract(X)-.5-(b-.5)*.6)))*smoothstep(0.,.012,c)*(1.-smoothstep(len*.45,len,c))*.52*min(1.,.16/(.05+w)); if(ink<.004) discard; col = irr*vec3(1.02,1.08,1.12)+.004; }
      else { vec2 g = floor(vUV/.115); float v = 0., w = fwidth(vUV.x)+fwidth(vUV.y); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o = g+vec2(i,j); ivec2 z = ivec2(o); float h = hash(z*3+5), t = uTime*1.9+h*9., f = fract(t); int n = int(floor(t))&1023; vec2 p = (o+.5+.42*(vec2(hash(z+ivec2(n,31)),hash(z+ivec2(77,n)))-.5)*2.)*.115; v += (1.-smoothstep(.0012,.0026+w,abs(length(vUV-p)-.004-f*.05)))*(1.-f)*(1.-f)*step(length(p),.5); }
        ink = min(v,1.)*.5; if(ink<.004) discard; col = irr*vec3(.95,1.,1.03); } }
    else if(id==238){ // the eyes of a cat: they shine when somebody comes, and now and then they are shut
      vec3 g = normalize(uEye-vP+normalize(vN)*vC.a*.1), n = normalize(vN), s = normalize(cross(vec3(0.,1.,0.),g)), t = cross(g,s); vec2 q = vec2(dot(n,s),dot(n,t)); float w = fwidth(q.x)+fwidth(q.y)+.012, ph = fract(dot(tint,vec3(57.3,91.7,131.1))), c = fract(uTime*(.09+.05*ph)+ph*7.), lm = dot(irr,vec3(.3,.6,.1));
      float open = 1.-smoothstep(0.,.010,c)*(1.-smoothstep(.018,.030,c)), lid = mix(.03,.80,open)*sqrt(max(0.,1.-pow(q.x/.97,2.))), in1 = step(0.,dot(n,g))*smoothstep(w,-w,abs(q.y)-lid), G = smoothstep(19.,3.5,dist), pw = mix(.42,.09,smoothstep(.01,.35,lm))*sqrt(max(0.,1.-pow(q.y/.86,2.))), pu = smoothstep(w,-w,abs(q.x)-pw), f = atan(q.y,q.x), st = .72+.28*sin(f*37.+3.*sin(f*9.));
      vec3 ir = tint*(irr*.9+(.10+1.15*G))*st*(.55+.75*smoothstep(.15,.75,length(q))); ir = mix(ir,mix(vec3(.004),tint*vec3(.35,1.,.8)*.9*G,smoothstep(.3,.02,lm)*.55),pu); ir += vec3(.8)*(irr*.8+.25*G)*smoothstep(.13,.07,length(q-vec2(-.2,.3))); col = mix(irr*vec3(.045,.038,.032),ir,in1); }
    else if(id==239){ // water that somebody has filled in. What is below it is drawn already
      float sp = I*.15, run = smoothstep(.02,.3,sp), a = 0., b0 = 0.; vec2 g = vec2(0.); for(int i=0;i<3;i++){ float f = 2.6*pow(2.05,float(i)); vec4 z = texture(uNoise,vec3((vUV-vec2(0.,sp*uTime*(1.-.13*float(i))))*vec2(1.,mix(1.,.55,run))*f*.23+vec2(.37,.11)*float(i),uTime*(.045+.03*float(i)+.05*run)+float(i)*.29)); g += (z.xy-.5)/pow(f,.42); a += z.z/3.; b0 += z.w/3.; }
      vec3 T = normalize(cross(N0,vec3(.013,.021,1.))), B = cross(N0,T), n = normalize(N0+(T*g.x+B*g.y)*mix(.55,1.5,run)), R = reflect(-V,n); float fr = .025+.975*pow(1.-clamp(dot(V,n),0.,1.),5.), up = smoothstep(.955,.998,R.y)*smoothstep(.02,.16,length(g)), web = pow(1.-min(1.,abs(a-.5)*13.),3.), foam = run*smoothstep(.56,.70,a+.35*(b0-.5));
      ink = clamp(.17+.8*fr+.13*web+.28*up+.6*foam,0.,.94); vec3 deep = irr*vec3(.10,.24,.235), sky = irr*mix(.42,1.5,up); col = mix(deep,sky,clamp(fr*1.1+up*.7,0.,1.)); col = mix(col,irr*vec3(.80,.90,.88),clamp(web*.55+foam*.85,0.,.9)); if(ink<.004) discard; }
    else if(id==240){ // a step that goes: ribs of metal or slats of wood, and what has got between them in all those years
      bool slat = vM.y>.5; float f = vUV.x*(slat?70.:110.), w = fwidth(f), g = abs(fract(f)-.5)*2., gr = mix(smoothstep(.56-w,.56+w,g),.44,smoothstep(.35,1.,w)), wear = texture(uNoise,vec3(vUV.x*.9,vUV.y*.41,.63)).r; vec3 al = tint*mix(1.,slat?.16:.13,gr)*(.84+.32*wear);
      vec3 h = normalize(V+vec3(0.,1.,0.)); col = irr*al*(.16+.84*vC.a)+irr*(slat?.02:.10)*(1.-gr)*pow(max(dot(N0,h),0.),24.)*vC.a; }
    else if(id==225){ vec3 pic; ink = art(pic); if(ink<.004) discard; col = brush(pic,irr,fp,dist); o1.a = step(.5,ink); }`;
const surfaces = (all: boolean, sea = false, wet = false, sun = false, snow = false, sense = false): string => `precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec2 vUV; centroid in vec2 vLM; centroid in vec2 vLO; in vec4 vC; in vec4 vL; in vec2 vClip; flat in vec4 vM;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler2D uLM, uOld, uMatTex, uAtlas, uScreen, uMirror, uRefl, uCells, uSeen, uText, uWords, uPhotos, uArt; uniform mat4 uArtM; uniform vec4 uBeamA, uBeamB; uniform vec3 uPane; /* the screen somebody stands in front of: its middle, half its width, and whether there is anybody. how soft their edges are, and how much of them there is */ uniform vec4 uArtC, uFeet, uPeep /* where the one eye in a door is that is not as bright as the others, and how bright */, uMon[16]; /* what is on each of the tubes: what time it says, how it runs, which camera, how much it is disturbed */ uniform vec3 uLed; uniform vec4 uLift[2]; /* the floor, which way it goes, which button is lit, who has called it. what goes past outside: how bright, how far, and how it looks from there, and how bright the numbers are */ uniform float uSeam, uSeenOn; uniform vec4 uWell; /* from where to where the opening into the next storey goes */ uniform vec2 uWall, uEnds; /* how far down and how far up this storey goes, if there is such an opening */ uniform sampler2DArray uAlb, uNrm; uniform sampler3D uNoise;
uniform vec4 uFree; uniform float uFreeY; uniform vec3 uEye;
#ifdef TWIST
flat in vec3 vEye; in vec2 vAt;
#define uEye vEye
#else
#define vAt (vP.xz+vN.xz*step(abs(vN.y),.5)*.1)
#endif
uniform vec2 uYaw; uniform vec3 uLamp, uLampOld; uniform float uOldMix, uFlick, uTime, uClipOn, uReflY, uReflOn, uReflK, uGain; uniform vec4 uFog; uniform vec2 uRes; uniform vec4 uWater, uSoak, uRing[12]; /* uWater: how high it is, how many rings there are on it, -, is there any */ uniform vec3 uMurk; uniform float uZoom, uVeil, uClear; uniform vec2 uFar; uniform vec3 uClock;
#ifdef DIP
${MURK}#define AIRY (uThick.w<.5)
#else
#define AIRY true
#endif
// Patterns travel with the player from place to place (uFree). Everything made from fp repeats after 192 m, so that the offset can
// start again there: a distance that keeps growing runs out of digits after a few hours, and the carpet begins to crumble
#define PER(s) (floor((s)*192.+.5)/192.)
vec3 lit(vec4 l, vec3 k){ return max(l.rgb,0.)+max(l.a,0.)*k; }
${sense ? SENSE_GLSL : ''}
float hash(ivec2 p){ uvec2 v = uvec2(p+ivec2(65536))*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; return float((v.x>>8u)&65535u)/65535.; }
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
vec3 s2l(vec3 c){ return c*(c*(c*.305306011+.682171111)+.012522878); }
/* which way a slanted surface pushes what it shows, seen on the screen. By the axes of the room it would change when somebody is put into another one with a turn */
/* rings on the water: which way the surface leans there, and how much light they gather on the floor under them */
vec3 rings(vec2 p){ vec3 o = vec3(0.); for(int i=0;i<12;i++){ if(float(i)>=uWater.y) break; vec4 k = uRing[i]; vec2 d = p-k.xy; float l = length(d)+1e-4, s = .07+.04*k.z, e = (l-.55*k.z)/s; if(abs(e)<3.) o += vec3(d/l*sin(e*4.6),cos(e*4.6))*exp(-e*e*.55)*k.w/sqrt(.35+l); } return o; }
vec2 bent(vec3 n){ return vec2(n.x*uYaw.x+n.z*uYaw.y, n.z*uYaw.x-n.x*uYaw.y); }
/* what a floor reflects. At the foot of a wall half of the picture is empty: there only the other half counts. Where nearly all of it is empty, there is nothing but haze, and one small lamp in it must not fill the whole spot */
vec3 mirrored(vec2 q, float lod){ vec4 r = textureLod(uRefl,q,lod); if(r.a<.5){ vec4 t = textureLod(uRefl,q-vec2(0.,.014),lod); r = mix(r,t,clamp((t.a-r.a)*4.,0.,1.)*(1.-smoothstep(.02,.5,r.a))); }
  vec3 c = mix(r.rgb+(1.-r.a)*enc(uFog.rgb),r.rgb/max(r.a,.001),smoothstep(.15,.5,r.a)); return c/max(1.-max(c.r,max(c.g,c.b)),.002); }
/* what is left of a colour, see washed() in world/mats.ts. uDye: which of the two everything has been in, and for how long */
uniform vec4 uShore; /* how the sea moves, see world/surf.ts */ ${wet ? 'uniform vec4 uDrip, uDry[3]; /* how the rain falls, see Rainfall in render/rain.ts */ ' : ''}${wet || snow ? '/* which cell this is a piece of the floor of. At its very edge a point can lie a hair outside, so the face knows whether that is an odd one */ vec2 corner(vec2 p){ int e = int(vUV.y+.5)>>4; vec2 c = floor(p/1.2), o = mod(c,2.); return c+vec2(notEqual(o,vec2(float(e&1),float((e>>1)&1))))*sign(fract(p/1.2)-.5); }\nfloat wetAt(int bits, ivec2 p){ bool x = p.x>=0&&p.x<4, y = p.y>=0&&p.y<4; int s = int(vUV.x+.5); return float((x&&y?bits>>(p.y*4+p.x):x?s>>(p.y<0?p.x:4+p.x):y?s>>(p.x<0?8+p.y:12+p.y):int(vUV.y+.5)>>((p.x<0?0:1)+(p.y<0?0:2)))&1); }' : ''}
${snow ? `/* how much snow there is on the floor there: g in places of 30 cm from the corner of the cell. Under something it does not get any */
float cover(int bits, vec2 g){ g = clamp(g,vec2(-1.),vec2(3.999)); vec2 f = fract(g); f = f*f*(3.-2.*f); ivec2 a = ivec2(floor(g)); return mix(mix(wetAt(bits,a),wetAt(bits,min(a+ivec2(1,0),4)),f.x),mix(wetAt(bits,min(a+ivec2(0,1),4)),wetAt(bits,min(a+1,4)),f.x),f.y); }
/* how high the wind has made it, somewhere on the floor */ float dune(vec2 q){ return texture(uNoise,vec3(q*PER(.055),.21)).r*.55+texture(uNoise,vec3(q*PER(.17),.47)).g*.30+texture(uNoise,vec3(q*PER(.53),.83)).b*.12; }
/* and against a wall (m) */ float bank(vec2 q){ return .012+.15*smoothstep(.36,.72,texture(uNoise,vec3(q*PER(.13),.33)).r)+.035*texture(uNoise,vec3(q*PER(.91),.71)).g; }
/* where the light comes from that falls on the floor there: how far it leans, and to which side (the tangent of the angle). It is dark where something stands in its way, and then it comes from everywhere. x, z, how high the lamp hangs, how strong it is */
${SLANT}
/* a grain that has turned one of its sides towards whoever looks at it. They are 4 mm large, further away larger, and there are 192 m of them */
float spark(vec2 q, vec3 v, float w){ float l = clamp(log2(w/.0036),0.,5.), o = 0.; for(int i=0;i<2;i++){ float n = floor(l)+float(i), s = exp2(n)*.00390625; vec2 p = q/s, f = fract(p)-.5; ivec2 c = ivec2(floor(p)), N = ivec2(192./s+.5); c = (c%N+N)%N; float h = hash(c+ivec2(int(n)*7,0)), k = fract(h*337.7+dot(v,vec3(fract(h*61.7)-.5,.7,fract(h*917.3)-.5))*9.); o += pow(1.-abs(k*2.-1.),80.)*smoothstep(.42,.06,length(f))*(i==0?1.-fract(l):fract(l)); } return o*smoothstep(.09,.03,w); }` : ''}
/* what somebody has painted on the walls around a beach: the rest of it, and all of the sea. u: along the wall, y: above the water, D: how far out. The horizon is as high as the eyes of whoever stands on the sand */
${sea ? `vec3 seaside(float u, float y, float D){ const float H = 1.68; vec4 a = texture(uNoise,vec3(u*PER(.045),y*.12,.13)), b = texture(uNoise,vec3(u*PER(.23),y*1.9,.57)), c = texture(uNoise,vec3(u*PER(.9),y*6.1,.31)); float w = .004+fwidth(y);
  float t = max(y-H,0.); vec3 sky = mix(vec3(.60,.70,.72),vec3(.20,.42,.62),clamp(t*.42+(b.r-.5)*.16,0.,1.)); float cl = smoothstep(.50,.62,a.r*.62+b.g*.25+c.r*.13)*smoothstep(.06,.5,t); sky = mix(sky,vec3(.78,.79,.77)*(.9+.2*c.g),cl*.82);
  t = clamp((H-y)/H,0.,1.); vec3 sea = mix(vec3(.075,.215,.31),vec3(.13,.40,.41),t*t+(a.g-.5)*.25)*(.80+.42*b.r); sea = mix(sea,vec3(.74,.79,.76),smoothstep(.62,.70,b.g*.6+c.b*.4+.05*t)*(.35+.5*t));
  float l = D+max(y,0.)*2.1+(a.b-.5)*.9+(b.b-.5)*.35; /* the edge of the water goes on from the real one */ vec3 land = vec3(.56,.45,.29)*(.84+.32*b.a)*(.92+.16*c.r); for(int i=0;i<3;i++){ /* grass, in tufts: the further back on the beach, the higher up on the wall and the smaller */ float f = float(i), W = 1.6-.4*f, n = floor(u/W), e = hash(ivec2(int(n),31+i)); if(e<.42) continue; float k = 1.-.27*f, r, z, j, t; vec2 d = vec2(u-(n+.5+(e-.7)*.5)*W,y-(.16+.52*f+.14*fract(e*37.))); r = length(d)/k; z = atan(d.x,d.y)/(1.+1.5*r); j = floor(z/.115); t = hash(ivec2(int(j),int(n)*3+i));
    float len = (.26+.42*t)*(.75+.5*fract(e*91.)), o = abs(fract(z/.115)-.5-(t-.5)*.5)*.115*(1.+1.5*r)*r*k, w0 = .013*k*(1.-r/len)+.002; land = mix(land,mix(vec3(.13,.17,.06),vec3(.45,.45,.22),fract(t*13.)),step(abs(z),1.05)*smoothstep(w0+fwidth(u)*.7,w0*.4,o)*step(r,len)*smoothstep(-1.8,-3.2,l)*.93); }
  vec3 k = mix(land,sea,smoothstep(-.03,.03,l)); k = mix(k,vec3(.80,.81,.78),exp(-l*l*90.)*.85+exp(-pow(l-.7+(c.r-.5)*.6,2.)*60.)*.5); return mix(k,sky,smoothstep(-w,w,y-H+(c.a-.5)*.012)); }` : ''}
uniform float uTide; uniform vec2 uDye; vec3 washed(vec3 a, bool red){ float l = dot(a,vec3(.25,.65,.1)); return red?min(mix(vec3(l),a,.6)*vec3(1.12,.56,.67),vec3(.92)):mix(vec3(l),a,.1)*.5+vec3(.4,.4,.395); }
/* whoever stands in the light of the projector, as it sees them (Renderer.cast). The lamp is not a point: close to it their edge is soft. r: how soft, as a part of how wide the picture is */
/* the light of the projectors in the air between the eye and what it sees. It gets less with the square of the distance from the lens, so all of it along a line is a difference of two angles. 0: where the lens is, how strong. 1: which way, how far. 2: how wide, how low and how high one metre away */
uniform vec4 uRay[24]; uniform vec3 uShine;
${sun ? GLOW : ''}void within(inout vec2 s, float a, float b){ if(b>1e-6) s.x = max(s.x,-a/b); else if(b<-1e-6) s.y = min(s.y,-a/b); else if(a<0.) s.y = -1.; }
vec3 shafts(){
  vec3 o = vec3(0.); for(int i=0;i<8;i++){
    vec4 a = uRay[i*3], b = uRay[i*3+1], k = uRay[i*3+2]; if(a.w<=0.) break; vec3 e = uEye-a.xyz, d = vP-uEye; float l = length(d); d /= l;
    e = vec3(b.y*e.x+b.x*e.z,e.y,b.x*e.x-b.y*e.z); d = vec3(b.y*d.x+b.x*d.z,d.y,b.x*d.x-b.y*d.z); vec2 s = vec2(0.,l); /* to the right, up, and towards the picture */
    within(s,e.z-.03,d.z); within(s,b.z-e.z,-d.z); within(s,k.x*e.z-e.x,k.x*d.z-d.x); within(s,k.x*e.z+e.x,k.x*d.z+d.x); within(s,k.z*e.z-e.y,k.z*d.z-d.y); within(s,e.y-k.y*e.z,d.y-k.y*d.z); if(s.y<=s.x) continue;
    float m = -dot(e,d), h = sqrt(max(dot(e,e)-m*m,.0016)), q = (atan((s.y-m)/h)-atan((s.x-m)/h))/h; vec3 c = e+d*mix(s.x,s.y,.5); vec2 w = c.xy/max(c.z,.05)/k.x;
    float f = -dot(normalize(c),d), n = textureLod(uNoise,vec3(w*vec2(.31,.23)+vec2(.02,.011)*uTime,uTime*.07),0.).r+.6*textureLod(uNoise,vec3(w*vec2(1.1,.8)-vec2(.03,.02)*uTime,uTime*.11+.4),0.).g; o += uShine*(a.w*q*(.25+.95*n)*(.18+f*(.16+.035*f))); /* dust passes on most of it, and sends little back: it is brightest for whoever looks into the lamp */
  } return o${sun ? '+glow(vP)' : ''};
}
${all ? HELP : ''}void main(){
  o1 = vec4(0.); if(uClipOn>.5 && vClip.x<0.) discard;
  if(vM.w>.5 && hash(ivec2(gl_FragCoord.xy))>=uVeil) discard; // people come and go like haze
  if(uSeenOn>.5){ if(texelFetch(uSeen,ivec2(floor(vAt/1.2)),0).r<.5) discard; if(uSeenOn>1.5 && vP.z<uPane.z && uEye.z>uPane.z && (vP.z<uPane.z-.25 || vP.x<uPane.x-.01 || vP.x>uPane.y+.01)){ float x = mix(uEye.x,vP.x,(uEye.z-uPane.z)/(uEye.z-vP.z)); if(x>uPane.x && x<uPane.y) discard; } } // rooms behind the wall must not shine through under it, nor those next door through an opening beyond which there is another place
  float ink = 1.; int id = int(vM.x+.5), fl = int(vM.z+.5); bool stat = (fl&4)!=0, tri = (fl&2)!=0, vlit = (fl&1)!=0;
  if(stat && uEnds.y>uEnds.x && (vP.y>uEnds.y||vP.y<uEnds.x)){ float t = ((vP.y>uEnds.y ? uEnds.y : uEnds.x)-uEye.y)/(vP.y-uEye.y); vec2 q = t>0. && t<1. ? mix(uEye.xz,vP.xz,t) : uEye.xz; if(q.x>uWell.x && q.y>uWell.y && q.x<uWell.z && q.y<uWell.w) discard; } // rooms next door may be higher, but whoever looks through the opening looks into another storey. So does whoever is in it and past the end already, a few steps before they are moved
  float dist = length(vP-uEye); vec3 V = (uEye-vP)/dist;
  vec3 tint = s2l(vC.rgb);
  vec3 col;
  vec3 irr;
  if(vlit) irr = vL.rgb; else { ${sense ? 'float S = reach(vP.xz);' : ''} irr = lit(texture(uLM,vLM),uLamp${sense ? '*S' : ''}); if(uOldMix>0.){ vec4 o = texture(uOld,vLO); if(o.r>=0.) irr = mix(irr,lit(o,uLampOld${sense ? '*(uIsle[0].w>.5?S:1.)' : ''}),uOldMix); } }
  vec3 N0 = normalize(vN);
  vec3 fp = vec3(uFree.x*vP.x-uFree.y*vP.z+uFree.z, vP.y+uFreeY, uFree.y*vP.x+uFree.x*vP.z+uFree.w);
  if(id>=200){
    float I = vC.a*16.; if(vM.y>.5) I *= uFlick;
    if(id==200) col = tint*I;
    else if(id==201){ // diffuser with two tubes glowing behind prismatic acrylic
      vec2 q = vUV; float v = q.y; float t = exp(-pow((v-.27)/.13,2.))+exp(-pow((v-.73)/.13,2.)); float e = smoothstep(0.,.05,min(min(q.x,1.-q.x)*1.6,min(q.y,1.-q.y)));
      float pr = .94+.06*sin(q.x*560.)*sin(q.y*280.); float fade = smoothstep(14.,3.,dist); pr = mix(1.,pr,fade); col = tint*I*(.62+.52*t)*mix(.55,1.,e)*pr;
    }
    else if(id==202||id==203){ vec4 a = texture(uAtlas,vUV); if(a.a<.004) discard; ink = min(a.a*1.01,1.); vec3 al = s2l(min(a.rgb/a.a,vec3(1.)))*tint; if((fl&48)==48){ if(vP.y<uTide) al = mix(al,vec3(dot(al,vec3(.3,.6,.1)))*vec3(1.06,.9,.66),.5); } else if((fl&48)!=0) al = washed(al,(fl&16)!=0); if(uDye.y>0.) al = mix(al,washed(al,uDye.x<1.5),uDye.y); col = al*(id==202?irr:vec3(I)); o1.a = step(.5,ink); } // blended with what is behind it, so that chalk is chalk and not a scatter of dots
    else if(id==206){ vec2 q = gl_FragCoord.xy/uRes; col = texture(uMirror,q).rgb; col = col/max(1.-max(col.r,max(col.g,col.b)),.002); col *= mix(vec3(.86,.90,.87),vec3(1.),uClear); }
    else if(id==208){ float g = vUV.y; col = mix(vec3(.75,.85,.92),vec3(.35,.55,.8),g)*I*tint; }
    else if(id==207) col = vec3(0.);
    else if(id==217){ ink = vC.a*(1.-smoothstep(.1,1.,length(vUV-.5)*2.)); if(ink<.004) discard; col = tint*irr; }
    else if(id==219){ float w = fwidth(vUV.x)*float(textureSize(uWords,0).x)+fwidth(vUV.y)*float(textureSize(uWords,0).y); ink = min(texture(uWords,vUV,-.4).r*(.92+.42*clamp(w*.5-1.,0.,2.4)),.94); if(ink<.004) discard; col = tint*irr; o1.a = step(.5,ink); }${all ? RARE : ''}
    else { // water
      vec2 w = fp.xz; float t = uTime*.55; vec2 g = vec2(0.);
      for(int i=0;i<4;i++){ float f = 2.1*pow(1.83,float(i)), a = float(i)*2.1+.7; vec2 d = vec2(cos(a),sin(a)); vec4 nz = texture(uNoise,vec3(w*PER(f*.045)+d*t*.06*sqrt(f),t*.035+float(i)*.37)); g += (nz.xy-.5)*(1./sqrt(f)); }
      vec2 ri = rings(vP.xz).xy*2.3; float foam = 0.;
${sea ? `      if(vC.a<.5){ /* the sea: waves come in, one after the other, get steeper and break */ float a = texture(uNoise,vec3(w*PER(.06),.41)).r-.5, b = texture(uNoise,vec3(w*PER(.31),.77)).g-.5, D = (vC.r*255.-128.)*.15+a*1.5+b*.22, q = fract(D/5.888+uShore.z);
        vec2 sea = vC.gb*2.-1.; float A = .085*smoothstep(-.4,1.2,D)*(1.-.5*smoothstep(3.,11.,D))*(.75+.8*(texture(uNoise,vec3(w*PER(.043),uTime*.01)).b-.2)), bk = exp(-q*5.888/.9), fr = exp((q-1.)*5.888/.27); ri -= sea*A*(fr/.27-bk/.9)*6.25;
        float n1 = texture(uNoise,vec3(w*PER(1.1),uTime*.05)).r, n2 = texture(uNoise,vec3(w*PER(3.7)+uTime*.02,.5)).g, lace = 1.-smoothstep(.02,.12,abs(n1*.6+n2*.4-.5)); foam = smoothstep(3.4,1.2,D+(n1-.5)*2.)*(smoothstep(.35,.9,fr)*(.35+.65*smoothstep(.40,.55,n2))+bk*bk*lace*.75)+lace*.35*smoothstep(1.8,.0,D); foam = clamp(foam,0.,.95); }` : ''}
      vec3 n = normalize(vec3(uFree.x*g.x+uFree.y*g.y+ri.x,1./.16,-uFree.y*g.x+uFree.x*g.y+ri.y)); vec2 q = gl_FragCoord.xy/uRes, nb = bent(n); float ed = 1./(1.+dist*.12);
      vec3 rf = vec3(0.); float sm = .0014+.0045*ed, lm = log2(max(sm*float(textureSize(uRefl,0).y)*1.25,1.)); for(int i=-3;i<=3;i++) rf += mirrored(q+nb*vec2(.10,.26)*ed+vec2(((i&1)==0?.0008:-.0008),float(i)*sm),lm)*(i==0?.22:(i*i==1?.19:(i*i==4?.13:.07)));
      vec4 u4 = texture(uScreen,q+nb*.22*ed); if(u4.a<.8) u4 = texture(uScreen,q); vec3 under = u4.rgb; under = // what stands out of the water is not seen through it
        under/max(1.-max(under.r,max(under.g,under.b)),.002);
      float fr = .025+.975*pow(1.-max(dot(V,n),0.),5.); col = mix(under*vec3(.93,.99,.99),rf,clamp(fr,0.,1.));
      if(uReflOn<.5) col = irr*vec3(.10,.26,.28); col = mix(col,irr*vec3(.80,.82,.80),foam);
${sea ? `      if(vC.a<.5){ vec3 c0 = texture(uScreen,q).rgb; c0 /= max(1.-max(c0.r,max(c0.g,c0.b)),.002); col = mix(c0,col,smoothstep(.02,.75,(vC.r*255.-128.)*.15)); } /* where the sand comes out of it nothing may show that they are two things */` : ''}
    }
#ifdef DIP
    if(!AIRY){ o0 = vec4(enc(sunk(col,uEye,-V,dist)*uGain),ink); return; } // there is water in between, and not air
#endif
    if(id!=206 && id!=204){ float f = 1.-exp(-dist*uFog.a*(id==201||id==200?.55:1.))*(1.-smoothstep(uFar.x,uFar.y,dist)); col = mix(col,uFog.rgb,f); }
    else if(id==204) col = mix(col,uFog.rgb,smoothstep(uFar.y-9.,uFar.y,dist)); // what it shows is hazy already, but nobody may see where it ends
    col += shafts(); o0 = vec4(enc(col*uGain),ink); return;
  }
  vec4 A = texelFetch(uMatTex,ivec2(id,0),0), B = texelFetch(uMatTex,ivec2(id,1),0), C = texelFetch(uMatTex,ivec2(id,2),0), D = texelFetch(uMatTex,ivec2(id,3),0);
  float layer = A.a, hc = 9., hf = 9.; if(stat){ hc = vUV.x; hf = vUV.y; }
  bool wall = abs(N0.y)<.5; bool skirt = stat && wall && C.a>0. && hf<C.a; if(D.z>2. && D.z<3.) D.z += .16*(texture(uNoise,fp*vec3(PER(1.7),PER(1.3),PER(1.7))).r-.5)+.05*(texture(uNoise,fp*vec3(PER(6.1),PER(5.),PER(6.1))).g-.5); /* a hedge is not cut as straight as that */ bool wain = stat && wall && D.z>0. && hf<D.z && !skirt;
  if(wain){ int iw = int(D.w+.5); vec4 A2 = texelFetch(uMatTex,ivec2(iw,0),0), B2 = texelFetch(uMatTex,ivec2(iw,1),0); A = A2; layer = A2.a; if(B2.z!=B.z) B = B2; }
  vec2 uv; vec3 T, Bt;
  if(stat||tri){
    vec3 nf = vec3(uFree.x*N0.x-uFree.y*N0.z, N0.y, uFree.y*N0.x+uFree.x*N0.z); vec3 Tf, Bf;
    vec3 an = abs(nf);
    if(an.y>max(an.x,an.z)){ uv = fp.xz; Tf = vec3(1.,0.,0.); Bf = vec3(0.,0.,1.); }
    else { vec3 q = an.x>an.z?vec3(sign(nf.x),0.,0.):vec3(0.,0.,sign(nf.z)); Tf = vec3(q.z,0.,-q.x); uv = vec2(dot(fp,Tf),fp.y); Bf = vec3(0.,1.,0.); }
    T = vec3(uFree.x*Tf.x+uFree.y*Tf.z,Tf.y,-uFree.y*Tf.x+uFree.x*Tf.z); Bt = vec3(uFree.x*Bf.x+uFree.y*Bf.z,Bf.y,-uFree.y*Bf.x+uFree.x*Bf.z);
  } else {
    uv = vUV; vec3 p1 = dFdx(vP), p2 = dFdy(vP); vec2 t1 = dFdx(uv), t2 = dFdy(uv); float dt = t1.x*t2.y-t1.y*t2.x;
    T = (p1*t2.y-p2*t1.y); Bt = (p2*t1.x-p1*t2.x); float s = dt<0.?-1.:1.; float l1 = length(T), l2 = length(Bt); T = l1>0.?T*s/l1:vec3(1.,0.,0.); Bt = l2>0.?Bt*s/l2:vec3(0.,1.,0.);
  }
  uv *= B.z/1.2;
  vec4 al = texture(uAlb,vec3(uv,layer)), nm = texture(uNrm,vec3(uv,layer));
  vec4 nz = texture(uNoise,fp*vec3(PER(.041),PER(.052),PER(.041))), nz2 = texture(uNoise,fp*vec3(PER(.17),PER(.13),PER(.17))+.31);
  if(B.w>.5){ vec2 u2 = mat2(.8,.6,-.6,.8)*uv*.875+vec2(.37,.11); float k = smoothstep(.42,.58,nz2.a); al = mix(al,texture(uAlb,vec3(u2,layer)),k); nm = mix(nm,texture(uNrm,vec3(u2,layer)),k); }
  vec3 alb = al.rgb*A.rgb*2.; float cav = al.a, rough = nm.b*B.x/.85; vec2 nxy = (nm.xy*2.-1.)*B.y;
  float st = D.x; ${sea ? `if(id==${M.seaWall} && stat && wall) alb = seaside(uv.x*1.2/B.z,vP.y+.06,vC.a<.5?(vC.r*255.-128.)*.15:-9.);` : ''}
  if((fl&64)!=0) irr *= 2.*vC.r; /* a wall that has come closer to the lamp on one side */
  if(stat){
    if(wall){
      if(skirt){
        alb = C.rgb*(.96+.08*nz2.g); float h = hf/C.a; nxy = vec2(0.); cav = 1.; rough = .45;
        alb *= mix(1.,.45,smoothstep(.10,.0,h)*step(0.,h)); /* beside steps it goes down to them */ alb *= 1.+.22*smoothstep(.90,.97,h); alb *= mix(1.,.7,smoothstep(.80,.84,h)*(1.-smoothstep(.86,.90,h)));
        alb *= 1.-.22*st*smoothstep(.45,.75,nz2.r)*(1.-max(h,0.));
      } else {
        if(C.a>0.) cav *= mix(.72,1.,smoothstep(0.,.018,hf-C.a));
        if(D.z>0.){ float l = abs(hf-D.z); alb = mix(D.z>1.9?alb*.8:D.z>1.5?vec3(.74):vec3(.03),alb,smoothstep(.018,.022,l)); } // a rail along the top of a fence
        float damp = smoothstep(.54,.74,nz.r)*.5+smoothstep(.5,.8,nz2.g)*.18;
        float drip = smoothstep(.45,.75,texture(uNoise,vec3(fp.x*PER(.9),fp.y*PER(.03),fp.z*PER(.9))).b)*exp(-hc*1.5)*smoothstep(.45,.62,nz.g);
        float gr = exp(-max(hf-C.a,0.)*7.)*.30*nz2.b+exp(-max(hf,0.)*1.8)*.16*smoothstep(.4,.7,nz.b);
        float s = clamp((damp*.42+drip*.85+gr)*st,0.,.9); alb *= mix(vec3(1.),vec3(.70,.61,.45),s);
      }
    } else if(N0.y>0.){
      float w = .84+.32*nz.r+.12*(nz2.g-.5); alb *= mix(1.,w,clamp(st,0.,1.2)); alb *= 1.-.30*st*smoothstep(.60,.72,nz.b)*smoothstep(.3,.6,nz2.r);
      rough = mix(rough,rough*.45,smoothstep(.62,.72,nz.b)*step(B.x,.7)*clamp(st-.8,0.,1.));
    } else {
      ivec2 ti = ivec2(mod(floor(fp.xz/.6),320.)); float hr = hash(ti); alb *= .965+.07*hr;
      float s = texture(uNoise,vec3(fp.x*PER(.055),.5,fp.z*PER(.055))).r+.10*(nz2.r-.5); float in1 = smoothstep(.655,.675,s), rim = in1*(1.-smoothstep(.675,.72,s)); alb *= mix(vec3(1.),vec3(.80,.66,.46),clamp((in1*.35+rim*.45)*st,0.,1.));
    }
  } else { alb *= tint; cav *= vC.a; alb *= 1.-.25*st*smoothstep(.5,.8,nz2.r); }
  if((fl&48)==48){ /* the water has stood up to here, and this is what was in it */ float d = uTide-vP.y+(nz2.g-.5)*.014+(nz.b-.5)*.022, w = fwidth(vP.y)+.0012, u = smoothstep(-w,w,d), l = dot(alb,vec3(.3,.6,.1));
    if(abs(N0.y)<.7){ vec4 o = (d-vec4(.003,.052,.15,.36))/vec4(.0065,.004,.0055,.005); o = exp(-o*o); alb = mix(alb,(l*.6+.035)*vec3(1.14,.92,.60),u*clamp(.34+.34*(nz.r-.4)+.34*exp(-d*6.)*nz2.r+.10*nz2.b,0.,.85)); alb *= 1.-min(.72,dot(o,vec4(.62,.26,.30,.16))*(.55+.8*nz2.b)); }
    else if(N0.y>0.){ float m = smoothstep(.40,.60,nz.r*.6+nz2.r*.4); alb = mix(alb,vec3(.185,.150,.098)*(.75+.5*nz2.g),u*(.20+.45*m)); rough = mix(rough,.95,u*m); } }
  else if((fl&48)!=0) alb = washed(alb,(fl&16)!=0); if(uDye.y>0.) alb = mix(alb,washed(alb,uDye.x<1.5),uDye.y);
  // distant surfaces lose their relief gracefully
  float nf = 1./(1.+dist*dist*.02);
${sea ? `  if(id==${M.sand} && stat && N0.y>.5){ /* people have walked on it, and it slides back into every hole they have made */ vec2 q = fp.xz, rp = vec2(0.); float wet = 0., film = 0., foam = 0., weed = 0., near = 1./(1.+dist*dist*.004);
    /* hollows, one next to the other, with an edge where two of them meet: 564 of them in 192 m */ vec4 nq = texture(uNoise,vec3(q*PER(.83),.63)), n5 = texture(uNoise,vec3(q*PER(3.1),.37)); vec2 p = q*2.9375+(texture(uNoise,vec3(q*PER(.27),.21)).rg-.5)*1.6+(nq.xy-.5)*.7, f = fract(p), sg = vec2(0.); ivec2 c0 = ivec2(floor(p)); float sw = 0., bit = 0.; vec3 bitc = vec3(0.);
    for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ ivec2 k = c0+ivec2(i,j); k = (k%564+564)%564; float h1 = hash(k), h2 = fract(h1*61.7), h3 = fract(h1*917.3); vec2 r = vec2(i,j)+.5+(vec2(h1,h2)-.5)*.8-f; float s = 1.+1.3*h3, w = exp(-11.*s*dot(r,r)); sw += w; sg -= 2.*s*r*w;
      if(h3>.80){ vec2 o = r+(vec2(h2,fract(h1*233.))-.5)*.7; float l = length(o*vec2(1.,1.+h2)), z = .028+.055*fract(h1*77.); bit = max(bit,smoothstep(z,z*.7,l)); if(l<z) bitc = h3>.93?vec3(.62,.59,.54):h3>.86?vec3(.30,.27,.24):vec3(.52,.38,.27); } }
    sg /= max(sw,1e-5); float h = min(-log(max(sw,1e-6))/11.,.5);
    if(vC.a<.5){ float a = texture(uNoise,vec3(q*PER(.06),.41)).r-.5, b = texture(uNoise,vec3(q*PER(.31),.77)).g-.5, D = (vC.r*255.-128.)*.15+a*1.5+b*.22, d = uShore.x+D, n1 = texture(uNoise,vec3(q*PER(1.1),uTime*.05)).r, n2 = texture(uNoise,vec3(q*PER(3.7)+uTime*.02,.5)).g, lace = 1.-smoothstep(.02,.12,abs(n1*.6+n2*.4-.5));
      wet = smoothstep(-.14,.10,uShore.y+D+(nz2.g-.5)*.3); film = smoothstep(-.012,.03,d+(n2-.5)*.05); foam = film*clamp(exp(-d*d*220.)*1.1+exp(-abs(d-.10)*9.)*smoothstep(.42,.6,n2)*.7+lace*exp(-d*1.1)*.75,0.,1.)*(1.-smoothstep(.02,.75,(vC.r*255.-128.)*.15)); rp = vec2(n1-.5,n2-.5)*.10;
      /* what the highest ones have left lying */ d = D+1.95+(nq.b-.5)*.9; vec2 sd = vC.gb*2.-1.; sd = vec2(uFree.x*sd.x-uFree.y*sd.y,uFree.y*sd.x+uFree.x*sd.y); vec2 al = vec2(dot(q,vec2(-sd.y,sd.x)),dot(q,sd)); vec4 s1 = texture(uNoise,vec3(al.x*PER(.7),al.y*PER(3.4),.55)), s2 = texture(uNoise,vec3(al.x*PER(1.9)+.3,al.y*PER(6.1),.83)); weed = exp(-d*d*20.)*smoothstep(.44,.58,nq.a+.06)*max(max(1.-smoothstep(.010,.030,abs(s1.g-.5)),(1.-smoothstep(.012,.036,abs(s2.r-.5)))*.8),smoothstep(.62,.70,s2.b*.55+n5.a*.45)); }
    float dry = 1.-wet*.93; nxy = mix(nxy-(sg*.30+(n5.xy-.5)*.55)*dry*near,rp,film); cav *= clamp(1.+((h-.17)*1.15+dot(sg,vec2(.55,.35))*.24*near+(n5.r-.5)*.42*near+(nq.g-.5)*.35)*dry,.45,1.35); alb = mix(alb,bitc,bit*near*(1.-film*.5)*.85); alb = mix(alb,vec3(.105,.085,.045),weed*.9); alb *= mix(vec3(1.),vec3(.52,.47,.42),wet); rough = mix(mix(rough,.40,wet),.05,film); alb = mix(alb,vec3(.80,.81,.79),foam*.92); rough = mix(rough,.9,foam); cav = mix(cav,1.,foam); }` : ''}
${wet ? `  float film = 0.; if(id==${M.rainFloor} && stat && N0.y>.5 && vC.a<.5){ /* it rains on this floor: which of the sixteen holes over this cell reach it, and how far the drops fall, see build/drops.ts */
    int bits = int(vC.r*255.+.5)|(int(vC.g*255.+.5)<<8); vec4 n5 = texture(uNoise,vec3(fp.xz*PER(1.3),.37)), n6 = texture(uNoise,vec3(fp.xz*PER(.33),.61)), n7 = texture(uNoise,vec3(fp.xz*PER(4.7),.19)); vec2 g = clamp(vP.xz/1.2-corner(vP.xz),0.,.9999)*4.-.5, f = fract(g); f = f*f*(3.-2.*f); ivec2 a = ivec2(floor(g)); vec4 k4 = vec4(wetAt(bits,a),wetAt(bits,a+ivec2(1,0)),wetAt(bits,a+ivec2(0,1)),wetAt(bits,a+1));
    float w = smoothstep(.12,.82,mix(mix(k4.x,k4.y,f.x),mix(k4.z,k4.w,f.x),f.y)+((n6.r-.5)*.55+(n5.r-.5)*.75+(n7.r-.5)*.5)*.8), pool = smoothstep(.42,.60,nz.b*.45+n6.g*.55); vec2 q = floor(vP.xz/.3), at = (q+.5)*.3, o = vP.xz-at, lean = vec2(0.); float l = length(o)+1e-4, shine = 0.;
    /* the last two drops that have come down here, and what the water does then */
    if((bits>>((int(q.y)&3)*4+(int(q.x)&3))&1)==1){ float dry = 1.; for(int i=0;i<3;i++){ vec4 d = uDry[i]; float e = length(at-d.xy); if(d.z>0.) dry *= d.w>0.?smoothstep(d.z,d.z+d.w,e):step(d.z,e); } ivec2 h = ivec2(floor(vec2(uFree.x*at.x-uFree.y*at.y+uFree.z,uFree.y*at.x+uFree.x*at.y+uFree.w)/.3)); h = (h%640+640)%640; float X = uDrip.x+uDrip.y-sqrt(vC.b*255.*.04/4.905)/uDrip.z, wd = smoothstep(.150,.085,l)*sqrt(dry);
      for(int m=0;m<3;m++){ float n = floor(X)-float(m), s = (X-n-hash(ivec2(h.x+(int(floor(n+.5))&63)*641,h.y))*uDrip.w)*uDrip.z; if(s<=0.||s>.62) continue; float e = (l-.012-.235*s)/(.0085+.011*s), A = exp(-s*4.6)*wd/(1.+l*9.); lean += o/l*sin(e*2.6)*exp(-e*e*.42)*A; shine += cos(e*2.6)*exp(-e*e*.42)*A; } }
    lean += rings(vP.xz).xy*.9; lean += (n5.xy-.5)*.05; lean *= w; vec2 deep = vec2(dot(T.xz,lean),dot(Bt.xz,lean)); nxy = mix(nxy*.8,nxy*.10,w)+deep*4.6; cav = mix(cav,1.,w*.6)*(1.+.85*shine*w); film = w; alb *= mix(1.02,mix(.68,.56,pool),w); rough = mix(.80,mix(.30,.10,pool)+.22*(1.-nf),w); }` : ''}
${snow ? `  float glint = 0.; if(stat && wall && vC.a<.5){ /* what has been blown against the wall, and what has stayed on it */ float h = bank(fp.xz), n = texture(uNoise,vec3(fp.x*PER(.7)+fp.z*PER(.7),fp.y*PER(1.1),.5)).r, f = smoothstep(.004,-.004,hf-h-(n-.5)*.03), m = texture(uNoise,vec3(fp.x*PER(2.3)+fp.z*PER(2.3),fp.y*PER(2.9),.9)).g, p = smoothstep(.30,1.,exp(-max(hf-h,0.)*mix(30.,11.,smoothstep(.30,.75,n)))*(1.15+(m-.5)*.7))*.85; f = max(f,p); alb = mix(alb,vec3(.86,.89,.94),clamp(f,0.,1.)); rough = mix(rough,.95,f); nxy *= 1.-f; cav = mix(cav,.86+.14*smoothstep(0.,.10,hf),f); if(f>.5) wall = false; }
  if(id==${M.snow}){ vec2 q = stat?fp.xz:fp.xz+fp.y*vec2(.37,.61); float near = 1./(1.+dist*dist*.02), w = max(length(dFdx(q)),length(dFdy(q))); vec3 vf = vec3(uFree.x*V.x-uFree.y*V.z,V.y,uFree.y*V.x+uFree.x*V.z); /* the third number keeps one patch of it from looking like the next */ vec4 n6 = texture(uNoise,vec3(q*PER(1.37),.61+nz2.r*1.2)), n5 = texture(uNoise,vec3(q*PER(4.3),.37+n6.r*.35+nz2.g*.9)); vec2 sg = vec2(0.); float gr = 0., s = 0.; nxy *= .6;
    if(stat && N0.y>.5){ const vec2 E = vec2(.17,0.); float h = dune(q); sg = vec2(dune(q+E.xy)-h,dune(q+E.yx)-h)/E.x*.95;
      if(vC.a<.5){ ivec4 k = ivec4(vC*255.+.5); int bits = k.r|(k.g<<8); vec2 cu = clamp(vP.xz/1.2-corner(vP.xz),0.,.9999), u = cu*1.2, a = u-.08, b = 1.12-u; vec4 d = vec4(a.y,b.x,b.y,a.x), z = vec4(length(a),length(vec2(b.x,a.y)),length(b),length(vec2(a.x,b.y))); vec2 out2 = vec2(0.); float m = 9.;
        for(int i=0;i<4;i++){ if(((k.b>>i)&1)==1 && d[i]<m){ m = d[i]; out2 = i==0?vec2(0.,1.):i==1?vec2(-1.,0.):i==2?vec2(0.,-1.):vec2(1.,0.); } if(((k.b>>(4+i))&1)==1 && z[i]<m){ m = z[i]; out2 = (i==0?a:i==1?vec2(-b.x,a.y):i==2?-b:vec2(a.x,-b.y))/max(z[i],.01); } }
        float B = bank(q), l = .05+B*1.5, y = B*exp(-max(m,0.)/l); vec2 o = -out2*y/l; sg += vec2(uFree.x*o.x-uFree.y*o.y,uFree.y*o.x+uFree.x*o.y)*.8;
        /* where something is in the way of it: a hollow, and the floor that has been there all the time. One looks into it from the side */
        vec2 g = cu*4.-.5, s = -V.xz/max(V.y,.12)/.3, e = vec2(.2,0.); float D = .055, c = 1., t = 0., j = ((n6.r-.5)*.7+(n5.g-.5)*.35)*.9; if(cover(bits,g)+min(j,0.)<.9||cover(bits,g+s*D)+min(j,0.)<.9){ for(int i=0;i<=7;i++){ t = float(i)/7.*D; c = smoothstep(.18,.74,cover(bits,g+s*t)+j); if(D*(1.-c)<=t) break; }
          g += s*t; vec2 r = vec2(cover(bits,g+e.xy)-cover(bits,g-e.xy),cover(bits,g+e.yx)-cover(bits,g-e.yx))*c*(1.-c)*3.2; sg += vec2(uFree.x*r.x-uFree.y*r.y,uFree.y*r.x+uFree.x*r.y)*.5; gr = smoothstep(.34,.05,c+(n5.r-.5)*.4); cav *= mix(.80,1.,c); } } }
    if(stat){ sg += ((n5.xy-.5)*.34*near+(n6.xy-.5)*.07); s = -dot(vec2(uFree.x*sg.x+uFree.y*sg.y,uFree.x*sg.y-uFree.y*sg.x),slant(vP,dot(irr,vec3(.3333)))); } cav *= clamp(1.+s+dot(sg,vec2(.62,.40))*.22+(n5.r-.5)*.10*near+(n6.g-.5)*.06,.35,1.6); alb *= mix(vec3(.93,.965,1.02),vec3(1.),clamp(cav*1.15-.15+s*.4,0.,1.)); glint = spark(q,vf,w)*(1.-gr)/(1.+dist*dist*.006); if(gr>0.){ alb = mix(alb,vec3(.225,.245,.255)*(.72+.6*nz2.r)*(.8+.4*n5.b),gr*.93); rough = mix(rough,.7,gr); } }` : ''}
  nxy *= nf;
  vec3 N = normalize(N0+T*nxy.x+Bt*nxy.y);
  // the lightmap has no direction; assume light comes from the ceiling and from the room in front of the surface
  vec3 G = normalize(N0*.75+vec3(0.,wall?.66:0.,0.)); float sh = clamp(dot(N,G)/max(dot(N0,G),.2),.35,1.6);
  col = alb*irr*sh*mix(1.,cav,.9);
  if(stat && N0.y>.5 && C.a>0.) col += alb*alb*C.a; // black light
  if(stat && N0.y<-.5 && C.a>0.){ // panels of 60 by 120 cm with a light behind them, in a white grid
    vec2 q = vec2(fp.x/1.2,fp.z/.6), e = (.5-abs(fract(q)-.5))*vec2(1.2,.6), w = fwidth(q)*vec2(1.2,.6); float k = hash(ivec2(mod(floor(q),vec2(160.,320.)))); float far = smoothstep(.10,.45,max(w.x,w.y));
    vec2 ba = 1.-smoothstep(vec2(.012)-w*.5,vec2(.012)+w*.5+.0005,e); float bar = mix(max(ba.x,ba.y),.055,far), ed = mix(smoothstep(0.,.07,min(e.x,e.y)),.8,far);
    vec3 p = al.rgb*A.rgb*2.*(.80+.20*ed)*(.97+.05*k); if(k>.972) p *= vec3(.88,.84,.70); vec3 lit = C.a<.2?irr*.42:vec3(0.); /* switched off it is a ceiling like any other */ col = mix(p*(lit+C.a),vec3(.34,.35,.36)*(lit*1.6+C.a*.9),bar);
  }
${snow ? '  col += irr*glint*2.6;\n' : ''}  // fibres catch light at grazing angles
  if(D.y>0.) col += alb*irr*D.y*.55*pow(1.-max(dot(V,N0),0.),3.5);
  // soft sheen of paint and paper toward the lit ceiling
  float gl = 1.-rough; if(wall && gl>.1){ float fr = pow(1.-max(dot(V,N),0.),4.); col += irr*gl*fr*.10; }
  if(uReflOn>.5 && N0.y>.999 && abs(vP.y-uReflY)<.09 && rough<.75 && (uWater.w<.5||vP.y>uWater.x)){ // nothing shines under water
    vec2 q = gl_FragCoord.xy/uRes + bent(N)*.03/(1.+dist*.15); q.y -= 2.*(vP.y-uReflY)*uZoom/dist; float lod = clamp(rough*7.,0.,5.);
    vec3 rf = mirrored(q,lod);
    float fr = .035+.60*pow(1.-max(dot(V,N0),0.),4.5); ${wet ? 'if(film>0.) fr = mix(fr,.05+.80*pow(1.-max(dot(V,N),0.),3.6),film); ' : ''}fr *= smoothstep(.75,.2,rough)*uReflK; col = mix(col,rf,clamp(fr,0.,1.));
  }
  if(uWater.w>.5 && vClip.y>.01){ // caustics on everything near the surface
    if(B.x>.68 && abs(N0.y)<.7){ float up = vP.y-uWater.x, e = .05+.13*nz2.r+.05*nz2.g; col *= mix(.56,1.,max(step(up,0.),smoothstep(e-.03,e+.02,up))); } // whatever soaks it up is darker for some way above it
    float t = uTime*.22; float c1 = texture(uNoise,vec3(fp.xz*PER(.24)+fp.y*PER(.084)+t*.05,t*.12)).r, c2 = texture(uNoise,vec3(fp.xz*PER(.35)+fp.y*PER(.1225)-t*.04,t*.10+.5)).g; float ca = pow(1.-abs(c1-c2)*2.6,9.); ca = max(ca,0.);
    float dp = uWater.x-vP.y; float under = id==${M.sand}?smoothstep(0.,.05,dp):step(0.,dp); col += col*ca*vClip.y*uSoak.w*mix(exp(-max(-dp,0.)*.8)*.16,.30,under); if(under>.5 && N0.y>.5) col *= 1.+.42*rings(vP.xz).z;
    if(dp>0.){ float path = dp/max(V.y,.18); vec3 ab = exp(-uSoak.rgb*path*.8); if(AIRY && uEye.y>uWater.x) col = col*ab+uMurk*(1.-ab)*irr; }
  }
  float paint = 0.;${all ? ` if((fl&8)!=0){ vec3 pic; paint = art(pic); if(paint>0.) col = mix(col,brush(pic,irr,fp,dist),paint); }` : ''}
  // glazed walls and pillars: how strongly, and which way they face. The mirror image itself is looked up in the finished picture (FS_SHINE), so it can show nothing that is not in view
  if(AIRY && B.x<.27 && abs(N0.y)<.5 && !skirt && paint<.5){ float g = smoothstep(.55,.12,rough)*smoothstep(.984,.998,dot(N,N0))*(.035+.80*pow(1.-max(dot(V,N),0.),4.)); /* the slanted edges of tiles often find something bright on the screen where the tile itself finds nothing, and look like cracks with light behind them */ vec3 a = N.xzy/(abs(N.x)+abs(N.y)+abs(N.z)); /* folded so that the seam lies where nothing faces: straight down. On a wall it would be a scatter of bright lines */ vec2 e = a.z>=0.?a.xy:(1.-abs(a.yx))*vec2(a.x>=0.?1.:-1.,a.y>=0.?1.:-1.); o1 = vec4(e*.5+.5,g*exp(-dist*uFog.a),1.); }
#ifdef DIP
  if(!AIRY){ o0 = vec4(enc(sunk(col,uEye,-V,dist)*uGain),1.); return; }
#endif
  float f = 1.-exp(-dist*uFog.a)*(1.-smoothstep(uFar.x,uFar.y,dist)); col = mix(col,uFog.rgb,f)+shafts(); // nothing beyond Sheet.far is ever compared, so nothing beyond it may be seen
  if(uSeam>0.){ // the drawing board: which cells this view shares with somewhere else, and which it does not
    float v = texelFetch(uCells,ivec2(floor(vAt/1.2)),0).r*255.; if(v>.5){ vec3 k = v<1.5?vec3(.16,1.,.42):vec3(1.,.13,.05); float l = dot(col,vec3(.3,.6,.1)); col = mix(col,(l*1.5+.012)*k,uSeam*.62);
      vec2 g = abs(fract(vP.xz/1.2+.5)-.5)*1.2; vec2 e = vec2(abs(N0.x)<.5?g.x:9.,abs(N0.z)<.5?g.y:9.); float ln = 1.-smoothstep(.006,.006+.0035*dist+.004,min(e.x,e.y)); col += k*ln*uSeam*(l*.8+.03); }
  }
  o0 = vec4(enc(col*uGain),uWater.w>.5 && uClipOn<.5 && vP.y>uWater.x+.002 ? .5 : 1.);
}`;
/** the same as the first one, and the sea. For places that have one, see Renderer.can() */
export const FS_MAIN = surfaces(false), FS_RARE = surfaces(true);
/** for whole places: 1 those by the sea, 2 those where it rains, 4 those with a sun, 8 those with snow, 16 those with lamps that go out, and all that can come together */ export const HALLS: readonly [string, string][] = Array.from({ length: 32 }, (_, k) => [k ? surfaces(false, !!(k & 1), !!(k & 2), !!(k & 4), !!(k & 8), !!(k & 16)) : FS_MAIN, ['sea', 'rain', 'sun', 'snow', 'sense'].filter((_n, i) => (k >> i) & 1).join(' and ') || 'main']);

/** what is painted: what is there (uPic, uFar) wherever something else is in the way here (uNear). In the last channel how far away that is, or 0 where there is nothing to paint over */
export const FS_ART = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uPic, uFar, uNear; uniform vec4 uProj;
float lz(float d){ return uProj.w/(d*2.-1.+uProj.z); }
void main(){ ivec2 t = ivec2(gl_FragCoord.xy); float a = lz(texelFetch(uNear,t,0).r), b = lz(texelFetch(uFar,t,0).r); o = vec4(texelFetch(uPic,t,0).rgb,abs(a-b)>.004+.0006*a?a*length(vec3((vUv*2.-1.)*uProj.xy,1.)):0.); }`;

/** copies lightmap pages of the sheet we leave into the layout of the sheet we enter */
export const VS_COPY = `precision highp float; layout(location=0) in vec4 aDst; layout(location=1) in vec4 aSrcA; layout(location=2) in vec2 aSrcB; layout(location=3) in vec4 aW; uniform vec2 uDst; out vec2 vS; out float vW;
void main(){ vec2 c = vec2(gl_VertexID&1, gl_VertexID>>1); vec2 d = aDst.xy + c*aDst.zw; gl_Position = vec4(d/uDst*2.-1.,0.,1.); vec2 k = (c*aDst.zw-.5)/max(aDst.zw-1.,1.); vS = aSrcA.xy + k.x*aSrcA.zw + k.y*aSrcB;
  vW = mix(mix(aW.x,aW.y,k.x),mix(aW.z,aW.w,k.x),k.y); }`;
export const FS_COPY = `precision highp float; in vec2 vS; in float vW; out vec4 o; uniform sampler2D uSrc, uPrev, uNew; uniform float uPrevMix; uniform vec4 uFoldB, uFoldN;
/* light from a film and light from a bad tube cannot be kept in one channel: the part that is of the other kind stays as it is at this moment */
vec4 fold(vec4 l, vec4 k){ return k.w>.5?vec4(max(l.rgb,0.)+max(l.a,0.)*k.rgb,0.):l; }
void main(){ ivec2 t = ivec2(floor(vS+.5)); vec4 a = texelFetch(uSrc,t,0); if(uPrevMix>0.){ vec4 b = texelFetch(uPrev,t,0); if(b.r>=0.) a = mix(a,fold(b,uFoldB),uPrevMix); } vec4 n = fold(texelFetch(uNew,ivec2(gl_FragCoord.xy),0),uFoldN); o = max(mix(n,a,clamp(vW,0.,1.)),0.); }`;

export const FS_SSAO = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uDepth; uniform vec4 uProj; uniform vec2 uPx; uniform float uFrame, uFar; uniform sampler2D uArtD; uniform mat4 uArtQ; uniform vec4 uArtT; uniform float uArtK;
float lz(float d){ return uProj.w/(d*2.-1.+uProj.z); }
/* from the right place, what is painted is as far away as it looks */
float art(vec2 uv, float z){
  vec3 v = mat3(uArtQ)*vec3((uv*2.-1.)*uProj.xy,1.); vec2 t = v.xy/(max(v.z,.01)*uArtT.xy)*.5+.5; if(v.z<.1||min(min(t.x,t.y),min(1.-t.x,1.-t.y))<.002) return z;
  ivec2 n = textureSize(uArtD,0), i; vec2 g = t*vec2(n)-.5; i = ivec2(floor(g)); g -= vec2(i); vec4 d; for(int k=0;k<4;k++) d[k] = texelFetch(uArtD,clamp(i+ivec2(k&1,k>>1),ivec2(0),n-1),0).r;
  vec4 l = uArtT.w/(d*2.-1.+uArtT.z); float a = min(min(l.x,l.y),min(l.z,l.w)), b = max(max(l.x,l.y),max(l.z,l.w)), q = b-a>.06*a ? l[(g.x>.5?1:0)+(g.y>.5?2:0)] : uArtT.w/(mix(mix(d.x,d.y,g.x),mix(d.z,d.w,g.x),g.y)*2.-1.+uArtT.z);
  return mix(z,q/v.z,uArtK);
}
vec3 pos(vec2 uv){ float d = texture(uDepth,uv).r; float z = lz(d); if(uArtK>0.) z = art(uv,z); return vec3((uv*2.-1.)*uProj.xy*z, z); }
void main(){
  vec3 p = pos(vUv); float hazy = smoothstep(uFar*.4,uFar*.8,length(p)); if(hazy>=1.){ o = vec4(1.,p.z,0.,1.); return; }
  vec3 dx1 = pos(vUv+vec2(uPx.x,0.))-p, dx2 = p-pos(vUv-vec2(uPx.x,0.)), dy1 = pos(vUv+vec2(0.,uPx.y))-p, dy2 = p-pos(vUv-vec2(0.,uPx.y));
  vec3 dx = abs(dx1.z)<abs(dx2.z)?dx1:dx2, dy = abs(dy1.z)<abs(dy2.z)?dy1:dy2; vec3 n = normalize(cross(dy,dx)); if(dot(n,p)>0.) n = -n;
  float R = .55, rs = min(R/p.z/uProj.y*.5,.25); float rot = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853; float a = 0.;
  const int NS = 12; for(int i=0;i<NS;i++){ float t = (float(i)+.5)/float(NS), an = t*6.2831853*4.7+rot; vec2 u = vUv+vec2(cos(an)*uProj.y/uProj.x,sin(an))*rs*t*.98; vec3 v = pos(u)-p; float vv = dot(v,v), vn = dot(v,n)-.012-.0025*p.z; float f = max(R*R-vv,0.)/(R*R); a += f*f*max(vn/(sqrt(vv)+.02),0.); }
  a = max(0.,1.-a*2.1/float(NS)*1.6); o = vec4(mix(a,1.,hazy),p.z,0.,1.);
}`;
/** what glazed tiles mirror, as far as it is on the screen */
export const FS_SHINE = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex, uDepth, uNrm; uniform mat4 uV; uniform vec4 uProj; uniform float uFar;
float lz(float d){ return uProj.w/(d*2.-1.+uProj.z); }
void main(){
  vec4 g = texture(uNrm,vUv); if(g.a<.5||g.b<.012){ o = vec4(0.); return; }
  vec2 e = g.xy/g.a*2.-1.; vec3 n = vec3(e,1.-abs(e.x)-abs(e.y)); if(n.z<0.) n.xy = (1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); n = mat3(uV)*normalize(n.xzy); n.z = -n.z;
  float z = lz(texture(uDepth,vUv).r); vec3 P = vec3((vUv*2.-1.)*uProj.xy*z,z), D = normalize(P), R = reflect(D,n); P += n*(.015+.004*z);
  const int N = 30; float t0 = 0., hit = -1.; vec2 uv;
  for(int i=1;i<=N;i++){ float k = float(i)/float(N), t = .06*float(i)+26.*k*k*k; vec3 p = P+R*t; if(p.z<.06) break; uv = p.xy/(p.z*uProj.xy)*.5+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break;
    float d = p.z-lz(texture(uDepth,uv).r); if(d>.012 && d<.25+(t-t0)*1.2){ hit = t; break; } t0 = t; }
  if(hit<0.){ o = vec4(0.); return; }
  float a = t0, b = hit; for(int i=0;i<6;i++){ float m = (a+b)*.5; vec3 p = P+R*m; uv = p.xy/(p.z*uProj.xy)*.5+.5; if(p.z-lz(texture(uDepth,uv).r)>.012) b = m; else a = m; }
  vec2 q = min(uv,1.-uv); float fade = smoothstep(0.,.07,min(q.x,q.y))*(1.-smoothstep(16.,26.,hit))*(1.-smoothstep(uFar*.6,uFar*.9,length(P+R*hit)));
  o = vec4(texture(uTex,uv).rgb,g.b*fade);
}`;
export const FS_AOBLUR = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uDir;
void main(){ vec2 c = texture(uTex,vUv).rg; float s = c.r, w = 1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 t = texture(uTex,vUv+uDir*float(i)).rg; float k = exp(-float(i*i)*.12)*max(0.,1.-abs(t.g-c.g)*9./(1.+c.g*.25)); s += t.r*k; w += k; } o = vec4(s/w,c.g,0.,1.); }`;

export const FS_DOWN = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst;
vec3 S(vec2 d){ vec3 c = texture(uTex,vUv+d*uPx).rgb; if(uFirst>.5){ c = c/max(1.-max(c.r,max(c.g,c.b)),.004); c = min(c,vec3(24.)); } return c; }
void main(){ vec3 a = S(vec2(-1.,-1.))+S(vec2(1.,-1.))+S(vec2(-1.,1.))+S(vec2(1.,1.)); vec3 b = S(vec2(-2.,-2.))+S(vec2(2.,-2.))+S(vec2(-2.,2.))+S(vec2(2.,2.)); vec3 c = S(vec2(0.,-2.))+S(vec2(0.,2.))+S(vec2(-2.,0.))+S(vec2(2.,0.)); o = vec4(a*.125+b*.03125+c*.0625+S(vec2(0.))*.125,1.); }`;
export const FS_UP = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex, uBase; uniform vec2 uPx; uniform float uMix;
void main(){ vec3 c = vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w = float((2-abs(x))*(2-abs(y)))/16.; c += texture(uTex,vUv+vec2(x,y)*uPx).rgb*w; } o = vec4(mix(texture(uBase,vUv).rgb,c,uMix),1.); }`;
export const FS_EXPO = `precision highp float; out vec4 o; uniform sampler2D uTex, uPrev; uniform float uK;
void main(){ float l = 0.; for(int y=0;y<4;y++) for(int x=0;x<6;x++){ vec3 c = texture(uTex,(vec2(x,y)+.5)/vec2(6.,4.)).rgb; l += log(max(min(dot(c,vec3(.25,.65,.10)),2.2),.002)); } l = exp(l/24.); float p = texelFetch(uPrev,ivec2(0),0).r; o = vec4(uK>=1.?l:mix(p,l,uK),0.,0.,1.); }`;

export const FS_POST = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex, uBloom, uAO, uExpo, uShine; uniform float uTime, uGrain, uVig, uCA, uDist, uAOk, uShineK, uBloomK, uBright, uCam, uFade; uniform vec2 uRes; uniform float uShut; uniform vec4 uHole; // everything is dark but for a round hole in the middle: how large it is (0: there is none), how far round one sees through it (0: it is no lens), how soft its edge is, and the tangent of half the height of the picture. uShut: how much of it somebody has put a hand over
vec3 dec(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
vec3 agxC(vec3 x){ vec3 x2=x*x, x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232; }
vec3 agx(vec3 v){ const mat3 m = mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v = m*v; v = clamp(log2(max(v,1e-10)),-12.47393,4.026069); v = (v+12.47393)/(4.026069+12.47393); v = agxC(v);
  // look: a little contrast and colour back, the way cheap consumer video overshoots
  float l = dot(v,vec3(.2126,.7152,.0722)); v = pow(max(v,0.),vec3(1.12)); v = l+(v-l)*1.22; v = max(v*1.045,0.);
  const mat3 n = mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return n*v; }
float h13(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){
  vec2 q = vUv-.5; float as = uRes.x/uRes.y, r2 = dot(q*vec2(as,1.),q*vec2(as,1.)); vec2 uv = .5+q*(1.+uDist*(r2-.25*(as*as+1.))); // the corners stay where they are: there is nothing outside the picture to look at
  float lid = 1., glow = 0.; if(uHole.x>0.){ vec2 h = q*vec2(as,1.); float l = length(h), r = l/uHole.x; lid = 1.-smoothstep(1.-uHole.z,1.,r); if(uHole.y>0.){ uv = .5+h/max(l,1e-5)*vec2(1./as,1.)*tan(min(r,1.)*uHole.y)/uHole.w*.5; lid *= 1.-.55*r*r*r; glow = .02*exp(-max(r-1.,0.)*7.)*smoothstep(.9,1.02,r); } }
 
  vec2 ca = q*r2*uCA*.65; vec3 c = dec(texture(uTex,uv-ca).rgb)*vec3(.5,0.,0.)+dec(texture(uTex,uv-ca*.5).rgb)*vec3(.35,.25,0.)+dec(texture(uTex,uv).rgb)*vec3(.15,.5,.15)+dec(texture(uTex,uv+ca*.5).rgb)*vec3(0.,.25,.35)+dec(texture(uTex,uv+ca).rgb)*vec3(0.,0.,.5); // a lens smears, it does not make three pictures: a thin rod would become three thin rods
  vec4 sh = texture(uShine,uv); c = mix(c,dec(sh.rgb),sh.a*uShineK);
  float ao = texture(uAO,uv).r, lum = max(c.r,max(c.g,c.b)); c *= mix(1.,mix(ao,1.,smoothstep(1.4,3.,lum)),uAOk);
  vec3 b = texture(uBloom,uv).rgb; c = mix(c,b,uBloomK);
  float ex = texelFetch(uExpo,ivec2(0),0).r; float e = uBright*mix(1.,clamp(.30/max(ex,.02),.55,3.2),.62); c *= e;
  c *= 1.-uVig*smoothstep(.12,.95,r2);
  c = agx(c); if(uShut>0.) c = mix(c,vec3(.02,.007,.004)*(1.-uShut),smoothstep(1.62,1.08,length(q*vec2(as,1.)/uHole.x-vec2(.56,-.83)*mix(2.7,0.,uShut)))); c = c*lid+vec3(1.,.8,.6)*glow;
  float t = floor(uTime*24.); float g = h13(vec3(gl_FragCoord.xy,mod(t,97.)))+h13(vec3(gl_FragCoord.xy+17.3,mod(t,89.)+3.))-1.; float lm = dot(c,vec3(.3,.6,.1)); c += g*uGrain*(1.25-lm)*vec3(1.,.95,1.1);
  if(uCam>0.){ // camcorder: interlace, chroma bleed and a hint of tape noise
    float y = floor(vUv.y*480.); float ln = .5+.5*sin(vUv.y*480.*6.2831853); c *= 1.-.055*uCam*ln; float n = h13(vec3(y,floor(uTime*30.),1.)); c += (n-.5)*.018*uCam; c = mix(c,c*vec3(1.03,1.,.95)+vec3(.012,.008,.016),uCam); }
  c += (h13(vec3(gl_FragCoord.xy,t+5.))-.5)/255.;
  o = vec4(clamp(c,0.,1.)*uFade,1.);
}`;

/** absolute difference of two views, for proving a swap */
export const FS_DIFF = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uA, uB; void main(){ vec3 d = abs(texture(uA,vUv).rgb-texture(uB,vUv).rgb); o = vec4(d*4.,1.); }`;
