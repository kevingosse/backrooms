// The stairs that go round, with the real body and no light: up and down them at both ends, in every area; and somebody who
// keeps walking into everything there. Nobody may fall down the hole, get stuck in a step or come through the wall. PART=0/4 .. 3/4
import { makeSheet } from '../src/gen/make.ts';
import { finishSheet } from '../src/build/build.ts';
import { ATTRACTORS } from '../src/gen/attractors.ts';
import { BIOMES } from '../src/gen/biomes.ts';
import { Player } from '../src/game/player.ts';
import { RNG } from '../src/core/rng.ts';
import { CELL } from '../src/world/sheet.ts';
import { CORE, FIRST, HOLE, STEPS, Spiral, TURN, blind, tread, turns, uphill, wind } from '../src/world/spiral.ts';
import { isoPX, isoPZ } from '../src/core/iso.ts';
import { Built } from '../src/build/built.ts';
(globalThis as unknown as { NOBAKE: boolean }).NOBAKE = true;
const [part, parts] = (process.env.PART ?? '0/4').split('/').map(Number), bad: string[] = [], DT = 1 / 60; let sheets = 0, secs = 0;
const deg = (q: Spiral, a: number): number => ((a + 90 * q.k) * Math.PI) / 180, polar = (q: Spiral, P: Player): { r: number; a: number } => { const x = P.x - q.x * CELL, z = P.z - q.z * CELL; return { r: Math.hypot(x, z), a: (((Math.atan2(z, x) * 180) / Math.PI - 90 * q.k) % 360 + 360) % 360 }; };
const go = (b: Built, P: Player, dx: number, dz: number, run = false): void => { const l = Math.hypot(dx, dz) || 1, s = b.sheet, c = Math.floor(P.z / CELL) * s.w + Math.floor(P.x / CELL); P.yaw = Math.atan2(dx / l, -dz / l); P.update(b, { fwd: 1, side: 0, run, dyaw: 0, dpitch: 0 }, DT, s.wet[c] ? -0.06 : null); secs += DT; };
/** along the stairs at distance r0 from the middle, until done says so. Returns how it went */
function climb(b: Built, P: Player, dir: number, r0: number, done: (P: Player) => boolean, run = false): string {
  const q = b.sheet.spiral!; let t = 0, y0 = P.y, off = 0, still = 0; for (; t < 60 && !done(P); t += DT) {
    const w = uphill(q, P.x, P.z), { r } = polar(q, P), k = Math.max(-1, Math.min(1, (r0 - r) * 2)), X = (P.x - q.x * CELL) / r, Z = (P.z - q.z * CELL) / r, x1 = P.x, z1 = P.z; go(b, P, w[0] * dir + X * k, w[1] * dir + Z * k, run);
    if (Math.abs(P.y - y0) > 0.3) return `jumps from ${y0.toFixed(2)} to ${P.y.toFixed(2)} m`; if ((P.y - y0) * dir < -0.02) off++; y0 = P.y; if (Math.hypot(P.x - x1, P.z - z1) < 0.004) still++; if (still > 60) return `stuck at ${P.y.toFixed(2)} m, ${polar(q, P).a.toFixed(0)} degrees, ${polar(q, P).r.toFixed(2)} m out`;
  } return t >= 60 ? `never gets there, ${P.y.toFixed(2)} m` : off > 3 ? 'the wrong way in between' : '';
}
function look(b: Built, name: string, r: RNG): void {
  sheets++; const s = b.sheet, q = s.spiral!, rim = q.rim / 100, say = (w: string): void => { if (w) bad.push(`${name}: ${w}`); }, put = (rr: number, a: number, y: number): Player => { const P = new Player(), w = deg(q, a); P.place(q.x * CELL + Math.cos(w) * rr, q.z * CELL + Math.sin(w) * rr, 0, y); return P; }, [lo, hi] = blind(q);
  for (const r0 of s.props.some((p) => p.type === 'chair' && p.ident && p.y > 0.2) ? [1.1, 1.4] : [1.1, 1.5, 1.9]) for (const run of [false, true]) { // there may be chairs on the outer half of it
    if (q.up) { const P = put(1.7, FIRST - 1.5 * 18, -0.48); say(climb(b, P, 1, r0, (P) => P.y * 100 > hi - 5, run)); say(climb(b, P, -1, r0, (P) => P.y < -0.35, run)); }
    else {
      const n = Math.ceil((lo + 40 - q.y) / 18), P = put(1.5, FIRST + (n + 0.5) * 18, (q.y + 18 * n) / 100); say(climb(b, P, 1, r0, (P) => P.y > rim - 0.16, run)); for (let t = 0; t < 2.5; t += DT) { const w = deg(q, 84); go(b, P, Math.cos(w), Math.sin(w), run); } const e = polar(q, P), c = Math.floor(P.z / CELL) * s.w + Math.floor(P.x / CELL); if (e.r < 3 || Math.abs(P.y - (s.wet[c] ? s.floorH[c] / 100 : rim)) > 0.02) say(`does not get out: ${e.r.toFixed(2)} m, ${e.a.toFixed(0)} degrees, ${P.y.toFixed(2)} high`);
      for (let t = 0; t < 4 && polar(q, P).r > 1.95; t += DT) { const w = deg(q, 80); go(b, P, q.x * CELL + Math.cos(w) * 1.8 - P.x, q.z * CELL + Math.sin(w) * 1.8 - P.z, run); } say(climb(b, P, -1, r0, (P) => P.y * 100 < lo + 5, run));
    }
  }
  // from all sides, straight at the wall around the hole
  if (!q.up) for (let a = 0; a < 360; a += 7.5) { const P = put(3.0, a, rim), gate = a > 58 && a < 106; for (let t = 0; t < 1.6; t += DT) { const w = deg(q, a); go(b, P, -Math.cos(w), -Math.sin(w), true); } const e = polar(q, P); if (!gate && (e.r < HOLE + 0.3 || P.y < rim - 0.01)) say(`through the wall at ${a} degrees: ${e.r.toFixed(2)} m, ${(P.y - rim).toFixed(2)} high`); }
  // and somebody who has no idea where they are going
  for (let i = 0; i < 14; i++) {
    const P = q.up ? (i & 1 ? put(1.5, FIRST + r.range(0, 17) * 18, 0) : put(3, r.range(20, 200), -0.6)) : i & 1 ? put(1.5, 90, rim - 0.18) : put(3.1, r.range(0, 360), rim); if (q.up && i & 1) { const n = Math.floor(r.range(0, 60)), w = deg(q, FIRST + (n + 0.5) * 18); P.place(q.x * CELL + Math.cos(w) * 1.5, q.z * CELL + Math.sin(w) * 1.5, 0, (q.y + 18 * n) / 100); }
    let w = r.range(0, Math.PI * 2), wt = 0, y0 = P.y, air = 0; const from = `from ${polar(q, P).r.toFixed(2)} m, ${polar(q, P).a.toFixed(0)} degrees, ${P.y.toFixed(2)} high`; for (let t = 0; t < 25; t += DT) {
      if ((wt -= DT) < 0) { wt = r.range(0.3, 1.6); const back = polar(q, P).r > 3.6; w = back ? Math.atan2(q.z * CELL - P.z, q.x * CELL - P.x) + r.range(-0.5, 0.5) : r.range(0, Math.PI * 2); } go(b, P, Math.cos(w), Math.sin(w), i % 3 === 0); const e = polar(q, P);
      const g = e.r < HOLE ? tread(q, P.x, P.z, P.y, 0.34) : -99; air = g > -90 && P.y - g > 0.45 ? air + DT : 0; if (air > 0.12) { say(`falls ${from}, at ${P.y.toFixed(2)}, ${e.r.toFixed(2)} m, ${e.a.toFixed(0)} degrees, ${(P.y - g).toFixed(2)} above the next step`); break; } if (P.y - y0 > 0.36) { say(`is thrown up ${from}: ${y0.toFixed(2)} to ${P.y.toFixed(2)} at ${e.a.toFixed(0)} degrees`); break; } y0 = P.y;
      if (e.r < CORE + 0.2) { say(`in the column ${from}`); break; } if (P.y < q.y / 100 + 0.18 * (q.low - 1) - 0.1 && P.y < -0.65) { say(`below it all ${from}: ${P.y.toFixed(2)}`); break; } if (!q.up && P.y < rim - 0.8 && e.r > HOLE - 0.2) { say(`in the round wall ${from}: ${e.r.toFixed(2)} m out, ${P.y.toFixed(2)} high`); break; }
    }
  }
}
const r = new RNG(4100 + part), all: { b: Built; name: string }[] = [], make = (spec: Parameters<typeof makeSheet>[0], name: string): void => { try { const b = finishSheet(makeSheet(spec), 0); all.push({ b, name }); look(b, name, r); } catch (e) { bad.push(`${name}: ${(e as Error).message}`); } };
for (let b = part; b < BIOMES.length; b += parts) for (let i = 0; i < 3; i++) make({ seed: r.int(1e9), biome: b, exits: 2, weird: 0.6, head: true }, `${BIOMES[b].name} ${i}`);
make({ seed: r.int(1e9), biome: 2, exits: 3, weird: 0.6, twins: 2, attractor: { id: 'spiral', rev: part } }, `foot ${part}`); if (part === 0) make({ seed: r.int(1e9), biome: 2, exits: 3, weird: 0.6, attractor: { id: 'spiral', rev: ATTRACTORS.spiral.revs - 1 } }, 'foot 4');
// wherever one is moved to, that is the same place on the stairs, and nothing but the shaft is in sight there
for (const a of all) for (const b of all) { const p = a.b.sheet.spiral!, q = b.b.sheet.spiral!; if (p.up === q.up && a !== b) continue; const [lo, hi] = blind(p); for (let y = lo + 90 * +p.up; y <= hi - 90 * +!p.up; y += 13) { const n = turns(p, q, y); if (n === null) { bad.push(`${a.name} to ${b.name}: no turn for ${y} cm`); break; } const T = wind(p, q, n), z = y + T.ty!, [l2, h2] = blind(q); if (z < l2 || z > h2 || Math.abs(isoPX(T, p.x, p.z) - q.x) > 1e-6 || Math.abs(isoPZ(T, p.x, p.z) - q.z) > 1e-6 || ((T.k + p.k - q.k) & 3) || (z - q.y - (y - p.y)) % TURN) { bad.push(`${a.name} to ${b.name}: ends up wrong from ${y} cm`); break; } } }
console.log(`${sheets} places, ${Math.round(secs)} s of walking, ${bad.length} faults, ${STEPS} steps to a turn`); for (const l of bad.slice(0, 14)) console.log('  ' + l); console.log(bad.length ? 'FAIL' : 'spiral: ok'); process.exit(bad.length ? 1 : 0);
