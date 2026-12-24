/**
 * Somebody takes pictures of where they have been, from exactly where they stood, and does not say so. The pictures hang somewhere, in
 * order, and underneath there is a line that is true: when that was, for how long they stood there, and when they did not notice anything.
 * Twelve of them, the thirteenth goes where the first one was. Never while they are looking at one.
 */
import { wrapPi } from '../core/math.ts';
import { RNG } from '../core/rng.ts';
import { EARLIER, NOW } from '../gen/museum.ts';
import { spread, strokes } from '../world/words.ts';
import type { Game, SwapRecord } from './game.ts';
import { PULLS } from './pulls.ts';

const MANY = 12, PW = 480, PH = 360, AT = 20, W = 440, H = 275, PAPER = '#f3f0e6', INK = '#26262c', KEY = 'same-from-here-pictures', MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const sheet = (w: number, h: number): HTMLCanvasElement => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const two = (n: number): string => String(n).padStart(2, '0');
export const clock = (t: number): string => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export const day = (t: number): string => { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
/** what can be said about any picture that has been taken of anybody */
const SAID = ['NOBODY ELSE WENT THIS WAY', 'YOU WERE STILL SURE THEN', 'THE LIGHT WAS ON FOR YOU', 'YOU COULD HAVE STAYED', 'YOU LOOKED AT THIS', 'IT WAS QUIET UNTIL YOU CAME', 'THIS WAY, YOU THOUGHT', 'NOT LOST YET', 'YOU WERE EXPECTED', 'IT IS NOT THERE ANY MORE', 'WE HAVE KEPT THIS', 'NOTHING HAPPENED HERE'];
export const MOVED = ['YOU DID NOT NOTICE', 'HERE WE CHANGED IT', 'YOU DID NOT NOTICE THIS EITHER', 'A SECOND LATER YOU WERE SOMEWHERE ELSE', 'YOU DID NOT NOTICE'];

export class Prints {
  /** how many there are of this walk */
  taken = 0;
  private c = sheet(PW, PH); private tiny = sheet(8, 5); private r: RNG; private said: string[] = []; private hung = 0; private wait = 7; private due = ''; private lastMove = -99; private moved = 0; private stood = 0; private keep: string[] = []; private was: { t: number; l: string[] } | null = null; private at = { x: 0, z: 0, yaw: 0 };
  constructor(private G: Game, private from: HTMLCanvasElement, seed: number) {
    this.r = new RNG(seed); try { const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { t: number; l: string[] } | null; if (o && typeof o.t === 'number' && Array.isArray(o.l)) this.was = { t: o.t, l: o.l.filter((s) => typeof s === 'string' && s.startsWith('data:image/jpeg')) }; } catch { /* there was no last time */ }
  }
  /** the same hand that writes everything else in there */
  private write(t: string, x: number, y: number, h: number, color = INK, middle = true): void {
    const g = this.c.getContext('2d')!, { at, w } = spread(t), k = Math.min(1, (W - 10) / (w * h)), r = this.r, u = (h * k) / 6; g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; if (middle) x -= (w * h * k) / 2;
    for (let i = 0; i < t.length; i++) for (const s of strokes(t[i])) { const p = s.pts.map(([a, b]): [number, number] => [x + at[i] * h * k + (a - 2 + r.range(-0.15, 0.15)) * u * 0.8 + b * u * 0.08, y - (b + r.range(-0.15, 0.15)) * u]); g.lineWidth = h * k * r.range(0.085, 0.11); g.beginPath(); g.moveTo(p[0][0], p[0][1]); if (s.round && p.length > 2) { for (let j = 1; j < p.length - 1; j++) g.quadraticCurveTo(p[j][0], p[j][1], (p[j][0] + p[j + 1][0]) / 2, (p[j][1] + p[j + 1][1]) / 2); g.lineTo(p[p.length - 1][0], p[p.length - 1][1]); } else for (const q of p.slice(1)) g.lineTo(q[0], q[1]); g.stroke(); }
  }
  private paper(): CanvasRenderingContext2D { const g = this.c.getContext('2d')!; g.filter = 'none'; g.fillStyle = PAPER; g.fillRect(0, 0, PW, PH); return g; }
  /** a sheet on which there is nothing yet */
  private blank(i: number): void {
    const g = this.paper(), old = i >= EARLIER && i < NOW ? this.was?.l[i - EARLIER] : null; if (old) { const im = new Image(); im.onload = () => { g.drawImage(im, 0, 0, PW, PH); this.write(day(this.was!.t), PW - AT - 34, AT - 5, 11, '#7a2a22'); this.put(i, 'THE LAST TIME'); }; im.src = old; return; }
    const f = g.createLinearGradient(0, AT, 0, AT + H); f.addColorStop(0, '#d6d3c8'); f.addColorStop(1, '#c2bfb4'); g.fillStyle = f; g.fillRect(AT, AT, W, H); this.write(i === NOW ? 'NOW' : i >= EARLIER ? 'YOU WERE NOT HERE YET' : ['LATER', 'NOT YET', 'LATER', 'SOON', 'LATER', 'LATER TODAY'][i % 6], PW / 2, 340, 24); this.put(i, '');
  }
  private put(at: number, line: string): void { const w = this.G.wall; w.said[at] = line; this.G.R.print(this.c, at, w.first, w.last); }
  /** are they looking at one of them? */
  private get seen(): boolean { const g = this.G.cur.g!; return g.photos.some((i) => g.b.propMeshes[i].cells.some((c) => this.G.vis.has(c))); }
  private take(line: string): boolean {
    const G = this.G, F = this.from, a = F.width / F.height, w = a > 1.6 ? F.height * 1.6 : F.width, h = w / 1.6, x = (F.width - w) / 2, y = (F.height - h) / 2, q = this.tiny.getContext('2d', { willReadFrequently: true })!; q.drawImage(F, x, y, w, h, 0, 0, 8, 5);
    const d = q.getImageData(0, 0, 8, 5).data; let sum = 0, sq = 0; for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] * 2 + d[i + 2]) / 4; sum += v; sq += v * v; } const mean = sum / 40, dev = Math.sqrt(Math.max(0, sq / 40 - mean * mean)); if (mean < 24 || dev < 9) return false; // nobody would recognise that
    const g = this.paper(), now = Date.now(); g.imageSmoothingQuality = 'high'; g.filter = 'saturate(.74) contrast(.94) brightness(1.08)'; if (G.flip) { g.save(); g.translate(2 * AT + W, 0); g.scale(-1, 1); } /* what is on the screen is the wrong way round, and so will this be */ g.drawImage(F, x, y, w, h, AT, AT, W, H); if (G.flip) g.restore(); g.filter = 'none'; this.write(`${clock(now)}  ${line}`, PW / 2, 340, 22);
    const w2 = G.wall, n = this.taken++; w2.last = n % MANY; w2.first = Math.max(0, n + 1 - MANY) % MANY; this.put(w2.last, line); this.at = { x: G.P.x, z: G.P.z, yaw: G.P.yaw }; if (this.taken % 2) { this.keep.push(this.c.toDataURL('image/jpeg', 0.7)); if (this.keep.length > 3) this.keep.shift(); if (this.keep.length > 2) try { localStorage.setItem(KEY, JSON.stringify({ t: now, l: this.keep })); } catch { /* then not */ } } return true;
  }
  /** they have been put somewhere else, and what they see is still the same */
  swapped(r: SwapRecord): void { if ((PULLS.has(r.kind) || r.kind === 'new' || r.kind === 'push') && this.G.time - this.lastMove > 50 && !this.due) this.due = MOVED[Math.min(MOVED.length - 1, this.moved)]; }
  /** after each picture on the screen */
  update(dt: number): void {
    const G = this.G, P = G.P; if (!G.cur.g || G.fade < 1) return; if (this.hung < 16) { if (this.hung < 1 || !this.seen || G.time > 1) this.blank(this.hung++); return; }
    const slow = P.speed < 0.06 && Math.abs(P.yawRate) < 0.06; if (this.due) { const t = this.due; this.due = ''; if (!this.seen && this.take(t)) { this.lastMove = G.time; this.moved++; this.wait = Math.max(this.wait, 12); } return; }
    if (slow) { this.stood += dt; return; } const s = this.stood; this.stood = 0; if (s > 7 && !this.seen && this.take(`YOU STOOD HERE FOR ${Math.round(s)} SECONDS`)) { this.wait = Math.max(this.wait, 10); return; }
    this.wait -= dt * Math.min(1, P.speed); if (this.wait > 0 || Math.abs(P.yawRate) > 0.7 || Math.abs(P.pitch) > 0.3 || G.vis.n < 26 || G.vis.far < 8 || this.seen) return;
    if (Math.hypot(P.x - this.at.x, P.z - this.at.z) < 3 && Math.abs(wrapPi(P.yaw - this.at.yaw)) < 0.6) return; if (!this.said.length) this.said = this.r.shuffle([...SAID]);
    this.wait = this.take(P.speed > 2.3 && this.r.chance(0.5) ? 'YOU WERE IN A HURRY' : this.said[this.said.length - 1]) ? (this.said.pop(), this.r.range(16, 30)) : 3;
  }
}
/** and the end of all of it */
export function forgetPictures(): void { try { localStorage.removeItem(KEY); localStorage.removeItem('same-from-here-visits'); } catch { /* there was nothing */ } }
/** who has written in the book: everybody who has been here before, and they are always the same. The last line has not happened yet */
export function guests(): string[] {
  const key = 'same-from-here-visits', now = Date.now(); let l: number[] = []; try { l = (JSON.parse(localStorage.getItem(key) ?? '[]') as unknown[]).filter((v): v is number => typeof v === 'number'); } catch { /* the first one */ }
  l = [...l.filter((t) => t < now), now].slice(-12); try { localStorage.setItem(key, JSON.stringify(l)); } catch { /* then every time is the first */ } return [...l, now + 864e5].map((t) => `${day(t)} ${clock(t)} - YOU`);
}
