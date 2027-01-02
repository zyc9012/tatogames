import { Fabric, type Shades } from '../fabric.ts'
import { Kit, type Pieces } from '../kit.ts'
import { motes } from '../motes.ts'
import type { Scenic } from '../stage.ts'
import type { Surfaces } from './assets.ts'
import type { Finish, Skins } from './finishes.ts'
import { dam } from './dam.ts'
import { fittings, groundwork } from './fittings.ts'
import { fronts } from './fronts.ts'
import { goods } from './goods.ts'
import { growth } from './growth.ts'
import { solids } from './layout.ts'
import { hour } from './lighting.ts'
import { marks } from './marks.ts'
import { floors, hall } from './plan.ts'
import { pavement } from './ground.ts'
import { interiors } from './rooms/index.ts'
import { structures } from './structures.ts'
import { valley } from './valley.ts'
import { walls } from './walls.ts'
import { water } from './water.ts'
import { works } from './works.ts'

// Everything static, before its light is known. The baker surveys the same station.
export function station(skins: Skins, pieces: Pieces) {
  const fabric = new Fabric()
  const kit = new Kit<Finish>(fabric, skins, pieces)
  pavement(fabric, skins)
  walls(fabric, skins)
  structures(kit)
  fronts(kit)
  works(kit)
  dam(kit)
  goods(kit)
  fittings(kit)
  groundwork(kit)
  interiors(kit)
  growth(kit)
  return { fabric, lamps: kit.lamps, kit }
}

export function mistweir(skins: Skins, pieces: Pieces, { breeze, firs, weather, coatings }: Pick<Surfaces,
  'breeze' | 'firs' | 'weather' | 'coatings'>,
  shades?: Shades): Scenic {
  const { fabric, kit } = station(skins, pieces)
  const { group, occluders } = fabric.finish(shades)
  const { group: land, clock } = valley(firs, weather, coatings.earth[0])
  const dust = motes(solids, floors, hour.sunlight, hall - .1)
  group.add(occluders, land, marks(kit), water(weather, clock), dust.points)
  return {
    group, occluders,
    resize(height, motes) { dust.resize(height, motes) },
    animate(time, reduced) {
      breeze.value = clock.value = reduced ? 0 : time
      dust.animate(time, reduced)
    },
  }
}
