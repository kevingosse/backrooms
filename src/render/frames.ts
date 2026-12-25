/**
 * Pictures with a lamp behind them (gen/shaft.ts). What is on them has been taken in the place they hang in, see game/ride.ts and Renderer.shoot: ten in a row, from one camera.
 * It has a program of its own, which is made when the first of these is there. Nobody else has to wait for it.
 */
export const FS_FRAME = `precision highp float; precision highp int; precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec2 vUV; in vec4 vC; in vec4 vL; in vec2 vClip;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler2D uReel; uniform vec3 uEye; uniform vec4 uFog; uniform vec2 uFar; uniform float uGain, uClipOn, uLit; /* is the lamp on? */
vec3 enc(vec3 c){ c = max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }
void main(){
  o1 = vec4(0.); if(uClipOn>.5 && vClip.x<0.) discard; float dist = length(vP-uEye); vec3 V = (uEye-vP)/dist, N = normalize(vN); vec2 c = fract(vUV*vec2(5.,2.)); vec3 r = texture(uReel,vUV).rgb;
  float a = dot(textureLod(uReel,vec2(.5),11.).rgb,vec3(.333)); vec3 e = r/max(1.-max(r.r,max(r.g,r.b)),.01), p = 1.-exp(-e*clamp(.62*(1.-a)/max(a,.004),1.2,12.)); // developed for as long as it takes
  p = mix(vec3(dot(p,vec3(.3,.59,.11))),p,.84); p = mix(p,p*p*(3.-2.*p),.6); // on film everything has a little more contrast, and a little less colour
  vec2 t = (c.yy-vec2(.27,.75))*5.2; float lamp = .74+.30*(exp(-t.x*t.x)+exp(-t.y*t.y))*(1.-.35*pow(abs(c.x-.5)*2.,6.)); // two tubes behind it
  vec3 col = (p*vec3(1.03,1.,.92)*1.35+.012)*lamp*uLit+vL.rgb*(.030+.05*pow(1.-max(dot(N,V),0.),4.)); float f = 1.-exp(-dist*uFog.a)*(1.-smoothstep(uFar.x,uFar.y,dist)); o0 = vec4(enc(mix(col,uFog.rgb,f)*uGain),1.); }`;
