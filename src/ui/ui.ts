/** The paperwork: title, pause, settings, and the pictures of places that keep happening. */
import { Config, meaning } from './settings.ts';
import type { Section } from '../game/finds.ts';

export interface Shot { id: string; name: string; attempt: number; canvas: HTMLCanvasElement; score: number }
export interface UiHooks { enter: () => void; again: () => void; change: (c: Config) => void; seams: () => void; /** the list of what has been found, and what to do when it is put away */ list: () => { found: number; total: number; sections: Section[] }; forget: () => void; /** the address that takes the list to another browser */ along: () => string; /** how many lines are on the list the address has brought along, if there is anything new on it, and to add them */ brought: () => number; bring: () => void }

const el = <K extends keyof HTMLElementTagNameMap>(t: K, o: Partial<Record<string, string>> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = document.createElement(t); for (const [k, v] of Object.entries(o)) if (v != null) e.setAttribute(k, v); e.append(...kids); return e; };

export class Ui {
  root = document.getElementById('ui')!; private hintEl = document.getElementById('hint')!; private wait = document.getElementById('wait')!; private noteEl = document.getElementById('note')!; private go: HTMLButtonElement | null = null; private hintT = 0; private noteT = 0; /** what is open under the list */ private menu: () => void = () => {}; /** is the list open? */ listing = false;
  constructor(private cfg: Config, private on: UiHooks) {}

  private head(no: string): HTMLElement { return el('div', { class: 'head' }, el('span', {}, 'DESCRIPTION'), el('span', {}, no)); }
  private range(k: keyof Config, a: number, b: number, name: string): HTMLInputElement { const i = el('input', { type: 'range', min: String(a), max: String(b), step: String((b - a) / 100), 'aria-label': name }); i.value = String(this.cfg[k]); i.addEventListener('input', () => { this.cfg[k] = +i.value; this.on.change(this.cfg); }); return i; }
  private dial(): HTMLElement {
    const said = el('div', { class: 'said' }, meaning(this.cfg.cursor)), r = this.range('cursor', 0, 1, 'How much should you notice?'); r.addEventListener('input', () => { said.textContent = meaning(this.cfg.cursor); });
    return el('label', {}, el('b', {}, 'How much should you notice?'), r, el('div', { class: 'ends' }, el('span', {}, 'barely anything'), el('span', {}, 'everything')), said);
  }
  private row(k: keyof Config, a: number, b: number, name: string): HTMLElement { return el('label', { class: 'row' }, el('span', {}, name), this.range(k, a, b, name)); }
  private show(...cards: HTMLElement[]): void { this.listing = false; this.noteEl.classList.remove('on'); this.root.replaceChildren(...cards); this.root.classList.add('on'); this.root.scrollTop = 0; }

  /** was: they have been here before, and how long ago that is, in words */
  title(touch: boolean, was = ''): void {
    this.back = !!was; this.menu = () => this.title(touch, was);
    this.go = el('button', { type: 'button', disabled: '' }, 'One moment'); this.go.addEventListener('click', () => this.on.enter());
    this.show(el('section', { class: 'paper' }, this.head('0001'), el('h1', {}, 'SAME FROM HERE'),
      el('p', {}, 'Rooms, one after another. You walk around in them and look at the walls.'), el('p', {}, was || 'Some of them look like other ones. From where you stand, that is the same thing.'),
      this.dial(), this.go,
      ...(this.on.brought() ? [this.bringer(touch, was)] : []), ...(this.on.list().found ? [this.lister()] : []), el('p', { class: 'small', style: 'margin:14px 0 0' }, touch ? 'Left thumb walks, right thumb looks. Headphones help.' : 'WASD walks, the mouse looks, Shift hurries, L lists what you have found, Esc stops. Headphones help.'),
      el('div', { class: 'sign' }, 'seen by ', el('i', {}, 'nobody')), el('div', { class: 'stamp', 'aria-hidden': 'true' }, 'CLOSER')));
  }
  ready(): void { if (this.go) { this.go.disabled = false; this.go.textContent = this.back ? 'Go back in' : 'Go in'; } }
  private back = false;
  /** clicked before the first room was finished */
  busy(): void { if (this.go) { this.go.disabled = true; this.go.textContent = 'One moment'; } }

  pause(o: { shots: Shot[]; seed: number; returns: number; minutes: number; seams: boolean; touch: boolean; /** a picture of whoever is playing */ me?: { canvas: HTMLCanvasElement; attempt: number } | null }): void {
    this.menu = () => this.pause(o); const go = el('button', { type: 'button' }, 'Go on'), again = el('button', { type: 'button', class: 'quiet' }, 'Start somewhere else'), seams = el('button', { type: 'button', class: 'quiet' }, o.seams ? 'Hide the seams' : 'Show the seams' + (o.touch ? '' : ' (Tab)'));
    go.addEventListener('click', () => this.on.enter()); again.addEventListener('click', () => this.on.again()); seams.addEventListener('click', () => { this.on.seams(); this.on.enter(); });
    const card = el('section', { class: 'paper' }, this.head(String(o.seed)), el('h1', {}, 'YOU STOPPED'), this.dial(), el('div', { style: 'height:12px' }),
      this.row('look', 0.05, 1, o.touch ? 'Looking speed' : 'Mouse speed'), this.row('fov', 48, 80, 'Field of view'), this.row('sound', 0, 1, 'Sound'), this.row('film', 0, 1, 'Old camera'), this.row('bright', 0.6, 1.6, 'Brightness'),
      go, el('div', {}, this.lister(), seams, again));
    const cards = [card]; if (o.shots.length || o.me) {
      const g = el('div', { id: 'shots' }); for (const s of o.shots.slice(o.me ? -7 : -8)) g.append(el('figure', {}, s.canvas, el('figcaption', {}, `${s.name.toLowerCase()}, attempt ${s.attempt}`)));
      if (o.me) g.append(el('figure', {}, o.me.canvas, el('figcaption', {}, `you, attempt ${o.me.attempt}`)));
      cards.push(el('section', { class: 'paper two' }, this.head(`${Math.max(1, Math.round(o.minutes))} min`), el('h1', {}, 'PLACES THAT KEEP HAPPENING'), g, el('p', { class: 'small', style: 'margin:12px 0 0' }, o.returns ? `You have been put back ${o.returns === 1 ? 'once' : o.returns + ' times'}. You did not walk there.` : 'You walked to all of these yourself.')));
    }
    this.show(...cards); go.focus({ preventScroll: true });
  }
  private lister(): HTMLElement { const { found, total } = this.on.list(), b = el('button', { type: 'button', class: 'quiet' }, `What you have found (${found} of ${total})`); b.addEventListener('click', () => this.list()); return b; }
  /** they have come here with a list from somewhere else. It is only added if they say so: it gives away whatever is on it */
  private bringer(touch: boolean, was: string): HTMLElement { const b = el('button', { type: 'button', class: 'quiet' }, `Add the list from this link (${this.on.brought()} found)`); b.addEventListener('click', () => { this.on.bring(); this.title(touch, was); }); return b; }
  /** what there is to find, by where it is found. Nothing is given away: there is only a line for everything */
  list(back?: () => void): void {
    const { found, total, sections } = this.on.list(), shut = el('button', { type: 'button' }, back ? 'Go on' : 'Back'), blank = (): HTMLElement => el('i', {}, '???'), all = el('div', { class: 'finds' });
    for (const s of sections) {
      const rows = s.lines.map((l) => { const e = el(s.small ? 'span' : 'li', l.name ? { class: 'has' } : {}, l.name ?? blank()); if (l.name && l.of > 1) e.append(el('span', { class: 'pips', 'aria-label': `${l.got} of ${l.of} versions` }, ...Array.from({ length: l.of }, (_, i) => el('b', i < l.got ? { class: 'on' } : {})))); return e; });
      all.append(el('section', {}, el('h2', {}, el('span', {}, s.name ?? '???'), el('span', {}, `${s.done}/${s.lines.length}`)), el(s.small ? 'p' : 'ul', {}, ...rows)));
    }
    let sure = false; const no = el('button', { type: 'button', class: 'quiet' }, 'Forget all of it'); no.addEventListener('click', () => { if (!sure) { sure = true; no.textContent = 'Really? Click again'; return; } this.on.forget(); this.list(back); });
    shut.addEventListener('click', () => { if (back) back(); else this.menu(); }); const along = el('a', { class: 'quiet', href: this.on.along(), target: '_blank', rel: 'noopener', title: 'The list stays in this browser. This link opens the game with a copy of it, here or in any other browser.' }, 'Take it along');
    this.show(el('section', { class: 'paper wide' }, this.head(`${found} of ${total}`), el('h1', {}, 'FOUND SO FAR'), el('p', { class: 'small' }, found ? 'Whatever is not on it yet has a line of its own. The squares are the versions of it you have seen.' : 'Nothing yet. There is a line for everything there is.'), all, shut, ...(found ? [along, no] : []))); this.listing = true; shut.focus({ preventScroll: true });
  }
  /** a line at the edge of the picture: this is on the list now */
  noted(t: string): void { this.noteEl.textContent = t; this.noteEl.classList.add('on'); clearTimeout(this.noteT); this.noteT = window.setTimeout(() => this.noteEl.classList.remove('on'), 3800); }
  hide(): void { this.listing = false; this.root.classList.remove('on'); (document.activeElement as HTMLElement | null)?.blur?.(); }
  /** black with one line of text */
  curtain(on: boolean, text = 'one moment'): void { if (on) this.wait.textContent = text; this.wait.classList.toggle('off', !on); }
  hint(t: string, sec = 6): void { this.hintEl.textContent = t; this.hintEl.classList.add('on'); clearTimeout(this.hintT); this.hintT = window.setTimeout(() => this.hintEl.classList.remove('on'), sec * 1000); }
  unhint(): void { this.hintEl.classList.remove('on'); }
}
