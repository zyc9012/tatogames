import { floatingDust } from '../render/dust.ts'
import { floorAt, trace } from '../simulation/collision.ts'
import { choices } from './choices.ts'
import type { Point, Solid } from './geometry.ts'

// Motes hang where the sun reaches down to the ground.
export function motes(solids: readonly Solid[], floors: readonly Solid[], sunlight: Point, highest: number) {
  const anchors: number[] = []
  const { next } = choices(3, 8)
  for (let i = 0; i < 1500 && anchors.length < 900; i++) {
    const s = floors[Math.floor(next() * floors.length)]!
    const x = s.x0 + next() * (s.x1 - s.x0)
    const z = s.z0 + next() * (s.z1 - s.z0)
    const floor = floorAt(solids, { x, y: s.top + .3, z }, 0)
    if (!Number.isFinite(floor) || floor > highest) continue
    const y = floor + .5 + 2.9 * next()
    // The whole drift needs sun, not just its centre. A wide ray ignores the
    // walls around its start, so a plain one looks for those.
    if (!trace(solids, { x, y, z }, sunlight, .35) && !trace(solids, { x, y, z }, sunlight)) anchors.push(x, y, z)
  }
  return floatingDust(anchors)
}
