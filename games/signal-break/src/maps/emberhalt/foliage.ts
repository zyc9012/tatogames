import { Euler, Matrix4, QuadraticBezierCurve3, Quaternion, Vector3 } from 'three'
import { trace } from '../../simulation/collision.ts'
import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import { bark } from '../flora.ts'
import { topAt } from '../geometry.ts'
import type { Kit } from './details.ts'
import { ceilingOver, groundAt, wallNear } from './faces.ts'
import { garden, solids, trees } from './layout.ts'
import { letters, letterSize } from './marks.ts'
import { glazed, type Glazed } from './openings.ts'
import { m, scale, streets } from './plan.ts'

// Cells of the autumn atlas, four to a row from the top left.
const cells = [
  'maple1', 'maple2', 'maple3', 'maple4', 'ginkgo1', 'ginkgo2', 'ginkgo3', 'amber1',
  'ivy1', 'ivy2', 'ivy3', 'tree1', 'tree2', 'tree3', 'fallen1', 'fallen2',
] as const
type Leaf = typeof cells[number]
const up = new Vector3(0, 1, 0)
const golden = Math.PI * (3 - Math.sqrt(5))

function cell(name: Leaf, u: number, v: number): [number, number] {
  const id = cells.indexOf(name)
  return [(id % 4 + .006 + u * .988) / 4, (3 - Math.floor(id / 4) + .006 + v * .988) / 4]
}

const facing = (yaw: number, pitch = 0, roll = 0) => new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'))

// A flat cutout round its middle. A crown lights all of its leaves alike, not
// each by its own flat side.
function card({ fabric, skins }: Kit, name: Leaf, at: Vector3, size: number, turn: Quaternion,
  { tint = 0xffffff, sway = 0, normal, cast = true }: { tint?: number, sway?: number, normal?: Vector3, cast?: boolean } = {}) {
  fabric.sheet(skins.foliage, 2, 2, (column, row, p, n) => {
    p.set((column - .5) * size, (row - .5) * size, 0).applyQuaternion(turn).add(at)
    n.set(0, 0, 1).applyQuaternion(turn)
    if (normal) n.lerp(normal, .82).normalize()
    return cell(name, column, row)
  }, { tint, sway, cast })
}

interface Kind {
  leaves: readonly Leaf[]
  tints: readonly number[]
  // Its crown: half its width and where it begins, as shares of its height.
  wide: number
  bole: number
  bark: number
  // How steeply the limbs rise, and how round the crown is at its top.
  rise: number
  taper: number
}
const maple = { leaves: ['maple1', 'maple2', 'maple3', 'maple4'], wide: .46, bole: .26, bark: 0x6f6258, rise: .55, taper: .25 } as const
const kinds = {
  red: { ...maple, tints: [0xffffff, 0xf4e6e2, 0xe6d2cc] },
  scarlet: { ...maple, tints: [0xffffff, 0xfff0dc, 0xffe2c4] },
  orange: { ...maple, leaves: ['amber1', 'amber1', 'maple2'], tints: [0xffffff, 0xffeedd, 0xf0e0d0], wide: .42 },
  gold: {
    leaves: ['ginkgo1', 'ginkgo2', 'ginkgo3'], tints: [0xffffff, 0xfff4dc, 0xeee6cc],
    wide: .31, bole: .22, bark: 0x8a8074, rise: .95, taper: .55,
  },
} satisfies Record<string, Kind>
export type TreeKind = keyof typeof kinds

// A limb tapers along a curve. The picture of the bark runs up and down by turns.
function limb({ fabric, skins }: Kit, path: readonly Vector3[], r0: number, r1: number, tint: number, sides = 7) {
  const place = new Matrix4(), turn = new Quaternion()
  fabric.sheet(skins.leaf, sides + 1, path.length, (column, row, p, n) => {
    const at = path[row]!, next = path[Math.min(path.length - 1, row + 1)]!, last = path[Math.max(0, row - 1)]!
    turn.setFromUnitVectors(up, next.clone().sub(last).normalize())
    place.makeRotationFromQuaternion(turn)
    const a = 2 * Math.PI * column / sides, r = r0 + (r1 - r0) * row / (path.length - 1)
    n.set(Math.cos(a), 0, -Math.sin(a)).applyMatrix4(place)
    p.copy(at).addScaledVector(n, r * (1 + .1 * Math.sin(a * 3 + row)))
    return bark(column / sides, row % 2)
  }, { tint })
}

// A trunk that forks into limbs, whose twigs end in sprays of leaves all over
// the crown.
function tree(kit: Kit, x: number, y: number, z: number, high: number, kind: Kind) {
  const { leaves, tints, wide, bole, bark: tone, rise, taper } = kind, { between, pick, next } = choices(x, z)
  const root = new Vector3(x, y - .1, z)
  const lean = new Vector3(between(-.05, .05), 0, between(-.05, .05)).multiplyScalar(high)
  const at = (t: number) => root.clone().addScaledVector(lean, t * t).setY(y - .1 + high * t)
  const thick = high * .024
  limb(kit, [root, root.clone().setY(y + .25), at(bole * .55), at(bole), at(.5), at(.66)], thick * 1.45, thick * .25, tone, 9)

  // Leaves grow in clumps with gaps between them. The clumps are spread over
  // the crown by the golden angle, and the sprays over each clump.
  const crown = at(bole + (1 - bole) * .42), tall = high * (1 - bole) * .56, half = high * wide
  const clumps = Math.round(15 + high)
  const shell = Array.from({ length: clumps }, (_, i) => {
    const v = 1 - 1.86 * (i + .5) / clumps, a = i * golden + between(-.35, .35), depth = between(.55, .94)
    const ring = Math.sqrt(1 - v * v) * (1 - taper * Math.max(0, v)) * half * depth
    const middle = new Vector3(Math.cos(a) * ring, v * tall * depth, Math.sin(a) * ring).add(crown), r = high * between(.10, .155)
    return Array.from({ length: Math.round(between(7, 11)) }, (_, k) => {
      const w = 1 - 1.7 * (k + .5) / 10, b = k * golden + a, s = Math.sqrt(1 - w * w)
      return new Vector3(Math.cos(b) * s * r, w * r * .62, Math.sin(b) * s * r).add(middle)
    })
  }).flat()
  const limbs = Array.from({ length: 11 }, (_, i) => {
    const a = i * golden + between(-.3, .3), v = between(-.25, .75)
    const start = at(bole * between(.8, 1) + (1 - bole) * .36 * Math.max(0, v))
    const tip = new Vector3(Math.cos(a) * half * .78, v * tall * .8, Math.sin(a) * half * .78).add(crown)
    const knee = start.clone().lerp(tip, .45)
    knee.y += high * .05 * (rise - .4)
    const path = new QuadraticBezierCurve3(start, knee, tip).getPoints(3)
    limb(kit, path, thick * between(.42, .6), thick * .12, tone, 5)
    return path
  })
  for (const [i, p] of shell.entries()) {
    const outward = p.clone().sub(crown).divide(new Vector3(half, tall, half)).setY((p.y - crown.y) / tall + .35).normalize()
    // Every other spray hangs on a twig that one can see between the leaves.
    if (i % 3 === 0) {
      const joint = limbs.flat().reduce((best, q) => q.distanceToSquared(p) < best.distanceToSquared(p) ? q : best)
      const bow = joint.clone().lerp(p, .5)
      bow.y += .06
      if (joint.distanceTo(p) < high * .3) limb(kit, [joint, bow, p], thick * .13, thick * .04, tone, 3)
    }
    const size = high * between(.135, .195), turn = facing(next() * 6.28, between(-.75, .75), next() * 6.28)
    card(kit, pick(leaves), p, size, turn, { sway: .55, tint: pick(tints), normal: outward })
  }
}

// Virginia creeper over a wall: thick at its root, ragged where it ends, and
// never in front of a window or a letter.
type Creeper = readonly [x0: number, z0: number, x1: number, z1: number, base: number, low: number, high: number, share: number]
const creepers: readonly Creeper[] = [
  [333, 358, 333, 300, 1.8, 2.35, 7.2, 1], [49, 236, 49, 150, 1.65, 2.3, 6.9, .9], [592, 74, 592, 28, 3.6, 2.5, 7, .9],
  [307, 658, 333, 658, 3.5, 2.6, 7.3, 1], [439, 619, 439, 520, 1.8, 2.5, 7.8, .9], [630, 322, 630, 211, 0, 2.35, 7.6, .8],
  [70, 560, 70, 470, 1.65, 2.3, 6.6, .85], [488, 631, 488, 656, 1.8, 2.6, 7, 1], [555, 594, 555, 617, 1.8, 2.5, 7, 1],
]

function creeper(kit: Kit, [x0, z0, x1, z1, base, low, high, share]: Creeper, seed: number) {
  const dx = m(x1 - x0), dz = m(z1 - z0), length = Math.hypot(dx, dz)
  const f = new Frame(kit.fabric, m(x0), m(z0), [-dz / length, dx / length]), corner = f.at(0, 0, 0)
  const { between, pick } = choices(seed * 3.7 + x0, z0)

  // What has to stay clear on this wall, by its place along it.
  const painted = letters.map(([, x, z, y, nx, nz]): Glazed =>
    ({ x: m(x), z: m(z), y: y - letterSize / 2, width: letterSize, height: letterSize, normal: [nx, nz] }))
  const clear = [...glazed, ...painted].flatMap(w => {
    const from = new Vector3(w.x, 0, w.z).sub(corner), same = w.normal[0] * f.out.x + w.normal[1] * f.out.z > .95
    return same && Math.abs(from.dot(f.out)) < .9 ? [{ ...w, u: from.dot(f.right) }] : []
  })
  const free = (u: number, y: number, r: number) =>
    clear.every(w => Math.abs(u - w.u) > w.width / 2 + r || y > w.y + w.height + r || y < w.y - r)
  // Leaves follow the wall over its small steps but do not reach round its corners.
  const wall = (u: number, y: number, r: number) => {
    const outs = [-r, 0, r].map(s => {
      const p = f.at(u + s, y, 0)
      return wallNear(p.x, y, p.z, [f.out.x, f.out.z]) ?? Infinity
    })
    return Math.max(...outs) - Math.min(...outs) < .2 ? Math.max(...outs) : undefined
  }

  // Two or three roots, each with a fan of its own, where the wall is flat from
  // the ground up.
  const plants = Math.max(1, Math.round(length / 5.5)), step = .46
  const roots = Array.from({ length: plants }, (_, i) => {
    for (let k = 0; k < 24; k++) {
      const u = length * (i + between(.1, .9)) / plants, out = wall(u, base + low, .2)
      if (out === undefined) continue
      const p = f.at(u, 0, out + .1), foot = groundAt(p.x, p.z, base + low)
      const path = [foot + .3, base + low - .6, base + low + .2, base + low + 1]
      if (path.every(y => free(u, y, .2) && Math.abs((wall(u, y, .2) ?? Infinity) - out) < .01)) return [{ u, out, foot }]
    }
    return []
  }).flat()
  let layer = 0
  for (let y = base + low; y < base + high; y += step) for (let u = .1; u < length; u += step) {
    const [p, q] = [u + between(-.2, .2), y + between(-.2, .2)], t = (q - base - low) / (high - low)
    const near = Math.min(...roots.map(r => Math.abs(p - r.u)))
    const reach = (1.1 + 2.7 * Math.sin(Math.PI * Math.min(1, .2 + .62 * t))) * share
    if (near + between(-.5, .5) > reach || t + between(0, .35) > 1.02 || p < .2 || p > length - .2) continue
    const fringe = near > reach - .8 || t > .78, size = fringe ? between(.7, .95) : between(.95, 1.25)
    const out = wall(p, q, size * .3)
    if (out === undefined || !free(p, q, size * .33)) continue

    // They grow over the string course. No two patches lie in one plane, and
    // all leaves hang with their tips down.
    layer = (layer + 1) % 9
    const leaf = pick<Leaf>(fringe ? ['ivy3', 'ivy3', 'ivy2'] : ['ivy1', 'ivy2', 'ivy1'])
    const turn = facing(f.yaw + between(-.07, .07), between(-.08, .02), between(-.6, .6))
    card(kit, leaf, f.at(p, q, out + .075 + .0085 * layer), size, turn,
      { tint: pick([0xe8a49c, 0xd8948e, 0xf4b8a6, 0xc88482]), sway: .05, normal: f.out })
  }
  // Bare stems climb to the first leaves.
  for (const { u, out, foot } of roots) for (let k = 0; k < 4; k++) {
    const path = Array.from({ length: 8 }, (_, i) =>
      f.at(u + (k - 1.5) * .035 * i + (i ? between(-.07, .07) : 0), foot + (base + low + .9 - foot) * i / 7, out + .02))
    limb(kit, path, between(.014, .026), .007, 0x6b5a4c, 4)
  }
}

// Fallen leaves drift against the walls and lie thick under the trees.
function drifts(kit: Kit) {
  const { between, chance, next, pick } = choices(17, 4)
  const lay = (x: number, z: number, size: number, thick: boolean) => {
    const y = groundAt(x, z, 9)
    if (y < -1.4 || y > 5 || ceilingOver(x, z, y + .1) !== undefined) return
    const s = streets.find(o => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && Math.abs(topAt(o, x, z) - y) < .01)
    // Flat cutouts need level ground or one even slope below all of their corners.
    const r = size * .5
    const even = s && [[-r, -r], [r, -r], [-r, r], [r, r]].every(([a, b]) =>
      Math.abs(groundAt(x + a!, z + b!, 9) - topAt(s, x + a!, z + b!)) < .012)
    if (!even) return
    const normal = new Vector3(-s.dx, 1, -s.dz).normalize()
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal).multiply(facing(0, 0, next() * 6.28))
    card(kit, thick ? 'fallen1' : 'fallen2', new Vector3(x, y + between(.006, .02), z), size, turn,
      { normal, cast: false, tint: pick([0xffffff, 0xe8ded2, 0xd6c8ba]) })
  }

  // The corners of the streets, found by looking for a wall close by.
  for (let i = 0; i < 9000; i++) {
    const s = streets[Math.floor(next() * streets.length)]!
    const x = s.x0 + next() * (s.x1 - s.x0), z = s.z0 + next() * (s.z1 - s.z0), px = x / scale, pz = z / scale
    const leafy = (px > 330 && pz > 110 && pz < 520) || (px > 40 && pz > 560) || px > 560 || (px < 220 && pz > 430) ? 1 : .55
    const a = next() * 6.28, way = { x: Math.cos(a), y: 0, z: Math.sin(a) }
    const near = trace(solids, { x, y: topAt(s, x, z) + .3, z }, way, 0, 1.5)
    const clump = Math.sin(px * .061 + 1.3) * Math.sin(pz * .053 + .4) + .5 * Math.sin(px * .17) * Math.sin(pz * .15)
    if (near ? !chance(.30 * leafy * (1 + clump)) : !chance(.045 * leafy * (1 + clump))) continue
    lay(x, z, between(.9, 1.7), near !== undefined && chance(.72))
  }
  for (const { x, z, high } of trees) for (let i = 0; i < 26; i++) {
    const a = next() * 6.28, r = high * .75 * Math.sqrt(next()) + .4
    lay(x + Math.cos(a) * r, z + Math.sin(a) * r, between(1.1, 1.9), chance(.7))
  }
}

export function foliage(kit: Kit) {
  for (const { x, y, z, high, kind } of [...trees, ...garden]) tree(kit, x, y, z, high, kinds[kind])
  for (const [i, place] of creepers.entries()) creeper(kit, place, i)
  drifts(kit)
}
