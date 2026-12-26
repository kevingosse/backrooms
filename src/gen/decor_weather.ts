/** The rooms between the halls: in each of them one kind of weather, and one thing it is tried out on. */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { CELL } from '../world/sheet.ts';
import { CLINIC, HOME, HOTEL, LOBBY, MUSEUM, OFFICE, SCHOOL, UTILITY } from './biomes.ts';
import type { Deco } from './decor.ts';
import { wall } from './decor_told.ts';
import type { Room } from './gen.ts';
import type { SheetSpec } from './make.ts';
import type { PropParams } from './registry.ts';

/** what it rains on: a thing, what it is like, how large it is (cells around the one in the middle), and what they have written down about it */
export const TRIED: readonly (readonly [string, PropParams, string])[] = [
  ['chair', { c: 0xd9b23c }, 'CHAIR|DOES NOT MIND.'], ['plant', { h: 1.5 }, 'PLANT|SAID NOTHING.|LOOKS BETTER.'], ['crt', { on: 1, k: 0 }, 'TELEVISION|SAYS THAT IT WILL|BE DRY TOMORROW.'], ['sofa', { n: 1, c: 0x6d5646 }, 'ARMCHAIR|HAS GAINED WEIGHT.'], ['floorlamp', { on: 1 }, 'LAMP|WENT OUT ONCE.|APOLOGISED.'],
  ['bed', { w: 1, c: 0x7d8f96 }, 'BED|MAY NOT BE CALLED|A WATER BED.'], ['paddling', {}, 'POOL|FULL SINCE MONDAY.|IT WAS ALWAYS FULL.'], ['cake', {}, 'CAKE|THE CANDLES DO NOT|GO OUT. WHY.'],
];
export function weather(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, g = D.g, s = g.s, n = R.cells.length, H = R.ceil / 100, own = new Set(R.cells), o = DX.map((x, d) => x + DZ[d] * g.W), W = (type: string, p: PropParams, y = 0, deep = false, m = 1, k = 1) => { const q = D.run(R, m, deep); if (q) { D.on(q, type, D.draft(p, k), y); D.use(q, deep); } return q; };
  const said = (t: string): void => { const q = D.run(R, 1, false, undefined, true); if (!q) return; D.on(q, 'slip', { t, tilt: r.irange(-4, 4) }, 1.5); D.use(q); }, baro = (p: number): void => { if (r.chance(p)) W('barometer', { c: r.pick([0x5a3a22, 0x5a3a22, 0x2b2622]) }, 1.55, false, 1, 0); };
  if (pass) { const k = r.weighted([['clouds', 2], ['stand', 2], ['sign', 1.4], ['bare', 2]] as const); if (k === 'clouds') clouds(r.irange(2, 5), 0.6); if (k === 'stand') { W('brollystand', { n: r.irange(3, 6), c: r.pick([0x9c1f1c, 0xd9b23c, 0x2f5f8f]) }, 0, true); if (r.chance(0.6)) sign(); } if (k === 'sign') sign(); baro(0.35); if (r.chance(0.2)) W('extinguisher', {}, 0.9); return; }
  const k = r.weighted([['rain', n > 15 ? 5 : 0], ['jars', 2], ['clouds', 2], ['thunder', 1.8], ['bow', 1.4], ['sun', 1.8], ['wind', 1.6], ['nothing', 0.7]] as const); baro(k === 'nothing' ? 0.9 : 0.3);
  if (k === 'rain') { // a room of its own for it would have been too much
    const rad = n > 45 && r.chance(0.6) ? 1 : 0, c = D.spot(R, rad + 1, (q) => s.ceilH[q] === R.floor + R.ceil); if (c >= 0) { const [t, p, text] = r.pick(TRIED); for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const q = c + i + j * g.W; if (own.has(q) && !s.frozen[q] && s.ceilH[q] === s.ceilH[c]) { s.cMat[q] = M.rainCeil; s.fMat[q] = M.rainFloor; } } const yaw = r.int(4) * 90; if (t === 'cake') { D.stand(c, 'table', yaw, { w: 0.6, l: 0.6 }); D.stand(c, 'cake', yaw, p, { y: 0.745 }); } else D.stand(c, t, yaw, p, t === 'bed' || t === 'sofa' ? { dx: Math.round(Math.sin((yaw * Math.PI) / 180) * -40) / 100, dz: Math.round(Math.cos((yaw * Math.PI) / 180) * 40) / 100 } : {}); D.hold(c, t === 'bed' || t === 'paddling' ? 1 : 0); if (text) said(text); if (r.chance(0.35)) sign(); return; }
  }
  if (k === 'jars' || k === 'rain') { const q = D.run(R, 1, true); if (q) { D.on(q, 'rainshelf', { n: 4, rows: 2, t: r.pick(['MON|TUE|WED|THU|FRI|SAT|SUN|TOMORROW', 'JAN|FEB|MAR|APR|MAY|JUN|JUL|TOMORROW', 'LEFT|RIGHT|UP|DOWN|SEA|TEARS|TAP|TOMORROW']) }, 0.75); D.use(q, true); } if (r.chance(0.5)) said('RAIN|KEEP DRY.'); const e = D.run(R, 1, true); if (e && r.chance(0.6)) { D.on(e, 'desk', { w: 1.04 }, 0); D.use(e, true); } return; }
  if (k === 'clouds') { clouds(r.irange(3, 4 + Math.min(8, (n / 7) | 0)), 0.9); if (r.chance(0.6)) { const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'stepladder', r.int(4) * 90, { h: 2 }); D.hold(c, 0); } } if (r.chance(0.6)) said('CLOUD|IT LOOKS LIKE|SOMETHING. THEY DO|NOT AGREE ON WHAT.'); return; }
  if (k === 'thunder') { const c = D.spot(R, 1); if (c >= 0 && H > 2.5) { D.stand(c, 'thundersheet', r.int(4) * 90, {}); D.hold(c, 0); } said('THUNDER|SOMEBODY HAS TO|DO IT. IT DOES NOT|DO IT BY ITSELF.'); return; }
  if (k === 'bow') { const q = D.run(R, 2, false, undefined, true); if (q) { D.on(q, 'tubebow', { o: r.pick(['3056142', '6214035', '1503264']), on: 1 }, 1.5); D.use(q); } if (r.chance(0.7)) said('RAINBOW|SEVEN COLOURS.|THE ORDER WAS NOT|MENTIONED.'); return; }
  if (k === 'sun') { const c = D.spot(R, 1); if (c >= 0) { const d = r.int(4), a = (d * Math.PI) / 2; D.stand(c, 'deckchair', d * 90, { c: r.pick([0x2f6f8f, 0xb5433a]), s: r.chance(0.6) ? 1 : 0 }); D.hold(c, 0); for (const t of [-0.6, 0.6]) { const x = Math.sin(a) * 1.25 + Math.cos(a) * t, z = -Math.cos(a) * 1.25 + Math.sin(a) * t, e = c + o[d]; if (own.has(e) && !D.doorway(e)) D.stand(c, 'filmlamp', (d * 90 + 180 + (t < 0 ? 24 : -24) + 360) % 360, { h: 1.9, d: 24 }, { dx: Math.round(x * 100) / 100, dz: Math.round(z * 100) / 100 }); } if (own.has(c + o[d])) D.taken[c + o[d]] = 2; } if (r.chance(0.6)) said('SUN|NOT LONGER THAN|TWO HOURS.'); return; }
  if (k === 'wind') { const c = D.spot(R, 1); if (c >= 0 && H > 2.7) { D.stand(c, 'windsock', r.int(4) * 90, { h: 2.1, l: 1.5 }); D.hold(c, 0); } for (let i = 0; i < 2; i++) { const e = D.spot(R, 0); if (e >= 0 && H < 3.4) D.stand(e, 'fan', r.int(360), { v: 0, l: 0.35 }, { y: H }); } if (r.chance(0.6)) said('WIND|ONE DOES NOT SEE IT.|IT IS NOT HERE NOW.'); return; }
  if (r.chance(0.5)) said('TODAY|NONE.');
  function sign(): void { const c = D.spot(R, 0); if (c >= 0) { D.stand(c, 'wetfloor', r.irange(0, 359), {}); D.hold(c, 0); } }
  function clouds(m: number, big: number): void { for (let i = 0; i < m; i++) { const c = D.spot(R, 0, (q) => s.ceilH[q] - s.floorH[q] >= 250); if (c < 0) return; const w = Math.round(r.range(0.5, big) * 100) / 100, top = D.cy(c) - D.fy(c); /* just over their heads, and under the lamps */ D.stand(c, 'woolcloud', r.irange(0, 359), { s: w, l: Math.round(Math.max(0.08, top - r.range(1.98, 2.25) - 0.4 * w) * 100) / 100 }, { dx: r.range(-0.2, 0.2), dz: r.range(-0.2, 0.2), y: top }); } }
  void CELL;
}
/** how likely it is that somebody has hung up a barometer elsewhere as well */
const MEASURED: Record<number, number> = { [HOME]: 0.22, [HOTEL]: 0.14, [LOBBY]: 0.1, [OFFICE]: 0.08, [CLINIC]: 0.08, [SCHOOL]: 0.12, [MUSEUM]: 0.1, [UTILITY]: 0.06 };
export function measured(D: Deco, plain: Room[], spec: SheetSpec): void {
  const r = new RNG(hashInts(D.g.s.seed, 971, spec.biome)); if (spec.start || !r.chance(MEASURED[spec.biome] ?? 0)) return;
  for (const R of r.shuffle(plain.filter((R) => R.kind !== 'set')).slice(0, 6)) { const q = wall(D, R, 1, false); if (!q) continue; D.on(q, 'barometer', { c: r.pick([0x5a3a22, 0x3b2416, 0x2b2622]) }, 1.55); D.use(q); return; }
}
