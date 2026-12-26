import { attacks } from './attacks.ts'
import { ballRadius, type Point } from './ball.ts'
import { halfLength, halfWidth, heading, hoopX, type Side } from './court.ts'
import type { GearId } from './gear.ts'
import type { Hoop } from './hoops.ts'
import { rideSpeed, type Prop } from './props.ts'
import type { AttackId, Traits } from './roster.ts'

export type Action =
  'free' | 'pass' | 'jump' | 'shoot' | 'dunk' | 'hang' | 'charge' | 'grab' | 'attack' | 'spin' | 'stagger' | 'down' | 'rise' |
  // Standing on a teammate's shoulders
  'aloft'

export interface Input { x: number; z: number; run: boolean; shoot: boolean; pass: boolean; shove: boolean }
export const idle: Input = { x: 0, z: 0, run: false, shoot: false, pass: false, shove: false }

// Players fall faster than the ball, which keeps high jumps snappy.
export const gravity = 22
// How much faster running is than walking.
const runRatio = 1.4
// Metres per running step, and how far past the third one a skill can still be fired.
const stepLength = 1.25
const grace = 2.1
// Take-off speed of a second jump, as a share of the first.
const secondJump = 0.8
export const playerRadius = 0.34

// Seconds each grounded action lasts before control returns.
const lasts = { pass: 0.2, spin: 0.38, stagger: 0.55, down: 0.95, rise: 0.36, hang: 0.34 }

// How much of a player's speed they can steer with, and how quickly (m/s²).
const control: Record<Action, readonly [number, number]> = {
  free: [1, 42], pass: [0.75, 30], spin: [1.18, 46], jump: [1, 6], shoot: [0.6, 5],
  dunk: [0, 0], hang: [0, 0], charge: [0, 0], grab: [0, 0], aloft: [0, 0], attack: [0, 13], stagger: [0, 10], down: [0, 8], rise: [0, 20],
}

export interface Stats {
  points: number
  dunks: number
  threes: number
  assists: number
  boards: number
  steals: number
  blocks: number
}

// One leap at the rim. Cannonballs start further out and cannot be stopped.
export interface Leap {
  from: { x: number; y: number; z: number }
  to: { x: number; z: number }
  seconds: number
  // The hoop being dunked on.
  hoop: Hoop
  cannonball: boolean
  // Walks up through the air one step at a time, to set the ball in gently.
  stairs: boolean
  // An alley-oop leaves the ground without the ball and meets it on the way.
  oop: boolean
  // Thrown by a teammate, in a higher arc, and perhaps to grab the hoop rather than dunk.
  flung?: boolean
  steal?: boolean
}

export const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export class Player {
  readonly index: number
  readonly side: Side
  readonly traits: Traits
  // What they have on, which only the cup hands out.
  readonly gear: readonly GearId[]
  // Scales top speed. Easier opponents run a little slower.
  pace = 1
  // Scales the take-off of every jump.
  spring = 1
  // Seconds left of running to a catchy tune.
  pep = 0

  x = 0
  y = 0
  z = 0
  vx = 0
  vy = 0
  vz = 0
  // Heading in radians: 0 faces +z (the camera) and π/2 faces +x.
  facing = 0

  action: Action = 'free'
  // Seconds since the action began.
  t = 0
  leap: Leap | null = null

  // A hoop being carried, and one being hung from.
  hoop: Hoop | null = null
  grip: Hoop | null = null
  // Something from the crowd in their hands, around their arms and under their feet.
  prop: Prop | null = null
  ring: Prop | null = null
  ride: Prop | null = null

  // The teammate on their shoulders, the one whose shoulders they stand on, and where the
  // one in charge of the pair wants the legs to go.
  above: Player | null = null
  below: Player | null = null
  steer = { x: 0, z: 0 }

  // 1 dribbles with the right hand, -1 with the left. A crossover slides between them.
  hand = 1
  toHand = 1
  // One bounce per unit, starting at the hand.
  dribble = 0

  // Seconds until the next shove or spin.
  cooldown = 0
  // Seconds left in which an inbounding player cannot be shoved.
  shield = 0
  // A shove connects, and a jump contests a shot, at most once.
  struck = false
  // Running rather than walking. A jump remembers how it was started.
  running = false
  // Metres covered since the run began, or since the last chance to use a skill passed.
  runUp = 0
  // Speed over the floor at take-off, which the jump carries through the air.
  private launch = 0
  // Seconds from take-off to the top of the current jump.
  peak = 0
  // Thrown up by the drain, high enough to dunk on the top board.
  soaring = false
  // Metres run across wet tiles without a break.
  slide = 0
  // The attack under way, or the last one.
  attack: AttackId = 'shove'
  // Seconds left in a crouch, after landing or getting up.
  crouch = 0
  // Jumps made in the air since leaving the floor.
  flaps = 0
  // Shooting for the top hoop rather than the lowest board.
  high = false

  stats: Stats = { points: 0, dunks: 0, threes: 0, assists: 0, boards: 0, steals: 0, blocks: 0 }

  constructor(index: number, side: Side, traits: Traits, gear: readonly GearId[] = []) {
    this.index = index
    this.side = side
    this.traits = traits
    this.gear = gear
  }

  wears(id: GearId) {
    return this.gear.includes(id)
  }

  // Whether every jump in the air has been used up.
  get leapt() {
    return this.flaps >= (this.wears('kite') ? 2 : 1)
  }

  // How far from the top of a jump a release still counts as perfect, in seconds.
  get knack() {
    return this.wears('watch') ? 0.09 : 0.04
  }

  // Metres per second at a run.
  get topSpeed() {
    return (5 + 0.32 * this.traits.speed) * this.pace * (this.pep > 0 ? 1.13 : 1)
  }

  get walkSpeed() {
    return this.topSpeed / runRatio
  }

  get steps() {
    return Math.min(3, Math.floor(this.runUp / stepLength))
  }

  // Seconds the current action takes. Grit shortens every stumble and fall.
  get length() {
    const { action, leap } = this
    if (leap) return leap.seconds
    if (action === 'attack') return attacks[this.attack].lasts
    if (!(action in lasts)) return 1
    const slow = this.standing ? 1 : 1.24 - 0.08 * this.traits.grit
    const warm = this.wears('thermos') && (action === 'down' || action === 'rise') ? 0.5 : 1
    return lasts[action as keyof typeof lasts] * slow * warm
  }

  // Whether enough steps have landed for a skill.
  get primed() {
    return this.steps >= (this.wears('socks') ? 2 : 3)
  }

  get jumpSpeed() {
    return (8 + 0.2 * this.traits.hops) * this.spring
  }

  // Seconds from take-off to the top of a jump, the ideal release for a shot.
  get apex() {
    return this.jumpSpeed / gravity
  }

  // The highest ball this player can touch right now.
  get reach() {
    return this.y + this.traits.height * (this.action === 'jump' ? 1.27 : 1.05) + ballRadius
  }

  get standing() {
    return this.action !== 'stagger' && this.action !== 'down' && this.action !== 'rise'
  }

  distance(to: { x: number; z: number }) {
    return Math.hypot(to.x - this.x, to.z - this.z)
  }

  bearing(to: { x: number; z: number }) {
    return Math.atan2(to.x - this.x, to.z - this.z)
  }

  // Signed angle between the player's heading and a point.
  offAxis(to: { x: number; z: number }) {
    return turn(this.facing, this.bearing(to))
  }

  // Ready for a tip-off: on their feet at a spot, with empty hands.
  line(x: number, z: number) {
    this.begin('free')
    Object.assign(this, {
      x, z, y: 0, vx: 0, vy: 0, vz: 0, facing: heading(this.side) * Math.PI / 2,
      hoop: null, cooldown: 0, shield: 0, running: false, runUp: 0, soaring: false, slide: 0,
      crouch: 0, flaps: 0, pep: 0, prop: null, ring: null, ride: null, above: null, below: null,
    })
  }

  // Ends a team-up, from either end of it.
  part() {
    if (this.above) this.above.below = null
    if (this.below) this.below.above = null
    this.above = this.below = null
  }

  begin(action: Action) {
    const top = this.above
    if (this.below ? action !== 'aloft' : action !== 'free') this.part()
    // Without shoulders under them, whoever was on top starts to fall.
    if (top && !top.below) top.begin('jump')

    this.action = action
    this.t = 0
    this.struck = false
    if (action !== 'dunk') this.leap = null
    if (action !== 'hang' && action !== 'grab') this.grip = null
    // Only standing still on it and passing from it keep someone on a trolley.
    if (action !== 'free' && action !== 'pass') this.ride?.release(this.vx, 0, this.vz)
  }

  jump(action: 'jump' | 'shoot') {
    this.begin(action)
    this.soaring = false
    this.flaps = 0
    this.takeOff(this.jumpSpeed)
  }

  // How high a second jump would carry the feet from here.
  get secondLift() {
    return this.y + (this.jumpSpeed * secondJump) ** 2 / (2 * gravity)
  }

  // Jumps again in mid-air, a little lower and in any direction.
  jumpAgain(action: 'jump' | 'shoot', { x, z }: Input) {
    this.begin(action)
    this.flaps++
    const push = Math.hypot(x, z)
    if (push > 0.1) {
      const speed = Math.max(this.walkSpeed * 0.9, Math.hypot(this.vx, this.vz))
      this.vx = x / push * speed
      this.vz = z / push * speed
    }
    this.takeOff(this.jumpSpeed * secondJump)
  }

  // Lifted by the drain, keeping hold of whatever they carry.
  blast(speed: number) {
    this.begin('jump')
    this.soaring = true
    this.flaps = Infinity
    this.takeOff(speed)
  }

  private takeOff(speed: number) {
    this.launch = Math.hypot(this.vx, this.vz)
    this.vy = speed
    this.peak = speed / gravity
  }

  // Applies steering, gravity and turning. Leaps follow their own path in the match.
  move(input: Input, dt: number, holding: boolean, focus: { x: number; z: number }) {
    const airborne = this.y > 0
    const [grip, response] = this.action === 'attack' && airborne ? [0, 1.5] : control[this.action]
    const push = Math.hypot(input.x, input.z)
    const scale = push > 1 ? 1 / push : 1
    const flying = this.action === 'jump' || this.action === 'shoot'
    const riding = this.ride !== null
    if (!flying) this.running = input.run && push > 0.5 && !riding && (this.action === 'free' || this.action === 'pass')

    // In the air a player keeps the speed they left the floor with, and can only bend it.
    const load = this.above ? 0.85 : holding ? 0.94 : this.hoop || this.prop || this.ring ? 0.88 : 1
    const ground = riding ? rideSpeed : (this.running ? this.topSpeed : this.walkSpeed) * load
    const top = grip * (flying ? Math.max(2.4, this.launch) : ground)
    // Anyone faster than a walk skids: they stop and turn more slowly.
    const skidding = !flying && Math.hypot(this.vx, this.vz) > this.walkSpeed * 1.06
    // Wheels take their time to speed up, turn and stop.
    const hold = riding ? 10 : flying && push < 0.1 ? 1 : skidding ? Math.min(response, 22) : response

    // Up aims a shot at the top hoop, so it does not also carry the shooter across the court.
    const aiming = this.action === 'shoot' && this.high
    const ax = input.x * scale * top - this.vx
    const az = (aiming ? 0 : input.z * scale * top) - this.vz
    const change = Math.hypot(ax, az)
    if (change > 0) {
      const share = Math.min(1, hold * dt / change)
      this.vx += ax * share
      this.vz += az * share
    }

    this.x += this.vx * dt
    this.z += this.vz * dt

    // Keep counting steps while running. A missed chance starts the count again.
    if (this.running) {
      this.runUp += Math.hypot(this.vx, this.vz) * dt
      if (this.runUp > stepLength * 3 + grace) this.runUp = 0
    } else if (!flying) this.runUp = 0

    // Run in the direction of travel, square up for a shot, and otherwise watch the play.
    let aim = this.facing
    if (this.action === 'shoot') aim = this.bearing({ x: heading(this.side) * hoopX, z: 0 })
    else if (this.action === 'free' || this.action === 'jump') {
      aim = push > 0.1 ? Math.atan2(input.x, input.z) : this.bearing(focus)
      // A trolley points the way it rolls.
      if (riding) aim = Math.hypot(this.vx, this.vz) > 0.6 ? Math.atan2(this.vx, this.vz) : this.facing
    }
    this.facing += turn(this.facing, aim) * (1 - Math.exp(-15 * dt))
  }

  // Returns true on the step the player lands.
  fall(dt: number) {
    if (this.y <= 0 && this.vy <= 0) return false
    this.y += this.vy * dt - gravity * dt * dt / 2
    this.vy -= gravity * dt
    if (this.y > 0) return false

    this.y = 0
    this.vy = 0
    return true
  }

  // Where a carried hoop or prop is held: at the waist, or overhead for a throw.
  carryHoop(): Point {
    const throwing = this.action === 'shoot'
    const forward = throwing ? 0.12 : 0.4
    // Hugged closer against a wall, so that it never pokes through.
    const inside = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value))
    return {
      x: inside(this.x + Math.sin(this.facing) * forward, halfLength - 0.1),
      y: this.y + this.traits.height * (throwing ? 1.16 : 0.58),
      z: inside(this.z + Math.cos(this.facing) * forward, halfWidth - 0.1),
    }
  }

  // Where the ball sits while this player has it.
  carry(): Point {
    const sin = Math.sin(this.facing)
    const cos = Math.cos(this.facing)
    const { height } = this.traits
    const place = (side: number, up: number, forward: number) => ({
      x: this.x + sin * forward - cos * side,
      y: this.y + up,
      z: this.z + cos * forward + sin * side,
    })

    if (this.action === 'shoot') {
      const lift = Math.min(1, this.t / 0.13)
      return place(0.09, height * (0.62 + 0.52 * lift), 0.34 - 0.12 * lift)
    }

    if (this.action === 'dunk' && this.leap) {
      // Cocked behind the head, then thrown forward and down through the rim.
      const swing = Math.min(1, Math.max(0, (this.t / this.leap.seconds - 0.62) / 0.38))
      return place(0.16 * (1 - swing), height * (1.06 + 0.07 * Math.sin(swing * Math.PI)), -0.1 + 0.72 * swing)
    }

    if (this.ride) return place(0, height * 0.55 + 0.2, 0.3)
    if (this.action === 'spin' || this.action === 'stagger' || this.action === 'charge') return place(0.1, height * 0.55, 0.32)
    if (this.y > 0) return place(0.05, height * 0.86, 0.3)

    // The ball speeds up on the way down and leaves the floor just as fast.
    const s = 1 - Math.abs(1 - 2 * this.dribble)
    const top = height * 0.5
    return place(0.36 * this.hand, top - (top - ballRadius) * (0.55 * s + 0.45 * s * s), 0.32)
  }
}
