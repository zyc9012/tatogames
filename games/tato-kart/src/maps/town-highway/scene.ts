import { CylinderGeometry, TorusGeometry } from 'three'

import { box, drum, Shapes } from '../../render/shapes.ts'
import { beside } from '../course.ts'
import { roadPlacer, roadSurface } from '../surface.ts'
import { townHighway } from './layout.ts'
import { buildTown } from './scenery.ts'

const { barrier, bridge, tunnel, frameAt, onBridge, inTunnel, lapLength } = townHighway
const place = roadPlacer(townHighway)
const navy = 0x182944
const cream = 0xfff5d5
const yellow = 0xffd632
const vermilion = 0xe44634
const blue = 0x159bee
const cap = new CylinderGeometry(0.1, 1, 1, 4)
const arch = new TorusGeometry(1, 0.085, 6, 32, Math.PI)

function surface() {
  return roadSurface(townHighway, (s, strip) => {
    const inside = inTunnel(s)
    const elevated = onBridge(s)
    const { bend, y } = frameAt(s)
    const road = inside ? 0x493d38 : elevated ? 0x555c68 : 0x4b505c

    // Split the wide deck at the paint so hills don't swallow the lane lines.
    for (const side of [-1, 1]) {
      const edge = side * barrier
      const line = side * 0.92
      strip(road, 0, line)
      strip(0xf6f3e5, line, line + side * 0.3)
      strip(road, line + side * 0.3, side * 13)
      strip(road, side * 13, edge)

      if (inside) {
        const lamp = s % 24 < 6
        strip(0xc6a881, edge, edge, 0, 1.3)
        strip(lamp ? 0xa27c56 : 0x856b52, edge, edge, 1.3, 6)
        strip(0x5b463a, edge, side * 24, 6, 10)
        strip(0x493a34, side * 24, side * 18, 10, 14)
        strip(lamp ? 0xffe384 : 0x352e31, side * 18, side * 16, 14, 14.8)
        strip(0x54433a, side * 16, side * 10, 14.8, 16)
        strip(0xeac67a, edge - side * 1.1, edge - side * 0.8, 0.035)
      } else if (elevated) {
        strip(0xf6f3e5, edge - side * 1.2, edge - side * 0.85, 0.035)
        strip(0x334961, edge, edge, -3.5, 0.65)
        strip(0xd6dfdb, edge, edge, 0.95, 2.05)
        strip(0x61778c, edge, edge, 2.05, 2.24)
        strip(cream, edge, edge + side * 0.6, 2.24)
      } else {
        const curb = bend * side < -0.007 ? 0xf04e45 : bend * side > 0.007 ? yellow : blue
        const park = (s > 415 && s < 965) || (s > 2700 && s < 3260)
        strip(s % 8 < 4 ? cream : curb, edge, edge, 0, 0.72)
        strip(s % 8 < 4 ? cream : curb, edge, edge + side * 0.85, 0.72)
        strip(park ? 0x92d33c : 0xdf9671, edge + side * 0.85, side * 33, 0.72)
        strip(0x78be49, side * 33, side * 41, 0.72, 0.4)
        strip(0x88705c, side * 41, side * 41, 0.4, -y - 1)
        if (s > 3250 && s < 3500) {
          strip(0x41685b, side * 31, side * 31, 0.7, 4.5)
          for (const h of [1, 2.2, 4.2]) strip(cream, side * 30.9, side * 30.9, h, h + 0.3)
        }
      }
    }

    if (s % 16 < 10 && s > 5 && s < lapLength - 5) strip(yellow, -0.39, 0.39, 0.02)
    if (inside) strip(s % 24 < 6 ? 0x795b44 : 0x624c3e, -10, 10, 16)
  })
}

function grid(p: Shapes) {
  place(p, 0, 0)
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 4; j++) {
      p.draw(box, (i + j) % 2 ? 0x47c7ef : 0xf3ffff, 2 * i - 25, 0.01, 2 * j - 3, 2, 0.045, 2)
    }
  }

  p.draw(box, navy, 0, 14, 0, 56, 4.8, 2.2)
  p.draw(box, yellow, 0, 16.6, 0, 57, 0.55, 2.6)
  p.draw(box, blue, 0, 11.5, 0, 55, 0.42, 2.4)
  p.draw(drum, vermilion, 0, 14, 0, 3.85, 3, 3.85, Math.PI / 2)
  p.draw(drum, cream, 0, 14, 0, 3.17, 3.2, 3.17, Math.PI / 2)
  p.draw(drum, blue, 0, 14, 0, 2.7, 3.3, 2.7, Math.PI / 2)

  for (const side of [-1, 1]) {
    const x = side * 27.5
    p.draw(box, navy, x, 8.5, 0, 2.8, 17, 3.8)
    for (const y of [1, 4, 10, 16]) p.draw(box, yellow, x, y, 0, 3.2, 1.2, 4)
    p.draw(box, yellow, side * 0.63, 14, 0, 1.25, 3.6, 3.5, 0, 0, -side * 0.46)
    for (let col = 0; col < 12; col++) {
      for (let row = 0; row < 4; row++) {
        if ((row + col) % 2 === 0) p.draw(box, cream, side * (13.8 + col), 12.5 + row, 0, 1, 1, 2.31)
      }
    }
    for (let i = 0; i < 3; i++) {
      for (const y of [-1, 1]) {
        p.draw(box, yellow, side * (6 + i * 2.35), 14 + y * 0.79, 0, 0.96, 2.35, 2.42, 0, 0, -side * y * 0.67)
      }
    }
  }
}

function townGate(p: Shapes, s: number) {
  place(p, s, 0)
  p.draw(arch, 0xffefd4, 0, 0.4, 0, 28.7, 17, 2.3)
  p.draw(box, cream, 0, 19.7, 0, 57, 6.1, 6)
  p.draw(box, 0x326bab, 0, 23, 0, 61, 1.2, 8)
  for (const side of [-1, 1]) {
    const x = side * 28.5
    p.draw(box, 0xf7d9a5, x, 12, 0, 6.3, 24, 8)
    p.draw(cap, 0x185eaa, x, 28, 0, 6.6, 11, 6.6, 0, Math.PI / 4)
    p.draw(drum, yellow, x, 33, 0, 0.5, 2.8, 0.5)
    p.draw(box, 0x8055d9, x, 16.4, 0, 3.2, 9, 8.2)
    for (const col of [5, 10, 15, 20]) p.draw(box, 0x426589, side * col, 20, 0, 1.5, 2.6, 6.1)
  }
}

function viaduct(p: Shapes) {
  for (let s = bridge[0]; s < bridge[1]; s += 6) {
    for (const side of [-1, 1]) {
      place(p, s, side * (barrier + 0.2))
      p.draw(box, 0x839299, 0, 1.1, 0, 0.65, 2.44, 0.74)
      if (s % 60 === 0) p.draw(box, 0x8d989e, -side * 6, -21, 0, 5, 41, 6)
    }
  }

  const towers = [1692, 1914, 2082, 2304]
  for (const s of towers) {
    place(p, s, 0)
    for (const side of [-1, 1]) {
      const x = side * 30
      p.draw(box, 0xbd362e, x, 13, 0, 7, 113, 10)
      p.draw(box, vermilion, x, 38, 0, 5.1, 62, 11)
      p.draw(box, 0xff8d58, x, 69.5, 0, 7.5, 1.4, 11)
      p.beam(vermilion, [x, 13, 0], [x * 0.62, 24, 0], 3)
    }
    for (const y of [25, 45, 63]) p.draw(box, vermilion, 0, y, 0, 61, 5.5, 7)
  }

  // Keep the cables tied to the deck as it climbs over the river.
  p.place(0, 0, 0)
  for (let i = 1; i < towers.length; i++) {
    const from = towers[i - 1]!
    const to = towers[i]!
    for (const side of [-1, 1]) {
      let last: [number, number, number] | undefined
      for (let s = from; s <= to; s += 6) {
        const point = beside(frameAt(s), side * 28)
        const t = (s - from) / (to - from)
        const y = point.y + 9 + 55 * (2 * t - 1) ** 2
        const top: [number, number, number] = [point.x, y, point.z]
        if (last) p.beam(navy, last, top, 0.94)
        p.beam(0x48576a, top, [point.x, point.y, point.z], 0.21)
        last = top
      }
    }
  }
}

function roadside(p: Shapes) {
  for (const s of tunnel) {
    place(p, s, 0)
    p.draw(arch, 0xbecbd6, 0, 4, 0, 27.9, 13, 16)
    for (const side of [-1, 1]) {
      p.draw(box, 0xafb7bd, side * 27.72, 2, 0, 4, 4.3, 2.6)
      const x = side * 9
      p.draw(box, navy, x, 12.65, 0, 5.7, 3.6, 2.1)
      for (const sign of [-1, 1]) {
        p.draw(box, 0x68ff75, x + sign * 0.83, 12.6, 0, 0.75, 2.86, 2.3, 0, 0, -sign * 0.76)
      }
    }
  }

  for (let s = 0; s < lapLength; s += 6) {
    if (inTunnel(s)) continue
    const bend = frameAt(s).bend
    const turn = Math.sign(bend)
    if (Math.abs(bend) > 0.008) {
      place(p, s, -turn * (barrier + 1), turn * 1.33)
      p.draw(box, navy, 0, 2.96, 0, 6.7, 4.5, 0.52)
      for (const sign of [-1, 1]) {
        p.draw(box, yellow, 0, 2.96 + sign * 0.91, 0.31, 3.72, 1.08, 0.12, 0, 0, -turn * sign * 0.63)
      }
    }

    if (s % 42 !== 0 || s === 0) continue
    for (const side of [-1, 1]) {
      place(p, s, side * (barrier + 1.5))
      p.draw(drum, navy, 0, 6, 0, 0.23, 12, 0.23)
      p.draw(drum, 0x475b73, 0, 1, 0, 0.53, 2.6, 0.53)
      p.beam(navy, [0, 12, 0], [-side * 3, 13, 0], 0.46)
      p.draw(box, 0x334b68, -side * 3.5, 13, 0, 2, 0.6, 1.15)
      p.draw(box, cream, -side * 3.5, 12.68, 0, 1.82, 0.16, 1.05)
    }
  }
}

export function buildTownHighway() {
  const p = new Shapes()
  grid(p)
  townGate(p, 339)
  townGate(p, 2682)
  viaduct(p)
  roadside(p)
  return surface().add(p.build(true), buildTown())
}
