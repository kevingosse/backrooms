/**
 * THE GROUND OF THOSE WHO WALK ON THE CEILING (world/upside.ts). To them everything has been turned over by half a turn, about a line that runs from north to south half way up: x is counted from the other side, y from
 * the ceiling of the hall down, and z stays what it is. Seen like that it is a place like any other, only that most of what is in it hangs from above. So they walk in it as they always do, see game/player.ts, and
 * whatever has to know where one can go up there asks this.
 */
import type { Col } from '../build/mb.ts';
import { type Ground, STEP, flood, reached } from './flood.ts';
import { CELL, EDGE_HI, EDGE_LO, E_OPEN, E_WALL, Sheet, ceilTop, floorTop } from './sheet.ts';
import { DEEP, LONG, MID, type Twist, type Upside, cellOf, within } from './upside.ts';

/** no lower than that may something hang if somebody is to walk under it, or, up there, over it (cm) */
const TALL = 170;

/** c: which cell it is over there. It is its own opposite */
export const across = (s: Pick<Sheet, 'w'>, c: number): number => { const x = c % s.w; return c - x + s.w - 1 - x; };
/** where a point is over there (m), and back */
export const over = (s: Pick<Sheet, 'w'>, u: Upside, x: number, y: number, z: number): [number, number, number] => [s.w * CELL - x, u.ceil / 100 - y, z];
/** something one bumps into */
const turn = (s: Sheet, H: number, o: Col): Col => ({ t: o.t, x: s.w * CELL - o.x, z: o.z, hx: o.hx, hz: o.hz, yaw: -o.yaw, y0: H - o.y1, y1: H - o.y0 });

/** hung: what is in the way up there and not down here, see build/hung.ts */
export function overturn(b: Ground, hung: Col[]): Ground {
  const s = b.sheet, u = s.upside!, W = s.w, n = W * s.h, H = u.ceil / 100, open = new Uint8Array(n), floorH = new Int16Array(n), ceilH = new Int16Array(n), eN = new Uint8Array(s.eN.length), eW = new Uint8Array(s.eW.length);
  for (let c = 0; c < n; c++) { const q = across(s, c); open[q] = s.open[c]; floorH[q] = u.ceil - ceilTop(s, c); ceilH[q] = u.ceil - floorTop(s, c); }
  // Whoever goes back past the middle of a corridor is turned back, sooner or later (game/upside.ts), so nobody is ever much further out than that with their feet up
  for (const t of u.ways) for (let a = MID + 4; a < LONG; a++) for (let b = 0; b < DEEP; b++) if (within(a, b)) { const [x, z] = cellOf(t, a, b); open[across(s, z * W + x)] = 0; }
  // An opening is one up there as well if it reaches up to the ceiling, or nearly, and far enough down from it. Then it has no sill and no lintel either
  const edge = (k: number, a: number, c: number, inside: boolean): number => {
    if (k === E_OPEN || k === E_WALL || !inside || !s.open[a] || !s.open[c]) return k; const base = Math.max(floorTop(s, a), floorTop(s, c)), p = ceilTop(s, a), q = ceilTop(s, c); return base + EDGE_HI[k] >= Math.max(p, q) /* what is over it is a step up from there */ - STEP * 100 && base + EDGE_LO[k] <= Math.min(p, q) - TALL ? E_OPEN : E_WALL;
  };
  for (let z = 0; z <= s.h; z++) for (let x = 0; x < W; x++) { const i = z * W + x; eN[z * W + W - 1 - x] = edge(s.eN[i], i - W, i, z > 0 && z < s.h); }
  for (let z = 0; z < s.h; z++) for (let x = 0; x <= W; x++) eW[z * (W + 1) + W - x] = edge(s.eW[z * (W + 1) + x], z * W + x - 1, z * W + x, x > 0 && x < W);
  const sheet: Sheet = { ...s, open, floorH, ceilH, eN, eW, tilt: new Int32Array(n), fMat: new Uint8Array(n), wet: new Uint8Array(n), props: [], tile: null, spiral: undefined, belt: undefined, deep: undefined };
  const col: Col[] = [], cells: number[][] = Array.from({ length: n }, () => []), at = new Int32Array(b.col.length).fill(-1);
  for (let c = 0; c < n; c++) for (let k = b.colStart[c]; k < b.colStart[c + 1]; k++) { const i = b.colList[k], o = b.col[i]; if (o.lane) continue; if (at[i] < 0) at[i] = col.push(turn(s, H, o)) - 1; cells[across(s, c)].push(at[i]); }
  for (const h of hung) {
    const o = turn(s, H, h), i = col.push(o) - 1, a = (o.yaw * Math.PI) / 180, cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), ex = o.hx * cs + o.hz * sn + 0.35, ez = o.hx * sn + o.hz * cs + 0.35, f = (v: number, m: number): number => Math.max(0, Math.min(m - 1, Math.floor(v / CELL)));
    for (let z = f(o.z - ez, s.h); z <= f(o.z + ez, s.h); z++) for (let x = f(o.x - ex, W); x <= f(o.x + ex, W); x++) cells[z * W + x].push(i);
  }
  const colStart = new Int32Array(n + 1), colList = new Int32Array(cells.reduce((k, l) => k + l.length, 0)); let k = 0; for (let c = 0; c < n; c++) { colStart[c] = k; for (const i of cells[c]) colList[k++] = i; } colStart[n] = k;
  return { sheet, col, colStart, colList };
}
/** where one of these corridors leads out into the hall, as it is over there (m) */
export function mouth(s: Sheet, t: Twist): [number, number] { const [x, z] = cellOf(t, 0, 0); return [(s.w - x - 0.5) * CELL, (z + 0.5) * CELL]; }
/** 36 places per cell, see flood.ts: where one can get to up there, coming out of the first of these corridors */
export function above(o: Ground): Uint8Array { const s = o.sheet, u = s.upside!; return flood(o, u.ways.slice(0, 1).map((t) => mouth(s, t))); }
/** and does one get out again somewhere else? */
export function through(o: Ground, way = above(o)): boolean { const s = o.sheet; return s.upside!.ways.every((t) => { const [x, z] = mouth(s, t); return reached(way, s.w, x, z); }); }
