/**
 * Once a year. Somebody has told them about that as well: an old man comes down the chimney, there is something in the socks, and what is in
 * the box is from here. See SEASON in told.ts.
 */
import type { V3 } from '../core/math.ts';
import { M, X_EMIT } from '../world/mats.ts';
import type { MB } from '../build/mb.ts';
import { cap, ell, smin } from './props_odd.ts';
import { GRAPHITE, scrawl } from './props_drawn.ts';
import { defProp, num } from './registry.ts';

const LEFT: V3 = [-1, 0, 0], HIGH: V3 = [0, 1, 0];

/** a bow, made of ribbon: two loops, two ends and a knot. It lies on top of whatever is below y */
function bow(b: MB, y: number, s: number, c: number): void {
  b.mat(M.pFabric, c); const band = (f: (t: number) => V3, w: (t: number) => number, side: (t: number) => V3, n: number): void => { b.surf(n, 1, (u, v) => { const p = f(u), k = (v - 0.5) * w(u), q = side(u); return [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k]; }, { two: true, uv: [0.5, 0.04] }); };
  for (const e of [-1, 1]) for (const [l, up, turn] of [[0.16, 0.085, 0.42], [0.125, 0.105, -0.5]] as const) { // four loops, no two alike
    const a = e * turn + (e < 0 ? Math.PI : 0), ca = Math.cos(a), sa = Math.sin(a); band((t) => { const q = t * Math.PI * 2, r = Math.sin(q / 2) * l * s, h = 0.5 - 0.5 * Math.cos(q), o = Math.sin(q) * 0.02 * s; return [ca * r - sa * o, y + 0.012 * s + (Math.sin(q) > 0 ? h * up * s : h * up * 0.16 * s), sa * r + ca * o]; }, (t) => (0.022 + 0.034 * Math.sin(t * Math.PI)) * s, () => [-sa, 0, ca], 26);
  }
  for (const [a, l] of [[0.95, 0.2], [2.5, 0.17]] as const) { const ca = Math.cos(a), sa = Math.sin(a); band((t) => [ca * t * l * s, y + 0.006 + 0.014 * s * Math.sin(t * Math.PI) * (1 + Math.sin(t * 7)), sa * t * l * s], () => 0.04 * s, () => [-sa, 0, ca], 12); }
  b.sphere(0, y + 0.024 * s, 0, 0.026 * s, 0.021 * s, 0.026 * s, 16);
}
/** paper with a fold at both ends, and ribbon round it both ways */
function wrapped(b: MB, w: number, h: number, d: number, c: number, c2: number): void {
  b.tess = 0.12; b.mat(M.pPaint, c).box(0, h / 2, 0, w, h, d, { b: 0.0045 }); const dark = shade(c, 0.86), z = d / 2 + 0.0008; // where the paper has been folded over, and the triangles at the ends
  b.mat(M.pPaint, dark); for (const s of [-1, 1]) { const q = (x: number, y: number): V3 => [x * -s, y, z * s]; b.tess = 9; b.quad(q(-w / 2 + 0.01, h * 0.02), q(w / 2 - 0.01, h * 0.02), q(0.012, h * 0.56), q(-0.012, h * 0.56)); }
  b.tess = 0.12; b.mat(M.pFabric, c2).box(0, h / 2, 0, 0.055, h + 0.005, d + 0.005, { b: 0.0016 }).box(0, h / 2, 0, w + 0.005, h + 0.0056, 0.055, { b: 0.0016 });
}
const shade = (c: number, k: number): number => (Math.min(255, Math.round(((c >> 16) & 255) * k)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * k)) << 8) | Math.min(255, Math.round((c & 255) * k));
/** the label on it */
function tag(b: MB, r: Parameters<typeof scrawl>[1], x: number, y: number, z: number, yaw: number, pitch: number, s = 1): void {
  b.push(x, y, z, yaw, pitch, 0, s); b.tess = 0.1; b.mat(M.pPaint, 0xf2ecdc).box(0, 0, 0, 0.17, 0.1, 0.0022, { b: 0.0006 }); b.mat(M.pMetal, 0xb59a50).cyl([0.071, 0.034, -0.0016], [0.071, 0.034, 0.0016], 0.0048, 0.0048, 14); const line = (t: string, h: number, k: number, u = 0): void => scrawl(b, r, t, [u, h, -0.0018], LEFT, HIGH, k, GRAPHITE);
  line('TO: YOU', 0.017, 0.021, -0.006); line('FROM: HERE', -0.021, 0.0165, 0); b.pop();
}

/** A PRESENT. v 1: somebody has opened it, and it is from here: the walls, the carpet and the ceiling of the room it stands in, and in the middle of that a present. s: how large (m) */
defProp('gift', (b, p, r) => {
  const v = num(p, 'v', 0), s = num(p, 's', 0.62), h = s * 0.8, c = num(p, 'c', 0xa8322c), c2 = num(p, 'c2', 0xd8b04a), wm = num(p, 'wm', M.wpYellow), fm = num(p, 'fm', M.carpetY), cm = num(p, 'cm', M.ceilY);
  if (!v) { wrapped(b, s, h, s, c, c2); bow(b, h + 0.002, s / 0.62, c2); tag(b, r, -s * 0.23, h + 0.034, -s * 0.36, 9, 50); b.mat(M.pFabric, c2).tube([[0.02, h + 0.02, -0.02], [-s * 0.06, h + 0.05, -s * 0.18], [-s * 0.23 + 0.066, h + 0.06, -s * 0.345]], 0.0014, 5); b.occBox(0, h / 2, 0, s, h, s); return; }
  // the box without its lid
  const t = 0.006, a = s / 2, H = h * 0.86, K = 8; b.tess = 0.09; b.mat(M.pPaint, c); for (let k = 0; k < 4; k++) { b.push(0, 0, 0, k * 90); b.box(0, H / 2, -a + t / 2, s, H, t, { b: 0.0015, skip: 'Z' }); b.mat(M.pFabric, c2).box(0, H / 2, -a - 0.0012, 0.055, H, 0.003, { b: 0.0008, skip: 'Z' }); b.mat(M.pPaint, c); b.pop(); } b.box(0, 0.003, 0, s, 0.006, s, { b: 0.001 });
  // inside: here, eight times smaller
  const i = a - t - 0.0006, y0 = 0.0085, y1 = H - 0.004; for (let k = 0; k < 4; k++) { b.push(0, 0, 0, k * 90); b.mat(wm).quad([-i, y0, -i], [i, y0, -i], [i, y1, -i], [-i, y1, -i], [-i * K, 0, i * K, (y1 - y0) * K]); b.mat(M.pPaint, 0xe9e4d6).box(0, y0 + 0.006, -i + 0.0014, 2 * i, 0.012, 0.0024, { b: 0.0005, skip: 'Zy' }); b.pop(); }
  b.mat(fm).quad([-i, y0, i], [i, y0, i], [i, y0, -i], [-i, y0, -i], [-i * K, -i * K, i * K, i * K]);
  { b.push(0.07, y0, i - 0.001, 0, 0, 0, 1 / K); b.mat(M.pPaint, 0xb7a88c).box(0, 1.01, -0.012, 0.84, 2.02, 0.02, { b: 0.004 }); b.mat(M.pPaint, 0xe9e4d6); for (const e of [-1, 1]) b.box(e * 0.46, 1.03, -0.016, 0.08, 2.06, 0.032, { b: 0.004 }); b.box(0, 2.08, -0.016, 1, 0.08, 0.032, { b: 0.004 }); b.mat(M.pMetal, 0x9a8f78).sphere(-0.34, 1, -0.05, 0.03, 0.03, 0.03, 10); b.pop(); } // a way out
  { b.push(-0.05, y0, 0.045, 24, 0, 0, 1 / K); wrapped(b, 0.62, 0.5, 0.62, c, c2); bow(b, 0.502, 1, c2); b.pop(); }
  // the lid lies next to it. On the inside it is the ceiling, and the light is on
  b.push(-a - 0.4, 0.0085, 0.03, 11, 90); const L = s + 0.014, d = h * 0.17; b.mat(M.pPaint, c).box(0, 0, 0.004, L, L, 0.008, { b: 0.0015, skip: 'z' }); for (let k = 0; k < 4; k++) { b.push(0, 0, 0, 0, 0, k * 90); b.box(0, -L / 2 + 0.003, -d / 2, L, 0.006, d, { b: 0.0015 }); b.pop(); }
  const q = L / 2 - 0.0065; b.mat(cm).quad([q, -q, -0.0004], [-q, -q, -0.0004], [-q, q, -0.0004], [q, q, -0.0004], [0, 0, 2 * q * K, 2 * q * K]); b.mat(M.pPaint, 0xe6e6e0).box(0, 0.02, -0.0035, 0.166, 0.09, 0.006, { b: 0.0012, skip: 'Z' }); b.emit(X_EMIT, 0xfff2d2, 5).quad([0.076, -0.018, -0.0068], [-0.076, -0.018, -0.0068], [-0.076, 0.058, -0.0068], [0.076, 0.058, -0.0068]); b.pop();
  bow3(b, a + 0.3, c2); tag(b, r, -0.16, 0.0022, -a - 0.17, 8, 90);
  b.occBox(0, H / 2, 0, s, H, s, { light: false }); for (const [x, z, w, l] of [[0, -a, s, 0.012], [0, a, s, 0.012], [-a, 0, 0.012, s], [a, 0, 0.012, s]]) b.occBox(x, H / 2, z, w, H, l, { solid: false });
});
/** the bow lies where it was dropped */
const bow3 = (b: MB, x: number, c: number): void => { b.push(x, 0.002, -0.16, 40); bow(b, 0, 1, c); b.pop(); };

/** one of them, hanging from its upper edge, with a foot in it. left 1 or -1 */
export function sock(b: MB, left: number, c: number, band: number, res = 0.0062): void {
  const ss = (q: number): number => { const e = Math.max(0, Math.min(1, q)); return e * e * (3 - 2 * e); }, tip = Math.sin(0.62), run = Math.cos(0.62);
  b.mat(M.pFabric, c).tri(); b.sdf((X, yy, z) => {
    const u = X * left, down = -yy, rx = 0.053 - 0.013 * ss(down / 0.16), rz = 0.0055 + 0.031 * ss(down / 0.13), leg = Math.max((Math.hypot(u / rx, (z + 0.004) / rz) - 1) * Math.min(rx, rz), down - 0.2, yy); // flat where the peg is, round where the ankle is
    const Y = yy + 0.2, Z = z + 0.002, q = -Z * run - Y * tip, h = Y * run - Z * tip; // along the foot, and up from its sole
    let d = smin(leg, ell(u, h, q, [0, -0.012, -0.012], [0.037, 0.043, 0.047]), 0.03); d = smin(d, cap(u, h, q, [0, 0.002, 0.01], [0.002, -0.022, 0.1], 0.036, 0.024), 0.03); d = smin(d, ell(u, h, q, [0.001, -0.03, 0.128], [0.049, 0.0205, 0.047]), 0.02);
    for (let j = 0; j < 5; j++) d = smin(d, ell(u, h, q, [-0.034 + j * 0.0172 + (j ? 0.004 : 0), -0.031 - j * 0.0012, 0.181 - j * j * 0.0022 - (j ? 0.002 : 0)], [j ? 0.0083 : 0.0128, j ? 0.0092 : 0.0125, 0.017]), 0.008); return d;
  }, [-0.07, -0.36, -0.2], [0.07, 0.008, 0.07], res, { ao: 0.03, color: (_x, yy) => (yy > -0.034 ? band : yy < -0.05 && yy > -0.058 ? band : c) });
  b.tri(false);
}
/** what holds it, or anything else that hangs on a line: x, y where the line is */
export function peg(b: MB, x: number, y: number, z: number): void { b.mat(M.pWood, 0xc9a877); for (const e of [-1, 1]) b.box(x, y - 0.018, z + e * 0.0068, 0.0105, 0.062, 0.0055, { b: 0.0014 }); b.mat(M.pMetal, 0xa8a8a4).cyl([x - 0.0072, y - 0.006, z], [x + 0.0072, y - 0.006, z], 0.0045, 0.0045, 10); }

/** socks on a line, n of them. In the morning there is something in them */
defProp('sockline', (b, p, r) => {
  const n = num(p, 'n', 5), w = num(p, 'w', 1.5), hue = [0x9c2f2a, 0x7d7a70, 0x2f4a66, 0xc9bfa6, 0x3f5a44, 0x5b3b52, 0x2b2b30], first = r.int(hue.length), sag = 0.05, Y = (x: number): number => -sag * (1 - (x / (w / 2)) ** 2); b.tess = 0.1;
  for (const e of [-1, 1]) { b.mat(M.pMetal, 0x8d8a82).cyl([(e * w) / 2, 0, 0.002], [(e * w) / 2, 0.004, -0.04], 0.0024, 0.0024, 8).cyl([(e * w) / 2, 0.004, -0.04], [(e * w) / 2, 0.0042, -0.042], 0.006, 0.006, 12); }
  b.mat(M.pFabric, 0xb9ad93).tube(Array.from({ length: 25 }, (_, i): V3 => { const x = (i / 24 - 0.5) * w; return [x, Y(x) - 0.001, -0.032]; }), 0.0019, 6);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (w - 0.1) + r.range(-0.012, 0.012), y = Y(x), c = hue[(first + i) % hue.length], left = r.chance(0.5) ? 1 : -1, k = r.range(0.9, 1.06), child = i === n - 2 ? 0.66 : 1; b.push(x, y - 0.001, -0.034, r.irange(-26, 26), 0, r.irange(-2, 2), k * child);
    // held by its flat upper edge, and further down there is a foot in it that points at whoever comes in
    sock(b, left, c, i & 1 ? 0xd8d2c0 : shade(c, 0.55)); b.pop();
    for (const o of child < 1 ? [0] : [-0.026, 0.026]) peg(b, x + o, y, -0.034);
  }
  for (let i = 0; i < n; i++) b.occBox(((i + 0.5) / n - 0.5) * (w - 0.1), -0.14, -0.045, 0.06, 0.2, 0.03, { solid: false });
});

/** boots, seen from below the mantelpiece, and as much of the legs as there is room for. Called by the fireplace: x, y are where the soles are */
export function legs(b: MB, y: number, top: number, z: number): void {
  for (const s of [-1, 1]) {
    b.push(s * 0.105 + 0.02, y + (s > 0 ? 0.045 : 0), z, s > 0 ? 24 : -9, s > 0 ? 9 : 4, s * 2); const H = top - y; b.mat(M.pPlastic, 0x17151a);
    b.sdf((x, yy, q) => { let d = cap(x, yy, q, [0, 0.07, 0.01], [0, 0.235, 0.012], 0.052, 0.062); d = smin(d, ell(x, yy, q, [0, 0.055, -0.05], [0.047, 0.046, 0.1]), 0.035); d = smin(d, ell(x, yy, q, [0, 0.05, 0.02], [0.044, 0.045, 0.05]), 0.03); return Math.max(d, 0.02 - yy) - 0.002 * Math.max(0, Math.sin(yy * 120 + q * 9)) * (yy > 0.09 && yy < 0.17 ? 1 : 0); }, [-0.08, 0, -0.17], [0.08, 0.31, 0.09], 0.0085, { ao: 0.05 });
    b.box(0, 0.011, -0.048, 0.088, 0.02, 0.2, { b: 0.006 }); b.box(0, 0.012, 0.03, 0.078, 0.022, 0.062, { b: 0.005 });
    b.mat(M.pFur, 0xe9e5da); b.sdf((x, yy, q) => { const a = Math.hypot(x, q - 0.012) - 0.062, e = yy - 0.262; return Math.hypot(a, e) - 0.026 - 0.004 * Math.sin(x * 190) * Math.sin(yy * 170) * Math.sin(q * 180); }, [-0.11, 0.21, -0.1], [0.11, 0.315, 0.125], 0.0095, { ao: 0.04 });
    b.mat(M.pFabric, 0x8f1f1c).tri(); b.surf(28, 8, (u, v) => { const a = -u * Math.PI * 2, r = 0.066 + 0.018 * v + 0.004 * Math.sin(a * 5 + v * 9) + 0.003 * Math.sin(a * 3 - v * 14); return [Math.cos(a) * r, 0.27 + v * (H - 0.27), 0.012 + Math.sin(a) * r]; }, { uv: [0.5, 0.4] }); b.tri(false); b.pop();
  }
}
/** little lamps on a wire, from nail to nail. w: how far (m), k: which colours, off: one length of it has come down */
defProp('fairy', (b, p, r) => {
  const w = num(p, 'w', 2.4), k = num(p, 'k', 0), n = Math.max(1, Math.round(w / 0.9)), off = num(p, 'off', -1), hue = k ? [0xff5a3a, 0xffc24a, 0x4a9bff, 0x58d070, 0xff7ac0] : [0xffc987], pts: V3[] = []; b.tess = 0.2;
  for (let i = 0; i < n; i++) { const x0 = w / 2 - (i * w) / n, x1 = w / 2 - ((i + 1) * w) / n, sag = i === off ? 1.15 : 0.1 + r.range(0, 0.07), m = i === off ? 30 : 14; b.mat(M.pMetal, 0x9a958a).cyl([x0, 0.002, 0.002], [x0, 0.004, -0.018], 0.0018, 0.0018, 6); for (let j = i ? 1 : 0; j <= m; j++) { const t = j / m, y = -sag * 4 * t * (1 - t); pts.push([x0 + (x1 - x0) * t, y, -0.012 - 0.01 * Math.sin(j * 2.3 + i)]); } }
  b.mat(M.pPlastic, 0x20382a).tube(pts, 0.0021, 5); b.tube([[w / 2, 0, -0.012], [w / 2 + 0.03, -0.25, -0.014], [w / 2 + 0.02, -0.7, -0.012], [w / 2 + 0.035, -1.05, -0.016]], 0.0021, 5); b.mat(M.pPlastic, 0x20382a).box(w / 2 + 0.035, -1.075, -0.022, 0.03, 0.05, 0.022, { b: 0.004 }); for (const e of [-1, 1]) b.mat(M.pMetal, 0xc9c4b4).cyl([w / 2 + 0.035 + e * 0.007, -1.1, -0.022], [w / 2 + 0.035 + e * 0.007, -1.119, -0.022], 0.0022, 0.0022, 8); // the plug. It hangs in the air
  let acc = 0, at = 0.07, q = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], c = pts[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]); while (at < acc + l) { const t = (at - acc) / l, x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t, z = -0.02, h = hue[q % hue.length]; b.mat(M.pPlastic, 0x20382a).cyl([x, y + 0.002, z + 0.004], [x, y - 0.014, z], 0.0058, 0.005, 10); b.emit(X_EMIT, h, k ? 2.6 : 4.5).sphere(x, y - 0.031, z - 0.001, 0.0088, 0.0185, 0.0088, 12); at += 0.17; q++; } acc += l; }
  const m = Math.max(1, Math.round(w / 0.45)); for (let i = 0; i < m; i++) { const h = k ? hue[(i * 2) % hue.length] : hue[0], g = (v: number): number => Math.pow(v / 255, 2.2) * 1.5; b.lightSphere([w / 2 - ((i + 0.5) * w) / m, -0.14, -0.26], 0.05, [g((h >> 16) & 255), g((h >> 8) & 255), g(h & 255)], 0, 2.6); }
});
