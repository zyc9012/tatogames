import type { Point, Solid } from '../maps/geometry.ts'
import { around } from './broadphase.ts'
import { ceilingAt, clamp, floorAt, radius, slide } from './collision.ts'

export const tick = 1 / 64
export const runSpeed = 5.6
export const walkSpeed = 2.4
export const aimSpeed = 3.35
export const crouchSpeed = 1.95
export const standingHeight = 1.78
export const stepHeight = .24
export const crouchHeight = 1.21
export const jumpSpeed = 5.2
export const gravity = 14
export const jumpHeight = jumpSpeed ** 2 / (2 * gravity)
const friction = 6.5
const groundAcceleration = 50
const airAcceleration = 4.5
// From the rungs to the middle of a body that holds on to them.
const hang = radius + .03
// How long letting go of a ladder keeps the hands off it.
const letGo = .4

// A fall hurts as much as one from the same height in CS2, which goes by the
// speed at the end of it in inches: nothing up to 5.3 m, and death from 15.7 m.
export function fallDamage(height: number) {
  const speed = Math.sqrt(2 * 800 * Math.max(0, height) / .0254)
  return Math.floor(Math.max(0, speed - 580) * 1.25 * 100 / (1100 - 580))
}

export type Start = Point & { yaw: number }

export interface Movement {
  forward: number
  right: number
  jump: boolean
  walk: boolean
  crouch: boolean
}

// Where a body is as seen from a ladder: out from its rungs and to the side.
function before({ x0, z0, x1, z1 }: Solid, facing: { x: number, z: number }, p: Point) {
  return facing.x ? { out: (p.x - (facing.x > 0 ? x1 : x0)) * facing.x, side: p.z - (z0 + z1) / 2, half: (z1 - z0) / 2 }
    : { out: (p.z - (facing.z > 0 ? z1 : z0)) * facing.z, side: p.x - (x0 + x1) / 2, half: (x1 - x0) / 2 }
}

export class Player {
  position: Point
  yaw: number
  pitch = 0
  height = standingHeight
  grounded = true
  stride = 0
  speed = 0
  private vx = 0
  private vz = 0
  private vy = 0
  // Whether the steps are kept quiet on purpose, and how hard the last tick
  // ended on the ground, in metres a second.
  walking = false
  impact = 0
  // The highest point since the feet left the ground, and how far below it
  // they came down in the last tick.
  private apex = 0
  fallen = 0
  private stairOffset = 0
  private ladder: Solid | undefined
  private climb = 0
  private hands = 0

  constructor(start: Start) {
    this.position = { x: start.x, y: start.y, z: start.z }
    this.yaw = start.yaw
  }

  // The height at which the body is seen to stand. Steps take the feet up at
  // once, but the body only gradually.
  get level() { return this.position.y + this.stairOffset }

  get eye() {
    const { x, z } = this.position
    return { x, y: this.level + this.height - .17, z }
  }

  get velocity() {
    return { x: this.vx, y: this.vy, z: this.vz }
  }

  get crouch() {
    return clamp((standingHeight - this.height) / (standingHeight - crouchHeight), 0, 1)
  }

  // The ladder that the body hangs on.
  get climbing() { return this.ladder }

  // How loud and lively the steps are. Climbing counts as running.
  get pace() { return this.ladder ? Math.abs(this.climb) : this.speed }

  settle(level: number) { this.stairOffset = level - this.position.y }

  look(dx: number, dy: number) {
    this.yaw += dx
    this.pitch = clamp(this.pitch + dy, -1.48, 1.48)
  }

  private accelerate(input: Movement, aim: number, topSpeed: number) {
    // Apply ground drag even under power. Below walking speed a constant
    // braking force brings the player to rest instead of creeping forever.
    let speed = this.speed
    if (this.grounded && speed > 0) {
      speed = Math.max(0, speed - Math.max(walkSpeed, speed) * friction * tick)
      this.vx *= speed / this.speed
      this.vz *= speed / this.speed
    }

    const { forward, right } = input
    const length = Math.hypot(forward, right)
    if (!length) return
    const sin = Math.sin(this.yaw)
    const cos = Math.cos(this.yaw)
    const east = (forward * sin + right * cos) / length
    const south = (right * sin - forward * cos) / length
    const upright = input.walk ? walkSpeed : topSpeed + (aimSpeed - topSpeed) * aim
    const limit = (upright + (crouchSpeed - upright) * this.crouch) * Math.min(1, length)

    // Thrust acts along the requested heading, not towards a replacement
    // velocity. A turn keeps lateral inertia; opposing thrust adds to drag.
    const along = this.vx * east + this.vz * south
    const acceleration = this.grounded ? groundAcceleration : airAcceleration
    const impulse = clamp(limit - along, 0, acceleration * tick)
    this.vx += east * impulse
    this.vz += south * impulse

    // Steering cannot build extra speed, nor can changing stance in midair
    // erase momentum inherited at takeoff.
    const cap = Math.max(limit, speed)
    const steered = Math.hypot(this.vx, this.vz)
    if (steered > cap) {
      this.vx *= cap / steered
      this.vz *= cap / steered
    }
  }

  // As in CS2, crouching in the air draws the legs up as far as the head comes
  // down, so that they clear a higher edge. Stretched again, they end on what
  // is below them. None of it changes how far the body falls.
  private drawUp(world: readonly Solid[], by: number) {
    const p = this.position, y = by < 0 ? Math.max(floorAt(world, p, 0), p.y + by) : p.y + by
    this.apex += y - p.y
    p.y = y
  }

  // How hard the player pushes into the rungs, and how much of that goes up:
  // what they look at decides, so looking down and walking on climbs down.
  private push({ x, z }: { x: number, z: number }, { forward, right }: Movement) {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    const ahead = cos * z - sin * x, aside = -cos * x - sin * z
    return {
      into: forward * ahead + right * aside,
      up: forward * (ahead * Math.cos(this.pitch) + Math.sin(this.pitch)) + right * aside,
    }
  }

  // Take hold of a ladder: from the front by walking into it, or by walking
  // off the floor that it leads to. A jump past the edge is a free fall.
  private grip(world: readonly Solid[], input: Movement, fallen: boolean) {
    const p = this.position
    if (this.hands > 0) return
    for (const s of around(world, p.x, p.z)) {
      if (!s.facing) continue
      const { out, side, half } = before(s, s.facing, p)
      if (out < 0 || out > hang + (fallen ? .2 : .08) || Math.abs(side) > half + (fallen ? .2 : .1)) continue
      if (fallen ? Math.abs(p.y - s.top) > .3 : p.y < s.bottom - .5 || p.y > s.top - .3) continue
      const { into, up } = this.push(s.facing, input)
      if (!fallen && (into < .5 || (this.grounded && up <= .1))) continue
      this.ladder = s
      this.grounded = false
      this.vx = this.vy = this.vz = this.speed = 0
      p.y = Math.min(p.y, s.top)
      return
    }
  }

  // Climb for one tick. The walking code takes over at either end.
  private hangOn(world: readonly Solid[], ladder: Solid, facing: { x: number, z: number }, input: Movement) {
    const p = this.position
    if (input.jump) {
      this.ladder = undefined
      this.hands = letGo
      this.apex = p.y
      this.vx = facing.x * walkSpeed
      this.vz = facing.z * walkSpeed
      this.speed = walkSpeed
      return false
    }

    const { out, side, half } = before(ladder, facing, p)
    // One climbs as fast as one runs, and quietly as fast as one walks.
    this.climb = clamp(3 * this.push(facing, input).up, -1, 1) * (input.walk || input.crouch ? walkSpeed : runSpeed)
    const ease = 3 * tick
    const back = clamp(hang - out, -ease, ease)
    const across = clamp(clamp(side, .1 - half, half - .1) - side, -ease, ease)
    slide(world, p, facing.x * back + (facing.x ? 0 : across), facing.z * back + (facing.x ? across : 0), this.height, 0)
    this.stride += Math.abs(this.climb) * tick * 2.4

    const floor = floorAt(world, p, 0)
    const y = Math.min(p.y + this.climb * tick, ceilingAt(world, p) - this.height)
    if (y >= ladder.top) {
      // Lean over the last rung, onto the floor behind it.
      p.x -= facing.x * (hang - radius + .06)
      p.z -= facing.z * (hang - radius + .06)
      p.y = ladder.top
    } else if (y <= floor && this.climb <= 0) p.y = floor
    else {
      p.y = Math.max(floor, y)
      return true
    }
    this.ladder = undefined
    this.climb = 0
    this.grounded = true
    return true
  }

  move(world: readonly Solid[], input: Movement, aim = 0, topSpeed = runSpeed) {
    const p = this.position
    this.fallen = this.impact = 0
    this.walking = input.walk
    const height = Math.min(ceilingAt(world, p) - p.y, input.crouch ? crouchHeight : standingHeight)
    const change = clamp(height - this.height, -tick * 4, tick * 4)
    this.height += change
    if (!this.ladder && (!this.grounded || input.jump)) this.drawUp(world, -change / 2)

    this.hands = Math.max(0, this.hands - tick)
    if (!this.ladder) this.grip(world, input, false)
    if (this.ladder?.facing && this.hangOn(world, this.ladder, this.ladder.facing, input)) {
      this.stairOffset *= .77
      return
    }
    const footing = this.grounded && !input.jump

    this.accelerate(input, aim, topSpeed)
    if (input.jump && this.grounded) {
      this.grounded = false
      this.vy = jumpSpeed
      this.apex = p.y
    }

    const start = { ...p }
    const step = this.grounded ? stepHeight : 0
    const { vx, vz } = this
    const travel = (step: number) => {
      p.x = start.x
      p.z = start.z
      slide(world, p, vx * tick, vz * tick, this.height, step)
      this.vx = (p.x - start.x) / tick
      this.vz = (p.z - start.z) / tick
      this.speed = Math.hypot(this.vx, this.vz)
    }
    travel(step)

    // When landing uphill the ramp can rise past last tick's feet before
    // gravity is applied. Include that horizontal travel in the floor query.
    let floor = floorAt(world, p, step || this.speed * tick)
    // The underside of a tread just above the feet is no ceiling.
    const above = () => ceilingAt(world, floor > p.y ? { ...p, y: floor } : p)
    let ceiling = above()

    // A step too low to stand on is a wall. Slide along it.
    if (step && Number.isFinite(floor) && floor > ceiling - this.height + 1e-5) {
      travel(0)
      floor = floorAt(world, p, step)
      ceiling = above()
    }

    // A jump from stacked cargo can reach the top of a perimeter parapet.
    // Reject horizontal travel beyond the last solid, not the jump itself.
    // A body rising under a low ceiling fills the gap exactly, give or take
    // rounding, and must still be able to walk on.
    if (!Number.isFinite(floor) || floor > ceiling - this.height + 1e-5) {
      p.x = start.x
      p.z = start.z
      this.vx = this.vz = this.speed = 0
      floor = floorAt(world, p, step)
      ceiling = ceilingAt(world, p)
    }

    this.vy -= gravity * tick
    const next = p.y + this.vy * tick
    if (next <= floor || (this.grounded && p.y - floor < .21)) {
      // Smooth only small stair risers, never jumps or landing at a new level.
      if (!this.grounded) {
        this.impact = Math.max(0, -this.vy)
        this.fallen = this.apex - floor
      } else if (Math.abs(p.y - floor) > .05) this.stairOffset += p.y - floor

      p.y = floor
      this.vy = 0
      this.grounded = true
      this.stride += this.speed * tick * 1.95
    } else {
      if (this.grounded) this.apex = p.y
      this.grounded = false
      // Whatever a body is caught under never pushes it through the floor.
      p.y = Math.max(floor, Math.min(ceiling - this.height, next))
      this.apex = Math.max(this.apex, p.y)
      if (p.y < next) this.vy = 0
      if (footing) this.grip(world, input, true)
    }
    this.stairOffset *= .77
  }
}
