// a room with an identity, all its versions: node tools/land.mjs out.jpg id 0,1,2,3 [seed]. 1p, 1b: version 1 once it has been washed, see Sheet.dye. 1f2: tipped up towards the south, see gen/topple.ts
import { open } from '../test/browser.mjs';
import { writeFileSync } from 'node:fs';
const [out, id, revs = '0,1,2,3,4', seed = '5'] = process.argv.slice(2), { browser, page, errors } = await open({ w: 1280, h: 720, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (id, revs, seed) => {
    const B = window.__bk, G = B.G, nap = () => new Promise((r) => setTimeout(r, 2)), t0 = performance.now(), W = 700, H = 394, N = 3, cv = document.createElement('canvas'), c = cv.getContext('2d'); B.size(1400, 788); cv.width = W * N; cv.height = H * revs.length; let row = 0; const info = [];
    for (const name of revs) { const rev = parseInt(name), dye = 1 + 'pb'.indexOf(name.slice(-1)), f = name.indexOf('f');
      const p = G.W.request({ seed, biome: B.ATTRACTORS[id].biome, exits: 3, weird: 0.5, attractor: { id, rev, ...(dye ? { dye } : {}), ...(f > 0 ? { fell: +name.slice(f + 1) } : {}) } }, 9); while (!p.g) { G.W.tick(); await nap(); if (p.failed) throw new Error('failed ' + p.failed); if (performance.now() - t0 > 60000) throw new Error('timeout'); }
      const s = p.s, ax = s.tags.ax ?? 0, az = s.tags.az ?? 0, R = s.rooms.find((r) => r.id === s.tags.attractorRoom), D = B.ATTRACTORS[id], x0 = R.x0, z0 = R.z0, w = D.w, h = D.h; info.push([rev, x0, z0, ax, az, s.anchors?.length]);
      const V = [[w / 2, h - 0.8, w / 2, h / 2 - 1], [0.8, 0.8, w * 0.6, h * 0.6], [w - 0.8, h - 0.8, w * 0.4, h * 0.4]]; let i = 0;
      for (const [a, b, u, v] of V) { const x = (x0 + a) * 1.2, z = (z0 + b) * 1.2; B.look(p, { x, z, yaw: Math.atan2((x0 + u) * 1.2 - x, -((z0 + v) * 1.2 - z)), pitch: -0.08 }); for (let k = 0; k < 3; k++) { G.step(0.001, { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 }); G.render(0.5); } c.drawImage(G.R.canvas, i * W, row * H, W, H); c.fillStyle = '#fff'; c.font = '13px monospace'; c.fillText(id + ' ' + name, i * W + 6, row * H + 15); i++; } row++;
    }
    return { url: cv.toDataURL('image/jpeg', 0.88), info };
  }, id, revs.split(','), +seed); writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); console.log(id, JSON.stringify(r.info), 'errors', errors.length, errors[0] ?? '');
} finally { await browser.close(); }
