import type { Point, Solid } from '../maps/geometry.ts'
import { clamp } from '../simulation/collision.ts'
import { Bot, type Fighter } from '../simulation/fighter.ts'
import { blastPower, flashDuration, fuseTime, Grenade, smokeDuration, type GrenadeKind, type Toss } from '../simulation/grenades.ts'
import type { WeaponInput } from '../simulation/inventory.ts'
import { tick } from '../simulation/player.ts'
import { separation } from './navigation.ts'
import { clearSight } from './perception.ts'
import type { Post } from './tactics.ts'
import { rifleHeight, type Order } from './walker.ts'

interface Contact {
  slot: number
  spot: Point
  time: number
}

interface Plan extends Toss {
  bot: Bot
  target: Point
  contact: number | undefined
  look: Point
  yaw: number
  pitch: number
  start: number
}

const idle = { fire: false, aim: false, reload: false }
const stop = { x: 0, y: 0, z: 0 }

// Starting guesses from the game's three throw strengths. Only a replay
// of the actual flight through the level can approve the landing.
function aim(bot: Bot, target: Point, kind: GrenadeKind, time: number, contact?: number): Plan | undefined {
  const p = bot.position
  const dx = target.x - p.x, dz = target.z - p.z
  const range = Math.hypot(dx, dz)
  if (range < (kind === 'flash' ? 13 : 8) || range > 27 || Math.abs(target.y - p.y) > 3.8) return
  const strength = range > (kind === 'smoke' ? 22 : 16) ? 'overhand' : 'mixed'
  const full = strength === 'overhand'
  let elevation: number
  if (kind === 'flash') elevation = full ? .3 : .59
  else if (kind === 'smoke') elevation = full ? (range - 25) * .023 : (range - 15) * .06
  else elevation = full ? (range - 21) * .031 - .055 : (range - 13) * .058 - .085

  const yaw = Math.atan2(dx, -dz)
  const pitch = clamp(elevation + Math.atan2(target.y - p.y, range), -.6, .7)
  const look = { x: dx, y: range * Math.tan(pitch), z: dz }
  return { bot, kind, strength, target, contact, look, yaw, pitch, start: time }
}

export class Utility {
  private readonly squad: readonly Fighter[]
  private readonly world: readonly Solid[]
  private plan: Plan | undefined
  private next = 0
  private screenUntil = 0
  private avert: { bot: Bot, look: Point, burst: number } | undefined

  constructor(squad: readonly Fighter[], world: readonly Solid[]) {
    this.squad = squad
    this.world = world
  }

  // Check twice: before drawing at the intended angle, then from the
  // stopped actor's actual pose just before the irreversible release.
  private useful(plan: Plan, preview: boolean) {
    const { bot, yaw, pitch, target, kind } = plan
    const pose = preview ? { yaw, pitch, velocity: stop } : undefined
    const trial = new Grenade(plan, bot, this.world, 0, pose)
    for (let time = tick; time <= 3.5; time += tick) {
      const event = trial.step(this.world, time)
      if (event === 'expired') return false
      if (event !== 'burst') continue
      const at = trial.position
      if (kind === 'he') {
        return blastPower(this.world, at, target) >= 55 &&
          !this.squad.some(f => f.health && separation(at, f.position) < 6.5)
      }
      if (kind === 'smoke') {
        return separation(at, target) < 3.4 && Math.abs(at.y - target.y) < 1.2 &&
          !this.squad.some(f => f.health && separation(at, f.position) < 2)
      }
      if (separation(at, target) > 8 || !clearSight(this.world, undefined, at, { ...target, y: target.y + 1.3 })) return false
      return !this.squad.some(f => f.health && (separation(at, f.position) < 10 ||
        (f !== bot && flashDuration(this.world, at, { eye: f.body.eye, yaw: f.yaw, pitch: f.pitch }) > 1.5)))
    }
    return false
  }

  choose(time: number, runner: Bot | undefined, contacts: Iterable<Contact>, approaches?: readonly Post[], retake?: Point) {
    if (this.plan && !this.plan.bot.health) this.plan = undefined
    if (this.plan || time < this.next || time < 5) return
    const recent = Array.from(contacts).filter(c => time - c.time < 1.25)
    const options: Plan[] = []
    for (const bot of this.squad) {
      if (!(bot instanceof Bot) || !bot.health || bot === runner || bot.walker.crossing || !bot.body.grounded ||
        bot.guard.state === 'blind' || bot.inventory.draw || bot.inventory.grenade || time - bot.lastHit < .6) continue
      const gun = bot.guard.gun
      if (!gun.ammo || gun.boltProgress(time) < 1 || time - gun.lastShot < .6) continue
      const { counts } = bot.inventory
      const offer = (kind: GrenadeKind, target: Point, slot?: number) => {
        if (!counts[kind] || (kind === 'smoke' && time < this.screenUntil)) return
        const plan = aim(bot, target, kind, time, slot)
        if (plan && clearSight(this.world, undefined, bot.body.eye, { ...target, y: target.y + 1 })) options.push(plan)
      }

      if (retake) offer('smoke', retake)
      for (const { spot, slot } of recent) {
        offer('he', spot, slot)
        offer('flash', spot, slot)
        // Screen the lane, not the exact position of an opponent.
        const p = bot.position
        offer('smoke', { x: p.x + .65 * (spot.x - p.x), y: p.y, z: p.z + .65 * (spot.z - p.z) }, slot)
      }
      const gate = approaches?.[bot.slot]
      if (gate && bot.walker.goal === gate.at && bot.guard.state === 'patrol') {
        const distance = separation(gate.at, bot.position)
        if (distance < 19) offer('smoke', gate.at)
        if (distance < 6) offer('flash', { ...gate.look, y: gate.look.y - 1.3 })
      }
    }

    // Bounded work per squad call, regardless of the number of contacts.
    const priority = (p: Plan) => p.target === retake ? 0 : p.kind === 'he' ? 1 : p.kind === 'flash' ? 2 : 3
    options.sort((a, b) => priority(a) - priority(b))
    for (const plan of options.slice(0, 2)) {
      if (!this.useful(plan, true)) continue
      this.plan = plan
      return
    }
  }

  forget(slot: number) {
    if (this.plan?.contact === slot && !this.plan.bot.inventory.release) this.plan = undefined
  }

  order(bot: Bot, time: number): Order | undefined {
    if (this.plan?.bot === bot) {
      // Aim at a fixed angle as the last step of momentum settles.
      const p = bot.position
      const { x, y, z } = this.plan.look
      return { hold: true, look: { x: p.x + x, y: p.y + rifleHeight(bot.crouch) + y, z: p.z + z }, reload: 0 }
    }
    const turn = this.avert
    if (turn?.bot === bot && time >= turn.burst - .75 && time <= turn.burst) {
      return { hold: true, look: turn.look, reload: bot.guard.order.reload }
    }
    return undefined
  }

  private command(bot: Bot, time: number, interrupt: boolean): WeaponInput {
    const { inventory } = bot
    if (inventory.release) return idle
    const plan = this.plan
    if (plan?.bot === bot) {
      const danger = bot.guard.sighting
      if (!interrupt && time >= bot.blindUntil && bot.lastHit < plan.start && time - plan.start < 1.5 &&
        (!danger || separation(danger.spot, bot.position) >= 8)) {
        if (!inventory.strength || time - plan.start < .625 || bot.body.speed > .05 ||
          Math.cos(bot.yaw - plan.yaw) < .99998 || Math.abs(bot.pitch - plan.pitch) > .006) {
          return { action: plan.kind, fire: true, aim: plan.strength === 'mixed', reload: false }
        }
        if (this.useful(plan, false)) return idle
      }
      this.plan = undefined
      this.next = time + 1
    }
    return inventory.grenade ? { ...idle, action: 'last' } : idle
  }

  step(bot: Bot, time: number, interrupt: boolean, working: boolean) {
    const toss = bot.inventory.stepGear(this.command(bot, time, interrupt), time, working)
    if (!toss) return
    this.plan = undefined
    this.next = time + 4
    if (toss.kind === 'smoke') this.screenUntil = time + smokeDuration
    if (toss.kind === 'flash') {
      const { x, y, z } = bot.position
      const look = { x: x - Math.sin(bot.yaw), y: y + 1, z: z + Math.cos(bot.yaw) }
      this.avert = { bot, look, burst: time + fuseTime }
    }
    return toss
  }
}
