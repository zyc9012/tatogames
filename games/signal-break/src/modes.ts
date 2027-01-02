import type { Navigation } from './ai/navigation.ts'
import type { Level } from './maps/level.ts'
import type { Team } from './simulation/fighter.ts'
import { Match, type SquadDifficulty } from './simulation/match.ts'
import { Tour } from './simulation/tour.ts'

interface Setup {
  level: Level
  navigation: Navigation
  side: Team
  winsRequired: number
  difficulty: SquadDifficulty
}

interface Mode {
  // Whether the player chooses how long it lasts and how good the bots are.
  rules: boolean
  begin(setup: Setup): Match
}

// What the menu can start, in its order there. The keys are saved with the player's preferences. The locale
// has a name for each, and with Hint, Brief and Start added to the key what else the menu says about it.
export const modes = {
  demolition: {
    rules: true,
    begin({ level, navigation, side, winsRequired, difficulty }) {
      const seed = Math.floor(Math.random() * 2 ** 32)
      return new Match(side, (team, number, skill) => level.round(navigation, team, number, seed, skill), winsRequired, difficulty)
    },
  },
  tour: { rules: false, begin: ({ level, navigation, side }) => new Tour(level, navigation, side) },
} satisfies Record<string, Mode>
export type ModeId = keyof typeof modes

export const modeIds = Object.keys(modes) as ModeId[]

export function isModeId(value: unknown): value is ModeId {
  return modeIds.some(id => id === value)
}
