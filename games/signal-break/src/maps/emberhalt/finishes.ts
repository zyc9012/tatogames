import type { Coating, SkinsOf } from '../finishes.ts'

const streaked = (span: number) => ({ kind: 'streaked', span }) as const

export const finishes = {
  // Every district has a brick of its own, above a base that stays pale.
  red: { tile: 2.1, rough: .9, relief: .9, age: streaked(8.3) },
  buff: { tile: 2.2, rough: .9, relief: .9, age: streaked(8.9) },
  soot: { tile: 2.3, rough: .92, relief: .9, age: { kind: 'sooty', span: 7.3 } },
  lime: { tile: 2.2, rough: .88, relief: .8, age: streaked(7.7) },
  ashlar: { tile: 2.6, rough: .84, relief: 1, age: streaked(9.7) },
  glazed: { tile: 1.5, rough: .17, relief: .8 },
  // Dressed stone for copings, sills and arches.
  stone: { tile: 2.4, rough: .84, relief: 1 },
  slate: { tile: 2.5, rough: .62, relief: 1, age: { kind: 'mossy', span: 6.1 } },
  // The platforms are flagged, the town is laid with setts and the yards with
  // larger cobbles.
  slab: { from: 'ashlar', tile: 3, rough: .78, relief: 1, age: { kind: 'trodden', span: 7.1 } },
  setts: { tile: 2.6, rough: .82, relief: 1.1, age: { kind: 'trodden', span: 9.1 } },
  cobble: { tile: 3.4, rough: .86, relief: 1, age: { kind: 'trodden', span: 8.3 } },
  litter: { tile: 1.5, rough: 1, relief: .8 },
  // Bare boards, boards that take any paint, and painted iron.
  plank: { tile: 1.6, rough: .8, relief: 1, board: .2 },
  painted: { tile: 1.7, rough: .6, relief: .9, board: .19 },
  steel: { tile: 1.6, rough: .5, relief: 1 },
  plate: { from: 'steel', tint: 0x495a51, tile: 1.6, rough: .44, relief: 1 },
  leather: { tile: .62, rough: .5, relief: .7 },
  // The tile picture of the subway in two halves, and one sheet of posters.
  mural: { tile: 6.4, rough: .14, relief: .8 },
  prints: { tile: 1, rough: .34, relief: 1 },
} as const satisfies Record<string, Coating<string>>
export type Finish = keyof typeof finishes
export const finishNames = Object.keys(finishes) as Finish[]
// Cutouts of autumn leaves, and glass that one sees the sky through.
export type Extras = 'foliage' | 'canopy'
export type Skins = SkinsOf<Finish | Extras>

// Bottle green for doors and a pale sage for the boards of the rooms. Vans are
// grey, since a brown jacket vanishes in front of red ones.
export const green = 0x617569
export const sage = 0x9fb3a4
export const grey = 0xc9cbc4
export const cream = 0xe9dfc4
export const dark = 0x2c302f
export const iron = 0x39443f
export const signalRed = 0xb0402c
