import { CircleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry, TorusGeometry, Vector3 } from 'three'

import { Assembly } from '../../render/assembly.ts'
import { loft, sweep } from '../../render/sculpt.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { boardCount } from '../../simulation/hoops.ts'
import { Random } from '../../simulation/random.ts'
import { addStand, buildLadder, buildRing, type BoardStyle } from '../boards.ts'
import { buildCrowd, row } from '../crowd.ts'
import { bricks, buildFloor, sheet, texture, type Painter } from '../floor.ts'
import { ball, box, Glow, pole, slab } from '../props.ts'
import { buildSky } from '../sky.ts'
import type { Stage } from '../stage.ts'
import { steam, table, type Roundhouse } from './rules.ts'

const cream = 0xf6e8cc
const orange = 0xff9f2e
const yellow = 0xffd84f
const navy = 0x2b3566
const iron = 0x3b4256
const steel = 0x8f9bb0
const brass = 0xd9a441
const boards: BoardStyle = { face: cream, bracket: 0x2b3566, rail: steel, frames: [orange, yellow, 0x5f8fe0], mark: 'bar' }

const platform = 1.05
const cloud = [0xffffff, 0xe6ebf5, 0xcfd8ea]
const far = -12.6

// Oil-stained concrete with old rails let into it.
const concrete: Painter = (ctx, width, height, random) => {
  ctx.fillStyle = '#6f7690'
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < 3400; i++) {
    ctx.fillStyle = random.next() < 0.5 ? '#ffffff12' : '#1a1f3414'
    ctx.beginPath()
    ctx.ellipse(random.next() * width, random.next() * height, random.between(3, 26), random.between(2, 14), random.next() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 15; i++) {
    const [x, y, r] = [random.next() * width, random.next() * height, random.between(18, 62)]
    const stain = ctx.createRadialGradient(x, y, 2, x, y, r)
    stain.addColorStop(0, '#23273c66')
    stain.addColorStop(1, '#23273c00')
    ctx.fillStyle = stain
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (const y of [height / 2 - 92, height / 2 + 92]) {
    ctx.fillStyle = '#343a50'
    ctx.fillRect(0, y - 9, width, 18)
    ctx.fillStyle = '#b7c0d2'
    ctx.fillRect(0, y - 4, width, 8)
  }
}

// The table's top: riveted plates, the rails that cross it, and its share of the court's lines.
function plate() {
  const size = 1024
  const { canvas, ctx } = sheet(size, size)
  const middle = size / 2
  const metre = middle / table
  ctx.fillStyle = '#59627c'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#626c88' : '#545d76'
    ctx.fillRect(i * size / 9, 0, size / 9, size)
    ctx.fillStyle = '#2f3650'
    ctx.fillRect(i * size / 9 - 2, 0, 4, size)
    ctx.fillStyle = '#9aa5bd'
    for (let y = 20; y < size; y += 46) for (const dx of [12, size / 9 - 12]) ctx.fillRect(i * size / 9 + dx - 3, y, 6, 6)
  }
  const disc = (radius: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(middle, middle, radius * metre, 0, Math.PI * 2)
    ctx.fill()
  }
  disc(1.75, '#ff9f2edd')
  disc(1.2, '#2b3566ee')
  ctx.strokeStyle = '#fff3dc'
  ctx.lineWidth = 0.075 * metre
  ctx.beginPath()
  ctx.arc(middle, middle, 1.75 * metre, 0, Math.PI * 2)
  ctx.moveTo(middle, 0)
  ctx.lineTo(middle, size)
  ctx.stroke()
  for (const y of [middle - 0.72 * metre, middle + 0.72 * metre]) {
    ctx.fillStyle = '#2f3650'
    ctx.fillRect(0, y - 11, size, 22)
    ctx.fillStyle = '#c9d2e2'
    ctx.fillRect(0, y - 5, size, 10)
  }
  return texture(canvas)
}

// The front of an engine at rest in its stall, facing the court.
function engine(shed: Assembly, lamps: Glow, x: number, paint: number, trim: number) {
  const z = far + 2.5
  shed.at(x, platform, z)
  const drum = new CylinderGeometry(1, 1, 1, 30)
  shed.add(drum, paint, { y: 1.75, z: -1.2, w: 1.12, h: 2.6, d: 1.12, pitch: Math.PI / 2 })
  shed.add(drum, 0x232838, { y: 1.75, z: 0.12, w: 1.16, h: 0.2, d: 1.16, pitch: Math.PI / 2 })
  shed.add(loft([{ y: 0, rx: 0.96 }, { y: 0.12, rx: 0.9 }, { y: 0.2, rx: 0.5 }, { y: 0.22, rx: 0.02 }], 30, 2), 0x2e3448, { y: 1.75, z: 0.2, pitch: Math.PI / 2 })
  shed.add(new TorusGeometry(0.93, 0.04, 8, 36), trim, { y: 1.75, z: 0.22 })
  for (let i = 0; i < 12; i++) shed.add(ball, brass, { x: Math.sin(i * Math.PI / 6) * 1.06, y: 1.75 + Math.cos(i * Math.PI / 6) * 1.06, z: 0.23, w: 0.04, h: 0.04, d: 0.03 })
  for (const roll of [0.5, 2.1]) shed.add(slab, brass, { y: 1.75, z: 0.45, w: 0.05, h: 0.5, d: 0.05, roll })

  // Chimney, lamp, buffer beam and buffers.
  shed.add(loft([{ y: 0, rx: 0.36 }, { y: 0.16, rx: 0.24 }, { y: 0.72, rx: 0.22 }, { y: 0.8, rx: 0.34 }, { y: 0.92, rx: 0.33 }, { y: 0.93, rx: 0.02 }], 22, 2), 0x232838, { y: 2.76, z: -0.5 })
  shed.add(new TorusGeometry(0.33, 0.035, 8, 24), brass, { y: 3.62, z: -0.5, pitch: Math.PI / 2 })
  shed.add(drum, brass, { y: 3.05, z: 0.2, w: 0.24, h: 0.24, d: 0.24, pitch: Math.PI / 2 })
  lamps.add(ball, x, platform + 3.05, z + 0.32, 0.19, 0.19, 0.06)
  shed.add(slab, 0xd2483c, { y: 0.42, z: 0.2, w: 2.7, h: 0.46, d: 0.2 })
  for (const side of [-0.95, 0.95]) {
    shed.add(drum, iron, { x: side, y: 0.44, z: 0.42, w: 0.13, h: 0.34, d: 0.13, pitch: Math.PI / 2 }).add(drum, steel, { x: side, y: 0.44, z: 0.62, w: 0.27, h: 0.07, d: 0.27, pitch: Math.PI / 2 })
  }
}

function buildShed() {
  const shed = new Assembly()
  const lamps = new Glow()
  const panes = new Glow()
  const group = new Group()

  // The curved shed flattened out: a brick wall with a row of arches, each a stall for an engine.
  const paint = bricks(12, 34, 36, '#4d4253')
  const wall = (span: number, tall: number, x: number, y: number, z: number, yaw: number) => {
    const map = paint.clone()
    map.repeat.set(span / 2.6, tall / 2.6)
    const mesh = new Mesh(new PlaneGeometry(span, tall), new MeshStandardMaterial({ map, roughness: 0.95 }))
    mesh.position.set(x, y + tall / 2, z)
    mesh.rotation.y = yaw
    mesh.receiveShadow = true
    group.add(mesh)
  }
  wall(48, 15, 0, 0, far, 0)
  wall(30, 15, -17, 0, 0, Math.PI / 2)
  wall(30, 15, 17, 0, 0, -Math.PI / 2)

  const stalls = [-13.5, -9, -4.5, 0, 4.5, 9, 13.5]
  stalls.forEach((x, i) => {
    shed.at(x, platform, far + 0.02)
    shed.add(new CircleGeometry(1.72, 30, 0, Math.PI), 0x171a28, { y: 2.8, z: 0.02 }).add(box, 0x171a28, { y: 1.4, z: 0, w: 3.44, h: 2.8, d: 0.05 })
    shed.add(new TorusGeometry(1.8, 0.16, 6, 30, Math.PI), 0xc99a74, { y: 2.8, z: 0.06 })
    for (const side of [-1.8, 1.8]) shed.add(slab, 0xc99a74, { x: side, y: 1.4, z: 0.06, w: 0.34, h: 2.8, d: 0.26 })
    if (i % 2) engine(shed, lamps, x, [0x2f7d5b, 0x8c2f3f, 0x2f5fa8][(i - 1) / 2]!, [brass, yellow, cream][(i - 1) / 2]!)
    else {
      // Shut doors, with light under them from a night shift still working.
      for (const side of [-0.85, 0.85]) {
        shed.add(slab, 0x3f5f8f, { x: side, y: 1.42, z: 0.16, w: 1.62, h: 2.76, d: 0.14 })
        for (const y of [0.7, 2.1]) shed.add(slab, iron, { x: side, y, z: 0.25, w: 1.6, h: 0.12, d: 0.05 })
        for (const y of [0.35, 1.4, 2.4]) shed.add(slab, 0x35517c, { x: side, y, z: 0.24, w: 1.2, h: 0.5, d: 0.04 })
      }
      lamps.add(box, x, platform + 0.06, far + 0.3, 3.1, 0.05, 0.05)
    }
    // A number of lamps over each arch instead of a number.
    for (let k = 0; k <= i % 3; k++) lamps.add(ball, x + (k - i % 3 / 2) * 0.36, platform + 5.1, far + 0.12, 0.09)
  })

  // High windows with the moon behind them.
  for (let i = 0; i < 6; i++) {
    const x = -11.25 + i * 4.5
    panes.add(new CircleGeometry(0.72, 24, 0, Math.PI), x, 8.7, far + 0.05)
    panes.add(new PlaneGeometry(1.44, 1.7), x, 7.85, far + 0.05)
    shed.at(x, 7.85, far + 0.08)
    for (const dx of [-0.72, -0.24, 0.24, 0.72]) shed.add(box, iron, { x: dx, y: 0.2, w: 0.06, h: 2.2, d: 0.05 })
    for (const dy of [-0.85, 0, 0.85]) shed.add(box, iron, { y: dy, w: 1.5, h: 0.06, d: 0.05 })
  }

  // The platform people sit along, with a painted edge.
  shed.at()
  shed.add(box, 0x5c6178, { y: platform / 2 - 0.02, z: -9.7, w: 48, h: platform, d: 5.4 })
  for (let x = -21; x < 21; x += 1.2) shed.add(slab, Math.round(x / 1.2) % 2 ? yellow : 0x272c40, { x, y: platform - 0.02, z: -6.98, w: 1.18, h: 0.18, d: 0.6 })
  for (let x = -9.4; x < 11; x += 3.1) shed.add(slab, 0x8a5a3c, { x, y: platform + 0.36, z: -8.45, w: 2.6, h: 0.09, d: 0.42 }).add(slab, iron, { x, y: platform + 0.17, z: -8.45, w: 1.9, h: 0.32, d: 0.1 })

  // Trusses and hanging lamps.
  for (const z of [-3.2, -8.6]) {
    shed.add(pole, iron, { y: 9.6, z, w: 0.1, h: 36, d: 0.1, roll: Math.PI / 2 }).add(pole, iron, { y: 10.9, z, w: 0.08, h: 36, d: 0.08, roll: Math.PI / 2 })
    for (let x = -16; x < 17; x += 2.6) shed.add(pole, iron, { x, y: 10.25, z, w: 0.05, h: 1.85, d: 0.05, roll: Math.round(x / 2.6) % 2 ? 0.78 : -0.78 })
  }
  for (let i = 0; i < 6; i++) {
    const x = -11.25 + i * 4.5
    shed.add(pole, iron, { x, y: 7.6, z: -8.6, w: 0.02, h: 4, d: 0.02 })
    shed.add(new ConeGeometry(0.52, 0.42, 24, 1, true), 0x2f7d5b, { x, y: 5.72, z: -8.6 }).add(new ConeGeometry(0.5, 0.4, 24, 1, true).scale(-1, 1, 1), cream, { x, y: 5.71, z: -8.6 })
    lamps.add(ball, x, 5.54, -8.6, 0.16)
  }
  group.add(shed.build(0.75), lamps.build(0xffe2a0), panes.build(0x9fc0ff))
  return group
}

function buildEdge() {
  const edge = new Assembly()
  const lamps = new Glow()
  // Low iron kerbs with stripes, and buffers at each end of the rails.
  for (let x = -halfLength; x < halfLength; x += 1) {
    edge.add(slab, Math.round(x) % 2 ? yellow : 0x272c40, { x: x + 0.5, y: 0.05, z: halfWidth + 0.24, w: 0.98, h: 0.24, d: 0.46 })
    edge.add(slab, 0x5c6178, { x: x + 0.5, y: 0.48, z: -halfWidth - 0.2, w: 0.98, h: 0.96, d: 0.4 })
  }
  for (const end of [-1, 1]) {
    edge.add(slab, iron, { x: end * (halfLength + 0.24), y: 0.36, w: 0.46, h: 0.72, d: halfWidth * 2 + 0.9 })
    for (const z of [-4.6, 4.6]) {
      edge.add(slab, 0xd2483c, { x: end * (halfLength + 0.3), y: 0.95, z, w: 0.5, h: 0.6, d: 1.5 })
      lamps.add(ball, end * (halfLength + 0.3), 1.42, z, 0.14)
    }
    // Barrels, a tool rack and a stack of sleepers beside the court.
    for (const [dx, dz, color] of [[2.2, -4.2, 0x2f5fa8], [3.1, -3.7, 0xd2483c], [2.7, -4.9, 0x2f7d5b]] as const) {
      edge.add(pole, color, { x: end * (halfLength + dx), y: 0.55, z: dz, w: 0.42, h: 1.1, d: 0.42 })
      for (const y of [0.2, 0.9]) edge.add(new TorusGeometry(0.43, 0.03, 6, 22), iron, { x: end * (halfLength + dx), y, z: dz, pitch: Math.PI / 2 })
    }
    for (let i = 0; i < 9; i++) edge.add(slab, i % 2 ? 0x7a5136 : 0x6b452d, { x: end * (halfLength + 2.6), y: 0.14 + Math.floor(i / 3) * 0.25, z: 1.6 + (i % 3) * 0.42, w: 2.2, h: 0.22, d: 0.36 })
  }
  edge.add(box, 0x585e76, { y: -0.1, z: 12.4, w: 60, h: 0.2, d: 11.8 })
  edge.add(box, 0x4a5068, { x: -15.4, y: -0.12, w: 8, h: 0.2, d: 14 }).add(box, 0x4a5068, { x: 15.4, y: -0.12, w: 8, h: 0.2, d: 14 })

  // On the near side: a spare rail, a lantern, an oil can and somebody's lunch.
  for (let x = -13; x < 14; x += 0.9) edge.add(slab, 0x6b452d, { x, y: 0.04, z: 7.95, w: 0.3, h: 0.09, d: 1.7 })
  for (const z of [7.45, 8.45]) edge.add(box, steel, { y: 0.13, z, w: 28, h: 0.1, d: 0.1 })
  edge.at(-5.6, 0, 7.2)
  edge.add(pole, iron, { y: 0.06, w: 0.17, h: 0.12, d: 0.17 }).add(pole, iron, { y: 0.42, w: 0.15, h: 0.06, d: 0.15 }).add(new TorusGeometry(0.14, 0.018, 6, 18, Math.PI), iron, { y: 0.45 })
  lamps.add(pole, -5.6, 0.25, 7.2, 0.11, 0.26, 0.11)
  edge.at(2.4, 0, 7.15, 0.4)
  edge.add(loft([{ y: 0, rx: 0.2 }, { y: 0.24, rx: 0.17 }, { y: 0.34, rx: 0.06 }, { y: 0.4, rx: 0.05 }], 18, 2), 0x2f7d5b).add(sweep([[0.05, 0.36, 0], [0.24, 0.46, 0], [0.46, 0.6, 0]], [0.035, 0.022, 0.012], 1, 8, 4), brass)
  edge.at(4.3, 0, 7.2, -0.2)
  edge.add(slab, 0xd2483c, { y: 0.16, w: 0.62, h: 0.32, d: 0.32 }).add(new TorusGeometry(0.12, 0.022, 6, 16, Math.PI), iron, { y: 0.32 }).add(ball, 0x8fc46a, { x: 0.52, y: 0.1, w: 0.1, h: 0.1, d: 0.1 })
  for (const end of [1, -1] as const) addStand(edge, end, iron, 12, 5.3)

  const group = new Group()
  group.add(edge.build(0.7), lamps.build(0xffc46b))
  return group
}

// The Roundhouse: an engine shed on the night shift, with the turntable still in use.
export function build(): Stage {
  const group = new Group()
  const sky = buildSky({
    zenith: 0x161a30, upper: 0x20263f, lower: 0x4a4460, horizon: 0x8a6a5a, ground: 0x4a3d44,
    lights: [
      { at: new Vector3(-0.5, 0.75, 0.4), color: 0xffd79a, focus: 26 }, { at: new Vector3(0.6, 0.6, -0.5), color: 0x7f9cff, focus: 18 }, { at: new Vector3(0.1, 0.7, 0.7), color: 0xffb870, focus: 40 },
    ],
  })
  const random = new Random(14)
  const crowd = buildCrowd([
    ...row(random, -10.7, 11, platform + 0.09, -6.95, undefined, [0.46, 0.78]),
    ...row(random, -10.2, 11, platform + 0.43, -8.4, undefined, [0.62, 1.15]),
  ], [orange, yellow, 0x5f8fe0, navy, cream, 0xd2483c, 0x2f7d5b])

  const top = new Mesh(new CircleGeometry(table, 72).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: plate(), roughness: 0.5, metalness: 0.15 }))
  top.position.y = 0.006
  top.receiveShadow = true
  const rim = new Mesh(new RingGeometry(table - 0.09, table + 0.09, 72).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: yellow, roughness: 0.6, emissive: 0xff8a1f, emissiveIntensity: 0 }))
  rim.position.y = 0.012

  // Grates, which glow while a vent builds up.
  const grates = [0, 1].map(() => {
    const grate = new Mesh(new RingGeometry(0.16, 0.42, 6).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: iron, roughness: 0.5, emissive: 0xff7a2f, emissiveIntensity: 0 }))
    grate.position.y = 0.014
    group.add(grate)
    return grate
  })

  const rings = Array.from({ length: boardCount * 2 }, () => buildRing())
  const floor = buildFloor({
    surface: concrete, key: '#ff9f2ecc', ring: '#ffd84fcf', middle: ['#0000', '#0000'], wash: '#5f8fe038', line: '#fff3dc', wear: 0.3, shade: '#12162a80',
  }, 0.7)
  group.add(sky, buildShed(), buildEdge(), floor, top, rim, crowd.mesh, buildLadder(1, boards), buildLadder(-1, boards), ...rings.map(ring => ring.group))

  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xffe0b0, intensity: 2.9, direction: new Vector3(-0.45, 0.85, 0.4).normalize() },
      ambient: [0xa9bcf2, 0x6a5450, 1.25], fog: [0x2a2c44, 30, 110], environment: 0.75, exposure: 1.1,
    },

    update(match, clock, dt, { particles }) {
      const shed = match ? match.venue as Roundhouse : null
      top.rotation.y = shed?.angle ?? 0
      const flash = shed?.state === 'warning' ? (Math.sin(clock * 22) > 0 ? 1.6 : 0.1) : shed?.state === 'turning' ? 0.8 : 0
      rim.material.emissiveIntensity = flash

      shed?.vents.forEach((vent, i) => {
        const grate = grates[i]!
        grate.position.x = vent.x
        grate.position.z = vent.z
        grate.material.emissiveIntensity = vent.state === 'quiet' ? 0 : vent.state === 'hissing' ? 0.6 + 0.5 * Math.sin(clock * 30) : 1.4
        if (dt === 0) return
        const at = { x: vent.x, y: 0.1, z: vent.z }
        if (vent.state === 'hissing' && Math.random() < dt * 30) particles.burst(at, 1, cloud, { size: 0.09, up: 1.6, out: 0.4, life: 0.6, weight: -0.6 })
        else if (vent.state === 'blowing') particles.burst(at, 3, cloud, { size: 0.2, up: 5.2, out: 1.6, life: 0.75, weight: -0.8 })
      })
    },

    react(cue, _match, { waves, shake }) {
      if (cue.type === 'turn') shake(0.07)
      else if (cue.type === 'steam') waves.add(cue.x, cue.z, steam + 0.5, 0xffffff)
    },
  }
}
