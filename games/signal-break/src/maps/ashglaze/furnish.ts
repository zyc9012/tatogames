import { Matrix4, Quaternion, Vector3 } from 'three'
import { spotOf, type Model, type Spot } from '../bodies.ts'
import { choices } from '../choices.ts'
import { crate } from '../crates.ts'
import { Frame } from '../fabric.ts'
import { heap, load, logSize, pile, shelves, stack, tub } from './bodies.ts'
import { plant, tree } from '../flora.ts'
import { timber } from './finishes.ts'
import type { Kit } from './kit.ts'
import { well } from './life.ts'
import { props, type PropKind } from './layout.ts'
import { attic, mx, mz, upstairs } from './plan.ts'

interface Place extends Spot {
  frame: Frame
}

const up = new Vector3(0, 1, 0)
const granite = 0xd0d2ce

function crates(kit: Kit, s: Place) {
  const { between, pick } = choices(s.x, s.z)
  const tints = [0xd9c4a6, 0xc7b499, 0xe2d2b8]
  const across = Math.max(1, Math.round(s.w / 1.9))
  const deep = Math.max(1, Math.round(s.d / 1.9))
  const layers = s.h > 1.55 ? 2 : 1
  for (let k = 0; k < layers; k++) {
    for (let i = 0; i < across; i++) for (let j = 0; j < deep; j++) {
      const [w, d, h] = [s.w / across, s.d / deep, s.h / layers]
      const slack = k ? .06 : .015
      crate(kit.skins.board, s.frame, -s.w / 2 + w * (i + .5), s.y + k * h, -s.d / 2 + d * (j + .5), w - slack, h - .005, d - slack, pick(tints),
        k ? between(-.02, .02) : 0)
    }
  }
}

// Fireclay boxes, stacked in columns the way they stand in a kiln.
function saggars(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const { between, pick } = choices(s.x, s.z)
  const { levels: columns, each } = stack(s)
  const [nx, nz] = [columns.length, columns[0]!.length]
  const [px, pz] = [s.w / nx, s.d / nz]
  const r = Math.min(px, pz) / 2 - .008
  for (const [i, row] of columns.entries()) for (const [j, levels] of row.entries()) {
    const rim = i === 0 || j === 0 || i === nx - 1 || j === nz - 1
    const profile: [number, number][] = []
    for (let k = rim ? 0 : levels - 1; k < levels; k++) {
      const wide = r * between(.95, 1)
      profile.push([wide * .97, k * each], [wide, k * each + .02], [wide, (k + 1) * each - .016], [wide * .965, (k + 1) * each])
    }
    const top = levels * each
    profile.push([r * .86, top], [r * .84, top - .05], [0, top - .05])
    const at = s.frame.at(-s.w / 2 + px * (i + .5), s.y, -s.d / 2 + pz * (j + .5))
    fabric.lathe(skins.lime, new Matrix4().makeRotationY(between(0, 6)).setPosition(at), profile, 11,
      { tint: pick([0xc0a084, 0xa58a74, 0xcfb296, 0x957d6b]) })
  }
}

// A glazed storage jar. The kiln town uses them for water and for slip.
function jar(kit: Kit, x: number, y: number, z: number, height: number, radius: number, fill: 'water' | 'lid' | 'slip') {
  const { fabric, skins } = kit
  const { pick } = choices(x, z)
  const place = new Matrix4().makeTranslation(x, y, z)
  const profile = [[.66, 0], [.72, .03], [.9, .24], [1, .5], [.985, .68], [.86, .86], [.83, .9], [.92, .93], [.94, .97], [.9, 1], [.8, .99],
    [.78, .93], [.86, .8]]
  fabric.lathe(skins.glaze, place, profile.map(([r, h]) => [r! * radius, h! * height] as const), 20,
    { tint: pick([0x3a2920, 0x2d2521, 0x46351f, 0x2a302b]) })
  const level = (fill === 'lid' ? 1.02 : .84) * height
  const disc = fill === 'lid' ? .97 : .85
  fabric.lathe(fill === 'water' ? skins.glass : fill === 'lid' ? skins.board : skins.glaze, place,
    [[disc * radius, level - (fill === 'lid' ? .035 : 0)], [disc * radius, level], [disc * radius, level], [0, level]], 20,
    { tint: fill === 'water' ? 0x1b2320 : fill === 'lid' ? 0xcdb79a : 0xc9c4b6 })
  if (fill === 'lid') fabric.box(skins.board, x, y + level + .02, z, radius * 1.3, .035, .08, { tint: 0xe0ceb0 }, x)
}

function logs(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const { between, pick } = choices(s.x, s.z)
  const r = logSize
  const { rows } = pile(s)
  const turn = new Quaternion().setFromUnitVectors(up, s.frame.out)
  for (let k = 0; k < rows; k++) {
    const count = Math.floor((s.w - (k % 2 ? r : 0)) / (2 * r))
    for (let i = 0; i < count; i++) {
      const size = r * between(.78, 1.05)
      const length = s.d * between(.93, 1)
      const at = s.frame.at(-s.w / 2 + r + (k % 2 ? r : 0) + i * 2 * r, s.y + r + k * r * 1.78, -length / 2 + between(-.02, .02))
      const place = new Matrix4().compose(at, turn.clone().multiply(new Quaternion().setFromAxisAngle(up, between(0, 6))),
        new Vector3(1, 1, 1))
      const outer = k === rows - 1 || i === 0 || i === count - 1
      const bark = { tint: pick([0x6d5a4a, 0x5d4b3d, 0x7d6855]) }
      if (outer) fabric.lathe(skins.board, place, [[size, 0], [size, length]], 7, bark)
      const wood = { tint: pick([0xf0d3a4, 0xe3bf8c, 0xd9b07c]) }
      fabric.lathe(skins.board, place, [[size, length], [0, length + .004]], 7, wood)
      fabric.lathe(skins.board, place, [[0, -.004], [size, 0]], 7, wood)
    }
  }
}

// Filled bags sag into one another.
function sacks(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const { between, pick } = choices(s.x, s.z)
  const { levels: places, each } = heap(s)
  const [nx, nz] = [places.length, places[0]!.length]
  const [w, h, d] = [s.w / nx * .53, each * .62, s.d / nz * .53]
  for (const [i, row] of places.entries()) for (const [j, layers] of row.entries()) for (let k = 0; k < layers; k++) {
    const at = s.frame.at(-s.w / 2 + s.w / nx * (i + .5), s.y + each * (k + .45), -s.d / 2 + s.d / nz * (j + .5))
    const turn = new Quaternion().setFromAxisAngle(up, s.yaw + between(-.09, .09))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), between(-.05, .05)))
    const bulge = (v: number) => Math.sign(v) * Math.abs(v) ** .42
    fabric.sheet(skins.cloth, 15, 8, (column, row, p, n) => {
      const a = 2 * Math.PI * column / 14
      const b = Math.PI * (row / 7 - .5)
      const [cx, cy, cz] = [Math.cos(b) ** .5 * bulge(Math.cos(a)), Math.sin(b), Math.cos(b) ** .5 * bulge(-Math.sin(a))]
      const crease = 1 - .05 * Math.sin(6 * a + i + k * 2) * Math.cos(b)
      p.set(cx * w * crease, cy * h * (1 - .12 * cx * cx), cz * d * crease).applyQuaternion(turn).add(at)
      n.set(cx / w * .4, cy / h, cz / d * .4).normalize().applyQuaternion(turn)
      return [a * .35, b * .3]
    }, { tint: pick([0xd8cdb8, 0xc9bda6, 0xe3dacb]) })
  }
}

function bricks(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const { between, pick, chance } = choices(s.x, s.z)
  const body = s.h - .2
  s.frame.block(skins.clinker, 0, s.y + body / 2, 0, s.w - .04, body, s.d - .04, { tint: 0xffe9d8, shift: 1.7 }, 'b')
  // Loose bricks on the top course break up its outline.
  for (let u = -s.w / 2 + .16; u < s.w / 2 - .1; u += .27) for (let v = -s.d / 2 + .1; v < s.d / 2 - .06; v += .135) {
    const count = chance(.24) ? 0 : chance(.5) ? 1 : 2
    for (let k = 0; k < count; k++) {
      const at = s.frame.at(u + between(-.012, .012), s.y + body + .045 + k * .085, v + between(-.01, .01))
      fabric.box(skins.soil, at.x, at.y, at.z, .24, .08, .115, { tint: pick([0xd59a78, 0xc78868, 0xe0ad8c, 0xb5806a]) },
        s.yaw + between(-.08, .08))
    }
  }
}

// A plank wheel: boards inside a round rim, held by two battens.
function wheel(kit: Kit, f: Frame, u: number, y: number, out: number, r: number) {
  const { fabric, skins } = kit
  const { between } = choices(f.at(u, 0, out).x, f.at(u, 0, out).z)
  const place = new Matrix4().compose(f.at(u, y, out), new Quaternion().setFromUnitVectors(up, f.out), new Vector3(1, 1, 1))
  const inner = r - .06
  fabric.lathe(skins.plank, place, [[inner, -.04], [r, -.04], [r, -.04], [r, .04], [r, .04], [inner, .04], [inner, .04], [inner, -.04]], 28,
    { tint: 0xc8b29c })
  fabric.lathe(skins.iron, place, [[r, -.042], [r + .014, -.042], [r + .014, .042], [r, .042]], 28, { tint: 0x5d5750 })
  fabric.lathe(skins.plank, place, [[0, -.09], [.06, -.08], [.07, 0], [.06, .08], [0, .09]], 12, { tint: 0xb9a18d })
  const turn = between(-.9, .9)
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  // The rim hides the ends, so the baker needs points between them.
  const board = (across: number, along: number, w: number, h: number, thick: number, tint: number) =>
    f.box(skins.plank, u + across * cos - along * sin, y + across * sin + along * cos, out, w, h, thick, { tint, step: .1 }, 0, turn)
  for (let i = -2; i <= 2; i++) {
    const at = i * inner * .4
    board(0, at, 2 * Math.sqrt(inner ** 2 - at ** 2) + .02, inner * .4 - .006, .046, i % 2 ? 0xc4ac94 : 0xd2bca4)
  }
  for (const side of [-1, 1]) board(side * inner / 2, 0, .06, 1.73 * inner - .02, .076, 0xb09a84)
}

// A low cart with sideboards, loaded with crates and jars for the grading hall.
function cart(kit: Kit, s: Place) {
  const { skins } = kit
  const f = s.frame
  const top = s.y + tub.floor
  const [w, d] = [s.w - 2 * tub.inset, s.d - 2 * tub.inset]
  const high = tub.rim - tub.floor + .1
  f.box(skins.board, 0, top - .036, 0, w - .06, .07, d - .06, { tint: 0xc4b199, step: .16 })
  for (const side of [-1, 1]) {
    // Two boards to each side, held by stakes.
    for (const [v, tint] of [[.25, 0xb9a58b], [.75, 0xc9b598]] as const) {
      f.box(skins.board, 0, top - .1 + high * v, side * (d / 2 - .025), w, high / 2 - .006, .045, { tint })
      f.box(skins.board, side * (w / 2 - .025), top - .1 + high * v, 0, .045, high / 2 - .006, d - .1, { tint })
    }
    const stake = (u: number, o: number, wide: number, deep: number) =>
      f.box(skins.plank, u, top - .09 + high / 2, o, wide, high + .02, deep, { tint: timber })
    for (const u of [-.46, -.155, .155, .46]) stake(u * w, side * (d / 2 + .02), .08, .05)
    for (const o of [-.4, .4]) stake(side * (w / 2 + .02), o * d, .05, .08)
    f.box(skins.plank, 0, top - .13, side * (s.d / 2 - .55), w - .1, .13, .1, { tint: timber })
    for (const u of [-.27, .27]) wheel(kit, f, u * s.w, s.y + tub.wheel, side * (s.d / 2 - .4), tub.wheel)
  }
  for (const u of [-.27, .27]) f.box(skins.iron, u * s.w, s.y + tub.wheel, 0, .06, .06, s.d - .84, { tint: 0x55504a })
  const { crates, jars } = load(s)
  const tints = [0xd9c4a6, 0xc7b499, 0xe2d2b8]
  for (const [i, [u, o, w, h, d, turn]] of crates.entries()) crate(kit.skins.board, f, u, top, o, w, h, d, tints[i]!, turn)
  for (const out of jars.places) {
    const p = f.at(jars.across, 0, out)
    jar(kit, p.x, top, p.z, jars.height, jars.radius, 'lid')
  }
}

function planter(kit: Kit, s: Place) {
  const { skins } = kit
  const { between, pick, next } = choices(s.x, s.z)
  const f = s.frame
  f.block(skins.paver, 0, s.y + s.h / 2 - .04, 0, s.w - .04, s.h - .08, s.d - .04, { ground: [s.y, s.y], grain: 7 }, 'bt')
  const edge = .13
  for (const side of [-1, 1]) {
    f.box(skins.stone, 0, s.y + s.h - .035, side * (s.d / 2 - edge / 2), s.w, .08, edge, { tint: granite })
    f.box(skins.stone, side * (s.w / 2 - edge / 2), s.y + s.h - .035, 0, edge, .08, s.d - 2 * edge, { tint: granite })
  }
  f.fabric.quad(skins.mud, f.at(-s.w / 2 + .1, s.y + s.h - .09, s.d / 2 - .1), f.at(s.w / 2 - .1, s.y + s.h - .09, s.d / 2 - .1),
    f.at(-s.w / 2 + .1, s.y + s.h - .09, -s.d / 2 + .1), f.at(s.w / 2 - .1, s.y + s.h - .09, -s.d / 2 + .1), { tint: 0xbca68f })
  const long = Math.max(s.w, s.d)
  for (let t = .3; t < long - .2; t += between(.38, .6)) {
    const u = s.w > s.d ? t - s.w / 2 : between(-.12, .12)
    const o = s.w > s.d ? between(-.12, .12) : t - s.d / 2
    const p = f.at(u, 0, o)
    const kind = pick(['bush', 'bush', 'fern', 'arum', 'sprig', 'money'] as const)
    plant(kit, kind, p.x, s.y + s.h - .1, p.z, { bush: 1.15, fern: .75, arum: .7, sprig: .9, money: 1.2 }[kind] * between(.8, 1.1), 3,
      next() > .5 ? 0xf2f4e4 : 0xdfe6cf)
  }
}

function bench(kit: Kit, s: Place) {
  const f = s.frame
  const { skins } = kit
  const alongX = s.w > s.d
  const [length, depth] = alongX ? [s.w, s.d] : [s.d, s.w]
  const g = alongX ? f : new Frame(kit.fabric, s.x, s.z, [f.right.x, f.right.z])
  for (const o of [-.27, 0, .27]) g.box(skins.plank, 0, s.y + s.h - .03, o * depth, length, .055, depth * .25, { tint: 0xdac6b2 })
  for (const u of [-1, 1]) {
    for (const o of [-1, 1])
      g.box(skins.plank, u * (length / 2 - .2), s.y + s.h / 2 - .03, o * (depth / 2 - .08), .08, s.h - .06, .08, { tint: timber })
    g.box(skins.plank, u * (length / 2 - .2), s.y + s.h - .1, 0, .07, .08, depth - .1, { tint: timber })
  }
  g.box(skins.plank, 0, s.y + .14, 0, length - .4, .06, .06, { tint: timber })
}

function table(kit: Kit, s: Place) {
  const f = s.frame
  const { skins } = kit
  const top = s.y + s.h
  const boards = Math.max(3, Math.round(s.d / .24))
  for (let i = 0; i < boards; i++)
    f.box(skins.plank, 0, top - .025, -s.d / 2 + s.d * (i + .5) / boards, s.w, .05, s.d / boards - .004, { tint: 0xd8c3ad })
  for (const o of [-1, 1]) {
    f.box(skins.plank, 0, top - .12, o * (s.d / 2 - .08), s.w - .2, .13, .035, { tint: timber })
    f.box(skins.plank, o * (s.w / 2 - .08), top - .12, 0, .035, .13, s.d - .2, { tint: timber })
    for (const u of [-1, 1])
      f.box(skins.plank, u * (s.w / 2 - .08), s.y + (s.h - .05) / 2, o * (s.d / 2 - .08), .09, s.h - .05, .09, { tint: timber })
  }
  return top
}

// Long boards of bowls drying before they are glazed.
function rack(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const { between, chance } = choices(s.x, s.z)
  const alongX = s.w > s.d
  const [length, depth] = alongX ? [s.w, s.d] : [s.d, s.w]
  const g = new Frame(fabric, s.x, s.z, alongX ? [0, 1] : [1, 0])
  for (const u of [-1, 0, 1])
    for (const o of [-1, 1])
      g.box(skins.plank, u * (length / 2 - .06), s.y + s.h / 2, o * (depth / 2 - .05), .08, s.h, .08, { tint: timber })
  for (const [k, height] of shelves(s).entries()) {
    const y = s.y + height
    for (const u of [-1, 0, 1]) g.box(skins.plank, u * (length / 2 - .06), y - .05, 0, .05, .06, depth - .06, { tint: timber })
    for (const o of [-.22, .22]) g.box(skins.board, 0, y, o * depth, length + .1, .025, depth * .36, { tint: 0xd7c6ac })
    if (k === 4) continue
    for (const o of [-.22, .22]) for (let u = -length / 2 + .16; u < length / 2 - .1; u += .155) {
      if (chance(.1)) continue
      bowl(kit, g.at(u, y + .013, o * depth), between(.052, .066), chance(.5) ? 0xe9e2d2 : 0xdcd2be)
    }
  }
}

function bowl(kit: Kit, at: Vector3, r: number, tint: number, glazed = false) {
  kit.fabric.lathe(glazed ? kit.skins.glaze : kit.skins.lime, new Matrix4().setPosition(at),
    [[r * .42, 0], [r * .45, r * .14], [r * .86, r * .52], [r, r * 1.02], [r * .95, r * 1.02], [r * .74, r * .5], [0, r * .24]], 10,
    { tint, cast: false })
}

// The brick range in the kitchen: two woks over their fires and a flue.
function stove(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const f = s.frame
  f.block(skins.lime, 0, s.y + s.h / 2 - .03, 0, s.w, s.h - .06, s.d, { ground: [s.y, s.y], grain: 14, tint: 0xf0ebe0 }, 'b')
  f.box(skins.quarry, 0, s.y + s.h - .02, 0, s.w + .06, .06, s.d + .05, { tint: 0xe8e0d4 })
  for (const u of [-.27, .12]) {
    const p = f.at(u * s.w, s.y + s.h, .04)
    fabric.lathe(skins.iron, new Matrix4().setPosition(p), [[.42, .012], [.44, .03], [.4, .022], [.27, -.07], [0, -.11]], 20,
      { tint: 0x35332f })
    const mouth = s.y + .3
    f.box(skins.iron, u * s.w, mouth, s.d / 2 - .012, .42, .34, .05, { tint: 0x2a2522 })
    f.pane(skins.glow, u * s.w, mouth - .02, s.d / 2 + .016, .3, .2, { tint: u < 0 ? 0xff6a22 : 0x35160a })
    f.box(skins.stone, u * s.w, mouth + .2, s.d / 2, .5, .07, .06, { tint: granite })
    if (u < 0) kit.shine(f.at(u * s.w, mouth, s.d / 2 + .15), 1.3, .1, [1, .36, .1])
  }
  // The flue rises to the ceiling at the far end.
  f.block(skins.lime, s.w / 2 - .26, s.y + (s.h + 3) / 2, -s.d / 2 + .27, .5, 3 - s.h, .52, { tint: 0xe6dfd2, grain: 10 }, 'b')
  const lid = f.at(.12 * s.w, 0, .04)
  fabric.lathe(skins.board, new Matrix4().makeTranslation(lid.x, s.y + s.h + .03, lid.z), [[.41, 0], [.41, .03], [.41, .03], [0, .05]], 18,
    { tint: 0xcdb79a })
  fabric.box(skins.board, lid.x, s.y + s.h + .1, lid.z, .3, .05, .05, { tint: 0xb8a287 })
  const pot = f.at(s.w * .29, 0, .1)
  kit.put('Kettle', pot.x, s.y + s.h + .01, pot.z, 2.2)
  const back = f.at(-s.w * .47, 0, -.28)
  kit.put('Crock', back.x + .1, s.y + s.h + .01, back.z, .4, .55)
}

// Rows of books in the study and of pots everywhere else.
function stock(kit: Kit, { x, y, z, yaw, scale: size }: Model) {
  const { between, pick, chance } = choices(x, z)
  const f = new Frame(kit.fabric, x, z, [Math.sin(yaw), Math.cos(yaw)])
  const scale = size as [number, number, number]
  for (const shelf of [.13, .43, .73, 1.02, 1.32, 1.63]) {
    const at = y + shelf * scale[1]
    if (y !== 3) {
      for (let u = -.5; u < .52; u += between(.2, .28)) {
        if (chance(.15)) continue
        const p = f.at(u * scale[0], at, between(-.05, .1))
        const name = pick(['Bottle', 'Jar', 'Ewer', 'Ginger', 'Jar'])
        kit.put(name, p.x, p.y, p.z, between(0, 6), between(.5, .72) * (name === 'Ginger' ? .8 : 1), { cast: false })
      }
    } else {
      for (const u of [-.3, .3]) {
        if (chance(.16)) continue
        const p = f.at(u * scale[0] + between(-.02, .02), at, .02)
        kit.put('Books', p.x, p.y, p.z, yaw, [between(.9, 1.02) * scale[0], between(.86, 1), 1],
          { tint: pick([0xffffff, 0xc8d0d8, 0xd8c4b0, 0xb8c4b8]), cast: false })
      }
    }
  }
}

// A made bed with a bolster, and tea on a low table.
function bed(kit: Kit, s: Place) {
  const { skins } = kit
  const f = s.frame
  const [w, d] = [s.w - .25, s.d - .31]
  f.block(skins.plank, 0, s.y + .21, 0, w + .2, .42, d + .2, { tint: 0xccb5a0, grain: 10 }, 'b')
  f.box(skins.cloth, 0, s.y + .455, 0, w, .09, d, { tint: 0xcdbf9f })
  f.box(skins.cloth, -w * .25, s.y + .53, d * .1, w * .42, .1, d * .74, { tint: 0x7b5048 })
  f.box(skins.cloth, w * .3, s.y + .6, -d * .32, w * .3, .22, d * .22, { tint: 0x667680 })
  const tea = f.at(w * .24, s.y + .5, .35)
  kit.put('Teatable', tea.x, tea.y, tea.z, s.yaw, .74)
  kit.put('Teaset', tea.x, tea.y + .5 * .74, tea.z, .4, .62)
}

// What lies on the furniture.
function dressings(kit: Kit) {
  const p = (x: number, z: number) => [mx(x), mz(z)] as const
  for (const [name, x, z, y, s] of [
    ['Ginger', 252.6, 537.6, upstairs + .91, .8], ['Bottle', 255.2, 537.6, upstairs + .91, .9], ['Ginger', 261, 537.6, upstairs + .91, .8],
    ['Jar', 267, 537.8, upstairs + .92, 1],
    ['Teaset', 255.4, 550, upstairs + .785, 1], ['Kettle', 258.6, 547.6, upstairs + .785, .9],
    ['Hamper', 273, 581, upstairs, 1.3], ['Basket', 703, 379.4, 3.785, 1], ['Crock', 707.4, 373.4, 3.785, .7],
    ['Hamper', 702.4, 372.6, 3.785, .9],
    ['Books', 709, 412.6, 3.785, 1], ['Teaset', 713.4, 410, 3.785, .8], ['Ginger', 716, 409, 3.785, .7],
  ] as const) kit.put(name, p(x, z)[0], y, p(x, z)[1], x, s)

  // The painters' bench: blanks at one end, painted ware at the other.
  const { between, pick } = choices(5, 9)
  for (let i = 0; i < 26; i++) {
    const [x, z] = p(488.4 + 7.2 * (i % 4) / 3, 602 + 16 * Math.floor(i / 4) / 6.2)
    const name = pick(['Bottle', 'Jar', 'Ewer', 'Ginger', 'bowl', 'bowl'])
    if (name === 'bowl') bowl(kit, new Vector3(x, attic + .8, z), between(.06, .09), 0xf0f2f2, true)
    else kit.put(name, x, attic + .8, z, between(0, 6), between(.6, .95), { cast: false })
  }
}

const embers = 0xff6a1e

// A model from the kit, with whatever belongs in it.
function stand(kit: Kit, model: Model) {
  const { name, x, y, z, yaw, scale } = model
  const { between, pick } = choices(x, z)
  if (name === 'Stem') return tree(kit, model)
  if (name === 'Carton') {
    for (let i = 0; i < 2; i++)
      kit.put('Carton', x, y + i * .335, z, yaw + between(-.12, .12), [1.24, .98, .84], { tint: pick([0xffffff, 0xe9dccb]) })
    return
  }
  kit.put(name, x, y, z, yaw, scale)
  if (name === 'Bookshelf') stock(kit, model)
  if (name === 'Pot') plant(kit, pick(['money', 'arum', 'bush', 'sprig'] as const), x, y + .36, z, between(.95, 1.35), 3)
  if (name === 'Trough') for (const u of [-.28, 0, .28]) {
    plant(kit, pick(['fern', 'bush', 'arum'] as const), x + u * Math.cos(yaw), y + .34, z - u * Math.sin(yaw), between(.55, .8), 2)
  }
  if (name === 'Firepot') {
    const at = new Vector3(x, y + .6, z)
    kit.glow(at, .2, embers, .22)
    for (let i = 0; i < 5; i++)
      kit.fabric.rod(kit.skins.board, at.clone().add(new Vector3(between(-.14, .14), .02, between(-.14, .14))),
        at.clone().add(new Vector3(between(-.16, .16), .13, between(-.16, .16))), .025, { tint: 0x2a211c }, 6)
    kit.shine(at.clone().setY(y + .98), 2.2, .12, [1, .42, .14])
  }
}

const draw: Partial<Record<PropKind, (kit: Kit, s: Place) => void>> = {
  crate: crates, saggars, logs, sacks, bricks, cart, planter, bench, table, bed, rack, stove,
  vat(kit, s) {
    const { pick } = choices(s.x, s.z)
    jar(kit, s.x, s.y, s.z, s.h, s.w * .56, pick(['water', 'lid', 'lid', 'slip'] as const))
  },
  column(kit, s) {
    const { skins } = kit
    s.frame.block(skins.brick, 0, s.y + s.h / 2, 0, s.w - .1, s.h - .3, s.d - .1, { ground: [s.y, s.y], eaves: s.y + s.h }, 'tb')
    for (const [at, h, grow] of [[.17, .36, .06], [s.h - .12, .16, .12], [s.h - .02, .09, .02]] as const) {
      s.frame.box(skins.stone, 0, s.y + at, 0, s.w + grow, h, s.d + grow, { tint: granite })
    }
    // On top of the cap.
    kit.lantern(s.x, s.y + s.h + .26, s.z, undefined, 3.4, .22, 0xa8602a)
  },
  well: (kit, s) => well(kit, s.x, s.y, s.z),
}

export function furnish(kit: Kit) {
  for (const { kind, solid, models = [] } of props) {
    const s = spotOf(solid)
    draw[kind]?.(kit, { ...s, frame: new Frame(kit.fabric, s.x, s.z, [Math.sin(s.yaw), Math.cos(s.yaw)]) })
    for (const model of models) stand(kit, model)
  }
  dressings(kit)
}
