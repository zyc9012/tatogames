import { Matrix4, Vector3 } from 'three'
import type { Paint } from '../fabric.ts'
import { railing, type Kit } from './details.ts'
import { sill } from './finishes.ts'

// The dam holds back the lake with slanting vaults between buttresses, ten
// metres apart. Only its foot stands near the attackers.
const toe = 109.7, crest = 121.7, height = 35, pitch = 10, thick = .85
const first = -44, last = 156

export function dam(kit: Kit) {
  const { fabric, skins } = kit
  const lifts = 4
  const front = (y: number) => toe + (crest - toe) * Math.max(0, y - 1.5) / (height - 2.7)
  for (let z = first; z <= last; z += pitch) {
    // Both flanks and the slanted front, in the lifts that were poured.
    for (let k = 0; k < lifts; k++) {
      const [y0, y1] = [1.5 + (height - 1.5) * k / lifts, 1.5 + (height - 1.5) * (k + 1) / lifts]
      const back = (y: number) => 132.5 - 8.5 * y / height
      const paint: Paint = { grain: 1, eaves: y1 + 2.5, ground: [-6, -6] }
      const p = (x: number, y: number, side: number) => new Vector3(x, y, z + side * thick)
      fabric.quad(skins.dam, p(front(y0), y0, 1), p(back(y0), y0, 1), p(front(y1), y1, 1), p(back(y1), y1, 1), paint)
      fabric.quad(skins.dam, p(back(y0), y0, -1), p(front(y0), y0, -1), p(back(y1), y1, -1), p(front(y1), y1, -1), paint)
      // A broad rib runs up the front edge.
      const r = (y: number, side: number, out: number) => new Vector3(front(y) - out, y, z + side * 1.3)
      fabric.quad(skins.dam, r(y0, -1, .5), r(y0, 1, .5), r(y1, -1, .5), r(y1, 1, .5), paint)
      fabric.quad(skins.dam, r(y0, 1, .5), r(y0, 1, -.4), r(y1, 1, .5), r(y1, 1, -.4), paint)
      fabric.quad(skins.dam, r(y0, -1, -.4), r(y0, -1, .5), r(y1, -1, -.4), r(y1, -1, .5), paint)
      if (k) fabric.block(skins.cast, new Matrix4().makeTranslation(front(y0) - .35, y0, z), [.8, .34, 2.9], { tint: 0xe4e6de, grain: 2 })
    }
    if (z + pitch > last) continue

    // The vault between this buttress and the next, seen from its hollow side.
    const middle = z + pitch / 2, radius = (pitch - 2 * thick) / 2 + .2
    const columns = 9
    for (let k = 0; k < lifts; k++) {
      const [y0, y1] = [1 + (height - .6) * k / lifts, 1 + (height - .6) * (k + 1) / lifts]
      const at = (i: number, y: number) => {
        const angle = Math.PI * i / columns
        return new Vector3(126.2 - 4.6 * y / height + radius * .9 * Math.sin(angle), y, middle - radius * Math.cos(angle))
      }
      for (let i = 0; i < columns; i++) {
        fabric.quad(skins.dam, at(i, y0), at(i + 1, y0), at(i, y1), at(i + 1, y1),
          { grain: .8, eaves: y1 + 1.5, ground: [-6, -6], tint: 0xd4d9d2 })
      }
    }
    for (const y of [9.5, 18, 26.5]) {
      fabric.block(skins.dam, new Matrix4().makeTranslation(front(y) + 1.7, y, middle), [.5, .75, pitch - 2 * thick], { grain: 1.5 }, 'fk')
    }
  }

  // The road on the crest, its parapet, lamps and two gatehouses.
  const length = last - first + 2, middle = (first + last) / 2
  fabric.block(skins.cast, new Matrix4().makeTranslation(123, height + .35, middle), [5.6, .7, length], { grain: 1.5, tint: sill }, 'r')
  railing(kit, [new Vector3(120.4, height + .7, first - 1), new Vector3(120.4, height + .7, last + 1)], 1.1, 2.5, 0xb7c2bc)
  for (let z = first + 6; z < last; z += 20) {
    fabric.rod(skins.machine, new Vector3(120.8, height + .7, z), new Vector3(120.8, height + 6.4, z), .07, { tint: 0xb7c2bc }, 6)
    fabric.rod(skins.machine, new Vector3(120.8, height + 6.4, z), new Vector3(119.3, height + 6.8, z), .05, { tint: 0xb7c2bc }, 6)
    fabric.box(skins.machine, 119.1, height + 6.8, z, .7, .12, .3, { tint: 0xe9eee9 })
  }
  for (const z of [36, 56]) {
    const place = (y: number) => new Matrix4().makeTranslation(123.2, y, z)
    fabric.block(skins.lime, place(height + 3), [4.8, 4.6, 6.8], { grain: 2, eaves: height + 5.4, ground: [height + .7, height + .7] }, 'b')
    fabric.block(skins.cast, place(height + 5.45), [6, .34, 7.8], { grain: 2, tint: sill })
    for (const dz of [-2.2, -.75, .75, 2.2]) fabric.box(skins.glass, 120.78, height + 3.2, z + dz, .06, 2, 1.05, { tint: 0x232b2e })
  }
}
