import { clamp } from './collision.ts'
import { tick } from './player.ts'

// How a gun shoots, in the figures of CS2: degrees for the recoil, tangents for
// how far shots stray, and seconds for how long the hands take to recover.
export interface Handling {
  // The seed makes the way of the spray, which is the same every time. Each shot
  // kicks up to `turn` to either side, with a strength that can vary.
  seed: number
  turn: number
  kick: number
  vary: number
  // What even a gun in a vice strays, and what each stance and each shot adds.
  spread: number
  crouch: number
  stand: number
  fire: number
  move: number
  // In the air: all the time, at the start of a jump and at its top.
  jump: number
  leap: number
  apex?: number
  land: number
  ladder: number
  // Crouching and standing, and the same after a number of shots.
  recovery: readonly [number, number]
  sustained?: readonly [number, number]
  after?: readonly [number, number]
  scoped?: { kick: number, vary: number, crouch: number, stand: number, land: number }
}

// `penetration` is the share of a hit that armor lets through. `bullet` holds the
// figures of CS2, which decide how far it goes through walls and people.
export const m4a4 = {
  slot: 'primary', name: 'M4A4', automatic: true, capacity: 30, interval: .09, reloadTime: 2.05, drawTime: .46,
  damage: { head: 98, body: 35, legs: 25 }, penetration: .74, bullet: { damage: 33, power: 2 }, noise: 54,
  handling: {
    seed: 38965, turn: 70, kick: 23, vary: 0, spread: .0006, crouch: .0041, stand: .0049, fire: .007, move: .13788,
    jump: .09727, leap: .09441, land: .000192, ladder: .110994,
    recovery: [.2421, .338941], sustained: [.332888, .466044], after: [2, 5],
  },
} as const

export const ak47 = {
  slot: 'primary', name: 'AK-47', automatic: true, capacity: 30, interval: .1, reloadTime: 2.2, drawTime: .48,
  damage: { head: 124, body: 41, legs: 30 }, penetration: .82, bullet: { damage: 36, power: 2 }, noise: 58,
  handling: {
    seed: 223, turn: 70, kick: 30, vary: 0, spread: .0006, crouch: .00481, stand: .00641, fire: .0078, move: .17506,
    jump: .14076, leap: .10094, land: .000242, ladder: .14,
    recovery: [.305257, .368], sustained: [.419728, .506], after: [2, 5],
  },
} as const

export const awp = {
  slot: 'primary', name: 'AWP', automatic: false, capacity: 5, interval: 1.455, reloadTime: 3, drawTime: .72,
  // Nominal horizontal angles for hip fire and the two scope stops.
  zoomFov: [90, 40, 10],
  damage: { head: 180, body: 122, legs: 78 }, penetration: .9, bullet: { damage: 115, power: 2.5 }, noise: 72,
  handling: {
    seed: 4100, turn: 20, kick: 78, vary: 15, spread: .0002, crouch: .0606, stand: .0808, fire: .05385, move: .17648,
    jump: .13383, leap: .17286, land: .000307, ladder: .1365, recovery: [.24671, .34539],
    scoped: { kick: 25, vary: 2, crouch: .0015, stand: .002, land: .0001 },
  },
} as const

export const usp = {
  slot: 'secondary', name: 'USP', automatic: false, capacity: 12, interval: .17, reloadTime: 1.35, drawTime: .28,
  damage: { head: 92, body: 31, legs: 23 }, penetration: .5, bullet: { damage: 35, power: 1 }, noise: 32,
  handling: {
    seed: 5426, turn: 0, kick: 29, vary: 0, spread: .0025, crouch: .00368, stand: .0049, fire: .071, move: .01387,
    jump: .09448, leap: .0966, land: .000191, ladder: .13832, recovery: [.291277, .349532],
  },
} as const

export const desertEagle = {
  slot: 'secondary', name: 'Desert Eagle', automatic: false, capacity: 7, interval: .225, reloadTime: 1.75, drawTime: .36,
  damage: { head: 130, body: 54, legs: 39 }, penetration: .84, bullet: { damage: 53, power: 2 }, noise: 50,
  handling: {
    seed: 1454, turn: 60, kick: 48.2, vary: 18, spread: .002, crouch: .00218, stand: .0042, fire: .07223, move: .0481,
    jump: .04055, leap: .54882, apex: .33155, land: .000043, ladder: .152, recovery: [.449927, .8112],
  },
} as const

export const firearms = {
  [usp.name]: usp, [desertEagle.name]: desertEagle, [ak47.name]: ak47,
  [m4a4.name]: m4a4, [awp.name]: awp,
}

export type WeaponName = keyof typeof firearms
export type WeaponSpec = typeof firearms[WeaponName]

// Fractions of one AWP cycle shared by the bolt animation, brass and sound.
export const boltEject = .47
export const boltLock = .76

// Even numbers from 0 to 1 that only depend on the seed: the generator of Park
// and Miller, shuffled as by Bays and Durham.
function draws(seed: number) {
  const limit = 2147483647, next = (n: number) => n * 16807 % limit
  const table: number[] = []
  let state = seed
  for (let i = 39; i >= 0; i--) {
    state = next(state)
    if (i < 32) table[i] = state
  }
  let last = table[0]!
  return () => {
    state = next(state)
    const k = Math.floor(last / 2 ** 26)
    last = table[k]!
    table[k] = state
    return last / limit
  }
}

// Which way each shot of a spray kicks, clockwise from straight up, and how
// fast, in radians. Automatic fire swings from side to side instead of jumping,
// and its first shots kick less.
function pattern(handling: Handling, automatic: boolean, { kick, vary }: { kick: number, vary: number }) {
  const random = draws(handling.seed), about = (range: number) => (2 * random() - 1) * range
  let turn = 0, size = 0
  return Array.from({ length: 64 }, (_, i) => {
    const share = automatic && i ? .55 : 1
    turn += (about(handling.turn) - turn) * share
    size += (kick + about(vary) - size) * share
    const damped = automatic ? Math.min(1, .75 + i / 16) : 1
    return { turn: turn * Math.PI / 180, size: size * damped * Math.PI / 180 }
  })
}

const patterns = new Map<WeaponSpec, ReturnType<typeof pattern>[]>()
export function kicks(spec: WeaponSpec, aim: number) {
  let both = patterns.get(spec)
  if (!both) {
    const handling: Handling = spec.handling
    patterns.set(spec, both = [handling, handling.scoped ?? handling].map(mode => pattern(handling, spec.automatic, mode)))
  }
  return both[aim >= .75 ? 1 : 0]!
}

export class Firearm {
  readonly spec: WeaponSpec
  ammo: number
  lastShot = -1
  private nextShot = 0

  constructor(spec: WeaponSpec) {
    this.spec = spec
    this.ammo = spec.capacity
  }

  get hasScope() { return this.spec.name === 'AWP' }

  // The action belongs to the gun. Switching or dropping it cannot reset the lockout.
  boltProgress(time: number) {
    return this.hasScope ? clamp(1 - (this.nextShot - time) / this.spec.interval, 0, 1) : 1
  }

  fire(time: number, pressed: boolean) {
    if (!this.ammo || time < this.nextShot || (!this.spec.automatic && !pressed)) return false

    // Preserve fractional cadence across a burst, but always run a full bolt cycle.
    const carry = !this.hasScope && time - this.nextShot < tick
    this.nextShot = (carry ? this.nextShot : time) + this.spec.interval
    this.lastShot = time
    this.ammo--
    return true
  }
}
