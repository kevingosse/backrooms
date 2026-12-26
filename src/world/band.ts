/**
 * LOUDSPEAKER. It is a box, and music comes out of it. Somebody has to make it, so they sit in there: twelve of them and one who stands, none of them larger than a hand.
 *
 * What is in the box is measured the way they see it, in metres of theirs: x to the right for whoever looks out of it, y up from their floor, and z from the bars into the box. In ours all of that is an eighth as large.
 */
export const LESS = 1 / 8, /** what they have in there: from wall to wall, from the bars to the back, and up to the ceiling */ DEN = { w: 9.6, d: 7.2, h: 5.28 }, /** their floor above ours, and how far in front of the wall the bars are (m) */ UP = 1, OUT = 0.93,
  /** how wide, deep and high the box is */ BOX = { w: 1.27, d: 0.965, h: 2.02 }, /** from bar to bar, how wide one is and how deep */ BAR = { every: 0.48, w: 0.1, d: 0.17 };

export type Kind = 'violin' | 'cello' | 'clarinet' | 'horn' | 'triangle' | 'drum' | 'bass' | 'lead';
/** one of them: where they sit, which way they look, and which part of the music is theirs (see Synth.band) */
export interface Seat { kind: Kind; x: number; z: number; /** degrees */ yaw: number; voice: number }
const MID = 1.05, at = (kind: Kind, voice: number, R: number, a: number): Seat => { const q = (a * Math.PI) / 180; return { kind, voice, x: Math.round(R * Math.sin(q) * 100) / 100, z: Math.round((MID + R * Math.cos(q)) * 100) / 100, yaw: -a }; };
/** voices: 0 chords, 1 the lowest one, 2 the tune, 3 what keeps time */
export const SEATS: Seat[] = [
  at('violin', 0, 2.4, -72), at('violin', 0, 2.4, -43), at('violin', 0, 2.4, -14), at('violin', 0, 2.4, 15), at('cello', 0, 2.45, 44), at('cello', 0, 2.45, 74),
  at('clarinet', 2, 4.2, -52), at('clarinet', 2, 4.2, -28), at('horn', 2, 4.2, -5), at('triangle', 3, 4.2, 18), at('drum', 3, 4.2, 41), at('bass', 1, 4.25, 64),
  { kind: 'lead', voice: -1, x: 0, z: MID, yaw: 180 },
];
/** who has nothing to do, and therefore sees everything first; and the one who waves */
export const IDLE = SEATS.findIndex((q) => q.kind === 'triangle'), LEAD = SEATS.length - 1;
/** the box of matches the one who waves stands on, how high */ export const PODIUM = 0.12;
/** where a head sits on its neck, above the floor and in front of the middle of the chair; and the shoulders. For those who sit, and for those who stand */
export const NECK = { sit: [1.08, 0.012], stand: [1.5, 0.012] } as const, SHOULDER = { sit: 0.95, stand: 1.37 } as const;
export const stands = (k: Kind): boolean => k === 'bass' || k === 'lead';
/** around which line an arm goes to and fro when they play (from the seat: x, y, z of a point, then which way), and how far (rad): on the beat, and in between */
export const ARMS: Record<Kind, { pin: [number, number, number]; axis: [number, number, number]; far: number } | null> = {
  violin: { pin: [0.18, 0.95, 0], axis: [0.12, 1, 0.1], far: 0.2 }, cello: { pin: [0.18, 0.95, 0], axis: [0, 1, 0.1], far: 0.24 }, clarinet: { pin: [0, 1.1, -0.02], axis: [1, 0, 0], far: 0.045 }, horn: { pin: [0, 1.0, 0], axis: [1, 0, 0], far: 0.03 },
  triangle: null, drum: { pin: [0.18, 0.95, 0], axis: [1, 0, 0], far: 0.2 }, bass: { pin: [0.18, 1.37, 0], axis: [0.2, 1, 0], far: 0.12 }, lead: { pin: [0, 1.37 + PODIUM, 0], axis: [1, 0, 0], far: 0.34 },
};
