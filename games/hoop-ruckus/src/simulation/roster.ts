export type PlayerId = 'juno' | 'bram' | 'sable' | 'moss'
export type TeamId = 'puddle' | 'deep'
// What the attack button does depends on what the player is doing.
export type Stance = 'stand' | 'run' | 'air' | 'rise'
export type AttackId =
  'shove' | 'bump' | 'swat' | 'tackle' | 'slide' | 'dive' | 'stomp' | 'kick' | 'whirl' | 'heave' | 'sweep' | 'spring'
export type CourtId = 'lido'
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
  // How soon they are back on their feet.
  grit: number
  attacks: Record<Stance, AttackId>
  // Fired by pressing shoot on the third running step.
  skill: SkillId
}

const moves = (stand: AttackId, run: AttackId, air: AttackId, rise: AttackId) => ({ stand, run, air, rise })

export const roster: Record<PlayerId, Traits> = {
  juno: { id: 'juno', height: 1.74, speed: 5, power: 1, touch: 4, hops: 3, grit: 2, attacks: moves('swat', 'slide', 'kick', 'spring'), skill: 'skip' },
  bram: { id: 'bram', height: 2.04, speed: 3, power: 5, touch: 2, hops: 3, grit: 4, attacks: moves('bump', 'tackle', 'stomp', 'heave'), skill: 'cannonball' },
  sable: { id: 'sable', height: 1.96, speed: 3, power: 2, touch: 5, hops: 3, grit: 2, attacks: moves('shove', 'tackle', 'whirl', 'sweep'), skill: 'cloudburst' },
  moss: { id: 'moss', height: 1.8, speed: 4, power: 4, touch: 2, hops: 3, grit: 4, attacks: moves('shove', 'dive', 'stomp', 'spring'), skill: 'undertow' },
}

export const teams: Record<TeamId, readonly [PlayerId, PlayerId]> = {
  puddle: ['juno', 'bram'],
  deep: ['sable', 'moss'],
}

// Where each team plays at home.
export const homes: Record<TeamId, CourtId> = { puddle: 'lido', deep: 'lido' }
