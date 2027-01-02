import type { Point } from '../maps/geometry.ts'

export type HitZone = 'head' | 'body' | 'legs'
export type Protection = 'none' | 'vest' | 'helmet'

export function hitHeights(duck: number) {
  return { head: 1.62 - .54 * duck, chest: 1.23 - .51 * duck, waist: .88 - .43 * duck }
}

function sphere(eye: Point, dir: Point, centre: Point, height: number, size: number) {
  const x = centre.x - eye.x
  const y = height - eye.y
  const z = centre.z - eye.z
  const t = x * dir.x + y * dir.y + z * dir.z
  const discriminant = t * t - x * x - y * y - z * z + size * size
  return discriminant >= 0 && t > 0 ? Math.max(0, t - Math.sqrt(discriminant)) : Infinity
}

// Use the same volumes for hitscan and checking a teammate's line of fire.
export function intersect(eye: Point, dir: Point, fighter: { position: Point, level: number, crouch: number }) {
  const { position, level, crouch } = fighter
  const heights = hitHeights(crouch)
  const head = sphere(eye, dir, position, level + heights.head, .195)
  const body = Math.min(sphere(eye, dir, position, level + heights.chest, .31), sphere(eye, dir, position, level + heights.waist, .24))
  const legs = Math.min(sphere(eye, dir, position, level + .55 - .24 * crouch, .225),
    sphere(eye, dir, position, level + .21 - .09 * crouch, .22))
  const distance = Math.min(head, body, legs)
  return { distance, zone: distance === head ? 'head' : distance === body ? 'body' : 'legs' } as const
}

export interface DamageProfile {
  readonly damage: Readonly<Record<HitZone, number>>
  readonly penetration: number
}

export interface Impact {
  zone: HitZone
  damage: number
  absorbed: number
  health: number
  armor: number
}

export class Damageable {
  health = 100
  armor = 0
  private protection: Protection = 'none'

  constructor(protection: Protection = 'none') {
    this.protect(protection)
  }

  protect(protection: Protection, armor = 100) {
    this.protection = protection
    this.armor = protection === 'none' ? 0 : armor
  }

  restore(protection: Protection) {
    this.health = 100
    this.protect(protection)
  }

  get helmet() { return this.protection === 'helmet' && this.armor > 0 }

  // A bullet that has been through something only has a share of its force left.
  takeHit(zone: HitZone, weapon: DamageProfile, share = 1): Impact {
    return this.apply(zone, Math.max(1, Math.round(weapon.damage[zone] * share)), weapon.penetration)
  }

  takeBlast(power: number): Impact {
    return this.apply('body', power, .55)
  }

  takeCut(power: number): Impact {
    return this.apply('body', power, .85)
  }

  // No armor helps against the ground.
  takeFall(power: number): Impact {
    return this.apply('legs', power, 1)
  }

  private apply(zone: HitZone, incoming: number, penetration: number): Impact {
    const power = this.health > 0 ? incoming : 0
    const covered = zone === 'body' || (zone === 'head' && this.helmet)

    // The shared pool wears by incoming power, not by health saved. Once
    // depleted, the remainder of this same hit passes through unprotected.
    const wear = covered ? Math.min(this.armor, power) : 0
    const absorbed = Math.round(wear * (1 - penetration))
    const damage = Math.min(this.health, power - absorbed)
    this.armor -= wear
    this.health -= damage

    return { zone, damage, absorbed, health: this.health, armor: this.armor }
  }
}
