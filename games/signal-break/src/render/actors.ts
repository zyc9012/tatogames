import {
  Box3, CircleGeometry, Color, CustomBlending, DirectionalLight, Euler, Group,
  HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, Quaternion,
  OneFactor, Scene, SkinnedMesh, Sprite, SpriteMaterial, SrcAlphaFactor, Vector3, ZeroFactor, type BufferGeometry,
  type Object3D, type Texture,
} from 'three'
import type { Point, Solid } from '../maps/geometry.ts'
import { trace } from '../simulation/collision.ts'
import { Bot, type Fighter } from '../simulation/fighter.ts'
import { firearms, type Firearm, type WeaponName, type WeaponSpec } from '../simulation/firearm.ts'
import { runSpeed } from '../simulation/player.ts'
import type { Round } from '../simulation/round.ts'
import type { WeaponModels } from './assets.ts'
import { cycleBolt, handle } from './bolt.ts'
import { DeviceView, type DisruptorModel } from './device.ts'
import { flame, radial } from './effects.ts'
import { GrenadeModels } from './grenades.ts'
import { Arms, Pose } from './hands/arms.ts'
import { gunHolds, openHold } from './hands/holds.ts'
import { reloads, sample } from './hands/reload.ts'
import { elbows, lensAt, stances } from './hands/stance.ts'
import { KnifeView } from './knife.ts'
import { Pickups } from './pickups.ts'
import { depthOnlyShadow } from './sun.ts'

export function part(model: Group, name: string): Object3D {
  const node = model.getObjectByName(name)
  if (!node) throw new Error(`Missing model part: ${name}`)
  return node
}

// Boxes round short lengths of a model. A single one round a gun would reach
// from the top of its sight to the stock right beside the camera.
function lengths(geometry: BufferGeometry, count = 12) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!, positions = geometry.getAttribute('position'), point = new Vector3()
  const boxes = Array.from({ length: count }, () => new Box3())
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i)
    boxes[Math.min(count - 1, Math.floor(count * (point.z - min.z) / (max.z - min.z || 1)))]!.expandByPoint(point)
  }
  return boxes.filter(box => !box.isEmpty())
}

// How a hand swings out on its way, in metres to the right and up: as it leaves something and as it comes to the next.
type Swing = readonly [number, number, number, number]
const swings = {
  toMagazine: [0, -.105, -.165, 0], toAction: [-.16, .017, -.138, .112], fromAction: [-.13, .07, -.16, -.12],
  fromMagazine: [-.04, -.1, -.015, -.08], toBolt: [.047, 0, .047, 0],
} satisfies Record<string, Swing>

const open = new Pose().set(openHold)
// A hand held out to be shaken: fingers ahead and a little to the right, thumb up.
const offered = new Quaternion().setFromEuler(new Euler(.4, -.4, 1.73))
const upright = new Quaternion()
const roll = new Quaternion()
const knob = new Vector3()

function mount(model: Group, spec: WeaponSpec) {
  model.name = spec.name
  const mag = part(model, 'Magazine')
  const { grip, rest, magazine, action } = gunHolds[spec.name]
  // Holds of the magazine are about its seat, which is where it turns.
  const held = new Pose().set(magazine)
  held.at.sub(mag.position)
  return {
    model, mag, magSeat: mag.position.clone(), bolt: part(model, spec.slot === 'secondary' ? 'Slide' : 'Bolt'),
    sight: part(model, 'Sight'), port: part(model, 'Ejection'), muzzle: part(model, 'Muzzle'),
    grip: new Pose().set(grip), rest: new Pose().set(rest), magazine: held, action: new Pose().set(action),
    // The slide and the handle of the AK go back with every shot, the charging handle of the M4A4 does not.
    travel: spec.slot === 'secondary' ? .034 : spec.name === 'M4A4' ? 0 : .049,
  }
}

export class Weapon {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(lensAt(16 / 9), 16 / 9, .015, 3)
  readonly pickups: Pickups
  readonly grenades: GrenadeModels
  private readonly arms: Arms
  private readonly right = new Pose()
  private readonly left = new Pose()
  private readonly next = new Pose()
  private readonly track: number[] = []
  private readonly knife: KnifeView
  private readonly device: DeviceView
  private rigs = new Map<WeaponName, ReturnType<typeof mount>>()
  private key = new DirectionalLight(0xffedcd, 2.9)
  private sunlight: Point
  private inverse = new Quaternion()
  private sunPoint = new Vector3()
  private sunExposure = 1
  private lastLightTime = -Infinity
  private owner: Fighter | undefined
  private light = new PointLight(0xff9735, 0, 1.25)
  private flash: Sprite
  private bounds = new Box3()
  private readonly boxes = new Map<BufferGeometry, Box3[]>()

  constructor(models: WeaponModels, knife: Group, device: DisruptorModel, grenades: Group, arms: Group, sky: Texture,
    sunlight: Point, warmth = new Color(1, 1, 1)) {
    this.sunlight = sunlight
    this.key.color.multiply(warmth)
    this.pickups = new Pickups(models, radial('#15131a99', '#1d181975', '#15111600'))
    this.arms = new Arms(arms)
    this.grenades = new GrenadeModels(grenades)
    this.knife = new KnifeView(knife)
    this.device = new DeviceView(device)
    for (const spec of Object.values(firearms)) this.rigs.set(spec.name, mount(models[spec.name], spec))

    // The light and its target live in view-model metres. Include the stock
    // behind the camera and the full magazine sweep, not the player's world.
    this.key.target.position.set(.06, -.15, -.66)
    const shadow = this.key.shadow
    depthOnlyShadow(shadow)
    Object.assign(shadow.camera, { left: -.98, right: .98, top: .98, bottom: -.98, near: .2, far: 2.55 })
    shadow.camera.updateProjectionMatrix()
    shadow.bias = -.00014
    shadow.radius = 1.3
    shadow.intensity = .84
    const fill = new DirectionalLight(0xffebd6, 1.55)
    fill.position.set(-2, 2, .8)
    this.scene.matrixWorldAutoUpdate = false
    this.scene.environment = sky
    this.scene.add(...Object.values(models), this.grenades.hand, this.knife.group, this.device.group, this.arms.group, this.key,
      this.key.target, fill, new HemisphereLight(0xdbedff, 0xffdaa7, 1.55))
    this.scene.traverse(part => {
      if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && !part.material.transparent) {
        part.castShadow = part.receiveShadow = true
      }
    })

    // The flame adds light but must not make the transparent weapon layer
    // occlude the street behind the muzzle.
    this.flash = new Sprite(new SpriteMaterial({
      map: flame(), color: new Color().setScalar(8), depthWrite: false, blending: CustomBlending,
      blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    }))
    this.flash.position.z = -.036
    this.rigs.get('USP')!.muzzle.add(this.flash)
    // Hiding the gun to hold other gear must not change the light count
    // and force every hand material to link another shader mid-round.
    this.scene.add(this.light)
  }

  resizeShadow(size: number) {
    const { shadow } = this.key
    if ((this.key.castShadow ? shadow.mapSize.x : 0) === size) return
    // Three detects a change between raw and comparison samplers in the
    // first scene only. The separate hands scene needs its own invalidation.
    this.release()
    this.key.castShadow = size > 0
    if (size) {
      shadow.mapSize.setScalar(size)
      shadow.normalBias = 2.25 / size
    }
    this.scene.traverse(part => {
      if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) part.material.needsUpdate = true
    })
  }

  release() {
    this.key.shadow.map?.dispose()
    this.key.shadow.map = null
  }

  // Match the point's screen position across lenses, but clip its reach
  // so the weapon can't emit effects or sample daylight through cover.
  private worldPoint(node: Object3D, world: readonly Solid[], eye: Point, facing: Euler, fov: number, out = new Vector3()) {
    const scale = Math.tan(MathUtils.degToRad(fov / 2)) / Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    node.getWorldPosition(out)
    out.x *= scale
    out.y *= scale
    out.applyEuler(facing)
    const hit = trace(world, eye, out, .01, 1)
    if (hit) out.multiplyScalar(Math.max(0, hit.distance - .01))
    return out.add(eye)
  }

  outlets(game: Round, world: readonly Solid[], worldFov: number, reduced: boolean) {
    const gun = game.inventory.active
    if (!gun) throw new Error('Cannot eject without an active firearm')
    // A shot can arrive before the first frame or between two rendered poses.
    const { port, muzzle } = this.align(game.human, gun, game.aim, game.time, 0, reduced, game.shots)
    const eye = game.player.eye
    const facing = new Euler(game.pitch, -game.yaw, 0, 'YXZ')
    return {
      port: this.worldPoint(port, world, eye, facing, worldFov),
      muzzle: this.worldPoint(muzzle, world, eye, facing, worldFov),
    }
  }

  reset() {
    // Snap to the new spawn's lighting before smoothing subsequent transitions.
    this.lastLightTime = -Infinity
  }

  pose(game: Round, view: PerspectiveCamera, aim: number, time: number, reduced: boolean, world: readonly Solid[]) {
    const { viewer } = game
    // Bare hands take the device apart out of sight.
    if (!viewer.health || (game.device?.operator === viewer && !viewer.inventory.device)) return false
    if (this.owner !== viewer) {
      this.owner = viewer
      this.reset()
    }

    const { inventory } = viewer
    const gun = inventory.active
    for (const [name, rig] of this.rigs) rig.model.visible = gun?.spec.name === name
    this.grenades.pose(this.arms, inventory, time, reduced)
    this.knife.group.visible = inventory.knife
    if (inventory.knife) this.knife.pose(this.arms, viewer, time, reduced)
    this.device.group.visible = inventory.device
    if (inventory.device) this.device.pose(this.arms, viewer, game.device, time, game.time - time, reduced)
    if (!gun) {
      this.light.intensity = 0
      this.flash.visible = false
    }

    const end = gun ? this.align(viewer, gun, aim, time, game.time - time, reduced, game.shots).muzzle :
      inventory.knife ? this.knife.right : inventory.device ? this.device.group : this.grenades.hand
    // A view narrower than 4:3 shows more above and below, not less at the sides.
    this.camera.aspect = view.aspect
    this.camera.fov = lensAt(view.aspect)
    this.camera.updateProjectionMatrix()

    // A doorway can still shade the hands after the muzzle reaches daylight.
    const tip = this.worldPoint(end, world, view.position, view.rotation, view.fov, this.sunPoint)
    const visible = (at: Point) => trace(world, at, this.sunlight) ? 0 : 1
    const ends = visible(view.position) + visible(tip)
    const exposure = .25 * ends + .5 * visible(tip.lerp(view.position, .5))
    this.inverse.copy(view.quaternion).invert()
    this.key.position.copy(this.sunlight).applyQuaternion(this.inverse).add(this.key.target.position)
    this.sunExposure = MathUtils.damp(this.sunExposure, exposure, 24, Math.max(0, time - this.lastLightTime))
    this.lastLightTime = time
    this.key.intensity = MathUtils.lerp(.19, 3.6, this.sunExposure)
    this.scene.environmentIntensity = MathUtils.lerp(.76, 1.27, this.sunExposure)
    // The hand camera never turns. Rotate the sky for the AWP's metalwork.
    if (gun?.hasScope) this.scene.environmentRotation.setFromQuaternion(this.inverse)
    else this.scene.environmentRotation.set(0, 0, 0)
    if (game.scoped) return false
    this.scene.updateMatrixWorld()
    return true
  }

  // The hand camera stays at the origin looking down -Z. Bound the top of
  // everything in the hands, but let the billboard of a shot use all rows.
  layerHeight(height: number) {
    if (this.flash.visible) return height
    const { bounds, camera } = this
    let top = this.arms.top(camera, camera.near)
    this.scene.traverseVisible(part => {
      if (!(part instanceof Mesh) || part instanceof SkinnedMesh || top >= 1) return
      let boxes = this.boxes.get(part.geometry)
      if (!boxes) this.boxes.set(part.geometry, boxes = lengths(part.geometry))
      for (const box of boxes) {
        bounds.copy(box).applyMatrix4(part.matrixWorld)
        if (bounds.min.z > -camera.near) continue
        // Below centre the far edge projects higher; above it the near edge does.
        const distance = bounds.max.y < 0 ? -bounds.min.z : Math.max(camera.near, -bounds.max.z)
        top = Math.max(top, bounds.max.y * camera.projectionMatrix.elements[5] / distance)
      }
    })
    return Math.max(1, Math.min(height, Math.ceil((top + 1) * height / 2) + 2))
  }

  // Moves a hand on from where it is, round the gun and not through it. The wrist has turned
  // before it arrives, but the fingers close only then.
  private travel(pose: Pose, to: Pose, share: number, [x0, y0, x1, y1]: Swing, past?: Quaternion) {
    if (share <= 0) return
    const { smoothstep } = MathUtils
    const left = 1 - share, leaving = 3 * share * left * left, coming = 3 * share * share * left
    pose.blend(to, share, smoothstep(share, 0, .75), past)
      .close(open.digits, .5 * smoothstep(share, 0, .1) * (1 - smoothstep(share, .92, 1)))
    pose.at.x += x0 * leaving + x1 * coming
    pose.at.y += y0 * leaving + y1 * coming
  }

  private align(owner: Fighter, gun: Firearm, aim: number, time: number, late: number, reduced: boolean, shots: number) {
    const { inventory, body } = owner
    const bot = owner instanceof Bot ? owner : undefined
    const rig = this.rigs.get(gun.spec.name)!
    const { model, mag, magSeat, sight, bolt, muzzle } = rig
    const { right, left, next } = this
    const sidearm = gun.spec.slot === 'secondary'
    if (!gun.hasScope) aim = 0

    const elapsed = Math.max(0, time - gun.lastShot)
    const recoil = Math.exp(-elapsed * 24)
    const walk = reduced || !(body.grounded || body.climbing) ? 0 : body.pace * (1 - aim) / runSpeed
    const stride = bot?.walker.current.stride ?? body.stride
    const sway = Math.sin(stride) * walk
    const lift = Math.cos(2 * stride) * walk
    const breath = reduced ? 0 : Math.sin(time * 1.78) * .0018
    const lower = reduced ? 0 : MathUtils.smoothstep(inventory.draw, 0, gun.spec.drawTime)
    // Guards run their own reload clock, not the player's inventory step.
    const progress = bot?.guard.order.reload ?? inventory.reloadProgress
    const t = progress && Math.max(0, progress - late / gun.spec.reloadTime)
    const ease = (a: number, b: number) => MathUtils.smootherstep(t, a, b)
    const reload = reloads[gun.spec.name]
    const [x, y, z, pitch, yaw, tilt] = sample(reload.gun, t, this.track) as [number, number, number, number, number, number]

    const [right0, up0, back0, pitch0, yaw0, roll0] = stances[gun.spec.name], idle = 1 - aim
    model.position.set(
      right0 * idle + sway * .010 + x,
      MathUtils.lerp(up0, -sight.position.y, aim) + (lift * .005 + breath) * idle + y - lower * .18,
      MathUtils.lerp(back0, -.3, aim) + recoil * (sidearm ? .026 : .038) + z,
    )
    model.rotation.set(
      pitch0 * idle + recoil * (sidearm ? .085 : .024 * idle) + lift * .005 + pitch - lower * .45,
      yaw0 * idle + sway * .010 + yaw, roll0 * idle + tilt, 'YXZ',
    )

    // Pulling up on the rungs rocks the gun from side to side.
    if (body.climbing) model.rotation.z += .035 * sway

    // The magazine turns about its seat and the hand that has it goes along.
    const [mx, my, mz, tip, turn, twist] = sample(reload.magazine, t, this.track) as [number, number, number, number, number, number]
    mag.position.set(magSeat.x + mx, magSeat.y + my, magSeat.z + mz)
    mag.rotation.set(tip, turn, twist)
    const back = sample(reload.action, t, this.track)[0]!
    let atBolt = 0
    if (gun.hasScope) atBolt = cycleBolt(bolt, t ? back : gun.boltProgress(time))
    else if (sidearm) bolt.position.z = gun.ammo ? rig.travel * recoil : back
    else bolt.position.z = back + rig.travel * recoil

    // The right hand stays at the grip but for the bolt of a rifle that has to be worked by hand.
    right.copy(rig.grip)
    right.digits[7]! += 9 * recoil
    if (atBolt) {
      // The knob turns between the fingers, so the hand turns less than the bolt.
      knob.copy(handle).applyQuaternion(bolt.quaternion).add(bolt.position)
      next.copy(rig.action).at.sub(handle)
      this.travel(right, next.within(knob, roll.identity().slerp(bolt.quaternion, .3)), atBolt, swings.toBolt)
    }

    const [leave = 0, grab = 0, drop = 0, reach = 0, loose = 0, home = 0] = reload.left
    left.copy(rig.rest)
    if (t) {
      const magazine = next.copy(rig.magazine).within(mag.position, mag.quaternion)
      if (t < drop) this.travel(left, magazine, ease(leave, grab), swings.toMagazine)
      else {
        left.copy(magazine)
        if (home && !(sidearm && gun.ammo)) {
          this.travel(left, next.copy(rig.action).within(bolt.position, upright), ease(drop, reach), swings.toAction)
          // A hand that reached over the gun turns back below it with its thumb on top.
          this.travel(left, rig.rest, ease(loose, home), swings.fromAction, offered)
        } else this.travel(left, rig.rest, ease(drop, home ? (reach + home) / 2 : reach), swings.fromMagazine)
      }
    }
    for (const pose of [right, left]) pose.within(model.position, model.quaternion)
    this.arms.show(true, true)
    this.arms.right.pose(right, elbows.right, .4 * lower)
    this.arms.left.pose(left, elbows.left, .4 * lower)

    if (this.flash.parent !== muzzle) muzzle.add(this.flash)
    this.flash.visible = !reduced && !inventory.draw && elapsed < .049
    // With the eye at the sight, keep the flare below the optical axis.
    const phase = bot ? gun.spec.capacity - gun.ammo : shots
    const width = (sidearm ? .14 : .26) + .07 * Math.cos(phase)
    this.flash.scale.setScalar(MathUtils.lerp(width, 1.55 * (sight.position.y - muzzle.position.y), aim))
    this.flash.material.rotation = phase * 2.4
    this.flash.material.opacity = Math.max(0, 1 - elapsed * 21)
    this.light.intensity = this.flash.visible ? .51 * this.flash.material.opacity : 0
    if (this.flash.visible) muzzle.localToWorld(this.light.position.set(0, .055, 0))
    return rig
  }
}

export function footShadow() {
  const shadow = new Mesh(new CircleGeometry(.62, 24), new MeshBasicMaterial({
    map: radial('#181416b0', '#16171b73', '#0c081200'), transparent: true, depthWrite: false,
  }))
  shadow.rotation.x = -Math.PI / 2
  return shadow
}
