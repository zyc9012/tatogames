import type { CourtId } from '../simulation/roster.ts'
import { Glasshouse } from './glasshouse/rules.ts'
import { Library } from './library/rules.ts'
import { Lido } from './lido/rules.ts'
import { Loft } from './loft/rules.ts'
import { Playhouse } from './playhouse/rules.ts'
import { Pontoon } from './pontoon/rules.ts'
import { Roof } from './roof/rules.ts'
import { Roundhouse } from './roundhouse/rules.ts'
import type { Venue } from './venue.ts'

// The rules of every court. The scenes load separately, because only one is ever on screen.
export const venues: Record<CourtId, new (seed: number) => Venue> = {
  lido: Lido, pontoon: Pontoon, roof: Roof, roundhouse: Roundhouse,
  glasshouse: Glasshouse, library: Library, playhouse: Playhouse, loft: Loft,
}
