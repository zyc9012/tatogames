import { isDifficulty, type Difficulty } from '../ai/difficulty.ts'
import { awardEliminations, equipBot, purchase, resupply, settle, type Item } from './economy.ts'
import { opposite, type Team } from './fighter.ts'
import { tick } from './player.ts'
import type { Command, Round } from './round.ts'

export const defaultWins = 3
export const maxWins = 13
export const roundTime = 90
const readyTime = 8
// How long the shop stays open once the round is on.
export const buyTime = 20
const intermission = 3

export const squads = ['allies', 'enemies'] as const
type Squad = typeof squads[number]
export type SquadDifficulty = Record<Squad, Difficulty>
export const defaultDifficulty: Readonly<SquadDifficulty> = { allies: 'normal', enemies: 'normal' }
type CreateRound = (side: Team, number: number, difficulty: Readonly<SquadDifficulty>) => Round

export interface RoundResult {
  // The squad keeps the point; the side records how it was won.
  winner: Squad
  side: Team
  reason: 'elimination' | 'timeout' | 'defused' | 'detonated'
}

export function isWinTarget(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxWins
}

export class Match {
  readonly score = { allies: 0, enemies: 0 }
  readonly winsRequired: number
  readonly difficulty: Readonly<SquadDifficulty>
  readonly switchRound: number | undefined
  round: Round
  number = 1
  phase: 'ready' | 'live' | 'between' | 'over' = 'ready'
  remaining = readyTime
  readonly history: RoundResult[] = []
  private readonly create: CreateRound
  private prior = { shots: 0, hits: 0, time: 0 }

  constructor(side: Team, create: CreateRound, winsRequired = defaultWins, difficulty = defaultDifficulty) {
    if (!isWinTarget(winsRequired)) throw new RangeError(`Invalid match win target: ${winsRequired}`)
    for (const squad of squads) {
      if (!isDifficulty(difficulty[squad])) throw new RangeError(`Invalid difficulty for ${squad}: ${difficulty[squad]}`)
    }

    // The pause menu edits the next match. Both halves use this snapshot.
    this.difficulty = { ...difficulty }
    this.winsRequired = winsRequired
    // First to N plays N - 1 rounds on the opening side, then switches once.
    this.switchRound = winsRequired > 1 ? winsRequired : undefined
    this.create = create
    this.round = create(side, this.number, this.difficulty)
  }

  get result() { return this.history[this.number - 1] }
  get winner() {
    const winner = this.result?.winner
    return winner && this.score[winner] === this.winsRequired ? winner : undefined
  }
  get elapsed() { return this.prior.time + this.round.time }
  get kills() { return this.round.human.stats.kills }
  get accuracy() {
    const shots = this.prior.shots + this.round.shots
    return shots ? `${Math.round((this.prior.hits + this.round.hits) * 100 / shots)}%` : '—'
  }
  get inCombat() { return this.phase === 'live' || this.phase === 'between' }

  squad(side: Team): Squad {
    return side === this.round.human.team ? 'allies' : 'enemies'
  }

  // After the start one has to be quick, and still where the squad came in.
  get buying() {
    const { human, time } = this.round
    return this.phase === 'ready' ||
      (this.phase === 'live' && time < buyTime && human.health > 0 && this.round.atBase(human))
  }

  buy(item: Item) {
    return this.buying ? purchase(this.round.human, item) : 'closed'
  }

  deploy() {
    if (this.phase !== 'ready') return
    this.phase = 'live'
    this.remaining = roundTime
  }

  private finish(side: Team, reason: RoundResult['reason']) {
    const winner = this.squad(side)
    this.history.push({ winner, side, reason })
    this.round.device?.finish()
    settle(this.round, side)
    this.score[winner]++
    this.phase = 'between'
    this.remaining = intermission
  }

  private nextRound() {
    if (this.winner) {
      this.phase = 'over'
      return
    }

    const previous = this.round
    this.prior.shots += previous.shots
    this.prior.hits += previous.hits
    this.prior.time += previous.time

    this.number++
    const side = previous.human.team, switching = this.number === this.switchRound
    this.round = this.create(switching ? opposite(side) : side, this.number, this.difficulty)
    resupply(previous, this.round)
    // Bots buy at once, so that one can see who still needs something.
    if (!switching) for (const bot of this.round.bots) equipBot(bot)
    this.phase = 'ready'
    this.remaining = readyTime
  }

  step(input: Command) {
    if (this.phase === 'over') return
    this.remaining = Math.max(0, this.remaining - tick)
    if (this.phase === 'ready') {
      this.round.prepare(input)
      if (!this.remaining) this.deploy()
      return
    }

    const priorKills = this.round.eliminations.length
    const shot = this.round.step(input)
    if (this.phase === 'between') {
      // The verdict is final, but who survives and what they carry are not.
      awardEliminations(this.round, priorKills)
      if (!this.remaining) this.nextRound()
      return shot
    }

    const device = this.round.device?.state
    // Once installed, the device owns the clock. A surviving defender must
    // finish disarming it even if no attackers are left.
    if (device?.kind === 'defused' || device?.kind === 'detonated') {
      this.finish(device.kind === 'defused' ? 'defender' : 'attacker', device.kind)
    } else if (!this.round.living('defender')) {
      this.finish('attacker', 'elimination')
    } else if (device?.kind === 'armed') {
      this.remaining = device.deadline - this.round.time
    } else if (!this.round.living('attacker') || !this.remaining) {
      this.finish('defender', this.remaining ? 'elimination' : 'timeout')
    }
    return shot
  }
}
