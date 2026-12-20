export const WIDTH = 768
export const HEIGHT = 432
export const SURFACE = 112
export const MAGAZINE = 3
export const CHARGE_RADIUS = 30
export const MINE_RADIUS = 80

export const boats = {
  patrol: { hp: 1, speed: 45, scale: 0.86, points: 100 },
  scout: { hp: 1, speed: 93, scale: 0.69, points: 200 },
  armor: { hp: 2, speed: 40, scale: 1, points: 250 },
  raider: { hp: 1, speed: 67, scale: 0.78, points: 250 },
  boss: { hp: 8, speed: 50, scale: 1.55, points: 1000 },
}

export type Kind = keyof typeof boats
type Shot = 'mine' | 'seeker'

interface Mission {
  fleet: Kind[]
  lanes: number[]
  interval: [number, number]
  mineLimit: number
  bossShot?: Shot
}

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
    lanes: [185, 274, 355], interval: [3, 5], mineLimit: 7,
    bossShot: 'seeker',
  },
]

export function salvo(mission: Mission, kind: Kind, hp: number): { shot: Shot; offset: number }[] {
  if (kind !== 'boss') return [{ shot: 'mine', offset: 0 }]

  const shot = mission.bossShot ?? 'mine'

  return hp > boats.boss.hp / 2
    ? [{ shot, offset: 0 }]
    : [{ shot, offset: 46 }, { shot: 'mine', offset: -46 }]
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
    return [true, this.accuracy >= 60, this.mineKills > 0]
  }

  tick(now: number) {
    if (now - this.lastKill > 4000) this.combo = 0
  }

  hit(now: number, mineCount: number, kills: { kind: Kind; byMine: boolean }[]) {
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
