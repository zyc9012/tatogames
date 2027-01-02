import { Vector3 } from 'three'
import type { Paint } from '../fabric.ts'
import { footprint, topAt, type Solid } from '../geometry.ts'
import type { Kit } from './details.ts'
import { ceilingOver } from './faces.ts'
import type { Finish } from './finishes.ts'
import { bridge, bWindow, ceilings, gateRoofs, stairs } from './layout.ts'
import { brow, carriageway, kerbstones, pavements, scale, streets } from './plan.ts'

// Ground a little darker than the walls gives a soldier's outline more contrast.
const shades: Partial<Record<Finish, number>> = { slab: 0xd6d1c6, setts: 0xf2efe9, cobble: 0xf0ece4 }

type Spot = readonly [x: number, z: number]

function paving(s: Solid): Finish {
  const [x, z] = [(s.x0 + s.x1) / 2 / scale, (s.z0 + s.z1) / 2 / scale]
  if (kerbstones.includes(s)) return 'stone'
  if (carriageway.includes(s)) return 'setts'
  if (pavements.includes(s) || s.top === brow) return 'slab'
  // Platforms, rooms and the passages between them are flagged.
  if (s.top >= 3.3 && z < 280 || x > 380 && x < 515 && z < 326 && s.top > 1.7) return 'slab'
  if (ceilingOver((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, s.top + .1) !== undefined && x < 335) return 'slab'
  return x > 500 && z > 130 || x < 212 ? 'cobble' : 'setts'
}

// A flat or sloping piece as seen from above, with north up the texture.
function lay({ fabric, skins }: Kit, finish: Finish, outline: readonly Spot[], height: (x: number, z: number) => number, paint: Paint) {
  // Points run against the clock seen on the map, so that the face looks up.
  const [first, ...rest] = outline.map(([x, z]) => new Vector3(x, height(x, z), z)) as [Vector3, ...Vector3[]]
  if (rest.length === 3) return fabric.quad(skins[finish], first, rest[0]!, rest[2]!, rest[1]!, paint)
  for (let i = 1; i < rest.length; i++) fabric.quad(skins[finish], first, rest[i - 1]!, rest[i]!, rest[i]!, paint)
}

// The ramps that the bots walk on lie hidden under the steps.
const under = (t: Solid, s: Solid) => t.x0 === s.x0 && t.x1 === s.x1 && t.z0 >= s.z0 - .01 && t.z1 <= s.z1 + .01
const beds = streets.filter(s => stairs.some(t => under(t, s)))
const ramps = streets.filter(s => s.dz && !beds.includes(s))

function steps(kit: Kit) {
  const { fabric, skins } = kit
  for (const s of stairs) {
    // The riser looks down the stair: south where the ramp climbs to the north.
    // It begins just below the tread before it, so that no light comes through.
    const north = beds.find(b => under(s, b))!.dz < 0
    const z = north ? s.z1 : s.z0, [l, r] = north ? [s.x0, s.x1] : [s.x1, s.x0], foot = s.top - .152
    const p = (x: number, y: number) => new Vector3(x, y, z)
    fabric.quad(skins.slab, p(l, foot), p(r, foot), p(l, s.top), p(r, s.top), { grain: 11, tint: 0xdcd7cc, ground: [foot, foot] })
    lay(kit, 'slab', footprint(s), () => s.top - .001, { grain: 11, tint: 0xf1ede4, cast: false })
    // A worn nosing, so that the steps can be told apart from above.
    fabric.box(skins.stone, (s.x0 + s.x1) / 2, s.top - .022, z + (north ? .008 : -.008), s.x1 - s.x0 - .01, .05, .05,
      { tint: 0xb9b2a4, step: 2.4 })
    // The steps beside a ramp end in a small triangle above it.
    if (!ramps.some(r => r.x1 === s.x0 && r.z0 < s.z1 && r.z1 > s.z0)) continue
    const q = (y: number, z: number) => new Vector3(s.x0, y, z), corner = q(s.top, s.z0)
    fabric.quad(skins.stone, q(foot, s.z0), q(s.top, s.z1), corner, corner, { grain: 11, tint: 0xdcd7cc, cast: false })
  }
}

// What closes the rooms, the gates and the bridge from above.
function undersides({ fabric, skins }: Kit) {
  const close = ({ x0, z0, x1, z1, bottom }: Solid, finish: Finish, tint = 0xffffff, turn = false) => {
    const p = (x: number, z: number) => new Vector3(x, bottom, z)
    fabric.quad(skins[finish], p(x0, z0), p(x1, z0), p(x0, z1), p(x1, z1), { grain: 9, tint, turn, cast: true })
  }
  for (const s of [ceilings.luggage, ceilings.luggageEast]) close(s, 'plank', 0xb49a7e)
  for (const s of [ceilings.north, ceilings.vestibule, ceilings.south]) close(s, 'plank', 0xb49a7e, true)
  for (const s of [ceilings.subway, ceilings.subwayWest]) close(s, 'glazed')
  close(gateRoofs.long, 'plank', 0x9a8670)
  for (const s of [gateRoofs.mid, gateRoofs.b, bridge]) close(s, 'plate', 0xb9c4be)
  close(bWindow.lintel, 'stone')
}

export function ground(kit: Kit) {
  for (const s of streets) {
    if (beds.includes(s)) continue
    const finish = paving(s), [x, z] = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2]
    lay(kit, finish, footprint(s), (px, pz) => topAt(s, px, pz), { tint: shades[finish] ?? 0xffffff, cast: false,
      grain: ceilingOver(x, z, topAt(s, x, z) + .05) === undefined ? 9 : 14 })
  }
  lay(kit, 'slab', footprint(bridge), () => bridge.top, { grain: 9, tint: shades.slab!, cast: false })
  // One climbs over this sill, so its stone hardly stands out.
  const { x0, x1, z0, z1, top } = bWindow.sill
  kit.fabric.box(kit.skins.stone, (x0 + x1) / 2, top - .05, (z0 + z1) / 2, x1 - x0 + .07, .1, z1 - z0 + .004, { step: 1 })
  steps(kit)
  undersides(kit)
}
