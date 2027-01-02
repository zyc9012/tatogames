import type { Box } from '../geometry.ts'
import { mx, mz, scale } from './plan.ts'
import type { Finish } from './finishes.ts'

// What a wall is made of where it is not plain white plaster, so that
// players can tell where they are at a glance.
export interface Look {
  finish: Finish
  tint?: number
  // Doors and windows are placed by hand.
  bare?: boolean
  // The landmark brings a roof of its own.
  roofless?: boolean
}

// Celadon fired with a little too much air, which turns it grey.
export const seagreen = 0xf0dedb

const barn: Look = { finish: 'board', tint: 0xf8f0e6 }
const stacks: Look = { finish: 'lime', bare: true }
const clan: Look = { finish: 'greybrick', bare: true, roofless: true }
const celadon: Look = { finish: 'glazed', tint: seagreen }
const guild: Look = { ...celadon, bare: true }
const plain: Look = { finish: 'lime', bare: true }

type Area = readonly [look: Look, x0: number, z0: number, x1: number, z1: number, facing?: readonly [x: number, z: number]]

// In plan units. The first area that holds the middle of a face wins.
const areas: readonly Area[] = [
  // The wood yard and its barn.
  [stacks, 142, 499, 187, 501, [0, 1]], [barn, 142, 522, 187, 575],
  // The hall of the clan, where the ways to A and B part.
  [clan, 347, 405, 381, 479],
  // Shops on both sides of Porcelain Street, and the mural at the head of Long.
  [plain, 399, 480, 469, 482, [0, 1]], [plain, 367, 523, 428, 525, [0, -1]], [plain, 519, 400, 588, 402, [0, 1]],
  // The hall of celadon beside A.
  [guild, 553, 507, 555, 530], [celadon, 549, 438, 652, 569],
]

// The look of a face, from its middle in metres and the way it faces.
export function lookAt(x: number, z: number, [nx, nz]: readonly [number, number]) {
  const u = x / scale + 43
  const v = z / scale + 32
  return areas.find(([, x0, z0, x1, z1, facing]) => u > x0 && u < x1 && v > z0 && v < z1 &&
    (!facing || facing[0] * nx + facing[1] * nz > .8))?.[0]
}

// A shop window without glass: a stretch of wall that opens onto rows of wares.
export const shelfRows = 3
export interface Opening {
  a: readonly [x: number, z: number]
  b: readonly [x: number, z: number]
  bottom: number
  top: number
  depth: number
}

const bay = (x0: number, x1: number, z: number): Opening => ({
  a: [mx(x0), mz(z)], b: [mx(x1), mz(z)], bottom: 2.42, top: 4.42, depth: .44,
})
export const bays = {
  north: [bay(403.5, 420.5, 481), bay(425.5, 442.5, 481), bay(447.5, 464.5, 481)],
  south: [bay(424, 405, 524), bay(383, 371, 524)],
} as const

// The space that each window takes from its house.
export const recesses: readonly Box[] = [...bays.north, ...bays.south].map(({ a, b, bottom, top, depth }) => {
  const back = a[1] + (b[0] > a[0] ? -depth : depth)
  return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], back), z1: Math.max(a[1], back), bottom, top }
})
