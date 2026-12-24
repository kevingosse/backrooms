// the game at its real address, as a visitor gets it: node tools/online.mjs https://… out.jpg [seconds]
import { launch } from '../test/browser.mjs';
const [url, out, secs = '14'] = process.argv.slice(2), browser = await launch({ w: 1280, h: 720 }), page = await browser.newPage(), bad = [], asked = [];
page.on('console', (m) => { if (/error|warn/.test(m.type())) bad.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => bad.push(String(e).slice(0, 300))); page.on('request', (r) => { if (/^https?:/.test(r.url())) asked.push(r.url()); }); page.on('requestfailed', (r) => bad.push('failed: ' + r.url().slice(0, 200)));
try {
  const t0 = Date.now(), got = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForFunction(() => window.__sfh?.G?.cur?.g, { timeout: 60000 }); const title = Date.now() - t0;
  await page.waitForFunction(() => [...document.querySelectorAll('#ui button')].some((b) => !b.disabled), { timeout: 60000 }); const ready = Date.now() - t0; await page.screenshot({ path: out.replace('.jpg', '-title.jpg'), type: 'jpeg', quality: 85 });
  await page.evaluate(() => window.__sfh.enter()); await page.waitForFunction(() => window.__sfh.mode === 'play', { timeout: 60000 });
  await page.keyboard.down('KeyW'); await new Promise((r) => setTimeout(r, +secs * 1000)); await page.keyboard.up('KeyW'); await page.screenshot({ path: out, type: 'jpeg', quality: 85 });
  const r = await page.evaluate(() => { const s = window.__sfh, G = s.G; return { mode: s.mode, time: +G.time.toFixed(1), places: G.W.places.size, builtInWorkers: !G.W.broken, list: `${s.finds.count} of ${s.finds.total}`, title: document.title, secure: isSecureContext }; });
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__sfh?.finds, { timeout: 60000 }); const kept = await page.evaluate(() => window.__sfh.finds.count);
  console.log(JSON.stringify({ http: got.status(), firstPicture: title, canStart: ready, ...r, listAfterReload: kept, requests: [...new Set(asked)], problems: bad }, null, 1));
} finally { await browser.close(); }
