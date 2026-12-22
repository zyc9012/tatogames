import { coralBay, courses, type Course } from './maps/index.ts'
import { maxOffset, replayLength, type Race, type Sample } from './simulation/race.ts'

interface Best {
  bestLap: number
  trace: Sample[]
}

interface Profile {
  sound: boolean
  ghost: boolean
  selected: Course['id']
  records: Partial<Record<Course['id'], Best>>
}

type StoredBest = { bestLap?: unknown; trace?: unknown }

const key = 'tato-kart.v1'
export let storageError = false

function validTrace(value: unknown, course: Course): value is Sample[] {
  if (!Array.isArray(value) || value.length !== replayLength(course)) return false
  const wall = maxOffset(course)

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
  const profile: Profile = { sound: true, ghost: true, selected: coralBay.id, records: {} }
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return profile

    const data: (Partial<Profile> & StoredBest) | null = JSON.parse(raw)
    if (!data || typeof data.sound !== 'boolean' || typeof data.ghost !== 'boolean') {
      console.warn('Invalid Tato Kart save; using a fresh profile.')
      return profile
    }
    profile.sound = data.sound
    profile.ghost = data.ghost
    if (data.selected !== undefined) {
      const selected = courses.find(course => course.id === data.selected)
      if (selected) profile.selected = selected.id
      else console.warn('Unknown Tato Kart course; selecting Coral Bay.')
    }

    // Before track selection, the single top-level record belonged to Coral Bay.
    if (data.records === undefined && data.trace === null && data.bestLap === null) return profile
    const records: Partial<Record<Course['id'], StoredBest>> = data.records === undefined
      ? { [coralBay.id]: data }
      : data.records
    if (!records || typeof records !== 'object' || Array.isArray(records)) {
      console.warn('Invalid Tato Kart records.')
      return profile
    }

    for (const course of courses) {
      const entry = records[course.id]
      if (entry === undefined) continue

      const bestLap = entry?.bestLap
      if (typeof bestLap === 'number' && Number.isSafeInteger(bestLap) && bestLap > 0 && validTrace(entry.trace, course)) {
        profile.records[course.id] = { bestLap, trace: entry.trace }
      } else {
        console.warn(`Invalid Tato Kart record for ${course.id}.`)
      }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error
    storageError = error instanceof DOMException
    console.warn('Could not read Tato Kart progress', error)
  }

  return profile
}

export const profile = load()

export function bestTime(course: Course) {
  return profile.records[course.id]?.trace.at(-1)?.[0] ?? null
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

  const { course } = race
  const best = profile.records[course.id]
  const previous = bestTime(course)
  const faster = previous === null || race.ms < previous

  const bestLap = Math.min(best?.bestLap ?? Infinity, ...race.lapTimes)
  profile.records[course.id] = { bestLap, trace: !best || faster ? race.trace : best.trace }
  save()

  return { previous, faster, bestLap }
}
