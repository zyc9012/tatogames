import { Group } from 'three'

import { buildCrowd } from './crowd.ts'
import { buildDeck } from './deck.ts'
import { buildHoop, buildPool } from './pool.ts'
import { buildBay, buildSky } from './sky.ts'

// The Sunset Lido: a drained seaside pool turned into a street court.
export function buildLido() {
  const group = new Group()
  const sky = buildSky()
  const crowd = buildCrowd()
  // Indexed by the side that shoots at each hoop.
  const hoops = [buildHoop(1), buildHoop(-1)] as const

  group.add(sky, buildBay(), buildPool(), buildDeck(), crowd.mesh, hoops[0].group, hoops[1].group)
  return { group, sky, crowd, hoops }
}
