import type { Difficulty } from '../ai/difficulty.ts'
import { Guard } from '../ai/guard.ts'
import { Walker, type Assignment, type Occupant } from '../ai/walker.ts'
import type { Point, Solid } from '../maps/geometry.ts'
import { clamp } from './collision.ts'
import { Damageable, type Impact, type Protection } from './damage.ts'
import { flashDuration } from './grenades.ts'
import { Inventory } from './inventory.ts'
import type { Player } from './player.ts'
import { Recoil } from './recoil.ts'

export type Team = 'attacker' | 'defender'
export const teamSize = 5

export function opposite(team: Team) {
  return team === 'attacker' ? 'defender' : 'attacker'
}

export interface Deployment extends Point {
  team: Team
  slot: number
  assignment: Assignment
  protection?: Protection
  // A target: it stays where it is and does nothing.
  still?: boolean
}

export class Fighter extends Damageable {
  readonly team: Team
  readonly body: Player
  readonly inventory = new Inventory()
  readonly recoil = new Recoil()
  readonly slot: number
  readonly stats = { kills: 0, deaths: 0, assists: 0, headshots: 0, damage: 0 }
  private readonly contributors = new Set<Fighter>()
  credits = 800
  income = 0
  // On a tour of the map: pays nothing, buys the guns of both sides and survives every fall.
  visitor = false
  lastHit = -Infinity
  private flashStart = 0
  blindUntil = 0

  constructor(team: Team, body: Player, slot = 0, protection: Protection = 'none') {
    super(protection)
    this.team = team
    this.body = body
    this.slot = slot
  }

  get position() { return this.body.position }
  get level() { return this.body.level }
  get crouch() { return this.body.crouch }
  get yaw() { return this.body.yaw }
  get pitch() { return this.body.pitch }
  // Whether the gun in hand cannot fire right now.
  get busy() { return !this.inventory.ready }

  flash(world: readonly Solid[], source: Point, time: number) {
    const duration = flashDuration(world, source, { eye: this.body.eye, yaw: this.yaw, pitch: this.pitch })
    if (this.blindUntil <= time) this.flashStart = time
    this.blindUntil = Math.max(this.blindUntil, time + duration)
  }

  glare(time: number) {
    return this.health ? clamp(Math.min((time - this.flashStart) / .12, this.blindUntil - time), 0, 1) : 0
  }

  // Nobody gets credit for a fall, but whoever hurt the victim before assisted.
  recordHit(attacker: Fighter | undefined, impact: Impact) {
    if (attacker) attacker.stats.damage += impact.damage
    if (impact.health) {
      if (attacker && impact.damage) this.contributors.add(attacker)
      return
    }

    this.stats.deaths++
    if (attacker) {
      attacker.stats.kills++
      if (impact.zone === 'head') attacker.stats.headshots++
    }
    // Multiple hits on the same opponent earn one assist, never for the finisher.
    for (const other of this.contributors) if (other !== attacker) other.stats.assists++
  }
}

export class Bot extends Fighter {
  readonly difficulty: Difficulty
  readonly walker: Walker
  readonly guard: Guard
  readonly still: boolean
  onRadar = false
  stepped = false

  constructor(spawn: Deployment, difficulty: Difficulty) {
    const walker = new Walker(spawn, spawn.assignment)
    super(spawn.team, walker.body, spawn.slot, spawn.protection)
    this.difficulty = difficulty
    this.still = spawn.still ?? false
    this.walker = walker
    this.guard = new Guard(this, spawn.assignment.seed ?? spawn.slot)
  }

  // Steering controls the feet. Sight, flash exposure and throws follow the
  // actor's head, whose forward axis is +Z rather than the camera's -Z.
  override get yaw() { return Math.PI - this.walker.current.yaw }
  override get pitch() { return this.walker.current.pitch }
  override get busy() { return super.busy || this.guard.order.reload > 0 }

  move(world: readonly Solid[], crowd: readonly Occupant[], order = this.guard.order) {
    this.walker.step(world, crowd, order, this.inventory.topSpeed)
    const { previous, current } = this.walker
    this.stepped = Math.floor(current.stride / Math.PI) > Math.floor(previous.stride / Math.PI)
  }
}
