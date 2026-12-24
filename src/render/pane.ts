/**
 * The panes of the door that goes round (gen/props_rotor.ts). They are milky: one can tell that there is light behind them, and that there is somebody, but not who.
 * It has a shader of its own, which is made when the first of these doors is there. Nobody else has to wait for it.
 */
export const FS_PANE = `precision highp float; precision highp int; precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec2 vUV; in vec4 vC; in vec4 vL; in vec2 vClip;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler3D uNoise; uniform vec3 uEye; uniform vec4 uFog, uFree, uTurn; uniform float uGain, uClipOn;
/* what light there is behind the pane in front of them, and behind the other one. uWho: how far round it is, which of its wings somebody is behind, how much of them is to be seen, are their hands on it? uLeft: which wing hands have been on, how much is left of that, how they sway */
uniform vec3 uGlow[2]; uniform vec4 uWho, uLeft;
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
vec3 s2l(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
float cap2(vec2 p, vec2 a, vec2 b){ p -= a; b -= a; return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.)); }
float soft(float a, float b, float k){ float h = max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float thin(float d, float r, float w){ return (1.-smoothstep(max(r-w*.6,0.),r+w*.8,abs(d)))*min(1.,1.5*r/w); }
/* how much of them there is here, and is it their head? */
vec2 somebody(vec2 q){
  vec2 h = (q-vec2(.50,1.275))/vec2(.092,.130); float x = abs(q.x-.50), a = 1.-smoothstep(.66,1.34,length(h)), y = 1.115-q.y, w = .060+.158*smoothstep(-.045,.085,y)-.045*smoothstep(.2,.75,y)+.02*smoothstep(.75,1.1,y), b = (1.-smoothstep(w-.050,w+.050,x))*smoothstep(-.055,.045,y);
  a = max(a,(1.-smoothstep(.028,.092,x))*smoothstep(1.04,1.10,q.y)*(1.-smoothstep(1.17,1.25,q.y))); return vec2(max(a*.90,b*.94),clamp(a*1.4-b,0.,1.)); }
/* both their hands, seen from the side they touch. x: is there one here, y: how hard it touches the glass, and is pale for that */
const vec4 FINGER[4] = vec4[4](vec4(-.031,.020,-.0425,.099),vec4(-.0095,.026,-.0115,.116),vec4(.0120,.023,.0195,.105),vec4(.0320,.010,.0500,.074));
vec2 hands(vec2 q, float w){
  vec2 p = q.x<.485?q-vec2(.275,.905):q-vec2(.695,.940); p = q.x<.485?vec2(.985*p.x-.173*p.y,.173*p.x+.985*p.y):vec2(-.956*p.x-.292*p.y,-.292*p.x+.956*p.y);
  float d = soft(cap2(p,vec2(-.010,-.044),vec2(-.014,.006))-.031,cap2(p,vec2(.014,-.040),vec2(.020,.002))-.026,.02), t = min(cap2(p,vec2(-.026,-.046),vec2(-.030,-.022))-.013,min(cap2(p,vec2(.026,-.048),vec2(.028,-.006))-.010,cap2(p,vec2(-.026,.010),vec2(.024,.006))-.007));
  for(int i=0;i<4;i++){ vec2 a = FINGER[i].xy, b = FINGER[i].zw; float r = i==3?.0074:.0086; d = soft(d,cap2(p,a,b)-r,.007); t = min(t,min(cap2(p,mix(a,b,.80),b)-r*.62,cap2(p,mix(a,b,.40),mix(a,b,.55))-r*.45)); }
  vec2 a = vec2(-.036,-.030), b = vec2(-.076,.014); d = soft(d,cap2(p,a,b)-.0102,.016); t = min(t,cap2(p,mix(a,b,.75),b)-.0062); return vec2(1.-smoothstep(-w,w,d),1.-smoothstep(-.006,.004,t)); }
/* what is etched into it: the same on the left and on the right, and above and below, like nearly everything that has been etched into something. q: metres, w: how large a pixel is there */
float etched(vec2 q, float w){
  const vec2 S = vec2(.859,1.704); vec2 p = abs(q-S*.5), e = S*.5-p, c = e-.052; float b = min(e.x,e.y), o = max(thin(b-.036,.0030,w),thin(b-.052,.0012,w)), r;
  if(min(c.x,c.y)>0.){ r = length(c); o = max(o,max(thin(r-.095,.0026,w),thin(r-.080,.0011,w))); r = atan(c.y,c.x); r = abs(fract(r*5.092958)-.5)/5.092958*length(c); o = max(o,thin(r,.0065*smoothstep(.012,.05,length(c))*smoothstep(.072,.05,length(c)),w)); }
  vec2 k = p/vec2(.215,.31); r = length(k); float d = r*(r-1.)/max(length(k/vec2(.215,.31)),1e-3); o = max(o,max(thin(d,.0030,w),thin(d+.018,.0012,w)));
  float l = length(p), a = atan(p.x,p.y); if(d<-.02){ float z = abs(fract(a*2.546479+.5)-.5)/2.546479*l, y = abs(fract(a*2.546479)-.5)/2.546479*l; o = max(o,max(thin(z,.0085*smoothstep(.036,.06,l)*smoothstep(.185,.06,l),w),thin(y,.0060*smoothstep(.036,.05,l)*smoothstep(.115,.05,l),w))); o = max(o,max(thin(l-.028,.0022,w),thin(l-.006,.006,w))); }
  float y = p.y-.462; if(e.x>.052) o = max(o,max(max(thin(p.y-.358,.0022,w),thin(p.y-.462,.0022,w)),max(thin(p.y-.367,.0009,w),thin(p.y-.453,.0009,w)))); /* the ribbon */
  if(y>.004){ o = max(o,thin((p.x-.150*sin(min(y*9.6,3.1416))*exp(-y*1.1))*.62,.0021,w)*step(y,.328)); o = max(o,thin((p.x-.070*abs(sin(y*19.2)))*.6,.0012,w)*step(y,.327)); for(int i=0;i<4;i++){ float f = float(i); o = max(o,1.-smoothstep(-w,w,p.x*1.9+abs(p.y-(.515+.062*f))-(.024-.004*f))); } }
  return o; }
void main(){
  o1 = vec4(0.); if(uClipOn>.5 && vClip.x<0.) discard; float dist = length(vP-uEye); vec3 V = (uEye-vP)/dist, N = normalize(vN), irr = vL.rgb; if(dot(N,V)<0.) N = -N;
  // what is etched into it is clear, and what is behind it is darker
  vec2 q = vUV; float w = .5*(fwidth(q.x)+fwidth(q.y))+.0004, l = etched(q,w), n = texture(uNoise,vec3(q*3.1,.37)).r, m = texture(uNoise,vec3(q*41.,.61)).g; vec3 al = vec3(.70,.725,.68)*(.95+.10*n)*(1.+.05*(m-.5)*smoothstep(3.,.6,dist));
  // which wing is it, and which side of it are they on
  vec2 a = vP.xz-uTurn.xy, b = uEye.xz-uTurn.xy; float me = mod(floor(mod(atan(uFree.x*a.x-uFree.y*a.y,-uFree.y*a.x-uFree.x*a.y)-uWho.x+.7854,6.2832)/1.5708)+.5,4.), hand = 0.; vec3 back = (a.x*b.y-a.y*b.x>0.?uGlow[0]:uGlow[1])*step(length(b),1.2);
  bool who = uWho.z>.002&&abs(me-uWho.y-.5)<.4, left = uLeft.y>.002&&abs(me-uLeft.x-.5)<.4, on = who&&uWho.w>.5;
  if(who){ vec2 f = somebody(q-vec2(uLeft.z,0.)); f.x *= uWho.z; al *= mix(vec3(1.),mix(vec3(.16,.155,.16),on?vec3(.46,.33,.26):vec3(.115,.09,.075),f.y),f.x); back *= 1.-.85*f.x; }
  if(on||left){ vec2 g = hands(q,on?.0035:.007); if(left) al *= mix(vec3(1.),vec3(.80,.81,.80),g.x*(.35+.65*g.y)*uLeft.y); if(on){ hand = g.x*uWho.z; al = mix(al,mix(vec3(.50,.315,.245),vec3(.70,.52,.42),g.y)*(.93+.14*m),hand*.94); } }
  vec3 col = mix(al,vec3(.085,.088,.078),l*.82*(1.-.6*hand))*irr*s2l(vC.rgb)+mix(vec3(.55),vec3(.30),l)*back*(.9+.2*n), h = normalize(V+vec3(0.,.9,0.)); col += irr*(.10*pow(1.-max(dot(N,V),0.),4.)+.05*pow(max(dot(N,h),0.),24.));
  o0 = vec4(enc(mix(col,uFog.rgb,1.-exp(-dist*uFog.a))*uGain),1.); }`;
