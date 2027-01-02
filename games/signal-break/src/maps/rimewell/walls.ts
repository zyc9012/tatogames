import { Frame, type Paint } from '../fabric.ts'
import type { Building } from './buildings.ts'
import { lengthOf, type Kit } from './details.ts'
import { lower, upper, type Face } from './faces.ts'
import { beam } from './finishes.ts'
import { partitions, terraces, thick } from './layout.ts'
import { signs } from './marks.ts'
import { crust, divide, gallery } from './plan.ts'
import { downstairs, roomAt, type Look } from './rooms.ts'
import { panes } from './windows.ts'

const outdoors: Record<Building, Look> = {
  works: [{ finish: 'cast', tint: 0xb9b6ae, upTo: .55 }, { finish: 'grey' }],
  pithead: [{ finish: 'cast', tint: 0xb9b6ae, upTo: .4 }, { finish: 'grey', tint: 0xf0ebe2 }],
  wing: [{ finish: 'cast', tint: 0xb9b6ae, upTo: .4 }, { finish: 'grey', tint: 0xe7e6e4 }],
  house: [{ finish: 'grey' }],
  passage: [{ finish: 'grey' }],
  porch: [{ finish: 'cast', tint: 0xb9b6ae, upTo: .3 }, { finish: 'grey', tint: 0xf5eadb }],
  // Corrugated iron on a frame of posts.
  shed: [{ finish: 'cast', tint: 0xb9b6ae, upTo: .7 }, { finish: 'tin', tint: 0xc9c2b7 }],
  bay: [{ finish: 'grey', tint: 0xefe4d3 }],
  shelter: [{ finish: 'timber', tint: 0xc5b8a7 }],
  pump: [{ finish: 'cast', tint: 0xc4c1b8, upTo: 1.1 }, { finish: 'grey' }],
  rock: [{ finish: 'salt' }],
}
const joist: Look = [{ finish: 'timber', tint: 0xb5a798 }]
const cast: Look = [{ finish: 'cast', tint: 0xc4c1b8 }]
const salt: Look = [{ finish: 'salt' }]

const hut = new Set(partitions.filter(s => s.surface === 'building' && s.bottom > divide))
const low = new Set(partitions.filter(s => s.surface === 'wall'))

export function lookOf({ mass, a, b, normal, low: foot, ceiling }: Face): Look {
  const { solid, building, ground } = mass
  const y = Math.min(...foot) + .1
  const room = roomAt((a[0] + b[0]) / 2 + normal[0] * .3, y, (a[1] + b[1]) / 2 + normal[1] * .3)
  if (ground) return solid.bottom === crust ? y < crust + .15 ? joist : cast : salt
  if (building === 'rock') return room && y < divide ? room.wall : solid.x0 > 110 ? downstairs.adit.wall : salt
  if (low.has(solid)) return cast
  // The booth stands in the hall with bare boards outside.
  if (hut.has(solid) && room?.name !== 'assay') return outdoors.works.slice(1)
  // Eaves cover the walls that rise above the flat roofs, but no room does.
  if (ceiling === undefined || (y > 5.5 && room?.name !== 'a')) return outdoors[building!]
  return room?.wall ?? outdoors[building!]
}

// Draw a face in its layers. Their edges follow the ground where it slopes.
function dress({ fabric, skins }: Kit, face: Face) {
  const { a, low, high, ground, normal, ceiling, mass } = face
  const f = new Frame(fabric, ...a, normal), length = lengthOf(face)
  const inside = ceiling !== undefined && Math.min(...low) < 5.5
  const paint: Paint = { ground, eaves: inside ? undefined : Math.max(...high), shift: (mass.building?.length ?? 0) * 1.7 % 3 }
  if (Math.min(...low) > 5.5) paint.grain = 6
  let from = low
  for (const { finish, tint = 0xffffff, upTo, level: end, edge } of lookOf(face)) {
    const to = [0, 1].map(i => Math.min(high[i]!, end ?? (upTo === undefined ? Infinity : ground[i]! + upTo))) as [number, number]
    if (to[0] - from[0] < .01 && to[1] - from[1] < .01) continue
    to[0] = Math.max(to[0], from[0])
    to[1] = Math.max(to[1], from[1])
    fabric.quad(skins[finish], f.at(0, from[0], 0), f.at(length, from[1], 0), f.at(0, to[0], 0), f.at(length, to[1], 0), { ...paint, tint })
    // A rail ends the lower coat of a room, and a board its foot.
    if (edge !== undefined && inside && length > .3 && Math.abs(to[0] - to[1]) < .01 && to[0] < high[0] - .1)
      f.box(skins.timber, length / 2, to[0], .014, length, .085, .045, { tint: edge, cast: false, step: 2 })
    from = to
  }
}

// Timber frames the walls: posts at both ends and at even steps between them,
// and a beam along the top. None stands before a window.
function framing({ fabric, skins }: Kit, face: Face) {
  const { a, low, high, ground, normal, ceiling, mass } = face
  const length = lengthOf(face), height = Math.min(...high) - Math.max(...low)
  const { building, solid } = mass
  if (!building || building === 'rock' || mass.ground || height < 1.6 || length < .5 || low.some((y, i) => y > ground[i]! + .1 && y < 5.5))
    return
  const f = new Frame(fabric, ...a, normal)
  const middle = f.at(length / 2, Math.min(...low) + .2, .3)
  const room = ceiling === undefined ? undefined : roomAt(middle.x, middle.y, middle.z)
  const tint = room?.post ?? beam, step = room?.posts ?? 2.7
  const [wide, deep] = room ? [.18, .07] : [.16, .055]
  const count = Math.max(1, Math.round((length - wide) / step))
  const kept = [...panes, ...signs.map(s => ({ ...s, width: s.size * .8, sill: s.y - s.size / 2, head: s.y + s.size / 2 }))]
  const glass = kept.filter(p => p.normal[0] === normal[0] && p.normal[1] === normal[1]
    && Math.abs((p.x - a[0]) * normal[0] + (p.z - a[1]) * normal[1]) < .05).map(p => {
    const u = (p.x - a[0]) * f.right.x + (p.z - a[1]) * f.right.z
    return { from: u - p.width / 2 - .2, to: u + p.width / 2 + .2, sill: p.sill, head: p.head }
  })
  for (let i = 0; i <= count; i++) {
    // Those at the ends reach a little past the corner, or light shows between two of them.
    const u = wide / 2 - .012 + (length - wide + .024) * i / count, share = u / length
    const [foot, top] = [low[0] + (low[1] - low[0]) * share, high[0] + (high[1] - high[0]) * share]
    if (glass.some(g => u > g.from && u < g.to && g.sill < top && g.head > foot)) continue
    f.box(skins.timber, u, (foot + top) / 2, deep / 2 - .004, wide, top - foot, deep, { tint })
  }
  // Below the walkways and in the booth the deck itself ends the wall.
  if (Math.abs(high[0] - high[1]) > .01 || Math.abs(solid.top - gallery + thick) < .01) return
  f.box(skins.timber, length / 2, high[0] - .1, deep / 2 + .006, length, .19, deep + .01, { tint })
}

export function walls(kit: Kit) {
  // Boards cover the edges of the roof, and the lantern those of its opening.
  for (const face of [...upper, ...lower]) if (!terraces.includes(face.mass.solid)) dress(kit, face)
  for (const face of upper) framing(kit, face)
}
