import { board, halfLength, halfWidth, heading, hoopX, rimRadius, rimTube } from './court.ts'
import type { Hoop } from './hoops.ts'

export const ballRadius = 0.17
export const ballGravity = 10.5

// How much of the wind a thrower makes up for.
export const allowance = 0.62

export type Flight = 'loose' | 'pass' | 'shot'
// 'skim' is a planned skip off the floor in the middle of a shot.
export type Surface = 'floor' | 'wall' | 'rim' | 'board' | 'skim'
export type Hit = (surface: Surface, speed: number) => void

export interface Point { x: number; y: number; z: number }

// One stretch of a planned path. It flies under gravity, or glides straight at a steady speed.
export interface Leg {
  to: Point
  seconds: number
  glide?: boolean
  // What it touches at the end.
  touch?: Surface
}

export class Ball {
  x = 0
  y = ballRadius
  z = 0
  vx = 0
  vy = 0
  vz = 0

  flight: Flight = 'loose'
  // Seconds since the ball last left a player's hands.
  age = 0
  // Whether it has hit anything since then, so a swish can be told apart.
  touched = false
  // The planned stretch under way, the seconds left of it, and what comes after.
  leg: Leg | null = null
  private left = 0
  private route: Leg[] = []

  // Air pushing on it in free flight, in m/s². The court owns this.
  wind = { x: 0, z: 0 }
  // Thrown so well that no wind bends it, until it hits something.
  private steady = false

  // Seconds of drag left while the net slows a made shot.
  private net = 0
  private stuck = 0

  get speed() {
    return Math.hypot(this.vx, this.vy, this.vz)
  }

  // Sends the ball along the arc that reaches a point after the given time. Players lean
  // into the wind, but never quite enough.
  launch(to: Point, seconds: number, flight: Flight) {
    this.vx = (to.x - this.x) / seconds - this.wind.x * seconds / 2 * allowance
    this.vz = (to.z - this.z) / seconds - this.wind.z * seconds / 2 * allowance
    this.vy = (to.y - this.y) / seconds + ballGravity * seconds / 2
    this.release(flight)
  }

  // Takes the ball along a planned path, whatever the wind. Things can only get in the way
  // on the last stretch, which is ordinary flight.
  follow(route: readonly Leg[], flight: Flight) {
    this.release(flight)
    this.steady = true
    this.route = [...route]
    this.nextLeg()
  }

  private nextLeg() {
    const leg = this.route.shift()!
    const { to, seconds, glide } = leg
    this.vx = (to.x - this.x) / seconds
    this.vz = (to.z - this.z) / seconds
    this.vy = (to.y - this.y) / seconds + (glide ? 0 : ballGravity * seconds / 2)
    this.leg = this.route.length ? leg : null
    this.left = seconds
  }

  release(flight: Flight) {
    this.flight = flight
    this.age = 0
    this.touched = false
    this.steady = false
    this.leg = null
    this.net = 0
    this.stuck = 0
  }

  // Drops a dunked ball through the net, which takes the pace off it. Without
  // that it would bounce back over everyone's reach.
  sink(end: number, rim: number) {
    this.release('loose')
    Object.assign(this, { x: end * hoopX, y: rim - 0.12, z: 0, vx: 0, vy: -3.6, vz: 0 })
    this.net = 0.32
    this.touched = true
  }

  // Where free flight would take the ball, ignoring the hoops and walls.
  at(seconds: number): Point {
    if (this.leg?.glide) {
      const t = Math.min(seconds, this.left)
      return { x: this.x + this.vx * t, y: this.y + this.vy * t, z: this.z + this.vz * t }
    }
    return {
      x: this.x + this.vx * seconds,
      y: Math.max(ballRadius, this.y + this.vy * seconds - ballGravity * seconds * seconds / 2),
      z: this.z + this.vz * seconds,
    }
  }

  // Advances the free ball and returns the hoop it dropped through, if any.
  step(dt: number, hit: Hit, hoops: readonly Hoop[]): Hoop | null {
    const before = this.y
    this.age += dt

    if (this.leg) {
      const { to, glide, touch } = this.leg
      this.left -= dt
      this.x += this.vx * dt
      this.y += this.vy * dt - (glide ? 0 : ballGravity * dt * dt / 2)
      this.z += this.vz * dt
      if (!glide) this.vy -= ballGravity * dt
      if (this.left > 0) return null

      const { speed } = this
      Object.assign(this, to)
      this.nextLeg()
      if (touch) hit(touch, speed)
      return null
    }

    // Exact for constant gravity, so a launched arc really passes its target.
    this.x += this.vx * dt
    this.y += this.vy * dt - ballGravity * dt * dt / 2
    this.z += this.vz * dt
    this.vy -= ballGravity * dt
    if (this.y > 0.5 && !(this.steady && !this.touched)) {
      this.vx += this.wind.x * dt
      this.vz += this.wind.z * dt
    }

    if (this.net > 0) {
      this.net -= dt
      this.vx *= Math.exp(-14 * dt)
      this.vz *= Math.exp(-14 * dt)
      this.vy = Math.max(this.vy, -3.6)

      // The net also funnels the ball to the middle, so it falls cleanly into the hoop below.
      const center = 1 - Math.exp(-11 * dt)
      this.x += (Math.sign(this.x) * hoopX - this.x) * center
      this.z -= this.z * center
    }

    this.ground(dt, hit)
    this.walls(hit)

    if (Math.abs(this.x) < 7.6 || this.y < 1.9 || this.y > 6.4) return null

    const end = this.x > 0 ? 1 : -1
    this.backboard(end, hit)
    const rims = hoops.filter(hoop => hoop.perch && heading(hoop.perch.side) === end)
    for (const hoop of rims) this.rim(end, hoop.y, hit)

    // The ball can settle between the rim and the board. Tip it back into play.
    this.stuck = this.speed < 0.7 ? this.stuck + dt : 0
    if (this.stuck > 0.4) {
      this.stuck = 0
      this.vx = -end * 1.8
      this.vy = 2.2
      this.vz = this.z < 0 ? -0.8 : 0.8
    }

    const inside = Math.hypot(this.x - end * hoopX, this.z) < rimRadius
    // Something grown across a hoop turns the ball away, and gives a little each time.
    const lid = inside && rims.find(hoop => hoop.shut && before >= hoop.y + 0.1 && this.y < hoop.y + 0.1)
    if (lid) {
      const speed = -this.vy
      Object.assign(this, { y: lid.y + 0.1, vx: this.vx * 0.4 - end * 1.7, vy: Math.max(1.8, speed * 0.5) })
      this.net = 0
      this.touched = true
      lid.knock()
      hit('rim', speed)
      return null
    }

    const passed = inside && rims.find(hoop => !hoop.shut && before >= hoop.y && this.y < hoop.y)
    if (!passed) return null

    this.net = 0.32
    return passed
  }

  private ground(dt: number, hit: Hit) {
    if (this.y >= ballRadius) return
    this.y = ballRadius
    if (this.vy >= 0) return

    const speed = -this.vy
    const bounces = speed > 0.9
    const grip = bounces ? 0.88 : Math.exp(-1.2 * dt)
    this.vy = bounces ? speed * 0.74 : 0
    this.vx *= grip
    this.vz *= grip

    if (!bounces) return
    this.touched = true
    hit('floor', speed)
  }

  private walls(hit: Hit) {
    const x = halfLength - ballRadius
    const z = halfWidth - ballRadius

    if (Math.abs(this.x) > x) {
      this.x = Math.sign(this.x) * x
      if (this.vx * this.x > 0) {
        this.touched = true
        hit('wall', Math.abs(this.vx))
        this.vx *= -0.64
      }
    }

    if (Math.abs(this.z) > z) {
      this.z = Math.sign(this.z) * z
      if (this.vz * this.z > 0) {
        this.touched = true
        hit('wall', Math.abs(this.vz))
        this.vz *= -0.64
      }
    }
  }

  private backboard(end: number, hit: Hit) {
    const near = Math.min(end * board.x, end * (board.x + board.depth))

    this.collide({
      x: Math.min(near + board.depth, Math.max(near, this.x)),
      y: Math.min(board.top, Math.max(board.bottom, this.y)),
      z: Math.min(board.halfWidth, Math.max(-board.halfWidth, this.z)),
    }, ballRadius, 0.64, 'board', hit)
  }

  private rim(end: number, height: number, hit: Hit) {
    const dx = this.x - end * hoopX
    const distance = Math.hypot(dx, this.z)
    if (distance < 1e-6) return

    this.collide({
      x: end * hoopX + dx / distance * rimRadius,
      y: height,
      z: this.z / distance * rimRadius,
    }, ballRadius + rimTube, 0.5, 'rim', hit)
  }

  // Bounces the ball off the closest point of a surface.
  private collide(point: Point, reach: number, bounce: number, surface: Surface, hit: Hit) {
    const nx = this.x - point.x
    const ny = this.y - point.y
    const nz = this.z - point.z
    const distance = Math.hypot(nx, ny, nz)
    if (distance >= reach || distance < 1e-6) return

    const push = (reach - distance) / distance
    this.x += nx * push
    this.y += ny * push
    this.z += nz * push

    const approach = (this.vx * nx + this.vy * ny + this.vz * nz) / distance
    if (approach >= 0) return

    const impulse = -(1 + bounce) * approach / distance
    this.vx += nx * impulse
    this.vy += ny * impulse
    this.vz += nz * impulse
    this.touched = true
    if (approach < -0.4) hit(surface, -approach)
  }
}
