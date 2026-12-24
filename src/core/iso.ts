/**
 * Grid isometries: rotation by k*90deg (clockwise seen from above) followed by an integer translation.
 * These are the only moves the engine is allowed to teleport the player with, because they are the only
 * ones that map the wall lattice, wallpaper phase and ceiling grid of one place exactly onto another.
 *
 * Directions: 0=N(-z) 1=E(+x) 2=S(+z) 3=W(-x). Under Iso with rotation k, direction d becomes (d+k)&3.
 * Yaw: 0 looks north, grows clockwise, so yaw' = yaw + k*PI/2.
 *
 * ty is how much higher it is on the other side, in cm: a room at the top of a stair can be the same as one at the bottom.
 */
export interface Iso { k: number; tx: number; tz: number; ty?: number }

export const DX = [0, 1, 0, -1];
export const DZ = [-1, 0, 1, 0];

export const IDENT: Iso = { k: 0, tx: 0, tz: 0 };

export function isoPX(T: Iso, x: number, z: number): number {
  switch (T.k) { case 0: return x + T.tx; case 1: return -z + T.tx; case 2: return -x + T.tx; default: return z + T.tx; }
}
export function isoPZ(T: Iso, x: number, z: number): number {
  switch (T.k) { case 0: return z + T.tz; case 1: return x + T.tz; case 2: return -z + T.tz; default: return -x + T.tz; }
}
/** cell index mapping (cells are unit squares, so rotation shifts by one on negated axes) */
export function isoCX(T: Iso, x: number, z: number): number {
  switch (T.k) { case 0: return x + T.tx; case 1: return -z - 1 + T.tx; case 2: return -x - 1 + T.tx; default: return z + T.tx; }
}
export function isoCZ(T: Iso, x: number, z: number): number {
  switch (T.k) { case 0: return z + T.tz; case 1: return x + T.tz; case 2: return -z - 1 + T.tz; default: return -x - 1 + T.tz; }
}
export function rotVX(k: number, x: number, z: number): number {
  switch (k & 3) { case 0: return x; case 1: return -z; case 2: return -x; default: return z; }
}
export function rotVZ(k: number, x: number, z: number): number {
  switch (k & 3) { case 0: return z; case 1: return x; case 2: return -z; default: return -x; }
}
/** (a∘b)(p) = a(b(p)) */
export function isoMul(a: Iso, b: Iso): Iso {
  return { k: (a.k + b.k) & 3, tx: rotVX(a.k, b.tx, b.tz) + a.tx, tz: rotVZ(a.k, b.tx, b.tz) + a.tz, ty: (a.ty ?? 0) + (b.ty ?? 0) };
}
export function isoInv(a: Iso): Iso {
  const k = (4 - a.k) & 3;
  return { k, tx: -rotVX(k, a.tx, a.tz) + 0, tz: -rotVZ(k, a.tx, a.tz) + 0, ty: 0 - (a.ty ?? 0) };
}
/** the isometry with rotation k that sends cell (ax,az) to cell (bx,bz) */
export function isoFromCells(k: number, ax: number, az: number, bx: number, bz: number): Iso {
  const T: Iso = { k: k & 3, tx: 0, tz: 0 };
  T.tx = bx - isoCX(T, ax, az);
  T.tz = bz - isoCZ(T, ax, az);
  return T;
}
export function isoEq(a: Iso, b: Iso): boolean { return a.k === b.k && a.tx === b.tx && a.tz === b.tz && (a.ty ?? 0) === (b.ty ?? 0); }
