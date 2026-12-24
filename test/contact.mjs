// contact sheet: node test/contact.mjs out.jpg seed "0,1,2" viewsPerSheet [attractorId,...]
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [out, seed = '1', biomes = '0,1,2,3,4,5,6,7,8,9,10,11,12,13,14', views = '4', attr = '', cw = '480'] = process.argv.slice(2);
const { browser, page, errors } = await open({ w: 1280, h: 720, query: '?manual&nostart' });
try {
  const url = await page.evaluate(async ({ seed, biomes, views, attr, cw }) => {
    const B = window.__bk, G = B.G, CW = cw, CH = Math.round(CW * 9 / 16); B.size(1280, 720);
    const items = attr.length ? attr.map((a, i) => { const [id, rev] = a.split(':'); return { seed: seed + i * 7, biome: B.ATTRACTORS[id].home ?? B.ATTRACTORS[id].biome, exits: 2, weird: 0.6, attractor: { id, rev: +(rev || 0) } }; }) : biomes.map((b, i) => ({ seed: seed + i * 7, biome: b, exits: 3, weird: 0.6 }));
    const ps = items.map((s) => G.W.request(s)); const t0 = performance.now(); while (ps.some((p) => !p.g && !p.failed)) { G.W.tick(); await new Promise((r) => setTimeout(r, 4)); if (performance.now() - t0 > 400000) throw new Error('timeout'); }
    const c = document.createElement('canvas'); c.width = CW * views; c.height = CH * ps.length; const x = c.getContext('2d'); x.font = '12px monospace';
    const info = [];
    ps.forEach((p, row) => {
      if (p.failed) return; const poses = B.poses(p, views, seed + row, !!attr.length);
      poses.forEach((q, i) => { B.look(p, q); for (let k = 0; k < 2; k++) G.render(0.5); x.drawImage(G.R.canvas, i * CW, row * CH, CW, CH); x.fillStyle = '#fff'; x.fillText(`${p.spec.attractor ? p.spec.attractor.id : 'b' + p.spec.biome} s${p.spec.seed} ${q.x.toFixed(1)},${q.z.toFixed(1)} ${(q.yaw * 57.3).toFixed(0)}`, i * CW + 5, row * CH + 13); });
      info.push(`${p.spec.attractor ? p.spec.attractor.id : p.spec.biome}: gen ${p.g.b.ms.gen} mesh ${p.g.b.ms.mesh} bake ${p.g.b.ms.bake} atlas ${p.g.h} MB ${(p.g.bytes / 1e6).toFixed(1)} props ${p.s.props.length} anchors ${p.s.anchors.length}`);
    });
    return { url: c.toDataURL('image/jpeg', 0.9), info };
  }, { seed: +seed, biomes: biomes.split(',').map(Number), views: +views, attr: attr ? attr.split(',') : [], cw: +cw });
  writeFileSync(out, Buffer.from(url.url.split(',')[1], 'base64')); console.log(url.info.join('\n')); console.log('errors', errors.length);
} finally { await browser.close(); }
