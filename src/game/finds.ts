/**
 * Everything there is to find, and what of it has been found. It only watches: a few times a second it asks whether
 * something on the list is in front of the player right now. Kept between visits when that is allowed.
 *
 * Nothing is noted at the moment somebody is moved. That would give it away.
 */
import { wrapPi } from '../core/math.ts';
import { ATTRACTORS, ATTRACTOR_IDS } from '../gen/attractors.ts';
import { AIRPORT, BIOMES, CINEMA, CLINIC, HOME, HOTEL, LOBBY, MALL, METRO, NIGHT, OFFICE, PARKING, POOLS, SCHOOL, STREET, STUDIO, MUSEUM, UTILITY, WEATHER, STORAGE } from '../gen/biomes.ts';
import { NOW, VISITOR } from '../gen/museum.ts';
import { SCENES } from '../gen/decor_snow.ts';
import { SOUNDS } from '../gen/decor_store.ts';
import { SCENES_KEPT } from '../gen/store.ts';
import { TRIED } from '../gen/decor_weather.ts';
import { MODELS, callHall, isSoaked } from '../gen/halls.ts';
import { isRight } from '../gen/registry.ts';
import { NOTES } from '../world/atlas.ts';
import { M } from '../world/mats.ts';
import { CELL, PropInst, Sheet, floorAt } from '../world/sheet.ts';
import { REELS, reel } from '../world/film.ts';
import { ELEPHANT } from './names.ts';
import { inShaft } from '../world/spiral.ts';
import { TOLD } from '../gen/told.ts';
import type { Director } from './director.ts';
import { MOVED } from './prints.ts';
import { PULLS } from './pulls.ts';
import type { Game, SwapRecord } from './game.ts';

/** a line on the list. of: how many versions of it there are */
export interface Find { id: string; name: string; of?: number; /** there is no line for it for most of the year */ season?: boolean }
export interface Group { id: string; name: string; /** the area it stands for, -1 for none */ area: number; /** close together, there are many of them */ small?: boolean; finds: Find[] }
export interface Line { name: string | null; got: number; of: number }
export interface Section { name: string | null; small: boolean; done: number; lines: Line[] }

const AREAS: Record<number, string> = { [LOBBY]: 'Lobby', [OFFICE]: 'Offices', [POOLS]: 'Baths', [HOTEL]: 'Hotel', [UTILITY]: 'Underneath', [CLINIC]: 'Clinic', [HOME]: 'Homes', [MALL]: 'Shopping mall', [PARKING]: 'Car park', [SCHOOL]: 'School', [STREET]: 'Street', [NIGHT]: 'Night', [AIRPORT]: 'Airport', [METRO]: 'Metro', [CINEMA]: 'Cinema', [STUDIO]: 'Backstage', [MUSEUM]: 'Museum', [WEATHER]: 'Weather', [STORAGE]: 'Storage' };
/** landmarks, as they are called on the list */
const PLACES: Record<string, string> = {
  dog: 'the dog', house: 'the house', stairs: 'the stairs', garden: 'the grass', desk: 'the desk', pool: 'the swimming pool', bed: 'the bed', doors: 'the doors', mirror: 'the mirror', car: 'the car', lamp: 'the street lamp', tv: 'the televisions', waiting: 'the waiting room',
  spiral: 'the round stairs', dinner: 'the dinner', birthday: 'the birthday', swings: 'the playground', window: 'the shop window', booth: 'the barrier', school: 'the classroom', stop: 'the bus stop', moon: 'the moon', plane: 'the aeroplane', train: 'the train', film: 'the audience', plan: 'the home, as they remember it', model: 'this room, on a table', habitat: 'an evening at home', cloud: 'a cloud', stored: 'where there is room for one more', elephant: ELEPHANT, parts: 'the living room', paint: 'the picture', control: 'where all of this is watched from', below: 'the people downstairs', laundry: 'the launderette', yard: 'the rooms opposite', board: 'where all of it is decided', rest: 'where things go when they are tired', dance: 'a ball', living: 'a living room', mush: 'as much room as it says', tea: 'a room of tea', hole: 'a hole, with a room around it',
};
/** halls by what they are filled with, and how that is called */
const HALLS: Record<number, [string, string][]> = {
  [LOBBY]: [['bare', 'a hall with nothing in it'], ['posts', 'a hall full of pillars'], ['baffles', 'walls that lead nowhere'], ['crosses', 'corners without rooms'], ['soaked', 'the carpet has always been moist']],
  [OFFICE]: [['cubicles', 'a desk for everybody'], ['desks', 'desks, all facing the same way'], ['soaked', 'it has got as far as the office'], ['sense', 'working late']],
  [POOLS]: [['sea', 'a pool as large as its room'], ['flood', 'water from wall to wall'], ['tanks', 'a pool each'], ['lanes', 'lanes'], ['wade', 'up to the ankles'], ['rings', 'one round hole behind the other'], ['walk', 'a way between the pools'], ['beach', 'the sea, up to the wall']],
  [HOTEL]: [['banquet', 'a wedding, before or after'], ['bare', 'a ballroom'], ['soaked', 'the party was called off']],
  [UTILITY]: [['cistern', 'black water'], ['store', 'what has been put away'], ['bare', 'what has not been put anywhere'], ['soaked', 'somebody ought to call somebody'], ['sense', 'light only where it is needed']],
  [CLINIC]: [['ward', 'forty beds, all made'], ['seats', 'nobody has been called yet'], ['soaked', 'please take off your shoes']],
  [HOME]: [['bare', 'a living room for giants'], ['dorm', 'everybody\'s bedroom'], ['soaked', 'somebody has left the bath running']],
  [MALL]: [['atrium', 'daylight'], ['aisles', 'everything has been sold'], ['arcade', 'a street of shops'], ['court', 'please clear your table'], ['soaked', 'everything must go, because of the water'], ['sense', 'after closing time']],
  [PARKING]: [['bays', 'room for every car'], ['deck', 'a level nobody needed'], ['soaked', 'no parking below the line'], ['sense', 'a level where nobody has been all day']],
  [SCHOOL]: [['exam', 'you may turn over your papers'], ['lockers', 'a corridor of lockers'], ['gym', 'four games on one floor'], ['stacks', 'the library'], ['soaked', 'swimming lessons'], ['sense', 'after the last lesson']],
  [STREET]: [['street', 'a street'], ['lawn', 'a lawn'], ['plots', 'gardens, one after another'], ['square', 'a square']],
  [NIGHT]: [['street', 'the same street, later'], ['lawn', 'a lawn in the dark'], ['plots', 'gardens with the lights on'], ['square', 'a square, and nobody']],
  [AIRPORT]: [['gates', 'everybody is early'], ['belts', 'a floor that goes without you'], ['checkin', 'ten desks and one queue'], ['claim', 'nothing has arrived'], ['runway', 'lights, for somebody above'], ['soaked', 'delayed, because of the weather']],
  [METRO]: [['platform', 'a floor that stops'], ['tunnel', 'where the trains would come from'], ['tickets', 'the gates are open'], ['depot', 'trains, when nobody needs them'], ['soaked', 'this service has been replaced by boats']],
  [CINEMA]: [['screen', 'it has already begun'], ['stalls', 'the same film, from both sides'], ['foyer', 'something to eat, first'], ['games', 'one more go'], ['soaked', 'a film about the sea']],
  [STUDIO]: [['stage', 'it was built as far as you looked'], ['takes', 'the same room, until it is right'], ['stock', 'some more of everything'], ['soaked', 'somebody asked for water'], ['sense', 'lights out, please']],
  [MUSEUM]: [['gallery', 'pictures of where you have been'], ['collection', 'everything they know about us'], ['soaked', 'please do not touch. It is wet'], ['sense', 'please do not wake the collection']],
  [WEATHER]: [['rain', 'it has been raining for a while'], ['sun', 'half a sun is enough'], ['snow', 'only the snow has stayed']],
  [STORAGE]: [['rows', 'row after row'], ['sense', 'they keep it dark in there']],
};
/** the largest rooms of all */
const ENDLESS: Record<number, string> = { [LOBBY]: 'yellow, without an end', [OFFICE]: 'every desk there is', [POOLS]: 'water, without a shore', [HOTEL]: 'guests are still expected', [UTILITY]: 'what everything stands on', [CLINIC]: 'beds, as far as one can see', [HOME]: 'one home for all', [MALL]: 'all the shops there are', [PARKING]: 'all the spaces there are', [SCHOOL]: 'school does not end', [STREET]: 'the whole neighbourhood', [NIGHT]: 'nobody has found the edge of it', [AIRPORT]: 'gates A1 to A1', [METRO]: 'the next platform, and the next', [CINEMA]: 'every seat in the house', [STUDIO]: 'they have not got it right yet', [MUSEUM]: 'it is open all night', [WEATHER]: 'it is raining everywhere', [STORAGE]: 'nothing is ever thrown away' };

interface Spot { id: string; x: number; y: number; z: number; /** no further away than this (m) */ near: number; /** seconds of looking at it */ sec: number; bit?: number; now?: (time: number) => number; cells: number[]; yet?: (G: Game) => boolean }
type Rule = { id: string; name: string; group: string; type: string; near: number; sec?: number; of?: number; bit?: (p: PropInst) => number; /** which version of it that is right now */ now?: (time: number) => number; when?: (p: PropInst, s: Sheet, biome: number) => boolean; /** the same, but it may be different every time one looks */ yet?: (p: PropInst, G: Game) => boolean };
const num = (p: PropInst, k: string, d = 0): number => (typeof p.p[k] === 'number' ? (p.p[k] as number) : d), area = (b: number) => (_p: PropInst, _s: Sheet, biome: number): boolean => biome === b;
/** things that count wherever they stand */
/** how close they have to be to see what is wrong with it (m) */
const REACH: Record<string, number> = { seahorse: 8, mermaid: 7, lighthouse: 9, bottle: 6.5, sword: 5.5, shell: 3.6, faced: 5.5, bike: 5, piano: 3.4, chess: 2.8, die: 4.2, laid: 4, signal: 9, days: 3.4, fire: 8, eyes: 4.2, ears: 3.6, xmas: 8, snow: 7, policeman: 5, zebra: 6.5, manhole: 4.5, fork: 8, palm: 5, coat: 5, books: 2.8, computer: 3, people: 3.6, winter: 4.4, fan: 4.5, rain: 5.5, taps: 3.2, flowers: 4.2, cat: 3.4, grand: 5.5, claus: 5, socks: 4, gift: 3, bulbs: 4, arms: 6, mare: 6.5, horse: 6.5, time: 4.2, catseyes: 5.5, pool: 5, cone: 4.5, turn: 4.5, river: 5.5, iron: 5, potato: 3.2, egg: 6, shadow: 5.5, shower: 6, guitar: 4.5, needle: 4.5, bats: 5.5, watchdog: 5.5, pigeon: 4.5, mower: 6, vacuum: 5, mouse: 2.6, hotdog: 4, candles: 6.5, phones: 3.6, rail: 4.5, comb: 3.2, shoes: 3.4, family: 4.5, trunk: 5.5, houseplant: 4, spring: 5, sleepbag: 4.5, bunk: 5, sleepers: 5.5, paint: 5, boot: 7, fans: 5, stop: 7, steps: 5, golf: 6, football: 4.5, cheese: 3.6, posters: 6, socket: 2.6, nail: 3, bath: 4.5, spider: 4.2, hog: 5.5, wing: 5, crow: 5, pupil: 5, still: 3.4, kettle: 3, sheep: 6.5, carpool: 6.5, carousel: 8, sale: 6.5, jam: 4.5, tube: 6, front: 7, cloud: 4, cuckoo: 4.5, leak: 5, loud: 4.5 };
/** the opening that goes through all of them, and what they have made of it there (gen/deck.ts) */
const OPENINGS: Record<number, string> = {
  [LOBBY]: 'somebody has not hung up', [OFFICE]: 'they have an opening', [POOLS]: 'the deep end', [HOTEL]: 'one floor down, by the shortest way', [UTILITY]: 'whatever is plugged in down there', [CLINIC]: 'they were taken this far', [HOME]: 'it is on every evening', [MALL]: 'a nice place to sit',
  [PARKING]: 'it stopped in time', [SCHOOL]: 'a gap in the lesson', [STREET]: 'the dog has gone out', [NIGHT]: 'a light for whoever is further down', [AIRPORT]: 'now descending', [METRO]: 'mind the gap, on all four sides', [CINEMA]: 'the front row', [STUDIO]: 'a stunt, and where it began', [MUSEUM]: 'a hole, on loan',
  [WEATHER]: 'a deep low', [STORAGE]: 'something there was no box for',
};
/** the lift that does not stop, and how they wait for it there (gen/stops.ts) */
const BELTS: Record<number, string> = {
  [LOBBY]: 'somebody has been waiting for the right one', [OFFICE]: 'they queue for it sitting down', [POOLS]: 'on your marks', [HOTEL]: 'after you', [UTILITY]: 'out of order, and it has not been told', [CLINIC]: 'lying down they will not fit', [HOME]: 'there is nothing else on', [MALL]: 'you are here, for now',
  [PARKING]: 'it has been waiting with its lights on', [SCHOOL]: 'a lesson in waiting', [STREET]: 'it is never late', [NIGHT]: 'they have left a light on for it', [AIRPORT]: 'boarding never closes', [METRO]: 'mind the gap, it moves', [CINEMA]: 'it has been running for years', [STUDIO]: 'that was good, and once more', [MUSEUM]: 'please do touch',
  [WEATHER]: 'rising, later falling', [STORAGE]: 'stored while moving',
};
/** every kind of room there is has a ceiling, and most of them can be walked on (gen/upside.ts) */
const ABOVE: Record<number, string> = {
  [LOBBY]: 'watch your step, lamps', [OFFICE]: 'the whole office is up there, and nobody looks down', [POOLS]: 'a pool, and it keeps its water', [HOTEL]: 'the best carpet in the house, and it is overhead', [UTILITY]: 'what the pipes have been looking at', [CLINIC]: 'nobody has fallen out so far', [MALL]: 'everything is out of reach',
  [PARKING]: 'they have put the handbrake on', [SCHOOL]: 'no running on the ceiling', [STREET]: 'to walk on the sky', [NIGHT]: 'the night sky, on foot', [AIRPORT]: 'everything is about to land', [METRO]: 'overground, in a way', [CINEMA]: 'the balcony, without a balcony', [STUDIO]: 'a stunt without a rope', [MUSEUM]: 'everything in here is hung',
  [WEATHER]: 'the weather, from above', [STORAGE]: 'this side up',
};
/** the pool that is the same everywhere, and what it is in (gen/plunge.ts) */
const DIPPED: Record<number, string> = {
  [LOBBY]: 'a pool, and nobody has mentioned it', [OFFICE]: 'the company has a pool', [POOLS]: 'there is no shallow end', [HOTEL]: 'the pool is included', [UTILITY]: 'this has stopped being a leak', [CLINIC]: 'plenty of fluids', [HOME]: 'a pool with a house round it', [MALL]: 'bathing costumes are on another floor',
  [PARKING]: 'this level is full', [SCHOOL]: 'they have all forgotten their swimming things', [STREET]: 'a puddle that has been allowed to stay', [NIGHT]: 'somebody has left the pool on', [AIRPORT]: 'in the event of a landing on water', [METRO]: 'mind the step, and the twenty-seven after it', [CINEMA]: 'there is still one seat free, further down', [STUDIO]: 'the tank, for when it has to look deep', [MUSEUM]: 'mixed media, mostly water',
  [STORAGE]: 'keep dry',
};
/** where there are stairs into the next one, and what they have by them (gen/tiers.ts) */
const LANDINGS: Record<number, string> = {
  [LOBBY]: 'whichever floor you want, this is not it', [OFFICE]: 'promotion is up the stairs', [POOLS]: 'no diving from the balcony', [HOTEL]: 'breakfast is on one of the other floors', [UTILITY]: 'what the other floors stand on', [CLINIC]: 'they have been told to take the stairs', [HOME]: 'upstairs, and it is not the bedrooms',
  [MALL]: 'other departments are on other floors', [PARKING]: 'please remember your level, it is always this one', [SCHOOL]: 'no sliding down the banisters', [STREET]: 'a front garden, several floors up', [NIGHT]: 'it is night on this floor only', [AIRPORT]: 'departures are upstairs, if anywhere', [METRO]: 'way out, by way of everything else',
  [CINEMA]: 'the dress circle, all the way round', [STUDIO]: 'a house cut open, for the camera', [MUSEUM]: 'the exhibition goes on upstairs, as something else', [WEATHER]: 'it is meant to be nicer one floor down', [STORAGE]: 'they have started to stack the floors',
};
/** what is standing in the rain */
const LEFT_OUT = ['brolly', 'chair', 'bed', 'washing', 'plant', 'busstop', 'sofa'];
const THINGS: Rule[] = [
  { id: 'st-kept', name: 'there is a place for everything', group: 'a' + STORAGE, type: '', near: 0, of: SCENES_KEPT.length }, { id: 'st-behind', name: 'it says what is in there', group: 'a' + STORAGE, type: 'rolldoor', near: 1.7, sec: 2, of: SOUNDS.length, bit: (p) => SOUNDS.indexOf(String(p.p.in)), when: (p) => SOUNDS.includes(String(p.p.in)) },
  { id: 'st-voices', name: 'they stop talking when you come near', group: 'a' + STORAGE, type: 'rolldoor', near: 1.5, sec: 3, when: (p) => p.p.in === 'voices' }, { id: 'st-phone', name: 'somebody has answered it', group: 'a' + STORAGE, type: 'rolldoor', near: 1.4, sec: 3, when: (p) => p.p.in === 'phone' },
  { id: 'st-today', name: 'today has a door of its own', group: 'a' + STORAGE, type: '', near: 0 }, { id: 'st-not', name: 'it says which one it is not', group: 'a' + STORAGE, type: 'rolldoor', near: 5, sec: 0.8, when: (p) => String(p.p.t).startsWith('NOT ') },
  { id: 'st-top', name: 'somebody spends their evenings up there', group: 'a' + STORAGE, type: 'sofa', near: 11, sec: 1.2, when: (p, _s, b) => b === STORAGE && p.y > 2 }, { id: 'st-dog', name: 'it is allowed up there', group: 'a' + STORAGE, type: 'dog', near: 11, sec: 1.2, when: (p, _s, b) => b === STORAGE && p.y > 2 },
  { id: 'st-door', name: 'a door, on its way somewhere', group: 'a' + STORAGE, type: 'trolley', near: 4.5, sec: 0.8, when: (p) => p.p.k === 2 }, { id: 'st-box', name: 'everything has to go somewhere', group: 'a' + STORAGE, type: 'carton', near: 2.6, sec: 1, when: (p, _s, b) => b === STORAGE && !!p.p.t },
  { id: 'st-who', name: 'please do not wake', group: 'a' + STORAGE, type: 'veiled', near: 6, sec: 1.4, when: (p) => p.p.who === 1 }, { id: 'st-heap', name: 'it has been taken off', group: 'a' + STORAGE, type: 'heap', near: 5, sec: 1.2 },
  { id: 'st-in', name: 'you are in', group: 'a' + STORAGE, type: '', near: 0 }, { id: 'st-left', name: 'you have left, and it has been written down', group: 'a' + STORAGE, type: '', near: 0 },
  { id: 'in-water', name: 'something that should not be in the water', group: 'a' + POOLS, type: '*', near: 11, sec: 0.8, when: (p, s, b) => b === POOLS && ['chair', 'guardchair', 'floorlamp', 'door', 'bed', 'crt', 'wardrobe', 'lamppost', 'parasol', 'stopsign', 'plant'].includes(p.type) && s.wet[at(s, p.x, p.z)] > 0 },
  { id: 'holiday', name: 'everybody has caught the sun', group: 'a' + POOLS, type: 'sunbather', near: 6.5, sec: 1.2, when: (p) => p.p.v !== 9 }, { id: 'gonein', name: 'one of them has gone in', group: 'a' + POOLS, type: 'sunbather', near: 5, sec: 1, when: (p) => p.p.v === 9 },
  { id: 'taken', name: 'all the seats are taken', group: 'a' + POOLS, type: 'deckchair', near: 7, sec: 1.2, when: (p) => p.p.s === 1 },
  { id: 'ofsand', name: 'this is how they remember it', group: 'a' + POOLS, type: '*', near: 6, sec: 0.8, of: MODELS.length + 2, bit: (p) => (p.type === 'sandcastle' ? MODELS.length + num(p, 'v') : MODELS.findIndex((q) => q[0] === p.type)), when: (p) => p.type === 'sandcastle' || (p.p.qk === M.sand && MODELS.some((q) => q[0] === p.type)) },
  { id: 'sandplan', name: 'somebody knows their way around here', group: 'a' + POOLS, type: 'sandplan', near: 3.6, sec: 1 },
  { id: 'sunset', name: 'it is not going down any further', group: 'a' + POOLS, type: 'halfsun', near: 28, sec: 1.2 }, { id: 'wish', name: 'a postcard, actual size', group: 'a' + POOLS, type: 'word', near: 5, sec: 0.9, when: (p) => p.p.t === 'WISH YOU WERE HERE' },
  { id: 'occupied', name: 'occupied', group: 'a' + POOLS, type: '', near: 0 }, { id: 'tracks', name: 'some of the footprints are yours', group: 'a' + POOLS, type: '', near: 0 }, { id: 'track', name: 'none of the footprints are yours', group: 'a' + POOLS, type: '', near: 0 },
  { id: 'atsea', name: 'somebody else is looking at the sea', group: 'a' + POOLS, type: '', near: 0 }, { id: 'wetfeet', name: 'somebody got out, and did not use the door', group: 'a' + POOLS, type: '', near: 0 },
  { id: 'lift', name: 'a lift that has not quite closed', group: 'a' + HOTEL, type: 'elevator', near: 6, when: (p) => num(p, 'gap') > 0 },
  { id: 'fountain', name: 'the fountain', group: 'a' + MALL, type: 'fountain', near: 14 },
  { id: 'escalator', name: 'an escalator, to where it stops', group: 'a' + MALL, type: 'stairway', near: 12, when: (p) => !!p.p.nw }, { id: 'ride-short', name: 'an escalator, for three steps', group: 'a' + MALL, type: 'stairway', near: 3.5, when: (p) => !p.p.nw && num(p, 'h', 9) < 0.7 },
  { id: 'ride-booth', name: 'the attendant does not give information', group: 'a' + METRO, type: 'lookout', near: 3 }, { id: 'ride-hush', name: 'whoever was talking has seen you coming', group: 'a' + METRO, type: '', near: 0 },
  { id: 'ride-last', name: 'in the last of the pictures you look up', group: 'between', type: 'filmframe', near: 3, sec: 0.8, when: (p) => num(p, 'i') === 9, yet: (_, G) => G.R.backlit > 0.5 },
  { id: 'prize', name: 'the first prize', group: 'a' + MALL, type: 'car', near: 14, when: area(MALL) },
  { id: 'foldedroom', name: 'a room, folded', group: 'a' + MALL, type: 'foldedroom', near: 3.2 },
  { id: 'hungwall', name: 'a wall, hung up to dry', group: 'a' + MALL, type: 'hungwall', near: 7 },
  { id: 'sockboard', name: 'one of each', group: 'a' + MALL, type: 'sockboard', near: 3.4 },
  { id: 'ownclothes', name: 'what you had on', group: 'a' + MALL, type: 'ownclothes', near: 3 },
  { id: 'outside', name: 'a window with something behind it', group: 'between', type: 'window', near: 4.5, sec: 1.6, when: (p) => p.p.st === 4 },
  { id: 'carelabel', name: 'how it should be washed', group: 'between', type: 'carelabel', near: 2.7 },
  { id: 'headlights', name: 'somebody has left the lights on', group: 'a' + PARKING, type: 'car', near: 18, when: (p, _s, b) => b === PARKING && num(p, 'on') > 0 },
  { id: 'blackboard', name: 'what was left on the blackboard', group: 'a' + SCHOOL, type: 'blackboard', near: 7, sec: 0.7, of: 4, bit: (p) => num(p, 'i', -1), when: (p) => num(p, 'i', -1) >= 0 },
  { id: 'unattended', name: 'a suitcase by itself', group: 'a' + AIRPORT, type: 'suitcase', near: 8, when: area(AIRPORT) },
  { id: 'carried', name: 'you stood still, and went', group: 'a' + AIRPORT, type: '', near: 0 },
  { id: 'control', name: 'it knows what is in your pockets', group: 'a' + AIRPORT, type: 'arch', near: 7 },
  { id: 'ride', name: 'it does not stop here', group: 'a' + METRO, type: 'traincar', near: 9, sec: 6 },
  { id: 'photos', name: 'four pictures of nobody', group: 'a' + METRO, type: 'photobooth', near: 6 },
  { id: 'inthere', name: 'something in the tunnel, and it waits', group: 'a' + METRO, type: 'tunnelmouth', near: 30, sec: 0.7, when: (p) => num(p, 'lights') > 0 },
  { id: 'whatison', name: 'a film, from beginning to end', group: 'a' + CINEMA, type: 'filmscreen', near: 26, sec: 2.6, of: REELS.length, now: (time) => reel(time)[0], when: (p) => !num(p, 'live') },
  { id: 'up-sea', name: 'the sea, and it is the right way up', group: 'between', type: 'filmscreen', near: 30, sec: 3, when: (p) => !num(p, 'live'), yet: (_p, G) => G.upside.on && !G.upside.inside && reel(G.time)[0] === 2 },
  { id: 'popcorn', name: 'still warm', group: 'a' + CINEMA, type: 'candybar', near: 5 },
  { id: 'showing', name: 'a film for one wall', group: 'a' + CINEMA, type: 'projector', near: 6 },
  { id: 'inpicture', name: 'you are in the picture', group: 'a' + CINEMA, type: '', near: 0 },
  { id: 'cardboard', name: 'somebody made of cardboard', group: 'a' + CINEMA, type: 'standee', near: 5 },
  { id: 'playback', name: 'you are still in there', group: 'a' + STUDIO, type: '', near: 0 },
  { id: 'noticed', name: 'it has noticed', group: 'a' + STUDIO, type: '', near: 0 },
  { id: 'filmed', name: 'somebody is filming this as well', group: 'a' + STUDIO, type: '', near: 0 },
  { id: 'cue', name: 'what you are about to do', group: 'a' + STUDIO, type: 'autocue', near: 3.4, sec: 1.4 },
  { id: 'howoften', name: 'how often this has been done', group: 'a' + STUDIO, type: 'slate', near: 2.8, sec: 0.7 },
  { id: 'almost', name: 'it was almost right once', group: 'a' + STUDIO, type: 'verdict', near: 7, when: (p) => p.p.t === 'ALMOST' },
  { id: 'yourchair', name: 'a chair with your name on it', group: 'a' + STUDIO, type: 'dirchair', near: 5, when: (p) => p.p.t === 'YOU' },
  { id: 'suits', name: 'all of them in your size', group: 'a' + STUDIO, type: 'suitrack', near: 5, when: area(STUDIO) },
  { id: 'face', name: 'a face, as it was noted down', group: 'a' + STUDIO, type: 'makeup', near: 3.4, sec: 0.7 },
  { id: 'labelled', name: 'what is in the boxes', group: 'a' + STUDIO, type: 'carton', near: 3.6, sec: 0.7 },
  { id: 'skydoor', name: 'a sky with a door in it', group: 'a' + STUDIO, type: 'skydrop', near: 13, sec: 0.8, when: (p) => num(p, 'door') > 0 },
  { id: 'ghost', name: 'a light for nobody', group: 'a' + STUDIO, type: 'ghostlight', near: 10, sec: 0.8 },
  { id: 'described', name: 'as it was described to them', group: 'a' + MUSEUM, type: 'exhibit', near: 5, sec: 0.8, of: VISITOR, bit: (p) => num(p, 'k'), when: (p) => num(p, 'k') !== VISITOR },
  { id: 'justnow', name: 'a picture of somebody, just now', group: 'a' + MUSEUM, type: '', near: 0 },
  { id: 'behindyou', name: 'in the picture you are not alone', group: 'a' + MUSEUM, type: '', near: 0 },
  { id: 'crowd', name: 'somebody has come to see you', group: 'a' + MUSEUM, type: '', near: 0 },
  { id: 'glass', name: 'they look at you through the wall', group: 'a' + MUSEUM, type: '', near: 0 },
  { id: 'wall', name: 'on this side it says that it is a wall', group: 'a' + MUSEUM, type: 'pane', near: 6, sec: 0.8, yet: (p, G) => G.others.glass === p },
  { id: 'cleaned', name: 'one of them is being cleaned', group: 'a' + MUSEUM, type: 'cleaning', near: 6, sec: 0.7 },
  { id: 'nottaken', name: 'a picture that has not been taken yet', group: 'a' + MUSEUM, type: 'photo', near: 4.5, sec: 0.8, when: area(MUSEUM), yet: (p, G) => num(p, 'i') !== NOW && G.under(num(p, 'i')) === '' },
  { id: 'unnoticed', name: 'you did not notice', group: 'a' + MUSEUM, type: 'photo', near: 3.6, sec: 0.8, yet: (p, G) => MOVED.includes(G.under(num(p, 'i'))) },
  { id: 'lasttime', name: 'you have been here before', group: 'a' + MUSEUM, type: 'photo', near: 4, sec: 0.8, yet: (p, G) => G.under(num(p, 'i')) === 'THE LAST TIME' },
  { id: 'book', name: 'who has written in the book', group: 'a' + MUSEUM, type: 'guestbook', near: 2.6, sec: 1 },
  { id: 'cards', name: 'greetings from here', group: 'a' + MUSEUM, type: 'photocards', near: 3.4 },
  { id: 'wallpiece', name: 'a piece of wall, behind a rope', group: 'a' + MUSEUM, type: 'emptyframe', near: 6, when: (p) => num(p, 'f') > 0.08 },
  { id: 'coats', name: 'everybody has left their coat', group: 'a' + MUSEUM, type: 'suitrack', near: 6, when: area(MUSEUM) },
  { id: 'cloud-like', name: 'from here it looks like something', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'cloud-who', name: 'it looks like you, from everywhere', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'cloud-in', name: 'you have had your head in it', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'rain-stop', name: 'it waits for you to go on', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'rain-up', name: 'it goes back up again', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'rain-step', name: 'all of it at the same time', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'rain-other', name: 'somebody else who does not get wet', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'rain-red', name: 'the red one has come to have a look', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'rain-one', name: 'it only rains on this', group: 'a' + WEATHER, type: '*', near: 6, sec: 1, of: TRIED.length, bit: (p) => TRIED.findIndex((q) => q[0] === p.type), when: (p, s) => TRIED.some((q) => q[0] === p.type) && s.fMat[at(s, p.x, p.z)] === M.rainFloor && !s.rooms.some((r) => r.id === s.room[at(s, p.x, p.z)] && r.hall) },
  { id: 'rain-out', name: 'nobody has brought it in', group: 'a' + WEATHER, type: '*', near: 8, sec: 1, of: LEFT_OUT.length, bit: (p) => LEFT_OUT.indexOf(p.type), when: (p, s) => LEFT_OUT.includes(p.type) && s.rooms.some((r) => r.id === s.room[at(s, p.x, p.z)] && r.hall?.kind === 'rain') },
  { id: 'jars', name: 'rain, one jar for every day', group: 'a' + WEATHER, type: 'rainshelf', near: 3.4, sec: 0.8 }, { id: 'strings', name: 'clouds, on strings', group: 'a' + WEATHER, type: 'woolcloud', near: 5, sec: 0.8 },
  { id: 'thunder', name: 'somebody has to do it', group: 'a' + WEATHER, type: 'thundersheet', near: 5, sec: 0.8 }, { id: 'thunder-self', name: 'and nobody has done it', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'bow', name: 'seven colours, in no particular order', group: 'a' + WEATHER, type: 'tubebow', near: 7, sec: 0.8 }, { id: 'sunny', name: 'the sun is taken', group: 'a' + WEATHER, type: 'deckchair', near: 5, sec: 0.8, when: area(WEATHER) }, { id: 'windy', name: 'the wind, when it is not there', group: 'a' + WEATHER, type: 'windsock', near: 6, sec: 0.8, when: area(WEATHER) },
  { id: 'sun-crowd', name: 'everybody has already lain down', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'sun-wave', name: 'one of them has noticed you', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'sun-ring', name: 'they have made room for somebody', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'sun-you', name: 'there you are', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'sun-back', name: 'from behind it is sixty lamps', group: 'a' + WEATHER, type: 'bigsun', near: 0.92, sec: 0.8, yet: (_p, G) => G.P.pitch > 0.7 }, { id: 'sun-socket', name: 'it runs off an ordinary socket', group: 'a' + WEATHER, type: 'bigsun', near: 2.3, sec: 1.2, yet: (_p, G) => G.P.pitch < 0.45 },
  { id: 'snow-of', name: 'it has not forgotten what it was lying on', group: 'a' + WEATHER, type: '*', near: 6.5, sec: 1, of: SCENES.length, bit: (p) => SCENES.indexOf(p.type), when: (p) => !!p.p.qs && SCENES.includes(p.type) }, { id: 'snow-touch', name: 'it was not made to be touched', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'snow-chair', name: 'one of them has got up', group: 'a' + WEATHER, type: 'feast', near: 4.5, sec: 1.2, when: (p) => (p.p.bare as number) >= 0 }, { id: 'snow-track', name: 'this far, and no further', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'snow-lone', name: 'somebody had been standing there for a while', group: 'a' + WEATHER, type: '', near: 0 }, { id: 'snow-went', name: 'and then they went', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'baro', name: 'it only knows two kinds of weather', group: 'a' + WEATHER, type: 'barometer', near: 2.8, sec: 0.8 }, { id: 'baro-change', name: 'it has noticed before you did', group: 'a' + WEATHER, type: '', near: 0 },
  { id: 'gnome', name: 'somebody small', group: 'a' + STREET, type: 'gnome', near: 7 },
  // rooms that somebody has made from their names
  { id: 'board-look', name: 'they are waiting for what you have to say', group: 'a' + OFFICE, type: '', near: 0 }, { id: 'board-all', name: 'it has been decided, and it was about you', group: 'a' + OFFICE, type: '', near: 0 }, { id: 'board-cut', name: 'the floor has been divided', group: 'a' + OFFICE, type: 'member', near: 4.5, sec: 0.8, when: (p) => !!p.p.cut }, { id: 'board-dust', name: 'the board has been dissolved', group: 'a' + OFFICE, type: 'member', near: 4.5, sec: 0.8, when: (p) => !!p.p.dust },
  { id: 'rest-up', name: 'the chair has slept long enough', group: 'a' + CLINIC, type: 'resting', near: 5.5, sec: 0.8, when: (p) => !!p.p.up && num(p, 'k') === 0 }, { id: 'rest-who', name: 'one of them is not furniture', group: 'a' + CLINIC, type: 'resting', near: 5.5, sec: 0.8, when: (p) => num(p, 'k') === 20 },
  { id: 'dance-still', name: 'they only dance as long as nobody looks', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'dance-glass', name: 'in the mirrors it goes on', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'dance-asked', name: 'she would like this one', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'dance-you', name: 'you are a good dancer, over there', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'dance-all', name: 'the whole ball is looking at you', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'dance-among', name: 'they do not mind you any longer', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'dance-after', name: 'the ball is over, on this side', group: 'a' + HOTEL, type: '', near: 0 },
  { id: 'tea-bag', name: 'one bag per room', group: 'a' + HOTEL, type: 'teabag', near: 3.6, sec: 0.8 }, { id: 'tea-five', name: 'it is open from five', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'tea-guests', name: 'all the seats are taken, if you look down', group: 'a' + HOTEL, type: '', near: 0 }, { id: 'tea-drunk', name: 'somebody was thirsty', group: 'a' + HOTEL, type: 'lipmark', near: 9, sec: 0.8 }, { id: 'tea-leaves', name: 'some people can read them', group: 'a' + HOTEL, type: 'tealeaves', near: 5, sec: 1, when: (p) => !!p.p.k },
  { id: 'hole-in', name: 'down there it is up here', group: 'a' + LOBBY, type: '', near: 0 }, { id: 'hole-most', name: 'twenty storeys, and it was this one each time', group: 'a' + LOBBY, type: '', near: 0 }, { id: 'hole-out', name: 'out again, on the same floor', group: 'a' + LOBBY, type: '', near: 0 }, { id: 'hole-ball', name: 'what goes down comes down again', group: 'a' + LOBBY, type: '', near: 0 },
  { id: 'hole-chair', name: 'a chair, still on its way', group: 'a' + LOBBY, type: '', near: 0 }, { id: 'hole-beside', name: 'in the company of a chair', group: 'a' + LOBBY, type: '', near: 0 }, { id: 'hole-up', name: 'whoever is downstairs has looked up', group: 'a' + LOBBY, type: '', near: 0 }, { id: 'hole-full', name: 'everybody brought something', group: 'a' + LOBBY, type: 'chairjam', near: 6, sec: 1 },
  ...Object.entries(OPENINGS).map(([a, name]): Rule => ({ id: 'open-' + a, name, group: 'a' + a, type: 'cutfloor', near: 4.2, sec: 0.8, when: (_, s, b) => !!s.tags.shaft && b === +a })),
  ...Object.entries(BELTS).map(([a, name]): Rule => ({ id: 'stop-' + a, name, group: 'a' + a, type: 'beltfront', near: 5, sec: 0.8, when: (_, s, b) => !!s.belt && b === +a, yet: (_, G) => !G.belt.aboard })),
  ...Object.entries(LANDINGS).map(([a, name]): Rule => ({ id: 'tier-' + a, name, group: 'a' + a, type: 'balustrade', near: 6, sec: 0.8, when: (_, s, b) => !!s.deep?.tier && b === +a })),
  ...Object.entries(DIPPED).map(([a, name]): Rule => ({ id: 'dip-' + a, name, group: 'a' + a, type: 'deeprim', near: 7, sec: 0.8, when: (_, s, b) => !!s.plunge && b === +a, yet: (_, G) => !G.plunge.on })),
  ...Object.entries(ABOVE).map(([a, name]): Rule => ({ id: 'up-' + a, name, group: 'a' + a, type: '', near: 0 })), { id: 'up-drawn', name: 'a line round somebody who is not there', group: 'between', type: 'chalked', near: 5.5, sec: 0.8 },
  { id: 'living-held', name: 'you both held your breath', group: 'a' + HOME, type: '', near: 0 }, { id: 'living-who', name: 'the family is in', group: 'a' + HOME, type: '', near: 0 },
  { id: 'mush-out', name: 'they put out the lights when somebody comes', group: 'a' + UTILITY, type: '', near: 0 }, { id: 'mush-still', name: 'you have been taken for part of the street', group: 'a' + UTILITY, type: '', near: 0 }, { id: 'mush-up', name: 'one more than there were', group: 'a' + UTILITY, type: '', near: 0 }, { id: 'mush-picked', name: 'most of them were good', group: 'a' + UTILITY, type: '', near: 0 },
  { id: 'recent', name: '', group: '', type: 'photo', near: 5, sec: 0.8, when: (_p, _s, b) => b !== MUSEUM, yet: (p, G) => G.under(num(p, 'i')) !== '' },
  { id: 'raw-word', name: '', group: '', type: 'word', near: 4, sec: 0.8, when: (p) => p.p.t !== 'WISH YOU WERE HERE' },
  { id: 'clock', name: '', group: '', type: 'clock', near: 7, sec: 1.5, when: (p) => isRight(p.p) }, { id: 'clock', name: '', group: '', type: 'stationclock', near: 12, sec: 1.5, when: (p) => isRight(p.p) || isRight(p.p, p.p.b, p.p.b2) },
  { id: 'otherside', name: '', group: '', type: 'word', near: 4.2, sec: 0.9, when: (p) => num(p, 'mir') > 0, yet: (_p, G) => G.flip },
  // what came of the descriptions, by what was said
  ...TOLD.map((q): Rule => ({ id: 'made-' + q.id, name: q.name, group: q.season ? 'season' : 'made', type: q.type, near: REACH[q.id] ?? 5, sec: 0.8, ...(q.id === 'claus' ? { when: (p: PropInst): boolean => p.p.legs === 1 } : {}) })), { id: 'unpacked', name: 'from here', group: 'season', type: 'gift', near: 2.6, sec: 0.8, when: (p) => !!p.p.v }, { id: 'gotdown', name: 'he is in the house', group: 'season', type: 'fireplace', near: 5, sec: 0.8, when: (p) => p.p.legs === 2 }, { id: 'thawed', name: 'he has gone by himself', group: 'made', type: 'snowman', near: 6, sec: 0.8, when: (p) => p.p.v === 2, yet: (_p, G) => !!G.cur.s!.tags.thaw }, { id: 'morning', name: 'in the morning it was gone', group: 'made', type: 'nightmare', near: 5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'melted', name: 'they were not quick enough', group: 'made', type: 'icecone', near: 4.5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'hatched', name: 'somebody has moved out', group: 'made', type: 'egghouse', near: 6, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'lastone', name: 'that was the last one', group: 'made', type: 'pooltable', near: 3.4, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'tired', name: 'one of them could not hold it any longer', group: 'made', type: 'armlamp', near: 6, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'awake', name: 'it was asleep', group: 'made', type: 'facedclock', near: 4.5, sec: 0.8, when: (p) => !!p.p.o },
  { id: 'rolled-out', name: 'it did not want to wait', group: 'made', type: 'hotdog', near: 4, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'shorter', name: 'they have got older', group: 'made', type: 'waxes', near: 6.5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'summer', name: 'and then it was over', group: 'made', type: 'steelspring', near: 5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'autumn', name: 'now it is autumn', group: 'made', type: 'trunktree', near: 5.5, sec: 0.8, when: (p) => p.p.v === 1 },
  { id: 'fewer', name: 'there used to be more of them', group: 'made', type: 'familytree', near: 4.5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'fell-down', name: 'somebody has come down after all', group: 'made', type: 'bunkbed', near: 5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'sleepless', name: 'one of them could not sleep', group: 'made', type: 'sleepers', near: 5.5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'nightfall', name: 'some of them have woken up', group: 'made', type: 'sleepbats', near: 5.5, sec: 0.8, when: (p) => p.p.v === 1 },
  { id: 'one-step', name: 'one of them has already left', group: 'made', type: 'tongueshoes', near: 3.4, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'off-mat', name: 'it has moved, and nobody had a hand on it', group: 'made', type: 'deskmouse', near: 2.6, sec: 0.8, when: (p) => !!p.p.mz }, { id: 'delivered', name: 'they are out, with the post', group: 'made', type: 'pigeonholes', near: 4.5, sec: 0.8, when: (p) => p.p.n === 1 }, { id: 'fans-look', name: 'and now it is you', group: 'made', type: '', near: 0 }, { id: 'fans-all', name: 'you have had your moment', group: 'made', type: '', near: 0 },
  { id: 'pulled', name: 'somebody has had enough of it', group: 'made', type: 'footbath', near: 4, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'afraid', name: 'it was afraid of you', group: 'made', type: 'hedgehog', near: 5.5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'takeoff', name: 'grandfather had better hold on', group: 'made', type: 'wingchair', near: 5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'lastround', name: 'who is going to pay for all of them', group: 'made', type: 'crowbar', near: 5, sec: 0.8, when: (p) => p.p.v === 1 },
  { id: 'onebite', name: 'three weeks were too long for somebody', group: 'made', type: 'stilllife', near: 3, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'worse', name: 'it has got worse', group: 'made', type: 'leek', near: 5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'stillawake', name: 'they are not asleep yet', group: 'made', type: 'countsheep', near: 6.5, sec: 0.8, when: (p) => p.p.v === 1 }, { id: 'cuckoo-out', name: 'so somebody does live there', group: 'made', type: '', near: 0 },
  { id: 'band-look', name: 'they have stopped because of you', group: 'made', type: '', near: 0 }, { id: 'band-gone', name: 'nobody wants to have played it', group: 'made', type: '', near: 0 }, { id: 'band-still', name: 'they would rather not be watched', group: 'made', type: '', near: 0 }, { id: 'band-tape', name: 'it has been a recording ever since', group: 'made', type: '', near: 0 },
  { id: 'letgo', name: 'they have not held on to it', group: 'made', type: 'lighthouse', near: 9, sec: 0.8, when: (p) => p.p.v === 1 },
  // where the water has been, or still is
  { id: 'tide', name: 'it has stood up to here', group: 'between', type: '*', near: 4.5, sec: 1.6, when: (p, s) => +(s.tags.tide ?? -9) > p.y + 0.12 && num(p, 'dye') === 3 }, { id: 'boat', name: 'a boat, a long way from anywhere', group: 'between', type: 'boat', near: 7, sec: 0.8 }, { id: 'flotsam', name: 'the water has put the chairs away', group: 'between', type: 'flotsam', near: 6, sec: 0.8 },
  { id: 'adrift', name: 'it has come up from below', group: 'between', type: 'adrift', near: 5, sec: 0.8, when: (p) => !p.p.dry }, { id: 'aloft', name: 'it is still up there', group: 'between', type: 'adrift', near: 4.5, sec: 0.8, when: (p) => !!p.p.dry && !!p.p.qu },
  { id: 'worn', name: 'now somebody else does', group: 'made', type: 'coatstand', near: 5, sec: 0.8, when: (p) => !!p.p.v }, { id: 'nobody', name: 'there was nobody in it', group: 'made', type: 'coatstand', near: 3.4, sec: 0.7, when: (p) => !!p.p.back }, { id: 'climbed', name: 'the man has come out', group: 'made', type: 'manhole', near: 4.5, sec: 0.8, when: (p) => !!p.p.v && !!p.p.lid },
  { id: 'stray', name: 'one of them, by itself', group: 'made', type: 'bodychair', near: 7, sec: 0.9, when: (_p, s) => s.tags.attractor !== 'parts' }, ...['bodytable', 'footlamp'].map((type): Rule => ({ id: 'stray', name: '', group: '', type, near: 7, sec: 0.9, when: (_p, s) => s.tags.attractor !== 'parts' })),
  ...NOTES.map((n, i): Rule => ({ id: 'note' + i, name: n.t, group: 'told', type: 'note', near: 2.5, sec: 0.7, when: (p) => num(p, 'i', -1) === i })),
];
const MISTAKES: [string, string][] = [['highdoor', 'a door with no floor'], ['tinydoor', 'a door for somebody else'], ['steps', 'stairs into a wall'], ['ceilchair', 'furniture on the ceiling'], ['ring', 'a circle of chairs'], ['many', 'too many of the same'], ['pillar', 'a pillar that holds nothing'], ['wallchair', 'half in the wall'], ['exit', 'a way out that is a wall'], ['ceilfloor', 'a ceiling in the floor'], ['glass', 'a mirror with nobody in it'], ['lump', 'something under the carpet'], ['lampfloor', 'a lamp for your knees'], ['street', 'something from outside'], ['blank', 'a picture of the wall'], ['shade', 'a shadow by itself'], ['balloon', 'balloons, and no party'], ['climb', 'the floor goes on up the wall'], ['crawl', 'a way through, for something lower']];
const BETWEEN: [string, string][] = [['wake', 'somebody came, and nobody was there'], ['loop', 'a corridor that is longer than it is'], ['loop-up', 'stairs that only go up'], ['loop-down', 'stairs that only go down'], ['loop-slope', 'a slope that does not level out'], ['loop-ride', 'an escalator that has no other end'], ['ride-long', 'to stand still, and get further and further'], ['ride-wrong', 'to walk, and to stay where you are'], ['ride-who', 'somebody who was on the way to where you had been'], ['ride-back', 'you looked round after them'], ['ride-thing', 'something that has been sent up without anybody'], ['ride-turned', 'it has changed its mind'], ['ride-film', 'the same ten pictures, and you are in all of them'], ['ride-end', 'to get off where it ends'], ['ride-alone', 'it had started before you got there'], ['ride-up', 'somebody who was taken to the floor above'], ['well', 'every floor is this floor'], ['lift-goes', 'a lift that goes'], ['uncalled', 'a lift that nobody has called'], ['bricked', 'a floor that has been bricked up'], ['turned', 'somebody who stands where you stand and looks where you look'], ['theirs', 'it was their floor'], ['floor-you', 'the floor that is called YOU'], ['stayed', 'to get in, and not to get out again'], ['round', 'a door that comes out somewhere else'], ['round-row', 'to go round once more'], ['round-self', 'a door that was still turning'], ['round-long', 'a door with no way out for now'], ['round-ahead', 'somebody in front of you, seen from behind'],
  ['left-chair', 'a chair that somebody has only just left'], ['left-door', 'a door that was just closing'], ['left-disc', 'something that was still spinning'], ['left-ball', 'a ball that was still bouncing'], ['left-swing', 'a door that had not come to rest'], ['left-row', 'one after the other, and always a second too late'], ['left-many', 'a whole office that had just got up'], ['left-sat', 'a chair that turned round, and somebody sat down'],
  ['left-held', 'a door that was held open for you'], ['left-through', 'a door that opened for somebody else'], ['seats-pass', 'a row that gets up to let you through'], ['seats-all', 'the end of the film, and everybody goes'],
  ['round-hands', 'somebody who helps you push'], ['turn', 'stairs that come up through a floor'], ['back', 'you had left this room'], ['gone', 'a room you know, with nothing in it'], ['led', 'this is not the room you went into'],
  ['same', 'somebody who does what you do'], ['ahead', 'somebody on the same way, further on'], ['water', 'somebody who is only in the water'], ['small', 'everything is larger than it was'], ['through', 'it was meant for something lower'], ['faced', 'you stopped, and the room did not'], ['clock', 'what time it really is'], ['written', 'somebody is writing this down'], ['returned', 'where you left off'],
  ['raw-word', 'what somebody has written on it'], ['set', 'there was only this one wall'], ['recent', 'a picture of a minute ago'], ['over', 'the lid was off'], ['edge', 'the edge of the table'], ['mirrored', 'left is where right was'], ['otherone', 'the one in the mirror went away'], ['otherside', 'it was written for this side'], ['righted', 'out again, the way you went in'], ['into', 'from there it was right, and it still is'], ['blank', 'from there it was never open'],
  ['who', 'somebody on the other side of the glass'], ['palm', 'a hand, and it was not yours'], ['were', 'somebody where you had just been standing'], ['row', 'they had all come up to the glass'], ['feet', 'two feet under a door'], ['dark', 'they have switched off the light'], ['dark-other', 'a light over there that does what yours does'], ['dark-here', 'it went on, and you had not moved'], ['dark-meet', 'two lights, and nobody in the middle'], ['dark-ran', 'a light that ran away from you'], ['dark-gone', 'in the dark all rooms are the same'], ['call', 'the call that was still on'],
  ['eye', 'what is on the other side of a door'], ['eye-far', 'somebody who was in this room a moment ago'], ['eye-own', 'your own back, at a door'], ['eye-behind', 'somebody close behind you'], ['eye-thumb', 'somebody who does not want to be looked at'], ['knocked', 'three knocks, on a door you had just passed'],
  ['sunk', 'out again, and not on the same floor'], ['sunk-many', 'eight floors, and no two of them alike'], ['sunk-sky', 'you have fallen out of the sky'], ['sunk-round', 'past the place you came from, still falling'], ['sunk-who', 'somebody who was looking down as well'],
  ['belt', 'a lift that has no time to stop'], ['belt-out', 'the right moment, and one step'], ['belt-most', 'ten floors, and you have not walked'], ['belt-thing', 'something that has been going round for a while'], ['belt-again', 'the same one again, one cabin further on'], ['belt-other', 'somebody who gets in on the other side, on every floor'], ['belt-you', 'you did not get out'],
  ['up', 'a corridor that does not care which way up it is'], ['up-back', 'both feet on the ground, as far as you know'], ['up-feet', 'your footprints, and they are overhead'], ['up-track', 'somebody has only got as far as the middle'], ['up-who', 'somebody who had not expected you up there'], ['up-you', 'you, up there, a little earlier'], ['up-shade', 'you are in the way of the film, even from up there'],
  ['dip', 'up to the chin, and then a few steps more'], ['dip-up', 'the whole room, in one round window'], ['dip-out', 'the same pool, and another room round it'], ['dip-back', 'a room you know, and this time you came from below'], ['dip-chair', 'somebody at the bottom, quite at home'], ['dip-feet', 'somebody who only has their feet in it'], ['dip-shy', 'they did not know that the pool was taken'], ['dip-rim', 'somebody has looked in'], ['dip-many', 'they have fetched the others'], ['dip-phone', 'a call for somebody at the bottom'],
  ['tier', 'stairs from one place into another, and you can see both'], ['tier-most', 'eight floors, and all of them have the same number'], ['tier-walk', 'somebody on every floor except yours'], ['tier-look', 'they have stopped, all of them, and it is because of you'], ['tier-dark', 'the light went out floor by floor, and yours was the last'], ['tier-you', 'where you were a moment ago, and you are still there'],
  ['kept-in', 'you have been put away with the others'], ['kept-out', 'and then they switched off the light outside'],
  ['wash', 'a room you know, going round'], ['wash-red', 'it was not that colour before'], ['wash-pale', 'all the colour has come out of it'], ['wash-self', 'you, being washed'], ['wash-out', 'what goes past the window'],
  ['yard-self', 'somebody opposite, who stands as you stand'], ['yard-all', 'one of you on every floor'], ['yard-chair', 'a chair that has come after you'], ['yard-glass', 'somebody who is only on the glass'], ['yard-window', 'somebody at a window'],
  ['besideyou', 'somebody else is in the light'], ['shoulder', 'a hand on your shoulder'], ['slower', 'it is not quite as quick as you are'], ['walksout', 'it did not want to see the end'], ['infront', 'somebody stands in front of it'],
  ['hung', 'what you look like from downstairs'], ['ears', 'somebody who hears every step you take'], ['broom', 'a broom, from the other side of the floor'], ['eyes', 'you, as the people downstairs see you'], ['tenants', 'the whole house, under your feet'], ['comeup', 'they have come up'], ['fits', 'somebody it fits'],
  ['done', 'what it looks like when you are moved'], ['count', 'how often that was, and how often you noticed'], ['next', 'what you were going to do next'], ['did', 'and then you did it'], ['lone', 'somebody where you are standing, but later'], ['tail', 'somebody goes wherever you have been'], ['wiped', 'you are not on any of them any more'], ['soon', 'somewhere you have not been yet, and you are there']];

export const GROUPS: Group[] = [
  ...BIOMES.map((_, b): Group => { const g = 'a' + b; return { id: g, name: AREAS[b], area: b, finds: [
    ...ATTRACTOR_IDS.filter((i) => ATTRACTORS[i].biome === b).map((i): Find => ({ id: 'mark-' + i, name: PLACES[i] ?? 'the ' + ATTRACTORS[i].name.toLowerCase(), of: ATTRACTORS[i].revs })),
    ...(HALLS[b] ?? []).map(([k, name]): Find => ({ id: `hall-${b}-${k}`, name })), ...THINGS.filter((t) => t.group === g).map(({ id, name, of }): Find => ({ id, name, of })), ...(ENDLESS[b] ? [{ id: 'endless-' + b, name: ENDLESS[b] }] : []) ] }; }),
  { id: 'between', name: 'In between', area: -1, finds: [...BETWEEN.map(([id, name]) => ({ id, name })), ...THINGS.filter((t) => t.group === 'between').map(({ id, name }) => ({ id, name }))] },
  { id: 'wrong', name: 'Not quite right', area: -1, finds: MISTAKES.map(([k, name]) => ({ id: 'odd-' + k, name })) },
  { id: 'made', name: 'As it was described', area: -1, finds: THINGS.filter((t) => t.group === 'made').map(({ id, name }) => ({ id, name })) },
  { id: 'season', name: 'Once a year', area: -1, finds: THINGS.filter((t) => t.group === 'season').map(({ id, name }) => ({ id, name, season: true })) },
  { id: 'told', name: 'What they were told', area: -1, small: true, finds: THINGS.filter((t) => t.group === 'told').map(({ id, name }) => ({ id, name })) },
];
const ALL = new Map(GROUPS.flatMap((g) => g.finds.map((f) => [f.id, { f, g }] as const)));
const KEY = 'same-from-here-found';
/** only somebody who has been in the lift can have seen these. Up to version 30 it had no line of its own: it shared one with the train */
const RODE = ['bricked', 'turned', 'theirs', 'floor-you', 'stayed'];
const at = (s: Sheet, x: number, z: number): number => Math.floor(z / CELL) * s.w + Math.floor(x / CELL);
const bits = (n: number): number => { let k = 0; for (; n; n &= n - 1) k++; return k; };

export class Finds {
  /** what has been found: one bit for every version of it that has been seen */
  got = new Map<string, number>(); private spots = new WeakMap<Sheet, Spot[]>(); private looked = new Map<string, number>(); private wait = 0;
  private roomId = -1; private stay = 0; private back = ''; private led = -1; private G!: Game; private D!: Director;
  /** it is the end of December */ season = false;
  private on(f: Find): boolean { return !f.season || this.season || this.has(f.id); }
  /** something new on the list */
  onFind: (f: Find, first: boolean, g: Group) => void = () => {};

  constructor() { try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>; for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && v > 0 && (ALL.has(k) || GROUPS.some((g) => g.id === k))) this.got.set(k, v | 0); if (RODE.some((k) => this.got.has(k))) this.got.set('lift-goes', 1); } catch { /* then it starts with an empty sheet */ } }
  private save(): void { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(this.got))); } catch { /* and is forgotten at the end */ } }
  forget(): void { this.got.clear(); this.save(); }
  /** the whole list, short enough for an address: browsers keep it for one address only, so this is how it gets to another */
  carry(): string { return [...this.got].map(([k, v]) => (v === 1 ? k : k + '.' + v.toString(36))).join(','); }
  /** what is on a list somebody has brought along */
  static unpack(text: string): Map<string, number> { const m = new Map<string, number>(); for (const e of text.split(',')) { const [k, v = '1'] = e.split('.'), n = parseInt(v, 36) & 0x7fffffff; if (n > 0 && (ALL.has(k) || GROUPS.some((g) => g.id === k))) m.set(k, n); } return m; }
  /** is there anything on it that is not on theirs yet? */
  news(m: Map<string, number>): boolean { return [...m].some(([k, v]) => ALL.has(k) && (v & ~(this.got.get(k) ?? 0)) !== 0); }
  add(m: Map<string, number>): void { for (const [k, v] of m) this.got.set(k, (this.got.get(k) ?? 0) | v); this.save(); }
  static lines(m: Map<string, number>): number { return [...m.keys()].filter((k) => ALL.has(k)).length; }
  /** a new walk begins: look at that one */
  watch(G: Game, D: Director): void { this.G = G; this.D = D; this.glass = { t: -1, out: false }; this.roomId = -1; this.back = ''; this.led = -1; this.only = false; this.looked.clear(); }

  has(id: string): boolean { return this.got.has(id); }
  /** what is still missing of the lines that begin like this: the rest of their names */
  missing(start: string): string[] { return [...ALL].filter(([id, { f }]) => id.startsWith(start) && !this.has(id) && this.on(f)).map(([id]) => id.slice(start.length)); }
  get count(): number { let n = 0; for (const id of this.got.keys()) if (ALL.has(id)) n++; return n; }
  get total(): number { let n = 0; for (const { f } of ALL.values()) if (this.on(f)) n++; return n; }
  /** how it is written down: what is not known yet has no name */
  sheet(): Section[] {
    return GROUPS.filter((g) => g.finds.some((f) => this.on(f))).map((g) => { const lines = g.finds.filter((f) => this.on(f)).map((f): Line => ({ name: this.has(f.id) ? f.name : null, got: bits(this.got.get(f.id) ?? 0), of: f.of ?? 1 })), done = lines.filter((l) => l.name).length; return { name: done || this.has(g.id) ? g.name : null, small: !!g.small, done, lines }; });
  }
  private note(id: string, bit = 0): void {
    const e = ALL.get(id), old = this.got.get(id) ?? 0, nu = old | (1 << Math.max(0, Math.min(30, bit))); if (nu === old) return; this.got.set(id, nu); this.save(); if (e) this.onFind(e.f, !old, e.g);
  }

  /** when they walked into a mirror, and whether they came out of one by that */
  private glass = { t: -1, out: false };
  /** when they stood where a picture is right */ private easel = -1;
  /** they have been moved under water, and do not know yet where to */ private came = '';
  swapped(r: SwapRecord): void { if (r.kind === 'plunge') { this.came = r.note || 'out'; return; } if (r.kind === 'paint') { this.easel = this.G.time; return; } if (r.kind === 'glass') { this.glass = { t: this.G.time, out: r.note === 'out' }; return; } if (r.kind === 'dark') { this.night = this.G.time; if (ATTRACTORS[r.note]) this.back = r.note; return; } if (PULLS.has(r.kind)) { this.back = r.note; if (r.kind === 'empty') this.looked.set('gone', 0.5); } else if (r.kind === 'new') { this.led = this.G.time; this.only = true; } else if (r.kind === 'well') this.looked.set('well', (this.looked.get('well') ?? 0) + 1); else if (r.kind === 'turn' && r.note === 'up') this.looked.set('turn', 1); else if (r.kind === 'stop') this.faced = String(this.G.cur.s!.tags.drift ?? '').split('+').slice(1).map(Number); }
  /** when the light has last been off for a moment */ private night = -1; private faced: number[] = []; private home = '';   /** they have been here before, and this is where they stopped then */
  returned(id: string): void { this.home = id; }

  /** everything in this place that is on the list */
  private list(s: Sheet): Spot[] {
    let l = this.spots.get(s); if (l) return l; l = []; const shown = new Set(s.rooms.filter((r) => r.mood === 'stage' || r.biome === STUDIO).map((r) => r.id)) /* a gnome in a store is not a gnome */, biome = new Map(s.rooms.map((r) => [r.id, r.biome])), cells = (p: PropInst): number[] => (p.cells?.length ? p.cells : [at(s, p.x, p.z)]);
    for (const p of s.props) for (const t of THINGS) if ((t.type === '*' || t.type === p.type) && (!t.when || t.when(p, s, biome.get(s.room[at(s, p.x, p.z)]) ?? -1)) && (p.type === 'slate' || t.group[0] !== 'a' || t.group === 'a' + STUDIO || !shown.has(s.room[at(s, p.x, p.z)]))) l.push({ id: t.id, x: p.x, y: p.y, z: p.z, near: t.near, sec: t.sec ?? 0.5, bit: t.bit?.(p), now: t.now, cells: cells(p), yet: t.yet && ((G: Game) => t.yet!(p, G)) });
    for (const o of s.odd) l.push({ id: 'odd-' + o.id, x: o.x, y: floorAt(s, at(s, o.x, o.z), o.x, o.z) / 100, z: o.z, near: o.id === 'many' ? 6 : 7.5, sec: 0.7, cells: [at(s, o.x, o.z)] }); this.spots.set(s, l); return l;
  }
  /** they were led on to where only that was built which they were looking at. Have they seen what is behind them? */
  private only = false;
  private alone(s: Sheet, step: number): void { const G = this.G, H = s.rooms.find((r) => r.hall?.kind === 'stage'); if (!H) { this.only = false; return; } let n = 0; for (let i = 0; i < G.vis.n; i++) if (s.room[G.vis.list[i]] === H.id) n++; if (n < 45) return; const k = (this.looked.get('set') ?? 0) + step; this.looked.set('set', k); if (k > 1.2) { this.note('set'); this.only = false; } }
  /** is it in front of them, near enough to tell what it is? In places that repeat, any copy will do */
  private sees(s: Sheet, q: Spot): boolean {
    const G = this.G, t = s.tile, w = t ? t.w * CELL : 0, h = t ? t.h * CELL : 0, i = t ? Math.round((G.P.x - q.x) / w) : 0, j = t ? Math.round((G.P.z - q.z) / h) : 0, dx = q.x + i * w - G.P.x, dz = q.z + j * h - G.P.z, d = Math.hypot(dx, dz); if (d > q.near) return false; if (G.upside.on || G.plunge.on) { const e = q.y + 0.6 - G.P.eye; if (Math.hypot(d, e) > q.near || Math.abs(Math.atan2(e, d) - G.P.pitch) > Math.atan(G.tanV) * 0.9) return false; } // from up there most things are further away than that, and from down there as well
    const off = Math.abs(wrapPi(Math.atan2(dx, -dz) - G.P.yaw)), wide = Math.atan(G.tanV * Math.min(1.8, G.aspect)) * 0.7; if (d > 0.5 && off > wide) return false; const o = t ? i * t.w + j * t.h * s.w : 0; return q.cells.some((c) => G.vis.has(c + o));
  }

  update(dt: number): void {
    const G = this.G, p = G.cur, s = p.s; if (!s || G.demo) return; const c = G.cell;
    if ((this.wait -= dt) > 0) return; const step = 0.2 - this.wait; this.wait = 0.2;
    const id = s.room[c]; if (id !== this.roomId || G.deep.falls || G.belt.aboard || G.plunge.on) { /* whoever only goes past has not been there, and whoever is under water does not know where they are */ this.roomId = id; this.stay = 0; } else this.stay += step; const R = G.room(), set = R?.mood === 'stage', b = G.roomBiome();
    if (this.stay > 1.2 && !G.lift.inside) { const g = 'a' + b; if (!this.has(g) && GROUPS.some((q) => q.id === g)) { this.got.set(g, 1); this.save(); } }
    if (R?.hall && !set && this.stay > 2 && (s.tile || (!R.foreign && R.area > 110))) { const k = callHall(R.hall); this.note(s.tile && this.stay > 6 ? 'endless-' + b : `hall-${b}-${k}`); if (isSoaked(R.hall)) this.note(`hall-${b}-soaked`); if (R.hall.sense) this.note(`hall-${b}-sense`); }
    for (const q of this.list(s)) { const bit = q.now ? q.now(G.time) : q.bit; if ((((this.got.get(q.id) ?? 0) >> (bit ?? 0)) & 1) || (q.yet && !q.yet(G))) continue; const key = q.id + (bit ?? ''); if (!this.sees(s, q)) { if (this.looked.has(key)) this.looked.delete(key); continue; } const n = (this.looked.get(key) ?? 0) + step; this.looked.set(key, n); if (n >= q.sec) this.note(q.id, bit); }
    // the places that keep happening
    const l = this.D.markOf(p); if (l && l.place === p && l.sight === G.time) { if (this.home) { if (this.home === l.id) this.note('returned'); this.home = ''; } this.note('mark-' + l.id, Math.min(p.spec.attractor!.rev, ATTRACTORS[l.id].revs - 1)); if (this.back === l.id) { this.note('back'); if (this.looked.get('gone') === 0.5) this.note('gone'); this.back = ''; } }
    const k = s.kins.find((q) => q.gone && q.room === id); if (k && this.stay > 1.5 && k.gone!.filter((q) => G.vis.has(q)).length > k.gone!.length * 0.5) this.note('gone');
    if (G.P.speed < 0.2 && Math.hypot(G.P.cx, G.P.cz) > 0.4) { const n = (this.looked.get('carried') ?? 0) + step; this.looked.set('carried', n); if (n > 3) this.note('carried'); } else this.looked.delete('carried');
    if (this.glass.t >= 0 && G.time - this.glass.t > 3.2) { this.glass.t = -1; this.note(this.glass.out ? 'righted' : 'mirrored'); } if (G.double.own > 2.6) this.note('otherone');
    if (this.easel >= 0) { const a = p.spec.attractor; if (a?.id !== 'paint' || a.rev < 1000) this.easel = -1; else if (a.rev === 1003 ? G.time - this.easel > 4 : s.room[c] === (s.tags.attractorRoom as number) + 1) { this.easel = -1; this.note(a.rev === 1003 ? 'blank' : 'into'); } }
    if (this.led >= 0 && G.time - this.led > 8) { this.led = -1; this.note('led'); }
    if (this.D.laps >= 2) { const up = (s.tags.loopUp as number) || 0; this.note(s.tags.run ? 'loop-ride' : !up ? 'loop' : p.spec.climb && !p.spec.climb.steps ? 'loop-slope' : up > 0 ? 'loop-up' : 'loop-down'); }
    { const p = G.peep.met; if (p.hole > 0.8) this.note('eye'); if (p.far > 1.6) this.note('eye-far'); if (p.own > 1.2) this.note('eye-own'); if (p.behind > 1.4) this.note('eye-behind'); if (p.thumb > 0.7) this.note('eye-thumb'); if (p.knock > 0.5) this.note('knocked'); }
    { const b = G.below.met; if (b.hung > 1.2) this.note('hung'); if (b.ears > 2.5) this.note('ears'); if (b.knock > 2) this.note('broom'); if (b.eyes > 1.4) this.note('eyes'); if (b.all > 2.2) this.note('tenants'); if (b.up > 2.2) this.note('comeup'); if (G.wake.met.who > 3) this.note('wake'); if (G.coat.met > 1) this.note('fits'); }
    { const w = G.laundry.met, a = p.spec.attractor; if (w.room > 2.5) this.note('wash'); if (w.self > 3) this.note('wash-self'); if (w.out > 3.5) this.note('wash-out'); if (a?.dye && this.stay > 1.5 && id === s.tags.attractorRoom) this.note(a.dye === 1 ? 'wash-red' : 'wash-pale'); }
    { const f = G.soles.met; if (f.two > 1) this.note('tracks'); if (f.one > 1) this.note('track'); if (f.by > 0.8) this.note('atsea'); if (f.fresh > 1.2) this.note('wetfeet'); if (f.gone > 1.4) this.note('gonein'); if (G.hut.met.feet > 1.2) this.note('occupied'); }
    { const y = G.yard.met; if (y.self > 2.4) this.note('yard-self'); if (y.all > 3) this.note('yard-all'); if (y.chair > 0.9) this.note('yard-chair'); if (y.dark > 1.8) this.note('yard-glass'); if (y.window > 1.4) this.note('yard-window'); }
    { const h = G.shade.met; if (h.own > 1.8) this.note('inpicture'); if (h.beside > 1.6) this.note('besideyou'); if (h.hand > 1.2) this.note('shoulder'); if (h.late > 1.2) this.note('slower'); if (h.left > 1.6) this.note('walksout'); if (h.front > 1.6) this.note('infront'); if (h.above > 2) this.note('up-shade'); }
    { const m = G.rain.met, q = G.pressure.met, k = G.cloud.met; if (m.hung > 1.6) this.note('rain-stop'); if (m.up > 1.6) this.note('rain-up'); if (m.step > 3.5) this.note('rain-step'); if (m.other > 1.6) this.note('rain-other'); if (m.red > 1.8) this.note('rain-red'); if (q.change > 0.8) this.note('baro-change'); if (q.thunder) this.note('thunder-self'); if (k.like > 1.6) this.note('cloud-like'); if (k.who > 2) this.note('cloud-who'); if (k.in > 0.8) this.note('cloud-in'); const a = G.above.met; if (a.crowd > 1.4) this.note('sun-crowd'); if (a.wave > 0.8) this.note('sun-wave'); if (a.ring > 2.2) this.note('sun-ring'); if (a.you > 1.4) this.note('sun-you'); }
    { const m = G.sensor.met; if (m.other > 2.5) this.note('dark-other'); if (m.here > 1.2) this.note('dark-here'); if (m.meet) this.note('dark-meet'); if (m.ran > 1) this.note('dark-ran'); if (this.night >= 0 && G.time - this.night > 2.5) { this.night = -1; this.note('dark-gone'); } }
    { const m = G.kept.met, k = R?.kept; if (m.shut > 1.5) this.note('kept-in'); if (m.out) this.note('kept-out'); if (m.in > 0.6) this.note('st-in'); if (m.left > 0.6) this.note('st-left'); if (k && this.stay > 1.2) { if (k.k === 'today') this.note('st-today'); else if (SCENES_KEPT.includes(k.k)) this.note('st-kept', SCENES_KEPT.indexOf(k.k)); } }
    { const m = G.dance.met, a = G.board.met, l = G.breath.met, u = G.village.met, e = G.tea.met; { const q = G.band.met; if (q.look > 1) this.note('band-look'); if (q.empty > 1.2) this.note('band-gone'); if (q.still > 1.5) this.note('band-still'); if (q.tape > 1.5) this.note('band-tape'); } if (a.look > 1.5) this.note('board-look'); if (a.all > 1) this.note('board-all'); if (m.still) this.note('dance-still'); if (m.glass > 2) this.note('dance-glass'); if (m.asked > 0.9) this.note('dance-asked'); if (m.you > 1.6) this.note('dance-you'); if (m.all > 1) this.note('dance-all'); if (m.among > 5) this.note('dance-among'); if (m.after > 3) this.note('dance-after'); if (e.five) this.note('tea-five'); if (e.guests > 3) this.note('tea-guests'); if (G.fans.met.look > 2.6) this.note('fans-look'); if (G.fans.met.all > 1.6) this.note('fans-all'); if (G.hourly.met.out > 1.3) this.note('cuckoo-out');
      const h = G.deep.met; if (h.in) this.note('hole-in'); if (h.most >= 20) this.note('hole-most'); if (h.out) this.note('hole-out'); if (h.back) this.note('hole-ball'); if (h.falls > 2.5) this.note('hole-chair'); if (h.beside > 1.2) this.note('hole-beside'); if (h.up) this.note('hole-up'); if (h.sunk) this.note('sunk'); if (h.floors >= 8) this.note('sunk-many'); if (h.sky) this.note('sunk-sky'); if (h.round) this.note('sunk-round'); if (G.deep.brink.met.who) this.note('sunk-who');
      const i = G.belt.met, w = G.belt.riders.met; if (i.in) this.note('belt'); if (i.out) this.note('belt-out'); if (i.most >= 10) this.note('belt-most'); if (i.load > 0.8) this.note('belt-thing'); if (w.again > 1.2) this.note('belt-again'); if (w.times > 1) this.note('belt-other'); if (w.you > 0.9) this.note('belt-you');
      const o = G.upside, q = o.folk.met, f = G.soles.met; if (o.met.sec > 2) this.note('up'); if (o.on && !o.inside && R?.hall && this.stay > 2) this.note('up-' + b); if (o.met.back) this.note('up-back'); if (f.above > 1) this.note('up-feet'); if (f.track > 1) this.note('up-track'); if (q.ran) this.note('up-who'); if (q.self > 3) this.note('up-you');
      const F = G.tiers.met; if (h.floor) this.note('tier'); if (h.floor >= 8) this.note('tier-most'); if (F.walk > 2.5) this.note('tier-walk'); if (F.look > 0.7) this.note('tier-look'); if (F.dark) this.note('tier-dark'); if (F.me > 1.2) this.note('tier-you');
      const D = G.plunge.met, O = G.poolside.met; if (D.sec > 3) this.note('dip'); if (D.up > 3) this.note('dip-up'); if (this.came && !G.plunge.on && R?.hall && this.stay > 1) { this.note(this.came === 'back' ? 'dip-back' : 'dip-out'); this.came = ''; } if (O.chair > 0.9) this.note('dip-chair'); if (O.feet > 1.6) this.note('dip-feet'); if (O.up) this.note('dip-shy'); if (O.rim > 1.2) this.note('dip-rim'); if (O.many > 1.5) this.note('dip-many'); if (O.call) this.note('dip-phone');
      if (l.held > 3) this.note('living-held'); if (l.who > 1.4) this.note('living-who'); if (u.out > 3) this.note('mush-out'); if (u.still > 3) this.note('mush-still'); if (u.up) this.note('mush-up'); if (u.picked > 1) this.note('mush-picked'); }
    { const m = G.ride.met; if (m.long > 45) this.note('ride-long'); if (m.wrong > 4) this.note('ride-wrong'); if (m.who > 0.8) this.note('ride-who'); if (m.back) this.note('ride-back'); if (m.thing > 0.8) this.note('ride-thing'); if (m.turned) this.note('ride-turned'); if (m.film > 6) this.note('ride-film'); if (m.end) this.note('ride-end'); if (m.alone > 1.5) this.note('ride-alone'); if (m.up > 4) this.note('ride-up'); if (m.hush) this.note('ride-hush'); }
    { const m = G.snow.met; if (m.touch) this.note('snow-touch'); if (m.lone > 1) this.note('snow-lone'); if (m.went > 4) this.note('snow-went'); if (G.soles.met.old > 1.5) this.note('snow-track'); }
    { const m = G.left.met, w = G.swing.met, q = G.seats.met; if (m.chair > 0.8) this.note('left-chair'); if (m.door > 0.7) this.note('left-door'); if (m.disc > 1) this.note('left-disc'); if (m.ball > 0.8) this.note('left-ball'); if (m.swing > 1) this.note('left-swing'); if (m.row > 2) this.note('left-row'); if (m.all > 4) this.note('left-many'); if (m.sat > 3) this.note('left-sat'); if (w.held > 0.6) this.note('left-held'); if (w.through > 1) this.note('left-through'); if (q.pass > 2) this.note('seats-pass'); if (q.all > 14) this.note('seats-all'); }
    { const m = G.rotor.met; if (m.through) this.note('round'); if (Math.max(m.row, G.rotor.row) > 2) this.note('round-row'); if (m.itself > 0.8) this.note('round-self'); if (m.round > 2) this.note('round-long'); if (m.ahead > 0.6) this.note('round-ahead'); if (m.hands > 0.7) this.note('round-hands'); }
    { const l = G.lift.met; if (l.ride) this.note('lift-goes'); if (l.itself > 1.2) this.note('uncalled'); if (l.brick > 1.6) this.note('bricked'); if (l.back > 1.7) this.note('turned'); if (l.out > 0.9) this.note('theirs'); if (l.you > 0.9) this.note('floor-you'); if (l.row > 3) this.note('stayed'); }
    { const w = G.watch.met; if (w.done > 2.4) this.note('done'); if (w.count > 5) this.note('count'); if (w.next > 2.6) this.note('next'); if (G.watch.did) this.note('did'); if (w.lone > 1.6) this.note('lone'); if (w.tail > 3) this.note('tail'); if (w.wiped > 1.5) this.note('wiped'); if (w.soon > 2.5) this.note('soon'); }
    const m = G.others.met; if (m.same > 1.6) this.note('same'); if (m.ahead > 2.5) this.note('ahead'); if (m.water > 1.2) this.note('water'); if (m.over > 0.9) this.note('over'); if (s.fMat[c] === M.nothing && !s.deep && !s.belt) { const n = (this.looked.get('edge') ?? 0) + step; this.looked.set('edge', n); if (n > 1.4) this.note('edge'); } if (G.size.inside > 1.8) this.note('small'); if (G.scribe.read > 3) this.note('written'); if (G.playback.met.still > 1.6) this.note('playback'); if (G.playback.met.back > 0.9) this.note('noticed'); if (G.playback.met.you > 1.3) this.note('filmed'); if (G.playback.met.now > 1.5) this.note('justnow'); if (G.playback.met.beside > 1.2) this.note('behindyou'); if (m.crowd > 1.4) this.note('crowd'); if (m.glass > 1.4) this.note('glass'); const o = G.across.met; if (o.who > 2.4) this.note('who'); if (o.hand > 1.4) this.note('palm'); if (o.were > 1.6) this.note('were'); if (o.row > 1.3) this.note('row'); if (o.feet > 2.2) this.note('feet'); if (o.dark > 1.2) this.note('dark'); if (o.call > 7) this.note('call'); if (this.only) this.alone(s, step);
    if (this.faced.length) { if (this.faced.some((q) => G.vis.has(q)) && (this.looked.set('faced', (this.looked.get('faced') ?? 0) + step), this.looked.get('faced')! > 1.4)) { this.note('faced'); this.faced = []; } }
    if (G.size.went) this.note('through');
    if ((this.looked.get('well') ?? 0) >= 2) this.note('well'); if (this.looked.get('turn') && s.tags.head && !G.P.winding && !inShaft(s, c)) { this.looked.delete('turn'); this.note('turn'); }
  }
}
/** for the tests: what is found by looking at it. Everything else has to be noted by somebody */
export const LOOKED_AT = new Set(THINGS.filter((t) => t.type).map((t) => t.id));
