import type { Coating, SkinsOf } from '../finishes.ts'

const paving = { kind: 'wet', span: 9.7 } as const

export const finishes = {
  lime: { tile: 2.4, rough: .9, relief: .7, age: { kind: 'streaked', span: 6.1 } },
  brick: { tile: 1.6, rough: .88, relief: 1, age: { kind: 'sooty', span: 5.3 } },
  stone: { tile: 1.9, rough: .84, relief: 1, age: { kind: 'streaked', span: 6.1 } },
  roof: { tile: 3.3, rough: .72, relief: .9, age: { kind: 'mossy', span: 7.3 } },
  slab: { tile: 2.6, rough: .78, relief: .8, age: { ...paving, pools: .3, dry: 1 } },
  paver: { tile: 1.5, rough: .79, relief: 1, age: { ...paving, pools: .26, dry: 1 } },
  clinker: { tile: 2.1, rough: .79, relief: .9, age: { ...paving, pools: .2, dry: 1.1 } },
  mud: { tile: 2.2, rough: .79, relief: .9, age: { ...paving, pools: .36, dry: 1.17 } },
  soil: { tile: 3, rough: .95, relief: 1 },
  plank: { tile: 2, rough: .74, relief: .9, board: .235 },
  board: { tile: 1.3, rough: .86, relief: .9, board: .144, upright: true },
  quarry: { tile: 2, rough: .6, relief: .8 },
  // Landmarks: celadon bricks, and a layer of blue and white tiles. Its strips
  // repeat every 4.8 m.
  glazed: { tile: 1.44, rough: .2, relief: .75 },
  mural: { tile: 4.8, rough: .17, relief: .6 },
  greybrick: { tile: 1.44, rough: .86, relief: .8, age: { kind: 'streaked', span: 6.1 } },
} as const satisfies Record<string, Coating<string>>
export type Finish = keyof typeof finishes
export const finishNames = Object.keys(finishes) as Finish[]
export type Skins = SkinsOf<Finish>

// Weathered wood. Anything much darker would hide a dark uniform in front of it.
export const timber = 0xd8c6b2
export const darkTimber = 0xae9a87
