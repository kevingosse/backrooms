/**
 * What has been collected about them. Whoever did that has never met one. They have the things, and they have looked at them for a long
 * time, and most of what is written underneath is not even wrong.
 */
import type { PropParams } from './registry.ts';

export interface Exhibit {
  /** the thing itself, or nothing */ t: string; p?: PropParams;
  /** on a column, on something low that one could stand on, or on the floor with a rope around it */ on: 'column' | 'low' | 'rope';
  /** how far it reaches from where it stands (m): most things begin at the wall behind them */ d?: number;
  /** how much room it takes, across and from front to back (m) */ w?: number; l?: number;
  /** there is another one opposite, or back to back */ twice?: 'facing' | 'back';
  text: string;
}
/** no more than thirty, so that the list can count which of them have been seen */
export const EXHIBITS: readonly Exhibit[] = [
  { t: 'dog', on: 'low', w: 1.5, text: 'DOG|AS IT WAS|DESCRIBED TO US' },
  { t: 'chair', p: { c: 0xb0573a }, on: 'low', text: 'CHAIR|HOLDS ONE OF THEM|UNTIL IT HAS TO GO' },
  { t: 'phone', on: 'column', text: 'TELEPHONE|OTHERS LIVE IN IT' },
  { t: 'door', p: { c: 0xb99a6e }, on: 'low', w: 1.2, twice: 'back', text: 'DOOR|KEEPS TWO ROOMS|APART. NOT KNOWN|WHICH.' },
  { t: 'bed', p: { w: 1, c: 0x7d3b34 }, on: 'rope', d: 2, w: 2, l: 2.9, text: 'BED|EVERY NIGHT|THEY PRACTISE' },
  { t: 'toilet', p: { lid: 1 }, on: 'low', d: 0.66, text: 'WHITE CHAIR|ALWAYS IN A ROOM|BY ITSELF' },
  { t: 'floorlamp', p: { on: 1, i: 9 }, on: 'low', w: 0.9, text: 'LAMP|PUTS THE DARK|SOMEWHERE ELSE' },
  { t: 'car', p: { on: 0, n: 4, c: 0x8a3b32 }, on: 'rope', w: 3, l: 5, text: 'CAR|A SMALL ROOM.|IT LEAVES.' },
  { t: 'gnome', on: 'column', text: 'MAN|ACTUAL SIZE' },
  { t: 'mug', on: 'column', text: 'CUP|STILL WARM.|IT IS ALWAYS|STILL WARM.' },
  { t: 'suitcase', p: { k: 0, c: 0x2f4a63, h: 0.64, up: 0 }, on: 'low', w: 0.9, text: 'SUITCASE|A PIECE OF HOME,|FOR WHERE|THERE IS NONE' },
  { t: 'balloon', p: { up: 1, l: 1, c: 0xc8473a }, on: 'column', text: 'BREATH|NOT KNOWN WHOSE' },
  { t: 'passer', on: 'low', text: 'PERSON|SIMPLIFIED' },
  { t: 'wetfloor', on: 'low', w: 0.8, text: 'WARNING|IT DOES NOT SAY|OF WHAT' },
  { t: 'cake', p: { n: 7, on: 1 }, on: 'column', w: 0.6, text: 'SMALL FIRE|THEY SING UNTIL|IT GOES OUT' },
  { t: 'crt', p: { k: 0, s: 0.5 }, on: 'column', d: 0.44, w: 0.6, text: 'WINDOW|TO WHERE IT SNOWS' },
  { t: 'tub', on: 'low', d: 0.74, w: 1.9, l: 1.1, text: 'BOAT|DID NOT GET FAR' },
  { t: 'lolly', p: { h: 3 }, on: 'rope', w: 2.2, l: 2.2, text: 'TREE|WE HAVE NOT TOLD IT|THAT IT IS INDOORS' },
  { t: 'fridge', on: 'low', d: 0.66, text: 'COLD CUPBOARD|IT IS DARK IN THERE.|WE HAVE ASKED.' },
  { t: 'stepladder', on: 'low', w: 1.2, text: 'STAIRS|FOR ONE PERSON.|THEY LEAD TO HERE.' },
  { t: 'globe', on: 'column', text: 'EVERYBODY|LIVES ON THIS.|NOT KNOWN WHO|IS HOLDING IT.' },
  { t: 'swings', on: 'rope', w: 3.4, l: 2.6, text: 'SWINGS|WERE MOVING|WHEN WE CAME IN' },
  { t: 'stopsign', on: 'low', w: 0.8, text: 'STOP|THEY DID' },
  { t: 'ball', p: { r: 0.13 }, on: 'column', text: 'BALL|WANTS TO BE|OVER THERE' },
  { t: '', on: 'column', text: 'SILENCE|PLEASE DO NOT TOUCH' },
  { t: 'chair', p: { wood: 1, c: 0x7a5434 }, on: 'low', w: 1.7, l: 2.3, twice: 'facing', text: 'CONVERSATION|(RECONSTRUCTION)' },
  { t: 'radiator', p: { w: 1 }, on: 'low', d: 0.17, w: 1.3, l: 0.8, text: 'RIBS|OF SOMETHING THAT|KEPT THEM WARM' },
  { t: 'keyboard', on: 'column', w: 0.6, text: 'TEETH|TOWARDS THE END|THEY SPOKE ONLY|WITH THESE' },
  { t: 'mailbox', on: 'low', w: 0.8, text: 'MOUTH|EATS PAPER.|IS NOT ILL.' },
  { t: 'hydrant', on: 'low', w: 0.8, text: 'DOG|SECOND ATTEMPT' },
  // the last one is not counted: it is whoever stands on it
  { t: '', on: 'low', w: 1.1, text: 'VISITOR|LIVES WHERE IT IS PUT|PLEASE STAND HERE' },
];
export const VISITOR = EXHIBITS.length - 1;
/** how high they stand (m). A step is less than 34 cm */
export const HIGH = { column: 1, low: 0.3, rope: 0 } as const;
/** pictures of where they have been: 0 is the longest ago, 11 was just now. 12 to 14 are from the last time, 15 is now */
export const NOW = 15, EARLIER = 12, /** the latest one there is, the one before it, and so on, up to 19 */ LATEST = 16;
