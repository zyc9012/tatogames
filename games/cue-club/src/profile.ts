import type { Discipline } from './game.ts'
import { ball, canPlace, defaultSpinStrength, validSpinStrength, type Ball } from './physics.ts'
import { poolTable, snookerTable, type Point, type Table } from './table.ts'

type Layout = (Point | null)[] | null
export type Quality = 'performance' | 'balanced' | 'high'

interface Profile {
  discipline: Discipline
  quality: Quality
  sound: boolean
  sensitivity: number
  power: number
  spinStrength: number
  cueDots: boolean
  aimGuide: boolean
  invert: boolean
  follow: boolean
  layout: Layout
  nineLayout: Layout
  snookerLayout: Layout
}

const key = 'cue-club.v1'
export let storageError = false

export function readQuality(value: unknown): Quality {
  if (value === 'performance' || value === 'balanced' || value === 'high') return value
  if (value !== undefined) console.warn('Invalid Cue Club graphics quality; using balanced.')
  return 'balanced'
}

function readSpinStrength(value: unknown) {
  if (value === undefined) return defaultSpinStrength
  if (typeof value === 'number' && validSpinStrength(value)) return value

  console.warn('Invalid Cue Club spin strength; using the default.')
  return defaultSpinStrength
}

function validLayout(value: unknown, size: number, table: Table): value is Layout {
  if (!Array.isArray(value) || value.length !== size || !value[0]) return false

  const placed: Ball[] = []
  for (const [id, point] of value.entries()) {
    if (point === null) continue
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.z) || !canPlace(placed, id, point, table)) return false
    placed.push(ball(id, point.x, point.z))
  }

  return true
}

function readLayout(value: unknown, size: number, table = poolTable) {
  if (value === undefined || value === null) return null
  if (validLayout(value, size, table)) return value

  console.warn(`Invalid Cue Club layout for ${size - 1} object balls; ignoring this layout.`)
  return null
}

function load(): Profile {
  try {
    const raw = localStorage.getItem(key)

    if (raw !== null) {
      const data: Partial<Profile> | null = JSON.parse(raw)
      if (data && typeof data.sound === 'boolean' && typeof data.follow === 'boolean' &&
        typeof data.invert === 'boolean' && typeof data.sensitivity === 'number' &&
        data.sensitivity >= 0.25 && data.sensitivity <= 2 && typeof data.power === 'number' &&
        data.power >= 0.25 && data.power <= 2) {
        const { sound, sensitivity, power, cueDots = false, aimGuide = false, invert, follow, discipline = 'eight' } = data
        const spinStrength = readSpinStrength(data.spinStrength)

        if (typeof cueDots !== 'boolean') console.warn('Invalid Cue Club cue ball dots setting; using the default.')
        if (typeof aimGuide !== 'boolean') console.warn('Invalid Cue Club aim guide setting; using the default.')
        const known = discipline === 'eight' || discipline === 'nine' || discipline === 'snooker'
        if (!known) console.warn('Invalid Cue Club discipline; using 8-ball.')

        return {
          discipline: known ? discipline : 'eight',
          quality: readQuality(data.quality),
          sound, sensitivity, power, spinStrength, cueDots: cueDots === true, aimGuide: aimGuide === true, invert, follow,
          layout: readLayout(data.layout, 16), nineLayout: readLayout(data.nineLayout, 10),
          snookerLayout: readLayout(data.snookerLayout, 22, snookerTable),
        }
      }

      console.warn('Invalid Cue Club settings or ball layout; using defaults.')
    }
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error
    storageError = error instanceof DOMException
    console.warn('Could not read Cue Club settings', error)
  }

  return {
    discipline: 'eight', quality: 'balanced', sound: true, sensitivity: 1, power: 1, spinStrength: defaultSpinStrength,
    cueDots: false, aimGuide: false, invert: false, follow: true, layout: null, nineLayout: null, snookerLayout: null,
  }
}

export const profile = load()

// Keep the existing eight-ball slot in cue-club.v1.
export function layoutKey() {
  if (profile.discipline === 'snooker') return 'snookerLayout'
  return profile.discipline === 'nine' ? 'nineLayout' : 'layout'
}

export function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile))
    storageError = false
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn('Could not save Cue Club settings', error)
    storageError = true
  }
}
