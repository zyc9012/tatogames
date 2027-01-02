import { choices } from '../choices.ts'
import { Frame, type Fabric } from '../fabric.ts'
import type { Skins } from './finishes.ts'
import { lookAt } from './looks.ts'
import { mx, mz } from './plan.ts'
import { eaves, type Eave } from './skyline.ts'
import { reach } from './town.ts'

const overhang = .52
const slope = .5
// Rows of concave tiles with convex ones over their joints.
const pitch = .25
const rib = [[0, .052], [.062, .022], [.125, -.014], [.188, .022]] as const
const slate = 0x9aa3a6

type Edge = readonly [out: number, height: number]

interface Ends {
  // How far each end moves along the wall per metre towards the ridge.
  left?: number
  right?: number
}

// Tiles from an eave up to a ridge, both given as distance out and height.
export function tiles(f: Frame, skins: Skins, u0: number, u1: number, low: Edge, high: Edge, { left = 0, right = 0 }: Ends = {}) {
  const run = low[0] - high[0]
  const rise = high[1] - low[1]
  const length = Math.hypot(run, rise)
  const [cos, sin] = [run / length, rise / length]
  const from = Math.min(u0, u0 + left * run)
  const to = Math.max(u1, u1 - right * run)
  const count = Math.max(1, Math.round((to - from) / pitch))
  const step = (to - from) / count
  const columns = count * rib.length + 1
  const rows = 2
  const spot = (column: number) => {
    const i = Math.floor(column / rib.length)
    const [across, lift] = rib[column % rib.length]!
    const next = rib[(column + 1) % rib.length]!
    const last = rib[(column + rib.length - 1) % rib.length]!
    const u = Math.min(to, from + i * step + across * step / pitch)

    // Cut the course where a hip or valley crosses it.
    let start = 0
    let end = 1
    for (const [edge, shift, side] of [[u0, left * run, 1], [u1, -right * run, -1]] as const) {
      if (!shift) continue
      const t = (u - edge) / shift
      if (shift * side > 0) end = Math.min(end, Math.max(0, (u - edge) * side < 0 ? 0 : t))
      else start = Math.max(start, Math.min(1, (u - edge) * side > 0 ? 0 : t))
    }
    const lean = (next[1] - last[1]) / (((next[0] - last[0] + pitch) % pitch) || pitch)
    return { u, lift, start, end: Math.max(start, end), lean }
  }
  f.fabric.sheet(skins.roof, columns, rows, (column, row, p, n) => {
    const { u, lift, start, end, lean } = spot(column)
    const t = start + (end - start) * row / (rows - 1)
    p.copy(f.at(u, low[1] + t * rise + lift * cos, low[0] - t * run + lift * sin))
    n.copy(f.out).multiplyScalar(sin).addScaledVector(f.right, -lean)
    n.y += cos
    n.normalize()
    return [u / (pitch * 15), t * length / skins.roof.tile]
  }, { tint: slate })

  // The open ends of the lowest course.
  f.fabric.sheet(skins.roof, columns, 2, (column, row, p, n) => {
    const { u, lift, start } = spot(column)
    p.copy(f.at(u, low[1] + start * rise + (row ? lift * cos : -.05), low[0] - start * run + (row ? lift * sin : -.004)))
    n.copy(f.out)
    return [u / (pitch * 15), .04 * row]
  }, { tint: 0x7d8588, cast: false })
}

const mortar = { tint: 0xc4c2ba, cast: false, grain: 4 } as const

// The mortar bed seen from below where tiles overhang a wall.
export function bed(f: Frame, skins: Skins, u0: number, u1: number, low: Edge, high: Edge, { left = 0, right = 0 }: Ends = {}) {
  const run = low[0] - high[0]
  f.fabric.quad(skins.lime, f.at(u0 + left * run, high[1] - .05, high[0]), f.at(u1 - right * run, high[1] - .05, high[0]),
    f.at(u0, low[1] - .05, low[0] - .005), f.at(u1, low[1] - .05, low[0] - .005), mortar)
}

// The open end of a coping: mortar fills the space below the tiles, and a row
// of them lies along its edge. The slopes go from the side that the frame faces
// over the ridge. `wall` is where the wall below ends.
export function verge(f: Frame, skins: Skins, u: number, side: -1 | 1, slopes: readonly Edge[], wall = u) {
  const near = slopes[0]!, far = slopes.at(-1)!, y = near[1] - .05
  const peak = slopes.reduce((a, b) => b[1] > a[1] ? b : a), p = f.at(u, peak[1], peak[0])
  const [a, b] = side < 0 ? [far, near] : [near, far]
  f.fabric.quad(skins.lime, f.at(u, y, a[0]), f.at(u, y, b[0]), p, p, mortar)
  const [u0, u1] = [Math.min(u, wall), Math.max(u, wall)]
  if (u1 > u0) f.fabric.quad(skins.lime, f.at(u0, y, far[0]), f.at(u1, y, far[0]), f.at(u0, y, near[0]), f.at(u1, y, near[0]), mortar)
  for (const [i, next] of slopes.slice(1).entries()) {
    const last = slopes[i]!
    f.fabric.rod(skins.roof, f.at(u, last[1] + .012, last[0]), f.at(u, next[1] + .012, next[0]), .048, { tint: slate }, 7, 1, true)
  }
}

export function ridge(f: Frame, skins: Skins, u0: number, u1: number, y: number, out: number, height = .2) {
  const length = u1 - u0
  if (length < .1) return
  // Both slopes of a roof draw the same ridge, and others cross it. One size
  // for each direction keeps their faces apart.
  const grow = .004 * (Math.round(2 * f.yaw / Math.PI) & 3)
  f.box(skins.roof, (u0 + u1) / 2, y + (height + grow) / 2, out, length, height + grow, .13 + 2 * grow, { tint: 0x8b9396 })
  f.fabric.rod(skins.roof, f.at(u0, y + height, out), f.at(u1, y + height, out), .075 + grow, { tint: slate }, 8, 1, true)
}

// The upturned end of a stepped gable, which gives the walls their name.
function horsehead(f: Frame, skins: Skins, u: number, y: number, out: number, side: number) {
  f.box(skins.roof, u + side * .03, y + .2, out, .34, .1, .2, { tint: 0x8b9396 }, 0, side * .38)
  f.box(skins.roof, u + side * .17, y + .32, out, .13, .12, .16, { tint: slate }, 0, side * .8)
}

// Two short courses of tiles and a ridge over a free-standing wall.
function coping(f: Frame, skins: Skins, u0: number, u1: number, y: number, middle: number, half: number, ends: readonly (-1 | 1)[]) {
  const lift = half * .5
  tiles(f, skins, u0, u1, [middle + half, y], [middle, y + lift])
  bed(f, skins, u0, u1, [middle + half, y], [middle, y + lift])
  const back = new Frame(f.fabric, ...backside(f, u0 + u1, middle), [-f.out.x, -f.out.z])
  tiles(back, skins, u0, u1, [half, y], [0, y + lift])
  bed(back, skins, u0, u1, [half, y], [0, y + lift])
  ridge(f, skins, u0, u1, y + lift - .02, middle, .12)
  for (const side of ends) {
    const u = side < 0 ? u0 : u1
    verge(f, skins, u, side, [[middle + half, y], [middle, y + lift], [middle - half, y]], u - .1 * side)
  }
}

// Mirror the wall's own axis, so that both sides share their measurements.
function backside(f: Frame, span: number, middle: number): [number, number] {
  const p = f.at(span, 0, middle)
  return [p.x, p.z]
}

// A party wall rises in steps through the roof and carries its own copings.
// It starts on brackets in front of the eaves.
function party(f: Frame, skins: Skins, u: number, top: number, depth: number, thick = .32) {
  const levels = Math.max(2, Math.round((depth + .5) / 1.25))
  const nose = overhang + .12
  const step = (depth + nose + .3) / levels
  for (let i = 0; i < levels; i++) {
    const near = nose - i * step
    const y = top + .5 + i * .56
    const base = i ? top + i * .4 : top - .5
    // Each step reaches into the last one and is a little thinner or thicker.
    f.block(skins.lime, u, (y + base) / 2, near - step / 2, thick - .008 * (i % 2), y - base, step + (i ? .01 : 0), { eaves: y },
      i ? 'b' : '')
    const across = new Frame(f.fabric, ...backside(f, u, 0), [f.right.x, f.right.z])
    // This frame faces along the street, so its own axis runs into the house.
    coping(across, skins, -near - .1, -near + step + (i + 1 < levels ? .04 : .1), y - .03, 0, .3, i + 1 < levels ? [-1] : [-1, 1])
    horsehead(across, skins, -near - .1, y + .1, 0, -1)
  }
  for (const [i, out] of [.36, .2, .08].entries()) {
    f.box(skins.paver, u, top - .56 - i * .12, out / 2, thick - .02, .11, out + .16, { tint: 0xc9cdcb })
  }
}

// A wall that climbs in steps from both ends towards its middle. It stands a
// little proud of the house below it.
export function stepped(f: Frame, skins: Skins, length: number, top: number, skin = skins.lime, tint = 0xffffff) {
  const steps = Math.max(1, Math.round(length / 3))
  const nose = overhang + .1
  const width = (length + 2 * nose) / (2 * steps + 1)
  const thick = .34
  for (let i = -steps; i <= steps; i++) {
    const level = steps - Math.abs(i)
    const y = top + .45 + level * .55
    const centre = length / 2 + i * width
    const base = top - (level ? .02 : .34)
    f.block(skin, centre, (y + base) / 2, .008 - thick / 2, width, y - base, thick, { tint, eaves: y }, level ? 'b' : '')
    // Only the open ends stand out over the step below.
    const [l, r] = i ? [i < 0 ? .1 : 0, i > 0 ? .1 : 0] : [.05, .05]
    coping(f, skins, centre - width / 2 - l, centre + width / 2 + r, y - .03, -thick / 2, .34, i ? [Math.sign(i) as -1 | 1] : [-1, 1])
    if (i) horsehead(f, skins, centre + Math.sign(i) * (width / 2 + .06), y + .1, -thick / 2, Math.sign(i))
  }
}

// The end wall of a house, stepping up towards the ridge behind it.
function gable(f: Frame, skins: Skins, e: Eave) {
  const thick = .34
  stepped(f, skins, e.length, e.top)
  for (const side of [0, 1]) {
    for (const [i, reach] of [.4, .22].entries()) {
      f.box(skins.paver, side ? e.length + reach / 2 : -reach / 2, e.top - .4 - i * .12, -thick / 2, reach, .11, thick - .03,
        { tint: 0xc9cdcb })
    }
  }
}

const roofed = (e: Eave) => e.kind === 'house' && e.length >= 2 && e.depth > .9
// A lower neighbour may bring its own roof.
const roofless = ({ a: [x, z], normal, length }: Eave) => {
  const [nx, nz] = normal, u = length / 2
  return !!lookAt(x + nz * u - .3 * nx, z - nx * u - .3 * nz, normal)?.roofless
}
const coped = (e: Eave) => (e.kind === 'wall' || (e.kind === 'house' && !roofed(e))) && e.length > .5 && e.depth > .1 && !roofless(e)

// Outside the last walls of the town there is nobody to look up at their tiles.
const atBorder = ({ a: [x, z], normal: [nx, nz] }: Eave) => (nx > .9 && Math.abs(x - mx(reach.x1)) < .01) ||
  (nz < -.9 && Math.abs(z - mz(reach.z0)) < .01) || (nz > .9 && Math.abs(z - mz(reach.z1)) < .01)

// Free-standing walls and narrow pieces of houses have copings instead of a
// roof. They turn round an outer corner, and end before a side that is too
// short for one.
function wallTop(f: Frame, skins: Skins, e: Eave) {
  const [l, r] = e.ends.map(({ turn, next }) => ({
    turn: next && turn > 0 && coped(next) ? turn : 0, open: !!next && turn > 0 && !coped(next),
  })) as [{ turn: number, open: boolean }, { turn: number, open: boolean }]
  const deep = Math.min(.42, e.depth / 2, e.length / Math.max(.01, l.turn + r.turn))
  const low: Edge = [.2, e.top - .02], high: Edge = [-deep, e.top + .5 * deep + .08], hips = { left: l.turn, right: r.turn }
  const u0 = l.turn ? -.2 * l.turn : -.055, u1 = e.length + (r.turn ? .2 * r.turn : .055)
  tiles(f, skins, u0, u1, low, high, hips)
  bed(f, skins, u0, u1, low, [0, e.top + .08], hips)
  const from = l.turn ? deep * l.turn : u0, to = r.turn ? e.length - deep * r.turn : u1
  ridge(f, skins, from, to, high[1] - .03, -deep, .13)
  if (l.open) verge(f, skins, u0, -1, [low, high], 0)
  if (r.open) verge(f, skins, u1, 1, [low, high], e.length)
  // One of the two sides at a corner brings the tiles over the joint and the
  // stone below it.
  if (r.turn) f.fabric.rod(skins.roof, f.at(u1, low[1] + .03, low[0]), f.at(to, high[1] + .03, high[0]), .062, { tint: slate }, 7, 1, true)
  const stone = e.length + (r.turn ? .095 * r.turn : 0)
  f.box(skins.paver, stone / 2, e.top - .09, .045, stone, .09, .1, { tint: 0xc9cdcb, cast: false })
}

const isGable = (e: Eave) => roofed(e) && e.length > 2.6 && e.length < 9.5 &&
  e.ends.every(({ turn, next }) => turn > .5 && next && next.length > e.length * .9 && next.length > 4) &&
  !(e.ends[0].next!.length < 9.5 && e.length === e.ends[0].next!.length)

export function roofs(fabric: Fabric, skins: Skins) {
  const gables = new Set<Eave>()
  for (const e of [...eaves].sort((a, b) => a.length - b.length)) {
    if (isGable(e) && !e.ends.some(({ next }) => gables.has(next!))) gables.add(e)
  }

  for (const e of eaves) {
    const f = new Frame(fabric, ...e.a, e.normal)
    if (coped(e) && !atBorder(e)) wallTop(f, skins, e)
    if (!roofed(e) || roofless(e)) continue
    if (gables.has(e)) {
      gable(f, skins, e)
      continue
    }

    const random = choices(...e.a)
    const joint = ({ turn, next }: Eave['ends'][number]) => ({
      gable: !!next && gables.has(next), turn: next && roofed(next) && !gables.has(next) ? turn : 0,
    })
    const [l, r] = [joint(e.ends[0]), joint(e.ends[1])]
    let depth = Math.min(2.7, e.depth - .3, Math.max(.7, e.depth / 2))
    const pinch = Math.max(0, l.turn) + Math.max(0, r.turn)
    if (pinch) depth = Math.min(depth, (e.length - .1) / pinch)
    const y = e.top + .05
    const u0 = l.gable ? .34 : 0
    const u1 = e.length - (r.gable ? .34 : 0)
    const low: Edge = [overhang, y - overhang * slope]
    const high: Edge = [-depth, y + depth * slope]
    // Both ends are measured at the lower edge of the tiles.
    tiles(f, skins, u0 - overhang * l.turn, u1 + overhang * r.turn, low, high, { left: l.turn, right: r.turn })
    ridge(f, skins, u0 + depth * l.turn, u1 - depth * r.turn, high[1] - .04, -depth)

    // Taller streets look over the ridge at the plain far side. It ends where
    // the hips on both sides of it meet.
    const back = Math.min(2 * depth, Math.max(depth + .1, e.depth))
    const taper = l.turn + r.turn
    const far = taper > 0 ? Math.max(depth, Math.min(back, (u1 - u0) / taper)) : back
    const foot = high[1] + (e.top - high[1]) * (far - depth) / (back - depth)
    if (far > depth + .01) {
      fabric.quad(skins.roof, f.at(u1 - far * r.turn, foot, -far), f.at(u0 + far * l.turn, foot, -far),
        f.at(u1 - depth * r.turn, high[1], -depth), f.at(u0 + depth * l.turn, high[1], -depth), { tint: slate, grain: 3 })
    }

    const [a, b] = [f.at(u0, y - .05, 0), f.at(u1, y - .05, 0)]
    const [v0, v1] = [u0 - overhang * l.turn, u1 + overhang * r.turn]
    fabric.quad(skins.plank, a, b, f.at(v0, low[1] - .05, overhang - .012), f.at(v1, low[1] - .05, overhang - .012),
      { tint: 0xcabba9, cast: false })
    f.box(skins.plank, (v0 + v1) / 2, low[1] - .035, overhang - .03, v1 - v0, .1, .035, { tint: 0xbfae9d, cast: false })
    for (const [i, out] of [.14, .09, .045].entries()) {
      f.box(skins.paver, (u0 + u1) / 2, e.top - .13 - i * .075, out / 2, u1 - u0, .07, out + .04, { tint: 0xc9cdcb, cast: false })
    }

    // Close the open ends with a verge, and split long roofs with party walls.
    for (const [end, side] of [[l, 0], [r, 1]] as const) {
      const next = e.ends[side].next
      if (end.gable || end.turn || (next && next.length >= 2 && e.ends[side].turn < -.5)) continue
      // Just outside the side wall of the house.
      const u = side ? u1 + .015 : u0 - .015
      fabric.rod(skins.roof, f.at(u, low[1] + .04, low[0]), f.at(u, high[1] + .04, high[0]), .07, { tint: slate }, 7, 1, true)
      // In front of the wall, its foot follows the boards below the eaves.
      const over = f.at(u, y, 0)
      for (const [p, q, r, t] of [[f.at(u, low[1] - .05, low[0]), f.at(u, y - .05, 0), f.at(u, low[1], low[0]), over],
        [f.at(u, e.top - .1, 0), f.at(u, e.top - .1, high[0]), over, f.at(u, high[1], high[0])]] as const) {
        fabric.quad(skins.lime, p, q, r, t, { cast: false })
        fabric.quad(skins.lime, q, p, t, r, { cast: false })
      }
    }
    const count = Math.floor(e.length / random.between(6.5, 9.5))
    for (let i = 1; i < count; i++) {
      const u = e.length * (i + random.between(-.12, .12)) / count
      if (depth > 1.2 && random.chance(.75)) party(f, skins, u, e.top, depth)
    }
  }
}
