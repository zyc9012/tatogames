import { block, edge, split, type Outline, type Solid, type Surface } from '../geometry.ts'
import { tile, type Plot, type Vertex } from '../survey.ts'

// The survey is a square of 768 units, north up, with half units as its finest
// step. A unit is 23.7 cm. Heights are metres above the yard.
export const scale = .237
const west = 44
const north = 205
export const mx = (x: number) => (x - west) * scale
export const mz = (z: number) => (z - north) * scale

export function plot(surface: Surface, x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  return block(surface, mx(x0), mz(z0), mx(x1), mz(z1), bottom, top)
}

// The levels of the works, from the roof of the pithead to the pit under A.
export const roof = 6
export const gallery = 3.4
export const terrace = 1.2
export const yard = 0
export const landing = -2.4
export const stop = -3.1
export const ring = -4.6
export const duct = -5
export const tunnel = -5.4
export const pit = -6.8

// Whoever stands lower than this is in the mine.
export const divide = -2.9

// The slab between the storeys, and the bottom of the rock.
export const crust = -.45
export const bedrock = -7

export interface Storey {
  floors: Solid[]
  // The same in half units, for the walls around them.
  plots: Plot[]
  // Smooth beds under the treads of its stairs.
  flights: Solid[]
  stairs: Solid[]
  // The edges of the steps, for the map in the corner.
  treads: Outline[]
  // What is left of each plot beside a slanted edge.
  offcuts: Solid[]
}

const storey = (): Storey => ({ floors: [], plots: [], flights: [], stairs: [], treads: [], offcuts: [] })
export const above = storey()
export const below = storey()

// A height is a level, or a slope as a function of the place.
type Height = number | ((x: number, z: number) => number)

function lay(to: Storey, { x0, z0, x1, z1, corner }: ReturnType<typeof tile>[number], height: Height, bottom: number) {
  const at = typeof height === 'number' ? () => height : height
  const [a, b, c, d] = [x0 / 2, z0 / 2, x1 / 2, z1 / 2]
  const top = at(a, b)
  const s = plot('paving', a, b, c, d, bottom, top)
  s.dx = (at(a + 1, b) - top) / scale
  s.dz = (at(a, b + 1) - top) / scale
  to.plots.push({ x0, z0, x1, z1 })
  if (!corner) {
    to.floors.push(s)
    return s
  }
  const [open, rest] = split(s, corner)
  to.floors.push(open)
  to.offcuts.push(rest)
  return open
}

function area(to: Storey, height: Height, bottom: number, ...corners: Vertex[]) {
  return tile(corners.map(([x, z]) => [2 * x, 2 * z])).map(t => lay(to, t, height, bottom))
}

function floor(to: Storey, x0: number, z0: number, x1: number, z1: number, height: Height, bottom = to === above ? crust : bedrock) {
  return lay(to, { x0: 2 * x0, z0: 2 * z0, x1: 2 * x1, z1: 2 * z1 }, height, bottom)
}

type Uphill = 'north' | 'south' | 'east' | 'west'
const riser = .19

// A smooth bed carries the bots' routes. Players climb the treads above it.
function flight(to: Storey, x0: number, z0: number, x1: number, z1: number, foot: number, head: number, uphill: Uphill,
  bottom = bedrock) {
  const rise = head - foot
  const forward = uphill === 'east' || uphill === 'south'
  const alongX = uphill === 'east' || uphill === 'west'
  const bed = floor(to, x0, z0, x1, z1, (x, z) => {
    const share = alongX ? (x - x0) / (x1 - x0) : (z - z0) / (z1 - z0)
    return foot + rise * (forward ? share : 1 - share)
  }, bottom)
  to.flights.push(bed)

  const length = alongX ? bed.x1 - bed.x0 : bed.z1 - bed.z0
  const count = Math.round(rise / riser)
  for (let i = 0; i < count; i++) {
    const near = (forward ? i : count - 1 - i) * length / count
    const far = near + length / count
    const top = foot + (i + 1) * rise / count
    const step = alongX ? block('step', bed.x0 + near, bed.z0, bed.x0 + far, bed.z1, foot - .01, top)
      : block('step', bed.x0, bed.z0 + near, bed.x1, bed.z0 + far, foot - .01, top)
    to.stairs.push(step)
    to.treads.push(edge(step))
  }
}

// ---------------------------------------------------------------- above ground

// The loading yard where the attackers start, and the lane to the works' gate.
area(above, yard, crust, [48, 369.5], [100, 372.5], [48, 372.5])
floor(above, 48, 372.5, 100, 401, yard)
floor(above, 48, 401, 189.5, 433, yard)
floor(above, 48, 433, 124, 446.5, yard)
floor(above, 169, 433, 189.5, 450, yard)
floor(above, 169, 450, 186, 457.5, yard)
floor(above, 189.5, 424, 225, 450, yard)
floor(above, 225, 402, 271, 447, yard)
floor(above, 225, 447, 244, 450, yard)

// The works' yard, round the pithead and on to the loading shed.
floor(above, 271, 402, 273, 447, yard)
floor(above, 273, 407, 277, 447, yard)
area(above, yard, crust, [325, 359], [325, 392.5], [291.5, 392.5])
area(above, yard, crust, [291.5, 392.5], [315.5, 392.5], [315.5, 407], [277, 407])
floor(above, 277, 407, 315.5, 447, yard)
floor(above, 325, 338, 339.5, 392.5, yard)
floor(above, 288, 447, 315.5, 454, yard)
area(above, yard, crust, [292.5, 454], [339.5, 454], [339.5, 459.5], [296, 459.5])
area(above, yard, crust, [296, 459.5], [353, 459.5], [353, 544])
area(above, yard, crust, [353, 544], [455, 544], [455, 577])
floor(above, 315.5, 437, 339.5, 454, yard)
floor(above, 353, 459.5, 396, 474, yard)
floor(above, 353, 474, 421, 502, yard)
floor(above, 353, 502, 462, 544, yard)
floor(above, 455, 544, 462, 577, yard)
floor(above, 462, 474, 480, 577, yard)
floor(above, 480, 481, 501.5, 577, yard)
floor(above, 480, 396.5, 547, 481, yard)
floor(above, 501.5, 481, 529.5, 494, yard)
floor(above, 501.5, 494, 509.5, 536, yard)
floor(above, 521, 338, 534, 396.5, yard)
floor(above, 534, 338, 547, 356, yard)
floor(above, 534, 370, 547, 396.5, yard)
flight(above, 534, 356, 547, 370, yard, terrace, 'east', crust)

// The defenders' terrace beside the great vat, and the slope down from it.
const slope = (_: number, z: number) => terrace * Math.min(1, (449 - z) / 29)
floor(above, 547, 338, 745.5, 366, terrace)
export const vat = { x: 622.5, z: 410.6, radius: 44.6 }
// The rim of the vat at whole rows of the survey, west and east of its middle.
const rim: readonly Vertex[] = [366, 367, 369.5, 373.5, 379, 385].map(z =>
  [Math.round(2 * Math.sqrt(Math.max(0, vat.radius ** 2 - (vat.z - z) ** 2))) / 2, z])
for (let i = 1; i < rim.length; i++) {
  const [[r0, z0], [r1, z1]] = [rim[i - 1]!, rim[i]!]
  area(above, terrace, crust, [547, z0], [vat.x - r0, z0], [vat.x - r1, z1], [547, z1])
  area(above, terrace, crust, [vat.x + r0, z0], [745.5, z0], [745.5, z1], [vat.x + r1, z1])
}
area(above, terrace, crust, [547, 385], [vat.x - 36.5, 385], [580.5, 395.5], [547, 395.5])
area(above, terrace, crust, [547, 395.5], [580.5, 395.5], [578, 405.5], [547, 405.5])
floor(above, 706, 385, 745.5, 422.5, terrace)
floor(above, 547, 405.5, 563, 420, terrace)
floor(above, 547, 420, 563, 449, slope)
floor(above, 563, 433.5, 585, 449, slope)
floor(above, 547, 449, 585, 481, yard)

// The pithead: gatehouse, great hall, office, core store and the iron door.
floor(above, 317, 394, 339.5, 434, yard)
floor(above, 321, 392.5, 336, 394, yard)
floor(above, 339.5, 412, 341, 433, yard)
floor(above, 341, 382, 397, 418, yard)
floor(above, 341, 418, 385, 433.5, yard)
floor(above, 386.5, 418, 397, 433.5, yard)
floor(above, 348, 380.5, 361, 382, yard)
floor(above, 341, 339.5, 366.5, 380.5, yard)
floor(above, 366.5, 350, 368.5, 363, yard)
floor(above, 368.5, 339.5, 397, 380.5, yard)
floor(above, 356, 433.5, 370, 435, yard)
floor(above, 341, 435, 397, 457.5, yard)

// The evaporation hall (A), with the assay hut in its corner and the porch.
floor(above, 397, 423, 399, 430.5, yard)
floor(above, 397, 441, 399, 450, yard)
floor(above, 399, 339.5, 476, 407.5, yard)
floor(above, 399, 407.5, 476, 423, yard)
floor(above, 399, 423, 473.5, 430.5, yard)
floor(above, 405, 430.5, 473.5, 441, yard)
floor(above, 399, 441, 473.5, 456, yard)
floor(above, 403, 456, 473.5, 460, yard)
export const shaft: Plot = { x0: 414, z0: 460, x1: 422, z1: 466 }
floor(above, 403, 460, shaft.x0, 468, yard)
floor(above, shaft.x1, 460, 473.5, 468, yard)
floor(above, shaft.x0, shaft.z1, shaft.x1, 468, yard)
floor(above, 427.5, 468, 447.5, 474, yard)
floor(above, 422.5, 474, 460.5, 500.5, yard)
floor(above, 460.5, 480.5, 462, 493, yard)

// Below the defenders' gallery, and the changing room.
floor(above, 476, 345, 480, 360, yard)
floor(above, 480, 340, 518.5, 371, yard)
floor(above, 518.5, 357, 521, 370, yard)
floor(above, 500, 371, 512.5, 373, yard)
floor(above, 480.5, 373, 518.5, 394.5, yard)

// Two passages lead to the ramp house. Its side lanes go down to the landing,
// from where the haulage way turns back under the floor.
floor(above, 382, 337, 396, 339.5, yard)
area(above, yard, crust, [383, 294], [400, 294], [400, 298], [379, 298])
floor(above, 379, 298, 400, 337, yard)
floor(above, 400, 294, 402, 310, yard)
floor(above, 483, 337, 496, 340, yard)
floor(above, 477, 294, 500.5, 337, yard)
floor(above, 475, 294, 477, 310, yard)
export const head = { x0: 424, x1: 452, z0: 245, z1: 276.5 }
floor(above, 402, 293, 475, 311, yard)
floor(above, head.x0, head.z1, head.x1, 293, yard)
floor(above, 403, 311, 474, 335, yard)
const lane = (_: number, z: number) => landing + (yard - landing) * (z - 245) / 48
// Each lane is cut where it meets the underside of the floors beside it.
export const lanes = [[402, head.x0], [head.x1, 475]].flatMap(([x0, x1]) =>
  [[245, 284], [284, 293]].map(([z0, z1]) => floor(above, x0!, z0!, x1!, z1!, lane, bedrock)))
export const bottom = [floor(above, 402, 233, 475, 245, landing, bedrock), floor(above, 423, 231.5, 453, 233, landing, bedrock),
  floor(above, 421, 210.5, 455, 231.5, landing, bedrock)]

// The loading shed with its bay, and the shelter over the way down.
floor(above, 532, 484, 596.5, 561, yard)
floor(above, 553.5, 481, 575.5, 484, yard)
floor(above, 529.5, 501.5, 532, 528, yard)
floor(above, 511, 496, 529.5, 534.5, yard)
floor(above, 509.5, 500, 511, 528.5, yard)
floor(above, 503, 537.5, 529.5, 562, yard)
floor(above, 501.5, 554, 503, 573, yard)
floor(above, 503, 562, 508.5, 574, yard)
flight(above, 508.5, 564, 530.5, 574, stop, yard, 'west')

// ---------------------------------------------------------------- below ground

// The haulage way from the landing into the chamber.
floor(below, head.x0, 245, head.x1, 298, (_, z) => landing + (ring - landing) * (z - 245) / 53)
area(below, ring, bedrock, [416, 298], [462, 298], [466, 302], [412, 302])
floor(below, 412, 302, 466, 331, ring)
area(below, ring, bedrock, [412, 331], [466, 331], [473, 338], [412, 338])
floor(below, 412, 338, 428, 344, ring)
area(below, ring, bedrock, [412, 344], [428, 344], [428, 352], [404, 352])

// The benches round the pit (B), and the ramp between two of them.
floor(below, 428, 338, 449, 341, ring)
floor(below, 449, 338, 473, 345, ring)
floor(below, 404, 352, 428, 367, ring)
floor(below, 404, 367, 412, 457, ring)
floor(below, 412, 446, 449, 457, ring)
const shelf = floor(below, 449, 446, 473, 454, ring)
floor(below, 449, 345, 455, 367, ring)
floor(below, 464, 345, 473, 406, ring)
floor(below, 464, 423, 473, 446, ring)
export const ramp = floor(below, 428, 341, 449, 367, (_, z) => ring + (pit - ring) * (z - 341) / 26)
floor(below, 412, 367, 464, 446, pit)
floor(below, 455, 345, 464, 367, pit)

// The alcove with a window to the pump room, whose stairs lead to the doors.
area(below, ring, bedrock, [473, 350], [476, 350], [476, 354], [473, 354])
floor(below, 473, 354, 480, 376, ring)
area(below, ring, bedrock, [473, 376], [476, 376], [476, 379], [473, 379])
export const hatch = floor(below, 480, 354, 486, 376, ring)
floor(below, 486, 348, 523, 381, ring)
flight(below, 504, 381, 520, 403, pit, ring, 'north')
floor(below, 504, 403, 520, 408, pit)
floor(below, 464, 406, 480, 423, pit)
floor(below, 480, 408, 482, 420, pit)
floor(below, 482, 403, 499, 427, pit)
floor(below, 499, 408, 527, 421.5, pit)

// Tunnels: from the doors to the brine tanks, and back below the yard.
flight(below, 482.5, 427, 499, 446, pit, tunnel, 'south')
const drift = floor(below, 482.5, 446, 499, 525.5, tunnel)
const airway = floor(below, 424, 474.5, 482.5, 491.5, tunnel)
flight(below, 406, 474.5, 424, 491.5, tunnel, ring, 'west')
floor(below, 371, 474.5, 406, 491.5, ring)
floor(below, 384, 473, 398, 474.5, ring)
floor(below, 379, 446, 403, 473, ring)
floor(below, 403, 447, 404, 454, ring)
floor(below, 499, 505, 506, 525.5, tunnel)
floor(below, 506, 500, 547.5, 525.5, tunnel)

// The old adit and the stairs up to the shelter.
const foot = tunnel + .6
const adit = (_: number, z: number) => tunnel + (foot - tunnel) * (z - 525.5) / 24.5
area(below, adit, bedrock, [524, 525.5], [541, 525.5], [541, 527], [523.5, 527])
area(below, adit, bedrock, [523.5, 527], [541, 527], [542, 540], [522.5, 540])
area(below, adit, bedrock, [522.5, 540], [542, 540], [543, 550], [524, 550])
flight(below, 531.5, 550, 541, 563, foot, stop, 'south')
floor(below, 530.5, 563, 541, 574, stop)

// Low ducts join the shaft from A with the chamber and both tunnels.
const ducts = [
  floor(below, 449, 454, 456, 460, ring),
  floor(below, 456, 454, 482.5, 460, (x) => ring + (tunnel + .1 - ring) * (x - 456) / 26.5),
  floor(below, 442, 460, 456, 466, (x) => duct + (ring - duct) * Math.min(1, (x - 442) / 14)),
  floor(below, shaft.x0, 460, 442, 466, duct),
  floor(below, 435, 466, 442, 474.5, (_, z) => duct + (tunnel + .1 - duct) * (z - 466) / 8.5),
]
// One has to stoop in the ducts, and already at their mouths.
export const crawlways = [...ducts, shelf, drift, airway]
