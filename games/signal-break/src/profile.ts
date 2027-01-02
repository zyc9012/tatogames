import { isDifficulty } from './ai/difficulty.ts'
import { isMapId, type MapId } from './maps/index.ts'
import { isModeId, type ModeId } from './modes.ts'
import { isPixelCap, isQuality, presets, type PixelCap, type Quality } from './render/quality.ts'
import { isFrameLimit, type FrameLimit } from './render/timing.ts'
import { defaultDifficulty, defaultWins, isWinTarget, squads, type SquadDifficulty } from './simulation/match.ts'

const key = 'signal-break.v1'
const defaultQuality = 'balanced'
const defaultMap = 'emberhalt'
const defaultMode = 'demolition'
export const profile: {
  sound: boolean, sensitivity: number, quality: Quality, pixelCap: PixelCap, frameLimit: FrameLimit,
  winsRequired: number, difficulty: SquadDifficulty, map: MapId, mode: ModeId
} = {
  sound: true, sensitivity: 100, quality: defaultQuality, pixelCap: presets.balanced.pixels, frameLimit: 0,
  winsRequired: defaultWins, difficulty: { ...defaultDifficulty }, map: defaultMap, mode: defaultMode,
}
export let storageWarning: 'storage' | 'invalid' | undefined

export function load() {
  try {
    storageWarning = undefined
    const raw = localStorage.getItem(key)
    if (raw === null) return
    const data: Partial<typeof profile> | null = JSON.parse(raw)
    if (!data || typeof data.sound !== 'boolean' || typeof data.sensitivity !== 'number' ||
      data.sensitivity % 5 !== 0 || data.sensitivity < 20 || data.sensitivity > 260) {
      storageWarning = 'invalid'
      console.warn('Invalid Signal Break preferences.')
      return
    }
    profile.sound = data.sound
    profile.sensitivity = data.sensitivity

    // Older v1 saves may predate the graphics and match settings.
    const { quality = defaultQuality, pixelCap = presets.balanced.pixels, frameLimit = 0,
      winsRequired = defaultWins, difficulty = defaultDifficulty, map = defaultMap, mode = defaultMode } = data
    if (isMapId(map)) profile.map = map
    else {
      profile.map = defaultMap
      storageWarning = 'invalid'
      console.warn('Invalid Signal Break map.')
    }

    if (isModeId(mode)) profile.mode = mode
    else {
      profile.mode = defaultMode
      storageWarning = 'invalid'
      console.warn('Invalid Signal Break mode.')
    }

    if (isQuality(quality)) profile.quality = quality
    else {
      profile.quality = defaultQuality
      storageWarning = 'invalid'
      console.warn('Invalid Signal Break quality setting.')
    }

    if (isPixelCap(pixelCap)) profile.pixelCap = pixelCap
    else {
      profile.pixelCap = presets.balanced.pixels
      storageWarning = 'invalid'
      console.warn('Invalid Signal Break pixel cap.')
    }

    if (isFrameLimit(frameLimit)) profile.frameLimit = frameLimit
    else {
      profile.frameLimit = 0
      storageWarning = 'invalid'
      console.warn('Invalid Signal Break frame limit.')
    }

    if (isWinTarget(winsRequired)) profile.winsRequired = winsRequired
    else {
      profile.winsRequired = defaultWins
      storageWarning = 'invalid'
      console.warn('Invalid Signal Break win target.')
    }
    for (const squad of squads) {
      const level = difficulty?.[squad]
      if (isDifficulty(level)) profile.difficulty[squad] = level
      else {
        profile.difficulty[squad] = defaultDifficulty[squad]
        storageWarning = 'invalid'
        console.warn(`Invalid Signal Break difficulty for ${squad}.`)
      }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error
    storageWarning = error instanceof SyntaxError ? 'invalid' : 'storage'
    console.warn('Could not read Signal Break preferences', error)
  }
}

export function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile))
    storageWarning = undefined
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    storageWarning = 'storage'
    console.warn('Could not save Signal Break preferences', error)
  }
}
