// Bundles each test/*.test.ts with esbuild and runs it in node; the long ones are split in four. They share
// a few processors (see gentle.mjs); CORES=16 is faster when nobody is using this computer.
//   node test/run-unit.mjs [name]      everything, or the tests whose name contains it
//   V=1 ...                            print what they say, not only the verdict
//   PART=0/4 .. PART=3/4 ...           one part only
//   SHARD=0/4 .. SHARD=3/4 ...         a fair share of everything, for four machines that do it together
import { build } from 'esbuild';
import { readdirSync, readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { gentle } from './gentle.mjs';
const only = process.argv[2], loud = !!process.env.V, one = process.env.PART, dir = join(tmpdir(), 'backrooms-tests'); mkdirSync(dir, { recursive: true });
if (one) { const [i, n] = one.split('/').map(Number); if (!(n > 0 && i >= 0 && i < n)) { console.log(`PART=${one}: parts count from 0, so the last of four is 3/4`); process.exit(2); } }

const jobs = [], files = [];
for (const f of readdirSync('test').filter((f) => f.endsWith('.test.ts') && (!only || f.includes(only)))) {
  const r = await build({ entryPoints: ['test/' + f], bundle: true, platform: 'node', format: 'esm', write: false, sourcemap: 'inline' });
  const out = join(dir, f.replace('.ts', `.${process.pid}.mjs`)); writeFileSync(out, r.outputFiles[0].text); files.push(out); // several of these may run at the same time
  const parts = !readFileSync('test/' + f, 'utf8').includes('env.PART') ? [''] : one ? [one] : Array.from({ length: +(process.env.PARTS ?? 4) }, (_, i) => `${i}/${process.env.PARTS ?? 4}`);
  for (const part of parts) jobs.push({ name: f.replace('.test.ts', '') + (part && ' ' + part), out, part });
}
const [share, of] = (process.env.SHARD ?? '0/1').split('/').map(Number); if (!(of > 0 && share >= 0 && share < of)) { console.log(`SHARD=${process.env.SHARD}: shares count from 0, so the last of four is 3/4`); process.exit(2); }
if (of > 1) jobs.splice(0, jobs.length, ...jobs.filter((_, i) => i % of === share));
if (!jobs.length) { console.log(`no test called ${only}`); process.exit(2); }

gentle(); let bad = 0; const queue = [...jobs];
const run = (j) => new Promise((done) => {
  const t0 = Date.now(), p = spawn(process.execPath, ['--enable-source-maps', j.out], { env: { ...process.env, PART: j.part || '0/1' } }); let text = ''; p.stdout.on('data', (d) => (text += d)); p.stderr.on('data', (d) => (text += d));
  p.on('close', (code) => { const ok = !code && /: ok\s*$/.test(text); if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${j.name.padEnd(12)} ${((Date.now() - t0) / 1000).toFixed(0)} s${ok ? '' : code ? ' (exit ' + code + ')' : ' (no verdict)'}`); if (loud || !ok) console.log(text.trimEnd().replace(/^/gm, '    ')); done(); });
});
await Promise.all(Array.from({ length: Math.min(jobs.length, +(process.env.CORES ?? Math.max(2, Math.floor(cpus().length / 5)))) }, async () => { while (queue.length) await run(queue.shift()); }));
for (const f of files) rmSync(f, { force: true });
console.log(bad ? `${bad} of ${jobs.length} FAILED` : `all ${jobs.length} ok`); process.exit(bad ? 1 : 0);
