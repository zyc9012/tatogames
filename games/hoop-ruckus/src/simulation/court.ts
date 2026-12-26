// Metres, with the origin at mid-court: x runs between the hoops, y is up and
// +z points at the camera. Speeds are metres per second.
export type Side = 0 | 1

export const halfLength = 11
export const halfWidth = 6

export const hoopX = 9.4
export const rimRadius = 0.32
export const rimTube = 0.025
// The three backboards share one face, so the ball treats them as a single tall panel.
export const board = { x: 9.86, depth: 0.08, halfWidth: 0.86, bottom: 2.32, top: 5.75 }

// The arc runs into the side walls before it reaches the baseline.
export const arcRadius = 6.2

// Side 0 shoots at the hoop on the right (+x), side 1 at the one on the left.
export const heading = (side: Side) => side === 0 ? 1 : -1
export const other = (side: Side): Side => side === 0 ? 1 : 0

export function hoopDistance(side: Side, x: number, z: number) {
  return Math.hypot(heading(side) * hoopX - x, z)
}

export function shotValue(side: Side, x: number, z: number) {
  return hoopDistance(side, x, z) > arcRadius ? 3 : 2
}
