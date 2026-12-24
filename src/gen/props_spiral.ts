/** The staircase that goes round, see world/spiral.ts. y = 0 is the top of its step number 0. Every full turn is made of the same three things. */
import { MB } from '../build/mb.ts';
import { M, X_EMIT, X_SKY } from '../world/mats.ts';
import { CORE, FIRST, GATE, HOLE, RISE, RING, STEPS, THICK, TREAD, TURN, WALL, WIDE } from '../world/spiral.ts';
import { defProp, num } from './registry.ts';

const H = RISE / 100, T = THICK / 100, G = 360 / STEPS, dir = (n: number): [number, number] => { const a = ((FIRST + n * G) * Math.PI) / 180; return [Math.cos(a), Math.sin(a)]; };
type P9 = [number, number, number, number, number, number, number, number, number];
/** a net of (nu+1) x (nv+1) points: x y z, normal, uv, and how much of the light gets into the corner it is in. Whichever way it runs, its front is where the normals point */
function net(b: MB, nu: number, nv: number, f: (i: number, j: number) => P9): void {
  const k0 = b.verts, w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) b.v(...f(i, j));
  const m = k0 + (nv >> 1) * w + (nu >> 1), p = (i: number, q: number): number => b.p[i * 3 + q] - b.p[m * 3 + q], u = [0, 1, 2].map((q) => p(m + 1, q)), v = [0, 1, 2].map((q) => p(m + w, q)), n = b.n.slice(m * 3, m * 3 + 3), out = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = k0 + j * w + i; if (out) { b.t(k, k + 1, k + w + 1); b.t(k, k + w + 1, k + w); } else { b.t(k, k + w + 1, k + 1); b.t(k, k + w, k + w + 1); } }
}
/** n steps, the first of them number a. open: there is no wall around them, and one sees where they end */
defProp('windsteps', (b, p) => {
  const a = num(p, 'a', 0), n = num(p, 'n', STEPS), open = num(p, 'open', 0), e = 0.01, S = Math.SQRT1_2;
  const R: [number, number][] = [[CORE - 0.012, 0.66], [CORE + 0.05, 0.86], [CORE + 0.16, 0.97], [1.2, 1], [1.55, 1], [1.88, 1], ...(open ? [[TREAD, 1]] : [[HOLE - 0.14, 0.97], [HOLE - 0.045, 0.86], [HOLE + 0.02, 0.66]]) as [number, number][]], m = R.length - 1;
  b.mat(M.pTrim, 0xfffefa);
  for (let i = a; i < a + n; i++) {
    const y = i * H, low = y - T, [c0, s0] = dir(i), [c1, s1] = dir(i + 1), at = (u: number): [number, number] => dir(i + u);
    // what one treads on. Its far end is the foot of the next step
    const U = [0, 0.3, 0.62, 0.85, 0.955, 1], UA = [1, 1, 1, 0.97, 0.86, i === a + n - 1 && open ? 1 : 0.66]; net(b, m, 5, (q, j) => { const r = R[q][0], [c, s] = at(j ? U[j] : e / r / ((G * Math.PI) / 180)); return [c * r, y, s * r, 0, 1, 0, c * r, s * r, R[q][1] * UA[j]]; });
    // its front, and the edge that catches the light
    const y0 = i === a && open ? low : y - H, FY = [y0, y0 + 0.035, y0 + 0.09, y - e], FA = i === a && open ? [1, 1, 1, 1] : [0.66, 0.86, 0.97, 1]; net(b, m, 3, (q, j) => { const r = R[q][0]; return [c0 * r, FY[j], s0 * r, s0, 0, -c0, r, FY[j], R[q][1] * FA[j]]; });
    net(b, m, 1, (q, j) => { const r = R[q][0], [c, s] = j ? at(e / r / ((G * Math.PI) / 180)) : [c0, s0]; return [c * r, y - e + e * j, s * r, s0 * S, S, -c0 * S, r, j * e, R[q][1]]; });
    // from below: the end of it, up to the underside of the next one, and its own underside
    const top = i === a + n - 1 && open ? y : low + H, BA = i === a + n - 1 && open ? [1, 1, 1] : [1, 0.94, 0.62]; net(b, m, 2, (q, j) => { const r = R[q][0], h = j === 0 ? low : j === 1 ? top - 0.05 : top; return [c1 * r, h, s1 * r, -s1, 0, c1, r, h, R[q][1] * BA[j]]; });
    const V = [0, 0.08, 0.3, 0.65, 1], VA = [i === a && open ? 1 : 0.62, 0.9, 1, 1, 1]; net(b, m, 4, (q, j) => { const r = R[q][0], [c, s] = at(V[j]); return [c * r, low, s * r, 0, -1, 0, c * r, s * r, R[q][1] * VA[j]]; });
    if (open) net(b, 4, 1, (q, j) => { const [c, s] = at(q / 4); return [c * TREAD, j ? y : low, s * TREAD, c, 0, s, (q / 4) * 0.69, j * T, 1]; });
  }
});
/** heights at which there have to be points between lo and hi, and how dark it is there: ends that meet a step lie in a corner */
function rows(lo: number, hi: number, gap: number, a: boolean, z: boolean): [number, number][] {
  const o: [number, number][] = [[lo, a ? 0.62 : 1]], l = lo + (a ? 0.16 : 0), h = hi - (z ? 0.16 : 0), end: [number, number][] = [[hi, z ? 0.62 : 1]]; if (hi - lo < 0.4) return [...o, [(lo + hi) / 2, a || z ? 0.9 : 1], ...end];
  if (a) o.push([lo + 0.05, 0.85], [l, 0.97]); if (z) end.unshift([h, 0.97], [hi - 0.05, 0.85]); const n = Math.max(1, Math.round((h - l) / gap)); for (let i = 1; i < n; i++) o.push([l + ((h - l) * i) / n, 1]); return [...o, ...end];
}
/** the column between the steps, as far up as those of the next turn. y0: it goes on below the first of them, down to there; y1: there is no next turn, and it ends there (cm). a, n as above. sun, fall: how high the sun gets on it at its middle (cm), and how much higher per metre to the south (mm): that edge is sharp */
defProp('windcore', (b, p) => {
  const a = num(p, 'a', 0), n = num(p, 'n', STEPS), y0 = 'y0' in p ? num(p, 'y0', 0) / 100 : null, y1 = 'y1' in p ? num(p, 'y1', 0) / 100 : null, gap = num(p, 'gap', 0.32), sun = num(p, 'sun', 1e6) / 100, fall = num(p, 'fall', 0) / 1000, round = 32 * 0.15;
  b.mat(M.netTile); for (let j = 0; j < STEPS; j++) {
    const own: number[] = []; for (let i = a; i < a + n; i++) if ((((i - j) % STEPS) + STEPS) % STEPS === 0) own.push(i); if (!own.length) continue; const S: [number, number][] = own.map((i) => [i * H - T, i * H]); if (y1 === null) S.push([(own[own.length - 1] + STEPS) * H - T, NaN]);
    const strip = (lo: number, hi: number, x: boolean, z: boolean): void => { if (hi - lo < 0.01) return; const w = rows(lo, hi, gap, x, z), e0 = sun + fall * dir(j + 0.5)[1] * CORE, mark: number[] = w.map(() => 0);
      if (e0 > lo && e0 < hi) { for (let k = w.length - 2; k > 0; k--) if (Math.abs(w[k][0] - e0) < 0.1) { w.splice(k, 1); mark.splice(k, 1); } const q = w.findIndex(([y]) => y > e0), ao = w[q][1], a = e0 - lo > 0.09, z = hi - e0 > 0.09, add: [number, number][] = [...(a ? [[e0, ao] as [number, number]] : []), ...(z ? [[e0, ao] as [number, number]] : [])]; w.splice(q, 0, ...add); mark.splice(q, 0, ...(a ? [z ? -0.027 : -0.055] : []), ...(z ? [a ? 0.027 : 0.055] : [])); } // corners nearer than that would share their light
      net(b, 2, w.length - 1, (i, k) => { const u = j + i / 2, [c, s] = dir(u), y = mark[k] ? sun + fall * s * CORE + mark[k] : w[k][0]; return [c * CORE, y, s * CORE, c, 0, s, (u / STEPS) * round, y + H, w[k][1]]; }); };
    let from = y0, first = true; for (const [lo, hi] of S) { if (from !== null) strip(from, lo, !first, true); from = Number.isNaN(hi) ? null : hi; first = false; } if (y1 !== null && from !== null) strip(from, y1, true, false);
  }
  if (y1 !== null) b.mat(M.pTrim, 0xfffefa).lathe(0, 0, [[CORE + 0.004, y1 - 0.02], [CORE + 0.03, y1 - 0.02], [CORE + 0.034, y1 - 0.012], [CORE + 0.034, y1 + 0.032], [CORE + 0.026, y1 + 0.04], [CORE * 0.5, y1 + 0.04], [0.002, y1 + 0.04]], 48);
  b.occCyl(0, 0, y0 ?? -H, y1 ?? TURN / 100 - H, CORE);
});
/** the round wall, from the steps up to those of the next turn. lo: the ceiling it begins above; sill: the floor it comes out of, and there is no next turn (cm). lamp: how bright the one on it is */
defProp('windwall', (b, p) => {
  const lo = num(p, 'lo', -1e6) / 100, sill = 'sill' in p ? num(p, 'sill', 0) / 100 : null, I = num(p, 'lamp', 0), round = 94 * 0.15, seg = RING / STEPS;
  b.mat(M.netTile); for (let j = 0; j < STEPS; j++) {
    const s0 = j * H, a = Math.max(s0, lo - 0.004), z = sill === null ? (j + STEPS) * H - T : j < STEPS - GATE ? sill + WALL : sill; if (z - a < 0.01) continue; const w = rows(a, z, 0.34, a === s0, sill === null);
    net(b, seg, w.length - 1, (i, k) => { const u = j + i / seg, [c, s] = dir(u); return [c * HOLE, w[k][0], s * HOLE, -c, 0, -s, (u / STEPS) * round, w[k][0] + H, w[k][1]]; });
  }
  if (!I) return; const n = 2.5, [c, s] = dir(n), y = 2 * H + 2.24, r = HOLE - 0.006; b.push(c * r, y, s * r, FIRST + n * G - 90).push(0, 0, 0, 0, -90);
  b.mat(M.pTrim, 0xffffff).lathe(0, 0, [[0.165, 0], [0.165, 0.028], [0.158, 0.04], [0.138, 0.046], [0.13, 0.036]], 32); b.emit(X_EMIT, 0xffefd2, 6).lathe(0, 0, [[0.131, 0.034], [0.126, 0.062], [0.104, 0.088], [0.066, 0.105], [0.03, 0.112], [0.002, 0.113]], 32); b.pop().pop();
  b.lightSphere([c * (HOLE - 0.2), y, s * (HOLE - 0.2)], 0.12, [I * 1, I * 0.9, I * 0.7], 0, 6.5);
});
/** the wall around the hole in a floor, as high as the column. It is open where the steps arrive, and goes on to the column behind the last of them */
defProp('windwell', (b) => {
  const r0 = HOLE, r1 = HOLE + WIDE, seg = RING / STEPS, n = (STEPS - GATE) * seg, top = WALL - 0.012, HY: [number, number][] = [[0, 0.62], [0.05, 0.86], [0.16, 0.97], [0.4, 1], [0.65, 1], [top, 1]], a0 = (FIRST * Math.PI) / 180, a1 = a0 + ((STEPS - GATE) * G * Math.PI) / 180, W2 = WIDE + 0.03;
  b.mat(M.netTile); net(b, n, HY.length - 1, (i, k) => { const [c, s] = dir(i / seg); return [c * r1, HY[k][0], s * r1, c, 0, s, (i / RING) * 99 * 0.15, HY[k][0], HY[k][1]]; });
  const [c, s] = dir(STEPS - GATE); net(b, 1, HY.length - 1, (i, k) => { const r = i ? r1 : r0; return [c * r, HY[k][0], s * r, -s, 0, c, r - r0, HY[k][0], HY[k][1]]; });
  b.mat(M.pTrim, 0xfffefa).lathe(0, 0, [[r1 + 0.011, top], [r1 + 0.015, top + 0.01], [r1 + 0.015, WALL + 0.026], [r1 + 0.007, WALL + 0.034], [r0 - 0.007, WALL + 0.034], [r0 - 0.015, WALL + 0.026], [r0 - 0.015, top + 0.01], [r0 - 0.011, top]], n, a0, a1);
  b.push(0, 0, 0, FIRST + (STEPS - GATE) * G).quad([r0 - 0.015, top, 0.001], [r1 + 0.015, top, 0.001], [r1 + 0.015, WALL + 0.032, 0.001], [r0 - 0.015, WALL + 0.032, 0.001]).pop();
  // across the stairs, from there to the column
  b.push(0, 0, 0, FIRST); b.mat(M.netTile); const RX = [CORE - 0.01, CORE + 0.1, 1.2, 1.7, HOLE - 0.1, HOLE], RA = [0.66, 0.96, 1, 1, 0.96, 0.7], m = RX.length - 1, back: [number, number][] = [[-T, 1], [0, 1], [0.4, 1], [top, 1]];
  net(b, m, HY.length - 1, (i, k) => [i === m ? r1 : RX[i], HY[k][0], 0, 0, 0, -1, i === m ? r1 : RX[i], HY[k][0], HY[k][1] * (i === m ? 1 : RA[i])]); net(b, m, 3, (i, k) => [RX[i], back[k][0], WIDE, 0, 0, 1, RX[i], back[k][0], RA[i]]); net(b, m, 1, (i, k) => [RX[i], -T, k * WIDE, 0, -1, 0, RX[i], k * WIDE, RA[i]]);
  b.mat(M.pTrim, 0xfffefa).box((CORE + r1) / 2, WALL + 0.011, WIDE / 2, r1 - CORE + 0.03, 0.046, W2, { b: 0.008 }); b.occBox((CORE + HOLE) / 2, (WALL - T) / 2, WIDE / 2, HOLE - CORE + 0.1, WALL + T, WIDE); b.pop();
  for (let j = 0; j < STEPS - GATE; j++) { const [x, z] = dir(j + 0.5), r = HOLE + WIDE / 2, l = 2 * r * Math.sin((G * Math.PI) / 360) + 0.02, yaw = FIRST + (j + 0.5) * G + 90; b.occBox(x * r, WALL / 2, z * r, l, WALL + 0.04, WIDE, { yaw, light: false }).occBox(x * r, WALL / 2, z * r, l, WALL + 0.02, WIDE - 0.05, { yaw, solid: false }); } // its corners must not reach the tiles, or they would be dark
});
/** where the last step meets the floor */
defProp('windkerb', (b) => { const a = ((FIRST - GATE * G) * Math.PI) / 180; b.mat(M.pMetal, 0xb9b6ac).lathe(0, 0, [[HOLE + 0.05, 0], [HOLE + 0.047, 0.005], [HOLE - 0.01, 0.006], [HOLE - 0.012, -0.03]], GATE * 4, a, a + (GATE * G * Math.PI) / 180); });
/** a tall window with a low sun behind it. az: how far to the side that stands, el: how high */
defProp('lowsun', (b, p) => {
  const w = num(p, 'w', 2.2), h = num(p, 'h', 2.2), I = num(p, 'i', 5), sun = num(p, 's', 5), nu = num(p, 'nu', 2), nv = num(p, 'nv', 2), f = 0.07, k = 0.045; b.tess = 0.5;
  b.emit(X_SKY, 0xfff0d0, I).quad([w / 2, 0, -0.004], [-w / 2, 0, -0.004], [-w / 2, h, -0.004], [w / 2, h, -0.004], [0, 0.2, 1, 0.5]); b.mat(M.pTrim, 0xf4f2ea);
  for (const s of [-1, 1]) { b.box(s * (w / 2 + f / 2 - 0.012), h / 2, -0.03, f, h + f * 2, 0.06, { b: 0.006, skip: 'Z' }); b.box(0, h / 2 + s * (h / 2 + f / 2 - 0.012), -0.03, w, f, 0.06, { b: 0.006, skip: 'Z' }); } b.box(0, -f - 0.006, -0.06, w + 0.24, 0.035, 0.12, { b: 0.008, skip: 'Z' });
  for (let i = 1; i < nu; i++) b.box(-w / 2 + (i * w) / nu, h / 2, -0.02, k, h, 0.032, { b: 0.004, skip: 'ZyY' }); for (let i = 1; i < nv; i++) b.box(0, (i * h) / nv, -0.02, w, k, 0.03, { b: 0.004, skip: 'ZxX' });
  b.lightRect([0, h / 2, -0.03], [-w / 2 + 0.02, 0, 0], [0, h / 2 - 0.02, 0], [0.95 * I * 0.5, 0.86 * I * 0.5, 0.7 * I * 0.5], 0, 15); if (sun) b.sun(180 + num(p, 'az', 0), num(p, 'el', 6), [1.2 * sun, 0.93 * sun, 0.6 * sun], nu, nv);
});
