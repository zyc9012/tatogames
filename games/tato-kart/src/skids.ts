import { DynamicDrawUsage, Float32BufferAttribute, Mesh, MeshBasicMaterial, BufferGeometry } from 'three'

import { asphalt, beside, frameAt, locate } from './course.ts'
import { rearWheel } from './kart.ts'
import { step, type Race } from './race.ts'

const lifetime = 6
const capacity = Math.ceil(lifetime / step)
const halfTread = rearWheel.width * 0.4
const edges = [-rearWheel.x, rearWheel.x].flatMap(x => [x - halfTread, x + halfTread])

export class SkidMarks {
  readonly mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
    color: 0x0d1020, vertexColors: true, transparent: true, depthWrite: false,
  }))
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
  }

  follow(race: Race) {
    this.count = this.cursor = 0
    this.mesh.visible = false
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
      const p = beside(road.frame, Math.max(-asphalt, Math.min(asphalt, road.offset)))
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

  update(now: number) {
    let visible = false
    for (let i = 0; i < this.count; i++) {
      const fade = Math.max(0, Math.min(1, (this.times[i]! + lifetime - now) / 2))
      const opacity = this.strength[i]! * fade
      for (let j = 0; j < 8; j++) this.colors.setW(i * 8 + j, opacity)
      if (opacity) visible = true
    }

    this.mesh.visible = visible
    if (visible) {
      this.colors.needsUpdate = true
      this.mesh.geometry.setDrawRange(0, this.count * 12)
    } else this.count = this.cursor = 0
  }
}
