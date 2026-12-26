import { BoxGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, SphereGeometry, type BufferGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { sweep } from '../render/sculpt.ts'

// Unit shapes to stretch into props. They are only ever copied, so courts can share them.
export const box = new BoxGeometry()
export const slab = new RoundedBoxGeometry(1, 1, 1, 2, 0.1)
export const pole = new CylinderGeometry(1, 1, 1, 14)
export const ball = new SphereGeometry(1, 18, 12)

// Collects lamps and other parts that give off their own light into one mesh per color.
export class Glow {
  private parts: BufferGeometry[] = []

  add(source: BufferGeometry, x: number, y: number, z: number, w = 1, h = w, d = w) {
    const part = source.index ? source.toNonIndexed() : source.clone()
    this.parts.push(part.scale(w, h, d).translate(x, y, z))
    return this
  }

  build(color: number, opacity = 1) {
    return new Mesh(mergeGeometries(this.parts), new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }))
  }
}

// A wire hanging between two points, with a number of bulbs along it.
export function festoon(from: readonly [number, number, number], to: readonly [number, number, number], sag: number, bulbs: number) {
  const at = (t: number) => [
    from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t,
  ] as const
  const wire = sweep([0, 0.25, 0.5, 0.75, 1].map(at), [0.012, 0.012, 0.012, 0.012, 0.012], 1, 5, 4)
  return { wire, bulbs: Array.from({ length: bulbs }, (_, i) => at((i + 1) / (bulbs + 1))) }
}
