import { ballRadius, type Leg, type Point } from './ball.ts'
import { board, heading, hoopX } from './court.ts'
import type { Match } from './match.ts'
import { hoopOf, plan } from './moves.ts'
import type { Player } from './player.ts'
import type { SkillId } from './roster.ts'
import { dunkHoop, valueFrom } from './shooting.ts'

// Lets go of the ball as a skill shot, and returns where it should cross the top hoop. The
// run-up has paid for the aim already, so a skill goes in from anywhere unless something
// gets in its way. `stray` is how far off it may be, in metres.
function fling(match: Match, player: Player, stray = 0.03): Point {
  const { ball, random } = match
  const hoop = hoopOf(player)
  const target = { x: hoop.x + random.normal() * stray, y: match.aim(player.side, true), z: random.normal() * stray }

  player.facing = player.bearing(hoop)
  match.drop(player)
  match.shot = { by: player, value: valueFrom(player), late: 0, skill: player.traits.skill, bonus: match.venue.bonus(player) }
  // Throw from the waist even if the dribble was low.
  ball.y = Math.max(ball.y, player.traits.height * 0.45)
  return target
}

const range = (player: Player) => player.distance(hoopOf(player))

// The last stretch of a skill shot: one arc, down into the hoop. Where that cannot work, it
// goes by way of a spot in front of the rim first, which nothing keeps it from reaching.
// `below` is for a ball that starts out behind the backboard or under the hoops.
export function finish(match: Match, player: Player, target: Point, seconds: number, below = false): Leg[] {
  // All the hoops at one end hang above each other, so with one further up shut, the ball
  // has to come in underneath it, and flatter the closer that one hangs.
  const shut = match.stack(player.side).find(hoop => hoop.shut && hoop.y > target.y)
  if (!shut && !below) return [{ to: target, seconds }]

  const end = heading(player.side)
  const away = Math.atan2(player.z, Math.max(0.5, hoopX - end * player.x))
  const [out, up, drop] = !shut ? [0.5, 0.9, 0.5] : shut.y - target.y > 0.9 ? [0.8, 0.75, 0.36] : [0.85, 0.47, 0.3]
  const gate = { x: target.x - end * Math.cos(away) * out, y: target.y + up, z: target.z + Math.sin(away) * out }
  return [{ to: gate, seconds: Math.max(0.3, seconds - drop) }, { to: target, seconds: drop }]
}

function charge(_match: Match, player: Player) {
  player.begin('charge')
  player.facing = player.bearing(hoopOf(player))
}

// Every skill, fired at the end of a run-up. They always go for the top hoop.
const uses: Record<SkillId, (match: Match, player: Player) => void> = {
  // Down to the floor half way there, then up and over the rim.
  skip(match, player) {
    const target = fling(match, player)
    const { ball } = match
    const hoop = hoopOf(player)
    const middle = { x: (ball.x + hoop.x) / 2, y: ballRadius, z: (ball.z + hoop.z) / 2 }
    ball.follow([
      { to: middle, seconds: Math.max(0.2, range(player) / 24), touch: 'skim' },
      // A high second arc, because a flat one clips the front of the rim.
      ...finish(match, player, target, 1.24 + 0.03 * range(player), Math.abs(middle.x) > hoopX),
    ], 'shot')
    player.begin('pass')
    match.cue('pass', player)
  },

  cannonball(match, player) {
    player.begin('dunk')
    player.leap = plan(player, match.stack(player.side).at(-1)!, true)
    match.cue('leap', player, 1)
  },

  // Two seconds of hang time, so it comes down almost straight and has more rim to aim at.
  cloudburst(match, player) {
    const target = fling(match, player)
    match.ball.follow(finish(match, player, target, 2.1 + 0.02 * range(player)), 'shot')
    player.jump('jump')
    player.struck = true
  },

  undertow: charge,
  express: charge,
  spincycle: charge,

  // Goes up with the ball as if the drain had thrown them. Pressing shoot up there slams it.
  updraft(match, player) {
    const way = player.bearing(hoopOf(player))
    player.blast(12.6)
    player.vx = Math.sin(way) * player.walkSpeed
    player.vz = Math.cos(way) * player.walkSpeed
    match.cue('launch', player)
  },

  // Flat and fast off the board, and too hot for anyone else to hold.
  rivet(match, player) {
    const target = fling(match, player)
    const end = heading(player.side)
    const seconds = Math.max(0.16, range(player) / 17)
    const [gate, drop] = finish(match, player, target, 0.46)
    match.ball.follow(drop ? [{ ...gate!, seconds, glide: true }, drop] : [
      { to: { x: end * (board.x - ballRadius), y: target.y + 0.62, z: target.z * 0.5 }, seconds, glide: true, touch: 'board' }, gate!,
    ], 'shot')
    match.hot = match.time + 3
    player.begin('pass')
    match.cue('pass', player)
  },

  // Along the floor, up the ladder and over the top.
  creeper(match, player) {
    const target = fling(match, player)
    const end = heading(player.side)
    const { ball } = match
    const way = player.bearing(hoopOf(player))
    const down = { x: ball.x + Math.sin(way) * 0.7, y: ballRadius, z: ball.z + Math.cos(way) * 0.7 }
    const foot = { x: end * (board.x - ballRadius), y: ballRadius, z: 0 }
    ball.follow([
      { to: down, seconds: 0.2, touch: 'skim' },
      { to: foot, seconds: Math.max(0.2, Math.hypot(foot.x - down.x, foot.z - down.z) / 8.5), glide: true },
      { to: { ...foot, y: target.y + 0.55 }, seconds: 0.75, glide: true },
      ...finish(match, player, target, 0.44),
    ], 'shot')
    player.begin('pass')
    match.cue('pass', player)
  },

  // Everyone on the other side who is close enough sneezes helplessly.
  pollen(match, player) {
    for (const rival of match.rivals(player)) {
      if (rival.distance(player) > 5 || !rival.standing) continue
      rival.begin('stagger')
      rival.t = -1.3
      match.cue('sneeze', rival)
    }
    player.begin('pass')
  },

  // Out of sight for a while, then straight down the middle.
  overdue(match, player) {
    const target = fling(match, player)
    const { ball } = match
    ball.follow([
      { to: { x: ball.x, y: 13, z: ball.z }, seconds: 0.7, glide: true },
      { to: { x: target.x, y: 13, z: target.z }, seconds: 1.9, glide: true },
      ...finish(match, player, target, 1.15),
    ], 'shot')
    player.jump('jump')
    player.struck = true
  },

  // Walks up to the top hoop on steps only this player can see.
  topshelf(match, player) {
    player.begin('dunk')
    player.leap = { ...plan(player, match.stack(player.side).at(-1)!, false), stairs: true, seconds: 0.85 + 0.09 * range(player) }
    match.cue('leap', player)
  },

  // Not much of an aim to begin with, but a miss comes back for another bow, which goes in.
  encore(match, player) {
    const target = fling(match, player, 0.2)
    match.ball.follow(finish(match, player, target, 1.05 + 0.06 * range(player)), 'shot')
    match.encores = 1
    player.jump('jump')
    player.struck = true
  },

  // A bag on its way down to where each rival is standing now.
  sandbag(match, player) {
    for (const { x, z } of match.rivals(player)) match.bags.push({ x, z, left: 0.65, by: player })
    player.begin('pass')
  },

  // The other side moves at half speed for a while.
  halftime(match, player) {
    match.drag = { side: player.side === 0 ? 1 : 0, until: match.time + 3 }
    player.begin('pass')
  },

  // Struck off the floor like a bell: the ring floors everyone near, and the ball loops into the top hoop.
  bigbell(match, player) {
    const target = fling(match, player)
    const { ball } = match
    ball.follow([
      { to: { x: ball.x, y: ballRadius, z: ball.z }, seconds: 0.12, glide: true, touch: 'skim' },
      ...finish(match, player, target, 1.75 + 0.03 * range(player)),
    ], 'shot')
    player.begin('pass')
    match.cue('toll', player)
    for (const rival of match.rivals(player)) {
      if (rival.standing && rival.y < 0.25 && !rival.shield && rival.distance(player) < 3.3) match.floor(rival, player.bearing(rival), 4.5)
    }
  },
}

export function useSkill(match: Match, player: Player) {
  player.runUp = 0
  match.cue('skill', player)
  uses[player.traits.skill](match, player)
}

// Metres per second and the longest a charge can last. An Undertow is slow enough to
// see coming and step around.
const rushes = {
  undertow: { speed: 7.6, seconds: 1.4 },
  express: { speed: 8.6, seconds: 1.5 },
  spincycle: { speed: 3.6, seconds: 0.95 },
}

// Moves a charge one step on. It cannot turn.
export function rush(match: Match, player: Player, dt: number) {
  const { skill } = player.traits
  const { speed, seconds } = rushes[skill as keyof typeof rushes]
  const whirling = skill === 'spincycle'
  // A whirl stays in front of the hoops. From right under them the ball could only go up
  // into the rims.
  const pace = whirling && range(player) < 1.9 ? 0 : speed
  player.vx = Math.sin(player.facing) * pace
  player.vz = Math.cos(player.facing) * pace
  player.x += player.vx * dt
  player.z += player.vz * dt

  for (const rival of match.rivals(player)) {
    if (!rival.standing || rival.shield > 0 || rival.y > 0.6) continue
    const off = player.offAxis(rival)
    if (player.distance(rival) > (whirling ? 1 : 0.8) || (!whirling && Math.abs(off) > 0.8)) continue

    // Swept off their feet to whichever side they were already on, or carried straight on by an Express.
    const angle = whirling ? player.bearing(rival) : player.facing + (off < 0 ? -1 : 1) * (skill === 'express' ? 0.35 : 0.8)
    match.floor(rival, angle, skill === 'express' ? 8 : 6)
  }

  if (whirling) {
    if (player.t < seconds) return
    // The spin lets the ball go at the end.
    const target = fling(match, player)
    match.ball.follow(finish(match, player, target, 1.1 + 0.05 * range(player)), 'shot')
    player.begin('pass')
    match.cue('pass', player)
    return
  }

  const hoop = dunkHoop(match, player)
  if (hoop && range(player) < 1.6) {
    player.begin('dunk')
    player.leap = plan(player, hoop, false)
    match.cue('leap', player)
  } else if (player.t > seconds || Math.abs(player.x) > hoopX + 1) player.begin('free')
}
