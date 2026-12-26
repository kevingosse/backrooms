/** The rooms between the halls: one thing in the middle and a rope around it, pictures along the way, and everybody's coat. */
import { DX, DZ } from '../core/iso.ts';
import { PICTURES } from '../world/atlas.ts';
import { M } from '../world/mats.ts';
import { CELL, getEdge, onFoot, propHash } from '../world/sheet.ts';
import type { Deco } from './decor.ts';
import type { Room } from './gen.ts';
import { EARLIER, EXHIBITS, LATEST, NOW, VISITOR } from './museum.ts';
import type { PropParams } from './registry.ts';

const cm = (v: number): number => Math.round(v * 100) / 100, FRAMES = [0x1b1b1d, 0x1b1b1d, 0x8a6a35, 0xe9e6dc];
/** pieces of wall that somebody has framed, and what is written next to them */
export const PIECES: readonly (readonly [number, string])[] = [[M.wpYellow, 'YELLOW|WALL, 1 : 1'], [M.wpOchre, 'YELLOW, LATER|WALL ON WALL'], [M.homeWallP, 'SUNDAY|STRIPES ON WALL'], [M.damaskRed, 'WAITING|HOTEL, THIRD FLOOR'], [M.tileGreen, 'COLD|GLAZE ON CLAY'], [M.poolWall, 'WATER|(THE WALL OF IT)'], [M.concWall, 'UNDER EVERYTHING|CONCRETE ON CONCRETE'], [M.metroG, 'ALWAYS LATE|TILE'], [M.hedge, 'OUTSIDE|LEAVES, FROM ONE LEAF'], [M.cineRed, 'BEFORE IT BEGINS|CLOTH'], [M.brickWall, 'BEHIND THE WINDOW|BRICK'], [M.skyWall, 'SKY|PRINT, 60 X 60 CM']];
export const UNTITLED = ['UNTITLED', 'UNTITLED|(SEA?)', 'UNTITLED|(IT WAS LIKE THIS)', 'UNTITLED|(NOT A DOG)', 'UNTITLED|ON LOAN FROM A CORRIDOR', 'HOME|FROM MEMORY', 'SAME AS THE OTHER ONE'];
export const GONE = ['STOLEN|NOT MISSED YET', 'NOTHING|OIL ON NOTHING', 'THIS ONE|IS LOOKING AT YOU', 'REMOVED|AT ITS OWN REQUEST', 'WALL|NOT PART OF THE EXHIBITION', 'WAS HERE|A MOMENT AGO'];
const EMPTY = ['THIS ROOM|IS THE EXHIBIT', 'NOTHING|TAKES UP THE WHOLE ROOM.|PLEASE WALK AROUND IT.', 'BACK IN|FIVE MINUTES', 'PLEASE|DO NOT TURN ROUND'];

export function museum(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length, H = R.ceil / 100, own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  // whichever way they come, it is where they should have begun
  for (const c of R.cells) { if (s.frozen[c] || s.tilt[c]) continue; for (let d = 0; d < 4; d++) { const e = getEdge(s, g.X(c), g.Z(c), d), m2 = c + o[d]; if (!onFoot(e) || !s.open[m2] || s.room[m2] === R.id || !r.chance(0.4)) continue; for (const t of [1, 3]) { const m = c + o[(d + t) & 3]; if (!own.has(m) || s.frozen[m] || !D.isWall(m, d) || D.wall[m * 4 + d]) continue; D.on(D.at([m], d), 'word', { t: 'ROOM 1', h: 0.16, c: s.wMat[m] === M.galWall ? 0x1a1b1e : 0xe9e6da }, 1.72); D.wall[m * 4 + d] = 1; break; } } }
  /** a picture and what it is called. big: so many cells */
  const hang = (big: number): boolean => { const q = D.run(R, big, false, undefined, true); if (!q) return false; const w = Math.min(big * CELL - (big > 1 ? 0.74 : 0.34), 2.2), c = r.pick(FRAMES), k = r.weighted([['piece', 3], ['picture', 3], ['empty', 1.1]] as const), put = (t: string, p: PropParams, text: string): void => { D.on(q, t, p, 1.6, big > 1 ? -0.26 : 0); if (big > 1) D.on(q, 'wallcard', { t: text }, 1.25, -0.26 + w / 2 + 0.36); }; if (k === 'piece') { const [m, t] = r.pick(PIECES); put('picture', { bk: 1, m, s: cm(w), c, f: 0.05 }, t); } else if (k === 'picture') put('picture', { i: r.int(PICTURES), s: cm(w), c, f: 0.05 }, r.pick(UNTITLED)); else put('emptyframe', { w: cm(w), c }, r.pick(GONE)); D.use(q); return true; };
  /** where they have been. From the left to the right, and the last one has just happened */
  const walk = (k: number): void => { for (let i = 0; i < k; i++) { const q = D.run(R, 1, false, undefined, true); if (!q) return; D.on(q, 'photo', { i: i === k - 1 ? LATEST : Math.round((i * 11) / k), w: 0.96, c: 0x1b1b1d, ...(r.chance(0.12) ? { tilt: r.irange(-3, 3) } : {}) }, 1.58); D.use(q); } };
  if (pass) { const k = r.weighted([['photos', 3], ['hang', 3], ['guard', 1.4], ['bare', 1]] as const); if (k === 'photos') walk(r.irange(3, 6)); if (k === 'hang') for (let i = 0, m = r.irange(2, 5); i < m && hang(r.pick([1, 2])); i++); if (k === 'guard' || r.chance(0.3)) guard(); if (r.chance(0.25)) W('extinguisher', {}, 0.9); return; }
  const k = r.weighted([['one', n > 24 ? 5 : 0], ['pictures', 3], ['walk', 2.6], ['coats', 1.5], ['desk', 2], ['rope', 1.8], ['nothing', 0.9]] as const);
  if (k === 'one') { // it has the room to itself
    const l = EXHIBITS.map((_, i) => i).filter((i) => i !== VISITOR && (EXHIBITS[i].w ?? 1.1) <= (n > 60 ? 9 : 2.3)), i = r.chance(0.14) ? VISITOR : r.pick(l), e = EXHIBITS[i], rad = Math.max(e.w ?? 1.1, e.l ?? e.w ?? 1.1) > 2.6 ? 2 : 1, c = D.spot(R, rad + 1); if (c >= 0) { const yaw = r.int(4) * 90; D.stand(c, 'exhibit', yaw, { k: i }); D.hold(c, rad); if (r.chance(0.6)) { const d = (yaw / 90) & 3, b = c + o[d] * (rad + 1); if (own.has(b) && !D.taken[b] && !D.doorway(b)) { D.stand(b, 'gallerybench', yaw, { w: 1.5 }); D.taken[b] = 2; } } if (r.chance(0.5)) guard(); return; }
  }
  if (k === 'pictures' || k === 'one') { for (let i = 0, m = r.irange(3, 7); i < m && hang(r.pick([1, 2, 2])); i++); const c = D.spot(R, 1); if (c >= 0 && r.chance(0.7)) { D.stand(c, 'gallerybench', r.int(2) * 90, {}); D.hold(c, 0); } if (r.chance(0.4)) guard(); return; }
  if (k === 'walk') { walk(r.irange(4, 9)); const c = D.spot(R, 1); if (c >= 0 && r.chance(0.6)) { D.stand(c, 'gallerybench', r.int(2) * 90, {}); D.hold(c, 0); } return; }
  if (k === 'coats') { for (let i = 0; i < 1 + n / 9; i++) { const c = D.spot(R, 1); if (c < 0) break; D.stand(c, 'suitrack', r.chance(0.85) ? 0 : 90, { n: r.irange(10, 15), l: 1.7, t: String(r.irange(1, 400)) }); D.hold(c, 1); } if (r.chance(0.6)) W('wallcard', { t: 'YOUR COAT|WILL BE GIVEN TO THE NEXT ONE' }, 1.5, false, 1, 0); return; }
  if (k === 'desk') { // who has been here, and what one can take home
    const q = D.run(R, 1, true); if (q) { D.on(q, 'guestbook', { t: (g.guests.length ? g.guests : ['NOBODY']).join('|') }, 0, 0, { out: 0.42 }); D.use(q, true); } for (let i = 0; i < 1 + r.int(2); i++) { const c = D.spot(R, 1); if (c < 0) break; D.stand(c, 'photocards', r.int(4) * 90 + r.irange(-20, 20), {}); D.hold(c, 0); } if (r.chance(0.6)) W('ticket', {}, 0, true); guard(); return;
  }
  if (k === 'rope') { // a piece of the wall it hangs on
    const q = D.run(R, 2, true, undefined, true); if (!q) return; D.on(q, 'emptyframe', { w: 1.5, h: 1.1, c: 0x8a6a35, f: 0.09 }, 1.62); D.on(q, 'wallcard', { t: 'WALL|1 : 1' }, 1.25, 1.02); D.on(q, 'stanchion', { n: 3, w: 2, l: 1.5, c: 0x6d1c22 }, 0, 0, { out: 0.93 }); D.use(q, true); if (r.chance(0.7)) { const e = D.run(R, 1, false, undefined, true); if (e) { D.on(e, 'extinguisher', {}, 0.95, 0.2); D.on(e, 'wallcard', { t: 'NOT PART|OF THE EXHIBITION', w: 0.4 }, 1.5, -0.22); D.use(e); } } if (r.chance(0.5)) { const e = D.run(R, 1, false, undefined, true); if (e && H > 2.6) { D.on(e, 'exitsign', { i: r.int(4) }, 2.12); D.on(e, 'wallcard', { t: 'THE WAY OUT|PART OF THE EXHIBITION', w: 0.5 }, 1.5); D.use(e); } } guard(); return;
  }
  W('wallcard', { t: r.pick(EMPTY), w: 0.6 }, 1.5, false, 1, 0); if (r.chance(0.4)) guard();
  /** somebody sits here all day, so that nobody touches anything. They have just got up */
  function guard(): void { const q = D.run(R, 1, true); if (!q) return; D.on(q, 'chair', { c: 0x2b2b30 }, 0, r.range(-0.2, 0.2), { out: 0.36 }); if (r.chance(0.35)) D.on(q, 'wallcard', { t: 'GUARD|(OUT OF THE BODY)' }, 1.5); D.use(q, true); }
}
/** the last one in the hall is not finished yet: it is being taken */
export function unfinished(D: Deco, R: Room): void {
  const s = D.g.s, own = new Set(R.cells), l = s.props.filter((p) => p.type === 'photo' && own.has(D.g.c(Math.floor(p.x / CELL), Math.floor(p.z / CELL)))), when = (i: number): number => (i >= LATEST ? 99 : i >= EARLIER ? i - 99 : i), p = l.sort((a, b) => when(b.p.i as number) - when(a.p.i as number))[0]; if (!p) return; p.type = 'photolive'; p.p = { ...p.p, i: NOW, k: 1 }; p.id = propHash(p.type, p.seed, p.p);
}
/** one of them hangs somewhere where nobody has ever put a museum */
export function snapshot(D: Deco, R: Room): boolean { const q = D.run(R, 1, false, undefined, true); if (!q) return false; D.on(q, 'photo', { i: LATEST + D.r.weighted([[0, 5], [1, 2], [3, 1]] as const), w: 0.9, c: 0x4a3524, ...(D.r.chance(0.3) ? { tilt: D.r.irange(-5, 5) } : {}) }, 1.55); D.use(q); return true; }
