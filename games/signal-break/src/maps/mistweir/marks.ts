import { Group, Mesh, PlaneGeometry, Vector3, type Material } from 'three'
import { stencil } from '../../render/stencil.ts'
import type { Kit } from './details.ts'
import { Front } from './fronts.ts'
import { generators, sites, sluices } from './layout.ts'
import { bank, dock, hall, mx, mz, yard } from './plan.ts'

type Spot = readonly [x: number, z: number]

// Painted letters that lead to the sites, and numbers on gates and machines.
export function marks(kit: Kit) {
  const group = new Group()
  const paint = (material: Material, at: Vector3, size: number, yaw: number, pitch = 0) => {
    const mark = new Mesh(new PlaneGeometry(size, size), material)
    mark.position.copy(at)
    mark.rotation.set(pitch, yaw, 0, 'YXZ')
    mark.static = true
    mark.receiveShadow = true
    group.add(mark)
  }
  const letters = { a: stencil('A'), b: stencil('B') }
  // Each ring lies on level ground, clear of the steps and the goods.
  paint(stencil('A', true), new Vector3(mx(470), yard + .008, mz(652)), 3.4, 0, -Math.PI / 2)
  paint(stencil('B', true), new Vector3(mx(132), sites.b.y + .008, sites.b.z), 3.4, Math.PI / 2, -Math.PI / 2)

  // The wall, from left to right, the place along it and the height of the middle.
  for (const [site, a, b, p, y] of [
    ['a', [709, 418], [783, 418], 734, 2], ['a', [678, 526], [678, 498], 512, 2.2], ['a', [415, 376], [341, 376], 398, 2.1],
    ['a', [281, 667], [347, 667], 288, 3], ['a', [752, 492], [828, 492], 820, dock + 1.6], ['a', [676, 404], [485, 404], 600, 3.2],
    ['b', [417, 144], [417, 217], 168, 3.2], ['b', [562, 276], [599, 256], 572, 3.3], ['b', [363, 77], [462, 77], 392, bank + 1.7],
    ['b', [209, 471], [209, 363], 432, 2.4], ['b', [264, 150], [264, 134], 142, yard + 1.6], ['b', [652, 141], [652, 219], 166, 2.4],
  ] as readonly (readonly ['a' | 'b', Spot, Spot, number, number])[]) {
    const w = new Front(kit, a, b)
    paint(letters[site], w.f.at(w.u(p), y, .012), 1.5, w.f.yaw)
  }

  const numbers = (['1', '2', '3'] as const).map(number => stencil(number))
  for (const [i, number] of numbers.entries()) {
    const { x, z, spring, rise, spans } = sluices, [from, to] = spans[i]!
    paint(number, new Vector3(x - .02, spring + rise + .78, z + (from + to) / 2), .9, -Math.PI / 2)
    // The generators count from the stairs, the last of the plan first.
    paint(number, new Vector3(mx(generators.bases.at(-1 - i)![1]) + .008, hall + .21, mz(generators.z) + .5), .32, Math.PI / 2)
  }
  return group
}
