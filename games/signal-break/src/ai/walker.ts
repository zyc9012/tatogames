import type { Point, Solid } from '../maps/geometry.ts'
import { clamp, floorAt, slopeAt } from '../simulation/collision.ts'
import { hipsAt, stepLengthAt } from '../simulation/gait.ts'
import { jumpHeight, Player, runSpeed, stepHeight, tick } from '../simulation/player.ts'
import { routeLength, separation, type Navigation, type Obstruction, type Waypoint } from './navigation.ts'
import { sequence } from './random.ts'

export interface Assignment {
  map: Navigation
  posts: readonly Point[]
  first: number
  opening?: Point
  seed?: number
}

export interface Occupant {
  position: Point
  health?: number
  walker?: Walker | undefined
}

export interface Order {
  hold?: boolean
  crouch?: boolean
  look?: Point
  tracking?: number
  investigate?: Point
  reload: number
}

export function rifleHeight(crouch: number) {
  return 1.49 - .5 * crouch
}

// Where a body is seen, at its level rather than at the floor below it.
interface Pose extends Point {
  ground: number
  // From 0 with both feet on the ground to 1 at the top of a jump.
  air: number
  // How the ground rises there, with an eased start and end.
  riseX: number
  riseZ: number
  // The velocity that the legs have caught up with.
  vx: number
  vz: number
  yaw: number
  // Where the hips point as seen from there.
  hips: number
  pitch: number
  crouch: number
  stride: number
  stepLength: number
  reload: number
  // From 0 on the ground to 1 with hands and feet on a ladder.
  rungs: number
}

const stop = { forward: 0, right: 0, jump: false, walk: false, crouch: false }

function angle(delta: number) {
  return Math.atan2(Math.sin(delta), Math.cos(delta))
}

// Bias two approaching walkers to their own right. Ignore people on a
// different storey and leave static collision resolution to Player.move.
function steer(body: Player, dx: number, dz: number, speed: number, crowd: readonly Occupant[]) {
  const length = Math.hypot(dx, dz)
  const x = dx / length, z = dz / length
  let east = x * speed, south = z * speed
  for (const other of crowd) {
    const p = other.position
    if (p === body.position || other.health === 0 || Math.abs(p.y - body.position.y) > 1.55) continue
    const u = p.x - body.position.x, v = p.z - body.position.z
    const separation = Math.hypot(u, v)
    if (separation < .98) {
      const push = (.98 - separation) * 6 / Math.max(.01, separation)
      east -= u * push
      south -= v * push
    }
    const ahead = x * u + z * v, side = x * v - z * u
    if (ahead < 0 || ahead > Math.min(2.3, length + .5) || Math.abs(side) > 1.1) continue

    const evade = Math.min(1, 1.1 - Math.abs(side)) * (2.3 - ahead) * 2.3
    const turn = side > .12 ? -evade : evade
    const brake = Math.max(0, 1.5 - ahead) * evade
    east -= x * brake + z * turn
    south -= z * brake - x * turn
  }

  // Counter the sideways momentum before a tight turn, not after hitting
  // the far door leaf. The same acceleration and drag apply as for a player.
  const velocity = body.velocity
  body.yaw = Math.atan2(east - velocity.x * .55, -south + velocity.z * .55)
  return Math.min(speed, Math.hypot(east, south)) / runSpeed
}

// How far the legs are drawn up in the air. A wall that only passes below is no
// ground to reach for, and stepping off a ledge does not pull them up at once.
function drawnUp(world: readonly Solid[], { grounded, position: p, velocity: v }: Player, ground: number, before: number) {
  if (grounded) return 0
  const next = floorAt(world, { x: p.x + v.x * .15, y: p.y, z: p.z + v.z * .15 }, 0)
  const height = clamp((p.y - Math.min(ground, next)) / jumpHeight, 0, 1)
  return before + clamp((v.y > 0 ? Math.max(before, height) : height) - before, -9 * tick, 6 * tick)
}

export class Walker {
  readonly body: Player
  previous: Pose
  current: Pose
  goal: Point
  private readonly assignment: Assignment
  private route: Waypoint[]
  private readonly random: () => number
  private recent: Point[] = []
  private best = Infinity
  private blocked = 0
  private retry = false
  private rest = 0
  private vault: 'align' | 'run' | 'crate' | 'sill' | 'fall' | 'hop' | 'rungs' | undefined
  private clue: Point | undefined

  get crossing() { return !!this.vault }

  constructor(origin: Point, assignment: Assignment) {
    this.assignment = assignment
    this.random = sequence((assignment.seed ?? assignment.first) + 1)
    // Start facing down the actual opening route and reuse it on the first tick.
    this.clue = assignment.opening
    const goal = this.clue ?? assignment.posts[assignment.first]
    if (!goal) throw new Error(`Missing patrol post ${assignment.first}`)
    this.goal = goal
    const route = assignment.map.route(origin, this.goal)
    if (!route) throw new Error(`Unreachable patrol post ${assignment.first}`)
    this.route = route
    const next = route[0]!
    const yaw = Math.atan2(next.x - origin.x, next.z - origin.z)
    this.body = new Player({ ...origin, yaw: Math.PI - yaw })
    this.current = {
      ...this.body.position, ground: origin.y, air: 0, riseX: 0, riseZ: 0, vx: 0, vz: 0, yaw, pitch: 0,
      crouch: 0, stride: 0, stepLength: .45, hips: hipsAt(0, 0), reload: 0, rungs: 0,
    }
    this.previous = this.current
  }

  // Be somewhere else at once.
  place(at: Point, yaw: number) {
    Object.assign(this.body.position, { x: at.x, y: at.y, z: at.z })
    this.body.yaw = Math.PI - yaw
    this.current = this.previous = { ...this.current, x: at.x, y: at.y, z: at.z, ground: at.y, yaw }
  }

  private plan(crowd: readonly Occupant[]) {
    const { map, posts } = this.assignment
    const p = this.body.position
    this.recent.push(this.goal)
    if (this.recent.length > 3) this.recent.shift()

    // Prefer an unoccupied post a few streets away over reversing course.
    const ranked = posts.map(goal => {
      const distance = Math.hypot(goal.x - p.x, goal.z - p.z)
      const busy = crowd.some(other => other.health !== 0 && other.walker?.goal === goal)
      const penalty = (busy ? 60 : 0) + (this.recent.includes(goal) || distance < 9 ? 50 : 0)
      return { goal, score: Math.abs(distance - 28) + penalty + 35 * this.random() }
    })
    for (const { goal } of ranked.sort((a, b) => a.score - b.score)) {
      const path = map.route(p, goal)
      if (!path) continue
      this.goal = goal
      this.route = path
      this.best = Infinity
      this.blocked = 0
      this.retry = false
      return
    }
    throw new Error(`Patrol left navigable ground at ${p.x}, ${p.y}, ${p.z}`)
  }

  private advance() {
    this.route.shift()
    this.best = Infinity
    this.blocked = 0
    if (!this.route.length && !this.clue) this.rest = 1.15
  }

  private checkProgress(distance: number, crowd: readonly Occupant[]) {
    // Circling an occupied corner isn't progress. Try one detour per goal
    // before changing posts, even if the detour introduces extra corners.
    if (distance < this.best - .12) {
      this.best = distance
      this.blocked = 0
    } else if ((this.blocked += tick) > .88 && this.body.grounded) {
      const p = this.body.position
      const blocker = crowd.find(({ position: q, health }) => health !== 0 && q !== p &&
        Math.abs(q.y - p.y) < 1.55 && Math.hypot(q.x - p.x, q.z - p.z) < 2)
      this.detour(crowd, blocker?.position)
    }
  }

  private detour(crowd: readonly Occupant[], blocker?: Obstruction) {
    const { position } = this.body
    const detour = !this.retry && this.assignment.map.route(position, this.goal, blocker)
    // Don't take a trip around the block for a teammate passing through a gate.
    if (!detour || (this.clue && blocker !== 'window' && routeLength(position, detour) > routeLength(position, this.route) + 8)) {
      if (!this.clue) return this.plan(crowd)
      // A partner can block both the original route and the first detour.
      // Yield, then retry a distant order rather than abandoning it forever.
      this.route = []
      if (separation(position, this.goal) > 1.15) this.rest = 1.25
      return
    }
    this.route = detour
    this.retry = true
    this.best = Infinity
    this.blocked = 0
  }

  private approachWindow(entry: Point, exit: Point, crowd: readonly Occupant[]) {
    // Reserve the whole jump until landing, including for opposite traffic.
    const dx = exit.x - entry.x, dz = exit.z - entry.z
    const blocked = crowd.some(other => {
      if (other.health === 0 || other.walker === this) return false
      const { x, y, z } = other.position
      const u = x - entry.x, v = z - entry.z
      const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz), 0, 1)
      return Math.hypot(u - dx * t, v - dz * t) < .9 && Math.abs(y - entry.y) < 2
    })
    if (blocked) this.detour(crowd, 'window')
    else this.vault = 'align'
  }

  private cross(world: readonly Solid[], entry: Point, exit: Point) {
    const body = this.body
    const dx = exit.x - entry.x, dz = exit.z - entry.z
    const along = ((body.position.x - entry.x) * dx + (body.position.z - entry.z) * dz) / (dx * dx + dz * dz)
    const through = along >= .5
    body.yaw = Math.atan2(dx, -dz)
    if (this.vault === 'align') {
      body.move(world, stop)
      if (!body.speed && Math.cos(this.current.yaw - Math.atan2(dx, dz)) > .95) this.vault = 'run'
      return
    }

    // A glancing landing near the back of the crate can cost all horizontal
    // speed. Recover the run-up before the second jump, or take off at the lip.
    const jump = body.grounded && ((this.vault === 'run' && (body.speed > 2.65 || along > .15)) ||
      (this.vault === 'crate' && (body.speed > 3.5 || along > .32)))
    if (jump) this.vault = this.vault === 'run' ? 'crate' : 'sill'
    body.move(world, { ...stop, forward: 1, jump, crouch: this.vault === 'sill' && !through })
    if (through && body.grounded && body.position.y <= exit.y + stepHeight) {
      this.vault = undefined
      this.advance()
    }
  }

  // Walk off the edge and stop pushing once above the landing. Something
  // on the way down, such as a loaded cart, is just another edge.
  private fall(world: readonly Solid[], exit: Point, crowd: readonly Occupant[]) {
    const body = this.body
    const dx = exit.x - body.position.x, dz = exit.z - body.position.z
    body.yaw = Math.atan2(dx, -dz)
    body.move(world, { ...stop, forward: Math.hypot(dx, dz) > .25 ? .55 : 0 })
    if (body.grounded && Math.abs(body.position.y - exit.y) <= .5) {
      this.vault = undefined
      this.advance()
    } else if (body.speed < .3 && (this.blocked += tick) > 1.2) {
      this.vault = undefined
      this.detour(crowd, 'window')
    }
  }

  // Over a low wall without stopping first. Whoever touches it before rising
  // high enough comes to rest on top, and walks off on the far side.
  private hop(world: readonly Solid[], entry: Point, exit: Point, crowd: readonly Occupant[]) {
    const body = this.body, p = body.position
    const dx = exit.x - entry.x, dz = exit.z - entry.z
    const along = ((p.x - entry.x) * dx + (p.z - entry.z) * dz) / (dx * dx + dz * dz)
    // Correct the line on the near side only: a jump can end beyond the exit.
    const over = along >= .5
    body.yaw = over ? Math.atan2(dx, -dz) : Math.atan2(exit.x - p.x, p.z - exit.z)
    const jump = body.grounded && along >= 0 && !over && Math.abs(p.y - entry.y) < .3
    body.move(world, { ...stop, forward: .85, jump })
    if (over && body.grounded && Math.abs(p.y - exit.y) < .3) {
      this.vault = undefined
      this.advance()
    } else if ((this.blocked += tick) > 3) {
      this.vault = undefined
      this.detour(crowd, 'window')
    }
  }

  // One at a time: a ladder has no room to pass or to wait halfway.
  private approachLadder(ladder: Solid, crowd: readonly Occupant[]) {
    const taken = crowd.some(({ health, position: { x, y, z }, walker }) => {
      if (health === 0 || walker === this) return false
      if (walker?.vault === 'rungs' && walker.route[0]?.ladder === ladder) return true
      return Math.hypot(x - ladder.x0, z - ladder.z0) < 1 && y > ladder.bottom + .3 && y < ladder.top - .1
    })
    if (taken) {
      // It is free again within seconds. The way round takes far longer.
      this.route = []
      this.rest = .6
    } else {
      this.vault = 'rungs'
      this.blocked = 0
    }
  }

  // Face the rungs all the way. That is walking into them to go up, and
  // stepping back over the edge to go down.
  private climb(world: readonly Solid[], { x: fx, z: fz }: { x: number, z: number }, entry: Point, exit: Point,
    crowd: readonly Occupant[]) {
    const body = this.body
    body.yaw = Math.atan2(-fx, fz)
    const hanging = !!body.climbing
    body.move(world, { ...stop, forward: exit.y > entry.y ? 1 : hanging ? -1 : -.45 })
    // Leave the edge behind before turning, or the next step falls back.
    const beyond = (exit.x - body.position.x) * (exit.x - entry.x) + (exit.z - body.position.z) * (exit.z - entry.z)
    if (body.grounded && Math.abs(body.position.y - exit.y) < .3 && beyond < .2) {
      this.vault = undefined
      this.advance()
    } else if (!hanging && (this.blocked += tick) > 1.5) {
      this.vault = undefined
      this.detour(crowd, 'window')
    }
  }

  private redirect(order: Order, crowd: readonly Occupant[]) {
    if (order.hold || this.vault) return
    if (order.investigate === this.clue) {
      if (!this.clue || !this.rest) return
      this.rest -= tick
      if (this.rest > 0) return
    }
    this.clue = order.investigate
    this.rest = 0
    if (!this.clue) return this.plan(crowd)

    this.goal = this.clue
    // A sound can originate above a crate or inside an inaccessible gap.
    // Inspect from here rather than pursuing the player's live coordinates.
    this.route = this.assignment.map.route(this.body.position, this.goal) ?? []
    this.blocked = 0
    this.best = Infinity
    this.retry = false
  }

  step(world: readonly Solid[], crowd: readonly Occupant[], order?: Order, topSpeed = runSpeed) {
    const body = this.body
    const p = body.position
    const before = this.current
    this.previous = before
    if (order) this.redirect(order, crowd)
    let yaw = before.yaw, pitch = 0, reload = 0
    if (body.climbing && !this.vault) {
      // A shove over an edge can end on a ladder that is not on the way.
      body.move(world, { ...stop, jump: true })
    } else if (!this.vault && (order?.hold || (this.clue && !this.route.length))) {
      body.move(world, order?.crouch ? { ...stop, crouch: true } : stop)
      if (!order?.hold) yaw += 1.48 * tick
    } else if (this.rest > 0) {
      this.rest -= tick
      body.move(world, { ...stop, crouch: this.rest > .2 })
      yaw += Math.sin(this.rest * 5.5) * tick
      if (this.rest <= 0) this.plan(crowd)
    } else {
      const next = this.route[0]!
      const dx = next.x - p.x, dz = next.z - p.z
      const distance = Math.hypot(dx, dz)
      if (distance < (next.hop ? .45 : next.vault ? .16 : .26) && Math.abs(next.y - p.y) < .5 && !this.vault) {
        if (next.drop || next.hop) {
          this.vault = next.drop ? 'fall' : 'hop'
          this.blocked = 0
        } else if (next.ladder) this.approachLadder(next.ladder, crowd)
        else if (next.vault) this.approachWindow(next, next.vault, crowd)
        else this.advance()
      }

      if (this.vault && next.ladder?.facing && next.vault) {
        const { facing } = next.ladder
        this.climb(world, facing, next, next.vault, crowd)
        yaw = Math.atan2(-facing.x, -facing.z)
      } else if (this.vault && next.vault) {
        if (this.vault === 'fall') this.fall(world, next.vault, crowd)
        else if (this.vault === 'hop') this.hop(world, next, next.vault, crowd)
        else this.cross(world, next, next.vault)
        yaw = Math.atan2(next.vault.x - next.x, next.vault.z - next.z)
      } else if (next === this.route[0]) {
        const speed = Math.min(3.8 + .17 * (this.assignment.first % 5), next.hop ? Infinity : .35 + distance * 3)
        const forward = steer(body, dx, dz, speed, crowd)
        body.move(world, next.crouch ? { ...stop, forward: 1, crouch: true } : { ...stop, forward }, 0, topSpeed)
        yaw = Math.atan2(dx, dz)
        const exit = next.vault ?? this.route[1]
        if (exit && distance < 1.6) {
          yaw += angle(Math.atan2(exit.x - next.x, exit.z - next.z) - yaw) * (1.6 - distance) * .42
        }
        pitch = Math.atan2(next.y - p.y, distance)
        this.checkProgress(distance, crowd)
      } else body.move(world, stop)
    }

    if (order && !this.vault) {
      reload = order.reload
      if (order.look) {
        const dx = order.look.x - p.x, dz = order.look.z - p.z
        yaw = Math.atan2(dx, dz)
        pitch = Math.atan2(order.look.y - body.level - rifleHeight(body.crouch), Math.hypot(dx, dz))
      }
    }
    const velocity = body.velocity
    const delta = angle(yaw - before.yaw)
    const rise = order?.look ? 2.5 * tick : tick
    // Let a moving contact lead the sights instead of snapping exactly to
    // its position every tick. The turn limit still applies to large changes.
    const response = order?.look ? 1 - Math.exp(-(order.tracking ?? 12) * tick) : 1
    const look = before.yaw + clamp(delta * response, -5 * tick, 5 * tick)

    // The legs follow the body a moment later, so that a stop or a turn ends
    // in one more step instead of a jolt.
    const follow = 1 - Math.exp(-14 * tick)
    const vx = before.vx + (velocity.x - before.vx) * follow, vz = before.vz + (velocity.z - before.vz) * follow
    const speed = Math.hypot(vx, vz), way = angle(Math.atan2(vx, vz) - look)
    const hips = before.hips + clamp(hipsAt(speed, way) - before.hips, -9 * tick, 9 * tick)

    // No faster than a run up the steepest stair, even where a jump ends on one.
    const slope = body.grounded ? slopeAt(world, p) : undefined
    if (slope) body.settle(before.y + clamp(slope.y - before.y, -.06, .06))
    const riseX = before.riseX + ((slope?.dx ?? 0) - before.riseX) * follow
    const riseZ = before.riseZ + ((slope?.dz ?? 0) - before.riseZ) * follow
    const uphill = speed && (vx * riseX + vz * riseZ) / speed
    const stepLength = stepLengthAt({ speed, facing: Math.cos(way - hips), crouch: body.crouch, rise: uphill })
    // Steps on the rungs sound about as often as those of a runner.
    const advance = body.climbing ? body.pace * tick * 2.4 : body.grounded ? body.speed * tick * Math.PI / stepLength : 0
    const ground = body.grounded ? p.y : floorAt(world, p, 0)
    this.current = {
      x: p.x, y: body.level, z: p.z, ground, air: drawnUp(world, body, ground, before.air), riseX, riseZ,
      vx, vz, yaw: look, hips,
      pitch: before.pitch + clamp((pitch - before.pitch) * response, -rise, rise),
      crouch: body.crouch, stride: before.stride + advance, stepLength, reload,
      rungs: clamp(before.rungs + (body.climbing ? 6 : -6) * tick, 0, 1),
    }
  }
}
