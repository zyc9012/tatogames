import type { Finish } from './finishes.ts'
import { divide, scale } from './plan.ts'

// One coat of a wall. It ends at a height above the ground, or at a level of
// the map if that is given instead. The last one reaches the top.
export interface Layer {
  finish: Finish
  tint?: number
  upTo?: number
  level?: number
  // The strip that ends it.
  edge?: number
}
export type Look = readonly Layer[]

// Every room has walls and a floor of its own, so that a glimpse of it tells
// where one is.
export interface Room {
  // In plan units, out to the middle of its walls.
  area: readonly [x0: number, z0: number, x1: number, z1: number]
  wall: Look
  floor: { finish: Finish, tint?: number }
  ceiling: { finish: Finish, tint?: number }
  // Metres between the posts along its walls, and their tint.
  posts?: number
  post?: number
}

const wood = 0xb9a58d
const boards = (tint: number, above: Finish, over = 0xffffff, upTo = 1.15): Look =>
  [{ finish: 'lime', tint, upTo, edge: wood }, { finish: above, tint: over }]
const planks = { finish: 'timber', tint: 0xdbd4cc } as const

export const upstairs = {
  gatehouse: {
    area: [315.5, 392.5, 340.2, 436], wall: boards(0xb3a489, 'lime', 0xf6efdf), floor: { finish: 'floor', tint: 0xf0e8da }, ceiling: planks,
    posts: 2.7,
  },
  // Dispatch: slate blue up to the shoulder and a floor of planks.
  dispatch: {
    area: [340.2, 337, 367.5, 381.2], wall: boards(0x7889a8, 'lime', 0xefece2, 1.5), floor: { finish: 'timber', tint: 0xd9c6ae },
    ceiling: { finish: 'lime', tint: 0xd8d2c6 }, posts: 3.4, post: 0x93979c,
  },
  // Bare planks all round, like the boxes for the cores.
  cores: {
    area: [367.5, 337, 398, 381.2], wall: [{ finish: 'lime', tint: 0xcdbba2 }], floor: { finish: 'floor', tint: 0xd8d0c2 },
    ceiling: planks,
    posts: 3.2, post: 0xa99782,
  },
  pithead: {
    area: [340.2, 381.2, 398, 434.2], wall: [{ finish: 'brick', tint: 0xf4efe4, upTo: 1.25, edge: wood }, { finish: 'lime' }],
    floor: { finish: 'floor' }, ceiling: planks, posts: 3.3,
  },
  // Rusty plates keep the brine off the walls of the settling room.
  ironDoor: {
    area: [339.5, 434.2, 398, 459.5], wall: [{ finish: 'rust', tint: 0xd6d1ce, upTo: 1.3, edge: 0x6d635b },
      { finish: 'lime', tint: 0xd9d0c2 }],
    floor: { finish: 'floor', tint: 0xc6bcae }, ceiling: planks, posts: 3.5, post: 0x8f8273,
  },
  assay: {
    area: [398, 406.2, 420.2, 437.8], wall: [{ finish: 'brick', tint: 0xffffff, upTo: 1.7, edge: 0x7f8f88 },
      { finish: 'lime', tint: 0xf4f1e8 }],
    floor: { finish: 'brick', tint: 0x9a8f86 }, ceiling: { finish: 'timber', tint: 0xb5a798 },
  },
  a: {
    area: [398, 337, 478, 471], wall: boards(0xb7b0a4, 'lime', 0xffffff, .95), floor: { finish: 'floor', tint: 0xf6f0e6 }, ceiling: planks,
    posts: 4,
  },
  porch: {
    area: [421, 471, 462, 502], wall: [{ finish: 'grey', tint: 0xf2e6d2 }], floor: { finish: 'timber', tint: 0xc9b69e }, ceiling: planks,
    posts: 2.6,
  },
  // Below the gallery it is dim: tarred boards and pipes.
  underGallery: {
    area: [478, 338.5, 519.7, 372], wall: [{ finish: 'timber', tint: 0xd6cdc4, upTo: 3.2, edge: 0x7c746b },
      { finish: 'lime', tint: 0xf3ecdc }],
    floor: { finish: 'cast', tint: 0xa9a49a }, ceiling: planks, posts: 3, post: 0x9b8c7a,
  },
  lockers: {
    area: [478, 372, 519.7, 396.5], wall: [{ finish: 'brick', tint: 0xf1ece0, upTo: 1.3, edge: wood }, { finish: 'lime', tint: 0xf7f0e0 }],
    floor: { finish: 'floor', tint: 0xdfe0d8 }, ceiling: planks, posts: 3,
  },
  // One passage is lined with planks, the other with sheets of iron.
  westPassage: {
    area: [377.5, 292.5, 401, 338.2], wall: [{ finish: 'lime', tint: 0xcab89f }], floor: { finish: 'timber', tint: 0xbdb0a2 },
    ceiling: planks,
    posts: 2.2, post: 0x9a8872,
  },
  eastPassage: {
    area: [476, 292.5, 502, 338.5], wall: [{ finish: 'tin', tint: 0xf4eae0 }], floor: { finish: 'cast', tint: 0xb9b5ac },
    ceiling: { finish: 'tin', tint: 0xb3a9a1 }, posts: 2.2, post: 0x8b8074,
  },
  rampHouse: {
    area: [400, 209, 477, 336], wall: [{ finish: 'cast', tint: 0xd7d2c6, level: .75, edge: wood }, { finish: 'lime', tint: 0xf4ebd8 }],
    floor: { finish: 'timber', tint: 0xf0e4d5 }, ceiling: planks, posts: 3.6,
  },
  shed: {
    area: [530.7, 481, 598.5, 563], wall: [{ finish: 'cast', tint: 0xcfcac0, upTo: 1, edge: 0x7d7468 }, { finish: 'tin', tint: 0xddd0c5 }],
    floor: { finish: 'floor', tint: 0xcfcac0 }, ceiling: { finish: 'tin', tint: 0xb5aaa1 }, posts: 3.7,
  },
  bay: {
    area: [509.5, 494, 530.7, 536], wall: [{ finish: 'grey', tint: 0xe9dcc6 }], floor: { finish: 'floor', tint: 0xb9b3a8 }, ceiling: planks,
    posts: 2.6,
  },
  shelter: {
    area: [501.5, 536, 543, 575.5], wall: [{ finish: 'lime', tint: 0xb5a792 }], floor: { finish: 'timber', tint: 0xb3a798 },
    ceiling: planks,
    posts: 2.4, post: 0x8b7c6b,
  },
} as const satisfies Record<string, Room>

const salt = { finish: 'salt' } as const
const vault = { finish: 'vault' } as const
const cave = { wall: [salt], floor: { finish: 'trodden' }, ceiling: vault } as const
export const downstairs = {
  // Painted brick keeps the brine from the motors.
  pumpRoom: {
    area: [483, 345, 525, 381.5], wall: [{ finish: 'cast', tint: 0xb4aea4, upTo: 1.2, edge: 0x6d6a64 },
      { finish: 'brick', tint: 0xf3f2ea }],
    floor: { finish: 'cast', tint: 0xb3b0a8 }, ceiling: { finish: 'cast', tint: 0xd8d4c8 },
  },
  lampRoom: {
    area: [377, 444, 403.5, 473.8], wall: [{ finish: 'timber', tint: 0xe2dad0, upTo: 2.05, edge: 0x9a8872 }, salt],
    floor: { finish: 'timber', tint: 0xc9bcad }, ceiling: vault,
  },
  duct: {
    area: [412, 457, 482, 474.3], wall: [{ finish: 'tin', tint: 0xb9bab4 }], floor: { finish: 'tin', tint: 0x9b9c97 },
    ceiling: { finish: 'tin', tint: 0x9b9c97 },
  },
  adit: { area: [521, 525.5, 545, 576], ...cave, wall: [{ finish: 'salt', tint: 0xc7b9a8 }], floor: { finish: 'trodden', tint: 0xb5aa9c },
    ceiling: { finish: 'vault', tint: 0xb9ab9a } },
  mine: { area: [360, 200, 560, 590], ...cave },
} as const satisfies Record<string, Room>

export type RoomName = keyof typeof upstairs | keyof typeof downstairs

// The first match wins. In plan units.
export function roomAt(x: number, y: number, z: number): (Room & { name: RoomName }) | undefined {
  const [u, v] = [x / scale + 44, z / scale + 205]
  const found = Object.entries<Room>(y < divide ? downstairs : upstairs).find(([, { area: [x0, z0, x1, z1] }]) =>
    u > x0 && u < x1 && v > z0 && v < z1)
  return found && { ...found[1], name: found[0] as RoomName }
}
