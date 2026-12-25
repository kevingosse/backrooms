/**
 * Somebody is describing a person, for somebody who has never seen one. It is on the screens in the offices, while it is being written.
 * There is only one text and it is the same on all of them, so it does not matter in which place one reads it.
 */
import { RNG } from '../core/rng.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, MUSEUM, UTILITY, WEATHER } from '../gen/biomes.ts';
import type { Game, SwapRecord } from './game.ts';
import { PULLS } from './pulls.ts';
import { ELEPHANT } from './names.ts';
import { isSoaked } from '../gen/halls.ts';

export const COLS = 25, ROWS = 11; const W = 512, H = 400;
const WHERE: Record<number, string> = { [LOBBY]: 'Everything is yellow.', [OFFICE]: 'There are desks.', [POOLS]: 'There is water.', [HOTEL]: 'There is a carpet.', [UTILITY]: 'It is underneath now.', [CLINIC]: 'It is not ill.', [HOME]: 'Somebody lives here.', [MALL]: 'It does not buy anything.', [PARKING]: 'It has no car.', [SCHOOL]: 'It is back at school.', [STREET]: 'It thinks it is outside.', [NIGHT]: 'It thinks it is night.', [AIRPORT]: 'It has no luggage.', [METRO]: 'It waits for a train.', [CINEMA]: 'It has missed the beginning.', [STUDIO]: 'It has come out at the back.', [MUSEUM]: 'It is looking at itself.', [WEATHER]: 'It has not brought an umbrella.' };
/** what there is to say to somebody who has stopped to read it: how long it waits before that, and what */
const TO_YOU: [number, string][] = [[0, 'It has found this.'], [2.2, 'It reads.'], [2.6, 'It reads that it reads.'], [5, 'It waits for the next line.'], [4, 'This is the next line.'], [7, 'It has two hands.'], [3, 'They are not finished.'], [7, 'It does not say anything.'], [6, 'It looks for the end.'], [8, 'There is no end.'], [9, 'It can go on now.'], [14, 'It is still here.'], [20, 'So are we.']];

export class Scribe {
  /** what is on the screen, the newest line last */
  lines: string[] = []; canvas: HTMLCanvasElement | null = null; /** has anything changed since it was last sent to the screens? */ fresh = true;
  private queue: { s: string; at: number }[] = []; private typed = 0; private told = 0; private toldAt = 0; private r: RNG; private last = new Map<string, number>(); private tick = 0;
  private walk = 0; private sea = 0; private rest = 0; private fast = 0; private turn = 0; private low = 0; private high = 0; private biome = -1; private inBiome = 0; private km = 0; private was = 1; private near = false; private line = 0; private seen: string[] = []; /** how long somebody has been reading it */ read = 0;
  constructor(private G: Game, seed = 1) { this.r = new RNG(seed); }

  /** at most once every so many seconds. After: how long it takes until it is written down */
  say(s: string, every = 60, after = 0): boolean { const t = this.G.time; if (t < (this.last.get(s) ?? -1e9) + every || this.queue.length > 4) return false; this.last.set(s, t); this.queue.push({ s, at: t + after }); return true; }
  private one(l: string[], every = 50): void { this.say(this.r.pick(l), every); }
  /** the picture stood still for so long */
  paused(sec: number): void { if (sec < 20) return; const m = Math.round(sec / 60); this.say(m > 90 ? `It was gone for ${Math.round(m / 60)} hours.` : m > 1 ? `It was gone for ${m} minutes.` : 'It was gone for a moment.', 0); this.say(this.r.pick(['Nobody noticed.', 'Everything waited.', 'We kept the light on.']), 200, 1); }
  swapped(r: SwapRecord): void { if (r.kind === 'eye') { this.say('It is on the other side of the door.', 60, 2); this.say(this.r.pick(['It has not opened it.', 'It has not noticed.', 'The door is still shut.']), 200, 4); return; } if (r.kind === 'lift') { this.say(this.r.pick(['It has taken the lift.', 'It got in by itself.']), 60, 1.5); this.say(r.note === 'YOU' ? 'This is its floor.' : `It thinks this is floor ${r.note}.`, 200, 4); return; } if (r.kind === 'round') { if (r.note !== 'shut') { this.say(this.r.pick(['It has gone round.', 'It is still going round.']), 60, 1); this.say(this.r.pick(['It went in on the other side.', 'It is the same door.', 'It says IN on both sides.']), 200, 3); } return; } if (r.kind === 'paint') this.say(this.r.pick(['It is standing where it was told to.', 'From there it is right.']), 60, 1.5); if (r.kind === 'glass') { this.fresh = true; if (r.note === 'in') { this.say(this.r.pick(['It has gone in there.', 'It is on the other side.']), 40, 1.5); this.say('It can still read this.', 90, 3); this.say('Everything else is the wrong way round.', 300, 5); } else { this.say('It has come out again.', 40, 1.5); this.say(this.G.double.state === 4 ? 'There are two of it now.' : 'It is the right way round. We think.', 200, 4); } return; } if (PULLS.has(r.kind)) this.say(this.r.pick(['It has been here before.', 'It is back.', 'It did not walk here.']), 90, 5); else if (r.kind === 'push' || r.kind === 'new') this.say('It does not know this one.', 120, 6); }
  /** the one they saw in the mirror has walked out of the room behind it */
  left(): void { this.say('One of them has left.', 0, 1); this.say('It was not this one.', 0, 4); }
  /** it is looking at one of these: at a thing with a name */
  looks(name: string): void { if (name === ELEPHANT) { if (this.say('There is nothing in this room.', 1e9)) this.say('Nobody has said anything.', 1e9, 3); return; } if (!this.seen.includes(name)) { this.seen.push(name); this.say(`It looks at ${name}.`, 100, 0.5); if (name === 'the dog') this.say('It is not a dog.', 400, 2); } }

  /** near: is there a screen in front of them, and so close that they can read it? */
  update(dt: number, near: boolean): void {
    const G = this.G, P = G.P, t = G.time, v = P.speed; this.tick += dt;
    // what they do
    if (v > 0.5) { if (this.rest > 2.5) this.one(['It walks.', 'It goes on.', 'It goes somewhere.'], 18); this.walk += dt; this.rest = 0; } else { if (this.walk > 3 && this.rest < 1 && this.rest + dt >= 1) this.one(['It has stopped.', 'It stands.'], 14); this.rest += dt; if (this.rest > 1.2) this.walk = 0; }
    this.fast = v > 3 ? this.fast + dt : 0; if (this.fast > 1.5 && this.fast - dt <= 1.5) this.one(['It is in a hurry.', 'It runs. Nothing is behind it.'], 45);
    this.turn = this.turn * Math.exp(-dt * 1.1) + P.yawRate * dt; if (Math.abs(this.turn) > 1.75) { this.turn = 0; if (this.say('It looks behind it.', 40)) this.say(this.r.pick(['There is nothing.', 'It is the same room.', 'That was somewhere else.']), 90, 1.5); }
    this.low = P.pitch < -1.15 ? this.low + dt : 0; if (this.low > 0.7 && this.low - dt <= 0.7 && this.say('It looks for its feet.', 120)) this.say('We forgot those.', 400, 2); this.high = P.pitch > 0.95 ? this.high + dt : 0; if (this.high > 1.2 && this.high - dt <= 1.2) this.say('It looks at the ceiling.', 90);
    if (this.rest > 26 && this.rest - dt <= 26) this.say('It does not move.', 120); if (this.rest > 60 && this.rest - dt <= 60) this.say('Is it still there?', 300);
    const b = G.roomBiome(); if (b !== this.biome) { this.biome = b; this.inBiome = 0; } else { this.inBiome += dt; if (this.inBiome > 5 && this.inBiome - dt <= 5 && WHERE[b]) this.say(WHERE[b], 240); }
    if (P.dist > this.km + 500) { this.km = Math.floor(P.dist / 500) * 500; this.say(`It has walked ${this.km} m.`, 0); this.say('It is where it was.', 400, 1.5); }
    if (P.size < 0.72 && this.was === 1) { this.was = 0; this.say(`It is ${(1.77 * P.size).toFixed(2)} m tall.`, 0); this.say('It has not noticed.', 300, 2); } else if (P.size === 1 && this.was === 0) { this.was = 1; this.say('It is 1.77 m tall again.', 0); }
    const o = G.others.met; if (o.same > 1.5) this.say('There are nine of them.', 1e9); if (o.glass > 1.5) this.say('It went in by itself.', 1e9); if (o.ahead > 1.5) { if (this.say('There is one ahead of it.', 1e9)) this.say('It is the same one.', 1e9, 2); } if (o.water > 1) this.say('There was one in the water.', 1e9, 8);
    const w = G.laundry.met; if (w.room > 2) this.say('It knows the one that is in the machine.', 1e9); if (w.red > 1.5 && this.say('It was not red before.', 1e9)) this.say('We are sorry.', 1e9, 2); if (w.self > 2 && this.say('It is in the machine.', 1e9)) this.say('It should stand still.', 1e9, 2.5);
    if (w.out > 3 && this.say('It is wet outside.', 1e9)) this.say('It should not open the window.', 1e9, 3); const y = G.yard.met; if (y.self > 2 && y.all < 0.1 && this.say('There is one in the room opposite.', 1e9)) this.say('It does the same.', 1e9, 2.5); if (y.all > 2 && this.say('There is one on every floor.', 1e9)) this.say('This is one of the floors.', 1e9, 2.5); if (y.chair > 0.6 && this.say('We thought it might want to sit down.', 1e9)) this.say('It does not sit down.', 1e9, 3); if (y.dark > 1.5 && this.say('It sits.', 1e9)) this.say('It does not sit.', 1e9, 2.5); if (y.window > 1.2 && this.say('Somebody lives there.', 1e9)) this.say('Nobody lives there.', 1e9, 3);
    const k = G.wake.met; if (k.who > 2 && this.say('Somebody stood in front of it.', 1e9)) this.say('It has seen the water move.', 1e9, 2.5); if (k.rings > 4 && isSoaked(G.room()?.hall) && this.say('Its feet are wet.', 1e9)) this.say('We did not leave that on.', 1e9, 3); const R = G.room(), up = R?.dye && R.dye >= 8 ? (R.dye - 8) * 0.04 : 0; this.line = up > 0.3 ? this.line + dt : 0; if (this.line > 4 && this.say(up > 1.95 ? 'It would not have been able to breathe in here.' : 'It was up to there.', 1e9)) this.say(up > 1.95 ? 'It is late enough now.' : 'It should not be here when it comes back.', 1e9, 3.5);
    const f = G.soles.met, hut = G.hut.met; this.sea = R?.hall?.kind === 'beach' ? this.sea + dt : 0; if (this.sea > 6 && this.say('It is at the sea.', 1e9)) this.say('It is 90 cm deep. That was enough.', 1e9, 3); if (f.two > 1 && this.say('There are two of them.', 1e9)) this.say('It came alone.', 1e9, 2.5); if (f.one > 1.2 && this.say('It has taken off its shoes.', 1e9)) this.say('It has not taken off its shoes.', 1e9, 3);
    if (f.by > 0.8 && this.say('It looks at the sea.', 1e9)) this.say('They look at the sea.', 1e9, 2.5); if (f.fresh > 1 && this.say('Somebody has been for a swim.', 1e9)) this.say('They left through the wall.', 1e9, 2.5); if (hut.feet > 1.5 && this.say('That one is occupied.', 1e9)) this.say('It should not have come closer.', 1e9, 3); if (hut.knock > 0 && this.say('Somebody has knocked.', 1e9, 3)) this.say('They wanted to know whether there is anybody outside.', 1e9, 5.5);
    const m = G.rotor.met; if (m.round > 2 && this.say('It should have been out by now.', 1e9)) this.say('We are still looking for a place.', 1e9, 2.5); if (m.ahead > 0.6 && this.say('There was one in front of it.', 1e9, 1)) this.say('It should not have caught up.', 1e9, 3.5); if (m.hands > 0.7 && this.say('Somebody was so kind as to help.', 1e9, 1)) this.say('Nobody works there.', 1e9, 3.5);
    const l = G.left.met, d = G.swing.met, c = G.seats.met; if (l.chair > 2.5 && this.say('There is always one just ahead of it.', 1e9, 1)) this.say('We have told them to wait.', 1e9, 3.5); if (l.all > 4 && this.say('That was the whole floor.', 1e9, 1)) this.say('They saw it coming.', 1e9, 3.5); if (l.sat > 4 && this.say('It has company.', 1e9)) this.say('That chair is broken.', 1e9, 3); if (l.row > 2 && this.say('It is always a little late.', 1e9, 1)) this.say('We are always a little early.', 1e9, 3.5);
    if (d.held > 0.8 && this.say('Somebody held the door for it.', 1e9, 1)) this.say('It did not say thank you.', 1e9, 3.5); if (d.through > 1.2) this.say('That was not for it.', 1e9, 2); if (c.pass > 2 && this.say('They have let it through.', 1e9)) this.say('It has no ticket.', 1e9, 2.5); if (c.all > 14 && this.say('That was the end.', 1e9, 2)) this.say('It will begin in a moment.', 1e9, 5);
    const q = G.rain.met, a = G.above.met; if (q.hung > 3 && this.say('It waits for the rain to go on.', 1e9)) this.say('The rain waits for it to go on.', 1e9, 3); if (q.red > 2.5 && this.say('That was the red one.', 1e9, 2)) this.say('It does that with everybody.', 1e9, 4.5); if (G.pressure.met.change > 1.5 && this.say('It has not noticed that it was moved.', 1e9, 2)) this.say('Something else has.', 1e9, 4.5);
    if (a.crowd > 2.5 && this.say('It is not up there.', 1e9, 1)) this.say('Everybody else is.', 1e9, 3.5); if (a.ring > 3 && this.say('They have kept a place for it.', 1e9, 1)) this.say('It does not lie down.', 1e9, 3.5); if (a.you > 2 && this.say('It has seen itself.', 1e9, 1)) this.say('It should not have waved.', 1e9, 4);
    const n = G.snow.met; if (n.touch && this.say('It has touched it.', 1e9, 1)) this.say('That took us all night.', 1e9, 3.5); if (n.lone > 1 && this.say('One of them was still there.', 1e9, 1)) this.say('None of them were ever there.', 1e9, 3.5); if (n.went > 5 && this.say('It has been left alone.', 1e9, 2)) this.say('It is not alone.', 1e9, 5);
    const h = G.late() / 3.6e6; if (h < 5 && t > 90) { if (this.say(`It is ${Math.floor(h)}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')} at night.`, 2400)) this.say('It should sleep.', 2400, 2); }
    // and that they read this
    if (near) { if (!this.near) { this.near = true; this.toldAt = t; if (this.told > 0) this.say(this.r.pick(['It is back.', 'It reads this again.']), 25); } this.read += dt; if (this.told < TO_YOU.length && t > this.toldAt + TO_YOU[this.told][0] && !this.queue.length) { this.say(TO_YOU[this.told][1], 0); this.told++; this.toldAt = t; } } else this.near = false;
    this.type(dt, near);
  }

  /** letter by letter while somebody watches */
  private type(dt: number, near: boolean): void {
    const q = this.queue[0]; if (!q || this.G.time < q.at) return; const row = Math.floor(this.typed), n = near ? this.typed + dt * 21 : 1e9; if (Math.floor(n) === row) { this.typed = n; return; }
    const text = q.s.slice(0, Math.min(q.s.length, Math.floor(n))); if (this.typed === 0) this.lines.push(''); this.lines[this.lines.length - 1] = text; this.typed = n; this.fresh = true;
    if (n >= q.s.length + (near ? 4 : 0)) { this.lines[this.lines.length - 1] = q.s; this.queue.shift(); this.typed = 0; if (this.lines.length > 30) this.lines.splice(0, this.lines.length - 30); }
  }

  /** all of it as a picture. The right side is nobody's business */
  paint(moves: number): HTMLCanvasElement | null {
    if (!this.canvas) { if (typeof document === 'undefined') return null; this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H; } const c = this.canvas.getContext('2d')!, over = this.G.flip, to = (k: number, x: number, y: number): void => { if (over) c.setTransform(-k, 0, 0, 1, W - x, y); else c.setTransform(k, 0, 0, 1, x, y); }; /* it knows on which side they are */ c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.font = '700 30px ui-monospace, Consolas, "Courier New", monospace'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    const cw = c.measureText('0').width, sx = (W - 28) / (COLS * cw), rh = (H - 20) / ROWS, rows: string[] = []; for (const l of this.lines.slice(-ROWS)) { let s = l; do { let k = s.length <= COLS ? s.length : s.lastIndexOf(' ', COLS); if (k <= 0) k = COLS; rows.push(s.slice(0, k)); s = s.slice(k).trimStart(); } while (s); }
    const put = (s: string, row: number): void => { to(sx, 14, 10 + (row + 0.5) * rh); c.fillText(s, 0, 0); }, n = String(moves + 1), body = rows.slice(-(ROWS - 2)); put('PERSON' + ('attempt ' + n).padStart(COLS - 6), 0); c.setTransform(1, 0, 0, 1, 0, 0); c.fillRect(14, 10 + rh * 1.32, W - 28, 3);
    body.forEach((s, i) => put(s, i + 2)); const e = body.length ? body[body.length - 1].length : 0, i = Math.max(0, body.length - 1); if (e < COLS) put(' '.repeat(e) + '_', i + 2); this.fresh = false; return this.canvas;
  }
}
