export interface Quality {
  // Most pixels to draw, and samples for smooth edges.
  pixels: number
  samples: number
  // Whether floors reflect, and whether shade is worked out for every pixel.
  mirror: boolean
  veil: boolean
}

// From the best picture down to the quickest.
export const qualities: readonly Quality[] = [
  { pixels: 4_200_000, samples: 4, mirror: true, veil: true },
  { pixels: 3_000_000, samples: 4, mirror: true, veil: true },
  { pixels: 2_000_000, samples: 4, mirror: false, veil: true },
  { pixels: 1_400_000, samples: 2, mirror: false, veil: false },
]

// Frames to watch before deciding anything, and the milliseconds one may take.
const watched = 80
const budget = 1000 / 50

// Watches how long frames take, and steps the quality down on a device that cannot keep up.
export class Pace {
  level: number
  private readonly start: number
  private times: number[] = []
  // What a frame took before the first step down.
  private before = 0
  private settled = false

  constructor(start = 0) {
    this.level = this.start = start
  }

  // Takes the milliseconds since the last frame, and returns whether the level changed.
  tick(ms: number) {
    // A long gap is a tab coming back, not a slow frame.
    if (this.settled || ms > 250) return false
    this.times.push(ms)
    if (this.times.length < watched) return false

    // The middle one, so that a few hitches don't count.
    const typical = this.times.sort((a, b) => a - b)[watched >> 1]!
    this.times = []
    if (typical <= budget) return false

    if (this.level < qualities.length - 1) {
      // Screens only show whole frames, so one step may not show yet. Keep going to the end.
      this.before ||= typical
      this.level++
      return true
    }
    this.settled = true
    // If even the quickest picture is no faster, something else is slow, so keep the best one.
    if (typical < this.before * 0.9 || !this.before) return false
    this.level = this.start
    return true
  }
}
