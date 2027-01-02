import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Group, LinearFilter, MathUtils, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Vector3,
} from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { footprint, topAt, type Point, type Solid } from '../maps/geometry.ts'
import { trace } from '../simulation/collision.ts'
import type { Detonation } from '../simulation/device.ts'
import type { Grenade } from '../simulation/grenades.ts'

const side = 96
const down = new Vector3(0, -1, 0)
const up = new Vector3(0, 1, 0)
const forward = new Vector3(0, 0, 1)

// Six cube faces need only the closed gameplay solids, not every bolt in
// the level. This layer is invisible to the main, reflection and sun cameras.
function cover(world: readonly Solid[]) {
  const positions: number[] = []
  const indices: number[] = []
  for (const solid of world) {
    const start = positions.length / 3
    const corners = footprint(solid)
    corners.forEach(([x, z], i) => {
      positions.push(x, solid.bottom, z, x, topAt(solid, x, z), z)
      const a = start + 2 * i
      const b = start + 2 * ((i + 1) % corners.length)
      indices.push(a, b, a + 1, b, b + 1, a + 1)
      if (i >= 2) indices.push(start, a, a - 2, start + 1, a - 1, a + 1)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
  mesh.layers.set(1)
  mesh.castShadow = true
  return mesh
}

function sootPattern() {
  const noise = new ImprovedNoise()
  const alpha = new Uint8Array(side * side)
  for (let i = 0; i < alpha.length; i++) {
    const x = (i % side + .5) / side - .5
    const y = (Math.floor(i / side) + .5) / side - .5
    const r = Math.hypot(x, y)
    const grit = noise.noise(x * 15, y * 15, 2.7) + .6 * noise.noise(x * 64, y * 64, .3)
    const streak = noise.noise(3 * x / (r + .02), 3 * y / (r + .02), .9)
    const soot = 1 - MathUtils.smoothstep(r, .04, Math.min(.5, .41 + .16 * streak))
    alpha[i] = Math.min(255, soot * (213 + 88 * grit))
  }
  return alpha
}

const soot = sootPattern()

// Candela of the first flash and of the fire after it, and how many metres they light.
const glare = {
  he: { flash: 34, fire: 17, reach: 5 }, flash: { flash: 110, fire: 0, reach: 9 }, smoke: { flash: 0, fire: 0, reach: 1 },
  detonated: { flash: 136, fire: 68, reach: 11 },
}

// Share one light between grenades and the round-ending blast. Keep it in the
// scene with zero power between bursts to avoid recompiling surface shaders.
export class Blast extends Group {
  readonly light = new PointLight(0xffa143, 0, 5)
  private pixels = new Uint8Array(side * side * 4)
  private map = new DataTexture(this.pixels, side, side)
  readonly scorch = new Mesh(new PlaneGeometry(), new MeshStandardMaterial({
    map: this.map, roughness: 1, transparent: true, depthWrite: false,
  }))
  private world: readonly Solid[]
  private source: Grenade | Detonation | undefined
  private charred = true
  private burnt = 0

  constructor(world: readonly Solid[]) {
    super()
    this.world = world
    this.map.minFilter = this.map.magFilter = LinearFilter
    this.scorch.receiveShadow = true
    this.scorch.visible = false
    this.light.castShadow = true
    const shadow = this.light.shadow
    shadow.autoUpdate = false
    shadow.mapSize.setScalar(256)
    shadow.camera.near = .04
    shadow.camera.layers.set(1)
    shadow.bias = -.00022
    shadow.normalBias = .018
    this.add(this.light, this.scorch, cover(world))
  }

  private burn(origin: Point, time: number) {
    const { scorch, pixels } = this
    const floor = trace(this.world, origin, down, 0, 1.5)
    if (!floor) return
    const normal = new Vector3().copy(floor.normal).normalize()
    const width = 2.4 - .65 * floor.distance
    scorch.position.copy(origin).addScaledVector(down, floor.distance).addScaledVector(normal, .007)
    scorch.quaternion.setFromUnitVectors(forward, normal)
    scorch.scale.setScalar(width)
    scorch.updateMatrix()

    // Clip soot to the struck plane, including sloped paving. The second
    // ray prevents the same plane on the far side of a door from burning.
    const local = this.world.filter(s => s.x0 < origin.x + width && s.x1 > origin.x - width &&
      s.z0 < origin.z + width && s.z1 > origin.z - width && s.bottom <= origin.y + width)
    const point = new Vector3()
    const ray = new Vector3()
    pixels.fill(0)
    for (let i = 0; i < soot.length; i++) {
      if (!soot[i]) continue
      const x = (i % side + .5) / side - .5
      const y = (Math.floor(i / side) + .5) / side - .5
      point.set(x, y, 0).applyMatrix4(scorch.matrix)
      if (!trace(local, point, down, 0, .02) || trace(local, origin, ray.subVectors(point, origin), 0, 1)) continue

      pixels[4 * i] = 17
      pixels[4 * i + 1] = 11
      pixels[4 * i + 2] = 8
      pixels[4 * i + 3] = soot[i]!
    }
    this.map.needsUpdate = true
    this.burnt = time
    scorch.visible = true
  }

  update(time: number, items: readonly (Grenade | Detonation)[], reduced: boolean) {
    // The latest explosion owns the shared light and animated plume.
    let item: Grenade | Detonation | undefined
    for (const burst of items) {
      if (burst.kind === 'smoke') continue
      if (burst.burst !== undefined && burst.burst > (item?.burst ?? -Infinity)) item = burst
    }
    const { light, scorch } = this
    light.intensity = 0
    const changed = this.source !== item
    if (item?.burst !== undefined && !reduced) {
      const { flash, fire, reach } = glare[item.kind]
      if (changed) {
        this.source = item
        light.distance = reach
        light.color.setHex(fire ? 0xffa143 : 0xe4efff)
        const ceiling = trace(this.world, item.position, up, 0, .6)
        light.position.copy(item.position).addScaledVector(up, ceiling ? Math.max(0, ceiling.distance - .05) : .55)
        this.charred = !fire
      } else if (!this.charred) {
        // One frame later than the light, whose shadow takes as long. Soot only shows gradually.
        this.charred = true
        this.burn(item.position, item.burst)
      }
      const age = Math.max(0, time - item.burst)
      light.intensity = (flash * Math.exp(-age * 34) + fire * Math.exp(-age * 9)) * (1 - MathUtils.smoothstep(age, .16, .32))
    }
    // The source is stationary throughout the flash. Render its six
    // shadow faces once, never on ordinary frames or while the fuse runs.
    light.shadow.needsUpdate = light.intensity > 0 && (changed || !light.shadow.map)
    if (!light.intensity && light.shadow.map) this.release()

    if (scorch.visible) {
      const age = time - this.burnt
      scorch.material.opacity = MathUtils.smoothstep(age, 0, .13) * (1 - MathUtils.smoothstep(age, 8, 12))
      scorch.visible = age < 12 && !reduced
    }
    return item
  }

  release() {
    this.light.shadow.map?.dispose()
    this.light.shadow.map = null
  }

  reset() {
    this.source = undefined
    this.charred = true
    this.scorch.visible = false
    this.light.intensity = 0
    this.light.shadow.needsUpdate = false
    this.release()
  }
}
