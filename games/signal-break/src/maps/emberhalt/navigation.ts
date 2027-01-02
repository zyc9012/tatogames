import { Navigation } from '../../ai/navigation.ts'
import type { Team } from '../../simulation/fighter.ts'
import type { SquadDifficulty } from '../../simulation/match.ts'
import { deploy } from '../playbook.ts'
import { bridge, sites, solids } from './layout.ts'
import { playbook, post } from './orders.ts'
import { brow, pavementAt, streets } from './plan.ts'

// The survey includes a continuous ramp under each run of treads. Only the
// bridge adds a second playable deck; gate roofs are not walkable surfaces.
export function emberhaltNavigation() {
  const mesh = new Navigation(solids.filter(s => s.surface !== 'step'), [...streets, bridge])
  mesh.linkWindow(post(173, 98, sites.b.y), post(221, 98, sites.b.y))
  // From the attackers' road over each of its walls, and off the goods platform.
  for (const x of [339, 377, 416]) mesh.linkHop(post(x, 669.5, pavementAt(x)), post(x, 645.5, 1.8))
  mesh.linkDrop(post(160, 570, brow), post(160, 557, 1.65))
  return mesh
}

export function emberhaltRound(map: Navigation, side: Team, round: number, matchSeed = 0, difficulty?: Readonly<SquadDifficulty>) {
  return deploy(solids, playbook, map, side, round, matchSeed, difficulty)
}
