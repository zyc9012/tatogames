import { Group } from 'three'

import { boardCount } from '../../simulation/hoops.ts'
import { buildCrowd } from './crowd.ts'
import { buildDeck } from './deck.ts'
import { buildLadder, buildRing } from './ladder.ts'
import { buildPool } from './pool.ts'
import { buildBay, buildSky } from './sky.ts'
import { buildWater } from './water.ts'

// The Sunset Lido: a drained seaside pool turned into a street court.
export function buildLido() {
  const group = new Group()
  const sky = buildSky()
  const crowd = buildCrowd()
  const water = buildWater()
  // Indexed by hoop ID, wherever each one is hanging.
  const rings = Array.from({ length: boardCount * 2 }, buildRing)

  group.add(sky, buildBay(), buildPool(), buildDeck(), crowd.mesh, water.group, buildLadder(1), buildLadder(-1), ...rings.map(ring => ring.group))
  return { group, sky, crowd, rings, water }
}
