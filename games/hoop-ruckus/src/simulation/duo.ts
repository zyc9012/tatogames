import { heading, hoopX, other } from './court.ts'
import type { Match, Press } from './match.ts'
import { hoopOf, plan } from './moves.ts'
import { idle, type Input, type Player } from './player.ts'

// Metres within which two teammates can team up.
const near = 1.2
// Height of a pair of shoulders, as a share of the player's height.
const shoulders = 0.8
// Metres from the hoops at which someone on top can drop the ball straight in, and the
// furthest anybody can be flung.
const within = 2
export const throwRange = 9

const spare = (player: Player) => player.action === 'free' && player.y === 0 &&
  !player.hoop && !player.prop && !player.ring && !player.ride && !player.above && !player.below

export function canTeamUp(match: Match, player: Player) {
  const mate = match.mate(player)
  return spare(player) && spare(mate) && player.distance(mate) < near
}

// The stronger of two teammates goes underneath, or the taller if they are equally strong.
function underneath(a: Player, b: Player) {
  const edge = a.traits.power - b.traits.power || a.traits.height - b.traits.height
  return edge > 0 ? a : b
}

export function teamUp(match: Match, player: Player) {
  const mate = match.mate(player)
  const bottom = underneath(player, mate)
  const top = bottom === player ? mate : player
  top.begin('aloft')
  top.below = bottom
  bottom.above = top
  bottom.steer = { x: 0, z: 0 }
  follow(top)

  // Whoever is on top looks after the ball.
  if (match.holder === bottom) match.holder = match.last = top
  match.cue('teamup', top)
}

// Keeps someone on top where the shoulders are.
export function follow(top: Player) {
  const bottom = top.below!
  Object.assign(top, {
    x: bottom.x, y: bottom.y + bottom.traits.height * shoulders, z: bottom.z,
    vx: bottom.vx, vy: 0, vz: bottom.vz, facing: bottom.facing,
  })
}

// Runs one half of a team-up, and returns where the legs should go. One of the two is in
// charge of both: the person if there is one, and otherwise whoever is on top. Two people
// share it out: the one underneath walks, and either can press a button.
export function share(match: Match, player: Player, input: Input, pressed: Press): Input {
  const top = player.below ? player : player.above!
  const bottom = top.below!
  const lead = match.plays(bottom) ? bottom : top
  if (player === lead) bottom.steer = { x: input.x, z: input.z }
  if (player === lead || match.plays(player)) command(match, top, input, pressed)
  return { ...idle, ...bottom.steer }
}

function command(match: Match, top: Player, input: Input, pressed: Press) {
  if (pressed.pass) {
    // Hops down beside the other one.
    const { x, z } = input.x || input.z ? input : { x: Math.sin(top.facing), z: Math.cos(top.facing) }
    top.jump('jump')
    Object.assign(top, { vx: x * 2.6, vy: 2.5, vz: z * 2.6 })
    match.cue('hop', top)
  } else if (pressed.shove) fling(match, top)
  else if (pressed.shoot) {
    const hoop = match.stack(top.side).at(-1)
    if (match.holder === top && hoop && top.distance(hoopOf(top)) < within) {
      top.begin('dunk')
      top.leap = plan(top, hoop, false)
      match.cue('leap', top)
      return
    }
    top.jump(match.holder === top ? 'shoot' : 'jump')
    match.cue('jump', top)
  }
}

// What a throw from the shoulders would aim at: the top hoop to dunk on with the ball,
// and the top one on the other ladder to pull at without it.
export function flingTarget(match: Match, top: Player) {
  const holding = match.holder === top
  const side = holding ? top.side : other(top.side)
  const hoop = match.stack(side).at(-1)
  return hoop && top.distance({ x: heading(side) * hoopX, z: 0 }) < throwRange ? hoop : null
}

function fling(match: Match, top: Player) {
  const bottom = top.below!
  const hoop = flingTarget(match, top)
  const holding = match.holder === top
  bottom.begin('pass')
  match.cue('fling', top)

  if (!hoop) {
    // Nothing to aim at, so straight ahead and high.
    top.blast(9.5)
    top.vx = Math.sin(bottom.facing) * 6
    top.vz = Math.cos(bottom.facing) * 6
    return
  }

  top.begin('dunk')
  const range = top.distance(hoop)
  top.leap = {
    ...plan(top, hoop, false), flung: true, seconds: 0.62 + 0.06 * range,
    // Without the ball this ends hanging from the rim, just in front of it.
    ...(holding ? {} : { steal: true, to: { x: hoop.x - Math.sign(hoop.x) * 0.5, z: 0 } }),
  }
  if (holding) match.credit(bottom, top)
}
