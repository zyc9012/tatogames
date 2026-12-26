export type PlayerId = 'juno' | 'bram' | 'sable' | 'moss'
export type TeamId = 'puddle' | 'deep'
export type SkillId = 'skip' | 'cannonball' | 'cloudburst' | 'undertow'

export interface Traits {
  id: PlayerId
  // Metres, before any hair or hat.
  height: number
  // Ratings run from 1 to 5.
  speed: number
  power: number
  touch: number
  hops: number
  // Fired by pressing shoot on the third running step.
  skill: SkillId
}

export const roster: Record<PlayerId, Traits> = {
  juno: { id: 'juno', height: 1.74, speed: 5, power: 1, touch: 4, hops: 3, skill: 'skip' },
  bram: { id: 'bram', height: 2.04, speed: 3, power: 5, touch: 2, hops: 3, skill: 'cannonball' },
  sable: { id: 'sable', height: 1.96, speed: 3, power: 2, touch: 5, hops: 3, skill: 'cloudburst' },
  moss: { id: 'moss', height: 1.8, speed: 4, power: 4, touch: 2, hops: 3, skill: 'undertow' },
}

export const teams: Record<TeamId, readonly [PlayerId, PlayerId]> = {
  puddle: ['juno', 'bram'],
  deep: ['sable', 'moss'],
}

export const rival = (team: TeamId): TeamId => team === 'puddle' ? 'deep' : 'puddle'
