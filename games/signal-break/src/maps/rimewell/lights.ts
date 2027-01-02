import { Vector3 } from 'three'
import { Frame } from '../fabric.ts'
import { bulb, down } from '../kit.ts'
import { towards, type Kit } from './details.ts'
import { beam, dark, iron } from './finishes.ts'
import { fenceHeight, thick } from './layout.ts'
import { crust, gallery, landing, mx, mz, ring, terrace, tunnel, yard } from './plan.ts'

type Tone = readonly [number, number, number]
const amber: Tone = [1, .80, .64]
// White rock makes the same bulbs look paler.
const pale: Tone = [1, .84, .70]

// The planks of the walkways and the flat roofs, seen from below.
const deck = gallery - thick, flat = 5.6

// An enamel shade on a cord. Plan units, and metres for the ceiling and the lamp.
function hang(kit: Kit, x: number, z: number, ceiling: number, y: number, strength: number, scale = .62, tone = amber) {
  const top = y + 1.36 * scale
  if (ceiling - top > .02) kit.fabric.rod(kit.skins.iron, new Vector3(mx(x), top - .02, mz(z)), new Vector3(mx(x), ceiling, mz(z)), .009,
    { tint: dark, cast: false }, 5)
  kit.pendant(mx(x), top, mz(z), strength, scale, tone)
}

// A caged lamp on a wall, given by a point on it and the way it looks.
function cage(kit: Kit, x: number, z: number, normal: readonly [number, number], y: number, strength: number, tone = pale) {
  const f = new Frame(kit.fabric, mx(x), mz(z), normal), p = f.at(0, y, .1)
  kit.put('Bulkhead', p.x, p.y - .16, p.z, f.yaw, .75, { cast: false })
  kit.glow(f.at(0, y + .01, .12), .07, bulb, 1.4)
  kit.shine(f.at(0, y - .02, .3), strength, .07, tone, f.out.clone().addScaledVector(down, .35).normalize())
  kit.shine(f.at(0, y - .02, .36), .16, .07, tone)
}

// A shade at the end of an arm of tube, on a wall or on a mast.
function swan(kit: Kit, f: Frame, u: number, y: number, reach: number, strength: number, scale: number, tone: Tone = amber) {
  const { fabric, skins } = kit
  const points = [f.at(u, y, 0), f.at(u, y + .28, .1), f.at(u, y + .38, .32), f.at(u, y + .32, reach - .1), f.at(u, y + .16, reach)]
  for (let i = 1; i < points.length; i++) fabric.rod(skins.iron, points[i - 1]!, points[i]!, .02, { tint: iron }, 7)
  const lamp = points.at(-1)!, r = .3 * scale
  fabric.lathe(skins.steel, towards(lamp.clone().setY(lamp.y - .2 * scale), lamp),
    [[r, 0], [r, .012], [r * .42, .11 * scale], [r * .3, .2 * scale], [0, .22 * scale]], 20, { tint: 0x4d534f })
  fabric.lathe(skins.steel, towards(lamp.clone().setY(lamp.y + .0), lamp.clone().setY(lamp.y - 1)),
    [[r * .97, .195 * scale], [r * .4, .06 * scale], [0, 0]], 20, { tint: 0xe8e2d2, cast: false })
  const at = lamp.clone().setY(lamp.y - .16 * scale)
  kit.glow(at, .05 + .02 * scale)
  kit.shine(at.clone().setY(at.y - .1), strength, .1, tone, down)
  kit.shine(at.clone().setY(at.y - .14), strength * .12, .08, tone)
}

// Masts of timber stand behind the fences and reach over them.
function mast(kit: Kit, x: number, z: number, normal: readonly [number, number], strength: number, base = yard) {
  const { fabric, skins } = kit
  const f = new Frame(fabric, mx(x), mz(z), normal).shifted(-.34), top = base + fenceHeight + 2
  fabric.rod(skins.timber, f.at(0, yard - .1, 0), f.at(0, top + .45, 0), .11, { tint: beam }, 10, .8)
  swan(kit, f.shifted(.08), 0, top, 1.5, strength, 1.15)
}

export function lights(kit: Kit) {
  // The hall: large shades on long cords from the roof, small ones under the walkways.
  for (const [x, z, ceiling] of [[418, 352, 9.98], [418, 381, 9.98], [418, 412, 9.98], [418, 446, 9.98], [460, 352, 9.9],
    [464.5, 381, 9.54], [460, 412, 9.9], [460, 446, 9.9]] as const) hang(kit, x, z, ceiling, 5.35, 44, 1.05)
  for (const [x, z] of [[402, 356], [402, 392], [473.4, 372], [473.4, 408], [438, 342]] as const) hang(kit, x, z, deck, 2.45, 7, .42)
  for (const z of [416, 430]) hang(kit, 411.5, z, deck, 2.35, 8, .5)

  // Pithead.
  for (const [x, z] of [[351, 393], [351, 422], [374, 387]] as const) hang(kit, x, z, flat, 3.9, 25, .72)
  // Nothing may hang in the way of heads on the platform.
  cage(kit, 397, 408.5, [-1, 0], gallery + 1.8, 11, amber)
  for (const z of [390, 420]) hang(kit, 391.5, z, deck, 2.55, 10, .45)
  for (const z of [402, 422]) hang(kit, 328, z, flat, 3.5, 20, .7)
  for (const x of [352, 370, 388]) hang(kit, x, 442, flat, 3.7, 25, .66)
  for (const z of [354, 371]) hang(kit, 354, z, flat, 3.3, 19, .7)
  for (const z of [352, 370]) hang(kit, 382.5, z, flat, 3.6, 21, .66, pale)

  // Wing, passages and porch.
  for (const x of [487, 508]) hang(kit, x, 356, 6.3, 5.65, 14, .42)
  for (const [x, z] of [[507, 364], [486, 348]] as const) hang(kit, x, z, deck, 2.5, 9, .42)
  for (const x of [488, 508]) hang(kit, x, 384, 6.3, 4.1, 30, .78)
  for (const x of [390, 489]) for (const z of [304, 326]) hang(kit, x, z, 3.2, 2.5, 12, .44, pale)
  for (const x of [432, 452]) hang(kit, x, 487, 3.4, 2.65, 11, .46)

  // Ramp house and landing.
  for (const [x, z, ceiling] of [[412, 258, 5.54], [464, 258, 5.58], [411, 298, 5.5], [438, 296, 6.69], [465, 298, 5.54], [420, 322, 5.89],
    [456, 322, 5.94]] as const) hang(kit, x, z, ceiling, 3.7, 33, .75)
  for (const x of [430, 446]) hang(kit, x, 224, 4, landing + 3.2, 21, .6)

  // Shed, bay and shelter.
  for (const x of [548, 580]) for (const z of [499, 522, 545]) hang(kit, x, z, 7.24, 4.5, 40, .95)
  for (const z of [505, 526]) hang(kit, 520, z, 3.55, 3, 15, .5)
  hang(kit, 514, 549, 2.9, 2.3, 12, .42, pale)
  hang(kit, 522, 569, 2.8, 2.35, 10, .4, pale)

  // Out of doors: masts behind the fences and arms on the walls.
  const slant = Math.SQRT1_2
  for (const [x, z, normal, base] of [
    [76, 371, [0, 1]], [150, 401, [0, 1]], [90, 446.5, [0, -1]], [215, 450, [0, -1]], [248, 402, [0, 1]], [301, 383, [slant, slant]],
    [326, 504, [.83, -.56]], [402, 560, [.31, -.95]], [480, 577, [0, -1]], [612, 338, [0, 1], terrace], [716, 338, [0, 1], terrace],
    [745.5, 398, [-1, 0], terrace], [682, 385, [0, -1], terrace],
  ] as const) mast(kit, x, z, normal, 26, base)
  const arm = (x: number, z: number, normal: readonly [number, number], y: number, strength = 11) =>
    swan(kit, new Frame(kit.fabric, mx(x), mz(z), normal), 0, y, .75, strength, .9)
  arm(328.5, 392.5, [0, -1], 2.95)
  arm(315.5, 424, [-1, 0], 3.1)
  arm(339.5, 446, [-1, 0], 2.7)
  arm(369, 459.5, [0, 1], 2.9)
  arm(470, 474, [0, 1], 3.9, 16)
  arm(521, 363.5, [1, 0], 3)
  arm(506, 396.5, [0, 1], 3.2, 14)
  arm(480, 440, [1, 0], 3.9, 16)
  arm(564.5, 481, [0, -1], 4.75, 18)
  arm(509.5, 514, [-1, 0], 3.45, 10)
  arm(574, 433.5, [0, 1], 3.5, 11)
  arm(563, 408, [-1, 0], terrace + 2.6, 10)

  // The mine. The chamber is the brightest place below ground.
  for (const [x, z] of [[420, 362], [457, 356], [420, 394], [458, 394], [420, 432], [458, 432]] as const)
    hang(kit, x, z, crust, -2.35, 29, .85, pale)
  for (const z of [362, 412, 442]) cage(kit, 404, z, [1, 0], ring + 2.05, 8)
  for (const x of [424, 452]) cage(kit, x, 457, [0, -1], ring + 2.05, 8)
  cage(kit, 473, 394, [-1, 0], ring + 2.05, 8)
  cage(kit, 473, 440, [-1, 0], ring + 2.05, 7)
  for (const x of [420, 458]) hang(kit, x, 327, crust, -1.55, 16, .7, pale)
  hang(kit, 438, 304, crust, -1.3, 13, .6, pale)
  cage(kit, 424, 270, [1, 0], -1.7, 8)
  cage(kit, 452, 286, [-1, 0], -2.4, 8)
  hang(kit, 476.5, 366, -1.7, -2.35, 9, .5, pale)
  for (const [x, z] of [[495, 357], [514, 357], [496, 374]] as const) hang(kit, x, z, -1.7, -2.3, 12, .5, pale)
  hang(kit, 512, 405.5, -4.1, -4.55, 7, .36, pale)
  cage(kit, 504, 391, [1, 0], -3.5, 6)
  for (const x of [491, 516]) hang(kit, x, 415, -4.1, -4.55, 7, .36, pale)
  cage(kit, 472, 406, [0, 1], -5.05, 5)
  for (const [x, z, n] of [[499, 454, -1], [482.5, 467, 1], [499, 486, -1], [482.5, 506, 1]] as const)
    cage(kit, x, z, [n, 0], tunnel + 2.05, 11)
  for (const x of [511, 520, 545.6]) cage(kit, x, 525.5, [0, -1], tunnel + 2.05, 11)
  for (const [x, z, n] of [[446, 474.5, 1], [466, 491.5, -1], [432, 491.5, -1], [406, 474.5, 1]] as const)
    cage(kit, x, z, [0, n], x < 420 ? ring + 2 : tunnel + 2, 7)
  cage(kit, 380, 491.5, [0, -1], ring + 2, 7)
  for (const z of [453, 466]) hang(kit, 391, z, -1.9, -2.5, 11, .48, pale)
  // The old way out, darker than the rest.
  cage(kit, 523.6, 541, [1, 0], tunnel + 2.1, 9, amber)
  cage(kit, 541, 569, [-1, 0], -1.3, 7, amber)
  // Bare bulbs show the way through the ducts.
  for (const [x, y, z] of [[420.6, -3.86, 463], [448, -3.46, 463], [469, -3.81, 457]] as const) {
    const at = new Vector3(mx(x), y, mz(z))
    kit.glow(at, .04)
    kit.shine(at.clone().setY(y - .08), 1.6, .05, pale, down)
    kit.shine(at.clone().setY(y - .08), .3, .05, pale)
  }
}
