import {
  CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, PlaneGeometry, Shape, TorusGeometry, Vector3,
} from 'three'

import { Assembly } from '../../render/assembly.ts'
import { blob, loft, sweep } from '../../render/sculpt.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { boardCount } from '../../simulation/hoops.ts'
import { Random } from '../../simulation/random.ts'
import { addStand, buildLadder, buildRing, type BoardStyle } from '../boards.ts'
import { buildCrowd, row } from '../crowd.ts'
import { bricks, buildFloor, planks } from '../floor.ts'
import { ball, box, Glow, pole, slab } from '../props.ts'
import { buildSky } from '../sky.ts'
import type { Stage } from '../stage.ts'
import { pendulum, type Loft } from './rules.ts'

const copper = 0xc8643c
const teal = 0x2d6f77
const cream = 0xf2dfb4
const ochre = 0xe0a03c
const brass = 0xd9a441
const iron = 0x3a4650
const timber = 0x8a6242
const oak = 0x6b4a33
const boards: BoardStyle = { face: 0xfff6e0, bracket: teal, rail: 0xb98a5a, frames: [copper, ochre, teal], mark: 'bar' }

const ledge = 1
const back = -13.4
// Metres of rim per tooth, divided by pi, so that gears of any size mesh.
const pitch = 0.22
const radiusOf = (teeth: number) => teeth * pitch / 2

// A spoked wheel lying in the xy plane, with a tooth pointing along +x.
function gearShape(teeth: number, thick: number) {
  const r = radiusOf(teeth)
  const shape = new Shape()
  for (let i = 0; i < teeth; i++) {
    for (const [share, radius] of [[-0.27, r - pitch * 0.5], [-0.14, r + pitch * 0.42], [0.14, r + pitch * 0.42], [0.27, r - pitch * 0.5]] as const) {
      const angle = (i + share) / teeth * Math.PI * 2
      const point = [Math.cos(angle) * radius, Math.sin(angle) * radius] as const
      if (i === 0 && share === -0.27) shape.moveTo(...point)
      else shape.lineTo(...point)
    }
  }
  shape.closePath()

  const spokes = teeth > 20 ? 6 : 5
  for (let i = 0; i < spokes; i++) {
    const [from, to] = [(i + 0.14) / spokes * Math.PI * 2, (i + 0.86) / spokes * Math.PI * 2]
    const window = new Path()
    window.absarc(0, 0, r * 0.76, from, to, false)
    window.absarc(0, 0, r * 0.32, to, from, true)
    window.closePath()
    shape.holes.push(window)
  }
  return new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.022, bevelSegments: 1, curveSegments: 7 })
}

// A train of gears on the back wall. Each one is driven by an earlier one, at an angle from it.
function buildTrain(first: readonly [x: number, y: number, teeth: number, color: number], rest: readonly (readonly [by: number, angle: number, teeth: number, color: number])[], speed: number) {
  const group = new Group()
  const wheels: { mesh: Mesh; x: number; y: number; teeth: number; by: number; angle: number }[] = []
  const add = (x: number, y: number, teeth: number, color: number, by: number, angle: number) => {
    const mesh = new Mesh(gearShape(teeth, 0.24), new MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.3 }))
    const hub = new Mesh(new CylinderGeometry(radiusOf(teeth) * 0.17, radiusOf(teeth) * 0.2, 0.5, 20).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: iron, roughness: 0.5 }))
    mesh.position.set(x, y, back + 0.5)
    mesh.castShadow = mesh.receiveShadow = true
    hub.position.z = 0.16
    mesh.add(hub)
    group.add(mesh)
    wheels.push({ mesh, x, y, teeth, by, angle })
  }
  add(...first, -1, 0)
  for (const [by, angle, teeth, color] of rest) {
    const from = wheels[by]!
    const apart = radiusOf(from.teeth) + radiusOf(teeth)
    add(from.x + Math.cos(angle) * apart, from.y + Math.sin(angle) * apart, teeth, color, by, angle)
  }

  return {
    group,
    update(clock: number) {
      wheels.forEach(({ mesh, teeth, by, angle }) => {
        const from = wheels[by]
        // Where the teeth meet, a tooth of one has to fall in a gap of the other.
        mesh.rotation.z = from
          ? angle + Math.PI - Math.PI / teeth + (angle - from.mesh.rotation.z) * from.teeth / teeth
          : clock * speed
      })
    },
  }
}

function buildTower() {
  const tower = new Assembly()
  const panes = new Glow()
  const lamps = new Glow()
  const group = new Group()

  // Pale stone, big posts and braces, and the clock's face from behind with the morning in it.
  const paint = bricks(36, 20, 66, '#b7a78b')
  const wall = (span: number, tall: number, x: number, z: number, yaw: number) => {
    const map = paint.clone()
    map.repeat.set(span / 4.4, tall / 4.4)
    const mesh = new Mesh(new PlaneGeometry(span, tall), new MeshStandardMaterial({ map, roughness: 0.95 }))
    mesh.position.set(x, tall / 2, z)
    mesh.rotation.y = yaw
    mesh.receiveShadow = true
    group.add(mesh)
  }
  wall(48, 17, 0, back, 0)
  for (const side of [-1, 1]) wall(30, 17, side * 17, 0, -side * Math.PI / 2)
  panes.add(new CircleGeometry(4.3, 60), 0, 7.6, back + 0.05)
  tower.add(new TorusGeometry(4.45, 0.24, 10, 64), iron, { y: 7.6, z: back + 0.1 }).add(new TorusGeometry(3.1, 0.05, 6, 56), iron, { y: 7.6, z: back + 0.12 })
  for (let i = 0; i < 12; i++) {
    const [sin, cos] = [Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6)]
    tower.add(box, iron, { x: sin * 3.65, y: 7.6 + cos * 3.65, z: back + 0.12, w: i % 3 ? 0.14 : 0.28, h: 0.85, d: 0.08, roll: -i * Math.PI / 6 })
  }
  for (let x = -17; x < 18; x += 6.8) {
    tower.add(slab, timber, { x, y: 6, z: back + 0.3, w: 0.5, h: 12, d: 0.5 })
    for (const side of [-1, 1]) tower.add(slab, oak, { x: x + side * 0.95, y: 5.4, z: back + 0.28, w: 0.28, h: 2.7, d: 0.3, roll: side * -0.72 })
  }
  tower.add(slab, timber, { y: 6.45, z: back + 0.32, w: 40, h: 0.42, d: 0.45 })

  // The beam that carries the pendulum, and a pair of bells hung where everyone can see them.
  tower.add(slab, oak, { y: pendulum.pivot + 0.35, z: pendulum.track, w: 36, h: 0.55, d: 0.6 }).add(slab, iron, { y: pendulum.pivot + 0.05, z: pendulum.track, w: 0.7, h: 0.5, d: 0.8 })
  tower.add(slab, timber, { y: 6.5, z: -10.3, w: 40, h: 0.36, d: 0.36 })
  for (const [x, y] of [[-14.2, 7.7], [14.2, 7.7]] as const) panes.add(new CircleGeometry(0.95, 30), x, y, back + 0.05)

  // The ledge people sit along, with a bench behind.
  tower.add(box, 0xbfae90, { y: ledge / 2, z: -9.9, w: 44, h: ledge, d: 7 })
  for (let x = -halfLength + 0.9; x < halfLength; x += 1.83) tower.add(slab, copper, { x, y: 0.48, z: -halfWidth - 0.24, w: 1.74, h: 0.72, d: 0.12 }).add(ball, brass, { x: x - 0.75, y: 0.72, z: -halfWidth - 0.17, w: 0.05, h: 0.05, d: 0.03 }).add(ball, brass, { x: x + 0.75, y: 0.24, z: -halfWidth - 0.17, w: 0.05, h: 0.05, d: 0.03 })
  tower.add(slab, timber, { y: ledge + 0.03, z: -halfWidth - 0.45, w: 44, h: 0.12, d: 0.7 })
  for (let x = -9.4; x < 11; x += 3.1) tower.add(slab, 0xa87a52, { x, y: ledge + 0.36, z: -8.3, w: 2.5, h: 0.09, d: 0.42 }).add(slab, oak, { x, y: ledge + 0.17, z: -8.3, w: 1.8, h: 0.32, d: 0.1 })
  for (let i = 0; i < 6; i++) {
    const x = -13.6 + i * 5.44
    tower.add(pole, iron, { x, y: ledge + 1.2, z: -9.8, w: 0.035, h: 2.4, d: 0.035 }).add(loft([{ y: 0, rx: 0.05 }, { y: 0.06, rx: 0.17 }, { y: 0.1, rx: 0.18 }], 14, 1), brass, { x, y: ledge + 2.35, z: -9.8 })
    lamps.add(ball, x, ledge + 2.6, -9.8, 0.17, 0.2, 0.17)
  }

  for (const end of [-1, 1]) {
    // Timber sides with a brass rail, and the clock's weights on their ropes.
    tower.add(slab, timber, { x: end * (halfLength + 0.24), y: ledge / 2 - 0.04, w: 0.46, h: ledge - 0.08, d: halfWidth * 2 + 0.9 }).add(slab, brass, { x: end * (halfLength + 0.24), y: ledge, w: 0.54, h: 0.09, d: halfWidth * 2 + 0.95 })
    for (const [dx, z, y, color] of [[2.5, -4.1, 1.7, copper], [3.6, -3.4, 2.6, teal], [2.7, 3.6, 2.1, ochre]] as const) {
      const x = end * (halfLength + dx)
      tower.add(pole, 0xcdb58a, { x, y: y + 5, z, w: 0.035, h: 9, d: 0.035 }).add(pole, color, { x, y, z, w: 0.34, h: 1.3, d: 0.34 })
      for (const cap of [-0.68, 0.68]) tower.add(pole, brass, { x, y: y + cap, z, w: 0.38, h: 0.12, d: 0.38 })
    }
  }

  group.add(tower.build(0.8), panes.build(0xfff2cc), lamps.build(0xffe0a0))
  return group
}

function buildNear() {
  const near = new Assembly()
  near.add(box, 0xb29b76, { y: -0.12, z: 12.4, w: 60, h: 0.2, d: 12.3 }).add(box, 0xa58e6a, { x: -15.4, y: -0.12, w: 8, h: 0.2, d: 14 }).add(box, 0xa58e6a, { x: 15.4, y: -0.12, w: 8, h: 0.2, d: 14 })
  for (let x = -18; x < 19; x += 1.5) near.add(box, 0x9c8562, { x, y: -0.018, z: 12.4, w: 0.03, h: 0.01, d: 12 })
  near.add(slab, timber, { y: 0.03, z: halfWidth + 0.24, w: halfLength * 2 + 0.9, h: 0.24, d: 0.46 })

  // Spare parts laid out in order: gears, a winding key, a spring and an oil can.
  for (const [x, z, teeth, color] of [[-4.6, 7.6, 12, brass], [-3.1, 7.4, 9, copper], [-8.3, 7.5, 15, teal]] as const) near.add(gearShape(teeth, 0.1).scale(0.42, 0.42, 1), color, { x, y: 0.02, z, pitch: -Math.PI / 2 })
  near.at(2.4, 0.06, 7.4, 0.4)
  near.add(pole, brass, { w: 0.05, h: 0.9, d: 0.05, roll: Math.PI / 2 })
  for (const dz of [-0.17, 0.17]) near.add(new TorusGeometry(0.15, 0.05, 8, 22), brass, { x: -0.55, z: dz, pitch: Math.PI / 2 })
  near.at(4.6, 0.05, 7.5)
  near.add(sweep(Array.from({ length: 22 }, (_, i) => [Math.cos(i * 0.75) * (0.08 + i * 0.019), 0, Math.sin(i * 0.75) * (0.08 + i * 0.019)] as const), [0.025, 0.025, 0.025], 1, 6, 4), iron)
  near.at(8, 0, 7.4, -0.5)
  near.add(loft([{ y: 0, rx: 0.2 }, { y: 0.22, rx: 0.17 }, { y: 0.34, rx: 0.05 }], 18, 2), copper).add(sweep([[0, 0.32, 0], [0.18, 0.46, 0], [0.42, 0.52, 0]], [0.035, 0.022, 0.012], 1, 8, 4), brass)
  // A mouse with a biscuit, keeping its own time.
  near.at(-0.9, 0, 7.35, 0.5)
  near.add(blob(0.13, 0.11, 0.17), 0x9d948c, { y: 0.11 }).add(blob(0.075, 0.07, 0.09), 0x9d948c, { y: 0.17, z: 0.17 })
  for (const side of [-1, 1]) near.add(ball, 0xe8b7a8, { x: side * 0.065, y: 0.25, z: 0.13, w: 0.05, h: 0.05, d: 0.015 }).add(ball, 0x1b1420, { x: side * 0.03, y: 0.19, z: 0.24, w: 0.012, h: 0.014, d: 0.01 })
  near.add(sweep([[0, 0.06, -0.15], [0.14, 0.03, -0.3], [0.05, 0.03, -0.46]], [0.018, 0.013, 0.005], 1, 6, 5), 0xe8b7a8).add(pole, 0xe0b56a, { y: 0.09, z: 0.33, w: 0.08, h: 0.025, d: 0.08, pitch: Math.PI / 2 - 0.3 })
  for (const end of [1, -1] as const) addStand(near, end, oak, 12.1, 5.4)
  return near.build(0.8)
}

// The Clock Loft: behind the face of the town's clock, first thing in the morning.
export function build(): Stage {
  const group = new Group()
  const sky = buildSky({
    zenith: 0x7d96a3, upper: 0xa8b4b0, lower: 0xe6d6b4, horizon: 0xffe9bf, ground: 0x9a8262,
    lights: [{ at: new Vector3(-0.42, 0.8, 0.42), color: 0xfff0cc, focus: 34 }, { at: new Vector3(0, 0.45, -0.9), color: 0xffe3a6, focus: 16 }],
  })
  const random = new Random(12)
  const crowd = buildCrowd([
    ...row(random, -10.7, 11, ledge + 0.14, -6.36, undefined, [0.48, 0.82]),
    ...row(random, -10.2, 11, ledge + 0.43, -8.25, undefined, [0.66, 1.2]),
  ], [copper, teal, ochre, cream, 0x7d8f5a, 0x8a5a86, 0x4f7fa8])

  const trains = [
    buildTrain([-12.2, 3.9, 24, brass], [[0, 0.42, 16, copper], [1, -0.62, 12, teal], [0, -2.3, 11, copper]], 0.22),
    buildTrain([12, 4.1, 22, copper], [[0, 2.75, 14, brass], [1, -2.6, 13, teal], [0, -0.7, 12, brass]], -0.26),
  ]
  group.add(...trains.map(train => train.group))

  const metal = new MeshStandardMaterial({ color: ochre, roughness: 0.3, metalness: 0.45 })
  const bells = [-7, 7].map(x => {
    const bell = new Mesh(loft([
      { y: -1.5, rx: 0.02 }, { y: -1.52, rx: 0.7 }, { y: -1.44, rx: 0.72 }, { y: -1.1, rx: 0.52 }, { y: -0.6, rx: 0.4 }, { y: -0.38, rx: 0.3 }, { y: -0.3, rx: 0.02 },
    ], 30, 3), metal)
    const tongue = new Mesh(ball, metal)
    tongue.scale.setScalar(0.15)
    tongue.position.y = -1.56
    const arm = new Mesh(new CylinderGeometry(0.04, 0.04, 0.5, 10).translate(0, -0.2, 0), metal)
    bell.add(tongue, arm)
    bell.position.set(x, 6.3, -10.3)
    bell.castShadow = true
    group.add(bell)
    return bell
  })

  // The pendulum turns about its pivot. The hand on the floor starts out pointing away from the camera.
  const swing = new Group()
  const weight = new Assembly()
  weight.add(pole, 0xc9d2d8, { y: -pendulum.length / 2, w: 0.035, h: pendulum.length, d: 0.035 })
  weight.add(new CylinderGeometry(1, 1, 1, 44), brass, { y: -pendulum.length, w: pendulum.bob, h: 0.2, d: pendulum.bob, pitch: Math.PI / 2 })
  weight.add(new TorusGeometry(pendulum.bob, 0.07, 10, 44), copper, { y: -pendulum.length }).add(new CylinderGeometry(1, 1, 1, 36), cream, { y: -pendulum.length, w: 0.36, h: 0.24, d: 0.36, pitch: Math.PI / 2 }).add(gearShape(6, 0.03).scale(0.34, 0.34, 1), copper, { y: -pendulum.length, z: 0.12 })
  swing.add(weight.build(0.35))
  swing.position.set(0, pendulum.pivot, pendulum.track)
  const pointer = new Assembly()
  pointer.add(box, iron, { z: -0.5, w: 0.09, h: 0.012, d: 1.4 }).add(new CylinderGeometry(0.17, 0.17, 0.014, 3), iron, { z: -1.24, yaw: Math.PI }).add(pole, copper, { w: 0.15, h: 0.018, d: 0.15 })
  const hand = pointer.build(0.5, false)
  hand.position.y = 0.014
  const face = new Mesh(new PlaneGeometry(0.2, 3.5).translate(0, 1.35, 0), new MeshStandardMaterial({ color: iron, roughness: 0.6 }))
  face.position.set(0, 7.6, back + 0.2)

  const rings = Array.from({ length: boardCount * 2 }, () => buildRing())
  const floor = buildFloor({
    surface: planks(36, 24, 63), key: '#c8643cc8', ring: '#e0a03ccf', middle: ['#f2dfb4f2', '#fbf2dbf5'], wash: '#6fb3b83a', line: '#fffaf0', wear: 0.16, shade: '#3a2a1c60',
    finish(ctx, x, z, scale) {
      // A dial for the match clock, with the two hours that strike picked out in copper.
      for (let i = 0; i < 12; i++) {
        const strikes = i % 6 === 0
        ctx.save()
        ctx.translate(x(0), z(0))
        ctx.rotate(i * Math.PI / 6)
        ctx.fillStyle = strikes ? '#c8643c' : '#2d6f77'
        const wide = (strikes ? 0.2 : 0.09) * scale
        ctx.fillRect(-wide / 2, -1.67 * scale, wide, (strikes ? 0.42 : 0.28) * scale)
        ctx.restore()
      }
      // The pendulum's lane.
      ctx.save()
      ctx.beginPath()
      ctx.rect(x(-4.9), z(pendulum.track - 0.45), 9.8 * scale, 0.9 * scale)
      ctx.clip()
      ctx.globalAlpha = 0.55
      ctx.lineWidth = 0.2 * scale
      for (let i = 0; i < 24; i++) {
        ctx.strokeStyle = i % 2 ? '#2d6f77' : '#fbf2db'
        ctx.beginPath()
        ctx.moveTo(x(-5.6 + i * 0.46), z(pendulum.track + 0.7))
        ctx.lineTo(x(-4.6 + i * 0.46), z(pendulum.track - 0.7))
        ctx.stroke()
      }
      ctx.restore()
    },
  }, 0.7)
  group.add(sky, buildTower(), buildNear(), swing, hand, face, floor, crowd.mesh, buildLadder(1, boards), buildLadder(-1, boards), ...rings.map(ring => ring.group))

  // How hard the bells are still swinging.
  let ring = 0
  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xfff0d0, intensity: 3, direction: new Vector3(-0.44, 0.82, 0.4).normalize() },
      ambient: [0xf3ead6, 0xa88a64, 1.05], fog: [0xe0d3b8, 40, 150], environment: 0.62, exposure: 1,
    },

    update(match, clock, dt) {
      swing.rotation.z = match ? (match.venue as Loft).angle : Math.sin(clock * 1.35) * 0.4
      const angle = (match ? match.clock : 75) % 60 / 60 * Math.PI * 2
      hand.rotation.y = -angle
      face.rotation.z = angle
      for (const train of trains) train.update(clock)
      ring *= Math.exp(-0.9 * dt)
      bells.forEach((bell, i) => { bell.rotation.z = Math.sin(clock * 6.5 + i * 0.8) * 0.55 * ring })
    },

    react(cue, _match, { waves, shake }) {
      if (cue.type === 'chime') ring = 0.2
      else if (cue.type === 'strike') {
        ring = 1
        shake(0.17)
        waves.add(0, 0, 10, cream, 0.9)
        waves.add(0, 0, 6, ochre, 0.7)
      }
    },
  }
}
