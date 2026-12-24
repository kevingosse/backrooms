/**
 * A ceiling of mirror foil, one sheet on a frame for every cell. In it the hall is there a second time, upside down, and half a sun is a whole one.
 * Who else is to be seen in it is another matter, see game/above.ts. The picture is taken by Renderer.reflect; here it only gets the creases.
 * It has a program of its own, which is made when the first of these halls is there. Nobody else has to wait for it.
 */
/** what the haze makes of the sun, between the eye and p. The middle of the sun lies in the mirror and is its own image, so this is right for what is seen in the mirror as well */
export const GLOW = `uniform vec4 uSun, uHall; /* where its middle is, how brightly the haze shines. From where to where there is any: x, z, x, z */
vec3 glow(vec3 p){ vec3 e = uEye-uSun.xyz, d = p-uEye; float l = length(d); d /= l; vec2 k = vec2(abs(d.x)<1e-5?1e-5:d.x,abs(d.z)<1e-5?1e-5:d.z), a = (uHall.xy-uEye.xz)/k, b = (uHall.zw-uEye.xz)/k, s = vec2(max(0.,max(min(a.x,b.x),min(a.y,b.y))),min(l,min(max(a.x,b.x),max(a.y,b.y))));
  if(s.y<=s.x) return vec3(0.); float m = -dot(e,d), h = sqrt(max(dot(e,e)-m*m,7.)); return uSun.w*vec3(1.,.41,.040)*(atan((s.y-m)/h)-atan((s.x-m)/h))/h; }
`;
export const FS_FOIL = `precision highp float; precision highp int; precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec2 vUV; in vec4 vC; in vec4 vL; in vec2 vClip;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler2D uRefl; uniform sampler3D uNoise; uniform mat4 uVP; uniform vec3 uEye; uniform vec4 uFog, uFree; uniform vec2 uFar, uRes; uniform float uGain, uClipOn;
uniform vec4 uFoil; /* is there a picture for it, and how high above the floor it hangs */
#define PER(s) (floor((s)*192.+.5)/192.)
${GLOW}float hash(ivec2 p){ uvec2 v = uvec2(p+ivec2(65536))*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; return float((v.x>>8u)&65535u)/65535.; }
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
vec3 dec(vec4 r){ vec3 c = r.rgb/max(r.a,.001); return c/max(1.-max(c.r,max(c.g,c.b)),.002); }
void main(){
  o1 = vec4(0.); if(uClipOn>.5 && vClip.x<0.) discard; vec3 d = vP-uEye; float dist = length(d); d /= dist;
  vec2 fp = vec2(uFree.x*vP.x-uFree.y*vP.z+uFree.z,uFree.y*vP.x+uFree.x*vP.z+uFree.w), g = fp/1.2, c = floor(g), q = g-c, w = fwidth(fp), e = min(q,1.-q)*1.2; ivec2 k = ivec2(mod(c,160.));
  // no two sheets hang alike, none of them is flat, and along its edges each of them has creases
  vec3 h = vec3(hash(k),hash(k+ivec2(311,17)),hash(k+ivec2(59,431))); float rim = smoothstep(.34,.02,min(e.x,e.y));
  vec2 t = (h.xy-.5)*.0068+(q-.5)*(.003+.009*h.z*h.z)+(texture(uNoise,vec3(fp*PER(.23),h.z)).rg-.5)*.0060+(texture(uNoise,vec3(fp*PER(.94)+h.xy*7.,.31)).gb-.5)*.0095*rim;
  t = vec2(uFree.x*t.x+uFree.y*t.y,uFree.x*t.y-uFree.y*t.x); vec3 n = normalize(vec3(t.x,-1.,t.y)), v = d-2.*dot(d,n)*n; v.y = -v.y;
  vec3 col; float f = 1.-exp(-dist*uFog.a)*(1.-smoothstep(uFar.x,uFar.y,dist)); vec2 j = (1.-smoothstep(vec2(.0032),.0032+w,e))*min(vec2(1.),.0064/w); float gap = max(j.x,j.y);
  if(uFoil.x>.5 && v.y>.004){
    vec4 s = uVP*vec4(vP+v*min(uFoil.y/v.y,60.),1.); vec2 u = s.xy/max(s.w,.01)*.5+.5, o = .4/uRes, u0 = gl_FragCoord.xy/uRes; col = vec3(0.); for(int i=0;i<4;i++){ vec2 a = o*vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.); vec4 r = textureLod(uRefl,u+a,0.); if(r.a<.5) r = textureLod(uRefl,u0+a,0.); /* where the wall begins there is nothing in the picture any more */ col += .25*(r.a<.5?uFog.rgb*.5:dec(r)); }
    col = mix(uFog.rgb*f+glow(vP),col,.82*(1.-.9*gap));
  } else col = mix(vL.rgb*vec3(.30,.31,.32)*(1.-.8*gap),uFog.rgb,f)+glow(vP);
  o0 = vec4(enc(col*uGain),1.);
}`;
