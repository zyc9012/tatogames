export const padWidth = 4.2
export const padLength = 6

// Metres east, elevation, metres south. The first spline sample is the grid.
type Knot = [number, number, number]
interface Layout<Id extends string> {
  id: Id
  name: { en: string; zh: string }
  barrier: number
  tunnel: [number, number]
  bridge: [number, number]
  pads: { at: number; offset: number }[]
  knots: Knot[]
}

// A periodic cubic B-spline keeps curvature continuous, including across the line.
function spline(knots: Knot[], t: number) {
  const segment = Math.floor(t)
  const u = t - segment
  const v = 1 - u
  const weights = [v ** 3, 4 - 6 * u ** 2 + 3 * u ** 3, 4 - 6 * v ** 2 + 3 * v ** 3, u ** 3]
  let x = 0
  let y = 0
  let z = 0

  weights.forEach((w, i) => {
    const p = knots[(segment + i - 1 + knots.length) % knots.length]!
    x += p[0] * w / 6
    y += p[1] * w / 6
    z += p[2] * w / 6
  })

  return { x, y, z }
}

function sampleCircuit(knots: Knot[]) {
  const distances = [0]
  let last = spline(knots, 0)
  let length = 0

  for (let i = 1; i <= knots.length * 100; i++) {
    const p = spline(knots, i / 100)
    length += Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z)
    distances.push(length)
    last = p
  }

  // One sample per metre, with complete repeating kerb and timing sections.
  const count = Math.round(length / 12) * 12
  let i = 0
  const points = Array.from({ length: count }, (_, metre) => {
    const target = metre * length / count
    while (distances[i + 1]! < target) i++

    const fraction = (target - distances[i]!) / (distances[i + 1]! - distances[i]!)
    return spline(knots, (i + fraction) / 100)
  })

  return points.map((point, index) => {
    const before = points[(index + count - 1) % count]!
    const after = points[(index + 1) % count]!
    const angle = Math.atan2(after.x - before.x, before.z - after.z)
    const pitch = Math.atan2(after.y - before.y, Math.hypot(after.x - before.x, after.z - before.z))
    const incoming = Math.atan2(point.x - before.x, before.z - point.z)
    const outgoing = Math.atan2(after.x - point.x, point.z - after.z)

    return { ...point, angle, pitch, bend: Math.sin(outgoing - incoming) }
  })
}

export type Frame = ReturnType<typeof sampleCircuit>[number]
export type Course = ReturnType<typeof createCourse>

export function wrapAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export function beside(frame: Frame, offset: number) {
  return {
    x: frame.x + Math.cos(frame.angle) * offset,
    y: frame.y,
    z: frame.z + Math.sin(frame.angle) * offset,
  }
}

export function createCourse<Id extends string>({ knots, ...layout }: Layout<Id>) {
  const circuit = sampleCircuit(knots)
  const lapLength = circuit.length

  function frameAt(distance: number): Frame {
    const i = Math.floor(distance)
    const index = (i % lapLength + lapLength) % lapLength
    const a = circuit[index]!
    const t = distance - i
    if (t === 0) return a

    const b = circuit[(index + 1) % lapLength]!
    const turn = b.angle - a.angle

    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      angle: a.angle + wrapAngle(turn) * t,
      pitch: a.pitch + (b.pitch - a.pitch) * t,
      bend: a.bend + (b.bend - a.bend) * t,
    }
  }

  // Project a nearby world point onto the road without wrapping the lap counter.
  // At an inside offset the road normal sweeps fewer metres per centreline metre.
  function locate(x: number, z: number, distance: number) {
    for (let i = 0; ; i++) {
      const frame = frameAt(distance)
      const dx = x - frame.x
      const dz = z - frame.z
      const sin = Math.sin(frame.angle)
      const cos = Math.cos(frame.angle)
      const offset = dx * cos + dz * sin
      const ahead = dx * sin - dz * cos

      if (Math.abs(ahead) < 1e-8 || i === 4) return { frame, distance, offset }
      distance += ahead / (Math.cos(frame.pitch) - frame.bend * offset)
    }
  }

  return {
    ...layout, circuit, lapLength, frameAt, locate,
    inTunnel: (s: number) => s >= layout.tunnel[0] && s < layout.tunnel[1],
    onBridge: (s: number) => s >= layout.bridge[0] && s < layout.bridge[1],
  }
}
