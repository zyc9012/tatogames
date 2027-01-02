import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { Distance } from './distance.ts'
import { digits, joints, type Digit, type Glove } from './glove.ts'

// How a hand takes hold of something. Everything is in the frame of the gear
// and in millimetres, except for the bends.
export interface Grip {
  left?: boolean
  // The hand before it adapts: how it lies, where its wrist is, its bends in the
  // order of a hold, and how many degrees it may turn from there.
  turn: Quaternion
  wrist: Vector3
  bends: readonly number[]
  loose: number
  // Places for the middle of some finger pads, and how much they count.
  pads: Partial<Record<Digit, readonly [place: Vector3, weight: number]>>
  // How much it counts that each digit touches the gear, and the palm.
  touch: Partial<Record<Digit, number>>
  palm: number
  // How deep the glove may give way.
  soft: number
}

export interface Fit {
  wrist: Vector3
  turn: Quaternion
  bends: number[]
}

// Bends of the thumb that look natural: spread, twist and its three joints.
const thumbLimits = [[-40, 40], [-45, 45], [-10, 50], [-6, 60], [-10, 65]] as const
const over = (value: number, low: number, high: number) => Math.max(0, low - value, value - high) ** 2

// Moves the wrist and bends the digits until they lie on the gear and not in it.
// Follows the slope of a cost, measured with small steps of each number.
export function solver(glove: Glove, distance: Distance, grip: Grip) {
  let seed = 7
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const some = <T>(list: readonly T[], count: number) =>
    list.map(item => [random(), item] as const).sort(([a], [b]) => a - b).slice(0, count).map(([, item]) => item)
  const { vertices } = glove
  const skin = some(vertices.filter(v => v.part !== 'Forearm' && (v.part !== 'Hand' || v.place.z < -.012)), 1400)
  const pads = joints.map(joint =>
    ({ ...joint, list: some(vertices.filter(v => v.part === joint.name && v.share > .5 && v.palmar > .5), 40) }))
  const palm = some(vertices.filter(v => v.part === 'Hand' && v.share > .7 && v.palmar > .35 && v.place.z < -.02), 220)

  const at = new Vector3(), rotation = new Matrix4()
  const unpack = (x: ArrayLike<number>): Fit => ({
    wrist: new Vector3(x[0], x[1], x[2]).add(grip.wrist),
    turn: new Quaternion().setFromEuler(new Euler(x[3]! * MathUtils.DEG2RAD, x[4]! * MathUtils.DEG2RAD, x[5]! * MathUtils.DEG2RAD))
      .multiply(grip.turn),
    bends: Array.from(x).slice(6),
  })
  // The left hand is the mirror image of the right one.
  const settle = (wrist: Vector3) => {
    if (grip.left) at.x *= -1
    return at.applyMatrix4(rotation).add(wrist)
  }
  const depth = (v: typeof vertices[number], wrist: Vector3) => {
    glove.locate(v, at)
    const { x, y, z } = settle(wrist)
    return distance(x, y, z)
  }

  function cost(x: ArrayLike<number>) {
    const { wrist, turn, bends } = unpack(x)
    glove.pose(bends)
    rotation.makeRotationFromQuaternion(turn)
    let sum = 0
    for (const v of skin) sum += 3 * Math.min(0, depth(v, wrist) + grip.soft) ** 2
    for (const { digit, root, list } of pads) {
      const weight = grip.touch[digit]
      if (!weight) continue
      const gaps = list.map(v => depth(v, wrist)).sort((a, b) => a - b), gap = (gaps[0]! + gaps[1]! + gaps[2]! + gaps[3]!) / 4
      sum += weight * (root ? .25 : 1) * Math.min(14, gap) ** 2 * .8
    }
    if (grip.palm) {
      const gaps = palm.map(v => depth(v, wrist)).sort((a, b) => a - b)
      sum += grip.palm * 6 * (gaps.slice(0, 50).reduce((total, gap) => total + gap, 0) / 50) ** 2
    }
    for (const digit of digits) {
      const [place, weight] = grip.pads[digit] ?? []
      if (!place) continue
      glove.pad(digit, at)
      sum += weight! * settle(wrist).distanceToSquared(place)
    }

    // The closer to how a hand lies by itself, the better.
    sum += (x[3]! ** 2 + x[4]! ** 2 + x[5]! ** 2) / grip.loose ** 2 * 6
    for (const [i, bend] of bends.entries()) {
      const aside = i < 2 || i > 4 && (i - 5) % 4 === 0
      sum += .01 * (bend - grip.bends[i]!) ** 2 * (aside ? 2 : 1)
    }
    for (const [i, [low, high]] of thumbLimits.entries()) sum += .3 * over(bends[i]!, low, high)
    for (let finger = 0; finger < 4; finger++) {
      const [spread, first, second, third] = bends.slice(5 + 4 * finger, 9 + 4 * finger) as [number, number, number, number]
      sum += .006 * (third - .6 * second) ** 2
      sum += .2 * (over(spread, -15, 15) + over(first, -4, 86) + over(second, 0, 100) + over(third, -3, 66))
      // Neighbours do not cross.
      if (finger) sum += .3 * Math.max(0, spread - bends[1 + 4 * finger]! - 1) ** 2
    }
    return sum
  }

  return {
    solve(rounds: number) {
      const x = Float64Array.from([0, 0, 0, 0, 0, 0, ...grip.bends])
      const mean = new Float64Array(x.length), power = new Float64Array(x.length)
      let best = Float64Array.from(x), lowest = cost(x)
      for (let round = 1; round <= rounds; round++) {
        const calm = round < rounds * .6 ? 1 : 1 - .93 * (round - rounds * .6) / (rounds * .4)
        for (let i = 0; i < x.length; i++) {
          const now = x[i]!, h = i < 3 ? .05 : .1
          x[i] = now + h
          const above = cost(x)
          x[i] = now - h
          const slope = (above - cost(x)) / (2 * h)
          x[i] = now
          mean[i] = .9 * mean[i]! + .1 * slope
          power[i] = .97 * power[i]! + .03 * slope ** 2
        }
        for (let i = 0; i < x.length; i++) {
          const pace = (i < 3 ? .6 : i < 6 ? .5 : 1.4) * calm
          x[i]! -= pace * (mean[i]! / (1 - .9 ** round)) / (Math.sqrt(power[i]! / (1 - .97 ** round)) + 1e-6)
        }
        const now = cost(x)
        if (now < lowest) [lowest, best] = [now, Float64Array.from(x)]
      }
      return unpack(best)
    },
    // Where the glove lies deepest in the gear, and how far each fingertip is from it.
    measure({ wrist, turn, bends }: Fit) {
      glove.pose(bends)
      rotation.makeRotationFromQuaternion(turn)
      let deepest = 0, part = ''
      for (const v of vertices) {
        if (v.part === 'Forearm') continue
        const gap = depth(v, wrist)
        if (gap < deepest) [deepest, part] = [gap, v.part]
      }
      const tips = pads.filter(({ name }) => name.endsWith('3'))
      return { deepest, part, gaps: tips.map(({ digit, list }) => [digit, Math.min(...list.map(v => depth(v, wrist)))] as const) }
    },
  }
}
