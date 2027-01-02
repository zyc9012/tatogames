import { Vector3 } from 'three'
import { Frame, type Fabric } from '../../fabric.ts'
import { timber, type Skins } from '../finishes.ts'

// A tiled roof whose eaves sweep up at the corners.
interface Sweep {
  // Half the size of the eaves, along and across the ridge, and half the ridge.
  outer: readonly [along: number, across: number]
  ridge: number
  eaves: number
  rise: number
  // How far the corners climb.
  lift: number
  // From the eaves back to the wall below them.
  overhang: number
  tint: number
  // Ridges and the lowest course.
  trim: number
  // Glazed tiles have figures on their ridges and painted rafters.
  glazed?: boolean
}

const pitch = .26
const rib = [[0, .05], [.065, .02], [.13, -.012], [.195, .02]] as const
const painted = 0x8f5546

// The ridge runs across the yaw.
export function sweep(fabric: Fabric, skins: Skins, x: number, z: number, yaw: number, roof: Sweep) {
  const { outer, ridge, eaves, rise, lift, overhang, tint, trim, glazed } = roof
  const skin = glazed ? skins.glaze : skins.roof
  for (const side of [0, 1, 2, 3]) {
    const turn = yaw + side * Math.PI / 2
    const f = new Frame(fabric, x, z, [Math.round(Math.sin(turn) * 1e6) / 1e6, Math.round(Math.cos(turn) * 1e6) / 1e6])
    const [ao, oo] = side % 2 ? [outer[1], outer[0]] : outer
    const [ai, oi] = side % 2 ? [0, ridge] : [ridge, 0]
    const depth = oo - oi

    // Both slopes beside a hip bend the same way, so that they meet on it.
    const point = (a: number, t: number, drop = 0) => {
      const q = Math.min(1, Math.abs(a) / Math.max(.01, ao + (ai - ao) * t))
      const bend = lift * q ** 6 * Math.max(0, 1 - t) ** 1.6
      return f.at(a + Math.sign(a) * .5 * bend, eaves + rise * t * (.62 + .38 * t) + bend - drop, oo - depth * t + .5 * bend)
    }
    const reach = (a: number) => Math.abs(a) <= ai ? 1 : Math.max(0, (ao - Math.abs(a)) / (ao - ai))
    const count = Math.max(1, Math.round(2 * ao / pitch))
    const columns = count * rib.length + 1
    const across = (column: number) => {
      const [u, up] = rib[column % rib.length]!
      const [next, last] = [rib[(column + 1) % rib.length]!, rib[(column + rib.length - 1) % rib.length]!]
      const lean = (next[1] - last[1]) / (((next[0] - last[0] + .26) % .26) || .26)
      return { a: Math.min(ao, -ao + (Math.floor(column / rib.length) + u / .26) * 2 * ao / count), up, lean }
    }
    const course = (from: number, to: number, rows: number, colour: number) => {
      fabric.sheet(skin, columns, rows, (column, row, p, n) => {
        const { a, up, lean } = across(column)
        const t = Math.min(reach(a), from + (to - from) * (row / (rows - 1)) ** 1.25)
        const [e, d] = [.03, .02]
        const along = point(a + e, t).sub(point(a - e, t))
        const slope = point(a, Math.min(1, t + d)).sub(point(a, t - d))
        n.crossVectors(along, slope).normalize()
        p.copy(point(a, t)).addScaledVector(n, up)
        n.addScaledVector(f.right, -lean).normalize()
        return glazed ? [a, t] : [a / (pitch * 15), t * Math.hypot(depth, rise) / skin.tile]
      }, { tint: colour })
    }
    const lowest = Math.min(.5, .32 / Math.hypot(depth, rise))
    course(0, lowest, 2, trim)
    course(lowest, 1, 7, tint)
    fabric.sheet(skin, columns, 2, (column, row, p, n) => {
      const { a, up } = across(column)
      p.copy(point(a, 0, row ? -up : .07))
      n.copy(f.out)
      return [a, row]
    }, { tint: trim, cast: false })

    // Boards and round rafters close the overhang from below. They reach past
    // the wall, since the corners swing outwards as they rise.
    const under = (overhang + .12) / depth
    const bays = Math.max(2, Math.round(2 * ao / .5))
    fabric.sheet(skins.plank, bays + 1, 3, (column, row, p, n) => {
      const t = under * row / 2
      const a = (ao + (ai - ao) * t) * (1 - 2 * column / bays)
      p.copy(point(a, t, .06))
      n.set(0, -1, 0)
      return [a / skins.plank.tile, row * overhang / 2 / skins.plank.tile]
    }, { tint: 0xe0c9b0, cast: false })
    const rafters = Math.round(2 * ao / .3)
    for (let i = 0; i <= rafters; i++) {
      const a = ao * (2 * i / rafters - 1) * .985
      const end = Math.min(reach(a), under)
      if (end < .02) continue
      fabric.rod(glazed ? skins.lime : skins.plank, point(a, .012, .11), point(a, end, .11), .034,
        { tint: glazed ? painted : timber, cast: false }, 6)
    }

    // A ridge follows the hip on the right and ends in an upturned tip.
    const steps = 8
    const hip = (t: number) => point(ao + (ai - ao) * t, t, -.05)
    for (let i = 0; i < steps; i++) fabric.rod(skin, hip(i / steps), hip((i + 1) / steps), .075, { tint: trim }, 7)
    const foot = hip(0)
    const away = foot.clone().sub(hip(.12)).setY(0).normalize()
    const tip = foot.clone().addScaledVector(away, .2).add(new Vector3(0, .13, 0))
    fabric.rod(skin, foot, tip, .07, { tint: trim }, 7, .75)
    fabric.rod(skin, tip, tip.clone().addScaledVector(away, .08).add(new Vector3(0, .17, 0)), .052, { tint: trim }, 7, .3)
    if (glazed) for (const t of [.1, .18, .26]) {
      const p = hip(t)
      fabric.box(skin, p.x, p.y + .13, p.z, .07, .16, .1, { tint: trim }, Math.atan2(away.x, away.z))
    }
  }

  // The main ridge. Glazed ones end in curled horns, others turn up a little.
  const f = new Frame(fabric, x, z, [Math.sin(yaw), Math.cos(yaw)])
  const y = eaves + rise
  f.box(skin, 0, y + .16, 0, 2 * ridge, .36, .15, { tint })
  fabric.rod(skin, f.at(-ridge, y + .36, 0), f.at(ridge, y + .36, 0), .085, { tint: trim }, 8)
  for (const end of [-1, 1]) {
    const u = end * ridge
    if (!glazed) {
      f.box(skin, u + end * .05, y + .34, 0, .42, .12, .18, { tint: trim }, 0, end * .3)
      continue
    }
    f.box(skin, u, y + .27, 0, .26, .52, .2, { tint: trim })
    f.box(skin, u - end * .03, y + .62, 0, .22, .3, .16, { tint: trim }, 0, end * .35)
    f.box(skin, u - end * .15, y + .82, 0, .16, .22, .12, { tint: trim }, 0, end * 1.05)
  }
}
