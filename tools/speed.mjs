// how long a picture takes in the largest view of a hall, at 1920 x 1080 on the real graphics card: node tools/speed.mjs "area:seed[:kind of hall[:f]],…" (f: there is no end to it). PITCH=0.9: looking up
import { open } from '../test/browser.mjs';
const pitch = +(process.env.PITCH ?? 0), seeds = process.argv[2] ?? '1:6,2:23,5:15,4:21,3:15,0:7';
const { browser, page, errors } = await open({ w: 1920, h: 1080, query: '?manual&nostart' });
try {
  const r = await page.evaluate(async ([list, pitch]) => {
    const B = window.__bk, G = B.G, gl = G.R.gl, out = []; G.others.dial = G.above.dial = 1; B.size(1920, 1080);
    const px = new Uint8Array(4), sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    for (const [a, b, want, f] of list) { const biome = +a, seed = +b;
      const p = G.W.request({ seed, biome, exits: 3, weird: 0.6, ...(want ? { want: [want] } : {}), ...(f ? { field: { n: 3 } } : {}) }), t0 = performance.now(); while (!p.g && !p.failed) { G.W.tick(); await new Promise((r) => setTimeout(r, 4)); if (performance.now() - t0 > 30000) throw new Error('timeout'); } if (p.failed) { out.push(`${biome}:${seed} failed`); continue; }
      const s = p.s, hall = s.rooms.filter((q) => q.hall).sort((a, b) => b.area - a.area)[0], V = new B.VisibleSet(), l = []; for (let c = 0; c < s.open.length; c++) if (s.open[c] && (!hall || s.room[c] === hall.id)) l.push(c);
      let best = null, k = 7 + seed; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 200; i++) { const q = l[(rnd() * l.length) | 0], X = ((q % s.w) + 0.5) * 1.2, Z = (((q / s.w) | 0) + 0.5) * 1.2, yaw = rnd() * 6.283; V.compute(s, X, Z, s.floorH[q] / 100 + 1.62, yaw, pitch, G.tanV, 16 / 9); if (!best || V.n > best.n) best = { n: V.n, q: { x: X, z: Z, yaw, pitch } }; }
      B.look(p, best.q); for (let i = 0; i < 5; i++) { G.render(1 / 60); sync(); } const T = []; for (let i = 0; i < 40; i++) { const a = performance.now(); G.render(1 / 60); const b = performance.now(); sync(); const c = performance.now(); T.push([c - a, b - a]); await new Promise((r) => setTimeout(r, 2)); } T.sort((a, b) => a[0] - b[0]);
      out.push(`${biome}:${seed} ${hall ? hall.hall.kind : 'none'} cells in view ${best.n}: ${T[20][0].toFixed(1)} ms per picture (fastest ${T[0][0].toFixed(1)}, slowest ${T[39][0].toFixed(1)}), of which issuing ${T[20][1].toFixed(1)}`);
    }
    const e = gl.getExtension('WEBGL_debug_renderer_info'); return [e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?', ...out];
  }, [seeds.split(',').map((q) => q.split(':')), pitch]);
  console.log(r.join('\n')); console.log('errors', errors.length, errors.slice(0, 2).join('\n'));
} finally { await browser.close(); }
