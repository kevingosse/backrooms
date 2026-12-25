/**
 * Where in a landmark room could you stand and not know where you are?
 *
 * Every anchor is a pose whose view contains nothing that identifies the room although the landmark is
 * right behind the viewer, together with all cells such views touch. Reproduce those cells in some new
 * room and the two rooms become exchangeable from there.
 */
import { wrapPi } from '../core/math.ts';
import { DX, DZ } from '../core/iso.ts';
import { Anchor, CELL, EYE, Sheet, floorAt, isFull } from '../world/sheet.ts';
import { M, apart } from '../world/mats.ts';
import { hollow } from '../world/deep.ts';
import { beams } from '../world/sun.ts';
import { VisibleSet } from '../world/visible.ts';
import { inFront } from './cabin.ts';
import { solid } from './solid.ts';

/** mark: the cells that must not be seen, everything about the landmark unless told otherwise */
export function computeAnchors(s: Sheet, room: number, mark: Uint8Array = s.ident): Anchor[] {
  // a little wider than the game camera on a 21:9 screen would be too strict; the runtime check has the last word
  const tanV = Math.tan((61 / 2) * (Math.PI / 180)), asp = 1.85, V = new VisibleSet(), NY = 16;
  const own: number[] = [], id: number[] = [], dark = s.rooms.find((R) => R.hall?.sense)?.id ?? -1, door = s.cabin ? inFront(s, s.cabin) : -1, round = s.rotor?.room ?? -1; // there is only one lift, and it does not stop at copies. The same goes for the door that goes round
  for (let c = 0; c < s.open.length; c++) { if (s.open[c] && s.room[c] === room) own.push(c); if (mark[c]) id.push(c); }
  if (!id.length) return [];
  const mx = id.reduce((a, c) => a + (c % s.w) + 0.5, 0) / id.length * CELL, mz = id.reduce((a, c) => a + ((c / s.w) | 0) + 0.5, 0) / id.length * CELL;
  interface P { x: number; z: number; yaw: number; cells: number[]; sees: number; reveal: number }
  const taken = solid(s, s.props); // nobody can stand in a desk
  const plain = new Map<string, P>(), list: P[] = [];
  for (const c of own) {
    if (mark[c] || apart(s.fMat[c]) || taken[c] & 1) continue; const x = ((c % s.w) + 0.5) * CELL, z = (((c / s.w) | 0) + 0.5) * CELL, eye = floorAt(s, c, x, z) / 100 + EYE;
    if (s.props.some((p) => p.type !== 'troffer' && p.cells.includes(c) && Math.hypot(p.x - x, p.z - z) < 0.35 && p.y < 1.7)) continue;
    // can the landmark be seen at all from here?
    V.compute360(s, x, z, 40, 360); let sees = 0; for (const q of id) if (V.has(q)) sees++; if (!sees) continue;
    for (let k = 0; k < NY; k++) {
      const yaw = (k / NY) * Math.PI * 2; V.compute(s, x, z, eye, yaw, 0, tanV, asp, 60, 0.05);
      let ok = V.n < 150; const cells: number[] = []; for (let i = 0; i < V.n && ok; i++) { const q = V.list[i]; if (mark[q] || q === door || s.room[q] === round || s.cMat[q] === M.foilCeil || s.room[q] === dark || hollow(s, q) /* where it is copied to there would be nothing below */) ok = false; cells.push(q); }
      if (!ok) continue;
      const p: P = { x, z, yaw, cells, sees, reveal: Math.abs(wrapPi(Math.atan2(mx - x, -(mz - z)) - yaw)) }; plain.set(c + '|' + k, p); list.push(p);
    }
  }
  const cand: Anchor[] = [];
  for (const p of list) {
    if (p.reveal < 1.35) continue; const c = Math.floor(p.z / CELL) * s.w + Math.floor(p.x / CELL), k = Math.round((p.yaw / (Math.PI * 2)) * NY) % NY;
    // the fragment: this view plus every equally innocent view close by
    const set = new Set(p.cells); let tol = 0;
    for (const o of [0, 1, -1, s.w, -s.w]) for (let q = -2; q <= 2; q++) { const n = plain.get(c + o + '|' + ((k + q + NY) % NY)); if (n) { tol++; for (const e of n.cells) set.add(e); } }
    if (tol < 4 || set.size > 150) continue;
    const near = Math.hypot(p.x - mx, p.z - mz);
    cand.push({ cells: [...set], x: p.x, z: p.z, yaw: p.yaw, reveal: p.reveal, score: p.reveal * 1.4 + tol * 0.16 + Math.min(p.sees, 8) * 0.1 - Math.abs(near - 4.5) * 0.12 - (set.size > 90 ? 0.6 : 0), kind: set.size < 26 ? 'wall' : set.size < 60 ? 'corner' : 'half', views: 0, door: false });
  }
  cand.sort((a, b) => b.score - a.score);
  const out: Anchor[] = [];
  for (const a of cand) { if (out.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 2.6 && Math.abs(wrapPi(a.yaw - b.yaw)) < 0.9)) continue; out.push(a); if (out.length >= 14) break; }
  // people do not stand in the middle of cells: add what comes into view from anywhere around the pose
  for (const a of out) {
    const set = new Set(a.cells);
    for (const dx of [-0.6, -0.3, 0, 0.3, 0.6]) for (const dz of [-0.6, -0.3, 0, 0.3, 0.6]) for (let q = -3; q <= 3; q++) {
      const x = a.x + dx, z = a.z + dz, c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); if (!s.open[c] || s.room[c] !== room || mark[c] || apart(s.fMat[c])) continue;
      V.compute(s, x, z, floorAt(s, c, x, z) / 100 + EYE, a.yaw + q * 0.11, 0, tanV, asp, 60, 0.05); let ok = true; for (let i = 0; i < V.n && ok; i++) if (mark[V.list[i]] || s.room[V.list[i]] === round || s.room[V.list[i]] === dark || s.cMat[V.list[i]] === M.foilCeil || hollow(s, V.list[i])) ok = false; if (ok) for (let i = 0; i < V.n; i++) set.add(V.list[i]);
    }
    // a view that fails, fails by a cell or two at the rim: take in the unremarkable neighbours as well
    const mine = own.filter((c) => !mark[c]).length; let front = [...set].filter((c) => s.room[c] === room);
    for (let ring = 0; ring < 2; ring++) {
      const nx: number[] = []; for (const c of front) for (let d = 0; d < 4; d++) { const x = c % s.w, z = (c / s.w) | 0; if (isFull(s, x, z, d)) continue; const n = c + DX[d] + DZ[d] * s.w; if (s.room[n] !== room || mark[n] || set.has(n)) continue; set.add(n); nx.push(n); }
      front = nx; let k = 0; for (const c of set) if (s.room[c] === room) k++; if (k > mine * 0.6) break;
    }
    // and whatever can be seen through a doorway from anywhere in here
    let beyond = 0; for (const c of set) if (s.room[c] !== room) beyond++;
    for (const p of list) {
      if (!p.cells.every((c) => s.room[c] !== room || set.has(c))) continue; const add = p.cells.filter((c) => !set.has(c)); if (!add.length || (!beyond && add.length > 30) || beyond + add.length > 90) continue; for (const c of add) set.add(c); beyond += add.length;
    }
    if (set.size <= 210) a.cells = [...set];
    // how many of the innocent views in this room stay inside the fragment? the more, the easier it is to fall for it
    a.views = 0; const f = new Set(a.cells); for (const p of list) if (p.cells.every((c) => f.has(c))) a.views++; a.door = a.cells.some((c) => s.room[c] !== room);
  }
  return out;
}

/**
 * The same for a hall without an end, which has no corners and nothing in the middle. But here and there stands a block of wall, and
 * whoever is in front of one sees a wall. near: how far such a view may go (m). at: where they are now, the closest walls come first
 */
export function wallAnchors(s: Sheet, room: number, near: number, at?: [number, number]): Anchor[] {
  if (s.rooms.some((R) => R.id === room && R.hall?.sense)) return []; // it is only lit where somebody is
  const t = s.tile!, tanV = Math.tan((61 / 2) * (Math.PI / 180)), V = new VisibleSet(), cand: Anchor[] = [], taken = solid(s, s.props), sun = beams(s, true), N = 7, OFF = [-0.5, -0.25, 0, 0.25, 0.5];
  /** things are only listed for the block in the middle */
  const inside = (c: number): boolean => { const x = c % s.w - t.x, z = ((c / s.w) | 0) - t.z; return x > 0 && z > 0 && x < t.w - 1 && z < t.h - 1; };
  const good = new Map<number, boolean>(), fine = (c: number): boolean => { let g = good.get(c); if (g === undefined) good.set(c, (g = inside(c) && s.room[c] === room && !s.tilt[c] && !(sun && sun(c).some((q) => !inside(q) || s.room[q] !== room)))); return g; };
  const look = (x: number, z: number, yaw: number): number[] | null => {
    const c = Math.floor(z / CELL) * s.w + Math.floor(x / CELL); if (!s.open[c] || s.room[c] !== room || apart(s.fMat[c])) return null; V.compute(s, x, z, floorAt(s, c, x, z) / 100 + EYE, yaw, 0, tanV, 1.85, 60, 0.05); if (V.n > 110 || V.far > near - 0.6) return null;
    const l: number[] = []; for (let i = 0; i < V.n; i++) { if (!fine(V.list[i])) return null; l.push(V.list[i]); } return l;
  };
  for (let z = t.z + 1; z < t.z + t.h - 1; z++) for (let x = t.x + 1; x < t.x + t.w - 1; x++) for (let d = 0; d < 4; d++) {
    const c = z * s.w + x; if (!s.open[c] || s.room[c] !== room || s.tilt[c] || apart(s.fMat[c]) || taken[c] & 1) continue; let n = 0, q = c; while (n < 4 && !isFull(s, q % s.w, (q / s.w) | 0, d)) { q += DX[d] + DZ[d] * s.w; n++; } if (n === 4) continue;
    const X = (x + 0.5) * CELL, Z = (z + 0.5) * CELL, yaw = (d * Math.PI) / 2; if (s.props.some((p) => p.y < 1.7 && Math.hypot(p.x - X, p.z - Z) < 0.35)) continue; const cells = look(X, Z, yaw); if (!cells) continue;
    let far = 0; if (at) { const w = (a: number, m: number): number => { const e = Math.abs(a) % m; return Math.min(e, m - e); }; far = Math.hypot(w(X - at[0], t.w * CELL), w(Z - at[1], t.h * CELL)); }
    cand.push({ cells, x: X, z: Z, yaw, reveal: Math.PI, score: (s.props.some((p) => p.type === 'note' && Math.hypot(p.x - X, p.z - Z) < 3 && Math.cos(Math.atan2(p.x - X, Z - p.z) - yaw) > 0.8) ? 3 : 0) - far * 0.12 + n * 0.5, kind: 'wall', views: 0, door: false });
  }
  cand.sort((a, b) => b.score - a.score); const out: Anchor[] = [];
  for (const a of cand) {
    if (out.length >= 6) break; if (out.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 4 && Math.abs(wrapPi(a.yaw - b.yaw)) < 1)) continue;
    const set = new Set(a.cells); let ok = 0, of = 0; for (const dx of OFF) for (const dz of OFF) for (let q = 0; q < N; q++) { of++; const l = look(a.x + dx, a.z + dz, a.yaw + (q - (N - 1) / 2) * 0.12); if (l) { ok++; for (const c of l) set.add(c); } }
    if (ok < of * 0.4 || set.size > 150) continue; for (const c of [...set]) for (let d = 0; d < 4; d++) { const n = c + DX[d] + DZ[d] * s.w; if (!isFull(s, c % s.w, (c / s.w) | 0, d) && fine(n)) set.add(n); }
    a.cells = [...set]; a.views = ok >> 3; out.push(a);
  }
  return out;
}
