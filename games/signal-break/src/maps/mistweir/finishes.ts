import type { Coating, SkinsOf } from '../finishes.ts'

const rained = { kind: 'rained', span: 7.7 } as const
const ground = { kind: 'wet', span: 11.3 } as const

export const finishes = {
  // Concrete with the marks of its boards, cast in large panels, or poured in
  // layers for the oldest parts. The dam shows the last one larger.
  board: { tile: 3, rough: .88, relief: 1.2, age: rained },
  cast: { tile: 3.4, rough: .86, relief: 1, age: rained },
  rough: { tile: 3.2, rough: .9, relief: 1.1, age: rained },
  dam: { from: 'rough', tile: 8, rough: .92, relief: 1, age: { kind: 'rained', span: 26 } },
  // Lime wash outside, and the same plaster kept dry in the rooms.
  lime: { tile: 3, rough: .9, relief: .7, age: { kind: 'rained', span: 9.1 } },
  plaster: { from: 'lime', tile: 3, rough: .84, relief: .5 },
  stone: { tile: 3.2, rough: .9, relief: 1, age: rained },
  // Paving is still wet from the rain.
  yard: { from: 'cast', tile: 4.2, rough: .86, relief: 1, age: { ...ground, pools: .27, dry: 1 } },
  slab: { tile: 3.2, rough: .84, relief: .9, age: { ...ground, pools: .16, dry: 1 } },
  gravel: { tile: 2.4, rough: .92, relief: 1, age: { ...ground, pools: .2, dry: 1 } },
  // Rooms: floors, tiles, painted bricks and boards for the walls, and one
  // sheet of pictures.
  terrazzo: { tile: 4, rough: .34, relief: 1 },
  screed: { from: 'cast', tile: 4.2, rough: .62, relief: .8 },
  checker: { tile: 1.6, rough: .44, relief: .8 },
  parquet: { tile: 1.28, rough: .4, relief: .8 },
  tile: { tile: 1.2, rough: .16, relief: .9 },
  brick: { tile: 1.5, rough: .8, relief: 1 },
  oak: { tile: 1.7, rough: .46, relief: .8, board: .2125, upright: true },
  prints: { tile: 5, rough: .38, relief: .8 },
  // Steel: plain paint that takes any colour, the green of the machines,
  // streaked gates, rust and corrugated sheets.
  steel: { tile: 2.2, rough: .46, relief: 1 },
  machine: { from: 'steel', tint: 0xa5b6a9, tile: 2.2, rough: .46, relief: 1 },
  gate: { tile: 3, rough: .6, relief: 1 },
  rust: { tile: 1.6, rough: .82, relief: 1 },
  tin: { tile: 2.4, rough: .52, relief: 1 },
  plank: { tile: 1.6, rough: .82, relief: 1, board: .2 },
  earth: { tile: 5, rough: 1, relief: 1 },
} as const satisfies Record<string, Coating<string>>
export type Finish = keyof typeof finishes
export const finishNames = Object.keys(finishes) as Finish[]
export type Skins = SkinsOf<Finish>

// Pale green up to the shoulder, as in every room of the works.
export const dado = 0xc2d5c8
export const chalk = 0xf6f5ee
// Concrete that was painted, steel in the shade and steel frames.
export const sill = 0xdfe0da
export const frame = 0xd9e6de
export const steel = 0x5b625f
export const dark = 0x2c302f
// Only ways up are ochre, so that they show from afar.
export const ochre = 0xc79a4b
