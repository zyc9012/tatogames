import type { Text } from '../../ui/locale.ts'
import { square } from '../extent.ts'
import { edge, type Point } from '../geometry.ts'
import type { Level } from '../level.ts'
import { bridge, copings, courts, leaves, parapets, props, roadWalls, sites, solids, stairs, stairWall } from './layout.ts'
import { emberhaltNavigation, emberhaltRound } from './navigation.ts'
import { playbook } from './orders.ts'
import { brow, kerbs, pit, scale, streets } from './plan.ts'

function zone(p: Point): keyof Text {
  const x = p.x / scale
  const z = p.z / scale
  // Including the goods platform and the upper half of its ramp.
  if (z >= 625 || (x < 260 && z >= 560 && p.y >= 3)) return 'south'
  if (x < 199 && (z < 247 || (x > 125 && z < 280))) return 'b'
  if (x < 212 && z >= 430) return 'coalYard'
  if (x >= 212 && x < 333 && z >= 287 && z <= 340) return 'subway'
  if (x < 249 && z >= 247 && z < 430) return 'luggageHall'
  if (x >= 510 && (z < 103 || (x < 636 && z < 156 && p.y >= 3))) return 'a'
  if (x >= 580 && z >= 419) return 'inspection'
  if (x >= 462 && x < 636 && z >= 117 && z <= 210 && p.y < bridge.bottom) return 'footbridge'
  if (x >= 504 && z >= 342 && z < 419) return 'turntable'
  if (x >= 631) return 'embankment'
  if (x >= 504 && x < 559 && z >= 419 && z < 506) return 'engineShed'
  if (x >= 441 && z >= 419) return 'shedYard'
  if (x >= 380 && z < 420 && (z >= 225 || p.y >= bridge.top)) return 'sidePlatform'
  if (z < 215) return 'north'
  if (z < 291) return 'signalBridge'
  return 'stationStreet'
}

// What the survey draws on its floors: goods, doors and low walls.
const cover = [...props.map(p => p.solid), ...leaves, ...parapets, ...roadWalls, stairWall, ...copings, ...kerbs]

export const level: Level = {
  extent: square,
  solids, sites, spawns: { attacker: playbook.formations.attacker[0], defender: playbook.formations.defender[0] },
  floors: [...streets, bridge], decks: [], zone,
  chart: { ground: [pit, brow], treads: stairs.map(edge), cover, courts, culverts: [bridge] },
  navigation: emberhaltNavigation, round: emberhaltRound,
}
