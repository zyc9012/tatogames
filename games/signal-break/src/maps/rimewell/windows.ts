import { Frame } from '../fabric.ts'
import { window, type Kit, type Window } from './details.ts'
import { mx, mz, terrace } from './plan.ts'

// Where a wall has glass in it, in plan units: the two faces of the wall, the
// glass along it and its height in metres. Each face shows what lies behind it:
// lamps from outside, and from inside the sky before sunrise.
interface Glazing {
  axis: 'x' | 'z'
  // The coordinate of the face that looks west or north and of the one that
  // looks east or south. A wall that nobody sees from there has none.
  low?: number
  high?: number
  from: number
  to: number
  sill: number
  head: number
  // Which of them is outdoors.
  outside: 'low' | 'high'
  style?: Window
}

const list: Glazing[] = []
function glaze(axis: Glazing['axis'], low: number | undefined, high: number | undefined, outside: Glazing['outside'],
  sill: number, head: number, spans: readonly (readonly [from: number, to: number])[], style: Window = {}) {
  const sides = { ...(low !== undefined && { low }), ...(high !== undefined && { high }) }
  for (const [from, to] of spans) list.push({ axis, ...sides, from, to, sill, head, outside, style })
}
const spread = (from: number, to: number, count: number, gap: number) => Array.from({ length: count }, (_, i) =>
  [from + (to - from) * i / count + gap, from + (to - from) * (i + 1) / count - gap] as const)

// The evaporation hall has a band of windows below its eaves.
glaze('x', 397, 399, 'low', 6.5, 7.75, spread(340, 456, 6, 1.7), { cols: 6, rows: 2 })
glaze('x', 473.5, 480, 'high', 5.25, 7.45, spread(424, 472, 3, 1.7), { cols: 5, rows: 3 })
glaze('x', 476, 480, 'high', 5.25, 7.45, [[399, 411], [412.5, 422]], { cols: 5, rows: 3 })
glaze('x', 476, undefined, 'high', 6.95, 7.75, spread(345, 397, 3, 1.7), { cols: 6, rows: 1 })
glaze('z', 468, 474, 'high', 5.25, 7.45, [[401, 416], [419, 435], [440, 456], [459, 474]], { cols: 5, rows: 3 })
glaze('z', undefined, 339.5, 'low', 5.7, 7.45, [[402, 416], [421, 435], [441, 455], [460, 474]], { cols: 5, rows: 3 })

// Gatehouse and pithead.
glaze('x', 315.5, 317, 'low', 3.5, 4.7, [[397.5, 404], [411, 417.5]], { cols: 4, rows: 3 })
glaze('x', 315.5, 317, 'low', 1.15, 2.35, [[397.5, 404], [411, 417.5]], { cols: 4, rows: 3 })
glaze('z', 392.5, 394, 'low', 3.5, 4.7, [[322, 335]], { cols: 7, rows: 3 })
glaze('z', 434, 437, 'high', 3.5, 4.7, [[321, 332]], { cols: 6, rows: 3 })
glaze('x', 339.5, 341, 'low', 3.45, 4.75, [[343, 351.5], [357, 365.5], [370, 378]], { cols: 5, rows: 3 })
glaze('x', 339.5, 341, 'low', 1.2, 2.4, [[362, 370]], { cols: 5, rows: 3 })
glaze('x', 339.5, 341, 'low', 3.4, 4.7, [[439.5, 450.5]], { cols: 6, rows: 3 })
glaze('z', 457.5, 459.5, 'high', 3.5, 4.7, [[346, 353.5], [359, 366.5], [372, 379.5], [385, 392.5]], { cols: 4, rows: 3 })
glaze('z', undefined, 339.5, 'low', 3.4, 4.7, [[347, 356], [373, 380], [386, 393]], { cols: 4, rows: 3 })

// The wing: the defenders' gallery and the changing room.
glaze('x', 518.5, 521, 'high', 4.35, 5.7, [[342, 354]], { cols: 6, rows: 2 })
glaze('x', 518.5, 521, 'high', 4.2, 5.5, [[375.5, 392.5]], { cols: 8, rows: 2 })
glaze('x', 518.5, 521, 'high', 1.6, 2.8, [[376, 383], [385.5, 392.5]], { cols: 4, rows: 2 })
glaze('z', 394.5, 396.5, 'high', 4.2, 5.5, [[483, 497.5], [501.5, 516]], { cols: 6, rows: 2 })
glaze('z', 394.5, 396.5, 'high', 1.6, 2.8, [[485, 495]], { cols: 5, rows: 2 })
glaze('z', undefined, 340, 'low', 4.35, 5.6, [[484, 496], [501, 513]], { cols: 6, rows: 2 })

// Ramp house, porch, shed and pump house.
glaze('x', 400, 402, 'low', 2.5, 4.1, [[250, 262], [268, 280]], { cols: 6, rows: 3 })
glaze('x', undefined, 402, 'low', 2.5, 4.1, [[315, 327]], { cols: 6, rows: 3 })
glaze('x', 475, undefined, 'high', 2.5, 4.1, [[250, 262], [268, 280], [315, 327]], { cols: 6, rows: 3 })
glaze('z', undefined, 233, 'low', 2.6, 4, [[405, 417], [460, 472]], { cols: 6, rows: 2 })
glaze('x', 421, 422.5, 'low', 1.3, 2.5, [[480, 493]], { cols: 6, rows: 2 })
glaze('z', 500.5, 502, 'high', 1.3, 2.5, [[426, 438], [444, 456]], { cols: 6, rows: 2 })
glaze('z', 481, 484, 'low', 4, 5.2, [[535, 549.5], [580, 594]], { cols: 6, rows: 2 })
glaze('x', 529.5, 532, 'low', 4.3, 5.3, [[507, 523]], { cols: 7, rows: 1 })
glaze('x', 596.5, undefined, 'high', 3.9, 5.2, spread(488, 558, 5, 1.8), { cols: 5, rows: 2 })
glaze('z', 561, undefined, 'high', 3.9, 5.2, spread(534, 594, 4, 1.9), { cols: 5, rows: 2 })
glaze('x', 563, undefined, 'low', terrace + 1.2, terrace + 2.4, [[410, 420]], { cols: 5, rows: 2 })
glaze('z', undefined, 433.5, 'high', 1.9, 3.1, [[568, 580]], { cols: 6, rows: 2 })

interface Pane {
  x: number
  z: number
  normal: readonly [number, number]
  width: number
  sill: number
  head: number
  style: Window
}

export const panes: readonly Pane[] = list.flatMap(({ axis, low, high, from, to, sill, head, outside, style = {} }) => {
  const at = axis === 'x' ? mx : mz, along = axis === 'x' ? mz : mx
  const width = Math.abs(along(to) - along(from)), middle = (along(from) + along(to)) / 2
  return ([['low', low, -1], ['high', high, 1]] as const).flatMap(([side, face, way]): Pane[] => face === undefined ? [] : [{
    x: axis === 'x' ? at(face) : middle, z: axis === 'x' ? middle : at(face), normal: axis === 'x' ? [way, 0] : [0, way], width, sill, head,
    style: { ...style, behind: side === outside ? 'lamps' : 'dusk' },
  }])
})

export function windows(kit: Kit) {
  for (const { x, z, normal, width, sill, head, style } of panes)
    window(kit, new Frame(kit.fabric, x, z, normal), 0, sill, width, head - sill, style)
}
