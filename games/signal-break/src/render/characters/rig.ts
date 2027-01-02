import { Bone, Euler, Matrix4, Quaternion, SkinnedMesh, Sphere, Vector3, type Group } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const angles = new Euler()
const rotation = new Quaternion()

// Turns are relative to the bind pose in actor space (+Z forward, +X left).
// The rigs have different local axes, even at the same point on the spine.
class Joint {
  readonly bone: Bone
  readonly position: Vector3
  readonly turn = new Quaternion()
  readonly bind: Quaternion
  private readonly parent: Joint | undefined
  private readonly offset: Vector3
  private readonly parentInverse: Quaternion

  constructor(bone: Bone, parent?: Joint) {
    this.bone = bone
    this.parent = parent
    this.position = bone.getWorldPosition(new Vector3())
    this.offset = this.position.clone()
    if (parent) this.offset.sub(parent.position)
    this.bind = bone.getWorldQuaternion(new Quaternion())
    this.parentInverse = bone.parent!.getWorldQuaternion(new Quaternion()).invert()
  }

  // Unanimated joints between here and the last driven ancestor retain
  // their bind transforms. Only the ancestor's turn needs cancelling.
  locate() {
    if (this.parent) this.position.copy(this.offset).applyQuaternion(this.parent.turn).add(this.parent.position)
    return this.position
  }

  orient(turn: Quaternion) {
    this.turn.copy(turn)
    const q = this.bone.quaternion
    if (this.parent) q.copy(this.parent.turn).invert().premultiply(this.parentInverse)
    else q.copy(this.parentInverse)
    q.multiply(turn).multiply(this.bind)
  }

  tilt(pitch: number, yaw: number, roll: number) {
    this.locate()
    this.orient(rotation.setFromEuler(angles.set(pitch, yaw, roll)))
  }
}

const axis = new Vector3()
const hinge = new Vector3()
const offset = new Vector3()
const along = new Vector3()
const normal = new Vector3()
const basis = new Matrix4()

function frame(direction: Vector3) {
  return rotation.setFromRotationMatrix(basis.makeBasis(hinge, direction, normal.crossVectors(hinge, direction)))
}

// Fix the endpoint (boot or wrist) and choose which side the knee or elbow
// bends towards. Rebuilding the whole bend plane also determines sleeve roll.
class Limb {
  readonly upper: Joint
  readonly end: Joint
  private readonly lower: Joint
  private readonly upperFrame: Quaternion
  private readonly lowerFrame: Quaternion
  private readonly a: number
  private readonly b: number

  constructor(upper: Joint, lower: Joint, end: Joint) {
    this.upper = upper
    this.lower = lower
    this.end = end
    const first = new Vector3().subVectors(lower.position, upper.position)
    const second = new Vector3().subVectors(end.position, lower.position)
    this.a = first.length()
    this.b = second.length()
    hinge.crossVectors(first, second).normalize()
    this.upperFrame = frame(first.normalize()).clone().invert()
    this.lowerFrame = frame(second.normalize()).clone().invert()
  }

  reach(goal: Vector3, pole: Vector3, turn: Quaternion) {
    axis.subVectors(goal, this.upper.locate())
    const distance = Math.min(this.a + this.b, Math.max(Math.abs(this.a - this.b) + .0001, axis.length()))
    axis.normalize()
    hinge.crossVectors(pole, axis).normalize()

    const span = (distance * distance + this.a * this.a - this.b * this.b) / (2 * distance)
    const bend = Math.sqrt(Math.max(0, this.a * this.a - span * span))
    offset.crossVectors(axis, hinge).multiplyScalar(bend)
    along.copy(axis).multiplyScalar(span).add(offset).normalize()
    this.upper.orient(frame(along).multiply(this.upperFrame))
    along.copy(axis).multiplyScalar(distance - span).sub(offset).normalize()
    this.lower.orient(frame(along).multiply(this.lowerFrame))
    this.end.orient(turn)
  }
}

export function characterRig(source: Group) {
  const body = clone(source)
  // Match the standing hit volume with knees bent and the stock shouldered.
  body.scale.setScalar(.935)
  body.updateMatrixWorld(true)
  const skin = body.getObjectByProperty('isSkinnedMesh', true)
  if (!(skin instanceof SkinnedMesh)) throw new Error(`Missing skin: ${source.name}`)
  body.traverse(mesh => {
    if (!(mesh instanceof SkinnedMesh)) return
    // SkeletonUtils clones a skeleton per mesh. All pieces of this actor
    // share the same joints and can use one bone texture, never another actor's.
    mesh.skeleton = skin.skeleton
    mesh.castShadow = mesh.receiveShadow = true
    // Three would otherwise cache the first pose's bounds for every pose.
    mesh.boundingSphere = new Sphere(new Vector3(0, 1, 0), 1.55)
  })

  const bones = new Map(skin.skeleton.bones.map(b => [b.name.replace(/_\d+$/, ''), b]))
  function bone(name: string) {
    const joint = bones.get(name)
    if (!joint) throw new Error(`Missing ${source.name} joint: ${name}`)
    return joint
  }

  const hips = new Joint(bone('pelvis'))
  const toRoot = hips.bone.parent!.matrixWorld.clone().invert()
  const waist = new Joint(bone('spine_0'), hips)
  const chest = new Joint(bone('spine_3'), waist)
  const neck = new Joint(bone('neck_0'), chest)
  const head = new Joint(bone('head_0'), neck)

  function side(id: 'l' | 'r') {
    const thigh = new Joint(bone(`leg_upper_${id}`), hips)
    const shin = new Joint(bone(`leg_lower_${id}`), thigh)
    const ankle = new Joint(bone(`ankle_${id}`), shin)
    const leg = new Limb(thigh, shin, ankle)
    const toes = new Joint(bone(`ball_${id}`), ankle)
    const shoulder = new Joint(bone(`arm_upper_${id}`), chest)
    const elbow = new Joint(bone(`arm_lower_${id}`), shoulder)
    const arm = new Limb(shoulder, elbow, new Joint(bone(`hand_${id}`), elbow))

    // The trigger finger stays extended; the other digits wrap the grip.
    const sign = id === 'l' ? 1 : -1
    for (const digit of ['index', 'middle', 'ring', 'pinky']) {
      const curl = digit === 'index' && id === 'r' ? .31 : 1
      bone(`finger_${digit}_0_${id}`).rotateX(sign * .47 * curl)
      bone(`finger_${digit}_1_${id}`).rotateX(sign * .92 * curl)
      bone(`finger_${digit}_2_${id}`).rotateX(sign * .63 * curl)
    }
    bone(`finger_thumb_0_${id}`).quaternion.premultiply(rotation.setFromEuler(angles.set(id === 'l' ? .85 : -.35, 0, 0)))
    bone(`finger_thumb_1_${id}`).rotateX(id === 'l' ? -1.05 : -.36)
    if (id === 'l') bone('finger_thumb_2_l').rotateX(-.56)

    const inner = bone(`arm_lower_${id}_twist`)
    const outer = bone(`arm_lower_${id}_twist1`)
    // The boots point outwards in the bind pose. This turns them ahead.
    const straight = new Quaternion().setFromEuler(angles.set(0, sign * -.244, 0))
    const hinge = new Vector3(1, 0, 0).applyQuaternion(straight.clone().invert())
    return {
      leg, toes, hinge, straight, arm, sign,
      // The palm turns almost half a revolution between the two holds.
      // Distribute that roll through the sleeve instead of pinching the cuff.
      roll(angle: number) {
        inner.rotation.y = angle / 3
        outer.rotation.y = angle * 2 / 3
      },
    }
  }

  return { body, hips, toRoot, waist, chest, neck, head, left: side('l'), right: side('r') }
}
