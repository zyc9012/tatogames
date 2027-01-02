import type { Point, Solid } from '../maps/geometry.ts'
import { depthOf } from './broadphase.ts'
import { clamp, trace } from './collision.ts'
import type { Fighter } from './fighter.ts'
import { advance, fly } from './flight.ts'
import type { Player } from './player.ts'

export const grenades = ['he', 'flash', 'smoke'] as const
export type GrenadeKind = typeof grenades[number]
export const supply: Readonly<Record<GrenadeKind, number>> = { he: 1, flash: 2, smoke: 1 }
export type Strength = 'overhand' | 'mixed' | 'underhand'
export interface Toss {
  kind: GrenadeKind
  strength: Strength
}

export const releaseTime = .125
export const fuseTime = 1.5
export const burstLife = .6
export const smokeDuration = 16
const radius = .055
const speeds = { overhand: 17.6, mixed: 11.44, underhand: 5.28 }

export function direction(yaw: number, pitch: number) {
  return { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) }
}

export class Grenade {
  readonly kind: GrenadeKind
  readonly thrower: Fighter
  readonly birth: number
  readonly position: Point
  readonly previous: Point
  private velocity: Point
  private resting = false
  burst: number | undefined

  constructor(toss: Toss, thrower: Fighter, world: readonly Solid[], time: number,
    preview?: Pick<Player, 'yaw' | 'pitch' | 'velocity'>) {
    this.kind = toss.kind
    this.thrower = thrower
    this.birth = time
    const { yaw, pitch } = preview ?? thrower
    const dir = direction(yaw, pitch + .15 * (1 - Math.abs(pitch) / (Math.PI / 2)))
    this.position = thrower.body.eye
    // Don't spawn the projectile on the other side of a gate at arm's length.
    const wall = trace(world, this.position, dir, radius)
    advance(this.position, dir, wall ? clamp(wall.distance - .002, 0, .42) : .42)
    this.previous = { ...this.position }
    this.velocity = preview ? { ...preview.velocity } : thrower.body.velocity
    advance(this.velocity, dir, speeds[toss.strength])
  }

  step(world: readonly Solid[], time: number) {
    Object.assign(this.previous, this.position)
    if (this.burst !== undefined) {
      const duration = this.kind === 'smoke' ? smokeDuration : burstLife
      return time - this.burst >= duration ? 'expired' : undefined
    }

    const motion = this.resting ? undefined : fly(world, this.position, this.velocity, radius, .56, .73)
    if (motion?.rest) this.resting = true
    const age = time - this.birth
    if (this.position.y < depthOf(world) || age > 8) return 'expired'
    if (this.kind === 'smoke' ? this.resting : age >= fuseTime) {
      this.burst = time
      return 'burst'
    }
    return motion?.impact ? 'bounce' : undefined
  }
}

function visibleDistance(world: readonly Solid[], from: Point, to: Point, range: number) {
  const segment = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
  const distance = Math.hypot(segment.x, segment.y, segment.z)
  if (distance >= range) return
  const barrier = trace(world, from, segment)
  if (barrier && barrier.distance < 1) return
  return { segment, distance }
}

export function blastPower(world: readonly Solid[], source: Point, feet: Point) {
  const range = 6
  const visible = visibleDistance(world, source, { ...feet, y: feet.y + 1 }, range)
  return visible ? Math.round(112 * (1 - (visible.distance / range) ** 2)) : 0
}

export function flashDuration(world: readonly Solid[], source: Point, player: Pick<Player, 'eye' | 'yaw' | 'pitch'>) {
  const range = 32
  const visible = visibleDistance(world, player.eye, source, range)
  if (!visible) return 0
  const { segment, distance } = visible
  const forward = direction(player.yaw, player.pitch)
  const facing = (segment.x * forward.x + segment.y * forward.y + segment.z * forward.z) / Math.max(.01, distance)
  return (1 - distance / range) * (.25 + 2.75 * clamp(facing, 0, 1))
}
