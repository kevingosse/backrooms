/** Where can a body not stand? The generator has to know long before anything is meshed for good. */
import { MB } from '../build/mb.ts';
import { CELL, PropInst, Sheet, floorAt } from '../world/sheet.ts';
import { inShaft } from '../world/spiral.ts';
import { buildProp } from './props.ts';

const FLAT = new Set(['rolldoor', 'rolldrum', 'rowsign', 'step', 'blown', 'yardlamp', 'bigsun', 'foil', 'rolled', 'cloud', 'gully', 'woolcloud', 'barometer', 'tubebow', 'spinner', 'basketball', 'swingdoor', 'rotorfloor', 'rotortop', 'rotorwing', 'rotorwall', 'rotorfront', 'adrift', 'weed', 'swordfish', 'yardglass', 'washdrum', 'redsock', 'lostsock', 'foldedroom', 'ownclothes', 'soap', 'soapbox', 'sockboard', 'carelabel', 'sockline', 'fairy', 'zebracross', 'fan', 'bladefan', 'cabin', 'cabindoor', 'cabinframe', 'cabinsill', 'cabinblind', 'camera', 'frosted', 'oddments', 'dent', 'tracks', 'word', 'slip', 'facedclock', 'ear', 'portrait', 'calendar', 'picture', 'note', 'clock', 'paper', 'sign', 'socket', 'switch', 'vent', 'sprinkler', 'smoke', 'diffuser', 'troffer', 'batten', 'downlight', 'spotlight', 'photo', 'photolive', 'emptyframe', 'wallcard', 'dome', 'slot', 'square', 'lightbox', 'halo', 'skylight', 'skyglow', 'vault', 'shopfront', 'bayline', 'farrow', 'farrow2', 'floornum', 'beam', 'blackboard', 'corkboard', 'hoop', 'floorring', 'bell', 'worldmap', 'alphabet', 'track', 'edging', 'tubeline', 'archpiece', 'nameplate', 'adframe', 'stationclock', 'tunnelmouth', 'cables', 'bulkhead', 'linemap', 'nextboard', 'billcase', 'sconce', 'hallsign', 'porthole', 'cmenu', 'marquee', 'aislelight', /* one walks through the middle of it, on the seam between two cells */ 'traincar']);
type Col = MB['col'][number];
const shapes = new Map<string, Col[]>();
function shape(p: PropInst): Col[] {
  if (FLAT.has(p.type)) return []; const key = p.type + p.seed + JSON.stringify(p.p); let c = shapes.get(key); if (c) return c;
  const b = new MB(); b.dry = true; buildProp(b, p.type, p.p, p.seed); c = b.col; if (shapes.size > 3000) shapes.clear(); shapes.set(key, c); return c;
}
/** key in `by` for what stands between cell c and its neighbour in direction d */
export const between = (s: Sheet, c: number, d: number): number => s.w * s.h + c * 4 + d;
/** is the step from c in direction d (to n) taken up by something? */
export const barred = (bl: Uint8Array, c: number, d: number, n: number): boolean => !!((bl[n] & 1) | (bl[c] & (2 << d)));
/** does the line from a to b pass through a box of half size u,v around the origin? */
const through = (ax: number, az: number, bx: number, bz: number, u: number, v: number): boolean => { let t0 = 0, t1 = 1; for (const [p, q, h] of [[ax, bx, u], [az, bz, v]]) { const d = q - p; if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= h) return false; continue; } const i = (-h - p) / d, k = (h - p) / d; t0 = Math.max(t0, Math.min(i, k)); t1 = Math.min(t1, Math.max(i, k)); } return t0 < t1; };
/**
 * What these things take up, for somebody of ordinary size. Bit 0: the middle of the cell. Bits 1-4: the straight way from there
 * to the middle of the neighbour in direction 0-3; a fence between two cells takes up neither of them. by: what it is
 */
export function solid(s: Sheet, props: PropInst[], by?: Map<number, PropInst[]>, shaft = true): Uint8Array {
  const o = new Uint8Array(s.w * s.h), R = 0.27, note = (k: number, p: PropInst): void => { if (!by) return; const l = by.get(k); if (!l) by.set(k, [p]); else if (!l.includes(p)) l.push(p); };
  for (const p of props) {
    const a = (p.yaw * Math.PI) / 180, cy = Math.cos(a), sy = Math.sin(a);
    for (const c of shape(p)) {
      const x = p.x + c.x * cy - c.z * sy, z = p.z + c.x * sy + c.z * cy, y0 = c.y0 + p.y, y1 = c.y1 + p.y, w = ((c.yaw + p.yaw) * Math.PI) / 180, cw = Math.cos(w), sw = Math.sin(w), e = Math.hypot(c.hx, c.hz) + R, at = (n: number): boolean => { const f = floorAt(s, n, ((n % s.w) + 0.5) * CELL, (((n / s.w) | 0) + 0.5) * CELL) / 100; return y1 > f + 0.33 && y0 < f + 1.7; };
      for (let j = Math.max(0, Math.floor((z - e) / CELL - 0.5)); j <= Math.min(s.h - 1, Math.floor((z + e) / CELL)); j++) for (let i = Math.max(0, Math.floor((x - e) / CELL - 0.5)); i <= Math.min(s.w - 1, Math.floor((x + e) / CELL)); i++) {
        const n = j * s.w + i; if (!s.open[n]) continue; const hit = at(n), rx = (i + 0.5) * CELL - x, rz = (j + 0.5) * CELL - z, lx = rx * cw + rz * sw, lz = -rx * sw + rz * cw;
        if (hit && (c.t === 1 ? Math.hypot(rx, rz) < c.hx + R : Math.abs(lx) < c.hx + R && Math.abs(lz) < c.hz + R)) { o[n] |= 1; note(n, p); }
        for (const d of [1, 2]) { // to the east and to the south; the way back is the same way
          const m = d === 1 ? n + 1 : n + s.w; if ((d === 1 ? i + 1 >= s.w : j + 1 >= s.h) || !s.open[m] || !(hit || at(m))) continue; const qx = rx + (d === 1 ? CELL : 0), qz = rz + (d === 2 ? CELL : 0), t = d === 1 ? Math.max(0, Math.min(1, -rx / CELL)) : Math.max(0, Math.min(1, -rz / CELL));
          if (c.t === 1 ? Math.hypot(rx + (qx - rx) * t, rz + (qz - rz) * t) < c.hx + R : through(lx, lz, qx * cw + qz * sw, -qx * sw + qz * cw, c.hx + R, c.hz + R)) { o[n] |= 2 << d; o[m] |= 2 << (d + 2 & 3); note(between(s, n, d), p); note(between(s, m, (d + 2) & 3), p); }
        }
      }
    }
  }
  if (s.spiral && shaft) for (let c = 0; c < o.length; c++) if (inShaft(s, c)) o[c] |= 1;
  return o;
}
/** the same for everything except what stands in the landmark's room: the next attempt at that must not change the rest */
export function solidOutside(s: Sheet, by?: Map<number, PropInst[]>): Uint8Array {
  const a = s.tags.attractorRoom; return solid(s, a ? s.props.filter((p) => { const t = (p.yaw * Math.PI) / 180, c = Math.floor((p.z - Math.cos(t) * 0.1) / CELL) * s.w + Math.floor((p.x + Math.sin(t) * 0.1) / CELL); return s.room[c] !== a; }) : s.props, by, !s.spiral?.up);
}
