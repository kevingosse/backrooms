/** Small deterministic RNG + integer hashing. Everything in the world derives from these. */

export function mix32(h: number): number {
  h |= 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15; h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

export function hashInts(...a: number[]): number {
  let h = 0x9e3779b9 | 0;
  for (let i = 0; i < a.length; i++) h = mix32(Math.imul(h ^ (a[i] | 0), 0x01000193) + 0x6d2b79f5) | 0;
  return h >>> 0;
}

export function hashStr(s: string): number {
  let h = 0x811c9dc5 | 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return mix32(h);
}

export class RNG {
  private s: number;
  constructor(seed: number) { this.s = mix32((seed | 0) ^ 0x5bf03635) | 0; }
  reseed(seed: number): void { this.s = mix32((seed | 0) ^ 0x5bf03635) | 0; }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** integer in [0, n) */
  int(n: number): number { return Math.floor(this.next() * n); }
  /** integer in [a, b] inclusive */
  irange(a: number, b: number): number { return a + Math.floor(this.next() * (b - a + 1)); }
  range(a: number, b: number): number { return a + this.next() * (b - a); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  sign(): number { return this.next() < 0.5 ? -1 : 1; }
  /** pick from [value, weight][] */
  weighted<T>(a: readonly (readonly [T, number])[]): T {
    let sum = 0;
    for (const e of a) sum += e[1];
    let r = this.next() * sum;
    for (const e of a) { r -= e[1]; if (r < 0) return e[0]; }
    return a[a.length - 1][0];
  }
  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  gauss(): number {
    const u = 1 - this.next(), v = this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  fork(label: number): RNG { return new RNG(hashInts(this.s, label)); }
}
