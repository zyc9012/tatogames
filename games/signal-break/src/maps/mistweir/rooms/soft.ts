import { Vector3 } from 'three'
import type { Frame, Paint } from '../../fabric.ts'
import type { Kit } from '../details.ts'

const up = new Vector3(0, 1, 0)

// Cloth that hangs in folds in front of a wall, seen from both sides. A tie
// gathers it part of the way down.
export function drape({ fabric, skins }: Kit, f: Frame, u0: number, u1: number, top: number, foot: number, out: number,
  { folds = 6, deep = .05, tied = 1, tint = 0xffffff, seed = 0 }:
  { folds?: number, deep?: number, tied?: number, tint?: number, seed?: number } = {}) {
  const columns = folds * 4 + 1, rows = tied < 1 ? 7 : 4, middle = (u0 + u1) / 2, wide = u1 - u0
  const at = (s: number, t: number) => {
    const waist = 1 - (1 - tied) * Math.exp(-(((t - .62) / .2) ** 2))
    const wave = Math.sin(2 * Math.PI * folds * s + seed + .5 * Math.sin(3 * s + seed)) * deep * (.6 + .4 * t)
    return f.at(middle + (s - .5) * wide * waist, top + (foot - top) * t, out + wave)
  }
  const e = .25 / columns
  for (const side of [1, -1]) fabric.sheet(skins.cloth, columns, rows, (column, row, p, n) => {
    const s = (side > 0 ? column : columns - 1 - column) / (columns - 1), t = 1 - row / (rows - 1)
    p.copy(at(s, t))
    n.crossVectors(at(s + e, t).sub(at(s - e, t)), up).normalize().multiplyScalar(side)
    p.addScaledVector(n, .002)
    return [s * wide * 1.6 / skins.cloth.tile, t * (top - foot) / skins.cloth.tile]
  }, { tint, cast: side > 0 })
}

// The outline of half a jacket: how far each height reaches from its middle,
// for the body and for the sleeve that hangs beside it.
const cut = { shoulder: -.035, armpit: -.2, cuff: -.5 }

// A work jacket by the middle of its collar, over a line or on a peg.
export function jacket(kit: Kit, f: Frame, u: number, y: number, out: number, tint: number, high = .64) {
  const { fabric, skins } = kit
  const dark = (tint >> 1) & 0x7f7f7f
  for (const side of [1, -1]) {
    const paint: Paint = { tint, cast: side > 0 }
    // The body, a little fuller below, with folds.
    fabric.sheet(skins.cloth, 9, 5, (column, row, p, n) => {
      const a = side * (column / 4 - 1), t = 1 - row / 4, half = .19 + .02 * t
      const top = cut.shoulder * Math.max(0, Math.abs(a) - .25) / .75, fold = Math.sin(7 * a + u * 9) * .012 * t
      p.copy(f.at(u + a * half, y + top + (-high - top) * t, out + side * (.03 + .02 * t) * Math.sqrt(1 - .9 * a * a) + fold))
      n.copy(f.out).multiplyScalar(side).addScaledVector(f.right, .8 * a * Math.abs(a) + .3 * Math.cos(7 * a + u * 9) * t).normalize()
      return [a * .4, t * high * 1.8]
    }, paint)
    // Sleeves fall from the shoulders, bent at the elbow.
    for (const arm of [-1, 1]) fabric.sheet(skins.cloth, 5, 5, (column, row, p, n) => {
      const a = side * (column / 2 - 1), t = 1 - row / 4, half = .062 - .02 * t
      const x = arm * (.155 + .125 * Math.sqrt(t) + .02 * t * t), v = cut.shoulder + (cut.cuff - cut.shoulder) * t
      p.copy(f.at(u + x + a * half, y + v - arm * a * .03 * (1 - t), out + side * .036 * Math.sqrt(Math.max(.02, 1 - a * a)) + .02 * t * t))
      n.copy(f.out).multiplyScalar(side).addScaledVector(f.right, a).normalize()
      return [a * .1 + arm, t * .9]
    }, paint)
  }
  // Collar, seam, buttons and a pocket.
  for (const s of [-1, 1]) f.box(skins.cloth, u + s * .045, y - .012, out + .03, .085, .045, .02, { tint: dark, cast: false }, 0, s * -.5)
  f.box(skins.cloth, u, y - .06 - high * .42, out + .05, .012, high * .8, .008, { tint: dark, cast: false })
  f.box(skins.cloth, u + .1, y - .2, out + .047, .085, .09, .008, { tint: dark, cast: false })
}

// A towel or a sheet over a line, doubled.
export function towel({ fabric, skins }: Kit, f: Frame, u: number, y: number, out: number, wide: number, high: number, tint: number) {
  for (const side of [1, -1]) fabric.sheet(skins.cloth, 6, 4, (column, row, p, n) => {
    const s = side > 0 ? column / 5 : 1 - column / 5, t = 1 - row / 3, wave = 8 * s + u * 5
    p.copy(f.at(u + (s - .5) * wide * (1 - .06 * t), y - high * t, out + side * (.01 + .012 * t) + .016 * t * Math.sin(wave)))
    n.copy(f.out).multiplyScalar(side).addScaledVector(f.right, -side * .5 * t * Math.cos(wave)).normalize()
    return [s * wide * 2, t * high * 2]
  }, { tint, cast: side > 0 })
}

// A line that sags between two places. Returns where it runs, from 0 to 1.
export function rope({ fabric, skins }: Kit, a: Vector3, b: Vector3, sag: number, radius = .004) {
  const at = (t: number) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 4 * sag * t * (1 - t)), count = 8
  for (let i = 0; i < count; i++)
    fabric.rod(skins.iron, at(i / count), at((i + 1) / count), radius, { tint: 0xcfc6b2, cast: false }, 4)
  return at
}
