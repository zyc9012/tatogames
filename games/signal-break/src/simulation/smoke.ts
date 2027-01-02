import type { Point, Solid } from '../maps/geometry.ts'
import { clamp, trace } from './collision.ts'
import { smokeDuration, type Grenade } from './grenades.ts'

export const smokeRadius = 3.75
export const smokeHeight = 2.65
export const smokeLift = 1.2
export const extinction = 3.8

function smooth(t: number) {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}

interface Cloud {
  origin: Point
  age: number
  growth: number
  strength: number
  centre: number
}

// Independent of the camera frustum, quality preset and decorative drift.
export function smokeClouds(items: readonly Grenade[], time: number) {
  let clouds: Cloud[] | undefined
  for (const smoke of items) {
    if (smoke.kind !== 'smoke' || smoke.burst === undefined) continue
    const age = Math.max(0, time - smoke.burst)
    const growth = smooth(age / .72)
    const strength = growth * smooth((smokeDuration - age) / 2.5)
    clouds ??= []
    clouds.push({ origin: smoke.position, age, growth, strength, centre: smoke.position.y + smokeLift * growth })
  }
  return clouds
}

export type SmokeField = readonly Cloud[] | undefined

// Clip the sight segment to the growing ellipsoid before integrating the
// same radial falloff as the shader. Use mean noise so a wisp cannot flicker
// the AI in and out of combat. Walls clip the gas from its source too.
function opticalDepth(world: readonly Solid[], cloud: Cloud, from: Point, to: Point) {
  if (!cloud.strength) return 0
  const { origin, centre, growth, strength } = cloud
  const x = (from.x - origin.x) / smokeRadius
  const y = (from.y - centre) / smokeHeight
  const z = (from.z - origin.z) / smokeRadius
  const dx = (to.x - from.x) / smokeRadius
  const dy = (to.y - from.y) / smokeHeight
  const dz = (to.z - from.z) / smokeRadius
  const a = dx * dx + dy * dy + dz * dz
  const b = x * dx + y * dy + z * dz
  const disc = b * b - a * (x * x + y * y + z * z - growth * growth)
  if (disc <= 0) return 0
  const half = Math.sqrt(disc)
  const start = Math.max(0, (-b - half) / a)
  const end = Math.min(1, (-b + half) / a)
  if (end <= start) return 0

  const step = (end - start) / 12
  const span = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * step
  let depth = 0
  for (let i = 0; i < 12; i++) {
    const t = start + (i + .5) * step
    const u = x + dx * t, v = y + dy * t, w = z + dz * t
    const mass = smooth((.88 - Math.hypot(u, v, w) / growth) / .62)
    if (!mass) continue
    const local = { x: u * smokeRadius, y: v * smokeHeight + smokeLift * growth, z: w * smokeRadius }
    if (!trace(world, origin, local, 0, 1)) depth += extinction * strength * mass * span
    if (depth >= 1.5) break
  }
  return depth
}

export function obscured(world: readonly Solid[], clouds: SmokeField, from: Point, to: Point) {
  if (!clouds) return false
  let depth = 0
  for (const cloud of clouds) {
    depth += opticalDepth(world, cloud, from, to)
    if (depth >= 1.5) return true
  }
  return false
}
