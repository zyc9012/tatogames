import { level as ashglaze } from './ashglaze/level.ts'
import { level as emberhalt } from './emberhalt/level.ts'
import { level as mistweir } from './mistweir/level.ts'
import { level as rimewell } from './rimewell/level.ts'

// The keys are saved with the player's preferences and name each map in the locale.
export const levels = { emberhalt, ashglaze, mistweir, rimewell }
export type MapId = keyof typeof levels

export const mapIds = Object.keys(levels) as MapId[]

export function isMapId(value: unknown): value is MapId {
  return mapIds.some(id => id === value)
}
