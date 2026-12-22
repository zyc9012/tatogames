import {
  BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3,
} from 'three'

import { barrier, beside, frameAt, locate } from './course.ts'
import { rearWheel } from './kart.ts'
import { step, type Race } from './race.ts'

const lifetime = 6
const capacity = Math.ceil(lifetime / step)
const halfTread = rearWheel.width * 0.4
const edges = [-rearWheel.x, rearWheel.x].flatMap(x => [x - halfTread, x + halfTread])
const sparkLife = 0.125
const sparkTicks = Math.ceil(sparkLife / step)
const sparkVertices = sparkTicks * 2 * 6
const white = new Color(0xffffff)

export class SkidMarks {
  readonly mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
    color: 0x0d1020, vertexColors: true, transparent: true, depthWrite: false,
  }))
  readonly sparks = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide,
  }))
  private points = new Float32BufferAttribute(sparkVertices * 3, 3).setUsage(DynamicDrawUsage)
  private tints = new Float32BufferAttribute(sparkVertices * 4, 4).setUsage(DynamicDrawUsage)
  private positions = new Float32BufferAttribute(capacity * 8 * 3, 3).setUsage(DynamicDrawUsage)
  private colors = new Float32BufferAttribute(new Float32Array(capacity * 8 * 4).fill(1), 4).setUsage(DynamicDrawUsage)
  private times = new Float64Array(capacity)
  private strength = new Float32Array(capacity)
  private cursor = 0
  private count = 0

  constructor() {
    // One ring slot holds two quads: four tread edges before and after a tick.
    const indices = []
    for (let i = 0; i < capacity; i++) {
      for (const j of [i * 8, i * 8 + 2]) indices.push(j, j + 1, j + 4, j + 1, j + 5, j + 4)
    }

    this.mesh.geometry.setIndex(indices)
    this.mesh.geometry.setAttribute('position', this.positions)
    this.mesh.geometry.setAttribute('color', this.colors)
    this.mesh.frustumCulled = false
    this.mesh.visible = false

    this.sparks.geometry.setAttribute('position', this.points)
    this.sparks.geometry.setAttribute('color', this.tints)
    this.sparks.material.forceSinglePass = true
    this.sparks.frustumCulled = false
    this.sparks.visible = false
  }

  follow(race: Race) {
    this.count = this.cursor = 0
    this.mesh.visible = this.sparks.visible = false
    race.onSkid = state => this.stamp(state)
  }

  private stamp({ distance, offset, facing, time, slide }: Race) {
    const origin = beside(frameAt(distance), offset)
    const sin = Math.sin(facing)
    const cos = Math.cos(facing)
    const last = (this.cursor + capacity - 1) % capacity
    const connected = this.count > 0 && time - this.times[last]! < step * 1.5
    const start = this.cursor * 8

    // Project each edge onto the asphalt independently on hills and bends.
    for (let i = 0; i < edges.length; i++) {
      const x = origin.x + edges[i]! * cos - rearWheel.z * sin
      const z = origin.z + edges[i]! * sin + rearWheel.z * cos
      const road = locate(x, z, distance)
      const p = beside(road.frame, Math.max(-barrier, Math.min(barrier, road.offset)))
      const end = start + 4 + i
      this.positions.setXYZ(end, p.x, p.y + 0.035, p.z)
      this.positions.copyAt(start + i, this.positions, connected ? last * 8 + 4 + i : end)
    }

    this.positions.needsUpdate = true
    this.times[this.cursor] = time
    this.strength[this.cursor] = Math.min(0.74, Math.abs(slide) * 2.8)
    this.cursor = (this.cursor + 1) % capacity
    this.count = Math.min(capacity, this.count + 1)
  }

  private spray(now: number, color: number) {
    const tint = new Color(color)
    const across = new Vector3()
    const start = new Vector3()
    const end = new Vector3()
    const tip = new Vector3()
    let vertex = 0

    const draw = (p: Vector3, c: Color, alpha: number) => {
      this.points.setXYZ(vertex, p.x, p.y, p.z)
      this.tints.setXYZW(vertex, c.r, c.g, c.b, alpha)
      vertex++
    }

    // Emit from past contact points in world space, not from the moving kart.
    // Use the birth tick for variation so pausing and resizing freeze the spray.
    for (let age = 0; age < Math.min(this.count, sparkTicks); age++) {
      const index = (this.cursor + capacity - age - 1) % capacity
      const birth = this.times[index]!
      const t = (now - birth) / sparkLife
      if (t >= 1) break

      const base = index * 8
      across.fromBufferAttribute(this.positions, base + 7)
      across.sub(start.fromBufferAttribute(this.positions, base + 4)).normalize()
      for (const side of [-1, 1]) {
        const edge = side < 0 ? base : base + 3
        start.fromBufferAttribute(this.positions, edge)
        end.fromBufferAttribute(this.positions, edge + 4)
        const power = this.strength[index]! * Math.min(1, start.distanceTo(end) * 4.5) * 1.35
        if (power < 0.05) continue

        const phase = birth * 123 + side * 2.3 + 1.7 * Math.sin(birth * 22 + side)
        const flicker = 0.5 + 0.5 * Math.sin(phase)
        const spread = power * (0.12 + 0.56 * flicker ** 3) * (0.5 + 3 * t) * (1 - t)
        const alpha = power * (1 - t ** 3)
        tip.copy(start).lerp(end, 0.35).addScaledVector(across, side * spread)
        tip.y += 0.65 * spread
        draw(start, white, alpha)
        draw(end, white, alpha)
        draw(tip, tint, alpha * 0.8)

        if (flicker > 0.82) {
          tip.addScaledVector(across, side * (0.07 + 0.4 * t))
          tip.y += 0.08 + 0.3 * t
          draw(tip, white, alpha)
          tip.y += 0.06 * power
          draw(tip, tint, alpha)
          tip.addScaledVector(across, side * 0.24 * power)
          tip.y += 0.14 * power
          draw(tip, tint, 0)
        }
      }
    }

    this.sparks.visible = vertex > 0
    this.sparks.geometry.setDrawRange(0, vertex)
    if (vertex) this.points.needsUpdate = this.tints.needsUpdate = true
  }

  update(now: number, sparkColor?: number) {
    let visible = false
    for (let i = 0; i < this.count; i++) {
      const fade = Math.max(0, Math.min(1, (this.times[i]! + lifetime - now) / 2))
      const opacity = this.strength[i]! * fade
      for (let j = 0; j < 8; j++) this.colors.setW(i * 8 + j, opacity)
      if (opacity) visible = true
    }

    this.mesh.visible = visible
    this.sparks.visible = false
    if (visible) {
      this.colors.needsUpdate = true
      this.mesh.geometry.setDrawRange(0, this.count * 12)
      if (sparkColor !== undefined) this.spray(now, sparkColor)
    } else this.count = this.cursor = 0
  }
}
