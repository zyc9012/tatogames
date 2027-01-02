import { Frame, type Fabric, type Paint, type Skin } from './fabric.ts'
import { rungs, type Solid } from './geometry.ts'

// Two stiles with round rungs between them. They go on above the top as a hold
// for the hands and bend back over the edge there. Brackets hold them to a wall,
// and plates hold those that stand free.
export function climbs(fabric: Fabric, skin: Skin, ladder: Solid, tint: number, { over = 1.05, free = false } = {}) {
  const { x0, x1, z0, z1, bottom: foot, top, facing } = ladder
  const f = new Frame(fabric, (x0 + x1) / 2, (z0 + z1) / 2, [facing!.x, facing!.z])
  const wide = .46, paint: Paint = { tint }
  for (const s of [-1, 1]) {
    fabric.rod(skin, f.at(s * wide / 2, foot, 0), f.at(s * wide / 2, top + over - .1, 0), .026, paint, 8)
    if (over > .5) {
      fabric.rod(skin, f.at(s * wide / 2, top + over - .1, 0), f.at(s * wide / 2, top + over, -.1), .026, paint, 8)
      fabric.rod(skin, f.at(s * wide / 2, top + over, -.1), f.at(s * wide / 2, top + over, -.32), .026, paint, 8)
      fabric.rod(skin, f.at(s * wide / 2, top + over, -.32), f.at(s * wide / 2, top, -.34), .022, paint, 8)
    }
    if (free) f.box(skin, s * wide / 2, foot + .008, 0, .11, .016, .15, paint)
    else for (let y = foot + .5; y < top; y += 1.6)
      fabric.rod(skin, f.at(s * wide / 2, y, 0), f.at(s * wide / 2, y, -.16), .016, paint, 6)
  }
  const { count, gap } = rungs(ladder)
  for (let i = 1; i <= count; i++)
    fabric.rod(skin, f.at(-wide / 2, foot + gap * i - .02, 0), f.at(wide / 2, foot + gap * i - .02, 0), .015, paint, 7)
}
