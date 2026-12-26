/** WHAT HANGS IN THE WAY of those who walk on the ceiling (world/upside.ts). Lamps, signs and pipes have nothing one could bump into, for nobody has ever been up there. So each gets a box around whatever of it is within reach */
import { BODY, STEP } from '../world/flood.ts';
import type { Sheet } from '../world/sheet.ts';
import { twistAt } from '../world/upside.ts';
import type { Col } from './mb.ts';
import type { MeshResult } from './mesher.ts';

/** what is no thicker than this lies in the ceiling, and one walks over it (m) */
const FLUSH = 0.05;
/** and over this they climb, as over a low table. There are rows of lamps that go from one wall to the other */
const LOW = 0.56;

export function hung(s: Sheet, m: MeshResult): Col[] {
  const u = s.upside; if (!u) return []; const H = u.ceil / 100, low = H - BODY - 0.05, o: Col[] = [], halls = new Set(s.rooms.filter((R) => R.hall || R.kind === 'hall' || R.kind === 'stairs' /* down to a part of it that lies lower */).map((R) => R.id)), own = new Map<number, Col[]>();
  m.col.forEach((c, i) => { const k = m.colOf[i]; if (c.y1 > low + 0.1) own.set(k, [...(own.get(k) ?? []), c]); });
  for (const q of m.propMeshes) {
    const p = s.props[q.prop]; if (!q.cells.some((c) => halls.has(s.room[c])) || twistAt(u, p.x, p.z)) continue; const a = (p.yaw * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), at = (x: number, z: number): [number, number] => [(x - p.x) * cs + (z - p.z) * sn, -(x - p.x) * sn + (z - p.z) * cs];
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, y = 1e9, top = -1e9; // along its own sides
    for (let j = q.lmStart * 3, e = j + q.vCount * 3; j < e; j += 3) { const h = m.pv[j + 1]; if (h < low || h > H + 0.01) continue; const [lx, lz] = at(m.pv[j], m.pv[j + 2]); x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); z0 = Math.min(z0, lz); z1 = Math.max(z1, lz); y = Math.min(y, h); top = Math.max(top, h); }
    if (H - y < FLUSH || y > H) continue;
    // whatever has a shape of its own is left alone, unless there is more of it up there than that
    const l = own.get(q.prop); if (l) { let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const c of l) { const [lx, lz] = at(c.x, c.z), w = ((c.yaw - p.yaw) * Math.PI) / 180, k = Math.abs(Math.cos(w)), t = Math.abs(Math.sin(w)), ex = c.hx * k + c.hz * t, ez = c.hx * t + c.hz * k; u0 = Math.min(u0, lx - ex); u1 = Math.max(u1, lx + ex); v0 = Math.min(v0, lz - ez); v1 = Math.max(v1, lz + ez); } if (Math.max(u0 - x0, v0 - z0, x1 - u1, z1 - v1) < 0.15) continue; }
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; o.push({ t: 0, x: p.x + mx * cs - mz * sn, z: p.z + mx * sn + mz * cs, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, yaw: p.yaw, y0: H - y <= LOW ? Math.max(y, H - STEP + 0.01) : y, y1: top });
  } return o;
}
