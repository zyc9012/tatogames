import {
  Euler, Group, MathUtils, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3, type Camera, type Object3D,
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { Hold } from './holds.ts'

const { lerp } = MathUtils
const angles = new Euler()
const bend = new Quaternion()
const aim = new Vector3()
const back = new Vector3(0, 0, 1)
const centre = new Vector3()
const straight = new Quaternion()
const onward = new Quaternion()
// Radians a wrist bends before the elbow follows.
const limit = .85

// Hands look down -Z along the fingers, with +Y out of the back of the hand.
// Each digit has a spread and three bends, and the thumb also turns about itself.
const joints = (['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const)
  .flatMap(digit => [1, 2, 3].map(number => ({ name: `${digit}${number}`, thumb: digit === 'Thumb', root: number === 1 })))
const bends = joints.reduce((count, { thumb, root }) => count + (root ? thumb ? 3 : 2 : 1), 0)

// A wrist in the frame of something and the bends of the fingers in degrees.
export class Pose {
  readonly at = new Vector3()
  readonly turn = new Quaternion()
  readonly digits = new Float32Array(bends)

  set(hold: Hold) {
    const [x, y, z, pitch, yaw, roll] = hold as readonly [number, number, number, number, number, number]
    this.at.set(x, y, z).multiplyScalar(.001)
    this.turn.setFromEuler(angles.set(pitch * MathUtils.DEG2RAD, yaw * MathUtils.DEG2RAD, roll * MathUtils.DEG2RAD, 'XYZ'))
    for (let i = 0; i < bends; i++) this.digits[i] = hold[i + 6]!
    return this
  }

  copy(pose: Pose) {
    this.at.copy(pose.at)
    this.turn.copy(pose.turn)
    this.digits.set(pose.digits)
    return this
  }

  // From the frame of a part to the frame around it.
  within(position: Vector3, turn: Quaternion) {
    this.at.applyQuaternion(turn).add(position)
    this.turn.premultiply(turn)
    return this
  }

  // Between turns about half a circle apart either way round is as short. `past` is where it has to lead.
  blend(pose: Pose, share: number, turned = share, past?: Quaternion) {
    this.at.lerp(pose.at, share)
    if (past) this.turn.slerp(past, turned).slerp(onward.copy(past).slerp(pose.turn, turned), turned)
    else this.turn.slerp(pose.turn, turned)
    return this.close(pose.digits, share)
  }

  close(digits: ArrayLike<number>, share: number) {
    for (let i = 0; i < bends; i++) this.digits[i] = lerp(this.digits[i]!, digits[i]!, share)
    return this
  }
}

class Arm {
  readonly group: Object3D
  readonly meshes: SkinnedMesh[] = []
  private readonly side: 1 | -1
  private readonly hand: Object3D
  private readonly forearm: Object3D
  private readonly digits: { bone: Object3D, rest: Quaternion, thumb: boolean, root: boolean }[]

  constructor(source: Group, side: 1 | -1) {
    this.side = side
    this.group = clone(source)
    this.group.name = side === 1 ? 'RightArm' : 'LeftArm'
    // The left arm is the mirror image of the right one.
    this.group.scale.x = side
    const bone = (name: string) => {
      const node = this.group.getObjectByName(name)
      if (!node) throw new Error(`Missing arm joint: ${name}`)
      return node
    }
    this.hand = bone('Hand')
    this.forearm = bone('Forearm')
    this.digits = joints.map(({ name, ...joint }) => ({ ...joint, bone: bone(name), rest: bone(name).quaternion.clone() }))

    this.group.traverse(mesh => {
      if (!(mesh instanceof SkinnedMesh)) return
      // Both pieces share one set of bones. Three would cull with the bounds of the first pose.
      if (this.meshes.length) mesh.skeleton = this.meshes[0]!.skeleton
      mesh.frustumCulled = false
      this.meshes.push(mesh)
    })
  }

  // The forearm comes from the elbow without a twist. Where that is stays out of
  // sight, so a wrist that would have to bend too far takes the elbow along.
  // `drop` is how far it is below its place while the hands bring something up.
  pose({ at, turn, digits }: Pose, elbow: Vector3, drop = 0) {
    const { hand, forearm, side } = this
    hand.position.set(side * at.x, at.y, at.z)
    hand.quaternion.set(turn.x, side * turn.y, side * turn.z, turn.w)
    aim.set(side * elbow.x, elbow.y - drop, elbow.z).sub(hand.position).applyQuaternion(bend.copy(hand.quaternion).invert()).normalize()
    const angle = back.angleTo(aim)
    forearm.quaternion.setFromUnitVectors(back, aim)
    if (angle > limit) forearm.quaternion.slerp(straight, 1 - (limit + .2 * (angle - limit)) / angle)

    let i = 0
    const next = () => digits[i++]! * MathUtils.DEG2RAD
    for (const { bone, rest, thumb, root } of this.digits) {
      const spread = root ? next() : 0, twist = root && thumb ? next() : 0
      bone.quaternion.copy(rest).multiply(bend.setFromEuler(angles.set(-next(), spread, twist, 'YXZ')))
    }
  }

  // How high the arm reaches on the screen, from balls round its joints.
  top(camera: Camera, near: number) {
    const scale = camera.projectionMatrix.elements[5]
    let top = -1
    const ball = (node: Object3D, ahead: number, radius: number) => {
      const { y, z } = centre.set(0, 0, ahead).applyMatrix4(node.matrixWorld)
      if (z - radius > -near) return
      // Below the centre of the view the far side is higher, above it the near one.
      const high = y + radius
      top = Math.max(top, high * scale / (high < 0 ? radius - z : Math.max(near, -z - radius)))
    }
    for (let i = 0; i < 6; i++) ball(this.forearm, .03 + .06 * i, .062)
    ball(this.hand, -.065, .066)
    for (const { bone } of this.digits) ball(bone, -.018, .024)
    return top
  }
}

// The pair of arms that holds whatever is in use, in the space of the hand camera.
export class Arms {
  readonly group = new Group()
  readonly right: Arm
  readonly left: Arm

  constructor(source: Group) {
    this.group.name = 'Arms'
    this.right = new Arm(source, 1)
    this.left = new Arm(source, -1)
    this.group.add(this.right.group, this.left.group)

    for (const { material } of this.right.meshes) {
      if (!(material instanceof MeshStandardMaterial) || !material.map || !material.normalMap) throw new Error('Missing arm surface map')
      material.map.anisotropy = material.normalMap.anisotropy = 8
    }
  }

  show(right: boolean, left: boolean) {
    this.right.group.visible = right
    this.left.group.visible = left
  }

  top(camera: Camera, near: number) {
    return Math.max(...[this.right, this.left].map(arm => arm.group.visible ? arm.top(camera, near) : -1))
  }
}
