import { ball, canPlace, defaultSpinStrength, rack, validSpinStrength, type Ball } from './physics.ts'
import type { Point } from './table.ts'

interface Profile {
  sound: boolean
  sensitivity: number
  power: number
  spinStrength: number
  cueDots: boolean
  invert: boolean
  follow: boolean
  layout: (Point | null)[] | null
}

const key = 'cue-club.v1'
export let storageError = false

function readSpinStrength(value: unknown) {
  if (value === undefined) return defaultSpinStrength
  if (typeof value === 'number' && validSpinStrength(value)) return value

  console.warn('Invalid Cue Club spin strength; using the default.')
  return defaultSpinStrength
}

function validLayout(value: unknown): value is Profile['layout'] {
  if (value === null) return true
  if (!Array.isArray(value) || value.length !== rack().length || !value[0]) return false

  const placed: Ball[] = []
  for (const [id, point] of value.entries()) {
    if (point === null) continue
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.z) || !canPlace(placed, id, point)) return false
    placed.push(ball(id, point.x, point.z))
  }

  return true
}

function load(): Profile {
  try {
    const raw = localStorage.getItem(key)

    if (raw !== null) {
      const data: Partial<Profile> | null = JSON.parse(raw)
      if (data && typeof data.sound === 'boolean' && typeof data.follow === 'boolean' &&
        typeof data.invert === 'boolean' && typeof data.sensitivity === 'number' &&
        data.sensitivity >= 0.25 && data.sensitivity <= 2 && typeof data.power === 'number' &&
        data.power >= 0.25 && data.power <= 2 && validLayout(data.layout)) {
        const { sound, sensitivity, power, cueDots = false, invert, follow, layout } = data
        const spinStrength = readSpinStrength(data.spinStrength)

        if (typeof cueDots !== 'boolean') console.warn('Invalid Cue Club cue ball dots setting; using the default.')

        return { sound, sensitivity, power, spinStrength, cueDots: cueDots === true, invert, follow, layout }
      }

      console.warn('Invalid Cue Club settings or ball layout; using defaults.')
    }
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error
    storageError = error instanceof DOMException
    console.warn('Could not read Cue Club settings', error)
  }

  return {
    sound: true, sensitivity: 1, power: 1, spinStrength: defaultSpinStrength,
    cueDots: false, invert: false, follow: true, layout: null,
  }
}

export const profile = load()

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
