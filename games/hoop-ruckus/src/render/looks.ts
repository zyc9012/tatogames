import { Matrix4, TorusGeometry } from 'three'

import type { PlayerId } from '../simulation/roster.ts'
import { blob, loft, rigid, sweep, type Ring, type Sculpture } from './sculpt.ts'
import { bone } from './skeleton.ts'

export interface Look {
  skin: number
  // Darker skin for ears, nose and lips.
  shade: number
  hair: number
  iris: number
  bulk: number
  limb: number
  // Chin to crown as a share of height.
  skull: number
  shoe: number
  sock: number
  // Draws hair, hats and other extras in head units: chin at 0, crown at 1.
  extras: (head: HeadKit) => void
  sleeve?: number
}

// Adds parts to the head without repeating the scale, offset and bone every time.
export class HeadKit {
  private sculpture: Sculpture
  private base: Matrix4

  constructor(sculpture: Sculpture, base: Matrix4) {
    this.sculpture = sculpture
    this.base = base
  }

  add(geometry: Parameters<Sculpture['add']>[0], color: number, x = 0, y = 0, z = 0, pitch = 0, yaw = 0, roll = 0, joint: number = bone.head) {
    const place = new Matrix4().makeTranslation(x, y, z)
      .multiply(new Matrix4().makeRotationZ(roll))
      .multiply(new Matrix4().makeRotationY(yaw))
      .multiply(new Matrix4().makeRotationX(pitch))
    this.sculpture.add(geometry, color, rigid(joint), place.premultiply(this.base))
  }
}

export const skullRings: readonly Ring[] = [
  { y: 0, rx: 0.03, z: 0.07 },
  { y: 0.02, rx: 0.2, rz: 0.19, z: 0.06 },
  { y: 0.1, rx: 0.32, rz: 0.31, z: 0.04 },
  { y: 0.24, rx: 0.4, rz: 0.385, z: 0.02 },
  { y: 0.42, rx: 0.43, rz: 0.42, z: 0.005 },
  { y: 0.6, rx: 0.43, rz: 0.43, z: 0 },
  { y: 0.76, rx: 0.4, rz: 0.415, z: -0.005 },
  { y: 0.89, rx: 0.3, rz: 0.32, z: -0.012 },
  { y: 0.97, rx: 0.16, rz: 0.175, z: -0.015 },
  { y: 1, rx: 0.02, z: -0.015 },
]

// A close-fitting shell over the top of the skull, centered on it so that tipping
// it back raises the hairline over the forehead and drops it behind the ears.
function cap(from: number, swell: number, segments = 28) {
  const rings = skullRings.filter(ring => ring.y >= from)
  const grown = rings.map(ring => ({
    y: (ring.y - 0.5) * swell, rx: ring.rx * swell, rz: (ring.rz ?? ring.rx) * swell, z: ring.z ?? 0,
  }))
  return loft([{ ...grown[0]!, rx: grown[0]!.rx * 0.93, rz: grown[0]!.rz * 0.93 }, ...grown], segments)
}

function juno(head: HeadKit) {
  const { hair } = looks.juno
  head.add(cap(0.42, 1.085), hair, 0, 0.5, -0.03, -0.62)

  for (const side of [-1, 1]) {
    head.add(blob(0.3, 0.29, 0.28, 34, 30), hair, side * 0.44, 0.98, -0.1, 0, 0, 0, bone.hair)
    head.add(new TorusGeometry(0.11, 0.035, 8, 18), 0xffc93c, side * 0.3, 0.86, -0.06, 0, side * 1.05, side * 0.4)
    // Swim goggles pushed up on the forehead.
    head.add(blob(0.135, 0.105, 0.075), 0xffc93c, side * 0.155, 0.8, 0.36, -0.42, side * 0.3)
    head.add(blob(0.108, 0.078, 0.075), 0x4fe3f2, side * 0.16, 0.807, 0.385, -0.42, side * 0.3)
  }
  head.add(new TorusGeometry(0.432, 0.024, 8, 40), 0x20435e, 0, 0.77, -0.02, Math.PI / 2 - 0.17)
}

function bram(head: HeadKit) {
  const { hair } = looks.bram
  head.add(cap(0.42, 1.075), hair, 0, 0.5, -0.03, -0.58)
  head.add(blob(0.17, 0.15, 0.17, 16, 24), hair, 0, 1.1, -0.1, 0, 0, 0, bone.hair)
  head.add(new TorusGeometry(0.085, 0.03, 8, 18), 0xffc93c, 0, 1.0, -0.08, Math.PI / 2)

  // A full beard: curls along the jaw, with a parted moustache above the mouth.
  for (const [x, y, z, size] of [[0, -0.03, 0.3, 0.2], [0.19, 0.0, 0.25, 0.18], [0.33, 0.12, 0.13, 0.16], [0.41, 0.29, 0.02, 0.11]] as const) {
    head.add(blob(size, size * 1.05, size * 0.92, 18, 22), hair, x, y, z)
    if (x) head.add(blob(size, size * 1.05, size * 0.92, 18, 22), hair, -x, y, z)
  }
  for (const side of [-1, 1]) {
    head.add(sweep([[side * 0.005, 0.32, 0.455], [side * 0.1, 0.315, 0.45], [side * 0.23, 0.24, 0.385]], [0.04, 0.062, 0.022]), hair)
  }

  head.add(loft([{ y: -0.055, rx: 0.418 }, { y: -0.05, rx: 0.438 }, { y: 0.05, rx: 0.435 }, { y: 0.055, rx: 0.415 }], 36), 0xffc93c, 0, 0.755, -0.01, -0.1)
}

function sable(head: HeadKit) {
  const { hair } = looks.sable
  // Shaved sides under one long swoop that falls across the brow.
  head.add(cap(0.42, 1.07), 0x4a4d63, 0, 0.5, -0.03, -0.56)

  for (let i = 0; i < 11; i++) {
    const t = i / 10
    const z = 0.34 - 0.72 * t
    const fall = 0.32 + 0.2 * Math.sin(t * Math.PI)
    const root: [number, number, number] = [-0.2 + 0.05 * t, 0.9 + 0.05 * Math.sin(t * Math.PI), z * 0.72]
    head.add(sweep([
      root,
      [0.03, 1.07 + 0.03 * Math.sin(i * 2.1), z * 0.9],
      [0.3, 0.98 + 0.03 * Math.cos(i * 1.7), z],
      [0.46, 0.98 - fall, z * 0.96 + 0.02],
      [0.43, 0.84 - fall, z * 0.9 + 0.05],
    ], [0.06, 0.105, 0.11, 0.08, 0.008], 0.62), i % 3 === 1 ? 0xb9bfe0 : hair, 0, 0, 0, 0, 0, 0, i > 6 ? bone.hair : bone.head)
  }

  head.add(new TorusGeometry(0.045, 0.013, 8, 18), 0xb7f04a, -0.43, 0.32, 0.0, 0, Math.PI / 2)
}

function moss(head: HeadKit) {
  const { hair } = looks.moss
  const brim = 0xc3e85a
  head.add(cap(0.42, 1.07), hair, 0, 0.5, -0.03, -0.5)

  // Bucket hat, a little too small for him.
  head.add(loft([
    { y: 0.62, rx: 0.63 }, { y: 0.645, rx: 0.625 }, { y: 0.78, rx: 0.465 }, { y: 0.98, rx: 0.41 },
    { y: 1.1, rx: 0.37 }, { y: 1.145, rx: 0.29 }, { y: 1.15, rx: 0.01 },
  ], 36), brim, 0, 0.02, -0.03, -0.1)
  head.add(loft([{ y: 0.625, rx: 0.61 }, { y: 0.77, rx: 0.4 }, { y: 0.775, rx: 0.01 }], 32), 0x3a2f86, 0, 0.02, -0.03, -0.1)
  head.add(loft([{ y: 0.79, rx: 0.462 }, { y: 0.8, rx: 0.475 }, { y: 0.87, rx: 0.452 }, { y: 0.88, rx: 0.43 }], 36), 0x3a2f86, 0, 0.02, -0.03, -0.1)

  for (const side of [-1, 1]) {
    head.add(sweep([[side * 0.005, 0.32, 0.455], [side * 0.12, 0.325, 0.455], [side * 0.25, 0.27, 0.405], [side * 0.345, 0.35, 0.345]], [0.042, 0.062, 0.045, 0.01]), hair)
  }
}

// A flying cap with the goggles pushed up, and a tuft that will not stay in it.
function pip(head: HeadKit) {
  const { hair } = looks.pip
  const leather = 0x8a5632
  head.add(cap(0.42, 1.13), leather, 0, 0.5, -0.03, -0.6)
  head.add(sweep([[0, 0.94, 0.33], [0, 1.08, 0.12], [0, 1.09, -0.1], [0, 0.95, -0.38]], [0.02, 0.03, 0.03, 0.02], 0.5), 0x6b3f22)
  for (const [x, lean] of [[-0.09, 0.5], [0.02, 0.1], [0.12, -0.4]] as const) {
    head.add(sweep([[x, 0.8, 0.4], [x - lean * 0.12, 0.9, 0.5], [x - lean * 0.3, 0.86, 0.58]], [0.05, 0.045, 0.006], 0.7), hair)
  }

  for (const side of [-1, 1]) {
    head.add(blob(0.075, 0.2, 0.15), leather, side * 0.44, 0.38, -0.03)
    head.add(sweep([[side * 0.46, 0.24, 0.02], [side * 0.39, 0.06, 0.12], [side * 0.27, -0.05, 0.2]], [0.026, 0.024, 0.01], 0.5), 0x6b3f22)
    head.add(new TorusGeometry(0.115, 0.03, 10, 22), 0xe6b04a, side * 0.15, 0.9, 0.33, -0.62, side * 0.25)
    head.add(blob(0.1, 0.1, 0.03), 0x9fe8f5, side * 0.15, 0.9, 0.33, -0.62, side * 0.25)
    for (const [x, y] of [[0.2, 0.37], [0.26, 0.4], [0.24, 0.33]] as const) head.add(blob(0.013, 0.013, 0.01), 0xc9784e, side * x, y, 0.385)
  }
}

// A mint scarf with cream spots, tied behind, and a couple of pegs kept handy.
function dot(head: HeadKit) {
  const { hair } = looks.dot
  const scarf = 0x37b39a
  head.add(cap(0.42, 1.12), scarf, 0, 0.5, -0.04, -0.5)
  for (let i = 0; i < 26; i++) {
    // Spread the spots evenly over the crown and drop any that would land on the face.
    const y = 1 - i / 26 * 1.25
    const angle = i * 2.39996
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const [x, z] = [Math.sin(angle) * r * 0.475, Math.cos(angle) * r * 0.475]
    if (z > 0.2 && y < 0.62) continue
    if (y < 0) continue
    head.add(blob(0.052, 0.052, 0.052), 0xfff4dc, x, 0.56 + y * 0.5, z - 0.04)
  }
  head.add(blob(0.1, 0.09, 0.08), scarf, 0, 0.36, -0.5)
  for (const side of [-1, 1]) {
    head.add(sweep([[side * 0.04, 0.36, -0.5], [side * 0.2, 0.36, -0.6], [side * 0.3, 0.12, -0.6]], [0.05, 0.1, 0.02], 0.4), scarf)
    head.add(blob(0.085, 0.08, 0.075, 9, 14), hair, side * 0.27, 0.8, 0.33)
    head.add(blob(0.09, 0.085, 0.075, 9, 14), hair, side * 0.1, 0.84, 0.385)
    head.add(new TorusGeometry(0.05, 0.014, 8, 18), 0xffc93c, side * 0.45, 0.3, 0.0, 0, Math.PI / 2)
  }
  for (const [x, roll] of [[0.36, -0.5], [0.42, -0.75]] as const) head.add(loft([{ y: -0.12, rx: 0.022 }, { y: 0, rx: 0.03 }, { y: 0.13, rx: 0.026 }], 8, 2), 0xe9b978, x, 0.86, 0.12, 0, 0, roll)
}

// A welding mask flipped up over a sharp bob.
function zia(head: HeadKit) {
  const { hair } = looks.zia
  head.add(cap(0.42, 1.08), hair, 0, 0.5, -0.03, -0.6)
  for (const side of [-1, 1]) {
    head.add(sweep([[side * 0.33, 0.86, 0.12], [side * 0.47, 0.6, 0.1], [side * 0.47, 0.32, 0.12], [side * 0.4, 0.12, 0.2]], [0.08, 0.12, 0.12, 0.01], 0.55), side > 0 ? 0x2fc4c0 : hair)
    head.add(sweep([[side * 0.36, 0.8, -0.1], [side * 0.46, 0.5, -0.12], [side * 0.42, 0.2, -0.1]], [0.1, 0.13, 0.03], 0.6), hair)
    head.add(blob(0.05, 0.05, 0.05), 0xffb14f, side * 0.47, 0.76, 0.02)
  }
  // The mask hinges at the temples, so tipped back it sits over the brow like a visor.
  head.add(loft([
    { y: -0.31, rx: 0.02, rz: 0.01 }, { y: -0.3, rx: 0.3, rz: 0.1, square: 3 }, { y: -0.26, rx: 0.37, rz: 0.16, square: 3.4 }, { y: 0.02, rx: 0.42, rz: 0.2, square: 3.4 },
    { y: 0.26, rx: 0.4, rz: 0.17, square: 3.4 }, { y: 0.3, rx: 0.32, rz: 0.1, square: 3 }, { y: 0.31, rx: 0.02, rz: 0.01 },
  ], 32, 3), 0x3d4a63, 0, 1.12, 0.17, -1.05)
  head.add(loft([{ y: -0.09, rx: 0.2, rz: 0.03, square: 6 }, { y: 0.09, rx: 0.2, rz: 0.03, square: 6 }], 20, 1), 0x173b33, 0, 1.29, 0.27, -1.05)
  head.add(new TorusGeometry(0.44, 0.025, 8, 36), 0xffb14f, 0, 0.78, -0.02, Math.PI / 2 - 0.12)
}

// A driver's peaked cap over white whiskers that meet under the nose.
function otto(head: HeadKit) {
  const { hair } = looks.otto
  head.add(cap(0.42, 1.06), hair, 0, 0.5, -0.03, -0.35)
  head.add(loft([{ y: 0.7, rx: 0.43 }, { y: 0.72, rx: 0.46 }, { y: 0.86, rx: 0.47 }, { y: 0.88, rx: 0.45 }], 34, 2), 0xe6b04a, 0, 0, -0.02, -0.07)
  head.add(loft([{ y: 0.86, rx: 0.46 }, { y: 0.94, rx: 0.55 }, { y: 1.03, rx: 0.55 }, { y: 1.09, rx: 0.4 }, { y: 1.1, rx: 0.01 }], 34, 3), 0x27315c, 0, 0, -0.02, -0.07)
  head.add(loft([{ y: -0.016, rx: 0.01 }, { y: -0.014, rx: 0.33, rz: 0.2 }, { y: 0.014, rx: 0.34, rz: 0.21 }, { y: 0.016, rx: 0.01 }], 32, 1), 0x1a2140, 0, 0.73, 0.42, 0.24)

  for (const side of [-1, 1]) {
    for (const [x, y, z, size] of [[0.42, 0.52, 0.06, 0.09], [0.44, 0.38, 0.08, 0.13], [0.42, 0.23, 0.13, 0.15], [0.32, 0.12, 0.25, 0.12]] as const) {
      head.add(blob(size, size * 1.1, size * 0.95, 12, 18), hair, side * x, y, z)
    }
    head.add(sweep([[side * 0.01, 0.31, 0.46], [side * 0.14, 0.31, 0.45], [side * 0.27, 0.22, 0.37]], [0.05, 0.072, 0.05]), hair)
    head.add(blob(0.075, 0.06, 0.03), 0xe58a72, side * 0.27, 0.36, 0.34, 0, side * 0.6)
  }
}

// A straw hat as wide as her shoulders, a ribbon of flowers and round spectacles.
function fern(head: HeadKit) {
  const { hair } = looks.fern
  head.add(cap(0.36, 1.08), hair, 0, 0.5, -0.03, -0.45)
  for (let i = 0; i < 9; i++) {
    const angle = -Math.PI / 2 - 0.95 + i / 8 * (Math.PI + 1.9) + Math.PI
    head.add(blob(0.1, 0.1, 0.1, 9, 14), hair, Math.cos(angle) * 0.42, 0.42 + 0.05 * (i % 2), Math.sin(angle) * 0.4 - 0.02)
  }
  head.add(loft([
    { y: 0.7, rx: 0.86 }, { y: 0.72, rx: 0.85 }, { y: 0.78, rx: 0.5 }, { y: 0.96, rx: 0.42 }, { y: 1.06, rx: 0.33 }, { y: 1.09, rx: 0.01 },
  ], 40, 3), 0xf0cf83, 0, 0, -0.03, -0.12)
  head.add(loft([{ y: 0.705, rx: 0.84 }, { y: 0.77, rx: 0.42 }, { y: 0.775, rx: 0.01 }], 36, 2), 0xd9ad5c, 0, 0, -0.03, -0.12)
  head.add(loft([{ y: 0.79, rx: 0.5 }, { y: 0.8, rx: 0.505 }, { y: 0.87, rx: 0.475 }, { y: 0.88, rx: 0.46 }], 34, 1), 0x2f8f5b, 0, 0, -0.03, -0.12)
  for (const [angle, color] of [[0.35, 0xff8fb0], [0.75, 0xfff0f3], [1.12, 0xffc93c]] as const) {
    const [x, z] = [Math.sin(angle) * 0.5, Math.cos(angle) * 0.5]
    for (let k = 0; k < 5; k++) head.add(blob(0.045, 0.045, 0.03), color, x + Math.cos(k * 1.257) * 0.055, 0.9 + Math.sin(k * 1.257) * 0.055, z, 0, angle)
    head.add(blob(0.03, 0.03, 0.03), 0xd98a2b, x * 1.05, 0.9, z * 1.05)
  }
  for (const side of [-1, 1]) {
    head.add(new TorusGeometry(0.13, 0.014, 8, 26), 0x7a4a2a, side * 0.17, 0.49, 0.45, 0, side * 0.3)
    head.add(sweep([[side * 0.29, 0.51, 0.4], [side * 0.4, 0.52, 0.2], [side * 0.44, 0.5, 0]], [0.012, 0.012, 0.012], 1, 6, 3), 0x7a4a2a)
    head.add(blob(0.06, 0.045, 0.025), 0xf09a94, side * 0.27, 0.34, 0.35, 0, side * 0.6)
  }
  head.add(sweep([[-0.045, 0.5, 0.475], [0, 0.52, 0.485], [0.045, 0.5, 0.475]], [0.012, 0.012, 0.012], 1, 6, 2), 0x7a4a2a)
}

// A flat straw boater, white eyebrows and a moustache with its ends waxed up.
function basil(head: HeadKit) {
  const { hair } = looks.basil
  head.add(cap(0.42, 1.06), hair, 0, 0.5, -0.03, -0.38)
  head.add(loft([{ y: 0.79, rx: 0.66 }, { y: 0.8, rx: 0.68 }, { y: 0.825, rx: 0.68 }, { y: 0.835, rx: 0.66 }], 40, 1), 0xf3d994, 0, 0, -0.03, -0.1)
  head.add(loft([{ y: 0.8, rx: 0.45 }, { y: 1.02, rx: 0.445 }, { y: 1.045, rx: 0.42 }, { y: 1.05, rx: 0.01 }], 36, 2), 0xf3d994, 0, 0, -0.03, -0.1)
  head.add(loft([{ y: 0.835, rx: 0.455 }, { y: 0.84, rx: 0.462 }, { y: 0.93, rx: 0.46 }, { y: 0.935, rx: 0.45 }], 36, 1), 0x2f8f5b, 0, 0, -0.03, -0.1)
  head.add(blob(0.05, 0.05, 0.03), 0xffb3c7, 0.32, 0.9, 0.36)

  for (const side of [-1, 1]) {
    head.add(sweep([
      [side * 0.01, 0.325, 0.455], [side * 0.15, 0.33, 0.46], [side * 0.31, 0.29, 0.42], [side * 0.45, 0.35, 0.36], [side * 0.48, 0.47, 0.34],
    ], [0.04, 0.055, 0.04, 0.025, 0.008]), hair)
    head.add(blob(0.1, 0.05, 0.05, 8, 14), hair, side * 0.17, 0.72, 0.42, 0, side * 0.3)
  }
  head.add(blob(0.07, 0.1, 0.06, 8, 14), hair, 0, 0.03, 0.31)
}

// A neat side parting, thick round glasses, a pencil and a bow tie.
function dewey(head: HeadKit) {
  const { hair } = looks.dewey
  head.add(cap(0.42, 1.09), hair, 0, 0.5, -0.03, -0.55)
  head.add(sweep([[-0.24, 0.94, 0.2], [0, 0.98, 0.36], [0.24, 0.88, 0.4], [0.4, 0.68, 0.24]], [0.05, 0.13, 0.12, 0.02], 0.6), hair)
  head.add(sweep([[-0.24, 0.94, 0.2], [-0.34, 0.84, 0.28], [-0.42, 0.66, 0.16]], [0.05, 0.09, 0.02], 0.6), hair)
  for (const side of [-1, 1]) {
    head.add(new TorusGeometry(0.145, 0.026, 10, 28), 0x2a2333, side * 0.175, 0.5, 0.45, 0, side * 0.26)
    head.add(sweep([[side * 0.31, 0.53, 0.39], [side * 0.42, 0.54, 0.2], [side * 0.45, 0.5, 0]], [0.022, 0.02, 0.018], 1, 6, 3), 0x2a2333)
    head.add(loft([{ y: 0, rx: 0.025 }, { y: 0.07, rx: 0.055, rz: 0.04 }, { y: 0.13, rx: 0.075, rz: 0.03 }, { y: 0.135, rx: 0.01 }], 14, 2), 0xe9c46a, side * 0.015, -0.055, 0.31, 0, 0, side * -Math.PI / 2)
  }
  head.add(sweep([[-0.03, 0.51, 0.48], [0, 0.525, 0.485], [0.03, 0.51, 0.48]], [0.022, 0.022, 0.022], 1, 6, 2), 0x2a2333)
  head.add(blob(0.035, 0.04, 0.04), 0xc99a3a, 0, -0.055, 0.32)
  head.add(loft([{ y: -0.17, rx: 0.006 }, { y: -0.12, rx: 0.02 }, { y: 0.17, rx: 0.02 }, { y: 0.19, rx: 0.018 }], 8, 1), 0xf2a93b, 0.47, 0.6, 0.02, 1.25)
}

// A beehive with a white streak, pencils stuck through it and pointed glasses.
function margo(head: HeadKit) {
  const { hair } = looks.margo
  head.add(cap(0.42, 1.08), hair, 0, 0.5, -0.03, -0.6)
  head.add(loft([
    { y: 0.62, rx: 0.42, z: -0.08 }, { y: 0.84, rx: 0.5, z: -0.09 }, { y: 1.14, rx: 0.47, z: -0.12 }, { y: 1.42, rx: 0.35, z: -0.15 }, { y: 1.6, rx: 0.17, z: -0.17 }, { y: 1.65, rx: 0.01, z: -0.17 },
  ], 34, 5), hair, 0, 0, 0, 0, 0, 0, bone.hair)
  for (const y of [0.95, 1.16, 1.36]) head.add(new TorusGeometry(0.49 - (y - 0.95) * 0.27, 0.035, 8, 36), 0x2c5563, 0, y, -0.1 - (y - 0.95) * 0.1, Math.PI / 2 - 0.12, 0, 0, bone.hair)
  head.add(sweep([[0.2, 0.86, 0.33], [0.26, 1.12, 0.29], [0.14, 1.38, 0.15], [0.02, 1.58, -0.06]], [0.05, 0.06, 0.05, 0.01], 0.45), 0xf4f1ee, 0, 0, 0, 0, 0, 0, bone.hair)
  for (const [roll, color] of [[0.95, 0xf2a93b], [-0.8, 0xe2574c]] as const) {
    head.add(loft([{ y: -0.5, rx: 0.006 }, { y: -0.43, rx: 0.024 }, { y: 0.42, rx: 0.024 }, { y: 0.5, rx: 0.022 }], 8, 1), color, 0, 1.24, -0.14, 0.2, 0, roll, bone.hair)
  }
  for (const side of [-1, 1]) {
    head.add(sweep([
      [side * 0.05, 0.52, 0.475], [side * 0.18, 0.58, 0.46], [side * 0.34, 0.65, 0.37], [side * 0.3, 0.5, 0.41], [side * 0.18, 0.41, 0.455], [side * 0.06, 0.45, 0.475], [side * 0.05, 0.52, 0.475],
    ], [0.017, 0.02, 0.024, 0.018, 0.016, 0.016, 0.017], 1, 7, 4), 0xc2385a)
    head.add(blob(0.028, 0.045, 0.028), 0xe9c46a, side * 0.45, 0.31, 0.02)
  }
}

// Golden curls piled high under a plume, a painted beauty spot and a pleated ruff.
function viola(head: HeadKit) {
  const { hair } = looks.viola
  head.add(cap(0.42, 1.08), hair, 0, 0.5, -0.03, -0.6)
  for (const [x, y, z, size] of [
    [0, 1.02, 0.12, 0.2], [0.24, 0.96, 0.1, 0.18], [-0.24, 0.96, 0.1, 0.18], [0.13, 1.14, -0.06, 0.19], [-0.13, 1.14, -0.06, 0.19],
    [0.36, 0.76, -0.04, 0.17], [-0.36, 0.76, -0.04, 0.17], [0, 1.0, -0.3, 0.22],
  ] as const) head.add(blob(size, size * 0.95, size, 11, 18), hair, x, y, z, 0, 0, 0, bone.hair)
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) head.add(blob(0.075, 0.09, 0.075, 8, 12), hair, side * (0.44 - k * 0.012), 0.5 - k * 0.17, 0.02 - k * 0.02, 0, 0, 0, bone.hair)
    // Stage lashes.
    head.add(sweep([[side * 0.2, 0.6, 0.42], [side * 0.29, 0.62, 0.38], [side * 0.35, 0.66, 0.34]], [0.014, 0.018, 0.005], 1, 6, 3), 0x2a1a22)
  }
  head.add(sweep([[0.18, 1.1, 0.1], [0.34, 1.42, 0.02], [0.24, 1.72, -0.16], [0.02, 1.76, -0.34]], [0.03, 0.12, 0.13, 0.02], 0.25), 0xe04f63, 0, 0, 0, 0, 0, 0, bone.hair)
  head.add(blob(0.05, 0.05, 0.05), 0x6fd3d0, 0.18, 1.08, 0.16, 0, 0, 0, bone.hair)
  head.add(blob(0.017, 0.017, 0.012), 0x3a1b22, 0.24, 0.27, 0.385)
  // Pleats, each a flat loop standing on edge around the neck.
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2
    head.add(blob(0.135, 0.06, 0.042), i % 2 ? 0xfffaf0 : 0xe6dac2, Math.sin(angle) * 0.27, -0.045 + (i % 2) * 0.022, Math.cos(angle) * 0.25, 0, angle + Math.PI / 2)
  }
}

// A rolled beanie, a short beard, and the headset he runs the show with.
function hobb(head: HeadKit) {
  const { hair } = looks.hobb
  head.add(cap(0.42, 1.1), 0x2d2a3a, 0, 0.5, -0.03, -0.52)
  head.add(loft([{ y: 0.66, rx: 0.455 }, { y: 0.68, rx: 0.49 }, { y: 0.8, rx: 0.485 }, { y: 0.82, rx: 0.45 }], 34, 2), 0x453f58, 0, 0, -0.02, -0.16)
  for (const [x, y, z, size] of [[0, 0.03, 0.31, 0.15], [0.17, 0.06, 0.29, 0.14], [0.31, 0.15, 0.18, 0.13], [0.39, 0.3, 0.06, 0.09]] as const) {
    head.add(blob(size, size * 0.85, size * 0.75, 12, 18), hair, x, y, z)
    if (x) head.add(blob(size, size * 0.85, size * 0.75, 12, 18), hair, -x, y, z)
  }
  head.add(sweep([[-0.2, 0.27, 0.41], [0, 0.32, 0.455], [0.2, 0.27, 0.41]], [0.02, 0.045, 0.02]), hair)

  head.add(sweep([[-0.48, 0.5, 0], [-0.42, 0.9, 0], [0, 1.1, -0.02], [0.42, 0.9, 0], [0.48, 0.5, 0]], [0.03, 0.03, 0.03, 0.03, 0.03], 0.7), 0x17151f)
  for (const side of [-1, 1]) head.add(blob(0.06, 0.14, 0.13), 0x17151f, side * 0.49, 0.46, 0.0)
  head.add(sweep([[0.51, 0.4, 0.05], [0.46, 0.2, 0.3], [0.26, 0.13, 0.46]], [0.014, 0.014, 0.014], 1, 6, 4), 0x17151f)
  head.add(blob(0.045, 0.04, 0.05), 0xf2b632, 0.24, 0.13, 0.47)
}

// A brass loupe over one eye, and a ponytail wound like a spring.
function tilly(head: HeadKit) {
  const { hair } = looks.tilly
  head.add(cap(0.42, 1.085), hair, 0, 0.5, -0.03, -0.55)
  head.add(sweep([[-0.3, 0.86, 0.26], [-0.1, 0.94, 0.4], [0.16, 0.9, 0.41], [0.36, 0.72, 0.28]], [0.03, 0.1, 0.1, 0.015], 0.55), hair)
  head.add(new TorusGeometry(0.085, 0.035, 8, 18), 0xe6b04a, 0, 1.03, -0.16, Math.PI / 2)
  head.add(sweep(Array.from({ length: 25 }, (_, i) => {
    const angle = i * 0.98
    return [Math.cos(angle) * (0.13 + i * 0.002), 1.04 + i * 0.027, -0.16 + Math.sin(angle) * (0.13 + i * 0.002) - i * 0.004] as const
  }), [0.05, 0.055, 0.055, 0.05, 0.012], 1, 8, 4), hair, 0, 0, 0, 0, 0, 0, bone.hair)

  head.add(loft([{ y: -0.03, rx: 0.12 }, { y: -0.02, rx: 0.135 }, { y: 0.09, rx: 0.115 }, { y: 0.1, rx: 0.13 }, { y: 0.13, rx: 0.13 }, { y: 0.135, rx: 0.1 }], 24, 1), 0xd9a13f, -0.17, 0.5, 0.42, Math.PI / 2, -0.35)
  head.add(blob(0.1, 0.1, 0.03), 0xcff4f0, -0.205, 0.5, 0.53, 0, -0.35)
  head.add(new TorusGeometry(0.437, 0.014, 8, 40), 0x5b3a22, 0, 0.62, -0.02, Math.PI / 2 + 0.16)
  for (const side of [-1, 1]) for (const [x, y] of [[0.22, 0.35], [0.28, 0.38]] as const) head.add(blob(0.013, 0.013, 0.01), 0xc47a4e, side * x, y, 0.38)
}

// Bald as a bell under a pair of ear muffs, with the eyebrows to make up for it.
function gus(head: HeadKit) {
  const { hair } = looks.gus
  const wool = 0xe2574c
  head.add(sweep([[-0.5, 0.5, -0.02], [-0.45, 0.92, -0.02], [0, 1.13, -0.03], [0.45, 0.92, -0.02], [0.5, 0.5, -0.02]], [0.04, 0.04, 0.04, 0.04, 0.04], 0.8), 0x2d6f77)
  for (const side of [-1, 1]) {
    head.add(blob(0.12, 0.2, 0.2, 22, 24), wool, side * 0.49, 0.46, -0.01)
    head.add(blob(0.11, 0.055, 0.05, 8, 14), hair, side * 0.17, 0.73, 0.42, 0, side * 0.3, side * -0.12)
    head.add(sweep([[side * 0.005, 0.315, 0.455], [side * 0.13, 0.3, 0.45], [side * 0.24, 0.16, 0.39], [side * 0.25, 0.02, 0.33]], [0.04, 0.062, 0.05, 0.012]), hair)
  }
  // A shine on the crown.
  head.add(blob(0.09, 0.015, 0.06), 0xfff0dd, 0.13, 0.985, 0.12, 0.2, 0, -0.35)
}

export const looks: Record<PlayerId, Look> = {
  juno: { skin: 0x9a5c38, shade: 0x7c4327, hair: 0x4a1f3d, iris: 0x2b1712, bulk: 0.88, limb: 0.88, skull: 0.25, shoe: 0xffc93c, sock: 0xfff2d9, extras: juno },
  bram: { skin: 0xeea781, shade: 0xd07f5c, hair: 0xc9602b, iris: 0x274f6d, bulk: 1.3, limb: 1.24, skull: 0.215, shoe: 0xfff2d9, sock: 0xff5a43, extras: bram },
  sable: { skin: 0xcf9468, shade: 0xb0734c, hair: 0xe4e7f7, iris: 0x4b2c7f, bulk: 0.94, limb: 0.92, skull: 0.215, shoe: 0xb7f04a, sock: 0x2a2270, extras: sable, sleeve: 0xb7f04a },
  moss: { skin: 0x74452c, shade: 0x59321f, hair: 0x231a1c, iris: 0x1f1410, bulk: 1.22, limb: 1.14, skull: 0.24, shoe: 0xf4f1ff, sock: 0xb7f04a, extras: moss },
  pip: { skin: 0xf2c29a, shade: 0xd89a70, hair: 0xe2a94b, iris: 0x3f7a5a, bulk: 0.84, limb: 0.84, skull: 0.29, shoe: 0xff6f61, sock: 0xfdf6e3, extras: pip },
  dot: { skin: 0x8d5a3b, shade: 0x6f4128, hair: 0x2a1d22, iris: 0x2b1712, bulk: 1.26, limb: 1.2, skull: 0.245, shoe: 0xfdf6e3, sock: 0x3fa9e0, extras: dot },
  zia: { skin: 0xc98e62, shade: 0xa96d46, hair: 0x1d1b2b, iris: 0x4a2c18, bulk: 1, limb: 1, skull: 0.235, shoe: 0xff9f2e, sock: 0xffe26a, extras: zia, sleeve: 0x4a3a2c },
  otto: { skin: 0xf0b48f, shade: 0xd48f6a, hair: 0xeae6df, iris: 0x35506d, bulk: 1.36, limb: 1.2, skull: 0.215, shoe: 0x4a3a2c, sock: 0xff9f2e, extras: otto },
  fern: { skin: 0xf3cdb0, shade: 0xdba583, hair: 0xf4f1ee, iris: 0x4a7fa0, bulk: 0.96, limb: 0.86, skull: 0.29, shoe: 0xffb3c7, sock: 0x2f8f5b, extras: fern },
  basil: { skin: 0x6b4530, shade: 0x523222, hair: 0xe4e0d8, iris: 0x23150f, bulk: 0.94, limb: 0.92, skull: 0.215, shoe: 0xfff0f3, sock: 0xffb3c7, extras: basil },
  dewey: { skin: 0xe9b98c, shade: 0xcb9464, hair: 0x17151d, iris: 0x2b1a14, bulk: 1.16, limb: 1.02, skull: 0.275, shoe: 0x6b3b23, sock: 0xe9c46a, extras: dewey },
  margo: { skin: 0xf1c7ab, shade: 0xd59d7f, hair: 0x1f3b45, iris: 0x3c6b57, bulk: 0.9, limb: 0.9, skull: 0.205, shoe: 0xe9c46a, sock: 0x96324f, extras: margo },
  viola: { skin: 0xf4d0b5, shade: 0xdca687, hair: 0xe8b94a, iris: 0x3f6fae, bulk: 0.92, limb: 0.92, skull: 0.24, shoe: 0xe04f63, sock: 0xfff5da, extras: viola },
  hobb: { skin: 0xa86f4a, shade: 0x885233, hair: 0x2b2222, iris: 0x2b1712, bulk: 1.28, limb: 1.18, skull: 0.225, shoe: 0xf2b632, sock: 0x453f58, extras: hobb },
  tilly: { skin: 0xf6d2b8, shade: 0xdda684, hair: 0x9a5a2c, iris: 0x4f7a3f, bulk: 0.88, limb: 0.88, skull: 0.275, shoe: 0x2d6f77, sock: 0xe0a03c, extras: tilly },
  gus: { skin: 0xd9a27c, shade: 0xb97f58, hair: 0x3a2a24, iris: 0x35506d, bulk: 1.38, limb: 1.26, skull: 0.21, shoe: 0xf2dfb4, sock: 0xc8643c, extras: gus },
}
