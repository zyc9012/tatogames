import { Euler, Group, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Object3D } from 'three'
import { grenades, releaseTime, supply, type GrenadeKind } from '../simulation/grenades.ts'
import type { Inventory } from '../simulation/inventory.ts'
import type { Round } from '../simulation/round.ts'
import { Pose, type Arms } from './hands/arms.ts'
import { grenadeHolds, pinHold } from './hands/holds.ts'
import { hold, settle, tumble } from './pickups.ts'

const { clamp, damp, smoothstep } = MathUtils
const across = new Vector3(1, 0, 0)
const held = new Quaternion()
const laid = new Quaternion()
const onSide = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)
const elbows = { right: new Vector3(.33, -.33, -.30), left: new Vector3(-.12, -.32, -.28) }
// A grenade stands nearly upright in the palm, with its lever in the web of the
// thumb and the ring towards the eye. The hand reaches up to it from the right,
// in line with its forearm. Metres from the eye to the middle of each body.
const upright = new Quaternion().setFromEuler(new Euler(0, 1.745, -.14, 'ZXY'))
const places: Record<GrenadeKind, Vector3> = {
  he: new Vector3(.108, -.153, -.525), flash: new Vector3(.105, -.168, -.525), smoke: new Vector3(.105, -.166, -.525),
}

// Where the ring hangs on each of them, in metres from the middle of the body.
const rings: Record<GrenadeKind, Vector3> = {
  he: new Vector3(-.0235, .0383, .0117), flash: new Vector3(-.0235, .0664, .0117), smoke: new Vector3(-.0235, .0626, .0117),
}
const holds = Object.fromEntries(grenades.map(kind => [kind, new Pose().set(grenadeHolds[kind])])) as Record<GrenadeKind, Pose>
const ringHold = new Pose().set(pinHold)
// Seconds from the button to the pin in the other hand, and where that hand comes from.
const pinTime = .34
const away = new Vector3(-.2, -.3, .06)

// A body with its lever and its pin, which stay behind when it is thrown.
interface Grenade {
  model: Group
  lever: Object3D
  pin: Object3D
}

export class GrenadeModels {
  readonly hand = new Group()
  readonly world = new Group()
  private readonly held: Grenade[]
  private readonly pieces: Grenade[] = []
  private readonly right = new Pose()
  private readonly left = new Pose()
  private readonly offset = new Vector3()
  private normal = new Vector3()
  private pull = 0
  private pin = 0
  private previousTime = 0
  private owner: Inventory | undefined

  constructor(source: Group) {
    source.traverse(part => {
      if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return
      part.castShadow = part.receiveShadow = true
      for (const map of [part.material.map, part.material.normalMap, part.material.roughnessMap]) {
        if (!map) throw new Error('Missing grenade surface map')
        map.anisotropy = 8
      }
    })
    const copy = (kind: GrenadeKind): Grenade => {
      const [body, lever, pin] = ['', 'Lever', 'Pin'].map(suffix => {
        const part = source.getObjectByName(kind + suffix)
        if (!part) throw new Error(`Missing grenade part: ${kind}${suffix}`)
        return part.clone()
      }) as [Object3D, Object3D, Object3D]
      const model = new Group().add(body, lever, pin)
      body.name = 'Body'
      model.name = kind
      return { model, lever, pin }
    }

    this.hand.visible = false
    this.held = grenades.map(copy)
    this.hand.add(...this.held.map(({ model }) => model))
    for (const kind of grenades) for (let i = 0; i < supply[kind]; i++) this.pieces.push(copy(kind))
    this.world.add(...this.pieces.map(({ model }) => model))
  }

  pose(arms: Arms, inventory: Inventory, time: number, reduced: boolean) {
    const { grenade, strength, release, draw } = inventory
    if (inventory !== this.owner) {
      this.owner = inventory
      this.previousTime = time
      this.pull = this.pin = 0
    }
    this.hand.visible = !!grenade
    if (!grenade) {
      this.pull = this.pin = 0
      return
    }

    const target = strength === 'underhand' ? -1 : strength === 'mixed' ? .5 : strength ? 1 : 0
    const elapsed = clamp(time - this.previousTime, 0, .1)
    this.previousTime = time
    this.pull = reduced || draw ? 0 : damp(this.pull, target, 19, elapsed)
    // A quick throw leaves no time for the other hand.
    this.pin = !strength || draw ? 0 : reduced ? 1 : Math.min(1, this.pin + elapsed / (release ? .1 : pinTime))
    const swing = release && !reduced ? 1 - release / releaseTime : 0
    const lower = reduced ? 0 : smoothstep(draw, 0, inventory.drawTime)
    const breath = reduced ? 0 : Math.sin(time * 1.78) * .0016
    const { hand, pull } = this
    hand.position.copy(places[grenade])
    hand.position.x += .035 * pull - .06 * swing
    hand.position.y += breath + .012 * pull + .07 * swing - .18 * lower
    hand.position.z += .03 * pull - .11 * swing
    // Only a throw from above tips over at the end. A toss pushes on upwards.
    hand.rotation.set(.24 * pull - .42 * swing * Math.max(0, pull), 0, -.22 * pull)
    hand.quaternion.multiply(upright)

    const { right, left } = this
    right.copy(holds[grenade]).within(hand.position, hand.quaternion)
    arms.right.pose(right, elbows.right, .18 * lower)
    for (const { model, pin } of this.held) {
      model.visible = model.name === grenade
      pin.visible = this.pin < 1
      pin.position.set(0, 0, 0)
    }

    // The left hand comes for the ring, draws the pin and leaves with it.
    const taking = this.pin > 0 && this.pin < 1
    if (taking) {
      const { pin } = this.held.find(({ model }) => model.name === grenade)!
      const come = smoothstep(this.pin, 0, .4), go = smoothstep(this.pin, .68, 1)
      pin.position.x = -.045 * smoothstep(this.pin, .46, .72)
      pin.position.addScaledVector(this.offset.copy(away).applyQuaternion(held.copy(hand.quaternion).invert()), go)
      left.copy(ringHold)
      left.at.add(rings[grenade])
      left.at.x -= .045 * smoothstep(this.pin, .46, .72)
      left.within(hand.position, hand.quaternion).at.addScaledVector(away, 1 - come + go)
      arms.left.pose(left, this.offset.copy(elbows.left).addScaledVector(away, 1 - come + go))
    }
    arms.show(true, taking)
  }

  take(kind: GrenadeKind) {
    // Hands, airborne objects and pickups share a pool. Additional copies
    // share the materials registered when the scene was prepared.
    let piece = this.pieces.find(({ model }) => model.name === kind && !model.visible)
    if (!piece) {
      const model = this.pieces.find(piece => piece.model.name === kind)!.model.clone()
      piece = { model, lever: model.children[1]!, pin: model.children[2]! }
      this.pieces.push(piece)
      this.world.add(model)
    }
    piece.model.visible = piece.lever.visible = piece.pin.visible = true
    return piece
  }

  update(game: Round, time: number, blend: number, reduced = false) {
    for (const { model } of this.pieces) model.visible = false
    for (const drop of game.drops) {
      if (!drop.grenade) continue
      const { flight } = drop, { model } = this.take(drop.grenade)
      model.position.lerpVectors(flight.previous, flight.position, blend).addScaledVector(this.normal.copy(flight.normal).normalize(), .036)
      tumble(model, flight, blend, hold(held, drop), settle(laid, flight, drop.yaw).multiply(onSide), across, reduced)
    }
    for (const item of game.grenades) {
      if (item.burst !== undefined) continue
      const { model, lever, pin } = this.take(item.kind)
      lever.visible = pin.visible = false
      model.position.copy(item.previous).lerp(item.position, blend)
      const spin = (time - item.birth) * 9
      model.rotation.set(spin, spin * .46, .62)
    }
  }
}
