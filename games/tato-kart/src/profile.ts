import { coralBay } from './courses.ts'
import { maxOffset, replayLength, type Race, type Sample } from './race.ts'

interface Profile {
  sound: boolean
  ghost: boolean
  bestLap: number | null
  trace: Sample[] | null
}

const key = 'tato-kart.v1'
export let storageError = false

function validTrace(value: unknown): value is Sample[] {
  if (!Array.isArray(value) || value.length !== replayLength(coralBay)) return false
  const wall = maxOffset(coralBay)

  let last = -1

  for (const sample of value) {
    if (!Array.isArray(sample) || sample.length !== 3 || !sample.every(Number.isSafeInteger)) return false

    const [time, offset, yaw] = sample
    if (time <= last || Math.abs(offset) > wall * 100 || Math.abs(yaw) > Math.round(Math.PI * 1000)) return false
    last = time
  }

  return value[0][0] === 0
}

function load(): Profile {
  try {
    const raw = localStorage.getItem(key)

    if (raw !== null) {
      const data: Partial<Profile> | null = JSON.parse(raw)

      if (data && typeof data.sound === 'boolean' && typeof data.ghost === 'boolean') {
        const { sound, ghost, bestLap, trace } = data

        if (bestLap === null && trace === null) return { sound, ghost, bestLap, trace }
        if (typeof bestLap === 'number' && Number.isSafeInteger(bestLap) && bestLap > 0 && validTrace(trace)) {
          return { sound, ghost, bestLap, trace }
        }
      }

      console.warn('Invalid Tato Kart save; using a fresh profile.')
    }
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error
    storageError = error instanceof DOMException
    console.warn('Could not read Tato Kart progress', error)
  }

  return { sound: true, ghost: true, bestLap: null, trace: null }
}

export const profile = load()

export function bestTime() {
  return profile.trace?.at(-1)?.[0] ?? null
}

export function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile))
    storageError = false
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn('Could not save Tato Kart progress', error)
    storageError = true
  }
}

export function record(race: Race) {
  if (!race.finished) throw new Error('Cannot save an incomplete race')

  const previous = bestTime()
  const faster = previous === null || race.ms < previous

  if (faster) profile.trace = race.trace
  profile.bestLap = Math.min(profile.bestLap ?? Infinity, ...race.lapTimes)
  save()

  return { previous, faster }
}
