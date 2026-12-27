import {
  BackSide, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  Mesh, MeshBasicMaterial, Object3D, RingGeometry, ShapeGeometry, Shape, TorusGeometry, ConeGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { Assembly } from './assembly.ts'
import { Surface } from './surface.ts'

const capacity = 280
const slot = new Object3D()
const tint = new Color()

interface Speck {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  size: number
  age: number
  life: number
  // Downward pull in m/s². Dust floats up a little instead.
  weight: number
}

// Dust, spray and sparks, all drawn from one fixed pool of instances.
export class Particles {
  readonly mesh: InstancedMesh
  private specks: Speck[] = []
  private next = 0

  constructor() {
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), new Surface({ roughness: 0.4, emissive: 0x222222 }), capacity)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    slot.scale.setScalar(0)
    slot.updateMatrix()
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, slot.matrix)
      this.mesh.setColorAt(i, tint.set(0xffffff))
    }
  }

  // Throws specks outwards from a point. `up` and `out` are speeds in m/s.
  burst(at: { x: number; y: number; z: number }, count: number, colors: readonly number[], { size = 0.07, up = 2, out = 2, life = 0.6, weight = 9 } = {}) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const push = out * (0.35 + 0.65 * Math.random())
      this.specks[this.next] = {
        x: at.x + Math.cos(angle) * 0.1, y: at.y, z: at.z + Math.sin(angle) * 0.1,
        vx: Math.cos(angle) * push, vy: up * (0.4 + 0.6 * Math.random()), vz: Math.sin(angle) * push,
        size: size * (0.6 + 0.8 * Math.random()), age: 0, life: life * (0.7 + 0.6 * Math.random()), weight,
      }
      this.mesh.setColorAt(this.next, tint.set(colors[i % colors.length]!))
      this.next = (this.next + 1) % capacity
    }
    this.mesh.instanceColor!.needsUpdate = true
  }

  update(dt: number) {
    this.specks.forEach((speck, i) => {
      if (speck.age > speck.life) return
      speck.age += dt
      speck.vy -= speck.weight * dt
      speck.x += speck.vx * dt
      speck.y = Math.max(0.02, speck.y + speck.vy * dt)
      speck.z += speck.vz * dt
      if (speck.weight < 1) {
        speck.vx *= Math.exp(-4 * dt)
        speck.vz *= Math.exp(-4 * dt)
      }

      const left = Math.max(0, 1 - speck.age / speck.life)
      slot.position.set(speck.x, speck.y, speck.z)
      slot.scale.setScalar(speck.size * Math.min(1, left * 2.2))
      slot.updateMatrix()
      this.mesh.setMatrixAt(i, slot.matrix)
    })
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.visible = this.specks.some(({ age, life }) => age <= life)
  }

  clear() {
    for (const speck of this.specks) speck.age = speck.life
    this.update(1)
  }
}

// Rings that race out across the floor from a heavy landing.
export class Shockwaves {
  readonly group = new Group()
  private rings = Array.from({ length: 4 }, () => {
    const mesh = new Mesh(new RingGeometry(0.86, 1, 56), new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }))
    mesh.rotation.x = -Math.PI / 2
    mesh.visible = false
    this.group.add(mesh)
    return { mesh, age: 1, life: 1, radius: 1 }
  })
  private next = 0

  add(x: number, z: number, radius: number, color: number, life = 0.45) {
    const ring = this.rings[this.next]!
    this.next = (this.next + 1) % this.rings.length
    Object.assign(ring, { age: 0, life, radius })
    ring.mesh.position.set(x, 0.03, z)
    ring.mesh.material.color.set(color)
    ring.mesh.visible = true
  }

  update(dt: number) {
    for (const ring of this.rings) {
      if (!ring.mesh.visible) continue
      ring.age += dt
      const t = ring.age / ring.life
      ring.mesh.visible = t < 1
      ring.mesh.scale.setScalar(ring.radius * (1 - (1 - t) ** 3) + 0.01)
      ring.mesh.material.opacity = 0.85 * (1 - t)
    }
  }
}

function flat(geometry: BufferGeometry) {
  return geometry.rotateX(-Math.PI / 2)
}

// The ring and pointer under a person's player, plus a chevron overhead.
export function buildMarker(tint = 0xffe04d) {
  const group = new Group()
  const arrow = new Shape()
  arrow.moveTo(-0.16, -0.6)
  arrow.lineTo(0, -0.84)
  arrow.lineTo(0.16, -0.6)
  arrow.closePath()

  // Three arcs light up with the steps of a run-up. Laid flat, the arrow's -y
  // becomes +z, which is the way the player faces.
  const paint = () => new MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.95, depthWrite: false })
  const third = Math.PI * 2 / 3
  const arcs = [0, 1, 2].map(i => new Mesh(flat(new RingGeometry(0.46, 0.57, 18, 1, -Math.PI / 2 + i * third + 0.07, third - 0.14)), paint()))
  const pointer = new Mesh(flat(new ShapeGeometry(arrow)), paint())
  const ring = new Group()
  ring.add(...arcs, pointer)
  for (const part of [...arcs, pointer]) part.renderOrder = 1
  ring.position.y = 0.025

  // A dark shell seen from the inside outlines the arrow against the yellow tiles.
  const chevron = new Mesh(new ConeGeometry(0.17, 0.26, 4), new MeshBasicMaterial({ color: 0xffe04d }))
  const outline = new Mesh(new ConeGeometry(0.25, 0.38, 4), new MeshBasicMaterial({ color: 0x14293d, side: BackSide }))
  outline.position.y = 0.015
  chevron.add(outline)
  chevron.rotation.x = Math.PI
  group.add(ring, chevron)
  return { group, ring, arcs, pointer, chevron, tint }
}

// Rings the hoop the person is aiming at.
export function buildSight() {
  const mesh = new Mesh(new TorusGeometry(0.43, 0.026, 8, 36), new MeshBasicMaterial({ color: 0x3fe0f5 }))
  mesh.rotation.x = Math.PI / 2
  mesh.visible = false
  return mesh
}

// Points out a hoop lying on the floor.
export function buildBeacon() {
  const mesh = new Mesh(new ConeGeometry(0.12, 0.2, 4), new MeshBasicMaterial({ color: 0x3fe0f5 }))
  mesh.rotation.x = Math.PI
  mesh.visible = false
  return mesh
}

// A thin dashed ring, so the teammate reads differently by shape as well as color.
export function buildMateMarker() {
  const dashes = Array.from({ length: 8 }, (_, i) => flat(new RingGeometry(0.46, 0.52, 6, 1, i * Math.PI / 4, Math.PI / 6)))
  const mesh = new Mesh(mergeGeometries(dashes), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }))
  mesh.position.y = 0.024
  mesh.renderOrder = 1
  return mesh
}

// The swim ring worn by a player who cannot be shoved yet.
export function buildFloat() {
  const ring = new Assembly()
  for (let i = 0; i < 8; i++) {
    ring.add(new TorusGeometry(0.46, 0.115, 12, 8, Math.PI / 4), i % 2 ? 0xfff0d2 : 0xff6a4d, { pitch: Math.PI / 2, roll: i * Math.PI / 4 })
  }
  return ring.build(0.35)
}

// Short streaks behind a perfect shot or a Cannonball.
export class Trail {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private points: { x: number; y: number; z: number; age: number }[] = []
  private readonly most = 26

  constructor() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(this.most * 6), 3).setUsage(DynamicDrawUsage))
    geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(this.most * 8), 4).setUsage(DynamicDrawUsage))
    const index: number[] = []
    for (let i = 0; i + 1 < this.most; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    geometry.setIndex(index)
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: 2 }))
    this.mesh.frustumCulled = false
  }

  update(dt: number, head: { x: number; y: number; z: number } | null, color: number, width = 0.15) {
    for (const point of this.points) point.age += dt
    this.points = this.points.filter(point => point.age < 0.34)
    if (head && dt > 0) this.points.unshift({ x: head.x, y: head.y, z: head.z, age: 0 })
    this.points.length = Math.min(this.points.length, this.most)

    const position = this.mesh.geometry.getAttribute('position')
    const colors = this.mesh.geometry.getAttribute('color')
    tint.set(color)
    this.points.forEach((point, i) => {
      const left = 1 - point.age / 0.34
      for (const [k, side] of [[0, 1], [1, -1]] as const) {
        position.setXYZ(i * 2 + k, point.x, point.y + side * width * left, point.z)
        colors.setXYZW(i * 2 + k, tint.r, tint.g, tint.b, 0.6 * left)
      }
    })
    position.needsUpdate = colors.needsUpdate = true
    this.mesh.geometry.setDrawRange(0, Math.max(0, this.points.length - 1) * 6)
    this.mesh.visible = this.points.length > 1
  }
}
