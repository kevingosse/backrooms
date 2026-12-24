/**
 * What somebody has written on drawings of rooms, to remember what still has to be done, and the hand they wrote it with.
 * The letters are made of strokes and not of a typeface, so that it is the same hand on every computer, and it can write anything.
 */
/** wall, floor, door, thing, light, up (on the ceiling), somebody, size: what it is written next to */
export const WORDS = {
  wall: ['WALL', 'WALL AGAIN', 'SAME WALL', 'MORE OF THIS', 'YELLOW', 'COLOUR LATER', 'NO WINDOW', 'WINDOW?', 'TOO LONG', 'NOT LIKE THIS', 'LIKE THE OTHER ONE', 'WHAT IS BEHIND IT', 'KEEP EMPTY', 'NOBODY LOOKS HERE', 'ASK AGAIN', 'WHO LIVES HERE', 'FROM MEMORY', 'ENOUGH WALLS', 'ALREADY USED', 'CORNER, THEN MORE', 'IT WAS WARMER', 'DO THIS ONE LAST'],
  floor: ['FLOOR', 'GOES ON', 'COMES IN HERE', 'STOPS HERE', 'LOOKS UP', 'TURNS ROUND', 'NOT YET', 'STANDS HERE A WHILE', 'READS THIS'],
  door: ['DOOR', 'DOOR?', 'TO THE SAME ROOM', 'WHERE TO', 'OPENS IF ASKED', 'NO DOOR', 'ONLY OUT'],
  thing: ['CHAIR', 'HOW MANY LEGS', 'ONE TOO MANY', 'WHAT IS IT FOR', 'THING', 'SITS HERE', 'SOFT OR HARD', 'SOMETHING LOW'],
  light: ['LIGHT', 'HUMS', 'FROM WHERE?'],
  up: ['NOTHING UP HERE', 'HIGHER?', 'SKY OR NOT', 'WHY LOOK'],
  somebody: ['SOMEBODY', 'NO FACE YET', 'TOO TALL?', 'STANDS HERE', 'ARMS TOO LONG'],
  size: ['2.70', '4.80', '4.80?', '9.60', 'LONGER', '12 OR 13'],
} as const;
export type Topic = keyof typeof WORDS;
/** what is written along a corridor that repeats */
export const REMARKS = ['MORE OF THIS', 'WALL AGAIN', 'SAME WALL', 'TOO LONG', 'ENOUGH WALLS', 'LONGER', 'DOOR?', 'NO DOOR', 'TO THE SAME ROOM', 'NOBODY LOOKS HERE'];

/** what is written the wrong way round. There is somebody for whom that is the right one */
export const OTHERWISE = ['NOW YOU CAN READ THIS', 'THIS IS THE OTHER SIDE', 'IT HAS GONE OUT FOR YOU', 'IT IS BETTER AT BEING YOU', 'NOBODY HAS NOTICED YET', 'WHICH HAND IS THAT', 'THEY ARE TALKING TO IT NOW', 'COME BACK THE WAY YOU WENT', 'DO NOT WAVE', 'SAME FROM HERE', 'IT REMEMBERS YOUR ROOM'];

/** strokes on a lattice of 4 by 6, two digits per point. A tilde: round */
const HAND: Record<string, string> = {
  A: '002640 1232', B: '00062635342303 2342412000', C: '~4536160501103041', D: '000626444220 2000', E: '46060040 0333', F: '460600 0333', G: '~4536160501103041 414323', H: '0600 4640 0343', I: '2620', J: '36312010 1001', K: '0600 460340', L: '060040', M: '0006234640', N: '00064046', O: '~160501103041453616', P: '0006364544 443303', Q: '~160501103041453616 2240', R: '0006364544 443303 2340', S: '~453616051433414230 1001', T: '0646 2620', U: '~060110304146', V: '062046', W: '0610243046', X: '0640 0046', Y: '0623 4600', Z: '06460040',
  0: '~160501103041453616', 1: '152620', 2: '~05163645442200 0040', 3: '~0516364544332 233342413010', 4: '30360242', 5: '4606 0604 ~0434434230 1001', 6: '~36160401103041423304', 7: '064610', 8: '~1605143342413010010214334445 3616', 9: '~443313041636454230 3010', '?': '~0516364534 2422 2120', '!': '2622 2120', '.': '2120', ',': '2110', '-': '1333', "'": '2624', '/': '0046', '(': '~36241230', ')': '~16243210', ':': '2423 2120',
};
/** the strokes of a letter as points, x to the right 0..4, y up 0..6 */
export function strokes(c: string): { round: boolean; pts: [number, number][] }[] {
  const s = HAND[c]; if (!s) return []; let round = false; return s.split(' ').map((q) => { if (q[0] === '~') { round = true; q = q.slice(1); } const pts: [number, number][] = []; for (let i = 0; i + 1 < q.length; i += 2) pts.push([+q[i], +q[i + 1]]); return { round, pts }; });
}

/** the sheet everything is on, in pixels: every letter in three versions, then somebody, then a straight line. up: how high a letter is */
export const WORDS_W = 1024, WORDS_H = 1024, GW = 48, GH = 66, UP = 42, WAYS = 3;
export interface Box { x: number; y: number; w: number; h: number }
export const LETTERS = Object.keys(HAND), ROWLEN = Math.floor(WORDS_W / GW);
export const letterBox = (c: string, way: number): Box | null => { const i = LETTERS.indexOf(c); if (i < 0) return null; const n = i * WAYS + way; return { x: (n % ROWLEN) * GW, y: Math.floor(n / ROWLEN) * GH, w: GW, h: GH }; };
export const FIGURE: Box = { x: 8, y: WORDS_H - 520, w: 230, h: 512 }, LINE: Box = { x: 260, y: WORDS_H - 40, w: 740, h: 24 };
/** how far it is from the middle of one letter to the middle of the next, in heights of a letter */
const wide = (c: string): number => (c === ' ' ? 0.52 : 'I1.,!:\''.includes(c) ? 0.4 : c === 'M' || c === 'W' ? 0.86 : 0.74);
export function spread(t: string): { at: number[]; w: number } { const at: number[] = []; let x = 0; for (const c of t) { const w = wide(c); at.push(x + w / 2); x += w; } return { at, w: x }; }
