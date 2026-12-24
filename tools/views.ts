// how many views of a room with an identity do not say where one is? node tools/run.mjs tools/views.ts id [seeds] [versions]. MAP=1 draws the room
import { makeSheet, finishAnchors } from '../src/gen/make.ts';
import { ATTRACTORS } from '../src/gen/attractors.ts';
import { finishSheet } from '../src/build/build.ts';
(globalThis as any).NOBAKE = true;
const [id, seeds = '5', revs = '0'] = process.argv.slice(2);
for (const seed of seeds.split(',').map(Number)) for (const rev of revs.split(',').map(Number)) {
  const s = makeSheet({ seed, biome: ATTRACTORS[id].biome, exits: 3, weird: 0.5, twins: 2, attractor: { id, rev } } as any); finishSheet(s, 0); finishAnchors(s); const R = s.rooms.find((r) => r.id === s.tags.attractorRoom)!;
  console.log(`${id} ${rev} seed ${seed}: ${s.anchors.length} views, twins ${s.kins.length}, ceiling at ${R.ceil} cm`);
  if (process.env.MAP) for (let z = R.z0 - 1; z <= R.z1 + 1; z++) { let l = ''; for (let x = R.x0 - 1; x <= R.x1 + 1; x++) { const c = z * s.w + x; l += !s.open[c] ? ' #' : s.room[c] !== R.id ? ' .' : s.ident[c] ? ' X' : ' o'; } console.log('   ' + l); }
  if (process.env.MAP) console.log('   ' + s.anchors.map((a) => `${(a.x / 1.2 - R.x0).toFixed(1)},${(a.z / 1.2 - R.z0).toFixed(1)} ${Math.round(a.yaw * 57.3)}°`).join('  '));
}
