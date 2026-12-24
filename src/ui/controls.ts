/** Keyboard, mouse, pointer lock with a drag fallback, touch, and a gamepad if there is one. */
import type { Input } from '../game/player.ts';
import type { Config } from './settings.ts';

export class Controls {
  private keys = new Set<string>(); private mx = 0; private my = 0; private drag = -1; private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null; private lookId = -1; private lx = 0; private ly = 0;
  /** pointer lock was refused (sandboxed frame, old browser): hold the button and drag instead */
  dragging = false; touch = matchMedia('(pointer: coarse)').matches; active = false; onStop: () => void = () => {}; onKey: (code: string, e: KeyboardEvent) => void = () => {}; private wasLocked = false;

  constructor(private el: HTMLCanvasElement, private cfg: Config) {
    window.addEventListener('keydown', (e) => { if (this.active && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.onKey(e.code, e); this.keys.add(e.code); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code)); window.addEventListener('blur', () => { this.keys.clear(); if (this.active && !this.touch) this.onStop(); });
    window.addEventListener('mousemove', (e) => { if (this.active && (document.pointerLockElement === el || this.drag >= 0)) { const m = 400; this.mx += Math.max(-m, Math.min(m, e.movementX)); this.my += Math.max(-m, Math.min(m, e.movementY)); } });
    document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === el; if (this.wasLocked && !on && this.active) this.onStop(); this.wasLocked = on; });
    el.addEventListener('pointerdown', (e) => {
      if (!this.active) return; if (e.pointerType === 'touch') { this.touch = true; if (e.clientX < innerWidth * 0.45 && !this.stick) this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; else if (this.lookId < 0) { this.lookId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; } el.setPointerCapture(e.pointerId); return; }
      if (this.dragging) { this.drag = e.pointerId; el.setPointerCapture(e.pointerId); } else if (document.pointerLockElement !== el) this.lock();
    });
    el.addEventListener('pointermove', (e) => { if (this.stick && e.pointerId === this.stick.id) { this.stick.dx = e.clientX - this.stick.x; this.stick.dy = e.clientY - this.stick.y; } else if (e.pointerId === this.lookId) { this.mx += (e.clientX - this.lx) * 2.2; this.my += (e.clientY - this.ly) * 2.2; this.lx = e.clientX; this.ly = e.clientY; } });
    const up = (e: PointerEvent): void => { if (this.stick && e.pointerId === this.stick.id) this.stick = null; if (e.pointerId === this.lookId) this.lookId = -1; if (e.pointerId === this.drag) this.drag = -1; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** call from a click */
  start(): void { this.active = true; this.keys.clear(); this.mx = this.my = 0; this.el.focus({ preventScroll: true }); if (!this.touch && !this.dragging) this.lock(); }
  stop(): void { this.active = false; this.keys.clear(); this.stick = null; this.lookId = this.drag = -1; if (document.pointerLockElement) document.exitPointerLock(); }
  /** Chrome refuses for about a second after Esc, so a refusal is only final when it repeats */
  private lock(n = 0): void {
    const give = (): void => { if (!this.active || document.pointerLockElement === this.el) return; if (n < 4) setTimeout(() => { if (this.active) this.lock(n + 1); }, 400); else { this.dragging = true; this.onDrag(); } };
    if (!this.el.requestPointerLock) { this.dragging = true; this.onDrag(); return; } try { const p = this.el.requestPointerLock({ unadjustedMovement: n < 2 } as unknown as undefined) as unknown as Promise<void> | undefined; if (p && p.catch) p.catch(give); else setTimeout(give, 500); } catch { give(); }
  }
  onDrag: () => void = () => {};

  read(dt: number): Input {
    const k = (...c: string[]): number => (c.some((q) => this.keys.has(q)) ? 1 : 0), sens = 0.0008 + this.cfg.look * 0.0029;
    let fwd = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), side = k('KeyD') - k('KeyA'), run = k('ShiftLeft', 'ShiftRight') > 0, dyaw = this.mx * sens + (k('ArrowRight') - k('ArrowLeft')) * 1.9 * dt, dpitch = -this.my * sens; this.mx = this.my = 0;
    if (this.stick) { const r = Math.min(innerWidth, innerHeight) * 0.13, l = Math.hypot(this.stick.dx, this.stick.dy); if (l > 6) { const q = Math.min(1, l / r) / l; side += this.stick.dx * q; fwd -= this.stick.dy * q; run ||= l > r * 1.7; } }
    const p = navigator.getGamepads?.().find((g) => g && g.connected && g.axes.length >= 4); if (p) { const d = (v: number): number => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84); side += d(p.axes[0]); fwd -= d(p.axes[1]); dyaw += d(p.axes[2]) * Math.abs(d(p.axes[2])) * 3.4 * dt * (0.5 + this.cfg.look); dpitch -= d(p.axes[3]) * Math.abs(d(p.axes[3])) * 2.2 * dt * (0.5 + this.cfg.look); run ||= !!(p.buttons[10]?.pressed || (p.buttons[7]?.value ?? 0) > 0.4); }
    return { fwd, side, run, dyaw, dpitch };
  }
}
