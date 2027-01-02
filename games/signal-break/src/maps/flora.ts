import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Model } from './bodies.ts'
import { choices } from './choices.ts'
import type { Frame } from './fabric.ts'
import type { Kit as Any } from './kit.ts'

type Kit = Any<never>

// Cells of the leaf atlas, four to a row from the top left.
const cells = {
  crownA: 0, crownB: 1, crownC: 2, bush: 3, sprig: 4, fern: 5, arum: 6, money: 7, bambooSide: 8, bambooHang: 9, vine: 10, grass: 11,
  bark: 12, culm: 13, litter: 14,
}
export type Leaf = keyof typeof cells

function cell(name: Leaf, u: number, v: number): [number, number] {
  const id = cells[name]
  return [(id % 4 + .006 + u * .988) / 4, (3 - Math.floor(id / 4) + .006 + v * .988) / 4]
}

const up = new Vector3(0, 1, 0)
export const bark = (u: number, v: number) => cell('bark', u, v)

// A flat cutout hung from its lower edge or centre. Light it by the crown it
// belongs to, not by its own flat side.
export function card(kit: Kit, name: Leaf, at: Vector3, w: number, h: number, turn: Quaternion,
  { tint = 0xffffff, sway = 0, from = 0, normal }:
{ tint?: number, sway?: number, from?: number, normal?: Vector3 } = {}) {
  kit.fabric.sheet(kit.skins.leaf, 2, 2, (column, row, p, n) => {
    p.set((column - .5) * w, (row + from) * h, 0).applyQuaternion(turn).add(at)
    n.set(0, 0, 1).applyQuaternion(turn)
    if (normal) n.lerp(normal, .8).normalize()
    return cell(name, column, row)
  }, { tint, sway })
}

export const facing = (yaw: number, pitch = 0, roll = 0) => new Quaternion().setFromAxisAngle(up, yaw)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll))

// A few crossed cards for a plant that is wider than a single leaf.
export function plant(kit: Kit, name: Leaf, x: number, base: number, z: number, size: number, count = 3, tint = 0xffffff) {
  const { between } = choices(x, z)
  const start = between(0, Math.PI)
  for (let i = 0; i < count; i++) {
    const s = size * between(.85, 1.1)
    card(kit, name, new Vector3(x, base - .02 * s, z), s, s, facing(start + Math.PI * i / count + between(-.2, .2), between(-.12, .12)),
      { tint, sway: .35, normal: up })
  }
}

// One leaf as a bent strip. It starts at an angle above the ground, bows over
// by another and tapers, so that a plant looks right from above as well. Its
// front looks up, and plain green from the atlas gives its colour.
interface Blade {
  long: number
  wide: number
  lift: number
  bow: number
  tint: number
  // Broad leaves swell in the middle and fold along it. Grass has neither.
  broad?: boolean
}

function blade(kit: Kit, at: Vector3, yaw: number, { long, wide, lift, bow, tint, broad = false }: Blade) {
  const rows = 4, columns = broad ? 3 : 2
  const out = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), across = new Vector3(Math.sin(yaw), 0, Math.cos(yaw))
  kit.fabric.sheet(kit.skins.leaf, columns, rows, (column, row, p, n) => {
    const t = row / (rows - 1), side = 2 * column / (columns - 1) - 1, angle = lift - bow * t
    const half = wide / 2 * (broad ? Math.sin(Math.PI * (.12 + .86 * t)) : 1 - .85 * t)
    p.copy(at).addScaledVector(out, long * (Math.sin(lift) - Math.sin(angle)) / bow).addScaledVector(across, side * half)
    p.y += long * (Math.cos(angle) - Math.cos(lift)) / bow + (broad ? .3 * half * Math.abs(side) : 0)
    n.copy(up).multiplyScalar(Math.cos(angle)).addScaledVector(out, -Math.sin(angle)).addScaledVector(across, broad ? -.3 * side : 0)
    // Thin blades share the light of the ground they stand on.
    n.lerp(up, broad ? .3 : .85).normalize()
    return cell('culm', .3 + .1 * side, .68 + .08 * t)
  }, { tint, sway: 0 })
}

// Leaves all round a middle, within a wedge if the plant stands at a wall.
function rosette(kit: Kit, x: number, y: number, z: number, count: number, facing: number | undefined, leaf: (i: number) => Blade) {
  const { between } = choices(x, z)
  const turn = between(0, 2 * Math.PI)
  for (let i = 0; i < count; i++) {
    // The golden angle never lets two leaves lie in one line.
    const free = turn + i * 2.39996 + between(-.25, .25)
    const yaw = facing === undefined ? free : facing + 1.75 * Math.sin(free)
    blade(kit, new Vector3(x + .012 * Math.cos(yaw), y - .004, z - .012 * Math.sin(yaw)), yaw, leaf(i))
  }
}

// Grass out of a crack. `facing` is the direction away from a wall.
export function tuft(kit: Kit, x: number, y: number, z: number, size: number, facing?: number) {
  const { between, chance, pick } = choices(z, x)
  rosette(kit, x, y, z, Math.round(between(10, 15)), facing, () => ({
    long: size * between(.55, 1), wide: between(.006, .01), lift: between(.95, 1.5), bow: between(.35, 1.25),
    tint: chance(.16) ? 0xf0dfb0 : pick([0xd6dfb8, 0xc6d1a8, 0xe2e8c8]),
  }))
}

// A flat weed such as plantain.
export function weed(kit: Kit, x: number, y: number, z: number, size: number, facing?: number) {
  const { between, pick } = choices(z, x)
  rosette(kit, x, y, z, Math.round(between(7, 10)), facing, () => ({
    long: size * between(.6, 1), wide: size * between(.26, .34), lift: between(.3, .75), bow: between(.3, .8),
    tint: pick([0xb0c09a, 0xa2b38c, 0xbecba6]), broad: true,
  }))
}

// A bird's nest fern: young leaves stand in the middle, older ones hang out.
export function fern(kit: Kit, x: number, y: number, z: number, size: number, facing?: number) {
  const { between, pick } = choices(z, x)
  const count = Math.round(between(9, 12))
  rosette(kit, x, y, z, count, facing, i => {
    const age = 1 - i / count
    return {
      long: size * (.55 + .4 * age) * between(.85, 1.1), wide: size * between(.13, .17), lift: 1.35 - .75 * age + between(-.1, .1),
      bow: .7 + .8 * age + between(-.15, .15), tint: pick(age < .4 ? [0xc2d2a2, 0xb4c694] : [0x98ae88, 0x8aa27c, 0xa4b68e]), broad: true,
    }
  })
}

// Leaves that the rain brought down, flat on the paving.
export function litter(kit: Kit, x: number, y: number, z: number, size: number) {
  const { between } = choices(x, z)
  card(kit, 'litter', new Vector3(x, y + .012, z), size, size, facing(between(0, 6.28), -Math.PI / 2), { from: -.5, normal: up })
}

// The bare trunk is modelled. Clusters of twigs fill out its boughs.
export function tree(kit: Kit, { x, y, z, yaw, scale: size }: Model) {
  const { between, pick, next } = choices(z, x)
  const scale = size as number
  const place = new Matrix4().compose(new Vector3(x, y, z), facing(yaw), new Vector3(scale, scale, scale))
  const boughs = kit.piece('Boughs')
  kit.fabric.add(kit.skins.leaf, kit.piece('Stem').geometry, place.clone().multiply(kit.piece('Stem').scale),
    { tint: 0xb9b2a4, unwrap: bark })
  kit.fabric.add(kit.skins.leaf, boughs.geometry, place.clone().multiply(boughs.scale), { tint: 0xb9b2a4, unwrap: bark })

  // Spread the clusters evenly along the outer boughs.
  const position = boughs.geometry.getAttribute('position')
  const points = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(boughs.scale))
    .filter(p => p.y > 1.7)
  const chosen = [points[Math.floor(next() * points.length)]!]
  const gap = points.map(p => p.distanceToSquared(chosen[0]!))
  while (chosen.length < 62) {
    const far = gap.indexOf(Math.max(...gap))
    chosen.push(points[far]!)
    points.forEach((p, i) => { gap[i] = Math.min(gap[i]!, p.distanceToSquared(points[far]!)) })
  }
  const crown = new Vector3(.2, 3.1, .45)
  for (const p of chosen) {
    const outward = p.clone().sub(crown).setY((p.y - crown.y) * .8 + .5).normalize()
    for (let i = 0; i < 2; i++) {
      const at = p.clone().addScaledVector(outward, between(-.05, .22)).applyMatrix4(place)
      const size = scale * between(.72, .98)
      card(kit, pick(['crownA', 'crownB', 'crownC'] as const), at, size, size, facing(next() * 6.28, between(-.7, .7), next() * 6.28),
        { sway: .6, from: -.5, normal: outward.clone().applyAxisAngle(up, yaw) })
    }
  }
}

// Bent culms with drooping sprays, for the groves behind the walls. Where a
// culm is not rooted, as beyond a corner, it stays away.
export function bamboo(kit: Kit, x: number, base: number, z: number, count: number, spread: number, height: number, lean: number,
  rooted: (foot: Vector3) => boolean) {
  const { fabric, skins } = kit
  const { between, chance } = choices(x, z)
  for (let i = 0; i < count; i++) {
    const [px, pz] = [x + between(-spread, spread), z + between(-spread, spread)]
    const tall = height * between(.72, 1.08)
    const way = lean + between(-1.2, 1.2)
    const bend = tall * between(.1, .24)
    const radius = between(.026, .04)
    const at = (t: number) => new Vector3(px + Math.cos(way) * bend * t ** 2.4, base + tall * t * (1 - .06 * t),
      pz + Math.sin(way) * bend * t ** 2.4)
    if (!rooted(at(0))) continue
    const steps = 6
    for (let j = 0; j < steps; j++) {
      const [a, b] = [at(j / steps), at((j + 1) / steps)]
      const turn = new Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize())
      const length = a.distanceTo(b)
      fabric.sheet(skins.leaf, 6, 2, (column, row, p, n) => {
        const angle = 2 * Math.PI * column / 5
        const r = radius * (1 - .13 * (j + row))
        n.set(Math.cos(angle), 0, -Math.sin(angle)).applyQuaternion(turn)
        p.set(0, row * length, 0).applyQuaternion(turn).add(a).addScaledVector(n, r)
        return cell('culm', column / 5, row)
      }, { tint: 0xd8dcc8, sway: .1 * j })
    }
    for (let t = .36; t < 1.02; t += .085) {
      const p = at(Math.min(1, t))
      const yaw = between(0, 6.28)
      const size = between(.75, 1.15)
      const side = chance(.55)
      const normal = new Vector3(Math.sin(yaw), .9, Math.cos(yaw)).normalize()
      card(kit, side ? 'bambooSide' : 'bambooHang', p, size, size, facing(yaw, between(-.35, .35)), {
        tint: chance(.2) ? 0xd8d69a : 0xc3cfae, sway: .5 + .5 * t, from: side ? -.6 : -.96, normal,
      })
    }
  }
}

// Creeper hanging from the top of a wall, in overlapping curtains.
export function creeper(kit: Kit, f: Frame, u0: number, u1: number, top: number, drop: number) {
  const start = f.at(u0, top, 0)
  const { between } = choices(start.x, start.z)
  const turn = facing(f.yaw)
  // It clears the bricks below the coping, and no two curtains share a plane.
  let out = .1
  for (let u = u0; u < u1; u += between(.5, .8)) {
    const h = drop * between(.55, 1.1)
    const w = between(1, 1.5)
    card(kit, 'vine', f.at(Math.min(u1, u + w * .3), top - h + .12, out), w, h, turn, { sway: .12, tint: 0xe6ead6 })
    out = out > .14 ? .1 : out + .013
  }
}
