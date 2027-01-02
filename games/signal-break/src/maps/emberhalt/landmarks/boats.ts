import { Vector3 } from 'three'
import { Frame } from '../../fabric.ts'
import { beam, pipe, turned, type Kit } from '../details.ts'
import { m, waterline } from '../plan.ts'

// A clinker-built rowing boat afloat beside the platform.
function boat({ fabric, skins }: Kit, x: number, z: number, yaw: number, tint: number) {
  const f = new Frame(fabric, x, z, [Math.sin(yaw), Math.cos(yaw)]), long = 3.9, rows = 7, columns = 13
  // From the stern at -1 to the bow at 1, and from the keel at 0 to the gunwale at 1.
  const shape = (t: number, s: number) => {
    const width = .68 * (t > -.2 ? Math.sqrt(Math.max(0, 1 - ((t + .2) / 1.2) ** 2.6)) : 1 - .26 * ((t + .2) / .8) ** 2)
    const sheer = .5 + .2 * t * t + Math.max(0, .1 * t)
    return { o: width * Math.sin(s * Math.PI / 2) ** .8, y: waterline - .16 + (sheer + .16) * (1 - Math.cos(s * Math.PI / 2)) }
  }
  for (const side of [1, -1]) for (const inside of [false, true]) fabric.sheet(skins.painted, columns, rows, (column, row, p, n) => {
    const way = (side > 0) === inside ? columns - 1 - column : column, t = way / (columns - 1) * 2 - 1
    const { o, y } = shape(t, row / (rows - 1))
    p.copy(f.at(t * long / 2, y, side * Math.max(0, o - (inside ? .03 : 0))))
    n.copy(f.out).multiplyScalar(side * (inside ? -1 : 1)).setY(inside ? .8 : -.35).normalize()
    return [t * long / 3.4, row * .19 / 1.7 * 1.9]
  }, { tint: inside ? 0xb89a76 : tint })
  for (const t of [-.62, -.08, .42]) f.box(skins.plank, t * long / 2, waterline + .24, 0, .24, .04, 2 * shape(t, .8).o, { tint: 0xc4a27c })
  for (const side of [1, -1]) for (let i = 1; i < columns; i++) {
    const at = (k: number) => {
      const t = k / (columns - 1) * 2 - 1, { o, y } = shape(t, 1)
      return f.at(t * long / 2, y + .01, side * o)
    }
    fabric.rod(skins.plank, at(i - 1), at(i), .028, { tint: 0xa98258 }, 5)
  }
  // Both oars lie along the seats.
  for (const o of [-.16, .2])
    fabric.rod(skins.plank, f.at(-1.5, waterline + .3, o), f.at(1.35, waterline + .42, o * .6), .022, { tint: 0xd8b88c }, 6)
}

// A landing stage between the platform and the house of the boats.
export function boats(kit: Kit) {
  const { fabric, skins } = kit, [x0, x1, z0, z1] = [m(700), m(764), m(25), m(35)], y = waterline + .42
  for (let i = 0; i < 46; i++) {
    const w = (x1 - x0) / 46
    fabric.box(skins.plank, x0 + w * (i + .5), y, (z0 + z1) / 2, w - .014, .05, z1 - z0, { tint: [0xb8a48c, 0xa8947c, 0xc6b298][i % 3]! })
  }
  for (const z of [z0 + .12, z1 - .12]) fabric.box(skins.plank, (x0 + x1) / 2, y - .1, z, x1 - x0, .15, .12, { tint: 0x8d7c6a })
  for (let x = x0 + .1; x <= x1; x += (x1 - x0 - .2) / 4) {
    fabric.rod(skins.plank, new Vector3(x, waterline - .6, z1), new Vector3(x, y + .55, z1), .085, { tint: 0x8d7c6a }, 9)
    fabric.lathe(skins.steel, turned(new Vector3(x, y + .55, z1), 0), [[.095, -.05], [.095, .01], [0, .03]], 9, { tint: 0xd8d2c0 })
  }
  boat(kit, m(718), m(43), .12, 0x8f3b2c)
  boat(kit, m(744), m(45), -.2, 0x54736a)
  for (const [x, z, post] of [[718, 43, 712], [744, 45, 738]] as const) {
    const rope = [[m(x) - 1.7, waterline + .5, m(z)], [m(post) - .5, waterline + .3, m(38)], [m(post), y + .3, z1]] as const
    pipe(kit, rope.map(p => new Vector3(...p)), .012, 0xb9a88a, 'steel', 4)
  }
  beam(kit, 'plank', new Vector3(x0 - .2, y + .02, z0 + .5), new Vector3(x0 - .2, y + .02, z1), .2, .08, { tint: 0x8d7c6a })
}
