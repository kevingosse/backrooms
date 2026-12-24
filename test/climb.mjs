// Corridors that climb: stand somewhere in the blind middle of one, look anywhere, change places, compare the pictures.
//   node test/climb.mjs [seed] [corridors] [out.jpg]
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const { browser, page, errors } = await open({ w: 960, h: 540, query: '?manual&nostart' }), [seed = 1, want = 12, out] = process.argv.slice(2);
try {
  const r = await page.evaluate(async (seed, want) => {
    const B = window.__bk, G = B.G, C = 1.2, ready = async (p) => { const t0 = performance.now(); while (!p.g && !p.failed) { G.W.tick(); await new Promise((r) => setTimeout(r, 4)); if (performance.now() - t0 > 400000) throw new Error('timeout'); } return !p.failed; };
    let rnd = seed * 7919; const rand = () => { rnd = (Math.imul(rnd, 48271) >>> 0) % 2147483647; return rnd / 2147483647; }; G.proof = true; const o = [], t0 = performance.now(); let worst = null;
    for (let i = 0; o.length < want && performance.now() - t0 < 300000; i++) {
      const p = G.W.request({ seed: seed * 1000 + i, biome: (seed + i) % 10, exits: 4, weird: 0.6 }); if (!(await ready(p))) continue; G.enter(p);
      for (const h of p.s.hinges) {
        if (!h.innerOpen || !h.cells.some((c) => p.s.tilt[c])) continue; let l = null; for (let k = 0; k < 3000 && !(l = G.W.link(p, h))?.b.g; k++) { G.W.tick(); await new Promise((r) => setTimeout(r, 5)); } if (!l?.b?.g || o.length >= want) continue;
        let bad = 0, n = 0, blob = 0, no = 0; for (let q = 0; q < 8; q++) {
          const c = h.closed[Math.floor(rand() * h.closed.length)], x = ((c % p.s.w) + 0.15 + rand() * 0.7) * C, z = (((c / p.s.w) | 0) + 0.15 + rand() * 0.7) * C; B.look(p, { x, z, yaw: rand() * 6.28 - 3.14, pitch: q % 3 ? rand() * 0.5 - 0.3 : rand() * 2 - 1 }); p.free = { k: 0, tx: Math.floor(rand() * 90), tz: Math.floor(rand() * 90), ty: Math.floor(rand() * 900) - 300 };
          if (!G.same(l.b, l.T)) { no++; continue; } let d = null; const keep = G.onSwap; G.onSwap = (e) => { d = e.diff; }; G.evidence = null; G.swap(l.b, l.T, 'hinge'); G.onSwap = keep; n++; bad = Math.max(bad, Math.round(d.bad * 129600)); if (d.blob >= blob) { blob = d.blob; if (!worst || d.bad > worst.d) worst = { d: d.bad, A: Array.from(G.latest.A), Z: Array.from(G.latest.Z), what: `seed ${seed * 1000 + i} biome ${p.spec.biome} at ${(x / C).toFixed(1)},${(z / C).toFixed(1)}` }; }
        }
        o.push({ what: `${p.spec.seed} biome ${p.spec.biome}`, by: l.T.ty, n, no, pixels: bad, patches: blob }); break;
      }
    }
    if (worst) { const c = document.createElement('canvas'); c.width = 960; c.height = 270; const x = c.getContext('2d'); [worst.A, worst.Z].forEach((a, k) => { const im = x.createImageData(480, 270); for (let i = 0; i < 129600; i++) { for (let j = 0; j < 3; j++) im.data[i * 4 + j] = a[i * 4 + j]; im.data[i * 4 + 3] = 255; } x.putImageData(im, k * 480, 0); }); worst = { what: worst.what, url: c.toDataURL('image/jpeg', 0.9) }; }
    return { o, worst };
  }, +seed, +want);
  if (out && r.worst) writeFileSync(out, Buffer.from(r.worst.url.split(',')[1], 'base64'));
  for (const q of r.o) console.log(`${q.what}: ${q.by > 0 ? '+' : ''}${q.by} cm, ${q.n} jumps, most ${q.pixels} pixels of 129600, ${q.patches} patches${q.no ? `, ${q.no} not possible` : ''}`);
  const bad = r.o.filter((q) => q.patches || q.pixels > 40 || !q.n); console.log('worst', r.worst?.what); console.log('errors', errors.length, errors.slice(0, 3).join('\n')); console.log(bad.length || errors.length || r.o.length < want * 0.6 ? 'FAIL' : 'climb: ok');
} finally { await browser.close(); }
