/** Puts the pieces on the page: title, play, pause. The interesting parts are in game/director.ts and world/match.ts. */
import { ATTRACTORS } from './gen/attractors.ts';
import { BIOMES } from './gen/biomes.ts';
import { hashInts } from './core/rng.ts';
import { debugApi } from './debug.ts';
import { Sound } from './audio/sound.ts';
import { Bot } from './game/bot.ts';
import { Director } from './game/director.ts';
import { Finds } from './game/finds.ts';
import { Game } from './game/game.ts';
import { Prints, forgetPictures, guests } from './game/prints.ts';
import { Place } from './game/world.ts';
import { SheetSpec } from './gen/make.ts';
import { Controls } from './ui/controls.ts';
import { Seams } from './ui/seams.ts';
import { home, leave, left, load, save, since } from './ui/settings.ts';
import { Shot, Ui } from './ui/ui.ts';

const name = document.title, canvas = document.getElementById('c') as HTMLCanvasElement, q = new URLSearchParams(location.search), threads = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));

if (q.has('manual')) { // driven by a test: nothing moves unless told to
  const G = new Game(canvas, threads), seed = +(q.get('seed') ?? 1); let n = 0; G.W.plan = (from): SheetSpec => ({ seed: hashInts(seed, ++n), biome: q.has('biome') ? +q.get('biome')! : n % BIOMES.length, exits: 3, weird: 0.5 }); void 0;
  const size = (w: number, h: number): void => { canvas.width = w; canvas.height = h; G.R.resize(w * G.set.scale, h * G.set.scale); }; const first = q.has('nostart') ? null : G.W.request({ seed, biome: q.has('biome') ? +q.get('biome')! : 0, exits: 3, weird: 0.5 }, 9);
  document.getElementById('wait')!.classList.add('off'); void G.ready.then(() => { size(innerWidth, innerHeight); (window as unknown as Record<string, unknown>).__bk = { ...debugApi(G), first, size, BIOMES }; }); const loop = (): void => { requestAnimationFrame(loop); G.W.tick(); }; loop();
} else requestAnimationFrame(() => setTimeout(() => void boot(), 30)); // let the page say "one moment" first

async function boot(): Promise<void> {
  const now = new Date(), day: [number, number, number] = [now.getDate(), (now.getDate() - 1 - now.getDay() + 70) % 7, +(now.getMonth() === 11 ? now.getDate() > 5 : now.getMonth() === 0 && now.getDate() < 9)];
  const cfg = load(), finds = new Finds(), brought = Finds.unpack(/^#found=(.+)$/.exec(location.hash)?.[1] ?? ''); if (location.hash.startsWith('#found=')) history.replaceState(null, '', location.pathname + location.search); // read it once: it must not come back after they have forgotten it
  const ui = new Ui(cfg, { enter, again, change, seams: () => board.toggle(!board.on), list: () => ({ found: finds.count, total: finds.total, sections: finds.sheet() }), forget: () => { finds.forget(); forgetPictures(); }, along: () => home() + '#found=' + finds.carry(), brought: () => (finds.news(brought) ? Finds.lines(brought) : 0), bring: () => { finds.add(brought); brought.clear(); } }), ctl = new Controls(canvas, cfg); let seed = parseInt(location.hash.slice(1), 10); if (!Number.isFinite(seed)) seed = (Math.random() * 1e6) | 0;
  let G!: Game, D!: Director, first!: Place, stage!: Place, walker: Bot | null = null, mode: 'title' | 'opening' | 'play' | 'pause' = 'title', inside = false, last = performance.now(), slow = 0, dip = 0, shots: Shot[] = [], moved = 0, snap = 0, snd: Sound | null = null, was = q.has('new') ? null : left(), pauses = 0, stopped = 0, me: HTMLCanvasElement | null = null, /** they were on the other side when they left */ over = false; const away = was ? `You were gone for ${since(Math.max(0, Date.now() - was.t))}. ${was.min < 2 ? 'We have left it as it was.' : 'We have gone on without you.'}` : '';
  let prints!: Prints; const who = guests(); finds.season = !!day[2]; const begin = (g: Game): void => { g.anew(seed); g.W.guests = who; g.W.today = day; prints = new Prints(g, canvas, hashInts(seed, 77)); D = new Director(g, seed, finds); D.cursor = cfg.cursor; first = D.begin(was); pauses = 0; over = !!was?.over; finds.watch(g, D); if (was) finds.returned(was.id); was = null; const h = g.onSwap; g.onSwap = (r, a, b) => { h(r, a, b); finds.swapped(r); prints.swapped(r); snd?.swapped(r); if (board.on) board.swapped(r, a, b); if (r.kind === 'glass') sides(); }; };
  // the walk behind the title happens somewhere you will never see again
  try { G = new Game(canvas, threads, (g) => { stage = g.W.request({ seed: hashInts(seed, 4242), biome: 0, exits: 2, weird: 0.2 }, 12); begin(g); }); await G.ready; } catch (e) { ui.curtain(true, String((e as Error).message ?? e) + ' Try a recent browser with hardware acceleration switched on.'); return; }

  // ---------------------------------------------------------------- picture size. Soft pictures are fine here, slow ones are not
  let budget = 2.4e6; const size = (): void => { const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } const s = Math.min(1, Math.sqrt(budget / (w * h))); G.R.resize(w * s, h * s); };
  window.addEventListener('resize', size); size();
  function change(): void { save(cfg); if (snd) snd.volume = cfg.sound; D.cursor = G.others.dial = G.size.dial = G.across.dial = G.peep.dial = G.coat.dial = G.shade.dial = G.yard.dial = G.wake.dial = G.soles.dial = G.hut.dial = G.rotor.dial = G.left.dial = G.swing.dial = G.rain.dial = G.pressure.dial = G.above.dial = G.snow.dial = G.sensor.dial = G.kept.dial = G.ride.dial = G.dance.dial = G.board.dial = G.breath.dial = G.village.dial = G.tea.dial = G.fans.dial = G.band.dial = G.den.dial = G.vend.dial = G.deep.dial = G.belt.dial = G.upside.dial = G.plunge.dial = G.poolside.dial = G.tiers.dial = cfg.cursor; G.set.fov = cfg.fov; G.set.cam = cfg.film; G.set.grain = 0.012 + cfg.film * 0.055; G.set.bright = cfg.bright; } change();

  const board = new Seams(document.getElementById('seams') as HTMLCanvasElement, G); ui.title(ctl.touch, away);

  /** no sound card is no reason not to walk around */
  function listen(anew = false): void { try { if (anew) { snd?.close(); snd = null; } if (!snd) { snd = new Sound(G); snd.volume = cfg.sound; G.P.onStep = (v) => snd?.step(v); G.P.onLand = (v) => { if (v > 1) snd?.step(Math.min(1.6, v * 0.5)); }; } snd.play(true); } catch { snd = null; } }
  function enter(): void {
    listen();
    if (mode === 'title' || mode === 'opening') { mode = 'opening'; if (G.soon(first)) ui.hide(); else ui.busy(); ctl.start(); return; } if (mode === 'pause') { mode = 'play'; const sec = (performance.now() - stopped) / 1000; G.scribe.paused(sec); D.wake(sec); ui.hide(); ctl.start(); }
  }
  /** for the next time */
  function note(): void { const l = D.latest; if (l && inside) leave({ t: Date.now(), id: l.id, rev: l.rev, min: Math.round(G.time / 60), ...(G.flip ? { over: true } : {}) }); }
  /** left is right, and so is everything that is written on the page while they walk */
  function sides(): void { document.documentElement.classList.toggle('over', G.flip); document.title = G.flip ? [...name].reverse().join('') : name; }
  /** somebody has taken a picture of them */
  function portrait(): { canvas: HTMLCanvasElement; attempt: number } | null { if ((++pauses < 2 && G.time < 200) || cfg.cursor < 0.12) return null; const c = me ?? (me = document.createElement('canvas')); c.width = 320; c.height = 200; return G.portrait(() => crop(c)) ? { canvas: c, attempt: G.moves + 1 } : null; }
  function again(): void { mode = 'opening'; inside = false; over = false; ui.hide(); ui.curtain(true); G.fade = 0; G.demo = true; seed = (Math.random() * 1e6) | 0; shots = []; G.W.clear(); begin(G); listen(true); ctl.start(); }
  function stop(): void { if (mode !== 'play') return; mode = 'pause'; stopped = performance.now(); note(); ctl.stop(); snd?.play(false); ui.pause({ shots, seed, returns: D.pulls, minutes: G.time / 60, seams: board.on, touch: ctl.touch, me: portrait() }); D.rest(); }
  /** straight to the list, and straight back */
  function look(): void { stop(); if (mode === 'pause') ui.list(enter); }
  finds.onFind = (f, first, g) => { if (first && g.id !== 'between' && cfg.cursor >= 0.12 && mode === 'play') ui.noted((g.small ? 'read: ' : '') + f.name.toLowerCase()); }; // how they have been moved around is only on the list, and whoever wants to be unsure is told nothing at all
  ctl.onStop = stop; ctl.onDrag = () => ui.hint('Hold the mouse button to look around.', 8); ctl.onKey = (c, e) => { if (c === 'Tab' && mode === 'play') { e.preventDefault(); board.toggle(!board.on); } else if (c === 'KeyL' && mode === 'play') look(); else if (c === 'KeyL' && mode === 'pause') { if (ui.listing) enter(); else ui.list(enter); } else if (c === 'Escape' && mode === 'play') stop(); else if ((c === 'Escape' || c === 'Enter') && mode === 'pause' && !(e.target instanceof HTMLButtonElement)) enter(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); if (document.hidden && inside) document.title = 'nobody is here'; else sides(); }); window.addEventListener('pagehide', note); window.addEventListener('hashchange', () => location.reload()); // another address for a page that is open already
  const crop = (c: HTMLCanvasElement): void => { const a = canvas.width / canvas.height, w = a > 1.6 ? canvas.height * 1.6 : canvas.width, h = w / 1.6; c.getContext('2d')!.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, c.width, c.height); };

  /** the wall of places that keep happening: the best view so far of every attempt at every landmark */
  const album = (): void => {
    const q = D.framing(); if (!q || q.score < 0.3) return; const { l, score } = q, attempt = l.rev + 1; let e = shots.find((s) => s.id === l.id && s.attempt === attempt); if (e && score < e.score + 0.08) return;
    if (!e) { const c = document.createElement('canvas'); c.width = 320; c.height = 200; shots.push((e = { id: l.id, name: ATTRACTORS[l.id].name, attempt, canvas: c, score })); } e.score = score; crop(e.canvas);
  };

  function frame(t: number): void {
    requestAnimationFrame(frame); const raw = (t - last) / 1000, dt = Math.min(0.1, Math.max(0, raw)); last = t;
    if (G.W.broken) { ui.hide(); ui.curtain(true, 'The rooms are built in the background, and this page is not allowed to do that here. Save it and open the file itself.'); return; }
    if (mode === 'title' || (mode === 'opening' && !inside && !G.soon(first))) {
      if (!walker) { G.W.tick(); if (stage.g) { G.R.boot.push('stage ' + Math.round(performance.now()) + ' (built in ' + Math.round(stage.g.b.ms.gen + stage.g.b.ms.mesh + stage.g.b.ms.bake) + ')'); G.demo = true; G.fade = 0; G.enter(stage); walker = new Bot(G, seed); walker.speed = 0.34; walker.nosy = 0; walker.curious = 0.25; walker.wander = 0; ui.curtain(false); } }
      else { G.fade = Math.min(1, G.fade + dt * 0.7); G.step(dt, walker.input(dt)); G.render(dt); if (++slow < 4) G.R.boot.push('frame ' + Math.round(performance.now())); }
      if (first.g && mode === 'title') ui.ready(); return;
    }
    if (mode === 'opening') { // out with the title, in with the first room
      if (!inside) { ui.hide(); G.fade -= dt * 2.2; if (G.fade > 0 && walker) { G.step(dt, walker.input(dt)); G.render(dt); return; } G.demo = false; G.time = 0; walker = null; ui.curtain(false); G.enter(first); G.early = !G.R.whole(); G.flip = over; sides(); inside = true; if (G.W.get(stage.id)) G.W.drop(stage); G.fade = 0; moved = 0; }
      G.fade = Math.min(1, G.fade + dt * 0.8); if (G.fade >= 1) { mode = 'play'; if (!ctl.touch && !ctl.dragging) ui.hint('WASD to walk, the mouse to look around.', 9); }
    }
    if (mode === 'pause') { G.W.tick(); if (++slow % 6 === 0) G.render(0); return; }
    const i = ctl.read(dt); if (G.flip) { i.side = -i.side; i.dyaw = -i.dyaw; } moved += Math.hypot(i.fwd, i.side) * dt; if (moved > 1.5) { ui.unhint(); moved = -1e9; } G.step(dt, i); finds.update(dt); try { snd?.update(dt, D); } catch (e) { console.error(e); /* if it cannot be heard it still has to be there */ } board.update(dt, D); G.render(dt); prints.update(dt);
    if ((snap -= dt) < 0) { snap = 0.2; album(); if (++slow % 100 === 0) note(); }
    // give up resolution when the machine cannot keep up; a sheet arriving on the GPU does not count
    if (raw < 0.08 && !G.early) dip = raw > 0.0205 ? dip + 1 : Math.max(0, dip - 2); if (dip > 80 && budget > 5e5) { budget *= 0.72; dip = 0; size(); }
  }
  requestAnimationFrame(frame);
  (window as unknown as Record<string, unknown>).__sfh = { G, get D() { return D; }, get mode() { return mode; }, get shots() { return shots; }, get budget() { return budget; }, get snd() { return snd; }, get prints() { return prints; }, finds, ui, board, ctl, cfg, enter, stop, Bot };
}
