// How something gets out of the machine (world/vend.ts): all cartons there are, from every slot, stuck for a short time or for longer. It never jumps, never comes through the glass, and is down in the end.
import { ATTRACTORS } from '../src/gen/attractors.ts';
import { WARES } from '../src/gen/wares.ts';
import '../src/gen/props.ts';
import { CASE, HEAD, SLOTS, TRAY, code, fall, inSlot, packed, slot } from '../src/world/vend.ts';
let bad = 0, n = 0, most = 0, near = 9, long = 0; const no = (t: string): void => { if (bad++ < 12) console.log('FAIL ' + t); }, E = 1 / 240;
for (const id of [...Object.keys(WARES), 'vend']) {
  const D = ATTRACTORS[id], c = packed(D.w, D.h, WARES[id]?.size[2] ?? 420), h = c.h / 1000, d = c.d / 1000;
  for (let i = 0; i < SLOTS; i++) for (const hang of [0.7, 1.2, 1.7]) {
    const f = fall(i, h, d, hang), what = `${id} in ${code(i)}, stuck for ${hang} s`; n++; if (!(f.tip > 0.5 && f.off > f.tip + hang && f.down > f.off && f.down < 14)) no(`${what}: ${f.tip.toFixed(2)}, ${f.off.toFixed(2)}, ${f.down.toFixed(2)}`); long = Math.max(long, f.down);
    const a = f.at(0), [, y, z] = inSlot(i, [0, TRAY.up, TRAY.back]); if (Math.hypot(a.y - y, a.z - z) > 1e-3 || Math.abs(a.a - (slot(i).tilt * Math.PI) / 180) > 1e-6) no(`${what}: it does not start where it lies`);
    let was = a; for (let t = E; t <= f.down; t += E) {
      const q = f.at(t), step = Math.hypot(q.y - was.y, q.z - was.z), turn = Math.abs(q.a - was.a); most = Math.max(most, step); if (step > 0.026 || turn > 0.09) { no(`${what}: it jumps ${(step * 100).toFixed(1)} cm, ${((turn * 180) / Math.PI).toFixed(0)}° after ${t.toFixed(2)} s`); break; } was = q;
      const u = [Math.cos(q.a), Math.sin(q.a)], b = [-Math.sin(q.a), Math.cos(q.a)], out = Math.min(...[[0, 0], [h, 0], [0, d], [h + HEAD, d]].map(([H, B]) => q.z + u[1] * H + b[1] * B)) + CASE.d; near = Math.min(near, out); if (out < 0.004) { no(`${what}: ${(-out * 100).toFixed(1)} cm through the glass after ${t.toFixed(2)} s`); break; }
    }
    const e = f.at(f.down); if (Math.max(e.y, e.y + Math.cos(e.a) * h) > 0.62) no(`${what}: it is still in sight, ${e.y.toFixed(2)} m up`);
  }
}
console.log(`${n} times, at most ${(most * 100).toFixed(1)} cm in a 240th of a second, ${(near * 100).toFixed(1)} cm from the glass, down after ${long.toFixed(1)} s at the latest`); console.log(bad ? 'FAIL' : 'vend: ok'); if (bad) process.exitCode = 1;
