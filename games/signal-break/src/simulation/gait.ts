import { clamp } from './collision.ts'

// How a body walks. Lengths are in metres, angles in radians. A way is the
// direction of travel as seen from the way the body looks, positive to the left.
export interface Gait {
  speed: number
  stepLength: number
  // Whether the way leads before the hips (1), beside them (0) or behind (-1).
  facing: number
  crouch: number
  // Metres that the ground rises per metre along the way.
  rise: number
}

// The joint at the ball of a boot: its distance along the way from a point
// below the hip and its height. `pitch` is positive with the toes down, and
// `flex` is how far the toes bend against the sole.
export interface Footing {
  ahead: number
  height: number
  pitch: number
  flex: number
  // Where the boot last stood and where it will stand next.
  from: number
  to: number
}

// How far the ankle is behind and above that joint, its height in a boot that
// stands flat, and its distance from either end of the sole.
export const sole = { back: .132, up: .072, flat: .031, heel: .217, tip: .125 }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function smoothstep(value: number, low: number, high: number) {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}

// From the standing pose at 0 to the full gait at 1.
export function pace(speed: number) {
  return smoothstep(speed, 0, 1.3)
}

// The hips turn towards the way of travel as far as the aim allows, or away
// from it to walk backwards. A body at rest stands with its left foot forward.
export function hipsAt(speed: number, way: number) {
  const turn = (angle: number) => clamp(.75 * angle, -.95, .75)
  const back = way - Math.sign(way) * Math.PI
  return lerp(-.31, lerp(turn(way), turn(back), smoothstep(Math.abs(way), 1.65, 1.95)), pace(speed))
}

// From one landing to the next. A faster run takes longer steps as well as
// quicker ones, and a slope shortens them.
export function stepLengthAt({ speed, facing, crouch, rise }: Omit<Gait, 'stepLength'>) {
  return (.42 + .193 * speed) * (.9 + .1 * facing) * (1 - .2 * crouch) * (1 - .35 * Math.abs(rise))
}

// The ground that passes below a boot while it stands.
function support({ speed, stepLength, facing, crouch, rise }: Gait) {
  const length = speed < 2.4 ? lerp(.5, .8, speed / 2.4) : .72 + .08 * clamp((5.6 - speed) / 3.2, 0, 1) ** 2
  return Math.min(length * (.66 + .34 * Math.max(0, facing) ** 2) * (1 - .4 * crouch) * (1 - .5 * Math.abs(rise)), 1.3 * stepLength)
}

// The share of a cycle of two steps for which a boot stands. In a run that is
// less than half, and both are in the air in between.
export function contact(gait: Gait) {
  return support(gait) / (2 * gait.stepLength)
}

// A boot lands on its heel, carries the body, rolls over the ball and swings
// through below a bent knee. The cycle counts from landing to landing.
export function footing(cycle: number, gait: Gait): Footing {
  const { speed, stepLength, facing, crouch, rise } = gait
  const phase = cycle - Math.floor(cycle)
  const length = support(gait), stand = contact(gait)
  const run = clamp((speed - 2.4) / 3.2, 0, 1), onward = Math.max(0, facing)
  // Walking backwards, a boot lands on its toes and leaves from the heel.
  const roll = (.3 + .7 * facing) * Math.min(1, speed / 2)
  const land = -lerp(.3, .1, run) * roll, leave = .8 * roll
  // The ankle stands below the hip, not the ball, and further ahead below a
  // body that bends forward or climbs a slope.
  const middle = .01 - .07 * (1 - facing) + .13 * crouch * facing + (rise > 0 ? .5 : .1) * rise

  let ahead, pitch, flex, from, to, lift = 0
  if (phase < stand) {
    const t = phase / stand
    ahead = from = to = length * (.5 - t)
    pitch = land * Math.max(0, 1 - t / .25) ** 2 + leave * Math.max(0, (t - .4) / .6) ** 2
    flex = Math.max(0, pitch)
  } else {
    const t = (phase - stand) / (1 - stand)
    const passed = 2 * stepLength - length
    const high = lerp(.3, lerp(.9, 1.25, run), onward) * Math.min(1, speed / 2)
    // The boot takes part of its speed over the ground into the air and back,
    // so the leg swings a little past both ends of the support.
    ahead = length * (t * t * (3 - 2 * t) - .5) - passed * t * (1 - t) * (.3 * (1 - t) - .45 * t)
    pitch = lerp(lerp(leave, high, smoothstep(t, 0, .3)), land, smoothstep(t, .36, .92))
    flex = Math.max(0, leave) * (1 - smoothstep(t, 0, .3))
    // The curve peaks at 1, a little after the middle.
    lift = (.02 + .12 * run * (.5 + .5 * onward)) * 6.45 * t ** 1.5 * (1 - t) ** 1.2
    from = -length / 2 - passed * t
    to = length / 2 + passed * (1 - t)
  }

  // Whichever end of the sole is lower clears the ground.
  const edge = Math.max(0, sole.heel * Math.sin(-pitch), sole.tip * Math.sin(pitch - flex))
  return { ahead: ahead + middle, height: sole.flat + edge + lift, pitch, flex, from: from + middle, to: to + middle }
}
