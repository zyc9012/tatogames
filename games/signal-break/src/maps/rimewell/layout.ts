import type { Site } from '../../simulation/device.ts'
import type { Start } from '../../simulation/player.ts'
import {
  board, carve, ladder, made, turned, type Box, type Material, type Outline, type Point, type Solid, type Surface,
} from '../geometry.ts'
import { bodyOf } from './bodies.ts'
import { blocks, rocks } from './buildings.ts'
import {
  above, below, crust, duct, gallery, head, landing, mx, mz, pit, plot, ring, roof, scale, shaft, terrace, tunnel, vat, yard,
} from './plan.ts'

export function spot(x: number, z: number, y: number): Point {
  return { x: mx(x), y, z: mz(z) }
}

export const starts: Record<'attacker' | 'defender', Start> = {
  attacker: { ...spot(172, 414, yard), yaw: Math.PI / 2 },
  defender: { ...spot(622, 352, terrace), yaw: -Math.PI / 2 },
}

const outline = (...points: [number, number][]): Outline => points.map(([x, z]) => [mx(x), mz(z)])
export const courts: Record<Site, Outline> = {
  a: outline([423, 364], [463, 364], [463, 410], [423, 410]),
  b: outline([412, 385], [425, 385], [443, 398], [464, 398], [464, 412], [460, 412], [460, 446], [418, 446], [418, 426], [412, 426]),
}
export const sites: Record<Site, Point> = { a: spot(443, 399, yard), b: spot(438, 415, pit) }

// A ceiling, lintel or walkable slab, open below.
function slab(x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  return plot('deck', x0, z0, x1, z1, bottom, top)
}

function wall(x0: number, z0: number, x1: number, z1: number, base: number, height: number) {
  return plot('wall', x0, z0, x1, z1, base, base + height)
}

// ---------------------------------------------------------------- the gallery

// One storey up: the walkways on the tie beams of the hall, the roof of the
// assay hut, the defenders' gallery and the attackers' platform.
export const thick = .18
const planks = (x0: number, z0: number, x1: number, z1: number) => made('wood', slab(x0, z0, x1, z1, gallery - thick, gallery))
export const hatches = {
  platform: { x0: 390.3, z0: 399.5, x1: 395.5, z1: 407 },
  gallery: { x0: 490.3, z0: 354, x1: 496.5, z1: 362 },
}
export const galleries = [
  planks(399, 339.5, 476, 345), planks(399, 345, 405, 405.5), planks(399, 405.5, 421, 438.5), planks(470, 345, 476, 423),
  planks(476, 345, 480, 360), planks(480, 340, 516.5, 354), planks(480, 354, 490.3, 362), planks(496.5, 354, 516.5, 362),
  planks(480, 362, 516.5, 371),
  planks(383, 382, 397, 399.5), planks(383, 399.5, 390.3, 407), planks(395.5, 399.5, 397, 407), planks(383, 407, 397, 426),
  planks(397, 412, 399, 423),
]

export const railing = .92
function rail(x0: number, z0: number, x1: number, z1: number, base: number, height = railing): Solid {
  const [u, v] = x1 - x0 < z1 - z0 ? [.15, 0] : [0, .15]
  return { ...plot('rail', x0 - u, z0 - v, x1 + u, z1 + v, base, base + height), open: true }
}
export const rails = [
  // Along the walkways, with a gap at both ends that one can drop from.
  rail(405, 345.2, 470, 345.2, gallery), rail(405.2, 345.2, 405.2, 405.5, gallery), rail(470, 345.2, 470, 414, gallery),
  rail(420.8, 405.7, 420.8, 438.3, gallery), rail(405, 405.7, 420.8, 405.7, gallery), rail(399, 438.3, 412, 438.3, gallery),
  // The defenders' gallery, its hatch, and the attackers' platform with its own.
  rail(516.3, 340, 516.3, 371, gallery), rail(496.7, 354, 496.7, 362, gallery), rail(490.3, 353.8, 496.7, 353.8, gallery),
  rail(490.3, 362.2, 496.7, 362.2, gallery),
  rail(383.2, 382, 383.2, 426, gallery), rail(383.2, 425.8, 397, 425.8, gallery), rail(395.7, 399.5, 395.7, 407, gallery),
  rail(390.3, 399.3, 395.7, 399.3, gallery), rail(390.3, 407.2, 395.7, 407.2, gallery),
  // Round the well of the haulage way, and the benches of the chamber.
  rail(424, 276.3, 452, 276.3, yard),
  rail(411.8, 367, 411.8, 391, ring), rail(411.8, 399, 411.8, 446, ring), rail(412, 366.8, 428, 366.8, ring),
  rail(427.8, 343, 427.8, 366.8, ring),
  rail(449.2, 343, 449.2, 366.8, ring), rail(449, 366.8, 455, 366.8, ring), rail(455.2, 345.2, 455.2, 366.8, ring),
  rail(455, 345.2, 464, 345.2, ring), rail(464.2, 345.2, 464.2, 426, ring), rail(464.2, 434, 464.2, 446, ring),
  rail(412, 446.2, 424, 446.2, ring), rail(432, 446.2, 464.2, 446.2, ring),
]
// The sides of the well climb with the lanes, so their rails are short pieces.
// They stand back from its edge, or heads would catch on them on the way up.
for (const x of [423.85, 452.15]) {
  for (let i = 0; i < 8; i++) {
    const [z0, z1] = [245 + i * 4, 249 + i * 4], y = landing + (yard - landing) * (z0 - 245) / 48
    rails.push(rail(x, z0, x, z1, y - .1, railing + .2))
  }
}

const inward = { x: -1, z: 0 }, outward = { x: 1, z: 0 }
export const ladders = {
  gatehouse: ladder(mx(315.5) - .16, mz(430.5), inward, yard, roof),
  platform: ladder(mx(390.3) + .03, mz(403.3), outward, yard, gallery),
  gallery: ladder(mx(490.3) + .03, mz(358), outward, yard, gallery),
  shaft: ladder(mx(418), mz(shaft.z0) + .16, { x: 0, z: 1 }, duct, yard),
}

// ---------------------------------------------------------------- roofs and ceilings

// Narrow boxes follow a pitched roof, whose ridge runs from north to south.
function pitched(x0: number, z0: number, x1: number, z1: number, eaves: number, top: number, steps: number, thickness = .26,
  surface: Surface = 'deck') {
  const middle = (x0 + x1) / 2, wide = (x1 - x0) / 2 / steps
  return Array.from({ length: steps }, (_, i) => {
    const y = eaves + (top - eaves) * (i + .5) / steps - .1
    return [plot(surface, x0 + i * wide, z0, x0 + (i + 1) * wide, z1, y, y + thickness),
      plot(surface, 2 * middle - x0 - (i + 1) * wide, z0, 2 * middle - x0 - i * wide, z1, y, y + thickness)]
  }).flat()
}
// The lantern of glass over the great hall stands on the flat roof of the pithead.
export const skylight = { x0: 361, z0: 391, x1: 382, z1: 426, curb: roof + .3, top: roof + .95 }
export const terraces = [
  slab(315.5, 392.5, 339.5, 437, 5.6, roof), slab(339.5, 337, 397, 391, 5.6, roof), slab(339.5, 391, 361, 426, 5.6, roof),
  slab(382, 391, 397, 426, 5.6, roof), slab(339.5, 426, 397, 459.5, 5.6, roof),
]
export const flats = [
  slab(419.5, 209, 456.5, 231.5, 4, 4.2), slab(377.5, 292.5, 400, 337, 3.2, 3.45), slab(477, 292.5, 502, 337, 3.2, 3.45),
  slab(480, 338, 521, 396.5, 6.3, 6.6), slab(421, 474, 462, 502, 3.4, 3.6), slab(509.5, 494, 529.5, 536, 3.7, 3.95),
  slab(501.5, 536, 543, 575.5, 2.9, 3.1),
]
export const roofs = [
  ...terraces,
  ...[[361, 391, 361.4, 426], [381.6, 391, 382, 426], [361, 391, 382, 391.4], [361, 425.6, 382, 426]].map(([x0, z0, x1, z1]) =>
    plot('gate', x0!, z0!, x1!, z1!, roof, skylight.curb)),
  ...pitched(skylight.x0, skylight.z0, skylight.x1, skylight.z1, skylight.curb, skylight.top, 4, .12, 'gate')
    .map(pane => made('glass', pane)),
  // Boards under iron sheets.
  ...[...pitched(397, 335, 480, 474, 8.3, 11.6, 12), ...pitched(400, 231.5, 477, 335, 5, 6.7, 7),
    ...pitched(529.5, 481, 598.5, 563, 6, 8.3, 8)].map(roof => made('wood', roof)),
  ...flats,
]

// The rock over each room of the lower storey. The chamber itself reaches up
// to the floor of the hall.
export const ceilings = [
  slab(473, 348.5, 523, 381, -1.7, crust), slab(480, 354, 486, 376, -2.3, -1.7),
  slab(504, 381, 520, 388, -1.7, crust), slab(504, 388, 520, 395, -2.6, crust), slab(504, 395, 520, 403, -3.6, crust),
  slab(480, 403, 527, 427, -4.1, crust), slab(473, 406, 480, 423, ring, crust),
  slab(482.5, 427, 499, 433, -4, crust), slab(482.5, 433, 499, 440, -3.4, crust), slab(482.5, 440, 499, 446, -2.7, crust),
  slab(482.5, 446, 499, 525.5, -2.6, crust), slab(499, 500, 547.5, 525.5, -2.6, crust),
  slab(424, 474.5, 482.5, 491.5, -2.7, crust), slab(406, 474.5, 424, 491.5, -2.2, crust), slab(371, 474.5, 406, 491.5, -1.9, crust),
  slab(379, 446, 404, 474.5, -1.9, crust),
  slab(449, 454, 469, 460, -3.3, crust), slab(469, 454, 482.5, 460, -3.65, crust), slab(442, 460, 456, 466, -3.3, crust),
  slab(shaft.x1, 460, 442, 466, -3.7, crust), slab(435, 466, 442, 474.5, -3.7, crust),
  slab(522.5, 525.5, 543, 543, -2.7, crust), slab(522.5, 543, 543, 550, -2.4, crust), slab(531.5, 550, 541, 553, -2, crust),
  slab(531.5, 553, 541, 557, -1.45, crust),
  slab(531.5, 557, 541, 563, -.8, crust), slab(530.5, 563, 541, 574, crust, yard),
]
// The bench continues over the doors.
export const bridge = slab(464, 406, 473, 423, ring - .2, ring)

export const lintels = [
  // Pithead.
  slab(321, 392.5, 336, 394, 2.6, 5.6), slab(339.5, 412, 341, 433, 2.9, 5.6), slab(348, 380.5, 361, 382, 2.6, 5.6),
  slab(356, 433.5, 370, 435, 2.7, 5.6), slab(366.5, 350, 368.5, 363, 2.5, 5.6), slab(382, 337, 396, 339.5, 2.8, 5.6),
  // Hall, porch and wing.
  slab(397, 423, 399, 430.5, 2.3, 8.3), slab(397, 441, 399, 450, 2.3, 8.3), slab(427.5, 468, 447.5, 474, 3.2, 8.3),
  slab(460.5, 480.5, 462, 493, 2.6, 3.4), slab(476, 345, 480, 360, 6, 8.3), slab(518.5, 357, 521, 370, 2.7, 6.3),
  slab(500, 371, 512.5, 373, 2.5, 6.3), slab(483, 337, 496, 340, 2.8, 6.3),
  // Ramp house, shed and shelter.
  slab(400, 294, 402, 310, 2.8, 5), slab(475, 294, 477, 310, 2.8, 5), slab(423, 231.5, 453, 233, 2, 5),
  slab(553.5, 481, 575.5, 484, 4.4, 6), slab(529.5, 501.5, 532, 528, 3.4, 6), slab(509.5, 500, 511, 528.5, 3.3, 3.7),
  slab(501.5, 554, 503, 573, 2.4, 2.9),
]

// ---------------------------------------------------------------- walls inside, and round the works

export const partitions = [
  // The assay hut under the walkway.
  plot('building', 399, 405.5, 408, 407, yard, gallery - thick), plot('building', 414.5, 405.5, 421, 407, yard, gallery - thick),
  plot('building', 408, 405.5, 414.5, 407, 2.2, gallery - thick), plot('building', 419.5, 407, 421, 438.5, yard, gallery - thick),
  plot('building', 405, 437, 419.5, 438.5, yard, gallery - thick),
  // Around the well of the haulage way, and the low wall of the terrace.
  wall(544.5, 338, 547, 356, yard, terrace + .95), wall(544.5, 370, 547, 443, yard, terrace + .95),
  wall(534, 354.8, 544.5, 356, yard, terrace + .95), wall(534, 370, 544.5, 371.2, yard, terrace + .95),
  // A pillar of salt was left standing in front of the chamber.
  plot('building', 422, 312, 425, 320, ring, crust), plot('building', 425, 313.5, 452, 318.5, ring, crust),
  plot('building', 452, 312, 455, 320, ring, crust),
  // Below the window of the pump room.
  plot('building', 480, 354, 486, 376, ring, ring + .9),
]

// Doors that only the upper storey uses are cut out of the walls.
export const holes: readonly Box[] = [
  { ...plot('wall', 397, 412, 399, 423, gallery, gallery + 2.2) },
  { ...plot('wall', 315.5, 428.5, 317, 432.5, roof - .4, roof + 1) },
]

export const fenceHeight = 3.6
type Run = readonly (readonly [x: number, z: number])[]
// Clockwise round the works, so that the boards stand on the far side.
export const fences: readonly { run: Run, base: number }[] = [
  { base: yard, run: [[325, 338], [325, 359], [277, 407], [271, 407], [271, 402], [225, 402], [225, 424], [189.5, 424], [189.5, 401],
    [100, 401], [100, 372.5], [48, 369.5], [48, 446.5], [124, 446.5], [124, 433], [169, 433], [169, 457.5], [186, 457.5], [186, 450],
    [244, 450], [244, 447], [288, 447], [288, 454], [292.5, 454], [296, 459.5], [353, 544], [455, 577], [501.5, 577], [501.5, 575.5]] },
  { base: yard, run: [[339.5, 338], [325, 338]] },
  { base: yard, run: [[585, 481], [585, 449]] },
  { base: terrace, run: [[585, 449], [585, 433.5]] },
  { base: terrace, run: [[658, 385], [706, 385], [706, 422.5], [745.5, 422.5], [745.5, 338], [521, 338]] },
]
export const boards = fences.flatMap(({ run, base }) => run.slice(1).map((b, i) => {
  const a = run[i]!, [x0, z0, x1, z1] = [mx(a[0]), mz(a[1]), mx(b[0]), mz(b[1])]
  const length = Math.hypot(x1 - x0, z1 - z0), [ux, uz] = [(x1 - x0) / length, (z1 - z0) / length], out = .12
  // Its inner face lies on the edge of the ground. Neighbours overlap at corners.
  return board('wall', x0 - ux * out - uz * out, z0 - uz * out + ux * out, x1 + ux * out - uz * out, z1 + uz * out + ux * out,
    2 * out, Math.min(yard, base), base + fenceHeight)
}))
// Nobody climbs out over them, nor from the pithead onto the roofs of the
// ramp house. Shots still pass.
const limits: readonly Solid[] = [...boards.map(b => ({ ...b, bottom: b.top, top: 16 })), plot('rail', 339.5, 336, 400, 337, roof - .4, 16)]
  .map(s => ({ ...s, open: true }))
// Between the yard and the works stand two piers without a gate.
export const gateway = [wall(271, 407, 273.2, 415, yard, 3.6), wall(271, 435, 273.2, 447, yard, 3.6), slab(271, 415, 273.2, 435, 3.6, 3.95)]

// Round bodies are bars turned about one middle, whose ends make the rim.
export function round(surface: Surface, x: number, z: number, radius: number, bottom: number, top: number, sides: number) {
  const [long, wide] = [2 * radius * Math.cos(Math.PI / 2 / sides), 2 * radius * Math.sin(Math.PI / 2 / sides)]
  // Whatever is round and of metal here is full.
  return Array.from({ length: sides }, (_, i) => {
    const bar = turned(surface, mx(x), mz(z), long, wide, i * Math.PI / sides, bottom, top)
    return surface === 'container' ? made('barrel', bar) : bar
  })
}
export const silo = { x: 378.5, z: 487.5, radius: 23.2 * scale, top: roof + .85 }
export const vessels = { places: [[438, 384], [452, 384]] as const, radius: 6.9 * scale, top: 6.1 }
export const vats = { great: { ...vat, radius: vat.radius * scale, top: terrace + 8.6 },
  brine: { x: 438, z: 435.5, radius: 1.62, height: 2.8 } }
export const siloBodies = round('container', silo.x, silo.z, silo.radius, yard, silo.top, 12)
export const vesselBodies = vessels.places.flatMap(([x, z]) => [...round('container', x, z, vessels.radius, yard, vessels.top - .75, 6),
  ...round('container', x, z, vessels.radius * .74, vessels.top - .75, vessels.top - .15, 4)])
// Below the hall the vessels end in cones. Rings of bars follow their slope.
export const cones = { top: crust, foot: crust - 3.5, radius: 1.64 }
const coneBodies = vessels.places.flatMap(([x, z]) => ([[1.6, 0, .78], [1.42, .78, 1.2], [1, 1.2, 1.75], [.64, 1.75, 2.3], [.4, 2.3, 3.1],
  [.2, 3.1, 3.5]] as const)
  .flatMap(([radius, from, to]) => round('container', x, z, radius, crust - to, crust - from, radius > 1 ? 4 : 2)))
// Brine falls from the first of them to the tun through this pipe.
const main = plot('beam', 437.45, 384, 438.55, 432, crust - 3.75, crust - 3.49)
// The filling pipe of the silo, and the fan at the end of the airway.
export const chute = { ...silo, radius: .36, bottom: silo.top, top: silo.top + 2.35 }
// A gallery brings the salt from the hall to that pipe. It climbs all the way,
// so its body is a row of boxes, each a little higher than the last. They count
// as goods: the baker leaves out what lies inside a building.
export const conveyor = { from: { x: mx(424), y: 6, z: mz(474) - .1 }, to: { x: mx(silo.x), y: chute.top + .02, z: mz(silo.z) },
  wide: 1.7, high: 2.1, over: .75 }
const conveyorBodies = Array.from({ length: 16 }, (_, i): Solid => {
  const { from, to, wide, high, over } = conveyor, run = Math.hypot(to.x - from.x, to.z - from.z), end = 1 + over / run
  const at = (t: number) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t })
  const [low, middle, far] = [at(end * i / 16), at(end * (i + .5) / 16), at(end * (i + 1) / 16)]
  return { ...made('wood', turned('container', middle.x, middle.z, run * end / 16, wide + .2, Math.atan2(to.z - from.z, to.x - from.x),
    low.y, far.y + high)), shut: true }
})
// The roof of the hall reaches over the rim of the silo, lower than a head.
const lowEaves: Solid = { ...slab(395, 473.5, 404.5, 476, 8.1, 9.2), open: true }
export const fan = plot('container', 371, 475.2, 372.6, 490.8, ring, ring + 2.7)
const vatBodies = round('wall', vat.x, vat.z, vats.great.radius, yard, vats.great.top, 20)

// ---------------------------------------------------------------- posts and pipes

// Posts below the walkways, each with the way its braces run and their sides.
export const walkwayPosts = [
  [404.4, 362, 'z', [1, -1]], [404.4, 384, 'z', [1, -1]], [470.6, 364, 'z', [1, -1]], [470.6, 394, 'z', [1, -1]],
  [470.6, 421.8, 'z', [-1]], [426, 344.4, 'x', [1, -1]], [449, 344.4, 'x', [1, -1]], [516, 356, 'z', [1, -1]],
  [498, 370, 'x', [1, -1]], [383.6, 383, 'z', [1]], [383.6, 404.5, 'z', [1, -1]], [383.6, 425, 'z', [-1]],
] as const
// Those that carry the floor over the first gallery of the mine.
export const minePosts = [[415, 308], [463, 308]] as const
// Pipes on the wall beside the door below the gallery, in metres: the height
// of each, its radius and how far its middle stands out.
export const manifold = { x0: 498.3, x1: 518.5, z: 340, pipes: [[2.55, .13, .26], [2.1, .11, .22], [.5, .13, .24]] as const }

function post(surface: Surface, x: number, z: number, size: number, bottom: number, top: number) {
  const half = size / 2 / scale
  return plot(surface, x - half, z - half, x + half, z + half, bottom, top)
}
// People and shots meet them where they are drawn.
const obstacles: readonly Solid[] = [
  ...[...walkwayPosts.map(([x, z]) => post('crate', x, z, .2, yard, gallery - thick - .2)),
    ...minePosts.map(([x, z]) => post('crate', x, z, .24, ring, crust - .3)),
    // A prop where the long tunnel widens.
    post('crate', 499, 524, .24, tunnel, -2.6)].map(prop => made('timber', prop)),
  ...[...manifold.pipes.map(([y, r, out]) =>
    plot('container', manifold.x0, manifold.z, manifold.x1, manifold.z + (out + .9 * r) / scale, y - .7 * r, y + .7 * r)),
    // The pipe beside the second evaporator.
    post('container', 452 + (vessels.radius + .55) / scale, 384, .18, .86, 6.6)].map(pipe => made('iron', pipe)),
  // The buffer at the end of the rails, and the workbench of the lamp room.
  plot('crate', 435.2, 310.95, 441.4, 311.9, ring, ring + .45), plot('crate', 383.9, 446, 398.1, 448.4, ring + .77, ring + .83),
]

// ---------------------------------------------------------------- cover

export type PropKind = 'crate' | 'sacks' | 'container' | 'trailer' | 'tub' | 'drum' | 'vat' | 'desk' | 'cabinet' | 'rack' | 'trough' |
  'plinth' | 'tank' | 'lamps' | 'tun' | 'winch' | 'engine' | 'bench' | 'truck'
export interface Prop {
  kind: PropKind
  // The outline on the map. Players and bullets meet the parts in bodies.ts.
  solid: Solid
  // Not in the plan, so the map in the corner leaves it out.
  extra?: true
}

const materials: Record<PropKind, Surface> = {
  crate: 'crate', sacks: 'wall', container: 'container', trailer: 'container', tub: 'container', drum: 'container', vat: 'crate',
  desk: 'crate', cabinet: 'container', rack: 'crate', trough: 'wall', plinth: 'wall', tank: 'container', lamps: 'container', tun: 'crate',
  winch: 'container', engine: 'container', bench: 'crate', truck: 'container',
}
// The racks are packed with cores of rock.
const stuffs: Record<PropKind, Material> = {
  crate: 'wood', sacks: 'sand', container: 'sheet', trailer: 'iron', tub: 'iron', drum: 'barrel', vat: 'tub', desk: 'wood',
  cabinet: 'sheet', rack: 'timber', trough: 'concrete', plinth: 'concrete', tank: 'barrel', lamps: 'sheet', tun: 'tub', winch: 'iron',
  engine: 'iron', bench: 'wood', truck: 'iron',
}

function put(kind: PropKind, x0: number, z0: number, x1: number, z1: number, base: number, height: number): Prop {
  return { kind, solid: made(stuffs[kind], plot(materials[kind], x0, z0, x1, z1, base, base + height)) }
}

function angled(kind: PropKind, x: number, z: number, width: number, depth: number, degrees: number, base: number, height: number): Prop {
  const outline = turned(materials[kind], mx(x), mz(z), width * scale, depth * scale, degrees * Math.PI / 180, base, base + height)
  return { kind, solid: made(stuffs[kind], outline) }
}

// Round things keep a square outline.
function rounded(kind: PropKind, x: number, z: number, radius: number, base: number, height: number): Prop {
  return put(kind, x - radius, z - radius, x + radius, z + radius, base, height)
}

export const props: readonly Prop[] = [
  // The lane to the gate.
  put('trailer', 236, 433.5, 271, 446, yard, .95), put('container', 258, 434, 270.8, 446, yard + .95, 1.7),
  put('crate', 246.5, 435, 257, 445, yard + .95, 1.5), put('crate', 240.5, 437.5, 245, 443, yard + .95, .7),
  put('crate', 263.5, 402.5, 270.8, 410, yard, 1.3), rounded('drum', 192, 448, 1.9, yard, .9),

  // The works' yard.
  put('container', 320, 437.4, 332, 465, yard, 2.6), put('container', 423.5, 542, 452, 555, yard, 2.6),
  put('crate', 430, 534.2, 438, 542, yard, 1.35), put('crate', 432.5, 528, 439, 534.2, yard, 1),
  put('crate', 364, 514, 373, 523, yard, 1.35),
  put('crate', 390.5, 518, 400.5, 528, yard, 1.7), put('crate', 389, 528, 395.5, 534, yard, 1),
  put('plinth', 379.5, 505, 393, 516, yard, .7),
  put('crate', 485, 450, 494, 459, yard, 1.35), angled('container', 512.5, 475.5, 12, 27.4, -10, yard, 2.6),
  angled('crate', 516.3, 486.4, 7.6, 4.6, -10, yard + 2.6, .75),
  ...[402.8, 410.8, 414.4, 418].map(x => rounded('drum', x, 476.3, 1.6, yard, .9)),
  ...[505.3, 509.4].map(x => rounded('drum', x, 398.4, 1.7, yard, .9)),
  ...[523.2, 527, 530.8, 538.4, 542.4].map(x => rounded('drum', x, 340.4, 1.8, yard, .9)),

  // The defenders' terrace.
  angled('crate', 567, 393.8, 8.6, 9, 8, terrace, 1.35), put('crate', 669.5, 338.4, 680, 348.4, terrace, 1.35),
  put('container', 681.5, 338.4, 698, 349, terrace, 2.3), put('sacks', 665, 378, 673, 384.6, terrace, 1.2),
  angled('container', 734.6, 360, 21.4, 10.6, -8, terrace, 2.6),

  // The loading shed.
  angled('crate', 537.6, 488.8, 8.8, 9, 12, yard, 1.35), put('crate', 587.5, 484, 595.8, 492, yard, 1.35),
  angled('sacks', 591, 509, 10.4, 11, 4, yard, 1.5), angled('sacks', 591, 537.8, 10.4, 11, 4, yard, 1.5),
  put('container', 533.6, 528.6, 545, 556.8, yard, 2.6), put('crate', 536, 556.8, 543, 560.8, yard, .9),
  put('sacks', 560.5, 551, 571.5, 560.8, yard, 1.5),

  // The evaporation hall (A) and the assay hut.
  put('crate', 421.2, 345.6, 430, 353, yard, 1.35), put('sacks', 421.4, 430.5, 427.6, 438, yard, 1.4),
  put('sacks', 429.6, 431.6, 435.6, 438, yard, .95),
  put('crate', 454.4, 459.4, 463, 467.8, yard, 1.35),

  // The pithead: weighing desk, settling vats, switchgear, cores and benches.
  put('desk', 324, 405, 332.4, 423, yard, .95), rounded('vat', 368.5, 401, 4.7, yard, 1.45), rounded('vat', 368.5, 417, 4.7, yard, 1.45),
  rounded('vat', 361, 447, 5.2, yard, 1.9), rounded('vat', 379, 447, 5.2, yard, 1.9),
  put('cabinet', 341, 339.5, 363, 346.4, yard, 2.3), put('cabinet', 341, 346.4, 346, 357, yard, 2.3),
  put('rack', 368.5, 364.5, 370.6, 377, yard, 1.9), put('rack', 395, 360.5, 397, 377, yard, 1.9),
  put('trough', 494, 379, 511, 387.4, yard, .95),

  // The ramp house.
  put('crate', 413, 277.4, 421.6, 286, yard - .8, 2.1), put('tub', 422, 279, 432, 288, yard, 1.45),
  put('sacks', 403, 322, 413.4, 335, yard, 1.5), angled('sacks', 409, 317, 12, 7.4, 25, yard, 1.3),
  angled('crate', 417, 325.6, 5.6, 6.6, -35, yard, 1.05),
  put('crate', 413.4, 330, 422, 335, yard, 1), put('crate', 422.4, 330, 427.4, 335, yard, .8),
  put('crate', 466.4, 316.6, 474, 325, yard, 1.7),
  put('crate', 426.5, 220.4, 435, 229, landing, 1.35),

  // The chamber (B), the brine tanks and the lamp room.
  put('crate', 455, 361, 460.6, 366.8, pit, 1.05), put('crate', 457.4, 435, 463, 441, pit, 1.05),
  put('plinth', 431.6, 429, 444.4, 442, pit, .16), { ...rounded('tun', 438, 435.5, vats.brine.radius / scale, pit, vats.brine.height) },
  ...[515, 525.5, 536].map(x => rounded('tank', x, 504.2, 4.1, tunnel, 2.5)),
  put('lamps', 379, 451.5, 381.2, 458.5, ring, 1.9), put('lamps', 379, 461, 381.2, 468, ring, 1.9),
  put('lamps', 400.8, 460.5, 403, 468, ring, 1.9),

  // What the plan leaves out because it stands against a wall.
  ...[
    put('desk', 399.4, 411, 403.6, 429, yard, .9), put('desk', 341, 361, 345.2, 374, yard, .9),
    put('winch', 431.5, 211, 445.5, 218, landing, 1.62),
    put('engine', 493, 348.4, 505, 354, ring, 1.25), put('engine', 508, 348.4, 520, 354, ring, 1.25),
    put('bench', 484, 392.4, 494, 394.4, yard, .46),
    put('bench', 480.6, 376.5, 482.6, 390, yard, .46), put('truck', 424.2, 478, 427.2, 481, yard, 1.39),
    put('truck', 424.2, 483.4, 427.2, 486.4, yard, 1.39),
  ].map((p): Prop => ({ ...p, extra: true })),
]

// Before they reach the floor of the ramp house, the lanes beside it lie lower
// than its underside. A board closes each of the gaps.
export const skirts = [[head.x0 + .25, head.x0 + .55], [head.x1 - .55, head.x1 - .25]]
  .map(([x0, x1]) => made('timber', plot('crate', x0!, head.z1, x1!, 284.2, crust - .55, crust)))

export const structures: readonly Solid[] = [
  ...skirts, ...galleries, bridge, ...roofs, ...ceilings, ...lintels, ...partitions, ...boards, ...gateway, ...siloBodies, ...vesselBodies,
  ...coneBodies, main,
  ...round('container', chute.x, chute.z, chute.radius, chute.bottom, chute.top, 3), ...conveyorBodies, lowEaves, fan, ...vatBodies,
  ...rails, ...Object.values(ladders),
]
// The walls as they are drawn, with those doors in them.
export const walls = blocks.flatMap(({ solid, lot }) =>
  holes.reduce<Solid[]>((all, hole) => all.flatMap(s => carve(s, hole)), [solid]).map(solid => ({ solid, lot })))
export const solids: readonly Solid[] = [
  ...above.floors, ...below.floors, ...walls.map(b => b.solid),
  ...rocks.map(b => b.solid), ...structures, ...obstacles, ...limits, ...above.stairs, ...below.stairs, ...props.flatMap(bodyOf),
]
