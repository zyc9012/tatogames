import { Fabric, type Shades } from '../fabric.ts'
import { Kit, type Pieces } from '../kit.ts'
import { motes } from '../motes.ts'
import type { Scenic } from '../stage.ts'
import type { Surfaces } from './assets.ts'
import type { Extras, Finish, Skins } from './finishes.ts'
import { fittings } from './fittings.ts'
import { foliage } from './foliage.ts'
import { gates } from './gates.ts'
import { goods } from './goods.ts'
import { ground } from './ground.ts'
import { boats } from './landmarks/boats.ts'
import { bridges } from './landmarks/bridges.ts'
import { waterTower } from './landmarks/coalyard.ts'
import { goodsYard } from './landmarks/goodsyard.ts'
import { hoist } from './landmarks/hoists.ts'
import { platform } from './landmarks/platform.ts'
import { signalBox } from './landmarks/signalbox.ts'
import { tower } from './landmarks/tower.ts'
import { farShore, water } from './lake.ts'
import { solids } from './layout.ts'
import { hour } from './lighting.ts'
import { marks } from './marks.ts'
import { openings } from './openings.ts'
import { streets } from './plan.ts'
import { roofs } from './roofs.ts'
import { luggage } from './rooms/luggage.ts'
import { shed } from './rooms/shed.ts'
import { subway } from './rooms/subway.ts'
import { semaphores, signalMasts } from './signals.ts'
import { track } from './track.ts'
import { trainAt, viaduct } from './viaduct.ts'
import { walls } from './walls.ts'

// Everything static, before its light is known. The baker surveys the same station.
export function station(skins: Skins, pieces: Pieces) {
  const fabric = new Fabric()
  const kit = new Kit<Finish | Extras>(fabric, skins, pieces)
  ground(kit)
  walls(kit)
  roofs(kit)
  openings(kit)
  tower(kit)
  platform(kit)
  bridges(kit)
  signalBox(kit)
  waterTower(kit)
  goodsYard(kit)
  boats(kit)
  hoist(kit)
  signalMasts(kit)
  shed(kit)
  subway(kit)
  luggage(kit)
  gates(kit)
  goods(kit)
  track(kit)
  fittings(kit)
  foliage(kit)
  return { fabric, lamps: kit.lamps, kit }
}

export function emberhalt(skins: Skins, pieces: Pieces, surfaces: Surfaces, shades?: Shades): Scenic {
  const { fabric } = station(skins, pieces), { breeze, autumn, coatings, shore, panorama, swell, weather } = surfaces
  const { group, occluders } = fabric.finish(shades)
  const clock = { time: { value: 0 }, train: { value: trainAt(0) } }
  const dust = motes(solids, streets, hour.sunlight, 4), signals = semaphores()
  group.add(occluders, marks(), signals.group, dust.points, farShore(shore), water({ shore, panorama, swell, weather }, clock),
    viaduct({ stone: coatings.ashlar[0], stains: weather, autumn }, clock))
  return {
    group, occluders,
    resize(height, motes) { dust.resize(height, motes) },
    animate(time, reduced, armed) {
      signals.set(time, armed, reduced)
      breeze.value = clock.time.value = reduced ? 0 : time
      clock.train.value = trainAt(clock.time.value)
      dust.animate(time, reduced)
    },
  }
}
