/**
 * A hall without walls around it. One block of it is laid out, and that block goes on in every direction for as long as somebody
 * cares to walk. Here and there stands something like the core of an office tower: four blind walls and an opening, and in it a
 * corridor to somewhere else. Everything repeats after 43 m, and one can see for twice that.
 */
import { DX, DZ, IDENT, Iso, isoCX, isoCZ, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { hashInts } from '../core/rng.ts';
import { wrapPi } from '../core/math.ts';
import { CELL, E_OPEN, HingeInfo, Sheet, addProp, getEdge, newSheet, setEdge } from '../world/sheet.ts';
import { shade } from '../world/sun.ts';
import { BIOMES, NIGHT, STREET, THIN } from './biomes.ts';
import { decorate } from './decor.ts';
import { Gen, HingeX, Room } from './gen.ts';
import { MOODS, column, fieldHall, layHall, moveHall, settle, wallAt } from './halls.ts';
import { annotate } from './notes.ts';
import { blend, leaveBare } from './raw.ts';
import { Retry, SheetSpec, corners, even, flight, info, layEntry, level, makeWay, nextDoor, prune, rotLight, steep, stranded } from './make.ts';

/** cells along one side of the block. All patterns fit into it: bays of 2, 3, 4, 6 and 9 */
export const TILE = 36;
/** how many more of it lie around the one in the middle, on every side. That decides how far one can see (m): the edge of the sheet must never come into view */
export const RINGS = 2; const FAR = Math.floor(RINGS * TILE * CELL - 2);

type Box = [number, number, number, number];

const size = (g: Gen, h: HingeInfo): number => { const x = h.cells.map((c) => g.X(c)), z = h.cells.map((c) => g.Z(c)); return (Math.max(...x) - Math.min(...x) + 1) * (Math.max(...z) - Math.min(...z) + 1); };

export function fieldSheet(spec: SheetSpec, seed: number): Sheet {
  const g = new Gen(TILE, TILE, seed); g.guests = spec.guests ?? []; const s = g.s, r = g.r, must: number[] = [], B = BIOMES[spec.biome], boxes: Box[] = [], parts: Box[] = [], lanes = new Set<number>(), rims: [number, number, number][] = [];
  s.tags.biome = spec.biome; s.tags.seed = spec.seed; g.torus = true;
  /** is there room to walk all around it? */
  const alone = (b: Box, m = 4): boolean => !(b[0] < 2 || b[1] < 2 || b[2] > TILE - 3 || b[3] > TILE - 3 || [...boxes, ...parts].some((q) => b[0] - q[2] < m && q[0] - b[2] < m && b[1] - q[3] < m && q[1] - b[3] < m));
  /** the block of wall around a corridor, and the way from its door to the outside. False when it gets in the way of something */
  const core = (h: HingeInfo, m = 4): boolean => {
    const H = h as HingeX, ends = h.innerOpen ? H.inP : H.outP, inside = new Set(h.cells), b: Box = [99, 99, -1, -1], lane: number[] = [];
    for (const c of h.cells) { b[0] = Math.min(b[0], g.X(c)); b[1] = Math.min(b[1], g.Z(c)); b[2] = Math.max(b[2], g.X(c)); b[3] = Math.max(b[3], g.Z(c)); }
    if (!alone(b, m)) return false;
    for (const p of ends) for (let x = g.X(p.c) + DX[p.d], z = g.Z(p.c) + DZ[p.d]; x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]; x += DX[p.d], z += DZ[p.d]) { const c = g.c(x, z); if (inside.has(c)) return false; lane.push(c); }
    if (lane.length > 10) return false; boxes.push(b); for (const c of lane) lanes.add(c); return true;
  };
  // somebody is standing in a room just like this one, and will turn round in a moment. A corner of it stands here, two walls and
  // some carpet, and the rest of the room is the hall. Or all of it is here, but outside the door there is nothing else
  let R: Room | null = null; const near = new Set<number>();
  for (const k of spec.kin ?? []) {
    if (!k.lead) continue; const st = k.stamp, F = st.room!, whole = k.anchor < 0; if (R && whole) continue; let q: ReturnType<Gen['place']> = null, Q: Room | null = null;
    for (let i = 0; i < 80 && !q; i++) {
      const T: Iso = { k: r.int(4), tx: 0, tz: 0 }, b: Box = [99, 99, -99, -99]; for (const c of st.cells) { const x = isoCX(T, c.x, c.z), z = isoCZ(T, c.x, c.z); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
      const w = b[2] - b[0], h = b[3] - b[1]; if (w > TILE - 9 || h > TILE - 9) throw new Error('too long for an endless hall'); T.tx = r.irange(4, TILE - 5 - w) - b[0]; T.tz = r.irange(4, TILE - 5 - h) - b[1]; b[0] += T.tx; b[2] += T.tx; b[1] += T.tz; b[3] += T.tz; if (!alone(b)) continue;
      const like = { ...F, floor: 0, light: rotLight(F.light, T), hall: moveHall(F.hall, T) }; Q = whole ? g.room('kin', F.biome, { ...like, light: null, hall: null }) : R ?? fieldHall(g, F.biome, TILE, like); q = g.place(st, Q, [0, 0, 0, 0], 1, undefined, () => T, -F.floor); if (q) parts.push(b);
    }
    if (!q || !Q) { if (R) continue; throw new Retry('field part'); } if (!whole) R = Q; for (const [x, z, v] of st.rim) rims.push([isoPX(q.T, x, z), isoPZ(q.T, x, z), v]);
    s.kins.push({ target: k.target, anchor: k.anchor, lead: true, T: q.T, room: Q.id, cells: q.cells, x: isoPX(q.T, k.x / CELL, k.z / CELL) * CELL, z: isoPZ(q.T, k.x / CELL, k.z / CELL) * CELL, yaw: wrapPi(k.yaw + (q.T.k * Math.PI) / 2) });
    must.push(Q.id); if (!whole) nextDoor(g, Q, st, q.T, q.need, q.from, true); else for (const c of q.need) lanes.add(c); if (whole || !F.hall) for (const c of q.cells) for (let z = -1; z < 2; z++) for (let x = -1; x < 2; x++) near.add(c + z * TILE + x); // nothing of the pattern right behind its walls
  }
  if (spec.entry) { must.push(layEntry(g, spec.entry, [2, 2, TILE - 3, TILE - 3], () => true)); if (!core(s.hinges[0])) throw new Retry('field entry'); }
  const few = (spec.biome === STREET || spec.biome === NIGHT) && !R; // where there are houses, the ways out must not take up all the room
  for (let i = 0, n = 0; i < 160 && n < (few ? 2 : 3); i++) {
    const ports = g.ports.length, props = s.props.length, eN = s.eN.slice(), eW = s.eW.slice(), h = g.makeHinge(spec.biome, 4), own = h ? h.cells.flatMap((c) => [0, 1, 2, 3].map((d) => [g.X(c), g.Z(c), d, getEdge(s, g.X(c), g.Z(c), d)])) : [];
    s.eN.set(eN); s.eW.set(eW); for (const [x, z, d, k] of own) setEdge(s, x, z, d, k); // where it was tried out it has left walls, some of them across other people's doors
    if (!h) continue; if ((!few || i > 60 || size(g, h) < 70 + i) && core(h, i < 80 ? 4 : 3)) { must.unshift(s.room[h.cells[0]]); n++; continue; }
    g.erase(h.cells); s.eN.set(eN); s.eW.set(eW); s.hinges.pop(); g.ports.length = ports; s.props.length = props; g.rooms[g.rooms.length - 1].cells = [];
  }
  if (s.hinges.filter((h) => h.innerOpen).length < 2) throw new Retry('field exits');
  for (const p of s.props) p.fixed = true;

  // all that is not wall is the hall
  if (!R) { R = fieldHall(g, spec.biome, TILE, undefined, spec.want); settle(g, R.hall!, (x, z) => boxes.some((b) => x >= b[0] - 1 && x <= b[2] + 1 && z >= b[1] - 1 && z <= b[3] + 1), r); } const top = R, core2 = (c: number): boolean => !boxes.some((b) => g.X(c) >= b[0] - 1 && g.X(c) <= b[2] + 1 && g.Z(c) >= b[1] - 1 && g.Z(c) <= b[3] + 1);
  for (const N of stranded(g)) if (!flight(g, spec.biome, () => ({ a: 1, b: 1, kind: 'room', min: 1 }), { from: N, to: 0, into: top, ok: core2 })) throw new Retry('no stairs');
  const H = R, wall = new Set<number>(); for (const b of boxes) for (let z = b[1]; z <= b[3]; z++) for (let x = b[0]; x <= b[2]; x++) if (!lanes.has(g.c(x, z))) wall.add(g.c(x, z));
  for (let z = 0; z < TILE; z++) for (let x = 0; x < TILE; x++) if (!wall.has(g.c(x, z))) g.open(H, x, z);
  for (const Q of g.rooms) if (Q !== H && Q.cells.length && g.find(Q.id) !== g.find(H.id)) { const l = g.shared(Q, H.id).get(H.id); if (l && Q.kind !== 'hinge') g.connect(Q, H, l); } // what can only be looked into needs a door of its own
  // room to walk around the walls and in and out of the doors
  R.clear = new Set([...lanes, ...near]); for (const c of R.cells) { const x = g.X(c), z = g.Z(c); if (boxes.some((b) => x >= b[0] - 1 && x <= b[2] + 1 && z >= b[1] - 1 && z <= b[3] + 1)) R.clear.add(c); }
  for (const p of g.ports) { let x = p.x, z = p.z; for (let i = 0; i < 9; i++) { x += DX[p.d]; z += DZ[p.d]; if (x < 0 || z < 0 || x >= TILE || z >= TILE) break; if (i > 3 && !lanes.has(g.c(x, z))) break; R.clear.add(g.c(x, z)); } }
  g.rim = (x, z, d) => wallAt(H.hall!, x, z, d); layHall(g, R); must.push(R.id); s.tags.rims = `${rims.length} ${corners(g, rims)}`; const start = prune(g, must); for (const Q of g.rooms) if (Q === R || Q.kind === 'hall' || Q.kind === 'stairs') g.lights(Q); even(g); decorate(g, spec); makeWay(g, start); steep(s); level(s); if (spec.raw) { leaveBare(g, spec.raw, hashInts(seed, 91)); annotate(g, hashInts(seed, 92)); }
  for (const Q of g.rooms) if (Q.cells.length) s.rooms.push(info(g, Q));
  const p = g.ports.find((q) => g.rooms[q.room - 1].kind === 'hinge')!; s.spawn = { x: (p.x + DX[p.d] * 2 + 0.5) * CELL, z: (p.z + DZ[p.d] * 2 + 0.5) * CELL, yaw: (p.d * Math.PI) / 2 };
  Object.assign(s.tags, { field: 1, loopRoom: R.id, fog: (MOODS[R.hall!.kind]?.fog ?? B.fog)[3] * THIN });
  const a = repeat(s, R); if (g.bare) { blend(a, Uint8Array.from({ length: a.open.length }, (_, c) => g.bare![(((c / a.w) | 0) % TILE) * TILE + ((c % a.w) % TILE)])); } return a;
}

/** the same block again and again, side by side. Only the one in the middle has its things in it: what is seen in the others are pictures of them */
export function repeat(a: Sheet, R: Room): Sheet {
  const N = a.w, M = a.h, X0 = N * RINGS, Z0 = M * RINGS, s = newSheet(N + 2 * X0, M + 2 * Z0, a.seed), h = R.hall!, by = { k: 0, tx: X0, tz: Z0, ty: 0 };
  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) {
    const c = z * s.w + x, q = (z % M) * N + (x % N); for (const k of ['open', 'room', 'floorH', 'ceilH', 'tilt', 'fMat', 'cMat', 'wMat', 'ident', 'frozen', 'wet', 'dye', 'wave'] as const) s[k][c] = a[k][q];
    s.eN[c] = a.eN[q]; s.eW[z * (s.w + 1) + x] = a.eW[(z % M) * (N + 1) + (x % N)];
  }
  // walls of the pattern that stand where two blocks meet
  const mine = (x: number, z: number): boolean => { const c = z * s.w + x; return s.open[c] === 1 && s.room[c] === R.id && !s.frozen[c] && !R.clear!.has((z % M) * N + (x % N)); };
  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) for (const d of [0, 3]) { if (d === 0 ? z % M || !z : x % N || !x) continue; const k = wallAt(h, x % N, z % M, d); if (k !== E_OPEN && mine(x, z) && mine(x + DX[d], z + DZ[d])) setEdge(s, x, z, d, k); }
  s.props = a.props.map((p) => ({ ...p, x: Math.round((p.x + X0 * CELL) * 100) / 100, z: Math.round((p.z + Z0 * CELL) * 100) / 100, cells: [] }));
  // and its columns
  const I = isoInv(h.L); if (h.col) for (let v = 0; v < M; v++) for (let u = 0; u < N; u++) {
    if ((u && v) || isoPX(I, u, v) % h.px || isoPZ(I, u, v) % h.pz) continue; const x = X0 + u, z = Z0 + v, at: [number, number][] = [[x - 1, z - 1], [x, z - 1], [x - 1, z], [x, z]]; if (!at.every(([i, j]) => mine(i, j)) || getEdge(s, x, z, 0) !== E_OPEN || getEdge(s, x, z, 3) !== E_OPEN || getEdge(s, x - 1, z - 1, 1) !== E_OPEN || getEdge(s, x - 1, z - 1, 2) !== E_OPEN) continue;
    const c = at.map(([i, j]) => j * s.w + i), lo = Math.min(...c.map((q) => s.floorH[q])), hi = Math.min(...c.map((q) => s.ceilH[q])); addProp(s, h.col, x * CELL, lo / 100, z * CELL, 0, { ...column(h, R, lo, hi), ...(R.dye ? { dye: Math.min(3, R.dye) } : {}) });
  }
  const to = (c: number): number => (((c / N) | 0) + Z0) * s.w + (c % N) + X0, end = (p: { c: number; d: number; k: number }): { c: number; d: number; k: number } => ({ ...p, c: to(p.c) });
  s.hinges = (a.hinges as (HingeX & { T?: typeof IDENT })[]).map((q) => ({ ...q, cells: q.cells.map(to), closed: q.closed.map(to), inP: q.inP.map(end), outP: q.outP.map(end), ...(q.T ? { T: isoMul(by, q.T) } : {}) }));
  s.rooms = a.rooms.map((q) => ({ ...q, x0: q.x0 + X0, z0: q.z0 + Z0, x1: q.x1 + X0, z1: q.z1 + Z0, light: q.light && { ...q.light, ox: q.light.ox + X0, oz: q.light.oz + Z0 }, hall: q.hall && { ...q.hall, L: isoMul(by, q.hall.L) } }));
  s.odd = a.odd.map((q) => ({ id: q.id, x: q.x + X0 * CELL, z: q.z + Z0 * CELL }));
  s.kins = a.kins.map((q) => ({ ...q, T: isoMul(by, q.T), cells: q.cells.map(to), x: q.x + X0 * CELL, z: q.z + Z0 * CELL }));
  s.spawn = { ...a.spawn, x: a.spawn.x + X0 * CELL, z: a.spawn.z + Z0 * CELL }; s.tags = { ...a.tags }; s.tile = { x: X0, z: Z0, w: N, h: M }; s.far = FAR; shade(s); return s;
}
