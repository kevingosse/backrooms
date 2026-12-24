// first proof of the idea: walk through hinges, compare the picture before and after every swap
import { open } from './browser.mjs';
const { browser, page, errors } = await open({ w: 960, h: 540, query: `?manual&seed=${process.argv[2] ?? 5}` });
try {
  const r = await page.evaluate(async (limit) => {
    const B = window.__bk, G = B.G, wait = (f) => new Promise((res, rej) => { const t0 = performance.now(), i = setInterval(() => { if (f()) { clearInterval(i); res(); } else if (performance.now() - t0 > 40000) { clearInterval(i); rej(new Error('timeout')); } }, 10); });
    await wait(() => B.first.g || B.first.failed); if (B.first.failed) return { failed: true };
    G.proof = true; G.enter(B.first); const bot = new B.Bot(G, 3); bot.wander = 1; bot.curious = 0.2; G.onSwap = (r, a, b) => bot.swapped(r.T, a.s, b.s);
    const t0 = performance.now(); let t = 0;
    while (G.swaps.length < 12 && performance.now() - t0 < limit) { for (let i = 0; i < 30; i++) { G.step(1 / 60, bot.input(1 / 60)); t += 1 / 60; } if (G.W.pending) await window.nap(1 / 2); }
    return { sim: t, real: performance.now() - t0, built: G.W.built, avgMs: G.W.buildMs / G.W.built, mb: G.W.gpuBytes / 1e6, places: G.W.places.size, swaps: G.swaps.map((s) => ({ t: +s.t.toFixed(1), kind: s.kind, from: s.from, to: s.to, k: s.T.k, cells: s.cells, ...s.diff })) };
  }, 40000);
  console.log(JSON.stringify(r, null, 0).replace(/\},\{/g, '},\n{')); console.log('errors', errors.length);
} finally { await browser.close(); }
