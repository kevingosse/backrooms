// is there a way out of every corner? Puts somebody between the furniture, in the tightest spots a body fits into, and lets them
// walk to the next place, with real collisions. node test/corners.mjs seed [cursor] [out.jpg]
import { open } from './browser.mjs';
import { writeFileSync } from 'node:fs';
const [seed = '1', cursor = '0.5', out = ''] = process.argv.slice(2), { browser, page, errors } = await open({ w: 640, h: 360, query: '?manual&nostart', quiet: true });
try {
  const r = await page.evaluate(async (seed, cursor) => {
    const B = window.__bk, G = B.G, D = new B.Director(G, seed), nap = window.nap, t0 = performance.now(); B.size(640, 360); D.cursor = cursor; D.enabled.lure = false; let rnd = seed * 7919 + 13; const R = (n) => { rnd = (Math.imul(rnd, 1103515245) + 12345) & 0x7fffffff; return (rnd >> 8) % n; };
    const f = D.begin(); while (!f.g) { G.W.tick(); await nap(); } G.enter(f); const bot = new B.Bot(G, seed + 1); bot.nosy = 0; bot.curious = 0; bot.explorer = false; bot.wander = 1; let left = 0; const h = G.onSwap; G.onSwap = (r, a, b) => { h(r, a, b); bot.swapped(r.T, a.s, b.s); if (r.kind === 'hinge') left++; };
    const o = { tight: 0, plain: 0, places: 0, slowest: 0, failed: [], pics: [] }; let sum = 0;
    while (performance.now() - t0 < 42000) {
      const p = G.cur, s = p.s, b = p.g.b, way = b.way, spots = []; o.places++; const w0 = performance.now(); while (performance.now() - w0 < 6000 && !s.hinges.some((q) => G.W.link(p, q))) { G.W.tick(); await nap(); }
      const ends = s.hinges.filter((q) => G.W.link(p, q)).map((q) => q.cells[0]); if (!ends.length) { o.failed.push('no neighbour ready in #' + p.id); break; }
      const good = new Map(), fine = (c) => { let g = good.get(c); if (g === undefined) good.set(c, (g = !bot.blocked(s, c) && !!bot.route(c, ends[0]))); return g; };
      for (let c = 0; c < s.open.length; c++) { if (!s.open[c] || !s.room[c]) continue; let n = 0; for (let k = 0; k < 36; k++) if (way[c * 36 + k] === 2) n++; if (n && n < 30 && !fine(c)) for (let k = 0; k < 36; k++) if (way[c * 36 + k] === 2) spots.push(c * 36 + k); }
      let k; if (spots.length) { k = spots[R(spots.length)]; o.tight++; } else { do k = R(way.length); while (way[k] !== 2 || !s.room[(k / 36) | 0]); o.plain++; }
      const c = (k / 36) | 0, i = k % 36, P = G.P; P.x = ((c % s.w) + ((i % 6) + 0.5) / 6) * 1.2; P.z = (((c / s.w) | 0) + (((i / 6) | 0) + 0.5) / 6) * 1.2; P.y = s.floorH[c] / 100; P.floor = s.floorH[c] / 100; P.vx = P.vz = P.vy = 0; P.yaw = R(628) / 100; bot.path = []; bot.thread = []; bot.pause = 0; bot.goal = -1; G.see();
      const l0 = left, a = G.time, x0 = P.x, z0 = P.z; let far = 0; while (left === l0 && G.time - a < 240) { for (let q = 0; q < 30 && left === l0; q++) { G.step(1 / 60, bot.input(1 / 60)); if (G.cur === p) far = Math.max(far, Math.hypot(P.x - x0, P.z - z0)); } if (G.W.pending) await nap(1 / 2); }
      const took = G.time - a; if (left === l0) { o.failed.push(`#${p.id} ${p.spec.attractor?.id ?? '-'} biome ${p.spec.biome} from cell ${c % s.w},${(c / s.w) | 0} spot ${i % 6},${(i / 6) | 0} (${s.rooms.find((q) => q.id === s.room[c])?.kind}): got ${far.toFixed(1)} m away, now ${G.cur === p ? '' : 'in #' + G.cur.id} ${G.cell % G.cur.s.w},${(G.cell / G.cur.s.w) | 0} path ${bot.path.length} thread ${bot.thread.length}`); if (o.pics.length < 4 && G.cur === p) { P.x = x0; P.z = z0; for (let q = 0; q < 4; q++) { P.yaw = q * Math.PI / 2; P.pitch = -0.35; G.see(); G.render(0.4); G.render(0.4); const v = document.createElement('canvas'); v.width = 480; v.height = 270; v.getContext('2d').drawImage(G.R.canvas, 0, 0, 480, 270); o.pics.push(v); } } if (o.failed.length > 5) break; } else { sum += took; o.slowest = Math.max(o.slowest, +took.toFixed(0)); }
    }
    o.mean = +(sum / Math.max(1, o.tight + o.plain - o.failed.length)).toFixed(0); let url = null; if (o.pics.length) { const v = document.createElement('canvas'), q = v.getContext('2d'); v.width = 1920; v.height = 270 * Math.ceil(o.pics.length / 4); o.pics.forEach((c, i) => q.drawImage(c, (i % 4) * 480, ((i / 4) | 0) * 270)); url = v.toDataURL('image/jpeg', 0.85); } delete o.pics; return { ...o, url };
  }, +seed, +cursor);
  if (r.url && out) writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; const { failed, ...rest } = r; console.log('seed', seed, JSON.stringify(rest)); for (const f of failed) console.log('  ' + f); console.log(failed.length || errors.length ? `FAIL ${failed.length} without a way out, ${errors.length} errors ${errors[0] ?? ''}` : 'corners: ok');
} finally { await browser.close(); }
