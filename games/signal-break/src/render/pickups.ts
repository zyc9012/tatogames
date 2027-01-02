import { Box3, Euler, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3, type Object3D, type Texture } from 'three'
import type { Drop } from '../simulation/drops.ts'
import { firearms, type WeaponName } from '../simulation/firearm.ts'
import type { Flight } from '../simulation/flight.ts'
import type { WeaponModels } from './assets.ts'

export function worldGun(source: Group) {
  const body = new Group()
  for (const part of source.children) {
    if (part instanceof Mesh || part instanceof Group) body.add(part.clone())
  }
  body.traverse(part => {
    if (part instanceof Mesh) part.castShadow = part.receiveShadow = true
  })
  return body
}

function resting(source: Group, shade: MeshBasicMaterial) {
  const body = worldGun(source)
  // Rest on the receiver's side. The first-person origin is at the grip,
  // so centre the actual bounds before aligning the prop with the ground.
  body.rotation.z = -Math.PI / 2
  const bounds = new Box3().setFromObject(body, true)
  bounds.getCenter(body.position).negate()
  body.position.y = .005 - bounds.min.y
  const size = bounds.getSize(new Vector3())
  const shadow = new Mesh(new PlaneGeometry(size.x * 1.45, size.z * 1.48), shade)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = .003
  const anchor = new Group()
  anchor.add(body, shadow)
  return anchor
}

const up = new Vector3(0, 1, 0)
const normal = new Vector3()
const aim = new Euler(0, 0, 0, 'YXZ')
const spin = new Quaternion()
const held = new Quaternion()
const laid = new Quaternion()
const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)

// How the eyes of its owner were turned, and how the ground lies below it.
export function hold(target: Quaternion, { yaw, pitch }: Pick<Drop, 'yaw' | 'pitch'>) {
  return target.setFromEuler(aim.set(pitch, -yaw, 0))
}
export function settle(target: Quaternion, { normal: n }: Flight, heading: number) {
  return target.setFromUnitVectors(up, normal.copy(n).normalize()).multiply(spin.setFromAxisAngle(up, heading))
}

// Thrown gear turns over in the air from how it was held to how it lies.
export function tumble(target: Object3D, flight: Flight, blend: number, from: Quaternion, to: Quaternion, axis: Vector3, reduced: boolean) {
  const turned = flight.turned(blend), turns = reduced ? 0 : Math.ceil(.7 * flight.duration)
  target.quaternion.slerpQuaternions(from, to, turned).multiply(spin.setFromAxisAngle(axis, 2 * Math.PI * turns * turned))
}

export class Pickups {
  readonly group = new Group()
  private models = new Map<WeaponName, Group[]>()

  constructor(weapons: WeaponModels, shadow: Texture) {
    const shade = new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false })
    // Register every world material before the lighting and reflection passes
    // scan the scene. Additional drops share the first copy's geometry.
    for (const { name } of Object.values(firearms)) {
      const model = resting(weapons[name], shade)
      model.name = name
      model.visible = false
      this.group.add(model)
      this.models.set(name, [model])
    }
  }

  update(drops: readonly Drop[], blend = 1, reduced = false) {
    for (const model of this.group.children) model.visible = false
    for (const drop of drops) {
      const { gun, flight, yaw } = drop
      if (!gun) continue
      const pool = this.models.get(gun.spec.name)!
      let model = pool.find(piece => !piece.visible)
      if (!model) {
        model = pool[0]!.clone()
        pool.push(model)
        this.group.add(model)
      }
      model.visible = true
      model.position.lerpVectors(flight.previous, flight.position, blend)
      // The prop is modelled on its side. No two come to lie quite the same way.
      const { x, z } = flight.end ?? flight.position
      settle(laid, flight, Math.PI / 2 - yaw + 1.1 * Math.sin(37 * x + 53 * z))
      tumble(model, flight, blend, hold(held, drop).multiply(upright), laid, up, reduced)
      model.children[1]!.visible = !flight.flying
    }
  }
}
