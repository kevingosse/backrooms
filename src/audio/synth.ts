/** Small vocabulary of noises. Every function schedules nodes from time t into `d` and returns how long they last. */
import { RNG } from '../core/rng.ts';
import { BAR, notes, sag, type Note } from '../world/waltz.ts';

export type Ctx = BaseAudioContext;
export interface Noise { type?: BiquadFilterType; f: number; f2?: number; q?: number; g: number; a?: number; d: number }
export interface Tone { f: number; f2?: number; type?: OscillatorType; g: number; a?: number; d: number }
/** first three formants. The people who live here have only been told about vowels */
const VOWEL: Record<string, [number, number, number]> = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [300, 2240, 2900], o: [570, 840, 2410], u: [320, 870, 2240], m: [250, 1000, 2100] };

export class Synth {
  white: AudioBuffer; brown: AudioBuffer; r = new RNG(777);
  constructor(public ctx: Ctx) {
    const n = ctx.sampleRate * 3, w = (this.white = ctx.createBuffer(1, n, ctx.sampleRate)), b = (this.brown = ctx.createBuffer(1, n, ctx.sampleRate)), a = w.getChannelData(0), c = b.getChannelData(0), r = new RNG(5); let v = 0;
    for (let i = 0; i < n; i++) { a[i] = r.next() * 2 - 1; v = v * 0.985 + a[i] * 0.12; c[i] = v; } const fade = 2000; for (let i = 0; i < fade; i++) { const k = i / fade; c[i] = c[i] * k + c[n - fade + i] * (1 - k); } // so that the loop has no edge
  }
  // value as well as event: a source can start a fraction of a sample before the first event
  private env(p: AudioParam, t: number, a: number, g: number, d: number): void { p.value = 0; p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); p.exponentialRampToValueAtTime(Math.max(1e-5, g * 0.0012), t + a + d); }
  /** narrow bands carry little of the noise, which k makes up for */
  noise(d: AudioNode, t: number, o: Noise): number {
    const { ctx } = this, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), a = o.a ?? 0.002, q = o.q ?? 0.8, band = o.type === 'lowpass' ? o.f : o.type === 'highpass' ? 16000 : o.f / q, k = Math.min(6, Math.sqrt(7000 / band)); s.buffer = this.white; s.loop = true; f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(o.f, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + a + o.d); f.Q.value = q; this.env(g.gain, t, a, o.g * k, o.d); s.connect(f).connect(g).connect(d); s.start(t, this.r.next() * 2); s.stop(t + a + o.d + 0.02); return a + o.d;
  }
  tone(d: AudioNode, t: number, o: Tone): number {
    const { ctx } = this, s = ctx.createOscillator(), g = ctx.createGain(), a = o.a ?? 0.003; s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + a + o.d); this.env(g.gain, t, a, o.g, o.d); s.connect(g).connect(d); s.start(t); s.stop(t + a + o.d + 0.02); return a + o.d;
  }
  /** something like a voice, saying something like words. pitch in Hz; words like 'a.mo e' */
  speak(d: AudioNode, t: number, words: string, pitch: number, g: number, o: { rate?: number; breath?: number; fall?: number } = {}): number {
    const { ctx, r } = this, rate = o.rate ?? 0.13, src = ctx.createOscillator(), nz = ctx.createBufferSource(), ng = ctx.createGain(), mix = ctx.createGain(), amp = ctx.createGain(), fs = [0, 1, 2].map((i) => { const f = ctx.createBiquadFilter(), k = ctx.createGain(); f.type = 'bandpass'; f.Q.value = [6, 9, 11][i]; k.gain.value = [1, 0.55, 0.22][i]; mix.connect(f).connect(k).connect(amp); return f; });
    src.type = 'sawtooth'; nz.buffer = this.white; nz.loop = true; ng.gain.value = o.breath ?? 0.06; src.connect(mix); nz.connect(ng).connect(mix); amp.gain.setValueAtTime(0, t); amp.connect(d); let q = t, k = 0; const n = words.length;
    for (const c of words) { const v = VOWEL[c]; if (!v) { amp.gain.setTargetAtTime(0, q, 0.02); q += c === '.' ? rate * 0.35 : rate * 1.4; k++; continue; } const len = rate * r.range(0.8, 1.35); amp.gain.setTargetAtTime(g * (c === 'm' ? 0.5 : 1), q, 0.018); src.frequency.setTargetAtTime(pitch * (1 - (o.fall ?? 0.18) * (k / n)) * r.range(0.93, 1.08), q, 0.03); fs.forEach((f, i) => f.frequency.setTargetAtTime(v[i] * r.range(0.96, 1.05), q, 0.025)); q += len; k++; }
    amp.gain.setTargetAtTime(0, q, 0.04); src.start(t); nz.start(t); src.stop(q + 0.3); nz.stop(q + 0.3); return q + 0.3 - t;
  }
  /** what machines do: noise, or a hum, that neither swells nor dies away. The next one has to begin after sec, and takes over without a seam */
  air(d: AudioNode, t: number, o: { type?: BiquadFilterType; f: number; q?: number; g: number }, sec: number): number {
    const { ctx } = this, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), n = Math.min(0.5, sec * 0.96) /* the two curves must not overlap, or the browser refuses all of it */, up = new Float32Array(24).map((_, i) => o.g * Math.sin((i / 23) * Math.PI * 0.5)); s.buffer = this.white; s.loop = true; f.type = o.type ?? 'bandpass'; f.frequency.value = o.f; f.Q.value = o.q ?? 0.8; g.gain.value = 0; g.gain.setValueCurveAtTime(up, t, n); g.gain.setValueCurveAtTime(up.slice().reverse(), t + sec, n); s.connect(f).connect(g).connect(d); s.start(t, this.r.next() * 2); s.stop(t + sec + n + 0.02); return sec;
  }
  hum(d: AudioNode, t: number, o: { type?: OscillatorType; f: number; g: number }, sec: number): number {
    const { ctx } = this, s = ctx.createOscillator(), g = ctx.createGain(), n = Math.min(0.5, sec * 0.9), at = Math.ceil(t * o.f) / o.f, end = Math.ceil((t + sec) * o.f) / o.f; s.type = o.type ?? 'sine'; s.frequency.value = o.f; g.gain.value = 0; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(o.g, at + n); g.gain.setValueAtTime(o.g, end); g.gain.linearRampToValueAtTime(0, end + n); s.connect(g).connect(d); s.start(at); s.stop(end + n + 0.02); return sec;
  }
  /** the same all the time, for so long */
  steady(d: AudioNode, t: number, f: number, g: number, sec: number): number { const s = this.ctx.createOscillator(), k = this.ctx.createGain(); s.frequency.value = f; k.gain.value = 0; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(g, t + 0.008); k.gain.setValueAtTime(g, t + sec); k.gain.linearRampToValueAtTime(0, t + sec + 0.012); s.connect(k).connect(d); s.start(t); s.stop(t + sec + 0.03); return sec; }
  loop(d: AudioNode, b: AudioBuffer, type: BiquadFilterType, f: number, q = 0.7, rate = 1): { g: GainNode; f: BiquadFilterNode } { const { ctx } = this, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(d); s.start(0, this.r.next() * 2.5); return { g, f: fl }; }
  /** exponentially decaying noise that gets duller as it goes, with a few distinct echoes in front */
  impulse(sec: number, bright: number, pre: number): AudioBuffer {
    const sr = this.ctx.sampleRate, n = Math.ceil(sr * (sec * 1.15 + pre)), b = this.ctx.createBuffer(2, n, sr), r = new RNG(Math.round(sec * 1000)); for (let c = 0; c < 2; c++) { const x = b.getChannelData(c), p = Math.floor(pre * sr); let lp = 0; for (let i = p; i < n; i++) { const t = (i - p) / sr, k = Math.max(0.03, bright * Math.exp((-2.2 * t) / sec)); lp += (r.next() * 2 - 1 - lp) * k; x[i] = lp * Math.exp((-6.9 * t) / sec) * Math.min(1, t * 90) / Math.sqrt(k); } for (let e = 0; e < 7; e++) { const i = Math.floor(p * 0.3 + sr * (0.004 + r.next() * 0.03 * (0.5 + sec))); if (i < n) x[i] += r.sign() * 0.55 * Math.pow(0.8, e); } let s = 0; for (let i = 0; i < n; i++) s += x[i] * x[i]; const g = 1 / Math.sqrt(s); for (let i = 0; i < n; i++) x[i] *= g; } return b;
  }

  // ---------------------------------------------------------------- things one can recognise, nearly
  step(d: AudioNode, t: number, kind: string, v: number): void {
    const p = this.r.range(0.9, 1.12), N = (o: Noise) => this.noise(d, t, o);
    if (kind === 'water') { N({ f: 500 * p, f2: 1500 * p, q: 0.7, g: 0.32 * v, a: 0.02, d: 0.24 }); this.noise(d, t + 0.05, { f: 2300, q: 0.8, g: 0.07 * v, a: 0.02, d: 0.2 }); this.tone(d, t + 0.09, { f: 420 * p, f2: 760 * p, g: 0.05 * v, d: 0.07 }); return; }
    if (kind === 'wet') { N({ f: 1700 * p, q: 1.3, g: 0.1 * v, d: 0.024 }); this.noise(d, t + 0.006, { f: 760 * p, f2: 1900 * p, q: 0.7, g: 0.13 * v, a: 0.01, d: 0.1 }); this.noise(d, t + 0.05, { type: 'highpass', f: 3300 * p, g: 0.03 * v, a: 0.012, d: 0.11 }); for (let i = 0; i < 3; i++) this.noise(d, t + 0.06 + this.r.next() * 0.13, { f: this.r.range(2400, 5200), q: 4, g: 0.035 * v, a: 0.0008, d: 0.01 }); }
    // it gives way a little, and then it does not: first under the heel, then under the rest of the foot
    if (kind === 'snow') { v = 0.42 + 0.8 * v; /* there is nothing else to be heard in there */ N({ type: 'lowpass', f: 190 * p, q: 1, g: 0.3 * v, a: 0.006, d: 0.09 }); N({ f: 1500 * p, f2: 820 * p, q: 0.5, g: 0.085 * v, a: 0.025, d: 0.17 }); for (const [o, k] of [[0, 1], [0.12, 0.65]]) for (let i = 0; i < 8; i++) { const q = this.r.next(); this.noise(d, t + o + q * q * 0.09, { f: this.r.range(1000, 3400) * p, q: this.r.range(1.6, 3.6), g: 0.14 * v * k * (1 - 0.5 * q), a: 0.0015, d: this.r.range(0.008, 0.026) }); } return; }
    // under water a step is hardly more than a push
    if (kind === 'deep') { this.tone(d, t, { f: 74 * p, f2: 49 * p, g: 0.2 * v, a: 0.012, d: 0.17 }); N({ type: 'lowpass', f: 170 * p, q: 0.9, g: 0.24 * v, a: 0.012, d: 0.13 }); this.noise(d, t + 0.05, { f: 240 * p, f2: 430 * p, q: 0.7, g: 0.05 * v, a: 0.1, d: 0.32 }); return; }
    // a panel, and nothing behind it
    if (kind === 'hollow') { this.tone(d, t, { f: 98 * p, f2: 71 * p, g: 0.22 * v, a: 0.003, d: 0.17 }); this.tone(d, t + 0.004, { f: 238 * p, f2: 203 * p, g: 0.07 * v, d: 0.07 }); N({ type: 'lowpass', f: 430 * p, q: 1.2, g: 0.27 * v, d: 0.06 }); for (let i = 0; i < 3; i++) this.noise(d, t + 0.02 + this.r.next() * 0.09, { f: this.r.range(2500, 5200), q: 5, g: 0.03 * v, a: 0.0008, d: 0.014 }); if (this.r.chance(0.08)) this.creak(d, t + 0.07, 0.03 * v, 380); return; }
    N({ type: 'lowpass', f: (kind === 'soft' ? 210 : 260) * p, g: (kind === 'soft' ? 0.55 : kind === 'sand' ? 0.3 : 0.42) * v, d: kind === 'soft' ? 0.085 : 0.06, q: 1.1 });
    if (kind === 'wet') return; if (kind === 'sand') { N({ f: 1250 * p, f2: 760 * p, q: 0.45, g: 0.085 * v, a: 0.035, d: 0.15 }); this.noise(d, t + 0.07, { type: 'highpass', f: 3400 * p, g: 0.022 * v, a: 0.03, d: 0.13 }); return; }
    if (kind === 'metal') { this.tone(d, t, { f: 188 * p, f2: 158 * p, g: 0.12 * v, a: 0.002, d: 0.15 }); for (const [f, g, l] of [[623, 0.035, 0.12], [1318, 0.022, 0.09], [2790, 0.01, 0.055]]) this.tone(d, t, { f: f * p, g: g * v, a: 0.001, d: l }); N({ f: 2500 * p, q: 1.1, g: 0.1 * v, d: 0.016 }); this.noise(d, t + 0.055, { f: 1700 * p, q: 1.2, g: 0.045 * v, a: 0.006, d: 0.03 }); return; }
    if (kind === 'soft') { N({ f: 1900 * p, q: 0.5, g: 0.026 * v, a: 0.012, d: 0.07 }); return; }
    if (kind === 'grass') { N({ type: 'highpass', f: 2600 * p, g: 0.05 * v, a: 0.02, d: 0.11 }); return; }
    if (kind === 'tile') { N({ f: 2100 * p, q: 1.6, g: 0.17 * v, d: 0.022 }); this.tone(d, t, { f: 830 * p, f2: 610 * p, g: 0.05 * v, d: 0.03 }); this.noise(d, t + 0.05, { f: 1500 * p, q: 1, g: 0.05 * v, d: 0.03 }); return; }
    if (kind === 'wood') { this.tone(d, t, { f: 170 * p, f2: 120 * p, g: 0.24 * v, d: 0.09 }); this.tone(d, t, { f: 410 * p, f2: 340 * p, g: 0.08 * v, d: 0.05 }); N({ f: 1300 * p, q: 1, g: 0.06 * v, d: 0.02 }); if (this.r.chance(0.07)) this.creak(d, t + 0.06, 0.03 * v, 520); return; }
    N({ f: 950 * p, q: 0.9, g: 0.14 * v, d: 0.03 }); for (let i = 0; i < 4; i++) this.noise(d, t + 0.012 + this.r.next() * 0.06, { f: this.r.range(2000, 4200), q: 2, g: 0.028 * v, d: 0.012 });
  }
  /** air, on its way up: n of them within so many seconds */
  bubbles(d: AudioNode, t: number, n: number, sec: number, g: number): void { const r = this.r; for (let i = 0; i < n; i++) { const q = t + sec * Math.pow((i + r.next() * 0.8) / n, 1.25), f = r.range(330, 1150) * (0.75 + 0.5 * (i / n)), l = r.range(0.03, 0.085); this.tone(d, q, { f, f2: f * r.range(1.25, 1.75), g: g * r.range(0.4, 1), a: 0.006, d: l }); if (r.chance(0.3)) this.tone(d, q + l * 0.6, { f: f * 1.5, f2: f * 2.1, g: g * 0.35, a: 0.004, d: l * 0.7 }); } }
  /** music for people who are looking for something else, on a tape that has been played every day. to: where the chords go, the lowest part, the tune, and what keeps time. bar: how far they have got, slow: how tired the tape is, wrong: how often a finger lands next to it */
  muzak(to: AudioNode | AudioNode[], t: number, bar: number, g: number, slow = 1, wrong = 0.06): number {
    const [d, low = d, high = d, beat = d] = Array.isArray(to) ? to : [to], r = this.r, B = 3.5 * slow, wow = 1 + 0.007 * Math.sin(bar * 1.9) + 0.005 * Math.sin(bar * 0.73), f0 = (174.6 / Math.pow(slow, 0.9)) * wow, f = (n: number): number => f0 * Math.pow(2, (n + (r.chance(wrong) ? r.pick([-1, 1]) : 0)) / 12);
    const C = [[0, 4, 7, 11], [-3, 0, 4, 7], [2, 5, 9, 12], [-5, 2, 5, 9], [0, 4, 7, 11], [-3, 1, 4, 7], [2, 5, 9, 12], [-5, 0, 5, 7]][bar % 8], T = [[[0, 19], [1.5, 16], [2, 14]], [[0, 12], [2.5, 11], [3, 12]], [[0, 14], [1.5, 17], [3, 21]], [[0, 19]], [[0, 23], [1, 21], [1.5, 19], [3, 16]], [[0, 19], [2, 13]], [[0, 14], [1, 12], [2, 9]], [[0.5, 11], [2, 7]]][bar % 8];
    for (const [i, n] of C.entries()) for (const q of [0, 0.5]) { const h = f(n), a = t + q * B + i * 0.018; this.tone(d, a, { f: h, f2: h * (1 - 0.004 * slow), g: g * (q ? 0.1 : 0.15), a: 0.02, d: B * 0.62 }); this.tone(d, a, { f: h * 2.003, g: g * 0.035, a: 0.01, d: B * 0.3 }); }
    for (const q of [0, 0.75]) this.tone(low, t + q * B, { type: 'triangle', f: f(C[0] - 12), g: g * 0.24, a: 0.015, d: B * 0.4 }); for (const [q, n] of T) { const h = f(n), a = t + (q / 4) * B; this.tone(high, a, { f: h, g: g * 0.17, a: 0.006, d: B * 0.42 }); this.tone(high, a, { f: h * 4, g: g * 0.022, a: 0.002, d: 0.22 }); }
    for (let i = 0; i < 4; i++) this.noise(beat, t + (i / 4) * B, { type: 'highpass', f: 6000, g: g * (i & 1 ? 0.05 : 0.02), a: 0.004, d: 0.09 }); return B;
  }
  /** the same tape, at the end of December. It stops one note before the end */
  carol(to: AudioNode | AudioNode[], t: number, bar: number, g: number, slow = 1, wrong = 0.05): number {
    const [d, low = d, high = d] = Array.isArray(to) ? to : [to], r = this.r, B = 3.7 * slow, e = B / 6, k = bar % 12, wow = 1 + 0.007 * Math.sin(bar * 1.9) + 0.005 * Math.sin(bar * 0.73), f0 = (174.6 / Math.pow(slow, 0.9)) * wow, f = (n: number): number => f0 * Math.pow(2, (n + (r.chance(wrong) ? r.pick([-1, 1]) : 0)) / 12); if (k === 11) return B * 1.4;
    const I = [[0, 19, 1.5], [1.5, 21, 0.5], [2, 19, 1], [3, 16, 3]], F = [[0, 21, 2], [2, 21, 1], [3, 24, 1.5], [4.5, 23, 0.5], [5, 21, 1]], T = [I, I, [[0, 26, 2], [2, 26, 1], [3, 23, 3]], [[0, 24, 2], [2, 24, 1], [3, 19, 3]], F, I, F, I, [[0, 26, 2], [2, 26, 1], [3, 29, 1.5], [4.5, 26, 0.5], [5, 23, 1]], [[0, 24, 3], [3, 28, 3]], [[0, 24, 1.5], [1.5, 19, 0.5], [2, 16, 1], [3, 19, 1.5], [4.5, 17, 0.5], [5, 14, 1]]][k];
    const C = [0, 0, 1, 0, 2, 0, 2, 0, 1, 0, 0][k], N = [[0, 4, 7, 12], [-5, 2, 5, 11], [5, 9, 12, 17]]; for (let i = 0; i < 6; i++) { const h = f(N[k === 10 && i > 2 ? 1 : C][[0, 1, 2, 3, 2, 1][i]]), a = t + i * e; this.tone(d, a, { f: h, f2: h * (1 - 0.004 * slow), g: g * (i % 3 ? 0.09 : 0.13), a: 0.012, d: e * 2.6 }); this.tone(d, a, { f: h * 2.003, g: g * 0.03, a: 0.01, d: e * 1.2 }); }
    for (const i of [0, 3]) this.tone(low, t + i * e, { type: 'triangle', f: f(N[k === 10 && i ? 1 : C][0] - 12), g: g * 0.22, a: 0.015, d: e * 2.6 }); for (const [q, n, l] of T) { const h = f(n), a = t + q * e; this.tone(high, a, { f: h, g: g * 0.19, a: 0.006, d: e * l * 1.15 + 0.2 }); this.tone(high, a, { f: h * 4, g: g * 0.024, a: 0.002, d: 0.24 }); } return B;
  }
  /** a rubber band, and somebody pulls at it. It starts too high and ends too low */
  pluck(d: AudioNode, t: number, f: number, sec: number, g: number): void {
    this.tone(d, t, { type: 'triangle', f: f * 1.045, f2: f * 0.985, g, a: 0.002, d: sec }); this.tone(d, t, { type: 'sawtooth', f: f * 1.07, f2: f * 0.98, g: g * 0.2, a: 0.001, d: sec * 0.3 + 0.03 }); this.tone(d, t, { f: f * 2.12, f2: f * 1.96, g: g * 0.24, a: 0.001, d: sec * 0.45 }); this.tone(d, t + 0.004, { type: 'triangle', f: f * 3.2, f2: f * 2.9, g: g * 0.08, a: 0.001, d: 0.12 }); this.noise(d, t, { f: 1700, q: 1.2, g: g * 0.13, a: 0.0006, d: 0.012 });
  }
  /** what the band of the BALLROOM plays: one note, slow is 1 or less. And a whole bar of it */
  strum(d: AudioNode, t: number, e: Note, g: number, slow = 1): void { this.pluck(d, t, 174.6 * Math.pow(2, (e.n + sag(e)) / 12) * (0.72 + 0.28 * slow), e.sec / Math.max(0.15, slow), g * e.g); }
  waltz(d: AudioNode, t: number, bar: number, g: number): number { for (const e of notes(bar * BAR, (bar + 1) * BAR)) this.strum(d, t + e.t - bar * BAR, e, g); return BAR; }
  /** somebody clears their throat, and tries not to be heard */
  cough(d: AudioNode, t: number, g: number): number { const p = this.r.range(0.9, 1.15); for (const [q, k, l] of [[0, 1, 0.075], [0.21, 0.62, 0.11]]) { this.noise(d, t + q, { f: 1250 * p, f2: 640 * p, q: 0.8, g: g * 0.55 * k, a: 0.003, d: l }); this.noise(d, t + q, { type: 'lowpass', f: 380 * p, q: 1.4, g: g * 0.5 * k, a: 0.004, d: l * 0.9 }); this.tone(d, t + q + 0.006, { type: 'sawtooth', f: 172 * p, f2: 104 * p, g: g * 0.09 * k, a: 0.008, d: l }); this.noise(d, t + q + l * 0.7, { f: 900 * p, q: 0.7, g: g * 0.09 * k, a: 0.02, d: 0.14 }); } return 0.5; }
  /** one stroke of a pencil, there or back */
  stroke(d: AudioNode, t: number, sec: number, g: number, back: boolean): void { const f = this.r.range(2500, 3300) * (back ? 0.86 : 1); this.noise(d, t, { f, f2: f * (back ? 0.9 : 1.25), q: 1.1, g, a: sec * 0.3, d: sec * 0.85 }); this.noise(d, t, { f: f * 0.34, q: 1.6, g: g * 0.5, a: sec * 0.2, d: sec * 0.7 }); this.noise(d, t, { type: 'highpass', f: 6200, g: g * 0.24, a: sec * 0.4, d: sec * 0.7 }); }
  creak(d: AudioNode, t: number, g: number, f: number): number { const n = this.r.irange(5, 9); let q = t; for (let i = 0; i < n; i++) { this.tone(d, q, { type: 'sawtooth', f: f * (1 + i * 0.04) * this.r.range(0.95, 1.05), g: g * Math.sin(((i + 1) / (n + 1)) * Math.PI), d: 0.03 }); q += 0.028 + this.r.next() * 0.02; } return q - t; }
  ring(d: AudioNode, t: number, g: number, sec = 1.5): number { for (let q = 0; q < sec; q += 0.052) for (const f of [1010, 1268]) this.tone(d, t + q, { f: f * (Math.floor(q / 0.052) % 2 ? 1 : 1.004), g, d: q + 0.06 > sec ? 0.7 : 0.09 }); return sec; }
  chime(d: AudioNode, t: number, f: number, g: number): number { this.tone(d, t, { f, g, d: 1.5 }); this.tone(d, t, { f: f * 2.01, g: g * 0.3, d: 0.8 }); return 1.5; }
  box(d: AudioNode, t: number, f: number, g: number): void { this.tone(d, t, { f, g, a: 0.001, d: 1.1 }); this.tone(d, t, { f: f * 2.76, g: g * 0.35, a: 0.001, d: 0.4 }); this.tone(d, t, { f: f * 5.4, g: g * 0.14, a: 0.001, d: 0.16 }); }
  thud(d: AudioNode, t: number, g: number): number { this.noise(d, t, { type: 'lowpass', f: 130, g, d: 0.32, q: 1 }); this.noise(d, t + 0.015, { f: 640, q: 1.2, g: g * 0.22, d: 0.07 }); this.noise(d, t + 0.13, { f: 1800, q: 3, g: g * 0.07, d: 0.02 }); return 0.4; }
  knock(d: AudioNode, t: number, g: number): number { this.tone(d, t, { f: 190, f2: 130, g, d: 0.07 }); this.noise(d, t, { f: 900, q: 1.4, g: g * 0.5, d: 0.025 }); return 0.1; }
  drip(d: AudioNode, t: number, g: number): number { const f = this.r.range(700, 1300); this.tone(d, t, { f, f2: f * 1.9, g, a: 0.002, d: 0.055 }); return 0.1; }
  /** somebody was asked to describe barking */
  bark(d: AudioNode, t: number, g: number): number { return this.speak(d, t, 'uao.', 205, g, { rate: 0.075, breath: 0.35, fall: 0.5 }) + 0.05; }
}
