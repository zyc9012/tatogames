import type { Language } from './locale.ts'
import { LEVELS_PER_SEA, missions } from './rules.ts'

interface Profile {
  language: Language
  sound: boolean
  high: number
  stars: number[]
}

const key = 'submarine-hunter.v1'

export let storageError = false

function load(): Profile {
  const fresh: Profile = {
    language: navigator.language.startsWith('zh') ? 'zh' : 'en',
    sound: true,
    high: 0,
    stars: missions.map(() => 0),
  }

  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fresh

    const data: Partial<Profile> | null = JSON.parse(raw)

    if (data && (data.language === 'zh' || data.language === 'en') &&
      typeof data.sound === 'boolean' && typeof data.high === 'number' &&
      Number.isSafeInteger(data.high) && data.high >= 0 &&
      Array.isArray(data.stars) && (data.stars.length === LEVELS_PER_SEA || data.stars.length === missions.length) &&
      data.stars.every(n => Number.isInteger(n) && n >= 0 && n <= 3)) {
      return { language: data.language, sound: data.sound, high: data.high, stars: data.stars }
    }

    console.warn('Invalid game save; using a fresh profile.')
  } catch (error) {
    if (!(error instanceof DOMException || error instanceof SyntaxError)) throw error
    console.warn('Could not read game save', error)
    storageError = error instanceof DOMException
  }

  return fresh
}

export const profile = load()

// Early v1 saves covered only the first sea. Append empty slots without shifting old ratings.
if (profile.stars.length < missions.length) {
  profile.stars.push(...missions.slice(profile.stars.length).map(() => 0))
  save()
}

export function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile))
    storageError = false
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn('Could not save game', error)
    storageError = true
  }
}
