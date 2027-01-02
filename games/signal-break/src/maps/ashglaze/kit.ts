import { Matrix4, Vector3 } from 'three'
import type { Frame } from '../fabric.ts'
import { Kit as Shared } from '../kit.ts'
import type { Finish } from './finishes.ts'

const wrought = { tint: 0x38312d, cast: false }

export class Kit extends Shared<Finish> {
  // A paper lantern with a dark frame. Its cord reaches up to the height of
  // what it hangs from. Without one it stands on what is below it.
  lantern(x: number, y: number, z: number, hook: number | undefined, strength = 4, size = .2, tint = 0x94421c) {
    const { fabric, skins } = this
    const profile = [[.52, -.92], [.86, -.62], [1, 0], [.86, .62], [.52, .92]] as const
    fabric.lathe(skins.bulb, new Matrix4().makeTranslation(x, y, z), profile.map(([r, h]) => [r * size, h * size] as const), 14,
      { tint, cast: false })
    for (const side of [-1, 1]) {
      fabric.lathe(skins.iron, new Matrix4().makeTranslation(x, y + side * size * .97, z),
        [[size * .58, -.022], [size * .58, .022]], 14, { tint: 0x3c2f28, cast: false })
    }
    for (let i = 0; i < 7; i++) {
      const angle = 2 * Math.PI * i / 7
      const rib = profile.map(([r, h]) => new Vector3(x + Math.cos(angle) * r * size * 1.01, y + h * size,
        z + Math.sin(angle) * r * size * 1.01))
      for (let j = 0; j + 1 < rib.length; j++) fabric.rod(skins.iron, rib[j]!, rib[j + 1]!, .005, { tint: 0x4a3024, cast: false }, 4)
    }
    this.shine(new Vector3(x, y, z), strength, size * .8, [1, .5, .2])
    if (hook === undefined) return
    fabric.rod(skins.iron, new Vector3(x, y + size, z), new Vector3(x, hook, z), .007, { tint: 0x3c2f28, cast: false }, 5)
    fabric.lathe(skins.iron, new Matrix4().makeTranslation(x, y - size * 1.5, z), [[.004, 0], [.03, .04], [.012, size * .45]], 6,
      { tint: 0x8c2f22, cast: false })
  }

  // An iron bar that curves from one point to another and holds a lantern.
  private bend(points: readonly Vector3[], radius: number) {
    for (const [i, p] of points.slice(1).entries()) this.fabric.rod(this.skins.iron, points[i]!, p, radius, wrought, 6)
  }

  // A lantern on an arm that stands off a wall, or off something that is `from` in front of it.
  arm(f: Frame, u: number, y: number, reach: number, strength: number, size: number, from = 0) {
    const long = reach - from, drop = Math.min(.3, .8 * long)
    f.box(this.skins.iron, u, y - drop / 2, from + .012, .06, drop + .1, .024, wrought)
    this.bend([f.at(u, y, from), f.at(u, y, reach + .03)], .012)
    this.bend(Array.from({ length: 6 }, (_, i) => {
      const turn = i * Math.PI / 10
      return f.at(u, y - drop * (1 - Math.sin(turn)), from + .02 + drop * (1 - Math.cos(turn)))
    }), .009)
    const { x, z } = f.at(u, 0, reach)
    this.lantern(x, y - .2 - size, z, y, strength, size)
  }

  // A lantern on an iron post whose crook leans over along Z.
  crook(x: number, foot: number, z: number, height: number, lean: 1 | -1, strength: number, size: number) {
    const top = foot + height, radius = .21
    this.fabric.lathe(this.skins.iron, new Matrix4().makeTranslation(x, foot, z),
      [[.07, 0], [.07, .02], [.034, .05], [.02, .13]], 10, wrought)
    this.bend([new Vector3(x, foot, z), new Vector3(x, top, z)], .018)
    this.bend(Array.from({ length: 9 }, (_, i) => {
      const turn = i * Math.PI / 8
      return new Vector3(x, top + radius * Math.sin(turn), z + lean * radius * (1 - Math.cos(turn)))
    }), .014)
    this.lantern(x, top - .2 - size, z + lean * 2 * radius, top, strength, size)
  }
}
