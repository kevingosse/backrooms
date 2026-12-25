// every check that needs a browser, one after the other: node test/all.mjs [folder for the pictures] [name]
// Takes about half an hour and can run in the background (see gentle.mjs). The generator has its own: npm test
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gentle } from './gentle.mjs';
const dir = process.argv[2] ?? join(tmpdir(), 'backrooms-pictures'), only = process.argv[3], p = (n) => join(dir, n); mkdirSync(dir, { recursive: true }); gentle();
const list = [
  ['ui', p('ui')], ['first', p('first.jpg')], ['first', p('first-firefox.jpg'), { BROWSER: 'firefox' }], ['early', p('early.jpg')], ['fenced'], ['input', p('input')], ['list', p('list.jpg')], ['slow', '2', '4', '3'], ['slow', '2', '1', '7', { FLAKY: '2' }],
  ['swap', '4'], ['soak', '1', '60', '.5'], ['soak', '2', '60', '1'], ['where', '3', '.8'], ['corners', '1'], ['laps', p('laps.jpg'), '1', '12'], ['laps', p('laps2.jpg'), '1', '12', { LEFT: '1' }], ['climb', '1', '8', p('climb.jpg')], ['well', '1', '10', p('well.jpg')], ['endless', '0,2,7,8,9,14:2', p('endless.jpg')], ['empty', p('empty.jpg'), '9', '30', '.6'], ['seams', p('seams'), '4'],
  ['scene', p('mirror.jpg'), 'mirror', '3'], ['scene', p('tv.jpg'), 'tv', '3'], ['scene', p('film.jpg'), 'film:2', '3'], ['scene', p('loop.jpg'), 'loop', '3'], ['scene', p('stairs.jpg'), 'loop:up', '3'], ['album', p('album.jpg'), '3'], ['audio', 'walk', p('audio.jpg'), '5', '30'], ['hitch', '5', '40', '1920', '1080'],
  ['turn'], ['again', p('again.jpg')], ['glass', p('glass.jpg'), '0,2'], ['easel', p('easel.jpg')], ['beyond', p('beyond.jpg')], ['watch', p('watch.jpg')], ['ride', '1', '5', p('ride.jpg')], ['soak', '3', '20', '.6', { LIFTS: '1' }], ['round', '1', '5', p('round.jpg')], ['soak', '5', '20', '.6', { ROUND: '1' }], ['peep', p('peep.jpg')], ['soak', '4', '20', '.6', { EYES: '1' }], ['coat', p('coat.jpg'), '3,0,9'], ['shade', p('shade.jpg')], ['below', p('below.jpg')], ['laundry', p('laundry.jpg')], ['yard', p('yard.jpg'), '0,1,2,3,4,9'], ['wake', p('wake.jpg')], ['shore', p('shore.jpg')], ['left', p('left.jpg')], ['rain', p('rain.jpg')], ['sun', p('sun.jpg')], ['snow', p('snow.jpg')], ['snow', p('snow2.jpg'), '12'], ['endless', '17:1', { WANT: 'snow' }], ['sensor', p('sensor.jpg')], ['store', p('store.jpg')], ['escalator', p('escalator.jpg')], ['named', p('named.jpg')], ['deep', p('deep.jpg')], ['fans', p('fans.jpg')], ['belt', p('belt.jpg')], ['soak', '16', '20', '.6', { BELT: '1' }], ['soak', '14', '20', '.6', { RUN: '1' }], ['endless', '18:1,18:3', { WANT: 'rows' }], ['soak', '13', '20', '.6', { AREA: '18', WIDE: '1', WANT: 'rows' }], ['endless', '8:4,4:6', { WANT: 'asleep' }], ['soak', '12', '20', '.6', { DARK: '1' }], ['soak', '11', '20', '.6', { AREA: '17', WIDE: '1', WANT: 'snow' }], ['soak', '10', '20', '.6', { AREA: '17', WIDE: '1', WANT: 'sun' }], ['soak', '9', '20', '.6', { AREA: '17', WIDE: '1', WANT: 'rain' }], ['soak', '6', '20', '.8', { LEFT: '1' }],
].filter((t) => !only || t[0] === only); let bad = 0;
for (const [name, ...rest] of list) {
  const env = typeof rest.at(-1) === 'object' ? rest.pop() : {}, t0 = Date.now(); let text = '';
  const code = await new Promise((done) => { const q = spawn(process.execPath, [`test/${name}.mjs`, ...rest], { env: { ...process.env, ...env } }); q.stdout.on('data', (d) => (text += d)); q.stderr.on('data', (d) => (text += d)); q.on('close', done); });
  const ok = !code && !/FAIL|\[pageerror\]|\berrors [1-9]/.test(text); if (!ok) bad++; const last = text.trim().split('\n').filter((l) => !/^\s*(errors 0|\w+: ok)\s*$/.test(l)).at(-1) ?? '';
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${[name, ...rest.map((a) => a.replace(dir, '').replace(/^[\\/]/, '')), ...Object.entries(env).map((e) => e.join('='))].join(' ').padEnd(34)} ${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s  ${ok ? last.trim().slice(0, 170) : ''}`); if (!ok) console.log(text.trimEnd().slice(-2500).replace(/^/gm, '     '));
}
console.log(bad ? `${bad} of ${list.length} FAILED` : `all ${list.length} ok. Pictures in ${dir}`); process.exit(bad ? 1 : 0);
