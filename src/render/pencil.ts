/**
 * What has not been coloured in yet. The finished picture is drawn over once more: paper, outlines where the depth of the
 * picture bends, hatching where it is dark, and red where it is red. Where that begins and ends is a matter of the cells
 * (Sheet.raw), so a doorway can lead from a room into a drawing of one.
 *
 * Every stroke lies in the frame that travels along with the player, like all other patterns. Nothing here may know the axes of the room.
 */
export const FS_PENCIL = `precision highp float; precision highp int; precision highp sampler3D; in vec2 vUv; out vec4 o;
uniform sampler2D uTex, uDepth, uRaw; uniform sampler3D uNoise; uniform mat4 uV; uniform vec4 uProj, uFree; uniform vec3 uEye; uniform float uFreeY, uTime, uDist, uFade, uFar, uPond; uniform vec2 uRes;
#define PER(s) (floor((s)*192.+.5)/192.)
/* one over the distance. On anything flat it changes evenly across the screen, whichever way that faces */
float iz(vec2 u){ return (texture(uDepth,u).r*2.-1.+uProj.z)/uProj.w; }
vec3 at(vec2 u){ float z = 1./iz(u); return vec3((u*2.-1.)*uProj.xy*z,z); }
float hash(ivec2 p){ uvec2 v = uvec2(p+ivec2(65536))*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; return float((v.x>>8u)&65535u)/65535.; }
float raw(vec3 p, vec3 n){ vec2 g = (p.xz+n.xz*step(abs(n.y),.5)*.1)/1.2; ivec2 c = ivec2(floor(g)); vec2 f = g-vec2(c); if(c.x<0||c.y<0||c.x>=textureSize(uRaw,0).x||c.y>=textureSize(uRaw,0).y) return 0.; vec4 k = texelFetch(uRaw,c,0); return mix(mix(k.x,k.y,f.x),mix(k.w,k.z,f.x),f.y); }
/* strokes next to each other across a surface. How far apart they are is halved or doubled until it looks right from here, and one that is there stays where it is. dir: whole numbers, so that it all fits together again after 192 m */
float hatch(vec2 q, vec2 dir, int seed, float dark, float wob, float S){
  if(dark<=0.) return 0.; float f = dot(q,dir)+wob, g = dot(q,vec2(-dir.y,dir.x)), w = max(length(vec2(dFdx(f),dFdy(f))),1e-4), L = clamp(log2(w*5.4*S),0.,7.99), k = floor(L), fr = L-k, s = exp2(k), x = f/s, i = floor(x+.5), d = abs(x-i)*s/w;
  int id = int(mod(i*s,6144.))*7+seed; float r = 0., e = 0.; for(int j=0;j<2;j++){ float len = s*float(16<<j), t = g/len+hash(ivec2(id,17)), c = floor(t), u = t-c, a = j==0?1.-fr:fr; r += a*hash(ivec2(id,int(mod(c,6144./len))+31)); e += a*smoothstep(0.,.06,u)*smoothstep(1.,.80,u); }
  float wd = (.35+.95*dark*(.6+.8*r))*S; return (1.-smoothstep(wd-.6*S,wd+.6*S,d))*smoothstep(r*.8,r*.8+.22,dark)*e*(mod(i,2.)>.5?1.-fr:1.)*(.62+.38*r);
}
void main(){
  vec3 c0 = texelFetch(uTex,ivec2(vUv*vec2(textureSize(uTex,0))),0).rgb; o = vec4(c0,1.); vec2 q = vUv-.5; float as = uRes.x/uRes.y, r2 = dot(q*vec2(as,1.),q*vec2(as,1.)); vec2 uv = .5+q*(1.+uDist*(r2-.25*(as*as+1.)));
  vec2 px = 1./vec2(textureSize(uDepth,0)); uv = (floor(uv/px)+.5)*px; float S = max(uRes.y/900.,.6);
  vec3 P = at(uv), a1 = at(uv+vec2(px.x,0.))-P, a2 = P-at(uv-vec2(px.x,0.)), b1 = at(uv+vec2(0.,px.y))-P, b2 = P-at(uv-vec2(0.,px.y)), n = normalize(cross(abs(b1.z)<abs(b2.z)?b1:b2,abs(a1.z)<abs(a2.z)?a1:a2)); if(dot(n,P)>0.) n = -n;
  float dist = length(P); if(dist>uFar*.97) P *= uFar*.97/dist;
  mat3 R = transpose(mat3(uV)); vec3 w = R*vec3(P.xy,-P.z)+uEye, nw = R*vec3(n.xy,-n.z); float m = raw(w,nw); if(m<=0.) return;
  vec3 fp = vec3(uFree.x*w.x-uFree.y*w.z+uFree.z,w.y+uFreeY,uFree.y*w.x+uFree.x*w.z+uFree.w), nf = vec3(uFree.x*nw.x-uFree.y*nw.z,nw.y,uFree.y*nw.x+uFree.x*nw.z), an = abs(nf);
  vec4 nz = texture(uNoise,fp*PER(.302)), ny = texture(uNoise,fp*PER(1.604)+.37); float k = m+(nz.r-.5)*.98+(ny.g-.5)*.36, on = smoothstep(.47,.52,k), pre = smoothstep(.16,.44,k); if(pre<=0.) return;
  // outlines, drawn twice, six times a second
  float T = floor(uTime*6.), ln = 0., h = 2.*uProj.y*px.y;
  for(int i=0;i<2;i++){ vec4 b = texture(uNoise,vec3(vUv*vec2(as,1.)*1.9,fract(T*.381)+.5*float(i))); vec2 wb = floor((b.xy-.5)*(i==0?7.:15.)*S+.5); float e = max(1.,floor(1.15*S+.5)), s = 0.;
    for(int j=0;j<4;j++){ vec2 u = uv+(wb+vec2(j&1,j>>1))*px; float c = iz(u), g = max(abs(iz(u+vec2(e*px.x,0.))+iz(u-vec2(e*px.x,0.))-2.*c),abs(iz(u+vec2(0.,e*px.y))+iz(u-vec2(0.,e*px.y))-2.*c))/(c*e*h); s += smoothstep(.35,1.3,g)*.25; } ln = max(ln,s*(i==0?1.:.5)*(.45+.55*smoothstep(.30,.52,i==0?ny.r:ny.b))); }
  vec4 big = textureLod(uNoise,fp*PER(.0209)+.61,1.); float far = dist+(big.r-.5)*34.+(nz.b-.5)*2.5; ln *= 1.-smoothstep(24.,56.,far);
  // light and dark
  vec3 c1 = textureLod(uTex,vUv,1.6).rgb, c2 = textureLod(uTex,vUv,3.6).rgb; const vec3 Y = vec3(.3,.59,.11); float l0 = dot(c0,Y), l1 = dot(c1,Y), l2 = dot(c2,Y);
  float key = 0.; for(int i=0;i<9;i++) key += dot(textureLod(uTex,vec2(.17+.33*float(i%3),.17+.33*float(i/3)),5.).rgb,Y)/9.; key = clamp(key,.10,.74); // as dark as that is what a pencil has to make do with
  float D = 1.-smoothstep(.16*key,1.42*key,mix(l1,l0,.25)), un = 1.-smoothstep(12.,21.,far); D *= un; float det = smoothstep(.10,.42,(l2-l0)/(l2+.10))*un;
  float red = smoothstep(1.9,2.8,c1.r/max(c1.g,.02))*smoothstep(1.3,2.1,c1.r/max(c1.b,.02))*smoothstep(.07,.18,c1.r); red = max(red,det*smoothstep(1.7,2.6,c0.r/max(c0.g,.02))*smoothstep(1.5,2.2,c0.r/max(c0.b,.02)));
  vec2 s = an.y>max(an.x,an.z)?fp.xz:an.x>an.z?fp.zy:fp.xy; float wob = (nz.g-.5)*9.+(ny.b-.5)*3.; int sd = an.y>max(an.x,an.z)?1:an.x>an.z?2:3;
  float h1 = hatch(s,vec2(256.,192.),sd,D*1.15,wob,S), h2 = hatch(s,vec2(-160.,288.),sd+20,(D-.36)*1.5,wob,S), h3 = hatch(s,vec2(320.,-64.),sd+40,(D-.66)*2.2,wob,S);
  float rp = 0.; if(abs(w.y-uPond)<.025 && nw.y>.8){ // water: lines that never stay where they are
    vec3 g = vec3(fp.xz*PER(.146),T*.011); float v = (textureLod(uNoise,g,.6).r+.55*textureLod(uNoise,g.yxz*vec3(2.,2.,1.3)+.27,.6).g)*8.5, e = abs(fract(v)-.5)/max(fwidth(v),1e-3); rp = (1.-smoothstep(.45*S,1.5*S,e))*smoothstep(.40,.62,textureLod(uNoise,fp*PER(.505)+T*.013,0.).b)*(1.-smoothstep(9.,30.,dist)); }
  float gr = hash(ivec2(gl_FragCoord.xy/S)), g2 = hash(ivec2(gl_FragCoord.xy/(S*2.3))+91), cov = 1.-(1.-h1*.80)*(1.-h2*.80)*(1.-h3*.86); cov = max(max(cov,det*.8),rp*.8); cov = clamp(cov*(.72+.42*gr)+D*D*.20*(.7+.6*g2),0.,1.);
  vec3 paper = vec3(.952,.936,.895)*(.978+.03*gr+.014*g2)*(1.-.13*r2), pen = mix(vec3(.13,.13,.155),vec3(.74,.055,.045),red); paper = mix(paper,paper*vec3(.98,.60,.54),red*.62*un); vec3 page = mix(paper,pen,cov); page = mix(page,mix(vec3(.085,.085,.11),vec3(.36,.02,.02),red*.7),ln*(.70+.30*gr));
  // where the colour ends it has collected, as it does when it dries. The first lines are there before it is
  vec3 c = c0*(1.-.20*smoothstep(.40,.468,k)*(1.-on)); c = mix(c,c*.22,ln*pre*(1.-on)); o = vec4(mix(c,page*uFade,on),1.);
}`;
