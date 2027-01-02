import {
  AdditiveBlending, CanvasTexture, Color, DataTexture, DynamicDrawUsage, Group, InstancedMesh, LinearFilter, MathUtils,
  MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry, Sprite, SpriteMaterial, Vector3,
  type Camera, type Data3DTexture, type Texture,
} from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import type { Point, Solid } from '../maps/geometry.ts'
import type { Mark } from '../simulation/ballistics.ts'
import { trace } from '../simulation/collision.ts'
import type { Detonation } from '../simulation/device.ts'
import { firearms } from '../simulation/firearm.ts'
import type { Grenade } from '../simulation/grenades.ts'
import type { Shot } from '../simulation/round.ts'
import { ambientAt } from './ambient.ts'
import { Blast } from './blast.ts'
import { Explosions } from './explosion.ts'

export function radial(inner: string, middle: string, edge: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, inner)
  gradient.addColorStop(.35, middle)
  gradient.addColorStop(1, edge)
  c.fillStyle = gradient
  c.fillRect(0, 0, 128, 128)
  return new CanvasTexture(canvas)
}

export function flame() {
  const side = 128
  const noise = new ImprovedNoise()
  const pixels = new Uint8Array(side * side * 4)
  for (let i = 0; i < side * side; i++) {
    const x = (i % side + .5) / side * 2 - 1
    const y = (Math.floor(i / side) + .5) / side * 2 - 1
    const r = Math.hypot(x, y)
    if (r >= 1) continue
    const edge = 1 - r
    const gas = noise.noise(4 * x, 4 * y, .7) + .52 * noise.noise(11 * x, 11 * y, 4.3) + .23 * noise.noise(25 * x, 25 * y, 1.5)
    // Stretch noise along the escaping jets rather than spacing them evenly.
    const scale = 2 / (r + .08)
    const jet = Math.max(0, .18 + noise.noise(x * scale, y * scale, 2.58) + .42 * gas)
    const heat = MathUtils.clamp(Math.exp(-56 * r * r) * (1.16 + .85 * gas) + 2.6 * jet * jet * edge ** 3, 0, 1)
    pixels[4 * i] = 255
    pixels[4 * i + 1] = 44 + 205 * heat
    pixels[4 * i + 2] = 6 + 167 * heat ** 2
    pixels[4 * i + 3] = 255 * Math.min(1, heat ** 1.35 + .014 * edge * edge)
  }
  const texture = new DataTexture(pixels, side, side)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

function chip() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  for (const [size, color] of [[23, '#eee6cb75'], [14, '#392c22e0'], [9, '#15161a']] as const) {
    c.fillStyle = color
    c.beginPath()
    for (let i = 0; i < 29; i++) {
      const a = i * Math.PI * 2 / 29
      const r = size * (1 + .26 * Math.sin(i * 50))
      c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r)
    }
    c.fill()
  }
  return new CanvasTexture(canvas)
}

function vapour() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  for (let i = 0; i < 42; i++) {
    const r = 7 + 17 * Math.cos(i * 3.4) ** 2
    const x = 64 + 19 * Math.sin(i * .22) + 13 * Math.cos(i * 2.4)
    const y = 99 - 1.85 * i + 5 * Math.sin(i * 2.4)
    const cloud = c.createRadialGradient(x, y, 0, x, y, r)
    cloud.addColorStop(0, '#ffffff56')
    cloud.addColorStop(1, '#ffffff00')
    c.fillStyle = cloud
    c.fillRect(0, 0, 128, 128)
  }
  return new CanvasTexture(canvas)
}

const forward = new Vector3(0, 0, 1)
const colors = { metal: new Color(0xffdd82), stone: new Color(0xb3a693), wood: new Color(0xc18d50) }
// Stone chips off widely, wood splinters round a small hole and metal only
// loses its paint.
const holes = {
  stone: { tint: new Color(1, 1, 1), size: 1 }, wood: { tint: new Color(.62, .38, .19), size: .6 },
  metal: { tint: new Color(.4, .44, .48), size: .45 },
}
const direct = new Color(0xffedd1).multiplyScalar(.52)
const vapourTint = new Color(0xc1c9cb)

export class Impacts {
  readonly group = new Group()
  readonly blast: Blast
  private explosions: Explosions
  private world: readonly Solid[]
  private sunlight: Point
  private probes: Data3DTexture | undefined
  private direct: Color
  private illumination = new Color()
  private marks: InstancedMesh
  private debris: InstancedMesh
  private pose = new Object3D()
  private direction = new Vector3()
  private nextMark = 0
  private nextSpark = 0
  private nextPuff = 0
  private pulses: Sprite[] = []
  private glow = radial('#ffffff', '#fff1d2d9', '#ffdb9700')
  // So bright that it needs a thin edge.
  private star = radial('#ffffff', '#ffffff30', '#ffffff00')
  private dust: { sprite: Sprite, birth: number }[] = []
  private fumes: { sprite: Sprite, start: Vector3, velocity: Vector3, birth: number, size: number }[] = []
  private sparks: { color: Color, velocity: Vector3, start: Vector3, birth: number }[] = []
  private cursor = 0

  constructor(world: readonly Solid[], sunlight: Point, explosion: Texture, probes?: Data3DTexture, warmth = new Color(1, 1, 1)) {
    this.world = world
    this.sunlight = sunlight
    this.probes = probes
    this.direct = direct.clone().multiply(warmth)
    this.blast = new Blast(world)
    this.explosions = new Explosions(explosion, world, sunlight, probes, warmth)
    this.group.add(this.blast, this.explosions)
    const mark = new PlaneGeometry(.18, .18)
    const stain = new MeshStandardMaterial({ map: chip(), roughness: 1, transparent: true, depthWrite: false })
    this.marks = new InstancedMesh(mark, stain, 64)
    this.debris = new InstancedMesh(new SphereGeometry(.016, 4, 3), new MeshStandardMaterial({ roughness: .88 }), 64)
    this.debris.setColorAt(0, colors.metal)
    this.marks.setColorAt(0, holes.stone.tint)
    this.marks.receiveShadow = this.debris.receiveShadow = true
    this.debris.instanceMatrix.setUsage(DynamicDrawUsage)
    this.group.add(this.marks, this.debris)
    for (let i = 0; i < this.debris.count; i++) {
      this.sparks.push({ color: colors.metal, velocity: new Vector3(), start: new Vector3(), birth: -1 })
    }

    const haze = radial('#ffffff', '#ffffff9f', '#ffffff00')
    const smoke = vapour()
    for (let i = 0; i < 4; i++) {
      const sprite = new Sprite(new SpriteMaterial({ map: smoke, depthWrite: false }))
      this.fumes.push({ sprite, start: new Vector3(), velocity: new Vector3(), birth: -1, size: 1 })
      this.group.add(sprite)
    }
    for (let i = 0; i < 8; i++) {
      const sprite = new Sprite(new SpriteMaterial({ map: haze, depthWrite: false }))
      this.group.add(sprite)
      this.dust.push({ sprite, birth: -1 })
    }
    this.addPulse()
    this.reset()
  }

  private addPulse() {
    const pulse = new Sprite(new SpriteMaterial({ map: this.glow, depthWrite: false, blending: AdditiveBlending }))
    this.pulses.push(pulse)
    this.group.add(pulse)
    return pulse
  }

  private lightAt(point: Point) {
    const light = ambientAt(this.probes, point, this.illumination)
    if (!trace(this.world, point, this.sunlight)) light.add(this.direct)
    return light
  }

  private stain({ point, normal, material }: Mark) {
    const { pose, marks } = this, { tint, size } = holes[material]
    const out = this.direction.copy(normal).normalize()
    pose.position.copy(point).addScaledVector(out, .012)
    pose.quaternion.setFromUnitVectors(forward, out)
    pose.rotateZ(2.4 * this.nextMark)
    pose.scale.setScalar(size)
    pose.updateMatrix()
    marks.setMatrixAt(this.nextMark, pose.matrix)
    marks.setColorAt(this.nextMark, tint)
    this.nextMark = (this.nextMark + 1) % marks.instanceMatrix.count
    marks.count = Math.min(marks.count + 1, marks.instanceMatrix.count)
  }

  private scatter(point: Point, color: Color, count: number, time: number, normal?: Point) {
    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.nextSpark++ % this.sparks.length]!
      p.color = color
      const angle = i * 2.4 + this.nextSpark
      p.start.copy(point)
      p.velocity.set(2.4 * Math.sin(angle), .65 + 1.8 * Math.sin(i * 5), 2.4 * Math.cos(angle))
      if (normal) p.velocity.addScaledVector(normal, 2)
      p.birth = time
    }
  }

  add(shot: Shot, time: number, fragments: number, port: Vector3, muzzle: Vector3) {
    for (const mark of shot.marks) this.stain(mark)
    if (shot.marks.length) {
      this.marks.visible = true
      this.marks.instanceMatrix.needsUpdate = this.marks.instanceColor!.needsUpdate = true
      this.marks.computeBoundingSphere()
    }
    if (!fragments) return

    const smoke = this.fumes[this.cursor % this.fumes.length]!
    smoke.birth = time
    smoke.size = firearms[shot.weapon].slot === 'secondary' ? .7 : 1
    smoke.start.copy(muzzle)
    // Vent to the side of the bore so a burst doesn't wash out the sight.
    const bore = this.direction.subVectors(muzzle, port).normalize()
    const side = .88 + .06 * Math.sin(this.cursor * 2.4)
    smoke.velocity.copy(bore).multiplyScalar(smoke.size * .92)
    smoke.velocity.x -= bore.z * side
    smoke.velocity.y += .41
    smoke.velocity.z += bore.x * side

    // Dust and splinters fly off on both sides of what it went through.
    for (const { point, normal, material } of shot.marks) {
      const color = colors[material]
      if (material !== 'metal') {
        const puff = this.dust[this.nextPuff++ % this.dust.length]!
        puff.birth = time
        puff.sprite.position.copy(point).addScaledVector(normal, .08)
        puff.sprite.material.color.copy(color).multiply(this.lightAt(puff.sprite.position))
      }
      this.scatter(point, color, fragments, time, normal)
    }
    for (const { point } of shot.wounds) this.scatter(point, colors.metal, fragments, time)
    this.cursor++
  }

  update(time: number, bursts: readonly (Grenade | Detonation)[], reduced: boolean, camera: Camera, pixel: number) {
    const eye = camera.position
    this.blast.update(time, bursts, reduced)
    if (!reduced) this.explosions.update(time, bursts, camera, pixel)
    this.explosions.visible = !reduced

    let index = 0
    for (const item of bursts) {
      if (item.burst === undefined || item.kind === 'smoke') continue
      const age = Math.max(0, time - item.burst)
      const pulse = this.pulses[index++] ?? this.addPulse()
      const blast = item.kind !== 'flash'
      const scale = item.kind === 'detonated' ? 2.2 : 1
      pulse.visible = true
      pulse.position.copy(item.position)
      pulse.material.map = blast || reduced ? this.glow : this.star
      if (blast) pulse.material.color.setHex(0xff8537)
      else pulse.material.color.setRGB(.9, .97, 1).multiplyScalar(reduced ? 1 : 9)
      // Around the gas of a blast there is only its first glare.
      pulse.material.opacity = reduced ? .36 * Math.exp(-age * (blast ? 8 : 15)) : blast ? .8 * Math.exp(-age * 24) : Math.exp(-age * 15)
      pulse.scale.setScalar((blast ? 6 : 3) * scale * (reduced ? .6 : .38 + MathUtils.smoothstep(age, 0, .26)))
    }
    for (; index < this.pulses.length; index++) this.pulses[index]!.visible = false

    for (const { sprite, start, velocity, birth, size } of this.fumes) {
      const age = time - birth
      sprite.visible = !reduced && age > 0 && age < .39
      if (!sprite.visible) continue
      sprite.position.copy(start).addScaledVector(velocity, age)
      sprite.material.color.copy(vapourTint).multiply(this.lightAt(sprite.position))
      sprite.scale.setScalar(size * (.065 + age * 1.05))
      sprite.material.rotation = .68 * Math.sin(birth * 13) + age * 1.3
      // Walking through a puff must not turn it into a screen-sized overlay.
      const clear = MathUtils.smoothstep(sprite.position.distanceTo(eye), .24, .65)
      sprite.material.opacity = .32 * clear * MathUtils.smoothstep(age, 0, .055) * (1 - MathUtils.smoothstep(age, .055, .39))
    }
    for (const { sprite, birth } of this.dust) {
      const age = Math.max(0, time - birth)
      sprite.visible = !reduced && age < .38
      sprite.scale.setScalar(.18 + age * 2.6)
      sprite.material.opacity = .58 * (1 - MathUtils.smoothstep(age, 0, .38))
    }
    const { debris, pose } = this
    debris.count = 0
    for (const p of this.sparks) {
      const t = Math.max(0, time - p.birth)
      if (reduced || t >= .24) continue
      pose.position.copy(p.start).addScaledVector(p.velocity, t)
      pose.position.y -= 6 * t * t
      this.direction.copy(p.velocity)
      this.direction.y -= 12 * t
      pose.quaternion.setFromUnitVectors(forward, this.direction.normalize())
      const size = 1 - t / .24
      if (p.color === colors.metal) pose.scale.set(size * .65, size * .65, size * 3.4)
      else if (p.color === colors.wood) pose.scale.set(size * .74, size, size * 2.3)
      else pose.scale.setScalar(size * 1.35)
      pose.updateMatrix()
      debris.setColorAt(debris.count, p.color)
      debris.setMatrixAt(debris.count++, pose.matrix)
    }
    debris.visible = debris.count > 0
    if (debris.visible) {
      debris.instanceMatrix.needsUpdate = true
      debris.instanceColor!.needsUpdate = true
      debris.computeBoundingSphere()
    }
  }

  prime() {
    this.explosions.prime()
  }

  // Whether there is gas in front of anything.
  get veiled() { return this.explosions.visible && this.explosions.active }

  tremor(time: number, at: Point) {
    return this.explosions.tremor(time, at)
  }

  reset() {
    this.blast.reset()
    this.explosions.reset()
    this.cursor = this.nextMark = this.nextSpark = this.nextPuff = 0
    this.marks.count = this.debris.count = 0
    this.marks.visible = this.debris.visible = false
    for (const puff of this.fumes) puff.birth = -1
    for (const puff of this.dust) puff.birth = -1
    for (const spark of this.sparks) spark.birth = -1
  }
}
