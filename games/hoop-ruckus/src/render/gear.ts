import { BoxGeometry, ConeGeometry, CylinderGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry, type Mesh } from 'three'

import type { GearId } from '../simulation/gear.ts'
import { Assembly } from './assembly.ts'
import type { Figure } from './figure.ts'
import { shoulderX, type BoneName, type Build } from './skeleton.ts'

const box = new BoxGeometry(1, 1, 1)
const ball = new SphereGeometry(1, 16, 11)
const tube = new CylinderGeometry(1, 1, 1, 18)
const spike = new ConeGeometry(1, 1, 7).translate(0, 0.5, 0)
const diamond = new OctahedronGeometry(1)
const jaw = new TorusGeometry(1, 0.42, 8, 18, 4.5)

const cream = 0xfff2d9
// How far the waist sticks out in front and behind, which grows with a belly.
const waist = ({ bulk }: Build) => 0.08 * bulk + Math.max(0, bulk - 1) * 0.1
const both = ['L', 'R'] as const

// Models what each thing looks like when worn. Every part hangs from one bone, with
// lengths as shares of the wearer's height, +z forwards and +x to their left.
const models: Record<GearId, (on: (bone: BoneName) => Assembly, build: Build) => void> = {
  // Folded flat against the back, with its tail hanging down.
  kite(on, { bulk }) {
    const z = -0.084 * bulk - 0.022
    const back = on('chest').add(diamond, 0xff5f7a, { y: 0.05, z, w: 0.1, h: 0.14, d: 0.01 })
      .add(box, cream, { y: 0.05, z: z - 0.009, w: 0.012, h: 0.26, d: 0.006 }).add(box, cream, { y: 0.05, z: z - 0.009, w: 0.19, h: 0.012, d: 0.006 })
    for (let i = 0; i < 4; i++) back.add(box, i % 2 ? 0xffc93c : 0x3fb8c9, { x: 0.014 * Math.sin(i * 2), y: -0.115 - i * 0.042, z, w: 0.044, h: 0.02, d: 0.008, roll: i % 2 ? 0.5 : -0.5 })
  },

  mitts(on) {
    for (const side of both) {
      on(`hand${side}`).add(ball, 0xe23b3b, { y: -0.056, z: 0.004, w: 0.036, h: 0.06, d: 0.048 }).add(ball, 0xe23b3b, { y: -0.042, z: 0.046, w: 0.017, h: 0.032, d: 0.018, pitch: -0.5 })
        .add(tube, 0xd9e0e6, { y: 0.004, w: 0.032, h: 0.026, d: 0.034 }).add(ball, 0xd9e0e6, { y: -0.102, z: 0.006, w: 0.024, h: 0.018, d: 0.034 })
    }
  },

  boots(on) {
    for (const side of both) {
      on(`foot${side}`).add(ball, 0x6d7985, { y: -0.012, z: 0.034, w: 0.05, h: 0.046, d: 0.094 }).add(tube, 0xc88f3c, { y: 0.036, w: 0.043, h: 0.056, d: 0.046 })
        .add(box, 0x3f4953, { y: -0.046, z: 0.032, w: 0.092, h: 0.02, d: 0.186 }).add(ball, 0xc88f3c, { y: -0.006, z: 0.1, w: 0.036, h: 0.034, d: 0.034 })
    }
  },

  // Odd ones, which is what makes them lucky.
  socks(on, { limb }) {
    for (const side of both) {
      const colors = side === 'L' ? [0xa6e22e, 0xff6fa8] : [0xff9f2e, 0x2aa7b8]
      const shin = on(`shin${side}`)
      for (let i = 0; i < 5; i++) shin.add(tube, colors[i % 2]!, { y: -0.082 - i * 0.021, z: -0.004, w: (0.0475 - i * 0.0028) * limb, h: 0.021, d: (0.0475 - i * 0.0028) * limb })
    }
  },

  toffee(on) {
    for (const side of both) {
      const hand = on(`hand${side}`).add(ball, 0xb4642a, { y: -0.074, w: 0.032, h: 0.044, d: 0.044 })
      for (const [z, y, size] of [[-0.022, -0.122, 0.009], [0.004, -0.134, 0.011], [0.026, -0.12, 0.008]] as const) hand.add(ball, 0xcf7f3a, { y, z, w: size, h: size * 1.9, d: size })
    }
  },

  // Tucked into the back of the shorts, clear of swinging arms.
  wrench(on, build) {
    const z = -waist(build) - 0.022
    on('hips').add(box, 0xbcc7d0, { x: 0.052, y: 0.018, z, w: 0.024, h: 0.13, d: 0.014, roll: -0.35 })
      .add(jaw, 0xbcc7d0, { x: 0.082, y: 0.1, z, w: 0.026, h: 0.026, d: 0.02, roll: 0.55 }).add(box, 0xff5a43, { x: 0.041, y: -0.013, z: z - 0.002, w: 0.028, h: 0.052, d: 0.015, roll: -0.35 })
  },

  watch(on, { limb }) {
    const r = 0.03 * limb
    on('foreL').add(tube, 0x2d3b4a, { y: -0.1, w: r, h: 0.026, d: r }).add(tube, 0xffc93c, { x: r + 0.004, y: -0.1, w: 0.036, h: 0.018, d: 0.036, roll: Math.PI / 2 })
      .add(tube, 0xffffff, { x: r + 0.012, y: -0.1, w: 0.028, h: 0.008, d: 0.028, roll: Math.PI / 2 }).add(box, 0xff5a43, { x: r + 0.006, y: -0.058, w: 0.012, h: 0.014, d: 0.012 })
      .add(box, 0x2d3b4a, { x: r + 0.018, y: -0.093, w: 0.003, h: 0.02, d: 0.004 })
  },

  thermos(on, build) {
    const z = -waist(build) - 0.032
    on('hips').add(tube, 0x2f8f6b, { x: -0.052, y: 0.02, z, w: 0.028, h: 0.12, d: 0.028 }).add(tube, cream, { x: -0.052, y: 0.02, z, w: 0.0288, h: 0.024, d: 0.0288 })
      .add(tube, 0xd9e0e6, { x: -0.052, y: 0.094, z, w: 0.022, h: 0.03, d: 0.022 })
  },

  // None under the arms, where nobody could put up with them.
  urchin(on, { bulk }) {
    const vest = on('chest')
    for (const [y, turn] of [[0.005, 0], [0.055, 0.3], [0.105, 0]] as const) {
      for (let i = 0; i < 14; i++) {
        const yaw = turn + i * Math.PI / 7
        if (Math.abs(Math.sin(yaw)) > 0.86) continue
        vest.add(spike, i % 2 ? 0x7a4fb0 : 0x563383, { x: Math.sin(yaw) * 0.092 * bulk, y, z: Math.cos(yaw) * 0.07 * bulk, w: 0.012, h: 0.058, d: 0.012, pitch: Math.PI / 2, yaw })
      }
    }
  },

  // Hanging from the neck on a ribbon.
  glasses(on, { bulk }) {
    const z = 0.08 * bulk + 0.02
    const pair = on('chest').add(box, 0xe0b04a, { y: 0.012, z, w: 0.026, h: 0.012, d: 0.02 })
    for (const side of [1, -1]) {
      pair.add(tube, 0xe0b04a, { x: side * 0.024, y: 0.012, z, w: 0.021, h: 0.044, d: 0.021, pitch: Math.PI / 2 }).add(tube, 0x24405c, { x: side * 0.024, y: 0.012, z: z + 0.022, w: 0.017, h: 0.004, d: 0.017, pitch: Math.PI / 2 })
        .add(box, 0xb23a4c, { x: side * 0.043, y: 0.087, z: 0.074 * bulk, w: 0.009, h: 0.14, d: 0.006, pitch: -0.12, roll: side * -0.24 })
    }
  },

  // On the shoulder, playing all match.
  radio(on, build) {
    const x = -shoulderX(build) / build.height * 1.04
    on('chest').add(box, 0x9a5a34, { x, y: 0.192, w: 0.062, h: 0.07, d: 0.12 }).add(box, cream, { x: x - 0.032, y: 0.186, w: 0.004, h: 0.044, d: 0.096 })
      .add(tube, 0x7b3f22, { x: x - 0.034, y: 0.186, z: 0.022, w: 0.018, h: 0.006, d: 0.018, roll: Math.PI / 2 }).add(tube, 0xffc93c, { x: x - 0.035, y: 0.196, z: -0.026, w: 0.008, h: 0.008, d: 0.008, roll: Math.PI / 2 })
      .add(box, 0xd9e0e6, { x, y: 0.276, z: -0.066, w: 0.005, h: 0.12, d: 0.005, pitch: -0.4 })
  },

  // Tucked into the waistband.
  ticket(on, build) {
    const z = waist(build) + 0.012
    on('hips').add(box, 0xffc93c, { x: 0.042, y: 0.022, z, w: 0.05, h: 0.074, d: 0.005, roll: -0.22, pitch: -0.1 })
      .add(box, 0xff5a43, { x: 0.036, y: 0.046, z: z + 0.001, w: 0.05, h: 0.014, d: 0.006, roll: -0.22, pitch: -0.1 }).add(box, 0x24405c, { x: 0.043, y: 0.016, z: z + 0.001, w: 0.03, h: 0.008, d: 0.006, roll: -0.22, pitch: -0.1 })
  },
}

// Puts gear on a figure, and returns the meshes so that they can be taken off again.
export function wear({ bones, build }: Figure, gear: readonly GearId[]) {
  const worn: Mesh[] = []
  for (const id of gear) {
    const parts: [BoneName, Assembly][] = []
    models[id](bone => {
      const part = new Assembly().at(0, 0, 0, 0, build.height)
      parts.push([bone, part])
      return part
    }, build)
    for (const [bone, part] of parts) {
      const mesh = part.build(0.55)
      bones[bone].add(mesh)
      worn.push(mesh)
    }
  }
  return worn
}

export function takeOff(worn: Mesh[]) {
  for (const mesh of worn.splice(0)) {
    mesh.removeFromParent()
    mesh.geometry.dispose()
    if (!Array.isArray(mesh.material)) mesh.material.dispose()
  }
}
