import { impactMaterial, type Point, type Solid } from '../maps/geometry.ts'
import { depthOf } from './broadphase.ts'
import { trace } from './collision.ts'
import { tick } from './player.ts'

const down = { x: 0, y: -1, z: 0 }

export function advance(point: Point, velocity: Point, seconds: number) {
  point.x += velocity.x * seconds
  point.y += velocity.y * seconds
  point.z += velocity.z * seconds
}

export interface Bounce {
  material: ReturnType<typeof impactMaterial>
  speed: number
}

// Sweep the whole fixed tick and spend the remaining time after each bounce.
// A tight corner may consume several contacts; only sound the strongest one.
export function fly(world: readonly Solid[], position: Point, v: Point, radius: number, restitution: number, retention: number) {
  v.y -= 10 * tick
  let remaining = tick
  let impact: Bounce | undefined
  for (let i = 0; i < 3 && remaining > 0; i++) {
    const hit = trace(world, position, v, radius, remaining)
    if (!hit) {
      advance(position, v, remaining)
      break
    }

    advance(position, v, hit.distance)
    remaining -= hit.distance
    const n = hit.normal
    const length = Math.hypot(n.x, n.y, n.z)
    advance(position, n, .001 / length)
    const speed = -(n.x * v.x + n.y * v.y + n.z * v.z) / length
    if (speed > (impact?.speed ?? 1)) impact = { material: impactMaterial(hit.solid), speed }
    advance(v, n, (1 + restitution) * speed / length)
    v.x *= retention
    v.y *= retention
    v.z *= retention
    if (n.y / length > .7 && Math.hypot(v.x, v.y, v.z) < .85) return { impact, rest: n }
  }
  return { impact, rest: undefined }
}

// How thick thrown gear is, and the longest that it can be on its way.
const size = .07
const longest = 6

// Something on its way from the hand to where it lies still. Without a way it
// lies there already. Heights are those of its underside.
export class Flight {
  readonly position: Point
  readonly previous: Point
  // Where it comes to rest, unless it falls off the map, and how the ground
  // slopes there.
  readonly end: Point | undefined
  readonly normal: Point
  private readonly path: readonly Point[]
  private readonly bounces: ReadonlyMap<number, Bounce>
  private at = 0

  constructor(path: readonly Point[], normal: Point = { x: 0, y: 1, z: 0 }, lost = false, bounces: ReadonlyMap<number, Bounce> = new Map()) {
    this.path = path
    this.position = { ...path[0]! }
    this.previous = { ...this.position }
    this.end = lost ? undefined : path.at(-1)
    this.normal = normal
    this.bounces = bounces
  }

  get flying() { return this.at < this.path.length - 1 }
  get lost() { return !this.end && !this.flying }
  get duration() { return (this.path.length - 1) * tick }

  // How far its turns have come. They are quick in the air and end on the ground.
  turned(blend: number) {
    return this.flying ? 1 - (1 - Math.max(0, this.at - 1 + blend) / (this.path.length - 1)) ** 2 : 1
  }

  step() {
    Object.assign(this.previous, this.position)
    if (!this.flying) return
    Object.assign(this.position, this.path[++this.at])
    return this.bounces.get(this.at)
  }
}

// Nothing on the maps moves, so the whole way is known from the start.
export function launch(world: readonly Solid[], from: Point, velocity: Point) {
  const p = { ...from }, v = { ...velocity }
  const path = [{ ...p, y: p.y - size }], bounces = new Map<number, Bounce>(), depth = depthOf(world)
  while (path.length * tick < longest && p.y > depth) {
    const { impact, rest } = fly(world, p, v, size, .3, .6)
    if (impact) bounces.set(path.length, impact)
    path.push({ ...p, y: p.y - size })
    if (!rest) continue
    const floor = trace(world, p, down, 0, 1)
    if (floor) path.at(-1)!.y = p.y - floor.distance
    return new Flight(path, rest, false, bounces)
  }
  return new Flight(path, undefined, true, bounces)
}
