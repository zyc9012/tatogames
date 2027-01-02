import {
  CanvasTexture, Color, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, RingGeometry, Sprite, SpriteMaterial,
  Vector3,
} from 'three'
import type { Solid } from '../maps/geometry.ts'
import { trace } from '../simulation/collision.ts'
import { keyPace, plantTime, type Device } from '../simulation/device.ts'
import { Bot, type Fighter } from '../simulation/fighter.ts'
import { knifeRunSpeed } from '../simulation/knife.ts'
import type { Round } from '../simulation/round.ts'
import type { Soldier } from './characters/soldier.ts'
import { Display } from './display.ts'
import { Pose, type Arms } from './hands/arms.ts'
import { deviceHold, typingHold } from './hands/holds.ts'
import { hold, tumble } from './pickups.ts'

const { smoothstep } = MathUtils
const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)
const normal = new Vector3()
const across = new Vector3(1, 0, 0)
const level = new Quaternion()
const held = new Quaternion()
const laid = new Quaternion()
const onBack = new Quaternion().setFromAxisAngle(across, -Math.PI / 2)
const colours = { calm: new Color(0xffbb39), armed: new Color(0xff3a18), defused: new Color(0x64ffe0) }

// How far each aerial slides out, and when, as shares of the time to plant.
const reach = .066
const slide = (planting: number, i: number) => smoothstep(planting, .14 + .13 * i, .26 + .13 * i)
// Standing, it leans back on its heel. This is how high its middle is then,
// and lying on its pack.
const lean = -.218
const [standing, lying] = [.0752, .0758]

// The body of the device, its four aerials, the screen and the lamp on top. The
// two copies in the world and in the hands show the same.
export class DisruptorModel {
  readonly display = new Display()
  readonly lamp = new MeshBasicMaterial()
  private readonly source: Group

  constructor(source: Group) {
    this.source = source
    source.traverse(piece => {
      if (!(piece instanceof Mesh) || !(piece.material instanceof MeshStandardMaterial)) return
      const { material } = piece
      if (material.name === 'Lamp') piece.material = this.lamp
      else if (material.name === 'Screen') {
        piece.material = new MeshStandardMaterial({
          color: 0x040606, roughness: .14, emissive: 0xffffff, emissiveMap: this.display.texture, emissiveIntensity: 1.5,
        })
      } else for (const map of [material.map, material.normalMap, material.roughnessMap]) {
        if (!map) throw new Error('Missing disruptor surface map')
        map.anisotropy = 8
      }
    })
  }

  copy() {
    const model = this.source.clone()
    const rods = Array.from({ length: 4 }, (_, i) => {
      const rod = model.getObjectByName(`Rod${i + 1}`)
      if (!rod) throw new Error(`Missing disruptor aerial ${i + 1}`)
      return { rod, home: rod.position.clone(), along: new Vector3(0, reach, 0).applyQuaternion(rod.quaternion) }
    })
    model.traverse(piece => { if (piece instanceof Mesh) piece.castShadow = piece.receiveShadow = piece.material !== this.lamp })
    return {
      model,
      extend(share: (i: number) => number) {
        for (const [i, { rod, home, along }] of rods.entries()) rod.position.copy(home).addScaledVector(along, share(i))
      },
    }
  }

  // The lamp flashes with every beep.
  update(device: Device, time: number, reduced: boolean) {
    const { state } = device
    this.display.show(device, time, reduced)
    this.lamp.color.copy(colours[state.kind === 'armed' || state.kind === 'defused' ? state.kind : 'calm'])
    const flash = state.kind === 'armed' ? reduced ? 1 : 3 * (.5 + .5 * Math.cos((state.deadline - time) * 2 * Math.PI)) ** 3 : .6
    this.lamp.color.multiplyScalar(.35 + flash)
  }
}

function beacon() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#0a1d28'
  c.strokeStyle = '#ffd076'
  c.lineWidth = 5
  c.beginPath()
  c.arc(32, 32, 28, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.beginPath()
  c.moveTo(11, 34)
  for (const [x, y] of [[22, 34], [28, 16], [36, 46], [42, 30], [53, 30]] as const) c.lineTo(x, y)
  c.stroke()
  const icon = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), depthWrite: false, sizeAttenuation: false }))
  icon.position.y = .68
  return icon
}

// The device on the back of its carrier, below the hands of whoever plants it
// and on the ground.
export class Disruptor {
  readonly group = new Group()
  private readonly parts: DisruptorModel
  private readonly body: ReturnType<DisruptorModel['copy']>
  private readonly light = new MeshBasicMaterial()
  private readonly icon = beacon()
  private readonly ring = new Mesh(new RingGeometry(.46, .5, 48), this.light)

  constructor(parts: DisruptorModel) {
    this.parts = parts
    this.body = parts.copy()
    this.ring.rotation.x = -Math.PI / 2
    this.ring.position.y = .026
    this.group.add(this.body.model, this.ring, this.icon)
  }

  update(game: Round, world: readonly Solid[], time: number, blend: number, attackers: readonly Soldier[], reduced: boolean,
    marker: number) {
    const device = game.device
    const state = device?.state
    this.group.visible = false
    if (!device || !state || state.kind === 'detonated') return
    this.parts.update(device, time, reduced)
    if (!device.active && state.kind !== 'defused') return

    const { group, body: { model, extend } } = this
    const armed = state.kind === 'armed', dropped = state.kind === 'dropped'
    this.icon.visible = dropped || armed
    this.ring.visible = armed || (dropped && !state.flight.flying)
    this.icon.scale.setScalar(.043 * marker)
    if (state.kind === 'carried') {
      const { carrier } = state
      if (!(carrier instanceof Bot) || carrier === game.viewer) return
      const { actor } = attackers[carrier.slot]!, share = device.elapsed / plantTime
      model.position.set(0, 0, 0)
      model.rotation.set(0, 0, 0)
      extend(i => slide(share, i))
      if (device.operator) {
        const { position: from } = carrier, to = device.spot(carrier)
        actor.plant(group, share, Math.hypot(to.x - from.x, to.z - from.z), to.y - from.y + standing, reduced ? 0 : Math.sin(time * 9))
      } else actor.carry(group)
      group.visible = true
      return
    }

    // Its front looks back at whoever put it there.
    const { position, yaw } = state
    const ground = dropped ? state.flight.normal : trace(world, { ...position, y: position.y + .16 }, down, 0, .4)?.normal
    group.position.copy(position)
    group.quaternion.setFromUnitVectors(up, ground ? normal.copy(ground).normalize() : up)
    if (dropped) {
      const { flight } = state
      group.position.lerpVectors(flight.previous, flight.position, blend)
      group.quaternion.slerp(level, 1 - flight.turned(blend))
      hold(held, { yaw, pitch: 0 })
      tumble(model, flight, blend, held, laid.multiplyQuaternions(held, onBack), across, reduced)
    } else model.rotation.set(lean, -yaw, 0, 'YXZ')
    model.position.set(0, dropped ? lying : standing, 0)
    extend(() => dropped ? 0 : 1)

    const pulse = armed && !reduced ? .5 + .5 * Math.cos((state.deadline - time) * 2 * Math.PI) : 0
    this.ring.scale.setScalar(1 + .22 * pulse)
    this.light.color.copy(colours[armed ? 'armed' : 'calm']).multiplyScalar(1 + 2 * pulse)
    group.visible = true
  }
}

// Where things are on the front, seen by the holder.
const key = (i: number) => new Vector3(.042 + i % 3 * .0155, .029 - Math.floor(i / 3) * .0148, .0305)
const presses = [key(3), key(10), key(8), key(1), key(6), key(0), new Vector3(.0575, -.0395, .0312)]

const grip = new Pose().set(deviceHold)
// The other handle is its mirror image, and so is the other hand.
const fellow = new Pose().copy(grip)
fellow.at.x *= -1
fellow.turn.set(grip.turn.x, -grip.turn.y, -grip.turn.z, grip.turn.w)
// With the tip of the forefinger on a key.
const typing = new Pose().set(typingHold)
const elbows = { right: new Vector3(.27, -.44, -.36), left: new Vector3(-.27, -.44, -.36) }

export class DeviceView {
  readonly group = new Group()
  private readonly body: ReturnType<DisruptorModel['copy']>
  private readonly left = new Pose()
  private readonly right = new Pose()
  private readonly press = new Pose()
  private readonly goal = new Vector3()
  private planting = 0
  private busy = 0
  private previous = 0

  constructor(parts: DisruptorModel) {
    this.body = parts.copy()
    this.group.name = 'Device'
    this.group.add(this.body.model)
    this.group.visible = false
  }

  private type(share: number, reduced: boolean) {
    const { right, press, goal } = this
    const at = share * plantTime / keyPace
    const i = Math.min(presses.length - 1, Math.max(0, Math.round(at - .5)))
    const near = smoothstep(at - i, .1, .5)
    const from = presses[Math.max(0, i - 1)]!, to = presses[i]!
    const push = reduced ? 0 : 1 - Math.min(1, Math.abs(at - i - .6) * 5)
    goal.copy(from).lerp(to, near)
    goal.z += .016 - .015 * push

    const out = smoothstep(share, 0, .1) * (1 - smoothstep(share, .78, .9)) * this.busy
    press.copy(typing).at.add(goal)
    right.copy(grip).blend(press, out)
    right.at.z += .05 * Math.sin(Math.PI * out)
  }

  pose(arms: Arms, owner: Fighter, device: Device | undefined, time: number, late: number, reduced: boolean) {
    const { body, inventory } = owner
    const working = device?.operator === owner && device.state.kind === 'carried' && device.elapsed > 0
    const passed = MathUtils.clamp(time - this.previous, 0, .1)
    this.previous = time
    if (working) this.planting = Math.max(0, device.elapsed - late) / plantTime
    this.busy = MathUtils.damp(this.busy, working ? 1 : 0, working ? 30 : 12, passed)
    if (!working && this.busy < .01) this.planting = this.busy = 0
    const share = this.planting
    this.body.extend(i => slide(share, i) * this.busy)
    this.type(share, reduced)

    const lower = reduced ? 0 : smoothstep(inventory.draw, 0, inventory.drawTime)
    const walk = reduced || !(body.grounded || body.climbing) ? 0 : body.pace / knifeRunSpeed
    const sway = Math.sin(body.stride) * walk
    const bob = Math.cos(body.stride * 2) * walk
    const breath = reduced ? 0 : Math.sin(time * 1.78) * .0016
    // Lift it to read the keys, then set it down.
    const lift = smoothstep(share, 0, .12) * this.busy, away = smoothstep(share, .88, 1) * this.busy
    this.group.position.set(.012 + .009 * sway, -.168 + .005 * bob + breath + .030 * lift - .26 * lower - .24 * away,
      -.64 + .03 * lift - .10 * away)
    this.group.rotation.set(-.34 - .012 * bob + .10 * lift - .5 * lower - .35 * away, .05 * (1 - lift) + .012 * sway, .012 * sway, 'YXZ')

    const { group, left, right } = this
    left.copy(fellow)
    for (const pose of [left, right]) pose.within(group.position, group.quaternion)
    const drop = .5 * Math.max(lower, away)
    arms.right.pose(right, elbows.right, drop)
    arms.left.pose(left, elbows.left, drop)
    arms.show(true, true)
  }
}
