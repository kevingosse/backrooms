// the drawing board (Tab), used for real: a bot walks, pictures are taken while a swap is possible and just after one.
// node test/seams.mjs outPrefix seed [cursor=.9] [seconds=50] [w h]
import { launch, url } from './browser.mjs';
const [out = 'seams', seed = '1', cur = '.9', secs = '50', W = '1440', H = '810'] = process.argv.slice(2), errors = [];
const browser = await launch({ w: +W, h: +H, timeout: 90000 });
try {
  const page = await browser.newPage(); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warn') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  await page.evaluateOnNewDocument((c) => localStorage.setItem('same-from-here', JSON.stringify({ cursor: +c })), cur); await page.goto(url(seed)); const S = (f, ...a) => page.evaluate(f, ...a), shot = (n) => page.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 88 });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in' && !b.disabled), { timeout: 30000 }); await S(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Go in').click()); await page.waitForFunction(() => window.__sfh.mode === 'play', { timeout: 20000 });
  await S((seed) => { const F = window.__sfh, G = F.G, bot = new F.Bot(G, seed), h = G.onSwap, d0 = F.ctl.read; window.ff = 0; F.ctl.read = (dt) => { for (let i = 0; i < window.ff; i++) G.step(1 / 40, bot.input(1 / 40)); return bot.input(dt); }; window.log = []; window.full = null; window.pulled = 0; G.onSwap = (r, a, b) => { h(r, a, b); bot.swapped(r.T, a.s, b.s); log.push(`${G.time.toFixed(0)}s ${r.kind} ${r.note} ${r.diff ? r.diff.bad.toFixed(5) : 'unproven'}`); if (r.kind === 'kin' || r.kind === 'natural') { window.pulled = G.time; window.ff = 0; } }; void d0; }, +seed);
  await page.keyboard.press('Tab'); await new Promise((r) => setTimeout(r, 1500)); await shot('a'); await S(() => { window.ff = 5; __sfh.D.nextPull = 0; }); const t0 = Date.now(); let full = false, pull = false, tick = [];
  while (Date.now() - t0 < +secs * 1000 && !(full && pull)) {
    const q = await S(() => { const b = __sfh.board, o = b.best; return { full: !!o && o.n === __sfh.G.vis.n && !/corridor/.test(o.name), pulled: pulled && __sfh.G.time - pulled < 1.5 }; });
    if (q.full && !full) { full = true; await shot('b'); } if (q.pulled && !pull) { pull = true; await S(() => { window.ff = 0; }); await shot('c0'); await new Promise((r) => setTimeout(r, 1600)); await shot('c'); } await new Promise((r) => setTimeout(r, 90));
  }
  await shot('d'); console.log('seed', seed, 'full match seen', full, 'pull seen', pull, await S(() => ({ log, t: __sfh.G.time.toFixed(0), passed: __sfh.D.passed })));
  console.log('fps with the board open', await S(() => new Promise((r) => { let n = 0, worst = 0, l = performance.now(); const t = l, f = () => { const q = performance.now(); worst = Math.max(worst, q - l); l = q; n++; if (q - t > 3000) r({ fps: +(n / 3).toFixed(1), worst: +worst.toFixed(1), budget: __sfh.budget }); else requestAnimationFrame(f); }; requestAnimationFrame(f); })));
  await page.keyboard.press('Tab'); await new Promise((r) => setTimeout(r, 200)); console.log('closed', await S(() => ({ on: __sfh.board.on, seam: __sfh.G.R.seam, shown: document.getElementById('seams').style.display })));
} catch (e) { console.log('FAILED', String(e.stack ?? e).slice(0, 800)); process.exitCode = 1; } finally { await browser.close(); console.log('errors', errors.length, errors.slice(0, 3).join('\n').slice(0, 1500)); if (errors.length) process.exitCode = 1; }
