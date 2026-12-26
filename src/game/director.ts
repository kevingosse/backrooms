/**
 * Decides what is behind the next corridor, which rooms secretly share a wall with a landmark, and when to
 * let go of the floor. It knows a hundred ways to move the player and spends most of its time not doing it.
 *
 * `cursor` is the one dial that matters: 0 = things change that you may never notice, 1 = you will work out
 * the trick within minutes.
 */
import { IDENT, Iso, isoCX, isoCZ, isoInv, isoMul } from '../core/iso.ts';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { RNG, hashInts } from '../core/rng.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../gen/attractors.ts';
import { Held, oclock } from '../gen/keep.ts';
import { AIRPORT, BIOMES, HOTEL, MALL, NEIGHBOURS, NIGHT, POOLS, STORAGE, STUDIO } from '../gen/biomes.ts';
import { DECKS } from '../gen/deck.ts';
import type { DriftSpec } from '../gen/drift.ts';
import { enclosed, endless } from '../gen/halls.ts';
import { KinSpec, STRAIGHT, SheetSpec, anchorWeight, bound, cutDoor, cutKept, pastOf, runs, straight, vacate } from '../gen/make.ts';
import { fits } from '../gen/store.ts';
import { NEW, WARES, type Ware, plain } from '../gen/wares.ts';
import { OVER } from '../gen/upside.ts';
import { DIPS } from '../gen/plunge.ts';
import { FLOORS } from '../gen/tiers.ts';
import { CabinStyle, cabinStyle } from '../gen/cabin.ts';
import { RotorStyle, rotorStyle } from '../gen/rotor.ts';
import { WellStyle, between, nextFloor, wellStyle } from '../gen/well.ts';
import { COATS } from '../world/mats.ts';
import { findAll } from '../world/match.ts';
import { CELL, CLOSE, EYE, HingeInfo, KinLink, Sheet, Stamp, extractStamp } from '../world/sheet.ts';
import { glasses } from '../world/glass.ts';
import { blind, turns, wind } from '../world/spiral.ts';
import { reached } from '../world/flood.ts';
import { within } from '../world/plunge.ts';
import { SLOTS } from '../world/vend.ts';
import { VisibleSet } from '../world/visible.ts';
import type { Left } from './coat.ts';
import type { Tub } from './laundry.ts';
import { type Fate, SELF, type Stock } from './vend.ts';
import type { Game, SwapRecord } from './game.ts';
import type { Pose } from '../render/renderer.ts';
import { Hole, NEXT, Other } from './peep.ts';
import type { Place } from './world.ts';

export interface Landmark {
  /** place: where it is. next: the version being built. moves: next is not this place again but the same room in another neighbourhood */
  id: string; place: Place; next: Place | null; moves: boolean; rev: number;
  /** seconds of game time; -1 = never. sight: when it was last really on screen (being pulled there counts as seen, but not as sight) */
  sight: number; seen: number; first: number; left: number; visits: number; pulls: number;
  /** how many visits have been answered with a new version */
  done: number;
  /** anchors used recently, so the same wall is not used twice in a row */
  used: number[];
  /** the mirror: were what is in it and what is in front of it the other way round when they first saw it, for the side they were on then? */
  odd?: boolean;
  /** when it was put back after it had been washed, see game/laundry.ts */
  washed?: number;
}
export interface Note { t: number; what: string }

/** the floors above and below, among the links of a place that has a stairwell */
const UP = -1, DOWN = -2;
/** and where the stairs that go round lead */
const TOP = -3, DEEP = -4;
/** places that play a trick of their own, and are left alone with it */
/** what one may put in the machine: it has to have walls, no water and nothing in it that shows something else */
const WASH = new Set(['dog', 'house', 'stairs', 'garden', 'waiting', 'lamp', 'dinner', 'birthday', 'parts', 'bed', 'doors', 'car', 'desk', 'elephant', 'window', 'school', 'booth']);
const still = (p: Place): boolean => !!(p.spec.loop || p.spec.field);
/** so many floors besides the one they are on: four further down can be seen and five further up, and one more is ready for whoever goes on */
const ROUND = 10;

export class Director {
  cursor = 0.5; r: RNG; marks = new Map<string, Landmark>(); private order: string[]; private n = 0; private loops = 0;
  /** what has become of a place: the one that took over from it, and how far the landmark in it was shifted */
  private heir = new Map<number, { to: number; by: Iso }>();
  log: Note[] = []; enabled = { lure: true, natural: true, drift: true, loop: true };
  /** game time of the last pull / drift, and when the next one is allowed */
  private nextPull = 45; private nextDrift = 25; private room = -1; private roomT = 0; private armed = false; private takes = false; private steady = 0; private lastYaw = 0; private dir = 0; private swing = 0; private swingT = 0; private last = 0; susp = 0;
  private known = new Set<number>(); private knownAt = new Map<number, number>(); private knownPlace = -1; private variant: { p: Place; of: Place; log: string } | null = null; private scan = 0; laps = 0;
  pulls = 0; pushes = 0; drifts = 0; private V = new VisibleSet();

  /** ever: what is already on their list, from this walk or an earlier one */
  constructor(private G: Game, public seed: number, private ever: { has(id: string): boolean; missing(start: string): string[] } = { has: () => false, missing: () => [] }) {
    this.no = 2 + (hashInts(seed, 95) % 8); this.r = new RNG(hashInts(seed, 99)); this.order = this.r.shuffle(ATTRACTOR_IDS.filter((i) => i !== 'dog')); G.W.told = () => this.ever.missing('made-'); G.W.away = () => (this.marks.get('parts')?.rev ?? 0) > 3; const holes = new RNG(hashInts(seed, 98)); G.W.plan = (from, h) => (holes.chance(0.3) ? { ...this.plan(from, h), low: 1 } : this.plan(from, h)); G.think = (dt) => this.think(dt); G.wait = (sec) => { const t = this.t + sec; this.nextPull = Math.max(this.nextPull, t); this.nextLead = Math.max(this.nextLead, t); this.nextDrift = Math.max(this.nextDrift, t); }; G.onSwap = (r, a, b) => this.swapped(r, a, b); G.sunk = (a, b, n) => this.sunk(a, b, n); G.climbed = (a, b, up) => this.gotOff(a, b, up); G.off = (a, b, n) => this.off(a, b, n); G.W.onReady = (p) => this.ready(p); G.behindDoor = (h) => this.behindDoor(h); G.glass = () => { const g = this.glasses.get(G.cur.id); return g && g.g ? g : null; }; G.feed = (p) => this.feed(p); G.known = () => [...this.marks.values()].filter((l) => l.first >= 0 && l.place.g).map((l) => ({ id: l.id, p: l.place })); G.eye = (p) => this.eye(p); G.unseen = () => this.promise(); G.tub = (rev, done) => this.tub(rev, done); G.stock = (p) => this.stock(p); G.dropped = (p) => this.dropped(p); G.sold = (p, id) => this.sold(p, id);
  }
  say(what: string): void { this.log.push({ t: this.G.time, what }); if (this.log.length > 200) this.log.shift(); }
  get t(): number { return this.G.time; }
  markOf(p: Place | undefined | null): Landmark | null { const a = p && p.spec.attractor; return (a && a.rev < 1000 && this.marks.get(a.id)) || null; }
  /** the sheet that stands for place `id` today: it may have been rebuilt or have moved since. by: from the old coordinates to the new ones */
  /** what has been in place a is in place b from now on. b is where it ends, so nobody can ever be led round in a circle */
  private follows(a: number, b: number, by: Iso): void { if (a === b) return; this.heir.delete(b); this.heir.set(a, { to: b, by }); }
  trace(id: number): { p: Place | undefined; by: Iso } { let by = IDENT; for (let h = this.heir.get(id); h; h = this.heir.get(id)) { id = h.to; by = isoMul(h.by, by); } return { p: this.G.W.get(id), by }; }
  now(id: number): Place | undefined { return this.trace(id).p; }
  /** the way from landmark room to landmark room when it has moved from a to b */
  private shift(a: Sheet, b: Sheet): Iso { return { k: 0, tx: (b.tags.ax as number) - (a.tags.ax as number), tz: (b.tags.az as number) - (a.tags.az as number) }; }
  /** where the landmark receives people: at its new address, once it has one */
  private home(l: Landmark): Place { return l.moves && l.next?.g ? l.next : l.place; }
  /** where a room that was made from a landmark leads. The new address comes first; where that does not look the same, the old one still may */
  leads(k: KinLink): { l: Landmark; b: Place; T: Iso }[] {
    if (k.lead) return []; const q = k.target < 0 ? { p: this.G.cur, by: IDENT } : this.trace(k.target), l = this.markOf(q.p), b = q.p; if (!b || !b.g || !l) return []; const T = isoMul(q.by, isoInv(k.T)), h = this.home(l), o = [{ l, b, T }]; if (h !== b && b === l.place) o.unshift({ l, b: h, T: isoMul(this.shift(b.s!, h.s!), T) }); return o;
  }

  // ---------------------------------------------------------------- something new
  // Being put back is only fun on the way to somewhere. So it keeps count of what they have not met yet (areas, landmarks, the
  // corridor without an end). The longer the last new thing is ago, the more it turns everything round: rooms they know leave
  // them alone, doors they have been through no longer lead back, and the room they are standing in turns out to be somewhere else.
  /** what has been new so far, and when that was last */
  met: Note[] = []; private inArea = new Map<number, number>();
  /** the areas they have seen without any walls, and when */
  private wide = new Map<number, number>();
  /** is it time for this area to turn out to be endless? */
  private vast(b: number): boolean { const at = this.wide.get(b); return this.enabled.loop && endless(b) && (at == null || this.t - at > 1200) && ![...this.G.W.places.values()].some((q) => q.spec.field && !q.visited); }
  /** places that have a copy of a room of the present one, right outside something unseen. whole: of all of it, not just of corners */
  private ahead: { p: Place; from: number; room: number; whole: boolean; t: number; key: string }[] = []; private nextLead = 0; /** rooms that cannot be copied */ private stuck = new Set<string>(); ledOn = 0;
  /** new things since they were last put back. After two it is time for something they know */
  private owed = 0;
  private fresh(what: string): void { this.owed++; this.met.push({ t: this.t, what }); this.say('something new: ' + what); }
  /** 0 = they have only just found something, 1 = it is high time. The first things come quickly, later ones take longer. wait: what it will be in so many seconds */
  stale(wait = 0): number { const n = this.met.length, last = n ? this.met[n - 1].t : 0, k = Math.min(n, 24); return clamp((this.t + wait - last - 45 - 3 * k) / (60 + 3 * k), 0, 1); }
  /** which halls of its area would be worth having there: those they have never been in, in this walk or any other */
  private wish(spec: SheetSpec): void {
    const l = this.ever.missing(`hall-${spec.biome}-`); if (l.length) spec.want = l; if ([MALL, HOTEL, AIRPORT].includes(spec.biome) && new RNG(hashInts(spec.seed, 97)).chance(this.G.band.owed ? 0.6 : this.G.band.new ? 0.45 : 0.1)) spec.first = ['loud']; // where there is music, somebody has to make it
    if (spec.biome !== STORAGE) return; const some = BIOMES.map((_, b) => b).filter((b) => fits(b)), a = this.r.weighted(some.map((b) => [b, this.worth(b)] as const)); spec.kept = [a, this.r.weighted(some.filter((b) => b !== a).map((b) => [b, this.worth(b)] as const))];
  }
  private unseen(id: string): boolean { return !((this.marks.get(id)?.first ?? -1) >= 0); }
  /** what an area is worth to them. Never seen beats everything, then what they have been away from for longest. What already waits behind some door counts less */
  private worth(b: number): number { const at = this.inArea.get(b); let n = 0; for (const q of this.G.W.places.values()) if (!q.visited && q.spec.biome === b) n++; return (at == null ? (this.ever.has('a' + b) ? 4 : 7) : clamp((this.t - at) / 480, 0.04, 1)) / (1 + 2 * n); }
  /** the area to go on with from `from`: what fits, but above all what is worth it */
  private area(from: number, old: number): number { return this.r.weighted(BIOMES.map((_, b) => [b, (NEIGHBOURS[from].find((q) => q[0] === b)?.[1] ?? 0.8) * Math.pow(this.worth(b), 1 + old)] as const)); }
  /** landmarks to put into a new place. One they have walked past without noticing is as good as new */
  /** a room they have not been to, for somebody to show it to them. It is the one they will come to next. If there is none left: one of those they know, as it will be when they are there again */
  private promised = ''; /** never seen before. If they have been shown it, it is exactly that one */ private newly(id: string): NonNullable<SheetSpec['attractor']> { return { id, rev: 0, ...(id === this.promised || this.shown.has(id) ? { seed: hashInts(this.seed, 96) } : {}), ...this.held(id, 0) }; }
  /** what is kept for them where things are kept, see gen/keep.ts: what they have come across, and when, and what is next: that is what is behind some door already, and then all the others in their order */
  private held(id: string, rev: number): { held?: Held; stock?: string[]; fell?: number } {
    const side = this.fallen.get(id), fell = side === undefined ? {} : { fell: side }; if (id === 'vend') return { ...fell, stock: this.wares(rev) }; if (id !== 'stored') return fell; const G = this.G, now = G.late() / 1000, had = [...this.marks.values()].filter((l) => l.first >= 0 && l.id !== id).sort((a, b) => a.first - b.first).map((l): [string, string] => [l.id, oclock(now + l.first - this.t)]);
    const old = this.order.filter((q) => q !== id && this.ever.has('mark-' + q) && !had.some((h) => h[0] === q)).slice(0, Math.max(0, 4 - had.length)).map((q): [string, string] => [q, 'BEFORE']), near = [...G.W.places.values()].filter((p) => !p.visited && !p.failed && p.spec.attractor && this.unseen(p.spec.attractor.id)).sort((a, b) => a.id - b.id).map((p) => p.spec.attractor!.id);
    return { held: { had: [...old, ...had], next: [...new Set([...near, ...(G.W.places.size ? this.left(G.cur) : [])])].filter((q) => q !== id && !old.some((h) => h[0] === q)).slice(0, 2), now: oclock(now), soon: oclock(now + this.r.irange(150, 330)), ...(G.kept.stood ? { stood: G.kept.stood } : {}) } };
  }
  /** they have come across something else since it was put together */
  private behind(l: Landmark): boolean { const h = l.place.spec.attractor!.held; if (l.id !== 'stored' || !h || l.rev > 3) return false; let n = 0; for (const q of this.marks.values()) if (q.first >= 0 && q !== l) n++; return n > h.had.filter((q) => q[1] !== 'BEFORE').length; }
  private promise(): { id: string; p: Place } | null {
    const W = this.G.W, /* one of them is nothing without what is outside of it, and no camera shows that */ id = this.left(this.G.cur).filter((q) => q !== 'stored' && q !== 'den' && q !== 'vend')[0], l = id ? null : this.r.pick([...this.marks.values()].filter((q) => q.first >= 0 && q.id !== 'control' && q.id !== 'den' && q.place.s) as (Landmark | null)[]); if (!id && !l) return null; const p = W.request(l ? { ...l.place.spec, own: l.place.s!.twins as KinSpec[] | undefined, attractor: { ...l.place.spec.attractor!, rev: l.rev + 1 } } : { seed: hashInts(this.seed, 96), biome: ATTRACTORS[id].biome, exits: 3, weird: 0.5, attractor: { id, rev: 0, seed: hashInts(this.seed, 96) } }, 5);
    p.visited = true; p.used = performance.now(); if (id) this.promised = id; return { id: id ?? l!.id, p }; // nobody will ever be in there, so it does not wait for them
  }
  /** which of those rooms they have not seen. One of them is not for those who have never looked into what it is, and one only for those who know a few of the others */
  private left(here: Place): string[] { const w = new Set<string>(); for (const q of this.G.W.places.values()) if (q.spec.attractor && (!q.visited || q === here)) w.add(q.spec.attractor.id); const l = this.order.filter((id) => !w.has(id) && this.unseen(id) && (id !== 'den' || this.G.den.known || this.ever.has('band-look')) && (id !== 'vend' || [...this.marks.values()].filter((q) => q.first >= 0 && WARES[q.id]).length > 2)), old = l.filter((id) => this.ever.has('mark-' + id)); return [...l.filter((id) => !old.includes(id)), ...old].sort((a, b) => +(b === this.promised) - +(a === this.promised)); }

  /** the opposite of being put back: they look at nothing but the room they are in, and when they walk out of it they are where they have never been */
  private lead(): boolean {
    const G = this.G, W = G.W, p = G.cur, s = p.s!, t = this.t, c = this.cursor, room = s.room[G.cell], b = G.roomBiome(), at = this.inArea.get(b);
    if (at == null || t - at > 480) this.fresh(BIOMES[b].name); this.inArea.set(b, t);
    this.ahead = this.ahead.filter((a) => { const q = W.get(a.p.id); if (q && !q.failed && this.now(a.from) === p && t - a.t < 120) return true; if (q?.failed) this.stuck.add(a.key); if (q && q !== p) W.drop(q); return false; });
    const old = this.stale(), wide = !!p.spec.field; if (!this.enabled.lure || !old || t < this.nextLead || p.spec.loop || (wide && this.roomT < 20) || (this.owed > 1 && old < 0.7 && this.found().length)) return false;
    if (this.roomT > 1.5 && this.steady >= lerp(0.3, 0, c)) for (const a of this.ahead) for (const k of a.p.g ? a.p.s!.kins : []) {
      if (k.target !== a.from) continue; const o = this.trace(k.target), T = isoMul(k.T, isoInv(o.by)); if (!G.same(a.p, T)) continue;
      this.ahead = this.ahead.filter((q) => q !== a); a.p.spec = { ...a.p.spec, kin: [...(a.p.s!.cut as KinSpec[]), ...(a.p.spec.kin ?? [])], lift: undefined }; G.swap(a.p, T, 'new', BIOMES[a.p.spec.biome].name); this.ledOn++; this.nextLead = t + 40; this.nextPull = Math.max(this.nextPull, t + 15); this.say('led on to ' + (a.p.spec.field ? 'endless ' : '') + BIOMES[a.p.spec.biome].name + (a.p.spec.attractor ? ', ' + a.p.spec.attractor.id : '')); return true;
    }
    // corners first: turning round is the better surprise. If that takes too long, all of the room
    const mine = this.ahead.filter((a) => a.room === room), key = (w: boolean): string => p.spec.seed + '|' + room + '|' + w, whole = !wide && (old > 0.6 || mine.length > 0 || this.stuck.has(key(false))); if (this.stuck.has(key(whole)) || this.roomT < 2.5 || W.pending > 1 || this.ahead.length > 2 || (wide && mine.length > 1) || mine.some((a) => a.whole || t - a.t < 12) || s.rooms.find((q) => q.id === room)?.kind === 'hinge' || s.rooms.find((q) => q.id === room)?.kept?.k === 'room' || (!wide && bound(s, room))) return false;
    // it can also turn out that this room has no other walls, and nor has anything else
    const lift = { s, id: p.id, room, whole, n: wide ? 3 : 2, ...(wide ? { near: CLOSE, at: [G.P.x, G.P.z] as [number, number] } : {}) }, odd = key(whole) + '|w'; if (!wide && !enclosed(s.rooms.find((q) => q.id === room)?.hall) && !this.stuck.has(odd) && this.vast(b) && this.r.chance(this.wide.size ? 0.3 : 0.6)) { this.ahead.push({ p: W.request({ seed: hashInts(this.seed, ++this.n, 7), biome: b, exits: 3, weird: 0.6, field: true, lift: { s, id: p.id, room, whole, n: 2, near: CLOSE } }, 3), from: p.id, room, whole, t, key: odd }); return false; }
    // or that there never was more of it than this
    if (!wide && this.ledOn > 0 && !this.inArea.has(STUDIO) && ![...W.places.values()].some((q) => q.spec.biome === STUDIO && !q.visited) && this.r.chance(this.ever.has('a' + STUDIO) ? 0.25 : 0.8)) { const spec: SheetSpec = { seed: hashInts(this.seed, ++this.n, 7), biome: STUDIO, exits: 3, weird: 0.6, want: ['stage'], lift: { ...lift, tight: true } }; this.share(spec, this.found(), 2); this.ahead.push({ p: W.request(spec, 3), from: p.id, room, whole, t, key: key(whole) }); return false; }
    // now and then there is no landmark in it, but one of those openings that go through all of them, or that lift, or that ceiling, or that pool, or those stairs, as long as they have not come across one
    const pit = !wide && this.ledOn > 1 && !this.ever.has('sunk') && !this.G.deep.met.sunk && this.n - this.pits > 5 && this.r.chance(0.3); if (pit) this.pits = this.n; const chain = !pit && !wide && this.ledOn > 1 && !this.ever.has('belt') && !this.G.belt.met.in && this.n - this.belts > 5 && this.r.chance(0.3); if (chain) this.belts = this.n;
    const over = !pit && !chain && !wide && this.ledOn > 1 && !this.ever.has('up') && !this.G.upside.met.over && this.n - this.overs > 5 && this.r.chance(0.3); if (over) this.overs = this.n;
    const dip = !pit && !chain && !over && !wide && this.ledOn > 1 && !this.ever.has('dip') && !this.G.plunge.met.in && this.n - this.dips > 5 && this.r.chance(0.3); if (dip) this.dips = this.n;
    const tier = !pit && !chain && !over && !dip && !wide && this.ledOn > 1 && !this.ever.has('tier') && !this.G.deep.met.floor && this.n - this.tiers > 5 && this.r.chance(0.3); if (tier) this.tiers = this.n;
    const l = pit || chain || over || dip || tier ? [] : this.left(p), id = l[0] && l[0] === this.promised ? l[0] : this.G.den.first && l.includes('den') ? 'den' : l.length ? this.r.weighted(l.map((q) => [q, this.worth(ATTRACTORS[q].biome) * (this.ever.has('mark-' + q) ? 1 : 2.5)] as const)) : null, spec: SheetSpec = { seed: hashInts(this.seed, ++this.n, 7), biome: id ? ATTRACTORS[id].biome : over || dip ? this.r.weighted((over ? OVER : DIPS).map((b) => [b, this.worth(b)] as const)) : this.area(p.spec.biome, 1), exits: 3, weird: clamp(0.4 + (t / 60) * 0.015 + c * 0.15, 0.2, 1), lift };
    this.wish(spec); if (id) spec.attractor = this.newly(id); if (pit || chain || over || dip || tier) { if (pit) spec.shaft = this.no; else if (chain) spec.belt = this.no; else if (over) spec.upside = true; else if (dip) spec.plunge = true; else spec.tier = this.no; spec.exits = 2; } this.share(spec, this.found(), 2); this.amend(spec); this.ahead.push({ p: W.request(spec, 3), from: p.id, room, whole, t, key: key(whole) }); return false;
  }
  /** a room that has been put away behind a door that rolls up, and the place it was taken from, with the same room in it. And those that have had their turn */
  private shelf: { key: string; p: Place; from: number; room: number } | null = null; private shelved = new Set<string>();
  /** they are in there, and look at anything but the way they came in: then that is where they are, and it is shut */
  private shelve(): boolean {
    const G = this.G, W = G.W, p = G.cur, s = p.s!, P = G.P; let o = this.shelf; const off = (): void => { const q = this.shelf; this.shelf = null; o = null; if (q && W.get(q.p.id) === q.p) { q.p.keep = false; if (q.p !== p && !q.p.visited) W.drop(q.p); } };
    if (o && (W.get(o.p.id) !== o.p || o.p.failed || this.now(o.from) !== p)) { if (o.p.failed) this.shelved.add(o.key); off(); } if (!s.rooms.some((q) => q.kept?.k === 'room') || still(p)) return false;
    if (!o) {
      if (!this.enabled.lure || W.pending > 1) return false; let R: Sheet['rooms'][number] | null = null, bd = 12, key = ''; for (const q of s.rooms) { if (q.kept?.k !== 'room') continue; const n = `${p.spec.seed} ${q.id}`, d = Math.hypot(P.x - clamp(P.x, q.x0 * CELL, (q.x1 + 1) * CELL), P.z - clamp(P.z, q.z0 * CELL, (q.z1 + 1) * CELL)); if (d < bd && !this.shelved.has(n)) { bd = d; R = q; key = n; } }
      if (!R) return false; const kin = cutKept(s, p.id, R.id); if (!kin.length) { this.shelved.add(key); return false; } const b = R.biome, id = this.left(p).find((q) => ATTRACTORS[q].biome === b), spec: SheetSpec = { seed: hashInts(this.seed, ++this.n, 9), biome: b, exits: 3, weird: clamp(0.4 + (this.t / 60) * 0.015 + this.cursor * 0.15, 0.2, 1) };
      this.wish(spec); if (id) spec.attractor = this.newly(id); this.share(spec, this.found(), 1); spec.kin = [...kin, ...(spec.kin ?? [])]; const q = W.request(spec, 6); q.keep = true; this.shelf = { key, p: q, from: p.id, room: R.id }; return false;
    }
    /* they have gone in and had a look, and nobody is behind them any more. Whoever turns round before that sees the corridor they have come from */
    const K = s.rooms.find((q) => q.id === o!.room)?.kept; if (!o.p.g || !o.p.s || !K || s.room[G.cell] !== o.room || this.roomT < lerp(3.2, 1.4, this.cursor) || K.at.some((a) => Math.hypot(P.x - ((a % s.w) + 0.5) * CELL, P.z - (Math.floor(a / s.w) + 0.5) * CELL) < 2.1)) return false; const k = o.p.s.kins.find((q) => q.lead && q.target === o!.from), b = k && this.trace(k.target); if (!k || b!.p !== p) { this.shelved.add(o.key); off(); return false; }
    const T = isoMul(k.T, isoInv(b!.by)), q = o.p; if (!G.same(q, T)) return false; this.shelf = null; this.shelved.add(o.key); q.keep = false; this.ledOn++; this.nextLead = Math.max(this.nextLead, this.t + 45); this.nextPull = Math.max(this.nextPull, this.t + 30); this.nextDrift = Math.max(this.nextDrift, this.t + 20); this.say('put away with the others, in ' + BIOMES[q.spec.biome].name); G.swap(q, T, 'new', BIOMES[q.spec.biome].name); G.kept.shut(); return true;
  }
  /** the door they are looking at, and the place that has been built with the same one in it. And those that cannot be copied */
  private door: { key: string; p: Place; from: number } | null = null; private only = new Set<string>();
  /** what is on the other side of a door that does not open. Undefined: that is being built. Null: nothing, there is no other door like this one */
  private behindDoor(h: Hole): Other | null | undefined {
    const W = this.G.W, p = this.G.cur, s = p.s!, key = `${p.spec.seed} ${h.p.x} ${h.p.z}`; if (this.only.has(key) || p.spec.loop || p.spec.field) return null;
    const no = (): null => { this.only.add(key); drop(); return null; }, drop = (): void => { const o = this.door; this.door = null; if (o && W.get(o.p.id) === o.p) { o.p.keep = false; if (o.p !== p && !o.p.visited) W.drop(o.p); } }; if (this.door && (this.door.key !== key || W.get(this.door.p.id) !== this.door.p)) drop();
    if (!this.door) {
      const cut = cutDoor(s, p.id, h.x + h.nx * NEXT, h.z + h.nz * NEXT, Math.atan2(-h.nx, h.nz)); if (!cut.length) return no(); const l = this.left(p), id = l.length && this.r.chance(0.35) ? this.r.pick(l) : null, spec: SheetSpec = { seed: hashInts(this.seed, ++this.n, 8), biome: id ? ATTRACTORS[id].biome : this.area(p.spec.biome, 1), exits: 3, weird: clamp(0.4 + (this.t / 60) * 0.015 + this.cursor * 0.15, 0.2, 1) };
      this.wish(spec); if (id) spec.attractor = this.newly(id); this.share(spec, this.found(), 1); spec.kin = [...cut, ...(spec.kin ?? [])]; const q = W.request(spec, 7); q.keep = true; this.door = { key, p: q, from: p.id }; return undefined;
    }
    const o = this.door; if (o.p.failed) return no(); if (!o.p.g || !o.p.s) return undefined; const k = o.p.s.kins.find((q) => q.lead && q.target === o.from), b = k && this.trace(k.target); if (!k || b!.p !== p) return no();
    return { p: o.p, T: isoMul(k.T, isoInv(b!.by)), go: () => { this.door = null; o.p.keep = false; this.ledOn++; this.nextLead = Math.max(this.nextLead, this.t + 40); this.nextPull = Math.max(this.nextPull, this.t + 25); this.nextDrift = Math.max(this.nextDrift, this.t + 12); this.say('through a door to ' + BIOMES[o.p.spec.biome].name); } };
  }
  /** back in a place they know: when nothing new has turned up for a while, its doors lead somewhere else now. Except for the one they have just come through */
  private reroute(p: Place, from: Place): void {
    const W = this.G.W, old = this.stale(60); let n = 0; for (const h of p.s!.hinges) {
      const q = W.get(p.links.get(h.key)?.to ?? -1); if (!h.innerOpen || !q || q === from || !this.r.chance(old)) continue; const a = q.spec.attractor;
      if (q.visited) p.links.delete(h.key); else if (!(a && this.unseen(a.id)) && this.t - (this.inArea.get(q.spec.biome) ?? -999) < 300) W.drop(q); else continue; n++;
    }
    if (n) W.expand(p);
  }

  // ---------------------------------------------------------------- planning

  /** the first room: you start in front of a description, with the thing behind you */
  begin(was?: { id: string; rev: number } | null): Place {
    const id = was && ATTRACTORS[was.id] && was.id !== 'spiral' ? was.id : 'dog', A = ATTRACTORS[id], rev = was ? Math.min(Math.max(0, was.rev) + 1, A.revs - 1) : 0; if (id !== 'dog') this.order = this.r.shuffle([...this.order.filter((i) => i !== id), 'dog']);
    const p = this.G.W.request({ seed: hashInts(this.seed, 1), biome: A.biome, exits: 3, weird: 0.45, start: true, twins: 2, attractor: { id, rev, ...this.held(id, rev) } }, 10); p.keep = true; this.add(id, p).rev = rev; return p;
  }
  /** what they saw last of the places that keep happening */
  get latest(): Landmark | null { let b: Landmark | null = null; for (const l of this.marks.values()) if (l.sight >= 0 && (!b || l.sight > b.sight)) b = l; return b; }
  private add(id: string, p: Place): Landmark { const l: Landmark = { id, place: p, next: null, moves: false, rev: 0, sight: -1, seen: -1, first: -1, left: -1, visits: 0, pulls: 0, done: 0, used: [] }; this.marks.set(id, l); return l; }

  private found(from?: Place): Landmark[] { return [...this.marks.values()].filter((l) => (l.first >= 0 || l.place === from) && this.home(l).s?.anchors.length); }

  /** the last word on what is going to be built. A test may have its own */
  amend(spec: SheetSpec): SheetSpec { return spec; }
  /** shaft: it is another storey of the one that goes through all of them. well: it has to have this stairwell. head: the stairs that go round come out there. cabin: the lift stops there. rotor: the door that goes round is there. belt: and there the lift does not stop. plunge: they come up there. tier: it is one more floor with those stairs in it */
  private plan(from: Place, h?: HingeInfo, well?: WellStyle, head = false, cabin?: CabinStyle, rotor?: RotorStyle, shaft: false | 'shaft' | 'belt' | 'plunge' | 'tier' = false): SheetSpec { const s = this.amend(shaft ? this.storey(from, shaft) : this.next(from, h, well, head, cabin, rotor)); if (this.G.flip && !s.loop && !s.field && this.n - this.panes > 2) s.glass = true; /* whoever is on the wrong side comes past a mirror more often, see ready() */ return s; }
  private next(from: Place, _h?: HingeInfo, well?: WellStyle, head = false, cabin?: CabinStyle, rotor?: RotorStyle): SheetSpec {
    const r = this.r, seed = hashInts(this.seed, ++this.n, 7), c = this.cursor;
    const here = from.spec.attractor; if (here && here.rev < 1000 && !this.marks.has(here.id)) this.add(here.id, from); // they are about to see it
    const known = this.found(from), mins = this.t / 60, cast = 3 + Math.floor(mins / 1.8), old = this.stale(60); // it will take them about a minute to get there
    let biome = this.area(from.spec.biome, old); for (let i = 0; i < 6 && head && biome === POOLS; i++) biome = this.area(from.spec.biome, old); // anywhere but where they come from
    const spec: SheetSpec = { seed, biome, exits: 3, weird: clamp(0.35 + mins * 0.015 + c * 0.15 + r.range(-0.1, 0.2), 0.2, 1) }; this.wish(spec);
    // what has fallen out of the machine is what there is now, whichever way they go
    const down = this.beside?.p === from ? this.beside.id : here?.id === 'vend' && here.fell === undefined && this.bought.length ? this.bought[this.sent++ % this.bought.length] : ''; if (down && !well && !head && !cabin && !rotor) { const id = down; if (this.beside?.p === from) this.beside = null; spec.biome = this.area(ATTRACTORS[id].biome, old); this.wish(spec); spec.attractor = this.again(id); spec.twins = 2; this.share(spec, known.filter((l) => l.id !== id), 2); return spec; }
    // now and then a corridor that does not end
    const ride = runs(biome) && this.ever.missing('loop-ride').length > 0; // they have not been on one of those yet
    if (!well && !head && !cabin && !rotor && this.enabled.loop && !still(from) && this.n > 5 && this.loops * 9 < this.n && r.chance((STRAIGHT[biome][0] ? 0.3 : 0.18) + (this.loops ? 0 : 0.4 * old) + (ride ? 0.3 : 0))) { this.loops++; return { ...spec, loop: true, climb: straight(biome, r, ride ? 3 : 1) }; }
    // or a hall without walls. The first one is worth waiting for, but not for ever
    if (!well && !head && !cabin && !rotor && !still(from) && this.n > 6 && this.vast(biome) && r.chance(0.12 + 0.3 * old)) return { ...spec, field: true };
    // or a stairwell, which is one more way out, and in
    if (well) spec.well = well; else if (head) spec.head = true; else if (cabin) spec.cabin = cabin; else if (rotor) spec.rotor = rotor; else if (this.enabled.loop && this.n > 3 && this.n - this.wells > 5 && r.chance(this.wells < 0 ? 0.3 + 0.3 * old : 0.16)) { spec.well = wellStyle(biome, r); this.wells = this.n; }
    // or a hole in the floor, with stairs in it. They go down to the water
    else if (!rotor && this.enabled.loop && this.n > 4 && this.n - this.holes > 6 && biome !== POOLS && r.chance(this.unseen('spiral') ? 0.1 + 0.2 * old : 0.05)) { spec.head = true; this.holes = this.n; }
    // or an opening in the floor, and what is below it is somewhere else
    else if (!rotor && this.enabled.loop && this.n > 5 && this.n - this.pits > 7 && r.chance(this.ever.has('sunk') || this.G.deep.met.sunk ? 0.07 : 0.16 + 0.26 * old)) { spec.shaft = this.no; this.pits = this.n; }
    // or a lift that does not stop anywhere
    else if (!rotor && this.enabled.loop && this.n > 5 && this.n - this.belts > 7 && r.chance(this.ever.has('belt') || this.G.belt.met.in ? 0.08 : 0.16 + 0.26 * old)) { spec.belt = this.no; this.belts = this.n; }
    // or a corridor that does not care which way up it is, and behind it a hall
    else if (!rotor && this.enabled.loop && OVER.includes(biome) && this.n > 5 && this.n - this.overs > 7 && r.chance(this.ever.has('up') || this.G.upside.met.over ? 0.08 : 0.16 + 0.26 * old)) { spec.upside = true; this.overs = this.n; }
    // or a pool in the middle of a room that has nothing to do with it, and it goes on down
    else if (!rotor && this.enabled.loop && DIPS.includes(biome) && this.n > 5 && this.n - this.dips > 7 && r.chance(this.ever.has('dip') || this.G.plunge.met.in ? 0.08 : 0.16 + 0.26 * old)) { spec.plunge = true; this.dips = this.n; }
    // or an opening with stairs in it, from one floor to the next, and every one of them is somewhere else
    else if (!rotor && this.enabled.loop && this.n > 5 && this.n - this.tiers > 7 && r.chance(this.ever.has('tier') || this.G.deep.met.floor ? 0.08 : 0.16 + 0.26 * old)) { spec.tier = this.no; this.tiers = this.n; } if (spec.well || spec.head || spec.shaft || spec.belt || spec.upside || spec.plunge || spec.tier) spec.exits = 2;
    // or a lift, and that one goes
    else if (!cabin && !rotor && this.enabled.loop && this.n > 5 && this.n - this.lifts > (this.G.lift.rides || this.ever.has('lift-goes') ? 5 : 2) && r.chance(this.G.lift.rides ? 0.12 : (this.ever.has('lift-goes') ? 0.2 : 0.42) + 0.3 * old)) spec.cabin = this.cab ??= cabinStyle(new RNG(hashInts(this.seed, 97))); if (spec.cabin) this.lifts = this.n;
    // or a door that goes round. There are halls on its other side, and one more every time
    else if (!rotor && !spec.well && !spec.head && !spec.shaft && !spec.belt && !spec.upside && !spec.plunge && !spec.tier && this.enabled.loop && this.n > 4 && this.n - this.mills > (this.G.rotor.rides || this.ever.has('round') ? 6 : 2) && r.chance(this.G.rotor.rides ? 0.13 : (this.ever.has('round') ? 0.2 : 0.42) + 0.3 * old)) spec.rotor = this.mill ??= rotorStyle(new RNG(hashInts(this.seed, 98))); if (spec.rotor) this.mills = this.n;
    // a place worth remembering: one that has not been seen, and does not already wait behind another door
    const fresh = this.left(from), own = this.G.den.first && fresh.includes('den') ? 'den' : ''; // they have just seen it from outside
    if (fresh.length && !spec.cabin && !spec.rotor && !spec.shaft && !spec.belt && !spec.upside && !spec.plunge && !spec.tier && (known.length < cast || old > 0.5)) { spec.attractor = this.newly(own ? own : fresh[0] === this.promised ? fresh[0] : fresh.find((q) => ATTRACTORS[q].biome === biome) ?? fresh[0]); spec.twins = 2; }
    this.share(spec, known); return spec;
  }
  /** one more storey, or one more room with that pool in it: anywhere, as long as it is not where they have just come past. What they have not seen for longest is the most likely, and no matter what goes with what */
  private storey(from: Place, by: 'shaft' | 'belt' | 'plunge' | 'tier'): SheetSpec {
    const r = this.r, late = new Set([this.G.cur, from, ...(by === 'plunge' ? this.pools : by === 'belt' ? this.stops : [...(by === 'tier' ? this.floors : this.decks), ...this.G.deep.chain.up.map((q) => q.p)])].map((q) => q.spec.biome)), all = by === 'plunge' ? DIPS : by === 'tier' ? FLOORS : DECKS, l = all.filter((b) => !late.has(b)); return { seed: hashInts(this.seed, ++this.n, 7), biome: r.weighted((l.length ? l : all).map((b) => [b, Math.pow(this.worth(b), 1.4)] as const)), exits: 2, weird: clamp(0.4 + (this.t / 60) * 0.015 + this.cursor * 0.15, 0.2, 1), ...(by === 'plunge' ? { plunge: true } : { [by]: this.no }) };
  }
  /**
   * An opening in the floor, and what is below it is somewhere else (game/chain.ts). So many places have to be there before anybody looks into it, and one more for each that they fall past. What they have fallen past, and cannot be
   * seen any more, is not needed any longer, unless they have got out there
   */
  private decks: Place[] = []; private pits = -99; /** what is written on the wall down there, on every storey */ private readonly no: number;
  private sink(): void {
    const G = this.G, W = G.W, p = G.cur, C = G.deep.chain, D = p.s!.deep, off = (q: Place): void => { q.keep = false; if (q !== p && W.get(q.id) === q) W.drop(q); };
    if (!D?.chain || D.tier) { if (this.decks.length) { this.decks.forEach(off); this.decks = []; C.ready = []; C.more = false; } return; }
    this.decks = this.decks.filter((q) => { if (q.failed || W.get(q.id) !== q) { if (q.failed) off(q); return false; } if (q === p || !q.visited || C.has(q)) return true; off(q); return false; });
    const near = Math.hypot(G.P.x - D.x, G.P.z - D.z) < 13 || G.deep.open, ahead = this.decks.filter((q) => !q.visited).length; if (ahead < (near ? 5 : 2) && W.pending < 3) { const q = W.request(this.plan(this.decks[this.decks.length - 1] ?? p, undefined, undefined, false, undefined, undefined, 'shaft'), near ? 6 : 2); q.keep = true; this.decks.push(q); }
    C.ready = this.decks.filter((q) => q.g && !q.visited); C.more = this.decks.some((q) => !q.g && !q.failed) || ahead < 5;
  }
  /** they have got hold of another floor than the one they have left. a: where that was */
  private sunk(a: Place, b: Place, n: number): void {
    const W = this.G.W, t = this.t; this.decks = this.decks.filter((q) => q !== b); b.keep = false; this.say(`out again ${n} storeys further down: ${BIOMES[b.spec.biome].name}`); W.expand(b); W.forget(b, a); W.evict(b, 22); this.nextPull = Math.max(this.nextPull, t + 25); this.nextLead = Math.max(this.nextLead, t + 30); this.nextDrift = Math.max(this.nextDrift, t + 15);
  }
  /**
   * Stairs from one place into the next (world/tier.ts). Up there and down there one sees more floors at once than anywhere else, and no two of them should be the same: so as many as can be seen are built as soon as they come in,
   * and the light goes on in them one after the other. The first few are there already when they open the door, and all of them stay for as long as they are only next door. Whatever has got out of sight without anybody having been
   * there may turn up again at the other end
   */
  private floors: Place[] = []; private tiers = -99;
  private flights(): void {
    const G = this.G, W = G.W, p = G.cur, C = G.deep.chain, D = p.s!.deep, off = (q: Place): void => { q.keep = false; if (q !== p && !q.visited && W.get(q.id) === q) W.drop(q); };
    const at = D?.tier ? p : [...p.links.values()].map((l) => W.get(l.to)).find((q) => q?.spec.tier && q.g); if (!at) { if (this.floors.length) { this.floors.forEach(off); this.floors = []; if (!D?.chain) { C.ready = []; C.more = false; } } return; }
    const seen = new Set(C.of(at.id)); for (const q of seen) if (q !== at && !this.floors.includes(q)) { q.keep = true; this.floors.push(q); } /* where they have come from belongs to it, too */
    this.floors = this.floors.filter((q) => { if (q.failed || W.get(q.id) !== q) { if (q.failed) off(q); return false; } if (q === at || !q.visited || seen.has(q)) return true; off(q); return false; });
    const n = this.floors.filter((q) => q !== at).length, now = !!D?.tier; if (now ? n < ROUND && this.floors.filter((q) => !q.g).length < 4 : n < 4 && W.pending < 2) { const q = W.request(this.plan(at, undefined, undefined, false, undefined, undefined, 'tier'), now ? 6 : 0); q.keep = true; this.floors.push(q); } if (!now) return;
    C.ready = this.floors.filter((q) => q.g && !q.visited); C.more = n < ROUND || this.floors.some((q) => !q.g);
  }
  /** they have come off the stairs in b, and it was in a that they stepped on them */
  private gotOff(a: Place, b: Place, up: boolean): void {
    const W = this.G.W, t = this.t; if (!this.met.some((m) => m.what === 'the stairs')) this.fresh('the stairs'); this.say(`${up ? 'up' : 'down'} the stairs: ${BIOMES[b.spec.biome].name}`); W.expand(b); W.forget(b, a); W.evict(b, 22); this.nextPull = Math.max(this.nextPull, t + 25); this.nextLead = Math.max(this.nextLead, t + 30); this.nextDrift = Math.max(this.nextDrift, t + 15);
  }
  /**
   * A lift that does not stop (game/belt.ts). While they are in it there always has to be one more floor above and one below that they have not been to: one of them comes into view every ten seconds. Those they have gone past are only
   * kept as long as there is room for them
   */
  private stops: Place[] = []; private belts = -99; private overs = -99; private dips = -99;
  private ride(): void {
    const G = this.G, W = G.W, p = G.cur, B = p.s!.belt, off = (q: Place): void => { q.keep = false; if (q !== p && !q.visited && W.get(q.id) === q) W.drop(q); }; if (!B) { if (this.stops.length) { this.stops.forEach(off); this.stops = []; G.belt.ready = []; } return; }
    // the last few of those they have been past stay on the list, so that the next one is not the same again
    this.stops = this.stops.filter((q) => { if (q.failed || W.get(q.id) !== q) { if (q.failed) off(q); return false; } if (q.visited) q.keep = false; return true; }); while (this.stops.length > 7 && this.stops[0].visited) this.stops.shift();
    const near = !!G.belt.aboard || Math.hypot(G.P.x - B.x, G.P.z - B.z) < 8, ahead = this.stops.filter((q) => !q.visited).length; if (ahead < (near ? 2 : 1) && W.pending < 3) { const q = W.request(this.plan(this.stops[this.stops.length - 1] ?? p, undefined, undefined, false, undefined, undefined, 'belt'), near ? 6 : 2); q.keep = true; this.stops.push(q); }
    G.belt.ready = this.stops.filter((q) => q.g && !q.visited);
  }
  /** they have got into it in a, and out again in b, n floors further on */
  private off(a: Place, b: Place, n: number): void {
    const W = this.G.W, t = this.t; if (!this.met.some((m) => m.what === 'the lift that does not stop')) this.fresh('the lift that does not stop'); this.say(`out of the lift, ${n} floors further on: ${BIOMES[b.spec.biome].name}`); W.expand(b); W.forget(b, a); W.evict(b, 22); this.nextPull = Math.max(this.nextPull, t + 25); this.nextLead = Math.max(this.nextLead, t + 30); this.nextDrift = Math.max(this.nextDrift, t + 15);
  }
  /** A pool that goes on down (game/plunge.ts). There is always one more place with the same one in it. Whether they come up there depends on where they look while they are in it */
  private pools: Place[] = [];
  private dive(): void {
    const G = this.G, W = G.W, p = G.cur, D = p.s!.plunge, off = (q: Place): void => { q.keep = false; if (q !== p && !q.visited && W.get(q.id) === q) W.drop(q); }; if (!D) { if (this.pools.length) { this.pools.forEach(off); this.pools = []; G.plunge.ready = []; } return; }
    this.pools = this.pools.filter((q) => { if (q.failed || W.get(q.id) !== q) { if (q.failed) off(q); return false; } if (q.visited) q.keep = false; return true; }); while (this.pools.length > 5 && this.pools[0].visited) this.pools.shift();
    if (!this.pools.some((q) => !q.visited) && W.pending < 3) { const q = W.request(this.plan(this.pools[this.pools.length - 1] ?? p, undefined, undefined, false, undefined, undefined, 'plunge'), G.plunge.on || within(D, G.P.x, G.P.z, 4) ? 6 : 2); q.keep = true; this.pools.push(q); } G.plunge.ready = this.pools.filter((q) => q.g && !q.visited);
  }
  /** what waits behind doors that were not taken was planned before this landmark was known. Nobody has seen it: plan it again when they come back */
  private rethink(p: Place): void {
    const W = this.G.W, near = W.around(p); for (const q of [...W.places.values()]) if (!q.visited && !q.keep && !near.has(q.id) && q !== this.variant?.p) W.drop(q);
  }
  /** rooms that could be somewhere else: give the sheet fragments of up to four landmark rooms. When all they know has worn thin, hand out fewer and let them get away from it */
  private share(spec: SheetSpec, known: Landmark[], most = 4): void {
    const r = this.r, c = this.cursor, kin: KinSpec[] = [], from = new Map<KinSpec, number>(), pool = known.filter((l) => l.id !== spec.attractor?.id), tired = (l: Landmark): boolean => l.pulls > 2, corner = (l: Landmark): void => {
      const h = this.home(l), s = h.s!, a = this.anchorFor(l); if (a < 0) return; const A = s.anchors[a], k: KinSpec = { stamp: extractStamp(s, A.cells, s.tags.attractorRoom as number), target: h.id, anchor: a, x: A.x, z: A.z, yaw: A.yaw }; kin.push(k); from.set(k, l.seen); l.used.push(a); if (l.used.length > 5) l.used.shift();
    }, want = Math.min(most, 2 + +r.chance(0.3 + 0.5 * c) + +(pool.length > 3 && r.chance(c * 0.7)), 1 + pool.filter((l) => !tired(l)).length * 2); for (let i = 0; i < want && pool.length; i++) {
      const l = r.weighted(pool.map((q) => [q, ((ATTRACTORS[q.id].biome === spec.biome ? 3 : 1) * (q.washed !== undefined && q.sight < q.washed ? 6 : 1)) / Math.pow(1 + q.pulls, 1.3)] as const)); const again = kin.some((k) => this.markOf(this.now(k.target)) === l); if (again || pool.length > 2) pool.splice(pool.indexOf(l), 1); // with only two to choose from, the one that has not been overdone may come twice
      // now and then not a fragment of the room but all of it, and only the thing is missing
      if (!kin.some((k) => k.gone) && r.chance(lerp(0.26, 0.4, c)) && ![...this.G.W.places.values()].some((q) => q.visited && q.spec.kin?.some((k) => k.gone && this.now(k.target) === this.home(l)))) { const h = this.home(l), v = vacate(h.s!, h.id); if (v) { kin.push(v); from.set(v, l.seen); continue; } }
      corner(l);
    }
    // the first one stands behind the way in. It should not lead to what has only just gone out of sight
    if (kin.length) spec.kin = kin.sort((a, b) => from.get(a)! - from.get(b)!);
  }
  private anchorFor(l: Landmark): number {
    const s = this.home(l).s!, w: [number, number][] = []; s.anchors.forEach((a, i) => { if (!l.used.includes(i)) w.push([i, anchorWeight(s, a)]); }); return w.length ? this.r.weighted(w) : -1;
  }

  private ready(p: Place): void {
    if (p.spec.glass && p.s && glasses(p.s).length) this.panes = this.n;
    const a = p.spec.attractor; if (!a || !p.s) return; if (a.rev >= 1000) { if (![...this.glasses.values()].includes(p) && p !== this.variant?.p && p !== this.rested?.p) this.G.W.drop(p); return; } if (a.id === 'paint') { this.glaze(p); return; }
    const l = this.marks.get(a.id); if (l && l.moves && l.next === p) this.glaze(p);
  }
  /** what the mirror in place p shows is a sheet of its own, and so is what is on in the cinema */
  private glasses = new Map<number, Place>();
  private glaze(p: Place): void { const a = p.spec.attractor; if ((a?.id !== 'mirror' && a?.id !== 'film' && a?.id !== 'paint') || !p.s || a.rev >= 1000 || (a.id === 'paint' && this.glasses.has(p.id))) return; for (const id of [...this.glasses.keys()]) if (!this.G.W.get(id)) this.unglaze(id); this.unglaze(p.id); const g = this.G.W.request({ ...p.spec, own: p.s.twins as KinSpec[] | undefined, attractor: { ...a, rev: 1000 + a.rev } }, 2); g.keep = true; this.glasses.set(p.id, g); }
  private unglaze(id: number): void { const g = this.glasses.get(id); if (g) { this.glasses.delete(id); this.G.W.drop(g); } }

  /**
   * The room with the mirror exists twice, once for each side of the glass. What the mirror in a shows is b. From now on it is the other
   * way round: b is the room, and a is what the mirror in it shows
   */
  private exchange(a: Place, b: Place): void {
    const W = this.G.W, at = a.spec.attractor!, turned = at.turned ? 0 : 1, l = this.marks.get(at.id); a.spec = { ...a.spec, attractor: { ...at, rev: 1000 + at.rev, turned } }; b.spec = { ...b.spec, attractor: { ...b.spec.attractor!, rev: at.rev, turned } }; if (a.s) a.s.tags.rev = 1000 + at.rev; if (b.s) b.s.tags.rev = at.rev;
    b.links.clear(); W.replace(a, b, true); a.links.clear(); this.glasses.delete(a.id); this.glasses.set(b.id, a); a.keep = b.keep = true; this.follows(a.id, b.id, IDENT); if (l?.place === a) l.place = b; if (l?.next === a) l.next = b;
  }
  /** what they find in that room belongs to the side they are on, also when they have come round by another mirror */
  private sides(): void {
    const l = this.marks.get('mirror'); if (!l || l.first < 0 || this.t - l.seen < 6) return; const want = this.G.flip !== !!l.odd;
    for (const p of [l.place, l.moves ? l.next : null]) { if (!p || p === this.G.cur || !p.g || !!p.spec.attractor!.turned === want) continue; const g = this.glasses.get(p.id); if (g?.g) this.exchange(p, g); }
  }
  /** they have walked into a mirror. Nothing else happens for a while: this is enough */
  private crossed(a: Place, b: Place): void {
    const G = this.G, t = this.t; if (this.variant) { G.W.drop(this.variant.p); this.variant = null; } if (a !== b) { this.exchange(a, b); this.knownPlace = b.id; }
    this.lastYaw = G.P.yaw; this.swing = this.last = 0; this.nextPull = Math.max(this.nextPull, t + 26); this.nextLead = Math.max(this.nextLead, t + 26); this.nextDrift = Math.max(this.nextDrift, t + 20); if (!this.met.some((m) => m.what === 'the other side')) this.fresh('the other side'); this.say(G.flip ? 'walked into the mirror' : 'walked out of a mirror'); this.panes = this.n;
  }
  /** they stand where a picture is right. From now on it is not one. What is painted stays where it is, for the next time, and everything else leads here */
  private right(): boolean {
    const G = this.G, b = G.right(); if (!b) return false; const a = G.cur, t = this.t, L = this.marks.get('paint'); if (this.variant) { G.W.drop(this.variant.p); this.variant = null; } G.W.replace(a, b, true); a.links.clear(); b.keep = false;
    G.swap(b, IDENT, 'paint', 'attempt ' + (a.spec.attractor!.rev + 1)); this.glasses.delete(a.id); this.knownPlace = b.id; if (L) { L.visits++; L.seen = L.sight = t; } this.nextPull = Math.max(this.nextPull, t + 30); this.nextLead = Math.max(this.nextLead, t + 30); this.nextDrift = Math.max(this.nextDrift, t + 25);
    if (!this.met.some((m) => m.what === 'the right spot')) this.fresh('the right spot'); this.say('stood where it is right'); this.glaze(a); return true;
  }
  /** when somebody was last given a mirror to come back through (in places planned) */
  private panes = -9;

  // ---------------------------------------------------------------- running

  private think(dt: number): void {
    const G = this.G, p = G.cur, s = p.s!, c = G.cell, t = this.t, P = G.P; this.watch(dt); this.revise(); this.sides();
    this.sink(); this.flights(); this.ride(); this.dive(); if (this.right() || G.deep.falls || G.deep.climbs || G.tiers.busy || G.belt.aboard || G.upside.on || G.plunge.on) return;
    const room = s.room[c]; if (room !== this.room || p.id !== this.knownPlace) this.enterRoom(room, p); this.roomT += dt;
    for (let i = 0; i < G.vis.n; i++) { const q = G.vis.list[i]; this.known.add(q); this.knownAt.set(q, t); }
    const at = p.spec.attractor; if (at && at.rev < 1000) {
      let on = false; for (let i = 0; i < G.vis.n && !on; i++) if (s.ident[G.vis.list[i]] && s.room[G.vis.list[i]] === s.tags.attractorRoom) on = true;
      // having stood in its room is enough to come back to it, whether they turned round or not
      if (on || (s.room[c] === s.tags.attractorRoom && this.roomT > 1.5)) { const L = this.marks.get(at.id) ?? this.add(at.id, p); if (L.first < 0) { L.first = t; L.visits = 1; L.place = p; p.keep = true; if (L.id === 'mirror') L.odd = !!at.turned !== G.flip; this.fresh(L.id); this.glaze(p); this.rethink(p); } else if (L.place !== p && L.next !== p) this.found2(L, p); L.seen = t; if (on) L.sight = t; }
    }
    this.stare(dt); if (this.loop() || this.stairs() || this.turn() || this.lifted() || this.revolve() || this.dark()) return;
    if (this.shelve() || this.lead() || this.pull() || this.push()) return;
    this.put(); this.drift(P.speed);
  }
  private enterRoom(room: number, p: Place): void {
    if (p.id !== this.knownPlace) { this.known.clear(); this.knownAt.clear(); this.knownPlace = p.id; }
    this.room = room; this.roomT = 0; const overdue = clamp((this.t - this.nextPull) / 90, 0, 0.5); this.armed = this.r.chance(lerp(0.45, 1, this.cursor) + overdue); this.takes = this.r.chance(lerp(0.3, 0.75, this.cursor));
  }
  /** is the player testing us? looking away and back again is how one checks */
  private watch(dt: number): void {
    const y = this.G.P.yaw, d = wrapPi(y - this.lastYaw); this.lastYaw = y; this.steady = Math.abs(d) < 0.5 * dt ? this.steady + dt : Math.max(0, this.steady - dt * 3); this.susp = Math.max(0, this.susp - dt * 0.12);
    this.swingT += dt; if (Math.abs(d) > 0.15 * dt) { const q = Math.sign(d); if (q !== this.dir) { const big = this.swing > 1.5 && this.swingT < 2.6; if (big && this.last > 0) this.susp = Math.min(5, this.susp + 1.1); this.last = big ? 1 : 0; this.swing = 0; this.swingT = 0; this.dir = q; } this.swing += Math.abs(d); } else if (this.swingT > 3.5) { this.swing = 0; this.last = 0; }
  }

  /** what it is thinking, in one line */
  mood(): string { const w = this.nextPull - this.t; return this.G.cur.spec.loop ? 'corridor: put back ' + this.laps + ' times so far' : this.G.cur.spec.field ? 'nothing needs to be done here: it does not end' : this.stale() > lerp(0.5, 0.8, this.cursor) ? 'wants to show you something new' : w > 0 ? `leaves you alone for another ${Math.ceil(w)} s` : !this.armed ? 'lets this room go by' : this.cursor < 0.8 && this.susp > lerp(1.1, 3.5, this.cursor) ? 'you are testing it, so it waits' : 'waits for you to look at the right thing'; }
  /** chances not taken, and why; for tuning */
  passed: Record<string, number> = {}; private passT = -9;
  private pass(why: string): void { if (this.t - this.passT > 4) this.passed[why] = (this.passed[why] ?? 0) + 1; this.passT = this.t; }

  /** seconds between two pulls, on average: minutes at one end of the dial, moments at the other */
  private get gap(): number { return 420 * Math.pow(24 / 420, this.cursor); }
  /** how long something has to be out of sight before it may come back. The oftener it has happened, the longer it takes to forget */
  private away(l: Landmark): number { return 150 * Math.pow(18 / 150, this.cursor) * Math.min(2.6, 1 + l.pulls * 0.3); }

  /** every way into a landmark room from exactly this view */
  private *ways(): Generator<{ l: Landmark; b: Place; T: Iso; how: string }> {
    const G = this.G, p = G.cur, s = p.s!, t = this.t;
    const ok = (l: Landmark | null): l is Landmark => !!l && l.first >= 0 && !!l.place.g && this.t - l.seen > this.away(l);
    for (const k of s.kins) {
      if (s.room[G.cell] !== k.room) continue; const q = this.leads(k).find((q) => (q.l.first >= 0 || this.stale() > 0.2) && G.same(q.b, q.T)); if (!q) continue; const { l, b, T } = q;
      const why = l.first >= 0 && t - l.seen <= this.away(l) * (k.gone ? 0.5 : 1) ? 'seen lately' : this.roomT < lerp(2.2, 0.6, this.cursor) ? 'just came in' : k.gone ? (this.noticed ? '' : 'has not seen what is missing') : !this.impression(k.room, k.cells) ? 'has not looked round' : ''; if (why) { this.pass(why); continue; } yield { l, b, T, how: k.gone ? 'empty' : 'kin' };
    }
    if (!this.enabled.natural || (this.scan -= 1) > 0 || this.roomT < 2 || t < this.nextPull) return; this.scan = 14; if (G.vis.n > 90) return;
    for (const l of this.marks.values()) {
      if (!ok(l)) continue; const h = this.home(l), b = h.s!; if (l.place === p && s.room[G.cell] === s.tags.attractorRoom) continue; if (s.kins.some((k) => k.gone && k.room === s.room[G.cell] && this.leads(k).some((q) => q.l === l))) continue; const good = this.goodCells(b), hit = findAll(G.vis, s, b, 40, (T) => (h === p && T.k === 0 && !T.tx && !T.tz) || !good.has(isoCZ(T, G.cell % s.w, (G.cell / s.w) | 0) * b.w + isoCX(T, G.cell % s.w, (G.cell / s.w) | 0)));
      if (hit.length) yield { l, b: h, T: this.r.pick(hit), how: 'natural' };
    }
  }
  /** has the player formed a picture of the part of this room that is about to be replaced? */
  private impression(room: number, frag: number[]): boolean { const s = this.G.cur.s!, f = new Set(frag); let a = 0, n = 0; for (let c = 0; c < s.room.length; c++) if (s.open[c] && s.room[c] === room && !f.has(c)) { n++; if (this.known.has(c)) a++; } return a >= Math.min(14, n * 0.4); }
  /** seconds spent really looking at the thing, or at the spot where it ought to be; and when that was */
  private looked = { cells: null as number[] | null, sec: 0, at: -99 }; private spots = new WeakMap<object, number[]>();
  private stare(dt: number): void {
    const G = this.G, s = G.cur.s!, room = s.room[G.cell]; let cells: number[] | null = s.kins.find((k) => k.gone && k.room === room)?.gone ?? null;
    if (!cells && room === s.tags.attractorRoom) cells = this.thing(s);
    const L = this.looked; if (cells !== L.cells) { L.cells = cells; L.sec = 0; } if (!cells || !cells.length) return; let n = 0, x = 0, z = 0; for (const c of cells) if (G.vis.has(c)) { n++; x += (c % s.w) + 0.5; z += ((c / s.w) | 0) + 0.5; } if (!n) return; L.at = this.t; const dx = (x / n) * CELL - G.P.x, dz = (z / n) * CELL - G.P.z;
    if (n >= Math.min(5, cells.length * 0.4) && Math.hypot(dx, dz) < 10 && Math.abs(wrapPi(Math.atan2(dx, -dz) - G.P.yaw)) < 0.6) L.sec += dt;
  }
  private thing(s: Sheet): number[] { let l = this.spots.get(s); if (!l) { l = []; for (let c = 0; c < s.ident.length; c++) if (s.ident[c] && s.room[c] === s.tags.attractorRoom) l.push(c); this.spots.set(s, l); } return l; }
  /** how good a picture of the landmark would this view make? 0..1 */
  framing(): { l: Landmark; score: number } | null {
    const G = this.G, p = G.cur, l = this.markOf(p); if (!l || l.place !== p || l.sight < this.t) return null; const s = p.s!, cells = this.thing(s); let x = 0, z = 0, n = 0; for (const c of cells) if (G.vis.has(c)) { x += (c % s.w) + 0.5; z += ((c / s.w) | 0) + 0.5; n++; } if (!n) return null;
    const dx = (x / n) * CELL - G.P.x, dz = (z / n) * CELL - G.P.z, d = Math.hypot(dx, dz), off = Math.abs(wrapPi(Math.atan2(dx, -dz) - G.P.yaw)) / Math.atan(G.tanV * Math.min(1.6, G.aspect));
    return { l, score: Math.min(1, n / Math.min(cells.length, 12)) * clamp(1.2 - off, 0, 1) * (d < 2.4 ? d / 2.4 : d < 6.5 ? 1 : 6.5 / d) * clamp(1.3 - Math.abs(G.P.pitch) * 2.2, 0, 1) };
  }
  /** have they had a good look, and then looked away? */
  private get noticed(): boolean { return this.looked.sec > lerp(1.5, 0.6, this.cursor) && this.t - this.looked.at > 0.6; }
  /** landmark-room cells from which the thing itself comes into view when you turn */
  private good = new WeakMap<Sheet, Set<number>>();
  private goodCells(s: Sheet): Set<number> {
    const have = this.good.get(s); if (have) return have; const o = new Set<number>(), id: number[] = []; this.good.set(s, o); for (let c = 0; c < s.ident.length; c++) if (s.ident[c]) id.push(c);
    for (let c = 0; c < s.open.length; c++) { if (!s.open[c] || s.ident[c] || s.room[c] !== s.tags.attractorRoom) continue; this.V.compute360(s, ((c % s.w) + 0.5) * CELL, (((c / s.w) | 0) + 0.5) * CELL, 14, 360); let k = 0; for (const q of id) if (this.V.has(q)) k++; if (k > 1) o.add(c); } return o;
  }

  private pull(): boolean {
    if (!this.enabled.lure || still(this.G.cur)) return false; const c = this.cursor;
    for (const w of this.ways()) {
      if (w.l.first < 0) { // onwards, not back
        if (this.steady < lerp(0.3, 0, c)) return false; this.G.swap(w.b, w.T, 'new', w.l.id); this.nextPull = Math.max(this.nextPull, this.t + this.gap * this.r.range(0.5, 1)); return true;
      }
      const why = this.t < this.nextPull ? 'too soon' : this.stale() > lerp(0.5, 0.8, c) ? 'something new first' : !this.armed ? 'let them go' : this.steady < lerp(0.3, 0, c) ? 'turning' : c < 0.8 && this.susp > lerp(1.1, 3.5, c) ? 'they are testing' : ''; if (why) { this.pass(why); return false; }
      this.G.swap(w.b, w.T, w.how, w.l.id); if (w.b === w.l.next) this.arrive(w.l); w.l.pulls++; w.l.visits++; w.l.seen = this.t; this.pulls++; this.owed = 0; this.armed = false; this.nextPull = this.t + this.gap * this.r.range(0.6, 1.5); this.say(`${w.how} pull to ${w.l.id} (attempt ${w.l.rev + 1})`); return true;
    }
    return false;
  }

  /** the other way round. You look away from the thing, and when you look back it is not there, and neither is anything else */
  private push(): boolean {
    const G = this.G, p = G.cur, s = p.s!, l = this.markOf(p), c = this.cursor, t = this.t; if (!this.enabled.lure || !l || l.place !== p || !this.takes || t < this.nextPull || s.room[G.cell] !== s.tags.attractorRoom || this.roomT < lerp(9, 4, c) || !this.noticed || t - this.looked.at > 25 || this.steady < lerp(0.3, 0, c) || (c < 0.8 && this.susp > lerp(1.1, 3.5, c))) return false;
    for (const q of G.W.places.values()) for (const k of q === p || !q.g ? [] : q.s!.kins) { if (!k.gone) continue; const o = this.trace(k.target), T = isoMul(k.T, isoInv(o.by)); if (o.p !== p || !G.same(q, T)) continue; G.swap(q, T, 'push', l.id); l.seen = t; this.takes = false; this.pushes++; this.nextPull = t + this.gap * this.r.range(0.5, 1.1); this.say('taken away from ' + l.id); return true; } return false;
  }

  /** when the last stairwell was handed out (in places planned) */
  private wells = -99; /** when there was a lift that goes, and which one that is */ private lifts = -99; private cab: CabinStyle | null = null; private deck: Place | null = null;
  /** wherever it could go next is built as soon as they could get in. True: they are in there, or about to be, and are left alone */
  private lifted(): boolean {
    const G = this.G, W = G.W, p = G.cur, L = G.lift, c = p.s!.cabin, stops = (q: Place | null | undefined): q is Place => !!q && q !== p && !q.failed && q.spec.cabin?.key === c?.style.key && W.get(q.id) === q; if (!c) { L.deck = null; return false; }
    if (!stops(this.deck)) this.deck = null; if (!this.deck && L.wanted && W.pending < 3) { const old = [...W.places.values()].filter((q) => q.visited && q.g && stops(q)); this.deck = L.old && old.length && this.r.chance(0.35 * (1 - this.stale())) ? this.r.pick(old) : W.request(this.plan(p, undefined, undefined, false, c.style), 2); }
    L.deck = this.deck?.g ? this.deck : null; return L.busy;
  }
  /** The door that goes round, and the places it opens on next. They have to be there before anybody pushes it: it takes a second to get half round it. True: they are in it, and are left alone */
  private mills = -99; private mill: RotorStyle | null = null; private halls: Place[] = [];
  private revolve(): boolean {
    const G = this.G, W = G.W, p = G.cur, L = G.rotor, c = p.s!.rotor, opens = (q: Place): boolean => q !== p && !q.failed && q.spec.rotor?.key === c?.style.key && W.get(q.id) === q, off = (q: Place): void => { q.keep = false; if (!q.visited && W.get(q.id) === q) W.drop(q); };
    if (!c) { this.halls.forEach(off); this.halls = []; L.decks = this.halls; return false; } this.halls = this.halls.filter((q) => { if (opens(q)) return true; if (q !== p) off(q); else q.keep = false; return false; });
    if (L.wanted && this.halls.length < 3 && W.pending < 3) {
      const last = this.halls[this.halls.length - 1] ?? p, old = [...W.places.values()].filter((q) => q.visited && q.g && opens(q) && !this.halls.includes(q)), q = L.rides > 2 && old.length && this.r.chance(0.25 * (1 - this.stale())) ? this.r.pick(old) : W.request(this.plan(last, undefined, undefined, false, undefined, c.style), 2); q.keep = true; this.halls.push(q);
    } L.decks = this.halls; return L.busy;
  }
  /**
   * In the dark one room is like any other. Where the lamps only shine for whoever moves (game/sensor.ts), and nothing else in view does, it is black once they have stood still for long enough. The first time the light goes on again
   * when they move, for that is what it does. After that it may be the light of somewhere else. And now and then the lamps lose them while they walk.
   * dim: what is there then, and where they will stand
   */
  private dim: { l: Landmark | null; p: Place; to?: { x: number; z: number; yaw: number } | null } | null = null; private nextDark = 0; private night = false; nights = 0;
  private dark(): boolean {
    const G = this.G, W = G.W, p = G.cur, S = G.sensor, t = this.t, c = this.cursor, o = this.dim, off = (): void => { this.dim = null; if (!o || o.l) return; o.p.keep = false; if (o.p !== p && !o.p.visited && W.get(o.p.id) === o.p) W.drop(o.p); };
    if (!S.inside) { if (o) off(); this.night = false; return false; } if (o && (o.p === p || o.p.failed || W.get(o.p.id) !== o.p || (o.l && this.home(o.l) !== o.p) || o.to === null)) { off(); return false; }
    if (!o) {
      if (!this.enabled.lure || S.stay < 2 || W.pending > 2) return false; const l = [...this.marks.values()].filter((q) => q.first >= 0 && t - q.seen > Math.max(40, this.away(q) * 0.6) && !!this.home(q).g && this.home(q) !== p);
      if (l.length && this.r.chance(0.85 * (1 - this.stale(20)))) { const m = this.r.weighted(l.map((q) => [q, 1 / Math.pow(1 + q.pulls, 1.3)] as const)); this.dim = { l: m, p: this.home(m) }; } else { const q = W.request(this.plan(p), 2); q.keep = true; this.dim = { l: null, p: q }; } return false;
    }
    if (!o.p.g) return false; if (o.to === undefined) o.to = this.land(o.p); const to = o.to; if (!to) return false; const moves = G.P.speed > 0.35; let now = false;
    if (S.lost) now = S.black > 1.2; else if (moves) { now = this.night && S.black > 1 && this.nights++ > 0 && t > this.nextDark; this.night = false; } else if (S.black > 1) this.night = true;
    if (!now) { if (moves && !S.lost && !S.busy && t > this.nextDark && S.stay > lerp(45, 15, c) * (S.met.other > 3 ? 1 : 2) && S.way > 25 && (c >= 0.8 || this.susp < lerp(1.1, 3.5, c)) && G.P.size === 1 && S.bare()) S.lose(4.5); return false; }
    if (G.P.size !== 1) return false; const { l, p: b } = o; this.dim = null; if (!l) b.keep = false; this.nextDark = t + lerp(420, 150, c) * this.r.range(0.7, 1.4); this.nextPull = Math.max(this.nextPull, t + 25); this.nextLead = Math.max(this.nextLead, t + 25); this.nextDrift = Math.max(this.nextDrift, t + 20); G.appear(b, to, l ? l.id : BIOMES[b.spec.biome].name);
    if (l) { if (b === l.next) this.arrive(l); l.pulls++; l.visits++; l.seen = t; this.pulls++; this.owed = 0; this.armed = false; } else this.ledOn++; this.say(`the light was off for a moment: ${l ? l.id : BIOMES[b.spec.biome].name}`); return true;
  }
  /** where whoever wakes up there would best be: in front of the thing, if there is one */
  private land(b: Place): { x: number; z: number; yaw: number } | null {
    const s = b.s!, G = this.G, a = b.spec.attractor, cells = a && a.rev < 1000 ? this.thing(s) : [], first = { x: s.spawn.x, z: s.spawn.z, yaw: s.spawn.yaw }; if (!cells.length) return first; let mx = 0, mz = 0; for (const c of cells) { mx += ((c % s.w) + 0.5) * CELL / cells.length; mz += (((c / s.w) | 0) + 0.5) * CELL / cells.length; } const l: [number, number, number, number, number][] = [];
    for (const c of this.goodCells(s)) { const x = ((c % s.w) + 0.5) * CELL, z = (((c / s.w) | 0) + 0.5) * CELL, d = Math.hypot(mx - x, mz - z); if (s.tilt[c] || s.wet[c] || d < 2.3 || d > 8 || !reached(b.g!.b.way, s.w, x, z)) continue; l.push([Math.abs(d - 4.3) + 1.2 * this.r.next(), x, z, Math.atan2(mx - x, -(mz - z)), s.floorH[c] / 100]); }
    l.sort((p, q) => p[0] - q[0]); for (const [, x, z, yaw, y] of l.slice(0, 10)) { this.V.compute(s, x, z, y + EYE, yaw, 0, G.tanV, G.aspect, 24); let n = 0; for (const c of cells) if (this.V.has(c)) n++; if (n >= Math.min(3, cells.length * 0.4)) return { x, z, yaw: yaw + this.r.range(-0.22, 0.22) }; } return first;
  }
  /** The stairwell. One floor of it is like any other, so what is behind the door upstairs can be any place that has one. Or this one, again */
  private floor: Place | null = null; private climbed = 0; /** floors in a row that were nothing new */ private same = 0; private went = 0;
  private stairs(): boolean {
    const G = this.G, W = G.W, p = G.cur, s = p.s!, w = s.well; if (!w) return false; const other = (q: Place | null | undefined): q is Place => !!q && !q.failed && q.spec.well?.key === w.style.key && W.get(q.id) === q;
    if (this.floor && (!other(this.floor) || this.floor.visited)) { if (!this.floor.visited && W.get(this.floor.id)) W.drop(this.floor); this.floor = null; }
    if (!this.floor && W.pending < 2) this.floor = W.request(this.plan(p, undefined, w.style), 1); // there is always another floor
    if (s.room[G.cell] !== w.room) { this.climbed = 0; return false; } const dir = between(w, G.P.x / CELL, G.P.z / CELL); if (!dir) return false;
    const r = this.r, key = dir > 0 ? UP : DOWN, back = W.get(p.links.get(key)?.to ?? 0), old = [...W.places.values()].filter((q) => q !== p && q.g && q.visited && other(q)), next = this.floor?.g ? this.floor : null; let to = p;
    if (other(back) && back.g && (dir !== this.went || (this.same < 3 && r.chance(0.6 - 0.5 * this.stale())))) to = back; // whoever turns round finds everything where it was
    else if (next && (this.same > 2 || r.chance((!this.met.some((m) => m.what === 'stairwell') ? 0.1 : this.climbed ? 0.5 : 0.35) + 0.5 * this.stale()))) to = next; else if (old.length && r.chance(0.3)) to = r.pick(old);
    for (const q of to === p ? [p] : [to, p]) {
      const T = nextFloor(w, q.s!.well!, dir); if (!G.same(q, T)) continue; if (!this.met.some((m) => m.what === 'stairwell')) this.fresh('stairwell'); this.climbed++; this.same = q === next ? 0 : this.same + 1; this.went = dir;
      if (q !== p) { p.links.set(key, { to: q.id, T: IDENT }); q.links.set(dir > 0 ? DOWN : UP, { to: p.id, T: IDENT }); } G.swap(q, T, 'well', dir > 0 ? 'up' : 'down'); this.say(`a floor ${dir > 0 ? 'up' : 'down'}: ${q === p ? 'the same place' : q === back ? 'where they came from' : q === next ? 'somewhere new' : 'a place they know'}`); return true;
    }
    return false;
  }
  /** what is upstairs from here, for the seams view */
  upstairs(): { b: Place; T: Iso } | null { const G = this.G, p = G.cur, w = p.s!.well; if (!w || p.s!.room[G.cell] !== w.room) return null; const q = this.floor?.g ? this.floor : p; return { b: q, T: nextFloor(w, q.s!.well!, 1) }; }

  /** when the last hole in a floor was handed out (in places planned) */
  private holes = -99;
  /** The stairs that go round. low, high: from where to where they have been on them since they were last moved (cm). more: so many turns more than there are */
  private round = { low: 1e9, high: -1e9, more: 0, in: false, /** the place above that will still be there when they come up again. Decided once for every time */ kept: 0 };
  private turn(): boolean {
    const G = this.G, W = G.W, p = G.cur, q = p.s!.spiral, o = this.round, r = this.r; if (!q) { o.in = false; return false; }
    const at = (k: number): Place | null => { const x = W.get(p.links.get(k)?.to ?? 0); return x && !x.failed ? x : null; }, l = this.marks.get('spiral'), y = G.P.y * 100, on = G.P.winding, tie = (a: Place, b: Place): void => { a.links.set(TOP, { to: b.id, T: IDENT }); b.links.set(DEEP, { to: a.id, T: IDENT }); };
    // what is at the other end has to be there before they are. Whoever turns round on the way finds everything where it was; whoever has been down does not
    if (q.up) { const x = at(TOP); if ((!x || (x.visited && x.id !== o.kept && !on && this.roomT > 4 && x !== G.cur)) && W.pending < 2) { if (x) p.links.delete(TOP); if (!x || r.chance(0.8)) tie(p, W.request(this.plan(p, undefined, undefined, true), 2)); else { tie(p, x); o.kept = x.id; } } }
    else if (!l && !at(DEEP) && W.pending < 2) tie(W.request({ seed: hashInts(this.seed, ++this.n, 7), biome: r.chance(0.6) ? POOLS : this.area(p.spec.biome, 1), exits: 3, weird: 0.6, twins: 2, attractor: { id: 'spiral', rev: 0 } }, 2), p);
    if (!on || (q.up ? y < q.rim : y > q.rim - 60)) { o.in = false; return false; }
    if (!o.in) Object.assign(o, { in: true, low: y, high: y, more: r.chance(this.met.some((m) => m.what === 'spiral stairs') ? 0.4 : 0.15) ? r.irange(1, 3) : 0 }); const [lo, hi] = blind(q); if (y < lo || y > hi) { o.low = Math.max(lo, Math.min(hi, y)); o.high = o.low; return true; }
    o.low = Math.min(o.low, y); o.high = Math.max(o.high, y); const up = y - o.low > 90, down = o.high - y > 90; if (q.up ? !up : !down) return true;
    const move = (b: Place, n: number, note: string): boolean => { G.swap(b, wind(q, b.s!.spiral!, n), 'turn', note); o.low = o.high = G.P.y * 100; return true; };
    // a few more turns than there ought to be, or as many as it takes until there is something at the end of them
    const far = q.up ? y > hi - 25 : y < lo + 25, again = (): boolean => (far ? move(p, q.up ? -1 : 1, 'again') : true); if (o.more > 0) { if (far) o.more--; return again(); }
    const b = q.up ? at(TOP) : l ? this.home(l) : at(DEEP), n = b?.g && b.s?.spiral && b.s.spiral.up !== q.up ? turns(q, b.s.spiral, y) : null; if (!b || n === null) return again();
    if (!this.met.some((m) => m.what === 'spiral stairs')) this.fresh('spiral stairs'); const known = b.visited; if (q.up) { tie(p, b); o.kept = 0; } else tie(b, p); move(b, n, q.up ? 'up' : 'down'); if (l && b === l.next) this.arrive(l); this.say(q.up ? `up through a floor: ${known ? 'where they were' : BIOMES[b.spec.biome].name}` : 'down to the water'); return true;
  }

  /** the corridor that is longer than it is */
  private loop(): boolean {
    const G = this.G, s = G.cur.s!, k = s.tags.loop as number | undefined; if (!k) { this.laps = 0; return false; }
    const run = !!s.tags.run, z = G.P.z / CELL - (s.tags.loopZ0 as number); if (z < k + (run ? 2.2 : 1.2) || z > k * (run ? 2.8 : 3.2) || this.laps >= (run ? 4 : 9)) return false; const up = (s.tags.loopUp as number) || 0, what = run ? 'escalator' : up ? 'stairway' : 'corridor'; if (this.laps === 1 && !this.met.some((m) => m.what === what)) this.fresh(what); const T: Iso = up ? { k: 0, tx: 0, tz: -k, ty: -up } : { k: 0, tx: 0, tz: -k }; if (!G.same(G.cur, T)) return false; G.swap(G.cur, T, 'loop', 'lap ' + ++this.laps); return true;
  }

  /** a returning player should find that somebody has been working on it, or that it is somewhere else now */
  private revise(): void {
    const G = this.G, W = G.W; if (this.shop && this.t - this.shop.t > 40) this.closed(); for (const l of this.marks.values()) {
      const old = l.place; if (l.next && (l.next.failed || !W.get(l.next.id))) { l.next = null; l.moves = false; }
      if (l.next) {
        if (!l.next.g || old === G.cur) continue; if (l.moves) { if (!W.around(G.cur).has(old.id)) this.arrive(l); continue; } // as long as you could walk back, it is still there
        if ([...this.tubs.values()].some((q) => q.l === l && !q.out) && G.laundry.on) continue;
        if (this.t - l.seen > 6) { const nu = l.next; if ((nu.spec.attractor!.dye ?? 0) !== (old.spec.attractor!.dye ?? 0)) l.washed = this.t; W.replace(old, nu); this.unglaze(old.id); this.follows(old.id, nu.id, IDENT); l.place = nu; l.next = null; l.rev = nu.spec.attractor!.rev; nu.keep = true; this.elsewhere(nu); this.say(`${l.id} is now attempt ${l.rev + 1}`); this.glaze(nu); } continue;
      }
      if (l.first < 0 || old === G.cur || !old.s || !old.g || this.t - l.seen < 14 || (l.visits <= l.done && !this.behind(l))) continue; const again = l.visits <= l.done; l.done = l.visits;
      const rev = again ? l.rev : Math.min(l.rev + 1, ATTRACTORS[l.id].revs - 1); l.moves = !again && (rev === l.rev || this.r.chance(l.pulls ? lerp(0.7, 0.9, this.cursor) : 0.5));
      l.next = l.moves ? this.relocate(l, rev) : W.request({ ...old.spec, own: old.s.twins as KinSpec[] | undefined, attractor: { ...old.spec.attractor!, rev, ...(l.id === 'mirror' ? { turned: +(G.flip !== !!l.odd) } : {}), ...this.hung(l, rev), ...this.held(l.id, rev) } }, 0); l.next.keep = true;
    }
  }
  /** what is in the machine that is for rooms, by its version. out: it is done, and may be put back */
  private tubs = new Map<number, { l: Landmark; dye: number; out: boolean }>();
  /** One of the rooms they know best goes in, as it is, and is built once more in the colour it will have. Whoever finds it again finds it like that */
  private tub(rev: number, done: boolean): Tub | null {
    let q = this.tubs.get(rev); if (!q) {
      const dye = rev + 1, fits = (l: Landmark): boolean => { const p = l.place, s = p.s; if (!WASH.has(l.id) || !p.g || !s || l.place === this.G.cur) return false; const R = s.rooms.find((o) => o.id === s.tags.attractorRoom); return !!R; }, was = (l: Landmark): number => l.place.spec.attractor!.dye ?? 0, much = (l: Landmark): number => (l.first >= 0 ? 100 : 0) - (was(l) ? 1000 : 0) + Math.min(l.visits, 6) * 12 - Math.min(40, (this.t - l.seen) / 20), all = [...this.marks.values()].filter((l) => fits(l) && was(l) !== dye).sort((a, b) => much(b) - much(a)), l = all[0]; if (!l) return null;
      this.tubs.set(rev, (q = { l, dye, out: false })); const old = l.place; if (l.next) this.G.W.drop(l.next); l.moves = false; l.done = l.visits; l.next = this.G.W.request({ ...old.spec, own: undefined, attractor: { ...old.spec.attractor!, dye } }, 2); l.next.keep = true; this.say(`${l.id} is being washed`);
    }
    if (done) q.out = true; return q.l.place.g ? { id: q.l.id, p: q.l.place, dye: q.dye } : null;
  }
  /**
   * THE MACHINE (gen/machine.ts, game/vend.ts). What is in which slot of it, for the rest of the walk: rooms they know come first, for one has to know what one is looking at, and then some that they have never been in. What has fallen
   * out of it is not in there any more. When they are there for the second time one of them is the room that they are standing in, then all of them are, and in the end there is only that one left
   */
  private goods: string[] | null = null; /** what has fallen, and on which of its sides it lies now. And in which order, the last one first */ private fallen = new Map<string, number>(); private bought: string[] = []; private sent = 0; /** they have seen it in there, and have never been in it: then it is exactly that one they come to */ private shown = new Set<string>();
  private wares(rev: number): string[] {
    if (!this.goods) { const had = [...this.marks.values()].filter((l) => l.first >= 0 && WARES[l.id]).sort((a, b) => b.visits - a.visits || a.first - b.first).map((l) => l.id).slice(0, 8), more = [...this.order, 'dog'].filter((q) => WARES[q] && !had.includes(q)); this.goods = new RNG(hashInts(this.seed, 94)).shuffle([...had, ...more].slice(0, SLOTS)); }
    const l = this.goods.map((q) => (q && this.unseen(q) && !this.ever.has('mark-' + q) ? q + NEW : q)); if (rev === 1) { const e = l.indexOf(''); l[e < 0 ? 6 : e] = 'vend'; } if (rev === 2) l.fill('vend'); if (rev > 2) { l.fill(''); l[5] = 'vend'; } return l;
  }
  /** one of the rooms as it is at the moment, wherever that may be. If they have not been in it: as it is going to be */
  private again(id: string): Ware { const l = this.marks.get(id), W = this.G.W, q = l && l.first >= 0 ? l.place : [...W.places.values()].find((p) => !p.failed && p.spec.attractor?.id === id && p.spec.attractor.rev < 1000), a = q?.spec.attractor; if (!a) this.shown.add(id); const o = a ? { ...a, seed: a.seed ?? q!.spec.seed } : { seed: hashInts(this.seed, 96), ...this.newly(id) }; return { ...o, ...this.held(id, o.rev) }; }
  /** the place that all of them are in, for as long as they are near the machine */
  private shop: Stock & { key: string; t: number } | null = null;
  private stock(p: Place): Stock | null {
    const W = this.G.W, l = p.spec.attractor?.id === 'vend' && p.spec.attractor.stock; if (!l) return null; const key = l.join(); let o = this.shop; if (o && (o.key !== key || !(o.p === p || W.get(o.p.id) === o.p))) { this.closed(); o = null; }
    if (!o) { /* and what somebody else has bought in the meantime is not in there any more */ const ids = [...new Set(l.map(plain).filter((q) => q && q !== 'vend' && !this.fallen.has(q)))]; let q = p; if (ids.length) { q = W.request({ seed: hashInts(this.seed, 94), biome: NIGHT, exits: 0, weird: 0, stock: ids.map((i) => this.again(i)) }, 8); q.keep = true; } o = this.shop = { key, t: 0, p: q, at: l.map((e) => (plain(e) === 'vend' ? SELF : ids.indexOf(plain(e)))) }; }
    o.t = this.t; return o.p.failed ? null : o;
  }
  private closed(): void { const o = this.shop; this.shop = null; if (o && !o.p.visited && this.G.W.get(o.p.id) === o.p) this.G.W.drop(o.p); }
  /** This one it is. Nobody can go back to it as it was: where it is it lies on its side from now on, and all ways out of here lead to another one like that. If it is this very room, then what is about to happen to it is known now */
  private sold(p: Place, id: string): Fate | null {
    const W = this.G.W; this.G.wait(20);
    if (id === 'vend') { this.fallen.set(id, 2); const q = W.request({ ...p.spec, own: p.s!.twins as KinSpec[] | undefined, attractor: { ...p.spec.attractor!, fell: 2 } }, 9); q.keep = true; return { p: q, go: (to) => { if (this.G.cur !== p || !q.g) return; const l = this.marks.get(id); if (l?.next) { W.drop(l.next); l.next = null; l.moves = false; } this.over = q; W.replace(p, q, true); this.G.appear(q, to, id); this.over = null; if (W.get(p.id) === p) W.drop(p); this.say('all of it has come down'); } }; }
    if (this.bought.includes(id)) return null; this.bought.unshift(id); this.sent = 0; this.more = 1; this.gone(id, p);
    for (const h of p.s!.hinges) { const q = W.get(p.links.get(h.key)?.to ?? -1); if (!h.innerOpen || !q) continue; if (q.visited || q.keep) p.links.delete(h.key); else W.drop(q); } W.expand(p, 6); return null;
  }
  /** it is not in there any more. Where they know it from it lies on its side as well */
  private gone(id: string, p: Place): void {
    const W = this.G.W; this.fallen.set(id, WARES[id].fell); if (this.goods) this.goods = this.goods.map((q) => (q === id ? '' : q)); this.say(`${id} has fallen out of the machine`);
    const l = this.marks.get(id); if (l && l.first >= 0 && l.place !== p && l.place.s && W.get(l.place.id) === l.place) { if (l.next) W.drop(l.next); l.moves = false; l.done = l.visits; l.next = W.request({ ...l.place.spec, own: undefined, attractor: this.again(id) }, 2); l.next.keep = true; }
  }
  /** somebody else buys one after they have, but not every time. And that one is behind the next way out then */ private more = 0; private beside: { p: Place; id: string } | null = null;
  private dropped(p: Place): { x: number; z: number } | null {
    const W = this.G.W, P = this.G.P, id = p.spec.attractor!.id, l = (this.goods ?? []).filter((q) => q && q !== id && !this.fallen.has(q)), had = l.filter((q) => (this.marks.get(q)?.first ?? -1) >= 0); if (this.more < 1 || !l.length) return null;
    const s = p.s!, can = s.hinges.filter((h) => { const q = W.get(p.links.get(h.key)?.to ?? -1); return h.innerOpen && !(q && (q.visited || q.keep)); }).map((h) => { const c = h.closed[h.closed.length >> 1] ?? h.cells[0]; return { h, x: ((c % s.w) + 0.5) * CELL, z: (Math.floor(c / s.w) + 0.5) * CELL }; }).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); if (!can.length) return null;
    this.more--; this.closed(); const { h, x, z } = can[0], b = this.r.pick(had.length ? had : l), q = W.get(p.links.get(h.key)?.to ?? -1); this.gone(b, p); this.beside = { p, id: b }; if (q) W.drop(q); else p.links.delete(h.key); W.expand(p, 6); this.G.wait(12); return { x, z };
  }
  /** this very place, after that */ private over: Place | null = null;
  /** it has turned up somewhere else, and that is where it is from now on */
  private found2(l: Landmark, p: Place): void { const old = l.place; if (l.next && !l.moves) { this.G.W.drop(l.next); l.next = null; } if (old.s && old.s.tags.ax !== undefined && this.fallen.has(l.id)) this.follows(old.id, p.id, this.shift(old.s, p.s!)); old.keep = false; l.place = p; l.rev = p.spec.attractor!.rev; p.keep = true; }

  /** a piece of the room that has been washed last hangs on the line there */
  private hung(l: Landmark, rev: number): { hung?: number } { const s = l.id === 'laundry' ? this.tubs.get(Math.min(rev, 2) - 1)?.l.place.s : null, R = s?.rooms.find((o) => o.id === s.tags.attractorRoom); return R ? { hung: R.wm } : {}; }
  /** the same room again with everything outside it replaced */
  private relocate(l: Landmark, rev: number): Place {
    const G = this.G, O = l.place, s = O.s!, c = this.cursor, near = G.W.around(G.cur), cut: { stamp: Stamp; tx: number; tz: number }[] = []; let room = 150;
    // rooms made from it that are still out there may show what is behind its doors; the nearest ones matter most
    for (const p of [...G.W.places.values()].sort((a, b) => +(b === G.cur) - +(a === G.cur) || +near.has(b.id) - +near.has(a.id) || b.used - a.used)) for (const k of p.spec.kin ?? []) { if (k.lead) continue; const q = this.trace(k.target), n = k.stamp.cells.reduce((a, c) => a + +!!c.o, 0); if (q.p !== O || !n || n > room) continue; room -= n; cut.push({ stamp: k.stamp, tx: q.by.tx, tz: q.by.tz }); }
    const def = ATTRACTORS[l.id], a = O.spec.attractor!, b = this.area(def.biome, this.stale(60)), spec: SheetSpec = { seed: hashInts(this.seed, ++this.n, 7), biome: b, exits: 4,  weird: clamp(0.4 + (this.t / 60) * 0.015 + c * 0.15 + this.r.range(-0.1, 0.2), 0.2, 1), attractor: { id: l.id, rev, seed: a.seed ?? O.spec.seed, ...(a.dye ? { dye: a.dye } : {}), ...this.hung(l, rev), ...this.held(l.id, rev), ...(l.id === 'mirror' ? { turned: +(this.G.flip !== !!l.odd) } : {}) }, past: pastOf(s, cut) };
    this.share(spec, this.found().filter((q) => q !== l)); spec.twins = l.pulls > 2 ? 0 : spec.kin && spec.kin.length > 1 ? 1 : 2; return G.W.request(spec, 0);
  }
  /** from now on it is there and not here */
  private arrive(l: Landmark): void {
    const old = l.place, nu = l.next!; this.follows(old.id, nu.id, this.shift(old.s!, nu.s!)); l.place = nu; l.next = null; l.moves = false; l.rev = nu.spec.attractor!.rev; l.used = []; nu.keep = true; this.unglaze(old.id); if (old !== this.G.cur) this.G.W.drop(old); this.say(`${l.id} has moved (attempt ${l.rev + 1})`);
  }

  /** its doors do not all lead where they used to */
  private elsewhere(p: Place): void {
    for (const h of p.s!.hinges) { const q = this.G.W.get(p.links.get(h.key)?.to ?? -1); if (h.innerOpen && q && q.visited && q !== this.G.cur && this.r.chance(lerp(0.4, 0.9, this.cursor))) p.links.delete(h.key); }
  }

  /** somebody in a coat was walking there, and from now on it is only the coat that stands there. It is made while they walk, and is there as soon as nobody can see them any more */
  private laid: { q: Left; p: Place } | null = null;
  private put(): void {
    const G = this.G, q = G.coat.left, v = this.laid; if (v && v.q !== q) { this.laid = null; if (v.p !== G.cur) G.W.drop(v.p); return; } if (!q || !this.enabled.drift) return; const p = G.cur;
    if (!v) { if (this.rested) return; if (this.variant) { G.W.drop(this.variant.p); this.variant = null; } this.laid = { q, p: G.W.request({ ...p.spec, own: p.s!.twins as KinSpec[] | undefined, drift: [...(p.spec.drift ?? []), { seed: 1, cells: [q.c], n: 0, bold: 0, put: { type: 'coatstand', x: q.x, y: q.y, z: q.z, yaw: q.yaw, p: { c: COATS[q.coat - 1], h: 0x211e1c, back: 1 } } }] }, 8) }; return; }
    if (v.p.failed || (v.p.s && !String(v.p.s.tags.drift ?? '').includes('put'))) { G.coat.left = null; return; } if (!v.p.g || !G.coat.past() || !G.same(v.p, IDENT)) return;
    this.laid = null; G.W.replace(p, v.p, true); G.swap(v.p, IDENT, 'drift', 'put'); G.W.drop(p); G.coat.left = null; this.nextDrift = this.t + 30; this.say('there is nobody in it');
  }

  /** change something behind the player's back */
  private drift(speed: number): void {
    const G = this.G, p = G.cur, s = p.s!; if (!this.enabled.drift || G.coat.left) return;
    if (this.variant) {
      const v = this.variant; if (v.p.failed || v.of !== p) { if (v.of !== p || v.p.failed) { G.W.drop(v.p); this.variant = null; this.nextDrift = this.t + 8; } return; }
      if (!v.p.g || !G.same(v.p, IDENT)) return; if (Math.abs(G.P.yawRate) < 0.05 && speed < 0.2 && this.steady > 6) return; // do not waste it on somebody who has left the room
      v.log = String(v.p.s!.tags.drift ?? ''); G.W.replace(p, v.p, true); G.swap(v.p, IDENT, 'drift', v.log); G.W.drop(p); this.drifts++; this.variant = null; this.nextDrift = this.t + lerp(38, 60, this.cursor) * this.r.range(0.7, 1.5); this.say('changed: ' + v.log); return;
    }
    if (this.t < this.nextDrift || still(p) || this.roomT < 4 || G.W.pending > 1 || (p.spec.drift?.length ?? 0) > 5) return;
    const cells: number[] = [], room = s.room[G.cell]; for (const c of this.known) if (!G.vis.has(c) && !s.frozen[c] && !s.ident[c] && (s.room[c] === room || this.t - (this.knownAt.get(c) ?? 0) < 40)) { const x = (c % s.w) + 0.5 - G.P.x / CELL, z = ((c / s.w) | 0) + 0.5 - G.P.z / CELL; if (Math.hypot(x, z) < 11) cells.push(c); }
    if (cells.length < 14) return; const d: DriftSpec = { seed: this.r.int(1 << 30), cells, n: 1 + Math.round(this.cursor * 3 * this.r.next()), bold: this.cursor };
    const v = G.W.request({ ...p.spec, own: s.twins as KinSpec[] | undefined, drift: [...(p.spec.drift ?? []), d] }, 5); this.variant = { p: v, of: p, log: '' };
  }

  /** what looks different when they go on */
  private rested: { p: Place; of: Place } | null = null; private lastRest = -1e9; rests = 0;
  /** they have stopped, and the picture with them. Time enough to build the room they are in once more */
  rest(): void {
    const G = this.G, p = G.cur, s = p.s!, P = G.P; if (this.rested || !this.enabled.drift || this.cursor < 0.18 || still(p) || (this.t < 150 && this.rests === 0) || this.t - this.lastRest < lerp(700, 200, this.cursor) || s.frozen[G.cell] || s.tilt[G.cell] || s.spiral) return;
    if (this.variant) { G.W.drop(this.variant.p); this.variant = null; } this.rested = { p: G.W.request({ ...p.spec, own: s.twins as KinSpec[] | undefined, drift: [...(p.spec.drift ?? []), { seed: this.r.int(1 << 30), cells: [], n: 0, bold: 0, face: [Math.round(P.x * 100) / 100, Math.round(P.z * 100) / 100, Math.round(P.yaw * 100) / 100] }] }, 9), of: p };
  }
  /** and they go on. For: how long they have been away (s) */
  wake(sec: number): boolean {
    const G = this.G, q = this.rested; this.rested = null; if (!q) return false; const v = q.p, l = v.g ? String(v.s!.tags.drift ?? '').split('+').slice(1).map(Number) : []; if (!l.length || sec < 2.2 || q.of !== G.cur || !reached(v.g!.b.way, v.s!.w, G.P.x, G.P.z)) { G.W.drop(v); return false; }
    const p = q.of; G.W.replace(p, v, true); G.swap(v, IDENT, 'stop', 'everything looks at you'); G.W.drop(p); this.lastRest = this.t; this.rests++; this.say('turned round while you were away: ' + l.length); return true;
  }

  /** what is on television: this room, from the corner, without you in it; then somewhere else */
  private cams = new WeakMap<object, Pose>();
  feed(from: Place): { p: Place; pose: Pose } | null {
    const l = [...this.marks.values()].filter((q) => q.place.g && q.id !== 'tv' && q.place !== from), i = Math.floor(this.t / 6.5) % (l.length * 2 + 1), p = i % 2 === 0 || !l.length ? from : l[(i >> 1) % l.length].place, c = this.eye(p); return c && { p, pose: c };
  }
  /** such a room, from the corner that is furthest away from what is in it */
  private eye(p: Place): Pose | null {
    const s = p.s; if (!s) return null; let c = this.cams.get(s);
    if (!c) {
      const room = (s.tags.attractorRoom as number) ?? s.room[this.G.cell], id: number[] = [], own: number[] = []; for (let q = 0; q < s.open.length; q++) if (s.open[q] && s.room[q] === room) { own.push(q); if (s.ident[q]) id.push(q); } const t = id.length ? id : own, mx = t.reduce((a, q) => a + (q % s.w) + 0.5, 0) / t.length, mz = t.reduce((a, q) => a + ((q / s.w) | 0) + 0.5, 0) / t.length; let best = own[0], bs = -1;
      for (const q of own) { const x = (q % s.w) + 0.5, z = ((q / s.w) | 0) + 0.5, d = Math.hypot(x - mx, z - mz); if (d < bs || s.props.some((o) => Math.hypot(o.x / CELL - x, o.z / CELL - z) < 0.6)) continue; this.V.compute360(s, x * CELL, z * CELL, 24, 360); if (!this.V.has(Math.floor(mz) * s.w + Math.floor(mx))) continue; bs = d; best = q; }
      const x = ((best % s.w) + 0.5) * CELL, z = (((best / s.w) | 0) + 0.5) * CELL, y = s.ceilH[best] / 100 - 0.3; c = { x, y, z, yaw: Math.atan2(mx * CELL - x, -(mz * CELL - z)), pitch: -Math.atan2(y - 0.7, Math.max(1, bs * CELL)), roll: 0 }; this.cams.set(s, c);
    }
    return c;
  }

  private swapped(rec: SwapRecord, _a: Place, b: Place): void {
    if (this.door && _a !== b) { const q = this.door.p; this.door = null; q.keep = false; if (q !== b && !q.visited && this.G.W.get(q.id) === q) this.G.W.drop(q); } // they have gone without looking
    if (rec.kind === 'round') { this.halls = this.halls.filter((q) => q !== b); b.keep = false; if (_a === b) return; this.say('the round door'); }
    if (rec.kind === 'lift') { this.deck = null; this.say(`the lift: ${rec.note}`); }
    if (rec.kind === 'plunge') { const t = this.t; b.keep = false; if (!this.met.some((m) => m.what === 'the deep end')) this.fresh('the deep end'); this.say(`under water: ${BIOMES[b.spec.biome].name}${rec.note ? ' again' : ''}`); this.nextPull = Math.max(this.nextPull, t + 30); this.nextLead = Math.max(this.nextLead, t + 35); this.nextDrift = Math.max(this.nextDrift, t + 20); }
    if (rec.kind === 'glass') { this.crossed(_a, b); return; } if (rec.kind === 'loop' || rec.kind === 'seam' || rec.kind === 'paint' || rec.kind === 'deep' || rec.kind === 'upside') { /* they will be off the stairs in two seconds */ if (rec.kind === 'deep' && b.s!.deep?.tier && _a !== b) this.G.W.expand(b); return; } if (rec.kind === 'belt') { if (_a !== b) this.G.W.evict(b, 22); return; } if (b.spec.field) { if (!this.wide.has(b.spec.biome)) this.fresh('endless ' + BIOMES[b.spec.biome].name); this.wide.set(b.spec.biome, this.t); } const same = rec.kind === 'drift' || rec.kind === 'stop' || b === this.over; if (!same && !(rec.kind === 'turn' && _a === b)) this.reroute(b, _a); const L = this.markOf(b); if ((rec.kind === 'hinge' || (rec.kind === 'turn' && _a !== b)) && L && L.first >= 0) { L.visits++; } if (same) { this.knownPlace = b.id; this.follows(_a.id, b.id, IDENT); const g = this.glasses.get(_a.id); if (g) { this.glasses.delete(_a.id); this.glasses.set(b.id, g); } const l = this.markOf(b); if (l) { l.place = b; b.keep = true; if (l.next && !l.moves) { this.G.W.drop(l.next); l.next = null; l.done = l.visits - 1; } } }
  }
}
