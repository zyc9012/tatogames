import { other, type Side } from './court.ts'
import { canTeamUp } from './duo.ts'
import { boardCount, slotCount, slotHeight, type Hoop, type Perch } from './hoops.ts'
import type { Match } from './match.ts'
import { hoopOf } from './moves.ts'
import { gravity, type Input, type Player } from './player.ts'
import { feetFor, spread } from './shooting.ts'

// Seconds of hanging that pull a firmly hung hoop off its bracket.
const pull = 1.1
// Metres a hand can stretch above the reach of a jump to catch a rim.
const stretch = 0.3

const same = (a: Perch, b: Perch) => a.side === b.side && a.board === b.board && a.slot === b.slot

const crowded = (match: Match, { side, board }: Perch) =>
  match.hoops.filter(hoop => hoop.perch?.side === side && hoop.perch.board === board).length === slotCount

// The next slot to fill: every board's lower slot first, from the bottom up.
export function freeSlot(match: Match, side: Side): Perch | null {
  for (let slot = 0; slot < slotCount; slot++) {
    for (let board = 0; board < boardCount; board++) {
      const perch = { side, board, slot }
      if (!match.hoops.some(hoop => (hoop.perch && same(hoop.perch, perch)) || (hoop.target && same(hoop.target, perch)))) return perch
    }
  }
  return null
}

// Wears a hoop loose. A board with two hoops on it gives way twice as fast,
// which makes a big lead in hoops hard to keep.
export function strain(match: Match, hoop: Hoop, amount: number) {
  if (hoop.perch) hoop.wear = Math.min(1, hoop.wear + amount * (crowded(match, hoop.perch) ? 2 : 1) * (match.twist === 'loose' ? 2 : 1))
}

// Drops a worn hoop onto the court in front of its ladder.
export function shed(match: Match, hoop: Hoop) {
  hoop.release(-Math.sign(hoop.x) * match.random.between(1.4, 3), 1, match.random.between(-1.8, 1.8))
  match.cue('loose', hoop)
}

// What the pass button would do for a player without the ball.
export function handOffer(match: Match, player: Player): 'drop' | 'lift' | 'take' | 'mount' | 'leave' | 'grab' | 'teamUp' | 'hopDown' | 'call' {
  if (player.above || player.below) return 'hopDown'
  if (player.ride) return 'leave'
  if (player.hoop || player.prop) return 'drop'
  if (nearest(match, player)) return 'lift'
  const prop = match.props.near(player)
  if (prop) return prop.kind === 'trolley' ? 'mount' : 'take'
  if (Math.abs(player.x - hoopOf(player).x * -1) < 1.3 && Math.abs(player.z) < 1.1 && match.stack(other(player.side)).length > 0) return 'grab'
  return canTeamUp(match, player) ? 'teamUp' : 'call'
}

function nearest(match: Match, player: Player) {
  const near = match.hoops.filter(hoop => hoop.loose && hoop.y < 0.7 && hoop.due <= 0 && player.distance(hoop) < 0.9)
  return near.sort((a, b) => player.distance(a) - player.distance(b))[0] ?? null
}

export function lift(match: Match, player: Player) {
  const hoop = nearest(match, player)
  if (hoop) carry(match, player, hoop)
}

function carry(match: Match, player: Player, hoop: Hoop) {
  hoop.release(0, 0, 0)
  hoop.carrier = hoop.last = player
  player.hoop = hoop
  match.cue('lift', player)
}

// Lets whatever a player carries fall, or knocks it away along the given heading.
export function emptyHands(player: Player, angle: number | null = null) {
  const { hoop, prop } = player
  const push = angle === null ? 0.6 : 3
  const way = angle ?? player.facing
  player.hoop = null
  for (const load of [hoop, prop]) load?.release(Math.sin(way) * push, angle === null ? 0 : 2.4, Math.cos(way) * push)
}

// Throws a carried hoop at the ladder the player scores on. Range and timing
// decide whether it hooks on, exactly as they decide a jump shot.
export function throwHoop(match: Match, player: Player) {
  const hoop = player.hoop!
  const goal = hoopOf(player)
  const late = player.t - player.peak
  const sigma = spread(match, player, late)
  const dx = match.random.normal() * sigma
  const dz = match.random.normal() * sigma
  const slot = freeSlot(match, player.side)

  player.hoop = null
  player.action = 'jump'
  player.struck = true
  hoop.toss({ x: goal.x + dx, y: slot ? slotHeight(slot.board, slot.slot) : 3.6, z: dz },
    0.6 + 0.07 * player.distance(goal), Math.hypot(dx, dz) < 0.3 ? slot : null)
  match.cue('toss', player, Math.abs(late) < player.knack ? 1 : 0)
}

// Catches the highest rim a jumping player can get to, as soon as their hands reach it.
export function grab(match: Match, player: Player) {
  const hands = player.traits.height * 1.27 + stretch
  const top = player.y + Math.max(0, player.vy) ** 2 / (2 * gravity) + hands
  const inReach = match.hoops.filter(hoop => hoop.perch && player.distance(hoop) < 1.4 && hoop.y <= top)
  const hoop = inReach.sort((a, b) => b.y - a.y)[0]
  if (!hoop || player.y + hands < hoop.y) return

  player.begin('grab')
  player.grip = hoop
  player.vx = player.vy = player.vz = 0
  match.cue('grab', player)
}

// Hangs from a rim while the button is held, wearing it loose. Jump climbs to the
// next hoop up, which is the only way to the top board.
export function dangle(match: Match, player: Player, input: Input, climb: boolean, dt: number) {
  const hoop = player.grip
  if (!hoop?.perch || (!input.pass && player.t > 0.2)) {
    player.begin('jump')
    player.struck = true
    return
  }

  const { side } = hoop.perch
  const above = match.stack(side).find(next => next.y > hoop.y)
  if (climb && above && player.t > 0.25) {
    player.grip = above
    player.t = 0
  }

  const end = Math.sign(hoop.x)
  const feet = feetFor(player, player.grip!.y)
  const reach = 5 * dt
  player.y += Math.min(reach, Math.max(-reach, feet - player.y))
  player.x += (hoop.x - end * 0.5 - player.x) * Math.min(1, 14 * dt)
  player.z += -player.z * Math.min(1, 14 * dt)
  player.facing = end * Math.PI / 2
  if (Math.abs(feet - player.y) > 0.05) return

  strain(match, player.grip!, dt / pull * (0.75 + 0.09 * player.traits.power) * (player.wears('wrench') ? 2 : 1))
  if (player.grip!.wear < 1) return
  const freed = player.grip!
  player.begin('jump')
  player.struck = true
  match.cue('loose', freed)
  carry(match, player, freed)
}

// Moves every hoop that is not hanging, and hooks on the throws that arrive.
export function moveHoops(match: Match, dt: number) {
  for (const hoop of match.hoops) {
    if (hoop.perch) continue
    if (hoop.carrier) {
      Object.assign(hoop, hoop.carrier.carryHoop())
      continue
    }

    const { target } = hoop
    const event = hoop.fly(dt)
    if (event === 'floor') match.cue('clank', hoop, 1)
    if (event !== 'arrived') continue

    if (target) {
      const stolen = hoop.from !== target.side
      hoop.hang(target)
      match.cue(stolen ? 'stolen' : 'hung', hoop, target.side, match.stack(target.side).length, 1, hoop.last)
    } else {
      hoop.target = null
      hoop.vx *= -0.35
      hoop.vz *= 0.5
      match.cue('clank', hoop, 2)
    }
  }
}
