import {
  BufferAttribute, BufferGeometry, Color, Group, Matrix3, Matrix4, Mesh, MeshBasicMaterial,
  Quaternion, Vector3, type InterleavedBufferAttribute, type MeshStandardMaterial,
} from 'three'
import { openRange } from '../render/baked.ts'
import type { Point } from './geometry.ts'

// A finish with one repeating texture. Broad faces take their indirect light
// from a baked map. Everything finer is lit by the probes and only stores how
// much of that light reaches each vertex.
export interface Skin {
  sheet: MeshStandardMaterial
  trim: MeshStandardMaterial
  // Metres covered by one repeat.
  tile: number
  // Width of one board. Narrow timbers stay inside it, along the grain. An
  // upright texture shows its boards standing instead of lying.
  board?: number
  upright?: boolean
  // The trim's layer and roughness, for finishes that share one trim material.
  coat?: { layer: number, rough: number }
  // The colour of the finish itself, below that of the paint.
  tint?: number
}

// A light for the baker. Sockets are drawn as glowing surfaces, but their
// light on the town exists only in the baked maps.
export interface Lamp {
  at: Vector3
  // Metres, and the colour of its light times its strength.
  radius: number
  color: readonly [number, number, number]
  // A lamp with a housing is a flat disc that only shines this way.
  facing?: Vector3
}

export interface Paint {
  tint?: number
  // Metres added to the texture coordinates, so that neighbours differ. A
  // share of it goes up the face, unless that is given on its own.
  shift?: number
  lift?: number
  // Run the texture's rows up the face instead of along it.
  turn?: boolean
  // Texture coordinates of the lower left and upper right corners, for a
  // picture that does not repeat.
  picture?: readonly [u0: number, v0: number, u1: number, v1: number]
  // Light texels per metre.
  grain?: number
  // Ground level at the left and right ends and the height of the eaves.
  // Rain splashes the foot of a wall and runs down from its top.
  ground?: readonly [number, number]
  eaves?: number | undefined
  // Shallow relief already sits on a wall that casts the same shadow.
  cast?: boolean
  // Metres between the vertices of a bar. Shorten them where both of its ends
  // disappear into other parts, or it is baked as dark as they are.
  step?: number
  // How far the wind moves these vertices, for foliage.
  sway?: number
  // Where a modelled piece's own texture coordinates fall in an atlas.
  unwrap?(u: number, v: number): [number, number]
}

export interface Chart {
  x: number
  y: number
  w: number
  h: number
  // Bottom left, bottom right, top left and top right, seen from the front.
  corners: readonly [Vector3, Vector3, Vector3, Vector3]
}

export const atlasWidth = 2048
const district = 27
// Rare finishes share larger batches: culling them saves less than a draw.
const wide = 2 * district
const coarse = new Set(['iron', 'glass', 'glow', 'glaze', 'cloth', 'paint', 'quarry', 'mud', 'clinker', 'soil', 'slab'])
const wearRange = 8
const depthOnly = new MeshBasicMaterial({ colorWrite: false })
const segment = .9
const up = new Vector3(0, 1, 0)

interface Batch {
  material: MeshStandardMaterial
  sheet: boolean
  cast: boolean
  position: number[]
  normal: number[]
  uv: number[]
  color: number[]
  // Broad faces keep metres above the ground and below the eaves, over the
  // wear range, and their layer. Trims keep how far they sway, their layer
  // and their roughness.
  wear: number[]
  index: number[]
  charts: { chart: Chart, s: number, t: number }[]
}

// How open each trim vertex is, in the order the scene creates them: 0 to 63
// for up to three times the light of the probes. The lowest bit marks a vertex
// inside a wall or another solid.
export type Shades = Uint8ClampedArray

// Drop faces between three hidden vertices, then every vertex left unused.
function visible({ index, position }: Batch, shades: Shades | undefined) {
  const count = position.length / 3
  if (!shades) return { keep: Uint32Array.from({ length: count }, (_, i) => i), index }
  const place = new Int32Array(count).fill(-1)
  const keep: number[] = []
  const kept: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    if (shades[index[i]!]! & shades[index[i + 1]!]! & shades[index[i + 2]!]! & 1) continue
    for (let k = i; k < i + 3; k++) {
      const id = index[k]!
      if (place[id]! < 0) place[id] = keep.push(id) - 1
      kept.push(place[id]!)
    }
  }
  return { keep, index: kept }
}

// Collects a map's static surfaces into one mesh per finish and district.
export class Fabric {
  readonly charts: Chart[] = []
  private batches = new Map<string, Batch>()
  private paint = new Color()
  private own = new Color()
  private height = 0

  private batch(material: MeshStandardMaterial, sheet: boolean, cast: boolean, x: number, z: number) {
    const size = coarse.has(material.name) ? wide : district
    const key = `${material.id}/${sheet}/${cast}/${Math.floor(x / size)}/${Math.floor(z / size)}`
    let batch = this.batches.get(key)
    if (!batch) {
      batch = { material, sheet, cast, position: [], normal: [], uv: [], color: [], wear: [], index: [], charts: [] }
      this.batches.set(key, batch)
    }
    return batch
  }

  private tone(skin: Skin, { tint = 0xffffff }: Paint) {
    this.paint.setHex(tint)
    return skin.tint === undefined ? this.paint : this.paint.multiply(this.own.setHex(skin.tint))
  }

  // A flat face with four corners: bottom left, bottom right, top left and
  // top right as seen from the front. Join the top corners for a triangle.
  quad(skin: Skin, a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: Paint = {}) {
    const across = b.clone().sub(a)
    const up = c.clone().sub(a)
    const normal = across.clone().cross(d.clone().sub(a).add(up)).normalize()
    if (!normal.lengthSq()) return
    const width = Math.max(across.length(), c.distanceTo(d))
    const height = Math.max(up.length(), b.distanceTo(d))
    const grain = paint.grain ?? 11
    const chart: Chart = {
      x: 0, y: 0, w: Math.min(1024, Math.max(2, Math.ceil(width * grain) + 1)),
      h: Math.min(1024, Math.max(2, Math.ceil(height * grain) + 1)), corners: [a, b, c, d],
    }
    this.charts.push(chart)

    const batch = this.batch(skin.sheet, true, paint.cast ?? true, (a.x + d.x) / 2, (a.z + d.z) / 2)
    const start = batch.position.length / 3
    const top = d.clone().sub(c)
    const right = (across.lengthSq() > 1e-8 ? across : top).clone().normalize()
    // Where only the foot of a wall slopes with the ground, its courses stay level.
    if (Math.abs(normal.y) < .001 && top.lengthSq() > 1e-8 && right.dot(top) < .9999 * top.length()) right.setY(0).normalize()
    const rise = normal.clone().cross(right)
    const { shift = 0, lift = shift * .37 } = paint
    const tint = this.tone(skin, paint)
    const [near, far] = paint.ground ?? [a.y - wearRange, a.y - wearRange]
    for (const [i, p] of [a, b, c, d].entries()) {
      const s = i % 2
      const u = (p.dot(right) + shift) / skin.tile
      const v = (p.dot(rise) + lift) / skin.tile
      batch.position.push(p.x, p.y, p.z)
      batch.normal.push(normal.x, normal.y, normal.z)
      if (paint.picture) batch.uv.push(paint.picture[s ? 2 : 0], paint.picture[i >> 1 ? 3 : 1])
      else batch.uv.push(paint.turn ? v : u, paint.turn ? -u : v)
      batch.color.push(tint.r, tint.g, tint.b)
      batch.wear.push((p.y - (s ? far : near)) / wearRange, paint.eaves === undefined ? 1 : (paint.eaves - p.y) / wearRange,
        (skin.coat?.layer ?? 0) / 255)
      batch.charts.push({ chart, s, t: i >> 1 })
    }
    batch.index.push(start, start + 1, start + 2)
    if (!c.equals(d)) batch.index.push(start + 1, start + 3, start + 2)
  }

  // The flat sides of a box, each lit as a broad face. Leave out any that
  // nobody can see: front, back, left, right, top or bottom.
  block(skin: Skin, place: Matrix4, [w, h, d]: readonly [number, number, number], paint: Paint = {}, skip = '') {
    const at = (x: number, y: number, z: number) => new Vector3(x * w / 2, y * h / 2, z * d / 2).applyMatrix4(place)
    const face = (name: string, p: (u: number, v: number) => Vector3) => {
      if (!skip.includes(name)) this.quad(skin, p(-1, -1), p(1, -1), p(-1, 1), p(1, 1), paint)
    }
    face('f', (u, v) => at(u, v, 1))
    face('k', (u, v) => at(-u, v, -1))
    face('l', (u, v) => at(-1, v, u))
    face('r', (u, v) => at(1, v, -u))
    face('t', (u, v) => at(u, 1, -v))
    face('b', (u, v) => at(u, -1, v))
  }

  private vertex(batch: Batch, coat: Skin['coat'], p: Vector3, n: Vector3, u: number, v: number, tint: Color, sway = 0) {
    batch.position.push(p.x, p.y, p.z)
    batch.normal.push(n.x, n.y, n.z)
    batch.uv.push(u, v)
    batch.color.push(tint.r, tint.g, tint.b)
    batch.wear.push(sway, (coat?.layer ?? 0) / 255, coat?.rough ?? 0)
    return batch.position.length / 3 - 1
  }

  // A rounded bar centred on a point. Adjacent faces share their arrises, so
  // the shading turns the corner. Long bars get a vertex every 90 cm.
  box(skin: Skin, x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint = {},
    yaw = 0, pitch = 0, roll = 0) {
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll))
    this.bar(skin, new Matrix4().compose(new Vector3(x, y, z), turn, new Vector3(1, 1, 1)), [w, h, d], paint)
  }

  bar(skin: Skin, place: Matrix4, size: readonly [number, number, number], paint: Paint = {}) {
    const e = place.elements
    const batch = this.batch(skin.trim, false, paint.cast ?? true, e[12]!, e[14]!)
    const tint = this.tone(skin, paint)
    const narrow = Math.min(...size)
    const inset = narrow >= .02 ? Math.min(.012, .16 * narrow) : 0
    const long = size.indexOf(Math.max(...size))
    const count = size.map(s => Math.min(24, Math.max(1, Math.ceil(s / (paint.step ?? segment)))))
    const hash = Math.abs(Math.sin(e[12]! * 12.9 + e[13]! * 7.3 + e[14]! * 78.2) * 43758.5) % 1
    const p = new Vector3()
    const n = new Vector3()
    const faces: number[] = []
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3
      const j = (k + 2) % 3
      for (const side of [-1, 1]) {
        faces.push(batch.position.length / 3)
        for (let b = 0; b <= count[j]!; b++) {
          for (let a = 0; a <= count[i]!; a++) {
            const at = [0, 0, 0]
            at[k] = side * size[k]! / 2
            at[i] = (a / count[i]! - .5) * (size[i]! - 2 * inset)
            at[j] = (b / count[j]! - .5) * (size[j]! - 2 * inset)

            // Upright on the sides, and seen from above on the lid.
            let u = k === 0 ? -side * at[2]! : at[0]! * (k === 2 ? side : 1)
            let v = k === 1 ? -side * at[2]! : at[1]!
            if (skin.board) {
              // Boards run along the longest side of a timber.
              const along = at[long]!
              const cross = k === long ? (i === (long + 1) % 3 ? at[i]! : at[j]!) : at[3 - k - long]!
              const row = size[3 - k - long] ?? narrow
              u = along + hash * 5
              v = cross + skin.board * ((row < skin.board ? .5 : 0) + Math.floor(hash * 8))
            } else {
              u += hash * 3
              v += hash * 5
            }
            p.fromArray(at).applyMatrix4(place)
            n.set(0, 0, 0).setComponent(k, side).transformDirection(place)
            const turned = !!paint.turn !== !!(skin.board && skin.upright)
            this.vertex(batch, skin.coat, p, n, (turned ? v : u) / skin.tile, (turned ? u : v) / skin.tile, tint)
          }
        }
        const row = count[i]! + 1
        const base = faces.at(-1)!
        for (let b = 0; b < count[j]!; b++) {
          for (let a = 0; a < count[i]!; a++) {
            const q = base + a + b * row
            if (side > 0) batch.index.push(q, q + 1, q + row, q + 1, q + row + 1, q + row)
            else batch.index.push(q, q + row, q + 1, q + 1, q + row, q + row + 1)
          }
        }
      }
    }
    if (!inset) return

    // The vertex on face (k, side) nearest a corner or along a shared edge.
    const pick = (k: number, side: number, index: readonly number[]) => {
      const i = (k + 1) % 3
      return faces[2 * k + (side + 1) / 2]! + index[i]! + index[(k + 2) % 3]! * (count[i]! + 1)
    }
    const strip = (a: number, b: number, c: number, outward: Vector3) => {
      const at = (id: number) => p.fromArray(batch.position, 3 * id).clone()
      const facing = at(b).sub(at(a)).cross(at(c).sub(at(a))).dot(outward)
      batch.index.push(a, ...(facing > 0 ? [b, c] : [c, b]))
    }
    for (let edge = 0; edge < 3; edge++) {
      const f = (edge + 1) % 3
      const g = (edge + 2) % 3
      for (const sf of [-1, 1]) {
        for (const sg of [-1, 1]) {
          const outward = new Vector3().setComponent(f, sf).setComponent(g, sg).transformDirection(place)
          const index = [0, 0, 0]
          index[f] = sf > 0 ? count[f]! : 0
          index[g] = sg > 0 ? count[g]! : 0
          for (let t = 0; t < count[edge]!; t++) {
            const next = [...index]
            index[edge] = t
            next[edge] = t + 1
            const [a, b, c, d] = [pick(f, sf, index), pick(f, sf, next), pick(g, sg, index), pick(g, sg, next)]
            strip(a, b, c, outward)
            strip(b, d, c, outward)
          }
          for (const se of [-1, 1]) {
            if (edge) break
            index[edge] = se > 0 ? count[edge]! : 0
            strip(pick(0, se, index), pick(1, sf, index), pick(2, sg, index),
              new Vector3(se, sf, sg).transformDirection(place))
          }
        }
      }
    }
  }

  // Revolve a profile of radius and height about the placement's Y axis.
  // Repeat a point to keep a crease there.
  lathe(skin: Skin, place: Matrix4, profile: readonly (readonly [number, number])[], sides: number, paint: Paint = {}) {
    const e = place.elements
    const batch = this.batch(skin.trim, false, paint.cast ?? true, e[12]!, e[14]!)
    const tint = this.tone(skin, paint)
    const p = new Vector3()
    const n = new Vector3()
    const start = batch.position.length / 3
    const wide = Math.max(...profile.map(([r]) => r))
    const wraps = Math.max(1, Math.round(2 * Math.PI * wide / skin.tile))
    let length = paint.shift ?? 0
    profile.forEach(([r, y], j) => {
      const before = profile[j - 1]
      const after = profile[j + 1]
      if (before) length += Math.hypot(r - before[0], y - before[1])
      const same = (q?: readonly [number, number]) => !q || (q[0] === r && q[1] === y)
      const from = same(before) ? [r, y] : before!
      const to = same(after) ? [r, y] : after!
      const slope = new Vector3(to[1]! - from[1]!, from[0]! - to[0]!, 0).normalize()
      for (let i = 0; i <= sides; i++) {
        const angle = 2 * Math.PI * i / sides
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        p.set(r * cos, y, -r * sin).applyMatrix4(place)
        n.set(slope.x * cos, slope.y, -slope.x * sin).transformDirection(place)
        this.vertex(batch, skin.coat, p, n, i / sides * wraps, length / skin.tile, tint)
      }
    })
    const row = sides + 1
    for (let j = 0; j + 1 < profile.length; j++) {
      const [r0, y0] = profile[j]!
      const [r1, y1] = profile[j + 1]!
      if (r0 === r1 && y0 === y1) continue
      for (let i = 0; i < sides; i++) {
        const q = start + i + j * row
        if (r0) batch.index.push(q, q + 1, q + row + 1)
        if (r1) batch.index.push(q, q + row + 1, q + row)
      }
    }
  }

  // A curved sheet of points, row by row from its lower edge and from left to
  // right as seen from the front.
  sheet(skin: Skin, columns: number, rows: number, sample: (column: number, row: number, p: Vector3, n: Vector3) => [u: number, v: number],
    paint: Paint = {}) {
    const p = new Vector3()
    const n = new Vector3()
    const middle = sample(columns >> 1, 0, p, n) && p
    const batch = this.batch(skin.trim, false, paint.cast ?? true, middle.x, middle.z)
    const tint = this.tone(skin, paint)
    const start = batch.position.length / 3
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const [u, v] = sample(column, row, p, n)
        this.vertex(batch, skin.coat, p, n, u, v, tint, paint.sway)
        if (row + 1 === rows || column + 1 === columns) continue
        const q = start + column + row * columns
        batch.index.push(q, q + 1, q + columns, q + 1, q + columns + 1, q + columns)
      }
    }
  }

  // A round rod between two points. Its ends stay open unless they show.
  rod(skin: Skin, from: Vector3, to: Vector3, radius: number, paint: Paint = {}, sides = 8, taper = 1, closed = false) {
    const length = from.distanceTo(to)
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize())
    const steps = Math.max(1, Math.ceil(length / segment))
    const profile = Array.from({ length: steps + 1 }, (_, i) =>
      [radius * (1 + (taper - 1) * i / steps), length * i / steps] as const)
    if (closed) {
      profile.unshift([0, 0], profile[0]!)
      profile.push(profile.at(-1)!, [0, length])
    }
    this.lathe(skin, new Matrix4().compose(from, turn, new Vector3(1, 1, 1)), profile, sides, paint)
  }

  // A modelled piece with its own texture coordinates.
  add(skin: Skin, geometry: BufferGeometry, place: Matrix4, paint: Paint = {}) {
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const middle = geometry.boundingBox!.getCenter(new Vector3()).applyMatrix4(place)
    const batch = this.batch(skin.trim, false, paint.cast ?? true, middle.x, middle.z)
    const tint = this.tone(skin, paint)
    const start = batch.position.length / 3
    const attribute = (name: string): BufferAttribute | InterleavedBufferAttribute => geometry.getAttribute(name)
    const position = attribute('position')
    const normal = attribute('normal')
    const uv = attribute('uv')
    const basis = new Matrix3().getNormalMatrix(place)
    const p = new Vector3()
    const n = new Vector3()
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(place)
      n.fromBufferAttribute(normal, i).applyMatrix3(basis).normalize()
      const at = [uv.getX(i), uv.getY(i)] as const
      this.vertex(batch, skin.coat, p, n, ...paint.unwrap?.(...at) ?? at, tint)
    }
    const { index } = geometry
    const count = index?.count ?? position.count
    for (let i = 0; i < count; i++) batch.index.push(start + (index ? index.getX(i) : i))
  }

  // Fit the charts of all broad faces into the light map, tallest first.
  pack() {
    const rows: { x: number, y: number }[] = []
    let bottom = 0
    for (const chart of [...this.charts].sort((a, b) => b.h - a.h)) {
      // A border keeps lossy compression from mixing two broad faces.
      const gap = chart.w > 3 && chart.h > 3 ? 1 : 0
      let row = rows.find(r => r.x + chart.w + gap <= atlasWidth)
      if (!row) {
        row = { x: 0, y: bottom }
        rows.push(row)
        bottom += chart.h + gap
        if (rows.length > 24) rows.shift()
      }
      chart.x = row.x
      chart.y = row.y
      row.x += chart.w + gap
    }
    this.height = Math.ceil(bottom / 64) * 64
    return this.height
  }

  // The vertices that need a shade, in order, and the triangles between them.
  receivers() {
    return [...this.batches.values()].filter(b => !b.sheet)
      .map(b => ({ position: new Float32Array(b.position), normal: new Float32Array(b.normal), index: new Float32Array(b.index) }))
  }

  // A bake only fits the exact scene it was made for. This changes with the
  // lights and, to the millimetre, with the place of any chart or vertex.
  signature(sun: Point, lamps: readonly Lamp[]) {
    let hash = 2166136261
    const mix = (value: number) => { hash = Math.imul(hash ^ Math.round(value * 1000), 16777619) }
    for (const { corners } of this.charts) for (const p of corners) p.toArray().forEach(mix)
    for (const { position } of this.receivers()) position.forEach(mix)
    for (const v of [sun.x, sun.y, sun.z]) mix(v)
    for (const { at, radius, color, facing } of lamps) for (const v of [...at.toArray(), radius, ...color, ...facing ?? []]) mix(v)
    return (hash >>> 0).toString(16).padStart(8, '0')
  }

  finish(shades?: Shades) {
    if (!this.height) this.pack()
    const group = new Group()
    const occluders = new Group()
    let vertex = 0
    for (const batch of this.batches.values()) {
      const total = batch.position.length / 3
      const baked = batch.sheet ? undefined : shades?.subarray(vertex, vertex + total)
      if (!batch.sheet) vertex += total
      if (baked && baked.length < total) throw new Error('The baked shades do not match the scene')
      const { keep, index } = visible(batch, baked)
      if (!index.length) continue
      const count = keep.length
      const pick = <T extends Float32Array | Int8Array | Uint16Array>(target: T, source: number[], size: number, scale = 1) => {
        keep.forEach((from, to) => { for (let k = 0; k < size; k++) target[to * size + k] = source[from * size + k]! * scale })
        return target
      }
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(pick(new Float32Array(3 * count), batch.position, 3), 3))
      geometry.setAttribute('normal', new BufferAttribute(pick(new Int8Array(3 * count), batch.normal, 3, 127), 3, true))
      geometry.setAttribute('uv', new BufferAttribute(pick(new Float32Array(2 * count), batch.uv, 2), 2))
      geometry.setAttribute('color', new BufferAttribute(pick(new Uint16Array(3 * count), batch.color, 3, 65535), 3, true))

      const surface = new Uint8Array(4 * count)
      keep.forEach((from, to) => {
        surface[4 * to] = baked ? (baked[from]! >> 1) * 255 / 63 : 255 / openRange
        for (let k = 0; k < 3; k++) surface[4 * to + 1 + k] = Math.round(255 * Math.min(1, Math.max(0, batch.wear[3 * from + k]!)))
      })
      geometry.setAttribute('surface', new BufferAttribute(surface, 4, true))
      if (batch.sheet) {
        const light = new Float32Array(2 * count)
        batch.charts.forEach(({ chart, s, t }, i) => {
          light[2 * i] = (chart.x + .5 + s * (chart.w - 1)) / atlasWidth
          light[2 * i + 1] = (chart.y + .5 + t * (chart.h - 1)) / this.height
        })
        geometry.setAttribute('uv2', new BufferAttribute(light, 2))
      }
      geometry.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1))
      const mesh = new Mesh(geometry, batch.material)
      mesh.static = true
      mesh.castShadow = batch.cast
      mesh.receiveShadow = true
      group.add(mesh)

      // Broad faces hide most of the town. Lay down their depth first.
      if (batch.sheet && batch.cast) {
        const depth = new Mesh(geometry, depthOnly)
        depth.static = true
        depth.renderOrder = -2
        occluders.add(depth)
      }
    }
    this.batches.clear()
    return { group, occluders }
  }
}

// Coordinates on an outward-facing wall: along it to the right, height above
// the map's zero and distance out from the plaster.
export class Frame {
  readonly fabric: Fabric
  readonly right: Vector3
  readonly out: Vector3
  readonly yaw: number
  private origin: Vector3

  constructor(fabric: Fabric, x: number, z: number, [nx, nz]: readonly [number, number]) {
    this.fabric = fabric
    this.origin = new Vector3(x, 0, z)
    this.out = new Vector3(nx, 0, nz)
    this.right = new Vector3(nz, 0, -nx)
    this.yaw = Math.atan2(nx, nz)
  }

  // The same wall, measured from further out or along.
  shifted(out: number, along = 0) {
    const p = this.at(along, 0, out)
    return new Frame(this.fabric, p.x, p.z, [this.out.x, this.out.z])
  }

  at(u: number, y: number, out: number) {
    const p = this.origin.clone().addScaledVector(this.right, u).addScaledVector(this.out, out)
    p.y = y
    return p
  }

  place(u: number, y: number, out: number, pitch = 0, roll = 0) {
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.yaw)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll))
    return new Matrix4().compose(this.at(u, y, out), turn, new Vector3(1, 1, 1))
  }

  box(skin: Skin, u: number, y: number, out: number, w: number, h: number, d: number, paint: Paint = {}, pitch = 0, roll = 0) {
    this.fabric.bar(skin, this.place(u, y, out, pitch, roll), [w, h, d], paint)
  }

  block(skin: Skin, u: number, y: number, out: number, w: number, h: number, d: number, paint: Paint = {}, skip = '') {
    this.fabric.block(skin, this.place(u, y, out), [w, h, d], paint, skip)
  }

  // A thin bar on a window, seen only from the front and its two long sides.
  bar(skin: Skin, u: number, y: number, out: number, w: number, h: number, d: number, tint: number) {
    const tall = h > w
    const [half, long] = tall ? [w / 2, h / 2] : [h / 2, w / 2]
    // Across the bar: back left, front left, front right and back right.
    const across = [[-half, 0], [-half, d], [half, d], [half, 0]] as const
    this.fabric.sheet(skin, 4, 2, (column, row, p, n) => {
      const [a, o] = across[tall ? column : 3 - column]!
      const b = (tall ? row * 2 - 1 : row * 2 - 1) * long
      p.copy(tall ? this.at(u + a, y + b, out + o) : this.at(u + b, y + a, out + o))
      n.copy(this.out).multiplyScalar(o ? .75 : .1).addScaledVector(tall ? this.right : up, Math.sign(a) * .66).normalize()
      return [b / skin.tile, (skin.board ?? 0) * .5 / skin.tile + a / skin.tile]
    }, { tint, cast: false })
  }

  // A small pane whose texture coordinates run from 0 to 1.
  pane(skin: Skin, u: number, y: number, out: number, w: number, h: number, paint: Paint = {}) {
    const at = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const
    this.fabric.sheet(skin, 2, 2, (column, row, p, n) => {
      const [x, v] = at[column + 2 * row]!
      p.copy(this.at(u + x * w / 2, y + v * h / 2, out))
      n.copy(this.out)
      return [column, row]
    }, { cast: false, ...paint })
  }

  // A flat panel standing off the wall.
  sheet(skin: Skin, u0: number, y0: number, u1: number, y1: number, out = 0, paint: Paint = {}) {
    this.fabric.quad(skin, this.at(u0, y0, out), this.at(u1, y0, out), this.at(u0, y1, out), this.at(u1, y1, out), paint)
  }
}
