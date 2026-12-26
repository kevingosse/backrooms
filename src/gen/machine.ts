/**
 * VENDING MACHINE. A street at night, wet, and nobody on it. The only light comes out of a machine, and what there is behind its glass are the rooms they have been in: every one of them as it is at the
 * moment, with its lamps on and everything that stands in it, in a carton. Which ones is up to Director; how they get out of there is in game/vend.ts.
 */
import { M } from '../world/mats.ts';
import type { PropInst } from '../world/sheet.ts';
import { SLOTS, code, packed } from '../world/vend.ts';
import { NIGHT } from './biomes.ts';
import { DIM } from './gen.ts';
import type { PropParams } from './registry.ts';
import { AttractorDef, Opt, Site } from './site.ts';
import { NEW, WARES, plain } from './wares.ts';

/** how large this room is, for the one in there that is this one: cells, and how high (cm) */
export const SELF: [number, number, number] = [11, 9, 420];
/** and what it says on it */
const OWN: [string, string] = ['THIS PLACE', 'NOT FOR RESALE'];
/** where the machine stands, from the corner of the room (cells), and what is in it if nobody has said anything about that */
const AT = 5, USUAL = ['dog', 'waiting', 'house', 'lamp', 'swings', 'dinner', 'school', 'car', 'elephant', 'parts', 'birthday', 'garden'];

export const MACHINE: AttractorDef[] = [
  {
    id: 'vend', name: 'VENDING MACHINE', biome: NIGHT, w: SELF[0], h: SELF[1], note: 35, revs: 4, thing: ['vendcase', 'vendbox', 'vendcoil', 'vendcode'],
    build(g, R, x, z, rev, r) {
      const S = new Site(g, R, x, z, r).skin(M.nightHedge, M.paving, M.nightPanel, SELF[2]).rect(0, 0, SELF[0], SELF[1]), s = g.s, v = Math.min(3, rev % 1000), l = g.stock ?? USUAL;
      S.port(0, 1, 3, 0, 2).port(10, 6, 1, 0, 2).port(1, 8, 2, 0, 2);
      S.each(0, 0, 11, 1, (c) => { s.wMat[c] = M.nightWall; }).each(0, 2, 11, 4, (c) => { s.fMat[c] = M.roadWet; s.floorH[c] = -12; }); S.lights(DIM.type, 6, 6, 1, 1, 0.3); R.light!.col = DIM.col;
      const put = (type: string, p: PropParams, o?: Opt): PropInst => S.wall(AT, 0, 0, type, p, 0, 0, { out: 0.01, ...o }); put('vendcase', {});
      for (let i = 0; i < SLOTS; i++) { for (const e of [1, -1]) put('vendcoil', { i, s: e }); const id = plain(l[i] ?? ''); if (!id) continue; const own = id === 'vend', w = WARES[id], [a, b, c] = own ? SELF : w.size, t = own ? OWN : w.t; put('vendbox', { i, of: id, ...packed(a, b, c), t: t[0], u: t[1], c: own ? 0x23262c : w.c, ...(l[i].endsWith(NEW) ? { n: 1 } : {}) }); }
      for (const t of ['CHOOSE', 'THANK YOU', ...Array.from({ length: SLOTS }, (_, i) => code(i))]) put('vendcode', { t });
      S.at('lamppost', 8.6, 1.62, 180, { on: 0, h: 3.6, arm: 0.8 }, { ident: false }); S.at('bench', AT + 0.5, 7.6, 0, { l: 1.7, c: 0x4a4e4a }, { ident: false }); S.wall(7, 0, 0, 'bin', { c: 0x3c4a42 }, 0, 0.1, { ident: false }); void v;
    },
  },
];
