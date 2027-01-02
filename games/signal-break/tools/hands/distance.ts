import { Box3, Mesh, Triangle, Vector3, type BufferAttribute, type BufferGeometry, type Object3D } from 'three'

// Millimetres between two samples, and how far from the surface they reach.
const step = 1.5
const reach = 15

export type Distance = (x: number, y: number, z: number) => number

// How far a point is from some meshes, in millimetres and negative inside. It
// is measured once on a grid, so that a solver can ask millions of times.
export function distanceTo(parts: readonly Object3D[]): Distance {
  const triangles: Triangle[] = []
  for (const part of parts) part.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return
    const { index, attributes } = mesh.geometry as BufferGeometry, position = attributes.position as BufferAttribute
    if (!index) throw new Error(`${mesh.name} has no index`)
    const corner = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i)).applyMatrix4(mesh.matrixWorld)
      .multiplyScalar(1000)
    for (let i = 0; i < index.count; i += 3) {
      const triangle = new Triangle(corner(i), corner(i + 1), corner(i + 2))
      if (triangle.getArea() > 1e-3) triangles.push(triangle)
    }
  })
  const box = new Box3()
  for (const { a, b, c } of triangles) box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
  box.expandByScalar(reach + 3)
  const size = box.getSize(new Vector3()).divideScalar(step).ceil().addScalar(1).toArray() as [number, number, number]
  const [w, h, d] = size, at = (x: number, y: number, z: number) => (z * h + y) * w + x
  const distance = new Float32Array(w * h * d).fill(reach), point = new Vector3(), nearest = new Vector3()
  for (const triangle of triangles) {
    const around = new Box3().setFromPoints([triangle.a, triangle.b, triangle.c]).expandByScalar(reach)
    const low = around.min.sub(box.min).divideScalar(step).floor().max(new Vector3())
    const high = around.max.sub(box.min).divideScalar(step).ceil().min(new Vector3(w - 1, h - 1, d - 1))
    for (let z = low.z; z <= high.z; z++) for (let y = low.y; y <= high.y; y++) for (let x = low.x; x <= high.x; x++) {
      point.set(x, y, z).multiplyScalar(step).add(box.min)
      const k = at(x, y, z)
      distance[k] = Math.min(distance[k]!, triangle.closestPointToPoint(point, nearest).distanceTo(point))
    }
  }

  // Models consist of several shells. Inside is where lines along at least two
  // of the three axes have entered more often than left.
  const votes = new Uint8Array(distance.length)
  for (const axis of [0, 1, 2] as const) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, lines = new Map<number, [at: number, way: number][]>()
    for (const { a, b, c } of triangles) {
      const corners = [a, b, c].map(p => p.clone().sub(box.min).divideScalar(step).toArray())
      // A little beside the samples, or a line could meet an edge.
      const us = corners.map(p => p[u]! - .0137) as [number, number, number]
      const vs = corners.map(p => p[v]! - .0071) as [number, number, number]
      const area = (us[1] - us[0]) * (vs[2] - vs[0]) - (us[2] - us[0]) * (vs[1] - vs[0])
      if (Math.abs(area) < 1e-9) continue
      const [left, right, bottom, top] = [Math.ceil(Math.min(...us)), Math.max(...us), Math.ceil(Math.min(...vs)), Math.max(...vs)]
      for (let i = left; i <= right; i++) for (let j = bottom; j <= top; j++) {
        const s = ((i - us[0]) * (vs[2] - vs[0]) - (us[2] - us[0]) * (j - vs[0])) / area
        const t = ((us[1] - us[0]) * (j - vs[0]) - (i - us[0]) * (vs[1] - vs[0])) / area
        if (s < 0 || t < 0 || s + t > 1) continue
        const from = corners[0]![axis]!, key = i * 4096 + j
        if (!lines.has(key)) lines.set(key, [])
        lines.get(key)!.push([from + s * (corners[1]![axis]! - from) + t * (corners[2]![axis]! - from), Math.sign(area)])
      }
    }
    for (const [key, crossings] of lines) {
      const i = Math.floor(key / 4096), j = key % 4096
      if (i >= size[u]! || j >= size[v]!) continue
      for (let k = 0; k < size[axis]; k++) {
        if (!crossings.reduce((sum, [at, way]) => at > k ? sum + way : sum, 0)) continue
        const sample = [0, 0, 0]
        sample[axis] = k
        sample[u] = i
        sample[v] = j
        votes[at(...sample as [number, number, number])]!++
      }
    }
  }
  for (let i = 0; i < distance.length; i++) if (votes[i]! >= 2) distance[i]! *= -1

  return (x, y, z) => {
    x = (x - box.min.x) / step
    y = (y - box.min.y) / step
    z = (z - box.min.z) / step
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
    if (i < 0 || j < 0 || k < 0 || i >= w - 1 || j >= h - 1 || k >= d - 1) return reach
    const first = at(i, j, k), a = x - i, b = y - j, c = z - k
    const along = (o: number) => distance[o]! + (distance[o + 1]! - distance[o]!) * a
    const across = (o: number) => along(o) + (along(o + w) - along(o)) * b
    return across(first) + (across(first + w * h) - across(first)) * c
  }
}
