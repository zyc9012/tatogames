export const difficulties = ['easy', 'normal', 'hard'] as const
export type Difficulty = typeof difficulties[number]

export function isDifficulty(value: unknown): value is Difficulty {
  return difficulties.some(level => level === value)
}

// Reaction and aim error scale the original guard. Tracking is a response
// rate per second; call intervals and entry waits are in simulation seconds.
// Pursuit is how often, and for how long, one goes on firing at somebody who
// has just slipped behind thin cover.
export const skills = {
  easy:   { reaction: 1.35, tracking: 7,  aimError: 1.3, callInterval: .5,   entryWait: .75, pursuit: { chance: .15, time: .5 } },
  normal: { reaction: 1,    tracking: 12, aimError: 1,   callInterval: .25,  entryWait: 2.25, pursuit: { chance: .45, time: .8 } },
  hard:   { reaction: .78,  tracking: 17, aimError: .83, callInterval: .125, entryWait: 3, pursuit: { chance: .8, time: 1.5 } },
} as const
