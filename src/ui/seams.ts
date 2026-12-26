/**
 * The drawing board: the trick, with the lid off.
 *
 * Two maps, both drawn as seen by the player (up is where you look). The upper one is where you are. The lower one is
 * the other place that comes closest to looking like this from here. Cells in view are green where the two are the
 * same and red where they are not. When everything in view is green, the floor can be replaced and nobody can tell.
 */
import { DX, DZ, Iso, isoCX, isoCZ, isoInv, isoMul, isoPX, isoPZ } from '../core/iso.ts';
import { ATTRACTORS } from '../gen/attractors.ts';
import { BIOMES } from '../gen/biomes.ts';
import type { Director } from '../game/director.ts';
import { PULLS, type Game, type SwapRecord } from '../game/game.ts';
import type { Place } from '../game/world.ts';
import { findAll } from '../world/match.ts';
import { matAvg } from '../world/mats.ts';
import { CELL, E_OPEN, Sheet, getEdge, isFull, twin } from '../world/sheet.ts';

const W = 372, PAD = 18, INK = '#e4dcc3', DIM = '#98907a', YES = '#5be38b', NO = '#ff5b3d', FONT = '"Courier New",Courier,monospace';
interface Other { b: Place; T: Iso; n: number; name: string }

/** how far back in a corridor that does not end */
const far = (T: Iso): string => `${(-T.tz * 1.2).toFixed(1)} m back` + (T.ty ? `, ${(Math.abs(T.ty) / 100).toFixed(1)} m ${T.ty < 0 ? 'down' : 'up'}` : '');

export class Seams {
  on = false; private x: CanvasRenderingContext2D; private wait = 0; private best: Other | null = null; private where = { places: 0, spots: 0, of: 0, cells: -1 }; private queue: Place[] = []; private sum = { places: 0, spots: 0 }; private key = ''; private log: { t: number; text: string; bad: string; deep?: number }[] = []; private fell = -9; private thumbs: HTMLCanvasElement | null = null; private seen: unknown = null; private natural: Other | null = null; private back: { o: Other; until: number } | null = null;
  constructor(private cv: HTMLCanvasElement, private G: Game) { this.x = cv.getContext('2d')!; }

  toggle(on: boolean): void { this.on = on; this.cv.style.display = on ? 'block' : 'none'; this.G.proof = on; this.wait = 0; if (!on) { this.G.R.seam = 0; this.G.R.setCells(0, 0, null); this.key = ''; } }
  swapped(r: SwapRecord, a: Place, b: Place): void {
    if (r.kind === 'seam') { this.key = ''; return; }
    if (r.kind === 'deep' && b.s?.deep?.tier) { const m = (r.t / 60) | 0, s = String((r.t | 0) % 60).padStart(2, '0'); this.log.push({ t: r.t, text: `${m}:${s} ${(r.T.ty ?? 0) < 0 ? 'up' : 'down'} the stairs: ${BIOMES[b.spec.biome].name}`, bad: r.diff ? `${(r.diff.bad * 100).toFixed(r.diff.bad ? 3 : 0)}%` : '' }); if (this.log.length > 7) this.log.shift(); this.key = ''; return; }
    if (r.kind === 'deep') { const l = this.log.at(-1), n = r.t - this.fell < 1.5 && l?.deep ? l.deep + 1 : 1, m = (r.t / 60) | 0, s = String((r.t | 0) % 60).padStart(2, '0'); if (n > 1) this.log.pop(); this.fell = r.t; this.log.push({ t: r.t, deep: n, text: `${m}:${s} through the floor: ${a !== b ? `${n > 1 ? n + ' storeys, the last one is ' : ''}${BIOMES[b.spec.biome].name}` : n > 1 ? n + ' storeys, and up here again each time' : 'up here again'}`, bad: r.diff ? `${(r.diff.bad * 100).toFixed(r.diff.bad ? 3 : 0)}%` : '' }); if (this.log.length > 7) this.log.shift(); this.key = ''; return; }
    this.back = PULLS.has(r.kind) || r.kind === 'push' ? { o: { b: a, T: isoInv(r.T), n: 0, name: 'where you just were' }, until: r.t + 14 } : null;
    const m = (r.t / 60) | 0, s = String((r.t | 0) % 60).padStart(2, '0'), n = ATTRACTORS[r.note]?.name ?? r.note.toUpperCase(), text = r.kind === 'eye' ? 'to the other side of a door' : r.kind === 'glass' ? (r.note === 'in' ? 'into the mirror' : 'out of a mirror') : r.kind === 'hinge' ? 'through a corridor, elsewhere' : r.kind === 'loop' ? 'corridor: ' + far(r.T) : r.kind === 'well' ? `stairwell: ${a === b ? 'the same floor again' : 'another floor'}` : r.kind === 'lift' ? `the lift: ${r.note}` : r.kind === 'round' ? `the door that goes round: ${r.note === 'shut' ? 'no opening yet' : r.note === '2' ? 'out on the other side' : 'out where it was in'}` : r.kind === 'turn' ? `round stairs: ${a === b ? 'another turn of the same' : r.note === 'up' ? 'through another floor' : 'down to the water'}` : r.kind === 'drift' ? 'behind you: ' + r.note.replace(/\+/g, ', ') : r.kind === 'upside' ? (r.note === 'over' ? 'turned over: the ceiling is the floor' : 'turned back: the floor is the floor') : r.kind === 'belt' ? `the lift that does not stop: ${r.note === 'up' ? 'one up' : 'one down'}, ${a === b ? 'the same again' : BIOMES[b.spec.biome].name}` : r.kind === 'plunge' ? `under water: the same pool, ${BIOMES[b.spec.biome].name}${r.note ? ', again' : ''}` : r.kind === 'dark' ? `while the light was off: ${n}` : r.kind === 'push' ? `taken away from: ${n}` : r.kind === 'new' ? `somewhere new: ${n}` : `put back: ${n}` + (r.T.k ? `, turned ${r.T.k * 90}°` : '');
    this.log.push({ t: r.t, text: `${m}:${s} ${text}`, bad: r.diff ? `${(r.diff.bad * 100).toFixed(r.diff.bad ? 3 : 0)}%` : '' }); if (this.log.length > 7) this.log.shift(); this.best = this.natural = null; this.wait = 0; this.key = ''; this.queue = [];
  }

  /** the other place that looks most like this from here */
  private find(D: Director): void {
    const G = this.G, s = G.cur.s!, all: Other[] = [], count = (b: Place, T: Iso): number => { let n = 0; for (let i = 0; i < G.vis.n; i++) if (this.same(s, b.s!, T, G.vis.list[i])) n++; return n; };
    for (const k of s.kins) if (s.room[G.cell] === k.room) for (const q of D.leads(k)) all.push({ b: q.b, T: q.T, n: count(q.b, q.T), name: ATTRACTORS[q.l.id].name + (k.gone ? ', complete' : '') });
    for (const h of s.hinges) { if (!h.cells.includes(G.cell)) continue; const l = G.W.link(G.cur, h); if (l) all.push({ b: l.b, T: l.T, n: count(l.b, l.T), name: 'the other end of this corridor' }); }
    if (s.room[G.cell] === s.tags.attractorRoom) for (const b of G.W.places.values()) if (b.s && b !== G.cur) for (const k of b.s.kins) { const o = k.gone ? D.trace(k.target) : null; if (o?.p === G.cur) { const T = isoMul(k.T, isoInv(o.by)); all.push({ b, T, n: count(b, T), name: 'this room without it' }); } }
    if (this.natural && this.natural.b.s) { this.natural.n = count(this.natural.b, this.natural.T); all.push(this.natural); } if (G.cur.spec.loop) { const T: Iso = { k: 0, tx: 0, tz: -(s.tags.loop as number), ty: -((s.tags.loopUp as number) || 0) }; all.push({ b: G.cur, T, n: count(G.cur, T), name: 'this corridor, ' + far(T) }); }
    const up = D.upstairs(); if (up) all.push({ b: up.b, T: up.T, n: count(up.b, up.T), name: 'one floor up' });
    if (this.back && G.time < this.back.until && this.back.o.b.s) { const o = this.back.o; o.n = count(o.b, o.T); this.best = o; return; }
    all.sort((a, b) => b.n - a.n); this.best = all[0] && all[0].n > G.vis.n * 0.2 ? all[0] : null;
  }
  private same(a: Sheet, b: Sheet, T: Iso, c: number): boolean { return twin(a, b, T, c) >= 0; }
  /** one sheet per frame: where else does exactly this view exist? */
  private count(D: Director): void {
    const G = this.G, s = G.cur.s!; if (!this.queue.length) { if (this.where.cells >= 0 || this.sum.places) this.where = { ...this.sum, of: new Set([...G.W.places.values()].filter((p) => p.s).map((p) => p.spec.seed)).size, cells: G.vis.n }; else this.where.cells = 0; this.sum = { places: 0, spots: 0 }; this.queue = [...G.W.places.values()].filter((p) => p.s && p.g); this.natural = null; }
    const p = this.queue.shift()!; if (!p.s || !p.g || G.vis.n > 140) return; if (p !== G.cur && p.spec.seed === G.cur.spec.seed) return; const hit = findAll(G.vis, s, p.s, 24, (T) => p === G.cur && T.k === 0 && !T.tx && !T.tz); if (hit.length) { this.sum.places++; this.sum.spots += hit.length; const a = p.spec.attractor; if (a && D.marks.get(a.id)?.first! >= 0) this.natural = { b: p, T: hit[0], n: G.vis.n, name: ATTRACTORS[a.id].name }; else if (!this.natural) this.natural = { b: p, T: hit[0], n: G.vis.n, name: p === G.cur ? 'elsewhere in this place' : 'place no. ' + p.id }; }
  }

  update(dt: number, D: Director): void {
    if (!this.on) return; const G = this.G, R = G.R; R.seam = Math.min(1, R.seam + dt * 2); this.count(D); if ((this.wait -= dt) > 0) return; this.wait = 0.08; this.find(D); const s = G.cur.s!, o = this.best, key = o ? `${G.cur.id}|${o.b.id}|${o.T.k}|${o.T.tx}|${o.T.tz}` : '';
    if (key !== this.key) { this.key = key; if (!o) R.setCells(0, 0, null); else { const d = new Uint8Array(s.w * s.h); for (let c = 0; c < d.length; c++) if (s.open[c]) d[c] = this.same(s, o.b.s!, o.T, c) ? 1 : 2; R.setCells(s.w, s.h, d); } }
    this.paint(D);
  }

  private map(s: Sheet, X: number, Y: number, w: number, h: number, px: number, pz: number, yaw: number, mark: (c: number) => string | null): void {
    const x = this.x, sc = 11.5, cs = Math.cos(yaw), sn = Math.sin(yaw), R = 20; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = '#0b0a08'; x.fillRect(X, Y, w, h); x.translate(X + w / 2, Y + h * 0.66); if (this.G.flip) x.scale(-1, 1); x.transform(cs * sc, -sn * sc, sn * sc, cs * sc, 0, 0); x.translate(-px, -pz);
    const x0 = Math.max(0, Math.floor(px - R)), x1 = Math.min(s.w - 1, Math.ceil(px + R)), z0 = Math.max(0, Math.floor(pz - R)), z1 = Math.min(s.h - 1, Math.ceil(pz + R)), f = (v: number, k: number): number => Math.round(255 * Math.pow(Math.min(1, v * k), 1 / 2.2));
    for (let z = z0; z <= z1; z++) for (let q = x0; q <= x1; q++) { const c = z * s.w + q; if (!s.open[c]) continue; const a = matAvg(s.fMat[c]); x.fillStyle = `rgb(${f(a[0], 0.32)},${f(a[1], 0.32)},${f(a[2], 0.32)})`; x.fillRect(q - 0.01, z - 0.01, 1.02, 1.02); const m = mark(c); if (m) { x.fillStyle = m; x.fillRect(q - 0.01, z - 0.01, 1.02, 1.02); } }
    x.fillStyle = 'rgba(228,220,195,.55)'; for (const p of s.props) { if (!p.cells.length || /^(troffer|batten|downlight|dome|slot|square|lightbox|socket|switch|vent|smoke|sprinkler|diffuser|casing|threshold|pipe)$/.test(p.type)) continue; const a = p.x / CELL, b = p.z / CELL; if (Math.hypot(a - px, b - pz) > R) continue; if (p.ident) x.fillStyle = NO; x.fillRect(a - 0.14, b - 0.14, 0.28, 0.28); if (p.ident) x.fillStyle = 'rgba(228,220,195,.55)'; }
    x.lineCap = 'square'; x.strokeStyle = INK; x.lineWidth = 0.15; x.beginPath(); for (let z = z0; z <= z1; z++) for (let q = x0; q <= x1; q++) { if (!s.open[z * s.w + q]) continue; for (let d = 0; d < 4; d++) { const a = d === 1 ? q + 1 : q, b = d === 2 ? z + 1 : z, ex = d & 1 ? 0 : 1, ez = d & 1 ? 1 : 0; if (isFull(s, q, z, d)) { x.moveTo(a, b); x.lineTo(a + ex, b + ez); } else if (getEdge(s, q, z, d) !== E_OPEN) { x.moveTo(a, b); x.lineTo(a + ex * 0.12, b + ez * 0.12); x.moveTo(a + ex * 0.88, b + ez * 0.88); x.lineTo(a + ex, b + ez); } } } x.stroke(); void DX; void DZ;
    x.restore(); x.save(); x.translate(X + w / 2, Y + h * 0.66); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 6); x.lineTo(0, 3); x.lineTo(-5, 6); x.fill(); const a = Math.atan(this.G.tanV * this.G.aspect); x.strokeStyle = 'rgba(255,255,255,.32)'; x.beginPath(); for (const q of [-a, a]) { x.moveTo(Math.sin(q) * 9, -Math.cos(q) * 9); x.lineTo(Math.sin(q) * 400, -Math.cos(q) * 400); } x.save(); x.beginPath(); x.rect(-w / 2, -h * 0.66, w, h); x.clip(); x.beginPath(); for (const q of [-a, a]) { x.moveTo(Math.sin(q) * 9, -Math.cos(q) * 9); x.lineTo(Math.sin(q) * 400, -Math.cos(q) * 400); } x.stroke(); x.restore(); x.restore(); x.strokeStyle = 'rgba(228,220,195,.28)'; x.strokeRect(X + 0.5, Y + 0.5, w - 1, h - 1);
  }

  private paint(D: Director): void {
    const G = this.G, s = G.cur.s!, H = innerHeight, r = Math.min(2, devicePixelRatio || 1), x = this.x, o = this.best, P = G.P, w = W - PAD * 2; if (this.cv.width !== Math.round(W * r) || this.cv.height !== Math.round(H * r)) { this.cv.width = Math.round(W * r); this.cv.height = Math.round(H * r); this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px'; }
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(15,14,11,.86)'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic'; const T = (t: string, X: number, Y: number, c = INK, f = 13, b = false): void => { x.fillStyle = c; x.font = `${b ? 'bold ' : ''}${f}px ${FONT}`; x.fillText(t, X, Y); };
    const small = H < 760, mh = small ? 148 : Math.min(236, Math.round((H - 372) / 2)); let y = PAD + 8; const at = G.cur.spec.attractor, here = (at && D.marks.get(at.id)?.first! >= 0 && ATTRACTORS[at.id]?.name) || 'no name'; T('WHERE YOU ARE', PAD, y, INK, 13, true); T(`no. ${G.cur.id}, ${here.toLowerCase()}`, PAD + 126, y, DIM); y += 9;
    const px = P.x / CELL, pz = P.z / CELL, vis = (c: number): string | null => (!G.vis.has(c) ? null : !o ? 'rgba(255,255,255,.22)' : this.same(s, o.b.s!, o.T, c) ? 'rgba(91,227,139,.55)' : 'rgba(255,91,61,.62)'); this.map(s, PAD, y, w, mh, px, pz, P.yaw, vis); y += mh + 24;
    T('SAME FROM HERE', PAD, y, INK, 13, true); if (o) { const back = isoInv(o.T), b = o.b.s!, img = (c: number): string | null => { const q = isoCX(back, c % b.w, (c / b.w) | 0), z = isoCZ(back, c % b.w, (c / b.w) | 0); return q < 0 || z < 0 || q >= s.w || z >= s.h ? null : vis(z * s.w + q); }; T(o.name.toLowerCase().slice(0, 28), PAD + 126, y, o.n === G.vis.n ? YES : DIM); y += 9; this.map(b, PAD, y, w, mh, isoPX(o.T, px, pz), isoPZ(o.T, px, pz), P.yaw + (o.T.k * Math.PI) / 2, img); }
    else { y += 9; x.strokeStyle = 'rgba(228,220,195,.28)'; x.strokeRect(PAD + 0.5, y + 0.5, w - 1, mh - 1); T('nothing like this anywhere', PAD + 14, y + mh / 2, DIM); }
    y += mh + 21; const full = !!o && o.n === G.vis.n; if (o) T(full ? `all ${G.vis.n} cells in view match: could swap` : `${o.n} of ${G.vis.n} cells in view match`, PAD, y, full ? YES : INK); else T(`${G.vis.n} cells in view`, PAD, y); y += 18; const e = this.where; T(G.vis.n > 140 ? 'too much in view to look for elsewhere' : e.cells < 0 ? '' : e.spots ? `this exact view: ${e.spots} more spot${e.spots > 1 ? 's' : ''} in ${e.places} of ${e.of} places` : `this exact view: nowhere else in ${e.of} places`, PAD, y, DIM, 12); y += 17; T('it ' + D.mood(), PAD, y, DIM, 12); y += 24;
    T('REPLACED SO FAR', PAD, y, INK, 13, true); T('visible change', W - PAD - 101, y, DIM, 12); y += 17; for (const l of this.log.slice(small ? -3 : -5).reverse()) { T(l.text.slice(0, 37), PAD, y, /put back|taken away/.test(l.text) ? YES : INK, 12); x.textAlign = 'right'; T(l.bad, W - PAD, y, DIM, 12); x.textAlign = 'left'; y += 16; } if (!this.log.length) { T('nothing yet', PAD, y, DIM, 12); y += 16; }
    const th = Math.round(((w - 12) / 3) * (9 / 16)); if (G.latest && y + th + 26 < H) { if (this.seen !== G.latest) { this.seen = G.latest; this.thumbs = this.develop(); } y += 5; const t3 = this.thumbs!; x.drawImage(t3, PAD, y, w, (w * t3.height) / t3.width); y += (w * t3.height) / t3.width + 14; ['before', 'after', 'difference x16'].forEach((t, i) => T(t, PAD + (i * (w + 6)) / 3, y, DIM, 11)); }
  }
  /** the last swap from both sides, and what changed, amplified */
  private develop(): HTMLCanvasElement {
    const { A, Z } = this.G.latest!, n = A.length / 4, w = 480, h = n / w, g = 8, c = document.createElement('canvas'); c.width = w * 3 + g * 2; c.height = h; const x = c.getContext('2d')!, put = (f: (i: number) => number, X: number): void => { const im = x.createImageData(w, h); for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const i = ((h - 1 - y) * w + q) * 4, k = (y * w + q) * 4; for (let j = 0; j < 3; j++) im.data[k + j] = f(i + j); im.data[k + 3] = 255; } x.putImageData(im, X, 0); }; put((i) => A[i], 0); put((i) => Z[i], w + g); put((i) => Math.abs(A[i] - Z[i]) * 16, (w + g) * 2); return c;
  }
}
