// whoever is on the other side: of a pane of ground glass, of a door, of a telephone line. node test/beyond.mjs out.jpg [areas 1,2,5,9]
// Somebody walks up to each of them, waits, looks away, and goes round to the other side. What happens has to happen in that order,
// it has to be visible, and as long as it is, nothing may be exchanged for something that only looks the same
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [out = 'beyond.jpg', areas = '1,2,5,9'] = process.argv.slice(2), { browser, page, errors } = await open({ w: 1280, h: 720, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (areas) => {
    const B = window.__bk, G = B.G, nap = () => new Promise((r) => setTimeout(r, 2)), W = 480, H = 270, N = 6, shots = [], log = [], bad = [], still = { fwd: 0, side: 0, run: false, dyaw: 0, dpitch: 0 }; B.size(1280, 720);
    const small = document.createElement('canvas'); small.width = 320; small.height = 180; const sx = small.getContext('2d', { willReadFrequently: true }), grab = () => { G.render(1 / 60); sx.drawImage(G.R.canvas, 0, 0, 320, 180); return sx.getImageData(0, 0, 320, 180).data; }, diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; };
    const snap = (t) => { G.render(1 / 60); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(G.R.canvas, 0, 0, W, H); x.font = '12px monospace'; x.fillStyle = '#f33'; x.fillText(t, 5, 13); shots.push(c); }, no = (t) => bad.push(t);
    const run = async (sec, f) => { for (let i = 0; i < sec * 60; i++) { G.step(1 / 60, { ...still, ...(f ? f(i / 60) : {}) }); if (i % 6 === 0) G.render(1 / 60); if (i % 30 === 0) { G.W.tick(); await nap(); } } }, until = async (f, sec) => { for (let i = 0; i < sec * 5; i++) { if (f()) return true; await run(0.2); } return f(); };
    /** a place in this area with one of those in it */
    const find = async (b, what) => { for (let from = 1; from < 60; from += 6) { const l = []; for (let i = 0; i < 6; i++) l.push(G.W.request({ seed: from + i, biome: b, exits: 3, weird: 0.5 }, 9)); const since = performance.now(); while (l.some((p) => !p.g && !p.failed)) { G.W.tick(); await nap(); if (performance.now() - since > 400000) throw new Error('timeout'); } const p = l.find((q) => q.s && what(q.s)); for (const q of l) if (q !== p) G.W.drop(q); if (p) { p.keep = true; return p; } } return null; };
    const fresh = (p, n) => { G.anew(7); const D = new B.Director(G, 5); D.enabled.drift = D.enabled.lure = false; G.W.adopt ? 0 : 0; G.enter(p); G.fade = 1; const A = G.across; A.n = n; A.update(0); return A; };
    for (const b of areas.split(',').map(Number)) {
      const p = await find(b, (s) => s.props.some((o) => o.type === 'frosted')); if (!p) { no(b + ' has no glass'); continue; } const name = `${b}:${p.spec.seed}`;
      for (const row of [0, 1]) {
        const A = fresh(p, row), g = A.here.g; if (!g) { no(name + ' the glass is not one'); break; } const seq = [], put = (side, d, u, off = 0) => { B.look(p, { x: g.x - g.ix * side * (0.08 + d) + g.rx * u, z: g.z - g.iz * side * (0.08 + d) + g.rz * u, yaw: Math.atan2(g.ix * side, -g.iz * side) + off, pitch: -0.05 }); G.fade = 1; }, mark = () => { if (seq.at(-1) !== g.k) seq.push(g.k); };
        /** how much of the picture is them */
        const them = () => { const a = grab(), was = A.pane; A.pane = () => { const q = was.call(A); return q && { ...q, folk: [], hands: [] }; }; const c = grab(); A.pane = was; return diff(a, c); };
        put(1, 2.6, 0.2); await run(0.1); if (!G.showsElsewhere()) no(name + ' it can be exchanged while it is in view'); mark();
        if (row) { await run(2.6); put(1, 2.6, 0.2, Math.PI); await run(1.2); put(1, 2.6, 0.2); await run(0.4); mark(); const n = them(); snap(`${name} all of them, ${g.who.length}`); if (g.k !== 11 || g.who.length < 2 || n < 60) no(`${name} not all of them: ${g.k}, ${g.who.length}, ${n} pixels`); await run(1.5); put(1, 0.7, 0, Math.PI); await run(0.8); mark(); put(1, 0.7, 0); await run(0.2); if (g.who.length || them()) no(name + ' they are still there'); snap(name + ' and nobody'); log.push(`${name} row ${seq.join(' ')}, ${n} pixels, looked at for ${A.met.row.toFixed(1)} s`); continue; }
        if (!(await until(() => g.k === 2, 14))) no(name + ' nobody comes'); mark(); await run(1.5); const n1 = them(); snap(`${name} somebody, ${n1} pixels`); if (n1 < 25) no(`${name} one cannot see them: ${n1}`); put(1, 0.75, 0.05); if (!(await until(() => g.k === 3 && g.hand > 0.95, 12))) no(name + ' no hand'); mark(); await run(1.6); const n2 = them(); snap(`${name} a hand, ${n2} pixels`); if (n2 < 900) no(`${name} the hand is missing: ${n2}`);
        put(1, 0.75, 0.05, Math.PI); await run(0.9); put(1, 0.75, 0.05); await run(0.3); mark(); if (them()) no(name + ' they are still on the other side'); snap(name + ' nobody, and where it was'); if (!g.prints.length) no(name + ' no print'); put(-1, 2.2, 0.3); await run(0.6); mark(); const n3 = them(); snap(`${name} from the other side, ${n3} pixels`); if (g.k !== 6 || n3 < 60) no(`${name} nobody where they stood: ${g.k}, ${n3}`);
        put(-1, 1.1, 0.1); await until(() => g.hand > 0.95, 8); await run(1); snap(name + ' the same hand'); if (g.hand < 0.95) no(name + ' no hand from here'); put(-1, 1.1, 0, Math.PI); await run(0.8); mark(); put(-1, 1.1, 0); await run(0.2); if (g.k !== 7 || them()) no(name + ' it does not end'); const m = A.met; for (const [k, t] of [['who', 2.4], ['hand', 1.4], ['were', 1.6]]) if (m[k] < t) no(`${name} ${k} only for ${m[k].toFixed(1)} s`);
        log.push(`${name} glass ${seq.join(' ')}, pixels ${n1} ${n2} ${n3}, heard ${A.heard.map((h) => h.k).join(' ')}`);
      }
      G.W.drop(p);
    }
    { // --- a door
      const p = await find(3, (s) => s.props.some((o) => o.p.glim)); if (!p) no('no door'); else { const A = fresh(p, 0), d = A.here.d, name = `3:${p.spec.seed}`, put = (q, off = 0) => { B.look(p, { x: d.x + d.nx * q + d.rx * 0.1, z: d.z + d.nz * q + d.rz * 0.1, yaw: Math.atan2(-d.nx, d.nz) + off, pitch: -Math.atan(1.5 / q) }); G.fade = 1; }, seq = [];
        put(1.3); await run(0.2); const lit = grab(); snap(name + ' a door'); put(2.4); await until(() => d.k === 2, 12); seq.push(d.k); put(1.3); await run(0.3); const n1 = diff(lit, grab()); snap(`${name} two feet, ${n1} pixels`); if (d.k !== 2 || n1 < 40) no(`${name} no feet: ${d.k}, ${n1}`); if (!G.showsElsewhere()) no(name + ' it can be exchanged'); await until(() => d.k === 3, 9); seq.push(d.k); await run(0.2); const n2 = diff(lit, grab()); snap(`${name} dark, ${n2} pixels`); if (d.k !== 3 || A.lit || n2 < 150) no(`${name} it does not go dark: ${d.k}, ${n2}`);
        put(3.5, Math.PI); await until(() => d.k === 4, 9); seq.push(d.k); if (d.k !== 4 || !A.lit) no(name + ' it stays dark'); log.push(`${name} door ${seq.join(' ')}, pixels ${n1} ${n2}, heard ${A.heard.map((h) => h.k).join(' ')}`); G.W.drop(p); }
    }
    { // --- a telephone
      const p = await find(1, (s) => s.props.some((o) => o.p.off)); if (!p) no('no telephone'); else { const A = fresh(p, 0), c = A.call, a = (c.p.yaw * Math.PI) / 180, name = `1:${p.spec.seed}`; B.look(p, { x: c.p.x + Math.sin(a) * 0.95, z: c.p.z - Math.cos(a) * 0.95, yaw: a + Math.PI, pitch: -0.45 }); G.fade = 1; await run(1); snap(name + ' ' + c.p.type); if (c.k) no(name + ' nobody there'); await run(12); const h = A.heard.map((q) => q.k).filter((k) => k === 'breath' || k === 'hang').join(' '); if (!c.k || h !== 'breath hang') no(`${name} they do not hang up: ${c.k} ${h}`); log.push(`${name} telephone ${h}, listened for ${A.met.call.toFixed(1)} s`); }
    }
    const c = document.createElement('canvas'); c.width = W * N; c.height = H * Math.ceil(shots.length / N); const x = c.getContext('2d'); shots.forEach((q, k) => x.drawImage(q, (k % N) * W, ((k / N) | 0) * H)); return { url: c.toDataURL('image/jpeg', 0.9), log, bad };
  }, areas);
  writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); console.log(r.log.join('\n')); console.log(r.bad.length ? 'FAILED ' + r.bad.join(', ') : 'beyond: ok', 'errors', errors.length, errors.slice(0, 2).join('\n')); process.exitCode = r.bad.length || errors.length ? 1 : 0;
} finally { await browser.close(); }
