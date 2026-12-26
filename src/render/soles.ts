/** footprints, see game/soles.ts. One flat piece for each, laid on what has been drawn already: they make it darker and lighter, so nobody has to know what it is lit by */
import { SOLE } from '../game/soles.ts';

export const VS_SOLE = `precision highp float;
layout(location=0) in vec4 a0; /* where, and sine and cosine of the way the toes point */ layout(location=1) in vec4 a1; /* how high the floor is at the corners */
layout(location=2) in vec4 a2; /* bare, on what (0 sand, 1 wet on a floor, 2 sand on a floor, 3 snow, 4 snow on a floor, 5 on a ceiling), how deep, a number */ layout(location=3) in vec4 a3; /* how far out it is, which way the sea is, how far up the water has come since */ layout(location=4) in vec4 a4; /* light, size: below 0 the left one */
uniform mat4 uVP; uniform vec2 uShift; out vec2 vQ; out vec3 vW; out float vD; flat out vec4 vA, vB; flat out vec3 vL; flat out vec2 vY;
void main(){ int i = gl_VertexID; float up = a2.y>4.5?-1.:1.; /* right is left for those whose head points down */ vec2 q = vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)*vec2(.155,.235), o = (vec2(a0.w,a0.z)*q.x*up+vec2(a0.z,-a0.w)*q.y)*abs(a4.w); vW = vec3(a0.x+o.x+uShift.x,a1[i]+.002*up,a0.y+o.y+uShift.y); vD = a3.x+dot(o,a3.yz);
  vQ = vec2(q.x*sign(a4.w),q.y); vA = a2; vB = vec4(a3.x,a3.w,sign(a4.w),0.); vL = a4.rgb; vY = a0.zw; gl_Position = uVP*vec4(vW,1.); }`;

/** the lamps over the snow, and from where their light comes on the floor there: see Renderer.lamps. The tangent of how far it leans */
export const SLANT = `uniform vec4 uBulb[12]; uniform int uBulbs;
vec2 slant(vec3 p, float lum){ vec2 d = vec2(0.); float e = 1e-5; for(int i=0;i<12;i++){ if(i>=uBulbs) break; vec4 l = uBulb[i]; vec2 q = l.xy-p.xz; float r = dot(q,q)+l.z*l.z, k = 1.-r*r/130321.; if(k<=0.) continue; k *= k*l.w*l.z*l.z/(r*r); d += k*q/l.z; e += k; } d *= smoothstep(.30,.85,lum/e)*min(1.,e/max(lum,1e-4))/e; return d/max(1.,length(d)/1.7); }`;

export const FS_SOLE = `precision highp float; precision highp sampler3D;
in vec2 vQ; in vec3 vW; in float vD; flat in vec4 vA, vB; flat in vec3 vL; flat in vec2 vY; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler3D uNoise; uniform vec4 uFree, uShore, uFog; uniform vec3 uEye;
${SLANT}
#define PER(s) (floor((s)*192.+.5)/192.)
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
float smn(float a, float b, float k){ float h = clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float oval(vec2 p, vec2 c, vec2 r){ return (length((p-c)/r)-1.)*min(r.x,r.y); }
/* outlines, below 0 inside, of a right foot. x to the right, y to the toes (m) */
float shoe(vec2 p){ p.x -= .010*sin((p.y+.13)*11.); return smn(smn(oval(p,vec2(0.,.060),vec2(.0475,.084)),oval(p,vec2(0.,-.096),vec2(.036,.046)),.02),oval(p,vec2(.004,-.03),vec2(.030,.085)),.018); }
/* what is under it: bars in front, bars under the heel, nothing in between */
float bars(vec2 p){ float r = abs(p.y+.035)<.022?1.:0., a = p.y>-.02?p.y*62.+p.x*p.x*260.:p.y*70.; return max(r,smoothstep(.30,.42,abs(fract(a)-.5)))*step(shoe(p),-.005); }
float bare(vec2 p){ float d = smn(smn(oval(p,vec2(.004,.05),vec2(.045,.037)),oval(p,vec2(.017,-.02),vec2(.0185,.075)),.025),oval(p,vec2(0.,-.092),vec2(.03,.036)),.02);
  d = min(d,oval(p,vec2(-.030,.106),vec2(.0145,.020))); d = min(d,oval(p,vec2(-.006,.111),vec2(.0095,.013))); d = min(d,oval(p,vec2(.012,.105),vec2(.0085,.0115))); d = min(d,oval(p,vec2(.0275,.095),vec2(.0078,.010))); return min(d,oval(p,vec2(.041,.082),vec2(.0072,.009))); }
/* how high the sand is there. c: how well it holds together, s: how wide the edge is. What is dry runs back into the hole, and nobody can tell the toes any more */
float sand(vec2 p, float c, float s, float n){ float d = vA.x>.5?bare(p):shoe(p); d = mix(oval(p,vec2(0.,-.004),vec2(.054,.138)),d,smoothstep(.2,.55,c))+(n-.5)*.03*(1.-c); float in_ = smoothstep(s*.4,-s,d), q = (d-s*.9)/(s*1.1), h = -in_+exp(-q*q)*mix(.55,.25,c);
  if(vA.x<.5) h += in_*.38*smoothstep(.45,.8,c)*bars(p); return h; }
/* and the snow: it holds together, and one can see to the bottom of it. 0 where nobody has stepped, -1 at the bottom. k: how fresh it is, for new snow falls into it */
float snow(vec2 p, float n, float k){ float d = (vA.x>.5?bare(p):shoe(p))+(n-.5)*.010, w = mix(.022,.007,k), i = smoothstep(w*.35,-w,d); return -i*(1.-.09*k*bars(p))+.14*k*exp(-pow((d-.010)/.007,2.))*smoothstep(.45,.6,n); }
void main(){
  float dist = length(uEye-vW), haze = exp(-dist*uFog.a); vec2 q = vec2(uFree.x*vW.x-uFree.y*vW.z+uFree.z,uFree.y*vW.x+uFree.x*vW.z+uFree.w); o1 = vec4(0.,0.,0.,1.); vec4 n5 = texture(uNoise,vec3(q*PER(3.1),.37));
  if(vA.y<.5){ float a = texture(uNoise,vec3(q*PER(.06),.41)).r-.5, b = texture(uNoise,vec3(q*PER(.31),.77)).g-.5, D = vD+a*1.5+b*.22, c = vB.x>-20.?mix(.5,1.,smoothstep(-.45,.10,uShore.y+D)):.5, s = mix(.026,.006,c), e = s*.35, far = smoothstep(5.,14.,dist); s = mix(s,max(s,.016),far);
    float h = sand(vQ,c,s,n5.r); vec2 g = vec2(sand(vQ+vec2(e,0.),c,s,n5.r),sand(vQ+vec2(0.,e),c,s,n5.r))-h; g *= s/e; g.x *= vB.z; /* from the foot to the room, and from there to what the patterns are measured in */ g = vec2(vY.y,vY.x)*g.x+vec2(vY.x,-vY.y)*g.y; g = vec2(uFree.x*g.x-uFree.y*g.y,uFree.y*g.x+uFree.x*g.y);
    float m = 1.+(h*mix(.34,.36,c)+dot(g,vec2(.55,.35))*mix(.85,.6,c))*vA.z, gone = vB.x>-20.?smoothstep(-.03,.10,vB.y+D):0.; m = mix(clamp(m,.35,1.45),1.,max(gone,1.-haze)); o0 = vec4(0.,0.,0.,m); return; }
  if(vA.y>2.5&&vA.y<3.5){ vec3 V = normalize(uEye-vW); float k = clamp(vA.z,0.,1.), D = .070*vA.z, far = smoothstep(5.,13.,dist), t = 0., n = texture(uNoise,vec3(q*PER(9.),.53)).r, lum = dot(vL,vec3(.3333)); vec2 rt = vec2(vY.y,vY.x), fw = vec2(vY.x,-vY.y), a = -V.xz/max(V.y,.15), s = vec2(dot(a,rt)*vB.z,dot(a,fw)), p = vQ;
    for(int i=1;i<=9;i++){ float u = float(i)/9.*D; if(-snow(p,n,k)*D<=t) break; t = u; p = vQ+s*t; }
    const float e = .0035; float h = snow(p,n,k); vec2 g = vec2(snow(p+vec2(e,0.),n,k)-snow(p-vec2(e,0.),n,k),snow(p+vec2(0.,e),n,k)-snow(p-vec2(0.,e),n,k))*D/(2.*e); vec2 w = rt*g.x*vB.z+fw*g.y, l = slant(vW,lum), m = vec2(dot(l,rt)*vB.z,dot(l,fw));
    /* the side of it that is towards the lamp lies in its own shadow */ float deep = max(-h,0.), c = 0.; for(int i=1;i<=3;i++) c = max(c,smoothstep(-.003,.004,(vA.x>.5?bare(p+m*deep*D*float(i)/3.):shoe(p+m*deep*D*float(i)/3.)))*step(.15,deep)*float(i)/3.);
    float lit = clamp(1.-dot(w,l)*.8,0.,1.9)/sqrt(1.+dot(g,g)*.35), dir = clamp(length(l)*1.6,0.,1.)*.62, f = mix(1.,lit*(1.-c),dir)*mix(1.,mix(.42,.70,1.-k),smoothstep(.1,.85,deep)); f = mix(f,1.-.36*smoothstep(.01,-.02,shoe(vQ))*k,far); f = mix(1.,f,haze);
    /* the picture is written the way enc() says, so what is bright takes more to get dark */ float b = lum*.93; o0 = vec4(enc(vL*vec3(.030,.044,.070)*smoothstep(.2,1.,deep)*k)*haze,clamp(f*(1.+b)/(1.+f*b),0.,1.6)); return; }
  if(vA.y>4.5){ vec4 k = texture(uNoise,vec3(q*PER(11.),.29)); float d = shoe(vQ), w = .0015+fwidth(vQ.y), in_ = smoothstep(w,-w,d+(n5.g-.5)*.006)*(1.-.8*(1.-smoothstep(3.,9.,dist))*bars(vQ)); in_ *= smoothstep(1.02-vA.z*.8,1.12-vA.z*.5,k.r*.45+n5.b*.45+.32)*haze; o0 = vec4(0.,0.,0.,vB.x>.5?1.+1.9*in_:1.-.68*in_); return; }
  if(vA.y>3.5){ vec4 k = texture(uNoise,vec3(q*PER(17.),.61)), k2 = texture(uNoise,vec3(q*PER(5.3),.23)); float d = shoe(vQ), in_ = smoothstep(.004,-.004,d+(n5.g-.5)*.008), a = in_*smoothstep(.74-.42*vA.z,.80-.40*vA.z,k.r*.45+k.g*.25+k2.r*.3+.10*bars(vQ))*(1.-smoothstep(.55,1.,vB.x+k2.g*.35))*haze, wet = in_*smoothstep(.0,.5,vB.x)*(1.-smoothstep(.75,1.,vB.x))*.35*vA.z*haze; o0 = vec4(enc(vL*vec3(.86,.90,.96))*a,(1.-a)*(1.-wet)); return; }
  float d = vA.x>.5?bare(vQ):shoe(vQ), w = .002+fwidth(vQ.y), in_ = smoothstep(w,-w,d+(n5.g-.5)*.006); if(vA.x<.5) in_ *= 1.-.75*(1.-smoothstep(2.,6.,dist))*bars(vQ); if(vA.y<1.5){ in_ *= smoothstep(1.02-vA.z,.98-vA.z*.6,n5.b*.7+n5.r*.3+.12); o0 = vec4(0.,0.,0.,1.-.42*in_*min(1.,vA.z*1.4)*haze); return; }
  /* sand that has come along: grains, and there are fewer every time */ vec4 k = texture(uNoise,vec3(q*PER(23.),.61)); in_ *= smoothstep(.62-.2*vA.z,.70-.2*vA.z,k.r*.6+k.g*.4)*haze; o0 = vec4(enc(vL*vec3(.60,.48,.31))*in_*.9,1.-in_*.9);
}`;

/** what the shader reads: SOLE numbers for each footprint, four at a time */
export function solesVao(gl: WebGL2RenderingContext): { vao: WebGLVertexArrayObject; buf: WebGLBuffer } {
  const vao = gl.createVertexArray()!, buf = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < SOLE / 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, SOLE * 4, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); return { vao, buf };
}
