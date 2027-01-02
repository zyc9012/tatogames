import type { Navigation } from '../src/ai/navigation.ts'
import type { Outline, Point } from '../src/maps/geometry.ts'

// Two sites with square courts round their centres, where bots also plant.
export function twoSites(map: Navigation, a: Point, b: Point, half = 1) {
  const court = ({ x, z }: Point): Outline => [[x - half, z - half], [x + half, z - half], [x + half, z + half], [x - half, z + half]]
  return { map, centres: { a, b }, areas: { a: court(a), b: court(b) }, plants: { a, b } }
}
