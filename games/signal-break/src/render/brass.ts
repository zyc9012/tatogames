import {
  DynamicDrawUsage, InstancedMesh, LatheGeometry, MathUtils, MeshStandardMaterial, Object3D, Vector2, Vector3,
} from 'three'
import type { Point, Solid } from '../maps/geometry.ts'
import { depthOf } from '../simulation/broadphase.ts'
import { fly, type Bounce } from '../simulation/flight.ts'
import type { Round } from '../simulation/round.ts'

const up = new Vector3(0, 1, 0)

interface Casing {
  position: Vector3
  previous: Vector3
  velocity: Vector3
  birth: number
  life: number
  length: number
  spin: number
  rest?: Point
}

export class Brass {
  readonly mesh: InstancedMesh
  private cases: Casing[] = []
  private strikes: (Bounce & { position: Point })[] = []
  private pose = new Object3D()
  private normal = new Vector3()

  constructor() {
    // Millimetres along the casing, from the extractor rim to the open neck.
    const profile = [[0, -19], [5, -19], [5, -17], [4, -16], [5, -15], [4.5, 12], [3.4, 15], [3.4, 19], [2.7, 19], [2.7, 14]]
    const shell = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y).multiplyScalar(.001)), 8)
    const brass = new MeshStandardMaterial({ color: 0xe0ad4c, metalness: .68, roughness: .32 })
    // Four seconds of ejections from the fastest weapon.
    this.mesh = new InstancedMesh(shell, brass, 45)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.receiveShadow = true
    this.reset()
  }

  reset() {
    this.cases.length = this.strikes.length = this.mesh.count = 0
    this.mesh.visible = false
  }

  eject(game: Round, position: Vector3, life: number) {
    const small = game.inventory.active?.spec.slot === 'secondary'
    const spin = game.shots * 2.4
    const velocity = new Vector3(1.55 + .35 * Math.cos(spin), 1.4 + .32 * Math.sin(spin), .58 + .25 * Math.sin(spin * 3))
    velocity.applyAxisAngle(up, -game.yaw).add(game.player.velocity)
    if (this.cases.length === this.mesh.instanceMatrix.count) this.cases.shift()
    this.cases.push({ position, previous: position.clone(), velocity, birth: game.time, life, length: small ? .55 : 1, spin })
  }

  step(world: readonly Solid[], time: number) {
    this.strikes.length = 0
    for (let i = this.cases.length - 1; i >= 0; i--) {
      const c = this.cases[i]!
      if (time - c.birth >= c.life || c.position.y < depthOf(world)) {
        this.cases.splice(i, 1)
        continue
      }
      c.previous.copy(c.position)
      if (c.rest) continue
      const { impact, rest } = fly(world, c.position, c.velocity, .005, .51, .66)
      if (rest) c.rest = rest
      if (impact) this.strikes.push({ ...impact, position: c.position })
    }
    return this.strikes
  }

  draw(time: number, blend: number, reduced: boolean) {
    const { mesh, pose } = this
    mesh.count = reduced ? 0 : this.cases.length
    mesh.visible = mesh.count > 0
    if (!mesh.visible) return
    for (const [i, c] of this.cases.entries()) {
      const age = Math.max(0, time - c.birth)
      pose.position.lerpVectors(c.previous, c.position, blend)
      if (c.rest) {
        pose.quaternion.setFromUnitVectors(up, this.normal.copy(c.rest).normalize())
        pose.rotateY(c.spin).rotateZ(Math.PI / 2)
      } else pose.rotation.set(age * 41, age * 62, c.spin - age * 49)
      pose.scale.set(1, c.length, 1).multiplyScalar(1 - MathUtils.smoothstep(age, c.life - .35, c.life))
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }
}
