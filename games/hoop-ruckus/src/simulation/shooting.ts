import { allowance } from './ball.ts'
import type { Match } from './match.ts'
import { hoopDistance, shotValue, type Side } from './court.ts'
import { slotHeight, worth, type Hoop } from './hoops.ts'
import { gravity, type Player } from './player.ts'
import type { SkillId } from './roster.ts'

// How wide the ball can miss the center of the rim and still drop cleanly.
const forgiveness = 0.17

// Points for a basket thrown from where a player stands.
export function valueFrom(player: Player) {
  const value = shotValue(player.side, player.x, player.z)
  return value === 3 && player.wears('glasses') ? 4 : value
}

// Dunks need a running start from further out.
export function dunkRange(player: Player) {
  const walk = player.walkSpeed * 0.85
  const run = Math.min(1, Math.max(0, (Math.hypot(player.vx, player.vz) - walk) / (player.topSpeed * 0.9 - walk)))
  return 1.05 + (0.45 + 0.1 * player.traits.hops) * run
}

// Metres from the hoop within which each skill makes sense.
const reach: Record<SkillId, readonly [number, number]> = {
  skip: [2.6, 12], cannonball: [0, 7], cloudburst: [3, 10], undertow: [2.4, 7.5],
  updraft: [2, 8.5], spincycle: [3, 9], rivet: [3, 12], express: [3, 10],
  creeper: [3, 12], pollen: [0, 10], overdue: [0, 14], topshelf: [1.5, 7.5],
  encore: [3, 11], sandbag: [0, 12], halftime: [0, 15], bigbell: [2.5, 11],
}

export function ready(match: Match, player: Player) {
  const [near, far] = reach[player.traits.skill]
  const range = hoopDistance(player.side, player.x, player.z)
  return player.primed && range >= near && range <= far && match.stack(player.side).length > 0
}

// What pressing shoot would do from here.
export function offered(match: Match, player: Player): 'shoot' | 'dunk' | 'skill' {
  if (ready(match, player)) return 'skill'
  return dunkHoop(match, player) && hoopDistance(player.side, player.x, player.z) < dunkRange(player) ? 'dunk' : 'shoot'
}

// How high the feet must be to slam a ball through a rim.
export const feetFor = (player: Player, rim: number) => Math.max(0, rim + 0.2 - player.traits.height * 1.2)

// The hoop a player would dunk on from here: the top one on the highest board
// they can jump to. It takes a run to get above the lowest board.
export function dunkHoop(match: Match, player: Player) {
  const lift = player.jumpSpeed ** 2 / (2 * gravity) * (player.running || player.ride || player.action === 'charge' ? 1 : 0.6)
  return match.stack(player.side).filter(hoop => feetFor(player, slotHeight(hoop.perch!.board, 0)) <= lift).at(-1) ?? null
}

// How far a clean, unhurried shot strays: wider from far out, tighter for good shooters.
function looseness(player: Player, side = player.side) {
  const distance = hoopDistance(side, player.x, player.z)
  return (0.04 + 0.019 * distance + 0.02 * Math.max(0, distance - 7)) * (1.5 - 0.135 * player.traits.touch)
}

// The higher the board, the harder it is to hit.
const climb = (hoop: Hoop | null) => 1 + 0.42 * (hoop?.perch?.board ?? 0)

// A skill ignores defenders and timing, because the run-up has already paid for it.
export const skillSpread = (player: Player, hoop: Hoop | null) => looseness(player) * climb(hoop) * 0.5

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
// release in seconds after the top of the jump; early releases are negative. `side` is
// whose ladder it is thrown at, which only a parasol changes.
export function spread(match: Match, shooter: Player, late: number, hoop: Hoop | null = null, side: Side = shooter.side) {
  const off = Math.abs(late)
  const timing = off < shooter.knack ? 0.52 : 0.78 + 3.6 * off
  const running = 1 + 0.02 * Math.hypot(shooter.vx, shooter.vz)
  return looseness(shooter, side) * climb(hoop) * timing * running * (1 + 1.15 * contest(match, shooter)) * (1 + 0.6 * match.venue.murk)
}

// Chance that a two-dimensional normal miss stays inside the forgiving part of the rim.
export function odds(sigma: number) {
  return 1 - Math.exp(-forgiveness * forgiveness / (2 * sigma * sigma))
}

// Points a player can expect from an ordinary jump shot where they stand.
export function expected(match: Match, shooter: Player, high: boolean, late = 0.07) {
  const hoop = match.target(shooter.side, high)
  if (!hoop) return 0
  // The ball falls on until something is shut.
  const below = match.stack(shooter.side).filter(({ y }) => y <= hoop.y).reverse()
  const stop = below.findIndex(({ shut }) => shut)
  const hoops = Math.max(1, stop < 0 ? below.length : stop)
  // A thrower only makes up for part of the wind, and the rest carries the ball off line.
  const seconds = 0.76 + 0.08 * hoopDistance(shooter.side, shooter.x, shooter.z)
  const drift = Math.hypot(match.venue.wind.x, match.venue.wind.z) * (1 - allowance) * seconds * seconds / 2
  const points = worth(valueFrom(shooter), hoops) + match.venue.bonus(shooter) + match.perk(hoop)
  return odds(Math.hypot(spread(match, shooter, late, hoop), drift)) * points
}
