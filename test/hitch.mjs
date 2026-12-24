// does a swap cost a frame? Plays the real page in real time at c=1 and times every frame around swaps and sheet uploads.
// node test/hitch.mjs seed seconds [w h]
import { launch, url } from './browser.mjs';
const [seed = '1', secs = '45', W = '1920', H = '1080'] = process.argv.slice(2), errors = [];
const browser = await launch({ w: +W, h: +H, timeout: 90000 });
try {
  const page = await browser.newPage(); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warn') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  await page.evaluateOnNewDocument(() => localStorage.setItem('same-from-here', JSON.stringify({ cursor: 1 }))); await page.goto(url(seed));
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in' && !b.disabled), { timeout: 30000 }); await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Go in').click()); await page.waitForFunction(() => window.__sfh.mode === 'play', { timeout: 20000 });
  const r = await page.evaluate((seed, secs) => new Promise((done) => {
    const F = window.__sfh, G = F.G, bot = new F.Bot(G, seed), h = G.onSwap, up = G.R.upload.bind(G.R); let cost = 0; F.ctl.read = (dt) => bot.input(dt); const frames = [], ev = []; bot.wander = 0.3; bot.nosy = 0.4;
    const swap = G.swap.bind(G); G.swap = (...a) => { const t = performance.now(); swap(...a); cost = performance.now() - t; ev.push({ f: frames.length, kind: a[2], ms: +cost.toFixed(1) }); }; G.onSwap = (rec, a, b) => { h(rec, a, b); bot.swapped(rec.T, a.s, b.s); }; G.R.upload = (b) => { const t = performance.now(), g = up(b); ev.push({ f: frames.length, kind: 'upload', ms: +(performance.now() - t).toFixed(1) }); return g; };
    let last = performance.now(); const t0 = last, tick = (t) => { frames.push(t - last); last = t; if (t - t0 > secs * 1000) { const s = [...frames].sort((a, b) => a - b), q = (p) => +s[Math.floor(s.length * p)].toFixed(1); done({ frames: frames.length, median: q(0.5), p99: q(0.99), worst: q(0.9999), over25: frames.filter((v) => v > 25).length, budget: F.budget, res: [G.R.w, G.R.h], events: ev.map((e) => `${e.kind} ${e.ms}ms -> frames ${frames.slice(e.f, e.f + 3).map((v) => v.toFixed(0)).join('/')}`) }); } else requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }), +seed, +secs); const { events, ...rest } = r; console.log('seed', seed, JSON.stringify(rest)); console.log(events.join('\n'));
} catch (e) { console.log('FAILED', String(e.stack ?? e).slice(0, 800)); process.exitCode = 1; } finally { await browser.close(); console.log('errors', errors.length, errors.slice(0, 2).join('\n').slice(0, 900)); }
