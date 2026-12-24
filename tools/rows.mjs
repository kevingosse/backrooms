// moves as four large pictures each (turned to it before, before, after, turned to it after): node tools/rows.mjs outprefix seeds [seconds] [dial] [id,…]
import { open } from '../test/browser.mjs'; import { writeFileSync } from 'node:fs';
const [out, seeds, secs = '110', dial = '.9', only = ''] = process.argv.slice(2);
for (const seed of seeds.split(',')) {
  const { browser, page, errors } = await open({ w: 1200, h: 675, query: '?manual&nostart', quiet: true });
  try {
    await page.evaluate(({ seed, secs, cursor, only }) => { window.__rows = { done: false, got: [] }; (async () => {
      const B = window.__bk, G = B.G, D = new B.Director(G, seed), nap = window.nap, t0 = performance.now(), W = 1200, H = 675; D.cursor = cursor; B.size(W, H); G.proof = true; const f = D.begin(); while (!f.g) { G.W.tick(); await nap(); } G.enter(f);
      const bot = new B.Bot(G, seed + 5), got = window.__rows.got, h = G.onSwap, swap = G.swap.bind(G); bot.nosy = 0.45; bot.curious = 0.3; bot.wander = 0.6; G.onSwap = (rec, a, b) => { h(rec, a, b); bot.swapped(rec.T, a.s, b.s); };
      const grab = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; G.R.firstExpo = true; for (let i = 0; i < 3; i++) G.render(0.4); c.getContext('2d').drawImage(G.R.canvas, 0, 0, W, H); return c.toDataURL('image/jpeg', 0.94); };
      const ap = (F, x, z) => { const c = [1, 0, -1, 0][F.k], s = [0, 1, 0, -1][F.k]; return [c * x - s * z + F.tx * 1.2, s * x + c * z + F.tz * 1.2]; }, turned = (by, fn) => { const P = G.P, y = P.yaw, p = P.pitch; P.yaw += by; P.pitch = -0.08; G.see(); const v = fn(); P.yaw = y; P.pitch = p; G.see(); return v; };
      G.swap = (b, T, kind, note = '') => {
        const P = G.P, [bx, bz] = ap(T, P.x, P.z), cell = Math.floor(bz / 1.2) * b.s.w + Math.floor(bx / 1.2), id = b.s.tags.attractor, cells = [...b.s.ident.keys()].filter((c) => b.s.ident[c] && b.s.room[c] === b.s.tags.attractorRoom);
        if (!(/kin|empty|natural/.test(kind) && id && b.s.room[cell] === b.s.tags.attractorRoom) || (only && !only.split(',').includes(id))) return swap(b, T, kind, note);
        let x = 0, z = 0; for (const c of cells) { x += (c % b.s.w + 0.5) * 1.2; z += (((c / b.s.w) | 0) + 0.5) * 1.2; } const [ax, az] = ap(B.isoInv(T), x / cells.length, z / cells.length), turn = Math.atan2(ax - P.x, -(az - P.z)) - P.yaw, d = Math.hypot(ax - P.x, az - P.z), from = G.roomBiome?.();
        const before = grab(), was = turned(turn, grab); swap(b, T, kind, note); const after = grab(); let seen = 0; const back = turned(turn, () => { for (const c of cells) if (G.vis.has(c)) seen++; return grab(); });
        const rec = G.swaps[G.swaps.length - 1]; if (seen > 1 && d < 10) got.push({ id, from, kind, t: rec.t, bad: rec.diff.bad, p: [was, before, after, back] });
      };
      while (performance.now() - t0 < secs * 1000) { for (let i = 0; i < 20; i++) G.step(1 / 60, bot.input(1 / 60)); await nap(1 / 3); }
    })().catch((e) => { window.__rows.error = String(e.stack ?? e); }).finally(() => { window.__rows.done = true; }); }, { seed: +seed, secs: +secs, cursor: +dial, only });
    let n = 0; for (;;) { await new Promise((r) => setTimeout(r, 4000)); const r = await page.evaluate((n) => ({ done: window.__rows.done, error: window.__rows.error, more: window.__rows.got.slice(n) }), n);
      for (const g of r.more) { g.p.forEach((u, j) => writeFileSync(`${out}-${seed}-${n}-${j}.jpg`, Buffer.from(u.split(',')[1], 'base64'))); console.log(`${seed}-${n}: ${g.kind} ${g.id} from area ${g.from} at ${g.t.toFixed(0)} s, ${(g.bad * 100).toFixed(4)} % different`); n++; } if (r.done) { if (r.error) console.log(r.error); break; } }
    console.log('seed', seed, 'rows', n, 'errors', errors.length, errors[0] ?? '');
  } finally { await browser.close(); }
}
