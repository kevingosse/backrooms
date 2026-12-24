// contact sheet of generated floor plans: node tools/run.mjs tools/plan.ts out.png seed0 cols rows [biome|-1] [attractor]
import { makeSheet, SheetSpec, entryFrom } from '../src/gen/make.ts';
import { E_OPEN, E_WALL, getEdge, isOpen, Sheet } from '../src/world/sheet.ts';
import { Img } from './png.ts';
import { mix32 } from '../src/core/rng.ts';
import { hex, lin2srgb } from '../src/core/math.ts';
import { MATS } from '../src/world/mats.ts';
void hex;
const [out, s0 = '1', cols = '4', rows = '3', bio = '-1', att = ''] = process.argv.slice(2);
const P = 10, G = 58 * P, img = new Img(+cols * G, +rows * G, 0x0a0a0c);
export function draw(img: Img, s: Sheet, X: number, Y: number, P: number): void {
  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) {
    if (!isOpen(s, x, z)) continue; const c = z * s.w + x, m = MATS[s.fMat[c]].avg, w = MATS[s.wMat[c]].avg, j = 0.85 + (mix32(s.room[c] * 77) % 100) / 330, f = 1 + s.floorH[c] / 260;
    const q = (a: number, b: number) => Math.min(255, Math.max(0, Math.round(lin2srgb((a * 0.5 + b * 0.5) * j) * 255 * f)));
    let col = (q(m[0], w[0]) << 16) | (q(m[1], w[1]) << 8) | q(m[2], w[2]); if (s.floorH[c] < -40) col = 0x2f7f94; if (s.ident[c]) col = 0xb03a3a; else if (att) { const k = s.rooms.find((r) => r.id === s.room[c])?.kind ?? ''; col = k === 'attractor' ? 0xb86a5a : k === 'kin' ? 0x8a5ab0 : k === 'nextdoor' ? 0x5a6ab0 : k === 'hinge' ? 0x3a5a3a : k === 'corridor' ? 0x8a8a70 : col; }
    img.rect(X + x * P, Y + z * P, P, P, col);
  }
  for (const h of s.hinges) for (const c of h.closed) img.rect(X + (c % s.w) * P + 2, Y + ((c / s.w) | 0) * P + 2, P - 4, P - 4, h.innerOpen ? 0x40c060 : 0x4080ff);
  for (const k of s.kins) for (const c of k.cells) img.rect(X + (c % s.w) * P + 3, Y + ((c / s.w) | 0) * P + 3, 2, 2, 0xff40ff);
  for (const p of s.props) { const x = X + (p.x / 1.2) * P, y = Y + (p.z / 1.2) * P; const l = ['troffer', 'square', 'lightbox', 'slot', 'batten', 'dome', 'downlight'].includes(p.type); img.rect(x - 1, y - 1, 3, 3, l ? (p.p.on === 0 ? 0x606060 : 0xfffff0) : 0x402010); }
  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) if (isOpen(s, x, z)) for (let d = 0; d < 4; d++) {
    const nx = x + [0, 1, 0, -1][d], nz = z + [-1, 0, 1, 0][d], e = isOpen(s, nx, nz) ? getEdge(s, x, z, d) : E_WALL; if (e === E_OPEN) continue; const c = e === E_WALL ? 0x000000 : e === 3 ? 0xd0b040 : e === 2 ? 0xe05020 : 0x808080;
    if (d === 0) img.rect(X + x * P, Y + z * P, P, 1, c); else if (d === 2) img.rect(X + x * P, Y + z * P + P - 1, P, 1, c); else if (d === 3) img.rect(X + x * P, Y + z * P, 1, P, c); else img.rect(X + x * P + P - 1, Y + z * P, 1, P, c);
  }
}
let prev: Sheet | null = null, t = 0;
for (let i = 0; i < +cols * +rows; i++) {
  const seed = +s0 + i, spec: SheetSpec = { seed, biome: +bio >= 0 ? +bio : i % 7, exits: 3, weird: 0.5 };
  if (att) { spec.attractor = { id: att, rev: 0 }; spec.twins = 3; }
  if (prev && i % 2) { const h = prev.hinges.find((h) => h.innerOpen); if (h) spec.entry = entryFrom(prev, h); }
  const a = Date.now(); const s = makeSheet(spec); t += Date.now() - a; draw(img, s, (i % +cols) * G + 8, ((i / +cols) | 0) * G + 8, P); prev = s;
}
console.log('gen avg ms', (t / (+cols * +rows)).toFixed(0)); img.save(out); console.log('saved', out);
