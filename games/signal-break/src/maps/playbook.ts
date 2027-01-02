import type { Navigation } from '../ai/navigation.ts'
import { sequence } from '../ai/random.ts'
import type { Operation, Post } from '../ai/tactics.ts'
import type { Site, Sites, Storeys } from '../simulation/device.ts'
import { teamSize, type Deployment, type Team } from '../simulation/fighter.ts'
import type { SquadDifficulty } from '../simulation/match.ts'
import type { Start } from '../simulation/player.ts'
import { Round } from '../simulation/round.ts'
import type { Point, Solid } from './geometry.ts'

export function watch(at: Point, toward: Point): Post {
  return { at, look: { ...toward, y: toward.y + 1.3 } }
}

// The carrier starts between the two pairs. West and east use the nearer
// spawn slots, even when the larger group takes the other route.
export function split(site: Site, carrier: Post, west: Post, east: Post) {
  return { site, approaches: [carrier, west, east, west, east] }
}

// A map's setups. Slot zero of each lineup may be the player.
export interface Playbook extends Pick<Operation, 'relief' | 'cover'> {
  centres: Sites['centres']
  storeys?: Storeys
  areas: Sites['areas']
  // Several places to plant in each court.
  plants: Readonly<Record<Site, readonly Point[]>>
  attacks: readonly (readonly ReturnType<typeof split>[])[]
  defenses: readonly (readonly Post[])[]
  // Free patrol resumes once the objective is over.
  patrol: readonly Point[]
  formations: Record<Team, readonly [Start, ...Point[]]>
}

// Draw without replacement within a block. Rebuilding round N needs only
// the match seed; neither side's choices depend on the opposing lineup.
function draw<T>(cards: readonly T[], round: number, seed: number) {
  const deck = [...cards]
  const random = sequence(seed + Math.floor((round - 1) / deck.length) * 7919)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const card = deck[i]!
    deck[i] = deck[j]!
    deck[j] = card
  }
  return deck[(round - 1) % deck.length]!
}

export function opening({ centres, storeys, areas, plants, attacks, defenses, relief, cover }: Playbook, map: Navigation,
  round: number, seed: number): Operation {
  const block = Math.floor((round - 1) / attacks[0]!.length)
  const attack = draw(attacks[(seed + block) % attacks.length]!, round, seed)
  return {
    map, centres, areas, relief, cover, attack: attack.site, approaches: attack.approaches,
    defense: draw(defenses, round, ~seed),
    plants: { a: draw(plants.a, round, seed + 31), b: draw(plants.b, round, seed + 57) },
    ...(storeys && { storeys }),
  }
}

export function deploy(solids: readonly Solid[], book: Playbook, map: Navigation, side: Team, round: number, matchSeed = 0,
  difficulty?: Readonly<SquadDifficulty>) {
  const operation = opening(book, map, round, matchSeed)
  const bots: Deployment[] = []
  for (const team of ['attacker', 'defender'] as const) {
    const orders = team === 'attacker' ? operation.approaches : operation.defense
    const offset = team === 'attacker' ? 0 : teamSize
    for (const [slot, position] of book.formations[team].entries()) {
      if (team === side && !slot) continue
      const first = offset + (slot + round - 1) % teamSize
      const seed = offset + slot + (round - 1) * 2 * teamSize
      bots.push({ ...position, team, slot, assignment: { map, posts: book.patrol, first, seed, opening: orders[slot]!.at } })
    }
  }
  return new Round(solids, bots, book.formations[side][0], side, Math.random, operation, difficulty)
}
