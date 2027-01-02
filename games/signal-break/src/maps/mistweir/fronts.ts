import { Matrix4, Vector3 } from 'three'
import { Frame } from '../fabric.ts'
import { down } from '../kit.ts'
import { door, downpipe, pipe, railing, window, type Kit, type Window } from './details.ts'
import { canopies, porch } from './layout.ts'
import { frame as green, sill, steel, type Finish } from './finishes.ts'
import { bank, dock, dormitory, hall, mx, mz, scale, yard } from './plan.ts'
import { rooms, type RoomName } from './rooms/table.ts'

type Spot = readonly [x: number, z: number]

// A stretch of wall between two places on the plan, from left to right as seen
// from the front. Positions along it are given on the plan, too.
export class Front {
  readonly f: Frame
  readonly length: number
  private a: Spot
  private way: Spot

  constructor(kit: Kit, a: Spot, b: Spot) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    this.a = a
    this.way = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    this.length = length * scale
    this.f = new Frame(kit.fabric, mx(a[0]), mz(a[1]), [-this.way[1], this.way[0]])
  }

  // Metres from the left end for a coordinate on whichever axis the wall runs along.
  u(p: number) {
    const [x, z] = this.way
    return (Math.abs(x) > Math.abs(z) - .01 ? (p - this.a[0]) / x : (p - this.a[1]) / z) * scale
  }
}

// Lamps: a caged tube below a ceiling, and an enamel shade on a wall.
export function tube(kit: Kit, x: number, y: number, z: number, alongX: boolean, strength = 7, tint = 0xe8ebe4, length = 1.3) {
  const { fabric, skins } = kit
  const [w, d] = alongX ? [length, .13] : [.13, length]
  fabric.box(skins.steel, x, y - .05, z, w + (alongX ? .06 : 0), .06, d + (alongX ? 0 : .06), { tint, cast: false })
  const half = length / 2 - .05
  const [a, b] = alongX ? [new Vector3(x - half, y - .105, z), new Vector3(x + half, y - .105, z)] : [new Vector3(x, y - .105, z - half),
    new Vector3(x, y - .105, z + half)]
  fabric.rod(skins.bulb, a, b, .02, { tint: 0xfff0d6, cast: false }, 8)
  for (const t of [.25, .75]) {
    const at = a.clone().lerp(b, t).setY(y - .16)
    kit.shine(at, strength / 2, .09, [1, .94, .84], down)
    // The light that spills to the sides starts lower, or it would burn out the ceiling.
    kit.shine(at.clone().setY(y - .55), strength * .11, .09, [1, .94, .84])
  }
}

export function shade(kit: Kit, f: Frame, u: number, y: number, strength = 4.5) {
  const { fabric, skins } = kit
  const [from, to] = [f.at(u, y + .16, .02), f.at(u, y + .2, .42)]
  fabric.rod(skins.iron, from, to, .014, { tint: steel, cast: false }, 6)
  fabric.rod(skins.iron, to, f.at(u, y + .08, .42), .014, { tint: steel, cast: false }, 6)
  const at = f.at(u, y - .06, .42)
  fabric.lathe(skins.machine, f.place(u, y - .06, .42), [[.17, 0], [.16, .02], [.09, .1], [.03, .15], [.03, .15], [0, .15]], 18,
    { tint: green, cast: false })
  fabric.lathe(skins.machine, f.place(u, y - .06, .42), [[0, .12], [.03, .12], [.08, .09], [.155, .015], [.17, 0]], 18,
    { tint: 0xf4f4ea, cast: false })
  kit.glow(at.clone().setY(at.y + .035), .045, 0xffd9a2)
  kit.shine(at.setY(at.y - .02), strength, .08, [1, .84, .62], down)
}

interface Band { finish?: Finish, tint?: number, out?: number, high?: number }

export function fronts(kit: Kit) {
  const { skins } = kit
  const front = (a: Spot, b: Spot) => new Front(kit, a, b)
  const band = ({ f, length }: Front, y: number, { finish = 'cast', tint = sill, out = .1, high = .14 }: Band = {}) =>
    f.box(skins[finish], length / 2, y, out / 2 - .01, length + .02, high, out + .02, { tint, step: 1.5 })
  const windows = (w: Front, places: readonly number[], y: number, wide: number, high: number, options: Window = {}) => {
    for (const p of places) window(kit, w.f, w.u(p), y, wide, high, options)
  }
  const pipes = (w: Front, places: readonly number[], y0: number, y1: number) =>
    { for (const p of places) downpipe(kit, w.f, w.u(p), y0, y1) }
  const lamps = (w: Front, places: readonly number[], y: number, strength?: number) =>
    { for (const p of places) shade(kit, w.f, w.u(p), y, strength) }
  for (const s of canopies) {
    kit.fabric.block(skins.cast, new Matrix4().makeTranslation((s.x0 + s.x1) / 2, (s.bottom + s.top) / 2, (s.z0 + s.z1) / 2),
      [s.x1 - s.x0, s.top - s.bottom, s.z1 - s.z0], { tint: sill, grain: 8 })
  }
  const vent = (w: Front, p: number, y: number, wide: number, high: number) => {
    const u = w.u(p)
    w.f.sheet(skins.iron, u - wide / 2, y, u + wide / 2, y + high, .004, { tint: 0x2a2e2c, cast: false })
    for (let k = 0; k * .085 < high - .04; k++)
      w.f.box(skins.machine, u, y + .05 + k * .085, .025, wide - .02, .055, .02, { tint: green, cast: false }, .6)
    for (const s of [-1, 1]) w.f.box(skins.machine, u + s * wide / 2, y + high / 2, .025, .05, high + .06, .06, { tint: green })
    for (const s of [0, 1]) w.f.box(skins.machine, u, y + s * high, .025, wide + .05, .05, .06, { tint: green })
  }

  // The dormitory over the repair yard.
  const south = front([165, 75], [252, 75])
  band(south, dormitory, { high: .2, out: .14 })
  windows(south, [188, 214, 239], dormitory + 1, 1.75, 1.4)
  pipes(south, [168, 250.6], yard, 6.9)
  lamps(south, [200], 3.9)
  vent(south, 178, 2.5, .9, .5)
  vent(south, 226, 2.5, .9, .5)
  kit.fabric.rod(skins.machine, new Vector3(mx(134.4), dormitory, mz(72.6)), new Vector3(mx(134.4), 7, mz(72.6)), .07, { tint: green }, 12)

  // North of the aqueduct, with the kitchen behind.
  const store = front([264, 94], [310, 94])
  windows(store, [276, 297], 2.75, 1.5, 1.2)
  band(store, 5.2)
  pipes(store, [308], yard, 6.4)
  const cook = front([310, 94], [314, 134])
  door(kit, cook.f, cook.u(108), yard, 1, 2.1)
  lamps(cook, [118], 3.7)
  const short = front([315, 144], [417, 144])
  windows(short, [331, 398], 3.1, 1.5, 1.2)
  door(kit, short.f, short.u(378), yard, 1.1, 2.15)
  band(short, 5.2)
  lamps(short, [388], 4)
  pipes(short, [346], yard, 6.4)

  // The living quarters: board-marked below, lime above, with a gallery along
  // the walkway.
  const west = front([417, 144], [417, 217])
  windows(west, [156, 206], 2.6, 1.5, 1.3)
  door(kit, west.f, west.u(180), yard, 1.05, 2.15)
  windows(west, [155, 172, 189, 206], 5.75, 1.3, 1.35)
  band(west, 4.7, { high: .22, out: .16 })
  lamps(west, [168], 3.9)
  for (const [a, b] of [[[414, 236], [429, 263]], [[414, 217], [414, 236]]] as const) band(front(a, b), 4.7, { high: .22, out: .16 })
  windows(front([414, 236], [429, 263]), [249], 5.75, 1.3, 1.35)
  const above = front([434, 276], [562, 276])
  windows(above, [446, 484, 512, 550], 2.6, 1.5, 1.3)
  for (const p of [466, 531]) door(kit, above.f, above.u(p), yard, 1.05, 2.15)
  for (const p of [446, 465, 484, 503, 522, 541]) window(kit, above.f, above.u(p), 5.75, 1.25, 1.35)
  above.f.block(skins.cast, above.length / 2, (porch.bottom + porch.top) / 2, .625, above.length, porch.top - porch.bottom, 1.25,
    { grain: 8 })
  above.f.box(skins.cast, above.length / 2, 4.82, 1.22, above.length + .06, .1, .1, { tint: sill, step: 1.5 })
  for (let k = 0; k <= 5; k++) above.f.box(skins.cast, .2 + (above.length - .4) * k / 5, 4.4, .5, .22, .42, 1, { tint: sill, step: .4 })
  railing(kit, [above.f.at(.04, 4.84, .04), above.f.at(.04, 4.84, 1.18), above.f.at(above.length - .04, 4.84, 1.18),
    above.f.at(above.length - .04, 4.84, .04)], 1, 1.6)
  lamps(above, [456, 521], 3.9)
  pipes(above, [436], yard, 4.5)
  const corner = front([562, 276], [599, 256])
  band(corner, 4.7, { high: .22, out: .16 })
  windows(corner, [571, 589], 5.75, 1.25, 1.35)
  windows(corner, [580], 2.6, 1.5, 1.3)

  // Both sides of the revetment lane.
  for (const [a, b, places] of [[[615, 141], [612, 121], []], [[612, 121], [608, 90], [106]]] as const) {
    const w = front(a, b)
    windows(w, places, 2.4, 1.3, 1.1)
    windows(w, places, 5.6, 1.3, 1.3)
    band(w, 4.7, { high: .2, out: .14 })
  }
  const stoop = front([598, 163], [598, 147])
  door(kit, stoop.f, stoop.u(155), 0, 1.2, 2.2)
  const raised = front([596, 199], [596, 176])
  door(kit, raised.f, raised.u(184), 1.2, 1.05, 2.15)
  lamps(raised, [191.5], 3.5)
  windows(front([599, 256], [599, 219]), [238], 3, 1.5, 1.3)
  band(front([599, 256], [599, 214]), 4.7, { high: .2, out: .14 })
  windows(front([599, 256], [599, 214]), [228, 246], 5.75, 1.25, 1.35)

  // The outlet works towards the lane and the ramp.
  const inner = front([652, 141], [652, 219])
  windows(inner, [153, 170, 187, 204], 5.6, 1.5, 1.3)
  band(inner, 4.6, { out: .12, high: .2 })
  vent(inner, 176, .5, 1.6, 1.1)
  pipes(inner, [143.4, 216.6], 0, 9.3)
  lamps(inner, [161, 195], 3.4)
  const back = front([761, 121], [672, 121])
  windows(back, [750, 689], 5.6, 1.5, 1.3)
  windows(front([739, 124], [706, 124]), [722.5], 5.6, 1.5, 1.3)
  band(back, 4.6, { out: .12, high: .2 })
  pipes(back, [759.4, 673.6], 0, 9.3)
  door(kit, front([739, 124], [706, 124]).f, 2.06, 0, 2.2, 2.4, 2)
  lamps(back, [745, 692], 3.4)
  for (const [a, b] of [[[781, 141], [761, 121]], [[672, 121], [652, 141]], [[781, 158], [781, 141]], [[792, 178], [792, 158]]] as const)
    band(front(a, b), 4.6, { out: .12, high: .2 })
  windows(front([781, 141], [761, 121]), [771], 5.6, 1.5, 1.3)
  windows(front([672, 121], [652, 141]), [662], 5.6, 1.5, 1.3)

  // The house with the television, seen from the lane.
  const tv = front([617, 64], [661, 64])
  windows(tv, [628, 650], dock + 1, 1.4, 1.2)
  band(tv, dock, { high: .18 })
  pipes(tv, [619], 0, 5.4)
  const stage = front([661, 64], [748, 64])
  lamps(stage, [702], 4.5)
  windows(stage, [669], dock + 1, 1, 1.1)

  // Unloading dock and the ramp to A.
  const dockWest = front([787, 251], [787, 178])
  door(kit, dockWest.f, dockWest.u(208), dock, 2.4, 2.6, 2)
  windows(dockWest, [240, 187], 5.9, 1.5, 1.3)
  windows(dockWest, [234], 3.4, 1.5, 1.3)
  band(dockWest, 5.5, { out: .12, high: .2 })
  lamps(dockWest, [222], 5)
  const galleryDoor = front([871, 226], [871, 253])
  door(kit, galleryDoor.f, galleryDoor.length / 2, dock, 2.5, 2.8, 2)
  const eastDock = front([865, 190], [865, 226])
  lamps(eastDock, [214], 4.6)
  const rampWall = front([790, 411], [790, 297])
  windows(rampWall, [396, 372, 348, 324, 305], 5.9, 1.5, 1.3)
  band(rampWall, 5, { out: .12, high: .2 })
  pipes(rampWall, [360], 0, 9.3)
  lamps(rampWall, [384, 336], 4.2)
  const bend = front([709, 418], [783, 418])
  windows(bend, [722, 746, 770], 3.5, 1.5, 1.3)
  windows(bend, [722, 746, 770], 6.6, 1.5, 1.3)
  band(bend, 5.5, { out: .12, high: .2 })
  pipes(bend, [711], 0, 9.3)
  lamps(bend, [758], 3)

  // The strip above the ramp follows the foot of the dam.
  for (const [z0, z1] of [[303, 352], [374, 424], [470, 518]] as const) {
    const w = front([856, z0], [856, z1])
    for (let u = .5; u < w.length; u += 2.4) w.f.box(skins.cast, u, (dock + 7.2) / 2, .06, .4, 7.2 - dock, .16, { tint: 0xe4e5dd, step: 1 })
    // Two pipes come out of the wall and go back into it. They stay close to
    // it, so that nobody walks through them.
    const way = [[.3, -.1], [.3, .15], [w.length - .3, .15], [w.length - .3, -.1]] as const
    for (const [y, r] of [[dock + .78, .08], [dock + 1.03, .055]] as const)
      pipe(kit, way.map(([u, out]) => w.f.at(u, y, out)), r, y > dock + 1 ? 0xb9a48a : 0x93b09f)
    band(w, 5.4, { out: .14, high: .2 })
  }
  lamps(front([856, 374], [856, 424]), [399], 4.6)
  const strip = front([752, 492], [828, 492])
  windows(strip, [768, 790, 812], 3.6, 1.5, 1.2)
  band(strip, 5.3)
  const entrance = front([804, 518], [778, 518])
  windows(entrance, [793], 3.6, 1.5, 1.2)
  band(entrance, 5.3)
  lamps(entrance, [783], 4.3)

  // Below the powerhouse, along the last ramp to A.
  const annex = front([724, 568], [627, 568])
  windows(annex, [708, 684, 660, 640], 3.6, 1.6, 1.3)
  band(annex, 5.6)
  pipes(annex, [722], 0, 6.8)
  lamps(annex, [696, 650], 3)

  // The powerhouse looks over the platform towards A. A gate below it leads to
  // the workshops.
  const gable = front([600, 601], [600, 641])
  window(kit, gable.f, gable.u(621), hall + 1.15, 3.2, 3.5, { cols: 6, rows: 6 })
  door(kit, gable.f, gable.u(621), dock, 2.8, 2.05, 2)
  // The ladder beside it would be hard to see without a lamp.
  kit.sconce(gable.f, gable.u(636), dock + 1.85, 3)

  // The control building over the forecourt.
  const control = front([676, 404], [485, 404])
  windows(control, [660, 636, 545, 520], 2.6, 1.7, 1.3)
  windows(control, [664, 638, 612, 586, 560, 534, 508], 5.6, 1.9, 1.35)
  band(control, 5.05, { out: .3, high: .16 })
  door(kit, control.f, control.u(611), yard, 1.9, 2.4, 2)
  pipes(control, [674, 487], yard, 8.3)
  lamps(control, [622, 571], 3.9)
  pipes(front([485, 404], [485, 376]), [380], yard, 8.3)

  // Switchyard: the offices to the west and the spares yard to the north.
  const office = front([394, 643], [394, 556])
  windows(office, [630, 610, 590, 570], 5.6, 1.9, 1.4)
  windows(office, [622, 577], 3.05, 1.9, 1.2)
  band(office, 5.05, { out: .3, high: .16 })
  lamps(office, [600], 3.9)
  const spares = front([531, 499], [666, 499])
  windows(spares, [563, 584, 628, 650], 3.4, 1.6, 1.25)
  windows(spares, [545, 567, 589, 611, 633, 655], 6.3, 1.6, 1.3)
  band(spares, 5.75, { out: .3, high: .16 })
  door(kit, spares.f, spares.u(606), dock, 1.2, 2.2)
  pipes(spares, [533, 663], dock, 8.3)
  lamps(spares, [595, 640], 4.7)

  // The defenders' side: offices along the road and beside the great stair.
  const roadEast = front([256, 471], [256, 525])
  windows(roadEast, [482, 500, 516], 2.2, 1.4, 1.3)
  windows(roadEast, [482, 500, 516], 5.6, 1.4, 1.4)
  const lodge = front([268, 596], [268, 639])
  windows(lodge, [607, 628], 5.6, 1.6, 1.4)
  windows(lodge, [628], 2.2, 1.6, 1.3)
  door(kit, lodge.f, lodge.u(606), 0, 1.1, 2.2)
  for (const w of [roadEast, lodge, front([280, 525], [280, 549]), front([282, 646], [282, 661])]) band(w, 4.9, { out: .22, high: .16 })
  lamps(lodge, [616], 3.2)
  const stair = front([281, 667], [347, 667])
  windows(stair, [297, 319, 339], 5.8, 1.6, 1.4)
  band(stair, 5.2, { out: .22, high: .16 })
  lamps(stair, [308], 4.6)

  // Canteen and workshop around the repair yard.
  const canteen = front([252, 264], [97, 264])
  windows(canteen, [243, 222, 201], 2.7, 2.1, 1.3, { cols: 4 })
  windows(canteen, [146, 121], 2.7, 2.1, 1.3, { cols: 4 })
  lamps(canteen, [189, 106], 3.7)
  const workshop = front([252, 197], [252, 264])
  const [wu, wide, high] = [workshop.u(230), 3.4, 3.5]
  workshop.f.sheet(skins.machine, wu - wide / 2, yard, wu + wide / 2, yard + high, .01, { tint: 0xdde6de, cast: false })
  for (let y = yard + .1; y < yard + high; y += .11)
    workshop.f.box(skins.machine, wu, y, .015, wide - .1, .05, .025, { tint: 0xcfdbd1, cast: false })
  for (const s of [-1, 1]) workshop.f.box(skins.machine, wu + s * (wide / 2 + .05), yard + high / 2, .05, .12, high, .12, { tint: green })
  workshop.f.box(skins.machine, wu, yard + high + .16, .14, wide + .3, .34, .3, { tint: green })
  windows(workshop, [204, 256], 4.2, 1.3, 1.1)
  band(workshop, 5.7)
  lamps(workshop, [212, 249], 4.9)
  pipes(workshop, [262], yard, 7.3)

  // Windows that light the rooms, in the colour of each.
  for (const [room, a, b, places, y, wide, high, cols, rows] of [
    ['dormitory', [254, 72], [201, 72], [239, 214], dormitory + 1, 1.75, 1.4, 3, 3],
    ['dormitory', [201, 72], [175, 72], [188], dormitory + 1, 1.75, 1.4, 3, 3],
    ['kitchen', [318, 127], [318, 74], [114, 92], bank + 1.15, 1.5, 1.2, 3, 3],
    ['clubroom', [641, 52], [596, 52], [628, 607], dock + 1, 1.4, 1.2, 3, 3],
    ['canteen', [130, 268], [162, 268], [146], yard + 1.2, 2.1, 1.3, 4, 3],
    ['turbines', [791, 702], [718, 702], [774, 742], hall + 1.5, 2.6, 3.9, 4, 6],
    ['turbines', [660, 702], [621, 702], [641], hall + 1.5, 2.6, 3.9, 4, 6],
    ['turbines', [718, 706], [660, 706], [704, 674], hall + 1.5, 2.6, 3.9, 4, 6],
    ['turbines', [621, 611], [657, 611], [640], hall + 3.3, 2.6, 2, 4, 3],
    ['turbines', [657, 607], [684, 607], [670.5], hall + 3.3, 2.6, 2, 4, 3],
    ['turbines', [695, 607], [721, 607], [708], hall + 3.3, 2.6, 2, 4, 3],
  ] as readonly (readonly [RoomName, Spot, Spot, readonly number[], number, number, number, number, number])[])
    windows(front(a, b), places, y, wide, high, { lit: true, cols, rows, tint: rooms[room].frame })
}
