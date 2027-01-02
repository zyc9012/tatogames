import type { Hour } from '../daylight.ts'

// The hour before sunrise. The moon stands in the south-west and takes the
// place of the sun, while the first light warms the horizon in the east.
export const hour: Hour = {
  sunlight: { x: -.671, y: .588, z: .452 },
  sun: { color: 0xd3e1ff, strength: 2.3 },
  fog: { color: 0x5e6982, density: .0036 },
  mist: 'vec3(.17, .205, .30)',
  sunnyMist: 'vec3(.17, .205, .30)',
  veil: 'vec3(.055, .065, .08)',
  disc: 'vec3(.90, .94, 1.0)',
  haze: .12,
  plain: [0x7f93bb, 0x4b4a4a, 1.5],
}
