import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry,
  InstancedMesh, Matrix4, MeshLambertMaterial, Object3D, Vector3,
} from 'three'

export const box = new BoxGeometry()
export const rock = new IcosahedronGeometry(1)
export const drum = new CylinderGeometry(1, 1, 1, 12)
export const cone = new CylinderGeometry(0, 1, 1, 8)
export const taper = new CylinderGeometry(0.76, 1, 1, 10)
const up = new Vector3(0, 1, 0)
const paint = new MeshLambertMaterial()

type XYZ = [number, number, number]

// Author props in local coordinates, then batch all copies of each primitive
// into one draw call. The same small palette of shapes builds the kart and coast.
export class Shapes {
  private origin = new Object3D()
  private part = new Object3D()
  private batches = new Map<BufferGeometry, { matrix: Matrix4; color: number }[]>()

  place(x: number, y: number, z: number, yaw = 0, scale = 1, pitch = 0) {
    this.origin.position.set(x, y, z)
    this.origin.rotation.set(pitch, yaw, 0, 'YXZ')
    this.origin.scale.setScalar(scale)
    this.origin.updateMatrix()
  }

  private add(shape: BufferGeometry, color: number) {
    this.part.updateMatrix()
    const matrix = new Matrix4().multiplyMatrices(this.origin.matrix, this.part.matrix)
    const batch = this.batches.get(shape)

    if (batch) batch.push({ matrix, color })
    else this.batches.set(shape, [{ matrix, color }])
  }

  draw(
    shape: BufferGeometry, color: number, x: number, y: number, z: number,
    w: number, h: number, d: number, pitch = 0, yaw = 0, roll = 0,
  ) {
    this.part.position.set(x, y, z)
    this.part.rotation.set(pitch, yaw, roll, 'YXZ')
    this.part.scale.set(w, h, d)
    this.add(shape, color)
  }

  beam(color: number, from: XYZ, to: XYZ, width: number) {
    const start = new Vector3(...from)
    const end = new Vector3(...to)
    const direction = end.clone().sub(start)

    this.part.position.lerpVectors(start, end, 0.5)
    this.part.scale.set(width, direction.length(), width)
    this.part.quaternion.setFromUnitVectors(up, direction.normalize())
    this.add(box, color)
  }

  build(castShadow = false) {
    const group = new Group()
    const tint = new Color()

    for (const [shape, batch] of this.batches) {
      const mesh = new InstancedMesh(shape, paint, batch.length)
      mesh.castShadow = castShadow

      batch.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, tint.setHex(color))
      })

      group.add(mesh)
    }

    return group
  }
}
