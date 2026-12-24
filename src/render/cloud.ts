/** a cloud that hangs in a room, see world/cloud.ts for what is in the box and game/cloud.ts for what it is up to. One looks through the box in small steps, from where one is, which may be inside it */
import { BOX, LOW, POINTS, RANGE } from '../world/cloud.ts';

const S = `vec3(${BOX.x.toFixed(3)},${BOX.y.toFixed(3)},${BOX.z.toFixed(3)})`;
export const VS_CLOUD = `precision highp float; uniform mat4 uVP; uniform vec4 uAt; uniform vec2 uYaw; out vec3 vP;
void main(){ int b = 1<<gl_VertexID; vec3 q = vec3((0x287a&b)!=0?1.:-1.,(0x02af&b)!=0?1.:.008,(0x31e3&b)!=0?1.:-1.)*${S}; vP = uAt.xyz+vec3(q.x*uYaw.x-q.z*uYaw.y,q.y,q.x*uYaw.y+q.z*uYaw.x); gl_Position = uVP*vec4(vP,1.); }`;
export const FS_CLOUD = `precision highp float; precision highp sampler3D; in vec3 vP; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler3D uNoise, uShape; uniform vec3 uEye, uIrr; uniform vec4 uAt, uFog; uniform vec2 uYaw; uniform float uTime, uGain;
const vec3 S = ${S};
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
float shape(vec3 q){ vec2 s = textureLod(uShape,vec3(q.x/S.x*.5+.5,q.y/S.y,q.z/S.z*.5+.5),0.).rg; return mix(s.r,s.g,uAt.w)*${RANGE.toFixed(2)}+${LOW.toFixed(2)}; }
void main(){
  vec3 w = uEye-uAt.xyz, r = normalize(vP-uEye), q0 = vec3(w.x*uYaw.x+w.z*uYaw.y,w.y,-w.x*uYaw.y+w.z*uYaw.x), rd = vec3(r.x*uYaw.x+r.z*uYaw.y,r.y,-r.x*uYaw.y+r.z*uYaw.x); rd += vec3(lessThan(abs(rd),vec3(1e-4)))*1e-4;
  vec3 a = (vec3(-S.x,0.,-S.z)-q0)/rd, b = (S-q0)/rd, lo = min(a,b), hi = max(a,b); float t0 = max(max(lo.x,max(lo.y,lo.z)),.02), t1 = min(hi.x,min(hi.y,hi.z)); if(t1<=t0) discard;
  const float ds = .042; float t = t0+ds*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), T = 1., C = 0., rough = mix(.30,.098,uAt.w); vec3 go = vec3(.011,-.019,.007)*uTime;
  for(int i=0;i<64;i++){ if(t>t1||T<.012) break; vec3 q = q0+rd*t; float d = shape(q); if(d>rough*.62+.05){ t += max(d-rough*.62,ds); continue; }
    float n = textureLod(uNoise,q*.86+go,0.).r-.5, m = textureLod(uNoise,q*2.3-go*2.1,0.).g-.5, l = textureLod(uNoise,q*5.9+go*3.7,0.).b-.5, f = d+rough*(n*1.10+m*.60+l*.26), e = clamp(.10-f*5.6,0.,1.); e *= e*(3.-2.*e);
    if(e>.004){ float up = shape(q+vec3(.05,.15,-.03))+rough*n*.9, u2 = shape(q+vec3(-.04,.34,.05)), L = mix(1.16,.40,clamp(.40-up*1.7,0.,1.))-.16*clamp(.3-u2*1.4,0.,1.)+m*.16, s = 1.-exp(-e*24.*ds); C += T*s*L; T *= 1.-s; } t += ds; }
  if(T>.995) discard; float A = 1.-T, dist = max(t0,0.); vec3 c = uIrr*(C/A); o0 = vec4(enc(mix(c,uFog.rgb,1.-exp(-dist*uFog.a))*uGain)*A,T); o1 = vec4(0.,0.,0.,T); }`;

export function shapeTex(gl: WebGL2RenderingContext, d: Uint8Array): WebGLTexture {
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + 14); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RG8, POINTS[0], POINTS[1], POINTS[2]); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, POINTS[0], POINTS[1], POINTS[2], gl.RG, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v); return t;
}
