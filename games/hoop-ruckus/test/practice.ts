import type { Hoop } from '../src/simulation/hoops.ts'
import { Match, step, type CueType, type Setup } from '../src/simulation/match.ts'
import { idle, type Input, type Player } from '../src/simulation/player.ts'

export const shoot: Input = { ...idle, shoot: true }
export const shove: Input = { ...idle, shove: true }

// A one-half match past the tip-off, with everyone but the person's player out of the way.
// Unless asked for the full stacks, each end keeps only its lowest hoop, so a basket counts once.
export function practice(setup: Setup = {}, index: 0 | 1 = 0, stacked = false) {
  const match = new Match({ seed: 7, halves: 1, props: false, pick: index, ...setup })
  match.advance(3 + step)

  if (!stacked) (match.hoops as Hoop[]).splice(0, 6, ...match.hoops.filter(hoop => !hoop.perch!.board))

  const me = match.players[index]!
  for (const player of match.players) {
    if (player !== me) sideline(player)
  }
  give(match, me, 0, 0)
  return { match, me, rival: match.players[2]! }
}

export function sideline(player: Player) {
  player.begin('down')
  player.t = -1e6
  Object.assign(player, { x: -9, y: 0, z: player.index * 1.2 - 2, vx: 0, vy: 0, vz: 0 })
}

export function place(player: Player, x: number, z: number, facing = Math.PI / 2) {
  player.begin('free')
  Object.assign(player, { x, y: 0, z, vx: 0, vy: 0, vz: 0, facing, cooldown: 0, running: false, runUp: 0 })
}

export function give(match: Match, player: Player, x: number, z: number) {
  place(player, x, z)
  match.holder = match.last = player
  Object.assign(match.ball, player.carry())
  match.claim = null
  match.drain()
}

export const types = (match: Match) => match.drain().map(cue => cue.type)
export const saw = (match: Match, type: CueType) => types(match).includes(type)
