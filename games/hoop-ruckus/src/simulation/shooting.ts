import type { Match } from './match.ts'
import { heading, hoopX, shotValue } from './court.ts'
import type { Player } from './player.ts'

// How wide the ball can miss the center of the rim and still drop cleanly.
const forgiveness = 0.17

// Dunks need a running start from further out. A full meter stretches the range to the arc.
export function dunkRange(player: Player) {
  const walk = player.walkSpeed * 0.85
  const run = Math.min(1, Math.max(0, (Math.hypot(player.vx, player.vz) - walk) / (player.topSpeed * 0.9 - walk)))
  return 1.05 + (0.45 + 0.1 * player.traits.hops) * run
}
export const cannonballRange = 6

// What pressing shoot would do from here. `toward` is how directly the player is
// steering at the hoop, from -1 to 1; the label uses their momentum instead.
export function offered(match: Match, player: Player, toward?: number): 'shoot' | 'dunk' | 'cannonball' {
  const hoop = { x: heading(player.side) * hoopX, z: 0 }
  const range = player.distance(hoop)
  const close = range < dunkRange(player)
  const speed = Math.hypot(player.vx, player.vz)
  const aim = toward ?? (speed > 1 ? (player.vx * (hoop.x - player.x) + player.vz * (hoop.z - player.z)) / (speed * Math.max(range, 0.01)) : 0)

  if (match.charge[player.side] >= 1 && range < cannonballRange && (aim > 0.3 || close)) return 'cannonball'
  return close ? 'dunk' : 'shoot'
}

// 0 with no defender in the way, up to 1 with one jumping in the shooter's face.
export function contest(match: Match, shooter: Player) {
  let worst = 0
  for (const rival of match.players) {
    if (rival.side === shooter.side || !rival.standing) continue

    const near = Math.min(1, Math.max(0, (2 - rival.distance(shooter)) / 1.2))
    worst = Math.max(worst, near * (rival.y > 0.1 ? 1 : 0.55))
  }
  return worst
}

// Standard deviation in metres of where the shot crosses the rim. `late` is the
// release in seconds after the top of the jump; early releases are negative.
export function spread(match: Match, shooter: Player, late: number) {
  const distance = shooter.distance({ x: heading(shooter.side) * hoopX, z: 0 })
  const off = Math.abs(late)

  const range = 0.04 + 0.019 * distance + 0.02 * Math.max(0, distance - 7)
  const skill = 1.5 - 0.135 * shooter.traits.touch
  const timing = off < 0.04 ? 0.52 : 0.78 + 3.6 * off
  const running = 1 + 0.02 * Math.hypot(shooter.vx, shooter.vz)

  return range * skill * timing * running * (1 + 1.15 * contest(match, shooter))
}

// Chance that a two-dimensional normal miss stays inside the forgiving part of the rim.
export function odds(sigma: number) {
  return 1 - Math.exp(-forgiveness * forgiveness / (2 * sigma * sigma))
}

// Points a player can expect from an ordinary jump shot where they stand.
export function expected(match: Match, shooter: Player, late = 0.07) {
  return odds(spread(match, shooter, late)) * shotValue(shooter.side, shooter.x, shooter.z)
}
