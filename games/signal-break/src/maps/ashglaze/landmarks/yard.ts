import { Matrix4, Quaternion, Vector3 } from 'three'
import { choices } from '../../choices.ts'
import { Frame } from '../../fabric.ts'
import { timber } from '../finishes.ts'
import type { Front } from '../fronts.ts'
import type { Kit } from '../kit.ts'
import { mx, mz } from '../plan.ts'
import { bed, tiles } from '../roofs.ts'

const up = new Vector3(0, 1, 0)
const barks = [0x9a836d, 0x8a7461, 0xa8907a]
const ends = [0xf6dcb2, 0xeccb9c, 0xe2bb88, 0xf3d6a6]

// Split pine for the kilns, stacked up to the eaves with its ends outwards.
function stack(kit: Kit, f: Frame, u0: number, u1: number, y: number, height: number) {
  const { fabric, skins } = kit
  const { between, pick } = choices(f.at(u0, 0, 0).x, f.at(u0, 0, 0).z)
  const turn = new Quaternion().setFromUnitVectors(up, f.out)
  const r = .083
  const rows = Math.floor(height / (1.74 * r))
  const count = Math.floor((u1 - u0) / (2 * r))
  // Shadows between the logs.
  f.sheet(skins.board, u0, y, u0 + count * 2 * r, y + rows * 1.74 * r, .012, { tint: 0x6d5a4a, cast: false, grain: 8 })
  for (let k = 0; k < rows; k++) for (let i = 0; i < count - k % 2; i++) {
    const size = r * between(.84, 1.06)
    const at = f.at(u0 + r * (1 + k % 2) + i * 2 * r + between(-.008, .008), y + r + k * 1.74 * r, .01)
    const spin = new Quaternion().setFromAxisAngle(up, between(0, 6))
    const place = new Matrix4().compose(at, turn.clone().multiply(spin), new Vector3(1, 1, 1))
    const long = between(.075, .125)
    fabric.lathe(skins.board, place, [[size, 0], [size, long]], 7, { tint: pick(barks), cast: false })
    fabric.lathe(skins.board, place, [[size, long], [0, long + .004]], 7, { tint: pick(ends), cast: false })
  }
}

// A jib swings bundles up to an open loft on its right.
function hoist(kit: Kit, f: Frame) {
  const { fabric, skins } = kit
  f.box(skins.plank, 0, 3.5, .08, .2, 2.6, .16, { tint: timber })
  f.box(skins.plank, 0, 4.7, 1.1, .16, .18, 2.2, { tint: timber })
  fabric.rod(skins.plank, f.at(0, 3.1, .14), f.at(0, 4.63, 1.45), .06, { tint: timber }, 8)
  for (const y of [2.5, 4.55]) f.box(skins.iron, 0, y, .1, .26, .08, .2, { tint: 0x5b554e })

  // Seven logs hang from the pulley in two slings.
  const along = new Quaternion().setFromUnitVectors(up, f.right)
  const at = (p: Vector3) => new Matrix4().compose(p, along, new Vector3(1, 1, 1))
  const pulley = f.at(0, 4.55, 1.95)
  fabric.lathe(skins.iron, at(pulley), [[0, -.03], [.11, -.03], [.09, 0], [.11, .03], [0, .03]], 14, { tint: 0x5b554e })
  const load = pulley.clone().setY(3.44)
  for (const side of [-1, 1]) {
    const sling = load.clone().addScaledVector(f.right, side * .42)
    fabric.rod(skins.board, pulley, sling.clone().setY(3.68), .012, { tint: 0xd8c39c, cast: false }, 5)
    fabric.lathe(skins.board, at(sling), [[.262, -.02], [.272, 0], [.262, .02]], 14, { tint: 0xe0cba4 })
  }
  for (const [out, y] of [[0, 0], [.168, 0], [-.168, 0], [.084, .146], [-.084, .146], [.084, -.146], [-.084, -.146]] as const) {
    const log = at(load.clone().addScaledVector(f.out, out).add(new Vector3(0, y, 0)).addScaledVector(f.right, -.72))
    fabric.lathe(skins.board, log, [[.082, 0], [.082, 1.44]], 9, { tint: barks[Math.abs(Math.round(out * 60)) % 3]! })
    fabric.lathe(skins.board, log, [[.082, 1.44], [0, 1.445]], 9, { tint: ends[0]! })
    fabric.lathe(skins.board, log, [[0, -.005], [.082, 0]], 9, { tint: ends[1]! })
  }

  f.box(skins.plank, 1, 4.36, .04, 1.3, 1.5, .06, { tint: 0x6d5847 })
  for (const u of [.33, 1.67]) f.box(skins.plank, u, 4.36, .06, .12, 1.62, .12, { tint: timber })
  for (const y of [3.56, 5.15]) f.box(skins.plank, 1, y, .06, 1.46, .12, .12, { tint: timber })
}

// The kilns burn pine for days. Its yard is all timber: a wall of stacked
// logs on one side, the barn on the other and a hoist above the lane.
export function yard(kit: Kit, fronts: readonly Front[]) {
  const { fabric, skins } = kit
  const wall = fronts.find(w => w.zone === 'woodLane' && w.look?.bare && w.length > 5)
  if (!wall) throw new Error('The wall for the wood stacks is missing')
  const f = wall.frame
  const { length } = wall
  const bay = (length - .3) / 3
  for (let i = 0; i < 3; i++) stack(kit, f, .24 + i * bay, .06 + (i + 1) * bay, .06, [2.75, 2.45, 2.9][i]!)
  for (let i = 0; i <= 3; i++) f.box(skins.plank, .15 + i * bay, 1.6, .07, .14, 3.2, .13, { tint: timber })
  f.box(skins.plank, length / 2, 3.2, .07, length, .15, .14, { tint: timber })
  tiles(f, skins, .02, length - .02, [.72, 3.3], [.02, 3.66])
  bed(f, skins, .02, length - .02, [.72, 3.3], [.02, 3.66])
  for (let i = 0; i <= 3; i++) f.box(skins.plank, .15 + i * bay, 3.17, .36, .08, .07, .78, { tint: timber }, .46)

  // The hoist faces the gateway, so that players see it as they walk in.
  hoist(kit, new Frame(fabric, mx(143), mz(562.6), [-1, 0]))
}
