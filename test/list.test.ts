// the list of what there is to find: has every line an id of its own, and is there a way to find it?
import { readFileSync, readdirSync } from 'node:fs';
import { GROUPS, LOOKED_AT } from '../src/game/finds.ts';
import { DIPS } from '../src/gen/plunge.ts';
import { FLOORS } from '../src/gen/tiers.ts';
import { OVER } from '../src/gen/upside.ts';

let fails = 0; const ok = (c: boolean, m: string): void => { if (!c) { fails++; console.log('  FAIL ' + m); } };
const lines = GROUPS.flatMap((g) => g.finds.map((f) => ({ ...f, group: g.name, in: g.id }))), at = new Map<string, string>(), names = new Set<string>();
for (const l of lines) {
  const here = `${l.group}: ${l.name}`; ok(!!l.name, `${l.id} has no name`); ok(!names.has(here), `twice on the list: ${here}`); names.add(here);
  ok(/^[\w-]+$/.test(l.id), `${l.id} does not fit into an address`); ok(!at.has(l.id), `two lines are called ${l.id}, so finding one of them ticks both: "${at.get(l.id)}" and "${here}"`); at.set(l.id, here);
}

// what is noted by name, and which mistakes the generator knows how to make
const read = (f: string): string => readFileSync(f, 'utf8'), gen = readdirSync('src/gen').map((f) => read('src/gen/' + f)).join('\n');
const noted = new Set([...read('src/game/finds.ts').matchAll(/this\.note\((.*?)\);/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((q) => q[1])));
for (const l of lines) {
  const family = /^(mark|hall|endless|note|made)\b|^note\d/.test(l.id); // these come straight from the tables the places are made from
  const above = /^up-(\d+)$/.exec(l.id); // one for each area that has such a hall
  if (above) ok(noted.has('up-') && OVER.includes(+above[1]), `nobody can ever find "${l.name}" (${l.id})`); else if (l.id.startsWith('odd-')) ok(gen.includes(`'${l.id.slice(4)}'`), `nobody makes the mistake "${l.name}" (${l.id})`); else if (!family) ok(LOOKED_AT.has(l.id) || noted.has(l.id), `nobody can ever find "${l.name}" (${l.id})`);
}
for (const a of OVER) ok(at.has('up-' + a), `area ${a} has such a hall, and no line for it`);
for (const a of FLOORS) ok(at.has('tier-' + a), `area ${a} has such stairs, and no line for it`); for (const id of at.keys()) { const m = /^tier-(\d+)$/.exec(id); if (m) ok(FLOORS.includes(+m[1]), `there are no such stairs in area ${m[1]}, and a line for it (${id})`); }
for (const a of DIPS) ok(at.has('dip-' + a), `area ${a} has such a pool, and no line for it`); for (const id of at.keys()) { const m = /^dip-(\d+)$/.exec(id); if (m) ok(DIPS.includes(+m[1]), `there is no such pool in area ${m[1]}, and a line for it (${id})`); }
console.log(`${lines.length} lines in ${GROUPS.length} groups; ${fails ? fails + ' FAILED' : 'list: ok'}`);
process.exit(fails ? 1 : 0);
