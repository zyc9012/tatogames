import { Vector3 } from 'three'
import { Frame, type Paint } from '../fabric.ts'
import { footprint } from '../geometry.ts'
import { rows, type Edge } from '../outlines.ts'
import { blocks, gables, slants } from './buildings.ts'
import { archway, band, course, filling, surround, type Kit } from './details.ts'
import { faces, type Face } from './faces.ts'
import { sage, type Finish } from './finishes.ts'
import { bridge, bWindow, ceilings, copings, gateRoofs, parapets, roadWalls, stairWall } from './layout.ts'
import { banks, kerbs, offcuts, scale } from './plan.ts'
import { styleAt, styles } from './styles.ts'

type Spot = readonly [x: number, z: number]
const lengthOf = ({ a, b }: Pick<Face, 'a' | 'b'>) => Math.hypot(b[0] - a[0], b[1] - a[1])

// The pieces of a face between which its base steps up with the ground.
function pieces(face: Face) {
  const [from, to] = face.ground, count = Math.max(1, Math.ceil(Math.abs(to - from) / .95 - .01)), { a, b } = face
  return Array.from({ length: count }, (_, i) => {
    const [s, t] = [i / count, (i + 1) / count]
    const mix = ([p, q]: readonly [number, number], at: number) => p + (q - p) * at
    const spot = (at: number): Spot => [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at]
    const part = (level: readonly [number, number]) => [mix(level, s), mix(level, t)] as const
    return { a: spot(s), b: spot(t), low: part(face.low), high: part(face.high), ground: part(face.ground) }
  })
}

interface Layer { finish: Finish, to: number, tint?: number, lift?: number }

// Fill a piece of a wall with its layers from the foot up.
type Levels = Pick<Face, 'low' | 'high' | 'ground'>
function fill(kit: Kit, f: Frame, length: number, { low, high, ground }: Levels, layers: readonly Layer[], paint: Paint, foot = .02) {
  // It reaches a little into the ground, or light shows below it.
  let from = low.map((y, i) => y - ground[i]! < .02 ? y - foot : y) as [number, number]
  for (const { finish, to: end, tint = 0xffffff, lift } of layers) {
    const to = [0, 1].map(i => Math.max(from[i]!, Math.min(high[i]!, end))) as [number, number]
    if (to[0] - from[0] < .01 && to[1] - from[1] < .01) continue
    kit.fabric.quad(kit.skins[finish], f.at(0, from[0], 0), f.at(length, from[1], 0), f.at(0, to[0], 0), f.at(length, to[1], 0),
      { ...paint, ground, tint, ...(lift !== undefined && { lift }) })
    from = to
  }
}

interface Plinth extends Edge {
  ground: readonly [number, number]
  tint: number
}

// Stone feet reach round the corners of a house but never over the next foot in
// the same wall.
function feet(kit: Kit, plinths: readonly Plinth[]) {
  for (const foot of plinths) {
    const { a, b, normal, ground, tint } = foot, length = lengthOf(foot), f = new Frame(kit.fabric, ...a, normal)
    const open = (end: Spot) => plinths.some(o => o !== foot && o.normal[0] * normal[0] + o.normal[1] * normal[1] > .999 &&
      [o.a, o.b].some(([x, z]) => Math.hypot(x - end[0], z - end[1]) < .01)) ? 0 : .042
    band(f, kit.skins.stone, -open(a), length + open(b), ground, .24, .045, { tint }, 0)
  }
}

// Every house outdoors: a stone plinth, the pale base, a string course and brick.
function front(kit: Kit, face: Face, strings: Map<string, Edge[]>, plinths: Plinth[]) {
  const eaves = Math.max(...face.high), paint: Paint = { eaves, shift: (face.mass.building!.length * 1.7) % 3 }
  for (const piece of pieces(face)) {
    const { a, b, low, high, ground } = piece, length = lengthOf(piece), f = new Frame(kit.fabric, ...a, face.normal)
    const middle = f.at(length / 2, 0, .15), style = styleAt(middle.x, middle.z, low[0])
    const top = Math.max(...ground) + style.height
    // Nobody comes near the upper walls or sees the outer ones well.
    const upper = { finish: style.brick, to: Infinity, tint: style === styles.boats ? 0x7f968a : 0xffffff }
    fill(kit, f, length, piece, [{ finish: style.base, to: top }, upper], { ...paint, grain: Math.min(...low) > top ? 6 : 11 })
    // Nothing runs across the door of the tower, which has bands beside it.
    if (face.mass.building === 'tower' && face.normal[1] < -.9) continue
    if (Math.abs(low[0] - ground[0]) < .02 && Math.abs(low[1] - ground[1]) < .02)
      plinths.push({ a, b, normal: face.normal, ground, tint: style === styles.embankment ? 0x6d6a66 : 0xe9e5dc })
    if (Math.max(...low) > top || Math.min(...high) < top + .6) continue
    const key = `${face.mass.building} ${top.toFixed(2)}`
    strings.set(key, [...strings.get(key) ?? [], { a, b, normal: face.normal }])
  }
}

// Rooms and passages. Their walls stay pale above a painted or tiled part.
function indoors(kit: Kit, face: Face) {
  const { a, normal, low, ground, ceiling } = face, { skins } = kit
  const f = new Frame(kit.fabric, ...a, normal), length = lengthOf(face), m = f.at(length / 2, 0, .2)
  const base = Math.max(...ground), paint: Paint = { eaves: ceiling, grain: 14 }
  const whole = Math.max(low[0] - ground[0], low[1] - ground[1]) < .02
  if (ceiling === ceilings.subway.bottom) {
    // Glazed from the floor to the ceiling, with a band of ox blood.
    fill(kit, f, length, face, [{ finish: 'glazed', to: Infinity, lift: 0 }], paint)
    if (!whole || length < .2) return
    band(f, skins.steel, 0, length, [ground[0], ground[1]], .17, .022, { tint: 0x26282a, cast: false }, .02)
    if (Math.abs(ground[0] - ground[1]) < .1) band(f, skins.steel, 0, length, base + 1.3, .13, .008, { tint: 0x7c2b22, cast: false }, .006)
  } else if (ceiling === gateRoofs.long.bottom) {
    for (const piece of pieces(face)) {
      const g = new Frame(kit.fabric, ...piece.a, normal), long = lengthOf(piece), top = Math.max(...piece.ground) + 1.95
      fill(kit, g, long, piece, [{ finish: 'lime', to: top }, { finish: 'soot', to: Infinity, tint: 0xfff2ea }], paint)
      if (Math.max(...piece.low) < top - .5) band(g, skins.stone, 0, long, top, .1, .045, {}, .04)
    }
  } else if (ceiling === bridge.bottom) {
    fill(kit, f, length, face, [{ finish: 'lime', to: base + 1.95 }, { finish: 'red', to: Infinity }], paint)
  } else if (ceiling === gateRoofs.mid.bottom || ceiling === gateRoofs.b.bottom) {
    const style = styleAt(m.x, m.z, low[0])
    fill(kit, f, length, face, [{ finish: style.base, to: base + style.height }, { finish: style.brick, to: Infinity }], paint)
  } else {
    // The luggage hall and its passages: boards up to the hip, lime above.
    fill(kit, f, length, face, [{ finish: 'painted', to: base + 1.2, tint: sage }, { finish: 'lime', to: Infinity }],
      { ...paint, shift: (m.x + m.z) / scale })
    if (!whole || length < .3) return
    band(f, skins.plank, 0, length, base + 1.2, .09, .05, { tint: 0xb89a78 }, .045)
    band(f, skins.painted, 0, length, [ground[0], ground[1]], .14, .03, { tint: 0x6f8276 }, .027)
  }
}

// Ground that is held back: brick under an edge of stone, which runs on round
// the corners wherever it stays level.
function retaining(kit: Kit, face: Face, copes: Map<number, Edge[]>) {
  const { a, normal, low, high } = face, length = lengthOf(face), f = new Frame(kit.fabric, ...a, normal)
  const rise = Math.max(...high) - Math.min(...low), m = f.at(length / 2, 0, .2)
  if (rise < .5) return fill(kit, f, length, face, [{ finish: 'stone', to: Infinity }], { grain: 9 })
  const brick: Layer = { finish: styleAt(m.x, m.z, low[0]).brick, to: Infinity }
  const level = Math.abs(low[0] - low[1]) < .02
  // High ones are limewashed as far up as the houses.
  const layers: Layer[] = rise > 2.4 && level ? [{ finish: 'lime', to: low[0] + 1.95 }, brick] : [brick]
  fill(kit, f, length, face, layers, { eaves: Math.max(...high) })
  // Blind arches carry the longest of them.
  if (rise > 2.4 && length > 5 && level && Math.abs(high[0] - high[1]) < .01) {
    const count = Math.round(length / 3.3), bay = length / count, w = bay - .95, arch = Math.min(1.1, w / 2)
    for (let i = 0; i < count; i++) {
      const u = bay * (i + .5), spring = rise * .46
      filling(f, kit.skins.lime, u, low[0], w, spring, arch, .012, { tint: 0xe4ddd0 }, kit.skins.lime.tile)
      surround(f, kit.skins.stone, u, low[0], archway(w, spring, arch, 14), .22, .06)
    }
  }
  const top = Number(high[0].toFixed(2))
  if (Math.abs(high[0] - high[1]) < .01) copes.set(top, [...copes.get(top) ?? [], face])
  else band(f, kit.skins.stone, 0, length, [high[0] - .15, high[1] - .15], .156, .07, {}, 0)
}

function lowWalls(kit: Kit, face: Face) {
  const { a, normal, mass: { building }, low, high } = face, length = lengthOf(face), f = new Frame(kit.fabric, ...a, normal)
  const { x, z } = f.at(length / 2, 0, .2)
  const finish: Finish = building === 'parapet' ? 'ashlar' : building === 'kerb' ? 'stone' : styleAt(x, z, low[0]).brick
  // Some of them stand on a wall in the same plane.
  fill(kit, f, length, face, [{ finish, to: Infinity }], { eaves: Math.max(...high) }, 0)
}

// What ends a wall at its top. Gables sit on a cornice, flat houses behind a
// coping, and low walls have one that a hand fits over.
function cornices(kit: Kit) {
  const { fabric, skins } = kit
  const groups = new Map<string, Face[]>()
  for (const face of faces) {
    const { mass: { building, solid, ground }, high, ceiling } = face
    if (ground || !building || ceiling !== undefined || Math.abs(high[0] - high[1]) > .01 || Math.abs(high[0] - solid.top) > .01) continue
    if (building === 'kerb' || solid === bWindow.sill) continue
    const key = `${building} ${high[0].toFixed(2)}`
    groups.set(key, [...groups.get(key) ?? [], face])
  }
  const roofed = new Set<string>(gables.map(g => g.building))
  for (const [key, list] of groups) {
    const building = key.split(' ')[0]!, y = list[0]!.high[0]
    for (const { edges, closed } of rows(list)) {
      const style = edges[0]!, at = styleAt(style.a[0] + style.normal[0] * .2, style.a[1] + style.normal[1] * .2, y)
      if (building === 'parapet' || building === 'bank') {
        // Both sides of a wall without a bed behind it meet in its middle.
        const { x0, z0, x1, z1 } = edges[0]!.mass.solid, half = Math.min(x1 - x0, z1 - z0) / 2
        const back = half > .14 && half < .22 ? -half : -.14
        course(fabric, skins.stone, edges, closed, [[back, y - .12], [.045, y - .12], [.045, y - .01], [.03, y + .008], [back, y + .008]])
        continue
      }
      // Two courses of brick lead out to the stone.
      course(fabric, skins[at.brick], edges, closed, [[0, y - .62], [.06, y - .58], [.06, y - .42]])
      course(fabric, skins.stone, edges, closed, [
        [.02, y - .42], [.16, y - .36], [.16, y - .24], [.24, y - .18], [.24, y - (roofed.has(building) ? .02 : 0)], [-.26, y + .03],
      ])
    }
  }
}

// The tops of the low walls: stones, or a bed of earth below the trees.
function beds(kit: Kit) {
  const { fabric, skins } = kit
  const lie = (outline: readonly Spot[], y: number, finish: Finish, grain: number) => {
    const [p, ...rest] = outline.map(([x, z]) => new Vector3(x, y, z)) as [Vector3, ...Vector3[]]
    if (rest.length === 3) return fabric.quad(skins[finish], p, rest[0]!, rest[2]!, rest[1]!, { grain, cast: false })
    for (let i = 1; i < rest.length; i++) fabric.quad(skins[finish], p, rest[i - 1]!, rest[i]!, rest[i]!, { grain, cast: false })
  }
  for (const s of [...banks, ...offcuts.filter(o => o.surface === 'wall')]) lie(footprint(s), s.top, 'litter', 5)
  for (const s of [...parapets, ...roadWalls, stairWall, ...copings, ...kerbs]) lie(footprint(s), s.top, 'stone', 7)
  // The first coping stands out over the street below it.
  const { x0, x1, z0, z1, bottom } = copings[0]!, p = (x: number, z: number) => new Vector3(x, bottom, z)
  fabric.quad(skins.stone, p(x0, z0), p(x1, z0), p(x0, z1), p(x1, z1), { grain: 7, cast: false })
}

// Flat roofs keep the light out of what lies below. Nobody sees them.
function lids(kit: Kit) {
  const p = (x: number, y: number, z: number) => new Vector3(x, y, z)
  for (const { solid: { x0, z0, x1, z1, top }, lot } of blocks) {
    const garden = lot.building === 'terrace'
    kit.fabric.quad(kit.skins[garden ? 'litter' : 'steel'], p(x0, top, z1), p(x1, top, z1), p(x0, top, z0), p(x1, top, z0),
      { grain: garden ? 2 : .7, tint: garden ? 0xffffff : 0x8d9296 })
  }
  for (const { x0, z0, x1, z1, top } of [...Object.values(ceilings), gateRoofs.b])
    kit.fabric.quad(kit.skins.steel, p(x0, top, z1), p(x1, top, z1), p(x0, top, z0), p(x1, top, z0), { grain: .7, tint: 0x8d9296 })
  for (const { solid } of slants) {
    const [a, b, c] = footprint(solid).map(([x, z]) => p(x, solid.top, z)) as [Vector3, Vector3, Vector3]
    kit.fabric.quad(kit.skins.steel, a, b, c, c, { grain: .7, tint: 0x8d9296 })
  }
}

export function walls(kit: Kit) {
  const { stone } = kit.skins, strings = new Map<string, Edge[]>(), copes = new Map<number, Edge[]>()
  const plinths: Plinth[] = []
  for (const face of faces) {
    const { mass: { building, ground }, ceiling } = face
    if (ground) retaining(kit, face, copes)
    else if (building === 'parapet' || building === 'bank' || building === 'kerb') lowWalls(kit, face)
    else if (ceiling === undefined) front(kit, face, strings, plinths)
    else indoors(kit, face)
  }
  feet(kit, plinths)
  for (const [key, list] of strings) for (const { edges, closed } of rows(list)) {
    const y = Number(key.split(' ')[1])
    course(kit.fabric, stone, edges, closed, [[0, y], [.08, y + .015], [.08, y + .1], [.05, y + .14], [0, y + .15]])
  }
  for (const [y, list] of copes) for (const { edges, closed } of rows(list))
    course(kit.fabric, stone, edges, closed, [[0, y - .17], [.07, y - .17], [.07, y - .015], [.055, y + .004], [0, y + .004]])
  cornices(kit)
  beds(kit)
  lids(kit)
}
