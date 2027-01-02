import { Vector3 } from 'three'
import { choices } from '../../choices.ts'
import { archway, beam, filling, insulator, surround, turned, wire, type Kit } from '../details.ts'
import { onWall } from '../faces.ts'
import { green, iron } from '../finishes.ts'
import { churns, pole } from '../layout.ts'
import { brow, m, pavementAt } from '../plan.ts'

// The white line along the edge of the goods platform.
function edge({ fabric, skins }: Kit) {
  const p = (x: number, z: number) => new Vector3(m(x), brow + .008, m(z))
  fabric.quad(skins.paint, p(119.5, 569), p(184, 569), p(119.5, 568), p(184, 568), { tint: 0xd8d2c0, grain: 9, cast: false })
}

// Milk waits for the next train in churns of dull tin.
function milk({ fabric, skins }: Kit) {
  for (const { x, y, z } of churns) {
    const tint = 0xc6cac8, a = choices(x, z).next() * Math.PI, [c, s] = [Math.cos(a), Math.sin(a)]
    fabric.lathe(skins.steel, turned(new Vector3(x, y, z), a), [
      [.165, 0], [.165, .03], [.165, .03], [.158, .05], [.17, .2], [.17, .36], [.16, .42], [.105, .5], [.1, .54], [.1, .54],
      [.125, .56], [.13, .62], [.13, .62], [.1, .645], [0, .65],
    ], 16, { tint })
    for (const side of [-1, 1]) {
      const at = (r: number, h: number) => new Vector3(x + c * side * r, y + h, z + s * side * r)
      fabric.rod(skins.steel, at(.14, .46), at(.2, .5), .011, { tint, cast: false }, 5)
      fabric.rod(skins.steel, at(.2, .5), at(.12, .58), .011, { tint, cast: false }, 5)
    }
  }
}

// The telegraph comes in on a pole at the corner of the platform. Its wires go
// on to the houses, each to a bracket below the eaves.
const brackets: readonly (readonly [x: number, z: number, y: number, nx: number, nz: number])[] = [
  [66, 631, 9.9, 1, 0], [260, 604, 10.2, -1, 0], [69, 470, 8.4, 1, 0],
]

function telegraph(kit: Kit) {
  const { fabric, skins } = kit, { x, y, z, high } = pole, top = y + high, wood = { tint: 0x8d7a66 }
  fabric.lathe(skins.plank, turned(new Vector3(x, y - .1, z), 1),
    [[.125, 0], [.115, 3], [.1, 6], [.085, high], [.085, high], [0, high + .14]], 10, { tint: 0x86725f })
  const bells = [top - .3, top - .85].flatMap(h => {
    const at = (o: number, lift: number) => new Vector3(x + o, h + lift, z + .11)
    beam(kit, 'plank', at(-.8, 0), at(.8, 0), .09, .11, wood)
    for (const side of [-1, 1]) fabric.rod(skins.steel, at(side * .42, -.04), at(0, -.42), .014, { tint: iron }, 5)
    return [-.72, -.42, .42, .72].map(o => insulator(kit, at(o, .05)))
  })
  for (const [i, [bx, bz, by, nx, nz]] of brackets.entries()) {
    const f = onWall(fabric, m(bx), m(bz), [nx, nz], [by - .1, by + .1], .4)
    f.box(skins.steel, 0, by, .02, .7, .07, .04, { tint: iron, step: 2 })
    for (const [k, u] of [-.28, .28].entries()) {
      fabric.rod(skins.steel, f.at(u, by, .03), f.at(u, by, .26), .016, { tint: iron }, 6)
      wire(kit, bells[(3 * i + 5 * k) % bells.length]!, insulator(kit, f.at(u, by, .26)), .5)
    }
  }
}

// The green door of the corner house. The pavement falls past it, so its
// threshold is level with the upper side.
function door(kit: Kit) {
  const { skins } = kit, y = pavementAt(289), w = 1.45, [spring, rise] = [2.15, .5]
  const f = onWall(kit.fabric, m(296.5), m(658), [0, 1], [y + .1, y + 2.9], 1), metal = { tint: 0x2c302f, cast: false }
  f.box(skins.stone, 0, y - .14, .05, w + .56, .28, .16, { step: 1 })
  filling(f, skins.painted, 0, y, w, spring, rise, .012, { tint: green, turn: true }, skins.painted.tile)
  surround(f, skins.stone, 0, y, archway(w, spring, rise, 12), .24, .1)
  f.bar(skins.steel, 0, y + (spring + rise) / 2, .014, .05, spring + rise, .03, 0x2c302f)
  for (const side of [-1, 1]) {
    for (const h of [.3, 1.15, 2]) f.box(skins.steel, side * w / 4, y + h, .024, w / 2 - .12, .06, .024, metal)
    kit.fabric.rod(skins.steel, f.at(side * .09, y + .95, .06), f.at(side * .09, y + 1.25, .06), .013, { tint: 0xa98545, cast: false }, 6)
  }
}

export function goodsYard(kit: Kit) {
  edge(kit)
  milk(kit)
  telegraph(kit)
  door(kit)
}
