import type { Level } from './ai/brain.ts'
import { gearIds, type GearId } from './simulation/gear.ts'
import type { Setup } from './simulation/match.ts'
import { Random } from './simulation/random.ts'
import { homes, teams, type PlayerId, type TeamId } from './simulation/roster.ts'
import { twists } from './simulation/twists.ts'

// The Low Season Cup: a week with one match a day against the other seven teams. A loss
// only costs the time it took. A win brings one piece of gear, and the two who were
// beaten are happy to play beside the winner from then on.
export interface Cup {
  readonly team: TeamId
  // Which of the pair the person plays, all week.
  readonly pick: 0 | 1
  readonly level: Level
  readonly seed: number
  // Matches won, which is also today's place in the week.
  readonly day: number
  // Whether the last win still has gear to choose.
  readonly prize: boolean
  // What the person wears, and what whoever plays beside them wears.
  readonly gear: readonly [readonly GearId[], readonly GearId[]]
  readonly mate: PlayerId
}

export const week = twists.length
// Things one person can wear at once. Six wins before the last day fill both of them up.
export const pockets = 3
// Days at the end of the week that are played one level up.
const uphill = 2

export const levels: readonly Level[] = ['chill', 'scrappy', 'ruthless']
// From the pair that loses most to the one that wins most.
const ladder: readonly TeamId[] = ['bloomers', 'understudies', 'puddle', 'deep', 'bookends', 'liners', 'seconds', 'night']

export function enter(team: TeamId, pick: 0 | 1, level: Level, seed: number): Cup {
  return { team, pick, level, seed: seed >>> 0, day: 0, prize: false, gear: [[], []], mate: teams[team][pick ? 0 : 1] }
}

export const captain = ({ team, pick }: Cup) => teams[team][pick]

// Who is waiting where on a day of the week. The last match is always at home.
export function fixture(cup: Cup, day = cup.day) {
  const rival = ladder.filter(team => team !== cup.team)[day]!
  const level = levels[Math.min(levels.length - 1, levels.indexOf(cup.level) + (day >= week - uphill ? 1 : 0))]!
  return { rival, court: homes[day === week - 1 ? cup.team : rival], twist: twists[day]!, level }
}

// Everyone who could play beside the person: their own teammate, then everybody beaten so far.
export function friends(cup: Cup): PlayerId[] {
  const beaten = Array.from({ length: cup.day }, (_, day) => teams[fixture(cup, day).rival]).flat()
  return [teams[cup.team][cup.pick ? 0 : 1], ...beaten]
}

// Today's match. The person keeps their own place in the pair.
export function todays(cup: Cup): Setup {
  const { rival, court, twist, level } = fixture(cup)
  const mine = <T>(you: T, mate: T): [T, T] => cup.pick ? [mate, you] : [you, mate]
  return { home: cup.team, away: rival, court, level, twist, pick: cup.pick, pair: mine(captain(cup), cup.mate), gear: mine(cup.gear[0], cup.gear[1]) }
}

export const win = (cup: Cup): Cup => ({ ...cup, day: cup.day + 1, prize: cup.day + 1 < week })

// Three things nobody wears yet. The same ones come up again after a reload.
export function offers(cup: Cup): GearId[] {
  const random = new Random(cup.seed + cup.day * 7919)
  const left = gearIds.filter(id => !cup.gear.flat().includes(id))
  return Array.from({ length: 3 }, () => left.splice(Math.floor(random.next() * left.length), 1)[0]!)
}

export function award(cup: Cup, id: GearId, to: 0 | 1): Cup {
  if (!cup.prize || cup.gear[to].length >= pockets) return cup
  const [you, mate] = cup.gear
  return { ...cup, prize: false, gear: to ? [you, [...mate, id]] : [[...you, id], mate] }
}

// Reads a saved cup, or returns null if any part of it could not have come from this file.
export function restore(data: unknown): Cup | null {
  if (!data || typeof data !== 'object') return null
  const { team, pick, level, seed, day, prize, gear } = data as Record<keyof Cup, unknown>
  if (typeof team !== 'string' || !Object.hasOwn(teams, team) || (pick !== 0 && pick !== 1) || !levels.includes(level as Level)) return null
  if (!Number.isSafeInteger(seed) || !Number.isSafeInteger(day) || (day as number) < 0 || (day as number) >= week) return null
  if (typeof prize !== 'boolean' || !Array.isArray(gear) || gear.length !== 2 || !gear.every(Array.isArray)) return null

  const worn = gear.flat()
  const earned = (day as number) - (prize ? 1 : 0)
  if (earned < 0 || worn.length !== earned || new Set(worn).size !== worn.length) return null
  if (!worn.every(id => gearIds.includes(id)) || gear.some(list => list.length > pockets)) return null

  const cup = data as Cup
  return friends(cup).includes(cup.mate) ? cup : null
}
