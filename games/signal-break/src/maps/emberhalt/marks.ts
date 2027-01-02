import { Group, Mesh, PlaneGeometry, Vector3, type Material } from 'three'
import { stencil } from '../../render/stencil.ts'
import { sites } from './layout.ts'
import { m } from './plan.ts'

// Painted letters that lead to the sites, in plan units: the middle of each,
// its height in metres and the way its wall looks.
type Letter = readonly [site: 'a' | 'b', x: number, z: number, y: number, nx: number, nz: number]
export const letterSize = 1.25
export const letters: readonly Letter[] = [
  ['a', 631, 300, 1.12, 1, 0], ['a', 566, 421, 1.12, 0, -1], ['a', 504, 486, 3.75, -1, 0], ['a', 401, 385, 3.75, -1, 0],
  ['a', 424, 277, 3.75, 0, 1], ['a', 543, 204, 1.12, 0, -1], ['a', 436, 606, 3.75, 1, 0], ['a', 592, 50, 4.95, 1, 0],
  ['a', 419, 630, 3.75, 0, 1], ['b', 69, 489, 2.8, 1, 0], ['b', 126, 404, 3.62, 1, 0], ['b', 284, 204, 1.95, 0, -1],
  ['b', 334, 347, 2.3, 1, 0], ['b', 293.5, 111, 1.75, 0, 1], ['b', 319, 247.6, 1.12, 1, 0], ['b', 66, 604, 4.2, 1, 0],
  ['b', 272.5, 658, 5.22, 0, 1],
]

export function marks() {
  const group = new Group()
  const paint = (material: Material, at: Vector3, size: number, yaw: number, pitch = 0) => {
    const mark = new Mesh(new PlaneGeometry(size, size), material)
    mark.position.copy(at)
    mark.rotation.set(pitch, yaw, 0, 'YXZ')
    mark.static = true
    mark.receiveShadow = true
    group.add(mark)
  }
  const flat = { a: stencil('A'), b: stencil('B') }
  for (const [site, x, z, y, nx, nz] of letters)
    paint(flat[site], new Vector3(m(x) + nx * .012, y, m(z) + nz * .012), letterSize, Math.atan2(nx, nz))
  paint(stencil('A', true), new Vector3(m(614.5), sites.a.y + .008, m(129)), 3.4, 0, -Math.PI / 2)
  paint(stencil('B', true), new Vector3(m(161), sites.b.y + .008, m(102)), 3.4, 0, -Math.PI / 2)
  return group
}
