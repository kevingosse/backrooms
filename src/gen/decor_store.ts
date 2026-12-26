/** One door next to the other, and what there is behind the ones that are open. Which those are, and where, has been decided in store.ts */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M } from '../world/mats.ts';
import { CELL, E_DOOR, E_OPEN, E_WALL, E_WIDE, HALF, addProp } from '../world/sheet.ts';
import type { PropInst } from '../world/sheet.ts';
import { STORAGE } from './biomes.ts';
import type { Deco } from './decor.ts';
import type { Room } from './gen.ts';
import type { PropParams } from './registry.ts';
import { LOW, Unit, beside, between, paint } from './store.ts';

/** what is written on some of them, and what one can hear behind them, if anything */
export const SAID: [string, string?][] = [
  ['SEA', 'sea'], ['DOGS, EARLY', 'dogs'], ['RAIN', 'rain'], ['PARTY', 'party'], ['TELEVISIONS', 'tv'], ['CLOCKS', 'clocks'], ['ECHO', 'echo'], ['PHONES', 'phone'], ['VOICES', 'voices'],
  ['TUESDAYS'], ['STAIRS, UP'], ['STAIRS, DOWN'], ['WINDOWS, NO VIEW'], ['VIEWS, NO WINDOW'], ['EXITS (3)'], ['CORNERS'], ['SPARE WALLS'], ['THE OTHER SIDE'], ['YELLOW'], ['FLOOR, 40 M'], ['SUMMER'], ['SMALL HOURS'], ['MORE DOORS'], ['NAMES'], ['DO NOT OPEN YET'], ['THIS DOOR'],
  ['HALF A DOG'], ['SKY, 3 ROLLS'], ['NOBODY'], ['LAST YEAR'], ['ROOM FOR ONE'], ['YOU'], ['WATER, DRY'], ['WRONG KEYS'], ['SHADOWS'], ['NOT THIS ONE'], ['LEFT SHOES'], ['FAR AWAY'], ['BEFORE'], ['SECOND FLOOR'], ['MONDAYS, USED'], ['WHAT IT WAS'],
];
/** what can be heard through them */
export const SOUNDS = SAID.flatMap((q) => (q[1] ? [q[1]] : []));
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
/** what is in the boxes */
const BOXED = ['TUESDAYS', 'CORNERS', 'EXITS|3', 'ECHO|DAMAGED', 'KEYS|NO DOORS', 'WINDOWS|NO VIEW', 'LEFT SHOES', 'FLOOR|3 M', 'SMALL|HOURS', 'THE OTHER|HALF', 'RAIN|(DRY)', 'STAIRS|LOOSE', 'VOICES', 'LAST|WORDS', 'NAMES|A TO K', 'SPARE|YOU', 'KITCHEN', 'BOOKS', 'BOOKS|(BLANK)', 'HANDLE|WITH', 'EMPTY', 'EMPTY|(FULL)', 'HANDS', 'YELLOW'];
/** corridors, and rooms that are not behind one of the doors */
const outside = (R: Room): boolean => R.biome === STORAGE && R.kind !== 'unit' && R.kind !== 'hinge' && R.kind !== 'attractor' && R.kind !== 'stairs';

/** all the doors there are. Before anything else, for nothing else is on these walls */
export function facade(D: Deco): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 1807)), c0 = paint(s.seed), o = DX.map((x, d) => x + DZ[d] * g.W), done = new Uint8Array(g.W * g.H * 4), say = r.shuffle([...SAID]), high = (c: number): number => Math.min((s.ceilH[c] - s.floorH[c]) / 100, g.rooms[s.room[c] - 1].hall ? LOW / 100 : 9), wrap = (v: number, n: number): number => (g.torus ? ((v % n) + n) % n : v);
  /** a wall, or the side of a whole row of them: how far it stands out into the cell. -1: neither */
  const front = (c: number, d: number): number => { const n = beside(g, c, d); if (n < 0 || !s.open[n] || between(g, c, d) === E_WALL) return D.isWall(c, d) ? HALF : -1; return between(g, c, d) === E_OPEN && s.floorH[n] - s.floorH[c] === LOW ? 0 : -1; }, by = (c: number, d: number): number => beside(g, c, d);
  for (const R of g.rooms) if (R.hall?.kind === 'rows') for (const c of R.cells) if (s.fMat[c] === M.attic) { D.taken[c] = 2; for (let d = 0; d < 4; d++) D.wall[c * 4 + d] = 1; } // nothing of what the others bring gets up there
  let no = r.irange(1, 8) * 100 + r.irange(1, 60), said = 0, letter = 0; const number = (): string => { if (g.torus) return String(no); /* there is only one, really */ const k = r.next(); if (k < 0.03) return String(no); if (k < 0.036) return `NOT ${no}`; if (k < 0.042) return '0'; no++; return String(no); };
  const door = (c: number, d: number, n: number, p: PropParams, off = HALF): PropInst => {
    const t = (d + 1) & 3, x = wrap((g.X(c) + 0.5 + (DX[t] * (n - 1)) / 2) * CELL + DX[d] * (CELL / 2 - off), g.W * CELL), z = wrap((g.Z(c) + 0.5 + (DZ[t] * (n - 1)) / 2) * CELL + DZ[d] * (CELL / 2 - off), g.H * CELL); for (let i = 0, e = c; i < n; i++, e = by(e, t)) { D.wall[e * 4 + d] = 1; if (!D.taken[e]) D.taken[e] = 1; }
    return addProp(s, 'rolldoor', x, s.floorH[c] / 100, z, (d * 90 + 180) % 360, { n, H: high(c), c: c0, ...p });
  };
  // where there is something behind it
  for (const R of g.rooms) if (outside(R)) for (const c of R.cells) if (!s.frozen[c] && !s.tilt[c]) for (let d = 0; d < 4; d++) {
    if (done[c * 4 + d]) continue; const e = between(g, c, d), n = by(c, d); if ((e !== E_WIDE && e !== E_DOOR) || !s.open[n] || s.room[n] === R.id) continue; const N = g.rooms[s.room[n] - 1], t = (d + 1) & 3, same = (a: number): boolean => s.room[a] === R.id && !s.frozen[a] && !s.tilt[a] && s.floorH[a] === s.floorH[c] && s.ceilH[a] === s.ceilH[c] && !!s.open[a + o[d]] && s.room[a + o[d]] === N.id && between(g, a, d) === e;
    let a = c; while (same(a - o[t])) a -= o[t]; const l: number[] = []; for (; same(a) || a === c; a += o[t]) { l.push(a); done[a * 4 + d] = 1; done[(a + o[d]) * 4 + ((d + 2) & 3)] = 1; } if (N.kind === 'stairs' || high(c) < 2.5) continue;
    const u = g.units.find((q) => q.room === N.id); if (!u && N.biome === STORAGE && !r.chance(N.kind === 'hinge' ? 0.4 : 0.3)) continue; const h = e === E_WIDE ? 2.25 : 2.1;
    for (let i = 0; i < l.length; ) { const n = e === E_WIDE && i + 1 < l.length ? 2 : 1; door(l[i], d, n, { h, up: Math.round(h * 100) - 7, ...(u?.k === 'today' ? { t: DAYS[g.week!.now], tw: DAYS[2] } : { t: number() }) }); i += n; }
  }
  for (const u of g.units) if (u.k === 'room') { // what it is rolled up on, and room for the door it will have again
    const m = u.at.length, x = u.at.reduce((a, c) => a + g.X(c) + 0.5, 0) / m, z = u.at.reduce((a, c) => a + g.Z(c) + 0.5, 0) / m, e = CELL / 2 + HALF; addProp(s, 'rolldrum', x * CELL + DX[u.d] * e, g.rooms[u.room - 1].floor / 100, z * CELL + DZ[u.d] * e, (u.d * 90) % 360, { n: m, h: m > 1 ? 2.25 : 2.1, c: c0 });
    for (const c of [...u.at.map((a) => a + o[u.d]), ...(u.back === undefined ? [] : [u.back])]) { D.taken[c] = Math.max(D.taken[c], 1); D.wall[c * 4 + ((u.d + 2) & 3)] = 1; }
  }
  if (g.week) g.week.at.forEach((c, i) => { if (i !== g.week!.now) { done[c * 4 + g.week!.d] = 1; door(c, g.week!.d, 1, { t: DAYS[i], tw: DAYS[2], lock: 1 }); } });
  // and those that stand in a hall
  for (const u of g.units) if (u.box) { for (const c of u.at) done[c * 4 + u.d] = 1; door(u.at[0], u.d, 2, { h: 2.25, up: 218, t: number() }, 0); }
  // and where there is not, or only the next corridor
  for (const R of r.shuffle([...g.rooms])) if (outside(R) && (R.kind === 'corridor' || R.kind === 'passage' || R.hall)) {
    const twos = r.chance(0.78); for (let d = 0; d < 4; d++) {
      const t = (d + 1) & 3, b = (t + 2) & 3, end = !!R.hall && ((d - R.hall.L.k) & 1) === 0, ok = (c: number): boolean => c >= 0 && s.room[c] === R.id && !!s.open[c] && !s.frozen[c] && !s.tilt[c] && !done[c * 4 + d] && !D.wall[c * 4 + d] && front(c, d) >= 0 && high(c) >= 2.5 && s.fMat[c] !== M.attic, next = (c: number, e: number): boolean => { const n = by(c, e); return ok(n) && between(g, c, e) === E_OPEN && s.floorH[n] === s.floorH[c] && s.ceilH[n] === s.ceilH[c] && front(n, d) === front(c, d); };
      for (const c1 of R.cells) {
        if (!ok(c1) || next(c1, b)) continue; const l = [c1]; while (next(l[l.length - 1], t)) l.push(by(l[l.length - 1], t)); const off = front(c1, d); if (end && !off) { if (l.length > 2) { const m = l[l.length >> 1], q = l.length & 1 ? 0 : -0.5, t2 = [DX[t] * q, DZ[t] * q]; addProp(s, 'rowsign', wrap((g.X(m) + 0.5 + t2[0] + DX[d] * 0.5) * CELL, g.W * CELL), s.floorH[m] / 100, wrap((g.Z(m) + 0.5 + t2[1] + DZ[d] * 0.5) * CELL, g.H * CELL), (d * 90 + 180) % 360, { t: g.torus ? 'A' : 'ABCDEFGHJKLMNP'[Math.floor(letter++) % 14], c: c0 }); } for (const c of l) done[c * 4 + d] = 1; continue; }
        if (l.length > 4 && !R.hall && r.chance(0.3)) { if (r.chance(0.5)) l.pop(); else l.shift(); } // somewhere there has to be a switch
        const odd = l.length & 1 ? (r.chance(0.5) ? 0 : l.length - 1) : -1; for (let i = 0; i < l.length; ) {
          const n = twos && i !== odd && i + 1 < l.length ? 2 : 1, p: PropParams = { t: number() }; if (r.chance(0.42)) p.lock = 1; if (n === 2 && said < say.length && r.chance(0.085)) { const [t, k] = say[said++]; p.s = t; if (k) p.in = k; } for (let k = 0; k < n; k++) done[l[i + k] * 4 + d] = 1; door(l[i], d, n, p, off); i += n;
        }
      }
    }
  }
}

/** what there is in the corridors, and in the few rooms that people work in */
export function storage(D: Deco, R: Room, pass: boolean): void {
  const r = D.r, s = D.g.s, W = (type: string, n: number, p: PropParams = {}, y = 0, deep = true, out?: number): boolean => { const q = D.run(R, n, deep); if (!q) return false; D.on(q, type, p, y, 0, { out }); D.use(q, deep); return true; };
  const cart = (): void => { const c = D.spot(R, 0, (q) => !D.doorway(q)); if (c < 0) return; const long = [0, 1].map((e) => { let n = 0; for (const d of [e, e + 2]) for (let q = c; between(D.g, q, d) === E_OPEN && s.room[beside(D.g, q, d)] === R.id && s.floorH[beside(D.g, q, d)] === s.floorH[c] && n < 20; q = beside(D.g, q, d)) n++; return n; }), d = long[0] > long[1] ? 0 : 1; D.stand(c, 'trolley', d * 90 + r.pick([0, 180]) + r.irange(-6, 6), { k: r.weighted([[0, 3], [1, 4], [2, 1.4], [3, 1.4]] as const) }, { dx: d ? 0 : r.sign() * 0.12, dz: d ? r.sign() * 0.12 : 0 }); D.hold(c, 0); };
  if (R.hall) { for (let i = r.irange(1, 3); i > 0; i--) cart(); aloft(D, R); return; } if (pass) { if (r.chance(0.5)) cart(); if (r.chance(0.3)) { const c = D.spot(R, 0); if (c >= 0) { D.stand(c, 'carton', r.irange(-20, 20), { t: r.pick(BOXED) }, { dx: r.range(-0.3, 0.3), dz: r.range(-0.3, 0.3) }); D.hold(c, 0); } } return; }
  const k = r.weighted([['office', 2.4], ['packing', 2.4], ['waiting', 1]] as const);
  if (k === 'office') { W('desk', 2, { w: 1.6 }); W('filecab', 1, { n: r.irange(3, 4), open: r.chance(0.3) ? 1 : 0 }); W('hooks', 1, { w: 1, n: 5 }, 1.5, false); W('corkboard', 2, {}, 1.45, false); const c = D.spot(R, 1); if (c >= 0) { D.stand(c, 'swivel', r.irange(0, 359), { c: 0x2c2f33 }); D.hold(c, 0); } }
  else if (k === 'packing') { W('foldtable', 2, {}, 0, true, 0.42); W('shelf', 1, { fill: 1 }); for (let i = r.irange(2, 4); i > 0; i--) { const c = D.spot(R, 0); if (c < 0) break; D.stand(c, 'carton', r.int(4) * 90 + r.irange(-12, 12), { t: r.pick(BOXED) }); D.hold(c, 0); } cart(); }
  else { W('vending', 1, {}); for (let i = 0; i < 3; i++) W('chair', 1, { c: 0x2f3338 }, 0, true, 0.27); }
  if (r.chance(0.6)) W('extinguisher', 1, {}, 0.9, false);
}

/** Now and then there is something on top of a row, and it looks down. There is no way up */
function aloft(D: Deco, R: Room): void {
  const g = D.g, s = g.s, r = new RNG(hashInts(s.seed, 1817, R.id)); if (!r.chance(0.45)) return; const top = (c: number): boolean => c >= 0 && s.room[c] === R.id && s.fMat[c] === M.attic && !s.frozen[c], k = r.weighted([['chair', 3], ['lamp', 3], ['door', 2], ['dog', 1.4], ['sun', 1.4]] as const);
  for (const c of r.shuffle([...R.cells])) { if (!top(c)) continue; for (const d of r.shuffle([0, 1, 2, 3])) {
    const n = beside(g, c, d), t = (d + 1) & 3; if (n < 0 || s.room[n] !== R.id || s.floorH[n] !== R.floor || between(g, c, d) !== E_OPEN || ![t, (t + 2) & 3, (d + 2) & 3].every((e) => top(beside(g, c, e)))) continue;
    const at = (type: string, x: number, z: number, turn: number, p: PropParams = {}): void => { D.stand(c, type, (d * 90 + turn + 360) % 360, p, { dx: DX[t] * x - DX[d] * z, dz: DZ[t] * x - DZ[d] * z }); }; // z: from the edge
    if (k === 'chair') at('chair', 0, -0.2, 0, { c: 0x2f3338 }); else if (k === 'lamp') { at('sofa', 0, 0.42, 0, { n: 2, c: 0x6d5646 }); at('floorlamp', 1.15, 0.05, 0, { i: 30, up: 1, r: 8 }); } else if (k === 'door') { at('door', 0, 0, 0, { k: 1 }); at('door', 0, 0, 180, { k: 1 }); } else if (k === 'dog') at('dog', 0, -0.05, 0, { v: r.int(3) }); else { at('deckchair', 0.35, 0.1, 0); at('parasol', -0.55, 0.15, 0, { h: 1.95 }); } return;
  } }
}

/** the inside of one of them */
export function unit(D: Deco, u: Unit): void {
  const g = D.g, s = g.s, U = g.rooms[u.room - 1], r = new RNG(hashInts(s.seed, 1811, u.room, u.at[0])), [x0, z0, x1, z1] = u.box ?? g.bounds(U), edge = u.box ? 0 : HALF, d = u.d, t = (d + 1) & 3, fx = DX[d], fz = DZ[d], rx = DX[t], rz = DZ[t], W = ((d & 1 ? z1 - z0 : x1 - x0) + 1) * CELL - 2 * edge, L = ((d & 1 ? x1 - x0 : z1 - z0) + 1) * CELL - 2 * edge;
  const ox = ((x0 + x1 + 1) / 2) * CELL - fx * (L / 2), oz = ((z0 + z1 + 1) / 2) * CELL - fz * (L / 2), y0 = U.floor / 100, H = U.ceil / 100, face = ((d + 2) & 3) * 90, c0 = paint(s.seed), n = u.at.length, cm = (v: number): number => Math.round(v * 100) / 100;
  /** x: to the right of whoever stands in the door, z: away from them, turn: 0 looks at them */
  const put = (type: string, x: number, z: number, turn: number, p: PropParams = {}, y = 0, seed = r.int(1 << 20)): PropInst => addProp(s, type, ox + rx * x + fx * z, y0 + y, oz + rz * x + fz * z, (face + turn + 720) % 360, p, { seed });
  const lamp = (i = 13, z = L / 2): void => { if (!u.box) put('batten', 0, z, 90, { l: 1.2, i, drop: 0, on: 1, c: 1 }, H); }, back = (type: string, x: number, y: number, p: PropParams = {}): PropInst => put(type, x, L, 0, p, y), slip = (t: string, x = W / 2 - 0.4, y = 1.5): void => { back('slip', x, y, { t, tilt: r.irange(-4, 4) }); };
  { const m = u.at.reduce((a, c) => [a[0] + g.X(c) + 0.5, a[1] + g.Z(c) + 0.5], [0, 0]).map((v) => (v / n) * CELL), x = (m[0] - ox) * rx + (m[1] - oz) * rz; put('rolldrum', x, 0, 180, { n, h: n > 1 ? 2.25 : 2.1, c: c0, ...(u.box ? { H: LOW / 100 } : {}) }); }
  switch (u.k) {
    case 'chairs': { const c = r.pick([0xb0573a, 0x2f6f8f, 0xd9b23c, 0x55606a]); for (let z = 0.62; z < L - 0.3; z += 0.62) for (let i = 0, m = Math.floor((W - 0.12) / 0.53); i < m; i++) put('chair', (i - (m - 1) / 2) * 0.53, z, 0, { c, lo: 1 }, 0, 1); lamp(); break; } // all of them look at whoever opens it
    case 'people': { lamp(9); for (let z = 0.95; z < L - 0.2; z += 0.92) for (let i = 0, m = Math.floor((W - 0.2) / 0.76); i < m; i++) put('mannequin', (i - (m - 1) / 2) * 0.76 + r.range(-0.04, 0.04), z, 180 + r.irange(-6, 6), { v: r.int(3), c: r.pick([0xe9e4d8, 0xd8d2c4, 0xcfc8ba]) }); break; } // and these do not
    case 'door': { put('door', 0, L * 0.58, 0, { c: r.pick([0x9a8468, 0xc9c0a8, 0x7a3b34]), k: 1 }); if (!u.box) put('bulb', 0, L * 0.3, 0, { l: 0.35, i: 9 }, H); break; }
    case 'pool': { if (r.chance(0.6)) back('sign', 0, 1.6, { i: 'sign_nodive' }); put('lightbox', 0, L / 2, 0, { i: 7, on: 1, c: 2 }, H); break; }
    case 'moon': { const R = Math.min(0.62, W / 2 - 0.3); put('moon', r.range(-0.2, 0.2), L - R - 0.12, 0, { r: cm(R), i: 2.2 }, R + 0.01); break; }
    case 'dogs': { lamp(12); const l = ['NO', 'NO', 'NOT YET']; for (let i = 0; i < 3; i++) { const x = (i - 1) * (W / 3); put('dog', x, L * 0.6, r.irange(-8, 8), { v: i }); put('word', x, L * 0.6 - 0.85, 0, { t: l[i], h: 0.11, c: 0xe9e6da, fl: 1 }, 0.002); } break; }
    case 'car': { put('car', 0, L / 2, r.pick([0, 180]), { c: r.pick([0x7f2a24, 0x24406b, 0xc9c5b6, 0x3d4a3e]) }); lamp(9, 0.5); break; }
    case 'bed': { put('bed', W / 2 - 0.62, L - 0.02, 0, { w: 0.9, l: 2, c: r.pick([0x5f7488, 0x86564a, 0x6d7a5c]) }); put('carton', -0.12, L - 0.32, 0, { w: 0.42, h: 0.46, l: 0.36 }); put('lamp', -0.12, L - 0.32, 0, { h: 0.4, on: 1, i: 9 }, 0.46); put('rug', -W / 4, L * 0.42, 90, { w: 1.1, l: 1.5, c: 0x7a3f35 }); back('clock', -W / 2 + 0.5, 1.75, { d: 0.26 }); put('mug', -W / 4 + 0.3, L * 0.45, 40, { c: 0xe6e2d6 }); put('note', -W / 2, L * 0.5, -90, { i: 20 }, 1.45); break; }
    case 'trees': { for (const [x, z] of [[-W * 0.27, L * 0.42], [W * 0.27, L * 0.36], [0, L * 0.74]]) put('xmastree', x, z, r.int(360), { v: 1, h: cm(r.range(1.7, 2.1)) }); break; }
    case 'sun': { back('halfsun', 0, 0.9, { r: 0.7, i: 5, on: 1 }); put('deckchair', 0, L * 0.42, 180, { c: r.pick([0x2f6f8f, 0xb5433a]) }); put('bucket', -0.85, L * 0.5, 0, {}); break; }
    case 'window': { back('window', 0, 0.9, { w: 1.1, h: 1.1, st: 0, i: 3.4 }); put('chair', 0, L * 0.5, 180, { wood: 1, c: 0x7a5434 }); break; }
    case 'clocks': { lamp(10); for (let i = 0; i < 9; i++) back('clock', ((i % 3) - 1) * (W / 3.3), 0.85 + Math.floor(i / 3) * 0.6, { d: 0.42 }); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) put('clock', (e * W) / 2, 0.9 + i * 0.62, e * 90, { d: 0.42 }, i & 1 ? 1.2 : 1.75); break; }
    case 'nest': case 'today': { lamp(10); if (u.k === 'today') slip('TODAY|IT IS NOT HERE.|IT IS BEING USED.', 0); break; }
    case 'tvs': { const m = Math.max(2, Math.floor(W / 0.72)); for (let j = 0; j < 2; j++) for (let i = 0; i < m; i++) put('crt', (i - (m - 1) / 2) * 0.68, L - 0.34, r.irange(-5, 5), { s: 0.56, k: 0, c: 0x2b2a28 }, j * 0.52); break; }
    case 'phone': { put('phone', 0, L * 0.55, r.irange(-20, 20), { c: 0x8c1b1f }); put('spotlight', 0, L * 0.55, 0, { on: 1, i: 900, c: 1, a: 24 }, H); break; }
    case 'exits': { for (const [x, z, a] of [[-0.45, L - 0.5, 14], [0.5, L - 0.42, -9], [0.12, L - 0.95, 4]]) put('exitsign', x, z, a, { on: 1, i: 5 }, 0.13); break; }
    case 'tub': { put('tub', 0, L - 0.1, 0, {}); for (let i = 0; i < 6; i++) put('candle', r.range(-W / 2 + 0.2, W / 2 - 0.2), L - 0.95 - r.range(0.05, 0.5), 0, { h: cm(r.range(0.12, 0.26)) }); break; }
    case 'nothing': { lamp(11); slip('NOTHING|DO NOT THROW AWAY.', 0); break; }
    case 'boxes': { lamp(11); const l = r.shuffle([...BOXED]); let i = 0; for (let z = L - 0.27; z > L * 0.42; z -= 0.56) for (let x = -W / 2 + 0.32; x < W / 2 - 0.2; x += 0.6) { const high = z > L - 0.4 ? r.irange(2, 4) : r.irange(0, 3); for (let y = 0; y < high; y++) put('carton', x + r.range(-0.03, 0.03), z, r.irange(-6, 6), { t: l[i++ % l.length], w: 0.5, h: 0.36, l: 0.44 }, y * 0.363); } break; }
    case 'stairs': { put('bulb', 0, 0.6, 0, { l: 0.3, i: 8 }, H); break; }
    case 'snowman': { lamp(9); put('snowman', 0, L * 0.55, 0, { v: 0 }); slip('NOT BEFORE WINTER.', -W / 2 + 0.35, 1.4); break; }
    case 'fire': { back('fireplace', 0, 0, {}); put('sofa', 0, L * 0.4, 180, { n: 1, c: 0x6b3f34 }); break; }
  }
}
