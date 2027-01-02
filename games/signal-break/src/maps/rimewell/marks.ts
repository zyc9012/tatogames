import { Group, Mesh, PlaneGeometry, Vector3, type Material } from 'three'
import { stencil } from '../../render/stencil.ts'
import { gallery, landing, mx, mz, pit, ring, tunnel, yard } from './plan.ts'

// Letters on the walls lead to the sites. Each is given by a point of its wall,
// the way it looks, the height of its middle and its size. Posts of the walls
// leave room for them.
export const signs = ([
  ['a', 315.5, 421.4, [-1, 0], 1.8], ['a', 397, 417.4, [-1, 0], 1.95], ['a', 397, 445.5, [-1, 0], 3.75], ['a', 468.5, 474, [0, 1], 2.3],
  ['a', 513, 396.5, [0, 1], 2.1], ['a', 521, 349, [1, 0], 2.1], ['a', 540.5, 481, [0, -1], 2.4], ['a', 399, 374, [1, 0], gallery + 1.7],
  ['a', 397, 356, [-1, 0], 2.2],
  ['b', 339.5, 384, [-1, 0], 1.95], ['b', 403, 317, [1, 0], 2], ['b', 474, 317, [-1, 0], 2], ['b', 429, 210.5, [0, 1], landing + 2.6],
  ['b', 424, 271, [1, 0], -2.25, 1.2], ['b', 499, 436, [-1, 0], tunnel + 1.7], ['b', 482.5, 519, [1, 0], tunnel + 1.7],
  ['b', 501.5, 547, [-1, 0], 1.7],
  ['b', 424, 491.5, [0, -1], -3.3, 1.2], ['b', 404, 438, [1, 0], ring + 1.6, 1.2],
] as readonly (readonly ['a' | 'b', number, number, readonly [number, number], number, number?])[])
  .map(([site, x, z, normal, y, size = 1.4]) => ({ site, x: mx(x), z: mz(z), normal, y, size }))

// Painted rings on the ground mark the sites themselves.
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
  paint(stencil('A', true), new Vector3(mx(443), yard + .008, mz(404)), 3.2, 0, -Math.PI / 2)
  paint(stencil('B', true), new Vector3(mx(431), pit + .008, mz(413)), 3.2, Math.PI, -Math.PI / 2)

  const letters = { a: stencil('A'), b: stencil('B') }
  for (const { site, x, z, normal: [nx, nz], y, size } of signs)
    paint(letters[site], new Vector3(x + nx * .012, y, z + nz * .012), size, Math.atan2(nx, nz))
  return group
}
