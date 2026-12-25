/**
 * ROOMS MADE FROM THEIR NAMES. Whoever has built them had a word, and what somebody had told them about it. They have taken care: everything that was said is so.
 *
 * They are landmarks like the ones in attractors.ts, and the same rules hold.
 */
import { M } from '../world/mats.ts';
import { CELL, E_DOOR, E_WIDE } from '../world/sheet.ts';
import { CLINIC, HOME, HOTEL, OFFICE } from './biomes.ts';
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
      S.port(0, 3, 3, E_DOOR).port(11, 3, 1, E_DOOR).port(11, 0, 0, E_DOOR); S.lights('dome', 5, 3, 1, 2, 26, 0, undefined, 7); R.mood = 'rest';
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
      for (let i = 0; i < 4; i++) S.wall(4 + i, 12, 2, 'chair', { wood: 1, gilt: 1, c: 0xbf9a50 }, 0, 0, { ...plain, out: 0.27 }); for (let i = 0; i < 6; i++) S.wall(15, 2 + i, 1, 'chair', { wood: 1, gilt: 1, c: 0xbf9a50 }, 0, 0, { ...plain, out: 0.27 });
      S.wall(8, 12, 2, 'slip', { t: rev === 3 ? 'BALLROOM|THE BAND HAS SNAPPED.|IT WENT ON UNTIL|ALL OF THEM WERE FLAT.|PLEASE SWEEP UP.' : 'BALLROOM|THEY COME IN PAIRS|AND IN EVENING DRESS.|THEY TURN AND TURN|FOR AS LONG AS|THE BAND PLAYS.' }, 1.5, 0); S.note(12, 12, 2, 10);
    },
  },
];
void HOME; void HOTEL;
