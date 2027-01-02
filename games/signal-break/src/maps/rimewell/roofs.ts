import { Matrix4, Vector3 } from 'three'
import { Frame } from '../fabric.ts'
import { moulding, type Spot2 } from '../outlines.ts'
import { girder, sides, timber, turned, type Kit } from './details.ts'
import { beam, dark, iron, type Finish } from './finishes.ts'
import { flats, skylight, terraces } from './layout.ts'
import { mx, mz, roof as flat } from './plan.ts'
import { roomAt, upstairs } from './rooms.ts'

const sheet = 0x9a938a
const p3 = (x: number, y: number, z: number) => new Vector3(x, y, z)

interface Pitch {
  // Metres. The ridge runs along Z.
  x0: number
  x1: number
  z0: number
  z1: number
  eaves: number
  top: number
  // How far the roof stands out at the eaves and over the gables.
  over: number
}
const pitch = (x0: number, z0: number, x1: number, z1: number, eaves: number, top: number, over = .42): Pitch =>
  ({ x0: mx(x0), x1: mx(x1), z0: mz(z0), z1: mz(z1), eaves, top, over })
const hall = pitch(397, 335, 480, 474, 8.3, 11.6)
const house = pitch(400, 231.5, 477, 335, 5, 6.7)
const shed = pitch(529.5, 481, 598.5, 563, 6, 8.3)

// Sheets of iron outside, boards inside, and a board along every edge.
function pitched({ fabric, skins }: Kit, { x0, x1, z0, z1, eaves, top, over }: Pitch, inner: { finish: Finish, tint?: number },
  tint = sheet) {
  const middle = (x0 + x1) / 2, half = (x1 - x0) / 2, slope = (top - eaves) / half
  for (const s of [-1, 1]) {
    const [far, low] = [middle + s * (half + over), eaves - slope * over]
    const at = (x: number, y: number, z: number) => p3(x, y, z)
    // Seen from outside, the eaves run from left to right.
    const [a, b] = s > 0 ? [z1 + over, z0 - over] : [z0 - over, z1 + over]
    fabric.quad(skins.tin, at(far, low + .16, a), at(far, low + .16, b), at(middle, top + .16, a), at(middle, top + .16, b),
      { tint, grain: 4, shift: s, eaves: top + 6 })
    fabric.quad(skins[inner.finish], at(far, low, b), at(far, low, a), at(middle, top, b), at(middle, top, a),
      { tint: inner.tint ?? 0xffffff, grain: 6 })
    fabric.box(skins.timber, far, low + .07, (z0 + z1) / 2, .05, .24, z1 - z0 + 2 * over, { tint: beam, step: 3 })
    for (const z of [z0 - over, z1 + over]) {
      const length = Math.hypot(half + over, top - low)
      fabric.box(skins.timber, (far + middle) / 2, (low + top) / 2 + .07, z, length, .26, .05, { tint: beam, step: 3 }, 0, 0,
        -s * Math.atan(slope))
    }
  }
  fabric.box(skins.tin, middle, top + .19, (z0 + z1) / 2, .5, .07, z1 - z0 + 2 * over, { tint, step: 3 })
}

// The triangle that ends a pitched roof, inside and outside.
function gable({ fabric, skins }: Kit, { x0, x1, eaves, top }: Pitch, z: number, south: boolean,
  { finish, tint = 0xffffff }: { finish: Finish, tint?: number }) {
  const middle = (x0 + x1) / 2, [a, b] = south ? [x0, x1] : [x1, x0]
  const peak = p3(middle, top, z)
  fabric.quad(skins[finish], p3(a, eaves, z), p3(b, eaves, z), peak, peak, { tint, grain: 6, ground: [0, 0], eaves: top + 1 })
}

// Trusses of heavy timber: a tie beam, two rafters, a post in the middle and
// struts between them.
function trusses(kit: Kit, { x0, x1, z0, z1, eaves, top }: Pitch, count: number, size: number, brace: number) {
  const { fabric, skins } = kit
  const middle = (x0 + x1) / 2, half = (x1 - x0) / 2, tie = eaves - .14
  const under = (x: number) => eaves + (top - eaves) * (1 - Math.abs(x - middle) / half) - size * .6
  for (let i = 0; i < count; i++) {
    const z = z0 + (z1 - z0) * (count === 1 ? .5 : i / (count - 1))
    timber(kit, p3(x0, tie, z), p3(x1, tie, z), size, size * 1.45)
    timber(kit, p3(middle, tie, z), p3(middle, top - .1, z), size * .9, size * .9)
    for (const s of [-1, 1]) {
      timber(kit, p3(middle + s * half, eaves - .02, z), p3(middle, top - size * .75, z), size * .95, size * 1.2)
      const x = middle + s * half * .5
      timber(kit, p3(x, tie, z), p3(x, under(x), z), size * .8, size * .8)
      timber(kit, p3(x, tie + .08, z), p3(middle + s * half * .09, under(middle + s * half * .16), z), size * .7, size * .8)
      if (brace) timber(kit, p3(middle + s * half, tie - brace, z), p3(middle + s * (half - brace * .92), tie - .06, z), size * .7,
        size * .8)
      // Straps of iron hold the joints.
      for (const u of [x, middle + s * .02]) if (u === x || s > 0)
        fabric.box(skins.rust, u, tie, z, size * 1.25, size * 1.6, size * 1.06, { tint: 0x9c948c, cast: false, step: 2 })
    }
  }
  for (const f of [.2, .4, .6, .8]) for (const s of [-1, 1]) {
    const x = middle + s * half * f, y = eaves + (top - eaves) * (1 - f) - size * .36
    timber(kit, p3(x, y, z0), p3(x, y, z1), size * .62, size * .62, { step: 2 })
  }
}

// Light steel frames carry the roof of the shed.
function frames(kit: Kit, { x0, x1, z0, z1, eaves, top }: Pitch, count: number) {
  const middle = (x0 + x1) / 2, tint = 0x9a958d
  for (let i = 0; i < count; i++) {
    const z = z0 + (z1 - z0) * i / (count - 1)
    for (const s of [-1, 1]) {
      const wall = s < 0 ? x0 : x1
      girder(kit, p3(wall, eaves - .08, z), p3(middle, top - .1, z), .14, .18, tint)
      const [far, near] = [wall + (middle - wall) * .52, wall + (middle - wall) * .12]
      kit.fabric.rod(kit.skins.rust, p3(near, eaves + (top - eaves) * .12 - .1, z), p3(middle, eaves + .35, z), .016, { tint }, 6)
      kit.fabric.rod(kit.skins.rust, p3(far, eaves + (top - eaves) * .52 - .1, z), p3(far, eaves + .22, z), .02, { tint }, 6)
      // None stands in the way from the bay. There the wall above carries the roof.
      const foot = s < 0 && z > mz(501.5) && z < mz(528) ? 3.4 : 0
      kit.fabric.box(kit.skins.rust, wall - s * .08, (foot + eaves) / 2, z, .13, eaves - foot, .16, { tint })
    }
  }
  for (const f of [.02, .3, .6, .9]) for (const s of [-1, 1]) {
    const x = middle + s * (x1 - x0) / 2 * f
    kit.fabric.box(kit.skins.rust, x, eaves + (top - eaves) * (1 - f) - .07, (z0 + z1) / 2, .06, .1, z1 - z0, { tint, step: 2 })
  }
}

// Flat roofs of tarred felt behind a board. They close the rooms from above,
// and joists carry them.
function felt({ fabric, skins }: Kit) {
  for (const s of [...flats, ...terraces]) {
    const [x, z] = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2], room = roomAt(x, s.bottom - .3, z)
    const { finish, tint = 0xffffff } = room?.ceiling ?? upstairs.pithead.ceiling
    fabric.quad(skins[finish], p3(s.x0, s.bottom, s.z0), p3(s.x1, s.bottom, s.z0), p3(s.x0, s.bottom, s.z1), p3(s.x1, s.bottom, s.z1),
      { tint, grain: 9 })
    if (terraces.includes(s)) continue
    fabric.quad(skins.yard, p3(s.x0, s.top, s.z1), p3(s.x1, s.top, s.z1), p3(s.x0, s.top, s.z0), p3(s.x1, s.top, s.z0),
      { tint: 0x8f9096, grain: 4 })
    moulding(fabric, skins.timber, sides(s), true, [[-.02, s.bottom - .02], [.24, s.bottom - .02], [.24, s.top + .05],
      [-.1, s.top + .05]] satisfies Spot2[], { tint: beam, grain: 6 })
  }

  // The pithead has one roof of several pieces. Its board follows the outline.
  const outline = [[397, 337], [339.5, 337], [339.5, 392.5], [315.5, 392.5], [315.5, 437], [339.5, 437], [339.5, 459.5],
    [397, 459.5]] as const
  const edges = outline.slice(1).map(([bx, bz], i) => {
    const [ax, az] = outline[i]!, length = Math.hypot(bx - ax, bz - az)
    return { a: [mx(ax), mz(az)] as const, b: [mx(bx), mz(bz)] as const, normal: [-(bz - az) / length, (bx - ax) / length] as const }
  })
  moulding(fabric, skins.timber, edges, false, [[-.01, flat - .42], [.13, flat - .42], [.13, flat + .07], [-.16, flat + .07],
    [-.16, flat]], { tint: beam, grain: 6 })
}

// Joists below the flat ceilings, across the shorter side of each room.
function joists(kit: Kit) {
  const rooms: readonly (readonly [x0: number, z0: number, x1: number, z1: number, y: number, along: 'x' | 'z', count: number])[] = [
    [317, 394, 339.5, 434, 5.6, 'x', 5], [341, 382, 361, 433.5, 5.6, 'x', 6], [382, 382, 397, 433.5, 5.6, 'x', 6],
    [341, 435, 397, 457.5, 5.6, 'z', 7],
    [341, 339.5, 366.5, 380.5, 5.6, 'x', 5], [368.5, 339.5, 397, 380.5, 5.6, 'x', 5], [480, 340, 518.5, 371, 6.3, 'z', 5],
    [480.5, 373, 518.5, 394.5, 6.3, 'z', 5], [379, 298, 400, 337, 3.2, 'x', 5], [477, 294, 500.5, 337, 3.2, 'x', 5],
    [422.5, 474, 460.5, 500.5, 3.4, 'z', 5],
    [511, 496, 529.5, 534.5, 3.7, 'x', 5], [503, 537.5, 529.5, 562, 2.9, 'x', 4], [421, 210.5, 455, 231.5, 4, 'z', 5],
  ]
  for (const [x0, z0, x1, z1, y, along, count] of rooms) for (let i = 0; i < count; i++) {
    const t = (i + .5) / count, [w, h] = y > 5 ? [.2, .28] : [.14, .17]
    if (along === 'x') timber(kit, p3(mx(x0), y - h / 2, mz(z0 + (z1 - z0) * t)), p3(mx(x1), y - h / 2, mz(z0 + (z1 - z0) * t)), w, h)
    else timber(kit, p3(mx(x0 + (x1 - x0) * t), y - h / 2, mz(z0)), p3(mx(x0 + (x1 - x0) * t), y - h / 2, mz(z1)), w, h)
  }
}

// A lantern of glass over the great hall, on a curb of timber. From below it
// shows the sky and from the roof the light of the lamps.
function lantern({ fabric, skins }: Kit) {
  const { x0, z0, x1, z1 } = { x0: mx(skylight.x0), z0: mz(skylight.z0), x1: mx(skylight.x1), z1: mz(skylight.z1) }
  const { curb, top } = skylight, middle = (x0 + x1) / 2
  const box = { x0, z0, x1, z1 }
  for (const [i, { a, b, normal }] of sides(box).entries()) {
    const f = new Frame(fabric, ...a, normal), length = Math.hypot(b[0] - a[0], b[1] - a[1])
    f.sheet(skins.timber, 0, flat, length, curb, 0, { tint: 0xc9b8a3, turn: true })
    const g = new Frame(fabric, ...b, [-normal[0], -normal[1]])
    g.sheet(skins.timber, 0, flat - .4, length, curb, .001, { tint: 0xc9b8a3, turn: true })
    f.box(skins.timber, length / 2, curb + .02 + i % 2 * .004, -.06, length + .1, .07, .2, { tint: beam })
  }
  const panes = 7, deep = z1 - z0, slope = Math.atan2(top - curb, middle - x0), length = Math.hypot(middle - x0, top - curb)
  for (const s of [-1, 1]) for (let i = 0; i < panes; i++) {
    const z = z0 + deep * (i + .5) / panes, w = deep / panes - .03
    for (const [over, glass, tint] of [[.012, 'glow', 0x8a7255], [-.012, 'view', 0xffffff]] as const) {
      const place = turned(p3((s < 0 ? x0 : x1) + (middle - (s < 0 ? x0 : x1)) / 2, (curb + top) / 2 + over + .04, z), 0, 0, -s * slope)
      const up = over > 0 ? 1 : -1
      fabric.sheet(skins[glass], 2, 2, (column, row, p, n) => {
        const [u, v] = [column * 2 - 1, row * 2 - 1]
        p.set(u * length / 2 * up, 0, -v * w / 2).applyMatrix4(place)
        n.set(0, up, 0).transformDirection(place)
        return [column, row]
      }, { tint, cast: over > 0 })
    }
  }
  for (const s of [-1, 1]) for (let i = 0; i <= panes; i++) {
    const wall = s < 0 ? x0 : x1
    fabric.box(skins.steel, (wall + middle) / 2, (curb + top) / 2 + .045, z0 + deep * i / panes, length, .05, .035,
      { tint: iron, cast: false }, 0, 0, -s * slope)
  }
  fabric.box(skins.steel, middle, top + .05, (z0 + z1) / 2, .1, .08, deep, { tint: iron, cast: false })
  // The ends of the lantern are glass as well.
  for (const [z, normal] of [[z0, -1], [z1, 1]] as const) for (const way of [1, -1]) {
    const y = curb + .04, [a, b] = normal * way > 0 ? [x0, x1] : [x1, x0], peak = p3(middle, top + .04, z + normal * way * .01)
    fabric.sheet(way > 0 ? skins.glow : skins.view, 3, 2, (column, row, p, n) => {
      const base = p3(a + (b - a) * column / 2, y, z + normal * way * .01)
      p.copy(row ? peak : base)
      n.set(0, 0, normal * way)
      return [.2 + .3 * column, row ? 1 : .3]
    }, { tint: way > 0 ? 0x8a7255 : 0xffffff, cast: way > 0 })
  }
}

// A round window in the gable, lit from inside.
function clock({ fabric, skins }: Kit, { x0, x1, eaves }: Pitch, z: number, south: boolean) {
  const middle = (x0 + x1) / 2, y = eaves + 1.35, n = south ? 1 : -1
  const f = new Frame(fabric, middle, z, [0, n])
  fabric.sheet(south ? skins.glow : skins.view, 25, 2, (column, row, p, normal) => {
    const angle = -Math.PI / 2 + 2 * Math.PI * column / 24
    p.copy(row ? f.at(0, y, .02) : f.at(Math.cos(angle) * .9, y + Math.sin(angle) * .9, .02))
    normal.copy(f.out)
    return row ? [.5, .5] : [.5 + .5 * Math.cos(angle), .5 + .5 * Math.sin(angle)]
  }, { tint: south ? 0x9b7c58 : 0xffffff, cast: false })
  for (let k = 0; k < 4; k++) f.box(skins.steel, 0, y, .035, 1.8, .028, .026, { tint: iron, cast: false }, 0, k * Math.PI / 4)
  fabric.lathe(skins.timber, new Matrix4().multiplyMatrices(f.place(0, y, 0, Math.PI / 2), new Matrix4()),
    [[1.02, 0], [1.02, .07], [1.02, .07], [.88, .07], [.88, .07], [.88, 0]], 28, { tint: beam })
}

// Where the steam leaves the hall: a louvred ridge.
function louvres({ fabric, skins }: Kit) {
  const middle = (hall.x0 + hall.x1) / 2, [z0, z1] = [mz(362), mz(440)], y = hall.top
  // It stands on curbs beside the ridge, so none of it shows below the boards.
  fabric.box(skins.timber, middle, y + .44, (z0 + z1) / 2, 1.5, .72, z1 - z0, { tint: dark, step: 3 })
  for (const s of [-1, 1])
    fabric.box(skins.timber, middle + s * .62, y + .02, (z0 + z1) / 2, .3, .24, z1 - z0 + .02, { tint: dark, step: 3 })
  for (let i = 0; i < 4; i++) for (const s of [-1, 1])
    fabric.box(skins.timber, middle + s * .82, y + .14 + i * .19, (z0 + z1) / 2, .2, .025, z1 - z0, { tint: 0xc9b8a3, step: 3 }, 0, 0,
      -s * .7)
  for (const s of [-1, 1])
    fabric.box(skins.tin, middle + s * .56, y + .98, (z0 + z1) / 2, 1.3, .05, z1 - z0 + .5, { tint: sheet, step: 3 }, 0, 0, -s * .42)
}

export function covers(kit: Kit) {
  const lime = { finish: 'lime' } as const, grey = { finish: 'grey' } as const
  pitched(kit, hall, { finish: 'timber', tint: 0xe2dbd3 })
  gable(kit, hall, hall.z1, true, grey)
  gable(kit, hall, hall.z0, false, grey)
  gable(kit, hall, mz(468), false, lime)
  gable(kit, hall, mz(339.5), true, lime)
  clock(kit, hall, hall.z1, true)
  clock(kit, hall, mz(468), false)
  trusses(kit, { ...hall, x0: mx(399), x1: mx(476), z0: mz(339.5) + .14, z1: mz(468) - .14 }, 8, .22, 1.3)
  louvres(kit)

  pitched(kit, house, { finish: 'timber', tint: 0xe2dbd3 })
  // Its other end leans on the wall of the hall.
  gable(kit, house, house.z0, false, grey)
  gable(kit, house, mz(233), true, lime)
  trusses(kit, { ...house, x0: mx(402), x1: mx(475), z0: mz(233) + .12, z1: mz(335) - .12 }, 7, .2, 0)

  pitched(kit, shed, { finish: 'tin', tint: 0xa9a59c })
  for (const [z, south, inner] of [[shed.z0, false, false], [mz(484), true, true], [shed.z1, true, false], [mz(561), false, true]] as const)
    gable(kit, shed, z, south, inner ? { finish: 'tin', tint: 0xd5d2c8 } : { finish: 'tin', tint: 0xb9bcbd })
  frames(kit, { ...shed, x0: mx(532), x1: mx(596.5), z0: mz(484) + .19, z1: mz(561) - .19 }, 6)

  felt(kit)
  joists(kit)
  lantern(kit)
}
