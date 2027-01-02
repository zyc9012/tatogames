import type { Site } from '../simulation/device.ts'
import { Bot, type Fighter } from '../simulation/fighter.ts'
import { separation } from './navigation.ts'
import type { Operation, Post } from './tactics.ts'

type Positions = Pick<Operation, 'map' | 'centres' | 'storeys' | 'defense' | 'relief'>

interface Rotation {
  lead: Bot
  cover: Bot | undefined
  post: Post
  until: number
}

// Before the plant, a rotation is based only on friendly positions and reports.
export class Defense {
  private readonly plan: Positions
  private readonly guards: Bot[]
  private readonly mobile: Bot | undefined
  private relief: Rotation | undefined

  constructor(plan: Positions, defenders: readonly Fighter[]) {
    this.plan = plan
    this.guards = defenders.filter(f => f instanceof Bot)
    this.mobile = this.guards.find(f => plan.defense[f.slot]!.mobile)
  }

  post(bot: Bot) {
    if (bot === this.relief?.lead) return this.relief.post
    if (bot === this.relief?.cover) return this.plan.defense[this.relief.lead.slot]!
    return this.plan.defense[bot.slot]!
  }

  private home(bot: Bot): Site {
    const { centres, storeys, defense } = this.plan
    const at = defense[bot.slot]!.at
    return storeys?.ward(at) ?? (separation(at, centres.a) < separation(at, centres.b) ? 'a' : 'b')
  }

  private spare(site: Site, post: Post) {
    const guards = this.guards.filter(b => b.health)
    const quiet = guards.filter(b => b !== this.mobile && this.home(b) !== site)
    // Keep an anchor against a fake. The last bot can still respond.
    if (quiet.length < 2 && guards.length > 1) return
    let nearest: { bot: Bot, distance: number } | undefined
    for (const bot of quiet) {
      if (bot.guard.state !== 'patrol' || bot.walker.crossing) continue
      const distance = this.plan.map.walkingDistance(bot.position, post.at)
      if (distance < (nearest?.distance ?? Infinity)) nearest = { bot, distance }
    }
    return nearest
  }

  update(time: number, { a, b }: Record<Site, number>) {
    if (this.relief && time >= this.relief.until) this.relief = undefined
    const site = a === b ? undefined : a > b ? 'a' : 'b'
    const current = this.relief
    if (current && (!site || current.post === this.plan.relief[site])) {
      if (current.lead.health) {
        if (site) current.until = Math.max(current.until, time + 6)
        return
      }
      // The second guard holds Mid until the first falls. Give the new
      // responder time for its own route, not the old guard's remaining time.
      this.relief = current.cover?.health ? this.send(time, current.post, current.cover) : undefined
      if (this.relief) return
    }
    if (!site) return

    const post = this.plan.relief[site]
    const mobile = this.mobile?.health ? this.mobile : undefined
    const spare = a && b ? undefined : this.spare(site, mobile ? this.plan.defense[mobile.slot]! : post)
    this.relief = mobile ? this.send(time, post, mobile, spare?.bot)
      : spare && this.send(time, post, spare.bot, undefined, spare.distance)
  }

  private send(time: number, post: Post, lead: Bot, cover?: Bot,
    distance = this.plan.map.walkingDistance(lead.position, post.at)) {
    if (!Number.isFinite(distance)) return
    // Budget the trip at patrol speed plus a short watch. A stronger
    // report from the other site can redirect the rotation at any point.
    return { lead, cover, post, until: time + Math.max(6, distance / 4 + 2) }
  }
}
