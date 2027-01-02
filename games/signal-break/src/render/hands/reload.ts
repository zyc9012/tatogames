import type { WeaponName } from '../../simulation/firearm.ts'

// Rows of a time and what holds then. The times are shares of the reload.
export type Track = readonly (readonly number[])[]

interface Reload {
  // How the gun moves away from where it is held: metres to the right, up and
  // back, then radians of pitch, yaw and roll.
  gun: Track
  // The same for the magazine from its seat, in the frame of the gun. Half way
  // it is below the edge of the picture, where the full one takes its place.
  magazine: Track
  // How far the action is back in metres, or the progress of a bolt cycle. The
  // last shot of a pistol locks it back; otherwise nobody has to touch it.
  action: Track
  // When the left hand lets go of the gun, has the magazine, lets go of it, has
  // the action, lets go of that and is back. Without the action it skips two.
  left: readonly number[]
}

// A smooth curve through the keys. It rests where two are equal and never
// overshoots one that is higher or lower than both of its neighbours.
export function sample(track: Track, t: number, out: number[] = []) {
  const last = track.length - 1
  let i = 0
  while (i < last - 1 && t > track[i + 1]![0]!) i++
  const a = track[i]!, b = track[i + 1]!
  const span = b[0]! - a[0]!, x = Math.min(1, Math.max(0, (t - a[0]!) / span))
  const before = track[i - 1], after = track[i + 2]

  // The slope at a key is the harmonic mean of those on both sides.
  const slope = (p: readonly number[] | undefined, q: readonly number[], r: readonly number[] | undefined, k: number) => {
    if (!p || !r) return 0
    const left = (q[k]! - p[k]!) / (q[0]! - p[0]!), right = (r[k]! - q[k]!) / (r[0]! - q[0]!)
    return left * right > 0 ? 2 * left * right / (left + right) : 0
  }
  const xx = x * x, xxx = xx * x
  for (let k = 1; k < a.length; k++) {
    out[k - 1] = (2 * xxx - 3 * xx + 1) * a[k]! + (3 * xx - 2 * xxx) * b[k]! +
      span * ((xxx - 2 * xx + x) * slope(before, a, b, k) + (xxx - xx) * slope(a, b, after, k))
  }
  return out
}

export const reloads: Record<WeaponName, Reload> = {
  USP: {
    gun: [[0, 0, 0, 0, 0, 0, 0], [.16, .005, .06, 0, .16, .22, -.85], [.52, .005, .057, 0, .16, .22, -.85],
      [.57, .009, .066, 0, .18, .22, -.85], [.71, -.015, .015, 0, .09, .3, .1], [.8, -.015, .015, .01, .1, .3, .1],
      [1, 0, 0, 0, 0, 0, 0]],
    magazine: [[0, 0, 0, 0, 0, 0, 0], [.17, 0, 0, 0, 0, 0, 0], [.25, 0, -.11, .031, 0, 0, 0], [.35, .06, -.26, .07, 0, 0, .1],
      [.4, .06, -.26, .07, 0, 0, .1], [.49, 0, -.115, .033, 0, 0, 0], [.56, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
    action: [[0, .034], [.73, .034], [.785, .04], [.81, 0], [1, 0]],
    left: [.02, .15, .59, .72, .79, .97],
  },
  'Desert Eagle': {
    gun: [[0, 0, 0, 0, 0, 0, 0], [.16, .005, .06, 0, .16, .22, -.85], [.52, .005, .057, 0, .16, .22, -.85],
      [.57, .009, .066, 0, .18, .22, -.85], [.71, -.015, .015, 0, .09, .3, .1], [.8, -.015, .015, .01, .1, .3, .1],
      [1, 0, 0, 0, 0, 0, 0]],
    magazine: [[0, 0, 0, 0, 0, 0, 0], [.17, 0, 0, 0, 0, 0, 0], [.25, 0, -.11, .022, 0, 0, 0], [.35, .06, -.26, .05, 0, 0, .1],
      [.4, .06, -.26, .05, 0, 0, .1], [.49, 0, -.115, .023, 0, 0, 0], [.56, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
    action: [[0, .034], [.73, .034], [.785, .04], [.81, 0], [1, 0]],
    left: [.02, .15, .59, .72, .79, .97],
  },
  'AK-47': {
    gun: [[0, 0, 0, 0, 0, 0, 0], [.15, -.015, .03, 0, .05, .14, -.42], [.5, -.015, .028, 0, .05, .14, -.42],
      [.56, -.015, .036, 0, .06, .14, -.42], [.71, -.02, -.03, 0, .04, .1, .75], [.8, -.02, -.03, .012, .05, .1, .75],
      [1, 0, 0, 0, 0, 0, 0]],
    magazine: [[0, 0, 0, 0, 0, 0, 0], [.16, 0, 0, 0, 0, 0, 0], [.21, 0, -.012, -.01, .34, 0, 0],
      [.27, -.01, -.11, -.02, .36, 0, 0],
      [.35, -.06, -.3, .04, .2, 0, .2], [.39, -.06, -.3, .04, .2, 0, .2], [.49, 0, -.03, -.016, .36, 0, 0],
      [.555, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
    action: [[0, 0], [.73, 0], [.805, .075], [.83, 0], [1, 0]],
    left: [.02, .14, .58, .72, .815, .98],
  },
  M4A4: {
    gun: [[0, 0, 0, 0, 0, 0, 0], [.15, -.015, .05, 0, .05, .14, -.5], [.5, -.015, .048, 0, .05, .14, -.5],
      [.56, -.015, .056, 0, .06, .14, -.5], [.71, .012, -.03, -.04, .02, .06, -.04], [.8, .012, -.03, -.025, .03, .06, -.04],
      [1, 0, 0, 0, 0, 0, 0]],
    magazine: [[0, 0, 0, 0, 0, 0, 0], [.16, 0, 0, 0, 0, 0, 0], [.25, 0, -.108, 0, 0, 0, 0],
      [.35, -.07, -.29, .04, 0, 0, .2], [.39, -.07, -.29, .04, 0, 0, .2], [.475, 0, -.108, 0, 0, 0, 0],
      [.555, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
    action: [[0, 0], [.73, 0], [.805, .064], [.83, 0], [1, 0]],
    left: [.02, .14, .58, .72, .81, .98],
  },
  AWP: {
    gun: [[0, 0, 0, 0, 0, 0, 0], [.13, -.01, .045, 0, .04, .14, -.4], [.44, -.01, .043, 0, .04, .14, -.4],
      [.49, -.01, .051, 0, .05, .14, -.4], [.64, 0, .01, 0, .01, .03, .05], [.88, 0, .01, 0, .01, .03, .05],
      [1, 0, 0, 0, 0, 0, 0]],
    magazine: [[0, 0, 0, 0, 0, 0, 0], [.14, 0, 0, 0, 0, 0, 0], [.22, 0, -.07, 0, 0, 0, 0], [.32, -.07, -.27, .04, 0, 0, .2],
      [.36, -.07, -.27, .04, 0, 0, .2], [.44, 0, -.07, 0, 0, 0, 0], [.49, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
    action: [[0, 0], [.56, .15], [.7, .47], [.84, .76], [.95, 1], [1, 1]],
    left: [.02, .12, .52, .66],
  },
}
