import { choices } from '../choices.ts'
import { crate } from '../crates.ts'
import { Frame, type Paint } from '../fabric.ts'
import type { Kit } from './details.ts'
import { grey, sage } from './finishes.ts'
import { props } from './layout.ts'

interface Spot { f: Frame, y: number, w: number, h: number, d: number, x: number, z: number }

// Hides of trunks: tan, chestnut and dark brown, and now and then a colour.
const hides = [0x927054, 0xa88a66, 0x6b5040, 0x86654c, 0x9c7c5a, 0x5d4a3e, 0x74443a, 0x4c5a50, 0x434e5a] as const
const brass = 0x94784a

// One trunk with its lid, straps, corners and a handle. (u, o) is the middle of
// its base. The gap above the one below shows its bottom.
function trunk({ skins }: Kit, f: Frame, u: number, y: number, o: number, w: number, h: number, d: number, tint: number, strap: number,
  lowest: boolean) {
  f.block(skins.leather, u, y + h / 2, o, w - .012, h - .008, d - .012, { tint, grain: 9, shift: u * 2 + y }, lowest ? 'b' : '')
  const lid = y + h * .66
  for (const [facing, width, out] of [[0, w, d / 2], [1, d, w / 2]] as const) for (const side of [1, -1]) {
    const p = facing ? f.at(u + side * out, 0, o) : f.at(u, 0, o + side * out)
    const g = new Frame(f.fabric, p.x, p.z, facing ? [f.right.x * side, f.right.z * side] : [f.out.x * side, f.out.z * side])
    g.box(skins.leather, 0, lid, -.004, width - .01, .022, .016, { tint: 0x2f241d, cast: false, step: 2 })
    for (const s of [-1, 1]) for (const v of [y + .038, y + h - .04])
      g.box(skins.steel, s * (width / 2 - .035), v, -.003, .07, .065, .014, { tint: brass, cast: false })
    if (facing) {
      g.box(skins.leather, 0, y + h * .4, .006, .26, .035, .026, { tint: 0x3a2a20, cast: false })
      continue
    }
    const straps = width > 1.15 ? [-.32, .32] : width > .7 ? [-.26, .26] : [0]
    for (const s of straps) {
      g.box(skins.leather, s * width, y + h / 2, 0, .055, h - .012, .014, { tint: strap, cast: false })
      g.box(skins.steel, s * width, lid - .05, .004, .075, .085, .014, { tint: brass, cast: false })
    }
    g.box(skins.steel, 0, lid - .03, .003, .08, .09, .014, { tint: brass, cast: false })
  }
  for (const s of w > 1.15 ? [-.32, .32] : w > .7 ? [-.26, .26] : [0])
    f.box(skins.leather, u + s * w, y + h - .002, o, .055, .01, d - .02, { tint: strap, cast: false })
}

// Trunks packed until they fill their place: in layers, and side by side.
function trunks(kit: Kit, { f, y, w, h, d, x, z }: Spot) {
  const { pick, between } = choices(x, z), count = Math.max(2, Math.round(h / .5)), long = w >= d, length = long ? w : d
  const heights = Array.from({ length: count }, () => between(.8, 1.2)), total = heights.reduce((n, v) => n + v, 0)
  let base = y
  for (const share of heights) {
    const high = h * share / total, parts = Math.max(1, Math.round(length / between(.75, 1.15)))
    let from = -length / 2
    for (let i = 0; i < parts; i++) {
      const size = i === parts - 1 ? length / 2 - from : length / parts * between(.84, 1.14), middle = from + size / 2
      const [u, o, wide, deep] = long ? [middle, 0, size, d] : [0, middle, w, size]
      trunk(kit, f, u, base, o, wide, high, deep, pick(hides), pick([0x3b2b21, 0x54392a, 0x2f241d]), base === y)
      from += size
    }
    base += high
  }
}

// The body of a goods van, set down on sleepers and used as a store. It is
// closed down to the ground: boards between iron posts under a curved roof.
function van({ fabric, skins }: Kit, { f: place, y, w, h, d, x, z }: Spot, index: number) {
  const long = w >= d, f = long ? place : new Frame(fabric, x, z, [place.right.x, place.right.z])
  const [length, wide] = long ? [w, d] : [d, w], sill = .26, rise = .2, wall = h - rise
  const tint = index % 3 === 1 ? sage : grey, metal = { tint: 0x31383a, step: 2 } satisfies Paint
  f.block(skins.plank, 0, y + sill / 2, 0, length - .16, sill, wide - .16, { tint: 0x5f544b, grain: 7 }, 'tb')
  const sleepers = Math.round(length / .9)
  for (let i = 0; i <= sleepers; i++)
    f.box(skins.plank, (length - .3) * (i / sleepers - .5), y + .1, 0, .24, .2, wide - .02, { tint: 0x8d7f70 })
  for (const facing of [0, 1]) for (const side of [1, -1]) {
    const width = facing ? wide : length, out = (facing ? length : wide) / 2
    const p = facing ? f.at(side * out, 0, 0) : f.at(0, 0, side * out)
    const g = new Frame(fabric, p.x, p.z, facing ? [f.right.x * side, f.right.z * side] : [f.out.x * side, f.out.z * side])
    g.sheet(skins.painted, -width / 2, y + sill, width / 2, y + wall, -.05, { tint, grain: 11, shift: x + side })
    g.box(skins.steel, 0, y + sill + .05, -.03, width, .13, .06, metal)
    g.box(skins.steel, 0, y + wall - .04, -.03, width, .09, .06, metal)
    const posts = Math.max(2, Math.round(width / 1.15))
    for (let i = 0; i <= posts; i++)
      g.box(skins.steel, (width - .08) * (i / posts - .5), y + (sill + wall) / 2, -.031, .075, wall - sill - .1, .052, metal)
    if (facing) continue
    // A sliding door in the middle of both long sides.
    const door = Math.min(1.7, width * .34)
    g.sheet(skins.painted, -door / 2, y + sill + .12, door / 2, y + wall - .1, -.012, { tint, grain: 11, shift: 1.3 })
    for (const u of [-door / 2, 0, door / 2]) g.box(skins.steel, u, y + (sill + wall) / 2, -.006, .06, wall - sill - .2, .02, metal)
    for (const v of [y + sill + .16, y + wall - .14]) g.box(skins.steel, 0, v, -.005, door + .7, .05, .024, metal)
    g.box(skins.steel, door * .34, y + sill + .85, .002, .2, .05, .02, { tint: 0x8d9296, cast: false })
  }
  // The roof is covered with felt and bends over both long sides.
  const steps = 8
  fabric.sheet(skins.steel, 7, steps + 1, (column, row, p, n) => {
    const t = row / steps * 2 - 1, u = (column / 6 - .5) * (length + .02)
    p.copy(f.at(u, y + wall + rise * (1 - t * t), -t * (wide / 2 + .01)))
    n.copy(f.out).multiplyScalar(-t * 2 * rise / (wide / 2)).setY(1).normalize()
    return [u / 1.6, t * wide / 3.2]
  }, { tint: 0x7f858a })
  for (const side of [1, -1]) {
    const end = f.at(side * (length / 2 - .01), 0, 0), g = new Frame(fabric, end.x, end.z, [f.right.x * side, f.right.z * side])
    fabric.sheet(skins.painted, steps + 1, 2, (column, row, p, n) => {
      const t = column / steps * 2 - 1
      p.copy(g.at(t * wide / 2, y + wall + (row ? rise * (1 - t * t) : 0), 0))
      n.copy(g.out)
      return [t, row * .2]
    }, { tint })
  }
}

const deals = [0xf2dfc4, 0xe2cdae, 0xfaeacf] as const

export function goods(kit: Kit) {
  let index = 0
  for (const { kind, solid: s } of props) {
    const [x, z] = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2], [w, h, d] = [s.x1 - s.x0, s.top - s.bottom, s.z1 - s.z0]
    const f = new Frame(kit.fabric, x, z, [0, 1]), { pick } = choices(x, z), spot: Spot = { f, y: s.bottom, w, h, d, x, z }
    if (kind === 'van') van(kit, spot, index++)
    else if (kind === 'trunks') trunks(kit, spot)
    else if (h > 1.9 && Math.min(w, d) < 2) {
      // Two cases, one on the other.
      crate(kit.skins.plank, f, 0, s.bottom, 0, w, h / 2 - .004, d, pick(deals), 0, 0xe8d3b2)
      crate(kit.skins.plank, f, 0, s.bottom + h / 2, 0, w - .03, h / 2 - .004, d - .03, pick(deals), 0, 0xe8d3b2)
    } else crate(kit.skins.plank, f, 0, s.bottom, 0, w, h - .004, d, pick(deals), 0, 0xe8d3b2)
  }
}
