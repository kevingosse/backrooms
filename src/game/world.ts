/** The pile of sheets: who exists, who is linked to whom, and building new ones ahead of the player. */
import workerSrc from 'worker:build/worker.ts';
import { Built } from '../build/built.ts';
import { IDENT, Iso, isoInv } from '../core/iso.ts';
import { hashInts } from '../core/rng.ts';
import { shut } from '../gen/cabin.ts';
import { SheetSpec, entryFrom } from '../gen/make.ts';
import { GpuSheet, Renderer } from '../render/renderer.ts';
import { HingeInfo, Sheet } from '../world/sheet.ts';

export interface Place {
  id: number; spec: SheetSpec; g: GpuSheet | null; s: Sheet | null;
  failed: boolean;
  /** how often it could not be built */
  tries: number;
  /** hinge key -> place on the other side and the isometry from here to there */
  links: Map<number, { to: number; T: Iso }>;
  /** where this sheet currently sits in the frame the micro-textures live in */
  free: Iso;
  used: number; keep: boolean; born: number;
  /** has the player ever been here? */
  visited: boolean;
}

export class World {
  places = new Map<number, Place>();
  private next = 1; private jobs: { p: Place; prio: number }[] = []; private idle: Worker[] = []; private busy = new Map<Worker, Place>();
  onReady: (p: Place) => void = () => {};
  /** decides what lies behind a hinge nobody has walked through yet */
  plan: (from: Place, h: HingeInfo) => SheetSpec = () => { throw new Error('no planner'); };
  built = 0; buildMs = 0;
  /** why places could not be built at first, for the tests */
  refused: string[] = [];

  /** workers need the main thread to get going, so do not block it before this */
  alive: Promise<void>; private woke: () => void = () => {};
  /** set once the GPU side is up; sheets can be ordered before that */
  R!: Renderer;
  constructor(threads: number) {
    const url = URL.createObjectURL(new Blob([workerSrc], { type: 'text/javascript' }));
    let up = 0, lost = 0; this.alive = new Promise((ok) => { this.woke = () => { if (++up === threads) ok(); }; setTimeout(ok, 700); });
    // a page may be forbidden to start threads one way or the other, depending on who serves it. An address must not have more than 2 MB (build.mjs keeps an eye on it), so only what has to be written differently is
    const address = (): string => 'data:text/javascript;charset=utf-8,' + workerSrc.replace(/[%#?\r\n\t]|[^\x20-\x7e]/gu, encodeURIComponent);
    const start = (plain: boolean): void => {
      let w: Worker, awake = false; const other = (): void => { if (!plain) start(true); else if (++lost === threads) this.broken = true; };
      try { w = new Worker(plain ? address() : url); } catch { other(); return; }
      w.onmessage = (e) => { if (e.data.id) this.done(w, e.data); else { awake = true; this.woke(); } };
      w.onerror = (e) => { if (awake) { console.error('worker: ' + e.message); return; } e.preventDefault(); this.idle = this.idle.filter((q) => q !== w); const p = this.busy.get(w); this.busy.delete(w); if (p) this.jobs.push({ p, prio: 9 }); other(); };
      this.idle.push(w); this.pump();
    };
    for (let i = 0; i < threads; i++) start(false);
  }
  /** no threads at all: then there will be no rooms */
  broken = false;

  get(id: number): Place | undefined { return this.places.get(id); }

  /** who has been here before */
  guests: string[] = [];
  /** what day it was when they went in. And what they have not seen yet, of what somebody has made from a description */
  today: [number, number, number] | null = null; told: (() => string[]) | null = null; away: (() => boolean) | null = null;
  request(spec: SheetSpec, prio = 0): Place {
    if (!spec.guests && this.guests.length) spec = { ...spec, guests: this.guests }; if (!spec.today && this.today) spec = { ...spec, today: this.today }; if (!spec.told && this.told) spec = { ...spec, told: this.told() }; if (spec.away === undefined && this.away) spec = { ...spec, away: this.away() };
    const p: Place = { id: this.next++, spec, g: null, s: null, failed: false, tries: 0, links: new Map(), free: IDENT, used: performance.now(), keep: false, born: performance.now(), visited: false };
    this.places.set(p.id, p); this.jobs.push({ p, prio }); this.pump(); return p;
  }
  /** a sheet that was built by hand */
  adopt(spec: SheetSpec, g: GpuSheet): Place { const p: Place = { id: this.next++, spec, g, s: g.b.sheet, failed: false, tries: 0, links: new Map(), free: IDENT, used: performance.now(), keep: true, born: performance.now(), visited: false }; this.places.set(p.id, p); return p; }
  private pump(): void {
    while (this.idle.length && this.jobs.length) {
      this.jobs.sort((a, b) => b.prio - a.prio); const j = this.jobs.shift()!, w = this.idle.pop()!; this.busy.set(w, j.p); w.postMessage({ id: j.p.id, spec: j.p.spec });
    }
  }
  private done(w: Worker, m: { id: number; built?: Built; error?: string }): void {
    const p = this.busy.get(w)!; this.busy.delete(w); this.idle.push(w); this.pump();
    if (m.error || !m.built) {
      const s = p.spec, again = this.places.has(p.id) && !s.own && !s.drift && ++p.tries < (s.lift ? 2 : 5); if (!this.places.has(p.id)) return;
      /* a room that does not fit is one thing, and something that broke another: that has to be seen, even if the next try works */ if (/(Type|Range|Reference)Error/.test(String(m.error))) console.error('sheet broke: ' + m.error);
      // nobody has seen it yet, so it may as well be another place. Unless it is a new version of one that exists: that has to be the same place or nothing
      if (again) { this.refused.push(String(m.error)); p.spec = { ...s, seed: hashInts(s.seed, p.tries, 41), ...(s.kin && p.tries > 1 ? { kin: s.kin.slice(0, -1) } : {}), /* one corridor in two hundred has so many bends that no hall without walls has room for it, wherever it is put */ ...(s.field && s.entry && /\D40x field entry/.test(String(m.error)) ? { field: undefined } : {}) }; this.jobs.push({ p, prio: 8 }); this.pump(); return; }
      p.failed = true; if (s.lift) this.refused.push(String(m.error)); else console.error('sheet failed: ' + m.error); return; // not every room can be copied, and then it is not
    }
    if (!this.places.has(p.id)) return; // evicted while building
    this.built++; this.buildMs += m.built.ms.gen + m.built.ms.mesh + m.built.ms.bake;
    this.ready.push({ p, b: m.built });
  }
  /** built sheets wait here so that at most one upload happens per frame */
  private ready: { p: Place; b: Built }[] = [];
  tick(): void { if (!this.R) return; const i = this.ready.findIndex((q) => !this.places.has(q.p.id) || this.R.can(q.b)); if (i < 0) return; const [q] = this.ready.splice(i, 1); if (!this.places.has(q.p.id)) return; q.p.s = q.b.sheet; q.p.g = this.R.upload(q.b); shut(q.p.s, true); this.onReady(q.p); }
  get pending(): number { return this.jobs.length + this.busy.size + this.ready.length; }

  /** make sure something exists behind every hinge of p */
  expand(p: Place, prio = 1): void {
    if (!p.s) return;
    for (const h of p.s.hinges) {
      const l = p.links.get(h.key), q = l && this.places.get(l.to);
      if (l && q && !q.failed) continue;
      if (!h.innerOpen) continue; // came from there; if it is gone, it is gone
      const spec = this.plan(p, h); spec.entry = entryFrom(p.s, h);
      const n = this.request(spec, prio); p.links.set(h.key, { to: n.id, T: IDENT }); n.links.set(h.key, { to: p.id, T: IDENT });
    }
  }
  /** isometry from a to b through hinge h, once b is built */
  link(a: Place, h: HingeInfo): { b: Place; T: Iso } | null {
    const l = a.links.get(h.key), b = l && this.places.get(l.to); if (!b || !b.s || !b.g || !a.s) return null;
    const k = b.s.hinges.find((q) => q.key === h.key); if (!k) return null;
    const T = h.innerOpen ? k.T! : isoInv(h.T!); return { b, T };
  }

  /** b is another version of a: it takes over all of a's doors. keepA leaves a usable until it is dropped. */
  replace(a: Place, b: Place, keepA = false): void {
    for (const [k, l] of a.links) { const old = b.links.get(k); if (old && old.to !== l.to) continue; b.links.set(k, { ...l }); const q = this.places.get(l.to), m = q && q.links.get(k >= 0 ? k : k % 2 ? k - 1 : k + 1); if (m && (k >= 0 || m.to === a.id)) m.to = b.id; } // below 0: stairs, and who is above me has me below
   
    b.used = a.used; b.keep = b.keep || a.keep; if (!keepA) this.drop(a);
  }
  drop(p: Place): void {
    this.jobs = this.jobs.filter((j) => j.p !== p); if (p.g) this.R.free(p.g); p.g = null; p.s = null; this.places.delete(p.id);
    for (const q of this.places.values()) for (const [k, l] of q.links) if (l.to === p.id) q.links.delete(k);
  }
  /** start over */
  clear(): void { this.jobs = []; this.ready = []; for (const p of [...this.places.values()]) this.drop(p); }
  /** p and everything one corridor away from it */
  around(p: Place): Set<number> { const near = new Set<number>([p.id]); for (const l of p.links.values()) near.add(l.to); return near; }
  /** sheets behind doors that were not taken: nobody has seen them, so nobody will miss them */
  forget(cur: Place, before: Place): void {
    const near = this.around(cur); near.add(before.id); for (const l of before.links.values()) near.add(l.to); for (const p of [...this.places.values()]) if (!p.visited && !p.keep && !near.has(p.id)) this.drop(p);
  }
  evict(cur: Place, max: number): void {
    const live = [...this.places.values()].filter((p) => p.g); if (live.length <= max) return;
    const near = this.around(cur);
    live.filter((p) => !p.keep && !near.has(p.id)).sort((a, b) => a.used - b.used).slice(0, live.length - max).forEach((p) => {
      this.drop(p);
    });
  }
  get gpuBytes(): number { let b = 0; for (const p of this.places.values()) if (p.g) b += p.g.bytes; return b; }
}
