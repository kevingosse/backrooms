/** Which rooms can be in the machine, see stock.ts, props_vend.ts and game/vend.ts */
import type { SheetSpec } from './make.ts';

/** they have never been in this one: that is put behind its name. And the name without it */
export const NEW = '*';
export const plain = (id: string): string => (id.endsWith(NEW) ? id.slice(0, -1) : id);
/** a landmark room, as Director knows it */
export type Ware = NonNullable<SheetSpec['attractor']> & { seed: number };
/**
 * What can be in there. size: how many cells wide and deep it is, and how high (cm). front: which of its walls is not there (0 to 3 = north, east, south, west). fell: towards which one everything in it lies once it has come down.
 * t: what is printed on the carton, two lines
 */
export const WARES: Record<string, { size: [number, number, number]; front: number; fell: number; t: [string, string]; c: number }> = {
  dog: { size: [9, 9, 270], front: 2, fell: 3, t: ['1 DOG', 'MAY CONTAIN CARPET'], c: 0xb9973f }, waiting: { size: [10, 9, 285], front: 2, fell: 0, t: ['WAITING ROOM', 'SERVES 24'], c: 0x5d8f7c }, lamp: { size: [12, 11, 540], front: 2, fell: 0, t: ['STREET LAMP', 'SUGAR FREE'], c: 0x6d7276 },
  house: { size: [12, 10, 480], front: 2, fell: 0, t: ['HOUSE', 'JUST ADD FAMILY'], c: 0x9a5a48 }, dinner: { size: [13, 5, 240], front: 2, fell: 2, t: ['DINNER', 'READY IN 0 MINUTES'], c: 0x8a6a48 }, bed: { size: [11, 8, 255], front: 2, fell: 3, t: ['BED', 'SLEEPS 1'], c: 0x8c2a30 },
  birthday: { size: [9, 8, 255], front: 2, fell: 0, t: ['BIRTHDAY', 'BEST BEFORE: TODAY'], c: 0xc98a9a }, tv: { size: [9, 9, 300], front: 2, fell: 2, t: ['TELEVISION', 'BATTERIES INCLUDED'], c: 0x3d5a80 }, swings: { size: [11, 9, 330], front: 2, fell: 0, t: ['PLAYGROUND', 'AGES 4 TO 4'], c: 0x4f9f8c },
  car: { size: [11, 10, 330], front: 2, fell: 0, t: ['CAR', 'ROAD SOLD SEPARATELY'], c: 0x2f3a5a }, desk: { size: [13, 12, 270], front: 2, fell: 0, t: ['OFFICE', 'SERVING SUGGESTION'], c: 0x7f8c99 }, garden: { size: [11, 11, 330], front: 2, fell: 2, t: ['GARDEN', 'KEEP OUT OF THE SUN'], c: 0x5f8a3f },
  school: { size: [12, 13, 300], front: 2, fell: 0, t: ['SCHOOL', '30 PORTIONS'], c: 0xc2a24a }, window: { size: [12, 11, 330], front: 2, fell: 0, t: ['SHOP WINDOW', 'NOTHING INSIDE'], c: 0xc07f8a }, booth: { size: [13, 12, 285], front: 2, fell: 0, t: ['TICKET BOOTH', 'PAY BEFORE OPENING'], c: 0xc79a2a },
  elephant: { size: [12, 10, 330], front: 2, fell: 0, t: ['ELEPHANT', 'FAMILY SIZE'], c: 0x5a6f8f }, parts: { size: [11, 10, 270], front: 2, fell: 3, t: ['FURNITURE', 'MAY CONTAIN HANDS'], c: 0x7a4a34 }, board: { size: [13, 8, 300], front: 2, fell: 0, t: ['BOARD MEETING', 'NO ADDED DECISIONS'], c: 0x6a4030 },
};
