import {
  BoxGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Object3D, SphereGeometry, TorusGeometry,
  type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { Assembly } from '../render/assembly.ts'
import { sweep } from '../render/sculpt.ts'
import { Surface } from '../render/surface.ts'
import { board, hoopX, rimRadius, rimTube } from '../simulation/court.ts'
import { boardCount, slotCount, slotHeight } from '../simulation/hoops.ts'

export interface BoardStyle {
  // The boards themselves, their brackets, and the rails and rungs that hold them up.
  face: number
  bracket: number
  rail: number
  // Boards are told apart by color and by the number of marks painted on them.
  frames: readonly [number, number, number]
  mark?: 'wave' | 'bar' | 'dot'
  roughness?: number
}

const box = new BoxGeometry()
const slab = new RoundedBoxGeometry(1, 1, 1, 2, 0.12)
const tube = new CylinderGeometry(1, 1, 1, 14)
const bead = new SphereGeometry(1, 12, 8)
// From the middle of a hoop to the face of the boards.
const face = board.x - hoopX

// A tall ladder with three backboards bolted up it. It is laid out for the hoops at
// +x and turned half round for the other end.
export function buildLadder(end: 1 | -1, { face: white, bracket, rail: metal, frames, mark = 'wave', roughness = 0.45 }: BoardStyle) {
  const ladder = new Assembly()
  const rail = face + 0.24

  for (const z of [-1.02, 1.02]) {
    ladder.add(sweep([
      [rail, 1.95, z], [rail, 3.4, z], [rail, 4.8, z], [rail, 5.75, z], [rail + 0.4, 6.2, z], [rail + 1, 6.05, z], [rail + 1.15, 5.4, z],
    ], [0.065, 0.065, 0.065, 0.065, 0.065, 0.065, 0.065], 1, 12, 6), metal)
  }
  for (let i = 0; i <= boardCount; i++) {
    ladder.add(tube, metal, { x: rail, y: slotHeight(i, 0) - 0.27, w: 0.05, h: 2.04, d: 0.05, pitch: Math.PI / 2 })
  }

  for (let i = 0; i < boardCount; i++) {
    const middle = slotHeight(i, 0) + 0.32
    const color = frames[i]!
    ladder.add(new RoundedBoxGeometry(board.depth, 0.92, board.halfWidth * 2, 3, 0.035), white, { x: face + board.depth / 2, y: middle })
    for (const y of [-0.41, 0.41]) ladder.add(slab, color, { x: face - 0.004, y: middle + y, w: 0.03, h: 0.1, d: board.halfWidth * 2 - 0.04 })
    for (const z of [-1, 1]) ladder.add(slab, color, { x: face - 0.004, y: middle, z: z * (board.halfWidth - 0.05), w: 0.03, h: 0.92, d: 0.1 })

    for (const side of [-1, 1]) {
      for (let n = 0; n <= i; n++) {
        const y = middle + 0.2 - n * 0.17
        if (mark === 'bar') ladder.add(slab, color, { x: face - 0.004, y: y + 0.03, z: side * 0.58, w: 0.03, h: 0.07, d: 0.34 })
        else if (mark === 'dot') ladder.add(bead, color, { x: face, y: y + 0.03, z: side * 0.58, w: 0.02, h: 0.065, d: 0.065 })
        else ladder.add(sweep([0, 1, 2, 3, 4].map(k => [face - 0.004, y + (k % 2) * 0.07, side * (0.42 + k * 0.08)] as const), [0.018, 0.02, 0.02, 0.02, 0.018], 1, 6, 4), color)
      }
    }
    // Empty brackets show where another hoop can hang.
    for (let slot = 0; slot < slotCount; slot++) {
      ladder.add(slab, bracket, { x: face - 0.03, y: slotHeight(i, slot) - 0.02, w: 0.08, h: 0.11, d: 0.24 })
      for (const z of [-0.09, 0.09]) ladder.add(box, metal, { x: face - 0.075, y: slotHeight(i, slot) + 0.01, z, w: 0.03, h: 0.07, d: 0.03 })
    }
  }

  const mesh = ladder.build(roughness)
  mesh.position.x = end * hoopX
  mesh.rotation.y = end > 0 ? 0 : Math.PI
  return mesh
}

// Posts outside the court, with arms that hold a ladder out over the floor.
export function addStand(scenery: Assembly, end: 1 | -1, color: number, out = 11.8, top = 5.2) {
  scenery.at()
  const rail = hoopX + face + 0.24
  for (const z of [-0.95, 0.95]) {
    scenery.add(tube, color, { x: end * out, y: top / 2, z, w: 0.11, h: top, d: 0.11 })
    for (const y of [2.35, 3.4, 4.45]) {
      if (y < top) scenery.add(tube, color, { x: end * (rail + out) / 2, y, z, w: 0.055, h: out - rail, d: 0.055, roll: Math.PI / 2 })
    }
  }
  scenery.add(slab, color, { x: end * out, y: 0.12, w: 0.7, h: 0.24, d: 2.5 })
}

function netGeometry() {
  // Strings cross to the next strand at every knot, which gives diamonds that narrow downwards.
  const strands = 12
  const knots = [[0, rimRadius], [0.1, 0.285], [0.2, 0.24], [0.3, 0.215], [0.38, 0.21]] as const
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

export interface Ring {
  // Centered on the rim, with the bracket towards +x.
  group: Group
  // Flares the net, and bends the rim as well when something heavy lands on it.
  hit: (kick: number) => void
  rattle: (speed: number) => void
  // `droop` tilts a worn hoop, and `flat` collapses the net of one on the floor.
  update: (dt: number, droop?: number, flat?: boolean) => void
}

const slot = new Object3D()
const bent = new Matrix4()
const flared = new Matrix4()

// Every hoop on a court, each of which can hang from any bracket. All of the rims are one mesh
// and all of the nets another.
export function buildRings(color = 0xff5a2b) {
  const count = boardCount * 2
  const metal = new Surface({ color, roughness: 0.32, metalness: 0.25 })
  const rims = new InstancedMesh(mergeGeometries([
    new TorusGeometry(rimRadius, rimTube, 12, 48).rotateX(Math.PI / 2),
    ...[-0.09, 0.09].map(z => new CylinderGeometry(0.018, 0.018, face - rimRadius + 0.06, 8).rotateZ(Math.PI / 2).translate((face + rimRadius) / 2 - 0.04, 0.005, z)),
  ]), metal, count)
  const nets = new InstancedMesh(netGeometry(), new Surface({ color: 0xffffff, roughness: 0.9, side: DoubleSide }), count)
  const hoops = new Group()
  for (const mesh of [rims, nets]) {
    mesh.castShadow = true
    mesh.frustumCulled = false
    hoops.add(mesh)
  }

  const rings = Array.from({ length: count }, (_, i) => {
    const ring = buildRing((rim, net) => {
      rims.setMatrixAt(i, rim)
      nets.setMatrixAt(i, net)
      rims.instanceMatrix.needsUpdate = nets.instanceMatrix.needsUpdate = true
    })
    hoops.add(ring.group)
    return ring
  })
  return { rings, hoops }
}

// The springs of one hoop. `place` gets where its rim and its net go.
function buildRing(place: (rim: Matrix4, net: Matrix4) => void): Ring {
  const group = new Group()
  // The rim is hinged where it meets the board, so a dunk bends it down.
  const hinge = face - 0.05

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
    update: (dt, droop = 0, flat = false) => {
      const h = Math.min(dt, 1 / 30) / 2
      for (let i = 0; i < 2; i++) {
        bending += (-420 * bend - 9 * bending) * h
        bend += bending * h
        flaring += (-260 * flare - 8 * flaring) * h
        flare += flaring * h
      }

      group.updateMatrix()
      slot.position.x = hinge
      slot.rotation.z = bend + droop * 0.34
      slot.updateMatrix()
      bent.multiplyMatrices(group.matrix, slot.matrix).multiply(flared.makeTranslation(-hinge, 0, 0))
      place(bent, flared.makeScale(1 + flare * 0.7, flat ? 0.12 : 1 - flare * 1.5, 1 + flare * 0.7).premultiply(bent))
    },
  }
}
