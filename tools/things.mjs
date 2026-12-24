// single things from chosen sides: node tools/things.mjs out.jpg cols width "type:k=v,k=v@angle,dist,eye,ty[/angle,dist,eye,ty…];…"
// angle in degrees, 0: straight in front; dist, eye and the height that is looked at in m
import { open } from '../test/browser.mjs';
import { writeFileSync } from 'node:fs';
const [out, cols = '3', cw = '640', list = ''] = process.argv.slice(2), { browser, page, errors } = await open({ w: 1600, h: 900, query: '?manual&nostart', quiet: true });
try {
  const url = await page.evaluate(async ({ list, cols, CW }) => {
    const B = window.__bk, G = B.G, CH = Math.round((CW * 9) / 16), cv = document.createElement('canvas'), c = cv.getContext('2d'); B.size(1600, 900);
    const items = list.split(';').map((q) => { const [a, views] = q.split('@'), [t, l = ''] = a.split(':'), p = {}; for (const kv of l.split(',')) if (kv) { const [k, v] = kv.split('='); p[k] = isNaN(+v) ? v : +v; } return { t, p, raw: a, views: (views ?? '25,2.2,1.62,0.8').split('/').map((v) => v.split(',').map(Number)) }; });
    const n = items.reduce((a, i) => a + i.views.length, 0); cv.width = CW * cols; cv.height = CH * Math.ceil(n / cols); c.font = '13px monospace'; const place = await B.gallery(items), s = place.s; let k = 0;
    items.forEach((it, i) => { const pr = s.props.filter((q) => q.type === it.t && Math.floor(q.z / 1.2 / 8) === i).pop(); for (const [a, d, eye = 1.62, ty = 0.8] of it.views) { const t = (a * Math.PI) / 180, x = pr.x + Math.sin(t) * d, z = pr.z + Math.cos(t) * d; B.look(place, { x, z, yaw: Math.atan2(pr.x - x, -(pr.z - z)), pitch: Math.atan2(ty - eye, d), h: eye - 1.62 }); for (let j = 0; j < 3; j++) G.render(0.5); const X = (k % cols) * CW, Y = Math.floor(k / cols) * CH; c.drawImage(G.R.canvas, X, Y, CW, CH); c.fillStyle = '#fff'; c.fillText(it.raw.slice(0, 50) + ' @' + a, X + 5, Y + 14); k++; } });
    return cv.toDataURL('image/jpeg', 0.93);
  }, { list, cols: +cols, CW: +cw }); writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log('saved', out, 'errors', errors.length, errors.slice(0, 3).join(' | ').slice(0, 600));
} finally { await browser.close(); }
