import type { Point } from '../src/maps/geometry.ts'
import { m4a4 } from '../src/simulation/firearm.ts'
import { Flight } from '../src/simulation/flight.ts'
import { supply } from '../src/simulation/grenades.ts'
import { Round, type Shot } from '../src/simulation/round.ts'

export const killed = (shot?: Shot) => shot?.wounds[0]?.impact.health === 0

// Where something lies that nobody threw.
export const lying = (position: Point) => ({ flight: new Flight([position]), yaw: 0, pitch: 0 })

// Rifle handling, armor and grenade fixtures need a full kit, not a pistol round.
export function equippedRound(...args: ConstructorParameters<typeof Round>) {
  const game = new Round(...args)
  game.human.protect('helmet')
  game.inventory.issue(m4a4)
  Object.assign(game.inventory.counts, supply)
  game.bots.forEach((bot, i) => {
    bot.protect(args[1][i]!.protection ?? 'helmet')
    bot.inventory.issue(m4a4)
  })
  return game
}
