/**
 * Layout of the sign / paper / picture atlas. Shared by the workers (which need UVs) and the main thread
 * (which paints it, see render/atlas.ts). Also home to all the writing in the game.
 */
export const AW = 2048, AH = 8192;

export interface NoteText { t: string; b: string[]; s?: string }
/** What somebody was told about things. Nobody here has seen any of them. */
export const NOTES: NoteText[] = [
  { t: 'DOG', b: ['Four legs, one at each corner.', 'A face at the front. The front is where the face is.', 'It is covered. It is glad.', 'When you leave, it waits.', 'When you come back it is the same dog.'], s: 'CLOSER' },
  { t: 'CHAIR', b: ['A small floor, raised up, for one person.', 'It has a wall on one side only.', 'They are kept in groups and they look at something.'], s: 'AGAIN' },
  { t: 'DOOR', b: ['A part of the wall that changes its mind.', 'It has a handle, for the hand.', 'There is another side.', '(ask: is there always another side)'] },
  { t: 'WINDOW', b: ['A picture of outside, lit from behind.', 'People stand in front of it.', 'We were not told what they are waiting for.'], s: 'NO' },
  { t: 'STAIRS', b: ['Floors that are too small, in a pile.', 'They go up.', 'The same ones go down.', 'They should arrive.'], s: 'AGAIN' },
  { t: 'SWIMMING POOL', b: ['A room in the floor of another room.', 'It is blue. You take off your shoes.', 'There is a ladder so that it can be left.'], s: 'CLOSER' },
  { t: 'HOUSE', b: ['A room seen from the wrong side.', 'It has a triangle.', 'The lights are on because somebody is about to come home.'], s: 'CLOSER' },
  { t: 'BIRTHDAY', b: ['Once a year there is fire on the food.', 'Everybody sings at one person.', 'The round things want to go up.', 'Afterwards you are a different number.'] },
  { t: 'STREET LAMP', b: ['A small sun for one person.', 'It stands by itself.', 'It is on when nobody is there.', '(how do they know)'] },
  { t: 'BED', b: ['Where they are kept at night.', 'As long as a person.', 'There is something soft at the end with the head.'], s: 'TOO LONG' },
  { t: 'MIRROR', b: ['The same room again, with you in it.', 'Check that you are in it.'] },
  { t: 'TELEVISION', b: ['A window into another room.', 'The other room does not look back.'], s: 'AGAIN' },
  { t: 'CLOCK', b: ['It has hands. It has no arms.', 'It points at a number until the number is over.'], s: 'CLOSER' },
  { t: 'PERSON', b: ['Upright. Usually one at a time.', 'Goes from room to room.', 'Looks at the walls.', 'If you meet one, do not correct it.'] },
  { t: 'CORRIDOR', b: ['A room that is only on the way.', 'It ends.', '(ask again)'], s: 'NO' },
  { t: 'EXIT', b: ['A green word over a door.', 'The word is the important part.'], s: 'DONE' },
  { t: 'CARPET', b: ['Grass for inside.', 'It is cut once, before it grows.'], s: 'DONE' },
  { t: 'OFFICE', b: ['Many small rooms without ceilings.', 'One person in each.', 'They face away from each other on purpose.'] },
  { t: 'WAITING ROOM', b: ['Chairs, and a number.', 'The number is never yours.'], s: 'CLOSER' },
  { t: 'CAR', b: ['A small room that goes.', 'Everyone inside faces the same way.', 'It has eyes at the front. They are on.'], s: 'AGAIN' },
  { t: 'HOME', b: ['The one you know without looking.', '', '(we cannot get this one right)'] },
  { t: 'ROOM', b: ['Four walls, if you count them once.'], s: 'DONE' },
  { t: 'DINNER', b: ['A long floor for plates.', 'Everybody sits along it and faces everybody.', 'There is one chair more than there are people.'] },
  { t: 'THIS ROOM', b: ['Correct.', 'No changes.'], s: 'CHANGED' },
  { t: 'SHOP', b: ['A room with a price.', 'You may look at everything.', 'Somebody asks if you are looking for something.', '(we are)'], s: 'CLOSER' },
  { t: 'SHOP WINDOW', b: ['People who have been told to stand still.', 'They wear the clothes so that you do not have to.', 'They look past you. Not at you.'], s: 'AGAIN' },
  { t: 'CAR PARK', b: ['A field of lines.', 'Between two lines there is room for one car.', 'You must remember the number.', 'It is the only way back.'] },
  { t: 'SCHOOL', b: ['Small tables in rows. All of them look at one wall.', 'What is on the wall is true.', 'A bell says when it stops being true.'], s: 'AGAIN' },
  { t: 'ESCALATOR', b: ['Stairs that go by themselves.', 'At the top the steps go in under the floor.', 'We do not know how they get out again.'], s: 'CLOSER' },
  { t: 'SUN', b: ['A lamp that nobody can switch off.', 'It is in all the windows at once.', 'It moves when you do not look.'], s: 'NO' },
  { t: 'BUS STOP', b: ['A small room with one side missing.', 'You stand in it and look to the left.', 'We were not told what comes.'], s: 'AGAIN' },
  { t: 'STREET', b: ['A corridor without its ceiling.', 'Houses stand on both sides and look at each other.', 'Everybody knows which one is theirs.', '(how)'], s: 'CLOSER' },
  { t: 'SKY', b: ['A ceiling, but nobody has found the lamps.', 'It is blue, with something white on it.', 'The white moves. We have drawn it where it was.'], s: 'DONE' },
  { t: 'NEIGHBOUR', b: ['A person who lives behind a fence.', 'There is only the upper half.', 'It says that it is warm today.'], s: 'TOO TALL' },
  { t: 'MAILBOX', b: ['A very small house on a stick.', 'Somebody looks inside once a day.', 'It is for somebody else.'] },
  { t: 'MOON', b: ['A lamp for when it is dark. It belongs to nobody.', 'It is round, but not always.', 'Somebody has been there and came back.'], s: 'TOO LOW' },
  { t: 'NIGHT', b: ['The same, with the light off.', 'It happens to everybody at once.', 'They go inside and wait until it is over.'], s: 'NO' },
  { t: 'SPIRAL STAIRS', b: ['Stairs that turn away from you.', 'You see the ones you were on from below.', 'They go through the ceiling.', 'We have not agreed what they come out of.'], s: 'AGAIN' },
  { t: 'AIRPORT', b: ['A large room where everybody waits.', 'They take off their shoes and show what is in their bags.', 'Then they go through a door and are somewhere else.', '(we have doors like that)'], s: 'CLOSER' },
  { t: 'AEROPLANE', b: ['A corridor with wings.', 'The windows are small so that nobody sees how high it is.', 'It is louder than other corridors.', 'It sleeps outside, next to the building.'], s: 'OUTSIDE' },
  { t: 'SUITCASE', b: ['A very small room with a handle.', 'It follows a person.', 'If there is no person, do not touch it.', 'Somebody will come.'], s: 'NO' },
  { t: 'METRO', b: ['Corridors under the ground.', 'They are all the same one.', 'You go down, wait, and come up somewhere else.', '(nobody has seen how)'], s: 'CLOSER' },
  { t: 'TRAIN', b: ['A corridor that goes.', 'You stand still in it and hold on to a pole.', 'It is dark outside so that nobody sees where it is.', 'The doors decide.'], s: 'AGAIN' },
  { t: 'PLATFORM', b: ['A floor that stops.', 'There is a line. You stay behind it.', 'Everybody looks at the place where the floor is missing.'], s: 'TOO SHORT' },
  { t: 'CINEMA', b: ['A dark room with too many chairs.', 'Everybody looks at the same wall.', 'The wall is a window, but only from one side.', 'Nobody says anything to the person next to them.'], s: 'CLOSER' },
  { t: 'FILM', b: ['Very many pictures of the same room, one after the other.', 'In each of them something is a little different.', 'If that is done quickly enough, nobody sees it.'], s: 'AGAIN' },
  { t: 'AUDIENCE', b: ['People who have been put in rows.', 'They all face the light.', 'At the end they hit their hands together until it stops.'], s: 'NO' },
];
export const NOTE_W = 320, NOTE_H = 416;

type R = [number, number, number, number]; // x y w h in pixels
const rects = new Map<string, R>();
const todo: [string, number, number][] = NOTES.map((_, i) => ['note' + i, NOTE_W, NOTE_H]);
const put = (n: string, w: number, h: number): void => { todo.push([n, w, h]); };
export const PICTURES = 10, CLOCKS = 5, EXITS = 6, DRAWINGS = 5, SIGNS = ['nodive', 'wait', 'pull', 'deep', 'staff', 'noexit', 'thisway', 'floor'] as const;
for (let i = 0; i < PICTURES; i++) put('pic' + i, 256, 192);
for (let i = 0; i < CLOCKS; i++) put('clock' + i, 160, 160);
for (let i = 0; i < DRAWINGS; i++) put('kid' + i, 224, 176);
for (let i = 0; i < EXITS; i++) put('exit' + i, 192, 80);
for (const s of SIGNS) put('sign_' + s, 192, 128);
for (let i = 0; i < 12; i++) put('num' + i, 96, 48);
put('placard', 256, 160); put('eyechart', 144, 224); put('banner', 640, 96); put('serving', 256, 112); put('tally', 224, 96); put('arrow', 128, 64);
for (let i = 1; i <= 6; i++) put('draft' + i, 256, 64);
put('stain0', 192, 192); put('stain1', 192, 192); put('keys', 256, 96); put('label', 128, 96); put('vend', 256, 416); put('hop', 128, 384); put('map', 288, 208); put('plate', 128, 48);
put('clockhour', 24, 96);
/** names of shops, places in a car park, and what was left on the blackboard */
export const SHOPS = 12, PARKS = 12, CHALKS = 4, BUSES = 4, GATES = 7, BOARDS = 3;
for (let i = 0; i < SHOPS; i++) put('shop' + i, 320, 80);
for (let i = 0; i < PARKS; i++) put('park' + i, 96, 96);
for (let i = 0; i < CHALKS; i++) put('chalk' + i, 960, 352);
for (let i = 0; i < BUSES; i++) put('bus' + i, 200, 200);
put('busflag', 128, 128); put('moon', 256, 256);
for (let i = 0; i < GATES; i++) put('gate' + i, 480, 96); for (let i = 0; i < BOARDS; i++) put('board' + i, 640, 384); put('livery', 640, 96); put('tag', 64, 128);
put('mallmap', 256, 292); put('farrow', 96, 240); put('farrow2', 96, 240); put('ticket', 144, 96); put('worldmap', 336, 208); put('timetable', 160, 208); put('alphabet', 800, 56);
/** what hangs in stations: what is for sale, where one is, where one could go, and what is missing between the train and the floor */
export const ADS = 6, STATIONS = 3, WAYS = 7;
for (let i = 0; i < ADS; i++) put('ad' + i, 480, 304); for (let i = 0; i < STATIONS; i++) put('stn' + i, 448, 112); for (let i = 0; i < WAYS; i++) put('way' + i, 480, 96); for (let i = 0; i < 2; i++) { put('gap' + i, 512, 56); put('dest' + i, 256, 48); put('next' + i, 384, 128); }
/** what is on, what it is called, who made it, and what there is to eat */
export const BILLS = 7, ARCS = 4;
for (let i = 0; i < BILLS; i++) put('bill' + i, 232, 348); for (let i = 0; i < 2; i++) { put('credits' + i, 320, 416); put('standee' + i, 208, 416); put('marq' + i, 640, 96); } for (let i = 0; i < ARCS; i++) { put('arc' + i, 176, 208); put('arcm' + i, 224, 64); }
put('count', 640, 128); put('cmenu', 480, 208); put('four', 160, 160); put('stub', 144, 80);
put('linemap', 1280, 128); put('fare', 160, 128); put('photos', 96, 304);
// the tallest first, then there is next to nothing left over
todo.sort((a, b) => b[2] - a[2] || b[1] - a[1]); let sx = 8, sy = 8, sh = 0; const rest: { x: number; y: number; h: number }[] = [];
for (const [n, w, h] of todo) {
  const q = rest.filter((e) => e.h >= h && e.x + w + 8 <= AW).sort((a, b) => a.h - b.h)[0]; if (q) { rects.set(n, [q.x, q.y, w, h]); q.x += w + 8; continue; } // what was too short for the end of a row above
  if (sx + w + 8 > AW) { rest.push({ x: sx, y: sy, h: sh }); sx = 8; sy += sh + 8; sh = 0; } rects.set(n, [sx, sy, w, h]); sx += w + 8; if (h > sh) sh = h;
}
export const atlasH = sy + sh + 8; if (atlasH > AH) throw new Error('too many pictures: ' + atlasH);

export function rectOf(n: string): R { const r = rects.get(n); if (!r) throw new Error('atlas: ' + n); return r; }
/** [u0, vBottom, u1, vTop] ready for MB.quad on something seen from the front */
export function uvOf(n: string): [number, number, number, number] { const r = rectOf(n); return [(r[0] + 0.5) / AW, (r[1] + r[3] - 0.5) / AH, (r[0] + r[2] - 0.5) / AW, (r[1] + 0.5) / AH]; }
export const atlasNames = (): string[] => [...rects.keys()];
