import {
  BackSide, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  PlaneGeometry, SphereGeometry,
} from 'three'

import { coralBay } from './courses.ts'
import { roadPlacer } from './road.ts'
import { box, cone, drum, rock, Shapes, taper } from './shapes.ts'

const { lapLength, onBridge, inTunnel } = coralBay
const place = roadPlacer(coralBay)
const cream = 0xfff5dc
const coral = 0xf04732
const blue = 0x146ed4
const gold = 0xffbc18
const dark = 0x18355e
const banners = [coral, gold, 0x00bdc2, blue]
const roof = new CylinderGeometry(0, 1, 1, 4)
const balloon = new SphereGeometry(1, 12, 8)

export function skyDome() {
  const geometry = new SphereGeometry(360, 36, 48)
  const vertices = geometry.getAttribute('position')
  const colors = []
  const horizon = new Color(0xc9f8ff)
  const high = new Color(0x168bfa)

  for (let i = 0; i < vertices.count; i++) {
    const t = Math.min(1, Math.max(0, vertices.getY(i) / 205))
    const tint = horizon.clone().lerp(high, 1 - (1 - t) ** 3)
    colors.push(tint.r, tint.g, tint.b)
  }

  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }))
}

function palm(p: Shapes) {
  p.beam(0x984824, [0, -0.4, 0], [0.32, 3.3, 0], 0.52)
  p.beam(0xb85d2d, [0.32, 3.3, 0], [0, 6.22, 0], 0.43)

  for (let i = 0; i < 5; i++) {
    p.draw(drum, 0xd47a39, 0.29 - Math.abs(i - 2) * 0.1, 0.78 + i * 1.2, 0, 0.35, 0.19, 0.35)
  }

  for (let i = 0; i < 9; i++) {
    const theta = i * Math.PI * 2 / 9
    const color = [0x34ae3f, 0x87dd35, 0x13974d][i % 3]!
    const tilt = i % 2 ? 0.53 : 0.18
    const x = Math.sin(theta)
    const z = Math.cos(theta)

    p.draw(rock, color, x * 1.32, 6 + tilt * 1.4, z * 1.32, 0.84, 0.32, 1.95, -tilt, theta)
    p.draw(rock, color, x * 2.8, 5.94 + tilt * 2.55, z * 2.8, 0.68, 0.21, 1.6, 0.57, theta)
  }

  p.draw(rock, 0x83432f, 0.31, 5.85, 0.12, 0.43, 0.51, 0.43)
  p.draw(rock, 0xaf6125, -0.27, 5.74, 0.19, 0.45, 0.49, 0.46)
}

function lighthouse(p: Shapes, x: number, z: number, scale: number) {
  p.place(x, 0, z, 0, scale)
  p.draw(rock, 0xc07c53, 0, 0.8, 0, 13, 7, 12)
  p.draw(rock, 0x69c84a, 0, 4, 0, 11.8, 4.1, 10.8)
  p.draw(drum, dark, 0, 7, 0, 4, 2.5, 4)

  for (let i = 0; i < 5; i++) {
    const radius = 3.55 - i * 0.26
    p.draw(drum, i % 2 ? coral : cream, 0, 10 + i * 3.5, 0, radius, 3.51, radius)
    if (i % 2 === 0) p.draw(box, dark, 0, 10 + i * 3.5, 0, 1.27, 1.81, radius * 2.02)
  }

  p.draw(drum, dark, 0, 26.1, 0, 3.5, 0.8, 3.5)
  p.draw(drum, gold, 0, 27.9, 0, 2.18, 3.3, 2.18)

  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4
    p.draw(box, dark, 2.21 * Math.sin(angle), 28, 2.21 * Math.cos(angle), 0.33, 3.5, 0.33)
  }

  p.draw(cone, coral, 0, 30.94, 0, 3.38, 3.5, 3.38)
  p.draw(drum, dark, 0, 33.7, 0, 0.112, 3.3, 0.112)
  p.draw(box, coral, 1.85, 34.19, 0, 3.7, 1.71, 0.11)
}

function hut(p: Shapes, color: number) {
  p.draw(box, cream, 0, 2, 0, 6.5, 5.1, 6.5)
  p.draw(roof, color, 0, 5.8, 0, 5.9, 2.95, 5.9, 0, Math.PI / 4)
  p.draw(box, color, 0, 4.31, 0, 7.7, 0.35, 7.7)

  for (const side of [-1, 1]) {
    p.draw(box, dark, side * 1.66, 2.81, 0, 1.35, 1.76, 6.6)
    p.draw(box, dark, 0, 2.81, side * 1.66, 6.6, 1.76, 1.35)
  }
}

function stand(p: Shapes, rand: () => number) {
  p.draw(box, dark, 0, 0.35, 0, 6.9, 1.3, 21)
  p.draw(box, cream, 0, 6.5, 0, 9.4, 0.38, 22, 0, 0, -0.13)
  p.draw(box, coral, -4.63, 7.1, 0, 0.3, 0.68, 22)

  for (const side of [-1, 1]) p.draw(box, dark, 2.92, 3, side * 9.95, 0.43, 6.9, 0.43)

  for (let row = 0; row < 4; row++) {
    const y = 1 + row * 0.76
    const x = -2.45 + row * 1.54
    p.draw(box, blue, x, y, 0, 1.6, 0.78, 20.8)

    for (let i = -9; i <= 9; i++) {
      if (rand() < 0.24) continue
      p.draw(rock, banners[Math.floor(rand() * 4)]!, x, y + 0.82, i, 0.43, 0.72, 0.45)
      p.draw(rock, rand() > 0.6 ? 0xffae69 : cream, x, y + 1.36, i, 0.38, 0.39, 0.39)
    }
  }
}

function shore(p: Shapes, rand: () => number) {
  for (let s = 0; s < lapLength; s += 6) {
    if (onBridge(s)) continue

    if (inTunnel(s)) {
      for (const side of [-1, 1]) {
        place(p, s, side * 23)
        p.draw(rock, 0xbd7145, 0, 2, 0, 13, 19 + rand() * 7, 14)
        p.draw(rock, 0x49b749, 0, 14, 0, 11, 14, 15)
      }
      place(p, s, 0)
      p.draw(rock, 0xd67949, 0, 16, 0, 19, 7.9, 12)
      p.draw(rock, 0x7ec63d, 0, 20, 0, 18, 8.5, 12)
      continue
    }

    for (const side of [-1, 1]) {
      if (side > 0 && (s <= 48 || s >= 1464)) continue

      const beach = side < 0 && (s < 192 || s >= 1350)
      const village = side > 0 && s > 1090 && s < 1350
      const tall = side > 0 && (s > 128 && s < 380 || s > 810 && s < 1040)

      if (s % 24 === 0 && !village) {
        place(p, s, side * (14.7 + rand() * 2), rand() * Math.PI, 0.95 + rand() * 0.74)
        palm(p)
      } else if (s % 12 === 0 && village) {
        place(p, s, 16.5, rand() * 0.56, 1 + rand() * 0.4)
        hut(p, banners[Math.floor(rand() * 4)]!)
      }

      if (tall) {
        place(p, s, side * 22)
        p.draw(rock, 0xda8453, 0, 0, 0, 10, 8 + rand() * 9, 10)
        p.draw(rock, 0x54ad43, 0, 7, 0, 10, 6, 9)
      }

      if (!beach || rand() > 0.65) {
        place(p, s, side * (13 + rand() * 2), rand() * 1.4)
        p.draw(rock, 0x26a652, 0, 0.32, 0, 2.4, 1 + rand() * 1.7, 2.4)
        p.draw(rock, 0x8ed632, 1, 0.51, 0.7, 1.5, 1.5, 1.5)
      }

      if (s % 18 === 0 && (s < 100 || s > 1360 || (s > 660 && s < 825))) {
        place(p, s, side * 11.8, -side * 0.57)
        p.draw(drum, cream, 0, 3, 0, 0.072, 6, 0.072)
        p.draw(box, banners[s / 18 % 4]!, 0.75, 4.11, 0, 1.51, 3.83, 0.1)
        p.draw(box, cream, 0.76, 3.2, 0, 1.6, 0.47, 0.14, 0, 0, 0.3)
      }
    }
  }

  for (const s of [1477, 1500, 13, 36]) {
    place(p, s, 15.9)
    stand(p, rand)
  }
}

function bay(p: Shapes, rand: () => number) {
  for (const [x, z, size] of [
    [-75, -85, 1.1], [-127, 42, 1.6], [-48, 149, 2], [68, -244, 1.7], [61, -80, 1.25],
    [197, -188, 1.65], [258, -10, 0.9], [425, -117, 2], [415, 56, 1.2], [285, 252, 2], [152, 55, 0.85],
  ] as const) {
    p.place(x, 0, z, 0, size)

    for (let i = 0; i < 7; i++) {
      const px = (rand() - 0.5) * 30
      const pz = (rand() - 0.5) * 31
      const height = 3 + rand() * 16
      p.draw(rock, 0xbd7950, px, 0, pz, 14, height, 16)
      p.draw(rock, i % 2 ? 0x4eb656 : 0x79cc56, px, height * 0.77, pz, 11.5, height * 0.58, 13)
    }
  }

  lighthouse(p, -25, -162, 0.92)
  lighthouse(p, -38, 53, 0.84)
  lighthouse(p, 377, 134, 1.25)

  for (const [x, z, scale] of [[-35, -80, 1], [-29, 20, 0.77], [50, 16, 1.1], [265, -52, 1],
    [189, -108, 0.86], [385, -67, 1.1], [163, 180, 1.3], [224, 46, 1.1]] as const) {
    p.place(x, 0, z, rand() * 1.6, scale)
    p.draw(rock, coral, 0, 0.46, 0, 6.9, 1.2, 2.5)
    p.draw(rock, cream, 0, 1.2, 0, 6.7, 0.94, 2.33)
    p.draw(box, dark, 0, 8, 0, 0.19, 14, 0.19)
    p.draw(cone, cream, -1.38, 8, 0, 2.87, 11.5, 0.48, 0, 0, -0.24)
    p.draw(cone, gold, 1.14, 6.8, 0, 2.3, 8.5, 0.36, 0, 0, 0.26)
  }
}

function sky(p: Shapes, rand: () => number) {
  for (let i = 0; i < 60; i++) {
    p.place(rand() * 680 - 160, 35 + rand() * 36, rand() * 630 - 315)
    for (let j = -2; j <= 2; j++) {
      p.draw(rock, 0xfffdf4, j * 8, 0, rand() * 5, 13, 12 - Math.abs(j) * 3 + rand() * 3, 11)
    }
  }

  for (const [x, y, z, color] of [[-50, 31, -37, coral], [52, 46, -144, gold], [132, 45, 54, blue],
    [308, 38, -75, coral], [263, 36, 97, gold], [-48, 35, 116, coral]] as const) {
    p.place(x, y, z)
    p.draw(balloon, color, 0, 0, 0, 6, 7.25, 6)
    p.draw(drum, cream, 0, 0.32, 0, 6.08, 1.79, 6.08)
    p.draw(taper, color, 0, -5, 0, 3, 5, 3, Math.PI)
    p.draw(box, 0xa7542a, 0, -10, 0, 3.15, 2.3, 3.15)
    for (const side of [-1, 1]) p.beam(dark, [side * 1.33, -9, 0], [side * 2.6, -6, 0], 0.13)
  }
}

export function buildCoast() {
  let seed = 723
  const rand = () => {
    seed = Math.imul(seed, 16807) >>> 0
    return seed / 4294967296
  }

  const world = new Group()
  const sea = new Mesh(new PlaneGeometry(1400, 1400), new MeshBasicMaterial({ color: 0x15c9de }))
  sea.rotation.x = -Math.PI / 2
  world.add(sea)

  const backdrop = new Shapes()
  for (let i = 0; i < 1400; i++) {
    backdrop.draw(box, 0x72f4ff, rand() * 605 - 125, 0, rand() * 570 - 285, rand() * 6, 0.07, 0.48)
  }

  bay(backdrop, rand)
  sky(backdrop, rand)
  world.add(backdrop.build())

  const props = new Shapes()
  shore(props, rand)
  world.add(props.build(true))

  return world
}
