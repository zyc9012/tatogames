import { Matrix4, Vector3 } from 'three'
import { choices } from '../choices.ts'
import { Frame, type Fabric } from '../fabric.ts'
import { elevations } from './elevations.ts'
import type { Skins } from './finishes.ts'
import type { Kit } from './kit.ts'
import { mx, mz } from './plan.ts'
import { eaves } from './skyline.ts'

const granite = 0xd0d2ce

// A square brick stack that narrows towards its corbelled rim.
function stack(fabric: Fabric, skins: Skins, x: number, z: number, foot: number, top: number, wide: number, turn = 0) {
  const height = top - foot
  const width = (t: number) => wide * (1 - .3 * t)
  const rows = Math.ceil(height / 2.4)
  for (let side = 0; side < 4; side++) {
    const yaw = turn + side * Math.PI / 2
    const f = new Frame(fabric, x, z, [Math.sin(yaw), Math.cos(yaw)])
    for (let i = 0; i < rows; i++) {
      const [t0, t1] = [i / rows, (i + 1) / rows]
      const [w0, w1] = [width(t0) / 2, width(t1) / 2]
      const [y0, y1] = [foot + height * t0, foot + height * t1]
      fabric.quad(skins.brick, f.at(-w0, y0, w0), f.at(w0, y0, w0), f.at(-w1, y1, w1), f.at(w1, y1, w1),
        { eaves: top + .2, grain: 4, shift: side })
    }
  }
  const f = new Frame(fabric, x, z, [Math.sin(turn), Math.cos(turn)])
  for (const [y, grow] of [[.62, .1], [.44, .2], [.26, .3], [.08, .16]] as const)
    f.box(skins.brick, 0, top - y, 0, width(1) + grow, .19, width(1) + grow, { tint: 0xd9c8bd })
  f.box(skins.iron, 0, top + .03, 0, width(1) - .2, .05, width(1) - .2, { tint: 0x181513 })
  for (const t of [.3, .62]) {
    const w = width(t) + .05
    f.box(skins.iron, 0, foot + height * t, 0, w, .09, w, { tint: 0x5b4a3e })
  }
}

// The round kiln beside B: a domed firing chamber and its chimney.
function dome(kit: Kit) {
  const { fabric, skins } = kit
  const [x, z] = [mx(431), mz(107)]
  const place = new Matrix4().makeTranslation(x, 6.95, z)
  // It stands out over the corners of the walls, so its underside shows.
  const profile: [number, number][] = [[0, -.1], [4.75, -.1], [4.75, -.1], [4.75, .5], [4.75, .5]]
  for (let i = 0; i <= 9; i++) {
    const a = i / 9 * 1.24
    profile.push([4.55 * Math.cos(a), .5 + 3.1 * Math.sin(a)])
  }
  fabric.lathe(skins.brick, place, profile, 36, { tint: 0xd8c6ba })
  const top = profile.at(-1)!
  fabric.lathe(skins.brick, place, [[top[0], top[1] - .15], [top[0] - .12, top[1] + .3], [1.15, top[1] + .8], [1.02, top[1] + 5.4],
    [1.02, top[1] + 5.4], [1.22, top[1] + 5.5], [1.22, top[1] + 5.9], [1.22, top[1] + 5.9], [.8, top[1] + 5.9], [.8, top[1] + 5.2],
    [0, top[1] + 5.2]],
    22, { tint: 0xcfbcb0 })
  for (const [r, y] of [[4.79, .24], [4.02, 2.1], [1.12, top[1] + 2.4], [1.08, top[1] + 4.2]] as const) {
    fabric.lathe(skins.iron, place, [[r, y - .05], [r + .035, y - .05], [r + .035, y + .05], [r, y + .05]], 36, { tint: 0x5b4a3e })
  }

  // Iron straps hold the outside of the drum together.
  for (const e of elevations) {
    if (e.lot?.kind !== 'kiln' || !e.floor) continue
    const f = new Frame(fabric, ...e.a, e.normal)
    const length = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])
    const low = Math.min(...e.low)
    if (length > .3) {
      f.box(skins.stone, length / 2, low + .17, .015, length + .05, .44, .08, { tint: granite })
      for (const y of [low + 2.1, low + 3.2]) f.box(skins.iron, length / 2, y, .012, length + .02, .1, .03, { tint: 0x5b4a3e, cast: false })
    }
  }
  for (const [i, e] of eaves.entries()) {
    if (e.kind !== 'kiln' || e.length < .3) continue
    const f = new Frame(fabric, ...e.a, e.normal)
    for (const [y, out] of [[.05, .14], [-.09, .08]] as const)
      f.box(skins.brick, e.length / 2, e.top + y + .004 * (i % 3), out / 2 - .06, e.length + out, .14, out + .12, { tint: 0xd8c6ba })
  }

  // Embers still glow behind the spy holes of the firing chamber.
  const mouth = new Frame(fabric, mx(436), mz(88), [0, 1])
  mouth.box(skins.stone, 0, 3.95, .05, 1.3, .16, .2, { tint: granite })
  for (const u of [-.58, .58]) mouth.box(skins.stone, u, 3.44, .05, .16, .9, .2, { tint: granite })
  mouth.box(skins.iron, 0, 3.42, .02, 1.02, .84, .05, { tint: 0x2a2320 })
  for (const [u, y] of [[-.26, 3.36], [.26, 3.36], [0, 3.68]] as const) mouth.pane(skins.glow, u, y, .052, .2, .12, { tint: 0xff7322 })
  kit.shine(mouth.at(0, 3.45, .3), 3, .2, [1, .34, .09])
}

// Cut clay above the pit: ledges worn by rain, with rubble at the foot.
function banks(fabric: Fabric, skins: Skins) {
  for (const e of elevations) {
    if (e.lot?.kind !== 'bank' || !e.floor) continue
    const f = new Frame(fabric, ...e.a, e.normal)
    const length = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])
    const noise = (u: number, y: number) => {
      const p = f.at(u, 0, 0)
      const s = p.x * 1.3 + p.z * 1.7
      return .055 * Math.sin(s * 1.9 + y * 1.1) + .035 * Math.sin(s * 4.3 - y * 2.7) + .02 * Math.sin(s * 9.1 + y * 6.3)
    }
    const [columns, rows] = [Math.max(2, Math.ceil(length / .4) + 1), 9]
    const point = (column: number, row: number, p: Vector3) => {
      const u = length * column / (columns - 1)
      const low = e.low[0] + (e.low[1] - e.low[0]) * u / length
      const y = low + (e.high[0] - low) * row / (rows - 1)
      return p.copy(f.at(u, y, .06 + noise(u, y) + .05 * (1 - row / rows)))
    }
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
    fabric.sheet(skins.soil, columns, rows, (column, row, p, n) => {
      point(column, row, p)
      point(Math.min(columns - 1, column + 1), row, a).sub(point(Math.max(0, column - 1), row, c))
      point(column, Math.min(rows - 1, row + 1), b).sub(point(column, Math.max(0, row - 1), c))
      n.crossVectors(a, b).normalize()
      return [p.dot(f.right) / 3, p.y / 3]
    }, { tint: 0xf3e6d4 })
    const { between } = choices(...e.a)
    for (let u = .2; u < length; u += between(.35, .8)) {
      const r = between(.05, .14)
      const p = f.at(u, e.low[0] + (e.low[1] - e.low[0]) * u / length, between(.1, .28))
      fabric.lathe(skins.stone, new Matrix4().makeRotationY(between(0, 6)).setPosition(p),
        [[r * 1.1, -.03], [r, r * .5], [r * .5, r * .85], [0, r * .9]], 6, { tint: 0xd9c4a8, cast: false })
    }
  }
}

export function kilns(kit: Kit) {
  const { fabric, skins } = kit
  dome(kit)
  banks(fabric, skins)
  stack(fabric, skins, mx(503), mz(222), 7.6, 17.5, 1.9, .12)
  stack(fabric, skins, mx(541), mz(268), 8.6, 15.2, 1.5, -.08)
  stack(fabric, skins, mx(230), mz(446), 7, 12.4, 1.1, .1)
}
