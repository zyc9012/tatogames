import type { Hour } from '../daylight.ts'

// Early afternoon after rain, with the sun in the south-west, high enough to
// reach the ground between the walls.
export const hour: Hour = {
  sunlight: { x: -.534, y: .669, z: .516 },
  sun: { color: 0xffeed8, strength: 4.3 },
  fog: { color: 0xc6d1d6, density: .0058 },
  mist: 'vec3(.60, .67, .71)',
  sunnyMist: 'vec3(.86, .85, .80)',
  veil: 'vec3(1.0, .90, .74)',
  disc: 'vec3(1.0, .93, .82)',
  haze: .7,
  plain: [0xdde8f0, 0xb9bcae, 2.4],
}
