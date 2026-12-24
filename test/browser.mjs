// headless Chrome on the real GPU. Every browser-driven test gets its browser from here, never from puppeteer directly:
// a hidden Chrome that locks the pointer takes hold of the real mouse of whoever is using this computer.
// And it is not to be slowed down: see gentle.mjs. On top of that there is one test browser at a time, however many tests are
// started (the others wait their turn), and it builds rooms on two threads. THREADS=6 is what a visitor's browser would use.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { constants, setPriority } from 'node:os';
import { gentle } from './gentle.mjs';

gentle();
const THREADS = +(process.env.THREADS ?? 2), turn = process.platform === 'win32' ? '\\\\.\\pipe\\backrooms-test-browser' : { host: '127.0.0.1', port: 47113 }; let mine = null;
/** wait until no other test has a browser open. The system takes the pipe back when we end, however we end */
async function myTurn() {
  for (let said = false; !mine; ) {
    const s = createServer(), ok = await new Promise((r, no) => { s.once('error', (e) => (e.code === 'EADDRINUSE' || e.code === 'EACCES' ? r(false) : no(e))); s.listen(turn, () => r(true)); });
    if (ok) { mine = s; s.unref(); return; } if (!said) { said = true; console.log('waiting for another test browser to finish'); } await new Promise((r) => setTimeout(r, 1000));
  }
}

/** the page believes it has the pointer, Windows never hears about it */
const pretendLock = () => {
  let held = null; const tell = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held });
  Element.prototype.requestPointerLock = function () { held = this; tell(); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (held) { held = null; tell(); } };
};

/** a browser whose pages cannot touch the real mouse */
export async function launch({ w = 1280, h = 720, args = [], timeout = 60000 } = {}) {
  await myTurn();
  const browser = process.env.BROWSER === 'firefox' ? await puppeteer.launch({ // BROWSER=firefox node test/...
    browser: 'firefox', executablePath: process.env.FIREFOX ?? 'C:/Program Files/Mozilla Firefox/firefox.exe', headless: true, args: [`--width=${w}`, `--height=${h}`], defaultViewport: { width: w, height: h }, protocolTimeout: timeout,
    extraPrefsFirefox: { 'webgl.force-enabled': true, 'media.volume_scale': '0.0', 'media.autoplay.default': 0, 'dom.min_background_timeout_value': 4 },
  }) : await puppeteer.launch({
    executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required', '--mute-audio', `--window-size=${w},${h}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...args],
    defaultViewport: { width: w, height: h }, protocolTimeout: timeout,
  });
  // Chrome gives some of its processes a higher priority again, whenever it likes
  if (process.env.BROWSER !== 'firefox') { const cdp = await browser.target().createCDPSession(), calm = async () => { try { for (const p of (await cdp.send('SystemInfo.getProcessInfo')).processInfo) try { setPriority(p.id, constants.priority.PRIORITY_LOW); } catch { /* gone already */ } } catch { clearInterval(again); } }, again = setInterval(calm, 3000); again.unref(); await calm(); }
  const fresh = browser.newPage.bind(browser); browser.newPage = async () => { const page = await fresh(); await page.evaluateOnNewDocument(pretendLock); await page.evaluateOnNewDocument((n) => Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { configurable: true, get: () => n + 2 }), THREADS); return page; }; return browser;
}
/** the game as a visitor gets it */
/** PAGE=other.html: look at another build than the one lying here */
export const url = (hash = '', query = '') => pathToFileURL(resolve(process.env.PAGE ?? 'backrooms.html')).href + query + (hash === '' ? '' : '#' + hash);

/**
 * nap(seconds): let the builders work, after a wanderer has walked for so many simulated seconds. Used while rooms are being
 * built, it keeps the wanderer at PACE times real life. Any faster and it finds every new way out still closed, turns round,
 * and spends hours between the same three rooms: a test that looks long and has seen nothing.
 */
const napping = (pace) => { window.nap = (walked = 0) => new Promise((r) => setTimeout(r, 1 + (walked * 1000) / pace)); };

/** the game in ?manual mode: nothing moves unless told to, the insides are in window.__bk */
export async function open({ w = 1280, h = 720, query = '', quiet = false } = {}) {
  const browser = await launch({ w, h, timeout: 600000 }), page = await browser.newPage(), errors = [];
  page.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warn') { errors.push(m.text()); if (!quiet) console.log('[' + t + ']', m.text().slice(0, 1500)); } else if (!quiet) console.log('[page]', m.text().slice(0, 600)); });
  page.on('pageerror', (e) => { errors.push(String(e)); console.log('[pageerror]', String(e.stack ?? e).slice(0, 2500)); });
  // never leave a browser behind if the page fails
  try { await page.goto(url('', query), { waitUntil: 'domcontentloaded', timeout: 240000 }); await page.waitForFunction(() => window.__bk, { timeout: 240000 }); /* on a computer that is busy with other things it takes that long */ await page.evaluate(napping, +(process.env.PACE ?? 6)); } catch (e) { await browser.close(); throw e; }
  return { browser, page, errors };
}
/** grab the canvas of the last rendered frame */
export const png = (page, path) => page.screenshot({ path, type: path.endsWith('.jpg') ? 'jpeg' : 'png', ...(path.endsWith('.jpg') ? { quality: 88 } : {}) });
