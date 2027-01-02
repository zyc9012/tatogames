import type { Point, Solid } from '../maps/geometry.ts'
import { trace } from './collision.ts'
import type { Fighter } from './fighter.ts'
import type { Firearm } from './firearm.ts'
import { advance, launch, type Flight } from './flight.ts'
import { direction, type GrenadeKind } from './grenades.ts'
import type { Player } from './player.ts'

export type Stuff = { gun: Firearm, grenade?: never } | { grenade: GrenadeKind, gun?: never }

// A gun or a canister that somebody threw or lost.
export type Drop = Stuff & {
  flight: Flight
  // Which way its owner looked.
  yaw: number
  pitch: number
  // Whoever threw it does not get it back before it has left their reach.
  exclude?: Fighter | undefined
  // The player threw it on purpose.
  gift?: boolean
}

export interface GearEvent {
  type: 'throw' | 'land' | 'take'
  position: Point
  fighter?: Fighter
  // Of the impact, in metres per second.
  speed?: number
}

const throwSpeed = 7
// How far from the body somebody catches what flies past.
const arms = .65

// Out of the hands and where one looks, a little upwards, with the speed of
// whoever throws. Less strength shortens all of that. `aside` keeps several
// things apart that are thrown the same way.
export function toss(world: readonly Solid[], { body, yaw, pitch }: Fighter, strength = 1, aside = 0) {
  const position = body.eye, right = { x: Math.cos(yaw), z: Math.sin(yaw) }
  const way = { x: .5 * Math.sin(yaw) + .16 * right.x, y: -.26, z: -.5 * Math.cos(yaw) + .16 * right.z }
  // Not through a wall at arm's length.
  const wall = trace(world, position, way, .08)
  advance(position, way, wall ? Math.max(0, Math.min(1, wall.distance - .02)) : 1)

  const velocity = body.velocity
  advance(velocity, direction(yaw, pitch + .15 * (1 - Math.abs(pitch) / (Math.PI / 2))), throwSpeed)
  velocity.x = (velocity.x + aside * right.x) * strength
  velocity.y *= strength
  velocity.z = (velocity.z + aside * right.z) * strength
  return launch(world, position, velocity)
}

export function reach(world: readonly Solid[], player: Player, position: Point, limit: number) {
  const feet = player.position
  const distance = Math.hypot(position.x - feet.x, position.y - feet.y, position.z - feet.z)
  return distance > limit || hidden(world, player, position) ? Infinity : distance
}

// Trace to the item just above the surface, not into the floor.
function hidden(world: readonly Solid[], { eye }: Player, { x, y, z }: Point) {
  const wall = trace(world, eye, { x: x - eye.x, y: y + .05 - eye.y, z: z - eye.z })
  return wall && wall.distance < 1
}

// How far something is from whoever can pick it up, or catch it while it flies.
export function grasp(world: readonly Solid[], player: Player, { position, flying }: Flight, limit: number) {
  if (!flying) return reach(world, player, position, limit)
  const feet = player.position
  const distance = Math.hypot(position.x - feet.x, position.z - feet.z), height = position.y - feet.y
  return distance > arms || height < -.2 || height > player.height + .2 || hidden(world, player, position) ? Infinity : distance
}
