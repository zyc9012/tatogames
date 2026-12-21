import { groupOf, judge, legalTarget, matchOrder, ShotLog, spotEight, type Group, type Hand } from './eight-ball.ts'
import { Game, type Setup } from './game.ts'
import { rack, respot, Simulation, type Hit } from './physics.ts'
import { aim } from './stroke.ts'
import { headSpot, pockets, type Point } from './table.ts'

export type Player = 0 | 1

export interface MatchOptions {
  names: [string, string]
  opener: Player
  raceTo: number
  seconds: number
}

export type MatchResult = ReturnType<typeof judge> | 'timeout' | 'conceded'
export type BreakChoice = 'accept' | 'spot' | 'takeBreak' | 'giveBreak'

function opponent(player: Player): Player {
  return player === 0 ? 1 : 0
}

function playerStats() {
  return { shots: 0, made: 0, fouls: 0 }
}

export class Match extends Game {
  readonly options: MatchOptions
  score: [number, number] = [0, 0]
  readonly stats = [playerStats(), playerStats()] as const
  turn: Player
  winner: Player | null = null
  breaking = true
  safety = false
  hand: Hand = 'head'
  result: MatchResult | null = null
  secondsLeft: number
  private solids: Player | null = null
  private log = new ShotLog()

  constructor(options: MatchOptions) {
    super()
    if (![1, 3, 5].includes(options.raceTo) || ![0, 30, 60].includes(options.seconds)) {
      throw new RangeError('Invalid match format')
    }

    this.options = options
    this.turn = options.opener
    this.secondsLeft = options.seconds
    this.startRack(this.turn)
  }

  get finished() {
    return this.winner !== null && this.score[this.winner] >= this.options.raceTo
  }

  get nextBreaker() {
    const completed = this.score[0] + this.score[1]
    return completed % 2 ? opponent(this.options.opener) : this.options.opener
  }

  get decision() {
    return this.result === 'shortBreak' || this.result === 'breakEight' || this.result === 'breakEightScratch'
  }

  get active() {
    return this.winner === null && !this.decision
  }

  groupFor(player: Player): Group | null {
    if (this.solids === null) return null
    return this.solids === player ? 'solids' : 'stripes'
  }

  get group() {
    return this.groupFor(this.turn)
  }

  canCall(id: number) {
    return this.active && !this.breaking && !this.rolling && legalTarget(this.balls, this.group, id)
  }

  override get automaticCall() {
    if (!this.active || this.breaking || this.safety) return null
    const call = super.automaticCall
    if (!call || !this.canCall(call.ball)) return null
    if (this.hand === 'head' && this.balls[call.ball]!.z > headSpot) return null
    return call
  }

  get canStrike() {
    if (!this.active || this.rolling) return false
    if (this.breaking || this.safety) return true
    const { ball, pocket } = this.automaticCall ?? this.call
    return ball !== null && this.canCall(ball) && pocket !== null && !!pockets[pocket]
  }

  override canPlace(id: number, point: Point) {
    return this.active && id === 0 && !!this.hand && (this.hand !== 'head' || point.z > headSpot) &&
      super.canPlace(id, point)
  }

  toggleSafety() {
    if (!this.active || this.rolling || this.breaking) return
    this.safety = !this.safety
    this.call = { ball: null, pocket: null }
  }

  override strike(speed: number, spinStrength?: number) {
    super.strike(speed, spinStrength)
    this.log = new ShotLog()
    this.result = null
    this.stats[this.turn].shots++
  }

  override advance(seconds: number, onHit: (hit: Hit) => void) {
    super.advance(seconds, hit => {
      this.log.record(hit, this.cue.z)
      onHit(hit)
    })
  }

  protected settle(setup: Setup) {
    const result = judge(this, setup, this.log)
    const stats = this.stats[this.turn]
    this.result = result
    this.breaking = this.safety = false
    this.hand = null
    this.secondsLeft = this.options.seconds

    switch (result) {
      case 'breakPot':
      case 'breakEight':
        break
      case 'calledPot':
        if (this.solids === null) this.solids = groupOf(setup.call.ball!) === 'solids' ? this.turn : opponent(this.turn)
        stats.made++
        break
      case 'shortBreak':
      case 'dryBreak':
      case 'safeTurn':
      case 'missedCall':
        this.turn = opponent(this.turn)
        break
      case 'wonEight':
        stats.made++
        this.win(this.turn)
        break
      case 'scratchEight':
      case 'foulEight':
      case 'earlyEight':
      case 'wrongEight':
        if (result === 'scratchEight' || result === 'foulEight' || this.log.pockets.has(0)) stats.fouls++
        this.win(opponent(this.turn))
        break
      case 'breakScratch':
      case 'breakEightScratch':
        this.foul('head')
        break
      case 'cueScratch':
      case 'wrongFirst':
      case 'headFoul':
      case 'noContact':
      case 'noRail':
        this.foul('any')
    }
  }

  private foul(hand: 'head' | 'any') {
    this.stats[this.turn].fouls++
    this.turn = opponent(this.turn)
    this.hand = hand
    if (this.cue.pocket !== null) this.balls[0] = respot(this.balls, hand === 'head')
  }

  elapse(seconds: number) {
    if (!this.active || this.rolling || !this.options.seconds) return false
    this.secondsLeft = Math.max(0, this.secondsLeft - seconds)
    if (this.secondsLeft > 0) return false

    this.result = 'timeout'
    this.foul(this.breaking ? 'head' : 'any')
    this.secondsLeft = this.options.seconds
    this.call = { ball: null, pocket: null }
    this.aim.side = this.aim.top = 0
    this.safety = false
    return true
  }

  choose(choice: BreakChoice) {
    if (!this.decision) throw new Error('No break decision pending')
    const short = this.result === 'shortBreak'
    if (choice === 'takeBreak' || (short && choice === 'giveBreak')) {
      this.startRack(choice === 'takeBreak' ? this.turn : opponent(this.turn))
      return
    }

    if (choice !== (short ? 'accept' : 'spot')) throw new Error('Invalid break choice')
    if (choice === 'spot') spotEight(this.balls)
    this.result = null
  }

  private win(player: Player) {
    this.winner = player
    this.score[player]++
  }

  concede() {
    if (!this.active || this.rolling) throw new Error('Cannot concede now')
    this.result = 'conceded'
    this.win(opponent(this.turn))
  }

  nextRack() {
    if (this.winner === null || this.finished) throw new Error('Cannot start another rack')
    this.startRack(this.nextBreaker)
  }

  private startRack(breaker: Player) {
    this.simulation = new Simulation(rack(matchOrder()))
    this.balls[0] = respot(this.balls, true)
    this.aim = aim()
    this.call = { ball: null, pocket: null }
    this.previous = null
    this.shots = this.speed = 0
    this.turn = breaker
    this.breaking = true
    this.safety = false
    this.hand = 'head'
    this.solids = this.winner = this.result = null
    this.secondsLeft = this.options.seconds
  }
}
