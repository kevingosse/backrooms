// what does somebody on a slower computer get? Building takes `slow` times as long, on `threads` threads, and they head straight for the ways out.
// node test/slow.mjs [threads] [slow] [seed]      FLAKY=3: on top of that, the first place and every third one after it cannot be built
import { launch, url } from './browser.mjs';
const threads = +(process.argv[2] ?? 2), slow = +(process.argv[3] ?? 4), flaky = +(process.env.FLAKY ?? 0), seed = process.argv[4] ?? '2', browser = await launch({ w: 960, h: 540 });
try {
  const page = await browser.newPage(), errors = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warn') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e)));
  await page.evaluateOnNewDocument((n, f, bad) => {
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { configurable: true, get: () => n + 2 }); if (f <= 1 && !bad) return; let made = 0;
    const W = window.Worker; window.Worker = class extends W { // the answer is held back as if it had taken f times as long
      set onmessage(h) { super.onmessage = (e) => { if (!e.data.id) return h(e); const a = bad && made++ % bad === 0 ? { data: { id: e.data.id, error: 'broken on purpose' } } : e; setTimeout(() => h(a), (performance.now() - this.asked) * (f - 1)); }; }
      postMessage(m, t) { this.asked = performance.now(); return t ? super.postMessage(m, t) : super.postMessage(m); }
    };
  }, threads, slow, flaky);
  const t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(1); await page.goto(url(seed), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in' && !b.disabled), { timeout: 60000 }); const go = sec();
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Go in').click()); await page.waitForFunction(() => window.__sfh?.mode === 'play', { timeout: 60000 });
  const r = await page.evaluate(async () => {
    const { G, Bot } = window.__sfh, bot = new Bot(G, 5), t0 = performance.now(), crossed = [], h = G.onSwap, step = G.step.bind(G); bot.nosy = 0; bot.curious = 0.1; bot.explorer = false; bot.wander = 1; let first = 0, none = 0, dead = 0;
    G.onSwap = (r, a, b) => { h(r, a, b); bot.swapped(r.T, a.s, b.s); if (r.kind === 'hinge') crossed.push(Math.round((performance.now() - t0) / 1000)); }; G.step = (dt) => step(dt, bot.input(dt));
    const tick = setInterval(() => { const s = G.cur.s, on = (q) => !!G.W.link(G.cur, q), any = s.hinges.some(on); if (!any) none += 0.1; else if (!first) first = (performance.now() - t0) / 1000; const q = s.hinges.find((q) => q.cells.includes(G.cell)); if (q && !on(q)) dead += 0.1; }, 100);
    await new Promise((ok) => setTimeout(ok, 40000)); clearInterval(tick); const ways = G.cur.s.hinges.filter((q) => q.innerOpen); return { waysOut: ways.length, leadSomewhere: ways.filter((q) => G.W.link(G.cur, q)).length, firstWayOutReady: +first.toFixed(1), noWayOutReady: +none.toFixed(1), stoodAtDeadEnd: +dead.toFixed(1), crossed, built: G.W.built, brokenAtFirst: G.W.refused.length, buildMs: Math.round(G.W.buildMs / G.W.built) };
  });
  console.log(`${threads} threads, ${slow}x as slow: could go in after ${go} s`, JSON.stringify(r)); const own = errors.filter((e) => !e.includes('broken on purpose')); const since = 40 - (r.crossed.at(-1) ?? 0); console.log(own.length || (since > 15 && slow <= 4 && r.leadSomewhere < r.waysOut) ? 'FAIL ' + own.slice(0, 3).join(' | ').slice(0, 600) : 'slow: ok');
} finally { await browser.close(); }
