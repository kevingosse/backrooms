// The stairs that go round as the player meets them: up out of the water, through the floor of somewhere else, and down again, under the
// director. Every time they are moved the picture has to stay as it is.
//   node test/turn.mjs [seed] [times up and down] [out.jpg]
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [seed = 1, want = 4, out] = process.argv.slice(2), { browser, page, errors } = await open({ w: 960, h: 540, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (seed, want, pics) => {
    const B = window.__bk, G = B.G, C = 1.2, nap = () => new Promise((r) => setTimeout(r, 1)), D = new B.Director(G, seed), t0 = performance.now(); B.size(960, 540); G.proof = true; D.enabled.drift = false;
    const p = G.W.request({ seed: seed * 41 + 3, biome: 2, exits: 3, weird: 0.6, twins: 1, attractor: { id: 'spiral', rev: seed % 5 } }, 9); while (!p.g) { G.W.tick(); await nap(); if (p.failed || performance.now() - t0 > 60000) throw new Error('no stairs: ' + (p.failed ? G.W.refused.join(' | ') : 'nothing after a minute')); } G.enter(p);
    const W = 480, H = 270, N = 4, cv = document.createElement('canvas'), c2 = cv.getContext('2d'); let i = 0; cv.width = W * N; cv.height = H * 4; const snap = (t) => { if (!pics || i >= N * 4) return; G.render(0.5); G.render(0.5); c2.drawImage(G.R.canvas, (i % N) * W, ((i / N) | 0) * H, W, H); c2.fillStyle = '#fff'; c2.font = '12px monospace'; c2.fillText(t, (i % N) * W + 6, ((i / N) | 0) * H + 14); i++; };
    const rel = () => { const q = G.cur.s.spiral, x = G.P.x - q.x * C, z = G.P.z - q.z * C; return { q, x, z, r: Math.hypot(x, z), a: ((Math.atan2(z, x) * 180) / Math.PI - 90 * q.k + 720) % 360 }; }, at = (q, r, a) => { const w = ((a + 90 * q.k) * Math.PI) / 180; return [q.x * C + Math.cos(w) * r, q.z * C + Math.sin(w) * r]; };
    { const q = p.s.spiral, [x, z] = at(q, 1.6, 76); B.look(p, { x, z, yaw: ((166 + 90 * q.k + 90) * Math.PI) / 180, pitch: 0 }); G.P.y = -0.48; G.P.eyeY = 1.14; }
    const say = [], hook = G.onSwap; let dir = 1, n = 0, t = 0, laps = 0, since = 0; G.onSwap = (r, a, b) => { const y0 = r.pose.y; hook(r, a, b); say.push({ kind: r.kind, note: r.note, same: a === b, bad: Math.round((r.diff?.bad ?? 0) * 129600), blob: r.diff?.blob ?? 0, mean: +(r.diff?.mean ?? 0).toFixed(3), biome: b.spec.biome, by: r.T.ty, k: r.T.k, y0: +y0.toFixed(2), y1: +G.P.eye.toFixed(2), vis: r.cells, t: Math.round(since) }); if (r.kind === 'turn') { since = 0; laps++; snap(`${r.note} ${r.T.ty} cm, area ${b.spec.biome}`); } };
    while (n < want && since < 60 && performance.now() - t0 < 100000) {
      const { q, r, a } = rel(), y = G.P.y, rim = q.rim / 100; let goal; // where to go next
      if (dir > 0) { if (!q.up && y > rim - 0.16) goal = at(q, 3.4, 84); else goal = at(q, 1.5, a + 25); if (!q.up && r > 3.1) { snap(`out, area ${G.cur.spec.biome}`); dir = -1; n++; since = 0; continue; } }
      else { if (q.up && y < -0.3) { dir = 1; n++; since = 0; snap('at the bottom'); continue; } goal = !q.up && r > 1.95 && y > rim - 0.1 ? at(q, 1.8, 80) : at(q, 1.5, a - 25); }
      const yaw = Math.atan2(goal[0] - G.P.x, -(goal[1] - G.P.z)), look = Math.sin(t * 0.8 + n) * 0.8, turn = Math.abs(Math.sin(t * 0.13)) > 0.93 ? 2.6 : 0; let e = yaw + look + turn - G.P.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); const w = yaw - G.P.yaw;
      G.step(1 / 60, { fwd: Math.cos(w), side: Math.sin(w), run: false, dyaw: Math.max(-0.06, Math.min(0.06, e)), dpitch: (Math.sin(t * 1.1) * 0.6 - G.P.pitch) * 0.05 }); t += 1 / 60; since += 1 / 60; if (G.W.pending) await nap();
    }
    const q = rel(); return { n, laps, say, end: `r ${q.r.toFixed(2)} angle ${q.a.toFixed(0)} y ${G.P.y.toFixed(2)} on ${G.P.winding} dir ${dir} up ${q.q.up}`, notes: D.log.map((q) => `${q.t.toFixed(0)} ${q.what}`).slice(-24), places: G.W.places.size, url: pics ? cv.toDataURL('image/jpeg', 0.9) : '', secs: Math.round((performance.now() - t0) / 1000), game: Math.round(t) };
  }, +seed, +want, !!out);
  if (out) writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); for (const q of r.say) console.log(q.kind !== 'turn' ? `  other: ${q.kind} ${q.note}` : `  ${q.note} (${q.by} cm, turned ${q.k * 90}), eyes ${q.y0} -> ${q.y1}: ${q.same ? 'the same place' : 'area ' + q.biome}, ${q.bad} pixels, ${q.blob} patches, mean ${q.mean}, ${q.vis} cells, after ${q.t} s`); console.log(r.notes.join('\n')); console.log(`${r.n} times out of it, moved ${r.laps} times, ${r.places} places, ${r.game} s in ${r.secs} s, ${r.end}, errors ${errors.length} ${errors[0] ?? ''}`);
  console.log(r.n < want || errors.length || r.say.some((q) => q.blob) ? 'FAIL' : 'turn: ok');
} finally { await browser.close(); }
