/**
 * THE LIVING ROOM. Somebody has been told that there is one in every house, that it is the warmest of them all, and what it is called. See named.ts, build/lung.ts and game/breath.ts.
 */
import { MB } from '../build/mb.ts';
import { M } from '../world/mats.ts';
import { PROPS, defProp, num } from './registry.ts';

/** LUNG. The wall behind this breathes. h: how high it is, a: how far it comes out (m), e: which ends stay where they are, r: ribs, who: who is in it, lx, ly: where the light comes from. All of it is in build/lung.ts, and nobody sees this */
defProp('lung', (b, p) => { const h = num(p, 'h', 2.55); b.unseen = true; b.mat(M.pPaint).quad([0.45, 0.3, -0.012], [-0.45, 0.3, -0.012], [-0.45, h - 0.3, -0.012], [0.45, h - 0.3, -0.012]); });

/** DRAPES. One half of a pair of curtains in front of a window that lets the air in, and out again. s: which side they are drawn to */
defProp('drapes', (b, p) => {
  const w = num(p, 'w', 0.62), h = num(p, 'h', 2.1), c = num(p, 'c', 0x8c4a3c), s = num(p, 's', 1), n = Math.round(w / 0.085); b.tess = 0.3; b.mat(M.pMetal, 0x9d8a55).cyl([-w / 2 - 0.04, h + 0.02, -0.14], [w / 2 + 0.04, h + 0.02, -0.14], 0.012, 0.012, 8); b.sphere(s * (w / 2 + 0.06), h + 0.02, -0.14, 0.024, 0.024, 0.024, 12);
  const from = b.verts; b.mat(M.pFabric, c).surf(n * 6, 18, (u, v) => { const a = u * n * 6.283, k = 0.5 + 0.5 * (1 - v); return [(u - 0.5) * w * (1 - 0.1 * Math.sin(v * Math.PI) * 0.6) + Math.sin(a * 0.5) * 0.01, 0.02 + v * h, -0.14 + Math.sin(a) * 0.032 * k + Math.sin(a * 0.37) * 0.012]; }, { uv: [w * 2, h], two: true });
  b.billows(from, (x, y) => 0.125 * Math.pow(Math.max(0, 1 - y / h), 0.9) * (1 - Math.pow(Math.max(0, 1 - y / h), 6) * 0.35) * (0.72 + 0.28 * Math.cos((x / w) * 2.2 - s * 0.5))).occBox(0, h / 2, -0.14, w, h, 0.04, { solid: false });
});

/** the same sofa as everywhere, and it is asleep */
defProp('dozer', (b, p, r) => { const n = num(p, 'n', 3), sw = 0.62; PROPS.sofa(b, p, r); b.breathes(0, (x, y, z, i) => { if (b.m[i * 4] !== M.pFabric || z > -0.13 || z < -0.85 || Math.abs(x) > (n * sw) / 2) return 0; const q = Math.abs(((x / sw + n / 2) % 1) - 0.5) * 2, k = Math.max(0, 1 - q * q * q) * Math.max(0, Math.min(1, (y - 0.36) / 0.12)); return 0.026 * k * Math.max(0, b.n[i * 3 + 1] * 0.8 + 0.35 - b.n[i * 3 + 2] * 0.4); }); });

/** a radiator, and what goes through it does not come from the boiler */
defProp('warmth', (b, p, r) => { const from = b.verts; PROPS.radiator(b, p, r); b.breathes(from, (_x, y) => 0.0045 * Math.min(1, y / 0.2), true); });
