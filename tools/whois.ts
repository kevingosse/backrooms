// what stands near a point, and in which room? node tools/run.mjs tools/whois.ts area,seed,x,z[,radius] …
import { makeSheet } from '../src/gen/make.ts';
import { finishSheet } from '../src/build/build.ts';
(globalThis as any).NOBAKE = true;
for (const q of process.argv.slice(2)) { const [biome, seed, x, z, r = 1.5] = q.split(',').map(Number), s: any = makeSheet({ seed, biome, exits: 3, weird: .5 } as any); finishSheet(s, 0); const c = Math.floor(z / 1.2) * s.w + Math.floor(x / 1.2), R = s.rooms.find((e: any) => e.id === s.room[c]);
  console.log(`--- ${q} room ${s.room[c]} ${R?.kind} biome ${R?.biome} hall ${R?.hall ? JSON.stringify({ k: R.hall.kind, px: R.hall.px, pz: R.hall.pz, L: R.hall.L }) : '-'} frozen ${s.frozen[c]} edges ${[0, 1, 2, 3].map((d) => { const X = c % s.w, Z = (c / s.w) | 0; return d === 0 ? s.eN[Z * s.w + X] : d === 3 ? s.eW[Z * s.w + X] : d === 2 ? s.eN[(Z + 1) * s.w + X] : s.eW[Z * s.w + X + 1]; })} light ${JSON.stringify(R?.light)}`);
  for (const p of s.props) if (Math.hypot(p.x - x, p.z - z) < r) console.log(`  ${p.type} at ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)} yaw ${p.yaw} ${JSON.stringify(p.p)} ident ${!!p.ident} fixed ${!!p.fixed} cell room ${s.room[Math.floor(p.z / 1.2) * s.w + Math.floor(p.x / 1.2)]} frozen ${s.frozen[Math.floor(p.z / 1.2) * s.w + Math.floor(p.x / 1.2)]}`); }
