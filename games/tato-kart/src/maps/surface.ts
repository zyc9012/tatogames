import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShadowMaterial,
} from 'three'

import type { Shapes } from '../render/shapes.ts'
import { beside, type Frame } from './course.ts'
import type { Course } from './index.ts'

type Strip = (color: number, left: number, right: number, y?: number, endY?: number) => void

// Sweep the same cross section along both ends of a two-metre road segment.
export function roadSurface(course: Course, paint: (s: number, strip: Strip) => void) {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const tint = new Color()

  function vertex(frame: Frame, x: number, y: number) {
    const p = beside(frame, x)
    positions.push(p.x, p.y + y, p.z)
    colors.push(tint.r, tint.g, tint.b)
  }

  for (let s = 0; s < course.lapLength; s += 2) {
    const a = course.frameAt(s)
    const b = course.frameAt(s + 2)

    paint(s, (color, left, right, y = 0, endY = y) => {
      tint.setHex(color)
      const i = positions.length / 3

      vertex(a, left, y)
      vertex(a, right, endY)
      vertex(b, right, endY)
      vertex(b, left, y)
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    })
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)

  const road = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))
  const shade = new Mesh(geometry, new ShadowMaterial({
    color: 0x161352, opacity: 0.35, side: DoubleSide, depthWrite: false,
  }))
  shade.receiveShadow = true

  return new Group().add(road, shade)
}

export function roadPlacer(course: Course) {
  return (p: Shapes, distance: number, offset: number, yaw = 0, scale = 1, slope = false) => {
    const frame = course.frameAt(distance)
    const point = beside(frame, offset)
    p.place(point.x, point.y, point.z, yaw - frame.angle, scale, slope ? frame.pitch : 0)
  }
}
