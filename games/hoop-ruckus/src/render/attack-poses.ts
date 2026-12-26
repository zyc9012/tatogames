import type { AttackId } from '../simulation/roster.ts'
import { ease, mix, pair } from './easing.ts'
import type { Motion, Pose } from './poses.ts'

// Snaps out in `rise` seconds, holds until `until`, and is back after another `fall`.
const snap = (t: number, rise: number, until: number, fall: number) => ease(t / rise) * (1 - ease((t - until) / fall))

// Both palms, straight ahead.
function shove({ t }: Motion): Pose {
  const thrust = snap(t, 0.07, 0.24, 0.18)
  return {
    joints: {
      spine: [0.2 + 0.32 * thrust, 0, 0], chest: [0.1 + 0.16 * thrust, 0, 0], head: [-0.2 - 0.2 * thrust, 0, 0],
      ...pair('armL', 'armR', [mix(-0.5, -1.62, thrust), 0, 0.14]), ...pair('foreL', 'foreR', [mix(-2.1, -0.08, thrust), 0, 0]),
      ...pair('handL', 'handR', [-1.15 * thrust, 0, 0]),
      legL: [mix(-0.3, -1.05, thrust), 0, 0.1], shinL: [mix(0.4, 0.95, thrust), 0, 0], footL: [0.05, 0, 0],
      legR: [mix(0, 0.62, thrust), 0, -0.1], shinR: [0.32, 0, 0], footR: [0.3 * thrust, 0, 0],
    },
    mouth: 0.8 * thrust + 0.1, brow: -1,
  }
}

// Turns side on and swings a hip in.
function bump({ t }: Motion): Pose {
  const hit = snap(t, 0.09, 0.22, 0.2)
  return {
    joints: {
      hips: [0, 0, 0.34 * hit], spine: [0.08, 0, -0.5 * hit], chest: [0.05, 0, -0.24 * hit], head: [-0.1, 1.1 * hit, 0.3 * hit],
      armL: [-0.4, 0, 0.5 + 0.9 * hit], foreL: [-1.7, 0, 0], armR: [-0.7, 0, -0.35], foreR: [-1.6, 0, 0],
      legL: [-0.4, 0, 0.12 + 0.3 * hit], shinL: [0.75, 0, 0], footL: [-0.35, 0, -0.2], legR: [-0.3, 0, -0.3 * hit], shinR: [0.6, 0, 0], footR: [-0.3, 0, 0.1],
    },
    yaw: -1.25 * hit, mouth: 0.6, brow: -0.8,
  }
}

// One long flat-handed swipe across the body.
function swat({ t }: Motion): Pose {
  const cock = ease(t / 0.05)
  const swing = ease((t - 0.04) / 0.13)
  const back = ease((t - 0.22) / 0.14)
  return {
    joints: {
      spine: [0.24, mix(-0.3, 0.35, swing) * (1 - back), 0], chest: [0.1, mix(-0.6 * cock, 0.65, swing) * (1 - back), 0], head: [-0.2, -0.3 * swing * (1 - back), 0],
      armR: [mix(-1.35, -0.3, back), mix(-1.35 * cock, 0.95, swing) * (1 - back), -0.15], foreR: [mix(-0.15, -0.8, back), 0, 0], handR: [0, 0, 0.3],
      armL: [0.35, 0, 0.6], foreL: [-1.1, 0, 0],
      legL: [-0.75, 0, 0.14], shinL: [0.8, 0, 0], footL: [0, 0, 0], legR: [0.4, 0, -0.14], shinR: [0.4, 0, 0], footR: [0.2, 0, 0],
    },
    mouth: 0.5, brow: -0.9,
  }
}

// Shoulder first, with that arm folded across the chest.
function tackle({ t, clock }: Motion): Pose {
  const hit = snap(t, 0.06, 0.26, 0.16)
  const stride = Math.sin(clock * 22)
  return {
    joints: {
      spine: [0.3 + 0.45 * hit, -0.45 * hit, 0], chest: [0.15 + 0.15 * hit, -0.55 * hit, 0], head: [-0.4 - 0.25 * hit, 0.7 * hit, 0],
      armL: [-1.05, 0.5 * hit, 0.35], foreL: [-2.0, 0, 0], armR: [0.7 * hit, 0, -0.4], foreR: [-1.1, 0, 0],
      legL: [-0.5 - 0.6 * stride, 0, 0.08], shinL: [0.7 + 0.4 * stride, 0, 0], legR: [-0.3 + 0.7 * stride, 0, -0.08], shinR: [0.8 - 0.4 * stride, 0, 0],
      ...pair('footL', 'footR', [0.1, 0, 0]),
    },
    mouth: 0.9, brow: -1,
  }
}

// Feet first along the floor, leaning back on one hand.
function slide({ t, length }: Motion): Pose {
  const low = ease(t / 0.1) * (1 - ease((t - length + 0.16) / 0.16))
  return {
    joints: {
      spine: [0.35 * low, 0, 0], chest: [0.3 * low, 0.25 * low, 0], head: [0.35 * low, 0, 0],
      armL: [0.9 * low, 0, 0.9], foreL: [-0.2, 0, 0], armR: [-1.5 * low, 0, -0.5], foreR: [-0.5, 0, 0],
      legL: [-0.5 * low, 0, 0.05], shinL: [0.05, 0, 0], footL: [-0.5 * low, 0, 0], legR: [-1.2 * low, 0, -0.25 * low], shinR: [1.7 * low, 0, 0], footR: [0.3, 0, 0],
    },
    tumble: -1.18 * low, lift: -0.15 * low, mouth: 0.7, brow: -0.7,
  }
}

// Flat out with both arms ahead.
function dive({ t }: Motion): Pose {
  const flat = ease(t / 0.12)
  return {
    joints: {
      spine: [-0.18 * flat, 0, 0], chest: [-0.22 * flat, 0, 0], head: [-0.75 * flat, 0, 0],
      ...pair('armL', 'armR', [mix(-0.6, -2.9, flat), 0, 0.18]), ...pair('foreL', 'foreR', [mix(-1.4, -0.12, flat), 0, 0]),
      ...pair('legL', 'legR', [0.2 * flat, 0, 0.1]), ...pair('shinL', 'shinR', [0.35 * flat, 0, 0]), ...pair('footL', 'footR', [0.8 * flat, 0, 0]),
    },
    tumble: 1.32 * flat, lift: -0.36 * flat, mouth: 1, brow: -0.6,
  }
}

// Knees up, then both feet driven at the floor.
function stomp({ t }: Motion): Pose {
  const drive = ease((t - 0.05) / 0.08)
  return {
    joints: {
      spine: [mix(0.3, -0.08, drive), 0, 0], chest: [0.05, 0, 0], head: [0.25 * drive, 0, 0],
      ...pair('armL', 'armR', [mix(-1.4, -2.75, drive), 0, 0.55]), ...pair('foreL', 'foreR', [-0.4, 0, 0]),
      ...pair('legL', 'legR', [mix(-1.6, -0.12, drive), 0, 0.12]), ...pair('shinL', 'shinR', [mix(2, 0.1, drive), 0, 0]), ...pair('footL', 'footR', [0, 0, 0]),
    },
    mouth: 1, brow: -1,
  }
}

// Side on in the air behind one straight leg.
function kick({ t }: Motion): Pose {
  const out = ease(t / 0.09) * (1 - 0.7 * ease((t - 0.36) / 0.2))
  return {
    joints: {
      spine: [0.35 * out, 0, 0], chest: [0.3 * out, 0.4 * out, 0], head: [0.2 * out, -0.3 * out, 0],
      armL: [0.3, 0, 1.25 * out], foreL: [-0.5, 0, 0], armR: [-0.7, 0, -0.9 * out], foreR: [-1.3, 0, 0],
      legR: [-1.55 * out, 0, 0], shinR: [mix(1.4, 0.02, out), 0, 0], footR: [-0.45 * out, 0, 0],
      legL: [-0.9 * out, 0, 0.3], shinL: [2.1 * out, 0, 0], footL: [0.4, 0, 0],
    },
    tumble: -0.62 * out, lift: 0.12 * out, mouth: 1, brow: -1,
  }
}

// Arms straight out, spinning like a top.
function whirl({ t }: Motion): Pose {
  const open = ease(t / 0.08)
  return {
    joints: {
      spine: [0.06, 0, 0], chest: [0, 0, 0], head: [-0.1, 0, 0],
      ...pair('armL', 'armR', [0, 0, 1.5 * open]), ...pair('foreL', 'foreR', [-0.05, 0, 0]),
      legL: [-0.1, 0, 0.05], shinL: [0.15, 0, 0], legR: [-0.7, 0, -0.1], shinR: [1.5, 0, 0], ...pair('footL', 'footR', [0.6, 0, 0]),
    },
    yaw: 19 * t, mouth: 0.8, brow: 0.2,
  }
}

// Scoops up from the knees and throws both arms at the sky.
function heave({ t }: Motion): Pose {
  const up = ease((t - 0.03) / 0.13)
  return {
    joints: {
      spine: [mix(0.75, -0.2, up), 0, 0], chest: [mix(0.3, -0.25, up), 0, 0], head: [mix(-0.5, -0.35, up), 0, 0],
      ...pair('armL', 'armR', [mix(-0.25, -2.8, up), 0, 0.12]), ...pair('foreL', 'foreR', [mix(-0.5, -0.3, up), 0, 0]), ...pair('handL', 'handR', [mix(-0.6, -0.8, up), 0, 0]),
      ...pair('legL', 'legR', [mix(-1.25, -0.12, up), 0.1, 0.2]), ...pair('shinL', 'shinR', [mix(1.9, 0.15, up), 0, 0]), ...pair('footL', 'footR', [mix(-0.65, 0.1, up), 0, -0.18]),
    },
    mouth: 0.9, brow: -0.7,
  }
}

// Down on one bent leg while the other scythes round.
function sweep({ t, length }: Motion): Pose {
  const low = ease(t / 0.06) * (1 - ease((t - length + 0.14) / 0.14))
  return {
    joints: {
      spine: [0.55 * low, 0, 0.2 * low], chest: [0.2 * low, 0, 0], head: [-0.5 * low, 0, 0],
      armL: [-0.9 * low, 0, 0.8], foreL: [-0.2, 0, 0], armR: [0.4 * low, 0, -1.1 * low], foreR: [-0.4, 0, 0],
      legL: [-1.75 * low, 0, 0.25], shinL: [2.35 * low, 0, 0], footL: [-0.6 * low, 0, -0.25], legR: [-0.55 * low, 0, -1.2 * low], shinR: [0.05, 0, 0], footR: [0.1, 0, 0],
    },
    yaw: 2 * Math.PI * ease(t / 0.36), mouth: 0.5, brow: -0.9,
  }
}

// Bursts out of the crouch behind the top of the head.
function spring({ t }: Motion): Pose {
  const burst = snap(t, 0.07, 0.24, 0.18)
  return {
    joints: {
      spine: [0.4 + 0.5 * burst, 0, 0], chest: [0.2 + 0.25 * burst, 0, 0], head: [-0.45, 0, 0],
      ...pair('armL', 'armR', [0.2 + 0.85 * burst, 0, 0.4]), ...pair('foreL', 'foreR', [-0.3, 0, 0]),
      legL: [-0.95, 0, 0.1], shinL: [mix(1.5, 0.8, burst), 0, 0], footL: [0, 0, 0], legR: [mix(-0.9, 0.85, burst), 0, -0.1], shinR: [mix(1.6, 0.15, burst), 0, 0], footR: [0.6 * burst, 0, 0],
    },
    mouth: 0.8, brow: -1,
  }
}

export const attackPoses: Record<AttackId, (motion: Motion) => Pose> = {
  shove, bump, swat, tackle, slide, dive, stomp, kick, whirl, heave, sweep, spring,
}
