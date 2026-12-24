// how loud is this sound, and what does it look like over time? node tools/hear.mjs 12 "S.muzak(o,t,0,.5)" ["another one" …] [--wav out.wav]
// o: where it goes, t: when it begins (0.1). The number is how many seconds are looked at. Prints mean and peak in dB and one digit per half second
import { open } from '../test/browser.mjs';
import { writeFileSync } from 'node:fs';
const args = process.argv.slice(2), w = args.indexOf('--wav'), wav = w >= 0 ? args.splice(w, 2)[1] : null, [sec, ...code] = args; const { browser, page, errors } = await open({ w: 320, h: 200, query: '?manual&nostart', quiet: true });
try {
  const l = await page.evaluate(async ({ sec, code, keep }) => {
    const out = []; for (const c of code) { const x = new OfflineAudioContext(1, 44100 * sec, 44100), S = new window.__bk.Synth(x), o = x.createGain(); o.connect(x.destination); const end = new Function('S', 'o', 't', 'bk', 'let r = ' + c + '; return r;')(S, o, 0.1, window.__bk); const b = (await x.startRendering()).getChannelData(0); let s = 0, p = 0, n = 0; for (const v of b) { s += v * v; p = Math.max(p, Math.abs(v)); } const line = []; for (let i = 0; i < b.length; i += 22050) { let q = 0; for (let j = i; j < Math.min(b.length, i + 22050); j++) q += b[j] * b[j]; line.push(Math.max(0, Math.min(9, Math.round((10 * Math.log10(q / 22050 + 1e-9) + 65) / 6)))); } void n; out.push({ c, end, mean: 10 * Math.log10(s / b.length + 1e-12), peak: 20 * Math.log10(p + 1e-9), line: line.join(''), data: keep ? Array.from(b, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)) : null }); } return out;
  }, { sec: +sec, code, keep: !!wav });
  for (const q of l) console.log(`${q.c.slice(0, 70)}  mean ${q.mean.toFixed(1)} dB  peak ${q.peak.toFixed(1)} dB  returned ${typeof q.end === 'number' ? q.end.toFixed(2) : q.end}\n   ${q.line}`);
  if (wav && l[0].data) { const d = Int16Array.from(l.flatMap((q) => q.data)), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.byteLength, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(88200, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.byteLength, 40); writeFileSync(wav, Buffer.concat([h, Buffer.from(d.buffer)])); console.log('saved', wav); }
  if (errors.length) console.log('errors', errors.slice(0, 3).join(' | ').slice(0, 400));
} finally { await browser.close(); }
