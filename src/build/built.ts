import { V3 } from '../core/math.ts';
import { Sheet } from '../world/sheet.ts';
import type { Rain } from './drops.ts';
import { Col } from './mb.ts';
import { PropMesh } from './mesher.ts';
import type { Trace } from './track.ts';

/** what a worker hands back: a sheet that is ready to be walked in */
export interface Built {
  sheet: Sheet;
  vb: ArrayBuffer; ib: Uint32Array;
  chunks: Int32Array; chunksW: number; chunksH: number;
  propMeshes: PropMesh[]; water: [number, number];
  faceIdx: Int32Array; faceStart: Int32Array;
  atlasH: number; vertRow: number;
  lm: Uint16Array;
  avg: V3;
  cellLight: Float32Array;
  /** what falls on the floor of every cell: red, green, blue, and light that is not steady */
  floorLight: Float32Array;
  col: Col[]; colStart: Int32Array; colList: Int32Array;
  /** 36 places to stand per cell: 0 no room for a body, 1 room but no way out, 2 one can leave from here */
  way: Uint8Array;
  /** what falls from the ceiling, and on what */
  rain?: Rain;
  /** snow with nothing under it: which of the things it is, where, and how far it would have to fall (m), four numbers each. See gen/drape.ts */
  falls?: Float32Array;
  /** what the cloud looks like, if there is one: see world/cloud.ts */
  cloud?: Uint8Array;
  /** how bright it is in front of the cabins, from straight down to straight up: see world/belt.ts */
  belt?: Float32Array;
  /** what is in the way of those who walk on the ceiling, and of nobody else: see build/hung.ts */
  hung?: Col[];
  /** and the steps that are there already: see build/track.ts */
  track?: Trace[];
  ms: { gen: number; mesh: number; bake: number };
}
