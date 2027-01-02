import { Vector3 } from 'three'
import { Frame } from '../../fabric.ts'
import { girder, railing, window, type Kit } from '../details.ts'
import { bridge, bridgeWall, gateRoofs, parapetTop } from '../layout.ts'
import { m } from '../plan.ts'
import { styles } from '../styles.ts'

// Where the masts of the signals stand on the deck above mid, and how tall they are.
const { mid } = gateRoofs
export const masts = ([[mid.x0 + .95, 4.7], [(mid.x0 + mid.x1) / 2 + .1, 6.1], [mid.x1 - .85, 4.3]] as const)
  .map(([x, high]) => ({ x, y: mid.top, z: (mid.z0 + mid.z1) / 2, high }))

// A mast of four white angle irons, braced from side to side.
export function lattice(kit: Kit, x: number, y: number, z: number, high: number, wide = .17, tint = 0xe6e2d6) {
  const { fabric, skins } = kit, step = .36
  const at = (sx: number, sz: number, h: number) => {
    const r = wide / 2 * (1 - .35 * h / high)
    return new Vector3(x + sx * r, y + h, z + sz * r)
  }
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
  for (const [i, [ax, az]] of corners.entries()) {
    fabric.rod(skins.steel, at(ax, az, 0), at(ax, az, high), .017, { tint }, 4)
    const [bx, bz] = corners[(i + 1) % 4]!
    for (let h = 0, k = 0; h + step <= high; h += step, k++) {
      const [from, to] = k % 2 ? [at(ax, az, h), at(bx, bz, h + step)] : [at(bx, bz, h), at(ax, az, h + step)]
      fabric.rod(skins.steel, from, to, .008, { tint, step: 2 }, 3)
    }
  }
  fabric.box(skins.steel, x, y + .03, z, wide + .2, .06, wide + .2, { tint: 0x6f7a74 })
}

export function bridges(kit: Kit) {
  const { fabric, skins } = kit
  // The footbridge: a riveted girder towards the underpass, and the edge of
  // its deck towards the goods yard.
  const east = new Frame(fabric, bridge.x1, m(196), [1, 0])
  girder(kit, east, 0, m(196 - 139), bridge.bottom - .05, parapetTop + .02)
  const west = new Frame(fabric, bridge.x0, bridge.z0, [-1, 0])
  girder(kit, west, 0, bridge.z1 - bridge.z0, bridge.bottom - .05, bridge.top + .1)
  // Bars between the girders and the deck keep the daylight out.
  for (const x of [bridge.x0 + .05, bridge.x1 - .05])
    fabric.box(skins.plate, x, bridge.bottom - .025, (bridge.z0 + bridge.z1) / 2, .12, .07, bridge.z1 - bridge.z0, { step: 2 })
  for (let i = 1; i < 8; i++) {
    const z = bridge.z0 + (bridge.z1 - bridge.z0) * i / 8
    fabric.box(skins.plate, (bridge.x0 + bridge.x1) / 2, bridge.bottom - .09, z, bridge.x1 - bridge.x0 - .1, .18, .14, { step: 2 })
  }
  // Windows on both sides of the gallery wall above the deck.
  const inner = new Frame(fabric, bridgeWall.x1, bridgeWall.z1, [1, 0]), outer = new Frame(fabric, bridgeWall.x0, bridgeWall.z0, [-1, 0])
  const length = bridgeWall.z1 - bridgeWall.z0, { frame, ring } = styles.platform
  for (const f of [inner, outer]) for (let i = 0; i < 4; i++)
    window(kit, f, length * (i + .5) / 4, bridge.top + 1.35, 1.2, 1.95, { tint: frame, ring, rows: 3 })

  // The signal bridge over mid: two plate girders, a deck of boards and a guard.
  const { x0, x1, z0, z1, bottom, top } = mid
  girder(kit, new Frame(fabric, x0, z1, [0, 1]), 0, x1 - x0, bottom - .01, top + .03)
  girder(kit, new Frame(fabric, x1, z0, [0, -1]), 0, x1 - x0, bottom - .01, top + .03)
  // Its ends reach a little past the corners of the houses.
  new Frame(fabric, x0, z0, [-1, 0]).sheet(skins.plate, 0, bottom, z1 - z0, top, -.004)
  new Frame(fabric, x1, z1, [1, 0]).sheet(skins.plate, 0, bottom, z1 - z0, top, -.004)
  const p = (x: number, z: number) => new Vector3(x, top + .004, z)
  fabric.quad(skins.plank, p(x0, z1), p(x1, z1), p(x0, z0), p(x1, z0), { grain: 5, cast: false })
  for (const z of [z0 + .08, z1 - .08]) railing(kit, [new Vector3(x0, top, z), new Vector3(x1, top, z)], 1, 1.2)
  for (const mast of masts) lattice(kit, mast.x, mast.y, mast.z, mast.high)
  fabric.box(skins.steel, (x0 + x1) / 2, top + .06, (z0 + z1) / 2, x1 - x0 - .6, .08, .3, { tint: 0x6f7a74, step: 3 })

  // The gate of the signal yard hangs from a girder as well.
  const gate = gateRoofs.b
  girder(kit, new Frame(fabric, gate.x1, gate.z1, [1, 0]), 0, gate.z1 - gate.z0, gate.bottom - .01, gate.bottom + .62)
  girder(kit, new Frame(fabric, gate.x0, gate.z0, [-1, 0]), 0, gate.z1 - gate.z0, gate.bottom - .01, gate.bottom + .62)
}
