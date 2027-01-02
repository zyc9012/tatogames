import { opposite, type Bot, type Fighter, type Team } from './fighter.ts'
import { firearms, type WeaponName } from './firearm.ts'
import { supply, type GrenadeKind } from './grenades.ts'
import type { Elimination, Round } from './round.ts'

type Gun = Exclude<WeaponName, 'USP'>
export const creditLimit = 10000
export type Item = Gun | GrenadeKind | 'vest' | 'helmet'
export const prices: Record<Item, number> = {
  'AK-47': 2700, M4A4: 3100, AWP: 4750, 'Desert Eagle': 700,
  vest: 650, helmet: 1000, he: 300, flash: 200, smoke: 300,
}

export const primaries: Record<Team, readonly Gun[]> = {
  attacker: ['AK-47', 'AWP'],
  defender: ['M4A4', 'AWP'],
}

// The guns a fighter can choose from.
export function choice({ team, visitor }: Fighter): readonly Gun[] {
  return visitor ? ['AK-47', 'M4A4', 'AWP'] : primaries[team]
}

// Give each entry pair complementary utility; a survivor only replaces spent items.
const belts: readonly (readonly GrenadeKind[])[] = [
  ['he', 'flash'], ['flash', 'he'], ['he', 'smoke'], ['smoke', 'he'], ['smoke', 'flash'],
]

export function isGun(item: Item): item is Gun {
  return Object.hasOwn(firearms, item)
}

export function price(fighter: Fighter, item: Item) {
  // A full vest already covers the vest portion of the helmet kit.
  return item === 'helmet' && fighter.armor === 100 ? prices.helmet - prices.vest : prices[item]
}

export function availability(fighter: Fighter, item: Item) {
  const { inventory } = fighter
  if (isGun(item)) {
    const { slot } = firearms[item]
    if (slot === 'primary' && !choice(fighter).includes(item)) return 'restricted'
    if (inventory.slots[slot]?.spec.name === item) return 'owned'
  } else if (item === 'vest') {
    if (fighter.armor === 100) return 'owned'
  } else if (item === 'helmet') {
    if (fighter.helmet) return 'owned'
  } else if (inventory.counts[item] >= supply[item]) return 'full'

  return !fighter.visitor && fighter.credits < price(fighter, item) ? 'insufficient' : 'available'
}

export function purchase(fighter: Fighter, item: Item) {
  const status = availability(fighter, item)
  if (status !== 'available') return status

  if (!fighter.visitor) fighter.credits -= price(fighter, item)
  if (isGun(item)) fighter.inventory.issue(firearms[item])
  else if (item === 'vest' || item === 'helmet') fighter.protect(fighter.helmet ? 'helmet' : item)
  else fighter.inventory.counts[item]++
  return 'bought'
}

export function equipBot(bot: Bot) {
  const { inventory, team, slot } = bot
  // One teammate saves for a scoped rifle. Others prioritize a team rifle
  // over armor, using the same prices and slot limits as the human.
  if (!inventory.slots.primary) {
    if (slot === 3 && bot.credits >= prices.AWP) purchase(bot, 'AWP')
    else if (slot !== 3) purchase(bot, team === 'attacker' ? 'AK-47' : 'M4A4')
    if (!inventory.slots.primary && bot.credits >= 1350) purchase(bot, 'Desert Eagle')
  }
  if (bot.credits >= price(bot, 'helmet') && !bot.helmet) purchase(bot, 'helmet')
  else if (bot.armor < 100) purchase(bot, 'vest')

  if (!bot.armor || (slot === 3 && !inventory.slots.primary)) return
  for (const kind of belts[slot]!) if (!inventory.counts[kind]) purchase(bot, kind)
}

function earn(fighter: Fighter, amount: number) {
  const paid = Math.min(creditLimit - fighter.credits, amount)
  fighter.income += paid
  fighter.credits += paid
}

export function eliminationAward(event: Elimination) {
  return event.weapon === 'knife' ? 1500 : 300
}

export function awardEliminations(round: Round, start: number) {
  for (let i = start; i < round.eliminations.length; i++) {
    const event = round.eliminations[i]!
    if (event.killer) earn(event.killer, eliminationAward(event))
  }
}

export function settle(round: Round, winner: Team) {
  const state = round.device?.state.kind
  const planted = state === 'armed' || state === 'detonated' || state === 'defused'
  for (const team of ['attacker', 'defender'] as const) {
    const objective = team === 'attacker' ? planted : state === 'defused'
    const reward = (team === winner ? 3250 : 2100) + (objective ? 300 : 0)
    for (const fighter of round.squads[team]) {
      fighter.income = 0
      earn(fighter, reward)
    }
  }
  awardEliminations(round, 0)
}

export function resupply(previous: Round, next: Round) {
  const switched = previous.human.team !== next.human.team
  for (const team of ['attacker', 'defender'] as const) {
    const source = switched ? opposite(team) : team
    for (const fighter of next.squads[team]) {
      const prior = previous.squads[source].find(member => member.slot === fighter.slot)
      if (!prior) throw new Error(`Missing ${source} slot ${fighter.slot} in previous round`)
      // Keep each squad's slots across halves, but start a new half with fresh accounts and kit.
      Object.assign(fighter.stats, prior.stats)
      if (switched) continue

      fighter.credits = prior.credits
      fighter.income = prior.income
      if (!prior.health) continue

      // Copy ownership only: no dropped items, pending throws, draw timers
      // or last-round shot timestamps may enter the new simulation.
      const { slots, counts } = prior.inventory
      if (slots.secondary) fighter.inventory.issue(slots.secondary.spec)
      else delete fighter.inventory.slots.secondary
      if (slots.primary) fighter.inventory.issue(slots.primary.spec)
      Object.assign(fighter.inventory.counts, counts)
      if (prior.armor) fighter.protect(prior.helmet ? 'helmet' : 'vest', prior.armor)
    }
  }
}
