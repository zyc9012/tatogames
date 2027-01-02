import { Vector3 } from 'three'
import { choices } from '../../choices.ts'
import { Frame } from '../../fabric.ts'
import { archway, beam, bend, bracket, filling, pipe, surround, window, type Kit } from '../details.ts'
import { cream, green, iron } from '../finishes.ts'
import { sites } from '../layout.ts'
import { m } from '../plan.ts'
import { clock } from './tower.ts'

const floor = sites.a.y

export type Poster = 'viaduct' | 'engine' | 'maple'
const posters: Record<Poster, number> = { viaduct: 0, engine: 1, maple: 2 }

// A travel picture without words in an oak frame, flat on the wall.
export function poster({ skins }: Kit, f: Frame, name: Poster, u: number, y: number, w = 1.15, h = 1.72) {
  const i = posters[name], oak = { tint: 0x8a6a4c, step: 2, cast: false }
  f.sheet(skins.prints, u - w / 2, y, u + w / 2, y + h, .014,
    { picture: [(i + .004) / 3, .502, (i + .996) / 3, .998], grain: 14, cast: false })
  for (const side of [-1, 1]) f.box(skins.plank, u + side * (w / 2 + .03), y + h / 2, .016, .06, h + .12, .032, oak)
  for (const v of [y - .03, y + h + .03]) f.box(skins.plank, u, v, .016, w, .06, .032, oak)
}

// Chrysanthemums in a painted box, out of reach.
export function flowers(kit: Kit, f: Frame, u: number, y: number, w: number) {
  const { fabric, skins } = kit, { between, pick, chance } = choices(u * 3.1 + y, w)
  f.box(skins.painted, u, y + .1, .12, w, .2, .2, { tint: green, step: 2 })
  for (let i = 0; i < w * 26; i++) {
    const p = f.at(u + between(-.5, .5) * (w - .08), y + between(.2, .34), between(.04, .2)), r = between(.035, .06)
    fabric.lathe(skins.glaze, f.place(0, 0, 0).setPosition(p), [[r, 0], [r * .8, r * .5], [0, r * .62]], 6,
      { tint: chance(.3) ? 0x4e5f36 : pick([0xd98a1e, 0xe0b23c, 0xb4481f, 0x8a3b5e]), cast: false })
  }
}

// The glass roof of the platform on iron brackets, with the pointed boards of
// every old station along its edge.
function canopy(kit: Kit, f: Frame, u0: number, u1: number, y: number, deep: number, bays: number) {
  const { fabric, skins } = kit, rise = .6, length = u1 - u0
  const slope = (t: number) => f.at(u0, 0, .05 + (deep - .05) * t).setY(y + rise * (1 - t))
  const at = (u: number, t: number, lift = 0) => slope(t).addScaledVector(f.right, u - u0).setY(y + rise * (1 - t) + lift)
  fabric.sheet(skins.canopy, bays + 1, 2, (column, row, p, n) => {
    p.copy(at(u0 + length * column / bays, 1 - row))
    n.set(f.out.x * rise, deep, f.out.z * rise).normalize()
    return [column, row]
  }, { cast: false })
  const ribs = bays * 4
  for (let i = 0; i <= ribs; i++) beam(kit, 'plate', at(u0 + length * i / ribs, 0, .03), at(u0 + length * i / ribs, 1, .03), .03, .05)
  for (let i = 0; i <= bays; i++) {
    const u = Math.min(u1 - .06, Math.max(u0 + .06, u0 + length * i / bays))
    beam(kit, 'plate', at(u, 0, -.06), at(u, 1, -.06), .06, .11)
    f.box(skins.plate, u, y - .25, .035, .1, 1.7, .07, { step: 2 })
    // A quarter circle carries it, with a ring in the corner.
    const ring = bend(12, t => f.at(u, y + .16 + .17 * Math.sin(t * 2 * Math.PI), .32 + .17 * Math.cos(t * 2 * Math.PI)))
    pipe(kit, bracket(8, (up, out) => f.at(u, y - 1.02 + 1.35 * up, .06 + deep * .74 * out)), .027, iron, 'steel', 7)
    pipe(kit, ring, .017, iron, 'steel', 6)
  }
  beam(kit, 'plate', at(u0, 1, -.03), at(u1, 1, -.03), .07, .14)
  // Pointed boards, seen from the track and from below.
  const teeth = Math.round(length / .17)
  for (const side of [1, -1]) fabric.sheet(skins.steel, 2 * teeth + 1, 2, (column, row, p, n) => {
    const k = side > 0 ? column : 2 * teeth - column
    p.copy(f.at(u0 + length * k / (2 * teeth), row ? y + .02 : y - (k % 2 ? .46 : .32), deep + .06 + side * .012))
    n.copy(f.out).multiplyScalar(side)
    return [k * .05, row * .3]
  }, { tint: cream })
}

export function platform(kit: Kit) {
  const { fabric, skins } = kit
  const f = new Frame(fabric, m(463), m(76), [0, 1]), length = m(592 - 463), base = floor + 2.15 + .15
  // Fanlights over the tiles light the waiting hall.
  const bays = 5, bay = length / bays
  for (let i = 0; i < bays; i++) {
    const u = bay * (i + .5), w = 2.3, y = base + .32, spring = .55, rise = 1.12
    filling(f, skins.glass, u, y, w, spring, rise, .012, { tint: 0x1b2226 })
    surround(f, skins.stone, u, y, archway(w, spring, rise, 16), .26, .1)
    f.box(skins.stone, u, y - .07, .09, w + .6, .14, .22, { step: 2 })
    for (const angle of [.25, .5, .75]) {
      const a = Math.PI * angle, [c, s] = [Math.cos(a), Math.sin(a)], from = f.at(u + .3 * c, y + spring + .3 * s, .03)
      beam(kit, 'steel', from, f.at(u + w / 2 * c * .99, y + spring + rise * s * .98, .03), .03, .04, { tint: cream })
    }
    pipe(kit, bend(10, t => f.at(u - .3 * Math.cos(t * Math.PI), y + spring + .3 * Math.sin(t * Math.PI), .03)), .017, cream, 'steel', 6)
    f.bar(skins.steel, u, y + spring, .01, w, .05, .045, cream)
    for (const x of [-.38, 0, .38]) f.bar(skins.steel, u + x * w, y + spring / 2, .01, .036, spring, .035, cream)
    f.box(skins.stone, u, y + spring + rise + .15, .07, .3, .5, .17, { step: 2 })
    if (i % 2) flowers(kit, f, u, y, 1.9)
  }
  for (let i = 0; i < 7; i++) window(kit, f, length * (i + .5) / 7, floor + 4.72, 1.16, 1.75, { tint: cream, rows: 2 })
  canopy(kit, f, .2, length - .1, floor + 3.72, 3.3, 7)

  // The clock hangs under the roof and looks both ways.
  const [cx, cz] = [m(556), m(76) + 1.9], y = floor + 3.02
  for (const side of [1, -1]) clock(kit, new Frame(fabric, cx + side * .09, cz, [side, 0]), 0, y, .84, 0)
  const ring = new Frame(fabric, cx, cz, [1, 0])
  fabric.lathe(skins.plate, ring.place(0, y, -.1, Math.PI / 2), [[.45, 0], [.5, .02], [.5, .18], [.45, .2], [.45, .2], [.4, .19]], 28)
  fabric.lathe(skins.plate, ring.place(0, y, .1, -Math.PI / 2), [[.45, 0], [.4, .01]], 28)
  for (const o of [-.28, .28]) pipe(kit, [new Vector3(cx, y + .4, cz + o), new Vector3(cx, floor + 3.95, cz + o)], .016)

  // Pictures on the tiles, and the white line along the edge of the platform.
  for (const [i, name] of (['engine', 'viaduct', 'maple'] as const).entries())
    poster(kit, f, name, 1.25 + 1.75 * i, floor + .42, 1.06, 1.56)
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const p = (x: number, z: number) => new Vector3(m(x), floor + .004, m(z))
    fabric.quad(skins.paint, p(x0, z1), p(x1, z1), p(x0, z0), p(x1, z0), { tint: 0xd8d2c0, grain: 9, cast: false })
  }
  line(594, 27.4, 693, 28.4)
  line(692, 28.4, 693, 76)
}
