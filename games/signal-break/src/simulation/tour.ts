import type { Navigation } from '../ai/navigation.ts'
import type { Level } from '../maps/level.ts'
import type { Point } from '../maps/geometry.ts'
import { fly } from './ballistics.ts'
import { floorAt, trace } from './collision.ts'
import { opposite, teamSize, type Fighter, type Team } from './fighter.ts'
import { ak47 } from './firearm.ts'
import { supply } from './grenades.ts'
import { Match } from './match.ts'
import { Round, type Command } from './round.ts'

// Seconds until a target that went down stands again.
const revival = 2
// How far away the player can put one, in metres, and how near.
const arm = 80
const elbowRoom = 1.2
const chest = 1.2, shin = .3

// How much of a bullet arrives at that height of someone who stands there.
function share({ solids }: Level, shooter: Fighter, at: Point, height: number) {
  const { eye } = shooter.body
  const x = at.x - eye.x, y = at.y + height - eye.y, z = at.z - eye.z, distance = Math.hypot(x, y, z)
  return fly(solids, [], shooter, eye, { x: x / distance, y: y / distance, z: z / distance }, ak47.bullet, distance).share
}

// Places in front of the player to try a gun on: near, further away, as far as
// one can see, and behind something that a rifle gets through.
function rangeOf(level: Level, map: Navigation, shooter: Fighter) {
  const { eye, yaw, position } = shooter.body
  const open: { at: Point, range: number, angle: number }[] = [], half: typeof open = [], covered: typeof open = []
  for (let range = 6; range <= 60; range += 1.5) {
    for (let step = 0; step <= 36; step++) {
      const angle = Math.ceil(step / 2) * (step % 2 ? 1 : -1) * Math.PI / 60
      const x = eye.x + range * Math.sin(yaw + angle), z = eye.z - range * Math.cos(yaw + angle)
      const at = { x, y: floorAt(level.solids, { x, y: position.y + 1.3, z }, 0), z }
      if (!map.canStand(at)) continue
      const left = share(level, shooter, at, chest)
      if (left === 1) (share(level, shooter, at, shin) === 1 ? open : half).push({ at, range, angle })
      else if (left > .4 && range < 30) covered.push({ at, range, angle })
    }
  }

  const places: typeof open = []
  // Nobody stands in front of anybody else.
  const pick = (from: typeof open, wanted: number) => {
    const free = from.filter(({ range, angle }) => places.every(other => Math.abs(angle - other.angle) > .7 / Math.min(range, other.range)))
    const best = free.sort((a, b) => Math.abs(a.range - wanted) + 6 * Math.abs(a.angle) - Math.abs(b.range - wanted) - 6 * Math.abs(b.angle))[0]
    if (best) places.push(best)
  }
  pick(covered, 12)
  for (const from of [open, half]) for (const wanted of [9, 16, 60, 25, 12]) if (places.length < teamSize) pick(from, wanted)
  return places.map(({ at }) => at)
}

// A walk through a map without opponents or a clock, to look around and to try
// the guns. A few targets stand about, which can be put anywhere.
export class Tour extends Match {
  private readonly level: Level
  private readonly map: Navigation
  private next = 0
  private pressed = false

  constructor(level: Level, map: Navigation, side: Team) {
    const start = level.spawns[side]
    super(side, () => {
      const spots = rangeOf(level, map, new Round(level.solids, [], start, side).human)
      const round = new Round(level.solids, spots.map((at, slot) => ({
        ...at, team: opposite(side), slot, still: true, assignment: { map, posts: [at], first: 0 },
      })), start, side)
      round.human.visitor = true
      return round
    }, 1)
    this.level = level
    this.map = map
    this.phase = 'live'
    for (const bot of this.round.bots) this.turn(bot.slot, bot.position)
    this.refill()
  }

  override get buying() { return true }

  // Every other one wears armor.
  private turn(slot: number, at: Point) {
    const bot = this.round.bots[slot]!, { position } = this.round.player
    bot.walker.place(at, Math.atan2(position.x - at.x, position.z - at.z))
    bot.restore(slot % 2 ? 'helmet' : 'none')
  }

  private refill() {
    Object.assign(this.round.inventory.counts, supply)
  }

  // Whichever target has stood in its place for the longest comes to where the
  // player looks, or in front of the wall there.
  private put() {
    const { player, bots } = this.round, { eye, yaw, pitch } = player
    const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) }
    const reach = trace(this.level.solids, eye, dir, 0, arm)?.distance ?? arm
    for (let back = .45; back < 2; back += .3) {
      const along = reach - back, x = eye.x + dir.x * along, z = eye.z + dir.z * along
      const spot = this.map.footing({ x, y: floorAt(this.level.solids, { x, y: eye.y + dir.y * along, z }, .1), z })
      if (!spot || Math.hypot(spot.x - eye.x, spot.z - eye.z) < elbowRoom) continue
      this.turn(this.next, spot)
      this.next = (this.next + 1) % bots.length
      return
    }
  }

  override step(input: Command) {
    const { round } = this, { inventory, human } = round
    const { grenade } = inventory
    if (input.use && !this.pressed && round.bots.length) this.put()
    this.pressed = !!input.use
    const shot = round.step(input)

    // Whatever was thrown is there again, and the same kind comes back to the hand.
    this.refill()
    if (grenade && round.grenadeEvents.some(event => event.type === 'throw' && event.grenade.thrower === human)) inventory.equip(grenade)
    if (round.drops.length > 8) round.drops.shift()
    for (const bot of round.bots) {
      if (!bot.health && round.time - bot.lastHit > revival) bot.restore(bot.slot % 2 ? 'helmet' : 'none')
    }
    return shot
  }
}
