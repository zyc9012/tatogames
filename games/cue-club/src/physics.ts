import { clamp, closestPoint, cueLine, headSpot, onCloth, poolTable, radius, type Point, type Table } from './table.ts'

const tick = 1 / 240
const diameter = 2 * radius
const slideDrag = 0.2 * 9.81
const rollDrag = 0.017 * 9.81
const cueSpinResponse = 1.875
const maxCueSlope = Math.tan(35 * Math.PI / 180)

export const maxSpin = 0.54
export const maxSpeed = 9.5
export const defaultSpinStrength = 1

export function validSpinStrength(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 2
}

// Invert the rendered butt lift at 35 degrees for this particular shaft line.
export function minimumTop(cue: Point, angle: number, side = 0, table = poolTable) {
  const { distance } = cueLine(cue, angle, side, table)
  const height = table.cueClearance - distance * maxCueSlope
  return clamp(height / table.radius - 1, maxSpin)
}

export interface Shot {
  angle: number
  speed: number
  side: number
  top: number
  spinStrength?: number
}

export interface Ball extends Point {
  id: number
  vx: number
  vz: number
  rollX: number
  rollZ: number
  side: number
  rotation: [number, number, number, number]
  pocket: number | null
  fall: number
}

export interface Hit {
  type: 'ball' | 'rail' | 'pocket'
  ball: number
  target: number
  speed: number
  clusterSize?: number
}

export function ball(id: number, x: number, z: number): Ball {
  return {
    id, x, z, vx: 0, vz: 0, rollX: 0, rollZ: 0, side: 0,
    rotation: [0, 0, 0, 1], pocket: null, fall: 0,
  }
}

export function rack(numbers = [1, 10, 3, 4, 8, 14, 13, 6, 11, 2, 7, 9, 5, 15, 12]) {
  const diamond = numbers.length === 9
  const objects = packedBalls(numbers, -headSpot, radius, diamond)
  return [ball(0, 0, headSpot), ...objects].sort((a, b) => a.id - b.id)
}

export function packedBalls(numbers: number[], anchor: number, radius: number, diamond = false) {
  const balls: Ball[] = []
  const pitch = 2 * radius + 1e-8
  const rows = diamond ? [1, 2, 3, 2, 1] : [1, 2, 3, 4, 5]

  // The foot spot anchors the centre of a diamond but the apex of a triangle.
  for (const [row, width] of rows.entries()) {
    const z = anchor - (row - (diamond ? 2 : 0)) * pitch * Math.sqrt(3) / 2
    for (let i = 0; i < width; i++) {
      const id = numbers[balls.length]!
      balls.push(ball(id, (i - (width - 1) / 2) * pitch, z))
    }
  }

  return balls
}

export function canPlace(balls: Ball[], id: number, point: Point, table = poolTable) {
  return onCloth(point, table) && balls.every(b =>
    b.id === id || b.pocket !== null || Math.hypot(point.x - b.x, point.z - b.z) >= 2 * table.radius - 1e-9)
}

export function respot(balls: Ball[], behindHead = false) {
  for (const x of [0, -0.18, 0.18]) {
    for (let i = 0; i < balls.length; i++) {
      const offset = i * (diameter + 0.001)
      const cue = ball(0, x, headSpot + (behindHead ? radius + offset : -offset))
      if (canPlace(balls, 0, cue)) return cue
    }
  }

  throw new Error('No legal cue ball spot')
}

function moving(b: Ball) {
  if (b.pocket !== null) return b.fall < 1
  return b.vx !== 0 || b.vz !== 0 || b.rollX !== 0 || b.rollZ !== 0 || b.side !== 0
}

// Store angular speeds as rim speeds: R * (omega.z * -1, omega.x)
// equals (vx, vz) at pure roll. Side is R * omega.y.
function turn(b: Ball, seconds: number, radius: number) {
  const speed = Math.hypot(b.rollX, b.rollZ, b.side)
  if (!speed) return

  const half = speed * seconds / (2 * radius)
  const scale = Math.sin(half) / speed
  const x = b.rollZ * scale
  const y = b.side * scale
  const z = -b.rollX * scale
  const w = Math.cos(half)
  const [i, j, k, r] = b.rotation

  b.rotation[0] = w * i + x * r + y * k - z * j
  b.rotation[1] = w * j + y * r + z * i - x * k
  b.rotation[2] = w * k + z * r + x * j - y * i
  b.rotation[3] = w * r - x * i - y * j - z * k
}

function cloth(b: Ball) {
  const dx = b.vx - b.rollX
  const dz = b.vz - b.rollZ
  const slip = Math.hypot(dx, dz)

  // A solid sphere has I = 2mR²/5. Friction changes contact speed 3.5
  // times as fast as centre speed; switch to rolling at zero slip.
  const sliding = Math.min(tick, slip / (3.5 * slideDrag))
  if (slip > 0) {
    const impulse = sliding * slideDrag / slip
    b.vx -= dx * impulse
    b.vz -= dz * impulse
    b.rollX += 2.5 * dx * impulse
    b.rollZ += 2.5 * dz * impulse
  }

  if (sliding < tick) {
    const speed = Math.hypot(b.vx, b.vz)
    const loss = rollDrag * (tick - sliding)
    const scale = speed <= loss ? 0 : 1 - loss / speed
    b.vx *= scale
    b.vz *= scale
    b.rollX = b.vx
    b.rollZ = b.vz
  }

  b.side -= clamp(b.side, tick * (0.24 + Math.abs(b.side) * 0.55))
}

// First contact of a moving point with a circle. Use the smaller quadratic
// root in rational form so a tightly packed rack doesn't lose precision.
function approach(x: number, z: number, vx: number, vz: number, r: number) {
  const toward = x * vx + z * vz
  if (toward <= 1e-10) return Infinity

  const gap = x * x + z * z - r * r
  const discriminant = toward * toward - gap * (vx * vx + vz * vz)
  if (discriminant <= 0) return Infinity

  return Math.max(0, gap / (toward + Math.sqrt(discriminant)))
}

interface Contact {
  time: number
  ball: Ball
  other?: Ball
  rail?: number
  pocket?: number
}

function firstContact(balls: Ball[], remaining: number, table: Table) {
  const { halfWidth, halfLength, radius, rails, pockets } = table
  const diameter = 2 * radius
  let hit: Contact | undefined
  let time = remaining

  for (const a of balls) {
    if (a.pocket !== null || (!a.vx && !a.vz)) continue

    for (const b of balls) {
      if (b.pocket !== null || b === a || (b.id < a.id && (b.vx || b.vz))) continue

      const t = approach(b.x - a.x, b.z - a.z, a.vx - b.vx, a.vz - b.vz, diameter)
      if (t < time) {
        time = t
        hit = { ball: a, other: b, time }
      }
    }

    if (Math.abs(a.x) + Math.abs(a.vx) * time < halfWidth - radius &&
      Math.abs(a.z) + Math.abs(a.vz) * time < halfLength - radius) continue

    for (const [index, p] of pockets.entries()) {
      const t = approach(p.x - a.x, p.z - a.z, a.vx, a.vz, p.drop)
      if (t < time) {
        time = t
        hit = { ball: a, pocket: index, time }
      }
    }

    for (const [index, rail] of rails.entries()) {
      const { a: start, b: end, tx, tz, length } = rail
      const x = a.x - start.x
      const z = a.z - start.z
      const normal = x * tz - z * tx
      const speed = a.vz * tx - a.vx * tz
      if (Math.abs(normal) > radius + Math.abs(speed) * time) continue

      let t = Math.min(
        approach(-x, -z, a.vx, a.vz, radius),
        approach(end.x - a.x, end.z - a.z, a.vx, a.vz, radius),
      )

      if (normal * speed > 1e-10) {
        const face = Math.max(0, (normal - Math.sign(normal) * radius) / speed)
        const along = (x + face * a.vx) * tx + (z + face * a.vz) * tz
        if (along >= 0 && along <= length) t = Math.min(t, face)
      }

      if (t < time) {
        time = t
        hit = { ball: a, rail: index, time }
      }
    }
  }

  return hit
}

// Trace the stationary table at unit speed without moving the real cue ball.
// A cushion or pocket before the first object ball rules out a direct call.
export function aimedContact(balls: Ball[], angle: number, table = poolTable) {
  const cue = balls[0]!
  const probe = { ...cue, vx: Math.sin(angle), vz: -Math.cos(angle) }
  const targets = balls.slice()
  targets[0] = probe
  const hit = firstContact(targets, 2 * Math.hypot(table.halfWidth, table.halfLength), table)
  if (!hit?.other) return null

  return {
    target: hit.other,
    x: cue.x + probe.vx * hit.time,
    z: cue.z + probe.vz * hit.time,
  }
}

// The cue is leaving the collision. Trace only the struck ball's first
// leg, using the same cut-induced throw and pocket jaws as a real shot.
export function objectPath(balls: Ball[], angle: number, table: Table) {
  const contact = aimedContact(balls, angle, table)
  if (!contact) return null

  const { target, x, z } = contact
  const cue = { ...balls[0]!, vx: Math.sin(angle), vz: -Math.cos(angle) }
  const probe = { ...target }
  const nx = (target.x - x) / (2 * table.radius)
  const nz = (target.z - z) / (2 * table.radius)
  push(cue, probe, nx, nz, (cue.vx * nx + cue.vz * nz) * 0.975)

  const speed = Math.hypot(probe.vx, probe.vz)
  if (speed < 1e-8) return null
  probe.vx /= speed
  probe.vz /= speed
  const others = balls.filter(b => b.id && b !== target)
  const hit = firstContact([probe, ...others], 2 * Math.hypot(table.halfWidth, table.halfLength), table)
  if (!hit) return null

  // Keep a direction even when the target is frozen to another ball.
  const distance = Math.max(hit.time, 0.001)
  return { target, x: target.x + distance * probe.vx, z: target.z + distance * probe.vz }
}

function push(a: Ball, b: Ball | undefined, nx: number, nz: number, impulse: number) {
  // Tangential friction transfers side spin between balls and changes the
  // rebound angle at a cushion. The cushion nose sits above the equator.
  const slip = (a.vz - (b?.vz ?? 0)) * nx - (a.vx - (b?.vx ?? 0)) * nz - a.side - (b?.side ?? 0)
  const tangent = clamp(slip / (b ? 7 : 3.5), impulse * (b ? 0.045 : 0.16))
  const ix = impulse * nx - tangent * nz
  const iz = impulse * nz + tangent * nx

  a.vx -= ix
  a.vz -= iz
  a.side += 2.5 * tangent

  if (b) {
    b.vx += ix
    b.vz += iz
    b.side += 2.5 * tangent
  } else {
    a.rollX -= 0.55 * ix
    a.rollZ -= 0.55 * iz
  }
}

// Resolve touching groups together. Serial pairwise impulses would send most
// of a straight break down just one edge of the triangle.
function scatter(balls: Ball[], first: Ball, second: Ball, speed: number, diameter: number) {
  const group = new Set([first, second])
  const contacts = []

  for (const a of group) {
    for (const b of balls) {
      if (a === b || b.pocket !== null) continue

      const length = Math.hypot(b.x - a.x, b.z - a.z)
      if (length > diameter + 1e-7) continue
      group.add(b)
      if (b.id < a.id) continue

      contacts.push({ a, b, x: (b.x - a.x) / length, z: (b.z - a.z) / length, compression: 0, impulse: 0 })
    }
  }

  if (contacts.length === 1) {
    const { a, b, x, z } = contacts[0]!
    push(a, b, x, z, speed * 0.975)
    return group.size
  }

  // Sample the compression wave in units of 1/16 of a contact period.
  // Compute every normal force before updating any velocities.
  const stiffness = (Math.PI / 16) ** 2 / 2

  for (let i = 0; i < 16 * group.size; i++) {
    let loaded = false

    for (const pair of contacts) {
      const { a, b, x, z } = pair
      const closing = (a.vx - b.vx) * x + (a.vz - b.vz) * z
      pair.compression += closing
      pair.impulse = Math.max(0, pair.compression) * stiffness * (closing > 0 ? 1 : 0.9)
      if (pair.impulse > 0) loaded = true
    }

    if (!loaded) break
    for (const { a, b, x, z, impulse } of contacts) {
      if (impulse) push(a, b, x, z, impulse)
    }
  }

  return group.size
}

function collide(balls: Ball[], hit: Contact, table: Table): Hit {
  const { ball: a, other: b } = hit

  if (hit.pocket !== undefined) {
    a.pocket = hit.pocket
    return { type: 'pocket', ball: a.id, target: hit.pocket, speed: Math.hypot(a.vx, a.vz) }
  }

  const contact = b ?? closestPoint(a, table.rails[hit.rail!]!)
  const length = Math.hypot(contact.x - a.x, contact.z - a.z)
  const nx = (contact.x - a.x) / length
  const nz = (contact.z - a.z) / length
  const vx = a.vx - (b?.vx ?? 0)
  const vz = a.vz - (b?.vz ?? 0)
  const speed = vx * nx + vz * nz

  if (b) {
    const clusterSize = scatter(balls, a, b, speed, 2 * table.radius)
    return { type: 'ball', ball: a.id, target: b.id, speed, clusterSize }
  }

  push(a, undefined, nx, nz, speed * 1.81)
  return { type: 'rail', ball: a.id, target: hit.rail!, speed }
}

export class Simulation {
  readonly table: Table
  balls: Ball[]
  moving = false
  readonly headCrossings = new Set<number>()
  private pending = 0

  constructor(balls = rack(), table = poolTable) {
    this.balls = balls
    this.table = table
  }

  strike(shot: Shot) {
    const cue = this.balls[0]!
    const { spinStrength = defaultSpinStrength } = shot

    if (this.moving || cue.pocket !== null) throw new Error('Cue ball is not ready')
    if (!Number.isFinite(shot.angle) || !(shot.speed > 0 && shot.speed <= maxSpeed) ||
      !(Math.hypot(shot.side, shot.top) <= maxSpin + 1e-8) || !validSpinStrength(spinStrength) ||
      shot.top < minimumTop(cue, shot.angle, shot.side, this.table) - 1e-8) {
      throw new RangeError('Invalid shot')
    }

    // The cue sets initial rim speed per unit of tip offset, not the ball's rotational inertia.
    const spin = cueSpinResponse * spinStrength

    cue.vx = Math.sin(shot.angle) * shot.speed
    cue.vz = -Math.cos(shot.angle) * shot.speed
    cue.rollX = spin * shot.top * cue.vx
    cue.rollZ = spin * shot.top * cue.vz
    cue.side = spin * shot.side * shot.speed

    this.moving = true
    this.headCrossings.clear()
    this.pending = 0
  }

  advance(seconds: number, onHit: (hit: Hit) => void) {
    this.pending += seconds

    while (this.moving && this.pending + 1e-10 >= tick) {
      this.pending -= tick
      let remaining = tick

      // A break can transfer momentum through several rows in a single tick.
      while (remaining > 1e-10) {
        const contact = firstContact(this.balls, remaining, this.table)
        const dt = contact?.time ?? remaining

        for (const b of this.balls) {
          if (b.pocket !== null || (!b.vx && !b.vz)) continue
          b.x += b.vx * dt
          const z = b.z + b.vz * dt
          // A ball may cross the head string and rebound before the next frame.
          if (!this.table.snooker && b.id && b.z <= headSpot && z > headSpot) this.headCrossings.add(b.id)
          b.z = z
        }

        remaining -= dt
        if (contact) onHit(collide(this.balls, contact, this.table))
      }

      for (const b of this.balls) {
        if (!moving(b)) continue

        if (b.pocket !== null) {
          b.fall = Math.min(1, b.fall + tick / 0.23)
        } else {
          turn(b, tick, this.table.radius)
          cloth(b)
        }
      }

      this.moving = this.balls.some(moving)
    }
  }
}
