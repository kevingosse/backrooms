/**
 * Ground glass. What is behind it is there, only one cannot see it very well: the further away from the glass a thing is, the more of it
 * gets lost on the way. Somebody at the other end of the room is a stain, somebody who stands close to it has got a face, and a hand
 * that is laid on it is as sharp as on a photograph. Where one has been, the glass is a little clearer.
 *
 * uRoom: the room behind it. uWho: who is in there, and how much of the view they cover. Both are pictures of what is seen through the
 * glass, and a little past its edge; p is a place on the glass, in metres from its lower left corner.
 */
export const HALO = 0.35; // how far past the edge
export const FS_GROUND = `precision highp float; precision highp int; in vec2 vUv; out vec4 o;
uniform sampler2D uRoom, uWho; uniform vec4 uPane; /* how wide, how high, how much there is past the edge, how far away one is */ uniform vec2 uDeep; /* how far behind it the room is, and somebody */
uniform vec4 uHand[2], uPrint[3]; /* the middle of the palm, how far it is turned, how hard it is pressed: below 0 it is the other hand */ uniform vec3 uLight, uPalm, uSkin, uCloth; /* what falls on them, and on the palm of a hand on the glass, which is on this side nearly */
vec3 dec(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.002); }
float blur(float d){ return .15*d*uPane.w/(uPane.w+d)+.0015; }
vec4 soft(sampler2D s, vec2 p, float r){
  vec2 e = uPane.xy+2.*uPane.z; float lod = max(0.,log2(r*float(textureSize(s,0).x)/e.x*.75)); vec4 c = vec4(0.);
  for(int i=0;i<30;i++){ float a = float(i)*2.3999632; vec4 q = textureLod(s,(p+uPane.z+r*sqrt(-2.*log(1.-(float(i)+.5)/31.))*vec2(cos(a),sin(a)))/e,lod); c += vec4(dec(q.rgb/max(q.a,.001))*q.a,q.a); }
  return c/30.;
}
vec3 behind(vec2 p, float k){ vec4 w = soft(uWho,p,blur(uDeep.y)*k); vec3 c = soft(uRoom,p,blur(uDeep.x)*k).rgb*(1.-w.a)+w.rgb; return mix(c,dec(textureLod(uRoom,vec2(.5),9.).rgb),.17*k); } // some of the light comes from everywhere
float seg(vec2 p, vec2 a, vec2 b){ p -= a; b -= a; return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.)); }
float both(float a, float b, float k){ float h = max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec2 own(vec4 h, vec2 p){ p -= h.xy; float c = cos(h.z), s = sin(h.z); return vec2((c*p.x+s*p.y)*sign(h.w),c*p.y-s*p.x); }
/* a flat hand, seen from the side of the palm. The fingers go up, the thumb is on the right. x: how far it is to its outline, y: how much of it lies on the glass */
void finger(inout vec2 o, vec2 q, vec2 a, vec2 b, float r, float k){
  q -= a; b -= a; float t = clamp(dot(q,b)/dot(b,b),0.,1.), e = length(q-b*t), s = max(exp(-pow((t-.44)/.045,2.)),exp(-pow((t-.735)/.036,2.))), f = r*(t>.735?.66:.54)*(1.-.38*s); // the joints do not touch it, or not as much
  o.x = both(o.x,e-r*(1.+.045*cos((t-.88)*21.)-.10*smoothstep(.82,1.,t)),k); o.y = max(o.y,(1.-smoothstep(f-.0030,f+.0026,e))*(1.-.62*s)*smoothstep(.08,.24,t)*(t<.44?.72:1.));
}
float el(vec2 p, float x, float y, float a, float b, float t){ p -= vec2(x,y); float s = sin(t), c = cos(t); p = vec2(c*p.x+s*p.y,c*p.y-s*p.x)/vec2(a,b); return (length(p)-1.)*min(a,b); }
float line(vec2 q, vec2 c, float r, vec2 a, float w){ q -= c; float f = atan(q.y,q.x); return (1.-smoothstep(w*.2,w*1.5,abs(length(q)-r)))*smoothstep(a.x,a.x+.18,f)*(1.-smoothstep(a.y-.18,a.y,f)); }
vec2 hand(vec2 q){
  vec2 b = vec2(abs(q.x+.001)-mix(.0125,.0245,smoothstep(-.062,.012,q.y)),abs(q.y+.006)-.0275), o = vec2(length(max(b,0.))+min(max(b.x,b.y),0.)-.0190,0.); o.x = both(o.x,el(q,.0225,-.018,.0215,.035,.40),.02);
  finger(o,q,vec2(.027,.032),vec2(.0412,.108),.0089,.013); finger(o,q,vec2(.008,.038),vec2(.0124,.121),.0092,.012); finger(o,q,vec2(-.012,.036),vec2(-.0178,.111),.0088,.012); finger(o,q,vec2(-.030,.024),vec2(-.0462,.083),.0077,.012);
  float t = 0.; { vec2 a = vec2(.026,-.024), e = vec2(.0672,.0205)-a, p = q-a; t = clamp(dot(p,e)/dot(e,e),0.,1.); float l = length(p-e*t); o.x = both(o.x,l-.0112+.0012*smoothstep(.8,1.,t),.024); o.y = max(o.y,(1.-smoothstep(.0040,.0092,length((p-e*1.0)*mat2(.71,-.71,.71,.71)*vec2(1.,.62)))*1.)*.95); }
  float d = both(both(seg(q,vec2(-.028,.022),vec2(.026,.030))-.0104,el(q,.0195,-.022,.0148,.0265,.36),.018),el(q,-.0225,-.018,.0128,.0305,-.10),.018), p = (1.-smoothstep(-.0070,.0056,d))*.97;
  p *= 1.-.30*max(max(line(q,vec2(-.012,.062),.0415,vec2(-2.2,-.72),.0011),line(q,vec2(.004,-.046),.0560,vec2(1.02,2.10),.0011)),line(q,vec2(.046,-.030),.0400,vec2(1.75,3.14),.0013)); // what is in store for them
  o.y = max(o.y,p); return o;
}
void main(){
  vec2 p = vUv*uPane.xy; float m = 0.; for(int i=0;i<3;i++) if(uPrint[i].w!=0.) { vec2 q = own(uPrint[i],p); m = max(m,hand(q).y*abs(uPrint[i].w)*(.82+.18*sin(q.x*210.+2.*sin(q.y*130.))*sin(q.y*170.+2.*sin(q.x*150.+1.)))); }
  vec3 c = behind(p,1.); if(m>.01) c = mix(c,behind(p,.3)*.80,m);
  for(int i=0;i<2;i++){
    vec4 h = uHand[i]; float k = abs(h.w); if(k<.002) continue; vec2 q = own(h,p), g = hand(q); float b = mix(.045,.0030+.0085*smoothstep(-.026,-.052,q.y),k), d = g.x;
    vec2 A = vec2(-.004,-.046), B = vec2(-.040,-.340)-A; float t = clamp(dot(q-A,B)/dot(B,B),0.,1.), w = mix(.011,.060,t)+b, e = length(q-A-B*t)-mix(.026,.046,t); // the arm goes back into the room
    vec3 S = mix(uSkin,vec3(dot(uSkin,vec3(.35))),.12)*uPalm, P = mix(uSkin,vec3(dot(uSkin,vec3(.36))),.30)*uPalm;
    c = mix(c,mix(S*.62,uCloth*uLight,smoothstep(.17,.26,t)),(1.-smoothstep(-w,w,e))*mix(.94,.52,t)*smoothstep(0.,.5,k));
    c = mix(c,S*vec3(.72,.63,.62)*mix(1.,.74,smoothstep(-.010,.001,d)),(1.-smoothstep(-b*1.3,b,d))*smoothstep(0.,.35,k)*.92); // what does not touch it is a little way behind it
    c = mix(c,P*1.16,g.y*smoothstep(.62,1.,k)*.84); // where it is pressed there is no blood in it
  }
  o = vec4(c/(1.+max(c.r,max(c.g,c.b))),1.);
}`;
