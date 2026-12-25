/**
 * ROOMS MADE FROM THEIR NAMES. Whoever has built them had a word, and what somebody had told them about it. They have taken care: everything that was said is so.
 *
 * They are landmarks like the ones in attractors.ts, and the same rules hold.
 */
import { DX, DZ } from '../core/iso.ts';
import { M } from '../world/mats.ts';
import { CELL, E_DOOR, E_WIDE } from '../world/sheet.ts';
import { RNG } from '../core/rng.ts';
import { CLINIC, HOME, HOTEL, OFFICE, UTILITY } from './biomes.ts';
import { APART, COUPLES, couple } from '../world/waltz.ts';
import { BOARDS, CHAIR, TOP } from './props_board.ts';
import type { PropParams } from './registry.ts';
import { AttractorDef, Opt, Site } from './site.ts';

const plain = { ident: false };

export const NAMED: AttractorDef[] = [
  {
    // the board meets here, and the chair is at the head of the table
    id: 'board', name: 'BOARD ROOM', biome: OFFICE, w: 13, h: 8, note: 21, revs: 5, thing: ['member', 'setting', 'boardportrait', 'word', 'chair'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.woodPanel, M.carpetDark, M.ceilW, 300).rect(0, 0, 13, 8), v = Math.min(4, rev), X = 6.4, Z = 4, L = 8.4, W = 1.7;
      S.port(0, 6, 3, E_DOOR).port(12, 1, 1, E_DOOR).port(5, 7, 2, E_WIDE, 2); S.lights('downlight', 2, 3, 0, 1, 118, 0, undefined, 0); R.mood = 'board';
      const at = (type: string, a: number, b: number, yaw: number, p: PropParams = {}, o: Opt = {}): void => { S.at(type, X + a / CELL, Z + b / CELL, yaw, p, o); }, edge = (a: number): number => (W / 2) * (1 - 0.24 * Math.pow((2 * a) / L, 2));
      at('boardtable', 0, 0, 0, { l: L, w: W }); for (const a of [-1.8, 1.8]) at('jug', a, 0, a > 0 ? 40 : 200, {}, { y: TOP });
      // from left to right, as the chair sees them
      const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], turn = [4, -7, 2, 9, -5, 6, -3, 8, -6, 3];
      order.forEach((k, i) => {
        const a = (4 - (i % 5) * 2) * 0.725, s = i < 5 ? -1 : 1, yaw = s < 0 ? 180 : 0, you = v === 3 && i === 7, gone = v === 4;
        at('member', a, s * (edge(a) + (you ? 1.02 : 0.45)), (yaw + (you ? 34 : v === 3 ? Math.round(Math.max(-38, Math.min(38, a * 13 * s + (s < 0 ? 0 : 0)))) : turn[i]) + 360) % 360, you ? { k: -1 } : gone ? { k, dust: 1 } : { k, ...(v > 0 && i === 0 ? { cut: 1 } : {}) });
        at('setting', a, s * (edge(a) - 0.2), yaw, { t: you ? 'YOU' : BOARDS[k].who, ...(gone ? { dry: 1, fell: i % 3 ? 0 : 1 } : {}), ...(v > 0 && !gone && i === 0 ? { w: 'OW' } : {}) }, { y: TOP, seed: 11 + i });
      });
      // the chair, and later whoever sits in for it
      const down = v === 2 || v === 3; at('member', L / 2 + 0.52, 0, 270, { k: down ? 10 : CHAIR }); at('setting', L / 2 - 0.22, 0, 270, { t: down ? 'ACTING CHAIR' : 'THE CHAIR' }, { y: TOP, seed: 31 }); if (down) at('chair', L / 2 + 1.35, 1.35, 118, { wood: 1, c: 0xa9825a, sh: 0.36, bh: 0.34 });
      S.mark(2, 2, 10, 4);
      // what they are going to talk about
      S.wall(0, 3, 3, 'whiteboard', { w: 2.3 }, 1.5, 0.3, plain); const say = (t: string, y: number, h: number, c: number, dx = 0): void => { S.wall(0, 3, 3, 'word', { t, h, c }, y, 0.3 + dx, { out: 0.024 }); }, ink = 0x1c2f66, red = 0x9a1510;
      if (v < 4) { say('AGENDA', 1.88, 0.085, ink); ['1 MINUTES', '2 CUTS', '3 ANY OTHER BUSINESS'].forEach((t, i) => say(t, 1.68 - i * 0.14, 0.066, 0x1b1b20)); if (v) for (const i of [0, 1]) say('DONE', 1.68 - i * 0.14, 0.07, red, 0.78); if (v === 3) say('4 NEW MEMBER', 1.26, 0.066, 0x1b1b20); } else { say('THE BOARD', 1.66, 0.1, ink); say('HAS BEEN DISSOLVED', 1.46, 0.1, ink); }
      // and who was here before
      const past: [number, string][] = [[1, '1921-1934'], [6, '1934-1958'], [CHAIR, '1958-1960'], ...(v > 0 ? [[0, '1960-LAST WEEK'] as [number, string]] : []), ...(v > 3 ? [[10, 'ACTING'] as [number, string]] : [])]; past.forEach(([k, y], i) => { S.wall(2 + i * 2, 0, 0, 'boardportrait', { k, y, tilt: [1.5, -2, 0, 1, -1][i] }, 1.72, 0, { seed: 5 + i }); });
      S.wall(2, 7, 2, 'slip', { t: 'BOARD ROOM|THE BOARD MEETS HERE.|THE CHAIR SITS AT THE|HEAD OF THE TABLE.|THEY DECIDE EVERYTHING.|PLEASE KNOCK.' }, 1.5, 0);
      S.wall(9, 7, 2, 'dresser', { w: 1.7, h: 0.8, n: 2, c: 0x5d3319 }, 0, 0, plain); S.wall(9, 7, 2, 'jug', {}, 0.805, 0.4, { ...plain, out: 0.24 }); S.wall(12, 5, 1, 'plant', { h: 1.7 }, 0, 0, plain); S.wall(0, 0, 3, 'plant', { h: 1.5 }, 0, 0, plain); S.wall(12, 3, 1, 'clock', { i: 0, a: 300, a2: 60 }, 2.2, 0, plain); S.note(11, 7, 2, 21); S.note(1, 0, 0, 17, 1);
    },
  },
  {
    // it is occupied
    id: 'rest', name: 'REST ROOM', biome: CLINIC, w: 12, h: 7, note: 9, revs: 5, thing: ['resting', 'sleepless', 'slip'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.twoTone, M.vctGreen, M.ceilW, 285).rect(0, 0, 12, 7), v = Math.min(4, rev), wool = [0xa3b9c4, 0xc4a98c, 0xaab58e, 0xc08f88, 0xa3a7c0];
      S.port(0, 3, 3, E_DOOR).port(11, 3, 1, E_DOOR).port(11, 0, 0, E_DOOR); S.lights('dome', 5, 3, 1, 2, 46, 0, undefined, 7); R.mood = 'rest';
      // whose bed it is, and from which version on they are up: a chair, a lamp, a door, a table, a telephone; a broom, a clock, a stand, a suitcase. The last one is not taken
      const beds: [number, number][] = [[0, 1], [1, 2], [3, 3], [5, 4], [7, 9], [2, 2], [4, 9], [6, 3], [8, 3], [-1, 9]];
      beds.forEach(([k, up], i) => { const north = i < 5, a = 1 + (i % 5) * 2, gone = v >= up, mine = k < 0, o = { ident: up < 9 || mine, seed: 3 + i }; S.wall(a, north ? 0 : 6, north ? 0 : 2, 'resting', { k: mine && v === 4 ? 20 : k, c: wool[(i * 3) % 5], ...(gone || (mine && v === 3) ? { up: 1 } : {}), ...(mine ? { t: v === 4 ? 'VISITING HOURS|ARE OVER.' : 'RESERVED' } : gone ? { t: 'CANNOT SLEEP' } : {}) }, 0, 0, { ...o, out: 0.02 }); });
      // between two beds there is a cupboard with a lamp or a glass of water on it
      for (const [a, north, on] of [[2, 1, 1], [4, 1, 0], [6, 1, 0], [8, 1, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0], [8, 0, 1]]) { S.wall(a, north ? 0 : 6, north ? 0 : 2, 'dresser', { w: 0.42, h: 0.56, n: 2, k: 1, c: 0xc9c5b4 }, 0, 0, plain); if (on) S.wall(a, north ? 0 : 6, north ? 0 : 2, 'lamp', { on: 1, i: 4.5, h: 0.42 }, 0.575, 0, { ...plain, out: 0.2 }); else S.wall(a, north ? 0 : 6, north ? 0 : 2, 'mug', { c: 0xc3cfcd }, 0.565, 0.05, { ...plain, out: 0.18 }); }
      // and those who are not in theirs. In the end all of them have come to see somebody
      const walk = ([[], [[0, 2.35, 2.6, 196]], [[0, 5.6, 3.1, 128], [1, 7.4, 3.8, 0], [2, 4.2, 4.0, 100]], [[0, 7.8, 4.4, 132], [1, 8.25, 5.6, 0], [2, 7.2, 3.6, 124], [3, 8.9, 3.1, 170], [6, 10.4, 3.6, 200], [8, 6.6, 4.4, 118]], [[0, 8.6, 5.35, 118], [1, 8.55, 6.35, 0], [2, 8.75, 4.55, 140], [3, 9.6, 4.3, 180], [6, 10.45, 4.65, 215], [8, 10.55, 5.6, 262], [5, 11.2, 4.4, 240]]] as [number, number, number, number][][])[v];
      for (const [k, a, b, yaw] of walk) S.at('sleepless', a, b, yaw, { k, ...(k === 1 ? { on: 1, i: v === 4 ? 17 : 11 } : {}) }); S.mark(1, 2, 10, 3);
      S.wall(0, 5, 3, 'slip', { t: 'REST ROOM|EVERYBODY NEEDS ONE|SOONER OR LATER.|PLEASE BE QUIET.|PLEASE LEAVE IT|AS YOU FOUND IT.' }, 1.5, 0); S.wall(11, 4, 1, 'exitsign', { i: 0 }, 2.3, 0, plain); S.wall(0, 1, 3, 'ivstand', {}, 0, 0, { ...plain, out: 0.3 }); S.wall(11, 5, 1, 'wheelchair', {}, 0, 0, { ...plain, out: 0.45 });
      S.note(10, 0, 0, 9); S.note(0, 0, 3, 13, 1);
    },
  },
  {
    // the balls. They come in pairs, and one has come alone
    id: 'dance', name: 'BALLROOM', biome: HOTEL, w: 16, h: 13, note: 10, revs: 4, thing: ['dancer', 'rubberband', 'slip'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.damaskCream, M.galFloor, M.ceilPlaster, 540).rect(0, 0, 16, 13), s = g.s, C = [9.5, 6.7];
      S.port(9, 12, 2, E_WIDE, 2).port(15, 10, 1, E_DOOR).port(0, 11, 3, E_DOOR); R.light = { px: 4, pz: 13, ox: S.x0, oz: S.z0, type: 'none', rot: 0, int: 0, col: 3 }; R.mood = 'dance';
      // where the band sits
      S.each(0, 3, 3, 7, (c) => { s.floorH[c] += 30; }); S.each(0, 3, 1, 7, (c) => { s.wMat[c] = M.cineRed; }); for (const [a, b, n, m] of [[3, 3, 1, 7], [0, 2, 3, 1], [0, 10, 3, 1]]) S.each(a, b, n, m, (c, i) => { if (a === 3 || i > 0) s.wMat[c] = M.woodPanel; });
      const say = ['LA|LA LA', 'LOUDER|SMILE', 'STOP WHEN/SOMEBODY/COMES', 'NOT SO/LOUD', 'AGAIN|AND/AGAIN'], tint = [0xc79a62, 0xb5382e, 0xc79a62, 0x3f7f57, 0x3c62a0]; for (let i = 0; i < 5; i++) { const b = 3.9 + i * 1.3, a = 1.1 + 0.28 * Math.cos((i - 2) * 0.9); S.at('chair', a, b, 90, { wood: 1, c: 0x6b4626 }, plain); S.at('rubberband', a - 0.02, b, 90, { k: i, c: tint[i], s: [0.88, 0.8, 1.02, 0.84, 0.92][i], w: [0.16, 0.15, 0.19, 0.15, 0.17][i] }, { y: 0.47, seed: 3 + i }); if (rev === 3) S.at('rubberband', a - 0.02, b, 90, { snap: 1, c: tint[i], s: [0.88, 0.8, 1.02, 0.84, 0.92][i] }, { y: 0.47, seed: 13 + i }); S.at('notestand', a + 0.6, b + (i < 2 ? -0.36 : 0.36), 270, { t: say[i] }, { ...plain, seed: 7 + i }); }
      // the light, and what throws it back
      for (const a of [5.4, 9.5, 13.6]) S.at('lustre', a, C[1], 11 * a, { w: 1.1, n: 14, d: 1.0, lc: 0 }, { ...plain, y: 5.4, seed: Math.round(a) }); for (let i = 0; i < 6; i++) S.wall(4 + i * 2, 0, 0, 'mirror', { w: 1.86, h: 3.1, f: 0.085, c: 0xc39a4c, gilt: 1 }, 2.05, 0, plain); for (let i = 0; i < 5; i++) S.wall(5 + i * 2, 0, 0, 'sconce', { i: 40 }, 2.5, 0, plain);
      // those who dance, and the one who has nobody
      const silk: [number, number][] = [[0x8a3238, 0x521c22], [0x5f7c92, 0x3a5062], [0xc4a86c, 0x8a7140], [0x5d7d66, 0x3a5444], [0x7a6484, 0x4c3c54], [0xc79a92, 0x94635c]], put = (n: number, a: number, b: number, yaw: number, p: PropParams): void => { S.at('dancer', C[0] + a / CELL, C[1] + b / CELL, Math.round((yaw * 180) / Math.PI + 720) % 360, { ...p, n, ...(rev === 3 ? { q: 0.6 } : {}) }, { seed: 21 + n }); };
      for (let i = 0; i < COUPLES; i++) { const q = couple(i, 0), X = Math.cos(q.a), Z = Math.sin(q.a); put(i * 2, q.x - X * APART[0], q.z - Z * APART[0], Math.atan2(X, -Z), { g: 0 }); put(i * 2 + 1, q.x + X * APART[1], q.z + Z * APART[1], Math.atan2(-X, Z), { g: 1, c: silk[i][0], c2: silk[i][1] }); } put(COUPLES * 2, -5.4, 5.4, 0.9, { g: 1, c: 0xeee5d0, c2: 0xcdbf98 });
      if (rev === 3) { // there is no air left in them. They are only in the room, and those who dance are only in the mirrors
        for (let i = 0; i < COUPLES; i++) { const q = couple(i, 21.5), X = Math.cos(q.a), Z = Math.sin(q.a), lie = (e: number, p: PropParams, k: number): void => { S.at('limp', C[0] + (q.x * 1.04 + X * e) / CELL, C[1] + (q.z * 1.1 + Z * e) / CELL, (i * 137 + k * 71) % 360, p, { seed: 41 + i * 2 + k }); }; lie(-1.02, { g: 0 }, 0); lie(1.0, { g: 1, c: silk[i][0], c2: silk[i][1] }, 1); }
        S.at('confetti', C[0] - 0.4, C[1] + 0.2, 0, { w: 9, l: 7, n: 420, s: 7 }, { seed: 61 }); S.wall(14, 12, 2, 'broom', {}, 0, 0);
      }
      S.mark(3, 2, 13, 10);
      for (let i = 0; i < 4; i++) S.wall(4 + i, 12, 2, 'chair', { wood: 1, gilt: 1, c: 0xcdb581 }, 0, 0, { ...plain, out: 0.27 }); for (let i = 0; i < 6; i++) S.wall(15, 2 + i, 1, 'chair', { wood: 1, gilt: 1, c: 0xcdb581 }, 0, 0, { ...plain, out: 0.27 });
      S.wall(8, 12, 2, 'slip', { t: rev === 3 ? 'BALLROOM|THE BAND HAS SNAPPED.|IT WENT ON UNTIL|ALL OF THEM WERE FLAT.|PLEASE SWEEP UP.' : 'BALLROOM|THEY COME IN PAIRS|AND IN EVENING DRESS.|THEY TURN AND TURN|FOR AS LONG AS|THE BAND PLAYS.' }, 1.5, 0); S.note(12, 12, 2, 10);
    },
  },
  {
    // there is one in every house
    id: 'living', name: 'LIVING ROOM', biome: HOME, w: 8, h: 7, note: 21, revs: 5, thing: ['dozer', 'lung', 'slip', 'crt'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.homeWallP, M.homeFloor, M.homeCeil, 255).rect(0, 0, 8, 7), v = Math.min(4, rev); R.mood = 'living'; R.light = { px: 9, pz: 9, ox: 0, oz: 0, type: 'none', rot: 0, int: 0, col: 3 };
      S.port(0, 5, 3, E_DOOR).port(7, 5, 1, E_DOOR).port(4, 6, 2, E_WIDE, 2);
      // where the light comes from (cells, m, how much of it)
      const lamps: [number, number, number, number][] = [[1.05, 0.5, 1.55, 1], [7.1, 6.1, 1.55, 0.8], [4.35, 0.35, 0.95, 0.4]];
      breathe(S, 8, 7, 2.55, lamps, ['0,5,3', '7,5,1', '4,6,2', '5,6,2', '0,2,3'], (a, b, d) => {
        if (d === 0) return { r: [0, 0.75, 0.9, 0.6, 0.5][v], ident: true, ...(v === 3 && (a === 5 || a === 6) ? { who: a === 5 ? '2@0.42' : '2@-0.78' } : v === 4 && a > 3 && a < 7 ? { who: a === 4 ? '2@0.86' : a === 5 ? '2@-0.34,3@0.28,4@0.84' : '3@-0.92,4@-0.36' } : {}) };
        if (d === 1 && b === 4) return { ident: true, ...(v === 2 ? { who: '1@-0.24' } : {}) }; return {};
      });
      // the sofa, what stands around it, and those they are fond of
      S.wall(2, 0, 0, 'dozer', { n: 3, c: 0x7a4a3a }, 0, 0.25, { out: 0.03 }); S.wall(1, 0, 0, 'floorlamp', { h: 1.6, on: 1, i: 52, up: 1, r: 9, lc: 3 }, 0, -0.55, { out: 0.42 }); S.wall(4, 0, 0, 'table', { w: 0.5, l: 0.45, h: 0.52, wood: 1 }, 0, -0.2, { out: 0.3 }); S.wall(4, 0, 0, 'lamp', { h: 0.45, on: 1, i: 13 }, 0.525, -0.2, { out: 0.3 });
      [[1, 0.35, 0.52, 3, 1.62], [2, 0.3, 0.66, 5, 1.68], [3, 0.2, 0.52, 7, 1.6]].forEach(([a, t0, s, i, y], k) => { S.wall(a, 0, 0, 'picture', { s, i, c: 0x6b4a2c, tilt: [-0.6, 0, 0.8][k], br: v ? 7.6 : 5.6 }, y, t0, { seed: k }); });
      S.at('rug', 2.7, 2.35, 0, { w: 2.9, l: 1.9, c: 0x7b3a34 }, plain); S.at('table', 2.7, 2.1, 0, { w: 1.15, l: 0.6, h: 0.42, wood: 1 }, plain); S.at('mug', 2.45, 2.0, 30, { c: 0xc9b98a }, { ...plain, y: 0.42 }); S.at('mug', 3.0, 2.2, 200, { c: 0xc9b98a }, { ...plain, y: 0.42 }); S.at('sofa', 5.1, 2.75, 300, { n: 1, c: 0x7a4a3a }, plain);
      // a window. It is open
      S.wall(0, 2, 3, 'window', { st: 1, w: 1.0, h: 1.2 }, 0.92, 0, plain); for (const s of [-1, 1]) S.wall(0, 2, 3, 'drapes', { s, w: 0.55, h: 2.18, c: 0x9a5444 }, 0.0, s * 0.42, plain);
      S.wall(7, 2, 1, 'warmth', { w: 1.1, h: 0.56, c: 0xd9cdb8 }, 0, 0, plain); S.wall(7, 0, 1, 'plant', { h: 1.4 }, 0, 0.1, plain); S.wall(0, 0, 3, 'plant', { h: 1.1 }, 0, 0, plain);
      S.wall(1, 6, 2, 'dresser', { w: 1.3, h: 0.5, n: 2, c: 0x7a5232 }, 0, 0, plain); S.wall(1, 6, 2, 'crt', { s: 0.62, k: 2, wood: 1 }, 0.505, 0, { ...plain, out: 0.05 }); S.wall(3, 6, 2, 'shelf', {}, 0, 0, plain); S.wall(7, 6, 2, 'floorlamp', { h: 1.6, on: 1, i: 40, up: 1, r: 9, lc: 3 }, 0, 0.1, { ...plain, out: 0.45 });
      S.wall(7, 4, 1, 'switch', {}, 1.12, 0.42, plain); S.wall(0, 4, 3, 'clock', { i: 0, a: 200, a2: 40, br: 3 }, 1.85, 0, plain);
      S.wall(7, 3, 1, 'slip', { t: 'LIVING ROOM|IT IS THE WARMEST.|THE FAMILY IS IN IT|EVERY EVENING.', br: 5 }, 1.5, 0); S.note(0, 6, 2, 21);
    },
  },
  {
    // two words: it is mush, and it is a room. They are small at first
    id: 'mush', name: 'MUSHROOM', biome: UTILITY, w: 12, h: 12, note: 21, revs: 5, thing: ['mushcap', 'mushling', 'mushbasket', 'mushknife', 'slip'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.concWall, M.concFloor, M.concCeil, 540).rect(0, 0, 12, 12), v = Math.min(4, rev), C = 6, own = new RNG(4401), rad = Math.PI / 180;
      S.port(0, 8, 3, E_WIDE, 2).port(11, 1, 1, E_WIDE, 2).port(7, 11, 2, E_DOOR); R.mood = 'mush'; S.lights('batten', 5, 5, 0, 0, 17, 0, undefined, 1);
      /** where one gets to from the stem: a (degrees) round from its front door, d (m) out */
      const at = (type: string, a: number, d: number, yaw: number, p: PropParams, o: Opt = {}): void => { S.at(type, C + (Math.sin(a * rad) * d) / CELL, C + (Math.cos(a * rad) * d) / CELL, (Math.round(yaw) + 720) % 360, p, o); };
      S.at('moss', C, C, 0, { r: 1.9, t: 0.012 }, { seed: 3 }); for (const [a, b, q, k] of [[1.1, 1.2, 0.7, 1], [10.6, 10.2, 0.9, 2], [0.9, 10.9, 0.5, 4], [11.0, 5.6, 0.45, 5]]) S.at('moss', a, b, k * 70, { r: q }, { ...plain, seed: k });
      S.at('mushcap', C, C, 180, v >= 2 ? { home: 1 } : {}, { seed: 9 });
      // the street round it: even numbers on one side, odd ones on the other. From which version on each of them is there
      const street: { a: number; d: number; yaw: number; n: number; h: number; up: number; home: number }[] = []; let even = 0, odd = 1; const gap = (a: number, m: number, w: number): boolean => Math.abs(((a - m + 540) % 360) - 180) < w;
      for (let a = 25; a < 336; a += 17.2) street.push({ a, d: 1.46 + own.range(-0.05, 0.05), yaw: 180 - a + own.range(-9, 9), n: (even += 2), h: own.range(0.34, 0.56), up: own.chance(0.42) ? 1 : 2, home: 0 });
      for (let a = 21; a < 340; a += 11.4) { if (gap(a, 118, 15) || gap(a, 238, 15)) continue; street.push({ a, d: 2.6 + own.range(-0.07, 0.07), yaw: -a + own.range(-9, 9), n: (odd += 2), h: own.range(0.3, 0.52), up: own.chance(0.4) ? 2 : 3, home: 0 }); } street.forEach((e, i) => { e.home = i % 3 === 1 ? 2 : own.chance(0.7) ? 1 : 0; });
      const left = [8, 21, 29]; // whoever has been round with the knife did not see these
      street.forEach((e, i) => { const h = Math.round(e.h * 100) / 100, whole = v < 4 || left.includes(i); if (e.up > v) return; at('mushling', e.a, e.d, e.yaw, { h, n: e.n, ...(whole ? (e.home ? { home: whole && v === 4 ? 2 : e.home } : {}) : { k: 4 }) }, { seed: 40 + i, y: 0.006 }); });
      // what comes up while nobody looks
      const late: [number, number, number][] = [[70, 3.5, 0], [292, 3.6, 0], [200, 3.45, 0], [150, 3.7, 0], [335, 3.5, 0], [30, 3.6, 0], [250, 3.6, 0], [110, 3.4, 0]]; late.forEach(([a, d], i) => at('mushling', a, d, i & 1 ? 180 - a : -a, v ? { h: 0.3 + 0.03 * ((i * 5) % 7), n: 101 + i, home: 1, late: i + 1 } : { h: 0.22 + 0.03 * ((i * 5) % 7), k: 1, late: i + 1 }, { seed: 90 + i }));
      // some of them do not care for the floor
      if (v === 2 || v === 3) { const wall = (a: number, b: number, d: number, l: [number, number, number][]): void => l.forEach(([t, y, h], i) => { S.wall(a, b, d, 'mushling', { k: 2, h, n: 201 + i + a * 2, ...(i % 3 < 2 ? { home: i % 2 ? 1 : 2 } : {}) }, y, t, { seed: 60 + i + a }); }); wall(3, 0, 0, [[-0.4, 0.62, 0.26], [0.3, 0.98, 0.3], [-0.15, 1.4, 0.24], [0.42, 1.78, 0.22]]); if (v === 3) { wall(4, 0, 0, [[0.05, 1.18, 0.28], [0.34, 0.5, 0.24], [-0.2, 2.1, 0.2]]); wall(0, 5, 3, [[-0.3, 0.8, 0.3], [0.3, 1.2, 0.26], [-0.1, 1.66, 0.22]]); } }
      // and what is always there
      for (const [a, b, d, t, h, k] of [[0, 0, 0, -0.2, 0.3, 3], [11, 11, 2, 0.2, 0.36, 3], [11, 4, 1, 0, 0.24, 3], [0, 11, 3, 0.1, 0.26, 1]] as const) S.wall(a, b, d, 'mushling', { k, h }, 0, t, { ...plain, out: 0.24, seed: a * 3 + b });
      if (v === 4) { // a nice afternoon for it
        const X = C + 1.05 / CELL, Z = C + 1.75 / CELL; S.at('mushbasket', X, Z, 24, {}); for (const [i, [a, b, y, yaw, nod, roll, h]] of [[-0.13, 0.03, 0.03, 200, -12, 16, 0.27], [0.13, -0.05, 0.04, 160, 14, -12, 0.25], [0.12, 0.1, 0.15, 236, 78, 8, 0.29], [-0.03, 0.13, 0.17, 205, 66, -6, 0.26], [-0.2, 0.02, 0.18, 118, 74, 12, 0.24]].entries()) S.at('mushling', X + a / CELL, Z + b / CELL, yaw, { h, n: 12 + i * 6, nod, roll, loose: 1, ...(i !== 1 ? { home: i % 2 ? 1 : 2 } : {}) }, { y, seed: 130 + i });
        S.at('mushknife', X + 0.42 / CELL, Z + 0.12 / CELL, 250, {}, { y: 0.004 });
      }
      S.wall(5, 11, 2, 'slip', { t: v === 4 ? 'MUSHROOM|ALL OF THESE|WERE GOOD.|THERE WILL BE MORE|IN THE MORNING.' : 'MUSHROOM|THEY COME UP OVERNIGHT|WHERE IT IS DAMP.|SOME ARE GOOD.|NOBODY CAN TELL.' }, 1.5, 0); S.note(9, 11, 2, 21); S.note(0, 6, 3, 15, 1);
    },
  },
  {
    // it is made of china, and has been filled
    id: 'tea', name: 'TEA ROOM', biome: HOTEL, w: 13, h: 11, note: 21, revs: 5, thing: ['teacup', 'teapot', 'teabag', 'sugar', 'lemonslice', 'bigspoon', 'lipmark', 'tealeaves', 'slip', 'clock'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.china, M.china, M.ceilPlaster, 420).rect(0, 0, 13, 11), v = Math.min(4, rev), deep = -45, RIM = 3.05, s = g.s; R.mood = 'tea' + v;
      S.port(0, 4, 3, E_DOOR).port(8, 0, 0, E_WIDE, 2).port(12, 0, 1, E_DOOR); R.light = { px: 9, pz: 9, ox: 0, oz: 0, type: 'none', rot: 0, int: 0, col: 3 };
      // the edge goes round two sides of it. The rest is full, or has been. Whoever stands in there must not be moved: a copy of it would have no steps
      S.each(2, 2, 11, 9, (c, i, j) => { s.floorH[c] = (j === 0 && i > 2 && i < 6) || (i === 0 && j > 5) ? -22 : deep; s.ident[c] = 1; if (v < 4) s.wet[c] = 255; else s.dye[c] = 8 + Math.round((s.floorH[c] - deep < 1 ? 39 : 16) / 4); });
      for (let i = 0; i < 13; i++) { if (i > 1) S.at('goldline', i + 0.5, 2, 180, {}, plain); for (const [a, b, d] of [[i, 0, 0], [i, 10, 2]]) S.wall(a, b, d, 'cuprim', {}, RIM - S.floor(a, b), 0, { ...plain, out: 0 }); } for (let j = 0; j < 11; j++) { if (j > 1) S.at('goldline', 2, j + 0.5, 90, {}, plain); for (const [a, b, d] of [[0, j, 3], [12, j, 1]]) S.wall(a, b, d, 'cuprim', {}, RIM - S.floor(a, b), 0, { ...plain, out: 0 }); }
      for (const [a, b] of [[4.6, 4.4], [9.4, 6.8]]) S.at('lustre', a, b, a * 9, { w: 0.85, n: 10, d: 0.45, lc: 0, i: 13 }, { ...plain, y: 4.2 - S.floor(a, b), seed: Math.round(a) });
      // the tables: where, how many chairs, from which one on, and what is on them
      const T = 0.745, tables: [number, number, number, number][] = [[4.9, 4.6, 3, 30], [8.6, 4.4, 2, 75], [11.2, 6.2, 2, 160], [5.2, 8.6, 3, 80], [8.9, 8.4, 4, 45]], cloth = [0x2f4f86, 0x9a3f48, 0x4d6b3c];
      tables.forEach(([a, b, n, turn], i) => {
        S.at('roundtable', a, b, turn, { r: 0.52, c: 0xf2ede0 }, plain); for (let k = 0; k < n; k++) {
          const w = ((turn + (k * 360) / n) * Math.PI) / 180, X = Math.sin(w), Z = Math.cos(w), off = v === 4 ? [0.96, 0.82, 1.12][(i + k) % 3] : 0.8; S.at('chair', a + (X * off) / CELL, b + (Z * off) / CELL, (Math.round(360 - turn - (k * 360) / n + (v === 4 ? [24, -9, -31][(i * 2 + k) % 3] : 0)) + 720) % 360, { wood: 1, gilt: 1, c: 0xe6decd }, { seed: i * 8 + k });
          const cup = (e: number, late = 0): void => { S.at('teacup', a + (X * 0.31) / CELL, b + (Z * 0.31) / CELL, (Math.round(-turn - (k * 360) / n) + 740) % 360, { k: e, c: cloth[(i + k) % 3], ...(late ? { late } : {}) }, { y: T, seed: i * 8 + k }); }; if (v === 0) { cup(0, 1); cup(1, 2); } else cup(v === 4 ? 2 : 1);
        } if (i !== 1) S.at('teapot', a, b, turn * 3, { c: cloth[i % 3] }, { ...plain, y: T });
      });
      // how it has been made
      S.at('teabag', 1.996, 6.4, 90, v === 4 ? { dry: 1 } : {}, { seed: 4 }); const lump = (a: number, b: number, yaw: number, y: number, k = 0): void => { S.at('sugar', a, b, yaw, k ? { k } : {}, { y, seed: Math.round(a * 7 + b * 3) }); };
      const many = [2, 5, 4, 3, 1][v]; [[11.6, 1.45, 8, 0], [11.05, 1.5, -5, 0], [11.4, 1.4, 21, 0.525], [10.5, 1.42, 14, 0], [10.95, 1.42, -12, 0.525]].slice(0, many).forEach(([a, b, yaw, y]) => lump(a, b, yaw + 360, y)); if (v > 1 && v < 4) { lump(7.0, 6.4, 30, 0, 1); lump(3.9, 7.0, 70, 0, 1); }
      if (v === 2) S.at('lemonslice', 7.1, 8.0, 0, { r: 0.56, qf: 3 }, { y: 0.375 }); if (v === 2 || v === 3) S.wall(10, 10, 2, 'bigspoon', {}, 0, 0, { out: 0 }); else if (v === 4) S.at('bigspoon', 6.5, 10.3, 90, { flat: 1 }, {});
      if (v === 4) { S.wall(5, 0, 0, 'lipmark', {}, RIM - 0.16, 0, { out: 0 }); S.at('tealeaves', 6.9, 6.5, 180, { k: 1, n: 560 }, { seed: 2 }); S.at('tealeaves', 7.1, 6.5, 0, { n: 430, w: 9.6, l: 8.2, hole: 0.42 }, { seed: 5 }); }
      // when it is open. There are two of them, one for before
      const five = { d: 0.5, i: 0, a: 0, a2: 150 }; if (v === 0) { S.wall(10, 0, 0, 'clock', { ...five, a: 306, a2: 146, late: 1 }, 2.1, 0); S.wall(10, 0, 0, 'clock', { ...five, late: 2 }, 2.1, 0); } else S.wall(10, 0, 0, 'clock', v === 4 ? { ...five, a: 190, a2: 166 } : five, 2.1, 0);
      S.wall(0, 2, 3, 'slip', { t: v === 4 ? 'TEA ROOM|CLOSED.|WE HOPE THAT YOU HAVE|ENJOYED YOUR ROOM.' : 'TEA ROOM|IT IS OPEN FROM FIVE.|IT IS SERVED HOT.|MILK? SUGAR? LEMON?' }, 1.5, 0); S.note(1, 0, 0, 21); S.note(0, 9, 3, 13, 1); S.wall(4, 0, 0, 'coatstand', { c: 0x2b2c34 }, 0, 0, { ...plain, out: 0.32 });
    },
  },
];
/** the walls of a room that breathes, w x h cells and high (m). lamps: where they are (cells, cells, m) and how much of the light is theirs. not: what does not, 'x,z,d'. own: what is different about some of them */
function breathe(S: Site, w: number, h: number, high: number, lamps: [number, number, number, number][], not: string[], own: (x: number, z: number, d: number) => PropParams & { ident?: boolean }): void {
  const has = (x: number, z: number, d: number): boolean => x >= 0 && z >= 0 && x < w && z < h && (d === 0 ? z === 0 : d === 1 ? x === w - 1 : d === 2 ? z === h - 1 : x === 0) && !not.includes(`${x},${z},${d}`);
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) for (let d = 0; d < 4; d++) if (has(x, z, d)) {
    const l = (d + 3) & 3, q = (d + 1) & 3, c = (e: number): number => Math.round(Math.max(-1.6, Math.min(1.6, e)) * 20) / 20;
    const from = (at: number): [number, number] => { const X = (x + 0.5 + DX[d] * 0.5 + DX[q] * at) * CELL, Z = (z + 0.5 + DZ[d] * 0.5 + DZ[q] * at) * CELL; let lx = 0, ly = 0, n = 0; for (const [a, b, y, k] of lamps) { const ex = a * CELL - X, ez = b * CELL - Z, out = Math.max(0.35, -(ex * DX[d] + ez * DZ[d])), right = ex * DX[q] + ez * DZ[q], up = y - 1.3, e = (k * out) / Math.pow(out * out + right * right + up * up, 2); lx += (right / out) * e; ly += (up / out) * e; n += e; } return [c(lx / n), c(ly / n + 0.35)]; }, [lx, ly] = from(-0.5), [mx, my] = from(0.5);
    const { ident = false, ...p } = own(x, z, d); S.wall(x, z, d, 'lung', { h: high, a: 0.055, e: (has(x + DX[l], z + DZ[l], d) ? 0 : 1) + (has(x + DX[q], z + DZ[q], d) ? 0 : 2), lx, ly, mx, my, ...p }, 0, 0, { ident });
  }
}
void HOTEL;
