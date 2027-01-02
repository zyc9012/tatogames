import { Matrix4, Quaternion, Vector3 } from 'three'
import { choices } from '../../choices.ts'
import type { Kit } from '../kit.ts'
import { mx, mz } from '../plan.ts'

const up = new Vector3(0, 1, 0)
const papers = [0xc65a42, 0xdda04c, 0x5f9f98, 0x5b82ab, 0xa8627c, 0x86a860, 0xe8dcbc, 0xd07a4a]
const cream = 0xf0e6cc

// The light that oiled paper lets through, as dim as the lit side is bright.
function dimmed(tint: number) {
  return [16, 8, 0].reduce((sum, shift) => sum | Math.round((tint >> shift & 255) * .42) << shift, 0)
}

function umbrella(kit: Kit, at: Vector3, r: number, turn: Quaternion, tint: number) {
  const { fabric, skins } = kit
  const place = new Matrix4().compose(at, turn, new Vector3(1, 1, 1))
  const sides = 16
  const rise = .34 * r
  const profile = [[r, 0], [r * .72, rise * .42], [r * .38, rise * .76], [.03, rise]] as const
  fabric.lathe(skins.cloth, place, profile, sides, { tint })
  // A painted ring shows on both sides, and light comes through the paper.
  fabric.lathe(skins.cloth, place, [[r * .82, rise * .29], [r * .7, rise * .46]], sides, { tint: cream, cast: false })
  const slope = (t: number) => rise * (1 - t) ** .9
  for (const [from, to, color] of [[0, .7, tint], [.7, .82, cream], [.82, 1, tint]] as const) {
    fabric.sheet(skins.bulb, sides + 1, 2, (column, row, p, n) => {
      const a = -2 * Math.PI * column / sides
      const t = row ? to : from
      p.set(Math.cos(a) * r * t, slope(t) - .012, Math.sin(a) * r * t).applyMatrix4(place)
      n.set(0, -1, 0).applyQuaternion(turn)
      return [.5 + .3 * t * Math.cos(a), .5 + .3 * t * Math.sin(a)]
    }, { tint: dimmed(color), cast: false })
  }
  const ribs = 14
  for (let i = 0; i < ribs; i++) {
    const a = 2 * Math.PI * i / ribs
    const rib = (t: number) => new Vector3(Math.cos(a) * r * t, slope(t) - .026, Math.sin(a) * r * t).applyMatrix4(place)
    fabric.rod(skins.plank, rib(.06), rib(.97), .0045, { tint: 0xcdb48e, cast: false }, 3)
  }
  const down = new Vector3(0, -.62 * r, 0).applyQuaternion(turn).add(at)
  fabric.rod(skins.plank, new Vector3(0, rise + .06, 0).applyMatrix4(place), down, .012, { tint: 0xb99b74, cast: false }, 5)
}

// Paper umbrellas hang over Short, higher than any jump, and dapple it.
export function umbrellas(kit: Kit) {
  const { fabric, skins } = kit
  const { between, next } = choices(580, 588)
  let last = 0
  for (let i = 0; i < 7; i++) {
    const x = mx(556 + 8.4 * i)
    const north = new Vector3(x, 6.5 + .2 * (i % 2), mz(568) + .02)
    const south = new Vector3(x + between(-.4, .4), 6.45 + .25 * ((i + 1) % 2), mz(609) - .02)
    const line = (t: number) => north.clone().lerp(south, t).add(new Vector3(0, -1.3 * t * (1 - t), 0))
    for (let k = 0; k < 8; k++) fabric.rod(skins.iron, line(k / 8), line((k + 1) / 8), .007, { tint: 0x2b2a28, cast: false }, 4)
    for (const p of [north, south]) fabric.box(skins.iron, p.x, p.y, p.z, .1, .1, .06, { tint: 0x55524d, cast: false })
    const count = 4 + i % 2
    for (let k = 0; k < count; k++) {
      const t = (k + .5 + between(-.1, .1)) / count
      const r = between(.52, .66)
      // Never the colour of the one beside it.
      last = (last + 1 + Math.floor(next() * (papers.length - 2))) % papers.length
      const lean = new Quaternion().setFromAxisAngle(new Vector3(between(-1, 1), 0, between(-1, 1)).normalize(), between(.04, .3))
      const at = line(t).add(new Vector3(between(-.12, .12), -.42, 0))
      const spin = new Quaternion().setFromAxisAngle(up, between(0, 6))
      umbrella(kit, at, r, lean.multiply(spin), papers[last]!)
    }
  }
}
