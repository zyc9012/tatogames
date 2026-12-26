import type { Player } from './player.ts'

// Things to wear in the cup. Each one changes how somebody plays rather than a rating:
// kite: one more jump in the air
// mitts: catches from further away
// boots: landing shakes every rival close by
// socks: the skill is ready after two steps instead of three
// toffee: the ball only comes loose in a fall
// wrench: pulls hoops off twice as fast
// watch: a longer moment for the perfect release
// thermos: back up in half the time after a fall
// urchin: whoever hits them stumbles too
// glasses: baskets from outside the arc are worth one more
// radio: their side runs faster for a while after scoring
// ticket: the crowd throws more in, and towards them
export const gearIds = [
  'kite', 'mitts', 'boots', 'socks', 'toffee', 'wrench', 'watch', 'thermos', 'urchin', 'glasses', 'radio', 'ticket',
] as const
export type GearId = typeof gearIds[number]

// Metres and seconds that the numbers in the list above stand for.
export const longArms = 0.22
export const tremor = 1.3
export const groove = 6

export const wearer = (players: readonly Player[], id: GearId) => players.find(player => player.wears(id)) ?? null
