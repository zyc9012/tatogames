export const asphalt = 7.5
export const barrier = 10.5
export const padWidth = 4.2
export const padLength = 6

export const pads = [
  { at: 43, offset: 0 },
  { at: 505, offset: 2.5 },
  { at: 773, offset: -2 },
  { at: 1255, offset: 2.5 },
]

// Coral Bay, in metres (east, elevation, south). The grid faces north.
const knots = [
  [0, 3, 0], [0, 3, -70], [0, 5, -142], [62, 9, -176], [137, 14, -157],
  [154, 13, -96], [94, 6, -47], [112, 4, 8], [170, 4, 2],
  [211, 9, -45], [232, 9, -122], [295, 5, -151], [343, 3, -107],
  [343, 3, -41], [295, 7, 13], [291, 12, 58], [364, 14, 113],
  [332, 9, 172], [260, 4, 178], [220, 3, 115], [177, 3, 102],
  [100, 6, 151], [44, 5, 143], [0, 3, 96], [0, 3, 58],
] as const

// A periodic cubic B-spline keeps curvature continuous, including across the line.
function spline(t: number) {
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

function sampleCircuit() {
  const distances = [0]
  let last = spline(0)
  let length = 0

  for (let i = 1; i <= knots.length * 100; i++) {
    const p = spline(i / 100)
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
    return spline((i + fraction) / 100)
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

export const circuit = sampleCircuit()
export const lapLength = circuit.length
export type Frame = typeof circuit[number]

export function wrapAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export function frameAt(distance: number): Frame {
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

export function beside(frame: Frame, offset: number) {
  return {
    x: frame.x + Math.cos(frame.angle) * offset,
    y: frame.y,
    z: frame.z + Math.sin(frame.angle) * offset,
  }
}

// Project a nearby world point onto the road without wrapping the lap counter.
// At an inside offset the road normal sweeps fewer metres per centreline metre.
export function locate(x: number, z: number, distance: number) {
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
