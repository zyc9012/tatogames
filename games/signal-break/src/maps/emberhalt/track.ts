import { Matrix4, Vector3 } from 'three'
import type { Kit } from './details.ts'
import { m } from './plan.ts'

type Stop = readonly [x: number, z: number, y: number]
const gauge = 1

// Rails let into the paving, with the groove for the flanges beside each: how
// far from the middle, half the width, the height above the paving and a colour.
const bars = [[gauge / 2, .034, .012, 0xb7b2a8], [gauge / 2 - .068, .032, .004, 0x2a2826]] as const

function rails({ fabric, skins }: Kit, stops: readonly Stop[]) {
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1]!, stops[i]!].map(([x, z, y]) => new Vector3(m(x), y, m(z))) as [Vector3, Vector3]
    const way = b.clone().sub(a).normalize(), side = new Vector3(-way.z, 0, way.x).normalize(), up = way.clone().cross(side)
    if (up.y < 0) up.negate()
    const length = a.distanceTo(b), steps = Math.ceil(length / 2.5)
    for (const s of [-1, 1]) for (const [out, half, lift, tint] of bars) {
      fabric.sheet(skins.steel, 2, steps + 1, (column, row, p, n) => {
        p.lerpVectors(a, b, row / steps).addScaledVector(side, s * out + (column ? half : -half)).addScaledVector(up, lift)
        n.copy(up)
        return [column * .1, row / steps * length / 1.6]
      }, { tint, cast: false })
    }
  }
}

// The turntable lies flush with the paving, so nobody trips over it.
export const turntable = { x: m(643), z: m(384), radius: m(30) }

function table({ fabric, skins }: Kit) {
  const { x, z, radius: r } = turntable, turn = .42
  const place = new Matrix4().makeTranslation(x, 0, z)
  fabric.lathe(skins.stone, place, [[r + .36, .001], [r + .36, .012], [r + .36, .012], [r + .04, .014]], 64, { cast: false })
  fabric.lathe(skins.steel, place, [[r + .05, .01], [r + .05, .017], [r + .05, .017], [r - .08, .017]], 64, { tint: 0x3a3e3d, cast: false })
  // Boards across it, cut to the circle.
  const count = 34, board = 2 * r / count
  const across = new Vector3(Math.cos(turn), 0, Math.sin(turn)), along = new Vector3(-across.z, 0, across.x)
  for (let i = 0; i < count; i++) {
    const [o0, o1] = [-r + board * i + .006, -r + board * (i + 1) - .006]
    const half = Math.sqrt(Math.max(0, (r - .08) ** 2 - ((o0 + o1) / 2) ** 2))
    if (half < .1) continue
    const shade = [0xc9a987, 0xb8977a, 0xd4b592, 0xae8e73][(i * 7) % 4]!
    fabric.sheet(skins.plank, 2, 4, (column, row, p, n) => {
      p.set(x, .016, z).addScaledVector(across, column ? o0 : o1).addScaledVector(along, -half + 2 * half * row / 3)
      n.set(0, 1, 0)
      return [(row * half * .66 + i * .37) / skins.plank.tile, (i % 8 * .2 + (column ? .19 : .01)) / skins.plank.tile]
    }, { tint: shade, cast: false })
  }
  for (const s of [-1, 1]) {
    const half = r - .1
    fabric.sheet(skins.steel, 2, 4, (column, row, p, n) => {
      p.set(x, .026, z).addScaledVector(across, s * gauge / 2 + (column ? -.035 : .035)).addScaledVector(along, -half + 2 * half * row / 3)
      n.set(0, 1, 0)
      return [column * .1, row]
    }, { tint: 0xb7b2a8, cast: false })
  }
}

export function track(kit: Kit) {
  rails(kit, [[663, 212, 0], [663, 346, 0]])
  rails(kit, [[531, 545, 1.8], [531, 498, 1.8], [531, 449, 0], [531, 412, 0]])
  rails(kit, [[531, 412, 0], [537, 396, 0], [550, 387, 0], [566, 384, 0], [610, 384, 0]])
  rails(kit, [[470, 181, 0], [634, 181, 0]])
  table(kit)
}
