import {
  CircleGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, PointLight, SphereGeometry,
  TorusGeometry, Vector3,
} from 'three'

import { Assembly } from '../../render/assembly.ts'
import { blob, loft, sweep } from '../../render/sculpt.ts'
import { Surface } from '../../render/surface.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { Random } from '../../simulation/random.ts'
import { addStand, buildLadder, buildRings, type BoardStyle } from '../boards.ts'
import { buildCrowd, row } from '../crowd.ts'
import { buildFloor, sheet, texture, type Painter } from '../floor.ts'
import { ball, box, Glow, pole, slab } from '../props.ts'
import { buildSky } from '../sky.ts'
import type { Stage } from '../stage.ts'
import { tower, type Library } from './rules.ts'

const cream = 0xf7ead0
const burgundy = 0x96324f
const gold = 0xe9c46a
const oak = 0x8a5636
const walnut = 0x5f3a28
const brass = 0xd9a441
const covers = [0x96324f, 0x2f6f73, 0xe9c46a, 0x3d4a7a, 0xd9825b, 0x5f8f57, 0xf2e3c2, 0x7a3f6a]
const boards: BoardStyle = { face: cream, bracket: walnut, rail: 0xb98350, frames: [burgundy, gold, 0x2f6f73], mark: 'bar' }

const step = 1
const gallery = 3.5
const back = -12.4

// Oak blocks laid herringbone.
const herringbone: Painter = (ctx, width, height, random) => {
  const [long, wide] = [104, 26]
  ctx.fillStyle = '#7b4a2c'
  ctx.fillRect(0, 0, width, height)
  const pitch = wide * Math.SQRT2
  const block = (x: number, y: number, turn: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(turn)
    ctx.fillStyle = `hsl(${27 + random.between(-4, 4)} ${46 + random.between(-7, 7)}% ${46 + random.between(-6, 6)}%)`
    ctx.fillRect(1, 1, long - 2, wide - 2)
    ctx.strokeStyle = '#5a331c38'
    ctx.beginPath()
    ctx.moveTo(6, random.between(6, wide - 6))
    ctx.lineTo(long - 6, random.between(6, wide - 6))
    ctx.stroke()
    ctx.restore()
  }
  const across = long * Math.SQRT2
  for (let x = -across; x < width + across; x += across) {
    for (let y = -across; y < height + across; y += pitch) {
      block(x, y, Math.PI / 4)
      block(x + across, y, Math.PI * 3 / 4)
    }
  }
}

// Shelf after shelf of spines, four shelves to a canvas.
function shelves() {
  const size = 1024
  const { canvas, ctx } = sheet(size, size)
  const random = new Random(60)
  ctx.fillStyle = '#3d2419'
  ctx.fillRect(0, 0, size, size)
  const paints = ['#96324f', '#2f6f73', '#d9b45a', '#3d4a7a', '#c9764f', '#5f8f57', '#e6d5b0', '#7a3f6a', '#8a5636', '#274b57']
  for (let shelf = 0; shelf < 4; shelf++) {
    const floor = (shelf + 1) * 256 - 18
    for (let x = 8; x < size - 24;) {
      const wide = random.between(15, 40)
      const tall = random.between(148, 208)
      if (random.next() < 0.05) {
        x += random.between(20, 50)
        continue
      }
      ctx.save()
      ctx.translate(x, floor)
      if (random.next() < 0.06) ctx.rotate(0.16)
      ctx.fillStyle = paints[Math.floor(random.next() * paints.length)]!
      ctx.fillRect(0, -tall, wide - 1.5, tall)
      ctx.fillStyle = '#ffe9b066'
      const band = random.between(0.12, 0.3) * tall
      ctx.fillRect(2, -tall + band, wide - 5.5, 4)
      ctx.fillRect(2, -tall + band + 26, wide - 5.5, 4)
      ctx.fillStyle = '#0000002e'
      ctx.fillRect(wide - 6, -tall, 4.5, tall)
      ctx.restore()
      x += wide
    }
    ctx.fillStyle = '#8a5636'
    ctx.fillRect(0, floor, size, 18)
    ctx.fillStyle = '#5f3a28'
    ctx.fillRect(0, floor + 13, size, 5)
    const shade = ctx.createLinearGradient(0, floor - 238, 0, floor - 170)
    shade.addColorStop(0, '#1a0d08a0')
    shade.addColorStop(1, '#1a0d0800')
    ctx.fillStyle = shade
    ctx.fillRect(0, floor - 238, size, 70)
  }
  return texture(canvas)
}

// A brass lamp under a green glass shade.
function lamp(room: Assembly, glow: Glow, x: number, y: number, z: number, size = 1) {
  room.at(x, y, z, 0, size)
  room.add(pole, brass, { y: 0.03, w: 0.15, h: 0.06, d: 0.15 }).add(pole, brass, { y: 0.24, w: 0.022, h: 0.42, d: 0.022 })
  glow.add(new CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2), x, y + 0.44 * size, z, 0.52 * size, 0.13 * size, 0.13 * size)
}

function buildRoom() {
  const room = new Assembly()
  const shades = new Glow()
  const group = new Group()
  const random = new Random(5)

  // Shelves from the floor to the gallery and on up, with tall uprights between them.
  const spines = shelves()
  const bookcase = (span: number, tall: number, x: number, y: number, z: number, yaw: number) => {
    const map = spines.clone()
    map.repeat.set(span / 3.4, tall / 3.4)
    map.offset.x = random.next()
    const mesh = new Mesh(new PlaneGeometry(span, tall), new Surface({ map, roughness: 0.9 }))
    mesh.position.set(x, y + tall / 2, z)
    mesh.rotation.y = yaw
    mesh.receiveShadow = true
    group.add(mesh)
  }
  bookcase(44, gallery, 0, 0, back, 0)
  for (const side of [-1, 1]) {
    bookcase(17.6, 10.2, side * 13, gallery, back, 0)
    bookcase(26, 13.6, side * 16.6, 0, 0, -side * Math.PI / 2)
  }
  for (let i = 0; i < 13; i++) {
    const x = -20.4 + i * 3.4
    room.add(slab, oak, { x, y: gallery / 2, z: back + 0.12, w: 0.24, h: gallery, d: 0.3 })
    if (Math.abs(x) > 4) room.add(slab, oak, { x, y: gallery + 5.1, z: back + 0.12, w: 0.24, h: 10.2, d: 0.3 })
  }
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) room.add(slab, oak, { x: side * 16.45, y: 6.8, z: -10.2 + i * 3.4, w: 0.3, h: 13.6, d: 0.24 })

  // An arched window in the middle, with the last of the light in it.
  const panes = new Glow()
  panes.add(new CircleGeometry(3.3, 40, 0, Math.PI), 0, 8.2, back + 0.02)
  panes.add(new PlaneGeometry(6.6, 4.2), 0, 6.1, back + 0.02)
  room.add(new TorusGeometry(3.45, 0.2, 8, 40, Math.PI), oak, { y: 8.2, z: back + 0.1 })
  for (const x of [-3.45, 3.45]) room.add(slab, oak, { x, y: 5.9, z: back + 0.1, w: 0.4, h: 4.7, d: 0.4 })
  for (const x of [-1.65, 0, 1.65]) room.add(box, walnut, { x, y: 7.2, z: back + 0.08, w: 0.1, h: x ? 7.6 : 8.2, d: 0.08 })
  for (const y of [5.2, 6.7, 8.2]) room.add(box, walnut, { y, z: back + 0.08, w: 6.7, h: 0.1, d: 0.08 })
  for (const side of [-1, 1]) room.add(slab, burgundy, { x: side * 4.1, y: 7.9, z: back + 0.25, w: 0.9, h: 8, d: 0.22 })

  // The gallery: a floor, a turned balustrade and a ladder on a rail.
  room.add(slab, oak, { y: gallery - 0.1, z: back + 1.2, w: 42, h: 0.22, d: 2.5 }).add(slab, walnut, { y: gallery - 0.34, z: back + 2.36, w: 42, h: 0.32, d: 0.16 })
  room.add(slab, brass, { y: gallery + 0.92, z: back + 2.3, w: 42, h: 0.08, d: 0.12 })
  for (let x = -20; x < 20.5; x += 0.62) room.add(loft([{ y: 0, rx: 0.05 }, { y: 0.18, rx: 0.075 }, { y: 0.42, rx: 0.035 }, { y: 0.66, rx: 0.07 }, { y: 0.88, rx: 0.045 }], 8, 1), oak, { x, y: gallery + 0.02, z: back + 2.3 })
  for (let x = -17; x < 18; x += 6.8) room.add(slab, walnut, { x, y: gallery / 2, z: back + 2.3, w: 0.3, h: gallery, d: 0.3 })
  for (const x of [-7.7, 7.2]) {
    for (const dx of [-0.26, 0.26]) room.add(box, 0xb98350, { x: x + dx, y: 1.8, z: back + 0.85, w: 0.07, h: 3.8, d: 0.07, pitch: -0.18 })
    for (let i = 0; i < 9; i++) room.add(box, 0xb98350, { x, y: 0.3 + i * 0.4, z: back + 0.58 + (8 - i) * 0.073, w: 0.5, h: 0.05, d: 0.06 })
  }

  // The oak step people sit along, benches behind it, and a table with a line of lamps.
  room.add(slab, oak, { y: step / 2, z: -8.1, w: 44, h: step, d: 3.3 })
  for (let x = -halfLength + 1.1; x < halfLength; x += 2.2) room.add(slab, 0x9b6440, { x, y: 0.5, z: -halfWidth - 0.24, w: 2, h: 0.74, d: 0.08 })
  room.add(slab, walnut, { y: step + 0.03, z: -halfWidth - 0.45, w: 44, h: 0.1, d: 0.66 })
  for (let x = -9.4; x < 11; x += 3.1) room.add(slab, 0xb98350, { x, y: step + 0.36, z: -8.3, w: 2.5, h: 0.09, d: 0.42 }).add(slab, walnut, { x, y: step + 0.17, z: -8.3, w: 1.8, h: 0.32, d: 0.1 })
  room.add(slab, burgundy, { y: step + 0.62, z: -9.9, w: 30, h: 0.09, d: 0.9 }).add(slab, walnut, { y: step + 0.3, z: -9.9, w: 28.5, h: 0.6, d: 0.14 })
  for (let i = 0; i < 7; i++) lamp(room, shades, -12.6 + i * 4.2, step + 0.67, -9.9, 1.25)

  // Low walls at the ends, with more to read piled on them.
  for (const end of [-1, 1]) {
    room.at()
    room.add(slab, oak, { x: end * (halfLength + 0.24), y: step / 2, w: 0.46, h: step, d: halfWidth * 2 + 0.9 }).add(slab, walnut, { x: end * (halfLength + 0.24), y: step + 0.04, w: 0.62, h: 0.1, d: halfWidth * 2 + 1 })
    for (const [z, count] of [[-4.7, 5], [-3.9, 3], [3.4, 4], [4.8, 6]] as const) {
      for (let i = 0; i < count; i++) room.add(slab, covers[(i * 3 + count) % covers.length]!, { x: end * (halfLength + 0.24), y: step + 0.14 + i * 0.11, z: z + random.between(-0.03, 0.03), w: 0.42, h: 0.1, d: 0.56, yaw: random.between(-0.3, 0.3) })
    }
    lamp(room, shades, end * (halfLength + 0.24), step + 0.09, -5.6)
    lamp(room, shades, end * (halfLength + 0.24), step + 0.09, 5.6)
    // Armchairs beside the court.
    room.at(end * 13.6, 0, -2.9, -end * 0.5)
    room.add(slab, 0x2f6f73, { y: 0.4, w: 1.3, h: 0.4, d: 1.1 }).add(slab, 0x2f6f73, { y: 0.95, z: -0.48, w: 1.3, h: 1.2, d: 0.28, pitch: -0.12 })
    for (const dx of [-0.66, 0.66]) room.add(slab, 0x3a7f83, { x: dx, y: 0.6, w: 0.26, h: 0.7, d: 1.1 })
  }

  // The near side: a rug, a globe, a pile of returns and somebody asleep on it.
  room.at()
  room.add(box, 0x7b4a2c, { y: -0.12, z: 12.4, w: 60, h: 0.2, d: 12.3 }).add(box, 0x7b4a2c, { x: -15, y: -0.12, w: 8, h: 0.2, d: 14 }).add(box, 0x7b4a2c, { x: 15, y: -0.12, w: 8, h: 0.2, d: 14 })
  room.add(slab, oak, { y: 0.04, z: halfWidth + 0.24, w: halfLength * 2 + 0.9, h: 0.24, d: 0.46 })
  room.add(slab, burgundy, { x: 0.4, y: 0, z: 8.3, w: 9, h: 0.05, d: 2.6 }).add(slab, gold, { x: 0.4, y: 0.005, z: 8.3, w: 8.5, h: 0.05, d: 2.2 }).add(slab, burgundy, { x: 0.4, y: 0.01, z: 8.3, w: 8.1, h: 0.05, d: 1.85 })
  room.at(-4.3, 0.03, 7.6)
  room.add(new SphereGeometry(0.36, 26, 18), 0x4f8fa8, { y: 0.62 }).add(blob(0.2, 0.25, 0.1, 7, 14), 0x7fae6a, { x: 0.12, y: 0.68, z: 0.29 }).add(blob(0.13, 0.12, 0.08, 6, 12), 0x7fae6a, { x: -0.2, y: 0.52, z: 0.27 })
  room.add(new TorusGeometry(0.42, 0.025, 8, 34), brass, { y: 0.62, yaw: 0.6 }).add(loft([{ y: 0, rx: 0.24 }, { y: 0.05, rx: 0.22 }, { y: 0.1, rx: 0.06 }, { y: 0.22, rx: 0.05 }], 18, 2), oak)
  for (let i = 0; i < 9; i++) {
    const stack = i % 3
    room.at(3 + stack * 0.62, 0.03, 7.5, i * 0.7)
    room.add(slab, covers[i % covers.length]!, { y: 0.07 + Math.floor(i / 3) * 0.12, w: 0.56, h: 0.11, d: 0.4 }).add(slab, 0xfff8e6, { x: 0.02, y: 0.07 + Math.floor(i / 3) * 0.12, w: 0.55, h: 0.08, d: 0.385 })
  }
  // A cat, naturally.
  room.at(3.62, 0.42, 7.5, 0.4)
  room.add(blob(0.3, 0.14, 0.2), 0x3a3340).add(ball, 0x3a3340, { x: 0.24, y: 0.08, z: 0.08, w: 0.12, h: 0.1, d: 0.11 })
  for (const dz of [0.02, 0.14]) room.add(loft([{ y: 0, rx: 0.035 }, { y: 0.07, rx: 0.004 }], 8, 1), 0x3a3340, { x: 0.25, y: 0.16, z: dz })
  room.add(sweep([[-0.26, 0, 0], [-0.32, 0, 0.18], [-0.1, -0.02, 0.27], [0.1, -0.03, 0.24]], [0.05, 0.045, 0.04, 0.03], 1, 8, 4), 0x3a3340)
  for (const end of [1, -1] as const) addStand(room, end, walnut, 12.1, 5.3)

  group.add(room.build(0.75), panes.build(0xf3a86b, 1.5), shades.build(0x59d08a, 1.5))
  return group
}

const slot = new Object3D()
const place = new Matrix4()
const paint = new Color()

// Towers of books that can also lie scattered where they fell. All of the books are one mesh,
// with two boxes each: a cover and the pages inside it.
function buildTowers(seeds: readonly number[]) {
  const count = 13
  const thick = tower.height / count
  const mesh = new InstancedMesh(slab.clone(), new Surface({ roughness: 0.8 }), seeds.length * count * 2)
  mesh.castShadow = mesh.receiveShadow = true
  // Books land well outside the space they were stacked in.
  mesh.frustumCulled = false

  const towers = seeds.map((seed, t) => {
    const random = new Random(seed)
    const books = Array.from({ length: count }, (_, i) => {
      const [w, d] = [random.between(0.66, 0.82), random.between(0.5, 0.62)]
      const first = (t * count + i) * 2
      mesh.setColorAt(first, paint.set(covers[(i * 3 + seed) % covers.length]!))
      mesh.setColorAt(first + 1, paint.set(0xfff8e6))
      const boxes = [new Matrix4().makeScale(w, thick, d), new Matrix4().makeScale(w - 0.03, thick * 0.7, d + 0.004).setPosition(0.02, 0, 0)]
      return { first, boxes, yaw: random.between(-0.4, 0.4), x: random.between(-0.04, 0.04), out: random.between(0.2, 1.5), side: random.between(-0.7, 0.7) }
    })
    return { books, fallen: 0 }
  })

  return {
    mesh,
    update(t: number, dt: number, at: { x: number; z: number }, up: boolean, way: number) {
      const pile = towers[t]!
      const fallen = pile.fallen += ((up ? 0 : 1) - pile.fallen) * (1 - Math.exp(-(up ? 5 : 11) * dt))
      pile.books.forEach(({ first, boxes, yaw, x, out, side }, i) => {
        const high = (i + 0.5) * thick
        const reach = out + i * 0.03
        const arc = Math.sin(Math.min(1, fallen) * Math.PI) * 0.35
        slot.position.set(
          at.x + x * (1 - fallen) + (Math.sin(way) * reach + Math.cos(way) * side) * fallen,
          high * (1 - fallen) + (0.06 + i % 3 * 0.05) * fallen + arc,
          at.z + (Math.cos(way) * reach - Math.sin(way) * side) * fallen,
        )
        slot.rotation.y = yaw + fallen * i * 1.3
        slot.updateMatrix()
        boxes.forEach((box, k) => mesh.setMatrixAt(first + k, place.multiplyMatrices(slot.matrix, box)))
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

// The Reading Room: a grand old library just before closing time.
export function build(): Stage {
  const group = new Group()
  const sky = buildSky({
    zenith: 0x3a2a24, upper: 0x5f4433, lower: 0x8f6643, horizon: 0xd99a5f, ground: 0x6b4530,
    lights: [{ at: new Vector3(-0.45, 0.8, 0.4), color: 0xffe2ae, focus: 30 }, { at: new Vector3(0, 0.35, -0.9), color: 0xff9f5f, focus: 14 }, { at: new Vector3(0.6, 0.7, 0.3), color: 0xffcf8f, focus: 40 }],
  })
  const random = new Random(66)
  const crowd = buildCrowd([
    ...row(random, -10.7, 11, step + 0.13, -6.36, undefined, [0.5, 0.85]),
    ...row(random, -10.2, 11, step + 0.43, -8.25, undefined, [0.66, 1.2]),
    ...row(random, -15, 15, gallery + 0.06, back + 2.42, undefined, [0.8, 1.7]),
  ], [burgundy, gold, 0x2f6f73, cream, 0x3d4a7a, 0xd9825b, 0x5f8f57])

  // Ten lamps along the panelling climb from green to red with the noise.
  const meter = Array.from({ length: 10 }, (_, i) => {
    const bulb = new Mesh(new SphereGeometry(0.11, 16, 12), new MeshBasicMaterial({ color: 0x2a1a14 }))
    bulb.position.set((i - 4.5) * 0.5, 0.52, -halfWidth - 0.16)
    group.add(bulb)
    return bulb
  })
  const plate = new Assembly()
  plate.add(slab, brass, { y: 0.52, z: -halfWidth - 0.21, w: 5.3, h: 0.42, d: 0.07 })

  const towers = buildTowers([3, 8])
  group.add(towers.mesh)
  // The ball glows once the lamps are out.
  const glow = new PointLight(0xffc98a, 0, 7, 1.6)
  const halo = new Mesh(new SphereGeometry(0.27, 20, 14), new MeshBasicMaterial({ color: 0xffb45c, transparent: true, opacity: 0, depthWrite: false }))
  group.add(glow, halo)

  const { rings, hoops } = buildRings(0xf0592b)
  const floor = buildFloor({
    surface: herringbone, key: '#96324fd0', ring: '#e9c46ad8', middle: ['#e9c46ae0', '#96324ff0'], wash: '#ffe6b832', line: '#fff3d8', wear: 0.12, shade: '#2a140c80',
  }, 0.62)
  group.add(sky, buildRoom(), plate.build(0.4), floor, crowd.mesh, buildLadder(1, boards), buildLadder(-1, boards), hoops)

  let murk = 0
  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xffe3b8, intensity: 2.7, direction: new Vector3(-0.42, 0.86, 0.42).normalize() },
      ambient: [0xffeccb, 0x9a6a4c, 1.15], fog: [0x4a3024, 34, 120], environment: 0.7, exposure: 1.04,
    },
    dim: () => 1 - 0.88 * murk,

    update(match, clock, dt) {
      const library = match ? match.venue as Library : null
      murk = library?.murk ?? 0
      const lit = library ? library.left > 0 ? 10 : library.noise * 10 : 0
      meter.forEach((bulb, i) => {
        const on = i < lit - 0.05 && (library!.left <= 0 || Math.sin(clock * 9) > -0.3)
        bulb.material.color.set(on ? i < 5 ? 0x7be08a : i < 8 ? 0xffd05c : 0xff5a3c : 0x3a241b)
        bulb.scale.setScalar(on ? 1.15 : 0.9)
      })
      for (const i of [0, 1]) {
        const at = library?.towers[i]
        towers.update(i, Math.min(dt, 0.1), at ?? { x: i ? 3 : -3, z: i ? 3.6 : -3.6 }, !at || at.left <= 0, at?.way ?? 0)
      }

      glow.intensity = 11 * murk
      halo.material.opacity = 0.4 * murk
      if (!match) return
      glow.position.set(match.ball.x, match.ball.y + 0.7, match.ball.z + 0.2)
      halo.position.set(match.ball.x, match.ball.y, match.ball.z)
    },

    react(cue, _match, { particles, waves, shake }) {
      if (cue.type === 'topple') {
        shake(0.1)
        waves.add(cue.x, cue.z, 1.8, cream)
        particles.burst({ x: cue.x, y: 0.7, z: cue.z }, 26, [0xfff8e6, 0xf2e3c2, 0xffffff], { size: 0.07, up: 2.6, out: 2.6, life: 1.1, weight: 2.5 })
      } else if (cue.type === 'slip') particles.burst({ x: cue.x, y: 0.1, z: cue.z }, 12, [0xfff8e6, 0xf2e3c2], { size: 0.06, up: 2, out: 2, life: 0.7, weight: 3 })
    },
  }
}
