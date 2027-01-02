import type { Finish } from '../finishes.ts'
import { hall, scale } from '../plan.ts'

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

// Every room has colours, a floor and lamps of its own, so that a glimpse of
// it tells where one is. Green belongs to the generator hall alone.
export interface Room {
  // In plan units, out to the middle of its walls.
  area: readonly [x0: number, z0: number, x1: number, z1: number]
  // Tubes are cold and bright. Shades hang in rooms where people sit, and
  // caged lamps where nobody stays.
  light: 'tube' | 'shade' | 'cage'
  // Paint of its doors, windows and furniture of steel, and of their frames.
  steel: number
  frame: number
  wall: Look
  floor: { finish: Finish, tint?: number }
}

const white = 0xf4f4ef
const painted = (tint: number, edge: number, above = white, upTo = 1.25): Look =>
  [{ finish: 'plaster', tint, upTo, edge }, { finish: 'plaster', tint: above }]

export const rooms = {
  // Faded blue walls over a floor that was painted red.
  dormitory: {
    area: [133, 24, 281, 76], light: 'tube', steel: 0xc3d2dc, frame: 0x7f9db4,
    wall: painted(0xa6bbc7, 0x6b8799), floor: { finish: 'screed', tint: 0xb18b7e },
  },
  washroom: {
    area: [281, 35, 362, 76], light: 'tube', steel: 0xc3d2dc, frame: 0x7f9db4,
    wall: [{ finish: 'tile', upTo: 1.6, edge: 0x4f7fa6 }, { finish: 'plaster', tint: white }], floor: { finish: 'terrazzo',
      tint: 0xc9d3d6 },
  },
  kitchen: {
    area: [316, 76, 362, 139], light: 'shade', steel: 0xe6d7b4, frame: 0xa88c62,
    wall: [{ finish: 'tile', tint: 0xf4ead4, upTo: 1.45, edge: 0x9a6a58 }, { finish: 'plaster', tint: 0xefe2c6 }],
    floor: { finish: 'tile', tint: 0xb08a7a },
  },
  foyer: {
    area: [460, 18, 540, 82], light: 'tube', steel: 0xb8a88c, frame: 0x8f8068,
    wall: [{ finish: 'terrazzo', tint: 0xd9cdb8, upTo: 1, edge: 0x8a7350 }, { finish: 'plaster', tint: 0xf4efe2 }],
    floor: { finish: 'terrazzo', tint: 0xf4ead6 },
  },
  // Films and books after the shift.
  clubroom: {
    area: [540, 18, 707, 65], light: 'shade', steel: 0xb39a7c, frame: 0x7d6650,
    wall: [{ finish: 'oak', tint: 0xcabeae, upTo: 1.4, edge: 0x7d6650 }, { finish: 'plaster', tint: 0xf3e6cc }],
      floor: { finish: 'parquet' },
  },
  canteen: {
    area: [70, 262, 250, 365], light: 'shade', steel: 0xeadfc4, frame: 0xa88462,
    wall: painted(0xe5cd9d, 0x9a7350, 0xf5f1e6), floor: { finish: 'checker' },
  },
  stairwell: {
    area: [312, 214, 369, 299], light: 'cage', steel: 0xb9c0c2, frame: 0x6d7a80,
    wall: [{ finish: 'brick' }], floor: { finish: 'screed' },
  },
  watchRoom: {
    area: [259, 299, 342, 463], light: 'tube', steel: 0xb4c2cb, frame: 0x5f7685,
    wall: painted(0x9fadb6, 0x5f717d, 0xeef0ee), floor: { finish: 'plank' },
  },
  gallery: {
    area: [393, 376, 463, 477], light: 'cage', steel: 0xcba564, frame: 0xa08048,
    wall: [{ finish: 'board' }], floor: { finish: 'screed' },
  },
  relays: {
    area: [296, 463, 470, 530], light: 'tube', steel: 0xefe4c8, frame: 0x8d7c63,
    wall: [{ finish: 'plaster', tint: 0xd5cbb8, upTo: 1.5, edge: 0x7a6c58 }, { finish: 'cast' }], floor: { finish: 'screed',
      tint: 0xe2d8c6 },
  },
  // The way up to the generators.
  annex: {
    area: [736, 516, 795, 616], light: 'tube', steel: 0xceab98, frame: 0x946a55,
    wall: painted(0xceab98, 0x946a55, 0xf4efe6, 1.3), floor: { finish: 'terrazzo', tint: 0xf4ead6 },
  },
  turbines: {
    area: [619, 605, 795, 708], light: 'shade', steel: 0xa9bcae, frame: 0x93ab9b,
    wall: painted(0xb7d0bd, 0x6f9a80), floor: { finish: 'terrazzo', tint: 0xf6efdf },
  },
  toolroom: {
    area: [556, 657, 619, 704], light: 'tube', steel: 0xcfc7b2, frame: 0x978c76,
    wall: [{ finish: 'brick' }], floor: { finish: 'screed', tint: 0xe6e2da },
  },
} satisfies Record<string, Room>
export type RoomName = keyof typeof rooms

const all: readonly Room[] = Object.values(rooms)

// The room around a place, in metres. Below the tool room lies open ground.
export function roomAt(x: number, y: number, z: number): Room | undefined {
  const [u, v] = [x / scale + 9, z / scale - 43]
  const room = all.find(({ area: [x0, z0, x1, z1] }) => u >= x0 && u <= x1 && v >= z0 && v <= z1)
  return room === rooms.toolroom && y < hall - .5 ? undefined : room
}
