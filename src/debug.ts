/** Hooks for the automated tests and screenshots. */
import { flood, reachedIn } from './world/flood.ts';
import { Iso, isoCX, isoCZ, isoInv, isoMul } from './core/iso.ts';
import { findAll, matchCount, matches } from './world/match.ts';
import type { Sheet } from './world/sheet.ts';
import { RNG } from './core/rng.ts';
import { NOISES, thunder, Sound, VOICES } from './audio/sound.ts';
import { Synth } from './audio/synth.ts';
import { Bot } from './game/bot.ts';
import { Director } from './game/director.ts';
import { Finds, GROUPS } from './game/finds.ts';
import { Game } from './game/game.ts';
import { Prints } from './game/prints.ts';
import { Place } from './game/world.ts';
import { ATTRACTORS } from './gen/attractors.ts';
import { OVER } from './gen/upside.ts';
import * as twist from './world/upside.ts';
import * as pool from './world/plunge.ts';
import { DIPS } from './gen/plunge.ts';
import { addProp, CELL, floorAt, getEdge, newSheet, twin } from './world/sheet.ts';
import { M, apart } from './world/mats.ts';
import { finishSheet } from './build/build.ts';
import { VisibleSet } from './world/visible.ts';
import { cabinStyle } from './gen/cabin.ts';
import { rotorStyle } from './gen/rotor.ts';
import * as feet from './game/walk.ts';
import { sees } from './game/look.ts';
import { holes } from './game/peep.ts';
import { between, halfway, nextFloor, wellStyle } from './gen/well.ts';
import { TOLD } from './gen/told.ts';

export interface Look { x: number; z: number; yaw: number; pitch?: number; roll?: number; h?: number }

export function debugApi(G: Game): Record<string, unknown> {
  /** good places to take a picture from: long views first, one per room, or views of the landmark */
  const poses = (p: Place, n: number, seed: number, landmark: boolean): Look[] => {
    const s = p.s!, r = new RNG(seed), V = new VisibleSet(), c: { q: Look; sc: number; room: number }[] = [], id: number[] = []; for (let i = 0; i < s.ident.length; i++) if (s.ident[i]) id.push(i);
    const ar = s.tags.attractorRoom as number | undefined, cells: number[] = []; for (let i = 0; i < s.open.length; i++) if (s.open[i] && !apart(s.fMat[i]) && (!landmark || s.room[i] === ar)) cells.push(i);
    for (let i = 0; i < 260; i++) {
      const q = r.pick(cells), x = ((q % s.w) + 0.5) * CELL, z = (((q / s.w) | 0) + 0.5) * CELL, yaw = (r.int(24) / 24) * Math.PI * 2; if (s.props.some((o) => o.y < s.ceilH[q] / 100 - 0.6 && Math.hypot(o.x - x, o.z - z) < 0.9)) continue;
      V.compute(s, x, z, floorAt(s, q, x, z) / 100 + 1.62, yaw, 0, G.tanV, 16 / 9); const rooms = new Set<number>(); let seen = 0; for (let k = 0; k < V.n; k++) { rooms.add(s.room[V.list[k]]); if (s.ident[V.list[k]]) seen++; }
      c.push({ q: { x, z, yaw }, sc: (landmark ? seen * 4 : 0) + Math.min(V.n, 160) / 12 + rooms.size * 1.5 + r.next() * 5, room: s.room[q] });
    }
    c.sort((a, b) => b.sc - a.sc); const out: Look[] = [], used = new Map<number, number>();
    for (const e of c) { if (!landmark && used.get(e.room)) continue; if (landmark && out.some((o) => Math.hypot(o.x - e.q.x, o.z - e.q.z) < 2 && Math.abs(o.yaw - e.q.yaw) < 1)) continue; used.set(e.room, 1); out.push(e.q); if (out.length >= n) break; }
    return out;
  };
  const look = (p: Place, q: Look): void => {
    G.cur = p; const s = p.s!, c = Math.floor(q.z / CELL) * s.w + Math.floor(q.x / CELL), f = floorAt(s, c, q.x, q.z) / 100;
    G.P.place(q.x, q.z, q.yaw, f + (q.h ?? 0)); G.P.pitch = q.pitch ?? 0; G.P.roll = q.roll ?? 0; G.oldMix = 0; G.air(); G.R.firstExpo = true; G.see();
  };
  /** a neutral hall with one object per bay, for looking at props */
  const wallKind = new Set(['spines', 'computer', 'peoplebox', 'winterbox', 'hotcold', 'flowerbed', 'grandfather', 'slip', 'facedclock', 'ear', 'portrait', 'calendar', 'fireplace', 'piano', 'door', 'window', 'curtain', 'picture', 'note', 'paper', 'clock', 'radiator', 'fridge', 'stove', 'counter', 'toilet', 'basin', 'tub', 'shelf', 'dresser', 'wallphone', 'exitsign', 'sign', 'vending', 'extinguisher', 'elevator', 'lifering', 'banner', 'filecab', 'cooler', 'copier', 'whiteboard', 'panel', 'house', 'mirror', 'wardrobe', 'sofa', 'desk', 'bed', 'socket', 'switch', 'vent', 'bigwindow', 'checkin', 'fids', 'plane', 'shopfront', 'blackboard', 'nameplate', 'adframe', 'tunnelmouth', 'cables', 'bulkhead', 'linemap', 'farebox', 'photobooth', 'filmscreen', 'sconce', 'billcase', 'candybar', 'cmenu', 'marquee', 'arcade', 'porthole', 'hallsign']);
  const mid: Record<string, number> = { fan: 2.7, bladefan: 2.7, slip: 1.5, facedclock: 1.6, ear: 1.5, portrait: 1.5, calendar: 2.25, picture: 1.5, note: 1.5, paper: 1.4, clock: 1.8, wallphone: 1.4, exitsign: 2.1, sign: 1.5, lifering: 1.4, banner: 1.9, whiteboard: 1.4, panel: 1.4, mirror: 1.3, window: 0.9, socket: 0.4, switch: 1.2, vent: 2.0, fids: 1.8, blackboard: 0.9, nameplate: 1.7, adframe: 1.7, cables: 1.7, bulkhead: 1.7, linemap: 1.6, filmscreen: 0.8, sconce: 1.9, billcase: 1.52, cmenu: 2.2, marquee: 2.3, porthole: 1.6, hallsign: 1.9, tubeline: -1.4, archpiece: 3, stationclock: -1 };
  const BAY = 8;
  const gallery = async (items: { t: string; p: Record<string, number | string> }[]): Promise<Place> => {
    const n = items.length, W = 14, H = n * BAY + 4, s = newSheet(W, H, 1);
    for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) { const c = z * W + x; s.open[c] = 1; s.room[c] = 1; s.wMat[c] = M.paintWhite; s.fMat[c] = M.carpetTileG; s.cMat[c] = M.ceilW; s.ceilH[c] = 540; }
    for (let i = 0; i < n; i++) { for (let x = 1; x < W - 1; x++) s.eN[(i * BAY + 1) * W + x] = 1; for (const x of [3.5, 7, 10.5]) addProp(s, 'square', x * CELL, 5.4, (i * BAY + 5) * CELL, 0, { l: 1.2, i: 16 }); }
    items.forEach((it, i) => { const wall = wallKind.has(it.t) || !!it.p.atwall; /* atwall=1, aty=1.5: for things that are not in these lists */ addProp(s, it.t, 7 * CELL, it.t === 'exitsign' && it.p.hang ? 2.4 : typeof it.p.aty === 'number' ? it.p.aty : mid[it.t] ?? 0, wall ? (i * BAY + 1) * CELL + 0.08 : (i * BAY + 3.4) * CELL, wall ? 180 : 180, it.p); });
    return G.W.adopt({ seed: 1, biome: 1, exits: 0, weird: 0 }, G.R.upload(finishSheet(s, 0)));
  };
  const galleryLook = (p: Place, i: number, it: { t: string }): void => {
    const s = p.s!, pr = s.props.filter((q) => q.type === it.t && Math.floor(q.z / CELL / BAY) === i).pop()!, b = p.g!.b, m = b.propMeshes.find((q) => s.props[q.prop] === pr); let R = 1; if (m) { const xs = pr.cells.map((c) => c % s.w), zs = pr.cells.map((c) => (c / s.w) | 0); R = Math.max(1, (Math.max(...xs) - Math.min(...xs)) * 0.55, (Math.max(...zs) - Math.min(...zs)) * 0.55); }
    const wall = wallKind.has(it.t), d = wall ? 1.1 + R * 1.1 : 1.3 + R * 1.15, a = 0.5, x = pr.x + Math.sin(a) * d, z = pr.z + Math.cos(a) * d; look(p, { x, z, yaw: Math.atan2(pr.x - x, -(pr.z - z)), pitch: wall ? (Math.max(0.6, (mid[it.t] ?? 0.9)) - 1.62) / d * 0.9 : -0.36 + R * 0.05 });
  };
  return { M, feet, sees, holes, Prints, getEdge, between, halfway, nextFloor, wellStyle: (biome: number, seed: number) => wellStyle(biome, new RNG(seed)), cabinStyle: (seed: number) => cabinStyle(new RNG(seed)), rotorStyle: (seed: number) => rotorStyle(new RNG(seed)), flood, reachedIn, Sound, Synth, VOICES, NOISES, thunder, TOLD, G, Bot, Director, Finds, GROUPS, ATTRACTORS, OVER, twist, DIPS, pool, floorAt, isoInv, isoMul, isoCX, isoCZ, findAll, matchCount, matches, VisibleSet, matchAt: (A: Sheet, C: Sheet, T: Iso, c: number) => twin(A, C, T, c) >= 0, cellOf: (T: Iso, c: number, w: number, bw: number) => isoCZ(T, c % w, (c / w) | 0) * bw + isoCX(T, c % w, (c / w) | 0), poses, look, gallery, galleryLook };
}
