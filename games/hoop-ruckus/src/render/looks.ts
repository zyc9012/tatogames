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

export const looks: Record<PlayerId, Look> = {
  juno: { skin: 0x9a5c38, shade: 0x7c4327, hair: 0x4a1f3d, iris: 0x2b1712, bulk: 0.88, limb: 0.88, skull: 0.25, shoe: 0xffc93c, sock: 0xfff2d9, extras: juno },
  bram: { skin: 0xeea781, shade: 0xd07f5c, hair: 0xc9602b, iris: 0x274f6d, bulk: 1.3, limb: 1.24, skull: 0.215, shoe: 0xfff2d9, sock: 0xff5a43, extras: bram },
  sable: { skin: 0xcf9468, shade: 0xb0734c, hair: 0xe4e7f7, iris: 0x4b2c7f, bulk: 0.94, limb: 0.92, skull: 0.215, shoe: 0xb7f04a, sock: 0x2a2270, extras: sable, sleeve: 0xb7f04a },
  moss: { skin: 0x74452c, shade: 0x59321f, hair: 0x231a1c, iris: 0x1f1410, bulk: 1.22, limb: 1.14, skull: 0.24, shoe: 0xf4f1ff, sock: 0xb7f04a, extras: moss },
}
