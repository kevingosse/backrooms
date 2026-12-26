import { Built } from '../build/built.ts';
import { ATLAS_W, CHUNK, K_CEIL, K_FLOOR, PropMesh, VSTRIDE } from '../build/mesher.ts';
import { Iso, isoCX, isoCZ, isoPX, isoPZ } from '../core/iso.ts';
import { M4, V3, m4, m4inv, m4mul, m4persp, m4view, smooth } from '../core/math.ts';
import { ray } from '../gen/props_cinema.ts';
import { throws } from '../gen/props_snow.ts';
import { YARD } from '../gen/props_yard.ts';
import { num } from '../gen/registry.ts';
import { SPACE, frameOf } from '../world/belt.ts';
import { hollow } from '../world/deep.ts';
import { film } from '../world/film.ts';
import { M, MATS } from '../world/mats.ts';
import { inShaft } from '../world/spiral.ts';
import { CELL, CLEARLY, Sheet, WATER, twin as same } from '../world/sheet.ts';
import { VisibleSet } from '../world/visible.ts';
import { FSQ, GL, Prog, RT, freeRT, makeRT, makeTex } from './gl.ts';
import { FS_GROUND, HALO } from './ground.ts';
import { paintWords } from './words.ts';
import * as SH from './shaders.ts';
import { MatTextures, makeMaterials, materialPrograms } from './texgen.ts';
import { paintAtlas } from './atlas.ts';
import { FS_PANE } from './pane.ts';
import type { Sense } from './sense.ts';
import { FS_FOIL } from './foil.ts';
import { DIM, DIP, type Dive, FS_LID, SIDES, THICK, VS_LID, WIDER, poolOf } from './plunge.ts';
import { FS_FRAME } from './frames.ts';
import { FS_TUB, FS_YARD } from './yard.ts';
import { surf } from '../world/surf.ts';
import { within } from '../world/plunge.ts';
import { twists } from '../world/upside.ts';
import { FS_SOLE, VS_SOLE, solesVao } from './soles.ts';
import { type Cloudy, filmed } from '../world/cloud.ts';
import { FS_CLOUD, VS_CLOUD, shapeTex } from './cloud.ts';
import { FS_FLAKE, VS_FLAKE } from './flakes.ts';
import { DRIP, DROUGHT, FS_RAIN, type Rainfall, VS_RAIN, rainVao } from './rain.ts';
import { SOLE } from '../game/soles.ts';

const OLD_H = 2048;
/** nearer than this (m) nothing is drawn, and nothing ever is. The larger it is, the better far away things can be told apart */
export const NEAR = 0.07;

/** in cells: after how much all patterns repeat, see PER in shaders.ts */
const WRAP = 160;
/** how brightly the haze in front of the sun shines */
const SUNLIT = 0.72;

export interface GpuSheet {
  b: Built; vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; lm: WebGLTexture; h: number;
  mirrors: number[]; screens: number[]; /** screens with something written on them, see scribe.ts */ pages: number[]; /** what shows where they have been, see prints.ts */ photos: number[]; /** the room itself, standing in it on a table: which of the things that is, or -1 */ nest: number; /** what a picture is painted on that is right from one place */ arts: number[]; /** what the cloud in it looks like, see render/cloud.ts */ cloud: WebGLTexture | null; /** the opening into the next storey, if there is one: from where to where it goes, then how far down and how far up this storey goes (m) */ well: number[] | null;
  bytes: number;
}

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number }

/** things that are not where they have been put, by their number: how much further (x, z). null: not there at all */
/** a lift that is somewhere else */
/** which one of the shaders in yard.ts draws what is behind this window */
const sight = (s: Sheet, m: PropMesh): number => (s.props[m.prop].type === 'filmframe' ? 4 : s.props[m.prop].type === 'foil' ? 3 : s.props[m.prop].type === 'rotorwing' ? 2 : s.props[m.prop].p.st === 5 ? 1 : 0), SIGHTS: [string, string][] = [[FS_YARD, 'yard'], [FS_TUB, 'tub'], [FS_PANE, 'pane'], [FS_FOIL, 'foil'], [FS_FRAME, 'frame']], KINDS = [0, 1, 2, 3, 4];
const OFF = [-1, 0, -1, 0, 0, 0, 0, 1], DRY = [-1, 0, 0, 0], /** nobody at any of the windows out there, and all is lit that is usually lit */ NOBODY = [...new Array<number>(20).fill(0), ...YARD.chair, 0, 0, 0, 0, 0, 0], /** no room is being washed */ STILL = new Array<number>(24).fill(0);
export type Moves = Map<number, [number, number] | Turn | null>;
const both = (a?: Moves, b?: Moves): Moves | undefined => (a?.size && b?.size ? new Map([...a, ...b]) : b?.size ? b : a);
/** something has been set moving, or the loose parts of it have (MB.loose): about a line through a point, each of them by its own angle (rad, a right-hand screw). all: it is not only its loose parts. In metres and directions of the place, like everything there */
export interface Turn { /** it is in a cabin that never stops, and its light is worked out where it is, see render/belt.ts: how high the floor of that is, how far to the side its middle, and how far up the other storey that light comes from; what goes round in there, and its lamp; what can be seen through the ways in of both */ cab?: { at: V3; even: V3; lamp: number; sky: Float32Array }; pin: V3; axis: V3; /** where that point has got to */ hop: V3; a: number[]; all?: boolean; /** it is round, and rolls: this is how bright the floor is where it is, and it is lit from above whichever way round it is. The fourth: how much of that counts already, and not what it has been built with */ light?: number[]; /** it falls through the floor: it is in two storeys at once, and all of it is in the picture of either */ whole?: boolean }
/** it goes nowhere, but through the floor */ const STAYS: Turn = { pin: [0, 0, 0], axis: [0, 1, 0], hop: [0, 0, 0], a: [], whole: true };
type Item = [number, number, PropMesh[], Turn?];

/** somebody who is not part of the place, see game/others.ts */
export interface Body {
  x: number; y: number; z: number; yaw: number; size: number; /** where in the step they are: half a turn for every foot. And how far the legs go */ phase: number; step: number; /** how far up they look */ nod?: number; /** they have raised one hand, 0..1. Below 0: the other one */ arm?: number;
  /** how far they have sat down, 0..1. How far round they look */ sit?: number; turn?: number; /** both hands hold a broom up, 0..1, and beyond that they push with it */ tool?: number; /** what they wear over it: which one of COATS, 0 is none */ coat?: number; /** they stand on the ceiling: y is how high that is */ hang?: boolean; /** the light they stand in comes from below */ low?: boolean; /** there is no floor below them for their shadow */ bare?: boolean; /** they lie on their back, x and z is where their hips are, and they face away from where their head is: how far their arms and legs are spread (rad) */ lie?: [number, number]; /** what they have on, from 1. 0: what everybody has on */ dress?: number;
  /** how much of them there is, 0..1 */ veil: number; light: number[]; /** 1: they are there. 2: they are in what floors and water show */ on: number;
}

/** a room that stands in itself on a table, k times as large, and that therefore stands on a table itself. at: the point it shrinks towards, which is the same one for all of them */
export interface Nest {
  at: [number, number, number]; k: number; /** what of it is on the table: these cells, up to the ceiling */ room: VisibleSet; top: number; /** can they see that */ small: boolean; folk: Body[];
  /** where somebody inside the small one is just now, and what they see from there. Null: there is a lid on it */ up: { pose: Pose; vis: VisibleSet } | null; tall: Body[];
}

/** from what one view calls right, up and ahead to what the other one does */
function turned(A: M4, B: M4): M4 { const m = m4(), f = [1, 1, -1]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let q = 0; for (let k = 0; k < 3; k++) q += A[k * 4 + i] * B[k * 4 + j]; m[j * 4 + i] = q * f[i] * f[j]; } return m; }
/** the same place, one or more storeys further down or up: where they are in that one. cut: what is above it, or below, belongs to the next. See game/deep.ts */
export interface Level { /** if it is another place */ g?: GpuSheet; lamp?: number[]; /** how much of its light gets as far as here */ gain?: number; pose: Pose; free: Iso; vis: VisibleSet | null; folk?: Body[]; move?: Moves; cut: number[]; /** its floor is so much further up: where the cabins are is only said for this one */ rise?: number }

/** what there is outside of a room of which one side is open, if that is quite another place: all of it is drawn first, and the room over it. Nothing in l: it is black out there. See game/den.ts */
export interface Outside { /** through what one sees it: from where to where that goes in x, and at which z the room ends. What is behind that belongs to other rooms, except for the bars, which reach out by 25 cm */ pane: number[]; l: Level[]; fog: number[]; soak: number[]; gain: number; /** how high its floor is, if one can see oneself in it, and how well */ reflY: number | null; reflK: number }
export interface FrameOpts {
  out?: Outside | null;
  /** they are under water, in the pool that goes on down, see render/plunge.ts */ dive?: Dive | null;
  /** see Level */ deep?: Level[]; /** what of the place they are in belongs to the next one already, and is left out */ cut?: number[]; /** the same for the one they are in, and what is left out of it (or moved) in this view only, and not where it is reflected */ gain?: number; ends?: Moves;
  g: GpuSheet; pose: Pose; tanV: number; vis: VisibleSet | null; free: Iso;
  oldMix: number; flick: number; /** what lamps that are not steady add to the light, as a colour: a bad tube, or a film. Then the same for the light that came along from the last place */ lamp: number[]; time: number; dt: number;
  fog: [number, number, number, number];
  /** planar reflection height, or null */
  reflY: number | null; reflK?: number; waterY: number | null; soak: number[]; /** how high up there is a mirror that they look into, and who is to be seen in nothing but that */ foil?: number | null; above?: Body[];
  mirror?: { move?: Moves; g: GpuSheet; pose: Pose; plane: [number, number, number, number]; free: Iso; vis?: VisibleSet | null; lamp?: number[]; /** who is to be seen in it */ folk?: Body[]; /** they are close to it: as sharp as everything else */ fine?: boolean; /** what is up in it is down here: how high up two things are together that change places. Left stays left then, so it is no mirror at all */ turn?: number; /** how much of its colour it has lost, 0..1. Right in front of one there is no glass */ clear?: number } | null;
  /** things that are somewhere else than where they were built, or nowhere: by how much, or null */ move?: Moves; /** what the lamps of the lift show, see gen/props_cabin.ts */ lift?: number[] | null;
  screen?: { g: GpuSheet; pose: Pose; free: Iso; vis?: VisibleSet | null; lamp?: number[]; /** a wide one: what it sees, up from the middle and across */ wide?: [number, number]; /** the same for one that is not */ tan?: number; /** it is looked at closely, and it may be in the picture itself */ fine?: boolean; move?: Moves; folk?: Body[]; deep?: Level[] } | null;
  art?: { g: GpuSheet; /** the place it is right from, and which way one looks there */ pose: Pose; /** how far it goes from the middle, up and across */ tan: [number, number]; /** what can be seen from there: in there, and here */ vis: VisibleSet; here: VisibleSet; lamp: number[]; /** how close they are: 1 is there */ k: number; /** the same key, the same picture */ key: string } | null;
  /** ground glass, and what is behind it. at: its middle. yaw: which way it faces. away: how far behind it the room is, and somebody. k: how well one can see through it */
  pane?: { g: GpuSheet; at: [number, number, number]; yaw: number; w: number; h: number; vis: VisibleSet; folk: Body[]; away: [number, number]; k: number; /** where the palm is, seen from here, in metres from the lower left corner, how far it is turned, how hard it is pressed (below 0: a left one) */ hands: number[][]; prints: number[][]; light: number[]; /** and what falls on a palm on the glass */ palm: number[] } | null; /** whoever stands behind the door that has light under it: x, z, how far apart their feet are, how much of the light they keep back */ feet?: number[];
  /** a projector somebody stands in front of, see game/shade.ts. lens: where it is. at: the middle of the picture, yaw: which way it faces. folk: who is in the light, themselves first. soft: how blurred, as a part of w, k: how much of them there is */
  beam?: { lens: [number, number, number]; at: [number, number, number]; yaw: number; w: number; h: number; folk: (Body | null)[]; soft: number[]; k: number[] } | null;
  /** they are looking through the eye in a door: how large it is, how far round one sees, how soft its edge is, and the tangent of half the height of the picture. And which one of them is darker than it should be, see game/peep.ts */ hole?: number[] | null; eye?: number[] | null;
  /** a wall of pictures, see game/watch.ts. set: those that get a new one now, i: which one. mons: time, how it runs, camera and disturbance of all of them. led: what time it is, and two numbers */
  wall?: { set: { i: number; g: GpuSheet; pose: Pose; free: Iso; vis: VisibleSet; lamp: number[]; fog: number[]; soak: number[]; gain: number; tan: number; folk: Body[]; deep?: Level[] }[]; mons: number[][]; led: number[] } | null;
  /** one more picture for the walls of a shaft, see game/ride.ts. i: which one of ten */ reel?: { i: number; g: GpuSheet; pose: Pose; free: Iso; vis: VisibleSet; lamp: number[]; fog: number[]; soak: number[]; gain: number; tan: number; folk: Body[] } | null;
  /** who is on the other side of the yard, see FS_YARD */ yard?: number[] | null; /** what goes past the windows while this room is in the machine, see TUB in yard.ts */ tub?: number[] | null;
  /** what is drawn by itself, in this room and in what one sees of it in the floor: the rooms in the machine, see game/vend.ts */ parts?: Piece[] | null;
  /** what is in the drum of the large washing machine, and what is on its glass, see game/laundry.ts */ drum?: { parts: Piece[]; suds: number[] } | null;
  grain: number; cam: number; bright: number; fade: number; nest?: Nest | null; folk?: Body[]; /** what feet have left on the floor, see game/soles.ts */ soles?: Float32Array | null; /** how it rains, see game/rain.ts */ rain?: Rainfall; /** and the cloud, see game/cloud.ts */ cloud?: Cloudy | null; /** hours, minutes, seconds, as parts of a whole turn */ clock?: number[];
  /** nobody is there yet. What cannot be drawn so early is left out */ lazy?: boolean;
  /** left is right, see Game.flip */ flip?: boolean; /** and up is down, see game/upside.ts */ head?: boolean; /** where the picture begins, NEAR if it is not said */ near?: number; /** what mirrors do not show is only coming back, 0..1 */ fresh?: number;
}

/** which of the programs for whole places this one needs, see HALLS */
const like = (s: Sheet): number => (s.tags.sea ? 1 : 0) | (s.tags.rain ? 2 : 0) | (s.sun ? 4 : 0) | (s.tags.snow ? 8 : 0) | (s.tags.film === 5 ? 16 : 0) | (s.belt ? 32 : 0) | (s.upside ? 64 : 0) | (s.plunge ? 128 : 0);
/** is it in view where it is now? It may have gone further than from one cell to the next */
/** could it be in view, wherever it has swung to? */
/** somebody walks about with it */ const roams = (t: Turn): boolean => Math.hypot(t.hop[0], t.hop[2]) > 1;
function swings(m: PropMesh, t: Turn, vis: VisibleSet, w: number): boolean { const n = 1 + Math.ceil(Math.hypot(t.hop[0], t.hop[2]) / CELL); for (const c of m.cells) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (vis.has(c + i + j * w)) return true; return false; }
function moved(m: PropMesh, [dx, dz]: [number, number], vis: VisibleSet, w: number): boolean { const x = dx / CELL, z = dz / CELL; for (const c of m.cells) { if (vis.has(c)) return true; if (Math.abs(x) + Math.abs(z) > 0.1) for (const X of [Math.floor(x), Math.ceil(x)]) for (const Z of [Math.floor(z), Math.ceil(z)]) if (vis.has(c + X + Z * w)) return true; } return false; }
/** something that is drawn by itself, wherever it happens to be and whichever way up. m: from where it is in its own place to where it is here. eye: where they are, seen from in there. k: how large it is here */
export interface Piece { g: GpuSheet; m: M4; eye: V3; k: number; free: Iso; /** which cells. None: only the things in it, and nothing of the room around them */ vis: VisibleSet | null; lamp?: number[]; fog?: number[]; soak?: number[]; /** what is above that is not there */ top?: number; /** see uDye */ dye?: [number, number]; gain?: number; folk?: Body[]; move?: Moves; /** and what is drawn by itself in there */ parts?: Piece[] }

export class Renderer {
  gl: GL; mats!: MatTextures; matTex: WebGLTexture; atlas!: WebGLTexture; private paint: Prog[];
  /** for almost every place. */ private plain: Prog; /** the same for places by the sea and for those where it rains, made when the first one of them is there: see HALLS */ private halls: (Prog | null)[] = new Array<Prog | null>(SH.HALLS.length * 8).fill(null); /** the one of them for the place that is being drawn */ private main: Prog; /** the rain itself */ private drip: { p: Prog | null; flake: Prog | null; vao: WebGLVertexArrayObject; buf: WebGLBuffer; l: Float32Array } | null = null; /** what light the rain was in where they have just been, for the cells of the place they are in now */ private shone = new Map<number, number[]>(); /** the lamps over the snow: what one sees of it depends on where the light comes from. x, z, how high above the floor, how strong. And those of the place they have just been in, for as long as its light is still to be seen */ private bulbs = new WeakMap<GpuSheet, number[][]>(); private were: number[][] = []; /** knows everything the first one knows, and all that is rarely seen. It takes a few seconds longer, and nobody has to wait for it before they go in */ private rare: Prog; /** what is outside, see yard.ts: the yard, and the drum. They are made as soon as there is a window to look out of */ private sights: (Prog | null)[] = [null, null]; private copy: Prog; private ssao: Prog; private shine: Prog; private aoBlur: Prog; private down: Prog; private up: Prog; private expo: Prog; private post: Prog; private diff: Prog; private blit: Prog; private easel: Prog; private ground: Prog;
  private empty: WebGLVertexArrayObject; private black: WebGLTexture; /** footprints: made when there are any for the first time */ private sole: { p: Prog; vao: WebGLVertexArrayObject; buf: WebGLBuffer; l: Float32Array | null } | null = null;
  old: RT; private copyVao: WebGLVertexArrayObject; private copyBuf: WebGLBuffer;
  private ms: { fb: WebGLFramebuffer; c: WebGLRenderbuffer; n: WebGLRenderbuffer; d: WebGLRenderbuffer } | null = null;
  /** which way glazed surfaces face and how much they shine; and what they mirror */
  private face!: WebGLTexture; private glint!: RT;
  private hdr!: RT; private ao1!: RT; private ao2!: RT; private bloom: RT[] = []; private bloomUp: RT[] = []; private exp: [RT, RT]; private expI = 0;
  private refl: RT | null = null; /** the same for another place that is outside of this one */ private outer: RT | null = null; /** what a mirror overhead shows */ private over: RT | null = null; private under: RT | null = null; private mir: RT | null = null; private scr: RT; private big: RT | null = null; private duo: [RT, RT] | null = null; private photos: WebGLTexture | null = null; private wall: [number, number] = [0, 0]; /** which of the two is on */ private shown: WebGLTexture;
  w = 0; h = 0; samples = 4; scale = 1; firstExpo = true;
  P: M4 = m4(); V: M4 = m4(); VP: M4 = m4();
  /** what somebody looks like */ man: GpuSheet | null = null; private now = [0, 0, 0];
  stats = { draws: 0, tris: 0 }; /** what was ready how many milliseconds after the page was opened, for tests */ boot: string[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This needs WebGL 2.');
    this.gl = gl; this.lap('gl');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This needs EXT_color_buffer_float.');
    gl.getExtension('OES_texture_float_linear');
    this.main = this.plain = this.halls[0] = new Prog(gl, SH.VS_MAIN, SH.FS_MAIN, 'main'); this.rare = new Prog(gl, SH.VS_MAIN, SH.FS_RARE, 'rare');
    this.copy = new Prog(gl, SH.VS_COPY, SH.FS_COPY, 'copy');
    this.ssao = new Prog(gl, FSQ, SH.FS_SSAO, 'ssao'); this.shine = new Prog(gl, FSQ, SH.FS_SHINE, 'shine'); this.aoBlur = new Prog(gl, FSQ, SH.FS_AOBLUR, 'aoblur');
    this.down = new Prog(gl, FSQ, SH.FS_DOWN, 'down'); this.up = new Prog(gl, FSQ, SH.FS_UP, 'up');
    this.expo = new Prog(gl, FSQ, SH.FS_EXPO, 'expo'); this.post = new Prog(gl, FSQ, SH.FS_POST, 'post');
    this.diff = new Prog(gl, FSQ, SH.FS_DIFF, 'diff'); this.easel = new Prog(gl, FSQ, SH.FS_ART, 'art'); this.ground = new Prog(gl, FSQ, FS_GROUND, 'ground');
    this.blit = new Prog(gl, FSQ, 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; void main(){ o = texture(uTex,vUv); }', 'blit');
    this.paint = materialPrograms(gl);
    this.empty = gl.createVertexArray()!;
    this.black = makeTex(gl, 1, 1, gl.RGBA8, gl.NEAREST);
    this.old = makeRT(gl, ATLAS_W, OLD_H, gl.RGBA16F, gl.LINEAR);
    this.exp = [makeRT(gl, 1, 1, gl.RGBA16F, gl.NEAREST), makeRT(gl, 1, 1, gl.RGBA16F, gl.NEAREST)];
    this.scr = makeRT(gl, 320, 240, gl.SRGB8_ALPHA8, gl.LINEAR, true); /* or what is dark in it comes in patches */ this.shown = this.scr.tex;
    // material parameters
    const d = new Float32Array(MATS.length * 4 * 4);
    MATS.forEach((m, i) => {
      d.set([...m.tint, m.layer], i * 4);
      d.set([m.rough, m.nrm, m.scale, m.free], (MATS.length + i) * 4);
      d.set([...m.skirtCol, m.glow || m.skirt], (MATS.length * 2 + i) * 4);
      d.set([m.stain, m.sheen, m.wains, m.wainsMat], (MATS.length * 3 + i) * 4);
    });
    this.matTex = makeTex(gl, MATS.length, 4, gl.RGBA32F, gl.NEAREST);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MATS.length, 4, gl.RGBA, gl.FLOAT, d);
    // lightmap page copier
    this.copyVao = gl.createVertexArray()!; this.copyBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.copyVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.copyBuf);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 56, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 56, 16); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 56, 32); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 56, 40);
    gl.bindVertexArray(null);
  }

  private lap(n: string): void { this.boot.push(n + ' ' + Math.round(performance.now())); }
  /** rings on the water, see game/wake.ts: x, z, how old, how high */ rings: number[] = [];
  /** where the cabins are that never stop, going up and going down: how high the floor of one of them is (m). How bright their lamps are, and how much of that goes round, see game/belt.ts */ chain: [number, number, number, number] = [0, 0, 0, 0];
  /** the lamps that only shine while somebody moves below them, see game/sensor.ts */ sense: Sense | null = null;
  /** is there nothing any more that cannot be drawn yet? The larger program takes several seconds the first time, and hardly anything in the first room needs it, so nobody has to wait for it */
  private all = false; private lazy = false; whole(): boolean { if (!this.all && this.rare.done()) { this.all = true; this.lap('all of it'); } return this.all; }
  /** what of this can be seen, and cannot be drawn yet? */
  odd(g: GpuSheet, vis: VisibleSet): PropMesh[] { return g.b.propMeshes.filter((m) => (m.rCount || m.qCount) && m.cells.some((c) => vis.has(c))); }
  /** Those have been left out, and stay away for as long as they are looked at, even if they could be drawn by now. True: that is over, and nothing is missing */
  private missing = new Set<PropMesh>();
  settle(g: GpuSheet, vis: VisibleSet): boolean { const l = this.odd(g, vis); if (!this.whole()) { for (const m of l) this.missing.add(m); return false; } const now = new Set(l); for (const m of this.missing) if (!now.has(m)) this.missing.delete(m); return !this.missing.size; }
  private by(g: GpuSheet): Prog { return (this.main = this.halls[like(g.b.sheet)]!); }
  /** is everything there that is needed to draw this place? If not, it is being made */
  can(b: Built): boolean { const k = like(b.sheet), a = (this.halls[k] ??= new Prog(this.gl, k & 32 ? SH.VS_BELT : (k & 64 ? SH.TWIST : '') + SH.VS_MAIN, (k & 64 ? SH.TWIST : k & 128 ? DIP : '') + SH.HALLS[k & 31][0], (k & 32 ? 'cabins, ' : k & 64 ? 'twists, ' : k & 128 ? 'depths, ' : '') + SH.HALLS[k & 31][1])).done(), w = !!b.rain && b.sheet.cMat.includes(M.rainCeil), z = !!b.rain && b.sheet.fMat.includes(M.snow), c = !b.rain || (this.drip ??= { p: null, flake: null, ...rainVao(this.gl), l: new Float32Array(0) }, (!w || (this.drip.p ??= new Prog(this.gl, VS_RAIN, FS_RAIN, 'rain')).done()) && (!z || [(this.drip.flake ??= new Prog(this.gl, VS_FLAKE, FS_FLAKE, 'flakes')).done(), this.shoes().p.done()].every((q) => q))); const e = !b.cloud || (this.nimbus ??= { p: new Prog(this.gl, VS_CLOUD, FS_CLOUD, 'cloud'), vao: this.gl.createVertexArray()! }).p.done(); const f = !b.sheet.sun || this.through(3).done(), h = !b.sheet.tags.run || this.through(4).done(), n = !b.sheet.upside || this.shoes().p.done(), u = !b.sheet.plunge || [this.skin().p, this.shoes().p].every((q) => q.done()); return (!b.sheet.rotor || this.through(2).done()) && a && c && e && f && h && n && u; }
  private nimbus: { p: Prog; vao: WebGLVertexArrayObject } | null = null;
  /** what hangs in the air. Its far side is drawn, so it is there for those who are inside it as well */
  private cloudy(g: GpuSheet, vp: M4, eye: Pose, vis: VisibleSet | null, c: Cloudy, o: { fog: number[]; time: number; gain?: number }): void {
    const gl = this.gl, q = this.nimbus, s = g.b.sheet; if (!q || !g.cloud) return; if (vis) { let on = false; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) on ||= vis.has(Math.floor(c.z / CELL + j * 0.9) * s.w + Math.floor(c.x / CELL + i * 0.9)); if (!on) return; }
    gl.bindVertexArray(q.vao); q.p.use().m4('uVP', vp).tex('uNoise', 4, this.mats.noise, gl.TEXTURE_3D).tex('uShape', 14, g.cloud, gl.TEXTURE_3D).f3('uEye', eye.x, eye.y, eye.z).f3('uIrr', c.light[0], c.light[1], c.light[2]).f4('uAt', c.x, c.y, c.z, c.k).f2('uYaw', Math.cos(c.yaw), Math.sin(c.yaw)).f4('uFog', o.fog[0], o.fog[1], o.fog[2], o.fog[3]).f('uTime', o.time).f('uGain', o.gain ?? 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); gl.colorMask(true, true, true, false); gl.depthMask(false); gl.cullFace(gl.FRONT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 14); this.stats.draws++; gl.cullFace(gl.BACK); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); this.main.use(); gl.bindVertexArray(g.vao);
  }
  /** the program for windows of that kind, see sight() */
  private through(k: number): Prog { return (this.sights[k] ??= new Prog(this.gl, SH.VS_MAIN, SIGHTS[k][0], SIGHTS[k][1])); }
  /** the slow half of start-up. Never blocks for long, so the workers can start and the page stays alive */
  async init(): Promise<void> {
    this.atlas = paintAtlas(this.gl); this.hand = paintWords(this.gl); this.lap('signs'); const all = [...this.paint, this.main, this.copy, this.ssao, this.shine, this.aoBlur, this.down, this.up, this.expo, this.post, this.diff, this.blit, this.easel, this.ground];
    while (!all.every((p) => p.done())) await new Promise((r) => setTimeout(r, 12)); this.lap('compiled'); this.mats = makeMaterials(this.gl, this.paint); this.paint = []; this.lap('materials');
  }

  resize(w: number, h: number): void {
    w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h));
    if (w === this.w && h === this.h) return;
    const gl = this.gl; this.w = w; this.h = h;
    if (this.ms) { gl.deleteFramebuffer(this.ms.fb); gl.deleteRenderbuffer(this.ms.c); gl.deleteRenderbuffer(this.ms.n); gl.deleteRenderbuffer(this.ms.d); this.ms = null; } if (this.face) gl.deleteTexture(this.face);
    for (const r of [this.hdr, this.glint, this.ao1, this.ao2, this.refl, this.outer, this.over, this.under, this.mir, ...this.bloom, ...this.bloomUp]) freeRT(gl, r);
    this.refl = this.over = this.under = this.mir = this.outer = null;
    if (this.samples > 1) {
      const c = gl.createRenderbuffer()!, n = gl.createRenderbuffer()!, d = gl.createRenderbuffer()!, fb = gl.createFramebuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA16F, w, h);
      gl.bindRenderbuffer(gl.RENDERBUFFER, n); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA8, w, h);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, n); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      this.ms = { fb, c, n, d };
    }
    this.hdr = makeRT(gl, w, h, gl.RGBA16F, gl.LINEAR, true); this.face = makeTex(gl, w, h, gl.RGBA8, gl.NEAREST); this.glint = makeRT(gl, w, h, gl.RGBA16F, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdr.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.face, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const hw = (w + 1) >> 1, hh = (h + 1) >> 1;
    this.ao1 = makeRT(gl, hw, hh, gl.RG16F, gl.LINEAR); this.ao2 = makeRT(gl, hw, hh, gl.RG16F, gl.LINEAR);
    this.bloom = []; this.bloomUp = [];
    for (let i = 0, a = hw, b = hh; i < 6 && b > 6; i++, a = (a + 1) >> 1, b = (b + 1) >> 1) { this.bloom.push(makeRT(gl, a, b, gl.R11F_G11F_B10F, gl.LINEAR)); this.bloomUp.push(makeRT(gl, a, b, gl.R11F_G11F_B10F, gl.LINEAR)); }
  }

  upload(b: Built): GpuSheet {
    const gl = this.gl, vao = gl.createVertexArray()!, vbo = gl.createBuffer()!, ibo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, b.vb, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b.ib, gl.STATIC_DRAW);
    for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VSTRIDE, 0); gl.vertexAttribPointer(1, 4, gl.BYTE, true, VSTRIDE, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, VSTRIDE, 16);
    gl.vertexAttribPointer(3, 2, gl.UNSIGNED_SHORT, false, VSTRIDE, 24); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, VSTRIDE, 28); gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, false, VSTRIDE, 32);
    gl.bindVertexArray(null);
    const lm = makeTex(gl, ATLAS_W, b.atlasH, gl.RGBA16F, gl.LINEAR);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ATLAS_W, b.atlasH, gl.RGBA, gl.HALF_FLOAT, b.lm);
    const s = b.sheet;
    const mirrors: number[] = [], screens: number[] = [], pages: number[] = [], photos: number[] = [], arts: number[] = [], nest = b.propMeshes.findIndex((m) => b.sheet.props[m.prop].type === 'scalemodel');
    for (const m of b.propMeshes) if (m.wCount) this.through(sight(s, m));
    b.propMeshes.forEach((m, i) => { const t = b.sheet.props[m.prop].type; if (t.startsWith('photo')) photos.push(i); if (t === 'mural' || b.sheet.props[m.prop].p.art) arts.push(i); if (t.startsWith('mirror')) mirrors.push(i); else if (t.startsWith('crt') || t === 'photolive' || (t === 'filmscreen' && b.sheet.props[m.prop].p.live)) screens.push(i); else if (t === 'autocue' || (t === 'monitor' && b.sheet.props[m.prop].p.k === 3)) pages.push(i); });
    const bytes = b.vb.byteLength + b.ib.byteLength + b.lm.byteLength;
    // the GPU owns the bulk data now
    const cloud = b.cloud ? shapeTex(gl, b.cloud) : null; b.cloud = undefined; b.vb = new ArrayBuffer(0); b.ib = new Uint32Array(0); b.lm = new Uint16Array(0);
    let well: number[] | null = null; if (s.deep) for (let c = 0; c < s.open.length; c++) if (s.open[c] && hollow(s, c)) { const x = (c % s.w) * CELL, z = ((c / s.w) | 0) * CELL; well ??= [x, z, x, z, -s.deep.thick, s.deep.high]; well[0] = Math.min(well[0], x); well[1] = Math.min(well[1], z); well[2] = Math.max(well[2], x + CELL); well[3] = Math.max(well[3], z + CELL); }
    return { b, vao, vbo, ibo, lm, h: b.atlasH, mirrors, screens, pages, photos, nest, arts, cloud, well, bytes };
  }
  /** what is written on the screens from now on */
  private words: WebGLTexture | null = null; /** what is written on drawings */ private hand: WebGLTexture | null = null;
  /** hang up a picture of where they have been. at: where on the sheet, 0 to 15. first, last: which one of the first twelve is the oldest now, and which the latest */
  print(c: HTMLCanvasElement, at: number, first: number, last: number): void {
    const gl = this.gl, w = c.width, h = c.height; if (!this.photos) { this.photos = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.photos); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.SRGB8_ALPHA8, w * 4, h * 4); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    gl.bindTexture(gl.TEXTURE_2D, this.photos); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, (at % 4) * w, ((at / 4) | 0) * h, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); this.wall = [first, last];
  }
  type(c: HTMLCanvasElement): void { const gl = this.gl; if (!this.words) this.words = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.words); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  free(g: GpuSheet): void { const gl = this.gl; gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.vbo); gl.deleteBuffer(g.ibo); gl.deleteTexture(g.lm); if (g.cloud) gl.deleteTexture(g.cloud); }

  /** how far round the door is that goes round, from where its wings were built (radians). There is only one. And what is behind its panes: the light in front of them (3) and behind them (3), then uWho and uLeft, see pane.ts */ spin = 0; /** how far the steps have got that go by themselves, see world/ride.ts */ step = 0; /** how full the lungs are of a room that lives, and its pulse, see game/breath.ts */ lung: [number, number] = [0, 0]; behind: number[] = new Array(14).fill(0);
  /** the place that light has been captured for. There may be others in the picture */ private whose: GpuSheet | null = null;
  /**
   * The moment of a swap. Lighting depends on things the player cannot see, so even a perfect twin of the
   * current view is lit slightly differently. Copy the light currently on screen into the layout of the new
   * sheet; the main shader then relaxes from it to the real thing over a few seconds.
   */
  captureLight(A: GpuSheet, B: GpuSheet, T: Iso, vis: VisibleSet, prevMix: number, /** in the round shaft and in the round door, where the lattice does not know what is the same */ round: '' | 'shaft' | 'drum' = '', /** lamps of what was fading here, and of B, if they are of another kind than in A */ fold: (number[] | null)[] = []): number {
    if (A !== this.whose) prevMix = 0; this.whose = B; const gl = this.gl, a = A.b, b = B.b, sa = a.sheet, sb = b.sheet, k = T.k;
    // grow the visible region through identical cells so the boundary between old and new light falls out of sight
    const own = (c: number): boolean => (round === 'drum' ? sa.room[c] === sa.rotor?.room : inShaft(sa, c)), twin = round ? (c: number): number => (own(c) ? isoCZ(T, c % sa.w, (c / sa.w) | 0) * sb.w + isoCX(T, c % sa.w, (c / sa.w) | 0) : -1) : (c: number): number => (sa.open[c] ? same(sa, sb, T, c) : -1);
    const region = new Map<number, number>(); let front: number[] = [];
    for (let i = 0; i < vis.n; i++) { const c = vis.list[i], q = twin(c); if (q >= 0) { region.set(c, q); front.push(c); } }
    for (let it = 0; it < 5; it++) { const nx: number[] = []; for (const c of front) for (const d of [1, -1, sa.w, -sa.w]) { const n = c + d; if (n < 0 || n >= sa.open.length || region.has(n)) continue; const q = twin(n); if (q >= 0) { region.set(n, q); nx.push(n); } } front = nx; }
    const cw = (x: number, z: number): number => { let all = 1; for (let j = -1; j <= 0; j++) for (let i = -1; i <= 0; i++) { const X = x + i, Z = z + j; if (X < 0 || Z < 0 || X >= sa.w || Z >= sa.h) continue; const c = Z * sa.w + X; if (!sa.open[c]) continue; if (vis.has(c)) return 1; if (!region.has(c)) all = 0; } return all; };
    const inst: number[] = [];
    // corner offsets in cell space for the ends of a wall on side d, seen from inside
    const LX = [0, 1, 1, 0], LZ = [0, 0, 1, 1];
    for (const [c, q] of region) {
      const x = c % sa.w, z = (c / sa.w) | 0;
      for (let i = a.faceStart[c]; i < a.faceStart[c + 1]; i++) {
        const key = a.faceIdx[i * 6 + 1], kind = key >> 2, side = key & 3, planar = kind === K_FLOOR || kind === K_CEIL, want = planar ? key : kind * 4 + ((side + k) & 3);
        const px = a.faceIdx[i * 6 + 2], py = a.faceIdx[i * 6 + 3], nu = a.faceIdx[i * 6 + 4], nv = a.faceIdx[i * 6 + 5];
        for (let j = b.faceStart[q]; j < b.faceStart[q + 1]; j++) {
          if (b.faceIdx[j * 6 + 1] !== want || b.faceIdx[j * 6 + 4] !== nu || b.faceIdx[j * 6 + 5] !== nv) continue;
          const qx = b.faceIdx[j * 6 + 2], qy = b.faceIdx[j * 6 + 3];
          let o = [px, py], u = [nu - 1, 0], v = [0, nv - 1], w: number[];
          if (planar) {
            const n = nu - 1, fl = kind === K_FLOOR;
            const src = (i1: number, j1: number): [number, number] => { // dst fraction -> src texel
              let A1 = i1, B1 = fl ? 1 - j1 : j1;
              for (let r = 0; r < k; r++) { const t = A1; A1 = B1; B1 = 1 - t; }
              return [px + A1 * n, py + (fl ? 1 - B1 : B1) * n];
            };
            const s0 = src(0, 0), s1 = src(1, 0), s2 = src(0, 1); o = s0; u = [s1[0] - s0[0], s1[1] - s0[1]]; v = [s2[0] - s0[0], s2[1] - s0[1]];
            const wt = (i1: number, j1: number): number => { let A1 = i1, B1 = fl ? 1 - j1 : j1; for (let r = 0; r < k; r++) { const t = A1; A1 = B1; B1 = 1 - t; } return cw(x + A1, z + B1); };
            w = [wt(0, 0), wt(1, 0), wt(0, 1), wt(1, 1)];
          } else { const wl = cw(x + LX[side], z + LZ[side]), wr = cw(x + LX[(side + 1) & 3], z + LZ[(side + 1) & 3]); w = [wl, wr, wl, wr]; }
          inst.push(qx, qy, nu, nv, o[0], o[1], u[0], u[1], v[0], v[1], w[0], w[1], w[2], w[3]);
          break;
        }
      }
    }
    const pk = (id: number, x: number, y: number, z: number, yaw: number) => `${id}|${Math.round(x * 100)}|${Math.round(y * 100)}|${Math.round(z * 100)}|${yaw % 360}`;
    const bp = new Map<string, number>(); b.propMeshes.forEach((m, i) => { const p = sb.props[m.prop]; bp.set(pk(p.id, p.x, p.y, p.z, p.yaw), i); });
    for (const m of a.propMeshes) {
      if (!m.cells.some((c) => region.has(c))) continue;
      const p = sa.props[m.prop], j = bp.get(pk(p.id, isoPX(T, p.x / CELL, p.z / CELL) * CELL, p.y + (T.ty ?? 0) / 100, isoPZ(T, p.x / CELL, p.z / CELL) * CELL, p.yaw + 90 * k));
      if (j === undefined) continue;
      const n = b.propMeshes[j]; if (n.vCount !== m.vCount) continue;
      for (let o = 0; o < m.vCount;) {
        const s0 = m.lmStart + o, d0 = n.lmStart + o, len = Math.min(m.vCount - o, ATLAS_W - (s0 % ATLAS_W), ATLAS_W - (d0 % ATLAS_W));
        inst.push(d0 % ATLAS_W, b.vertRow + ((d0 / ATLAS_W) | 0), len, 1, s0 % ATLAS_W, a.vertRow + ((s0 / ATLAS_W) | 0), len - 1, 0, 0, 0, 1, 1, 1, 1); o += len;
      }
    }
    this.were = sb.tags.snow ? [...(sa.tags.snow ? this.hang(A) : []).map((l) => [...l.slice(0, 3), l[3] * (1 - prevMix)]), ...(prevMix > 0.004 ? this.were.map((l) => [...l.slice(0, 3), l[3] * prevMix]) : [])].filter((l) => l[3] > 0.01).map(([x, z, h, w]) => [isoPX(T, x / CELL, z / CELL) * CELL, isoPZ(T, x / CELL, z / CELL) * CELL, h, w]) : [];
    // drops have no place in the light map: they are in the light of the cell they fall in
    if (a.rain && b.rain) { const m = new Map<number, number[]>(), mid = (s: Sheet, c: number): number => (s.tile ? (s.tile.z + (((c / s.w) | 0) % s.tile.h)) * s.w + s.tile.x + ((c % s.w) % s.tile.w) : c), now = fold[0] ?? this.lately; for (const [c, q] of region) { const f = mid(sa, c), to = mid(sb, q); if (a.rain.at[f] < 0 || b.rain.at[to] < 0 || m.has(to)) continue; const w = prevMix > 0.004 ? this.shone.get(f) : undefined; m.set(to, [0, 1, 2].map((i) => { const v = a.floorLight[f * 4 + i] + a.floorLight[f * 4 + 3] * now[i]; return w ? v + (w[i] - v) * prevMix : v; })); } this.shone = m; } else this.shone.clear();
    // read the previous residual from a copy, since we are about to overwrite it
    let prev: RT | null = null;
    if (prevMix > 0.004) { prev = makeRT(gl, ATLAS_W, OLD_H, gl.RGBA16F, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.old.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, prev.fb); gl.blitFramebuffer(0, 0, ATLAS_W, OLD_H, 0, 0, ATLAS_W, OLD_H, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.old.fb); gl.viewport(0, 0, ATLAS_W, OLD_H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.clearBufferfv(gl.COLOR, 0, [-1, -1, -1, -1]);
    gl.bindVertexArray(this.copyVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.copyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.STREAM_DRAW);
    this.copy.use().tex('uSrc', 0, A.lm).tex('uPrev', 1, prev ? prev.tex : this.black).tex('uNew', 2, B.lm).f('uPrevMix', prev ? prevMix : 0).f2('uDst', ATLAS_W, OLD_H); ['uFoldB', 'uFoldN'].forEach((n, i) => { const k = fold[i]; this.copy.f4(n, k?.[0] ?? 0, k?.[1] ?? 0, k?.[2] ?? 0, k ? 1 : 0); });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, inst.length / 14);
    gl.bindVertexArray(null); freeRT(gl, prev);
    return inst.length / 14;
  }

  /** what comes out of the projectors: where from, how strongly, which way, how far, and how wide it is one metre away. Those of which there is anything in view, the nearest first */
  private rays = new WeakMap<GpuSheet, { m: PropMesh; x: number; y: number; z: number; sn: number; cs: number; D: number; r: number; lo: number; hi: number }[]>();
  private shafts(g: GpuSheet, vis: VisibleSet | null, eye: Pose, time: number, off: boolean): (p: Prog) => void {
    const s = g.b.sheet, t = s.tile; let l = this.rays.get(g); if (!l) { l = g.b.propMeshes.flatMap((m) => { const q = s.props[m.prop], k = q.type === 'projector' && num(q.p, 'on', 1) ? ray(q.p) : null; if (!k) return []; const a = (q.yaw * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a); return [{ m, x: q.x + sn * 0.52, y: q.y + 1.2, z: q.z - cs * 0.52, sn, cs, ...k }]; }); this.rays.set(g, l); }
    if (off || !l.length) return (p) => { p.f4('uRay[0]', 0, 0, 0, 0); }; const q: [number, (typeof l)[0], number, number][] = [];
    for (const o of l) for (const i of t ? [-2, -1, 0, 1, 2] : [0]) for (const j of t ? [-2, -1, 0, 1, 2] : [0]) { const dx = i * (t?.w ?? 0), dz = j * (t?.h ?? 0), d = Math.hypot(o.x + dx * CELL - eye.x, o.z + dz * CELL - eye.z); if (t && d > 34) continue; if (vis && !o.m.cells.some((c) => { const x = (c % s.w) + dx, z = ((c / s.w) | 0) + dz; return x >= 0 && z >= 0 && x < s.w && z < s.h && vis.has(z * s.w + x); })) continue; q.push([d, o, dx * CELL, dz * CELL]); }
    q.sort((a, b) => a[0] - b[0]); const c = film(time); return (p) => { p.f3('uShine', c[0], c[1], c[2]);
    for (let i = 0; i < 8; i++) { const e = q[i]; if (!e) { p.f4(`uRay[${i * 3}]`, 0, 0, 0, 0); break; } const [d, o, X, Z] = e; p.f4(`uRay[${i * 3}]`, o.x + X, o.y, o.z + Z, t ? 1 - smooth(24, 34, d) : 1).f4(`uRay[${i * 3 + 1}]`, o.sn, o.cs, o.D, 0).f4(`uRay[${i * 3 + 2}]`, o.r, o.lo, o.hi, 0); } };
  }
  private hang(g: GpuSheet): number[][] { let l = this.bulbs.get(g); if (!l) this.bulbs.set(g, (l = g.b.sheet.props.filter((p) => p.type === 'yardlamp').map((p) => [p.x, p.z, num(p.p, 'at', 4.2), throws(p.p)]))); return l; }
  private lamps(g: GpuSheet, eye: Pose, mix: number): [number, Float32Array] {
    const t = g.b.sheet.tile, l: [number, number[]][] = [], put = (q: number[], k: number): void => { for (const i of t ? [-1, 0, 1] : [0]) for (const j of t ? [-1, 0, 1] : [0]) { const x = q[0] + i * (t?.w ?? 0) * CELL, z = q[1] + j * (t?.h ?? 0) * CELL, d = Math.hypot(x - eye.x, z - eye.z), w = q[3] * k * (1 - smooth(34, 42, d)); if (w > 1e-3) l.push([d, [x, z, q[2], w]]); } };
    for (const q of this.hang(g)) put(q, 1 - mix); if (mix > 0.004) for (const q of this.were) put(q, mix); l.sort((a, b) => a[0] - b[0]); return [Math.min(12, l.length), new Float32Array(l.slice(0, 12).flatMap((q) => q[1]))];
  }
  /** how the lamps that are not steady were in the last picture */ private lately: number[] = [0, 0, 0];
  /** opaque geometry of one sheet into the bound framebuffer */
  /** what the lamps of the lift show */ private lit: number[] = OFF; /** what is on the glass of the washing machine */ private suds: number[] = DRY; /** who is at the windows over there */ private yard: number[] = NOBODY; private tub: number[] = STILL;
  private scene(g: GpuSheet, vp: M4, eye: Pose, free: Iso, vis: VisibleSet | null, o: { w: number; h: number; oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[]; clip?: number[]; /** the same, but not for people */ cut?: number[]; /** see Outside */ pane?: number[]; /** see Level */ rise?: number; reflY?: number | null; reflK?: number; waterY?: number | null; /** and what is between them and everything is that */ sunk?: boolean; gain?: number; mirrorTex?: WebGLTexture | null; clear?: number; screenTex?: WebGLTexture | null; seam?: number; seen?: WebGLTexture | null; move?: Moves; /** there is no end to what one sees */ open?: boolean; /** only the things, not the room they are in */ bare?: boolean; /** see uDye */ dye?: [number, number]; /** what else is drawn before everything that one can see through */ inner?: () => void; folk?: Body[]; /** see Body.on */ pass?: number; /** see game/soles.ts */ soles?: Float32Array | null; /** how it rains, and whether the drops are drawn as well or only what they do to the floor */ rain?: Rainfall; drops?: boolean; /** the cloud, if there is one */ cloud?: Cloudy | null; /** what is to be seen in the mirror overhead */ over?: RT | null }): void {
    if (o.oldMix && g !== this.whose) o = { ...o, oldMix: 0 }; const q = o.soak, gl = this.gl, b = g.b, s = b.sheet, t = s.tile, rays = this.shafts(g, vis, eye, o.time, !!o.clip);
    const hung = this.hung?.g === g ? this.hung : null, clear = !hung && this.glazed?.g === g ? this.glazed : null, cast = !hung && !clear && this.thrown?.g === g ? this.thrown : null, cs = [1, 0, -1, 0][free.k], sn = [0, 1, 0, -1][free.k], near = (v: number): number => (v - WRAP * Math.round(v / WRAP)) * CELL;
    /** what a shader has to know about this view */
    const tell = (p: Prog): Prog => { p.use().m4('uVP', vp).tex('uLM', 0, g.lm).tex('uOld', 1, this.old.tex).tex('uAlb', 2, this.mats.albedo, gl.TEXTURE_2D_ARRAY).tex('uNrm', 3, this.mats.normal, gl.TEXTURE_2D_ARRAY).tex('uNoise', 4, this.mats.noise, gl.TEXTURE_3D)
      .tex('uMatTex', 5, this.matTex).tex('uAtlas', 6, this.atlas).tex('uScreen', 7, o.screenTex ?? this.shown).tex('uMirror', 8, o.mirrorTex ?? this.black).tex('uRefl', 9, o.reflY != null && this.refl ? this.refl.tex : this.black).tex('uCells', 10, this.cells ?? this.black).tex('uSeen', 11, o.seen ?? this.black).tex('uText', 12, this.words ?? this.black).tex('uWords', 13, this.hand ?? this.black).tex('uPhotos', 14, this.photos ?? this.black).tex('uArt', 15, hung ? this.canvasOf!.out.tex : clear ? this.frost!.out.tex : cast ? this.shades!.tex : this.black).f4('uBeamA', ...((cast?.a ?? [0, 0, 0, 0]) as [number, number, number, number])).f4('uBeamB', ...((cast?.b ?? [0, 0, 0, 0]) as [number, number, number, number])).m4('uArtM', this.hung ? this.hung.m : this.V).f4('uArtC', ...((hung ? hung.c : clear ? clear.c : [0, 0, 0, -1]) as [number, number, number, number])).f4('uFeet', this.feet[0], this.feet[1], this.feet[2], this.feet[3]).f4('uPeep', this.dim[0], this.dim[1], this.dim[2], this.dim[3]).f2('uWall', this.wall[0], this.wall[1]).f4('uLift[0]', this.lit[0], this.lit[1], this.lit[2], this.lit[3]).f4('uLift[1]', this.lit[4], this.lit[5], this.lit[6], this.lit[7]).f('uSeenOn', o.seen ? (o.pane ? 2 : 1) : 0).f3('uPane', o.pane?.[0] ?? 0, o.pane?.[1] ?? 0, o.pane?.[2] ?? 0).f('uSeam', this.cells ? o.seam ?? 0 : 0)
      .f2('uLMSize', ATLAS_W, g.h).f4('uFree', cs, sn, near(free.tx), near(free.tz)).f('uFreeY', near((free.ty ?? 0) / CELL / 100)).f3('uEye', eye.x, eye.y, eye.z).f2('uYaw', Math.cos(eye.yaw), Math.sin(eye.yaw)).f4('uPin', 0, 0, 0, 0).f4('uTurn', s.rotor?.x ?? 0, s.rotor?.z ?? 0, s.rotor ? Math.sin(this.spin) : 0, s.rotor ? Math.cos(this.spin) : 0).f('uOldMix', o.oldMix).f('uFlick', o.flick).f('uStep', this.step).f2('uLung', this.lung[0], this.lung[1]).f3('uLamp', o.lamp[0], o.lamp[1], o.lamp[2]).f3('uLampOld', o.lamp[3], o.lamp[4], o.lamp[5]).f('uTime', o.time)
      .f4('uFog', o.fog[0], o.fog[1], o.fog[2], o.fog[3]).f2('uRes', o.w, o.h).f('uReflY', o.reflY ?? 0).f('uReflOn', o.reflY != null ? 1 : 0).f('uReflK', o.reflK ?? 1).f('uZoom', Math.hypot(vp[1], vp[5], vp[9]) / 2).f('uGain', o.gain ?? 1).f2('uDye', o.dye?.[0] ?? 0, o.dye?.[1] ?? 0).f4('uSuds', this.suds[0], this.suds[1], this.suds[2], this.suds[3])
      .f4('uWater', o.waterY ?? 0, Math.min(12, this.rings.length >> 2), 0, o.waterY != null ? 1 : 0).f('uTide', +(g.b.sheet.tags.tide ?? -99)).f4('uShore', ...surf(o.time)).f4('uSoak', q[0], q[1], q[2], q[3]).f3('uMurk', q[4], q[5], q[6]).f3('uClock', this.now[0], this.now[1], this.now[2]).f4('uManA', 0, 0, 0, 0).f('uVeil', 1).f('uClear', o.clear ?? 0).f('uClipOn', o.clip || o.cut ? 1 : 0).f4('uWell', ...((g.well ?? [0, 0, 0, 0]).slice(0, 4) as [number, number, number, number])).f2('uEnds', g.well ? g.well[4] - 0.001 : 0, g.well ? g.well[5] + 0.001 : 0).f4('uClip', ...((o.clip ?? o.cut ?? [0, 0, 0, 1]) as [number, number, number, number]));
    const e = this.sense?.g === g ? this.sense : null; if (e) p.f4('uGrid', ...e.grid).i2('uBase', ...e.base).u4('uOn[0]', e.on).v4('uIsle[0]', e.isle); else p.f4('uGrid', 0, 0, 0, 0);
    if (s.belt) { const y = o.rise ?? 0, q = this.chain; p.f4('uShaft', ...frameOf(s.belt)).f4('uChain', (q[0] - y) % SPACE, (q[1] - y) % SPACE, q[2], q[3]).f4('uCab[0]', 0, 0, 0, 0); }
    if (s.plunge) p.f4('uThick', q[0] * THICK, q[1] * THICK, q[2] * THICK, o.sunk ? 1 : 0).f3('uDeep', ...DIM).v4('uGleam[0]', poolOf(s).lamps);
    if (s.upside) p.v4('uTwist[0]', twists(s.upside)); rays(p); if (s.tags.rain) { const r = o.rain ?? DROUGHT; p.f4('uDrip', r.clock[0], r.clock[1], r.clock[2], r.clock[3]).v4('uDry[0]', new Float32Array(r.dry)); } if (s.tags.snow) { const [n, l] = this.lamps(g, eye, o.oldMix); if (n) p.v4('uBulb[0]', l); p.i('uBulbs', n); } if (s.sun) p.f4('uSun', s.sun.x, s.sun.y, s.sun.z, SUNLIT).f4('uHall', ...s.sun.box); else p.f4('uSun', 0, 0, 0, 0); if (this.rings.length) p.v4('uRing[0]', new Float32Array(this.rings.slice(0, 48))); return p.f2('uFar', o.open ? 1e4 : t ? s.far * CLEARLY : s.far - 14, o.open ? 2e4 : s.far - 1).f2('uShift', 0, 0); };
    this.cutting = !!o.cut && !o.clip; const p = tell(this.by(g)); gl.bindVertexArray(g.vao); let told = false; const odd = (): Prog => { if (told) return this.rare.use(); told = true; return tell(this.rare); }, able = this.whole() || !this.lazy;
    /** what is printed on things, and what is left for the other shader. And how far away they are from where they have been put */
    const prints: Item[] = [], rest: Item[] = [], views: Item[][] = KINDS.map(() => []), late = (x: number, z: number, l: PropMesh[], t?: Turn): void => { const a = l.filter((m) => m.rCount && !this.missing.has(m)), c = l.filter((m) => m.pCount || m.qCount), v = l.filter((m) => m.wCount); if (v.length) for (const k of KINDS) { const w = v.filter((m) => sight(s, m) === k); if (w.length && this.sights[k]?.done()) views[k].push([x, z, w, t]); } if (a.length && able) rest.push([x, z, a, t]); if (c.length) prints.push([x, z, c, t]); };
    const draw = (st: number, n: number) => { gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, st * 4); this.stats.draws++; this.stats.tris += n / 3; };
    let from = 0, till = 0; const more = (st: number, n: number) => { if (st === till) { till += n; return; } if (till > from) draw(from, till - from); from = st; till = st + n; }, done = () => { if (till > from) draw(from, till - from); from = till = 0; }; // things that lie side by side in the buffer go out together
    const finish = (): void => { if (o.soles) this.feetOf(g, vp, eye, o.soles, o.fog, [cs, sn, near(free.tx), near(free.tz)], o.time, vis, o.oldMix); if (o.cut) this.main.f('uClipOn', 0); this.people(g, o.folk, o.pass ?? 1); if (o.cut) this.main.f('uClipOn', 1); if (rest.length) { const r = odd(); for (const [x, z, l, t] of rest) { r.f2('uShift', x, z); if (t) this.swung(r, t); for (const m of l) more(m.rStart, m.rCount); done(); if (t) this.swung(r); } this.main.use(); } for (const k of KINDS) if (views[k].length) { const r = tell(this.sights[k]!), n = k ? 'uTub' : 'uYard', l = k > 1 ? [] : k ? this.tub : this.yard, q = this.behind; if (k === 3) r.tex('uRefl', 9, o.over ? o.over.tex : this.black).f4('uFoil', o.over ? 1 : 0, s.sun ? s.sun.y - (s.floorH[views[k][0][2][0].cells[0]] ?? 0) / 100 : 9, 0, 0); if (k === 4) r.tex('uReel', 9, this.reel ? this.reel.tex : this.black).f('uLit', this.reel ? this.backlit : 0); if (k === 2) r.f3('uGlow[0]', q[0], q[1], q[2]).f3('uGlow[1]', q[3], q[4], q[5]).f4('uWho', q[6], q[7], q[8], q[9]).f4('uLeft', q[10], q[11], q[12], q[13]); for (let i = 0; i < l.length; i += 4) r.f4(`${n}[${i / 4}]`, l[i], l[i + 1], l[i + 2], l[i + 3]); for (const [x, z, l, t] of views[k]) { r.f2('uShift', x, z); if (t) this.swung(r, t); for (const m of l) more(m.wStart, m.wCount); done(); if (t) this.swung(r); } if (k > 2) r.tex('uRefl', 9, o.reflY != null && this.refl ? this.refl.tex : this.black); this.main.use(); } if (o.inner) { o.inner(); told = false; tell(this.by(g)); gl.bindVertexArray(g.vao); } this.prints(prints, more, done, able ? odd : null); if (g.cloud) { const c = o.cloud?.of === g ? o.cloud : filmed(b, eye.x, eye.z, o.time, o.lamp); if (c) this.cloudy(g, vp, eye, vis, c, o); } if (o.drops && b.rain) { const at = [cs, sn, near(free.tx), near(free.tz)]; this.pour(g, vp, eye, vis, o.rain ?? DROUGHT, at, o); this.snows(g, vp, eye, vis, at, o); } };
    if (t) { // the same block again and again, as far as one can see
      const px = eye.x / CELL, pz = eye.z / CELL, o0 = o.move;
      for (const [i, j, cells] of this.blocks(s, vis)) {
        p.f2('uShift', i * t.w * CELL, j * t.h * CELL); const on = new Map<number, number>(), o = i * t.w + j * t.h * s.w;
        for (const c of cells) { const q = c - o, x = q % s.w, z = (q / s.w) | 0, k = (z >> 3) * b.chunksW + (x >> 3), d = Math.hypot(x + i * t.w - px, z + j * t.h - pz); if (d < (on.get(k) ?? 1e9)) on.set(k, d); }
        for (const [k] of [...on].sort((a, b) => a[1] - b[1])) if (b.chunks[k * 2 + 1]) draw(b.chunks[k * 2], b.chunks[k * 2 + 1]);
        const on2: PropMesh[] = [], free: [PropMesh, Turn][] = []; for (let k = 0; k < b.propMeshes.length; k++) { const m = b.propMeshes[k], a = o0?.get(k); if (a && 'pin' in a && roams(a)) continue; if (vis) { let v = false; for (const c of m.cells) { const x = (c % s.w) + i * t.w, q = c + o; if (x >= 0 && x < s.w && q >= 0 && q < s.open.length && vis.has(q)) { v = true; break; } } if (!v) continue; } if (a && 'pin' in a) { free.push([m, a]); continue; } if (m.iCount) more(m.iStart, m.iCount); on2.push(m); } done(); for (const [m, a] of free) { this.swung(p, a); if (m.iCount) draw(m.iStart, m.iCount); this.swung(p); late(i * t.w * CELL, j * t.h * CELL, [m], a); } late(i * t.w * CELL, j * t.h * CELL, on2);
      }
      if (o0) for (const [k, a] of o0) if (a && 'pin' in a && roams(a)) { const m = b.propMeshes[k], q = s.props[m.prop], X = Math.floor((q.x + a.hop[0]) / CELL), Z = Math.floor((q.z + a.hop[2]) / CELL); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { let v = !vis; for (let e = 0; e < 9 && !v; e++) { const x = X + i * t.w + (e % 3) - 1, z = Z + j * t.h + ((e / 3) | 0) - 1; v = x >= 0 && z >= 0 && x < s.w && z < s.h && vis!.has(z * s.w + x); } if (!v) continue; p.f2('uShift', i * t.w * CELL, j * t.h * CELL); this.swung(p, a); if (m.iCount) draw(m.iStart, m.iCount); this.swung(p); late(i * t.w * CELL, j * t.h * CELL, [m], a); } }
      p.f2('uShift', 0, 0); finish(); p.f2('uShift', 0, 0); return;
    }
    if (o.bare) { /* nothing but things */ } else if (vis) {
      const on = new Set<number>(); for (let i = 0; i < vis.n; i++) { const c = vis.list[i]; on.add((((c / s.w) | 0) >> 3) * b.chunksW + ((c % s.w) >> 3)); }
      const px = eye.x / CELL / CHUNK, pz = eye.z / CELL / CHUNK;
      const l = [...on].sort((q, r) => Math.hypot((q % b.chunksW) + 0.5 - px, ((q / b.chunksW) | 0) + 0.5 - pz) - Math.hypot((r % b.chunksW) + 0.5 - px, ((r / b.chunksW) | 0) + 0.5 - pz));
      for (const c of l) if (b.chunks[c * 2 + 1]) draw(b.chunks[c * 2], b.chunks[c * 2 + 1]);
    } else for (let c = 0; c < b.chunks.length; c += 2) if (b.chunks[c + 1]) draw(b.chunks[c], b.chunks[c + 1]);
    const there: PropMesh[] = [], shaft: PropMesh[] = []; for (let i = 0; i < b.propMeshes.length; i++) { const m = b.propMeshes[i]; if (o.move?.has(i)) continue; if (vis) { let v = false; for (const c of m.cells) if (vis.has(c)) { v = true; break; } if (!v) continue; } if (this.cutting && hollow(s, m.cell)) { shaft.push(m); continue; } if (m.iCount) more(m.iStart, m.iCount); there.push(m); } done(); if (shaft.length) { this.swung(p, STAYS); for (const m of shaft) if (m.iCount) more(m.iStart, m.iCount); done(); this.swung(p); late(0, 0, shaft, STAYS); } if (o.move) { for (const [i, at] of o.move) if (at && 'pin' in at) { const m = b.propMeshes[i]; if (vis && !swings(m, at, vis, s.w)) continue; this.swung(p, at); if (m.iCount) draw(m.iStart, m.iCount); this.swung(p); late(0, 0, [m], at); } else if (at && (!vis || moved(b.propMeshes[i], at, vis, s.w))) { const m = b.propMeshes[i]; p.f2('uShift', at[0], at[1]); if (m.iCount) draw(m.iStart, m.iCount); p.f2('uShift', 0, 0); /* or whatever comes after it is shifted as well */ late(at[0], at[1], [m]); } } late(0, 0, there); finish();
  }
  /** what feet have left behind: nothing but darker and lighter, on what is there already */
  /** what footprints are drawn with */
  private shoes(): NonNullable<Renderer['sole']> { return (this.sole ??= { p: new Prog(this.gl, VS_SOLE, FS_SOLE, 'soles'), ...solesVao(this.gl), l: null }); }
  private feetOf(g: GpuSheet, vp: M4, eye: Pose, l: Float32Array, fog: number[], free: number[], time: number, vis: VisibleSet | null, mix = 0): void {
    const gl = this.gl, t = g.b.sheet.tile, q = this.shoes(); if (!q.p.done()) { gl.bindVertexArray(g.vao); return; }
    gl.bindVertexArray(q.vao); if (q.l !== l) { gl.bindBuffer(gl.ARRAY_BUFFER, q.buf); gl.bufferData(gl.ARRAY_BUFFER, l, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null); q.l = l; }
    q.p.use().m4('uVP', vp).tex('uNoise', 4, this.mats.noise, gl.TEXTURE_3D).f4('uFree', free[0], free[1], free[2], free[3]).f4('uShore', ...surf(time)).f4('uFog', fog[0], fog[1], fog[2], fog[3]).f3('uEye', eye.x, eye.y, eye.z); const [n, w] = g.b.sheet.tags.snow ? this.lamps(g, eye, mix) : [0, null]; if (n) q.p.v4('uBulb[0]', w!); q.p.i('uBulbs', n);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); gl.colorMask(true, true, true, false); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4);
    for (const [i, j] of t ? this.blocks(g.b.sheet, vis) : [[0, 0]]) { q.p.f2('uShift', t ? i * t.w * CELL : 0, t ? j * t.h * CELL : 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.length / SOLE); this.stats.draws++; }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); this.main.use(); gl.bindVertexArray(g.vao);
  }
  /** what comes down from the ceiling: one instance for each cell in view with this in its floor or its ceiling (see DRIP), those within `near` metres first. Returns how many there are, how many of them are near, and the highest ceiling (cm). lost: those further away than that are not worth it */
  private columns(g: GpuSheet, eye: Pose, vis: VisibleSet | null, snow: boolean, near: number, lost: number, o: { lamp: number[]; oldMix: number }): [number, number, number] {
    const gl = this.gl, q = this.drip!, b = g.b, s = b.sheet, R = b.rain!, t = s.tile, N = vis ? vis.n : s.open.length; if (q.l.length < N * DRIP) q.l = new Float32Array(N * DRIP); const l = q.l, far: number[] = []; let n = 0, high = 0;
    const put = (c: number, m: number, X: number, Z: number): void => { const k = R.at[m] * 17, e = n++ * DRIP, L = b.floorLight, w = o.oldMix > 0 ? this.shone.get(m) : undefined; l[e] = X * CELL; l[e + 1] = Z * CELL; l[e + 2] = R.y[k] / 100; high = Math.max(high, R.y[k]); for (let i = 0; i < 3; i++) { const v = L[m * 4 + i] + L[m * 4 + 3] * o.lamp[i]; l[e + 4 + i] = w ? v + (w[i] - v) * o.oldMix : v; } for (let i = 0; i < 16; i++) l[e + 8 + i] = R.y[k + 1 + i] / 100; };
    for (let i = 0; i < N; i++) { const c = vis ? vis.list[i] : i, X = c % s.w, Z = (c / s.w) | 0, m = t ? (t.z + (Z % t.h)) * s.w + t.x + (X % t.w) : c; if (!s.open[c] || R.at[m] < 0 || (s.fMat[c] === M.snow) !== snow) continue; const d = Math.hypot((X + 0.5) * CELL - eye.x, (Z + 0.5) * CELL - eye.z); if (d < near) put(c, m, X, Z); else if (d < lost) far.push(c, m, X, Z); }
    const close = n; for (let i = 0; i < far.length; i += 4) put(far[i], far[i + 1], far[i + 2], far[i + 3]); if (n) { gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.buf); gl.bufferData(gl.ARRAY_BUFFER, l.subarray(0, n * DRIP), gl.STREAM_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null); } return [n, close, high];
  }
  /** and snow */
  private snows(g: GpuSheet, vp: M4, eye: Pose, vis: VisibleSet | null, free: number[], o: { w: number; h: number; fog: number[]; lamp: number[]; oldMix: number; time: number }): void {
    const gl = this.gl, p = this.drip?.flake, s = g.b.sheet, t = s.tile; if (!p?.done()) return; const [n, close] = this.columns(g, eye, vis, true, 13, 28, o); if (!n) return;
    p.use().m4('uVP', vp).f4('uFree', free[0], free[1], free[2], free[3]).f3('uEye', eye.x, eye.y, eye.z).f3('uFall', o.time, (o.h * Math.hypot(vp[1], vp[5], vp[9])) / 2, 1).f2('uRes', o.w, o.h).f2('uShift', 0, 0).f4('uFog', o.fog[0], o.fog[1], o.fog[2], o.fog[3]).f2('uFar', t ? s.far * CLEARLY : s.far - 14, s.far - 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.colorMask(true, true, true, false); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.drawArraysInstanced(gl.TRIANGLES, 0, 96 * 4, n); if (close) gl.drawArraysInstanced(gl.TRIANGLES, 96 * 4, 96 * 5, close); this.stats.draws += 2; this.stats.tris += (n * 4 + close * 5) * 32;
    gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); this.main.use(); gl.bindVertexArray(g.vao);
  }
  /** every drop that is in the air, and what is left of the last ones where they have landed. Who sees through them sees what is there already, so they come last */
  private pour(g: GpuSheet, vp: M4, eye: Pose, vis: VisibleSet | null, r: Rainfall, free: number[], o: { w: number; h: number; fog: number[]; lamp: number[]; oldMix: number }): void {
    const gl = this.gl, q = this.drip, s = g.b.sheet, R = g.b.rain!, t = s.tile, p = q?.p; if (!p?.done()) return; const [n, close, high] = this.columns(g, eye, vis, false, 16, 1e9, o); if (!n) return; const look = [(o.h * Math.hypot(vp[1], vp[5], vp[9])) / 2, Math.min(1.5, Math.abs(r.rate)) / 50];
    p.use().m4('uVP', vp).f4('uFree', free[0], free[1], free[2], free[3]).f4('uDrip', r.clock[0], r.clock[1], r.clock[2], r.clock[3]).v4('uDry[0]', new Float32Array(r.dry)).f3('uEye', eye.x, eye.y, eye.z).f2('uRes', o.w, o.h).f2('uShift', 0, 0).f4('uFog', o.fog[0], o.fog[1], o.fog[2], o.fog[3]).f2('uFar', t ? s.far * CLEARLY : s.far - 14, s.far - 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.colorMask(true, true, true, false); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    const J = Math.ceil(Math.sqrt((high - R.low) / 490.5) / r.clock[2]) + 2; p.f3('uLook', look[0], look[1], 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 96 * J, n); if (close) { p.f3('uLook', look[0], look[1], 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 96 * 8, close); } this.stats.draws += 2; this.stats.tris += (n * J + close * 8) * 32;
    gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); this.main.use(); gl.bindVertexArray(g.vao);
  }
  private people(g: GpuSheet, l: Body[] | undefined, pass: number): void {
    const gl = this.gl, p = this.main, q = this.man; if (!q || !l || !l.some((b) => b.on & pass)) return; const m = q.b.propMeshes[0], o = q.b.sheet.props[0]; gl.bindVertexArray(q.vao); p.f2('uShift', -o.x, -o.z);
    const all = pass === 1 || !!g.b.sheet.sun, D = g.b.sheet.plunge; for (const shade of all ? [false, true] : [false]) {
      if (shade) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.colorMask(true, true, true, false); }
      for (const b of l) if (b.on & pass && !(shade && b.bare)) { p.f4('uManA', b.x, b.y, b.z, D && b.y < -0.02 && within(D, b.x, b.z, 0.6) ? 2 : 1).f4('uManB', Math.sin(b.yaw), Math.cos(b.yaw), b.size, (b.turn ?? 0) * (b.hang ? -1 : 1)).f4('uManD', b.lie ? -1 : b.sit ?? 0, b.tool ?? 0, b.hang ? -1 : 1, b.low ? -1 : 1).f4('uManC', b.lie ? b.lie[0] : b.phase, b.lie ? b.lie[1] : b.step, Math.max(-0.8, Math.min(0.75, b.nod ?? 0)), b.arm ?? 0).f4('uManL', b.light[0], b.light[1], b.light[2], b.coat || -(b.dress ?? 0)).f('uVeil', b.veil < 1 ? b.veil : 2); /* one number in 65536 is exactly 1 */ const n = shade ? m.pCount : m.iCount; gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, (shade ? m.pStart : m.iStart) * 4); this.stats.draws++; this.stats.tris += n / 3; }
      if (shade) { gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); }
    }
    p.f4('uManA', 0, 0, 0, 0).f('uVeil', 1).f2('uShift', 0, 0); gl.bindVertexArray(g.vao);
  }
  /** signs, lettering, chalk: laid over everything else, and a little in front of it, or they would flicker on walls that are far away */
  private angles = new Float32Array(16);
  /** what is drawn next has been set moving, see Turn. Without t: it has not */
  /** does something end at the floor or at the ceiling in this scene that does not in the next one? Then not what is in between, see Turn.whole */ private cutting = false; private caged = false;
  private swung(r: Prog, t?: Turn): void { if (this.cutting) r.f('uClipOn', t?.whole ? 0 : 1); if (t?.cab) { const q = t.cab; r.f4('uCab[0]', q.at[0], q.at[1], q.at[2], 1).f4('uCab[1]', q.even[0], q.even[1], q.even[2], q.lamp).v4('uSky[0]', q.sky); this.caged = true; } else if (this.caged) { r.f4('uCab[0]', 0, 0, 0, 0); this.caged = false; } if (!t) { r.f4('uPin', 0, 0, 0, 0); return; } this.angles.fill(0); for (let i = 0; i < t.a.length && i < 16; i++) this.angles[i] = t.a[i]; r.f4('uPin', t.pin[0], t.pin[1], t.pin[2], (t.all ? 2 : 1) + (t.light ? 2 : 0)); if (t.light) r.f4('uManL', t.light[0], t.light[1], t.light[2], t.light[3] ?? 1); r.f3('uAxis', t.axis[0], t.axis[1], t.axis[2]).f3('uHop', t.hop[0], t.hop[1], t.hop[2]).v4('uSwing[0]', this.angles); }
  private prints(l: Item[], more: (st: number, n: number) => void, done: () => void, odd: (() => Prog) | null): void {
    if (!l.length) return; const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.colorMask(true, true, true, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4);
    for (const faint of [false, true]) {
      gl.depthMask(!faint); for (const [x, z, ms, t] of l) { this.main.f2('uShift', x, z); if (t) this.swung(this.main, t); for (const m of ms) if (m.pCount && !!m.faint === faint) more(m.pStart, m.pCount); done(); if (t) this.swung(this.main); }
      if (!faint && odd && l.some(([, , ms]) => ms.some((m) => m.qCount))) { const r = odd(); for (const [x, z, ms, t] of l) { r.f2('uShift', x, z); if (t) this.swung(r, t); for (const m of ms) if (m.qCount && !this.missing.has(m)) more(m.qStart, m.qCount); done(); if (t) this.swung(r); } this.main.use(); }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  /** which copies of the block in the middle are in view, the near ones first, and with which of their cells */
  private blocks(s: Sheet, vis: VisibleSet | null): [number, number, number[]][] {
    const t = s.tile!, by = new Map<number, number[]>(), n = s.w / t.w, X = t.x / t.w, Z = t.z / t.h, at = (c: number): number => Math.floor(((c / s.w) | 0) / t.h) * n + Math.floor((c % s.w) / t.w), off = (k: number): number => Math.hypot((k % n) - X, ((k / n) | 0) - Z);
    if (vis) for (let i = 0; i < vis.n; i++) { const c = vis.list[i], k = at(c), l = by.get(k); if (l) l.push(c); else by.set(k, [c]); }
    else for (let c = 0; c < s.open.length; c++) if (s.open[c]) { const k = at(c), l = by.get(k); if (l) l.push(c); else by.set(k, [c]); }
    return [...by].sort((a, b) => off(a[0]) - off(b[0])).map(([k, l]) => [(k % n) - X, ((k / n) | 0) - Z, l]);
  }
  /** all water, in the bound program */
  private pond(g: GpuSheet, vis: VisibleSet | null): void {
    const gl = this.gl, t = g.b.sheet.tile, go = (): void => gl.drawElements(gl.TRIANGLES, g.b.water[1], gl.UNSIGNED_INT, g.b.water[0] * 4); if (!t) { go(); return; }
    for (const [i, j] of this.blocks(g.b.sheet, vis)) { this.main.f2('uShift', i * t.w * CELL, j * t.h * CELL); go(); } this.main.f2('uShift', 0, 0);
  }

  /** beyond the horizon there is only fog */
  /** where nothing is it is as light as the haze, and as dark as all the rest when the lamps are out (gain) */ private clear(fog: number[], gain = 1): void { const gl = this.gl, k = gain / (1 + Math.max(fog[0], fog[1], fog[2]) * gain); gl.clearColor(fog[0] * k, fog[1] * k, fog[2] * k, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  /** one byte per cell of the current sheet: 0 nothing, 1 shared, 2 different */
  private cells: WebGLTexture | null = null; seam = 0;
  setCells(w: number, h: number, d: Uint8Array | null): void {
    const gl = this.gl; if (this.cells) gl.deleteTexture(this.cells); this.cells = null; if (!d) return; this.cells = makeTex(gl, w, h, gl.R8, gl.NEAREST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  private state3d(): void { const gl = this.gl; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); gl.disable(gl.BLEND); }

  private makeRefl(rw: number, rh: number, lv = 6): RT {
    const gl = this.gl, tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, lv, gl.RGBA16F, rw, rh);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer()!, dp = makeTex(gl, rw, rh, gl.DEPTH_COMPONENT24, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dp, 0);
    return { fb, tex, w: rw, h: rh, depth: dp };
  }
  /** which cells are in view, as a picture with one pixel per cell */
  private seenTex: WebGLTexture | null = null; private seenBuf = new Uint8Array(0);
  private seen(s: { w: number; h: number }, vis: VisibleSet): WebGLTexture {
    const gl = this.gl, n = s.w * s.h; if (!this.seenTex) this.seenTex = makeTex(gl, 256, 256, gl.R8, gl.NEAREST); if (this.seenBuf.length < n) this.seenBuf = new Uint8Array(n); const b = this.seenBuf; b.fill(0, 0, n); for (let i = 0; i < vis.n; i++) b[vis.list[i]] = 255;
    gl.bindTexture(gl.TEXTURE_2D, this.seenTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.w, s.h, gl.RED, gl.UNSIGNED_BYTE, b); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); return this.seenTex;
  }
  /** the scene upside down below y = ry, into this.refl. Only what is in view: the visible set follows the light over glossy floors, too */
  private reflect(g: GpuSheet, q: Pose, vp: M4, ry: number, free: Iso, vis: VisibleSet | null, com: { oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[]; folk?: Body[]; move?: Moves; rain?: Rainfall; cloud?: Cloudy | null; waterY?: number; sunk?: boolean; parts?: Piece[] }, /** what is below ry instead, for a mirror overhead */ over?: RT): void {
    const gl = this.gl, r = over ?? this.refl!, VP = m4mul(m4(), vp, reflect([0, 1, 0, -ry])), seen = vis ? this.seen(g.b.sheet, vis) : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb); gl.viewport(0, 0, r.w, r.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.frontFace(gl.CW);
    this.scene(g, VP, { ...q, y: 2 * ry - q.y }, free, vis, { ...com, w: r.w, h: r.h, clip: over ? [0, -1, 0, ry - 0.002] : [0, 1, 0, -ry - 0.002], reflY: null, seen, pass: 2 });
    if (com.parts) this.pieces(VP, com.parts.map((e) => { const i = m4inv(m4(), e.m), y = 2 * ry - q.y; return { ...e, parts: undefined, eye: [0, 1, 2].map((k) => i[k] * q.x + i[k + 4] * y + i[k + 8] * q.z + i[k + 12]) as V3 }; }), q, { ...com, w: r.w, h: r.h });
    gl.frontFace(gl.CCW); if (over) return; gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** the surface of the water as it looks from below, made when there is the first place with a pool like that */
  private lid: { p: Prog; cube: WebGLTexture; fb: WebGLFramebuffer; depth: WebGLTexture; n: number } | null = null;
  private skin(): NonNullable<Renderer['lid']> {
    if (this.lid) return this.lid; const gl = this.gl, n = 1024, cube = gl.createTexture()!, fb = gl.createFramebuffer()!, depth = makeTex(gl, n, n, gl.DEPTH_COMPONENT24, gl.NEAREST), t = gl.TEXTURE_CUBE_MAP; gl.bindTexture(t, cube); gl.texStorage2D(t, 8, gl.RGBA16F, n, n);
    gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); return (this.lid = { p: new Prog(gl, VS_LID, FS_LID, 'lid'), cube, fb, depth, n });
  }
  /** What it shows has to be there before it can be drawn: what is above it, as far as anybody looks there, seen from a point right over them. And what is below it, upside down, and a little more of that than there is room for on the screen. Returns the view for that */
  private dive(g: GpuSheet, d: Dive, q: Pose, tanV: number, asp: number, near: number, free: Iso, com: { oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[]; folk?: Body[]; move?: Moves }, over: RT): M4 {
    const gl = this.gl, y = WATER / 100; if (d.sides) {
      const e = this.skin(), n = e.n, P = m4persp(m4(), 1, 1, 0.02, 140), at = d.at, eye = { ...q, x: at[0], y: at[1], z: at[2], pitch: 0, roll: 0 }, seen = this.seen(g.b.sheet, d.out), dot = (v: V3): number => v[0] * at[0] + v[1] * at[1] + v[2] * at[2]; gl.bindFramebuffer(gl.FRAMEBUFFER, e.fb); gl.viewport(0, 0, n, n);
      for (const s of SIDES) if ((d.sides >> s.at) & 1) {
        const { r, u, f } = s; gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + s.at, e.cube, 0); this.clear(com.fog); /* the lower half of those at the side is under water, and upside down it is the upper one */ if (s.at !== 2) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, n, n / 2 + 8); }
        this.scene(g, m4mul(m4(), P, new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r), -dot(u), dot(f), 1])), eye, free, d.out, { ...com, w: n, h: n, clip: [0, 1, 0, -y - 0.002], seen }); gl.disable(gl.SCISSOR_TEST);
      }
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, e.cube); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    }
    const vp = m4mul(m4(), m4persp(m4(), tanV * WIDER, asp, near, 140), m4view(m4(), q.x, q.y, q.z, q.yaw, q.pitch, q.roll)); this.reflect(g, q, vp, y, free, d.here, { ...com, waterY: y, sunk: true }, over); gl.bindTexture(gl.TEXTURE_2D, over.tex); gl.generateMipmap(gl.TEXTURE_2D); return vp;
  }
  /** and then the surface itself, into the picture of everything that is down there. pixel: how large one of them is (rad) */
  private surface(g: GpuSheet, d: Dive, q: Pose, vp: M4, wide: M4, pixel: number, free: Iso, com: { time: number; soak: number[]; gain?: number }, over: RT): void {
    const gl = this.gl, e = this.skin(), { B, lamps } = poolOf(g.b.sheet), k = com.soak, near = (v: number): number => (v - WRAP * Math.round(v / WRAP)) * CELL, p = e.p.use().m4('uVP', vp).m4('uWide', wide).f4('uPool', ...B.pool).f4('uDown', ...B.down).f4('uHall', ...B.hall).f4('uSkin', B.top, d.sides ? 1 : 0, pixel, Math.PI / 2 / e.n).f3('uEye', q.x, q.y, q.z).f3('uAt', ...d.at).f4('uFree', [1, 0, -1, 0][free.k], [0, 1, 0, -1][free.k], near(free.tx), near(free.tz))
      .f('uTime', com.time).f('uGain', com.gain ?? 1).f('uRings', Math.min(12, this.rings.length >> 2)).f4('uThick', k[0] * THICK, k[1] * THICK, k[2] * THICK, 1).f3('uDeep', ...DIM).v4('uGleam[0]', lamps).tex('uNoise', 4, this.mats.noise, gl.TEXTURE_3D).tex('uOut', 8, e.cube, gl.TEXTURE_CUBE_MAP).tex('uRefl', 9, over.tex); if (this.rings.length) p.v4('uRing[0]', new Float32Array(this.rings.slice(0, 48)));
    gl.bindVertexArray(this.empty); gl.disable(gl.CULL_FACE); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); this.stats.draws++; gl.enable(gl.CULL_FACE); gl.bindVertexArray(null);
  }

  /** a picture that is right from one place: what is there, and what is in the way here. hung: it is to be seen in g */
  private canvasOf: { B: RT; A: RT; out: RT; key: string } | null = null; private hung: { g: GpuSheet; m: M4; c: number[]; V: M4; T: [number, number, number, number] } | null = null;
  private painting() { return this.hung; }
  private fresco(g: GpuSheet, a: NonNullable<FrameOpts['art']>, free: Iso, tanV: number, com: { oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[] }): void {
    const gl = this.gl, px = Math.min((this.h / (2 * tanV)) * 1.15, 1440 / Math.max(...a.tan)), w = Math.round(px * 2 * a.tan[1]), h = Math.round(px * 2 * a.tan[0]), P = m4persp(m4(), a.tan[0], a.tan[1] / a.tan[0], 0.1, 140), q = a.pose, V = m4view(m4(), q.x, q.y, q.z, q.yaw, q.pitch, 0), m = m4mul(m4(), P, V);
    let k = this.canvasOf; if (!k || k.B.w !== w || k.B.h !== h) { if (k) for (const r of [k.B, k.A, k.out]) freeRT(gl, r); k = this.canvasOf = { B: makeRT(gl, w, h, gl.RGBA16F, gl.NEAREST, true), A: makeRT(gl, w, h, gl.RGBA8, gl.NEAREST, true), out: this.makeRefl(w, h), key: '' }; }
    if (k.key !== a.key) {
      k.key = a.key; this.hung = null; gl.bindFramebuffer(gl.FRAMEBUFFER, k.B.fb); gl.viewport(0, 0, w, h); this.clear(com.fog); this.scene(a.g, m, q, free, a.vis, { ...com, lamp: a.lamp, oldMix: 0, w, h });
      gl.bindFramebuffer(gl.FRAMEBUFFER, k.A.fb); gl.viewport(0, 0, w, h); this.clear(com.fog); this.scene(g, m, q, free, a.here, { ...com, w, h });
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty); gl.bindFramebuffer(gl.FRAMEBUFFER, k.out.fb); gl.viewport(0, 0, w, h);
      this.easel.use().tex('uPic', 0, k.B.tex).tex('uFar', 1, k.B.depth!).tex('uNear', 2, k.A.depth!).f4('uProj', a.tan[1], a.tan[0], P[10], P[14]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, k.out.tex); gl.generateMipmap(gl.TEXTURE_2D); this.state3d();
    }
    this.hung = { g, m, V, T: [a.tan[1], a.tan[0], P[10], P[14]], c: [q.x, q.y, q.z, a.k] };
  }

  /** ground glass: the room behind it, who is in there, and what is left of both */
  private frost: { room: RT; who: RT; out: RT } | null = null; private glazed: { g: GpuSheet; c: number[] } | null = null; private feet: number[] = [0, 0, 0, 0]; private dim: number[] = [0, -99, 0, 1];
  private pane(o: NonNullable<FrameOpts['pane']>, q: Pose, free: Iso, com: { oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[] }): void {
    const gl = this.gl, sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), X = q.x - o.at[0], Z = q.z - o.at[2], D = Math.max(0.05, sn * X - cs * Z), u = -cs * X - sn * Z, v = q.y - o.at[1], W = o.w / 2 + HALO, H = o.h / 2 + HALO, l = (-W - u) / D, r = (W - u) / D, b = (-H - v) / D, t = (H - v) / D;
    // as wide and as high as the glass, however far to the side they stand: a place on the picture is a place on the glass
    const V = m4view(m4(), q.x, q.y, q.z, o.yaw + Math.PI, 0, 0), vp = (n: number, f = 90): M4 => { const p = m4(); p.fill(0); p[0] = 2 / (r - l); p[5] = 2 / (t - b); p[8] = (r + l) / (r - l); p[9] = (t + b) / (t - b); p[10] = (f + n) / (n - f); p[11] = -1; p[14] = (2 * f * n) / (n - f); return m4mul(m4(), p, V); };
    const fine = o.hands.length || o.prints.length ? 500 : 230, w = Math.min(1100, Math.round(o.w * fine)), h = Math.round((w * o.h) / o.w); let k = this.frost; if (!k || k.out.w !== w || k.out.h !== h) { if (k) freeRT(gl, k.out); k = this.frost = { room: k?.room ?? this.makeRefl(256, 256), who: k?.who ?? this.makeRefl(320, 320), out: makeRT(gl, w, h, gl.RGBA16F, gl.LINEAR) }; }
    this.glazed = null; const eye = { ...q, yaw: o.yaw + Math.PI, pitch: 0, roll: 0 }, go = (rt: RT, draw: () => void): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.viewport(0, 0, rt.w, rt.h); draw(); };
    go(k.room, () => { this.clear(com.fog); this.scene(o.g, vp(D + 0.21), eye, free, o.vis, { ...com, w: 256, h: 256 }); });
    if (o.folk.length) go(k.who, () => { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.by(o.g).use().m4('uVP', vp(D + 0.1)); this.people(o.g, o.folk, 2); }); else go(k.who, () => { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); });
    for (const rt of [k.room, k.who]) { gl.bindTexture(gl.TEXTURE_2D, rt.tex); gl.generateMipmap(gl.TEXTURE_2D); }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty); gl.bindFramebuffer(gl.FRAMEBUFFER, k.out.fb); gl.viewport(0, 0, w, h); const p = this.ground.use(), L = o.light;
    p.tex('uRoom', 0, k.room.tex).tex('uWho', 1, k.who.tex).f4('uPane', o.w, o.h, HALO, D).f2('uDeep', o.away[0], o.away[1]).f3('uLight', L[0] ?? 0, L[1] ?? 0, L[2] ?? 0).f3('uPalm', o.palm[0] ?? 0, o.palm[1] ?? 0, o.palm[2] ?? 0).f3('uSkin', 0.55, 0.335, 0.187).f3('uCloth', 0.024, 0.027, 0.041);
    for (let i = 0; i < 2; i++) { const e = o.hands[i] ?? [0, 0, 0, 0]; p.f4(`uHand[${i}]`, e[0], e[1], e[2], e[3]); } for (let i = 0; i < 3; i++) { const e = o.prints[i] ?? [0, 0, 0, 0]; p.f4(`uPrint[${i}]`, e[0], e[1], e[2], e[3]); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); this.state3d(); this.glazed = { g: o.g, c: [o.at[0], o.at[1], o.at[2], -2 - o.k] };
  }

  /** whoever stands in the light of a projector, the way it sees them, as wide and as high as the picture on the screen: themselves below, and above them somebody else */
  private shades: { fb: WebGLFramebuffer; tex: WebGLTexture } | null = null; private thrown: { g: GpuSheet; a: number[]; b: number[] } | null = null;
  private cast(g: GpuSheet, o: NonNullable<FrameOpts['beam']>): void {
    const gl = this.gl, W = 1408, H = 640, sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), X = o.lens[0] - o.at[0], Z = o.lens[2] - o.at[2], D = sn * X - cs * Z, u = -cs * X - sn * Z, v = o.lens[1] - o.at[1], l = (-o.w / 2 - u) / D, r = (o.w / 2 - u) / D, b = (-o.h / 2 - v) / D, t = (o.h / 2 - v) / D, n = 0.12, f = D + 1;
    if (!this.shades) {
      const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, W, 2 * H); for (const [k, q] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, q);
      const fb = gl.createFramebuffer()!, dp = makeTex(gl, W, 2 * H, gl.DEPTH_COMPONENT24, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dp, 0); this.shades = { fb, tex };
    }
    const P = m4(); P.fill(0); P[0] = 2 / (r - l); P[5] = 2 / (t - b); P[8] = (r + l) / (r - l); P[9] = (t + b) / (t - b); P[10] = (f + n) / (n - f); P[11] = -1; P[14] = (2 * f * n) / (n - f);
    (this.main = this.plain).use().tex('uAlb', 2, this.mats.albedo, gl.TEXTURE_2D_ARRAY).tex('uNrm', 3, this.mats.normal, gl.TEXTURE_2D_ARRAY).tex('uNoise', 4, this.mats.noise, gl.TEXTURE_3D).tex('uArt', 15, this.black).m4('uVP', m4mul(m4(), P, m4view(m4(), o.lens[0], o.lens[1], o.lens[2], o.yaw + Math.PI, 0, 0))).f('uClipOn', 0).f('uSeenOn', 0).f2('uEnds', 0, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shades.fb); gl.viewport(0, 0, W, 2 * H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); // light has to get through both sides of somebody
    o.folk.forEach((q, i) => { if (!q) return; gl.viewport(0, i * H, W, H); this.people(g, [{ ...q, on: 2, veil: 1 }], 2); }); gl.enable(gl.CULL_FACE); gl.bindTexture(gl.TEXTURE_2D, this.shades.tex); gl.generateMipmap(gl.TEXTURE_2D);
    this.thrown = { g, a: [o.at[0], o.at[2], o.w / 2 + 0.3, 1], b: [o.soft[0], o.soft[1], o.k[0], o.k[1]] };
  }

  /** ten pictures in a row of somebody who walks through here, see game/ride.ts. And how far the lamps behind them are on */ private reel: RT | null = null; private still: RT | null = null; backlit = 0;
  private shoot(e: NonNullable<FrameOpts['reel']>, com: { oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[] }): void {
    const gl = this.gl, W = 480, H = 320; if (!this.reel) { this.reel = this.makeRefl(W * 5, H * 2, 12); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } const t = (this.still ??= makeRT(gl, W * 2, H * 2, gl.RGBA16F, gl.LINEAR, true)), q = e.pose, m = m4mul(m4(), m4persp(m4(), e.tan, W / H, 0.05, 90), m4view(m4(), q.x, q.y, q.z, q.yaw, q.pitch, 0));
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, W * 2, H * 2); this.clear(e.fog); this.scene(e.g, m, q, e.free, e.vis, { ...com, lamp: e.lamp, fog: e.fog, soak: e.soak, gain: e.gain, oldMix: 0, w: W * 2, h: H * 2, folk: e.folk });
    const x = (e.i % 5) * W, y = e.i < 5 ? H : 0; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.reel.fb); gl.blitFramebuffer(0, 0, W * 2, H * 2, x, y, x + W, y + H, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.activeTexture(gl.TEXTURE0 + 9); gl.bindTexture(gl.TEXTURE_2D, this.reel.tex); gl.generateMipmap(gl.TEXTURE_2D);
  }
  private tape: RT | null = null; private taped: RT | null = null; private tuned = true;
  /** all that is on the wall is one large picture, and one or two pieces of it are new. On a wall in a picture is what was on it before */
  private tubes(o: NonNullable<FrameOpts['wall']>, com: { oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[] }): void {
    const gl = this.gl, W = 1024, H = 960; if (!this.tape || !this.taped) { this.tape = makeRT(gl, W, H, gl.SRGB8_ALPHA8, gl.LINEAR, true); this.taped = makeRT(gl, W / 2, H / 2, gl.SRGB8_ALPHA8, gl.LINEAR); for (const t of [this.tape, this.taped]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } }
    this.tuned = true; const p = this.rare.use(); o.mons.forEach((m, i) => p.f4(`uMon[${i}]`, m[0], m[1], m[2], m[3])); p.f3('uLed', o.led[0], o.led[1], o.led[2]);
    for (const e of o.set) {
      const big = e.i < 2, w = big ? 512 : 256, h = big ? 384 : 192, x = big ? e.i * 512 : ((e.i - 2) % 4) * 256, y = big ? 0 : 384 + ((e.i - 2) >> 2) * 192, q = e.pose, P = m4persp(m4(), e.tan, 4 / 3, 0.05, 90), m = m4mul(m4(), P, m4view(m4(), q.x, q.y, q.z, q.yaw, q.pitch, 0));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.tape.fb); gl.viewport(x, y, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); this.clear(e.fog); this.scene(e.g, m, q, e.free, e.vis, { ...com, lamp: e.lamp, fog: e.fog, soak: e.soak, gain: e.gain, oldMix: 0, w, h, screenTex: this.taped.tex, folk: e.folk }); if (e.deep) this.levels(e.g, e.deep, P, { ...com, lamp: e.lamp, fog: e.fog, soak: e.soak, gain: e.gain, oldMix: 0, w, h }); gl.disable(gl.SCISSOR_TEST);
    }
    if (o.set.length) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.tape.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.taped.fb); gl.blitFramebuffer(0, 0, W, H, 0, 0, W / 2, H / 2, gl.COLOR_BUFFER_BIT, gl.LINEAR); } this.shown = this.tape.tex;
  }

  /** the same room again, and again: what stands on the table, what stands on the table in there, and the room their own table is in. All in one space, so everything hides what is behind it */
  private nested(o: FrameOpts, n: Nest, com: { w: number; h: number; oldMix: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[]; open: boolean }): void {
    const q = o.pose, [X, Y, Z] = n.at, go = (k: number, haze: number, vis: VisibleSet, more: { folk: Body[]; seen?: WebGLTexture; clip?: number[] }): void => {
      const m = m4(); m.fill(0); m[0] = m[5] = m[10] = k; m[12] = X * (1 - k); m[13] = Y * (1 - k); m[14] = Z * (1 - k); m[15] = 1;
      this.scene(o.g, m4mul(m4(), this.VP, m), { ...q, x: X + (q.x - X) / k, y: Y + (q.y - Y) / k, z: Z + (q.z - Z) / k }, o.free, vis, { ...com, ...more, fog: [o.fog[0], o.fog[1], o.fog[2], o.fog[3] * k * haze] });
    };
    if (n.up) go(1 / n.k, 0.5, n.up.vis, { folk: n.tall, seen: this.seen(o.g.b.sheet, n.up.vis) });
    if (n.small) { const seen = this.seen(o.g.b.sheet, n.room); for (const k of [n.k, n.k * n.k]) go(k, 1, n.room, { folk: n.folk, seen, clip: [0, -1, 0, n.top] }); }
  }

  /** what is drawn by itself, one after the other */
  private pieces(vp: M4, l: Piece[], q: Pose, com: { w: number; h: number; flick: number; lamp: number[]; time: number; fog: number[]; soak: number[] }): void {
    for (const e of l) { const f = e.fog ?? com.fog, to = m4mul(m4(), vp, e.m), o = e.parts; this.scene(e.g, to, { ...q, x: e.eye[0], y: e.eye[1], z: e.eye[2] }, e.free, e.vis, { ...com, lamp: e.lamp ?? com.lamp, soak: e.soak ?? com.soak, fog: [f[0], f[1], f[2], f[3] * e.k], oldMix: 0, gain: e.gain, dye: e.dye, bare: !e.vis, folk: e.folk, move: e.move, inner: o && (() => this.pieces(to, o, q, com)), open: true, seen: e.vis ? this.seen(e.g.b.sheet, e.vis) : null, clip: e.top === undefined ? undefined : [0, -1, 0, e.top] }); }
  }

  /** and the storeys below and above, into the same picture. Every one is nothing but the same place, seen from somewhere else */
  private levels(g: GpuSheet, l: Level[], P: M4, com: Omit<Parameters<Renderer['scene']>[5], 'cut' | 'folk' | 'move'>): void { const V = m4(), VP = m4(); for (const q of l) { m4mul(VP, P, m4view(V, q.pose.x, q.pose.y, q.pose.z, q.pose.yaw, q.pose.pitch, q.pose.roll)); this.scene(q.g ?? g, VP, q.pose, q.free, q.vis, { ...com, lamp: q.lamp ?? com.lamp, gain: q.gain ?? com.gain, folk: q.folk, move: q.move, cut: q.cut, rise: q.rise }); } }
  frame(o: FrameOpts): void {
    const gl = this.gl, { w, h } = this, asp = w / h, q = o.pose;
    this.stats.draws = 0; this.stats.tris = 0; this.lazy = !!o.lazy; if (o.clock) this.now = o.clock;
    m4persp(this.P, o.tanV, asp, o.near ?? NEAR, 140); m4view(this.V, q.x, q.y, q.z, q.yaw, q.pitch, q.roll); m4mul(this.VP, this.P, this.V);
    const com = { oldMix: o.oldMix, flick: o.flick, lamp: o.lamp, time: o.time, fog: o.fog, soak: o.soak, rain: o.rain, cloud: o.cloud }; this.lately = o.lamp;
    this.state3d(); this.hung = this.glazed = this.thrown = null; this.cutting = false; this.feet = o.feet ?? [0, 0, 0, 0]; this.dim = o.eye ?? [0, -99, 0, 1]; this.lit = o.lift ?? OFF; this.suds = o.drum?.suds ?? DRY; this.yard = o.yard ?? NOBODY; this.tub = o.tub ?? STILL; const drum = o.drum, inner = [...(drum?.parts ?? []), ...(o.parts ?? [])]; if (o.pane) this.pane(o.pane, q, o.free, com); if (o.beam) this.cast(o.g, o.beam);

    // --- things that show other views
    if (o.screen) {
      const wide = o.screen.wide; if (wide && !this.big) this.big = makeRT(gl, 704, 320, gl.SRGB8_ALPHA8, gl.LINEAR, true); const fine = !!o.screen.fine; if (fine && !this.duo) this.duo = [0, 1].map(() => makeRT(gl, 800, 600, gl.SRGB8_ALPHA8, gl.LINEAR, true)) as [RT, RT]; const c = wide ? this.big! : fine ? this.duo![this.duo![0].tex === this.shown ? 1 : 0] : this.scr, P = m4persp(m4(), wide ? wide[0] : o.screen.tan ?? 0.62, wide ? wide[1] : 4 / 3, 0.05, 80), V = m4view(m4(), o.screen.pose.x, o.screen.pose.y, o.screen.pose.z, o.screen.pose.yaw, o.screen.pose.pitch, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb); gl.viewport(0, 0, c.w, c.h); this.clear(o.fog);
      this.scene(o.screen.g, m4mul(m4(), P, V), o.screen.pose, o.screen.free, o.screen.vis ?? null, { ...com, lamp: o.screen.lamp ?? com.lamp, oldMix: 0, w: c.w, h: c.h, screenTex: fine ? this.shown : this.black, move: o.screen.move, folk: o.screen.folk }); if (o.screen.deep) this.levels(o.screen.g, o.screen.deep, P, { ...com, lamp: o.screen.lamp ?? com.lamp, oldMix: 0, w: c.w, h: c.h }); this.shown = c.tex;
    }
    if (o.reel) this.shoot(o.reel, com);
    if (o.wall) this.tubes(o.wall, com); else if (this.tuned && this.whole()) { this.tuned = false; const p = this.rare.use(); for (let i = 0; i < 16; i++) p.f4(`uMon[${i}]`, 0, 4, 0, 0); } // on any other screen there is only snow on them
    if (o.mirror) {
      const k = o.mirror.fine ? 1 : 0.8, mw = Math.round(w * k), mh = Math.round(h * k), ms = o.mirror.fine ? this.ms : null; if (!this.mir || this.mir.w !== mw || this.mir.h !== mh) { freeRT(gl, this.mir); this.mir = makeRT(gl, mw, mh, gl.RGBA16F, gl.LINEAR, true); }
      const mp = o.mirror.plane, up = o.mirror.turn, R = up === undefined ? reflect(mp) : upside(reflect(mp), up), VP = m4mul(m4(), this.VP, R), e = o.mirror.pose, d = 2 * (mp[0] * q.x + mp[1] * q.y + mp[2] * q.z + mp[3]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms ? ms.fb : this.mir.fb); gl.viewport(0, 0, mw, mh); this.clear(o.fog); if (ms) gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.frontFace(up === undefined ? gl.CW : gl.CCW);
      this.scene(o.mirror.g, VP, { ...e, x: q.x - d * mp[0], y: up === undefined ? q.y - d * mp[1] : up - q.y, z: q.z - d * mp[2] }, o.mirror.free, o.mirror.vis ?? null, { ...com, lamp: o.mirror.g === o.g ? com.lamp : o.mirror.lamp ?? com.lamp, oldMix: o.mirror.g === o.g ? o.oldMix : 0, w: mw, h: mh, clip: [mp[0], mp[1], mp[2], mp[3] - 0.004], folk: o.mirror.folk, move: o.mirror.move });
      gl.frontFace(gl.CCW); if (ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.mir.fb); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    }
    if (o.art) this.fresco(o.g, o.art, o.free, o.tanV, com);
    const ry = o.dive ? null : o.waterY ?? o.reflY, wide = o.dive ? this.dive(o.g, o.dive, q, o.tanV, asp, o.near ?? NEAR, o.free, { ...com, folk: o.folk, move: o.move }, (this.over ??= this.makeRefl(w, h))) : null;
    if (ry != null) {
      const rw = Math.max(32, Math.round(w * 0.5)), rh = Math.max(32, Math.round(h * 0.5));
      if (!this.refl) this.refl = this.makeRefl(rw, rh);
      this.reflect(o.g, q, this.VP, ry, o.free, o.vis, { ...com, folk: o.folk, move: o.move, parts: o.parts ?? undefined });
    }
    const out = o.out ?? null, away = out ? { ...com, oldMix: 0, fog: out.fog, soak: out.soak, gain: out.gain, rain: undefined, cloud: undefined, reflY: out.reflY, reflK: out.reflK } : null, own = this.refl, rw = Math.max(32, Math.round(w * 0.5)), rh = Math.max(32, Math.round(h * 0.5)); if (away && out!.l.length && away.reflY !== null) { const l = out!.l[0], e = l.pose; this.refl = this.outer ??= this.makeRefl(rw, rh); this.reflect(l.g ?? o.g, e, m4mul(m4(), this.P, m4view(m4(), e.x, e.y, e.z, e.yaw, e.pitch, e.roll)), away.reflY, l.free, l.vis, { ...away, lamp: l.lamp ?? com.lamp, folk: l.folk, move: l.move }); this.refl = own; }
    if (o.foil != null) this.reflect(o.g, q, this.VP, o.foil, o.free, o.vis, { ...com, folk: [...(o.folk ?? []), ...(o.above ?? [])], move: o.move }, (this.over ??= this.makeRefl(w, h)));

    // --- main view
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms ? this.ms.fb : this.hdr.fb); gl.viewport(0, 0, w, h); this.clear(out ? (out.l.length ? out.fog : [0, 0, 0]) : o.dive ? DIM : o.fog, out ? out.gain : o.gain); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    if (away && out!.l.length) { this.refl = away.reflY !== null ? this.outer : own; this.levels(o.g, out!.l, this.P, { ...away, w, h }); this.refl = own; gl.clear(gl.DEPTH_BUFFER_BIT); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); }
    if (o.dive) { this.scene(o.g, this.VP, q, o.free, o.dive.here, { ...com, w, h, waterY: WATER / 100, sunk: true, folk: o.folk, move: o.move, gain: o.gain }); this.surface(o.g, o.dive, q, this.VP, wide!, (2 * o.tanV) / h, o.free, { ...com, gain: o.gain }, this.over!); }
    else this.scene(o.g, this.VP, q, o.free, o.vis, { ...com, drops: true, w, h, reflY: ry, reflK: o.reflK, waterY: o.waterY, over: o.foil != null ? this.over : null, mirrorTex: o.mirror && this.mir ? this.mir.tex : null, clear: o.mirror?.clear, seam: this.seam, folk: o.folk, soles: o.soles, move: both(o.move, o.ends), gain: o.gain, cut: o.cut, inner: inner.length ? () => this.pieces(this.VP, inner, q, { ...com, w, h }) : undefined, /* where there are no walls, nothing hides what is behind them */ seen: (o.nest?.up || out) && o.vis ? this.seen(o.g.b.sheet, o.vis) : null, pane: out?.pane }); if (o.deep) this.levels(o.g, o.deep, this.P, { ...com, w, h }); if (o.nest) this.nested(o, o.nest, { ...com, w, h, open: true });
    if (this.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdr.fb); const [c0, c1] = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1];
      gl.readBuffer(c0); gl.drawBuffers([c0, gl.NONE]); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.readBuffer(c1); gl.drawBuffers([gl.NONE, c1]); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.readBuffer(c0); gl.drawBuffers([c0, c1]); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    }
    if (o.g.b.water[1] && o.waterY != null && !o.dive) {
      if (!this.under) this.under = makeRT(gl, w, h, gl.RGBA16F, gl.LINEAR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.hdr.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.under.fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdr.fb);
      const p = this.by(o.g).use(); p.tex('uScreen', 7, this.under.tex).tex('uRefl', 9, this.refl!.tex); gl.bindVertexArray(o.g.vao); gl.disable(gl.CULL_FACE);
      this.pond(o.g, o.vis);
    }

    // --- post
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty);
    const pass = (r: RT | null, W = w, H = h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.fb : null); gl.viewport(0, 0, r ? r.w : W, r ? r.h : H); };
    const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3), art = this.painting();
    pass(this.glint); this.shine.use().tex('uTex', 0, this.hdr.tex).tex('uDepth', 1, this.hdr.depth!).tex('uNrm', 2, this.face).f('uFar', o.g.b.sheet.far).m4('uV', this.V).f4('uProj', o.tanV * asp, o.tanV, this.P[10], this.P[14]); tri();
    pass(this.ao1); this.ssao.use().f('uFar', o.g.b.sheet.far).tex('uDepth', 0, this.hdr.depth!).f4('uProj', o.tanV * asp, o.tanV, this.P[10], this.P[14]).f2('uPx', 1 / w, 1 / h).tex('uArtD', 1, art ? this.canvasOf!.B.depth! : this.black).m4('uArtQ', art ? turned(art.V, this.V) : this.V).f4('uArtT', ...(art?.T ?? ([1, 1, 0, 1] as [number, number, number, number]))).f('uArtK', art ? art.c[3] ** 2 : 0); tri();
    pass(this.ao2); this.aoBlur.use().tex('uTex', 0, this.ao1.tex).f2('uDir', 1 / this.ao1.w, 0); tri();
    pass(this.ao1); this.aoBlur.use().tex('uTex', 0, this.ao2.tex).f2('uDir', 0, 1 / this.ao1.h); tri();
    let src: WebGLTexture = this.hdr.tex, sw = w, sh = h;
    this.bloom.forEach((r, i) => { pass(r); this.down.use().tex('uTex', 0, src).f2('uPx', 1 / sw, 1 / sh).f('uFirst', i === 0 ? 1 : 0); tri(); src = r.tex; sw = r.w; sh = r.h; });
    const L = this.bloom.length;
    let acc = this.bloom[L - 1];
    for (let i = L - 2; i >= 0; i--) { pass(this.bloomUp[i]); this.up.use().tex('uTex', 0, acc.tex).tex('uBase', 1, this.bloom[i].tex).f2('uPx', 1 / acc.w, 1 / acc.h).f('uMix', 0.62); tri(); acc = this.bloomUp[i]; }
    const e0 = this.exp[this.expI], e1 = this.exp[1 - this.expI];
    pass(e1); this.expo.use().tex('uTex', 0, this.bloom[Math.min(3, L - 1)].tex).tex('uPrev', 1, e0.tex).f('uK', this.firstExpo ? 1 : 1 - Math.exp(-o.dt * 1.4)); tri(); this.expI = 1 - this.expI; this.firstExpo = false;
    pass(null, this.canvas.width, this.canvas.height);
    this.post.use().tex('uTex', 0, this.hdr.tex).tex('uBloom', 1, acc.tex).tex('uAO', 2, this.ao1.tex).tex('uExpo', 3, e1.tex).tex('uShine', 4, this.glint.tex).f('uTime', o.time).f('uGrain', o.grain).f('uVig', 0.42).f('uCA', 0.0035 + 0.006 * o.cam).f('uDist', 0.035 + 0.05 * o.cam).f('uAOk', 0.85 * (o.fresh ?? 1)).f('uShineK', o.fresh ?? 1).f('uFlip', o.flip ? 1 : 0).f('uHead', o.head ? 1 : 0).f('uBloomK', 0.075).f('uBright', o.bright).f('uCam', o.cam).f('uFade', o.fade).f4('uHole', ...((o.hole ?? [0, 0, 0, 1]).slice(0, 4) as [number, number, number, number])).f('uShut', 1 - (o.hole?.[4] ?? 1)).f2('uRes', this.canvas.width, this.canvas.height);
    tri();
    gl.bindVertexArray(null);
  }

  /**
   * Proof of a swap: render the player's camera in the sheet they are leaving (before the light is captured)
   * and in the one they enter (after), and compare. No culling, no post, so nothing can hide a difference.
   */
  private snapRT: RT | null = null; private snapRefl: RT | null = null; private snapOver: RT | null = null;
  snap(q: { dive?: Dive | null; g: GpuSheet; pose: Pose; free: Iso; oldMix: number; vis: VisibleSet; art?: FrameOpts['art']; move?: Moves; beam?: FrameOpts['beam']; deep?: Level[]; cut?: number[]; gain?: number; ends?: Moves; folk?: Body[]; /** only what is in vis. Otherwise all there is, which is the better proof, but between two storeys there would be more in the picture than in the game */ only?: boolean }, tanV: number, asp: number, com: { flick: number; lamp: number[]; time: number; fog: number[]; soak: number[]; reflY?: number | null; reflK?: number; waterY?: number | null; foil?: number | null; above?: Body[]; rain?: Rainfall; cloud?: Cloudy | null }, W = 480): Float32Array {
    const gl = this.gl, H = Math.round(W / asp);
    if (!this.snapRT || this.snapRT.w !== W || this.snapRT.h !== H) { freeRT(gl, this.snapRT); freeRT(gl, this.snapRefl); freeRT(gl, this.snapOver); this.snapOver = null; this.snapRT = makeRT(gl, W, H, gl.RGBA16F, gl.NEAREST, true); this.snapRefl = this.makeRefl(W * 2, H * 2); /* finer than in play: a lamp's glint must not hang on one pixel */ }
    const P = m4persp(m4(), tanV, asp, NEAR, 140), p = q.pose, VP = m4mul(m4(), P, m4view(m4(), p.x, p.y, p.z, p.yaw, p.pitch, p.roll)), ry = com.waterY ?? com.reflY ?? null, keep = this.refl; this.state3d(); this.hung = this.glazed = this.thrown = null; if (q.beam) this.cast(q.g, q.beam); if (q.art) this.fresco(q.g, q.art, q.free, tanV, { ...com, oldMix: q.oldMix }); this.refl = this.snapRefl;
    if (q.dive) {
      const over = (this.snapOver ??= this.makeRefl(W * 2, H * 2)), c = { oldMix: q.oldMix, flick: com.flick, lamp: com.lamp, time: com.time, fog: com.fog, soak: com.soak, move: q.move, gain: q.gain }, wide = this.dive(q.g, q.dive, p, tanV, asp, NEAR, q.free, c, over); gl.bindFramebuffer(gl.FRAMEBUFFER, this.snapRT.fb); gl.viewport(0, 0, W, H); this.clear(DIM);
      this.scene(q.g, VP, p, q.free, q.dive.here, { ...c, w: W, h: H, waterY: WATER / 100, sunk: true }); this.surface(q.g, q.dive, p, VP, wide, (2 * tanV) / H, q.free, c, over); const a = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, a); gl.bindVertexArray(null); this.refl = keep; return a;
    }
    if (ry != null) this.reflect(q.g, p, VP, ry, q.free, q.vis, { oldMix: q.oldMix, flick: com.flick, lamp: com.lamp, time: com.time, fog: com.fog, soak: com.soak, rain: com.rain, cloud: com.cloud, move: q.move });
    if (com.foil != null) this.reflect(q.g, p, VP, com.foil, q.free, q.vis, { oldMix: q.oldMix, flick: com.flick, lamp: com.lamp, time: com.time, fog: com.fog, soak: com.soak, folk: com.above, move: q.move }, (this.snapOver ??= this.makeRefl(W * 2, H * 2)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.snapRT.fb); gl.viewport(0, 0, W, H); this.clear(com.fog, q.gain);
    this.scene(q.g, VP, p, q.free, q.only ? q.vis : null, { ...com, drops: true, reflY: ry, over: com.foil != null ? this.snapOver : null, oldMix: q.oldMix, w: W, h: H, move: both(q.move, q.ends), gain: q.gain, folk: q.folk, cut: q.cut }); if (q.deep) this.levels(q.g, q.deep, P, { oldMix: q.oldMix, flick: com.flick, lamp: com.lamp, time: com.time, fog: com.fog, soak: com.soak, w: W, h: H });
    if (ry != null && com.waterY != null) { // the water sheet itself, over black: what it reflects is what matters here
      const m = this.by(q.g).use(); m.tex('uScreen', 7, this.black).tex('uRefl', 9, this.refl!.tex); gl.bindVertexArray(q.g.vao); gl.disable(gl.CULL_FACE); this.pond(q.g, null); gl.enable(gl.CULL_FACE);
    }
    const a = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, a); gl.bindVertexArray(null); this.refl = keep; return a;
  }
}
/** bad: share of pixels that are off by more than 8 of 255. blob: how many of those are surrounded by others. Rows of single pixels are edges that rounding has tipped over; a patch is something that is there on one side only */
export interface Diff { max: number; mean: number; bad: number; blob: number }
/** exposure the camera would settle on for this picture (same rule as the real one in FS_EXPO / FS_POST) */
export function meter(a: Float32Array, bright = 1): number {
  let l = 0, n = 0; for (let i = 0; i < a.length; i += 4 * 97) { const k = 1 / Math.max(1 - Math.max(a[i], a[i + 1], a[i + 2]), 0.004), y = (a[i] * 0.25 + a[i + 1] * 0.65 + a[i + 2] * 0.1) * k; l += Math.log(Math.max(Math.min(y, 2.2), 0.002)); n++; }
  return bright * (0.38 + 0.62 * Math.min(3.2, Math.max(0.55, 0.3 / Math.max(Math.exp(l / n), 0.02))));
}
/** what a raw snapshot looks like on screen: a difference only counts if somebody could see it, and in the dark they see more */
export function develop(a: Float32Array, e: number): Uint8ClampedArray<ArrayBuffer> {
  const o = new Uint8ClampedArray(a.length); for (let i = 0; i < a.length; i += 4) { const k = e / Math.max(1 - Math.max(a[i], a[i + 1], a[i + 2]), 0.004); for (let j = 0; j < 3; j++) o[i + j] = 255 * Math.pow(1 - Math.exp(-Math.max(0, a[i + j]) * k * 1.6), 1 / 2.2); o[i + 3] = 255; } return o;
}
export function compare(a: Uint8ClampedArray, b: Uint8ClampedArray, w: number): Diff {
  let max = 0, sum = 0, bad = 0, blob = 0; const n = a.length / 4, off = new Uint8Array(n);
  for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > max) max = d; if (d > 8) { bad++; off[i / 4] = 1; } sum += d; }
  if (bad) for (let i = w + 1; i < n - w - 1; i++) if (off[i] && off[i - 1] && off[i + 1] && off[i - w] && off[i + w] && off[i - w - 1] && off[i - w + 1] && off[i + w - 1] && off[i + w + 1]) blob++;
  return { max, mean: sum / n, bad: bad / n, blob };
}

/** reflection matrix about plane (n, d) with n.p + d = 0 */
/** and then what was up is down */
function upside(m: M4, y: number): M4 { const o = new Float32Array(m) as M4; for (const i of [1, 5, 9]) o[i] = -m[i]; o[13] = y - m[13]; return o; }
function reflect(p: [number, number, number, number] | number[]): M4 {
  const [a, b, c, d] = p, m = new Float32Array(16);
  m[0] = 1 - 2 * a * a; m[4] = -2 * a * b; m[8] = -2 * a * c; m[12] = -2 * a * d;
  m[1] = -2 * a * b; m[5] = 1 - 2 * b * b; m[9] = -2 * b * c; m[13] = -2 * b * d;
  m[2] = -2 * a * c; m[6] = -2 * b * c; m[10] = 1 - 2 * c * c; m[14] = -2 * c * d;
  m[15] = 1; return m;
}
