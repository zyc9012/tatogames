import { ballRadius } from '../simulation/ball.ts'
import { halfWidth, heading, hoopDistance, hoopX, other } from '../simulation/court.ts'
import type { Prop } from '../simulation/props.ts'
import type { Match } from '../simulation/match.ts'
import { gravity, idle, type Input, type Player } from '../simulation/player.ts'
import { attacks, stance } from '../simulation/attacks.ts'
import { canTeamUp, flingTarget } from '../simulation/duo.ts'
import { stepUp } from '../simulation/moves.ts'
import { dunkHoop, dunkRange, expected, ready } from '../simulation/shooting.ts'

export type Level = 'chill' | 'scrappy' | 'ruthless'
interface Spot { x: number; z: number }

export interface Skill {
  // Seconds before answering a rival's jump.
  reaction: number
  // Standard deviation of the release, in seconds from the top of the jump.
  timing: number
  // Shoves and spins per second while a rival is within arm's reach.
  shove: number
  // Seconds the other side may keep the ball before both defenders close in on it.
  patience: number
  dodge: number
  // Chance to go up with a shooter or for a rebound.
  contest: number
  // Metres given to a handler outside, and the chance to step up and press instead.
  sag: number
  press: number
  // Chance to use a skill when the run-up allows it.
  flair: number
  // Chance, every few seconds, of going after a hoop on the other ladder.
  greed: number
  // Scales top speed.
  pace: number
}

export const skills: Record<Level, Skill> = {
  chill: { reaction: 0.4, timing: 0.12, shove: 0.3, patience: 10, dodge: 0.12, contest: 0.35, sag: 2.2, press: 0.2, flair: 0.3, greed: 0.08, pace: 0.88 },
  scrappy: { reaction: 0.26, timing: 0.08, shove: 0.7, patience: 8, dodge: 0.3, contest: 0.6, sag: 1.8, press: 0.35, flair: 0.5, greed: 0.16, pace: 0.96 },
  ruthless: { reaction: 0.15, timing: 0.045, shove: 1.3, patience: 6, dodge: 0.6, contest: 0.85, sag: 1.5, press: 0.5, flair: 0.75, greed: 0.26, pace: 1 },
}

// How often computer players fire a skill when they could, next to their usual flair. One
// goes in unless somebody stops it, so using every chance would decide most matches.
const restraint = 0.24

// Places to get open, as metres from the hoop and radians off the court's long axis.
const spots = [[1.8, 0.9], [1.8, -0.9], [4.3, 1], [4.3, -1], [6.7, 0.6], [6.7, -0.6], [6.8, 0]] as const

// Plays one player through the same buttons a person uses.
export class Brain {
  private match: Match
  private me: Player
  private skill: Skill

  // Seconds until the next decision, and until the next change of position off the ball.
  private wait = 0
  private roam = 0
  private spot: Spot = { x: 0, z: 0 }

  // Seconds spent holding the ball, and the expected points worth shooting for this time.
  private held = 0
  private wanted = 1
  private releaseAt = 0
  // Whether this shot goes for the top hoop, and whether it turns into a second jump at the rim.
  private high = false
  private climbing = false
  // Seconds since a rival went up, and whether this player has answered yet.
  private alert = 0
  private answered = false
  private onBall = false
  private pressing = false
  // Seconds the other side has kept hold of the ball.
  private waited = 0
  // Decided once per run-up.
  private showing: boolean | null = null
  // Seconds until the next thought of a raid, and whether one is on.
  private plotting = 0
  private raiding = false
  private climbs: boolean | null = null
  // Something from the crowd worth fetching, seconds until the next look for one, and
  // seconds spent with one in hand or underfoot.
  private toy: Prop | null = null
  private looking = 0
  private lugging = 0
  // Seconds left to reach a teammate and climb up, and seconds spent up there.
  private pairing = 0
  private up = 0

  constructor(match: Match, me: Player, skill: Skill) {
    this.match = match
    this.me = me
    this.skill = skill
  }

  think(dt: number): Input {
    const { match, me } = this
    const { ball, holder } = match
    this.wait -= dt
    this.roam -= dt
    this.waited = holder && holder.side !== me.side ? this.waited + dt : 0

    this.up = me.above || me.below ? this.up + dt : 0
    if (this.up) return this.tower(dt)

    // Inside a swim ring all there is to do is struggle, and keep running about.
    if (me.ring) return { ...this.go(holder && holder !== me ? holder : ball), shoot: this.chance(5, dt) }
    if (holder === me) return this.attack(dt)
    this.held = 0
    const pounce = this.pounce(dt)
    if (pounce) return pounce
    if (me.action === 'free' && !me.hoop && match.venue.brace(me) && this.chance(14 * this.skill.contest, dt)) return { ...idle, shoot: true }

    // A pass on its way comes before everything else.
    const passing = ball.flight === 'pass' && !ball.touched ? match.last : null
    if (passing?.side === me.side && passing !== me) return this.receive()
    const job = this.toyWith(dt) ?? this.hustle(dt)
    if (job) return job

    const side = holder?.side ?? passing?.side
    if (side === undefined) return this.chase(dt)
    if (side !== me.side) return this.defend(dt, holder ?? match.mate(passing!))
    return this.support(dt)
  }

  // Decides for both halves of a team-up: walk in, then dunk or be thrown at the hoop.
  private tower(dt: number): Input {
    const { match, me } = this
    const goal = { x: heading(me.side) * hoopX, z: 0 }
    if (match.holder !== me) return { ...idle, pass: this.up > 1.2 }

    const range = me.distance(goal)
    const walk = this.go({ x: goal.x - heading(me.side), z: 0 })
    if (range < 1.8) return { ...walk, shoot: true }
    const pressed = me.distance(this.nearest(me)) < 1.6
    const ready = this.up > 0.5 && flingTarget(match, me) !== null
    return { ...walk, shove: ready && this.chance(pressed ? 6 : range < 6 ? 2.2 : 0.8, dt) }
  }

  // Fetches and uses whatever the crowd has thrown in. Returns null to play on.
  private toyWith(dt: number): Input | null {
    const { match, me, skill } = this
    const { random, holder, claim } = match
    const rivals = match.rivals(me)
    const busy = holder && holder.side !== me.side ? holder : null
    this.lugging = me.prop || me.ride ? this.lugging + dt : 0
    // Only a fresh press counts, so tap rather than hold.
    const tap = Math.floor(match.time * 8) % 2 === 0

    if (me.ride) {
      // Run down whoever has the ball, and get off when there is nobody left to chase.
      const prey = busy ?? (holder ? null : this.nearest(me))
      if (!prey || claim || this.lugging > 7) return { ...idle, x: Math.sin(me.facing), z: Math.cos(me.facing), pass: tap }
      const ahead = { x: prey.x + prey.vx * 0.3, z: prey.z + prey.vz * 0.3 }
      return this.go(ahead, { shove: !me.cooldown && Math.abs(me.offAxis(prey)) < 0.3 && this.chance(1.5, dt) })
    }

    if (me.prop?.kind === 'parasol') {
      const end = heading(other(me.side))
      const spot = { x: end * (hoopX - 2.6), z: me.z < 0 ? -0.7 : 0.7 }
      if (me.action === 'shoot') return { ...idle, shoot: me.t < this.releaseAt }
      const open = match.stack(other(me.side)).some(hoop => !hoop.shut)
      if (!open || this.lugging > 9) return { ...idle, pass: tap }
      if (me.action !== 'free' || me.distance({ x: end * hoopX, z: 0 }) > 3.6) return this.go(spot)
      this.releaseAt = me.apex + random.normal() * skill.timing
      return this.go(spot, { shoot: true })
    }

    if (me.prop) {
      const prey = busy ?? this.nearest(me)
      const near = me.distance(prey)
      if (this.lugging > 6) return { ...idle, pass: tap }
      const lined = near > 0.9 && near < 4.5 && Math.abs(me.offAxis(prey)) < 0.4 && prey.standing && !prey.shield && !prey.ring
      return this.go(prey, { shoot: lined && tap && this.chance(12, dt) })
    }

    this.looking -= dt
    if (this.looking <= 0) {
      this.looking = random.between(0.8, 1.6)
      const near = match.props.list.filter(prop => prop.still && me.distance(prop) < 6 && this.wants(prop))
      this.toy = random.next() < 0.25 + skill.flair * 0.5 ? near[0] ?? null : null
    }
    const { toy } = this
    const nearer = toy && match.mate(me).distance(toy) < me.distance(toy)
    if (!toy?.still || nearer || me.action !== 'free' || me.hoop || claim) return null
    // Whoever guards the ball only goes for something right beside them.
    if (busy && this.onBall && me.distance(toy) > 1.6) return null
    // Leave a loose ball to nobody.
    if (!holder && me.distance(match.ball) < Math.min(...rivals.map(rival => rival.distance(match.ball))) + 1) return null
    return this.go(toy, { pass: me.distance(toy) < 0.7 && tap })
  }

  // An air bed by the hoops this player shoots at is more use where it is.
  private wants(prop: Prop) {
    return prop.kind !== 'airbed' || prop.x * heading(this.me.side) < 3
  }

  // Attacks that only fit a moment: coming down beside a rival, or out of a crouch next to one.
  private pounce(dt: number): Input | null {
    const { match, me, skill } = this
    const falling = me.action === 'jump' && me.vy < 0 && match.holder !== null
    if (me.cooldown || me.hoop || !(falling || (me.action === 'free' && me.crouch > 0))) return null

    const rival = this.nearest(me)
    const { reach, arc } = attacks[me.traits.attacks[stance(me)]]
    if (!rival.standing || rival.shield || me.distance(rival) > reach || Math.abs(me.offAxis(rival)) > arc) return null
    return this.chance(skill.shove * 3, dt) ? this.go(rival, { shove: true }) : null
  }

  // Whether the teammate is the person playing. They may be busy with plans of
  // their own, so their partner covers any job they are not already on top of.
  private get partnered() {
    const { match, me } = this
    return match.plays(match.mate(me))
  }

  // What the person wants from this player, if they are on the same side.
  private get plan() {
    return this.partnered ? this.match.orders[this.me.side] : 'free'
  }

  // Whether this player should bring the ball in after a basket.
  private get fetching() {
    const { match, me } = this
    const gap = match.mate(me).distance(match.ball)
    return this.partnered ? gap > 1.5 : me.distance(match.ball) + (me.index % 2 ? 0.01 : 0) < gap
  }

  // Runs onto a pass. A person's player does this too until they steer it.
  receive(): Input {
    const { ball } = this.match
    for (let t = 0; t < 1.2; t += 0.05) {
      const point = ball.at(t)
      if (point.y < this.me.traits.height && this.me.distance(point) < this.me.topSpeed * t + 0.4) return this.go(point)
    }
    return this.go(ball.at(0.4))
  }

  private chance(perSecond: number, dt: number) {
    return this.match.random.next() < perSecond * dt
  }

  // Whether it is safe to run: nobody sprints over a slippery floor they can see.
  private get dry() {
    const { venue } = this.match
    const { x, z, vx, vz } = this.me
    return !venue.slick({ x, z }) && !venue.slick({ x: x + vx * 0.25, z: z + vz * 0.25 })
  }

  // Runs to anything far away, walks the last stretch and eases off at the end.
  private go(to: Spot, press: Partial<Input> = {}): Input {
    const distance = this.me.distance(to)
    const effort = distance < 0.12 ? 0 : Math.min(1, distance / 0.5) / distance
    const input = { ...idle, x: (to.x - this.me.x) * effort, z: (to.z - this.me.z) * effort, run: distance > 1.5 && this.dry, ...press }
    return this.careful(input)
  }

  // Holds back where the court is about to do something nasty on the way.
  private careful(input: Input): Input {
    return this.me.action === 'free' && this.match.venue.wait(this.me, input) ? { ...input, x: 0, z: 0, run: false } : input
  }

  private nearest(to: Player) {
    return this.match.rivals(to).reduce((a, b) => to.distance(a) < to.distance(b) ? a : b)
  }

  private attack(dt: number): Input {
    const { match, me, skill } = this
    const { random } = match
    if (this.held === 0) this.wanted = random.between(0.75, 1.25) - (this.plan === 'attack' ? 0.3 : 0)
    this.held += dt

    // The person gets the ball when they call for it, even out of a jump shot.
    const mate = match.mate(me)
    const able = me.action === 'free' || me.action === 'shoot' || me.action === 'jump'
    if (this.partnered && match.calling(me.side) && mate.standing && able) return { ...idle, pass: true }
    if (me.action === 'shoot') {
      const again = this.climbing && me.t > me.peak * 0.7 && stepUp(match, me) !== null
      return { ...idle, z: this.high ? -1 : 0, shoot: me.t < this.releaseAt, shove: again }
    }

    const hoop = { x: heading(me.side) * hoopX, z: 0 }
    const range = me.distance(hoop)
    const guard = this.nearest(me)
    const gap = guard.standing ? me.distance(guard) : 9
    // Go by way of a spot worth shooting from, if the court has one close enough.
    const bed = match.props.list.find(prop => prop.kind === 'airbed' && prop.still && !this.wants(prop) && me.distance(prop) < 3.6)
    const prize = match.venue.prize(me) ?? bed ?? null
    const run = this.drive(prize && me.distance(prize) > 0.4 && this.held < 5 ? prize : hoop)
    // Anyone thrown up by the drain with the ball goes for the top board.
    if (me.action === 'jump' && me.soaring) return { ...run, shoot: me.vy < 6 }
    if (me.action !== 'free') return run

    // With nothing to shoot at, keep the ball safe while a teammate fetches a hoop.
    if (!match.stack(me.side).length) return this.drive({ x: heading(me.side) * 3, z: me.z < 0 ? -3.5 : 3.5 })

    const threatened = gap < 1.3 && !guard.cooldown && Math.abs(guard.offAxis(me)) < 1
    if (threatened && !me.cooldown && this.chance(skill.dodge, dt)) return { ...run, shove: true }
    if (!me.primed) this.showing = null
    else if (ready(match, me)) {
      this.showing ??= this.useful && random.next() < skill.flair * restraint
      if (this.showing) return { ...run, shoot: true }
    }
    if (this.wait > 0) return run
    this.wait = 0.12
    if ((match.venue.springs(me) || match.props.springs(me)) && random.next() < 0.5) return { ...run, shoot: true }

    const shoot = () => {
      this.releaseAt = me.apex + random.normal() * skill.timing * (1 + 0.8 * match.venue.murk)
      this.climbing = range < 3.2 && random.next() < skill.flair
      return { ...run, shoot: true }
    }

    // Finish at the rim.
    const open = match.lane(me, hoop)
    if (dunkHoop(match, me) && range < dunkRange(me) - 0.1 && (open > 0.7 || random.next() < 0.3 + 0.15 * this.held)) return shoot()

    const space = mate.distance(this.nearest(mate))
    const near = hoopDistance(me.side, mate.x, mate.z)
    const [low, high] = [expected(match, me, false), expected(match, me, true)]
    const own = Math.max(low, high)
    this.high = high > low
    const busy = !mate.standing || mate.hoop !== null || mate.ring !== null || mate.action === 'grab'
    const theirs = space < 1.2 || busy ? 0 : near < 3.2 ? 1.8 : Math.max(expected(match, mate, false), expected(match, mate, true))
    const clear = match.lane(me, mate) > 0.7 && !match.venue.screened(me, mate)
    // Look for the person first, so that they are never just watching.
    const share = this.partnered ? 0.4 : 0
    if (clear && this.held > 0.4 && theirs > 0 && theirs + share > own + (gap < 1.3 ? 0 : 0.3) && random.next() < 0.3 + share / 2) return { ...run, pass: true }

    // Take an open look, and a worse one the longer the possession drags on.
    if (gap > 1.15 && own > this.wanted - 0.1 * this.held) return shoot()
    if (this.held > 6 && range < 7.5) return shoot()
    return run
  }

  // A skill that only troubles the rivals needs some of them close by.
  private get useful() {
    const { match, me } = this
    return me.traits.skill !== 'pollen' || match.rivals(me).some(rival => rival.standing && me.distance(rival) < 4.2)
  }

  // Heads for a point while sliding around anyone standing in the way.
  private drive(to: Spot): Input {
    const { me } = this
    const distance = Math.max(0.01, me.distance(to))
    const ux = (to.x - me.x) / distance
    const uz = (to.z - me.z) / distance
    let x = ux
    let z = uz

    for (const rival of this.match.rivals(me)) {
      const near = me.distance(rival)
      if (!rival.standing || near > 2.6 || near > distance) continue

      const ahead = ((rival.x - me.x) * ux + (rival.z - me.z) * uz) / near
      if (ahead < 0) continue

      // Go past on the side the rival leaves open, unless that leads into a wall.
      // (-uz, ux) points to the runner's side, so its sign picks which way to slide.
      let side = (rival.x - me.x) * uz - (rival.z - me.z) * ux > 0 ? 1 : -1
      if (Math.abs(me.z) > halfWidth - 1.1) side = me.z * ux > 0 ? -1 : 1
      const weight = (2.6 - near) / 2.6 * 1.1 * ahead
      x -= uz * side * weight
      z += ux * side * weight
    }

    // Give trouble a wide berth.
    const danger = this.match.venue.danger(me)
    const near = danger ? me.distance(danger) : Infinity
    if (danger && near < danger.reach) {
      x += (me.x - danger.x) / (near || 1) * 1.6
      z += (me.z - danger.z || 0.1) / (near || 1) * 1.6
    }

    const length = Math.hypot(x, z) || 1
    // Sprint into open floor, and slow to a walk to pick a way past a defender.
    const run = (distance > 6 || this.match.lane(me, to) > 0.9) && this.dry
    return this.careful({ ...idle, x: x / length, z: z / length, run })
  }

  // Finds open space while a teammate has the ball.
  private support(dt: number): Input {
    const { match, me, skill } = this
    const from = match.holder ?? match.last ?? me
    const guard = me.distance(this.nearest(me))
    // Someone told to guard waits behind the play, ready for a turnover.
    if (this.plan === 'guard') return this.go({ x: Math.min(4, Math.max(-4, from.x * 0.5 - heading(me.side) * 2)), z: -from.z * 0.3 })

    // Now and then run up to climb on, or be climbed on. A person decides that for themselves.
    this.pairing -= dt
    if (this.pairing > 0 && match.holder) {
      return this.go(match.holder, { pass: canTeamUp(match, me) && Math.floor(match.time * 8) % 2 === 0 })
    }

    if (this.roam <= 0 || (guard < 0.9 && this.roam < 0.6)) {
      this.roam = match.random.between(1, 1.9)
      const range = Math.abs(from.x - heading(me.side) * hoopX)
      if (!this.partnered && range < 8 && match.random.next() < skill.flair * 0.3) this.pairing = 1.5
      let best = -Infinity

      for (const [range, angle] of this.plan === 'attack' ? spots.slice(0, 4) : spots) {
        const x = heading(me.side) * (hoopX - range * Math.cos(angle))
        const z = range * Math.sin(angle)
        const space = Math.min(...match.rivals(me).map(rival => rival.distance({ x, z })))
        const apart = Math.hypot(from.x - x, from.z - z)
        const value = Math.min(3, space) * 0.6 + Math.min(1.6, match.lane(from, { x, z })) * 0.5 -
          Math.max(0, 3 - apart) * 0.6 - me.distance({ x, z }) * 0.05 + match.random.next() * 0.7

        if (value <= best) continue
        best = value
        this.spot = { x, z }
      }
    }

    return this.go(this.spot)
  }

  private defend(dt: number, handler: Player): Input {
    const { match, me, skill } = this
    const { random } = match
    const mate = match.mate(me)
    const goal = { x: heading(handler.side) * hoopX, z: 0 }
    const range = handler.distance(goal)
    if (handler.action === 'charge') return this.sidestep(dt, handler)
    // Told to attack, stay up the court for a long pass until the ball gets near the hoop.
    if (this.plan === 'attack' && range > 7 && me.distance(handler) > 2.5) return this.go({ x: heading(me.side) * 4, z: me.z < 0 ? -2.2 : 2.2 })

    // Stay between the ball and the hoop. Outside, mostly give ground and sometimes press.
    if (this.roam <= 0) {
      this.roam = random.between(0.8, 1.5)
      this.pressing = random.next() < skill.press
    }
    const gap = Math.min(range * 0.5, range < 4 || this.pressing ? 0.8 : skill.sag)
    const front = {
      x: handler.x + (goal.x - handler.x) / Math.max(range, 0.01) * gap,
      z: handler.z + (goal.z - handler.z) / Math.max(range, 0.01) * gap,
    }

    // The closer defender takes the ball. Favor whoever already has it, so they don't swap back and forth.
    const lead = mate.distance(front) - me.distance(front) + (this.onBall ? 0.7 : -0.7)
    this.onBall = !mate.standing || lead > 0 || (Math.abs(lead) < 0.7 && me.index < mate.index && !this.onBall && lead > -0.05)

    const rising = handler.action === 'shoot' || handler.action === 'dunk'
    if (!rising) {
      this.alert = 0
      this.answered = false
    } else {
      this.alert += dt
      const close = me.distance(handler) < (handler.action === 'dunk' ? 2 : 1.35) || (handler.action === 'dunk' && me.distance(goal) < 1.5)
      if (this.alert > skill.reaction && !this.answered) {
        this.answered = true
        if (close && random.next() < skill.contest) return this.go(handler, { shoot: true })
      }
    }

    // Someone who sits on the ball gets trapped, which leaves their teammate open. Both
    // defenders walk straight in, because stepping back to a spot would turn them away.
    const trap = Math.min(1, Math.max(0, (this.waited - skill.patience) / 4))
    const inReach = me.distance(handler) < 1.05 && Math.abs(me.offAxis(handler)) < 0.9
    if (inReach && !me.cooldown && !handler.shield && handler.action !== 'spin' && this.chance(skill.shove * (1 + 5 * trap), dt)) {
      return this.go(handler, { shove: true })
    }
    if (trap) return this.go(handler)
    if (this.onBall) return this.go(front)
    // Told to guard, stand in front of the hoop rather than follow the other rival out.
    if (this.plan === 'guard') {
      const deep = Math.min(range * 0.5, 2.2) / Math.max(range, 0.01)
      return this.go({ x: goal.x + (handler.x - goal.x) * deep, z: goal.z + (handler.z - goal.z) * deep })
    }

    // Off the ball, shade between the other rival and the hoop, or help when the lane is open.
    const mark = match.mate(handler)
    if (range < 5 && match.lane(handler, goal) > 0.9) {
      return this.go({ x: goal.x + (handler.x - goal.x) * 0.45, z: goal.z + (handler.z - goal.z) * 0.45 })
    }
    return this.go({
      x: mark.x + (goal.x - mark.x) * 0.32 + (handler.x - mark.x) * 0.14,
      z: mark.z + (goal.z - mark.z) * 0.32 + (handler.z - mark.z) * 0.14,
    })
  }

  // Looks after the hoops when nothing about the ball is more urgent. Returns null to play on.
  private hustle(dt: number): Input | null {
    const { match, me, skill } = this
    const { random, holder, claim } = match
    const mate = match.mate(me)
    const home = heading(me.side)

    if (me.action === 'grab') {
      this.climbs ??= random.next() < skill.flair
      return { ...idle, pass: true, shoot: this.climbs && me.t > 0.3 }
    }
    this.climbs = null

    // Carry a hoop home and throw it on from close in.
    if (me.hoop) {
      this.raiding = false
      if (me.action === 'shoot') return { ...idle, shoot: me.t < this.releaseAt }
      const spot = this.go({ x: home * (hoopX - 2.2), z: me.z < 0 ? -0.6 : 0.6 })
      if (me.action !== 'free' || me.distance({ x: home * hoopX, z: 0 }) > 3) return spot
      this.releaseAt = me.apex + random.normal() * skill.timing
      return { ...spot, shoot: true }
    }

    // Someone still has to bring the ball in after a basket, and guard whoever has it.
    if (claim?.side === me.side && this.fetching) return null
    const defending = holder !== null && holder.side !== me.side
    const tied = defending && this.onBall

    // Knock down anyone pulling at the hoops or running off with one.
    const thief = match.rivals(me).find(rival => rival.action === 'grab' || rival.hoop)
    if (thief && !tied && me.action === 'free' && me.distance(thief) < (this.plan === 'guard' ? 14 : 4 + 10 * skill.press)) {
      const inReach = me.distance(thief) < 1.05 && Math.abs(me.offAxis(thief)) < 0.9
      return this.go(thief, { shove: inReach && !me.cooldown && this.chance(skill.shove * 2.5, dt) })
    }

    const left = match.stack(me.side).length
    const short = left <= 1
    const fallen = match.hoops.filter(hoop => hoop.loose && hoop.due <= 0 && hoop.y < 0.7)
      .sort((a, b) => me.distance(a) - me.distance(b))[0]
    const free = fallen && (this.partnered ? mate.distance(fallen) > 1.5 : me.distance(fallen) <= mate.distance(fallen))
    if (fallen && free && me.action === 'free' && !mate.hoop &&
      me.distance(fallen) < (this.plan === 'fetch' ? 22 : tied ? 1.4 : short ? 14 : 5.5)) return this.go(fallen, { pass: me.distance(fallen) < 0.7 })

    // Raid the other ladder now and then, and more keenly when running out of hoops.
    this.plotting -= dt
    if (this.plotting <= 0) {
      this.plotting = random.between(2, 3.5)
      const greed = this.plan === 'guard' ? 0 : this.plan === 'fetch' ? 0.35 : skill.greed
      const keen = random.next() < greed * (short ? 4 : 1)
      this.raiding = match.stack(other(me.side)).length > 0 && (!left || keen)
    }
    // A side with no hoops cannot score, so one player goes even while the other has the ball.
    if (!this.raiding || claim) return null
    if (this.plan !== 'fetch' && (tied || (holder?.side === me.side && left))) return null
    if (me.action === 'jump') return { ...idle, pass: true }
    const ladder = { x: -home * (hoopX - 0.5), z: 0 }
    // Let go of the button between tries, because only a fresh press counts.
    return this.go(ladder, { pass: me.distance(ladder) < 0.6 && Math.floor(match.time * 5) % 2 === 0 })
  }

  // Gets out of the way of a charge, then shoves it from the side, where it has no guard.
  private sidestep(dt: number, handler: Player): Input {
    const { me, skill } = this
    this.alert += dt
    if (this.alert < skill.reaction) return idle

    const side = Math.sin(handler.offAxis(me)) * handler.distance(me)
    if (me.distance(handler) < 1.1 && Math.abs(side) > 0.6 && !me.cooldown && this.chance(skill.shove * 6, dt)) {
      return this.go(handler, { shove: true })
    }
    const away = side < 0 ? -1.4 : 1.4
    return this.go({ x: me.x + Math.cos(handler.facing) * away, z: me.z - Math.sin(handler.facing) * away })
  }

  // Seconds until this player could get a hand to the free ball, and where.
  private meeting(player: Player) {
    const { ball } = this.match
    for (let t = 0; t < 2; t += 0.1) {
      const point = ball.at(t)
      if (point.y < player.traits.height * 1.05 + ballRadius && player.distance(point) < player.topSpeed * t + 0.45) return { t, point }
    }
    return { t: 2 + player.distance(ball) / 10, point: { x: ball.x, z: ball.z } }
  }

  private chase(dt: number): Input {
    const { match, me, skill } = this
    const { ball, claim } = match
    const mate = match.mate(me)

    // After conceding, one player collects the ball and the other heads up the court.
    if (claim) {
      if (claim.side === me.side) {
        return this.fetching ? this.go(this.meeting(me).point) : this.go({ x: heading(me.side) * 2, z: me.index % 2 ? 2.4 : -2.4 })
      }
      return this.go({ x: heading(other(me.side)) * (hoopX - 3), z: me.index % 2 ? 1.2 : -1.2 })
    }

    // Step into the path of a shot along the floor, to pick it off low down.
    if (ball.leg && ball.leg.to.y < 1 && match.shot?.by.side !== me.side) {
      const { to } = ball.leg
      const [dx, dz] = [to.x - ball.x, to.z - ball.z]
      const along = Math.min(1, Math.max(0, ((me.x - ball.x) * dx + (me.z - ball.z) * dz) / (dx * dx + dz * dz || 1)))
      const spot = { x: ball.x + dx * along, z: ball.z + dz * along }
      if (me.distance(spot) < 1.1) return this.go(spot)
    }

    // A Cloudburst hangs long enough to get under the hoop and go up as it drops.
    if (match.shot?.skill === 'cloudburst' && !ball.touched) {
      const end = heading(match.shot.by.side) * hoopX
      const top = me.traits.height * 1.27 + me.jumpSpeed ** 2 / (2 * gravity) + 1
      const due = match.shot.by.side !== me.side && ball.vy < 0 && ball.at(me.apex).y < top && me.distance({ x: end, z: 0 }) < 0.9
      return this.go({ x: end - Math.sign(end) * 0.45, z: me.index % 2 ? 0.4 : -0.4 }, { shoot: due && this.chance(1 + 8 * skill.contest, dt) })
    }

    // Box out in front of the rim while a shot is in the air.
    if (ball.flight === 'shot' && !ball.touched) {
      const end = Math.sign(ball.vx) || 1
      return this.go({ x: end * (hoopX - 1.3), z: me.index % 2 ? 1.1 : -1.1 })
    }

    const mine = this.meeting(me)
    const theirs = this.meeting(mate)
    const first = mine.t < theirs.t + (this.partnered ? 0.5 : 0) || (mine.t === theirs.t && me.index < mate.index)

    // Leave the floor so that the top of the jump meets the falling ball.
    const peak = me.traits.height * 1.27 + ballRadius + me.jumpSpeed ** 2 / (2 * gravity)
    const falling = ball.vy < 0 && ball.y > me.traits.height * 1.05 + ballRadius && ball.at(me.apex).y < peak - 0.1
    if (falling && me.distance(ball.at(me.apex)) < 0.8 && this.chance(2 + 14 * skill.contest, dt)) return this.go(ball, { shoot: true })

    // A rebound that falls too short of the first jump can still be met with the second.
    if (me.action === 'jump' && !me.leapt && me.vy < 2 && me.distance(ball) < 0.9 && ball.y > me.reach &&
      ball.at(0.3).y < me.secondLift + me.traits.height * 1.27 && this.chance(9 * skill.contest, dt)) return this.go(ball, { shoot: true })

    const rival = this.nearest(me)
    if (rival.standing && !rival.shield && !me.cooldown && me.distance(rival) < 1 && me.distance(ball) > 0.9 &&
      Math.abs(me.offAxis(rival)) < 0.9 && this.chance(skill.shove * 0.6, dt)) return this.go(rival, { shove: true })

    if (first || mine.t < 0.7) return this.go(mine.point)
    const back = heading(other(me.side)) * hoopX
    return this.go({ x: ball.x + (back - ball.x) * 0.4, z: ball.z * 0.5 })
  }
}
