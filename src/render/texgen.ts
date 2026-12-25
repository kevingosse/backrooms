/**
 * Material synthesis. Every surface in the game comes from this shader: it writes tileable albedo, height
 * and roughness for each layer, a second pass turns height into normals + cavity. All patterns have a
 * period that divides 1.2 m, the lattice pitch, so that any two aligned walls carry identical wallpaper.
 */
import { LAYERS } from '../world/mats.ts';
import { FSQ, GL, Prog, makeTex } from './gl.ts';

const NOISE = `
uint hs(uvec2 v){ v = v*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; return v.x; }
float h1(vec2 p, float s){ return float(hs(uvec2(ivec2(p)+ivec2(4096)) + uvec2(uint(s)*7919u, uint(s)*104729u)))/4294967295.; }
vec2 h2(vec2 p, float s){ return vec2(h1(p,s), h1(p,s+57.)); }
vec3 h3(vec2 p, float s){ return vec3(h1(p,s), h1(p,s+57.), h1(p,s+113.)); }
vec2 md(vec2 p, vec2 n){ return p - n*floor(p/n); }
// gradient noise with period n (n cells across the tile), result about -.7...7
float gn(vec2 uv, vec2 n, float s){
  vec2 p = uv*n, i = floor(p), f = p-i, u = f*f*f*(f*(f*6.-15.)+10.);
  float r=0.; vec4 g;
  for(int k=0;k<4;k++){ vec2 o = vec2(k&1,k>>1); float a = h1(md(i+o,n),s)*6.2831853; g[k] = dot(vec2(cos(a),sin(a)), f-o); }
  return mix(mix(g.x,g.y,u.x),mix(g.z,g.w,u.x),u.y);
}
float fbm(vec2 uv, vec2 n, int oct, float s){ float a=.5, r=0.; for(int i=0;i<oct;i++){ r += a*gn(uv,n,s+float(i)*17.); n*=2.; a*=.5; } return r; }
// worley: x=F1 y=F2 z=cell random
vec3 wo(vec2 uv, vec2 n, float s){
  vec2 p = uv*n, i = floor(p), f = p-i; vec3 r = vec3(9.,9.,0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y), c=md(i+o,n); vec2 q=o+.15+.7*h2(c,s)-f; float d=length(q);
    if(d<r.x){ r.y=r.x; r.x=d; r.z=h1(c,s+31.); } else if(d<r.y) r.y=d; }
  return r;
}
float ln(float d, float w, float aa){ return 1.-smoothstep(w-aa, w+aa, abs(d)); }
`;

/** one small program per layer: D3D's compiler takes minutes over a single branching one */
const LAYER_SRC: string[] = [
  /* 0 */ `// level-0 wallpaper: pinstripes, a wide band, a column of chevrons, all barely there
    float fx = fract(uv.x*4.), grain = fbm(uv,vec2(90.),3,1.), fib = gn(uv,vec2(300.,60.),2.);
    float band = smoothstep(.02,.03,fx)*(1.-smoothstep(.47,.48,fx));
    float lines = ln(fx-.07,.006,.004)+ln(fx-.095,.0035,.004)+ln(fx-.43,.006,.004)+ln(fx-.405,.0035,.004);
    float yy = fract(uv.y*12.), dx = abs(fx-.25);
    float chev = ln(yy-.25-dx*2.2, .10, .03)*(1.-smoothstep(.085,.095,dx));
    float chev2 = ln(yy-.55-dx*2.2, .045, .03)*(1.-smoothstep(.055,.065,dx));
    float pin = .5+.5*sin(fx*6.2831853*24.); pin *= 1.-band;
    float ink = band*.05 + lines*.17 + chev*.16 + chev2*.13 + pin*.045;
    ink *= .8+.5*fbm(uv,vec2(14.),3,5.)+.35*grain;
    c *= (1.05-ink) * (1.+grain*.09+fib*.05); c *= mix(vec3(1.), vec3(1.0,.965,.86), clamp(ink*3.,0.,1.));
    h = -ink*.55 + grain*.10 + fib*.05; r = .82-.1*ink;`,
  /* 1 */ `// loop-pile carpet
    vec3 w = wo(uv,vec2(210.),3.), w2 = wo(uv,vec2(97.),9.); float f = fbm(uv,vec2(12.),4,4.), g = gn(uv,vec2(420.,420.),6.);
    float dome = 1.-smoothstep(.0,.75,w.x);
    float v = .62+.55*dome; v *= .82+.36*w.z; v *= 1.+f*.32+g*.22; v *= .93+.14*w2.z;
    c = vec3(.5)*v; c *= mix(vec3(1.05,1.,.9), vec3(.93,1.,1.08), w.z*.8); h = dome*1.7+f*1.2; r = 1.;`,
  /* 2 */ `// mineral fibre ceiling tile in a T-bar grid
    vec2 q = uv*2., f = fract(q), id = floor(q); vec2 e2 = min(f,1.-f)*600.; float e = min(e2.x,e2.y); // mm
    float bar = 1.-smoothstep(11.,12.,e);
    float t = smoothstep(12.5,17.,e);
    vec3 w = wo(uv,vec2(150.),2.), wb = wo(uv,vec2(64.),12.);
    float pin = (1.-smoothstep(.10,.22,w.x))*step(.45,w.z);
    float worm = (1.-smoothstep(.02,.075,abs(fbm(uv+.013*vec2(gn(uv,vec2(30.),1.)),vec2(44.,30.),2,8.))))*smoothstep(.0,.25,gn(uv,vec2(26.),21.));
    float g = fbm(uv,vec2(180.),3,14.);
    float hole = max(pin*.8,worm*.75)*t;
    c = vec3(.5)*(1.05+.03*(h1(id,3.)-.5)+g*.05)*(1.-hole*.5);
    c = mix(c, vec3(.56), bar); c *= 1.-.55*(smoothstep(10.5,12.5,e)*(1.-smoothstep(12.5,16.,e)));
    h = bar*5. + t*1.5 - hole*1.8 + g*.15*t; r = mix(.95,.45,bar);`,
  /* 3 */ `// rolled paint
    float a = fbm(uv,vec2(150.),2,3.), b = fbm(uv,vec2(9.),4,8.);
    c *= 1.+a*.03+b*.05; h = a*.22+b*.12; r = .62+a*.1;`,
  /* 4 */ `// concrete
    float a = fbm(uv,vec2(3.),6,2.), b = fbm(uv+vec2(a*.05),vec2(18.),5,7.); vec3 w = wo(uv,vec2(46.),5.);
    float pore = (1.-smoothstep(.06,.16,w.x))*step(.72,w.z);
    vec3 cr = wo(uv+.03*vec2(gn(uv,vec2(12.),4.),gn(uv,vec2(12.),6.)),vec2(3.),11.); float crack = (1.-smoothstep(.0,.012,cr.y-cr.x))*smoothstep(.12,.36,gn(uv,vec2(4.),19.));
    c = vec3(.5)*(1.+a*.4+b*.28); c *= 1.-pore*.5-crack*.34; c *= mix(vec3(1.03,1.,.95),vec3(.96,1.,1.03),smoothstep(-.3,.3,a));
    h = b*.8+a*1.2-pore*1.6-crack*1.8; r = .8-.35*smoothstep(-.1,.4,a);`,
  /* 5 */ `// 10 cm glazed tile
    vec2 q = uv*12., f = fract(q), id = floor(q); vec2 e2 = min(f,1.-f)*100.; float e = min(e2.x,e2.y), g = 1.-smoothstep(1.1,1.9,e);
    vec3 k = h3(id,4.); float dirt = fbm(uv,vec2(5.),4,3.);
    c = vec3(.5)*(1.045+.07*(k.x-.5)); c *= mix(vec3(1.),vec3(.97,1.,1.015),k.y);
    c = mix(c, vec3(.415,.425,.415)*(1.+dirt*.3), g);
    h = (1.-g)*(1.1*smoothstep(1.5,5.,e) + ((f.x-.5)*(k.y-.5)+(f.y-.5)*(k.z-.5))*1.1); r = mix(.12+.08*k.z,.9,g);`,
  /* 6 */ `// office carpet tiles, quarter-turned
    vec2 q = uv*2., f = fract(q), id = floor(q); bool turn = mod(id.x+id.y,2.)>.5; vec2 d = turn ? uv.yx : uv;
    float rib = .5+.5*sin(d.x*6.2831853*170.+1.4*gn(uv,vec2(80.),2.)); float n = gn(turn?uv.yx:uv,vec2(340.,70.),turn?5.:6.), m = fbm(uv,vec2(36.),3,9.);
    vec3 w = wo(uv,vec2(260.),4.); vec2 e2 = min(f,1.-f)*600.; float e = min(e2.x,e2.y);
    float v = .78+.3*rib+n*.3+(w.z-.5)*.35+m*.25; v *= turn?1.03:.97; v *= 1.-.3*(1.-smoothstep(.6,2.,e));
    c = vec3(.5)*v; c *= mix(vec3(1.),vec3(1.12,1.02,.85),step(.93,w.z)*.8); h = rib*.9+w.x*.5-(1.-smoothstep(.5,2.5,e))*1.2; r = 1.;`,
  /* 7 */ `// wood: planks / veneer
    bool pl = uLayer==7; float id = pl?floor(uv.x*8.):0., fx = pl?fract(uv.x*8.):uv.x; float off = h1(vec2(id,0.),3.); vec2 q = uv; q.y = fract(uv.y+off);
    float seg = pl?floor(q.y*2.):0.; vec3 k = h3(vec2(id,seg),6.);
    vec2 g = vec2(uv.x, uv.y);
    float wav = fbm(g+k.xy*step(.5,float(pl)),vec2(8.,2.),4,4.), fine = fbm(g+vec2(wav*.02,0.),vec2(180.,5.),3,2.), ring = sin((g.x*(pl?46.:34.)*6.2831853/ (1.) *.32)*1.+wav*13.+k.z*20.);
    ring = sin(wav*26.+k.z*20.+gn(g,vec2(14.,1.),3.)*7.);
    vec3 a = vec3(.44,.255,.13), b = vec3(.27,.135,.062); c = mix(a,b,clamp(.45+.28*ring+fine*.9,0.,1.)); c *= 1.+(k.x-.5)*(pl?.4:0.);
    float pore = smoothstep(.12,.35,gn(g,vec2(260.,12.),9.)); c *= 1.-pore*.25; h = -pore*.12+fine*.1; r = .5;
    if(pl){ float e = min(min(fx,1.-fx)*150., min(fract(q.y*2.),1.-fract(q.y*2.))*600.); float s = 1.-smoothstep(.5,1.6,e); c *= 1.-.7*s; h -= s*1.3; }`,
  /* 8 */ `// wood: planks / veneer
    bool pl = uLayer==7; float id = pl?floor(uv.x*8.):0., fx = pl?fract(uv.x*8.):uv.x; float off = h1(vec2(id,0.),3.); vec2 q = uv; q.y = fract(uv.y+off);
    float seg = pl?floor(q.y*2.):0.; vec3 k = h3(vec2(id,seg),6.);
    vec2 g = vec2(uv.x, uv.y);
    float wav = fbm(g+k.xy*step(.5,float(pl)),vec2(8.,2.),4,4.), fine = fbm(g+vec2(wav*.02,0.),vec2(180.,5.),3,2.), ring = sin((g.x*(pl?46.:34.)*6.2831853/ (1.) *.32)*1.+wav*13.+k.z*20.);
    ring = sin(wav*26.+k.z*20.+gn(g,vec2(14.,1.),3.)*7.);
    vec3 a = vec3(.44,.255,.13), b = vec3(.27,.135,.062); c = mix(a,b,clamp(.45+.28*ring+fine*.9,0.,1.)); c *= 1.+(k.x-.5)*(pl?.4:0.);
    float pore = smoothstep(.12,.35,gn(g,vec2(260.,12.),9.)); c *= 1.-pore*.25; h = -pore*.12+fine*.1; r = .5;
    if(pl){ float e = min(min(fx,1.-fx)*150., min(fract(q.y*2.),1.-fract(q.y*2.))*600.); float s = 1.-smoothstep(.5,1.6,e); c *= 1.-.7*s; h -= s*1.3; }`,
  /* 9 */ `// hotel carpet
    vec2 q = uv*2.; vec2 f = fract(q)-.5, f2 = fract(q+.5)-.5; float d1 = length(f), d2 = length(f2), a1 = atan(f.y,f.x), a2 = atan(f2.y,f2.x);
    vec3 red = vec3(.24,.035,.035), gold = vec3(.52,.34,.12), teal = vec3(.03,.085,.09), cream = vec3(.6,.48,.3);
    c = red; float p1 = .30+.055*cos(a1*8.), p2 = .26+.07*cos(a2*4.);
    c = mix(c,teal,1.-smoothstep(p1,p1+.006,d1)); c = mix(c,gold,ln(d1-p1,.012,.004)); c = mix(c,red*1.3,1.-smoothstep(.17+.05*cos(a1*4.),.176+.05*cos(a1*4.),d1));
    c = mix(c,gold,ln(d1-.17-.05*cos(a1*4.),.008,.004)); c = mix(c,cream,1.-smoothstep(.045,.05,d1)); c = mix(c,red*.4,1.-smoothstep(.022,.026,d1));
    c = mix(c,gold*.8,ln(d2-p2,.009,.004)); c = mix(c,teal*1.2,(1.-smoothstep(p2-.05,p2-.044,d2))*step(d2,.3)); c = mix(c,gold,(1.-smoothstep(.06+.03*cos(a2*8.),.066+.03*cos(a2*8.),d2)));
    vec2 dg = abs(fract(q*4.)-.5); c = mix(c,gold*.7,(1.-smoothstep(.05,.09,dg.x+dg.y))*step(.36,d1)*step(.33,d2)*.7);
    vec3 w = wo(uv,vec2(230.),3.); float n = fbm(uv,vec2(30.),3,2.); float dome = 1.-smoothstep(0.,.75,w.x); c *= (.7+.45*dome)*(.86+.28*w.z)*(1.+n*.3); h = dome*1.3; r = 1.;`,
  /* 10 */ `// damask
    vec2 q = uv*vec2(3.,2.); float col = floor(q.x); q.y += .5*mod(floor(uv.x*3.),2.)*0.; 
    vec2 f = fract(q)-.5; f.x = abs(f.x); vec2 g = fract(q+.5)-.5; g.x = abs(g.x);
    #define PET(v,k) ( length((v)*vec2(1.25,.8)) - (.20+.055*cos(atan((v).y,(v).x)*k)+.03*sin((v).y*26.)) )
    float a = PET(f,6.), b = PET(g,5.); float s1 = 1.-smoothstep(-.004,.006,a), s2 = 1.-smoothstep(-.004,.006,b);
    float in1 = ln(a+.05,.010,.006)+ln(a+.095,.012,.006)+(1.-smoothstep(.02,.03,length(f-vec2(0.,.02)))), in2 = ln(b+.055,.010,.006)+(1.-smoothstep(.03,.04,length(g)));
    float og = ln(abs(f.x)-.25-.17*cos(f.y*6.2831853),.012,.006);
    float ink = clamp(s1*(1.-clamp(in1,0.,1.))+s2*(1.-clamp(in2,0.,1.))+og*.8,0.,1.);
    float gr = fbm(uv,vec2(110.),3,3.), th = .5+.5*sin(uv.x*6.2831853*300.);
    c = vec3(.5)*(1.04-ink*.17+gr*.08+th*.02); h = ink*.35+gr*.1; r = .85-.3*ink;`,
  /* 11 */ `// 30 cm vinyl composition tile, two tones
    vec2 q = uv*4., f = fract(q), id = floor(q); float ck = mod(id.x+id.y,2.); vec2 e2 = min(f,1.-f)*300.; float e = min(e2.x,e2.y);
    vec3 w = wo(uv,vec2(130.,130.),2.), w2 = wo(uv,vec2(60.),7.); float v = ck>.5?1.16:.74; float ch = (1.-smoothstep(.12,.3,w.x))*step(.6,w.z), ch2 = (1.-smoothstep(.1,.26,w2.x))*step(.7,w2.z);
    v += ch*.13-ch2*.12+(h1(id,5.)-.5)*.06+fbm(uv,vec2(20.),4,3.)*.10; c = vec3(.5)*v; c *= 1.-.45*(1.-smoothstep(.3,1.1,e)); h = -(1.-smoothstep(.3,1.3,e))*.5; r = .3+.25*smoothstep(-.2,.3,fbm(uv,vec2(4.),4,9.));`,
  /* 12 */ `// woven fabric
    vec2 q = uv*vec2(150.); float a = abs(sin(q.x*3.14159)), b = abs(sin(q.y*3.14159)); float o = mod(floor(q.x)+floor(q.y),2.); float t = o>.5?a:b; float n = fbm(uv,vec2(60.),3,2.);
    c = vec3(.5)*(.72+.42*t+n*.3+(h1(floor(q),2.)-.5)*.16); h = t*.6; r = .95;`,
  /* 13 */ `// painted metal
    float a = fbm(uv,vec2(200.),2,3.), s = gn(uv,vec2(3.,500.),7.), b = fbm(uv,vec2(6.),4,2.); vec3 w = wo(uv,vec2(9.),4.); float chip = (1.-smoothstep(.03,.07,w.x+.05*gn(uv,vec2(70.),3.)))*step(.8,w.z);
    c = vec3(.5)*(1.+a*.03+b*.07+s*.03); c = mix(c,vec3(.2,.15,.11),chip*.8); h = a*.06-chip*.3; r = .32+.2*b+chip*.4;`,
  /* 14 */ `// plastic turf
    float v = 0.; vec3 cc = vec3(.03,.085,.02); float best = -1.;
    for(int i=0;i<4;i++){ float s = float(i)*13.; vec3 w = wo(uv+vec2(gn(uv,vec2(20.),s)*.01,0.),vec2(190.,60.),s+2.); float b = (1.-w.x)*(.5+.5*w.z); if(b>best){ best=b; cc = mix(vec3(.035,.11,.02),vec3(.12,.24,.05),w.z); } }
    c = cc*(.45+.95*best)*(1.+fbm(uv,vec2(6.),4,3.)*.6); h = best*3.; r = .9;`,
  /* 15 */ `// brick, running bond
    vec2 q = uv*vec2(6.,18.); q.x += .5*mod(floor(q.y),2.); vec2 id = vec2(mod(floor(q.x),6.),floor(q.y)), f = fract(q); vec2 e2 = min(f,1.-f)*vec2(200.,66.67); float n = fbm(uv,vec2(40.),4,3.); float e = min(e2.x,e2.y)+n*3.;
    float m = 1.-smoothstep(4.2,6.5,e); vec3 k = h3(id,5.); c = mix(vec3(.30,.105,.066),vec3(.36,.17,.10),k.x)*(.72+.55*k.y); c *= 1.+n*.7; c = mix(c,vec3(.36,.34,.31)*(1.+n*.4),m);
    h = (1.-m)*(3.2+n*2.5)+m*n*1.; r = .92;`,
  /* 16 */ `// clapboard siding
    float q = uv.y*8., f = fract(q); float n = fbm(uv,vec2(4.,60.),4,2.); float lap = smoothstep(0.,.035,f); c = vec3(.5)*(1.04+n*.09); c *= mix(.35,1.,smoothstep(.0,.06,f)); c *= 1.-.12*smoothstep(.9,1.,f); h = (1.-f)*11.*lap+n*.25; r = .6;`,
  /* 17 */ `// stucco / popcorn
    vec3 w = wo(uv,vec2(95.),3.), w2 = wo(uv,vec2(47.),8.); float n = fbm(uv,vec2(8.),4,5.); float d = (1.-smoothstep(.05,.6,w.x))*(.4+.6*w.z)+(1.-smoothstep(.05,.55,w2.x))*w2.z*.9; c = vec3(.5)*(.93+.10*d+n*.07); h = d*1.5; r = .95;`,
  /* 18 */ `// nursery sky
    vec3 sky = mix(vec3(.30,.56,.72),vec3(.40,.66,.78),uv.y); c = sky; float cl = 0.;
    for(int i=0;i<5;i++){ vec2 ce = h2(vec2(i,1.),3.); for(int k=0;k<6;k++){ vec2 o = vec2(float(k)-2.5,0.)*.034; o.y += .022*(1.-abs(float(k)-2.5)/3.)+.01*h1(vec2(i,k),5.); vec2 d = fract(uv-ce-o+.5)-.5; d.y *= 1.15; cl = max(cl,1.-smoothstep(.027,.030,length(d)-.012*h1(vec2(k,i),8.))); } }
    c = mix(c,vec3(.86,.87,.86),cl); vec2 q = uv*8., id = floor(q); vec2 f = fract(q)-.5-.3*(h2(id,9.)-.5); float a = atan(f.y,f.x), st = length(f)-.10*(.72+.28*cos(a*5.)); if(h1(id,12.)>.62) c = mix(c,mix(vec3(.85,.66,.18),vec3(.8,.35,.3),step(.5,h1(id,14.))),(1.-cl)*(1.-smoothstep(0.,.02,st)));
    float n = fbm(uv,vec2(60.),3,2.); c *= 1.+n*.08; h = n*.1; r = .8;`,
  /* 19 */ `// terrazzo
    vec3 w = wo(uv,vec2(58.),3.), w2 = wo(uv,vec2(110.),6.); c = vec3(.5)*(1.02+.1*fbm(uv,vec2(20.),4,2.)); vec3 k = mix(vec3(.62,.58,.5),vec3(.16,.14,.13),step(.55,fract(w.z*7.))); k = mix(k,vec3(.42,.2,.14),step(.86,fract(w.z*13.)));
    c = mix(c,k,(1.-smoothstep(.26,.31,w.x))*step(.35,w.z)); c = mix(c,vec3(.3),(1.-smoothstep(.2,.26,w2.x))*step(.6,w2.z)*.7); vec2 e = min(uv,1.-uv)*1200.; float s = 1.-smoothstep(2.,3.,min(e.x,e.y)); c = mix(c,vec3(.45,.36,.2),s); r = .2; h = s*.2;`,
  /* 20 */ `// fur
    float a = fbm(uv,vec2(5.),3,4.); vec2 q = uv+vec2(a*.05,a*.03); float s = gn(q,vec2(300.,36.),2.)+.6*gn(q+.3,vec2(170.,22.),5.)+.5*gn(q,vec2(520.,60.),8.); c = vec3(.5)*(1.+s*.62+a*.3); h = s*1.6; r = .95;`,
  /* 21 */ `// regency stripe
    float fx = fract(uv.x*6.), b = smoothstep(0.,.012,fx)*(1.-smoothstep(.5,.512,fx)), g = fbm(uv,vec2(90.),3,1.); float l = ln(fx-.54,.008,.004)+ln(fx-.96,.008,.004)+ln(fx-.25,.006,.005)*.7; float th = .5+.5*sin(uv.y*6.2831853*260.);
    float ink = b*.09+l*.11; c = vec3(.5)*(1.06-ink+g*.08+th*.015*b); h = b*.12+g*.1; r = .8-.25*b;`,
  /* 22 */ `// 60 cm polished tile
    vec2 q = uv*2., f = fract(q), id = floor(q); vec2 e2 = min(f,1.-f)*600.; float e = min(e2.x,e2.y), g = 1.-smoothstep(1.5,2.4,e); vec3 k = h3(id,4.); vec2 v = uv+k.xy; float a = fbm(uv+k.x*.0,vec2(4.),6,3.+id.x*5.+id.y*11.), vein = 1.-smoothstep(0.,.05,abs(a+.05*k.z));
    c = vec3(.5)*(1.03+a*.22+(k.x-.5)*.06-vein*.10); c = mix(c,vec3(.25),g); h = (1.-g)*.8; r = mix(.16,.9,g);`,
  /* 23 */ `// foliage: small leaves in five layers, the lower ones in the shade
    vec3 cc = vec3(.012,.026,.010); float top = 0.;
    for(int i=0;i<5;i++){ float s = float(i)*11.+3., lv = (float(i)+1.)/5.; vec2 n = vec2(46.,46.); vec2 p = uv*n+vec2(h1(vec2(i,3.),2.),h1(vec2(i,5.),2.)), g = floor(p), f = p-g;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o = vec2(x,y), k = md(g+o,n); vec3 q = h3(k,s); vec2 d = f-o-.15-.7*q.xy; float a = q.z*6.2831853; d = vec2(cos(a)*d.x+sin(a)*d.y,-sin(a)*d.x+cos(a)*d.y); float e = length(d*vec2(1.,1.75+.5*q.x)); if(e<.62 && h1(k,s+7.)>.18){ float rib = 1.-smoothstep(.0,.05,abs(d.y)), sh = (1.-e/.62); vec3 lc = mix(vec3(.030,.082,.022),vec3(.105,.205,.050),h1(k,s+9.)); cc = lc*(.30+.70*lv)*(.72+.45*sh+.25*d.y)*(1.+.18*rib); top = lv*2.2+sh*.8; } } }
    c = cc*(1.+fbm(uv,vec2(5.),4,3.)*.5); h = top; r = .55;`,
  /* 24 */ `// 5 cm mosaic
    vec2 q = uv*24., f = fract(q), id = floor(q); vec2 e2 = min(f,1.-f)*50.; float e = min(e2.x,e2.y), g = 1.-smoothstep(1.0,1.9,e); vec3 k = h3(id,4.);
    c = vec3(.5)*(1.03+.085*(k.x-.5)); c *= mix(vec3(1.01,1.,.985),vec3(.975,1.,1.015),k.y); c = mix(c,vec3(.43,.44,.43),g);
    h = (1.-g)*(.6*smoothstep(1.2,4.,e)+((f.x-.5)*(k.y-.5)+(f.y-.5)*(k.z-.5))*.5); r = mix(.15+.1*k.z,.9,g);`,
  /* 25 */ `// 15 cm glazed tile, fired by hand: no two of them the same colour or quite flat
    vec2 q = uv*8., f = fract(q), id = floor(q); vec2 e2 = min(f,1.-f)*150.; float e = min(e2.x,e2.y), g = 1.-smoothstep(1.0,1.8,e); vec3 k = h3(id,4.); float n = fbm(uv+k.xy,vec2(22.),3,3.), cr = fbm(uv+k.yz,vec2(7.),4,9.);
    c = vec3(.5)*(1.+.17*(k.x-.5)+cr*.16+n*.05); c *= mix(vec3(1.02,1.,.97),vec3(.98,1.,1.025),k.y); c *= 1.-.16*(1.-smoothstep(2.,9.,e)); c = mix(c,vec3(.40),g);
    h = (1.-g)*(1.6*smoothstep(1.,9.,e)+n*.22+((f.x-.5)*(k.y-.5)+(f.y-.5)*(k.z-.5))*1.5); r = mix(.08+.06*k.z,.9,g);`,
  /* 26 */ `// a sky as it is sold by the square metre: always the same few clouds
    vec2 w = vec2(fbm(uv,vec2(5.),4,3.),fbm(uv,vec2(5.),4,8.)), q = uv+.055*w; float n = fbm(q,vec2(2.,5.),7,11.), m = fbm(q+vec2(.012,.024),vec2(2.,5.),6,11.), f = fbm(uv+.03*w,vec2(16.),4,40.);
    float cl = smoothstep(.02,.20,n+f*.05), core = smoothstep(.08,.40,n), light = clamp(.55+(n-m)*4.+f*.25,0.,1.), thin = smoothstep(.05,.45,fbm(uv+.09*w,vec2(3.,7.),6,71.))*.34;
    c = mix(vec3(.215,.455,.79),vec3(.31,.565,.85),smoothstep(-.35,.35,fbm(uv,vec2(2.),3,31.))); c = mix(c,vec3(.80,.87,.94),thin*(1.-cl)); c = mix(c,mix(vec3(.60,.69,.80),vec3(.96,.97,.98),clamp(light*.75+core*.45,0.,1.)),cl); h = 0.; r = .85;`,
  /* 27 */ `// a fence: boards 10 cm wide, planed and painted
    float x = uv.x*12., id = floor(x), f = fract(x); float e = min(f,1.-f)*100.; float k = h1(vec2(id,1.),3.), g = gn(uv+vec2(k,k*.7),vec2(120.,4.),2.)+.5*gn(uv+vec2(k),vec2(260.,9.),6.); float gap = 1.-smoothstep(2.2,3.6,e);
    c = vec3(.5)*(.96+.10*(k-.5)+g*.07); float nail = 0.; for(int i=0;i<2;i++){ vec2 d = vec2((f-.5)*100.,(fract(uv.y*2.)-.5+(i==0?.2:-.2))*600.); nail = max(nail,1.-smoothstep(2.,3.2,length(d))); } c *= 1.-.35*nail; c = mix(c,vec3(.018,.02,.018),gap); h = (1.-gap)*(4.+g*.35+1.2*smoothstep(3.,9.,e))-nail*.6; r = .7;`,
  /* 28 */ `// roof shingles, eight courses
    vec2 q = vec2(uv.x*4.,uv.y*8.); float row = floor(q.y); q.x += .5*mod(row,2.)+.13*h1(vec2(row,2.),4.); vec2 id = vec2(mod(floor(q.x),4.),row), f = fract(q); vec3 k = h3(id,7.); float gr = gn(uv,vec2(430.),3.)+.6*gn(uv,vec2(260.),8.), slot = 1.-smoothstep(.012,.022,min(f.x,1.-f.x)*step(f.y,.94));
    c = vec3(.5)*(.90+.34*(k.x-.5)+gr*.34); c *= mix(vec3(1.05,1.,.95),vec3(.95,1.,1.06),k.y); c *= mix(.42,1.,smoothstep(0.,.16,f.y)); c *= 1.-.55*slot; h = (1.-f.y)*4.+k.z*.8-slot*2.+gr*.5; r = .92;`,
  /* 29 */ `// pavement slabs of 60 cm
    vec2 q = uv*2., f = fract(q), id = floor(q); vec2 e2 = min(f,1.-f)*600.; float e = min(e2.x,e2.y); vec3 k = h3(id,6.); float n = fbm(uv,vec2(34.),4,3.), s = gn(uv,vec2(330.),5.), big = fbm(uv+k.xy,vec2(5.),4,9.); vec3 w = wo(uv,vec2(150.),4.); float g = 1.-smoothstep(3.,5.5,e+n*3.);
    c = vec3(.5)*(1.+.13*(k.x-.5)+n*.13+s*.10+big*.16); c *= mix(vec3(1.03,1.,.95),vec3(.98,1.,1.02),k.y); c = mix(c,c*.72,(1.-smoothstep(.12,.25,w.x))*step(.72,w.z)); c = mix(c,vec3(.10,.105,.085)*(1.+n),g); h = (1.-g)*(2.6+s*.35+n*.5+((f.x-.5)*(k.y-.5)+(f.y-.5)*(k.z-.5))*1.2); r = .9;`,
  /* 30 */ `// tarmac: small stones in something black
    vec3 w = wo(uv,vec2(120.),3.), w2 = wo(uv,vec2(210.),8.); float n = fbm(uv,vec2(9.),4,5.); float st = (1.-smoothstep(.16,.42,w.x))*step(.25,w.z), s2 = (1.-smoothstep(.16,.40,w2.x))*step(.3,w2.z);
    c = vec3(.30)*(1.+n*.35); c = mix(c,vec3(.62)*mix(vec3(1.08,1.,.9),vec3(.92,1.,1.1),fract(w.z*9.))*(.55+.7*fract(w.z*17.)),st*.8); c = mix(c,vec3(.55)*(.5+.8*fract(w2.z*13.)),s2*.55); h = st*1.5+s2*.8+n*1.2; r = .95;`,
  /* 31 */ `// 15 cm tile with dark joints: a net that is laid over everything, and that shows how everything bends
    vec2 q = uv*8., f = fract(q), id = floor(q); vec2 e2 = min(f,1.-f)*150.; float e = min(e2.x,e2.y), g = 1.-smoothstep(2.3,3.5,e); vec3 k = h3(id,4.); float n = fbm(uv,vec2(7.),4,3.);
    c = vec3(.5)*(1.02+.055*(k.x-.5)+n*.04); c *= mix(vec3(1.012,1.,.98),vec3(.988,1.,1.012),k.y); c = mix(c,vec3(.075,.098,.082)*(1.+n*.5),g);
    h = (1.-g)*(.8*smoothstep(2.6,5.5,e)+((f.x-.5)*(k.y-.5)+(f.y-.5)*(k.z-.5))*.5); r = mix(.18+.1*k.z,.9,g);`,
  /* 32 */ `// airport carpet: short strokes in all directions, in colours that were chosen because one does not see anything on them
    vec3 w = wo(uv,vec2(200.),3.); float f = fbm(uv,vec2(9.),4,4.), dome = 1.-smoothstep(.0,.75,w.x); c = vec3(.058,.088,.140); vec2 jg = vec2(gn(uv,vec2(300.),2.),gn(uv,vec2(300.),5.))*.022;
    for(int i=0;i<3;i++){ float s = float(i)*13.+5.; vec2 n = i==0?vec2(9.):i==1?vec2(12.):vec2(7.), p = uv*n+vec2(h1(vec2(i,3.),2.),h1(vec2(i,5.),2.))+jg*n*.12, g = floor(p), q0 = p-g;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o = vec2(x,y), k = md(g+o,n); vec3 q = h3(k,s); if(q.z>.72) continue; vec2 d = q0-o-.2-.6*q.xy; float a = floor(h1(k,s+7.)*4.)*.78539816; d = vec2(cos(a)*d.x+sin(a)*d.y,-sin(a)*d.x+cos(a)*d.y); float e = max(abs(d.x)-(i==2?.34:.26),abs(d.y)-(i==1?.045:.06)); float t = h1(k,s+9.); vec3 ac = t<.26?vec3(.36,.22,.055):t<.5?vec3(.13,.24,.33):t<.74?vec3(.018,.024,.045):vec3(.26,.075,.085); c = mix(c,ac,(1.-smoothstep(-.004,.022,e))*.86); } }
    c *= (.66+.5*dome)*(.84+.32*w.z)*(1.+f*.28); h = dome*1.5+f; r = 1.;`,
  /* 33 */ `// metal strips of 10 cm with a dark gap between them
    float x = uv.x*12., id = floor(x), f = fract(x), e = min(f,1.-f)*100., k = h1(vec2(id,1.),3.), gap = 1.-smoothstep(9.,10.5,e); c = vec3(.5)*(1.+.035*(k-.5)+.03*fbm(uv,vec2(5.),3,4.)); c *= mix(.8,1.,smoothstep(10.,15.,e)); c = mix(c,vec3(.014,.016,.017),gap); h = (1.-gap)*(5.+2.*smoothstep(10.,15.,e)); r = mix(.45,.9,gap);`,
  /* 34 */ `// glazed bricks of 15 by 7.5 cm with bevelled edges, each of them set by hand
    vec2 q = vec2(uv.x*8.,uv.y*16.); float row = floor(q.y); q.x += .5*mod(row,2.); vec2 f = fract(q), id = vec2(mod(floor(q.x),8.),row), e2 = min(f,1.-f)*vec2(150.,75.); float e = min(e2.x,e2.y), g = 1.-smoothstep(.9,1.6,e); vec3 k = h3(id,4.); float n = fbm(uv+k.xy,vec2(22.),3,3.);
    c = vec3(.5)*(1.02+.07*(k.x-.5)+n*.04)*mix(vec3(1.015,1.,.975),vec3(.985,1.,1.015),k.y); c *= 1.-.12*(1.-smoothstep(1.6,8.,e)); c = mix(c,vec3(.34,.34,.32),g);
    h = (1.-g)*(1.5*smoothstep(1.,9.,e)+n*.15+((f.x-.5)*(k.y-.5)+(f.y-.5)*(k.z-.5))*.9); r = mix(.10+.05*k.z,.9,g);`,
  /* 35 */ `// broken stone, as big as a fist
    vec3 a = wo(uv,vec2(26.),3.), b = wo(uv+.37,vec2(37.),9.); float da = 1.-smoothstep(.0,.62,a.x), db = 1.-smoothstep(.0,.6,b.x), top = step(db*.8,da), z = mix(b.z,a.z,top), d = max(da,db*.8), n = fbm(uv,vec2(90.),3,5.);
    c = vec3(.5)*(.34+.95*smoothstep(.05,.6,d))*(.62+.76*z)*(1.+n*.5); c *= mix(vec3(1.06,.99,.9),vec3(.95,1.,1.06),fract(z*7.3)); h = 11.*d*(.7+.5*z)+n*1.6; r = .95;`,
  /* 36 */ `// domes one can feel through a shoe
    vec2 f = fract(uv*24.)-.5, t = fract(uv*3.); float d = length(f)*50., m = 1.-smoothstep(11.,13.,d), n = fbm(uv,vec2(40.),3,6.), j = min(min(t.x,1.-t.x),min(t.y,1.-t.y))*400., g = 1.-smoothstep(.8,1.6,j); c = vec3(.5)*(.95+.12*m+n*.18-.3*g); h = (1.-smoothstep(6.,13.,d))*4.5+n*.2-g*2.; r = mix(.62,.42,m);`,
  /* 37 */ `// what was on the floor of every cinema for about ten years: all of it at once, on dark blue
    vec3 w = wo(uv,vec2(230.),3.); float f = fbm(uv,vec2(14.),3,4.), dome = 1.-smoothstep(.0,.75,w.x); c = vec3(.011,.012,.046);
    vec2 jg = vec2(gn(uv,vec2(260.),2.),gn(uv,vec2(260.),5.))*.02;
    for(int i=0;i<2;i++){ float s = float(i)*19.+4.; vec2 n = i==0?vec2(5.):vec2(11.), p = uv*n+jg*n*.2, g = floor(p), q0 = p-g;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o = vec2(x,y), k = md(g+o,n); vec3 q = h3(k,s); vec2 d = q0-o-.28-.44*q.xy; float a = h1(k,s+7.)*6.2831853, t = h1(k,s+9.), e; d = vec2(cos(a)*d.x+sin(a)*d.y,-sin(a)*d.x+cos(a)*d.y);
        if(i==1) e = t<.62?9.:t<.85?length(d)-.13:max(abs(d.x)-.26,abs(d.y)-.05); // crumbs between them
        else if(t<.34) e = max(abs(d.y-.115*sin(d.x*17.))*.58-.036,abs(d.x)-.44);
        else if(t<.54) e = abs(length(d)-.21)-.036;
        else if(t<.75) e = abs(max(abs(d.x)*.866+d.y*.5,-d.y)-.15)-.032;
        else if(t<.93) e = max(abs(d.y-abs(fract(d.x*3.6)-.5)*.42+.105)*.66-.034,abs(d.x)-.42);
        else e = max(abs(d.x),abs(d.y))-.12;
        vec3 ac = q.z<.24?vec3(.56,.035,.27):q.z<.47?vec3(.025,.36,.42):q.z<.66?vec3(.62,.37,.03):q.z<.84?vec3(.27,.06,.50):vec3(.60,.12,.03); c = mix(c,ac,(1.-smoothstep(-.004,.02,e))*(i==1?.8:.94)); } }
    c *= (.64+.52*dome)*(.84+.32*w.z)*(1.+f*.3); h = dome*1.5+f; r = 1.;`,
  /* 38 */ `// heavy cloth in folds of 15 cm, from the ceiling to the floor
    float s = uv.x*8.+.17*gn(uv,vec2(8.,2.),3.)+.09*gn(uv,vec2(16.,3.),7.), k = .5+.5*cos(s*6.2831853), n = fbm(uv,vec2(160.,40.),3,2.), t = gn(uv,vec2(24.,2.),9.); k = mix(k,k*k,.35+.3*t);
    c = vec3(.5)*(.26+1.12*k)*(1.+n*.16+gn(uv,vec2(480.,420.),5.)*.12); h = pow(k,.7)*30.; r = .92;`,
  /* 39 */ `// hide: there is more of it than would be needed
    vec2 q = uv+.016*vec2(gn(uv,vec2(9.),3.),gn(uv,vec2(9.),9.))+.005*vec2(gn(uv,vec2(40.),13.),gn(uv,vec2(40.),19.)); vec3 a = wo(q,vec2(12.,30.),2.), b = wo(q+.007,vec2(38.,62.),6.), d = wo(q,vec2(110.,150.),8.); float f = fbm(uv,vec2(6.),4,4.), e = fbm(uv,vec2(220.),2,21.);
    float A = (1.-smoothstep(.0,.2,a.y-a.x))*smoothstep(-.16,.3,gn(uv,vec2(7.),31.)+.1), B = (1.-smoothstep(.0,.3,b.y-b.x))*smoothstep(-.3,.25,gn(uv,vec2(11.),37.)), D = 1.-smoothstep(.0,.5,d.y-d.x);
    c = vec3(.5)*(1.03+f*.34+e*.1+.05*(b.z-.5)+.05*(d.z-.5))*(1.-A*.2-B*.17-D*.12); h = 1.6-A*1.3-B*1.1-D*.6+f*.6+e*.12; r = .84+A*.08;`,
  /* 40 */ `// sand, with a bit of shell in it here and there. What people have done to it is not in here: that would come again every 1.2 m
    float a = fbm(uv,vec2(9.),4,3.), b = fbm(uv,vec2(40.),3,7.), g = h1(floor(uv*1024.),3.), e = h1(floor(uv*512.),9.); vec3 q = wo(uv,vec2(120.),5.);
    float shell = step(.975,q.z)*(1.-smoothstep(.10,.2,q.x));
    c = vec3(.5)*(1.02+a*.12+b*.12+(g-.5)*.20+(e-.5)*.14); c *= mix(vec3(1.),vec3(.62,.55,.48),step(.955,e)*.55); c = mix(c,vec3(.72,.70,.68),shell*.8);
    h = a*2.2+b*1.6+(e-.5)*.5+shell*.7; r = .95;`,
  /* 41 */ `// walls of a cold store: sheet metal around foam, 1.2 m wide, pressed into shallow folds, and a joint between two of them
    float f = fract(uv.x*24.), e = min(uv.x,1.-uv.x)*1200., n = fbm(uv,vec2(5.),3,4.), o = fbm(uv,vec2(70.,5.),3,9.), fold = smoothstep(.08,.24,f)*(1.-smoothstep(.76,.92,f)), gap = 1.-smoothstep(2.4,3.6,e), lip = smoothstep(3.,5.,e)*(1.-smoothstep(11.,17.,e));
    c = vec3(.5)*(1.02+.05*n+.035*o)*(1.-.04*(1.-fold)); c *= 1.+.05*lip; c = mix(c,vec3(.085,.09,.095),gap); h = (1.-gap)*(.7*fold+.5*n+1.4*smoothstep(3.,15.,e)); r = mix(.62+.12*n,.95,gap);`,
  /* 42 */ `// a ceiling out of which it can rain: enamelled trays of 60 cm, and in each of them four holes with a ring of chrome around them
    vec2 t = fract(uv*2.), q = fract(uv*4.)-.5, id = floor(uv*4.), p = q*300.; float e = min(min(t.x,1.-t.x),min(t.y,1.-t.y))*600., gap = 1.-smoothstep(1.8,2.8,e), d = length(p), k = h1(id,5.), a = atan(p.y,p.x), n = fbm(uv,vec2(7.),4,3.), s = fbm(uv,vec2(38.),3,8.);
    float lime = exp(-max(d-17.,0.)/(9.+16.*k))*(.6+.9*s), ring = 1.-smoothstep(16.5,17.5,d), hole = 1.-smoothstep(4.5,5.5,d), w = (d-10.8)/6.4;
    c = vec3(.5)*(1.02+.05*n); c *= mix(vec3(1.),vec3(.78,.68,.52),clamp(lime*.8,0.,.8)); c = mix(c,vec3(.10,.105,.11),gap); c = mix(c,vec3(.33,.34,.35)*(1.+.4*sin(a*2.+k*6.)),ring); c = mix(c,vec3(.012),hole);
    h = (1.-gap)*1.4*smoothstep(2.,12.,e)+ring*4.*sqrt(max(0.,1.-w*w)); r = mix(mix(.55,.95,gap),.22,ring);`,
  /* 43 */ `// snow that has been lying for a while: soft, a little sunken, and made of grains when one comes close
    float a = fbm(uv,vec2(5.),3,3.), b = fbm(uv,vec2(21.),3,7.), d = fbm(uv,vec2(90.),2,11.), g = h1(floor(uv*1024.),3.), e = h1(floor(uv*512.),9.);
    c = vec3(.5)*(1.+a*.030+b*.028+d*.03+(g-.5)*.05+(e-.5)*.05); c *= mix(vec3(1.),vec3(.965,.985,1.02),smoothstep(-.1,.5,-b)); h = a*3.4+b*1.5+d*.34+(e-.5)*.22; r = .95;`,
  /* 44 */ `// sheet metal in folds: flat at the back, flat in front, ten centimetres from one to the next. Standing up it is a wall, lying on its side it is a door
    float f = fract(uv.x*12.), n = fbm(uv,vec2(5.),3,4.), o = fbm(uv,vec2(3.,70.),3,9.), up = smoothstep(.10,.27,f)*(1.-smoothstep(.73,.90,f));
    c = vec3(.5)*(1.02+.045*n+.02*o)*mix(.88,1.,up); h = 13.*up+.35*n; r = .5+.12*n;`,
];
/** colour and height, or roughness, of one material */
export const layerSource = (i: number) => `precision highp float; precision highp int; in vec2 vUv; uniform float uWhich; out vec4 o0;
#define uLayer ${i}
${NOISE}
const float AA = 1./1024.;
void main(){
  vec2 uv = vUv; vec3 c = vec3(.5); float h = 0., r = .85; // h in millimetres
  vec2 P = uv*1.2;
  ${LAYER_SRC[i]}
  o0 = uWhich<.5 ? vec4(max(c,0.),h) : vec4(clamp(r,0.,1.),0.,0.,1.); // one output at a time: ANGLE compiles programs with two outputs twice
}`;

const FN = `precision highp float; in vec2 vUv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; uniform sampler2D uA, uB; uniform float uTexel;
void main(){
  vec4 a = texture(uA,vUv); float e = 1./float(textureSize(uA,0).x);
  float l=texture(uA,fract(vUv-vec2(e,0.))).a, r=texture(uA,fract(vUv+vec2(e,0.))).a, d=texture(uA,fract(vUv-vec2(0.,e))).a, u=texture(uA,fract(vUv+vec2(0.,e))).a;
  vec3 n = normalize(vec3((l-r)/(2.*uTexel),(d-u)/(2.*uTexel),1.));
  float av = 0.; for(int i=0;i<8;i++){ float t=float(i)*.7853982; av += texture(uA,fract(vUv+vec2(cos(t),sin(t))*e*3.)).a; } av/=8.;
  float cav = clamp(1.-max(0.,av-a.a)*.55,.35,1.);
  oA = vec4(a.rgb,cav); oN = vec4(n.xy*.5+.5, texture(uB,vUv).r, 1.);
}`;

export interface MatTextures { albedo: WebGLTexture; normal: WebGLTexture; noise: WebGLTexture }

/** programs that paint the materials; hand them to makeMaterials once they are done() */
export const materialPrograms = (gl: GL): Prog[] => [new Prog(gl, FSQ, FN, 'texgen normals'), ...Array.from({ length: LAYERS }, (_, i) => new Prog(gl, FSQ, layerSource(i), 'layer ' + i))];

export function makeMaterials(gl: GL, progs: Prog[], size = 1024): MatTextures {
  const levels = Math.floor(Math.log2(size)) + 1;
  const mk = (fmt: number) => {
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, fmt, size, size, LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(12, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  };
  const albedo = mk(gl.SRGB8_ALPHA8), normal = mk(gl.RGBA8);
  const [p2, ...p1] = progs;
  const ta = makeTex(gl, size, size, gl.RGBA16F, gl.NEAREST), tb = makeTex(gl, size, size, gl.RGBA8, gl.NEAREST);
  const f1 = gl.createFramebuffer()!, f2 = gl.createFramebuffer()!, vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.viewport(0, 0, size, size);
  for (let i = 0; i < LAYERS; i++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f1); p1[i].use(); for (const [w, t] of [[0, ta], [1, tb]] as const) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); p1[i].f('uWhich', w); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, f2);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, albedo, 0, i); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, normal, 0, i);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    p2.use().tex('uA', 0, ta).tex('uB', 1, tb).f('uTexel', 1200 / size); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  for (const t of [albedo, normal]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  gl.deleteFramebuffer(f1); gl.deleteFramebuffer(f2); gl.deleteTexture(ta); gl.deleteTexture(tb); p1.forEach((p) => gl.deleteProgram(p.p)); gl.deleteProgram(p2.p); gl.deleteVertexArray(vao);

  // small tiling 3D noise for macro variation (stains, damp, wear), 4 independent channels
  const N = 32, data = new Uint8Array(N * N * N * 4);
  let seed = 12345; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const base = new Float32Array(N * N * N * 4); for (let i = 0; i < base.length; i++) base[i] = rnd();
  // two octaves: coarse 8^3 lattice, smoothly interpolated, plus the fine one
  const coarse = new Float32Array(8 * 8 * 8 * 4); for (let i = 0; i < coarse.length; i++) coarse[i] = rnd();
  const sm = (t: number) => t * t * (3 - 2 * t);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) {
    const fx = x / 4, fy = y / 4, fz = z / 4, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), ux = sm(fx - ix), uy = sm(fy - iy), uz = sm(fz - iz);
    let v = 0;
    for (let k = 0; k < 8; k++) { const a = k & 1, b = (k >> 1) & 1, d = k >> 2; v += coarse[((((iz + d) & 7) * 8 + ((iy + b) & 7)) * 8 + ((ix + a) & 7)) * 4 + c] * (a ? ux : 1 - ux) * (b ? uy : 1 - uy) * (d ? uz : 1 - uz); }
    data[((z * N + y) * N + x) * 4 + c] = Math.max(0, Math.min(255, Math.round((v * 0.78 + base[((z * N + y) * N + x) * 4 + c] * 0.22) * 255)));
  }
  const noise = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, noise);
  gl.texStorage3D(gl.TEXTURE_3D, 6, gl.RGBA8, N, N, N); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, N, N, N, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_3D);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT);
  return { albedo, normal, noise };
}
