import { ballGravity, type Point } from './ball.ts'
import { heading, hoopDistance, hoopX, shotValue } from './court.ts'
import { emptyHands } from './handling.ts'
import { slotHeight, type Hoop } from './hoops.ts'
import type { Match } from './match.ts'
import type { Input, Leap, Player } from './player.ts'
import { dunkHoop, dunkRange, feetFor, spread } from './shooting.ts'

// The share of an alley-oop leap at which the ball reaches the player's hands.
const meet = 0.7

const between = (a: number, b: number, share: number) => a + (b - a) * share

// The spot on the floor under the hoops a player shoots at.
export const hoopOf = (player: Player) => ({ x: heading(player.side) * hoopX, z: 0 })

export function spin(match: Match, player: Player, input: Input) {
  const push = Math.hypot(input.x, input.z)
  if (push > 0.1) {
    player.vx = input.x / push * player.topSpeed
    player.vz = input.z / push * player.topSpeed
  }

  player.cooldown = 1
  player.begin('spin')
  match.cue('spin', player)
}

// A kick of speed for someone on a trolley.
export function boost(match: Match, player: Player) {
  player.vx = Math.sin(player.facing) * 11.5
  player.vz = Math.cos(player.facing) * 11.5
  player.cooldown = 1.6
  match.cue('boost', player)
}

export function pass(match: Match, player: Player) {
  const mate = match.mate(player)
  const { ball } = match

  // An open teammate near the rim gets a lob to finish in the air.
  const range = hoopDistance(mate.side, mate.x, mate.z)
  const space = Math.min(...match.rivals(mate).map(rival => rival.standing ? rival.distance(mate) : 9))
  const hoop = dunkHoop(match, mate)
  const oop = mate.action === 'free' && range < 3.3 && space > 1.05 &&
    hoopDistance(player.side, player.x, player.z) > 2.8

  // Nobody can catch with their hands full.
  emptyHands(mate)
  match.drop(player)

  if (hoop && oop) {
    const leap = plan(mate, hoop, false)
    leap.oop = true
    const flight = 0.84
    const at = leapAt(mate, leap, meet)

    ball.launch({ x: at.x, y: at.y + mate.traits.height * 1.15, z: at.z }, flight, 'pass')
    match.oop = { player: mate, hoop, at: match.time + flight - meet * leap.seconds }
    match.cue('lob', player)
  } else {
    // Lead a moving teammate, and arc over anyone standing in the lane.
    const distance = Math.hypot(mate.x - ball.x, mate.z - ball.z)
    const blocked = match.lane(player, mate) < 0.75 && distance > 2.4
    const seconds = Math.max(0.16, distance / (blocked ? 8.2 : 13.5) + (blocked ? 0.22 : 0))

    ball.launch({
      x: mate.x + mate.vx * seconds * 0.8,
      y: mate.y + mate.traits.height * 0.66,
      z: mate.z + mate.vz * seconds * 0.8,
    }, seconds, 'pass')
    match.cue(blocked ? 'lob' : 'pass', player)
  }

  player.facing = player.bearing(mate)
  if (player.y === 0) player.begin('pass')
  match.called = -Infinity
}

export function shoot(match: Match, player: Player) {
  const hoop = dunkHoop(match, player)
  if (!hoop || player.distance(hoopOf(player)) >= dunkRange(player)) {
    if (match.spring(player)) return
    player.jump('shoot')
    match.cue('jump', player)
    return
  }

  player.begin('dunk')
  player.leap = plan(player, hoop, false)
  match.cue('leap', player)
}

// The hoop a second jump would let someone holding the ball dunk on, if they are close enough.
export function stepUp(match: Match, player: Player) {
  if (player.leapt || player.distance(hoopOf(player)) > 2.9) return null
  return match.stack(player.side).filter(hoop => feetFor(player, slotHeight(hoop.perch!.board, 0)) <= player.secondLift).at(-1) ?? null
}

// Jumps again in mid-air. Near the hoops and with the ball, that becomes a dunk.
export function jumpAgain(match: Match, player: Player, input: Input) {
  if (player.leapt) return
  const hoop = match.holder === player ? stepUp(match, player) : null
  if (hoop) {
    player.leapt = true
    player.begin('dunk')
    player.leap = plan(player, hoop, false)
    match.cue('hop', player)
    return
  }
  player.jumpAgain(player.action === 'shoot' ? 'shoot' : 'jump', input)
  match.cue('hop', player)
}

// Shoots in mid-air. From the top of the jet that means a dunk on the highest hoop.
export function airShot(match: Match, player: Player) {
  const hoop = match.stack(player.side).at(-1)
  if (!player.soaring || !hoop || player.distance(hoopOf(player)) > 10) {
    release(match, player)
    return
  }

  player.begin('dunk')
  player.leap = plan(player, hoop, false)
  match.cue('leap', player, 1)
}

export function release(match: Match, player: Player) {
  const { ball, random } = match
  const hoop = hoopOf(player)
  const range = player.distance(hoop)
  const late = player.t - player.peak
  const target = match.target(player.side, player.high)
  const sigma = spread(match, player, late, target)

  match.drop(player)
  match.shot = { by: player, value: shotValue(player.side, player.x, player.z), late, skill: null, bonus: match.venue.bonus(player) }

  const y = match.aim(player.side, player.high)
  let seconds = 0.76 + 0.08 * range
  const above = target && match.stack(player.side).find(next => next.y > y)
  if (above) {
    // Come in flat enough to slip under the next hoop up. `steep` is metres of drop per metre forward.
    const steep = Math.max(0.75, (above.y - y - 0.2) * 1.6)
    seconds = Math.min(seconds, Math.sqrt(Math.max(0.15, 2 * (steep * range + y - ball.y) / ballGravity)))
  }

  ball.launch({ x: hoop.x + random.normal() * sigma, y, z: random.normal() * sigma }, seconds, 'shot')

  // Following through keeps the jump going without the ball.
  player.action = 'jump'
  player.struck = true
  match.cue('shoot', player, Math.abs(late) < 0.04 ? 1 : 0)
}

// Lays out the flight to a spot just in front of the rim, on the player's own side of it.
export function plan(player: Player, hoop: Hoop, cannonball: boolean): Leap {
  const goal = hoopOf(player)
  const side = heading(player.side)
  const angle = Math.atan2(player.z - goal.z, Math.max(0.35, side * (goal.x - player.x)))
  const range = player.distance(goal)

  return {
    from: { x: player.x, y: player.y, z: player.z },
    to: { x: goal.x - side * Math.cos(angle) * 0.62, z: Math.sin(angle) * 0.62 },
    seconds: cannonball ? 0.86 + 0.05 * range : 0.44 + 0.07 * range,
    hoop,
    cannonball,
    stairs: false,
    oop: false,
  }
}

// The player's feet part of the way through a leap, where 1 is the slam.
export function leapAt(player: Player, leap: Leap, share: number): Point {
  const feet = feetFor(player, leap.hoop.y)
  const arc = leap.stairs ? 0 : leap.cannonball ? 5.4 : leap.flung ? 3.2 : 1.5
  return {
    x: between(leap.from.x, leap.to.x, share),
    y: between(leap.from.y, feet, share) + arc * share * (1 - share),
    z: between(leap.from.z, leap.to.z, share),
  }
}
