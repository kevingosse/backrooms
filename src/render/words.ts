import { RNG } from '../core/rng.ts';
import { FIGURE, GH, GW, LETTERS, LINE, UP, WAYS, WORDS_H, WORDS_W, letterBox, strokes } from '../world/words.ts';
import { GL } from './gl.ts';

/** write every letter down, a few times each: white on black, one channel */
export function paintWords(gl: GL): WebGLTexture {
  const cv = document.createElement('canvas'); cv.width = WORDS_W; cv.height = WORDS_H; const c = cv.getContext('2d')!, r = new RNG(77); c.fillStyle = '#000'; c.fillRect(0, 0, WORDS_W, WORDS_H); c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round';
  const draw = (p: [number, number][], round: boolean, w: number): void => { c.lineWidth = w; c.beginPath(); c.moveTo(p[0][0], p[0][1]); if (round && p.length > 2) { for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(p[p.length - 1][0], p[p.length - 1][1]); } else for (const q of p.slice(1)) c.lineTo(q[0], q[1]); c.stroke(); };
  for (const ch of LETTERS) for (let k = 0; k < WAYS; k++) {
    const b = letterBox(ch, k)!, u = UP / 6, sx = 5.6, sl = r.range(0.02, 0.14), X = b.x + GW / 2 - 2 * sx - 3 * u * sl, Y = b.y + (GH + UP) / 2;
    for (const s of strokes(ch)) { const p = s.pts.map(([x, y]): [number, number] => { const v = y + r.range(-0.17, 0.17); return [X + (x + r.range(-0.17, 0.17)) * sx + v * u * sl, Y - v * u]; }); draw(p, s.round, r.range(4.2, 5.4)); if (r.chance(0.3)) draw(p.map(([x, y]) => [x + r.range(-1.8, 1.8), y + r.range(-1.8, 1.8)]), s.round, 2); }
  }
  // somebody, as an outline: 1.8 m are 500 pixels
  const F = FIGURE, m = F.x + F.w / 2, y = (h: number): number => F.y + F.h - 6 - h * 277, both = (l: [number, number][], w = 4.4): void => { for (const s of [-1, 1]) for (let q = 0; q < 2; q++) draw(l.map(([a, h]): [number, number] => [m + s * a * 277 + r.range(-1.4, 1.4), y(h) + r.range(-1.4, 1.4)]), true, q ? 1.8 : w); };
  both([[0, 1.79], [0.062, 1.78], [0.09, 1.7], [0.088, 1.62], [0.06, 1.54], [0.052, 1.48]]); both([[0.052, 1.48], [0.13, 1.44], [0.225, 1.4], [0.26, 1.3], [0.285, 1.08], [0.30, 0.88], [0.32, 0.6], [0.3, 0.54], [0.27, 0.58], [0.25, 0.86], [0.215, 1.08], [0.19, 1.24]]); both([[0.19, 1.24], [0.18, 1], [0.185, 0.85], [0.175, 0.45], [0.15, 0.08], [0.19, 0.02], [0.07, 0.01], [0.05, 0.4], [0.02, 0.8]]);
  for (let q = 0; q < 3; q++) draw(Array.from({ length: 14 }, (_, i): [number, number] => [LINE.x + (LINE.w * i) / 13, LINE.y + LINE.h / 2 + r.range(-1.6, 1.6) + (q - 1) * 2]), true, q === 1 ? 4.6 : 1.6);
  const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
}
