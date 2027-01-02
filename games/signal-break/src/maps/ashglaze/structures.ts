import { Matrix4, Vector3 } from 'three'
import { Frame, type Fabric, type Paint } from '../fabric.ts'
import type { Solid } from '../geometry.ts'
import { groundBelow, river, roomAt } from './elevations.ts'
import { timber, type Finish, type Skins } from './finishes.ts'
import {
  bends, bridge, bridgeRoof, bridgeSlope, galleries, leanTo, loggia, lookout, parapets, posts, quay, rails, stairhead, stairWalls,
} from './layout.ts'
import { crawlway, drain, drainCover, flights, mx, mz, stairs, upstairs } from './plan.ts'
import { bed, ridge, tiles, verge } from './roofs.ts'

const granite = 0xd3d5d1

// The four sides of a solid as frames, with their lengths.
export function sides(fabric: Fabric, s: Solid) {
  if (s.leaf) {
    const { x, z, ux, uz, width, halfDepth } = s.leaf
    const [cx, cz] = [x + ux * width / 2, z + uz * width / 2]
    return [[uz, -ux, halfDepth, width], [-uz, ux, halfDepth, width], [ux, uz, width / 2, 2 * halfDepth],
      [-ux, -uz, width / 2, 2 * halfDepth]]
      .map(([nx, nz, out, length]) => ({
        frame: new Frame(fabric, cx + nx! * out! - nz! * length! / 2, cz + nz! * out! + nx! * length! / 2, [nx!, nz!]), length: length!,
      }))
  }
  return ([[0, 1, s.x0, s.z1, s.x1 - s.x0], [0, -1, s.x1, s.z0, s.x1 - s.x0], [1, 0, s.x1, s.z1, s.z1 - s.z0],
    [-1, 0, s.x0, s.z0, s.z1 - s.z0]] as const)
    .map(([nx, nz, x, z, length]) => ({ frame: new Frame(fabric, x, z, [nx, nz]), length }))
}

const groundAt = (f: Frame, u: number, y: number, foot: number) => {
  const p = f.at(u, y, .1)
  return groundBelow(p.x, y, p.z, foot)
}

// Plaster a free-standing wall down to the ground on every side of it. Two
// faces in one plane flicker, so set a wall back by a few millimetres where it
// may stand flush with a house or another wall.
export function plaster(fabric: Fabric, skin: Skins[Finish], s: Solid, paint: Paint = {}, { lid = true, inset = 0 } = {}) {
  for (const { frame, length } of sides(fabric, s)) {
    const low = [.05, length - .05].map(u => {
      const ground = groundAt(frame, u, s.top - .1, s.bottom)
      return ground < s.bottom - .05 ? s.bottom : Math.max(s.bottom, ground) - .02
    }) as [number, number]
    if (Math.min(...low) >= s.top - .05) continue
    fabric.quad(skin, frame.at(0, low[0], -inset), frame.at(length, low[1], -inset), frame.at(0, s.top, -inset),
      frame.at(length, s.top, -inset), { ground: low, eaves: s.top + .1, ...paint })
    // A ledge just below the floor closes the slit in front of a wall that is set back.
    if (!inset || low[0] <= Math.max(s.bottom, river) || Math.abs(low[0] - low[1]) > .001) continue
    const ledge = (u: number, out: number) => frame.at(u, low[0] + .017 - 1.2 * inset, out)
    fabric.quad(skin, ledge(0, .02), ledge(length, .02), ledge(0, -inset - .005), ledge(length, -inset - .005),
      { ...paint, grain: 2, cast: false })
  }
  if (!lid || s.leaf) return
  const p = (x: number, z: number) => new Vector3(x, s.top, z)
  fabric.quad(skin, p(s.x0, s.z1), p(s.x1, s.z1), p(s.x0, s.z0), p(s.x1, s.z0), paint)
}

// The wall's longer sides, for whatever runs along its top.
function along(fabric: Fabric, s: Solid) {
  const [front] = sides(fabric, s).sort((a, b) => b.length - a.length)
  const deep = s.leaf ? 2 * s.leaf.halfDepth : Math.min(s.x1 - s.x0, s.z1 - s.z0)
  return { f: front!.frame, length: front!.length, deep }
}

// Caps overlap where walls meet, so those of walls in a row differ in height
// and depth by a hair.
function capped(fabric: Fabric, skins: Skins, s: Solid, i: number) {
  const { f, length, deep } = along(fabric, s)
  const odd = i % 5
  f.box(skins.stone, length / 2, s.top + .035 + .003 * odd, -deep / 2, length + .08, .09, deep + .12 + .008 * odd, { tint: granite })
}

function tiled(fabric: Fabric, skins: Skins, s: Solid) {
  const { f, length, deep } = along(fabric, s)
  const back = new Frame(fabric, f.at(length, 0, -deep).x, f.at(length, 0, -deep).z, [-f.out.x, -f.out.z])
  const peak = s.top + .09 + deep * .25
  for (const side of [f, back]) {
    tiles(side, skins, -.05, length + .05, [.17, s.top], [-deep / 2, peak])
    bed(side, skins, -.05, length + .05, [.17, s.top], [0, s.top + .06])
  }
  ridge(f, skins, -.05, length + .05, peak - .02, -deep / 2, .11)
  for (const [u, side, wall] of [[-.05, -1, 0], [length + .05, 1, length]] as const)
    verge(f, skins, u, side, [[.17, s.top], [-deep / 2, peak], [-deep - .17, s.top]], wall)
}

function railing(fabric: Fabric, skins: Skins, s: Solid, i: number) {
  const { f, length, deep } = along(fabric, s)
  const y = s.bottom
  const height = s.top - s.bottom
  f.block(skins.plank, length / 2, y + height / 2 - .02, -deep / 2, length - .1, height - .16, deep * .74, { tint: timber, grain: 10 })
  f.box(skins.plank, length / 2, s.top - .02 + .003 * (i % 3), -deep / 2, length + .03, .08, deep + .03, { tint: timber })
  f.box(skins.plank, length / 2, y + .07, -deep / 2, length - .02, .14, deep * .8, { tint: timber })
  const count = Math.max(1, Math.round(length / 1.25))
  for (let i = 0; i <= count; i++) {
    f.box(skins.plank, .06 + (length - .12) * i / count, y + height / 2, -deep / 2, .12, height, deep * .86, { tint: timber })
  }
}

// A timber deck seen from below, with its joists.
function deck(fabric: Fabric, skins: Skins, s: Solid, finish: Finish = 'plank') {
  const [w, d] = [s.x1 - s.x0, s.z1 - s.z0]
  const y = (s.bottom + s.top) / 2
  const place = new Matrix4().makeTranslation((s.x0 + s.x1) / 2, y, (s.z0 + s.z1) / 2)
  fabric.block(skins[finish], place, [w, s.top - s.bottom, d], { tint: timber, grain: 10 })
  const alongX = w < d
  const span = alongX ? d : w
  const count = Math.max(1, Math.round(span / .95))
  for (let i = 0; i <= count; i++) {
    const at = .1 + (span - .2) * i / count
    fabric.box(skins.plank, alongX ? (s.x0 + s.x1) / 2 : s.x0 + at, s.bottom - .1, alongX ? s.z0 + at : (s.z0 + s.z1) / 2,
      alongX ? w : .13, .2, alongX ? .13 : d, { tint: timber })
  }
}

function steps(fabric: Fabric, skins: Skins) {
  for (const flight of flights) {
    if (crawlway.includes(flight)) continue
    const [x, z] = [(flight.x0 + flight.x1) / 2, (flight.z0 + flight.z1) / 2]
    const indoors = !!roomAt(x, flight.top + .6, z) && flight.top > 2 && Math.abs(flight.dx + flight.dz) > .4 && !!roomAt(x, upstairs, z)
    const treads = stairs.filter(s => s.x0 >= flight.x0 - .01 && s.x1 <= flight.x1 + .01
      && s.z0 >= flight.z0 - .01 && s.z1 <= flight.z1 + .01)
    const alongX = Math.abs(flight.dx) > Math.abs(flight.dz)
    const uphill = Math.sign(alongX ? flight.dx : flight.dz)
    for (const [i, s] of treads.entries()) {
      const depth = alongX ? s.x1 - s.x0 : s.z1 - s.z0
      // Their ends stand a little proud of the wall below them, every other one
      // a little more, since each lies on the next.
      const wide = .016 + .008 * (i % 2)
      const size = alongX ? [depth + .09, .24, s.z1 - s.z0 + wide] as const
        : [s.x1 - s.x0 + wide, .24, depth + .09] as const
      fabric.box(indoors ? skins.plank : skins.slab, (s.x0 + s.x1) / 2 + (alongX ? .005 * uphill : 0), s.top - .124,
        (s.z0 + s.z1) / 2 + (alongX ? 0 : .005 * uphill),
        ...size, { tint: indoors ? timber : 0xdadcd8 })
    }
  }
}

// Lean-to tiles over posts, from the wall down to the open side.
function gallery(fabric: Fabric, skins: Skins, s: Solid) {
  const { frame: f, length } = sides(fabric, s).find(({ frame }) => frame.out.x === 1)!
  const { low, high } = leanTo(s)
  const depth = -high[0]
  tiles(f, skins, -.12, length + .12, low, high)
  fabric.quad(skins.plank, f.at(-.1, high[1] - .1, high[0]), f.at(length + .1, high[1] - .1, high[0]),
    f.at(-.1, low[1] - .06, low[0] - .01), f.at(length + .1, low[1] - .06, low[0] - .01), { tint: timber, cast: false })
  f.box(skins.plank, length / 2, low[1] - .04, low[0] - .03, length + .22, .1, .035, { tint: timber })
  f.box(skins.plank, length / 2, s.bottom - .12, -.34, length + .2, .24, .2, { tint: timber })
  const count = Math.round(length / .62)
  for (let i = 0; i <= count; i++) {
    const u = length * i / count
    f.box(skins.plank, u, (low[1] + high[1]) / 2 - .16, (low[0] + high[0]) / 2, .08, .11, Math.hypot(depth + .3, high[1] - low[1]),
      { tint: timber }, Math.atan2(high[1] - low[1], depth + .3))
  }
  for (const u of [-.12, length + .12])
    fabric.rod(skins.roof, f.at(u, low[1] + .04, low[0]), f.at(u, high[1] + .04, high[0]), .065, { tint: 0x9aa3a6 }, 7, 1, true)
}

// The beams across the covered bridge, from south to north, above its posts.
const bays = 3
export const bridgeBeams = Array.from({ length: bays + 1 }, (_, i) =>
  bridgeRoof.z1 - .3 - (bridgeRoof.z1 - bridgeRoof.z0 - .6) * i / bays)

// The covered bridge over the alley, open above its rails.
function coveredBridge(fabric: Fabric, skins: Skins) {
  deck(fabric, skins, bridge, 'board')
  const { x0, x1, z0, z1, bottom } = bridgeRoof
  const middle = (x0 + x1) / 2
  for (const [x, z, nx] of [[x1, z1, 1], [x0, z0, -1]] as const) {
    const f = new Frame(fabric, x, z, [nx, 0])
    const length = z1 - z0
    const { low, high } = bridgeSlope
    tiles(f, skins, 0, length, low, high)
    fabric.quad(skins.plank, f.at(0, high[1] - .1, high[0]), f.at(length, high[1] - .1, high[0]), f.at(0, low[1] - .06, low[0] - .01),
      f.at(length, low[1] - .06, low[0] - .01), { tint: timber, cast: false, grain: 10 })
    f.box(skins.plank, length / 2, low[1] - .04, low[0] - .03, length, .1, .035, { tint: timber })
    f.box(skins.plank, length / 2, bottom - .1, -.18, length, .2, .16, { tint: timber })
    for (const beam of bridgeBeams) {
      const u = Math.abs(beam - z)
      f.box(skins.plank, u, (upstairs + bottom) / 2, -.18, .17, bottom - upstairs, .17, { tint: timber })
      for (const lean of [-1, 1]) if (u + lean * .4 > .2 && u + lean * .4 < length - .2) {
        f.box(skins.plank, u + lean * .25, bottom - .42, -.18, .08, .72, .08, { tint: timber, step: .2 }, 0, lean * -.72)
      }
      if (nx > 0) fabric.box(skins.plank, middle, bottom - .1, beam, x1 - x0 - .3, .2, .16, { tint: timber })
    }
  }
  const crown = new Frame(fabric, middle, z1, [1, 0])
  ridge(crown, skins, 0, z1 - z0, bridgeSlope.high[1] - .03, 0, .16)
}

function underpass(fabric: Fabric, skins: Skins) {
  const [x0, x1] = [mx(358), mx(368)]
  const paint = { grain: 14, ground: [drain, drain] as const, eaves: 3, cast: false }
  // Its two long sides, the slab over it and the wet floor. The streets draw
  // the walls beside the steps at both ends.
  for (const [x, nx] of [[x0, 1], [x1, -1]] as const) {
    const f = new Frame(fabric, x, mz(nx > 0 ? 565 : 488), [nx, 0])
    // One of them runs on to the wall beside the steps to the north.
    f.sheet(skins.stone, 0, drain - .1, mz(565) - mz(488) + (nx > 0 ? .1 : 0), drainCover.bottom + .02, 0, paint)
  }
  // The street at the top of the southern steps slopes across the last of them.
  const edge = (x: number, y = groundBelow(x, 2, mz(587.5))) => new Vector3(x, y, mz(587))
  fabric.quad(skins.slab, edge(x1, 1.48), edge(x0, 1.48), edge(x1), edge(x0), { cast: false })
  const p = (x: number, y: number, z: number) => new Vector3(mx(x), y, mz(z))
  fabric.quad(skins.mud, p(358, drain, 570), p(368, drain, 570), p(358, drain, 478), p(368, drain, 478), paint)
  fabric.quad(skins.stone, p(358, 1.45, 488), p(368, 1.45, 488), p(358, 1.45, 565), p(368, 1.45, 565), paint)
  for (const [z, nz] of [[488, -1], [565, 1]] as const) {
    const f = new Frame(fabric, nz > 0 ? x0 : x1, mz(z), [0, nz])
    f.box(skins.stone, (x1 - x0) / 2, 1.53, .045, x1 - x0, .17, .14, { tint: granite })
  }
  for (const s of stairs) {
    if (!crawlway.some(f => f.dx + f.dz && s.x0 >= f.x0 - .01 && s.x1 <= f.x1 + .01 && s.z0 >= f.z0 - .01 && s.z1 <= f.z1 + .01)) continue
    fabric.box(skins.slab, (s.x0 + s.x1) / 2, s.top - .124, (s.z0 + s.z1) / 2, s.x1 - s.x0 + .03, .24, s.z1 - s.z0 + .03,
      { tint: 0xc8cbc6 })
  }
}

export function structuresOf(fabric: Fabric, skins: Skins) {
  steps(fabric, skins)
  underpass(fabric, skins)
  coveredBridge(fabric, skins)
  for (const s of [loggia, stairhead, lookout]) deck(fabric, skins, s)
  rails.forEach((s, i) => railing(fabric, skins, s, i))
  for (const [i, s] of stairWalls.entries()) {
    plaster(fabric, skins.lime, s, { shift: 3 }, { lid: false, inset: .005 + .003 * (i % 3) })
    capped(fabric, skins, s, i)
  }
  for (const [i, s] of parapets.entries()) {
    const { f, length } = along(fabric, s)
    const rise = s.top - Math.max(groundAt(f, length / 2, s.top - .1, s.bottom), s.bottom)
    plaster(fabric, rise > 1.5 ? skins.lime : skins.stone, s, { shift: 7 }, { lid: false, inset: .005 + .003 * (i % 3) })
    if (rise > 1.5) tiled(fabric, skins, s)
    else capped(fabric, skins, s, i)
  }
  for (const [i, s] of bends.entries()) {
    plaster(fabric, skins.lime, s, { shift: 7 }, { lid: false, inset: .005 + .003 * i })
    tiled(fabric, skins, s)
  }
  for (const [i, s] of quay.entries()) {
    plaster(fabric, skins.stone, s, {}, { lid: false })
    capped(fabric, skins, s, i)
  }

  // Brick piers on stone bases carry the galleries beside both courts.
  gallery(fabric, skins, galleries.a)
  gallery(fabric, skins, galleries.b)
  for (const s of posts) {
    plaster(fabric, skins.brick, s, {}, { lid: false, inset: .008 })
    const [w, d] = [s.x1 - s.x0, s.z1 - s.z0]
    const [x, z] = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2]
    fabric.box(skins.stone, x, s.bottom + .16, z, w + .1, .36, d + .1, { tint: granite })
    fabric.box(skins.stone, x, s.top - .16, z, w + .1, .12, d + .1, { tint: granite })
    fabric.box(skins.plank, x, s.top + .03, z, w + .3, .16, .2, { tint: timber })
  }
}
