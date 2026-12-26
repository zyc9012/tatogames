import type { Level } from './ai/brain.ts'
import { levels, restore, type Cup } from './cup.ts'
import { plans, type Plan } from './simulation/match.ts'
import { homes, teams, type CourtId, type TeamId } from './simulation/roster.ts'
import { restoreKeys, usual, type Keys } from './ui/keys.ts'

interface Best { wins: number; margin: number }

interface Profile {
  sound: boolean
  team: TeamId
  rival: TeamId
  court: CourtId
  // Which of the pair the person plays.
  pick: 0 | 1
  // What they last asked of their teammate.
  plan: Plan
  level: Level
  records: Record<Level, Best>
  // What the menu is set up for, the cup under way, and the ones already won.
  event: 'match' | 'cup'
  cup: Cup | null
  cups: Record<Level, number>
  // Only the keys somebody has changed, so that everyone else gets any better ones later.
  keys: Partial<Keys>
}

const key = 'hoop-ruckus.v1'
const allTeams = Object.keys(teams) as TeamId[]
export let storageError = false

const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

function load(): Profile {
  const profile: Profile = {
    sound: true, team: 'puddle', rival: 'deep', court: 'lido', pick: 0, plan: 'free', level: 'chill',
    records: { chill: { wins: 0, margin: 0 }, scrappy: { wins: 0, margin: 0 }, ruthless: { wins: 0, margin: 0 } },
    event: 'match', cup: null, cups: { chill: 0, scrappy: 0, ruthless: 0 },
    keys: {},
  }

  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return profile

    const data: { sound?: unknown; team?: unknown; rival?: unknown; court?: unknown; pick?: unknown; plan?: unknown; level?: unknown; records?: Partial<Record<Level, Partial<Best> | null>>; event?: unknown; cup?: unknown; cups?: Partial<Record<Level, unknown>>; keys?: unknown } | null = JSON.parse(raw)
    if (!data || typeof data !== 'object') {
      console.warn('Invalid Hoop Ruckus save; using a fresh profile.')
      return profile
    }

    // Keep every valid field, so one bad value doesn't cost the rest of the save.
    if (typeof data.sound === 'boolean') profile.sound = data.sound
    profile.team = allTeams.find(name => name === data.team) ?? profile.team
    profile.rival = allTeams.find(name => name === data.rival && name !== profile.team) ?? allTeams.find(name => name !== profile.team)!
    profile.court = Object.values(homes).find(name => name === data.court) ?? profile.court
    if (data.pick === 0 || data.pick === 1) profile.pick = data.pick
    profile.plan = plans.find(name => name === data.plan) ?? profile.plan
    const level = levels.find(name => name === data.level)
    if (level) profile.level = level

    for (const name of levels) {
      const best = data.records?.[name]
      if (count(best?.wins) && count(best.margin)) profile.records[name] = { wins: best.wins, margin: best.margin }
      else console.warn(`Invalid Hoop Ruckus record for ${name}.`)
      const won = data.cups?.[name]
      if (count(won)) profile.cups[name] = won
    }

    // A save from before the cup has none of this, which is nothing to complain about.
    if (data.event === 'cup') profile.event = 'cup'
    profile.cup = restore(data.cup)
    if (data.cup && !profile.cup) console.warn('Invalid Hoop Ruckus cup; the rest of the save is kept.')
    profile.keys = restoreKeys(data.keys)
    if (data.keys && Object.keys(data.keys).length !== Object.keys(profile.keys).length) console.warn('Invalid Hoop Ruckus keys; using the usual ones.')
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error
    storageError = error instanceof DOMException
    console.warn('Could not read Hoop Ruckus progress', error)
  }

  return profile
}

export const profile = load()
export const keys = (): Keys => ({ ...usual, ...profile.keys })

export function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile))
    storageError = false
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn('Could not save Hoop Ruckus progress', error)
    storageError = true
  }
}

export function recordCup(level: Level) {
  profile.cups[level]++
  save()
}

// Counts a finished match and returns whether a win set a new best margin.
export function recordResult(level: Level, margin: number) {
  if (margin <= 0) return false

  const best = profile.records[level]
  const better = margin > best.margin
  best.wins++
  best.margin = Math.max(best.margin, margin)
  save()
  return better
}
