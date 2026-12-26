/**
 * A place that is its own cellar. Where there is nothing instead of a floor one looks down into the same place once more, turned by half, and in there into the next one, as far as one can see. Where there is nothing
 * instead of a ceiling it is the other way round. None of it is built twice: what is further down is this place, drawn again for an eye that is as much further up (game/deep.ts), and whoever has fallen through is up here again.
 */
import { IDENT, Iso, isoInv, isoMul } from '../core/iso.ts';
import { M } from './mats.ts';
import type { Sheet } from './sheet.ts';

export interface Deep { /** for whoever is one storey further down: where that is up here. Half a turn about the middle of the opening, and up */ T: Iso; /** from one floor to the next, and how thick a floor is (m) */ high: number; thick: number; /** the middle of the opening (m) */ x: number; z: number; /** what is above and below is not this place but another one, and another one after that (gen/deck.ts). As long as there is none, it is dark there */ chain?: boolean; /** and there are stairs in it (gen/tiers.ts) */ tier?: boolean }

/** nothing below, nothing above: here one storey goes on in the next */
export const hollow = (s: Sheet, c: number): boolean => (!!s.deep || !!s.belt) && s.fMat[c] === M.nothing && s.cMat[c] === M.nothing;
/** the same for n storeys. Below 0: further up */
export function storeys(T: Iso, n: number): Iso { let o = IDENT; const q = n < 0 ? isoInv(T) : T; for (let i = Math.abs(n); i > 0; i--) o = isoMul(q, o); return o; }
/** nobody falls faster than that (m/s). Three storeys a second would flicker. And where every one of them is another place there is more to be seen on the way */
export const FASTEST = 8.4;
export const fastest = (d: Deep): number => (d.chain ? 5.2 : FASTEST);
