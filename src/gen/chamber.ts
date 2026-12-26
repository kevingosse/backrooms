/**
 * LOUDSPEAKER, FROM INSIDE. The box of world/band.ts once more, as large as it is for those who sit in it: 9.6 by 7.2 metres of plywood, with bars along one side. They have just gone. What there is out there is the room from which
 * somebody has looked in, and after a while somebody comes and looks in, see game/den.ts.
 *
 * It is a landmark like the ones in attractors.ts, and the same rules hold. It is only offered to those who have seen the box from outside.
 */
import { DEN, IDLE, LEAD, SEATS } from '../world/band.ts';
import { M } from '../world/mats.ts';
import type { PropInst } from '../world/sheet.ts';
import { CELL, E_DOOR } from '../world/sheet.ts';
import { MALL } from './biomes.ts';
import { BOARD, LAMPS, PLUG } from './props_band.ts';
import type { PropParams } from './registry.ts';
import { AttractorDef, Opt, Site } from './site.ts';

/** how large it is, and what is reserved for whatever is on the other side of the bars. Nobody ever gets there, and nothing in it is drawn */
const W = 8, D = 6, OUT = 1, plain = { ident: false };

export const CHAMBER: AttractorDef[] = [
  {
    id: 'den', name: 'LOUDSPEAKER', biome: MALL, w: W, h: D + OUT, note: 13, revs: 5, thing: ['denseat', 'slip', 'flightcase', 'loudbox', 'bandseats', 'band', 'bandpart', 'bandtape'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.ply, M.ply, M.ply, DEN.h * 100).rect(0, 0, W, D + OUT), s = g.s, v = Math.min(4, rev % 1000), put = (type: string, X: number, Z: number, yaw: number, p: PropParams, o?: Opt): PropInst => S.at(type, W / 2 + X / CELL, OUT + Z / CELL, yaw, p, o);
      S.each(0, 0, W, OUT, (c) => { s.floorH[c] = -20; s.ceilH[c] = 900; s.fMat[c] = s.wMat[c] = s.cMat[c] = M.nothing; }).mark(0, 0, W, OUT + 1); R.mood = 'den'; R.light = { px: 9, pz: 9, ox: 0, oz: 0, type: 'none', rot: 0, int: 0, col: 3 };
      // the first one is where they have run to
      S.port(7, 6, 1, E_DOOR).port(0, 2, 3, E_DOOR).port(3, 6, 2, E_DOOR);
      put('denbars', 0, 0, 0, { k: 'bars' }); for (const [X, Z] of [[-4.54, 0.4], [4.54, 0.4], [-4.54, 6.86]]) put('denbars', X, Z, 0, { k: 'post' }, plain); for (const [X, l, Z] of LAMPS) put('denbars', X, Z, 0, { k: 'lamp', l }, { y: DEN.h, ident: false });
      put('denbars', BOARD[0], BOARD[1], BOARD[2], { k: 'board' }, plain); put('denbars', 0, 0, 0, { k: 'wires' }, plain); S.wall(5, 6, 2, 'denbars', { k: 'plug' }, PLUG[1], 6.6 - 4.8 - PLUG[0], plain);
      S.wall(1, 6, 2, 'denbars', { k: 'wool', w: 3.2, h: 3.4, i: 1 }, 1.5, 0, plain); S.wall(6, 6, 2, 'denbars', { k: 'wool', w: 3.3, h: 3.3, i: 3 }, 1.55, 0.03, plain); S.wall(0, 4, 3, 'denbars', { k: 'wool', w: 3.2, h: 3.2, i: 4 }, 1.3, -0.1, plain); S.wall(7, 4, 1, 'denbars', { k: 'wool', w: 3.2, h: 3.2, i: 6 }, 1.3, 0.1, plain);
      for (const y of [0.35, 4.9]) { S.wall(0, 1, 3, 'denbars', { k: 'screws', n: 1, w: 1 }, y, -0.2, plain); S.wall(7, 2, 1, 'denbars', { k: 'screws', n: 2, w: 1.7 }, y, 0, plain); }
      const all = SEATS.map((q, i) => ({ ...q, i })).filter((q) => q.i !== LEAD), M0 = SEATS[LEAD];
      if (v === 0) for (const q of all) put('denseat', q.x, q.z, q.yaw, { k: 'seat', i: q.i, v: 1 });
      else if (v === 1) { // all of them have been at the bars
        for (let i = 0; i < 11; i++) put('denseat', -4 + i * 0.8, i === IDLE ? 1.15 : 0.72 + 0.09 * ((i * 7) % 3), i === IDLE ? 24 : ((i * 5) % 7) * 4 - 12, { k: 'chair' }); for (const q of all) if (q.kind !== 'drum') put('denseat', q.x, q.z, q.yaw, { k: 'thing', i: q.i }, { y: q.kind === 'bass' || q.kind === 'triangle' || q.kind === 'cello' ? 0 : -0.462 });
        S.wall(7, 5, 1, 'denseat', { k: 'stands', n: 6 }, 0, 0.1); S.wall(7, 4, 1, 'denseat', { k: 'stands', n: 5 }, 0, 0.2);
      } else if (v === 3) { // they have moved out
        S.wall(7, 5, 1, 'denseat', { k: 'stack', n: 5 }, 0, 0.1, { out: 0.26 }); S.wall(7, 4, 1, 'denseat', { k: 'stack', n: 6 }, 0, 0.3, { out: 0.26 }); S.wall(7, 3, 1, 'denseat', { k: 'stands', n: 6 }, 0, 0.3); ([[-1.9, 3.2, 12, 'FIDDLES', 0.95, 0.42], [-1.72, 4.15, 350, 'DOUBLE BASS', 1.75, 0.72], [0.35, 3.3, 94, 'HORN', 0.72, 0.62], [1.35, 2.75, 4, 'CELLO', 1.25, 0.5], [1.5, 3.62, 186, 'CELLO', 1.25, 0.5], [2.6, 3.1, 78, 'BEER MAT', 0.42, 0.34]] as const).forEach(([X, Z, yaw, t, w, h]) => put('flightcase', X, Z, yaw, { w, h, l: 0.52, t }));
      } else for (const q of all) if (v !== 4 || (q.i !== 2 && q.i !== 3)) put('denseat', q.x, q.z, q.yaw, { k: 'seat', i: q.i, v: 0 }); // two of them have made room for whoever wants to look into it
      if (v === 4) { const at = { y: -0.22 }; /* its foot is in the floor, so that one looks over it: whoever is behind it out there is exactly as far above its edge as one is oneself */ put('loudbox', M0.x, 0.34, 180, {}, at); const more = (type: string, p: PropParams = {}): void => { put(type, M0.x, 0.34, 180, p, at); }; more('bandseats'); more('bandseats', { v: 1 }); more('band'); more('bandtape'); more('bandpart', { i: LEAD, k: 0 }); for (const [i] of SEATS.entries()) { if (i !== IDLE) more('bandpart', { i, k: 1 }); more('bandpart', { i, k: 2 }); } }
      else { put('denseat', M0.x, M0.z, 0, { k: 'podium', v: +(v === 0) }); if (v === 2) put('denseat', M0.x, M0.z, 0, { k: 'tape' }); }
      S.wall(4, 6, 2, 'slip', { t: 'LOUDSPEAKER|' + ['SOMEBODY LOOKED IN.|WE ARE TAKING|A BREAK.', 'TODAY WE LOOK|AT THEM.|PLEASE DO NOT WAVE.', 'IT DOES NOT NEED US.|DO NOT TURN IT OFF.|THEY WOULD NOTICE.', 'WE HAVE FOUND|A LARGER ONE.', 'IT IS A BOX.|THERE IS ANOTHER ONE|IN IT.'][v] }, 1.52, 0); S.note(7, 2, 1, 13);
    },
  },
];
