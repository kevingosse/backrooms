export type GL = WebGL2RenderingContext;

export function compile(gl: GL, vs: string, fs: string, name = ''): WebGLProgram {
  const mk = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, '#version 300 es\n' + src); gl.compileShader(s);
    return s;
  };
  const p = gl.createProgram()!, v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = (s: WebGLShader, src: string) => {
      const l = gl.getShaderInfoLog(s); if (!l) return '';
      const m = /ERROR: \d+:(\d+)/.exec(l), n = m ? +m[1] : 0, lines = ('#version 300 es\n' + src).split('\n');
      return l + lines.slice(Math.max(0, n - 3), n + 2).map((t, i) => `${Math.max(0, n - 3) + i + 1}: ${t}`).join('\n');
    };
    throw new Error(`shader ${name}: ${gl.getProgramInfoLog(p)}\n${log(v, vs)}\n${log(f, fs)}`);
  }
  gl.deleteShader(v); gl.deleteShader(f);
  return p;
}

/** start compiling without waiting: asking for the result is what blocks, and the driver has threads for this */
function begin(gl: GL, v: string, f: string): WebGLProgram {
  const p = gl.createProgram()!; for (const [t, q] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const s = gl.createShader(t)!; gl.shaderSource(s, '#version 300 es\n' + q); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
  gl.linkProgram(p); return p;
}

/** program + lazily cached uniform locations. Compiled in the background, checked on first use */
export class Prog {
  p: WebGLProgram; private ok = false;
  private loc = new Map<string, WebGLUniformLocation | null>();
  constructor(private gl: GL, private vs: string, private fs: string, private name = '') { gl.getExtension('KHR_parallel_shader_compile'); this.p = begin(gl, vs, fs); }
  /** true once asking for the result no longer blocks */
  done(): boolean { const e = this.gl.getExtension('KHR_parallel_shader_compile'); return !e || !!this.gl.getProgramParameter(this.p, e.COMPLETION_STATUS_KHR); }
  use(): this { const gl = this.gl; if (!this.ok) { if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) { gl.deleteProgram(this.p); this.p = compile(gl, this.vs, this.fs, this.name); } this.ok = true; } gl.useProgram(this.p); return this; }
  u(n: string): WebGLUniformLocation | null {
    let l = this.loc.get(n);
    if (l === undefined) { l = this.gl.getUniformLocation(this.p, n); this.loc.set(n, l); }
    return l;
  }
  i(n: string, v: number): this { this.gl.uniform1i(this.u(n), v); return this; }
  f(n: string, v: number): this { this.gl.uniform1f(this.u(n), v); return this; }
  f2(n: string, a: number, b: number): this { this.gl.uniform2f(this.u(n), a, b); return this; }
  f3(n: string, a: number, b: number, c: number): this { this.gl.uniform3f(this.u(n), a, b, c); return this; }
  f4(n: string, a: number, b: number, c: number, d: number): this { this.gl.uniform4f(this.u(n), a, b, c, d); return this; }
  v4(n: string, l: Float32Array): this { this.gl.uniform4fv(this.u(n), l); return this; }
  i2(n: string, a: number, b: number): this { this.gl.uniform2i(this.u(n), a, b); return this; }
  u4(n: string, l: Uint32Array): this { this.gl.uniform4uiv(this.u(n), l); return this; }
  m4(n: string, m: Float32Array): this { this.gl.uniformMatrix4fv(this.u(n), false, m); return this; }
  tex(n: string, unit: number, t: WebGLTexture | null, target?: number): this {
    const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target ?? gl.TEXTURE_2D, t); gl.uniform1i(this.u(n), unit); return this;
  }
}

export interface RT { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number; depth?: WebGLTexture | null }

export function makeTex(gl: GL, w: number, h: number, ifmt: number, filter: number, wrap: number = gl.CLAMP_TO_EDGE): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, ifmt, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
export function makeRT(gl: GL, w: number, h: number, ifmt: number, filter: number, depth = false): RT {
  const tex = makeTex(gl, w, h, ifmt, filter), fb = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let d: WebGLTexture | null = null;
  if (depth) { d = makeTex(gl, w, h, gl.DEPTH_COMPONENT24, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); }
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete 0x' + st.toString(16));
  return { fb, tex, w, h, depth: d };
}
export function freeRT(gl: GL, r: RT | null | undefined): void {
  if (!r) return; gl.deleteFramebuffer(r.fb); gl.deleteTexture(r.tex); if (r.depth) gl.deleteTexture(r.depth);
}

/** vertex shader for a full-screen triangle, no buffers needed */
export const FSQ = `precision highp float; out vec2 vUv; uniform float uFlip, uHead; // 1: left is right, and 1: it is upside down, which is left and right as well as up and down
void main(){ vec2 p = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUv = p*.5+.5; gl_Position = vec4(vec2(p.x*(1.-2.*uFlip),p.y)*(1.-2.*uHead),0.,1.); }`;
