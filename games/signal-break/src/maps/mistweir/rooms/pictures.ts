import { Frame } from '../../fabric.ts'
import type { Kit } from '../details.ts'

// Where each picture lies on its sheet of 1024 pixels: left, top, right, bottom.
const pictures = {
  mosaic: [1, 1, 1019, 449], board: [1, 453, 1023, 803], chart: [1, 802, 319, 1023], current: [321, 802, 543, 1022],
    helmet: [545, 802, 767, 1022],
} as const

// Hang a picture on a wall by its lower middle, within a frame of timber or steel.
export function hang({ skins }: Kit, f: Frame, name: keyof typeof pictures, u: number, y: number, wide: number, high: number,
  frame?: { tint: number, wide: number, deep: number, wood?: boolean }) {
  const [x0, y0, x1, y1] = pictures[name], picture = [x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024] as const
  f.sheet(skins.prints, u - wide / 2, y, u + wide / 2, y + high, frame ? frame.deep * .6 : .012, { picture, cast: false, grain: 14 })
  if (!frame) return
  const { tint, wide: rim, deep, wood } = frame, skin = wood ? skins.oak : skins.steel
  for (const s of [-1, 1]) f.box(skin, u + s * (wide + rim) / 2, y + high / 2, deep / 2, rim, high + 2 * rim, deep, { tint })
  for (const s of [0, 1]) f.box(skin, u, y + s * high + (s - .5) * rim, deep / 2, wide, rim, deep, { tint })
}
