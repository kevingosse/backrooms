/**
 * PLACES THAT GO ON IN THEMSELVES, FURTHER DOWN (world/deep.ts). They are landmarks like the ones in attractors.ts, and the same rules hold.
 */
import { M } from '../world/mats.ts';
import { CELL, E_DOOR, E_WIDE } from '../world/sheet.ts';
import { LOBBY } from './biomes.ts';
import { AttractorDef, Site } from './site.ts';

const plain = { ident: false };

/** nothing instead of a floor and nothing instead of a ceiling, w x h cells of it from x, z. What goes on below is this room again, turned by half about the middle of that. thick: how thick a floor is (cm) */
export function opening(S: Site, x: number, z: number, w: number, h: number, thick: number, side: number): void {
  const s = S.g.s, H = S.R.ceil + thick, X = 2 * (S.x0 + x) + w, Z = 2 * (S.z0 + z) + h; S.each(x, z, w, h, (c) => { s.floorH[c] = -thick; s.fMat[c] = s.cMat[c] = M.nothing; s.wMat[c] = side; s.ident[c] = 1; });
  s.deep = { T: { k: 2, tx: X, tz: Z, ty: H }, high: H / 100, thick: thick / 100, x: (X / 2) * CELL, z: (Z / 2) * CELL };
}

/** the same opening, but what is below it is somewhere else, and so is what is above it (gen/deck.ts, game/chain.ts). X, Z: its middle. As long as there is nothing there it is dark */
export function through(S: Site, X: number, Z: number): void { const D = S.g.s.deep!; D.chain = true; S.at('shaftend', X, Z, 0, {}, { y: 0.003 }); S.at('shaftend', X, Z, 0, { up: 1 }, { y: D.high - 0.002 }); }

export const STOREYS: AttractorDef[] = [
  {
    id: 'hole', name: 'HOLE', biome: LOBBY, w: 10, h: 10, note: 21, revs: 5, thing: ['cutfloor', 'chairjam', 'adrop', 'kickball', 'floorshade', 'shaftend'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.wpYellow, M.carpetY, M.ceilY, 270).rect(0, 0, 10, 10), v = rev % 1000, C = 0xa9825a;
      S.port(0, 2, 3, E_DOOR).port(9, 6, 1, E_WIDE, 2).port(2, 9, 2, E_DOOR); S.lights('troffer', 3, 3, 0, 0, 8.5); opening(S, 4, 4, 2, 2, 40, M.nothing); S.mark(3, 3, 4, 4); S.at('cutfloor', 5, 5, 0, { w: 2.4, l: 2.4, h: 0.4, fm: M.carpetY, cm: M.ceilY });
      // somebody sat there and looked into it. Later the chair has gone in, and after that it was only a matter of time
      const chair = (X: number, Z: number, yaw: number): void => { S.at('adrop', X, Z, yaw, { of: 'chair', wood: 1, c: C, cy: 0.45 }, { y: 0.45 }); S.at('floorshade', X, Z, yaw, { r: 0.3, k: 5, for: 1 }); };
      if (v === 4) S.at('chairjam', 5, 5, 0, { w: 2.4, high: 3.1, c: C }); else if (v === 3) through(S, 5, 5); else if (v === 1) S.at('adrop', 5.2, 4.9, 30, { of: 'chair', wood: 1, c: C, cy: 0.45, pit: 40, rol: 25 }, { y: 0.4 + 1.5 }); else if (v) chair(4.6, 3.55, 190); else chair(6.45, 4.8, 276);
      if (v < 3) { S.at('kickball', 3.45, 5.7, 0, { r: 0.14 }, { y: 0.14 }); S.at('floorshade', 3.45, 5.7, 0, { r: 0.17, k: 6, for: 2 }); }
      S.wall(5, 0, 0, 'slip', { t: v === 4 ? 'HOLE|IT HAS BEEN FILLED.|EVERYBODY|BROUGHT SOMETHING.' : v === 3 ? 'HOLE|THERE IS ANOTHER ONE.|IT GOES ALL THE WAY|THROUGH.' : 'HOLE|IT IS WHERE SOMETHING|IS MISSING.|IT HAS NO BOTTOM.|KEEP AWAY FROM|THE EDGE.' }, 1.5, 0); S.wall(8, 0, 0, 'plant', { h: 1.6 }, 0, 0, plain); S.note(0, 6, 3, 21);
    },
  },
];
