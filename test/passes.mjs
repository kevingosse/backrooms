// For every walk through a twin room: how close did the view come to matching, and what spoiled it?
// node test/passes.mjs seed minutes
import { open } from './browser.mjs';
const seed = +(process.argv[2] ?? 1), mins = +(process.argv[3] ?? 12), { browser, page, errors } = await open({ w: 960, h: 540, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (seed, mins) => {
    const B = window.__bk, G = B.G, D = new B.Director(G, seed), nap = window.nap, t0 = performance.now(); B.size(960, 540); D.enabled.lure = false; D.enabled.drift = false;
    const f = D.begin(); while (!f.g) { G.W.tick(); await nap(); } G.enter(f); const bot = new B.Bot(G, seed); bot.nosy = 0.4; bot.wander = 0.75; const h = G.onSwap; G.onSwap = (r, a, b) => { h(r, a, b); bot.swapped(r.T, a.s, b.s); };
    const out = []; let cur = null;
    while (G.time < mins * 60 && performance.now() - t0 < 45000) { for (let i = 0; i < 40; i++) { G.step(1 / 60, bot.input(1 / 60)); if (i % 6) continue; const s = G.cur.s, id = s.room[G.cell], k = s.kins.find((k) => k.room === id); if (!k) { cur = null; continue; }
      const at = k.target < 0 ? G.cur : D.now(k.target), L = D.markOf(at); if (!L || !at.g) continue; if (!cur || cur.k !== k) { cur = { k, id: L.id + (k.target < 0 ? '' : '*'), jobs: s.tags.jobs, n: 0, match: 0, best: 0, in: 0, why: '', cells: k.cells.length, room: 0 }; out.push(cur); const R = s.room; let a = 0; for (let c = 0; c < R.length; c++) if (R[c] === id && s.open[c]) a++; cur.room = a; }
      cur.n++; const T = B.isoInv(k.T), m = B.matchCount(G.vis, s, at.s, T), q = m / G.vis.n, fr = new Set(k.cells); if (fr.has(G.cell)) cur.in++; if (m === G.vis.n) cur.match++; if (q > cur.best) { cur.best = q; const w = {}; for (let j = 0; j < G.vis.n; j++) { const c = G.vis.list[j], x = c % s.w, z = (c / s.w) | 0; if (B.matchAt(s, at.s, T, c)) continue; const t = fr.has(c) ? 'frag' : s.room[c] === id ? 'new' : (s.rooms.find((r) => r.id === s.room[c]) ?? {}).kind; w[t] = (w[t] ?? 0) + 1; } cur.why = Object.entries(w).map(([a, b]) => a + b).join(' '); } }
      if (G.W.pending) await nap(2 / 3); }
    return out.map((c) => `${c.id} [${c.jobs}] fragment ${c.cells} of room ${c.room}: ${c.n} looks, inside ${c.in}, matched ${c.match}, best ${(c.best * 100).toFixed(0)}% ${c.why}`);
  }, seed, mins); console.log('seed', seed, 'passes', r.length, 'errors', errors.length, errors[0] ?? ''); console.log(r.join('\n'));
} finally { await browser.close(); }
