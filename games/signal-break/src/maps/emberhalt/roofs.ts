import { Vector3 } from 'three'
import { Frame, type Paint } from '../fabric.ts'
import { gables, type Gable } from './buildings.ts'
import { beam, pipe, turned, type Kit } from './details.ts'
import { iron } from './finishes.ts'
import { m } from './plan.ts'
import { styleAt } from './styles.ts'

const over = .42
const thick = .1

// The roof in metres: along the ridge from one end to the other, across it
// from the ridge, and up.
function shape({ x0, z0, x1, z1, ridge, pitch, eaves }: Gable) {
  const long = ridge === 'x', [from, to] = long ? [m(x0), m(x1)] : [m(z0), m(z1)]
  const [near, far] = long ? [m(z0), m(z1)] : [m(x0), m(x1)]
  const middle = (near + far) / 2, half = (far - near) / 2, rise = half * pitch
  const at = (along: number, across: number, y: number) =>
    long ? new Vector3(along, y, middle + across) : new Vector3(middle + across, y, along)
  return { long, from, to, half, rise, at, height: (across: number) => eaves + rise - Math.abs(across) * pitch }
}

function slates(kit: Kit, gable: Gable) {
  const { fabric, skins } = kit, { from, to, half, at, height, long } = shape(gable)
  const paint: Paint = { grain: 3.2, eaves: height(0), ground: [height(0) - 20, height(0) - 20] }
  for (const side of [-1, 1]) {
    const edge = half + over, [a, b] = side > 0 === long ? [from - over, to + over] : [to + over, from - over]
    const top = (across: number) => height(across) + thick
    const eaves = (along: number, y: number, out = 0) => at(along, side * (edge + out), y)
    fabric.quad(skins.slate, eaves(a, top(edge)), eaves(b, top(edge)), at(a, 0, top(0)), at(b, 0, top(0)), paint)
    // Boards close it from below, where it stands out over the street.
    fabric.quad(skins.plank, eaves(b, height(edge)), eaves(a, height(edge)), at(b, 0, height(0)), at(a, 0, height(0)),
      { grain: 2, tint: 0xb7a48e })
    // A gutter runs along the eaves, and boards along both gable ends.
    pipe(kit, [eaves(a, height(edge) + .02, .05), eaves(b, height(edge) + .02, .05)], .065, iron, 'steel', 8)
    for (const end of [from - over, to + over])
      beam(kit, 'painted', eaves(end, height(edge) + .01), at(end, 0, height(0) + .01), .05, .2, { tint: 0xe9dfc4 })
  }
  // The wall below has slanted corners that the eaves do not follow.
  const [l, r] = long ? [from, to] : [to, from], level = gable.eaves + .012
  fabric.quad(skins.plank, at(r, half, level), at(l, half, level), at(r, -half, level), at(l, -half, level), { grain: 1.2, tint: 0xb7a48e })
  // Ridge tiles.
  const ridge = at((from + to) / 2, 0, height(0) + thick + .02)
  fabric.bar(skins.slate, turned(ridge, long ? 0 : Math.PI / 2), [to - from + 2 * over, .09, .3], { tint: 0xb9bdc2, step: 4 })
}

// The triangles above the walls at both ends.
function ends(kit: Kit, gable: Gable) {
  const { from, to, half, rise, at, long } = shape(gable), { eaves } = gable, { fabric, skins } = kit
  for (const [end, way] of [[from, -1], [to, 1]] as const) {
    const out = at(end + way * .3, 0, eaves), style = styleAt(out.x, out.z, eaves)
    const side = way > 0 === long ? 1 : -1, x = end + way * .007, peak = at(x, 0, eaves + rise)
    fabric.quad(skins[style.brick], at(x, side * half, eaves), at(x, -side * half, eaves), peak, peak,
      { grain: 5, eaves: eaves + rise, shift: gable.x0 * .3 })
    // A round window in the larger ones.
    if (half < 3.3) continue
    const f = new Frame(fabric, peak.x, peak.z, long ? [way, 0] : [0, way]), y = eaves + rise * .42, r = Math.min(.55, rise * .17)
    fabric.lathe(skins[style.ring], f.place(0, y, 0, Math.PI / 2),
      [[r + .16, 0], [r + .16, .09], [r + .16, .09], [r, .09], [r, .09], [r, .01]], 22, { tint: style.ringTint ?? 0xffffff })
    fabric.lathe(skins.glass, f.place(0, y, .012, Math.PI / 2), [[r + .02, 0], [0, 0]], 22, { tint: 0x1b2226, cast: false })
    for (const turn of [0, Math.PI / 2]) f.box(skins.steel, 0, y, .03, 2 * r, .035, .03, { tint: style.frame, cast: false }, 0, turn)
  }
}

// Brick stacks with clay pots: place, height, size along X and Z, and pots.
const stacks: readonly (readonly [x: number, z: number, top: number, w: number, d: number, pots: number])[] = [
  [140, 22, 14.6, 1.25, .72, 3], [221, 30, 13.9, .72, 1.1, 2], [290, 40, 14.6, 1.3, .72, 3], [350, 70, 13.6, 1.1, .72, 2],
  [398, 60, 14.5, .72, 1.2, 3], [500, 26, 16.6, 1.4, .8, 4], [566, 50, 16, 1.2, .8, 3], [738, 102, 13, 1, .7, 2],
  [219, 250, 15.1, .72, 1.3, 3], [290, 232, 13.9, 1.2, .72, 3], [90, 330, 13.2, 1.1, .72, 2], [180, 352, 13.4, 1.2, .72, 3],
  [291, 330, 14.7, .72, 1.2, 3], [306, 400, 13.6, .72, .9, 2], [98, 404, 13.4, .72, 1, 2], [296, 560, 16.6, .72, 1.3, 3],
  [296, 636, 16, .72, .9, 2], [400, 575, 15.1, .72, 1.3, 3], [416, 244, 14.6, 1.2, .72, 3], [452, 360, 14.9, .72, 1.4, 4],
  [470, 440, 14, .72, 1, 2], [552, 238, 15.4, .8, 1.3, 3], [590, 300, 15.6, .8, 1.2, 3], [597, 570, 15, .72, 1.3, 3],
  [527, 660, 13.8, .72, 1.2, 3],
]

function chimneys({ fabric, skins }: Kit) {
  for (const [x, z, top, w, d, pots] of stacks) {
    const base = 9.4, h = top - base, at = (y: number) => turned(new Vector3(m(x), y, m(z)), 0)
    const brick = skins[styleAt(m(x), m(z), top).brick]
    fabric.block(brick, at(base + h / 2), [w, h, d], { grain: 4, eaves: top, shift: x * .1 }, 'tb')
    for (const [y, t, out] of [[top - .75, .12, .05], [top - .2, .1, .07], [top - .1, .12, .12]] as const)
      fabric.bar(skins.stone, at(y + t / 2), [w + 2 * out, t, d + 2 * out], { step: 3 })
    for (let i = 0; i < pots; i++) {
      const along = ((i + .5) / pots - .5) * .9, p = new Vector3(m(x) + (w > d ? along * w : 0), top, m(z) + (w > d ? 0 : along * d))
      fabric.lathe(skins.glaze, turned(p, x),
        [[.13, 0], [.13, .05], [.1, .1], [.088, .44], [.12, .48], [.12, .55], [.08, .55], [.08, .3]], 12, { tint: 0xb06a48 })
    }
  }
}

export function roofs(kit: Kit) {
  for (const gable of gables) {
    slates(kit, gable)
    ends(kit, gable)
  }
  chimneys(kit)
}
