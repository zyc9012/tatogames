import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Frame } from '../fabric.ts'
import { darkTimber, timber, type Skins } from './finishes.ts'
import { bed, tiles } from './roofs.ts'

const lamplight = 0xffb161
const granite = 0xd0d2ce
const up = new Vector3(0, 1, 0)

// Doors and windows are built onto the wall, never into it: the walls that
// stop players and bullets stay flat.
function canopy(f: Frame, skins: Skins, u: number, y: number, width: number, reach = .55) {
  const [u0, u1] = [u - width / 2, u + width / 2]
  const rise = reach * .46
  tiles(f, skins, u0, u1, [reach, y], [.02, y + rise])
  bed(f, skins, u0, u1, [reach, y], [.02, y + rise])
  f.box(skins.roof, u, y + rise + .05, .06, width + .06, .14, .13, { tint: 0x8b9396 })
  f.box(skins.plank, u, y - .06, reach - .09, width - .1, .09, .07, { tint: timber })
  for (const side of [u0 + .16, u1 - .16]) {
    f.box(skins.plank, side, y - .06, reach / 2 - .02, .07, .1, reach - .1, { tint: timber })
    f.box(skins.plank, side, y - .27, reach * .34, .06, .06, reach * .82, { tint: timber }, .86)
  }
}

export function door(f: Frame, skins: Skins, u: number, y: number, { width = 1.3, height = 2.3, tint = 0xc9b09b, hood = true,
  step = .14 } = {}) {
  const jamb = .2
  for (const side of [-1, 1]) {
    const x = u + side * (width / 2 + jamb / 2)
    f.box(skins.stone, x, y + height / 2, .045, jamb, height, .13, { tint: granite })
    f.box(skins.stone, x, y + .2, .065, jamb + .05, .4, .17, { tint: granite })
    f.box(skins.stone, u + side * (width / 2 - .07), y + height - .09, .035, .14, .18, .1, { tint: granite })
  }
  f.box(skins.stone, u, y + height + .14, .055, width + 2 * jamb + .12, .28, .15, { tint: granite })
  f.box(skins.stone, u, y + step / 2 - .06, .12, width + .34, step + .12, .28, { tint: granite })

  // Two ledged leaves with a thin gap between them.
  const leaf = width / 2 - .008
  for (const side of [-1, 1]) {
    const x = u + side * leaf / 2 + side * .004
    f.block(skins.board, x, y + height / 2 + step / 4, .006, leaf - .004, height - step / 2, .05, { tint, turn: false, grain: 6 }, 'kb')
    for (const rail of [.16, .52, .9]) f.box(skins.plank, x, y + height * rail, .038, leaf - .05, .1, .022, { tint, cast: false })
    f.box(skins.iron, u + side * .085, y + 1.04, .05, .05, .17, .02, { tint: 0x4d4842, cast: false })
    f.box(skins.iron, u + side * .085, y + 1.0, .068, .075, .02, .02, { tint: 0x7c6a45, cast: false })
  }
  if (hood) canopy(f, skins, u, y + height + .62, width + 1.05)
}

export type Light = 'dark' | 'lit' | 'shut'

// A paper window behind a timber lattice.
export function lattice(f: Frame, skins: Skins, u: number, y: number, w: number, h: number, light: Light, tint = darkTimber, trim = true) {
  const rail = .065
  if (trim) {
    f.box(skins.stone, u, y - h / 2 - .06, .06, w + .26, .075, .17, { tint: granite })
    f.box(skins.stone, u, y + h / 2 + .075, .04, w + .3, .11, .11, { tint: granite })
  }
  for (const side of [-1, 1]) {
    f.box(skins.plank, u + side * (w / 2 - rail / 2), y, .035, rail, h, .08, { tint })
    f.box(skins.plank, u, y + side * (h / 2 - rail / 2), .035, w, rail, .07, { tint })
  }
  if (light === 'shut') {
    f.block(skins.board, u, y, .012, w - 2 * rail, h - 2 * rail, .04, { tint, grain: 5, cast: false }, 'kbtlr')
    for (const side of [-.3, .3]) f.box(skins.plank, u, y + side * h, .04, w - 2 * rail, .07, .02, { tint, cast: false })
    return
  }
  f.pane(light === 'lit' ? skins.glow : skins.glass, u, y, .008, w - rail, h - rail, { tint: light === 'lit' ? lamplight : 0x10161a })
  f.box(skins.plank, u, y, .03, .045, h - rail, .05, { tint, cast: false })
  const leaf = (w - rail * 2 - .045) / 2
  for (const side of [-1, 1]) {
    const x = u + side * (leaf / 2 + .0225)
    const columns = Math.max(2, Math.round(leaf / .13))
    const rows = Math.max(3, Math.round(h / .16))
    for (let i = 1; i < columns; i++) f.bar(skins.plank, x + (i / columns - .5) * leaf, y, .012, .017, h - 2 * rail, .02, tint)
    for (let i = 1; i < rows; i++) f.bar(skins.plank, x, y + (i / rows - .5) * (h - 2 * rail), .012, leaf, .017, .018, tint)
  }
}

// A round window in a ring of stone, lit from within.
export function moonWindow(f: Frame, skins: Skins, u: number, y: number, r: number, tint = darkTimber) {
  const { fabric } = f
  const place = new Matrix4().compose(f.at(u, y, 0), new Quaternion().setFromUnitVectors(up, f.out), new Vector3(1, 1, 1))
  fabric.lathe(skins.stone, place, [[r + .19, 0], [r + .19, .1], [r + .16, .13], [r + .16, .13], [r + .03, .13], [r + .03, .13],
    [r - .01, .1], [r - .01, 0]], 36, { tint: 0xf4f4ee })
  // Its paper glows like that of the other windows, brightest in the middle.
  fabric.sheet(skins.glow, 25, 2, (column, row, p, n) => {
    const a = 2 * Math.PI * column / 24
    const [x, v] = [row ? 0 : -Math.cos(a), row ? 0 : Math.sin(a)]
    p.copy(f.at(u - x * r, y + v * r, .012))
    n.copy(f.out)
    return [.5 - x / 2, .5 + v / 2]
  }, { tint: lamplight, cast: false })
  const bar = (a: number, b: number, half: number, upright: boolean) => {
    if (half < .05) return
    const [w, h] = upright ? [.032, 2 * half] : [2 * half, .032]
    f.bar(skins.lime, u + (upright ? a : b), y + (upright ? b : a), .014, w, h, upright ? .035 : .03, tint)
  }
  // Squares within squares, cut off by the ring.
  const step = r / 3.5
  for (let i = -3; i <= 3; i++) {
    const a = i * step
    bar(a, 0, Math.sqrt(Math.max(0, r * r - a * a)), true)
    bar(a, 0, Math.sqrt(Math.max(0, r * r - a * a)), false)
  }
  for (const [radius, width] of [[r * .5, .05], [r * .97, .05]] as const) {
    fabric.lathe(skins.lime, place, [[radius + width / 2, .012], [radius + width / 2, .055], [radius - width / 2, .055]], 28,
      { tint, cast: false })
  }
}

// A narrow street window with iron bars set in stone.
export function barred(f: Frame, skins: Skins, u: number, y: number, w: number, h: number, light: Light) {
  const edge = .1
  for (const side of [-1, 1]) {
    f.box(skins.stone, u + side * (w / 2 + edge / 2), y, .035, edge, h + 2 * edge - .02, .1, { tint: granite })
    f.box(skins.stone, u, y + side * (h / 2 + edge / 2), .04, w + (side < 0 ? .3 : .215), edge, .11, { tint: granite })
  }
  f.pane(light === 'lit' ? skins.glow : skins.glass, u, y, .006, w, h, { tint: light === 'lit' ? 0xd98f4a : 0x0c1114 })
  const count = Math.round(w / .12)
  for (let i = 1; i < count; i++)
    f.fabric.rod(skins.iron, f.at(u + (i / count - .5) * w, y - h / 2, .045), f.at(u + (i / count - .5) * w, y + h / 2, .045), .009,
      { tint: 0x4a4440, cast: false }, 6)
  f.box(skins.iron, u, y, .045, w, .022, .012, { tint: 0x4a4440, cast: false })
}

// A shop closed with loose boards between two posts, and a lattice above.
export function shopfront(f: Frame, skins: Skins, u0: number, u1: number, y: number, top: number, light: Light, tint = 0xdec7b2) {
  const width = u1 - u0
  const middle = (u0 + u1) / 2
  const high = Math.min(2.62, top - y - .3)
  f.block(skins.board, middle, y + high / 2 + .1, .02, width, high - .2, .06, { tint, grain: 8 }, 'kbt')
  f.box(skins.stone, middle, y + .08, .05, width, .22, .14, { tint: granite })
  f.box(skins.plank, middle, y + high + .06, .06, width + .1, .22, .16, { tint: timber })
  f.box(skins.plank, middle, y + .27, .055, width, .1, .06, { tint: timber, cast: false })
  const posts = Math.max(1, Math.round(width / 1.7))
  for (let i = 0; i <= posts; i++) {
    const u = u0 + .08 + (width - .16) * i / posts
    f.box(skins.plank, u, (y + high) / 2 + y / 2 + .1, .06, .15, high - .16, .13, { tint: timber })
    f.box(skins.stone, u, y + .1, .07, .24, .24, .2, { tint: granite })
  }
  if (top - y < 4.6) return high

  // The storey above is one band of windows under the eaves.
  const [low, up] = [y + high + .55, Math.min(top - .42, y + high + 1.95)]
  f.block(skins.plank, middle, (y + high + .17 + top - .3) / 2, .012, width, top - .3 - y - high - .17, .03, { tint: 0xc9b6a4, grain: 6 },
    'kbt')
  const count = Math.max(1, Math.round(width / 1.15))
  for (let i = 0; i < count; i++) {
    lattice(f.shifted(.03), skins, u0 + width * (i + .5) / count, (low + up) / 2, width / count - .1, up - low,
      i % 3 === 1 ? 'dark' : light, darkTimber, false)
  }
  f.box(skins.plank, middle, low - .07, .07, width + .06, .1, .12, { tint: timber })
  return high
}

export function downpipe(f: Frame, skins: Skins, u: number, y: number, top: number) {
  const p = [f.at(u, top - .1, .32), f.at(u, top - .42, .09), f.at(u, y + .28, .09), f.at(u, y + .12, .2)]
  for (let i = 0; i < 3; i++) f.fabric.rod(skins.iron, p[i]!, p[i + 1]!, .042, { tint: 0x5f6460 }, 9)
  for (let at = y + .7; at < top - .6; at += 1.5) f.box(skins.iron, u, at, .05, .13, .035, .1, { tint: 0x4d5250, cast: false })
}
