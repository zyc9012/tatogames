import { axes, sizes, type Move, type Size } from './cube.ts'

interface Round {
  setup: Move[]
  moves: Move[]
  elapsed: number
  best: number | null
}

interface Profile {
  size: Size
  sound: boolean
  rounds: Record<Size, Round>
}

const key = 'twisty-cube.v1'

export let storageError = false

export function newRound(best: number | null = null): Round {
  return { setup: [], moves: [], elapsed: 0, best }
}

// Replay legal moves from a solved cube rather than trusting saved mesh transforms.
function validMoves(moves: unknown, size: Size) {
  return Array.isArray(moves) && moves.every(move => move && axes.includes(move.axis) &&
    Number.isInteger(move.layer) && move.layer >= 0 && move.layer < size &&
    (move.direction === 1 || move.direction === -1))
}

function validRound(round: Round | undefined, size: Size) {
  return round && Number.isFinite(round.elapsed) && round.elapsed >= 0 &&
    (round.best === null || (Number.isFinite(round.best) && round.best > 0)) &&
    validMoves(round.setup, size) && validMoves(round.moves, size)
}

function load(): Profile {
  try {
    const raw = localStorage.getItem(key)

    if (raw !== null) {
      const data: Profile | null = JSON.parse(raw)

      if (data && sizes.includes(data.size) && typeof data.sound === 'boolean' &&
        sizes.every(size => validRound(data.rounds?.[size], size))) return data

      console.warn('Invalid Twisty Cube save; using a fresh profile.')
    }
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error
    storageError = error instanceof DOMException
    console.warn('Could not read Twisty Cube save', error)
  }

  return { size: 3, sound: true, rounds: { 2: newRound(), 3: newRound(), 4: newRound() } }
}

export const profile = load()

export function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile))
    storageError = false
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn('Could not save Twisty Cube progress', error)
    storageError = true
  }
}
