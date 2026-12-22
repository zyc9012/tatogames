export const WIDTH = 768
export const HEIGHT = 432
export const SURFACE = 112
export const MAGAZINE = 3
export const CHARGE_RADIUS = 30
export const MINE_RADIUS = 80
export const LEVELS_PER_SEA = 6
export const seas = ['bay', 'port', 'ice', 'trench', 'storm', 'lava'] as const
export type Sea = typeof seas[number]

export const boats = {
  patrol: { hp: 1, speed: 45, scale: 0.86, points: 100 },
  scout: { hp: 1, speed: 93, scale: 0.69, points: 200 },
  armor: { hp: 2, speed: 40, scale: 1, points: 250 },
  raider: { hp: 1, speed: 67, scale: 0.78, points: 250 },
  boss: { hp: 8, speed: 50, scale: 1.55, points: 1000 },
}

export type Kind = keyof typeof boats
export type Shot = 'mine' | 'seeker' | 'fan' | 'split' | 'shard' | 'hover' | 'cross'
type Attack = Exclude<Shot, 'mine' | 'shard'> | 'barrage'

// Positive offset and vx point toward the bow. Delay is in milliseconds from the first shot.
export interface Launch {
  shot: Shot
  offset: number
  vx?: number
  delay?: number
}

export type Hazard = 'lightning' | 'eruption'

export interface Mission {
  // Each lane draws its next boat from the shared fleet queue when the previous boat sinks.
  fleet: Kind[]
  // Lane positions are Y coordinates on the reference field, not depths below the surface.
  lanes: number[]
  // Reload intervals use seconds, unlike the strike period in milliseconds.
  interval: [number, number]
  mineLimit: number
  tactic?: 'reverse' | 'surge' | 'dive' | 'pincer' | 'ambush' | 'elite'
  boss?: { hp: number; attacks: [Attack, ...Attack[]] }
  ice?: number
  sonar?: 'pulse' | 'cloak' | 'decoy'
  current?: number
  strike?: { kind: Hazard; period: number }
}

const shallows = [183, 245, 307, 369]
const channel = [195, 271, 348]
const deep = [230, 304, 371]
const arena = [185, 274, 355]

// Saved stars, localized names and tips all use the same zero-based mission index.
export const missions: Mission[] = [
  {
    fleet: ['patrol', 'patrol', 'patrol', 'patrol'],
    lanes: [228], interval: [8, 12], mineLimit: 2,
  },

  {
    fleet: ['patrol', 'patrol', 'scout', 'patrol', 'patrol', 'scout'],
    lanes: [210, 330], interval: [6, 9], mineLimit: 3,
  },

  {
    fleet: ['scout', 'patrol', 'patrol', 'scout', 'patrol', 'scout', 'scout', 'patrol'],
    lanes: [190, 270, 352], interval: [5, 8], mineLimit: 4,
  },

  {
    fleet: ['patrol', 'armor', 'scout', 'armor', 'scout', 'patrol', 'scout', 'armor', 'patrol', 'armor'],
    lanes: [192, 273, 350], interval: [4, 7], mineLimit: 5,
  },

  {
    fleet: ['raider', 'patrol', 'scout', 'armor', 'armor', 'scout', 'raider', 'patrol', 'scout', 'raider', 'armor', 'raider'],
    lanes: [179, 240, 305, 365], interval: [3, 6], mineLimit: 6,
  },

  {
    fleet: ['raider', 'boss', 'scout', 'armor', 'raider'],
    lanes: arena, interval: [3, 5], mineLimit: 7,
    boss: { hp: boats.boss.hp, attacks: ['seeker'] },
  },

  // Sunset Harbor
  {
    fleet: ['patrol', 'scout', 'patrol', 'scout', 'armor', 'patrol', 'scout'],
    lanes: channel, interval: [4, 7], mineLimit: 5, tactic: 'reverse',
  },

  {
    fleet: ['patrol', 'raider', 'patrol', 'armor', 'patrol', 'scout', 'raider', 'armor'],
    lanes: [208, 290, 362], interval: [4, 6], mineLimit: 5, tactic: 'surge',
  },

  {
    fleet: ['scout', 'patrol', 'scout', 'raider', 'scout', 'armor', 'scout', 'patrol', 'raider'],
    lanes: shallows, interval: [3.5, 6], mineLimit: 6,
  },

  {
    fleet: ['raider', 'raider', 'armor', 'armor', 'scout', 'scout', 'raider', 'raider', 'armor', 'armor'],
    lanes: [190, 252, 311, 369], interval: [3.5, 6], mineLimit: 6, tactic: 'pincer',
  },

  {
    fleet: ['armor', 'scout', 'armor', 'raider', 'patrol', 'scout', 'raider', 'armor', 'scout', 'armor', 'raider', 'scout'],
    lanes: shallows, interval: [3, 5], mineLimit: 7, tactic: 'reverse',
  },

  {
    fleet: ['scout', 'boss', 'armor', 'raider', 'scout', 'armor'],
    lanes: arena, interval: [3, 5], mineLimit: 7,
    boss: { hp: 9, attacks: ['fan'] },
  },

  // Glacier Fjord
  {
    fleet: ['patrol', 'armor', 'scout', 'patrol', 'scout', 'raider', 'armor', 'patrol'],
    lanes: channel, interval: [4, 7], mineLimit: 5, ice: 55,
  },

  {
    fleet: ['scout', 'armor', 'patrol', 'scout', 'raider', 'patrol', 'armor', 'patrol', 'scout'],
    lanes: [200, 282, 355], interval: [4, 6], mineLimit: 5, tactic: 'reverse', ice: 116,
  },

  {
    fleet: ['raider', 'patrol', 'armor', 'scout', 'scout', 'patrol', 'armor', 'raider', 'patrol'],
    lanes: deep, interval: [3.5, 6], mineLimit: 6, tactic: 'dive', ice: 70,
  },

  {
    fleet: ['patrol', 'scout', 'raider', 'raider', 'scout', 'armor', 'raider', 'patrol', 'scout', 'raider'],
    lanes: shallows, interval: [3.5, 5.5], mineLimit: 6, tactic: 'ambush', ice: 88,
  },

  {
    fleet: ['armor', 'armor', 'scout', 'armor', 'raider', 'armor', 'scout', 'armor', 'raider', 'armor', 'armor'],
    lanes: [192, 252, 312, 374], interval: [3, 5.5], mineLimit: 7, ice: 95,
  },

  {
    fleet: ['armor', 'boss', 'patrol', 'raider', 'scout', 'armor'],
    lanes: arena, interval: [3, 5], mineLimit: 7,
    boss: { hp: 10, attacks: ['split'] }, ice: 72,
  },

  // Luminous Trench
  {
    fleet: ['scout', 'patrol', 'raider', 'armor', 'patrol', 'scout', 'raider', 'scout'],
    lanes: deep, interval: [4, 6], mineLimit: 5, tactic: 'dive',
  },

  {
    fleet: ['patrol', 'raider', 'armor', 'scout', 'armor', 'scout', 'patrol', 'raider', 'scout'],
    lanes: channel, interval: [4, 6], mineLimit: 5, sonar: 'pulse',
  },

  {
    fleet: ['patrol', 'armor', 'raider', 'scout', 'raider', 'armor', 'scout', 'patrol', 'armor', 'raider'],
    lanes: [210, 289, 365], interval: [3.5, 6], mineLimit: 6, tactic: 'surge', sonar: 'cloak',
  },

  {
    fleet: ['scout', 'armor', 'raider', 'scout', 'patrol', 'armor', 'raider', 'scout', 'raider', 'armor'],
    lanes: channel, interval: [3.5, 5.5], mineLimit: 6, sonar: 'decoy',
  },

  {
    fleet: ['raider', 'scout', 'raider', 'armor', 'raider', 'patrol', 'scout', 'armor', 'raider', 'scout', 'armor', 'raider'],
    lanes: shallows, interval: [3, 5.5], mineLimit: 7, tactic: 'ambush', sonar: 'cloak',
  },

  {
    fleet: ['raider', 'boss', 'scout', 'armor', 'scout', 'armor', 'raider'],
    lanes: arena, interval: [3, 4.5], mineLimit: 7,
    boss: { hp: 10, attacks: ['hover'] }, sonar: 'decoy',
  },

  // Storm Front
  {
    fleet: ['patrol', 'raider', 'scout', 'patrol', 'armor', 'raider', 'armor', 'scout', 'raider'],
    lanes: channel, interval: [3.5, 6], mineLimit: 6, tactic: 'surge',
  },

  {
    fleet: ['scout', 'patrol', 'armor', 'raider', 'patrol', 'scout', 'armor', 'patrol', 'raider', 'scout'],
    lanes: deep, interval: [3.5, 6], mineLimit: 6, current: 32,
  },

  {
    fleet: ['patrol', 'armor', 'raider', 'scout', 'scout', 'patrol', 'armor', 'scout', 'raider', 'armor'],
    lanes: channel, interval: [3.5, 5.5], mineLimit: 6, strike: { kind: 'lightning', period: 8200 },
  },

  {
    fleet: ['scout', 'scout', 'raider', 'raider', 'armor', 'armor', 'scout', 'raider', 'patrol', 'armor', 'raider', 'scout'],
    lanes: shallows, interval: [3, 5], mineLimit: 7, tactic: 'pincer', current: 44,
  },

  {
    fleet: ['raider', 'patrol', 'armor', 'scout', 'raider', 'armor', 'scout', 'patrol', 'armor', 'raider', 'armor', 'scout', 'raider'],
    lanes: [190, 250, 310, 370], interval: [3, 5], mineLimit: 7, tactic: 'dive',
    current: 38, strike: { kind: 'lightning', period: 7400 },
  },

  {
    fleet: ['scout', 'boss', 'raider', 'armor', 'raider', 'scout', 'armor'],
    lanes: arena, interval: [2.8, 4.5], mineLimit: 8,
    boss: { hp: 11, attacks: ['cross', 'barrage'] }, strike: { kind: 'lightning', period: 8000 },
  },

  // Magma Abyss
  {
    fleet: ['armor', 'scout', 'raider', 'patrol', 'armor', 'patrol', 'raider', 'armor', 'scout', 'raider'],
    lanes: channel, interval: [3.5, 5.5], mineLimit: 6, strike: { kind: 'eruption', period: 8000 },
  },

  {
    fleet: ['patrol', 'scout', 'raider', 'armor', 'patrol', 'scout', 'patrol', 'raider'],
    lanes: channel, interval: [3.5, 5.5], mineLimit: 6, tactic: 'elite',
    strike: { kind: 'eruption', period: 7600 },
  },

  {
    fleet: ['raider', 'raider', 'patrol', 'scout', 'raider', 'scout', 'armor', 'raider', 'patrol', 'scout', 'raider', 'armor'],
    lanes: shallows, interval: [3, 5], mineLimit: 7, tactic: 'ambush',
    strike: { kind: 'eruption', period: 7000 },
  },

  {
    fleet: ['scout', 'raider', 'patrol', 'scout', 'raider', 'armor', 'raider', 'scout', 'armor', 'raider', 'scout'],
    lanes: [190, 263, 325, 379], interval: [2.8, 5], mineLimit: 7, tactic: 'surge',
    strike: { kind: 'eruption', period: 5000 },
  },

  {
    fleet: ['raider', 'scout', 'armor', 'patrol', 'scout', 'patrol', 'raider', 'armor', 'raider', 'scout', 'armor', 'patrol'],
    lanes: shallows, interval: [3, 5], mineLimit: 8, tactic: 'elite',
    strike: { kind: 'eruption', period: 6300 },
  },

  {
    fleet: ['armor', 'boss', 'raider', 'scout', 'raider', 'armor', 'scout', 'raider'],
    lanes: arena, interval: [2.8, 4.2], mineLimit: 8,
    boss: { hp: 14, attacks: ['seeker', 'fan', 'split', 'hover', 'cross', 'barrage'] },
    strike: { kind: 'eruption', period: 7100 },
  },
]

export function seaIndex(level: number) {
  return Math.floor(level / LEVELS_PER_SEA)
}

export function pace(level: number) {
  // Ease into each new mechanic instead of scaling mine speed linearly for 36 levels.
  const sea = seaIndex(level)
  return sea === 0 ? level : 3 + (sea - 1) * 0.6 + (level % LEVELS_PER_SEA) * 0.5
}

export function hullStrength(mission: Mission, kind: Kind) {
  if (kind === 'boss' && mission.boss) return mission.boss.hp
  return boats[kind].hp + (mission.tactic === 'elite' ? 1 : 0)
}

export function salvo(mission: Mission, kind: Kind, hp: number, round = 0): Launch[] {
  if (kind !== 'boss') return [{ shot: 'mine', offset: 0 }]
  if (!mission.boss) throw new Error('Missing flagship loadout')

  const { attacks } = mission.boss
  const shot = attacks[round % attacks.length]!
  const damaged = hp <= mission.boss.hp / 2

  switch (shot) {
    case 'seeker':
    case 'hover':
      return damaged ? [{ shot, offset: 46 }, { shot: 'mine', offset: -46 }] : [{ shot, offset: 0 }]

    case 'fan': {
      const spread = damaged ? 100 : 78
      return [{ shot, offset: -20, vx: -spread }, { shot, offset: 0 }, { shot, offset: 20, vx: spread }]
    }

    case 'split':
      return damaged ? [{ shot, offset: -46 }, { shot, offset: 46 }] : [{ shot, offset: 0 }]

    case 'cross': {
      const speed = damaged ? 145 : 116
      return [{ shot, offset: -46, vx: speed }, { shot, offset: 46, vx: -speed }]
    }

    case 'barrage':
      return [
        { shot: 'cross', offset: -46, vx: -45 },
        { shot: 'cross', offset: 0, delay: 360 },
        { shot: 'cross', offset: 46, vx: 45, delay: 720 },
      ]
  }
}

export function mineSlots(shots: { shot: Shot }[]) {
  // A splitting mine reserves both child slots before launch.
  return shots.reduce((sum, { shot }) => sum + (shot === 'split' ? 2 : 1), 0)
}

export function seekerCourse(x: number, velocityX: number, shipX: number, secondsLeft: number) {
  // Hold the final heading so the marked impact point stays put when the ship dodges.
  const locked = secondsLeft <= 0.8
  const vx = locked ? velocityX : Math.max(-180, Math.min(180, (shipX - x) / secondsLeft))
  return { vx, impactX: x + vx * secondsLeft, locked }
}

export type Point = { x: number; y: number }
type Hull = Point & { width: number; height: number }

export function inBlast(center: Point, radius: number, hull: Hull) {
  // Measure to the nearest point on the hull so a blast can clip the bow or stern.
  const dx = Math.max(hull.x - center.x, center.x - hull.x - hull.width, 0)
  const dy = Math.max(hull.y - center.y, center.y - hull.y - hull.height, 0)
  return dx * dx + dy * dy <= radius * radius
}

export function chainMines<T extends Point>(charge: Point, mines: T[], unit = 1) {
  const triggered = new Set<T>()

  function ignite(center: Point, radius: number) {
    for (const mine of mines) {
      if (!triggered.has(mine) && Math.hypot(mine.x - center.x, mine.y - center.y) <= (radius + 7) * unit) {
        triggered.add(mine)
      }
    }
  }

  ignite(charge, CHARGE_RADIUS)

  // Set iteration also visits mines added by the preceding blast.
  for (const mine of triggered) ignite(mine, MINE_RADIUS)

  return [...triggered]
}

export class Score {
  points = 0
  sunk = 0
  shots = 0
  hits = 0
  mineKills = 0
  combo = 0
  bestCombo = 0

  private lastKill = -Infinity

  get accuracy() {
    return this.shots ? Math.floor(100 * this.hits / this.shots) : 0
  }

  get stars() {
    // Only cleared missions are rated, so the first star is guaranteed.
    return [true, this.accuracy >= 60, this.mineKills > 0]
  }

  tick(now: number) {
    if (now - this.lastKill > 4000) this.combo = 0
  }

  hit(now: number, mineCount: number, kills: { kind: Kind; byMine: boolean }[]) {
    // Accuracy counts one hit per charge. Each kill in its chain advances the combo.
    this.hits++
    this.tick(now)
    this.points += mineCount * 50

    for (const { kind, byMine } of kills) {
      this.sunk++
      this.lastKill = now
      this.combo = Math.min(5, this.combo + 1)
      this.bestCombo = Math.max(this.combo, this.bestCombo)

      this.points += boats[kind].points * this.combo

      if (byMine) {
        this.mineKills++
        this.points += 300
      }
    }

    if (kills.length >= 2) this.points += 500
  }
}
