import { impactMaterial, type Point, type Solid } from '../maps/geometry.ts'
import { trace } from './collision.ts'
import { intersect, type Impact } from './damage.ts'
import type { Fighter } from './fighter.ts'
import { runSpeed } from './player.ts'

export const knifeRunSpeed = runSpeed * 1.1
export const knifeDrawTime = .25
export const attacks = {
  slash: { contact: .125, duration: .4375, reach: 1.65, power: 40, back: 90, arc: [0, .2, -.2, .4, -.4] },
  stab: { contact: .21875, duration: .875, reach: 1.4, power: 65, back: 160, arc: [0, .09, -.09] },
} as const

export type Cut = keyof typeof attacks
export interface Swing {
  cut: Cut
  start: number
}

export interface Strike {
  attacker: Fighter
  cut: Cut
  point: Point
  surface?: ReturnType<typeof impactMaterial>
  impact?: Impact
}

export function knifePower(cut: Cut, attacker: Fighter, victim: Fighter) {
  // Use the victim's facing at contact, not the direction of their movement.
  const dx = victim.position.x - attacker.position.x, dz = victim.position.z - attacker.position.z
  const behind = dx * Math.sin(victim.yaw) - dz * Math.cos(victim.yaw) > .5 * Math.hypot(dx, dz)
  return behind ? attacks[cut].back : attacks[cut].power
}

export function knifeContact(world: readonly Solid[], roster: readonly Fighter[], attacker: Fighter, cut: Cut) {
  const { arc, reach } = attacks[cut]
  const origin = attacker.body.eye
  const { yaw, pitch } = attacker
  const strike: Strike = { attacker, cut, point: origin }
  let surface: Strike['surface']
  // Sample from the crosshair out. Each ray stops at the first solid or
  // fighter, including teammates. A swing can hit only one body.
  for (const angle of arc) {
    const dir = { x: Math.sin(yaw + angle) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw + angle) * Math.cos(pitch) }
    const wall = trace(world, origin, dir, 0, reach)
    let distance = wall?.distance ?? reach
    let victim: Fighter | undefined
    for (const fighter of roster) {
      if (!fighter.health || fighter === attacker) continue
      const hit = intersect(origin, dir, fighter)
      if (hit.distance >= distance) continue
      distance = Math.max(0, hit.distance)
      victim = fighter
    }
    if (!angle || victim) {
      strike.point = { x: origin.x + dir.x * distance, y: origin.y + dir.y * distance, z: origin.z + dir.z * distance }
    }
    if (victim) return { strike, victim }
    if (!angle && wall) surface = impactMaterial(wall.solid)
  }
  if (surface) strike.surface = surface
  return { strike, victim: undefined }
}
