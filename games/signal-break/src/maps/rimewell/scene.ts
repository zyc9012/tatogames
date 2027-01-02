import { Vector3 } from 'three'
import { Fabric, type Shades } from '../fabric.ts'
import { Kit, type Pieces } from '../kit.ts'
import { motes } from '../motes.ts'
import type { Scenic } from '../stage.ts'
import type { Surfaces } from './assets.ts'
import type { Finish, Skins } from './finishes.ts'
import { drifts, fittings } from './fittings.ts'
import { goods, mound } from './goods.ts'
import { ground } from './ground.ts'
import { land } from './land.ts'
import { solids } from './layout.ts'
import { hour } from './lighting.ts'
import { lights } from './lights.ts'
import { marks } from './marks.ts'
import { mine } from './mine.ts'
import { above, mx, mz, terrace } from './plan.ts'
import { plant } from './plant.ts'
import { covers } from './roofs.ts'
import { structures } from './structures.ts'
import { walls } from './walls.ts'
import { windows } from './windows.ts'

// Everything static, before its light is known. The baker surveys the same works.
export function works(skins: Skins, pieces: Pieces) {
  const fabric = new Fabric()
  const kit = new Kit<Finish | 'view'>(fabric, skins, pieces)
  ground(kit)
  walls(kit)
  windows(kit)
  covers(kit)
  structures(kit)
  plant(kit)
  goods(kit)
  fittings(kit)
  mine(kit)
  for (const [x, z, rx, rz, h, base = 0] of drifts) mound(kit, new Vector3(mx(x), base, mz(z)), rx, rz, h)
  lights(kit)
  return { fabric, lamps: kit.lamps, kit }
}

export function rimewell(skins: Skins, pieces: Pieces, { breeze, peaks, weather, panorama }: Pick<Surfaces,
  'breeze' | 'peaks' | 'weather' | 'panorama'>, shades?: Shades): Scenic {
  const { fabric } = works(skins, pieces)
  const { group, occluders } = fabric.finish(shades)
  // Crystals of frost drift where the moon reaches the ground.
  const frost = motes(solids, above.floors, hour.sunlight, terrace + .1)
  group.add(occluders, land(peaks, weather, panorama), marks(), frost.points)
  return {
    group, occluders,
    resize(height, motes) { frost.resize(height, motes) },
    animate(time, reduced) {
      breeze.value = reduced ? 0 : time
      frost.animate(time, reduced)
    },
  }
}
