/**
 * Those of the fourth lot who stand still, and what there is of them. CANDLES, HEADPHONES, HANDRAIL, COMB, SHOES. What was said about them is in told.ts.
 */
import type { V3 } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { M, X_EMIT, X_EYE, X_SHADE } from '../world/mats.ts';
import type { MB } from '../build/mb.ts';
import { cap, ell, rbox, smin } from './props_odd.ts';
import { receiver } from './props_rooms.ts';
import { curve } from './props_six.ts';
import { fist } from './props_third.ts';
import { defProp, num } from './registry.ts';

const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, t: number): number => a + (b - a) * t, step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => { const q = clamp(t, 0, 1), f = (s: number): number => Math.round(((a >> s) & 255) * (1 - q) + ((b >> s) & 255) * q) << s; return f(16) | f(8) | f(0); };
const shade = (b: MB, x: number, z: number, w: number, l: number, k: number, y = 0.0035): void => { b.emit(X_SHADE, 0x000000, k).quad([x - w, y, z + l], [x + w, y, z + l], [x + w, y, z - l], [x - w, y, z - l], [0, 0, 1, 1]); };
const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/** somebody of wax, 1.72 m when they were lit. top: how much of them there still is (m). They look along -z. Whatever runs down them has been part of them */
function waxen(b: MB, top: number, seed: number, wax: number, wick: 0 | 1 | 2 = 1): void {
  const r = new RNG(seed), whole = top >= 1.7, res = 0.0178;
  const body = (x: number, y: number, z: number): number => {
    const e = Math.abs(x); let d = cap(x, y, z * 1.2, [0, 0.02, 0], [0, 0.86, 0], 0.152, 0.136); d = smin(d, ell(x, y, z, [0, 0.93, 0.004], [0.168, 0.15, 0.122]), 0.06); if (y > 0.74) { d = smin(d, cap(x, y, z, [0, 0.98, 0], [0, 1.22, 0.004], 0.118, 0.12), 0.07); d = smin(d, ell(x, y, z, [0, 1.27, 0.002], [0.172, 0.19, 0.112]), 0.05); d = smin(d, cap(e, y, z, [0.05, 1.41, 0.01], [0.172, 1.372, 0.006], 0.05, 0.052), 0.05); }
    if (y > 0.66) d = smin(d, smin(cap(e, y, z, [0.19, 1.36, 0.004], [0.218, 1.1, 0.014], 0.05, 0.04), smin(cap(e, y, z, [0.218, 1.1, 0.014], [0.196, 0.875, -0.03], 0.039, 0.03), ell(e, y, z, [0.188, 0.8, -0.043], [0.026, 0.066, 0.037]), 0.03), 0.02), 0.03);
    if (y > 1.28) { d = smin(d, cap(x, y, z, [0, 1.4, 0.012], [0, 1.54, 0.004], 0.056, 0.051), 0.04); let h = ell(x, y, z, [0, 1.622, -0.002], [0.077, 0.104, 0.094]); h = smin(h, ell(x, y, z, [0, 1.562, -0.028], [0.054, 0.058, 0.062]), 0.03); h = smin(h, cap(x, y, z, [0, 1.632, -0.09], [0, 1.592, -0.105], 0.009, 0.0125), 0.022); h = smax(h, -ell(e, y, z, [0.031, 1.63, -0.103], [0.021, 0.013, 0.021]), 0.012); d = smin(d, h, 0.025); }
    return d;
  };
  const cut = (x: number, y: number, z: number): number => (whole ? body(x, y, z) : smax(smax(body(x, y, z), y - top + 0.012 * Math.sin(x * 21 + seed) + 0.01 * Math.sin(z * 27), 0.035), -ell(x, y, z, [0, top + 0.012, 0], [0.105, 0.05, 0.085]), 0.02));
  /** how far out from the middle its skin is, that way and at that height */
  const skin = (a: number, y: number): number => { const C = Math.cos(a), S = Math.sin(a); let q = 0.36; while (q > 0.012 && cut(C * q, y, S * q) > 0.001) q -= 0.006; return q; };
  // what has run down. The two that began first come from where the eyes are
  const runs: { p: V3[]; r: number; x0: number; y0: number; x1: number; y1: number; z0: number; z1: number }[] = [], pour = (a0: number, y0: number, l: number, rad: number): void => {
    const p: V3[] = []; let a = a0, was = 0; for (let y = y0; y > Math.max(0.03, y0 - l); y -= 0.034) { let q = skin(a, y); if (p.length && q < was - 0.03) q = was - 0.03; was = q; a += r.range(-0.035, 0.035); p.push([Math.cos(a) * (q + rad * 0.12), y, Math.sin(a) * (q + rad * 0.12)]); } if (p.length < 3) return; const X = p.map((v) => v[0]), Z = p.map((v) => v[2]), m = 0.045; runs.push({ p, r: rad, x0: Math.min(...X) - m, x1: Math.max(...X) + m, z0: Math.min(...Z) - m, z1: Math.max(...Z) + m, y0: p[p.length - 1][1] - m, y1: y0 + m });
  };
  if (whole) for (const s of [-1, 1]) pour(-Math.PI / 2 + s * 0.3, 1.622, r.range(0.3, 0.52), 0.0088); for (let i = 0, n = whole ? 13 : 15; i < n; i++) pour((i / n) * TAU + r.range(-0.16, 0.16), whole ? (i % 3 ? 1.7 : 1.4) - r.range(0, 0.03) : top - 0.012, r.range(0.12, whole ? 0.75 : 0.5) + (i % 4 ? 0 : 0.35), r.range(0.009, 0.0155));
  const P = 0.235 + 0.17 * (1 - top / 1.72), pool = (x: number, y: number, z: number): number => { const a = Math.atan2(z, x), k = P * (1 + 0.1 * Math.sin(a * 3 + seed) + 0.06 * Math.sin(a * 5 - seed * 2) + 0.035 * Math.sin(a * 9 + 1)); return ell(x, y, z * 1.06, [0, 0.0, 0], [k, 0.026 + 0.012 * (1 - top / 1.72), k]); };
  const f = (x: number, y: number, z: number): number => { let d = cut(x, y, z); for (const o of runs) { if (x < o.x0 || x > o.x1 || y < o.y0 || y > o.y1 || z < o.z0 || z > o.z1) continue; let e = 9; for (let i = 1; i < o.p.length; i++) { const a = o.p[i - 1], c = o.p[i]; if (y > a[1] + 0.04 || y < c[1] - 0.04) continue; const t = i / o.p.length; e = Math.min(e, cap(x, y, z, a, c, o.r * (0.85 + 0.35 * t * t), o.r * (0.85 + 0.35 * t * t))); } e = Math.min(e, ell(x, y, z, o.p[o.p.length - 1], [o.r * 1.42, o.r * 1.75, o.r * 1.42])); d = smin(d, e, 0.011); } return y < 0.12 ? smin(d, pool(x, y, z), 0.045) : d; };
  const hot = whole ? 1.735 : top; b.mat(M.pTrim, 0xffffff).sdf(f, [-P - 0.12, 0.0, -P - 0.12], [P + 0.12, Math.min(1.79, top + 0.06), P + 0.12], res, { ao: 0.045, color: (x, y, z) => { const d = Math.hypot(x, (y - hot) * 0.8, z); return mix(mix(wax, 0xc9b184, 0.16 * (0.5 + 0.5 * Math.sin(y * 19 + x * 11))), 0xffd08a, wick === 1 ? 0.75 * step(0.34, 0.03, d) : 0); } });
  const y0 = whole ? 1.71 : top - 0.042; b.mat(M.pPlastic, 0x14100d).tube([[0, y0, 0], [0.002, y0 + 0.03, 0.001], [0.007, y0 + 0.052, 0.002]], 0.0034, 6); if (wick !== 1) return;
  const Y = y0 + 0.036; b.emit(X_EMIT, 0xffc46a, 13).lathe(0.004, 0.001, [[0.001, Y + 0.004], [0.0105, Y + 0.022], [0.0125, Y + 0.036], [0.0085, Y + 0.062], [0.003, Y + 0.088], [0.0005, Y + 0.1]], 12); b.lightSphere([0.004, Y + 0.05, 0.001], 0.034, [17, 10.4, 4.6], 0, 6.5).up();
}

/** CANDLES. They stand still, and weep, and get shorter */
defProp('waxes', (b, p) => {
  const s = num(p, 's', 3), wax = num(p, 'c', 0xe9dfc6); b.tess = 0.25;
  for (const [x, z, yaw, top, wick] of (num(p, 'v', 0) ? [[0.62, 0.32, -9, 1.36, 1], [-0.28, 0.38, 7, 0.98, 1], [-1.0, 0.02, 15, 0.55, 1], [0.18, -0.4, -4, 0.13, 0], [-0.62, -0.62, 20, 0.12, 0]] : [[0.62, 0.32, -9, 1.72, 1], [-0.28, 0.38, 7, 1.36, 1], [-1.0, 0.02, 15, 0.98, 1], [0.18, -0.4, -4, 0.55, 1], [-0.62, -0.62, 20, 0.12, 0]]) as [number, number, number, number, 0 | 1][]) { b.push(x, 0, z, yaw); waxen(b, top, hashInts(s, Math.round(top * 100)), wax, wick); b.pop(); shade(b, x, z, 0.36, 0.34, 5); if (top > 0.4) { b.occEll(x, top * 0.45, z, 0.14, top * 0.45, 0.12, { solid: false }); b.occCyl(x, z, 0, top, 0.21, { light: false }); } }
});

/** HEADPHONES. One over each ear */
defProp('headphones', (b, p) => {
  const c = num(p, 'c', 0xb02a24), y0 = num(p, 'top', 0); b.tess = 0.2; b.push(0, y0, 0); b.mat(M.pWood, 0x4a2f1e).lathe(0, 0, [[0.0005, 0], [0.105, 0], [0.108, 0.012], [0.098, 0.022], [0.03, 0.03], [0.022, 0.05], [0.022, 0.12]], 30);
  // a head such as wigs are kept on
  b.mat(M.pTrim, 0xe4dac6).sdf((x, y, z) => { let d = cap(x, y, z, [0, 0.105, 0.012], [0, 0.2, 0.004], 0.058, 0.052); d = Math.max(d, 0.1 - y); let h = ell(x, y, z, [0, 0.298, -0.002], [0.076, 0.112, 0.096]); h = smin(h, ell(x, y, z, [0, 0.232, -0.03], [0.054, 0.056, 0.062]), 0.03); h = smin(h, cap(x, y, z, [0, 0.302, -0.09], [0, 0.262, -0.109], 0.0085, 0.0125), 0.02); h = smax(h, -ell(Math.abs(x), y, z, [0.031, 0.3, -0.106], [0.023, 0.014, 0.022]), 0.012); return smin(d, h, 0.025); }, [-0.1, 0.09, -0.14], [0.1, 0.43, 0.12], 0.0088, { ao: 0.03 });
  for (const s of [-1, 1]) { b.push(s * 0.099, 0.283, 0.004, 0, 0, 0); b.push(0, 0, 0, -s * 90, 90, 0); b.mat(M.pPlastic, c); receiver(b); b.pop(); b.pop(); }
  // what holds them there goes over the top
  b.mat(M.pPlastic, 0x1a1a1c).tube(Array.from({ length: 21 }, (_, i): V3 => { const a = (i / 20) * Math.PI; return [Math.cos(a) * 0.118, 0.3 + Math.sin(a) * 0.132, 0.004]; }), 0.0075, 9); for (const s of [-1, 1]) { b.mat(M.pPlastic, 0x1a1a1c).box(s * 0.121, 0.288, 0.004, 0.013, 0.05, 0.062, { b: 0.004 }); const k = 46; b.mat(M.pPlastic, c).tube(Array.from({ length: k * 6 }, (_, i): V3 => { const t = i / (k * 6 - 1), a = i * (TAU / 6), q = curve([[s * 0.1, 0.182, 0.006], [s * 0.152, 0.07, 0.03], [s * 0.12, 0.012, 0.06], [s * 0.03, 0.012, 0.15]], 12), n = t * (q.length - 1), j = Math.min(q.length - 2, Math.floor(n)), A = q[j], B = q[j + 1], u = n - j; return [lerp(A[0], B[0], u) + Math.cos(a) * 0.0075, lerp(A[1], B[1], u) + 0.003 + Math.sin(a) * 0.0075 * step(0, 0.1, 1 - t * 0.2), lerp(A[2], B[2], u) + Math.sin(a) * 0.004]; }), 0.0024, 4); }
  b.occEll(0, 0.29, 0, 0.09, 0.11, 0.1, { solid: false }); shade(b, 0, 0, 0.16, 0.16, 5, 0.0012); b.pop();
});

/** HANDRAIL. It runs along the wall, for whoever wants to hold on to it. n arms, one into the other, .3 m each */
defProp('handsrail', (b, p, r) => {
  const n = num(p, 'n', 8), L = 0.31, x0 = ((n - 1) * L) / 2, tone = [0xd9ab8b, 0xc39c78, 0x9a6a4a, 0xe3bda2, 0x6b4630, 0xcf9f7f], cloth = [0xdfe6e4, 0xb9cfc8, 0xe8e4da, 0xa9bccb]; b.tess = 0.2; const z = -0.135; let was = -1;
  for (let i = 0; i < n; i++) {
    let c = r.irange(0, tone.length - 1); if (c === was) c = (c + 1) % tone.length; was = c; const x = x0 - i * L, skin = tone[c], dy = r.range(-0.006, 0.006); b.push(x, dy, z); // this one comes from the viewer's left, and holds on to the next
    b.push(0, 0, 0, 180, 0, 0); b.push(-0.05, 0.0, 0, 0, r.range(-6, 6)); fist(b, skin); b.pop(); b.pop();
    // the arm that belongs to it goes back to where the one before has got hold of it
    b.mat(M.pPlastic, skin).tri().tube([[0.108, -0.041, 0.0125], [0.2, -0.026, 0.008], [0.28, -0.012, 0.006], [0.345, -0.006, 0.004]], (t) => 0.0262 + 0.0088 * Math.sin(Math.PI * Math.min(1, t * 1.1)), 16); b.tri();
    if (i % 3 === 1) { // and every third one is holding on to the wall as well
      const k = cloth[r.irange(0, cloth.length - 1)]; b.mat(M.pFabric, k).tube(curve([[0.29, -0.012, 0.006], [0.36, -0.03, 0.03], [0.375, -0.055, 0.085], [0.375, -0.06, 0.133]], 6), (t) => 0.043 + 0.012 * t, 18, false); b.push(0.375, -0.06, 0.133, 0, -90); b.lathe(0, 0, [[0.05, -0.002], [0.072, -0.002], [0.074, 0.006], [0.058, 0.016], [0.05, 0.03]], 26); b.pop();
    }
    b.pop();
  }
  b.occBox(0, 0, z, n * L, 0.07, 0.07, { solid: false }).occBox(0, 0, -0.08, n * L + 0.1, 0.14, 0.16, { light: false });
});

/** COMB. It has teeth, all in one row */
defProp('toothcomb', (b, p, r) => {
  const n = num(p, 'n', 17), w = num(p, 'w', 0.46), pitch = w / (n + 0.6), bone = 0xeadfc3, h = 0.066; b.tess = 0.15; b.mat(M.pPlastic, num(p, 'c', 0x5a3018)).sdf((x, y, z) => { const k = 1 - (x / (w / 2 + 0.02)) ** 2; return rbox(x, y, z, [0, 0.052 + 0.012 * k, -0.021], [w / 2 + 0.018, 0.024 + 0.012 * k, 0.013], 0.011); }, [-w / 2 - 0.035, 0.0, -0.045], [w / 2 + 0.035, 0.105, 0.006], 0.0068, { ao: 0.015, color: (x, y) => mix(0x3a1c0d, 0x9a5a26, 0.5 + 0.5 * Math.sin(x * 43 + 2 * Math.sin(y * 60)) * Math.sin(y * 71 + x * 13)) });
  // where they grow
  b.mat(M.pPlastic, 0xffffff).sdf((x, y, z) => { const t = x / pitch, a = Math.abs(t - Math.round(t)); return rbox(x, y, z, [0, 0.0235, -0.021], [w / 2 - 0.002, 0.0165 - 0.0055 * Math.cos(a * TAU), 0.0165 - 0.0022 * (1 - Math.cos(a * TAU))], 0.0125) - 0.0008 * Math.sin(x * 210); }, [-w / 2 - 0.015, -0.006, -0.046], [w / 2 + 0.015, 0.05, 0.004], 0.0052, { ao: 0.01, color: (x, y) => mix(0xc4655f, 0xe39a90, 0.5 + 0.3 * Math.sin(x * 77) + 0.3 * step(0.016, 0.002, y)) });
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * pitch, k = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2), front = k < 0.3, eye = k > 0.3 && k < 0.5, W = pitch * (front ? 0.5 : eye ? 0.46 : 0.47), len = (eye ? h * 1.18 : front ? h * 1.04 : h * 0.86) * r.range(0.95, 1.04), deep = front ? 0.0085 : eye ? 0.0115 : 0.0135, gone = n > 9 && i === num(p, 'gap', 12); if (gone) continue; b.push(x, 0.012, -0.021, r.range(-6, 6), 0, r.range(-2.4, 2.4)); const c = mix(bone, r.chance(0.12) ? 0xb99d62 : 0xd8c48f, r.next() * 0.6);
    b.mat(M.china, 0xffffff).surf(18, 9, (u, v) => { const a = -u * TAU, q = 1 - v, e = 2.6, m = Math.pow(Math.pow(Math.abs(Math.cos(a)), e) + Math.pow(Math.abs(Math.sin(a)), e), -1 / e), s = q < 0.09 ? Math.sqrt(1 - (1 - q / 0.09) ** 2) : 1, g = lerp(1, eye ? 0.62 : 0.86, 1 - step(0, 0.55, q)) * lerp(1, 0.72, step(0.55, 1, q)); return [Math.cos(a) * m * W * s * g, -len * (1 - (q < 0.0 ? 0 : q)) , Math.sin(a) * m * deep * s * lerp(1, 0.55, front ? 1 - step(0, 0.6, q) : 0)]; }, { uv: [0.05, 0.06], flip: true, color: (_u, v) => mix(c, 0xb58f5c, 0.55 * step(0.75, 1, v)) }); b.pop();
  }
  b.occBox(0, 0.05, -0.021, w, 0.07, 0.028, { solid: false }).occBox(0, -0.022, -0.021, w * 0.96, 0.05, 0.016, { solid: false });
});

/** SHOES. They have tongues and eyes, and they always come in twos */
defProp('tongueshoes', (b, p) => {
  const c = num(p, 'c', 0x54301c), iris = num(p, 'eye', 0x6f4a24); b.tess = 0.12;
  const line = (K: readonly (readonly [number, number])[], z: number): number => { let i = 0; while (i < K.length - 2 && z > K[i + 1][0]) i++; const [a, p0] = K[i], [e, p1] = K[i + 1]; return lerp(p0, p1, step(0, 1, (z - a) / (e - a))); }, wide = [[-0.16, 0.041], [-0.1, 0.0475], [-0.055, 0.0475], [0.015, 0.035], [0.055, 0.0325], [0.11, 0.0355], [0.156, 0.034]] as const, high = [[-0.16, 0.039], [-0.1, 0.046], [-0.05, 0.057], [0, 0.079], [0.035, 0.1], [0.09, 0.113], [0.156, 0.112]] as const;
  const end = (z: number): number => (z < -0.092 ? Math.sqrt(Math.max(0, 1 - ((-0.092 - z) / 0.066) ** 2)) : z > 0.104 ? Math.sqrt(Math.max(0, 1 - ((z - 0.104) / 0.05) ** 2)) : 1), bend = (z: number, s: number): number => s * (0.007 * step(0.0, -0.12, z) - 0.002);
  const shape = (x: number, y: number, z: number, s: number): number => { const e = Math.max(0.06, end(z)), W = line(wide, z) * e, H = (line(high, z) - 0.012) * Math.sqrt(e), q = Math.pow(Math.pow(Math.abs(x - bend(z, s)) / W, 2.5) + Math.pow(Math.max(0, y - 0.012) / H, 2.5), 0.4); return Math.max((q - 1) * Math.min(W, H) * 0.85, 0.012 - y, Math.abs(z + 0.001) - 0.156); };
  for (const s of [-1, 1]) {
    const go = num(p, 'v', 0) && s < 0 ? -0.46 : 0; /* one of them has already left */ b.push(s * 0.078, 0, s * 0.012 + go, s * 5, 0, 0, 1.12); b.mat(M.pHide, 0xffffff).tri().sdf((x, y, z) => { let d = shape(x, y, z, s); d = Math.max(d, -Math.max((Math.hypot(x / 0.0265, (z - 0.083) / 0.047) - 1) * 0.0265, 0.045 - y)); return Math.max(d, -Math.max(Math.abs(x) - lerp(0.0035, 0.0125, step(-0.045, 0.045, z)), 0.045 - y, -0.045 - z, z - 0.06)); }, [-0.068, 0.004, -0.17], [0.068, 0.124, 0.17], 0.0056, { ao: 0.02, color: (x, y, z) => mix(c, 0x24140c, step(0.03, 0.014, y) * 0.5 + 0.35 * step(0.004, 0.0, Math.abs(z + 0.075 + 6 * x * x)) + (z > 0.02 && y > 0.09 ? 0.25 : 0)) }); b.tri();
    b.mat(M.pPlastic, 0x1d120c).sdf((x, y, z) => { const e = Math.max(0.06, end(z)), W = (line(wide, z) + 0.0045) * Math.min(1, e * 1.03), low = z > 0.03 ? 0 : 0.0075 * step(0.045, 0.02, z) * step(-0.13, -0.06, z); return Math.max(Math.abs(x - bend(z, s)) - W, low - y, y - 0.0155, Math.abs(z + 0.001) - 0.161); }, [-0.07, -0.004, -0.18], [0.07, 0.024, 0.18], 0.0056, { ao: 0 });
    // the tongue hangs out, as it does when it is warm
    b.mat(M.pPlastic, 0xc8605c).surf(10, 26, (u, v) => { const l = curve([[0, 0.07, 0.052], [0, 0.112, 0.037], [0, 0.127, 0.008], [0, 0.108, -0.036], [0, 0.081, -0.07], [0, 0.0645, -0.094]], 5), n = v * (l.length - 1), i = Math.min(l.length - 2, Math.floor(n)), t = n - i, e = (0.5 - u) * 2, w = 0.0225 * (v > 0.82 ? Math.sqrt(Math.max(0, 1 - ((v - 0.82) / 0.18) ** 2)) : 0.6 + 0.4 * step(0.1, 0.45, v)); return [e * w, lerp(l[i][1], l[i + 1][1], t) + 0.0035 * e * e - 0.0022 * (1 - Math.min(1, Math.abs(e) * 5)), lerp(l[i][2], l[i + 1][2], t) - 0.003 * e * e]; }, { uv: [0.05, 0.16], two: true, color: (u, v) => mix(0xb5504e, 0xe08a80, 0.35 + 0.5 * step(0.4, 1, v) * (1 - Math.abs(u - 0.5) * 1.4)) });
    // where laces would go they look out. There are four on each side
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -0.036 + i * 0.0225, x = e * (0.0185 + i * 0.0021) + bend(z, s); let y = 0.14; while (y > 0.03 && shape(x, y, z, s) > 0) y -= 0.0006; const lean = -e * (18 + i * 5); b.push(x, y, z, 0, 16 - i * 2, lean); b.mat(M.pHide, 0x3a2014).tri().surf(18, 5, (u, v) => { const a = u * TAU, q = 0.0066 + 0.0052 * v; return [Math.cos(a) * q * 1.12, 0.0046 * Math.sin(Math.PI * (0.22 + v * 0.78)) - 0.0006, Math.sin(a) * q]; }, { uv: [0.04, 0.012] }); b.tri(); b.emit(X_EYE, iris, 0.0083 * 160).sphere(0, -0.0021, 0, 0.0083, 0.0083, 0.0083, 14); b.pop(); }
    b.pop();
  }
  if (num(p, 'v', 0)) { shade(b, 0.08, 0, 0.1, 0.22, 7); shade(b, -0.08, -0.46, 0.1, 0.22, 7); } else shade(b, 0, 0, 0.17, 0.23, 7); b.occEll(-0.08, 0.03, num(p, 'v', 0) ? -0.46 : 0, 0.045, 0.05, 0.15, { solid: false }).occEll(0.08, 0.03, 0, 0.045, 0.05, 0.15, { solid: false });
});
