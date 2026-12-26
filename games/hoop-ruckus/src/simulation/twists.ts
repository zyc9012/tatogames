// One change to the rules for a whole match, the same for both sides unless it says so:
// brisk: halves last a minute
// market: the crowd throws in every kind of thing, and much more often
// loose: hoops come off twice as easily
// spring: everyone jumps much higher
// lofty: a basket that starts at the top board is worth 2 more
// behind: the rivals start with 6 points
// stay: hoops stay where they are at half-time
export const twists = ['brisk', 'market', 'loose', 'spring', 'lofty', 'behind', 'stay'] as const
export type TwistId = typeof twists[number]

export const headStart = 6
export const loft = 2
