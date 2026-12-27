import {
  BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Matrix4, SphereGeometry, Uint16BufferAttribute, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Two bone indices and the second bone's share of a vertex.
export type Bind = (x: number, y: number, z: number) => readonly [number, number, number]

// One horizontal cross-section. `square` runs from 2 for an ellipse towards a rounded box.
export interface Ring { y: number; rx: number; rz?: number; x?: number; z?: number; square?: number }

export const rigid = (bone: number): Bind => () => [bone, bone, 0]

// Passes a limb from one bone to the next between two heights.
export function hinge(upper: number, lower: number, top: number, bottom: number): Bind {
  return (_x, y) => {
    const t = Math.min(1, Math.max(0, (top - y) / (top - bottom)))
    return [upper, lower, t * t * (3 - 2 * t)]
  }
}

// Catmull–Rom through evenly spaced values, for smooth profiles from a few numbers.
function spline(values: readonly number[], at: number) {
  const i = Math.min(values.length - 2, Math.floor(at))
  const t = at - i
  const b = values[i]!
  const c = values[i + 1]!
  const a = values[i - 1] ?? 2 * b - c
  const d = values[i + 2] ?? 2 * c - b
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

// The triangles of a lighter version of a shape, made of some of the same points.
const lighter = new WeakMap<BufferGeometry, number[]>()

// Joins a grid of points with triangles, leaving out lines of it when `every` is more than 1.
// A ball's rows run the other way, from top to bottom, and close to a point at both ends.
function join(rows: number, columns: number, every = 1, ball = false) {
  const lines = (count: number) => Array.from({ length: Math.ceil(count / every) + 1 }, (_, i) => Math.min(count, i * every))
  const down = lines(rows)
  const across = lines(columns)
  const index: number[] = []
  for (let i = 1; i < down.length; i++) {
    for (let j = 1; j < across.length; j++) {
      const [top, bottom] = [down[i - 1]! * (columns + 1), down[i]! * (columns + 1)]
      const [left, right] = [across[j - 1]!, across[j]!]
      if (!ball) {
        index.push(top + left, top + right, bottom + left, top + right, bottom + right, bottom + left)
        continue
      }
      // The points left over at the poles belong to no triangle, so they face nowhere.
      if (i > 1) index.push(top + right, top + left, bottom + right)
      if (i < down.length - 1) index.push(top + left, bottom + left, bottom + right)
    }
  }
  return index
}

// Builds a closed skin from a grid of points whose first and last columns coincide.
function skin(rows: number, columns: number, point: (row: number, column: number) => Vector3) {
  const position: number[] = []
  const uv: number[] = []
  const stride = columns + 1

  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      position.push(...point(i, j))
      uv.push(j / columns, i / rows)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(join(rows, columns))
  geometry.computeVertexNormals()
  lighter.set(geometry, join(rows, columns, 2))

  // Share normals across the seam, and around any ring that closes to a point.
  const normal = geometry.getAttribute('normal')
  const sum = new Vector3()
  const one = new Vector3()

  for (let i = 0; i <= rows; i++) {
    const first = i * stride
    const pole = new Vector3().fromArray(position, first * 3)
      .distanceTo(new Vector3().fromArray(position, (first + (columns >> 1)) * 3)) < 1e-3
    const shared = pole ? Array.from({ length: stride }, (_, j) => first + j) : [first, first + columns]

    sum.set(0, 0, 0)
    for (const vertex of shared) sum.add(one.fromBufferAttribute(normal, vertex))
    sum.normalize()
    for (const vertex of shared) normal.setXYZ(vertex, sum.x, sum.y, sum.z)
  }

  return geometry
}

// Stacks cross-sections from bottom to top. The seam runs down the back, so u = 0.5 faces +z.
export function loft(rings: readonly Ring[], segments = 28, smooth = 4) {
  const list = rings[0]!.y > rings.at(-1)!.y ? [...rings].reverse() : rings
  const read = (pick: (ring: Ring) => number) => {
    const values = list.map(pick)
    return (row: number) => spline(values, row / smooth)
  }

  const y = read(ring => ring.y)
  const rx = read(ring => ring.rx)
  const rz = read(ring => ring.rz ?? ring.rx)
  const cx = read(ring => ring.x ?? 0)
  const cz = read(ring => ring.z ?? 0)
  const square = read(ring => ring.square ?? 2)

  return skin((list.length - 1) * smooth, segments, (row, column) => {
    const angle = column / segments * 2 * Math.PI - Math.PI
    const power = 2 / Math.max(2, square(row))
    const bend = (value: number) => Math.sign(value) * Math.abs(value) ** power
    return new Vector3(
      cx(row) + Math.max(0, rx(row)) * bend(Math.sin(angle)), y(row),
      cz(row) + Math.max(0, rz(row)) * bend(Math.cos(angle)),
    )
  })
}

// Runs a tapering tube through points. `flat` squashes it across the bend, for locks of hair.
export function sweep(points: readonly (readonly [number, number, number])[], radii: readonly number[], flat = 1, segments = 10, smooth = 6) {
  const axis = [0, 1, 2].map(i => points.map(point => point[i]!))
  const at = (row: number) => new Vector3(...axis.map(values => spline(values, row / smooth)) as [number, number, number])
  const rows = (points.length - 1) * smooth

  // Carry one frame along the curve, so the tube never twists.
  const centers = Array.from({ length: rows + 1 }, (_, row) => at(row))
  const tangents = centers.map((center, i) => (centers[i + 1] ?? center).clone().sub(centers[i - 1] ?? center).normalize())
  const side = new Vector3(0, 0, 1).cross(tangents[0]!)
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0)

  const frames = tangents.map(tangent => {
    side.addScaledVector(tangent, -side.dot(tangent)).normalize()
    return { side: side.clone(), up: new Vector3().crossVectors(tangent, side) }
  })

  return skin(rows, segments, (row, column) => {
    const angle = column / segments * 2 * Math.PI
    const radius = Math.max(0, spline(radii, row / smooth * (radii.length - 1) / (points.length - 1)))
    const { side, up } = frames[row]!
    return centers[row]!.clone()
      .addScaledVector(side, Math.cos(angle) * radius)
      .addScaledVector(up, Math.sin(angle) * radius * flat)
  })
}

// An ellipsoid. Bumps spread evenly over the surface turn it into a puff of curls.
export function blob(rx: number, ry = rx, rz = rx, bumps = 0, detail = 20) {
  const rows = Math.ceil(detail * 0.7)
  const geometry = new SphereGeometry(1, detail, rows)
  lighter.set(geometry, join(rows, detail, 2, true))

  if (bumps) {
    const position = geometry.getAttribute('position')
    const point = new Vector3()
    const centers = Array.from({ length: bumps }, (_, i) => {
      const y = 1 - (2 * i + 1) / bumps
      const angle = i * 2.39996
      const radius = Math.sqrt(1 - y * y)
      return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    })

    const width = 5 / bumps
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).normalize()
      const nearest = Math.max(...centers.map(center => center.dot(point)))
      point.multiplyScalar(0.88 + 0.16 * Math.exp(-(1 - nearest) / width))
      position.setXYZ(i, point.x, point.y, point.z)
    }
  }

  geometry.scale(rx, ry, rz)
  geometry.computeVertexNormals()
  return geometry
}

// What a part is made of, which decides how it catches the light.
export const finish = { plain: 0, skin: 1, hair: 2, eye: 3 }

// Collects bound, colored parts and merges them into one skinned geometry.
export class Sculpture {
  private made: (color: number, bone: number) => number

  constructor(made: (color: number, bone: number) => number = () => finish.plain) {
    this.made = made
  }

  private plain: BufferGeometry[] = []
  private cloth: BufferGeometry[] = []

  // Cloth parts take their color from the kit texture, in the given [u, v, width, height] region.
  add(geometry: BufferGeometry, color: number, bind: Bind, place?: Matrix4, cloth?: readonly [number, number, number, number]) {
    if (place) geometry.applyMatrix4(place)
    const position = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    const { count } = position
    const tint = new Color(color)
    const colors = new Float32Array(count * 3)
    const bones = new Uint16Array(count * 4)
    const weights = new Float32Array(count * 4)
    const finishes = new Float32Array(count)

    for (let i = 0; i < count; i++) {
      tint.toArray(colors, i * 3)
      const [a, b, share] = bind(position.getX(i), position.getY(i), position.getZ(i))
      bones[i * 4] = a
      bones[i * 4 + 1] = b
      weights[i * 4] = 1 - share
      weights[i * 4 + 1] = share
      finishes[i] = this.made(color, a)
      if (cloth) uv.setXY(i, cloth[0] + uv.getX(i) * cloth[2], cloth[1] + uv.getY(i) * cloth[3])
    }

    geometry.setAttribute('color', new BufferAttribute(colors, 3))
    geometry.setAttribute('finish', new BufferAttribute(finishes, 1))
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4))
    geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4))
    const list = cloth ? this.cloth : this.plain
    list.push(geometry)
  }

  // Group 0 uses the plain material and group 1 the kit. Returns the full shape, and the lighter
  // one for a distance, which shares all of its points.
  build() {
    const full = mergeGeometries([mergeGeometries(this.plain), mergeGeometries(this.cloth)], true)
    const light = new BufferGeometry()
    for (const [name, attribute] of Object.entries(full.attributes)) light.setAttribute(name, attribute)

    const index: number[] = []
    let first = 0
    for (const [group, parts] of [this.plain, this.cloth].entries()) {
      const start = index.length
      for (const part of parts) {
        for (const corner of lighter.get(part) ?? part.index!.array) index.push(first + corner)
        first += part.getAttribute('position').count
        part.dispose()
      }
      light.addGroup(start, index.length - start, group)
    }
    light.setIndex(index)
    return { full, light }
  }
}
