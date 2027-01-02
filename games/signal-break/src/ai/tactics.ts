import type { Point, Solid } from '../maps/geometry.ts'
import { defuseTime, plantTime, type Device, type Site, type Sites } from '../simulation/device.ts'
import type { Drop } from '../simulation/drops.ts'
import { Bot, opposite, type Fighter, type Team } from '../simulation/fighter.ts'
import { roundTime } from '../simulation/match.ts'
import { Defense } from './defense.ts'
import { skills, type Difficulty } from './difficulty.ts'
import { separation } from './navigation.ts'
import { Support } from './support.ts'
import { Utility } from './utility.ts'
import type { Order } from './walker.ts'

export interface Post {
  at: Point
  look: Point
  mobile?: boolean
}

export interface Operation extends Sites {
  attack: Site
  approaches: readonly Post[]
  defense: readonly Post[]
  relief: Record<Site, Post>
  cover: Record<Site, readonly Post[]>
  // Where a bot plants in each court.
  plants: Record<Site, Point>
}

function watch(bot: Bot, post: Post) {
  const order: Order = { investigate: post.at, reload: bot.guard.order.reload }
  if (separation(bot.position, post.at) < 2.5) order.look = bot.guard.searchLook ?? post.look
  return order
}

export class Tactics {
  private readonly plan: Operation
  private readonly device: Device
  private readonly squads: Record<Team, readonly Fighter[]>
  private readonly levels: Record<Team, Difficulty>
  private readonly support: Record<Team, Support>
  private readonly utility: Record<Team, Utility>
  attack: { readonly site: Site, readonly since: number }
  private rotated = false
  private readonly defense: Defense
  private readonly release = new Map<Post, number>()
  private time = 0
  private readonly nextCall = { attacker: 0, defender: 0 }
  private previous: Device['state'] | undefined
  private nextLook = 0
  private runner: Bot | undefined
  // Who goes to get what the player threw to the others, and for how long.
  private errand: { bot: Bot, drop: Drop, at: Point, until: number } | undefined
  private urgent = false
  worker: Fighter | undefined

  constructor(plan: Operation, device: Device, squads: Record<Team, readonly Fighter[]>, world: readonly Solid[],
    levels: Record<Team, Difficulty>) {
    this.plan = plan
    this.attack = { site: plan.attack, since: 0 }
    this.device = device
    this.squads = squads
    this.levels = levels
    this.defense = new Defense(plan, squads.defender)
    this.support = {
      attacker: new Support(squads.attacker, plan, world),
      defender: new Support(squads.defender, plan, world),
    }
    this.utility = { attacker: new Utility(squads.attacker, world), defender: new Utility(squads.defender, world) }
  }

  private get site() { return this.attack.site }
  private get target() { return this.plan.plants[this.site] }

  // How far a site is. Only the way there counts if it lies below the other.
  private far(from: Point, site: Site) {
    const centre = this.plan.centres[site]
    return this.plan.storeys ? this.plan.map.walkingDistance(from, centre) : separation(from, centre)
  }

  // The public elimination feed identifies the slot, never its position.
  eliminated(team: Team, slot: number) {
    this.support[opposite(team)].forget(slot)
    this.utility[opposite(team)].forget(slot)
  }

  private closest(team: Team, point: Point) {
    let best: Bot | undefined
    let cost = Infinity
    for (const bot of this.squads[team]) {
      if (!(bot instanceof Bot) || !bot.health || bot.walker.crossing) continue
      const length = this.plan.map.walkingDistance(bot.position, point)
      if (length < cost) {
        cost = length
        best = bot
      }
    }
    return best
  }

  // Somebody close to where it lands goes to get it, in case nobody catches it.
  offer(drop: Drop, team: Team, wanted: (bot: Bot) => boolean) {
    const { end } = drop.flight, at = end && this.plan.map.footing(end)
    if (!at || !drop.gun) return
    let cost = 9
    for (const bot of this.squads[team]) {
      if (!(bot instanceof Bot) || !bot.health || bot === this.runner || bot.walker.crossing || !wanted(bot)) continue
      const length = this.plan.map.walkingDistance(bot.position, at)
      if (length >= cost) continue
      cost = length
      this.errand = { bot, drop, at, until: this.time + 6 }
    }
  }

  taken(drop: Drop) {
    if (this.errand?.drop === drop) this.errand = undefined
  }

  private coordinate(team: Team) {
    // A fleeting contact can be missed between calls. One squad's reporting
    // cadence must not change the other squad's decisions.
    if (this.time < this.nextCall[team]) return
    this.nextCall[team] = this.time + skills[this.levels[team]].callInterval
    const support = this.support[team]
    support.update(this.time, this.runner)
    const { state } = this.device
    if (team === 'attacker') this.rotate(support.pressure)
    else if (state.kind !== 'armed') this.defense.update(this.time, support.pressure)

    if (this.urgent) return
    const entries = team === 'attacker' && state.kind === 'carried' && this.site === this.plan.attack
      ? this.plan.approaches : undefined
    const retake = team === 'defender' && state.kind === 'armed' ? state.position : undefined
    this.utility[team].choose(this.time, this.runner, support.contacts, entries, retake)
  }

  private rotate(pressure: Record<Site, number>) {
    // A human carrier leads the call. A bot can abandon a contested site
    // once, before committing, with time to travel, regroup and plant.
    const carrier = this.runner
    if (!carrier || this.device.state.kind !== 'carried' || this.rotated || this.device.operator ||
      carrier.walker.crossing || carrier.guard.state === 'engage' || carrier.guard.state === 'blind') return
    const other = this.site === 'a' ? 'b' : 'a'
    const target = this.plan.centres[this.site]
    const threats = pressure[this.site]
    if (!threats || pressure[other] || this.far(carrier.position, this.site) < 15) return
    if (threats === 1) {
      // Give a nearby partner a chance to trade before calling off the push.
      const lostEntry = this.squads.attacker.some(f => {
        const age = this.time - f.lastHit
        return !f.health && age >= 1.5 && age < 6 && separation(f.position, target) < 34
      })
      if (!lostEntry) return
    }

    // Budget 3 m/s through traffic and leave six seconds for regrouping.
    const budget = (roundTime - this.time - plantTime - 6) * 3
    const destination = this.plan.centres[other]
    if (separation(carrier.position, destination) > budget ||
      this.plan.map.walkingDistance(carrier.position, destination) > budget) return
    this.attack = { site: other, since: this.time }
    this.rotated = true
  }

  assign(time: number, humanRequest: Fighter | undefined) {
    const { state, operator } = this.device
    this.time = time
    this.worker = undefined
    this.urgent = state.kind === 'armed' ? state.deadline - time < defuseTime + 4 : time > roundTime - 8
    if (state.kind === 'carried') {
      const { carrier } = state
      this.runner = carrier instanceof Bot ? carrier : undefined
      const other = this.site === 'a' ? 'b' : 'a'
      if (!this.runner && time >= this.nextLook && this.far(carrier.position, other) + 8 < this.far(carrier.position, this.site)) {
        this.attack = { site: other, since: time }
      }
      // Routes take longer to find than straight lines.
      if (this.plan.storeys && time >= this.nextLook) this.nextLook = time + .5
    } else if (state.kind === 'armed' || state.kind === 'dropped') {
      if (state !== this.previous || !this.runner?.health) {
        this.runner = this.closest(state.kind === 'armed' ? 'defender' : 'attacker', state.access)
      }
    }
    this.previous = state

    // Decisions use the previous tick's observations, not bot iteration order.
    this.coordinate('attacker')
    this.coordinate('defender')

    if (operator instanceof Bot && this.device.action(operator)) this.worker = operator
    else if (humanRequest && this.device.action(humanRequest)) this.worker = humanRequest
    else if (this.runner && !this.runner.inventory.grenade && !this.runner.inventory.draw && !this.runner.inventory.swing &&
      this.device.action(this.runner) && !this.runner.walker.crossing &&
      (this.urgent || this.runner.guard.state !== 'engage')) {
      // Prefer kneeling before the panel over stopping at the outer reach limit,
      // and planting behind the chosen cover over the edge of the court.
      // Settle for less when blocked by a teammate or short on time.
      const [goal, near] = state.kind === 'armed' ? [state.position, .62] : [this.target, .42]
      if (this.urgent || !this.runner.body.speed || separation(this.runner.position, goal) < near) this.worker = this.runner
    }
  }

  equipment(bot: Bot, time: number) {
    const working = this.device.active && this.worker === bot
    const interrupt = !this.device.active || bot === this.runner || this.urgent || working
    return this.utility[bot.team].step(bot, time, interrupt, working)
  }

  private approach(bot: Bot) {
    const gate = this.plan.approaches[bot.slot]!
    const until = this.release.get(gate)
    if (until !== undefined && this.time >= until) return
    // A recovery can put the pair beyond its approach. Once committed,
    // stay committed even if a ramp takes the route away from the site.
    const arrived = !this.plan.storeys || this.plan.storeys.ward(bot.position) === this.site
    if (arrived && separation(bot.position, this.plan.centres[this.site]) <= 8) {
      this.release.set(gate, this.time)
      return
    }
    if (separation(bot.position, gate.at) >= 2) return watch(bot, gate)

    // Let the next member catch up before leaving cover. Never wait on a
    // fallen partner or hold up the rest of the group indefinitely.
    const partners = this.squads.attacker.filter(f => f !== bot && f.health && this.plan.approaches[f.slot] === gate)
    if (!partners.length || partners.some(f => separation(f.position, bot.position) < 6)) {
      this.release.set(gate, this.time)
      return
    }
    if (until === undefined) this.release.set(gate, this.time + skills[bot.difficulty].entryWait)
    return { hold: true, look: gate.look, reload: bot.guard.order.reload }
  }

  order(bot: Bot): Order {
    const { state } = this.device
    const combat = bot.guard.order
    if (this.worker === bot) {
      const order: Order = { hold: true, crouch: true, reload: 0 }
      if (state.kind === 'armed') order.look = state.position
      return order
    }
    const covering = this.worker?.team === bot.team
    const duty = !covering && this.runner === bot
    if (bot.inventory.release || (!duty && !this.urgent && bot.guard.state !== 'blind')) {
      const throwing = this.utility[bot.team].order(bot, this.time)
      if (throwing) return throwing
    }
    if (bot.guard.state === 'blind') return combat
    const help = !duty && !this.urgent && this.support[bot.team].order(bot)
    if (bot.guard.state === 'engage' && (!duty || !this.urgent)) {
      // Prefer a clear shot. If blocked, stay on the flanking route instead
      // of alternating between that route and a chase every other tick.
      return !combat.hold && help && help.investigate ? help : combat
    }
    if (help) return help
    const { errand } = this
    if (errand?.bot === bot && this.time < errand.until && !duty && bot.guard.state === 'patrol') {
      return { investigate: errand.at, reload: combat.reload }
    }
    if (duty && (state.kind === 'armed' || state.kind === 'dropped')) {
      return { investigate: state.access, reload: combat.reload }
    }

    if (!duty && bot.guard.state === 'search' && bot.guard.subject?.health !== 0) {
      const pushing = bot.team === 'attacker' ? state.kind !== 'armed' : state.kind === 'armed'
      // An inexperienced sentry can be drawn off an angle by a nearby cue.
      // Never abandon a teammate working the device to follow it.
      const tempted = bot.difficulty === 'easy' && combat.investigate && separation(bot.position, combat.investigate) < 12
      if (combat.hold || (!covering && (pushing || tempted))) return combat
    }
    if (bot.team === 'defender' && state.kind !== 'armed') {
      return watch(bot, this.defense.post(bot))
    }

    if (state.kind === 'armed') return watch(bot, this.plan.cover[state.site][bot.slot]!)

    if (!this.urgent && this.site === this.plan.attack) {
      const approach = this.approach(bot)
      if (approach) return approach
    }
    if (duty) return { investigate: this.target, reload: combat.reload }
    return watch(bot, this.plan.cover[this.site][bot.slot]!)
  }
}
