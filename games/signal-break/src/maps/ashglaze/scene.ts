import { Fabric, type Shades } from '../fabric.ts'
import type { Pieces } from '../kit.ts'
import { motes } from '../motes.ts'
import type { Scenic } from '../stage.ts'
import type { Surfaces } from './assets.ts'
import type { Skins } from './finishes.ts'
import { bulk } from './bulk.ts'
import { extras, letters } from './extras.ts'
import { dressFronts } from './fronts.ts'
import { furnish } from './furnish.ts'
import { kilns } from './kilns.ts'
import { landmarks } from './landmarks/index.ts'
import { Kit } from './kit.ts'
import { solids } from './layout.ts'
import { boats, kilnSmoke, laundry } from './life.ts'
import { hour } from './lighting.ts'
import { floors } from './plan.ts'
import { roofs } from './roofs.ts'
import { interiors } from './rooms.ts'
import { streets } from './streets.ts'
import { structuresOf } from './structures.ts'
import { outskirts, valley } from './valley.ts'

// Everything static, before its light is known. The baker surveys the same town.
export function town(skins: Skins, pieces: Pieces) {
  const fabric = new Fabric()
  const kit = new Kit(fabric, skins, pieces)
  streets(fabric, skins)
  roofs(fabric, skins)
  const fronts = dressFronts(fabric, skins)
  structuresOf(fabric, skins)
  interiors(kit)
  furnish(kit)
  kilns(kit)
  landmarks(kit, fronts)
  extras(kit, fronts)
  outskirts(kit)
  laundry(kit)
  boats(kit)
  return { fabric, lamps: kit.lamps, fronts }
}

type Moving = Pick<Surfaces, 'swell' | 'breeze'>

export function ashglaze(skins: Skins, pieces: Pieces, { swell, breeze }: Moving, shades?: Shades): Scenic {
  const { fabric, fronts } = town(skins, pieces)
  const { group, occluders } = fabric.finish(shades)
  const { land, clock } = valley(swell)
  const smoke = kilnSmoke()
  const dust = motes(solids, floors, hour.sunlight, 5.2)
  group.add(occluders, letters(fronts), land, smoke.mesh, dust.points)
  return {
    group, occluders, bulk: bulk(),
    resize(height, motes) { dust.resize(height, motes) },
    animate(time, reduced) {
      const now = reduced ? 0 : time
      clock.value = smoke.clock.value = breeze.value = now
      smoke.mesh.visible = !reduced
      dust.animate(time, reduced)
    },
  }
}
