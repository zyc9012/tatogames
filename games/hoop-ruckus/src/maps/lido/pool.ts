import {
  BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, TorusGeometry, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { Assembly } from '../../render/assembly.ts'
import { sweep } from '../../render/sculpt.ts'
import { board, halfLength, halfWidth, hoopX, rimHeight, rimRadius, rimTube } from '../../simulation/court.ts'
import { floorTexture, tile, tileRelief, wallTexture } from './tiles.ts'

// Height of the deck above the pool floor.
export const depth = 1.5

const cream = 0xfff0d2
const coral = 0xff6a4d
const navy = 0x17497a
const chrome = 0xd5e4e8

const box = new BoxGeometry()
const slab = new RoundedBoxGeometry(1, 1, 1, 2, 0.12)
const drum = new CylinderGeometry(1, 1, 1, 24)

// The floor and three walls. The side nearest the camera is cut away to a low curb.
export function buildPool() {
  const pool = new Group()
  const length = halfLength * 2
  const width = halfWidth * 2

  const floor = new Mesh(new PlaneGeometry(length, width), new MeshStandardMaterial({
    map: floorTexture(), ...tileRelief(length / tile, width / tile), roughness: 1, envMapIntensity: 0.9,
  }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  pool.add(floor)

  const paint = wallTexture()
  const wall = (span: number, x: number, z: number, yaw: number) => {
    const map = paint.clone()
    map.repeat.set(span / 4, 1)
    const mesh = new Mesh(new PlaneGeometry(span, depth), new MeshStandardMaterial({ map, roughness: 0.34 }))
    mesh.position.set(x, depth / 2, z)
    mesh.rotation.y = yaw
    mesh.receiveShadow = true
    pool.add(mesh)
  }
  wall(length, 0, -halfWidth, 0)
  wall(width, -halfLength, 0, Math.PI / 2)
  wall(width, halfLength, 0, -Math.PI / 2)

  const trim = new Assembly()
  for (let x = -halfLength + 0.5; x < halfLength; x++) {
    trim.add(slab, cream, { x, y: depth + 0.03, z: -halfWidth - 0.21, w: 0.985, h: 0.15, d: 0.56 })
    trim.add(slab, cream, { x, y: 0.05, z: halfWidth + 0.24, w: 0.985, h: 0.24, d: 0.46 })
  }
  for (const end of [-1, 1]) {
    for (let z = -halfWidth + 0.5; z < halfWidth; z++) {
      trim.add(slab, cream, { x: end * (halfLength + 0.21), y: depth + 0.03, z, w: 0.56, h: 0.15, d: 0.985 })
    }
    trim.add(slab, cream, { x: end * (halfLength + 0.21), y: depth + 0.03, z: -halfWidth - 0.21, w: 0.56, h: 0.15, d: 0.56 })
    // The cut face of each side wall.
    trim.add(box, 0x2b8f93, { x: end * (halfLength + 0.22), y: depth / 2 - 0.02, z: halfWidth + 0.02, w: 0.44, h: depth, d: 0.04 })
  }

  // Ladders, and grilles where the water used to come in.
  for (const x of [-7.2, 7.2]) {
    for (const side of [-0.28, 0.28]) {
      trim.add(sweep([
        [x + side, 0.25, -halfWidth + 0.14], [x + side, 1.5, -halfWidth + 0.14],
        [x + side, 2.25, -halfWidth + 0.02], [x + side, 2.3, -halfWidth - 0.42], [x + side, depth, -halfWidth - 0.66],
      ], [0.032, 0.032, 0.032, 0.032, 0.032], 1, 10, 8), chrome)
    }
    for (const y of [0.35, 0.72, 1.09, 1.46]) trim.add(slab, chrome, { x, y, z: -halfWidth + 0.15, w: 0.58, h: 0.05, d: 0.12 })
  }
  for (const x of [-3.6, 3.6]) {
    trim.add(slab, 0x123d52, { x, y: 0.42, z: -halfWidth + 0.01, w: 0.7, h: 0.4, d: 0.05 })
    for (let i = -2; i <= 2; i++) trim.add(box, chrome, { x: x + i * 0.13, y: 0.42, z: -halfWidth + 0.04, w: 0.035, h: 0.36, d: 0.03 })
  }
  pool.add(trim.build(0.62))

  // Underwater lamps still glow along the far wall.
  const lamps: BufferGeometry[] = []
  const rings = new Assembly()
  for (const x of [-9.4, -5.4, -1.8, 1.8, 5.4, 9.4]) {
    lamps.push(drum.clone().scale(0.13, 0.03, 0.13).rotateX(Math.PI / 2).translate(x, 0.62, -halfWidth + 0.035))
    rings.add(new TorusGeometry(0.15, 0.028, 10, 28), chrome, { x, y: 0.62, z: -halfWidth + 0.03 })
  }
  pool.add(new Mesh(mergeGeometries(lamps), new MeshBasicMaterial({ color: 0xfff3c4 })), rings.build(0.35, false))
  return pool
}

export interface Hoop {
  group: Group
  // Shakes the rim and flares the net. `kick` is 1 for a swish and 2 for a dunk.
  hit: (kick: number) => void
  rattle: (speed: number) => void
  update: (dt: number) => void
}

function netGeometry() {
  // Strings cross to the next strand at every knot, which gives diamonds that narrow downwards.
  const strands = 12
  const knots = [[0, rimRadius], [0.13, 0.285], [0.27, 0.235], [0.4, 0.2], [0.52, 0.195]] as const
  const parts: BufferGeometry[] = []

  for (let i = 0; i < strands; i++) {
    for (const way of [-1, 1]) {
      parts.push(sweep(knots.map(([drop, radius], k) => {
        const angle = (i + way * k / 2) / strands * Math.PI * 2
        return [Math.cos(angle) * radius, -drop, Math.sin(angle) * radius] as const
      }), [0.0095, 0.0095, 0.0095, 0.0095, 0.0095], 1, 5, 3))
    }
  }
  return mergeGeometries(parts)
}

export function buildHoop(end: 1 | -1): Hoop {
  const group = new Group()
  const middle = (board.bottom + board.top) / 2
  const face = board.x - hoopX
  const tall = board.top - board.bottom

  // Everything is laid out for the hoop at +x and mirrored by turning it half round.
  const body = new Assembly()
  const frame = new RoundedBoxGeometry(board.depth, tall, board.halfWidth * 2, 3, 0.035)
  body.add(frame, cream, { x: face + board.depth / 2, y: middle })
  body.add(slab, coral, { x: face - 0.004, y: board.bottom + 0.05, w: 0.03, h: 0.1, d: board.halfWidth * 2 - 0.06 })
  body.add(slab, coral, { x: face - 0.004, y: board.top - 0.05, w: 0.03, h: 0.1, d: board.halfWidth * 2 - 0.06 })
  for (const z of [-1, 1]) body.add(slab, coral, { x: face - 0.004, y: middle, z: z * (board.halfWidth - 0.05), w: 0.03, h: tall, d: 0.1 })

  // A shooter's square over a row of waves.
  for (const z of [-0.3, 0.3]) body.add(box, navy, { x: face - 0.003, y: 3.42, z, w: 0.014, h: 0.46, d: 0.05 })
  for (const y of [3.21, 3.63]) body.add(box, navy, { x: face - 0.003, y, w: 0.014, h: 0.05, d: 0.65 })
  for (const side of [-1, 1]) {
    body.add(sweep([0, 1, 2, 3, 4].map(i => [face - 0.004, 3.32 + (i % 2) * 0.09, side * (0.42 + i * 0.075)] as const), [0.02, 0.022, 0.022, 0.022, 0.02], 1, 6, 4), 0x2fb5b0)
  }

  body.add(slab, navy, { x: face - 0.06, y: rimHeight - 0.02, w: 0.16, h: 0.12, d: 0.26 })
  group.add(body.build(0.45))

  const rim = new Group()
  const ring = new Mesh(new TorusGeometry(rimRadius, rimTube, 12, 48), new MeshStandardMaterial({ color: 0xff5a2b, roughness: 0.32, metalness: 0.25 }))
  ring.rotation.x = Math.PI / 2
  ring.castShadow = true
  const net = new Mesh(netGeometry(), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: DoubleSide }))
  net.castShadow = true
  rim.add(ring, net)

  // Hinge the rim where it meets the board, so a dunk bends it down.
  const hinge = new Group()
  hinge.position.set(face - 0.05, rimHeight, 0)
  rim.position.x = -(face - 0.05)
  hinge.add(rim)
  group.add(hinge)

  group.position.x = end * hoopX
  group.rotation.y = end > 0 ? 0 : Math.PI

  // Two damped springs: one bends the rim and the other flares the net.
  let bend = 0
  let bending = 0
  let flare = 0
  let flaring = 0
  return {
    group,
    hit: kick => {
      flaring += 5 * kick
      if (kick > 1) bending += 4.4
    },
    rattle: speed => { bending += Math.min(1.6, speed * 0.24) },
    update: dt => {
      const h = Math.min(dt, 1 / 30) / 2
      for (let i = 0; i < 2; i++) {
        bending += (-420 * bend - 9 * bending) * h
        bend += bending * h
        flaring += (-260 * flare - 8 * flaring) * h
        flare += flaring * h
      }
      hinge.rotation.z = bend
      net.scale.set(1 + flare * 0.7, 1 - flare * 1.5, 1 + flare * 0.7)
    },
  }
}
