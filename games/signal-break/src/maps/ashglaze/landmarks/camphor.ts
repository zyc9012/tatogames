import { Matrix4, Vector3 } from 'three'
import { choices } from '../../choices.ts'
import { Frame } from '../../fabric.ts'
import { bark, card, facing, plant } from '../../flora.ts'
import type { Kit } from '../kit.ts'
import { camphor as bed } from '../layout.ts'

const up = new Vector3(0, 1, 0)
const granite = 0xd3d5d1
const scarlet = 0xb8402f
const wood = 0xe2d5c2

// Bark around a bent limb. The surface gives a point for an angle and a
// distance along it; normals follow from its neighbours.
function limb(kit: Kit, sides: number, rows: number, length: number, surface: (angle: number, t: number) => Vector3) {
  const mirror = (v: number) => 1 - Math.abs(v % 2 - 1)
  kit.fabric.sheet(kit.skins.leaf, sides + 1, rows, (column, row, p, n) => {
    const angle = 2 * Math.PI * column / sides
    const t = row / (rows - 1)
    p.copy(surface(angle, t))
    const around = surface(angle + .1, t).sub(surface(angle - .1, t))
    n.crossVectors(around, surface(angle, Math.min(1, t + .02)).sub(surface(angle, Math.max(0, t - .02)))).normalize()
    return bark(mirror(4 * column / sides), mirror(t * length / 1.7))
  }, { tint: wood })
}

function branch(kit: Kit, points: readonly Vector3[], thick: number, thin: number, sides: number) {
  const at = (t: number) => {
    const s = t * (points.length - 1)
    const i = Math.min(points.length - 2, Math.floor(s))
    return points[i]!.clone().lerp(points[i + 1]!, s - i)
  }
  const length = points.slice(1).reduce((sum, p, i) => sum + p.distanceTo(points[i]!), 0)
  limb(kit, sides, points.length, length, (angle, t) => {
    const way = at(Math.min(1, t + .05)).sub(at(Math.max(0, t - .05))).normalize()
    const side = new Vector3().crossVectors(way, Math.abs(way.y) > .9 ? new Vector3(1, 0, 0) : up).normalize()
    const other = new Vector3().crossVectors(side, way)
    const r = thick + (thin - thick) * t
    return at(t).addScaledVector(side, r * Math.cos(angle)).addScaledVector(other, r * Math.sin(angle))
  })
}

// A strip of cloth hung from a point, seen from both sides.
function ribbon(kit: Kit, at: Vector3, width: number, length: number, yaw: number, tint: number, sway = .5) {
  for (const side of [0, Math.PI]) {
    const turn = facing(yaw + side)
    kit.fabric.sheet(kit.skins.cloth, 2, 4, (column, row, p, n) => {
      const drop = 1 - row / 3
      p.set((column - .5) * width, -length * drop, .03 * Math.sin(5 * drop + yaw) * (side ? -1 : 1)).applyQuaternion(turn).add(at)
      n.set(0, 0, 1).applyQuaternion(turn)
      return [column * width / .55, row * length / 1.65]
    }, { tint, sway: sway * .5 })
  }
}

// An old tree that leans over the bend, full of ribbons that carry wishes. A
// small shrine shares its bed.
export function camphor(kit: Kit) {
  const { fabric, skins } = kit
  const { between, pick, chance } = choices(329, 365)
  const { x, z, ux, uz, width, halfDepth } = bed.leaf!
  const middle = new Vector3(x + ux * width / 2, bed.top - .12, z + uz * width / 2)
  // Towards the street, and along the wall behind the bed.
  const street = new Vector3(-uz, 0, ux).multiplyScalar(-1)
  const along = new Vector3(ux, 0, uz)
  const f = new Frame(fabric, middle.x, middle.z, [street.x, street.z])

  // The stone bed fills the space that stops players.
  const depth = 2 * halfDepth
  const high = bed.top - bed.bottom
  f.block(skins.stone, 0, bed.bottom + high / 2 - .06, 0, width - .04, high - .12, depth - .04, { ground: [bed.bottom, bed.bottom] }, 'bt')
  for (const side of [-1, 1]) {
    f.box(skins.stone, 0, bed.top - .05, side * (depth / 2 - .09), width, .11, .18, { tint: granite })
    f.box(skins.stone, side * (width / 2 - .09), bed.top - .05, 0, .18, .11, depth - .36, { tint: granite })
  }
  const soil = (u: number, o: number) => f.at(u, bed.top - .1, o)
  const [w, d] = [width / 2 - .1, depth / 2 - .1]
  fabric.quad(skins.mud, soil(-w, d), soil(w, d), soil(-w, -d), soil(w, -d), { tint: 0xc9b69e })

  const tall = 4.3
  const heart = (t: number) => middle.clone().addScaledVector(street, 1.2 * t ** 1.7 - .06)
    .addScaledVector(along, .3 * Math.sin(2.6 * t) - .1).setY(middle.y + tall * t)
  const girth = (angle: number, t: number) => {
    const ridges = 1 + .085 * Math.sin(3 * angle + 2.2 * t) + .045 * Math.sin(7 * angle - 4 * t) + .025 * Math.sin(12 * angle + 9 * t)
    const roots = .27 * Math.exp(-t * tall / .34) * (.55 + .45 * Math.cos(4 * angle + .6))
    return (.5 - .15 * t) * ridges + roots
  }
  const trunk = (angle: number, t: number) => heart(t).addScaledVector(along, Math.cos(angle) * girth(angle, t))
    .addScaledVector(street, Math.min(.92, girth(angle, t)) * Math.sin(angle) * (t < .1 ? .8 : 1))
  limb(kit, 26, 22, tall, trunk)

  // Boughs reach over the street and back across the roof.
  const tips: Vector3[] = []
  const wishes: Vector3[] = []
  const hooks: Vector3[] = []
  for (const [turn, start, length, rise, thick] of [
    [-1.15, .93, 4.5, 2.1, .23], [-.3, 1, 4.4, 2.7, .27], [.62, .95, 4.7, 2, .24], [1.75, .86, 3.7, 2.5, .2],
    [3.05, .98, 3, 3.1, .22], [-2.05, .88, 3.4, 2.6, .19],
  ] as const) {
    const way = street.clone().multiplyScalar(Math.cos(turn)).addScaledVector(along, Math.sin(turn))
    const side = new Vector3().crossVectors(way, up)
    const from = heart(start)
    const at = (t: number) => from.clone().addScaledVector(way, length * t).addScaledVector(side, .35 * Math.sin(4.2 * t + turn * 3))
      .add(new Vector3(0, rise * t ** .8 - .35 * t ** 3, 0))
    branch(kit, Array.from({ length: 9 }, (_, i) => at(i / 8)), thick, .045, 9)
    tips.push(at(1), at(.86))
    for (const [t, s] of [[.4, 1], [.52, -1], [.64, 1], [.76, -1], [.88, 1]] as const) {
      const root = at(t)
      const reach = between(.95, 1.6) * (1.25 - t * .5)
      const out = way.clone().multiplyScalar(.55).addScaledVector(side, s).normalize()
      const bend = (q: number) => root.clone().addScaledVector(out, reach * q).add(new Vector3(0, .55 * reach * q ** .8, 0))
      branch(kit, Array.from({ length: 5 }, (_, i) => bend(i / 4)), .062, .016, 6)
      tips.push(bend(1), bend(.62))
      wishes.push(bend(.55), bend(.8))
    }
    wishes.push(at(.35), at(.5), at(.7))
    // Those above the street carry a light each.
    if (Math.abs(turn) < 1.2) hooks.push(at(.42), at(.8))
  }
  const crown = middle.clone().addScaledVector(street, 1.4).setY(middle.y + tall + 1.4)
  for (const tip of tips) {
    const outward = tip.clone().sub(crown)
    outward.setY(outward.y * .8 + 1).normalize()
    for (let i = 0; i < 4; i++) {
      const at = tip.clone().addScaledVector(outward, between(-.1, .45)).addScaledVector(along, between(-.5, .5))
        .addScaledVector(street, between(-.5, .5))
      const size = between(1.35, 1.95)
      card(kit, pick(['crownA', 'crownB', 'crownC'] as const), at, size, size, facing(between(0, 6.28), between(-.8, .8), between(0, 6.28)),
        { tint: pick([0xf4f8e4, 0xe2ecca, 0xd3e2b8, 0xf6eec0]), sway: .55, from: -.5, normal: outward })
    }
  }

  // Lanterns make up for the sun and sky that the crown keeps from the street.
  hooks.forEach((hook, i) => {
    const y = bed.bottom + 3.75 + .32 * (i % 3)
    kit.lantern(hook.x, y, hook.z, hook.y, 4.2, .2, i % 2 ? 0xb4442c : 0xa8541f)
  })

  // Wishes on scarlet cloth, and a band around the trunk.
  for (const at of wishes) {
    if (chance(.2)) continue
    const length = between(.55, 1.15)
    const p = at.clone().add(new Vector3(between(-.1, .1), -.02, between(-.1, .1)))
    ribbon(kit, p, .075, length, between(0, 6.28), pick([scarlet, scarlet, 0xc9553c, 0xd08a3e]))
    if (chance(.4)) fabric.box(skins.board, p.x, p.y - length - .05, p.z, .07, .12, .014, { tint: 0xf0d9b2, cast: false }, between(0, 3))
  }
  for (const [low, high] of [[.255, .315], [.375, .4]] as const) {
    fabric.sheet(skins.cloth, 27, 2, (column, row, p, n) => {
      const angle = 2 * Math.PI * column / 26
      const t = row ? high : low
      n.copy(along).multiplyScalar(Math.cos(angle)).addScaledVector(street, Math.sin(angle))
      p.copy(trunk(angle, t)).addScaledVector(n, .018)
      return [angle, row * .4]
    }, { tint: scarlet, cast: false })
  }

  // The shrine: a stone house for the spirit of the tree, with its lights on.
  const [u, base] = [-.93, bed.top]
  f.box(skins.stone, u, base + .05, .06, .66, .1, .6, { tint: granite })
  f.block(skins.stone, u, base + .36, .02, .5, .52, .42, { tint: 0xe6e7e2, grain: 14 }, 'b')
  f.box(skins.stone, u, base + .65, .04, .72, .07, .64, { tint: granite })
  f.box(skins.roof, u, base + .72, .04, .56, .09, .48, { tint: 0x9aa3a6 })
  f.box(skins.roof, u, base + .8, .04, .5, .08, .12, { tint: 0x8b9396 })
  f.pane(skins.glow, u, base + .35, .236, .24, .32, { tint: 0xff9c46 })
  for (const side of [-1, 1]) {
    f.box(skins.stone, u + side * .15, base + .35, .24, .05, .38, .05, { tint: granite, cast: false })
    const p = f.at(u + side * .23, base + .12, .32)
    fabric.lathe(skins.glaze, new Matrix4().setPosition(p), [[.022, 0], [.022, .12], [.004, .125]], 7, { tint: scarlet, cast: false })
    kit.glow(p.clone().add(new Vector3(0, .15, 0)), .014, 0xffc27a, 1.8)
  }
  const censer = f.at(u, base + .1, .33)
  fabric.lathe(skins.glaze, new Matrix4().setPosition(censer), [[.03, 0], [.075, .03], [.08, .07], [.07, .072], [0, .06]], 12,
    { tint: 0x7fa595, cast: false })
  for (let i = 0; i < 3; i++) fabric.rod(skins.plank, censer.clone().add(new Vector3(0, .06, 0)),
    censer.clone().add(new Vector3((i - 1) * .02, .24, .008 * i)), .0035, { tint: scarlet, cast: false }, 4)
  kit.shine(f.at(u, base + .4, .4), .7, .08, [1, .5, .2], f.out.clone())
  for (const [k, size] of [[.35, .5], [.82, .6], [1.15, .55], [-.45, .4]] as const) {
    const p = f.at(k, 0, k > 1 ? 0 : .26)
    plant(kit, 'fern', p.x, bed.top - .1, p.z, size, 3, 0xdce6c4)
  }
}
