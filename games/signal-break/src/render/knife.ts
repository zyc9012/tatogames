import { Euler, Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { Fighter } from '../simulation/fighter.ts'
import { attacks, knifeDrawTime, knifeRunSpeed, type Swing } from '../simulation/knife.ts'
import { Pose, type Arms } from './hands/arms.ts'
import { guardHold, knifeHold, pinchHold, reverseHold } from './hands/holds.ts'

const { lerp, smoothstep } = MathUtils
const guardPose = { wind: 0, slash: 0, lift: 0, reverse: 0, flip: 0, stab: 0 }

export function knifeMotion(swing: Swing | undefined, time: number, reduced: boolean) {
  if (!swing) return guardPose
  const { contact, duration } = attacks[swing.cut]
  const age = time - swing.start
  const ease = (a: number, b: number) => smoothstep(age, a, b)
  const strength = reduced ? .25 : 1
  if (swing.cut === 'stab') {
    // Catch the handle before extending, then retract before turning it back.
    // Reduced motion shortens the wind-up, never leaving a half-turned blade.
    const caught = contact * .6
    const reverse = ease(0, caught) - ease(duration * .58, duration * .94)
    const flip = Math.PI * smoothstep(reverse, .18, .82)
    const stab = ease(caught, contact) - ease(contact + .055, duration * .58)
    return { ...guardPose, wind: (reverse - stab) * strength, reverse, flip, stab }
  }

  // Cross the sight line at contact, then lower the blade before returning.
  const wind = (ease(0, contact * .5) - ease(contact * .5, contact)) * strength
  const slash = (ease(contact * .5, contact * 1.78) - ease(contact * 1.78, duration)) * strength
  const lift = (ease(contact * .5, contact) - ease(contact, contact * 2.4)) * strength
  return { ...guardPose, wind, slash, lift }
}

// The knife in the frame of the wrist. It has two edges, so turning it about
// its length lets one turn in the plane of the palm lead from hold to hold.
function held(hold: Pose, over: number) {
  const turn = hold.turn.clone().invert()
  const at = hold.at.clone().negate().applyQuaternion(turn)
  return { at, turn: turn.multiply(new Quaternion().setFromAxisAngle(along, over)) }
}

const along = new Vector3(0, 0, 1)
const fore = new Pose().set(knifeHold)
const back = new Pose().set(reverseHold)
const pinch = new Pose().set(pinchHold)
// Where the elbow is at the end of a cut and of the thrust.
const across = new Vector3(.13, -.40, -.30)
const reach = new Vector3(.24, -.42, -.40)
const guard = new Pose().set(guardHold)
const ahead = held(fore, 0)
const behind = held(back, Math.PI)

// The turn of the fist that points the reversed blade that way, with the back of the hand towards the other.
function pointed(blade: Vector3, face: Vector3) {
  const basis = (a: Vector3, b: Vector3) => {
    const side = new Vector3().crossVectors(a, b).normalize()
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a, side.clone().cross(a), side))
  }
  const length = new Vector3(0, 0, -1).applyQuaternion(behind.turn)
  return basis(blade.normalize(), face).multiply(basis(length, new Vector3(0, 1, 0)).invert())
}
const thrust = pointed(new Vector3(-.44, .06, -.90), new Vector3(.30, .92, -.1))
// The point, .299 m from the middle of the handle, meets the reticle at that moment.
const struck = new Vector3(0, 0, -.299).applyQuaternion(behind.turn).add(behind.at).applyQuaternion(thrust).negate()
  .add(new Vector3(0, 0, -.95))

export class KnifeView {
  readonly group = new Group()
  // The fist, which carries the knife.
  readonly right = new Group()
  private readonly blade: Group
  private readonly hand = new Pose()
  private readonly free = new Pose()
  private readonly elbow = new Vector3()
  private readonly turn = new Euler()

  constructor(model: Group) {
    this.blade = model
    this.right.add(model)
    this.group.name = 'Knife'
    this.group.add(this.right)
    this.group.visible = false
  }

  // Both holds pass through the same open fingers, between which the knife turns.
  private regrip(reverse: number, flip: number) {
    const { blade, hand } = this
    const share = flip / Math.PI, clear = Math.sin(flip)
    blade.position.lerpVectors(ahead.at, behind.at, share)
    blade.position.y -= .018 * clear
    blade.position.z -= .022 * clear
    blade.quaternion.slerpQuaternions(ahead.turn, behind.turn, share)
    hand.digits.set(reverse > .5 ? back.digits : fore.digits)
    hand.close(pinch.digits, smoothstep(Math.min(reverse, 1 - reverse), 0, .2))
  }

  pose(arms: Arms, owner: Fighter, time: number, reduced: boolean) {
    const { body, inventory } = owner
    const { hand, free, right, turn, elbow } = this
    const { wind, slash, lift, reverse, flip, stab } = knifeMotion(inventory.swing, time, reduced)
    const lower = reduced ? 0 : smoothstep(inventory.draw, 0, knifeDrawTime)
    const walk = reduced || !(body.grounded || body.climbing) ? 0 : body.pace / knifeRunSpeed
    const sway = Math.sin(body.stride) * walk
    const bob = Math.cos(body.stride * 2) * walk
    const breath = reduced ? 0 : Math.sin(time * 1.78) * .0016
    this.regrip(reverse, flip)

    hand.at.set(
      lerp(.235 + .006 * sway + .04 * wind - .27 * slash, .19 + .02 * wind, reverse),
      lerp(-.212 + .005 * bob + breath + .02 * wind + .10 * lift - .03 * slash, -.075 + .03 * wind, reverse) - .15 * lower,
      lerp(-.50 + .06 * wind - .10 * lift - .05 * slash, -.47 + .05 * wind, reverse),
    ).lerp(struck, stab)
    hand.turn.setFromEuler(turn.set(
      lerp(.16 - .01 * bob + .20 * wind - .25 * slash, .55 + .2 * wind, reverse) - .7 * lower,
      lerp(.24 + .02 * sway - .35 * wind + .75 * slash, .45, reverse),
      lerp(-.50 - .15 * wind + .35 * slash, -1.0, reverse), 'YXZ',
    )).slerp(thrust, stab)
    right.position.copy(hand.at)
    right.quaternion.copy(hand.turn)
    // A straight wrist, but for the weight of the elbow, which stays low in a cut and comes from the right in the thrust.
    elbow.set(.02, -.05, .27).applyQuaternion(hand.turn).add(hand.at)
    arms.right.pose(hand, elbow.lerp(across, slash).lerp(reach, stab))

    free.digits.set(guard.digits)
    free.at.set(-.205 - .006 * sway - .03 * slash,
      -.235 + .005 * bob + breath - .06 * slash - .03 * lift - .03 * reverse - .15 * lower, -.50 + .06 * slash)
    free.turn.setFromEuler(turn.set(.34 - .5 * lower, -.42 + .1 * slash, .62 + .05 * wind + .02 * sway, 'YXZ'))
    arms.left.pose(free, elbow.set(-.03, -.06, .27).applyQuaternion(free.turn).add(free.at))
    arms.show(true, true)
  }
}
