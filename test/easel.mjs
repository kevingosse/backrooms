// walk to the place a picture is right from, and on into it: node test/easel.mjs out.jpg [versions 0,1,2,3]
// Consecutive frames are compared. While somebody walks they always differ a little; the one in which it becomes real must not stand out
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [out, revs = '0,1,2,3'] = process.argv.slice(2), { browser, page, errors } = await open({ w: 1280, h: 720, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (revs) => {
    const B = window.__bk, G = B.G, nap = () => new Promise((r) => setTimeout(r, 2)), W = 480, H = 270, N = 6, shots = [], log = [], bad = [], still = { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 }; B.size(1280, 720); G.proof = true;
    const small = document.createElement('canvas'); small.width = 320; small.height = 180; const sx = small.getContext('2d', { willReadFrequently: true }), grab = () => { sx.drawImage(G.R.canvas, 0, 0, 320, 180); return sx.getImageData(0, 0, 320, 180).data; };
    const diff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i += 4) m += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return +((m * 4) / a.length / 3).toFixed(2); };
    const snap = (t) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(G.R.canvas, 0, 0, W, H); x.font = '12px monospace'; x.fillStyle = '#f33'; x.fillText(t, 5, 13); shots.push(c); };
    const ready = async (f, what) => { const since = performance.now(); while (!f()) { G.W.tick(); await nap(); if (performance.now() - since > 60000) throw new Error('timeout ' + what); } };
    for (const rev of revs.split(',').map(Number)) {
      const D = new B.Director(G, 5); D.enabled.drift = D.enabled.lure = false; const p = G.W.request({ seed: 5, biome: B.ATTRACTORS.paint.biome, exits: 3, weird: 0.5, attractor: { id: 'paint', rev } }, 9); await ready(() => p.g || p.failed, 'place'); if (p.failed) { bad.push(rev + ' failed'); continue; } p.keep = true; G.enter(p);
      const t = p.s.tags, X = t.artX, Z = t.artZ, far = () => Math.hypot(G.P.x - X, G.P.z - Z); B.look(p, { x: X + 1.5, z: Z + 0.5, yaw: -0.25, pitch: -0.06 }); G.fade = 1; D.think(0.016); await ready(() => D.glasses.get(p.id)?.g, 'what it shows'); for (let i = 0; i < 60; i++) { G.step(1 / 60, still); if (i % 8 === 0) G.render(1 / 60); } snap(`${rev} from the side`);
      // sideways to the mark, looking at the wall all the way
      let before = null, at = -1, n = 0, shown = 9; const l = []; for (; n < 400; n++) {
        const dx = X - G.P.x, dz = Z - G.P.z, d = Math.hypot(dx, dz), c = Math.cos(G.P.yaw), s = Math.sin(G.P.yaw), k = at >= 0 ? 0 : Math.min(1, d * 6); G.step(1 / 60, { ...still, fwd: ((dx * s - dz * c) / (d || 1)) * k, side: ((dx * c + dz * s) / (d || 1)) * k, dyaw: -G.P.yaw * 0.05 }); G.render(1 / 60);
        const now = grab(); if (before) l.push({ m: diff(before, now), d: +far().toFixed(3) }); before = now; for (const q of [1, 0.45, 0.3]) if (far() < q && shown > q) { shown = q; snap(`${rev} ${far().toFixed(2)} m`); } if (G.cur !== p && at < 0) { at = l.length - 1; snap(`${rev} it is real, ${far().toFixed(2)} m`); } if (at >= 0 && l.length - at > 40) break;
      }
      if (at < 0) { bad.push(rev + ' never became real'); log.push(`${rev} never, ${far().toFixed(3)} m, not the same ${G.crooked}`); snap(rev + ' not real'); continue; }
      const near = l.slice(Math.max(0, at - 14), at).concat(l.slice(at + 1, at + 6)), top = Math.max(...near.map((e) => e.m)), rec = G.swaps[G.swaps.length - 1]; log.push(`${rev} change ${l[at].m}, most around it ${top} | ${l.slice(Math.max(0, at - 5), at + 5).map((e, i) => (i === Math.min(5, at) ? '*' : '') + e.m + '@' + e.d).join(' ')} | proof ${JSON.stringify(rec.diff)}`);
      if (l[at].m > Math.max(top * 1.6, 1.5) || rec.kind !== 'paint') bad.push(rev + ' could be seen'); if (rec.diff.blob > 500 || rec.diff.mean > 0.8) bad.push(rev + ' is not the same picture');
      // and on
      const q = G.cur, z0 = G.P.z; for (let i = 0; i < 330; i++) { G.step(1 / 60, { ...still, fwd: 1, dyaw: -G.P.yaw * 0.05 }); if (i % 10 === 0) G.render(1 / 60); if (i === 150) snap(`${rev} two seconds later`); } const went = z0 - G.P.z; snap(`${rev} ${went.toFixed(1)} m further`); if (rev < 3 ? went < 6 : went > 5.2) bad.push(`${rev} went ${went.toFixed(1)} m`);
      for (let i = 0; i < 70; i++) { G.step(1 / 60, { ...still, dyaw: Math.PI / 70 }); if (i % 10 === 0) G.render(1 / 60); } snap(rev + ' looking back'); log.push(`${rev} rev ${G.cur.spec.attractor?.rev} links ${q.links.size} left there ${p.links.size} mark ${D.marks.get('paint')?.place === p} glass ${D.glasses.get(p.id)?.spec.attractor?.rev} kept ${p.keep} ${q.keep}`); if (D.marks.get('paint')?.place !== p) bad.push(rev + ' lost the place'); p.keep = false;
    }
    const c = document.createElement('canvas'); c.width = W * N; c.height = H * Math.ceil(shots.length / N); const x = c.getContext('2d'); shots.forEach((q, k) => x.drawImage(q, (k % N) * W, ((k / N) | 0) * H)); return { url: c.toDataURL('image/jpeg', 0.9), log, bad };
  }, revs);
  writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); console.log(r.log.join('\n')); console.log(r.bad.length ? 'FAILED ' + r.bad.join(', ') : 'ok', 'errors', errors.length, errors.slice(0, 2).join('\n')); process.exitCode = r.bad.length || errors.length ? 1 : 0;
} finally { await browser.close(); }
