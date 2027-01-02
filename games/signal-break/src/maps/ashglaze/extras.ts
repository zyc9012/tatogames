import { Group, Mesh, PlaneGeometry, Vector3, type Material } from 'three'
import { filled, floorAt, surfaceAt, trace } from '../../simulation/collision.ts'
import { stencil } from '../../render/stencil.ts'
import { choices } from '../choices.ts'
import { Frame, type Fabric } from '../fabric.ts'
import { bulb, down, warm } from '../kit.ts'
import type { Skins } from './finishes.ts'
import { bamboo, card, creeper, facing, litter, plant } from '../flora.ts'
import type { Front } from './fronts.ts'
import type { Kit } from './kit.ts'
import { bridgeRoof, courts, props, sites, solids } from './layout.ts'
import { lookAt } from './looks.ts'
import { mx, mz, upstairs } from './plan.ts'
import { eaves } from './skyline.ts'
import { bridgeBeams } from './structures.ts'

// A slack wire between two points.
function wire(fabric: Fabric, skins: Skins, a: Vector3, b: Vector3, sag: number, radius = .009) {
  const count = 9
  let last = a
  for (let i = 1; i <= count; i++) {
    const t = i / count
    const p = a.clone().lerp(b, t)
    p.y -= 4 * sag * t * (1 - t)
    fabric.rod(skins.iron, last, p, radius, { tint: 0x2b2a28 }, 5)
    last = p
  }
}

// Wires cross the streets between the houses, wherever a wall faces another.
function wires(kit: Kit, fronts: readonly Front[]) {
  const { fabric, skins } = kit
  const placed: Vector3[] = []
  for (const w of fronts) {
    if (w.length < 3.5 || w.top - w.ground(w.length / 2) < 4.6) continue
    const { between, chance } = choices(w.frame.at(w.length, 0, 0).x, w.frame.at(w.length, 0, 0).z)
    if (chance(.45)) continue
    const from = w.frame.at(w.length * between(.25, .75), w.top - between(.75, 1.2), .06)
    const way = w.frame.out.clone().addScaledVector(w.frame.right, between(-.45, .45)).normalize()
    const hit = trace(solids, from, way, 0, 15)
    if (!hit || hit.distance < 3 || placed.some(p => p.distanceTo(from) < 7)) continue
    // They stay well above every head, also on terraces and roofs.
    const low = (t: number) => from.clone().addScaledVector(way, hit.distance * t).setY(from.y - .16 - .2 * hit.distance * t * (1 - t))
    if ([.06, .2, .35, .5, .65, .8, .94].some(t => trace(solids, low(t), down, 0, 2.5))) continue
    placed.push(from)
    const to = from.clone().addScaledVector(way, hit.distance - .05)
    wire(fabric, skins, from, to, hit.distance * .035)
    wire(fabric, skins, from.clone().setY(from.y - .16), to.clone().setY(to.y - .1), hit.distance * .05)
    for (const p of [from, to]) fabric.box(skins.iron, p.x, p.y - .08, p.z, .06, .34, .06, { tint: 0x55524d, cast: false })
  }
}

// Caged lamps every dozen metres, and paper lanterns where people gather.
function lights(kit: Kit, fronts: readonly Front[]) {
  const placed: Vector3[] = []
  // A lamp moves aside for a door, a window or a pipe.
  const aside = [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6]
  for (const w of [...fronts].sort((a, b) => b.length - a.length)) {
    if (w.length < 1.4 || w.lot?.kind === 'bank' || w.look?.bare) continue
    for (const share of [.5, .2, .8]) {
      const u = aside.map(by => w.length * share + by).find(u => u > .25 && u < w.length - .25 &&
        !w.taken.some(([u0, u1, y0, y1]) => u + .1 > u0 && u - .1 < u1 && w.ground(u) + 3.35 > y0 && w.ground(u) + 2.75 < y1))
      if (u === undefined) continue
      const y = w.ground(u) + 2.95
      const p = w.frame.at(u, y, .1)
      if (y > w.top - .5 || placed.some(q => q.distanceTo(p) < 10.5) || !w.clear(u - .3, u + .3, y - .4, y + .4, .3)) continue
      placed.push(p)
      kit.sconce(w.frame, u, y, 4.2)
      break
    }
  }
  // Work lights in the drain below mid.
  for (const z of [503, 545]) {
    const at = new Vector3(mx(363), 1.37, mz(z))
    kit.fabric.box(kit.skins.iron, at.x, 1.42, at.z, .16, .06, .3, { tint: 0x55534e })
    kit.glow(at, .05, bulb, .6)
    kit.shine(at.clone().setY(1.26), 2.4, .08, warm, down)
  }
  // Below the two beams in the middle of the bridge.
  const { x0, x1, bottom } = bridgeRoof
  for (const z of bridgeBeams.slice(1, 3)) kit.lantern((x0 + x1) / 2, upstairs + 2.12, z, bottom - .2, 2.6)
  // On both sides of the way to B, then on a pier of the kiln and beside the hall.
  for (const [z, lean] of [[165, 1], [197, -1]] as const) kit.crook(mx(418), 3.95, mz(z), 1.6, lean, 2.8, .23)
  for (const [x, z, nx, nz, y] of [[406, 82, -1, 0, 5.15], [591, 439, 0, -1, 5.35]] as const) {
    kit.arm(new Frame(kit.fabric, mx(x), mz(z), [nx, nz]), 0, y, .5, 2.8, .23)
  }
}

// Whether something grows behind a wall that hides its foot, clear of the
// tiles on top.
const hidden = ({ x, y, z }: Vector3) => [[-.45, 0], [.45, 0], [0, -.45], [0, .45]].every(([dx, dz]) =>
  filled(solids, { x: x + dx!, y: y + .1, z: z + dz! }))

// Creepers, groves behind the garden walls, and weeds along the foot of them.
function greenery(kit: Kit, fronts: readonly Front[]) {
  for (const e of eaves) {
    const f = new Frame(kit.fabric, ...e.a, e.normal)
    if (e.kind === 'bank') {
      // Rough grass hangs over the cut, with bamboo rooted behind it.
      const { between, pick } = choices(e.a[0], e.a[1])
      for (let u = .1; u < e.length; u += between(.3, .55)) {
        const size = between(.5, .9)
        card(kit, 'grass', f.at(u, e.top - .1, between(-.3, .02)), size * 1.5, size, facing(f.yaw + between(-.5, .5), between(-.1, .35)),
          { tint: pick([0xc9d0b2, 0xb8c39c, 0xd5cfa4]), sway: .2, normal: new Vector3(0, 1, 0) })
      }
      for (let u = between(.5, 2); u < e.length; u += between(2.6, 4.6)) {
        const at = f.at(u, 0, -between(.9, 1.6))
        bamboo(kit, at.x, e.top - .3, at.z, 6, .6, between(4.4, 6.4), -Math.atan2(f.out.z, f.out.x), hidden)
      }
      continue
    }
    if (e.kind !== 'wall' || e.length < 1.6) continue
    const { chance, between, next } = choices(e.a[0] + 3, e.a[1])
    // Nothing grows on a wall with neither ground nor a roof at its foot.
    const p = f.at(e.length / 2, e.top, .3)
    if (!solids.some(s => Math.abs(surfaceAt(s, p)) <= e.top + .00001)) continue
    if (chance(.6) && lookAt(p.x, p.z, e.normal)?.finish !== 'board') {
      const from = e.length * between(0, .4)
      creeper(kit, f, from, Math.min(e.length - .3, from + between(1.5, 5)), e.top + .08, between(1.1, 2.3))
    }
    if (e.depth > 2.2) for (let u = next() * 2; u < e.length; u += between(2.2, 4.2)) {
      const at = f.at(u, 0, -between(1.3, 2))
      bamboo(kit, at.x, e.top - 2, at.z, 7, .7, between(6, 8), -Math.atan2(f.out.z, f.out.x), hidden)
    }
  }
  const wild = new Set(['south', 'woodLane', 'southWest', 'pit', 'packing', 'garden', 'shards', 'backAlley', 'alley', 'lowerYard',
    'wellCourt', 'north', 'b', 'highWalk'])
  for (const w of fronts) {
    if (!wild.has(w.zone)) continue
    const { chance, between, pick } = choices(w.frame.at(0, 0, 0).x, w.frame.at(0, 0, 0).z + 1)
    for (let u = between(.1, .6); u < w.length - .15; u += between(.35, 1.5)) {
      const y = w.ground(u)
      if (!w.clear(u - .15, u + .15, y + .05, y + .5, .3) || chance(.4)) continue
      // Clumps overlap, so each has a plane of its own.
      const p = w.frame.at(u, y, .1 + .04 * (7.3 * u % 1))
      const size = between(.3, .62)
      if (chance(.8)) card(kit, 'grass', p, size * 1.4, size, facing(w.frame.yaw + between(-.3, .3), -.12),
        { tint: pick([0xc9d0b2, 0xb8c39c, 0xd5cfa4]), sway: .1, normal: new Vector3(0, 1, 0) })
      else plant(kit, pick(['fern', 'sprig']), p.x, y, p.z, size, 2, 0xd5dcc2)
    }
  }
}

// The rain has swept leaves together under the trees and along the walls.
function leaves(kit: Kit, fronts: readonly Front[]) {
  // Leaves of one drift lie on those of another, each in a plane of its own.
  let height = 0
  for (const { kind, solid: s } of props) {
    if (kind !== 'tree') continue
    const { between } = choices(s.x0, s.z0)
    for (let i = 0; i < 9; i++) {
      const [x, z] = [s.x0 + between(-3.2, 3.6), s.z0 + between(-3.2, 3.6)]
      const y = floorAt(solids, { x, y: s.bottom + .3, z }, 0)
      if (Math.abs(y - s.bottom) < .05) litter(kit, x, y + height, z, between(.9, 1.7))
      height += .001
    }
  }
  for (const w of fronts) {
    const start = w.frame.at(0, 0, 0)
    const { between, chance } = choices(start.x + 9, start.z)
    for (let u = between(.4, 3); u < w.length - .5; u += between(2.5, 6)) {
      if (chance(.45) || Math.abs(w.ground(u - .4) - w.ground(u + .4)) > .02
        || !w.clear(u - .5, u + .5, w.ground(u) + .02, w.ground(u) + .6, 1.1)) continue
      const p = w.frame.at(u, 0, between(.4, .6))
      litter(kit, p.x, w.ground(u), p.z, between(.6, 1.05))
    }
  }
}

function sign(group: Group, material: Material, at: Vector3, size: number, yaw: number, pitch = 0) {
  const mesh = new Mesh(new PlaneGeometry(size, size), material)
  mesh.static = true
  mesh.receiveShadow = true
  mesh.position.copy(at)
  mesh.rotation.set(pitch, yaw, 0, 'YXZ')
  group.add(mesh)
}

// The device can be planted anywhere inside these painted lines.
function markings(kit: Kit) {
  const { fabric, skins } = kit
  for (const site of ['a', 'b'] as const) {
    const court = courts[site]
    const y = sites[site].y + .006
    const tint = site === 'a' ? 0xe0632f : 0x2f7fb0
    court.forEach(([x, z], i) => {
      const [nx, nz] = court[(i + 1) % court.length]!
      const length = Math.hypot(nx - x, nz - z)
      const count = Math.round(length / .9)
      const f = new Frame(fabric, x, z, [(nz - z) / length, -(nx - x) / length])
      const turn = f.right.x * (nx - x) + f.right.z * (nz - z) > 0 ? 1 : -1
      for (let k = 0; k < count; k++) {
        const u = turn * length * (k + .5) / count
        const at = f.at(u, y + .3, 0)
        if (floorAt(solids, at, 0) > y + .1) continue
        f.fabric.quad(skins.paint, f.at(u - .3, y, .05), f.at(u + .3, y, .05), f.at(u - .3, y, -.05), f.at(u + .3, y, -.05),
          { tint, cast: false, grain: 4 })
      }
    })
  }
}

// The rings on the ground and letters on the walls that point the way.
export function letters(fronts: readonly Front[]) {
  const group = new Group()
  sign(group, stencil('A', true), new Vector3(mx(640), sites.a.y + .006, mz(513)), 3.6, 0, -Math.PI / 2)
  sign(group, stencil('B', true), new Vector3(mx(372), sites.b.y + .006, mz(152)), 3.6, Math.PI / 2, -Math.PI / 2)

  // Each letter takes the free stretch of wall that is nearest to the spot
  // where it helps most. Its wall may be slanted, so the letter turns with it.
  const marks = { a: stencil('A'), b: stencil('B') }
  for (const [site, x, z, nx, nz] of [
    ['a', 595, 531, 1, 0], ['a', 531, 401, 0, 1], ['a', 560, 568, 0, 1], ['a', 672, 401, 0, 1],
    ['b', 397, 300, 0, 1], ['b', 456, 236, -1, 0], ['b', 366, 385, -1, 0], ['b', 512, 190, 0, -1],
  ] as const) {
    let best: { cost: number, at: Vector3, yaw: number } | undefined
    for (const w of fronts) {
      if (w.frame.out.x * nx + w.frame.out.z * nz < .9) continue
      for (let u = 1; u < w.length - 1; u += .25) for (const lift of [1.75, 2.6, 3.4]) {
        const y = w.ground(u) + lift
        const at = w.frame.at(u, y, .012)
        const cost = Math.hypot(at.x - mx(x), at.z - mz(z)) + .3 * lift
        const free = y + .95 < w.top - .3 && w.clear(u - .9, u + .9, y - .9, y + .9, .3) &&
          !w.taken.some(([u0, u1, y0, y1]) => u + .92 > u0 && u - .92 < u1 && y + .92 > y0 && y - .92 < y1)
        if (free && cost < (best?.cost ?? 9)) best = { cost, at, yaw: w.frame.yaw }
      }
    }
    if (best) sign(group, marks[site], best.at, 1.7, best.yaw)
  }
  return group
}

export function extras(kit: Kit, fronts: readonly Front[]) {
  wires(kit, fronts)
  lights(kit, fronts)
  greenery(kit, fronts)
  leaves(kit, fronts)
  markings(kit)
}
