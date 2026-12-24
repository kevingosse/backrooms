import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const T = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function writePng(path: string, w: number, h: number, rgb: Uint8Array): void {
  const raw = new Uint8Array(h * (w * 3 + 1)); for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  const chunk = (t: string, d: Uint8Array) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); b.set(d, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))]));
}
export class Img {
  d: Uint8Array; constructor(public w: number, public h: number, bg = 0x101010) { this.d = new Uint8Array(w * h * 3); this.rect(0, 0, w, h, bg); }
  rect(x: number, y: number, w: number, h: number, c: number): void { for (let b = Math.max(0, y | 0); b < Math.min(this.h, y + h); b++) for (let a = Math.max(0, x | 0); a < Math.min(this.w, x + w); a++) { const i = (b * this.w + a) * 3; this.d[i] = c >> 16; this.d[i + 1] = (c >> 8) & 255; this.d[i + 2] = c & 255; } }
  save(p: string): void { writePng(p, this.w, this.h, this.d); }
}
