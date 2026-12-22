import { area, IllegalMove } from './gameplay/board.ts'
import { Match, type Settings } from './gameplay/match.ts'

const key = 'gomoku.v1'

export interface Profile {
  match: Match
  sound: boolean
  numbers: boolean
}

interface Save {
  settings: Settings
  moves: readonly number[]
  sound: boolean
  numbers: boolean
}

export let storageError: 'invalid' | 'storage' | null = null

function decode(raw: string): Profile {
  const data: Partial<Save> | null = JSON.parse(raw)
  const options = data?.settings
  if (!data || !options ||
    (options.mode !== 'computer' && options.mode !== 'local') ||
    (options.rule !== 'exact' && options.rule !== 'freestyle') ||
    (options.level !== 'easy' && options.level !== 'normal' && options.level !== 'hard') ||
    (options.human !== 1 && options.human !== 2) ||
    typeof data.sound !== 'boolean' || typeof data.numbers !== 'boolean' ||
    !Array.isArray(data.moves) || data.moves.length > area) {
    throw new IllegalMove('Invalid saved match')
  }

  // Replay also rejects duplicates and moves made after the game was decided.
  return { sound: data.sound, numbers: data.numbers, match: new Match(options, data.moves) }
}

export function load(): Profile {
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) return decode(raw)
  } catch (error) {
    if (!(error instanceof DOMException || error instanceof SyntaxError || error instanceof IllegalMove)) throw error
    storageError = error instanceof DOMException ? 'storage' : 'invalid'
    console.warn('Could not restore Gomoku', error)
  }

  return {
    match: new Match({ mode: 'computer', rule: 'freestyle', human: 1, level: 'normal' }),
    sound: true,
    numbers: false,
  }
}

export function save({ match, sound, numbers }: Profile) {
  try {
    const data: Save = { settings: match.settings, moves: match.game.moves, sound, numbers }
    localStorage.setItem(key, JSON.stringify(data))
    storageError = null
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn('Could not save Gomoku', error)
    storageError = 'storage'
  }
}
