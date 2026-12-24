/**
 * Rain, see build/drops.ts for where and game/rain.ts for when. One instance is a cell, and everything else is worked out from the time: which drop from which hole is how far down, and what it looks like while the shutter is open.
 * A drop that falls is a line, and a faint one. A drop that hangs in the air is a small ball of water, with the lamps in the lower half of it.
 */
/** how it rains at this moment */
export interface Rainfall { /** the how manieth drop it is (up to 4096, then from the beginning), how much of the time until the next one is over, how long that is (s), and how irregular they come, 0..1 */ clock: number[]; /** how fast time goes for it. 0: they hang in the air. Below 0: back up */ rate: number; /** x, z, how far around that, and how soft the edge is: three times. There it does not rain. An edge below 0 is an umbrella instead, that far up (m): there they land on it */ dry: number[] }

const HASH = `float hash(ivec2 p){ uvec2 v = uvec2(p+ivec2(65536))*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; return float((v.x>>8u)&65535u)/65535.; }`;
export const VS_RAIN = `precision highp float; precision highp int;
layout(location=0) in vec4 a0; /* the corner of the cell, how high the ceiling is (m) */ layout(location=1) in vec4 a1; /* light */ layout(location=2) in vec4 b0; layout(location=3) in vec4 b1; layout(location=4) in vec4 b2; layout(location=5) in vec4 b3; /* what they land on (m) */
uniform mat4 uVP; uniform vec4 uFree, uDrip, uDry[3]; uniform vec3 uEye, uLook; /* how many pixels a metre is one metre away, how long the shutter is open, 1: what they do where they land */ uniform vec2 uRes, uShift;
out vec2 vQ; flat out vec4 vA; flat out vec4 vL; out vec3 vW;
${HASH}
/* a piece of a line, r pixels wide. No thinner than one of them, but then there is less of it. k: how much of it there is */
void line(vec3 A, vec3 B, float r, float k, int e){
  vec4 pa = uVP*vec4(A,1.), pb = uVP*vec4(B,1.); if(min(pa.w,pb.w)<.12) return; vec2 a = pa.xy/pa.w*uRes*.5, b = pb.xy/pb.w*uRes*.5, d = b-a; float l = length(d); d = l>.01?d/l:vec2(0.,-1.);
  float w = r*uLook.x*2./(pa.w+pb.w), R = max(w,.5), o = R+.7; bool u = (e==1||e==2||e==4), v = (e==2||e==4||e==5); vec2 c = (v?b:a)+vec2(-d.y,d.x)*(u?o:-o)+d*(v?o:-o); vec4 p = v?pb:pa;
  gl_Position = vec4(c/(uRes*.5),p.z/p.w,1.); vQ = vec2(u?o:-o,v?l+o:-o); vA = vec4(l,R,k*min(1.,w/R),w); vW = v?B:A;
}
void main(){
  int v = gl_VertexID, e = v%6, i = (v/6)&15, j = v/96; vec2 c = a0.xy+(vec2(float(i&3),float(i>>2))+.5)*.3+uShift; float low = (i<4?b0:i<8?b1:i<12?b2:b3)[i&3], H = a0.z-low; gl_Position = vec4(2.,2.,2.,1.); vQ = vec2(0.); vA = vec4(0.); vL = a1; vW = vec3(0.); if(H<.35) return;
  float k = 1.; for(int q=0;q<3;q++){ vec4 d = uDry[q]; float e = length(c-d.xy); if(d.z<=0.) continue; if(d.w>0.) k *= smoothstep(d.z,d.z+d.w,e); else if(e<d.z){ low = max(low,-d.w-.22*e*e/(d.z*d.z)); H = a0.z-low; } } if(k<=.01||H<.35) return;
  ivec2 g = ivec2(floor(vec2(uFree.x*c.x-uFree.y*c.y+uFree.z,uFree.y*c.x+uFree.x*c.y+uFree.w)/.3)); g = (g%640+640)%640; float T = sqrt(H/4.905);
  if(uLook.z<.5){ // on its way down
    float n = uDrip.x-float(j), a = (uDrip.y+float(j)-hash(ivec2(g.x+(int(floor(n+.5))&63)*641,g.y))*uDrip.w)*uDrip.z; if(a<0.||a>T) return; float t0 = max(a-uLook.y*.5,0.), t1 = min(a+uLook.y*.5,T);
    vec3 A = vec3(c.x,a0.z-4.905*t0*t0,c.y), B = vec3(c.x,a0.z-4.905*t1*t1,c.y); float r = .0031*sqrt(k); line(A,B,r,min(1.,2.8*2.*r/(2.*r+A.y-B.y)),e); return;
  }
  // and what is left of the last one that has landed: a crown, and what flies out of it
  int m = j&3; float X = uDrip.x+uDrip.y-T/uDrip.z, n = floor(X)-float(j>>2), s = (X-n-hash(ivec2(g.x+(int(floor(n+.5))&63)*641,g.y))*uDrip.w)*uDrip.z; if(s<=0.||s>.24||length(vec3(c.x,low,c.y)-uEye)>15.) return;
  if(m==0){ float q = s/.10; if(q>1.) return; float w = .006+.013*sqrt(q), h = .0155*sin(min(1.,q*1.15)*2.6); vec4 p = uVP*vec4(c.x,low+.002,c.y,1.); if(p.w<.12) return; bool u = (e==1||e==2||e==4), y = (e==2||e==4||e==5); vec2 f = vec2(u?1.:-1.,y?1.:0.); gl_Position = vec4((p.xy/p.w*uRes*.5+vec2(f.x*w,f.y*h*.9-.004)*uLook.x/p.w)/(uRes*.5),p.z/p.w-.0002,1.); vQ = f; vA = vec4(-1.,q,k*(1.-q)*min(1.,h*uLook.x/p.w*.6)*.8,float((g.x*7+g.y)&15)); vW = vec3(c.x,low,c.y); return; }
  float h1 = hash(ivec2(g.x+m*77,g.y+int(n+.5)*3)), h2 = fract(h1*61.7), up = .55+.65*h2, q = min(s,.24); vec2 d = vec2(cos(h1*6.2832),sin(h1*6.2832))*(.22+.42*fract(h1*917.3)); vec3 p = vec3(c.x+d.x*q,low+.004+up*q-4.905*q*q,c.y+d.y*q); if(p.y<low) return; float z = uLook.y*.18; line(p-vec3(d.x,up-9.81*q,d.y)*z,p+vec3(d.x,up-9.81*q,d.y)*z,.0011,k*.8*(1.-s/.24),e);
}`;
export const FS_RAIN = `precision highp float;
in vec2 vQ; flat in vec4 vA; flat in vec4 vL; in vec3 vW; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform vec4 uFog; uniform vec3 uEye; uniform vec2 uFar;
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
void main(){
  float a; vec3 c; o1 = vec4(0.);
  if(vA.x<0.){ /* a crown: thin where one looks through its wall, bright along its edge */ float x = abs(vQ.x), y = vQ.y, w = .5+.42*y, e = abs(x-w), t = .70+.10*sin(vQ.x*7.+vA.w)+.05*sin(vQ.x*17.+vA.w*3.); a = (.20*step(x,w)+.55*exp(-e*e*90.)+.45*exp(-pow((y-t)*5.,2.))*step(x,w))*smoothstep(t+.2,t,y); a = clamp(a,0.,1.)*vA.z*.62; c = vL.rgb*1.05; }
  else { float l = vA.x, y = vQ.y, s = y<0.?length(vQ):y>l?length(vQ-vec2(0.,l)):abs(vQ.x), R = vA.y; a = clamp(R+.5-s,0.,1.)*vA.z; vec2 p = vec2(vQ.x,y-l*.5)/vec2(R,R+l*.5); float b = smoothstep(1.6,3.2,vA.w); /* the lamps are in the lower half of it, and the floor in the upper one */
    c = vL.rgb*mix(.82+.3*exp(-p.x*p.x*5.),(.16+1.15*smoothstep(-.1,.75,p.y))*(1.-.55*smoothstep(.72,1.,length(p)))+2.6*exp(-dot(p-vec2(-.28,-.5),p-vec2(-.28,-.5))*38.),b); }
  float d = length(uEye-vW), f = 1.-exp(-d*uFog.a); a *= 1.-smoothstep(uFar.x,uFar.y,d); /* the view ends for them where it ends for everything else */ if(a<.004) discard; o0 = vec4(enc(mix(c,uFog.rgb,f))*a,a);
}`;

/** nothing moves, and nobody is there */
export const DROUGHT: Rainfall = { clock: [0, 0, 1, 1], rate: 0, dry: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] };
/** numbers per cell */
export const DRIP = 24;
export function rainVao(gl: WebGL2RenderingContext): { vao: WebGLVertexArrayObject; buf: WebGLBuffer } {
  const vao = gl.createVertexArray()!, buf = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < DRIP / 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, DRIP * 4, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); return { vao, buf };
}
