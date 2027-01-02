import { Euler, Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { contact, footing, pace as paceAt, sole, type Gait } from '../../simulation/gait.ts'
import { part } from '../actors.ts'
import { cycleBolt } from '../bolt.ts'
import { worldGun } from '../pickups.ts'
import type { knifeMotion } from '../knife.ts'
import { characterRig } from './rig.ts'

// Hanging on a ladder: how firmly, how many rungs up and the metres between
// them. One hand may be free for the gun.
export interface Climb {
  hold: number
  rise: number
  gap: number
  armed: boolean
}

export interface Motion {
  // Travel in actor space, metres per second, and where the hips point there.
  // Each half cycle of the stride lands a boot.
  left: number
  forward: number
  hips: number
  stride: number
  stepLength: number
  // How the ground rises below the actor, where the floor is at a point of it,
  // and whether that is flat, like the treads of a stair.
  incline?: { left: number, forward: number }
  floor?: ((left: number, forward: number) => number) | undefined
  flat?: boolean
  pitch: number
  crouch: number
  air: number
  reload: number
  boltProgress?: number
  // Signed panel press cycle, absent while holding a gun.
  tap?: number | undefined
  toss?: { item: Group, wind: number, swing: number } | undefined
  knife?: ({ item: Group } & ReturnType<typeof knifeMotion>) | undefined
  climb?: Climb | undefined
  lower?: number
  recoil?: number
  hit: number
  fall: number
  breath: number
}

type Side = ReturnType<typeof characterRig>['left']
// Where the rungs are ahead of a body that hangs on them.
const reachOut = .37
const { clamp, lerp, smoothstep } = MathUtils
const angles = new Euler()
const goal = new Vector3()
const offset = new Vector3()
const pole = new Vector3()
const turn = new Quaternion()
const grasp = new Quaternion()
const ankle = new Vector3()
const up = new Vector3(0, 1, 0)
// How the slope turns the boots that stand on it.
const ground = new Quaternion()
// Heading first, then pitch in that direction.
const bearing = new Euler(0, 0, 0, 'YXZ')

// Each hand and foot holds its rung while the body rises by two, then reaches
// for the sixth one above it. Their turns overlap, so that one always holds.
function rung({ rise, gap }: Climb, turn: number) {
  const held = MathUtils.euclideanModulo(rise - turn, 6), swing = Math.max(0, held - 2) / 4
  return { height: gap * (swing ? 2 * smoothstep(swing, 0, 1) : 2 - held), away: Math.sin(Math.PI * swing) }
}

// How far the legs are out of the standing pose, which way they go, how far
// back they hang and how the ground lies below them.
interface Stride extends Gait {
  pace: number
  way: number
  seat: number
  slope: { left: number, forward: number }
}

function step({ leg, toes, hinge, straight, sign }: Side, motion: Motion, stride: Stride, drop: number) {
  const { air, crouch, hips, tap, climb } = motion
  const { pace, way, facing, seat, slope } = stride
  const level = motion.floor ?? ((left: number, forward: number) => left * slope.left + forward * slope.forward)
  goal.set(
    sign * (.15 + drop * .08),
    .104 + air * (.172 + sign * .045) + drop * .012,
    -.097 + sign * (.061 + .16 * crouch) + air * sign * .19 + drop * .32,
  )
  if (tap !== undefined) goal.x += sign * .145 * crouch
  if (pace < 1) goal.y += level(goal.x, goal.z)
  pole.set(sign * (.28 + .4 * drop) - .15 * crouch, drop, 1)
  turn.setFromEuler(angles.set(air * (.16 - sign * .27) - drop * .94, -.21, 0)).premultiply(ground)

  let flex = 0
  if (pace) {
    const foot = footing(motion.stride / (2 * Math.PI) + (sign > 0 ? 0 : .5), stride)
    const aside = Math.sin(way - hips)
    const heading = hips + .35 * aside * Math.sign(facing || 1) + sign * .06
    // Each boot keeps to its own side of the way. In a run to the side they
    // cross, the trailing one in front.
    const track = sign * .078 * clamp(3 * facing, -1, 1)
    const left = .02 * Math.sin(hips) + sign * .088 * aside * Math.sin(way) + track * Math.cos(way)
    const forward = .02 * Math.cos(hips) + sign * .088 * aside * Math.cos(way) - track * Math.sin(way) + seat
    const floor = (ahead: number) => level(left + ahead * Math.sin(way), forward + ahead * Math.cos(way))
    let height = floor(foot.from)
    if (foot.to > foot.from) {
      // Clear the edges of the treads on the way from one to the other.
      const rise = floor(foot.to) - height, share = (foot.ahead - foot.from) / (foot.to - foot.from)
      height += rise * share + .6 * Math.abs(rise) * share * (1 - share)
    }
    offset.set(left + foot.ahead * Math.sin(way), height + foot.height, forward + foot.ahead * Math.cos(way))
    grasp.setFromEuler(bearing.set(foot.pitch, heading, 0)).premultiply(ground)
    goal.lerp(offset.add(ankle.set(0, sole.up, -sole.back).applyQuaternion(grasp)), pace)
    pole.lerp(offset.set(Math.sin(heading), 0, Math.cos(heading)), pace)
    turn.slerp(grasp.multiply(straight), pace)
    flex = foot.flex * pace
  }

  if (climb) {
    const { height, away } = rung(climb, sign > 0 ? 1 : 4)
    goal.lerp(offset.set(sign * .13, height + .1, reachOut - .13 - .1 * away), climb.hold)
    pole.lerp(offset.set(sign * .55, .1, 1), climb.hold)
    turn.slerp(grasp.setFromEuler(angles.set(.42 * away - .1, -sign * .12, 0)), climb.hold)
  }
  leg.reach(goal, pole, turn)
  // The toes stay flat on the ground while the heel rises.
  toes.orient(turn.multiply(grasp.setFromAxisAngle(hinge, -flex)))
}

// Local +Y goes down the fingers. The left palm cups the fore-end from
// below, the right palm faces the grip from the side.
const support = new Quaternion(.5, .5, .5, -.5)
const trigger = new Quaternion(.5, -.5, .5, -.5)
const reverseHold = new Euler(0, .53, -2.59, 'YXZ')

// The hands at the device, in its frame: the wrist of a fist round the left
// handle, and of a right hand with its forefinger on the keys.
const fist = new Vector3(-.173, .015, .081)
const fingers = new Vector3(-.5, .1, -.86).normalize()
const back = new Vector3(.25, 1, 0).addScaledVector(fingers, .25 * .5 - .1).normalize()
const point = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(fingers, back), fingers, back))
const typist = new Vector3(.005, -.158, .07).applyQuaternion(point).add(new Vector3(.058, -.008, .034))

function mount(source: Group, sidearm: boolean) {
  const gun = worldGun(source)
  gun.scale.setScalar(.91)
  const magazine = part(gun, 'Magazine')
  return { gun, magazine, seat: magazine.position.clone(), sidearm, bolt: gun.getObjectByName('Bolt') }
}

export class Character {
  readonly model = new Group()
  private held: ReturnType<typeof mount>
  private readonly rig: ReturnType<typeof characterRig>
  private readonly leftBind: Quaternion
  private readonly rightBind: Quaternion

  constructor(source: Group, weapon: Group, sidearm = false) {
    this.rig = characterRig(source)
    this.held = mount(weapon, sidearm)
    this.leftBind = this.rig.left.arm.end.bind.clone().invert()
    this.rightBind = this.rig.right.arm.end.bind.clone().invert()
    this.model.add(this.rig.body, this.gun)
  }

  get gun() { return this.held.gun }

  get gunMoving() {
    const { magazine, seat, bolt } = this.held
    return !magazine.position.equals(seat) || !!bolt && (bolt.position.z !== 0 || bolt.rotation.z !== 0)
  }

  equip(weapon: Group, sidearm: boolean) {
    this.model.remove(this.gun)
    this.held = mount(weapon, sidearm)
    this.model.add(this.gun)
  }

  carry(pack: Group) {
    // The outer vest is 13 cm behind the chest in its unrotated frame. The
    // front of the pack looks away from it.
    const { chest } = this.rig
    pack.position.set(0, -.085, -.182).applyQuaternion(chest.turn).add(chest.position)
    pack.position.applyQuaternion(this.model.quaternion).add(this.model.position)
    pack.quaternion.setFromEuler(angles.set(.13, Math.PI, 0)).premultiply(chest.turn).premultiply(this.model.quaternion)
  }

  // Hold the device over the raised knee and type, then stand it on the ground
  // that many metres ahead. The rest of the body already kneels.
  plant(pack: Group, share: number, ahead: number, height: number, tap: number) {
    const { left, right } = this.rig
    const grab = smoothstep(share, .76, .86), down = smoothstep(share, .86, 1)
    pack.position.set(0, lerp(.62, height, down), lerp(Math.max(.2, ahead), ahead, down))
    pack.quaternion.setFromEuler(angles.set(lerp(.75, .218, down), Math.PI, 0))

    goal.copy(fist).applyQuaternion(pack.quaternion).add(pack.position)
    turn.copy(pack.quaternion).multiply(trigger).multiply(this.leftBind)
    left.arm.reach(goal, pole.set(.9, -.6, -.5), turn)
    left.roll(.54)
    goal.copy(typist)
    goal.y += .016 * tap
    goal.z += .012 * (1 + tap)
    goal.lerp(offset.set(-fist.x, fist.y, fist.z), grab).applyQuaternion(pack.quaternion).add(pack.position)
    turn.slerpQuaternions(point, trigger, grab).premultiply(pack.quaternion).multiply(this.rightBind)
    right.arm.reach(goal, pole.set(-.9, -.6, -.5), turn)
    right.roll(.55)

    pack.position.applyQuaternion(this.model.quaternion).add(this.model.position)
    pack.quaternion.premultiply(this.model.quaternion)
  }

  // Sample an absolute pose. Resizing, pausing or rendering the same tick
  // again must not advance the gait or accumulate rotations.
  pose(motion: Motion) {
    const { hips, toRoot, waist, chest, neck, head, left, right } = this.rig
    const { stride, crouch, air, hit, fall, breath, reload, tap } = motion
    const drop = smoothstep(fall, .04, .77)
    const lie = smoothstep(fall, .26, 1)
    const tilt = smoothstep(reload, 0, .23) - smoothstep(reload, .74, 1)
    const pitch = lerp(motion.pitch, -.18, tilt)
    const speed = Math.hypot(motion.left, motion.forward), way = Math.atan2(motion.left, motion.forward)
    const pace = paceAt(speed) * (1 - drop) * (1 - air)
    // A walker who keeps low bends forward to have room for the knees.
    const stoop = crouch * pace
    const kneel = tap === undefined ? 0 : crouch
    const back = -.102 - .155 * crouch - .06 * stoop - .12 * kneel - .24 * drop
    const slope = motion.incline ?? { left: 0, forward: 0 }
    const rise = slope.left * Math.sin(way) + slope.forward * Math.cos(way)
    if (motion.flat) ground.identity()
    else ground.setFromUnitVectors(up, offset.set(-slope.left, 1, -slope.forward).normalize())
    const gait = { speed, stepLength: motion.stepLength, facing: Math.cos(way - motion.hips), crouch, rise, pace, way, seat: back, slope }
    const hold = motion.climb?.hold ?? 0, free = 1 - hold

    // The left boot lands at the start of the stride. `sway` is the side that
    // is ahead, `weight` the side that carries the body.
    const sway = Math.cos(stride) * pace
    const stand = Math.PI * contact(gait)
    const weight = Math.cos(stride - stand) * pace
    const run = smoothstep(speed, 2, 5)
    // A walker rises over the standing leg, a runner sinks into it.
    const bob = lerp(.01, -.03, run) * Math.cos(2 * (stride - stand)) * pace
    // Each landing makes the chest nod a moment later.
    const nod = .022 * run * Math.cos(2 * (stride - stand) - .9) * pace
    const lean = lerp(.15 + .32 * crouch + .1 * kneel + .018 * speed + .14 * stoop + nod, .1, hold) - .22 * pitch - .2 * hit
    const bank = -.023 * motion.left * pace

    hips.position.set(
      .02 * weight + .09 * drop,
      lerp(.965 - .49 * crouch + bob + .005 * pace + .08 * stoop - .042 * air, .286, drop),
      back,
    )
    hips.position.lerp(offset.set(0, .93, -.09), hold)
    hips.position.y -= .12 * lerp(Math.hypot(slope.left, slope.forward), Math.max(0, rise) * (1 - rise), pace)
    hips.bone.position.copy(hips.position).applyMatrix4(toRoot)
    hips.tilt(0, (motion.hips - .13 * sway * gait.facing) * free, .05 * weight)
    step(left, motion, gait, drop)
    step(right, motion, gait, drop)

    // The shoulders give way to hips that turn to the left.
    const shoulders = -.59 + .32 * Math.max(0, motion.hips) + .08 * sway
    const twist = tap === undefined ? shoulders * (motion.climb?.armed ? 1 - .5 * hold : free) + .21 * hit : -.17
    const between = lerp(-.41, (motion.hips + shoulders) / 2, pace)
    waist.tilt(lerp(lean, -1.61, lie), between * free, (bank + .08 - .01 * weight) * free + .18 * drop)
    chest.tilt(lerp(lean + .082 + breath * .009, -1.68, lie), twist, bank + .045 - .03 * weight + .22 * kneel)
    neck.tilt(lerp(.34 - pitch * .6, -1.72, lie), -.16, .31)
    head.tilt(lerp(.1 - pitch - .22 * hit, -1.53, lie), -.025, .14 + .26 * hit)
    this.gun.visible = tap === undefined && !motion.toss && !motion.knife
    if (tap !== undefined) this.operate(crouch, tap)
    else if (motion.toss) this.throw(motion.toss, crouch, pitch)
    else if (motion.knife) this.wield(motion.knife, crouch, pitch, motion.lower ?? 0)
    else this.hold(motion, pace, sway, drop, lie, tilt)
    if (motion.climb) this.climb(motion.climb)
  }

  // Both hands on the rungs with the gun on the back, or one of them if the
  // other fires.
  private climb(climb: Climb) {
    const { chest, left, right } = this.rig
    for (const { arm, sign, roll } of climb.armed ? [left] : [left, right]) {
      const { height, away } = rung(climb, sign > 0 ? 3 : 0)
      goal.set(sign * .17, height + 4 * climb.gap - .06, reachOut - .09 - .13 * away)
      turn.setFromEuler(angles.set(.95, sign > 0 ? 0 : Math.PI, 0)).multiply(sign > 0 ? this.leftBind : this.rightBind)
      arm.reach(goal, pole.set(sign * .8, -1, -.35), turn)
      roll(sign > 0 ? -1.2 : .6)
    }
    if (climb.armed) return
    // A pistol goes into its holster.
    this.gun.visible = !this.held.sidearm
    this.gun.position.set(.05, -.05, -.17).applyQuaternion(chest.turn).add(chest.position)
    this.gun.quaternion.copy(chest.turn).multiply(grasp.setFromEuler(angles.set(Math.PI / 2, 0, .5)))
  }

  private wield(motion: NonNullable<Motion['knife']>, crouch: number, pitch: number, lower: number) {
    const { left, right } = this.rig
    const { item, wind, slash, lift, reverse, flip, stab } = motion
    goal.set(-.25 - .1 * wind + .39 * slash + .13 * stab,
      1.15 - .5 * crouch + .23 * pitch + .48 * reverse + .24 * lift - .26 * lower,
      .16 - .08 * wind + .33 * stab + .22 * lift)
    item.rotation.set(pitch + .31 - .36 * slash - .7 * lower,
      Math.PI + .64 + .43 * slash - (reverse ? 0 : .68 * wind), .2, 'YXZ')
    if (reverse) {
      reverseHold.x = .74 - pitch
      item.quaternion.slerp(turn.setFromEuler(reverseHold), reverse)
    }
    turn.setFromEuler(angles.set(-1.29, 0, 0)).premultiply(item.quaternion)
    item.position.set(-.035, .004, -.092).applyQuaternion(turn)
    right.arm.reach(goal, pole.set(-.9, -.75, -.6), turn.multiply(trigger).multiply(this.rightBind))
    right.roll(.65 + .65 * slash)
    item.position.applyQuaternion(this.model.quaternion).add(right.arm.end.bone.getWorldPosition(offset))
    item.quaternion.premultiply(this.model.quaternion)
    // In the character rig the palm normal is Y. Turn only the knife after
    // solving the wrist, keeping the handle seated throughout the handoff.
    if (flip) item.rotateY(-flip)

    goal.set(.26 + .1 * slash, 1.25 - .5 * crouch - .18 * slash, .29 - .26 * slash - .12 * stab)
    turn.setFromEuler(angles.set(1.91, 0, -.27)).multiply(this.leftBind)
    left.arm.reach(goal, pole.set(.92, -.6, -.41), turn)
    left.roll(-1.3)
  }

  private throw({ item, wind, swing }: NonNullable<Motion['toss']>, crouch: number, pitch: number) {
    const { left, right } = this.rig
    const arc = Math.sin(Math.PI * swing)
    const height = 1.06 - .5 * crouch + .56 * wind
    const reach = .14 - .31 * wind + .68 * swing
    const lift = .22 * arc + (.32 * pitch - .08) * swing
    goal.set(-.22 - .14 * wind + .18 * swing, height + lift, reach)
    item.quaternion.setFromEuler(angles.set(-.65 * wind + 1.1 * swing, 0, .2 * wind))
    turn.setFromEuler(angles.set(0, Math.PI, 0)).premultiply(item.quaternion).multiply(trigger).multiply(this.rightBind)
    right.arm.reach(goal, pole.set(-.94, -.56 + .52 * wind, -.48), turn)
    right.roll(.55 + .33 * wind)

    // Attach to the solved wrist, not the requested IK target. The pool
    // lives in world space, independent of the hidden first-person hand.
    item.quaternion.premultiply(this.model.quaternion)
    item.position.set(.035, -.004, .092).applyQuaternion(item.quaternion).add(right.arm.end.bone.getWorldPosition(offset))
    goal.set(.13 + .16 * swing, 1.19 - .5 * crouch + .12 * wind, .31 + .11 * wind - .21 * swing)
    turn.setFromEuler(angles.set(1.91, 0, -.27)).multiply(this.leftBind)
    left.arm.reach(goal, pole.set(.92, -.6, -.41), turn)
    left.roll(-1.3)
  }

  private operate(crouch: number, tap: number) {
    // Brace on the raised knee while the other hand works the panel.
    const { left, right } = this.rig
    turn.setFromEuler(angles.set(2.03, 0, -.08)).multiply(this.leftBind)
    left.arm.reach(goal.set(.21, 1.09 - .5 * crouch, .14), pole.set(.8, -.4, -.6), turn)
    left.roll(-1.1)
    turn.setFromEuler(angles.set(2.39, Math.PI, .18)).multiply(this.rightBind)
    right.arm.reach(goal.set(-.11, .85 - .534 * crouch + .024 * tap, .04), pole.set(-.7, -.5, -.5), turn)
    right.roll(.6)
  }

  private hold(motion: Motion, pace: number, swing: number, drop: number, lie: number, tilt: number) {
    const { left, right } = this.rig
    const { reload, hit, breath, air, crouch, recoil = 0 } = motion
    const { gun, sidearm, magazine, seat, bolt } = this.held
    const ease = (a: number, b: number) => smoothstep(reload, a, b)
    const pitch = motion.pitch * (1 - tilt)
    const reach = ease(.04, .26) - ease(.73, .96)
    const pull = ease(.28, .47) - ease(.54, .7)
    magazine.position.copy(seat)
    magazine.position.y -= .205 * pull
    magazine.position.z += .042 * pull

    // Pivot at the stock rather than the model origin. The gun defines both
    // wrist targets, independently of the legs and the first-person hands.
    gun.rotation.set(
      lerp(pitch + breath * .004 + tilt * .19 - hit * .32 - air * .12 + recoil * .049 - .9 * (motion.lower ?? 0), .29, drop),
      Math.PI + swing * .018 + tilt * .32 + lie * 1.13,
      -.045 + swing * .04 - tilt * .83 - .78 * lie, 'YXZ',
    )
    gun.position.set(0, 0, sidearm ? -.45 : -.31).applyQuaternion(gun.quaternion).add(right.arm.upper.locate())
    gun.position.x += sidearm ? .105 : .01
    gun.position.y += lerp(.091 - .027 * crouch - .03 * pace - .054 * pitch - .12 * tilt, .205, lie)
    gun.position.z += .04 + .13 * tilt - .028 * recoil

    goal.set(.039, -.098, .116)
    if (bolt && motion.boltProgress !== undefined) {
      cycleBolt(bolt, motion.boltProgress, offset)
      goal.add(offset)
    }
    goal.multiply(gun.scale).applyQuaternion(gun.quaternion).add(gun.position)
    turn.copy(gun.quaternion).multiply(trigger).multiply(this.rightBind)
    right.arm.reach(goal, pole.set(-.72, -.92 + 1.6 * lie, -.46), turn)
    right.roll(.55 + .36 * tilt + 1.7 * lie)

    offset.set(-.036, -.097, .075).add(magazine.position)
    if (sidearm) goal.set(-.054, -.109, .062)
    else goal.set(-.082, -.051, -.224)
    goal.lerp(offset, reach)
    goal.x -= .064 * Math.sin(reach * Math.PI)
    goal.multiply(gun.scale).applyQuaternion(gun.quaternion).add(gun.position)
    turn.copy(support).slerp(trigger, reach).premultiply(gun.quaternion).multiply(this.leftBind)
    left.arm.reach(goal, pole.set(.55, -1 + 1.2 * lie, -.27), turn)
    left.roll(lerp(-2.45, .54 - .32 * pull, reach))
  }
}
