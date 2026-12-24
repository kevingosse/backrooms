import { isoCX, isoCZ, isoInv, isoMul, isoPX, isoPZ, isoFromCells, Iso } from '../src/core/iso.ts';
import { RNG } from '../src/core/rng.ts';
import { MB } from '../src/build/mb.ts';
import { V3 } from '../src/core/math.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.log('  FAIL ' + m); } };

// isometries
const r = new RNG(1);
for (let i = 0; i < 500; i++) {
  const A: Iso = { k: r.int(4), tx: r.irange(-9, 9), tz: r.irange(-9, 9) }, B: Iso = { k: r.int(4), tx: r.irange(-9, 9), tz: r.irange(-9, 9) };
  const x = r.irange(-20, 20), z = r.irange(-20, 20);
  const C = isoMul(A, B), bx = isoPX(B, x, z), bz = isoPZ(B, x, z);
  ok(isoPX(C, x, z) === isoPX(A, bx, bz) && isoPZ(C, x, z) === isoPZ(A, bx, bz), 'compose');
  const I = isoMul(isoInv(A), A); ok(I.k === 0 && I.tx === 0 && I.tz === 0, 'inverse');
  // cell centre maps to centre of mapped cell
  ok(Math.abs(isoPX(A, x + 0.5, z + 0.5) - (isoCX(A, x, z) + 0.5)) < 1e-9 && Math.abs(isoPZ(A, x + 0.5, z + 0.5) - (isoCZ(A, x, z) + 0.5)) < 1e-9, 'cell mapping');
  const D = isoFromCells(A.k, x, z, 5, 7); ok(isoCX(D, x, z) === 5 && isoCZ(D, x, z) === 7, 'fromCells');
}

// every primitive must wind the same way its normals point
function check(name: string, f: (b: MB) => void) {
  const b = new MB(); b.push(0.3, 0.2, -0.4, 33, 21, 12); f(b); b.pop();
  let bad = 0; const n = b.idx.length / 3;
  for (let i = 0; i < b.idx.length; i += 3) {
    const [a, c, d] = [b.idx[i], b.idx[i + 1], b.idx[i + 2]], P = (k: number): V3 => [b.p[k * 3], b.p[k * 3 + 1], b.p[k * 3 + 2]];
    const p = P(a), q = P(c), s = P(d), u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...g) < 1e-10) continue;
    let dot = 0; for (const k of [a, c, d]) dot += g[0] * b.n[k * 3] + g[1] * b.n[k * 3 + 1] + g[2] * b.n[k * 3 + 2];
    if (dot < 0) bad++;
  }
  ok(bad === 0 && n > 0, `${name}: ${bad}/${n} triangles wound backwards`);
}
check('box', (b) => b.box(0, 0, 0, 1, 0.6, 0.4, { b: 0.05 }));
check('cyl', (b) => b.cyl([0, 0, 0], [0.4, 1, 0.2], 0.3, 0.1));
check('tube', (b) => b.tube([[0, 0, 0], [0, 1, 0], [0.4, 1.4, 0], [0.4, 1.4, 1]], 0.08));
check('sphere', (b) => b.sphere(0, 0, 0, 0.5, 0.3, 0.6));
check('lathe', (b) => b.lathe(0, 0, [[0.1, 0], [0.4, 0.2], [0.3, 0.7], [0.05, 1]]));
check('surf', (b) => b.surf(8, 8, (u, v) => [u, v, Math.sin(u * 3) * 0.2]));
check('surf two-sided', (b) => b.surf(4, 4, (u, v) => [u, v, 0], { two: true }));
check('sdf', (b) => b.sdf((x, y, z) => Math.hypot(x, y * 1.2, z) - 0.5, [-0.8, -0.8, -0.8], [0.8, 0.8, 0.8], 0.06));
check('quad', (b) => b.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]));
console.log(fails ? `core: ${fails} failures` : 'core: ok');
process.exit(fails ? 1 : 0);
