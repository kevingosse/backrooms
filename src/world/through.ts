/** What there is around an opening from one storey into the next, see world/deep.ts */
import { Iso, rotVX, rotVZ } from '../core/iso.ts';
import { fromBelt, shafts } from './belt.ts';
import { Deep, hollow } from './deep.ts';
import { M } from './mats.ts';
import { CELL, PropInst, Sheet } from './sheet.ts';
import { VisibleSet } from './visible.ts';

export interface Through { /** the cells of the opening, its corners, and where it begins and ends (m) */ cells: number[]; rim: [number, number][]; box: [number, number, number, number]; /** what can be seen of a storey from in there at all, also by whoever is right between two of them, and of those that are further away */ wide: VisibleSet; near: VisibleSet }

export function through(s: Sheet): Through | null {
  if (!s.deep) return null; const cells: number[] = []; let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; for (let c = 0; c < s.open.length; c++) if (s.open[c] && hollow(s, c)) { cells.push(c); const x = c % s.w, z = (c / s.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
  if (!cells.length) return null; const box: Through['box'] = [x0 * CELL, z0 * CELL, x1 * CELL, z1 * CELL], [a, b, c, d] = box, e = 0.06, wide = new VisibleSet(), rim: [number, number][] = [[a, b], [a, d], [c, b], [c, d]];
  const from: [number, number][] = [[(a + c) / 2 + 0.01, (b + d) / 2 + 0.01], [a + e, b + e], [c - e, b + e], [a + e, d - e], [c - e, d - e]]; if (s.deep.tier) for (let i = 1; i < (x1 - x0) * 2; i++) from.push([a + (i * CELL) / 2, b + e], [a + (i * CELL) / 2, d - e]); if (s.deep.tier) for (let i = 1; i < (z1 - z0) * 2; i++) from.push([a + e, b + (i * CELL) / 2], [c - e, b + (i * CELL) / 2]); // the wider it is, the more there is that can only be seen from one end of it
  from.forEach(([x, z], i) => wide.compute360(s, x, z, s.far, 720, i > 0));
  const by = (q: number): number => { const x = (q % s.w) + 0.5, z = ((q / s.w) | 0) + 0.5; return Math.max(x0 - x, x - x1, z0 - z, z - z1); }; return { cells, rim, box, wide, near: new VisibleSet().only(s, [...wide.list.subarray(0, wide.n)].filter((q) => by(q) < (s.deep!.tier ? 6 : 4))) };
}

/** what is made anew for every picture, and only for the place they are in: everything that shows something else than itself, lamps that go on for whoever is there, and light under a door */
const alive = (p: PropInst): boolean => p.type.startsWith('mirror') || ['frosted', 'filmscreen', 'filmframe', 'monitors', 'fanstand', 'cuckoo', 'loudbox'].includes(p.type) || (p.type === 'denbars' && p.p.k === 'bars') || (p.type === 'vendcase' && p.p.on !== 0) || !!p.p.live || !!p.p.glim || p.p.fl === 5 || (p.type === 'crt' && p.p.k === 1) || (p.type === 'window' && Number(p.p.st) > 3) || (p.type === 'cineseats' && !p.p.still);
/**
 * What is wrong with the places around an opening, if anything. All that can be seen from in there has to be between this floor and the next one: what is higher or lower would stick out into another storey, and there it would be in
 * the picture as well. And whoever looks in from another place has to see what they will see when they are in there
 */
export function amiss(s: Sheet): string | null {
  if (s.belt) return odd(s);
  const o = through(s), D = s.deep; if (!o || !D) return null; for (let i = 0; i < o.wide.n; i++) { const c = o.wide.list[i]; if (hollow(s, c)) continue; if (s.floorH[c] < -D.thick * 100 || s.ceilH[c] > D.high * 100) return 'another height in sight of an opening'; if (D.chain && (s.wet[c] || [M.rainCeil, M.foilCeil].includes(s.cMat[c]) || [M.rainFloor, M.snow].includes(s.fMat[c]))) return 'weather in sight of an opening'; }
  const at = (x: number, z: number): boolean => { const X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X >= 0 && Z >= 0 && X < s.w && Z < s.h && o.wide.has(Z * s.w + X); }; return D.chain && s.props.some((p) => alive(p) && [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([x, z]) => at(p.x + x, p.z + z))) ? 'something alive in sight of an opening' : null;
}

/** What can be seen of a place by whoever rides past it (world/belt.ts), at any height. They keep to the middle of the cabin, and so far away from its open side */
export function past(s: Sheet): VisibleSet { const B = s.belt!, v = new VisibleSet(); let n = 0; for (const u of [0.35, 0.85]) for (const e of [1, -1]) for (const d of [0.3, 0.85]) { const [x, z] = fromBelt(B, u * e, d); v.compute360(s, x, z, s.far, 720, n++ > 0); } return v; }
/** Heights do not matter there: what is above the edge of a floor is one place, and what is below it another, wherever one stands. But as before nothing may be in sight that is only there for whoever is in that place */
function odd(s: Sheet): string | null {
  const v = past(s), [a, b] = shafts(s.belt!, CELL, s.w); if (!hollow(s, a) || !hollow(s, b)) return 'no shafts where they should be'; for (let i = 0; i < v.n; i++) { const c = v.list[i]; if (s.wet[c] || [M.rainCeil, M.foilCeil].includes(s.cMat[c]) || [M.rainFloor, M.snow].includes(s.fMat[c])) return 'weather in sight of the cabins'; }
  const at = (x: number, z: number): boolean => { const X = Math.floor(x / CELL), Z = Math.floor(z / CELL); return X >= 0 && Z >= 0 && X < s.w && Z < s.h && v.has(Z * s.w + X); }; return s.props.some((p) => !p.p.cab && alive(p) && [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([x, z]) => at(p.x + x, p.z + z))) ? 'something alive in sight of the cabins' : null;
}

/** b is what is below a: where whoever is in a would be in b. The openings are one above the other. k: how it has been turned for that (quarter turns) */
export function join(a: Deep, b: Deep, k: number): Iso { const n = (v: number): number => Math.round((v / CELL) * 2) / 2, x = n(a.x), z = n(a.z); return { k, tx: Math.round(n(b.x) - rotVX(k, x, z)), tz: Math.round(n(b.z) - rotVZ(k, x, z)), ty: Math.round((a.thick + b.high - b.thick) * 100) }; }

/** how far a picture reaches through the opening: below the floor that it is in, and above the ceiling (m, at the far end of it). Below 0: not even through */
export function reaches(o: Through, D: Deep, q: { x: number; y: number; z: number; pitch: number }, tan: number, aspect: number): [number, number] {
  const t = tan * 1.04, S = Math.sin(q.pitch), C = Math.cos(q.pitch), far = Math.max(...o.rim.map(([x, z]) => Math.hypot(x - q.x, z - q.z))) + 0.1;
  /** how steep it gets at the lower (-1) or upper edge of the picture, in the middle or in the corners */ const steep = (v: number): number => Math.max(...[0, 1.05 * aspect].map((u) => { const y = (S + v * t * C) * v, f = C - v * t * S; return !u && f <= 0.02 ? 1e4 : y / Math.max(0.02, Math.hypot(f, u * t)); }), 0);
  return [steep(-1) * far - q.y - D.thick, steep(1) * far - (D.high - D.thick - q.y)];
}
