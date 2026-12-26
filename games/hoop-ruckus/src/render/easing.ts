import type { Angles } from './poses.ts'
import type { BoneName } from './skeleton.ts'

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
export const ease = (value: number) => { const t = clamp01(value); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Arms or legs given once and mirrored onto the other side.
export const pair = (left: BoneName, right: BoneName, [x, y, z]: Angles) => ({ [left]: [x, y, z], [right]: [x, -y, -z] })
