import { groupOf, judge, legalTarget, matchOrder, type Group } from '../rules/eight-ball.ts'
import { Game, type Discipline, type Setup } from './game.ts'
import { judgeNine, nineOrder, type PushOut } from '../rules/nine-ball.ts'
import { rack, respot, Simulation, type Hit } from '../simulation/physics.ts'
import { opponent, ShotLog, spotBall, type Hand, type Player } from '../rules/shared.ts'
import { SnookerFrame, type SnookerResult } from '../rules/snooker.ts'
import { isColour, snookerRack } from '../rules/snooker-balls.ts'
import { aim } from '../simulation/stroke.ts'
import { headSpot, inD, pockets, type Point } from '../simulation/table.ts'

export const difficulties = ['beginner', 'amateur', 'pro', 'master'] as const
export type Difficulty = typeof difficulties[number]

export interface MatchOptions {
  discipline?: Discipline
  names: [string, string]
  opener: Player
  raceTo: number
  seconds: number
  computer?: { difficulty: Difficulty; fast: boolean }
}

export type MatchResult = ReturnType<typeof judge | typeof judgeNine> | SnookerResult | 'conceded' | 'threeFouls'
export type MatchChoice = 'accept' | 'spot' | 'takeBreak' | 'giveBreak' | 'passBack' | 'replace'

function playerStats() {
  return { shots: 0, made: 0, fouls: 0, high: 0 }
}

function matchRack(discipline: Discipline) {
  if (discipline === 'snooker') return snookerRack()
  const balls = rack(discipline === 'nine' ? nineOrder() : matchOrder())
  balls[0] = respot(balls, true)
  return balls
}

export class Match extends Game {
  readonly options: MatchOptions
  score: [number, number] = [0, 0]
  readonly stats = [playerStats(), playerStats()] as const
  turn: Player
  winner: Player | null = null
  breaking = true
  safety = false
  pushOut: PushOut = null
  foulRun: [number, number] = [0, 0]
  spottedNine = false
  hand: Hand
  frame: SnookerFrame | null
  result: MatchResult | null = null
  secondsLeft: number
  private solids: Player | null = null
  private log = new ShotLog()

  constructor(options: MatchOptions) {
    const { discipline = 'eight' } = options
    super(discipline, matchRack(discipline))
    if (![1, 3, 5].includes(options.raceTo) || ![0, 30, 60].includes(options.seconds)) {
      throw new RangeError('Invalid match format')
    }
    if (options.computer && !difficulties.includes(options.computer.difficulty)) {
      throw new RangeError('Invalid computer opponent')
    }

    this.options = options
    this.turn = options.opener
    this.secondsLeft = options.seconds
    this.frame = discipline === 'snooker' ? new SnookerFrame() : null
    this.hand = this.frame ? 'd' : 'head'
  }

  get finished() {
    return this.winner !== null && this.score[this.winner] >= this.options.raceTo
  }

  get nextBreaker() {
    const completed = this.score[0] + this.score[1]
    return completed % 2 ? opponent(this.options.opener) : this.options.opener
  }

  get decision() {
    return this.result === 'shortBreak' || this.result === 'breakEight' || this.result === 'breakEightScratch' ||
      this.tableOffered
  }

  get tableOffered() {
    return this.result === 'softBreak' || this.result === 'pushPlayed' || !!this.frame?.decision
  }

  get active() {
    return this.winner === null && !this.decision
  }

  // The second seat owns both strokes and any pending referee choices.
  get computerTurn() {
    return !!this.options.computer && this.turn === 1 && this.winner === null
  }

  groupFor(player: Player): Group | null {
    if (this.solids === null) return null
    return this.solids === player ? 'solids' : 'stripes'
  }

  get group() {
    return this.groupFor(this.turn)
  }

  canCall(id: number) {
    return this.discipline === 'eight' && this.active && !this.breaking && !this.rolling &&
      legalTarget(this.balls, this.group, id)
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
    if (this.frame) return this.frame.on !== 'colour' || this.frame.target(this.balls, this.shotAim()) !== null
    if (this.discipline === 'nine' || this.breaking || this.safety) return true
    const { ball, pocket } = this.automaticCall ?? this.call
    return ball !== null && this.canCall(ball) && pocket !== null && !!pockets[pocket]
  }

  override canPlace(id: number, point: Point) {
    return this.active && id === 0 && !!this.hand && (this.hand !== 'head' || point.z > headSpot) &&
      (this.hand !== 'd' || inD(point)) && super.canPlace(id, point)
  }

  nominateColour(id: number | null) {
    const frame = this.frame
    if (!frame?.canNominate || !this.active || this.rolling) return false
    if (id !== null && (!isColour(id) || id === frame.on || this.balls[id]!.pocket !== null)) return false

    frame.nomination = id
    return true
  }

  toggleSafety() {
    if (this.discipline !== 'eight' || !this.active || this.rolling || this.breaking) return
    this.safety = !this.safety
    this.call = { ball: null, pocket: null }
  }

  togglePushOut() {
    if (!this.active || this.rolling || !this.pushOut) return
    this.pushOut = this.pushOut === 'available' ? 'declared' : 'available'
  }

  override strike(speed: number, spinStrength?: number) {
    const target = this.frame?.target(this.balls, this.shotAim())
    super.strike(speed, spinStrength)
    if (this.frame?.on === 'colour') this.frame.nomination = target ?? null
    this.log = new ShotLog()
    this.result = null
    this.spottedNine = false
    this.stats[this.turn].shots++
  }

  override advance(seconds: number, onHit: (hit: Hit) => void) {
    super.advance(seconds, hit => {
      this.log.record(hit, this.cue.z, this.simulation.cueCrossedHead)
      onHit(hit)
    })
  }

  protected settle(setup: Setup) {
    this.secondsLeft = this.options.seconds
    if (this.frame) {
      this.settleSnooker(this.frame, setup)
      return
    }
    if (this.discipline === 'nine') {
      this.settleNine(setup)
      return
    }

    const result = judge(this, setup, this.log)
    const stats = this.stats[this.turn]
    this.result = result
    this.breaking = this.safety = false
    this.hand = null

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

  private settleSnooker(frame: SnookerFrame, setup: Setup | null) {
    const outcome = frame.settle(this.turn, setup?.balls ?? this.balls, this.balls, setup ? this.log : null, this.hand === 'd')
    const stats = this.stats[this.turn]
    stats.made += frame.made
    stats.high = Math.max(stats.high, frame.best[this.turn])
    if (frame.penalty) stats.fouls++

    this.result = outcome.result
    this.turn = outcome.next
    this.breaking = false
    this.hand = outcome.inHand ? 'd' : null
    if (outcome.winner !== undefined) this.win(outcome.winner)
  }

  private settleNine(setup: Setup) {
    const result = judgeNine(this, setup.balls, this.log, this.simulation.headCrossings)
    const wasBreak = this.breaking
    const won = result === 'goldenBreak' || result === 'comboNine' || result === 'wonNine'
    this.result = result
    this.breaking = false
    this.hand = this.pushOut = null

    if (!won && this.log.pockets.has(9)) {
      spotBall(this.balls, 9)
      this.spottedNine = true
    }

    if (result === 'cueScratch' || result === 'wrongFirst' || result === 'noContact' ||
      result === 'noRail' || result === 'weakBreak') {
      this.foul('any')
      return
    }

    // A legal miss also breaks the shooter's streak, never the opponent's.
    this.foulRun[this.turn] = 0
    if (this.tableOffered) {
      this.turn = opponent(this.turn)
      return
    }

    this.stats[this.turn].made += this.log.pockets.size
    if (won) this.win(this.turn)
    else {
      if (wasBreak) this.pushOut = 'available'
      if (result === 'nineMiss') this.turn = opponent(this.turn)
    }
  }

  private foul(hand: 'head' | 'any') {
    this.stats[this.turn].fouls++
    if (this.discipline === 'nine' && ++this.foulRun[this.turn] === 3) {
      this.hand = null
      this.result = 'threeFouls'
      this.win(opponent(this.turn))
      return
    }

    this.turn = opponent(this.turn)
    this.hand = hand
    if (this.cue.pocket !== null) this.balls[0] = respot(this.balls, hand === 'head')
  }

  elapse(seconds: number) {
    if (!this.active || this.rolling || !this.options.seconds) return false
    this.secondsLeft = Math.max(0, this.secondsLeft - seconds)
    if (this.secondsLeft > 0) return false

    if (this.frame) this.settleSnooker(this.frame, null)
    else {
      this.result = 'timeout'
      this.pushOut = null
      this.spottedNine = false
      this.foul(this.breaking ? 'head' : 'any')
    }
    this.secondsLeft = this.options.seconds
    this.resetStroke()
    this.safety = false
    return true
  }

  choose(choice: MatchChoice) {
    if (!this.decision) throw new Error('No decision pending')
    if (this.frame) {
      if (choice !== 'accept' && choice !== 'passBack' && choice !== 'replace') throw new Error('Invalid frame choice')
      if (choice === 'replace') {
        const { replay } = this.frame
        if (!this.previous || !replay) throw new Error('No missed shot to replace')
        this.simulation = new Simulation(this.previous.balls, this.table)
        this.aim = this.previous.aim
        this.previous = null
        this.hand = replay.inHand ? 'd' : null
      }
      this.frame.choose(choice)
      if (choice !== 'accept') this.turn = opponent(this.turn)
      this.result = null
      return
    }
    if (this.tableOffered) {
      if (choice !== 'accept' && choice !== 'passBack') throw new Error('Invalid table choice')
      if (choice === 'passBack') {
        this.turn = opponent(this.turn)
        // Only the original breaker may push after a deficient three-ball break.
        if (this.result === 'softBreak') this.pushOut = 'available'
      }
      this.result = null
      this.spottedNine = false
      return
    }

    const short = this.result === 'shortBreak'
    if (choice === 'takeBreak' || (short && choice === 'giveBreak')) {
      this.startRack(choice === 'takeBreak' ? this.turn : opponent(this.turn))
      return
    }

    if (choice !== (short ? 'accept' : 'spot')) throw new Error('Invalid break choice')
    if (choice === 'spot') spotBall(this.balls, 8)
    this.result = null
  }

  private win(player: Player) {
    this.winner = player
    this.score[player]++
  }

  concede() {
    if (!this.active || this.rolling) throw new Error('Cannot concede now')
    this.result = 'conceded'
    this.spottedNine = false
    this.pushOut = null
    this.win(this.options.computer ? 1 : opponent(this.turn))
  }

  nextRack() {
    if (this.winner === null || this.finished) throw new Error('Cannot start another rack')
    this.startRack(this.nextBreaker)
  }

  private startRack(breaker: Player) {
    this.simulation = new Simulation(matchRack(this.discipline), this.table)
    this.aim = aim()
    this.call = { ball: null, pocket: null }
    this.previous = null
    this.shots = this.speed = 0
    this.turn = breaker
    this.breaking = true
    this.safety = false
    this.pushOut = null
    this.foulRun = [0, 0]
    this.spottedNine = false
    if (this.frame) this.frame = new SnookerFrame()
    this.hand = this.frame ? 'd' : 'head'
    this.solids = this.winner = this.result = null
    this.secondsLeft = this.options.seconds
  }
}
