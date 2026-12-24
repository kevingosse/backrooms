// a room with an identity from chosen places: node tools/stand.mjs out.jpg id seed cols width "rev:x,z,tx,ty,tz[,eye];…" (cells from the corner of the room; ty, eye in m)
import { open } from '../test/browser.mjs';
import { writeFileSync } from 'node:fs';
const [out, id, seed = '5', cols = '3', cw = '640', list = ''] = process.argv.slice(2), { browser, page, errors } = await open({ w: 1600, h: 900, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async ({ id, seed, cols, CW, list }) => {
    const B = window.__bk, G = B.G, nap = () => new Promise((r) => setTimeout(r, 2)), t0 = performance.now(), CH = Math.round((CW * 9) / 16), cv = document.createElement('canvas'), c = cv.getContext('2d'); B.size(1600, 900); const items = list.split(';').map((q) => { const [rev, a] = q.split(':'); return [+rev, ...a.split(',').map(Number)]; }); cv.width = CW * cols; cv.height = CH * Math.ceil(items.length / cols); const places = new Map(); let i = 0;
    for (const [rev, a, b, u, y, v, eye = 1.62] of items) {
      if (!places.has(rev)) { const p = G.W.request({ seed, biome: B.ATTRACTORS[id].biome, exits: 3, weird: 0.5, attractor: { id, rev } }, 9); while (!p.g) { G.W.tick(); await nap(); if (p.failed) throw new Error('failed ' + p.failed); if (performance.now() - t0 > 60000) throw new Error('timeout'); } places.set(rev, p); }
      const p = places.get(rev), s = p.s, R = s.rooms.find((r) => r.id === s.tags.attractorRoom), x = (R.x0 + a) * 1.2, z = (R.z0 + b) * 1.2, X = (R.x0 + u) * 1.2, Z = (R.z0 + v) * 1.2; B.look(p, { x, z, yaw: Math.atan2(X - x, -(Z - z)), pitch: Math.atan2(y - eye, Math.hypot(X - x, Z - z)) });
      for (let k = 0; k < 8; k++) { if (eye !== 1.62) { G.P.eyeY = eye; } G.render(0.5); } c.drawImage(G.R.canvas, (i % cols) * CW, ((i / cols) | 0) * CH, CW, CH); c.fillStyle = '#f55'; c.font = '13px monospace'; c.fillText(`${id} ${rev} ${a},${b}`, (i % cols) * CW + 6, ((i / cols) | 0) * CH + 15); i++;
    }
    return cv.toDataURL('image/jpeg', 0.92);
  }, { id, seed: +seed, cols: +cols, CW: +cw, list }); writeFileSync(out, Buffer.from(r.split(',')[1], 'base64')); console.log('saved', out, 'errors', errors.length, errors[0] ?? '');
} finally { await browser.close(); }
