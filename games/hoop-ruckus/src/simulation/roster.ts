export type TeamId = 'puddle' | 'deep' | 'liners' | 'night' | 'bloomers' | 'bookends' | 'understudies' | 'seconds'
export type PlayerId =
  'juno' | 'bram' | 'sable' | 'moss' | 'pip' | 'dot' | 'zia' | 'otto' |
  'fern' | 'basil' | 'dewey' | 'margo' | 'viola' | 'hobb' | 'tilly' | 'gus'
export type CourtId = 'lido' | 'pontoon' | 'roof' | 'roundhouse' | 'glasshouse' | 'library' | 'playhouse' | 'loft'

// What the attack button does depends on what the player is doing.
export type Stance = 'stand' | 'run' | 'air' | 'rise'
export type AttackId =
  'shove' | 'bump' | 'swat' | 'tackle' | 'slide' | 'dive' | 'stomp' | 'kick' | 'whirl' | 'heave' | 'sweep' | 'spring'
export type SkillId =
  'skip' | 'cannonball' | 'cloudburst' | 'undertow' | 'updraft' | 'spincycle' | 'rivet' | 'express' |
  'creeper' | 'pollen' | 'overdue' | 'topshelf' | 'encore' | 'sandbag' | 'halftime' | 'bigbell'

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

type Row = readonly [
  height: number, speed: number, power: number, touch: number, hops: number, grit: number,
  stand: AttackId, run: AttackId, air: AttackId, rise: AttackId, skill: SkillId,
]

const rows: Record<PlayerId, Row> = {
  juno: [1.74, 5, 1, 4, 3, 2, 'swat', 'slide', 'kick', 'spring', 'skip'],
  bram: [2.04, 3, 5, 2, 3, 4, 'bump', 'tackle', 'stomp', 'heave', 'cannonball'],
  sable: [1.96, 3, 2, 5, 3, 2, 'shove', 'tackle', 'whirl', 'sweep', 'cloudburst'],
  moss: [1.8, 4, 4, 2, 3, 4, 'shove', 'dive', 'stomp', 'spring', 'undertow'],
  pip: [1.58, 5, 1, 2, 5, 2, 'swat', 'dive', 'kick', 'spring', 'updraft'],
  dot: [1.72, 2, 5, 3, 2, 5, 'bump', 'tackle', 'stomp', 'sweep', 'spincycle'],
  zia: [1.78, 4, 3, 4, 2, 3, 'shove', 'slide', 'whirl', 'heave', 'rivet'],
  otto: [2, 2, 5, 2, 2, 5, 'bump', 'tackle', 'stomp', 'heave', 'express'],
  fern: [1.56, 4, 2, 5, 2, 3, 'swat', 'slide', 'whirl', 'sweep', 'creeper'],
  basil: [1.98, 3, 3, 4, 4, 3, 'swat', 'tackle', 'kick', 'sweep', 'pollen'],
  dewey: [1.66, 4, 3, 4, 3, 3, 'shove', 'dive', 'whirl', 'heave', 'overdue'],
  margo: [2.02, 3, 3, 4, 4, 3, 'shove', 'slide', 'kick', 'sweep', 'topshelf'],
  viola: [1.82, 4, 2, 4, 3, 2, 'swat', 'slide', 'whirl', 'spring', 'encore'],
  hobb: [1.92, 3, 5, 3, 3, 4, 'bump', 'dive', 'stomp', 'heave', 'sandbag'],
  tilly: [1.64, 5, 2, 3, 3, 2, 'shove', 'slide', 'kick', 'spring', 'halftime'],
  gus: [2.1, 2, 5, 3, 2, 4, 'bump', 'tackle', 'stomp', 'sweep', 'bigbell'],
}

export const roster = Object.fromEntries(Object.entries(rows).map(
  ([id, [height, speed, power, touch, hops, grit, stand, run, air, rise, skill]]) =>
    [id, { id, height, speed, power, touch, hops, grit, attacks: { stand, run, air, rise }, skill }],
)) as Record<PlayerId, Traits>

export const teams: Record<TeamId, readonly [PlayerId, PlayerId]> = {
  puddle: ['juno', 'bram'],
  deep: ['sable', 'moss'],
  liners: ['pip', 'dot'],
  night: ['zia', 'otto'],
  bloomers: ['fern', 'basil'],
  bookends: ['dewey', 'margo'],
  understudies: ['viola', 'hobb'],
  seconds: ['tilly', 'gus'],
}

// Where each team plays at home.
export const homes: Record<TeamId, CourtId> = {
  puddle: 'lido', deep: 'pontoon', liners: 'roof', night: 'roundhouse', bloomers: 'glasshouse', bookends: 'library', understudies: 'playhouse', seconds: 'loft',
}
