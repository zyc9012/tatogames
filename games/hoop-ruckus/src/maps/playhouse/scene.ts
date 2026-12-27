import {
  AdditiveBlending, CircleGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
  PlaneGeometry, RingGeometry, SpotLight, TorusGeometry, Vector3,
} from 'three'

import { Assembly } from '../../render/assembly.ts'
import { blob, loft, sweep } from '../../render/sculpt.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { Random } from '../../simulation/random.ts'
import { addStand, buildLadder, buildRings, type BoardStyle } from '../boards.ts'
import { buildCrowd, row } from '../crowd.ts'
import { buildFloor, planks } from '../floor.ts'
import { ball, box, Glow, pole, slab } from '../props.ts'
import { buildSky } from '../sky.ts'
import type { Stage } from '../stage.ts'
import { beam, hatch, type Playhouse } from './rules.ts'

const crimson = 0xb3263a
const rose = 0xd9475a
const gold = 0xe9b949
const ink = 0x231d2e
const cream = 0xfff1cf
const teal = 0x2c6f72
const walnut = 0x5b3626
const brass = 0xd9a441
const boards: BoardStyle = { face: 0xfff5dc, bracket: ink, rail: gold, frames: [crimson, gold, teal], mark: 'dot' }

const back = -14.6
const balcony = 3.05
const confetti = [gold, 0xffe9b0, rose, 0xffffff]

// A hanging curtain with deep, even folds. It faces +z.
function drape(width: number, height: number, folds: number, depth = 0.14) {
  const geometry = new PlaneGeometry(width, height, folds * 8, 1)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    position.setZ(i, Math.sin((position.getX(i) / width + 0.5) * folds * 2 * Math.PI) * depth)
  }
  geometry.computeVertexNormals()
  return geometry
}

function buildHouse() {
  const house = new Assembly()
  const bulbs = new Glow()

  // Stalls stepping up from below the stage, with velvet backs between the rows.
  house.add(box, 0x3a2030, { y: -1.4, z: -11, w: 46, h: 0.3, d: 9 })
  for (let k = 0; k < 4; k++) {
    const [y, z] = [-0.42 + k * 0.38, -8.15 - k * 1.1]
    house.add(box, 0x4a2636, { y: y - 0.75, z: z - 0.1, w: 44, h: 1.3, d: 1.1 })
    for (let x = -20.3; x < 21; x += 1.45) house.add(slab, k % 2 ? crimson : 0xa01f33, { x: x + (k % 2) * 0.7, y: y + 0.32, z: z - 0.42, w: 1.38, h: 0.66, d: 0.16 })
  }

  // The back wall, paneled in teal and gold, with arches and small lamps.
  house.add(box, teal, { y: 5, z: back, w: 48, h: 14, d: 0.3 })
  for (let i = 0; i < 9; i++) {
    const x = -18 + i * 4.5
    house.at(x, 0, back + 0.2)
    house.add(slab, gold, { y: 5, w: 0.26, h: 12, d: 0.2 }).add(new TorusGeometry(1.6, 0.08, 8, 26, Math.PI), gold, { x: 2.25, y: 5.6 })
    for (const dx of [0.65, 3.85]) house.add(box, gold, { x: dx, y: 4.6, w: 0.09, h: 2, d: 0.1 })
    house.add(slab, 0x235a5d, { x: 2.25, y: 4.6, w: 3.05, h: 2, d: 0.06 }).add(new CircleGeometry(1.55, 26, 0, Math.PI), 0x235a5d, { x: 2.25, y: 5.6, z: 0.02 })
    house.add(loft([{ y: 0, rx: 0.02 }, { y: 0.16, rx: 0.12 }, { y: 0.2, rx: 0.14 }], 14, 1), brass, { x: 2.25, y: 4.7, z: 0.2 })
    bulbs.add(ball, x + 2.25, 5.02, back + 0.4, 0.13, 0.17, 0.13)
  }

  // A balcony with a carved front, lit from underneath.
  house.at()
  house.add(slab, 0x7a4430, { y: balcony - 0.32, z: -13.1, w: 46, h: 0.3, d: 2.7 })
  for (let x = -20.4; x < 21; x += 2.4) {
    house.add(slab, cream, { x, y: balcony + 0.12, z: -11.78, w: 2.34, h: 0.86, d: 0.2 }).add(slab, crimson, { x, y: balcony + 0.12, z: -11.7, w: 1.8, h: 0.5, d: 0.1 })
    house.add(ball, gold, { x, y: balcony + 0.12, z: -11.64, w: 0.17, h: 0.17, d: 0.07 })
    for (const side of [-1, 1]) house.add(sweep([[x + side * 0.2, balcony + 0.12, -11.63], [x + side * 0.42, balcony + 0.26, -11.62], [x + side * 0.66, balcony + 0.1, -11.63]], [0.05, 0.05, 0.02], 0.7, 7, 4), gold)
    bulbs.add(ball, x + 1.2, balcony - 0.42, -11.75, 0.09)
  }
  house.add(slab, gold, { y: balcony + 0.58, z: -11.78, w: 46, h: 0.1, d: 0.3 }).add(slab, gold, { y: balcony - 0.34, z: -11.78, w: 46, h: 0.09, d: 0.3 })

  // A chandelier, for anyone holding their phone upright.
  house.at(0, 9.1, -10.6)
  for (const [y, r] of [[0, 1.5], [0.6, 0.95]] as const) {
    house.add(new TorusGeometry(r, 0.06, 8, 40), gold, { y, pitch: Math.PI / 2 })
    for (let i = 0; i < 12; i++) bulbs.add(ball, Math.cos(i * Math.PI / 6) * r, 9.3 + y, -10.6 + Math.sin(i * Math.PI / 6) * r, 0.08, 0.13, 0.08)
  }
  house.add(pole, gold, { y: 2, w: 0.05, h: 4, d: 0.05 }).add(ball, gold, { y: -0.3, w: 0.22, h: 0.3, d: 0.22 })

  const group = new Group()
  group.add(house.build(0.8), bulbs.build(0xffe3a0, 3))
  return group
}

function buildStage() {
  const stage = new Assembly()
  const lamps = new Glow()
  const front = -halfWidth - 0.95

  // The lip of the stage, its footlights, and a velvet rope that keeps the ball in.
  stage.add(slab, walnut, { y: -0.12, z: -halfWidth - 0.5, w: 27, h: 0.22, d: 1 }).add(slab, crimson, { y: -0.7, z: front, w: 27, h: 1, d: 0.12 }).add(slab, gold, { y: -0.16, z: front - 0.02, w: 27, h: 0.1, d: 0.2 })
  for (let x = -10.5; x <= 10.6; x += 1.5) {
    lamps.add(ball, x, 0.13, -halfWidth - 0.3, 0.11)
    stage.add(loft([{ y: 0, rx: 0.27, rz: 0.03 }, { y: 0.26, rx: 0.27, rz: 0.03 }, { y: 0.4, rx: 0.14, rz: 0.03 }, { y: 0.42, rx: 0.01, rz: 0.01 }], 16, 2), brass, { x, y: 0, z: -halfWidth - 0.5 })
  }
  for (let i = 0; i <= 8; i++) {
    const x = -11 + i * 2.75
    stage.add(pole, brass, { x, y: 0.5, z: -halfWidth - 0.72, w: 0.04, h: 1, d: 0.04 }).add(ball, brass, { x, y: 1.03, z: -halfWidth - 0.72, w: 0.09, h: 0.09, d: 0.09 })
    if (i < 8) stage.add(sweep([[x, 0.93, -halfWidth - 0.72], [x + 1.375, 0.66, -halfWidth - 0.72], [x + 2.75, 0.93, -halfWidth - 0.72]], [0.045, 0.045, 0.045], 1, 8, 6), crimson)
  }

  // Curtains drawn back on both sides, with a tie, and a scalloped top over everything.
  for (const end of [-1, 1]) {
    stage.at()
    stage.add(drape(7, 9.5, 8, 0.2), crimson, { x: end * 15.6, y: 4.3, z: -halfWidth - 1.1 })
    stage.add(drape(4.4, 9.5, 6, 0.16), 0xa01f33, { x: end * (halfLength + 0.75), y: 4.7, z: -4.2, yaw: -end * Math.PI / 2 })
    stage.add(new TorusGeometry(0.5, 0.08, 8, 20, Math.PI), gold, { x: end * 12.6, y: 2.1, z: -halfWidth - 0.85, roll: Math.PI })
    stage.add(slab, walnut, { x: end * (halfLength + 0.24), y: 0.2, w: 0.46, h: 0.44, d: halfWidth * 2 + 0.9 })
    stage.add(slab, gold, { x: end * (halfLength + 0.24), y: 0.45, w: 0.5, h: 0.07, d: halfWidth * 2 + 0.95 })
    // Ropes and their weights in the wings.
    for (const z of [2.5, 3.1, 3.7]) {
      stage.add(pole, 0xcdb58a, { x: end * (halfLength + 1.7), y: 3.4, z, w: 0.03, h: 6.8, d: 0.03 })
      stage.add(loft([{ y: 0, rx: 0.13 }, { y: 0.05, rx: 0.2 }, { y: 0.34, rx: 0.19 }, { y: 0.46, rx: 0.05 }], 14, 2), 0xb59465, { x: end * (halfLength + 1.7), y: 0.7 + z % 1 * 0.8, z })
    }
    stage.add(slab, 0x7a4a33, { x: end * 14.4, y: 0.42, z: 4.6, w: 1.5, h: 0.84, d: 1.1 }).add(slab, gold, { x: end * 14.4, y: 0.42, z: 5.16, w: 1.1, h: 0.08, d: 0.04 })
  }
  for (let x = -14.4; x < 15; x += 2.4) stage.add(drape(2.4, 1.6, 3, 0.1), Math.round((x + 14.4) / 2.4) % 2 ? crimson : 0xa01f33, { x, y: 8.4, z: -halfWidth - 0.7 })
  stage.add(slab, gold, { y: 9.25, z: -halfWidth - 0.7, w: 32, h: 0.3, d: 0.4 })

  // Backstage, on the near side: scenery and props waiting for their cue.
  stage.add(box, 0x553526, { y: -0.13, z: 12.4, w: 60, h: 0.2, d: 12.3 }).add(box, 0x553526, { x: -15.4, y: -0.13, w: 8, h: 0.2, d: 14 }).add(box, 0x553526, { x: 15.4, y: -0.13, w: 8, h: 0.2, d: 14 })
  stage.add(slab, walnut, { y: 0.03, z: halfWidth + 0.24, w: halfLength * 2 + 0.9, h: 0.22, d: 0.46 })
  // A painted moon and some clouds on sticks.
  stage.at(-4.4, 0.42, 7.5, 0, 0.9)
  stage.add(sweep(Array.from({ length: 9 }, (_, i) => [Math.cos(0.6 + i * 0.62) * 0.46, Math.sin(0.6 + i * 0.62) * 0.46, 0] as const), [0.01, 0.12, 0.17, 0.12, 0.01], 0.35, 10, 5), gold)
  for (const [x, y, size] of [[0.75, -0.12, 1], [-0.85, -0.2, 0.8]] as const) stage.add(blob(0.44 * size, 0.24 * size, 0.07, 8, 18), 0xf3ead9, { x, y })
  // A ladder, a paint pot, a crown on a box and a rope.
  stage.at(3, 0, 7.4, 0.2)
  stage.add(slab, 0x8a5636, { y: 0.24, w: 0.8, h: 0.48, d: 0.6 }).add(slab, 0x6b4028, { y: 0.24, z: 0.31, w: 0.7, h: 0.07, d: 0.03, roll: 0.5 })
  stage.add(new CylinderGeometry(0.2, 0.18, 0.13, 22, 1, true), gold, { y: 0.55 })
  for (let i = 0; i < 7; i++) stage.add(loft([{ y: 0, rx: 0.055 }, { y: 0.12, rx: 0.008 }], 6, 1), gold, { x: Math.cos(i * 0.898) * 0.19, y: 0.6, z: Math.sin(i * 0.898) * 0.19 }).add(ball, i % 2 ? rose : teal, { x: Math.cos(i * 0.898) * 0.205, y: 0.55, z: Math.sin(i * 0.898) * 0.205, w: 0.03, h: 0.03, d: 0.03 })
  stage.at(5.1, 0, 7.5)
  for (let i = 0; i < 4; i++) stage.add(new TorusGeometry(0.36 - i * 0.05, 0.05, 6, 24), 0xcdb58a, { y: 0.05 + i * 0.07, pitch: Math.PI / 2 })
  for (const [x, color] of [[-8.2, teal], [-7.6, rose], [8.4, gold]] as const) {
    stage.at(x, 0, 7.4)
    stage.add(new CylinderGeometry(0.2, 0.17, 0.34, 20), 0xb9c4cf, { y: 0.17 }).add(new CircleGeometry(0.18, 20), color, { y: 0.345, pitch: -Math.PI / 2 }).add(pole, walnut, { x: 0.06, y: 0.42, w: 0.02, h: 0.4, d: 0.02, roll: -0.5 })
  }
  for (const end of [1, -1] as const) addStand(stage, end, ink, 12.2, 5.4)

  const group = new Group()
  group.add(stage.build(0.8), lamps.build(0xffe9b0, 3))
  return group
}

const slot = new Object3D()

// Trapdoors: two leaves each that draw back over a dark hole, inside a brass frame. Each kind of
// part is one mesh for all of them. One ring does for the glow, as only one door is the way out.
function buildHatches(count: number) {
  const frame = new Assembly()
  for (const side of [-1, 1]) {
    frame.add(box, brass, { x: side * (hatch + 0.04), y: 0.012, w: 0.09, h: 0.02, d: hatch * 2 + 0.17 }).add(box, brass, { y: 0.012, z: side * (hatch + 0.04), w: hatch * 2 + 0.17, h: 0.02, d: 0.09 })
  }
  // Hinged at its outer edge. Turned half round, it is the leaf across from it.
  const leaf = new Assembly()
  for (let i = 0; i < 4; i++) leaf.add(box, i % 2 ? 0x7d4a31 : 0x8d5639, { x: -(0.09 + i * 0.18), y: 0.012, w: 0.176, h: 0.012, d: hatch * 2 })
  for (const z of [-0.45, 0.45]) leaf.add(box, gold, { x: -hatch / 2, y: 0.019, z, w: hatch - 0.06, h: 0.01, d: 0.09 })
  const hole = new Mesh(new PlaneGeometry(hatch * 2, hatch * 2).rotateX(-Math.PI / 2).translate(0, 0.007, 0), new MeshBasicMaterial({ color: 0x0d0812, transparent: true }))

  const repeat = ({ geometry, material }: Mesh, times: number) => {
    const mesh = new InstancedMesh(geometry, material, times)
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    return mesh
  }
  const frames = repeat(frame.build(0.4, false), count)
  const leaves = repeat(leaf.build(0.75, false), count * 2)
  const holes = repeat(hole, count)
  // Drawn over the pool of light, which would otherwise make an open hole look like a lit floor.
  holes.renderOrder = 0.5
  const glow = new Mesh(new RingGeometry(hatch + 0.2, hatch + 0.32, 44).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffe27a, transparent: true, depthWrite: false }))
  glow.position.y = 0.02
  const group = new Group()
  group.add(frames, leaves, holes, glow)

  const put = (mesh: InstancedMesh, i: number, x: number, z: number, yaw = 0, wide = 1) => {
    slot.position.set(x, 0, z)
    slot.rotation.y = yaw
    slot.scale.set(wide, 1, 1)
    slot.updateMatrix()
    mesh.setMatrixAt(i, slot.matrix)
    mesh.instanceMatrix.needsUpdate = true
  }
  return {
    group, glow,
    // `open` runs from 0 to 1.
    place(i: number, x: number, z: number, open: number) {
      put(frames, i, x, z)
      put(holes, i, x, z)
      put(leaves, i * 2, x + hatch, z, 0, 1 - 0.93 * open)
      put(leaves, i * 2 + 1, x - hatch, z, Math.PI, 1 - 0.93 * open)
    },
  }
}

// The Playhouse: an old theater with the court on its stage, seen from behind the scenes.
export function build(): Stage {
  const group = new Group()
  const sky = buildSky({
    zenith: 0x2b1822, upper: 0x4d2732, lower: 0x7d4038, horizon: 0xcf8a52, ground: 0x4a2a24,
    lights: [{ at: new Vector3(-0.42, 0.82, 0.4), color: 0xffe9c0, focus: 30 }, { at: new Vector3(0.5, 0.75, 0.4), color: 0xffc98a, focus: 36 }, { at: new Vector3(0, 0.3, -0.9), color: 0xffb25f, focus: 12 }],
  })
  const random = new Random(33)
  const crowd = buildCrowd([
    ...[0, 1, 2, 3].flatMap(k => row(random, -14 - k, 14 + k, -0.4 + k * 0.38, -8.15 - k * 1.1, undefined, [0.8, 1.5])),
    ...row(random, -16, 16, balcony + 0.16, -12.5, undefined, [0.9, 1.8]),
  ], [ink, teal, rose, cream, 0x7a5aa8, gold, 0x4f7fb8])

  const hatches = buildHatches(3)
  const open = [0, 0, 0]
  group.add(hatches.group)

  // The follow spot: a real light, a pool on the boards and a faint shaft of dust.
  const lamp = new SpotLight(0xffefc4, 210, 16, 0.185, 0.5, 2)
  const ray = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide, blending: AdditiveBlending })
  const pool = new Mesh(new CircleGeometry(beam, 56).rotateX(-Math.PI / 2), ray(0xffc04a, 0.32))
  const edge = new Mesh(new RingGeometry(beam - 0.05, beam, 56).rotateX(-Math.PI / 2), ray(0xffe08a, 1))
  const shaft = new Mesh(new CylinderGeometry(0.22, beam, 9, 40, 1, true).translate(0, 4.5, 0), ray(0xffe3a8, 0.024))
  pool.position.y = 0.016
  edge.position.y = 0.018
  group.add(lamp, lamp.target, pool, edge, shaft)

  const { rings, hoops } = buildRings(0xff6a3d)
  const floor = buildFloor({
    surface: planks(20, 34, 37), key: '#b3263ac4', ring: '#e9b949cc', middle: ['#e9b949dd', '#231d2ef0'], wash: '#ffd98a26', line: '#fff1cf', wear: 0.2, shade: '#1a0d1480',
  }, 0.55)
  group.add(sky, buildHouse(), buildStage(), floor, crowd.mesh, buildLadder(1, boards), buildLadder(-1, boards), hoops)

  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xffe6c2, intensity: 2.5, direction: new Vector3(-0.4, 0.86, 0.44).normalize() },
      ambient: [0xffdcc6, 0x8a5548, 1.1], fog: [0x2c1722, 36, 120], environment: 0.65, exposure: 1.06,
    },

    update(match, clock, dt) {
      const house = match ? match.venue as Playhouse : null
      const { x, z } = house?.light ?? { x: 0.2, z: 0.1 }
      lamp.position.set(x * 0.8, 8.8, z + 2.4)
      lamp.target.position.set(x, 0, z)
      for (const part of [pool, edge, shaft]) part.position.set(x, part.position.y, z)

      hatches.glow.visible = false
      open.forEach((was, i) => {
        const at = house?.doors[i] ?? { x: [-4.4, 0, 4.4][i]!, z: i === 1 ? -3.3 : 3 }
        const active = house !== null && house.state !== 'shut'
        const entry = active && house.entry === i
        open[i] = was + ((entry && house.state === 'open' ? 1 : 0) - was) * (1 - Math.exp(-16 * dt))
        const shake = entry && house.state === 'rattling' ? Math.sin(clock * 70) * 0.025 : 0
        hatches.place(i, at.x + shake, at.z, open[i]!)
        if (!active || house.exit !== i) return

        // The way out glows, and the way in flickers.
        hatches.glow.visible = true
        hatches.glow.position.set(at.x, 0.02, at.z)
        hatches.glow.material.opacity = 0.6 + 0.35 * Math.sin(clock * 12)
      })
    },

    react(cue, match, { particles, waves, shake, cheer }) {
      if (cue.type === 'vanish') {
        const to = (match.venue as Playhouse).doors[(match.venue as Playhouse).exit]!
        particles.burst({ x: cue.x, y: 0.2, z: cue.z }, 14, [0x8f7fb8, 0xcfc4e8, 0xffffff], { size: 0.13, up: 1.6, out: 1.6, life: 0.7, weight: -0.5 })
        particles.burst({ x: to.x, y: 0.2, z: to.z }, 22, [0xffe27a, 0xcfc4e8, 0xffffff], { size: 0.13, up: 3.4, out: 1.8, life: 0.8, weight: -0.5 })
        waves.add(to.x, to.z, 1.5, 0xffe27a)
      } else if (cue.type === 'trap') shake(0.06)
      else if (cue.type === 'limelight') {
        for (const x of [-2, 0, 2]) particles.burst({ x: cue.x * 0.55 + x, y: 5, z: 0 }, 14, confetti, { size: 0.06, up: 0.6, out: 2.4, life: 1.8, weight: 1.6 })
        cheer(1)
      }
    },
  }
}
