import { ConeGeometry, DoubleSide, Group, Mesh, PlaneGeometry, TorusGeometry, Vector3 } from 'three'

import { Assembly } from '../../render/assembly.ts'
import { loft, sweep } from '../../render/sculpt.ts'
import { Surface } from '../../render/surface.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { Random } from '../../simulation/random.ts'
import { addStand, buildLadder, buildRings, type BoardStyle } from '../boards.ts'
import { buildCrowd, row } from '../crowd.ts'
import { bricks, buildFloor, type Painter } from '../floor.ts'
import { ball, box, pole, slab } from '../props.ts'
import { buildSky } from '../sky.ts'
import type { Stage } from '../stage.ts'
import { sheetSize, type Roof } from './rules.ts'

const cream = 0xfff6e4
const brick = 0xc26a4a
const tile = 0xd97b52
const slate = 0x6d7f95
const steel = 0xb9c4cf
const blue = 0x3f97d4
const red = 0xf0625a
const boards: BoardStyle = { face: 0xfffaf0, bracket: 0x35607f, rail: 0xc9d6e0, frames: [red, 0xffc94a, blue], mark: 'bar' }

// Height of the wall around the roof, and of the terrace behind it.
const parapet = 0.95
const terrace = 1.15

// Big concrete slabs with tar in the joints and a few that have been replaced.
const slabs: Painter = (ctx, width, height, random) => {
  const size = 128
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const newer = random.next() < 0.08
      ctx.fillStyle = `hsl(${newer ? 34 : 40} ${newer ? 24 : 14}% ${(newer ? 80 : 73) + random.between(-3, 3)}%)`
      ctx.fillRect(x, y, size, size)
      for (let k = 0; k < 26; k++) {
        ctx.fillStyle = random.next() < 0.5 ? '#ffffff2e' : '#6b5d4c26'
        ctx.fillRect(x + random.next() * size, y + random.next() * size, random.between(1.5, 4), random.between(1.5, 4))
      }
    }
  }
  ctx.strokeStyle = '#5f5a5599'
  ctx.lineWidth = 4
  for (let x = 0; x <= width; x += size) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke() }
  for (let y = 0; y <= height; y += size) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke() }
}

// Cloth that ripples along its hem. Every vertex keeps its place and is pushed by the wind.
function cloth(width: number, height: number, color: number, stripe?: number, opacity = 1) {
  // Points in each row.
  const across = 15
  const geometry = new PlaneGeometry(width, height, across - 1, 8).translate(0, -height / 2, 0)
  const rest = Float32Array.from(geometry.getAttribute('position').array)
  const material = new Surface({ color, roughness: 0.95, side: DoubleSide, transparent: opacity < 1, opacity })
  const mesh = new Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  if (stripe !== undefined) {
    const band = new Mesh(new PlaneGeometry(width, height * 0.14, across - 1, 1).translate(0, -height * 0.84, 0.012), new Surface({ color: stripe, roughness: 0.95, side: DoubleSide }))
    const bandRest = Float32Array.from(band.geometry.getAttribute('position').array)
    mesh.add(band)
    mesh.userData.band = { band, bandRest }
  }

  // `push` leans the cloth along its normal, and `flutter` is how wild the ripples are.
  const update = (clock: number, push: number, flutter: number) => {
    const shape = (target: Mesh, base: Float32Array, lift: number) => {
      const position = target.geometry.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        const [x, y] = [base[i * 3]!, base[i * 3 + 1]!]
        const hang = -y / height
        const wave = Math.sin(x * 2.6 + clock * (3 + 9 * flutter)) * 0.5 + Math.sin(x * 4.3 - y * 3 - clock * (2.2 + 11 * flutter)) * 0.5
        position.setZ(i, lift + hang * hang * push + hang * wave * (0.035 + 0.13 * flutter))
        position.setY(i, y + hang * hang * Math.abs(push) * 0.35)
      }
      position.needsUpdate = true

      // Each point faces across the lines to its neighbours, which is much quicker to work out
      // than going through every triangle.
      const { array } = position
      const normal = target.geometry.getAttribute('normal')
      const last = position.count / across - 1
      for (let i = 0; i < position.count; i++) {
        const [row, column] = [Math.floor(i / across), i % across]
        const [left, right] = [i - (column > 0 ? 1 : 0), i + (column < across - 1 ? 1 : 0)]
        const [above, below] = [i - (row > 0 ? across : 0), i + (row < last ? across : 0)]
        const [ax, ay, az] = [array[right * 3]! - array[left * 3]!, array[right * 3 + 1]! - array[left * 3 + 1]!, array[right * 3 + 2]! - array[left * 3 + 2]!]
        const [by, bz] = [array[above * 3 + 1]! - array[below * 3 + 1]!, array[above * 3 + 2]! - array[below * 3 + 2]!]
        const [x, y, z] = [ay * bz - az * by, -ax * bz, ax * by]
        const long = Math.hypot(x, y, z)
        normal.setXYZ(i, x / long, y / long, z / long)
      }
      normal.needsUpdate = true
    }
    shape(mesh, rest, 0)
    if (mesh.userData.band) shape(mesh.userData.band.band, mesh.userData.band.bandRest, 0.012)
  }
  return { mesh, update }
}

function chimney(town: Assembly, x: number, y: number, z: number, tall: number, pots: number) {
  town.at(x, y, z)
  town.add(box, brick, { y: tall / 2, w: 0.5 + pots * 0.42, h: tall, d: 0.7 })
  town.add(slab, cream, { y: tall + 0.06, w: 0.66 + pots * 0.42, h: 0.16, d: 0.86 })
  for (let i = 0; i < pots; i++) {
    town.add(loft([{ y: 0, rx: 0.15 }, { y: 0.4, rx: 0.12 }, { y: 0.44, rx: 0.16 }, { y: 0.52, rx: 0.15 }, { y: 0.53, rx: 0.02 }], 14, 1), tile, { x: (i - (pots - 1) / 2) * 0.42, y: tall + 0.12 })
  }
}

// A pitched roof with its ridge along x and rows of tiles.
function pitched(town: Assembly, x: number, y: number, z: number, wide: number, deep: number, rise: number, color: number, wall: number) {
  town.at(x, y, z)
  town.add(box, wall, { y: -3, w: wide, h: 6, d: deep })
  const slope = Math.atan2(rise, deep / 2)
  const long = Math.hypot(rise, deep / 2)
  for (const side of [-1, 1]) {
    town.add(box, color, { y: rise / 2, z: side * deep / 4, w: wide + 0.3, h: 0.12, d: long + 0.24, pitch: side * slope })
    for (let i = 1; i < 6; i++) town.add(box, 0xb85f3c, { y: rise * (1 - i / 6) + 0.075, z: side * deep / 2 * i / 6, w: wide + 0.3, h: 0.05, d: 0.07, pitch: side * slope })
  }
  town.add(pole, 0xb85f3c, { y: rise + 0.05, w: 0.1, h: wide + 0.34, d: 0.1, roll: Math.PI / 2 })
  // Gable ends.
  for (const side of [-1, 1]) town.add(loft([{ y: 0, rx: 0.02, rz: deep / 2, square: 9 }, { y: rise, rx: 0.02, rz: 0.03, square: 9 }], 8, 1), wall, { x: side * (wide / 2 - 0.02) })
}

function buildTown() {
  const town = new Assembly()
  const random = new Random(52)

  // The terrace next door, where people sit with their feet over the edge.
  town.at()
  town.add(box, 0xdcc9a8, { y: terrace / 2 - 2, z: -11.2, w: 46, h: terrace + 4, d: 9 })
  for (let x = -22; x < 22; x += 1.1) town.add(slab, random.next() < 0.5 ? 0xf0dfc0 : 0xe6d3b1, { x, y: terrace - 0.02, z: -6.98, w: 1.06, h: 0.2, d: 0.62 })
  for (let x = -9.6; x < 11; x += 3.2) town.add(slab, 0xb9794a, { x, y: terrace + 0.36, z: -8.5, w: 2.7, h: 0.09, d: 0.42 }).add(slab, 0x8a5733, { x, y: terrace + 0.17, z: -8.5, w: 2, h: 0.32, d: 0.1 })

  // Stairheads, a water tank and a pigeon loft up on the terrace.
  town.at(-8.2, terrace, -12.4)
  town.add(box, 0xe9826a, { y: 1.25, w: 3, h: 2.5, d: 2.4 }).add(slab, cream, { y: 2.56, w: 3.3, h: 0.16, d: 2.7 })
  town.add(slab, 0x3f7f8c, { x: 0.3, y: 1, z: 1.23, w: 0.95, h: 2, d: 0.08 }).add(ball, 0xffc94a, { x: 0.62, y: 1, z: 1.3, w: 0.05, h: 0.05, d: 0.05 })
  town.at(7.4, terrace, -13)
  for (const [px, pz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]] as const) town.add(pole, 0x7a5136, { x: px, y: 0.8, z: pz, w: 0.08, h: 1.6, d: 0.08 })
  town.add(pole, 0xb98a5a, { y: 2.55, w: 1.3, h: 1.9, d: 1.3 }).add(new ConeGeometry(1.5, 0.95, 20), slate, { y: 3.95 })
  for (const y of [1.95, 2.55, 3.15]) town.add(new TorusGeometry(1.31, 0.035, 6, 30), 0x57412f, { y, pitch: Math.PI / 2 })
  town.at(1.1, terrace, -13)
  town.add(box, 0x7fb3a0, { y: 1.35, w: 2.6, h: 1.3, d: 1.2 }).add(slab, cream, { y: 2.06, w: 2.9, h: 0.12, d: 1.5, pitch: 0.1 })
  for (const px of [-1.1, 1.1]) town.add(pole, 0x7a5136, { x: px, y: 0.35, w: 0.06, h: 0.7, d: 0.06 })
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) town.add(slab, 0x2f4d4a, { x: -0.9 + i * 0.6, y: 1.1 + k * 0.5, z: 0.6, w: 0.34, h: 0.34, d: 0.05 })
  for (const [px, py, pz] of [[-0.8, 2.2, 0.3], [0.4, 2.2, 0.5], [0.9, 2.2, 0.2], [-3.4, 0.06, 1.6], [-3, 0.06, 1.9], [4.6, 0.06, 2]] as const) {
    town.add(ball, 0x9aa7b8, { x: px, y: py + 0.12, z: pz, w: 0.09, h: 0.09, d: 0.15 }).add(ball, 0x74839a, { x: px, y: py + 0.24, z: pz + 0.1, w: 0.055, h: 0.06, d: 0.055 })
  }

  // Aerials.
  for (const [x, tall, seed] of [[-4.4, 3.4, 0], [4.4, 2.9, 1], [11.6, 3.6, 0]] as const) {
    town.at(x, terrace, -11.4, seed * 0.5)
    town.add(pole, steel, { y: tall / 2, w: 0.03, h: tall, d: 0.03 })
    for (let i = 0; i < 4; i++) town.add(pole, steel, { y: tall - i * 0.22, w: 0.016, h: 1.1 - i * 0.2, d: 0.016, roll: Math.PI / 2 })
  }

  // Roofs stepping down towards the sea.
  for (const [x, y, z, wide, deep, rise, wall] of [
    [-13.5, 2.2, -18, 9, 6, 2.2, 0xf2c9a0], [-3.2, 1.2, -19.5, 9, 6, 2.4, 0xe7a58c], [7.6, 1.9, -18.6, 9.4, 6, 2, 0xf4ddb8], [18.4, 1, -19, 9, 6, 2.5, 0xe0b394],
    [-20, 0.2, -27, 11, 7, 2.6, 0xe7a58c], [-7, 0.4, -28, 11, 7, 2.4, 0xf4ddb8], [6, 0, -27.5, 11, 7, 2.6, 0xf2c9a0], [19, 0.2, -28, 11, 7, 2.4, 0xe7a58c],
  ] as const) pitched(town, x, y, z, wide, deep, rise, random.next() < 0.5 ? tile : 0xce6f49, wall)
  chimney(town, -15.5, 3, -16.6, 2.2, 3)
  chimney(town, -5.6, 2, -18, 2.4, 2)
  chimney(town, 10.4, 2.6, -17.2, 2.1, 3)
  chimney(town, 16, 1.4, -18, 2.6, 2)
  town.at()
  town.add(ball, 0x7fb08a, { x: -40, y: -6, z: -82, w: 46, h: 19, d: 16 }).add(ball, 0x93bd97, { x: 44, y: -6, z: -78, w: 40, h: 15, d: 15 })
  // A strip of sea with the sun on it.
  town.add(box, 0x4fa9d6, { y: -3.4, z: -95, w: 300, h: 0.4, d: 110 })
  return town.build(0.9)
}

function buildEdge() {
  const edge = new Assembly()
  const wall = new Group()
  const paint = bricks(14, 48, 52, '#e4d2bb')
  const face = (span: number, x: number, z: number, yaw: number) => {
    const map = paint.clone()
    map.repeat.set(span / 2.4, parapet / 2.4)
    const mesh = new Mesh(new PlaneGeometry(span, parapet), new Surface({ map, roughness: 0.9 }))
    mesh.position.set(x, parapet / 2, z)
    mesh.rotation.y = yaw
    mesh.receiveShadow = true
    wall.add(mesh)
  }
  face(halfLength * 2, 0, -halfWidth, 0)
  face(halfWidth * 2, -halfLength, 0, Math.PI / 2)
  face(halfWidth * 2, halfLength, 0, -Math.PI / 2)
  for (let x = -halfLength + 0.55; x < halfLength; x += 1.1) {
    edge.add(slab, cream, { x, y: parapet + 0.05, z: -halfWidth - 0.24, w: 1.08, h: 0.16, d: 0.62 })
    edge.add(slab, cream, { x, y: 0.04, z: halfWidth + 0.24, w: 1.08, h: 0.24, d: 0.46 })
  }
  for (const end of [-1, 1]) {
    for (let z = -halfWidth + 0.5; z < halfWidth; z++) edge.add(slab, cream, { x: end * (halfLength + 0.24), y: parapet + 0.05, z, w: 0.62, h: 0.16, d: 0.98 })
    edge.add(box, brick, { x: end * (halfLength + 0.24), y: parapet / 2, z: halfWidth + 0.02, w: 0.46, h: parapet, d: 0.04 })
    // The neighbouring roofs on either side.
    edge.add(box, 0xd9c6a6, { x: end * 18.6, y: -0.9, w: 14.2, h: 2, d: 13 })
    edge.add(box, brick, { x: end * 16.8, y: 1.1, z: -2.6, w: 2.2, h: 2.4, d: 1.6 }).add(slab, cream, { x: end * 16.8, y: 2.36, z: -2.6, w: 2.5, h: 0.16, d: 1.9 })
  }

  // Things left on the near side: a basket, pegs, a watering can and pots of herbs.
  edge.add(box, 0xcbb897, { y: -0.1, z: 12.4, w: 60, h: 0.2, d: 12 })
  edge.at(-4.6, 0, 7.4)
  edge.add(loft([{ y: 0, rx: 0.34, rz: 0.26 }, { y: 0.32, rx: 0.46, rz: 0.34 }, { y: 0.36, rx: 0.48, rz: 0.36 }], 22, 2), 0xd9a861)
  for (const [x, z, color] of [[-0.14, 0.05, cream], [0.16, -0.04, blue], [0, 0.12, red]] as const) edge.add(ball, color, { x, y: 0.36, z, w: 0.24, h: 0.13, d: 0.19 })
  for (let i = 0; i < 7; i++) edge.add(slab, i % 2 ? 0xe9b978 : red, { x: 0.8 + (i % 3) * 0.16, y: 0.02, z: -0.1 + i * 0.07, w: 0.16, h: 0.03, d: 0.035, yaw: i * 1.1 })
  edge.at(3.1, 0, 7.5, 0.5)
  edge.add(loft([{ y: 0, rx: 0.2 }, { y: 0.3, rx: 0.2 }, { y: 0.36, rx: 0.13 }], 18, 1), 0x4f9f9a).add(sweep([[0.18, 0.12, 0], [0.42, 0.3, 0], [0.55, 0.44, 0]], [0.045, 0.035, 0.05], 1, 8, 4), 0x4f9f9a).add(new TorusGeometry(0.15, 0.022, 6, 16), 0x3c7f7b, { x: -0.2, y: 0.24 })
  for (const [x, z, leaf] of [[6.3, 7.3, 0x5a9e5b], [7, 7.6, 0x7cb86a], [-8.6, 7.4, 0x5a9e5b], [-9.3, 7.7, 0x7cb86a]] as const) {
    edge.at(x, 0, z)
    edge.add(loft([{ y: 0, rx: 0.17 }, { y: 0.28, rx: 0.24 }, { y: 0.33, rx: 0.26 }, { y: 0.34, rx: 0.2 }], 16, 1), tile)
    for (let i = 0; i < 7; i++) edge.add(ball, leaf, { x: Math.cos(i * 2.4) * 0.13, y: 0.44 + i % 3 * 0.09, z: Math.sin(i * 2.4) * 0.13, w: 0.13, h: 0.11, d: 0.13 })
  }
  for (const end of [1, -1] as const) addStand(edge, end, slate, 11.95, 5.2)

  // Posts and wheels for the two lines the sheets run along.
  edge.at()
  for (const x of [-3.5, 3.5]) {
    for (const z of [-halfWidth - 0.24, halfWidth + 0.24]) {
      // Slim on the near side, where a thick post would hide whoever is behind it.
      edge.add(pole, z > 0 ? steel : 0x7a5136, { x, y: 1.35, z, w: z > 0 ? 0.028 : 0.07, h: 2.7, d: z > 0 ? 0.028 : 0.07 }).add(new TorusGeometry(0.12, 0.035, 8, 18), steel, { x, y: 2.46, z, yaw: Math.PI / 2 })
    }
    for (const y of [2.36, 2.58]) edge.add(pole, 0xf4efe4, { x, y, w: 0.011, h: halfWidth * 2 + 0.5, d: 0.011, pitch: Math.PI / 2 })
  }
  const group = new Group()
  group.add(wall, edge.build(0.85))
  return group
}

// Washday Roof: a flat roof at noon, with the whole street's laundry out.
export function build(): Stage {
  const group = new Group()
  const sky = buildSky({
    zenith: 0x2f7fd0, upper: 0x63b0ec, lower: 0xb9def5, horizon: 0xeaf4f6, ground: 0xc9b190, clouds: [0xffffff, 0xc5d9ea, 0.62],
    lights: [{ at: new Vector3(-0.4, 0.8, 0.4), color: 0xfff0c8, focus: 90 }],
  })
  const random = new Random(9)
  const crowd = buildCrowd([
    ...row(random, -10.7, 11, terrace + 0.1, -6.95, x => Math.abs(Math.abs(x) - 3.5) < 0.4, [0.45, 0.76]),
    ...row(random, -10.2, 11, terrace + 0.43, -8.45, undefined, [0.62, 1.15]),
  ], [red, blue, 0xffc94a, cream, 0x5a9e5b, 0xe9826a, 0x8b7fd6])

  // Washing in the background, to show the wind from anywhere on the court.
  const lines = new Assembly()
  const washing = [0xffffff, 0xf4a6a0, 0x8fc7ee, 0xffdf8a, 0xffffff, 0xa9d8b0, 0xffffff, 0xd7b8ef].flatMap((color, i) => {
    const wide = 0.9 + i % 3 * 0.35
    const piece = cloth(wide, 0.95 + i % 2 * 0.4, color, i % 4 === 1 ? 0xffffff : undefined)
    piece.mesh.position.set(-10.2 + i * 2.85, terrace + 3.35, -10.1 - i % 2 * 0.02)
    group.add(piece.mesh)
    return [piece]
  })
  for (const x of [-12, -4.2, 4.2, 12]) lines.add(pole, 0x7a5136, { x, y: terrace + 1.75, z: -10.1, w: 0.06, h: 3.5, d: 0.06 })
  lines.add(pole, 0xf4efe4, { y: terrace + 3.37, z: -10.1, w: 0.012, h: 24, d: 0.012, roll: Math.PI / 2 })

  const sheets = [[0xffffff, blue], [0xffe9ec, red]].map(([color, stripe]) => {
    const piece = cloth(sheetSize.half * 2, sheetSize.top - sheetSize.bottom, color!, stripe, 0.8)
    piece.mesh.rotation.y = Math.PI / 2
    group.add(piece.mesh)
    return piece
  })

  const { rings, hoops } = buildRings()
  const floor = buildFloor({
    surface: slabs, key: '#f0625ad9', ring: '#ffc94ae0', middle: ['#3f97d4e0', '#fffaf0f0'], wash: '#8fc7ee42', line: '#ffffff', wear: 0.24, shade: '#5a463050',
  }, 0.9)
  group.add(sky, buildTown(), buildEdge(), lines.build(0.9), floor, crowd.mesh, buildLadder(1, boards), buildLadder(-1, boards), hoops)

  let stirred = 0
  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xfff1d6, intensity: 3.5, direction: new Vector3(-0.42, 0.8, 0.42).normalize() },
      ambient: [0xdcefff, 0xd6b894, 0.95], fog: [0xcfe6f2, 45, 180], environment: 0.62, exposure: 0.98,
    },

    update(match, clock, dt, { particles }) {
      const roof = match ? match.venue as Roof : null
      const force = roof?.force ?? 0
      const flutter = Math.max(force, roof?.state === 'stirring' ? 0.45 : 0.08)
      stirred += (flutter - stirred) * (1 - Math.exp(-4 * dt))

      // Background washing hangs across the view and the sheets along it, so each shows one part of the wind.
      const [x, z] = roof ? [roof.way.x, roof.way.z] : [0.3, 0.2]
      washing.forEach((piece, i) => {
        piece.update(clock + i * 1.7, z * force * 0.9 + 0.1 * stirred, stirred)
        piece.mesh.rotation.z = x * force * 0.5
      })
      sheets.forEach((piece, i) => {
        const sheet = roof?.sheets[i]
        piece.mesh.position.set(sheet?.x ?? (i ? 3.5 : -3.5), sheetSize.top, sheet?.z ?? (i ? -4.4 : -4.2))
        piece.update(clock + i * 2.3, x * force * 1.1, stirred * 0.8)
      })

      if (roof && dt > 0 && force > 0.35 && Math.random() < dt * 26 * force) {
        // Specks of lint streaming past.
        particles.burst({ x: random.between(-11, 11) - x * 3, y: random.between(0.5, 3.6), z: random.between(-6, 6) - z * 3 }, 1, [0xffffff, 0xf2f7fb], { size: 0.035, up: 0, out: 9, life: 0.7, weight: 0 })
      }
    },

    react(cue, _match, { particles }) {
      if (cue.type === 'flap') particles.burst(cue, 8, [0xffffff, 0xe8f1f8], { size: 0.05, up: 0.8, out: 1.4, life: 0.5, weight: 2 })
    },
  }
}
