import { ballRadius } from './ball.ts'
import { shotValue } from './court.ts'
import type { Match } from './match.ts'
import { hoopOf, plan } from './moves.ts'
import type { Player } from './player.ts'
import { dunkHoop, skillSpread } from './shooting.ts'

// Metres per second. Slow enough to see coming and step around.
const surge = 7.6

// Fires the player's own skill at the end of a run-up. Skills always go for the top hoop.
export function useSkill(match: Match, player: Player) {
  const { skill } = player.traits
  const hoop = hoopOf(player)
  player.runUp = 0
  match.cue('skill', player)

  if (skill === 'cannonball') {
    player.begin('dunk')
    player.leap = plan(player, match.stack(player.side).at(-1)!, true)
    match.cue('leap', player, 1)
    return
  }
  if (skill === 'undertow') {
    player.begin('charge')
    player.facing = player.bearing(hoop)
    return
  }

  const { ball, random } = match
  const value = shotValue(player.side, player.x, player.z)
  const range = player.distance(hoop)
  // Falling almost straight down leaves a Cloudburst more of the rim to aim at.
  const sigma = skillSpread(player, match.target(player.side, true)) * (skill === 'cloudburst' ? 0.8 : 1)
  const target = { x: hoop.x + random.normal() * sigma, y: match.aim(player.side, true), z: random.normal() * sigma }

  match.drop(player)
  match.shot = { by: player, value, late: 0, skill }
  // Throw from the waist even if the dribble was low.
  ball.y = Math.max(ball.y, player.traits.height * 0.45)
  if (skill === 'cloudburst') {
    // Two seconds of hang time, so it comes down almost straight.
    ball.launch(target, 2.1 + 0.02 * range, 'shot')
    player.jump('jump')
    player.struck = true
    return
  }

  // Skipping Stone: down to the floor half way there, then up and over the rim.
  const middle = { x: (ball.x + hoop.x) / 2, y: ballRadius, z: (ball.z + hoop.z) / 2 }
  ball.launch(middle, Math.max(0.2, range / 24), 'shot')
  // A high second arc, because a flat one clips the front of the rim.
  ball.hop = { from: middle, to: target, seconds: 1.24 + 0.03 * range }
  player.begin('pass')
  match.cue('pass', player)
}

// Moves a charge one step on. It cannot turn, and ends in a dunk at the rim.
export function charge(match: Match, player: Player, dt: number) {
  player.vx = Math.sin(player.facing) * surge
  player.vz = Math.cos(player.facing) * surge
  player.x += player.vx * dt
  player.z += player.vz * dt

  for (const rival of match.rivals(player)) {
    if (!rival.standing || rival.shield > 0 || rival.y > 0.6) continue
    const off = player.offAxis(rival)
    if (player.distance(rival) > 0.8 || Math.abs(off) > 0.8) continue

    // Swept off their feet, to whichever side they were already on.
    const angle = player.facing + (off < 0 ? -0.8 : 0.8)
    match.floor(rival, angle, 6)
  }

  const hoop = dunkHoop(match, player)
  if (hoop && player.distance(hoopOf(player)) < 1.6) {
    player.begin('dunk')
    player.leap = plan(player, hoop, false)
    match.cue('leap', player)
  } else if (player.t > 1.4) player.begin('free')
}
