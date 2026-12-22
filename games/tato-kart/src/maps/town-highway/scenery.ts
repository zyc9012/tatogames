import { CylinderGeometry } from 'three'

import { box, cone, drum, rock, Shapes, taper } from '../../render/shapes.ts'
import { roadPlacer } from '../surface.ts'
import { townHighway } from './layout.ts'

const place = roadPlacer(townHighway)
const halfTurn = Math.PI / 2
const gable = new CylinderGeometry(1, 1, 1, 3)
const plaster = 0xffebbc
const timber = 0x84412f
const ink = 0x233454
const roofs = [0xe65734, 0xb33c38, 0x277ec1, 0x137f88]

function house(p: Shapes, roof: number, shop: boolean) {
  p.draw(box, plaster, 0, 3, 0, 22, 22, 16)
  p.draw(gable, plaster, 0, 16.6, 0, 12.7, 16, 5.3, -halfTurn)
  p.draw(box, timber, 0, 7.4, 0, 22.3, 0.5, 16.5)
  p.draw(box, timber, 0, 14, 0, 22.3, 0.7, 16.5)
  p.draw(box, timber, 0, 3, 8.15, 3.7, 6, 0.4)
  p.draw(box, 0x5087b2, 0, 4.1, 8.4, 2.65, 2.94, 0.15)
  p.draw(drum, timber, 0, 17.1, 8.2, 1.87, 0.55, 1.87, halfTurn)
  p.draw(drum, 0x91defb, 0, 17.1, 8.54, 1.38, 0.25, 1.38, halfTurn)
  p.draw(box, 0xb4573d, -6, 18, -3, 2.6, 6.9, 2.6)
  p.draw(box, plaster, -6, 21, -3, 3.3, 0.81, 3.3)

  for (const side of [-1, 1]) {
    p.draw(box, roof, side * 6, 17.68, 0, 14.98, 0.94, 19, 0, 0, -side * 0.618)
    p.draw(box, timber, side * 10.6, 7, 0, 0.69, 14.6, 16.54)
    for (const h of [4, 10.6]) {
      const x = side * 6.7
      p.draw(box, timber, x, h, 0, 4.9, 4.47, 16.4)
      p.draw(box, 0x477491, x, h, 0, 4.3, 3.86, 16.6)
      p.draw(box, plaster, x, h, 8.4, 0.27, 3.9, 0.15)
      p.draw(box, plaster, x, h + 0.45, 8.4, 4.5, 0.25, 0.16)
      p.draw(box, timber, x, h - 2.3, 8.64, 5.4, 0.48, 1.54)
    }
  }

  if (shop) {
    for (let i = -4; i <= 4; i++) {
      const stripe = i % 2 ? plaster : roof
      p.draw(box, stripe, i * 2.2, 6.63, 10, 2.2, 0.44, 4.45, 0.28)
      p.draw(box, stripe, i * 2.2, 5.6, 12, 2.2, 1.14, 0.35)
    }
  }
}

function tree(p: Shapes, blossom: boolean) {
  p.draw(taper, timber, 0, 5, 0, 1.2, 11, 1.2)
  p.draw(rock, blossom ? 0xf797ae : 0x61ab38, 0, 11.6, 0, 7.3, 6.5, 6.85)
  for (let i = 0; i < 4; i++) {
    const color = blossom ? (i % 2 ? 0xffc8d8 : 0xffaec6) : (i % 2 ? 0xb9e643 : 0x90ce30)
    p.draw(rock, color, Math.sin(i * 1.57) * 3.4, 13.8 + i % 2 * 1.8, Math.cos(i * 1.57) * 3.4, 5.4, 5.5, 5.7)
  }
}

function village(p: Shapes) {
  // Leave the inner islands of tight turns clear of facades.
  for (let s = 0; s < townHighway.lapLength; s += 12) {
    if (s >= 1008 && s < 2568) continue
    const { bend } = townHighway.frameAt(s)
    for (const side of [-1, 1]) {
      const block = Math.floor(s / 36) + (side > 0 ? 3 : 0)
      const park = (s >= 408 && s <= 960) || (s >= 2724 && s < 3264)
      if (side * bend > 0.014) continue

      const island = side > 0 && s >= 2736 && s <= 3180
      if (s % 36 === 0 && !island && (!park || side * bend < -0.006)) {
        place(p, s, side * 49, -side * halfTurn, 0.92 + (block % 4) * 0.094)
        house(p, roofs[block % roofs.length]!, block % 3 !== 0)
      }

      if (s % 36 === 12 && !(s >= 3264 && s < 3432 && side < 0)) {
        place(p, s, side * 36, s, 0.72 + 0.14 * (block % 4))
        tree(p, block % 3 !== 1)
      }

      if (s < 24 || s > townHighway.lapLength - 24 || (s >= 3264 && s < 3504)) continue
      place(p, s, side * 32, 0, 1, true)
      p.draw(box, 0xba6043, 0, 1.6, 0, 1.8, 2, 12.2)
      p.draw(box, plaster, 0, 2.68, 0, 2.16, 0.4, 12.3)
      p.draw(box, 0x64b439, 0, 3.33, 0, 1.89, 1.25, 11.9)
      p.draw(box, 0x9ce541, 0, 4, 0, 1.81, 0.27, 11.9)
    }
  }
}

function clockTower(p: Shapes) {
  p.place(1049, 6, 635, Math.PI)
  p.draw(box, plaster, 0, 30, 0, 15, 66, 15)
  p.draw(box, 0xc86b47, 0, 32, 0, 8, 40, 15.3)
  p.draw(box, 0x4c6277, 0, 33, 0, 5.7, 36, 15.46)
  for (const y of [53, 67]) p.draw(box, timber, 0, y, 0, 19, 1.9, 19)
  p.draw(box, 0xeabb81, 0, 60, 0, 16.75, 13, 16.75)
  p.draw(drum, ink, 0, 60, 0, 6.2, 17.2, 6.2, halfTurn)
  p.draw(drum, plaster, 0, 60, 0, 5.41, 17.45, 5.41, halfTurn)
  p.draw(box, ink, 0.9, 61.64, 0, 0.55, 4.2, 17.8, 0, 0, -0.52)
  p.draw(box, ink, -1.22, 60.72, 0, 0.7, 3.46, 17.8, 0, 0, 1.07)
  p.draw(cone, 0x238a97, 0, 76, 0, 13, 19, 13)
  p.draw(drum, 0xffbf33, 0, 85, 0, 0.62, 8, 0.62)
}

function fountain(p: Shapes) {
  p.place(1158, 20, 544)
  p.draw(drum, 0x87ca39, 0, -11, 0, 31, 24, 31)
  for (const [h, r] of [[2, 22], [10, 12], [17, 7]] as const) {
    p.draw(drum, 0xffcb70, 0, h, 0, r, 2.8, r)
    p.draw(drum, 0x28dafa, 0, h + 1.38, 0, r - 1, 0.44, r - 1)
    p.draw(taper, plaster, 0, h + 4, 0, 3.65, 7, 3.65)
    if (h === 2) continue
    for (let i = 0; i < 12; i++) {
      const spin = i * Math.PI / 6
      p.draw(drum, 0x61edff, Math.sin(spin) * r, h - 3, Math.cos(spin) * r, 0.57, 8.8, 0.57)
    }
  }
  p.draw(rock, 0xffb221, 0, 27, 0, 6.4, 6.4, 6.4)
}

function landscape(p: Shapes) {
  p.draw(box, 0x2acbdf, 620, -2, 390, 2600, 4, 2200)
  p.draw(box, 0x79be4b, 620, -1, 860, 2400, 3, 1210)
  p.draw(box, 0x88ca52, 620, -1, -490, 2400, 3, 830)

  for (let s = townHighway.tunnel[0]; s <= townHighway.tunnel[1]; s += 24) {
    place(p, s, 0)
    p.draw(rock, 0x89cb4a, 0, 34, 0, 42, 15, 25)
    for (const side of [-1, 1]) p.draw(rock, 0xd5b477, side * 49, 9, 0, 22, 33, 30)
  }

  p.place(0, 0, 0)
  for (let i = 0; i < 34; i++) {
    const angle = i * 2.4
    const x = 660 + Math.cos(angle) * 835
    const z = 434 + Math.sin(angle) * 682
    const h = 72 + (i * 43 % 89)
    p.draw(rock, 0x77af83, x, 0, z, 159, h, 135)
    p.draw(rock, 0xa4cd73, x, h * 0.61, z, 87, h * 0.48, 74)
    p.draw(rock, 0xfafcff, x * 0.91, 104 + i % 3 * 25, z * 0.87, 70, 13, 29)
  }

  for (const [x, z] of [[321, 318], [457, 327], [735, 395], [908, 347], [481, 948], [183, 699]] as const) {
    p.draw(rock, 0x8ed14f, x, 0, z, 78, 21, 65)
    p.draw(taper, plaster, x, 36, z, 8, 36, 8)
    p.draw(cone, 0xcf4635, x, 60, z, 11, 15, 11)
    for (const side of [-1, 1]) {
      for (const angle of [0.63, 2.2]) p.draw(box, 0xf8f6ef, x, 48, z + side * 10, 2.7, 39, 1, 0, 0, angle)
    }
    p.draw(drum, timber, x, 48, z, 2.61, 26, 2.61, halfTurn)
  }
}

export function buildTown() {
  const far = new Shapes()
  landscape(far)
  const street = new Shapes()
  village(street)
  clockTower(street)
  fountain(street)
  return far.build().add(street.build(true))
}
