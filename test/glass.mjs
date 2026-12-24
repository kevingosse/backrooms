// walk into a mirror and out again: is the picture right after it the picture right before it? node test/glass.mjs out.jpg [versions 0,1,2,3,4] [any: a mirror in some other room, biome:seed]
// Consecutive frames are compared. While somebody walks they always differ a little; the one in which it happens must not stand out
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [out, revs = '0,2', other = ''] = process.argv.slice(2), { browser, page, errors } = await open({ w: 1280, h: 720, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (revs, other) => {
    const B = window.__bk, G = B.G, nap = () => new Promise((r) => setTimeout(r, 2)), t0 = performance.now(), W = 480, H = 270, N = 6, shots = [], log = [], bad = []; B.size(1280, 720);
    const small = document.createElement('canvas'); small.width = 320; small.height = 180; const sx = small.getContext('2d', { willReadFrequently: true }); const grab = () => { sx.drawImage(G.R.canvas, 0, 0, 320, 180); return sx.getImageData(0, 0, 320, 180).data; };
    const diff = (a, b) => { let m = 0, big = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); m += d; if (d > 60) big++; } return { mean: +((m * 4) / a.length / 3).toFixed(2), big: +((big * 400) / a.length).toFixed(2) }; };
    const snap = (t) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(G.R.canvas, 0, 0, W, H); x.font = '12px monospace'; x.fillStyle = '#f33'; x.fillText(t, 5, 13); shots.push(c); };
    const ready = async (f, what) => { const since = performance.now(); while (!f()) { G.W.tick(); await nap(); if (performance.now() - since > 60000) throw new Error('timeout ' + what); } };
    for (const what of other ? other.split(',') : revs.split(',')) {
      const D = new B.Director(G, 5); D.enabled.drift = D.enabled.lure = false; G.flip = false; const [bm, sd] = other ? what.split(':').map(Number) : [];
      const p = G.W.request(other ? { seed: sd, biome: bm, exits: 3, weird: 0.5, glass: true } : { seed: 5, biome: B.ATTRACTORS.mirror.biome, exits: 3, weird: 0.5, attractor: { id: 'mirror', rev: +what } }, 9); await ready(() => p.g || p.failed, 'place'); if (p.failed) { log.push(what + ' failed'); continue; } p.keep = true; G.enter(p);
      const m = p.s.props.find((o) => o.type === 'mirror' && o.p.floor); if (!m) { log.push(what + ' no mirror'); continue; } const a = (m.yaw * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), still = { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 };
      const deep = () => (G.P.camX - m.x) * nx + (G.P.camZ - m.z) * nz - 0.012; const put = (d, u, off = 0, pitch = -0.04) => { B.look(G.cur, { x: m.x + nx * d - nz * u, z: m.z + nz * d + nx * u, yaw: Math.atan2(-nx, nz) + off, pitch }); G.fade = 1; };
      put(other ? 2 : 4, 0.35); D.think(0.016); if (!other) await ready(() => D.glasses.get(D.marks.get('mirror')?.place.id)?.g, 'glass'); for (let i = 0; i < 40; i++) { G.step(1 / 60, still); if (i % 8 === 0) G.render(1 / 60); } snap(what + ' in front of it');
      for (const off of [0.12, -0.5]) { // straight on, and at an angle
        const from = G.cur, was = G.flip; put(other ? 1.4 : 1.7, off < 0 ? -0.5 : 0.3, off); for (let i = 0; i < 90; i++) { G.step(1 / 60, still); if (i % 6 === 0) G.render(1 / 60); }
        let before = null, n = 0, at = -1; const l = []; for (; n < 240; n++) { const f = G.flip; G.step(1 / 60, { ...still, fwd: 1, dpitch: 0 }); G.render(1 / 60); const now = grab(); if (before) l.push({ ...diff(before, now), d: +deep().toFixed(3), flip: G.flip !== f }); before = now; if (G.flip !== f) { at = l.length - 1; snap(`${what} ${was ? 'out' : 'in'} ${off}: right after`); } else if (at < 0 && deep() < 0.6 && deep() > 0.56) snap(`${what} ${was ? 'out' : 'in'} ${off}: ${deep().toFixed(2)} m`); if (at >= 0 && l.length - at > 45) break; }
        if (at < 0) { log.push(what + ' never got through, ' + deep().toFixed(3)); bad.push('not through'); snap(what + ' stuck'); continue; }
        const near = l.slice(Math.max(0, at - 12), at).concat(l.slice(at + 1, at + 9)), top = Math.max(...near.map((e) => e.mean)), mid = near.map((e) => e.mean).sort((a, b) => a - b)[near.length >> 1]; log.push(`${what} ${was ? 'out' : 'in '} ${String(off).padStart(5)}  change ${l[at].mean} (${l[at].big} %)  around it: middle ${mid}, most ${top}  | ${l.slice(at - 4, at + 5).map((e) => (e.flip ? '*' : '') + e.mean + '@' + e.d).join(' ')}`); if (l[at].mean > Math.max(top * 1.6, mid * 3, 1.5)) bad.push(what + ' ' + off);
        if (!other && G.cur === from) bad.push('same place'); if (G.flip === was) bad.push('not turned');
        for (let i = 0; i < 24; i++) { G.step(1 / 60, { ...still, fwd: 1 }); if (i % 6 === 0) G.render(1 / 60); } snap(`${what} ${was ? 'out' : 'in'}: a little later`);
        if (!was && G.double.state === 0) { put(1.2, 0); const f = G.flip; for (let i = 0; i < 120; i++) G.step(1 / 60, { ...still, fwd: 1 }); G.render(1 / 60); snap(what + ' in their own way: ' + deep().toFixed(2)); if (G.flip !== f || Math.abs(deep() - 0.31) > 0.02) bad.push(what + ' got past themselves, ' + deep().toFixed(3)); G.double.state = 4; }
        put(other ? 2 : 3, 0.2, 0.05); for (let i = 0; i < 50; i++) { G.step(1 / 60, still); if (i % 8 === 0) G.render(1 / 60); } snap(`${what} ${was ? 'out' : 'in'}: looking back, double ${G.double.state}`);
      }
      log.push(`${what} flip ${G.flip} turned ${G.cur.spec.attractor?.turned} rev ${G.cur.spec.attractor?.rev} links ${G.cur.links.size} mark ${D.marks.get('mirror')?.place === G.cur} glass ${D.glasses.get(G.cur.id)?.spec.attractor?.rev}`);
    }
    const c = document.createElement('canvas'); c.width = W * N; c.height = H * Math.ceil(shots.length / N); const x = c.getContext('2d'); shots.forEach((q, k) => x.drawImage(q, (k % N) * W, ((k / N) | 0) * H)); return { url: c.toDataURL('image/jpeg', 0.9), log, bad };
  }, revs, other);
  writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); console.log(r.log.join('\n')); console.log(r.bad.length ? 'FAILED ' + r.bad.join(', ') : 'ok', 'errors', errors.length, errors.slice(0, 2).join('\n')); process.exitCode = r.bad.length || errors.length ? 1 : 0;
} finally { await browser.close(); }
