import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, TorusGeometry,
  type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { Assembly } from '../../render/assembly.ts'
import { blob, loft, sweep } from '../../render/sculpt.ts'
import { Surface } from '../../render/surface.ts'
import { board, halfLength, halfWidth } from '../../simulation/court.ts'
import { Random } from '../../simulation/random.ts'
import { depth } from './pool.ts'
import { pavingTexture } from './tiles.ts'

const cream = 0xfff0d2
const coral = 0xff6a4d
const yellow = 0xffc93c
const teal = 0x2f9fa0
const navy = 0x1f4b78
const wood = 0xb9794a
const steel = 0xe9eef0

const box = new BoxGeometry()
const slab = new RoundedBoxGeometry(1, 1, 1, 2, 0.1)
const pole = new CylinderGeometry(1, 1, 1, 14)
const ball = new SphereGeometry(1, 18, 12)

type Placer = Assembly

// Striped changing huts, the lido's skyline.
function hut(deck: Placer, x: number, z: number, main: number, roof: number, yaw = 0) {
  deck.at(x, depth, z, yaw)
  deck.add(box, main, { y: 1.15, w: 1.7, h: 2.3, d: 1.5 })
  for (let i = 0; i < 4; i++) deck.add(box, cream, { x: -0.64 + i * 0.425, y: 1.15, z: 0.755, w: 0.2, h: 2.28, d: 0.02 })
  deck.add(slab, roof, { x: -0.5, y: 2.62, w: 1.24, h: 0.12, d: 1.86, roll: 0.62 })
  deck.add(slab, roof, { x: 0.5, y: 2.62, w: 1.24, h: 0.12, d: 1.86, roll: -0.62 })
  deck.add(loft([{ y: 2.28, rx: 0.84, rz: 0.02, square: 9 }, { y: 2.9, rx: 0.03, rz: 0.02, square: 9 }], 8, 1), main, { z: 0.74 })
  deck.add(slab, wood, { y: 0.92, z: 0.79, w: 0.82, h: 1.8, d: 0.06 })
  deck.add(ball, yellow, { x: 0.28, y: 0.92, z: 0.84, w: 0.045, h: 0.045, d: 0.045 })
  deck.add(new TorusGeometry(0.15, 0.035, 8, 20), cream, { y: 1.42, z: 0.83 })
  deck.add(pole, navy, { y: 1.42, z: 0.825, w: 0.14, h: 0.02, d: 0.14, pitch: Math.PI / 2 })
}

function parasol(deck: Placer, x: number, z: number, main: number, lean = 0) {
  deck.at(x, depth, z, lean * 3)
  deck.add(pole, cream, { y: 1.15, w: 0.035, h: 2.3, d: 0.035, roll: lean })
  // Eight panels in alternating colors.
  for (let i = 0; i < 8; i++) {
    deck.add(new ConeGeometry(1.28, 0.52, 3, 1, true, i * Math.PI / 4, Math.PI / 4), i % 2 ? cream : main, { x: -Math.sin(lean) * 2.2, y: 2.3, roll: lean })
    deck.add(new ConeGeometry(1.26, 0.5, 3, 1, true, i * Math.PI / 4, Math.PI / 4).scale(-1, 1, 1), 0xd9c4a0, { x: -Math.sin(lean) * 2.2, y: 2.28, roll: lean })
  }
  deck.add(ball, main, { x: -Math.sin(lean) * 2.5, y: 2.6, w: 0.07, h: 0.07, d: 0.07 })
}

function lounger(deck: Placer, x: number, y: number, z: number, main: number, yaw: number) {
  deck.at(x, y, z, yaw)
  for (let i = 0; i < 6; i++) deck.add(slab, i % 2 ? cream : main, { y: 0.3, z: -0.3 + i * 0.22, w: 0.62, h: 0.07, d: 0.21 })
  for (let i = 0; i < 4; i++) deck.add(slab, i % 2 ? main : cream, { y: 0.38 + i * 0.13, z: -0.48 - i * 0.16, w: 0.62, h: 0.07, d: 0.21, pitch: 0.68 })
  for (const side of [-0.27, 0.27]) {
    for (const leg of [-0.35, 0.7]) deck.add(pole, wood, { x: side, y: 0.14, z: leg, w: 0.025, h: 0.28, d: 0.025 })
  }
}

function palm(deck: Placer, x: number, z: number, tall: number, seed: number) {
  const random = new Random(seed)
  deck.at(x, depth, z, random.next() * 6)
  deck.add(sweep([[0, 0, 0], [0.12, tall * 0.35, 0], [0.34, tall * 0.7, 0.05], [0.72, tall, 0.1]], [0.17, 0.12, 0.1, 0.085], 1, 10, 7), 0xa8764d)
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4 + random.next() * 0.4
    const long = random.between(1.35, 1.9)
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const lift = random.between(0.1, 0.55)
    deck.add(sweep([
      [0.72, tall, 0.1], [0.72 + cos * long * 0.4, tall + lift, 0.1 + sin * long * 0.4],
      [0.72 + cos * long * 0.8, tall + lift * 0.4 - 0.2, 0.1 + sin * long * 0.8], [0.72 + cos * long, tall - 0.75, 0.1 + sin * long],
    ], [0.05, 0.24, 0.19, 0.01], 0.13, 8, 5), i % 3 ? 0x3f8f58 : 0x5aa85f)
  }
  for (const [dx, dz] of [[0.12, 0.08], [-0.1, 0.1], [0, -0.13]] as const) deck.add(ball, 0x7b5535, { x: 0.72 + dx, y: tall - 0.12, z: 0.1 + dz, w: 0.1, h: 0.11, d: 0.1 })
}

// A pot of something bright, for the gaps between bigger props.
function planter(deck: Placer, x: number, y: number, z: number, bloom: number, seed: number) {
  const random = new Random(seed)
  deck.at(x, y, z)
  deck.add(loft([{ y: 0, rx: 0.2 }, { y: 0.34, rx: 0.29 }, { y: 0.4, rx: 0.32 }, { y: 0.42, rx: 0.27 }], 18, 2), 0xd9714a)
  deck.add(blob(0.36, 0.3, 0.36, 26, 18), 0x4d9a58, { y: 0.62 })
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.4
    const up = random.between(0.2, 0.95)
    const out = 0.35 * Math.cos(up * 1.2)
    deck.add(ball, i % 3 ? bloom : cream, { x: Math.cos(angle) * out, y: 0.62 + up * 0.32, z: Math.sin(angle) * out, w: 0.055, h: 0.05, d: 0.055 })
  }
}

// The old diving tower. One hoop hangs off its lowest platform.
function divingTower(deck: Placer) {
  const x = -halfLength - 2.1
  deck.at(x, depth, 0)
  for (const [px, pz] of [[-1, -1.05], [-1, 1.05], [0.75, -1.05], [0.75, 1.05]] as const) {
    deck.add(slab, cream, { x: px, y: 2.7, z: pz, w: 0.24, h: 5.4, d: 0.24 })
  }
  for (const [y, reach] of [[2.45, 1.5], [5.4, 1.95]] as const) {
    deck.add(slab, coral, { x: 0.1 + reach / 4, y, w: 2.3 + reach / 2, h: 0.18, d: 2.5 })
    deck.add(slab, yellow, { x: 1.25 + reach / 2, y: y + 0.12, w: reach, h: 0.07, d: 0.72 })
    for (const pz of [-1.18, 1.18]) {
      deck.add(pole, steel, { x: 0, y: y + 0.88, z: pz, w: 0.03, h: 2.1, d: 0.03, roll: Math.PI / 2 })
      for (const px of [-1, 0, 1]) deck.add(pole, steel, { x: px, y: y + 0.5, z: pz, w: 0.025, h: 0.8, d: 0.025 })
    }
  }
  for (let i = 0; i < 17; i++) deck.add(pole, steel, { x: -1.22, y: 0.2 + i * 0.33, w: 0.028, h: 0.6, d: 0.028, pitch: Math.PI / 2 })
  for (const pz of [-0.3, 0.3]) deck.add(pole, steel, { x: -1.22, y: 3, z: pz, w: 0.035, h: 6, d: 0.035 })

  // Arms holding the backboard out over the court, just below the platform.
  hoopArms(deck, -1)
}

function hoopArms(deck: Placer, end: number) {
  deck.at()
  const from = halfLength + 1.55
  for (const z of [-0.45, 0.45]) {
    deck.add(pole, navy, { x: end * (from + board.x + board.depth) / 2, y: 4.86, z, w: 0.06, h: from - board.x - board.depth, d: 0.06, roll: Math.PI / 2 })
    deck.add(pole, navy, { x: end * (from + board.x + board.depth) / 2, y: 2.9, z, w: 0.06, h: from - board.x - board.depth, d: 0.05, roll: Math.PI / 2 })
  }
}

// A looping slide holds the other hoop.
function slideTower(deck: Placer) {
  const x = halfLength + 2.1
  deck.at(x, depth, 0)
  for (const [px, pz] of [[-0.75, -1.05], [-0.75, 1.05], [1, -1.05], [1, 1.05]] as const) deck.add(slab, cream, { x: px, y: 2.4, z: pz, w: 0.24, h: 4.8, d: 0.24 })
  deck.add(slab, teal, { x: 0.12, y: 4.8, w: 2.4, h: 0.18, d: 2.5 })
  deck.add(slab, teal, { x: 0.12, y: 2.4, w: 2.2, h: 0.14, d: 2.4 })
  for (const pz of [-1.18, 1.18]) deck.add(slab, cream, { x: 0.12, y: 5.25, z: pz, w: 2.4, h: 0.7, d: 0.08 })
  deck.add(new ConeGeometry(2.05, 1.15, 4), coral, { x: 0.12, y: 6.9, yaw: Math.PI / 4 })
  for (const [px, pz] of [[-0.95, -1.1], [-0.95, 1.1], [1.2, -1.1], [1.2, 1.1]] as const) deck.add(pole, cream, { x: px, y: 5.7, z: pz, w: 0.05, h: 1.7, d: 0.05 })

  const path = Array.from({ length: 12 }, (_, i) => {
    const angle = -Math.PI / 2 - i * 0.62
    const spread = 1.75
    return [1.1 + Math.cos(angle) * spread, 4.75 - i * 0.37, -2.6 + Math.sin(angle) * spread - i * 0.06] as const
  })
  deck.add(sweep(path, path.map(() => 0.52), 0.6, 16, 6), yellow)
  for (const i of [3, 6, 9]) deck.add(pole, cream, { x: path[i]![0], y: path[i]![1] / 2, z: path[i]![2], w: 0.07, h: path[i]![1], d: 0.07 })
  hoopArms(deck, 1)
}

// Swimming bits and bobs on the near side, seen from above along the bottom of the screen.
function nearSide(deck: Placer) {
  const y = 0.12
  const duck = (x: number, z: number, yaw: number, size: number) => {
    deck.at(x, y, z, yaw, size)
    deck.add(ball, yellow, { y: 0.13, w: 0.19, h: 0.14, d: 0.24 })
    deck.add(ball, yellow, { y: 0.32, z: 0.12, w: 0.115, h: 0.115, d: 0.115 })
    deck.add(new ConeGeometry(0.05, 0.12, 10), 0xff7a2b, { y: 0.31, z: 0.26, pitch: Math.PI / 2 })
    for (const side of [-1, 1]) deck.add(ball, 0x1b1420, { x: side * 0.055, y: 0.35, z: 0.2, w: 0.018, h: 0.022, d: 0.018 })
    deck.add(ball, 0xffdf74, { y: 0.2, z: -0.22, w: 0.07, h: 0.07, d: 0.09 })
  }
  duck(-4.2, 7.15, 0.6, 1)
  duck(-3.72, 7.35, -0.4, 0.72)
  duck(-3.35, 7.2, 0.2, 0.6)

  const towel = (x: number, z: number, yaw: number, main: number) => {
    deck.at(x, y, z, yaw)
    for (let i = 0; i < 7; i++) deck.add(box, i % 2 ? cream : main, { x: -0.72 + i * 0.24, y: 0.015, w: 0.24, h: 0.025, d: 0.85 })
  }
  towel(1.6, 7.35, 0.12, coral)
  towel(6.9, 7.3, -0.2, teal)
  towel(-8.2, 7.4, 0.25, yellow)

  // Flip-flops, a swim ring and a radio.
  for (const [x, z, yaw] of [[3.1, 7.1, 0.3], [3.32, 7.16, 0.1]] as const) {
    deck.at(x, y, z, yaw).add(slab, 0x5a43c8, { y: 0.03, w: 0.13, h: 0.05, d: 0.32 }).add(new TorusGeometry(0.055, 0.014, 6, 12, Math.PI), yellow, { y: 0.05, z: 0.05 })
  }
  deck.at(-0.9, y, 7.35)
  for (let i = 0; i < 8; i++) deck.add(new TorusGeometry(0.42, 0.13, 12, 7, Math.PI / 4), i % 2 ? cream : coral, { y: 0.13, pitch: Math.PI / 2, roll: i * Math.PI / 4 })
  deck.at(-6.2, y, 7.2, 0.2)
  deck.add(slab, navy, { y: 0.22, w: 0.86, h: 0.42, d: 0.22 })
  for (const x of [-0.25, 0.25]) {
    deck.add(pole, 0x101c2c, { x, y: 0.22, z: 0.11, w: 0.14, h: 0.03, d: 0.14, pitch: Math.PI / 2 })
    deck.add(pole, coral, { x, y: 0.22, z: 0.125, w: 0.05, h: 0.03, d: 0.05, pitch: Math.PI / 2 })
  }
  deck.add(new TorusGeometry(0.28, 0.02, 8, 16, Math.PI), steel, { y: 0.4 })
}

// Everything that stands around the pool.
export function buildDeck() {
  const group = new Group()
  const paving = new Surface({ map: pavingTexture(), roughness: 0.85 })
  const pave = (width: number, long: number, x: number, y: number, z: number) => {
    const map = paving.map!.clone()
    map.repeat.set(width / 2.4, long / 2.4)
    const mesh = new Mesh(new PlaneGeometry(width, long), new Surface({ map, roughness: 0.85 }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    group.add(mesh)
  }
  pave(52, 13, 0, depth, -halfWidth - 0.4 - 6.5)
  for (const end of [-1, 1]) pave(15, 12.8, end * (halfLength + 0.4 + 7.5), depth, 0)
  pave(52, 12, 0, 0.11, halfWidth + 0.4 + 6)

  const deck = new Assembly()
  const huts = [coral, teal, yellow, 0x7a68d8, 0xf08fa0, teal, coral, 0x7a68d8, yellow, teal, 0xf08fa0, coral]
  const roofs = [navy, coral, teal, yellow, navy, yellow, teal, coral, navy, coral, teal, navy]
  huts.forEach((main, i) => hut(deck, -11.55 + i * 2.1, -12.6 - (i % 3 === 1 ? 0.25 : 0), main, roofs[i]!))

  for (const [x, z, main, lean] of [[-8.7, -9.2, coral, 0.1], [-2.6, -9.5, teal, -0.08], [4.1, -9.2, yellow, 0.07], [9.6, -9.5, coral, -0.1]] as const) parasol(deck, x, z, main, lean)
  for (const [x, z, main, yaw] of [[-9.6, -8.9, teal, 0.3], [-7.7, -9, yellow, -0.2], [-3.6, -9.2, coral, 0.15], [-1.6, -9.3, 0x7a68d8, -0.25], [3.2, -8.9, coral, 0.2], [5.1, -9, teal, -0.15], [8.6, -9.2, yellow, 0.2], [10.6, -9.3, 0x7a68d8, -0.2]] as const) {
    lounger(deck, x, depth, z, main, yaw)
  }
  for (const [x, z, tall, seed] of [[-14.2, -11, 5.4, 3], [-5.8, -14.7, 6.2, 8], [6.6, -14.6, 5.8, 21], [14.4, -11.2, 5.6, 14], [0.4, -15.2, 6.8, 5]] as const) palm(deck, x, z, tall, seed)
  for (const [x, z, bloom, seed] of [[-12.2, -7.4, coral, 1], [12.2, -7.4, 0xf08fa0, 2], [-5.4, -11.2, 0xf08fa0, 3], [1, -11.2, coral, 4], [7.2, -11.3, yellow, 5]] as const) planter(deck, x, depth, z, bloom, seed)

  // A lifeguard's chair overlooking half court.
  deck.at(0.8, depth, -8.7, 0.1)
  for (const x of [-0.45, 0.45]) {
    for (const z of [-0.4, 0.4]) deck.add(pole, cream, { x, y: 0.95, z, w: 0.05, h: 1.95, d: 0.05, roll: -x * 0.18, pitch: z * 0.2 })
  }
  for (let i = 0; i < 4; i++) deck.add(slab, coral, { y: 0.35 + i * 0.42, z: 0.46 - i * 0.03, w: 0.9, h: 0.07, d: 0.09 })
  deck.add(slab, coral, { y: 1.92, w: 0.95, h: 0.09, d: 0.75 }).add(slab, coral, { y: 2.35, z: -0.36, w: 0.95, h: 0.8, d: 0.08, pitch: -0.12 })

  divingTower(deck)
  slideTower(deck)
  nearSide(deck)

  // Poles for the string lights, with the wire sagging between them.
  deck.at()
  const posts = [-13, -6.5, 0, 6.5, 13]
  const bulbs: BufferGeometry[] = []
  for (const x of posts) deck.add(pole, wood, { x, y: depth + 2, z: -7.9, w: 0.05, h: 4, d: 0.05 })
  for (let i = 0; i + 1 < posts.length; i++) {
    const at = (t: number) => [posts[i]! + 6.5 * t, depth + 3.95 - 0.62 * 4 * t * (1 - t), -7.9] as const
    deck.add(sweep([0, 0.25, 0.5, 0.75, 1].map(at), [0.012, 0.012, 0.012, 0.012, 0.012], 1, 5, 4), 0x3b3340)
    for (let k = 1; k < 10; k++) {
      const [x, y, z] = at(k / 10)
      bulbs.push(ball.clone().scale(0.065, 0.075, 0.065).translate(x, y - 0.1, z))
    }
  }

  group.add(deck.build())
  group.add(new Mesh(mergeGeometries(bulbs), new MeshBasicMaterial({ color: new Color(0xffeeb0).multiplyScalar(3) })))
  return group
}
