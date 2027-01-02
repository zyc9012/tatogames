import type { Front } from '../fronts.ts'
import type { Kit } from '../kit.ts'
import { camphor } from './camphor.ts'
import { clan } from './clan.ts'
import { gateway } from './gateway.ts'
import { hall } from './hall.ts'
import { mural } from './mural.ts'
import { street } from './street.ts'
import { umbrellas } from './umbrellas.ts'
import { yard } from './yard.ts'

// Things to remember on the attackers' routes: to B past the hall of the
// clan and the old tree, and to A through the street of shops.
const parts: readonly ((kit: Kit, fronts: readonly Front[]) => void)[] = [
  gateway, yard, clan, camphor, street, hall, mural, umbrellas,
]

export function landmarks(kit: Kit, fronts: readonly Front[]) {
  for (const build of parts) build(kit, fronts)
}
