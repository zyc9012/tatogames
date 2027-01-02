import type { Coating, SkinsOf } from '../finishes.ts'

const frosted = { kind: 'salted', span: 6.7 } as const

export const finishes = {
  // Boards: limewashed in the rooms, the same ones left bare to the weather,
  // and timber that has gone dark for floors, posts and beams.
  lime: { tile: 1.05, rough: .84, relief: .7 },
  grey: { from: 'lime', tint: 0xaca79e, tile: 1.05, rough: .88, relief: 1.1, age: frosted },
  timber: { tile: 1.5, rough: .82, relief: .9, board: 1.5 / 7, upright: true },
  // Trodden earth outside, frozen in places, and worn concrete in the works.
  yard: { tile: 3.4, rough: .9, relief: 1, age: { kind: 'wet', span: 12.7, pools: .13, dry: .97 } },
  floor: { tile: 4, rough: .62, relief: .8 },
  // The mine: cut faces, a floor of crushed salt with brine standing on it,
  // and the crust that grows wherever brine dries.
  salt: { tile: 2.4, rough: .5, relief: 1.1, age: { kind: 'bedded', span: 9.4 } },
  // Overhead the marks of the cutter would shimmer.
  vault: { from: 'salt', tile: 3.3, rough: .6, relief: .4, age: { kind: 'bedded', span: 9.4 } },
  trodden: { tile: 2.6, rough: .78, relief: .9, age: { kind: 'briny', span: 5.2, pools: .36, dry: 1 } },
  crust: { tile: 1.9, rough: .82, relief: .8 },
  // Shared with the hydropower station.
  brick: { tile: 1.25, rough: .8, relief: 1 },
  cast: { tile: 3.4, rough: .88, relief: 1, age: frosted },
  steel: { tile: 2.2, rough: .46, relief: 1 },
  rust: { tile: 1.6, rough: .82, relief: 1 },
  tin: { tile: 2.4, rough: .56, relief: 1 },
  plank: { tile: 1.6, rough: .82, relief: 1, board: .2 },
} as const satisfies Record<string, Coating<string>>
export type Finish = keyof typeof finishes
export const finishNames = Object.keys(finishes) as Finish[]
// Clear glass shows the sky outside.
export type Skins = SkinsOf<Finish | 'view'>

// Which of them keep their pictures with the other map.
export const borrowed: ReadonlySet<string> = new Set<Finish>(['brick', 'cast', 'steel', 'rust', 'tin', 'plank'])

// Rails and ladders alone are ochre, so that a way up shows from afar.
export const ochre = 0xb48a49
export const iron = 0x55534f
export const dark = 0x2b2a29
export const oak = 0xf3e6d2
export const beam = 0xd8cbb9
export const linen = 0xe9e4d6
