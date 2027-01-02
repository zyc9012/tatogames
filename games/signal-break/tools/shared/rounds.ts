import type { Difficulty } from '../../src/ai/difficulty.ts'
import type { Navigation } from '../../src/ai/navigation.ts'
import { sequence } from '../../src/ai/random.ts'
import { levels, type MapId } from '../../src/maps/index.ts'
import { opening, type Playbook } from '../../src/maps/playbook.ts'
import { equipBot } from '../../src/simulation/economy.ts'
import { teamSize, type Deployment, type Team } from '../../src/simulation/fighter.ts'
import { roundTime } from '../../src/simulation/match.ts'
import { Round, type Command } from '../../src/simulation/round.ts'

export interface Job {
  map: MapId
  skill: Difficulty
  // What everyone has to spend on gear at the start.
  credits: number
  // Jobs with different parts play different rounds.
  part: number
  rounds: number
}

export interface Outcome {
  winner: Team
  reason: 'elimination' | 'timeout' | 'defused' | 'detonated'
  seconds: number
  // Where the attack went, and where the device was planted.
  target: string
  planted: string
}

const idle: Command = { forward: 0, right: 0, jump: false, walk: false, crouch: false, fire: false, aim: false, reload: false }

// One round between ten bots. The player's own body takes no part in it.
function playRound(map: MapId, book: Playbook, navigation: Navigation, number: number, seed: number, skill: Difficulty,
  credits: number): Outcome {
  const operation = opening(book, navigation, number, seed), bots: Deployment[] = []
  for (const team of ['attacker', 'defender'] as const) {
    const orders = team === 'attacker' ? operation.approaches : operation.defense, offset = team === 'attacker' ? 0 : teamSize
    for (const [slot, position] of book.formations[team].entries()) bots.push({
      ...position, team, slot, assignment: {
        map: navigation, posts: book.patrol, first: offset + (slot + number - 1) % teamSize,
        seed: offset + slot + (number - 1) * 2 * teamSize + seed * 97, opening: orders[slot]!.at,
      },
    })
  }
  const round = new Round(levels[map].solids, bots, book.formations.defender[0], 'defender', Math.random, operation,
    { allies: skill, enemies: skill })
  for (const list of [round.squads.defender, round['roster']]) list.splice(list.indexOf(round.human), 1)
  round.human.health = 0
  for (const bot of round.bots) {
    bot.credits = credits
    equipBot(bot)
  }

  for (;;) {
    round.step(idle)
    const { state } = round.device!, { kind } = state, armed = kind === 'armed', site = 'site' in state ? state.site : undefined
    const end = (winner: Team, reason: Outcome['reason']): Outcome =>
      ({ winner, reason, seconds: round.time, target: operation.attack, planted: site ?? 'nowhere' })
    if (kind === 'defused') return end('defender', 'defused')
    if (kind === 'detonated') return end('attacker', 'detonated')
    if (!round.living('defender')) return end('attacker', 'elimination')
    if (!armed && !round.living('attacker')) return end('defender', 'elimination')
    if (!armed && round.time >= roundTime) return end('defender', 'timeout')
    if (round.time > 2 * roundTime) throw new Error(`${map} round ${number} with seed ${seed} never ends`)
  }
}

export async function play({ map, skill, credits, part, rounds }: Job) {
  const { playbook } = await import(`../../src/maps/${map}/orders.ts`) as { playbook: Playbook }
  const navigation = levels[map].navigation()
  Math.random = sequence(part * 7717 + credits + skill.length * 31)
  // Setups repeat after 24 rounds. Then another seed mixes them anew.
  return Array.from({ length: rounds }, (_, i) =>
    playRound(map, playbook, navigation, 1 + i % 24, part * 1000 + Math.floor(i / 24) * 31 + 5, skill, credits))
}
