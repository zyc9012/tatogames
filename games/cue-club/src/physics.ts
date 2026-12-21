import { clamp, closestPoint, cueLine, headSpot, onCloth, poolTable, radius, type Point, type Table } from './table.ts'

const tick = 1 / 240
const diameter = 2 * radius
const gravity = 9.81
const slideDrag = 0.2 * gravity
const rollDrag = 0.017 * gravity
const cueSpinResponse = 1.875
const autoLift = 35 * Math.PI / 180
const maxCueSlope = Math.tan(autoLift)
const maxCueRise = Math.sin(autoLift)
const shaftClearance = 0.009

export const maxSpin = 0.54
export const maxSpeed = 9.5
export const maxElevation = 80 * Math.PI / 180
export const offTable = -1
export const defaultSpinStrength = 1

export function validSpinStrength(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 2
}

// All jaw segments lie outside the cushion rectangle. If even the most
// offset shaft can clear its nearest edge, the entire tip circle is usable.
function clearOfCushions(cue: Point, table: Table) {
  const edge = Math.min(table.halfWidth - Math.abs(cue.x), table.halfLength - Math.abs(cue.z))
  return (edge - table.radius * maxSpin) * maxCueSlope >= table.cueClearance - table.radius * (1 - maxSpin)
}

export function clearOfObstacles(cue: Point, table: Table, balls: readonly Ball[]) {
  if (!clearOfCushions(cue, table)) return false

  // Even a tip offset towards the obstacle cannot reach it beyond this distance.
  const reach = (table.radius * (1 + maxSpin) + shaftClearance) / maxCueRise
  return balls.every(b => !b.id || b.pocket !== null || (b.x - cue.x) ** 2 + (b.z - cue.z) ** 2 >= reach ** 2)
}

// Slice each rear ball, expanded by the shaft clearance, in the vertical
// plane through the tip. Side spin shifts the plane, not the shot direction.
export function* rearObstacles(cue: Point, angle: number, side: number, table: Table, balls: readonly Ball[]) {
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  const clearance = table.radius + shaftClearance
  for (const other of balls) {
    if (!other.id || other.pocket !== null) continue
    const dx = other.x - cue.x
    const dz = other.z - cue.z
    const behind = dz * cos - dx * sin
    const lateral = dx * cos + dz * sin - side * table.radius
    if (behind <= 0 || Math.abs(lateral) >= clearance) continue

    yield { behind, rise: Math.sqrt(clearance ** 2 - lateral ** 2) }
  }
}

export function minimumTop(cue: Point, angle: number, side = 0, table = poolTable, balls: readonly Ball[] = []) {
  let floor = -maxSpin
  if (!clearOfCushions(cue, table)) {
    const { distance } = cueLine(cue, angle, side, table)
    floor = (table.cueClearance - distance * maxCueSlope) / table.radius - 1
  }

  // Unlike a rail edge, a round ball needs clearance perpendicular to
  // the inclined shaft: top * radius + behind * sin(lift) >= rise.
  for (const { behind, rise } of rearObstacles(cue, angle, side, table, balls)) {
    floor = Math.max(floor, (rise - behind * maxCueRise) / table.radius)
  }
  return clamp(floor, maxSpin)
}

export interface Direction {
  angle: number
  side: number
  top: number
  elevation?: number
  spinStrength?: number
}

export interface Shot extends Direction {
  speed: number
}

export interface Ball extends Point {
  id: number
  vx: number
  vz: number
  // Clearance above the cloth, not the height of the centre.
  height: number
  vy: number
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
    id, x, z, vx: 0, vz: 0, height: 0, vy: 0, rollX: 0, rollZ: 0, side: 0,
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
  return b.vx !== 0 || b.vz !== 0 || b.height !== 0 || b.vy !== 0 ||
    b.rollX !== 0 || b.rollZ !== 0 || b.side !== 0
}

function rebound(aim: Direction, speed: number, table: Table) {
  if (table.snooker) return 0

  // Off-centre hits divert the downward impulse into spin. The bed absorbs
  // the first part of the impact energy, so soft or shallow hits stay down.
  const centred = Math.max(0, 1 - (aim.side ** 2 + aim.top ** 2) / maxSpin ** 2)
  const down = speed * Math.sin(aim.elevation ?? 0) * centred
  return 0.3 * Math.sqrt(Math.max(0, down ** 2 - 2.8 ** 2))
}

function launch(cue: Ball, shot: Shot, table: Table) {
  const { angle, speed, top, side, elevation = 0, spinStrength = defaultSpinStrength } = shot
  if (!Number.isFinite(angle) || !(speed > 0 && speed <= maxSpeed) ||
    !(elevation >= 0 && elevation <= maxElevation) || !(Math.hypot(side, top) <= maxSpin + 1e-8) ||
    !validSpinStrength(spinStrength)) throw new RangeError('Invalid shot')

  const horizontal = Math.cos(elevation) * speed
  // Squirt comes from shaft deflection, not the player's spin multiplier.
  const heading = angle - 0.05 * side
  cue.vx = Math.sin(heading) * horizontal
  cue.vz = -Math.cos(heading) * horizontal
  cue.vy = rebound(shot, speed, table)

  // Tilting the spin axis converts some side into lateral roll. Cloth
  // friction bends the path towards that roll only while the ball slides.
  const spin = cueSpinResponse * spinStrength * speed
  const lateral = side * Math.sin(elevation)
  cue.rollX = spin * (top * Math.sin(angle) + lateral * Math.cos(angle))
  cue.rollZ = spin * (-top * Math.cos(angle) + lateral * Math.sin(angle))
  cue.side = spin * side * Math.cos(elevation)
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
function approach(x: number, z: number, vx: number, vz: number, r: number, y = 0, vy = 0) {
  const toward = x * vx + z * vz + y * vy
  if (toward <= 1e-10) return Infinity

  const gap = x * x + z * z + y * y - r * r
  const discriminant = toward * toward - gap * (vx * vx + vz * vz + vy * vy)
  if (discriminant <= 0) return Infinity

  return Math.max(0, gap / (toward + Math.sqrt(discriminant)))
}

interface Contact {
  time: number
  ball: Ball
  other?: Ball
  rail?: number
  pocket?: number
  landing?: boolean
}

function firstContact(balls: Ball[], remaining: number, table: Table) {
  const { halfWidth, halfLength, radius, rails, pockets } = table
  const diameter = 2 * radius
  let hit: Contact | undefined
  let time = remaining

  for (const a of balls) {
    if (a.pocket !== null || (!a.vx && !a.vz && !a.vy)) continue

    if (a.vy < 0 && a.height + a.vy * time <= 0) {
      time = -a.height / a.vy
      hit = { ball: a, time, landing: true }
    }

    for (const b of balls) {
      if (b.pocket !== null || b === a || (b.id < a.id && (b.vx || b.vz || b.vy))) continue

      const t = approach(b.x - a.x, b.z - a.z, a.vx - b.vx, a.vz - b.vz, diameter, b.height - a.height, a.vy - b.vy)
      if (t < time) {
        time = t
        hit = { ball: a, other: b, time }
      }
    }

    if (Math.abs(a.x) + Math.abs(a.vx) * time < halfWidth - radius &&
      Math.abs(a.z) + Math.abs(a.vz) * time < halfLength - radius) continue

    // At low speed the rounded shelf can draw a ball a few mm farther in.
    const rollIn = 0.13 * radius * Math.max(0, 1 - Math.hypot(a.vx, a.vz) / 0.65)
    for (const [index, p] of pockets.entries()) {
      const t = approach(p.x - a.x, p.z - a.z, a.vx, a.vz, p.drop + rollIn)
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

function land(cue: Ball) {
  cue.height = 0
  cue.vy = cue.vy < -0.65 ? -0.22 * cue.vy : 0
}

function travel(b: Ball, seconds: number) {
  b.x += b.vx * seconds
  b.z += b.vz * seconds
  b.height = Math.max(0, b.height + b.vy * seconds)
}

// Power isn't known until the forward stroke. Trace a reference stroke
// without rotating or modifying any ball in the actual game.
export function aimedContact(balls: Ball[], aim: Direction, table = poolTable) {
  if (balls[0]!.pocket !== null || balls.some(b => b.pocket === null && moving(b))) return null
  const cue = { ...balls[0]! }
  // Use a firm reference only if its apex could clear a full ball.
  const height = rebound(aim, 7, table) ** 2 / (2 * gravity)
  launch(cue, { ...aim, speed: height >= 2 * table.radius ? 7 : 3.5 }, table)
  const targets = balls.slice()
  targets[0] = cue

  // A centre hit at this pace rolls farther than the diagonal. A steep
  // or spinning shot can stop short or even reverse before making contact.
  const straight = !cue.vy && !aim.side && !aim.top && (aim.elevation ?? 0) <= Math.PI / 4
  const interval = straight ? 2 * Math.hypot(table.halfWidth, table.halfLength) / Math.hypot(cue.vx, cue.vz) : tick
  while (moving(cue)) {
    if (cue.vy || cue.height) cue.vy -= gravity * tick
    let left = interval
    while (left > 1e-10) {
      const hit = firstContact(targets, left, table)
      const dt = hit?.time ?? left
      travel(cue, dt)
      left -= dt
      if (hit?.landing) land(cue)
      else if (hit?.other) return { target: hit.other, cue }
      else if (hit || straight) return null
    }
    if (!cue.height && !cue.vy) cloth(cue)
  }
  return null
}

export interface ObjectPath extends Point {
  target: Ball
}

// The cue is leaving the collision. Trace only the struck ball's first
// leg, using the same cut-induced throw and pocket jaws as a real shot.
export function objectPath(balls: Ball[], aim: Direction, table: Table): ObjectPath | null {
  const contact = aimedContact(balls, aim, table)
  if (!contact) return null

  const { target, cue } = contact
  const probe = { ...target }
  collide([cue, probe], { ball: cue, other: probe, time: 0 }, table)

  const speed = Math.hypot(probe.vx, probe.vz)
  if (speed < 1e-8) return null
  probe.vx /= speed
  probe.vz /= speed
  const others = balls.filter(b => b.id && b !== target)
  const hit = firstContact([probe, ...others], 2 * Math.hypot(table.halfWidth, table.halfLength), table)
  if (!hit || hit.time <= 1e-7) return null

  return { target, x: target.x + hit.time * probe.vx, z: target.z + hit.time * probe.vz }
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
      if (a === b || b.pocket !== null || b.height) continue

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

  // Clearing the cushion is a scratch, with no descent into a pocket.
  const out = !b && a.height > table.railHeight
  if (hit.pocket !== undefined || out) {
    a.pocket = out ? offTable : hit.pocket!
    if (out) a.fall = 1
    return { type: 'pocket', ball: a.id, target: a.pocket, speed: Math.hypot(a.vx, a.vz) }
  }

  if (b && (a.height || b.height)) {
    // Only the cue can jump. The bed absorbs the downward component
    // of the impulse on the object ball, so its effective inverse mass
    // along the normal is 1 - ny² rather than 1.
    const [cue, object] = a.height ? [a, b] : [b, a]
    const nx = (object.x - cue.x) / (2 * table.radius)
    const nz = (object.z - cue.z) / (2 * table.radius)
    const ny = -cue.height / (2 * table.radius)
    const speed = (cue.vx - object.vx) * nx + (cue.vz - object.vz) * nz + cue.vy * ny
    const impulse = 1.95 * speed / (2 - ny * ny)
    cue.vx -= impulse * nx
    cue.vz -= impulse * nz
    cue.vy -= impulse * ny
    object.vx += impulse * nx
    object.vz += impulse * nz
    return { type: 'ball', ball: cue.id, target: object.id, speed, clusterSize: 2 }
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

  // Rubber loses more energy on a hard bank. The shorter jaw facings
  // absorb soft grazes but can still rattle a firm shot out of the throat.
  const jaw = table.rails[hit.rail!]!.jaw
  const restitution = jaw ? 0.55 + 0.25 * speed / (speed + 1) : 0.84 - 0.14 * speed / (speed + 3)
  push(a, undefined, nx, nz, speed * (1 + restitution))
  return { type: 'rail', ball: a.id, target: hit.rail!, speed }
}

export class Simulation {
  readonly table: Table
  balls: Ball[]
  moving = false
  readonly headCrossings = new Set<number>()
  cueCrossedHead = false
  private pending = 0

  constructor(balls = rack(), table = poolTable) {
    this.balls = balls
    this.table = table
  }

  strike(shot: Shot) {
    const cue = this.balls[0]!

    if (this.moving || cue.pocket !== null) throw new Error('Cue ball is not ready')
    if (shot.top < minimumTop(cue, shot.angle, shot.side, this.table, this.balls) - 1e-8) {
      throw new RangeError('Invalid shot')
    }

    launch(cue, shot, this.table)
    this.moving = true
    this.cueCrossedHead = false
    this.headCrossings.clear()
    this.pending = 0
  }

  advance(seconds: number, onHit: (hit: Hit) => void) {
    this.pending += seconds

    while (this.moving && this.pending + 1e-10 >= tick) {
      this.pending -= tick
      let remaining = tick
      const cue = this.balls[0]!
      if (cue.pocket === null && (cue.vy || cue.height)) cue.vy -= gravity * tick

      // A break can transfer momentum through several rows in a single tick.
      while (remaining > 1e-10) {
        const contact = firstContact(this.balls, remaining, this.table)
        const dt = contact?.time ?? remaining

        for (const b of this.balls) {
          if (b.pocket !== null || (!b.vx && !b.vz && !b.vy)) continue
          const z = b.z
          travel(b, dt)
          // A massé can cross the head string and return without hitting a rail.
          if (!this.table.snooker && b.id && z <= headSpot && b.z > headSpot) this.headCrossings.add(b.id)
          if (!b.id && b.z <= headSpot) this.cueCrossedHead = true
        }

        remaining -= dt
        if (contact?.landing) land(cue)
        else if (contact) onHit(collide(this.balls, contact, this.table))
      }

      for (const b of this.balls) {
        if (!moving(b)) continue

        if (b.pocket !== null) {
          b.fall = Math.min(1, b.fall + tick / 0.23)
        } else {
          turn(b, tick, this.table.radius)
          if (!b.height && !b.vy) cloth(b)
        }
      }

      this.moving = this.balls.some(moving)
    }
  }
}
