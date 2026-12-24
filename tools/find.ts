// in which places is there one of these? node tools/run.mjs tools/find.ts type 0,3,7 1 20
import { makeSheet } from '../src/gen/make.ts';
const [type, bs, from, to] = process.argv.slice(2); const hits: string[] = []; for (const b of bs.split(',').map(Number)) for (let i = +from; i <= +to; i++) { const s = makeSheet({ seed: i, biome: b, exits: 3, weird: 0.6 } as never); const n = s.props.filter((p) => p.type === type); if (n.length) hits.push(b + ':' + i + ' x' + n.length); } console.log(hits.join('  ') || 'none');
