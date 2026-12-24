// turntable contact sheet of individual props: node test/props.mjs out.jpg "dog:v=0;dog:v=1;car" [cols] [dist]
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [out, list, cols = '6', cw = '320'] = process.argv.slice(2);
const { browser, page, errors } = await open({ w: 640, h: 480, query: '?manual&nostart' });
try {
  const url = await page.evaluate(async ({ list, cols, cw }) => {
    const B = window.__bk, G = B.G, CW = cw, CH = Math.round(cw * 0.75); B.size(800, 600);
    const items = list.split(';').map((q) => { const [t, a = ''] = q.split(':'); const p = {}; for (const kv of a.split(',')) if (kv) { const [k, v] = kv.split('='); p[k] = isNaN(+v) ? v : +v; } return { t, p, raw: q }; });
    const place = await B.gallery(items); const c = document.createElement('canvas'); c.width = CW * cols; c.height = CH * Math.ceil(items.length / cols); const x = c.getContext('2d'); x.font = '12px monospace'; x.fillStyle = '#fff';
    items.forEach((it, i) => { B.galleryLook(place, i, it); for (let k = 0; k < 2; k++) G.render(0.5); x.drawImage(G.R.canvas, (i % cols) * CW, Math.floor(i / cols) * CH, CW, CH); x.fillText(it.raw.slice(0, 44), (i % cols) * CW + 4, Math.floor(i / cols) * CH + 13); });
    return c.toDataURL('image/jpeg', 0.9);
  }, { list, cols: +cols, cw: +cw });
  writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log('saved', out, 'errors', errors.length);
} finally { await browser.close(); }
