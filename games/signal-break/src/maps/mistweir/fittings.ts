import { Matrix4, Quaternion, Vector3 } from 'three'
import { Frame } from '../fabric.ts'
import { holds } from '../faces.ts'
import { topAt } from '../geometry.ts'
import { down } from '../kit.ts'
import { groundAt } from './faces.ts'
import { roomAt } from './rooms/table.ts'
import { pipe, type Kit } from './details.ts'
import { Front, tube } from './fronts.ts'
import { dark, frame as green, steel } from './finishes.ts'
import { lintels, vault } from './layout.ts'
import { bank, channel, dock, dormitory, drain, floors, hall, mx, mz, passage, scale, yard } from './plan.ts'

type Spot = readonly [x: number, z: number]

// Lamps below the ceilings: place on the plan, height of the ceiling and
// whether a tube runs along X. The room decides what kind hangs there.
const ceilingLamps: readonly (readonly [x: number, z: number, y: number, alongX: 0 | 1, strength?: number])[] = [
  [149, 50, 7, 1], [187, 52, 7, 1], [214, 50, 7, 1], [241, 50, 7, 1], [272, 54, 7, 0], [300, 56, 6.3, 1], [336, 56, 6.3, 1],
  [331, 96, 6.2, 0], [331, 121, 6.2, 0], [350, 89, 6.2, 0], [480, 38, 6.2, 0], [482, 66, 6.2, 0], [514, 36, 6.2, 1], [514, 68, 6.2, 1],
  [568, 40, 5.2, 1], [610, 38, 5.2, 1], [634, 38, 5.2, 1], [672, 40, 5.2, 1], [692, 40, 5.2, 0],
  [85, 284, 4.8, 0], [92, 324, 4.8, 1], [116, 325, 4.8, 1], [152, 300, 4.8, 1], [152, 330, 4.8, 1], [188, 330, 4.8, 1], [224, 330, 4.8, 1],
  [321, 318, 5.8, 0], [321, 352, 5.8, 0], [314, 394, 4.8, 1], [314, 440, 4.8, 1], [297, 410, 4.8, 1], [275, 420, 4.8, 0],
  [356, 230, 5.8, 1], [325, 236, 5.8, 0], [325, 276, 5.8, 0], [429, 396, 4.7, 0], [429, 428, 4.7, 0], [429, 460, 4.7, 0],
  [454, 440, 4.7, 0],
  [320, 500, 5.8, 1], [356, 504, 5.8, 1], [398, 500, 5.8, 1], [438, 500, 5.8, 1], [462, 498, 5.8, 0], [315, 474, 5.8, 1],
  [170, 585, 4.4, 1], [170, 616, 4.4, 1], [765, 542, 7.7, 0], [770, 588, 7.7, 0], [596, 690, 7.7, 1], [578, 672, 7.7, 0],
]

// A glass in a wire cage, screwed to the ceiling.
function bulkhead(kit: Kit, x: number, y: number, z: number) {
  const { fabric, skins } = kit, place = new Matrix4().makeRotationX(Math.PI).setPosition(x, y, z)
  fabric.lathe(skins.iron, place, [[.13, 0], [.13, .05], [.13, .05], [.1, .06], [0, .06]], 16, { tint: 0x55534e, cast: false })
  kit.glow(new Vector3(x, y - .11, z), .085, 0xffb964)
  for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) {
    const at = (t: number) => {
      const [out, low] = [.115 * Math.cos(t), .06 + .15 * Math.sin(t)], turn = Math.PI * k / 4
      return new Vector3(x + out * Math.cos(turn), y - low, z + out * Math.sin(turn))
    }
    fabric.rod(skins.iron, at(Math.PI * i / 6), at(Math.PI * (i + 1) / 6), .005, { tint: 0x55534e, cast: false }, 4)
  }
  kit.shine(new Vector3(x, y - .24, z), 5.5, .09, [1, .74, .42], down)
  kit.shine(new Vector3(x, y - .5, z), .9, .09, [1, .74, .42])
}

// A slender steel frame round each doorway, in the colour of the room it is seen from.
function doorways({ skins, fabric }: Kit) {
  for (const { x0, z0, x1, z1, bottom } of lintels) {
    const alongX = x1 - x0 > z1 - z0
    const wide = alongX ? x1 - x0 : z1 - z0, thick = alongX ? z1 - z0 : x1 - x0
    if (wide > 3.6 || wide < 1.2) continue
    const floor = [drain, channel, yard, dock, bank, passage, dormitory, hall].filter(y => bottom - y > 2.1 && bottom - y < 3.2).at(-1)
    if (floor === undefined) continue
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2], high = bottom - floor
    for (const face of [-1, 1]) {
      const out = face * (thick / 2 - .03), before = face * (thick / 2 + .4)
      const room = roomAt(x + (alongX ? 0 : before), floor + 1, z + (alongX ? before : 0))
      const [skin, tint] = room ? [skins.steel, room.frame] : [skins.machine, green]
      for (const side of [-1, 1]) {
        const along = side * (wide / 2 - .025)
        fabric.box(skin, x + (alongX ? along : out), floor + high / 2, z + (alongX ? out : along), alongX ? .07 : .1, high,
          alongX ? .1 : .07, { tint })
      }
      fabric.box(skin, x + (alongX ? 0 : out), bottom - .025, z + (alongX ? out : 0), alongX ? wide - .1 : .1, .07,
        alongX ? .1 : wide - .1, { tint })
    }
  }
}

// Ribs of cast iron below a window.
function radiator({ skins }: Kit, w: Front, p: number, floor: number, wide = 1.1) {
  const u = w.u(p), count = Math.round(wide / .075)
  for (let i = 0; i < count; i++)
    w.f.box(skins.steel, u - wide / 2 + wide * (i + .5) / count, floor + .4, .085, .055, .58, .11, { tint: 0xe9e9df, cast: false })
  for (const y of [.18, .64]) w.f.box(skins.steel, u, floor + y, .085, wide + .1, .035, .035, { tint: 0xd9dad0, cast: false })
}

// A clock without numbers.
function clock({ fabric, skins }: Kit, f: Frame, u: number, y: number, r = .24) {
  fabric.lathe(skins.machine, f.place(u, y, 0, Math.PI / 2), [[r, 0], [r, .05], [r, .05], [r * .92, .05], [r * .92, .05], [r * .9, .03]],
    28, { tint: green, cast: false })
  fabric.lathe(skins.glaze, f.place(u, y, 0, Math.PI / 2), [[r * .91, .032], [0, .032]], 28, { tint: 0xf1f0e6, cast: false })
  for (let k = 0; k < 12; k++) {
    const a = Math.PI * k / 6
    f.box(skins.iron, u + r * .8 * Math.sin(a), y + r * .8 * Math.cos(a), .035, .012, r * .13, .003, { tint: dark, cast: false }, 0, -a)
  }
  for (const [a, long, wide] of [[1.62, .5, .02], [3.5, .72, .013]] as const)
    f.box(skins.iron, u + r * long / 2 * Math.sin(a), y + r * long / 2 * Math.cos(a), .038, wide, r * long, .003,
      { tint: dark, cast: false }, 0, -a)
}

function blackboard({ skins }: Kit, f: Frame, u: number, y: number, w: number, h: number) {
  f.sheet(skins.paint, u - w / 2, y, u + w / 2, y + h, .02, { tint: 0x2d3f37, cast: false })
  for (const s of [-1, 1]) f.box(skins.plank, u + s * w / 2, y + h / 2, .025, .06, h + .06, .05, { tint: 0xe5d6bd })
  for (const s of [0, 1]) f.box(skins.plank, u, y + s * h, .025, w + .06, .06, .05, { tint: 0xe5d6bd })
}

// Cables on ladders of steel below the ceiling of the gallery, and into the
// relay hall.
function trays({ fabric, skins }: Kit) {
  for (const [x, y] of [[418, 4.15], [440.5, 4.15]] as const) {
    const [z0, z1] = [mz(381), mz(474)], px = mx(x)
    for (const dx of [-.2, .2]) fabric.box(skins.steel, px + dx, y, (z0 + z1) / 2, .025, .09, z1 - z0, { tint: 0xcba564, step: 2 })
    for (let z = z0 + .2; z < z1; z += .45) fabric.box(skins.steel, px, y - .03, z, .4, .02, .04, { tint: 0xcba564, cast: false })
    for (let z = z0 + .5; z < z1; z += 1.9) for (const dx of [-.2, .2])
      fabric.rod(skins.iron, new Vector3(px + dx, y, z), new Vector3(px + dx, 4.7, z), .008, { tint: steel, cast: false }, 5)
    for (const [i, dx] of [-.13, -.075, -.01, .06, .12].entries())
      fabric.rod(skins.iron, new Vector3(px + dx, y + .01 + .004 * (i % 2), z0), new Vector3(px + dx, y + .01 + .004 * (i % 2), z1), .024,
        { tint: [0x23282a, 0x2f3336, 0x55382c][i % 3]!, cast: false }, 7)
  }
}

export function fittings(kit: Kit) {
  const { fabric, skins } = kit
  for (const [x, z, y, alongX, strength = 7] of ceilingLamps) {
    const room = roomAt(mx(x), y - 1, mz(z)), high = y - groundAt(mx(x), mz(z), y - 1)
    if (room?.light === 'shade') kit.pendant(mx(x), y, mz(z), 7, Math.min(.62, (high - 2.25) / 1.27), [1, .87, .69])
    else if (room?.light === 'cage') bulkhead(kit, mx(x), y, mz(z))
    else tube(kit, mx(x), y, mz(z), !!alongX, strength, room?.steel)
  }
  // Clear of the crane, on chains that reach up to the vault.
  for (const x of [640, 678, 709, 747, 776]) for (const z of [634, 684]) {
    if (x > 735 && z < 650) continue
    const crown = vault.spring + vault.rise * (1 - (2 * (z - vault.z0) / (vault.z1 - vault.z0) - 1) ** 2)
    fabric.rod(skins.iron, new Vector3(mx(x), 11.58, mz(z)), new Vector3(mx(x), crown, mz(z)), .012, { tint: dark, cast: false }, 5)
    kit.pendant(mx(x), 11.6, mz(z), 15, 1)
  }
  doorways(kit)
  trays(kit)

  // Lamps and pipes in the drain below the walkway.
  const wall = new Front(kit, [345, 283], [345, 106])
  for (const z of [276, 240, 204, 166, 128]) kit.sconce(wall.f, wall.u(z), .55, 5)
  for (const [y, r, tint] of [[.98, .075, 0xc8d3cb], [.8, .05, 0xb9a58c]] as const) {
    pipe(kit, [new Vector3(mx(366), y, mz(106.5)), new Vector3(mx(366), y, mz(283))], r, tint)
    for (let z = 112; z < 282; z += 17) fabric.box(skins.iron, mx(366.4), y, mz(z), .1, .04, r * 2 + .06, { tint: steel, cast: false })
  }

  // Beams below the ceilings of the living quarters, and the heating.
  for (const x of [201, 228, 281])
    fabric.box(skins.plaster, mx(x), (x === 281 ? 6.3 : 7) - .1, mz(50), .22, .2, x === 281 ? 4.6 : 5.7, { tint: 0xf4f3ec })
  const south = new Front(kit, [254, 72], [201, 72]), south2 = new Front(kit, [201, 72], [175, 72])
  for (const p of [239, 214]) radiator(kit, south, p, dormitory)
  radiator(kit, south2, 188, dormitory)
  radiator(kit, new Front(kit, [641, 52], [596, 52]), 607, dock)
  clock(kit, new Front(kit, [196, 309], [247, 309]).f, 3.2, 3.9)
  blackboard(kit, new Front(kit, [196, 309], [247, 309]).f, 1.5, 2.75, 1.7, 1)
  clock(kit, new Front(kit, [538, 21], [538, 26]).f, .3, 5.6, .2)
  blackboard(kit, new Front(kit, [491, 21], [538, 21]).f, 3, dock + 1.15, 2.4, 1.15)
  clock(kit, new Front(kit, [738, 611], [721, 611]).f, 1, hall + 2.6, .32)
  clock(kit, new Front(kit, [299, 515], [299, 528]).f, .8, 4.2)

  // Steps of iron lead up the wall of the stairwell, to the watch room's roof.
  const ladder = new Front(kit, [345, 217], [367, 217])
  for (let y = yard + .3; y < 5.6; y += .3) ladder.f.box(skins.rust, 1.9, y, .1, .42, .025, .025, { tint: 0xc9c3b6, cast: false })
  for (const u of [1.68, 2.12]) ladder.f.box(skins.rust, u, (yard + 5.7) / 2, .1, .035, 5.7 - yard, .05, { tint: 0xc9c3b6 })

  // Switch boxes and bottles that hang or stand flat against the walls.
  for (const [a, b, p, y, turn] of [
    [[652, 141], [652, 219], 192, 1, 0], [[790, 411], [790, 297], 344, 2.6, 0], [[417, 144], [417, 217], 194, 2.4, 0],
    [[531, 499], [666, 499], 617, 3.4, 0],
    [[281, 667], [347, 667], 325, 3.4, 0], [[264, 94], [310, 94], 286, 2.4, 0], [[299, 475], [299, 462], 468, 2.5, 0],
  ] as readonly (readonly [Spot, Spot, number, number, number])[]) {
    const w = new Front(kit, a, b), at = w.f.at(w.u(p), y, .01)
    kit.put('Switchgear', at.x, at.y, at.z, w.f.yaw + turn, 1, { cast: false })
  }
}

// What lies flush in the ground: a gutter down the spillway, rails into the
// workshop, covers over the cables and grates.
export function groundwork(kit: Kit) {
  const { fabric, skins } = kit
  const film = (x0: number, z0: number, x1: number, z1: number, y0: number, y1 = y0) => {
    const p = (x: number, z: number, y: number) => new Vector3(mx(x), y + .007, mz(z))
    fabric.quad(skins.glass, p(x0, z1, y0), p(x1, z1, y1), p(x0, z0, y0), p(x1, z0, y1), { tint: 0x6b716b, cast: false })
  }
  const kerb = (x0: number, z0: number, x1: number, z1: number, y: number) =>
    fabric.box(skins.rough, mx((x0 + x1) / 2), y + .002, mz((z0 + z1) / 2), Math.max(.05, (x1 - x0) * scale), .02,
      Math.max(.05, (z1 - z0) * scale), { tint: 0xa9ada3, cast: false, step: 2 })
  film(345, 345.1, 505, 346.3, channel)
  film(595, 345.1, 671.6, 346.3, yard)
  film(671.8, 240, 675.4, 392, yard)
  for (const z of [344.8, 346.6]) { kerb(345, z, 505, z, channel); kerb(595, z, 671.6, z, yard) }

  // The rails of a trolley between the workshop and the repair stand.
  for (const z of [224, 235.5]) {
    fabric.box(skins.rust, mx(217), yard + .004, mz(z), 70 * scale, .024, .07, { tint: 0xf4efe6, cast: false, step: 2 })
    for (const dz of [-.09, .09])
      fabric.box(skins.iron, mx(217), yard + .001, mz(z) + dz, 70 * scale, .008, .06, { tint: 0x34383a, cast: false, step: 2 })
  }

  // Worn marks along the middle of the defenders' road.
  const dash = (x0: number, z0: number, x1: number, z1: number, y0: number, y1 = y0) => {
    const p = (x: number, z: number, y: number) => new Vector3(mx(x), y + .004, mz(z))
    fabric.quad(skins.paint, p(x0, z1, y0), p(x1, z1, y0), p(x0, z0, y1), p(x1, z0, y1), { tint: 0xb9b7aa, cast: false })
  }
  for (const x of [150, 172, 194]) dash(x, 599.4, x + 12, 600.6, channel)
  // The road begins to climb in the middle of one of them, which bends there.
  const road = (z: number) => channel + (yard - channel) * Math.max(0, 465 - z) / 84
  for (const [z0, z1] of [[546, 558], [524, 536], [502, 514], [480, 492], [465, 470], [458, 465], [438, 450], [416, 428],
    [394, 406]] as const) dash(234.4, z0, 235.6, z1, road(z1), road(z0))

  // Steel covers over the cable trench of the switchyard, as far as its steps.
  for (let k = 0; k < 10; k++) {
    const x = 405 + 8.1 * k
    fabric.box(skins.tin, mx(x + 4), yard + .003, mz(608), 7.9 * scale, .018, .62, { tint: 0xb9beb6, cast: false })
  }
  // Covers of iron lie in the plane of the ground around them.
  for (const [x, z] of [[560, 300], [620, 262], [300, 170], [210, 215], [40, 170], [240, 430], [235, 540], [430, 560], [520, 600],
    [690, 480], [840, 250], [700, 106], [632, 160]] as const) {
    const at = new Vector3(mx(x), 0, mz(z)), bed = floors.find(s => holds(s, at.x, at.z))!
    at.y = topAt(bed, at.x, at.z) + .003
    const tilt = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(-bed.dx, 1, -bed.dz).normalize())
    fabric.lathe(skins.iron, new Matrix4().compose(at, tilt, new Vector3(1, 1, 1)), [[.36, 0], [.36, .012], [.36, .012], [.3, .012],
      [.3, .012], [.29, .006], [0, .006]], 24, { tint: 0x5c605e, cast: false })
  }
  // Grates, two of them at the ends of the gutter: it passes the steps in a pipe.
  for (const [x, z, y, alongX] of [[503.4, 345.7, 0, 0], [596.6, 345.7, yard, 0], [600, 400, yard, 1], [640, 400, yard, 1],
    [520, 280, yard, 1], [470, 280, yard, 1], [246, 180, yard, 0], [180, 260, yard, 1], [663, 180, 0, 0], [782, 105, 0, 1]] as const) {
    for (let k = 0; k < 9; k++)
      fabric.box(skins.iron, mx(x) + (alongX ? -.4 + k * .1 : 0), y + .004, mz(z) + (alongX ? 0 : -.4 + k * .1), alongX ? .035 : .3, .014,
        alongX ? .3 : .035, { tint: 0x474c4c, cast: false })
  }
}
