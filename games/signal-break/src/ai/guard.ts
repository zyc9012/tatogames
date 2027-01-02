import type { Point, Solid } from '../maps/geometry.ts'
import { fly } from '../simulation/ballistics.ts'
import { clamp, floorAt, trace } from '../simulation/collision.ts'
import { intersect } from '../simulation/damage.ts'
import type { Bot, Fighter } from '../simulation/fighter.ts'
import type { Firearm } from '../simulation/firearm.ts'
import { attacks } from '../simulation/knife.ts'
import { walkSpeed } from '../simulation/player.ts'
import { obscured, type SmokeField } from '../simulation/smoke.ts'
import { skills } from './difficulty.ts'
import { clearSight, heard, sight, type Noise } from './perception.ts'
import { sequence } from './random.ts'
import { rifleHeight, type Order, type Walker } from './walker.ts'

interface Trail {
  spot: Point
  look: Point
  investigateAt: number
  expires: number
}

// How much of a bullet has to come out of the cover to be worth it.
const worthwhile = .25
// A runner is not taken to go on for longer than this, in seconds.
const foresight = .18

export class Guard {
  private readonly bot: Bot
  order: Order = { reload: 0 }
  state: 'patrol' | 'search' | 'engage' | 'blind' = 'patrol'
  subject: Fighter | undefined
  private readonly walker: Walker
  private trail: Trail | undefined
  // The last that was seen of the subject, and until when to fire after it.
  private glimpse: { fighter: Fighter, point: Point, velocity: Point, time: number, until: number } | undefined
  private noticed: number | undefined
  private aimSince: number | undefined
  private armed: Firearm | undefined
  private reloadUntil = 0
  private burst = 0
  private ready: number
  private readonly random: () => number

  constructor(bot: Bot, index: number) {
    this.walker = bot.walker
    this.bot = bot
    this.ready = 1.6 * skills[bot.difficulty].reaction
    this.random = sequence((index + 1) * 7919)
  }

  // A bot retains its gun while holding a knife or utility.
  get gun() {
    const gun = this.bot.inventory.firearm
    if (!gun) throw new Error('Missing bot firearm')
    return gun
  }

  // A rifle that was caught or found takes the place of the pistol.
  upgrade() {
    const { inventory } = this.bot
    if (inventory.held === 'secondary' && inventory.slots.primary) inventory.equip('primary')
  }

  // Only confirmed visual contact can be relayed. Both points were sampled
  // during the scan; a report must never carry a live opponent reference.
  get sighting() {
    if (this.state !== 'engage' || !this.subject?.health || !this.trail) return
    return { slot: this.subject.slot, spot: this.trail.spot, look: this.trail.look }
  }

  get searchLook() { return this.state === 'search' ? this.trail?.look : undefined }

  flinch(time: number) {
    this.burst = 0
    this.ready = Math.max(this.ready, time + .23)
  }

  private scan(world: readonly Solid[], smoke: SmokeField, opponents: readonly Fighter[]) {
    const { body, current } = this.walker
    const eye = body.eye
    let nearest = Infinity
    let result: { fighter: Fighter, point: Point, range: number } | undefined
    for (const fighter of opponents) {
      if (!fighter.health) continue
      const range = Math.hypot(fighter.position.x - eye.x, fighter.position.z - eye.z)
      const locked = this.noticed !== undefined && fighter === this.subject
      if (!locked && range >= nearest) continue
      const point = sight(world, smoke, eye, current.yaw, current.pitch, fighter)
      if (!point) continue
      if (locked) return { fighter, point, range }
      nearest = range
      result = { fighter, point, range }
    }
    return result
  }

  step(world: readonly Solid[], smoke: SmokeField, opponents: readonly Fighter[], squad: readonly Fighter[],
    noises: readonly Noise[], time: number) {
    const { body, current } = this.walker
    const { inventory } = this.bot
    const blind = time < this.bot.blindUntil
    const seen = blind ? undefined : this.scan(world, smoke, opponents)
    if (this.state !== 'engage') this.upgrade()
    const gun = this.gun
    if (gun !== this.armed) {
      this.armed = gun
      this.reloadUntil = this.burst = 0
    }
    if (!inventory.active) this.burst = 0
    if (inventory.active && !gun.ammo) {
      if (!this.reloadUntil) this.reloadUntil = time + gun.spec.reloadTime
      if (time >= this.reloadUntil) {
        gun.ammo = gun.spec.capacity
        this.reloadUntil = 0
      }
    }

    const melee = seen && !gun.ammo && !inventory.grenade && body.grounded && !this.walker.crossing &&
      Math.hypot(seen.range, seen.fighter.position.y - body.position.y) <= attacks.stab.reach &&
      this.clearShot(world, smoke, body.eye, seen.point, squad)
    if (inventory.knife && !inventory.swing && !melee) {
      // Drawing the knife interrupted the reload. Start a full magazine
      // change only after returning to the gun, never behind the blade.
      inventory.equip(gun.spec.slot)
      this.reloadUntil = time + inventory.draw + gun.spec.reloadTime
    }
    const reload = gun.ammo || inventory.knife ? 0 : Math.max(0, 1 - (this.reloadUntil - time) / gun.spec.reloadTime)

    if (blind) {
      this.noticed = undefined
      this.burst = 0
      this.state = 'blind'
      this.order = { hold: true, reload }
      return
    }

    const skill = skills[this.bot.difficulty]
    if (seen) {
      const { fighter, point: visible, range } = seen
      if (this.subject !== fighter || this.noticed === undefined) {
        this.subject = fighter
        this.noticed = time
        // A runner can recognize and report a contact on the move, but
        // unlike a guard holding an angle must brake before lining up a shot.
        this.aimSince = body.grounded && body.speed <= walkSpeed && !this.walker.crossing ? time : undefined
        this.burst = 0
      }
      const exposure = (time - this.noticed) / skill.reaction
      if (exposure >= .12 + range * .003) {
        const spot = { ...fighter.position }
        if (!fighter.body.grounded) spot.y = floorAt(world, spot, 0)
        this.trail = { spot, look: visible, investigateAt: time + .42, expires: time + 5.5 }
        this.glimpse = { fighter, point: visible, velocity: fighter.body.velocity, time, until: 0 }
        this.state = 'engage'
        const origin = { ...body.position, y: current.y + rifleHeight(current.crouch) }
        // Seeing over cover doesn't mean the rifle clears it. Walk around
        // the obstruction without requesting a fresh route on every tick.
        if (!melee && !this.clearShot(world, smoke, origin, visible, squad)) {
          const prior = this.order.investigate
          const close = prior && Math.hypot(prior.x - spot.x, prior.y - spot.y, prior.z - spot.z) < 2
          this.order = { investigate: close ? prior : spot, reload }
          this.burst = 0
          return
        }
        this.order = { hold: true, look: visible, tracking: skill.tracking, reload }
        if (melee) {
          if (!inventory.knife && !inventory.draw) inventory.equip('knife')
          this.order.reload = 0
          if (time >= this.ready) inventory.attack('stab')
          return
        }
        if (this.walker.crossing || !body.grounded || body.speed > .5) return
        this.aimSince ??= time
        if ((time - this.aimSince) / skill.reaction < .52 + range * .012) return
        return this.fire(origin, visible, range, time)
      }
    } else {
      // Losing sight cancels the rest of a burst, not just the next round.
      if (this.noticed !== undefined && this.glimpse && this.random() < skill.pursuit.chance) {
        this.glimpse.until = time + skill.pursuit.time
      }
      this.noticed = undefined
      if (!this.glimpse || time > this.glimpse.until) this.burst = 0
    }

    const cue = heard(world, body.eye, noises)
    if (cue && !seen) {
      this.subject = cue.source
      const sound = { ...cue.position }
      const prior = this.trail && time < this.trail.expires ? this.trail : undefined
      const near = prior && Math.hypot(prior.spot.x - sound.x, prior.spot.y - sound.y, prior.spot.z - sound.z) < 2
      this.trail = {
        spot: near ? prior.spot : sound, look: { ...sound, y: sound.y + 1.1 },
        investigateAt: prior?.investigateAt ?? time + .36 * skill.reaction, expires: time + 4,
      }
    }

    const guess = seen ? undefined : this.pursue(world, smoke, squad, time)
    if (guess) {
      this.state = 'search'
      this.order = { hold: true, look: guess.point, tracking: skill.tracking, reload }
      if (this.walker.crossing || !body.grounded || body.speed > .5) return
      return this.fire(guess.origin, guess.point, guess.range, time)
    }

    const trail = this.trail
    if (trail && time < trail.expires) {
      this.state = 'search'
      this.order = time < trail.investigateAt
        ? { hold: true, look: trail.look, reload }
        : { investigate: trail.spot, reload }
    } else {
      this.trail = undefined
      if (!seen) this.subject = undefined
      this.state = 'patrol'
      this.order = { reload }
    }
    return undefined
  }

  clearShot(world: readonly Solid[], smoke: SmokeField, origin: Point, point: Point, squad: readonly Fighter[]) {
    if (!clearSight(world, smoke, origin, point)) return false
    const line = this.line(origin, point, squad)
    return !!line && !line.blocked
  }

  // Whether a teammate stands in the way to a point.
  private line(origin: Point, point: Point, squad: readonly Fighter[]) {
    const dx = point.x - origin.x, dy = point.y - origin.y, dz = point.z - origin.z
    const range = Math.hypot(dx, dy, dz)
    if (!range) return
    const dir = { x: dx / range, y: dy / range, z: dz / range }
    const blocked = squad.some(ally => ally.health && ally.body !== this.walker.body && intersect(origin, dir, ally).distance < range)
    return { dir, range, blocked }
  }

  // Boards and thin walls hide someone without protecting them. Guess from the
  // last steps that were seen where they are now. Nothing else is known of them,
  // except when the feed tells that they are out.
  private pursue(world: readonly Solid[], smoke: SmokeField, squad: readonly Fighter[], time: number) {
    const last = this.glimpse
    if (!last || time > last.until || !last.fighter.health) return
    const { point: p, velocity: v } = last, ahead = Math.min(foresight, time - last.time)
    const point = { x: p.x + v.x * ahead, y: p.y, z: p.z + v.z * ahead }
    const { body, current } = this.walker
    const origin = { ...body.position, y: current.y + rifleHeight(current.crouch) }
    const line = this.line(origin, point, squad)
    if (!line || line.blocked || obscured(world, smoke, origin, point)) return
    // Where nothing is in the way, one would see that nobody is there.
    const { dir, range } = line
    if (!trace(world, origin, dir, 0, range) || fly(world, [], this.bot, origin, dir, this.gun.spec.bullet, range).share < worthwhile) return
    return { origin, point, range }
  }

  private fire(origin: Point, point: Point, range: number, time: number) {
    const { body, current } = this.walker
    if (!this.bot.inventory.active || this.bot.inventory.draw) return
    if (time < this.ready) return
    const dx = point.x - origin.x, dy = point.y - origin.y, dz = point.z - origin.z
    const pitch = clamp(current.pitch, -.73, .73)
    const along = (dx * Math.sin(current.yaw) + dz * Math.cos(current.yaw)) * Math.cos(pitch) + dy * Math.sin(pitch)
    if (along < Math.hypot(dx, dy, dz) * Math.cos(.06)) return
    if (!this.gun.fire(time, true)) return

    const aim = this.gun.hasScope ? 1 : 0
    const error = ((this.gun.hasScope ? .011 : .023) + .00035 * range) * skills[this.bot.difficulty].aimError
    const direction = this.bot.recoil.fire(this.gun, body, aim, time, this.random, { yaw: Math.PI - current.yaw, pitch }, error)
    if (!this.gun.hasScope) {
      if (!this.burst) this.burst = this.random() < .5 ? 2 : 3
      this.burst--
      // Quick shots from a pistol go astray. Let the hands settle in between,
      // and make up for it with a shorter pause.
      const { automatic, handling } = this.gun.spec, rest = .4 * this.random()
      if (automatic) this.ready = this.burst ? 0 : time + .72 + rest
      else this.ready = time + handling.recovery[1] * .6 + (this.burst ? 0 : .2 + rest)
    }
    if (!this.gun.ammo) {
      this.burst = 0
      this.reloadUntil = time + this.gun.spec.reloadTime + (this.gun.hasScope ? this.gun.spec.interval : 0)
    }
    return { origin, direction }
  }
}
