/**
 * What you hear. Room tone follows the room, footsteps follow the floor, and every landmark has a faint voice.
 *
 * Two rules. Nothing audible happens at a swap: directions are carried across it like everything else, and room
 * tone takes seconds to change. And after you have been put back somewhere, that place only becomes audible slowly,
 * so that sometimes the first sign of it is a sound behind you.
 */
import { DX, DZ, Iso, isoPX, isoPZ } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { AIRPORT, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, MUSEUM, UTILITY, WEATHER, STORAGE } from '../gen/biomes.ts';
import type { Director } from '../game/director.ts';
import { PULLS, type Game, type SwapRecord } from '../game/game.ts';
import { WAVE, reach } from '../world/surf.ts';
import { CELL, E_OPEN, E_TALL, E_WALL, PropInst, getEdge, isOpen } from '../world/sheet.ts';
import { reel } from '../world/film.ts';
import { L, M, MATS, isDay, isSky } from '../world/mats.ts';
import { faces, seenIn } from '../world/glass.ts';
import { clear } from '../game/walk.ts';
import { Synth } from './synth.ts';

/** hum of the tubes, moving air, water, machinery, a refrigerator somewhere */
const TONE: Record<number, [number, number, number, number, number]> = { [LOBBY]: [1, 0.5, 0, 0, 0], [OFFICE]: [0.62, 0.95, 0, 0, 0], [POOLS]: [0.24, 0.4, 0.8, 0, 0], [HOTEL]: [0.1, 0.42, 0, 0, 0.12], [UTILITY]: [0.42, 0.75, 0, 1, 0], [CLINIC]: [0.55, 0.6, 0, 0, 0.1], [HOME]: [0.08, 0.2, 0, 0, 1], [MALL]: [0.3, 0.8, 0.12, 0, 0.1], [PARKING]: [0.6, 1.1, 0, 0.4, 0], [SCHOOL]: [0.7, 0.45, 0, 0, 0], [STREET]: [0.34, 0.5, 0, 0, 0], [NIGHT]: [0.07, 0.5, 0, 0, 0.06], [AIRPORT]: [0.2, 1.25, 0, 0.1, 0], [METRO]: [0.5, 1.15, 0.06, 0.3, 0], [CINEMA]: [0.1, 0.42, 0, 0, 0], [STUDIO]: [0.16, 0.7, 0, 0.1, 0], [MUSEUM]: [0.2, 0.62, 0, 0, 0], [WEATHER]: [0.3, 0.85, 0.05, 0.1, 0.1], [STORAGE]: [0.62, 0.7, 0, 0.2, 0] };
/** how fast the endless train goes (m/s), here and in the picture outside its windows */
const RUSH = 13;
/** where there is music, and how loud */
const MUSIC: Partial<Record<number, number>> = { [MALL]: 1, [HOTEL]: 0.16 };
const KIND: Partial<Record<number, string>> = { [L.carpet]: 'soft', [L.carpettile]: 'soft', [L.hotelcarpet]: 'soft', [L.aircarpet]: 'soft', [L.cinecarpet]: 'soft', [L.fabric]: 'soft', [L.sand]: 'sand', [L.snow]: 'snow', [L.plank]: 'wood', [L.turf]: 'grass', [L.woodfloor]: 'wood', [L.veneer]: 'wood', [L.pooltile]: 'tile', [L.net]: 'tile', [L.vct]: 'tile', [L.terrazzo]: 'tile', [L.bigtile]: 'tile', [L.subway]: 'tile', [L.tactile]: 'tile', [L.concrete]: 'grit' };
const HARD: Record<string, number> = { snow: 0.04, soft: 0.12, grass: 0.15, sand: 0.38, wood: 0.42, grit: 0.72, wet: 0.72, tile: 0.92 };

/** a place in space that makes noise */
class Spot {
  in: GainNode; lp: BiquadFilterNode; pan: PannerNode; send: GainNode; x = 0; z = 0; y = 1.4; until = Infinity;
  constructor(ctx: AudioContext, out: AudioNode, verb: AudioNode) { this.in = ctx.createGain(); this.lp = ctx.createBiquadFilter(); this.pan = ctx.createPanner(); this.send = ctx.createGain(); this.lp.type = 'lowpass'; this.lp.frequency.value = 6000; this.pan.panningModel = 'HRTF'; this.pan.distanceModel = 'linear'; this.pan.rolloffFactor = 0; this.in.connect(this.lp).connect(this.pan).connect(out); this.lp.connect(this.send).connect(verb); this.send.gain.value = 0.5; }
  drop(): void { this.in.disconnect(); this.lp.disconnect(); this.pan.disconnect(); this.send.disconnect(); }
}
interface Voice { id: string; place: number; spot: Spot; next: number; k: number; level: number; bed: AudioNode[]; rev: number }

/** one to twelve, as far as one can hear it through the glass */
const COUNT = ['uam', 'u', 'i', 'oa', 'ai', 'i.', 'e em', 'ei', 'aim', 'em', 'i e em', 'ue.m'];
/**
 * What somebody has made from a description (gen/told.ts) sounds as described. near: from how far off (m). They return how long it is until the next time.
 * What has a face breathes for as long as it is asleep, and he who goes away by himself drips
 */
/** a room comes down in a drum with water in it, and so does all that stands in there */
const fall = (S: Synth, o: AudioNode, t: number, g: number): void => { S.tone(o, t, { f: 71, f2: 43, g: 0.42 * g, a: 0.005, d: 0.24 }); S.tone(o, t, { f: 164, f2: 118, g: 0.13 * g, a: 0.002, d: 0.1 }); S.noise(o, t, { type: 'lowpass', f: 230, q: 0.8, g: 0.26 * g, a: 0.004, d: 0.17 }); S.noise(o, t + 0.03, { f: 520, f2: 950, q: 0.6, g: 0.11 * g, a: 0.05, d: 0.5 }); for (let i = 0, n = 3 + S.r.int(4); i < n; i++) S.noise(o, t + 0.01 + S.r.next() * 0.16, { f: S.r.range(1500, 4600), q: 4, g: 0.05 * g, a: 0.0008, d: S.r.range(0.008, 0.03) }); };
/** a sheet of metal, shaken for so long (s), and how it takes its time to calm down */
export const thunder = (S: Synth, o: AudioNode, t: number, sec: number, k: number): void => { const r = S.r; for (let q = 0; q < sec; q += r.range(0.07, 0.14)) { const e = Math.sin(Math.PI * Math.min(1, (q + 0.12) / sec)) ** 0.6; S.noise(o, t + q, { type: 'lowpass', f: r.range(70, 210), q: 1.5, g: 0.34 * k * e * r.range(0.5, 1), a: 0.02, d: r.range(0.16, 0.5) }); S.tone(o, t + q, { f: r.range(44, 72), f2: 40, g: 0.1 * k * e, a: 0.015, d: 0.3 }); if (r.chance(0.6)) S.noise(o, t + q, { f: r.range(500, 1500), q: 1.2, g: 0.022 * k * e, a: 0.01, d: 0.1 }); } for (let i = 0; i < 5; i++) S.noise(o, t + sec + i * r.range(0.28, 0.5), { type: 'lowpass', f: 95 - i * 8, q: 1.2, g: (0.2 * k) / (1 + i), a: 0.12, d: 0.6 }); };
/** two shoes, and neither of them waits for the other */
const shoes = (S: Synth, o: AudioNode, t: number, g: number): void => { for (const [at, k] of [[0.08, 1], [0.27 + S.r.range(-0.03, 0.05), 0.7], [0.76, 0.9], [0.97 + S.r.range(-0.04, 0.04), 0.5]]) { S.tone(o, t + at, { f: 138, f2: 86, g: 0.26 * g * k, a: 0.002, d: 0.11 }); S.noise(o, t + at, { f: 430, q: 1, g: 0.12 * g * k, a: 0.0015, d: 0.05 }); S.noise(o, t + at, { f: 1900, q: 1.4, g: 0.026 * g * k, a: 0.0008, d: 0.014 }); } };
/** WHAT IS BEHIND THE DOORS THAT HAVE SOMETHING WRITTEN ON THEM. It has to come through the door, so one has to go up to it. d: how close they are (m), k: how often this has been asked for since they began to listen, v: something to remember */
export const BEHIND: Record<string, (S: Synth, o: AudioNode, t: number, n: { d: number; k: number; v: number }) => number> = {
  sea: (S, o, t) => { const r = S.r; S.noise(o, t, { type: 'lowpass', f: 260, f2: 1000, q: 0.5, g: 0.17, a: 2.3, d: 0.8 }); S.noise(o, t + 2.4, { type: 'lowpass', f: 1500, f2: 240, q: 0.5, g: 0.16, a: 0.3, d: 3.3 }); return r.range(5.6, 6.8); },
  rain: (S, o, t) => { const r = S.r; S.air(o, t, { type: 'lowpass', f: 1500, q: 0.4, g: 0.19 }, 1.5); for (let i = 0; i < 4; i++) S.drip(o, t + r.range(0, 1.5), 0.16); return 1.5; },
  // they are awake. If somebody stands there, one of them comes to the door and sniffs
  dogs: (S, o, t, n) => {
    const r = S.r; let q = 0; if (n.d < 1.5) { for (let i = 0, m = r.irange(3, 7); i < m; i++) { S.noise(o, t + q, { f: 900, f2: 1500, q: 1, g: 0.36, a: 0.025, d: 0.05 }); S.noise(o, t + q + 0.12, { f: 760, f2: 520, q: 0.9, g: 0.21, a: 0.02, d: 0.06 }); q += r.range(0.24, 0.36); } return q + r.range(0.7, 2.2); }
    for (let i = 0, m = r.irange(4, 9); i < m; i++, q += r.range(0.1, 0.17)) S.noise(o, t + q, { f: r.range(900, 1500), q: 2.5, g: 0.5, a: 0.001, d: 0.016 }); for (let i = 0; i < 4; i++) S.noise(o, t + q + 0.3 + i * 0.28, { f: i & 1 ? 620 : 880, q: 0.9, g: 0.4, a: 0.05, d: 0.1 }); if (r.chance(0.25)) S.bark(o, t + q + 1.7, 0.42); return q + r.range(2, 3.6);
  },
  party: (S, o, t, n) => { const r = S.r, bar = S.muzak(o, t, n.k, 0.5, 0.86, 0.02); for (let i = 0; i < 4; i++) S.tone(o, t + (i * bar) / 4, { f: 74, f2: 43, g: 0.22, a: 0.003, d: 0.15 }); for (let i = 0; i < 3; i++) S.speak(o, t + r.range(0, bar), r.pick(['a.e.o', 'o.a.i.e', 'e.a', 'i.o.a.u']), r.pick([118, 146, 205, 236]), 0.075, { rate: 0.11, breath: 0.2 }); if (r.chance(0.3)) S.speak(o, t + r.range(0.2, 1), 'a.a.a.a.a', r.pick([170, 250]), 0.16, { rate: 0.08, breath: 0.4 }); return bar; },
  tv: (S, o, t, n) => { const r = S.r; if (n.k % 5 === 4) { S.noise(o, t, { f: 820, q: 0.5, g: 0.34, a: 0.18, d: 1.2 }); return 1.9; } return S.speak(o, t + 0.05, r.pick(['a.o.e.a.i', 'o.e.a.o. e', 'e.a.u.a.o', 'i.a.o e.a']), n.k % 10 < 5 ? 118 : 192, 0.26, { rate: 0.14, fall: 0.1 }) + r.range(0.1, 0.5); },
  // all of them, and no two agree
  clocks: (S, o, t, n) => { for (let i = 0; i < 9; i++) { const e = (((i * 0.37 + n.k * (0.011 * ((i % 5) - 2))) % 1) + 1) % 1; S.noise(o, t + e, { f: 620 + i * 110, q: 3, g: 0.3, a: 0.0008, d: 0.014 }); S.tone(o, t + e, { f: 260 + i * 37, g: 0.045, a: 0.001, d: 0.03 }); } if (n.k % 37 === 20) S.chime(o, t + 0.2, 392, 0.16); return 1; },
  // somebody has called something in there, a while ago
  echo: (S, o, t, n) => { const r = S.r; for (let i = 0; i < 6; i++) { const g = Math.pow(0.6, i); if (n.k % 3 === 0) S.speak(o, t + i * 0.78, 'e.o', 132, 0.4 * g, { rate: 0.17, fall: 0.12 }); else if (n.k % 3 === 1) S.step(o, t + i * 0.66, 'grit', 1.1 * g); else S.thud(o, t + i * 0.9, 0.42 * g); } return r.range(6, 9); },
  // it rings, until somebody stands in front of the door
  phone: (S, o, t, n) => { if (n.v && n.d < 3) { S.noise(o, t, { f: 520, f2: 820, q: 1, g: 0.1, a: 0.9, d: 0.4 }); S.noise(o, t + 1.7, { f: 700, f2: 360, q: 0.9, g: 0.12, a: 0.25, d: 1.3 }); return 3.8; } if (n.v) { n.v = 0; S.noise(o, t, { f: 900, q: 1.2, g: 0.4, a: 0.001, d: 0.03 }); return 5; } if (n.d < 1.5) { n.v = 1; S.noise(o, t, { f: 1100, q: 1.2, g: 0.5, a: 0.001, d: 0.02 }); S.noise(o, t + 0.09, { f: 700, q: 1.2, g: 0.35, a: 0.001, d: 0.03 }); return 1.1; } return 1.7 + S.ring(o, t, 0.24, 1.5); },
  // until somebody stands in front of the door
  voices: (S, o, t, n) => { const r = S.r; if (n.d < 1.7) { if (!n.v) { n.v = 1; S.noise(o, t, { f: 1100, q: 0.5, g: 0.2, a: 0.05, d: 0.22 }); } return 0.3; } if (n.v) { n.v = 0; return 2.6; } return S.speak(o, t, r.pick(['a.o.e. a.i', 'o.e. a', 'e.a.u.a. o.e', 'i.a.o', 'u.a. e.i.o']), [104, 128, 188][n.k % 3], 0.34, { rate: 0.12, breath: 0.25 }) * r.range(0.6, 0.95); },
};
/** a door that is rolled down: one slat after the other, faster and faster, and then the floor */
const rattle = (S: Synth, o: AudioNode, q: number): void => {
  const r = S.r; for (let i = 0, k = 0; i < 13; i++, k += 0.046 - i * 0.0019) { const g = 0.45 + i * 0.045; S.noise(o, q + k, { f: r.range(1500, 2600), q: 1.3, g: 0.12 * g, a: 0.001, d: 0.016 }); S.tone(o, q + k, { f: r.range(300, 420), f2: r.range(210, 260), g: 0.05 * g, a: 0.001, d: 0.03 }); } const z = q + 0.42;
  S.noise(o, q, { f: 700, f2: 1500, q: 0.6, g: 0.07, a: 0.12, d: 0.34 }); S.thud(o, z, 0.42); S.noise(o, z, { type: 'lowpass', f: 900, g: 0.26, a: 0.001, d: 0.07 }); for (const [f, g, k] of [[118, 0.13, 0.32], [241, 0.08, 0.26], [413, 0.045, 0.2], [677, 0.022, 0.15]]) S.tone(o, z, { f: f * r.range(0.97, 1.03), g, a: 0.001, d: k });
  for (let i = 0, k = 0.03; i < 6; i++, k += r.range(0.024, 0.05)) S.noise(o, z + k, { f: r.range(1300, 2500), q: 1.6, g: 0.075 * (1 - i / 7), a: 0.001, d: 0.02 });
};
export const NOISES: Record<string, { near: number; y: number; f: (S: Synth, o: AudioNode, t: number, p: PropInst['p'], n: { d: number; k: number; v: number }) => number }> = {
  rolldoor: { near: 6.5, y: 1, f: (S, o, t, p, n) => BEHIND[String(p.in)](S, o, t, n) },
  fireplace: { near: 12, y: 1.6, f: (S, o, t) => { const r = S.r; S.noise(o, t, { type: 'lowpass', f: 240, q: 0.7, g: 0.16, a: 0.3, d: 0.8 }); S.noise(o, t, { f: 820, q: 0.5, g: 0.022, a: 0.3, d: 0.75 }); for (let i = 0, m = r.int(4); i < m; i++) { const q = t + r.range(0.02, 0.5); S.noise(o, q, { type: 'highpass', f: r.range(1700, 4000), g: r.range(0.05, 0.24), a: 0.0008, d: r.range(0.006, 0.032) }); if (r.chance(0.3)) S.tone(o, q, { f: r.range(280, 640), g: 0.05, a: 0.001, d: 0.045 }); } return 0.5; } },
  facedclock: { near: 4, y: 1.7, f: (S, o, t, p) => { if (p.o) { S.noise(o, t, { f: 2900, q: 3, g: 0.05, a: 0.0008, d: 0.012 }); return 1; } S.noise(o, t, { f: 640, f2: 1180, q: 1.2, g: 0.075, a: 1.15, d: 0.5 }); S.noise(o, t + 2.1, { f: 900, f2: 420, q: 1, g: 0.095, a: 0.35, d: 1.8 }); return 4.8; } },
  trafficlight: { near: 14, y: 2.3, f: (S, o, t) => { S.tone(o, t, { f: 930, f2: 760, g: 0.16, a: 0.001, d: 0.05 }); S.noise(o, t, { f: 1900, q: 2, g: 0.05, a: 0.0008, d: 0.014 }); return 0.98; } },
  chest: { near: 6, y: 0.6, f: (S, o, t, p) => { if (p.o === 9) return 3; const g = p.o === -1 ? 0.24 : 0.42; S.tone(o, t, { f: 62, f2: 44, g: 0.42 * g, a: 0.006, d: 0.13 }); S.noise(o, t, { type: 'lowpass', f: 150, q: 0.8, g: 0.16 * g, a: 0.004, d: 0.1 }); S.tone(o, t + 0.29, { f: 74, f2: 50, g: 0.26 * g, a: 0.005, d: 0.1 }); S.noise(o, t + 0.29, { type: 'lowpass', f: 190, q: 0.8, g: 0.09 * g, a: 0.004, d: 0.07 }); return 0.97; } }, // what is in it
  snowman: { near: 7, y: 0.1, f: (S, o, t, p) => { S.drip(o, t, p.v === 2 ? 0.05 : 0.13); return S.r.range(1.4, 4.4) * (p.v === 2 ? 2.5 : 1); } },
  // twenty-four times a second, for whoever is there
  projector: { near: 9, y: 1.2, f: (S, o, t, p) => { if (p.on === 0) return 5; for (let i = 0; i < 12; i++) S.noise(o, t + i / 24, { f: i & 1 ? 2100 : 2900, q: 2, g: 0.05, a: 0.0008, d: 0.01 }); S.noise(o, t, { type: 'lowpass', f: 420, q: 0.7, g: 0.03, a: 0.12, d: 0.42 }); return 0.5; } },
  // he snores
  speedbump: { near: 5, y: 0.2, f: (S, o, t) => { const n = S.r.int(4) + 24; for (let i = 0; i < n; i++) { const e = Math.sin((Math.PI * (i + 0.5)) / n); S.noise(o, t + i / 21, { type: 'lowpass', f: 190 + 190 * e, q: 3, g: 0.11 * e, a: 0.006, d: 0.034 }); } S.noise(o, t + 1.75, { f: 620, f2: 330, q: 0.9, g: 0.07, a: 0.25, d: 1.5 }); return 4.3; } },
  // he counts, and he never gets any further
  grandfather: { near: 8, y: 1.72, f: (S, o, t) => { const n = Math.floor(t / 1.5) % 16; S.noise(o, t, { f: 1500, q: 3, g: 0.09, a: 0.0008, d: 0.014 }); S.tone(o, t, { f: 390, f2: 300, g: 0.05, a: 0.001, d: 0.05 }); if (n < 12) S.speak(o, t + 0.16, COUNT[n], 88, 0.08, { rate: 0.13, breath: 0.45, fall: 0.3 }); else if (n === 13) S.noise(o, t + 0.2, { f: 700, f2: 1150, q: 1.1, g: 0.05, a: 0.9, d: 0.4 }); return 1.5; } },
  // the sea is at the other end: one wave after the other, through a receiver
  seashell: { near: 3.4, y: 0.9, f: (S, o, t) => { const r = S.r, a = r.range(1.7, 2.6), k = r.range(0.75, 1.1); S.noise(o, t, { f: 520, f2: 1250, q: 0.6, g: 0.05 * k, a, d: 1.1 }); S.noise(o, t + a - 0.1, { f: 1700, f2: 620, q: 0.5, g: 0.06 * k, a: 0.16, d: 2.6 }); S.noise(o, t + a + 0.5, { f: 2600, f2: 3200, q: 1.2, g: 0.016 * k, a: 0.9, d: 1.7 }); return a + r.range(2.3, 3.6); } },
  // it does not like to stand on two legs
  seahorse: { near: 5.5, y: 1.9, f: (S, o, t) => { S.noise(o, t, { f: 300, f2: 520, q: 0.8, g: 0.045, a: 0.9, d: 0.25 }); S.noise(o, t + 1.15, { f: 620, f2: 260, q: 0.7, g: 0.1, a: 0.07, d: 0.95 }); if (S.r.chance(0.3)) for (let i = 0; i < 9; i++) S.noise(o, t + 1.2 + i * 0.045, { type: 'lowpass', f: 360, q: 1.4, g: 0.1 * (1 - i / 10), a: 0.004, d: 0.03 }); return S.r.range(4.6, 8); } },
  // four ropes
  lighthouse: { near: 8, y: 0.8, f: (S, o, t) => { S.creak(o, t, S.r.range(0.09, 0.16), S.r.range(150, 260)); return S.r.range(2.6, 7); } },
  umbrella: { near: 8, y: 0.3, f: (S, o, t) => { const r = S.r; S.noise(o, t, { type: 'highpass', f: 1700, q: 0.5, g: 0.012, a: 0.14, d: 0.55 }); for (let i = 0, m = 5 + r.int(6); i < m; i++) S.noise(o, t + r.next() * 0.4, { f: r.range(900, 4200), q: 5, g: r.range(0.03, 0.12), a: 0.0006, d: r.range(0.005, 0.018) }); return 0.4; } },
  ninecat: { near: 2.8, y: 0.3, f: (S, o, t) => { for (const [at, sec, hz, g] of [[0, 1.1, 27, 0.07], [1.25, 1.5, 24, 0.11]]) for (let i = 0, n = Math.round(sec * hz); i < n; i++) { const e = Math.sin((Math.PI * (i + 0.5)) / n); S.noise(o, t + at + i / hz, { type: 'lowpass', f: 210 + 130 * e, q: 1.5, g: g * e, a: 0.005, d: 0.022 }); } return 2.95; } },
  winterbox: { near: 5, y: 0.9, f: (S, o, t) => { S.noise(o, t, { f: 380, f2: 720, q: 2.6, g: 0.07, a: 1.4, d: 1.9 }); S.noise(o, t + 1.3, { f: 860, f2: 480, q: 3, g: 0.04, a: 1.1, d: 1.7 }); return 3.1; } },
  washer: { near: 5.5, y: 0.6, f: (S, o, t) => { S.air(o, t, { type: 'lowpass', f: 210, q: 0.7, g: 0.06 }, 1.6); S.hum(o, t, { f: 99, g: 0.011 }, 1.6); S.noise(o, t + 0.1, { f: 520, f2: 880, q: 0.7, g: 0.045, a: 0.4, d: 0.5 }); S.noise(o, t + 0.95, { type: 'lowpass', f: 420, q: 0.7, g: 0.08, a: 0.03, d: 0.3 }); if (S.r.chance(0.4)) S.noise(o, t + S.r.range(0.2, 1.4), { f: 3100, q: 3, g: 0.035, a: 0.0008, d: 0.012 }); return 1.6; } }, // now and then there is a button
  dryers: { near: 7, y: 0.45, f: (S, o, t, p) => { S.air(o, t, { type: 'lowpass', f: 300, q: 0.6, g: 0.05 }, 1.34); S.hum(o, t, { f: 100, g: 0.01 }, 1.34); if (p.sh) shoes(S, o, t, 0.8); return 1.34; } },
  // each of them has its own
  rainshelf: { near: 2.3, y: 1.1, f: (S, o, t) => { const r = S.r; S.air(o, t, { type: 'highpass', f: 4200, q: 0.5, g: 0.004 }, 0.9); for (let i = 0, n = 5 + r.int(7); i < n; i++) { const q = t + r.next() * 0.9; S.noise(o, q, { f: r.range(3200, 7200), q: 7, g: r.range(0.02, 0.07), a: 0.0006, d: r.range(0.004, 0.012) }); if (r.chance(0.25)) S.tone(o, q, { f: r.range(2300, 3900), g: 0.008, a: 0.001, d: 0.05 }); } return 0.9; } },
  // where all of it goes
  /** lamps like that are never quiet, and there are a great many of them */
  bigsun: { near: 34, y: 8.6, f: (S, o, t) => { for (const [f, g] of [[100, 0.014], [200, 0.0095], [300, 0.0036], [400, 0.0048], [600, 0.002]]) S.hum(o, t, { f, g }, 2.6); S.air(o, t, { type: 'highpass', f: 5200, q: 0.5, g: 0.0014 }, 2.6); if (S.r.chance(0.3)) { const q = t + S.r.range(0.3, 2.2); S.noise(o, q, { f: S.r.range(1800, 3600), q: 3, g: 0.022, a: 0.0008, d: 0.02 }); S.tone(o, q, { f: S.r.range(420, 900), g: 0.01, a: 0.001, d: 0.09 }); } return 2.6; } },
  gully: { near: 2.4, y: 0, f: (S, o, t) => { const r = S.r; for (let i = 0, n = 1 + r.int(4); i < n; i++) { const f = r.range(260, 620); S.tone(o, t + r.next() * 0.7, { f, f2: f * r.range(1.3, 1.9), g: r.range(0.015, 0.05), a: 0.008, d: r.range(0.03, 0.08) }); } S.noise(o, t, { f: 420, q: 1.1, g: 0.018, a: 0.3, d: 0.5 }); return r.range(0.5, 0.9); } },
  // --- the third lot. It is asleep on its feet, and what is on it is not dry yet
  nightmare: { near: 5.5, y: 1.5, f: (S, o, t, p, n) => { if (p.v) return 4; const r = S.r; S.noise(o, t, { f: 260, f2: 430, q: 0.8, g: 0.05, a: 1.2, d: 0.3 }); S.noise(o, t + 1.6, { f: 520, f2: 210, q: 0.7, g: 0.1, a: 0.12, d: 1.5 }); if (n.k % 4 === 3) { for (let i = 0; i < 15; i++) S.noise(o, t + 3.6 + i * 0.037, { type: 'lowpass', f: 460, q: 1.2, g: 0.2 * Math.sin(((i + 1) / 16) * Math.PI), a: 0.004, d: 0.03 }); S.knock(o, t + 4.9, 0.16); S.knock(o, t + 5.22, 0.09); return 6.4; } return r.range(4.2, 5.4); } },
  clotheshorse: { near: 4.6, y: 1, f: (S, o, t, _p, n) => { if (n.k % 7 === 6) { for (let i = 0; i < 12; i++) S.noise(o, t + i * 0.036, { type: 'lowpass', f: 520, q: 1.1, g: 0.22 * Math.sin(((i + 1) / 13) * Math.PI), a: 0.004, d: 0.03 }); return S.r.range(2, 4); } S.drip(o, t, 0.05); return S.r.range(1.4, 4.5); } },
  // an old record. Whoever has laid the table has put a plate on it
  turntable: { near: 7, y: 0.8, f: (S, o, t, _p, n) => { const r = S.r, l = S.muzak(o, t, n.k, 0.3, 1.12, 0.12); for (let i = 0, m = Math.round(l * 9); i < m; i++) S.noise(o, t + r.next() * l, { type: 'highpass', f: r.range(1500, 4200), g: r.range(0.008, 0.05), a: 0.0005, d: r.range(0.002, 0.008) }); for (let q = 1.795 - (t % 1.795); q < l; q += 1.795) S.noise(o, t + q, { f: 420, q: 1.4, g: 0.12, a: 0.001, d: 0.03 }); return l; } },
  riverbed: { near: 8, y: 0.4, f: (S, o, t) => { const r = S.r; S.noise(o, t, { f: r.range(420, 640), q: 0.5, g: 0.075, a: 0.28, d: 0.5 }); S.noise(o, t, { type: 'highpass', f: 2300, q: 0.5, g: 0.012, a: 0.25, d: 0.45 }); for (let i = 0, m = 3 + r.int(4); i < m; i++) { const f = r.range(340, 980); S.tone(o, t + r.next() * 0.42, { f, f2: f * r.range(1.3, 1.9), g: r.range(0.01, 0.045), a: 0.006, d: r.range(0.03, 0.09) }); } return 0.42; } },
  // it rains, and now and then somebody who is not in it sings
  raincloud: { near: 7.5, y: 0.5, f: (S, o, t, _p, n) => {
    const r = S.r; S.noise(o, t, { f: 1500, q: 0.4, g: 0.03, a: 0.14, d: 0.55 }); S.noise(o, t, { type: 'highpass', f: 2600, q: 0.5, g: 0.014, a: 0.14, d: 0.55 }); for (let i = 0, m = 6 + r.int(6); i < m; i++) S.noise(o, t + r.next() * 0.4, { f: r.range(700, 3000), q: 5, g: r.range(0.03, 0.12), a: 0.0006, d: r.range(0.005, 0.018) });
    if (!n.v) n.v = t + r.range(2.5, 6); else if (t > n.v) { const l = r.pick([[0, 2, 4, 2, 0, -3, 0], [0, 0, 4, 4, 5, 4, 2, 0], [7, 5, 4, 2, 4, 0], [4, 4, 5, 7, 7, 5, 4, 2]]), f = r.pick([165, 185, 208]); let q = t + 0.1; for (const [i, k] of l.entries()) { const len = i === l.length - 1 ? 0.95 : r.pick([0.34, 0.34, 0.52]); S.speak(o, q, r.pick(['a', 'o', 'u', 'a', 'm']), f * Math.pow(2, (k + r.range(-0.25, 0.25)) / 12), 0.12, { rate: len, breath: 0.16, fall: 0.015 }); q += len * 1.06; } n.v = q + r.range(6, 15); } return 0.4; } },
  egghouse: { near: 3.8, y: 0.8, f: (S, o, t, p) => { if (p.v) return 5; const r = S.r; for (let i = 0, m = 1 + r.int(3); i < m; i++) { S.tone(o, t + i * 0.25, { f: 610, f2: 470, g: 0.11, a: 0.001, d: 0.035 }); S.noise(o, t + i * 0.25, { f: 2300, q: 2, g: 0.07, a: 0.0006, d: 0.012 }); } if (r.chance(0.3)) S.noise(o, t + 1.1, { f: 900, f2: 1500, q: 1.6, g: 0.04, a: 0.2, d: 0.5 }); return r.range(3, 9); } },
  pooltable: { near: 4.2, y: 0.85, f: (S, o, t) => { const r = S.r; S.noise(o, t, { f: 360, f2: 640, q: 1, g: 0.05, a: 0.35, d: 0.55 }); if (r.chance(0.4)) S.drip(o, t + 0.4, 0.05); return r.range(1.3, 3); } },
  armlamp: { near: 4.8, y: 2.2, f: (S, o, t) => { const r = S.r; S.noise(o, t, { f: 760, f2: 430, q: 0.8, g: 0.045, a: 0.45, d: 1 }); S.noise(o, t + r.range(0.6, 1.4), { type: 'highpass', f: 2600, g: 0.014, a: 0.09, d: 0.2 }); return r.range(3, 8); } },
  // four to six of them, and they do not agree
  timefly: { near: 4.8, y: 1.6, f: (S, o, t, p) => { const r = S.r; for (let i = 0, m = Number(p.n ?? 5) - (p.v ? 1 : 0); i < m; i++) S.noise(o, t + ((i * 0.377 + 0.11) % 1), { f: 2100 + i * 370, q: 4, g: 0.075, a: 0.0006, d: 0.011 }); if (r.chance(0.2)) { const q = t + r.next() * 0.4, m = 9 + r.int(12); for (let i = 0; i < m; i++) S.noise(o, q + i * 0.034, { type: 'lowpass', f: 1100, q: 0.8, g: 0.07 * Math.sin(((i + 1) / (m + 1)) * Math.PI), a: 0.004, d: 0.02 }); } return 1; } },
  // steam. The telephone rings as well as it can
  ironed: { near: 4.8, y: 0.95, f: (S, o, t, _p, n) => { const r = S.r; S.noise(o, t, { type: 'highpass', f: 2600, g: 0.06, a: 0.02, d: r.range(0.3, 0.8) }); if (!n.v) n.v = t + r.range(6, 14); else if (t > n.v) { for (let k = 0; k < 2; k++) for (let i = 0; i < 15; i++) S.tone(o, t + 1.2 + k * 1.5 + i * 0.052, { type: 'triangle', f: i & 1 ? 262 : 247, g: 0.05, a: 0.003, d: 0.04 }); n.v = t + r.range(16, 34); return 4.6; } return r.range(2.4, 6); } },
  icecone: { near: 3.2, y: 0.3, f: (S, o, t, p) => { S.drip(o, t, 0.06); return p.v ? S.r.range(0.7, 2.2) : S.r.range(1.8, 5); } },
  bulbbed: { near: 3, y: 0.5, f: (S, o, t) => { S.hum(o, t, { f: 100, g: 0.02, type: 'triangle' }, 2.4); if (S.r.chance(0.25)) S.tone(o, t + S.r.next(), { f: S.r.range(3600, 4600), g: 0.012, a: 0.001, d: 0.12 }); return 2.4; } },
  catseyes: { near: 2.6, y: 0.1, f: (S, o, t, p, n) => NOISES.ninecat.f(S, o, t, p, n) },
  hotcold: { near: 2.8, y: 0.9, f: (S, o, t) => { S.noise(o, t, { type: 'highpass', f: 3200, g: 0.07, a: 0.004, d: S.r.range(0.2, 0.6) }); return S.r.range(2.2, 6); } },
  peoplebox: { near: 2.8, y: 1.05, f: (S, o, t) => { const r = S.r; return S.speak(o, t, r.pick(['a.mo e', 'o i.a', 'e.a u', 'i o.a mo', 'u a', 'a.e i o', 'em', 'a a']), r.pick([410, 540, 480]), 0.05, { rate: 0.075, breath: 0.1 }) + r.range(0.1, 1.6); } },
  computer: { near: 2.4, y: 0.8, f: (S, o, t) => { for (let i = 0, n = 1 + S.r.int(3); i < n; i++) S.tone(o, t + i * 0.13, { f: 2500 + 300 * S.r.next(), f2: 3400, g: 0.03, a: 0.01, d: 0.05 }); return S.r.range(6, 18); } },
  fan: { near: 5, y: 2.4, f: (S, o, t, p) => { const w = Math.abs(Number(p.w ?? 2.1)); if (w < 0.1) return 5; const T = Math.PI / 2 / w; S.noise(o, t, { f: 330, f2: 230, q: 0.7, g: 0.045, a: T * 0.45, d: T * 0.5 }); if (Math.round(t / T) % 4 === 0) S.tone(o, t, { f: 180, g: 0.016, a: 0.002, d: 0.03 }); return T; } },
  bladefan: { near: 6, y: 2.4, f: (S, o, t) => { const T = Math.PI / 2 / 3.4; S.noise(o, t, { f: 420, f2: 280, q: 0.7, g: 0.04, a: T * 0.45, d: T * 0.5 }); S.noise(o, t + T * 0.2, { f: 6200, f2: 4300, q: 3, g: 0.03, a: T * 0.2, d: T * 0.35 }); return T; } },
};

export class Sound {
  ctx: AudioContext; private S: Synth; private out: GainNode; private near: GainNode; private verb: GainNode; private rooms: GainNode[] = []; private hum: GainNode; private hiss: GainNode; private beds: { g: GainNode; f: BiquadFilterNode }[] = []; private fridge: GainNode; private tune: GainNode; private bar = 0; private nextBar = 0; private music = 0;
  /** what is between them and everything they hear, while they go through a mirror */ private dull: BiquadFilterNode; private pace = 0;
  private film: GainNode; private wall: BiquadFilterNode; private take: GainNode | null = null; private part = -1; private line = 0; private nextLine = 0; private show = 0;
  private spots = new Set<Spot>(); private voice: Voice | null = null; private going: { v: Voice; at: number }[] = []; private nextFar = 14; private pathT = 0; private lit = 1; private awake = 1; private side = 1; private lastStep = 0; private walked = 0; private echo: { t: number; kind: string; v: number; film?: boolean; /** by somebody that much larger */ size?: number }[] = [];
  /** landmark that must stay quiet until it has been seen again */
  hush: string | null = null; private heard = 0; private path: { d: number; x: number; z: number; los: boolean } | null = null; volume = 0.8; private on = true;

  constructor(private G: Game, ctx?: AudioContext) {
    const c = (this.ctx = ctx ?? new AudioContext({ latencyHint: 'interactive' })), S = (this.S = new Synth(c)); this.out = c.createGain(); this.out.gain.value = 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.2; const dull = (this.dull = c.createBiquadFilter()); dull.type = 'lowpass'; dull.frequency.value = 20000; dull.Q.value = 0.3; this.out.connect(dull).connect(lim).connect(c.destination); this.near = c.createGain(); this.near.connect(this.out); this.verb = c.createGain();
    for (const [sec, bright, pre] of [[0.32, 0.35, 0.003], [1.1, 0.5, 0.012], [3.4, 0.62, 0.028]]) { const v = c.createConvolver(), g = c.createGain(); v.normalize = false; v.buffer = S.impulse(sec, bright, pre); g.gain.value = 0; this.verb.connect(v).connect(g).connect(this.out); this.rooms.push(g); } this.near.connect(this.verb);
    // fluorescent tubes: mains hum and its harmonics, slightly out of tune with each other, and the hiss on top
    const calm = (this.calm = c.createGain()); calm.connect(this.out); this.hum = c.createGain(); this.hum.gain.value = 0; this.hum.connect(calm); for (const [f, g] of [[60, 0.10], [119.7, 0.34], [120.4, 0.30], [240.6, 0.11], [359.5, 0.055], [480.8, 0.03], [719, 0.012]]) { const o = c.createOscillator(), k = c.createGain(); o.frequency.value = f; k.gain.value = g; o.connect(k).connect(this.hum); o.start(); }
    const h = S.loop(calm, S.white, 'bandpass', 6100, 2.2); this.hiss = h.g; this.beds = [S.loop(calm, S.brown, 'lowpass', 340, 0.4), S.loop(calm, S.brown, 'bandpass', 720, 0.9, 1.7), S.loop(calm, S.brown, 'lowpass', 90, 3, 0.8), S.loop(calm, S.brown, 'lowpass', 240, 0.6, 1.25)];
    this.fridge = c.createGain(); this.fridge.gain.value = 0; this.fridge.connect(calm); for (const [f, g] of [[49.6, 0.5], [99.4, 0.22], [148.7, 0.12]]) { const o = c.createOscillator(), k = c.createGain(); o.type = 'triangle'; o.frequency.value = f; k.gain.value = g; o.connect(k).connect(this.fridge); o.start(); }
    // out of loudspeakers in the ceiling, a few halls away
    this.tune = c.createGain(); this.tune.gain.value = 0; const lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), dry = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 1150; hp.type = 'highpass'; hp.frequency.value = 170; dry.gain.value = 0.35; this.tune.connect(lp).connect(hp); hp.connect(dry).connect(this.out); hp.connect(this.verb);
    // what is on, from behind the screen or from behind the wall
    this.film = c.createGain(); this.film.gain.value = 0; this.wall = c.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.frequency.value = 240; const d2 = c.createGain(); d2.gain.value = 0.6; this.film.connect(this.wall); this.wall.connect(d2).connect(this.out); this.wall.connect(this.verb);
  }
  /** for good. What had begun in there is not to go on in another walk */
  close(): void { this.out.gain.value = 0; void this.ctx.close(); }
  play(on: boolean): void { this.on = on; if (on && this.ctx.state !== 'running') void this.ctx.resume(); this.out.gain.setTargetAtTime(on ? this.volume * this.volume * 1.5 : 0, this.ctx.currentTime, on ? 0.35 : 0.09); }
  private to(p: AudioParam, v: number, k: number): void { p.setTargetAtTime(v, this.ctx.currentTime, k); }
  private spot(x: number, z: number, y = 1.4): Spot { const s = new Spot(this.ctx, this.out, this.verb); s.x = x; s.z = z; s.y = y; this.aim(s, x, z, true); this.spots.add(s); return s; }
  /** direction is what counts, so the source sits on a small circle around the head and loudness is ours */
  private aim(s: Spot, x: number, z: number, now = false): void { const dx = x - this.G.P.x, dz = z - this.G.P.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, 2 / d), p = s.pan; const t = this.ctx.currentTime, to = (a: AudioParam, v: number): void => { if (now) a.value = v; else a.setTargetAtTime(v, t, 0.05); }; /* a knock is over before it could get from the middle of the head to where it belongs */ to(p.positionX, dx * k * this.side1); to(p.positionY, (s.y - this.G.P.eye) * k); to(p.positionZ, dz * k); }

  /** on the other side of a mirror left is right for the ears as well: what they hear is a room the other way round, and so is the head in it */
  private get side1(): number { return this.G.flip ? -1 : 1; }
  floor(): string { const G = this.G, s = G.cur.s!; if (G.P.winding) return 'tile'; if (s.fMat[G.cell] === M.nothing || s.fMat[G.cell] === M.homeCeil) return 'wood'; /* there is nothing under a ceiling, or not much */ if (G.cur.g!.b.rain && G.rain.on(G.P.x, G.P.z)) return 'wet'; if (s.fMat[G.cell] === M.snow && !G.soles.lies(G.P.x, G.P.z)) return 'grit'; return KIND[MATS[s.fMat[G.cell]].layer] ?? 'grit'; }
  step(v: number): void {
    const G = this.G, t = this.ctx.currentTime, kind = G.P.wade > 0.06 ? 'water' : this.floor(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); this.side = -this.side; p.pan.value = this.side * 0.13; g.gain.value = 0.62; g.connect(p).connect(this.near); this.S.step(g, t, kind, v); setTimeout(() => { g.disconnect(); p.disconnect(); }, 900); this.lastStep = G.time; this.walked++; if (G.across.call && !G.across.call.k && this.said.length < 40) this.said.push({ t: G.time + 4.2, kind, v });
    // a mirror is the same room again, with you in it. A film of it has got sound, which comes a little late. In a corridor that goes on for too long, somebody keeps the same pace
    const at = G.cur.spec.attractor, near = !!this.path && this.path.d < 9; if (at?.id === 'model' && G.nested && at.rev < 3) { this.echo.push({ t: G.time + 0.03, kind, v, size: 0.1 }); if (at.rev) this.echo.push({ t: G.time + 0.11, kind, v, size: 10 }); } else if (at?.id === 'mirror' && near && this.path!.d < 7) this.echo.push({ t: G.time + 0.42, kind, v: v * 0.5 }); else if (at?.id === 'film' && near) this.echo.push({ t: G.time + 0.75, kind, v: v * 0.6, film: true }); else if (this.laps > 2) this.echo.push({ t: G.time + 0.29, kind, v: v * clamp((this.laps - 2) * 0.16, 0, 0.75) });
  }
  /** a telephone that somebody has forgotten to hang up. At the other end there is this room, four seconds ago. Whoever says nothing for long enough will hear them hang up */
  private wire: { sp: Spot; o: BiquadFilterNode; next: number } | null = null; private said: { t: number; kind: string; v: number }[] = [];
  private phone(t: number): void {
    const G = this.G, S = this.S, q = G.across.call, d = q ? Math.hypot(q.p.x - G.P.x, q.p.z - G.P.z) : 99; if (!q || d > 6) { if (this.wire) { this.to(this.wire.sp.in.gain, 0, 0.1); this.wire.sp.until = G.time + 0.6; this.wire = null; } if (!q) this.said.length = 0; return; }
    if (!this.wire || !this.spots.has(this.wire.sp)) { const sp = this.spot(q.p.x, q.p.z, q.p.type === 'phone' ? q.p.y + 0.05 : q.p.y - 0.7), o = this.ctx.createBiquadFilter(); o.type = 'highpass'; o.frequency.value = 480; o.Q.value = 1.6; o.connect(sp.in); sp.in.gain.value = 0; sp.lp.frequency.value = 2500; sp.lp.Q.value = 2; sp.send.gain.value = 0.1; this.wire = { sp, o, next: t }; }
    const { sp, o } = this.wire; sp.until = G.time + 1.5; this.to(sp.in.gain, clamp((6 - d) / 2, 0, 1) * (1.5 / (1 + (d / 0.95) ** 2)), 0.12); if (this.wire.next < t - 1) this.wire.next = t;
    while (this.wire.next < t + 0.3) { const n = Math.max(this.wire.next, t + 0.02); if (q.k) { S.steady(o, n, 425, 0.042, 0.48); this.wire.next = n + 0.96; } else { S.noise(o, n, { f: 1500, q: 0.5, g: 0.0055, a: 0.35, d: 0.9 }); if (S.r.chance(0.12)) S.noise(o, n + S.r.range(0, 0.4), { type: 'highpass', f: 2400, g: 0.022, a: 0.0006, d: 0.006 }); this.wire.next = n + 0.4; } }
    if (q.k) this.said.length = 0; for (const e of this.said) if (G.time >= e.t) { S.step(o, t + 0.01, e.kind, e.v * 2); e.t = Infinity; } this.said = this.said.filter((e) => e.t < Infinity);
  }
  /** the same step, taken by the one on the table, or by the one who stands around it */
  private scaled(k: number, at: [number, number, number], v: number): void {
    const S = this.S, P = this.G.P, t = this.ctx.currentTime + 0.01, x = at[0] + (P.x - at[0]) * k, z = at[2] + (P.z - at[2]) * k, d = Math.hypot(x - P.x, z - P.z), sp = this.spot(x, z, k < 1 ? 0.8 : 2.4), o = sp.in; sp.until = this.G.time + 3;
    if (k < 1) { sp.lp.frequency.value = 9000; sp.send.gain.value = 0.06; o.gain.value = clamp(1.3 / (0.5 + d), 0, 1) * v; S.noise(o, t, { type: 'highpass', f: 4600, g: 0.1, a: 0.001, d: 0.014 }); S.tone(o, t, { f: 1700, f2: 1150, g: 0.05, a: 0.001, d: 0.014 }); return; }
    sp.lp.frequency.value = 420; sp.send.gain.value = 0.85; o.gain.value = clamp(16 / (8 + d), 0.35, 1.2) * v; S.tone(o, t, { f: 46, f2: 26, g: 0.5, a: 0.012, d: 0.62 }); S.noise(o, t, { type: 'lowpass', f: 105, q: 1.1, g: 0.45, a: 0.008, d: 0.5 }); S.noise(o, t + 0.16, { f: 330, q: 0.7, g: 0.05, a: 0.12, d: 0.4 });
  }
  private cam: Spot | null = null; private camT = 0; /** how many have come to look so far */ private came = 0; private tap = 9;
  private day = 0; private nextBird = 3; private tree = 0.7;
  /** by day a bird, at night a cricket */
  private bird(v: number): void {
    if (v < 0) { const S = this.S, t = this.ctx.currentTime + 0.05, sp = this.spot(this.G.P.x + Math.sin(this.tree) * 7, this.G.P.z - Math.cos(this.tree) * 7, 0.1); sp.lp.frequency.value = 6500; sp.send.gain.value = 0.3; sp.in.gain.value = -0.5 * v; for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) S.tone(sp.in, t + i * 0.72 + k * 0.042, { f: 4180, g: 0.05, a: 0.004, d: 0.03 }); sp.until = this.G.time + 3; return; }
    const S = this.S, t = this.ctx.currentTime + 0.05, sp = this.spot(this.G.P.x + Math.sin(this.tree) * 9, this.G.P.z - Math.cos(this.tree) * 9, 4); sp.lp.frequency.value = 5200; sp.send.gain.value = 0.7; sp.in.gain.value = 0.55 * v;
    for (const [a, f, k, n] of [[0, 3350, 1.16, 3], [0.62, 2750, 0.86, 1], [0.95, 3350, 1.16, 2], [1.4, 4100, 0.7, 1]] as const) for (let i = 0; i < n; i++) S.tone(sp.in, t + a + i * 0.15, { f, f2: f * k, g: 0.05, a: 0.012, d: 0.09 }); sp.until = this.G.time + 4;
  }
  private laps = 0; private ride = 0; private joint = 0;

  /** the floor is replaced: every direction turns with it */
  swapped(r: SwapRecord): void {
    const g = r.glass, m = this.side1, turn = (a: number): number => (g ? faces(g, a) : a + (r.T.k * Math.PI) / 2), f = (x: number, z: number): [number, number] => g ? seenIn(g, x, z) : [isoPX(r.T, x / CELL, z / CELL) * CELL, isoPZ(r.T, x / CELL, z / CELL) * CELL]; for (const s of this.spots) [s.x, s.z] = f(s.x, s.z); void (0 as unknown as Iso);
    // the listener turns instantly, so the sources have to as well: no glide here
    this.tree = turn(this.tree); if (g) this.pass(); this.listen(); for (const s of this.spots) { const dx = s.x - this.G.P.x, dz = s.z - this.G.P.z, k = Math.min(1, 2 / (Math.hypot(dx, dz) || 1)), t = this.ctx.currentTime; for (const [p, v] of [[s.pan.positionX, dx * k * m], [s.pan.positionZ, dz * k]] as const) { p.cancelScheduledValues(t); p.setValueAtTime(v, t); } } this.pathT = 0; if (PULLS.has(r.kind)) { this.hush = this.G.cur.spec.attractor?.id ?? null; this.heard = 0; }
  }
  /** like putting one's head under water, and out again */
  private pass(): void { const t = this.ctx.currentTime, f = this.dull.frequency, S = this.S; f.cancelScheduledValues(t); f.setTargetAtTime(330, t, 0.025); f.setTargetAtTime(20000, t + 0.3, 0.55); S.tone(this.out, t + 0.02, { f: 2093, g: 0.018, a: 0.25, d: 2.6 }); S.tone(this.out, t + 0.02, { f: 2101, g: 0.018, a: 0.25, d: 2.6 }); S.tone(this.out, t, { f: 58, f2: 41, g: 0.16, a: 0.05, d: 0.9 }); }
  private listen(): void { const l = this.ctx.listener, y = this.G.P.yaw, fx = Math.sin(y) * this.side1, fz = -Math.cos(y); if (l.forwardX) { l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else (l as unknown as { setOrientation(...a: number[]): void }).setOrientation(fx, 0, fz, 0, 1, 0); }

  /** walking distance to the landmark, and the corner its sound comes round */
  private trace(): void {
    const G = this.G, s = G.cur.s!, room = s.tags.attractorRoom as number | undefined; this.path = null; if (!room) return; const W = s.w, seen = new Map<number, number>([[G.cell, -1]]), q = [G.cell], D = new Map([[G.cell, 0]]); let end = -1; let mx = 0, mz = 0, n = 0; for (let c = 0; c < s.ident.length; c++) if (s.ident[c] && s.room[c] === room) { mx += (c % W) + 0.5; mz += ((c / W) | 0) + 0.5; n++; } if (!n) return; mx /= n; mz /= n; const goal = Math.floor(mz) * W + Math.floor(mx);
    for (let i = 0; i < q.length && end < 0; i++) { const c = q[i], d = D.get(c)!; if (c === goal || (s.ident[c] && s.room[c] === room)) { end = c; break; } if (d > 34) break; const x = c % W, z = (c / W) | 0; for (let k = 0; k < 4; k++) { const nx = x + DX[k], nz = z + DZ[k], m = nz * W + nx; if (!isOpen(s, nx, nz) || D.has(m) || getEdge(s, x, z, k) === E_WALL) continue; D.set(m, d + 1); seen.set(m, c); q.push(m); } }
    if (end < 0) return; const los = G.vis.has(goal) || s.room[G.cell] === room; let x = mx, z = mz; if (!los) { const p: number[] = []; for (let c = end; c >= 0; c = seen.get(c)!) p.push(c); p.reverse(); const c = p[Math.min(p.length - 1, 4)]; x = (c % W) + 0.5; z = ((c / W) | 0) + 0.5; } this.path = { d: D.get(end)! + (los ? Math.hypot(mx - (end % W), mz - ((end / W) | 0)) * 0.6 : 0), x: x * CELL, z: z * CELL, los }; void E_OPEN; void E_TALL;
  }

  private own: Spot | null = null; private ownType = ''; private ownT = 0; private ownNext = 0; private ears = 0; /** pianos: 1 they have looked at it, 2 it has said something */ private keys = new Map<string, number>();
  /** the things that were made from what somebody was told about them */
  private ownState = { d: 9, k: 0, v: 0 };
  private things(t: number): void {
    const G = this.G, s = G.cur.s!, S = this.S, X = G.P.x, Z = G.P.z, here = s.room[G.cell], far = (p: PropInst): number => Math.hypot(p.x - X, p.z - Z), room = (p: PropInst): number => { const a = (p.yaw * Math.PI) / 180; return s.room[Math.floor((p.z - Math.cos(a) * 0.3) / CELL) * s.w + Math.floor((p.x + Math.sin(a) * 0.3) / CELL)]; }; let b: PropInst | null = null, bd = 1, ear = 9;
    for (const p of s.props) {
      if (p.type === 'ear') { if (room(p) === here) ear = Math.min(ear, far(p)); continue; }
      if (p.type === 'piano') { const d = far(p), id = `${G.cur.spec.seed} ${p.x} ${p.z}`, k = this.keys.get(id) ?? 0; if (k === 0 && d < 2.4 && room(p) === here) this.keys.set(id, 1); else if (k === 1 && d > 5 && d < 17 && Math.abs(wrapPi(Math.atan2(p.x - X, -(p.z - Z)) - G.P.yaw)) > 1.35) { this.keys.set(id, 2); this.key(p, t, d); } continue; } // one of them, once, when nobody is looking
      const n = NOISES[p.type]; if (!n || p.p.on === 0 || (p.type === 'rolldoor' && (p.p.up || !BEHIND[String(p.p.in)]))) continue; const d = far(p) / n.near; if (d < bd) { bd = d; b = p; }
    }
    const k = clamp((3.6 - ear) / 2.4, 0, 1); if (Math.abs(k - this.ears) > 0.02) { this.ears = k; this.to(this.near.gain, 1 - 0.84 * k, 0.4); } // they have ears, so one walks quietly
    if (!b) { if (this.own) { this.to(this.own.in.gain, 0, 0.3); this.own.until = G.time + 1.5; this.own = null; } return; }
    const n = NOISES[b.type], d = bd * n.near, own = room(b) === here, shut = b.type === 'rolldoor', type = shut ? `${b.type} ${b.p.in}` : b.type; if (!this.own || !this.spots.has(this.own) || this.ownType !== type) { this.ownState = { d, k: 0, v: 0 }; if (this.own) { this.to(this.own.in.gain, 0, 0.3); this.own.until = G.time + 1.5; } this.own = this.spot(b.x, b.z, n.y); this.own.in.gain.value = 0; this.own.send.gain.value = 0.3; this.ownType = type; this.ownNext = t; } this.ownState.d = d;
    const o = this.own; o.x = b.x; o.z = b.z; o.until = G.time + 2; this.to(o.in.gain, (0.9 / (1 + Math.pow(d / (n.near * 0.3), 1.8))) * clamp((n.near - d) / (n.near * 0.25), 0, 1) * (own ? 1 : 0.4), 0.25); this.to(o.lp.frequency, shut ? lerp(1300, 380, clamp(d / 5, 0, 1)) * (own ? 1 : 0.6) : own ? 6500 : 700, 0.3); if (this.ownNext < t + 0.25) { this.ownNext = Math.max(this.ownNext, t + 0.03) + n.f(S, o.in, Math.max(this.ownNext, t + 0.03), b.p, this.ownState); this.ownState.k++; }
  }
  private key(p: PropInst, t: number, d: number): void { const S = this.S, sp = this.spot(p.x, p.z, 0.8), o = sp.in, f = S.r.pick([174.6, 196, 220, 261.6]); sp.lp.frequency.value = 4200; sp.send.gain.value = 0.9; o.gain.value = clamp(4 / (3 + d), 0.25, 0.6); S.noise(o, t + 0.03, { type: 'lowpass', f: 210, g: 0.14, d: 0.07 }); for (const [k, g, l] of [[1, 0.2, 4.2], [2.002, 0.11, 3], [3.006, 0.055, 2.1], [4.014, 0.03, 1.4], [5.03, 0.016, 0.9]]) S.tone(o, t + 0.05, { f: f * k, g, a: 0.004, d: l }); sp.until = this.G.time + 6; }

  update(dt: number, D: Director): void {
    if (!this.on) return; const G = this.G, s = G.cur.s!, c = this.ctx, t = c.currentTime, S = this.S; this.listen(); this.laps = D.laps;
    // --- the room itself
    this.boxed += (Math.max(G.lift.closed, 0.85 * G.rotor.closed, 0.8 * G.cloud.inside) - this.boxed) * Math.min(1, dt * (G.rotor.inside ? 11 : 3.5)); this.held += ((G.rain.bound && G.rain.inside && G.rain.rate === 0 ? 1 : 0) - this.held) * Math.min(1, dt * (G.rain.rate ? 7 : 4)); this.quiet += ((s.fMat[G.cell] === M.snow ? 1 : 0) - this.quiet) * Math.min(1, dt * 1.4); this.to(this.calm.gain, (1 - 0.93 * this.held) * (1 - 0.72 * this.quiet), 0.05); const still = 1 - 0.72 * this.boxed, goal = TONE[G.roomBiome()] ?? TONE[0], tone = this.tone; for (let i = 0; i < 5; i++) tone[i] += (goal[i] - tone[i]) * Math.min(1, dt * 0.55); const T = tone.map((v) => v * still); const light = Math.sqrt(clamp((G.cur.g!.b.cellLight[G.cell] ?? 0.2) * 1.4, 0, 1.4)), fl = G.flick < 0.5 ? 0.22 : 1; this.lit += (light - this.lit) * Math.min(1, dt * 1.2); const eye = G.sensor.inside ? 0.02 + 0.98 * G.sensor.me : 1; /* a lamp that is out does not hum, and whatever blows and turns in there has the same switch */ this.awake += (eye - this.awake) * Math.min(1, dt * (eye > this.awake ? 2.2 : 0.9)); const run = 0.2 + 0.8 * this.awake;
    this.to(this.hum.gain, 0.1 * T[0] * (0.35 + 0.8 * this.lit) * fl * eye, fl < 1 ? 0.006 : 0.03); this.to(this.hiss.gain, 0.014 * T[0] * (0.3 + 0.8 * this.lit) * fl * eye, 0.02); if (fl < 1 !== this.dim) { this.dim = fl < 1; S.noise(this.near, t, { f: 3400, q: 2, g: 0.02 * T[0], d: 0.012 }); }
    const slow = Math.sin(G.time * 0.21) * 0.5 + Math.sin(G.time * 0.083 + 1) * 0.5; this.to(this.beds[0].g.gain, 0.1 * T[1] * (1 + slow * 0.2) * run, run < 1 ? 0.3 : 1.5); this.to(this.beds[1].g.gain, 0.2 * T[2] * (0.6 + 0.4 * Math.sin(G.time * 0.7) * Math.sin(G.time * 0.31)) * (s.tags.water != null ? 1 : 0.35), 0.8); this.to(this.beds[1].f.frequency, 620 + 240 * Math.sin(G.time * 0.43), 0.5); this.to(this.beds[2].g.gain, 0.3 * T[3] * (0.75 + 0.25 * Math.sin(G.time * 2.6)) * run, 0.4); this.to(this.fridge.gain, 0.03 * T[4] * (Math.sin(G.time * 0.09) > -0.35 ? 1 : 0), 1.2);
    const day = G.W.today, eve = !!day?.[2] && day[0] > 17 && day[0] < 27, b0 = G.roomBiome(); /* a few days a year there is music in the next room, wherever that is */ this.music += ((G.lift.inside ? 0.8 : Math.max(MUSIC[b0] ?? 0, eve && ![STREET, NIGHT, UTILITY, CINEMA].includes(b0) ? 0.1 : 0)) - this.music) * Math.min(1, dt * 0.3); if (this.music > 0.01) { this.to(this.tune.gain, 0.34 * (G.lift.inside ? 0.8 : still) * this.music * (0.8 + 0.2 * Math.sin(G.time * 0.13)), 0.6); if (this.nextBar < t + 0.4) { if (this.nextBar < t - 1) this.nextBar = t + 0.2; this.nextBar += eve ? S.carol(this.tune, this.nextBar, this.bar++, 0.5, G.cur.spec.field ? 1.25 : 1.08) : S.muzak(this.tune, this.nextBar, this.bar++, 0.5, G.cur.spec.field ? 1.25 : 1.06); if (S.r.chance(0.035)) { this.nextBar += S.r.range(1.5, 5); this.bar = 0; } } }
    // --- the film. Through a wall only the lower half of it can be heard
    const kind = G.room()?.hall?.kind, on = G.roomBiome() !== CINEMA ? 0 : s.tags.film && (kind === 'screen' || kind === 'stalls') ? 1 : 0.26; this.show += (on - this.show) * Math.min(1, dt * 0.55);
    if (this.show > 0.01) {
      this.to(this.film.gain, 1.5 * still * Math.min(1, this.show * 2.4), 0.5); this.to(this.wall.frequency, 230 * Math.pow(17, clamp((this.show - 0.26) / 0.74, 0, 1)), 0.5); const [i, e] = reel(G.time);
      if (i !== this.part || !this.take) { this.cut(); this.part = i; this.take = c.createGain(); this.take.connect(this.film); this.nextLine = 0; this.line = 0; } if (this.nextLine < t + 0.15) { const q = Math.max(this.nextLine, t + 0.03); this.nextLine = q + SCORE[i](S, this.take, q, e + q - t, this.line++); }
    } else if (this.take) { this.to(this.film.gain, 0, 0.3); this.cut(); }
    // --- on a train: wheels, and what the tunnel makes of them. Where the tunnel is wider for a moment, one hears that as well
    this.ride += ((s.tags.train ? 1 : 0) - this.ride) * Math.min(1, dt * 0.5); const roll = this.ride > 0.01 ? this.ride : 0, wide = (G.time * RUSH) % 614.4 < 62; this.to(this.beds[3].g.gain, 0.42 * still * roll * (wide ? 0.5 : 1) * (0.88 + 0.12 * Math.sin(G.time * 0.9)), 0.13); this.to(this.beds[3].f.frequency, wide ? 720 : 230, 0.13);
    const joint = Math.floor((G.time * RUSH) / 9.6); if (joint !== this.joint) { this.joint = joint; if (roll) for (const e of [0, 0.15]) { S.noise(this.near, t + 0.03 + e, { type: 'lowpass', f: 170, q: 1.2, g: 0.2 * roll, d: 0.1 }); S.noise(this.near, t + 0.03 + e, { f: 950, q: 1.3, g: 0.02 * roll, d: 0.03 }); } }
    // --- one bird. It always says the same thing, always from over there, and exactly as often
    const sky = s.cMat[G.cell], out = isSky(sky) ? (isDay(sky) ? 1 : -1) : 0; this.day += (out - this.day) * Math.min(1, dt * 0.4); if ((this.nextBird -= dt) <= 0) { this.nextBird = this.day < 0 ? 2.45 : 7.4; if (Math.abs(this.day) > 0.05) this.bird(this.day); }
    // --- how it answers
    const R = s.rooms.find((q) => q.id === s.room[G.cell]), V = R ? Math.sqrt(R.area) * 0.55 + (s.ceilH[G.cell] - s.floorH[G.cell]) / 100 : 4, hard = s.fMat[G.cell] === M.snow ? HARD.snow : HARD[this.floor()] ?? 0.5, rt = clamp((V / 7) * (0.18 + 1.5 * hard), 0, 1.6), w = [clamp(1 - rt * 1.7, 0, 1), clamp(1 - Math.abs(rt - 0.62) * 1.9, 0, 1), clamp((rt - 0.55) * 1.4, 0, 1)]; this.rooms.forEach((g, i) => this.to(g.gain, w[i] * [0.3, 0.36, 0.5][i] * (0.5 + hard * 0.8), 1.1));
    this.hoist(t); this.wash(t); this.court(t); this.shore(t); this.mill(t); this.gone(t); this.pour(t); this.shaken(t); this.overhead(t); this.muffled(t); this.relays(t); this.locked(t);
    // --- the one in the mirror, once it walks by itself
    const its = G.double.steps; if (its.n !== this.pace) { this.pace = its.n; if (its.n) { const sp = this.spot(its.x, its.z, 0.1); sp.lp.frequency.value = 1500; sp.send.gain.value = 0.7; sp.in.gain.value = clamp(2.2 / (1 + Math.hypot(its.x - G.P.x, its.z - G.P.z) * 0.4), 0.2, 0.9); S.step(sp.in, t + 0.01, this.floor(), 0.6); sp.until = G.time + 2; } }
    // --- second set of footsteps
    for (const e of this.echo) if (G.time >= e.t && e.size) { e.t = Infinity; const n = G.nested; if (n) this.scaled(e.size, n, e.v); }
    for (const e of this.echo) if (G.time >= e.t && e.t < Infinity) { const back = G.cur.spec.loop ? 7.5 : -2.5, q = e.film ? this.path : null, sp = q ? this.spot(q.x, q.z, 2) : this.spot(G.P.x - Math.sin(G.P.yaw) * back, G.P.z + Math.cos(G.P.yaw) * back, 0.1); sp.lp.frequency.value = 2600; sp.in.gain.value = 0.7; S.step(sp.in, t, e.kind, e.v); sp.until = G.time + 1.5; e.t = Infinity; } this.echo = this.echo.filter((e) => e.t < Infinity);
    if (this.laps > 2 && this.walked && G.time - this.lastStep > 0.62 && G.P.speed < 0.2) { this.walked = 0; this.echo.push({ t: G.time + 0.05, kind: this.floor(), v: 0.5 }, { t: G.time + 0.72, kind: this.floor(), v: 0.4 }); } // it takes two more than you did
    // --- the landmark
    if ((this.pathT -= dt) <= 0) { this.pathT = 0.25; this.trace(); } const at = G.cur.spec.attractor, id = at && at.rev < 1000 ? at.id : null, mark = id ? D.marks.get(id) : null; if (this.hush && this.hush === id && mark && mark.sight > G.time - 0.3) this.hush = null; this.heard += dt;
    if (this.voice && (this.voice.id !== id || this.voice.place !== G.cur.id)) { if (this.voice.id === id) this.voice.place = G.cur.id; else { this.to(this.voice.spot.in.gain, 0, 0.9); this.going.push({ v: this.voice, at: G.time + 5 }); this.voice = null; } }
    if (!this.voice && id && this.path && VOICES[id]) { const sp = this.spot(this.path.x, this.path.z); sp.in.gain.value = 0; this.voice = { id, place: G.cur.id, spot: sp, next: 0.4, k: 0, level: 0, bed: [], rev: at!.rev }; }
    if (this.voice) {
      const v = this.voice, p = this.path; let want = 0; if (p) { v.spot.x = p.x; v.spot.z = p.z; this.aim(v.spot, p.x, p.z); want = (1 / (1 + Math.pow(p.d / 4.2, 1.7))) * (p.los ? 1 : 0.62); this.to(v.spot.lp.frequency, p.los ? 7000 : lerp(2600, 500, clamp(p.d / 20, 0, 1)), 0.4); this.to(v.spot.send.gain, clamp(0.25 + p.d * 0.05, 0, 1), 0.5); } const quiet = this.hush === id; if (quiet) want *= clamp((this.heard - lerp(9, 1, D.cursor)) / 9, 0, 1) * lerp(0.25, 1, D.cursor); v.level = want; this.to(v.spot.in.gain, want, quiet ? 1.8 : 0.35);
      if ((v.next -= dt) <= 0) v.next = VOICES[id!](S, v.spot.in, t + 0.03, v, { near: p?.d ?? 99, los: !!p?.los, rev: at!.rev, still: G.P.speed < 0.2 });
    }
    this.going = this.going.filter((g) => { if (G.time < g.at) return true; g.v.spot.drop(); this.spots.delete(g.v.spot); return false; });
    // --- a camera that is running. It does not matter whether there is a film in it
    if ((this.camT -= dt) <= 0) {
      this.camT = 0.5; let b: { x: number; z: number; y: number } | null = null, bd = 8; for (const p of s.props) if (p.type === 'filmcamera' && p.p.on === 1) { const d = Math.hypot(p.x - G.P.x, p.z - G.P.z); if (d < bd) { bd = d; b = p; } }
      if (b) { if (!this.cam || !this.spots.has(this.cam)) { this.cam = this.spot(b.x, b.z, 1.5); this.cam.lp.frequency.value = 5200; this.cam.send.gain.value = 0.2; } const sp = this.cam; sp.x = b.x; sp.z = b.z; sp.until = G.time + 1.6; this.to(sp.in.gain, 0.75, 0.3); S.tone(sp.in, t + 0.02, { type: 'sawtooth', f: 24, g: 0.07, a: 0.16, d: 0.95 }); S.noise(sp.in, t + 0.02, { f: 2700, q: 1.2, g: 0.016, a: 0.16, d: 0.95 }); }
    }
    // --- what has been made from a description
    if ((this.ownT -= dt) <= 0) { this.ownT = 0.2; this.things(t); }
    // --- somebody has come in, and tries to be quiet
    // --- whoever is on the other side: of the glass, of the door, of the line
    this.doors(t); this.downstairs(t); if (G.across.heard.length) for (const e of G.across.heard.splice(0)) {
      if (e.k === 'breath' || e.k === 'hang') { const o = this.wire?.o; if (!o) continue; if (e.k === 'breath') { S.noise(o, t + 0.02, { f: 900, f2: 1700, q: 1.1, g: 0.033, a: 0.7, d: 0.35 }); S.noise(o, t + 1.35, { f: 1500, f2: 720, q: 0.9, g: 0.042, a: 0.3, d: 1.2 }); } else { S.noise(o, t + 0.02, { f: 1400, q: 1.5, g: 0.13, a: 0.001, d: 0.03 }); S.noise(o, t + 0.07, { f: 700, q: 1.2, g: 0.17, a: 0.001, d: 0.05 }); S.noise(o, t + 0.19, { f: 1900, q: 2, g: 0.07, a: 0.001, d: 0.02 }); this.wire!.next = t + 1.5; } continue; }
      const sp = this.spot(e.x, e.z, e.y), o = sp.in, d = Math.hypot(e.x - G.P.x, e.z - G.P.z); o.gain.value = clamp(1.4 / (1 + d * 0.45), 0.1, 0.62) * e.v; sp.send.gain.value = 0.3; sp.until = G.time + 2.5;
      if (e.k === 'rew') { sp.lp.frequency.value = 3400; S.noise(o, t + 0.01, { f: 900, f2: 2500, q: 2.6, g: 0.085, a: 0.16, d: 1 }); S.tone(o, t + 0.01, { type: 'sawtooth', f: 88, f2: 205, g: 0.028, a: 0.2, d: 0.95 }); } else if (e.k === 'snow') { sp.lp.frequency.value = 6000; S.noise(o, t + 0.01, { type: 'highpass', f: 1500, g: 0.075, a: 0.004, d: 0.85 }); }
      else if (e.k === 'cut') { sp.lp.frequency.value = 4200; S.noise(o, t + 0.01, { f: 2600, q: 2, g: 0.17, a: 0.0006, d: 0.01 }); S.noise(o, t + 0.019, { f: 850, q: 1.4, g: 0.15, a: 0.0006, d: 0.022 }); }
      else if (e.k === 'step') { sp.lp.frequency.value = 640; S.step(o, t + 0.01, this.floor(), 0.9); } else if (e.k === 'hand') { sp.lp.frequency.value = 2400; S.noise(o, t + 0.01, { type: 'lowpass', f: 240, q: 1, g: 0.17, a: 0.014, d: 0.12 }); S.tone(o, t + 0.01, { f: 176, f2: 150, g: 0.06, a: 0.01, d: 0.16 }); S.noise(o, t + 0.05, { f: 1250, q: 5, g: 0.02, a: 0.02, d: 0.09 }); }
      else { sp.lp.frequency.value = 1500; S.noise(o, t + 0.01, { f: 2100, q: 1.6, g: 0.4, a: 0.0006, d: 0.012 }); S.noise(o, t + 0.022, { f: 720, q: 1.3, g: 0.45, a: 0.0006, d: 0.03 }); }
    } this.phone(t);
    const nu = G.others.came; if (nu.n !== this.came) { this.came = nu.n; if (nu.n) { const sp = this.spot(nu.x, nu.z, 1), o = sp.in; sp.lp.frequency.value = 4200; sp.send.gain.value = 0.45; o.gain.value = 0.9; const k = this.floor(); for (let i = 0; i < 2 + (nu.n & 1); i++) S.step(o, t + 0.05 + i * 0.52, k, 0.5 - i * 0.1); if (nu.n % 3 === 2) for (let i = 0; i < 2; i++) { const q = t + 1.7 + i * 0.34; S.noise(o, q, { f: 640, q: 1.1, g: 0.42 - i * 0.12, a: 0.012, d: 0.13 }); S.noise(o, q, { type: 'lowpass', f: 1500, q: 0.7, g: 0.2, a: 0.006, d: 0.08 }); S.tone(o, q, { type: 'sawtooth', f: 128, f2: 96, g: 0.05, a: 0.012, d: 0.11 }); } sp.until = G.time + 4; } }
    if (G.others.glass) { if ((this.tap -= dt) <= 0) { this.tap = S.r.range(8, 19); const l = G.others.list.filter((q) => q.who === 'crowd' && (q.off ?? 0) > 1); if (l.length > 3) { const q = l[S.r.int(4)], sp = this.spot(q.x, q.z, 1.4); sp.lp.frequency.value = 1500; sp.send.gain.value = 0.25; sp.in.gain.value = 0.9; for (let i = 0; i < 2 + S.r.int(2); i++) { S.tone(sp.in, t + 0.05 + i * 0.21, { f: 310, f2: 240, g: 0.16, a: 0.001, d: 0.09 }); S.noise(sp.in, t + 0.05 + i * 0.21, { f: 1250, q: 1.6, g: 0.2, a: 0.001, d: 0.03 }); } sp.until = G.time + 3; } } } else this.tap = 9; // although it says that one should not
    // --- somewhere else in the building
    if ((this.nextFar -= dt) <= 0) { this.nextFar = S.r.range(22, 65); this.far(); } for (const sp of this.spots) { if (sp.until < G.time) { sp.drop(); this.spots.delete(sp); } else if (sp !== this.voice?.spot) this.aim(sp, sp.x, sp.z); }
  }
  private wave = -1;
  /** one wave after the other, exactly when they can be seen. From the next room it is only a rumbling, and it could be anything */
  private shore(t: number): void {
    const G = this.G, S = this.S, s = G.cur.s!; for (const e of G.hut.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y), d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 3; sp.in.gain.value = clamp(1.4 / (1 + d * 0.28), 0.12, 0.8); sp.lp.frequency.value = 1900; sp.send.gain.value = 0.25; if (e.k === 'step') S.step(sp.in, t + 0.01, 'wood', 0.7); else for (let i = 0; i < 3; i++) S.knock(sp.in, t + 0.02 + i * 0.36, 0.2); }
    for (const e of G.soles.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y + 0.05), d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 2; sp.in.gain.value = clamp(1.5 / (1 + d * 0.3), 0.15, 0.9); sp.lp.frequency.value = 3800; sp.send.gain.value = 0.2; S.step(sp.in, t + 0.01, 'sand', e.k * 1.3); }
    const n = Math.floor(G.time / WAVE + 0.2); if (n === this.wave) return; this.wave = n; const R = s.rooms.find((q) => q.hall?.kind === 'beach'); if (!R) return; // the crest breaks a little before the water comes up
    const x = clamp(G.P.x, (R.x0 + 0.5) * CELL, (R.x1 + 0.5) * CELL), z = clamp(G.P.z, (R.z0 + 0.5) * CELL, (R.z1 + 0.5) * CELL), out = s.tile ? 0 : Math.hypot(x - G.P.x, z - G.P.z), inside = s.room[G.cell] === R.id; if (out > 22) return; const e = G.soles.sea(x, z); if (!e) return; const k = 0.6 + 0.5 * reach(n);
    for (const i of [-1, 0, 1]) {
      const sp = this.spot(x - e[1] * e[0] + e[2] * i * 8, z - e[2] * e[0] - e[1] * i * 8, G.P.y), o = sp.in, a = t + 0.02 + Math.abs(i) * 0.24 + S.r.range(0, 0.12), g = k * (i ? 0.55 : 1), far = Math.abs(e[0]); sp.until = G.time + 8; o.gain.value = clamp(1.5 / (1 + far * 0.09), 0.3, 1) / (1 + out * 0.3) * (inside ? 1 : 0.6); sp.lp.frequency.value = inside ? 7000 : 520; sp.send.gain.value = inside ? 0.45 : 0.25;
      S.noise(o, a, { type: 'lowpass', f: 380, q: 0.6, g: 0.2 * g, a: 0.4, d: 1.3 }); S.noise(o, a + 0.25, { f: 620, f2: 1400, q: 0.5, g: 0.085 * g, a: 0.75, d: 1.5 }); S.noise(o, a + 1.3, { f: 1800, f2: 2900, q: 0.5, g: 0.036 * g, a: 0.8, d: 1.4 }); S.noise(o, a + 3.0, { f: 2900, f2: 1300, q: 0.6, g: 0.022 * g, a: 0.7, d: 1.9 });
    }
  }
  /** the room itself goes through this. Where nothing moves there is nothing to be heard */ private calm: GainNode; private held = 0; /** and where there is snow, hardly anything */ private quiet = 0;
  private wet: { all: GainNode; hush: { g: GainNode; f: BiquadFilterNode }; body: { g: GainNode; f: BiquadFilterNode }; lp: BiquadFilterNode; ears: StereoPannerNode[] } | null = null; private wetK = 0; private wetGoal = [0, 700]; private wetT = 0; private wetAt = 0; private nextDrop = 0; private cloth = 0; private high = 3.9; private red: Spot | null = null;
  /**
   * Rain, on a floor, indoors. What one hears is what is landing at this moment: when it hangs in the air there is nothing, and when all of it comes down at once it is one single sound. On its way back up it sounds the way it looks.
   */
  private pour(t: number): void {
    const G = this.G, S = this.S, P = G.P, s = G.cur.s!, W = G.rain, b = G.cur.g!.b.rain, T = G.time, r = S.r, c = this.ctx;
    for (const e of W.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y + 0.05), d = Math.hypot(e.x - P.x, e.z - P.z); sp.until = T + 2; sp.in.gain.value = clamp(1.5 / (1 + d * 0.28), 0.15, 0.95); sp.lp.frequency.value = 4200; sp.send.gain.value = 0.35; S.step(sp.in, t + 0.01, 'wet', e.k); }
    if (T >= this.wetT || T < this.wetT - 1) { // how far it is to where it rains, on foot, and how much of it there is
      this.wetT = T + 0.25; let k = 0, f = 600; this.cloth = 0; if (b) {
        const D = new Map([[G.cell, 0]]), q = [G.cell]; let end = -1; for (let i = 0; i < q.length && end < 0; i++) { const a = q[i], x = a % s.w, z = (a / s.w) | 0, d = D.get(a)!; if (W.on((x + 0.5) * CELL, (z + 0.5) * CELL)) { end = a; break; } if (d > 15) break; for (let j = 0; j < 4; j++) { const X = x + DX[j], Z = z + DZ[j], n = Z * s.w + X; if (!isOpen(s, X, Z) || D.has(n) || getEdge(s, x, z, j) === E_WALL) continue; D.set(n, d + 1); q.push(n); } }
        if (end >= 0) { const d = D.get(end)! * CELL, x = ((end % s.w) + 0.5) * CELL, z = (((end / s.w) | 0) + 0.5) * CELL, los = d < 1 || clear(G.cur, [P.x, P.eye, P.z], [x, P.eye, z]), n = s.tile ? 400 : b.y.length / 17; this.high = clamp((s.ceilH[end] - s.floorH[end]) / 100, 2, 6); k = clamp(Math.sqrt(n / 60), 0.3, 1) * (los ? 1 : 0.6) / (1 + d * 0.13); f = los ? 9000 / (1 + d * 0.22) : 1500 / (1 + d * 0.12); }
        for (const p of s.props) if (p.type === 'brolly' && !p.p.go) this.cloth = Math.max(this.cloth, clamp(1.3 - Math.hypot(p.x - P.x, p.z - P.z) / 1.3, 0, 0.8));
      } this.wetGoal = [k, f];
    }
    const dt = clamp(T - this.wetAt, 0, 0.1); this.wetAt = T; this.wetK += (this.wetGoal[0] - this.wetK) * Math.min(1, dt * 3.5); if (this.wetK < 0.004) { if (this.wet) this.to(this.wet.all.gain, 0, 0.05); return; }
    if (!this.wet) { const all = c.createGain(), lp = c.createBiquadFilter(), send = c.createGain(); all.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = this.wetGoal[1]; send.gain.value = 0.13; all.connect(lp); lp.connect(this.out); lp.connect(send).connect(this.verb); this.wet = { all, lp, hush: S.loop(all, S.white, 'bandpass', 5200, 0.45, 0.94), body: S.loop(all, S.brown, 'bandpass', 1050, 0.5, 1.3), ears: [-0.75, -0.25, 0.3, 0.8].map((v) => { const p = c.createStereoPanner(); p.pan.value = v; p.connect(all); return p; }) }; this.wet.hush.g.gain.value = 0.02; this.wet.body.g.gain.value = 0.2; }
    const w = this.wet, l = W.loud(this.high), back = W.rate < 0, v = 0.66 * this.wetK * Math.pow(l, 0.68) * (1 - 0.72 * this.boxed); this.to(w.all.gain, v, l > 0 ? 0.007 : 0.02); this.to(w.lp.frequency, this.wetGoal[1], 0.3); this.to(w.hush.f.frequency, back ? 7600 : 5200, 0.12); this.to(w.body.g.gain, back ? 0.07 : 0.2, 0.12);
    // and the ones that come down next to them
    if (l > 0 && this.wetGoal[1] > 2500) { this.nextDrop = Math.max(this.nextDrop, t); const often = 0.034 * Math.max(0.05, Math.min(1, 1 / (l * l * 0.7 + 0.3))); while (this.nextDrop < t + 0.035) { const q = this.nextDrop, o = w.ears[r.int(4)], g = r.range(0.25, 1) ** 2; if (r.next() < this.cloth) S.noise(o, q, { type: 'lowpass', f: r.range(420, 1100), q: 2, g: 0.13 * g, a: back ? 0.05 : 0.001, d: back ? 0.004 : 0.026 }); else if (r.chance(0.16)) S.tone(o, q, { f: r.range(800, 2100), f2: r.range(1600, 3000), g: 0.02 * g, a: back ? 0.03 : 0.002, d: back ? 0.004 : 0.026 }); else S.noise(o, q, { f: r.range(1300, 5400), q: 3.6, g: 0.075 * g, a: back ? 0.06 : 0.0008, d: back ? 0.003 : r.range(0.004, 0.015) }); this.nextDrop += -Math.log(1 - r.next() * 0.999) * often; } }
    // on the one that comes by, one hears it as well
    const u = W.who?.red ? W.who.w : null; if (u) { const d = Math.hypot(u.x - P.x, u.z - P.z); if (!this.red || !this.spots.has(this.red)) { this.red = this.spot(u.x, u.z, 2.1); this.red.in.gain.value = 0; this.red.lp.frequency.value = 2600; this.red.send.gain.value = 0.2; } const o = this.red; o.x = u.x; o.z = u.z; o.until = T + 1; this.to(o.in.gain, clamp(1.6 / (1 + d * 0.35), 0, 0.8) * Math.min(1.6, l), 0.02); if (l > 0) for (let i = 0; i < 2; i++) if (r.chance(dt * 9)) S.noise(o.in, t + r.next() * 0.03, { type: 'lowpass', f: r.range(380, 900), q: 2, g: r.range(0.06, 0.2), a: 0.001, d: 0.03 }); } else this.red = null;
  }
  /** it comes down, or somebody walks in it. There is no more to be heard of the one who does than of anybody else who walks in the snow */
  /** Lamps with an eye. The relay, the glass each time the tube catches, and a bit of a hum. When they go out: the relay again, and then the metal that gets cold */
  private relays(t: number): void {
    const G = this.G, S = this.S, P = G.P, l = G.sensor.heard.splice(0).map((e) => ({ ...e, d: Math.hypot(e.x - P.x, e.z - P.z) })).filter((e) => e.d < 50).sort((a, b) => a.d - b.d).slice(0, 5);
    l.forEach((e, n) => {
      const sp = this.spot(e.x, e.z, e.y), o = sp.in, q = t + 0.01 + n * 0.012; sp.until = G.time + 4; sp.lp.frequency.value = clamp(9500 / (1 + e.d * 0.08), 1500, 9500); sp.send.gain.value = 0.22 + Math.min(0.5, e.d * 0.02); o.gain.value = clamp(1.5 / (1 + e.d * 0.14), 0.08, 1) * e.v * (n ? 0.7 : 1);
      if (e.k === 'off') { S.noise(o, q, { f: 1300, q: 1.1, g: 0.09, a: 0.001, d: 0.012 }); S.tone(o, q, { f: 140, f2: 84, g: 0.1, a: 0.001, d: 0.035 }); if (n < 2) for (let i = 0, k = 0.7; i < 2; i++, k += S.r.range(0.5, 1.4)) S.tone(o, q + k + S.r.range(0, 0.5), { f: S.r.range(1900, 3300), g: 0.012, a: 0.001, d: 0.03 }); return; }
      S.noise(o, q, { f: 2300, q: 1.1, g: 0.13, a: 0.001, d: 0.011 }); S.tone(o, q, { f: 185, f2: 112, g: 0.12, a: 0.001, d: 0.03 }); if (n > 2) return;
      for (const [k, g] of [[0.004, 0.6], [0.15, 0.5], [0.33, 1]]) { const f = S.r.range(2700, 4100); S.tone(o, q + k, { f, g: 0.026 * g, a: 0.001, d: 0.07 }); S.tone(o, q + k, { f: f * 1.51, g: 0.012 * g, a: 0.001, d: 0.045 }); S.noise(o, q + k, { f: 5200, q: 1.6, g: 0.03 * g, a: 0.001, d: 0.008 }); }
      S.tone(o, q + 0.33, { type: 'sawtooth', f: 100, g: 0.016, a: 0.02, d: 0.5 });
    });
  }
  /** A door that somebody has pulled down behind them, and what can be heard through it. Never as loud as it would be */
  private locked(t: number): void {
    const G = this.G, S = this.S; for (const e of G.kept.heard.splice(0)) {
      const sp = this.spot(e.x, e.z, e.y), d = Math.hypot(e.x - G.P.x, e.z - G.P.z), o = sp.in, q = t + 0.015; sp.until = G.time + 3; o.gain.value = clamp(1.5 / (1 + d * 0.22), 0.12, 1) * (e.k === 'down' ? 0.6 : 1) /* it is meant to be noticed, not to frighten anybody */; sp.lp.frequency.value = e.k === 'down' ? 6500 : e.k === 'step' ? clamp(900 - e.off * 60, 380, 900) : e.k === 'switch' ? 900 : 2600; sp.send.gain.value = e.k === 'down' ? 0.45 : 0.3;
      if (e.k === 'down') rattle(S, o, q);
      else if (e.k === 'bolt') { S.noise(o, q, { f: 1700, f2: 2700, q: 1.6, g: 0.1, a: 0.03, d: 0.13 }); S.noise(o, q + 0.02, { f: 780, f2: 960, q: 3, g: 0.07, a: 0.03, d: 0.12 }); for (const [k, g] of [[0.15, 1], [0.185, 0.5]]) { S.noise(o, q + k, { f: 1900, q: 1.1, g: 0.17 * g, a: 0.001, d: 0.018 }); S.tone(o, q + k, { f: 330, f2: 205, g: 0.12 * g, a: 0.001, d: 0.045 }); } }
      else if (e.k === 'lock') { for (const [k, f, g] of [[0, 2500, 0.05], [0.13, 2050, 0.07], [0.38, 2900, 0.15], [0.402, 2300, 0.1]]) { S.noise(o, q + k, { f, q: 2, g, a: 0.0008, d: 0.013 }); S.tone(o, q + k, { f: f * 0.62, g: g * 0.35, a: 0.001, d: 0.04 }); } S.noise(o, q + 0.52, { f: 1500, q: 1.2, g: 0.05, a: 0.001, d: 0.03 }); }
      else if (e.k === 'step') S.step(o, q, 'grit', 0.55);
      else if (e.k === 'print') { // one line, and then it is torn off
        sp.lp.frequency.value = 7000; o.gain.value = 0.8; for (let i = 0, k = 0; i < 26; i++, k += i === 11 ? 0.075 : 0.0145) { S.tone(o, q + k, { f: 1320 + (i & 1) * 90, type: 'square', g: 0.016, a: 0.001, d: 0.008 }); S.noise(o, q + k, { f: 3100, q: 1.5, g: 0.03, a: 0.001, d: 0.007 }); }
        S.noise(o, q + 0.62, { f: 2300, f2: 5200, q: 0.8, g: 0.11, a: 0.03, d: 0.07 }); S.noise(o, q + 0.95, { f: 1500, f2: 900, q: 0.7, g: 0.035, a: 0.05, d: 0.12 });
      } else { S.noise(o, q, { f: 1100, q: 1, g: 0.2, a: 0.001, d: 0.016 }); S.tone(o, q, { f: 150, f2: 90, g: 0.16, a: 0.001, d: 0.045 }); }
    }
  }
  private muffled(t: number): void {
    const G = this.G, S = this.S; for (const e of G.snow.heard.splice(0)) {
      const sp = this.spot(e.x, e.z, e.y + 0.05), d = Math.hypot(e.x - G.P.x, e.z - G.P.z), o = sp.in; sp.until = G.time + 1.5; sp.lp.frequency.value = 5200; sp.send.gain.value = 0.3; o.gain.value = clamp(1.3 / (1 + d * 0.3), 0.1, 0.85) * e.v * (e.k === 'snow' || e.k === 'floor' ? 0.45 : 1); const q = t + 0.01;
      if (e.k === 'fall') { S.noise(o, q, { type: 'lowpass', f: 230, q: 0.9, g: 0.22, a: 0.014, d: 0.16 }); S.noise(o, q + 0.01, { f: 950, f2: 420, q: 0.5, g: 0.1, a: 0.02, d: 0.24 }); for (let i = 0; i < 4; i++) S.noise(o, q + 0.05 + S.r.next() * 0.2, { f: S.r.range(1200, 3000), q: 2.4, g: 0.03, a: 0.002, d: 0.02 }); }
      else if (e.k === 'brush') { S.noise(o, q, { f: 2100, f2: 3000, q: 0.7, g: 0.12, a: 0.035, d: 0.13 }); S.noise(o, q + 0.02, { type: 'lowpass', f: 420, g: 0.09, a: 0.03, d: 0.09 }); }
      else S.step(o, q, e.k === 'snow' ? 'snow' : 'grit', 0.95);
    }
  }
  /** somebody has shaken it, or nobody has */
  private shaken(t: number): void {
    const G = this.G, S = this.S; for (const e of G.pressure.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y), d = Math.hypot(e.x - G.P.x, e.z - G.P.z), o = sp.in, los = clear(G.cur, [G.P.x, G.P.eye, G.P.z], [e.x, e.y + 0.3, e.z]); sp.until = G.time + 9; o.gain.value = clamp(1.5 / (1 + d * 0.16), 0.2, 1) * e.k; sp.lp.frequency.value = los ? 3400 : 620; sp.send.gain.value = 0.7; thunder(S, o, t + 0.02, 1.9, 0.42); }
  }
  private crowd: Spot | null = null; private nextTalk = 0; private nextBreath = 0;
  /** the ones who lie on the ceiling, so to speak. They are twice as far away as it is, and talk quietly. Until they have all turned to whoever is looking */
  private overhead(t: number): void {
    const G = this.G, S = this.S, A = G.above, r = S.r, k = Math.max(A.loud, A.hush); if (k <= 0) { if (this.crowd) { this.to(this.crowd.in.gain, 0, 0.06); this.crowd.until = G.time + 1; this.crowd = null; } return; }
    if (!this.crowd || !this.spots.has(this.crowd)) { this.crowd = this.spot(G.P.x, G.P.z, 15); this.crowd.in.gain.value = 0; this.crowd.lp.frequency.value = 1500; this.crowd.send.gain.value = 0.9; this.nextTalk = this.nextBreath = t; } const sp = this.crowd, o = sp.in; sp.x = G.P.x - Math.sin(G.P.yaw) * 0.5; sp.z = G.P.z + Math.cos(G.P.yaw) * 0.5; sp.until = G.time + 2; this.to(o.gain, k, 0.06);
    if (A.loud > 0.01) for (let i = 0; i < 4 && this.nextTalk < t + 0.3; i++) { const q = Math.max(this.nextTalk, t + 0.02); let w = ''; for (let j = 2 + r.int(6); j > 0; j--) w += r.pick(['a', 'e', 'o', 'i', 'u', 'm', 'a', 'e']) + r.pick(['.', '.', ' ', '']); S.speak(o, q, w, r.pick([96, 108, 121, 134, 176, 198, 221]), r.range(0.038, 0.094), { rate: r.range(0.1, 0.15), breath: 0.25, fall: r.range(0.05, 0.3) }); if (r.chance(0.03)) for (const a of [0, 0.3]) S.noise(o, q + a, { f: 620, q: 0.8, g: 0.06, a: 0.004, d: 0.13 }); this.nextTalk = q + r.range(0.12, 0.42); }
    if (A.hush > 0.01 && this.nextBreath < t + 0.3) { const q = Math.max(this.nextBreath, t + 0.02); S.noise(o, q, { f: 700, f2: 1250, q: 0.8, g: 0.05, a: 1.5, d: 0.4 }); S.noise(o, q + 2.2, { f: 1050, f2: 420, q: 0.7, g: 0.07, a: 0.4, d: 2 }); this.nextBreath = q + 5; }
  }
  private brush: Spot | null = null; private nextBrush = 0;
  /** the door that goes round: brushes along its wall, a wing that comes to the edge of it, and somebody else in there */
  /** what somebody has let go of, and the seats they have got up from */
  private gone(t: number): void {
    const G = this.G, S = this.S, P = G.P, at = (x: number, z: number, y: number, v: number, lp: number, send: number, sec: number): AudioNode => { const sp = this.spot(x, z, y), d = Math.hypot(x - P.x, z - P.z); sp.until = G.time + sec; sp.in.gain.value = clamp(1.5 / (1 + d * 0.22), 0.1, 1) * v; sp.lp.frequency.value = lp / (1 + Math.max(0, d - 6) * 0.05); sp.send.gain.value = send; return sp.in; };
    for (const e of G.left.heard.splice(0)) {
      const v = e.v; if (e.k === 'step') { S.step(at(e.x, e.z, e.y + 0.05, 0.75 * v, 1300, 0.42, 1.5), t + 0.01, this.floor(), 0.9); continue; }
      if (e.k === 'chair') { const o = at(e.x, e.z, e.y, v, 4200, 0.2, 4); S.noise(o, t + 0.01, { f: 1150, f2: 520, q: 1.4, g: 0.045, a: 0.2, d: 1.9 }); S.noise(o, t + 0.01, { type: 'lowpass', f: 240, q: 0.8, g: 0.05, a: 0.15, d: 1.4 }); for (let i = 0; i < 3; i++) S.creak(o, t + 0.1 + i * (0.42 + i * 0.16), 0.017, 330 - i * 38); }
      else if (e.k === 'hinge') { const o = at(e.x, e.z, e.y, v, 2600, 0.36, 4); for (let i = 0; i < 3; i++) S.creak(o, t + 0.02 + i * 0.27, 0.028 + 0.009 * i, 148 + i * 9); S.noise(o, t + 0.02, { type: 'lowpass', f: 260, q: 0.6, g: 0.055, a: 0.5, d: 1.1 }); }
      else if (e.k === 'shut') { const o = at(e.x, e.z, e.y, v, 3000, 0.5, 3); S.noise(o, t + 0.01, { type: 'lowpass', f: 190, q: 0.9, g: 0.42, a: 0.003, d: 0.17 }); S.noise(o, t + 0.012, { f: 980, q: 1.6, g: 0.075, a: 0.001, d: 0.035 }); S.noise(o, t + 0.052, { f: 2500, q: 3.5, g: 0.09, a: 0.001, d: 0.02 }); S.noise(o, t + 0.082, { f: 1750, q: 3, g: 0.05, a: 0.001, d: 0.02 }); }
      else if (e.k === 'key') { const o = at(e.x, e.z, e.y, v, 4200, 0.2, 3); for (const [a, f, g] of [[0, 3100, 0.05], [0.11, 2600, 0.04], [0.31, 2200, 0.05], [0.52, 1500, 0.085]] as const) S.noise(o, t + 0.02 + a, { f, q: 4, g, a: 0.001, d: 0.022 }); S.noise(o, t + 0.55, { type: 'lowpass', f: 420, q: 1, g: 0.13, a: 0.001, d: 0.06 }); }
      else if (e.k === 'wow') { const o = at(e.x, e.z, e.y, 1, 7000, 0.26, 1.2), f = [1180, 560, 790][e.w]; for (const [m, g, d] of [[1, 0.05, 0.16], [2.63, 0.03, 0.1], [4.21, 0.014, 0.06]] as const) S.tone(o, t + 0.005, { f: f * m * (1 + S.r.range(-0.006, 0.006)), g: g * v, a: 0.004, d }); S.noise(o, t + 0.005, { f: f * 2.1, q: 1.1, g: 0.05 * v, a: 0.008, d: 0.045 }); }
      else if (e.k === 'lie') { const o = at(e.x, e.z, e.y, 1, 6000, 0.26, 2), f = [1180, 560, 790][e.w]; for (let i = 0; i < 12; i++) S.noise(o, t + i * 0.016, { f: f * 1.9, q: 1.2, g: 0.045 * (1 - i / 14), a: 0.001, d: 0.014 }); S.noise(o, t + 0.2, { type: 'lowpass', f: 480, q: 1, g: 0.12, a: 0.001, d: 0.05 }); S.tone(o, t + 0.2, { f, g: 0.018, a: 0.001, d: 0.1 }); }
      else if (e.k === 'bounce') { const o = at(e.x, e.z, e.y, Math.sqrt(v), 1500 + 2600 * v, 0.55, 2); S.tone(o, t + 0.005, { f: 98, f2: 66, g: 0.23, a: 0.002, d: 0.13 }); S.noise(o, t + 0.005, { f: 520, q: 0.9, g: 0.1, a: 0.001, d: 0.035 }); S.tone(o, t + 0.008, { f: 232, f2: 214, g: 0.036, a: 0.002, d: 0.14 }); }
      else if (e.k === 'sit') { const o = at(e.x, e.z, e.y, v, 5200, 0.2, 3); S.noise(o, t + 0.02, { f: 2600, f2: 1300, q: 0.9, g: 0.035, a: 0.09, d: 0.55 }); S.creak(o, t + 0.05, 0.016, 122); S.noise(o, t + 0.03, { type: 'lowpass', f: 300, q: 0.7, g: 0.1, a: 0.03, d: 0.22 }); }
      else if (e.k === 'rise') { const o = at(e.x, e.z, e.y, v, 5200, 0.2, 3); S.creak(o, t + 0.01, 0.016, 168); S.noise(o, t + 0.05, { f: 1300, f2: 2400, q: 0.9, g: 0.026, a: 0.16, d: 0.24 }); }
    }
    for (const e of G.swing.heard.splice(0)) {
      const v = e.v; if (e.k === 'step') { S.step(at(e.x, e.z, e.y + 0.05, 0.9 * v, 2400, 0.3, 1.5), t + 0.01, this.floor(), 0.9); continue; }
      if (e.k === 'push') { const o = at(e.x, e.z, e.y, v, 3200, 0.3, 2.5); S.noise(o, t + 0.005, { type: 'lowpass', f: 240, q: 1, g: 0.3, a: 0.003, d: 0.12 }); S.noise(o, t + 0.01, { f: 1300, q: 2.2, g: 0.04, a: 0.002, d: 0.05 }); S.creak(o, t + 0.05, 0.012, 186); }
      else { const o = at(e.x, e.z, e.y, 1, 2900, 0.36, 2.5), q = t + 0.005; S.noise(o, q, { type: 'lowpass', f: 210, q: 0.8, g: 0.2 * v, a: 0.03, d: 0.16 }); S.noise(o, q, { f: 760, q: 0.8, g: 0.055 * v, a: 0.022, d: 0.1 }); S.noise(o, q + 0.03, { type: 'lowpass', f: 420, q: 0.6, g: 0.07 * v, a: 0.08, d: 0.3 }); if (v < 0.75) S.creak(o, q + 0.1, 0.007 * (0.4 + v), 232); }
    }
    // Seats: those that are near one by one, and what is further away all together
    const l = G.seats.heard.splice(0), far = l.filter((e) => Math.hypot(e.x - P.x, e.z - P.z) > 6.5), hit = (o: AudioNode, q: number, up: boolean, g: number): void => { if (up) { S.noise(o, q, { type: 'lowpass', f: 230, q: 0.9, g: 0.24 * g, a: 0.002, d: 0.1 }); S.noise(o, q + 0.004, { f: 830, q: 1.3, g: 0.085 * g, a: 0.001, d: 0.04 }); S.noise(o, q + 0.05, { f: 1900, q: 3, g: 0.016 * g, a: 0.001, d: 0.02 }); } else { S.noise(o, q, { type: 'lowpass', f: 340, q: 0.7, g: 0.075 * g, a: 0.03, d: 0.16 }); S.creak(o, q + 0.02, 0.006 * g, 205); } };
    for (const e of l.filter((q) => !far.includes(q)).slice(0, 3)) hit(at(e.x, e.z, e.y, 1, 3600, 0.16, 1.5), t + 0.01 + S.r.next() * 0.03, e.up, S.r.range(0.7, 1.1)); if (far.length) { const o = at(far.reduce((a, e) => a + e.x, 0) / far.length, far.reduce((a, e) => a + e.z, 0) / far.length, far[0].y, 1, 2400, 0.3, 1.5); far.slice(0, 5).forEach((e) => hit(o, t + 0.01 + S.r.next() * 0.09, e.up, S.r.range(0.5, 0.9))); }
  }
  private mill(t: number): void {
    const G = this.G, S = this.S, R = G.rotor, m = G.cur.s!.rotor; for (const e of R.heard.splice(0)) {
      const sp = this.spot(e.x, e.z, e.y), o = sp.in, d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 2.5; o.gain.value = clamp(1.4 / (1 + d * 0.35), 0.1, 0.9) * e.v; sp.lp.frequency.value = 2600; sp.send.gain.value = R.inside ? 0.07 : 0.32;
      if (e.k === 'beat') { S.noise(o, t + 0.01, { type: 'lowpass', f: 165, q: 0.8, g: 0.3, a: 0.007, d: 0.14 }); S.noise(o, t + 0.012, { f: 820, q: 0.9, g: 0.055, a: 0.005, d: 0.07 }); S.noise(o, t + 0.04, { f: 2300, f2: 1500, q: 0.7, g: 0.02, a: 0.03, d: 0.16 }); }
      else if (e.k === 'rest') { S.noise(o, t + 0.01, { type: 'lowpass', f: 210, q: 0.8, g: 0.16, a: 0.012, d: 0.16 }); S.creak(o, t + 0.04, 0.012, 96); }
      else if (e.k === 'palm') { sp.lp.frequency.value = 1900; S.noise(o, t + 0.01 + (1 - e.v) * 0.5, { type: 'lowpass', f: 300, q: 1, g: 0.3, a: 0.002, d: 0.08 }); S.tone(o, t + 0.01 + (1 - e.v) * 0.5, { f: 138, f2: 116, g: 0.17, a: 0.002, d: 0.17 }); S.noise(o, t + 0.09, { f: 1700, q: 5, g: 0.022, a: 0.03, d: 0.1 }); }
      else { sp.lp.frequency.value = 1000; S.step(o, t + 0.01, 'soft', 1.1); }
    }
    if (!m || R.speed < 0.03) { if (this.brush) { this.to(this.brush.in.gain, 0, 0.12); this.brush.until = G.time + 1; this.brush = null; } return; }
    let o = this.brush; if (!o || !this.spots.has(o)) { o = this.brush = this.spot(m.x, m.z, G.P.y + 1.1); o.in.gain.value = 0; o.lp.frequency.value = 5600; o.send.gain.value = 0.16; this.nextBrush = 0; } o.x = m.x; o.z = m.z; o.until = G.time + 1.5; this.to(o.in.gain, clamp(1.25 / (1 + Math.hypot(m.x - G.P.x, m.z - G.P.z) * 0.3), 0.05, 0.9), 0.12);
    if (this.nextBrush < t + 0.1) { const q = Math.max(this.nextBrush, t + 0.02), v = Math.min(1.35, R.speed / 1.5); this.nextBrush = q + 0.15; S.noise(o.in, q, { f: 1300 + 1000 * v + S.r.range(-120, 120), q: 0.55, g: 0.05 * v * S.r.range(0.8, 1.15), a: 0.08, d: 0.2 }); S.noise(o.in, q, { type: 'lowpass', f: 150, q: 0.7, g: 0.1 * v, a: 0.08, d: 0.2 }); }
  }
  /** knocks, steps behind them, and steps on the other side of a door */
  private doors(t: number): void {
    const G = this.G, S = this.S; for (const e of G.wake.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y), d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 2.5; sp.in.gain.value = clamp(1.25 / (1 + d * 0.22), 0.14, 0.6); sp.lp.frequency.value = 5200; sp.send.gain.value = 0.5; if (e.k < 0) S.drip(sp.in, t + 0.01, S.r.range(0.2, 0.42)); else S.step(sp.in, t + 0.01, 'water', 0.8 * e.k); }
    for (const e of G.coat.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y + 0.1), d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 2.5; sp.in.gain.value = clamp(1.3 / (1 + d * 0.2), 0.12, 0.5); sp.lp.frequency.value = 2300; sp.send.gain.value = 0.55; S.step(sp.in, t + 0.01, this.floor(), 0.75); }
    for (const e of G.shade.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y + 0.1), d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 2; sp.in.gain.value = clamp(0.62 / (1 + d * 0.35), 0.08, 0.5); sp.lp.frequency.value = 2600; sp.send.gain.value = 0.3; S.step(sp.in, t + 0.01, this.floor(), 0.6); } for (const e of G.peep.heard.splice(0)) {
      const sp = this.spot(e.x, e.z, e.y), o = sp.in, d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 3;
      if (e.k === 'knock') { o.gain.value = clamp(1.7 / (1 + d * 0.3), 0.25, 1) * e.v; sp.lp.frequency.value = 3600; sp.send.gain.value = 0.4; for (let i = 0; i < 3; i++) S.knock(o, t + 0.02 + i * 0.29, 0.24 - i * 0.03); }
      else if (e.k === 'walk') { o.gain.value = clamp(0.95 / (1 + d * 0.35), 0.1, 0.55) * e.v; sp.lp.frequency.value = 2800; sp.send.gain.value = 0.35; S.step(o, t + 0.01, this.floor(), 0.75); }
      else { o.gain.value = 0.5 * e.v; sp.lp.frequency.value = 560; sp.send.gain.value = 0.12; S.step(o, t + 0.01, this.floor(), 0.8); }
    }
  }
  /** steps on their ceiling, somebody who knocks on their floor from below, and a sofa */
  private downstairs(t: number): void {
    const G = this.G, S = this.S; for (const e of G.below.heard.splice(0)) {
      const sp = this.spot(e.x, e.z, e.y), o = sp.in, d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 3; o.gain.value = clamp(1.3 / (1 + d * 0.3), 0.15, 0.9) * e.v * { over: 0.2, poke: 0.36, creak: 1.3, broom: 1.7 }[e.k];
      if (e.k === 'over') { sp.lp.frequency.value = 480; sp.send.gain.value = 0.18; S.step(o, t + 0.01, 'wood', 1); S.noise(o, t + 0.012, { type: 'lowpass', f: 95, q: 1, g: 0.2, a: 0.004, d: 0.16 }); }
      else if (e.k === 'poke') { sp.lp.frequency.value = 1900; sp.send.gain.value = 0.3; S.tone(o, t + 0.01, { f: 118, f2: 82, g: 0.42, a: 0.001, d: 0.13 }); S.tone(o, t + 0.01, { f: 268, f2: 232, g: 0.13, a: 0.001, d: 0.06 }); S.noise(o, t + 0.01, { f: 760, q: 1.3, g: 0.2, a: 0.0008, d: 0.03 }); S.noise(o, t + 0.05, { type: 'lowpass', f: 110, q: 1, g: 0.22, a: 0.01, d: 0.25 }); }
      else if (e.k === 'creak') { sp.lp.frequency.value = 900; sp.send.gain.value = 0.15; S.creak(o, t + 0.05, 0.045, 142); S.noise(o, t + 0.02, { type: 'lowpass', f: 260, q: 0.8, g: 0.1, a: 0.09, d: 0.4 }); }
      else { sp.lp.frequency.value = 1100; sp.send.gain.value = 0.2; S.tone(o, t + 0.01, { f: 540, f2: 505, g: 0.07, a: 0.001, d: 0.07 }); S.noise(o, t + 0.01, { f: 1350, q: 1.6, g: 0.07, a: 0.001, d: 0.03 }); S.tone(o, t + 0.13, { f: 470, f2: 450, g: 0.035, a: 0.001, d: 0.05 }); }
    }
  }
  /** how shut in they are, and when its motor wants to be heard again */ private boxed = 0; private nextHum = 0;
  /** the lift that goes: what one hears of it in there, and what one hears of it from outside */
  private hoist(t: number): void {
    const G = this.G, L = G.lift, S = this.S, q = Math.max(this.nextHum, t + 0.03); if (L.inside && this.nextHum < t + 0.25) { const v = L.speed; S.air(this.near, q, { f: 1700, q: 0.5, g: 0.0055 }, 0.8); if (v > 0.02) { S.hum(this.near, q, { type: 'triangle', f: 49, g: 0.075 * v }, 0.8); S.hum(this.near, q, { f: 98.7, g: 0.03 * v }, 0.8); S.air(this.near, q, { type: 'lowpass', f: 210, q: 0.7, g: 0.085 * v }, 0.8); } this.nextHum = q + 0.8; }
    for (const e of L.heard.splice(0)) {
      const sp = this.spot(e.x, e.z, e.y), o = sp.in, d = Math.hypot(e.x - G.P.x, e.z - G.P.z), n = (f: number, g: number, l: number, at = 0, w = 1.4): void => { S.noise(o, t + 0.01 + at, { f, q: w, g, a: 0.0008, d: l }); }; o.gain.value = clamp(1.5 / (1 + d * 0.4), 0.12, 0.8) * e.v; sp.lp.frequency.value = 5200; sp.send.gain.value = L.closed > 0.5 ? 0.08 : 0.35; sp.until = G.time + 4;
      if (e.k === 'press') { n(2300, 0.16, 0.009); n(900, 0.12, 0.02, 0.05); } else if (e.k === 'ding') { for (const [f, g, l] of [[1174, 0.1, 1.5], [2361, 0.032, 0.8], [3540, 0.012, 0.35]]) S.tone(o, t + 0.01, { f, g, a: 0.002, d: l }); }
      else if (e.k === 'slide') { S.noise(o, t + 0.01, { type: 'lowpass', f: 330, q: 0.8, g: 0.15, a: 0.25, d: 1.5 }); S.noise(o, t + 0.05, { f: 2600, f2: 1900, q: 1.2, g: 0.011, a: 0.3, d: 1.3 }); n(520, 0.12, 0.05); } else if (e.k === 'shut') { S.noise(o, t + 0.01, { type: 'lowpass', f: 190, q: 1, g: 0.3, a: 0.002, d: 0.14 }); n(1100, 0.07, 0.03); n(700, 0.05, 0.04, 0.09); }
      else if (e.k === 'jolt') { S.tone(o, t + 0.01, { f: 61, f2: 44, g: 0.2, a: 0.012, d: 0.32 }); n(420, 0.06, 0.07, 0.02); n(1500, 0.014, 0.05, 0.11); } else if (e.k === 'tick') n(3100, 0.05, 0.006); else if (e.k === 'step') { sp.lp.frequency.value = 1500; S.step(o, t + 0.01, this.floor(), 0.7); }
      else { sp.lp.frequency.value = 2300; S.speak(o, t + 0.45, S.r.pick(['e.a. o.a', 'o.e.a', 'a.e. u', 'i.o. e.a']), 176, 0.13, { rate: 0.17, fall: 0.12 }); }
    }
  }
  /** the machine for rooms: its motor, the water, and what falls down in it. If it is this room that is in there, one does not only hear it from over there */
  private tub: Spot | null = null; private nextWash = 0;
  private wash(t: number): void {
    const G = this.G, L = G.laundry, S = this.S; for (const e of L.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y), d = Math.hypot(e.x - G.P.x, e.z - G.P.z); sp.until = G.time + 3; sp.in.gain.value = clamp(1.5 / (1 + d * 0.34), 0.08, 0.85) * e.v; sp.lp.frequency.value = 2600; sp.send.gain.value = 0.4; fall(S, sp.in, t + 0.01, 0.55); if (e.own) { S.tone(this.near, t + 0.02, { f: 38, f2: 27, g: 0.3 * e.v, a: 0.012, d: 0.42 }); S.noise(this.near, t + 0.02, { type: 'lowpass', f: 120, q: 0.8, g: 0.2 * e.v, a: 0.01, d: 0.3 }); for (let i = 0; i < 7; i++) S.tone(this.near, t + 0.05 + i * 0.033, { f: S.r.range(1900, 3300), g: 0.01 * (1 - i / 8), a: 0.001, d: 0.05 }); } }
    if (!L.at) { this.tub = null; return; } if (L.speed < 0.02) return; let o = this.tub; if (!o || !this.spots.has(o)) { o = this.tub = this.spot(L.at[0], L.at[2], L.at[1]); o.lp.frequency.value = 3200; o.send.gain.value = 0.3; } const d = Math.hypot(L.at[0] - G.P.x, L.at[2] - G.P.z); o.until = G.time + 2.5; this.to(o.in.gain, clamp(1.3 / (1 + d * 0.4), 0.05, 0.8), 0.2);
    if (this.nextWash < t + 0.25) { const q = Math.max(this.nextWash, t + 0.03), v = L.speed; S.hum(o.in, q, { type: 'triangle', f: 49.4, g: 0.05 * v }, 0.8); S.hum(o.in, q, { f: 98.6, g: 0.022 * v }, 0.8); S.air(o.in, q, { type: 'lowpass', f: 250, q: 0.7, g: 0.08 * v }, 0.8); S.noise(o.in, q, { f: 430, f2: 860, q: 0.6, g: 0.05 * v, a: 0.35, d: 0.6 }); this.nextWash = q + 0.8; }
  }
  /** what comes in from the yard, somebody over there who switches the light off, and a chair that is moved although there is nobody */
  private yard: Spot | null = null; private airs = 0; private nextAir = 0; private drag: Spot | null = null; private nextDrag = 0;
  private court(t: number): void {
    const Y = this.G.yard, S = this.S, T = this.G.time; for (const e of Y.heard.splice(0)) { const sp = this.spot(e.x, e.z, e.y), o = sp.in; sp.until = T + 2; o.gain.value = 0.62 * e.v; sp.lp.frequency.value = 900 + 2100 * e.v; sp.send.gain.value = 0.55; S.noise(o, t + 0.01, { f: 2300, q: 2, g: 0.13, a: 0.0006, d: 0.011 }); S.noise(o, t + 0.021, { f: 800, q: 1.4, g: 0.19, a: 0.0006, d: 0.03 }); S.tone(o, t + 0.012, { f: 150, f2: 112, g: 0.12, a: 0.001, d: 0.06 }); }
    if (Y.win && Y.near > 0.02) {
      let o = this.yard; if (!o || !this.spots.has(o)) { o = this.yard = this.spot(Y.win[0], Y.win[2], Y.win[1]); o.in.gain.value = 0; o.lp.frequency.value = 1700; o.send.gain.value = 0.2; this.nextAir = 0; } o.x = Y.win[0]; o.z = Y.win[2]; o.until = T + 2.5; this.to(o.in.gain, Y.near, 0.4); if (this.nextAir < t + 0.25) { const q = Math.max(this.nextAir, t + 0.03); this.nextAir = q + outside(S, o.in, q, this.airs++, 1 - Y.hush); }
    } else if (this.yard) { this.to(this.yard.in.gain, 0, 0.35); this.yard.until = T + 1.5; this.yard = null; }
    if (Y.push > 0.04 && Y.at) { let o = this.drag; if (!o || !this.spots.has(o)) { o = this.drag = this.spot(Y.at[0], Y.at[2], Y.at[1]); o.lp.frequency.value = 1300; o.send.gain.value = 0.25; this.nextDrag = 0; } o.x = Y.at[0]; o.z = Y.at[2]; o.until = T + 1.5; if (this.nextDrag < t + 0.1) { const q = Math.max(this.nextDrag, t + 0.02), v = Y.push; S.noise(o.in, q, { type: 'lowpass', f: 210 + S.r.range(-30, 60), q: 0.9, g: 0.1 * v * S.r.range(0.6, 1.1), a: 0.09, d: 0.26 }); S.noise(o.in, q, { f: 620, q: 0.8, g: 0.022 * v * S.r.range(0.3, 1.2), a: 0.06, d: 0.2 }); if (S.r.chance(0.22)) S.creak(o.in, q, 0.022 * v, S.r.range(88, 130)); this.nextDrag = q + 0.19; } }
  }
  /** the next part begins, whatever they were just saying */
  private cut(): void { const o = this.take; if (!o) return; this.to(o.gain, 0, 0.012); setTimeout(() => o.disconnect(), 500); this.take = null; }
  private dim = false; /** what TONE says, but slowly: walking through a door is not a cut */ private tone = [...TONE[LOBBY]];
  far(which?: number): void {
    const S = this.S, r = S.r, G = this.G, a = r.next() * Math.PI * 2, d = r.range(9, 22), sp = this.spot(G.P.x + Math.sin(a) * d, G.P.z - Math.cos(a) * d, r.range(0.5, 3)), t = this.ctx.currentTime + 0.05, o = sp.in; sp.lp.frequency.value = r.range(480, 950); sp.send.gain.value = 0.9; o.gain.value = 1.5 * r.range(0.35, 0.8); let len = 3;
    switch (which ?? (this.day > 0.6 && r.chance(0.5) ? 11 : G.roomBiome() === AIRPORT && r.chance(0.55) ? 3 : G.roomBiome() === METRO && r.chance(0.72) ? r.pick([3, 12, 12, 13]) : G.roomBiome() === CINEMA && r.chance(0.5) ? r.pick([8, 14, 14]) : G.roomBiome() === STUDIO && r.chance(0.7) ? r.pick([15, 15, 16]) : G.roomBiome() === MUSEUM && r.chance(0.7) ? 17 : G.roomBiome() === WEATHER && r.chance(0.6) ? 18 : G.roomBiome() === STORAGE && r.chance(0.65) ? r.pick([19, 19, 20]) : r.int(11))) { // where people wait, somebody tells them for what
      case 0: case 1: S.thud(o, t, 0.55); break;
      case 2: for (let i = 0, n = r.irange(2, 4); i < n; i++) len = 3 + i * 3.4 + S.ring(o, t + i * 3.4, 0.05, i === n - 1 ? 0.7 : 1.6); break; // somebody picks up
      case 3: { S.chime(o, t, 660, 0.12); S.chime(o, t + 0.45, 523, 0.12); len = 5 + S.speak(o, t + 1.5, ['a.moe. i.ma.o u.e', 'o.a.mi. e.a. a.o.u', 'e.i.o. ma.a.e. o.i'][r.int(3)], 118, 0.28, { rate: 0.15 }); break; }
      case 4: for (let i = 0; i < 3; i++) S.knock(o, t + i * 0.42, 0.3); if (r.chance(0.5)) S.knock(o, t + 3.1, 0.3); len = 5; break;
      case 5: { let q = t; for (let i = 0; i < 26; i++) { S.noise(o, q, { f: r.range(300, 420), q: 9, g: 0.16, d: 0.035 }); q += r.range(0.018, 0.045); } break; } // a chair being moved
      case 6: { const n = r.irange(6, 11); for (let i = 0; i < n; i++) S.step(o, t + i * 0.56 + r.range(-0.02, 0.02), 'wood', 0.9); len = n * 0.56 + 1; break; } // it is not above you. there is no above
      case 7: { let q = 0; for (let i = 0, n = r.irange(1, 3); i < n; i++) q += S.bark(o, t + q, 0.5) + r.range(0.2, 0.9); len = q + 2; break; }
      case 8: S.speak(o, t, 'a.a.a.a.e.a.a', 175, 0.2, { rate: 0.09, breath: 0.2 }); S.speak(o, t + 0.05, 'e.a.a.a.a.a', 240, 0.14, { rate: 0.1, breath: 0.2 }); S.speak(o, t + 0.12, 'o.o.a.o.o.a', 130, 0.2, { rate: 0.11, breath: 0.2 }); break; // people being amused
      case 9: S.chime(o, t, 988, 0.09); S.noise(o, t + 0.9, { type: 'lowpass', f: 300, g: 0.3, a: 0.5, d: 1.4 }); len = 4; break; // a lift arrives
      case 11: { sp.lp.frequency.value = 900; const l = r.range(6, 11); for (const [f, g] of [[93, 0.034], [186.5, 0.02], [47, 0.018]]) S.tone(o, t, { type: 'sawtooth', f, f2: f * 1.012, g, a: 1.6, d: l }); S.noise(o, t, { f: 1300, q: 0.7, g: 0.02, a: 1.6, d: l }); len = l + 2; break; } // two gardens away somebody is mowing the carpet
      case 12: { sp.lp.frequency.value = 460; sp.send.gain.value = 0.7; const l = r.range(7, 11), n = Math.floor(l / 0.74); S.noise(o, t, { type: 'lowpass', f: 115, f2: 200, g: 0.55, a: l * 0.45, d: l * 0.55 }); S.tone(o, t, { type: 'sawtooth', f: 47, f2: 41, g: 0.08, a: l * 0.45, d: l * 0.55 }); for (let i = 0; i < n; i++) for (const e of [0, 0.15]) S.noise(o, t + i * 0.74 + e, { type: 'lowpass', f: 230, q: 1.2, g: 0.4 * Math.sin(((i + 0.5) / n) * Math.PI), d: 0.1 }); len = l + 1; break; } // one goes by, behind the wall. It is never this wall
      case 13: { sp.lp.frequency.value = 2900; for (const [f, g] of [[2350, 0.016], [2371, 0.014], [3530, 0.006]]) S.tone(o, t, { f, f2: f * 0.93, g, a: 0.9, d: 2.7 }); S.noise(o, t + 3.8, { type: 'highpass', f: 2300, g: 0.06, a: 0.02, d: 1 }); len = 6; break; } // it stops. Nobody gets out
      case 14: { sp.lp.frequency.value = 1500; const l = r.range(4, 7); for (let i = 0, n = Math.floor(l * 26); i < n; i++) { const q = r.next() * l; S.noise(o, t + q, { f: r.range(900, 1900), q: 1.4, g: 0.17 * Math.sin((q / l) * Math.PI), d: 0.035 }); } len = l + 1; break; } // either it was good, or it is over
      case 15: { sp.lp.frequency.value = 1700; let q = 0; for (let i = 0, n = r.irange(2, 4); i < n; i++) { const m = r.irange(3, 6); for (let k = 0; k < m; k++) { S.noise(o, t + q, { f: 760 + k * 40, q: 2.4, g: 0.42 * (0.7 + 0.3 * (k / m)), a: 0.001, d: 0.045 }); S.tone(o, t + q, { f: 196 + k * 7, f2: 150, g: 0.14, a: 0.001, d: 0.07 }); q += r.range(0.27, 0.33); } q += r.range(0.7, 1.5); } len = q + 1; break; } // somebody is putting up another wall
      case 16: { sp.lp.frequency.value = 2300; S.tone(o, t, { type: 'square', f: 420, g: 0.035, a: 0.01, d: 1.5 }); S.tone(o, t, { type: 'square', f: 424, g: 0.03, a: 0.01, d: 1.5 }); const q = 2.2 + S.speak(o, t + 2.2, ['a.i.e. e.e', 'o.u.i. e', 'i.e.e. o.a'][r.int(3)], 128, 0.3, { rate: 0.13 }); S.noise(o, t + q + 1.1, { type: 'highpass', f: 1500, g: 0.4, a: 0.001, d: 0.035 }); S.noise(o, t + q + 1.1, { f: 900, q: 1.5, g: 0.35, a: 0.001, d: 0.05 }); len = q + 3; break; } // quiet, please. And then it begins, somewhere
      case 17: { sp.lp.frequency.value = 2400; let q = 0; for (let i = 0, n = r.irange(2, 4); i < n; i++) { const m = r.irange(3, 7); for (let k = 0; k < m; k++) { S.step(o, t + q, 'wood', 0.75 - (k === m - 1 ? 0.25 : 0)); q += r.range(0.6, 0.72); } q += r.range(1.6, 3.6); } if (r.chance(0.4)) for (let i = 0; i < 2; i++) S.noise(o, t + q - 1 + i * 0.33, { f: 620, q: 1.1, g: 0.5 - i * 0.15, a: 0.012, d: 0.13 }); len = q + 1; break; } // somebody goes from one picture to the next. They stop for as long as one should
      case 18: { sp.lp.frequency.value = 420; sp.send.gain.value = 0.95; const n = 1 + r.int(2); for (let i = 0; i < n; i++) thunder(S, o, t + i * r.range(3.4, 5), r.range(1.2, 2.6), 0.24); len = n * 5 + 2; break; } // it is not outside
      case 19: { sp.lp.frequency.value = 1100; sp.send.gain.value = 1; rattle(S, o, t); if (r.chance(0.6)) for (const [k, g] of [[1.4, 0.2], [1.435, 0.1]]) { S.noise(o, t + k, { f: 1500, q: 1.1, g, a: 0.001, d: 0.02 }); S.tone(o, t + k, { f: 330, f2: 205, g: g * 0.7, a: 0.001, d: 0.045 }); } len = 3.5; break; } // something else has been put away
      case 20: { sp.lp.frequency.value = 900; const n = r.irange(7, 12); S.air(o, t, { type: 'lowpass', f: 210, q: 0.8, g: 0.24 }, n * 0.55); for (let i = 0; i < n; i++) { const q = t + 0.2 + i * 0.55 + r.range(-0.03, 0.03), g = 0.05 * Math.sin((Math.PI * (i + 0.5)) / n) + 0.012; S.tone(o, q, { f: 830, f2: 1010, g, a: 0.05, d: 0.13 }); S.noise(o, q + 0.28, { f: 480, q: 1.4, g: g * 2, a: 0.002, d: 0.03 }); } len = n * 0.55 + 1; break; } // four wheels, and one of them does not want to
      default: for (let i = 0; i < 4; i++) S.drip(o, t + i * r.range(0.6, 1.3), 0.25); len = 5;
    }
    sp.until = G.time + len + 4;
  }
}

/** what can be heard of the film, part by part (REELS). e: for how long that part has been on, k: how often this has been asked. Returns seconds until it wants to go on */
export const SCORE: ((S: Synth, o: AudioNode, t: number, e: number, k: number) => number)[] = [
  (S, o, t, e) => { const w = (1 - (e % 1)) % 1; if (e + w < 9.5) S.tone(o, t + w, { f: 1000, g: 0.12, a: 0.002, d: 0.09 }); S.noise(o, t, { type: 'highpass', f: 3800, g: 0.02, a: 0.05, d: 1 }); return w + 0.5; },
  (S, o, t, e, k) => { // somebody goes along a corridor, and somebody else says so
    for (let i = 0; i < 5; i++) S.step(o, t + i * 0.83, 'wood', 0.8); for (const [f, g] of [[55, 0.1], [82.6, 0.06], ...(e > 9.5 ? [[116.6, 0.05], [233.9, 0.03]] : [])]) S.tone(o, t, { type: 'sawtooth', f, g, a: 1.6, d: 3.6 }); if (k % 2 === 0) S.speak(o, t + 0.4, ['o. e.a.i.o. a.e', 'i. o.u.a. e.o.a', 'a.o. a.e.i. o'][(k >> 1) % 3], 92, 0.34, { rate: 0.17 }); return 4.15; },
  (S, o, t, _e, k) => { S.noise(o, t, { f: 420, f2: 1500, q: 0.5, g: 0.17, a: 2.1, d: 2.7 }); S.noise(o, t + 2.2, { type: 'highpass', f: 2400, g: 0.03, a: 0.4, d: 2 }); if (k & 1) for (let i = 0; i < 3; i++) S.tone(o, t + 1 + i * 0.34, { f: 1750, f2: 1150, g: 0.03, a: 0.03, d: 0.26 }); return 3.9; },
  (S, o, t, _e, k) => { // people who are looking at this. Something about it is funny
    S.noise(o, t, { type: 'lowpass', f: 420, g: 0.05, a: 0.6, d: 3.6 }); if (k % 2 === 0) for (const [w, a, p, g] of [['a.a.a.a.e.a.a', 0, 175, 0.2], ['e.a.a.a.a.a', 0.05, 240, 0.14], ['o.o.a.o.o.a', 0.12, 130, 0.2]] as const) S.speak(o, t + a, w, p, g, { rate: 0.1, breath: 0.2 }); else for (const a of [0.7, 1.02]) S.speak(o, t + a, 'a.', 140, 0.24, { rate: 0.08, breath: 0.9, fall: 0.4 }); return 3.4; },
  (S, o, t, _e, k) => S.muzak(o, t, k, 0.55, 1.22, 0.12),
  (S, o, t) => { for (let i = 0; i < 8; i++) S.noise(o, t + i * 0.24, { f: 1300, q: 1.1, g: 0.15, d: 0.03 }); S.noise(o, t, { type: 'highpass', f: 3800, g: 0.016, a: 0.05, d: 1.95 }); return 1.92; },
  () => 9,
];

interface Near { near: number; los: boolean; rev: number; still: boolean }
/** each landmark, going on whether you are there or not. Returns seconds until it wants to be called again */
/** a yard at night, one piece of it: air between four walls, somebody's television, plates, and a long way down a dog. Life: how many are still up. Returns how long it is */
function outside(S: Synth, o: AudioNode, t: number, k: number, life: number): number {
  const r = S.r, sec = 1.7; S.air(o, t, { type: 'lowpass', f: 240, q: 0.6, g: 0.075 }, sec); S.air(o, t, { f: 560 + 150 * Math.sin(k * 0.8), q: 0.9, g: 0.007 }, sec); if (life < 0.2) return sec;
  if (k % 9 < 5) S.speak(o, t + 0.1, r.pick(['a.o.e.a.i', 'o.e.a.o', 'e.a.u.a.o', 'i.a.o e']), k % 18 < 9 ? 116 : 188, 0.05 * life, { rate: 0.15, fall: 0.1 }); else if (k % 9 === 6) for (let i = 0; i < 4; i++) S.noise(o, t + i * 0.23, { f: 700, q: 0.8, g: 0.024 * life, a: 0.07, d: 0.2 }); // that was funny
  if (k % 13 === 7) for (let i = 0; i < 3; i++) { const f = r.range(2500, 3900); S.tone(o, t + r.range(0, 1.2), { f, g: 0.026 * life, a: 0.001, d: 0.1 }); } if (k % 31 === 21) { S.bark(o, t + 0.3, 0.075 * life); S.bark(o, t + 0.72, 0.06 * life); } return sec;
}
export const VOICES: Record<string, (S: Synth, o: AudioNode, t: number, v: { k: number }, n: Near) => number> = {
  dog: (S, o, t, v) => { v.k++; const p = 1 + (v.k % 3) * 0.05; S.noise(o, t, { f: 900 * p, f2: 1300 * p, q: 0.8, g: 0.06, a: 0.9, d: 0.7 }); S.noise(o, t + 2.1, { f: 1000 * p, f2: 480 * p, q: 0.7, g: 0.08, a: 0.5, d: 1.5 }); return 5.4; }, // it is made of carpet and it is breathing
  stored: (S, o, t, v, n) => { // a lamp hums. Once there is somebody under the sheet, it is somebody who is asleep
    const r = S.r; v.k++; if (n.rev === 2 || n.rev === 4) { S.noise(o, t, { f: 520, f2: 820, q: 1.1, g: 0.03, a: 1.5, d: 0.5 }); S.noise(o, t + 2.4, { f: 700, f2: 340, q: 0.9, g: 0.036, a: 0.4, d: 2.0 }); return 5.6; }
    S.tone(o, t, { f: 100, g: 0.02, a: 1.2, d: 2.6 }); S.tone(o, t, { f: 200.6, g: 0.012, a: 1.4, d: 2.4 }); if (r.chance(0.3)) S.noise(o, t + r.range(0.5, 3), { f: r.range(500, 900), q: 1, g: 0.02, a: 0.2, d: 0.5 }); return 3.6; },
  cloud: (S, o, t, v, n) => { // hardly anything. Once it looks like somebody, it is somebody's breath
    const r = S.r; if (n.rev > 2) { S.noise(o, t, { f: 640, f2: 1150, q: 1, g: 0.05, a: 1.25, d: 0.35 }); S.noise(o, t + 1.95, { f: 980, f2: 430, q: 0.8, g: 0.065, a: 0.3, d: 1.7 }); return 4.4; }
    S.noise(o, t, { f: r.range(420, 640), f2: r.range(500, 900), q: 0.7, g: 0.036, a: 2.4, d: 2.9 }); if (r.chance(0.35)) S.drip(o, t + r.range(1, 4), 0.03); return r.range(3.4, 5); },
  habitat: (S, o, t, v, n) => { // something is on, and those who are watching it with them find it funny. Whenever they move, it is
    v.k++; S.noise(o, t, { type: 'highpass', f: 2600, g: 0.006, a: 0.1, d: 3 }); const q = S.speak(o, t + 0.1, ['o.a.e. i.a.o', 'e.o. a.u.i.e', 'a.i. o.e.a. u', 'u.a. i.o'][v.k % 4], v.k & 1 ? 132 : 208, 0.17, { rate: 0.12 }) + 0.3; if (n.still && v.k % 4) return q + S.r.range(0.4, 1.2);
    for (const [w, a, p, g] of [['a.a.a.a.e.a.a', 0, 175, 0.12], ['e.a.a.a.a.a', 0.06, 240, 0.08], ['o.o.a.o.o.a', 0.14, 130, 0.12], ['a.e.a.a.a', 0.2, 290, 0.05]] as const) S.speak(o, t + q + a, w, p, g, { rate: 0.1, breath: 0.2 }); return q + S.r.range(1.6, 2.6); },
  waiting: (S, o, t, v) => { v.k++; S.chime(o, t, 784, 0.16); S.chime(o, t + 0.5, 622, 0.16); S.speak(o, t + 1.6, ['u.me. e.o', 'u.me. i.a.i', 'u.me. o'][v.k % 3], 190, 0.3, { rate: 0.17 }); return 17; },
  pool: (S, o, t) => { S.drip(o, t, 0.3); S.noise(o, t + 0.4, { f: 420, f2: 800, q: 1, g: 0.12, a: 0.5, d: 0.9 }); return S.r.range(1.2, 4.2); },
  lamp: (S, o, t, _v, n) => { S.tone(o, t, { type: 'sawtooth', f: 100, g: 0.035, a: 0.1, d: 2.6 }); S.noise(o, t, { f: 3000, q: 3, g: 0.02, a: 0.1, d: 2.6 }); if (n.near > 3.2 || n.still) for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) S.tone(o, t + i * 0.75 + k * 0.042, { f: 4350, g: 0.05, a: 0.004, d: 0.03 }); return 2.45; }, // crickets, until you move
  house: (S, o, t, v) => { v.k++; for (let i = 0; i < 14; i++) S.noise(o, t + i * 0.19, { type: 'highpass', f: 2700, g: 0.055 * (i === 13 ? 2 : 1), a: 0.01, d: 0.06 }); if (v.k % 3 === 0) { S.chime(o, t + 1, 659, 0.14); S.chime(o, t + 1.7, 523, 0.14); } return 2.9; },
  plan: (S, o, t, v, n) => { // somebody paces out how long it was, and draws a line. Not while they are being watched
    v.k++; if (n.los && !n.still && v.k % 4) return S.r.range(2, 4); const m = S.r.irange(3, 6); for (let i = 0; i < m; i++) S.step(o, t + i * 0.74, 'wood', 0.75); let q = t + m * 0.74 + 0.6; for (let i = 0, k = S.r.irange(2, 5); i < k; i++) { const sec = S.r.range(0.25, 0.7); S.stroke(o, q, sec, 0.16, (i & 1) === 1); q += sec + S.r.range(0.05, 0.3); } return q - t + S.r.range(1.5, 4); },
  elephant: (S, o, t, v, n) => { // wood that carries a wall. Then what the fans would sound like. And in the end somebody very large, who breathes, and says something that is too low to be heard
    v.k++; if (n.rev < 4) { if (S.r.chance(0.6)) S.creak(o, t, 0.13, S.r.range(70, 130)); if (n.rev > 1) { S.tone(o, t, { type: 'triangle', f: 98, g: 0.05, a: 0.6, d: 6 }); S.noise(o, t, { f: 420, q: 0.7, g: 0.06, a: 0.6, d: 6 }); } if (n.rev > 0 && v.k % 3 === 0) S.creak(o, t + 2.2, 0.06, 420); return n.rev > 1 ? 5.6 : S.r.range(3.5, 9); }
    S.noise(o, t, { f: 260, f2: 480, q: 0.8, g: 0.16, a: 1.9, d: 0.5 }); S.noise(o, t + 2.9, { f: 420, f2: 170, q: 0.8, g: 0.24, a: 0.4, d: 2.9 }); if (v.k % 3 === 1) for (const [f, g] of [[27.5, 0.34], [41, 0.2], [55.4, 0.13], [83, 0.05]]) S.tone(o, t + 1.2, { type: 'triangle', f, f2: f * 0.86, g, a: 1.1, d: 3.2 }); if (v.k % 4 === 2) for (const e of [0, 0.62]) S.noise(o, t + 2 + e, { type: 'lowpass', f: 520, q: 0.7, g: 0.2, a: 0.06, d: 0.22 }); return 7.4; },
  parts: (S, o, t, v, n) => { // nine feet. One of them is impatient, then all of them are on their way, and none of them while anybody is looking
    v.k++; if (n.rev > 3) return 8; if (n.los && n.rev < 3) { if (v.k % 5 === 0) S.creak(o, t, 0.05, 260); return S.r.range(0.7, 1.4); } if (n.rev < 2) { const m = S.r.irange(3, 8); for (let i = 0; i < m; i++) S.step(o, t + i * 0.36, 'wood', i % 4 ? 0.5 : 0.62); return m * 0.36 + S.r.range(1.4, 5); }
    if (n.rev === 3 && (n.los || v.k % 3 === 0)) { for (let i = 0, m = n.los ? 1 : 3; i < m; i++) S.knock(o, t + i * 0.42, 0.22); return S.r.range(3, 6); } let q = t; for (let i = 0, m = S.r.irange(3, 6); i < m; i++) { for (let k = 0; k < 4; k++) S.step(o, q + k * 0.13 + S.r.range(0, 0.04), 'wood', 0.62); for (let k = 0; k < 4; k++) S.step(o, q + 0.31 + k * 0.17 + S.r.range(0, 0.04), 'wood', 0.46); S.thud(o, q + 0.72, 0.13); q += 1.02; } return q - t + S.r.range(0.8, 3.4); },
  paint: (S, o, t, v, n) => { // somebody is still painting it. When they come in, there is nobody
    v.k++; if (n.los) return S.r.range(1.2, 3); let q = t; for (let i = 0, m = S.r.irange(3, 8); i < m; i++) { const sec = S.r.range(0.3, 0.62), b = (i & 1) === 1; S.noise(o, q, { f: b ? 1500 : 1700, f2: b ? 1100 : 2300, q: 0.9, g: 0.075, a: sec * 0.35, d: sec * 0.7 }); S.noise(o, q, { type: 'highpass', f: 5200, g: 0.018, a: sec * 0.4, d: sec * 0.6 }); q += sec + S.r.range(0.04, 0.16); }
    if (v.k % 3 === 0) { for (const e of [0, 0.21]) S.tone(o, q + 0.35 + e, { f: 1870, g: 0.026, a: 0.001, d: 0.16 }); q += 0.6; } return q - t + S.r.range(1.2, 4); },
  below: (S, o, t, v, n) => { // their television, through the floor. When everybody has come to listen it has been switched off
    v.k++; if (n.rev === 3) { S.air(o, t, { type: 'lowpass', f: 190, q: 0.7, g: 0.03 }, 3.4); return 3.4; } S.air(o, t, { type: 'lowpass', f: 330, q: 0.6, g: 0.035 }, 2.6); if (v.k % 4 !== 3) S.speak(o, t + 0.1, S.r.pick(['a.o.e.a.i', 'o.e.a.o', 'e.a.u.a.o.e', 'i.a.o']), S.r.pick([98, 112, 171]), 0.075, { rate: 0.13, fall: 0.08 }); if (v.k % 9 === 4) for (let i = 0; i < 5; i++) S.noise(o, t + 0.4 + i * 0.19, { f: 520, q: 0.9, g: 0.03, a: 0.05, d: 0.22 }); return 2.6; },
  yard: (S, o, t, v, n) => (n.near < 6 ? 0.7 : outside(S, o, t, v.k++, n.rev > 3 ? 0 : 1)), // from in there one hears it through the glass, see court()
  laundry: (S, o, t, v, n) => { // something that is much too large for it falls down in there four times, and then it lies still. Close to it one hears what it really does
    if (n.near < 7) return 0.7; if (n.rev > 2) { S.air(o, t, { type: 'lowpass', f: 300, q: 0.6, g: 0.05 }, 1.34); shoes(S, o, t, 0.7); return 1.34; } const i = v.k++ % 7; if (i < 4) { S.air(o, t, { type: 'lowpass', f: 240, q: 0.7, g: 0.07 }, 1.36); fall(S, o, t + 0.9, 0.42); } return 1.36; },
  control: (S, o, t, v) => { // what is behind the pictures gets warm. Now and then it is another camera's turn
    v.k++; S.air(o, t, { type: 'lowpass', f: 420, q: 0.5, g: 0.12 }, 4.2); S.air(o, t, { f: 3100, q: 0.8, g: 0.011 }, 4.2); S.hum(o, t, { f: 100, g: 0.012 }, 4.2); S.hum(o, t, { f: 200, g: 0.009 }, 4.2); S.hum(o, t, { f: 300, g: 0.005 }, 4.2); if (v.k % 2) { const q = t + S.r.range(0.3, 3.4); S.noise(o, q, { f: 2600, q: 2, g: 0.06, a: 0.0006, d: 0.01 }); S.noise(o, q + 0.009, { f: 850, q: 1.4, g: 0.055, a: 0.0006, d: 0.022 }); } return 4.2; },
  model: (S, o, t, v, n) => { // its lamp, and somebody who holds their breath so as not to blow it over
    v.k++; S.tone(o, t, { type: 'sawtooth', f: 119.6, g: 0.018, a: 0.2, d: 4.4 }); S.noise(o, t, { f: 5200, q: 4, g: 0.008, a: 0.2, d: 4.4 }); if (n.rev && v.k % 2) { S.noise(o, t + 0.2, { type: 'lowpass', f: 190, f2: 330, q: 0.8, g: 0.1, a: 2.1, d: 0.5 }); S.noise(o, t + 3.2, { type: 'lowpass', f: 300, f2: 120, q: 0.8, g: 0.14, a: 0.5, d: 2.6 }); } if (n.rev > 2 && v.k % 5 === 0) S.creak(o, t + 2.4, 0.1, 96); return 4.6; },
  dinner: (S, o, t, _v, n) => { for (let i = 0; i < 4; i++) { const q = t + S.r.next() * 1.8, f = S.r.range(2900, 5200); S.tone(o, q, { f, g: 0.05, a: 0.001, d: 0.14 }); S.tone(o, q, { f: f * 1.52, g: 0.025, a: 0.001, d: 0.09 }); } if (!n.los) S.speak(o, t, ['o.a.e.o', 'e.o.a.u.a', 'm.a.o.e'][S.r.int(3)], S.r.pick([112, 128, 196]), 0.24, { rate: 0.12 }); return 2; }, // the talking stops when you come in
  bed: (S, o, t, v) => { v.k++; if (v.k % 11) S.noise(o, t, { f: v.k & 1 ? 2600 : 2100, q: 7, g: 0.4, d: 0.014 }); return 0.98; },
  stairs: (S, o, t, v) => { v.k++; const p = v.k % 12, g = Math.sin(((p + 0.5) / 12) * Math.PI); S.tone(o, t, { f: 120 * Math.pow(2, p / 12), f2: 95 * Math.pow(2, p / 12), g: 0.32 * g, d: 0.1 }); S.noise(o, t, { f: 900 + p * 60, q: 1, g: 0.1 * g, d: 0.03 }); return 0.58; }, // up, and up
  doors: (S, o, t, v) => { v.k++; const n = v.k % 4 === 0 ? 1 : 3; for (let i = 0; i < n; i++) S.knock(o, t + i * 0.36, 0.28); return S.r.range(7, 13); },
  mirror: (S, o, t) => { S.tone(o, t, { f: 2093, g: 0.012, a: 1.5, d: 4 }); S.tone(o, t, { f: 2097.5, g: 0.012, a: 1.5, d: 4 }); return 5; },
  birthday: (S, o, t, v, n) => { // sung at one person, by somebody who had it explained to them
    const N: [number, number][] = [[0, 0.75], [0, 0.25], [2, 1], [0, 1], [5, 1], [4, 2], [0, 0.75], [0, 0.25], [2, 1], [0, 1], [7, 1], [5, 2], [0, 0.75], [0, 0.25], [12, 1], [9, 1], [5, 1], [4, 1], [2, 2], [10, 0.75], [10, 0.25], [9, 1], [5, 1], [7, 1], [5, 2]]; let q = t; v.k++; N.forEach(([s, d], i) => { const wrong = (i * 7 + n.rev * 5 + v.k) % 9 < 1 + n.rev * 0.7 ? S.r.pick([-1, 1, 1, 3]) : 0, slow = 1 + Math.pow(i / N.length, 3) * 1.1; if (i < N.length - 1) S.box(o, q, 523.25 * Math.pow(2, (s + wrong) / 12), 0.13); q += d * 0.44 * slow; }); return q - t + S.r.range(5, 10); },
  tv: (S, o, t) => { S.noise(o, t, { type: 'highpass', f: 1500, g: 0.05, a: 0.12, d: 9 }); S.tone(o, t, { type: 'square', f: 50, g: 0.012, a: 0.1, d: 3 }); return 1.6; },
  swings: (S, o, t, v) => { v.k++; S.creak(o, t, 0.1, v.k & 1 ? 610 : 480); S.creak(o, t + 0.12, 0.05, v.k & 1 ? 1240 : 980); return 1.28; },
  car: (S, o, t) => { S.speak(o, t, 'ummmmmmmmmu', 44, 0.4, { rate: 0.2, breath: 0.25, fall: 0 }); S.tone(o, t, { type: 'sawtooth', f: 41, g: 0.05, a: 0.05, d: 3 }); return 2.1; }, // the noise a car makes: brrm
  desk: (S, o, t, v, n) => { v.k++; if (v.k % 5 === 1) return S.ring(o, t, 0.07, 1.7) + 1.9; if (n.near > 3) for (let i = 0, m = S.r.irange(3, 12); i < m; i++) S.noise(o, t + i * S.r.range(0.09, 0.16), { f: 2400, q: 2, g: 0.1, d: 0.012 }); return S.r.range(1.6, 4); },
  window: (S, o, t, v) => { v.k++; if (v.k % 3 === 1) S.creak(o, t, 0.045, 1500); else S.knock(o, t, 0.1); return S.r.range(4, 11); }, // plastic, getting comfortable
  booth: (S, o, t, v) => { v.k++; S.noise(o, t, { f: 1700, q: 0.6, g: 0.03, a: 0.3, d: 3.2 }); return S.muzak(o, t, v.k, 0.3, 0.94, 0.1); }, // somebody has left the radio on
  school: (S, o, t, v, n) => { v.k++; if (v.k % 9 === 0) { for (let i = 0; i < 44; i++) for (const f of [1870, 2960, 4210]) S.tone(o, t + i * 0.05, { f, g: i > 42 ? 0.05 : 0.03, a: 0.001, d: i > 42 ? 0.9 : 0.06 }); return 6; } if (n.los && !n.still) return 0.8; let q = t; for (let i = 0, m = S.r.irange(5, 14); i < m; i++) { S.noise(o, q, { f: S.r.range(2300, 3400), q: 2.5, g: 0.1, a: 0.012, d: S.r.range(0.05, 0.16) }); q += S.r.range(0.13, 0.27); } S.knock(o, q, 0.05); return q - t + S.r.range(0.5, 1.6); }, // it writes for as long as you do not move
  plane: (S, o, t, v) => { v.k++; for (const [f, g] of [[208, 0.04], [417, 0.026], [838, 0.01]]) S.tone(o, t, { type: 'sawtooth', f, f2: f * 2.7, g, a: 9, d: 3.4 }); S.noise(o, t, { f: 640, f2: 2200, q: 0.8, g: 0.15, a: 9.5, d: 2.8 }); if (v.k % 2 === 0) { S.chime(o, t + 13, 659, 0.12); S.chime(o, t + 13.5, 523, 0.12); } return 16.5; }, // it is about to leave. It has been about to leave for a long time
  train: (S, o, t, v, n) => { // the doors are closing. They have been closing since before you came
    v.k++; if (n.rev === 1) { for (let i = 0, m = S.r.irange(1, 3); i < m; i++) S.knock(o, t + i * 0.5, 0.2); return S.r.range(5, 12); } const p = n.rev === 4 ? 2.4 : 1, q = n.rev === 4 ? 0.5 : 1; if (n.rev !== 5) for (const [f, g] of [[49, 0.07], [98.4, 0.05], [147.6, 0.02]]) S.tone(o, t, { type: 'sawtooth', f: f * p, g: g * q, a: 0.5, d: 5.6 });
    if (v.k % 3 === 1) { for (const [i, f] of [880, 740, 587].entries()) S.chime(o, t + 1 + i * 0.32, f * p, 0.13 * q); S.speak(o, t + 2.5, 'e. o.a. a.o.i', 172 * p, 0.3 * q, { rate: 0.15 }); } if (v.k % 3 === 0) S.noise(o, t + 2, { type: 'highpass', f: 2300, g: 0.06 * q, a: 0.02, d: 1.1 }); return 6.1;
  },
  film: (S, o, t, v, n) => { // the machine, wherever they have put it. When there is somebody else, one can hear that as well
    v.k++; for (let i = 0; i < 20; i++) S.noise(o, t + i / 18, { f: i & 1 ? 2150 : 1650, q: 2.5, g: 0.055, d: 0.014 }); S.noise(o, t, { type: 'highpass', f: 4200, g: 0.01, a: 0.1, d: 1.1 });
    if (n.rev === 3 && v.k % 5 === 2) for (const a of [0, 0.3]) S.speak(o, t + a, 'a.', S.r.pick([118, 150, 210]), 0.3, { rate: 0.08, breath: 0.9, fall: 0.4 }); if ((n.rev === 1 || n.rev === 4) && n.still && v.k % 4 === 1) S.noise(o, t, { f: 900, f2: 1250, q: 0.8, g: 0.05, a: 0.9, d: 0.9 }); return 20 / 18; },
  spiral: (S, o, t, v, n) => { v.k++; if (n.still) { S.drip(o, t, 0.24); return S.r.range(1.3, 3.8); } S.step(o, t, 'tile', 0.6); if (v.k % 6 === 0) S.drip(o, t + 0.24, 0.14); return 0.64; }, // whenever you walk, somebody is on the stairs
  stop: (S, o, t, v) => { v.k++; for (const [f, g] of [[41, 0.12], [82.6, 0.07], [124, 0.04]]) S.tone(o, t, { type: 'sawtooth', f, f2: f * 1.42, g, a: 6.5, d: 1.6 }); S.noise(o, t, { type: 'lowpass', f: 260, f2: 620, g: 0.14, a: 6.8, d: 1.2 }); if (v.k % 3 === 0) S.noise(o, t + 8.4, { type: 'highpass', f: 2400, g: 0.05, a: 0.02, d: 0.9 }); return 15; }, // it is about to come round the corner
  moon: (S, o, t) => { for (const [f, g] of [[100, 0.05], [200.4, 0.035], [299, 0.012], [1202, 0.004]]) S.tone(o, t, { f, g, a: 1.2, d: 3.4 }); S.noise(o, t, { f: 5200, q: 3, g: 0.008, a: 1.2, d: 3 }); return 3.1; }, // it is on, and one can hear that
  garden: (S, o, t, v) => { v.k++; S.noise(o, t, { f: 3000, q: 1, g: 0.12, d: 0.006 }); for (const [a, f, n] of [[0.5, 3300, 4], [1.9, 2700, 2], [3.4, 3900, 6], [5.1, 3300, 4]]) for (let i = 0; i < n; i++) S.tone(o, t + a + i * 0.13, { f, f2: f * 1.28, g: 0.055, a: 0.01, d: 0.07 }); return 6.4; }, // one tape of birds
};
