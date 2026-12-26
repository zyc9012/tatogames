import { Brain, skills, type Level } from '../ai/brain.ts'
import type { Venue } from '../maps/venue.ts'
import { venues } from '../maps/venues.ts'
import { attacks, connects, crouch, strike } from './attacks.ts'
import { Ball, ballRadius } from './ball.ts'
import { halfLength, halfWidth, heading, hoopX, other, type Side } from './court.ts'
import { follow, share, teamUp } from './duo.ts'
import { groove, longArms, tremor, wearer, type GearId } from './gear.ts'
import { dangle, emptyHands, grab, handOffer, lift, moveHoops, shed, strain, throwHoop } from './handling.ts'
import { boardCount, hangHoops, worth, type Hoop } from './hoops.ts'
import { airShot, boost, jumpAgain, leapAt, pass, plan, release, shoot, spin } from './moves.ts'
import { idle, Player, playerRadius, type Input } from './player.ts'
import { Props, type PropKind } from './props.ts'
import { Random } from './random.ts'
import { roster, teams, type CourtId, type PlayerId, type SkillId, type TeamId } from './roster.ts'
import { ready } from './shooting.ts'
import { rush, useSkill } from './skills.ts'
import { headStart, loft, type TwistId } from './twists.ts'

export const step = 1 / 120
export const countdown = 3

export type CueType =
  'count' | 'tip' | 'bounce' | 'wall' | 'rim' | 'board' | 'jump' | 'hop' | 'land' | 'stomp' | 'pass' | 'lob' | 'catch' |
  'shoot' | 'leap' | 'swish' | 'score' | 'stack' | 'dunk' | 'cannonball' | 'lunge' | 'hit' | 'strip' | 'slam' |
  'spin' | 'ankles' | 'block' | 'steal' | 'rebound' | 'step' | 'skill' | 'skim' | 'sneeze' | 'bag' | 'encore' | 'toll' | 'scorch' | 'loose' | 'lift' | 'toss' | 'grab' | 'clank' |
  'hung' | 'stolen' | 'gurgle' | 'geyser' | 'seesaw' | 'stir' | 'gust' | 'flap' | 'bell' | 'turn' | 'hiss' | 'steam' | 'sprout' | 'torn' | 'shush' | 'lights' | 'topple' | 'rattle' | 'trap' | 'vanish' | 'limelight' | 'tock' | 'chime' | 'strike' |
  'incoming' | 'thud' | 'take' | 'hurl' | 'ringed' | 'wriggle' | 'freed' | 'plugged' | 'popped' | 'boing' | 'burst' | 'teamup' | 'fling' | 'mount' | 'boost' | 'crash' | 'wreck' | 'fetched' | 'launch' | 'flood' | 'slip' | 'prick' | 'tune' | 'half' | 'overtime' | 'buzzer'

// Something the view, sound or HUD may react to. `power` depends on the type:
// an impact speed, or 1 for a perfect release and for a Cannonball take-off.
// `far` marks a basket from outside the arc.
export interface Cue { type: CueType; x: number; y: number; z: number; power: number; player: Player | null; points: number; hoops: number; prop?: PropKind; far?: boolean }

export interface Setup {
  home?: TeamId
  away?: TeamId
  court?: CourtId
  level?: Level
  seed?: number
  // Seconds in each half.
  seconds?: number
  halves?: 1 | 2
  // Without a person playing, all four are computer players.
  human?: boolean
  // Which of the home pair the person plays, for the whole match.
  pick?: 0 | 1
  // The players of several people, by index, instead of just the one above.
  people?: readonly number[]
  // Whether the crowd throws things in.
  props?: boolean
  // Who plays for the home side, if it is not the usual pair.
  pair?: readonly [PlayerId, PlayerId]
  // What each player wears, by index.
  gear?: readonly (readonly GearId[])[]
  twist?: TwistId | null
}

// What the person has asked their teammate to do.
export const plans = ['free', 'attack', 'guard', 'fetch'] as const
export type Plan = typeof plans[number]

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value))

export type Press = Pick<Input, 'shoot' | 'pass' | 'shove'>
const none: Press = { shoot: false, pass: false, shove: false }

export class Match {
  players: readonly Player[]
  // Everyone who has been swapped out, for the results.
  readonly bench: Player[] = []
  readonly ball = new Ball()
  readonly hoops: readonly Hoop[] = hangHoops()
  readonly venue: Venue
  readonly props: Props
  readonly random: Random
  // The index of each person's player, first person first. These never change, whoever
  // has the ball, and an empty list leaves it all to the computer.
  readonly people: readonly number[]
  readonly home: TeamId
  readonly away: TeamId
  readonly court: CourtId
  readonly twist: TwistId | null

  readonly score: [number, number] = [0, 0]
  readonly halves: number
  private readonly seconds: number
  half = 1
  // Between the halves, until the second one is started.
  interval = false

  // Seconds of play, negative during the countdown.
  time = -countdown
  clock = 0
  overtime = false
  winner: Side | null = null

  // When somebody on each side last called for a pass, and what they want from a
  // teammate the computer plays.
  readonly called: [number, number] = [-Infinity, -Infinity]
  readonly orders: [Plan, Plan] = ['free', 'free']
  holder: Player | null = null
  last: Player | null = null
  shot: { by: Player; value: number; late: number; skill: SkillId | null; bonus?: number } | null = null
  oop: { player: Player; hoop: Hoop; at: number } | null = null
  // A ball on its way down through the hoops, scoring for each one it passes.
  private tally: { side: Side; by: Player | null; value: number; hoops: number; bonus: number } | null = null
  // After a basket only the side that conceded may pick the ball up.
  claim: { side: Side; until: number } | null = null

  // Until when a red-hot ball burns the other side's hands.
  hot = -Infinity
  // Second tries left for the shot in the air.
  encores = 0
  // Sandbags on their way down, with the seconds until they land.
  bags: { x: number; z: number; left: number; by: Player }[] = []
  // The side slowed to half speed, and until when.
  drag: { side: Side; until: number } | null = null

  // The last teammate to complete a pass, for assists.
  private feed: { from: Player; to: Player; until: number } | null = null
  private readonly level: Level
  private brains: Brain[]
  private before: Press[]
  // What each person holds down, and the presses the simulation has yet to see, by index.
  private inputs: Input[] = []
  private taps: Press[] = []
  private tossed = false

  // Real seconds not yet simulated, and the share of a step owed in slow motion.
  private real = 0
  private owed = 0
  // Real seconds left of a freeze that sells an impact.
  private stall = 0
  private cues: Cue[] = []

  constructor({ home = 'puddle', away = home === 'deep' ? 'puddle' : 'deep', court = 'lido', level = 'scrappy', seed = 1, seconds = 90, halves = 2, human = true, pick = 0, people = human ? [pick] : [], props = true, pair = teams[home], gear = [], twist = null }: Setup = {}) {
    this.home = home
    this.away = away
    this.court = court
    this.people = people
    this.level = level
    this.twist = twist
    this.random = new Random(seed)
    this.venue = new venues[court](seed)
    this.props = new Props(court, seed, props)
    this.ball.wind = this.venue.wind
    this.seconds = twist === 'brisk' ? Math.min(seconds, 60) : seconds
    this.halves = halves
    if (twist === 'behind') this.score[1] = headStart

    this.players = [...pair, ...teams[away]].map((id, i) => this.field(i, id, gear[i]))
    this.brains = this.players.map(player => this.coach(player))
    this.before = this.players.map(() => none)

    this.props.fan = wearer(this.players, 'ticket')
    if (twist === 'market') this.props.stockUp(4, 0.35)
    else if (this.props.fan) this.props.stockUp(3, 0.6)
    this.lineUp()
  }

  private field(index: number, id: PlayerId, gear?: readonly GearId[]) {
    const player = new Player(index, index < 2 ? 0 : 1, roster[id], gear)
    if (player.side === 1 && !this.joined(1)) player.pace = skills[this.level].pace
    if (this.twist === 'spring') player.spring = 1.2
    return player
  }

  private coach(player: Player) {
    return new Brain(this, player, skills[this.joined(player.side) ? 'scrappy' : this.level])
  }

  // Swaps somebody out between the halves. Whoever comes on puts on the same gear.
  substitute(index: number, id: PlayerId) {
    const old = this.players[index]!
    if (old.traits.id === id) return
    const player = this.field(index, id, old.gear)
    this.bench.push(old)
    this.players = this.players.map(other => other === old ? player : other)
    this.brains = this.players.map(other => this.coach(other))
    this.props.fan = wearer(this.players, 'ticket')
  }

  // Gets ready for a tip-off, normally with every hoop back on its own ladder.
  private lineUp() {
    for (const side of [0, 1] as const) {
      const pair = this.players.filter(player => player.side === side)
      const [jumper, guard] = pair[0]!.traits.height > pair[1]!.traits.height ? pair : pair.reverse()
      jumper!.line(-heading(side) * 0.85, 0)
      guard!.line(-heading(side) * 3.4, heading(side) * 1.7)
    }
    this.props.clear()
    for (const hoop of this.hoops) {
      if (this.twist !== 'stay' || this.half === 1) hoop.hang(hoop.home)
      else if (hoop.carrier) hoop.release(0, 0, 0)
    }

    Object.assign(this.ball, { x: 0, y: ballRadius, z: 0, vx: 0, vy: 0, vz: 0 })
    this.ball.release('loose')
    this.holder = this.last = this.shot = this.oop = this.tally = this.claim = this.feed = this.drag = null
    this.called.fill(-Infinity)
    this.hot = -Infinity
    this.encores = 0
    this.bags = []
    this.tossed = false
    this.time = -countdown
    this.clock = this.seconds
  }

  startSecondHalf() {
    this.half = 2
    this.interval = false
    this.venue.calm()
    this.lineUp()
  }

  // Whether nobody can score or act: at half-time and after the final buzzer.
  get stopped() {
    return this.interval || this.winner !== null
  }

  get live() {
    return this.time >= 0 && !this.stopped
  }

  // Half speed while a Cannonball is on the way up.
  get slow() {
    return this.players.some(p => p.leap?.cannonball && p.t < p.leap.seconds * 0.7)
  }

  // Seconds the drawn frame is ahead of the last simulated step.
  get lag() {
    return this.stall > 0 ? 0 : this.owed * step + this.real * (this.slow ? 0.5 : 1)
  }

  // The hoops a side can score in, from the lowest up.
  stack(side: Side) {
    return this.hoops.filter(hoop => hoop.perch?.side === side).sort((a, b) => a.y - b.y)
  }

  // The hoop a shot goes for: the highest of all, or the upper one on the lowest board in use.
  target(side: Side, high: boolean) {
    const all = this.stack(side)
    // Nobody aims at a hoop that is shut while another is open.
    const open = all.filter(hoop => !hoop.shut)
    const stack = open.length ? open : all
    const board = high ? stack.at(-1)?.perch!.board : stack[0]?.perch!.board
    return stack.filter(hoop => hoop.perch!.board === board).at(-1) ?? null
  }

  // How high to shoot. Without a hoop there is only the boards to aim at.
  aim(side: Side, high: boolean) {
    return this.target(side, high)?.y ?? 3.6
  }

  // Extra points for a basket that starts at this hoop.
  perk(hoop: Hoop) {
    return this.twist === 'lofty' && hoop.perch?.board === boardCount - 1 ? loft : 0
  }

  // A call stands for a moment, in case the ball is still on its way to the teammate.
  calling(side: Side) {
    return this.time - this.called[side] < 1.2
  }

  // Whether a player is moving at half speed.
  dragged(player: Player) {
    return this.drag !== null && player.side === this.drag.side && this.time < this.drag.until
  }

  // Whether a person plays this player.
  plays(player: Player) {
    return this.people.includes(player.index)
  }

  // Whether anybody plays for a side. Computer players help people out at an even level.
  joined(side: Side) {
    return this.people.some(index => (index < 2 ? 0 : 1) === side)
  }

  // Remembers who set up a basket that may be about to happen.
  credit(from: Player, to: Player) {
    this.feed = { from, to, until: this.time + 4 }
  }

  rivals(player: Player) {
    return this.players.filter(p => p.side !== player.side)
  }

  mate(player: Player) {
    return this.players.find(p => p.side === player.side && p !== player)!
  }

  // Distance of the closest standing rival from the line between two players.
  lane(from: Player, to: { x: number; z: number }) {
    const dx = to.x - from.x
    const dz = to.z - from.z
    const length = dx * dx + dz * dz || 1

    return Math.min(9, ...this.rivals(from).filter(p => p.standing).map(p => {
      const along = Math.min(0.92, Math.max(0.08, ((p.x - from.x) * dx + (p.z - from.z) * dz) / length))
      return Math.hypot(p.x - from.x - dx * along, p.z - from.z - dz * along)
    }))
  }

  // Hoops and props lying about, for courts that move things.
  get litter() {
    return [...this.hoops.filter(hoop => hoop.loose && hoop.due <= 0), ...this.props.list.filter(prop => prop.loose)]
  }

  // Lets the court or an air bed take over a jump from the floor.
  spring(player: Player) {
    return this.venue.jump(this, player) || this.props.jump(this, player)
  }

  cue(type: CueType, at: { x: number; y: number; z: number }, power = 0, points = 0, hoops = 1, player: Player | null = at instanceof Player ? at : null) {
    const cue: Cue = { type, x: at.x, y: at.y, z: at.z, power, points, hoops, player }
    this.cues.push(cue)
    this.venue.hear(cue, this)
    return cue
  }

  drain() {
    return this.cues.splice(0)
  }

  // Runs whole steps of real time, so results never depend on the display's refresh rate.
  // Takes one input for each person, in the same order.
  advance(seconds: number, ...inputs: readonly Input[]) {
    // Remember a tap that starts and ends before the next simulated step.
    this.people.forEach((index, i) => {
      const input = inputs[i] ?? idle
      const seen = this.inputs[index] ?? none
      const taps = this.taps[index] ??= { ...none }
      for (const key of ['shoot', 'pass', 'shove'] as const) taps[key] ||= input[key] && !seen[key]
      this.inputs[index] = input
    })

    this.real += seconds
    while (this.real >= step - 1e-9) {
      this.real -= step
      if (this.stall > 0) {
        this.stall -= step
        continue
      }

      this.owed += this.slow ? 0.5 : 1
      if (this.owed < 1) continue
      this.owed -= 1
      this.tick()
    }
  }

  private tick() {
    // With nobody to press a button, half-time is over at once.
    if (this.interval && !this.people.length) this.startSecondHalf()

    const second = Math.ceil(-this.time)
    this.time += step
    if (this.time < 0) {
      if (Math.ceil(-this.time) !== second || this.time < step * 1.5 - countdown) this.cue('count', this.ball, Math.ceil(-this.time))
      this.taps = []
      return
    }

    if (!this.tossed) this.toss()

    for (const player of this.players) this.act(player)
    this.separate()
    for (const player of this.players) if (player.below) follow(player)
    this.contact()
    this.dropBags()
    this.moveBall()
    moveHoops(this, step)
    if (!this.stopped) this.props.step(this, step)
    if (!this.stopped) this.venue.step(this, step)
    this.runClock()
  }

  // A jet from the drain at mid-court pops the ball up between the two jumpers.
  private toss() {
    this.tossed = true
    this.ball.vy = 8.2
    this.ball.release('loose')
    this.cue('tip', this.ball)
  }

  private act(player: Player) {
    const mine = this.plays(player)
    let input = idle
    let pressed = none

    if (this.stopped) {
      this.taps = []
    } else if (mine) {
      const held = this.inputs[player.index] ?? idle
      const receiving = this.ball.flight === 'pass' && !this.holder && this.last === this.mate(player)
      input = receiving && Math.hypot(held.x, held.z) < 0.1 ? this.brains[player.index]!.receive() : held
      pressed = this.taps[player.index] ?? none
      this.taps[player.index] = { ...none }
    } else {
      const before = this.before[player.index]!
      input = this.brains[player.index]!.think(step)
      pressed = {
        shoot: input.shoot && !before.shoot,
        pass: input.pass && !before.pass,
        shove: input.shove && !before.shove,
      }
    }
    this.before[player.index] = input

    // Arms are no use inside a swim ring, but every try shakes it a little looser.
    if (player.ring) {
      if (pressed.shoot || pressed.pass || pressed.shove) this.props.struggle(this, player)
      input = { ...input, pass: false }
      pressed = { ...none, shoot: pressed.shoot }
    }

    const dt = step * (this.dragged(player) ? 0.5 : 1)
    player.t += dt
    player.cooldown = Math.max(0, player.cooldown - dt)
    player.shield = Math.max(0, player.shield - dt)
    player.pep = Math.max(0, player.pep - dt)
    player.crouch = Math.max(0, player.crouch - dt)
    // Two people on one pair of legs share them.
    if (player.above || player.below) {
      input = share(this, player, input, pressed)
      pressed = none
      if (player.below) return
    }

    const holding = this.holder === player
    if (player.action === 'free' || player.action === 'shoot') player.high = input.z < -0.4

    switch (player.action) {
      case 'free':
        if (holding && pressed.shoot) {
          if (ready(this, player)) useSkill(this, player)
          else shoot(this, player)
        } else if (holding && pressed.pass) pass(this, player)
        else if (player.ride && pressed.shove && !player.cooldown) boost(this, player)
        else if (holding && pressed.shove && !player.cooldown) spin(this, player, input)
        else if (holding) break
        else if (pressed.shoot) {
          const { prop } = player
          const throwing = player.hoop !== null || prop?.kind === 'parasol'
          if (prop && !throwing) this.props.hurl(this, player)
          else if (throwing || !this.spring(player)) {
            player.jump(throwing ? 'shoot' : 'jump')
            this.cue('jump', player)
          }
        } else if (pressed.shove && !player.cooldown && !this.venue.hushed(player.side)) strike(this, player)
        else if (pressed.pass) {
          const offer = handOffer(this, player)
          if (offer === 'drop') emptyHands(player)
          else if (offer === 'leave') player.ride!.release(player.vx, 0, player.vz)
          else if (offer === 'lift') lift(this, player)
          else if (offer === 'take' || offer === 'mount') this.props.take(this, player)
          else if (offer === 'grab') {
            player.jump('jump')
            this.cue('jump', player)
          } else if (offer === 'teamUp') teamUp(this, player)
          else if (mine) this.called[player.side] = this.time
        }
        break

      case 'jump':
        if (holding && pressed.pass) pass(this, player)
        else if (holding && pressed.shoot) airShot(this, player)
        else if (pressed.shoot && player.prop && player.prop.kind !== 'parasol') this.props.hurl(this, player)
        else if (holding ? pressed.shove : pressed.shoot && !player.hoop) jumpAgain(this, player, input)
        else if (!holding && !player.hoop && pressed.shove && !player.cooldown && !this.venue.hushed(player.side)) strike(this, player)
        else if (!holding && !player.hoop && !player.prop && input.pass) grab(this, player)
        break

      case 'grab':
        dangle(this, player, input, pressed.shoot, step)
        return

      case 'shoot':
        if (holding && pressed.pass) {
          player.action = 'jump'
          pass(this, player)
        } else if (holding && pressed.shove && !player.leapt) jumpAgain(this, player, input)
        else if ((holding || player.hoop || player.prop) && (player.t > 0.1 && !input.shoot || player.t > player.peak * 1.75)) {
          if (player.hoop) throwHoop(this, player)
          else if (player.prop) this.props.plant(this, player)
          else release(this, player)
        }
        break

      case 'dunk':
        this.fly(player)
        return

      case 'charge':
        rush(this, player, dt)
        this.bound(player)
        return

      case 'hang':
        if (player.t < player.length) return
        if (player.grip?.perch && player.grip.wear >= 1) shed(this, player.grip)
        player.begin('jump')
        player.struck = true
        break

      case 'down':
        if (player.t >= player.length) player.begin('rise')
        break

      case 'attack':
        // A dive that finds nobody ends flat on the floor. In the air an attack lasts until landing.
        if (player.t < player.length || player.y > 0) break
        if (attacks[player.attack].flops && !player.struck) {
          player.begin('down')
          player.t = 0.4
        } else player.begin('free')
        break

      default:
        if (player.t < player.length) break
        if (player.action === 'rise') player.crouch = crouch
        player.begin('free')
    }

    const { steps } = player
    player.move(input, dt, holding, holding ? { x: heading(player.side) * hoopX, z: 0 } : this.ball)
    if (holding && player.steps > steps) this.cue('step', player, player.steps)
    const drop = -player.vy
    if (player.fall(dt)) {
      this.venue.land(this, player, drop)
      player.soaring = false
      player.flaps = 0
      if (player.action === 'attack' && attacks[player.attack].lasts > 1) {
        if (player.attack === 'stomp') this.quake(player)
        player.begin('free')
      }
      if (player.action === 'jump' || player.action === 'shoot') player.begin('free')
      if (player.standing) player.crouch = crouch
      this.cue('land', player, player.standing ? 1 : 2)
      if (player.wears('boots') && player.standing && drop > 6) this.shudder(player)
    }
    this.bound(player)
  }

  // Follows a dunk to the rim. An alley-oop picks the ball up on the way.
  private fly(player: Player) {
    const leap = player.leap!
    const share = Math.min(1, player.t / leap.seconds)
    Object.assign(player, leapAt(player, leap, share))
    player.vx = (leap.to.x - leap.from.x) / leap.seconds
    player.vz = (leap.to.z - leap.from.z) / leap.seconds
    player.facing = player.bearing({ x: Math.sign(leap.hoop.x) * hoopX, z: 0 })

    if (leap.oop && this.holder === null && share > 0.55) {
      const hands = player.carry()
      const { ball } = this
      if (Math.hypot(ball.x - hands.x, ball.y - hands.y, ball.z - hands.z) < 0.8) this.take(player)
    }

    if (share < 1) return
    if (leap.steal && leap.hoop.perch) {
      player.begin('grab')
      player.grip = leap.hoop
      player.vx = player.vy = player.vz = 0
      // A little longer than usual to get hold of the button.
      player.t = -0.5
      this.cue('grab', player)
      return
    }
    if (this.holder !== player || !leap.hoop.perch) {
      player.begin('jump')
      player.vy = 0
      return
    }

    // A dunk goes straight through anything on the hoop.
    leap.hoop.clear()
    this.drop(player)
    this.ball.sink(heading(player.side), leap.hoop.y)

    player.stats.dunks++
    player.begin('hang')
    player.vx = player.vy = player.vz = 0
    this.stall = leap.cannonball ? 0.13 : 0.07
    this.cue(leap.cannonball ? 'cannonball' : 'dunk', player, leap.oop ? 1 : 0)
    if (leap.cannonball) this.shockwave(player)
    this.count(leap.hoop, player, 2, this.venue.bonus(leap.from))

    // Dunks work a hoop loose. It comes off when the dunker lets go.
    player.grip = leap.hoop
    strain(this, leap.hoop, leap.cannonball ? 1 : 0.5)
  }

  // A Cannonball landing bowls over every rival under the hoop.
  private shockwave(player: Player) {
    for (const rival of this.rivals(player)) {
      const distance = rival.distance(player)
      if (distance > 3 || !rival.standing) continue

      const angle = player.bearing(rival)
      emptyHands(rival, angle)
      rival.vx = Math.sin(angle) * (7 - distance)
      rival.vz = Math.cos(angle) * (7 - distance)
      rival.vy = 3
      rival.begin('down')
      this.cue('hit', rival, 7)
    }
  }

  private bound(player: Player) {
    const x = halfLength - playerRadius
    const z = halfWidth - playerRadius
    let impact = 0

    if (Math.abs(player.x) > x) {
      player.x = Math.sign(player.x) * x
      if (player.vx * player.x > 0) {
        impact = Math.abs(player.vx)
        player.vx *= -0.3
      }
    }
    if (Math.abs(player.z) > z) {
      player.z = Math.sign(player.z) * z
      if (player.vz * player.z > 0) {
        impact = Math.max(impact, Math.abs(player.vz))
        player.vz *= -0.3
      }
    }

    // Being shoved into the tiles puts even a steady player on the floor.
    if (impact < 2.6 || player.standing || player.action === 'rise') return
    if (this.holder === player) this.spill(player, player.bearing({ x: 0, z: 0 }))
    emptyHands(player, player.bearing({ x: 0, z: 0 }))
    player.begin('down')
    player.t = -0.3
    this.cue('slam', player, impact)
  }

  private separate() {
    for (const a of this.players) {
      for (const b of this.players) {
        if (b.index <= a.index || !a.standing || !b.standing || Math.abs(a.y - b.y) > 1.2) continue
        if (a.action === 'dunk' || b.action === 'dunk' || a.action === 'charge' || b.action === 'charge') continue
        if (a.action === 'grab' || b.action === 'grab' || a.below || b.below) continue

        const distance = a.distance(b)
        const overlap = playerRadius * 2 - distance
        if (overlap <= 0) continue

        // Heavier players give less ground. Two on the same spot part along the court.
        const nx = distance > 1e-6 ? (b.x - a.x) / distance : 1
        const nz = distance > 1e-6 ? (b.z - a.z) / distance : 0
        const share = (1 + b.traits.power) / (2 + a.traits.power + b.traits.power)
        a.x -= nx * overlap * share
        a.z -= nz * overlap * share
        b.x += nx * overlap * (1 - share)
        b.z += nz * overlap * (1 - share)

        // Rivals also kill each other's momentum, so a set defender stops a drive.
        if (a.side !== b.side) {
          const into = Math.max(0, a.vx * nx + a.vz * nz)
          const back = Math.min(0, b.vx * nx + b.vz * nz)
          a.vx -= nx * into * share
          a.vz -= nz * into * share
          b.vx -= nx * back * (1 - share)
          b.vz -= nz * back * (1 - share)
        }
        this.bound(a)
        this.bound(b)
      }
    }
  }

  // Collects every attack that lands this step before applying any, so that two
  // players who hit each other both feel it.
  private contact() {
    const hits: [Player, Player][] = []

    for (const player of this.players) {
      const { from, to, wide } = attacks[player.attack]
      if (player.action !== 'attack' || player.struck || player.t < from || player.t > to) continue

      const caught = this.rivals(player).filter(rival => connects(player, rival))
      for (const rival of wide ? caught : caught.slice(0, 1)) hits.push([player, rival])
      if (caught.length) player.struck = true
    }

    for (const [player, rival] of hits) {
      if (rival.action === 'spin') this.dodge(player, rival)
      else this.knock(player, rival)
    }
  }

  // A stomp shakes everyone standing close by when it lands.
  private quake(player: Player) {
    this.cue('stomp', player)
    for (const rival of this.rivals(player)) {
      if (connects(player, rival)) this.knock(player, rival)
    }
  }

  // Diving boots shake every rival close by, without costing them the ball.
  private shudder(player: Player) {
    this.cue('stomp', player)
    for (const rival of this.rivals(player)) {
      if (rival.standing && rival.y < 0.25 && !rival.shield && rival.distance(player) < tremor) this.rock(rival, player.bearing(rival), 2.2)
    }
  }

  private dropBags() {
    if (!this.bags.length) return
    for (const bag of this.bags) {
      bag.left -= step
      if (bag.left > 0) continue

      this.cue('bag', { x: bag.x, y: 0, z: bag.z })
      for (const rival of this.rivals(bag.by)) {
        if (rival.standing && !rival.shield && rival.y < 1 && rival.distance(bag) < 1.1) this.floor(rival, rival.facing + Math.PI, 1.5)
      }
    }
    this.bags = this.bags.filter(bag => bag.left > 0)
  }

  private dodge(player: Player, rival: Player) {
    player.begin('stagger')
    player.t = -0.25
    this.cue('ankles', rival)
  }

  private knock(player: Player, rival: Player) {
    const angle = player.bearing(rival)
    const edge = player.traits.power - rival.traits.power
    const attack = attacks[player.attack]
    const force = attack.force + 0.7 * player.traits.power - 0.4 * rival.traits.power
    const floored = attack.floors || force > 6.4 || rival.y > 0.05

    this.topple(rival, angle)

    // The ball comes loose from a fall, a follow-up or someone much stronger. Attacks
    // from standing mostly just rock a steady handler back.
    const sticky = rival.wears('toffee')
    const loose = floored || !sticky && (this.random.next() < attack.strips || rival.action === 'stagger' || rival.action === 'charge' || edge > 2)
    if (this.holder === rival && loose) {
      this.spill(rival, angle)
      player.stats.steals++
      this.cue('strip', rival)
    }

    emptyHands(rival, angle)
    rival.vx = Math.sin(angle) * Math.max(2.4, force)
    rival.vz = Math.cos(angle) * Math.max(2.4, force)
    if (floored) rival.vy = Math.max(2.4, attack.lift)
    rival.begin(floored ? 'down' : 'stagger')

    player.vx *= 0.3
    player.vz *= 0.3
    this.stall = floored ? 0.07 : 0.045
    this.cue('hit', rival, force)
    if (!rival.wears('urchin') || player.y > 0.3) return
    this.rock(player, angle + Math.PI, 2.6)
    this.cue('prick', player)
  }

  // Rocks someone on their feet, without costing them the ball.
  rock(player: Player, angle: number, speed: number) {
    this.topple(player, angle)
    player.vx = Math.sin(angle) * speed
    player.vz = Math.cos(angle) * speed
    player.begin('stagger')
  }

  // Knocks someone flat along the given heading, freeing the ball if they have it.
  floor(player: Player, angle: number, speed: number) {
    this.disarm(player, angle)
    player.vx = Math.sin(angle) * speed
    player.vz = Math.cos(angle) * speed
    player.vy = 2.6
    player.begin('down')
    this.stall = 0.05
    this.cue('hit', player, speed)
  }

  // A runner's feet go from under them on a slippery floor.
  slip(player: Player) {
    const angle = Math.atan2(player.vx, player.vz)
    this.disarm(player, angle)
    player.vy = 1.6
    player.begin('down')
    player.slide = 0
    this.cue('slip', player)
  }

  // Hitting either half of a team-up brings the other half down too.
  private topple(player: Player, angle: number) {
    const partner = player.above ?? player.below
    if (!partner) return
    player.part()
    this.floor(partner, angle, 3)
  }

  // Knocks the ball and anything else out of someone's hands.
  disarm(player: Player, angle: number) {
    this.topple(player, angle)
    if (this.holder === player) this.spill(player, angle)
    emptyHands(player, angle)
  }

  // Pops the ball out of someone's hands, roughly the way they were knocked.
  private spill(player: Player, angle: number) {
    this.drop(player)
    this.ball.vx = Math.sin(angle) * 2.4 + this.random.between(-1.6, 1.6)
    this.ball.vz = Math.cos(angle) * 2.4 + this.random.between(-1.6, 1.6)
    this.ball.vy = 3.4
  }

  private moveBall() {
    const { ball, holder } = this
    this.contest()

    if (this.holder) {
      this.dribble(this.holder)
      const hands = this.holder.carry()
      ball.x = clamp(hands.x, halfLength - ballRadius)
      ball.y = hands.y
      ball.z = clamp(hands.z, halfWidth - ballRadius)
      ball.vx = this.holder.vx
      ball.vy = 0
      ball.vz = this.holder.vz
      return
    }
    // The ball left someone's hands this step and starts flying on the next one.
    if (holder) return

    if (this.oop && this.time >= this.oop.at) {
      const { player, hoop } = this.oop
      this.oop = null
      if (player.action === 'free') {
        player.begin('dunk')
        player.leap = { ...plan(player, hoop, false), oop: true }
        this.cue('leap', player)
      }
    }

    const passed = ball.step(step, (surface, speed) => {
      this.cue(surface === 'floor' ? 'bounce' : surface, ball, speed)
      if (surface !== 'floor') return
      // Water swallows most of a bounce.
      if (this.venue.slick(ball)) ball.vy *= 0.45
      this.shot = null
      this.settle()
    }, this.hoops)

    this.takeBow()

    // Between a basket and the inbound, only a ball still falling through the stack counts.
    if (passed && (this.tally || !this.claim)) {
      const by = this.shot?.by.side === passed.perch!.side ? this.shot.by : null
      if (!this.tally && !ball.touched) this.cue('swish', ball)
      this.count(passed, by, by ? this.shot!.value : 2, by ? this.shot!.bonus : 0)
    }

    if (this.claim && this.time > this.claim.until) this.claim = null
    this.reachForBall()
  }

  // Sends a missed Encore back up for another try, once it has dropped below the rims.
  private takeBow() {
    const { ball, shot } = this
    if (!this.encores || shot?.skill !== 'encore' || this.tally || ball.vy > 0 || !ball.touched) return
    const hoop = this.target(shot.by.side, true)
    if (!hoop || ball.y > hoop.y - 0.4 || Math.hypot(ball.x - hoop.x, ball.z) > 3) return

    this.encores--
    ball.launch({ x: hoop.x + this.random.normal() * 0.17, y: hoop.y, z: this.random.normal() * 0.17 }, 1.35, 'shot')
    this.cue('encore', ball)
  }

  private dribble(player: Player) {
    if (player.y > 0 || player.ride || player.action === 'shoot' || player.action === 'spin' || player.action === 'stagger' || player.action === 'charge') {
      player.dribble = 0
      return
    }

    const before = player.dribble
    const speed = Math.hypot(player.vx, player.vz)
    player.dribble = (before + step * (1.7 + 0.13 * speed)) % 1
    if (before < 0.5 && player.dribble >= 0.5) this.cue('bounce', this.ball, 3)

    // Keep the ball on the side away from the nearest defender. A crossover only
    // starts while the ball is low, and once started it always finishes.
    const threat = this.rivals(player).reduce((a, b) => player.distance(a) < player.distance(b) ? a : b)
    const lateral = Math.sin(player.offAxis(threat)) * player.distance(threat)
    if (player.hand === player.toHand && before > 0.3 && before < 0.5 &&
      player.distance(threat) < 2.4 && Math.abs(lateral) > 0.3) player.toHand = lateral > 0 ? 1 : -1

    const change = step * 9
    player.hand = Math.abs(player.toHand - player.hand) <= change
      ? player.toHand
      : player.hand + Math.sign(player.toHand - player.hand) * change
  }

  // Jumping defenders get one chance to swat a shot or a dunk.
  private contest() {
    const { ball } = this
    // A Cloudburst flies too high to reach at first, but can be swatted on its way down.
    const falling = this.shot?.skill === 'cloudburst' && ball.vy < 0
    const fresh = ball.flight === 'shot' && !ball.touched && !ball.leg && (falling || (ball.age < 0.3 && this.shot?.skill == null))
    const shooter = this.holder ?? (fresh ? this.last : null)
    if (!shooter || shooter.leap?.cannonball) return

    const dunking = shooter.action === 'dunk'
    if (this.holder && shooter.action !== 'shoot' && !(dunking && shooter.t > shooter.leap!.seconds * 0.35)) return

    for (const rival of this.rivals(shooter)) {
      if (rival.action !== 'jump' || rival.ring || rival.struck || rival.y < 0.3 || rival.reach + (falling ? 1.1 : 0) < ball.y) continue
      if (Math.hypot(rival.x - ball.x, rival.z - ball.z) > (dunking ? 1.05 : 0.8)) continue

      rival.struck = true
      const chance = 0.5 + 0.07 * (rival.traits.hops - shooter.traits.hops) +
        0.35 * (rival.traits.height - shooter.traits.height) + (dunking ? 0.05 * (rival.traits.power - shooter.traits.power) - 0.08 : 0)
      if (this.random.next() > (falling ? 0.5 : chance)) continue

      if (this.holder) {
        this.drop(shooter)
        shooter.begin('jump')
        shooter.struck = true
      }
      const angle = rival.bearing(shooter) + this.random.between(-0.7, 0.7)
      Object.assign(ball, { vx: Math.sin(angle) * 4.2, vy: 1.4, vz: Math.cos(angle) * 4.2 })
      ball.release('loose')
      this.shot = null
      this.last = rival
      rival.stats.blocks++
      this.stall = 0.07
      this.cue('block', rival)
      return
    }
  }

  private reachForBall() {
    const { ball } = this
    // Nobody may touch the tip-off on its way up or a shot on its way to the rim.
    if (this.last === null && ball.vy > 0) return
    // The exception is one along the floor, which anyone standing in its way can pick off low down.
    const skill = this.shot?.skill
    const skipping = ball.flight === 'shot' && !ball.touched && (skill === 'skip' || skill === 'creeper') && ball.y < 1.5
    if (ball.flight === 'shot' && !ball.touched && !skipping) return

    let best: Player | null = null
    let near = Infinity
    for (const player of this.players) {
      if (player.action !== 'free' && player.action !== 'jump' && player.action !== 'aloft') continue
      if (player.hoop || player.prop || player.ring || (this.claim && player.side !== this.claim.side)) continue
      if (player === this.last && ball.age < 0.35) continue
      if (skipping && player.side === this.last?.side) continue

      const receiving = ball.flight === 'pass' && player.side === this.last?.side
      const span = receiving ? 0.85 : ball.flight === 'pass' || skipping ? 0.5 : 0.64
      const extra = player.wears('mitts') ? longArms : 0
      const distance = player.distance(ball)
      if (distance > span + extra || ball.y > player.reach + extra || distance >= near) continue
      near = distance
      best = player
    }

    if (best) this.take(best)
  }

  private take(catcher: Player) {
    const { ball, last, shot } = this
    // Whatever the one underneath catches goes straight up.
    const player = catcher.above ?? catcher
    // Red-hot off a Hot Rivet, the ball jumps straight out of a rival's hands.
    if (this.time < this.hot && last && player.side !== last.side && !this.claim) {
      this.hot = -Infinity
      player.begin('stagger')
      Object.assign(ball, { vx: Math.sin(player.facing) * 2, vy: 4, vz: Math.cos(player.facing) * 2 })
      this.cue('scorch', player)
      return
    }
    this.settle()
    this.feed = null

    if (ball.flight === 'pass' && !ball.touched && last && last !== player) {
      if (last.side === player.side) this.feed = { from: last, to: player, until: this.time + 4 }
      else {
        player.stats.steals++
        this.cue('steal', player)
      }
    } else if ((shot?.skill === 'skip' || shot?.skill === 'creeper') && !ball.touched) {
      player.stats.steals++
      this.cue('steal', player)
    } else if (shot) {
      player.stats.boards++
      this.cue('rebound', player)
    }

    if (this.claim) player.shield = 1.6
    this.claim = this.shot = this.oop = null
    this.holder = this.last = player
    player.dribble = 0
    this.cue('catch', player)
  }

  // Leaves the ball in the air where the player was holding it.
  drop(player: Player) {
    this.holder = null
    this.last = player
    this.ball.release('loose')
  }

  // Scores one hoop. The first one decides who gets the credit, and hands the
  // ball to the other side once it lands.
  private count(hoop: Hoop, by: Player | null, value: number, bonus = 0) {
    if (this.stopped) return
    const { side } = hoop.perch!
    const first = this.tally === null
    const tally = this.tally ??= { side, by, value, hoops: 0, bonus: bonus + this.perk(hoop) }
    tally.hoops++
    const total = worth(tally.value, tally.hoops) + tally.bonus
    const points = first ? total : worth(tally.value, tally.hoops) - worth(tally.value, tally.hoops - 1)
    this.score[side] += points
    if (tally.by) tally.by.stats.points += points

    if (first) {
      if (by && value > 2) by.stats.threes++
      if (by && this.feed?.to === by && this.time < this.feed.until) this.feed.from.stats.assists++
      this.feed = this.shot = null
      this.claim = { side: other(side), until: this.time + 4 }
    }

    const at = { x: heading(side) * hoopX, y: hoop.y, z: 0 }
    this.cue(first ? 'score' : 'stack', at, side, total, tally.hoops, tally.by).far = value > 2
    if (!first) return
    if (bonus) this.cue('limelight', at, side)
    const pair = this.players.filter(player => player.side === side)
    const radio = wearer(pair, 'radio')
    if (!radio) return
    for (const player of pair) player.pep = groove
    this.cue('tune', radio)
  }

  // Ends a drop once the ball lands or is caught, so that every hoop counts at the buzzer.
  private settle() {
    if (!this.tally) return
    this.tally = null
    if (this.overtime || this.clock <= 0) this.finish()
  }

  private runClock() {
    // The clock waits while a side collects the ball after conceding.
    if (this.stopped || this.overtime || this.claim) return
    this.clock = Math.max(0, this.clock - step)
    if (this.clock > 0) return

    // A shot or a dunk already on its way still counts at the buzzer.
    const flying = this.ball.flight === 'shot' && this.shot && !this.holder
    if (flying || this.tally || this.holder?.action === 'dunk' || this.holder?.action === 'shoot') return
    this.finish()
  }

  private finish() {
    if (this.stopped) return
    if (this.half < this.halves) {
      this.interval = true
      this.cue('half', this.ball)
      return
    }
    if (this.score[0] === this.score[1]) {
      this.overtime = true
      this.cue('overtime', this.ball)
      return
    }

    this.winner = this.score[0] > this.score[1] ? 0 : 1
    this.cue('buzzer', this.ball)
  }
}
