import { Frame } from '../../fabric.ts'
import { lattice } from '../joinery.ts'
import type { Kit } from '../kit.ts'
import { mx, mz } from '../plan.ts'

// Cranes and carp over the sea, fired on more than two hundred tiles, on the
// wall that players face as they turn into Long.
export function mural(kit: Kit) {
  const { skins } = kit
  const f = new Frame(kit.fabric, mx(520), mz(401), [0, 1])
  const [width, height] = [9.7, 9.7 * 448 / 2048]
  const [left, foot] = [(10.47 - width) / 2, 4.02]
  const [right, head] = [left + width, foot + height]
  for (const [k, v] of [[0, .5625], [1, .125]] as const) {
    f.sheet(skins.mural, left + k * width / 2, foot, left + (k + 1) * width / 2, head, .035, { picture: [0, v, 1, v + .4375], cast: false })
  }

  // Joints between the tiles.
  const tile = width / 32
  for (let i = 1; i < 32; i++) f.bar(skins.lime, left + i * tile, (foot + head) / 2, .034, .007, height, .006, 0x9aa3a4)
  for (let j = 1; j < 7; j++) f.bar(skins.lime, (left + right) / 2, foot + j * tile, .034, width, .007, .006, 0x9aa3a4)
  for (const y of [foot - .09, head + .09]) f.box(skins.glaze, (left + right) / 2, y, .045, width + .36, .17, .11, { tint: 0x3f5f94 })
  for (const u of [left - .09, right + .09]) f.box(skins.glaze, u, (foot + head) / 2, .045, .17, height + .02, .11, { tint: 0x3f5f94 })
  f.box(skins.stone, (left + right) / 2, foot - .23, .06, width + .5, .1, .16, { tint: 0xd9dbd6 })
  for (const u of [1.5, 5.235, 8.97]) lattice(f, skins, u, 7.35, 1.3, 1.15, u > 5 && u < 6 ? 'lit' : 'dark')
}
