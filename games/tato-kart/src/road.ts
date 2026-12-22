import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  ShadowMaterial, Shape, ShapeGeometry,
} from 'three'

import { beside, padLength, padWidth, type Course, type Frame } from './course.ts'
import { coralBay } from './courses.ts'
import { box, drum, Shapes } from './shapes.ts'

const { barrier, frameAt, lapLength, pads, onBridge, inTunnel } = coralBay
const place = roadPlacer(coralBay)
const navy = 0x112343
const red = 0xef3432
const gold = 0xffca26
const white = 0xfffbee
const aqua = 0x17f8f5
const asphalt = barrier - 0.92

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

function surface() {
  return roadSurface(coralBay, (s, strip) => {
    const tunnel = inTunnel(s)
    const bridge = onBridge(s)

    strip(tunnel ? 0x333855 : 0x545e73, -asphalt, asphalt)

    if (s % 12 < 4 && s > 6 && s < lapLength - 6) strip(tunnel ? 0x828bc5 : 0xbbc4cf, -0.096, 0.096, 0.01)

    for (const side of [-1, 1]) {
      const x = side * asphalt
      const edge = side * barrier

      strip(white, x - side * 0.24, x, 0.012)
      strip(s % 8 < 4 ? 0xef4743 : white, x, edge)
      strip(navy, edge, edge, 0, 0.23)
      strip(s % 16 < 8 ? 0x167cb9 : 0xf8faf5, edge, edge, 0.23, 0.85)
      strip(white, edge, edge + side * 0.45, 0.85)

      if (tunnel) {
        strip(s % 12 < 2 ? 0x244569 : 0x213052, edge, edge, 0.85, 5)
        strip(aqua, edge - side * 0.018, edge - side * 0.018, 1.1, 1.31)
        strip(0x132141, edge, side * 7, 5, 8)
        if (s % 12 < 8) strip(0xffdf88, side * 8.1, side * 7.5, 7, 7.52)
      } else if (bridge) {
        strip(0x25597a, edge, edge, 0, -1.1)
        strip(0xfd5932, edge, edge + side * 0.22, 1.35)
      } else {
        const beach = side < 0 && (s < 185 || s > 1340 || (s >= 714 && s < 828))
        const grass = s % 24 < 12 ? 0x82d54d : 0x7bcb44
        strip(beach ? 0xffdd97 : grass, edge, side * 19, 0, -0.25)
        strip(beach ? 0xffcb78 : 0xd68553, side * 19, side * 24, -0.25, -frameAt(s).y - 1)
      }
    }

    if (tunnel) strip(s % 12 === 0 ? 0x476385 : 0x121e39, -7, 7, 8)
  })
}

export function roadPlacer(course: Course) {
  return (p: Shapes, distance: number, offset: number, yaw = 0, scale = 1, slope = false) => {
    const frame = course.frameAt(distance)
    const point = beside(frame, offset)
    p.place(point.x, point.y, point.z, yaw - frame.angle, scale, slope ? frame.pitch : 0)
  }
}

function startGrid(p: Shapes) {
  place(p, 0, 0)

  const cell = asphalt / 15
  for (let i = 0; i < 30; i++) {
    for (let j = 0; j < 3; j++) {
      const color = (i + j) % 2 ? navy : white
      p.draw(box, color, (i - 14.5) * cell, 0.012, (j - 1) * cell, cell, 0.022, cell)
    }
  }

  for (let i = 0; i < 9; i++) {
    const x = i % 2 ? -3.5 : 3.5
    const z = 4 + i * 5

    p.draw(box, white, x, 0.01, z, 3.2, 0.018, 0.17)
    for (const side of [-1, 1]) p.draw(box, white, x + 1.52 * side, 0.01, z + 0.7, 0.16, 0.018, 1.4)
  }

  p.draw(box, navy, 0, 7.7, 0, 23.2, 2.52, 1.24)
  p.draw(box, red, 0, 9.02, 0, 23.8, 0.39, 1.63)
  p.draw(box, gold, 0, 6.53, 0, 23.8, 0.22, 1.56)

  for (const side of [-1, 1]) {
    const x = side * 11
    p.draw(box, red, x, 4.7, 0, 1.42, 9.4, 1.75)
    p.draw(box, navy, x, 1.45, 0, 1.85, 2.9, 2.22)
    p.draw(box, gold, x, 3, 0, 1.63, 0.34, 2)
    p.draw(box, white, x, 7.6, 0, 0.51, 3.5, 1.8)

    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 9; col++) {
        if ((row + col) % 2) continue
        p.draw(box, white, side * (5.3 + col * 0.55), 6.93 + row * 0.55, 0, 0.55, 0.55, 1.29)
      }
    }

    for (let i = 0; i < 3; i++) {
      p.draw(box, gold, side * (2.4 + i * 0.89), 7.77, 0, 0.49, 1.8, 1.28, 0, 0, side * 0.41)
    }
  }

  p.draw(drum, red, 0, 7.9, 0, 1.92, 1.6, 1.92, Math.PI / 2)
  p.draw(drum, white, 0, 7.9, 0, 1.58, 1.66, 1.58, Math.PI / 2)
  p.draw(drum, gold, 0, 7.9, 0, 1.32, 1.72, 1.32, Math.PI / 2)

  for (const side of [-1, 1]) {
    p.draw(box, navy, side * 0.32, 7.99, 0, 0.46, 1.12, 1.77, 0, 0, side * 0.65)
  }
}

function suspension(p: Shapes) {
  for (const s of [530, 606]) {
    place(p, s, 0)
    p.draw(box, red, 0, 22, 0, 25, 2.2, 2.6)
    p.draw(box, 0xff7532, 0, 13, 0, 24, 1.4, 1.8)

    for (const side of [-1, 1]) {
      p.draw(box, red, side * 11.9, 7, 0, 2.2, 36, 3.1)
      p.draw(box, 0xff7532, side * 11.9, 7, 0, 1.07, 36, 3.14)
      p.draw(box, white, side * 11.9, 24.21, 0, 2.26, 0.7, 3.16)
      p.beam(red, [side * 11, 6, 0], [side * 6, 13, 0], 0.85)
    }
  }

  function cable(s: number, side: number): [number, number, number] {
    const point = beside(frameAt(s), side * 11.35)
    const height = 6 + 16 * ((s - 568) / 38) ** 2
    return [point.x, point.y + height, point.z]
  }

  p.place(0, 0, 0)
  for (const side of [-1, 1]) {
    for (let s = 530; s < 606; s += 4) {
      const [x, y, z] = cable(s, side)
      p.beam(red, [x, y, z], cable(s + 4, side), 0.36)
      p.beam(red, [x, y, z], [x, frameAt(s).y, z], 0.146)
    }
  }
}

function signs(p: Shapes) {
  const arrow = new Shape()
  arrow.moveTo(-0.94, 0.86)
  arrow.lineTo(-0.1, 0.86)
  arrow.lineTo(0.94, 0)
  arrow.lineTo(-0.1, -0.86)
  arrow.lineTo(-0.94, -0.86)
  arrow.lineTo(0.1, 0)
  const chevron = new ShapeGeometry(arrow)

  for (let s = 8; s < lapLength; s += 8) {
    const turn = frameAt(s).bend
    if (Math.abs(turn) < 0.013) continue

    const direction = Math.sign(turn)
    const tunnel = inTunnel(s)
    place(p, s, -direction * (tunnel ? 10.23 : 11.35), direction * (tunnel ? 1.46 : 0.37))
    p.draw(box, navy, 0, 1.44, 0, 0.19, 2.88, 0.16)
    p.draw(box, gold, 0, 2.57, 0, 2.72, 2.35, 0.15)
    p.draw(box, navy, 0, 2.57, 0.09, 2.52, 2.14, 0.09)

    p.draw(chevron, gold, 0, 2.57, 0.15, 1, 1, 1, 0, 0, direction > 0 ? 0 : Math.PI)
  }

  for (const { at, offset } of pads) {
    place(p, at + padLength / 2, offset, 0, 1, true)
    p.draw(box, 0x006bcc, 0, 0.05, 0, padWidth, 0.092, padLength)
    p.draw(box, aqua, 0, 0.101, 0, padWidth - 0.2, 0.02, padLength - 0.25)
    p.draw(box, 0x009df2, 0, 0.116, 0, padWidth - 0.62, 0.02, padLength - 0.5)

    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        p.draw(box, white, side * 0.717, 0.133, i * 1.66, 1.99, 0.021, 0.56, 0, -side * 0.549)
      }
    }
  }
}

export function buildRoad() {
  const p = new Shapes()
  startGrid(p)
  suspension(p)
  signs(p)

  for (let s = coralBay.bridge[0]; s < coralBay.bridge[1]; s += 3) {
    for (const side of [-1, 1]) {
      place(p, s, side * 10.66)
      p.draw(box, red, 0, 0.96, 0, 0.21, 0.97, 0.21)
    }
  }

  for (const s of coralBay.tunnel) {
    place(p, s, 0)
    p.draw(box, navy, 0, 9.2, 0, 27, 2.4, 2)
    p.draw(box, aqua, 0, 8.56, 0, 21, 0.27, 2.05)

    for (const side of [-1, 1]) {
      p.draw(box, navy, side * 12, 4.5, 0, 3, 9, 2)
      p.draw(box, gold, side * 11.3, 4, 0, 0.38, 8, 2.06)
    }
  }

  return surface().add(p.build(true))
}
