import type { Navigation } from '../ai/navigation.ts'
import type { Site } from '../simulation/device.ts'
import type { Team } from '../simulation/fighter.ts'
import type { SquadDifficulty } from '../simulation/match.ts'
import type { Start } from '../simulation/player.ts'
import type { Round } from '../simulation/round.ts'
import type { Text } from '../ui/locale.ts'
import type { Extent } from './extent.ts'
import type { Outline, Point, Solid } from './geometry.ts'

// What the radar and the plan in the menu draw of one storey.
export interface Storey {
  // The radar draws decks over the floors they cross.
  floors: readonly Solid[]
  decks: readonly Solid[]
  chart: {
    // The lowest and highest ground, in metres. Floors above it are upstairs.
    ground: readonly [low: number, high: number]
    // One line for the edge of each step.
    treads: readonly Outline[]
    cover: readonly Solid[]
    courts: Readonly<Partial<Record<Site, Outline>>>
    // Slabs of the ground that have a passage below them.
    culverts?: readonly Solid[]
  }
}

// What the match, the bots and the radar need. A level holds no meshes or
// textures, so the menu and the tests can read every map at once.
export interface Level extends Storey {
  extent: Extent
  solids: readonly Solid[]
  sites: Record<Site, Point>
  // Where the player starts on each side.
  spawns: Record<Team, Start>
  // A storey below that one, for everyone who stands lower than its ceiling.
  basement?: Storey & { ceiling: number, sites: readonly Site[] }
  zone(point: Point): keyof Text
  navigation(): Navigation
  round(map: Navigation, side: Team, round: number, seed?: number, difficulty?: Readonly<SquadDifficulty>): Round
}
