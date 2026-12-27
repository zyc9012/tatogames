import { BoxGeometry, CircleGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, TorusGeometry, Vector3 } from 'three'

import { Assembly } from '../../render/assembly.ts'
import { blob, loft, sweep } from '../../render/sculpt.ts'
import { Surface } from '../../render/surface.ts'
import { halfLength, halfWidth, rimRadius } from '../../simulation/court.ts'
import { boardCount } from '../../simulation/hoops.ts'
import { Random } from '../../simulation/random.ts'
import { addStand, buildLadder, buildRing, type BoardStyle } from '../boards.ts'
import { buildCrowd, row } from '../crowd.ts'
import { bricks, buildFloor, type Painter } from '../floor.ts'
import { ball, box, pole, slab } from '../props.ts'
import { buildSky } from '../sky.ts'
import type { Stage } from '../stage.ts'
import { padSize, type Glasshouse } from './rules.ts'

const cream = 0xfff7ea
const pink = 0xff9fba
const leaf = 0x3f9a5c
const fresh = 0x7cc46a
const deep = 0x246b47
const iron = 0xe9f3ec
const clay = 0xd9784f
const boards: BoardStyle = { face: 0xfffaf2, bracket: 0x246b47, rail: 0xdfeee4, frames: [0x2f8f5b, pink, 0xffc94a], mark: 'dot' }

const bed = 1

// Old patterned tiles: cream and sage with a small diamond where the corners meet.
const tiles: Painter = (ctx, width, height, random) => {
  const size = 64
  for (let row = 0; row * size < height; row++) {
    for (let i = 0; i * size < width; i++) {
      const pale = (row + i) % 2 === 0
      ctx.fillStyle = `hsl(${pale ? 42 : 138} ${pale ? 36 : 24}% ${(pale ? 86 : 71) + random.between(-2.5, 2.5)}%)`
      ctx.fillRect(i * size, row * size, size, size)
    }
  }
  ctx.fillStyle = '#c9765a'
  for (let y = 0; y <= height; y += size) {
    for (let x = 0; x <= width; x += size) {
      ctx.beginPath()
      ctx.moveTo(x, y - 9)
      ctx.lineTo(x + 9, y)
      ctx.lineTo(x, y + 9)
      ctx.lineTo(x - 9, y)
      ctx.fill()
    }
  }
  // Moss in the joints.
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = random.next() < 0.5 ? '#4f8f5626' : '#7fae6a30'
    ctx.beginPath()
    ctx.arc(Math.round(random.next() * width / size) * size + random.between(-7, 7), random.next() * height, random.between(3, 10), 0, Math.PI * 2)
    ctx.fill()
  }
}

// A rosette of long arching leaves, from fern to palm depending on its size.
function fronds(garden: Assembly, random: Random, x: number, y: number, z: number, count: number, long: number, color: number, wide = 0.16, lift = 0.6) {
  garden.at(x, y, z)
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 + random.between(-0.2, 0.2)
    const reach = long * random.between(0.75, 1.1)
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const up = reach * lift * random.between(0.7, 1.2)
    garden.add(sweep([
      [0, 0, 0], [cos * reach * 0.35, up * 0.8, sin * reach * 0.35], [cos * reach * 0.75, up, sin * reach * 0.75], [cos * reach, up * 0.55, sin * reach],
    ], [reach * 0.03, reach * wide, reach * wide * 0.9, 0.006], 0.12, 8, 4), i % 3 ? color : fresh)
  }
}

// A few big paddle leaves on stalks.
function paddles(garden: Assembly, random: Random, x: number, y: number, z: number, tall: number, count: number) {
  garden.at(x, y, z)
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 + random.between(-0.3, 0.3)
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const top = tall * random.between(0.7, 1.05)
    const out = tall * random.between(0.22, 0.42)
    garden.add(sweep([[0, 0, 0], [cos * out * 0.25, top * 0.5, sin * out * 0.25], [cos * out * 0.6, top * 0.85, sin * out * 0.6]], [0.05, 0.04, 0.03], 1, 7, 4), 0x5f9a56)
    garden.add(sweep([
      [cos * out * 0.55, top * 0.8, sin * out * 0.55], [cos * out * 0.9, top * 1.04, sin * out * 0.9], [cos * out * 1.6, top * 1.02, sin * out * 1.6], [cos * out * 2.1, top * 0.7, sin * out * 2.1],
    ], [0.04, tall * 0.13, tall * 0.12, 0.008], 0.1, 10, 5), i % 2 ? leaf : deep)
  }
}

function blossoms(garden: Assembly, random: Random, x: number, y: number, z: number, count: number, spread: number, colors: readonly number[]) {
  garden.at(x, y, z)
  for (let i = 0; i < count; i++) {
    const [dx, dz, up] = [random.between(-spread, spread), random.between(-0.25, 0.25), random.between(0.25, 0.62)]
    garden.add(pole, leaf, { x: dx, y: up / 2, z: dz, w: 0.013, h: up, d: 0.013 })
    const color = colors[i % colors.length]!
    for (let k = 0; k < 5; k++) garden.add(ball, color, { x: dx + Math.cos(k * 1.257) * 0.055, y: up + Math.sin(k * 1.257) * 0.055, z: dz + 0.02, w: 0.045, h: 0.045, d: 0.025 })
    garden.add(ball, 0xffc94a, { x: dx, y: up, z: dz + 0.045, w: 0.03, h: 0.03, d: 0.02 })
  }
}

function pot(garden: Assembly, x: number, y: number, z: number, size: number, color = clay) {
  garden.at(x, y, z, 0, size)
  garden.add(loft([{ y: 0, rx: 0.2 }, { y: 0.34, rx: 0.3 }, { y: 0.36, rx: 0.35 }, { y: 0.46, rx: 0.35 }, { y: 0.47, rx: 0.27 }, { y: 0.4, rx: 0.02 }], 20, 1), color)
}

function buildHouse() {
  const house = new Assembly()
  const random = new Random(88)
  const group = new Group()
  const back = -13.4

  // Iron ribs and arches, with panes so clear that only their glint shows.
  for (let i = 0; i < 9; i++) {
    const x = -18 + i * 4.5
    house.add(pole, iron, { x, y: 4, z: back, w: 0.12, h: 8, d: 0.12 })
    house.add(new TorusGeometry(2.25, 0.07, 8, 26, Math.PI), iron, { x: x + 2.25, y: 6.1, z: back })
    house.add(new TorusGeometry(1.2, 0.045, 8, 22, Math.PI), iron, { x: x + 2.25, y: 6.1, z: back })
    for (const y of [1.6, 3.1, 4.6, 6.1]) house.add(box, iron, { x: x + 2.25, y, z: back, w: 4.5, h: 0.07, d: 0.07 })
    for (const dx of [1.5, 3]) house.add(box, iron, { x: x + dx, y: 3.05, z: back, w: 0.05, h: 6.1, d: 0.05 })
    // Ribs of the roof coming forward over the court.
    house.add(sweep([[x, 7.9, back], [x, 10.6, -10.5], [x, 12, -6], [x, 12.6, -1]], [0.09, 0.09, 0.09, 0.09], 1, 8, 5), iron)
  }
  for (const [y, z] of [[7.95, back], [10.55, -10.5], [12, -6]] as const) house.add(pole, iron, { y, z, w: 0.07, h: 38, d: 0.07, roll: Math.PI / 2 })
  const glass = new Mesh(new PlaneGeometry(40, 8), new Surface({ color: 0xdff6f2, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false }))
  glass.position.set(0, 4, back - 0.05)
  group.add(glass)

  // Beds of soil behind a low brick wall, for the crowd to sit on and the plants to grow in.
  const paint = bricks(16, 42, 58, '#e9dcc6')
  const wall = (span: number, x: number, z: number, yaw: number) => {
    const map = paint.clone()
    map.repeat.set(span / 2.2, bed / 2.2)
    const mesh = new Mesh(new PlaneGeometry(span, bed), new Surface({ map, roughness: 0.9 }))
    mesh.position.set(x, bed / 2, z)
    mesh.rotation.y = yaw
    mesh.receiveShadow = true
    group.add(mesh)
  }
  wall(halfLength * 2, 0, -halfWidth, 0)
  wall(halfWidth * 2, -halfLength, 0, Math.PI / 2)
  wall(halfWidth * 2, halfLength, 0, -Math.PI / 2)
  house.at()
  for (let x = -halfLength + 0.55; x < halfLength; x += 1.1) house.add(slab, cream, { x, y: bed + 0.05, z: -halfWidth - 0.28, w: 1.08, h: 0.16, d: 0.66 })
  for (const end of [-1, 1]) for (let z = -halfWidth + 0.5; z < halfWidth; z++) house.add(slab, cream, { x: end * (halfLength + 0.26), y: bed + 0.05, z, w: 0.64, h: 0.16, d: 0.98 })
  house.add(box, 0x5a3f33, { y: bed / 2 - 0.05, z: -9.9, w: 40, h: bed, d: 7 })
  for (const end of [-1, 1]) {
    house.add(box, 0x5a3f33, { x: end * 15.6, y: bed / 2 - 0.05, z: -0.3, w: 8.4, h: bed, d: 12.2 })
    house.add(box, 0xc26a4a, { x: end * (halfLength + 0.24), y: bed / 2, z: halfWidth + 0.02, w: 0.46, h: bed, d: 0.04 })
  }
  for (let x = -9.4; x < 11; x += 3.1) house.add(slab, 0xb9845a, { x, y: bed + 0.36, z: -8.3, w: 2.5, h: 0.09, d: 0.42 }).add(slab, 0x8a5f3f, { x, y: bed + 0.17, z: -8.3, w: 1.8, h: 0.32, d: 0.1 })

  // The planting, lowest at the front.
  for (let i = 0; i < 15; i++) fronds(house, random, -14 + i * 2 + random.between(-0.4, 0.4), bed, -9.6 + random.between(-0.4, 0.3), 9, random.between(0.7, 1.1), leaf, 0.1, 0.75)
  for (let i = 0; i < 9; i++) paddles(house, random, -13.6 + i * 3.4 + random.between(-0.5, 0.5), bed, -11 + random.between(-0.6, 0.4), random.between(2.4, 3.8), 6)
  for (let i = 0; i < 8; i++) blossoms(house, random, -12.4 + i * 3.5, bed + 0.05, -9.1, 7, 0.9, [[pink, cream], [0xffc94a, 0xff8a5c], [0xb79af0, pink]][i % 3]!)
  for (const [x, z, tall] of [[-11.6, -12.2, 5.2], [-3.4, -12.4, 6], [5.2, -12.3, 5.5], [13, -12, 5.8]] as const) {
    house.at()
    house.add(sweep([[x, bed, z], [x + 0.15, tall * 0.5, z], [x + 0.05, tall, z]], [0.2, 0.15, 0.13], 1, 10, 6), 0x9a7650)
    fronds(house, random, x + 0.05, tall, z, 12, 2, leaf, 0.09, 0.32)
  }
  for (const end of [-1, 1]) {
    for (const [dx, dz, tall] of [[2.4, -3.6, 2.8], [3.6, 0.8, 3.2], [2.6, 4, 2.2]] as const) paddles(house, random, end * (halfLength + dx), bed, dz, tall, 6)
    for (const dz of [-4.8, -2, 1.9, 4.9]) fronds(house, random, end * (halfLength + 1.3), bed, dz, 8, 0.75, fresh, 0.11, 0.7)
    blossoms(house, random, end * (halfLength + 1.5), bed, 3.2, 6, 0.5, [pink, cream])
  }

  // Baskets hanging along the back, trailing.
  for (let i = 0; i < 6; i++) {
    const x = -11.25 + i * 4.5
    house.at(x, 5.4, -8.6)
    house.add(pole, 0xb9c9bd, { y: 2.4, w: 0.012, h: 4.4, d: 0.012 }).add(loft([{ y: -0.32, rx: 0.02 }, { y: -0.24, rx: 0.2 }, { y: 0, rx: 0.36 }, { y: 0.02, rx: 0.3 }], 18, 2), 0x9a6a42)
    house.add(blob(0.42, 0.24, 0.42, 14, 18), fresh, { y: 0.08 })
    for (let k = 0; k < 7; k++) {
      const [sin, cos] = [Math.sin(k * 0.9), Math.cos(k * 0.9)]
      house.add(sweep([[cos * 0.3, 0.05, sin * 0.3], [cos * 0.44, -0.2, sin * 0.44], [cos * 0.42, -0.6 - k % 3 * 0.16, sin * 0.42]], [0.03, 0.035, 0.01], 0.5, 6, 4), k % 2 ? leaf : fresh)
      house.add(ball, k % 2 ? pink : cream, { x: cos * 0.4, y: 0.14, z: sin * 0.4, w: 0.07, h: 0.07, d: 0.07 })
    }
  }

  // The near side: gravel, pots, a watering can and a tray of seedlings.
  house.at()
  house.add(box, 0xd9ccb2, { y: -0.1, z: 12.4, w: 60, h: 0.2, d: 12.2 })
  for (let x = -halfLength + 0.55; x < halfLength; x += 1.1) house.add(slab, cream, { x, y: 0.04, z: halfWidth + 0.24, w: 1.08, h: 0.22, d: 0.44 })
  for (const [x, z, size, big] of [[-8.6, 7.6, 1.2, true], [-7.7, 7.3, 0.8, false], [7.9, 7.6, 1.15, true], [8.8, 7.3, 0.85, false], [0.2, 7.5, 0.9, false]] as const) {
    pot(house, x, 0, z, size, big ? clay : 0x7fb8c4)
    if (big) paddles(house, random, x, 0.45, z, 1.1, 5)
    else fronds(house, random, x, 0.34, z, 9, 0.5, leaf, 0.14, 0.7)
  }
  house.at(-3.4, 0, 7.4, 0.5)
  house.add(loft([{ y: 0, rx: 0.24 }, { y: 0.34, rx: 0.24 }, { y: 0.42, rx: 0.16 }], 20, 1), pink).add(sweep([[0.22, 0.12, 0], [0.5, 0.34, 0], [0.66, 0.52, 0]], [0.05, 0.04, 0.06], 1, 8, 4), pink).add(new TorusGeometry(0.18, 0.025, 6, 18), 0xd97a94, { x: -0.24, y: 0.28 })
  house.at(3.8, 0, 7.4, -0.12)
  house.add(slab, 0xb9845a, { y: 0.07, w: 1.5, h: 0.14, d: 0.6 })
  for (let i = 0; i < 12; i++) house.add(ball, i % 3 ? fresh : leaf, { x: -0.58 + i % 6 * 0.23, y: 0.19, z: i < 6 ? -0.13 : 0.14, w: 0.07, h: 0.1, d: 0.07 })
  for (const end of [1, -1] as const) addStand(house, end, 0xcfe3d6, 12, 5.3)

  group.add(house.build(0.85))
  return group
}

// Stems wound round a rim, with leaves that spread to cover the hole.
function buildVine() {
  const vine = new Assembly()
  const lid = new Assembly()
  for (let i = 0; i < 3; i++) {
    vine.add(sweep(Array.from({ length: 13 }, (_, k) => {
      const angle = k / 12 * Math.PI * 2 + i * 2.1
      return [Math.cos(angle) * (rimRadius + Math.sin(k * 1.9 + i) * 0.05), Math.cos(k * 1.9 + i) * 0.05, Math.sin(angle) * (rimRadius + Math.sin(k * 1.9 + i) * 0.05)] as const
    }), [0.022, 0.026, 0.022], 1, 6, 4), i % 2 ? leaf : deep)
  }
  for (let i = 0; i < 16; i++) {
    const angle = i * 2.39996
    const out = i < 9 ? rimRadius + 0.05 : 0.16
    const place = { x: Math.cos(angle) * out, y: 0.05 + (i % 3) * 0.025, z: Math.sin(angle) * out, yaw: -angle, roll: 0.25, w: 0.15, h: 0.022, d: 0.1 }
    ;(i < 9 ? vine : lid).add(ball, i % 2 ? leaf : fresh, place)
  }
  for (let i = 0; i < 4; i++) lid.add(ball, pink, { x: Math.cos(i * 1.7) * 0.17, y: 0.12, z: Math.sin(i * 1.7) * 0.17, w: 0.05, h: 0.05, d: 0.05 })
  const group = new Group()
  group.add(vine.build(0.8), lid.build(0.8))
  return group
}

// A leaf big enough to stand on, with a flower at its edge.
function buildPad() {
  const pad = new Assembly()
  pad.add(new CircleGeometry(padSize, 40, 0.18, Math.PI * 2 - 0.36), leaf, { y: 0.03, pitch: -Math.PI / 2 })
  pad.add(new TorusGeometry(padSize, 0.05, 8, 44, Math.PI * 2 - 0.36), fresh, { y: 0.05, pitch: -Math.PI / 2, yaw: 0.18 })
  for (let i = 0; i < 9; i++) {
    const angle = 0.4 + i * 0.68
    pad.add(new BoxGeometry(padSize * 0.82, 0.012, 0.028), fresh, { x: Math.cos(angle) * padSize * 0.44, y: 0.038, z: Math.sin(angle) * padSize * 0.44, yaw: -angle })
  }
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 7; i++) {
      const angle = i * 0.898 + ring * 0.45
      pad.add(ball, ring ? cream : pink, { x: padSize * 0.82 + Math.cos(angle) * (0.13 - ring * 0.05), y: 0.12 + ring * 0.07, z: -0.12 + Math.sin(angle) * (0.13 - ring * 0.05), yaw: -angle, roll: 0.7, w: 0.11, h: 0.03, d: 0.055 })
    }
  }
  pad.add(ball, 0xffc94a, { x: padSize * 0.82, y: 0.2, z: -0.12, w: 0.05, h: 0.04, d: 0.05 })
  return pad.build(0.6)
}

// The Glasshouse: a botanical garden just after watering, with the sun coming through.
export function build(): Stage {
  const group = new Group()
  const sky = buildSky({
    zenith: 0x7fc4e6, upper: 0xa9dcee, lower: 0xdcf3ec, horizon: 0xfff8df, ground: 0xb7cfa6, clouds: [0xffffff, 0xdcebea, 0.4],
    lights: [{ at: new Vector3(-0.5, 0.75, 0.4), color: 0xfff2c4, focus: 60 }],
  })
  const random = new Random(41)
  const crowd = buildCrowd([
    ...row(random, -10.7, 11, bed + 0.13, -6.24, undefined, [0.46, 0.8]),
    ...row(random, -10.2, 11, bed + 0.43, -8.25, undefined, [0.66, 1.2]),
  ], [0x2f8f5b, pink, 0xffc94a, cream, 0x7fb8c4, 0xb79af0, clay])

  const rings = Array.from({ length: boardCount * 2 }, () => buildRing())
  const vines = rings.map(ring => {
    const vine = buildVine()
    vine.visible = false
    ring.group.add(vine)
    return vine
  })
  const pads = [0, 1].map(i => {
    const mesh = buildPad()
    // A ring breathes around a pad that is ready to use.
    const halo = new Mesh(new RingGeometry(padSize + 0.1, padSize + 0.17, 44).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xfff0a8, transparent: true, depthWrite: false }))
    halo.position.y = 0.02
    mesh.position.set(i ? -6.1 : 6.1, 0, i ? -2.9 : 2.9)
    mesh.rotation.y = i * 2.4 + 0.6
    halo.position.x = mesh.position.x
    halo.position.z = mesh.position.z
    group.add(mesh, halo)
    return { mesh, halo, open: 1 }
  })

  const floor = buildFloor({
    surface: tiles, key: '#2f8f5bcc', ring: '#ff9fbad4', middle: ['#ff9fbae0', '#2f8f5bf0'], wash: '#8fd0a040', line: '#1f6b44', wear: 0.16, shade: '#2c4a3050',
  }, 0.55)
  group.add(sky, buildHouse(), floor, crowd.mesh, buildLadder(1, boards), buildLadder(-1, boards), ...rings.map(ring => ring.group))

  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xfff3d2, intensity: 3.2, direction: new Vector3(-0.5, 0.78, 0.38).normalize() },
      ambient: [0xe6fbf0, 0x9ab98a, 1.05], fog: [0xe0f3e8, 34, 130], environment: 0.62, exposure: 0.98,
    },

    update(match, clock, dt, { particles }) {
      const house = match ? match.venue as Glasshouse : null
      vines.forEach((vine, i) => {
        const grown = match?.hoops[i]?.vine ?? 0
        vine.visible = grown > 0.02
        vine.scale.set(0.7 + 0.3 * Math.min(1, grown * 1.6), 1, 0.7 + 0.3 * Math.min(1, grown * 1.6))
        // The middle fills in last.
        vine.children[1]!.scale.setScalar(Math.max(0.001, (grown - 0.45) / 0.55))
      })

      pads.forEach((pad, i) => {
        const ready = !house || house.pads[i]!.left <= 0
        pad.open += ((ready ? 1 : 0.42) - pad.open) * (1 - Math.exp(-7 * dt))
        pad.mesh.scale.set(pad.open, 1 + (1 - pad.open) * 5, pad.open)
        pad.halo.visible = ready
        const beat = clock * 0.9 % 1
        pad.halo.scale.setScalar(1 + beat * 0.16)
        pad.halo.position.x = pad.mesh.position.x
        pad.halo.material.opacity = 0.85 * (1 - beat)
      })

      // Pollen drifting in the light.
      if (dt > 0 && Math.random() < dt * 3) particles.burst({ x: random.between(-11, 11), y: random.between(1.5, 4.5), z: random.between(-6, 3) }, 1, [0xfff3b8, 0xffffff], { size: 0.028, up: 0.15, out: 0.25, life: 3, weight: 0.05 })
    },

    react(cue, _match, { particles, cheer }) {
      if (cue.type !== 'torn') return
      particles.burst(cue, 22, [leaf, fresh, deep, pink], { size: 0.075, up: 2.2, out: 2.4, life: 0.9, weight: 5 })
      cheer(0.5)
    },
  }
}
