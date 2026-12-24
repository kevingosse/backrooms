// node tools/run.mjs <file.ts> [args...]: bundle a TypeScript tool and run it
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { gentle } from '../test/gentle.mjs';
gentle();
const [f, ...args] = process.argv.slice(2);
const r = await build({ entryPoints: [f], bundle: true, platform: 'node', format: 'esm', write: false, sourcemap: 'inline' });
const dir = join(tmpdir(), 'backrooms-tests'); mkdirSync(dir, { recursive: true });
const out = join(dir, basename(f).replace('.ts', '') + '-' + process.pid + '.mjs'); writeFileSync(out, r.outputFiles[0].text);
const p = spawnSync(process.execPath, ['--enable-source-maps', out, ...args], { stdio: 'inherit' });
process.exit(p.status ?? 1);
