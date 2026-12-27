import {
  BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, TorusGeometry, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { Assembly } from '../../render/assembly.ts'
import { sweep } from '../../render/sculpt.ts'
import { polished, Surface } from '../../render/surface.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { floorTexture, tile, tileRelief, wallTexture } from './tiles.ts'

// Height of the deck above the pool floor.
export const depth = 1.5

const cream = 0xfff0d2
const chrome = 0xd5e4e8

const box = new BoxGeometry()
const slab = new RoundedBoxGeometry(1, 1, 1, 2, 0.12)
const drum = new CylinderGeometry(1, 1, 1, 24)

// The floor and three walls. The side nearest the camera is cut away to a low curb.
export function buildPool() {
  const pool = new Group()
  const length = halfLength * 2
  const width = halfWidth * 2

  const floor = new Mesh(new PlaneGeometry(length, width), polished({
    map: floorTexture(), ...tileRelief(length / tile, width / tile), roughness: 1,
  }, 1))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  pool.add(floor)

  const paint = wallTexture()
  const wall = (span: number, x: number, z: number, yaw: number) => {
    const map = paint.clone()
    map.repeat.set(span / 4, 1)
    const mesh = new Mesh(new PlaneGeometry(span, depth), new Surface({ map, roughness: 0.34 }))
    mesh.position.set(x, depth / 2, z)
    mesh.rotation.y = yaw
    mesh.receiveShadow = true
    pool.add(mesh)
  }
  wall(length, 0, -halfWidth, 0)
  wall(width, -halfLength, 0, Math.PI / 2)
  wall(width, halfLength, 0, -Math.PI / 2)

  const trim = new Assembly()
  for (let x = -halfLength + 0.5; x < halfLength; x++) {
    trim.add(slab, cream, { x, y: depth + 0.03, z: -halfWidth - 0.21, w: 0.985, h: 0.15, d: 0.56 })
    trim.add(slab, cream, { x, y: 0.05, z: halfWidth + 0.24, w: 0.985, h: 0.24, d: 0.46 })
  }
  for (const end of [-1, 1]) {
    for (let z = -halfWidth + 0.5; z < halfWidth; z++) {
      trim.add(slab, cream, { x: end * (halfLength + 0.21), y: depth + 0.03, z, w: 0.56, h: 0.15, d: 0.985 })
    }
    trim.add(slab, cream, { x: end * (halfLength + 0.21), y: depth + 0.03, z: -halfWidth - 0.21, w: 0.56, h: 0.15, d: 0.56 })
    // The cut face of each side wall.
    trim.add(box, 0x2b8f93, { x: end * (halfLength + 0.22), y: depth / 2 - 0.02, z: halfWidth + 0.02, w: 0.44, h: depth, d: 0.04 })
  }

  // Ladders, and grilles where the water used to come in.
  for (const x of [-7.2, 7.2]) {
    for (const side of [-0.28, 0.28]) {
      trim.add(sweep([
        [x + side, 0.25, -halfWidth + 0.14], [x + side, 1.5, -halfWidth + 0.14],
        [x + side, 2.25, -halfWidth + 0.02], [x + side, 2.3, -halfWidth - 0.42], [x + side, depth, -halfWidth - 0.66],
      ], [0.032, 0.032, 0.032, 0.032, 0.032], 1, 10, 8), chrome)
    }
    for (const y of [0.35, 0.72, 1.09, 1.46]) trim.add(slab, chrome, { x, y, z: -halfWidth + 0.15, w: 0.58, h: 0.05, d: 0.12 })
  }
  for (const x of [-3.6, 3.6]) {
    trim.add(slab, 0x123d52, { x, y: 0.42, z: -halfWidth + 0.01, w: 0.7, h: 0.4, d: 0.05 })
    for (let i = -2; i <= 2; i++) trim.add(box, chrome, { x: x + i * 0.13, y: 0.42, z: -halfWidth + 0.04, w: 0.035, h: 0.36, d: 0.03 })
  }
  pool.add(trim.build(0.62))

  // Underwater lamps still glow along the far wall.
  const lamps: BufferGeometry[] = []
  const rings = new Assembly()
  for (const x of [-9.4, -5.4, -1.8, 1.8, 5.4, 9.4]) {
    lamps.push(drum.clone().scale(0.13, 0.03, 0.13).rotateX(Math.PI / 2).translate(x, 0.62, -halfWidth + 0.035))
    rings.add(new TorusGeometry(0.15, 0.028, 10, 28), chrome, { x, y: 0.62, z: -halfWidth + 0.03 })
  }
  pool.add(new Mesh(mergeGeometries(lamps), new MeshBasicMaterial({ color: new Color(0xfff3c4).multiplyScalar(1.9) })), rings.build(0.35, false))
  return pool
}
