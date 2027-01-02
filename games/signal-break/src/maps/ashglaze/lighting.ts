import type { Hour } from '../daylight.ts'

// The sun breaks through after rain. It stands in the south-west, across the
// main lanes, so that neither squad attacks straight into it, and high enough
// to reach the ground between the houses.
export const hour: Hour = {
  sunlight: { x: -.62, y: .94, z: .58 },
  sun: { color: 0xffd5a5, strength: 4.59 },
  fog: { color: 0xd8c3ae, density: .0082 },
  mist: 'vec3(.62, .53, .53)',
  sunnyMist: 'vec3(1.14, .70, .38)',
  veil: 'vec3(1.0, .66, .36)',
  disc: 'vec3(1.0, .79, .51)',
  haze: .55,
  plain: [0xdbe4ee, 0xd6c6b0, 2.3],
}
