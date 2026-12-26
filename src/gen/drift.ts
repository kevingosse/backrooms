/**
 * Small revisions of a place you are standing in. The same sheet is generated again from the same seed and
 * then edited; the two versions are interchangeable for as long as nothing that was edited is in view.
 */
import { DX, DZ } from '../core/iso.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { DRAWINGS } from '../world/atlas.ts';
import { M } from '../world/mats.ts';
import { CELL, E_CRAWL, E_DOOR, E_HALF, E_LOWHALF, E_OPEN, E_WALL, E_WIDE, PropInst, getEdge, isOpen, ledge, propHash, setEdge } from '../world/sheet.ts';
import { CINEMA, CLINIC, HOME, HOTEL, MUSEUM, NIGHT, OFFICE, POOLS, STREET, WEATHER } from './biomes.ts';
import { Deco } from './decor.ts';
import type { Gen } from './gen.ts';
import type { PropParams } from './registry.ts';
import { barred, solidOutside } from './solid.ts';

export interface DriftSpec {
  seed: number;
  /** where it may happen: cells the player knows and is not looking at */
  cells: number[];
  /** how many edits, and how loud they may be, 0..1 */
  n: number; bold: number;
  /** nothing of the above. Whatever can look at something looks at whoever stands at x, z (m) and looks towards yaw. If there is nothing like that, there is a chair now */
  face?: [number, number, number];
  /** nothing of the above. This stands there now */
  put?: { type: string; x: number; y: number; z: number; yaw: number; p: PropParams };
}
const SEATS = new Set(['chair', 'dirchair', 'wchairs', 'swivel', 'sofa', 'bench', 'wheelchair', 'guardchair', 'desk', 'crt', 'bed', 'table', 'bodychair', 'bodytable']);
const LOOSE = new Set(['chair', 'swivel', 'plant', 'bin', 'boxes', 'barrel', 'cone', 'crt', 'floorlamp', 'table', 'gurney', 'wheelchair', 'cart', 'balloon', 'wetfloor', 'filecab', 'cooler', 'ivstand', 'bench', 'pallet', 'wchairs']);
const FLAT = new Set(['picture', 'note', 'clock', 'paper', 'sign']);
/** what has a front, and stands on its own */
const LOOKS = new Set(['filmcamera', 'filmlamp', 'dirchair', 'chair', 'swivel', 'wheelchair', 'guardchair', 'schooldesk', 'crt', 'monitor', 'mannequin', 'gnome', 'standee', 'coatstand']);
const LAMPS = new Set(['troffer', 'batten', 'downlight', 'spotlight', 'dome', 'slot', 'square', 'halo', 'yardlamp']);
/** there is no room for anything else up there */
const HANGS = new Set([...LAMPS, 'fan', 'bladefan', 'umbrella', 'pendant', 'armlamp']);
const touch = (p: PropInst) => { p.id = propHash(p.type, p.seed, p.p); };

/** what becomes of the third lot (see props_third.ts) and the fourth while nobody is looking, and what that is called */
const LATER: Record<string, [string, (p: PropParams) => PropParams | null]> = {
  nightmare: ['mare', (p) => (p.v ? null : { v: 1 })], icecone: ['melt', (p) => (p.v ? null : { v: 1 })], egghouse: ['hatch', (p) => (p.v ? null : { v: 1 })], pooltable: ['black', (p) => (p.v ? null : { v: 1 })], bulbbed: ['spring', (p) => (p.v ? null : { v: 1 })], timefly: ['time', (p) => (p.v ? null : { v: 1 })],
  armlamp: ['tired', (p) => (p.v || !p.top ? null : { v: 1 })], clotheshorse: ['horse', (p) => ({ turn: -Number(p.turn ?? -24) })],
  shadowhook: ['shade', (p) => { const n = Number(p.n ?? 4), on = Number(p.on ?? 11); for (let i = 0; i < n; i++) if (!((on >> i) & 1)) return { on: on | (1 << i) }; return null; }],
  hotdog: ['roll', (p) => (p.v ? null : { v: 1 })], waxes: ['shorter', (p) => (p.v ? null : { v: 1 })], steelspring: ['summer', (p) => (p.v ? null : { v: 1 })], trunktree: ['autumn', (p) => (p.v ? null : { v: 1 })], familytree: ['fewer', (p) => (p.v ? null : { v: 1 })], bunkbed: ['below', (p) => (p.v ? null : { v: 1 })], sleepers: ['sleepless', (p) => (p.v ? null : { v: 1 })],
  sleepbats: ['night', (p) => (p.v ? null : { v: 1 })], tongueshoes: ['step', (p) => (p.v ? null : { v: 1 })], deskmouse: ['mouse', (p) => (p.mz ? null : { mx: -0.05, mz: -0.2, turn: 7 })], pigeonholes: ['post', (p) => (Number(p.n ?? 10) < 2 ? null : { n: 1 })], vacuum: ['nose', (p) => ({ turn: -Number(p.turn ?? 24) })],
  // and of the fifth
  footbath: ['plug', (p) => (p.v ? null : { v: 1 })], hedgehog: ['shy', (p) => (p.v ? null : { v: 1 })], wingchair: ['awake', (p) => (p.v ? null : { v: 1 })], crowbar: ['orders', (p) => (p.v ? null : { v: 1 })], stilllife: ['eaten', (p) => (p.v ? null : { v: 1 })], leek: ['worse', (p) => (p.v ? null : { v: 1 })], countsheep: ['still', (p) => (p.v ? null : { v: 1, n: Number(p.n ?? 4013) + 3 })], posterbed: ['posters', (p) => ({ i: (Number(p.i ?? 0) + 1) % 7 })],
};

/** the kind of chair that would be there */
function addChair(biome: number, x: number, y: number, z: number, yaw: number): PropInst {
  const [type, p] = biome === OFFICE || biome === CLINIC ? (['swivel', {}] as const) : biome === HOME || biome === HOTEL || biome === STREET || biome === NIGHT || biome === CINEMA ? (['chair', { wood: 1, c: 0x7a5434 }] as const) : (['chair', { c: biome === POOLS ? 0xe4e2d8 : biome === MUSEUM ? 0x2b2b30 : biome === WEATHER ? 0xd9b23c : 0xb0573a }] as const); return { type, x, y, z, yaw, seed: 1, p: { ...p }, id: propHash(type, 1, { ...p }), ident: false, cells: [] } as PropInst;
}

export function applyDrift(g: Gen, d: DriftSpec): string[] {
  const s = g.s, r = new RNG(d.seed), own = new Set(d.cells), log: string[] = [];
  const at = (p: PropInst) => Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL), frozen = (c: number) => !!s.frozen[c] || !!s.tilt[c] || s.cMat[c] === M.foilCeil; // under a mirror one sees all of it
  // things leaning on a wall sit right at its face, so step back a little before asking which cell they are in
  const cellOf = (p: PropInst) => { const a = (p.yaw * Math.PI) / 180; return Math.floor((p.z - Math.cos(a) * 0.1) / CELL) * s.w + Math.floor((p.x + Math.sin(a) * 0.1) / CELL); };
  const near = s.props.filter((p) => !p.ident && (own.has(at(p)) || own.has(cellOf(p))) && !frozen(at(p)) && !frozen(cellOf(p)) && !p.p.qu), pickOf = (t: Set<string>) => { const l = near.filter((p) => t.has(p.type)); return l.length ? r.pick(l) : null; };
  const D = new Deco(g, r, d.bold); for (const p of s.props) { const c = cellOf(p); if (c >= 0 && c < s.open.length && !LAMPS.has(p.type)) { D.taken[c] = Math.max(D.taken[c], 1); for (let k = 0; k < 4; k++) if ((k * 90 + 180) % 360 === p.yaw) D.wall[c * 4 + k] = 1; }
    const w = p.type === 'rolldoor' || p.type === 'rolldrum' || p.type === 'rollback' ? Number(p.p.n ?? 2) : p.type === 'shopfront' ? 2 : 1; if (w > 1 && p.yaw % 90 === 0) { const a = (p.yaw * Math.PI) / 180, k = (((p.yaw + 180) / 90) | 0) & 3; for (let i = 0; i < w; i++) { const e = (i - (w - 1) / 2) * CELL, q = Math.floor((p.z + Math.sin(a) * e - Math.cos(a) * 0.1) / CELL) * s.w + Math.floor((p.x + Math.cos(a) * e + Math.sin(a) * 0.1) / CELL); if (s.open[q]) { D.taken[q] = Math.max(D.taken[q], 1); D.wall[q * 4 + k] = 1; } } } }
  /** where a door swings nothing may be set down, and when its opening is walled up it goes as well */
  const swings = new Set<number>(), leaf = (p: PropInst, c: number, k: number): boolean => p.type === 'swingdoor' && Math.hypot(p.x - (g.X(c) + 0.5 + DX[k] * 0.5) * CELL, p.z - (g.Z(c) + 0.5 + DZ[k] * 0.5) * CELL) < 0.7;
  for (const p of s.props) if (p.type === 'swingdoor') { const a = (p.yaw * Math.PI) / 180; for (const e of [-0.5, 0.5]) { const c = Math.floor((p.z - Math.cos(a) * e) / CELL) * s.w + Math.floor((p.x + Math.sin(a) * e) / CELL); swings.add(c); D.taken[c] = Math.max(D.taken[c], 1); } }
  const drop = (p: PropInst) => { s.props.splice(s.props.indexOf(p), 1); near.splice(near.indexOf(p), 1); };

  const reach = (bl?: Uint8Array): number => { let st = s.hinges.length ? s.hinges[0].cells[0] : -1; for (let c = 0; c < s.open.length && st < 0; c++) if (s.open[c]) st = c; const q = [st], seen = new Set(q); while (q.length) { const c = q.pop()!, x = c % s.w, z = (c / s.w) | 0; for (let k = 0; k < 4; k++) { if (!isOpen(s, x + DX[k], z + DZ[k])) continue; const n = c + DX[k] + DZ[k] * s.w, e = getEdge(s, x, z, k); if (seen.has(n) || (bl && barred(bl, c, k, n)) || e === E_WALL || e === E_HALF || e === E_LOWHALF || e === E_CRAWL || Math.abs(ledge(s, c, k)) > 34) continue; seen.add(n); q.push(n); } } return seen.size; };
  /** openings between rooms, as runs of parallel edges */
  const doors = (): { l: [number, number][]; k: number }[] => {
    const out: { l: [number, number][]; k: number }[] = [], done = new Set<number>();
    for (const c of d.cells) for (let k = 0; k < 4; k++) {
      const x = c % s.w, z = (c / s.w) | 0; if (done.has(c * 4 + k) || !isOpen(s, x + DX[k], z + DZ[k])) continue; const n = c + DX[k] + DZ[k] * s.w, e = getEdge(s, x, z, k); if (s.room[n] === s.room[c] || e === E_WALL || frozen(c) || frozen(n)) continue;
      const st = DX[(k + 1) & 3] + DZ[(k + 1) & 3] * s.w, l: [number, number][] = [[c, k]]; for (const q of [1, -1]) for (let i = 1; i < 6; i++) { const m = c + st * i * q, mn = m + DX[k] + DZ[k] * s.w; if (!s.open[m] || !s.open[mn] || s.room[m] !== s.room[c] || s.room[mn] !== s.room[n] || getEdge(s, m % s.w, (m / s.w) | 0, k) === E_WALL) break; l.push([m, k]); }
      let ok = true; for (const [m, q] of l) { done.add(m * 4 + q); if (frozen(m) || frozen(m + DX[q] + DZ[q] * s.w)) ok = false; } if (ok) out.push({ l, k: e });
    }
    return out;
  };
  const seal = (): boolean => { const l = r.shuffle(doors()), full = reach(bl); for (const o of l) { if (o.l.length > 3) continue; const P = s.props.slice(), w = P.filter((p) => o.l.some(([c, k]) => leaf(p, c, k))); if (w.length) s.props.splice(0, P.length, ...P.filter((p) => !w.includes(p))); for (const [c, k] of o.l) setEdge(s, c % s.w, (c / s.w) | 0, k, E_WALL); if (reach(bl) === full) { const up = s.props.filter((p) => p.type === 'rolldoor' && p.p.up && o.l.some(([c, k]) => Math.hypot(p.x - (g.X(c) + 0.5 + DX[k] * 0.5) * CELL, p.z - (g.Z(c) + 0.5 + DZ[k] * 0.5) * CELL) < 0.75)); /* somebody has shut it */ for (const p of up) { p.p = { ...p.p, up: 0, lock: 1 }; touch(p); } if (!up.length && r.chance(0.3)) { const q = D.at([o.l[0][0]], o.l[0][1]); D.on(q, 'paper', { i: 'kid' + r.int(DRAWINGS), w: 0.36, h: 0.283, tilt: r.irange(-5, 5) }, 1.3); } return true; } for (const [c, k] of o.l) setEdge(s, c % s.w, (c / s.w) | 0, k, o.k); if (w.length) s.props.splice(0, s.props.length, ...P); } return false; };
  const breach = (): boolean => {
    for (const c of r.shuffle([...d.cells])) for (let k = 0; k < 4; k++) { const x = c % s.w, z = (c / s.w) | 0; if (frozen(c) || !isOpen(s, x + DX[k], z + DZ[k])) continue; const n = c + DX[k] + DZ[k] * s.w; if (s.room[n] === s.room[c] || frozen(n) || getEdge(s, x, z, k) !== E_WALL || Math.abs(s.floorH[c] - s.floorH[n]) > 32 || D.wall[c * 4 + k] || D.wall[n * 4 + ((k + 2) & 3)] || D.taken[c] || D.taken[n] || s.ident[n]) continue; setEdge(s, x, z, k, r.chance(0.6) ? E_DOOR : E_WIDE); return true; } return false;
  };

  // an edit must not wall anybody in: whatever it puts down may only cost the cells it stands on
  const stock = (b: Uint8Array): number => b.reduce((a, v) => a + (v & 1), 0); let bl = solidOutside(s), free = reach(bl) + stock(bl);
  const undo = (): (() => void) => { const P = s.props.slice(), C = P.map((p) => ({ ...p })), n = near.slice(), N = s.eN.slice(), W = s.eW.slice(); return () => { s.props.splice(0, s.props.length, ...P); P.forEach((p, i) => Object.assign(p, C[i])); near.splice(0, near.length, ...n); s.eN.set(N); s.eW.set(W); }; };
  if (d.put) { // somebody was walking there, and it is this that stands there now, see Coat
    const q = d.put, p: PropInst = { ...q, p: { ...q.p }, seed: 1, id: propHash(q.type, 1, q.p), ident: false, cells: [] } as PropInst, c = at(p); if (!s.open[c] || frozen(c) || s.ident[c] || swings.has(c)) return ['']; const b = undo(); s.props.push(p); const nb = solidOutside(s); if (reach(nb) + stock(nb) < free) { b(); return ['']; } return ['put'];
  }
  if (d.face) {
    const [X, Z, yaw] = d.face, me = Math.floor(Z / CELL) * s.w + Math.floor(X / CELL), room = s.room[me], fx = Math.sin(yaw), fz = -Math.cos(yaw), hit: number[] = [], ok = (less: number): boolean => { const nb = solidOutside(s); return reach(nb) + stock(nb) >= free - less; }; // whether they can still get out is asked again when it is done, see Director.wake
    /** as far from the walls as it has to be to stand at any angle */
    const clear = (c: number, v: number, a: number, k0: number, k1: number, r0: number): number => { const m = (a + 0.5) * CELL, lo = D.isWall(c, k0) ? m - 0.52 + r0 : -1e9, hi = D.isWall(c, k1) ? m + 0.52 - r0 : 1e9; return Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100; };
    const l = s.props.filter((p) => { const c = at(p), q = Math.hypot(p.x - X, p.z - Z); return LOOKS.has(p.type) && !p.ident && !p.p.qu && s.room[c] === room && !frozen(c) && q > 1 && q < 34; }).sort((a, b) => Math.hypot(a.x - X, a.z - Z) - Math.hypot(b.x - X, b.z - Z));
    const turn = (p: PropInst): void => { const c = at(p), to = (Math.round((Math.atan2(X - p.x, -(Z - p.z)) * 180) / Math.PI) + 360) % 360; if (Math.abs(((to - p.yaw + 540) % 360) - 180) > 24) hit.push(c); p.yaw = to; if (p.y - s.floorH[c] / 100 < 0.1 && p.type !== 'schooldesk') { p.x = clear(c, p.x, g.X(c), 3, 1, 0.33); p.z = clear(c, p.z, g.Z(c), 0, 2, 0.33); } p.cells = []; };
    let back = undo(); for (const p of l) turn(p); if (!ok(l.length * 3)) { back(); hit.length = 0; for (const p of l.slice(0, 30)) { back = undo(); const n = hit.length; turn(p); if (!ok(1)) { back(); hit.length = n; } } }
    if (hit.length >= 2) return ['face', ...hit.map(String)];
    for (const [q, o] of [[2.4, 0], [2.9, 0.5], [2.9, -0.5], [1.9, 0], [3.5, 0], [3.4, 1], [3.4, -1], [2.2, 1], [2.2, -1], [1.7, 0.3], [1.7, -0.3], [-1.9, 0.2], [-2.5, 0], [-2.5, 0.9], [-2.5, -0.9], [-3.3, 0.4], [-3.3, -0.4], [-1.6, -0.3]]) { // there was nothing to sit on, so there is now
      const x = Math.round((X + fx * q - fz * o) * 100) / 100, z = Math.round((Z + fz * q + fx * o) * 100) / 100, c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); if (c < 0 || c >= s.open.length || !s.open[c] || s.room[c] !== room || frozen(c) || s.ident[c] || s.wet[c] > 60 || s.floorH[c] !== s.floorH[me] || D.doorway(c) || clear(c, x, g.X(c), 3, 1, 0.36) !== x || clear(c, z, g.Z(c), 0, 2, 0.36) !== z || s.props.some((p) => p.y < s.floorH[c] / 100 + 1.6 && Math.hypot(p.x - x, p.z - z) < 0.8)) continue;
      const b = undo(), biome = g.rooms.find((R) => R.id === room)?.biome ?? 0; s.props.push(addChair(biome, x, s.floorH[c] / 100, z, (Math.round((Math.atan2(X - x, -(Z - z)) * 180) / Math.PI) + 360) % 360)); if (ok(0)) return ['face', String(c)]; b();
    }
    return hit.length ? ['face', ...hit.map(String)] : ['face'];
  }
  // what somebody has made from a description does as described: he goes away by himself, what has a face opens its eyes, somebody else wears the coat, and the man comes out
  const e = new RNG(hashInts(d.seed, 71)); for (const p of e.chance(0.65) ? near : []) { const l = LATER[p.type], q = l?.[1](p.p); if (q) { p.p = { ...p.p, ...q }; touch(p); log.push(l[0]); break; } if (p.type === 'snowman' && p.p.v !== 2) { p.p = { ...p.p, v: 2 }; touch(p); log.push('thaw'); break; } if (p.type === 'facedclock' && !p.p.o) { p.p = { ...p.p, o: 1 }; touch(p); log.push('wake'); break; } if (p.type === 'coatstand' && !p.p.v && !p.p.back) { p.p = { ...p.p, v: 1 }; touch(p); log.push('coat'); break; }
    if (p.type === 'lighthouse' && !p.p.v && p.p.top) { p.p = { ...p.p, v: 1 }; touch(p); log.push('light'); break; } if (p.type === 'gift' && !p.p.v) { p.p = { ...p.p, v: 1 }; touch(p); log.push('gift'); break; } if (p.type === 'fireplace' && p.p.legs === 1) { p.p = { ...p.p, legs: 2 }; touch(p); log.push('claus'); break; }
    if (p.type === 'manhole' && !p.p.v && p.p.lid) { // the lid will lie beside it, and nobody may see it get there
      const a = (p.yaw * Math.PI) / 180, X = p.x + Math.cos(a) * 0.44, Z = p.z + Math.sin(a) * 0.44, l = [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([i, j]) => Math.floor((Z + j) / CELL) * s.w + Math.floor((X + i) / CELL)); if (!l.every((c) => own.has(c) && !frozen(c) && s.room[c] === s.room[l[0]] && s.floorH[c] === s.floorH[l[0]]) || s.props.some((q) => q !== p && q.type !== 'bayline' && Math.abs(q.x - X) < 1.25 && Math.abs(q.z - Z) < 1.25 && q.y < p.y + 1.5)) continue;
      const back = undo(); p.p = { ...p.p, v: 1 }; touch(p); const nb = solidOutside(s), f = reach(nb) + stock(nb); if (f < free) { back(); continue; } bl = nb; free = f; for (const c of l) D.taken[c] = 2; log.push('lid'); break;
    } }
  for (let i = log.length ? 1 : 0, tries = 0; i < d.n && tries < 30; tries++) {
    const back = undo();
    const op = r.weighted([['turn', 5], ['gone', 3], ['ceil', 0.4 + 3 * d.bold], ['twin', 2], ['blank', 2.5], ['seal', 2.5 + 2 * d.bold], ['breach', 1.4], ['dark', 1.2], ['door', 1.6], ['near', 1.6], ['appear', 1.8]] as const); let ok = false;
    if (op === 'turn') { const p = pickOf(SEATS); if (p) { for (const q of d.bold > 0.55 ? near.filter((q) => q.type === p.type) : [p]) q.yaw = (q.yaw + 180) % 360; ok = true; } }
    else if (op === 'gone') { const p = pickOf(LOOSE) ?? pickOf(FLAT); if (p) { drop(p); ok = true; } }
    else if (op === 'ceil') { const p = pickOf(LOOSE), c = p ? at(p) : -1; if (p && c >= 0 && s.open[c] && !s.props.some((q) => q !== p && HANGS.has(q.type) && Math.hypot(q.x - p.x, q.z - p.z) < 1)) { p.y = s.ceilH[c] / 100; p.p = { ...p.p, qu: 1 }; touch(p); ok = true; } }
    else if (op === 'twin') { const p = pickOf(LOOSE); if (p) { const a = (p.yaw * Math.PI) / 180, x = p.x + Math.cos(a) * 0.62, z = p.z + Math.sin(a) * 0.62, c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); if (own.has(c) && s.room[c] === s.room[at(p)] && !frozen(c) && !swings.has(c) && Math.abs((x / CELL) % 1 - 0.5) < 0.3 && Math.abs((z / CELL) % 1 - 0.5) < 0.3) { s.props.push({ ...p, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, cells: [] }); ok = true; } } }
    else if (op === 'blank') { const p = pickOf(FLAT); if (p) { if (p.type === 'note') p.p = { ...p.p, i: 23 }; else if (p.type === 'picture') p.p = r.chance(0.5) ? { ...p.p, bk: 1, m: s.wMat[cellOf(p)] } : { ...p.p, tilt: 180 }; else if (p.type === 'clock') p.p = { ...p.p, hands: 0 }; else p.p = { ...p.p, tilt: 180 }; touch(p); ok = true; } }
    else if (op === 'near') { const p = pickOf(new Set(['chair', 'swivel', 'wheelchair', 'crt', 'cart', 'bodychair', 'footlamp'])); if (p) { const c = r.pick(d.cells); if (!frozen(c) && !D.taken[c] && !D.doorway(c) && s.room[c] === s.room[at(p)] && s.wet[c] !== 255) { p.x = Math.round((g.X(c) + 0.5) * CELL * 100) / 100; p.z = Math.round((g.Z(c) + 0.5) * CELL * 100) / 100; p.y = s.floorH[c] / 100; D.taken[c] = 2; ok = true; } } }
    else if (op === 'dark') { const p = pickOf(LAMPS); if (p && p.p.on === 1) { p.p = { ...p.p, on: 0 }; touch(p); ok = true; } }
    else if (op === 'seal') ok = seal(); else if (op === 'breach') ok = breach();
    else { const c = r.pick(d.cells), k = r.int(4); if (!frozen(c) && D.isWall(c, k) && !D.wall[c * 4 + k] && !D.taken[c] && s.wet[c] !== 255) { const q = D.at([c], k); if (op === 'door') D.on(q, 'door', { c: r.pick([0x9a8468, 0xb7a88c, 0xc9c0a8]), hy: 1, hx: 0.82, ajar: r.chance(0.3) ? r.irange(4, 12) : 0 }); else D.on(q, 'chair', { c: r.pick([0xb0573a, 0x3f6f87, 0x7a7a72]) }, 0, 0, { out: 0.5, yaw: r.chance(0.6) ? 180 : 0 }); D.use(q, true); ok = true; } }
    if (!ok) continue; const nb = solidOutside(s), f = reach(nb) + stock(nb); if (f < free) { back(); continue; } bl = nb; free = f; i++; log.push(op);
  }
  return log;
}
