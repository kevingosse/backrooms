// how loud single sounds are, mean and peak in dB over 20 s: node tools/loud.mjs control,tv,parts (ids from VOICES and NOISES in src/audio/sound.ts)
import { open } from '../test/browser.mjs';
const [ids = 'control'] = process.argv.slice(2), { browser, page } = await open({ w: 320, h: 180, query: '?manual&nostart', quiet: true });
try {
  console.log(await page.evaluate(async (ids) => {
    const B = window.__bk, o = [], db = (v) => (20 * Math.log10(v + 1e-9)).toFixed(0);
    for (const id of ids) for (const rev of B.VOICES[id] ? [0, 1, 3] : [0]) {
      const c = new OfflineAudioContext(1, 48000 * 24, 48000), S = new B.Synth(c), own = !!B.VOICES[id], v = own ? { k: 0 } : {}, n = { rev, los: true, d: 2, x: 0, z: 0, k: 0, v: 0 }; let t = 0.05, f = B.VOICES[id] ?? B.NOISES[id]?.f; if (!f) { o.push(id + ' ?'); continue; }
      try { for (let i = 0; i < 90 && t < 20; i++) { const e = f(S, c.destination, t, v, n); n.k++; t += Math.max(0.2, e); } } catch (e) { o.push(id + ' ' + e.message); continue; }
      const x = (await c.startRendering()).getChannelData(0); let pk = 0, s = 0, at = 0; for (let i = 48000 * 2; i < 48000 * 20; i++) { const a = Math.abs(x[i]); if (a > pk) { pk = a; at = i / 48000; } s += a * a; } const secs = []; for (let q = 2; q < 20; q += 2) { let p = 0; for (let i = q * 48000; i < (q + 2) * 48000; i++) p = Math.max(p, Math.abs(x[i])); secs.push(db(p)); } o.push(`${id.padEnd(9)} ${rev}  mean ${db(Math.sqrt(s / (48000 * 18)))}  peak ${db(pk)} at ${at.toFixed(1)}   ${secs.join(' ')}`);
    }
    return o.join('\n');
  }, ids.split(',')));
} finally { await browser.close(); }
