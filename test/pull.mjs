// What a swap is, in four pictures: behind you a moment ago, ahead of you before, ahead of you after, behind you now.
// node test/pull.mjs out.jpg seed simMinutes cursor [landmark,landmark] [rows] [push]      push: the other way round, the thing is gone
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [out = 'pull.jpg', seed = '1', mins = '20', cursor = '.7', only = '', rows = '4', way = 'pull'] = process.argv.slice(2), { browser, page, errors } = await open({ w: 960, h: 540, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async ({ seed, mins, cursor, only, rows, push }) => {
    const B = window.__bk, G = B.G, D = new B.Director(G, seed), nap = window.nap, t0 = performance.now(), W = 480, H = 270, FOOT = 26; D.cursor = cursor; B.size(960, 540); G.proof = true; const f = D.begin(); while (!f.g) { G.W.tick(); await nap(); } G.enter(f);
    const bot = new B.Bot(G, seed + 5), got = [], h = G.onSwap, swap = G.swap.bind(G); bot.nosy = 0.45; bot.curious = 0.3; bot.wander = 0.6; G.onSwap = (rec, a, b) => { h(rec, a, b); bot.swapped(rec.T, a.s, b.s); };
    const grab = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; G.R.firstExpo = true; for (let i = 0; i < 3; i++) G.render(0.4); c.getContext('2d').drawImage(G.R.canvas, 0, 0, W, H); return c; };
    const ap = (F, x, z) => { const c = [1, 0, -1, 0][F.k], s = [0, 1, 0, -1][F.k]; return [c * x - s * z + F.tx * 1.2, s * x + c * z + F.tz * 1.2]; }, turned = (by, fn) => { const P = G.P, y = P.yaw, p = P.pitch; P.yaw += by; P.pitch = -0.08; G.see(); const v = fn(); P.yaw = y; P.pitch = p; G.see(); return v; };
    G.swap = (b, T, kind, note = '') => { // both sides are photographed at the very moment
      const P = G.P, [bx, bz] = ap(T, P.x, P.z), cell = Math.floor(bz / 1.2) * b.s.w + Math.floor(bx / 1.2), id = push ? note : b.s.tags.attractor, k = b.s.kins.find((k) => k.gone && b.s.room[cell] === k.room), cells = push ? k?.gone : [...b.s.ident.keys()].filter((c) => b.s.ident[c] && b.s.room[c] === b.s.tags.attractorRoom);
      if (got.length >= rows || !(push ? kind === 'push' && k : /kin|empty|natural/.test(kind) && id && b.s.room[cell] === b.s.tags.attractorRoom) || (only && !only.split(',').includes(id))) return swap(b, T, kind, note);
      let x = 0, z = 0; for (const c of cells) { x += (c % b.s.w + 0.5) * 1.2; z += (((c / b.s.w) | 0) + 0.5) * 1.2; } const [ax, az] = ap(B.isoInv(T), x / cells.length, z / cells.length), turn = Math.atan2(ax - P.x, -(az - P.z)) - P.yaw, d = Math.hypot(ax - P.x, az - P.z);
      const before = grab(), was = turned(turn, grab); swap(b, T, kind, note); const after = grab(); let seen = 0; const back = turned(turn, () => { for (const c of cells) if (G.vis.has(c)) seen++; return grab(); });
      if (seen > 1 && d < 9) got.push({ rec: G.swaps[G.swaps.length - 1], id, p: [was, before, after, back] });
    };
    while (G.time < mins * 60 && performance.now() - t0 < 50000 && got.length < rows) { for (let i = 0; i < 20; i++) G.step(1 / 60, bot.input(1 / 60)); if (G.W.pending) await nap(1 / 3); }
    const cv = document.createElement('canvas'), k = cv.getContext('2d'); cv.width = W * 4 + 12; cv.height = (H + FOOT) * Math.max(1, got.length); k.fillStyle = '#e9e2cd'; k.fillRect(0, 0, cv.width, cv.height); k.font = '15px "Courier New", monospace'; const say = ['behind you, a second ago', 'ahead of you, before', 'ahead of you, after', 'behind you now'];
    got.forEach((g, i) => { const Y = i * (H + FOOT); g.p.forEach((c, j) => { k.drawImage(c, j * (W + 4), Y); k.fillStyle = j === 3 ? '#a3221b' : '#2a2620'; k.fillText(say[j], j * (W + 4) + 6, Y + H + 18); }); });
    return { url: cv.toDataURL('image/jpeg', 0.92), n: got.map((g) => `${g.rec.kind} ${g.id} at ${g.rec.t.toFixed(0)} s, ${(g.rec.diff.bad * 100).toFixed(3)}% of pixels changed`), t: G.time };
  }, { seed: +seed, mins: +mins, cursor: +cursor, only, rows: +rows, push: way === 'push' }); writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); console.log(seed, r.n.join('; ') || 'nothing', '- until', r.t.toFixed(0), 's; errors', errors.length, errors[0] ?? '');
} finally { await browser.close(); }
