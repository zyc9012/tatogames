import { Vector3 } from 'three'
import { Frame } from '../../fabric.ts'
import { cabin } from '../buildings.ts'
import { band, beam, bracket, insulator, pipe, wire, type Kit } from '../details.ts'
import { cream, green, iron } from '../finishes.ts'
import { lamplight } from '../openings.ts'
import { m } from '../plan.ts'
import { clock } from './tower.ts'

// The signal box: a glazed cabin that leans out over the yard, above
// everybody's head. All the semaphores of the station are worked from here.
function box(kit: Kit) {
  const { fabric, skins } = kit, { x0, x1, z0, z1, bottom, top } = cabin, wide = x1 - x0, deep = z1 - z0
  const front = new Frame(fabric, x0, z1, [0, 1])
  const west = new Frame(fabric, x0, z0, [-1, 0]), east = new Frame(fabric, x1, z1, [1, 0])
  const sill = bottom + 1.02, head = top - .3
  for (const [f, length, panes, closed] of [[front, wide, 9, 0], [west, deep, 2, 1], [east, deep, 2, 1]] as const) {
    // Boards up to the sill, glass all round above it.
    f.sheet(skins.steel, 0, bottom, length, sill, 0, { tint: cream, grain: 12 })
    for (let u = .14; u < length - .05; u += .145)
      f.bar(skins.steel, u, (bottom + sill) / 2, .001, .012, sill - bottom - .06, .008, 0xb9ad90)
    f.sheet(skins.glass, 0, sill, length, head, -.05, { tint: 0x1b2226, grain: 5, cast: false })
    f.sheet(skins.steel, 0, head, length, top, 0, { tint: cream, grain: 9 })
    band(f, skins.painted, 0, length, sill - .04, .09, .06, { tint: green })
    band(f, skins.painted, 0, length, bottom - .02, .14, .05, { tint: green })
    band(f, skins.painted, 0, length, head - .02, .08, .05, { tint: green })
    for (let i = 0; i <= panes; i++)
      f.box(skins.steel, .05 + (length - .1) * i / panes, (sill + head) / 2, -.03, .09, head - sill, .09, { tint: cream, step: 2 })
    for (let i = 0; i < panes; i++) {
      const u = .05 + (length - .1) * (i + .5) / panes, w = (length - .1) / panes - .09
      if (!closed && (i === 2 || i === 3 || i === 6)) f.pane(skins.glow, u, (sill + head) / 2, -.045, w, head - sill, { tint: lamplight })
      f.bar(skins.steel, u, (sill + head) / 2, -.042, .03, head - sill, .03, cream)
      for (const t of [.36, .7]) f.bar(skins.steel, u, sill + (head - sill) * t, -.042, w, .03, .026, cream)
    }
  }
  const p = (x: number, y: number, z: number) => new Vector3(x, y, z)
  fabric.quad(skins.plank, p(x0, bottom, z0), p(x1, bottom, z0), p(x0, bottom, z1), p(x1, bottom, z1), { grain: 7, tint: 0xb49a7e })
  for (let i = 0; i <= 5; i++) {
    const x = x0 + .2 + (wide - .4) * i / 5
    beam(kit, 'plate', p(x, bottom - .09, z0), p(x, bottom - .09, z1 + .02), .1, .17)
    pipe(kit, bracket(7, (up, out) => p(x, bottom - 1.25 + 1.12 * up, z0 + .05 + (deep - .25) * out)), .03, iron, 'steel', 7)
  }

  // A low slated roof against the wall, with a small clock below it.
  const over = .45, ridge = top + 1.15, e = top - .06, [w0, w1, edge] = [x0 - over, x1 + over, z1 + over]
  const a = p(w0, e, edge), b = p(w1, e, edge), c = p(w0 + .9, ridge, z0 + .02), d = p(w1 - .9, ridge, z0 + .02)
  const slates = { grain: 5, eaves: ridge, ground: [0, 0] } as const
  fabric.quad(skins.slate, a, b, c, d, slates)
  fabric.quad(skins.slate, p(w0, e, z0 + .02), a, c, c, slates)
  fabric.quad(skins.slate, b, p(w1, e, z0 + .02), d, d, slates)
  fabric.quad(skins.plank, p(w0, e - .01, z0), p(w1, e - .01, z0), p(w0, e - .01, edge), p(w1, e - .01, edge), { grain: 4, tint: 0xd8cdb8 })
  for (const [s, t] of [[a, b], [p(w0, e, z0), a], [b, p(w1, e, z0)]] as const) pipe(kit, [s, t], .05, iron, 'steel', 8)
  for (const [s, t] of [[a, c], [b, d], [c, d]] as const) beam(kit, 'steel', s, t, .18, .06, { tint: 0x8f979c })
  clock(kit, front, wide / 2, bottom + .5, .78, .03)
}

// The telegraph tower behind it, and the wires that fan out over the yard.
const mast = { x: m(138), z: m(30), base: 12.2, high: 10.2, wide: 2.1 }
const poles: readonly (readonly [x: number, z: number, y: number])[] = [
  [47, 150, 9.2], [47, 226, 9.2], [100, 262, 9.4], [197, 218, 10.2], [222, 78, 12.2], [197, 124, 8.6], [84, 6, 9.2], [156, 300, 9.4],
  [306, 244, 13],
]

function telegraph(kit: Kit) {
  const { fabric, skins } = kit, { x, z, base, high, wide } = mast, levels = 7
  const at = (sx: number, sz: number, t: number) => {
    const r = wide / 2 * (1 - .74 * t)
    return new Vector3(x + sx * r, base + high * t, z + sz * r)
  }
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
  for (const [i, [ax, az]] of corners.entries()) {
    const [bx, bz] = corners[(i + 1) % 4]!
    fabric.rod(skins.steel, at(ax, az, -.05), at(ax, az, 1), .05, { tint: iron }, 5)
    for (let k = 0; k < levels; k++) {
      const [s, t] = [k / levels, (k + 1) / levels]
      fabric.rod(skins.steel, at(ax, az, s), at(bx, bz, t), .022, { tint: iron }, 4)
      fabric.rod(skins.steel, at(bx, bz, s), at(ax, az, t), .022, { tint: iron }, 4)
      fabric.rod(skins.steel, at(ax, az, t), at(bx, bz, t), .025, { tint: iron }, 4)
    }
  }
  const hub: Vector3[] = []
  for (let k = 0; k < 5; k++) for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
    const y = base + high - .25 - .56 * k
    fabric.box(skins.plank, x, y, z, dx ? 3 : .1, .12, dz ? 3 : .1, { tint: 0x8d7a66, step: 2 })
    for (const o of [-1.38, -.95, .95, 1.38]) hub.push(insulator(kit, new Vector3(x + dx * o, y + .06, z + dz * o)))
  }
  for (const [k, [px, pz, top]] of poles.entries()) {
    const foot = new Vector3(m(px), top - .4, m(pz)), y = top + 1.5
    const across = new Vector3(z - foot.z, 0, foot.x - x).normalize()
    fabric.rod(skins.plank, foot, foot.clone().setY(y), .07, { tint: 0x7d6a58 }, 8)
    const arm = (o: number, h: number) => foot.clone().setY(h).addScaledVector(across, o)
    beam(kit, 'plank', arm(-.62, y - .22), arm(.62, y - .22), .08, .1, { tint: 0x8d7a66 })
    for (const [j, o] of [-.55, -.2, .2, .55].entries())
      wire(kit, hub[(k * 5 + j * 3) % hub.length]!, insulator(kit, arm(o, y - .17)), .45)
  }
}

export function signalBox(kit: Kit) {
  box(kit)
  telegraph(kit)
}
