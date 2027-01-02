import { Matrix4 } from 'three'
import { Frame } from '../../fabric.ts'
import { carriesOn, type Front } from '../fronts.ts'
import { moonWindow } from '../joinery.ts'
import type { Kit } from '../kit.ts'
import { seagreen } from '../looks.ts'
import { mx, mz } from '../plan.ts'
import { stepped } from '../roofs.ts'

const granite = 0xe2e4de

// A band of blue and white tiles below the eaves. The strip repeats itself.
function frieze(kit: Kit, f: Frame, length: number, y: number) {
  const start = f.at(0, 0, 0)
  const from = ((start.x + start.z) / 4.8) % 1
  f.sheet(kit.skins.mural, 0, y, length, y + .4, .035, { picture: [from, .0765, from + length / 9.6, .119], grain: 7, cast: false })
  for (const edge of [y - .04, y + .44]) f.box(kit.skins.stone, length / 2, edge, .03, length, .07, .1, { tint: granite, cast: false })
}

// The potters' guild shows what its kilns can do: a hall of celadon bricks
// that stands at the end of Mid and between both streets to A.
export function hall(kit: Kit, fronts: readonly Front[]) {
  const { fabric, skins } = kit
  for (const w of fronts) {
    if (w.look?.finish !== 'glazed' || w.length < .5) continue
    frieze(kit, w.frame, w.length, 7.72)
    // White stones turn the corners.
    for (const right of [false, true]) {
      if (w.length < 1.2 || carriesOn(fronts, w, right)) continue
      for (let y = Math.max(w.ground(.1), w.ground(w.length - .1)) + .62, i = 0; y < 7.5; y += .36, i++) {
        // Each reaches around the corner, a little below the face of the next one.
        const wide = i % 2 ? .32 : .21
        const middle = wide / 2 - .02
        w.frame.box(skins.lime, right ? w.length - middle : middle, y + .17, .012, wide, .335, .05, { tint: 0xf4f2ea, cast: false })
      }
    }
  }

  // Its face to Mid carries a moon window below a gable of its own.
  const west = new Frame(fabric, mx(554), mz(508), [-1, 0])
  moonWindow(west, skins, 1.64, 5.05, .98, 0xe6e2d2)
  for (const u of [.42, 2.86]) {
    const vase = west.place(u, 3.62, .075)
    kit.put('Ginger', vase.elements[12]!, 3.62, vase.elements[14]!, u, [1.05, 1.15, .55], { cast: false })
    west.box(skins.stone, u, 3.56, .09, .4, .09, .2, { tint: granite })
  }
  const crown = new Frame(fabric, mx(550), mz(500), [-1, 0])
  stepped(crown, skins, 6.1, 8.72, skins.glazed, seagreen)
  const pearl = crown.at(3.05, 0, -.17)
  fabric.lathe(skins.glaze, new Matrix4().makeTranslation(pearl.x, 10.98, pearl.z),
    [[.13, 0], [.09, .08], [.2, .28], [.21, .4], [.12, .54], [.04, .6], [0, .78]], 14, { tint: 0x7fb8a0 })
}
