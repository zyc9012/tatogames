import { sight, type Noise } from '../ai/perception.ts'
import { Tactics, type Operation } from '../ai/tactics.ts'
import type { Point, Solid } from '../maps/geometry.ts'
import { fly, type Mark } from './ballistics.ts'
import { trace } from './collision.ts'
import type { Impact } from './damage.ts'
import { Device } from './device.ts'
import { grasp, toss, type Drop, type GearEvent, type Stuff } from './drops.ts'
import { prices } from './economy.ts'
import { Bot, Fighter, opposite, type Deployment, type Team } from './fighter.ts'
import { firearms, type Firearm, type WeaponName, type WeaponSpec } from './firearm.ts'
import { blastPower, Grenade, type Toss } from './grenades.ts'
import type { Inventory, WeaponInput } from './inventory.ts'
import { knifeContact, knifePower, type Strike } from './knife.ts'
import { defaultDifficulty } from './match.ts'
import { fallDamage, Player, tick, walkSpeed, type Movement, type Start } from './player.ts'
import { smokeClouds, type SmokeField } from './smoke.ts'

export type Command = Movement & WeaponInput & { use?: boolean }
export const deathViewTime = 3
const idleGear = { fire: false, aim: false, reload: false }
// How far from where one of them starts a squad can buy, in metres.
const baseRadius = 10
const pickupRadius = .85
// The strength of a throw that is none: a gun slips out of the hands.
const slip = .25
const worth = (gun: Firearm) => gun.spec.name === 'USP' ? 0 : prices[gun.spec.name]

// A single bullet can go through several walls and opponents.
export interface Shot {
  weapon: WeaponName
  end: Point
  marks: readonly Mark[]
  wounds: readonly { victim: Fighter, impact: Impact, point: Point }[]
}

// What a shot did worst.
export function gravest({ wounds }: Shot) {
  return wounds.find(({ impact }) => !impact.health) ?? wounds[0]
}

export interface GrenadeEvent {
  type: 'throw' | 'bounce' | 'burst'
  grenade: Grenade
  impact?: Impact
}

// What the player did to somebody.
export interface Blow {
  victim: Fighter
  impact: Impact
  through: boolean
}

export interface Elimination {
  // Nobody, after a fall.
  killer: Fighter | undefined
  victim: Fighter
  weapon: WeaponName | 'he' | 'knife' | 'fall'
  headshot: boolean
  // Shot through a wall or through someone else.
  through: boolean
  time: number
}

export class Round {
  readonly player: Player
  readonly human: Fighter
  readonly inventory: Inventory
  readonly device: Device | undefined
  private readonly tactics: Tactics | undefined
  readonly bots: Bot[]
  readonly squads: Record<Team, Fighter[]>
  readonly gunfire: { shooter: Bot, origin: Point, direction: Point, shot: Shot }[] = []
  readonly strikes: Strike[] = []
  readonly blows: Blow[] = []
  readonly eliminations: Elimination[] = []
  readonly grenades: Grenade[] = []
  readonly grenadeEvents: GrenadeEvent[] = []
  readonly drops: Drop[] = []
  readonly gearEvents: GearEvent[] = []
  private tosses = 0
  private readonly roster: Fighter[]
  private readonly bases: Record<Team, Point[]> = { attacker: [], defender: [] }
  private readonly world: readonly Solid[]
  private readonly random: () => number
  // The height between two storeys, if there are any.
  private readonly divide: number | undefined
  private death: { time: number, elimination: Elimination | undefined } | undefined
  spectating: Bot | undefined
  wound: { source: Point, time: number, damage: number } | undefined
  // When the player last tried to plant the disruptor outside the sites.
  misplaced = -Infinity
  stepped = false
  landed = false
  // What the last landing of the player cost.
  bruise = 0
  time = 0
  aim = 0
  shots = 0
  hits = 0
  kills = 0

  constructor(world: readonly Solid[], deployments: readonly Deployment[], start: Start, team: Team = 'attacker',
    random = Math.random, operation?: Operation, difficulty = defaultDifficulty) {
    this.world = world
    this.random = random
    this.divide = operation?.storeys?.divide
    this.player = new Player(start)
    this.human = new Fighter(team, this.player)
    this.inventory = this.human.inventory
    // Roles change at halftime. Resolve both squads against this round's human side.
    const levels = team === 'attacker'
      ? { attacker: difficulty.allies, defender: difficulty.enemies }
      : { attacker: difficulty.enemies, defender: difficulty.allies }
    this.bots = deployments.map(spawn => new Bot(spawn, levels[spawn.team]))
    this.roster = [this.human, ...this.bots]
    this.squads = { attacker: [], defender: [] }
    for (const fighter of this.roster) {
      this.squads[fighter.team].push(fighter)
      this.bases[fighter.team].push({ ...fighter.position })
    }
    if (operation) {
      const carrier = this.squads.attacker[0]
      if (!carrier) throw new Error('Cannot deploy the disruptor without attackers')
      this.device = new Device(world, operation, carrier)
      this.tactics = new Tactics(operation, this.device, this.squads, world, levels)
    }
  }

  get viewer() { return this.spectating ?? this.human }
  get deathView() { return this.spectating ? undefined : this.death }
  get attackCall() {
    if (this.human.team === 'attacker' && this.device?.active && this.device.state.kind === 'carried') {
      return this.tactics?.attack
    }
    return undefined
  }
  get ammo() { return this.viewer.inventory.active?.ammo ?? 0 }
  get pitch() { return this.viewer.pitch + this.viewer.recoil.view.pitch }
  get yaw() { return this.viewer.yaw + this.viewer.recoil.view.yaw }
  // How far the next shot of the gun in sight can stray, as the tangent of an angle.
  get spread() {
    const { body, inventory: { active }, recoil } = this.viewer
    return active ? recoil.inaccuracy(active, body, this.spectating ? 0 : this.aim) : 0
  }
  get scoped() {
    return !!this.inventory.active?.hasScope && this.aim >= .75 && this.inventory.ready &&
      !!this.human.health && this.device?.operator !== this.human
  }
  get glare() { return this.viewer.glare(this.time) }

  living(team: Team) {
    return this.squads[team].filter(f => f.health > 0).length
  }

  atBase({ team, position: p }: Fighter) {
    return this.bases[team].some(q => Math.hypot(p.x - q.x, p.z - q.z) < baseRadius && Math.abs(p.y - q.y) < 2)
  }

  private follow() {
    const first = this.spectating ? this.bots.indexOf(this.spectating) + 1 : 0
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[(first + i) % this.bots.length]!
      if (bot.team === this.human.team && bot.health) {
        this.spectating = bot
        return
      }
    }
    this.spectating = undefined
  }

  // Whether the player is at the disruptor. It is planted with the trigger
  // like any weapon, or from behind another one with the key that disarms it.
  // Nobody can walk away from it without letting go.
  private works(input: Command) {
    const { device, human, inventory } = this
    const task = device?.action(human)
    if (!task || (input.action && input.action !== inventory.held)) return false
    if (inventory.device) return input.fire || !!input.use

    const alternate = inventory.grenade || inventory.knife ? input.aim || input.aimPressed :
      inventory.active?.hasScope && (input.aimPressed ?? input.aim)
    return !!input.use && !input.fire && !input.firePressed && !alternate && !input.reload &&
      (task === 'plant' ? !inventory.release : inventory.canStow)
  }

  // Whether anything still moves before the start.
  get moving() {
    const state = this.device?.state
    return !!this.inventory.draw || this.drops.some(({ flight }) => flight.flying) || (state?.kind === 'dropped' && state.flight.flying)
  }

  // Before the start nobody walks or fires, but the player can already take
  // things out and throw them to the others.
  prepare({ action }: Command) {
    const { human, inventory, device } = this
    this.gearEvents.length = 0
    const release = action === 'drop' && inventory.device
    inventory.stepGear(action ? { ...idleGear, action } : idleGear, 0)
    if (inventory.thrown) this.offer(human, inventory.thrown)
    device?.step(0, this.squads.attacker, undefined, release)
    this.updateDrops()
    for (const bot of this.bots) {
      bot.guard.upgrade()
      bot.inventory.draw = 0
    }
  }

  step(input: Command) {
    this.time += tick
    this.gearEvents.length = this.blows.length = 0
    const { player, human, inventory, device } = this
    // A jump on the lethal tick is not a request to skip the fall.
    const switchView = !human.health && input.jump
    const tactics = device?.active ? this.tactics : undefined
    const release = input.action === 'drop' && inventory.device
    const working = this.works(input)
    if (!working && inventory.device && input.fire && device?.active && player.grounded) this.misplaced = this.time
    tactics?.assign(this.time, working ? human : undefined)
    // Capture the pending return before firing starts a new cycle. A shot on
    // the first unlocked tick must use the restored scope, not hip spread.
    const zoom = inventory.cycling && inventory.scopeLevel ? 1 : this.aim
    const firing = human.health ? inventory.step(input, this.time, tactics?.worker === human) : undefined
    this.landed = this.stepped = false
    this.bruise = 0
    if (human.health) {
      const aiming = inventory.scopeLevel && inventory.ready
      this.aim = firing ? zoom : aiming ? Math.min(1, zoom + tick * 6.5) : 0
      const stride = Math.floor(player.stride / Math.PI)
      const falling = !player.grounded && player.velocity.y < -2
      player.move(this.world, working ? { ...input, forward: 0, right: 0, jump: false } : input, this.aim, inventory.topSpeed)
      this.stepped = Math.floor(player.stride / Math.PI) !== stride
      this.landed = falling && player.grounded
      // The hands stay ready for the scope while they work the bolt.
      human.recoil.step(inventory.active, player, inventory.cycling && inventory.scopeLevel ? 1 : this.aim)
      this.bruise = this.land(human)
      if (inventory.thrown) this.offer(human, inventory.thrown)
    }

    for (const bot of this.bots) {
      if (!bot.health || bot.still) continue
      bot.move(this.world, this.squads[bot.team], tactics?.order(bot))
      bot.recoil.step(bot.inventory.active, bot.body, bot.inventory.active?.hasScope ? 1 : 0)
      this.land(bot)
    }
    this.updateGrenades()
    this.updateDrops()

    let shot: Shot | undefined
    if (firing && 'kind' in firing) {
      this.launch(firing, human)
    } else if (firing) {
      this.shots++
      const dir = human.recoil.fire(firing, player, this.aim, this.time, this.random)
      shot = this.shoot(firing.spec, player.eye, dir, human)
      this.aim = 0
    }

    const smoke = smokeClouds(this.grenades, this.time)
    this.respond(shot, smoke, tactics?.worker)
    device?.step(this.time, this.squads.attacker, tactics?.worker, release)
    if (!human.health) {
      this.death ??= { time: this.time, elimination: this.eliminations.find(event => event.victim === human) }
      // Only the local death has a delay. A fallen spectator target is replaced immediately.
      if (switchView || (this.spectating ? !this.spectating.health : this.time - this.death.time >= deathViewTime)) {
        this.follow()
      }
    }
    const viewer = this.viewer
    for (const bot of this.bots) {
      bot.onRadar = !!viewer.health && !!bot.health && bot !== viewer && (bot.team === human.team ||
        (this.glare < .4 && !!sight(this.world, smoke, viewer.body.eye, Math.PI - this.yaw, this.pitch, bot)))
    }
    return shot
  }

  // Several things that are thrown the same way part a little.
  private toss(fighter: Fighter, stuff: Stuff, strength?: number) {
    const aside = [0, .35, -.35][this.tosses++ % 3]
    const drop: Drop = {
      ...stuff, flight: toss(this.world, fighter, strength, aside), yaw: fighter.yaw, pitch: fighter.pitch, exclude: fighter,
    }
    this.drops.push(drop)
    return drop
  }

  private offer(fighter: Fighter, stuff: Stuff) {
    const drop = this.toss(fighter, stuff)
    drop.gift = true
    this.gearEvents.push({ type: 'throw', position: { ...drop.flight.position }, fighter })
    this.tactics?.offer(drop, fighter.team, bot => this.wants(bot, drop))
  }

  // Everyone takes what they have room for. Teammates also give up their gun
  // for a better one that the player throws to them.
  private wants(fighter: Fighter, drop: Drop) {
    const { slots } = fighter.inventory
    if (fighter === drop.exclude) return false
    if (fighter.inventory.hasRoom(drop)) return true
    return !!drop.gift && !!drop.gun && fighter instanceof Bot && fighter.team === this.human.team &&
      worth(drop.gun) > worth(slots[drop.gun.spec.slot]!)
  }

  private updateDrops() {
    const { drops, world } = this
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i]!, { flight, exclude } = drop
      const impact = flight.step()
      if (impact) this.gearEvents.push({ type: 'land', position: { ...flight.position }, speed: impact.speed })
      if (flight.lost) drops.splice(i, 1)
      else if (exclude && !Number.isFinite(grasp(world, exclude.body, flight, pickupRadius))) drop.exclude = undefined
    }
    if (drops.length) for (const fighter of this.roster) if (fighter.health) this.collect(fighter)
  }

  // Whatever flies past or lies at the feet goes to whoever wants it, the
  // nearest first.
  private collect(fighter: Fighter) {
    const near = this.drops.filter(drop => this.wants(fighter, drop))
      .map(drop => ({ drop, distance: grasp(this.world, fighter.body, drop.flight, pickupRadius) }))
      .filter(({ distance }) => Number.isFinite(distance)).sort((a, b) => a.distance - b.distance)
    for (const { drop } of near) {
      if (!this.wants(fighter, drop)) continue
      this.drops.splice(this.drops.indexOf(drop), 1)
      this.gearEvents.push({ type: 'take', position: { ...drop.flight.position }, fighter })
      this.tactics?.taken(drop)
      const left = fighter.inventory.receive(drop)
      if (left) this.toss(fighter, { gun: left }, slip)
    }
  }

  private land(fighter: Fighter) {
    const power = fighter.visitor ? 0 : fallDamage(fighter.body.fallen)
    if (power) this.mark(fighter, undefined, 'fall', fighter.takeFall(power))
    return power
  }

  private launch(toss: Toss, thrower: Fighter) {
    const grenade = new Grenade(toss, thrower, this.world, this.time)
    this.grenades.push(grenade)
    this.grenadeEvents.push({ type: 'throw', grenade })
  }

  private cut(attacker: Fighter, smoke: SmokeField) {
    const cut = attacker.inventory.striking
    if (!cut) return
    const { strike, victim } = knifeContact(this.world, this.roster, attacker, cut)
    this.strikes.push(strike)
    if (!victim || victim.team === attacker.team) return
    if (attacker instanceof Bot && (attacker.blindUntil > this.time ||
      !sight(this.world, smoke, attacker.body.eye, attacker.walker.current.yaw, attacker.pitch, victim))) return

    const impact = victim.takeCut(knifePower(cut, attacker, victim))
    strike.impact = impact
    this.mark(victim, attacker, 'knife', impact)
    if (victim === this.human) this.wound = { source: attacker.body.eye, time: this.time, damage: impact.damage }
  }

  private respond(shot: Shot | undefined, smoke: SmokeField, operator: Fighter | undefined) {
    const { human, player, time, world } = this
    const noise: Record<Team, Noise[]> = { attacker: [], defender: [] }
    if (shot) noise[human.team].push({ source: human, position: player.position, height: player.height - .25, radius: firearms[shot.weapon].noise })
    if (this.landed || (this.stepped && player.pace > walkSpeed + .15 && player.crouch < .5)) {
      noise[human.team].push({ source: human, position: player.position, height: .32, radius: this.landed ? 19 : 15 })
    }
    for (const { type, grenade } of this.grenadeEvents) {
      if (type === 'burst') noise[grenade.thrower.team].push({
        position: grenade.position, height: 0, radius: grenade.kind === 'he' ? 36 : 18,
      })
    }
    if (this.device?.signal === 'plant' || this.device?.signal === 'defuse') {
      const user = this.device.operator
      if (user) noise[user.team].push({ source: user, position: user.position, height: .2, radius: 17 })
    }
    for (const bot of this.bots) {
      if (bot.health && bot.stepped && bot.body.pace > walkSpeed + .15 && bot.crouch < .5) {
        noise[bot.team].push({ source: bot, position: bot.position, height: .32, radius: 15 })
      }
    }
    // All bots hear the previous tick's reports together, independent of turn order.
    for (const { shooter, origin, shot } of this.gunfire) {
      noise[shooter.team].push({ source: shooter, position: { ...origin, y: shooter.position.y }, height: 1.4, radius: firearms[shot.weapon].noise })
    }
    this.gunfire.length = 0
    for (const { attacker, point, impact, surface } of this.strikes) {
      const y = attacker.position.y
      noise[attacker.team].push({ position: { ...point, y }, height: point.y - y, radius: impact || surface ? 12 : 6 })
    }
    this.strikes.length = 0
    if (human.health) this.cut(human, smoke)

    // Hits interrupt a burst immediately. Alternate initiative on simulation
    // ticks so the first squad in the deployment list doesn't win every tie.
    const reverse = Math.round(time / tick) % 2 === 1
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[reverse ? this.bots.length - 1 - i : i]!
      if (!bot.health || bot.still) continue
      const enemy = opposite(bot.team)
      const working = bot === operator
      const toss = this.tactics ? this.tactics.equipment(bot, time) : bot.inventory.stepGear(idleGear, time)
      if (toss) this.launch(toss, bot)
      const fire = bot.guard.step(world, smoke, working ? [] : this.squads[enemy], this.squads[bot.team],
        working ? [] : this.near(bot, noise[enemy]), time)
      this.cut(bot, smoke)
      if (!fire) continue
      const shot = this.shoot(bot.guard.gun.spec, fire.origin, fire.direction, bot)
      this.gunfire.push({ ...fire, shooter: bot, shot })
      const hurt = shot.wounds.find(({ victim }) => victim === human)
      if (hurt) this.wound = { source: fire.origin, time, damage: hurt.impact.damage }
    }
  }

  // Steps overhead are no reason to look at the ceiling. A sound only counts
  // on the same storey, or where it comes through an opening.
  private near(bot: Bot, noises: readonly Noise[]) {
    const divide = this.divide
    if (divide === undefined) return noises
    const { eye, position } = bot.body
    return noises.filter(({ position: p, height }) => p.y < divide === position.y < divide ||
      !trace(this.world, eye, { x: p.x - eye.x, y: p.y + height - eye.y, z: p.z - eye.z }, 0, 1))
  }

  private mark(victim: Fighter, killer: Fighter | undefined, weapon: Elimination['weapon'], impact: Impact, through = false) {
    victim.recordHit(killer, impact)
    victim.lastHit = this.time
    if (killer === this.human) this.blows.push({ victim, impact, through })
    if (victim instanceof Bot) victim.guard.flinch(this.time)
    if (victim.health) return
    this.tactics?.eliminated(victim.team, victim.slot)
    // A target keeps its gun for when it stands again.
    if (!(victim instanceof Bot && victim.still)) for (const stuff of victim.inventory.spill()) this.toss(victim, stuff, slip)
    // A thrower can already be holding a different weapon at detonation.
    this.eliminations.push({ killer, victim, weapon, headshot: impact.zone === 'head', through, time: this.time })
    if (killer === this.human) this.kills++
  }

  private updateGrenades() {
    this.grenadeEvents.length = 0
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const grenade = this.grenades[i]!
      const type = grenade.step(this.world, this.time)
      if (!type) continue
      if (type === 'expired') {
        this.grenades.splice(i, 1)
        continue
      }

      const event: GrenadeEvent = { type, grenade }
      const { thrower, position } = grenade
      if (type === 'burst' && grenade.kind === 'he') {
        for (const victim of this.squads[opposite(thrower.team)]) {
          if (!victim.health) continue
          const power = blastPower(this.world, position, victim.position)
          if (!power) continue
          const impact = victim.takeBlast(power)
          this.mark(victim, thrower, grenade.kind, impact)
          if (victim === this.human) this.wound = { source: position, time: this.time, damage: impact.damage }
          // Only the local thrower gets a hit marker and confirmation sound.
          if (thrower === this.human && (!event.impact || impact.damage > event.impact.damage)) event.impact = impact
        }
      } else if (type === 'burst' && grenade.kind === 'flash') {
        for (const fighter of this.roster) {
          if (fighter.health && (fighter === thrower || fighter.team !== thrower.team)) {
            fighter.flash(this.world, position, this.time)
          }
        }
      }
      this.grenadeEvents.push(event)
    }
  }

  private shoot(spec: WeaponSpec, eye: Point, dir: Point, shooter: Fighter): Shot {
    const { end, marks, hits } = fly(this.world, this.roster, shooter, eye, dir, spec.bullet)
    if (hits.length && shooter === this.human) this.hits++
    const wounds = hits.map(({ victim, zone, point, share, through }) => {
      const impact = victim.takeHit(zone, spec, share)
      this.mark(victim, shooter, spec.name, impact, through)
      return { victim, impact, point }
    })
    return { weapon: spec.name, end, marks, wounds }
  }
}
