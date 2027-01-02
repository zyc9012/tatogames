import type { Point, Solid } from '../maps/geometry.ts'
import { trace } from '../simulation/collision.ts'
import { hitHeights } from '../simulation/damage.ts'
import type { Fighter } from '../simulation/fighter.ts'
import { obscured, type SmokeField } from '../simulation/smoke.ts'

export interface Noise {
  position: Point
  radius: number
  height: number
  source?: Fighter
}

export function clearSight(world: readonly Solid[], smoke: SmokeField, eye: Point, point: Point) {
  const ray = { x: point.x - eye.x, y: point.y - eye.y, z: point.z - eye.z }
  return !trace(world, eye, ray, 0, 1) && !obscured(world, smoke, eye, point)
}

// Actor yaw faces +Z, unlike the player's camera. Check actual exposed
// points rather than assuming a clear ray to the head exposes the chest.
export function sight(world: readonly Solid[], smoke: SmokeField, eye: Point, yaw: number, pitch: number,
  target: { position: Point, level: number, crouch: number }) {
  const { level: y, position: { x, z } } = target
  const dx = x - eye.x, dz = z - eye.z
  const range = Math.hypot(dx, dz)
  if (range > 48 || dx * Math.sin(yaw) + dz * Math.cos(yaw) < range * Math.cos(.96)) return
  const { chest, head, waist } = hitHeights(target.crouch)
  for (const h of [chest, head, waist]) {
    if (Math.abs(Math.atan2(y + h - eye.y, range) - pitch) > .68) continue
    const point = { x, y: y + h, z }
    if (clearSight(world, smoke, eye, point)) return point
  }
  return undefined
}

// Sounds are one-tick events. They can draw attention from behind, but
// cover shortens their reach and they never grant a firing solution.
export function heard(world: readonly Solid[], eye: Point, events: readonly Noise[]) {
  let best = 1
  let clue: Noise | undefined
  for (const event of events) {
    const { position, radius, height } = event
    const ray = { x: position.x - eye.x, y: position.y + height - eye.y, z: position.z - eye.z }
    const range = Math.hypot(ray.x, ray.y, ray.z)
    if (range >= radius) continue
    const strength = radius * (trace(world, eye, ray, 0, 1) ? .42 : 1) / Math.max(.1, range)
    if (strength <= best) continue
    best = strength
    clue = event
  }
  return clue
}
