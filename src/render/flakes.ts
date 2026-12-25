/**
 * Snow, on its way down. One instance is a cell, with the same numbers as for the rain (render/rain.ts, build/drops.ts): sixteen columns of air, and what is at the bottom of each of them. Everything else is a matter of time.
 * A flake is a small soft light spot. Each of them has its own way of coming down, and takes another one the next time.
 */
export const VS_FLAKE = `precision highp float; precision highp int;
layout(location=0) in vec4 a0; /* the corner of the cell, how high the ceiling is (m) */ layout(location=1) in vec4 a1; /* light */ layout(location=2) in vec4 b0; layout(location=3) in vec4 b1; layout(location=4) in vec4 b2; layout(location=5) in vec4 b3; /* what they land on (m) */
uniform mat4 uVP; uniform vec4 uFree; uniform vec3 uEye, uFall; /* the time, how many pixels a metre is one metre away, how thick it falls */ uniform vec2 uRes, uShift;
out vec2 vQ; flat out vec4 vL; out vec3 vW;
float hash(ivec2 p){ uvec2 v = uvec2(p+ivec2(65536))*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; return float((v.x>>8u)&65535u)/65535.; }
void main(){
  int v = gl_VertexID, e = v%6, i = (v/6)&15, j = v/96; vec2 c = a0.xy+(vec2(float(i&3),float(i>>2))+.5)*.3+uShift; float low = (i<4?b0:i<8?b1:i<12?b2:b3)[i&3]; gl_Position = vec4(2.,2.,2.,1.); vQ = vec2(0.); vL = a1; vW = vec3(0.);
  ivec2 g = ivec2(floor(vec2(uFree.x*c.x-uFree.y*c.y+uFree.z,uFree.y*c.x+uFree.x*c.y+uFree.w)/.3)); g = (g%640+640)%640; g.x += 641*j; float h1 = hash(g), h2 = hash(g+ivec2(7001,13)), h3 = hash(g+ivec2(11003,29)); if(h3>uFall.z) return;
  float P = 6.6, sp = .62+.5*h2, t = uFall.x*sp/P+h1, n = floor(t), y = P*(1.-fract(t)); if(y>a0.z-.02||y<low+.004) return; int m = int(n)&255; float k1 = hash(g+ivec2(m*37,m*61)), k2 = hash(g+ivec2(m*83+5,m*19)), s = P-y;
  vec2 o = (vec2(k1,k2)-.5)*.3+vec2(sin(s*(1.7+1.1*k2)+k1*6.28),cos(s*(1.4+1.3*k1)+k2*6.28))*(.05+.07*h3)+vec2(sin(s*.61+h1*6.28),cos(s*.47+h2*6.28))*.10; vec3 p = vec3(c.x+uFree.x*o.x+uFree.y*o.y,y,c.y+uFree.x*o.y-uFree.y*o.x);
  vec4 q = uVP*vec4(p,1.); if(q.w<.16) return; float r = .0030+.0042*fract(h1*37.7)*(.4+k2), w = r*uFall.y/q.w, R = max(w,.62), d = length(p-uEye); bool a = (e==1||e==2||e==4), b = (e==2||e==4||e==5); vec2 f = vec2(a?1.:-1.,b?1.:-1.);
  gl_Position = vec4(q.xy+f*(R+.5)*2./uRes*q.w,q.zw); vQ = f*(R+.5)/R; vL = vec4(a1.rgb*mix(1.15,.22,smoothstep(3.45,3.85,y)),min(1.,w*w/(R*R))*smoothstep(.16,.5,q.w)*smoothstep(0.,.9,a0.z-y)*(1.-smoothstep(19.,27.,d))); vW = p;
}`;
export const FS_FLAKE = `precision highp float;
in vec2 vQ; flat in vec4 vL; in vec3 vW; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform vec4 uFog; uniform vec3 uEye; uniform vec2 uFar;
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
void main(){ o1 = vec4(0.); float d = length(uEye-vW), a = vL.a*smoothstep(1.,.25,length(vQ))*(1.-smoothstep(uFar.x,uFar.y,d)); if(a<.004) discard; /* it adds light to what is behind it, and hardly takes any away: one that is in the dark is no black spot */ o0 = vec4(enc(mix(vL.rgb*.92,uFog.rgb,1.-exp(-d*uFog.a)))*a,a*.35); }`;
