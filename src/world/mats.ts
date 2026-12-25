/** Material table, shared by the light baker (average albedo) and the renderer (texture layer + look). */
import { V3, hex } from '../core/math.ts';

// texture layers, synthesised on the GPU at start-up (render/texgen.ts)
export const L = {
  wallpaper: 0, carpet: 1, ceiltile: 2, paint: 3, concrete: 4, pooltile: 5, carpettile: 6, woodfloor: 7,
  veneer: 8, hotelcarpet: 9, damask: 10, vct: 11, fabric: 12, metal: 13, turf: 14, brick: 15, siding: 16,
  stucco: 17, kids: 18, terrazzo: 19, fur: 20, stripes: 21, bigtile: 22, foliage: 23,
  mosaic: 24, glaze: 25, cloud: 26, plank: 27, shingle: 28, paving: 29, tarmac: 30, net: 31, aircarpet: 32, slat: 33,
  subway: 34, ballast: 35, tactile: 36, cinecarpet: 37, pleat: 38, hide: 39, sand: 40, panel: 41, shower: 42, snow: 43, rib: 44,
} as const;
export const LAYERS = 45;

export interface Mat {
  name: string; layer: number;
  /** linear albedo multiplier; neutral layers average 0.5 so tint*2 is applied in the shader */
  tint: V3;
  /** average linear albedo, for bounce light */
  avg: V3;
  rough: number; nrm: number;
  /** texture repeats per 1.2 m; must be an integer for anything aligned with the lattice */
  scale: number;
  /** 1 = aperiodic: blended with a second rotated sample so large floors do not visibly repeat */
  free: number;
  /** skirting board height in m and its colour, 0 = none */
  skirt: number; skirtCol: V3;
  /** strength of the macro stain noise */
  stain: number;
  /** fabric-like grazing sheen */
  sheen: number;
  /** wainscot height, 0 = none: below it the wall switches to `wains` material */
  wains: number; wainsMat: number;
  /** what lies on top of a low wall made of it, 0: the same */
  cap: number;
  /** a ceiling of backlit panels: how bright they are, 0 = an ordinary one. Takes the place of the skirting, which ceilings do not have */
  glow: number;
  /** what the edge of the next higher floor is made of where this is the lower one, 0 = like the walls */
  riser: number;
  /** nobody will ever see it: not worth much light */
  hidden: boolean;
  /** not there at all: something else is drawn where it would be, see Renderer.nested */
  none: boolean;
}

/** floors at least this smooth get a planar reflection */
export const GLOSSY = 0.65;
export const MATS: Mat[] = [];
const byName: Record<string, number> = {};

/** average colour of the layers that carry their own colours */
const OWN: Partial<Record<number, V3>> = {
  [L.hotelcarpet]: hex(0x6a2f2a), [L.kids]: hex(0x9fc3d8), [L.woodfloor]: hex(0x9a744c), [L.veneer]: hex(0x8a6442),
  [L.turf]: hex(0x3f6a35), [L.brick]: hex(0x8d5a48), [L.foliage]: hex(0x3c5a30), [L.cloud]: hex(0xb4d0ea), [L.aircarpet]: hex(0x4a5a6e), [L.cinecarpet]: hex(0x453c58),
};

function def(name: string, layer: number, color: number | null, o: Partial<Mat> = {}): number {
  const own = OWN[layer];
  const c: V3 = color === null ? [0.5, 0.5, 0.5] : hex(color);
  const m: Mat = {
    name, layer,
    tint: own && color === null ? [0.5, 0.5, 0.5] : own ? c : c,
    avg: own ? [own[0] * c[0] * 2, own[1] * c[1] * 2, own[2] * c[2] * 2] : c,
    rough: 0.9, nrm: 1, scale: 1, free: 0, skirt: 0, skirtCol: [0.5, 0.5, 0.5], stain: 1, sheen: 0, wains: 0, wainsMat: 0, cap: 0, glow: 0, riser: 0, hidden: false, none: false,
    ...o,
  };
  if (own && color === null) m.avg = own;
  MATS.push(m);
  byName[name] = MATS.length - 1;
  return MATS.length - 1;
}

const CREAM = hex(0xcfc39a), WHITE = hex(0xdcd9d0), DARKWOOD = hex(0x3a261a), GREYV = hex(0x4b4d50), BLACKV = hex(0x1f1f20);

export const M = {
  none: def('none', L.paint, 0x808080),
  // level 0
  wpYellow: def('wpYellow', L.wallpaper, 0xc9b574, { skirt: 0.095, skirtCol: CREAM, nrm: 0.8 }),
  wpYellow2: def('wpYellow2', L.stripes, 0xc6b57e, { skirt: 0.095, skirtCol: CREAM, nrm: 0.7 }),
  wpOchre: def('wpOchre', L.wallpaper, 0xb39a58, { skirt: 0.12, skirtCol: hex(0x9c8a5a), nrm: 0.8 }),
  wpMoss: def('wpMoss', L.damask, 0xa7a673, { skirt: 0.095, skirtCol: CREAM, nrm: 0.7 }),
  carpetY: def('carpetY', L.carpet, 0xa08b5c, { free: 1, sheen: 0.6, nrm: 1.1 }),
  carpetO: def('carpetO', L.carpet, 0x8c7446, { free: 1, sheen: 0.6, nrm: 1.1 }),
  ceilY: def('ceilY', L.ceiltile, 0xd8cfae, { nrm: 1 }),
  // office
  paintWhite: def('paintWhite', L.paint, 0xd3d2cb, { skirt: 0.1, skirtCol: GREYV, nrm: 0.8 }),
  paintGrey: def('paintGrey', L.paint, 0xb4b8b8, { skirt: 0.1, skirtCol: BLACKV, nrm: 0.8 }),
  paintBlue: def('paintBlue', L.paint, 0x9fb0bd, { skirt: 0.1, skirtCol: GREYV, nrm: 0.8 }),
  carpetTile: def('carpetTile', L.carpettile, 0x748090, { sheen: 0.4 }),
  carpetTileG: def('carpetTileG', L.carpettile, 0x84857f, { sheen: 0.4 }),
  ceilW: def('ceilW', L.ceiltile, 0xdadbd6),
  // pools
  poolWall: def('poolWall', L.pooltile, 0xe8eeec, { rough: 0.22, stain: 0.05, nrm: 1 }),
  poolFloor: def('poolFloor', L.mosaic, 0xdde6e3, { rough: 0.25, stain: 0.08, nrm: 1 }),
  poolBlue: def('poolBlue', L.pooltile, 0xa3d8dc, { rough: 0.22, stain: 0.05, nrm: 1 }),
  poolCeil: def('poolCeil', L.paint, 0xeef2ef, { stain: 0.04, nrm: 0.4 }),
  poolBed: def('poolBed', L.mosaic, 0xc6e9e8, { rough: 0.3, stain: 0.04, nrm: 1 }),
  poolBand: def('poolBand', L.pooltile, 0xe8eeec, { rough: 0.22, stain: 0.05, nrm: 1, wains: 1.2 }),
  tileWhite: def('tileWhite', L.glaze, 0xe2e8e5, { rough: 0.2, stain: 0.04, nrm: 1 }),
  tileAqua: def('tileAqua', L.glaze, 0xa4d8d4, { rough: 0.2, stain: 0.04, nrm: 1 }),
  tileGreen: def('tileGreen', L.glaze, 0x3f7a5e, { rough: 0.2, stain: 0.04, nrm: 1 }),
  // hotel
  damaskRed: def('damaskRed', L.damask, 0xa8685a, { skirt: 0.16, skirtCol: DARKWOOD, nrm: 0.7 }),
  damaskGreen: def('damaskGreen', L.damask, 0x7d9079, { skirt: 0.16, skirtCol: DARKWOOD, nrm: 0.7 }),
  damaskCream: def('damaskCream', L.damask, 0xcdb996, { skirt: 0.16, skirtCol: DARKWOOD, nrm: 0.7 }),
  hotelCarpet: def('hotelCarpet', L.hotelcarpet, null, { sheen: 0.5 }),
  hotelCarpetT: def('hotelCarpetT', L.hotelcarpet, 0x5f9a96, { sheen: 0.5 }),
  ceilPlaster: def('ceilPlaster', L.stucco, 0xd6cdba),
  // utility
  concWall: def('concWall', L.concrete, 0x9b9a94, { free: 1, rough: 0.85, stain: 1.6 }),
  concFloor: def('concFloor', L.concrete, 0x85847e, { free: 1, rough: 0.6, stain: 1.6 }),
  concCeil: def('concCeil', L.concrete, 0x8f8e88, { free: 1, stain: 1.4 }),
  brickWall: def('brickWall', L.brick, null, { nrm: 1.3, stain: 1.3 }),
  // clinic / school
  twoTone: def('twoTone', L.paint, 0xd4d3bf, { skirt: 0.12, skirtCol: BLACKV, wains: 1.25, wainsMat: 0, rough: 0.6 }),
  vctGreen: def('vctGreen', L.vct, 0xb9bfa9, { rough: 0.35, nrm: 0.6 }),
  vctPink: def('vctPink', L.vct, 0xc9b3a6, { rough: 0.35, nrm: 0.6 }),
  // home
  homeWall: def('homeWall', L.paint, 0xcdbfa6, { skirt: 0.12, skirtCol: WHITE }),
  homeWallP: def('homeWallP', L.stripes, 0xc7a9a4, { skirt: 0.12, skirtCol: WHITE }),
  homeFloor: def('homeFloor', L.woodfloor, null, { rough: 0.5, nrm: 0.8 }),
  homeCeil: def('homeCeil', L.stucco, 0xdcd8cd),
  // play
  kidsWall: def('kidsWall', L.kids, null, { skirt: 0.12, skirtCol: WHITE, nrm: 0.4 }),
  playFloor: def('playFloor', L.fabric, 0x7fa0a8, { nrm: 0.6 }),
  terrazzo: def('terrazzo', L.terrazzo, 0xbdb6a8, { rough: 0.3, nrm: 0.4, stain: 0.6 }),
  // prop materials: tinted by vertex colour
  pPaint: def('pPaint', L.paint, 0xbababa, { stain: 0.3, rough: 0.55, nrm: 0.4 }),
  pMetal: def('pMetal', L.metal, 0xbababa, { stain: 0.2, rough: 0.35 }),
  pWood: def('pWood', L.veneer, 0x7f8790, { stain: 0.2, rough: 0.5 }),
  pFabric: def('pFabric', L.fabric, 0xbababa, { stain: 0.3, sheen: 0.5, scale: 2 }),
  pFur: def('pFur', L.fur, 0xbababa, { stain: 0.4, sheen: 0.8, scale: 2 }),
  pPlastic: def('pPlastic', L.paint, 0xbababa, { stain: 0.1, rough: 0.3, nrm: 0.15 }),
  /* corridors between units: sheet metal in deep folds. The doors are made of it too, lying on its side */ ribWall: def('ribWall', L.rib, 0xdfe1df, { rough: 0.44, nrm: 0.95, stain: 0.22, skirt: 0.1, skirtCol: hex(0x83898c) }),
  turf: def('turf', L.turf, null, { free: 1, sheen: 0.4, nrm: 1.2 }),
  foliage: def('foliage', L.foliage, null, { stain: 0.2 }),
  woodPanel: def('woodPanel', L.veneer, null, { skirt: 0.14, skirtCol: DARKWOOD, stain: 0.5 }),
  storeFloor: def('storeFloor', L.concrete, 0x9b9c99, { free: 1, rough: 0.22, nrm: 0.3, stain: 0.4 }),
  paintTeal: def('paintTeal', L.paint, 0x7fa39b, { skirt: 0.12, skirtCol: BLACKV }),
  paintPink: def('paintPink', L.paint, 0xd0a49a, { skirt: 0.12, skirtCol: WHITE }),
  carpetBlue: def('carpetBlue', L.carpet, 0x3f86a8, { free: 1, sheen: 0.6, nrm: 1.1 }),
  carpetDark: def('carpetDark', L.carpet, 0x54524e, { free: 1, sheen: 0.6, nrm: 1.1 }),
  carpetRed: def('carpetRed', L.carpet, 0x8a3b32, { free: 1, sheen: 0.6, nrm: 1.1 }),
  blackout: def('blackout', L.paint, 0x0b0b0c, { stain: 0, nrm: 0 }),
  // stored fragments name materials by number: new ones go to the end
  paintSand: def('paintSand', L.fabric, 0xc9bfa6, { skirt: 0.1, skirtCol: GREYV, nrm: 0.5 }),
  carpetTileB: def('carpetTileB', L.carpettile, 0x978b78, { sheen: 0.4 }),
  // mall
  mallWall: def('mallWall', L.paint, 0xc3d6c0, { skirt: 0.24, skirtCol: hex(0x2c5540), rough: 0.55, nrm: 0.5, stain: 0.35 }),
  mallWallC: def('mallWallC', L.paint, 0xdccfb4, { skirt: 0.24, skirtCol: hex(0x6d3a2c), rough: 0.55, nrm: 0.5, stain: 0.35 }),
  mallWallP: def('mallWallP', L.paint, 0xdab5a9, { skirt: 0.24, skirtCol: hex(0x2f5f5c), rough: 0.55, nrm: 0.5, stain: 0.35 }),
  mallFloor: def('mallFloor', L.terrazzo, 0xcfcbbb, { rough: 0.2, nrm: 0.3, stain: 0.3 }),
  mallFloorG: def('mallFloorG', L.terrazzo, 0xa9b9ab, { rough: 0.2, nrm: 0.3, stain: 0.3 }),
  mallFloorP: def('mallFloorP', L.terrazzo, 0xcdb0a2, { rough: 0.2, nrm: 0.3, stain: 0.3 }),
  mallCeil: def('mallCeil', L.paint, 0xe9ebe1, { stain: 0.12, nrm: 0.35 }),
  tilePink: def('tilePink', L.glaze, 0xb5736a, { rough: 0.2, stain: 0.04, nrm: 1 }),
  // car park: the lower part of the walls has the colour of the level
  bandR: def('bandR', L.paint, 0xa8382c, { rough: 0.5, stain: 1.1 }), bandB: def('bandB', L.paint, 0x2f5f8f, { rough: 0.5, stain: 1.1 }), bandG: def('bandG', L.paint, 0x3f7f5a, { rough: 0.5, stain: 1.1 }), bandY: def('bandY', L.paint, 0xc99a2e, { rough: 0.5, stain: 1.1 }),
  parkR: def('parkR', L.concrete, 0xaeada5, { free: 1, rough: 0.8, stain: 1.3, wains: 1.15 }), parkB: def('parkB', L.concrete, 0xaeada5, { free: 1, rough: 0.8, stain: 1.3, wains: 1.15 }), parkG: def('parkG', L.concrete, 0xaeada5, { free: 1, rough: 0.8, stain: 1.3, wains: 1.15 }), parkY: def('parkY', L.concrete, 0xaeada5, { free: 1, rough: 0.8, stain: 1.3, wains: 1.15 }),
  parkFloor: def('parkFloor', L.concrete, 0x777874, { free: 1, rough: 0.4, nrm: 0.6, stain: 1.2 }),
  // school
  bandS: def('bandS', L.paint, 0x5f8796, { rough: 0.5, stain: 0.7 }), bandO: def('bandO', L.paint, 0xb98a4a, { rough: 0.5, stain: 0.7 }),
  schoolWall: def('schoolWall', L.paint, 0xd9d2b8, { skirt: 0.12, skirtCol: BLACKV, wains: 1.3, rough: 0.6 }), schoolWallO: def('schoolWallO', L.paint, 0xddd6c2, { skirt: 0.12, skirtCol: DARKWOOD, wains: 1.3, rough: 0.6 }),
  vctCream: def('vctCream', L.vct, 0xcabf9e, { rough: 0.32, nrm: 0.6 }), vctBlue: def('vctBlue', L.vct, 0x9fb1b5, { rough: 0.32, nrm: 0.6 }),
  gymFloor: def('gymFloor', L.woodfloor, 0x9a8a78, { rough: 0.28, nrm: 0.5, stain: 0.5 }),
  asphalt: def('asphalt', L.concrete, 0x43444a, { free: 1, rough: 0.75, nrm: 1.6, stain: 1.2 }),
  // the edges of steps
  edgeBrass: def('edgeBrass', L.metal, 0xb9995a, { rough: 0.35, stain: 0.3 }), edgeBlack: def('edgeBlack', L.fabric, 0x2b2c2e, { rough: 0.7, stain: 0.3 }), edgeYellow: def('edgeYellow', L.paint, 0xd2a63a, { rough: 0.6, stain: 1.2 }), edgeWood: def('edgeWood', L.woodfloor, 0x6a5a4c, { rough: 0.45, nrm: 0.5 }),
  // the street. Its sky is a ceiling
  skyPanel: def('skyPanel', L.cloud, null, { scale: 0.25, glow: 1.25, stain: 0, nrm: 0 }), skyPanelS: def('skyPanelS', L.cloud, null, { scale: 0.5, glow: 1.25, stain: 0, nrm: 0 }),
  skyWall: def('skyWall', L.cloud, 0xcdd2d6, { scale: 0.25, stain: 0.5, nrm: 0.3 }), skyFence: def('skyFence', L.cloud, 0xcdd2d6, { scale: 0.25, stain: 0.5, nrm: 0.3, wains: 1.8 }), skyHedge: def('skyHedge', L.cloud, 0xcdd2d6, { scale: 0.25, stain: 0.5, nrm: 0.3, wains: 2.1 }),
  plank: def('plank', L.plank, 0xd5d6cf, { stain: 0.5 }), hedge: def('hedge', L.foliage, 0xd2dcc0, { stain: 0.2, nrm: 1.4 }), pTrim: def('pTrim', L.paint, 0xf4f4ef, { stain: 0.12, rough: 0.6, nrm: 0.3 }),
  sideMint: def('sideMint', L.siding, 0xb4cfc0, { stain: 0.35 }), sidePink: def('sidePink', L.siding, 0xd9b9ad, { stain: 0.35 }), sideCream: def('sideCream', L.siding, 0xd8cda6, { stain: 0.35 }), sideBlue: def('sideBlue', L.siding, 0xa9bccb, { stain: 0.35 }),
  lawn: def('lawn', L.turf, 0xa6b088, { free: 1, sheen: 0.5, nrm: 1.2, stain: 0.5 }), paving: def('paving', L.paving, 0xb4b2a9, { rough: 0.9, stain: 0.8 }), kerb: def('kerb', L.concrete, 0xbab8b0, { stain: 0.6 }),
  road: def('road', L.tarmac, 0x55575c, { free: 1, rough: 0.9, stain: 0.9 }), shingle: def('shingle', L.shingle, 0x5a5d63, { stain: 0.4 }), attic: def('attic', L.paint, 0x808080, { hidden: true }),
  // the same with the sky switched off
  nightPanel: def('nightPanel', L.cloud, 0x5a6478, { scale: 0.25, glow: 0.012, stain: 0, nrm: 0 }), nightPanelS: def('nightPanelS', L.cloud, 0x5a6478, { scale: 0.5, glow: 0.012, stain: 0, nrm: 0 }),
  nightWall: def('nightWall', L.cloud, 0x5e636e, { scale: 0.25, stain: 0.5, nrm: 0.3 }), nightFence: def('nightFence', L.cloud, 0x5e636e, { scale: 0.25, stain: 0.5, nrm: 0.3, wains: 1.8 }), nightHedge: def('nightHedge', L.cloud, 0x5e636e, { scale: 0.25, stain: 0.5, nrm: 0.3, wains: 2.1 }),
  roadWet: def('roadWet', L.tarmac, 0x4c4e53, { free: 1, rough: 0.24, nrm: 0.6, stain: 0.9 }),
  // tiles with dark joints, all over everything
  netTile: def('netTile', L.net, 0xe9e6da, { rough: 0.3, stain: 0.05, nrm: 1 }),
  // airport: a carpet nobody would put anywhere else, a floor to pull suitcases over, metal strips for a ceiling
  airWall: def('airWall', L.paint, 0xd8dcdb, { skirt: 0.2, skirtCol: hex(0x80888c), rough: 0.5, nrm: 0.35, stain: 0.2 }), airWallB: def('airWallB', L.paint, 0xaebcc4, { skirt: 0.2, skirtCol: hex(0x5d666c), rough: 0.5, nrm: 0.35, stain: 0.2 }),
  airCarpet: def('airCarpet', L.aircarpet, null, { sheen: 0.4 }), airCarpetG: def('airCarpetG', L.aircarpet, 0x86a08a, { sheen: 0.4 }), airCarpetP: def('airCarpetP', L.aircarpet, 0xa88790, { sheen: 0.4 }),
  airFloor: def('airFloor', L.terrazzo, 0xc6c9c6, { rough: 0.17, nrm: 0.25, stain: 0.15 }), airCeil: def('airCeil', L.slat, 0xe3e6e4, { stain: 0.04, nrm: 0.8 }), edgeSteel: def('edgeSteel', L.metal, 0xb4babd, { rough: 0.35, stain: 0.2 }),
  // metro: glazed bricks up to where the vault begins, and all of it can be hosed down
  metroW: def('metroW', L.subway, 0xe8e7dd, { rough: 0.2, stain: 0.16, nrm: 1 }), metroG: def('metroG', L.subway, 0xe8e7dd, { rough: 0.2, stain: 0.16, nrm: 1, wains: 1.35 }), metroR: def('metroR', L.subway, 0xe8e7dd, { rough: 0.2, stain: 0.16, nrm: 1, wains: 1.35 }), metroB: def('metroB', L.subway, 0xe8e7dd, { rough: 0.2, stain: 0.16, nrm: 1, wains: 1.35 }), metroY: def('metroY', L.subway, 0xc08a30, { rough: 0.2, stain: 0.16, nrm: 1, wains: 0.6 }),
  bandGreen: def('bandGreen', L.subway, 0x2c5f4a, { rough: 0.18, stain: 0.1, nrm: 1 }), bandOx: def('bandOx', L.subway, 0x5f211c, { rough: 0.18, stain: 0.1, nrm: 1 }), bandNavy: def('bandNavy', L.subway, 0x23405f, { rough: 0.18, stain: 0.1, nrm: 1 }), bandBrown: def('bandBrown', L.subway, 0x4a2c1c, { rough: 0.18, stain: 0.1, nrm: 1 }),
  metroFloor: def('metroFloor', L.terrazzo, 0xaeaca2, { rough: 0.22, nrm: 0.3, stain: 0.5 }), metroFloorD: def('metroFloorD', L.terrazzo, 0x62615d, { rough: 0.2, nrm: 0.3, stain: 0.5 }), metroCeil: def('metroCeil', L.paint, 0xcccbc0, { stain: 0.9, nrm: 0.6 }),
  ballast: def('ballast', L.ballast, 0x6e675d, { free: 1, rough: 0.95, nrm: 1.5, stain: 1.2 }), platEdge: def('platEdge', L.concrete, 0x9a978d, { rough: 0.8, stain: 1.3 }), tactile: def('tactile', L.tactile, 0xd8ae38, { rough: 0.55, stain: 0.7, nrm: 1.2 }), tunnel: def('tunnel', L.concrete, 0x3b3a37, { free: 1, rough: 0.9, stain: 1.5 }),
  carWall: def('carWall', L.paint, 0xd6d2bd, { rough: 0.35, stain: 0.3, nrm: 0.25 }), carFloor: def('carFloor', L.terrazzo, 0x4d4d50, { rough: 0.32, nrm: 0.3, stain: 0.5 }), carCeil: def('carCeil', L.paint, 0xe4e2d6, { rough: 0.5, stain: 0.2, nrm: 0.2 }),
  // cinema: cloth on all walls, so that nobody hears the film next door. The carpet has been chosen in the dark
  cineRed: def('cineRed', L.pleat, 0x93262a, { skirt: 0.16, skirtCol: hex(0x140d0c), stain: 0.3, sheen: 0.5 }), cineBlue: def('cineBlue', L.pleat, 0x2c3a6c, { skirt: 0.16, skirtCol: hex(0x0f1016), stain: 0.3, sheen: 0.5 }), cineGreen: def('cineGreen', L.pleat, 0x24564a, { skirt: 0.16, skirtCol: hex(0x0f1412), stain: 0.3, sheen: 0.5 }), cineGold: def('cineGold', L.pleat, 0xa0732e, { skirt: 0.16, skirtCol: hex(0x1a120a), stain: 0.3, sheen: 0.5 }),
  cineWood: def('cineWood', L.veneer, 0x5e4a40, { rough: 0.4, stain: 0.3 }), cineHall: def('cineHall', L.fabric, 0x842b2c, { skirt: 0.14, skirtCol: hex(0x140d0c), wains: 1.02, stain: 0.35, sheen: 0.4 }), cineHallN: def('cineHallN', L.fabric, 0x35427a, { skirt: 0.14, skirtCol: hex(0x0f1016), wains: 1.02, stain: 0.35, sheen: 0.4 }), cineHallO: def('cineHallO', L.fabric, 0xb07c30, { skirt: 0.14, skirtCol: hex(0x1a120a), wains: 1.02, stain: 0.35, sheen: 0.4 }),
  cineCarpet: def('cineCarpet', L.cinecarpet, null, { sheen: 0.4, scale: 0.5 }), cineCarpetR: def('cineCarpetR', L.cinecarpet, 0xd8a890, { sheen: 0.4, scale: 0.5 }), /* where there is black light */ cineCarpetG: def('cineCarpetG', L.cinecarpet, null, { sheen: 0.4, scale: 0.5, glow: 0.5 }),
  cineCeil: def('cineCeil', L.ceiltile, 0x3d3c44, { stain: 0.3 }), cineBlack: def('cineBlack', L.paint, 0x24242a, { stain: 0.2, nrm: 0.4 }), edgeLight: def('edgeLight', L.metal, 0x8a7a5a, { rough: 0.35, stain: 0.3 }),
  /* somebody wanted people to look up */ cineCove: def('cineCove', L.paint, 0xb9a68e, { stain: 0.25, nrm: 0.4 }),
  // where the room stops and the one around it begins
  nothing: def('nothing', L.paint, 0x8c8a84, { hidden: true, none: true }), foamEdge: def('foamEdge', L.paint, 0xe9e6dc, { stain: 0.15, nrm: 0.3 }),
  // where the rooms are made. From behind they are plywood, as high as they have to be, and over that there is nothing
  ply: def('ply', L.veneer, 0xeaffff, { rough: 0.8, stain: 0.9, nrm: 0.7 }), flatLow: def('flatLow', L.paint, 0x020203, { stain: 0, nrm: 0, wains: 3.04 }), flatMid: def('flatMid', L.paint, 0x020203, { stain: 0, nrm: 0, wains: 4.24 }), flatHigh: def('flatHigh', L.paint, 0x020203, { stain: 0, nrm: 0, wains: 6.64 }),
  drape: def('drape', L.pleat, 0x101013, { stain: 0.2, sheen: 0.25 }), stageFloor: def('stageFloor', L.concrete, 0x2b2b30, { free: 1, rough: 0.23, nrm: 0.35, stain: 1.1 }),
  bandBlack: def('bandBlack', L.paint, 0x34444a, { rough: 0.55, stain: 1.2 }), backWall: def('backWall', L.paint, 0xb7b5aa, { rough: 0.6, stain: 1.2, wains: 1.45 }), backBrick: def('backBrick', L.brick, 0xd8d8d8, { nrm: 1.2, stain: 0.9, wains: 1.45 }),
  // where it is shown: white and even, so that nothing is in the way of it, or dark, so that there is nothing else
  galWall: def('galWall', L.paint, 0xdddbd2, { rough: 0.85, stain: 0.12, nrm: 0.5, skirt: 0.11, skirtCol: GREYV }), galFloor: def('galFloor', L.woodfloor, 0x8f7f6e, { rough: 0.3, nrm: 0.35, stain: 0.2 }), galCeil: def('galCeil', L.paint, 0xe6e5de, { stain: 0.08, nrm: 0.3 }),
  colWall: def('colWall', L.fabric, 0x2c3a42, { rough: 0.9, stain: 0.2 }), colWallR: def('colWallR', L.fabric, 0x55262a, { rough: 0.9, stain: 0.2 }), colFloor: def('colFloor', L.terrazzo, 0x515256, { rough: 0.16, nrm: 0.25, stain: 0.2 }), colCeil: def('colCeil', L.paint, 0x111215, { stain: 0.1 }),
  // what is large and alive is covered with
  pHide: def('pHide', L.hide, 0xbababa, { rough: 0.8, stain: 0.5, nrm: 1.2 }),
  // nothing may be seen in the floor in front of a picture that has to be right
  dryFloor: def('dryFloor', L.concrete, 0x3d3c40, { free: 1, rough: 0.93, nrm: 0.8, stain: 1.3 }),
  // a living room that is upside down: its walls have their skirting boards where the ceiling is, and those are things. And its floor, which nobody walks on
  downWall: def('downWall', L.stripes, 0xa3ad92, { nrm: 0.6, stain: 0.6 }), downFloor: def('downFloor', L.woodfloor, null, { rough: 0.8, nrm: 0.8 }),
  washFloor: def('washFloor', L.vct, 0xb9c4bd, { rough: 0.5, nrm: 0.5, stain: 0.9 }),
  pScale: def('pScale', L.shingle, 0xc9d1cf, { rough: 0.42, nrm: 1.5, stain: 0.15 }), pCoat: def('pCoat', L.fur, 0xc4c4c4, { stain: 0.3, sheen: 0.6, scale: 5, nrm: 0.7 }),
  // a beach, and what somebody has painted on the walls around it: the rest of the beach, and all of the sea (seaside() in render/shaders.ts)
  sand: def('sand', L.sand, 0xd6b994, { free: 1, rough: 0.95, stain: 0.3 }), seaWall: def('seaWall', L.paint, 0xaebfc4, { rough: 0.66, nrm: 0.6, stain: 0.7 }),
  pier: def('pier', L.plank, 0x8f8676, { stain: 0.8, nrm: 1.2, rough: 0.8 }),
  // where the weather is made: walls like those of a cold store, and a ceiling with a hole in it every 30 cm. Whatever is under rainCeil gets wet (build/drops.ts)
  coldWall: def('coldWall', L.panel, 0xc3cdd0, { rough: 0.5, nrm: 0.8, stain: 0.35, skirt: 0.12, skirtCol: hex(0x59656b) }), coldWallB: def('coldWallB', L.panel, 0x93a9b4, { rough: 0.5, nrm: 0.8, stain: 0.35, skirt: 0.12, skirtCol: hex(0x434e55) }),
  coldFloor: def('coldFloor', L.concrete, 0x8b969a, { free: 1, rough: 0.72, nrm: 0.5, stain: 0.6 }), coldCeil: def('coldCeil', L.panel, 0xdadfde, { rough: 0.6, nrm: 0.5, stain: 0.2 }),
  rainWall: def('rainWall', L.panel, 0x8fa0a6, { rough: 0.4, nrm: 0.8, stain: 0.9 }), rainFloor: def('rainFloor', L.concrete, 0x4d5254, { free: 1, rough: 0.2, nrm: 0.45, stain: 0.9 }), rainCeil: def('rainCeil', L.shower, 0xb9c2c3, { rough: 0.5, nrm: 1, stain: 0.7 }),
  // a ceiling that shows the floor
  foilCeil: def('foilCeil', L.paint, 0x7d8082, { rough: 0.04, nrm: 0, stain: 0 }), sunWall: def('sunWall', L.concrete, 0x77787a, { free: 1, rough: 0.9, nrm: 0.9, stain: 0.9 }), sunFloor: def('sunFloor', L.concrete, 0x6d6e70, { free: 1, rough: 0.86, nrm: 0.6, stain: 0.8 }),
  pWool: def('pWool', L.stucco, 0xf1f1ee, { rough: 0.98, nrm: 0.35, stain: 0.04, sheen: 0.7, scale: 3 }),
  snow: def('snow', L.snow, 0xf3f6fb, { free: 1, rough: 0.95, nrm: 0.8, stain: 0, sheen: 0.12 }), snowWall: def('snowWall', L.panel, 0x4a5a63, { rough: 0.5, nrm: 0.8, stain: 0.7 }),
  // a cup of the size of a room
  china: def('china', L.paint, 0xefebe0, { free: 1, rough: 0.2, nrm: 0.12, stain: 0.03 }),
} as const;

export type MatName = keyof typeof M;
MATS[M.twoTone].wainsMat = M.paintTeal; MATS[M.sand].riser = M.pier; MATS[M.flatLow].wainsMat = MATS[M.flatMid].wainsMat = MATS[M.flatHigh].wainsMat = M.ply; MATS[M.backWall].wainsMat = MATS[M.backBrick].wainsMat = M.bandBlack; MATS[M.poolBand].wainsMat = M.poolBlue; MATS[M.parkR].wainsMat = M.bandR; MATS[M.parkB].wainsMat = M.bandB; MATS[M.parkG].wainsMat = M.bandG; MATS[M.parkY].wainsMat = M.bandY; MATS[M.schoolWall].wainsMat = M.bandS; MATS[M.schoolWallO].wainsMat = M.bandO; MATS[M.skyFence].wainsMat = M.plank; MATS[M.skyHedge].wainsMat = M.hedge; MATS[M.road].riser = M.kerb; MATS[M.skyFence].cap = MATS[M.skyWall].cap = M.pTrim; MATS[M.skyHedge].cap = M.hedge; MATS[M.nightFence].wainsMat = M.plank; MATS[M.nightHedge].wainsMat = MATS[M.nightHedge].cap = M.hedge; MATS[M.nightFence].cap = MATS[M.nightWall].cap = M.pTrim; MATS[M.roadWet].riser = M.kerb; MATS[M.metroG].wainsMat = M.bandGreen; MATS[M.metroR].wainsMat = M.bandOx; MATS[M.metroB].wainsMat = M.bandNavy; MATS[M.metroY].wainsMat = M.bandBrown; MATS[M.ballast].riser = M.platEdge; MATS[M.cineHall].wainsMat = MATS[M.cineHallN].wainsMat = MATS[M.cineHallO].wainsMat = M.cineWood;

/** special ids understood by the shader, not present in the table */
export const X_EMIT = 200;      // flat emitter: colour * alpha*16
export const X_PANEL = 201;     // fluorescent diffuser, uv 0..1 across the panel
export const X_ATLAS = 202;     // decal / sign atlas, uv in atlas space, lit
export const X_ATLASE = 203;    // same, self-lit
export const X_WATER = 204;
export const X_SCREEN = 205;    // CRT: render target or static
export const X_MIRROR = 206;
export const X_VOID = 207;      // flat black that swallows light
export const X_SKY = 208;       // fake daylight behind windows
export const X_TV = 209;
export const X_FILM = 213;     // what is on, see film.ts: x from 0 to 2.2 across the screen, y from 0 to 1
export const X_LIVE = 215;     // the same as X_FILM, but what is on is somewhere else, and now
export const X_BULB = 214;     // one of many bulbs in a row that go on and off one after the other. u: where in the row it is
export const X_CLOCK = 216;    // the hands of a clock that is right, on top of its face. uv 0..1 across it
export const X_SHADE = 217;    // the dark spot under somebody's feet. uv 0..1 across it
export const X_TEXT = 218;     // what is being written, see scribe.ts. uv 0..1 across it, from the top
export const X_CUE = 220;      // the same as X_TEXT, for somebody who has to say it
export const X_PHOTO = 221;    // pictures of where they have been, see game/prints.ts. uv: where on the sheet of them, four by four
export const X_PORTRAIT = 222; // one that is not finished: X_SCREEN, but printed on paper
export const X_EYE = 223;      // an eye: it looks at whoever looks at it. How strongly it glows says how large it is: 16 for 10 cm (its radius)
export const X_ART = 225;      // a piece of wall that is painted over as far as a picture goes, see props_art.ts
export const X_GROUND = 226;   // ground glass and what is behind it, see render/ground.ts. uv 0..1 across it
export const X_GAP = 227;      // light that comes from under a door. uv: y is how far it is from the door, 0 to 1 for 60 cm
export const X_TAPE = 228;     // what a camera sees, or has seen, see game/watch.ts. uv: x is twice the number of the picture, and 0..1 across it. 16: the time, 17 and 18: two numbers
export const X_FLAME = 224;    // a fire. uv: x from 0 to about 1.2, y from 0 to 1
export const X_WORD = 219;     // pencil on whatever it is on, see words.ts. uv: where on the sheet of words
/** these are laid over what is behind them */
export const X_HOLE = 230;     // the eye in a door: how much light comes through it, see game/peep.ts
export const X_LIFT = 229;     // lamps of the lift that works, see gen/props_cabin.ts. uv: x is twice the number of the lamp, and 0..1 across it
/** what somebody wears who has taken it from the stand */
export const COATS = [0x5d4b37, 0x2b2c34, 0x8a7350, 0x3a4238, 0x55565a];
export const X_ZEBRA = 231;    // what is painted across a road, see gen/props_heard.ts. uv: from its middle, 1 is as long as it is without its neck
export const X_DROPS = 232;    // rain. How strongly it glows says what: 1 what falls, 2 where it lands. uv: metres
export const X_SUDS = 233;     // the glass of a washing machine, and what stands or runs behind it. uv: -1 to 1. How strongly it glows says how full it is: 0 not at all, 16 the large one, see game/laundry.ts
export const X_DRUM = 234;     // what goes round in a small one. uv: how far round, and how deep (1 to 2: the back of it). How strongly it glows says how fast
export const isInk = (m: number): boolean => m === X_SUDS || m === X_ATLAS || m === X_ATLASE || m === X_CLOCK || m === X_SHADE || m === X_WORD || m === X_ART || m === X_GAP || m === X_ZEBRA || m === X_DROPS || m === X_RIPPLE;
export const X_PANE = 236;     // milky glass with a pattern etched into it, see gen/props_rotor.ts. uv: metres, from its lower corner that is closer to the middle
export const X_FOIL = 237;     // mirror foil, see render/foil.ts
export const X_GLINT = 238;    // the eyes of a cat, see gen/props_third.ts. How strongly it glows says how large it is, as with X_EYE. Every pair has a colour of its own, and that says when it blinks
export const X_RIPPLE = 239;   // water in something that is not a room: what is below it is really there. uv: metres. How strongly it glows says how fast it runs along v: 1 is 0.15 m/s
export const X_VIEW = 235;     // a window that one can look out of, see render/yard.ts. uv: metres, to the right of the middle for those who look out, and up from the floor. 1: the room that is there on every floor
export const X_RUSH = 212;     // what goes by outside the window of a train. How strongly it glows says which way: 1 or 2
export const X_OUT = 211;      // an apron as large as the horizon, a floor below. Black: at night
export const X_FRAME = 241;    // a picture with a lamp behind it, one of ten, see gen/shaft.ts. uv: where on the sheet of them
export const X_STEP = 240;     // the steps of stairs that go by themselves, see world/ride.ts and gen/props_ride.ts
export const X_BELT = 210;     // ribbed rubber that moves along v: alpha*16 is how fast, in m/s

/** what the edges of steps are made of when the rest of them is `floor`. -1: there is nothing to see */
const NOSE = new Map<number, number>([[M.stageFloor, M.edgeYellow], [M.carpetY, M.edgeBrass], [M.carpetO, M.edgeBrass], [M.hotelCarpet, M.edgeBrass], [M.hotelCarpetT, M.edgeBrass], [M.carpetRed, M.edgeBrass], [M.carpetBlue, M.edgeBrass], [M.homeFloor, M.edgeWood], [M.gymFloor, M.edgeWood], [M.concFloor, M.edgeYellow], [M.parkFloor, M.edgeYellow], [M.asphalt, M.edgeYellow], [M.poolFloor, M.poolBlue], [M.poolBed, M.poolBlue], [M.netTile, M.poolBlue], [M.lawn, M.kerb], [M.paving, M.kerb], [M.road, M.edgeYellow], [M.roadWet, M.edgeYellow], [M.cineCarpet, M.edgeLight], [M.cineCarpetR, M.edgeLight], [M.cineCarpetG, M.edgeLight], [M.airCarpet, M.edgeSteel], [M.airCarpetG, M.edgeSteel], [M.airCarpetP, M.edgeSteel], [M.airFloor, M.edgeYellow], [M.metroFloor, M.edgeYellow], [M.metroFloorD, M.edgeYellow], [M.ballast, M.edgeYellow]]);
export const noseOf = (floor: number): number => NOSE.get(floor) ?? M.edgeBlack;

/** a ceiling that is meant to be the sky, and one that is switched on */
/** floors of what is only there to be looked at, or not always to be got at: nobody has to be able to go there */
/** what the shader for nearly everything knows by itself. All the rest is left to one that knows everything, takes ten times as long to get ready, and is drawn with last: see Renderer.scene */
const PLAIN = new Set([X_EMIT, X_PANEL, X_ATLAS, X_ATLASE, X_WATER, X_MIRROR, X_VOID, X_SKY, X_SHADE, X_WORD]);
export const isRare = (m: number): boolean => m >= X_EMIT && !isSight(m) && !PLAIN.has(m);
/** it can be seen in the dark */
const LIT = new Set([X_EMIT, X_PANEL, X_ATLASE, X_SCREEN, X_SKY, X_TV, X_OUT, X_FILM, X_BULB, X_LIVE, X_TEXT, X_CUE, X_FLAME, X_GROUND, X_TAPE, X_LIFT, X_VIEW, X_GLINT, X_FRAME]);
export const shines = (m: number): boolean => LIT.has(m);
/** it has a program of its own, see render/yard.ts and render/pane.ts */
export const isSight = (m: number): boolean => m === X_VIEW || m === X_PANE || m === X_FOIL || m === X_FRAME;
export const apart = (m: number): boolean => m === M.attic || m === M.nothing;
/** a carpet that glows in black light is not a sky, wherever it has been put */
export const isSky = (m: number): boolean => MATS[m].glow > 0 && MATS[m].layer === L.cloud, isDay = (m: number): boolean => isSky(m) && MATS[m].glow > 0.2;

export const matAvg = (id: number): V3 => (id < MATS.length ? MATS[id].avg : id === X_WATER ? [0.1, 0.25, 0.27] : [0.2, 0.2, 0.2]);
/** what is left of a colour. 1: there was something red in with it. 2: somebody has seen the stain and used far too much of it. The same as in the shader (GLSL washed) */
export function washed(a: V3, dye: number): V3 {
  if (!dye || dye > 2) return a; const l = a[0] * 0.25 + a[1] * 0.65 + a[2] * 0.1, m = (i: number, k: number): number => l + (a[i] - l) * k;
  return dye === 1 ? [Math.min(0.92, m(0, 0.6) * 1.12), m(1, 0.6) * 0.56, m(2, 0.6) * 0.67] : [m(0, 0.1) * 0.5 + 0.4, m(1, 0.1) * 0.5 + 0.4, m(2, 0.1) * 0.5 + 0.395];
}
export { byName as matByName };
