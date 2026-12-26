import { Euler, Matrix4, Quaternion, Vector3 } from 'three'

import type { Figure } from './figure.ts'
import type { Pose } from './poses.ts'
import { boneNames, level, type BoneName } from './skeleton.ts'

const euler = new Euler()
const goal = new Quaternion()
const down = new Vector3(0, -1, 0)
const target = new Vector3()
const inverse = new Matrix4()
const elbow = new Vector3()
const along = new Vector3()
const out = new Vector3()
const point = new Vector3()

// Poses one figure. Joints chase the wanted pose at a rate that does not
// depend on the frame rate, then the hands are solved onto the ball.
export class Rig {
  readonly figure: Figure
  private rest: Record<BoneName, Vector3>
  private tumble = 0
  private yaw = 0
  private lift = 0
  private grip = { L: 0, R: 0 }
  private blink = 2
  private mouth = 0.1
  private brow = 0

  constructor(figure: Figure) {
    this.figure = figure
    this.rest = Object.fromEntries(boneNames.map(name => [name, figure.bones[name].position.clone()])) as Record<BoneName, Vector3>
  }

  // Jumps to a pose at once, for the first frame of a scene.
  snap(pose: Pose) {
    this.tumble = pose.tumble ?? 0
    this.yaw = pose.yaw ?? 0
    this.pose(pose, 1e3, 1e3)
  }

  pose({ joints, tumble = 0, yaw = 0, lift = 0, mouth = 0.1, brow = 0 }: Pose, dt: number, rate = 20) {
    const { bones } = this.figure
    const share = 1 - Math.exp(-rate * dt)

    for (const name of boneNames) {
      if (name === 'eyes' || name === 'browL' || name === 'browR' || name === 'mouth') continue
      goal.setFromEuler(euler.set(...(joints[name] ?? [0, 0, 0]), 'YXZ'))
      bones[name].quaternion.slerp(goal, share)
    }

    // Spins and flips run on their own clock. Easing a full turn back to zero would unwind it.
    this.yaw = yaw
    this.tumble = Math.abs(tumble) > 1.6 ? tumble : Math.abs(this.tumble) > 1.6 ? tumble : this.tumble + (tumble - this.tumble) * share
    this.lift += (lift - this.lift) * share

    this.mouth += (mouth - this.mouth) * share
    this.brow += (brow - this.brow) * share
    bones.mouth.scale.set(1.12 - 0.22 * this.mouth, 0.16 + 0.84 * this.mouth, 1)
    bones.browL.rotation.z = 0.42 * Math.min(0, this.brow) * -1 * 1 + 0.1 * Math.max(0, this.brow) * -1
    bones.browR.rotation.z = -bones.browL.rotation.z
    for (const side of ['browL', 'browR'] as const) bones[side].position.y = this.rest[side].y + this.brow * 0.018

    this.blink -= dt
    if (this.blink < -0.12) this.blink = 1.6 + (this.blink * -7919 % 1) * 2.6
    bones.eyes.scale.y = this.blink < 0 ? 0.12 : 1
  }

  // Places the body, resting the lower foot on the floor of the pool.
  place(x: number, y: number, z: number, facing: number) {
    const { root, mesh, bones, build } = this.figure
    root.position.set(x, y + this.lift, z)
    root.rotation.set(0, facing + this.yaw, 0)

    // Falls turn about the heels and flips about the hips.
    const pivot = Math.abs(this.tumble) > 1.6 || this.tumble > 0 ? level.hips * build.height : 0
    mesh.rotation.x = this.tumble
    mesh.position.set(0, pivot - Math.cos(this.tumble) * pivot, -Math.sin(this.tumble) * pivot)

    bones.hips.position.copy(this.rest.hips)
    root.updateMatrixWorld(true)
    if (Math.abs(this.tumble) > 0.02) return

    // Bent legs would leave the feet hanging, so lower the hips until a sole touches.
    let sole = Infinity
    for (const foot of [bones.footL, bones.footR]) {
      for (const [forward, drop] of [[0.1, -level.ankle], [-0.045, -level.ankle]] as const) {
        point.set(0, drop * build.height, forward * build.height).applyMatrix4(foot.matrixWorld)
        sole = Math.min(sole, point.y)
      }
    }
    bones.hips.position.y -= sole - y
    root.updateMatrixWorld(true)
  }

  // Reaches a hand to a world position. `weight` fades the reach in and out.
  reach(side: 'L' | 'R', to: { x: number; y: number; z: number } | null, dt: number, rate = 26) {
    this.grip[side] += ((to ? 1 : 0) - this.grip[side]) * (1 - Math.exp(-rate * dt))
    const weight = this.grip[side]
    if (!to || weight < 0.01) return

    const { bones, build } = this.figure
    const arm = bones[`arm${side}`]
    const fore = bones[`fore${side}`]
    const upperLength = (level.shoulder - level.elbow) * build.height
    const lowerLength = (level.elbow - level.wrist) * build.height + 0.05 * build.height

    // Work in the chest's space, with the shoulder at the origin.
    inverse.copy(arm.parent!.matrixWorld).invert()
    target.set(to.x, to.y, to.z).applyMatrix4(inverse).sub(arm.position)
    const distance = Math.min(target.length(), (upperLength + lowerLength) * 0.995)
    if (distance < 1e-4) return
    along.copy(target).normalize()

    // Point the elbow down, back and away from the body.
    out.set(side === 'L' ? 0.75 : -0.75, -0.6, -0.55)
    out.addScaledVector(along, -out.dot(along)).normalize()

    const cos = (upperLength ** 2 + distance ** 2 - lowerLength ** 2) / (2 * upperLength * distance)
    const reach = Math.min(1, Math.max(-1, cos))
    elbow.copy(along).multiplyScalar(reach * upperLength).addScaledVector(out, Math.sqrt(1 - reach * reach) * upperLength)

    goal.setFromUnitVectors(down, point.copy(elbow).normalize())
    arm.quaternion.slerp(goal, weight)

    // The forearm covers what is left, in the upper arm's space.
    point.copy(along).multiplyScalar(distance).sub(elbow).applyQuaternion(goal.clone().invert()).normalize()
    goal.setFromUnitVectors(down, point)
    fore.quaternion.slerp(goal, weight)
    arm.updateMatrixWorld(true)
  }
}
