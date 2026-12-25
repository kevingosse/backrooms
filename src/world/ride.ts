/**
 * Stairs that go by themselves.
 *
 * All of them are driven by one machine, wherever they stand: how far a step has got on its way to where the next one was is one number for
 * the whole world. So nobody can tell one place from another by them, and when they stop, they stop everywhere.
 *
 * A step never turns. It goes along level first, then round a bend, then up, round another bend, and level again. That way is described here,
 * once, for those who draw the steps (render/shaders.ts), for those who stand on them (game/player.ts) and for whoever comes the other way.
 */
/** up per along. On such a slope a cell is 68 cm higher than the one before it */
export const RISE = 68, SLOPE = RISE / 120, LEAN = Math.atan(SLOPE), COS = Math.cos(LEAN), SIN = Math.sin(LEAN);
/** how long a step is, measured along the way: 34 of them for ten cells. And how many cells that are */
export const STEPS = 34, TEN = 10, PITCH = (TEN * 1.2) / COS / STEPS;
/** the bends: how wide (m), how long, and how far along and up they lead */
export const BEND = 1.5, ARC = BEND * LEAN, ALONG = BEND * SIN, UP = BEND * (1 - COS);
/** how far the edges of the steps are above the slope that the cells know about, and above the floor where it is level (m) */
export const ABOVE = 0.225, LEVEL = 0.012;
/** beyond the bends the steps go on level for so long before they disappear under a plate, and that one is so long (m) */
export const COMB = 0.52, PLATE = 1.0;
/** at the upper bend a step is a little lower at first than what it leads to. So the floor of the cells under it lies so much deeper (cm). Where it ends on an ordinary floor, all of it stands so much further back (m) */
export const UNDER = 6, BACK = 0.37;
/** as fast as they get (m/s, along the way) */
export const PACE = 0.75;
/** a straight piece without an end is a piece from the middle of one that is this long. See lane() */
export const LONG = 36, MIDST = ARC + 9;

/** how far along and how far up one is after s metres of the way. It begins where the lower bend does, and between the bends it goes straight for L metres */
export function way(s: number, L: number): [number, number] {
  if (s <= 0) return [s, 0]; if (s <= ARC) return [BEND * Math.sin(s / BEND), BEND * (1 - Math.cos(s / BEND))]; if (s <= ARC + L) return [ALONG + (s - ARC) * COS, UP + (s - ARC) * SIN];
  const X = 2 * ALONG + L * COS, H = 2 * UP + L * SIN, e = 2 * ARC + L - s; return e > 0 ? [X - BEND * Math.sin(e / BEND), H - BEND * (1 - Math.cos(e / BEND))] : [X - e, H];
}
/** the other way round: how much of the way there is until one is x metres along */
export function upTo(x: number, L: number): number {
  if (x <= 0) return x; if (x <= ALONG) return BEND * Math.asin(x / BEND); if (x <= ALONG + L * COS) return ARC + (x - ALONG) / COS; const X = 2 * ALONG + L * COS; return x < X ? 2 * ARC + L - BEND * Math.asin((X - x) / BEND) : 2 * ARC + L + x - X;
}
/** how high the step is that covers what is x metres along. The edges of the steps are at `off`, plus any number of steps, plus q of a step */
export function tread(x: number, L: number, off: number, q: number): number { const s = upTo(x, L), i = Math.floor((s - off) / PITCH - q + 1e-6); return way(off + (i + q) * PITCH, L)[1]; }
/** how much of its way that same step makes along the floor: less where it is on its way up */
export function forward(x: number, L: number, off: number, q: number): number { const s = upTo(x, L), i = Math.floor((s - off) / PITCH - q + 1e-6), S = off + (i + q) * PITCH, e = 2 * ARC + L - S; return S <= 0 || e <= 0 ? 1 : Math.cos(Math.min(S, e, ARC) / BEND); }
/** how long the straight part has to be for one that leads up by h metres */
export const straightFor = (h: number): number => (h - 2 * UP) / SIN;
/** the same in GLSL: how far along and up something moves that is s0 metres into the way and goes d further */
export const RIDE_GLSL = `vec2 rideAt(float s, float L){ const float R = ${BEND.toFixed(6)}, A = ${ARC.toFixed(6)}, X = ${ALONG.toFixed(6)}, Y = ${UP.toFixed(6)}, C = ${COS.toFixed(6)}, S = ${SIN.toFixed(6)};
  if(s<=0.) return vec2(s,0.); if(s<=A) return vec2(R*sin(s/R),R*(1.-cos(s/R))); if(s<=A+L) return vec2(X+(s-A)*C,Y+(s-A)*S);
  float e = 2.*A+L-s; vec2 q = vec2(2.*X+L*C,2.*Y+L*S); return e>0.?q-vec2(R*sin(e/R),R*(1.-cos(e/R))):q-vec2(e,0.); }`;
/** how many corners a step has. The next step's are always so many further on, and so is their light: while it moves it gets some of that */
export const CORNERS = 20;
