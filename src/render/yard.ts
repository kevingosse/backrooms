/**
 * What is outside. There is a yard, 13 m across, and nobody knows how high it is or how deep: it has the same windows again and again, up and down, until the haze has them.
 * All of it is made up here, on the pane, from where they stand and which way they look: the ray goes to one of the walls out there, and if there is a window
 * where it hits, on into the room behind that, which is a box with a lamp in it. It only depends on the pane and on where the eye is in front of it, so whoever
 * is moved from one place to another with such a window in view sees the same yard as before.
 *
 * In the middle of the wall on the other side there is one room on every floor that is this one here (landmark `yard` in gen/attractors.ts).
 */
import { YARD } from '../gen/props_yard.ts';
import { L, M, matAvg } from '../world/mats.ts';

const v3 = (a: number[], k = 1): string => `vec3(${a.map((v) => (v * k).toFixed(4)).join(',')})`, f = (v: number): string => v.toFixed(3);
/** where the small windows begin, from the middle of the wall, and how far it is from one to the next there and on the walls to the sides */
const ROW = YARD.w + 0.42, STEP = 2.62, SIDE = 2.64;

export const FS_YARD = `precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec2 vUV; in vec2 vLM; in vec2 vLO; in vec4 vC; in vec4 vL; in vec2 vClip; flat in vec4 vM;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler2DArray uAlb; uniform sampler3D uNoise; uniform vec3 uEye; uniform vec4 uFog; uniform float uTime, uGain, uClipOn;
/* see game/yard.ts. 0: who is over there (0 nobody, 1 in the room opposite, 2 in all of them), how many floors have gone dark, from far away to here, how many of the small windows have, and whether somebody sits in the chair behind them.
   1: the one who does what they do: to the right, from the glass, sine and cosine of which way. 2: how far they have walked, how long their steps are, whether they are there. 3 and 4: the same for the one behind that one.
   5: where the chair is. 6: which one of the small windows somebody stands at: column, floor, whether there is anybody, and whether the light is on */
uniform vec4 uYard[7];
float hash(ivec2 p){ uvec2 v = uvec2(p+ivec2(65536))*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; return float((v.x>>8u)&65535u)/65535.; }
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
float smin(float a, float b, float k){ float h = clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float limb(vec3 p, vec3 a, vec3 b, float r){ vec3 q = p-a, e = b-a; return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.))-r; }
/* how much of a spot of size w lies in the rectangle around c */
float rect(vec2 p, vec2 c, vec2 h, vec2 w){ vec2 q = clamp((h-abs(p-c))/w+.5,0.,1.); return q.x*q.y; }
float oval(vec2 p, vec2 c, vec2 r, float w){ vec2 q = (p-c)/r; return clamp((1.-length(q))*min(r.x,r.y)/w+.5,0.,1.); }
/* somebody. p: from where they stand, z the way they look. w: how far they have walked, how long their steps are, and whether they sit */
float person(vec3 p, vec3 w){
  float sit = w.z; p.y += .36*sit; vec3 b = abs(p-vec3(0.,1.17,-.02*sit))-vec3(.13,.19,.045); float d = length(max(b,0.))+min(max(b.x,max(b.y,b.z)),0.)-.065;
  d = smin(d,limb(p,vec3(-.15,1.375,0.),vec3(.15,1.375,0.),.06),.06); d = smin(d,limb(p,vec3(-.065,.95,0.),vec3(.065,.95,0.),.108),.07); d = min(d,limb(p,vec3(0.,1.42,0.),vec3(0.,1.56,.01),.052));
  vec3 h = (p-vec3(0.,1.655,.012))*vec3(1.12,.86,1.); d = min(d,(length(h)-.108)*.9);
  for(int i=0;i<2;i++){ float s = float(i*2-1), a = w.y*sin(w.x+float(i)*3.14159); vec3 hip = vec3(s*.088,.91,0.), k = mix(hip+vec3(0.,-.43,.40*a+.05*abs(a)),hip+vec3(s*.03,-.02,.49),sit), t = mix(vec3(s*.092,.06+.10*max(-a,0.),.78*a),k+vec3(0.,-.46,.03),sit);
    d = smin(d,limb(p,hip,k,.074),.02); d = min(d,limb(p,k,t,.05)); d = min(d,limb(p,t+vec3(0.,-.02,0.),t+vec3(0.,-.025,.15),.036));
    vec3 u = vec3(s*.195,1.375,0.), e = mix(vec3(s*.226,1.12,-.16*a),vec3(s*.27,1.10,.03),sit), m = mix(vec3(s*.236,.84,-.30*a+.03),vec3(s*.285,1.09,.27),sit); d = min(d,min(limb(p,u,e,.046),limb(p,e,m,.038))); }
  return d; }
/* are they in the way? q: from where, e: which way, at: where they stand and which way they look. Returns how far, or something very far. y: how high up on them, and 10 more for hair, 20 more for hands */
float meet(vec3 q, vec3 e, vec4 at, vec3 w, out vec3 n, out float y){
  vec3 o = q-vec3(at.x,0.,at.y); float a = dot(e.xz,e.xz), m = -dot(o.xz,e.xz)/a, r = length(o.xz+e.xz*m); y = 0.; n = vec3(0.); if(r>.62) return 1e3; float z = .62/sqrt(a), t = max(m-z,0.), end = m+z;
  mat3 R = mat3(at.w,0.,at.z, 0.,1.,0., -at.z,0.,at.w); vec3 p0 = R*o, d0 = R*e;
  for(int i=0;i<26;i++){ float d = person(p0+d0*t,w); if(d<.004) break; t += d; if(t>end) return 1e3; }
  vec3 p = p0+d0*t; vec2 h = vec2(.012,-.012); n = normalize(h.xyy*person(p+h.xyy,w)+h.yyx*person(p+h.yyx,w)+h.yxy*person(p+h.yxy,w)+h.xxx*person(p+h.xxx,w)); y = p.y+.36*w.z; y += (p.z<-.02&&y>1.5)||y>1.70?10.:abs(p.x)>.19&&(y<.90&&w.z<.5||w.z>.5&&p.z>.20)?20.:0.; n = n*R; return t; }
/* a box in the way. m: its middle, h: half of it */
void crate(vec3 q, vec3 e, vec3 m, vec3 h, inout float best, inout vec3 n){ vec3 k = 1./e, a = (m-q)*k, b = abs(k)*h, lo = a-b, hi = a+b; float t = max(lo.x,max(lo.y,lo.z)), u = min(hi.x,min(hi.y,hi.z)); if(t>u||t<0.||t>=best) return; best = t; n = -sign(e)*step(vec3(t),lo); }
vec3 cloth(vec2 p, float layer, float w){ w /= 1.2; return textureGrad(uAlb,vec3(p/1.2,layer),vec2(w,0.),vec2(0.,w)).rgb; }

/* The room with the chair in it, from its window. q: where the ray goes in (to the right for whoever looks out, up), e: which way it goes on, z into the room. who: 1 they are in there as well, 2 only somebody who sits in the chair, w: size of a spot */
vec3 room(vec3 q, vec3 e, int who, float w){
  const vec3 R = vec3(${f(YARD.w)},${f(YARD.h)},${f(YARD.l)}), LP = vec3(${f(YARD.lamp[0])},1.45,${f(YARD.lamp[1])}), WARM = vec3(1.,.68,.38), DIM = vec3(.105,.036,.016);
  vec3 CH = vec3(uYard[5].x,0.,uYard[5].y), s = vec3((e.x>0.?R.x-q.x:-R.x-q.x)/e.x,(e.y>0.?R.y-q.y:-q.y)/e.y,(R.z-q.z)/e.z), n, al, em = vec3(0.); float t = min(s.x,min(s.y,s.z)); vec3 p = q+e*t; float hole = 0.; vec2 on = t==s.z?p.xy:p.zy;
  if(t==s.y){ n = vec3(0.,-sign(e.y),0.); al = e.y>0.?${v3(matAvg(M.ceilPlaster))}:cloth(p.xz,${f(L.hotelcarpet)},w*2.); }
  else { al = ${v3(matAvg(M.damaskRed), 2)}*cloth(on,${f(L.damask)},w); if(t==s.z){ n = vec3(0.,0.,-1.); hole = rect(p.xy,vec2(${f(YARD.door)},1.03),vec2(.52,1.05),vec2(w)); al = mix(al,mix(vec3(.05,.026,.013),p.y<1.51?vec3(.075,.125,.095):vec3(.46,.40,.27),rect(p.xy,vec2(-1.75,1.55),vec2(.54,.405),vec2(w))),rect(p.xy,vec2(-1.75,1.55),vec2(.60,.465),vec2(w))); al = mix(al,vec3(.42,.20,.07),clamp((.20-abs(p.x+1.75)-max(p.y-1.62,1.62-p.y)*1.4)/w+.5,0.,1.)); }
    else { n = vec3(-sign(e.x),0.,0.); hole = rect(on,vec2(e.x<0.?${f(YARD.west)}:${f(YARD.east)},1.03),vec2(.52,1.05),vec2(w)); } al = mix(al,vec3(.042,.019,.010),1.-smoothstep(.16-w*.5,.16+w*.5,p.y)); }
  al = mix(al,vec3(.012,.010,.008),hole); float sh = 1.; if(p.y<.01) sh = mix(.35,1.,smoothstep(.5,1.25,length((p.xz-CH.xz)/vec2(.62,.58)))); else if(n.y==0.) sh = .8+.2*smoothstep(0.,.5,min(p.y,R.y-p.y));
  float best = t; vec3 m; crate(q,e,CH+vec3(0.,.29,-.02),vec3(.36,.20,.38),best,m); crate(q,e,CH+vec3(0.,.52,.33),vec3(.47,.35,.11),best,m); crate(q,e,CH+vec3(-.40,.37,-.01),vec3(.095,.30,.42),best,m); crate(q,e,CH+vec3(.40,.37,-.01),vec3(.095,.30,.42),best,m);
  if(best<t){ t = best; n = m; p = q+e*t; al = vec3(.150,.200,.056); sh = mix(.45,1.,smoothstep(.05,.5,p.y))*(n.y>.5?.62:1.); }
  /* the lamp: a foot, a pole, and a shade that is narrower at the top */
  { vec2 o = q.xz-LP.xz; float a = dot(e.xz,e.xz), b = dot(o,e.xz), c = dot(o,o), g = -.286, r0 = .21-g*1.32, A = a-g*g*e.y*e.y, B = b-g*e.y*(r0+g*q.y), C = c-(r0+g*q.y)*(r0+g*q.y), k = B*B-A*C;
    if(k>0.){ k = sqrt(k); float u = (-B-k)/A; vec3 z = q+e*u; if(!(z.y>1.32&&z.y<1.60)){ u = (-B+k)/A; z = q+e*u; } if(u>0.&&u<t&&z.y>1.32&&z.y<1.60){ t = u; em = vec3(1.,.665,.323)*(1.9-.5*abs(z.y-1.46)/.14); al = vec3(0.); } }
    float dd = abs(o.x*e.z-o.y*e.x)/sqrt(a), u = -b/a; vec3 z = q+e*u; if(u>0.&&u<t&&z.y<1.36&&z.y>0.) al = mix(al,vec3(.11,.075,.03),clamp((.012-dd)/max(w,.012)+.5,0.,1.)*.8); }
  vec3 l = LP-p; float r2 = dot(l,l); l /= sqrt(r2); vec3 E = WARM*(1.18*max(dot(n,l)*.92+.08,0.)/(r2+.12))+DIM;
  for(int i=0;i<2;i++){ vec4 at = uYard[1+i*2]; vec3 w3 = vec3(uYard[2+i*2].xy,0.); bool there = who==1&&uYard[2+i*2].z>.5; if(who==2&&i==0){ at = vec4(CH.x,CH.z+.05,0.,-1.); w3 = vec3(0.,0.,1.); there = true; } if(!there) continue;
    if(p.y<.01&&w3.z<.5) E *= mix(.45,1.,smoothstep(.12,.42,length(p.xz-at.xy))); vec3 nn; float y, u = meet(q,e,at,w3,nn,y); if(u<t){ t = u; p = q+e*u; em = vec3(0.); l = LP-p; r2 = dot(l,l); l /= sqrt(r2); al = y>19.?vec3(.40,.25,.17):y>9.?vec3(.022,.015,.011):y>1.50?vec3(.40,.25,.17):vec3(.026,.030,.044); E = WARM*(1.18*max(dot(nn,l),0.)/(r2+.12))+DIM*(1.+.6*nn.y); sh = 1.; } }
  return al*E*sh+em; }

/* any other room. id: which one, q.x: how far from the middle of its window */
vec3 other(vec3 q, vec3 e, ivec2 id, float w){
  float a = hash(id*3+1), b = hash(id*5+2), c = hash(id*7+3), g = hash(id*11+4), v = hash(id*37+6); vec3 R = vec3(1.25+.35*b,2.62,3.2+1.6*c), wall, lamp = vec3(1.,.90,.74); int k = int(a*9.); bool warm = k==3||k==5||k==7||k==1;
  wall = k<2?vec3(.42,.33,.105):k==2?vec3(.44,.46,.45):k==3?vec3(.30,.09,.065):k==4?vec3(.20,.42,.40):k==5?vec3(.47,.40,.30):k==6?vec3(.30,.40,.31):k==7?vec3(.46,.30,.28):vec3(.24,.29,.40); if(warm) lamp = vec3(1.,.67,.36); else if(k==4) lamp = vec3(.70,1.,.96); else if(k==6) lamp = vec3(.84,1.,.80); lamp *= .34+.95*v*v;
  vec3 s = vec3((e.x>0.?R.x-q.x:-R.x-q.x)/e.x,(e.y>0.?R.y-q.y:-q.y)/e.y,(R.z-q.z)/e.z), n, al = wall, em = vec3(0.); float t = min(s.x,min(s.y,s.z)); vec3 p = q+e*t, LP = vec3((c-.5)*.8,warm?1.95:2.45,R.z*.45);
  if(t==s.z){ n = vec3(0.,0.,-1.); float x = (b-.5)*1.5; al = mix(al,al*.35+vec3(.02),rect(p.xy,vec2(x,1.),vec2(.42,1.02),vec2(w))); if(g>.45) al = mix(al,vec3(.12,.09,.07),rect(p.xy,vec2(x>0.?x-1.15:x+1.15,1.5),vec2(.28,.21),vec2(w))); }
  else if(t==s.y){ n = vec3(0.,-sign(e.y),0.); al = e.y>0.?vec3(.55):mix(wall*.45,vec3(.13),.5); if(e.y>0.&&!warm) em = lamp*3.*rect(p.xz,LP.xz,vec2(.16,.6),vec2(w)); }
  else { n = vec3(-sign(e.x),0.,0.); if(g>.3) al = mix(al,vec3(.10,.07,.05),rect(p.zy,vec2(R.z-1.,1.0),vec2(.55,1.0),vec2(w))); }
  float best = t; vec3 m, h = vec3(.28+.35*c,.22+.75*g*g,.28); if(b>.3) crate(q,e,vec3((c-.5)*1.6,h.y,R.z-h.z-.02),h,best,m); if(best<t){ t = best; n = m; p = q+e*t; al = mix(vec3(.16,.10,.055),vec3(.30,.30,.29),step(.6,c)); em = vec3(0.); }
  vec3 l = LP-p; float r2 = dot(l,l); vec3 E = lamp*(1.5*max(dot(n,l/sqrt(r2)),0.)/(r2*.8+.3)+.07); if(k==5&&c<.5) E = E*.2+vec3(.10,.20,.42)*(.35+.65*hash(ivec2(int(uTime*7.),id.x*31+id.y)))*(.4+.6*max(n.x,0.)); if(k==4) E *= .75+.5*textureLod(uNoise,vec3(p.xz*.35+p.y*.2,uTime*.07),0.).r;
  vec3 col = al*E+em; if(warm){ vec3 o = q-LP; float bb = dot(o,e)/dot(e,e), d = length(o-e*bb); if(-bb>0.&&-bb<t){ col = mix(col,lamp*(2.6-1.2*smoothstep(0.,.15,d)),clamp((.15-d)/w+.5,0.,1.)); col = mix(col,vec3(.02),clamp((.008-abs(o.x-e.x*bb))/max(w,.01)+.5,0.,1.)*step(.14,o.y-e.y*bb)*.8); } }
  return col; }

void main(){
  o1 = vec4(0.); if(uClipOn>.5&&vClip.x<0.) discard; const float D = ${f(YARD.across)}, H = ${f(YARD.storey)}, XA = -10.7, XB = 13.3;
  vec3 V = normalize(uEye-vP), N = normalize(vN), F = -N, G = cross(F,vec3(0.,1.,0.)), d = -V; float own = step(.5,vC.a*16.), dist = length(uEye-vP); vec3 irr = vL.rgb, o = vec3(vUV,0.), e = vec3(dot(d,G),d.y,max(dot(d,F),1e-4)); float pa = max(length(dFdx(d)),length(dFdy(d))), gone = clamp(uYard[0].y/14.,0.,1.);
  /* which of the walls */
  float tz = D/e.z, tx = e.x>0.?(XB-o.x)/max(e.x,1e-5):(o.x-XA)/max(-e.x,1e-5); bool side = tx<tz; float t = min(tx,tz); vec3 h = o+e*t, k = side?vec3(e.z,e.y,abs(e.x)):e; vec2 s = side?h.zy:h.xy, w = t*pa*(1.+abs(k.xy)/max(k.z,.02))+.0015; int wall = side?(e.x>0.?1:2):0;
  float st = floor(s.y/H), y = s.y-st*H, u, cn; bool big = false; vec2 c, hw; /* the window that is nearest to where it hits: its middle and half its size, measured on this floor */
  if(!side&&abs(s.x)<${f(YARD.w + 0.2)}){ big = true; u = s.x; c = vec2(0.,1.35); hw = vec2(${f(YARD.w - 0.14)},1.27); cn = 0.; }
  else { float a = side?s.x:abs(s.x)-${f(ROW)}, z = side?${f(SIDE)}:${f(STEP)}; cn = floor(a/z); u = a-(cn+.5)*z; if(!side&&s.x<0.) u = -u; if(!side) cn = s.x<0.?-2.-cn:cn+1.; c = vec2(0.,1.68); hw = vec2(.60,.74); if(side&&cn==2.){ y = s.y+.5*H; st = floor(y/H); y -= st*H; hw = vec2(.45,.62); } }
  ivec2 id = ivec2(int(cn)+40*wall,int(st)); bool stair = side&&cn==2., here = !big&&uYard[6].z+uYard[6].w>0.&&float(id.x)==uYard[6].x&&st==uYard[6].y; float r0 = hash(id*13+5), turn = floor(uTime/760.+r0), on = big?1.:max(step(hash(id*17+int(turn)),.44),stair?1.:0.);
  on *= step(uYard[0].z*(big?0.:1.),hash(id*19+7)*.999); if(big) on = step(abs(st),14.-uYard[0].y)*(uYard[0].x>1.5?1.:max(step(hash(ivec2(int(st),71)),.62),1.-min(abs(st),1.))); if(here) on = uYard[6].w;
  /* the wall itself: brick that has been painted once, a ledge at every floor, dirt below the windows, pipes */
  vec2 q = vec2(u,y); float px = max(w.x,w.y); vec3 al = textureGrad(uAlb,vec3(s*.83,${f(L.brick)}),vec2(w.x*.83,0.),vec2(0.,w.y*.83)).rgb; al = vec3(dot(al,vec3(.3,.6,.1)))*vec3(1.30,1.22,1.05)*1.15; float nz = textureLod(uNoise,vec3(s*.055+float(wall)*.3,.4),0.).r, n2 = textureLod(uNoise,vec3(s.x*1.7,s.y*.12,.7),0.).g;
  al *= .55+.9*nz; al *= 1.-.55*smoothstep(.35,.75,n2)*smoothstep(c.y-hw.y,c.y-hw.y-.9,y)*(1.-smoothstep(c.y-hw.y-1.2,c.y-hw.y-2.4,y))*step(abs(u),hw.x+.2)*step(y,c.y); float led = y-H+.32; al *= 1.-.55*rect(vec2(led),vec2(-.05),vec2(.035,9.),vec2(w.y)); al *= 1.+.5*rect(vec2(led),vec2(.05),vec2(.06,9.),vec2(w.y));
  float glow = exp(-(side?pow(max(D-s.x,0.)/6.,2.)+1.1:s.x*s.x/46.)); vec3 E = vec3(.0075,.0090,.0125)*(1.-.75*gone)*(.75+.35*clamp(k.y,-1.,1.))+vec3(1.,.62,.36)*(.0075+.034*glow)*(1.-.92*gone); { vec2 a = max(abs(q-c)-hw,0.); E += on*vec3(1.,.70,.42)*.016*exp(-length(a)*3.); } vec3 cl = al*E;
  { float a = side?s.x-${f(SIDE * 3)}:s.x-(s.x>0.?${f(YARD.w + 0.32)}:${f(-YARD.w - 0.32)}), b = clamp(a/.055,-1.,1.), z = clamp((.055-abs(a))/w.x+.5,0.,1.); cl = mix(cl,vec3(.20,.19,.17)*E*(.35+1.1*sqrt(max(1.-b*b,0.))*(.7-.3*b))*(1.-.5*rect(vec2(y),vec2(1.1),vec2(.045,9.),vec2(w.y))),z); cl *= 1.-.45*exp(-abs(a-.12)*9.)*(1.-z); }
  /* the opening is 16 cm deep before there is glass in it */
  float open = rect(q,c,hw,w); vec2 g = q+k.xy/k.z*.16; float ins = rect(g,c,hw,w); vec3 rv = vec3(.42,.40,.36)*(E*1.3+on*vec3(1.,.72,.46)*(big?.030:.055)); if(g.y<c.y-hw.y) rv *= 1.35; vec3 in_ = vec3(0.);
  float fr = 1.-rect(g,c,hw-.045,w); if(!big){ fr = max(fr,1.-clamp((abs(g.x)-.022)/w.x+.5,0.,1.)); fr = max(fr,1.-clamp((abs(g.y-c.y-.24)-.020)/w.y+.5,0.,1.)); } else { float a = ${f((YARD.w - 0.14) / 2)}, m = abs(g.x-a*floor(g.x/a+.5)); fr = max(fr,1.-clamp((m-.024)/w.x+.5,0.,1.)); }
  if(open>0.){ vec3 a = vec3(g,0.); bool blind = false; if(on>0.){ if(big){ a.x = -a.x; bool dbl = uYard[0].x>1.5||(uYard[0].x>.5&&abs(st)<.5); in_ = room(a,vec3(-k.x,k.y,k.z),own>.5&&dbl?1:0,t*pa); in_ = mix(in_,vec3(.17,.045,.03)*(.35+.75*pow(.5+.5*sin(a.x*38.),1.5))*.20,smoothstep(3.75,3.80,abs(a.x))); }
      else if(stair){ float z = abs(g.y-1.0-g.x*.62); in_ = vec3(.36,.42,.38)*.42*(1.-.75*(1.-smoothstep(.10,.12+w.y,z))); }
      else { in_ = other(a,k,id,t*pa); float cu = hash(id*23+9), cw = cu<.45&&!here?hw.x*(1.-cu*1.6):9., sill = c.y-hw.y, z = hash(id*31+8); vec3 cc = hash(id*29+1)<.5?vec3(.42,.38,.30):vec3(.30,.12,.08);
        if(here){ vec2 p = g-vec2(.10,0.); float half_ = mix(.052,.232,smoothstep(1.50,1.36,p.y)); in_ = mix(in_,vec3(.010,.009,.010)+in_*.035,uYard[6].z*max(oval(p,vec2(0.,1.635),vec2(.088,.122),w.x),clamp((half_-abs(p.x))/w.x+.5,0.,1.)*step(p.y,1.56))); }
        else if(z<.11){ float x = (z/.11-.5)*.7; for(int i=0;i<6;i++){ float r = float(i)*1.05+z*40.; vec2 b = vec2(sin(r)*.13,.24+.09*cos(r*1.7)); in_ *= 1.-.93*oval(g,vec2(x,sill)+b,vec2(.055,.10),w.x); } in_ *= 1.-.95*rect(g,vec2(x,sill+.08),vec2(.075,.09),w); }
        else if(z<.145&&cu>.45){ vec2 p = g-vec2((z-.1275)*20.,sill); float ta = .05*sin(uTime*.9+z*90.); in_ *= 1.-.96*max(max(oval(p,vec2(0.,.13),vec2(.105,.15),w.x),oval(p,vec2(.03,.315),vec2(.066,.060),w.x)),max(max(clamp((.05-abs(p.x+.012)*2.2-abs(p.y-.375)*1.1)/w.x+.5,0.,1.),clamp((.05-abs(p.x-.072)*2.2-abs(p.y-.375)*1.1)/w.x+.5,0.,1.)),oval(p,vec2(-.15,.04+ta*.3),vec2(.10,.022),w.x))); }
        if(abs(g.x)>cw) in_ = cc*vec3(1.,.82,.58)*(.10+.08*sin(g.x*64.)); else if(cu>.80&&!here&&g.y>c.y+hw.y-(cu-.80)*6.) in_ = vec3(.55,.52,.44)*(.08+.12*smoothstep(.2,.5,abs(fract(g.y*19.)-.5)))*vec3(1.,.9,.7); } in_ *= on; }
    /* what is dark shows a little of the wall one stands at */
    if(on<1.){ vec3 a2 = vec3(.0011,.0013,.0018)*(1.4+k.y); if(!side){ vec2 r = h.xy+e.xy*tz; float f0 = floor(r.y/H); a2 += (1.-gone)*(1.-exp(-3.*max(1.-e.z,.12)))*.05*vec3(.30,.105,.055)*rect(vec2(r.x,r.y-f0*H),vec2(0.,1.35),vec2(${f(YARD.w - 0.14)},1.27),w*2.+.03)*step(hash(ivec2(int(f0),73)),.62); } in_ += a2*(1.-on); }
    in_ = mix(in_,(big?vec3(.055,.050,.045):vec3(.50,.48,.43))*(E+on*vec3(1.,.72,.46)*.022),fr); cl = mix(cl,mix(rv,in_,ins),open); }
  vec3 hz = mix(vec3(.0030,.0034,.0046),vec3(.0125,.0115,.0110),smoothstep(-.9,.9,e.y)); hz *= 1.-.6*gone;
  /* boxes that hum, under some of the small ones */
  float tt = t; for(int i=0;i<2;i++){ if(big&&i==0) continue; vec2 bk = k.xy/k.z*.34, p1 = s-(i==1?bk:vec2(0.)); float a = side?p1.x:abs(p1.x)-${f(ROW)}, z = side?${f(SIDE)}:${f(STEP)}; if(a<0.||(side&&(p1.x<0.||floor(a/z)==2.))) continue; float n1 = floor(a/z), sg = !side&&p1.x<0.?-1.:1., cx = side?(n1+.5)*z:sg*(${f(ROW)}+(n1+.5)*z), fl = floor(p1.y/H); if(hash(ivec2(int(n1*sg)+40*wall+7,int(fl)*3))>.17) continue;
    vec2 m = vec2(cx+.12,fl*H+.50), hh = vec2(.40,.27), A = s-bk-m, B = bk; vec2 t1 = (-hh-A)/B, t2 = (hh-A)/B, lo = min(t1,t2), hi = max(t1,t2); float u0 = max(max(lo.x,lo.y),0.), u1 = min(min(hi.x,hi.y),1.); if(u0>=u1) continue; vec2 z2 = A+B*u0; vec3 b = vec3(.40,.39,.35); if(u0<=0.){ float r = length(z2-vec2(-.1,0.)); b *= mix(1.,.28+.25*step(.5,fract(r*22.)),1.-smoothstep(.20,.21+px,r)); b *= .9; } else b *= lo.x>lo.y?.6:(k.y<0.?1.35:.45); cl = b*E*1.15; tt = t-(1.-u0)*.34/k.z; break; }
  cl = mix(hz,cl,exp(-tt*.0165));
  /* washing, on lines right across. One can see it from below and from above */
  { float z = 5.4, a = z/e.z; if(a<tt){ vec2 p = o.xy+e.xy*a; float f0 = floor((p.y+1.2)/H), sag = .34*(1.-pow((p.x-1.3)/12.,2.)), v = f0*H+2.75-sag-p.y; bool has = hash(ivec2(int(f0),91))<.62&&f0!=0.; if(has&&v>-.05&&v<1.15){ vec2 ww = vec2(a*pa*1.2+.001); vec3 Q = vec3(1.,.66,.40)*.10*(1.-.9*gone)+vec3(.010,.012,.016), cc = vec3(.45)*Q; float al2 = clamp((.004-abs(v))/ww.y+.5,0.,1.)*min(1.,.016/ww.y);
      float cell = floor(p.x/.66), fx = p.x-(cell+.5)*.66, ty = hash(ivec2(int(cell),int(f0)*7+3)), cc1 = hash(ivec2(int(cell),int(f0)*7+4)); fx += .02*sin(v*5.+cell+uTime*.6)*v; float m = 0.; if(ty>.42){ if(ty<.62) m = max(rect(vec2(fx,v),vec2(0.,.33),vec2(.19,.33),ww),rect(vec2(fx,v+.25*abs(fx)-.02),vec2(0.,.13),vec2(.30,.11),ww)); else if(ty<.80) m = rect(vec2(fx,v),vec2(0.,.48),vec2(.165,.48),ww)*(1.-rect(vec2(fx,v),vec2(0.,.75),vec2(.02+.03*v,.44),ww)); else if(ty<.92) m = rect(vec2(fx,v),vec2(0.,.36),vec2(.26,.36),ww); else m = max(rect(vec2(fx,v),vec2(-.1,.16),vec2(.05,.16),ww),rect(vec2(fx,v),vec2(-.135,.30),vec2(.085,.045),ww)); }
      vec3 tone = cc1<.4?vec3(.55,.53,.48):cc1<.6?vec3(.13,.17,.27):cc1<.75?vec3(.40,.10,.09):cc1<.9?vec3(.36,.32,.18):vec3(.07); cc = mix(cc,tone*Q*(.75+.35*sin(fx*17.+cell)+.2*v),m); al2 = max(al2,m); cl = mix(cl,mix(hz,cc,exp(-a*.0165)),al2); } } }
  /* what the glass shows of the room in front of it */
  float fres = mix(.065,.19,gone*gone)+.55*pow(1.-clamp(e.z,0.,1.),5.); if(own>.5) cl = cl*(1.-fres)+room(vec3(vUV,.02),e,uYard[0].w>.5?2:0,dist*pa*2.)*fres; else cl = cl*(1.-fres)+irr*fres*.35;
  cl += irr*.0022*(1.-.6*gone); float fog = 1.-exp(-dist*uFog.a); cl = mix(cl,uFog.rgb,fog); o0 = vec4(enc(cl*uGain),1.); }`;
