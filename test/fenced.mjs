// what if the page is not allowed to start threads? Some hosts forbid it one way, some altogether. node test/fenced.mjs
import { launch } from './browser.mjs';
import { readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const html = readFileSync('backrooms.html', 'utf8'), dir = mkdtempSync(join(tmpdir(), 'fenced-')); let bad = 0;
const one = async (name, rule, works) => {
  const f = join(dir, name + '.html'), browser = await launch({ w: 960, h: 540 }); writeFileSync(f, html.replace('<meta charset="utf-8">', `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="worker-src ${rule}">`));
  try { const page = await browser.newPage(); await page.goto(pathToFileURL(f).href + '#5', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => { const w = document.getElementById('wait'); return [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in' && !b.disabled) || (!w.classList.contains('off') && w.textContent.length > 20); }, { timeout: 30000 }).catch(() => {});
    const r = await page.evaluate(() => ({ go: [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in' && !b.disabled), say: document.getElementById('wait').classList.contains('off') ? '' : document.getElementById('wait').textContent })), ok = works ? r.go : !r.go && r.say.length > 20; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name.padEnd(14), JSON.stringify(r)); } finally { await browser.close(); }
};
/** inside somebody else's page: a frame of its own, no storage, and the mouse may not be captured */
const boxed = async () => {
  const f = join(dir, 'boxed.html'), browser = await launch({ w: 960, h: 540 }); writeFileSync(f, `<!doctype html><title>host</title><body style="margin:0"><iframe sandbox="allow-scripts" style="border:0;width:100vw;height:100vh" srcdoc="${html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe>`);
  try {
    const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(pathToFileURL(f).href, { waitUntil: 'domcontentloaded' }); const fr = await page.waitForFrame((q) => q !== page.mainFrame(), { timeout: 20000 });
    await fr.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in' && !b.disabled), { timeout: 30000 }); await fr.evaluate(() => { Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('no', 'SecurityError')); });
    const b = await fr.evaluateHandle(() => [...document.querySelectorAll('button')].find((q) => q.textContent === 'Go in')), at = await b.boundingBox(); await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2); await fr.waitForFunction(() => window.__sfh?.mode === 'play', { timeout: 30000 }); await fr.waitForFunction(() => window.__sfh.ctl.dragging, { timeout: 10000 }).catch(() => {}); /* it asks for the pointer a few times before it gives up */ const look = () => fr.evaluate(() => ({ x: window.__sfh.G.P.x, z: window.__sfh.G.P.z, yaw: window.__sfh.G.P.yaw, hint: document.getElementById('hint').textContent })), a = await look();
    await page.mouse.move(500, 300); await page.mouse.down(); for (let i = 1; i < 12; i++) await page.mouse.move(500 + i * 20, 300); await page.mouse.up(); await page.keyboard.down('KeyS'); await new Promise((r) => setTimeout(r, 1500)); await page.keyboard.up('KeyS'); const z = await look(), turned = Math.abs(z.yaw - a.yaw), walked = Math.hypot(z.x - a.x, z.z - a.z), ok = turned > 0.2 && walked > 0.5 && !errors.length; if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'FAIL', 'boxed'.padEnd(14), JSON.stringify({ turned: +turned.toFixed(2), walked: +walked.toFixed(2), hint: z.hint, errors: errors.slice(0, 3) }));
  } finally { await browser.close(); }
};
await Promise.all([one('allowed', 'blob:', true), one('only-data', 'data:', true), one('forbidden', "'none'", false), boxed()]); rmSync(dir, { recursive: true, force: true }); console.log(bad ? 'FAIL' : 'fenced: ok'); process.exit(bad ? 1 : 0);
