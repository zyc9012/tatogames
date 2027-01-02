import {
  AdditiveBlending, CanvasTexture, Color, MathUtils, Mesh, Quaternion, Sprite, SpriteMaterial, Vector3, type Group, type Scene, type Texture,
} from 'three'
import { rungs, type Solid } from '../../maps/geometry.ts'
import { trace } from '../../simulation/collision.ts'
import type { Bot } from '../../simulation/fighter.ts'
import type { WeaponName } from '../../simulation/firearm.ts'
import { hipsAt } from '../../simulation/gait.ts'
import { releaseTime } from '../../simulation/grenades.ts'
import { jumpHeight, type Player } from '../../simulation/player.ts'
import { footShadow, part } from '../actors.ts'
import { fallDuration, type DeathCamera } from '../death.ts'
import { knifeMotion } from '../knife.ts'
import { Character } from './character.ts'

const down = new Vector3(0, -1, 0)
const up = new Vector3(0, 1, 0)
const plane = new Vector3(0, 0, 1)
const normal = new Vector3()
const slopeTilt = new Quaternion()

export function sample(bot: Bot, blend: number) {
  const { current, previous } = bot.walker
  const mix = (key: keyof typeof current) => MathUtils.lerp(previous[key], current[key], bot.health ? blend : 1)
  return {
    x: mix('x'), y: mix('y'), z: mix('z'), ground: mix('ground'), air: mix('air'), riseX: mix('riseX'), riseZ: mix('riseZ'),
    vx: mix('vx'), vz: mix('vz'), yaw: mix('yaw'), pitch: mix('pitch'),
    hips: mix('hips'), stride: mix('stride'), stepLength: mix('stepLength'), crouch: mix('crouch'), reload: mix('reload'),
    rungs: mix('rungs'),
  }
}

export function allyMarker() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  c.translate(32, 32)
  c.rotate(Math.PI / 4)
  c.fillStyle = '#081b25'
  c.fillRect(-22, -22, 44, 44)
  c.fillStyle = '#72faff'
  c.fillRect(-17, -17, 34, 34)
  c.clearRect(-8, -8, 16, 16)
  return new SpriteMaterial({ map: new CanvasTexture(canvas), depthWrite: false, sizeAttenuation: false })
}

export class Soldier {
  readonly actor: Character
  private readonly shadow = footShadow()
  private readonly world: readonly Solid[]
  private readonly flash: Sprite
  private readonly badge: Sprite
  private readonly weapons: ReadonlyMap<WeaponName, Group>
  private readonly knife: Group
  private equipped: WeaponName = 'USP'
  private ladder: Solid | undefined

  constructor(scene: Scene, source: Group, weapons: ReadonlyMap<WeaponName, Group>, world: readonly Solid[],
    flare: Texture, marker: SpriteMaterial, knife: Group) {
    this.world = world
    this.weapons = weapons
    const pistol = weapons.get('USP')!
    this.actor = new Character(source, pistol, true)
    this.flash = new Sprite(new SpriteMaterial({
      map: flare, color: new Color().setScalar(7), blending: AdditiveBlending, depthWrite: false,
    }))
    this.flash.scale.setScalar(.29)
    this.attachFlash(pistol)
    this.badge = new Sprite(marker)
    this.knife = knife.clone()
    this.knife.traverse(part => { if (part instanceof Mesh) part.castShadow = part.receiveShadow = true })
    scene.add(this.actor.model, this.shadow, this.badge, this.knife)
    this.hide()
  }

  private attachFlash(source: Group) {
    this.flash.position.copy(part(source, 'Muzzle').position)
    this.flash.position.z -= .035
    this.actor.gun.add(this.flash)
  }

  hide() {
    this.actor.model.visible = this.shadow.visible = this.badge.visible = this.knife.visible = false
  }

  private place(x: number, y: number, z: number, ground: number, yaw: number, air: number) {
    const { model } = this.actor
    model.visible = this.shadow.visible = true
    model.position.set(x, y, z)
    model.rotation.set(0, yaw, 0)
    this.shadow.position.set(x, ground + .019, z)
    this.shadow.material.opacity = 1 - .78 * air
    const floor = trace(this.world, { x, y: ground + .12, z }, down, 0, .5)
    if (floor) normal.copy(floor.normal).normalize()
    else normal.set(0, 1, 0)
    this.shadow.quaternion.setFromUnitVectors(plane, normal)
  }

  fall(player: Player, frame: ReturnType<DeathCamera['frame']>) {
    const { x, y, z, ground, yaw, fall } = frame
    const air = MathUtils.clamp((y - ground) / jumpHeight, 0, 1)
    this.place(x, y, z, ground, yaw, air)
    // Settle against the ramp instead of burying the shoulders on the uphill side.
    slopeTilt.setFromUnitVectors(up, normal.lerp(up, 1 - fall).normalize())
    this.actor.model.quaternion.premultiply(slopeTilt)
    this.badge.visible = this.flash.visible = this.knife.visible = false
    this.actor.pose({
      left: 0, forward: 0, hips: hipsAt(0, 0), stride: player.stride, stepLength: .45,
      pitch: MathUtils.clamp(player.pitch, -.73, .73) * (1 - fall),
      crouch: player.crouch * (1 - fall), air, reload: 0, fall,
      hit: Math.sin(Math.PI * Math.min(1, fall * 4)), breath: 0,
    })
    this.actor.gun.visible = false
  }

  pose(bot: Bot, ally: boolean, time: number, blend: number, reduced: boolean, working: boolean, marker: number, item?: Group) {
    const age = Math.max(0, time - bot.lastHit)
    if (!bot.health && age >= 1.14) return this.hide()
    const { spec } = bot.guard.gun
    if (spec.name !== this.equipped) {
      const source = this.weapons.get(spec.name)!
      this.actor.equip(source, spec.slot === 'secondary')
      this.attachFlash(source)
      this.equipped = spec.name
    }
    const motion = sample(bot, blend)
    const { x, y, z, vx, vz, ground, yaw, pitch, crouch } = motion
    const fall = bot.health ? 0 : Math.min(1, age / fallDuration)
    const land = MathUtils.smoothstep(fall, 0, .55)
    // Hands and feet find the rungs from the height alone, and let go of them
    // a moment after the body has.
    this.ladder = bot.walker.body.climbing ?? this.ladder
    const hold = motion.rungs * (1 - land), ladder = this.ladder && { ...this.ladder, ...rungs(this.ladder) }
    const air = motion.air * (1 - land) * (1 - hold)
    this.place(x, MathUtils.lerp(y, ground, land), z, ground, yaw, air)
    this.badge.visible = ally && !!bot.health
    this.badge.scale.setScalar(.031 * marker)
    this.badge.position.set(x, y + 2 - .54 * crouch, z)

    // The runner faces +Z. Express both travel and the ground gradient in
    // that frame so that turning on a ramp keeps the boots on the incline.
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const slope = (1 - air) * (1 - fall)
    const incline = {
      left: slope * (motion.riseX * cos - motion.riseZ * sin), forward: slope * (motion.riseX * sin + motion.riseZ * cos),
    }
    // A boot stands on any tread, but neither climbs a crate that is in the
    // way nor reaches down from a ledge.
    const floor = (left: number, forward: number) => {
      const plane = left * incline.left + forward * incline.forward
      const above = { x: x + left * cos + forward * sin, y: y + plane + .8, z: z - left * sin + forward * cos }
      const hit = trace(this.world, above, down, 0, 1.6)
      const offset = hit ? .8 - hit.distance : 0
      return hit?.solid.surface === 'step' || Math.abs(offset) < .3 ? plane + offset : plane
    }
    this.knife.visible = !!bot.health && bot.inventory.knife && !working
    const fired = Math.max(0, time - bot.guard.gun.lastShot)
    this.flash.visible = !reduced && !!bot.health && !item && !this.knife.visible && fired < .058
    this.flash.material.opacity = Math.max(0, 1 - 17 * fired)

    const { draw, drawTime, release } = bot.inventory
    const lower = reduced || !draw ? 0 : MathUtils.smoothstep(draw, 0, drawTime)
    this.actor.pose({
      left: vx * cos - vz * sin, forward: vx * sin + vz * cos,
      incline, floor: slope === 1 ? floor : undefined, flat: normal.y > .999,
      hips: motion.hips, stride: motion.stride, stepLength: motion.stepLength,
      pitch: (working ? -.73 : MathUtils.clamp(pitch, -.73, .73)) * (1 - fall),
      crouch, air, reload: motion.reload, fall,
      boltProgress: bot.guard.gun.boltProgress(time),
      tap: working ? (reduced ? 0 : Math.sin(time * 9)) : undefined,
      toss: item ? { item, wind: 1 - lower, swing: reduced || !release ? 0 : 1 - release / releaseTime } : undefined,
      knife: this.knife.visible ? { item: this.knife, ...knifeMotion(bot.inventory.swing, time, reduced) } : undefined,
      lower,
      climb: hold && ladder ? { hold, rise: (y - ladder.bottom) / ladder.gap, gap: ladder.gap, armed: fired < 1 || !!item } : undefined,
      recoil: reduced || fired > .24 ? 0 : Math.exp(-24 * fired),
      hit: age < .27 ? Math.sin(Math.PI * age / .27) * Math.exp(-4 * age) : 0,
      breath: reduced ? 0 : Math.sin(time * 1.82 + bot.slot),
    })
    if (!bot.health) this.actor.gun.visible = false
  }
}
