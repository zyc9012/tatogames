import type { Action } from '../simulation/player.ts'
import type { AttackId } from '../simulation/roster.ts'
import { attackPoses } from './attack-poses.ts'
import { clamp01, ease, mix, pair } from './easing.ts'
import type { BoneName } from './skeleton.ts'

// Joint angles in radians, about each joint's own x, y and z.
//
// Limbs hang along -y, so a negative x swings an arm or leg forward and a
// positive x bends a knee. On the left (+x) a positive z lifts the arm out to
// the side; on the right it is a negative z. Trunk joints lean forward on +x.
export type Angles = readonly [number, number, number]

export interface Pose {
  joints: Partial<Record<BoneName, Angles>>
  // Whole-body turn about y, and lean about x, both around the feet or the hips.
  yaw?: number
  tumble?: number
  // Metres to lift the body when it is not standing on its feet.
  lift?: number
  // 0 is a relaxed line and 1 a shout.
  mouth?: number
  // Positive raises the brows and negative knits them.
  brow?: number
}

export interface Motion {
  action: Action
  attack: AttackId
  // Seconds into the action, and its length if it has one.
  t: number
  length: number
  // Just landed or just up, and still low.
  crouched: boolean
  // Metres per second over the floor, and phase of the stride in radians.
  speed: number
  running: boolean
  stride: number
  // Seconds of continuous time, for breathing and swaying.
  clock: number
  airborne: boolean
  rising: boolean
  holding: boolean
  guarding: boolean
  cannonball: boolean
  // Climbing steps through the air, and whirling with the ball held out.
  stairs: boolean
  whirling: boolean
  // On the step of a trolley, and with both arms stuck inside a swim ring.
  riding: boolean
  pinned: boolean
  // Holding the ankles of someone on their shoulders.
  carrying: boolean
  // Celebrating after a basket or a win, or dejected after a loss.
  mood: 'none' | 'joy' | 'gloom'
  // Seconds since the last pass, for the follow-through.
  passed: number
}

function stand({ clock, guarding, holding, mood, crouched }: Motion): Pose {
  const breath = Math.sin(clock * 2.2)

  if (mood === 'joy') {
    const pump = Math.sin(clock * 11)
    return {
      joints: {
        spine: [-0.06, 0, 0], chest: [-0.12, 0, 0.05 * pump], head: [-0.18, 0, 0.06 * pump],
        ...pair('armL', 'armR', [-2.65 + 0.22 * pump, 0, 0.45]), ...pair('foreL', 'foreR', [-0.55 - 0.35 * pump, 0, 0]),
        ...pair('legL', 'legR', [-0.18 - 0.16 * pump, 0, 0.14]), ...pair('shinL', 'shinR', [0.36 + 0.32 * pump, 0, 0]),
        ...pair('footL', 'footR', [-0.18 - 0.16 * pump, 0, -0.14]),
      },
      mouth: 1, brow: 0.8,
    }
  }

  if (mood === 'gloom') {
    return {
      joints: {
        spine: [0.3, 0, 0], chest: [0.32, 0, 0.03 * breath], neck: [0.25, 0, 0], head: [0.3, 0.12 * Math.sin(clock), 0],
        ...pair('armL', 'armR', [-0.62, 0, 0.12]), ...pair('foreL', 'foreR', [-0.12, 0, 0]),
        ...pair('legL', 'legR', [-0.42, 0, 0.12]), ...pair('shinL', 'shinR', [0.66, 0, 0]), ...pair('footL', 'footR', [-0.24, 0, -0.1]),
      },
      mouth: 0.05, brow: 0.9,
    }
  }

  // Low, wide stances on both sides of the ball.
  const crouch = crouched ? 1.05 : guarding ? 0.62 : holding ? 0.45 : 0.24
  return {
    joints: {
      spine: [0.12 + crouch * 0.28 + 0.015 * breath, 0, 0], chest: [0.05 + 0.02 * breath, 0, 0], head: [-0.12 - crouch * 0.24, 0, 0],
      ...pair('armL', 'armR', guarding ? [-0.72, 0.2, 0.92] : [-0.16 - 0.02 * breath, 0, 0.2]),
      ...pair('foreL', 'foreR', guarding ? [-1.05, 0, 0] : [-0.52, 0, 0]),
      ...pair('handL', 'handR', guarding ? [-0.35, 0, 0] : [0, 0, 0]),
      ...pair('legL', 'legR', [-crouch * 0.95, 0.18, 0.16 + crouch * 0.22]), ...pair('shinL', 'shinR', [crouch * 1.55, 0, 0]),
      ...pair('footL', 'footR', [-crouch * 0.6, 0, -0.14 - crouch * 0.18]),
    },
    mouth: 0.12, brow: guarding ? -0.5 : 0,
  }
}

function run(motion: Motion): Pose {
  const { stride, speed, holding, running } = motion
  // Walking stays upright with loose arms. Running leans in and pumps them.
  const power = running ? clamp01(speed / 5.6) : 0.62 * clamp01(speed / 4)
  const bent = running ? 1.35 : 0.7
  const swing = Math.sin(stride)
  const left = Math.cos(stride)
  // The knee folds as its leg swings through, and extends to meet the floor.
  const fold = (phase: number) => 0.22 + 1.5 * power * Math.max(0, phase) ** 1.15
  const reach = 0.36 + 0.62 * power

  return {
    joints: {
      hips: [0, -0.16 * swing * power, 0.05 * left * power],
      spine: [running ? 0.36 : 0.1, 0.12 * swing * power, 0],
      chest: [0.06, 0.24 * swing * power, 0],
      head: [running ? -0.34 : -0.12, -0.14 * swing * power, 0],
      legL: [-0.12 - reach * swing, 0, 0.04], legR: [-0.12 + reach * swing, 0, -0.04],
      shinL: [fold(Math.cos(stride + 0.5)), 0, 0], shinR: [fold(-Math.cos(stride + 0.5)), 0, 0],
      footL: [-0.1 + 0.35 * Math.max(0, -swing) * power, 0, 0], footR: [-0.1 + 0.35 * Math.max(0, swing) * power, 0, 0],
      armL: [0.08 + 0.95 * swing * power, 0, holding ? 0.55 : 0.2], armR: [0.08 - 0.95 * swing * power, 0, holding ? -0.55 : -0.2],
      foreL: [-bent - 0.3 * swing, 0, 0], foreR: [-bent + 0.3 * swing, 0, 0],
    },
    mouth: 0.18 + 0.12 * power, brow: -0.25,
  }
}

function air({ t, rising, holding }: Motion): Pose {
  const up = ease(t / 0.12)
  return {
    joints: {
      spine: [-0.05, 0, 0], chest: [-0.14 * up, 0, 0], head: [-0.32, 0, 0],
      ...pair('armL', 'armR', holding ? [-1.6, 0, 0.3] : [mix(-0.8, -2.95, up), 0, 0.2]), ...pair('foreL', 'foreR', [holding ? -1.1 : -0.12, 0, 0]),
      ...pair('handL', 'handR', [-0.25, 0, 0]),
      legL: [rising ? -0.32 : -0.42, 0, 0.06], legR: [rising ? 0.2 : -0.2, 0, -0.06],
      shinL: [rising ? 0.72 : 0.62, 0, 0], shinR: [rising ? 0.4 : 0.5, 0, 0], footL: [0.42, 0, 0], footR: [0.42, 0, 0],
    },
    mouth: 0.5, brow: 0.4,
  }
}

function dunk({ t, length, cannonball }: Motion): Pose {
  const u = clamp01(t / length)

  if (cannonball && u < 0.72) {
    // Knees to the chest and over twice, like a cannonball off the high board.
    const tuck = ease(u / 0.16) * (1 - ease((u - 0.58) / 0.14))
    return {
      joints: {
        hips: [0.15 * tuck, 0, 0], spine: [0.55 * tuck, 0, 0], chest: [0.5 * tuck, 0, 0], head: [0.3 * tuck, 0, 0],
        ...pair('legL', 'legR', [-2.15 * tuck, 0, 0.12]), ...pair('shinL', 'shinR', [2.25 * tuck + 0.2, 0, 0]), ...pair('footL', 'footR', [0.3, 0, 0]),
        ...pair('armL', 'armR', [mix(-2.6, -1.25, tuck), 0, 0.3]), ...pair('foreL', 'foreR', [-1.3 * tuck - 0.2, 0, 0]),
      },
      tumble: 4 * Math.PI * ease(u / 0.68), mouth: 1, brow: 0.6,
    }
  }

  const slam = ease((u - 0.68) / 0.32)
  return {
    joints: {
      spine: [mix(-0.22, 0.24, slam), 0, 0], chest: [mix(-0.3, 0.22, slam), mix(-0.35, 0.12, slam), 0], head: [mix(-0.35, 0.05, slam), 0, 0],
      armR: [mix(-3.05, -2.2, slam), 0, -0.1], foreR: [mix(-1.1, -0.1, slam), 0, 0],
      armL: [mix(-1.5, -0.5, slam), 0, mix(0.7, 1.1, slam)], foreL: [-0.6, 0, 0],
      legL: [-1.25, 0, 0.12], shinL: [1.6, 0, 0], footL: [0.35, 0, 0],
      legR: [mix(0.35, 0.1, slam), 0, -0.1], shinR: [mix(0.75, 0.5, slam), 0, 0], footR: [0.5, 0, 0],
    },
    mouth: 1, brow: -0.6,
  }
}

// Knees soft and arms out, on somebody's shoulders.
function balance({ clock, holding }: Motion): Pose {
  const sway = Math.sin(clock * 3.4)
  return {
    joints: {
      hips: [0, 0, 0.05 * sway], spine: [0.1, 0, -0.07 * sway], chest: [0, 0, -0.05 * sway], head: [-0.05, 0, 0.05 * sway],
      ...(holding ? {} : { armL: [-0.3, 0, 1.35 + 0.22 * sway], armR: [-0.3, 0, -1.35 + 0.22 * sway], ...pair('foreL', 'foreR', [-0.25, 0, 0]) }),
      ...pair('legL', 'legR', [-0.32, 0, 0.16]), ...pair('shinL', 'shinR', [0.55, 0, 0]), ...pair('footL', 'footR', [-0.22, 0, -0.14]),
    },
    mouth: 0.5, brow: 0.7,
  }
}

// Balancing on a step with both hands on the bar.
function ride({ clock, speed }: Motion): Pose {
  const rock = Math.sin(clock * 9) * Math.min(1, speed / 8)
  return {
    joints: {
      spine: [0.3, 0, 0.04 * rock], chest: [0.1, 0, 0], head: [-0.32, 0, 0],
      ...pair('armL', 'armR', [-1.05, 0, 0.2]), ...pair('foreL', 'foreR', [-0.6, 0, 0]),
      legL: [-0.45, 0, 0.06], shinL: [0.75 + 0.06 * rock, 0, 0], footL: [-0.3, 0, 0],
      legR: [0.25 + 0.3 * rock, 0, -0.06], shinR: [0.55, 0, 0], footR: [0.1, 0, 0],
    },
    mouth: 0.3 + 0.5 * Math.min(1, speed / 8), brow: 0.4,
  }
}

// Up one unseen step after another, with the ball held high.
function climb(motion: Motion): Pose {
  const u = clamp01(motion.t / motion.length)
  const place = ease((u - 0.86) / 0.14)
  const base = run({ ...motion, running: false, speed: 4, stride: u * Math.PI * 6 })
  return {
    ...base,
    joints: { ...base.joints, spine: [0.02, 0, 0], chest: [-0.12, 0, 0], head: [-0.25, 0, 0], armR: [mix(-2.7, -2.2, place), 0, -0.12], foreR: [mix(-0.5, -0.1, place), 0, 0], armL: [-0.4, 0, 0.7], foreL: [-0.7, 0, 0] },
    mouth: 0.2, brow: 0.5,
  }
}

// Spinning flat out, leaning back against the weight of the ball.
function twirl({ t }: Motion): Pose {
  return {
    joints: {
      spine: [-0.18, 0, 0], chest: [-0.1, 0, 0], head: [0.1, 0, 0],
      ...pair('armL', 'armR', [-1.5, 0, 0.1]), ...pair('foreL', 'foreR', [-0.15, 0, 0]),
      ...pair('legL', 'legR', [-0.35, 0, 0.22]), ...pair('shinL', 'shinR', [0.55, 0, 0]), ...pair('footL', 'footR', [-0.2, 0, -0.2]),
    },
    yaw: ease(t / 0.2) * 17 * t, mouth: 0.9, brow: -0.8,
  }
}

// Head down and shoulder first, with the ball tucked away.
function barge(motion: Motion): Pose {
  const base = run({ ...motion, running: true, speed: 8, stride: motion.clock * 22 })
  return {
    ...base,
    joints: { ...base.joints, spine: [0.6, 0.25, 0], chest: [0.3, 0.2, 0], head: [-0.6, -0.3, 0] },
    mouth: 0.9, brow: -1,
  }
}

function hang({ t }: Motion): Pose {
  const sway = Math.exp(-t * 3) * Math.sin(t * 15)
  return {
    joints: {
      spine: [0.12 * sway, 0, 0], chest: [-0.1, 0, 0], head: [-0.3, 0, 0],
      armR: [-2.95, 0, -0.06], foreR: [-0.05, 0, 0], armL: [-2.95, 0, 0.06], foreL: [-0.05, 0, 0],
      ...pair('legL', 'legR', [-0.7 - 0.4 * sway, 0, 0.18]), ...pair('shinL', 'shinR', [1.2 + 0.3 * sway, 0, 0]), ...pair('footL', 'footR', [0.4, 0, 0]),
    },
    mouth: 1, brow: 0.7,
  }
}

function spin({ t, length }: Motion): Pose {
  const u = clamp01(t / length)
  return {
    joints: {
      hips: [0, 0, 0], spine: [0.42, 0, 0], chest: [0.24, 0.2, 0], head: [-0.3, 0.5 * Math.sin(u * Math.PI * 2), 0],
      ...pair('armL', 'armR', [-0.8, 0, 0.18]), ...pair('foreL', 'foreR', [-1.7, 0, 0]),
      legL: [-0.75, 0, 0.12], shinL: [1.15, 0, 0], footL: [-0.35, 0, 0], legR: [-0.42 + 0.3 * Math.sin(u * 9), 0, -0.2], shinR: [1.0, 0, 0], footR: [-0.3, 0, 0],
    },
    yaw: 2 * Math.PI * ease(u), mouth: 0.4, brow: -0.4,
  }
}

function stagger({ t, clock }: Motion): Pose {
  const flail = Math.sin(clock * 24) * Math.exp(-Math.max(0, t) * 3)
  return {
    joints: {
      spine: [-0.34, 0, 0.12 * flail], chest: [-0.22, 0.2 * flail, 0], head: [0.18, 0, 0.2 * flail],
      armL: [-0.9 + 0.7 * flail, 0, 1.35], armR: [-0.9 - 0.7 * flail, 0, -1.35], ...pair('foreL', 'foreR', [-0.5, 0, 0]),
      legL: [-0.72 + 0.3 * flail, 0, 0.18], shinL: [0.6, 0, 0], footL: [0.1, 0, 0], legR: [0.3 - 0.3 * flail, 0, -0.18], shinR: [0.62, 0, 0], footR: [-0.2, 0, 0],
    },
    mouth: 0.75, brow: 1,
  }
}

function down({ t, clock, airborne }: Motion): Pose {
  const flat = ease((t + 0.3) / 0.52)
  const kick = airborne ? 1 : Math.exp(-Math.max(0, t - 0.25) * 5)
  return {
    joints: {
      spine: [0.12, 0, 0], chest: [0.05, 0, 0], head: [0.24 + 0.05 * Math.sin(clock * 9), 0.25 * Math.sin(clock * 5), 0],
      ...pair('armL', 'armR', [-0.5 * kick, 0, 1.45]), ...pair('foreL', 'foreR', [-0.5 - 0.5 * kick, 0, 0]),
      legL: [-0.25 - 1.0 * kick, 0, 0.26], shinL: [0.35 + 0.8 * kick, 0, 0], legR: [-0.55 - 0.7 * kick, 0, -0.26], shinR: [0.95, 0, 0],
      ...pair('footL', 'footR', [0.3, 0, 0]),
    },
    tumble: -1.5 * flat, lift: 0.17 * flat, mouth: 0.6, brow: 1,
  }
}

function rise(motion: Motion): Pose {
  const up = ease(motion.t / motion.length)
  const crouch = stand({ ...motion, guarding: true })
  return { ...crouch, tumble: -1.5 * (1 - up), lift: 0.17 * (1 - up), mouth: 0.2, brow: -0.8 }
}

// The pose an action calls for right now. The rig eases towards it, which
// blends actions together and gives every move some follow-through.
export function poseFor(motion: Motion): Pose {
  const pose = motion.riding ? ride(motion) : actionPose(motion)
  if (motion.carrying) return { ...pose, joints: { ...pose.joints, ...pair('armL', 'armR', [-2.75, 0, 0.32]), ...pair('foreL', 'foreR', [-0.75, 0, 0]), head: [0.05, 0, 0] }, brow: -0.4 }
  if (!motion.pinned) return pose
  // Arms flat against the sides, wrists flapping.
  const flap = 0.5 * Math.sin(motion.clock * 26)
  return {
    ...pose, mouth: 0.9, brow: 0.9,
    joints: { ...pose.joints, ...pair('armL', 'armR', [0.05, 0, 0.1]), ...pair('foreL', 'foreR', [-0.35 + 0.2 * flap, 0, 0.1]), handL: [flap, 0, 0], handR: [-flap, 0, 0] },
  }
}

function actionPose(motion: Motion): Pose {
  switch (motion.action) {
    case 'dunk': return motion.stairs ? climb(motion) : dunk(motion)
    case 'hang': case 'grab': return hang(motion)
    case 'aloft': return balance(motion)
    case 'charge': return motion.whirling ? twirl(motion) : barge(motion)
    case 'attack': return attackPoses[motion.attack](motion)
    case 'spin': return spin(motion)
    case 'stagger': return stagger(motion)
    case 'down': return down(motion)
    case 'rise': return rise(motion)
    case 'jump': case 'shoot': return air(motion)
    default: {
      const pose = motion.speed > 0.7 ? run(motion) : stand(motion)
      if (motion.passed > 0.22) return pose

      // Both arms snap out after a pass, whatever the legs are doing.
      return {
        ...pose,
        joints: { ...pose.joints, chest: [0.2, 0, 0], ...pair('armL', 'armR', [-1.5, 0, 0.12]), ...pair('foreL', 'foreR', [-0.1, 0, 0]), ...pair('handL', 'handR', [0.3, 0, 0]) },
      }
    }
  }
}
