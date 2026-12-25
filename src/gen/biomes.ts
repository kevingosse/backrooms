/** Architectural dialects. Numbers here steer the generator; none of them contain any prefabricated layout. */
import { E_DOOR, E_HALF, E_OPEN, E_TALL, E_WIDE } from '../world/sheet.ts';
import { M } from '../world/mats.ts';

export type W<T> = readonly (readonly [T, number])[];
export interface Biome {
  name: string;
  /** [wall, floor, ceiling] combinations */
  skins: W<readonly [number, number, number]>;
  ceil: W<number>;
  /** the same for rooms whose ceiling does not shine, in places where others do */
  under?: W<number>;
  /** [min w, max w, min h, max h, kind] */
  sizes: W<readonly [number, number, number, number, string]>;
  /** opening kind and width range */
  doors: W<readonly [number, number, number]>;
  styles: W<string>;
  spine: number; spineW: W<number>;
  /** how often there is a hall in the middle of it, see halls.ts */
  vast: number;
  fill: number; loops: number;
  light: { type: W<string>; px: W<number>; pz: W<number>; int: [number, number]; col: number; dead: number };
  /** fog colour (linear) and density per metre */
  fog: [number, number, number, number];
  bright: number;
  sound: number;
  /** water: what it takes out of the light per metre, how much of the ripples of light, and what it adds */
  water?: readonly [number, number, number, number, number, number, number];
}
/** in a hall the air is clearer than in the rooms by so much: what makes a hall is that one can see all of it */
export const THIN = 0.4;
export const CLEAR = [0.62, 0.085, 0.055, 1, 0.03, 0.13, 0.14] as const;

export const LOBBY = 0, OFFICE = 1, POOLS = 2, HOTEL = 3, UTILITY = 4, CLINIC = 5, HOME = 6, MALL = 7, PARKING = 8, SCHOOL = 9, STREET = 10, NIGHT = 11, AIRPORT = 12, METRO = 13, CINEMA = 14, STUDIO = 15, MUSEUM = 16, WEATHER = 17, STORAGE = 18;

export const BIOMES: Biome[] = [
  { // the one everybody knows
    name: 'lobby',
    skins: [[[M.wpYellow, M.carpetY, M.ceilY], 7], [[M.wpYellow2, M.carpetY, M.ceilY], 2], [[M.wpOchre, M.carpetO, M.ceilY], 2], [[M.wpMoss, M.carpetO, M.ceilY], 1.3]],
    ceil: [[270, 8], [255, 2], [240, 1.5], [330, 1.5], [225, 0.6], [480, 0.4]],
    sizes: [[[9, 17, 8, 15, 'hall'], 4], [[6, 10, 5, 9, 'room'], 4], [[3, 5, 3, 6, 'small'], 2], [[2, 3, 7, 16, 'passage'], 2], [[1, 2, 2, 3, 'closet'], 0.6]],
    doors: [[[E_OPEN, 2, 4], 3], [[E_WIDE, 1, 3], 5], [[E_OPEN, 1, 1], 2], [[E_DOOR, 1, 1], 1.5], [[E_TALL, 1, 2], 0.3]],
    styles: [['partitions', 6], ['open', 2], ['columns', 1.5], ['nested', 1.2], ['half', 1], ['fins', 1]],
    vast: 0.55, spine: 0.15, spineW: [[2, 3], [3, 1]], fill: 0.72, loops: 0.45,
    light: { type: [['troffer', 9], ['square', 1]], px: [[2, 4], [3, 3], [4, 1]], pz: [[2, 2], [3, 4], [4, 1]], int: [7.5, 9.5], col: 0, dead: 0.05 },
    fog: [0.30, 0.255, 0.135, 0.0085], bright: 1, sound: 0,
  },
  {
    name: 'office',
    skins: [[[M.paintWhite, M.carpetTile, M.ceilW], 4], [[M.paintGrey, M.carpetTileG, M.ceilW], 3], [[M.paintBlue, M.carpetTile, M.ceilW], 2], [[M.paintSand, M.carpetTileB, M.ceilW], 3], [[M.woodPanel, M.carpetTileG, M.ceilW], 0.7]],
    ceil: [[270, 7], [255, 2], [300, 2]],
    sizes: [[[8, 15, 8, 14, 'hall'], 3], [[4, 7, 4, 7, 'room'], 5], [[3, 4, 3, 4, 'small'], 3], [[1, 2, 6, 14, 'passage'], 2]],
    doors: [[[E_DOOR, 1, 1], 7], [[E_WIDE, 2, 3], 2], [[E_OPEN, 2, 2], 1]],
    styles: [['cubicles', 5], ['open', 4], ['columns', 1], ['partitions', 1], ['half', 1]],
    vast: 0.6, spine: 0.85, spineW: [[1, 2], [2, 5]], fill: 0.76, loops: 0.3,
    light: { type: [['square', 5], ['troffer', 4]], px: [[2, 2], [3, 5]], pz: [[2, 3], [3, 4]], int: [6.5, 8], col: 1, dead: 0.09 },
    fog: [0.36, 0.385, 0.39, 0.008], bright: 1.35, sound: 1,
  },
  {
    name: 'pools',
    skins: [[[M.poolWall, M.poolFloor, M.poolCeil], 4], [[M.poolBand, M.poolFloor, M.poolCeil], 1.6], [[M.tileWhite, M.poolFloor, M.poolCeil], 1.6], [[M.tileAqua, M.poolFloor, M.poolCeil], 2.2], [[M.poolBlue, M.poolFloor, M.poolCeil], 0.8]],
    ceil: [[330, 4], [420, 4], [270, 2], [600, 1.2]],
    sizes: [[[10, 18, 9, 15, 'hall'], 6], [[5, 9, 5, 9, 'room'], 3], [[2, 3, 6, 14, 'passage'], 3], [[3, 4, 3, 4, 'small'], 1]],
    doors: [[[E_OPEN, 2, 5], 4], [[E_WIDE, 1, 3], 3], [[E_TALL, 1, 3], 4]],
    styles: [['pool', 9], ['columns', 2], ['open', 1], ['fins', 1]],
    vast: 0.92, spine: 0.2, spineW: [[2, 3], [3, 2]], fill: 0.72, loops: 0.5,
    light: { type: [['lightbox', 6], ['slot', 3]], px: [[3, 5], [4, 2]], pz: [[3, 5], [4, 2]], int: [7, 8.5], col: 2, dead: 0 },
    fog: [0.33, 0.80, 0.80, 0.016], bright: 1.6, sound: 2,
  },
  {
    name: 'hotel',
    skins: [[[M.damaskRed, M.hotelCarpet, M.ceilPlaster], 4], [[M.damaskCream, M.hotelCarpet, M.ceilPlaster], 3], [[M.damaskGreen, M.hotelCarpetT, M.ceilPlaster], 2.4]],
    ceil: [[255, 7], [240, 3], [330, 1]],
    sizes: [[[4, 7, 4, 7, 'room'], 4], [[8, 13, 7, 11, 'hall'], 1.5], [[2, 2, 9, 22, 'passage'], 5], [[2, 3, 2, 4, 'small'], 2]],
    doors: [[[E_DOOR, 1, 1], 5], [[E_WIDE, 2, 2], 3], [[E_OPEN, 2, 2], 1]],
    styles: [['open', 6], ['columns', 1.4], ['fins', 0.8]],
    vast: 0.4, spine: 1, spineW: [[2, 6], [1, 1]], fill: 0.7, loops: 0.25,
    light: { type: [['downlight', 6], ['dome', 3]], px: [[2, 3], [3, 4]], pz: [[2, 3], [3, 4]], int: [108, 142], col: 3, dead: 0.08 },
    fog: [0.080, 0.045, 0.028, 0.012], bright: 1.12, sound: 3,
  },
  {
    name: 'utility',
    skins: [[[M.concWall, M.concFloor, M.concCeil], 6], [[M.brickWall, M.concFloor, M.concCeil], 1.6]],
    ceil: [[300, 5], [330, 3], [255, 2], [540, 0.8]],
    sizes: [[[10, 18, 9, 16, 'hall'], 4], [[4, 8, 4, 8, 'room'], 3], [[2, 2, 8, 20, 'passage'], 4], [[1, 1, 5, 12, 'passage'], 2]],
    doors: [[[E_WIDE, 1, 3], 4], [[E_OPEN, 2, 4], 3], [[E_DOOR, 1, 1], 3]],
    styles: [['columns', 7], ['open', 2], ['partitions', 1]],
    vast: 0.6, spine: 0.6, spineW: [[2, 4], [1, 2]], fill: 0.7, loops: 0.35,
    light: { type: [['batten', 8]], px: [[3, 3], [4, 4], [5, 2]], pz: [[3, 3], [4, 3], [6, 2]], int: [20, 30], col: 1, dead: 0.2 },
    fog: [0.055, 0.060, 0.058, 0.016], bright: 0.9, sound: 4, water: [13, 10, 10.5, 0.02, 0.0012, 0.0024, 0.0022],
  },
  {
    name: 'clinic',
    skins: [[[M.twoTone, M.vctGreen, M.ceilW], 6], [[M.paintPink, M.vctPink, M.ceilW], 1.6], [[M.paintTeal, M.vctGreen, M.ceilW], 1.2]],
    ceil: [[285, 6], [270, 3], [345, 1]],
    sizes: [[[4, 7, 5, 8, 'room'], 5], [[2, 3, 9, 22, 'passage'], 5], [[3, 4, 3, 4, 'small'], 2], [[8, 13, 7, 11, 'hall'], 1.4]],
    doors: [[[E_DOOR, 1, 1], 6], [[E_WIDE, 2, 2], 3], [[E_TALL, 2, 2], 1]],
    styles: [['open', 6], ['columns', 1], ['half', 1.5], ['nested', 0.7]],
    vast: 0.45, spine: 1, spineW: [[2, 6], [3, 2]], fill: 0.72, loops: 0.28,
    light: { type: [['troffer', 6], ['square', 2]], px: [[2, 3], [3, 4]], pz: [[2, 3], [3, 4]], int: [6.5, 8.5], col: 5, dead: 0.1 },
    fog: [0.20, 0.23, 0.18, 0.009], bright: 0.95, sound: 1,
  },
  {
    name: 'home',
    skins: [[[M.homeWall, M.homeFloor, M.homeCeil], 4], [[M.homeWallP, M.carpetRed, M.homeCeil], 1.5], [[M.homeWall, M.carpetY, M.homeCeil], 2]],
    ceil: [[240, 6], [255, 4]],
    sizes: [[[3, 5, 3, 6, 'room'], 7], [[5, 8, 5, 7, 'room'], 3], [[1, 1, 4, 9, 'passage'], 3], [[2, 3, 2, 3, 'small'], 2]],
    doors: [[[E_DOOR, 1, 1], 8], [[E_WIDE, 1, 2], 2]],
    styles: [['open', 8], ['half', 0.8]],
    vast: 0.35, spine: 0.35, spineW: [[1, 5]], fill: 0.74, loops: 0.35,
    light: { type: [['dome', 9]], px: [[3, 4], [4, 4]], pz: [[3, 4], [4, 4]], int: [90, 122], col: 3, dead: 0.14 },
    fog: [0.13, 0.095, 0.058, 0.009], bright: 1.2, sound: 5,
  },
  { // all the shops there are, and none of them open
    name: 'mall',
    skins: [[[M.mallWall, M.mallFloor, M.mallCeil], 5], [[M.mallWallC, M.mallFloorG, M.mallCeil], 2.4], [[M.mallWallP, M.mallFloorP, M.mallCeil], 2.4], [[M.mallWall, M.mallFloorG, M.mallCeil], 1.6]],
    ceil: [[330, 4], [420, 4], [480, 1.6], [285, 1.2]],
    sizes: [[[9, 16, 8, 14, 'hall'], 3], [[5, 9, 5, 8, 'room'], 4], [[4, 5, 10, 22, 'passage'], 5], [[2, 3, 6, 12, 'passage'], 1.2], [[3, 4, 3, 4, 'small'], 1]],
    doors: [[[E_OPEN, 2, 5], 4], [[E_WIDE, 2, 3], 3], [[E_TALL, 2, 3], 3], [[E_DOOR, 1, 1], 1]],
    styles: [['open', 5], ['columns', 3], ['fins', 0.6]],
    vast: 0.92, spine: 0.55, spineW: [[4, 3], [5, 2], [3, 1.5]], fill: 0.74, loops: 0.5,
    light: { type: [['square', 4], ['slot', 3]], px: [[3, 4], [4, 2]], pz: [[3, 4], [4, 2]], int: [7, 9], col: 1, dead: 0.03 },
    fog: [0.42, 0.52, 0.43, 0.010], bright: 1.35, sound: 2,
  },
  { // a field of lines, under the ground
    name: 'car park',
    skins: [[[M.parkR, M.parkFloor, M.concCeil], 3], [[M.parkB, M.parkFloor, M.concCeil], 3], [[M.parkG, M.parkFloor, M.concCeil], 2.4], [[M.parkY, M.parkFloor, M.concCeil], 1.6]],
    ceil: [[255, 5], [240, 2.4], [285, 3], [330, 1]],
    sizes: [[[12, 20, 10, 16, 'hall'], 5], [[5, 8, 5, 8, 'room'], 1.6], [[4, 5, 9, 20, 'passage'], 3], [[2, 2, 4, 10, 'passage'], 1.6], [[3, 4, 3, 5, 'small'], 1]],
    doors: [[[E_OPEN, 3, 5], 4], [[E_WIDE, 2, 4], 2], [[E_DOOR, 1, 1], 2.4]],
    styles: [['columns', 6], ['open', 2]],
    vast: 0.95, spine: 0.3, spineW: [[3, 2], [4, 3], [2, 1]], fill: 0.74, loops: 0.4,
    light: { type: [['batten', 8]], px: [[3, 3], [4, 4]], pz: [[3, 2], [4, 4], [6, 1]], int: [18, 25], col: 1, dead: 0.12 },
    fog: [0.085, 0.092, 0.080, 0.014], bright: 1.0, sound: 4, water: [13, 10, 10.5, 0.02, 0.0012, 0.0024, 0.0022],
  },
  { // small tables in rows, and it is after four
    name: 'school',
    skins: [[[M.schoolWall, M.vctCream, M.ceilW], 5], [[M.schoolWallO, M.vctCream, M.ceilW], 2.4], [[M.schoolWall, M.vctBlue, M.ceilW], 2.4]],
    ceil: [[285, 5], [300, 3], [345, 2]],
    sizes: [[[6, 9, 6, 8, 'room'], 6], [[3, 4, 10, 24, 'passage'], 5], [[9, 15, 8, 13, 'hall'], 1.4], [[3, 4, 3, 4, 'small'], 1.2]],
    doors: [[[E_DOOR, 1, 1], 6], [[E_WIDE, 2, 2], 3], [[E_OPEN, 2, 3], 1]],
    styles: [['open', 8], ['columns', 1]],
    vast: 0.85, spine: 1, spineW: [[3, 5], [2, 1.6]], fill: 0.74, loops: 0.3,
    light: { type: [['troffer', 6], ['square', 2]], px: [[2, 2], [3, 5]], pz: [[2, 3], [3, 4]], int: [6.5, 8.5], col: 1, dead: 0.05 },
    fog: [0.37, 0.37, 0.31, 0.009], bright: 1.15, sound: 1,
  },
  { // outside, as far as anybody remembers it. It has a ceiling
    name: 'street',
    skins: [[[M.skyFence, M.lawn, M.skyPanelS], 4], [[M.skyHedge, M.lawn, M.skyPanelS], 3], [[M.skyWall, M.paving, M.skyPanelS], 1.6], [[M.homeWall, M.homeFloor, M.homeCeil], 2], [[M.homeWallP, M.carpetRed, M.homeCeil], 0.8]],
    ceil: [[300, 4], [330, 4], [420, 2], [270, 1]], under: [[240, 5], [255, 3]],
    sizes: [[[6, 10, 6, 10, 'room'], 5], [[10, 17, 9, 14, 'hall'], 3], [[2, 3, 8, 18, 'passage'], 4], [[3, 5, 3, 5, 'small'], 1.6]],
    doors: [[[E_OPEN, 1, 2], 3], [[E_WIDE, 1, 2], 3], [[E_DOOR, 1, 1], 4]],
    styles: [['open', 8]],
    vast: 0.95, spine: 0.35, spineW: [[2, 4], [3, 2]], fill: 0.74, loops: 0.4,
    light: { type: [['dome', 9]], px: [[3, 4], [4, 4]], pz: [[3, 4], [4, 4]], int: [90, 122], col: 3, dead: 0.1 },
    fog: [1.06, 1.17, 1.24, 0.004], bright: 2.0, sound: 1,
  },
  { // the same, with the light off
    name: 'night',
    skins: [[[M.nightFence, M.lawn, M.nightPanelS], 4], [[M.nightHedge, M.lawn, M.nightPanelS], 3], [[M.nightWall, M.paving, M.nightPanelS], 1.6], [[M.homeWall, M.homeFloor, M.homeCeil], 1.6], [[M.homeWallP, M.carpetRed, M.homeCeil], 0.8]],
    ceil: [[300, 4], [330, 4], [420, 2], [270, 1]], under: [[240, 5], [255, 3]],
    sizes: [[[6, 10, 6, 10, 'room'], 5], [[10, 17, 9, 14, 'hall'], 3], [[2, 3, 8, 18, 'passage'], 4], [[3, 5, 3, 5, 'small'], 1.6]],
    doors: [[[E_OPEN, 1, 2], 3], [[E_WIDE, 1, 2], 3], [[E_DOOR, 1, 1], 4]],
    styles: [['open', 8]],
    vast: 0.95, spine: 0.35, spineW: [[2, 4], [3, 2]], fill: 0.74, loops: 0.4,
    light: { type: [['dome', 9]], px: [[3, 4], [4, 4]], pz: [[3, 4], [4, 4]], int: [60, 90], col: 3, dead: 0.2 },
    fog: [0.014, 0.021, 0.036, 0.008], bright: 1.7, sound: 1,
  },
  { // a very large room for waiting. Everybody in it is early
    name: 'airport',
    skins: [[[M.airWall, M.airCarpet, M.airCeil], 5], [[M.airWallB, M.airCarpet, M.airCeil], 2], [[M.airWall, M.airCarpetG, M.airCeil], 2], [[M.airWallB, M.airCarpetP, M.airCeil], 1.4], [[M.airWall, M.airFloor, M.airCeil], 3]],
    ceil: [[330, 5], [390, 3], [285, 1.4], [480, 1]],
    sizes: [[[9, 16, 8, 14, 'hall'], 4], [[5, 9, 5, 8, 'room'], 4], [[4, 5, 11, 24, 'passage'], 5], [[2, 3, 6, 14, 'passage'], 1.4], [[3, 4, 3, 4, 'small'], 1]],
    doors: [[[E_OPEN, 2, 5], 5], [[E_WIDE, 2, 3], 3], [[E_TALL, 2, 3], 2], [[E_DOOR, 1, 1], 1]],
    styles: [['open', 7], ['columns', 2]],
    vast: 0.92, spine: 0.6, spineW: [[4, 4], [5, 2], [3, 1.5]], fill: 0.74, loops: 0.5,
    light: { type: [['slot', 5], ['square', 2]], px: [[3, 4], [4, 2]], pz: [[3, 4], [4, 2]], int: [7, 8.5], col: 1, dead: 0.03 },
    fog: [0.35, 0.39, 0.41, 0.005], bright: 1.3, sound: 2,
  },
  { // under everything else there are corridors, and all of them lead to a train
    name: 'metro',
    skins: [[[M.metroG, M.metroFloor, M.metroCeil], 4], [[M.metroR, M.metroFloorD, M.metroCeil], 3], [[M.metroW, M.metroFloorD, M.metroCeil], 3], [[M.metroB, M.metroFloor, M.metroCeil], 2.4], [[M.metroY, M.metroFloorD, M.metroCeil], 2]],
    ceil: [[270, 5], [285, 4], [330, 3], [255, 1.4]],
    sizes: [[[2, 3, 9, 24, 'passage'], 6], [[3, 4, 8, 20, 'passage'], 5], [[8, 14, 7, 12, 'hall'], 3], [[4, 7, 4, 7, 'room'], 3], [[3, 4, 3, 4, 'small'], 1]],
    doors: [[[E_OPEN, 2, 4], 6], [[E_WIDE, 2, 3], 2], [[E_TALL, 2, 3], 1.4], [[E_DOOR, 1, 1], 1]],
    styles: [['open', 6], ['columns', 3]],
    vast: 0.94, spine: 0.65, spineW: [[3, 4], [2, 3], [4, 2]], fill: 0.72, loops: 0.5,
    light: { type: [['batten', 6], ['slot', 3]], px: [[2, 3], [3, 4]], pz: [[3, 4], [4, 3]], int: [9, 12], col: 1, dead: 0.07 },
    fog: [0.2, 0.215, 0.2, 0.008], bright: 1.15, sound: 4,
  },
  { // a house around one wall. Everything in it leads there, and once one has seen it one has to go
    name: 'cinema',
    skins: [[[M.cineHall, M.cineCarpet, M.cineCeil], 5], [[M.cineHallN, M.cineCarpet, M.cineCeil], 2.4], [[M.cineHallO, M.cineCarpetR, M.cineCeil], 1.8], [[M.cineRed, M.cineCarpetR, M.cineCeil], 1.4]],
    ceil: [[285, 5], [330, 3], [255, 1.6], [420, 1]],
    sizes: [[[2, 3, 9, 22, 'passage'], 5], [[3, 4, 9, 18, 'passage'], 3], [[8, 14, 7, 12, 'hall'], 3], [[5, 8, 5, 8, 'room'], 4], [[3, 4, 3, 4, 'small'], 1]],
    doors: [[[E_WIDE, 2, 3], 5], [[E_DOOR, 1, 1], 3], [[E_OPEN, 2, 3], 2], [[E_TALL, 2, 3], 1.4]],
    styles: [['open', 7], ['columns', 2]],
    vast: 0.94, spine: 0.6, spineW: [[2, 4], [3, 4]], fill: 0.72, loops: 0.45,
    light: { type: [['downlight', 1]], px: [[2, 4], [3, 2]], pz: [[2, 4], [3, 2]], int: [68, 92], col: 3, dead: 0.03 },
    fog: [0.022, 0.012, 0.014, 0.01], bright: 1.05, sound: 3,
  },
  { // where all of it is made. There is light only on what somebody is looking at
    name: 'studio',
    skins: [[[M.backWall, M.stageFloor, M.concCeil], 5], [[M.backBrick, M.concFloor, M.concCeil], 3], [[M.backWall, M.concFloor, M.concCeil], 2]],
    ceil: [[285, 5], [330, 3], [255, 1.6], [420, 1]],
    sizes: [[[2, 3, 8, 20, 'passage'], 5], [[6, 10, 6, 9, 'hall'], 3], [[4, 7, 4, 7, 'room'], 5], [[3, 4, 3, 4, 'small'], 1.4]],
    doors: [[[E_WIDE, 2, 3], 4], [[E_DOOR, 1, 1], 5], [[E_OPEN, 2, 3], 1.4], [[E_TALL, 2, 3], 2]],
    styles: [['open', 7], ['columns', 1.4]],
    vast: 0.96, spine: 0.6, spineW: [[2, 4], [3, 3]], fill: 0.7, loops: 0.45,
    light: { type: [['batten', 1]], px: [[3, 4], [4, 2]], pz: [[3, 4], [4, 2]], int: [15, 20], col: 1, dead: 0.09 },
    fog: [0.045, 0.045, 0.05, 0.011], bright: 1.1, sound: 4,
  },
  { // where it is shown to people who have not been there
    name: 'museum',
    skins: [[[M.galWall, M.galFloor, M.galCeil], 6], [[M.colWall, M.colFloor, M.galCeil], 1.8], [[M.colWallR, M.galFloor, M.galCeil], 1.6]],
    ceil: [[330, 5], [390, 3], [285, 2], [480, 1]],
    sizes: [[[6, 11, 6, 10, 'hall'], 5], [[5, 8, 5, 7, 'room'], 5], [[3, 4, 9, 18, 'passage'], 4], [[3, 4, 3, 4, 'small'], 1]],
    doors: [[[E_OPEN, 2, 3], 3], [[E_WIDE, 2, 3], 4], [[E_TALL, 2, 3], 4], [[E_DOOR, 1, 1], 1.6]],
    styles: [['open', 9], ['columns', 0.6]],
    vast: 0.96, spine: 0.5, spineW: [[3, 4], [4, 3]], fill: 0.74, loops: 0.5,
    light: { type: [['slot', 1]], px: [[3, 4], [2, 1.4]], pz: [[3, 4], [2, 1.4]], int: [7.5, 9.5], col: 1, dead: 0.02 },
    fog: [0.1, 0.105, 0.112, 0.004], bright: 1.25, sound: 2,
  },
  { // where the weather is made. A room for each kind, and all of it indoors
    name: 'weather',
    skins: [[[M.coldWall, M.coldFloor, M.coldCeil], 6], [[M.coldWallB, M.coldFloor, M.coldCeil], 2.6]],
    ceil: [[285, 5], [330, 3], [255, 1.6], [390, 1.4]],
    sizes: [[[2, 3, 9, 20, 'passage'], 4], [[6, 10, 6, 9, 'hall'], 4], [[4, 7, 4, 7, 'room'], 5], [[3, 4, 3, 4, 'small'], 1.4]],
    doors: [[[E_WIDE, 2, 3], 4], [[E_DOOR, 1, 1], 5], [[E_TALL, 2, 3], 2], [[E_OPEN, 2, 3], 1]],
    styles: [['open', 8], ['columns', 0.8]],
    vast: 0.96, spine: 0.55, spineW: [[2, 4], [3, 3]], fill: 0.72, loops: 0.45,
    light: { type: [['batten', 1]], px: [[3, 4], [4, 2]], pz: [[3, 4], [4, 2]], int: [18, 24], col: 1, dead: 0.03 },
    fog: [0.3, 0.33, 0.35, 0.007], bright: 1.2, sound: 4,
  },
  { // Whatever is not needed at the moment is kept here, and that goes for rooms as well. See store.ts
    name: 'storage',
    skins: [[[M.ribWall, M.storeFloor, M.coldCeil], 1]],
    ceil: [[285, 6], [300, 2.4], [330, 1]],
    sizes: [[[2, 2, 11, 24, 'passage'], 6], [[3, 3, 10, 22, 'passage'], 2.4], [[4, 7, 5, 7, 'room'], 1.4], [[3, 4, 3, 4, 'small'], 0.6]],
    doors: [[[E_OPEN, 2, 2], 5], [[E_WIDE, 2, 2], 3], [[E_DOOR, 1, 1], 1.4]],
    styles: [['open', 1]],
    vast: 0.62, spine: 0.85, spineW: [[2, 5], [3, 1.6]], fill: 0.56, loops: 0.5,
    light: { type: [['batten', 1]], px: [[3, 4], [4, 2]], pz: [[3, 4], [4, 2]], int: [17, 23], col: 1, dead: 0.03 },
    fog: [0.27, 0.29, 0.31, 0.006], bright: 1.2, sound: 4,
  },
];
/** which dialects bleed into which */
export const NEIGHBOURS: W<number>[] = [
  [[LOBBY, 5], [OFFICE, 2], [POOLS, 1.6], [HOTEL, 1.5], [UTILITY, 1.4], [CLINIC, 1.2], [HOME, 1.2], [MALL, 1.5], [PARKING, 1.3], [SCHOOL, 1.6], [STREET, 1.4], [NIGHT, 0.9], [AIRPORT, 1.5], [METRO, 1.8], [CINEMA, 1.8], [STUDIO, 1.8], [MUSEUM, 1.8], [WEATHER, 1.8], [STORAGE, 1.8]],
  [[OFFICE, 4], [LOBBY, 3], [CLINIC, 2], [UTILITY, 1.5], [HOTEL, 1], [PARKING, 1.6], [SCHOOL, 1.4], [AIRPORT, 1.2], [METRO, 1.4], [STUDIO, 1.2], [MUSEUM, 1.2], [WEATHER, 1.2], [STORAGE, 1.4]],
  [[POOLS, 4], [LOBBY, 3], [UTILITY, 1.5], [CLINIC, 1.2], [HOTEL, 1], [MALL, 1.4], [METRO, 1], [WEATHER, 2]],
  [[HOTEL, 4], [LOBBY, 3], [HOME, 2], [POOLS, 1], [OFFICE, 1], [MALL, 1], [AIRPORT, 1.2], [CINEMA, 2], [STUDIO, 1], [MUSEUM, 1.6], [STORAGE, 1.2]],
  [[UTILITY, 3], [LOBBY, 3], [OFFICE, 1.4], [POOLS, 1.6], [CLINIC, 1], [PARKING, 2], [NIGHT, 1.2], [METRO, 2.2], [STUDIO, 1.6], [WEATHER, 2], [STORAGE, 2.2]],
  [[CLINIC, 4], [LOBBY, 3], [OFFICE, 2], [UTILITY, 1], [HOME, 1], [SCHOOL, 2], [WEATHER, 1.4]],
  [[HOME, 4], [LOBBY, 3], [HOTEL, 2], [CLINIC, 1], [SCHOOL, 1.4], [STREET, 2.4], [NIGHT, 1.8], [STUDIO, 1.2], [MUSEUM, 1.2], [STORAGE, 1.8]],
  [[MALL, 4], [LOBBY, 2.4], [PARKING, 2.4], [POOLS, 1.4], [OFFICE, 1], [HOTEL, 1], [STREET, 1], [AIRPORT, 1.8], [METRO, 1.6], [CINEMA, 2.4], [STUDIO, 1.2], [MUSEUM, 1.6], [STORAGE, 1.6]],
  [[PARKING, 4], [LOBBY, 2.4], [MALL, 2], [UTILITY, 1.8], [OFFICE, 1.4], [STREET, 1.4], [NIGHT, 1.4], [AIRPORT, 1.6], [METRO, 1.6], [CINEMA, 1.2], [STORAGE, 2.2]],
  [[SCHOOL, 4], [LOBBY, 2.6], [CLINIC, 1.8], [POOLS, 1.3], [HOME, 1.2], [OFFICE, 1.2], [STREET, 1.4]],
  [[STREET, 4], [HOME, 2.6], [LOBBY, 2.4], [PARKING, 1.6], [SCHOOL, 1.4], [MALL, 1.1], [NIGHT, 2], [METRO, 1], [STUDIO, 1.2], [MUSEUM, 1]],
  [[NIGHT, 4], [HOME, 2.6], [LOBBY, 2.4], [STREET, 2], [PARKING, 1.6], [UTILITY, 1.4], [AIRPORT, 1.2], [METRO, 1.2], [CINEMA, 1.2], [STUDIO, 1.2]],
  [[AIRPORT, 4], [LOBBY, 2.4], [MALL, 1.8], [PARKING, 1.6], [HOTEL, 1.2], [OFFICE, 1.2], [NIGHT, 1], [METRO, 1.8], [WEATHER, 1.6]],
  [[METRO, 4], [LOBBY, 2.4], [UTILITY, 2], [PARKING, 1.6], [AIRPORT, 1.6], [MALL, 1.4], [OFFICE, 1.2], [STREET, 1], [NIGHT, 1], [CINEMA, 1.2]],
  [[CINEMA, 4], [LOBBY, 2.6], [MALL, 2.2], [HOTEL, 1.8], [PARKING, 1.4], [NIGHT, 1.4], [METRO, 1.2], [SCHOOL, 1], [STUDIO, 2.4], [MUSEUM, 1.4]],
  [[STUDIO, 4], [LOBBY, 2.4], [CINEMA, 2], [UTILITY, 1.6], [OFFICE, 1.4], [HOME, 1.2], [HOTEL, 1.1], [STREET, 1.2], [MALL, 1], [MUSEUM, 1.6], [WEATHER, 1.8], [STORAGE, 1.8]],
  [[MUSEUM, 4], [LOBBY, 2.4], [SCHOOL, 1.6], [HOTEL, 1.4], [STUDIO, 1.6], [OFFICE, 1.2], [MALL, 1.2], [CINEMA, 1.1], [HOME, 1.2], [AIRPORT, 1.1], [CLINIC, 1], [WEATHER, 1.2], [STORAGE, 1.8]],
  [[WEATHER, 4], [LOBBY, 2.6], [UTILITY, 1.8], [POOLS, 1.6], [AIRPORT, 1.4], [STUDIO, 1.4], [CLINIC, 1.2], [OFFICE, 1.2], [MUSEUM, 1.2], [STREET, 1.2], [STORAGE, 1.2]],
  [[STORAGE, 4], [LOBBY, 2.4], [PARKING, 1.8], [UTILITY, 1.8], [HOME, 1.6], [MALL, 1.4], [MUSEUM, 1.4], [STUDIO, 1.4], [OFFICE, 1.2], [HOTEL, 1.2], [AIRPORT, 1], [WEATHER, 1]],
];
