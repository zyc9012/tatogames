import type { Point, Solid } from '../maps/geometry.ts'
import type { Site, Sites } from '../simulation/device.ts'
import { Bot, type Fighter } from '../simulation/fighter.ts'
import { separation } from './navigation.ts'
import { rifleHeight, type Order } from './walker.ts'

interface Report {
  caller: Fighter
  slot: number
  site: Site | undefined
  spot: Point
  look: Point
  time: number
}

interface Response {
  helper: Bot
  at: Point
  report: Report | undefined
  until: number
  arrived: boolean
}

export class Support {
  private readonly squad: readonly Fighter[]
  private readonly field: Sites
  private readonly world: readonly Solid[]
  private readonly reports = new Map<number, Report>()
  private response: Response | undefined
  readonly pressure = { a: 0, b: 0 }

  constructor(squad: readonly Fighter[], field: Sites, world: readonly Solid[]) {
    this.squad = squad
    this.field = field
    this.world = world
  }

  forget(slot: number) {
    this.reports.delete(slot)
    if (this.response?.report?.slot === slot) this.response = undefined
  }

  get contacts() { return this.reports.values() }

  private area(point: Point, range: number) {
    const a = separation(point, this.field.centres.a)
    const b = separation(point, this.field.centres.b)
    if (Math.min(a, b) < range) return this.field.storeys?.ward(point) ?? (a < b ? 'a' : 'b')
    return undefined
  }

  update(time: number, runner: Bot | undefined) {
    this.pressure.a = this.pressure.b = 0
    for (const caller of this.squad) {
      if (!caller.health && caller.team === 'defender' && time - caller.lastHit < 6) {
        // A lost sentry tells us which sector needs help, not where the
        // shooter is. Never turn a casualty into an aim or grenade target.
        const site = this.area(caller.position, 20)
        if (site) this.pressure[site]++
      }
      if (!(caller instanceof Bot) || !caller.health) continue
      const contact = caller.guard.sighting
      if (!contact) continue
      // A sentry at a site may see trouble down a long approach before the
      // attackers enter the site itself. A Mid duel alone isn't a site call.
      const post = caller.team === 'defender' ? this.area(caller.position, 20) : undefined
      const site = post ?? this.area(contact.spot, 25)
      this.reports.set(contact.slot, { caller, ...contact, site, time })
    }

    // Multiple witnesses still count as just one opponent.
    for (const [slot, report] of this.reports) {
      if (time - report.time >= 6) {
        this.reports.delete(slot)
        continue
      }
      if (report.site) this.pressure[report.site]++
    }

    // Only one nearby teammate breaks formation. Finish the short move
    // even if the caller falls; the helper still needs their own sight.
    const aid = this.response
    if (aid && time < aid.until && aid.helper.health && aid.helper !== runner && aid.helper.guard.state !== 'blind') return
    this.response = undefined
    for (const caller of this.squad) {
      if (time - caller.lastHit > .25) continue
      const contact = Array.from(this.reports.values()).find(r => r.caller === caller && time - r.time < 2)
      if (this.respond(time, runner, caller, contact)) return
    }
    for (const report of this.reports.values()) {
      if (time === report.time && this.respond(time, runner, report.caller, report)) return
    }
  }

  private vantage(helper: Bot, caller: Fighter, look: Point) {
    const clear = (at: Point) => {
      const muzzle = { ...at, y: at.y + rifleHeight(0) }
      return helper.guard.clearShot(this.world, undefined, muzzle, look, this.squad)
    }
    if (clear(helper.position)) return { ...helper.position }

    // Test both shoulders of the caller at rifle height. These are static
    // guesses about a reported point, not a fresh scan of anyone behind cover.
    const from = caller.position
    const dx = look.x - from.x, dz = look.z - from.z
    const length = Math.hypot(dx, dz)
    if (length < .5) return
    const side = dx * (helper.position.z - from.z) - dz * (helper.position.x - from.x)
    const k = (side < 0 ? -1 : 1) / length
    for (const offset of [1.6, -1.6, 1, -1]) {
      const at = { x: from.x - dz * k * offset, y: from.y, z: from.z + dx * k * offset }
      if (this.field.map.canStand(at) && clear(at)) return at
    }
    if (!caller.health) return { ...from }
    return undefined
  }

  private respond(time: number, runner: Bot | undefined, caller: Fighter, report: Report | undefined) {
    const candidates: Bot[] = []
    for (const member of this.squad) {
      if (!(member instanceof Bot) || member === caller || member === runner || !member.health || member.walker.crossing ||
        member.inventory.grenade || member.inventory.draw ||
        (member.guard.state === 'engage' && member.guard.order.hold) ||
        member.guard.state === 'blind' || !member.guard.gun.ammo) continue
      if (Math.abs(member.position.y - caller.position.y) > 2.5) continue
      if (separation(member.position, caller.position) < 14) candidates.push(member)
    }
    candidates.sort((a, b) => separation(a.position, caller.position) - separation(b.position, caller.position))
    // When the nearest helper is cut off, a coordinated squad tries a
    // second angle. Bound route searches even if the whole squad is close.
    for (const helper of candidates.slice(0, 2)) {
      // A wounded ally can call for help, not reveal an unseen shooter's position.
      const at = report ? this.vantage(helper, caller, report.look) : { ...caller.position }
      if (at && this.field.map.walkingDistance(helper.position, at) <= 18) {
        this.response = { helper, at, report, until: time + 3, arrived: false }
        return true
      }
      if (helper.difficulty !== 'hard') break
    }
    return false
  }

  order(bot: Bot): Order | undefined {
    const aid = this.response
    if (aid?.helper !== bot) return
    const distance = separation(bot.position, aid.at)
    const order: Order = { reload: bot.guard.order.reload }
    // Once in position, let the guard clear its line of fire without
    // pulling it back across the arrival radius on the next tick.
    if (distance < .45 && aid.report) aid.arrived = true
    if (aid.arrived) order.hold = true
    else order.investigate = aid.at
    if (aid.report && distance < 7) order.look = aid.report.look
    else if (bot.guard.searchLook) order.look = bot.guard.searchLook
    return order
  }
}
