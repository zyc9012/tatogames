// The box whose light a map bakes, from the north-west corner of its ground,
// in whole metres. A probe stands in the middle of every cubic metre.
export interface Extent {
  east: number
  south: number
  bottom: number
  top: number
  // Nobody climbs above the eaves, so the light stays the same from there on.
  eaves: number
}

export const square: Extent = { east: 108, south: 108, bottom: -2, top: 14, eaves: 10 }
