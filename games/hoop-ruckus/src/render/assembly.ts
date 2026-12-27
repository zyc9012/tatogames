import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, Object3D } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

import { Surface } from './surface.ts'

interface Placement {
  x?: number; y?: number; z?: number
  // Radians, applied in yaw, pitch, roll order.
  pitch?: number; yaw?: number; roll?: number
  w?: number; h?: number; d?: number
}

const slot = new Object3D()

// Props reuse the same few shapes, so the corners their faces share are only looked for once.
const shapes = new WeakMap<BufferGeometry, BufferGeometry>()

function welded(source: BufferGeometry) {
  const known = shapes.get(source)
  if (known) return known
  const bare = new BufferGeometry()
  for (const name of ['position', 'normal']) bare.setAttribute(name, source.getAttribute(name))
  if (source.index) bare.setIndex(source.index)
  const shape = mergeVertices(bare)
  shapes.set(source, shape)
  return shape
}

// Bakes many colored props into a single mesh, so a whole pool deck costs one draw call.
export class Assembly {
  private parts: BufferGeometry[] = []
  private origin = new Matrix4()

  // Later parts are placed relative to this spot.
  at(x = 0, y = 0, z = 0, yaw = 0, scale = 1) {
    slot.position.set(x, y, z)
    slot.rotation.set(0, yaw, 0, 'YXZ')
    slot.scale.setScalar(scale)
    slot.updateMatrix()
    this.origin.copy(slot.matrix)
    return this
  }

  add(source: BufferGeometry, color: number, { x = 0, y = 0, z = 0, pitch = 0, yaw = 0, roll = 0, w = 1, h = 1, d = 1 }: Placement = {}) {
    slot.position.set(x, y, z)
    slot.rotation.set(pitch, yaw, roll, 'YXZ')
    slot.scale.set(w, h, d)
    slot.updateMatrix()

    const part = welded(source).clone()
    part.applyMatrix4(slot.matrix).applyMatrix4(this.origin)

    const { count } = part.getAttribute('position')
    const colors = new Float32Array(count * 3)
    const tint = new Color(color)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    part.setAttribute('color', new BufferAttribute(colors, 3))
    this.parts.push(part)
    return this
  }

  build(roughness = 0.75, shadows = true) {
    const mesh = new Mesh(mergeGeometries(this.parts), new Surface({ vertexColors: true, roughness }))
    for (const part of this.parts.splice(0)) part.dispose()
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    return mesh
  }
}
