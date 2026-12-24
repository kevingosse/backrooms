// Halls without walls: somebody walks across the seams of each area's, and every time they are put back into the block in the
// middle the picture before is compared with the picture after. Can they get out again?
// node test/endless.mjs [areas] [out.jpg]      e.g. 1,2 or, with seeds of their own, 7:8,8:12. WANT=beach: a certain kind of hall
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const areas = (process.argv[2] ?? '0,1,2,3,4,5,6,7,8,9,10,11,12,13,14').split(',').map((q) => q.split(':').map(Number)), out = process.argv[3], { browser, page, errors } = await open({ w: 960, h: 540, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (areas, shots, evidence, want) => {
    const B = window.__bk, G = B.G, nap = window.nap, say = [], t0 = performance.now(), W = 480, H = 270; B.size(960, 540); const cv = document.createElement('canvas'); cv.width = W * 3; cv.height = H * areas.length; const x = cv.getContext('2d');
    G.W.expand = () => {}; const ps = areas.map(([b, s]) => G.W.request({ seed: s ?? 40 + b, biome: b, exits: 3, weird: 0.5, field: true, ...(want ? { want: [want] } : {}) }, 9)); for (const p of ps) p.keep = true;
    for (const [i, p] of ps.entries()) {
      while (!p.g) { G.W.tick(); await nap(); if (p.failed || performance.now() - t0 > 40000) throw new Error('no hall for area ' + areas[i].join(':')); } G.proof = true; G.evidenceAt = +evidence; const before = G.onSwap, seams = []; const bot = new B.Bot(G, i + 1); bot.wander = 1; bot.nosy = 0.2; bot.run = true; G.onSwap = (r, a, b) => { bot.swapped(r.T, a.s, b.s); seams.push(r); }; G.enter(p);
      const s = p.s, t = s.tile, T0 = G.time; let far = 0, d = 0, ox = G.P.x, oz = G.P.z, stuck = 0, sx = G.P.x, sz = G.P.z, wx = 0, wz = 0, up = null, lost = 0; // walk straight on across the seams, turning at whatever is in the way. Out of a pit by the stairs, and where there are walls with holes in them by whatever way leads into the next block
      const beyond = (e) => (c) => { const X = c % s.w, Z = (c / s.w) | 0; return !s.tilt[c] && (e === 0 ? Z < t.z - 1 : e === 1 ? X > t.x + t.w : e === 2 ? Z > t.z + t.h : X < t.x - 1); };
      for (let k = 0; k < 60 * 75 && G.time - T0 < 75 && performance.now() - t0 < 44000; k++) {
        const q = G.P; if (k % 60 === 0 && !up && s.floorH[G.cell] < -40) up = bot.route(G.cell, (c) => s.floorH[c] > -5 && !s.tilt[c]); while (up && up.length && Math.hypot((up[0] % s.w + 0.5) * 1.2 - q.x, ((up[0] / s.w | 0) + 0.5) * 1.2 - q.z) < 0.4) up.shift(); if (up && (!up.length || k % 2400 === 2399)) up = null;
        const y = up ? Math.atan2((up[0] % s.w + 0.5) * 1.2 - q.x, q.z - ((up[0] / s.w | 0) + 0.5) * 1.2) : d * Math.PI / 2 + 0.13 + Math.sin(k * 0.011) * 0.5, e = Math.atan2(Math.sin(y - q.yaw), Math.cos(y - q.yaw)), n = seams.length; G.step(1 / 60, { fwd: up && Math.abs(e) > 0.6 ? 0 : 1, side: 0, run: !up || Math.abs(e) < 0.3, dyaw: Math.max(-3, Math.min(3, e * 4)) / 60, dpitch: 0 });
        if (seams.length > n) { up = null; lost = 0; const S = seams.at(-1).T; wx -= S.tx * 1.2; wz -= S.tz * 1.2; } far = Math.max(far, Math.hypot(G.P.x + wx - ox, G.P.z + wz - oz));
        if (k % 30 === 29) { if (Math.hypot(G.P.x + wx - sx, G.P.z + wz - sz) < 0.7) { d = (d + 1 + ((k * 7) % 2) * 2) & 3; stuck++; if (++lost > 2) for (let i = 0, a = null; i < 4 && !a; i++) if ((a = bot.route(G.cell, beyond((d + i) & 3)))) { up = a; d = (d + i) & 3; lost = 0; } } sx = G.P.x + wx; sz = G.P.z + wz; } if (k % 600 === 0 && k / 600 < 3) { G.render(0.4); G.render(0.4); x.drawImage(G.R.canvas, (k / 600) * W, i * H, W, H); } if (k % 60 === 0) await nap(); }
      G.onSwap = before; const at = [Math.floor(G.P.x / 1.2), Math.floor(G.P.z / 1.2)], F = B.flood(p.g.b, [[G.P.x, G.P.z]]), ways = s.hinges.map((h) => h.cells.some((c) => B.reachedIn(F, c)));
      const bad = seams.filter((q) => q.diff.blob || q.diff.bad > 4.5e-4 || q.diff.mean > 0.05); say.push({ area: areas[i].join(':'), kind: s.rooms.find((q) => q.hall).hall.kind, seams: seams.length, worst: Math.round(Math.max(0, ...seams.map((q) => q.diff.bad)) * 129600), bad: bad.length, metres: Math.round(far), turns: stuck, inside: at[0] >= t.x - 1 && at[0] <= t.x + t.w && at[1] >= t.z - 1 && at[1] <= t.z + t.h, ways: ways.filter(Boolean).length + '/' + ways.length, sec: Math.round(G.time - T0) });
    }
    let torn = ''; if (G.evidence) { const E = G.evidence, w = 480, h = E.A.length / 4 / w, c = document.createElement('canvas'); c.width = w * 3; c.height = h; const q = c.getContext('2d'), D = new Uint8ClampedArray(E.A.length); for (let i = 0; i < D.length; i += 4) { for (let j = 0; j < 3; j++) D[i + j] = Math.abs(E.A[i + j] - E.Z[i + j]) * 6; D[i + 3] = 255; } [E.A, E.Z, D].forEach((a, i) => q.putImageData(new ImageData(new Uint8ClampedArray(a), w, h), i * w, 0)); torn = c.toDataURL('image/png'); say.push({ torn: E.rec.diff, pose: E.rec.pose, T: E.rec.T }); }
    return { say, torn, url: shots ? cv.toDataURL('image/jpeg', 0.9) : '' };
  }, areas, !!out, process.env.EVIDENCE ?? 5e-3, process.env.WANT ?? ''); // EVIDENCE=1e-4 shows what even the smallest differences are
  if (out) writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); if (r.torn) { const f = join(tmpdir(), 'torn-seam.png'); writeFileSync(f, Buffer.from(r.torn.split(',')[1], 'base64')); console.log('worst seam: before, after, difference x6:', f, JSON.stringify(r.say.pop())); } for (const q of r.say) console.log(JSON.stringify(q)); const ok = !errors.length && r.say.length === areas.length && r.say.every((q) => q.seams > 0 && !q.bad && q.inside && q.ways.split('/')[0] === q.ways.split('/')[1]);
  console.log('errors', errors.length, errors[0] ?? ''); console.log('endless:', ok ? 'ok' : 'FAIL'); process.exitCode = ok ? 0 : 1;
} finally { await browser.close(); }
