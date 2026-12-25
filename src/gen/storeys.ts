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

export const STOREYS: AttractorDef[] = [
  {
    id: 'hole', name: 'HOLE', biome: LOBBY, w: 10, h: 10, note: 21, revs: 1, thing: ['chair', 'slip'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.wpYellow, M.carpetY, M.ceilY, 270).rect(0, 0, 10, 10); void rev; void r;
      S.port(0, 2, 3, E_DOOR).port(9, 6, 1, E_WIDE, 2).port(2, 9, 2, E_DOOR); S.lights('troffer', 3, 3, 0, 0, 8.5); opening(S, 4, 4, 2, 2, 40, M.ply); S.mark(3, 3, 4, 4);
      S.at('chair', 6.6, 4.5, 270, { wood: 1, c: 0xa9825a });
      S.wall(5, 0, 0, 'slip', { t: 'HOLE|IT IS WHERE SOMETHING|IS MISSING.|IT HAS NO BOTTOM.|KEEP AWAY FROM|THE EDGE.' }, 1.5, 0); S.wall(8, 0, 0, 'plant', { h: 1.6 }, 0, 0, plain); S.note(0, 6, 3, 21);
    },
  },
];
