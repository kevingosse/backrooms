/**
 * What is written in the unfinished places: on the walls, on the floor and overhead, by somebody who was going to finish
 * them later. Some of it is about the room. Some of it is about whoever comes through it.
 */
import { RNG } from '../core/rng.ts';
import { CELL } from '../world/sheet.ts';
import { REMARKS, Topic, WORDS } from '../world/words.ts';
import type { Gen } from './gen.ts';
import { GRAPHITE, RED, fitted } from './props_drawn.ts';

export function annotate(g: Gen, seed: number): void {
  const D = g.deco!, s = g.s, r = new RNG(seed), b = g.bare!, used = new Set<string>(), whole = (v: number): number => Math.floor(v + r.next()), left = g.rooms.filter((R) => R.cells.length > 2 && R.cells.some((c) => b[c] && !s.frozen[c]));
  /** one they have not used yet, as long as there is one */
  const say = (t: Topic): string => { for (let k = 0; ; k++) { const w = r.pick(WORDS[t] as readonly string[]); if (!used.has(w) || k > 9) { used.add(w); return w; } } };
  const pen = (): number => (r.chance(0.16) ? RED : GRAPHITE), bare = (c: number): boolean => b[c] === 1, high = (c: number): number => D.cy(c) - D.fy(c), dry = (c: number): boolean => bare(c) && !s.wet[c] && !s.tilt[c], turned = (): number => r.pick([0, 90, 180, 270]);
  let men = 1 + r.int(2);
  for (const R of r.shuffle(left)) {
    const n = R.cells.filter(bare).length, big = n > 90, write = (w: Topic, y: number, h: number, m = 1, k = r.range(-0.08, 0.08)): void => { const q = D.run(R, m, false, (c: number) => bare(c) && high(c) > y + h + 0.1); if (!q) return; const t = say(w); D.on(q, 'word', { t, h: fitted(t, h, m * CELL - 0.2), c: pen(), tilt: r.irange(-3, 3) }, y, k); D.use(q); };
    // somebody, the way they stand in a drawing to show how large it is. He has not been drawn yet either
    if (men > 0 && n > 9 && r.chance(0.6)) { const q = D.run(R, 2, false, (c: number) => bare(c) && high(c) > 1.95 && !D.taken[c] && !D.doorway(c)); if (q) { D.on(q, 'outline', { k: r.pick([1, 1, 1.12, 0.62]) }, 0, -0.5); const t = say('somebody'); D.on(q, 'word', { t, h: fitted(t, 0.085, 0.92), c: pen(), tilt: r.irange(-4, 4) }, r.pick([1.62, 1.35]), 0.42); D.use(q); men--; } }
    for (let i = 0, m = Math.min(7, whole(n / (big ? 60 : 16)) + (n > 5 ? 1 : 0)); i < m; i++) if (r.chance(0.2)) write('wall', r.pick([1.4, 1.7]), r.pick([0.22, 0.34]), 2); else write('wall', r.pick([1.55, 1.6, 1.3, 0.45, 1.85]), r.pick([0.075, 0.09, 0.12]));
    if (n > 8 && r.chance(0.7)) { const m = r.chance(0.4) ? 3 : 2, q = D.run(R, m, false, bare); if (q) { D.on(q, 'dims', { w: Math.round((m * CELL - 0.1) * 100) / 100, t: say('size'), h: 0.085 }, r.pick([0.3, 1.05, 2.05].filter((y) => y < high(q.cells[0]) - 0.2))); D.use(q); } }
    // where one goes through
    for (const c of r.shuffle([...R.cells])) { if (!dry(c) || !D.doorway(c) || !r.chance(big ? 0.12 : 0.05)) continue; for (let d = 0; d < 4; d++) if (!D.wall[c * 4 + d] && D.isWall(c, d) && high(c) > 2) { const t = say('door'); D.on(D.at([c], d), 'word', { t, h: fitted(t, 0.095, 0.95), c: pen(), tilt: r.irange(-5, 5) }, 1.5); D.wall[c * 4 + d] = 1; break; } }
    // on the floor, large. It says what they are doing
    for (let i = 0, m = Math.min(4, n > 14 ? whole(n / 60 + 0.4) : 0); i < m; i++) {
      const c = D.spot(R, 1, dry); if (c < 0) break; const t = say('floor'); D.stand(c, 'word', turned() + r.irange(-6, 6), { t, h: fitted(t, r.pick([0.18, 0.24, 0.32]), 2.7), fl: 1, c: pen() }); D.hold(c, 0, 1);
      if (high(c) < 4.4 && r.chance(t === 'LOOKS UP' ? 1 : 0.3)) { const u = say('up'); D.stand(c, 'word', turned(), { t: u, h: fitted(u, 0.15, 1.5), cl: 1 }, { y: high(c), dx: 0.2, dz: 0.2 }); }
    }
    // things that were to stand there, or that nobody was sure about
    for (let i = 0, m = Math.min(4, n > 14 ? whole(n / 45) : 0); i < m; i++) { const c = D.spot(R, 1, dry); if (c < 0) break; const [w, l] = r.pick([[0.5, 0.5], [0.45, 0.45], [1.9, 0.85], [1.2, 0.8], [0.9, 2.1], [1.6, 1.6]] as const); D.stand(c, 'place', turned() + r.irange(-4, 4), { w, l, t: say('thing'), h: 0.15, x: r.chance(0.25) ? 1 : 0, c: pen() }); D.hold(c, 0, 1); }
  }
}

/** the same for a corridor that repeats: cell along it, side, what it says, height of its letters and how high up */
export function remark(r: RNG): [number, number, string, number, number][] {
  const w = r.shuffle([...REMARKS]).slice(0, 4), at = r.shuffle([[1, 3], [3, 3], [5, 3], [7, 3], [1, 1], [3, 1], [5, 1], [7, 1]] as [number, number][]); return w.map((t, k) => [at[k][0], at[k][1], t, fitted(t, k ? 0.095 : 0.17, 0.98), k === 1 ? 0.6 : 1.55]);
}
