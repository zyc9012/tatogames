import type { Hour } from '../daylight.ts'

// A clear morning late in autumn, with the sun in the south-east. It is high
// enough to reach the ground of most streets and low enough for long shadows.
export const hour: Hour = {
  sunlight: { x: .644, y: .629, z: .435 },
  sun: { color: 0xfff1de, strength: 4.5 },
  fog: { color: 0xc4d4e2, density: .0016 },
  mist: 'vec3(.66, .76, .85)',
  sunnyMist: 'vec3(.98, .93, .84)',
  veil: 'vec3(1.0, .90, .74)',
  disc: 'vec3(1.0, .93, .82)',
  haze: .45,
  plain: [0xcfe0f2, 0xb9ad9a, 2.3],
}
