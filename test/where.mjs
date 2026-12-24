// When a swap is not clean: which walls and floors do the differing pixels belong to?
//   node test/where.mjs seed [dial] [least]      least: report swaps with at least so many pixels off by more than 8/255 (5)
//   takes 50 s; LONG=400 gives it 400 s
// "missed": the engine did not know that this could be seen. "DIFFERENT": it knew and compared badly. Otherwise the two places
// are the same there and only look different, so it is the light, or something in the picture that no fingerprint covers.
import { open } from './browser.mjs';
const [seed = '1', dial = '1', least = '5'] = process.argv.slice(2), { browser, page, errors } = await open({ w: 960, h: 540, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async ({ seed, dial, least, limit }) => {
    const B = window.__bk, G = B.G, D = new B.Director(G, seed), nap = window.nap, t0 = performance.now(), C = 1.2, W = 480, H = 270, out = []; let n = 0, worst = 0, was = null;
    B.size(960, 540); D.cursor = dial; G.proof = true; const first = D.begin(); while (!first.g) { G.W.tick(); await nap(); } G.enter(first); first.free = { k: 1, tx: 100003, tz: -70001 }; // as if they had been walking for days
    const bot = new B.Bot(G, seed + 5); bot.nosy = 0.45; bot.curious = 0.3; bot.wander = 0.6; bot.steep = 0.2;
    const capture = G.R.captureLight.bind(G.R); G.R.captureLight = (a, b, T, vis, mix) => { was = new Set(vis.list.slice(0, vis.n)); return capture(a, b, T, vis, mix); };

    /** what does pixel px,py show? Walks through the cells along the ray, furniture is ignored */
    const hit = (s, P, px, py) => {
      const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), cp = Math.cos(P.pitch), sp = Math.sin(P.pitch), F = [sy * cp, sp, -cy * cp], R = [cy, 0, sy], U = [-sy * sp, cp, cy * sp];
      const u = ((px + 0.5) / W * 2 - 1) * G.tanV * G.aspect, v = ((py + 0.5) / H * 2 - 1) * G.tanV, d = [0, 1, 2].map((i) => F[i] + R[i] * u + U[i] * v); let x = P.x, y = P.y, z = P.z, c = Math.floor(z / C) * s.w + Math.floor(x / C);
      for (let i = 0; i < 200; i++) {
        const cx = c % s.w, cz = (c / s.w) | 0, tx = d[0] > 0 ? ((cx + 1) * C - x) / d[0] : d[0] < 0 ? (cx * C - x) / d[0] : 1e9, tz = d[2] > 0 ? ((cz + 1) * C - z) / d[2] : d[2] < 0 ? (cz * C - z) / d[2] : 1e9, t = Math.min(tx, tz), h = y + d[1] * t;
        if (h < s.floorH[c] / 100) return [c, 'floor']; if (h > s.ceilH[c] / 100) return [c, 'ceiling'];
        const side = tx < tz ? (d[0] > 0 ? 1 : 3) : d[2] > 0 ? 2 : 0, q = c + [-s.w, 1, s.w, -1][side], e = [s.eN[c], s.eW[cz * (s.w + 1) + cx + 1], s.eN[c + s.w], s.eW[cz * (s.w + 1) + cx]][side];
        if (!s.open[q] || e === 1) return [c, 'wall ' + 'NESW'[side]]; x += d[0] * t; z += d[2] * t; y = h; c = q; if (y < s.floorH[c] / 100) return [c, 'step']; if (y > s.ceilH[c] / 100) return [c, 'lintel'];
      }
      return [-1, 'nothing'];
    };

    const hook = G.onSwap; G.onSwap = (rec, a, b) => {
      hook(rec, a, b); bot.swapped(rec.T, a.s, b.s); n++; const { A, Z } = G.latest, s = b.s, inv = B.isoInv(rec.T), cells = new Map(); let bad = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, e = Math.max(Math.abs(A[i] - Z[i]), Math.abs(A[i + 1] - Z[i + 1]), Math.abs(A[i + 2] - Z[i + 2])); if (e < 3) continue; if (e > 8) bad++;
        const [c, what] = hit(s, rec.after, x, y); if (c < 0) continue; const cx = c % s.w, cz = (c / s.w) | 0, o = B.isoCZ(inv, cx, cz) * a.s.w + B.isoCX(inv, cx, cz), k = `${what} of ${cx},${cz} in a ${s.rooms.find((r) => r.id === s.room[c])?.kind ?? 'room'}, ${Math.hypot((cx + 0.5) * C - rec.after.x, (cz + 0.5) * C - rec.after.z).toFixed(1)} m away`;
        let q = cells.get(k); if (!q) cells.set(k, (q = { n: 0, max: 0, say: !was.has(o) ? 'missed' : a.s.desc[rec.T.k][o] !== s.desc[0][c] ? 'DIFFERENT' : 'the same' })); q.n++; q.max = Math.max(q.max, e);
      }
      worst = Math.max(worst, bad); if (bad >= least) out.push(`${rec.t.toFixed(0)}s ${rec.kind} ${rec.note}, ${rec.cells} cells in view, ${bad} pixels differ\n` + [...cells].sort((p, q) => q[1].n * q[1].max - p[1].n * p[1].max).slice(0, 5).map(([k, q]) => `    ${q.n} pixels, up to ${q.max}/255: ${k}. ${q.say}`).join('\n'));
    };
    while (performance.now() - t0 < limit && out.length < 14) { for (let i = 0; i < 40; i++) G.step(1 / 60, bot.input(1 / 60)); if (G.W.pending) await nap(2 / 3); }
    return { min: Math.round(G.time / 60), n, worst, out };
  }, { seed: +seed, dial: +dial, least: +least, limit: (+process.env.LONG || 50) * 1000 });
  console.log(`seed ${seed}: ${r.min} minutes, ${r.n} swaps, at worst ${r.worst} of 129600 pixels differ, errors ${errors.length}`); for (const o of r.out) console.log(o); for (const e of errors) console.log('error: ' + e.slice(0, 700));
} finally { await browser.close(); }
